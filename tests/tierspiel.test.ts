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
const BUDGET: Record<string, { lod0: number; lod1: number; kb: number; quelle: string }> = {
  // D591: LOD1 je Teil mit verschweissten Nähten — jetzt 2086 / 1616 / 1947 (vorher 3597 / 2371).
  grathorn: { lod0: 9000, lod1: 2300, kb: 1100, quelle: 'grathorn' },
  spuerfuchs: { lod0: 7000, lod1: 1900, kb: 900, quelle: 'spuerfuchs' },
  // D591: Der Wurzelkeiler am Skelett und mit den Clips des Wolfs (A-64 (1)).
  wurzelkeiler: { lod0: 8000, lod1: 2200, kb: 1100, quelle: 'k7-wolf' },
};
/**
 * D591: Verformung — Einknicken und Reissen an Schulter und Hüfte. Je Clip acht Bilder, CPU-Skinning des Körpernetzes
 * (LOD0; beim alten Modell alle Netze): ein Dreieck zählt als Riss oder Knick, wenn eine Kante länger als ×1,8 oder kürzer
 * als ×0,35 der Ruhe wird oder seine Fläche unter 15 % fällt. Gezählt nach Fläche in der Zone Schulter/Hüfte (Ecken, deren grösstes
 * Gewicht am Oberarm, Oberschenkel oder deren Eltern hängt). Vorgabe: höchstens ×1,25 des alten Kampfmodells oder
 * +0,2 % der Fläche; `Idle` steht fast still (< 0,2 %) — das fing den mehrfach addierten Gelenkversatz von D576.
 */
const RISS = { dehnung: 1.8, stauchung: 0.35, flaeche: 0.15, faktor: 1.25, zuschlag: 0.002, ruhe: 0.002 };
/** Anteil nach Fläche (Ruhe), nicht nach Zahl: ein dichteres Netz hat in derselben Falte mehr kleine Dreiecke. */
const ZONE = ['FrontUpperLegL', 'FrontUpperLegR', 'BackUpperLegL', 'BackUpperLegR'];
/** Anteil gerissener/geknickter Dreiecke in der Zone Schulter/Hüfte, schlimmstes Bild je Clip. */
function verformung(g: { scene: THREE.Object3D; animations: THREE.AnimationClip[] }, material: string | null): Record<'Idle' | 'Walk' | 'Gallop', number> | null {
  const netze: THREE.SkinnedMesh[] = [];
  g.scene.traverse(o => {
    const m = o as THREE.SkinnedMesh;
    if (!m.isSkinnedMesh) return;
    let l1 = false; for (let q: THREE.Object3D | null = m; q; q = q.parent) if (q.name.endsWith('_LOD1')) l1 = true;
    if (!l1 && (material === null || (m.material as THREE.Material).name === material)) netze.push(m);
  });
  if (!netze.length) return null;
  const v = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const daten = netze.map(nz => {
    const zone = new Set<number>();
    nz.skeleton.bones.forEach((k, i) => { if (ZONE.includes(k.name) || k.children.some(x => ZONE.includes(x.name))) zone.add(i); });
    const sk = nz.geometry.attributes.skinIndex, sw = nz.geometry.attributes.skinWeight, nv = nz.geometry.attributes.position.count;
    const inZone = new Uint8Array(nv);
    for (let i = 0; i < nv; i++) { let best = 0, bw = -1; for (let k = 0; k < 4; k++) if (sw.getComponent(i, k) > bw) { bw = sw.getComponent(i, k); best = sk.getComponent(i, k); } inZone[i] = zone.has(best) ? 1 : 0; }
    return { nz, nv, inZone, ruhe: new Float32Array(nv * 3), jetzt: new Float32Array(nv * 3) };
  });
  const lage = (feld: 'ruhe' | 'jetzt') => { g.scene.updateMatrixWorld(true); for (const d of daten) for (let i = 0; i < d.nv; i++) { d.nz.getVertexPosition(i, v); d[feld][i * 3] = v.x; d[feld][i * 3 + 1] = v.y; d[feld][i * 3 + 2] = v.z; } };
  const flaeche = (P: Float32Array, i: number, j: number, k: number) => { a.fromArray(P, i * 3); b.fromArray(P, j * 3).sub(a); c.fromArray(P, k * 3).sub(a); return b.cross(c).length() / 2; };
  const laenge = (P: Float32Array, i: number, j: number) => Math.hypot(P[i * 3] - P[j * 3], P[i * 3 + 1] - P[j * 3 + 1], P[i * 3 + 2] - P[j * 3 + 2]);
  lage('ruhe');
  const mixer = new THREE.AnimationMixer(g.scene);
  const aus = { Idle: 0, Walk: 0, Gallop: 0 };
  for (const name of ['Idle', 'Walk', 'Gallop'] as const) {
    const clip = g.animations.find(x => x.name === name); if (!clip) return null;
    const akt = mixer.clipAction(clip); akt.play();
    for (let f = 0; f < 8; f++) {
      mixer.setTime(clip.duration * f / 8); lage('jetzt');
      let riss = 0, n = 0;
      for (const d of daten) {
        const idx = d.nz.geometry.index!;
        for (let t = 0; t < idx.count; t += 3) {
          const i = idx.getX(t), j = idx.getX(t + 1), k = idx.getX(t + 2);
          if (!d.inZone[i]) continue;
          const f0 = flaeche(d.ruhe, i, j, k); if (f0 < 1e-9) continue;
          n += f0;
          let kaputt = flaeche(d.jetzt, i, j, k) < RISS.flaeche * f0;
          for (const [p1, p2] of [[i, j], [j, k], [k, i]]) { const q = laenge(d.jetzt, p1, p2) / Math.max(laenge(d.ruhe, p1, p2), 1e-9); if (q > RISS.dehnung || q < RISS.stauchung) kaputt = true; }
          if (kaputt) riss += f0;
        }
      }
      aus[name] = Math.max(aus[name], riss / Math.max(n, 1));
    }
    akt.stop(); mixer.uncacheAction(clip);
  }
  return aus;
}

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
  const alt = await io.read(`public/creatures/kampf/${BUDGET[tier].quelle}.glb`), neu = await io.read(pfad);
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
  // D591: … und zwar genau um den Versatz des Gelenks in der Ruhe (einmal, nicht je Clip, der den Accessor teilt).
  const ruheT = (d: Document) => new Map(d.getRoot().listNodes().map(n => [n.getName(), n.getTranslation()]));
  const ta = ruheT(alt), tn = ruheT(neu);
  let versatzAb = 0;
  for (const [k, a] of ka) {
    if (!k.endsWith('|translation')) continue;
    const b = kn.get(k), knoten = k.split('|')[1]; if (!b) continue;
    for (let i = 0; i < 3; i++) versatzAb = Math.max(versatzAb, Math.abs((b[i] - a[i]) - (tn.get(knoten)![i] - ta.get(knoten)![i])));
  }
  pruefe(`${tier}: Verschiebung = Gelenkversatz der Ruhe (±1 mm)`, versatzAb < 1e-3, versatzAb.toExponential(2));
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
  // D591: Atmung als Formschlüssel `atmen` an beiden LOD, höchstens 1 cm, Rücken fest; Fellkarten mit Alpha-Test.
  let atemMax = 0, atemDa = true;
  for (const n of knoten) {
    const me = n.getMesh()!;
    atemDa &&= (me.getExtras() as { targetNames?: string[] }).targetNames?.[0] === 'atmen';
    for (const p of me.listPrimitives()) {
      const t = p.listTargets()[0]?.getAttribute('POSITION'); if (!t) { atemDa = false; continue; }
      const e = [0, 0, 0];
      for (let i = 0; i < t.getCount(); i++) { t.getElement(i, e); atemMax = Math.max(atemMax, Math.hypot(e[0], e[1], e[2])); }
    }
  }
  pruefe(`${tier}: Formschlüssel „atmen“ an LOD0 und LOD1`, atemDa);
  pruefe(`${tier}: Atemweg 2–11 mm`, atemMax > 0.002 && atemMax < 0.011, `${(atemMax * 1000).toFixed(1)} mm`);
  const fell = r.listMaterials().find(m => m.getName() === `zielbild_fell_${tier}`);
  const fellPrim = lod0?.getMesh()!.listPrimitives().find(p => p.getMaterial() === fell);
  pruefe(`${tier}: Fellkarten nur an LOD0, Alpha-Test, Haarkarte, Farbe je Ecke`, !!fell && fell.getAlphaMode() === 'MASK' && !!fell.getBaseColorTexture()
    && !!fellPrim?.getAttribute('COLOR_0') && !lod1?.getMesh()!.listPrimitives().some(p => p.getMaterial() === fell));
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
  // D591: Verformung — Schulter und Hüfte im Schritt und Galopp nicht schlechter als das alte Kampfmodell, `Idle` ruhig.
  const alter = await lade(`public/creatures/kampf/${BUDGET[tier].quelle}.glb`);
  const vn = verformung(g, `zielbild_${tier}`), va = verformung(alter, null);
  if (!vn || !va) pruefe(`${tier}: Körpernetz für die Verformung gefunden`, false);
  else {
    pruefe(`${tier}: Idle verformt nicht (Gelenkversatz einmal, nicht mehrfach)`, vn.Idle < RISS.ruhe, `${(vn.Idle * 100).toFixed(2)} %`);
    for (const c of ['Walk', 'Gallop'] as const) {
      const grenze = Math.max(va[c] * RISS.faktor, va[c] + RISS.zuschlag);
      pruefe(`${tier}: Schulter und Hüfte im ${c} (${(vn[c] * 100).toFixed(1)} %, alt ${(va[c] * 100).toFixed(1)} %)`, vn[c] <= grenze);
    }
    gemessen.push(`${tier}-zb Riss Schulter/Hüfte Schritt ${(vn.Walk * 100).toFixed(3)} % / Galopp ${(vn.Gallop * 100).toFixed(3)} % (alt ${(va.Walk * 100).toFixed(3)} / ${(va.Gallop * 100).toFixed(3)})`);
  }
  gemessen.push(`${tier}-zb Schritt ${mw.tempo?.toFixed(2)} / Galopp ${mg.tempo?.toFixed(2)} m/s`);
}
pruefe('mindestens ein Zielbild-Tier geprüft', geprueft > 0);

console.log(`\nTierspiel (D576, D591): ${bestanden} bestanden, ${gefallen} gefallen${gemessen.length ? ` · ${gemessen.join(' · ')}` : ''}`);
if (gefallen) process.exit(1);
