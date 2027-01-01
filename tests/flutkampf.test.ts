/** D1787: Ablauf am Flussvater. Ohne Schalter bleibt der Wasserstoff gleich; der Ablauf folgt nur Abschnitt und Tod. */
import assert from 'node:assert/strict';
import { FLUTKAMPF, flutkampfstand, gluehlicht, netzspannung, SOGSTAERKE, taktFlutkampf, WOLKE } from '../src/world/flutkampf.js';
import { laufrad, SIRENE, sirenenstrom, sirenenton } from '../src/ton/wehrton.js';

const s = flutkampfstand(), F = FLUTKAMPF, lauf = (sek: number, stufe: number, tot = false) => { for (let i = 0; i < sek * 60; i++) taktFlutkampf(s, 1 / 60, stufe, tot); };
lauf(20, -1); lauf(20, 0); assert.deepEqual([...F], Array(8).fill(0), 'Vor Phase 2 ändert sich nichts.');
lauf(3, 1); const frueh = F[0]; assert(frueh > 4 && frueh < 3 * WOLKE.tempo + .1, `Die Wolke breitet sich aus: ${frueh}`); assert(F[1] > .8); assert.equal(F[2] + F[3], 0, 'Strom erst in Phase 3.');
lauf(60, 1); assert(F[0] > 40 && F[0] <= WOLKE.weit);
lauf(1, 2); assert(F[3] > .1 && F[3] < .3, 'Die Pumpen brauchen Zeit.'); lauf(20, 2); assert(F[3] > .97 && F[2] > .8);
lauf(3, 2, true); assert(F[2] < .01 && F[3] < .5 && F[1] > .9, 'Nach dem Tod geht der Strom aus, der Schlamm setzt sich langsam.'); assert.equal(s.strom, -1);
lauf(90, -1); assert.deepEqual([...F].slice(0, 4), [0, 0, 0, 0], 'Nach einem Abbruch ist der See wieder wie vorher.');

// Das Flackern: höchstens drei Lichtblitze in jeder Sekunde (Schwelle der WCAG 2.3.1), nirgends über der Netzspannung.
const hell = Array.from({ length: 1200 }, (_, i) => netzspannung(i / 100)); assert(hell.every(v => v >= 0 && v <= 1)); assert.equal(netzspannung(-1), 0);
const gipfel = hell.flatMap((v, i) => (i > 0 && v > hell[i - 1] && v >= (hell[i + 1] ?? 1) ? [i / 100] : [])); for (const g of gipfel) assert(gipfel.filter(x => x >= g && x < g + 1).length <= 3);
assert(gluehlicht(.5) < .1 && Math.abs(gluehlicht(1) - 1) < 1e-9);

// Sirene: 9 Öffnungen × 46,7 Umdrehungen je Sekunde; an- und abschwellend, nach einer Minute Schluss.
assert(Math.abs(sirenenton(1) - 420) < .01); let n = 0; const ton: number[] = []; for (let i = 0; i < 70 * 60; i++) { n = laufrad(n, 1 / 60, sirenenstrom(i / 60)); ton.push(sirenenton(n)); }
assert(Math.max(...ton) > 370 && Math.max(...ton) < 420); const taeler = ton.slice(8 * 60, 58 * 60); assert(Math.min(...taeler) < 220, 'Der Ton fällt zwischen zwei Anläufen hörbar ab.'); assert(ton.at(-1)! < 60);
assert.equal(SIRENE.takt.length, 2);
// Sog: Tempo in 6 m Abstand bleibt unter dem, was eine Figur im Wasser umwirft.
assert(SOGSTAERKE / 6 < .5);
console.log('flutkampf: Ablauf, Flackern und Sirene stimmen');
