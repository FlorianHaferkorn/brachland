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
 * frei       Hauptwert: Das Ladebild ist weg, ab hier sieht man die Welt. Deckt es 30 s nach `ruhe` noch, gilt der Lauf als
 *            fehlgeschlagen (`haengt`), zählt in keinem Median, und das Werkzeug endet mit Fehler.
 * szene      Welt hängt im Bild · da  die Spielfigur steht · ruhe  3 s lang kein Rechenschritt über 80 ms
 * laeuft     das Ladebild ist weg, W ist gedrückt, und ab hier kommen 3 s lang alle Bilder in höchstens 50 ms
 * blockiert  Summe aller Rechenschritte über 50 ms · laengster  der längste davon
 * Aufteilung aus dem Rechenprofil des letzten Laufs je Fall. `Programme` heißt: Warten auf den Treiber beim ersten Gebrauch.
 * `--gehen 1`      hält ab `da` die Taste W gedrückt und misst `laeuft`
 * `--film 1`       schreibt jedes Bild, das der Browser zeigt, und meldet Helligkeitssprünge
 * `--programme 1`  zählt die Grafikprogramme statt der Zeit und nennt, welche sich nur in einem Schalter unterscheiden
 * Unter Windows das installierte Chrome über Direct3D 11, auf dem Mac Metal. Kein Teil von `make check`.
 */
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { bereitstellen } from './spielabnahme.mjs';
import { playwright } from './pw.mjs';

const { values: wahl } = parseArgs({ options: { laeufe: { type: 'string', default: '2' }, fall: { type: 'string', multiple: true, default: ['heute='] }, warm: { type: 'string', default: '0' },
  dist: { type: 'string', default: '.cache/dist-lesbar' }, ort: { type: 'string', default: '&region=oental&absetzen=408.6,-805.0,47&zeit=0.46&wetter=0' }, ablage: { type: 'string', default: '.cache/bilder/D1806' },
  gehen: { type: 'string', default: '0' }, film: { type: 'string', default: '0' }, programme: { type: 'string', default: '0' }, profil: { type: 'string', default: '1' } } });
const faelle = wahl.fall.map(f => { const i = f.indexOf('='); return [f.slice(0, i), f.slice(i + 1)]; }), warm = wahl.warm === '1', laeufe = Number(wahl.laeufe);
const { chromium } = await playwright(), server = await bereitstellen(wahl.dist, false), windows = process.platform === 'win32';
const start = { ...(windows ? { channel: 'chrome' } : {}), args: ['--ignore-gpu-blocklist', ...(windows ? ['--use-angle=d3d11', '--force_high_performance_gpu'] : process.platform === 'darwin' ? ['--use-angle=metal'] : [])], viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' };
mkdirSync(wahl.ablage, { recursive: true });
/** So lange darf das Ladebild noch decken, wenn die Welt dahinter schon ruhig ist. */
const HAENGT_NACH_MS = 30_000;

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

/** Läuft in der Seite: merkt sich zu jedem verknüpften Programm die beiden Texte. */
function merkeProgramme() {
  const G = WebGL2RenderingContext.prototype, texte = new WeakMap(), teile = new WeakMap(), alt = { s: G.shaderSource, a: G.attachShader, l: G.linkProgram, u: G.useProgram }, nummer = new WeakMap(); window.__verknuepft = []; window.__gezeichnet = [];
  G.shaderSource = function (s, t) { texte.set(s, t); return alt.s.call(this, s, t); };
  G.attachShader = function (p, s) { teile.set(p, [...teile.get(p) ?? [], texte.get(s)]); return alt.a.call(this, p, s); };
  // three ruft `useProgram` erst beim Zeichnen auf, nicht beim Vorübersetzen.
  G.useProgram = function (p) { if (p && nummer.has(p)) window.__gezeichnet[nummer.get(p)] = true; return alt.u.call(this, p); };
  G.linkProgram = function (p) { nummer.set(p, window.__verknuepft.length); window.__verknuepft.push([Math.round(performance.now()), ...teile.get(p) ?? []]); return alt.l.call(this, p); };
}
/** Schalter stehen als `#define` im Text. Der Rest ohne sie ist der Bauplan; Zahlen im Text (Lichter, Knochen) bleiben als eigener Unterschied stehen. */
export function vergleicheProgramme(liste, gezeichnet = []) {
  const p = liste.map(([t, ...texte], nr) => {
    const alles = texte.join('\n//----\n'), schalter = new Set([...alles.matchAll(/^[ \t]*#define[ \t]+(\w+)(?:[ \t]+([^\n(]{1,40}))?$/gm)].map(m => m[2] ? `${m[1]} ${m[2].trim()}` : m[1])), name = [...schalter].find(s => s.startsWith('SHADER_NAME'))?.slice(12) || 'ohne Namen';
    for (const s of schalter) if (/^SHADER_(NAME|TYPE)/.test(s)) schalter.delete(s);
    return { t, name, alles, schalter, benutzt: gezeichnet[nr] === true };
  }), einzeln = new Map(), paare = [];
  for (const x of p) { const e = einzeln.get(x.alles); if (e) { e.mal++; e.benutzt ||= x.benutzt; } else einzeln.set(x.alles, { ...x, mal: 1 }); }
  const u = [...einzeln.values()];
  for (let i = 0; i < u.length; i++) for (let j = i + 1; j < u.length; j++) {
    if (u[i].name !== u[j].name) continue;
    const nur = [...u[i].schalter].filter(s => !u[j].schalter.has(s)), dort = [...u[j].schalter].filter(s => !u[i].schalter.has(s)), namen = new Set([...nur, ...dort].map(s => s.split(' ')[0]));
    if (namen.size <= 1) paare.push({ name: u[i].name, schalter: [...namen][0] ?? 'nur Text oder Zahlen', a: nur.join(), b: dort.join() });
  }
  // Was bliebe, wenn dieser Schalter überall gleich stünde? Nur eine Obergrenze: Ob das Bild gleich bliebe, sagt sie nicht.
  const ohne = name => new Set(u.map(x => x.alles.replace(new RegExp(`^[ \\t]*#define[ \\t]+${name}\\b.*$`, 'gm'), ''))).size, alleNamen = new Set(u.flatMap(x => [...x.schalter].map(s => s.split(' ')[0])));
  const sparen = [...alleNamen].map(k => [k, u.length - ohne(k)]).filter(x => x[1]).sort((a, b) => b[1] - a[1]);
  // Paare ohne abweichenden Schalter: die erste Zeile, in der sie sich trennen.
  const zeilen = []; for (let i = 0; i < u.length; i++) for (let j = i + 1; j < u.length; j++) if (u[i].name === u[j].name && [...u[i].schalter].every(s => u[j].schalter.has(s)) && u[i].schalter.size === u[j].schalter.size) { const a = u[i].alles.split('\n'), b = u[j].alles.split('\n'), k = a.findIndex((z, n) => z !== b[n]); zeilen.push(`${a[k]?.trim()} <> ${b[k]?.trim()}`.slice(0, 160)); }
  const zaehle = f => [...f.reduce((m, k) => m.set(k, (m.get(k) ?? 0) + 1), new Map())].sort((a, b) => b[1] - a[1]);
  return { verknuepft: p.length, verschieden: u.length, doppelt: p.length - u.length, unbenutzt: u.filter(x => !x.benutzt).length, jeName: zaehle(u.map(x => x.name)), sparen, zeilen: zaehle(zeilen), jeSchalter: zaehle(paare.map(x => `${x.name}: ${x.schalter}`)), paare, einzeln: u.map(x => ({ name: x.name, benutzt: x.benutzt, kennung: createHash('sha1').update(x.alles).digest('hex').slice(0, 12), schalter: [...x.schalter].sort(), merkmale: [...new Set([...x.alles.matchAll(/^[ \t]*(?:attribute|uniform|varying)[ \t]+\w+[ \t]+([^;\n]{1,60})/gm)].map(m => m[1].trim()))] })) };
}
/** Sprünge der Helligkeit von Bild zu Bild, dazu ein Bogen mit Bildern im gleichen Abstand. */
async function werteFilm(bilder, uhr, name) {
  const { default: sharp } = await import('sharp'), ordner = `${wahl.ablage}/film-${name}`; rmSync(ordner, { recursive: true, force: true }); mkdirSync(ordner, { recursive: true });
  let alt; const hell = [];
  for (const [i, b] of bilder.entries()) {
    const d = Buffer.from(b.daten, 'base64'); writeFileSync(`${ordner}/${String(i).padStart(4, '0')}.jpg`, d);
    const p = await sharp(d).resize(64, 36).greyscale().raw().toBuffer(), mitte = p.reduce((n, x) => n + x, 0) / p.length, anders = alt ? p.reduce((n, x, k) => n + Math.abs(x - alt[k]), 0) / p.length : 0; hell.push([Math.round(b.t - uhr), Math.round(mitte), Math.round(anders)]); alt = p;
  }
  writeFileSync(`${ordner}/hell.json`, JSON.stringify(hell));
  const letzte = hell.at(-1)[0], auswahl = Array.from({ length: 24 }, (_, i) => { const z = letzte * i / 23; let k = hell.findLastIndex(h => h[0] <= z); return Math.max(0, k); });
  await sharp({ create: { width: 6 * 320, height: 4 * 180, channels: 3, background: '#000' } }).composite(await Promise.all(auswahl.map(async (k, i) => ({ input: await sharp(Buffer.from(bilder[k].daten, 'base64')).resize(320, 180).toBuffer(), left: i % 6 * 320, top: Math.floor(i / 6) * 180 })))).jpeg({ quality: 82 }).toFile(`${wahl.ablage}/bogen-${name}.jpg`);
  return { bilder: bilder.length, abstandS: +(letzte / 23000).toFixed(2), spruenge: hell.filter(h => h[2] > 12) };
}

async function lauf(name, zusatz, profilordner, mitProfil) {
  const kontext = await chromium.launchPersistentContext(profilordner, start); kontext.setDefaultTimeout(120_000);
  try {
    await kontext.addInitScript(() => { window.__lang = []; new PerformanceObserver(l => { for (const e of l.getEntries()) window.__lang.push([e.startTime, e.duration]); }).observe({ type: 'longtask' }); });
    const seite = await kontext.newPage(), fehler = []; seite.on('pageerror', e => fehler.push(e.message));
    const cdp = await kontext.newCDPSession(seite), film = [];
    if (wahl.programme === '1') await seite.addInitScript(merkeProgramme);
    await seite.addInitScript(() => { window.__bilder = []; let vor = 0; const takt = t => { if (vor) window.__bilder.push([t, t - vor]); vor = t; requestAnimationFrame(takt); }; requestAnimationFrame(takt);
      // `da` liegt oft noch hinter dem Ladebild: der letzte Augenblick, in dem es deckt.
      window.__deckt = () => { const l = document.querySelector('[data-ladebild]'); return !!l && getComputedStyle(l).opacity !== '0'; };
      setInterval(() => { if (window.__deckt()) window.__frei = performance.now(); }, 50); });
    if (wahl.film === '1') { cdp.on('Page.screencastFrame', f => { film.push({ t: f.metadata.timestamp * 1000, daten: f.data }); void cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {}); }); await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 70, maxWidth: 640, maxHeight: 360, everyNthFrame: 1 }); }
    const uhr = Date.now();
    if (mitProfil) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 1000 }); await cdp.send('Profiler.start'); }
    await seite.goto(`${server.ursprung}/?${wahl.ort.replace(/^&/, '')}${zusatz}`, { waitUntil: 'domcontentloaded' });
    await seite.waitForFunction(() => window.__szene?.children.length > 5); const szene = await seite.evaluate(() => Math.round(performance.now()));
    await seite.waitForSelector('[aria-label="Zustand der Spielfigur"] [role=meter]', { state: 'attached' }); const da = await seite.evaluate(() => Math.round(performance.now()));
    if (wahl.gehen === '1') await seite.keyboard.down('w');
    const rest = await seite.evaluate(async () => {
      const ab = performance.now(), ende = ab + 60_000, letzter = () => Math.max(ab, ...window.__lang.filter(x => x[1] > 80).map(x => x[0] + x[1]));
      while (performance.now() < ende && performance.now() - letzter() < 3000) await new Promise(ok => setTimeout(ok, 100));
      return { ruhe: Math.round(letzter()), blockiert: Math.round(window.__lang.reduce((n, x) => n + x[1], 0)), laengster: Math.round(Math.max(0, ...window.__lang.map(x => x[1]))) };
    });
    // `ruhe` liegt oft noch hinter dem Ladebild. Bis 31.12.2026 fehlte das hier, und ein hängendes Ladebild sah wie ein Gewinn aus.
    rest.haengt = !await seite.waitForFunction(() => !window.__deckt(), undefined, { timeout: HAENGT_NACH_MS }).then(() => true, () => false);
    rest.frei = await seite.evaluate(() => Math.round(window.__frei ?? 0));
    // Gehen und Film brauchen auch, was danach zu sehen ist.
    if (!rest.haengt && (wahl.gehen === '1' || wahl.film === '1')) { await seite.waitForFunction(() => performance.now() - (window.__frei ?? 0) > 6000); }
    if (wahl.gehen === '1' && !rest.haengt) {
      const { bilder, frei } = await seite.evaluate(() => ({ bilder: window.__bilder, frei: window.__frei }));
      const ab = Math.max(da, frei ?? 0), schlecht = bilder.filter(([t, d]) => t > ab && d > 50).map(([t]) => t); let von = ab; for (const t of schlecht) { if (t - von > 3000) break; von = t; }
      rest.laeuft = Math.round(von); await seite.keyboard.up('w');
    }
    if (wahl.film === '1') { await cdp.send('Page.stopScreencast'); rest.film = await werteFilm(film, uhr, name); }
    if (wahl.programme === '1') { const v = vergleicheProgramme(...await seite.evaluate(() => [window.__verknuepft, [...window.__gezeichnet]])); writeFileSync(`${wahl.ablage}/programme-${name}.json`, JSON.stringify(v, null, 1)); rest.programme = { verknuepft: v.verknuepft, verschieden: v.verschieden, doppelt: v.doppelt, unbenutzt: v.unbenutzt }; }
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
    const e = await lauf(n, z, fest[n] ?? neu(), wahl.profil === '1' && i === laeufe - 1); werte[n].push(e); console.log(n, JSON.stringify(e));
  }
  const mitte = a => { const s = [...a].sort((x, y) => x - y); return s.length % 2 ? s[(s.length - 1) / 2] : Math.round((s[s.length / 2 - 1] + s[s.length / 2]) / 2); };
  console.log(`\nMedian aus ${laeufe} Läufen, ${warm ? 'warm' : 'kalt'}, ms`);
  const gut = n => werte[n].filter(x => !x.haengt), haenger = faelle.filter(([n]) => gut(n).length < werte[n].length);
  for (const f of ['frei', ...(wahl.gehen === '1' ? ['laeuft'] : []), 'szene', 'da', 'ruhe', 'blockiert', 'laengster']) console.log(f.padEnd(10), ...faelle.flatMap(([n]) => [n, gut(n).length ? mitte(gut(n).map(x => x[f])) : '–']));
  for (const [n] of haenger) console.log(`FEHLGESCHLAGEN ${n}: Ladebild deckte in ${werte[n].length - gut(n).length} von ${werte[n].length} Läufen noch ${HAENGT_NACH_MS / 1000} s nach der letzten Arbeit.`);
  if (haenger.length) process.exitCode = 1;
  if (wahl.profil === '1') for (const [n] of faelle) { console.log(`\nAufteilung ${n}, ms`); for (const [k, v] of werte[n].at(-1).aufteilung) console.log(String(v).padStart(8), k); }
} finally { for (const o of ordner) rmSync(o, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); await server.schliesse(); }
process.exit();
