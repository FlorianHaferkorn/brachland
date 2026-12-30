/** D1596–D1600. Wetterwirkungen ohne Grafik und ohne Würfe aus dem Wetterlauf. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Gegenstand, Geraete, Move } from '../src/data/schema.js';
import { erstelle, schlag, schaden } from '../src/engine/battle.js';
import { pollenflug } from '../src/engine/wetterelemente.js';
import { wendeAn } from '../src/spiel/gegenstaende.js';
import { geraeteReichweite } from '../src/kampf/geraete.js';
import { KEILER, SPIELERIN, neuerKaempfer, ruesteAus, setzeGeraetAn, simuliere, type Kampfwelt } from '../src/kampf/echtzeit.js';
import geraetedaten from '../content/geraete.json';
import zunderdaten from '../content/gegenstaende/zunder.json';
import lichtbogen from '../content/moves/lichtbogen.json';
import kriechstrom from '../content/moves/kriechstrom.json';
import haltebiss from '../content/moves/haltebiss.json';

const geraete = Geraete.parse(geraetedaten);
const nass = { bodennaesse: 1 };
const tier = () => erstelle({
  id: 'm', name: 'Trafomarder', maxKp: 100, zustand: 'rein', ang: 50, ver: 50, ini: 50,
  elemente: ['alt-tech'], moves: [Move.parse(lichtbogen), Move.parse(kriechstrom)],
});

test('Nur die Stromzüge des Trafomarders erreichen auf nassem Boden knapp verfehlte Ziele', () => {
  const a = tier(), d = tier();
  for (const m of a.moves) {
    assert.ok(schlag(a, d, m, () => .98).fehlschlag);
    assert.ok(schlag(a, d, m, () => .98, { bodennaesse: 0 }).fehlschlag);
    assert.ok(schaden(a, d, m, () => .98, nass) > 0);
    assert.equal(schaden(a, d, m, () => .5, nass), schaden(a, d, m, () => .5));
  }
  assert.ok(schlag(a, d, Move.parse(haltebiss), () => .98, nass).fehlschlag);
  d.phasen = [{ abKpAnteil: 1, elemente: ['wasser'] }];
  assert.ok(schlag(a, d, a.moves[0], () => .98, nass).fehlschlag);
  assert.ok(schlag(d, a, a.moves[0], () => .98, nass).fehlschlag);
});

test('Nur am Boden reicht die Leitung der Litze weiter. Der Treibstab braucht immer Berührung.', () => {
  const g = geraete.find(g => g.id === 'zaungeraet')!;
  const litze = g.aufsaetze.find(a => a.id === 'litze')!, stab = g.aufsaetze.find(a => a.id === 'treibstab')!;
  assert.equal(geraeteReichweite(g, litze, true), litze.reichweite);
  assert.equal(geraeteReichweite(g, litze, true, nass), litze.reichweite + .25);
  assert.equal(geraeteReichweite(g, litze, false, nass), litze.reichweite);
  assert.equal(geraeteReichweite(g, stab, true, nass), stab.reichweite);
});

test('Zunder glimmt im Regen kürzer. Kein Verbrauch bei vollem Fokus.', () => {
  const g = Gegenstand.parse(zunderdaten), t = tier();
  for (const [regen, punkte] of [[0, 4], [1.9, 3], [10, 2]]) {
    t.fokus = 0;
    assert.ok(wendeAn(g, t, undefined, regen).gewirkt);
    assert.equal(t.fokus, punkte);
  }
  t.fokus = 8;
  assert.equal(wendeAn(g, t, undefined, 10).gewirkt, false);
});

test('Beim Breitbrenner bleibt der Gasstoß gleich, nur der Nachbrand nimmt im Regen ab', () => {
  const geraet = geraete.find(g => g.id === 'abflammgeraet')!;
  const aufsatz = geraet.aufsaetze.find(a => a.id === 'breitbrenner')!;
  const stoss = (regen?: number) => {
    const spielerin = neuerKaempfer('ich', SPIELERIN, 0, 0);
    ruesteAus(spielerin, 'klinge');
    const w: Kampfwelt = { spielerin, gegner: [neuerKaempfer('ziel', KEILER, 0, -1.6)],
      ziel: null, friedlich: true, geraet: { geraet, aufsatz, fuellung: 1, vorrat: 0 } };
    assert.equal(setzeGeraetAn(w, regen), 'begonnen');
    const treffer = simuliere(w, 9);
    return { gas: treffer.find(t => t.brand === 'flamme')!.schaden,
      nach: treffer.reduce((s, t) => s + (t.brand === 'nach' ? t.schaden : 0), 0) };
  };
  const vorher = stoss(), regen = stoss(10);
  assert.deepEqual(stoss(0), vorher);
  assert.equal(regen.gas, vorher.gas);
  assert.ok(vorher.nach > 0 && Math.abs(regen.nach / vorher.nach - .7) < 1e-8);
});

test('Pollen beschleunigen aus der Ruhe, folgen dem Wind und sinken mit 3 cm/s', () => {
  const wind = { windX: 3, windZ: -4, regenMmH: 0 };
  const anfang = pollenflug(wind, 1e-6);
  assert.ok(Math.abs(2 * anfang.y / 1e-12 + 9.81) < .002);
  const a = pollenflug(wind, 1), b = pollenflug(wind, 2);
  assert.ok(a.x > 0 && a.x < wind.windX && a.z < 0);
  assert.ok(Math.abs(b.x - a.x - 3) < 1e-10 && Math.abs(b.z - a.z + 4) < 1e-10);
  assert.ok(Math.abs(b.y - a.y + .03) < 1e-10);
  assert.equal(a.freisetzung, 1);
  assert.equal(pollenflug({ ...wind, regenMmH: 5 }, 1).freisetzung, 0);
});
