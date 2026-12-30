/** D1635, Runde 11. Vom Repo-Stamm mit node tools/dorfscans.mjs.
 * Ausschließlich lokale Poly-Haven-Originale. Die Farbziele sind Setzungen
 * in sRGB, die Höhen relativ zur jeweiligen Aufnahme, keine Meterwerte. */
import { mkdir, readdir, stat, writeFile } from 'node:fs/promises';
import sharp from 'sharp';

const ziel = 'public/material/dorf11';
await mkdir(ziel, { recursive: true });
const kante = 1024;
const raw = { width: kante, height: kante, channels: 3 };
const byte = t => Math.max(0, Math.min(255, Math.round(t)));
const cpu = Buffer.alloc(256 * 256 * 2);
const farben = {
  leafy_grass: [105, 109, 61],
  damaged_plaster: [211, 207, 200],
  worn_plaster_wall: [211, 207, 200],
  red_brick_plaster_patch_02: [151, 136, 121],
};
for (const [name, zielton] of Object.entries(farben)) {
  const lies = kanal => sharp(`.cache/scans-runde11/${name}/${kanal}.jpg`).resize(kante);
  const pfad = kanal => `${ziel}/${name}-${kanal}.webp`;
  const farbe = await lies('Diffuse').raw().toBuffer();
  const arm = await lies('arm').raw().toBuffer();
  const hoehe = await lies('Displacement').greyscale().raw().toBuffer();
  const mittel = [0, 0, 0];
  let h = 0, hh = 0;
  for (let i = 0; i < hoehe.length; i++) {
    for (let j = 0; j < 3; j++) mittel[j] += farbe[3*i+j] / hoehe.length;
    h += hoehe[i] / hoehe.length;
    hh += hoehe[i] ** 2 / hoehe.length;
  }
  const hub = 38 / Math.sqrt(hh - h*h);
  const hvr = Buffer.alloc(farbe.length);
  const gruen = name === 'leafy_grass';
  const bunt = gruen ? .76 : name.startsWith('red_brick') ? .17 : .32;
  for (let i = 0; i < hoehe.length; i++) {
    const k = 3*i;
    const hell = .2126*(farbe[k]-mittel[0]) + .7152*(farbe[k+1]-mittel[1]) + .0722*(farbe[k+2]-mittel[2]);
    for (let j = 0; j < 3; j++) {
      farbe[k+j] = byte(zielton[j] + hell*(1-bunt) + (farbe[k+j]-mittel[j])*bunt);
    }
    hvr[k] = byte(128 + (hoehe[i]-h)*hub);
    hvr[k+1] = arm[k];
    hvr[k+2] = arm[k+1];
  }
  await sharp(farbe, {raw}).webp({quality: 91}).toFile(pfad('diff'));
  await lies('nor_gl').webp({quality: 92}).toFile(pfad('nor'));
  await sharp(hvr, {raw}).webp({quality: 94}).toFile(pfad('hvr'));
  if (name === 'damaged_plaster' || name === 'worn_plaster_wall') {
    // Gleiche Höhe wie auf der GPU einschließlich der WebP-Quantisierung.
    const r = await sharp(pfad('hvr')).resize(256).extractChannel(0).raw().toBuffer();
    const versatz = name === 'damaged_plaster' ? 0 : 1;
    for (let i = 0; i < r.length; i++) cpu[2*i+versatz] = r[i];
  }
}
await writeFile(ziel + '/putz.bin', cpu);
if (!process.argv.includes('--nur-flaechen')) await import('./dorfpflanzen.mjs');
let bytes = 0;
for (const datei of await readdir(ziel)) bytes += (await stat(ziel + '/' + datei)).size;
console.log('Dorfscans in Byte', bytes);
if (bytes > 12_000_000) throw Error('Gesamtbudget von 12 MB überschritten');
