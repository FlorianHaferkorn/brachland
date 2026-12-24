/** D1068: Der klare Mittag ist gerechnet, nicht gemalt. Die festen Werte in `stimmung.ts` müssen zur Himmelsrechnung passen. */
import assert from 'node:assert/strict';
import { hexLinear, leuchtdichte, rechneHimmel, type Rgb } from '../src/world/atmosphaere.js';
import { KLARVERLAUF } from '../src/world/himmel.js';
import { ANSICHT_B, ANSICHT_H, ansichtHoehenwinkel } from '../src/world/atmosphaere.js';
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
// D1070: Der Verlauf der Himmelskugel folgt der Rechnung abseits der Sonne (Azimut 70 bis 180 Grad), nicht nur an Horizont und Zenit.
{
  const h = sonnenbahn(.53).hoehe * Math.PI / 180, p = rechneHimmel(KLARLUFT, [0, Math.sin(h), Math.cos(h)], { zenit: 1, horizont: 1 });
  const H = hexLinear(M.horizont), Z = hexLinear(M.zenit), saettigung = (c: readonly number[]) => 1 - (Math.min(...c) / Math.max(...c)) ** (1 / 2.4);
  for (let j = 0; j < ANSICHT_H; j++) {
    const e = ansichtHoehenwinkel(j / (ANSICHT_H - 1)); if (e < .03 || e > 1.4) continue;
    const wahr = [0, 0, 0]; let n = 0;
    for (let i = Math.ceil(70 / 180 * (ANSICHT_B - 1)); i < ANSICHT_B; i++, n++) for (let k = 0; k < 3; k++) wahr[k] += p.ansicht[(j * ANSICHT_B + i) * 3 + k];
    const kugel = KLARVERLAUF.map((x, k) => Z[k] + (H[k] - Z[k]) * Math.exp(-x * Math.sin(e)));
    const grad = (e * 180 / Math.PI).toFixed(0);
    assert(Math.abs(saettigung(kugel) - saettigung(wahr)) < .06, `Sättigung in ${grad}°: ${saettigung(kugel).toFixed(2)} statt ${saettigung(wahr).toFixed(2)}`);
    const ist = leuchtdichte(kugel), soll = leuchtdichte(wahr) / n / p.skala * mass;
    assert(Math.abs(ist / soll - 1) < .25, `Helligkeit in ${grad}°: ${ist.toFixed(3)} statt ${soll.toFixed(3)}`);
  }
  // Licht vom Boden: Wiese mit 22 % Rückstrahlung, Umkreis zu einem Viertel in der Sonne.
  const boden = leuchtdichte(mal(M.hemiBoden, M.umgebungStaerke)), oben = leuchtdichte(mal(M.sonne, M.sonneStaerke)) * Math.sin(h) * .25 + leuchtdichte(mal(M.umgebung, M.umgebungStaerke));
  assert(Math.abs(boden / oben - .22) < .02, `Rückstrahlung ${(boden / oben).toFixed(3)}`);
}
assert.equal(STIMMUNG.mittag.klarverlauf, undefined);
// Ohne Schalter bleibt alles, wie es war.
assert.equal(STIMMUNG.mittag.horizont, k.horizont);
assert.equal(STIMMUNG.mittag.nebelFern, 1200);
// Tiefe Sonne färbt denselben Himmel warm: Dafür braucht es keinen zweiten Goldton.
const abend = luft(.73).horizont;
assert(abend[0] > 1.5 * abend[2], 'Bei tiefer Sonne ist der Horizont warm');
console.log(`Klarer Mittag geprüft: Himmelslicht ${leuchtdichte(mal(M.umgebung, M.umgebungStaerke)).toFixed(2)} statt ${leuchtdichte(mal(STIMMUNG.mittag.umgebung, STIMMUNG.mittag.umgebungStaerke)).toFixed(2)}`);
