/**
 * D1767 · Umriss von Haar und Hinterkopf des Wirts nach den beiden Kopfbildern (g150-wirt-vorn-01, g150-wirt-profil-01).
 * Gemessen am 31.12.2026 im Spielmaß: an der Schläfe stand das Haar je Seite 8 mm zu weit ab, hinten oben fehlten bis 14 mm.
 * Rechnet in der Ruhelage der Figurdatei. Höhe und Richtung zählen um die Mitte des Schädels, MAL führt von dort ins Spielmaß.
 */
import * as T from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { BAUTEN } from '../../src/spieler/koerpermass.ts';
import { knoten, netz } from './einkleiden.mjs';

const stufe = (a, b, x) => T.MathUtils.smoothstep(x, a, b), grad = 180 / Math.PI;
/** [Erhebung in Grad, Zugabe in mm im Spielmaß] am Hinterkopf ab 130° von der Blickrichtung, davor auslaufend. */
const HINTEN = [[-10, 0], [5, 2], [20, 6], [35, 11], [55, 14], [72, 9], [88, 0]];
/** Anteil, der an der Schläfe von der Haardicke bleibt. */
const SCHLAEFE = .74;
/** Zugabe in mm über der Schläfe: Dort ist sein Deckhaar von vorn voller. */
const OBEN = [[34, 0], [48, 2], [62, 4], [84, 0]];
/**
 * [mm über dem Kinn, Anteil der Breite] im Spielmaß. Kieferrand im Porträt je Zeile abgelesen: Er war 4 % (Ohrläppchen) bis
 * 14 % (Kinn) breiter als im Bild, der Hals darunter 16 % schmaler. Der Umriss allein zeigte das nicht, davor steht der Kragen.
 * D1844: Im Ganzbild standen Wangen und Ohren noch 5 bis 10 mm je Seite vor, im Porträt 1 mm. Die beiden Bilder passen dort nicht zueinander; es gilt das Porträt.
 */
// D1844: Zeile 360 im Haltungsbild, Hals etwa 133 px breit. Unter dem Kiefer die 13 % des Kopfmaßes
// wieder zugeben und die seitliche Einschnürung bis zum Hemd auslaufen lassen. Der Kiefer bleibt im Porträtmaß.
const BREITE = [[-95, 1], [-70, 1.18], [-30, 1.34], [-14, 1.21], [-4, .90], [10, .852], [22, .877], [38, .895], [57, .908], [76, .922], [92, .952], [112, .985], [150, .985], [175, 1]];
/** Die Ohren saßen im Porträt oben und unten gleich viel zu tief (mm im Spielmaß). */
const OHR = 10;
const tafel = (l, x) => { if (x <= l[0][0]) return l[0][1]; for (let i = 1; i < l.length; i++) if (x < l[i][0]) return T.MathUtils.lerp(l[i - 1][1], l[i][1], stufe(l[i - 1][0], l[i][0], x)); return l.at(-1)[1]; };

/** `anders`: Werte für die Anprobe. */
export function kopfform(d, bau = 'wirtSchneider', { hinten = HINTEN, schlaefe = SCHLAEFE, breite = BREITE, ohr = OHR } = {}) {
  const B = BAUTEN[bau], mal = B.kopf / .87 * (B.mal ?? 1), haut = netz(d, 'Kopf'), P = haut.getAttribute('POSITION').getArray();
  const kopf = d.getRoot().listSkins()[0].listJoints().find(j => j.getName() === 'Head').getWorldTranslation();
  let scheitel = 0; for (let i = 1; i < P.length; i += 3) scheitel = Math.max(scheitel, P[i]);
  const mitte = new T.Vector3(kopf[0], scheitel - .098, kopf[2] - .012), p = new T.Vector3(), r = new T.Vector3(), n = new T.Vector3();
  // Kinn: tiefster Punkt der Mitte vor dem Hals. Ohr: äußerster Punkt in Kopfmitte.
  let kinn = Infinity; const aussen = new T.Vector3();
  for (let i = 0; i < P.length; i += 3) {
    if (Math.abs(P[i]) < .012 && P[i + 2] < mitte.z - .062 && P[i + 1] > mitte.y - .20) kinn = Math.min(kinn, P[i + 1]);
    if (Math.abs(P[i]) > Math.abs(aussen.x) && Math.abs(P[i + 1] - mitte.y) < .08) aussen.fromArray(P, i);
  }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(Float32Array.from(P), 3)); g.setIndex(Array.from(haut.getIndices().getArray()));
  const flaeche = new MeshBVH(g, { indirect: true });
  const schiebe = (name, haar) => {
    const k = knoten(d, name); if (!k) return 0; let zahl = 0;
    for (const teil of k.getMesh().listPrimitives()) {
      const a = teil.getAttribute('POSITION'), Q = Float32Array.from(a.getArray()); 
      for (let i = 0; i < Q.length; i += 3) {
        p.fromArray(Q, i);
        // Ohr mit dem Haar darum nach oben, zur Wange und zur Schläfe hin auslaufend.
        const nah = Math.hypot((Math.abs(p.x) - Math.abs(aussen.x)) * .8, p.y - aussen.y, p.z - aussen.z), auf = 1 - stufe(.036, .062, nah);
        if (auf) { p.y += auf * ohr / 1000 / mal; zahl++; }
        const quer = tafel(breite, (p.y - kinn) * 1000 * mal);
        if (quer !== 1 && !(haar && p.y > kinn + .09 / mal)) { p.x *= 1 + (quer - 1) * (quer > 1 ? 1 - stufe(.066, .1, Math.abs(p.x) * mal) : 1); zahl++; } // nur der Hals wird breiter, nicht die Schulterhaut
        p.toArray(Q, i);
        r.copy(p).sub(mitte); const weit = Math.hypot(r.x, r.z), hoch = Math.atan2(r.y, weit) * grad, seit = Math.abs(Math.atan2(r.x, -r.z)) * grad;
        if (r.length() > .16 || r.y < -.05) continue;
        // Schläfe zuerst: Haar näher an die Haut, der Verlauf der Strähnen bleibt.
        if (haar) {
          const w = stufe(42, 66, seit) * (1 - stufe(112, 135, seit)) * stufe(-30, -8, hoch) * (1 - stufe(38, 58, hoch));
          if (w) { const h = flaeche.closestPointToPoint(p), ab = n.copy(p).sub(h.point); if (h.distance > .0008 && h.distance < .03) { p.addScaledVector(ab, (schlaefe - 1) * w); zahl++; } }
        }
        const w = Math.max(stufe(98, 132, seit), stufe(66, 80, hoch)), zu = Math.max(w * tafel(hinten, hoch), stufe(50, 78, seit) * tafel(OBEN, hoch)) / 1000 / mal;
        if (zu) { p.addScaledVector(r.normalize(), zu); zahl++; }
        p.toArray(Q, i);
      }
      teil.setAttribute('POSITION', d.createAccessor().setType('VEC3').setArray(Q).setBuffer(d.getRoot().listBuffers()[0]));
    }
    return zahl;
  };
  return { haar: schiebe('Haar_Long', true), haut: schiebe('Kopf', false) };
}
/** Orte von Haar und Haut, vor und nach `kopfform` aufzunehmen. */
export const kopforte = d => ['Haar_Long', 'Kopf'].flatMap(n => knoten(d, n)?.getMesh().listPrimitives().map(t => Float32Array.from(t.getAttribute('POSITION').getArray())) ?? []);
/** Dieselbe Verschiebung für die Fernfigur, je Ecke vom nächsten Punkt der Nahfigur. Kopf und Haar sind dort ein Netz. */
export function fernform(fern, vor, nach, weit = .02) {
  const teil = netz(fern, 'Fernfigur_Feet'), a = teil.getAttribute('POSITION'), Q = Float32Array.from(a.getArray()); let zahl = 0, groesste = 0;
  const tief = Math.min(...vor.flatMap((v, t) => { let y = Infinity; for (let i = 0; i < v.length; i += 3) if (v[i] !== nach[t][i] || v[i + 1] !== nach[t][i + 1] || v[i + 2] !== nach[t][i + 2]) y = Math.min(y, v[i + 1]); return y; }));
  for (let i = 0; i < Q.length; i += 3) {
    if (Q[i + 1] < tief - weit) continue;
    let b = weit * weit, t = -1, k = 0;
    vor.forEach((v, u) => { for (let j = 0; j < v.length; j += 3) { const e = (v[j] - Q[i]) ** 2 + (v[j + 1] - Q[i + 1]) ** 2 + (v[j + 2] - Q[i + 2]) ** 2; if (e < b) { b = e; t = u; k = j; } } });
    if (t < 0) continue;
    const w = [0, 1, 2].map(x => nach[t][k + x] - vor[t][k + x]), l = Math.hypot(...w); if (!l) continue;
    w.forEach((x, y) => { Q[i + y] += x; }); zahl++; groesste = Math.max(groesste, l);
  }
  teil.setAttribute('POSITION', fern.createAccessor().setType('VEC3').setArray(Q).setBuffer(fern.getRoot().listBuffers()[0]));
  return { zahl, groesste };
}
if (process.argv[1]?.endsWith('kopfform.mjs')) {
  const { bereit, io } = await import('./einkleiden.mjs'); await bereit;
  const d = await io.read(process.argv[2]); console.log(kopfform(d)); await io.write(process.argv[3], d);
}
