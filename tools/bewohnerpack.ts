/**
 * BRACHLAND — Bewohner aus `bewohnerbau.py` packen (D577, D590). Wie `heldpack.ts`, dazu:
 *  * Karten je Rolle: Körperkarte 512² (D594: nur noch sichtbare Haut, neu gepackt), Kopfkarte 1024² (D590),
 *    Kleid 1024² (D594: simulierter Stoff, Falten gebacken; Normale 768², Rauheit 256²), Haar 1024 × 512,
 *    Augen/Brauen/Wimpern 256², Rauheit je halbe Kante; die Farbkarten von Körper und Kopf behalten ihr Alpha (Hautmaske);
 *  * Hautmaske (D590): WebP verwirft die Farbe unter Alpha 0 (libwebp ohne `exact`) — die Kleidung im Körperatlas würde
 *    schwarz. Darum Alpha der Hautkarten auf mindestens `MASKE_BODEN` (8/255) heben; `src/spieler/hautmaterial.ts` rechnet
 *    das zurück. Quelle ist der ungepackte Bake aus `.cache/cc0/menschen/bewohner/<figur>/`, wenn es ihn gibt (so lässt
 *    sich eine schon gepackte Datei verlustfrei neu packen), sonst das Bild in der Datei;
 *  * Hornhaut und Tränenrand (D590) als BLEND, beidseitig — das Spiel zeichnet sie additiv (`src/spieler/hautmaterial.ts`);
 *  * Haar, Brauen, Wimpern als Alpha-Maske (Schwelle 0,5, beidseitig) — Blender schreibt BLEND, das sortiert falsch;
 *  * LOD-Kennung: Netze mit `_LOD1` im Namen bekommen `extras.lod = 1`;
 *  * trägt Datei, Dreiecke je LOD und Grösse in `public/figuren/bewohner/register.json` ein.
 *
 *   npx tsx tools/bewohnerpack.ts public/figuren/bewohner/wirt.glb
 */
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, meshopt, prune, quantize, weld, textureCompress } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';
import { readFileSync, statSync, writeFileSync, existsSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';

await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder,
});

/** Kantenlänge der Karten je Material (Name aus `bewohnerbau.py` `mat_spiel`). */
const KARTE: Record<string, [number, number]> = {
  Haut_Kleid: [512, 512], Haut_Kopf: [1024, 1024], Huelle: [1024, 1024], Haar: [1024, 512], Auge: [256, 256], Braue: [256, 256], Wimper: [256, 256],
};
/** D594: Die Kleidkarten passen sonst nicht ins Dateibudget (1 400 KB): Normale 768² (Falten im cm-Bereich bleiben),
 *  Rauheit 256² (gebackenes Gewebe trägt dort keine Zeichnung). */
const KLEID_NORMAL: [number, number] = [768, 768], KLEID_RAU: [number, number] = [256, 256];
const MASKE = /^(Haar|Braue|Wimper)/;
/** Kleinstes Alpha der Hautkarten (8/255), siehe Kopf. Gleicher Wert in `src/spieler/hautmaterial.ts`. */
export const MASKE_BODEN = 8;

function cacheOrdner(): string | null {
  let p = process.cwd();
  for (;;) {
    const k = join(p, '.cache', 'cc0');
    if (existsSync(k)) return k;
    if (dirname(p) === p) return null;
    p = dirname(p);
  }
}

/** Farbkarte einer Haut: Alpha (Hautmaske) auf mindestens MASKE_BODEN, als PNG. */
async function hautFarbe(bild: Uint8Array, quelle: string | null): Promise<Uint8Array> {
  const roh = quelle && existsSync(quelle) ? readFileSync(quelle) : Buffer.from(bild);
  const { data, info } = await sharp(roh).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  for (let i = 3; i < data.length; i += 4) if (data[i] < MASKE_BODEN) data[i] = MASKE_BODEN;
  return new Uint8Array(await sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } }).png().toBuffer());
}

for (const pfad of process.argv.slice(2)) {
  const vorher = statSync(pfad).size / 1024;
  const doc = await io.read(pfad);
  const root = doc.getRoot();
  const cc0 = cacheOrdner(), figur = basename(pfad, '.glb');
  for (const m of root.listMaterials()) {
    if (!/^(Haut_|Huelle)/.test(m.getName())) continue;     // Hülle: Alpha ist dort 0 (keine Haut) — sonst schwarz
    let t = m.getBaseColorTexture();
    // Blenders glTF-Export lässt eine Farbkarte mit Alpha 0 überall (Hülle: keine Haut) weg — dann aus dem Bake ergänzen
    if (!t && m.getName() === 'Huelle' && cc0) {
      const q = join(cc0, 'menschen', 'bewohner', figur, 'kleid-farbe.png');
      if (existsSync(q)) {
        t = doc.createTexture('kleid-farbe').setImage(new Uint8Array(readFileSync(q))).setMimeType('image/png');
        m.setBaseColorTexture(t).setBaseColorFactor([1, 1, 1, 1]);
      }
    }
    const bild = t?.getImage();
    if (!t || !bild) continue;
    const q = cc0 && t.getName() ? join(cc0, 'menschen', 'bewohner', figur, `${t.getName().replace(/\.[a-z]+$/, '')}.png`) : null;
    t.setImage(await hautFarbe(bild, q)).setMimeType('image/png');
    console.log(`  Hautmaske ${t.getName()}: Alpha ≥ ${MASKE_BODEN}/255${q && existsSync(q) ? ' (aus dem Bake)' : ''}`);
  }
  for (const m of root.listMaterials()) {
    const name = m.getName().replace(/\.\d+$/, '');
    if (MASKE.test(name)) { m.setAlphaMode('MASK'); m.setAlphaCutoff(0.5); m.setDoubleSided(true); }
    if (name === 'Huelle') m.setDoubleSided(true);
    if (/^(Hornhaut|Traene)/.test(name)) { m.setAlphaMode('BLEND'); m.setDoubleSided(true); }
    if (/^(Haut_|Huelle)/.test(name)) m.setAlphaMode('OPAQUE');      // Alpha der Farbkarte = Hautmaske, keine Deckung
    const groesse = KARTE[name];
    if (!groesse) continue;
    const kleid = name === 'Huelle';
    const f = m.getBaseColorTexture(), nt = m.getNormalTexture();
    if (f) f.setExtras({ ...f.getExtras(), ziel: groesse });
    if (nt) nt.setExtras({ ...nt.getExtras(), ziel: kleid ? KLEID_NORMAL : groesse });
    // Rauheit trägt keine Zeichnung: halbe Kante
    const r = m.getMetallicRoughnessTexture();
    if (r) r.setExtras({ ...r.getExtras(), ziel: kleid ? KLEID_RAU : [groesse[0] / 2, groesse[1] / 2] });
  }
  // Je Zielgrösse verkleinern (textureCompress kennt nur eine Grösse je Aufruf)
  const gruppen = new Map<string, [number, number]>();
  for (const t of root.listTextures()) {
    const z = (t.getExtras() as { ziel?: [number, number] }).ziel ?? [512, 512];
    const s = t.getName() || t.getURI() || String(root.listTextures().indexOf(t));
    t.setName(s); gruppen.set(s, z);
  }
  for (const [w, h] of [...new Set([...gruppen.values()].map(g => g.join('x')))].map(s => s.split('x').map(Number))) {
    const namen = [...gruppen].filter(([, g]) => g[0] === w && g[1] === h).map(([n]) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    await doc.transform(textureCompress({ encoder: sharp, targetFormat: 'webp', quality: 84, resize: [w, h], slots: /.*/, pattern: new RegExp(`^(${namen.join('|')})$`) }));
  }
  const zahl = { lod0: 0, lod1: 0 };
  for (const n of root.listNodes()) {
    const me = n.getMesh(); if (!me) continue;
    const lod = /_LOD1/.test(n.getName()) ? 1 : 0;
    if (lod) n.setExtras({ ...n.getExtras(), lod });
    for (const p of me.listPrimitives()) zahl[lod ? 'lod1' : 'lod0'] += (p.getIndices()?.getCount() ?? 0) / 3;
  }
  await doc.transform(
    weld(),
    quantize({ pattern: /^(WEIGHTS_|JOINTS_|TEXCOORD_|NORMAL|POSITION)/, quantizeWeight: 8 }),
    dedup(), prune({ keepLeaves: true }), meshopt({ encoder: MeshoptEncoder, level: 'medium' }),
  );
  await io.write(pfad, doc);
  const kb = statSync(pfad).size / 1024;
  const tex = root.listTextures().map(t => `${t.getName()} ${t.getSize()?.join('×')}`).join(', ');
  console.log(`${pfad}: ${vorher.toFixed(0)} → ${kb.toFixed(0)} KB · LOD0 ${zahl.lod0} △, LOD1 ${zahl.lod1} △ · ${tex}`);
  const reg = join(dirname(pfad), 'register.json');
  const r = existsSync(reg) ? JSON.parse(readFileSync(reg, 'utf8')) : { figuren: {} };
  const eintrag: Record<string, unknown> = { kb: Math.round(kb), lod0: zahl.lod0, lod1: zahl.lod1 };
  // D594: Anteil Stoffvertices im Körper in den Spielclips (aus dem Bau, `bewohnerstoff.py` `durchdringung`):
  // `stoff_im_koerper` Stoff im eigenen Glied (Oberarmärmel im Oberarm — Fehler von Stoff und Gewichten), `stoff_im_koerper_alle`
  // auch dort, wo der Clip selbst Arm und Rumpf ineinanderschiebt (`koerper_in_sich` = Armvertices des nackten Körpers im Rumpf)
  const dd = cc0 ? join(cc0, 'menschen', 'bewohner', figur, 'durchdringung.json') : null;
  if (dd && existsSync(dd)) {
    const d = JSON.parse(readFileSync(dd, 'utf8')) as Record<string, number | { anteil: number; anteil_eigen: number; koerper_in_sich: number }>;
    const r4 = (x: number) => Math.round(x * 10000) / 10000;
    const clips = Object.values(d).filter(v => typeof v === 'object') as { anteil: number; anteil_eigen: number; koerper_in_sich: number }[];
    eintrag.stoff_im_koerper = r4(d.gesamt_eigen as number);
    eintrag.stoff_im_koerper_alle = r4(d.gesamt as number);
    eintrag.stoff_im_koerper_max_clip = r4(Math.max(...clips.map(c => c.anteil_eigen)));
    eintrag.koerper_in_sich_max_clip = r4(Math.max(...clips.map(c => c.koerper_in_sich)));
  }
  r.figuren[figur] = eintrag;
  writeFileSync(reg, JSON.stringify(r, null, 1) + '\n');
}
