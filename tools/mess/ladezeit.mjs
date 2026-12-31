/**
 * D1806. Wie lange baut das Spiel nach dem Öffnen, und worauf wartet der Rechenfaden dabei?
 *
 *   npx vite build --minify false --outDir .cache/dist-lesbar --emptyOutDir
 *   node tools/mess/ladezeit.mjs --laeufe 2 --fall 'heute=' --fall 'wache=&programmwache=1'
 *
 * Ohne `--minify false` fehlen die Namen der Funktionen und damit die Aufteilung. Jeder Fall ist `name=adresszusatz`, die Fälle laufen im Wechsel.
 * kalt   Jeder Lauf mit neuem Browserprofil, wie beim allerersten Besuch: Der Treiber übersetzt alles neu.
 * warm   `--warm 1`: ein Profil je Fall, der erste Besuch zählt nicht. So startet, wer schon einmal gespielt hat.
 *
 * szene      Welt hängt im Bild · da  die Spielfigur steht · ruhe  3 s lang kein Rechenschritt über 80 ms
 * blockiert  Summe aller Rechenschritte über 50 ms · laengster  der längste davon
 * Aufteilung aus dem Rechenprofil des letzten Laufs je Fall. `Programme` heißt: Warten auf den Treiber beim ersten Gebrauch.
 * Unter Windows das installierte Chrome über Direct3D 11, auf dem Mac Metal. Kein Teil von `make check`.
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { bereitstellen } from './spielabnahme.mjs';
import { playwright } from './pw.mjs';

const { values: wahl } = parseArgs({ options: { laeufe: { type: 'string', default: '2' }, fall: { type: 'string', multiple: true, default: ['heute='] }, warm: { type: 'string', default: '0' },
  dist: { type: 'string', default: '.cache/dist-lesbar' }, ort: { type: 'string', default: '&region=oental&absetzen=408.6,-805.0,47&zeit=0.46&wetter=0' }, ablage: { type: 'string', default: '.cache/bilder/D1806' } } });
const faelle = wahl.fall.map(f => { const i = f.indexOf('='); return [f.slice(0, i), f.slice(i + 1)]; }), warm = wahl.warm === '1', laeufe = Number(wahl.laeufe);
const { chromium } = await playwright(), server = await bereitstellen(wahl.dist, false), windows = process.platform === 'win32';
const start = { ...(windows ? { channel: 'chrome' } : {}), args: ['--ignore-gpu-blocklist', ...(windows ? ['--use-angle=d3d11', '--force_high_performance_gpu'] : process.platform === 'darwin' ? ['--use-angle=metal'] : [])], viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' };
mkdirSync(wahl.ablage, { recursive: true });

/** Zuordnung über den Aufrufweg: der erste Treffer von oben nach unten gilt. */
const POSTEN = [['Programme: Warten beim ersten Gebrauch', /^onFirstUse$/], ['Programme: Text und Auftrag', /^(getProgram|WebGLProgram|initMaterial)$/], ['Bilder auf die Karte', /^(uploadTexture|initTexture)$/],
  ['Zeichnen, sonstiges', /^WebGLRenderer\.render$/], ['React und Aufbau der Bauteile', /^performWorkUntilDeadline$/], ['Aufräumen des Speichers', /^\(garbage collector\)$/]];
export function teileAuf(profil) {
  const knoten = new Map(profil.nodes.map(x => [x.id, x])), summe = new Map();
  for (const x of profil.nodes) for (const k of x.children ?? []) knoten.get(k).vater = x;
  profil.samples.forEach((id, i) => {
    const ms = profil.timeDeltas[i] / 1000, weg = []; for (let y = knoten.get(id); y; y = y.vater) weg.push(y.callFrame.functionName);
    if (/^\((idle|program)\)$/.test(weg[0])) return;
    const posten = POSTEN.find(([, muster]) => weg.some(n => muster.test(n)))?.[0] ?? 'Übriges'; summe.set(posten, (summe.get(posten) ?? 0) + ms);
  });
  return [...summe].sort((a, b) => b[1] - a[1]).map(([k, v]) => [k, Math.round(v)]);
}

async function lauf(name, zusatz, profilordner, mitProfil) {
  const kontext = await chromium.launchPersistentContext(profilordner, start); kontext.setDefaultTimeout(120_000);
  try {
    await kontext.addInitScript(() => { window.__lang = []; new PerformanceObserver(l => { for (const e of l.getEntries()) window.__lang.push([e.startTime, e.duration]); }).observe({ type: 'longtask' }); });
    const seite = await kontext.newPage(), fehler = []; seite.on('pageerror', e => fehler.push(e.message));
    const cdp = await kontext.newCDPSession(seite);
    if (mitProfil) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 1000 }); await cdp.send('Profiler.start'); }
    await seite.goto(`${server.ursprung}/?${wahl.ort.replace(/^&/, '')}${zusatz}`, { waitUntil: 'domcontentloaded' });
    await seite.waitForFunction(() => window.__szene?.children.length > 5); const szene = await seite.evaluate(() => Math.round(performance.now()));
    await seite.waitForSelector('[aria-label="Zustand der Spielfigur"] [role=meter]', { state: 'attached' }); const da = await seite.evaluate(() => Math.round(performance.now()));
    const rest = await seite.evaluate(async () => {
      const ab = performance.now(), ende = ab + 60_000, letzter = () => Math.max(ab, ...window.__lang.filter(x => x[1] > 80).map(x => x[0] + x[1]));
      while (performance.now() < ende && performance.now() - letzter() < 3000) await new Promise(ok => setTimeout(ok, 100));
      return { ruhe: Math.round(letzter()), blockiert: Math.round(window.__lang.reduce((n, x) => n + x[1], 0)), laengster: Math.round(Math.max(0, ...window.__lang.map(x => x[1]))) };
    });
    let aufteilung; if (mitProfil) { const { profile } = await cdp.send('Profiler.stop'); writeFileSync(`${wahl.ablage}/laden-${name}.cpuprofile`, JSON.stringify(profile)); aufteilung = teileAuf(profile); }
    await seite.screenshot({ path: `${wahl.ablage}/laden-${name}.png` });
    return { szene, da, ...rest, fehler, aufteilung };
  } finally { await kontext.close(); }
}

const werte = Object.fromEntries(faelle.map(([n]) => [n, []])), ordner = [], neu = () => { const o = mkdtempSync(join(resolve(wahl.ablage), 'profil-')); ordner.push(o); return o; };
try {
  const fest = warm ? Object.fromEntries(faelle.map(([n]) => [n, neu()])) : {};
  if (warm) for (const [n, z] of faelle) await lauf(n, z, fest[n], false);
  for (let i = 0; i < laeufe; i++) for (const [n, z] of i % 2 ? [...faelle].reverse() : faelle) {
    const e = await lauf(n, z, fest[n] ?? neu(), i === laeufe - 1); werte[n].push(e); console.log(n, JSON.stringify(e));
  }
  const mitte = a => { const s = [...a].sort((x, y) => x - y); return s.length % 2 ? s[(s.length - 1) / 2] : Math.round((s[s.length / 2 - 1] + s[s.length / 2]) / 2); };
  console.log(`\nMedian aus ${laeufe} Läufen, ${warm ? 'warm' : 'kalt'}, ms`);
  for (const f of ['szene', 'da', 'ruhe', 'blockiert', 'laengster']) console.log(f.padEnd(10), ...faelle.flatMap(([n]) => [n, mitte(werte[n].map(x => x[f]))]));
  for (const [n] of faelle) { console.log(`\nAufteilung ${n}, ms`); for (const [k, v] of werte[n].at(-1).aufteilung) console.log(String(v).padStart(8), k); }
} finally { for (const o of ordner) rmSync(o, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); await server.schliesse(); }
process.exit(0);
