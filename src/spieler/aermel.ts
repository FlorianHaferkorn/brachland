/** D1690 · Schnitt in Metern, relativ zum Schlüsselbein. */
import * as T from 'three';

type Stand = Record<string, number[]>;
const v = () => new T.Vector3(), q = () => new T.Quaternion();
const ursprung = (m: T.Matrix4) => v().setFromMatrixPosition(m);
const dreh = (m: T.Matrix4) => q().setFromRotationMatrix(m);
const clamp = (x: number) => T.MathUtils.clamp(x, 0, 1);
const weich = T.MathUtils.smoothstep;
export const FORMEN = 12;
// Neun Querschnitte je Seite, Setzung 40 mm Abstand. Nahmodell,
// Fernfigur und Schatten teilen an einem Skelett dieselben Hilfsknochen.
const schritt = .04, von = -4, bis = 4;
const stellungen = new WeakMap<T.Bone, number[]>();

function arm(m: T.SkinnedMesh, stand: Stand, seite: string, neu: T.Bone[], invers: T.Matrix4[]) {
  const { bones, boneInverses } = m.skeleton;
  const g = m.geometry, { position: p, normal: n, skinIndex: j, skinWeight: w } = g.attributes;
  const nr = (name: string) => bones.findIndex(b => b.name === name + '_' + seite);
  const a = nr('clavicle'), o = nr('upperarm'), u = nr('lowerarm'), h = nr('unterarm_ende');
  const matrix = (i: number) => new T.Matrix4().fromArray(stand[bones[i].name]);
  const ruhe = (i: number) => matrix(i).multiply(boneInverses[i].clone().invert());
  const bezug = ruhe(a).invert();
  const lokal = (i: number) => bezug.clone().multiply(ruhe(i));
  const schulter = ursprung(lokal(o)), gelenk = ursprung(lokal(u));
  const oben = v().subVectors(gelenk, schulter).normalize();
  const unten = bones[nr('hand')].position.clone().applyQuaternion(dreh(lokal(u))).normalize();
  const achse = v().addVectors(oben, unten).normalize();
  const innen = v().subVectors(unten, oben).normalize();
  const start = dreh(lokal(o)).invert(), ziel = dreh(lokal(h)).invert();
  const mat = bones.map((b, i) => stand[b.name] ? bezug.clone().multiply(matrix(i)).multiply(m.bindMatrix) : null);
  const summe = new T.Matrix4(), zurueck = m.bindMatrix.clone().invert().multiply(boneInverses[a].clone().invert());
  const auswaerts = v().set(seite === 'l' ? -1 : 1, 0, 0).transformDirection(bezug);
  const ruhend = q().setFromUnitVectors(oben, unten);
  const anfang = neu.length;
  const ringe: { b: T.Bone; s: number; mitte: T.Vector3; lage: T.Quaternion }[] = [];
  const faktoren = m.morphTargetInfluences!;
  const vorhanden = bones[a].children.some(b => b.name === 'aermel_' + von + '_' + seite);
  for (let k = von; k <= bis; k++) {
    const name = 'aermel_' + k + '_' + seite;
    const b = vorhanden ? bones[a].children.find(b => b.name === name) as T.Bone : new T.Bone();
    if (!vorhanden) {
      b.name = name;
      bones[a].add(b);
    }
    neu.push(b);
    invers.push(boneInverses[a]);
    const s = k * schritt;
    const mitte = gelenk.clone().addScaledVector(achse, s);
    const lage = q().setFromUnitVectors(achse, oben).invert()
      .multiply(q().slerp(q().setFromUnitVectors(unten, oben), clamp(.5 + s / .20)));
    ringe.push({ b, s, mitte, lage });
  }
  // Einmalige Rückbindung. Die vier Gewichte eines kubischen B-Splines
  // laufen zur inneren Ansatznaht hin aus. Am Bund wird der Drall starr.
  for (let i = 0; i < p.count; i++) {
    let arm = false;
    summe.elements.fill(0);
    for (let k = 0; k < 4; k++) {
      const gewicht = w.getComponent(i, k);
      if (!gewicht) continue;
      const id = j.getComponent(i, k), M = mat[id];
      if (!M || !bones[id].name.endsWith('_' + seite)) { arm = false; break; }
      if (id !== a) arm = true;
      for (let l = 0; l < 16; l++) summe.elements[l] += gewicht * M.elements[l];
    }
    if (!arm) continue;
    const pos = v().fromBufferAttribute(p, i).applyMatrix4(summe);
    const s = v().subVectors(pos, gelenk).dot(achse);
    const seitenlage = v().subVectors(pos, gelenk).dot(auswaerts);
    const naht = (1 - weich(seitenlage, -.07, -.005)) * (1 - weich(s, -.135, -.02));
    const f = T.MathUtils.clamp(s / schritt - 1.65 * naht + weich(s, .10, .18), von - 1, bis + 1);
    const k = Math.min(bis, Math.floor(f)), t = f - k;
    const normal = v().fromBufferAttribute(n, i).transformDirection(summe).transformDirection(zurueck);
    pos.applyMatrix4(zurueck);
    p.setXYZ(i, pos.x, pos.y, pos.z);
    n.setXYZ(i, normal.x, normal.y, normal.z);
    const id = (r: number) => anfang + T.MathUtils.clamp(k + r, von, bis) - von;
    const ab = T.MathUtils.clamp(k - 1, von, bis - 3) - von + anfang;
    const werte = [0, 0, 0, 0];
    const spline = [(1 - t) ** 3 / 6, (4 - 6 * t * t + 3 * t * t * t) / 6, (1 + 3 * t + 3 * t * t - 3 * t * t * t) / 6, t ** 3 / 6];
    for (let l = 0; l < 4; l++) werte[id(l - 1) - ab] += spline[l];
    j.setXYZW(i, ab, ab + 1, ab + 2, ab + 3);
    w.setXYZW(i, werte[0], werte[1], werte[2], werte[3]);
  }
  if (vorhanden) return;
  const ell = v(), weg = v(), lauf = v(), oq = q(), uq = q();
  const grund = q().setFromUnitVectors(achse, oben), zurHand = q().setFromUnitVectors(achse, unten);
  const basis = q(), knick = q(), drall = q(), ident = q(), hilfe = q(), offset = v(), punkt = v();
  // Die Drallknochen sind Kinder des Unterarms und werden im Baum
  // vor dem ersten Ring aktualisiert. Dieser stellt auch seine Geschwister.
  // Die verschränkten Arme spannen auch die Passe. Stellung beider
  // Handgelenke relativ zur Brust aus den lokalen Drehungen berechnen,
  // unabhängig von der Besuchsreihenfolge im Skelett.
  const brust = bones.find(b => b.name === 'spine_03')!;
  const links = bones.find(b => b.name === 'hand_l')!;
  const rechts = bones.find(b => b.name === 'hand_r')!;
  const l = v(), r = v();
  function hand(p: T.Vector3, knochen: T.Bone) {
    p.copy(knochen.position);
    for (let b = knochen.parent; b && b !== brust; b = b.parent) {
      p.applyQuaternion(b.quaternion).add(b.position);
    }
  }
  const erster = ringe[0].b;
  erster.updateMatrix = function () {
    if (seite === 'l') {
      hand(l, links);
      hand(r, rechts);
      // Setzung aus Idle_Ruhig, Hände mehr als 100 mm über Kreuz,
      // 17–18 cm vor der Brust. Stetiger Übergang beim Lösen.
      faktoren[2 * FORMEN] = weich(r.x - l.x, .04, .10)
        * (1 - weich(Math.abs(l.y + .015), .02, .10))
        * (1 - weich(Math.abs(r.y + .079), .02, .10))
        * (1 - weich(Math.abs(l.z - .184), .03, .12))
        * (1 - weich(Math.abs(r.z - .169), .03, .12));
    }
    ell.copy(bones[u].position).applyQuaternion(bones[o].quaternion).add(bones[o].position);
    oq.copy(bones[o].quaternion).multiply(start);
    uq.copy(bones[o].quaternion).multiply(bones[u].quaternion).multiply(bones[h].quaternion).multiply(ziel);
    weg.copy(unten).applyQuaternion(uq);
    lauf.copy(oben).applyQuaternion(oq);
    basis.copy(oq).multiply(grund);
    knick.setFromUnitVectors(lauf, weg);
    drall.copy(knick).multiply(basis).invert().multiply(uq).multiply(zurHand);
    const rund = weich(Math.max(lauf.angleTo(weg), oq.angleTo(ident)), .32, 1.2);
    const luft = .010 * weich(lauf.angleTo(oben), .4, 1.2) * weich(-lauf.dot(innen), .1, .7);
    // Die zwölf Faktoren sind relativ zum angezogenen Stand. Die
    // Korrekturformen dazu berechnet armzug.mjs über die Clipbank.
    // Three übergibt die Faktoren dem Vertexshader als Uniform.
    const ab = seite === 'l' ? 0 : FORMEN;
    const vor = oq.w < 0 ? -1 : 1;
    faktoren[ab] = oq.x * vor;
    faktoren[ab + 1] = oq.y * vor;
    faktoren[ab + 2] = oq.z * vor;
    faktoren[ab + 3] = 1 - lauf.dot(oben);
    faktoren[ab + 4] = knick.x - ruhend.x;
    faktoren[ab + 5] = knick.y - ruhend.y;
    faktoren[ab + 6] = knick.z - ruhend.z;
    faktoren[ab + 7] = oben.dot(unten) - lauf.dot(weg);
    faktoren[ab + 8] = drall.dot(hilfe.set(achse.x, achse.y, achse.z, 0)) * (drall.w < 0 ? -1 : 1);
    faktoren[ab + 9] = rund;
    faktoren[ab + 10] = lauf.dot(innen) - oben.dot(innen);
    faktoren[ab + 11] = lauf.dot(auswaerts) - oben.dot(auswaerts);
    // Beugung über ±100 mm, am Gelenk der halbe Winkel. Der Handdrall
    // verteilt sich über 240 mm. Die 18 mm Versatz der Ellbogenfalte
    // stammen aus dem ruhenden Schnitt, in der Beuge zentrieren.
    for (let i = 0; i < ringe.length; i++) {
      const { b, s, mitte, lage } = ringe[i];
      const f = clamp(1 + s / .16);
      const d = b.quaternion.slerpQuaternions(ident, knick, clamp(.5 + s / .20)).multiply(basis)
        .multiply(hilfe.slerpQuaternions(ident, drall, clamp((s + .08) / .24))).multiply(lage);
      d.slerp(ident, 1 - f);
      const z = b.position;
      if (s < 0) z.copy(gelenk).addScaledVector(oben, -.16).lerp(ell, f);
      else z.copy(ell).addScaledVector(weg, s);
      punkt.copy(gelenk).addScaledVector(s < 0 ? oben : unten, s);
      offset.copy(mitte).addScaledVector(innen, .018).lerp(punkt, weich(Math.abs(s), .03, .15));
      offset.lerp(punkt, 1 - rund);
      z.sub(offset.applyQuaternion(d))
        .addScaledVector(auswaerts, luft * (1 - weich(s, -.14, 0)) * weich(s, -.16, -.10));
    }
    T.Bone.prototype.updateMatrix.call(this);
  };
}

export function legeAermelAn(m: T.SkinnedMesh, stand: Stand): void {
  m.geometry = m.geometry.clone();
  m.geometry.userData = { ...m.geometry.userData, aermelEigen: true };
  const traeger = m.skeleton.bones.find(b => b.name === 'clavicle_l')!;
  let werte = stellungen.get(traeger);
  if (!werte) {
    werte = Array<number>(FORMEN * 2 + 1).fill(0);
    stellungen.set(traeger, werte);
  }
  m.morphTargetInfluences = werte;
  // W kodiert Seite und Schrittweite in Zehntel-µm. Die statischen
  // Verschiebungen liest Three als relative Formen vor der Hautbindung.
  const g = m.geometry;
  if (g.hasAttribute('_armzug_0')) {
    g.morphTargetsRelative = true;
    g.morphAttributes.position = [];
    // Einmal je Geometrie, auch wenn Nah- und Fernmodell das Skelett teilen.
    for (let k = 0; k < FORMEN; k++) {
      const name = '_armzug_' + k, form = g.getAttribute(name);
      const links = new Float32Array(form.count * 3), rechts = new Float32Array(form.count * 3);
      for (let i = 0; i < form.count; i++) {
        const seite = form.getW(i);
        if (!seite) continue;
        const ziel = seite < 0 ? links : rechts;
        for (let j = 0; j < 3; j++) ziel[3 * i + j] = form.getComponent(i, j) * Math.abs(seite) / 10000000;
      }
      g.morphAttributes.position[k] = new T.BufferAttribute(links, 3);
      g.morphAttributes.position[k + FORMEN] = new T.BufferAttribute(rechts, 3);
      g.deleteAttribute(name);
    }
  }
  if (g.hasAttribute('_kreuz')) {
    if (!g.morphAttributes.position) throw new Error('Schulterkorrektur ohne Ärmelformen');
    const form = g.getAttribute('_kreuz');
    const delta = new Float32Array(form.count * 3);
    for (let i = 0; i < form.count; i++) {
      for (let j = 0; j < 3; j++) delta[3 * i + j] = form.getComponent(i, j) * Math.abs(form.getW(i)) / 10000000;
    }
    g.morphAttributes.position[2 * FORMEN] = new T.BufferAttribute(delta, 3);
    g.deleteAttribute('_kreuz');
  }
  const neu = [...m.skeleton.bones], invers = [...m.skeleton.boneInverses];
  arm(m, stand, 'l', neu, invers);
  arm(m, stand, 'r', neu, invers);
  m.skeleton = new T.Skeleton(neu, invers);
}
