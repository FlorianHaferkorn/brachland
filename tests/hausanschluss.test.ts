/** A-62: Gegenproben an tatsächlich gebauten Walm- und Winkeldächern. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { ladeSpielwelt } from '../tools/spielwelt.js';
import { dachanschluss, innenpunkt, kantenbilanz, lochprobe } from '../tools/hausmessung.js';
import { mitOeffnungen, pruefeLaibungen } from '../tools/laibungen.js';
import { wandprofil } from '../src/world/winkeldach.js';

const spiel = await ladeSpielwelt('oental', 'weltverfall=0&hausheil=1');

test('Walm mit 4 m Einzug und 2 m Anstieg trifft die Stirnwand 1 m hinter der Dachkante', () => {
  const f = { u0: 1, u1: 11, v0: 1, v1: 7, laengsU: true, innenA: false, innenB: false };
  const dach = { f, a0: 0, a1: 12, q0: 0, q1: 8, m: 4, steigung: .5, first: 8, e0: 4, e1: 4 };
  const stirn = wandprofil([dach], [1,1], [1,7], 6);
  assert.ok(stirn.length && stirn.every(p => p.h0 === 6.5 && p.h1 === 6.5));
  // Auf der Diagonalen schneiden sich bei (2,2) die Ebenen der Längsseite und des Walms.
  const schraeg = wandprofil([dach], [1,3], [3,1], 6);
  assert.deepEqual(schraeg.map(p => [p.h0,p.h1]), [[6.5,7],[7,6.5]]);
});

test('Überstand verdeckt keinen fehlenden Giebel und kein offenes Stirnbrett', () => {
  for (const i of [1835, 1057]) {
    const { geo, hausmass } = mitOeffnungen(() => spiel.baueHaus(i));
    assert.ok(geo && hausmass);
    const { umriss, dach } = hausmass;
    const gut = dachanschluss(geo, umriss, dach.traufe);
    assert.ok(gut.spalt < .001 && !gut.unbedeckt && gut.untersicht.size);
    assert.equal(kantenbilanz(geo, gut.untersicht).dachrand, 0);
    // Die Untersicht um 2 cm heben, die Wand und die Stirnbretter bleiben stehen.
    const pos = geo.getAttribute('position');
    for (const t of gut.untersicht) for (let j = t; j < t + 3; j++) pos.setY(j, pos.getY(j) + .02);
    const falsch = dachanschluss(geo, umriss, dach.traufe);
    assert.ok(falsch.spalt > .019 && kantenbilanz(geo, falsch.untersicht).dachrand > 0);
    geo.dispose();
  }
});

test('Die Lochprobe startet hinter dem Glas, auch wenn der Schwerpunkt in einer Laibung liegt', () => {
  const { geo, hausmass, oeffnungen } = mitOeffnungen(() => spiel.baueHaus(1815));
  assert.ok(geo && hausmass);
  const ring = spiel.welt.gebaeude[1815].punkte.map(spiel.nachWelt);
  const [x,z] = innenpunkt(ring)!;
  assert.ok(oeffnungen.fenster.length && oeffnungen.tueren.length);
  for (const o of oeffnungen.fenster) assert.ok(Math.hypot(x-o.x, z-o.z) >= .25);
  const laibung = pruefeLaibungen(geo, oeffnungen);
  assert.equal(laibung.fensterOhne + laibung.tuerenOhne, 0);
  assert.equal(laibung.rueckseitig, 0, 'Auch ohne hauszugang gilt die Sichtseite der Fassade.');
  assert.deepEqual(lochprobe(geo, ring, spiel.boden.hoeheAn), { offen: 0 });
  geo.dispose();
});
