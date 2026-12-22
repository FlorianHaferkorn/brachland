/**
 * D840: Tier in der echten Welt und im Kampf, zwei Fassungen bei gleicher Kamera, Bildzeit abwechselnd gemessen.
 *   node tools/mess/tierwelt.mjs <ziel> "<x,z,grad>" <Netzname im Tier> "alt=<zusatz>|neu=<zusatz>" [teile=welt,folge,kampf,zeit] [ansichten=seite,drei,kopf]
 * Die Kamera hängt am Tier (Ansicht und Abstand aus SICHT, Blickrichtung aus dem Kurs), dadurch zeigen beide Fassungen denselben
 * Ausschnitt. `gegner=wolf` nimmt für den Kampf statt der Begegnung den Kampfplatz (`?kampf=`): dieselbe Aufstellung in beiden
 * Fassungen, auch für die Bildzeit (dann aus der Spielkamera). `zeit` misst rAF-Abstände ohne Bildsynchronisation in der Folge alt, neu, neu, alt. Braucht einen Server
 * (`MESS_URL`, sonst 127.0.0.1:4173) und läuft nur über die Messsperre.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { playwright } from './pw.mjs';
import { laufzeiten } from './bildzeiten.mjs';

const [ziel, ort, netz, fassungen, ...rest] = process.argv.slice(2);
if (!fassungen) throw Error('Aufruf: tierwelt.mjs <ziel> "<x,z,grad>" <Netz> "alt=…|neu=…" [teile=…] [ansichten=…]');
const wahl = Object.fromEntries(rest.map(r => r.split(/=(.*)/s).slice(0, 2)));
const teile = (wahl.teile ?? 'welt,kampf,zeit').split(','), ansichten = (wahl.ansichten ?? 'seite,drei,kopf').split(',');
const art = Object.fromEntries(fassungen.split('|').map(f => f.split(/=(.*)/s).slice(0, 2)));
const BASIS = process.env.MESS_URL ?? 'http://127.0.0.1:4173', SEK = Number(wahl.sekunden ?? 8);
await mkdir(ziel, { recursive: true });
const { chromium } = await playwright();
const start = frei => chromium.launch({ args: ['--use-angle=metal', '--enable-gpu-rasterization', '--ignore-gpu-blocklist',
  ...(frei ? ['--disable-gpu-vsync', '--disable-frame-rate-limit'] : [])] });

/** Weg der Kamera im Tierraum (vorn = −Z), Blickhöhe und Abstand in Tierhöhen. */
const SICHT = { seite: [-1, .22, -.12, .5, 3.6], drei: [-.8, .3, -.85, .5, 3.4], kopf: [-.9, .12, -.75, .42, 1.5], vorn: [0, .25, -1, .5, 3.2], hinten: [.6, .4, 1, .5, 3.6], rechts: [1, .22, -.12, .5, 3.6] };
async function oeffne(b, zusatz) {
  const s = await b.newPage({ viewport: { width: 1280, height: 720 } });
  s.fehler = [];
  s.on('pageerror', e => s.fehler.push(String(e).slice(0, 300)));
  s.on('console', m => { if (m.type() === 'error' || /Ersatzdarstellung/.test(m.text())) s.fehler.push(m.text().slice(0, 300)); });
  const t = Date.now();
  await s.goto(`${BASIS}/?absetzen=${ort}${zusatz}`, { waitUntil: 'domcontentloaded' });
  await s.waitForFunction(n => window.__szene?.getObjectByName(n) && document.body.textContent.includes('Ladezeit'), netz, { timeout: 150_000 });
  await s.waitForTimeout(4000);
  await s.evaluate(([n, SICHT]) => {
    const szene = window.__szene, zuvor = szene.onBeforeRender;
    let haupt;
    let gewaehlt;
    // Im Kampf zählt das Tier, das der Figur am nächsten steht, nicht das erste gleichnamige in der Szene.
    window.__naechstes = () => { const [x, , z] = window.__kamera, d = o => Math.hypot(o.matrixWorld.elements[12] - x, o.matrixWorld.elements[14] - z), a = []; szene.traverse(o => { if (o.name === n) a.push(o); }); gewaehlt = a.sort((p, q) => d(p) - d(q))[0]; };
    window.__tier = () => { let o = gewaehlt ??= szene.getObjectByName(n); while (o.parent && o.parent !== szene && Math.hypot(o.parent.matrixWorld.elements[12], o.parent.matrixWorld.elements[14]) > 1) o = o.parent; return o; };
    window.__netze = () => { const a = []; window.__tier().traverse(o => { if (o.isMesh && o.visible) a.push(o.name); }); return a; };
    szene.onBeforeRender = function (r, sz, k, ...x) {
      zuvor?.call(this, r, sz, k, ...x);
      const blick = window.__blick;
      if (!blick || !k.isPerspectiveCamera) return;
      haupt ??= k; if (k !== haupt) return;
      const o = window.__tier(), p = o.matrixWorld.elements, h = blick.hoehe;
      if (blick.sicht === 'kampf') {
        // Quer zur Achse Spielkamera–Tier: Figur und Tier stehen nebeneinander im Bild, gleich wer hinter wem steht.
        const f = blick.figur, dx = p[12] - f[0], dz = p[14] - f[2], l = Math.hypot(dx, dz) || 1, mx = (p[12] + f[0]) / 2, mz = (p[14] + f[2]) / 2, my = p[13] + .75, weit = Math.max(4.2, l * 1.15 + 2.2);
        k.position.set(mx - dz / l * weit, my + weit * .22, mz + dx / l * weit); k.lookAt(mx, my, mz); k.updateMatrixWorld(true); return;
      }
      const [vx, vy, vz, hoch, ab] = SICHT[blick.sicht];
      // Die Fernstufe richtet sich nach der Spielkamera. Aufgenommen wird aus der Nähe, also zeigt das Bild die Nahstufe.
      { const l = []; let krank = false; o.traverse(x => { if (x.isMesh) { l.push(x); krank ||= x.name.startsWith('Befall') && x.visible; } }); if (l.some(x => x.name.endsWith('_fern') && x.visible)) for (const x of l) x.visible = !x.name.endsWith('_fern') && (x.name !== 'Befall' || krank); }
      if (!blick.kurs || !blick.fest) blick.kurs = [p[8], p[10]];
      const n = Math.hypot(...blick.kurs) || 1, c = blick.kurs[1] / n, si = blick.kurs[0] / n, l = Math.hypot(vx, vy, vz);
      // Beim Kopf liegt der Zielpunkt eine halbe Tierhöhe vor der Mitte.
      const vor = blick.sicht === 'kopf' ? -.85 * h : 0, mx = p[12] + si * vor, my = p[13] + h * hoch, mz = p[14] + c * vor;
      const wx = c * vx + si * vz, wz = -si * vx + c * vz;
      k.position.set(mx + wx / l * ab * h, my + vy / l * ab * h, mz + wz / l * ab * h); k.lookAt(mx, my, mz); k.updateMatrixWorld(true);
    };
  }, [netz, SICHT]);
  s.ladezeit = Date.now() - t;
  return s;
}
const blende = s => s.evaluate(() => { const c = document.createElement('style'); c.textContent = '*{visibility:hidden!important}canvas{visibility:visible!important}'; document.body.appendChild(c); });
const sicht = (s, name, fest = false) => s.evaluate(([sicht, hoehe, fest]) => { window.__blick = sicht ? { sicht, hoehe, fest } : null; }, [name, Number(wahl.hoehe ?? .8), fest]);
const bericht = {}, KAMPF = wahl.gegner ? `&kampf=${wahl.gegner}` : '';
const b = await start(false);
try {
  if (teile.some(t => t !== 'zeit')) for (const [name, zusatz] of Object.entries(art)) {
    // Ohne Weltbilder gleich auf den Kampfplatz: spart je Fassung einen Ladevorgang in der Sperre.
    const direkt = KAMPF && !teile.includes('welt'); let s = await oeffne(b, zusatz + (direkt ? KAMPF : ''));
    await blende(s);
    if (teile.includes('welt')) for (const a of ansichten) {
      await sicht(s, a); await s.waitForTimeout(700);
      await s.screenshot({ path: join(ziel, `welt-${a}-${name}.png`) });
    }
    // Bewegungsfolge: mitgeführte Kamera von der Seite, mit der Uhrzeit jedes Bildes im Bericht.
    const folge = []; if (teile.includes('folge')) { await sicht(s, 'seite'); await s.waitForTimeout(500); for (let i = 0; i < 8; i++) { folge.push(await s.evaluate(() => { const p = window.__tier().matrixWorld.elements; return [performance.now(), p[12], p[14]].map(v => +v.toFixed(2)); })); await s.screenshot({ path: join(ziel, `folge-${i}-${name}.png`) }); } }
    bericht[name] = { netze: await s.evaluate(() => window.__netze()), ...(folge.length ? { folge } : {}) };
    if (teile.includes('kampf')) {
      if (KAMPF && !direkt) { const vor = s; await vor.close(); s = await oeffne(b, zusatz + KAMPF); s.fehler.unshift(...vor.fehler); await blende(s); }
      await sicht(s, null); await s.keyboard.down('w');
      await s.waitForSelector('[data-kampf][data-gegner]', { timeout: 6000, state: 'attached' }).catch(() => s.fehler.push('kein Kampf')); await s.keyboard.up('w');
      await s.keyboard.press('l'); await s.waitForTimeout(500);
      await s.evaluate(() => { const alt = window.__szene.onBeforeRender; window.__blick = null; window.__szene.onBeforeRender = function (r, sz, k, ...x) { if (k.isPerspectiveCamera && !window.__blick) { const e = k.matrixWorld.elements; window.__kamera = [e[12], e[13], e[14], -e[8], -e[10]]; } return alt.call(this, r, sz, k, ...x); }; });
      await s.waitForTimeout(200); await s.evaluate(() => window.__naechstes());
      for (let i = 0; i < 8; i++) {
        // Die Spielkamera steht rund 4 m hinter der Figur: So liegt deren Ort fest, ohne die Szene zu kennen.
        await s.evaluate(([h, nah]) => { const [x, y, z, a, b] = window.__kamera ?? [0, 0, 0, 0, 1], l = Math.hypot(a, b) || 1; window.__blick = nah ? { sicht: nah, hoehe: h } : { sicht: 'kampf', hoehe: h, figur: [x + a / l * 4, y, z + b / l * 4] }; }, [Number(wahl.hoehe ?? .8), [null, 'seite', null, 'drei', null, 'kopf', null, 'drei'][i]]); await s.waitForTimeout(330);
        await s.screenshot({ path: join(ziel, `kampf-${i}-${name}.png`) });
      }
      bericht[name].kampf = await s.evaluate(() => { const k = document.querySelector('[data-kampf]'); return k && `${k.dataset.ich} | ${k.dataset.gegner}`; });
    }
    bericht[name].fehler = s.fehler; bericht[name].laden = s.ladezeit;
    await s.close();
  }
} finally { await b.close(); }
if (teile.includes('zeit')) {
  const f = await start(true), reihen = {};
  try {
    const [a, n] = Object.keys(art);
    for (const name of [a, n, n, a]) {
      const s = await oeffne(f, art[name] + KAMPF); await blende(s);
      if (!KAMPF) await sicht(s, 'drei'); await s.waitForTimeout(1500);
      const marken = await s.evaluate(ms => new Promise(fertig => { const m = [], t0 = performance.now(); const schritt = t => { m.push([t]); if (performance.now() - t0 < ms) requestAnimationFrame(schritt); else fertig(m); }; requestAnimationFrame(schritt); }), SEK * 1000);
      (reihen[name] ??= []).push(marken);
      await s.close();
    }
  } finally { await f.close(); }
  for (const [name, r] of Object.entries(reihen)) {
    const kurz = l => { const z = laufzeiten(...l); return { fps: +z.fps.toFixed(1), median: +z.medianMs.toFixed(2), p95: +z.p95Ms.toFixed(2), p99: +z.p99Ms.toFixed(2) }; };
    (bericht[name] ??= {}).zeit = { gesamt: kurz(r), laeufe: r.map(x => kurz([x])) };
  }
}
await writeFile(join(ziel, 'bericht.json'), JSON.stringify(bericht, null, 1));
console.log(JSON.stringify(bericht, null, 1));
if (Object.values(bericht).some(x => x.fehler?.length)) process.exitCode = 1;
