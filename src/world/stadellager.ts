/** D1646–D1655 · Nachtlager. Maße in m, als Setzungen nach dem Rastbild.
 * Die Flamme bezeichnet die Lichtmitte, nicht den Fuß der Laterne. */
import * as THREE from 'three';
import type { Stubenbau } from './stubenbau.js';

type Punkt = [number, number, number];
export const FLAMME: Punkt = [-.797, .585, .825];

function bogen(b: Stubenbau, m: THREE.Material, r: number, punkte: Punkt[], geschlossen = false) {
  const kurve = new THREE.CatmullRomCurve3(punkte.map(p => new THREE.Vector3(...p)), geschlossen);
  return b.teil(m, new THREE.TubeGeometry(kurve, punkte.length * 3, r, 7, geschlossen), 0, 0, 0);
}

/** Gemeinsames Raster für Stoffbahnen und gefüllte Hüllen. */
function bahn(nx: number, ny: number, punkt: (u: number, v: number) => Punkt) {
  const g = new THREE.PlaneGeometry(1, 1, nx, ny);
  for (let i = 0; i < g.attributes.position.count; i++) {
    g.attributes.position.setXYZ(i, ...punkt(g.attributes.uv.getX(i), g.attributes.uv.getY(i)));
  }
  g.computeVertexNormals();
  return g;
}

/** Kissen und Sack mit abgeflachter Auflage, an der Naht eingezogen. */
function huelle(b: Stubenbau, m: THREE.Material, [x, y, z]: Punkt, [rx, ry, rz]: Punkt, naht = false) {
  const potenz = (a: number) => Math.sign(a) * Math.pow(Math.abs(a), .51);
  const punkt = (u: number, v: number): Punkt => {
    const winkel = u * Math.PI * 2, breite = (v - .5) * Math.PI;
    const h = potenz(Math.sin(breite)), k = potenz(Math.cos(breite));
    const falten = .026 * Math.sin(17 * winkel + 6 * h) + .019 * Math.sin(9 * winkel - 4 * h);
    const rand = k * (1 + falten + (naht ? .08 : -.02) * Math.exp(-9 * Math.abs(h)));
    return [x + rx * rand * potenz(Math.cos(winkel)), y + ry * h, z - rz * rand * potenz(Math.sin(winkel))];
  };
  if (naht) bogen(b, m, .003, Array.from({ length: 60 }, (_, i) => punkt(i / 60, .5)), true);
  return b.teil(m, bahn(64, 20, punkt), 0, 0, 0);
}

function feldbett(b: Stubenbau) {
  const leinen = b.stoff.clone();
  leinen.color.set(0xb7a58d);
  // Drei Scheren unter den Holmen. Füße liegen auf y = 0, Gelenke verbinden
  // die seitlich versetzten Streben. Die Leinwand hängt zur Mitte 25 mm durch.
  for (const x of [-.70, .11, .92]) {
    for (const s of [-1, 1]) {
      const t = x + s * .014;
      bogen(b, b.eisen, .014, [[t, .02, s * .305], [t, .448, -s * .35]]);
      b.kasten(b.leder, t, .012, s * .305, .038, .024, .053, .006);
    }
    b.walze(b.messing, x, .234, -.0225, .012, .012, .07).rotation.z = Math.PI / 2;
  }
  for (const s of [-1, 1]) {
    b.walze(b.eisen, .11, .45, s * .35, .019, .019, 1.94).rotation.z = Math.PI / 2;
    b.walze(b.eisen, .11 + s * .95, .45, 0, .015, .015, .70).rotation.x = Math.PI / 2;
  }
  b.teil(leinen, bahn(12, 24, (u, v) =>
    [1.06 - 1.90 * u, .468 - .025 * Math.sin(v * Math.PI) * Math.sin(u * Math.PI), (v - .5) * .70]), 0, 0, 0).name = 'Bett';
  // Gesteppte Unterlage auf dem Tuch. Die Oberseite greift um wenige mm
  // in die tiefen Falten, damit an den Rändern kein Lichtspalt bleibt.
  const polster = b.kasten(leinen, .11, .476, 0, 1.89, .055, .695, .024);
  const p = polster.geometry.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const rand = Math.abs(p.getZ(i)) / .348;
    const senke = .012 * Math.cos(p.getX(i) * Math.PI / 1.89) * (1 - rand);
    p.setY(i, p.getY(i) + .012 * rand - senke);
  }
  polster.geometry.computeVertexNormals();
  huelle(b, leinen, [-.62, .592, .008], [.207, .093, .296], true);

  const wolle = b.stoff.clone();
  wolle.side = THREE.DoubleSide;
  wolle.color.set(0xffffff);
  wolle.vertexColors = true;
  // Der vordere Saum fällt ab der Rundung des Holms unter seinem Gewicht.
  const decke = (u: number, v: number): Punkt => {
    const x = 1.04 - 1.5 * u + .009 * Math.sin(v * 12 + u);
    const falte = Math.sin(x * 29 + v * 3) * .008 + Math.cos(x * 58 - v * 5) * .004;
    const rueckschlag = .05 * Math.exp(-((u - .967) ** 2) / .001);
    if (v <= .66) {
      const f = v / .66;
      return [x, .512 + rueckschlag + falte + .009 * Math.cos(5 * f + 15 * u)
        - .02 * Math.sin(Math.PI * f), -.35 + .70 * f];
    }
    const winkel = Math.min(1, (v - .66) / .08) * Math.PI / 2;
    const fall = Math.max(0, (v - .74) / .26);
    return [x, .512 + rueckschlag + falte - .055 * (1 - Math.cos(winkel))
      - fall * (.21 + .07 * Math.cos(x * 6 - 3) + .02 * Math.sin(10 * x)),
    .35 + (.055 + falte) * Math.sin(winkel) + fall * Math.sin(24 * x) * .009];
  };
  const g = bahn(132, 48, decke), farben = [];
  for (let i = 0; i < g.attributes.uv.count; i++) {
    const d = Math.abs(Math.abs(g.attributes.uv.getX(i) - .5) - .367);
    const ton = new THREE.Color(d < .021 || (d > .032 && d < .047) ? 0x80362c : d < .052 ? 0xb9a58e : 0x655c54);
    farben.push(...ton.multiplyScalar(.82 + b.zufall() * .28).toArray());
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(farben, 3));
  b.teil(wolle, g, 0, 0, 0);
  const saum = b.stoff.clone();
  saum.color.set(0x675948);
  bogen(b, saum, .005, Array.from({ length: 90 }, (_, i) => decke(i / 89, 1)));
  for (let i = 0; i < 84; i++) {
    const [x, y, z] = decke((i + b.zufall()) / 84, 1);
    bogen(b, saum, .0018, [[x, y, z], [x + .004, y - .015 - .024 * b.zufall(), z + .004]]);
  }
}

function rucksack(b: Stubenbau) {
  const segeltuch = b.stoff.clone();
  segeltuch.color.set(0x716447);
  const x = -.158;
  huelle(b, segeltuch, [x, .246, .687], [.19, .246, .128]).name = 'Rucksack';
  huelle(b, segeltuch, [x, .46, .71], [.196, .059, .157]);
  huelle(b, segeltuch, [x, .159, .824], [.13, .112, .042]);
  bogen(b, b.leder, .011, [[x - .066, .49, .665], [x, .555, .665], [x + .066, .49, .665]]);
  for (const s of [-1, 1]) {
    const t = x + s * .134;
    bogen(b, b.leder, .018, [[t, .425, .61], [t + s * .064, .33, .515], [t + s * .07, .08, .55], [t, .07, .614]]);
    b.kasten(b.leder, t, .352, .809, .032, .239, .018, .006).rotation.x = .154;
    b.kasten(b.messing, t, .332, .818, .044, .037, .008, .004);
    b.kasten(b.leder, t, .332, .823, .032, .024, .004);
    b.walze(b.messing, t, .30, .813, .004, .004, .006, 8).rotation.x = Math.PI / 2;
  }
  b.kasten(b.leder, x, .17, .866, .111, .078, .007, .003).rotation.z = .08;
  for (let i = -4; i <= 4; i++) for (const s of [-1, 1]) {
    b.kasten(b.stoff, x + .012 * i, .17 + s * .034 + i * .001, .87, .003, .012, .002);
  }
}

function laterneUndBecher(b: Stubenbau) {
  const fuss = .40;
  const [x, y, z] = FLAMME;
  function profil(m: THREE.Material, radien: number[][], ort = x, tiefe = z) {
    return b.teil(m, new THREE.LatheGeometry(radien.map(([r, h]) => new THREE.Vector2(r, h)), 32), ort, fuss, tiefe);
  }
  const lack = new THREE.MeshStandardMaterial({ color: 0x35534b, roughness: .47, metalness: .42 });
  profil(lack, [[.074, 0], [.078, .006], [.078, .012], [.072, .014], [.066, .077],
    [.058, .086], [.031, .092], [0, .092]]).name = 'Laterne';
  b.walze(b.messing, x, .495, z, .026, .026, .015);
  b.walze(b.eisen, x, .51, z, .058, .052, .017);
  b.walze(b.messing, x, .526, z, .018, .024, .02);
  b.walze(b.eisen, x, .542, z, .006, .006, .015);
  profil(b.glas, [[.037, .117], [.055, .134], [.059, .156], [.056, .182], [.043, .234], [.044, .249]]).castShadow = false;
  const feuer = new THREE.MeshBasicMaterial({ color: 0xffe6a8, toneMapped: false });
  b.teil(feuer, new THREE.LatheGeometry([new THREE.Vector2(0, -.036), new THREE.Vector2(.012, -.022),
    new THREE.Vector2(.011, -.009), new THREE.Vector2(0, .036)], 12), x, y, z).castShadow = false;
  profil(b.eisen, [[.043, .245], [.07, .25], [.07, .255], [.048, .262], [.038, .284], [.038, .304],
    [.057, .309], [.057, .314], [.021, .326], [0, .327]]);
  for (const s of [-1, 1]) {
    bogen(b, lack, .009, [[x + s * .055, .467, z], [x + s * .087, .51, z], [x + s * .08, .63, z], [x + s * .036, .68, z]]);
    bogen(b, b.messing, .0018, [[x - .083, .61, z], [x, .555, z + s * .062], [x + .083, .61, z]]);
  }
  bogen(b, b.eisen, .003, [[x - .08, .638, z], [x - .084, .73, z - .02], [x, .783, z - .03],
    [x + .084, .73, z - .02], [x + .08, .638, z]]);
  const emaille = new THREE.MeshStandardMaterial({ color: 0xd0c8b3, roughness: .34 });
  const becher = -.612;
  profil(emaille, [[.039, 0], [.043, .004], [.046, .093], [.043, .093], [.04, .006], [0, .006]], becher, z);
  b.teil(b.eisen, new THREE.TorusGeometry(.045, .0024, 6, 32), becher, .493, z).rotation.x = Math.PI / 2;
  bogen(b, emaille, .005, [[becher + .044, .478, z], [becher + .07, .474, z], [becher + .069, .447, z], [becher + .042, .422, z]]);
}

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
    { x: -1.53, z: -.08, breite: 2, tiefe: 2, lagen: 14 },
    { x: -1.53, z: -1.51, breite: 4, tiefe: 1, lagen: 10 },
    { x: -.31, z: -1.72, breite: 4, tiefe: 1, lagen: 7 },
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
}
