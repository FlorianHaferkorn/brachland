/** Optionale Diagnose für genau die Fahrt aus vergleich.mjs. Die Seite erhält
 * diesen abgeschlossenen Funktionskörper vor dem Start der Render-Schleife. */
import { writeFileSync } from 'node:fs';
import { hofspur } from './hofspur.mjs';

export function hofTimerEinrichten() {
  const raf = window.requestAnimationFrame;
  const daten = { ursprung:performance.timeOrigin, gpu:[], verworfen:0, ausstehend:0, timer:null };
  const offen = [];
  let aktiv = false, anfang, gl, ext, szene, vorher;
  function lesen(ende) {
    if (!ext) return;
    const ungueltig = gl.getParameter(ext.GPU_DISJOINT_EXT);
    while (offen.length) {
      const { q, bild } = offen[0];
      if (ungueltig) daten.verworfen++;
      else if (gl.getQueryParameter(q,gl.QUERY_RESULT_AVAILABLE)) {
        const ns = gl.getQueryParameter(q,gl.QUERY_RESULT);
        if (Number.isFinite(ns) && ns >= 0) bild.gpuMs = ns/1e6;
        else daten.verworfen++;
      } else if (ende) daten.ausstehend++;
      else break;
      gl.deleteQuery(q);
      offen.shift();
    }
  }
  const mitUhr = f => raf.call(window,zeit => {
    if (!aktiv) return f.call(window,zeit);
    const beginn = performance.now();
    let bild, q;
    anfang = renderer => {
      if (bild) return;
      bild = { zeit, beginn, ende:null, gpuMs:null };
      if (!gl) {
        gl = renderer.getContext();
        ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
        daten.timer = !!ext;
      }
      if (!ext) return;
      lesen(false);
      q = gl.createQuery();
      if (q) gl.beginQuery(ext.TIME_ELAPSED_EXT,q);
    };
    try { return f.call(window,zeit); }
    finally {
      anfang = undefined;
      if (q) gl.endQuery(ext.TIME_ELAPSED_EXT);
      if (bild) {
        bild.ende = performance.now();
        daten.gpu.push(bild);
        if (q) offen.push({q,bild});
      }
    }
  });
  window.requestAnimationFrame = mitUhr;
  window.__hofaufnahme = {
    start() {
      szene = window.__szene;
      vorher = szene.onBeforeRender;
      szene.onBeforeRender = function (renderer,...args) {
        anfang?.(renderer);
        return vorher.call(this,renderer,...args);
      };
      aktiv = true;
      return performance.mark('brachland-hofuhr').startTime;
    },
    stopp() {
      aktiv = false;
      if (window.requestAnimationFrame === mitUhr) window.requestAnimationFrame = raf;
      szene.onBeforeRender = vorher;
    },
    ergebnis() { lesen(true); return daten; },
  };
}

/** Nur die von Hofspur benötigten Spuren aufbewahren. Keine Bilder, URLs oder Speicherinhalte. */
export function sammleHofereignisse(ziel, ereignisse) {
  for (const e of ereignisse) {
    const { name, ph, ts, pid, tid, dur, tdur } = e;
    if (name === 'brachland-hofuhr') {
      ziel.push({ name, ph, ts, pid, tid, args:{data:{startTime:e.args?.data?.startTime}} });
    } else if (ph === 'I' && (name === 'Display::FrameDisplayed' || name === 'Swap throttled')) {
      ziel.push({ name, ph, ts, pid, tid });
    } else if (ph === 'X' && (name === 'ProxyMain::BeginMainFrame'
        || name === 'SkiaOutputSurfaceImplOnGpu::SwapBuffers' || name === 'SkiaOutputDevice->ScheduleOverlays()')) {
      ziel.push({ name, ph, ts, pid, tid, dur, tdur });
    }
  }
}

export async function starteHofaufnahme(browser, seite) {
  const cdp = await browser.newBrowserCDPSession();
  const traceEvents = [];
  cdp.on('Tracing.dataCollected', ({value}) => sammleHofereignisse(traceEvents,value));
  await cdp.send('Tracing.start', {
    categories:'benchmark,viz,blink.user_timing,disabled-by-default-devtools.timeline.frame',
    transferMode:'ReportEvents',
  });
  const uhr = await seite.evaluate(() => window.__hofaufnahme.start());
  return async () => {
    try {
      await seite.evaluate(() => window.__hofaufnahme.stopp());
      // Letzte Abfragen asynchron auslaufen lassen, außerhalb der Routenzeit.
      await seite.waitForTimeout(300);
      const messung = await seite.evaluate(() => window.__hofaufnahme.ergebnis());
      const fertig = new Promise(ok => cdp.once('Tracing.tracingComplete',ok));
      await cdp.send('Tracing.end');
      const { dataLossOccurred } = await fertig;
      messung.spurverlust = !!dataLossOccurred;
      return { uhr, messung, traceEvents:dataLossOccurred ? null : traceEvents };
    } finally { await cdp.detach(); }
  };
}

export function sichereHofaufnahme(ziel, lauf, { route, fehler }, { uhr, messung, traceEvents }) {
  const daten = { uhr, route, messung, fehler };
  const schreibe = (datei, wert) => writeFileSync(ziel+'/'+datei, JSON.stringify(wert), {flag:'wx'});
  schreibe('zeit.json',daten);
  if (traceEvents) schreibe('chromium.json',{traceEvents});
  else console.warn('Hofspur unvollständig. Chromium meldet Datenverlust, Ausgabe bleibt offen.');
  const bericht = hofspur(daten,traceEvents);
  schreibe('hofspur.json',{lauf,quelle:'zeit.json',...bericht});
  console.log('Hofdiagnose',lauf,bericht.abdeckung,'Ausgabe',bericht.ausgabe);
}
