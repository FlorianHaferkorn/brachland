import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { Auftrag, Fragment, Ort, Regent, Region } from '../src/data/schema.js';
import { lage, type Auftragsstand, type Taten } from '../src/spiel/auftraege.js';
import { auftragsmarke } from '../src/spiel/auftragspeilung.js';

function lade<T extends { id: string }>(bereich: string, schema: { parse: (roh: unknown) => T }) {
  const ordner = new URL(`../content/${bereich}/`, import.meta.url);
  const eintraege = readdirSync(ordner).filter(name => name.endsWith('.json')).sort().map(name => {
    const daten = schema.parse(JSON.parse(readFileSync(new URL(name, ordner), 'utf8')));
    return [daten.id, daten] as const;
  });
  return new Map<string, T>(eintraege);
}
const auftraege = lade('auftraege', Auftrag);
const alle = [...auftraege.values()];
const orte = lade('orte', Ort);
const fragmente = lade('fragmente', Fragment);
const regenten = lade('regenten', Regent);
const regionen = lade('regions', Region);
const zielorte = {
  geber: (id: string) => orte.get(id),
  fund: (id: string) => fragmente.get(id),
  regent: (id: string) => regenten.get(id),
};
const leer: Taten = { fragmente: [], besiegt: [], gereinigt: [], gefangen: [], regenten: [], geheilt: [] };

function finde(id: string) {
  const a = auftraege.get(id);
  assert.ok(a, id);
  return a;
}
function angenommen(a: Auftrag): Record<string, Auftragsstand> {
  const staende: Record<string, Auftragsstand> = { [a.id]: 'angenommen' };
  if (a.vorher) staende[a.vorher] = 'abgeholt';
  return staende;
}
function erfuellt(a: Auftrag): Taten {
  const z = a.ziel;
  switch (z.art) {
    case 'finde': return { ...leer, fragmente: [z.fragment] };
    case 'regent': return { ...leer, regenten: [z.regent] };
    case 'heile': return { ...leer, geheilt: [z.regent] };
    case 'besiege': return { ...leer, besiegt: Array.from({ length: z.anzahl }, (_, i) => `${z.kreatur}:${i}:0`) };
    case 'reinige': return { ...leer, gereinigt: Array.from({ length: z.anzahl }, (_, i) => `${z.kreatur}:${i}:0`) };
  }
}

// Vollständiger Datenabgleich: Jede tatsächliche Auftragsart und jeder Geber in allen Regionen.
const arten = new Set<string>();
const gebiete = new Set<string>();
for (const a of alle) {
  const geber = orte.get(a.geber);
  const region = regionen.get(a.region);
  assert.ok(geber && region, a.id);
  arten.add(a.ziel.art);
  gebiete.add(a.region);
  const staende = angenommen(a);
  const taten = erfuellt(a);
  assert.equal(lage(a, staende, taten), 'erfuellt', a.id);
  assert.deepEqual(auftragsmarke(alle, staende, taten, a.region, zielorte), {
    auftrag: a.id, art: 'abholen', region: a.region, ort: geber.ort, name: `Abholen · ${geber.name}`,
  });
  const [sued, west, nord, ost] = region.bbox;
  assert.ok(geber.ort[0] >= sued && geber.ort[0] <= nord && geber.ort[1] >= west && geber.ort[1] <= ost, a.id);
  assert.equal(auftragsmarke(alle, { ...staende, [a.id]: 'abgeholt' }, taten, a.region, zielorte), undefined, a.id);
  assert.equal(auftragsmarke(alle, {}, taten, a.region, zielorte), undefined, a.id);
}
assert.deepEqual([...arten].sort(), ['besiege', 'finde', 'heile', 'regent', 'reinige']);
assert.deepEqual([...gebiete].sort(), ['aschefeld', 'fahlmoos', 'oental']);

// Lesefund zeigt zunächst auf das Glas und nach dem Lesen auf Hinterauer.
{
  const a = finde('die-karte-hinter-glas');
  const vorher = auftragsmarke(alle, angenommen(a), leer, a.region, zielorte);
  assert.equal(vorher?.art, 'ziel');
  assert.deepEqual(vorher?.ort, fragmente.get('diensthuette-hochrunst')?.ort);
  const danach = auftragsmarke(alle, angenommen(a), erfuellt(a), a.region, zielorte);
  assert.notDeepEqual(vorher?.ort, danach?.ort);
  assert.equal(danach?.name, 'Abholen · Hinterauer, Torfstecherin');
}

// Die Alte wechselt nach dem Fund zwischen Zaun und Wirtshaus. Der frühe Fund allein vergibt kein Ziel.
{
  const a = finde('was-im-heft-steht');
  const alte = orte.get(a.geber)!;
  const wirt = orte.get(alte.abends!)!;
  const heft = fragmente.get('opferstock')!;
  const abendorte = { ...zielorte, abends: true };
  assert.equal(wirt.id, 'dorf-wirt');
  assert.deepEqual(auftragsmarke(alle, angenommen(a), leer, a.region, abendorte)?.ort, heft.ort);
  assert.deepEqual(auftragsmarke(alle, angenommen(a), erfuellt(a), a.region, zielorte)?.ort, alte.ort);
  assert.deepEqual(auftragsmarke(alle, angenommen(a), erfuellt(a), a.region, abendorte), {
    auftrag: a.id, art: 'abholen', region: a.region, ort: wirt.ort,
    name: `Abholen · ${alte.name} · Abendziel ${wirt.name}`,
  });
  assert.equal(auftragsmarke(alle, { [a.vorher!]: 'abgeholt' }, erfuellt(a), a.region, abendorte), undefined);
  assert.equal(auftragsmarke(alle, { [a.id]: 'abgeholt' }, erfuellt(a), a.region, abendorte), undefined);
  const stationFremd = { ...abendorte, geber: (id: string) => id === wirt.id ? { ...wirt, region: 'fahlmoos' } : orte.get(id) };
  assert.deepEqual(auftragsmarke(alle, angenommen(a), erfuellt(a), a.region, stationFremd)?.ort, alte.ort);
  const fest = finde('das-stehende-wasser');
  assert.deepEqual(auftragsmarke(alle, angenommen(fest), erfuellt(fest), fest.region, abendorte)?.ort, orte.get(fest.geber)?.ort);
}

// Zwei verschiedene Molchberichte nach Abholung der Kartenaufgabe. Fänge und Wiederholungen genügen nicht.
{
  const a = finde('ein-gelege-ohne-fahl');
  const faelle = [
    { ...leer, gefangen: ['myzelmolch:110:242', 'myzelmolch:151:252'] },
    { ...leer, gereinigt: ['myzelmolch:110:242'] },
    { ...leer, gereinigt: ['myzelmolch:110:242', 'myzelmolch:110:242'] },
  ];
  for (const t of faelle) assert.equal(auftragsmarke(alle, angenommen(a), t, a.region, zielorte), undefined);
  const zwei = { ...leer, gereinigt: ['myzelmolch:110:242', 'myzelmolch:151:252'] };
  assert.deepEqual(auftragsmarke(alle, angenommen(a), zwei, a.region, zielorte)?.ort, orte.get(a.geber)?.ort);
  assert.equal(auftragsmarke(alle, { [a.id]: 'angenommen' }, zwei, a.region, zielorte), undefined, 'Vorgänger fehlt');
  assert.equal(auftragsmarke(alle, angenommen(a), zwei, 'oental', zielorte), undefined, 'Keine fremde Weltkoordinate');
}

// Standortfeste aktive Regenten bleiben sichtbar. Aktive Heilung und Jagd behalten ihre bisherige Behandlung.
{
  const a = finde('was-unter-dem-torf-bruetet');
  assert.deepEqual(auftragsmarke(alle, angenommen(a), leer, a.region, zielorte)?.ort, regenten.get('brutmutter')?.ort);
  const heilung = finde('was-danach-waechst');
  assert.equal(auftragsmarke(alle, angenommen(heilung), { ...leer, regenten: ['flussvater'] }, heilung.region, zielorte), undefined);
  const jagd = finde('streuner');
  assert.equal(auftragsmarke(alle, angenommen(jagd), leer, jagd.region, zielorte), undefined);
}

// Reihenfolge der markierbaren Aufträge bleibt stabil. Eine manuelle Auswahl folgt ihrem eigenen Rückweg.
{
  const a = finde('das-stehende-wasser');
  const b = finde('bis-zur-kante');
  const staende = { ...angenommen(a), ...angenommen(b) };
  assert.equal(auftragsmarke(alle, staende, erfuellt(a), a.region, zielorte)?.auftrag, b.id);
  assert.equal(auftragsmarke(alle, staende, leer, a.region, zielorte, a.id)?.art, 'ziel');
  const direkt = auftragsmarke(alle, staende, erfuellt(a), a.region, zielorte, a.id);
  assert.equal(direkt?.art, 'abholen');
  assert.deepEqual(direkt?.ort, orte.get(a.geber)?.ort);
  assert.equal(auftragsmarke(alle, { ...staende, [a.id]: 'abgeholt' }, erfuellt(a), a.region, zielorte, a.id)?.auftrag, b.id);
  const beschafft = finde('die-karte-hinter-glas');
  assert.equal(auftragsmarke(alle, { ...staende, ...angenommen(beschafft) }, leer, beschafft.region, zielorte, a.id)?.auftrag, beschafft.id);
}

// Ein Geber, der fehlt oder gerade in einer anderen Region steht, hinterlässt keine alte Fundmarke.
{
  const a = finde('das-stehende-wasser');
  const geber = orte.get(a.geber)!;
  const taten = erfuellt(a);
  assert.equal(auftragsmarke(alle, angenommen(a), taten, a.region, { ...zielorte, geber: () => undefined }), undefined);
  assert.equal(auftragsmarke(alle, angenommen(a), taten, a.region, {
    ...zielorte, geber: () => ({ ...geber, region: 'fahlmoos' }),
  }), undefined);
  const neueStation = orte.get('dorf-schmied')!.ort;
  assert.deepEqual(auftragsmarke(alle, angenommen(a), taten, a.region, {
    ...zielorte, geber: () => ({ ...geber, ort: neueStation }),
  })?.ort, neueStation);
}
console.log(`${alle.length} reale Aufträge, ${arten.size} Auftragsarten und ${gebiete.size} Regionen geprüft. Aktive und manuelle Auswahl geprüft.`);
