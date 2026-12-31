/**
 * Durchgang im Browser vom Spielbeginn bis zu jedem der drei Enden (D1104).
 *
 *     npx vite build --outDir .cache/dist-lauf --emptyOutDir
 *     node --import tsx tools/mess/endendurchgang.ts [--ende vollenden] [--ab 1] [--weiter] [--questsprache] [--gpu] [--dist .cache/dist-lauf]
 *
 * Echt bedient werden: Figurwahl, Gespräche, Fundstücke, Reinigen am Regentenort, Speichern und Laden, Entscheidung und
 * Abspann. Übersprungen werden Wege, Kämpfe und die Reise zwischen den Karten: Die Figur wird versetzt, ein Kampfausgang
 * steht zu Beginn einer Region im Spielstand. Es sagt also nichts über Wege (`kapitelreise.ts`, Wegtests), Kämpfe,
 * Aussehen oder Bildrate. Läuft ohne Grafikkarte. Kein Teil von `make check`: Es braucht einen Bau und einen Browser.
 *
 * Je Ende drei Etappen, eine je Karte, jede in einem eigenen Prozess (`ladeGehwelt` verträgt nur eine Karte). Jede beginnt
 * mit dem gespeicherten Stand der vorigen; `--ab 1` setzt nach der ersten Karte fort,
 * `--weiter` zusätzlich nach dem letzten geschafften Schritt. `--questsprache` spielt die neue Fassung (D1726), `--gpu` nutzt die Grafikkarte. Ablage: `.cache/endendurchgang/<ende>/`.
 */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { parseArgs } from 'node:util';
import { Bewohner, Enden, Gespraech, Region, questfassung, type Gespraechsfolge } from '../../src/data/schema.js';
import { aufenthalt, ablaufVon, baueFahrplan } from '../../src/bewohner/tageslauf.js';
import type { Augenblick } from '../../src/bewohner/bedingungen.js';
import { TAG_SEKUNDEN } from '../../src/bewohner/uhr.js';
import { endenImAschefeld, endenlage } from '../../src/spiel/enden.js';
import { masseAus } from '../../src/spiel/reviere.js';
import { schluessel, verpacke } from '../../src/spiel/speicherformat.js';
import type { Spielstand } from '../../src/spiel/spielstand.js';
// @ts-expect-error Die Fahrer sind reines JavaScript.
import { bereitstellen, liesFassungen } from './spielabnahme.mjs';
// @ts-expect-error ebenso
import { playwright } from './pw.mjs';
import { ladeGehwelt } from './wegsuche.js';

type Punkt = readonly [number, number];
type Tat = 'annehmen' | 'abschliessen';
type Schritt = { wer: string; ziele: [Tat, string][] } | { fund: string } | { reinige: string } | { ende: 'zurueckdrehen' | 'uebernehmen' | 'vollenden' };
interface Etappe { region: string; /** Kampfausgänge, die schon feststehen. */ kaempfe?: Partial<Record<'besiegt' | 'gereinigt' | 'regenten', string[]>>; schritte: Schritt[] }

const nimm = (wer: string, id: string): Schritt => ({ wer, ziele: [['annehmen', id]] });
const bring = (wer: string, id: string, dann?: string): Schritt => ({ wer, ziele: [['abschliessen', id], ...(dann ? [['annehmen', dann] as [Tat, string]] : [])] });
/** Das Ziel des Folgeauftrags ist schon erreicht: Das Gespräch nimmt ihn an und zahlt ihn gleich aus. */
const bringUndGleich = (wer: string, id: string, dann: string): Schritt => ({ wer, ziele: [['abschliessen', id], ['annehmen', dann], ['abschliessen', dann]] });
const sieg = (r: string) => ({ besiegt: ['regent:' + r], regenten: [r] });

const WEGE: Record<string, Etappe[]> = {
  zurueckdrehen: [
    { region: 'oental', kaempfe: sieg('flussvater'), schritte: [
      nimm('dorf-wirt', 'was-der-tresen-weiss'), { fund: 'absetzbecken' }, bring('dorf-wirt', 'was-der-tresen-weiss', 'die-letzte-kerbe'),
      { fund: 'pegellatte' }, bring('dorf-wirt', 'die-letzte-kerbe'),
      nimm('werk-schichtbuch', 'das-stehende-wasser'), { fund: 'stauwehr' }, bringUndGleich('werk-schichtbuch', 'das-stehende-wasser', 'was-im-stau-liegt')] },
    { region: 'fahlmoos', kaempfe: sieg('brutmutter'), schritte: [
      nimm('moosrain-grabenmeister', 'der-graben-zieht-nicht'), { fund: 'schoepfwerk' }, bringUndGleich('moosrain-grabenmeister', 'der-graben-zieht-nicht', 'trocken-bis-zum-fruehjahr')] },
    { region: 'aschefeld', kaempfe: sieg('werksleib'), schritte: [
      nimm('kieswerk-kranfuehrerin', 'kies-ohne-rechnung'), { fund: 'wiegezettel' }, bringUndGleich('kieswerk-kranfuehrerin', 'kies-ohne-rechnung', 'der-baut-an'),
      { ende: 'zurueckdrehen' }] },
  ],
  uebernehmen: [
    { region: 'oental', kaempfe: sieg('flussvater'), schritte: [
      nimm('dorf-foerster', 'bis-zur-kante'), { fund: 'felsband' }, bring('dorf-foerster', 'bis-zur-kante')] },
    { region: 'fahlmoos', kaempfe: sieg('brutmutter'), schritte: [
      nimm('filzenkontor-schreiberin', 'die-zweite-anlage'), { fund: 'brutkasten-zwei' }, bringUndGleich('filzenkontor-schreiberin', 'die-zweite-anlage', 'ein-haken-hinter-drei')] },
    { region: 'aschefeld', kaempfe: sieg('werksleib'), schritte: [
      nimm('werkstor-pfoertnerin', 'ohne-abmeldung'), { fund: 'stechuhr' }, bring('werkstor-pfoertnerin', 'ohne-abmeldung', 'fassung-null'),
      { fund: 'stammkarte' }, bringUndGleich('werkstor-pfoertnerin', 'fassung-null', 'jemand-muss-unterschreiben'), { ende: 'uebernehmen' }] },
  ],
  vollenden: [
    { region: 'oental', schritte: [
      nimm('dorf-magd', 'nach-vorher-schmecken'), { fund: 'saatkammer' }, bring('dorf-magd', 'nach-vorher-schmecken'),
      nimm('dorf-wirt', 'was-der-tresen-weiss'), { fund: 'absetzbecken' }, bring('dorf-wirt', 'was-der-tresen-weiss'),
      nimm('steinbruch-wart', 'was-noch-drin-liegt'), { fund: 'stollenmund' }, bring('steinbruch-wart', 'was-noch-drin-liegt', 'was-am-stollen-steht'),
      { fund: 'oberstollen' }, bring('steinbruch-wart', 'was-am-stollen-steht'), { reinige: 'flussvater' }] },
    { region: 'fahlmoos', kaempfe: { gereinigt: ['myzelmolch:9001', 'myzelmolch:9002'] }, schritte: [
      nimm('torfhuette-stecherin', 'die-karte-hinter-glas'), { fund: 'diensthuette-hochrunst' },
      // Beide Molche sind schon gereinigt. Dann nimmt sie den Zwischenauftrag im selben Gespräch an und zahlt ihn aus.
      { wer: 'torfhuette-stecherin', ziele: [['abschliessen', 'die-karte-hinter-glas'], ['annehmen', 'ein-gelege-ohne-fahl'],
        ['abschliessen', 'ein-gelege-ohne-fahl'], ['annehmen', 'was-unter-dem-torf-bruetet']] },
      nimm('kranichrain-stille', 'was-schon-geschluepft-ist'), { fund: 'leere-schalen' }, bring('kranichrain-stille', 'was-schon-geschluepft-ist', 'wer-zurueckkommt'),
      { reinige: 'brutmutter' }, bring('kranichrain-stille', 'wer-zurueckkommt'), bringUndGleich('torfhuette-stecherin', 'was-unter-dem-torf-bruetet', 'wenn-die-brutwaerme-nachlaesst')] },
    { region: 'aschefeld', schritte: [
      nimm('gleis-heizer', 'das-kesselbuch'), { fund: 'kesselbuch' }, bring('gleis-heizer', 'das-kesselbuch', 'wo-der-dachs-war'),
      { fund: 'dachsbau' }, bring('gleis-heizer', 'wo-der-dachs-war', 'feuer-aus'),
      nimm('werkstor-pfoertnerin', 'ohne-abmeldung'), { fund: 'stechuhr' }, bring('werkstor-pfoertnerin', 'ohne-abmeldung', 'fassung-null'),
      { fund: 'stammkarte' }, bring('werkstor-pfoertnerin', 'fassung-null'), { reinige: 'werksleib' },
      bringUndGleich('gleis-heizer', 'feuer-aus', 'kalter-ofen'),
      nimm('kirche-kuester', 'die-elfte-zeile'), { fund: 'sterbebuch' }, bringUndGleich('kirche-kuester', 'die-elfte-zeile', 'einmal-laeuten'), { ende: 'vollenden' }] },
  ],
};

const ENDEN_IDS = ['zurueckdrehen', 'uebernehmen', 'vollenden'] as const;
const { values: wahl } = parseArgs({ options: { ende: { type: 'string' }, etappe: { type: 'string' }, ab: { type: 'string', default: '0' }, weiter: { type: 'boolean', default: false }, questsprache: { type: 'boolean', default: false }, gpu: { type: 'boolean', default: false }, dist: { type: 'string', default: '.cache/dist-lauf' } } });
const lies = (p: string) => questfassung(JSON.parse(readFileSync(p, 'utf8')), wahl.questsprache!) as any;
const ablage = (ende: string) => `.cache/endendurchgang/${ende}`;

if (wahl.etappe === undefined) {
  // Die drei Enden laufen nebeneinander, ihre Etappen nacheinander.
  const namen = wahl.ende ? [wahl.ende] : Object.keys(WEGE);
  const laufe = (ende: string, i: number) => new Promise<number>(ok => spawn(process.execPath,
    ['--import', 'tsx', process.argv[1], '--ende', ende, '--etappe', String(i), '--dist', wahl.dist!, ...(wahl.weiter && i === Number(wahl.ab) ? ['--weiter'] : []), ...(wahl.questsprache ? ['--questsprache'] : []), ...(wahl.gpu ? ['--gpu'] : [])], { stdio: 'inherit' }).on('exit', c => ok(c ?? 1)));
  const ergebnis = await Promise.all(namen.map(async ende => {
    mkdirSync(ablage(ende), { recursive: true });
    for (let i = Number(wahl.ab); i < WEGE[ende].length; i++) if (await laufe(ende, i)) return `${ende}: ABBRUCH in Etappe ${i + 1}`;
    return `${ende}: durchgespielt`;
  }));
  console.log('\n' + ergebnis.join('\n'));
  process.exit(ergebnis.some(e => e.includes('ABBRUCH')) ? 1 : 0);
}

const ende = wahl.ende as (typeof ENDEN_IDS)[number], nr = Number(wahl.etappe), etappe = WEGE[ende][nr], beginn = Date.now();
const melde = (text: string) => console.log(`${ende} ${etappe.region} ${String(Math.round((Date.now() - beginn) / 1000)).padStart(4)} s  ${text}`);
const region = Region.parse(lies(`content/regions/${etappe.region}.json`)), [sued, west, nord, ost] = region.bbox;
const { breite, tiefe } = masseAus(region.bbox);
const meter = ([lat, lon]: Punkt): Punkt => [((lon - west) / (ost - west) - .5) * breite, ((nord - lat) / (nord - sued) - .5) * tiefe];
const welt = await ladeGehwelt(etappe.region);
const ENDEN = endenImAschefeld(Enden.parse(lies('content/enden.json')));
const LEUTE = new Map(readdirSync('content/bewohner').filter(f => f.endsWith('.json')).map(f => Bewohner.parse(lies('content/bewohner/' + f))).map(b => [b.ort, b]));

const zwischen: { schritt: number; stand: Spielstand } | null = wahl.weiter ? lies(`${ablage(ende)}/${nr}-zwischen.json`) : null;
const start: Spielstand | null = zwischen?.stand ?? (nr ? lies(`${ablage(ende)}/${nr - 1}.json`) : null);
if (start && !zwischen) {
  start.region = etappe.region;
  const bei = etappe.schritte[0], b = 'wer' in bei ? LEUTE.get(bei.wer)! : undefined;
  start.position = [...meter(Object.values(b!.plaetze)[0].ort)] as [number, number];
}
/** Kampfausgänge eintragen, wie `kampfVorbei` sie hinterlässt. */
const mitKaempfen = (s: Spielstand): Spielstand => {
  const neu = { ...s };
  for (const [feld, ids] of Object.entries(etappe.kaempfe ?? {})) (neu as unknown as Record<string, string[]>)[feld] = [...new Set([...(neu as unknown as Record<string, string[]>)[feld] ?? [], ...ids])];
  return neu;
};

type Seite = any;
const { chromium } = await playwright().catch(() => createRequire(import.meta.url)('playwright'));
const server = await bereitstellen(wahl.dist, false);
// Unter Windows mit --gpu das installierte Chrome über Direct3D 11 auf der Grafikkarte statt Playwrights Chromium.
const windows = process.platform === 'win32';
const browser = await chromium.launch({ ...(windows && wahl.gpu ? { channel: 'chrome' } : {}), args: wahl.gpu ? ['--enable-gpu-rasterization', '--ignore-gpu-blocklist',
  ...(process.platform === 'darwin' ? ['--use-angle=metal'] : windows ? ['--use-angle=d3d11', '--force_high_performance_gpu'] : [])]
  : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const adresse = `${server.ursprung}/?region=${etappe.region}&bewohner=1&enden=1&aschefeld=1&detail=0&propweite=0.3${wahl.questsprache ? '&questsprache=1' : ''}`;
const speicher = (s: Spielstand) => ({ cookies: [], origins: [{ origin: server.ursprung, localStorage: [], indexedDB: [{ name: 'brachland', version: 1, stores: [{
  name: 'spielstand', autoIncrement: false, indexes: [], records: (['aktuell', 'rast'] as const).map(f => ({ key: schluessel(1, f), value: verpacke(s) })) }] }] }] });
const fehler: string[] = [];
async function oeffne(s: Spielstand | null): Promise<Seite> {
  const kontext = await browser.newContext({ viewport: wahl.gpu ? { width: 1280, height: 720 } : { width: 480, height: 300 }, ...(s ? { storageState: speicher(s) } : {}) });
  kontext.setDefaultTimeout(90_000);
  await kontext.addInitScript('globalThis.__name = f => f');
  const seite = await kontext.newPage();
  seite.on('pageerror', (e: Error) => { fehler.push(e.message); melde('SEITENFEHLER ' + e.message); });
  await seite.goto(adresse, { waitUntil: 'domcontentloaded' });
  // Der Figureneditor (Vorgabe seit 27.12.2026) führt über mehrere Schritte, erst der letzte Knopf heißt „Aufbrechen“.
  if (!s) {
    const editor = seite.locator('[data-figureneditor]');
    await editor.waitFor({ state: 'attached', timeout: 150_000 }); // Der Rahmen selbst hat keine Fläche und gilt sonst als unsichtbar.
    // Nur klicken, solange der Editor steht: Zwischen Lesen und Klicken kann die Beschriftung schon gewechselt haben.
    for (let n = 0; await editor.count(); n++) {
      assert(n < 40, 'Der Figureneditor kommt nicht zum Ende');
      await editor.getByRole('button', { name: /^(Weiter|Aufbrechen)$/ }).first().click({ timeout: 5000 }).catch(() => {});
      await seite.waitForTimeout(400);
    }
    melde('Figur erstellt');
  }
  await seite.waitForSelector('[aria-label="Zustand der Spielfigur"] [role=meter]', { state: 'attached', timeout: 150_000 });
  return seite;
}
const stand = async (seite: Seite): Promise<Spielstand> => (await liesFassungen(seite, [schluessel(1, 'aktuell')]))[0]?.spiel;
async function warte<T>(was: string, frage: () => Promise<T | null | undefined | false>, sekunden = 60): Promise<T> {
  for (const bis = Date.now() + sekunden * 1000; ;) {
    const x = await frage();
    if (x) return x;
    if (Date.now() > bis) throw new Error('Gewartet auf: ' + was);
    await new Promise(r => setTimeout(r, 300));
  }
}
const figurVon = (seite: Seite) => seite.waitForFunction(() => {
  const k = (window as any).__szene?.children.filter((o: any) => o.type === 'Object3D' && o.visible && Number.isFinite(o.children[0]?.rotation.y));
  return k?.length === 1 ? k[0] : false;
}, null, { timeout: 120_000 });
/** Die Figur dicht neben einen Punkt stellen, wo Platz ist. */
async function versetze(seite: Seite, ziel: Punkt, abstand: number) {
  let p: Punkt = ziel;
  suche: for (const r of [abstand, abstand + 1, abstand + 2, 0]) for (let i = 0; i < 16; i++) {
    const w = i * Math.PI / 8, q: Punkt = [ziel[0] + Math.cos(w) * r, ziel[1] + Math.sin(w) * r];
    if (welt.schub(q) < 1e-3 && Math.abs(welt.hoehe(q) - welt.hoehe(ziel)) < 1.5) { p = q; break suche; }
  }
  await (await figurVon(seite)).evaluate((o: any, [x, y, z]: number[]) => { o.position.set(x, y, z); }, [p[0], welt.hoehe(p) + .3, p[1]]);
}
/** Sucht und klickt in einem Schritt: Wer unterwegs ist, kann zwischen zwei Abfragen schon weg sein. */
const klickeOrt = (seite: Seite, id: string) => seite.evaluate((i: string) => {
  const knopf = document.querySelector(`button[data-ort="${i}"]`) as HTMLElement | null;
  knopf?.click();
  return !!knopf;
}, id);

/** Wo der Bewohner nach der Uhr des Spielstands steht. */
function platzVon(wer: string, uhr: number): Punkt {
  const b = LEUTE.get(wer)!, plan = baueFahrplan(b, ablaufVon(b, { tag: uhr, gedaechtnis: { merker: {} } } as unknown as Augenblick), meter);
  const a = aufenthalt(b, plan, (uhr % 1) * TAG_SEKUNDEN, meter);
  return [a.x, a.z];
}
/** Führt dieser Knoten noch zu allen Zielen, in dieser Reihenfolge? Ohne Bedingungen; ob eine Antwort dasteht, zeigt der Browser. */
function fuehrtHin(d: Gespraech, knoten: string, ziele: readonly [Tat, string][], tiefe = 14): boolean {
  if (!ziele.length) return true;
  if (knoten === 'ende' || !tiefe) return false;
  const k = d.knoten[knoten], rest = nachFolgen(d, k.folgen, ziele);
  return !rest.length || [...k.antworten, ...(k.liste ? d.listen[k.liste] : [])].some(a => fuehrtHin(d, a.nach, nachFolgen(d, a.folgen, rest), tiefe - 1));
}
function nachFolgen(d: Gespraech, folgen: readonly Gespraechsfolge[] | undefined, ziele: readonly [Tat, string][]): readonly [Tat, string][] {
  let z = ziele;
  for (const f of folgen ?? []) if (f.art === 'auftrag' && z.length && f.tat === z[0][0] && (d.bezuege.auftraege[f.auftrag] ?? f.auftrag) === z[0][1]) z = z.slice(1);
  return z;
}

/** Manche haben erst etwas anderes zu sagen (die Magd begrüßt zuerst): dann weggehen und noch einmal ansprechen. */
async function rede(seite: Seite, wer: string, ziele: [Tat, string][]) {
  let rest: readonly [Tat, string][] = ziele;
  for (let n = 1; rest.length; n++) {
    assert(n <= 6, `${wer} kommt auch nach sechs Gesprächen nicht zu ${rest[0]?.join(' ')}`);
    rest = await einGespraech(seite, wer, rest);
  }
  const soll = new Map(ziele.map(([tat, id]) => [id, tat === 'annehmen' ? 'angenommen' : 'abgeholt']));
  await warte(`Spielstand: ${JSON.stringify([...soll])}`, async () => { const s = await stand(seite); return [...soll].every(([id, l]) => s.auftraege[id] === l); }, 60);
  melde(`  im Spielstand: ${[...soll].map(x => x.join(' ')).join(', ')}`);
}
async function einGespraech(seite: Seite, wer: string, ziele: readonly [Tat, string][]): Promise<readonly [Tat, string][]> {
  const d = Gespraech.parse(lies(`content/gespraeche/${LEUTE.get(wer)!.gespraech}.json`));
  let da = false;
  // Wer unterwegs ist, ist beim Ankommen schon weiter, und die Uhr im Spielstand geht nach. Darum abwechselnd dort suchen, wo er
  // nach der Uhr ist, und an seinen Plätzen warten.
  const orte = Object.values(LEUTE.get(wer)!.plaetze).map(p => meter(p.ort));
  for (let n = 0; n < 4 + 2 * orte.length && !da; n++) {
    await versetze(seite, n % 2 ? orte[(n >> 1) % orte.length] : platzVon(wer, (await stand(seite)).bewohner?.uhr ?? .26), 2);
    da = await warte(wer, async () => await legeWeg(seite) && await klickeOrt(seite, wer), 9).then(() => true, () => false);
  }
  assert(da, `${wer} ist nicht ansprechbar`);
  let rest = ziele, zuletzt = '';
  // Kein Anliegen fürs Gespräch: Dann steht der Auftrag im Ortsfenster, wie ohne Bewohner.
  const [tat, id] = ziele[0], titel = lies(`content/auftraege/${id}.json`).titel, knopf = tat === 'annehmen' ? 'Annehmen' : 'Abschließen';
  const fenster = await warte(`Gespräch oder Ortsfenster bei ${wer}`, () => seite.evaluate(([titel, knopf, id]: string[]) => {
    if (document.querySelector('[data-knoten]')) return 'gespraech';
    // Stubenspalte: erst das Thema wählen, dann der Knopf am Fuß.
    const fuss = document.querySelector(`[data-ort-annahme="${id}"]`) as HTMLElement | null;
    if (fuss?.textContent === knopf) { fuss.click(); return 'fenster'; }
    const thema = document.querySelector(`[data-ort-thema="${id}"]`) as HTMLElement | null;
    if (thema) { thema.click(); return null; }
    const b = [...document.querySelectorAll('[role=dialog] button')].find(x => x.textContent === knopf && x.parentElement!.textContent!.startsWith(titel)) as HTMLElement | undefined;
    b?.click();
    return b ? 'fenster' : null;
  }, [titel, knopf, id]), 40);
  if (fenster === 'fenster') {
    await warte(`${titel} im Ortsfenster`, async () => (await stand(seite)).auftraege[id] === (tat === 'annehmen' ? 'angenommen' : 'abgeholt'), 60);
    await warte('Ortsfenster zu', async () => { await seite.keyboard.press('Escape'); return seite.evaluate(() => !document.querySelector('#ort-dialog-titel')); }, 40);
    melde(`${wer}: im Ortsfenster „${titel}“ ${tat}`);
    return ziele.slice(1);
  }
  const weg: string[] = [];
  for (let n = 0; n < 60; n++) {
    const jetzt = await warte(`Gespräch mit ${wer} nach ${weg.join(' → ') || 'dem Ansprechen'}`, () => seite.evaluate((alt: string) => {
      const k = document.querySelector('[data-knoten]') as HTMLElement | null;
      if (!k) return alt ? { knoten: '', knoepfe: [], text: '' } : null;
      const text = k.querySelector('#gespraech-text')!.textContent!, knoepfe = [...k.querySelectorAll('.ort-antworten button, button.brach-knopf')].map(b => b.textContent!);
      return k.dataset.knoten + text + knoepfe.join() === alt ? null : { knoten: k.dataset.knoten!, knoepfe, text };
    }, zuletzt), 40) as { knoten: string; knoepfe: string[]; text: string };
    if (!jetzt.knoten) break;
    zuletzt = jetzt.knoten + jetzt.text + jetzt.knoepfe.join();
    if (weg.at(-1) !== jetzt.knoten) { weg.push(jetzt.knoten); rest = nachFolgen(d, d.knoten[jetzt.knoten].folgen, rest); }
    // Der Blick braucht nach dem Versetzen gut eine Sekunde bis zum Gegenüber; eine Stube zeigt so lange nur den leeren Raum.
    if (n === 1) {
      if (await seite.evaluate(() => document.querySelectorAll('canvas').length > 1)) await seite.waitForLoadState('networkidle', { timeout: 20_000 }).catch(() => {});
      await seite.waitForTimeout(1500);
      await seite.screenshot({ path: `${ablage(ende)}/${nr}-${wer}-${ziele[0].join('-')}.png` });
    }
    let text = jetzt.knoepfe[0];
    // Die neue Anzeige nennt das Umblättern „Weiterlesen“.
    if (!/^Weiter(lesen)?$/.test(text)) {
      const k = d.knoten[jetzt.knoten], alle = [...k.antworten, ...(k.liste ? d.listen[k.liste] : [])].filter(a => jetzt.knoepfe.includes(a.text));
      const gut = rest.length ? alle.find(a => fuehrtHin(d, a.nach, nachFolgen(d, a.folgen, rest))) ?? alle.at(-1) : alle.find(a => a.nach === 'ende') ?? alle[0];
      if (gut) rest = nachFolgen(d, gut.folgen, rest);
      text = gut?.text ?? jetzt.knoepfe[0];
    }
    await seite.evaluate((t: string) => ([...document.querySelectorAll('[data-knoten] .ort-antworten button, [data-knoten] button.brach-knopf')].find(b => b.textContent === t) as HTMLElement).click(), text);
  }
  await warte('Gesprächsfenster zu', () => seite.evaluate(() => !document.querySelector('[role=dialog][aria-labelledby=gespraech-name]')), 20);
  melde(`${wer}: ${weg.join(' → ')}`);
  return rest;
}

/**
 * Auch an Regenten und Bewohnern liegen Fundstücke; ihr Text geht von selbst auf und verdeckt den Knopf. Kommt ein Escape
 * zu viel, steht stattdessen das Feldbuch offen, auch das wird geschlossen.
 */
async function legeWeg(seite: Seite): Promise<boolean> {
  const offen = await seite.evaluate(() => { if (document.querySelector('.feldbuch-register')) return true; const d = document.querySelector('#fundtext-titel'); return !!d && getComputedStyle(d).visibility === 'visible'; });
  if (offen) await seite.keyboard.press('Escape');
  return !offen;
}
async function lese(seite: Seite, id: string) {
  const f = lies(`content/fragmente/${id}.json`);
  await versetze(seite, meter(f.ort), 0);
  await warte(`Fundstück ${id}`, () => seite.evaluate((t: string) => { const d = document.querySelector('#fundtext-titel') as HTMLElement | null;
    return !!d && d.textContent === t && getComputedStyle(d).visibility === 'visible'; }, f.titel), 60);
  // Bei zwei Bildern je Sekunde nimmt das Fenster die Taste erst nach ein paar Bildern an: Wie ein Spieler noch einmal drücken.
  await warte('Fundstück weggelegt', () => legeWeg(seite), 40);
  await warte(`${id} im Stand`, async () => (await stand(seite)).fragmente.includes(id), 20);
  melde('Fundstück: ' + f.titel);
}

async function reinige(seite: Seite, id: string) {
  const r = lies(`content/regenten/${id}.json`);
  await versetze(seite, meter(r.ort), 6);
  const b = seite.getByRole('button', { name: /Mit Reinkulturen reinigen/ });
  await warte('Knopf zum Reinigen', async () => await legeWeg(seite) && await b.isVisible(), 60);
  await seite.screenshot({ path: `${ablage(ende)}/${nr}-${id}.png` });
  await b.click();
  const s = await warte(id + ' geheilt', async () => { const x = await stand(seite); return x.geheilt.includes(id) && x; }, 40);
  assert(r.reinkulturen.every((k: string) => !s.beutel[k]), 'Die Proben sind verbraucht');
  melde(`${r.name} mit den drei Proben gereinigt`);
}

async function entscheide(seite: Seite, id: (typeof ENDEN_IDS)[number]) {
  const vorher = await stand(seite), offen = endenlage(ENDEN, vorher).filter(l => l.offen).map(l => l.ende.id);
  assert(offen.includes(id), `${id} steht nicht offen, sondern ${offen.join(', ') || 'nichts'}`);
  await versetze(seite, meter(ENDEN.ort.ort), 1.5);
  await warte(ENDEN.ort.name, async () => await legeWeg(seite) && await klickeOrt(seite, ENDEN.ort.id), 40);
  const dialog = seite.getByRole('dialog', { name: ENDEN.ort.name });
  await dialog.getByText(ENDEN.ort.offen, { exact: true }).waitFor();
  await seite.screenshot({ path: `${ablage(ende)}/${nr}-entscheidung.png` });
  const e = ENDEN.enden.find(x => x.id === id)!;
  await dialog.getByRole('button', { name: e.knopf, exact: true }).click();
  const film = seite.locator(`[data-ende="${id}"]`);
  for (const [i, text] of e.bilder.entries()) {
    await film.getByText(text, { exact: true }).waitFor();
    if (!i) await seite.screenshot({ path: `${ablage(ende)}/${nr}-ende.png` });
    await film.getByRole('button', { name: /^Weiter(lesen)?$/ }).click();
  }
  await film.getByRole('button', { name: /^(Zurück vor die Entscheidung|Zurückkehren)$/ }).click();
  await film.waitFor({ state: 'hidden' });
  const nachher = await stand(seite);
  assert.deepEqual([nachher.auftraege, nachher.beutel, nachher.geheilt, nachher.regenten], [vorher.auftraege, vorher.beutel, vorher.geheilt, vorher.regenten], 'Das Ende hat den Spielstand verändert');
  melde(`ENDE „${e.name}“ gespielt, ${e.bilder.length} Bilder; offen standen ${offen.join(', ')}`);
}

let ausgang = 0, seite: Seite;
try {
  seite = await oeffne(start && mitKaempfen(start));
  if (!start && etappe.kaempfe) {
    // Neues Spiel: erst die Figur wählen, dann den Kampfausgang eintragen und neu laden.
    const s = await warte('Neuer Spielstand', async () => { const x = await stand(seite); return x?.held && x; });
    await seite.context().close();
    seite = await oeffne(mitKaempfen(s));
  }
  await warte('Spielstand', async () => !!(await stand(seite))?.held);
  await figurVon(seite);
  melde(start ? 'Stand der vorigen Etappe geladen' : 'Neues Spiel begonnen');
  for (const [i, s] of etappe.schritte.entries()) {
    if (zwischen && i < zwischen.schritt) continue;
    if ('wer' in s) await rede(seite, s.wer, s.ziele);
    else if ('fund' in s) await lese(seite, s.fund);
    else if ('reinige' in s) await reinige(seite, s.reinige);
    else await entscheide(seite, s.ende);
    writeFileSync(`${ablage(ende)}/${nr}-zwischen.json`, JSON.stringify({ schritt: i + 1, stand: await stand(seite) }));
  }
  assert.deepEqual(fehler, [], 'Fehler auf der Seite');
  await seite.evaluate(() => window.dispatchEvent(new Event('pagehide')));
  await seite.waitForTimeout(1500);
  writeFileSync(`${ablage(ende)}/${nr}.json`, JSON.stringify(await stand(seite), null, 1));
  melde('Etappe fertig');
} catch (e) {
  ausgang = 1;
  melde('ABBRUCH ' + (e as Error).message);
  await seite?.screenshot({ path: `${ablage(ende)}/${nr}-abbruch.png` }).catch(() => {});
} finally { await browser.close(); await server.schliesse(); }
process.exit(ausgang);
