/** Feste Spielkamera je Weltprobe, sequenziell in einem Browser.
 * node tools/mess/weltbilder.mjs <neuer-name> <port> <weltproben.json>
 * MESS_WELT_IDS und MESS_WELT_ARTEN filtern kommasepariert. MESS_ORTSOPTIONEN ergänzt die URL.
 * Ausgabe: .cache/bilder/<neuer-name>/<proben-id>.png und uebersicht.json.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { playwright } from './pw.mjs';

const [name, port, datei, ...uebrig] = process.argv.slice(2);
const kennung = /^[a-z0-9_-]+$/i;
if (!kennung.test(name ?? '') || !/^\d+$/.test(port ?? '') || +port < 1 || +port > 65535 || !datei || uebrig.length)
  throw new Error('Aufruf: node tools/mess/weltbilder.mjs <neuer-name> <port> <weltproben.json>');

const auswahl = (wert = '') => new Set(wert.split(',').map(s => s.trim()).filter(Boolean));
const ids = auswahl(process.env.MESS_WELT_IDS);
const arten = auswahl(process.env.MESS_WELT_ARTEN);
const optionen = new URLSearchParams(process.env.MESS_ORTSOPTIONEN);
const ladefrist = Number(process.env.MESS_WELT_TIMEOUT_MS ?? 45000);
if (!Number.isFinite(ladefrist) || ladefrist <= 2000) throw new Error('Messfrist muss über dem 2-s-Vorlauf liegen.');
const { regionen } = JSON.parse(readFileSync(datei, 'utf8'));
const proben = regionen.flatMap(({ region, proben }) => proben.filter(p =>
  (!ids.size || ids.has(p.id)) && (!arten.size || arten.has(p.art))).map(p => ({ ...p, region })));
if (!proben.length) throw new Error('Keine Weltproben für diese Auswahl vorhanden.');
if (new Set(proben.map(p => p.id)).size !== proben.length) throw new Error('Weltproben brauchen eindeutige IDs.');
for (const p of proben) {
  const parameter = new URLSearchParams(p.bildExtra);
  const kamera = parameter.get('kamera')?.split(',') ?? [];
  if (typeof p.id !== 'string' || typeof p.region !== 'string' || !kennung.test(p.id) || !kennung.test(p.region)
    || !/^-?\d+(?:\.\d+)?,-?\d+(?:\.\d+)?,-?\d+(?:\.\d+)?$/.test(p.ort)
    || parameter.get('region') !== p.region || kamera.length !== 6 || !kamera.every(v => v.trim() && Number.isFinite(Number(v))))
    throw new Error('Ungültige Weltprobe: ' + p.id);
}

const ordner = join('.cache', 'bilder', name);
mkdirSync(join('.cache', 'bilder'), { recursive: true });
mkdirSync(ordner);
const { chromium } = await playwright();
const browser = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu-rasterization', '--ignore-gpu-blocklist'] });
const leinwand = '* { visibility: hidden !important; } canvas { visibility: visible !important; }';
const berichte = [];
try {
  for (const p of proben) {
    const seite = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
    const adresse = new URL('http://127.0.0.1:' + port);
    adresse.search = p.bildExtra;
    adresse.searchParams.set('absetzen', p.ort);
    for (const [schalter, wert] of optionen) if (!adresse.searchParams.has(schalter)) adresse.searchParams.set(schalter, wert);
    const fehler = [];
    seite.on('pageerror', e => fehler.push(String(e)));
    seite.on('console', m => { if (m.type() === 'error') fehler.push(m.text()); });
    const basis = { id: p.id, region: p.region, art: p.art, adresse: adresse.href, fehler };
    try {
      const bis = Date.now() + ladefrist;
      const rest = () => Math.max(1, bis - Date.now());
      const antwort = await seite.goto(adresse.href, { waitUntil: 'domcontentloaded', timeout: rest() });
      if (!antwort?.ok()) throw new Error('Vorschau nicht verfügbar (HTTP ' + antwort?.status() + ').');
      await seite.waitForFunction(() => window.__szene && document.querySelector('canvas') &&
        document.body.textContent.includes('Ladezeit'), undefined, { timeout: rest() });
      if (rest() < 2000) throw new Error('Kein vollständiger Vorlauf mehr innerhalb der Frist.');
      await seite.waitForTimeout(2000);
      const text = await seite.textContent('body', { timeout: rest() });
      const ladezeit = /Ladezeit\s*([\d.,]+)\s*s/.exec(text)?.[1];
      await seite.addStyleTag({ content: leinwand });
      const bild = join(ordner, p.id + '.png');
      await seite.screenshot({ path: bild, timeout: rest() });
      berichte.push({ ...basis, bild, ladezeitSek: ladezeit ? Number(ladezeit.replace(',', '.')) : null });
    } catch (e) {
      fehler.push(e instanceof Error ? e.message : String(e));
      berichte.push(basis);
    } finally {
      await seite.close();
    }
    writeFileSync(join(ordner, 'uebersicht.json'), JSON.stringify(berichte, null, 2) + '\n');
    console.log(p.id + (fehler.length ? ' · ' + fehler.join(' · ') : ' · Bild gespeichert'));
    if (fehler.length) process.exitCode = 1;
  }
} finally {
  await browser.close();
}
