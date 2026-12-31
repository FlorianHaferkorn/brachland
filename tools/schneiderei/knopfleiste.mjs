/** D1767 · Knopfleiste der Weste des Wirts nach g150-wirt-ganz-01: links im Bild fünf Hornknöpfe, rechts fünf genähte
 * Knopflöcher auf gleicher Höhe. Orte sind Bildpunkte der Vorlage, je 1,73 mm. Die Knöpfe bleiben die des Försters,
 * auf 20 mm vergrößert, sie waren mit 12 mm zu klein. Lage und Bindung kommen aus dem Stoff darunter. */
import * as T from 'three';
import { MeshBVH } from 'three-mesh-bvh';

export const KNOEPFE = [[388, 351.6], [381.6, 398.6], [375.2, 447.4], [370.6, 496], [365.8, 544]];
export const LOECHER = [[481.4, 350], [487.6, 396], [493.3, 445.5], [497.8, 493.5], [501.6, 541.5]];
/** Das Kantenband des Försterschnitts ist 11 mm breit, in der Vorlage gibt es nur eine schmale Kante. Knöpfe rücken
 * deshalb 10 mm und Löcher 12 mm nach außen, sonst lägen sie halb unter dem Band. */
const RUECK = { knopf: -5.8, loch: 7 };
const KNOPF = .020, v = () => new T.Vector3();

/** Punkt auf einem Vorderteil: Lage, Normale nach vorn, gemischte Bindung und Kreuzform, nächste Ecke. */
export function traeger({ P, G, kreuz, bahnen, ort }) {
  const felder = {};
  /** `versatz`: Abstand in m im Stand, x zur Bildseite links positiv. */
  return (teil, b, versatz = [0, 0]) => {
    const baum = felder[teil] ??= new MeshBVH(new T.BufferGeometry().setFromPoints(P).setIndex([...bahnen['weste-vorderteil-' + teil.slice(-1)]])), F = baum.geometry.index.array, [x, y] = ort(teil, ...b).map((q, k) => q + versatz[k]);
    const t = baum.raycastFirst(new T.Ray(v().set(x, y, -.6), v().set(0, 0, 1)), T.DoubleSide) ?? baum.closestPointToPoint(v().set(x, y, -.1));
    const e = [0, 1, 2].map(k => F[3 * t.faceIndex + k]), d = new T.Triangle(...e.map(k => P[k])), n = d.getNormal(v()); if (n.z > 0) n.negate();
    const w = d.getBarycoord(t.point, v()).toArray(), last = new Map(), delta = [0, 0, 0];
    e.forEach((k, m) => { for (const [knochen, g] of G[k]) last.set(knochen, (last.get(knochen) ?? 0) + g * w[m]); const q = kreuz(k); for (let c = 0; c < 3; c++) delta[c] += q[c] * Math.abs(q[3]) * w[m]; });
    const g = [...last].filter(([, x]) => x > 0).sort((a, b) => b[1] - a[1]).slice(0, 4), summe = g.reduce((s, [, x]) => s + x, 0);
    return { p: t.point.clone(), n, g: g.map(([k, x]) => [k, x / summe]), delta, von: e[w.indexOf(Math.max(...w))] };
  };
}

/** Umlauf nach den Normalen richten: Seitenwände stehen quer zur Blickrichtung. */
export function richte(punkte, I) {
  for (let k = 0; k < I.length; k += 3) { const e = [0, 1, 2].map(m => punkte[I[k + m]]), n = new T.Triangle(...e.map(q => q.p)).getNormal(v()); if (e.reduce((s, q) => s + n.dot(q.n), 0) < 0) [I[k + 1], I[k + 2]] = [I[k + 2], I[k + 1]]; }
}

/** Genähte Knopflöcher: dunkler Schlitz zwischen zwei Nahtwülsten, 1,4 mm hoch. Ringe um eine liegende Strecke. */
export function knopfloecher(auf, hell) {
  const punkte = [], I = [], halb = .0092, D = Math.PI / 180;
  // Umlauf: oben, linkes Ende, unten, rechtes Ende. Zwischenpunkte auf den Geraden, damit der Stoff nicht durch den Schlitz tritt.
  const gerade = [1, 1 / 3, -1 / 3, -1], enden = [126, 162, 198, 234], lauf = [...gerade.map(u => [u, 90]), ...enden.map(w => [-1, w]), ...gerade.map(u => [-u, 270]), ...enden.map(w => [1, w + 180])], M = lauf.length;
  // Abstand zur Schlitzmitte, Höhe über dem Stoff, Helligkeit gegen das Tuch, Neigung der Normalen nach außen.
  const RINGE = [[.0010, .0004, .05, 0], [.0014, .0013, .55, -.5], [.0026, .0014, 1.45, .35], [.0037, -.0003, .8, .8]];
  for (const [x, y] of LOECHER) {
    const start = punkte.length, mitte = [x + RUECK.loch, y], ton0 = hell(...mitte);
    for (const [weit, hoch, ton, neigung] of RINGE) lauf.forEach(([u, w], k) => {
      const dx = -(u * halb + weit * Math.cos(w * D)), dy = weit * Math.sin(w * D), s = auf('weste-p', mitte, [dx, dy]); // Bild rechts ist im Stand −x
      punkte.push({ ...s, p: s.p.clone().addScaledVector(s.n, hoch), n: s.n.clone().addScaledVector(v().set(-Math.cos(w * D), Math.sin(w * D), 0), neigung).normalize(), faden: [k * .004, .95], hell: ton0 * ton });
    });
    const e = (...k) => I.push(...k.map(q => start + q));
    for (let k = 0; k < 3; k++) { e(k, k + 1, 10 - k); e(k, 10 - k, 11 - k); }
    for (const kappe of [[3, 4, 5, 6, 7, 8], [11, 12, 13, 14, 15, 0]]) for (let k = 1; k < 5; k++) e(kappe[0], kappe[k], kappe[k + 1]);
    for (let r = 0; r + 1 < RINGE.length; r++) for (let k = 0; k < M; k++) { const a = r * M + k, b = r * M + (k + 1) % M; e(a, a + M, b + M); e(a, b + M, b); }
  }
  richte(punkte, I);
  return { punkte, I };
}

/** Knöpfe des Försters auf die Stellen der Vorlage setzen. Ergebnis je Ecke, überzählige Knöpfe unter `weg`. */
export function setzeKnoepfe({ P, N, feld, vorderteil }, auf) {
  const id = i => P[i].toArray().map(x => Math.round(x * 1e5)).join(), vater = new Map(), wurzel = k => { while (vater.get(k) !== k) k = vater.get(k); return k; };
  for (const i of feld) vater.set(id(i), id(i));
  for (let k = 0; k < feld.length; k += 3) for (const m of [1, 2]) vater.set(wurzel(id(feld[k + m])), wurzel(id(feld[k])));
  const inseln = new Map(); for (const i of new Set(feld)) { const k = wurzel(id(i)); inseln.set(k, [...inseln.get(k) ?? [], i]); }
  const baum = new MeshBVH(new T.BufferGeometry().setFromPoints(P).setIndex([...vorderteil])), F = baum.geometry.index.array, mitteVon = e => new T.Box3().setFromPoints(e.map(i => P[i])).getCenter(v());
  const alle = [...inseln.values()].sort((a, b) => mitteVon(b).y - mitteVon(a).y), neu = new Map();
  // Der zweite Knopf von oben liegt am flachsten: Er ist das Muster für alle fünf.
  const muster = alle[1], c = mitteVon(muster), t = baum.closestPointToPoint(c), n0 = new T.Triangle(...[0, 1, 2].map(k => P[F[3 * t.faceIndex + k]])).getNormal(v()); if (n0.z > 0) n0.negate();
  // Die Knopfebene liegt nicht genau in der Stoffebene. Die Achse mit der kleinsten Ausdehnung ist seine eigene.
  let achse = n0, klein = 9; for (let a = -20; a <= 20; a += 2) for (let b = -20; b <= 20; b += 2) { const n = n0.clone().applyEuler(new T.Euler(a * Math.PI / 180, b * Math.PI / 180, 0)), h = muster.map(i => P[i].dot(n)), d = Math.max(...h) - Math.min(...h); if (d < klein) { klein = d; achse = n; } }
  const breit = 2 * Math.max(...muster.map(i => { const d = P[i].clone().sub(c); return d.addScaledVector(achse, -d.dot(achse)).length(); })), mass = KNOPF / breit, ecke = new Map(muster.map((i, k) => [i, k]));
  const flaechen = []; for (let k = 0; k < feld.length; k += 3) if (ecke.has(feld[k])) flaechen.push(ecke.get(feld[k]), ecke.get(feld[k + 1]), ecke.get(feld[k + 2]));
  // Haben die alten Knöpfe zusammen zu wenige Ecken für fünf Muster, kommen neue hinter `P` dazu. Sonst zeigten Dreiecke auf eine fremde Ecke.
  const I = [], frei = alle.flat(); while (frei.length < KNOEPFE.length * muster.length) frei.push(P.length + frei.length - alle.flat().length);
  KNOEPFE.forEach((b, k) => {
    const ziel = auf('weste-m', [b[0] + RUECK.knopf, b[1]]), dreh = new T.Quaternion().setFromUnitVectors(achse, ziel.n), platz = frei.slice(k * muster.length, (k + 1) * muster.length);
    muster.forEach((i, m) => {
      const d = P[i].clone().sub(c), h = d.dot(achse); d.addScaledVector(achse, -h).multiplyScalar(mass).applyQuaternion(dreh);
      neu.set(platz[m], { ...ziel, p: ziel.p.clone().add(d).addScaledVector(ziel.n, h + klein / 2 + .0006), n: N[i].clone().applyQuaternion(dreh).normalize(), wie: i });
    });
    I.push(...flaechen.map(m => platz[m]));
  });
  return { neu, I, dicke: klein };
}
