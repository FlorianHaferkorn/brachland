/**
 * D1729. Vom Klick auf den Ort bis Raum und Person sichtbar sind, mit und ohne `?stubenstart=1`.
 *
 *   npx vite build --outDir .cache/dist-stube --emptyOutDir
 *   node --import tsx tools/mess/stubenstart.ts [--fall reihe] [--wer dorf-wirt,dorf-schmied] [--schalter 0,1] [--laeufe 1] [--dist .cache/dist-stube]
 *
 * reihe     Je Ort zweimal öffnen und die Ausgabe des Browsers mitschreiben: Wann ändert sich das Bild, was ist schwarz, wann steht das
 *           fertige Bild, wie viele Programme entstehen (davor und danach), welche Dateien laden, wie lange steht der Rechenfaden.
 *           `anmarsch` nennt die langen Rechenschritte vor der Tür. `--profil 1` legt je Abschnitt ein Rechenprofil dazu.
 * draussen  Bildabstände und Speicher vor dem Ort und mit sichtbarem Ortsknopf, ohne zu öffnen. `--profil 1` legt ein Rechenprofil dazu.
 * drinnen   Gleich nach dem Start hinein: Bildabstände im Raum und nach dem Verlassen, solange die Welt noch baut.
 * zehn      Zehnmal öffnen und schließen, Speicher danach.
 * abbruch   Schnell schließen, Figur fehlt (404), Figur kommt nie.
 *
 * Ein Name mit Strich braucht das Gleichheitszeichen: `--name=-allein`.
 *
 * Jeder Lauf startet einen eigenen Browser, die Läufe folgen aufeinander: Nebeneinander verfälschen sie sich. Der Spielstand ist leer
 * bis auf die Figur, es braucht keine Vorarbeit. Unter Windows das installierte Chrome über Direct3D 11, auf dem Mac Metal.
 * Ablage `.cache/bilder/D1729/`: Einzelbilder, `<lauf>.json`. Kein Teil von `make check`.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { LEERER_STAND, type Spielstand } from '../../src/spiel/spielstand.js';
import { schluessel, verpacke } from '../../src/spiel/speicherformat.js';
import { masseAus } from '../../src/spiel/reviere.js';
// @ts-expect-error Die Fahrer sind reines JavaScript.
import { bereitstellen } from './spielabnahme.mjs';
// @ts-expect-error ebenso
import { playwright } from './pw.mjs';
import { ladeGehwelt } from './wegsuche.js';

const { values: wahl } = parseArgs({ options: {
  fall: { type: 'string', default: 'reihe' }, wer: { type: 'string', default: 'dorf-wirt,dorf-schmied' }, schalter: { type: 'string', default: '0,1' },
  laeufe: { type: 'string', default: '1' }, dist: { type: 'string', default: '.cache/dist-stube' }, zusatz: { type: 'string', default: '' },
  ablage: { type: 'string', default: '.cache/bilder/D1729' }, name: { type: 'string', default: '' }, ruhe: { type: 'string', default: '5' }, profil: { type: 'string', default: '' } } });
type Seite = any;
const lies = (p: string) => JSON.parse(readFileSync(p, 'utf8')), beginn = Date.now();
const melde = (...t: unknown[]) => console.log(`${String(Math.round((Date.now() - beginn) / 1000)).padStart(4)} s `, t.map(x => typeof x === 'string' ? x : JSON.stringify(x)).join(' '));
/** Alle Orte eines Laufs liegen in der Region des ersten. */
const region = lies(`content/orte/${wahl.wer!.split(',')[0]}.json`).region as string;
const [sued, west, nord, ost] = lies(`content/regions/${region}.json`).bbox as [number, number, number, number], { breite, tiefe } = masseAus([sued, west, nord, ost]);
const ortVon = (id: string): [number, number] => { const [la, lo] = lies(`content/orte/${id}.json`).ort; return [((lo - west) / (ost - west) - .5) * breite, ((nord - la) / (nord - sued) - .5) * tiefe]; };
const welt = await ladeGehwelt(region), { chromium } = await playwright(), server = await bereitstellen(wahl.dist, false);
const windows = process.platform === 'win32', schlaf = (ms: number) => new Promise(r => setTimeout(r, ms));
mkdirSync(wahl.ablage!, { recursive: true });
/** Eigener kleiner Browser zum Auswerten: Eine zweite Seite neben dem Spiel blieb hängen. */
const auswerter = await (await chromium.launch(windows ? { channel: 'chrome' } : {})).newPage();
await auswerter.addInitScript('globalThis.__name = f => f'); await auswerter.goto('about:blank');

async function oeffne(schalter: string, start: [number, number], vorher?: (s: Seite) => Promise<void>) {
  const browser = await chromium.launch({ ...(windows ? { channel: 'chrome' } : {}), args: ['--enable-gpu-rasterization', '--ignore-gpu-blocklist', '--js-flags=--expose-gc',
    ...(process.platform === 'darwin' ? ['--use-angle=metal'] : windows ? ['--use-angle=d3d11', '--force_high_performance_gpu'] : [])] });
  const stand: Spielstand = { ...LEERER_STAND, held: lies('tests/staende/v2-oental-mit-wild.json').spiel.held, region, position: start };
  const kontext = await browser.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block', storageState: { cookies: [], origins: [{ origin: server.ursprung, localStorage: [],
    indexedDB: [{ name: 'brachland', version: 1, stores: [{ name: 'spielstand', autoIncrement: false, indexes: [], records: ['aktuell', 'rast'].map(f => ({ key: schluessel(1, f as 'aktuell'), value: verpacke(stand) })) }] }] }] } });
  kontext.setDefaultTimeout(120_000);
  // Zählt je Leinwand die gebundenen Programme und lange Rechenschritte mit, ohne das Spiel zu ändern.
  await kontext.addInitScript(`globalThis.__name = f => f; Error.stackTraceLimit = 40; globalThis.__programme = []; globalThis.__lang = [];
    { const alt = WebGL2RenderingContext.prototype.linkProgram; WebGL2RenderingContext.prototype.linkProgram = function (p) { __programme.push([performance.now(), this.canvas === document.querySelector('canvas') ? 0 : 1, new Error().stack.split('\\n').slice(2, 40).map(z => z.trim().split(' ')[1]).join(' < ')]); return alt.call(this, p); };
      globalThis.__stufen = []; let stufe; const merke = () => { const s = document.querySelector('[data-stubenstufe]')?.dataset.stubenstufe ?? null; if (s !== stufe) __stufen.push([Math.round(performance.now()), stufe = s]); };
      addEventListener('DOMContentLoaded', () => new MutationObserver(merke).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-stubenstufe'] }));
      performance.setResourceTimingBufferSize(9000); new PerformanceObserver(l => { for (const e of l.getEntries()) __lang.push([e.startTime, e.duration]); }).observe({ type: 'longtask' }); }`);
  const seite = await kontext.newPage(), fehler: string[] = [];
  seite.on('pageerror', (e: Error) => { fehler.push(e.message); melde('SEITENFEHLER', e.message); });
  await vorher?.(seite);
  await seite.goto(`${server.ursprung}/?region=${region}&detail=0&propweite=0.3&stubenstart=${schalter}${wahl.zusatz}`, { waitUntil: 'domcontentloaded' });
  await seite.waitForSelector('[aria-label="Zustand der Spielfigur"] [role=meter]', { state: 'attached' });
  const figur = await seite.waitForFunction(() => { const k = (window as any).__szene?.children.filter((o: any) => o.type === 'Object3D' && o.visible && Number.isFinite(o.children[0]?.rotation.y)); return k?.length === 1 ? k[0] : false; });
  const cdp = await kontext.newCDPSession(seite), amBrowser = await browser.newBrowserCDPSession();
  /** Neben einen Punkt stellen, wo Platz ist. */
  const stelle = async (ziel: [number, number], abstand: number) => {
    let p = ziel;
    suche: for (const r of [abstand, abstand + 1, abstand + 2]) for (let i = 0; i < 16; i++) {
      const q: [number, number] = [ziel[0] + Math.cos(i * Math.PI / 8) * r, ziel[1] + Math.sin(i * Math.PI / 8) * r];
      if (welt.schub(q) < 1e-3 && Math.abs(welt.hoehe(q) - welt.hoehe(ziel)) < 1.5) { p = q; break suche; }
    }
    await figur.evaluate((o: any, [x, y, z]: number[]) => { o.position.set(x, y, z); }, [p[0], welt.hoehe(p) + .3, p[1]]);
  };
  const knopf = (id: string) => seite.evaluate((i: string) => !!document.querySelector(`button[data-ort="${i}"]`), id);
  const bisKnopf = async (id: string) => { for (let n = 0; n < 80; n++) { if (await knopf(id)) return true; await schlaf(250); } melde('KEIN KNOPF', id); await seite.screenshot({ path: `${wahl.ablage}/kein-knopf-${id}.png` }); return false; };
  const klicke = (id: string) => seite.evaluate((i: string) => { const t = performance.now(); (document.querySelector(`button[data-ort="${i}"]`) as HTMLElement).click(); return [t, performance.timeOrigin + t]; }, id) as Promise<[number, number]>;
  const schliesse = async (id: string) => { for (let n = 0; n < 20 && !(await knopf(id)); n++) { await seite.keyboard.press('Escape'); await schlaf(300); } };
  /** Nach dem Versetzen baut das Spielbild seine Umgebung nach. Warten, bis der Rechenfaden eine Weile frei war, sonst misst man das mit. */
  const ruhe = () => seite.evaluate(async (ms: number) => { const w = window as any, bis = performance.now() + 60_000, seit = performance.now();
    while (performance.now() < bis && performance.now() - Math.max(seit, ...w.__lang.filter((x: number[]) => x[1]! > 80).map((x: number[]) => x[0]! + x[1]!)) < ms) await new Promise(r => setTimeout(r, 200));
    return Math.round(performance.now() - seit); }, Number(wahl.ruhe) * 1000) as Promise<number>;
  /** MB: Halde der Seite nach dem Aufräumen, dazu eigener Speicher der Browserprozesse. */
  const speicher = async () => {
    await seite.evaluate(() => { (window as any).gc?.(); }); await cdp.send('HeapProfiler.collectGarbage'); await schlaf(500);
    const halde = (await cdp.send('Runtime.getHeapUsage')).usedSize / 2 ** 20;
    const prozesse = (await amBrowser.send('SystemInfo.getProcessInfo')).processInfo as { type: string; id: number }[], je: Record<string, number> = { halde: Math.round(halde) };
    for (const art of ['renderer', 'GPU']) {
      let summe = 0;
      for (const p of prozesse.filter(x => x.type === art)) try {
        summe += windows ? Number(execFileSync('powershell.exe', ['-NoProfile', '-Command', `(Get-Process -Id ${p.id}).PrivateMemorySize64`], { encoding: 'utf8' })) / 2 ** 20
          : Number(execFileSync('ps', ['-o', 'rss=', '-p', String(p.id)], { encoding: 'utf8' })) / 1024;
      } catch { /* Prozess gerade beendet */ }
      je[art] = Math.round(summe);
    }
    return je;
  };
  return { browser, seite, cdp, fehler, ruhe, stelle, knopf, bisKnopf, klicke, schliesse, speicher };
}
type Lauf = Awaited<ReturnType<typeof oeffne>>;
/** Rechenprofil über einen Abschnitt, nur mit `--profil 1`. */
async function mitProfil<T>(l: Lauf, datei: string, tu: () => Promise<T>): Promise<T> {
  if (!wahl.profil) return tu();
  await l.cdp.send('Profiler.enable'); await l.cdp.send('Profiler.setSamplingInterval', { interval: 500 }); await l.cdp.send('Profiler.start');
  const e = await tu(); writeFileSync(`${wahl.ablage}/${datei}.cpuprofile`, JSON.stringify((await l.cdp.send('Profiler.stop')).profile)); return e;
}

/** Öffnet und schreibt mit, was der Browser zeigt. */
async function nimmAuf(l: Lauf, id: string, ordner: string, ms: number) {
  const { seite, cdp } = l, bilder: { t: number; daten: string }[] = [];
  const nimm = (f: any) => { bilder.push({ t: f.metadata.timestamp * 1000, daten: f.data }); void cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {}); };
  cdp.on('Page.screencastFrame', nimm);
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 70, maxWidth: 640, maxHeight: 360, everyNthFrame: 1 });
  const [t, uhr] = await l.klicke(id);
  await schlaf(ms); await cdp.send('Page.stopScreencast'); cdp.off('Page.screencastFrame', nimm);
  const netz = await seite.evaluate((t: number) => ({
    dateien: performance.getEntriesByType('resource').filter(e => e.startTime >= t).map((e: any) => [e.name.replace(location.origin, '').split('?')[0], Math.round(e.startTime - t), Math.round(e.responseEnd - t)]),
    lang: (window as any).__lang.filter((x: number[]) => x[0]! + x[1]! > t).map((x: number[]) => [Math.round(x[0]! - t), Math.round(x[1]!)]),
    programme: (window as any).__programme.filter((x: number[]) => x[0]! >= t && x[1]).map((x: number[]) => Math.round(x[0]! - t)),
    stufen: (window as any).__stufen.map((x: any[]) => [Math.round(x[0] - t), x[1]]),
    wege: (window as any).__programme.filter((x: number[]) => x[0]! >= t && x[1]).map((x: unknown[]) => x[2] as string),
  }), t);
  rmSync(ordner, { recursive: true, force: true }); mkdirSync(ordner, { recursive: true });
  const zeiten = bilder.map(b => Math.round(b.t - uhr));
  bilder.forEach((b, i) => writeFileSync(`${ordner}/${String(i).padStart(4, '0')}.jpg`, Buffer.from(b.daten, 'base64')));
  // Linke Bildhälfte ohne Rand, dort steht kein Fenster.
  const spruenge = await auswerter.evaluate(async (daten: string[]) => {
    const f = new OffscreenCanvas(80, 45).getContext('2d', { willReadFrequently: true })!; let alt: number[] | null = null; const aus: [number, number][] = [];
    for (const d of daten) {
      f.drawImage(await createImageBitmap(new Blob([Uint8Array.from(atob(d), c => c.charCodeAt(0))], { type: 'image/jpeg' })), 0, 0, 80, 45);
      const p = f.getImageData(3, 5, 28, 32).data, g: number[] = []; for (let i = 0; i < p.length; i += 4) g.push(.3 * p[i]! + .59 * p[i + 1]! + .11 * p[i + 2]!);
      aus.push([alt ? g.reduce((s, x, i) => s + Math.abs(x - alt![i]!), 0) / g.length : 0, Math.max(...g)]); alt = g;
    }
    return aus;
  }, bilder.map(b => b.daten)) as [number, number][];
  // Ein Wechsel ist ein Sprung von Bild zu Bild; die ruhige Haltung der Person und das Spielbild ändern sich langsam.
  const wechsel = zeiten.filter((z, i) => z > 0 && spruenge[i]![0] > 2.5), fertig = wechsel.at(-1) ?? null;
  const schwarz = zeiten.filter((z, i) => z > 0 && spruenge[i]![1] < 24);
  return { wechsel, fertig, schwarz: schwarz.length ? [schwarz[0], zeiten.find(z => z > schwarz.at(-1)!) ?? 'Ende'] : null, programme: netz.programme.length,
    programmeDanach: netz.programme.filter((p: number) => fertig !== null && p > fertig).length, wege: netz.wege, stufen: netz.stufen, lang: netz.lang, dateien: netz.dateien, zeiten };
}

/** Bildabstände über so viele Sekunden. */
const takt = (l: Awaited<ReturnType<typeof oeffne>>, s: number) => l.seite.evaluate((ms: number) => new Promise<number[]>(ok => { const a: number[] = []; let alt = performance.now(); const ende = alt + ms; const f = () => { const t = performance.now(); a.push(t - alt); alt = t; if (t < ende) requestAnimationFrame(f); else ok(a.slice(1)); }; requestAnimationFrame(f); }), s * 1000) as Promise<number[]>;
const kurz = (a: number[]) => { const s = [...a].sort((x, y) => x - y); return { mittel: +(a.reduce((x, y) => x + y, 0) / a.length).toFixed(1), p95: +s[Math.floor(s.length * .95)]!.toFixed(1), laengstes: +s.at(-1)!.toFixed(1), ueber50: a.filter(x => x > 50).length }; };
const alles: unknown[] = [], orte = wahl.wer!.split(',');
for (let nr = 1; nr <= Number(wahl.laeufe); nr++) for (const schalter of wahl.schalter!.split(',')) {
  const name = `${wahl.fall}${wahl.name}-${schalter}-${nr}`, erster = ortVon(orte[0]!);
  const auf = async (vorher?: (s: Seite) => Promise<void>) => { const l = await oeffne(schalter, erster, vorher); await l.stelle(erster, wahl.fall === 'draussen' ? 9 : 2); return l; };
  if (wahl.fall === 'reihe') {
    const l = await auf();
    for (const id of orte) {
      if (id !== orte[0]) await l.stelle(ortVon(id), 2);
      const vorTuer = await l.seite.evaluate(() => performance.now()) as number;
      const ruhig = await mitProfil(l, `${name}-${id}-anmarsch`, async () => await l.bisKnopf(id) ? l.ruhe() : -1); if (ruhig < 0) continue;
      const anmarsch = await l.seite.evaluate((t: number) => (window as any).__lang.filter((x: number[]) => x[0]! + x[1]! > t).map((x: number[]) => [Math.round(x[0]! - t), Math.round(x[1]!)]), vorTuer);
      melde(`${id} vor der Tür: lange Schritte`, anmarsch);
      for (const besuch of ['erst', 'zweit']) {
        const e = await mitProfil(l, `${name}-${id}-${besuch}`, () => nimmAuf(l, id, `${wahl.ablage}/${name}-${id}-${besuch}`, besuch === 'erst' ? 10_000 : 4000));
        alles.push({ lauf: nr, schalter, id, besuch, ruhig, anmarsch, ...e });
        melde(`Schalter ${schalter} Lauf ${nr} ${id} ${besuch}: fertig`, e.fertig, 'Wechsel', e.wechsel, 'schwarz', e.schwarz, 'Programme', e.programme, 'danach', e.programmeDanach, 'längster Block', Math.max(0, ...e.lang.map((x: number[]) => x[1]!)), 'Dateien', e.dateien.length, 'Stufen', e.stufen.slice(-6));
        await l.schliesse(id); await schlaf(1500);
      }
    }
    await l.browser.close();
  } else if (wahl.fall === 'drinnen') {
    // Früh nach dem Start hinein, solange die Welt noch baut: Dort ruckelte der Raum auf dem M1. Danach wieder hinaus.
    const l = await auf(), id = orte[0]!; await l.bisKnopf(id); await l.klicke(id);
    await l.seite.waitForSelector('[data-stubenstufe=offen]', { state: 'attached', timeout: 60_000 }); await schlaf(500);
    const raum = kurz(await takt(l, 10)); await l.schliesse(id); const danach = kurz(await takt(l, 10));
    const e = { schalter, lauf: nr, id, raum, danach, fehler: l.fehler }; alles.push(e); melde(e); await l.browser.close();
  } else if (wahl.fall === 'draussen') {
    const l = await auf(), id = orte[0]!; await l.ruhe();
    const fern = kurz(await takt(l, 8)), s1 = await l.speicher();
    if (wahl.profil) { await l.cdp.send('Profiler.enable'); await l.cdp.send('Profiler.setSamplingInterval', { interval: 500 }); await l.cdp.send('Profiler.start'); }
    await l.stelle(ortVon(id), 2); const lauf = takt(l, 10); await l.bisKnopf(id); const nah = kurz(await lauf);
    if (wahl.profil) writeFileSync(`${wahl.ablage}/${name}-${id}.cpuprofile`, JSON.stringify((await l.cdp.send('Profiler.stop')).profile));
    await schlaf(4000); const s2 = await l.speicher();
    const e = { schalter, lauf: nr, fern, nah, speicherFern: s1, speicherAmKnopf: s2 }; alles.push(e); melde(e); await l.browser.close();
  } else if (wahl.fall === 'zehn') {
    const l = await auf(), id = orte[0]!; await l.bisKnopf(id); await l.ruhe();
    const reihe = [await l.speicher()];
    for (let n = 1; n <= 10; n++) { await l.klicke(id); await schlaf(n === 1 ? 8000 : 2500); await l.schliesse(id); await schlaf(1500); if (n === 1 || n % 3 === 1) reihe.push(await l.speicher()); }
    alles.push({ schalter, lauf: nr, reihe, fehler: l.fehler }); melde(`Schalter ${schalter} Lauf ${nr}: vorher, nach 1, 4, 7, 10 Mal`, reihe); await l.browser.close();
  } else if (wahl.fall === 'abbruch') {
    const id = orte[0]!, figur = /m-wirt-fein\.glb/; // Nur seine feine Fassung: Ohne die leichte und ohne die Spielfigur käme das Spiel draußen gar nicht hoch.
    const l = await auf(); await l.bisKnopf(id); await l.ruhe(); const s0 = await l.speicher();
    for (const ms of [50, 300, 700, 1200, 50, 300, 700, 1200]) { await l.klicke(id); await schlaf(ms); await l.schliesse(id); await schlaf(1200); }
    const e = await nimmAuf(l, id, `${wahl.ablage}/${name}-nachher`, 9000); await l.schliesse(id); await schlaf(1500);
    melde(`Schalter ${schalter} schnell geschlossen: danach fertig`, e.fertig, 'Speicher', s0, await l.speicher(), 'Seitenfehler', l.fehler.length); await l.browser.close();
    for (const [was, tu] of [['fehlt', (r: any) => r.fulfill({ status: 404, body: '' })], ['haengt', () => {}]] as const) {
      const f = await auf((s: Seite) => s.route(figur, tu)); await f.bisKnopf(id); await f.ruhe();
      const e = await nimmAuf(f, id, `${wahl.ablage}/${name}-${was}`, 11_000), dialog = await f.seite.evaluate(() => !!document.querySelector('#ort-dialog-titel'));
      melde(`Schalter ${schalter} Figur ${was}: Wechsel`, e.wechsel, 'schwarz', e.schwarz, 'Dialog steht', dialog, 'Seitenfehler', f.fehler.length); alles.push({ schalter, was, wechsel: e.wechsel, dialog, fehler: f.fehler }); await f.browser.close();
    }
  }
  writeFileSync(`${wahl.ablage}/${wahl.fall}${wahl.name}.json`, JSON.stringify(alles));
}
await server.schliesse(); process.exit(0);
