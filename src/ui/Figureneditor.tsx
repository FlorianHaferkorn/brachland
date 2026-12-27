import { useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { bartMoeglich, frisuren, gezeigteFrisur, haarname, hautFarbe, KLEIDNAMEN, STANDARD_HELD,
  type HeldWahl, type Kleid } from '../spieler/held.js';
import { entwurf, GRUPPEN, mitKoerper, mitVorlage, wuerfleFigur, type Figurenform } from '../spieler/figurenwahl.js';
import daten from '../../content/figurenwahl.json';
import { bindeHeldEditor } from './heldEditorEingabe.js';
import { fokussiereSpielfeld } from './menueSchalter.js';
import { useEingabeart } from './eingabeart.js';
import { Figurenbuehne } from './Figurenbuehne.js';
import { Figurenbilder } from './Figurenbilder.js';

const LICHT = ['Morgen', 'Tag', 'Dämmerung', 'Innenraum'] as const;
const VORGABENAME = { w: STANDARD_HELD.name, m: 'Wanderer', n: 'Wandernde' };
const ZEICHEN = 'abcdefghijklmnopqrstuvwxyzäöüß -';
const REGLER = {
  groesse: 'Größe', statur: 'Statur', breite: 'Gesichtsbreite', kiefer: 'Kiefer', nase: 'Nase',
  augenabstand: 'Augenabstand', brauen: 'Brauen', alter: 'Alter', narben: 'Narben', sommersprossen: 'Sommersprossen',
};
type Regler = keyof typeof REGLER;

function Farbfelder({ titel, werte, wert, setze }: {
  titel: string; werte: Record<string, string>; wert: string; setze: (farbe: string) => void;
}) {
  return <div role="group" aria-label={titel} className="fe-feld">
    <div className="of-rubrik">{titel}</div>
    <div className="fe-reihe">{Object.entries(werte).map(([name, farbe]) =>
      <button key={name} className="fe-farbe" aria-label={name} title={name} aria-pressed={farbe === wert}
        style={{ backgroundColor: farbe || undefined }} onClick={() => setze(farbe)}>{farbe ? null : '∅'}</button>)}</div>
  </div>;
}

const hautton = (wert: number) => '#' + hautFarbe(wert).getHexString();
const hautfarben = Object.fromEntries(daten.haut.map((wert, i) => ['Hautton ' + (i + 1), hautton(wert)]));

export default function Figureneditor({ start, onFertig, onGalerie, onAbbruch }: {
  start?: HeldWahl | null; onFertig: (wahl: HeldWahl) => void;
  onGalerie?: (wahl: HeldWahl) => void; onAbbruch?: () => void;
}) {
  const titel = useId();
  const rahmen = useRef<HTMLDivElement>(null);
  const blick = useRef({ winkel: 0, zoom: 1 });
  const ziehen = useRef<number | null>(null);
  const [basis] = useState(() => entwurf({ ...STANDARD_HELD, ...start }));
  const [w, setW] = useState(basis);
  const [schritt, setSchritt] = useState(0);
  const gruppe = GRUPPEN[schritt];
  const [nah, setNah] = useState(false);
  const [mehr, setMehr] = useState(false);
  const [licht, setLicht] = useState(0);
  const [zeichen, setZeichen] = useState(0);
  const pad = useEingabeart() === 'pad';
  const traegt = gezeigteFrisur(w, !bartMoeglich(w));
  const aendere = (neu: Partial<HeldWahl>) => setW(alt => ({ ...alt, ...neu }));
  const forme = (neu: Partial<Figurenform>) => setW(alt => ({ ...alt, form: { ...alt.form, ...neu } }));
  const fertig = () => ({ ...w, name: w.name.trim() || VORGABENAME[w.geschlecht] });
  const drehen = (delta: number) => { blick.current.winkel += delta; };
  const zoom = (delta: number) => { blick.current.zoom = Math.max(.75, Math.min(1.6, blick.current.zoom + delta)); };
  const beleuchte = () => setLicht(i => (i + 1) % LICHT.length);
  const zurueck = () => schritt ? setSchritt(schritt - 1) : onAbbruch?.();
  const weiter = () => schritt + 1 < GRUPPEN.length ? setSchritt(schritt + 1) : onFertig(fertig());

  // Die Reihe ändert sich erst mit der Gestalt, nicht beim Verschieben eines Gesichtsreglers.
  const bildwahl = useMemo(() => entwurf({ ...STANDARD_HELD, koerper: w.koerper, kleid: w.kleid, haar: w.haar,
    bart: w.bart, haut: w.haut, haarfarbe: w.haarfarbe, kleidfarbe: w.kleidfarbe }),
  [w.koerper, w.kleid, w.haar, w.bart, w.haut, w.haarfarbe, w.kleidfarbe]);
  const ausgewaehlt = daten.koepfe.findIndex(k => (Object.keys(k) as (keyof typeof k)[]).every(key => k[key] === w.form[key]));

  useLayoutEffect(() => {
    setNah(false);
    setMehr(false);
    blick.current = { winkel: 0, zoom: 1 };
    rahmen.current?.querySelector<HTMLElement>('[data-schritt][aria-pressed="true"]')?.focus();
  }, [schritt]);
  // Die Listener bleiben auch bei gehaltenen Tasten bestehen. Nur die Ziele wechseln.
  const aktionen = useRef({ zurueck, weiter, zeichen });
  useLayoutEffect(() => { aktionen.current = { zurueck, weiter, zeichen }; });
  useLayoutEffect(() => {
    const editor = rahmen.current!;
    const dokument = editor.ownerDocument;
    const spiel = editor.closest<HTMLElement>('main[aria-label="Spielfeld"]');
    const loese = bindeHeldEditor(window, editor, richtung => {
      const regler = dokument.activeElement;
      const feld = regler?.getAttribute('data-regler') as Regler;
      if (!regler || !feld) return;
      const schritt = Number(regler.getAttribute('step'));
      const min = Number(regler.getAttribute('min')), max = Number(regler.getAttribute('max'));
      setW(alt => ({ ...alt, form: { ...alt.form, [feld]: Math.max(min, Math.min(max,
        Math.round((alt.form[feld] + richtung * schritt) * 100) / 100)) } }));
    }, {
      drehe: s => drehen(s * Math.PI / 12),
      kurzwahl(code) {
        switch (code) {
          case 'Escape': case 'Pad:B:tippen': aktionen.current.zurueck(); break;
          case 'PageDown': case 'Pad:Start': aktionen.current.weiter(); break;
          case 'KeyQ': drehen(-Math.PI / 12); break;
          case 'KeyE': drehen(Math.PI / 12); break;
          case 'Minus': case 'Slash': case 'NumpadSubtract': case 'Pad:LT': zoom(-.1); break;
          case 'Equal': case 'BracketRight': case 'NumpadAdd': case 'Pad:RT': zoom(.1); break;
          case 'KeyL': case 'Pad:Y': beleuchte(); break;
          default: return false;
        }
        return true;
      },
      name(art) {
        if (art === 'vor' || art === 'zurueck') {
          setZeichen(i => (i + ZEICHEN.length + (art === 'vor' ? 1 : -1)) % ZEICHEN.length);
          return;
        }
        const buchstabe = ZEICHEN[aktionen.current.zeichen];
        setW(alt => {
          if (art === 'tilge') return { ...alt, name: Array.from(alt.name).slice(0, -1).join('') };
          const name = alt.name + (!alt.name || /[ -]$/.test(alt.name) ? buchstabe.toUpperCase() : buchstabe);
          return name.length <= 24 ? { ...alt, name } : alt;
        });
      },
    });
    return () => {
      loese();
      if (spiel && editor.contains(dokument.activeElement)) requestAnimationFrame(() => {
        if (!editor.isConnected) fokussiereSpielfeld(dokument, spiel);
      });
    };
  }, []);

  function regler(...felder: Regler[]) {
    return <div className="fe-regler">{felder.map(feld => {
      const cm = feld === 'groesse', positiv = ['alter', 'narben', 'sommersprossen'].includes(feld);
      return <label key={feld}>
        <span>{REGLER[feld]}</span>
        <input type="range" aria-label={REGLER[feld]} data-regler={feld} value={w.form[feld]}
          min={cm ? daten.groesse.min : positiv ? 0 : -1} max={cm ? daten.groesse.max : 1} step={cm ? 1 : .05}
          onChange={e => forme({ [feld]: Number(e.target.value) })} />
        {cm && <output>{w.form.groesse} cm</output>}
      </label>;
    })}</div>;
  }
  return <div className="oberflaeche" data-figureneditor>
    <div ref={rahmen} className="fe-editor of-rahmen" onWheel={e => e.stopPropagation()}
      onMouseDown={e => { if (!(e.target as Element).closest('button, input, label')) e.preventDefault(); }}
      role="dialog" aria-modal="true" aria-labelledby={titel}>
      <div className="fe-buehne" aria-hidden="true"
        onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); ziehen.current = e.clientX; }}
        onLostPointerCapture={() => { ziehen.current = null; }}
        onPointerMove={e => {
          if (ziehen.current !== null) { drehen((e.clientX - ziehen.current) * .01); ziehen.current = e.clientX; }
        }}
        onWheel={e => zoom(-Math.sign(e.deltaY) * .1)}>
        <Figurenbuehne wahl={w} gruppe={gruppe === 'Gesicht' && !nah ? 'Vorlage' : gruppe} licht={LICHT[licht]} blick={blick} />
      </div>
      <section className="fe-spalte">
        <h1 className="of-titel" id={titel}>Figur erstellen</h1>
        <nav aria-label="Gruppen">{GRUPPEN.map((g, i) =>
          <button key={g} data-schritt className="of-knopf" aria-pressed={schritt === i} onClick={() => setSchritt(i)}>{g}</button>)}</nav>
        <div className="fe-inhalt" role="group" aria-label={gruppe}>
          {(gruppe === 'Vorlage' || gruppe === 'Gesicht') && <div className="fe-bilder">
            <div aria-hidden="true"><Figurenbilder wahl={bildwahl} reihe /></div>
            {daten.koepfe.map((_, i) => <button key={i} aria-label={'Vorlage ' + (i + 1)}
              aria-pressed={ausgewaehlt === i} onClick={() => setW(mitVorlage(w, i))} />)}
          </div>}
          {(gruppe === 'Vorlage' || gruppe === 'Körper') && <div className="fe-reihe">{(['w', 'm'] as const).map(k =>
            <button key={k} className="of-knopf" aria-pressed={w.koerper === k}
              onClick={() => setW(mitKoerper(w, k))}>{k === 'w' ? 'Schmal' : 'Breit'}</button>)}</div>}
          {gruppe === 'Körper' && regler('groesse', 'statur')}
          {gruppe === 'Gesicht' && <>
            {regler('kiefer', 'nase', 'alter')}
            <div className="fe-reihe fe-weitere">
              <button type="button" className="of-knopf" aria-pressed={nah} onClick={() => setNah(!nah)}>Nahansicht</button>
              <button type="button" className="of-knopf" aria-expanded={mehr} onClick={() => setMehr(!mehr)}>Feinheiten</button>
            </div>
            {mehr && <>
              {regler('breite', 'augenabstand', 'brauen')}
              <Farbfelder titel="Augenfarbe" werte={daten.augen} wert={w.form.augenfarbe} setze={augenfarbe => forme({ augenfarbe })} />
            </>}
          </>}
          {gruppe === 'Haar' && <>
            <div className="fe-reihe">{frisuren(w).map(haar =>
              <button key={haar} className="of-knopf" aria-pressed={traegt.haar === haar}
                onClick={() => aendere({ haar })}>{haarname(haar, w)}</button>)}
              {bartMoeglich(w) && <button className="of-knopf" aria-pressed={w.bart} onClick={() => aendere({ bart: !w.bart })}>Bart</button>}
            </div>
            <Farbfelder titel="Haarfarbe" werte={daten.haar} wert={w.haarfarbe} setze={haarfarbe => aendere({ haarfarbe })} />
          </>}
          {gruppe === 'Haut' && <>
            <Farbfelder titel="Hautton" werte={hautfarben} wert={hautton(w.haut)}
              setze={farbe => aendere({ haut: daten.haut.find(x => hautton(x) === farbe)! })} />
            {regler('narben', 'sommersprossen')}
          </>}
          {gruppe === 'Kleidung' && <>
            <div className="fe-reihe">{(Object.keys(KLEIDNAMEN) as Kleid[]).map(kleid =>
              <button className="of-knopf" key={kleid} aria-pressed={w.kleid === kleid} onClick={() => aendere({ kleid })}>{KLEIDNAMEN[kleid]}</button>)}</div>
            <Farbfelder titel="Farbe" werte={daten.stoff} wert={w.kleidfarbe ?? ''} setze={farbe => aendere({ kleidfarbe: farbe || undefined })} />
          </>}
          {gruppe === 'Name' && <>
            <input aria-label="Name" className="fe-name" value={w.name} maxLength={24} onChange={e => aendere({ name: e.target.value })} />
            {pad && <span className="of-taste">← {ZEICHEN[zeichen] === ' ' ? 'Leerzeichen' : ZEICHEN[zeichen]} → · A Schreiben · X Löschen</span>}
            <div className="fe-reihe">{(['w', 'm', 'n'] as const).map((geschlecht, i) =>
              <button key={geschlecht} className="of-knopf" aria-pressed={w.geschlecht === geschlecht}
                onClick={() => aendere({ geschlecht, name: w.name === VORGABENAME[w.geschlecht] ? VORGABENAME[geschlecht] : w.name })}>{['Weiblich', 'Männlich', 'Neutral'][i]}</button>)}</div>
            {onGalerie && <button className="of-knopf" onClick={() => onGalerie(fertig())}>Vorführen</button>}
          </>}
        </div>
        <footer className="of-fuss">
          <button className="of-knopf" onClick={() => setW(wuerfleFigur(w))}>Würfeln</button>
          <button className="of-knopf" onClick={() => { setW(basis); setLicht(0); blick.current = { winkel: 0, zoom: 1 }; }}>Zurücksetzen</button>
          <button className="of-knopf" disabled={!schritt && !onAbbruch} onClick={zurueck}>{schritt ? 'Zurück' : 'Abbrechen'}</button>
          <button className="of-knopf" onClick={weiter}>{gruppe === 'Name' ? 'Aufbrechen' : 'Weiter'}</button>
          <div className="fe-kamera">
            <span className="of-taste">{pad ? 'LB/RB Drehen · LT/RT Zoomen' : 'Q/E Drehen · +/− Zoomen'}</span>
            <button className="of-knopf" onClick={beleuchte}>{pad ? 'Y' : 'L'} · {LICHT[licht]}</button>
          </div>
        </footer>
      </section>
    </div>
  </div>;
}
