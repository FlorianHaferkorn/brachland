/** D1646–D1655 · Nachtlager. Maße in m, als Setzungen nach dem Rastbild. Bett, Rucksack, Laterne, Kiste und Stroh stehen im Hausrat. */
import * as THREE from 'three';
import { brettkiste, feldbett, laterneUndBecher, rucksack, stroh, type Punkt } from './hausrat.js';
import type { Stubenbau } from './stubenbau.js';

// Mitte des freien Brettfelds in der Rückwand (rohbau), m.
export const MONDSPALT = new THREE.Vector3(1.0525, 1.94, -2.5);

/** Drei achteckige Querschnitte mit abgebrochenen Kanten. Ober- und
 * Unterseite bleiben als tragende Flächen waagerecht. */
function torfsode(h: number) {
  const rand = [[-.14, -.052], [-.126, -.07], [.131, -.068], [.145, -.045],
    [.144, .059], [.115, .07], [-.128, .069], [-.145, .043]];
  const ecken: Punkt[] = [];
  for (const [k, y] of [[.93, -h / 2], [1, h * .29], [.89, h / 2]]) {
    for (const [x, z] of rand) ecken.push([x * k, y, z * k]);
  }
  const flaechen: Punkt[] = [];
  for (let i = 0; i < 8; i++) {
    const j = (i + 1) % 8;
    for (const k of [0, 8]) {
      flaechen.push([i + k, i + k + 8, j + k], [j + k, i + k + 8, j + k + 8]);
    }
    if (i > 0 && i < 7) flaechen.push([0, i, j], [16, j + 16, i + 16]);
  }
  const g = new THREE.BufferGeometry();
  const punkte = flaechen.flat().map(i => ecken[i]);
  g.setAttribute('position', new THREE.Float32BufferAttribute(punkte.flat(), 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(punkte.flatMap(([x,y,z]) => [x * 3, (y + z) * 4]), 2));
  g.computeVertexNormals();
  return g;
}

/** Soden im Kreuzverband. Maße wie in torfstadelbau.ts (D1430). Jede
 * Schicht ruht auf der vorherigen, nur oben sind Soden entnommen. */
function torflager(b: Stubenbau) {
  const h = .108;
  const sode = torfsode(h);
  const stapel = [
    { x: -1.85, z: -.36, breite: 3, tiefe: 3, lagen: 15 },
    { x: -1.85, z: -1.92, breite: 4, tiefe: 4, lagen: 14 },
    { x: -.64, z: -1.92, breite: 3, tiefe: 3, lagen: 12 },
    { x: .27, z: -1.92, breite: 2, tiefe: 3, lagen: 9 },
  ];
  const torf = new THREE.InstancedMesh(sode, b.torf, stapel.reduce((n, s) => n + 2 * s.breite * s.tiefe * s.lagen, 0));
  torf.name = 'Torf';
  torf.castShadow = torf.receiveShadow = true;
  torf.count = 0;
  for (const { x, z, breite, tiefe, lagen } of stapel) {
    for (let k = 0; k < lagen; k++) {
      const quer = k % 2, dx = quer ? .15 : .30, dz = quer ? .30 : .15;
      for (let i = 0; i < breite * (quer ? 2 : 1); i++) for (let j = 0; j < tiefe * (quer ? 1 : 2); j++) {
        if (k === lagen - 1 && b.zufall() < .32) continue;
        const dreh = quer * Math.PI / 2 + (b.zufall() - .5) * .04;
        torf.setMatrixAt(torf.count, new THREE.Matrix4().makeRotationY(dreh)
          .setPosition(x + (i + .5) * dx, (k + .5) * h, z + (j + .5) * dz));
        torf.setColorAt(torf.count++, new THREE.Color(0xffe2c6).multiplyScalar(.56 + .5 * b.zufall()));
      }
    }
  }
  b.gruppe.add(torf);
}

export function baueLager(b: Stubenbau) {
  feldbett(b);
  rucksack(b);
  laterneUndBecher(b);
  torflager(b);
  brettkiste(b);
  stroh(b);
}
