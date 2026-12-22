/** Prüft drei Blender-Exporte mit dem vorhandenen Spielvertrag. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { liesGlbMaterialdaten } from './figurenmaterial.mjs';

const rollen = ['brachgaengerin', 'marionettenfuchs', 'flussvater'];
const { values } = parseArgs({ options: Object.fromEntries(rollen.map(id=>[id,{type:'string'}])) });
assert(rollen.every(id=>values[id]), 'Aufruf: --brachgaengerin DATEI --marionettenfuchs DATEI --flussvater DATEI');

const profil = JSON.parse(await readFile(new URL('./blender-referenz01.json',import.meta.url),'utf8'));
const modelle = await Promise.all(rollen.map(async id => {
  const { clipQuelle, rigSha256, eingebetteteClips, ...soll } = profil[id];
  const datei = resolve(values[id]);
  const sha256 = await readFile(datei).then(daten=>createHash('sha256').update(daten).digest('hex'),
    e=>{ if (e.code !== 'ENOENT') throw e; return '0'.repeat(64); });
  return { ...soll, id, datei, sha256, ...(clipQuelle ? {
    clipQuelle:{ ...clipQuelle, datei:fileURLToPath(new URL(clipQuelle.datei,import.meta.url)) },
  } : {}) };
}));

const tmp = await mkdtemp(join(tmpdir(),'brachland-referenz01-'));
try {
  const datei = join(tmp,'spiel-soll.json');
  await writeFile(datei,JSON.stringify({modelle}));
  const lauf = spawnSync(process.execPath,[fileURLToPath(new URL('./figurenvergleich.mjs',import.meta.url)),
    '--spiel-soll',datei],{ encoding:'utf8',maxBuffer:24*1024*1024 });
  if (lauf.stderr) process.stderr.write(lauf.stderr);
  if (lauf.error) throw lauf.error;
  const berichte = JSON.parse(lauf.stdout);
  for (const bericht of berichte) {
    const { rigSha256, eingebetteteClips } = profil[bericht.id];
    // Beim Wels enthält nur Grün Rauheit. Eine hier irrtümlich als Grundlage
    // verwendete Pigmentkarte hinterlässt auch Werte in Rot und Blau.
    if (bericht.id === 'flussvater') {
      for (const {karte, bild, rgb, material} of bericht.materialkanaele ?? []) {
        if (karte === 'rauheit' && (rgb[0][0] !== 255 || rgb[2][0] !== 255))
          bericht.materialSollBefunde.push({art:'wels-rauheit-fremdkanal', material, bild, rgb});
      }
    }
    if (bericht.bindungSha256 && rigSha256 && bericht.bindungSha256 !== rigSha256)
      bericht.spielbefunde.push({art:'rig-bindung-weicht-ab',erwartet:rigSha256,tatsaechlich:bericht.bindungSha256});
    if (bericht.bindungSha256 && eingebetteteClips) {
      const daten = await liesGlbMaterialdaten(bericht.pfad);
      const clips = (daten.animations ?? []).map(clip=>clip.name).sort();
      if (JSON.stringify(clips) !== JSON.stringify(eingebetteteClips))
        bericht.spielbefunde.push({art:'unerwartete-eingebettete-clips',erwartet:eingebetteteClips,clips});
    }
  }
  console.log(JSON.stringify(berichte,null,2));
  process.exitCode = lauf.status || Number(berichte.some(b=>b.spielbefunde.length || b.materialSollBefunde?.length));
} finally {
  await rm(tmp,{recursive:true,force:true});
}
