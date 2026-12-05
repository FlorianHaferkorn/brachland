/**
 * BRACHLAND — Zielbild-Tiere im Spiel (D576), ohne Renderer: `public/creatures/kampf/<tier>-zb.glb` gegen das alte
 * Kampfmodell `<tier>.glb`.
 *
 *  1. **Skelett und Clips unverändert:** gleiche Knochen, gleiche Eltern, gleiche Clips mit gleicher Länge, jeder
 *     Drehkanal Wert für Wert gleich; Verschiebungskanäle nur um einen festen Betrag je Kanal versetzt (das Gelenk
 *     sitzt an der Anatomie des neuen Körpers, die Bewegung im Clip bleibt dieselbe).
 *  2. **Laufzeit greift** (D458): jeder Knochen von `RIG_VIERBEINER` da, vier Sohlenpunkte in der Ruhe am Boden,
 *     Schritt und Galopp am Clip messbar, Galopp schneller.
 *  3. **Netz im Budget:** LOD0 und LOD1 (`<Knoten>_LOD1`, derselbe Skin), Körpermaterial mit Farb-, Normal- und
 *     Rauheitskarte, genau ein Signalmaterial (leuchtet), Gewichte je Ecke summieren zu 1.
 */
import { existsSync, readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { NodeIO, type Document } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import { RIG_VIERBEINER } from '../src/figur/vierbeiner.js';
import { GEGNERBILD } from '../src/figur/gegnerwerte.js';
import { fussKnoten, messeGang } from '../src/figur/laufzeit.js';

let bestanden = 0, gefallen = 0;
function pruefe(name: string, ok: boolean, hinweis = '') {
  if (ok) { bestanden++; return; }
  gefallen++;
  console.log(`  ✗ ${name}${hinweis ? ` — ${hinweis}` : ''}`);
}

/** Harte Obergrenzen je Tier (D576), Signalpunkte eingerechnet. LOD0 = `BUDGET` in `tools/tierspiel.py`; LOD1 liegt über
 *  dem dortigen Ziel, weil die losen Befallschalen ihre Mindestform behalten (gemessen 3597 / 2371, Grenze knapp darüber).
 *  KB: drei Karten 1024² WebP ≈ 450–590 KB, dazu zwei LOD und die sieben Clips. */
const BUDGET: Record<string, { lod0: number; lod1: number; kb: number }> = {
  grathorn: { lod0: 9000, lod1: 3700, kb: 1100 },
  spuerfuchs: { lod0: 7000, lod1: 2500, kb: 900 },
};

await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
(globalThis as unknown as { self: unknown }).self = globalThis;
const lade = async (f: string) => {
  const b = readFileSync(f);
  // Ohne Browser lädt der GLTFLoader keine Bilder; die Karten prüft Teil 3 an der Datei.
  const warn = console.warn, fehler = console.error; console.error = (...a: unknown[]) => { if (!a.map(String).join(' ').includes("Couldn't load texture")) fehler(...a); }; console.warn = (...a: unknown[]) => { if (!a.map(String).join(' ').includes("Couldn't load texture")) warn(...a); };
  try { return await ladeRoh(b); } finally { console.warn = warn; console.error = fehler; }
};
const ladeRoh = async (b: Buffer) => {
  const l = new GLTFLoader(); l.setMeshoptDecoder(MeshoptDecoder);
  return await new Promise<{ scene: THREE.Object3D; animations: THREE.AnimationClip[] }>((ok, err) =>
    l.parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer, '', g => ok(g as never), err));
};
const kanaele = (d: Document) => {
  const m = new Map<string, Float32Array>();
  for (const a of d.getRoot().listAnimations()) for (const c of a.listChannels())
    m.set(`${a.getName()}|${c.getTargetNode()?.getName()}|${c.getTargetPath()}`, c.getSampler()!.getOutput()!.getArray() as Float32Array);
  return m;
};

const gemessen: string[] = [];
let geprueft = 0;
for (const tier of Object.keys(BUDGET)) {
  const pfad = `public/creatures/kampf/${tier}-zb.glb`;
  if (!existsSync(pfad)) { console.log(`  · ${tier}: kein Zielbild-Modell (${pfad})`); continue; }
  geprueft++;
  const alt = await io.read(`public/creatures/kampf/${tier}.glb`), neu = await io.read(pfad);
  // 1. Skelett und Clips
  const gelenke = (d: Document) => d.getRoot().listSkins()[0].listJoints().map(j => `${j.getName()}<${j.getParentNode()?.getName()}`);
  pruefe(`${tier}: gleiche Knochen und Eltern`, gelenke(alt).join() === gelenke(neu).join());
  const clips = (d: Document) => d.getRoot().listAnimations().map(a => `${a.getName()}:${Math.max(...a.listSamplers().map(s => s.getInput()!.getMax([0])[0])).toFixed(3)}`).sort();
  pruefe(`${tier}: gleiche Clips, gleiche Länge`, clips(alt).join() === clips(neu).join(), clips(neu).join());
  const ka = kanaele(alt), kn = kanaele(neu);
  let drehAb = 0, versatzStreu = 0, fehlt = 0;
  for (const [k, a] of ka) {
    const b = kn.get(k); if (!b || b.length !== a.length) { fehlt++; continue; }
    if (k.endsWith('|rotation')) for (let i = 0; i < a.length; i++) drehAb = Math.max(drehAb, Math.abs(a[i] - b[i]));
    else if (k.endsWith('|translation')) for (let i = 3; i < a.length; i++) versatzStreu = Math.max(versatzStreu, Math.abs((b[i] - a[i]) - (b[i % 3] - a[i % 3])));
  }
  pruefe(`${tier}: jeder Kanal da, gleich viele Schlüssel`, fehlt === 0 && ka.size === kn.size, `${fehlt} fehlen`);
  pruefe(`${tier}: Drehkanäle gleich (±0,002)`, drehAb < 2e-3, drehAb.toExponential(2));
  pruefe(`${tier}: Verschiebungskanäle nur fest versetzt (±1 mm)`, versatzStreu < 1e-3, versatzStreu.toExponential(2));
  // 3. Netz
  const r = neu.getRoot();
  const knoten = r.listNodes().filter(n => n.getSkin() && n.getMesh());
  const dreiecke = (n: typeof knoten[0]) => n.getMesh()!.listPrimitives().reduce((s, p) => s + p.getIndices()!.getCount() / 3, 0);
  const lod0 = knoten.find(n => !n.getName().endsWith('_LOD1')), lod1 = knoten.find(n => n.getName().endsWith('_LOD1'));
  const glieder = (n?: typeof knoten[0]) => n?.getSkin()?.listJoints().map(j => j.getName()).join() ?? '';
  pruefe(`${tier}: LOD0 und LOD1 an denselben Knochen`, !!lod0 && !!lod1 && glieder(lod0) === glieder(lod1) && glieder(lod0).length > 0);
  pruefe(`${tier}: LOD0 im Budget (${BUDGET[tier].lod0})`, !!lod0 && dreiecke(lod0) <= BUDGET[tier].lod0 && dreiecke(lod0) > BUDGET[tier].lod0 * 0.5, `${lod0 && dreiecke(lod0)}`);
  pruefe(`${tier}: LOD1 im Budget (${BUDGET[tier].lod1})`, !!lod1 && dreiecke(lod1) <= BUDGET[tier].lod1 && dreiecke(lod1) < dreiecke(lod0!) / 2, `${lod1 && dreiecke(lod1)}`);
  const kb = readFileSync(pfad).length / 1024;
  pruefe(`${tier}: Datei im Budget (${BUDGET[tier].kb} KB)`, kb <= BUDGET[tier].kb, `${kb.toFixed(0)} KB`);
  const koerper = r.listMaterials().find(m => m.getName() === `zielbild_${tier}`), signal = r.listMaterials().filter(m => m.getName() === 'zielbild_signal');
  pruefe(`${tier}: Körper mit Farb-, Normal- und Rauheitskarte (WebP)`, !!koerper && !!koerper.getBaseColorTexture() && !!koerper.getNormalTexture() && !!koerper.getMetallicRoughnessTexture()
    && r.listTextures().every(t => t.getMimeType() === 'image/webp'));
  pruefe(`${tier}: genau ein Signalmaterial, leuchtet`, signal.length === 1 && Math.max(...signal[0].getEmissiveFactor()) > 0.5);
  let summeAb = 0;
  for (const n of knoten) for (const p of n.getMesh()!.listPrimitives()) {
    const w = p.getAttribute('WEIGHTS_0')!, e = [0, 0, 0, 0];
    for (let i = 0; i < w.getCount(); i++) { w.getElement(i, e); summeAb = Math.max(summeAb, Math.abs(e[0] + e[1] + e[2] + e[3] - 1)); }
  }
  pruefe(`${tier}: Gewichte je Ecke summieren zu 1 (±0,02)`, summeAb < 0.02, summeAb.toFixed(3));
  // 2. Laufzeit
  const g = await lade(pfad);
  const namen = new Set<string>(); g.scene.traverse(o => namen.add(o.name));
  const plan = RIG_VIERBEINER;
  const knochen = [plan.becken, ...plan.wirbel, ...(plan.halsKette ?? [plan.hals]), plan.kopf, ...plan.beine.flatMap(b => [b.ober, b.unter])];
  pruefe(`${tier}: jeder Knochen des Rigplans da`, knochen.every(k => namen.has(k)), knochen.filter(k => !namen.has(k)).join(', '));
  const v = new THREE.Vector3();
  const fuesse = fussKnoten(g.scene, plan) as THREE.Object3D[];
  pruefe(`${tier}: vier Sohlenpunkte, in der Ruhe am Boden`, fuesse.length === 4 && fuesse.every(f => !!f && Math.abs(f.getWorldPosition(v).y) < 1e-3));
  const walk = g.animations.find(c => c.name === 'Walk')!, gal = g.animations.find(c => c.name === 'Gallop')!;
  const mw = messeGang(g.scene, walk, fuesse, GEGNERBILD.vierbeiner.gang.standHoehe), mg = messeGang(g.scene, gal, fuesse, GEGNERBILD.vierbeiner.gang.standHoehe);
  pruefe(`${tier}: Schritt und Galopp messbar, Galopp schneller`, mw.tempo !== null && mg.tempo !== null && mw.tempo > 0.3 && mg.tempo > mw.tempo * 1.5, `${mw.tempo} / ${mg.tempo}`);
  gemessen.push(`${tier}-zb Schritt ${mw.tempo?.toFixed(2)} / Galopp ${mg.tempo?.toFixed(2)} m/s`);
}
pruefe('mindestens ein Zielbild-Tier geprüft', geprueft > 0);

console.log(`\nTierspiel (D576): ${bestanden} bestanden, ${gefallen} gefallen${gemessen.length ? ` · ${gemessen.join(' · ')}` : ''}`);
if (gefallen) process.exit(1);
