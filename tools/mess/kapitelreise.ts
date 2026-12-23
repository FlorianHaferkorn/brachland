/**
 * G-146/G-144. Spielt ein Kapitel ab der Figurwahl als echten Spielweg, in Etappen unter fünf Minuten.
 *
 *   m1-sperre.sh node --import tsx tools/mess/kapitelreise.ts --weg reinigen [--dist dist] [--sekunden 270] [--neu]
 *
 * Der Weg steht als Schrittfolge in `tools/mess/reisen/<weg>.json`. Normale Adresse, Eingabe nur über Tastatur und
 * Maus, der Spielstand wird ausschließlich gelesen. Jede Etappe beginnt mit dem Browserspeicher der vorigen: Der
 * Neustart ist damit Teil des Wegs. Ablage unter `.cache/story/reise/<weg>/`.
 */
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
// @ts-expect-error Die Fahrer sind reines JavaScript.
import { bereitstellen, liesFassungen, spielbar, warteFassungen } from './spielabnahme.mjs';
// @ts-expect-error ebenso
import { playwright } from './pw.mjs';
// @ts-expect-error ebenso
import { warteAufSpielszene } from './spielabnahme-offline.mjs';
// @ts-expect-error ebenso
import { alsPad } from './padschicht.mjs';
import { ladeGehwelt, sucheWeg, laenge, type Gehwelt } from './wegsuche.js';
import { schluessel } from '../../src/spiel/speicherformat.js';

type Punkt = readonly [number, number];
/** Playwright liegt außerhalb des Projekts (`pw.mjs`), also ohne Typen. */
type Page = any;
interface Schritt {
  gehe?: string; annehmen?: string[]; abschliessen?: string[]; danach?: string[]; raste?: boolean; talwandel?: boolean;
  fund?: string; regent?: string; aktion?: 'reinigen' | 'nachreinigen' | 'stellen' | 'vorbereiten'; uebergang?: string;
  /** Myzelmolch an diesem Anker mit der Marke reinigen. */
  molch?: string; anker?: Punkt;
  /** Dieses Tier vom Regenten aus aufsuchen und im Rundenkampf fangen. Ein Fang je Schritt, damit er in eine Etappe passt. */
  fang?: string;
  /** D864: Antworten im Gespräch, der Reihe nach bevorzugt (Teil des Wortlauts). Passt keine, geht der Spieler weg. */
  antworten?: string[];
  /** Entscheidung am Steigrohr: Diese Enden stehen offen und werden gespielt, die übrigen sind verschlossen. */
  enden?: string[];
  /** D809: den Wolf des Stücks an seinem Platz stellen. */
  wolf?: 'reinigen' | 'toeten';
  /** D809: Diesen Ausgang müssen die Worte am Ort widerspiegeln. */
  ausgang?: 'getoetet' | 'gereinigt';
  /** D799: gehen statt rennen, damit der volle Eimer voll bleibt. */
  langsam?: boolean;
  /** D873: nur am Anfang einer Etappe beginnen. Ein Etappenwechsel lädt neu, und der Weg zurück soll ein Stück bleiben. */
  frisch?: boolean;
  /** D873: so viele Meter Richtung Magd, dann neu laden. */
  neuladen?: number;
  /** D876: an diesen Punkt am Bach (Meter) laufen, stehen bleiben und so viele Sekunden Bildzeit nehmen. Mit `--ohnetakt`. */
  bildzeit?: { ort: Punkt; sekunden: number };
}
const { values: wahl } = parseArgs({ options: {
  weg: { type: 'string' }, dist: { type: 'string', default: 'dist' }, sekunden: { type: 'string', default: '270' },
  neu: { type: 'boolean', default: false }, anschluss: { type: 'string', default: '41873' },
  stueck: { type: 'boolean', default: false }, schalter: { type: 'string', default: '' }, ohnetakt: { type: 'boolean', default: false },
  /** D879: alles über ein nachgebildetes Pad spielen (`padschicht.mjs`). */
  pad: { type: 'boolean', default: false },
} });
assert(wahl.weg, '--weg fehlt');
// Haltedatei: beendet eine Etappenschleife an der Grenze, ohne die laufende Etappe zu verlieren.
if (existsSync('.cache/story/halt')) { console.log('HALT'); process.exit(0); }
const schritte = JSON.parse(readFileSync('tools/mess/reisen/' + wahl.weg + '.json', 'utf8')) as Schritt[];
const ablage = '.cache/story/reise/' + wahl.weg;
if (wahl.neu) rmSync(ablage, { recursive: true, force: true });
mkdirSync(ablage, { recursive: true });
const standDatei = ablage + '/browser.json', laufDatei = ablage + '/lauf.json';
const lauf = existsSync(laufDatei) ? JSON.parse(readFileSync(laufDatei, 'utf8'))
  : { schritt: 0, etappen: 0, sekunden: 0, meter: 0, ereignisse: [] as unknown[] };
const beginn = Date.now(), frist = beginn + Number(wahl.sekunden) * 1000;
const daten = { schluessel: [schluessel(1, 'aktuell'), schluessel(1, 'rast')] };
let pad: { fehlt: Map<string, number>; druecke: (knopf: any) => Promise<void> } | null = null;
/** Klick auf einen Knopf im Fenster, mit `--pad` über Steuerkreuz und A. */
const klick = (knopf: any, mehr?: object): Promise<void> => pad ? pad.druecke(knopf) : knopf.click(mehr);
const melde = (art: string, inhalt: unknown = '') => {
  const zeile = { etappe: lauf.etappen, schritt: lauf.schritt, s: Math.round((Date.now() - beginn) / 1000), art, inhalt };
  lauf.ereignisse.push(zeile);
  console.log(zeile.s + 's', '#' + lauf.schritt, art, typeof inhalt === 'string' ? inhalt : JSON.stringify(inhalt));
};
class Etappenende extends Error {}

const lies = (pfad: string) => JSON.parse(readFileSync(pfad, 'utf8'));
const inhalte = (ordner: string) => new Map(readdirSync('content/' + ordner).filter(n => n.endsWith('.json'))
  .map(n => lies('content/' + ordner + '/' + n)).map(e => [e.id as string, e]));
const DURCHGAENGE = readdirSync('tools/ort').filter(n => n.endsWith('.json')).map(n => lies('tools/ort/' + n).durchgang)
  .filter(Boolean) as { aussen: Punkt; innen: Punkt; fragment: string }[];
const ORTE = inhalte('orte'), FUNDE = inhalte('fragmente'), REGENTEN = inhalte('regenten'), AUFTRAEGE = inhalte('auftraege');
/** D809: `--stueck` spielt mit `?stueck=1`, sonst unverändert. */
const STUECK = wahl.stueck ? lies('content/stueck/der-eimer.json') : null;
if (STUECK) { AUFTRAEGE.set(STUECK.auftrag.id, STUECK.auftrag); for (const f of STUECK.fragmente) FUNDE.set(f.id, f);
  for (const [id, p] of Object.entries<any>(STUECK.plaetze)) {
    const { ort, blick } = lies(`content/bewohner/${id}.json`).plaetze[p.platz];
    ORTE.set(id, { ...ORTE.get(id), ort, blick, ...(p.text && { text: p.text }), abends: undefined });
  } }
function meter([lat, lon]: Punkt, region: string): Punkt {
  const [s, w, n, o] = lies('content/regions/' + region + '.json').bbox;
  const b = (o - w) * 111320 * Math.cos((s + n) * Math.PI / 360), t = (n - s) * 111320;
  return [((lon - w) / (o - w) - .5) * b, ((n - lat) / (n - s) - .5) * t];
}
const d2 = (a: Punkt, b: Punkt) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const norm = (w: number) => Math.atan2(Math.sin(w), Math.cos(w));

let welt: Gehwelt & { region: string };
const sperren: { p: Punkt; r: number }[] = [];
async function stelleWelt(region: string) {
  if (welt?.region === region) return;
  const w = await ladeGehwelt(region);
  welt = { ...w, region, schub: p => sperren.some(s => d2(s.p, p) < s.r) ? 1 : w.schub(p) };
  sperren.length = 0;
}

const spiel = async (seite: Page) => (await liesFassungen(seite, daten.schluessel))[0]?.spiel;
const warte = (seite: Page, passt: (f: any[]) => boolean, text: string) => warteFassungen(seite, daten, passt, text);

/** Der Stand sichert die Position verzögert. Nach einem Lauf gilt deshalb die schon gebundene Figur weiter. */
let gebunden: any = null;
let gehend = false;
async function bindeFigur(seite: Page) {
  if (gebunden && await gebunden.evaluate((o: any) => o.parent === (window as any).__szene && o.visible).catch(() => false)) return gebunden;
  const stand = await spiel(seite);
  return gebunden = await seite.waitForFunction((p: number[] | null) => {
    const k = (window as any).__szene?.children.filter((o: any) => o.type === 'Object3D' && o.visible
      && Number.isFinite(o.children[0]?.rotation.y));
    const nah = p ? k?.filter((o: any) => Math.hypot(o.position.x - p[0], o.position.z - p[1]) < 1.2) : k;
    return nah?.length === 1 ? nah[0] : false;
  }, stand?.position ?? null, { timeout: 30_000 });
}
const probe = (figur: any) => figur.evaluate((o: any) => {
  const da = (e: Element | null) => !!e?.getClientRects().length;
  const dialog = [...document.querySelectorAll('[role="dialog"], [role="alertdialog"]')].find(k =>
    !k.closest('[inert], [hidden], [aria-hidden="true"]') && da(k) && getComputedStyle(k).visibility === 'visible');
  const titel = dialog?.getAttribute('aria-labelledby');
  return { x: o.position.x, y: o.position.y, z: o.position.z, gier: o.children[0]?.rotation.y, da: o.parent === (window as any).__szene,
    ort: document.querySelector('[data-ort]')?.getAttribute('data-ort') ?? null,
    weltkampf: da(document.querySelector('[data-kampf]')), runde: da(document.querySelector('[data-kampf-ausloeser]')),
    dialog: dialog ? (dialog.getAttribute('aria-label') ?? (titel && document.getElementById(titel)?.textContent) ?? '?').trim() : null };
});

/** Läuft zum Ziel, bis `fertig` zutrifft. Plant bei Hängern, Abdrängung und Aufwachen neu. */
async function laufe(seite: Page, ziel: Punkt, radius: number, fertig: (p: any) => boolean | Promise<boolean>, name: string, genau = false, danach: Punkt[] = []) {
  const figur = await bindeFigur(seite);
  const canvas = seite.locator('canvas').first();
  let p = await probe(figur), blick = p.gier as number, plaene = 0, w = false, kampf = false;
  let weg: Punkt[] = [], nr = 1;
  const taste = async (an: boolean) => {
    if (w === an) return;
    if (an) { if (!gehend) await seite.keyboard.down('Shift'); await seite.keyboard.down('w'); }
    else { await seite.keyboard.up('w'); await seite.keyboard.up('Shift'); }
    w = an;
  };
  const plane = (r = radius) => {
    assert(++plaene <= 25, 'Kein Durchkommen nach ' + name + ' bei ' + [p.x, p.z]);
    try { weg = sucheWeg(welt, [p.x, p.z], ziel, r); }
    catch (e) { if (r > radius + 3) throw e; return plane(r + 2); }
    weg = [...weg, ...danach];
    nr = 1;
  };
  plane();
  melde('Weg', name + ' ' + Math.round(laenge(weg)) + ' m ab ' + [p.x, p.z].map(v => v.toFixed(0)));
  let besterRest = Infinity, bei = Date.now(), davor = p, spur: Punkt = [p.x, p.z];
  try {
    for (;;) {
      p = await probe(figur);
      if (!p.da) throw Error('Figur aus der Szene verschwunden');
      lauf.meter += Math.min(4, d2([p.x, p.z], [davor.x, davor.z]));
      if (d2([p.x, p.z], [davor.x, davor.z]) > 12) {
        await taste(false); melde('Versetzt', [davor.x, davor.z, p.x, p.z].map(v => +v.toFixed(1)));
        await seite.waitForTimeout(800); p = await probe(figur); blick = p.gier; plane(); besterRest = Infinity; bei = Date.now();
      }
      davor = p;
      if (await fertig(p)) return;
      if (p.weltkampf !== kampf) { kampf = p.weltkampf; melde(kampf ? 'Kampf beginnt' : 'Kampf endet', [p.x, p.z].map(v => +v.toFixed(1))); }
      if (p.runde) throw Error('Ungeplanter Rundenkampf');
      if (p.dialog) {
        await taste(false); melde('Dialog', p.dialog);
        await seite.waitForTimeout(500); await seite.keyboard.press('Escape'); await seite.waitForTimeout(400);
        bei = Date.now(); besterRest = Infinity; continue;
      }
      if (Date.now() > frist) throw new Etappenende();
      // Bei wenigen Bildern je Sekunde rennt die Figur am Punkt vorbei. Passiert ist er auch, wenn sie dicht daneben schon
      // auf der Höhe des nächsten Abschnitts steht.
      const vorbei = () => {
        const q = weg[nr], v = weg[nr - 1], m = d2(q, v) || 1, r = d2([p.x, p.z], q);
        return r < 1.3 || (r < 3 && ((p.x - v[0]) * (q[0] - v[0]) + (p.z - v[1]) * (q[1] - v[1])) / m >= m
          && welt.schub([p.x, p.z]) < 1e-3);
      };
      while (nr < weg.length - 1 && vorbei()) { nr++; besterRest = Infinity; bei = Date.now(); }
      const t = weg[nr], rest = d2([p.x, p.z], t);
      if (nr === weg.length - 1 && rest < (genau ? .4 : 1)) { await taste(false); await seite.waitForTimeout(700); if (await fertig(await probe(figur))) return; throw Error('Am Wegende ohne Wirkung: ' + name + ' ' + [p.x, p.z]); }
      if (rest < besterRest - .4) { besterRest = rest; bei = Date.now(); }
      if (Date.now() - bei > 2500) {
        const v: Punkt = [p.x + (t[0] - p.x) / rest * 1.2, p.z + (t[1] - p.z) / rest * 1.2];
        melde('Hänger', { bei: [+p.x.toFixed(2), +p.z.toFixed(2)], y: +p.y.toFixed(2), boden: +welt.hoehe([p.x, p.z]).toFixed(2), nach: t, schub: +welt.schub(v).toFixed(3) });
        sperren.push({ p: v, r: 1 });
        await taste(false); blick = (await probe(figur)).gier; plane(); besterRest = Infinity; bei = Date.now(); continue;
      }
      if (d2(spur, [p.x, p.z]) > 1.5) {
        // Beobachtete Laufrichtung gegen den mitgerechneten Blick. Seitliches Gleiten an Wänden bleibt klein.
        const echt = Math.atan2(spur[0] - p.x, spur[1] - p.z);
        if (Math.abs(norm(echt - blick)) > .5) blick = p.gier;
        spur = [p.x, p.z];
      }
      const fehler = norm(Math.atan2(p.x - t[0], p.z - t[1]) - blick);
      const px = Math.max(-150, Math.min(150, Math.round(-fehler * 320)));
      if (Math.abs(px) >= 12) {
        if (Math.abs(fehler) > .7) await taste(false);
        const start = await canvas.evaluate((c: Element) => {
          const r = c.getBoundingClientRect();
          for (const [u, v] of [[.74, .43], [.62, .32], [.62, .57], [.78, .22]]) {
            const x = Math.round(r.x + u * r.width), y = Math.round(r.y + v * r.height);
            if (document.elementFromPoint(x, y) === c) return { x, y };
          }
          return null;
        });
        if (start) {
          await seite.mouse.move(start.x, start.y); await seite.mouse.down();
          await seite.mouse.move(start.x + px, start.y); await seite.mouse.up();
          blick -= px / 320; spur = [p.x, p.z];
        }
        if (Math.abs(fehler) > .7) continue;
      }
      if (genau && nr === weg.length - 1 && rest < 3) {
        // Letzte Meter in kurzen Gehschritten, sonst läuft die Figur über den Punkt hinaus.
        await taste(false);
        await seite.keyboard.down('w');
        await seite.waitForTimeout(Math.max(60, Math.min(500, rest * 220)));
        await seite.keyboard.up('w');
        await seite.waitForTimeout(150);
        continue;
      }
      await taste(true);
      await seite.waitForTimeout(25);
    }
  } finally { await taste(false); }
}

/** D864: Gespräch mit einem Bewohner, nur mit Pfeil und Eingabe. Der ganze Wortlaut steht danach im Lauf. */
async function redeMit(seite: Page, dialog: any, id: string, s: Schritt) {
  // Der Gereinigte ist noch unterwegs (D872): wegschauen, warten, wieder ansprechen, wie ein Spieler es täte.
  for (let n = 0; (await dialog.getAttribute('data-knoten'))?.startsWith('rein-wartet'); n++) {
    assert(n < 15, 'Die Übergabe beginnt nie');
    melde('Magd wartet', (await dialog.locator('#gespraech-text').innerText()).replaceAll('\n', ' '));
    if (n < 2) { await seite.waitForTimeout(900); await seite.screenshot({ path: ablage + '/' + String(lauf.schritt).padStart(2, '0') + '-wartet-' + n + '.png' }); }
    for (; await dialog.isVisible(); await seite.waitForTimeout(400)) await seite.keyboard.press('Escape');
    await seite.waitForTimeout(3000); await seite.keyboard.press('f'); await dialog.waitFor({ timeout: 8000 });
  }
  const suche = s.antworten ?? (s.annehmen ? ['gehe hinauf', 'Brauchen Sie etwas', 'tragen Sie da'] : []);
  for (let tiefe = 0; tiefe < 12 && await dialog.isVisible(); tiefe++) {
    melde('Knoten', await dialog.getAttribute('data-knoten'));
    for (;;) {
      melde('Magd', (await dialog.locator('#gespraech-text').innerText()).replaceAll('\n', ' '));
      if (!await dialog.getByRole('button', { name: 'Weiter', exact: true }).count()) break;
      await seite.waitForTimeout(400); await seite.keyboard.press('Enter'); await seite.waitForTimeout(200);
    }
    const namen: string[] = await dialog.locator('button.brach-knopf').allInnerTexts();
    await seite.screenshot({ path: ablage + '/' + String(lauf.schritt).padStart(2, '0') + '-' + id + '-' + tiefe + '.png' });
    const n = suche.map(t => namen.findIndex(x => x.includes(t))).find(i => i >= 0);
    if (n === undefined) { await seite.keyboard.press('Escape'); break; }
    for (let i = 0; i < n; i++) { await seite.keyboard.press('ArrowDown'); await seite.waitForTimeout(120); }
    melde('Spieler', namen[n]);
    await seite.waitForTimeout(400); await seite.keyboard.press('Enter'); await seite.waitForTimeout(300);
  }
  await dialog.waitFor({ state: 'hidden' });
  for (const [liste, ziel] of [[s.annehmen, 'angenommen'], [s.abschliessen, 'abgeholt']] as const)
    for (const a of liste ?? []) await warte(seite, ([h]) => h?.spiel.auftraege[a] === ziel, ziel + ' ' + a);
  const danach = await spiel(seite);
  melde('Gedächtnis', danach.bewohner?.je?.[id]?.merker ?? {});
  if (danach.eimer) melde('Eimer', danach.eimer);
}

async function rede(seite: Page, id: string, s: Schritt) {
  const ort = ORTE.get(id)!;
  await seite.waitForTimeout(500);
  await seite.keyboard.press('f');
  const dialog = seite.getByRole('dialog', { name: ort.name, exact: true });
  await dialog.waitFor({ timeout: 8000 });
  if (await dialog.getAttribute('data-knoten')) return redeMit(seite, dialog, id, s);
  await seite.screenshot({ path: ablage + '/' + String(lauf.schritt).padStart(2, '0') + '-' + id + '.png' });
  if (s.ausgang) {
    await dialog.getByText(STUECK.rueckkehr[id][s.ausgang], { exact: false }).first().waitFor({ timeout: 8000 });
    melde('Stimme ' + s.ausgang, id);
  }
  const druecke = async (a: string, name: string, ziel: string) => {
    if ((await spiel(seite)).auftraege[a] === ziel) return;
    await klick(dialog.getByText(AUFTRAEGE.get(a)!.titel, { exact: true }).locator('..').getByRole('button', { name, exact: true }), { timeout: 8000 });
    await warte(seite, ([h]) => h?.spiel.auftraege[a] === ziel, name + ' ' + a);
    melde(name, a);
  };
  for (const a of s.annehmen ?? []) await druecke(a, 'Annehmen', 'angenommen');
  for (const a of s.abschliessen ?? []) await druecke(a, 'Abschließen', 'abgeholt');
  for (const a of s.danach ?? []) await druecke(a, 'Annehmen', 'angenommen');
  if (s.raste) {
    await klick(dialog.getByRole('button', { name: 'Rasten', exact: true }));
    await warte(seite, f => f.every(h => h?.spiel.letzteZuflucht === id && (!s.talwandel || h.spiel.talwandel)), 'Rast ' + id);
    melde('Rast', id);
  } else {
    await seite.keyboard.press('Escape');
  }
  await dialog.waitFor({ state: 'hidden' });
}

/** D873: liest zweimal je Sekunde mit, wo der Wolf und die Leute am Bach gezeichnet werden. Nur lesen, nichts eingreifen. */
async function beobachte(seite: Page) {
  const figur = await bindeFigur(seite);
  await figur.evaluate((o: any, namen: string[]) => {
    const w = window as any, spur: any[] = w.__spur = [], t0 = performance.now();
    clearInterval(w.__takt);
    const ort = (x: any) => x && [+x.matrixWorld.elements[12].toFixed(1), +x.matrixWorld.elements[14].toFixed(1)];
    let zuletzt = ort(o);
    w.__takt = setInterval(() => {
      const leute = Object.fromEntries(namen.map(n => [n, ort(w.__szene?.getObjectByName('bewohner:' + n)) ?? null]));
      let nah = spur.some(e => e.wolf) ? 30 : 80, wolf = null;
      w.__szene?.traverseVisible((k: any) => {
        if (!/wolf/i.test(k.name)) return;
        const p = ort(k), d = Math.hypot(p[0] - zuletzt[0], p[1] - zuletzt[1]);
        if (d < nah) { nah = d; wolf = p; }
      });
      if (wolf) zuletzt = wolf;
      spur.push({ s: +((performance.now() - t0) / 1000).toFixed(1), ich: ort(o), wolf, ...leute,
        knoten: document.querySelector('[data-knoten]')?.getAttribute('data-knoten') ?? undefined });
    }, 500);
  }, Object.keys(STUECK?.plaetze ?? {}));
}

async function fuehre(seite: Page, s: Schritt) {
  const region = (await spiel(seite)).region as string;
  await stelleWelt(region);
  gehend = !!s.langsam;
  if (s.neuladen) {
    const { x, z } = await probe(await bindeFigur(seite));
    await laufe(seite, meter(ORTE.get('dorf-magd')!.ort, region), 5, p => d2([p.x, p.z], [x, z]) > s.neuladen!, 'Neuladen');
    await seite.evaluate(() => window.dispatchEvent(new Event('pagehide')));
    await seite.waitForTimeout(700);
    writeFileSync(ablage + '/spur-vor-laden-' + lauf.schritt + '.json', JSON.stringify(await seite.evaluate(() => (window as any).__spur ?? [])));
    gebunden = null;
    await seite.reload({ waitUntil: 'domcontentloaded' });
    await spielbar(seite); await warteAufSpielszene(seite);
    await beobachte(seite);
    melde('Neu geladen', (await spiel(seite)).position);
  } else if (s.bildzeit) {
    const { ort, sekunden } = s.bildzeit;
    await laufe(seite, ort, 2, p => d2([p.x, p.z], ort) < 3, 'Bildzeit');
    const z: number[] = await seite.evaluate((ms: number) => new Promise(ok => { const t: number[] = [], t0 = performance.now(); let v = t0;
      const f = (n: number) => { t.push(n - v); v = n; if (n - t0 < ms) requestAnimationFrame(f); else ok(t.slice(1)); }; requestAnimationFrame(f); }), sekunden * 1000);
    z.sort((a, b) => a - b);
    melde('Bildzeit', { median: +z[z.length >> 1].toFixed(1), p95: +z[Math.floor(z.length * .95)].toFixed(1), bilder: z.length });
    await seite.screenshot({ path: ablage + '/bildzeit.png' });
  } else if (s.gehe) {
    const ort = ORTE.get(s.gehe)!;
    assert.equal(ort.region, region, 'Ort in anderer Region: ' + s.gehe);
    const halt = (p: any) => p.ort === s.gehe;
    try { await laufe(seite, meter(ort.ort, region), 5, halt, s.gehe); }
    catch (e) {
      if (!(e as Error).message.startsWith('Am Wegende')) throw e;
      if (!ort.abends || STUECK) {
        // D864: Sie geht ihren Tag. Wer wartet, trifft sie, spätestens nach einer Runde.
        melde('Unterwegs, warten', s.gehe);
        await seite.waitForFunction((n: string) => document.querySelector('[data-ort]')?.getAttribute('data-ort') === n, s.gehe, { timeout: Math.max(1000, Math.min(240_000, frist - Date.now())) })
          .catch(() => { throw new Etappenende(); });
        return rede(seite, s.gehe, s);
      }
      melde('Abends anderswo', ort.abends);
      const anderswo = ORTE.get(ort.abends);
      await laufe(seite, meter(anderswo?.ort ?? ort.abends, region), 5, halt, s.gehe + ' (abends)');
    }
    await rede(seite, s.gehe, s);
  } else if (s.fund) {
    const f = FUNDE.get(s.fund)!;
    if (!(await spiel(seite)).fragmente.includes(f.id)) {
      let letzte = 0, da = false;
      // Am Bauwerk zählt der kurze Leseabstand. Die Ortsakte kennt den Durchgang durch die Tür.
      const tuer = DURCHGAENGE.find(d => d.fragment === f.id);
      assert(tuer || !f.leseabstandAmBauwerk, 'Durchgang fehlt: ' + f.id);
      await laufe(seite, tuer ? tuer.aussen : meter(f.ort, region), tuer ? 2.5 : 6.5, async p => {
        if (p.dialog || Date.now() - letzte > 1500) { letzte = Date.now(); da = (await spiel(seite)).fragmente.includes(f.id); }
        return da;
      }, s.fund, !!tuer, tuer && [tuer.aussen, tuer.innen]);
    }
    await seite.waitForTimeout(400);
    await seite.screenshot({ path: ablage + '/' + String(lauf.schritt).padStart(2, '0') + '-' + s.fund + '.png' });
    if ((await seite.getByRole('dialog').count())) await seite.keyboard.press('Escape');
    melde('Fund', s.fund);
  } else if (s.regent) {
    const r = REGENTEN.get(s.regent)!;
    if (s.aktion === 'vorbereiten') {
      const [start] = lies('tools/mess/' + (region === 'fahlmoos' ? 'moorfang' : 'wehrfang') + '-punkte.json')[0].punkte as Punkt[];
      await laufe(seite, start, .6, p => d2([p.x, p.z], start) < .6, 'Kampfvorbereitung ' + s.regent, true);
    }
    const knopf = { reinigen: /Mit Reinkulturen reinigen/, nachreinigen: 'Reinkulturen einsetzen', stellen: 'Stellen', vorbereiten: 'Regentenkampf vorbereiten' }[s.aktion!];
    const b = seite.getByRole('button', { name: knopf, exact: typeof knopf === 'string' });
    await laufe(seite, meter(r.ort, region), 8, () => b.isVisible(), s.regent);
    const vor = await spiel(seite);
    await seite.screenshot({ path: ablage + '/' + String(lauf.schritt).padStart(2, '0') + '-' + s.regent + '.png' });
    if (s.aktion === 'vorbereiten') {
      const vorbereiten = region === 'fahlmoos' ? (await import('./moorfang.mjs')).bereiteMoorfaengeVor
        : (await import('./wehrfang.mjs')).bereiteWehrfaengeVor;
      await (vorbereiten as any)({ seite, daten }, { warteFassungen });
    } else {
      if (s.aktion === 'stellen' && region === 'fahlmoos') {
        // @ts-expect-error Reines JavaScript.
        const { spieleAmGelege } = await import('./moorabschluss.mjs');
        await spieleAmGelege(seite, vor.team.length === 3);
      } else await b.click();
      if (s.aktion === 'stellen') {
        if (region === 'oental') await (await import('./wehrkampf.mjs') as any).wehrkampfImBrowser(seite);
        await warte(seite, ([h]) => h?.spiel.besiegt.includes('regent:' + r.id), 'Sieg ' + r.id);
      } else await warte(seite, ([h]) => h?.spiel.geheilt.includes(r.id), 'Heilung ' + r.id);
    }
    melde('Regent ' + s.aktion, { vorher: vor.beutel, nachher: (await spiel(seite)).beutel });
  } else if (s.molch) {
    // @ts-expect-error Reines JavaScript.
    const { reinigeLebendenMolch, sucheAmHalt } = await import('./moorbegegnung.mjs');
    const kampf = seite.locator('[data-kampf]');
    await laufe(seite, s.anker!, 1, p => p.weltkampf && d2([p.x, p.z], s.anker!) < 16 || d2([p.x, p.z], s.anker!) < 1.2, s.molch, true);
    const figur = await bindeFigur(seite);
    if (!await kampf.isVisible()) await sucheAmHalt(seite, figur, kampf, s.anker);
    await seite.screenshot({ path: ablage + '/' + String(lauf.schritt).padStart(2, '0') + '-molch.png' });
    const basis = await liesFassungen(seite, daten.schluessel);
    const r = await reinigeLebendenMolch({ seite, daten }, { warteFassungen }, { id: s.molch, anker: s.anker, figur, basis });
    melde('Gereinigt', { id: s.molch, art: r.ereignis.art });
  } else if (s.fang) {
    if (!(await spiel(seite)).gefangen.includes(s.fang)) await fange(seite, s.fang, region);
    melde('Gefangen', s.fang);
  } else if (s.wolf) {
    const id = STUECK.wolf.id, platz = meter(STUECK.wolf.mulde.ort, region);
    await laufe(seite, platz, 2, p => p.weltkampf && d2([p.x, p.z], platz) < 25, 'Wolf der Mulde');
    await seite.screenshot({ path: ablage + '/' + String(lauf.schritt).padStart(2, '0') + '-wolf.png' });
    // @ts-expect-error Reines JavaScript.
    const { spieleWolf } = await import('./wolfkampf.mjs');
    const r = await spieleWolf(seite, s.wolf);
    const feld = s.wolf === 'reinigen' ? 'gereinigt' : 'besiegt';
    await warte(seite, ([h]) => h?.spiel[feld].includes(id), 'Wolf ' + s.wolf);
    await beobachte(seite);
    melde('Wolf ' + s.wolf, { zuege: r.spur.length, leben: r.letztes?.leben });
  } else if (s.enden) {
    await spieleEnden(seite, s.enden);
  } else if (s.uebergang) {
    const nachbar = lies('content/regions/' + region + '.json').nachbarn.find((n: any) => n.region === s.uebergang);
    const z = nachbar.seite === 'nord' ? -welt.halbT + 9 : welt.halbT - 9;
    const b = seite.locator('button').filter({ hasText: new RegExp(lies('content/regions/' + s.uebergang + '.json').name) });
    const jetzt = (await spiel(seite)).position;
    const x = Math.max(-welt.halbB + 60, Math.min(welt.halbB - 60, nachbar.seite === 'nord' ? 0 : jetzt[0]));
    await laufe(seite, [x, z], 8, () => b.first().isVisible(), 'Rand ' + s.uebergang, false,
      // Der Regionswechsel meldet sich erst, wenn die Figur gegen die Kartenkante läuft.
      [[x, Math.sign(z) * (welt.halbT + 10)]]);
    await seite.keyboard.press('f');
    const dialog = seite.getByRole('dialog', { name: /reisen\?/ });
    await dialog.waitFor();
    await seite.waitForTimeout(600);
    await dialog.getByRole('button', { name: 'Reisen', exact: true }).click();
    await seite.waitForURL((u: URL) => u.searchParams.get('region') === s.uebergang);
    await spielbar(seite);
    await warte(seite, ([h]) => h?.spiel.region === s.uebergang, 'Ankunft ' + s.uebergang);
    melde('Übergang', s.uebergang);
  }
}

async function fange(seite: Page, id: string, region: string) {
  const { wehrteam, fangeWehrtierImBrowser } = await import('./wehrkampf.mjs') as any;
  const tier = wehrteam.find((t: any) => t.id === id);
  const regent = REGENTEN.get(lies('content/regions/' + region + '.json').regent)!;
  const vorbereiten = seite.getByRole('button', { name: 'Regentenkampf vorbereiten', exact: true });
  const beenden = seite.getByRole('button', { name: 'Regentenvorbereitung beenden', exact: true });
  await laufe(seite, meter(regent.ort, region), 8, () => vorbereiten.isVisible(), regent.id);
  await vorbereiten.click(); await beenden.waitFor();
  for (let versuch = 1; ; versuch++) {
    let runde = false;
    await laufe(seite, tier.punkt, 2, p => (runde = p.runde) || d2([p.x, p.z], tier.punkt) < 2.5, tier.name);
    if (!runde) runde = await seite.locator('[data-kampf-ausloeser]').first().waitFor({ timeout: 8000 }).then(() => true, () => false);
    if (runde && await seite.getByText(tier.name, { exact: true }).count()) break;
    assert(versuch < 6, 'Keine Begegnung mit ' + id);
    melde('Anderes Tier', versuch);
    if (runde) await seite.getByRole('button', { name: 'Zurückziehen', exact: true }).click();
    await seite.waitForTimeout(1500);
  }
  await seite.screenshot({ path: ablage + '/' + String(lauf.schritt).padStart(2, '0') + '-fang.png' });
  await fangeWehrtierImBrowser(seite, tier);
  await warte(seite, ([h]) => h?.spiel.gefangen.includes(id), 'Fang ' + id);
  await beenden.click(); await beenden.waitFor({ state: 'hidden' });
}

/** Lädt mit dem Schalter neu, geht zum Rohr, spielt jedes offene Ende bis zum Schluss und lädt ohne Schalter zurück. */
async function spieleEnden(seite: Page, offen: string[]) {
  const daten_ = lies('content/enden.json'), vorher = await spiel(seite);
  const inhalt = ({ position, orte, ...rest }: any) => rest;
  await seite.evaluate(() => window.dispatchEvent(new Event('pagehide')));
  await seite.waitForTimeout(700);
  await seite.goto(server.ursprung + '/?region=' + daten_.ort.region + '&enden=1', { waitUntil: 'domcontentloaded' });
  await spielbar(seite); await warteAufSpielszene(seite);
  await laufe(seite, meter(daten_.ort.ort, daten_.ort.region), 4, p => p.ort === daten_.ort.id, daten_.ort.name);
  const bild = (n: string) => seite.screenshot({ path: ablage + '/' + String(lauf.schritt).padStart(2, '0') + '-' + n + '.png' });
  for (const id of offen) {
    await seite.waitForTimeout(500); await seite.keyboard.press('f');
    const dialog = seite.getByRole('dialog');
    await dialog.getByText(daten_.ort.offen, { exact: true }).waitFor({ timeout: 8000 });
    await bild('entscheidung');
    for (const e of daten_.enden) {
      const soll = offen.includes(e.id);
      assert.equal(await dialog.getByRole('button', { name: e.knopf, exact: true }).count(), soll ? 1 : 0, e.id + ' offen?');
      assert.equal(await dialog.getByText(e.verschlossen, { exact: true }).count(), soll ? 0 : 1, e.id + ' verschlossen?');
    }
    const ende = daten_.enden.find((e: any) => e.id === id);
    await dialog.getByRole('button', { name: ende.knopf, exact: true }).click();
    for (const text of ende.bilder) {
      await dialog.getByText(text, { exact: true }).waitFor();
      if (text === ende.bilder[0]) await bild('ende-' + id);
      await dialog.getByRole('button', { name: 'Weiter', exact: true }).click();
    }
    await dialog.getByRole('button', { name: 'Zurück vor die Entscheidung', exact: true }).click();
    await dialog.waitFor({ state: 'hidden' });
    assert.deepEqual(inhalt(await spiel(seite)), inhalt(vorher), 'Das Ende hat den Spielstand verändert');
    melde('Ende gespielt', id);
  }
  await seite.evaluate(() => window.dispatchEvent(new Event('pagehide')));
  await seite.waitForTimeout(700);
  await seite.goto(server.ursprung + '/?region=' + daten_.ort.region, { waitUntil: 'domcontentloaded' });
  await spielbar(seite); await warteAufSpielszene(seite);
}

// Notbremse: Eine hängende Seite darf die Messsperre nicht festhalten. Der gesicherte Schritt bleibt erhalten.
setTimeout(() => { console.log('NOTBREMSE'); process.exit(3); }, Number(wahl.sekunden) * 1000 + 45_000).unref();

const { chromium } = await playwright();
const server = await bereitstellen(wahl.dist, false, Number(wahl.anschluss));
const browser = await chromium.launch({ args: ['--disable-background-networking', '--use-angle=metal',
  '--enable-gpu-rasterization', '--ignore-gpu-blocklist', ...(wahl.ohnetakt ? ['--disable-gpu-vsync', '--disable-frame-rate-limit'] : [])] });
let ausgang = 0;
try {
  const kontext = await browser.newContext({ viewport: { width: 960, height: 540 },
    ...(existsSync(standDatei) ? { storageState: standDatei } : {}) });
  kontext.setDefaultTimeout(30_000);
  // esbuild (tsx) setzt in übergebenen Funktionen einen Namenshelfer ein, den die Seite nicht kennt.
  await kontext.addInitScript('globalThis.__name = f => f');
  const seite = await kontext.newPage();
  seite.on('pageerror', (e: Error) => melde('Seitenfehler', e.message));
  if (wahl.pad) pad = await alsPad(seite, { drehrate: 2.4, totzone: .15 });
  await seite.goto(server.ursprung + (STUECK ? '/?stueck=1' + (wahl.schalter && '&' + wahl.schalter) : '/'), { waitUntil: 'domcontentloaded' });
  if (!lauf.etappen) await klick(seite.getByRole('button', { name: 'Aufbrechen', exact: true }));
  await spielbar(seite);
  await warte(seite, ([h]) => !!h?.spiel.held, 'Figur bestätigt');
  await warteAufSpielszene(seite);
  lauf.etappen++;
  melde('Bereit', { region: (await spiel(seite)).region, position: (await spiel(seite)).position });
  const sichern = async () => {
    await seite.evaluate(() => window.dispatchEvent(new Event('pagehide')));
    await seite.waitForTimeout(700);
    await kontext.storageState({ path: standDatei, indexedDB: true });
    writeFileSync(laufDatei, JSON.stringify(lauf, null, 1));
    writeFileSync(ablage + '/spiel.json', JSON.stringify(await spiel(seite), null, 1));
  };
  try {
    for (let erster = true; lauf.schritt < schritte.length && Date.now() < frist - 15_000; erster = false) {
      const s = schritte[lauf.schritt];
      // Fang und Kampf lassen sich nicht unterbrechen, die gehen nur mit genug Rest los.
      if (!erster && (s.fang || s.molch || s.wolf || s.enden || s.aktion === 'stellen') && Date.now() > frist - 130_000) break;
      if (!erster && s.frisch) break;
      await fuehre(seite, schritte[lauf.schritt]);
      lauf.schritt++;
      await kontext.storageState({ path: standDatei, indexedDB: true });
    }
  } catch (e) {
    if (!(e instanceof Etappenende)) {
      ausgang = 1; melde('Abbruch', (e as Error).message);
      await seite.screenshot({ path: ablage + '/abbruch.png' }).catch(() => {});
    }
  }
  const spur = await seite.evaluate(() => (window as any).__spur ?? null).catch(() => null);
  if (spur) writeFileSync(ablage + '/spur-' + lauf.etappen + '.json', JSON.stringify(spur));
  if (pad?.fehlt.size) melde('Ohne Padknopf', Object.fromEntries(pad.fehlt));
  lauf.sekunden += Math.round((Date.now() - beginn) / 1000);
  await sichern();
  console.log(lauf.schritt === schritte.length ? 'FERTIG' : 'WEITER', lauf.schritt + '/' + schritte.length, Math.round(lauf.meter) + ' m', lauf.sekunden + ' s');
} finally { await browser.close(); await server.schliesse(); }
process.exit(ausgang);
