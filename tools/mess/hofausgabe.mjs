/** GPU-Zeit eines Spielbilds und Ausgabe durch Chromiums Compositor auf der Hofroute.
 * node tools/mess/hofausgabe.mjs <neuer-name> [port]
 * node tools/mess/hofausgabe.mjs <neuer-name> <port> stauwehr [cpu|upload|paesse|gang] [URL-Parameter]
 * GANG=1 mit Profil cpu oder paesse zeichnet den spielbaren Gang statt der Sprintwende auf.
 * MINUTENTAKT=1 mit stauwehr gang startet W nach 55 s für den echten 60-s-Speicherauftrag.
 * SCANPRUEFUNG=1 prüft auch bei --auswerten, ob der Wehrgang Material oder Modelle nachlädt.
 * node tools/mess/hofausgabe.mjs <vorhandener-name> --auswerten
 * node tools/mess/hofausgabe.mjs <vorhandener-name> --spur  (nur lesen, JSON zur Standardausgabe)
 * Tracing und GPU-Timer kosten Bildzeit. Die FPS-Abnahme läuft separat mit hoftest.
 * GPU-Abfragen umfassen den ersten Szenenpass bis zum Ende des Render-Callbacks.
 * GPU-Arbeit und Compositor können sich überlappen.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync, createWriteStream } from 'node:fs';
import { once } from 'node:events';
import { wehrspur } from './wehrspur.mjs';
import { playwright } from './pw.mjs';
import { messroute, bereiteHofwestroute, laufeHofwestroute } from './hofwestroute.mjs';

const [name, port = '4173', ort = 'hofwest', profil, schalter = ''] = process.argv.slice(2);
if (!/^[a-z0-9_-]+$/i.test(name ?? '') || (!['--auswerten', '--spur'].includes(port) && (!/^\d+$/.test(port) || +port < 1 || +port > 65535))) throw Error('Neuer Ausgabename und Preview-Port erforderlich.');
const ausgabe = '.cache/mess/' + name;
if (port === '--spur') {
  const { hofspur } = await import('./hofspur.mjs');
  const lies = datei => JSON.parse(readFileSync(ausgabe + '/' + datei, 'utf8'));
  const diagnose = existsSync(ausgabe + '/zeit.json');
  const daten = lies(diagnose ? 'zeit.json' : 'bericht.json');
  const trace = diagnose && existsSync(ausgabe + '/chromium.json') ? lies('chromium.json').traceEvents : null;
  const bericht = { lauf:name, quelle:diagnose ? 'zeit.json' : 'bericht.json', ...hofspur(daten, trace) };
  await new Promise(ok => process.stdout.write(JSON.stringify(bericht, null, 2) + '\n', ok));
  process.exit(0);
}
if (port === '--auswerten') { auswerten(); process.exit(0); }
if (!['stauwehr', 'hofwest'].includes(ort) || (profil && (!['cpu', 'upload', 'paesse', 'gang'].includes(profil) || ort !== 'stauwehr'))) throw Error('Unbekannte Orts- oder Profilwahl.');
mkdirSync('.cache/mess', { recursive: true });
mkdirSync(ausgabe);
const wehr = ort === 'stauwehr';
const gang = profil === 'gang' || (['cpu','paesse'].includes(profil) && process.env.GANG === '1');
const minutentakt = process.env.MINUTENTAKT === '1';
if (minutentakt && !gang) throw Error('Minutentakt benötigt den Wehrgang.');
const weg = wehr ? { start: '1045,885,304' } : messroute('hofwest');
const { chromium } = await playwright();
const vollChromium = process.env.MESS_CHROMIUM_VOLL === '1';
const browser = await chromium.launch({ channel: vollChromium ? 'chromium' : undefined, args: ['--use-angle=metal', '--enable-gpu-rasterization', '--ignore-gpu-blocklist'] });
try {
  const seite = await browser.newPage({ viewport: gang ? {width:1280,height:720} : { width: wehr ? 1440 : 960, height: wehr ? 900 : 540 }, deviceScaleFactor: 1 });
  if (minutentakt) await seite.addInitScript(() => { window.__wehrZeitprobe = true; });
  const fehler = [];
  seite.on('pageerror', e => fehler.push(String(e)));
  seite.on('console', m => {
    if (m.type() === 'error' || /INVALID_|too many errors/.test(m.text())) fehler.push(m.text());
  });
  await seite.addInitScript(wehr => {
    const original = window.requestAnimationFrame.bind(window);
    const auswahl = ['Hauptbild', 'Schatten', 'Spiegel', 'Nachbearbeitung'];
    let offen = [], zaehler = 0;
    const messung = window.__hofAusgabe = { gpu: [], verworfen: 0, aktiv: false };
    window.requestAnimationFrame = aufruf => original(zeit => {
      let gl, ext, abfrage, ziel, zaehlerstand;
      let misst = false;
      const beginn = performance.now();
      const alt = messung.anfangen;
      const stoppe = () => {
        if (!misst) return;
        gl.endQuery(ext.TIME_ELAPSED_EXT);
        if (zaehlerstand) {
          abfrage.aufrufe = zaehlerstand.calls - abfrage.aufrufe;
          abfrage.dreiecke = zaehlerstand.triangles - abfrage.dreiecke;
        }
        misst = false;
      };
      messung.anfangen = (renderer, pass = 'Gesamt') => {
        // Mehrere Time-Elapsed-Abfragen im selben Bild lieferten unter Metal
        // unplausible Werte. Ein Bild fragt höchstens einen Pass ab.
        if (!messung.aktiv || abfrage) return;
        if (pass !== 'Gesamt') {
          ziel ??= auswahl[zaehler++ % auswahl.length];
          if (pass !== ziel) return;
        }
        if (!gl) {
          gl = renderer.getContext();
          ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
          if (!ext) throw Error('Keine GPU-Timer-Abfragen verfügbar.');
          if (gl.getParameter(ext.GPU_DISJOINT_EXT)) {
            for (const bild of offen) gl.deleteQuery(bild.q);
            messung.verworfen += offen.length;
            offen = [];
          }
          while (offen.length && gl.getQueryParameter(offen[0].q, gl.QUERY_RESULT_AVAILABLE)) {
            const { q, pass, ...bild } = offen.shift();
            bild.gpuMs = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6;
            gl.deleteQuery(q);
            if (pass !== 'Gesamt') bild.passMs = { [pass]: bild.gpuMs };
            messung.gpu.push(bild);
          }
        }
        const q = gl.createQuery();
        gl.beginQuery(ext.TIME_ELAPSED_EXT, q);
        abfrage = { q, pass };
        // D575. Nur innerhalb eines Passes zählen. Vor dem Hauptbild setzt
        // Kontur die Gesamtstatistik zurück, nachdem der Spiegel fertig ist.
        if (pass !== 'Gesamt' && !renderer.info.autoReset) {
          zaehlerstand = renderer.info.render;
          abfrage.aufrufe = zaehlerstand.calls;
          abfrage.dreiecke = zaehlerstand.triangles;
        }
        misst = true;
      };
      messung.stoppe = stoppe;
      messung.spiegelDreiecke = undefined;
      try { aufruf(zeit); } finally {
        stoppe();
        if (abfrage) {
          const ende = performance.now();
          const zusatz = wehr ? window.__wehrbild() : {};
          offen.push({ ...abfrage, zeit, beginn, ende, ...zusatz, spiegelDreiecke: messung.spiegelDreiecke });
        }
        messung.anfangen = alt;
        messung.stoppe = undefined;
      }
    });
  }, wehr);
  if (wehr && profil === 'upload') await seite.addInitScript(() => {
    const prototyp = WebGL2RenderingContext.prototype;
    const original = prototyp.texSubImage2D;
    window.__scanUploads = [];
    prototyp.texSubImage2D = function (...args) {
      const bild = args.length === 7 ? args[6] : null;
      const quelle = bild?.currentSrc || bild?.src;
      if (!quelle || !/\/material\/(ast|farn)-(farbe|normal)\.webp$/.test(quelle)) return original.apply(this, args);
      const ab = performance.now();
      const ergebnis = original.apply(this, args);
      window.__scanUploads.push({ ab, ms: performance.now() - ab, quelle, breite: bild.width, hoehe: bild.height });
      return ergebnis;
    };
  });
  const adresse = new URL('http://127.0.0.1:' + port);
  adresse.search = gang ? '?ziel=stauwehr&zeit=.26&ortlicht=1' : new URLSearchParams({ absetzen: weg.start, zeit: '0.26', kontur: '0', ziel: wehr ? 'stauwehr' : 'milbinger' });
  for (const [name, wert] of new URLSearchParams(schalter)) adresse.searchParams.set(name, wert);
  await seite.goto(adresse.href, { waitUntil: 'domcontentloaded' });
  await seite.waitForFunction(() => window.__szene && document.body.textContent.includes('Ladezeit'), null, { timeout: 150000 });
  const ladezeitSek = await seite.evaluate(() => Number(document.body.textContent.match(/Ladezeit ([\d.]+) s/)[1]));
  await seite.waitForTimeout(gang ? 7500 : 15000);
  if (wehr) await seite.evaluate(() => {
    const szene = window.__szene;
    const figuren = szene.children.filter(o => o.type === 'Object3D' && Math.hypot(o.position.x-1045, o.position.z-885) < 0.8);
    if (figuren.length !== 1) throw Error('Spielfigur fehlt.');
    window.__wehrbild = () => {
      // EZ setzt die Übergangsstämme direkt in die Szene. Blattmesh und Schattenpass
      // verwenden dieselben Instanzen. Bei unterbrochenen Übergängen nach Standort zählen.
      const orte = new Set();
      let ezInstanzen = 0;
      for (const o of szene.children) {
        if (!o.visible || !o.isInstancedMesh) continue;
        if (o.name.startsWith('ezbaum:')) ezInstanzen += o.count;
        if (!o.userData.ezUebergang || !o.name.startsWith('ezblend:')) continue;
        for (let i=0; i<o.count; i++) {
          const m = o.instanceMatrix.array, j = i*16+12;
          orte.add(m[j] + '/' + m[j+1] + '/' + m[j+2]);
        }
      }
      const {x,z} = figuren[0].position;
      return { x,z, ezInstanzen, blendendeBaeume: orte.size };
    };
  });
  else await bereiteHofwestroute(seite, weg);
  if (profil === 'paesse') await seite.evaluate(() => {
    const szene = window.__szene, mess = window.__hofAusgabe;
    let wurzel;
    szene.traverse(o => { if (o.__r3f?.root) wurzel = o.__r3f.root; });
    const zustand = wurzel.getState();
    const renderer = zustand.gl, render = renderer.render, schatten = renderer.shadowMap.render;
    let pass;
    renderer.render = function (s, k) {
      pass = s !== szene ? 'Nachbearbeitung' : k === zustand.camera ? 'Hauptbild' : 'Spiegel';
      if (pass !== 'Hauptbild') mess.anfangen?.(renderer, pass);
      const vorher = renderer.info.render.triangles;
      try { return render.apply(this, arguments); }
      finally {
        if (pass === 'Spiegel') mess.spiegelDreiecke = renderer.info.render.triangles - vorher;
        // Die Postkette kann mehrere Quads umfassen und endet mit dem RAF-Callback.
        if (pass !== 'Nachbearbeitung') mess.stoppe?.();
        pass = undefined;
      }
    };
    renderer.shadowMap.render = function () {
      if (pass !== 'Hauptbild') return schatten.apply(this, arguments);
      if (renderer.shadowMap.enabled && (renderer.shadowMap.autoUpdate || renderer.shadowMap.needsUpdate))
        mess.anfangen?.(renderer, 'Schatten');
      try { return schatten.apply(this, arguments); }
      finally {
        mess.stoppe?.();
        mess.anfangen?.(renderer, 'Hauptbild');
      }
    };
  });
  else await seite.evaluate(() => {
    const szene = window.__szene, vorher = szene.onBeforeRender;
    szene.onBeforeRender = function (renderer, ...args) {
      window.__hofAusgabe.anfangen?.(renderer);
      return vorher.call(this, renderer, ...args);
    };
  });
  if (profil === 'upload') await seite.evaluate(() => {
    const szene = window.__szene;
    let wurzel;
    szene.traverse(o => { if (o.__r3f?.root) wurzel = o.__r3f.root; });
    const renderer = wurzel.getState().gl, gl = renderer.getContext();
    const original = gl.texSubImage2D;
    const langsam = [];
    gl.texSubImage2D = function (...args) {
      const ab = performance.now();
      const ergebnis = original.apply(this, args);
      const ms = performance.now() - ab;
      if (ms > 3 && window.__hofAusgabe.aktiv && args[0] === gl.TEXTURE_2D) {
        const bild = args.length === 7 ? args[6] : null;
        langsam.push({ ab, ms, stufe: args[1], breite: bild ? bild.width : args[4],
          hoehe: bild ? bild.height : args[5], quelle: bild?.currentSrc || bild?.src || null,
          textur: gl.getParameter(gl.TEXTURE_BINDING_2D) });
      }
      return ergebnis;
    };
    window.__ladebericht = () => {
      const namen = new Map();
      function merke(t, name) {
        if (!t?.isTexture) return;
        const kennung = renderer.properties.get(t).__webglTexture;
        if (kennung && !namen.has(kennung)) namen.set(kennung, [name, t.name, t.source?.data?.currentSrc].filter(Boolean).join(' '));
      }
      szene.traverse(o => {
        merke(o.skeleton?.boneTexture, o.name + ' Skelett');
        for (const m of [o.material].flat()) if (m) {
          for (const [k,v] of Object.entries(m)) merke(v, o.name + ' ' + k);
          for (const [k,v] of Object.entries(m.uniforms ?? {})) merke(v.value, o.name + ' ' + k);
        }
      });
      return langsam.map(({textur,...rest}) => ({...rest, name: namen.get(textur) ?? null}));
    };
  });
  if (profil === 'cpu') await seite.evaluate(() => {
    const szene = window.__szene, messung = window.__hofAusgabe;
    let wurzel;
    szene.traverse(o => { if (o.__r3f?.root) wurzel = o.__r3f.root; });
    const zustand = wurzel.getState(), renderer = zustand.gl, gl = renderer.getContext();
    const zeichne = renderer.renderBufferDirect;
    let objekt, material, kamera;
    renderer.renderBufferDirect = function (k, s, geo, m, o, gruppe) {
      objekt = o; material = m; kamera = k;
      try { return zeichne.call(this, k, s, geo, m, o, gruppe); }
      finally { objekt = material = kamera = undefined; }
    };
    messung.programme = [];
    for (const api of ['linkProgram', 'getProgramInfoLog']) {
      const original = gl[api];
      gl[api] = function (programm) {
        if (!messung.aktiv) return original.call(this, programm);
        const ab = performance.now();
        const ergebnis = original.call(this, programm);
        const ms = performance.now() - ab;
        messung.programme.push({ api, ab, ms, name: objekt?.name, eltern: objekt?.parent?.name,
          mesh: objekt?.type, material: material?.type, schluessel: material?.customProgramCacheKey(),
          kamera: kamera === zustand.camera ? 'Hauptbild' : kamera?.type,
          programm: renderer.info.programs.find(p => p.program === programm)?.cacheKey });
        return ergebnis;
      };
    }
  });
  // D578. Gemeinsame Uhr mit den Rendercallbacks, auch bei einer verspäteten
  // IDB-Rückmeldung. Keine Inhalte, Schlüssel oder zusätzlichen Schreibvorgänge.
  if (gang) await seite.evaluate(() => {
    const spur = window.__hofAusgabe.speicher = [];
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args) {
      if (!window.__hofAusgabe.aktiv || this.name !== 'spielstand') return put.apply(this, args);
      const eintrag = { ab: performance.now() };
      const ergebnis = put.apply(this, args);
      eintrag.uebergeben = performance.now();
      spur.push(eintrag);
      for (const art of ['complete','abort']) this.transaction.addEventListener(art, () => {
        eintrag.bis = performance.now();
        eintrag.status = art;
      }, { once: true });
      return ergebnis;
    };
  });
  if (minutentakt) {
    const rest = await seite.evaluate(() =>
      performance.getEntriesByName('brachland-minutenstart').at(-1)?.startTime + 55000 - performance.now());
    if (!(rest > 0)) throw Error('Minutentakt fehlt oder zu spät gestartet.');
    await seite.waitForTimeout(rest);
  }
  const cdp = await browser.newBrowserCDPSession();
  await cdp.send('Tracing.start', { categories: 'benchmark,viz,blink.user_timing,disabled-by-default-devtools.timeline.frame' + (wehr ? ',devtools.timeline,toplevel' : ''), transferMode: 'ReturnAsStream' });
  let heap;
  if (gang && process.env.SPEICHERPROFIL === '1') {
    heap = await seite.context().newCDPSession(seite);
    await heap.send('HeapProfiler.startSampling', { samplingInterval: 8192,
      includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true });
  }
  let profiler;
  if (profil === 'cpu') {
    profiler = await seite.context().newCDPSession(seite);
    await profiler.send('Profiler.enable');
    await profiler.send('Profiler.start');
  }
  const uhr = await seite.evaluate(() => {
    window.__hofAusgabe.aktiv = true;
    return performance.mark('brachland-hofuhr').startTime;
  });
  const route = gang ? await wehrGang(seite) : wehr ? await wehrSprint(seite) : await laufeHofwestroute(seite);
  if (heap) {
    const { profile } = await heap.send('HeapProfiler.stopSampling');
    writeFileSync(ausgabe + '/belegung.heapprofile', JSON.stringify(profile), { flag: 'wx' });
    await heap.detach();
  }
  if (profiler) {
    const { profile } = await profiler.send('Profiler.stop');
    writeFileSync(ausgabe + '/hauptthread.cpuprofile', JSON.stringify(profile));
    await profiler.detach();
  }
  await seite.waitForTimeout(300);
  const messung = await seite.evaluate(() => {
    const { gpu, verworfen, programme } = window.__hofAusgabe;
    window.__hofAusgabe.aktiv = false;
    return { gpu, verworfen, programme, speicher: window.__hofAusgabe.speicher,
      minutenstart: performance.getEntriesByName('brachland-minutenstart').at(-1)?.startTime,
      sicherung: performance.getEntriesByName('brachland-minutensicherung').at(-1)?.startTime,
      ursprung: performance.timeOrigin, uploads: window.__ladebericht?.(), scanUploads: window.__scanUploads };
  });
  if (minutentakt && !(messung.sicherung >= route.start && messung.sicherung < route.ende &&
      messung.sicherung - messung.minutenstart >= 59999)) throw Error('60-s-Auftrag im Gang verfehlt.');
  if (minutentakt) {
    // Die erste Sicherung liegt vor dem Fragment. Ein späterer Fund darf
    // diese Rast nicht nachträglich verändern. Nur Prüfergebnisse ausgeben.
    messung.rueckprobe = await seite.evaluate(async () => {
      const hole = auftrag => new Promise((ok,fehler) => {
        auftrag.onsuccess = () => ok(auftrag.result);
        auftrag.onerror = () => fehler(auftrag.error);
      });
      const db = await hole(indexedDB.open('brachland'));
      try {
        const fach = db.transaction('spielstand').objectStore('spielstand');
        return await Promise.all(['aktuell','rast'].map(async name => {
          const stand = await hole(fach.get('platz-1/'+name));
          return stand?.spiel?.fragmente?.filter(id => id === 'stauwehr').length === (name === 'aktuell' ? 1 : 0);
        }));
      } finally { db.close(); }
    });
    if (!messung.rueckprobe.every(Boolean)) throw Error('Fund oder erste Rast im Minutentest falsch.');
  }
  const fertig = new Promise(ok => cdp.once('Tracing.tracingComplete', ok));
  await cdp.send('Tracing.end');
  const { stream } = await fertig;
  writeFileSync(ausgabe + '/zeit.json', JSON.stringify({ uhr, route, messung: { ...messung, ladezeitSek, schalter, vollChromium }, fehler }));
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
  if (route.ort === 'stauwehr') {
    if (fehler.length || messung.gpu.length < 30) throw Error('Wehrprobe unvollständig.');
    wehrBericht(ausgabe, uhr, route, messung);
    return;
  }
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
  const drosselungen = traceEvents.filter(e => e.name === 'Swap throttled' && e.ph === 'I' &&
    e.pid === ausgaben[0].pid && e.tid === ausgaben[0].tid);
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
      const warteschlange = drosselungen.filter(e => {
        const t = e.ts / 1000 - versatz;
        return t > zeit - ms && t <= zeit;
      }).map(e => ({ seitIntervallbeginnMs: rund(e.ts / 1000 - versatz - (zeit - ms)),
        offen: e.args?.pending_swaps ?? null, grenze: e.args?.max_pending_swaps ?? null }));
      return { warteschlange, seitStartMs: rund(zeit - start), intervallMs: rund(ms), x: rund(x), z: rund(z),
        swap: ueberlappend.find(e => e.name.endsWith('::SwapBuffers')),
        overlays: ueberlappend.find(e => e.name.endsWith('ScheduleOverlays()')) };
    });
    return { gpu: statistik(gpuBilder.map(b => b.gpuMs)), callbackWandzeit: statistik(gpuBilder.map(b => b.ende - b.beginn)),
      raf: statistik(raf.filter(b => filter(b.zeit)).map(b => b.ms)), ausgabe: statistik(dargestellt.map(b => b.ms)), spitzen };
  };
  const bericht = { wegpunkte: route.wegpunkte.length, verworfeneGpuAbfragen: messung.verworfen,
    route: gruppieren(() => true), hofanfang: gruppieren(imUmkreis(1443, 400)), richtungswechsel: gruppieren(imUmkreis(1391, 412)),
    weststrassenende: gruppieren(imUmkreis(1383, 467)) };
  writeFileSync(ausgabe + '/bericht.json', JSON.stringify(bericht, null, 2) + '\n');
  console.log(JSON.stringify(bericht));
}

// D572. Identische Eingabe wie in ortsleistung, mit eigener Ausgabespur.
async function wehrGang(seite) {
  // Keine Layout-Abfrage während des Gehens erzwingen. Das Einblenden der
  // Regentenanzeige grenzt den Hänger auch bei abweichender Laufzeit ein.
  await seite.evaluate(() => {
    const stelle = () => [...document.querySelectorAll('button')].find(k =>
      k.textContent === 'Stellen' && !k.closest('[inert]'));
    if (stelle()) throw Error('Regent schon am Start erreichbar.');
    const beobachter = new MutationObserver(() => {
      if (!stelle()) return;
      performance.mark('brachland-regent');
      beobachter.disconnect();
    });
    beobachter.observe(document.body, {subtree:true, childList:true, attributeFilter:['inert']});
  });
  await seite.keyboard.down('w');
  const start = await seite.evaluate(() => performance.now());
  await seite.waitForTimeout(10000);
  const ende = await seite.evaluate(() => performance.now());
  await seite.keyboard.up('w');
  const regent = await seite.evaluate(() => performance.getEntriesByName('brachland-regent')[0]?.startTime);
  if (!(regent >= start && regent <= ende)) throw Error('Regentenanzeige im Wehrgang verfehlt.');
  return { ort: 'stauwehr', gang: true, start, ende, regent };
}

async function wehrSprint(seite) {
  await seite.keyboard.down('Shift');
  await seite.keyboard.down('w');
  const start = await seite.evaluate(() => performance.now());
  await seite.waitForTimeout(6000);
  const wende = await seite.evaluate(() => {
    const maus = (ziel, typ, x) => ziel.dispatchEvent(new PointerEvent(typ, {
      pointerId: 325, pointerType: 'mouse', clientX: x, clientY: 280,
    }));
    const zeit = performance.now();
    maus(document.querySelector('canvas'), 'pointerdown', 1150);
    maus(window, 'pointermove', 1150 - Math.round(Math.PI * 320));
    maus(window, 'pointerup', 1150 - Math.round(Math.PI * 320));
    return zeit;
  });
  await seite.waitForTimeout(6000);
  const ende = await seite.evaluate(() => performance.now());
  await seite.keyboard.up('w');
  await seite.keyboard.up('Shift');
  return { ort: 'stauwehr', start, wende, ende };
}

function wehrBericht(ordner, uhr, route, messung) {
  const {traceEvents} = JSON.parse(readFileSync(ordner+'/chromium.json','utf8'));
  const marken = traceEvents.filter(e => e.name === 'brachland-hofuhr');
  if (marken.length !== 1) throw Error('Uhrabgleich nicht eindeutig.');
  const marke = marken[0];
  const versatz = marke.ts / 1000 - uhr;
  const start = e => e.ts/1000-versatz;
  const arbeiten = traceEvents.filter(e => e.pid === marke.pid && e.tid === marke.tid && e.ph === 'X' && e.name.endsWith('RunTask'));
  const displayspur = traceEvents.filter(e => e.name === 'Display::FrameDisplayed' && e.ph === 'I');
  if (new Set(displayspur.map(e => e.pid + '/' + e.tid)).size !== 1) throw Error('Display-Spur nicht eindeutig.');
  const ausgaben = displayspur.map(start).sort((a,b) => a-b);
  if (!arbeiten.length || !ausgaben.length) throw Error('Hauptthread oder Ausgabespur fehlt.');
  const bilder = messung.gpu.filter(b => b.zeit >= route.start && b.zeit <= route.ende);
  const intervalle = ausgaben.slice(1).map((bis,i) => {
    const ab = ausgaben[i];
    if (ab < route.start || bis > route.ende) return null;
    const zeitgleich = bilder.filter(b => b.beginn < bis && b.ende >= ab);
    const hauptMs = arbeiten.reduce((sum,e) => sum+Math.max(0,Math.min(bis,start(e)+e.dur/1000)-Math.max(ab,start(e))),0);
    return { ab, bis, ms: bis-ab, hauptMs, gpuMs: zeitgleich.map(b=>b.gpuMs), blenden: zeitgleich.map(b=>b.blendendeBaeume) };
  }).filter(Boolean);
  if (bilder.length < 30 || intervalle.length < 30) throw Error('Zu wenige Spielbilder.');
  if (route.gang && messung.speicher) {
    const spur = wehrspur(route, messung, bilder, intervalle, traceEvents, marke, start);
    writeFileSync(ordner+'/wehrspur.json', JSON.stringify(spur, null, 2));
  }
  const anfang = bilder[0], ende = bilder.at(-1);
  const wende = route.gang ? ende : bilder.reduce((nah, b) => Math.abs(b.zeit - route.wende) < Math.abs(nah.zeit - route.wende) ? b : nah);
  const hin = Math.hypot(wende.x - anfang.x, wende.z - anfang.z);
  const zurueck = Math.hypot(ende.x - anfang.x, ende.z - anfang.z);
  if (route.gang && hin < 20) throw Error('Startstrecke am Wehr unvollständig.');
  if (!route.gang && (hin < 4 || zurueck >= hin / 2)) throw Error('Richtungswechsel auf der Sprintstrecke unvollständig.');
  // Ausgabe und Spielbild sind asynchron. Die Liste enthält zeitgleich laufende
  // Rendercallbacks, ohne eine Identität mit dem angezeigten Bild zu behaupten.
  if (bilder.some(b => b.passMs) && !['Spiegel','Schatten','Hauptbild'].every(pass => bilder.some(b => b.passMs?.[pass])))
    throw Error('Passmessung enthält keine vollständige Wasseransicht.');
  const spitze = intervalle.reduce((a,b) => a.ms > b.ms ? a : b);
  const uebersicht = {
    spielbilder: bilder.length,
    maxEzInstanzen: Math.max(...bilder.map(b => b.ezInstanzen)),
    maxBlendendeBaeume: Math.max(...bilder.map(b => b.blendendeBaeume)),
    laengsteAusgabelueckeMs: spitze.ms,
    hauptthreadMsInDieserLuecke: spitze.hauptMs,
    ...(route.gang ? {lueckenendeNachStartMs: spitze.bis - route.start} :
      {lueckenendeNachWendeMs: spitze.bis - route.wende}),
  };
  if (bilder.some(b => b.passMs)) {
    // Zeitlich versetzte Stichproben auf Metal. Keine Addition zu einer
    // vermeintlichen GPU-Zeit eines einzelnen Spielbildes.
    uebersicht.paesse = {};
    for (const name of ['Hauptbild','Schatten','Spiegel','Nachbearbeitung']) {
      const probe = bilder.filter(b => Number.isFinite(b.passMs?.[name]));
      if (!probe.length) continue;
      const quantil = (feld,p) => {
        const werte = probe.map(b=>b[feld]).filter(Number.isFinite).sort((a,b)=>a-b);
        return werte[Math.floor(werte.length*p)];
      };
      uebersicht.paesse[name] = { bilder: probe.length, medianMs: quantil('gpuMs',.5),
        p95Ms: quantil('gpuMs',.95), medianAufrufe: quantil('aufrufe',.5), medianDreiecke: quantil('dreiecke',.5) };
    }
  }
  if (route.gang) {
    // Nur die Anfrage zählt. Antwort und Dekodierung können in spätere Bilder fallen.
    uebersicht.nachgeladen = traceEvents.filter(e => e.pid === marke.pid &&
      e.name === 'ResourceSendRequest' && start(e) >= route.start && start(e) < route.ende &&
      /^https?:/.test(e.args?.data?.url))
      .map(e => ({ nachMs: start(e) - route.start, pfad: new URL(e.args.data.url).pathname }))
      .filter(e => /^\/(material|props)\//.test(e.pfad));
    const layout = traceEvents.filter(e => e.pid === marke.pid && e.tid === marke.tid &&
      e.name === 'Layout' && e.ph === 'X' && start(e) >= route.start && start(e) < route.ende);
    if (!layout.length) throw Error('Layoutspur fehlt.');
    uebersicht.layoutMaxMs = Math.max(...layout.map(e => e.dur / 1000));
    if (route.regent) {
      uebersicht.regentNachMs = route.regent - route.start;
      uebersicht.regentLayoutMs = layout.filter(e => start(e) >= route.regent && start(e) < route.regent + 100)
        .reduce((sum,e) => sum + e.dur / 1000, 0);
    }
  }
  const bericht = { route, hinMeter: hin, abstandVomStartAmEnde: zurueck, uebersicht,
    bilder, intervalle, ladezeitSek: messung.ladezeitSek, vollChromium: messung.vollChromium, schalter: messung.schalter, uploads: messung.uploads, scanUploads: messung.scanUploads, programme: messung.programme, verworfen: messung.verworfen };
  writeFileSync(ordner+'/bericht.json', JSON.stringify(bericht));
  if (route.gang && process.env.SCANPRUEFUNG === '1' && uebersicht.nachgeladen.length)
    throw Error('Nachgeladene Scans im Wehrgang: ' + JSON.stringify(uebersicht.nachgeladen));
}
