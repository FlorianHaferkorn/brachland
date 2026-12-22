/**
 * D864. Spielt Gespräche und Tageslauf der Magd im gebauten Spiel, Eingabe nur über Tastatur und Maus.
 *
 *   m1-sperre.sh node --import tsx tools/mess/bewohnerprobe.ts --fall erstes,waffe,alltag [--dist dist] [--schalter bewohner=1]
 *
 * Jeder Fall beginnt mit einem vorbereiteten Spielstand im flüchtigen Messbrowser und sagt das in der Ausgabe dazu.
 * Den durchgehenden Weg ab der Figurwahl spielt `kapitelreise.ts --stueck`. Ablage: `.cache/bilder/D864/`.
 */
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
// @ts-expect-error Die Fahrer sind reines JavaScript.
import { bereitstellen, liesFassungen, spielbar } from './spielabnahme.mjs';
// @ts-expect-error ebenso
import { playwright } from './pw.mjs';
// @ts-expect-error ebenso
import { warteAufSpielszene } from './spielabnahme-offline.mjs';
import { LEERER_STAND, type Spielstand } from '../../src/spiel/spielstand.js';
import { schluessel, verpacke } from '../../src/spiel/speicherformat.js';
import { merke, NEUES_GEDAECHTNIS } from '../../src/bewohner/gedaechtnis.js';

type Page = any;
const { values: wahl } = parseArgs({ options: { fall: { type: 'string', default: 'erstes' }, dist: { type: 'string', default: 'dist' },
  schalter: { type: 'string', default: 'bewohner=1' }, sekunden: { type: 'string', default: '270' } } });
setTimeout(() => { console.log('NOTBREMSE'); process.exit(3); }, Number(wahl.sekunden) * 1000).unref();
const ablage = '.cache/bilder/D864';
mkdirSync(ablage, { recursive: true });
const FIGUR = 'dorf-magd', NAME = JSON.parse(readFileSync('content/orte/' + FIGUR + '.json', 'utf8')).name as string;
const held = JSON.parse(readFileSync('tests/staende/v2-oental-mit-wild.json', 'utf8')).spiel.held;
const S = [schluessel(1, 'aktuell'), schluessel(1, 'rast')];
const kennt = (...merker: string[]) => merker.reduce((g, m) => merke(g, m, .7), { ...NEUES_GEDAECHTNIS, gespraeche: 2 });
/** Uhr, Standort und Gedächtnis je Fall. Der Rest ist ein leerer Stand mit gewählter Figur. */
const stand = (uhr: number, ort: [number, number], g = NEUES_GEDAECHTNIS, mehr: Partial<Spielstand> = {}): Spielstand => ({
  ...LEERER_STAND, held, region: 'oental', position: ort, ...mehr, bewohner: { uhr, je: { [FIGUR]: g } } });

const { chromium } = await playwright();
const server = await bereitstellen(wahl.dist, false, 0);
const browser = await chromium.launch({ args: ['--disable-background-networking', '--use-angle=metal', '--enable-gpu-rasterization', '--ignore-gpu-blocklist'] });
const protokoll: string[] = [];
const melde = (...t: unknown[]) => { const z = t.map(x => typeof x === 'string' ? x : JSON.stringify(x)).join(' '); protokoll.push(z); console.log(z); };

async function lade(s: Spielstand, schalter = wahl.schalter!): Promise<Page> {
  const kontext = await browser.newContext({ viewport: { width: 1280, height: 720 }, storageState: { cookies: [], origins: [{
    origin: server.ursprung, localStorage: [], indexedDB: [{ name: 'brachland', version: 1, stores: [{ name: 'spielstand', autoIncrement: false,
      indexes: [], records: S.map(key => ({ key, value: verpacke(s) })) }] }] }] } });
  kontext.setDefaultTimeout(30_000);
  await kontext.addInitScript('globalThis.__name = f => f');
  const seite = await kontext.newPage();
  seite.on('pageerror', (e: Error) => melde('SEITENFEHLER', e.message));
  await seite.goto(server.ursprung + '/?' + schalter, { waitUntil: 'domcontentloaded' });
  await spielbar(seite); await warteAufSpielszene(seite);
  if (!schalter.includes('bewohner=0')) await seite.waitForFunction((n: string) => (window as any).__szene?.getObjectByName('bewohner:' + n), FIGUR);
  return seite;
}
const lage = (seite: Page) => seite.evaluate((n: string) => {
  const g = (window as any).__szene?.getObjectByName('bewohner:' + n);
  if (!g) return null;
  const e = g.matrixWorld.elements;
  return { x: +e[12].toFixed(1), y: +e[13].toFixed(1), z: +e[14].toFixed(1), sichtbar: g.visible };
}, FIGUR);
const dialogVon = (seite: Page) => seite.getByRole('dialog', { name: NAME, exact: true });
async function sprichAn(seite: Page) {
  await seite.waitForFunction((n: string) => document.querySelector('[data-ort]')?.getAttribute('data-ort') === n, FIGUR, { timeout: 20_000 });
  await seite.keyboard.press('f');
  await dialogVon(seite).waitFor();
}
/** Liest den Knoten zu Ende und wählt mit Pfeil und Eingabe die Antwort, die `text` enthält. Ohne `text` nur lesen. */
async function hoere(seite: Page, text?: string, bild?: string): Promise<string> {
  const d = dialogVon(seite), knoten = await d.getAttribute('data-knoten') as string;
  for (let erste = true; ; erste = false) {
    melde('  ', (await d.locator('#gespraech-text').innerText()).replaceAll('\n', ' '));
    if (erste && bild) { await seite.waitForTimeout(700); await seite.screenshot({ path: `${ablage}/${bild}.png` }); }
    if (!await d.getByRole('button', { name: 'Weiter', exact: true }).count()) break;
    await seite.waitForTimeout(350); await seite.keyboard.press('Enter'); await seite.waitForTimeout(150);
  }
  const namen: string[] = await d.locator('button.brach-knopf').allInnerTexts();
  if (namen.length) melde('   Antworten:', namen.join(' | '));
  if (text) {
    const n = namen.findIndex(x => x.includes(text));
    assert(n >= 0, `„${text}“ fehlt bei ${knoten}`);
    for (let i = 0; i < n; i++) { await seite.keyboard.press('ArrowDown'); await seite.waitForTimeout(120); }
    melde('   >', namen[n]);
    await seite.waitForTimeout(350); await seite.keyboard.press('Enter'); await seite.waitForTimeout(250);
  }
  return knoten;
}
const gedaechtnis = async (seite: Page) => {
  await seite.waitForTimeout(600);
  return (await liesFassungen(seite, S))[0]?.spiel?.bewohner?.je?.[FIGUR];
};
const AM_BACH: [number, number] = [-60, 16.5];

const FAELLE: Record<string, () => Promise<void>> = {
  /** Erstes Gespräch am Morgen, Weggehen mit Esc, danach kein Satz zweimal. */
  async erstes() {
    const s = await lade(stand(.27, AM_BACH));
    melde('Lage', await lage(s));
    await sprichAn(s);
    assert.equal(await hoere(s, 'tragen Sie da', 'erstes-gespraech'), 'ankunft');
    await hoere(s);
    await s.keyboard.press('Escape'); await dialogVon(s).waitFor({ state: 'hidden' });
    const g = await gedaechtnis(s);
    assert.equal(g?.gespraeche, 1); melde('Gespeichert', { gespraeche: g.gespraeche, gehoert: Object.keys(g.gehoert).length });
    await sprichAn(s); assert.notEqual(await hoere(s, undefined, 'zweites-gespraech'), 'ankunft');
  },
  /** Gezogene Waffe. */
  async waffe() {
    const s = await lade(stand(.27, AM_BACH, kennt()));
    await s.keyboard.press('1'); await s.waitForTimeout(1200);
    await sprichAn(s); assert.equal(await hoere(s, undefined, 'waffe'), 'waffe');
  },
  /** Vier Minuten Tageslauf mitlesen: Weg, Boden unter den Füßen, Eimer. */
  async alltag() {
    const s = await lade(stand(.365, [-52, 12], kennt()));
    let vor = await lage(s), weg = 0, sprung = 0;
    for (let i = 0; i < 150; i++) {
      await s.waitForTimeout(1000);
      const l = await lage(s); if (!l || !vor) continue;
      const m = Math.hypot(l.x - vor.x, l.z - vor.z); weg += m; sprung = Math.max(sprung, m); vor = l;
      if (i % 10 === 0) melde(`${i} s`, l);
      if ([25, 60, 110].includes(i)) await s.screenshot({ path: `${ablage}/alltag-${i}.png` });
    }
    melde('Gelaufen', weg.toFixed(0) + ' m', 'größter Schritt je Sekunde', sprung.toFixed(2));
    assert(weg > 40 && sprung < 4);
  },
  /** Der Morgen nach dem Tod des Wolfs: Sie wäscht sich lange die Hände. */
  async haende() {
    const s = await lade(stand(1.27, AM_BACH, kennt('mulde-zugesagt', 'wolf-tot')));
    const a = await lage(s); await s.waitForTimeout(20_000); const b = await lage(s);
    melde('Am Waschplatz', a, 'nach 20 s', b);
    assert(a && b && Math.hypot(a.x - b.x, a.z - b.z) < 1);
    await sprichAn(s); assert.equal(await hoere(s, 'Warten', 'haende'), 'haende'); await hoere(s);
  },
  /** Die drei Morgen nach der Antwort zum Eimer. */
  async morgen() {
    for (const [m, ort] of [['eimer-oben', AM_BACH], ['eimer-geschwiegen', AM_BACH], ['eimer-unterwegs', [-102, 17]]] as const) {
      const s = await lade(stand(m === 'eimer-unterwegs' ? 1.268 : 1.27, [...ort], kennt('mulde-zugesagt', m)));
      melde(m, await lage(s));
      await sprichAn(s); assert.equal(await hoere(s, undefined, m), 'morgen-' + m.slice(6));
      await s.context().close();
    }
  },
  /** Bildzeit mit und ohne Schalter, gleiche Stelle, gleiche Blickrichtung, abwechselnd. */
  async bildzeit() {
    const werte: Record<string, number[]> = { aus: [], an: [] };
    for (const art of ['aus', 'an', 'aus', 'an']) {
      const s = await lade(stand(.27, [-52, 8], kennt()), art === 'an' ? wahl.schalter! : 'bewohner=0');
      await s.waitForTimeout(9000);
      const z: number[] = await s.evaluate(() => new Promise(ok => { const t: number[] = []; let v = performance.now();
        const f = (n: number) => { t.push(n - v); v = n; if (t.length < 360) requestAnimationFrame(f); else ok(t.slice(1)); }; requestAnimationFrame(f); }));
      z.sort((a, b) => a - b); werte[art].push(z[z.length >> 1], z[Math.floor(z.length * .95)]);
      melde('Bildzeit', art, 'Median', z[z.length >> 1].toFixed(1), 'ms, 95 %', z[Math.floor(z.length * .95)].toFixed(1), 'ms');
      if (werte[art].length === 2) await s.screenshot({ path: `${ablage}/schalter-${art}.png` });
      await s.context().close();
    }
  },
};
let fehler = 0;
try {
  for (const f of wahl.fall!.split(',')) {
    melde('==', f, '(vorbereiteter Stand)');
    try { await FAELLE[f](); melde('OK', f); } catch (e) {
      fehler++; melde('FEHLER', f, (e as Error).message.slice(0, 400));
      for (const [i, k] of browser.contexts().entries()) for (const p of k.pages()) await p.screenshot({ path: `${ablage}/fehler-${f}-${i}.png` }).catch(() => {});
    }
    for (const k of browser.contexts()) await k.close();
  }
} finally {
  writeFileSync(`${ablage}/protokoll-${wahl.fall!.replaceAll(',', '-')}.txt`, protokoll.join('\n') + '\n');
  await browser.close(); await server.schliesse();
}
process.exit(fehler ? 1 : 0);
