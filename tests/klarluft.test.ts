/** D1068: Der klare Mittag ist gerechnet, nicht gemalt. Die festen Werte in `stimmung.ts` müssen zur Himmelsrechnung passen. */
import assert from 'node:assert/strict';
import { hexLinear, leuchtdichte, rechneHimmel, type Rgb } from '../src/world/atmosphaere.js';
import { sonnenbahn } from '../src/world/sonnenlauf.js';
import { KLARLUFT, MITTAG_KLARLUFT as M, STIMMUNG } from '../src/world/stimmung.js';

const luft = (zeit: number) => {
  const h = sonnenbahn(zeit).hoehe * Math.PI / 180, p = rechneHimmel(KLARLUFT, [0, Math.sin(h), Math.cos(h)], { zenit: 1, horizont: 1 });
  const roh = (c: Rgb) => c.map(x => x / p.skala);
  return { sonne: p.sonneBoden, umfeld: roh(p.umfeld), zenit: roh(p.zenit), horizont: roh(p.horizont) };
};
// Maßstab: Die Sonne von `klartag` um 9:20 ist freigegeben und bleibt.
const k = STIMMUNG.klartag, frueh = luft(.39), tag = luft(.53);
const mass = k.sonneStaerke * leuchtdichte(hexLinear(k.sonne)) / leuchtdichte(frueh.sonne);
const nah = (name: string, ist: readonly number[], soll: readonly number[]) => ist.forEach((x, i) =>
  assert(Math.abs(x - soll[i] * mass) < .02 * soll[i] * mass + .003, `${name} Kanal ${i}: ${x.toFixed(3)} statt ${(soll[i] * mass).toFixed(3)}`));
const mal = (hex: string, f = 1) => hexLinear(hex).map(x => x * f);
nah('Sonne', mal(M.sonne, M.sonneStaerke), tag.sonne);
nah('Himmelslicht', mal(M.umgebung, M.umgebungStaerke), tag.umfeld.map(x => x * Math.PI));
nah('Umfeld', mal(M.himmel), tag.umfeld);
nah('Zenit', mal(M.zenit), tag.zenit);
nah('Horizont', mal(M.horizont), tag.horizont);
assert.equal(M.nebel, M.horizont, 'Ferner Dunst strebt gegen die Horizontfarbe');
const [r, , b] = hexLinear(M.horizont);
assert(b > r, 'Mittags ist der Horizont kühl');
// Ohne Schalter bleibt alles, wie es war.
assert.equal(STIMMUNG.mittag.horizont, k.horizont);
assert.equal(STIMMUNG.mittag.nebelFern, 1200);
// Tiefe Sonne färbt denselben Himmel warm: Dafür braucht es keinen zweiten Goldton.
const abend = luft(.73).horizont;
assert(abend[0] > 1.5 * abend[2], 'Bei tiefer Sonne ist der Horizont warm');
console.log(`Klarer Mittag geprüft: Himmelslicht ${leuchtdichte(mal(M.umgebung, M.umgebungStaerke)).toFixed(2)} statt ${leuchtdichte(mal(STIMMUNG.mittag.umgebung, STIMMUNG.mittag.umgebungStaerke)).toFixed(2)}`);
