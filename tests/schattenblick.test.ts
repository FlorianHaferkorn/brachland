/** D1072: Belichtung im Schatten — Grenzen, Trägheit und Ruhe beim Lauf durch Lichtflecken. */
import assert from 'node:assert/strict';
import { MESSPUNKTE, SCHATTENBLICK, naechstesMass, schattenmass } from '../src/scenes/schattenblick.js';

const faktor = (m: number) => 1 + (SCHATTENBLICK.hoechst - 1) * m;
assert.ok(SCHATTENBLICK.hoechst <= 1.4, 'höchstens 1,4-fach');
assert.equal(faktor(schattenmass(1)), 1, 'im Offenen genau 1');
assert.equal(faktor(schattenmass(.5)), 1, 'halb besonnt gilt noch als offen');
assert.equal(faktor(schattenmass(0)), SCHATTENBLICK.hoechst);
assert.equal(MESSPUNKTE.length, SCHATTENBLICK.punkte);
assert.ok(MESSPUNKTE.every(([x, z]) => Math.hypot(x, z) <= SCHATTENBLICK.radius));

/** Zeit, bis 95 % des Wegs zurückgelegt sind. */
const dauer = (von: number, nach: number, bild: number) => {
  let m = von, t = 0;
  while (Math.abs(m - nach) > .05) { m = naechstesMass(m, nach, bild); t += bild; }
  return t;
};
for (const bild of [1 / 120, 1 / 30]) {
  const auf = dauer(0, 1, bild), zu = dauer(1, 0, bild);
  assert.ok(auf >= 2 && auf <= 3, `heller in 2 bis 3 s, ist ${auf}`);
  assert.ok(zu < 1, `dunkler unter 1 s, ist ${zu}`);
}

/** Lauf mit 5 m/s durch ein Muster aus Sonne (`hell` m) und Schatten (`dunkel` m); Schwankung des Faktors danach. */
const lauf = (hell: number, dunkel: number) => {
  let m = 0, tief = 9, hoch = 0;
  for (let t = 0; t < 20; t += 1 / 60) {
    const x = t * 5;
    const besonnt = MESSPUNKTE.filter(([dx]) => { const q = (x + dx) % (hell + dunkel); return (q < 0 ? q + hell + dunkel : q) < hell; }).length / MESSPUNKTE.length;
    m = naechstesMass(m, schattenmass(besonnt), 1 / 60);
    if (t > 6) { tief = Math.min(tief, faktor(m)); hoch = Math.max(hoch, faktor(m)); }
  }
  return hoch / tief - 1;
};
const kronen = lauf(1, 3), waldrand = lauf(3, 9);
assert.ok(kronen < .03, `Lichtflecken unter Kronen: ${(kronen * 100).toFixed(1)} %`);
console.log(`Schattenblick geprüft: Lichtflecken ${(kronen * 100).toFixed(1)} %, 3-m-Lücken ${(waldrand * 100).toFixed(1)} % Schwankung`);
