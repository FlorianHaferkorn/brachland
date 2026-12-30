import { KIMODO_EINGABE } from '../kampf/rollenvorrang.js';
import { vorgabeAn } from '../spiel/region.js';
import { usePadHinweise } from './padHinweise.js';
import { BELEGUNG_DATEN, tastenVon } from '../spieler/eingabe.js';
import type { EinstellungsSpeicher } from '../spiel/einstellungen.js';

const AKTIONEN = ['angriff_leicht', 'angriff_schwer', 'block', 'linie_oben', 'linie_unten', 'linie_links', 'linie_rechts', 'rolle', 'rennen', 'zielen'] as const;

const TASTENNAMEN: Readonly<Record<string, string>> = {
  ShiftLeft: 'Umschalt links', ShiftRight: 'Umschalt rechts', Space: 'Leertaste',
  ArrowUp: 'Pfeil hoch', ArrowDown: 'Pfeil runter', ArrowLeft: 'Pfeil links', ArrowRight: 'Pfeil rechts',
  ControlLeft: 'Strg links', ControlRight: 'Strg rechts', AltLeft: 'Alt links', AltRight: 'Alt rechts',
  Escape: 'Esc', Enter: 'Eingabe', Backspace: 'Rücktaste',
  'Pad:RS-Links': 'Rechter Stick ←', 'Pad:RS-Rechts': 'Rechter Stick →',
  'Pad:L3': 'Pad L3 (linken Stick drücken)', 'Pad:R3': 'Pad R3 (rechten Stick drücken)',
  'Pad:LB+RS-Oben': 'Pad LB + rechter Stick oben', 'Pad:LB+RS-Unten': 'Pad LB + rechter Stick unten',
  'Pad:LB+RS-Links': 'Pad LB + rechter Stick links', 'Pad:LB+RS-Rechts': 'Pad LB + rechter Stick rechts',
  Maus0: 'Linke Maustaste', Maus1: 'Mittlere Maustaste', Maus2: 'Rechte Maustaste',
};

function tastenname(code: string): string {
  const doppel = BELEGUNG_DATEN.doppel.find(knopf => knopf.tippen === code || knopf.halten === code);
  if (doppel) {
    const name = doppel.knopf.replace('Pad:', 'Pad ');
    if (KIMODO_EINGABE && code === 'Pad:B:tippen') return name;
    if (doppel.tippen === code) return `${name} antippen`;
    const sekunden = doppel.schwelleS.toLocaleString('de-DE');
    return `${name} halten (ab ${sekunden} s)`;
  }
  return TASTENNAMEN[code] ?? code.replace(/^Key(?=[A-Z]$)|^Digit(?=[0-9]$)/, '').replace(/^Pad:/, 'Pad ');
}

/** Dieselbe Belegung und dieselben Schalter, die Szene, Pad-Poller und Kampf lesen. */
export function steuerungshinweise(speicher: Pick<EinstellungsSpeicher, 'wert'>, pad = false) {
  const aktionen = pad ? BELEGUNG_DATEN.aktionen
    .filter(a => a.pad.length && a.verdrahtet
      && (a.id !== 'trinken' || vorgabeAn('flasche')))
    .map(a => a.id) : AKTIONEN;
  return aktionen.map(id => {
    const name = BELEGUNG_DATEN.aktionen.find(aktion => aktion.id === id)?.name ?? id;
    const modus = id === 'rennen' ? speicher.wert('rennen-modus')
      : id === 'block' ? speicher.wert('blocken-modus') : undefined;
    const hinweis = modus === 'umschalten' ? 'Umschalten · Einmal auslösen zum Einschalten, erneut auslösen zum Ausschalten.'
      : modus === 'halten' ? 'Halten · Wirkt, solange Sie die Eingabe halten.'
        : id === 'zielen' ? 'In der freien Welt geht die Kamera hinter die Figur zurück.'
          : KIMODO_EINGABE && id === 'rolle' ? 'Kurz antippen für einen Schritt, halten für eine Rolle. Gerade nach vorn rollen Sie schon beim Loslassen. Ohne Richtung weichen Sie rückwärts aus.' : undefined;
    const tasten = tastenVon(id);
    const belegt = KIMODO_EINGABE && id === 'rennen' ? tasten.filter(t => t !== 'Pad:B:halten') : tasten;
    return {
      id, name: id === 'rennen' ? 'Sprint' : pad && id === 'menue' ? 'Pause' : KIMODO_EINGABE && id === 'rolle' ? 'Ausweichschritt und Rolle' : name,
      tasten: [...new Set(belegt.filter(t => !pad || t.startsWith('Pad:')).map(tastenname))], hinweis,
    };
  });
}

export function MenueSteuerung({ speicher }: { speicher: Pick<EinstellungsSpeicher, 'wert'> }) {
  const pad = usePadHinweise();
  return <section aria-labelledby="menue-steuerung" className="feldbuch-steuerung">
    <h3 id="menue-steuerung" data-menue-fokus="steuerung" data-menue-leseziel="" tabIndex={0}
      className="feldbuch-lesetitel">Steuerung</h3>
    <dl>
      {pad && <div data-menue-leseziel="" tabIndex={0}><dt>Gehen · Umsehen</dt><dd>Linker Stick · Rechter Stick</dd></div>}
      {steuerungshinweise(speicher, pad).map(({ id, name, tasten, hinweis }) =>
        <div key={id} data-menue-leseziel="" tabIndex={0}>
          <dt>{name}</dt>
          <dd>{tasten.map((taste, i) => <span key={taste}>{i > 0 && ' · '}<kbd>{taste}</kbd></span>)}</dd>
          {hinweis && <dd>{hinweis}</dd>}
        </div>)}
    </dl>
  </section>;
}
