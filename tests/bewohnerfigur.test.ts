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
 *  5. D590 (Haut statt Knete): eigene Kopfkarte (`Haut_Kopf`), Hornhaut und Tränenrand als BLEND, Haar als Karten
 *     (`Haar_Karten`), die Farbkarte der Haut trägt die Hautmaske im Alpha; die Haken des Hautshaders gibt es in three
 *     (sonst greift `src/spieler/hautmaterial.ts` still ins Leere), und die Wrap-Beleuchtung ist normiert und monoton;
 *     die Kleidung im Körperatlas behält unter der Hautmaske ihre Farbe (WebP verwirft sie sonst unter Alpha 0).
 */
import { NodeIO, type Document } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import * as THREE from 'three';
import sharp from 'sharp';
import { HAKEN, HAUT_STREUUNG, wrapLicht } from '../src/spieler/hautmaterial.js';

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

// Hautshader: die Ersetzungsstellen existieren im three-Shader (sonst bleibt die Haut still beim alten Licht)
pruefe('Haken diffus im three-Shader', THREE.ShaderChunk.lights_physical_pars_fragment.includes(HAKEN.diffus));
pruefe('Physical-Shader bindet die Hakenstücke ein', ['lights_physical_pars_fragment', 'normal_fragment_maps'].every(k => THREE.ShaderLib.physical.fragmentShader.includes(`#include <${k}>`)));
pruefe('Haken Normale im three-Shader', THREE.ShaderChunk.normal_fragment_maps.includes(HAKEN.normale));
pruefe('Haken Karte im meshphysical-Shader', THREE.ShaderLib.physical.fragmentShader.includes(HAKEN.karte));
pruefe('Wrap: Rot streut weiter als Blau', HAUT_STREUUNG[0] > HAUT_STREUUNG[1] && HAUT_STREUUNG[1] > HAUT_STREUUNG[2]);
for (const w of HAUT_STREUUNG) {
  let mono = true, alt = -1;
  for (let nl = -1; nl <= 1.0001; nl += 0.05) { const v = wrapLicht(nl, w); if (v < alt - 1e-9) mono = false; alt = v; }
  pruefe(`Wrap ${w}: 0 hinter der Kante, 1 bei senkrechtem Licht, monoton`, wrapLicht(-w - 0.01, w) === 0 && Math.abs(wrapLicht(1, w) - 1) < 1e-9 && mono);
}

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
    if (/^(Hornhaut|Traene)/.test(m.getName())) pruefe(`${name}: ${m.getName()} ist BLEND`, m.getAlphaMode() === 'BLEND');
  }
  const mats = new Set(root.listMaterials().map(m => m.getName().replace(/\.\d+$/, '')));
  for (const muss of ['Haut_Kopf', 'Haut_Kleid', 'Hornhaut', 'Traene', 'Haar']) pruefe(`${name}: Material ${muss}`, mats.has(muss));
  const knoten = new Set(root.listNodes().map(n => n.getName()));
  pruefe(`${name}: Hornhaut beidseits und Tränenrand`, knoten.has('Hornhaut_l') && knoten.has('Hornhaut_r') && knoten.has('Traenenrand'));
  pruefe(`${name}: Haar als Karten oder unter dem Kopftuch`, knoten.has('Haar_Karten') || knoten.has('Haar_Kopf'));
  for (const m of root.listMaterials().filter(m => /^Huelle/.test(m.getName()))) pruefe(`${name}: ${m.getName()} trägt eine Farbkarte`, !!m.getBaseColorTexture());
  // D594: Kleidung ist simulierter Stoff — eigenes Netz `Kleid` mit eigener Karte (Falten gebacken), in den Spielclips
  // höchstens 0,5 % der Stoffvertices im Körper (gemessen beim Bau, `tools/bewohnerstoff.py` `durchdringung`)
  const kleidNetz = root.listNodes().find(n => n.getName() === 'Kleid')?.getMesh();
  const kleidDreiecke = kleidNetz ? kleidNetz.listPrimitives().reduce((s, p) => s + (p.getIndices()?.getCount() ?? 0) / 3, 0) : 0;
  pruefe(`${name}: Kleid als eigenes Netz (${kleidDreiecke} △ ≥ 2000)`, kleidDreiecke >= 2000);
  const huelle = root.listMaterials().find(m => m.getName() === 'Huelle')?.getBaseColorTexture()?.getSize();
  pruefe(`${name}: Kleidkarte 1024² (Falten gebacken)`, !!huelle && huelle[0] === 1024 && huelle[1] === 1024, String(huelle));
  // Gemessen: Stoff im eigenen Glied (Oberarmärmel im Oberarm, Hosenbein im Unterschenkel); wo der Clip selbst den Arm in den Rumpf legt,
  // steht der Anteil daneben (`stoff_im_koerper_alle`, `koerper_in_sich_max_clip`) — beides wird gemessen und eingetragen
  const stoff = (reg.figuren[name] as { stoff_im_koerper?: number; stoff_im_koerper_alle?: number; koerper_in_sich_max_clip?: number });
  pruefe(`${name}: Stoff im eigenen Glied gemessen und < 0,5 % (${((stoff.stoff_im_koerper ?? NaN) * 100).toFixed(2)} %)`,
    typeof stoff.stoff_im_koerper === 'number' && stoff.stoff_im_koerper < 0.005);
  pruefe(`${name}: Stoff im Körper gesamt und Körper in sich gemessen`,
    typeof stoff.stoff_im_koerper_alle === 'number' && typeof stoff.koerper_in_sich_max_clip === 'number');
  const kopf = root.listMaterials().find(m => m.getName() === 'Haut_Kopf');
  const bild = kopf?.getBaseColorTexture();
  pruefe(`${name}: Kopffarbkarte vorhanden`, !!bild && (bild.getImage()?.byteLength ?? 0) > 0);
  // WebP verwirft die Farbe unter Alpha 0 — die Kleidung im Körperatlas darf nicht schwarz werden (Hautmaske ≥ 8/255)
  const koerper = root.listMaterials().find(m => m.getName() === 'Haut_Kleid')?.getBaseColorTexture()?.getImage();
  if (koerper) {
    const { data, info } = await sharp(Buffer.from(koerper)).raw().toBuffer({ resolveWithObject: true });
    let n = 0, summe = 0;
    for (let i = 0; i < data.length; i += info.channels) if (data[i + 3] < 128) { n++; summe += data[i] + data[i + 1] + data[i + 2]; }
    const mittel = summe / Math.max(n, 1) / 3;
    pruefe(`${name}: Kleidung unter der Hautmaske hat Farbe (Mittel ${mittel.toFixed(0)}/255)`, info.channels === 4 && mittel > 15);
  }
  console.log(`  ${name}: Gestalt ${bester.koerper}, LOD0 ${zahl[0]} △, LOD1 ${zahl[1]} △, ${root.listMaterials().length} Materialien`);
}

console.log(`Bewohnerfiguren: ${bestanden} bestanden, ${gefallen} fehlgeschlagen`);
if (gefallen) process.exit(1);
