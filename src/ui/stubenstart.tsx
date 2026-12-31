/**
 * BRACHLAND: Die Stube erscheint erst, wenn Raum und Person fertig sind (D1729), nur mit `?stubenstart=1`.
 *
 * Gemessen am 30.12.2026 unter Windows (`tools/mess/stubenstart.ts`): Die neue Leinwand lag sofort schwarz über dem Spielbild, dann kamen
 * der leere Raum und die Person mit ausgebreiteten Armen. Den größten Teil der Wartezeit übersetzt der Treiber Programme.
 * Hier zeichnet die Leinwand zunächst nicht. Erst wenn alles hängt, übersetzt `uebersetze` nebenher, einige verborgene Bilder
 * legen Schatten und Bilder auf die Karte, dann erscheint alles zusammen. Bis dahin bleibt das Spielbild stehen.
 */
import { Component, useEffect, useRef, type ReactNode } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { uebersetze } from '../scenes/vorladen.js';

/** Setzung der Leitung: Danach erscheint, was fertig ist. */
export const STUBENFRIST_MS = 8000;
const VERBORGENE_BILDER = 2;

/** `ruht`: fertig gebaut, aber niemand ist eingetreten. Dann steht die Leinwand still. */
export type Stubenstufe = 'baut' | 'zeichnet' | 'offen' | 'ruht';
export interface Stubenmeldung { raum: Promise<void>; person: Promise<void>; raumDa(): void; personDa(): void }

export function baueStubenmeldung(mitPerson: boolean): Stubenmeldung {
  let raumDa!: () => void, personDa!: () => void;
  const raum = new Promise<void>(ok => { raumDa = ok; }), person = new Promise<void>(ok => { personDa = ok; });
  if (!mitPerson) personDa();
  return { raum, person, raumDa, personDa };
}

/** Wartet auf Raum, Person und Programme, höchstens bis zur Frist. `false`: vorher geschlossen. */
export async function warteAufStube(m: Stubenmeldung, programme: () => Promise<unknown>, abbruch: AbortSignal, frist = STUBENFRIST_MS): Promise<boolean> {
  if (abbruch.aborted) return false;
  let uhr: ReturnType<typeof setTimeout> | undefined, ende!: () => void;
  const schluss = new Promise<void>(ok => { ende = ok; uhr = setTimeout(ok, frist); abbruch.addEventListener('abort', ende, { once: true }); });
  const alles = Promise.all([m.raum, m.person]).then(() => abbruch.aborted ? undefined : programme())
    .catch(f => { console.warn('Stube ohne Vorlauf', f); });
  await Promise.race([alles, schluss]);
  clearTimeout(uhr); abbruch.removeEventListener('abort', ende);
  return !abbruch.aborted;
}

/**
 * Schattenprogramme kennt `compileAsync` nicht, sie entstehen beim Zeichnen und halten dabei an. Alle zusammen wären das über eine Sekunde
 * ohne Eingabe. Darum je verborgenem Bild nur eine Sorte Schattenwerfer. Liefert die Sorten, bis dahin wirft nichts Schatten.
 */
export function teileSchattenwerfer(szene: THREE.Object3D): THREE.Mesh[][] {
  const sorten = new Map<string, THREE.Mesh[]>();
  szene.traverse(o => {
    if (!(o instanceof THREE.Mesh) || !o.castShadow) return;
    const stoffe = ([o.material].flat() as THREE.MeshStandardMaterial[]).map(m => [m.side, m.shadowSide, m.alphaTest > 0 || m.alphaToCoverage, !!m.map, !!m.alphaMap]);
    const sorte = JSON.stringify([o instanceof THREE.SkinnedMesh, o.geometry.morphAttributes.position?.length, o.geometry.morphAttributes.normal?.length, stoffe]);
    sorten.set(sorte, [...sorten.get(sorte) ?? [], o]);
    o.castShadow = false;
  });
  return [...sorten.values()];
}

/**
 * Glänzende Stoffe mit eigenem Spiegelbild: three.js rechnet es beim ersten Gebrauch klein und übersetzt dafür Programme, auf die es anhält.
 * Gemessen am 31.12.2026: 0,6 s in der Wirtsstube. Derselbe Rechner läuft hier vorab, übersetzt aber nur und zeichnet nicht.
 * Liefert das Aufräumen; bis dahin bleiben die Programme im Vorrat.
 */
export async function uebersetzeSpiegel(gl: THREE.WebGLRenderer, szene: THREE.Object3D): Promise<() => void> {
  let karte: THREE.Texture | undefined;
  szene.traverse(o => { if (o instanceof THREE.Mesh) for (const m of [o.material].flat() as THREE.MeshStandardMaterial[]) if (m.envMap?.mapping === THREE.EquirectangularReflectionMapping) karte = m.envMap; });
  if (!karte) return () => {};
  const fertig = new Map<unknown, Promise<unknown>>(), probe = Object.create(gl) as THREE.WebGLRenderer;
  probe.render = (o, kamera) => { const stoff = (o as THREE.Mesh).material; if (!fertig.has(stoff)) fertig.set(stoff, gl.compileAsync(o, kamera)); };
  const rechner = new THREE.PMREMGenerator(probe), ziel = rechner.fromEquirectangular(karte);
  await Promise.all(fertig.values());
  return () => { ziel.dispose(); rechner.dispose(); };
}

/** Sitzt in der Leinwand und schaltet die Stufen weiter. */
export function Stubentor({ meldung, stufe, setze, gezeigt = true }: { meldung: Stubenmeldung; stufe: Stubenstufe; setze: (s: Stubenstufe) => void; gezeigt?: boolean }) {
  const { gl, scene, camera, invalidate } = useThree();
  const bilder = useRef(0), werfer = useRef<THREE.Mesh[][]>(null);
  useEffect(() => {
    const abbruch = new AbortController();
    const programme = async () => { const raeume = await uebersetzeSpiegel(gl, scene); try { if (!abbruch.signal.aborted) await uebersetze(gl, scene, camera, scene, null); } finally { raeume(); } };
    void warteAufStube(meldung, programme, abbruch.signal).then(ok => { if (ok) setze('zeichnet'); });
    return () => abbruch.abort();
  }, [meldung, gl, scene, camera, setze]);
  useEffect(() => { if (stufe !== 'baut' && stufe !== 'ruht') invalidate(); }, [stufe, invalidate]);
  // Beim Eintreten erst verborgen neu zeichnen: Im alten Bild steht die Kamera noch am letzten Platz.
  useEffect(() => { if (gezeigt && stufe === 'ruht') { bilder.current = 1; setze('zeichnet'); } else if (!gezeigt && stufe === 'offen') setze('ruht'); }, [gezeigt, stufe, setze]);
  // Läuft vor dem Zeichnen: Nach der letzten Sorte stehen noch zwei Bilder fertig, dann erst sieht man die Stube.
  useFrame(() => {
    if (stufe !== 'zeichnet') return;
    const sorte = (werfer.current ??= teileSchattenwerfer(scene)).pop();
    if (sorte) for (const o of sorte) o.castShadow = true;
    else if (bilder.current++ >= VERBORGENE_BILDER) { setze(gezeigt ? 'offen' : 'ruht'); return; }
    invalidate();
  });
  return null;
}

/** Fehlt ein Modell, fehlt nur dieses. Ohne die Grenze risse der Ladefehler das ganze Spiel mit. */
export class Stubengrenze extends Component<{ children: ReactNode; beiFehler: () => void }, { fehlt: boolean }> {
  override state = { fehlt: false };
  static getDerivedStateFromError() { return { fehlt: true }; }
  override componentDidCatch(f: unknown) { console.warn('Stube unvollständig', f); this.props.beiFehler(); }
  override render() { return this.state.fehlt ? null : this.props.children; }
}
