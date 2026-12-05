/**
 * Terrainausschnitt fuer Blender (D153): npx tsx tools/terrainexport.ts cx cz groesse [schritt] [zielordner] [praefix] [--querschnitte] [--region=fahlmoos]
 * Schreibt .cache/blender/terrain.obj (Blender-Achsen: X=x, Y=-z, Z=y; Vertexfarbe = Biom),
 * wasser.obj (Wasserspiegel, nur nasse Zellen), haeuser.obj (Grundriss x Ebenen), wege.obj (Linien)
 * und terrain.json (Meta: Mitte, Hoehe, Biomhistogramm). Alles relativ zur Mitte (cx, cz).
 * Mit --boeschung kommen die Hanggewichte und getrennte Merkmale für Felsbiom und Bachbett dazu.
 */
import { Color } from 'three';
import { PALETTE } from '../src/world/palette.js';
import { boeschungsmaske } from '../src/world/boeschung.js';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { entpackeWelt, fahrbahnbreite, type Weltdaten } from '../src/world/osm.js';
import { baueHoehenfeld, hoeheAufFlaeche } from '../src/world/lod.js';
import { Region } from '../src/data/schema.js';
import { baueStrassenquerschnitt } from '../src/world/strassenquerschnitt.js';

const boeschung = process.argv.includes('--boeschung');
const regionId = process.argv.find(wert => wert.startsWith('--region='))?.slice('--region='.length) ?? 'oental';
if (!/^[a-z0-9-]+$/.test(regionId)) throw new Error('Ungültige Regions-ID');
const argumente = process.argv.slice(2).filter(wert => wert !== '--querschnitte' && wert !== '--boeschung' && !wert.startsWith('--region='));
const [cx, cz, groesse, schritt] = [Number(argumente[0]), Number(argumente[1]), Number(argumente[2] ?? 400), Number(argumente[3] ?? 2)];
const ZIEL = argumente[4] ?? '.cache/blender';   // Zielordner je Szene (D155)
const PRAEFIX = argumente[5] ?? '';              // 'fern_' fuer den groben Aussenring
const welt: Weltdaten = entpackeWelt(JSON.parse(readFileSync(`public/world/${regionId}.json`, 'utf8')).welt);
const feld = baueHoehenfeld(welt);
const [sued, west, nord, ost] = welt.bbox;
const nachWelt = ([lat, lon]: [number, number]): [number, number] => [
  ((lon - west) / (ost - west) - 0.5) * feld.breiteMeter,
  ((nord - lat) / (nord - sued) - 0.5) * feld.tiefeMeter,
];
mkdirSync(ZIEL, { recursive: true });
const FARBE: Record<string, [number, number, number]> = {
  moor: new Color(PALETTE.biom.moor).toArray() as [number, number, number], gebuesch: new Color(PALETTE.biom.gebuesch).toArray() as [number, number, number],
  gras: [0.2, 0.6, 0.2], wiese: [0.2, 0.6, 0.2], wald: [0.05, 0.3, 0.1], fels: [0.5, 0.5, 0.5],
  wasser: [0.1, 0.3, 0.8], siedlung: [0.8, 0.3, 0.2], acker: [0.6, 0.5, 0.2], unbekannt: [0.5, 0.2, 0.5],
};
const h0 = feld.hoehe(cx, cz);
const n = Math.round(groesse / schritt) + 1;
const half = groesse / 2;
const hist: Record<string, number> = {};
let terrain = '# BRACHLAND Terrain ' + cx + ',' + cz + '\n', wasser = '', hmin = Infinity, hmax = -Infinity, nass = 0;
const masken = boeschung ? Buffer.alloc(n * n * 4) : null;
const bodenmerkmale = boeschung ? Buffer.alloc(n * n * 2) : null;
const wIdx: number[][] = [];
let wCount = 0;
for (let i = 0; i < n; i++) {
  wIdx.push([]);
  for (let j = 0; j < n; j++) {
    const x = cx - half + j * schritt, z = cz - half + i * schritt;
    const h = feld.hoehe(x, z); hmin = Math.min(hmin, h); hmax = Math.max(hmax, h);
    const b = feld.biom(x, z); hist[b] = (hist[b] ?? 0) + 1;
    const c = FARBE[b] ?? FARBE.unbekannt;
    terrain += `v ${(x - cx).toFixed(2)} ${(cz - z).toFixed(2)} ${(h - h0).toFixed(2)} ${c[0]} ${c[1]} ${c[2]}\n`;
    boeschung && boeschungsmaske(feld, x, z, h).forEach((wert, kanal) => { masken![(i * n + j) * 4 + kanal] = Math.round(wert * 255); });
    const t = feld.wasserTiefe(x, z);
    if (bodenmerkmale) {
      const k = (i * n + j) * 2;
      const tiefe = Math.max(0, Math.min(1, (t - 0.02) / 0.22));
      bodenmerkmale[k] = b === 'fels' ? 255 : 0;
      bodenmerkmale[k + 1] = Math.round(255 * tiefe * tiefe * (3 - 2 * tiefe));
    }
    if (t > 0.02) { nass++; wasser += `v ${(x - cx).toFixed(2)} ${(cz - z).toFixed(2)} ${(h + t - h0).toFixed(2)}\n`; wIdx[i].push(++wCount); }
    else wIdx[i].push(0);
  }
}
for (let i = 0; i < n - 1; i++) for (let j = 0; j < n - 1; j++) {
  const a = i * n + j + 1, b = a + 1, c = a + n, d = c + 1;
  terrain += `f ${a} ${c} ${d} ${b}\n`;
  const wa = wIdx[i][j], wb = wIdx[i][j + 1], wc = wIdx[i + 1][j], wd = wIdx[i + 1][j + 1];
  if (wa && wb && wc && wd) wasser += `f ${wa} ${wc} ${wd} ${wb}\n`;
}
writeFileSync(`${ZIEL}/${PRAEFIX}terrain.obj`, terrain);
writeFileSync(`${ZIEL}/${PRAEFIX}wasser.obj`, wasser);

// Haeuser als Kaesten (Grundriss x Ebenen), Wege als Linien — nur im Ausschnitt
let haus = '', hv = 0, hausN = 0;
for (const g of welt.gebaeude) {
  const pts = g.punkte.map(nachWelt).filter(p => Math.abs(p[0] - cx) < half && Math.abs(p[1] - cz) < half);
  if (pts.length < 3) continue;
  hausN++;
  const grund = Math.min(...pts.map(p => feld.hoehe(p[0], p[1]))) - h0;
  const hoehe = Math.max(1, g.ebenen) * 3;
  const k = pts.length;
  for (const p of pts) haus += `v ${(p[0] - cx).toFixed(2)} ${(cz - p[1]).toFixed(2)} ${(grund - 0.5).toFixed(2)}\n`;
  for (const p of pts) haus += `v ${(p[0] - cx).toFixed(2)} ${(cz - p[1]).toFixed(2)} ${(grund + hoehe).toFixed(2)}\n`;
  const u = hv + 1, o = hv + 1 + k;
  haus += 'f ' + Array.from({ length: k }, (_, i) => o + i).join(' ') + '\n';
  for (let i = 0; i < k; i++) { const j = (i + 1) % k; haus += `f ${u + i} ${u + j} ${o + j} ${o + i}\n`; }
  hv += 2 * k;
}
writeFileSync(`${ZIEL}/${PRAEFIX}haeuser.obj`, haus);
let wege = '', wv = 0, wegN = 0;
for (const w of welt.wege) {
  const pts = w.punkte.map(nachWelt).filter(p => Math.abs(p[0] - cx) < half && Math.abs(p[1] - cz) < half);
  if (pts.length < 2) continue;
  wegN++;
  for (const p of pts) wege += `v ${(p[0] - cx).toFixed(2)} ${(cz - p[1]).toFixed(2)} ${(feld.hoehe(p[0], p[1]) - h0 + 0.1).toFixed(2)}\n`;
  wege += 'l ' + Array.from({ length: pts.length }, (_, i) => wv + 1 + i).join(' ') + `\n# ${w.art} ${fahrbahnbreite(w)}\n`;
  wv += pts.length;
}
writeFileSync(`${ZIEL}/${PRAEFIX}wege.obj`, wege);
if (process.argv.includes('--querschnitte')) {
  const region = Region.parse(JSON.parse(readFileSync(`content/regions/${regionId}.json`, 'utf8')));
  const rolleNamen = ['Fahrbahn', 'Gehweg', 'Bordstein', 'Zufahrt'];
  const obj: string[] = [];
  let versatz = 1;
  for (const abschnitt of region.strassenkulisse ?? []) for (const { osmWeg, querschnitt } of abschnitt.wege) {
    if (!querschnitt) continue;
    const weg = welt.wege.find(w => w.quelle?.osmId === osmWeg);
    if (!weg) continue;
    const netz = baueStrassenquerschnitt(weg.punkte.map(nachWelt), (x, z) => hoeheAufFlaeche(feld, x, z), querschnitt, fahrbahnbreite(weg));
    netz.computeBoundingBox();
    const box = netz.boundingBox!;
    const drin = box.max.x >= cx - half && box.min.x <= cx + half && box.max.z >= cz - half && box.min.z <= cz + half;
    if (drin) {
      const positionen = netz.getAttribute('position'), rollen = netz.getAttribute('rolle');
      const index = netz.index!;
      obj.push(`o Strasse_${osmWeg}`);
      for (let i = 0; i < positionen.count; i++) {
        obj.push(`v ${(positionen.getX(i) - cx).toFixed(4)} ${(cz - positionen.getZ(i)).toFixed(4)} ${(positionen.getY(i) - h0).toFixed(4)}`);
      }
      for (const [rolle, name] of rolleNamen.entries()) {
        obj.push(`g Strasse_${osmWeg}_${name}`);
        for (let i = 0; i < index.count; i += 3) {
          const a = index.getX(i), b = index.getX(i + 1), c = index.getX(i + 2);
          if (rollen.getX(a) === rolle) obj.push(`f ${a + versatz} ${b + versatz} ${c + versatz}`);
        }
      }
      versatz += positionen.count;
    }
    netz.dispose();
  }
  if (obj.length) writeFileSync(`${ZIEL}/${PRAEFIX}strassenquerschnitte.obj`, obj.join('\n') + '\n');
}
if (masken) writeFileSync(`${ZIEL}/${PRAEFIX}boeschung.rgba`, masken);
if (bodenmerkmale) writeFileSync(`${ZIEL}/${PRAEFIX}bodenmerkmale.rg`, bodenmerkmale);
const meta = { region: regionId, cx, cz, groesse, schritt, h0, hmin: hmin - h0, hmax: hmax - h0, hist, nass, hausN, wegN, teiche: feld.teiche.length };
writeFileSync(`${ZIEL}/${PRAEFIX}terrain.json`, JSON.stringify(meta, null, 1));
console.log(JSON.stringify(meta));
