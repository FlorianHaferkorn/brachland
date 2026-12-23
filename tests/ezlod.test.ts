/** Unterbrochene Baum-LOD-Blenden behalten Deckung und benoetigen hoechstens drei Stufen. */
import assert from 'node:assert/strict';
import { BoxGeometry, BufferAttribute, BufferGeometry, InstancedMesh, MeshBasicMaterial, Scene } from 'three';
import { EZ_BLEND_DAUER, EZ_STUFEN, EzPufferlager, ezGewichte, ezIntervall, ezWechsel, setzeEzBelegung, teileEzIndizes } from '../src/scenes/ezlod.js';
import type { EzStufe, EzVerlauf } from '../src/scenes/ezlod.js';

const nahe = (a: number, b: number) => Math.abs(a - b) < 1e-10;
function pruefe(verlauf: EzVerlauf, zeit: number): void {
  const gewichte = ezGewichte(verlauf, zeit);
  assert.ok(nahe(gewichte.reduce((a, b) => a + b, 0), 1), 'Gesamtdeckung bleibt 1');
  const t = Math.max(0, Math.min(1, (zeit - verlauf.beginn) / EZ_BLEND_DAUER));
  let rand = 0;
  for (let i = 0; i < EZ_STUFEN.length; i++) {
    const [a, b, c, d] = ezIntervall(verlauf, EZ_STUFEN[i]);
    const unten = a + (c - a) * t, oben = b + (d - b) * t;
    assert.ok(nahe(unten, rand), 'Ditherintervalle ohne Luecke oder Ueberlappung');
    assert.ok(nahe(oben - unten, gewichte[i]), 'Ditherintervall entspricht dem Stufengewicht');
    rand = oben;
  }
  assert.ok(nahe(rand, 1), 'Ditherintervalle decken den gesamten Bereich');
}

// Drei verschiedene Stufen innerhalb einer Blende, auch mit sofortigem Rueckweg.
let lauf = ezWechsel('fern', 'mittel', 0);
for (const t of [0, 0.1, 0.4, 0.8, 1]) pruefe(lauf, t);
const vorUnterbrechung = ezGewichte(lauf, 0.2);
lauf = ezWechsel('mittel', 'nah', 0.2, lauf);
assert.deepEqual(ezGewichte(lauf, 0.2), vorUnterbrechung, 'kein Sprung beim zweiten Wechsel');
assert.ok(lauf.start.every(x => x > 0) === false, 'neue Zielstufe hat vor dem Einblenden noch Anteil null');
pruefe(lauf, 0.2); pruefe(lauf, 0.4);
const vorRueckkehr = ezGewichte(lauf, 0.4);
lauf = ezWechsel('nah', 'fern', 0.4, lauf);
assert.deepEqual(ezGewichte(lauf, 0.4), vorRueckkehr, 'Rueckkehr behaelt alle drei Anteile');
assert.ok(lauf.start.every(x => x > 0), 'alle drei Stufen werden beim Richtungswechsel erhalten');
for (const t of [0.4, 0.6, 1.2, 2]) pruefe(lauf, t);
assert.deepEqual(ezGewichte(lauf, 2), [0, 0, 1], 'alte Stufen verschwinden nach Blenddauer');

// Wiederholte schnelle Wechsel duerfen weder Deckung verlieren noch Zustand anwachsen lassen.
let vorher: EzStufe = 'fern';
for (let i = 1; i <= 1000; i++) {
  const ziel = EZ_STUFEN[i % 3], zeit = 2 + i * 0.07;
  const alteAnteile = ezGewichte(lauf, zeit);
  lauf = ezWechsel(vorher, ziel, zeit, lauf);
  assert.deepEqual(lauf.start, alteAnteile);
  assert.equal(lauf.start.length, 3);
  pruefe(lauf, zeit); pruefe(lauf, zeit + 0.035);
  vorher = ziel;
}
console.log('EZ-LOD: unterbrochene und 1000 schnelle Wechsel, Deckung und Zeitgrenzen geprueft.');

// Wiederholte Zellwechsel behalten dieselben GPU-Objekte einschließlich ihrer VAOs.
const entsorgt: number[] = [];
const lager = new EzPufferlager<string, number>(3, 24, p => entsorgt.push(p));
lager.lagere('buche:nah', 12, 1);
lager.lagere('buche:nah', 4, 2);
lager.lagere('buche:fern', 6, 3);
assert.equal(lager.hole('buche:nah', 13), undefined);
assert.equal(lager.hole('fichte:nah', 3), undefined);
for (let wechsel = 0; wechsel < 100; wechsel++) {
  assert.equal(lager.hole('buche:nah', 3), 2);
  lager.lagere('buche:nah', 4, 2);
}
assert.deepEqual(entsorgt, []);
lager.lagere('fichte:nah', 10, 4);
assert.deepEqual(entsorgt, [1]);
lager.lagere('buche:fern', 30, 5);
assert.deepEqual(entsorgt, [1, 5]);
lager.lagere('klein', 1, 6);
assert.deepEqual(entsorgt, [1, 5, 3]);
lager.leere();
lager.leere();
assert.deepEqual(entsorgt, [1, 5, 3, 2, 4, 6]);

// Bei schneller Wiederbelegung sind beide Schattenwerfer im selben Bild wieder sichtbar.
const szene = new Scene(), geo = new BoxGeometry(), material = new MeshBasicMaterial();
const paar = { stamm: new InstancedMesh(geo, material, 7), laub: new InstancedMesh(geo, material, 7) };
szene.add(paar.stamm, paar.laub);
for (const anzahl of [7, 0, 2, 0, 0, 1]) {
  setzeEzBelegung(paar, anzahl);
  const sichtbar: number[] = [];
  szene.traverseVisible(o => { if (o instanceof InstancedMesh) sichtbar.push(o.count); });
  assert.deepEqual(sichtbar, anzahl ? [anzahl, anzahl] : []);
  assert.equal(paar.stamm.count, anzahl);
  assert.equal(paar.laub.count, anzahl);
}
paar.stamm.dispose(); paar.laub.dispose(); geo.dispose(); material.dispose();

// Zwei verschiedene Samen dürfen ihre Dreiecksfolge nur bei exakter Übereinstimmung teilen.
const mitIndex = (werte: Uint16Array | Uint32Array) => new BufferGeometry().setIndex(new BufferAttribute(werte, 1));
const links = mitIndex(new Uint16Array([0, 1, 2])), gleich = mitIndex(new Uint16Array([0, 1, 2]));
const anders = mitIndex(new Uint16Array([0, 2, 1])), breit = mitIndex(new Uint32Array([0, 1, 2]));
const leer = new BufferGeometry();
teileEzIndizes([links, gleich, anders, breit, leer]);
assert.equal(gleich.index, links.index);
assert.notEqual(anders.index, links.index);
assert.notEqual(breit.index, links.index);
assert.equal(leer.index, null);
