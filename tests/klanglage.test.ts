import assert from 'node:assert/strict';
import { test } from 'node:test';
import { klangbeschreibung, klanglage, Schrittzaehler, biomBei, type Raster } from '../src/ton/klanglage.js';
import { hoereUntertitel, meldeUntertitel } from '../src/ton/untertitel.js';
import { untergrundAn } from '../src/spiel/fussspuren.js';
import { schrittquelle, umweltPegel } from '../src/ton/umwelt.js';

// 41×41 Zellen über 400 m: westliche Hälfte Wald, östliche Wiese, ganz im Osten ein Wasserstreifen.
const raster: Raster = { breite: 400, tiefe: 400, biome: Array.from({ length: 41 }, () =>
  Array.from({ length: 41 }, (_, i) => (i < 20 ? 'wald' : i > 36 ? 'wasser' : 'wiese'))) };

test('Das Raster liegt mit x nach Osten und z nach Süden unter den Weltmetern', () => {
  assert.equal(biomBei(raster, -150, 0), 'wald');
  assert.equal(biomBei(raster, 50, 0), 'wiese');
  assert.equal(biomBei(raster, 199, 0), 'wasser');
});

test('Wald hat Blätter und Vögel, freies Land Wind, Wasser rauscht erst in der Nähe', () => {
  const wald = klanglage(raster, -150, 0, 0.4), wiese = klanglage(raster, 60, 0, 0.4), ufer = klanglage(raster, 160, 0, 0.4);
  assert.ok(wald.blaetter > 0.9 && wiese.blaetter < 0.2);
  assert.ok(wiese.wind > wald.wind);
  assert.equal(wald.wasser, 0);
  assert.ok(ufer.wasser > 0.25);
  assert.equal(klangbeschreibung(ufer), 'Wasser rauscht in der Nähe');
});

test('Nachts schweigen die Vögel und die Grillen setzen ein', () => {
  const nacht = klanglage(raster, 60, 0, 0.95);
  assert.equal(nacht.voegel, 0);
  assert.ok(nacht.grillen > 0.4);
  assert.equal(klanglage(raster, 60, 0, 0.4).grillen, 0);
});

test('Schritte folgen dem Weg; Stillstand und Sprünge zählen nicht', () => {
  const z = new Schrittzaehler();
  let gehen = 0;
  for (let i = 0; i <= 100; i++) if (z.schritt(i * 0.09, 0, 0.06)) gehen++;   // 1,5 m/s über 9 m
  assert.ok(gehen >= 11 && gehen <= 12, String(gehen));
  assert.equal(z.schritt(9, 0, 0.06), false);
  assert.equal(z.schritt(500, 0, 0.06), false, 'Reise ist kein Schritt');
});

test('Stumm im Hintergrund und Regler wirken auf die Umgebung', () => {
  assert.equal(umweltPegel(80, 50, false), 0.4);
  assert.equal(umweltPegel(80, 50, true), 0);
  assert.equal(umweltPegel(0, 100, false), 0);
});

test('Dieselbe Untertitelzeile kommt erst nach der Pause wieder', () => {
  const zeilen: string[] = [];
  const ab = hoereUntertitel(u => zeilen.push(u.text));
  meldeUntertitel('a', 10, 100); meldeUntertitel('a', 10, 105); meldeUntertitel('b', 10, 105); meldeUntertitel('a', 10, 111);
  ab();
  assert.deepEqual(zeilen, ['a', 'b', 'a']);
});

test('D1831 · Mit untergrund=0 bleibt der Wegzähler, als Vorgabe nur bis die Sohlen da sind', () => {
  for (const suche of ['', '?untergrund=0', '?fussspuren=1', '?untergrund=1']) {
    const quelle = schrittquelle(untergrundAn(suche)), alt = new Schrittzaehler();
    const an = suche !== '?untergrund=0';
    for (let i = 0; i < 10; i++) assert.equal(quelle.schritt(i*.1, 0, .06), alt.schritt(i*.1, 0, .06));
    const ab = quelle.anmelden();
    assert.equal(quelle.mitSohle(), an);
    for (let i = 10; i < 30; i++) assert.equal(quelle.schritt(i*.1, 0, .06), an ? false : alt.schritt(i*.1, 0, .06));
    ab?.();
    assert.equal(quelle.mitSohle(), false);
    if (an) {
      assert.equal(quelle.schritt(3, 0, .06), false);
      assert.equal(quelle.schritt(3.4, 0, .2), false);
      assert.equal(quelle.schritt(3.8, 0, .2), true);
    }
  }
});
