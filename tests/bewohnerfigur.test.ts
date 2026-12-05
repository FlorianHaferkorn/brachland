/**
 * BRACHLAND — Bewohner auf Zielbild-Niveau (D577), renderfrei: Jede Datei unter `public/figuren/bewohner/` muss am
 * **Spielskelett** hängen, sonst greifen die Clips (`held-clips.glb`) und die Fußsetzung nicht.
 *
 *  1. Register und Dateien decken sich (`register.json` ↔ `*.glb`).
 *  2. Skelett: dieselben 65 Knochen wie die leichte Gestalt, **dieselben Ruhedrehungen** (≤ 0,1°) und Wurzel/Becken an
 *     derselben Stelle (≤ 1 mm) — die Clips tragen nur Drehungen und die Beckenverschiebung (`bewohnerbau.py` `anpassen`).
 *     Die übrigen Gelenke dürfen versetzt sein: Das sind die Proportionen der Figur.
 *  3. Jedes Netz ist gehäutet; LOD0 und LOD1 (`extras.lod`) halten das Budget aus dem Register.
 *  4. Haar, Brauen, Wimpern sind Alpha-Masken (keine Sortierfehler durch BLEND).
 */
import { NodeIO, type Document } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import { existsSync, readFileSync, readdirSync } from 'node:fs';

let bestanden = 0, gefallen = 0;
function pruefe(name: string, ok: boolean, hinweis = '') {
  if (ok) { bestanden++; return; }
  gefallen++;
  console.log(`  ✗ ${name}${hinweis ? ` — ${hinweis}` : ''}`);
}

await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const ORDNER = 'public/figuren/bewohner';
const reg = JSON.parse(readFileSync(`${ORDNER}/register.json`, 'utf8')) as {
  an: boolean; lod1_ab: number; budget: { kb: number; lod0: number; lod1: number };
  figuren: Record<string, { kb: number; lod0: number; lod1: number }>;
};
const dateien = readdirSync(ORDNER).filter(f => f.endsWith('.glb')).map(f => f.replace('.glb', ''));
pruefe('Register nennt jede Datei', dateien.every(d => d in reg.figuren), dateien.filter(d => !(d in reg.figuren)).join(','));
pruefe('jede Registerfigur hat eine Datei', Object.keys(reg.figuren).every(f => existsSync(`${ORDNER}/${f}.glb`)));
pruefe('LOD-Schwelle plausibel (8–40 m)', reg.lod1_ab >= 8 && reg.lod1_ab <= 40);

const knochen = (d: Document) => new Map(d.getRoot().listSkins()[0].listJoints().map(j => [j.getName(), j]));
const spiel = { m: knochen(await io.read('public/figuren/held/m-bauer-leicht.glb')), w: knochen(await io.read('public/figuren/held/w-bauer-leicht.glb')) };

for (const name of dateien) {
  const doc = await io.read(`${ORDNER}/${name}.glb`); const root = doc.getRoot();
  const k = knochen(doc);
  // Welche Gestalt? Die mit der kleineren Drehabweichung.
  let bester = { koerper: '', grad: Infinity, versatz: Infinity, fehlt: [] as string[] };
  for (const [koerper, ref] of Object.entries(spiel)) {
    let grad = 0; const fehlt: string[] = [];
    for (const [n, j] of ref) {
      const e = k.get(n); if (!e) { fehlt.push(n); continue; }
      const a = e.getRotation(), b = j.getRotation();
      grad = Math.max(grad, 2 * Math.acos(Math.min(1, Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]))) * 180 / Math.PI);
    }
    let versatz = 0;
    for (const n of ['root', 'pelvis']) {
      const a = k.get(n)?.getTranslation(), b = ref.get(n)!.getTranslation();
      versatz = Math.max(versatz, a ? Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) : Infinity);
    }
    if (grad < bester.grad) bester = { koerper, grad, versatz, fehlt };
  }
  pruefe(`${name}: alle 65 Knochen des Spielskeletts`, k.size === 65 && bester.fehlt.length === 0, bester.fehlt.join(','));
  pruefe(`${name}: Ruhedrehungen wie die Gestalt ${bester.koerper} (${bester.grad.toFixed(3)}° ≤ 0,1°)`, bester.grad <= 0.1);
  pruefe(`${name}: Wurzel und Becken an derselben Stelle (${(bester.versatz * 1000).toFixed(2)} mm ≤ 1)`, bester.versatz <= 0.001);
  const zahl = [0, 0];
  for (const n of root.listNodes()) {
    const me = n.getMesh(); if (!me) continue;
    pruefe(`${name}: ${n.getName()} ist gehäutet`, !!n.getSkin());
    const lod = (n.getExtras() as { lod?: number }).lod === 1 ? 1 : 0;
    for (const p of me.listPrimitives()) {
      zahl[lod] += (p.getIndices()?.getCount() ?? 0) / 3;
      const j = p.getAttribute('JOINTS_0'), w = p.getAttribute('WEIGHTS_0');
      pruefe(`${name}: ${n.getName()} trägt Gelenke und Gewichte`, !!j && !!w);
      if (j) {
        let max = 0; const el: number[] = [];
        for (let i = 0; i < j.getCount(); i++) { j.getElement(i, el); max = Math.max(max, ...el); }
        pruefe(`${name}: ${n.getName()} Gelenkindex im Skelett`, max < 65, String(max));
      }
    }
  }
  pruefe(`${name}: LOD0 ${zahl[0]} △ ≤ ${reg.budget.lod0}`, zahl[0] > 0 && zahl[0] <= reg.budget.lod0);
  pruefe(`${name}: LOD1 ${zahl[1]} △ ≤ ${reg.budget.lod1}`, zahl[1] > 0 && zahl[1] <= reg.budget.lod1);
  pruefe(`${name}: Register stimmt mit der Datei (Dreiecke)`, reg.figuren[name].lod0 === zahl[0] && reg.figuren[name].lod1 === zahl[1]);
  for (const m of root.listMaterials()) {
    if (/^(Haar|Braue|Wimper)/.test(m.getName())) pruefe(`${name}: ${m.getName()} ist Alpha-Maske`, m.getAlphaMode() === 'MASK');
  }
  console.log(`  ${name}: Gestalt ${bester.koerper}, LOD0 ${zahl[0]} △, LOD1 ${zahl[1]} △, ${root.listMaterials().length} Materialien`);
}

console.log(`Bewohnerfiguren: ${bestanden} bestanden, ${gefallen} fehlgeschlagen`);
if (gefallen) process.exit(1);
