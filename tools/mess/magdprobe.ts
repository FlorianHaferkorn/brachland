/**
 * D920: Die feine Magd am Bach im gebauten Spiel (`?stueck=1&heldfein=1&tierfein=1`).
 *
 *   m1-sperre.sh node --import tsx tools/mess/magdprobe.ts <ziel> [taten,wechsel,bildzeit] [--dist dist]
 *
 * taten     Bilder von Nahem aus eigener Kamera an der Figur: schöpfen, kosten, tragen, waschen; dazu Bilderfolgen für die Bewegung
 * wechsel   nah gegen fern bei gleicher Kamera und Haltung, 18 m entfernt (Grenze in `src/scenes/nahfigur.ts`), mit Unterschied in Prozent
 * bildzeit  Brachgängerin, Magd und feiner Wolf zusammen im Bild, ohne Bildschirmtakt: ohne, mit, mit, ohne feine Magd. „Ohne“ sperrt nur ihre Datei
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';
// @ts-expect-error Die Fahrer sind reines JavaScript.
import { bereitstellen, spielbar } from './spielabnahme.mjs';
// @ts-expect-error ebenso
import { playwright } from './pw.mjs';
// @ts-expect-error ebenso
import { warteAufSpielszene } from './spielabnahme-offline.mjs';
import { laufeBrowserSpielweg } from './spielweg.mjs';
import { LEERER_STAND, type Spielstand } from '../../src/spiel/spielstand.js';
import { schluessel, verpacke } from '../../src/spiel/speicherformat.js';
import { Stueck } from '../../src/data/schema.js';
import { merke, NEUES_GEDAECHTNIS } from '../../src/bewohner/gedaechtnis.js';

type Page = any;
const [ziel = '.cache/bilder/D920/spiel', faelle = 'taten,wechsel,bildzeit'] = process.argv.slice(2).filter(a => !a.startsWith('--')), dist = process.argv.find(a => a.startsWith('--dist='))?.slice(7) ?? 'dist';
setTimeout(() => { console.log('NOTBREMSE'); process.exit(3); }, 270_000).unref();
mkdirSync(ziel, { recursive: true });
const SCHALTER = 'stueck=1&heldfein=1&tierfein=1', FEIN = 'w-magd-fein.glb', S = [schluessel(1, 'aktuell'), schluessel(1, 'rast')];
const STUECK = Stueck.parse(JSON.parse(readFileSync('content/stueck/der-eimer.json', 'utf8'))), held = { ...JSON.parse(readFileSync('tests/staende/v2-oental-mit-wild.json', 'utf8')).spiel.held, haar: 'Long' };
const kennt = (...m: string[]) => m.reduce((g, x) => merke(g, x, .7), { ...NEUES_GEDAECHTNIS, gespraeche: 2 });
const stand = (uhr: number, ort: [number, number], g = kennt(), mehr: Partial<Spielstand> = {}): Spielstand => ({ ...LEERER_STAND, held, region: 'oental', position: ort, ...mehr, bewohner: { uhr, je: { 'dorf-magd': g } } });
const { chromium } = await playwright(), server = await bereitstellen(dist, false, 0);
const melde = (...t: unknown[]) => console.log(t.map(x => typeof x === 'string' ? x : JSON.stringify(x)).join(' '));
const starte = (frei: boolean) => chromium.launch({ args: ['--disable-background-networking', '--use-angle=metal', '--enable-gpu-rasterization', '--ignore-gpu-blocklist', ...(frei ? ['--disable-gpu-vsync', '--disable-frame-rate-limit'] : [])] });

async function lade(b: any, s: Spielstand, ohneFein = false): Promise<Page> {
  const kontext = await b.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block', storageState: { cookies: [], origins: [{ origin: server.ursprung, localStorage: [], indexedDB: [{ name: 'brachland', version: 1,
    stores: [{ name: 'spielstand', autoIncrement: false, indexes: [], records: S.map(key => ({ key, value: verpacke(s) })) }] }] }] } });
  kontext.setDefaultTimeout(60_000);
  await kontext.addInitScript('globalThis.__name = f => f');
  const seite = await kontext.newPage(); seite.on('pageerror', (e: Error) => melde('SEITENFEHLER', e.message));
  let geladen = 0; seite.on('response', (r: any) => { if (r.url().includes(FEIN)) geladen++; }); seite.geladen = () => geladen;
  if (ohneFein) await kontext.route('**/' + FEIN, (r: any) => r.abort());
  await seite.goto(server.ursprung + '/?' + SCHALTER, { waitUntil: 'domcontentloaded' });
  await spielbar(seite); await warteAufSpielszene(seite);
  await seite.waitForFunction(() => (window as any).__szene?.getObjectByName('bewohner:dorf-magd'));
  // Eigene Kamera an der Magd: `__blick` = Weg (rechts, hoch, vorn der Figur), Blickhöhe, Abstand. `null` lässt die Spielkamera.
  await seite.evaluate(() => {
    const w = window as any, szene = w.__szene, vor = szene.onBeforeRender; let haupt: any;
    szene.onBeforeRender = function (r: any, sz: any, k: any, ...x: any[]) {
      vor?.call(this, r, sz, k, ...x); if (!w.__blick || !k.isPerspectiveCamera) return; haupt ??= k; if (k !== haupt) return;
      const e = szene.getObjectByName('bewohner:dorf-magd').matrixWorld.elements, { weg, hoch, ab, fest } = w.__blick, l = Math.hypot(...weg as number[]), a = (w.__blick.lage ??= fest ? [...e] : null) ?? e, p = [a[12], a[13] + hoch, a[14]];
      k.position.set(...[0, 1, 2].map(i => p[i] + (a[i] * weg[0] + a[4 + i] * weg[1] - a[8 + i] * weg[2]) / l * ab)); k.lookAt(p[0], p[1], p[2]); k.updateMatrixWorld(true);
    };
  });
  return seite;
}
const leinwand = (s: Page) => s.evaluate(() => { const c = document.createElement('style'); c.textContent = '*{visibility:hidden!important}canvas{visibility:visible!important}'; document.body.appendChild(c); });
const blicke = (s: Page, b: unknown) => s.evaluate((b: unknown) => { (window as any).__blick = b; }, b);
/** Was die Magd gerade spielt: die Aktion mit dem grössten Gewicht verrät die Knochenlage nicht, also zählt die Höhe von Kopf und Händen. */
const haltung = (s: Page) => s.evaluate(() => { const g = (window as any).__szene.getObjectByName('bewohner:dorf-magd'), y = (n: string) => g.getObjectByName(n).matrixWorld.elements[13] - g.matrixWorld.elements[13], nah = g.getObjectByName('Nahfigur');
  return { kopf: +y('Head').toFixed(2), rechts: +y('hand_r').toFixed(2), links: +y('hand_l').toFixed(2), nah: !!nah?.visible, x: +g.matrixWorld.elements[12].toFixed(2), z: +g.matrixWorld.elements[14].toFixed(2) }; });
const warteNah = (s: Page) => s.waitForFunction(() => (window as any).__szene.getObjectByName('Nahfigur')?.visible, undefined, { timeout: 25_000 });

const FAELLE: Record<string, () => Promise<void>> = {
  async taten() {
    const b = await starte(false), s = await lade(b, stand(.365, [-57.5, 14.5])); await leinwand(s); await warteNah(s); melde('feine Datei geladen', s.geladen(), await haltung(s));
    const gesehen = new Set<string>(), t0 = Date.now(); let vor = await haltung(s);
    while (Date.now() - t0 < 135_000 && gesehen.size < 4) {
      await s.waitForTimeout(400); const h = await haltung(s), geht = Math.hypot(h.x - vor.x, h.z - vor.z) > .2; vor = h;
      const tat = geht && Math.max(h.rechts, h.links) < .85 && Math.abs(h.rechts - h.links) < .12 ? 'tragen' : !geht && h.kopf < 1.25 && h.rechts < .4 ? 'schoepfen' : !geht && h.kopf < 1.3 && Math.abs(h.rechts - h.links) < .12 && h.rechts < .75 ? 'waschen' : !geht && h.rechts > 1.2 && h.links > 1.1 ? 'kosten' : '';
      if (!tat || gesehen.has(tat)) continue; gesehen.add(tat); melde(tat, h);
      for (const [name, weg, hoch, ab] of [['schraeg', [-.8, .25, 1], .8, 3], ['seite', [1, .2, .15], .8, 3]] as const) {
        await blicke(s, { weg, hoch, ab }); await s.waitForTimeout(120);
        for (let i = 0; i < 4; i++) { await s.screenshot({ path: `${ziel}/${tat}-${name}-${i}.png` }); await s.waitForTimeout(150); }
      }
      await blicke(s, null);
    }
    melde('Gesehen', [...gesehen]);
    // Gesicht im Tageslicht des Spiels, wie die beiden Vorlagenbilder: vorn und Profil.
    for (const [name, weg, hoch, ab] of [['vorn', [0, .02, 1], 1.5, 1], ['profil', [1, .02, 0], 1.5, 1], ['halb', [-.5, .1, 1], 1.2, 2]] as const) { await blicke(s, { weg, hoch, ab }); await s.waitForTimeout(250); await s.screenshot({ path: `${ziel}/${name}.png` }); }
    await b.close();
  },
  async wechsel() {
    const b = await starte(false), s = await lade(b, stand(.27, [-57.5, 14.5])); await leinwand(s); await warteNah(s);
    for (const [name, weg] of [['schraeg', [-.8, .12, 1]], ['ruecken', [.3, .12, -1]]] as const) {
      await blicke(s, { weg, hoch: 1, ab: 17.5, fest: true }); await s.waitForTimeout(300); const bild: Buffer[] = [];
      // Bilder in einem Takt mit angehaltener Bewegung: Beide Netze zeichnen dieselbe Haltung.
      for (const nah of [true, false]) { await s.evaluate((nah: boolean) => { const g = (window as any).__szene.getObjectByName('bewohner:dorf-magd'); g.traverse((o: any) => { if (o.name === 'Nahfigur') o.visible = nah; if (o.name === 'Fernfigur_Feet') o.visible = !nah; }); }, nah); await s.waitForTimeout(80); bild.push(await s.screenshot({ path: `${ziel}/wechsel-${name}-${nah ? 'nah' : 'fern'}.png` })); }
      const roh = await Promise.all(bild.map(q => sharp(q).extract({ left: 640, top: 370, width: 160, height: 160 }).removeAlpha().raw().toBuffer())); let sum = 0, stark = 0;
      for (let i = 0; i < roh[0]!.length; i += 3) { const d = Math.max(...[0, 1, 2].map(k => Math.abs(roh[0]![i + k]! - roh[1]![i + k]!))); sum += d; if (d > 40) stark++; }
      melde('Wechsel', name, 'mittlerer Unterschied', (sum / (roh[0]!.length / 3)).toFixed(1), 'von 255, stark verändert', stark, 'von', roh[0]!.length / 3, 'Bildpunkten');
      await blicke(s, null); await s.waitForTimeout(300);
    }
    await b.close();
  },
  async bildzeit() {
    const [su, w, no, o] = JSON.parse(readFileSync('content/regions/oental.json', 'utf8')).bbox as [number, number, number, number], m = ([la, lo]: readonly number[]): [number, number] => [((lo! - w) / (o - w) - .5) * (o - w) * 111320 * Math.cos((su + no) / 2 * Math.PI / 180), ((no - la!) / (no - su) - .5) * (no - su) * 111320];
    const wolf = m(STUECK.wolf.bach.ort), b = await starte(true), werte: Record<string, number[][]> = { ohne: [], mit: [] };
    for (const art of ['ohne', 'mit', 'mit', 'ohne']) {
      const s = await lade(b, stand(.6, [wolf[0] + 7, wolf[1] + 6], kennt('mulde-zugesagt'), { gereinigt: [STUECK.wolf.id], fragmente: ['eimer-am-becken'], auftraege: { [STUECK.auftrag.id]: 'angenommen' } }), art === 'ohne');
      if (art === 'mit') await warteNah(s); await s.waitForTimeout(3000);
      const p = await s.evaluate(() => { const o = (window as any).__szene.children.find((k: any) => k.type === 'Object3D' && k.visible && Number.isFinite(k.children[0]?.rotation.y)); return { x: o.position.x, z: o.position.z, gier: o.children[0].rotation.y }; });
      const weg = await laufeBrowserSpielweg(s, { blick: p.gier, punkte: [[p.x, p.z], [wolf[0] + 4, wolf[1] + 3.4]] } as any, { zeitlimitMs: 20_000 } as any).then((x: any) => x.fehler ?? 'angekommen'); await s.waitForTimeout(3500);
      const z: number[] = await s.evaluate(() => new Promise(ok => { const t: number[] = []; let v = performance.now(); const f = (n: number) => { t.push(n - v); v = n; if (t.length < 800) requestAnimationFrame(f); else ok(t.slice(1)); }; requestAnimationFrame(f); }));
      z.sort((x, y) => x - y); const q = (a: number) => z[Math.floor(z.length * a)]!; werte[art]!.push([q(.5), q(.95), z.at(-1)!]);
      melde('Bildzeit', art, 'Median', q(.5).toFixed(2), 'ms, 95 %', q(.95).toFixed(2), 'ms, grösste', z.at(-1)!.toFixed(1), 'ms,', weg, await haltung(s));
      if (werte[art]!.length === 1) await s.screenshot({ path: `${ziel}/bildzeit-${art}.png` }); await s.context().close();
    }
    const mitte = (a: string) => werte[a]!.reduce((x, y) => x + y[0]!, 0) / werte[a]!.length; melde('Mehrkosten der feinen Magd im Median', (mitte('mit') - mitte('ohne')).toFixed(2), 'ms'); writeFileSync(`${ziel}/bildzeit.json`, JSON.stringify(werte)); await b.close();
  },
};
let fehler = 0;
for (const f of faelle.split(',')) { melde('==', f); try { await FAELLE[f]!(); } catch (e) { fehler++; melde('FEHLER', f, (e as Error).message.slice(0, 400)); } }
await server.schliesse(); process.exit(fehler ? 1 : 0);
