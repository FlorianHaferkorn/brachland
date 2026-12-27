/**
 * D1620. Spiel lokal starten, dann im Projektordner mit dem Playwright der Messwerkzeuge
 *   node tools/menueausblick.mjs 4173
 * Weitere Lichtschalter der Spielversion als zweites Argument, z. B. 'zeit=0.48'.
 * Das WebP kommt beim nächsten Bau ins Spiel. Keine vorhandene Aufnahme überschreiben.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { tsImport } from 'tsx/esm/api';
import sharp from 'sharp';
import { playwright } from './mess/pw.mjs';

const [port = '4173', zusatz = ''] = process.argv.slice(2);
if (!/^\d+$/.test(port)) throw Error('Port des lokalen Spiels angeben.');
// Wie die übrigen Dorftexturen nur bei Bedarf laden (globIgnores in vite.config.ts).
const ausgabe = 'public/material/dorf-menueausblick.webp';
if (existsSync(ausgabe)) throw Error(`Aufnahme bereits vorhanden: ${ausgabe}`);

// Bergwiese am Start (D1461). Setzungen in Metern: Auge 1,62 m über dem Boden,
// 5 m südöstlich der Figur. Sie bleibt hinter der Kamera. Blick talwärts nach
// Ostsüdost, etwa 3° gesenkt. Das senkrechte Sichtfeld ist auf 36° gesetzt.
async function talblick() {
  const { entpackeWelt } = await tsImport('../src/world/osm.ts', import.meta.url);
  const { baueHoehenfeld, hoeheAufFlaeche } = await tsImport('../src/world/lod.ts', import.meta.url);
  const welt = entpackeWelt(JSON.parse(readFileSync('public/world/oental.json', 'utf8')).welt);
  const y = hoeheAufFlaeche(baueHoehenfeld(welt), 4, 3) + 1.62;
  return [4, y, 3, 104, y - 6, 43].join(',');
}

// Setzungen für die Fensteransicht: 2,4 px Streuung für den Fokus im Raum und
// eine Blende weniger auf dem bereits tonwertkorrigierten Bild. Den Lichtanteil
// in linearem RGB halbieren (sRGB-Transfer nach IEC 61966-2-1).
async function fensterbild(png) {
  const { data, info } = await sharp(png).removeAlpha().toColourspace('srgb')
    .gamma().blur(2.4).raw().toBuffer({ resolveWithObject: true });
  const stufen = Uint8Array.from({ length: 256 }, (_, i) => {
    const s = i / 255;
    const licht = (s <= .04045 ? s / 12.92 : ((s + .055) / 1.055) ** 2.4) / 2;
    return Math.round(255 * (licht <= .0031308 ? 12.92 * licht : 1.055 * licht ** (1 / 2.4) - .055));
  });
  for (let i = 0; i < data.length; i++) data[i] = stufen[data[i]];
  return sharp(data, { raw: info }).webp({ quality: 90 }).toBuffer();
}

const adresse = new URL(`http://127.0.0.1:${port}/`);
adresse.search = new URLSearchParams({
  // Mittagslicht D1068/D1070, Wolken D755, Sonnenbahn D1532.
  zeit: '0.53', sonnenstand: '1', klarluft: '1', haufenwolken: '1', milbingerklar: '1',
  ...Object.fromEntries(new URLSearchParams(zusatz)),
  region: 'oental', bergwiese: '1', absetzen: '0,0', kamera: await talblick(), fov: '36',
}).toString();
console.log(adresse.href);
const { chromium } = await playwright();
const browser = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu-rasterization', '--ignore-gpu-blocklist'] });
try {
  const seite = await browser.newPage({ viewport: { width: 1536, height: 768 }, deviceScaleFactor: 1, serviceWorkers: 'block' });
  const fehler = [];
  seite.on('pageerror', e => fehler.push(e.message));
  await seite.route('**/*', r => new URL(r.request().url()).origin === adresse.origin ? r.continue() : r.abort());
  const [fernland] = await Promise.all([
    seite.waitForResponse('**/world/oental-fern.json', { timeout: 150000 }),
    seite.goto(adresse.href, { waitUntil: 'domcontentloaded' }),
  ]);
  if (!fernland.ok() || await fernland.finished()) throw Error('Das Œntaler Fernland fehlt.');
  await seite.waitForFunction(() => window.__szene && document.body.textContent.includes('Ladezeit'), null, { timeout: 150000 });
  // Nur die Welt ohne HUD, Analogon zu mess/ortsblick.mjs. Fünf Sekunden
  // Nachlauf als Setzung für ferne Kacheln und Texturen nach dem Geländeaufbau.
  await seite.addStyleTag({ content: '* { visibility: hidden !important } canvas[data-engine] { visibility: visible !important }' });
  await seite.waitForTimeout(5000);
  const bild = await seite.locator('canvas[data-engine]').screenshot();
  if (fehler.length) throw Error(fehler.join('\n'));
  writeFileSync(ausgabe, await fensterbild(bild), { flag: 'wx' });
  console.log(ausgabe);
} finally {
  await browser.close();
}
