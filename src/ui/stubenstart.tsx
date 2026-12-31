/**
 * BRACHLAND: Die Stube erscheint erst, wenn Raum und Person fertig sind (D1729), nur mit `?stubenstart=1`.
 *
 * Gemessen am 30.12.2026 unter Windows (`tools/mess/stubenstart.ts`): Die neue Leinwand lag sofort schwarz über dem Spielbild, dann kamen
 * der leere Raum und die Person mit ausgebreiteten Armen. Den größten Teil der Wartezeit übersetzt der Treiber Programme.
 * Hier zeichnet die Leinwand zunächst nicht. Erst wenn alles hängt, übersetzt `uebersetze` nebenher, einige verborgene Bilder
 * legen Schatten und Bilder auf die Karte, dann erscheint alles zusammen. Bis dahin bleibt das Spielbild stehen.
 */
import { Component, useEffect, useMemo, useRef, type ReactNode } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { uebersetze } from '../scenes/vorladen.js';
import { bautNebenher, inHaeppchen, naechstesBild } from '../world/stubenbau.js';

/** Setzung der Leitung: Danach erscheint, was fertig ist. */
export const STUBENFRIST_MS = 8000;
/** So lange darf ein Raum, der vor der Tür nicht fertig wurde, nach dem Eintreten noch bauen. Setzung nach dem Ziel „unter 2 s“. */
export const NACHFRIST_MS = 2000;
const VERBORGENE_BILDER = 2;
/** Werkstoffe je verborgenem Bild. Setzung: Rund 60 in der Wirtsstube sind so in einer halben Sekunde durch. */
const SORTEN_JE_BILD = 2;

/** `ruht`: fertig gebaut, aber niemand ist eingetreten. Dann steht die Leinwand still. */
export type Stubenstufe = 'baut' | 'zeichnet' | 'offen' | 'ruht';
export interface Stubenmeldung { raum: Promise<void>; person: Promise<void>; raumDa(): void; personDa(): void }

export function baueStubenmeldung(mitPerson: boolean): Stubenmeldung {
  let raumDa!: () => void, personDa!: () => void;
  const raum = new Promise<void>(ok => { raumDa = ok; }), person = new Promise<void>(ok => { personDa = ok; });
  if (!mitPerson) personDa();
  return { raum, person, raumDa, personDa };
}

/**
 * Wartet auf Raum, Person und Programme, höchstens bis zur Frist. `false`: vorher geschlossen.
 * Vor der Tür drängt nichts, dort gilt keine Frist: Ein halb fertiger Raum gälte sonst als fertig, und beim Eintreten fiele der Rest auf
 * einen Schlag an. `eingetreten` startet sie; was seit dem Beginn verstrich, zählt mit, die Nachfrist bleibt in jedem Fall.
 */
export async function warteAufStube(m: Stubenmeldung, programme: () => Promise<unknown>, abbruch: AbortSignal, frist = STUBENFRIST_MS, eingetreten?: Promise<void>): Promise<boolean> {
  if (abbruch.aborted) return false;
  let uhr: ReturnType<typeof setTimeout> | undefined, ende!: () => void, vorbei = false;
  const beginn = performance.now();
  const schluss = new Promise<void>(ok => { ende = ok; abbruch.addEventListener('abort', ende, { once: true }); });
  if (eingetreten) void eingetreten.then(() => { if (!vorbei) uhr = setTimeout(ende, Math.max(frist - (performance.now() - beginn), Math.min(frist, NACHFRIST_MS))); });
  else uhr = setTimeout(ende, frist);
  const alles = Promise.all([m.raum, m.person]).then(() => abbruch.aborted ? undefined : programme())
    .catch(f => { console.warn('Stube ohne Vorlauf', f); });
  await Promise.race([alles, schluss]);
  vorbei = true; clearTimeout(uhr); abbruch.removeEventListener('abort', ende);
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

const SCHATTENSEITE = { [THREE.FrontSide]: THREE.BackSide, [THREE.BackSide]: THREE.FrontSide, [THREE.DoubleSide]: THREE.DoubleSide } as const;
/**
 * Übersetzt die Programme der Schattenkarten vorab. three.js legt sie sonst erst beim Zeichnen an und hält dabei an: 0,6 s in der Wirtsstube,
 * draußen vor der Tür (gemessen am 31.12.2026). Programme gelten je Schlüssel, nicht je Werkstoff. Darum genügt je Sorte ein eigener
 * Tiefenstoff an einer Attrappe. Liefert das Aufräumen, erst nach dem ersten Schattenbild aufrufen: Bis dahin hält er das Programm im Vorrat.
 */
export function uebersetzeSchatten(gl: THREE.WebGLRenderer, szene: THREE.Scene, kamera: THREE.Camera): () => void {
  const licht = new Set<boolean>(), sorten = new Map<string, THREE.Object3D>(), stoffe: THREE.Material[] = [];
  szene.traverseVisible(o => { if (o instanceof THREE.Light && o.castShadow) licht.add(o instanceof THREE.PointLight); });
  if (!licht.size) return () => {};
  szene.traverse(o => {
    if (!(o instanceof THREE.Mesh) || !o.castShadow) return;
    const g = o.geometry as THREE.BufferGeometry;
    for (const m of [o.material].flat() as THREE.MeshStandardMaterial[]) for (const punkt of licht) {
      const eigen = (punkt ? o.customDistanceMaterial : o.customDepthMaterial) as THREE.Material | undefined, seite = m.shadowSide ?? SCHATTENSEITE[m.side], schwelle = m.alphaToCoverage ? .5 : m.alphaTest;
      const sorte = JSON.stringify([punkt, eigen?.uuid, seite, schwelle > 0, m.map && [m.map.channel, m.map.colorSpace], m.alphaMap?.channel, o instanceof THREE.SkinnedMesh, o instanceof THREE.InstancedMesh, !!(o as unknown as THREE.InstancedMesh).instanceColor,
        !!g.attributes.normal, !!g.attributes.tangent, g.morphAttributes.position?.length, g.morphAttributes.normal?.length]);
      if (sorten.has(sorte)) continue;
      const tiefe = eigen ?? Object.assign(punkt ? new THREE.MeshDistanceMaterial() : new THREE.MeshDepthMaterial(), { side: seite, alphaTest: schwelle, map: m.map, alphaMap: m.alphaMap });
      if (!eigen) stoffe.push(tiefe);
      sorten.set(sorte, Object.assign(Object.create(o) as THREE.Mesh, { material: tiefe, children: [] }));
    }
  });
  // Wie im Schattenbild: in ein Ziel gezeichnet, also ohne Tonkurve.
  const gruppe = new THREE.Group(), ziel = new THREE.WebGLRenderTarget(1, 1), vorher = gl.getRenderTarget();
  gruppe.children = [...sorten.values()];
  gl.setRenderTarget(ziel); try { gl.compile(gruppe, kamera, szene); } finally { gl.setRenderTarget(vorher); ziel.dispose(); }
  return () => { for (const s of stoffe) s.dispose(); };
}

/**
 * Gibt die Programme der Stube einzeln in Auftrag. `compileAsync` allein tut das für alle in einem Zug und hielt das Spiel vor der Tür 0,36 s an
 * (Wirtsstube, gemessen am 31.12.2026), fast nur mit der Übergabe der Texte an den Treiber. Danach findet `uebersetze` alles im Vorrat.
 */
export function* programmschritte(gl: THREE.WebGLRenderer, szene: THREE.Scene, kamera: THREE.Camera): Generator<void, void> {
  const teile: THREE.Object3D[] = [], bekannt = new Set<string>();
  szene.traverse(o => {
    const { material, geometry: g } = o as THREE.Mesh; if (!material) return;
    // Wovon das Programm außer vom Werkstoff noch abhängt.
    const sorte = [[material].flat().map(m => m.uuid), o.type, !!(o as THREE.InstancedMesh).isInstancedMesh, o.receiveShadow, !!(o as THREE.InstancedMesh).instanceColor, Object.keys(g?.attributes ?? {}).sort(), Object.keys(g?.morphAttributes ?? {})].join();
    if (!bekannt.has(sorte)) { bekannt.add(sorte); teile.push(o); }
  });
  for (const o of teile) {
    const vorher = gl.getRenderTarget(); gl.setRenderTarget(null);
    try { gl.compile(Object.assign(Object.create(o) as THREE.Object3D, { children: [] }), kamera, szene); } finally { gl.setRenderTarget(vorher); }
    yield;
  }
}

/**
 * `compileAsync` wartet je Werkstoff nur auf das zuletzt angelegte Programm. Hier auf alle, sonst hält das erste Bild auf die übrigen an.
 * Beim ersten Gebrauch fragt three.js jedes Programm nach seinen Eingängen und wartet dabei auf die Grafikkarte, 10 bis 20 ms je Programm.
 * Das geschieht schon hier, einzeln und mit Pausen; danach liegt die Antwort im Vorrat.
 */
export async function alleProgrammeBereit(gl: THREE.WebGLRenderer, abbruch: AbortSignal) {
  const alle = () => (gl.info.programs ?? []) as unknown as { isReady(): boolean; getUniforms(): unknown }[], bekannt = new Set<unknown>();
  while (!abbruch.aborted) {
    const offen = alle().filter(p => !bekannt.has(p)); if (!offen.length) return;
    const p = offen.find(q => q.isReady());
    if (p) { p.getUniforms(); bekannt.add(p); await naechstesBild(); } else await new Promise(ok => setTimeout(ok, 16));
  }
}

/** Alles Sichtbare, nach Werkstoff sortiert und ausgeblendet. Je Bild kommen einige Sorten dazu, sonst lädt das erste Bild alle Texturen und Netze auf einmal hoch. */
export function teileWerkstoffe(szene: THREE.Object3D): (() => void)[] {
  const sorten = new Map<string, (() => void)[]>();
  szene.traverse(o => {
    const stoff = [(o as THREE.Mesh).material].flat()[0]; if (!stoff) return;
    const maske = o.layers.mask; o.layers.mask = 0;
    sorten.set(stoff.uuid, [...sorten.get(stoff.uuid) ?? [], () => { o.layers.mask = maske; }]);
  });
  return [...sorten.values()].map(s => () => { for (const zeige of s) zeige(); });
}

/** Sitzt in der Leinwand und schaltet die Stufen weiter. */
export function Stubentor({ meldung, stufe, setze, gezeigt = true }: { meldung: Stubenmeldung; stufe: Stubenstufe; setze: (s: Stubenstufe) => void; gezeigt?: boolean }) {
  const { gl, scene, camera, invalidate } = useThree();
  const bilder = useRef(0), werfer = useRef<THREE.Mesh[][]>(null), tiefen = useRef<() => void>(null), stoffe = useRef<(() => void)[]>(null);
  const eintritt = useMemo(() => { let da!: () => void; return { warte: new Promise<void>(ok => { da = ok; }), da: () => da() }; }, [meldung]);
  useEffect(() => { if (gezeigt) eintritt.da(); }, [gezeigt, eintritt]);
  useEffect(() => bautNebenher(!gezeigt), [gezeigt]);
  useEffect(() => {
    const abbruch = new AbortController();
    // Die erste Frage danach wartet auf die Grafikkarte: 0,17 s mitten im Zeichnen, hier ist ihre Warteschlange noch leer.
    gl.capabilities.getMaxAnisotropy();
    const programme = async () => { const raeume = await uebersetzeSpiegel(gl, scene); try { if (!abbruch.signal.aborted) await inHaeppchen(programmschritte(gl, scene, camera), abbruch.signal); if (!abbruch.signal.aborted) { const fertig = uebersetze(gl, scene, camera, scene, null); tiefen.current = uebersetzeSchatten(gl, scene, camera); await fertig; await alleProgrammeBereit(gl, abbruch.signal); } } finally { raeume(); } };
    void warteAufStube(meldung, programme, abbruch.signal, STUBENFRIST_MS, eintritt.warte).then(ok => { if (ok) setze('zeichnet'); });
    return () => { abbruch.abort(); tiefen.current?.(); tiefen.current = null; for (const zeige of stoffe.current?.splice(0) ?? []) zeige(); };
  }, [meldung, eintritt, gl, scene, camera, setze]);
  useEffect(() => { if (stufe !== 'baut' && stufe !== 'ruht') invalidate(); }, [stufe, invalidate]);
  // Beim Eintreten erst verborgen neu zeichnen: Im alten Bild steht die Kamera noch am letzten Platz.
  useEffect(() => { if (gezeigt && stufe === 'ruht') { bilder.current = 1; setze('zeichnet'); } else if (!gezeigt && stufe === 'offen') setze('ruht'); }, [gezeigt, stufe, setze]);
  // Läuft vor dem Zeichnen: Nach der letzten Sorte stehen noch zwei Bilder fertig, dann erst sieht man die Stube.
  useFrame(() => {
    if (stufe !== 'zeichnet') return;
    werfer.current ??= teileSchattenwerfer(scene); stoffe.current ??= teileWerkstoffe(scene);
    const sorten = stoffe.current.splice(0, gezeigt ? SORTEN_JE_BILD : 1), sorte = sorten.length ? undefined : werfer.current.pop();
    if (sorten.length) for (const zeige of sorten) zeige();
    else if (sorte) for (const o of sorte) o.castShadow = true;
    else if (bilder.current++ >= VERBORGENE_BILDER) { tiefen.current?.(); tiefen.current = null; setze(gezeigt ? 'offen' : 'ruht'); return; }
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
