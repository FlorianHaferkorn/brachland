/** D1280: Kein Heimatplatz eines Tiers im Haus, im Wasser (Landtiere) oder über der Gehgrenze. */
import { deepStrictEqual, equal, ok } from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { Kreatur, Regent, Region } from '../src/data/schema.js';
import { entpackeWelt, imPolygon } from '../src/world/osm.js';

const { baueHoehenfeld, hoeheAufFlaeche } = await import('../src/world/lod.js');
const { verteileKreaturen, rueckkehrVorkommen } = await import('../src/world/vorkommen.js');
const { baueHeimatpruefung, berichtigeHeimatplaetze } = await import('../src/world/heimatplatz.js');

const lies = (pfad: string) => JSON.parse(readFileSync(pfad, 'utf8'));
const linien = readdirSync('content/creatures').filter(n => n.endsWith('.json')).map(n => Kreatur.parse(lies('content/creatures/' + n)));
const stueck = lies('content/stueck/der-eimer.json');
const verhaertet: { region: string; id: string; kreatur: string; ort: [number, number] }[] = lies('content/verhaertete.json');
let vorherGesamt = 0, verlegtGesamt = 0, gesamt = 0;

for (const id of ['oental', 'fahlmoos', 'aschefeld']) {
  const region = Region.parse(lies(`content/regions/${id}.json`));
  const welt = entpackeWelt(lies(`public/world/${id}.json`).welt);
  const feld = baueHoehenfeld(welt, undefined, undefined, region.nahhoehen);
  const n = welt.aufloesung - 1;
  const hoeheAn = (x: number, z: number) => hoeheAufFlaeche(feld, x, z);
  const [sued, west, nord, ost] = welt.bbox;
  const meter = ([lat, lon]: readonly number[]): [number, number] =>
    [((lon - west) / (ost - west) - .5) * feld.breiteMeter, ((nord - lat) / (nord - sued) - .5) * feld.tiefeMeter];
  let bestand = verteileKreaturen(welt, linien.filter(k => region.kreaturen.includes(k.id)),
    (i, j) => [(j / n - .5) * feld.breiteMeter, (i / n - .5) * feld.tiefeMeter], hoeheAn, feld.breiteMeter, feld.tiefeMeter);
  if (region.regent) {
    const regent = Regent.parse(lies(`content/regenten/${region.regent}.json`));
    if (regent.nachHeilung) bestand = bestand.concat(rueckkehrVorkommen(regent.nachHeilung, meter(regent.ort),
      k => linien.find(l => l.id === k)?.stufen.length ?? 1, hoeheAn));
  }
  const pruefe = baueHeimatpruefung(welt, feld);
  const fehler = bestand.filter(v => pruefe(v.kreatur, v.position[0], v.position[2]));
  const neu = berichtigeHeimatplaetze(bestand, welt, feld);
  deepStrictEqual(neu.filter(v => pruefe(v.kreatur, v.position[0], v.position[2])).map(v => v.id), [], `${id}: Rest`);
  deepStrictEqual(neu.map(v => [v.id, v.stufe, v.drehung]), bestand.map(v => [v.id, v.stufe, v.drehung]));
  const verlegt = neu.filter((v, i) => v !== bestand[i]);
  equal(verlegt.length, fehler.length, `${id}: nur fehlerhafte Plätze rücken`);
  for (const v of verlegt) equal(v.position[1], hoeheAn(v.position[0], v.position[2]));
  if (id === 'oental') {
    // Der Keiler aus dem Hof: vorher im Grundriss, nachher in keinem.
    const keiler = (liste: typeof bestand) => liste.find(v => v.id.startsWith('wurzelkeiler:47:287'))!.position;
    const haeuser = welt.gebaeude.filter(g => g.punkte.length > 2).map(g => g.punkte.map(p => meter(p)));
    const drin = ([x, , z]: number[]) => haeuser.some(h => imPolygon([x, z], h));
    ok(Math.hypot(keiler(bestand)[0] - 988, keiler(bestand)[2] + 1517) < 1);
    ok(drin(keiler(bestand)), 'Ausgangslage: Keiler im Haus');
    ok(!drin(keiler(neu)), 'Keiler steht frei');
  }
  // Handgesetzte Plätze: Stück und Verhärtete.
  const gesetzt = [...verhaertet.filter(v => v.region === id),
    ...(stueck.region === id ? [{ ...stueck.wolf, ort: stueck.wolf.mulde.ort }, { ...stueck.wolf, ort: stueck.wolf.bach.ort },
      ...(stueck.nachTod ?? [])] : [])];
  deepStrictEqual(gesetzt.flatMap(t => { const f = pruefe(t.kreatur, ...meter(t.ort)); return f ? [`${t.id}: ${f}`] : []; }), [], `${id}: gesetzte Plätze`);
  console.log(`  ${id}: ${bestand.length} Tiere, ${fehler.length} verlegt, ${gesetzt.length} gesetzte geprüft`);
  vorherGesamt += fehler.length; verlegtGesamt += verlegt.length; gesamt += bestand.length;
}
console.log(`ok heimatplatz: ${verlegtGesamt} von ${gesamt} Plätzen verlegt, keiner mehr im Haus, Wasser oder Steilhang`);
