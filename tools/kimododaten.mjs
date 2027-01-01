/** D1338 · Kimodo SOMA-RP → lokale Drehungen der Spielfigur, vorwärts −Z.
 * Gleiche Übertragung wie in der Probe, direkt aus den drei lokalen NPZ. */
import { readFileSync } from 'node:fs';
import { unzipSync } from 'fflate';
import { Matrix4, Quaternion, Vector3 } from 'three';

const bilderzahl = 180, gelenkzahl = 77;
const seiten = ['l', 'r'];
// SOMA-RP, einschließlich der ausgelassenen Gesichts- und Fingerkanäle.
const gelenk = { pelvis: 0, spine_01: 1, spine_02: 2, spine_03: 3, neck_01: 4, Head: 6 };
for (const [i, s] of seiten.entries()) {
  const arm = 11 + 28 * i, bein = 67 + 5 * i;
  for (const [j, k] of ['clavicle', 'upperarm', 'lowerarm', 'hand'].entries()) gelenk[k + '_' + s] = arm + j;
  for (const [j, k] of ['thigh', 'calf', 'foot', 'ball'].entries()) gelenk[k + '_' + s] = bein + j;
}
export const namen = Object.keys(gelenk);
const halbkreis = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.PI);
const zwischen = (a, b) => new Quaternion().setFromUnitVectors(a.clone().normalize(), b.clone().normalize());

// Nur die drei bekannten numerischen NPY-1.0-Felder in C-Reihenfolge. Kein
// Ausführen des Python-Kopfs, kein Einlesen von Objekten oder Pickle-Daten.
function feld(archiv, name, form, typ) {
  const daten = Buffer.from(archiv[name + '.npy']);
  const anfang = 10 + daten.readUInt16LE(8), kopf = daten.toString('ascii', 10, anfang);
  const format = typ === Float32Array ? '<f4' : '|b1';
  if (daten[0] !== 0x93 || daten.toString('ascii', 1, 6) !== 'NUMPY' || daten.readUInt16LE(6) !== 1 ||
      !kopf.includes("'descr': '" + format + "'") || !kopf.includes("'fortran_order': False") ||
      !kopf.includes("'shape': (" + form.join(', ') + ")") ||
      daten.length !== anfang + form.reduce((a, b) => a * b) * typ.BYTES_PER_ELEMENT)
    throw Error('Unerwartetes NPY-Format für ' + name);
  const werte = new typ(daten.buffer.slice(daten.byteOffset + anfang, daten.byteOffset + daten.length));
  if (!werte.every(Number.isFinite)) throw Error('Ungültiger Wert in ' + name);
  return werte;
}

export function probe(name) {
  const archiv = unzipSync(readFileSync('.cache/referenz/kimodo/daten/' + (name.startsWith('axt') ? 'axt/' : '') + 'kimodo_' + name + '.npz'));
  const p = feld(archiv, 'posed_joints', [bilderzahl, gelenkzahl, 3], Float32Array);
  const r = feld(archiv, 'global_rot_mats', [bilderzahl, gelenkzahl, 3, 3], Float32Array);
  const f = feld(archiv, 'foot_contacts', [bilderzahl, 6], Uint8Array);
  const ort = (i, k) => new Vector3().fromArray(p, 3 * (i * gelenkzahl + gelenk[k]));
  function drehung(i, k) {
    const j = 9 * (i * gelenkzahl + gelenk[k]);
    return new Quaternion().setFromRotationMatrix(new Matrix4().set(
      r[j], r[j + 1], r[j + 2], 0,
      r[j + 3], r[j + 4], r[j + 5], 0,
      r[j + 6], r[j + 7], r[j + 8], 0,
      0, 0, 0, 1,
    )).normalize();
  }
  // Ruhelage aus dem mittleren Abstand im Bezugssystem des Elternknochens.
  function ruhe(k, kind) {
    const v = new Vector3();
    for (let i = 0; i < bilderzahl; i++)
      v.add(ort(i, kind).sub(ort(i, k)).applyQuaternion(drehung(i, k).invert()));
    return v.divideScalar(bilderzahl).applyQuaternion(halbkreis);
  }
  const boden = i => [0, 1, 3, 4].map(j => !!f[6 * i + j]);
  return { ort, drehung, ruhe, boden };
}

function uebertrage(knoten, quelle) {
  const ort = k => new Vector3(...knoten[k].getWorldTranslation());
  const lokal = k => new Vector3(...knoten[k].getTranslation());
  const ruhe = k => new Quaternion(...knoten[k].getWorldRotation()).normalize();
  const a = ort('thigh_l').distanceTo(ort('calf_l')), b = ort('calf_l').distanceTo(ort('foot_l'));
  const massstab = (a + b) / (quelle.ruhe('thigh_l', 'calf_l').length() + quelle.ruhe('calf_l', 'foot_l').length());
  const ziel = (i, k) => quelle.ort(i, k).multiplyScalar(massstab).applyQuaternion(halbkreis);
  const ausrichtung = {};
  for (const s of seiten) {
    for (const [von, bis] of [['upperarm', 'lowerarm'], ['lowerarm', 'hand'], ['thigh', 'calf'], ['calf', 'foot']]) {
      const k = von + '_' + s, kind = bis + '_' + s;
      ausrichtung[k] = zwischen(ort(kind).sub(ort(k)), quelle.ruhe(k, kind));
    }
    ausrichtung['hand_' + s] = ausrichtung['lowerarm_' + s];
  }
  const bilder = Array.from({ length: bilderzahl }, (_, i) => {
    const welt = { root: ruhe('root') };
    for (const k of namen) {
      const q = halbkreis.clone().multiply(quelle.drehung(i, k)).multiply(halbkreis);
      if (ausrichtung[k]) q.multiply(ausrichtung[k]);
      welt[k] = q.multiply(ruhe(k)).normalize();
    }
    const mitte = ziel(i, 'thigh_l').lerp(ziel(i, 'thigh_r'), .5);
    const p = mitte.sub(lokal('thigh_l').lerp(lokal('thigh_r'), .5).applyQuaternion(welt.pelvis));
    // Zwei-Knochen-IK auf die Knöchelbahn. Die Beugeebene folgt der Aufnahme.
    let tief = Infinity;
    for (const s of seiten) {
      const oben = 'thigh_' + s, unten = 'calf_' + s, fuss = 'foot_' + s;
      const huefte = lokal(oben).applyQuaternion(welt.pelvis).add(p);
      const bein = ziel(i, fuss).sub(huefte).clampLength(0, a + b - .0015); // 1,5 mm Streckreserve wie in der Probe
      const laenge = bein.length(), achse = bein.clone().normalize();
      const oberschenkel = lokal(unten).applyQuaternion(welt[oben]);
      const unterschenkel = lokal(fuss).applyQuaternion(welt[unten]);
      const pol = oberschenkel.clone().projectOnPlane(achse);
      if (pol.length() < .02) // Nahe der Streckung (2 cm) die Vorwärtsrichtung des Oberschenkels nehmen.
        pol.set(0, 0, 1).applyQuaternion(quelle.drehung(i, oben)).applyQuaternion(halbkreis).projectOnPlane(achse);
      const x = (a * a - b * b + laenge * laenge) / (2 * laenge);
      const knie = achse.multiplyScalar(x).addScaledVector(pol.normalize(), Math.sqrt(Math.max(0, a * a - x * x)));
      welt[oben].premultiply(zwischen(oberschenkel, knie));
      welt[unten].premultiply(zwischen(unterschenkel, bein.clone().sub(knie)));
      const ballen = huefte.add(bein).add(lokal('ball_' + s).applyQuaternion(welt[fuss]));
      tief = Math.min(tief, ballen.y);
    }
    const q = {};
    for (const k of namen) {
      const eltern = knoten[k].getParentNode()?.getName();
      if (!welt[eltern]) throw Error('Fehlender Elternknochen für ' + k);
      q[k] = welt[eltern].clone().invert().multiply(welt[k]).normalize().toArray();
    }
    return { p, q, tief, boden: quelle.boden(i) };
  });
  // Wie in der Probe das untere Zehntel der Ballenhöhen an der Ruhelage ausrichten.
  const grund = bilder.map(b => b.tief).sort((a, b) => a - b)[Math.floor(bilderzahl / 10)] - ort('ball_l').y;
  const start = bilder[0].p.clone().setY(grund), versatz = ort('pelvis').setY(0).sub(ort('root'));
  const zurueck = ruhe('root').invert();
  return { namen, bilder: bilder.map(({ p, q, boden }) => {
    p.sub(start);
    const weg = Math.hypot(p.x, p.z);
    return { q, p: p.add(versatz).applyQuaternion(zurueck).toArray(), weg, boden };
  }) };
}

export function kimododaten(knoten) {
  return Object.fromEntries(['loslaufen_anhalten', 'laufen', 'wende'].map(name => [name, uebertrage(knoten, probe(name))]));
}
