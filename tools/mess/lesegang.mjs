/** Prüft den Weg zu einer modellierten Fundstelle mit Tastatur und einem eigenen leeren Spielstand.
 * node tools/mess/lesegang.mjs hochrunst 4173 .cache/bilder/D550/lesegang
 */
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { playwright } from './pw.mjs';

const [ort, port, ausgabe] = process.argv.slice(2);
if (!/^[a-z0-9-]+$/.test(ort ?? '') || !/^\d+$/.test(port ?? '') || !ausgabe) {
  throw Error('Ortsakte, Vorschauport und neuen Ausgabeordner angeben.');
}
const { region, durchgang } = JSON.parse(readFileSync(new URL(`../ort/${ort}.json`, import.meta.url)));
const { aussen, innen, fragment } = durchgang;
const { titel } = JSON.parse(readFileSync(new URL(`../../content/fragmente/${fragment}.json`, import.meta.url)));
const laenge = Math.hypot(innen[0] - aussen[0], innen[1] - aussen[1]);
const richtung = innen.map((wert, i) => (wert - aussen[i]) / laenge);
const gier = Math.atan2(-richtung[0], -richtung[1]) * 180 / Math.PI;
mkdirSync(ausgabe);

const { chromium } = await playwright();
const browser = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu-rasterization', '--ignore-gpu-blocklist'] });
try {
  const seite = await browser.newPage({ viewport: { width: 960, height: 540 } });
  const fehler = [];
  seite.on('pageerror', e => fehler.push(String(e)));
  const lesefenster = seite.getByText(titel, { exact: true });
  const laden = async punkt => {
    const parameter = new URLSearchParams({ region, zeit: '.26', absetzen: [...punkt, gier].join(',') });
    await seite.goto(`http://127.0.0.1:${port}/?${parameter}`);
    await seite.waitForFunction(() => document.body.textContent.includes('Ladezeit'), undefined, { timeout: 120000 });
    await seite.waitForTimeout(1200);
  };
  const gehen = async (taste, bis) => {
    await seite.keyboard.down(taste);
    try { await bis(); } finally { await seite.keyboard.up(taste); }
  };
  const position = () => seite.evaluate(() => [window.__lesefigur.position.x, window.__lesefigur.position.z]);
  const erreicht = (punkt, vorwaerts) => seite.waitForFunction(({ punkt, richtung, vorwaerts }) => {
    const p = window.__lesefigur.position;
    const abstand = (p.x - punkt[0]) * richtung[0] + (p.z - punkt[1]) * richtung[1];
    return vorwaerts ? abstand >= 0 : abstand <= 0;
  }, { punkt, richtung, vorwaerts }, { timeout: 10000 });

  await laden(aussen);
  assert.equal(await lesefenster.count(), 0, 'Fundstück hat schon am Anweg ausgelöst');
  await seite.evaluate(([x,z]) => {
    const figuren = window.__szene.children.filter(o => o.type === 'Object3D' && Math.hypot(o.position.x-x, o.position.z-z) < .9);
    if (figuren.length !== 1) throw Error('Spielfigur am Anweg nicht eindeutig');
    window.__lesefigur = figuren[0];
  }, aussen);
  await gehen('w', () => lesefenster.waitFor({ timeout: 10000 }));
  const fundort = await position();
  await seite.screenshot({path: join(ausgabe, 'fundstueck.jpg')});
  await lesefenster.click();
  await gehen('w', () => erreicht(innen, true));
  const innenort = await position();
  await gehen('s', () => erreicht(aussen, false));
  const rueckkehr = await position();
  const speicher = await seite.context().storageState({ indexedDB: true });
  const datenbank = speicher.origins.flatMap(o => o.indexedDB ?? []).find(db => db.name === 'brachland');
  const platz = datenbank?.stores.find(s => s.name === 'spielstand')?.records.find(r => r.key === 'platz-1/aktuell');
  assert.equal(platz?.value?.spiel?.fragmente?.filter(id => id === fragment).length, 1, 'Fundstück fehlt im Spielstand');
  await laden(fundort);
  assert.equal(await lesefenster.count(), 0, 'Beim Neuladen wurde dieselbe Karte erneut ausgelöst');
  assert.deepEqual(fehler, []);
  const bericht = { ort, fragment, fundort, innenort, rueckkehr, gespeichert: true, erneutAusgeloest: false, fehler };
  writeFileSync(join(ausgabe, 'bericht.json'), JSON.stringify(bericht, null, 2));
  console.log(bericht);
} finally { await browser.close(); }
