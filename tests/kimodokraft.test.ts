/** D1339: Weg, Haftung und Kraftlinie im freien Lauf, ohne Renderer. */
import assert from 'node:assert/strict';
import { Bewegung } from '../src/data/schema.js';
import { BEWEGUNG, GEHEN, lenkeSprint, RENNEN, SCHWERKRAFT } from '../src/spieler/tempo.js';
import { kimodoGrenze, kimodoKraft, kimodoLose, kimodoNeigung } from '../src/spieler/kimodokraft.js';

const k = Bewegung.parse(BEWEGUNG).laufen.kimodo;
const nah = (ist: number, soll: number, fehler = 1e-9) =>
  assert.ok(Math.abs(ist - soll) <= fehler, `${ist} statt ${soll} ± ${fehler}`);
nah(GEHEN, 4.2);
nah(RENNEN, 8.5);
nah(k.antritt, 3.6);
nah(k.bremsen, 3.2);
for (const a of [-3.2, -1, 0, 1, 3.6]) nah(Math.tan(kimodoNeigung(a)), a / 9.81);

for (const hz of [30, 60, 120, 144]) {
  const dt = 1 / hz;
  for (const [nass, lose, mu] of [[false, false, k.muTrocken], [true, false, k.muNass],
    [false, true, k.muLose], [true, true, Math.min(k.muNass, k.muLose)]] as const) {
    const vor = kimodoGrenze(false, nass, lose), ab = kimodoGrenze(true, nass, lose);
    nah(vor, Math.min(3.6, mu * SCHWERKRAFT));
    nah(ab, Math.min(3.2, mu * SCHWERKRAFT));
    if (nass || lose) assert.ok(vor < 3.6 && ab < 3.2);
    for (const v of [GEHEN, RENNEN, BEWEGUNG.laufen.rennen.kimodo]) {
      const lauf = { x: 0, z: 0 };
      for (const bremst of [false, true]) {
        const a = bremst ? ab : vor, soll = bremst ? 0 : v;
        const bilder = Math.ceil(v / a * hz);
        let weg = 0;
        for (let i = 0; i < bilder; i++) {
          const { x, z } = lauf;
          kimodoKraft(lauf, .6 * soll, -.8 * soll, dt, nass, lose);
          const tempo = Math.hypot(lauf.x, lauf.z);
          if (!i && !bremst) nah(tempo, a * dt); // erstes Bild
          assert.ok(Math.hypot(lauf.x - x, lauf.z - z) / dt <= a + 1e-9);
          assert.ok(tempo <= v + 1e-9);
          weg += tempo * dt;
        }
        nah(Math.hypot(lauf.x, lauf.z), soll);
        // Im letzten Bild bleibt nach Erreichen des Tempos ein Stück gleichförmiger Lauf.
        // Spieler nimmt die Geschwindigkeit am Ende des Bildes. Wegfehler ≤ ein halbes Bild.
        const rest = soll * (bilder * dt - v / a);
        nah(weg, v * v / (2 * a) + rest, v * dt / 2 + 1e-9);
      }
    }
  }
}

for (const winkel of [90, 135, 180]) {
  const lauf = { x: 0, z: -GEHEN };
  const vx = GEHEN * Math.sin(winkel * Math.PI / 180), vz = -GEHEN * Math.cos(winkel * Math.PI / 180);
  for (let i = 0; i < Math.ceil(GEHEN / k.bremsen * 60); i++) {
    kimodoKraft(lauf, vx, vz, 1 / 60, false, false);
    nah(lauf.x, 0);
    assert.ok(lauf.z <= 0);
  }
  nah(lauf.z, 0);
  kimodoKraft(lauf, vx, vz, 1 / 60, false, false);
  nah(lauf.x, vx / GEHEN * k.antritt / 60);
  nah(lauf.z, vz / GEHEN * k.antritt / 60);
}
const kurve = { x: 0, z: -GEHEN };
kimodoKraft(kurve, .6 * GEHEN, -.8 * GEHEN, .1, false, false);
nah(Math.hypot(kurve.x, kurve.z + GEHEN), k.bremsen * .1);
assert.ok(kurve.x > 0 && Math.hypot(kurve.x, kurve.z) < GEHEN);

const wiese = { biom: () => 'wiese' };
const kies = { profil: (x: number) => x > 0 ? { gewicht: 1 } : undefined };
assert.ok(!kimodoLose({ ...wiese, bachbett: kies }, -1, 0));
assert.ok(kimodoLose({ ...wiese, bachbett: kies }, 1, 0));
assert.ok(kimodoLose({ ...wiese, wehrbett: kies }, 1, 0));
for (const biom of ['acker', 'moor']) assert.ok(kimodoLose({ biom: () => biom }, 0, 0));

// Bisheriger Zweig ohne Schalter behält seinen Antritt und seine Bremsung.
const alt = { x: 0, z: 0 };
lenkeSprint(alt, GEHEN, 0, .1, false, BEWEGUNG.laufen.laufAntritt);
nah(alt.x, 1);
lenkeSprint(alt, 0, 0, .05, true, BEWEGUNG.laufen.laufBremsen);
nah(alt.x, .4);
console.log('Kimodo: Kraft, Weg, Haftung und Richtungswechsel geprüft.');
