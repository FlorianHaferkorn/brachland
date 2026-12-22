/** G-147. Nur die erste F/Escape-Paarung von regentenwahl. Alle Zeiten in ms.
 * MESS_WEHRDIALOG=1 node tools/mess/spielabnahme.mjs --dist dist --metal --fall regentenwahl
 * Offline erneut auswerten mit node tools/mess/wehrdialog.mjs <roh.json>. */
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { laufzeiten } from './bildzeiten.mjs';

// Vor der Navigation anmelden. OrtsEingabe stoppt spätere Capture-Hörer am Fenster.
// Diese Funktion muss ohne Modulbindungen als Playwright-Init-Skript laufen.
export function beobachteWehrdialog(titel) {
  const marken = [], bilder = [], aufrufe = [], fehler = [];
  let aktiv = false;
  function taste(e) {
    if (aktiv && !e.repeat && (e.code === 'KeyF' || e.code === 'Escape'))
      marken.push([e.code, performance.now(), e.timeStamp]);
  }
  window.addEventListener('keydown', taste, true);
  window.__wehrdialogStart = () => {
    const szene = window.__szene;
    let wurzel;
    szene?.traverse(o => { wurzel ??= o.__r3f?.root; });
    if (aktiv || !wurzel || wurzel.getState().frameloop !== 'always' || document.hidden)
      throw Error('Kein eindeutiger sichtbarer Start der Wehrprobe');
    const { gl, camera } = wurzel.getState(), render = gl.render;
    const merke = name => marken.push([name, performance.now()]);
    let offen = false, bereit = false, schleife = 'always', id;
    function dialog() {
      const element = Array.from(document.querySelectorAll('[role="dialog"][aria-modal="true"]'))
        .find(d => document.getElementById(d.getAttribute('aria-labelledby'))?.textContent === titel);
      if (!!element !== offen) { offen = !!element; merke(offen ? 'offen' : 'zu'); }
      // „Abbrechen“ ist sofort aktiv. Die anderen Aktionen folgen nach zwei rAF.
      if (!bereit && element?.querySelector('button:enabled:not([data-ort-fokus="anfang"])')) {
        bereit = true;
        merke('bereit');
      }
    }
    function pruefe() {
      const s = wurzel.getState();
      if (!fehler.length && (document.hidden || szene !== window.__szene || s.gl !== gl ||
          s.camera !== camera || gl.render !== messen)) fehler.push('Sichtbarkeit oder Szenenidentität verloren');
      if (s.frameloop !== schleife) {
        schleife = s.frameloop;
        if (schleife !== 'never' && schleife !== 'always') fehler.push('Unerwartete Zeichenschleife');
        merke(schleife);
      }
    }
    function bild(t) {
      bilder.push([t, performance.now()]);
      pruefe();
      id = requestAnimationFrame(bild);
    }
    function messen(s, k) {
      // Vor dem Aufruf eintragen, damit auch verschachtelte Aufrufe nach Beginn sortiert sind.
      const eintrag = [performance.now(), null, s === szene && k === camera ? 'haupt' : 'zusatz'];
      aufrufe.push(eintrag);
      try { return render.apply(this, arguments); }
      finally { eintrag[1] = performance.now(); }
    }
    const beobachter = new MutationObserver(dialog);
    beobachter.observe(document.body, { childList: true, subtree: true, attributeFilter: ['disabled'] });
    const abmelden = wurzel.subscribe(pruefe);
    document.addEventListener('visibilitychange', pruefe);
    gl.render = messen;
    aktiv = true;
    id = requestAnimationFrame(bild);
    window.__wehrdialogEnde = () => {
      pruefe();
      aktiv = false;
      cancelAnimationFrame(id);
      abmelden();
      beobachter.disconnect();
      window.removeEventListener('keydown', taste, true);
      document.removeEventListener('visibilitychange', pruefe);
      if (gl.render === messen) gl.render = render;
      delete window.__wehrdialogStart;
      delete window.__wehrdialogEnde;
      return { titel, marken, bilder, aufrufe, fehler };
    };
  };
}

export function wehrdialogbericht({ titel, marken, bilder, aufrufe, fehler }) {
  if (fehler.length) throw Error(fehler.join(', '));
  if (bilder.length < 2 || bilder.some(([t, u], i) => !Number.isFinite(t) || !Number.isFinite(u) ||
      (i && (t <= bilder[i-1][0] || u < bilder[i-1][1])))) throw Error('Ungültige rAF-Reihe');
  if (aufrufe.some(([a, b, art], i) => !Number.isFinite(a) || !Number.isFinite(b) || b < a ||
      (i && a < aufrufe[i-1][0]) || !['haupt','zusatz'].includes(art))) throw Error('Ungültiger Renderaufruf');
  function marke(name) {
    const liste = marken.filter(([art]) => art === name);
    if (liste.length !== 1 || !Number.isFinite(liste[0][1])) throw Error('Ungültige Marke ' + name);
    return liste[0][1];
  }
  const f = marke('KeyF'), esc = marke('Escape'), offen = marke('offen'), bereit = marke('bereit');
  const stop = marke('never'), zu = marke('zu'), weiter = marke('always');
  const lesen = Math.max(bereit, stop), zurueck = Math.max(zu, weiter);
  if (!(bilder[0][1] < f && f <= Math.min(offen, stop) && offen <= bereit && lesen < esc &&
        esc <= Math.min(zu, weiter) && zurueck < bilder.at(-1)[0])) throw Error('Reihenfolge der Wehrmarken');
  const haupt = aufrufe.filter(([, , art]) => art === 'haupt');
  // Ab always kann das erste Zeichnen vor der DOM-Marke liegen. Die Nachreihe beginnt erst nach beiden.
  const erstes = haupt.find(([t]) => t >= weiter);
  if (!erstes) throw Error('Kein Hauptaufruf nach Wiederaufnahme');
  const abschnitt = t => t < f ? 'vorher' : t < lesen ? 'oeffnen' :
    t < esc ? 'lesen' : t < zurueck ? 'schliessen' : 'nachher';
  // Nur vollständig in einer aktiven Phase enthaltene Intervalle werten.
  const vor = bilder.filter(([, u]) => u < f), nach = bilder.filter(([t]) => t >= zurueck);
  const pause = bilder.filter(([t, u]) => t >= lesen && u < esc);
  const davor = haupt.filter(([a]) => a < f);
  const danach = haupt.filter(([a]) => a >= zurueck);
  if (Math.min(vor.length, nach.length, pause.length, danach.length, davor.length) < 11)
    throw Error('Vor-, Lese- oder Nachlauf zu kurz');
  // Fremde Zeitbasis und fehlende Zeitstempel nicht als Sofortreaktion werten.
  function eingang(name) {
    const [, t, ursprung] = marken.find(([art]) => art === name);
    return Number.isFinite(ursprung) && ursprung > 0 && ursprung <= t ? t-ursprung : null;
  }
  const ersteAbstaende = liste => liste.slice(1, 11).map(([t], i) => t-liste[i][0]);
  const spitzen = [];
  for (let i = 1; i < bilder.length; i++) {
    const [t, u] = bilder[i-1], [t1, u1] = bilder[i];
    const rafMs = t1-t, beobachterMs = u1-u;
    if (rafMs > 25 || beobachterMs > 25) spitzen.push({
      i, von: abschnitt(t), bis: abschnitt(u1), abTasteFMs: t-f, abEscapeMs: t-esc,
      rafMs, beobachterMs, verspaetungMs: u1-t1,
    });
  }
  const rufspitzen = aufrufe.flatMap(([a, b, art], i) => b-a > 25 ?
    [{ i, art, phase: abschnitt(a), abEscapeMs: a-esc, ms: b-a }] : []);
  // Auch bei laufendem UI kann der Hauptaufruf fehlen. Nie über die Pause hinweg subtrahieren.
  const hauptluecken = [davor, danach].flatMap(reihe => reihe.slice(1).flatMap(([t], i) => {
    const ab = reihe[i][0], ms = t-ab;
    return ms > 25 ? [{ phase: abschnitt(ab), abEscapeMs: ab-esc, ms }] : [];
  }));
  function inPause(von, bis) {
    const rufe = aufrufe.filter(([a]) => a >= von && a < bis);
    return { dauerMs: bis-von, aufrufe: rufe.length, haupt: rufe.filter(([, , art]) => art === 'haupt').length };
  }
  return {
    titel, hinweis: 'Browserzeit in ms. Ereignisstempel bis Capture, danach ab Capture. Lesen ist Teil der Pause. ' +
      'DOM über MutationObserver. Keine physische Ausgabe. Aufrufe können sich überlappen.',
    vorher: laufzeiten(vor), hauptVorher: davor.length,
    oeffnen: { ereignisBisCaptureMs: eingang('KeyF'), domMs: offen-f, aktionenBereitMs: bereit-f, pauseMs: stop-f },
    pause: inPause(stop, weiter),
    lesen: { ...inPause(lesen, esc), beobachtungen: pause.length },
    schliessen: { ereignisBisCaptureMs: eingang('Escape'), domMs: zu-esc, aktivMs: weiter-esc,
      ersterHauptbeginnMs: erstes[0]-esc, erstesHauptendeMs: erstes[1]-esc, ersterRafMs: nach[0][0]-esc },
    nachher: laufzeiten(nach), hauptNachher: danach.length,
    ersteRafAbstaendeMs: ersteAbstaende(nach), ersteHauptabstaendeMs: ersteAbstaende(danach),
    spitzen, rufspitzen, hauptluecken,
  };
}

function warteBilder(n) {
  return new Promise((ok, fehler) => {
    let id;
    const frist = setTimeout(() => {
      cancelAnimationFrame(id);
      fehler(Error('Zeitüberschreitung der Wehrprobe'));
    }, 6000);
    function schritt() {
      if (--n > 0) id = requestAnimationFrame(schritt);
      else { clearTimeout(frist); ok(); }
    }
    id = requestAnimationFrame(schritt);
  });
}

export async function bereiteWehrdialog(seite, titel, ordner = '.cache/mess') {
  await seite.addInitScript(beobachteWehrdialog, titel);
  return async (oeffnen, abbrechen) => {
    await seite.waitForFunction(() => !!window.__szene);
    await seite.evaluate(() => window.__wehrdialogStart());
    let roh, ort, vollstaendig = false;
    try {
      await seite.evaluate(warteBilder, 60);
      await oeffnen();
      await seite.evaluate(warteBilder, 90);
      await abbrechen();
      await seite.evaluate(warteBilder, 60);
      vollstaendig = true;
    } finally {
      roh = await seite.evaluate(() => window.__wehrdialogEnde());
      if (!vollstaendig) roh.fehler.push('UI-Folge abgebrochen');
      mkdirSync(ordner, { recursive: true });
      ort = mkdtempSync(ordner + '/wehrdialog-' + Date.now() + '-');
      writeFileSync(ort + '/roh.json', JSON.stringify(roh), { flag: 'wx' });
      console.log('Wehrdialog', ort);
    }
    const bericht = wehrdialogbericht(roh);
    writeFileSync(ort + '/bericht.json', JSON.stringify(bericht, null, 2), { flag: 'wx' });
    return bericht;
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  console.log(JSON.stringify(wehrdialogbericht(JSON.parse(readFileSync(process.argv[2], 'utf8'))), null, 2));
