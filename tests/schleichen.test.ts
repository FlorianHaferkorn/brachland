/** D1441: Die Probe hat ihren eigenen Prozess, damit die Adresse vor der Belegung feststeht. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { Bewegung } from '../src/data/schema.js';
import { BEWEGUNG, GEHEN, RENNEN } from '../src/spieler/tempo.js';
import { WINDRICHTUNG } from '../src/world/bergwiese.js';
import type { Wolfsspur } from '../src/spiel/schleichen.js';
import type { Umfeld } from '../src/world/tierkurs.js';

Object.defineProperty(globalThis, 'location', { value: new URL('http://localhost/?schleichen=1&techniken=1'), configurable: true });
const { duckanteil, entdeckungsabstand, folgeSpur, Grasbestand, SCHLEICHEN_AN, wahrnehmung, wolfsreiz } = await import('../src/spiel/schleichen.js');
const { aktiv, giltIn, kollisionen, standardKarte } = await import('../src/spieler/eingabe.js');
const { knopfCodes } = await import('../src/spieler/gamepad.js');
const { WIRKT } = await import('../src/spiel/techniken.js');
const S = Bewegung.parse(BEWEGUNG).schleichen;
const ort = { x: 0, y: 0, z: 0 };
const wind = (d: number) => ({ x: d * WINDRICHTUNG[0], y: 0, z: d * WINDRICHTUNG[1] });
const eben: Umfeld = { hoeheAn: () => 0, tiefeAn: () => 0, schiebeRaus: (x, z) => [x, z] };
const wolf = () => ({ ...ort, x0: 0, z0: 0, kurs: 0, spur: undefined as Wolfsspur | undefined });

test('B und View sind frei und nur in der Welt belegt', () => {
  assert.ok(SCHLEICHEN_AN && giltIn('ducken', 'welt'));
  assert.ok(!giltIn('ducken', 'kampf_frei') && !giltIn('ducken', 'kampf_ziel'));
  assert.ok(aktiv('ducken', new Set(['KeyB'])));
  assert.ok(aktiv('ducken', knopfCodes(Array.from({ length: 9 }, (_, i) => ({ pressed: i === 8, value: 0 })))));
  assert.ok(!aktiv('ducken', new Set()));
  assert.deepEqual(kollisionen(standardKarte()).filter(k => k.aktionen.includes('ducken')), []);
});

test('Haltung senkt sich und geht beim Loslassen wieder hoch', () => {
  assert.ok(S.tempo < GEHEN);
  assert.ok(!Bewegung.safeParse({ ...BEWEGUNG, schleichen: { ...S, tempo: GEHEN } }).success);
  assert.equal(duckanteil(0, true, S.duckenS / 2), .5);
  assert.equal(duckanteil(.5, true, S.duckenS), 1);
  assert.equal(duckanteil(1, false, S.duckenS), 0);
});

test('Nur höheres Gras am Standpunkt deckt die geduckte Figur, auch am Hang', () => {
  const g = new Grasbestand();
  g.setze(S.halmAbstand + .01, 0, 0, 2);
  g.setze(0, 1, 0, .3);
  g.setze(0, -.5, 0, 1.1);
  assert.ok(g.hoeheBei(ort) < S.hoehe);
  for (const h of [0, g.hoeheBei(ort), S.hoehe]) assert.equal(wahrnehmung(h, true, 0, false).sicht, 9);
  g.setze(0, 0, 0, S.hoehe + .01);
  assert.equal(wahrnehmung(g.hoeheBei(ort), false, 0, false).sicht, 9);
  assert.ok(wahrnehmung(g.hoeheBei(ort), true, 0, false).sicht < 9);
  g.leere();
  assert.equal(g.hoeheBei(ort), 0);
});

for (const [fall, geduckt, richtung, soll] of [
  ['aufrecht', false, 1, 9], ['geduckt gegen den Wind', true, -1, 2.7], ['geduckt mit dem Wind', true, 1, 6.3],
] as const) test(`Entdeckungsabstand ${fall} im hohen Gras: ${soll} m`, () => {
  const reiz = wahrnehmung(1.2, geduckt, S.tempo, false);
  const v = wind(richtung);
  assert.ok(Math.abs(entdeckungsabstand(reiz.sicht, v.x, v.z) - soll) < 1e-10);
  assert.equal(wolfsreiz(reiz, wind(richtung * (soll - .01)), ort), 'entdeckt');
  assert.notEqual(wolfsreiz(reiz, wind(richtung * (soll + .01)), ort), 'entdeckt');
});

test('Tempo verrät den Ort, Leiser Tritt wirkt beim Gehen, nie beim Sprint oder auf den Geruch', () => {
  assert.ok(WIRKT.has('leiser-tritt'));
  const schnell = wahrnehmung(1.2, false, GEHEN, false);
  assert.equal(wolfsreiz(schnell, wind(12), ort), 'rascheln');
  assert.equal(wolfsreiz(wahrnehmung(1.2, false, S.tempo, false), wind(12), ort), 'nichts');
  assert.equal(wahrnehmung(1.2, false, 0, false).rascheln, 0);
  assert.equal(wahrnehmung(0, false, GEHEN, false).rascheln, 0);
  assert.ok(wahrnehmung(1.2, false, GEHEN, true).sicht < schnell.sicht);
  assert.deepEqual(wahrnehmung(1.2, false, GEHEN + 1e-10, true), wahrnehmung(1.2, false, GEHEN, true));
  assert.deepEqual(wahrnehmung(1.2, false, RENNEN, true), wahrnehmung(1.2, false, RENNEN, false));
  assert.equal(wolfsreiz(wahrnehmung(1.2, true, S.tempo, true), wind(6), ort), 'entdeckt');
});

test('Erst hinsehen, dann zum letzten Rascheln, keine Verfolgung ohne Reiz', () => {
  const w = wolf(), p = wind(3.5);
  const reiz = wolfsreiz(wahrnehmung(1.2, true, GEHEN, false), w, p);
  assert.equal(reiz, 'rascheln');
  assert.equal(folgeSpur(w, p, reiz, .1, eben), 'schaut');
  assert.ok(w.kurs < 0 && w.x === 0 && w.z === 0);
  const hier = p.x; p.x = -8;
  for (let i = 0; i < 15; i++) folgeSpur(w, p, 'nichts', .1, eben);
  assert.ok(w.x > 0 && w.z > 0);
  assert.equal(w.spur?.x, hier);
  assert.equal(folgeSpur(w, p, 'nichts', S.spurS, eben), 'ruhig');
  assert.equal(w.spur, undefined);
});

test('Keine Suche durch Wände, tiefes Wasser oder über eine Steilkante', () => {
  for (const hindernis of [{ schiebeRaus: () => [0, 0] as const }, { tiefeAn: () => 2 }, { hoeheAn: (_x: number, z: number) => z * 2 }]) {
    const w = wolf();
    for (let i = 0; i < 25; i++) folgeSpur(w, { ...ort, z: -12 }, 'rascheln', .1, { ...eben, ...hindernis });
    assert.equal(w.z, 0);
  }
});

test('Der Wolf kommt nachsehen und erkennt die stille Figur erst nahe am Geruch', () => {
  const w = wolf(), p = wind(4);
  const still = wahrnehmung(1.2, true, 0, false);
  assert.equal(wolfsreiz(still, w, p), 'nichts');
  folgeSpur(w, p, 'rascheln', .1, eben);
  for (let i = 0; i < 50; i++) {
    const reiz = wolfsreiz(still, w, p);
    if (reiz === 'entdeckt') break;
    assert.equal(reiz, 'nichts');
    folgeSpur(w, p, reiz, .1, eben);
  }
  assert.equal(wolfsreiz(still, w, p), 'entdeckt');
  assert.ok(Math.hypot(w.x - p.x, w.z - p.z) <= 2.7);
});

test('In der Spielszene löst Rascheln auf 3,5 m erst nach dem Nachsehen eine Begegnung aus', async () => {
  const { Vector3 } = await import('three');
  const { bildeKreaturen } = await import('../tools/mess/wehrfang-probe.js');
  const bild = bildeKreaturen(new Set(['k7-wolf']));
  const p = wind(3.5), gras = new Grasbestand();
  gras.setze(p.x, 0, p.z, 1.2);
  const abstaende: number[] = [];
  const szene: Parameters<typeof bild>[0] = {
    vorkommen: [{ id: 'wolf', kreatur: 'k7-wolf', position: [0, 0, 0], drehung: 0, stufe: 1, mutation: 0 }],
    ziel: { current: { position: new Vector3(p.x, 0, p.z) } },
    gras, schritt: { current: { ducken: 1, tempo: S.tempo } },
    hoeheAn: eben.hoeheAn, tiefeAn: eben.tiefeAn, kollision: { schiebeRaus: (x, z) => [x, z] },
    verbraucht: new Set(),
    onBegegnung: (_, x, z) => { abstaende.push(Math.hypot(x - p.x, z - p.z)); return true; },
  };
  bild(szene, 0, .1); // Nahwahl
  const lauf = bild(szene, .1, .1)?.get('wolf');
  assert.ok(lauf && lauf.x === 0 && lauf.z === 0);
  assert.equal(abstaende.length, 0);
  szene.schritt.current.tempo = 0;
  for (let i = 2; i <= 50; i++) bild(szene, i / 10, .1);
  assert.equal(abstaende.length, 1);
  assert.ok(abstaende[0] <= 2.7);
});
