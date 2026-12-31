/** D1608. Ruhende Requisiten der Editorbühne. Alle Maße in m als Setzung. */
import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mulberry } from '../world/wandschaden.js';

function verbinde(teile: T.BufferGeometry[]) {
  const netz = mergeGeometries(teile);
  for (const teil of teile) teil.dispose();
  return netz;
}

function bogen(punkte: number[][], radius: number) {
  const kurve = new T.CatmullRomCurve3(punkte.map(([x, y, z]) => new T.Vector3(x, y, z)));
  return new T.TubeGeometry(kurve, 48, radius, 8);
}

/** Abgebrochene Halme auf dem Lehmboden. Die untere Facette liegt bei y = 0.
 * Setzungen: 4–19 cm lang, 2–5 mm dick. In der Trittspur bleibt der Lehm frei. */
export function strohstreu() {
  const zufall = mulberry(1608);
  const halm = new T.CylinderGeometry(1, 1, 1, 6, 1, true, Math.PI / 6).rotateX(Math.PI / 2);
  const streu = new T.InstancedMesh(halm, new T.MeshStandardMaterial({ roughness: .96 }), 680);
  const lage = new T.Object3D();
  const stroh = new T.Color('#c6a066'), staub = new T.Color('#6e502e'), farbe = new T.Color();
  for (let i = 0; i < streu.count; i++) {
    // Häufchen beiderseits des Durchgangs. Frei von Ballen, Kanne und Rad.
    const seite = zufall() < .5 ? 1 : -1;
    const x = seite * (.45 + zufall() * .94);
    const z = -.9 + zufall() * 1.86;
    const radius = .001 + .0015 * zufall();
    lage.position.set(x, radius * Math.cos(Math.PI / 6), z);
    lage.rotation.y = Math.sin(x * 7 + z * 5) * 2 + (zufall() - .5) * 1.56;
    lage.scale.set(radius, radius, .04 + .15 * zufall());
    lage.updateMatrix();
    streu.setMatrixAt(i, lage.matrix);
    streu.setColorAt(i, farbe.copy(staub).lerp(stroh, zufall()));
  }
  return streu;
}

/** Verzinktes Blech mit umgelegtem Standring, Sicken, Schulter und Deckel.
 * Der feste Tragebügel ist beidseits mit den Laschen vernietet. */
export function milchkanne() {
  const profil = [
    [0, .009], [.124, .009], [.13, 0], [.142, 0], [.146, .005], [.146, .022],
    [.14, .027], [.14, .047], [.144, .05], [.144, .055], [.14, .058],
  ];
  for (let i = 1; i < 32; i++) profil.push([.14, .058 + i * .008]);
  profil.push([.14, .314], [.144, .317], [.144, .323], [.14, .326],
    [.14, .339], [.135, .353], [.095, .396], [.09, .407], [.09, .437],
    [.099, .44], [.099, .448], [.086, .451], [.086, .46], [.077, .464], [0, .464]);
  const korpus = new T.LatheGeometry(profil.map(([r, y]) => new T.Vector2(r, y)), 64);
  const p = korpus.getAttribute('position');
  const patina = new Float32Array(p.count * 3);
  const zink = new T.Color('#9cabb2'), rost = new T.Color('#754424');
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    // Örtliche Dellen im Mantel, Standring und Sicken bleiben rund.
    const delle = (a: number, b: number, c: number, s: number) =>
      Math.exp(-((x - a) ** 2 + (y - b) ** 2 + (z - c) ** 2) / (s * s));
    const r = 1 - .13 * delle(.07, .19, -.121, .048) - .08 * delle(-.07, .105, -.121, .03)
      - .09 * delle(-.13, .235, .052, .034);
    if (y > .058 && y < .314) p.setXYZ(i, x * r, y, z * r);
    const fleck = Math.sin(61 * x + 23 * z) * Math.sin(106 * y + 23 * x);
    const abrieb = y < .027 || Math.abs(y - .32) < .006 || y > .437;
    zink.clone().lerp(rost, Math.max(0, fleck - (abrieb ? .08 : .82)))
      .multiplyScalar(.82 + .13 * fleck).toArray(patina, i * 3);
  }
  korpus.setAttribute('color', new T.BufferAttribute(patina, 3));
  korpus.computeVertexNormals();
  const eisen: T.BufferGeometry[] = [
    bogen([[-.15, .329, 0], [-.153, .46, 0], [-.112, .537, 0], [-.062, .549, 0],
      [.062, .549, 0], [.112, .537, 0], [.153, .46, 0], [.15, .329, 0]], .006),
    new T.CylinderGeometry(.014, .014, .124, 16).rotateZ(Math.PI / 2).translate(0, .55, 0),
    bogen([[-.04, .463, 0], [-.032, .483, 0], [.032, .483, 0], [.04, .463, 0]], .005),
  ];
  for (const s of [-1, 1]) {
    eisen.push(new T.BoxGeometry(.012, .045, .032).translate(s * .144, .323, 0),
      new T.CylinderGeometry(.01, .01, .026, 16).rotateZ(Math.PI / 2).translate(s * .15, .329, 0));
  }
  return { korpus, buegel: verbinde(eisen) };
}

// Drei Kleinballen, 96 × 34 × 48 cm. Die oberen Kanten bleiben als Auflager
// eben, die seitlich herausstehenden Halme folgen der Pressrichtung.
const xHalb = .48, yHalb = .17, zHalb = .24;
export const BALLEN = [
  { x: -1.07, y: yHalb, z: 1.63, winkel: 0 },
  { x: -1.07, y: yHalb, z: 2.13, winkel: 0 },
  { x: -1.04, y: 3 * yHalb, z: 1.85, winkel: -.12 },
];

/** Ein Halm: Ansatz bei x = 0, Spitze bei x = 1, gehoben um z = 1. Auch für das lose Heu der Zufluchten (D1762). */
export function heuhalm() {
  const halm = new T.BufferGeometry();
  halm.setAttribute('position', new T.Float32BufferAttribute([
    0, -.5, 0, 0, .5, 0, .56, -.34, .8, .56, .34, .8, 1, -.9, 1,
  ], 3));
  halm.setIndex([0, 1, 2, 1, 3, 2, 2, 3, 4]);
  halm.computeVertexNormals();
  return halm;
}

export function heustapel() {
  const wurf = mulberry(1608);
  const kern = new T.BoxGeometry(2 * xHalb, 2 * yHalb, 2 * zHalb, 36, 14, 18);
  const p = kern.getAttribute('position');
  const farben = new Float32Array(p.count * 3);
  const punkt = new T.Vector3(), innen = new T.Vector3(), heu = new T.Color('#998053');
  const grenze = new T.Vector3(xHalb, yHalb, zHalb).subScalar(.044);
  const unten = grenze.clone().negate();
  for (let i = 0; i < p.count; i++) {
    punkt.fromBufferAttribute(p, i);
    innen.copy(punkt).clamp(unten, grenze);
    punkt.sub(innen).setLength(.044).add(innen);
    const { x, y, z } = punkt;
    const falte = Math.sin(64 * x + 13 * y) * Math.sin(89 * y + 32 * z);
    p.setXYZ(i, x, y, z * (1 + falte * .023));
    heu.clone().multiplyScalar(.57 + .22 * falte + .55 * y).toArray(farben, i * 3);
  }
  kern.setAttribute('color', new T.BufferAttribute(farben, 3));
  kern.computeVertexNormals();

  const schnur: T.BufferGeometry[] = [];
  for (const x of [-.26, .26]) {
    // Das Garn liegt im nachgiebigen Pressgut. Auf den Standflächen
    // versinkt es bis zur Außenkante, an den Seiten bleibt es sichtbar.
    const pfad = new T.CurvePath<T.Vector3>();
    const ecken: T.Vector3[] = [];
    for (let k = 0; k < 4; k++) {
      const my = Math.sign(Math.cos((k + .5) * Math.PI / 2)) * .122;
      const mz = Math.sign(Math.sin((k + .5) * Math.PI / 2)) * .196;
      for (let j = 0; j <= 6; j++) {
        const a = (k + j / 6) * Math.PI / 2;
        ecken.push(new T.Vector3(x, my + .044 * Math.cos(a), mz + .044 * Math.sin(a)));
      }
    }
    ecken.forEach((v, i) => pfad.add(new T.LineCurve3(v, ecken[(i + 1) % ecken.length])));
    schnur.push(new T.TubeGeometry(pfad, 80, .004, 6, true));
  }
  // Ein sanft geknicktes, zur Spitze auslaufendes Band pro Halm. Die Basis
  // sitzt im Pressgut. Ritztiefe und Streuung sind statische Setzungen.
  const halm = heuhalm();
  const jeBallen = 2400;
  const halme = new T.InstancedMesh(halm, new T.MeshStandardMaterial({
    side: T.DoubleSide, roughness: .97,
  }), BALLEN.length * jeBallen);
  const lage = new T.Object3D(), faser = new T.Object3D(), matrix = new T.Matrix4();
  const farbe = new T.Color();
  const hell = new T.Color('#d7bb78'), dunkel = new T.Color('#584425');
  BALLEN.forEach(({ x, y, z, winkel }, i) => {
    lage.position.set(x, y, z);
    lage.rotation.y = winkel;
    lage.updateMatrix();
    for (let j = 0; j < jeBallen; j++) {
      const seite = wurf() < .25, oben = !seite && i === 2 && wurf() < .32;
      const vorzeichen = wurf() < .5 ? 1 : -1;
      const u = (wurf() - .5) * 2, v = (wurf() - .5) * 2;
      if (oben) faser.position.set(.428 * u, .162, .19 * v);
      else if (seite) faser.position.set(.47 * vorzeichen, .115 * v, .186 * u);
      else faser.position.set(.428 * u, .115 * v, .23 * vorzeichen);
      faser.rotation.set(oben ? -Math.PI / 2 : 0, seite ? vorzeichen * Math.PI / 2 :
        vorzeichen < 0 && !oben ? Math.PI : 0, (wurf() - .5) * .59 + (wurf() < .5 ? 0 : Math.PI), 'YXZ');
      faser.scale.set(.045 + .107 * wurf(), .002 + .004 * wurf(), .014 + .026 * wurf());
      faser.updateMatrix();
      const n = i * jeBallen + j;
      halme.setMatrixAt(n, matrix.multiplyMatrices(lage.matrix, faser.matrix));
      halme.setColorAt(n, farbe.copy(dunkel).lerp(hell, wurf() ** 2));
    }
  });
  return { kern, garn: verbinde(schnur), halme };
}
