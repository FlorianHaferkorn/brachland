/** D565/D566. Felsmulde bei 1280 × 720, Zeitmessung und Film getrennt.
 * node tools/mess/lichtfahrt.mjs <neue.json> [port]             Ortslicht aus/an
 * node tools/mess/lichtfahrt.mjs <neue.json> <alt> <neu>        zwei Ports, beide mit Ortslicht
 * node tools/mess/lichtfahrt.mjs --film <neuer-Ordner> <port>   ein Stand mit Ortslicht
 * MESS_ZUSATZ='&kronendicht=1' hängt Schalter an die Adresse.
 */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { playwright } from './pw.mjs';
import { bildzeiten } from './bildzeiten.mjs';

const film = process.argv[2] === '--film';
const [ziel, port = '4173', zweiterPort, ...rest] = process.argv.slice(film ? 3 : 2);
const gueltig = p => /^\d+$/.test(p) && Number(p) > 0 && Number(p) <= 65535;
const zwei = zweiterPort !== undefined;
if (!ziel || rest.length || !gueltig(port) || (zwei && (film || !gueltig(zweiterPort) || Number(port) === Number(zweiterPort)))) {
  throw Error('Ausgabepfad und lokalen Port angeben. Zwei verschiedene Ports sind nur für die Zeitmessung zulässig.');
}
if (existsSync(ziel)) throw Error('Ausgabe existiert bereits: ' + ziel);
mkdirSync(dirname(ziel), { recursive: true });
// Auge und Blickpunkt in Weltmetern. Erster Blick entspricht D386.
const achse = [
  [-811,455.01,597.8, -795,455.56,601],
  [-809.4,454.95,598.24, -796.34,454.65,601.5],
  [-807.8,454.87,598.61, -800.1,453.78,601.45],
  [-806.2,454.84,598.83, -801.7,453.55,601.13],
  [-804.58,454.86,598.9, -799.4,453.92,600.68],
  [-802.94,454.91,598.84, -796.23,455.01,599.61],
  [-801.26,454.87,598.71, -795.03,455.27,598.52],
  [-799.70,454.85,598.71, -795.1,454.95,598.57],
  [-798.40,454.84,598.93, -795.15,454.94,599.62],
  [-797.53,454.84,599.43, -795.05,455.1,600.87],
];

// Playwright überträgt diese Funktion samt Kamerabahn in den Spiel-Tab.
async function fahre({ achse, an, film }) {
  const weg = phase => {
    const t = phase * (achse.length - 1);
    const k = Math.min(achse.length - 2, Math.floor(t));
    const x = t - k;
    const links = achse[Math.max(k - 1, 0)];
    const rechts = achse[Math.min(k + 2, achse.length - 1)];
    return achse[k].map((a, i) => {
      const b = achse[k+1][i], m0 = (b-links[i])/2, m1 = (rechts[i]-a)/2;
      return (1-x)**2*((1+2*x)*a+x*m0) + x*x*((3-2*x)*b+(x-1)*m1);
    });
  };
  let teil = window.__szene.getObjectByName(film ? 'Female_Ranger_Body' : 'MauerA');
  if (!teil || (!film && teil.material.customProgramCacheKey().includes('-ortlicht-') !== an)) {
    throw Error('Bezugsobjekt oder Lichtzustand falsch');
  }
  while (!teil.__r3f?.root) teil = teil.parent;
  const zustand = teil.__r3f.root.getState();
  const pass = zustand.internal.subscribers.find(s => s.priority === 1);
  const kamera = zustand.camera;
  const setze = p => {
    kamera.position.set(p[0], p[1], p[2]);
    kamera.lookAt(p[3], p[4], p[5]);
    kamera.fov = 45.75;
    kamera.updateProjectionMatrix();
    kamera.updateMatrixWorld(true);
  };
  const { width, height } = zustand.gl.domElement;
  if (film) {
    // Gleicher Takt und dieselbe Windphase wie im D565-Film.
    const filmspur = window.__licht = { punkt: weg(0), zeit: 30, weg };
    zustand.internal.subscribe({ current: () => { zustand.clock.elapsedTime = filmspur.zeit; } }, -900, pass.store); // nach der Spieluhr (D1096, Rang −1000)
    zustand.internal.subscribe({ current: () => {
      setze(filmspur.punkt);
      filmspur.matrix = kamera.matrixWorld.toArray();
    } }, .5, pass.store);
    return;
  }
  const zeiten = [];
  let start;
  await new Promise(fertig => {
    zustand.internal.subscribe({ current: () => {
      const jetzt = performance.now();
      start ??= jetzt + 1500;
      const phase = Math.min(1, Math.max(0, (jetzt - start) / 10000));
      setze(weg(phase));
      if (jetzt >= start) zeiten.push(jetzt);
      if (phase === 1) fertig();
    } }, .5, pass.store);
  });
  return { width, height, zeiten };
}

async function aufnahme(seite, url, fehler, anfragen) {
  const ladezeit = await seite.evaluate(() => document.body.textContent.match(/Ladezeit\s*[\d.,]+\s*s/)?.[0]);
  await seite.addStyleTag({ content: '* { visibility: hidden !important } canvas { visibility: visible !important }' });
  await seite.waitForFunction(() => window.__szene.getObjectByName('Female_Ranger_Body') !== undefined, null, { timeout: 60000 });
  await seite.evaluate(fahre, { achse, film: true, an: true });
  const cdp = await seite.context().newCDPSession(seite);
  await seite.waitForTimeout(5000);
  await seite.clock.pauseAt(new Date(await seite.evaluate(() => Date.now() + 2500)));
  await seite.clock.runFor(512);
  const objekte = await seite.evaluate(() => {
    const namen = new Set();
    window.__szene.traverse(o => {
      if (!o.material) return;
      const materialien = Array.isArray(o.material) ? o.material : [o.material];
      if (materialien.some(m => m.customProgramCacheKey?.().includes('-ortlicht-'))) namen.add(o.name);
    });
    return [...namen];
  });
  console.log(ladezeit, 'Objekte mit Lichtfeld', objekte.length);
  if (!objekte.includes('MauerA')) throw Error('Ortslicht an der Mauer fehlt');
  if (fehler.length) throw Error(fehler.join('\n'));
  mkdirSync(ziel);
  const spur = [];
  for (let i = 0; i < 250; i++) {
    const p = await seite.evaluate(i => {
      const spur = window.__licht;
      spur.zeit = 30 + i / 25;
      spur.punkt = spur.weg(i / 249);
      return spur.punkt;
    }, i);
    await seite.clock.runFor(40);
    const matrix = await seite.evaluate(() => window.__licht.matrix);
    if (!matrix || matrix.slice(12, 15).some((n, j) => Math.abs(n - p[j]) > 1e-5)) throw Error('Kamera stimmt nicht');
    const { data } = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 98 });
    writeFileSync(join(ziel, String(i).padStart(4, '0') + '.jpg'), Buffer.from(data, 'base64'), { flag: 'wx' });
    spur.push({ i, p, matrix });
    if (i % 50 === 0) console.log('Bild', i);
  }
  const bericht = { url, ladezeit, vorlauf: 7.5, windstart: 30, fehler, anfragen, objekte, spur };
  writeFileSync(join(ziel, 'bericht.json'), JSON.stringify(bericht, null, 2), { flag: 'wx' });
}

const { chromium } = await playwright();
const browser = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu-rasterization', '--ignore-gpu-blocklist'] });
const laeufe = [];
try {
  for (const neu of film ? [true] : [false, true, true, false]) {
    const an = zwei || neu;
    const ort = zwei && neu ? zweiterPort : port;
    const variante = zwei ? (neu ? 'nachher' : 'vorher') : (an ? 'Mit' : 'Ohne');
    const seite = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
    const fehler = [], anfragen = [];
    seite.on('pageerror', e => fehler.push(e.message));
    seite.on('console', m => { if (m.type() === 'error') fehler.push(m.text()); });
    const url = 'http://127.0.0.1:' + ort + '/?absetzen=-814,597.2,-101&echt=1&lookfels=1&stimmung=zielbildfels&zeit=0.26&ortlicht=' + Number(an) + (process.env.MESS_ZUSATZ ?? '');
    if (film) {
      seite.on('response', r => { if (/bauten-ziel|ortlicht|felsmulde/.test(r.url())) anfragen.push([r.url(), r.status()]); });
      await seite.clock.install();
    }
    await seite.goto(url, { waitUntil: 'domcontentloaded' });
    await seite.waitForFunction(() => window.__szene && document.body.textContent.includes('Ladezeit'), null, { timeout: 150000 });
    if (film) {
      await aufnahme(seite, url, fehler, anfragen);
    } else {
      await seite.waitForTimeout(7500);
      if (fehler.length) throw Error(fehler.join('\n'));
      const lauf = await seite.evaluate(fahre, { achse, an, film });
      const intervalle = lauf.zeiten.slice(1).map((t, i) => t - lauf.zeiten[i]);
      const werte = bildzeiten(intervalle);
      console.log(variante, lauf.width, lauf.height, werte.fps, werte.p95Ms, werte.maxMs, werte.ueber50ms);
      laeufe.push({ url, variante, ...lauf, werte });
    }
    if (fehler.length) throw Error(fehler.join('\n'));
    await seite.close();
  }
  if (!film) writeFileSync(ziel, JSON.stringify({ achse, laeufe }, null, 2), { flag: 'wx' });
} finally {
  await browser.close();
}
