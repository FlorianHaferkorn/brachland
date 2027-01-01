import { test } from 'node:test';
import { deepEqual, equal, ok } from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { AktionsblickDaten } from '../src/data/schema.js';
import { AKTIONSBLICK_AN, ansprechbar, freieMarke, freieSicht, neueNachsicht, SICHTKNOPF_AN, waehleAktion } from '../src/spieler/aktionsblick.js';
import { baueKollision, SPIELER_RADIUS } from '../src/spieler/kollision.js';
import type { Fundstelle } from '../src/spiel/fundstelle.js';
import type { Weltdaten } from '../src/world/osm.js';
import A from '../content/aktionsblick.json';
import karte from '../content/fragmente/diensthuette-hochrunst.json';

// Prüfaufbau in m. Azimut wie in der Szene (−Z = Norden), Kamera aus GROESSE.
const flach = () => 0;
const grad = Math.PI / 180;
const stelle = (id: string, x: number, z: number, y = 0) => ({ id, position: [x, y, z] as const });
const frei = baueKollision([], undefined, 0, 0, []);
type Lage = Parameters<typeof waehleAktion>[0];
const lage = (werte: Partial<Lage> = {}): Lage => ({
  spieler: { x: 0, y: 0, z: 0 }, augenTiefer: 0, kamera: { x: 0, y: 3.4, z: 6 },
  figurblick: 0, kamerablick: 0, kollision: frei, boden: flach,
  orte: [], ortAb: 7, figuren: new Map(), unterwegs: new Map(),
  funde: [], bodensachen: new Set(), gelesen: new Set(), ...werte,
});

test('Vorgabe aus, gesetzte Maße und Blickwinkel mit gültigem Wechselbereich', () => {
  equal(AKTIONSBLICK_AN, false);
  ok(AktionsblickDaten.safeParse(A).success);
  ok(!AktionsblickDaten.safeParse({ ...A, halbwinkelGrad: 90 }).success);
  ok(!AktionsblickDaten.safeParse({ ...A, wechselGrad: A.halbwinkelGrad }).success);
  ok(!AktionsblickDaten.safeParse({ ...A, probenradius: 0 }).success);
});

test('Rücken, seitlicher Blick, räumliche Reichweite und vor der Figur ein nahes und ein besser angesehenes Ziel', () => {
  const hinten = stelle('wirt', 0, 1), seitlich = stelle('rast', 1, -1), vorn = stelle('magd', 0, -6);
  equal(waehleAktion(lage({ orte: [hinten, seitlich, vorn] }), null), 'magd');
  equal(waehleAktion(lage({ orte: [hinten] }), 'wirt'), null);
  equal(waehleAktion(lage({ orte: [hinten], kamerablick: -Math.PI }), null), 'wirt');
  equal(waehleAktion(lage({ orte: [hinten], figurblick: Math.PI }), null), 'wirt');
  equal(waehleAktion(lage({ orte: [vorn, stelle('rast', 0, -2)] }), null), 'rast');
  equal(waehleAktion(lage({ orte: [stelle('rast', 0, -7)] }), null), null);
  equal(waehleAktion(lage({ orte: [stelle('rast', 0, -3, 7)] }), null), null);
});

test('Bewegte Bewohner, Tageslauf und geschlossene Tür', () => {
  const o = stelle('wirt', 0, 7);
  const l = lage({ orte: [o], unterwegs: new Map([['wirt', [0, -3]]]) });
  equal(waehleAktion(l, null), 'wirt');
  l.orte = [{ ...o, tag: {} }];
  l.figuren = new Map([['wirt', { x: 0, z: -4, zu: true }]]);
  equal(waehleAktion(l, 'wirt'), null);
  l.figuren = new Map([['wirt', { x: 0, z: 4 }]]);
  equal(waehleAktion(l, null), null);
});

test('Fund und Rast teilen die Wahl. Leichter Schwenk hält, deutlicher wechselt. Lesen gibt den Platz frei.', () => {
  const stein = stelle('hof', 1, -4), hof = stelle('hof', -1, -4);
  const l = lage({ orte: [hof], funde: [stein] });
  const schwenk = (winkel: number) => { l.figurblick = l.kamerablick = winkel * grad; };
  schwenk(10);
  equal(waehleAktion(l, null), 'hof');
  for (const w of [-2, 1, -1, 0, -2]) {
    schwenk(w);
    equal(waehleAktion(l, 'hof'), 'hof');
  }
  schwenk(-10);
  equal(waehleAktion(l, 'hof'), stein);
  schwenk(2);
  equal(waehleAktion(l, { ...stein }), stein);
  l.gelesen = new Set([stein.id]);
  equal(waehleAktion(l, stein), 'hof');
  const dicht = stelle('magd', .3, -6);
  equal(waehleAktion(lage({ orte: [dicht, stelle('wirt', 0, -5)] }), 'magd'), 'wirt',
    'Bei weniger als 5° Abstand muss ein gezielter Wechsel möglich bleiben');
  const rand = stelle('stein', 0, -9);
  equal(waehleAktion(lage({ funde: [rand] }), null), rand);
  equal(waehleAktion(lage({ funde: [stelle('stein', 0, -9.001)] }), rand), null);
});

test('Auch eine 1 mm dünne Wand sperrt. Die Kamera kann weder um die Ecke noch durch die Wand anbieten.', () => {
  const welt = { bbox: [-50, -50, 50, 50], gebaeude: [{ art: 'haus', ebenen: 1,
    punkte: [[2, -.5], [2, .5], [2.001, .5], [2.001, -.5]] }] } as Weltdaten;
  const kollision = baueKollision([], welt, 100, 100, []);
  const fund = stelle('karte', 0, -4);
  const l = lage({ kollision, funde: [fund], kamera: { x: 3, y: 2, z: -4 } });
  equal(waehleAktion(l, fund), null, 'Kamera seitlich, Wand vor der Figur');
  l.spieler.x = 2;
  l.kamera.x = 0; l.kamera.z = 1;
  equal(waehleAktion(l, null), null, 'Nur die Kamera ist hinter der Wand');
  l.kamera.x = 2;
  equal(waehleAktion(l, null), fund);
  l.spieler.x = 0;
  l.orte = [stelle('magd', 1, -1)];
  equal(waehleAktion(l, fund), 'magd', 'Offene Alternative');
});

test('Lichtweg über eine niedrige Mauer, beim Ducken verdeckt. Auch Gelände sperrt.', () => {
  const kollision = baueKollision([], undefined, 0, 0, [], false, [[0, -2, 1.45]]);
  const l = lage({ kollision, orte: [stelle('rast', 0, -4)] });
  equal(waehleAktion(l, null), 'rast');
  equal(waehleAktion({ ...l, augenTiefer: .55 }, 'rast'), null);
  equal(waehleAktion({ ...l, boden: (_, z) => z > -3 && z < -1 ? 2 : 0 }, 'rast'), null);
});

test('D1749: „Ansprechen“ nur bei Sicht auf Kopf oder Brust, unter 2 m immer', () => {
  equal(SICHTKNOPF_AN, false);
  const ich = { x: 0, y: 0, z: 0, tiefer: 0 }, wer = { x: 0, z: -5 };
  const wand = (hoch: number, z = -2) => ({ kollision: baueKollision([], undefined, 0, 0, [], false, [[0, z, hoch]]), boden: flach });
  equal(ansprechbar({ kollision: frei, boden: flach }, ich, wer), true);
  equal(ansprechbar(wand(3), ich, wer), false, 'hinter der Hauswand');
  equal(ansprechbar(wand(1.45), ich, wer), true, 'Kopf über der Mauer');
  equal(ansprechbar(wand(1.45), { ...ich, tiefer: .55 }, wer), false, 'geduckt hinter der Mauer');
  equal(ansprechbar(wand(3, -1), ich, { x: 0, z: -1.9 }), true, 'ganz nah');
  equal(ansprechbar({ kollision: frei, boden: (_, z) => z < -2 && z > -4 ? 3 : 0 }, ich, wer), false, 'hinter der Kuppe');
});

test('D1749: Ein Stamm im Vorbeigehen nimmt den Knopf nicht weg, eine halbe Sekunde Wand schon', () => {
  const dt = 1 / 64, bilder = Math.round(A.nachsichtS / dt), n = neueNachsicht();
  const zu = (anzahl: number, id = 'a', gezeigt: string | null = 'a') => Array.from({ length: anzahl }, () => n(id, false, gezeigt, dt));
  equal(n('a', false, null, dt), false, 'verdeckt erscheint er nie neu');
  equal(n('a', true, null, dt), true, 'frei sofort');
  equal(zu(bilder - 1).every(Boolean), true, 'kurz verdeckt');
  equal(n('a', true, 'a', dt), true);
  equal(zu(bilder - 1).every(Boolean), true, 'freie Sicht setzt die Zeit zurück');
  equal(n('a', false, 'a', dt), false, 'nach einer halben Sekunde weg');
  equal(n('a', false, null, dt), false, 'und bleibt weg');
  equal(n('b', true, null, dt), true);
  equal(zu(bilder - 1, 'b', 'b').every(Boolean), true, 'die nächste Person hat ihre eigene Zeit');
});

function region(id: string) {
  const welt: Weltdaten = JSON.parse(readFileSync('public/world/' + id + '.json', 'utf8')).welt;
  const [s, w, n, o] = welt.bbox;
  // Umrechnung wie in nachMetern und tuersturz.test.ts.
  const breite = (o - w) * 111320 * Math.cos((s + n) * Math.PI / 360), tiefe = (n - s) * 111320;
  const kollision = baueKollision([], welt, breite, tiefe, [], true);
  const meter = ([lat, lon]: number[]) => [((lon - w) / (o - w) - .5) * breite, ((n - lat) / (n - s) - .5) * tiefe];
  return { kollision, meter };
}

test('Dienstkarte am echten Hochrunst-Türblatt: lesbar von vorn, von hinten verdeckt und außerhalb von 1,75 m gesperrt', () => {
  const { kollision, meter } = region(karte.region);
  const [x, z] = meter(karte.ort);
  const fund: Fundstelle = { ...stelle(karte.id, x, z), leseabstandAmBauwerk: karte.leseabstandAmBauwerk };
  const l = lage({ kollision, funde: [fund], spieler: { x, y: 0, z: z - 1 }, kamera: { x, y: 3.4, z: z - 7 },
    figurblick: Math.PI, kamerablick: Math.PI });
  equal(waehleAktion(l, null), fund);
  l.spieler.z = z - 1.76;
  equal(waehleAktion(l, fund), null);
  equal(freieSicht(l, { x, y: 1.5, z: z + .2 }, { x, y: A.tuerhoehe, z }), false);
});

test('Geschlossene Häuser: Rastpfahl neben der Tür, Fundstein vor der Wand. Die Marke steht auf ihrem neuen Boden.', () => {
  const { kollision, meter } = region('oental');
  const boden = (x: number, z: number) => x + z;
  let verborgen = 0;
  for (const ordner of ['orte', 'fragmente']) {
    for (const datei of readdirSync('content/' + ordner).filter(f => f.endsWith('.json'))) {
      const o = JSON.parse(readFileSync('content/' + ordner + '/' + datei, 'utf8'));
      if (o.region !== 'oental' || o.art === 'bewohner') continue;
      const [x, z] = meter(o.ort);
      const [u, y, v] = freieMarke(x, z, boden, kollision, SPIELER_RADIUS);
      equal(y, boden(u, v), o.id);
      if (u !== x || v !== z) verborgen++;
      equal(kollision.trifftKugel(u, y + A.zielhoehe, v, A.probenradius, y), false, o.id);
    }
  }
  ok(verborgen > 0);
  const tuer = { x: 0, z: 0, nx: 0, nz: 1, breite: 1, unten: 0, oben: 2 };
  const feld = baueKollision([], undefined, 0, 0, [[0, -2, .5]]);
  deepEqual(freieMarke(0, -2, flach, feld, SPIELER_RADIUS, tuer), [-.5 - SPIELER_RADIUS, 0, SPIELER_RADIUS]);
});
