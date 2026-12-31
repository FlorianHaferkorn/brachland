/**
 * D1749: Bleibt mit `?sichtknopf=1` jede Person ansprechbar? Auf den Weltabfragen der Wegsuche, ohne Browser.
 *
 *   node --import tsx tools/mess/ansprechprobe.ts [oental fahlmoos aschefeld]
 *
 * Geprüft wird jeder Platz, jeder Ort eines Tagesablaufs (alle 5 min) und jede Station der Wanderfiguren,
 * dazu der Abendweg zum Wirt ohne `?bewohner=1`: Auf Ringen von
 * 0,75 bis 6,75 m stehen Standplätze, auf denen die Spielfigur frei steht. Bestanden, wenn mindestens einer davon den Knopf
 * zeigt und zu Fuß von mindestens 12 m Entfernung her erreichbar ist (Schritte von 0,4 m, bergauf höchstens 40°). Ohne Bäume in Bewegung, Tiere und andere Personen.
 *
 * Dazu im Vorbeigehen: gerade Wege in 2,5 bis 6 m Abstand, gehend mit 60 Bildern je Sekunde. Gezählt wird, wie oft der Knopf
 * unterwegs verschwindet und wiederkommt, ohne und mit Nachsicht.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { Bewohner, Region } from '../../src/data/schema.js';
import { aufenthalt, aufStrecke, baueFahrplan, zumWirt } from '../../src/bewohner/tageslauf.js';
import { TAG_SEKUNDEN } from '../../src/bewohner/uhr.js';
import { masseAus } from '../../src/spiel/reviere.js';
import { ansprechbar, neueNachsicht } from '../../src/spieler/aktionsblick.js';
import { GEHEN } from '../../src/spieler/tempo.js';
import { ladeGehwelt } from './wegsuche.js';

type Punkt = readonly [number, number];
const lies = (p: string) => JSON.parse(readFileSync(p, 'utf8'));
const alle = (ordner: string) => readdirSync(ordner).filter(f => f.endsWith('.json')).map(f => lies(ordner + '/' + f));

const regionen = process.argv.slice(2);
if (regionen.length !== 1) {
  // Je Region ein eigener Prozess: `ladeGehwelt` verträgt nur eine Karte.
  const aus = (regionen.length ? regionen : ['oental', 'fahlmoos', 'aschefeld'])
    .map(r => spawnSync(process.execPath, ['--import', 'tsx', process.argv[1], r], { stdio: 'inherit' }).status);
  process.exit(aus.some(s => s !== 0) ? 1 : 0);
}

const id = regionen[0], region = Region.parse(lies(`content/regions/${id}.json`)), [sued, west, nord, ost] = region.bbox;
const { breite, tiefe } = masseAus(region.bbox), welt = await ladeGehwelt(id);
const meter = ([lat, lon]: readonly number[]): Punkt => [((lon - west) / (ost - west) - .5) * breite, ((nord - lat) / (nord - sued) - .5) * tiefe];

/** Name → Punkte, auf 1 m gerundet nur einmal. */
const plaetze = new Map<string, Map<string, Punkt>>();
const merke = (wer: string, p: Punkt) => {
  if (Math.abs(p[0]) > welt.halbB || Math.abs(p[1]) > welt.halbT) return;
  const m = plaetze.get(wer) ?? new Map<string, Punkt>();
  plaetze.set(wer, m.set(p.map(Math.round).join(), p));
};
const orte = alle('content/orte').filter(o => o.region === id && o.art === 'bewohner');
for (const o of orte) {
  merke(o.id, meter(o.ort));
  const wirt = orte.find(w => w.id === o.abends), gaeste = orte.filter(g => g.abends === o.abends && g.figur);
  if (!wirt || !gaeste.includes(o)) continue;
  const weg = zumWirt(meter(o.ort), (o.abendweg ?? []).map(meter), meter(wirt.ort), wirt.blick ?? 0, gaeste.indexOf(o), gaeste.length);
  for (let s = 0; s <= weg.meter.at(-1)!; s += 2) { const w = aufStrecke(weg, s); merke(o.id, [w.x, w.z]); }
  merke(o.id, weg.punkte.at(-1)!);
}
for (const roh of alle('content/bewohner')) {
  const b = Bewohner.parse(roh);
  if (!plaetze.has(b.ort)) continue;
  for (const p of Object.values(b.plaetze)) merke(b.ort, meter(p.ort));
  for (const ablauf of b.ablaeufe) {
    const plan = baueFahrplan(b, ablauf, meter);
    for (let s = 0; s < TAG_SEKUNDEN; s += TAG_SEKUNDEN / 288) {
      const a = aufenthalt(b, plan, s, meter);
      if (a.tut !== 'drinnen') merke(b.ort, [a.x, a.z]);
    }
  }
}
for (const f of alle('content/wanderfiguren')) if (f.region === id) for (const s of f.stationen) merke('wanderfigur-' + f.id, meter(s.ort));

const steht = (p: Punkt) => welt.schub(p) < 1e-3 && welt.tiefe(p) < 1.1;
const ring = function* (m: Punkt, von: number, bis: number, schritt: number): Generator<Punkt> {
  for (let r = von; r <= bis; r += schritt) for (let i = 0; i < 24; i++) yield [m[0] + Math.cos(i * Math.PI / 12) * r, m[1] + Math.sin(i * Math.PI / 12) * r];
};
const SCHRITT = .4, WEIT = 12;
/** Von den Standplätzen aus rückwärts nach außen: Kommt man irgendwo auf 12 m Abstand? */
function erreichbar(m: Punkt, gut: readonly Punkt[]): boolean {
  const zu = new Set<string>(), offen: [number, number][] = [];
  const ort = (i: number, k: number): Punkt => [m[0] + i * SCHRITT, m[1] + k * SCHRITT];
  const dazu = (i: number, k: number) => { zu.add(i + ',' + k); offen.push([i, k]); };
  for (const p of gut) {
    const i = Math.round((p[0] - m[0]) / SCHRITT), k = Math.round((p[1] - m[1]) / SCHRITT);
    if (!zu.has(i + ',' + k) && steht(ort(i, k))) dazu(i, k);
  }
  while (offen.length) {
    const [i, k] = offen.pop()!, p = ort(i, k), h = welt.hoehe(p);
    if (Math.hypot(i, k) * SCHRITT >= WEIT) return true;
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (zu.has((i + a) + ',' + (k + b))) continue;
      const q = ort(i + a, k + b);
      if (steht(q) && (h - welt.hoehe(q)) / SCHRITT < .839) dazu(i + a, k + b);
    }
  }
  return false;
}
const AB = 7, BILD = 1 / 60;
const darf = (p: Punkt, m: Punkt) => ansprechbar({ kollision: welt, boden: (x, z) => welt.hoehe([x, z]) }, { x: p[0], y: welt.hoehe(p), z: p[1], tiefer: 0 }, { x: m[0], z: m[1] });
/** Flackern je Person: [Wege, Aussetzer ohne Nachsicht, mit Nachsicht, längste Zeit mit Knopf ohne Sicht]. */
function vorbei(wo: Iterable<Punkt>): [number, number, number, number] {
  let wege = 0, laengst = 0; const aus = [0, 0], tempo = GEHEN;
  for (const m of wo) for (let r = 0; r < 8; r++) for (const seit of [2.5, 3.5, 4.5, 6]) {
    const a = r * Math.PI / 4, c = Math.cos(a), s = Math.sin(a), halb = Math.sqrt(AB * AB - seit * seit), sieht: boolean[] = [];
    for (let l = -halb; l < halb; l += tempo * BILD) { const p: Punkt = [m[0] + c * l - s * seit, m[1] + s * l + c * seit]; if (!steht(p)) { sieht.length = 0; break; } sieht.push(darf(p, m)); }
    if (!sieht.length) continue;
    wege++;
    const nachsicht = neueNachsicht();
    [(frei: boolean) => frei, (frei: boolean, an: boolean) => nachsicht('p', frei, an ? 'p' : null, BILD)].forEach((regel, k) => {
      let an = false, weg = false, blind = 0;
      for (const frei of sieht) {
        const neu = regel(frei, an);
        if (an && !neu) weg = true; else if (!an && neu && weg) aus[k]++;
        an = neu; blind = an && !frei ? blind + BILD : 0; laengst = Math.max(laengst, blind);
      }
    });
  }
  return [wege, aus[0], aus[1], laengst];
}
let rot = 0;
const summe = [0, 0, 0, 0];
for (const [wer, wo] of [...plaetze].sort()) {
  let frei = 0, sicht = 0, engster: { anteil: number; p: Punkt } = { anteil: 1, p: [0, 0] };
  const fehlt: string[] = [];
  for (const m of wo.values()) {
    const stand = [...ring(m, .75, 6.75, .75)].filter(steht);
    const gut = stand.filter(p => ansprechbar({ kollision: welt, boden: (x, z) => welt.hoehe([x, z]) },
      { x: p[0], y: welt.hoehe(p), z: p[1], tiefer: 0 }, { x: m[0], z: m[1] }));
    frei += stand.length; sicht += gut.length;
    if (stand.length && gut.length / stand.length < engster.anteil) engster = { anteil: gut.length / stand.length, p: m };
    const da = erreichbar(m, gut);
    if (!da) fehlt.push(`${m.map(v => v.toFixed(1))} (${gut.length} von ${stand.length} Standplätzen mit Knopf)`);
  }
  const v = vorbei(wo.size > 12 ? [...wo.values()].filter((_, i) => i % Math.ceil(wo.size / 12) === 0) : wo.values());
  for (const i of [0, 1, 2]) summe[i] += v[i];
  summe[3] = Math.max(summe[3], v[3]);
  if (fehlt.length) rot++;
  console.log(`${fehlt.length ? 'FEHLT' : 'ok   '} ${id} ${wer}: ${wo.size} Orte, Knopf auf ${Math.round(100 * sicht / Math.max(1, frei))} % der Standplätze, am engsten ${Math.round(100 * engster.anteil)} % bei ${engster.p.map(v => v.toFixed(0))}${fehlt.length ? ' · nicht erreichbar: ' + fehlt.slice(0, 4).join('; ') : ''} · vorbei: ${v[0]} Wege, Aussetzer ${v[1]} → ${v[2]}`);
}
console.log(`${id}: ${plaetze.size - rot} von ${plaetze.size} Personen überall ansprechbar · ${summe[0]} Wege vorbei, Aussetzer ohne Nachsicht ${summe[1]}, mit ${summe[2]}, längste Zeit ohne Sicht ${summe[3].toFixed(2)} s`);
process.exit(rot ? 1 : 0);
