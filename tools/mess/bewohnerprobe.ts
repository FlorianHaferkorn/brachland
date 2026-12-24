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
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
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
  schalter: { type: 'string', default: 'bewohner=1' }, sekunden: { type: 'string', default: '270' },
  /** Nur diese Bewohner, für Fälle mit langem Weg (`bohlen`). */ wer: { type: 'string', default: '' } } });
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
const MESSEN = wahl.fall === 'bildzeit';
const browser = await chromium.launch(MESSEN ? { headless: false, channel: 'chrome' }
  : { args: ['--disable-background-networking', '--use-angle=metal', '--enable-gpu-rasterization', '--ignore-gpu-blocklist'] });
const protokoll: string[] = [];
const melde = (...t: unknown[]) => { const z = t.map(x => typeof x === 'string' ? x : JSON.stringify(x)).join(' '); protokoll.push(z); console.log(z); };

async function lade(s: Spielstand, schalter = wahl.schalter!): Promise<Page> {
  const kontext = await browser.newContext({ ...(MESSEN ? { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 } : { viewport: { width: 1280, height: 720 } }), storageState: { cookies: [], origins: [{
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
/** Ein kurzer Schritt stellt die Figur in Blickrichtung der Kamera. Erst danach stimmt der Anfangsblick des Fahrers. */
async function richteAus(s: Page): Promise<{ hier: [number, number]; blick: number }> {
  await s.keyboard.down('w'); await s.waitForTimeout(350); await s.keyboard.up('w'); await s.waitForTimeout(500);
  const p = await wo(s);
  return { hier: [p.x, p.z], blick: p.gier };
}
/** Läuft den Weg mit der Tastatur ab und liest dabei mit, wie weit die Figur entfernt ist und was sie sagt. */
async function mitgehen(s: Page, wer: string, weg: [number, number][], bild: string, hoechstens: number) {
  // Nach einem Gespräch steht die Kamera anders als die Figur.
  const { hier, blick } = await richteAus(s), punkte = [hier, ...weg.filter(w => Math.hypot(w[0] - hier[0], w[1] - hier[1]) > 4)];
  const gesagt: string[] = [], ab: number[] = [];
  let fertig = false;
  const lauf = laufeBrowserSpielweg(s, { blick, punkte }, { zeitlimitMs: 90_000, abweichungM: 5,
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
    for (const [n, d] of Object.entries(nah)) assert(n.includes('bursche') ? d > 5 && d < 7 : d < 2.4, `${n} ${d}`); // D1202: Der Bursche bleibt am anderen Ufer.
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
  /** D878: Alte und Bursche gehen abends zum Unterstand, sind nachts fort und nicht anzusprechen und morgens wieder da. */
  async abend() {
    const mehr = { gereinigt: [STUECK.wolf.id], fragmente: ['eimer-am-becken'], auftraege: { [STUECK.auftrag.id]: 'angenommen' as const } };
    const wer = ['dorf-alte', 'dorf-bursche'], tuer = m([47.732272, 12.081412]);
    const verfolge = async (s: Page, sekunden: number, bis: (l: any[]) => boolean, bild: string) => {
      let vor: any[] = await Promise.all(wer.map(n => lage(s, n))), sprung = 0;
      for (let i = 0; i < sekunden * 2 && !bis(vor); i++) {
        await s.waitForTimeout(500);
        const l = await Promise.all(wer.map(n => lage(s, n)));
        l.forEach((x: any, k) => { if (x.sichtbar && vor[k].sichtbar) sprung = Math.max(sprung, Math.hypot(x.x - vor[k].x, x.z - vor[k].z)); });
        if (i % 30 === 0) melde(bild, l);
        if (i === 30) await s.screenshot({ path: `${ablage}/${bild}.png` });
        vor = l;
      }
      melde(bild, 'zuletzt', vor, 'größter Schritt je 0,5 s', sprung.toFixed(2));
      assert(bis(vor) && sprung < 2, bild);
      return vor;
    };
    const ab = await lade(stand(.835, [-30, 40], kennt('mulde-zugesagt'), mehr), 'stueck=1&tierfein=1');
    const weg = await verfolge(ab, 180, l => l.every(x => !x.sichtbar), 'leute-abend');
    for (const x of weg) assert(Math.hypot(x.x - tuer[0], x.z - tuer[1]) < 3, 'nicht an der Tür verschwunden');
    await ab.context().close();
    const nacht = await lade(stand(.98, [tuer[0] + 1, tuer[1] - 1.5], NEUES_GEDAECHTNIS, mehr), 'stueck=1&tierfein=1');
    await nacht.waitForTimeout(1500);
    assert.equal(await nacht.evaluate(() => document.querySelector('[data-ort]')?.getAttribute('data-ort')), FIGUR, 'nur die Magd spricht an der Tür');
  },
  async frueh() {
    const s = await lade(stand(1.165, [-30, 40], kennt('mulde-zugesagt', 'wolf-rein'), { gereinigt: [STUECK.wolf.id], fragmente: ['eimer-am-becken'],
      auftraege: { [STUECK.auftrag.id]: 'abgeholt' } }), 'stueck=1&tierfein=1');
    const ziel: Record<string, [number, number]> = { 'dorf-alte': [-56, 20], 'dorf-bursche': [-74, 11] };
    const da = async () => Promise.all(Object.entries(ziel).map(async ([n, z]) => { const l = (await lage(s, n))!; return { n, ...l, fehlt: +Math.hypot(l.x - z[0], l.z - z[1]).toFixed(1) }; }));
    assert((await da()).every(x => !x.sichtbar), 'vor Sonnenaufgang im Haus');
    let l = await da();
    for (let i = 0; i < 200 && !l.every(x => x.sichtbar && x.fehlt < 1.6); i++) {
      await s.waitForTimeout(1000); l = await da();
      if (i % 20 === 0) melde(l);
      if (i === 40) await s.screenshot({ path: ablage + '/leute-frueh.png' });
    }
    melde('am Bach', l); assert(l.every(x => x.sichtbar && x.fehlt < 1.6));
  },
  /** D735: Jenseits von 800 m ruhen die Leute. Beim Näherkommen stehen sie da, wo sie ohne die Ruhe auch stünden, auch über den Abend. */
  async fern() {
    const mulde = m(STUECK.wolf.mulde.ort), wer = [FIGUR, 'dorf-alte', 'dorf-bursche'];
    // Der Wolf ist noch nicht entschieden: Sonst stellen sich die Leute beim Weggehen um, und nah und fern wären zwei Lagen.
    const mehr = { auftraege: { [STUECK.auftrag.id]: 'angenommen' as const } };
    /** Fußpunkt, Knochen und Zustand, wie sie wirklich gezeichnet werden. */
    const bild = (s: Page) => s.evaluate((namen: string[]) => namen.map(n => {
      const g = (window as any).__szene.getObjectByName('bewohner:' + n), e = g.matrixWorld.elements;
      let kopf: number[] | null = null;
      g.traverse((o: any) => { if (!kopf && o.isBone && /head|kopf/i.test(o.name)) kopf = [12, 13, 14].map(k => +o.matrixWorld.elements[k].toFixed(1)); });
      return { n, da: g.visible, fuss: [12, 13, 14].map(k => +e[k].toFixed(1)), kopf };
    }), wer);
    for (const [name, uhr] of [['mittag', .42], ['abend', .84]] as [string, number][]) {
      const s = await lade(stand(uhr, [mulde[0] + 3, mulde[1] + 3], kennt('mulde-zugesagt'), mehr), 'stueck=1&tierfein=1');
      await s.waitForTimeout(6000);
      melde(name, 'aus der Ferne', await bild(s));
      await s.evaluate(([x, y, z]: number[]) => {
        const o = (window as any).__szene.children.find((k: any) => k.type === 'Object3D' && k.visible && Number.isFinite(k.children[0]?.rotation.y));
        o.position.set(x, y, z);
      }, [-62, 212, 30]);
      await s.waitForTimeout(1500);
      const nun = await bild(s), uhrzeit = await s.evaluate(() => performance.now() / 1000);
      await s.screenshot({ path: `${ablage}/fern-${name}.png` });
      // Dieselbe Uhrzeit, gleich nahe geladen. Die Uhr läuft ab dem Laden, hier wie dort rund acht Sekunden.
      const nah = await lade(stand(uhr, [-62, 30], kennt('mulde-zugesagt'), mehr), 'stueck=1&tierfein=1');
      await nah.waitForFunction((t: number) => performance.now() / 1000 >= t, uhrzeit);
      const soll = await bild(nah);
      melde(name, 'nach dem Näherkommen', nun); melde(name, 'gleich nahe geladen', soll);
      nun.forEach((x: any, i: number) => {
        assert.equal(x.da, soll[i].da, x.n + ' sichtbar');
        if (!x.da) return;
        const d = Math.hypot(x.fuss[0] - soll[i].fuss[0], x.fuss[2] - soll[i].fuss[2]);
        assert(d < 6 && Math.abs(x.fuss[1] - soll[i].fuss[1]) < 1.5, `${x.n} steht ${d.toFixed(1)} m daneben`);
        const hoch = x.kopf && x.kopf[1] - x.fuss[1];
        assert(!x.kopf || (hoch > .5 && hoch < 2.2 && Math.hypot(x.kopf[0] - x.fuss[0], x.kopf[2] - x.fuss[2]) < 1), x.n + ' Knochen nicht nachgezogen');
      });
      await nah.context().close(); await s.context().close();
    }
  },
  /** Klemmt jemand an der Mauer der Felsmulde fest (D944)? Gleiche Strecke wie `stueck-mulde` in `strecken.mjs`, dazu die enge Kerbe. */
  async mauer() {
    const alle = readdirSync('content/fragmente').filter(f => f.endsWith('.json')).flatMap(f => { const d = JSON.parse(readFileSync('content/fragmente/' + f, 'utf8')); return (Array.isArray(d) ? d : d.fragmente ?? [d]).map((e: any) => e.id).filter(Boolean); });
    const zustand = (s: Page) => s.evaluate(() => {
      const o = (window as any).__szene.children.find((k: any) => k.type === 'Object3D' && k.visible && Number.isFinite(k.children[0]?.rotation.y));
      const zeig = (q: string) => [...document.querySelectorAll(q)].filter(e => e.getClientRects().length).map(e => (e.getAttribute('aria-label') ?? e.textContent ?? '').trim().slice(0, 60));
      return { x: +o.position.x.toFixed(2), y: +o.position.y.toFixed(2), z: +o.position.z.toFixed(2), kampf: zeig('[data-kampf]').length, fenster: zeig('[role="dialog"]:not([inert] *), [role="alertdialog"]:not([inert] *)') };
    });
    const punkte: [number, number][] = [[-763, 585], [-801, 585], [-811, 595]];
    let fest = 0, laeufe = 0;
    for (const schalter of ['bewohner=1', 'stueck=1&tierfein=1']) {
      const s = await lade(stand(.42, punkte[0], NEUES_GEDAECHTNIS, { fragmente: alle }), schalter);
      const { hier, blick } = await richteAus(s);
      await s.evaluate(() => {
        const w = window as any, o = w.__szene.children.find((k: any) => k.type === 'Object3D' && k.visible && Number.isFinite(k.children[0]?.rotation.y));
        w.__spur = []; const f = (t: number) => { w.__spur.push([t, o.position.x, o.position.z, document.querySelector('[role="dialog"]:not([inert] *)') ? 1 : 0]); requestAnimationFrame(f); }; requestAnimationFrame(f);
      });
      const r: any = await laufeBrowserSpielweg(s, { punkte: [hier, ...punkte.slice(1)], blick }, { zeitlimitMs: 25_000, pausenlimitMs: 6000,
        beiPause: async () => { await s.waitForTimeout(500); await s.keyboard.press('Escape'); } });
      // Wo geht es am langsamsten? Der Streckenfahrer nennt weniger als 1,35 m in 0,9 s ein Stehenbleiben.
      const spur: [number, number, number, number][] = await s.evaluate(() => (window as any).__spur);
      let langsam = [9, 0, 0];
      for (let i = 0, j = 0; i < spur.length; i++) {
        while (j < spur.length && spur[j][0] - spur[i][0] < 900) j++;
        if (j === spur.length || spur.slice(i, j).some(q => q[3])) continue;
        const w = Math.hypot(spur[j][1] - spur[i][1], spur[j][2] - spur[i][2]);
        if (spur[i][1] < -765 && spur[i][1] > -800 && w < langsam[0]) langsam = [w, spur[i][1], spur[i][2]];
      }
      melde('  langsamste 0,9 s zwischen x -765 und -800:', langsam.map(q => +q.toFixed(2)));
      laeufe++;
      const z = await zustand(s);
      melde('Lauf', schalter, r.fertig ? 'fertig' : r.fehler, z, 'Pausen', r.pausen?.length ?? 0);
      if (!r.fertig) {
        await s.screenshot({ path: `${ablage}/mauer-${laeufe}.png` });
        // Kommt sie aus eigener Kraft weg? Vier Richtungen je 1,2 s.
        const wege: number[] = [];
        for (const t of ['s', 'a', 'd', 'w']) { const v = await zustand(s); await s.keyboard.down(t); await s.waitForTimeout(1200); await s.keyboard.up(t); const n = await zustand(s); wege.push(+Math.hypot(n.x - v.x, n.z - v.z).toFixed(1)); }
        melde('  zurück, links, rechts, vor (m)', wege, await zustand(s));
        if (Math.max(...wege) < 1) fest++;
      }
      await s.context().close();
    }
    // Genau die Linie des Streckenfahrers: Blick nach Westen, z fest, W gehalten, ohne nachzulenken.
    for (const z of [585]) {
      const s = await lade(stand(.42, [-783, z]), `bewohner=0&absetzen=-783,${z},90`); await s.waitForTimeout(3000);
      await s.evaluate(() => { const w = window as any, o = w.__szene.children.find((k: any) => k.type === 'Object3D' && k.visible && Number.isFinite(k.children[0]?.rotation.y));
        w.__spur = []; const f = (t: number) => { w.__spur.push([t, o.position.x, o.position.y, o.position.z]); requestAnimationFrame(f); }; requestAnimationFrame(f); });
      await s.keyboard.down('w'); await s.waitForTimeout(7000); await s.keyboard.up('w');
      const spur: number[][] = await s.evaluate(() => (window as any).__spur), takt = spur.filter((q, i) => i && Math.floor(q[0] / 200) !== Math.floor(spur[i - 1][0] / 200));
      melde('Gerade nach Westen, z', z, 'je 0,2 s x/y:', takt.map(q => q[1].toFixed(2) + '/' + q[2].toFixed(2)).join(' '));
      melde('  am Ende', spur.at(-1)!.slice(1).map(q => +q.toFixed(2)), 'steilste 0,2 s', Math.max(...takt.slice(1).map((q, i) => (q[2] - takt[i][2]) / Math.max(.01, Math.hypot(q[1] - takt[i][1], q[3] - takt[i][3])))).toFixed(2));
      await s.screenshot({ path: `${ablage}/linie-${z}.png` }); await s.context().close();
    }
    for (const ort of [[-789.5, 585], [-790.79, 588.47]] as [number, number][]) {
      const s = await lade(stand(.42, ort, NEUES_GEDAECHTNIS, { fragmente: alle }), 'bewohner=1'), wege: number[] = [];
      for (const t of ['w', 's', 'a', 'd']) { const v = await zustand(s); await s.keyboard.down(t); await s.waitForTimeout(1200); await s.keyboard.up(t); const n = await zustand(s); wege.push(+Math.hypot(n.x - v.x, n.z - v.z).toFixed(1)); }
      melde('Start', ort, 'vor, zurück, links, rechts (m)', wege, await zustand(s));
      if (Math.max(...wege) < 1) fest++;
      await s.context().close();
    }
    assert.equal(fest, 0, 'aus eigener Kraft nicht wegzukommen');
  },
  /**
   * D1080: Gehen Magd, Alte und Bursche über die Bohlen und nicht daneben? Jedes Bild: seitlicher Abstand von der Mitte des
   * Stegs und Höhe des Fußpunkts über seiner Oberseite. Dazu der ganze Heimweg mit den eigenen Modellen (`?heldfein=1`, D929).
   */
  async bohlen() {
    const { STEG } = await import('../../src/world/bachsteg.js');
    for (const [wer, uhr] of [['dorf-magd', .84], ['dorf-alte', .788], ['dorf-bursche', .848]] as [string, number][]) {
      if (wahl.wer && !wahl.wer.split(',').includes(wer)) continue;
      // Mit Vorlauf: Magd und Alte sind wenige Sekunden nach dem Aufbruch über dem Wasser. Alte und Bursche gehen von ihren Plätzen am Bach los, solange der Wolf nicht entschieden ist.
      const s = await lade(stand(uhr, [STEG.x + 5, STEG.z + 5], kennt('mulde-zugesagt'), { auftraege: { [STUECK.auftrag.id]: 'angenommen' } }), 'stueck=1&tierfein=1&heldfein=1');
      await s.evaluate(({ wer, STEG }: any) => {
        const w = window as any, g = w.__szene.getObjectByName('bewohner:' + wer), l: number[][] = w.__steg = [];
        let vor: number[] | null = null; w.__sprung = 0; w.__zeit = performance.now();
        const f = () => {
          const e = g.matrixWorld.elements, x = e[12] - STEG.x, z = e[14] - STEG.z, laengs = x * STEG.dx + z * STEG.dz, quer = x * STEG.dz - z * STEG.dx, t = performance.now();
          if (g.visible && Math.abs(laengs) < STEG.lang / 2 + .6 && Math.abs(quer) < 4) l.push([laengs, quer, e[13], t]);
          if (g.visible && vor) w.__sprung = Math.max(w.__sprung, Math.hypot(e[12] - vor[0], e[14] - vor[1]) - 3 * (t - vor[2]) / 1000);
          vor = g.visible ? [e[12], e[14], t] : null; w.__da = g.visible; requestAnimationFrame(f);
        }; f();
      }, { wer, STEG });
      let bild = false;
      for (let i = 0; i < 760; i++) {
        await s.waitForTimeout(250);
        const [mitten, da, n] = await s.evaluate((lang: number) => { const w = window as any, x = w.__steg.at(-1); return [!!x && Math.abs(x[0]) < lang / 3, w.__da, w.__steg.length]; }, STEG.lang) as [boolean, boolean, number];
        if (mitten && !bild) { bild = true; await s.screenshot({ path: `${ablage}/bohlen-${wer}.png` }); }
        if (n && !da) break;
      }
      const { l, sprung, ende } = await s.evaluate((n: string) => { const w = window as any, e = w.__szene.getObjectByName('bewohner:' + n).matrixWorld.elements; return { l: w.__steg, sprung: w.__sprung, ende: [w.__da, e[12], e[14]] }; }, wer) as { l: number[][]; sprung: number; ende: [boolean, number, number] };
      const drauf = l.filter(x => Math.abs(x[0]) < STEG.lang / 2);
      assert(drauf.length > 5, wer + ' war nie auf Höhe der Bohlen');
      const quer = drauf.map(x => Math.abs(x[1])), hoch = drauf.map(x => x[2]);
      melde(wer, 'Bilder', drauf.length, 'seitlich höchstens', Math.max(...quer).toFixed(2), 'm (halbe Breite', (STEG.breit + STEG.fuge / 2).toFixed(2) + ')', 'Fußhöhe', Math.min(...hoch).toFixed(2), 'bis', Math.max(...hoch).toFixed(2),
        'größter Sprung über 3 m/s hinaus', sprung.toFixed(2), 'Ende', ende.map(x => typeof x === 'number' ? +x.toFixed(1) : x));
      assert(Math.max(...quer) < STEG.breit + STEG.fuge / 2, wer + ' geht neben den Bohlen');
      assert(!ende[0] && Math.hypot(ende[1] + 6.5, ende[2] - 81) < 3, wer + ' verschwindet nicht an der Tür');
      await s.context().close();
    }
  },
  /** Bildpaar D878: derselbe Abend am Bach, `--dist` entscheidet über vorher oder nachher. */
  async bildpaar() {
    const s = await lade(stand(.9, [-66, 36], kennt('mulde-zugesagt', 'wolf-rein'), { gereinigt: [STUECK.wolf.id], fragmente: ['eimer-am-becken'],
      auftraege: { [STUECK.auftrag.id]: 'abgeholt' } }), 'stueck=1&tierfein=1');
    await s.waitForTimeout(9000);
    mkdirSync('.cache/bilder/D878', { recursive: true });
    await s.screenshot({ path: `.cache/bilder/D878/${wahl.dist === 'dist' ? 'nachher' : 'vorher'}.png` });
    for (const n of [FIGUR, 'dorf-alte', 'dorf-bursche']) melde(n, await lage(s, n));
  },
  /**
   * Der Wolf geht verloren (D873). Nachgestellt, indem die Figur versetzt wird; alles andere rechnet das Spiel. `ungesehen`: Sein
   * Platz ist nicht im Bild, er sitzt sofort dort. `im Bild`: Sie schaut auf den leeren Platz, er muss gelaufen kommen.
   */
  async verloren() {
    const mulde = m(STUECK.wolf.mulde.ort), bach = m(STUECK.wolf.bach.ort);
    for (const name of ['ungesehen', 'im Bild']) {
      const s = await lade(stand(.4, [mulde[0] + 3, mulde[1] + 3], kennt('mulde-zugesagt'), { gereinigt: [STUECK.wolf.id], fragmente: ['eimer-am-becken'],
        auftraege: { [STUECK.auftrag.id]: 'angenommen' }, eimer: { wo: 'hand', fuellung: .7 } }), 'stueck=1&tierfein=1');
      await s.waitForTimeout(3000);
      await s.evaluate(async ({ bach, vorne }: { bach: number[]; vorne: boolean }) => {
        const w = window as any, wurzel = w.__szene, o = wurzel.children.find((k: any) => k.type === 'Object3D' && k.visible && Number.isFinite(k.children[0]?.rotation.y));
        const kamera: any = await new Promise(ok => { const alt = wurzel.onBeforeRender;
          wurzel.onBeforeRender = (_r: any, _s: any, k: any) => { if (k.isPerspectiveCamera) { wurzel.onBeforeRender = alt; ok(k); } }; });
        const wolf = () => { let e: number[] | null = null; wurzel.traverseVisible((k: any) => { if (!e && /wolf/i.test(k.name)) e = [k.matrixWorld.elements[12], k.matrixWorld.elements[13], k.matrixWorld.elements[14]]; }); return e as number[] | null; };
        const sicht = o.position.clone(), imBild = ([x, y, z]: number[]) => { sicht.set(x, y + .6, z).project(kamera); return sicht.z < 1 && Math.abs(sicht.x) < 1 && Math.abs(sicht.y) < 1; };
        const e = kamera.matrixWorld.elements, l = Math.hypot(e[8], e[10]), vor = [-e[8] / l, -e[10] / l], bilder = (n: number) => new Promise<void>(ok => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : ok()); f(); });
        // Erst den Wolf vor sie, damit er beim Versetzen im Bild ist: Vor ihren Augen verschwindet er nicht.
        const w0 = wolf()!;
        if (vorne) { o.position.x = w0[0] - vor[0] * 12; o.position.z = w0[2] - vor[1] * 12; await bilder(4); w.__vorher = imBild(wolf()!); }
        const seite = vorne ? -1 : 1;
        o.position.set(bach[0] + seite * vor[0] * 12, 212, bach[1] + seite * vor[1] * 12);
        w.__wolf = []; const t0 = performance.now();
        w.__takt = setInterval(() => { const x = wolf(); w.__wolf.push([+((performance.now() - t0) / 1000).toFixed(1), x && +x[0].toFixed(1), x && +x[2].toFixed(1), !!x && imBild(x)]); }, 250);
      }, { bach, vorne: name === 'im Bild' });
      await s.waitForTimeout(1500); await s.screenshot({ path: `${ablage}/verloren-${name.replace(' ', '-')}-0.png` });
      await s.waitForTimeout(22_000); await s.screenshot({ path: `${ablage}/verloren-${name.replace(' ', '-')}-1.png` });
      const spur = (await s.evaluate(() => (window as any).__wolf) as [number, number | null, number | null, boolean][]).filter(x => x[1] !== null) as [number, number, number, boolean][];
      melde(name, spur.filter((_, i) => i < 6 || i % 8 === 0));
      const fern = (x: [number, number, number, boolean]) => Math.hypot(x[1] - bach[0], x[2] - bach[1]);
      assert(spur.length && fern(spur.at(-1)!) < 1.5, 'er kommt nicht an');
      if (name === 'ungesehen') assert(fern(spur[1]) < 1.5, 'er sitzt nicht gleich dort');
      else {
        assert(await s.evaluate(() => (window as any).__vorher), 'der Wolf war beim Versetzen nicht im Bild, der Fall prüft nichts');
        const am = spur.filter(x => Math.hypot(x[1] - bach[0], x[2] - bach[1]) < 80);
        assert(am.filter(x => fern(x) > 3).length > 8, 'er kommt gelaufen und steht nicht plötzlich da');
        assert(!am[0][3] || fern(am[0]) > 10, 'er erscheint vor ihren Augen');
        for (let i = 1; i < am.length; i++) assert(Math.hypot(am[i][1] - am[i - 1][1], am[i][2] - am[i - 1][2]) < 3, 'Sprung bei ' + am[i][0]);
      }
      await s.context().close();
    }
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
  /**
   * Bildzeit am Bach nach D1061: Chrome im sichtbaren Fenster mit Bildschirmtakt, es zählt das Mittel. Auf die Leute zu und dann
   * vor ihnen stehen, unter `klartag`. `ohne`: kein Bewohner; `leute`: das Stück; `wolf`: dazu der gereinigte Wolf, alle bei ihm.
   */
  async bildzeit() {
    // @ts-expect-error Reines JavaScript.
    const { strom, stromText } = await import('./pw.mjs');
    const alle = { fragmente: ['eimer-am-becken'], auftraege: { [STUECK.auftrag.id]: 'angenommen' as const } };
    const arten: Record<string, [string, Partial<Spielstand>]> = { ohne: ['bewohner=0', { fragmente: alle.fragmente }], leute: ['stueck=1&tierfein=1', alle],
      wolf: ['stueck=1&tierfein=1', { ...alle, gereinigt: [STUECK.wolf.id] }] };
    const punkte: [number, number][] = [[-108, 67], [-90, 52], [-72, 38]], namen = Object.keys(arten), summe: Record<string, number[]> = {};
    for (const art of [...namen, ...namen.reverse()]) {
      const [schalter, mehr] = arten[art], s = await lade(stand(.42, punkte[0], kennt('mulde-zugesagt'), mehr), schalter + '&stimmung=klartag');
      await s.bringToFront(); await s.waitForTimeout(12_000);
      await s.evaluate(() => { const w = window as any; w.__verdeckt = document.hidden; document.addEventListener('visibilitychange', () => { w.__verdeckt = true; });
        w.__t = []; const f = (n: number) => { w.__t.push(n); requestAnimationFrame(f); }; requestAnimationFrame(f); });
      const zeiten = async () => { const t: number[] = await s.evaluate(() => (window as any).__t.splice(0)), d = t.slice(1).map((x, i) => x - t[i]).sort((a, b) => a - b); return [d.reduce((a, b) => a + b, 0) / d.length, d[Math.floor(d.length * .95)]]; };
      const { hier, blick } = await richteAus(s);
      const r: any = await laufeBrowserSpielweg(s, { punkte: [hier, ...punkte.slice(1)], blick }, { zeitlimitMs: 40_000, pausenlimitMs: 6000 });
      const gang = await zeiten(); await s.waitForTimeout(8000); const steht = await zeiten();
      assert(!await s.evaluate(() => (window as any).__verdeckt), 'Fenster verdeckt, Lauf ungültig');
      melde('Bildzeit', art, r.fertig ? '' : JSON.stringify(r.fehler), 'im Gang Mittel', gang[0].toFixed(1), 'ms, 95 %', gang[1].toFixed(1), '| im Stand', steht[0].toFixed(1), 'ms, 95 %', steht[1].toFixed(1), '|', stromText(strom()));
      (summe[art] ??= []).push(gang[0], steht[0]);
      if (summe[art].length === 2) await s.screenshot({ path: `${ablage}/bildzeit-${art}.png` });
      await s.context().close();
    }
    melde('Mittel Gang/Stand je Lauf', summe);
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
