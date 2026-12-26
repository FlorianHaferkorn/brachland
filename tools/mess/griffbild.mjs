/**
 * BRACHLAND — Hände an der Waffe, nah, im Spiel (D1348): alter und neuer Griff bei gleicher Haltung und gleicher Kamera.
 *   [MANN=1] node tools/mess/griffbild.mjs <ziel.jpg> "<name>=<zusatz>[;…]" "<Clip>,<Anteil>,<waffe>,<r|l>[,<Seite>][;…]"
 * Seite: `finger` (Vorgabe, Blick auf die Fingerkuppen), `daumen`, `spitze` (den Stiel entlang), `gelenk` (Handrücken, Handgelenk und Unterarm), `innen` (dasselbe von der Handfläche), `kante` (von der Daumenseite). Die Haltung stellt `?pose=`, hier je Bild umgesetzt; die Kamera hängt
 * am Handknochen und nicht an den Fingern, steht also in allen Zeilen gleich. Zusatz `fremd` rechnet mit dem Griff des alten Modells,
 * `vorher` mit dem früheren Stand aus `.cache/vorher/griff.ts` und `griffe.json` (Importe dort auf `/src/…` stellen) und den Figurdateien daneben, falls vorhanden; dazu `&unterarm=0` für den starren Unterarm.
 * Ausgabe: eine Tafel, Zeile je Stand, Spalte je Haltung. Echte GPU, über die Messsperre starten.
 */
import { existsSync } from 'node:fs';
import sharp from 'sharp';
import { createServer } from 'vite';
import { playwright } from './pw.mjs';

const [ziel, staende, haltungen] = process.argv.slice(2);
if (!haltungen) throw Error('Aufruf: node tools/mess/griffbild.mjs <ziel.jpg> "name=zusatz;…" "Clip,Anteil,waffe,hand[,seite];…"');
setTimeout(() => { console.log('NOTBREMSE'); process.exit(3); }, 270000).unref();
const PORT = 4198, B = 440, server = await createServer({ logLevel: 'error', server: { port: PORT, strictPort: true, host: '127.0.0.1', hmr: false, watch: null } }); await server.listen();
const { chromium } = await playwright(), browser = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu-rasterization', '--ignore-gpu-blocklist'] });
const H = haltungen.split(';').map(h => h.split(',')), S = staende.split(';').map(s => [s.slice(0, s.indexOf('=')), s.slice(s.indexOf('=') + 1)]), teile = [];
const text = (t, w, h, g) => Buffer.from(`<svg width="${w}" height="${h}"><rect width="100%" height="100%" fill="#161616"/><text x="8" y="${h / 2 + g / 3}" font-family="Helvetica" font-size="${g}" fill="#fff">${t}</text></svg>`);
for (const [zeile, [name, zusatz]] of S.entries()) {
  const seite = await browser.newPage({ viewport: { width: B * 2, height: B * 2 }, deviceScaleFactor: 1 }), fehler = [];
  seite.on('pageerror', e => fehler.push(e.message));
  const aendere = (muster, f) => seite.route(muster, async r => { const a = await r.fetch(), alt = await a.text(), neu = f(alt); if (neu === alt) fehler.push(`nicht ersetzt: ${muster}`); await r.fulfill({ response: a, body: neu }); });
  if (process.env.MANN) await aendere('**/src/spieler/held.ts*', t => t.replace(/(name:\s*["']Wanderin["'],\s*geschlecht:\s*)["']w["'](,\s*koerper:\s*)["']w["']/, '$1"m"$2"m"'));
  await aendere('**/src/scenes/RegionsSzene.tsx*', t => t.replace(/= POSE_PROBE;/, '= window.__pose ?? POSE_PROBE;'));
  if (/fremd/.test(zusatz)) await aendere('**/src/kampf/griff.ts*', t => t.replace("/^.*\\/|\\.glb$/g", "/^.*\\/|(-fein)?\\.glb$/g"));
  if (/vorher/.test(zusatz)) await seite.route('**/src/kampf/griff.ts*', async r => r.fulfill({ response: await r.fetch({ url: `http://127.0.0.1:${PORT}/.cache/vorher/griff.ts` }) }));
  if (/vorher/.test(zusatz)) await seite.route('**/figuren/held/*-waldlaeufer-fein.glb*', async r => { const d = '.cache/vorher/' + new URL(r.request().url()).pathname.split('/').pop(); return existsSync(d) ? r.fulfill({ path: d, contentType: 'model/gltf-binary' }) : r.continue(); });
  await seite.goto(`http://127.0.0.1:${PORT}/?kampf=wegelagerer&zeit=.42&pose=${H[0].slice(0, 3).join(',')}${zusatz.replace(/fremd|vorher/, '')}`, { waitUntil: 'domcontentloaded' });
  await seite.waitForFunction(() => { let n = 0; window.__szene?.traverse(o => { if (o.name.startsWith('Koerper_')) n++; }); return n >= 2; }, null, { timeout: 90000 });
  await seite.addStyleTag({ content: 'body *:not(canvas):not(:has(canvas)){visibility:hidden!important}' }); await seite.waitForTimeout(6000);
  await seite.evaluate(() => {
    let figur; window.__szene.traverse(o => { if (!figur && o.name.startsWith('Koerper_')) for (let e = o; e; e = e.parent) if (e.getObjectByName('hand_l') && e.getObjectByName('hand_r')) { figur = e; break; } });
    const alt = window.__szene.onBeforeRender, V = window.__szene.position.constructor;
    window.__szene.onBeforeRender = function (r, s, c, ...rest) {
      const b = window.__blick;
      if (b && c.isPerspectiveCamera && Math.abs(c.aspect - innerWidth / innerHeight) < .01) {
        const h = figur.getObjectByName(`hand_${b.hand}`); h.updateWorldMatrix(true, false); const m = h.matrixWorld.elements, v = b.hand === 'r' ? -1 : 1;
        // Handknochen: +Y zu den Fingern, +Z zum Zeigefinger, ±X zum Handteller.
        const T = new V(m[0], m[1], m[2]).normalize().multiplyScalar(v), F = new V(m[4], m[5], m[6]).normalize(), Z = new V(m[8], m[9], m[10]).normalize();
        const w = { finger: [1, -.25, .25], daumen: [.75, -.55, .7], spitze: [.35, .1, 1], gelenk: [-1, -.1, .25], innen: [1, -.35, .3], kante: [.1, -.1, 1] }[b.seite], arm = /gelenk|innen|kante/.test(b.seite), p = h.getWorldPosition(new V()).addScaledVector(F, arm ? 0 : .09).addScaledVector(T, arm ? .01 : .03);
        c.position.copy(p).addScaledVector(T.clone().multiplyScalar(w[0]).addScaledVector(F, w[1]).addScaledVector(Z, w[2]).normalize(), arm ? .62 : .42); c.up.copy(Z); if (b.seite === 'spitze' || b.seite === 'kante') c.up.copy(T); c.lookAt(p); c.fov = 32; c.near = arm ? .38 : .31; /* schneidet Rumpf und Ärmel vor der Hand weg */ c.updateProjectionMatrix(); c.updateMatrixWorld(true);
      }
      alt?.call(this, r, s, c, ...rest);
    };
  });
  for (const [spalte, [clip, anteil, waffe, hand, blick = 'finger']] of H.entries()) {
    await seite.evaluate(([p, b]) => { window.__pose = p; window.__blick = b; }, [[clip, +anteil, waffe], { hand, seite: blick }]); await seite.waitForTimeout(700);
    teile.push({ input: await sharp(await seite.screenshot()).resize(B, B).toBuffer(), left: spalte * B, top: zeile * (B + 26) + 26 }, { input: text(`${name}: ${clip} ${anteil}, ${waffe}, ${hand === 'r' ? 'rechts' : 'links'}`, B, 26, 15), left: spalte * B, top: zeile * (B + 26) });
  }
  console.log(name, 'Fehler', fehler.length, fehler[0] ?? ''); await seite.close();
}
await sharp({ create: { width: B * H.length, height: S.length * (B + 26), channels: 3, background: '#161616' } }).composite(teile).jpeg({ quality: 86 }).toFile(ziel);
await browser.close(); await server.close(); process.exit(0);
