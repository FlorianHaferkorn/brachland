/** GPU-Zeit eines Spielbilds und Ausgabe durch Chromiums Compositor auf der Hofroute.
 * node tools/mess/hofausgabe.mjs <neuer-name> [port]
 * node tools/mess/hofausgabe.mjs <vorhandener-name> --auswerten
 * Tracing und GPU-Timer kosten Bildzeit. Die FPS-Abnahme läuft separat mit hoftest.
 * GPU-Abfragen umfassen den ersten Szenenpass bis zum Ende des Render-Callbacks.
 * GPU-Arbeit und Compositor können sich überlappen.
 */
import { mkdirSync, readFileSync, writeFileSync, createWriteStream } from 'node:fs';
import { once } from 'node:events';
import { playwright } from './pw.mjs';
import { messroute, bereiteHofwestroute, laufeHofwestroute } from './hofwestroute.mjs';

const [name, port = '4173'] = process.argv.slice(2);
if (!/^[a-z0-9_-]+$/i.test(name ?? '') || (port !== '--auswerten' && (!/^\d+$/.test(port) || +port < 1 || +port > 65535))) throw Error('Neuer Ausgabename und Preview-Port erforderlich.');
const ausgabe = '.cache/mess/' + name;
if (port === '--auswerten') { auswerten(); process.exit(0); }
mkdirSync('.cache/mess', { recursive: true });
mkdirSync(ausgabe);
const weg = messroute('hofwest');
const { chromium } = await playwright();
const browser = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu-rasterization', '--ignore-gpu-blocklist'] });
try {
  const seite = await browser.newPage({ viewport: { width: 960, height: 540 }, deviceScaleFactor: 1 });
  const fehler = [];
  seite.on('pageerror', e => fehler.push(String(e)));
  await seite.addInitScript(() => {
    const original = window.requestAnimationFrame.bind(window);
    let aktuelleAbfrage = null, offen = [];
    const messung = window.__hofAusgabe = { gpu: [], verworfen: 0, aktiv: false };
    window.requestAnimationFrame = aufruf => original(zeit => {
      let gl, ext;
      const beginn = performance.now();
      const alt = messung.anfangen;
      messung.anfangen = renderer => {
        if (!messung.aktiv || aktuelleAbfrage) return;
        gl = renderer.getContext();
        ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
        if (!ext) throw Error('Keine GPU-Timer-Abfragen verfügbar.');
        if (gl.getParameter(ext.GPU_DISJOINT_EXT)) {
          for (const eintrag of offen) gl.deleteQuery(eintrag.q);
          messung.verworfen += offen.length;
          offen = [];
        }
        while (offen.length && gl.getQueryParameter(offen[0].q, gl.QUERY_RESULT_AVAILABLE)) {
          const { q, ...bild } = offen.shift();
          bild.gpuMs = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6;
          gl.deleteQuery(q);
          messung.gpu.push(bild);
        }
        aktuelleAbfrage = gl.createQuery();
        gl.beginQuery(ext.TIME_ELAPSED_EXT, aktuelleAbfrage);
      };
      try { aufruf(zeit); } finally {
        if (aktuelleAbfrage) {
          gl.endQuery(ext.TIME_ELAPSED_EXT);
          offen.push({ q: aktuelleAbfrage, zeit, beginn, ende: performance.now() });
          aktuelleAbfrage = null;
        }
        messung.anfangen = alt;
      }
    });
  });
  await seite.goto('http://127.0.0.1:' + port + '/?absetzen=' + weg.start + '&zeit=0.26&kontur=0&ziel=milbinger', { waitUntil: 'domcontentloaded' });
  await seite.waitForFunction(() => window.__szene && document.body.textContent.includes('Ladezeit'), null, { timeout: 150000 });
  await seite.waitForTimeout(15000);
  await bereiteHofwestroute(seite, weg);
  await seite.evaluate(() => {
    const szene = window.__szene, vorher = szene.onBeforeRender;
    szene.onBeforeRender = function (renderer, ...args) {
      window.__hofAusgabe.anfangen?.(renderer);
      return vorher.call(this, renderer, ...args);
    };
  });
  const cdp = await browser.newBrowserCDPSession();
  await cdp.send('Tracing.start', { categories: 'benchmark,viz,blink.user_timing,disabled-by-default-devtools.timeline.frame', transferMode: 'ReturnAsStream' });
  const uhr = await seite.evaluate(() => {
    window.__hofAusgabe.aktiv = true;
    return performance.mark('brachland-hofuhr').startTime;
  });
  const route = await laufeHofwestroute(seite);
  await seite.waitForTimeout(300);
  const messung = await seite.evaluate(() => {
    const { gpu, verworfen } = window.__hofAusgabe;
    window.__hofAusgabe.aktiv = false;
    return { gpu, verworfen, ursprung: performance.timeOrigin };
  });
  const fertig = new Promise(ok => cdp.once('Tracing.tracingComplete', ok));
  await cdp.send('Tracing.end');
  const { stream } = await fertig;
  writeFileSync(ausgabe + '/zeit.json', JSON.stringify({ uhr, route, messung, fehler }));
  const datei = createWriteStream(ausgabe + '/chromium.json', { flags: 'wx' });
  for (;;) {
    const paket = await cdp.send('IO.read', { handle: stream, size: 1024 * 1024 });
    if (!datei.write(paket.data, paket.base64Encoded ? 'base64' : 'utf8')) await once(datei, 'drain');
    if (paket.eof) break;
  }
  datei.end(); await once(datei, 'finish');
  await cdp.send('IO.close', { handle: stream });
  if (route.fehler || fehler.length) throw Error(JSON.stringify({ route: route.fehler, fehler }));
} finally { await browser.close(); }
auswerten();

/** Gleiche monotone Uhr über die User-Timing-Marke. Die Positionszuordnung
 * beschreibt den Ort zur Ausgabezeit, keine Identität zwischen GPU- und Displaybild.
 * FrameDisplayed ist die Ausgabe des Headless-Compositors, kein physischer Panelzeitstempel. */
function auswerten() {
  const { uhr, route, messung, fehler } = JSON.parse(readFileSync(ausgabe + '/zeit.json', 'utf8'));
  if (!route.fertig || route.fehler || fehler.length || route.wegpunkte.length !== messroute('hofwest').punkte.length - 1)
    throw Error('Messroute unvollständig oder Spielfehler.');
  const { traceEvents } = JSON.parse(readFileSync(ausgabe + '/chromium.json', 'utf8'));
  const marken = traceEvents.filter(e => e.name === 'brachland-hofuhr');
  if (marken.length !== 1) throw Error('Uhrabgleich nicht eindeutig.');
  const versatz = marken[0].ts / 1000 - uhr;
  const start = route.startMs - messung.ursprung, ende = route.endeMs - messung.ursprung;
  const bilder = route.bilder.map(([t, x, z]) => ({ zeit: t - messung.ursprung, x, z }));
  const position = zeit => {
    let a = 0, b = bilder.length - 1;
    while (a < b) {
      const m = Math.ceil((a + b) / 2);
      if (bilder[m].zeit <= zeit) a = m;
      else b = m - 1;
    }
    return bilder[a];
  };
  const ausgaben = traceEvents.filter(e => e.name === 'Display::FrameDisplayed' && e.ph === 'I');
  if (new Set(ausgaben.map(e => e.pid + '/' + e.tid)).size !== 1) throw Error('Display-Spur fehlt oder ist mehrdeutig.');
  const swaps = traceEvents.filter(e => e.ph === 'X' && ['SkiaOutputSurfaceImplOnGpu::SwapBuffers', 'SkiaOutputDevice->ScheduleOverlays()'].includes(e.name));
  const intervalle = zeiten => zeiten.slice(1).map((zeit, i) => ({ zeit, ms: zeit - zeiten[i] }))
    .filter(({ zeit, ms }) => zeit - ms >= start && zeit <= ende);
  const ausgabezeiten = intervalle(ausgaben.map(e => e.ts / 1000 - versatz).sort((a, b) => a - b));
  const raf = intervalle(bilder.map(b => b.zeit));
  const gpu = messung.gpu.filter(b => b.zeit >= start && b.zeit <= ende);
  const imUmkreis = (mitteX, mitteZ) => zeit => {
    const { x, z } = position(zeit);
    return Math.hypot(x - mitteX, z - mitteZ) <= 6;
  };
  const rund = n => Math.round(n * 100) / 100;
  const statistik = zahlen => {
    if (zahlen.length < 2 || !zahlen.every(Number.isFinite)) throw Error('Messwerte fehlen.');
    zahlen.sort((a, b) => a - b);
    const quantil = anteil => rund(zahlen[Math.floor(zahlen.length * anteil)]);
    return { anzahl: zahlen.length, medianMs: quantil(.5), p95Ms: quantil(.95), maxMs: rund(zahlen.at(-1)), ueber50: zahlen.filter(n => n > 50).length };
  };
  const gruppieren = filter => {
    const dargestellt = ausgabezeiten.filter(b => filter(b.zeit));
    const gpuBilder = gpu.filter(b => filter(b.zeit));
    const spitzen = dargestellt.toSorted((a, b) => b.ms - a.ms).slice(0, 4).map(({ zeit, ms }) => {
      const { x, z } = position(zeit);
      const ueberlappend = swaps.map(e => {
        const ab = e.ts / 1000 - versatz - (zeit - ms), dauer = e.dur / 1000;
        return { name: e.name, beginnRelativMs: rund(ab), dauerMs: rund(dauer), threadMs: Number.isFinite(e.tdur) ? rund(e.tdur / 1000) : null,
          gemeinsamMs: rund(Math.max(0, Math.min(ms, ab + dauer) - Math.max(0, ab))) };
      }).filter(e => e.gemeinsamMs > 0).sort((a, b) => b.gemeinsamMs - a.gemeinsamMs);
      return { seitStartMs: rund(zeit - start), intervallMs: rund(ms), x: rund(x), z: rund(z),
        swap: ueberlappend.find(e => e.name.endsWith('::SwapBuffers')),
        overlays: ueberlappend.find(e => e.name.endsWith('ScheduleOverlays()')) };
    });
    return { gpu: statistik(gpuBilder.map(b => b.gpuMs)), callbackWandzeit: statistik(gpuBilder.map(b => b.ende - b.beginn)),
      raf: statistik(raf.filter(b => filter(b.zeit)).map(b => b.ms)), ausgabe: statistik(dargestellt.map(b => b.ms)), spitzen };
  };
  const bericht = { wegpunkte: route.wegpunkte.length, verworfeneGpuAbfragen: messung.verworfen,
    route: gruppieren(() => true), hofanfang: gruppieren(imUmkreis(1443, 400)), richtungswechsel: gruppieren(imUmkreis(1391, 412)) };
  writeFileSync(ausgabe + '/bericht.json', JSON.stringify(bericht, null, 2) + '\n');
  console.log(JSON.stringify(bericht));
}
