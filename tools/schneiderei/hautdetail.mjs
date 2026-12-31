/**
 * D1767 · Hände, Hals und Lidstand des Wirts. Vorlagen: Gesicht g150-wirt-vorn-01, Hautton der Hände g150-wirt-ganz-01, Adern und Knöchel haltung-wirt.
 * Farbe in linearem Licht, Relief als Höhe in m in die vorhandene Normalenkarte. Rechnet in der Bindelage nach `kopfform`.
 */
import sharp from 'sharp';
import * as T from 'three';
import { netz } from './einkleiden.mjs';

const stufe = (a, b, x) => T.MathUtils.smoothstep(x, a, b), glocke = (x, s) => Math.exp(-((x / s) ** 2) / 2), V = (...a) => new T.Vector3(...a);
const linear = c => c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4, srgb = x => 255 * (x <= .0031308 ? 12.92 * x : 1.055 * Math.min(1, x) ** (1 / 2.4) - .055);
const wuerfel = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
const wolke = (x, y) => { const a = Math.floor(x), b = Math.floor(y), u = stufe(0, 1, x - a), w = stufe(0, 1, y - b); return T.MathUtils.lerp(T.MathUtils.lerp(wuerfel(a, b), wuerfel(a + 1, b), u), T.MathUtils.lerp(wuerfel(a, b + 1), wuerfel(a + 1, b + 1), u), w); };

/** Lidstand: müde statt böse. Ein Teil des Lidschlusses und der angehobenen inneren Brauen liegt in der Ruhelage, der Rest bleibt Bewegung. */
export const RUHE = { Lidschluss: .17, Sorge: .32 };
export function gesichtsruhe(d) {
  const p = netz(d, 'Kopf'), namen = d.getRoot().listMeshes().find(m => m.listPrimitives().includes(p)).getExtras().targetNames, P = p.getAttribute('POSITION').clone(), z = V(), q = V();
  namen.forEach((n, k) => {
    const f = RUHE[n]; if (!f) return; const D = p.listTargets()[k].getAttribute('POSITION'), E = D.clone();
    for (let i = 0; i < P.getCount(); i++) { z.fromArray(D.getElement(i, [])); P.setElement(i, q.fromArray(P.getElement(i, [])).addScaledVector(z, f).toArray()); if (n === 'Lidschluss') E.setElement(i, z.multiplyScalar(1 - f).toArray()); }
    if (n === 'Lidschluss') p.listTargets()[k].setAttribute('POSITION', E);
  });
  // Wange und Kieferrand hängen nach: 2 und 3 mm, vor dem Ohr und am Kinn auslaufend.
  for (let i = 0; i < P.getCount(); i++) {
    q.fromArray(P.getElement(i, [])); if (q.z > .02 || q.y < 1.53 || q.y > 1.65) continue;
    const a = Math.abs(q.x), kiefer = glocke(a - .041, .012) * glocke(q.y - 1.574, .012), wange = glocke(a - .046, .013) * glocke(q.y - 1.603, .014);
    q.y -= .003 * kiefer + .002 * wange; q.x += Math.sign(q.x) * -.0012 * kiefer; P.setElement(i, q.toArray());
  }
  p.setAttribute('POSITION', P);
}

/** Läuft über alle Bildpunkte der gewählten Dreiecke: `tue(Index, Ort, Normale, Bildpunkte je m)`. */
function flaeche(t, B, H, nimm, tue) {
  const P = t.getAttribute('POSITION'), N = t.getAttribute('NORMAL'), U = t.getAttribute('TEXCOORD_0'), I = t.getIndices().getArray(), p = V(), n = V();
  for (let k = 0; k < I.length; k += 3) {
    const e = [I[k], I[k + 1], I[k + 2]]; if (!nimm(e)) continue;
    const O = e.map(i => V(...P.getElement(i, []))), R = e.map(i => V(...N.getElement(i, []))), [a, b, c] = e.map(i => U.getElement(i, [])).map(u => [u[0] * B - .5, u[1] * H - .5]);
    const det = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]); if (!det) continue; const mass = Math.sqrt(Math.abs(det) / 2 / Math.max(1e-12, new T.Triangle(...O).getArea()));
    for (let y = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1])) - 1); y <= Math.min(H - 1, Math.ceil(Math.max(a[1], b[1], c[1])) + 1); y++) for (let x = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0])) - 1); x <= Math.min(B - 1, Math.ceil(Math.max(a[0], b[0], c[0])) + 1); x++) {
      const v = ((x - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (y - a[1])) / det, w = ((b[0] - a[0]) * (y - a[1]) - (x - a[0]) * (b[1] - a[1])) / det, l = 1.5 / Math.sqrt(Math.abs(det)); if (v < -l || w < -l || v + w > 1 + l) continue;
      p.set(0, 0, 0); n.set(0, 0, 0); [1 - v - w, v, w].forEach((g, m) => { p.addScaledVector(O[m], g); n.addScaledVector(R[m], g); }); tue(y * B + x, p, n.normalize(), mass);
    }
  }
}

const FINGER = ['index', 'middle', 'ring', 'pinky'];
/** Farbe der Hände gegen den Bestand, linear. Am Bild gemessen: Handrücken Rot zu Grün 1,44, Finger 1,52 wie auf g150-wirt-ganz-01.
 * Die Finger waren im Bestand deutlich röter als der Handrücken und bekommen deshalb einen eigenen Ausgleich. */
const HANDTON = [.93, .88, .94], FINGERTON = [.98, 1.28, 1.36];
export async function hautdetail(d) {
  const t = netz(d, 'Kopf'), m = t.getMaterial(), roh = async b => sharp(b.getImage()).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const { data: F, info: { width: B, height: H } } = await roh(m.getBaseColorTexture()), { data: R, info } = await roh(m.getNormalTexture()); if (info.width !== B || info.height !== H) throw new Error('Kartengröße der Haut');
  const gelenk = d.getRoot().listSkins()[0].listJoints(), ort = Object.fromEntries(gelenk.map(j => [j.getName(), V(...j.getWorldTranslation())])), J = t.getAttribute('JOINTS_0'), G = t.getAttribute('WEIGHTS_0'), P = t.getAttribute('POSITION');
  const hoehe = new Map(), farbe = new Map();
  for (const s of ['l', 'r']) {
    const o = n => ort[`${n}_${s}`], hand = o('hand'), hin = o('middle_01').clone().sub(hand), quer = o('pinky_01').clone().sub(o('index_01'));
    // Handrücken aus der Händigkeit: Rechte Hand flach, Finger voraus, Zeigefinger links, dann zeigt er nach oben.
    const ruecken = V().crossVectors(hin, quer).normalize().multiplyScalar(s === 'r' ? -1 : 1);
    const laenge = hin.length(), h = hin.clone().normalize(), q = V().crossVectors(ruecken, h).normalize(), eben = p => { const r = p.clone().sub(hand); return [r.dot(h), r.dot(q)]; };
    const kn = FINGER.map(f => eben(o(f + '_01'))), zug = kn.slice(1).map((k, i) => { const e = [(k[0] + kn[i][0]) / 2 - .008, (k[1] + kn[i][1]) / 2]; return [0, .25, .5, .75, 1].map(u => [T.MathUtils.lerp(-.01, e[0], u), T.MathUtils.lerp(e[1] * .45 + (i - 1) * .002, e[1], u) + .0035 * (wuerfel(i + 3, u * 4 + (s === 'l' ? 1 : 7)) - .5) * (u < 1 ? 2 : 0)]); });
    zug.push([zug[0][2], [(zug[0][3][0] + zug[1][2][0]) / 2, (zug[0][3][1] + zug[1][2][1]) / 2], zug[1][3]]); // Querast
    const zuZug = (x, y) => { let b = 1; for (const l of zug) for (let i = 1; i < l.length; i++) { const [ax, ay] = l[i - 1], dx = l[i][0] - ax, dy = l[i][1] - ay, u = T.MathUtils.clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy), 0, 1); b = Math.min(b, Math.hypot(x - ax - u * dx, y - ay - u * dy)); } return b; };
    const glieder = FINGER.flatMap(f => [['_01', .0075, 0], ['_02', .006, 1], ['_03', .0045, 1]].map(([k, w, falten], i) => ({ p: o(f + k), w, falten, r: o(f + (i < 2 ? `_0${i + 2}` : '_03')).clone().sub(o(f + (i < 2 ? k : '_02'))).normalize() }))).concat([{ p: o('thumb_02'), w: .007, falten: 1, r: o('thumb_03').clone().sub(o('thumb_02')).normalize() }, { p: o('thumb_03'), w: .006, falten: 1, r: o('thumb_03').clone().sub(o('thumb_02')).normalize() }]);
    const eigen = new Set(gelenk.flatMap((j, k) => j.getName().endsWith('_' + s) && /^(hand|lowerarm|index|middle|ring|pinky|thumb)/.test(j.getName()) ? [k] : [])), meine = i => { const g = G.getElement(i, []), k = g.indexOf(Math.max(...g)); return eigen.has(J.getElement(i, [])[k]); };
    flaeche(t, B, H, e => e.every(meine), (i, p, n, mass) => {
      const aussen = stufe(-.05, .45, n.dot(ruecken)), [x, y] = eben(p), fl = stufe(-.03, .005, x) * (1 - stufe(laenge - .022, laenge - .006, x)), vorn = stufe(laenge - .015, laenge + .03, x), c = HANDTON.map((k, j) => k * (1 + (FINGERTON[j] - 1) * vorn)); let z = 0;
      const ader = aussen * fl * glocke(zuZug(x, y), .0011), sehne = aussen * fl * stufe(.02, .05, x) * Math.max(...kn.map(k => glocke(y - k[1] * x / k[0], .0022)));
      z += .0004 * ader + .0003 * sehne; const kalt = .55 * ader; c[0] *= 1 - .20 * kalt; c[1] *= 1 - .06 * kalt; c[2] *= 1 + .04 * kalt; for (let j = 0; j < 3; j++) c[j] *= 1 + .05 * sehne;
      for (const g of glieder) {
        const r = p.clone().sub(g.p), l = r.dot(g.r), w = aussen * glocke(l, g.w) * glocke(r.addScaledVector(g.r, -l).length(), .013); if (w < .01) continue;
        c[1] *= 1 - .12 * w; c[2] *= 1 - .12 * w; if (g.falten) { const f = Math.max(0, Math.sin(l / .0019 * Math.PI + 1.3 * wolke(p.x * 300, p.y * 300))) ** 4 * w; z -= .0003 * f; for (let j = 0; j < 3; j++) c[j] *= 1 - .28 * f; } else z += .0008 * w;
      }
      // Schmutz: feine Wolken, zu den Fingerkuppen und an den Handkanten dichter. Dunkel und gelblich, nicht schwarz.
      const weit = stufe(laenge + .02, laenge + .075, x), dreck = stufe(.46, .82, .6 * wolke(p.x * 160 + 9, (p.y + p.z) * 160) + .4 * wolke(p.x * 620, (p.y - p.z) * 620)) * (.15 + .13 * weit), ton = .93 + .14 * wolke(p.x * 90, (p.y + p.z) * 90);
      [1, 1.06, 1.12].forEach((k, j) => { c[j] *= (1 - dreck * k) * ton; }); farbe.set(i, c); hoehe.set(i, [z, mass]);
    });
  }
  // Hals: zwei Hautstränge von der Kinnseite zur Grube und drei Querfalten (g150-wirt-vorn-01).
  flaeche(t, B, H, e => e.every(i => { const q = P.getElement(i, []); return q[1] > 1.40 && q[1] < 1.56 && q[2] < .02 && Math.abs(q[0]) < .09; }), (i, p, n, mass) => {
    const a = Math.abs(p.x), hoch = stufe(1.43, 1.46, p.y) * (1 - stufe(1.525, 1.545, p.y)), strang = hoch * glocke(a - T.MathUtils.mapLinear(p.y, 1.44, 1.54, .008, .021), .0032), nah = 1 - stufe(.04, .065, a);
    const quer = nah * hoch * Math.max(...[1.519, 1.499, 1.474].map((y, k) => glocke(p.y - y - .004 * Math.sin(p.x * 60 + k) - 2.2 * p.x * p.x, .0011) * (.6 + .4 * wolke(p.x * 200, k * 9))));
    if (strang + quer < .01) return; const f = 1 - .26 * quer + .05 * strang; farbe.set(i, [f, f * (1 - .05 * quer), f * (1 - .06 * quer)]); hoehe.set(i, [.0011 * strang - .0006 * quer, mass]);
  });
  for (const [i, c] of farbe) for (let j = 0; j < 3; j++) F[3 * i + j] = Math.round(srgb(linear(F[3 * i + j] / 255) * c[j]));
  for (const [i, [z, mass]] of hoehe) {
    const h = k => hoehe.get(k)?.[0] ?? z, n = [0, 1, 2].map(j => R[3 * i + j] / 127.5 - 1), w = V(n[0] / Math.max(.2, n[2]) - (h(i + 1) - h(i - 1)) * mass / 2, n[1] / Math.max(.2, n[2]) + (h(i + B) - h(i - B)) * mass / 2, 1).normalize();
    w.toArray().forEach((x, j) => { R[3 * i + j] = Math.round(127.5 * (x + 1)); });
  }
  const zurueck = async (b, daten, quality) => b.setImage(new Uint8Array(await sharp(daten, { raw: { width: B, height: H, channels: 3 } }).webp({ quality }).toBuffer())).setMimeType('image/webp');
  await zurueck(m.getBaseColorTexture(), F, 90); await zurueck(m.getNormalTexture(), R, 90);
  return farbe.size;
}
