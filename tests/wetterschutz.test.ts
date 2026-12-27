/** D1600. Schutzsuche ohne Szene, mit den Fußwegen der Bewohner. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Tagesgang } from '../src/bewohner/gang.js';
import { NEUES_GEDAECHTNIS } from '../src/bewohner/gedaechtnis.js';
import { wegZwischen, type Punkt } from '../src/bewohner/tageslauf.js';
import { Spieluhr } from '../src/bewohner/uhr.js';
import { Bewohner, Wetterdaten } from '../src/data/schema.js';
import { Baumdeckung } from '../src/spiel/wetterschutz.js';
import type { Umfeld } from '../src/world/tierkurs.js';

const lies = (pfad: string) => JSON.parse(readFileSync(pfad, 'utf8'));
const { schutz } = Wetterdaten.parse(lies('content/wetter.json'));
const baum = { art: 'laubbaum', position: [0, 0, -6], skalierung: 1 };
const deckung = new Baumdeckung([baum], 10, schutz.stammAbstandM);
const tier = () => ({ x: 0, z: 0, x0: 0, z0: 0, kurs: Math.PI, gang: 0 });
const eben: Umfeld = { hoeheAn: () => 0, tiefeAn: () => 0, schiebeRaus: (x, z) => [x, z] };

test('Das Tier wendet und geht zum Baum, bleibt vor dem Stamm und hält sein Schritttempo ein', () => {
  const l = tier(), dt = .05, tempo = .5;
  assert.equal(deckung.schritt(l, 'spuerfuchs', tempo, dt, eben, true), 'wendet');
  for (let i = 0; i < 600; i++) {
    const { x, z, kurs } = l;
    deckung.schritt(l, 'spuerfuchs', tempo, dt, eben, false);
    assert(Math.abs(l.kurs - kurs) < .1);
    assert(Math.hypot(l.x - x, l.z - z) <= tempo * dt + 1e-10);
  }
  assert.equal(deckung.schritt(l, 'spuerfuchs', tempo, dt, eben, false), 'steht');
  assert(Math.abs(Math.hypot(l.x, l.z + 6) - schutz.stammAbstandM) < .05);
});

test('Keine Abkürzung durch Bach, Wand oder Steilhang. Wassertiere bleiben im Wasser', () => {
  for (const u of [
    { ...eben, tiefeAn: (x: number, z: number) => z < -2 ? .4 : 0 },
    { ...eben, schiebeRaus: (x: number, z: number) => [x, Math.max(-2, z)] as const },
    { ...eben, hoeheAn: (x: number, z: number) => z < -2 ? 3 : 0 },
  ]) assert.equal(deckung.schritt(tier(), 'spuerfuchs', .5, .05, u, true), undefined);
  assert.equal(deckung.schritt(tier(), 'kiemenbiber', .5, .05, eben, true), undefined);
  assert.equal(new Baumdeckung([baum], 5, 1).schritt(tier(), 'spuerfuchs', .5, .05, eben, true), undefined);
});

const person = (id: string) => Bewohner.parse(lies('content/bewohner/' + id + '.json'));
test('Jeder Schutzort ist aus allen Tagesabläufen über eingetragene Fußwege erreichbar', () => {
  for (const [id, dach] of Object.entries(schutz.dach)) {
    const b = person(id);
    for (const plan of b.ablaeufe) for (const block of plan.bloecke) for (const s of block.stationen) {
      const weg = wegZwischen(b, s.platz, dach, p => p);
      assert.deepEqual(weg.at(-1), b.plaetze[dach].ort);
    }
  }
});

test('Die Alte geht bei Regen zum Wirt und bei Trockenheit wieder ihrem Tag nach, ohne Sprung', () => {
  const b = person('dorf-alte'), uhr = new Spieluhr(.3);
  const meter = ([lat, lon]: Punkt): Punkt => [(lon - 12) * 75000, (48 - lat) * 111000];
  let regen = false;
  const gang = new Tagesgang(b, uhr, meter, () => ({
    welt: { fragmente: [], regenten: [], geheilt: [], auftraege: {}, besiegt: [], gereinigt: [], begegnungen: [] },
    auftrag: () => 'offen', gedaechtnis: NEUES_GEDAECHTNIS, tag: .3, jetztMs: 0, waffe: false, tut: 'stehen',
  }), schutz.dach[b.id], () => regen);
  let vor = gang.jetzt(0);
  assert.notEqual(vor.platz, 'tresen');
  for (let s = 1; s <= 300; s++) {
    uhr.schritt(1, s * 1000);
    regen = s <= 150;
    const jetzt = gang.jetzt(s * 1000);
    assert(Math.hypot(jetzt.x - vor.x, jetzt.z - vor.z) <= b.tempo.leer + 1e-8, 'Sprung bei Sekunde ' + s);
    if (s === 150) { assert.equal(jetzt.platz, 'tresen'); assert.equal(jetzt.tempo, 0); }
    vor = jetzt;
  }
  assert.notEqual(vor.platz, 'tresen');
});
