import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { distanz, ladeOentalAntritt, oentalAntritt, pruefeOentalAntritt } from '../tools/mess/oental-antritt-probe.js';

const welt = await ladeOentalAntritt();
const messung = pruefeOentalAntritt(welt);

test('Der Messweg beginnt im regulären Lehrstart und erreicht Magd, Saal und Wehr zusammenhängend', () => {
  const weg = oentalAntritt;
  assert.equal(weg.region, 'oental');
  assert(distanz(messung.start, weg.start) < 0.001);
  assert(distanz(weg.punkte[0], weg.start) < 0.001);
  assert.equal(weg.blick, messung.blick);
  assert(weg.punkte.slice(1).every((p, i) => distanz(weg.punkte[i], p) <= 48.01));
  assert.deepEqual(weg.abschnitte.filter(a => a.art === 'ort').map(a => a.id),
    ['dorf-magd', 'terrasse-saal', 'dorf-wirt', 'dorf-wirt', 'werk-schichtbuch']);
  assert.deepEqual(weg.punkte[weg.bisWehr], messung.abschnitte.find(a => a.id === 'stauwehr')!.ende);
  assert.equal(weg.abschnitte.at(-1)?.id, 'flussvater');
});

test('Die Etappen bleiben mit Kollisions- und Trittflächen begehbar', () => {
  assert(messung.bandnetze > 100 && messung.strassenkoerper > 0);
  assert(messung.abschnitte.some(a => a.trittHub > 0.25));
  for (const a of messung.abschnitte) {
    assert(a.meter > 0, a.id);
    assert(a.hangGrad < 40, a.id);
    assert(a.tiefe < 1.35, a.id);
    assert(a.schub < 0.01, a.id);
    assert.deepEqual(a.kampfkontakte, [], a.id);
  }
  const zumWehr = messung.abschnitte.slice(0, 13).reduce((summe, a) => summe + a.meter, 0);
  assert(zumWehr > 2_500 && zumWehr < 4_000);
});

test('Alle markierten Auslöser liegen innerhalb der echten Reichweite mit Reserve für den Haltepunktradius', () => {
  for (const a of messung.abschnitte) {
    if (a.ausloeserRadius === null) continue;
    const zielfeld = oentalAntritt.abschnitte[a.etappe-1];
    const halte = oentalAntritt.halte as Record<string, { id: string; radius: number }>;
    const halt = halte[zielfeld.bis];
    assert.equal(halt.id, a.id);
    assert(a.restabstand + halt.radius < a.ausloeserRadius, a.id);
    if (a.ortsgang) assert(a.ortsgang.maxTagsueber + halt.radius < a.ausloeserRadius, a.id);
  }
  assert.deepEqual(messung.abschnitte.flatMap(a => a.funde.map(f => f.id)),
    ['hoftor-fahrweg', 'halle-gabelung', 'steg-an-der-furt', 'erstes-haus', 'pegellatte', 'stauwehr']);
});

/**
 * D877: Wo die Leute des Stücks stehen und gehen, trägt das Gelände sie auch. Gemessen über zwei Meter: Eine einzelne
 * Dreieckskante am Ufer ist keine Steilstelle. Durch Wasser führt ein Weg höchstens einen Schritt weit.
 */
test('Plätze und Wege am Bach: kein Steilhang, kein Waten, nichts im Weg', () => {
  type P = [number, number];
  const lies = (p: string) => JSON.parse(readFileSync(p, 'utf8'));
  const [s, w, n, o] = lies('content/regions/oental.json').bbox as number[], k = Math.cos((s + n) / 2 * Math.PI / 180) * 111320;
  const m = ([la, lo]: number[]): P => [((lo - w) / (o - w) - .5) * (o - w) * k, ((n - la) / (n - s) - .5) * (n - s) * 111320];
  const h = (x: number, z: number) => welt.basisHoehe([x, z]);
  const hang = ([x, z]: P) => Math.atan(Math.hypot(h(x + 1, z) - h(x - 1, z), h(x, z + 1) - h(x, z - 1)) / 2) * 180 / Math.PI;
  const stueck = lies('content/stueck/der-eimer.json'), leute = ['magd', 'alte', 'bursche'].map(x => lies(`content/bewohner/dorf-${x}.json`));
  const wo = (p: P) => p.map(x => x.toFixed(1)).join('/');
  const fehler: string[] = [];
  const platz = (name: string, p: P) => {
    if (hang(p) > 22) fehler.push(`${name} ${wo(p)}: Hang ${hang(p).toFixed(0)}°`);
    if (welt.wasserTiefe(p) > .05) fehler.push(`${name} ${wo(p)}: ${welt.wasserTiefe(p).toFixed(2)} m Wasser`);
    if (welt.schub(p) > .01) fehler.push(`${name} ${wo(p)}: verstellt`);
  };
  const weg = (name: string, punkte: P[]) => {
    let nass = 0;
    for (let i = 1; i < punkte.length; i++) {
      const a = punkte[i - 1], b = punkte[i], l = distanz(a, b), schritte = Math.ceil(l / .1);
      for (let j = 0; j < schritte; j++) {
        const p: P = [a[0] + (b[0] - a[0]) * j / schritte, a[1] + (b[1] - a[1]) * j / schritte];
        if (welt.wasserTiefe(p) > .05) nass += l / schritte;
        else if (hang(p) > 24) { fehler.push(`${name} ${wo(p)}: Hang ${hang(p).toFixed(0)}°`); break; }
        if (welt.schub(p) > .01) { fehler.push(`${name} ${wo(p)}: verstellt`); break; }
      }
    }
    if (nass > .8) fehler.push(`${name}: ${nass.toFixed(1)} m durch Wasser`);
  };
  for (const b of leute) {
    for (const [name, p] of Object.entries<{ ort: number[] }>(b.plaetze)) platz(`${b.id} ${name}`, m(p.ort));
    for (const g of b.wege ?? []) weg(`${b.id} ${g.von}–${g.nach}`, [b.plaetze[g.von].ort, ...g.punkte, b.plaetze[g.nach].ort].map(m));
    if (b.geleit) weg(`${b.id} geleit`, b.geleit.weg.map(m));
  }
  weg('Bursche geleit', stueck.geleit.weg.map(m));
  platz('Wolf', m(stueck.wolf.bach.ort));
  weg('Wolf anweg', [...stueck.wolf.anweg, stueck.wolf.bach.ort].map(m));
  assert.deepEqual(fehler, []);
  // Die Magd stellt der Alten den Eimer hin: nah genug zum Reden, und die Alte steht auf keinem ihrer Wege.
  const [magd, alte] = leute, sie = m(alte.plaetze.bach.ort), da = distanz(sie, m(magd.plaetze.alte.ort));
  assert(da > 1.5 && da < 2, `${da} m`);
  for (const g of magd.wege.filter((x: { nach: string }) => x.nach !== 'alte')) {
    const p = [magd.plaetze[g.von].ort, ...g.punkte, magd.plaetze[g.nach].ort].map(m);
    for (let i = 1; i < p.length; i++) for (let t = 0; t <= 1; t += .02) {
      assert(distanz(sie, [p[i - 1][0] + (p[i][0] - p[i - 1][0]) * t, p[i - 1][1] + (p[i][1] - p[i - 1][1]) * t]) > 1.5, `${g.von}–${g.nach}`);
    }
  }
});
