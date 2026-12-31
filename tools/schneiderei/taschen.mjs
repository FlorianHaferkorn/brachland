/** D1739 · Taschenleisten der Weste des Wirts nach g150-wirt-ganz-01: Brusttasche und zwei Hüfttaschen, abgesteppt.
 * Ecken als Bildpunkte der Vorlage (oben innen, oben außen, unten außen, unten innen), je 1,73 mm. Eine Leiste ist
 * doppelt gelegtes Tuch: Kante 3,2 mm über der Weste, Wulst am Bruch, eingezogene Naht (D1767, vorher flach 2 mm). */
import * as T from 'three';
import { richte } from './knopfleiste.mjs';

export const LEISTEN = [
  ['weste-p', [[515, 383.5], [543, 373.5], [543, 392.3], [515, 397]]],
  // Endet 6 Bildpunkte früher als in der Vorlage: Das äußere Ende klappte sonst um die Flanke.
  ['weste-p', [[527.8, 501], [546, 491.2], [546, 507.3], [527.8, 516.2]]],
  ['weste-m', [[336.2, 499.7], [313.5, 488.4], [313.5, 504.2], [336.2, 515.7]]],
];
/** Höhe über der Weste nach Abstand zum Rand, m. */
const PROFIL = [[0, .0030], [.0015, .0036], [.004, .0026], [.008, .0031]], hoehe = r => { let k = 1; while (k < 3 && PROFIL[k][0] < r) k++; const [a, b] = [PROFIL[k - 1], PROFIL[k]]; return T.MathUtils.mapLinear(Math.min(r, .008), a[0], b[0], a[1], b[1]); };
/** Der Schattierer steppt 7,5 mm neben dem Bruch ab. An der Tasche liegt die Naht 3 mm neben der Kante. */
const NAHT = .0045;
const v = () => new T.Vector3();

/** `traeger(teil, [x, y])`: Bildpunkt → Stoff darunter (knopfleiste.mjs). `hell(x, y)`: Abnutzung der Vorlage gegen ihr Mittel. */
export function taschen(traeger, hell) {
  const punkte = [], I = [];
  for (const [teil, ecken] of LEISTEN) {
    const bild = (u, w) => [0, 1].map(k => (1 - w) * ((1 - u) * ecken[0][k] + u * ecken[1][k]) + w * ((1 - u) * ecken[3][k] + u * ecken[2][k]));
    const auf = (u, w) => { const b = bild(u, w); return { b, ...traeger(teil, b) }; };
    // Länge auf dem Stoff, nicht im Bild: An der Hüfte läuft die Leiste um den Körper.
    const messe = f => { const q = Array.from({ length: 25 }, (_, k) => f(k / 24).p), l = [0]; for (let k = 1; k < 25; k++) l.push(l.at(-1) + q[k].distanceTo(q[k - 1])); return l; };
    const lx = messe(u => auf(u, .5)), ly = messe(w => auf(.5, w)), lang = lx.at(-1), hoch = ly.at(-1);
    const anteil = (l, d) => { let k = 1; while (k < 24 && l[k] < d) k++; return (k - 1 + T.MathUtils.clamp((d - l[k - 1]) / (l[k] - l[k - 1]), 0, 1)) / 24; };
    // Reihen an Bruch, Wulst und Steppnaht, damit der Abstand zum Rand dazwischen linear läuft.
    const teilung = l => { const n = Math.max(1, Math.round((l - .016) / .012)); return [0, 0, .0015, .004, .008, ...Array.from({ length: n - 1 }, (_, k) => .008 + (l - .016) * (k + 1) / n), l - .008, l - .004, l - .0015, l, l]; };
    const xs = teilung(lang), ys = teilung(hoch), nx = xs.length, ny = ys.length, start = punkte.length;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const fuss = i === 0 || j === 0 || i === nx - 1 || j === ny - 1, { b, ...s } = auf(anteil(lx, xs[i]), anteil(ly, ys[j]));
      const rand = Math.min(xs[i], lang - xs[i], ys[j], hoch - ys[j]), quer = rand === Math.min(ys[j], hoch - ys[j]);
      // Fuß und Seitenwand liegen im eigenen Schatten.
      punkte.push({ ...s, p: s.p.clone().addScaledVector(s.n, fuss ? -.0004 : hoehe(rand)), faden: [quer ? xs[i] : ys[j], 1 - rand - NAHT], hell: hell(...b) * (fuss ? .25 : 1) });
      if (i && j) { const a = start + j * nx + i, q = [a - nx - 1, a - nx, a, a - 1]; I.push(q[0], q[1], q[2], q[0], q[2], q[3]); }
    }
    // Normale aus der glatten Leiste.
    const an = (x, y) => punkte[start + y * nx + x], innen = (k, n) => Math.min(n - 2, Math.max(1, k));
    for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) { const at = (x, y) => an(innen(x, nx), innen(y, ny)).p, n = v().crossVectors(at(i + 1, j).clone().sub(at(i - 1, j)), at(i, j + 1).clone().sub(at(i, j - 1))).normalize(); if (n.z > 0) n.negate(); an(i, j).neu = n; }
    // Die Kante ist rund: oben halb, am Fuß ganz nach außen gedreht. So bekommt sie im Licht eine helle und eine dunkle Seite.
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const k = [innen(i, nx), innen(j, ny)], fuss = k[0] !== i || k[1] !== j, am = k[0] === 1 || k[1] === 1 || k[0] === nx - 2 || k[1] === ny - 2; if (!am) { an(i, j).n = an(i, j).neu; continue; }
      const weg = an(...k).p.clone().sub(an(k[0] + (k[0] === 1) - (k[0] === nx - 2), k[1] + (k[1] === 1) - (k[1] === ny - 2)).p), n = an(...k).neu; weg.addScaledVector(n, -weg.dot(n)).normalize();
      an(i, j).n = n.clone().multiplyScalar(fuss ? .15 : .75).addScaledVector(weg, fuss ? 1 : .65).normalize();
    }
  }
  richte(punkte, I);
  return { punkte, I };
}
