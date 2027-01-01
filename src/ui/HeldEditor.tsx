import { OBERFLAECHE } from './oberflaeche.js';
/**
 * Charakter-Editor vor dem ersten Schritt (D175): Name, Geschlecht, Körper, Kleidung, Frisur, Bart,
 * Haut- und Haarfarbe, mit drehbarer Vorschau. Die Wahl landet im Spielstand (`held`).
 *
 * Geschlecht und Körper sind getrennt (`spieler/held.ts`): männlich/weiblich setzen den Körper vor,
 * neutral lässt ihn frei und das Spiel verzichtet auf Pronomen.
 */
import { CONTROLLER } from '../spieler/controller.js';
import { PAD_WAHL, usePadHinweise } from './padHinweise.js';
import { GELENKE_AN } from '../figur/gelenke.js';
import { bereiteGelenke, stelleGelenke } from '../spieler/gelenkbindung.js';
import { Suspense, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { clone as klonSkelett } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { useBilderBereit } from '../scenes/bilderbereit.js';
import { bindeHeldEditor } from './heldEditorEingabe.js';
import { heldVorschauKamera, type HeldAnsicht } from './heldVorschauKamera.js';
import { fokussiereSpielfeld } from './menueSchalter.js';
import {
  haarname, bartMoeglich, frisuren, gezeigteFrisur, HAARFARBEN, KLEIDNAMEN, STANDARD_HELD, gestaltPfad, HELD_CLIPS, legeGestaltAn, bereiteSkelett,
  type HeldWahl, type Geschlecht, type Kleid, type Haar,
} from '../spieler/held.js';
import { glPruefung } from '../world/shaderpruefung.js';
import { haltungFuer } from '../spieler/koerpermass.js';

function VorschauKamera({ ansicht }: { ansicht: HeldAnsicht }) {
  const zuletzt = useRef<{ ansicht: HeldAnsicht; aspekt: number }>(null);
  useFrame(({ camera, size }) => {
    if (!(camera instanceof THREE.PerspectiveCamera) || size.width <= 0 || size.height <= 0) return;
    const aspekt = size.width / size.height;
    if (zuletzt.current?.ansicht === ansicht && zuletzt.current.aspekt === aspekt) return;
    zuletzt.current = { ansicht, aspekt };
    const { zielY, fov, entfernung } = heldVorschauKamera(ansicht, aspekt);
    camera.position.set(0, zielY, entfernung);
    camera.fov = fov;
    camera.aspect = aspekt;
    camera.lookAt(0, zielY, 0);
    camera.updateProjectionMatrix();
  });
  return null;
}

function Vorschau({ wahl, dreh }: { wahl: HeldWahl; dreh: React.RefObject<number> }) {
  const { scene } = useGLTF(gestaltPfad(wahl));
  useBilderBereit(scene);
  const bank = useGLTF(HELD_CLIPS).animations;
  const figur = useMemo(() => bereiteSkelett(klonSkelett(scene), wahl.koerper), [scene, wahl.koerper]);
  const animations = useMemo(() => haltungFuer(bank, figur, wahl.koerper), [bank, figur, wahl.koerper]);
  const mixer = useMemo(() => new THREE.AnimationMixer(figur), [figur]);
  useEffect(() => {
    // D176, Posenblick: `?held=editor&clip=Klinge_U_A&t=0.25` hält einen Clip an einer Stelle an —
    // so lassen sich Kampfposen aus der Nähe prüfen (`tools/mess/held.mjs`).
    const q = new URLSearchParams(location.search);
    const name = q.get('clip');
    const c = animations.find(a => a.name === (name ?? 'Idle'));
    if (c) {
      const a = mixer.clipAction(c).play();
      if (name) { a.paused = true; a.time = Math.min(c.duration * 0.999, Number(q.get('t') ?? 0)); mixer.update(0); }
    }
    return () => { mixer.stopAllAction(); };
  }, [mixer, animations]);
  useEffect(() => {
    legeGestaltAn(figur, wahl, wahl.kleid === 'waldlaeufer' ? 'oberflaeche' : false);
    if (GELENKE_AN) bereiteGelenke(figur);
  }, [figur, wahl]);
  const gruppe = useRef<THREE.Group>(null);
  useFrame((_, dt) => {
    mixer.update(Math.min(dt, 0.1));
    if (GELENKE_AN) stelleGelenke(figur, _.camera.position);
    if (gruppe.current) gruppe.current.rotation.y = dreh.current ?? 0;
  });
  return <group ref={gruppe}><primitive object={figur} /></group>;
}

const knopf = (an: boolean): React.CSSProperties => ({
  padding: '7px 11px', borderRadius: 6, border: `1px solid ${an ? '#d8c39a' : '#3a4640'}`,
  background: an ? '#3b3325' : '#141a17', color: '#e6ddc9', font: '13px system-ui, sans-serif', cursor: 'pointer',
});
const zeile: React.CSSProperties = { display: 'grid', gap: 6, alignItems: 'center' };
const ZEICHEN = 'abcdefghijklmnopqrstuvwxyzäöüß -';
const HAUT_SCHRITT = 0.01;
/** D1355: Die Stoffe der feinen Figuren sind dunkler als die alten, bei 1 stand die Figur schwarz vor dem Hintergrund. */
const BELICHTUNG = 2.4;
const titel: React.CSSProperties = { font: '11px system-ui, sans-serif', letterSpacing: 1, color: '#9b937f', textTransform: 'uppercase', marginTop: 10 };

export function HeldEditor({ start, onFertig, onGalerie }: { start?: HeldWahl | null; onFertig: (w: HeldWahl) => void;
  /** D187: Figur und Waffen in der Galerie ansehen — Waffen, Angriffe, alle vier Kameras. */
  onGalerie?: (w: HeldWahl) => void }) {
  // `&haut=0.1` setzt den Hautton vor (Messlauf, D176).
  const [w, setW] = useState<HeldWahl>(() => {
    const h = new URLSearchParams(location.search).get('haut');
    const basis = start ?? STANDARD_HELD;
    return h !== null && Number.isFinite(Number(h)) ? { ...basis, haut: Number(h) } : basis;
  });
  const rahmen = useRef<HTMLDivElement>(null);
  const titelId = useId();
  const pad = usePadHinweise();
  const [zeichen, setZeichen] = useState(0);
  const ausgewaehlt = useRef(0);
  useLayoutEffect(() => {
    const editor = rahmen.current;
    if (!editor) return;
    const loese = bindeHeldEditor(window, editor, schritt => setW(alt => ({
      ...alt, haut: Math.round(Math.max(0, Math.min(1, alt.haut + schritt * HAUT_SCHRITT)) * 100) / 100,
    })), {
      // Acht feste Blickwinkel für die Vorschau, keine Bewegung der Spielfigur.
      drehe: schritt => { dreh.current += schritt * Math.PI / 4; },
      name: art => {
        if (art === 'vor' || art === 'zurueck') {
          ausgewaehlt.current = (ausgewaehlt.current + ZEICHEN.length + (art === 'vor' ? 1 : -1)) % ZEICHEN.length;
          setZeichen(ausgewaehlt.current);
          return;
        }
        const zeichen = ZEICHEN[ausgewaehlt.current];
        setW(alt => {
          if (art === 'tilge') return { ...alt, name: Array.from(alt.name).slice(0, -1).join('') };
          const neu = alt.name + (!alt.name || /[ -]$/.test(alt.name) ? zeichen.toUpperCase() : zeichen);
          return neu.length <= 24 ? { ...alt, name: neu } : alt;
        });
      },
    });
    const anfang = editor.querySelector<HTMLElement>('[data-held-geschlecht][aria-pressed="true"]')
      ?? editor.querySelector<HTMLElement>('[data-held-geschlecht]');
    anfang?.focus();
    return () => {
      loese();
      const dokument = editor.ownerDocument;
      const spielfeld = editor.closest<HTMLElement>('main[aria-label="Spielfeld"]');
      if (spielfeld && editor.contains(dokument.activeElement)) requestAnimationFrame(() => {
        if (!editor.isConnected) fokussiereSpielfeld(dokument, spielfeld);
      });
    };
  }, []);
  // Die Figur schaut nach −Z, die Kamera steht auf +Z: halbe Drehung, damit man ins Gesicht sieht.
  const dreh = useRef(Math.PI);
  const [ansicht, setAnsicht] = useState<HeldAnsicht>(() =>
    new URLSearchParams(location.search).get('ansicht') === 'gesicht' ? 'gesicht' : 'ganz');
  function waehleAnsicht(neu: HeldAnsicht) {
    dreh.current = Math.PI;
    setAnsicht(neu);
  }
  const ziehen = useRef<number | null>(null);
  const setze = <K extends keyof HeldWahl>(k: K, v: HeldWahl[K]) => setW(alt => ({ ...alt, [k]: v }));
  const traegt = gezeigteFrisur(w, !bartMoeglich(w)); // D1340: die gespeicherte Wahl bleibt, gezeigt wird, was auf dem Kopf sitzt
  const geschlecht = (g: Geschlecht) => setW(alt => ({
    ...alt, geschlecht: g, koerper: g === 'n' ? alt.koerper : g,
    bart: g === 'w' ? false : alt.bart,
    name: alt.name === STANDARD_HELD.name || alt.name === 'Wanderer' || alt.name === 'Wandernde'
      ? (g === 'm' ? 'Wanderer' : g === 'w' ? 'Wanderin' : 'Wandernde') : alt.name,
  }));

  return (
    <div ref={rahmen} data-held-editor role="dialog" aria-modal="true" aria-labelledby={titelId} style={{
      position: 'fixed', inset: 0, zIndex: 40, display: 'grid', background: '#0b0f0d',
      color: '#e6ddc9', overflow: 'hidden',
    }}>
      <div
        style={{ minWidth: 0, minHeight: 0, position: 'relative', touchAction: 'none' }}
        onPointerDown={e => { ziehen.current = e.clientX; }}
        onPointerMove={e => { if (ziehen.current !== null) { dreh.current += (e.clientX - ziehen.current) * 0.01; ziehen.current = e.clientX; } }}
        onPointerUp={() => { ziehen.current = null; }}
        onPointerLeave={() => { ziehen.current = null; }}
      >
        <Canvas dpr={[1, 2]} shadows gl={{ ...glPruefung(), toneMappingExposure: BELICHTUNG }}>
          <VorschauKamera ansicht={ansicht} />
          <color attach="background" args={[OBERFLAECHE ? '#1e2023' : '#202622']} />
          <hemisphereLight args={['#e3e5e3', '#77716a', 1.05]} />
          <directionalLight position={[2, 2.9, 3.5]} intensity={1.75} color="#fff4e8"
                            castShadow shadow-normalBias={0.02} />
          <directionalLight position={[-2, 1.8, 3.2]} intensity={0.65} color="#e5edf5" />
          <directionalLight position={[-1.8, 2.5, -2.4]} intensity={0.65} color="#dbe5e8" />
          <mesh rotation-x={-Math.PI / 2} receiveShadow><circleGeometry args={[1.2, 40]} /><meshStandardMaterial color="#2a2f2b" /></mesh>
          <Suspense fallback={null}><Vorschau wahl={w} dreh={dreh} /></Suspense>
        </Canvas>
        <div style={{ position: 'absolute', bottom: 10, width: '100%', textAlign: 'center', font: '11px system-ui', color: '#8d8674' }}>
          {pad ? 'LB / RB drehen' : 'ziehen zum Drehen'}
        </div>
      </div>
      <div style={{ minHeight: 0, minWidth: 0, overflowY: 'auto', padding: '18px 18px 24px', scrollPaddingBlock: 12 }}>
        <div id={titelId} className={OBERFLAECHE ? 'of-rubrik' : undefined} style={{ font: '600 20px Georgia, serif', letterSpacing: 0.5 }}>Figur erstellen</div>
        <div style={{ font: '11px system-ui, sans-serif', color: '#b3aa95', marginTop: 6 }}>
          {pad ? PAD_WAHL + ' · B zum Aufbruch' : 'Tab / Steuerkreuz wählen · Eingabe / A bestätigen · Haut mit ←/→'}
        </div>
        <div style={titel}>Name</div>
        <input aria-label="Name" value={w.name} maxLength={24} onChange={e => setze('name', e.target.value)} style={{
          width: '100%', padding: '8px 10px', background: '#141a17', color: '#e6ddc9',
          border: '1px solid #3a4640', borderRadius: 6, font: '15px system-ui', boxSizing: 'border-box',
        }} />
        {pad && <div style={{ fontSize: 12, marginTop: 6 }}>
          ← {ZEICHEN[zeichen] === ' ' ? 'Leerzeichen' : ZEICHEN[zeichen]} → · A schreiben · X löschen · ↓ weiter
        </div>}
        <div style={titel}>Geschlecht</div>
        <div style={zeile}>
          {([['w', 'weiblich'], ['m', 'männlich'], ['n', 'neutral']] as const).map(([g, t]) => (
            <button key={g} data-held-geschlecht aria-pressed={w.geschlecht === g} style={knopf(w.geschlecht === g)} onClick={() => geschlecht(g)}>{t}</button>))}
        </div>
        <div style={titel}>Körper</div>
        <div style={zeile}>
          {([['w', 'schmal'], ['m', 'breit']] as const).map(([k, t]) => (
            <button key={k} aria-pressed={w.koerper === k} style={knopf(w.koerper === k)} onClick={() => setze('koerper', k)}>{t}</button>))}
        </div>
        <div style={titel}>Vorschau</div>
        <div style={zeile}>
          {([['ganz', 'Ganzkörper'], ['gesicht', 'Gesicht']] as const).map(([wahl, text]) => (
            <button key={wahl} type="button" aria-pressed={ansicht === wahl} style={knopf(ansicht === wahl)}
              onClick={() => waehleAnsicht(wahl)}>{text}</button>
          ))}
        </div>
        <div style={titel}>Kleidung</div>
        <div style={zeile}>
          {(Object.keys(KLEIDNAMEN) as Kleid[]).map(k => (
            <button key={k} aria-pressed={w.kleid === k} style={knopf(w.kleid === k)} onClick={() => setze('kleid', k)}>{KLEIDNAMEN[k]}</button>))}
        </div>
        <div style={titel}>Frisur</div>
        <div style={zeile}>
          {frisuren(w).map(h => (
            <button key={h} aria-pressed={traegt.haar === h} style={knopf(traegt.haar === h)} onClick={() => setze('haar', h as Haar)}>{haarname(h, w)}</button>))}
          {bartMoeglich(w) && <button aria-pressed={w.bart} style={knopf(w.bart)} onClick={() => setze('bart', !w.bart)}>Bart</button>}
        </div>
        <div style={titel}>Haarfarbe</div>
        <div style={zeile}>
          {HAARFARBEN.map(f => (
            <button key={f} aria-label={f} aria-pressed={w.haarfarbe === f} onClick={() => setze('haarfarbe', f)} style={{
              width: 28, height: 28, borderRadius: 14, background: f, cursor: 'pointer',
              border: `2px solid ${w.haarfarbe === f ? '#e6ddc9' : '#3a4640'}`,
            }} />))}
        </div>
        <div style={titel}>{pad ? 'Haut · ← →' : 'Haut'}</div>
        <input type="range" aria-label="Haut" min={0} max={1} step={HAUT_SCHRITT} value={w.haut} onChange={e => setze('haut', Number(e.target.value))}
               style={{ width: '100%' }} />
        <button data-aufbrechen={CONTROLLER ? '' : undefined} onClick={() => onFertig({ ...w, name: w.name.trim() || STANDARD_HELD.name })} style={{
          ...knopf(true), marginTop: 22, width: '100%', padding: '12px', font: '600 15px system-ui',
          background: '#5a4a2c',
        }}>Aufbrechen</button>
        {onGalerie && (
          <button onClick={() => onGalerie({ ...w, name: w.name.trim() || STANDARD_HELD.name })} style={{
            ...knopf(false), marginTop: 8, width: '100%', padding: '10px', font: '500 14px system-ui',
          }}>{OBERFLAECHE ? 'Figur mit Waffen ansehen' : 'Galerie: Figur mit Waffen ansehen'}</button>
        )}
      </div>
      <style>{`
        [data-held-editor] { grid-template-columns: minmax(0, 1fr) min(51%, 460px); grid-template-rows: minmax(0, 1fr); }
        @media (max-width: 559px) {
          [data-held-editor] { grid-template-columns: minmax(0, 1fr); grid-template-rows: 40% minmax(0, 1fr); }
        }
        [data-held-editor] :is(button, input):focus { outline: 2px solid #d8c39a; outline-offset: 2px; }
      `}</style>
    </div>
  );
}
