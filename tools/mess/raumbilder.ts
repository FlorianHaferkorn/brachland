/**
 * D1806. Welche Bilder ein Raum beim ersten Zeigen auf die Grafikkarte lädt, was das kostet und wie fein man sie im Raum wirklich sieht.
 *
 *   npx vite build --outDir .cache/dist-stube --emptyOutDir
 *   node --import tsx tools/mess/raumbilder.ts [--wer terrasse-saal,remise-am-steig,dorf-wirt] [--dichte 2] [--karte 1] [--sehen 0] [--probe datei.json]
 *
 * Hochladen  Dauer je Bild im Rechenfaden, samt Verkleinerungsstufen, und Summe je gezeichnetem Bild. `--karte 1` wartet nach jedem Bild, bis der
 *            Grafikprozess es übernommen hat. Das ist die volle Arbeit, hält das Spiel aber länger an als sonst; nicht mit den übrigen Zahlen mischen.
 * Sehen      Nimmt einem Bild nacheinander die feinste Stufe weg (halb, viertel, achtel so breit), zeichnet denselben Blick neu und zählt die
 *            geänderten Bildpunkte, gleich wie der Werkstoff das Bild liest. Mit der letzten Stufe ergibt sich die Fläche, auf der es zu sehen ist.
 *            In der Wirtsstube zählen der weite und der nahe Blick, der strengere gilt.
 * `schritte` in der JSON-Datei nennt je Zeichnung vor dem Zeigen die Stufe, die freigegebenen und die noch zurückgehaltenen Netze.
 * `--probe`  JSON `{ "<ort>": { "<schluessel>": stufen } }`: nimmt alle genannten Stufen zusammen weg und legt je Blick das Bildpaar ab.
 * `--danach`  Modul, dessen Vorgabe am offenen Raum `(seite, ort, bilder, blicke)` bekommt, für einzelne Proben.
 *
 * Fenster 1440 × 900. `--dichte 2` wie am M1: Dort zeichnen die Räume mit 1,5, die Wirtsstube immer mit 1. Ändert nichts am Spiel, liest über die
 * Entwicklerschnittstelle von three.js mit. Ablage `.cache/bilder/D1806/raumbilder/`. Kein Teil von `make check`.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { LEERER_STAND, type Spielstand } from '../../src/spiel/spielstand.js';
import { schluessel, verpacke } from '../../src/spiel/speicherformat.js';
import { masseAus } from '../../src/spiel/reviere.js';
// @ts-expect-error Die Fahrer sind reines JavaScript.
import { bereitstellen } from './spielabnahme.mjs';
// @ts-expect-error ebenso
import { playwright } from './pw.mjs';
import { ladeGehwelt } from './wegsuche.js';

const { values: wahl } = parseArgs({ options: { wer: { type: 'string', default: 'terrasse-saal,remise-am-steig,dorf-wirt' }, dist: { type: 'string', default: '.cache/dist-stube' }, dichte: { type: 'string', default: '2' },
  karte: { type: 'string', default: '0' }, sehen: { type: 'string', default: '1' }, probe: { type: 'string', default: '' }, ablage: { type: 'string', default: '.cache/bilder/D1806/raumbilder' },
  zusatz: { type: 'string', default: '&wirtsstube=1&saal=1&einrichtung=remise-am-steig' }, name: { type: 'string', default: '' }, danach: { type: 'string', default: '' } } });
const danach = wahl.danach ? (await import(pathToFileURL(resolve(wahl.danach)).href)).default as (seite: unknown, id: string, bilder: unknown[], blicke: string[]) => Promise<void> : undefined;
const lies = (p: string) => JSON.parse(readFileSync(p, 'utf8')), schlaf = (ms: number) => new Promise(r => setTimeout(r, ms)), windows = process.platform === 'win32';
const orte = wahl.wer!.split(','), region = lies(`content/orte/${orte[0]}.json`).region as string, [sued, west, nord, ost] = lies(`content/regions/${region}.json`).bbox as [number, number, number, number], { breite, tiefe } = masseAus([sued, west, nord, ost]);
const ortVon = (id: string): [number, number] => { const [la, lo] = lies(`content/orte/${id}.json`).ort; return [((lo - west) / (ost - west) - .5) * breite, ((nord - la) / (nord - sued) - .5) * tiefe]; };
const probe: Record<string, Record<string, number>> = wahl.probe ? lies(wahl.probe) : {};
mkdirSync(wahl.ablage!, { recursive: true });

/** Läuft vor dem Spiel in der Seite. Als Text, damit `tsx` nichts hineinschreibt. */
const MITSCHRIFT = `globalThis.__name = f => f; globalThis.__raum = { zeichner: [], bild: 0, karte: ${wahl.karte === '1'} };
{ const R = globalThis.__raum, P = WebGL2RenderingContext.prototype, tick = () => { R.bild++; requestAnimationFrame(tick); }; requestAnimationFrame(tick);
  const quelle = new WeakMap(), ab = Response.prototype.blob; Response.prototype.blob = async function () { const b = await ab.call(this); quelle.set(b, this.url); return b; };
  const ib = globalThis.createImageBitmap; globalThis.createImageBitmap = async (q, ...a) => { const b = await ib(q, ...a); quelle.set(b, quelle.get(q) ?? q.src ?? 'Bild aus dem Modell'); return b; };
  const D = globalThis.__THREE_DEVTOOLS__ = new EventTarget(); D.addEventListener('observe', e => { const z = e.detail; if (!z.isWebGLRenderer) return; R.zeichner.push(z); const alt = z.render;
    z.render = function (szene, kamera) { if (!this.getRenderTarget() && szene.isScene && kamera.isPerspectiveCamera && !R.misst) { const s = this.domElement.closest?.('[data-stubenstufe]')?.dataset.stubenstufe; z.__szene = szene; z.__nah = kamera; if (s !== 'offen') { let offen = 0, zu = 0; szene.traverseVisible(o => { if (o.isMesh || o.isSprite) { if (o.layers.mask) offen++; else zu++; } }); (z.__schritte ??= []).push([R.bild, s, offen, zu]); } if (s === 'offen' && !z.__weit) { kamera.updateMatrixWorld(); z.__weit = kamera.clone(false); } } return alt.apply(this, arguments); }; });
  const buch = gl => gl.__buch ??= { einheit: 0, gebunden: {}, texturen: new Map(), zuege: [] }, hier = (gl, ziel) => { const b = buch(gl), t = b.gebunden[b.einheit + ':' + (ziel >= 0x8515 && ziel <= 0x851A ? 0x8513 : ziel)]; if (!t) return null; let e = b.texturen.get(t); if (!e) b.texturen.set(t, e = { b: 0, h: 0, d: 1, stufen: 1, format: 0, ms: 0, kleinMs: 0, bild: -1, quelle: '', art: '' }); return e; };
  const huelle = (name, tu) => { const alt = P[name]; P[name] = function (...a) { return tu(this, () => alt.apply(this, a), a); }; };
  huelle('activeTexture', (gl, los, a) => { buch(gl).einheit = a[0]; return los(); }); huelle('bindTexture', (gl, los, a) => { const b = buch(gl); b.gebunden[b.einheit + ':' + a[0]] = a[1]; return los(); });
  const miss = (gl, los, art, e) => { const t = performance.now(), r = los(); if (R.karte) gl.getError(); const ms = performance.now() - t; buch(gl).zuege.push([R.bild, t, ms, art, e]); return ms; };
  for (const n of ['texStorage2D', 'texStorage3D']) huelle(n, (gl, los, a) => { const e = hier(gl, a[0]); if (e) Object.assign(e, { stufen: a[1], format: a[2], b: a[3], h: a[4], d: a[5] ?? (a[0] === 0x8513 ? 6 : 1), ziel: a[0] }); const ms = miss(gl, los, 'anlegen', e); if (e) e.ms += ms; });
  for (const n of ['texSubImage2D', 'texSubImage3D', 'texImage2D', 'texImage3D', 'compressedTexSubImage2D', 'compressedTexSubImage3D', 'compressedTexImage2D']) huelle(n, (gl, los, a) => { const e = hier(gl, a[0]), q = a.findLast(x => x && typeof x === 'object'), ms = miss(gl, los, n, e);
    if (e && q) { if (n.startsWith('tex') && n.includes('Image') && !n.includes('Sub') && a[1] === 0) Object.assign(e, { format: a[2], b: q.width ?? a[3], h: q.height ?? a[4] }); e.ms += ms; if (e.bild < 0) e.bild = R.bild; e.art = q.constructor.name; e.quelle ||= quelle.get(q) ?? q.currentSrc ?? q.src ?? ''; } });
  huelle('generateMipmap', (gl, los, a) => { const e = hier(gl, a[0]), ms = miss(gl, los, 'verkleinern', e); if (e) { e.kleinMs += ms; e.ms += ms; } });
  for (const n of ['bufferData', 'bufferSubData']) huelle(n, (gl, los) => { miss(gl, los, 'netz', null); }); }
{ const w = globalThis.__raum; const BYTE = { 0x8058: 4, 0x8C43: 4, 0x8229: 1, 0x822B: 2, 0x8051: 3, 0x8C41: 3, 0x881A: 8, 0x8814: 16, 0x822D: 2, 0x822E: 4, 0x822F: 4, 0x8C3A: 4, 0x8C3D: 4 };
  const mb = e => { let s = 0; for (let n = 0; n < e.stufen; n++) s += Math.max(1, e.b >> n) * Math.max(1, e.h >> n) * e.d; return s * (BYTE[e.format] ?? 4) / 2 ** 20; };
  w.finde = () => w.zeichner.findLast(z => z.__szene && z.domElement.isConnected && z.domElement.closest('[data-stubenstufe]'));
  /** Alle Bilder des Raums mit Fundort. */
  w.liste = () => { const z = w.finde(), gl = z.getContext(), orte = new Map(), texe = new Map(), merke = (t, wo) => { if (!t?.isTexture) return; const g = z.properties.get(t).__webglTexture; if (!g) return; texe.set(g, t); (orte.get(g) ?? orte.set(g, new Set()).get(g)).add(wo); };
    z.__szene.traverse(o => { for (const m of [o.material].flat()) { if (!m) continue; const name = (o.name || o.parent?.name || o.type) + '/' + (m.name || m.type.replace('Material', '')); for (const k in m) merke(m[k], name + '.' + k); for (const [k, u] of Object.entries(z.properties.get(m).uniforms ?? {})) for (const v of [u?.value].flat()) merke(v, name + ':' + k); } });
    merke(z.__szene.background, 'Hintergrund'); merke(z.__szene.environment, 'Umgebung');
    w.g = []; const aus = []; for (const [g, e] of gl.__buch.texturen) { if (!e.art || !e.b) continue; const o = [...orte.get(g) ?? []], t = texe.get(g); w.g.push(g);
      const datei = e.quelle.replace(/^blob:.*/, 'Bild aus dem Modell').replace(location.origin, '').split('?')[0];
      aus.push({ nr: w.g.length - 1, schluessel: [datei || e.art, t?.name ?? '', e.b + 'x' + e.h + (e.d > 1 ? 'x' + e.d : ''), (o.sort()[0] ?? 'ohne Fundort').replace(/^.*[.:]/, '')].join('|'), orte: o.slice(0, 6), fundorte: o.length, b: e.b, h: e.h, d: e.d, stufen: e.stufen, mb: +mb(e).toFixed(2), ms: +e.ms.toFixed(1), kleinMs: +e.kleinMs.toFixed(1), bild: e.bild, art: e.art }); }
    return aus; };
  const lage = gl => [gl.drawingBufferWidth, gl.drawingBufferHeight];
  w.zeichne = blick => { const z = w.finde(); w.misst = true; z.resetState(); z.setRenderTarget(null); z.render(z.__szene, blick === 'weit' ? z.__weit : z.__nah); w.misst = false; const gl = z.getContext(), [b, h] = lage(gl), p = new Uint8Array(b * h * 4); gl.readPixels(0, 0, b, h, 0x1908, 0x1401, p); return p; };
  /** Nimmt Stufen weg. Bilder ohne Verkleinerungsstufen werden als halb so große Kopie untergeschoben. Liefert das Zurückstellen, oder nichts, wenn es nicht geht. */
  w.kleiner = (nr, n) => { const z = w.finde(), gl = z.getContext(), g = w.g[nr], e = gl.__buch.texturen.get(g), ziel = e.ziel ?? 0x0DE1;
    if (e.stufen > 1) { const setze = k => { z.resetState(); gl.activeTexture(0x84C0); gl.bindTexture(ziel, g); gl.texParameteri(ziel, 0x813C, k); gl.bindTexture(ziel, null); z.resetState(); }; setze(Math.min(n, e.stufen - 1)); return () => setze(0); }
    if (e.d > 1) return null; let t; z.__szene.traverse(o => { for (const m of [o.material].flat()) if (m && !t) for (const x of [...Object.values(m), ...Object.values(z.properties.get(m).uniforms ?? {}).map(u => u?.value)]) if (x?.isTexture && z.properties.get(x).__webglTexture === g) t = x; }); if (!t) return null;
    z.resetState(); gl.activeTexture(0x84C0); gl.bindTexture(0x0DE1, g); const art = [0x2800, 0x2801, 0x2802, 0x2803].map(k => [k, gl.getTexParameter(0x0DE1, k)]), fb = [gl.createFramebuffer(), gl.createFramebuffer()]; let q = g, b = e.b, h = e.h, gut = true; const weg = [];
    for (let i = 0; i < n && (b > 1 || h > 1); i++) { const b2 = Math.max(1, b >> 1), h2 = Math.max(1, h >> 1), k = gl.createTexture(); weg.push(k); gl.bindTexture(0x0DE1, k); gl.texStorage2D(0x0DE1, 1, e.format, b2, h2); for (const [p, v] of art) gl.texParameteri(0x0DE1, p, v);
      gl.bindFramebuffer(0x8CA8, fb[0]); gl.framebufferTexture2D(0x8CA8, 0x8CE0, 0x0DE1, q, 0); gl.bindFramebuffer(0x8CA9, fb[1]); gl.framebufferTexture2D(0x8CA9, 0x8CE0, 0x0DE1, k, 0); gut &&= gl.checkFramebufferStatus(0x8CA8) === 0x8CD5 && gl.checkFramebufferStatus(0x8CA9) === 0x8CD5; if (gut) gl.blitFramebuffer(0, 0, b, h, 0, 0, b2, h2, 0x4000, 0x2601); q = k; b = b2; h = h2; }
    gl.bindFramebuffer(0x8D40, null); for (const f of fb) gl.deleteFramebuffer(f); const pr = z.properties.get(t); if (gut) pr.__webglTexture = q; z.resetState(); const zurueck = () => { pr.__webglTexture = g; for (const k of weg) gl.deleteTexture(k); z.resetState(); }; if (!gut) { zurueck(); return null; } return zurueck; };
  w.gegen = (a, b) => { let max = 0, ueber3 = 0, ueber8 = 0, anders = 0; for (let i = 0; i < a.length; i += 4) { const d = Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])); if (d) { anders++; if (d > 3) ueber3++; if (d > 8) ueber8++; if (d > max) max = d; } } const n = a.length / 400; return { max, anders: +(anders / n).toFixed(3), ueber3: +(ueber3 / n).toFixed(3), ueber8: +(ueber8 / n).toFixed(3) }; };
  w.blicke = () => { const z = w.finde(), a = z.__weit?.matrixWorld.elements, b = z.__nah.matrixWorld.elements; return a && a.some((x, i) => Math.abs(x - b[i]) > .01) ? ['weit', 'nah'] : ['nah']; };
  w.pruefe = nr => Object.fromEntries(w.blicke().map(blick => { const ohne = w.zeichne(blick), e = {}; for (const n of [0, 1, 2, 3, 12]) { const z = w.kleiner(nr, n); if (!z) return [blick, null]; e[n] = w.gegen(ohne, w.zeichne(blick)); z(); } return [blick, e]; }));
  w.foto = blick => { w.zeichne(blick); return w.finde().domElement.toDataURL('image/png').split(',')[1]; }; }`;

const welt = await ladeGehwelt(region), { chromium } = await playwright(), server = await bereitstellen(wahl.dist, false), alles: Record<string, unknown> = {};
for (const id of orte) {
  const browser = await chromium.launch({ ...(windows ? { channel: 'chrome' } : {}), args: ['--enable-gpu-rasterization', '--ignore-gpu-blocklist', ...(process.platform === 'darwin' ? ['--use-angle=metal'] : windows ? ['--use-angle=d3d11', '--force_high_performance_gpu'] : [])] });
  const stand: Spielstand = { ...LEERER_STAND, held: lies('tests/staende/v2-oental-mit-wild.json').spiel.held, region, position: ortVon(id) };
  const kontext = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: Number(wahl.dichte), serviceWorkers: 'block', storageState: { cookies: [], origins: [{ origin: server.ursprung, localStorage: [],
    indexedDB: [{ name: 'brachland', version: 1, stores: [{ name: 'spielstand', autoIncrement: false, indexes: [], records: ['aktuell', 'rast'].map(f => ({ key: schluessel(1, f as 'aktuell'), value: verpacke(stand) })) }] }] }] } });
  kontext.setDefaultTimeout(180_000); await kontext.addInitScript(MITSCHRIFT);
  const seite = await kontext.newPage(), fehler: string[] = []; seite.on('pageerror', (e: Error) => { fehler.push(e.message); });
  await seite.goto(`${server.ursprung}/?region=${region}&detail=0&propweite=0.3${wahl.zusatz}`, { waitUntil: 'domcontentloaded' });
  await seite.waitForSelector('[aria-label="Zustand der Spielfigur"] [role=meter]', { state: 'attached' });
  const figur = await seite.waitForFunction(() => { const k = (window as any).__szene?.children.filter((o: any) => o.type === 'Object3D' && o.visible && Number.isFinite(o.children[0]?.rotation.y)); return k?.length === 1 ? k[0] : false; });
  let p = ortVon(id); const ziel = p;
  suche: for (const r of [2, 3, 4]) for (let i = 0; i < 16; i++) { const q: [number, number] = [ziel[0] + Math.cos(i * Math.PI / 8) * r, ziel[1] + Math.sin(i * Math.PI / 8) * r]; if (welt.schub(q) < 1e-3 && Math.abs(welt.hoehe(q) - welt.hoehe(ziel)) < 1.5) { p = q; break suche; } }
  await figur.evaluate((o: any, [x, y, z]: number[]) => { o.position.set(x, y, z); }, [p[0], welt.hoehe(p) + .3, p[1]]);
  await seite.waitForSelector(`button[data-ort="${id}"]`, { state: 'attached' });
  await seite.waitForSelector('[data-stubenstufe=ruht]', { state: 'attached', timeout: 120_000 });
  await seite.evaluate((i: string) => { (document.querySelector(`button[data-ort="${i}"]`) as HTMLElement).click(); }, id);
  await seite.waitForSelector('[data-stubenstufe=offen]', { state: 'attached' }); await schlaf(6000);
  const bilder = await seite.evaluate(() => (window as any).__raum.liste()) as any[];
  const zuege = await seite.evaluate(() => { const w = (window as any).__raum, gl = w.finde().getContext(), je = new Map<number, any>(); for (const [bild, t, ms, art] of gl.__buch.zuege) { const e = je.get(bild) ?? { bild, t: Math.round(t), bilder: 0, netze: 0 }; e[art === 'netz' ? 'netze' : 'bilder'] += ms; je.set(bild, e); } return [...je.values()].sort((a, b) => b.bilder - a.bilder).slice(0, 8).map(e => ({ ...e, bilder: +e.bilder.toFixed(1), netze: +e.netze.toFixed(1) })); });
  const verlauf = await seite.evaluate(() => { const w = (window as any).__raum, gl = w.finde().getContext(), z = gl.__buch.zuege, t0 = z[0]?.[1] ?? 0; return { zaehler: w.bild, schritte: w.finde().__schritte ?? [], zuege: z.filter((x: any) => x[3] !== 'netz').map(([bild, t, ms, art, e]: any) => [bild, Math.round(t - t0), +ms.toFixed(1), art, e ? `${e.b}x${e.h}` : '']) }; });
  const masse = await seite.evaluate(() => { const w = (window as any).__raum, c = w.finde().domElement; return { leinwand: [c.width, c.height], blicke: w.blicke() }; });
  if (wahl.sehen === '1') for (const b of bilder) if (b.mb >= .3) b.sehen = await seite.evaluate((nr: number) => (window as any).__raum.pruefe(nr), b.nr);
  if (probe[id]) for (const blick of masse.blicke) {
    const nimm = async (wie: string) => writeFileSync(`${wahl.ablage}/${id}-${blick}-${wie}.png`, Buffer.from(await seite.evaluate((b: string) => (window as any).__raum.foto(b), blick), 'base64')); await nimm('vorher');
    const liste = Object.entries(probe[id]!).map(([k, n]) => { const t = bilder.filter(b => b.schluessel === k); if (!t.length) console.log('FEHLT', id, k); return t.map(b => [b.nr, n]); }).flat();
    const e = await seite.evaluate(([b, l]: [string, number[][]]) => { const w = (window as any).__raum, ohne = w.zeichne(b); w.zurueck = l.map(([nr, n]) => w.kleiner(nr, n)); return w.gegen(ohne, w.zeichne(b)); }, [blick, liste] as any); await nimm('nachher'); await seite.evaluate(() => { for (const z of (window as any).__raum.zurueck) z?.(); });
    console.log(id, blick, 'alles zusammen', liste.length, 'Bilder', JSON.stringify(e));
  }
  await danach?.(seite, id, bilder, masse.blicke);
  alles[id] = { ...masse, verlauf, zuege, bilder, fehler }; await browser.close();
  console.log(`\n${id}: Leinwand ${masse.leinwand.join(' × ')}, ${bilder.length} Bilder, ${bilder.reduce((s, b) => s + b.mb, 0).toFixed(0)} MB, ${bilder.reduce((s, b) => s + b.ms, 0).toFixed(0)} ms, Seitenfehler ${fehler.length}`);
  console.log(' teuerste gezeichnete Bilder:', zuege.slice(0, 5).map((z: any) => `${z.bilder} ms Bilder + ${z.netze} ms Netze`).join(' · '));
  for (const b of [...bilder].sort((x, y) => y.ms - x.ms).slice(0, 40)) { const s = b.sehen ?? {}, k = (n: number) => { const v = Object.values(s).filter(Boolean) as any[]; return v.length ? `${Math.max(...v.map(x => x[n].max))}/${Math.max(...v.map(x => x[n].ueber3))}` : '–'; };
    console.log(`${b.ms.toFixed(1).padStart(7)} ms ${b.mb.toFixed(1).padStart(6)} MB  ${b.schluessel}  halb ${k(1)}  viertel ${k(2)}  achtel ${k(3)}  Fläche ${Object.values(s).filter(Boolean).length ? Math.max(...(Object.values(s).filter(Boolean) as any[]).map(x => x[12].anders)) : '–'} %  ${b.orte[0] ?? ''}`); }
  writeFileSync(`${wahl.ablage}/raumbilder${wahl.name}.json`, JSON.stringify(alles, null, 1));
}
await server.schliesse(); process.exit(0);
