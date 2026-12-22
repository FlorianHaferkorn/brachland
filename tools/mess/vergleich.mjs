/** Gleicher spielbarer Lauf fuer A/B-Proben; neue Ausgabe, keine Bilder waehrend der Zeitmessung.
 * MESS_HOFSPUR=1 erfasst zusätzlich Render-Callbacks, GPU und Ausgabe nur auf hofwest.
 * MESS_TORFAUSGABE=1 erfasst sie auf torfanlauf. MESS_TORFUHR=fest|lauf|versetzt.
 * node tools/mess/vergleich.mjs <name> [zusaetzliche-urlparameter] [x,z,grad|hofwest|torfanlauf|ort:<id>] [port] [format] [dpr] */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { playwright, messSpeicher } from './pw.mjs';
import { bildzeiten } from './bildzeiten.mjs';
import { messroute, bereiteHofwestroute, hofwestZeiten, laufeHofwestroute } from './hofwestroute.mjs';

const [name, extra = '', strecke = '0,0,310', port = '4173', format = '960x540', dpr = '1'] = process.argv.slice(2);
const [width, height] = format.split('x').map(Number);
if (!/^\d+x\d+$/.test(format) || !width || !height || !(Number(dpr) > 0 && Number.isFinite(Number(dpr)))) throw new Error('Ungültige Messauflösung oder Pixeldichte.');
const torf = strecke === 'torfanlauf' ? await import('./torfanlauf.mjs') : null;
const weg = torf?.weg ?? messroute(strecke);
const ort = weg?.start ?? strecke;
const parameter = torf ? torf.parameter(extra) : new URLSearchParams(extra.replace(/^[?&]/, ''));
parameter.set('absetzen', ort);
if (!parameter.has('zeit')) parameter.set('zeit', '0.26');
if (!torf && !parameter.has('kontur')) parameter.set('kontur', '0');
const zeit = parameter.get('zeit');
const diagnose = ((strecke === 'hofwest' && process.env.MESS_HOFSPUR === '1') ||
  (torf && process.env.MESS_TORFAUSGABE === '1'))
  ? await import('./hofaufnahme.mjs') : null;
const heapProbe = process.env.MESS_HEAP === '1';
if (heapProbe && !weg) throw new Error('Die Heap-Stichprobe braucht eine benannte Messroute.');
if (!name || !/^[a-z0-9_-]+$/i.test(name)) throw new Error('Neuen einfachen Namen angeben.');
if (!/^\d+$/.test(port) || Number(port) < 1 || Number(port) > 65535) throw new Error('Gültigen lokalen Preview-Port angeben.');
if (!/^-?\d+(?:\.\d+)?,-?\d+(?:\.\d+)?,-?\d+(?:\.\d+)?$/.test(ort)) throw new Error('Ort als x,z,grad angeben.');
const ziel = `.cache/mess/${name}`;
if (existsSync(ziel)) throw new Error(`Ausgabe existiert bereits: ${ziel}`);
mkdirSync(ziel, { recursive: true });
const { chromium } = await playwright();
const browser = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu-rasterization', '--ignore-gpu-blocklist'] });
const seite = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: Number(dpr), storageState: await messSpeicher(port, weg?.gelesen) });
const fehler = [];
seite.on('pageerror', e => fehler.push(String(e)));
seite.on('console', m => { if (m.type() === 'error') fehler.push(m.text()); });
try {
  if (diagnose) await seite.addInitScript(diagnose.hofTimerEinrichten);
  await seite.goto(`http://127.0.0.1:${port}/?${parameter}`, { waitUntil: 'domcontentloaded' });
  await seite.waitForSelector('button[aria-label="Menü"]', { timeout: 240000 });
  await seite.waitForFunction(() => document.body.textContent.includes('Ladezeit'), undefined, { timeout: 120000 });
  await seite.waitForTimeout(15000);
  // Das erste rAF-Paar kann vor W beginnen. Den Startabzug bereits mit erfassen.
  const stoppe = diagnose ? await diagnose.starteHofaufnahme(browser, seite) : null;
  await seite.screenshot({ path: `${ziel}/start.png` });
  const leinwand = await seite.locator('canvas').first().evaluate(c => [c.width, c.height]);
  const startHud = await seite.textContent('body');
  if (weg) {
    await bereiteHofwestroute(seite, weg);
    // CDP zählt auch die während des Laufs wieder freigegebenen Objekte.
    const profiler = heapProbe ? await seite.context().newCDPSession(seite) : null;
    if (profiler) {
      await profiler.send('HeapProfiler.enable');
      await profiler.send('HeapProfiler.startSampling', {
        samplingInterval: 32768, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true,
      });
    }
    const uhr = torf && await torf.beginne(seite);
    const route = await laufeHofwestroute(seite);
    if (profiler) {
      const { profile } = await profiler.send('HeapProfiler.stopSampling');
      writeFileSync(`${ziel}/speicher.heapprofile`, JSON.stringify(profile));
      await profiler.detach();
    }
    const abschnitte = Object.fromEntries(Object.entries(hofwestZeiten(route))
      .map(([abschnitt, zeiten]) => [abschnitt, bildzeiten(zeiten)]));
    if (torf) {
      abschnitte.bisKurve = abschnitte.hof;
      abschnitte.nachKurve = abschnitte.weststrasse;
      delete abschnitte.hof;
      delete abschnitte.weststrasse;
    } else if (strecke.startsWith('ort:')) {
      abschnitte.zufahrt = abschnitte.hof;
      abschnitte.fahrbahn = abschnitte.weststrasse;
      delete abschnitte.hof;
      delete abschnitte.weststrasse;
    }
    if (route.fehler) fehler.push(route.fehler);
    const ladezeit = /Ladezeit\s*([\d.,]+)\s*s/.exec(startHud);
    const ladezeitSek = ladezeit ? Number(ladezeit[1].replace(',', '.')) : null;
    const vorlaufMs = await seite.evaluate(() => performance.getEntriesByType('measure')
      .filter(e => e.name.startsWith('ortsvorlauf-')).at(-1)?.duration ?? null);
    const bericht = { ort, extra, zeit, format, dpr: Number(dpr), leinwand, ...(diagnose && !torf ? { hofspur: 'hofspur.json' } : {}), ...(heapProbe ? { heapProfil: 'speicher.heapprofile', stichprobeByte: 32768 } : {}), ladezeitSek, vorlaufMs, ...abschnitte.gesamt, abschnitte, route, fehler };
    if (torf) {
      const aufnahme = stoppe && await stoppe();
      bericht.torf = await torf.befund(seite, route, uhr);
      if (aufnahme) {
        writeFileSync(`${ziel}/ausgabe.json`, JSON.stringify({route,...aufnahme}), {flag:'wx'});
        bericht.torf.ausgabe = torf.ausgabe(route, aufnahme);
      }
    }
    writeFileSync(`${ziel}/bericht.json`, JSON.stringify(bericht, null, 2));
    console.log(JSON.stringify({ ort, extra, abschnitte, wegpunkte: route.wegpunkte, fehler }, null, 2));
    await seite.screenshot({ path: `${ziel}/ende.png` });
    if (stoppe && !torf) diagnose.sichereHofaufnahme(ziel, name, bericht, await stoppe());
    if (fehler.length || abschnitte.gesamt.bilder < 10) process.exitCode = 1;
  } else {
    await seite.evaluate(() => {
      const start = performance.now();
      const lauf = { start, zeitpunkte: [], tastendruck: null, loslassen: null, aktiv: true };
      window.__vergleich = lauf;
      window.addEventListener('keydown', e => {
        if (e.code === 'KeyW' && lauf.tastendruck === null) lauf.tastendruck = performance.now() - start;
      });
      window.addEventListener('keyup', e => {
        if (e.code === 'KeyW') lauf.loslassen = performance.now() - start;
      });
      const tick = jetzt => {
        if (!lauf.aktiv) return;
        lauf.zeitpunkte.push(jetzt - start);
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    await seite.keyboard.down('Shift');
    await seite.keyboard.down('w');
    await seite.waitForTimeout(12000);
    await seite.keyboard.up('w');
    await seite.keyboard.up('Shift');
    const lauf = await seite.evaluate(() => {
      const l = window.__vergleich; l.aktiv = false;
      return { zeitpunkte: l.zeitpunkte, tastendruck: l.tastendruck, loslassen: l.loslassen };
    });
    // Der erste RAF-Zeitstempel kann vor der Anmeldung liegen. Nur vollständige Bildintervalle messen.
    const zeiten = lauf.zeitpunkte.slice(1).map((zeit, i) => zeit - lauf.zeitpunkte[i]);
    const endeHud = await seite.textContent('body');
    const reflexion = await seite.evaluate(() => window.__szene?.userData.wasserReflexMessung ?? null);
    await seite.screenshot({ path: `${ziel}/ende.png` });
    const bericht = { ort, extra, zeit, format, dpr: Number(dpr), leinwand, dauerZielSek: 12, ...bildzeiten(zeiten), lauf, startHud, endeHud, reflexion, fehler };
    writeFileSync(`${ziel}/bericht.json`, JSON.stringify(bericht, null, 2));
    console.log(JSON.stringify(bericht, null, 2));
    if (fehler.length || zeiten.length < 10) process.exitCode = 1;
  }
} finally {
  await browser.close();
}
