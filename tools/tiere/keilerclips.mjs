/**
 * D1369: Stand und Schritt des Wurzelkeilers. Reines Node, kein Aufruf für sich (`keilerfein.mjs`).
 * Vorlage Schritt: Eadweard Muybridge, Animal Locomotion (1887), Tafel 674 „Sow; walking“, National Gallery of Art, gemeinfrei
 * (https://www.nga.gov/artworks/220582-plate-number-674-sow-walking). Abgelesen an zwölf Seitenbildern, ein Umlauf = 13 Bilder,
 * Massstab aus dem Gitter der Wand (rund 580 Bildpunkte je Meter): Fussfolge, Standanteil, Weite, Bahn und Höhe der Klaue,
 * Neigung des Mittelfusses hinten im Stand und vorn im Schwung. Schulter, Ellbogen, Hüfte und Knie folgen über die Knochenlängen.
 * Abweichungen, benannt: Die Dauer steht nicht auf der Tafel (hier rund 1 m/s, ruhiger Schritt). Die Weite ist auf die Rückenhöhe
 * des Keilers umgerechnet (1,07 Rückenhöhen). Links und rechts laufen gleich, die Tafel zeigt kleine Unterschiede. Die Neigung des
 * vorderen Mittelfusses im Stand und das Kippen der Klaue sind zwischen den ablesbaren Bildern ergänzt.
 * Für Trab, Lauf und Hauerstoss liegt keine Vorlage vor: Dafür gibt es hier keinen Clip.
 * Achsen: −z vorn, y oben, links = −x. Alle Gelenke stehen in der Bindelage ungedreht.
 */
import { Object3D, Quaternion, Vector3 } from 'three';
import { klemme, misch } from './formnetz.mjs';

const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), GRAD = Math.PI / 180;
/** Stützstellen [Anteil, Wert] mit weichem, überschwingfreiem Verlauf (Fritsch–Carlson). */
export function verlauf(L) {
  const n = L.length, d = L.slice(1).map((p, i) => (p[1] - L[i][1]) / (p[0] - L[i][0]));
  const m = L.map((_, i) => (i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i])));
  return t => {
    let i = 0; while (i < n - 2 && t > L[i + 1][0]) i++;
    const h = L[i + 1][0] - L[i][0], u = klemme((t - L[i][0]) / h), a = L[i][1], b = L[i + 1][1];
    return a * (2 * u ** 3 - 3 * u * u + 1) + b * (3 * u * u - 2 * u ** 3) + h * (m[i] * (u ** 3 - 2 * u * u + u) + m[i + 1] * (u ** 3 - u * u));
  };
}
/**
 * `start`: Anteil des Umlaufs, bei dem die Klaue aufsetzt (hinten links, vorn links, hinten rechts, vorn rechts). `mitte`: Klaue in der
 * Standmitte (z). `vor`/`hoch`: Weg und Höhe im Schwung, Anteil des Schwungs → Anteil des Standwegs bzw. Meter.
 * `mittel`: Neigung des Mittelfusses in Grad über den Umlauf, positiv = Gelenk vor der Klaue. `klaue`: Kippen über die Spitze in Grad.
 */
export const SCHRITT = {
  weite: .94, dauer: .96, stand: .72, start: { hl: 0, vl: .25, hr: .5, vr: .75 },
  hinten: {
    mitte: .17,
    vor: verlauf([[0, 0], [.09, .03], [.25, .10], [.36, .29], [.64, .67], [.82, .82], [.92, 1], [1, 1]]),
    hoch: verlauf([[0, 0], [.25, .052], [.6, .066], [.82, .060], [1, 0]]),
    mittel: verlauf([[0, -18], [.10, -18], [.40, -4], [.60, 14], [.67, 18], [.72, 22], [.80, 10], [.90, 2], [1, -18]]),
    klaue: verlauf([[0, 0], [.62, 0], [.72, 34], [.80, 44], [.90, 18], [.97, 0], [1, 0]]),
  },
  vorn: {
    mitte: -.40,
    vor: verlauf([[0, 0], [.10, .04], [.31, .26], [.52, .58], [.73, .83], [.92, 1], [1, 1]]),
    hoch: verlauf([[0, 0], [.31, .052], [.52, .069], [.73, .052], [1, 0]]),
    mittel: verlauf([[0, -12], [.36, 0], [.60, 14], [.72, 30], [.80, 54], [.88, 36], [.95, 4], [1, -12]]),
    klaue: verlauf([[0, 0], [.62, 0], [.72, 38], [.80, 76], [.90, 40], [.97, 0], [1, 0]]),
  },
};
export const BEINE = { vl: ['L', true], vr: ['R', true], hl: ['L', false], hr: ['R', false] };
const KETTE = (s, vorn) => (vorn ? ['FrontUpperLeg', 'FrontLowerLeg', 'IKFrontLeg', 'FF'] : ['BackUpperLeg', 'BackLowerLeg', 'IKBackLeg', 'FFB']).map(n => n + s);
/** Abstand der Klauenspitze vor der Klauenmitte, m: Über sie rollt der Fuss ab. */
const SPITZE = .030;

/** Schreibt `Idle` und `Walk` in das Dokument. `sohle`: Mitte der Klaue am Boden je Bein → [x, y, z]. Rückgabe: Bericht. */
export function schreibeClips(d, sohle) {
  const wurzel = d.getRoot(), puffer = wurzel.listBuffers()[0], obj = new Map(), knoten = new Map(), boden = new Object3D();
  const baue = k => { const o = new Object3D(); o.name = k.getName(); o.position.fromArray(k.getTranslation()); obj.set(o.name, o); knoten.set(o.name, k); for (const c of k.listChildren()) o.add(baue(c)); return o; };
  for (const k of wurzel.listScenes()[0].listChildren()) boden.add(baue(k));
  boden.updateMatrixWorld(true);
  const g = n => { const o = obj.get(n); if (!o) throw Error('Gelenk fehlt: ' + n); return o; }, ort = n => g(n).getWorldPosition(new Vector3());
  const ruhe = new Map([...obj].map(([n, o]) => [n, o.position.clone()]));
  const setzeLage = (n, q) => { const o = g(n); o.quaternion.copy(o.parent.getWorldQuaternion(new Quaternion()).invert().multiply(q)); o.updateMatrixWorld(true); };
  const lege = (n, p) => { const o = g(n); o.position.copy(o.parent.worldToLocal(p.clone())); o.updateMatrixWorld(true); };
  const um = (achse, w) => new Quaternion().setFromAxisAngle(achse, w), zwischen = (a, b) => new Quaternion().setFromUnitVectors(a.clone().normalize(), b.clone().normalize());
  const bein = Object.entries(BEINE).map(([f, [s, vorn]]) => {
    const n = KETTE(s, vorn), [A, B, C, F] = n.map(ort), m = C.clone().sub(F), spitze = new Vector3(sohle[f][0], 0, sohle[f][2] - SPITZE);
    return { f, s, vorn, n, ab: B.clone().sub(A), bc: C.clone().sub(B), m, neigung: Math.atan2(-m.z, m.y), spitze, fessel: F.clone().sub(spitze) };
  });
  /** Stellt die Haltung zum Umlaufanteil `p` (`null` = Stand). Rückgabe: So weit fehlt dem kürzesten Stützbein die Länge, m. */
  function stelle(p, senke = 0) {
    for (const [n, o] of obj) { o.position.copy(ruhe.get(n)); o.quaternion.identity(); }
    boden.updateMatrixWorld(true);
    if (p === null) return 0;
    let rest = 0; const W = SCHRITT, halb = W.weite * W.stand / 2;
    lege('Body', ort('Body').add(new Vector3(0, -senke, 0)));
    // Schwanz: schwingt auf der Tafel einmal je Umlauf zur Seite, das Ende später als der Ansatz.
    ['Tail1', 'Tail2'].forEach((n, i) => setzeLage(n, um(Y, (.10 + .08 * i) * Math.sin(2 * Math.PI * (p - .1 - i * .12)))));
    for (const b of bein) {
      const T = b.vorn ? W.vorn : W.hinten; let q = p - W.start[b.f]; q -= Math.floor(q);
      const steht = q < W.stand, u = (q - W.stand) / (1 - W.stand), z = steht ? misch(-halb, halb, q / W.stand) : halb - 2 * halb * T.vor(u);
      const kipp = um(X, -T.klaue(q) * GRAD), mittel = um(X, b.neigung - T.mittel(q) * GRAD);
      const spitze = new Vector3(b.spitze.x, steht ? 0 : T.hoch(u), T.mitte + z - SPITZE), C = b.m.clone().applyQuaternion(mittel).add(b.fessel.clone().applyQuaternion(kipp)).add(spitze);
      // Das Schulterblatt schwingt mit dem Lauf: am Buggelenk rund 5 cm vor und 7 cm zurück.
      if (b.vorn) { const v = klemme(-z / halb, -1, 1); setzeLage('FrontShoulder' + b.s, um(X, v * (v > 0 ? .19 : .26))); }
      const [a, m, ik, zeh] = b.n, A = ort(a), l1 = b.ab.length(), l2 = b.bc.length(), weg = C.clone().sub(A), lang = weg.length(), l = klemme(lang, Math.abs(l1 - l2) + .004, l1 + l2 - .002);
      weg.normalize();
      const pol = new Vector3(0, 0, b.vorn ? 1 : -1); pol.addScaledVector(weg, -pol.dot(weg)).normalize();
      const t = (l1 * l1 - l2 * l2 + l * l) / (2 * l), K = A.clone().addScaledVector(weg, t).addScaledVector(pol, Math.sqrt(Math.max(0, l1 * l1 - t * t))), E = A.clone().addScaledVector(weg, l);
      setzeLage(a, zwischen(b.ab, K.clone().sub(A))); setzeLage(m, zwischen(b.bc, E.clone().sub(K)));
      if (steht) rest = Math.max(rest, lang - l);
      lege(ik, E); setzeLage(ik, mittel); setzeLage(zeh, kipp);
    }
    return rest;
  }
  const N = 26, groesster = s => { let r = 0; for (let i = 0; i < N; i++) r = Math.max(r, stelle(i / N, s)); return r; };
  // Der Rücken bleibt auf der Tafel fast eben: eine feste Senkung für den ganzen Umlauf.
  let senke = 0; for (let k = 0; k < 24 && groesster(senke) > 5e-4; k++) senke += .004;
  const rest = groesster(senke), acc = (typ, f) => d.createAccessor().setType(typ).setArray(new Float32Array(f)).setBuffer(puffer);
  const schreibe = (name, zeiten, haltung) => {
    const spur = new Map([...knoten.keys()].map(n => [n, { t: [], o: [] }]));
    zeiten.forEach((_, i) => { haltung(i); for (const [n, e] of spur) { const o = g(n), q = o.quaternion.toArray(); e.t.push(...o.position.toArray()); if (e.o.length && e.o.slice(-4).reduce((s, x, j) => s + x * q[j], 0) < 0) q.forEach((x, j) => { q[j] = -x; }); e.o.push(...q); } });
    const a = d.createAnimation(name), zeit = acc('SCALAR', zeiten), ruht = (f, r) => f.every((v, i) => Math.abs(v - r[i % r.length]) < 2e-5);
    // Beide Clips führen dieselben Gelenke, damit beim Wechsel keine Stellung stehen bleibt.
    for (const [n, e] of spur) for (const [weg, art, feld, r, immer] of [['translation', 'VEC3', e.t, ruhe.get(n).toArray(), /^(Body|IK)/], ['rotation', 'VEC4', e.o, [0, 0, 0, 1], /Leg|FF|Shoulder|Tail/]]) {
      if (ruht(feld, r) && !(immer.test(n) && !n.endsWith('_Sohle'))) continue;
      const s = d.createAnimationSampler().setInput(zeit).setOutput(acc(art, feld)).setInterpolation('LINEAR');
      a.addSampler(s).addChannel(d.createAnimationChannel().setTargetNode(knoten.get(n)).setTargetPath(weg).setSampler(s));
    }
    return a;
  };
  // Stand: die Haltung des gemessenen Körpers. Atem, Blick und Gewichtsverlagerung legt im Spiel `Koerperfein` darüber.
  schreibe('Idle', [0, 2], () => stelle(null));
  schreibe('Walk', Array.from({ length: N + 1 }, (_, i) => SCHRITT.dauer * i / N), i => stelle((i % N) / N, senke))
    .setExtras({ gang: { weite: SCHRITT.weite, dauer: SCHRITT.dauer, stand: SCHRITT.stand, start: SCHRITT.start } });
  return `Schritt: Rumpf sinkt ${(senke * 1000).toFixed(0)} mm, Rest ${(rest * 1000).toFixed(1)} mm, ${(SCHRITT.weite / SCHRITT.dauer).toFixed(2)} m/s`;
}
