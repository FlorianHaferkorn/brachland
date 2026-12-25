/**
 * BRACHLAND — eine Waffe im Spiel aus festen Blicken (D1320): in der Hand, Griff nah, am Körper, beim Gegner, Spielkamera.
 *   node tools/mess/waffenbild.mjs <ziel> <Knoten, z. B. Klinge> "<name>=<zusatz>[;<name>=<zusatz>…]" [gegner] [blick,…]
 * Die Blicke hängen an der Waffe selbst (Achse, Fläche), nicht an der Welt; gestellt wird die Kamera unmittelbar vor dem
 * Zeichnen (`scene.onBeforeRender`), das Spiel rechnet unverändert weiter. Echte GPU, über die Messsperre starten.
 * Der Blick `schlag` (nur auf Wunsch) lässt den Gegner einen Hieb in festen Schritten zeigen: `<name>-schlag-00.png` … mit
 * stehender Kamera, 24 Bilder je Sekunde Spielzeit — so stehen zwei Waffen im selben Augenblick nebeneinander.
 * `eigen` (nur auf Wunsch): die Figur schlägt selbst, viermal (leicht, schwer), im rechnenden Kampf mit stehender Kamera — zeigt, ob Bügel oder Kopf
 * den Körper treffen. Allein angeben: Die anderen Blicke brauchen die Posenprobe. `MANN=1` davor: dieselben Blicke mit männlicher Figur.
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
  koerper: ['koerper', -0.2, 1.5, 1, 0.3, 0.1, 34], gegner: ['gegner', -0.25, 1.7, 1, 0.3, 0.1, 34], spiel: null, spitze: null,
  gabel: ['koerper', -1.2, 2.3, 1, 0.6, 0.1, 36],
};
const blicke = wahl ? wahl.split(',') : Object.keys(BLICKE);
const STELLE = k => {
        window.__blick = null; const o = []; window.__szene.traverse(q => { if (q.name === k) o.push(q); });
        const V = window.__szene.position.constructor, wo = q => q.getWorldPosition(new V());
        const alle = []; window.__szene.traverse(q => { if (q.name === 'pelvis') alle.push(wo(q)); });
        // Spieler: das Becken über der Körperkopie; Gegner: das nächste andere davor
        let s = null; window.__szene.traverse(q => { if (!s && q.name?.startsWith('Koerper_')) for (let e = q; e; e = e.parent) if (e.name === 'pelvis' || e.getObjectByName?.('pelvis')) { s = wo(e.name === 'pelvis' ? e : e.getObjectByName('pelvis')); break; } });
        const g = alle.filter(q => q.distanceTo(s) > .5).sort((a, c) => a.distanceTo(s) - c.distanceTo(s))[0];
        const d = s.clone().sub(g); d.y = 0; d.normalize(); const quer = new V(d.z, 0, -d.x), z = g.clone().addScaledVector(d, .7);
        window.__standkamera = { ort: [z.x + quer.x * 3.4 + d.x * .5, z.y + .75, z.z + quer.z * 3.4 + d.z * .5], ziel: [z.x, z.y + .25, z.z] };
};
// Der Speer hängt gedreht im Handknoten: Die Spitze wird an den Punkten des Netzes gesucht, nicht auf der Achse.
const SPITZE = k => {
  const V = window.__szene.position.constructor; let beste = null;
  window.__szene.traverse(o => {
    if (o.name !== k) return;
    for (let e = o; e; e = e.parent) if (!e.visible || e.name?.startsWith('Koerper_') || (e.isGroup && 'griff_links' in e.userData)) return;
    const hand = o.parent.getWorldPosition(new V());
    o.traverse(n => { const p = n.isMesh && n.geometry.attributes.position; if (p) for (let i = 0; i < p.count; i++) { const w = new V().fromBufferAttribute(p, i).applyMatrix4(n.matrixWorld), d = w.distanceTo(hand); if (!beste || d > beste.d) beste = { d, w, hand }; } });
  });
  const a = beste.w.clone().sub(beste.hand).normalize(), q = new V(a.z, 0, -a.x).normalize(), z = beste.w.clone().addScaledVector(a, -.13);
  window.__standkamera = { ort: [z.x + q.x * .75 - a.x * .1, z.y + .38, z.z + q.z * .75 - a.z * .1], ziel: [z.x, z.y, z.z] };
};
const HIEB = [['vorlauf', 16], ['aktiv', 5], ['erholung', 15]];
for (const stand of staende.split(';')) {
  const i = stand.indexOf('='), name = stand.slice(0, i), zusatz = stand.slice(i + 1), t0 = Date.now(), fehler = [];
  const seite = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  seite.on('pageerror', e => fehler.push(e.message)); seite.on('console', m => { if (m.type() === 'error') fehler.push(m.text().slice(0, 200)); });
  if (process.env.MANN) await seite.route('**/src/spieler/held.ts*', async r => { const a = await r.fetch(); await r.fulfill({ response: a, body: (await a.text()).replace(/(name:\s*["']Wanderin["'],\s*geschlecht:\s*)["']w["'](,\s*koerper:\s*)["']w["']/, '$1"m"$2"m"') }); });
  await seite.goto(`http://127.0.0.1:${PORT}/?kampf=${gegner}${blicke.includes('eigen') ? '' : '&posenprobe=1'}&zeit=.42${zusatz}`, { waitUntil: 'domcontentloaded' });
  await seite.waitForFunction(k => { let n = 0; window.__szene?.traverse(o => { if (o.name === k) n++; }); return n >= 2; }, knoten, { timeout: 90000 });
  await seite.evaluate(() => { window.__posenprobe = { phase: 'bereit', gegenueber: 2.4 }; }); await seite.mouse.click(640, 360);
  await seite.waitForTimeout(5000);
  await seite.evaluate(k => {
    const alle = []; window.__szene.traverse(o => { if (o.name === k) alle.push(o); });
    const traeger = o => { for (let e = o; e; e = e.parent) if (e.name?.startsWith('Koerper_')) return 'koerper'; for (let e = o.parent; e; e = e.parent) if (e.isGroup && 'griff_links' in e.userData) return 'gegner'; return 'hand'; };
    const orte = {}; for (const o of alle) orte[traeger(o)] ??= o.parent;
    window.__waffenorte = Object.keys(orte); window.__blick = null;
    const alt = window.__szene.onBeforeRender;
    window.__szene.onBeforeRender = function (r, s, c, ...rest) {
      const b = window.__blick, fest = window.__standkamera;
      if (fest && c.isPerspectiveCamera && Math.abs(c.aspect - innerWidth / innerHeight) < .01) { c.position.set(...fest.ort); c.up.set(0, 1, 0); c.lookAt(...fest.ziel); c.fov = 40; c.updateProjectionMatrix(); c.updateMatrixWorld(true); }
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
    if (b === 'schlag') {
      await seite.evaluate(STELLE, knoten);
      let n = 0;
      for (const [phase, schritte] of HIEB) for (let j = 0; j < schritte; j++) {
        await seite.evaluate(([ph, a]) => new Promise(f => { window.__posenprobe = { phase: ph, anteil: a, gegenueber: 2.4 }; let r = 3; const w = () => (r-- ? requestAnimationFrame(w) : f()); w(); }), [phase, j / schritte]);
        await seite.screenshot({ path: `${ziel}/${name}-schlag-${String(n++).padStart(2, '0')}.png` });
      }
      await seite.evaluate(() => { window.__standkamera = null; window.__posenprobe = { phase: 'bereit', gegenueber: 2.4 }; });
      continue;
    }
    if (b === 'eigen') {
      // Hier rechnet der Kampfplatz wirklich (ohne Posenprobe); Bilder in Echtzeit, die Kamera steht je Hieb neu.
      for (let h = 0, n = 0; h < 4; h++) {
        await seite.evaluate(STELLE, knoten); await seite.keyboard.press(h % 2 ? 'KeyI' : 'KeyJ');
        for (let j = 0; j < 12; j++) await seite.screenshot({ path: `${ziel}/${name}-eigen-${String(n++).padStart(2, '0')}.jpg`, type: 'jpeg', quality: 85 });
        await seite.waitForTimeout(500);
      }
      continue;
    }
    await seite.evaluate(x => { window.__blick = x; }, BLICKE[b]); await seite.waitForTimeout(600);
    if (b === 'spitze') await seite.evaluate(SPITZE, knoten).then(() => seite.waitForTimeout(600));
    await seite.screenshot({ path: `${ziel}/${name}-${b}.png` });
    if (b === 'spitze') await seite.evaluate(() => { window.__standkamera = null; });
  }
  console.log(name, await seite.evaluate(() => window.__waffenorte.join(',')), `${((Date.now() - t0) / 1000).toFixed(0)} s`, 'Fehler', fehler.length, fehler[0] ?? '');
  await seite.close();
}
await browser.close(); await server.close(); process.exit(0);
