/**
 * BRACHLAND — eine Waffe im Spiel aus festen Blicken (D1320): in der Hand, Griff nah, am Körper, beim Gegner, Spielkamera.
 *   node tools/mess/waffenbild.mjs <ziel> <Knoten, z. B. Klinge> "<name>=<zusatz>[;<name>=<zusatz>…]" [gegner] [blick,…]
 * Die Blicke hängen an der Waffe selbst (Achse, Fläche), nicht an der Welt; gestellt wird die Kamera unmittelbar vor dem
 * Zeichnen (`scene.onBeforeRender`), das Spiel rechnet unverändert weiter. Echte GPU, über die Messsperre starten.
 */
import { mkdirSync } from 'node:fs';
import { createServer } from 'vite';
import { playwright } from './pw.mjs';

const [ziel, knoten = 'Klinge', staende = 'vorher=', gegner = 'wegelagerer', wahl = ''] = process.argv.slice(2);
if (!ziel) throw Error('Aufruf: node tools/mess/waffenbild.mjs <ziel> <Knoten> "name=zusatz;…" [gegner] [blick,…]');
mkdirSync(ziel, { recursive: true });
setTimeout(() => { console.log('NOTBREMSE'); process.exit(3); }, 200000).unref();
const PORT = 4197, server = await createServer({ logLevel: 'error', cacheDir: process.env.VITE_CACHE, server: { port: PORT, strictPort: true, host: '127.0.0.1', hmr: false, watch: null } });
await server.listen();
const { chromium } = await playwright();
const browser = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu-rasterization', '--ignore-gpu-blocklist'] });
// Ort: [Träger, Punkt auf der Achse (m, − zur Spitze), Abstand, Anteil Fläche, Anteil Schneide, Anteil Achse, Sichtfeld]
const BLICKE = {
  ganz: ['hand', -0.3, 1.6, 1, 0.25, 0.1, 34], blatt: ['hand', -0.42, 0.62, 1, 0.3, 0.15, 30], rueckseite: ['hand', -0.3, 1.2, -1, 0.3, 0.1, 34],
  griff: ['hand', -0.03, 0.55, 1, 0.45, 0.2, 30], streif: ['hand', -0.35, 0.8, 0.35, 0.2, 0.9, 32],
  finger: ['hand', 0, 0.5, -0.6, 1, 0.25, 32], daumen: ['hand', 0, 0.5, 0.9, -0.9, 0.2, 32], faust: ['hand', 0, 0.42, 1, -0.2, -0.5, 32],
  koerper: ['koerper', -0.2, 1.5, 1, 0.3, 0.1, 34], gegner: ['gegner', -0.25, 1.7, 1, 0.3, 0.1, 34], spiel: null,
};
const blicke = wahl ? wahl.split(',') : Object.keys(BLICKE);
for (const stand of staende.split(';')) {
  const i = stand.indexOf('='), name = stand.slice(0, i), zusatz = stand.slice(i + 1), t0 = Date.now(), fehler = [];
  const seite = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  seite.on('pageerror', e => fehler.push(e.message)); seite.on('console', m => { if (m.type() === 'error') fehler.push(m.text().slice(0, 200)); });
  await seite.goto(`http://127.0.0.1:${PORT}/?kampf=${gegner}&posenprobe=1&zeit=.42${zusatz}`, { waitUntil: 'domcontentloaded' });
  await seite.waitForFunction(k => { let n = 0; window.__szene?.traverse(o => { if (o.name === k) n++; }); return n >= 2; }, knoten, { timeout: 90000 });
  await seite.evaluate(() => { window.__posenprobe = { phase: 'bereit', gegenueber: 2.4 }; }); await seite.mouse.click(640, 360);
  await seite.waitForTimeout(5000);
  await seite.evaluate(k => {
    const alle = []; window.__szene.traverse(o => { if (o.name === k) alle.push(o); });
    const traeger = o => { for (let e = o; e; e = e.parent) if (e.name?.startsWith('Koerper_')) return 'koerper'; for (let e = o; e; e = e.parent) if (e.userData?.gleitBasis || e.userData?.griff_links !== undefined || (e.isGroup && 'griff_links' in e.userData)) return 'gegner'; return 'hand'; };
    const orte = {}; for (const o of alle) orte[traeger(o)] ??= o.parent;
    window.__waffenorte = Object.keys(orte); window.__blick = null;
    const alt = window.__szene.onBeforeRender;
    window.__szene.onBeforeRender = function (r, s, c, ...rest) {
      const b = window.__blick;
      if (orte.koerper && orte.hand) { const k = b?.[0] === 'koerper'; orte.koerper.visible = k; orte.hand.visible = !k; }
      if (b && c.isPerspectiveCamera && Math.abs(c.aspect - innerWidth / innerHeight) < .01 && orte[b[0]]) {
        const g = orte[b[0]], V = c.position.constructor; g.updateWorldMatrix(true, false); const m = g.matrixWorld.elements;
        const x = new V(m[0], m[1], m[2]).normalize(), y = new V(m[4], m[5], m[6]).normalize(), z = new V(m[8], m[9], m[10]).normalize();
        const p = new V(0, b[1], 0).applyMatrix4(g.matrixWorld);
        const w = z.multiplyScalar(b[3]).addScaledVector(x, b[4]).addScaledVector(y, b[5]).normalize();
        if (w.y < -.15) w.y = -.15; c.position.copy(p).addScaledVector(w, b[2]); c.up.set(0, 1, 0); c.lookAt(p); if (c.fov !== b[6]) { c.fov = b[6]; c.near = .05; c.updateProjectionMatrix(); } c.updateMatrixWorld(true);
      }
      alt?.call(this, r, s, c, ...rest);
    };
  }, knoten);
  for (const b of blicke) {
    await seite.evaluate(x => { window.__blick = x; }, BLICKE[b]); await seite.waitForTimeout(600);
    await seite.screenshot({ path: `${ziel}/${name}-${b}.png` });
  }
  console.log(name, await seite.evaluate(() => window.__waffenorte.join(',')), `${((Date.now() - t0) / 1000).toFixed(0)} s`, 'Fehler', fehler.length, fehler[0] ?? '');
  await seite.close();
}
await browser.close(); await server.close(); process.exit(0);
