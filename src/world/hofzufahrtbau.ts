/** Netze der Hofzufahrt (D1420): Decke mit Radspuren, Gras, Blüten, Steine, Laub, Fensterläden und Vordach. Maße in Metern, fest je Saat. */
import * as THREE from 'three';
import type { Oeffnung } from './hausaufnahme.js';
import { ausEinfahrt, bodenlage, bordkante, DECKE, deckenhub, type Pflanzenart } from './hofzufahrt.js';
import { imRahmen, mal, Netzbau, ton, type P3, type Rahmen, type Ton } from './netzbau.js';
import { mulberry, wertrauschen } from './wandschaden.js';

type Hoehe = (x: number, z: number) => number;
const mische = (a: Ton, b: Ton, f: number): Ton => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];

export function baueDecke(hoehe: Hoehe): THREE.BufferGeometry {
  const schritt = .1, nu = Math.round((DECKE.u1 - DECKE.u0) / schritt), nv = Math.round((DECKE.v1 - DECKE.v0) / schritt), w = nu + 1;
  const ort: number[] = [], uv: number[] = [], lage: number[] = [], index: number[] = [], drin: boolean[] = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const u = DECKE.u0 + i * schritt, v = DECKE.v0 + j * schritt, [x, z] = ausEinfahrt(u, v), l = bodenlage(u, v);
    ort.push(x, hoehe(x, z) + deckenhub(u, v), z); uv.push(u, v); lage.push(l.belag, l.kies, l.rad, l.mitte); drin.push(l.belag > .12 || v < bordkante(u) + .35);
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const k = j * w + i; if (drin[k] || drin[k + 1] || drin[k + w] || drin[k + w + 1]) index.push(k, k + 1, k + w, k + 1, k + w + 1, k + w); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(ort, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('lage', new THREE.Float32BufferAttribute(lage, 4));
  g.setIndex(index); g.computeVertexNormals();
  if (g.getAttribute('normal').getY(index[0]) < 0) { for (let i = 0; i < index.length; i += 3) [index[i + 1], index[i + 2]] = [index[i + 2], index[i + 1]]; g.setIndex(index); g.computeVertexNormals(); }
  return g;
}

/** Eine Pflanze aus Halmen, Blättern und Blütenständen; Farben je Punkt, Fußpunkt im Ursprung. */
export function pflanzengeometrie(art: Pflanzenart, saat: number): THREE.BufferGeometry {
  const wurf = mulberry(saat), ort: number[] = [], normale: number[] = [], farbe: number[] = [], index: number[] = [];
  const punkt = (p: P3, n: P3, f: Ton) => { ort.push(...p); normale.push(...n); farbe.push(...f); return ort.length / 3 - 1; };
  const halm = (hoch: number, breit: number, neig: number, bogen: number, fuss: number, unten: Ton, oben: Ton, teile = 2, w = wurf() * 6.283): P3 => {
    const X = Math.cos(w), Z = Math.sin(w), q = w + 1.571 + (wurf() - .5), bx = Math.cos(q), bz = Math.sin(q), f0 = fuss * Math.sqrt(wurf()), b0 = ort.length / 3; let p: P3 = [0, 0, 0];
    for (let k = 0; k <= teile; k++) {
      const t = k / teile, aus = f0 + hoch * (neig * t + bogen * t * t), br = breit * (1 - .9 * t * t) / 2; p = [X * aus, hoch * (t - .5 * bogen * t * t * t), Z * aus];
      for (const s of [-1, 1]) punkt([p[0] + bx * br * s, p[1], p[2] + bz * br * s], [X * .4, .9, Z * .4], mische(unten, oben, t));
      if (k) { const b = b0 + 2 * k; index.push(b - 2, b - 1, b, b, b - 1, b + 1); }
    }
    return p;
  };
  /** Kleine Kuppe aus vier Flächen, für Einzelblüten und Körner. */
  const tupfer = (p: P3, r: number, hoch: number, f: Ton, unten = mal(f, .62)) => {
    const w = wurf() * 6.283, s = punkt([p[0], p[1] + hoch, p[2]], [0, 1, 0], f), e = [0, 1, 2, 3].map(i => { const a = w + i * 1.571; return punkt([p[0] + r * Math.cos(a), p[1], p[2] + r * Math.sin(a)], [.6 * Math.cos(a), .6, .6 * Math.sin(a)], unten); });
    for (let i = 0; i < 4; i++) index.push(s, e[(i + 1) % 4], e[i]);
  };
  const blatt = (lang: number, breit: number, w: number, y: number, steig: number, f: Ton) => {
    const X = Math.cos(w), Z = Math.sin(w), a = punkt([0, y, 0], [0, 1, 0], mal(f, .6)), m = lang * .55, l = punkt([X * m - Z * breit, y + steig * .75, Z * m + X * breit], [-Z * .3, .9, X * .3], f), r = punkt([X * m + Z * breit, y + steig * .75, Z * m - X * breit], [Z * .3, .9, -X * .3], mal(f, .9)), s = punkt([X * lang, y + steig * .55, Z * lang], [X * .3, .9, Z * .3], mal(f, 1.1));
    index.push(a, l, r, l, s, r);
  };
  const gruen = ton('#5f7a34'), satt = ton('#46632c'), stroh = ton('#a39a62'), basis = ton('#4d5a2a');
  if (art === 'rasen') for (let i = 0; i < 26; i++) halm(.05 + .10 * wurf(), .0055 + .003 * wurf(), .15 + .6 * wurf(), .15 + .5 * wurf(), .085, basis, mische(gruen, stroh, .35 * wurf()));
  else if (art === 'saum') {
    for (let i = 0; i < 24; i++) halm(.16 + .26 * wurf(), .0065 + .004 * wurf(), .10 + .35 * wurf(), .25 + .6 * wurf(), .06, basis, mische(gruen, stroh, .6 * wurf()), 3);
    // Rispen: das Gras blüht, weil hier niemand mäht.
    for (let i = 0; i < 3; i++) { const p = halm(.42 + .20 * wurf(), .003, .05 + .15 * wurf(), .12 + .2 * wurf(), .04, basis, stroh, 3); for (let k = 0; k < 5; k++) tupfer([p[0] * (1 - .05 * k), p[1] - .016 * k, p[2] * (1 - .05 * k)], .005, .012, stroh); }
  } else if (art === 'dolde') {
    for (let i = 0; i < 7; i++) blatt(.13 + .08 * wurf(), .035, wurf() * 6.283, .05 + .2 * wurf(), .06, satt);
    for (let i = 0; i < 5; i++) { const p = halm(.38 + .24 * wurf(), .0045, .04 + .16 * wurf(), .05, .04, basis, gruen, 3), r = .035 + .022 * wurf(); for (let k = 0; k < 17; k++) { const a = k * 2.4, d = r * Math.sqrt((k + .5) / 17); tupfer([p[0] + d * Math.cos(a), p[1] + .016 - 5 * d * d, p[2] + d * Math.sin(a)], .0095, .006, ton('#e9e6da', .92 + .1 * wurf())); } }
  } else if (art === 'garbe') {
    for (let i = 0; i < 9; i++) halm(.12 + .14 * wurf(), .010, .2 + .4 * wurf(), .3, .05, basis, satt);
    for (let i = 0; i < 4; i++) { const p = halm(.30 + .22 * wurf(), .0045, .05 + .2 * wurf(), .06, .04, basis, gruen, 3); for (let k = 0; k < 12; k++) { const a = k * 2.4, d = .030 * Math.sqrt((k + .5) / 12); tupfer([p[0] + d * Math.cos(a), p[1] + .004 - 3 * d * d, p[2] + d * Math.sin(a)], .0088, .008, ton('#d9b02c', .9 + .2 * wurf()), ton('#8a6a14')); } }
  } else if (art === 'klee') {
    for (let i = 0; i < 15; i++) { const w = wurf() * 6.283, d = .03 + .10 * wurf(), y = .05 + .11 * wurf(); for (let k = 0; k < 3; k++) { const a = w + k * 2.094, c: P3 = [d * Math.cos(w), y, d * Math.sin(w)], b = ort.length / 3; blatt(.026, .010, a, 0, .003, satt); for (let q = b; q < ort.length / 3; q++) { ort[q * 3] += c[0]; ort[q * 3 + 1] += c[1]; ort[q * 3 + 2] += c[2]; } } }
    for (let i = 0; i < 4; i++) { const p = halm(.13 + .14 * wurf(), .004, .1 + .3 * wurf(), .1, .05, basis, gruen); for (let k = 0; k < 20; k++) { const y = 1 - (k + .5) / 20 * 1.6, q = Math.sqrt(1 - Math.min(1, y * y)), a = k * 2.4; tupfer([p[0] + .012 * q * Math.cos(a), p[1] + .012 * y, p[2] + .012 * q * Math.sin(a)], .0042, .008, ton('#c98aa6', .85 + .3 * wurf()), ton('#8c4f70')); } }
  } else {
    for (let i = 0; i < 8; i++) blatt(.12 + .07 * wurf(), .025, wurf() * 6.283, .01, .05 + .04 * wurf(), satt);
    for (let i = 0; i < 4; i++) { const h = .34 + .22 * wurf(), p = halm(h, .0045, .03 + .12 * wurf(), .03, .03, basis, gruen, 3); for (let q = 0; q < 9; q++) for (let k = 0; k < 4; k++) { const a = q * .7 + k * 1.571, r = .011 * (1 - q / 12), t = 1 - q * .055; tupfer([p[0] * t + r * Math.cos(a), p[1] * t + (1 - t) * .02, p[2] * t + r * Math.sin(a)], .0065, .010, ton('#6d5fa6', .85 + .35 * wurf()), ton('#41386e')); } }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(ort, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(normale, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(farbe, 3));
  g.setIndex(index); return g;
}

/** Abgerollter Stein mit Halbmesser 1, unten flacher. */
export function steingeometrie(fein: number, saat: number): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(1, fein), p = g.getAttribute('position'), f = new Float32Array(p.count * 3), n = new Float32Array(p.count * 3), v = new THREE.Vector3();
  const form = (d: THREE.Vector3) => { const r = 1 + .26 * (wertrauschen(d.x * 1.3 + 9, d.y * 1.3 + d.z * 1.7 + 9, saat) - .5) + .10 * (wertrauschen(d.x * 4 + 20, d.y * 4 + d.z * 3 + 20, saat + 1) - .5); return new THREE.Vector3(d.x * r, d.y * r * .62, d.z * r * .84); };
  const t1 = new THREE.Vector3(), t2 = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize(); const o = form(v); t1.set(-v.y, v.x, .01).normalize(); t2.crossVectors(v, t1).normalize();
    // Normale aus der Form selbst, damit die Dreiecke des Körpers nicht als Facetten stehen.
    const a = form(v.clone().addScaledVector(t1, .08).normalize()).sub(o), b = form(v.clone().addScaledVector(t2, .08).normalize()).sub(o), c = a.cross(b).normalize(); if (c.dot(v) < 0) c.negate();
    p.setXYZ(i, o.x, o.y, o.z); c.toArray(n, i * 3); const h = .78 + .3 * wertrauschen(v.x * 2.4 + 5, v.z * 2.4 + v.y + 5, saat + 2) - .28 * Math.max(0, -v.y - .1); f.set([h, h, h], i * 3);
  }
  g.setAttribute('normal', new THREE.BufferAttribute(n, 3)); g.setAttribute('color', new THREE.BufferAttribute(f, 3)); return g;
}
/** Ahornblatt, 9 cm, trocken gewölbt; beide Seiten sichtbar. */
export function laubgeometrie(): THREE.BufferGeometry {
  const r = [1, .52, .86, .40, .70, .34, .55, .34, .70, .40, .86, .52], ort = [0, .004, 0], normale = [0, 1, 0], farbe = [.9, .9, .9], index: number[] = [];
  r.forEach((l, i) => { const a = i / 12 * 6.283, x = l * .05 * Math.cos(a), z = l * .05 * Math.sin(a); ort.push(x, .003 + l * l * .011 + .006 * Math.sin(a * 2), z); normale.push(-x * 6, 1, -z * 6); const f = l > .6 ? 1.1 : .8; farbe.push(f, f, f); index.push(0, 1 + (i + 1) % 12, 1 + i); });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(ort, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(normale, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(farbe, 3)); g.setIndex(index); return g;
}

/** Aufgeklappte Bretterläden an allen Fenstern und ein kleines Vordach über der Tür. */
export function baueLaeden(fenster: readonly Oeffnung[], tuer?: Oeffnung): THREE.BufferGeometry {
  const holz = new Netzbau(), gruen = ton('#4d6045'), wurf = mulberry(1429);
  for (const o of fenster) for (const s of [-1, 1]) {
    // Ein Laden von sechs ist aus dem oberen Band gerutscht und hängt schief.
    const r: Rahmen = { x: o.x, y: o.unten, z: o.z, nx: o.nx, nz: o.nz }, h = o.oben - o.unten, b = o.breite / 2, x0 = s < 0 ? -o.breite / 2 - .11 - b : o.breite / 2 + .11, f = mal(gruen, .8 + .4 * wurf()), haengt = wurf() < .16 ? .05 : 0;
    for (let i = 0; i < 3; i++) holz.kasten(r, x0 + i * b / 3 + .003, x0 + (i + 1) * b / 3 - .003, -.02 - haengt * i, h + .02 - haengt * i, .028, .050, mal(f, .9 + .2 * wurf()), 'vlrou');
    for (const y of [.14, h - .20]) holz.kasten(r, x0 + .02, x0 + b - .02, y - haengt, y + .08 - haengt, .050, .070, mal(f, .92), 'vlrou');
  }
  if (tuer) {
    const r: Rahmen = { x: tuer.x, y: tuer.oben + .22, z: tuer.z, nx: tuer.nx, nz: tuer.nz }, a = tuer.breite / 2 + .28, braun = ton('#5d4c39'), P = (x: number, y: number, z: number) => imRahmen(r, x, y, z);
    for (const s of [-1, 1]) { const x = s * (a - .12); holz.kasten(r, x - .035, x + .035, -.30, .22, .02, .09, braun); holz.rohr([P(x, -.26, .06), P(x, .08, .58)], .032, 4, braun); }
    for (let i = 0; i < 5; i++) { const z0 = .02 + i * .15, z1 = z0 + .17, y = (z: number) => .27 - .30 * z; holz.viereck([P(-a, y(z0) + .012, z0), P(a, y(z0) + .012, z0), P(a, y(z1) + .025, z1), P(-a, y(z1) + .025, z1)], [r.nx * .3, .95, r.nz * .3], [[0, 0], [0, 2 * a], [.17, 2 * a], [.17, 0]], mal(braun, .9 + .3 * wurf())); holz.kasten(r, -a, a, y(z1) - .005, y(z1) + .025, z1 - .01, z1, mal(braun, .8), 'vu'); }
  }
  return holz.geometrie();
}
