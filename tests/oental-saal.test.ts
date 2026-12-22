import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { Auftrag, Ort, Region } from '../src/data/schema.js';
import { baueKollision } from '../src/spieler/kollision.js';
import { beiGeber } from '../src/spiel/auftraege.js';
import { lehrankunft } from '../src/spiel/lehrstrecke.js';
import { LEERER_STAND } from '../src/spiel/spielstand.js';
import { baueHoehenfeld } from '../src/world/lod.js';
import { entpackeWelt } from '../src/world/osm.js';
import magdRoh from '../content/orte/dorf-magd.json';
import saalRoh from '../content/orte/terrasse-saal.json';
import wirtRoh from '../content/orte/dorf-wirt.json';
import kerbeRoh from '../content/auftraege/die-letzte-kerbe.json';

const magd = Ort.parse(magdRoh);
const saal = Ort.parse(saalRoh);
const wirt = Ort.parse(wirtRoh);

test('Magd nennt die Rast am Saal auch bei übersprungener Lehrstrecke und beim Wiedersehen', () => {
  const erstsatz = lehrankunft(magd.region, magd.id, []);
  for (const zeile of [erstsatz, magd.text, magd.textAbend]) {
    assert.ok(zeile?.includes('Saal') && zeile.includes('Querholz') && zeile.toLowerCase().includes('rasten'));
  }
  assert.equal(lehrankunft(magd.region, magd.id, [magd.id]), undefined);
  assert.equal(magd.abends, wirt.id);
  assert.equal(saal.art, 'zuflucht');
});

test('der Hinweis im Saal führt zu einem vorhandenen und von der Rast unabhängigen Auftrag', () => {
  const auftrag = Auftrag.parse(kerbeRoh);
  assert.equal(auftrag.geber, wirt.id);
  assert.deepEqual(auftrag.ziel, { art: 'finde', fragment: 'pegellatte' });
  assert.match(saal.text, /Wirt gegenüber.*Pegellatte/);
  const ohneRast = beiGeber([auftrag], wirt.id, LEERER_STAND.auftraege, LEERER_STAND);
  const nachRast = { ...LEERER_STAND, letzteZuflucht: saal.id };
  assert.equal(ohneRast[0]?.lage, 'offen');
  assert.deepEqual(beiGeber([auftrag], wirt.id, nachRast.auftraege, nachRast), ohneRast);
});

test('Saalpfahl und Zufahrt sind trocken und liegen außerhalb der Gebäudegrundrisse', () => {
  const lies = (pfad: string) => JSON.parse(readFileSync(new URL(`../${pfad}`, import.meta.url), 'utf8'));
  const welt = entpackeWelt(lies('public/world/oental.json').welt);
  const region = Region.parse(lies('content/regions/oental.json'));
  const feld = baueHoehenfeld(welt, undefined, undefined, region.nahhoehen);
  const [sued, west, nord, ost] = welt.bbox;
  const meter = ([lat, lon]: [number, number]): [number, number] => [
    ((lon - west) / (ost - west) - 0.5) * feld.breiteMeter,
    ((nord - lat) / (nord - sued) - 0.5) * feld.tiefeMeter,
  ];
  const kollision = baueKollision([], welt, feld.breiteMeter, feld.tiefeMeter);
  const pfahl = meter(saal.ort);
  const zufahrt = welt.wege.filter(weg => weg.art === 'service').flatMap(weg => weg.punkte.map(meter))
    .find(([x, z]) => Math.hypot(x - pfahl[0], z - pfahl[1]) < 7);
  assert.ok(zufahrt, 'Der Rastbereich muss bis zur Zufahrt reichen');
  const schritte = Math.ceil(Math.hypot(zufahrt[0] - pfahl[0], zufahrt[1] - pfahl[1]) * 2);
  for (let i = 0; i <= schritte; i++) {
    const t = i / schritte;
    const x: number = pfahl[0] + t * (zufahrt[0] - pfahl[0]);
    const z: number = pfahl[1] + t * (zufahrt[1] - pfahl[1]);
    const [freiX, freiZ] = kollision.schiebeRaus(x, z);
    assert.ok(Math.hypot(freiX - x, freiZ - z) < 0.01, `Gebäudekollision bei ${x}/${z}`);
    assert.ok(feld.wasserTiefe(x, z) < 0.3, `Waten nötig bei ${x}/${z}`);
  }
  assert.ok(saal.aufwachen);
  const bisher = meter([47.73923, 12.09028]);
  assert.ok(Math.hypot(pfahl[0] + saal.aufwachen[0] - bisher[0] - 12.3,
    pfahl[1] + saal.aufwachen[1] - bisher[1] - 1) < 0.01, 'Der Aufwachpunkt früherer Stände bleibt erhalten');
});
