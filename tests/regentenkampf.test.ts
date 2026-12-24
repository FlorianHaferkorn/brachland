/** D905: Regenten im Echtzeitkampf — Regeln und Fairness. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SCHRITT, blickAuf, loeseTreffer, vorwaerts } from '../src/kampf/echtzeit.js';
import { amKoerper, baueRegentenkampf, moeglich, simuliereRegent } from '../src/spiel/regentenkampf.js';
import { REGENTEN, ladeRegent, regentenkampf } from '../tools/regentsim.js';
import { PROFILE } from '../tools/kampfbot.js';

const steht = (id: string, x: number, z: number, saat = 1) => {
  const { regent, daten } = ladeRegent(id);
  const k = baueRegentenkampf(daten, regent, { x: 0, z: 0, achse: 0 }, { x, z, blick: blickAuf(x, z, 0, 0) }, saat);
  return { ...k, daten, regent, g: k.welt.gegner[0], s: k.welt.spielerin };
};

test('Phasen: kein Hieb überspringt eine, auch kein tödlicher; jede wechselt Element und öffnet ihn', () => {
  for (const id of REGENTEN) {
    const { welt, lauf, daten, regent, g, s } = steht(id, 3, 0);
    const wechsel: number[] = [];
    for (let i = 0; i < 40 && g.phase !== 'gefallen'; i++) {
      s.leben = 100; s.phase = 'aktiv'; s.zeit = 0; s.erreicht = new Set(); s.blick = blickAuf(s.x, s.z, 0, 0);
      s.schlag = { ...s.schlag, schaden: 5000, reichweite: 6, aktiv: 0.2 };
      welt.stopp = 0;
      const vorher = lauf.phase, { ereignisse, treffer } = simuliereRegent(welt, lauf, SCHRITT);
      for (const e of ereignisse) if (e.art === 'phase') {
        wechsel.push(e.phase);
        assert.equal(lauf.phase, vorher + 1);
        assert.equal(g.phase, 'betaeubt'); assert.equal(g.betaeubtFuer, daten.umschalten);
        assert.equal(g.leben, regent.phasen[e.phase].abKpAnteil * daten.leben);
        assert.deepEqual(g.werte.elemente, regent.phasen[e.phase].elemente);
        assert(treffer.every(t => !t.toedlich));
      }
    }
    assert.deepEqual(wechsel, regent.phasen.slice(1).map((_, i) => i + 1), id);
    assert.equal(g.phase, 'gefallen', id);
  }
});

test('Der Flussvater wendet nicht und weicht nicht vom Fleck, die anderen bleiben an der Leine', () => {
  for (const id of REGENTEN) {
    const { welt, lauf, daten, g, s } = steht(id, 4, -9);
    for (let t = 0; t < 40; t += SCHRITT) {
      s.leben = 100; s.haltung = 100;
      const w = t * 0.5; s.x = Math.sin(w) * 9; s.z = -Math.cos(w) * 9 - 6;
      simuliereRegent(welt, lauf, SCHRITT);
      if (daten.fest) assert.deepEqual([g.x, g.z, lauf.achse], [0, 0, 0]);
      else assert(Math.hypot(g.x, g.z) <= daten.leine! + 1e-9);
      assert.equal(g.blick, lauf.achse);
    }
    if (!daten.fest) assert(Math.hypot(g.x, g.z) > 1, `${id} ist nicht gegangen`);
  }
});

test('Niemand steht im Körper, und niemand schiebt ihn', () => {
  for (const id of REGENTEN) {
    const { welt, lauf, daten, g, s } = steht(id, 0.2, 0.3);
    lauf.pause = 99;
    for (let t = 0; t < 1.5; t += SCHRITT) simuliereRegent(welt, lauf, SCHRITT);
    assert(amKoerper(lauf, g, s.x, s.z).rand >= s.werte.radius - 0.01, id);
    if (daten.fest) assert.deepEqual([g.x, g.z], [0, 0]);
  }
});

test('Wahl der Schläge: nach Winkel, Abstand, Phase und Wasser; neben dem Fisch keine Stauwelle', () => {
  const { lauf, g, s } = steht('flussvater', 1.6, 0);
  const namen = (nass: boolean) => moeglich(lauf, g, s, { imWasser: () => nass }).map(x => x.daten.move);
  assert.deepEqual(namen(true), ['wehrschlag']);
  lauf.phase = 2;
  assert.deepEqual(namen(false), ['wehrschlag', 'schlickgriff']);
  assert.deepEqual(namen(true), ['wehrschlag', 'schlickgriff', 'klaerstrom']);
  lauf.phase = 0; s.x = 0; s.z = -8;
  assert.deepEqual(namen(true), ['stauwelle']);
  s.z = 8;
  assert.deepEqual(namen(true), []);
});

test('Der Klärstrom trifft nur im Wasser, und wer während der Ansage hinausgeht, steht sicher', () => {
  for (const nass of [true, false]) {
    const { welt, lauf, g, s } = steht('flussvater', 1.6, 0);
    lauf.phase = 2; lauf.schlaege = lauf.schlaege.filter(x => x.daten.move === 'klaerstrom'); lauf.pause = 0;
    let imWasser = true, schaden = 0;
    for (let t = 0; t < 2.5; t += SCHRITT) {
      if (g.phase === 'vorlauf' && g.zeit > 0.5) imWasser = nass;
      for (const e of simuliereRegent(welt, lauf, SCHRITT, { imWasser: () => imWasser }).treffer) schaden += e.schaden;
    }
    assert.equal(schaden > 0, nass);
    assert(s.leben > 0);
  }
});

test('Er schlägt zur Seite, ohne sich zu drehen, und trifft nur, wohin er zielt', () => {
  const { welt, lauf, g, s } = steht('flussvater', 2, 0);
  lauf.pause = 0;
  let gezielt = false;
  for (let t = 0; t < 1.2; t += SCHRITT) {
    for (const e of simuliereRegent(welt, lauf, SCHRITT).treffer) if (e.auf === s.id && e.schaden > 0) gezielt = true;
    assert.equal(g.blick, 0);
  }
  assert(gezielt);
  // Derselbe Schlag, während die Figur auf die andere Seite gerollt ist: vorbei.
  const [fx, fz] = vorwaerts(lauf.ziel);
  g.phase = 'aktiv'; g.erreicht = new Set(); g.blick = lauf.ziel; s.phase = 'bereit'; s.x = -fx * 2; s.z = -fz * 2;
  assert.equal(loeseTreffer(g, [s]).length, 0);
});

test('Gleiche Saat, gleicher Kampf, egal in welchen Stücken gerechnet', () => {
  const lauf = (dt: number) => {
    const k = steht('brutmutter', 2.5, -4, 7); let n = 0;
    for (let i = 0; i < Math.round(12 / dt); i++) { k.s.leben = 100; n += simuliereRegent(k.welt, k.lauf, dt).ereignisse.length; }
    return [n, k.lauf.zuletzt, k.lauf.wuerfel];
  };
  assert.deepEqual(lauf(SCHRITT), lauf(SCHRITT * 4));
});

test('D1107: Der erste Regent sagt jeden Schlag mindestens eine Sekunde vorher an, den häufigsten am kürzesten', () => {
  const v = ladeRegent('flussvater').daten.schlaege.map(s => [s.move, s.vorlauf] as const).sort((a, b) => a[1] - b[1]);
  assert.equal(v[0][0], 'wehrschlag');
  assert(v[0][1] >= 1, `${v[0][1]} s`);
});

test('Fairness: wer aufpasst, gewinnt mit der Flasche; wer müde ist, hat eine Chance; keiner bleibt stehen', () => {
  const n = 30, quote = (id: string, waffe: 'klinge' | 'speer', p: number, schluecke: number) => {
    const g = ladeRegent(id), e = Array.from({ length: n }, (_, i) => regentenkampf(id, waffe, PROFILE[p], i + 1, schluecke, g));
    assert(e.every(x => x.sieg || x.rest <= 0), `${id}: Patt`);
    return e.filter(x => x.sieg).length / n;
  };
  const muede: number[] = [];
  for (const id of REGENTEN) {
    assert(quote(id, 'klinge', 0, 3) >= 0.75, `${id} aufmerksam`);
    muede.push(quote(id, 'klinge', 1, 3));
    assert(muede.at(-1)! >= 0.25, `${id} müde`);
    assert(quote(id, 'klinge', 1, 0) < 0.6, `${id} ist ohne Flasche zu leicht`);
  }
  assert(muede[2] < muede[0], 'Der letzte Regent ist nicht schwerer als der erste');
});
