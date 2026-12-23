/** Misst der Rechner gedrosselt? Dieselbe Szene im Stand, ungedeckelt: ruhig, dann doppelt gezeichnet, dann wieder ruhig.
 * node tools/mess/takt.mjs --port 4181 [--ort dorf]… [--fenster] [--json <datei>]
 * Folgt die Bildzeit der Arbeit, dauert „doppelt“ durchgehend länger und „danach“ gleicht „ruhig“. Regelt der Rechner die Leistung,
 * fällt „doppelt“ nach etwa einer Sekunde zurück, und die erste Sekunde „danach“ ist deutlich schneller als der Rest.
 * --fenster öffnet ein sichtbares Fenster (schließt aus, dass macOS den fensterlosen Browser bremst). Immer über m1-sperre.sh starten. */
import { writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { playwright, strom, stromText } from './pw.mjs';

const ORTE = { dorf: '696.3,-656.8,50', weg: '-491,501,200', mulde: '-763,585,270' };
const { values: w } = parseArgs({ options: { port: { type: 'string', default: '4181' }, ort: { type: 'string', multiple: true }, fenster: { type: 'boolean' }, json: { type: 'string' } } });
const { chromium } = await playwright(), ergebnis = [];
const browser = await chromium.launch({ headless: !w.fenster, args: ['--use-angle=metal', '--enable-gpu-rasterization', '--ignore-gpu-blocklist', '--disable-gpu-vsync', '--disable-frame-rate-limit'] });
const uhr = setTimeout(() => { console.log('ABGEBROCHEN nach 4,5 Minuten'); process.exit(1); }, 270000);
try {
  console.log(`Ort | ruhig | doppelt, erste s | doppelt, danach | wieder ruhig, erste s | wieder ruhig, danach | Akku / Netzteil (ms je Bild${w.fenster ? ', sichtbares Fenster' : ', ohne Fenster'})`);
  for (const ort of w.ort ?? Object.keys(ORTE)) {
    if (!ORTE[ort]) throw Error('Unbekannter Ort ' + ort);
    const seite = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 }), fehler = [];
    seite.on('pageerror', e => fehler.push(e.message));
    await seite.goto(`http://127.0.0.1:${w.port}/?region=oental&absetzen=${ORTE[ort]}&zeit=.26&stueck=1`);
    await seite.waitForFunction(() => /Ladezeit/.test(document.body.textContent), null, { timeout: 90000 });
    await seite.waitForTimeout(8000);
    const reihen = await seite.evaluate(async () => {
      let wurzel; window.__szene.traverse(o => { wurzel ??= o.__r3f?.root; });
      const { gl, camera } = wurzel.getState(), szene = window.__szene, zeichne = gl.render;
      let doppelt = false;
      gl.render = function (s, k) {
        zeichne.call(this, s, k);
        if (!doppelt || s !== szene || k !== camera) return;
        const auto = gl.autoClear, grund = s.background; gl.autoClear = false; s.background = null;
        try { zeichne.call(this, s, k); } finally { gl.autoClear = auto; s.background = grund; }
      };
      // Mittlere Bildzeit je halbe Sekunde
      const lauf = async ms => { const aus = [], ende = performance.now() + ms; let t = performance.now(), n = 0;
        while (performance.now() < ende) { await new Promise(requestAnimationFrame); n++; const j = performance.now(); if (j - t >= 500) { aus.push(+((j - t) / n).toFixed(1)); t = j; n = 0; } } return aus; };
      const ruhig = await lauf(6000); doppelt = true; const schwer = await lauf(4000); doppelt = false; const danach = await lauf(7000);
      gl.render = zeichne;
      return { ruhig, doppelt: schwer, danach };
    });
    const mitte = l => [...l].sort((a, b) => a - b)[l.length >> 1]?.toFixed(1) ?? '–', s = strom();
    console.log([ort, mitte(reihen.ruhig), mitte(reihen.doppelt.slice(0, 2)), mitte(reihen.doppelt.slice(3)), mitte(reihen.danach.slice(0, 2)), mitte(reihen.danach.slice(3)), stromText(s)].join(' | '));
    if (fehler.length) { process.exitCode = 1; console.log('  Fehler: ' + [...new Set(fehler)].slice(0, 3).join(' / ')); }
    ergebnis.push({ ort, fenster: !!w.fenster, strom: s, ...reihen });
    await seite.close();
  }
} finally { clearTimeout(uhr); await browser.close(); if (w.json) writeFileSync(w.json, JSON.stringify(ergebnis, null, 1)); }
