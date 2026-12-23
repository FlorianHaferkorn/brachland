/**
 * D823 · PWA-Aktualisierung im Browser: Fassung A installieren und spielen, Fassung B ausliefern, neu laden,
 * offline neu laden. Erwartet: B ist offline da, der Spielstand aus A unverändert, ein zweiter offener Tab
 * der alten Fassung wirft nichts.
 *   node tools/mess/aktualisierung.mjs [--dist dist]
 * B entsteht aus A: eine Marke in index.html und eine neue Revision dafür in sw.js.
 */
import assert from 'node:assert/strict';
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { createServer } from 'node:http';
import { stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { extname, join, resolve } from 'node:path';
import { playwright } from './pw.mjs';

const TYPEN = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json', '.glb': 'model/gltf-binary', '.webp': 'image/webp', '.ogg': 'audio/ogg' };
const dist = resolve(process.argv.includes('--dist') ? process.argv[process.argv.indexOf('--dist') + 1] : 'dist');
const b = await mkdtemp(join(tmpdir(), 'brachland-b-'));
await cp(dist, b, { recursive: true });
const html = await readFile(join(b, 'index.html'), 'utf8');
await writeFile(join(b, 'index.html'), html.replace('<head>', '<head><meta name="brachland-fassung" content="B">'));
const sw = await readFile(join(b, 'sw.js'), 'utf8');
const neu = sw.replace(/(url:"index\.html",revision:")[^"]+/, '$1fassung-b');
assert.notEqual(neu, sw, 'index.html steht nicht im Precache');
await writeFile(join(b, 'sw.js'), neu);

let wurzel = dist;
const server = createServer(async (anfrage, antwort) => {
  let pfad = decodeURIComponent(new URL(anfrage.url, 'http://x').pathname);
  if (pfad === '/') pfad = '/index.html';
  const datei = join(wurzel, pfad);
  if (!datei.startsWith(wurzel) || !(await stat(datei).catch(() => null))?.isFile()) { antwort.writeHead(404).end(); return; }
  antwort.writeHead(200, { 'content-type': TYPEN[extname(datei)] ?? 'application/octet-stream', 'cache-control': 'no-cache' });
  createReadStream(datei).pipe(antwort);
});
await new Promise(ok => server.listen(0, '127.0.0.1', ok));
const url = 'http://127.0.0.1:' + server.address().port + '/';

const stand = seite => seite.evaluate(() => new Promise((ok, nein) => {
  const o = indexedDB.open('brachland');
  o.onerror = () => nein(o.error);
  o.onsuccess = () => {
    const r = o.result.transaction('spielstand').objectStore('spielstand').get('platz-1/aktuell');
    r.onsuccess = () => { o.result.close(); ok(r.result && { region: r.result.spiel.region, held: r.result.spiel.held?.name }); };
  };
}));
const fassung = seite => seite.evaluate(() => document.querySelector('meta[name=brachland-fassung]')?.content ?? 'A');
const szene = seite => seite.waitForFunction(() => !!window.__szene, null, { timeout: 90000 });

const { chromium } = await playwright();
const browser = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu-rasterization', '--ignore-gpu-blocklist'] });
try {
  const kontext = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const fehler = [];
  const alt = await kontext.newPage();
  alt.on('pageerror', e => fehler.push(e.message));
  await alt.goto(url);
  // Figur bestätigen: der erste Stand entsteht.
  await alt.getByRole('button', { name: /Ins Œntal|Los geht|Beginnen|Fertig|Aufbrechen/ }).first().click({ timeout: 90000 });
  await szene(alt);
  await alt.evaluate(() => navigator.serviceWorker.ready);
  await alt.waitForTimeout(8000);
  const vorher = await stand(alt);
  assert(vorher, 'Fassung A hat keinen Spielstand geschrieben');

  wurzel = b;
  const seite = await kontext.newPage();
  seite.on('pageerror', e => fehler.push(e.message));
  await seite.goto(url);
  await szene(seite);
  await seite.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); await r.update(); });
  await seite.waitForFunction(async () => {
    for (const name of await caches.keys()) {
      const a = await (await caches.open(name)).match('/index.html', { ignoreSearch: true });
      if (a && (await a.text()).includes('brachland-fassung')) return true;
    }
    return false;
  }, null, { timeout: 120000, polling: 1000 });
  await kontext.setOffline(true);
  await seite.reload();
  await szene(seite);
  assert.equal(await fassung(seite), 'B', 'Offline läuft noch die alte Fassung');
  assert.deepEqual(await stand(seite), vorher, 'Der Spielstand hat sich durch die Aktualisierung geändert');
  // Der offene alte Tab läuft weiter.
  await alt.keyboard.press('Escape');
  await alt.getByRole('dialog', { name: 'Spielmenü' }).waitFor({ timeout: 10000 });
  assert.deepEqual(fehler, []);
  console.log('Bestanden: Aktualisierung A → B, offline, Spielstand unverändert', JSON.stringify(vorher));
} finally {
  await browser.close();
  server.close();
  await rm(b, { recursive: true, force: true });
}
