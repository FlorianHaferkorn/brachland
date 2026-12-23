/**
 * D864. Spielt Gespräche und Tageslauf der Magd im gebauten Spiel, Eingabe nur über Tastatur und Maus.
 *
 *   m1-sperre.sh node --import tsx tools/mess/bewohnerprobe.ts --fall erstes,waffe,alltag [--dist dist] [--schalter bewohner=1]
 *   … --fall uebergabe,geleit,nebenher --schalter stueck=1   (D868–D870)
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
import { laufeBrowserSpielweg } from './spielweg.mjs';
import { LEERER_STAND, type Spielstand } from '../../src/spiel/spielstand.js';
import { schluessel, verpacke } from '../../src/spiel/speicherformat.js';
import { Bewohner, Stueck } from '../../src/data/schema.js';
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
const browser = await chromium.launch({ args: ['--disable-background-networking', '--use-angle=metal', '--enable-gpu-rasterization', '--ignore-gpu-blocklist',
  // Bildzeit ohne den Takt des Bildschirms, sonst steht auf beiden Seiten 16,7 ms.
  ...(wahl.fall === 'bildzeit' ? ['--disable-gpu-vsync', '--disable-frame-rate-limit'] : [])] });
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
const lage = (seite: Page, wer = FIGUR) => seite.evaluate((n: string) => {
  const g = (window as any).__szene?.getObjectByName('bewohner:' + n);
  if (!g) return null;
  const e = g.matrixWorld.elements;
  return { x: +e[12].toFixed(1), y: +e[13].toFixed(1), z: +e[14].toFixed(1), sichtbar: g.visible };
}, wer);
/** Wo das gelenkige Tier wirklich gezeichnet wird, das `ort` am nächsten ist. */
const tierBei = (seite: Page, ort: [number, number]) => seite.evaluate(([x, z]: number[]) => {
  let nah = 6, wer: [number, number] | null = null;
  (window as any).__szene.traverse((o: any) => {
    if (!/wolf/i.test(o.name) || !o.visible) return;
    const e = o.matrixWorld.elements, d = Math.hypot(e[12] - x, e[14] - z);
    if (d < nah) { nah = d; wer = [e[12], e[14]]; }
  });
  return wer as [number, number] | null;
}, ort);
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

const STUECK = Stueck.parse(JSON.parse(readFileSync('content/stueck/der-eimer.json', 'utf8')));
const MAGD = Bewohner.parse(JSON.parse(readFileSync('content/bewohner/dorf-magd.json', 'utf8')));
const [SUED, WEST, NORD, OST] = JSON.parse(readFileSync('content/regions/oental.json', 'utf8')).bbox as number[];
const m = ([la, lo]: readonly number[]): [number, number] => [((lo - WEST) / (OST - WEST) - .5) * (OST - WEST) * 111320 * Math.cos((SUED + NORD) / 2 * Math.PI / 180),
  ((NORD - la) / (NORD - SUED) - .5) * (NORD - SUED) * 111320];
/** Die Spielfigur: das einzige Objekt an der Wurzel der Szene mit drehbarem Kind. */
const wo = (seite: Page) => seite.evaluate(() => {
  const o = (window as any).__szene.children.find((k: any) => k.type === 'Object3D' && k.visible && Number.isFinite(k.children[0]?.rotation.y));
  return { x: o.position.x as number, z: o.position.z as number, gier: o.children[0].rotation.y as number };
});
/** Läuft den Weg mit der Tastatur ab und liest dabei mit, wie weit die Figur entfernt ist und was sie sagt. */
async function mitgehen(s: Page, wer: string, weg: [number, number][], bild: string, hoechstens: number) {
  // Nach einem Gespräch steht die Kamera anders als die Figur. Ein kurzer Schritt richtet sie aus.
  await s.keyboard.down('w'); await s.waitForTimeout(350); await s.keyboard.up('w'); await s.waitForTimeout(500);
  const p = await wo(s), punkte: [number, number][] = [[p.x, p.z], ...weg.filter(w => Math.hypot(w[0] - p.x, w[1] - p.z) > 4)];
  const gesagt: string[] = [], ab: number[] = [];
  let fertig = false;
  const lauf = laufeBrowserSpielweg(s, { blick: p.gier, punkte }, { zeitlimitMs: 90_000, abweichungM: 5,
    beiPause: async () => { await s.waitForTimeout(600); await s.keyboard.press('Escape'); } }).then((b: any) => { fertig = true; return b; });
  // Nach der Ankunft noch gut zehn Sekunden zuhören: Der Abschied kommt am Ende des Wegs.
  for (let i = 0, rest = 26; rest > 0; i++) {
    if (fertig) rest--;
    const [f, sp, satz] = await Promise.all([lage(s, wer), wo(s), s.locator('.brach-untertitel[role="status"]').allInnerTexts()]);
    if (satz[0] && !gesagt.some(x => x.slice(-20) === satz[0].slice(-20))) { gesagt.push(satz[0]); melde('  ', satz[0].replaceAll('\n', ' ')); }
    if (f && !fertig) ab.push(Math.hypot(f.x - sp.x, f.z - sp.z));
    if ([12, 24, 40].includes(i)) await s.screenshot({ path: `${ablage}/${bild}-${i}.png` });
    await s.waitForTimeout(400);
  }
  const b = await lauf, mitte = ab.slice(Math.floor(ab.length * .3), Math.floor(ab.length * .9)).sort((x, y) => x - y);
  melde(wer, 'Weg', b.fehler ?? 'fertig', 'Abstand Median', mitte[mitte.length >> 1]?.toFixed(1), 'größter', mitte.at(-1)?.toFixed(1), 'Sätze', gesagt.length);
  assert(!b.fehler && mitte.at(-1)! < hoechstens && gesagt.length > 1);
}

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
  /** D868: gereinigt zurück. Alte und Bursche beim Wolf, die Magd geht zwei Schritte auf den Spieler zu. */
  async uebergabe() {
    const s = await lade(stand(.6, m([47.732692, 12.080581]), kennt('mulde-zugesagt'), { gereinigt: [STUECK.wolf.id],
      fragmente: ['eimer-am-becken'], auftraege: { [STUECK.auftrag.id]: 'angenommen' } }), 'stueck=1&tierfein=1');
    const wolf = m(STUECK.wolf.bach.ort), nah: Record<string, number> = { 'dorf-alte': 99, 'dorf-bursche': 99 };
    await s.waitForTimeout(2500); await s.screenshot({ path: `${ablage}/uebergabe-ankunft.png` });
    for (let i = 0; i < 14; i++) {
      for (const n of Object.keys(nah)) { const l = await lage(s, n); if (l) nah[n] = Math.min(nah[n], Math.hypot(l.x - wolf[0], l.z - wolf[1])); }
      await s.waitForTimeout(1000);
    }
    melde('Am nächsten beim Wolf', nah);
    const p = await wo(s), z = (([x, y]: [number, number]): [number, number] => [x - 2.6, y + 1.8])(m(MAGD.plaetze[STUECK.uebergabe.platz].ort));
    melde('Hin', await laufeBrowserSpielweg(s, { blick: p.gier, punkte: [[p.x, p.z], z] }, { zeitlimitMs: 20_000 }).then((b: any) => b.fehler ?? 'angekommen'));
    const a = (await lage(s))!, w0 = await tierBei(s, wolf); await sprichAn(s);
    assert.equal(await dialogVon(s).getAttribute('data-knoten'), 'nach-rein');
    for (const t of [1200, 1400, 1600, 3000]) { await s.waitForTimeout(t); await s.screenshot({ path: `${ablage}/uebergabe-schritte-${t}.png` }); }
    const b = (await lage(s))!, vorher = Math.hypot(a.x - wolf[0], a.z - wolf[1]), jetzt = Math.hypot(b.x - wolf[0], b.z - wolf[1]);
    melde('Magd', a, b, 'zum Wolf', vorher.toFixed(2), jetzt.toFixed(2));
    const w1 = await tierBei(s, wolf), wich = w0 && w1 ? Math.hypot(w1[0] - w0[0], w1[1] - w0[1]) : 0;
    melde('Wolf vorher', w0?.map((v: number) => +v.toFixed(2)), 'nachher', w1?.map((v: number) => +v.toFixed(2)), 'gewichen', wich.toFixed(2), 'm');
    assert(wich > .7 && wich < 1.1);
    assert(vorher > STUECK.wolf.weicht.unter && jetzt < STUECK.wolf.weicht.unter);
    for (const [n, d] of Object.entries(nah)) assert(d < 2.4, `${n} ${d}`);
    await hoere(s);
  },
  /** D876: Abends am Bach gewartet: Sie geht heim, statt zu verschwinden. Im Haus wird nichts übergeben, das geht am Morgen. */
  async nacht() {
    const mehr = { gereinigt: [STUECK.wolf.id], fragmente: ['eimer-am-becken'], auftraege: { [STUECK.auftrag.id]: 'angenommen' as const }, eimer: { wo: 'hand' as const, fuellung: .7 } };
    const a = await lade(stand(.875, m([47.732692, 12.080581]), kennt('mulde-zugesagt'), mehr), 'stueck=1&tierfein=1');
    let vor = await lage(a), sprung = 0;
    for (let i = 0; i < 150; i++) {
      await a.waitForTimeout(500);
      const p = (await lage(a))!;
      sprung = Math.max(sprung, Math.hypot(p.x - vor!.x, p.z - vor!.z));
      if (i % 10 === 0) melde('Magd', p);
      if (i === 6) await a.screenshot({ path: ablage + '/nacht-heimweg.png' });
      vor = p;
      if (!p.sichtbar) break;
    }
    const tuer = m(MAGD.plaetze.schuppen.ort);
    melde('Größter Schritt je 0,5 s', sprung.toFixed(2), 'zuletzt', vor);
    assert.equal(vor!.sichtbar, false); assert(sprung < 2, 'sie springt'); assert(Math.hypot(vor!.x - tuer[0], vor!.z - tuer[1]) < 1.5, 'verschwindet nicht an der Tür');
    await a.context().close();
    const s = await lade(stand(.97, [tuer[0] - 1, tuer[1] - 2], kennt('mulde-zugesagt'), mehr), 'stueck=1&tierfein=1');
    await sprichAn(s); assert.equal(await hoere(s, undefined, 'nacht-schuppen'), 'rein-nachts');
    await s.keyboard.press('Escape'); await dialogVon(s).waitFor({ state: 'hidden' });
    const g = await gedaechtnis(s); assert.equal(g?.merker?.['wolf-rein'], undefined);
    await s.context().close();
    // Am nächsten Morgen steht sie wieder am Bach und nimmt ihn an.
    const [x, z] = m(MAGD.plaetze[STUECK.uebergabe.platz].ort), f = await lade(stand(1.27, [x - 2, z + 2], g, mehr), 'stueck=1&tierfein=1');
    await sprichAn(f); assert.equal(await hoere(f, undefined, 'nacht-am-morgen'), 'nach-rein');
  },
  /** D877: Bach von Süden, Magd und Alte an ihren Plätzen. Für das Bildpaar. */
  async plaetze() {
    const s = await lade(stand(.3, [-57, 33], kennt()), 'stueck=1&tierfein=1');
    await s.waitForTimeout(4000);
    melde('Magd', await lage(s), 'Alte', await lage(s, 'dorf-alte'));
    await s.screenshot({ path: `${ablage}/plaetze-${wahl.dist}.png` });
  },
  /** D869: Der Bursche läuft bis zu den Spuren mit. */
  async geleit() {
    const weg = STUECK.geleit!.weg.map(m), s = await lade(stand(.4, [weg[0][0] + 2, weg[0][1] + 2], kennt('mulde-zugesagt'),
      { auftraege: { [STUECK.auftrag.id]: 'angenommen' } }), 'stueck=1');
    await mitgehen(s, 'dorf-bursche', weg, 'geleit', 14);
  },
  /** D870: Die Magd geht am Morgen neben dem Spieler her. */
  async nebenher() {
    const s = await lade(stand(1.27, AM_BACH, kennt('mulde-zugesagt', 'wolf-tot', 'eimer-oben'), { fragmente: ['eimer-am-becken'],
      besiegt: [STUECK.wolf.id], auftraege: { [STUECK.auftrag.id]: 'abgeholt' } }), 'stueck=1');
    await sprichAn(s); assert.equal(await hoere(s, 'Tragen'), 'morgen-oben');
    assert.equal(await hoere(s), 'morgen-tragen'); await s.keyboard.press('Escape'); await dialogVon(s).waitFor({ state: 'hidden' });
    await mitgehen(s, FIGUR, MAGD.geleit!.weg.map(m), 'nebenher', 4);
  },
  /** Bildzeit mit und ohne Schalter, gleiche Stelle, gleiche Blickrichtung, abwechselnd. */
  async bildzeit() {
    const werte: Record<string, number[]> = { aus: [], an: [] };
    for (const art of ['aus', 'an', 'aus', 'an']) {
      const s = await lade(stand(.27, [-52, 8], kennt()), art === 'an' ? wahl.schalter! : 'bewohner=0');
      await s.waitForTimeout(9000);
      const z: number[] = await s.evaluate(() => new Promise(ok => { const t: number[] = []; let v = performance.now();
        const f = (n: number) => { t.push(n - v); v = n; if (t.length < 900) requestAnimationFrame(f); else ok(t.slice(1)); }; requestAnimationFrame(f); }));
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
