/** D1646–D1655 · Nachtlager. Maße in m, als Setzungen nach dem Rastbild.
 * Die Flamme bezeichnet die Lichtmitte, nicht den Fuß der Laterne. */
import * as THREE from 'three';
import { FELDBETT } from '../ui/oberflaeche.js';
import type { Stubenbau } from './stubenbau.js';

type Punkt = [number, number, number];
// Mitte des freien Brettfelds in der Rückwand (rohbau), m.
export const MONDSPALT = new THREE.Vector3(1.0525, 1.94, -2.5);
export const FLAMME: Punkt = [-.797, .585, .825];

export function bogen(b: Stubenbau, m: THREE.Material, r: number, punkte: Punkt[], geschlossen = false) {
  const kurve = new THREE.CatmullRomCurve3(punkte.map(p => new THREE.Vector3(...p)), geschlossen);
  return b.teil(m, new THREE.TubeGeometry(kurve, punkte.length * 3, r, 7, geschlossen), 0, 0, 0);
}

/** Gemeinsames Raster für Stoffbahnen und gefüllte Hüllen. */
export function bahn(nx: number, ny: number, punkt: (u: number, v: number) => Punkt) {
  const g = new THREE.PlaneGeometry(1, 1, nx, ny);
  for (let i = 0; i < g.attributes.position.count; i++) {
    g.attributes.position.setXYZ(i, ...punkt(g.attributes.uv.getX(i), g.attributes.uv.getY(i)));
  }
  g.computeVertexNormals();
  return g;
}

/** Kissen und Sack mit abgeflachter Auflage, an der Naht eingezogen. `raster` für Räume mit vielen Kissen gröber und ohne Nahtschnur (D1762). */
export function huelle(b: Stubenbau, m: THREE.Material, [x, y, z]: Punkt, [rx, ry, rz]: Punkt, naht = false, raster?: [number, number]) {
  const potenz = (a: number) => Math.sign(a) * Math.pow(Math.abs(a), .51);
  const punkt = (u: number, v: number): Punkt => {
    const winkel = u * Math.PI * 2, breite = (v - .5) * Math.PI;
    const h = naht ? potenz(Math.sin(breite)) : Math.sin(breite);
    const k = naht ? potenz(Math.cos(breite)) : Math.pow(Math.max(0, 1 - h ** 4), .25);
    const falten = .026 * Math.sin(17 * winkel + 6 * h) + .019 * Math.sin(9 * winkel - 4 * h);
    const rand = k * (1 + falten + (naht ? .08 : -.02) * Math.exp(-9 * Math.abs(h)));
    // Boden breit gedrückt, oben unter dem Zugband gerafft. Schräg verlaufende
    // Knicke laufen von den Nähten zur Bauchmitte aus. Kein Versatz am Boden.
    const zug = naht ? 1 : 1 - .16 * h + .06 * Math.sin(7 * winkel + h * 5)
      - .14 * Math.exp(-((Math.sin(4 * winkel - h * 2)) ** 2) / .046) * (1 - h * h);
    const knick = naht ? 0 : .055 * Math.sin(14 * h + 4 * winkel) * (1 - h * h);
    return [x + rx * (rand * zug * potenz(Math.cos(winkel)) - (naht ? 0 : .11 * (1 + h))),
      y + ry * h, z - rz * rand * (zug + knick) * potenz(Math.sin(winkel))];
  };
  if (naht && !raster) bogen(b, m, .003, Array.from({ length: 60 }, (_, i) => punkt(i / 60, .5)), true);
  return b.teil(m, bahn(raster?.[0] ?? (naht ? 64 : 96), raster?.[1] ?? (naht ? 20 : 48), punkt), 0, 0, 0);
}

/** `tief` senkt die Unterlage um 22 mm (D1747): Sie ist oben eben, die Decke darüber hängt zur Mitte durch und wurde durchstoßen. */
export function feldbett(b: Stubenbau, tief = FELDBETT) {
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
  const polster = b.kasten(leinen, .11, tief ? .454 : .476, 0, 1.89, .055, .695, .024);
  const p = polster.geometry.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const rand = Math.abs(p.getZ(i)) / .348;
    const senke = .012 * Math.cos(p.getX(i) * Math.PI / 1.89) * (1 - rand);
    p.setY(i, p.getY(i) + .012 * rand - senke);
  }
  polster.geometry.computeVertexNormals();
  polster.name = 'Unterlage';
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
      // Oberkante der Unterlage samt Senke. Die Decke darf das Polster
      // berühren, aber selbst im Wellental nicht darunter verschwinden.
      const rand = Math.abs(2 * f - 1);
      const oben = .5035 + .012 * rand - .012 * Math.cos((x - .11) * Math.PI / 1.89) * (1 - rand);
      return [x, oben + .005 + rueckschlag + Math.max(0, falte + .012 * Math.cos(5 * f + 15 * u)),
        -.35 + .70 * f];
    }
    const winkel = Math.min(1, (v - .66) / .08) * Math.PI / 2;
    const fall = Math.max(0, (v - .74) / .26);
    return [x, .526 + rueckschlag + falte - .055 * (1 - Math.cos(winkel))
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
  b.teil(wolle, g, 0, 0, 0).name = 'Decke';
  const saum = b.stoff.clone();
  saum.color.set(0x675948);
  bogen(b, saum, .005, Array.from({ length: 90 }, (_, i) => decke(i / 89, 1)));
  // Gedrehte Wollbündel, 35–78 mm frei hängend. Die obere Stirn
  // sitzt im Saum, das verjüngte Ende folgt der Schwerkraft.
  const buendel = new THREE.CylinderGeometry(1, .53, 1, 6, 3).translate(0, -.5, 0);
  const fransen = new THREE.InstancedMesh(buendel, saum.clone(), 196);
  fransen.name = 'Fransen';
  fransen.castShadow = fransen.receiveShadow = true;
  const lage = new THREE.Object3D();
  for (let i = 0; i < fransen.count; i++) {
    lage.position.set(...decke((i + .2 + .6 * b.zufall()) / fransen.count, 1));
    lage.rotation.set((b.zufall() - .5) * .19, b.zufall(), (b.zufall() - .5) * .22);
    const r = .002 + b.zufall() * .002;
    lage.scale.set(r, .035 + b.zufall() * .043, r);
    lage.updateMatrix();
    fransen.setMatrixAt(i, lage.matrix);
    fransen.setColorAt(i, new THREE.Color().setScalar(.65 + .7 * b.zufall()));
  }
  b.gruppe.add(fransen);
}

export function rucksack(b: Stubenbau) {
  const segeltuch = b.stoff.clone();
  segeltuch.color.set(0x796445);
  segeltuch.roughness = .97;
  segeltuch.bumpMap = segeltuch.map;
  segeltuch.bumpScale = .002;
  const x = -.158;
  huelle(b, segeltuch, [x, .246, .687], [.19, .246, .128]).name = 'Rucksack';
  huelle(b, segeltuch, [x, .159, .824], [.13, .112, .042]);
  // Die Klappe läuft vom Rücken über die Füllung. Vorne ziehen
  // die beiden Riemen den Saum tiefer, zwischen ihnen staut sich das Tuch.
  const klappe = (u: number, v: number): Punkt => {
    const t = 2 * u - 1, knick = Math.sin(15 * t + 5 * v) + .4 * Math.cos(31 * t - 3 * v);
    const winkel = -.95 + v * 3;
    const zug = Math.exp(-((Math.abs(t) - .72) ** 2) / .017);
    return [x + .19 * t - .034 * (1 - v), .389 + .126 * Math.cos(winkel) - .036 * t * t
      - .019 * zug * v + .008 * knick, .698 + (.157 + .009 * knick) * Math.sin(winkel)];
  };
  segeltuch.side = THREE.DoubleSide;
  b.teil(segeltuch, bahn(64, 32, klappe), 0, 0, 0);
  bogen(b, b.leder, .004, Array.from({ length: 65 }, (_, i) => klappe(i / 64, 1)));
  bogen(b, b.leder, .011, [[x - .066, .49, .665], [x, .555, .665], [x + .066, .49, .665]]);
  for (const s of [-1, 1]) {
    const t = x + s * .134;
    bogen(b, b.leder, .018, [[t, .425, .61], [t + s * .064, .33, .515], [t + s * .07, .08, .55], [t, .07, .614]]);
    const riemen = (u: number, v: number): Punkt => {
      const [a, h, z] = klappe(.5 + s * .35 + (u - .5) * .079, .51 + .49 * v);
      return [a, h + .005 * (1 - v), z + .004];
    };
    b.teil(b.leder, bahn(4, 20, (u, v) => riemen(1 - u, v)), 0, 0, 0);
    // Unter der Schnalle ist das Band wieder am Sack vernäht.
    bogen(b, b.leder, .01, [[t, .345, .848], [t, .30, .845], [t, .252, .781]]);
    b.kasten(b.messing, t, .332, .854, .044, .037, .008, .004);
    b.kasten(b.leder, t, .332, .859, .032, .024, .004);
    b.walze(b.messing, t, .30, .849, .004, .004, .006, 8).rotation.x = Math.PI / 2;
  }
  b.kasten(b.leder, x, .17, .866, .111, .078, .007, .003).rotation.z = .08;
  for (let i = -4; i <= 4; i++) for (const s of [-1, 1]) {
    b.kasten(b.stoff, x + .012 * i, .17 + s * .034 + i * .001, .87, .003, .012, .002);
  }
}

export function laterneUndBecher(b: Stubenbau, mitBecher = true) {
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
  // Verrauchter Zylinder. Die durchscheinende Glaswand streut das
  // Flammenlicht schwach. Kein punktförmiger Glanz auf der dünnen Wand.
  const glas = new THREE.MeshBasicMaterial({
    color: 0xe9aa64, transparent: true, opacity: .16, depthWrite: false, toneMapped: false,
  });
  profil(glas, [[.037, .117], [.055, .134], [.059, .156], [.056, .182], [.043, .234], [.044, .249]]).castShadow = false;
  const feuer = new THREE.MeshBasicMaterial({ color: 0xffe6a8, toneMapped: false });
  b.teil(feuer, new THREE.LatheGeometry([new THREE.Vector2(0, -.036), new THREE.Vector2(.012, -.022),
    new THREE.Vector2(.011, -.009), new THREE.Vector2(0, .036)], 12), x, y, z).castShadow = false;
  profil(b.eisen, [[.043, .245], [.07, .25], [.07, .255], [.048, .262], [.038, .284], [.038, .304],
    [.057, .309], [.057, .314], [.021, .326], [0, .327]]);
  const russ = new THREE.MeshStandardMaterial({ color: 0x232621, roughness: .91, metalness: .83 });
  for (const s of [-1, 1]) {
    bogen(b, russ, .009, [[x + s * .055, .467, z], [x + s * .087, .51, z], [x + s * .08, .63, z], [x + s * .036, .68, z]]).userData.draht = true;
    bogen(b, russ, .0018, [[x - .083, .61, z], [x, .555, z + s * .062], [x + .083, .61, z]]).userData.draht = true;
  }
  bogen(b, b.eisen, .003, [[x - .08, .638, z], [x - .084, .73, z - .02], [x, .783, z - .03],
    [x + .084, .73, z - .02], [x + .08, .638, z]]).userData.draht = true;
  if (!mitBecher) return;
  const emaille = new THREE.MeshStandardMaterial({ color: 0xd0c8b3, roughness: .34 });
  const becher = -.612;
  profil(emaille, [[.039, 0], [.043, .004], [.046, .093], [.043, .093], [.04, .006], [0, .006]], becher, z).name = 'Becher';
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

/** Vernagelte Kiste 78 × 48 × 40 cm. Vier Eckleisten tragen den
 * Bretterdeckel. Die beiden Standringe liegen vollständig auf dem Mittelbrett. */
export function brettkiste(b: Stubenbau) {
  const x = -.84, z = FLAMME[2];
  const ton = () => new THREE.Color(0xe9c9a6).multiplyScalar(.68 + .32 * b.zufall()).getHex();
  for (const i of [-1, 0, 1]) {
    b.kasten(b.holz, x, .012, z + i * .16, .78, .024, .158, .002, ton());
    b.kasten(b.holz, x, .386, z + i * .16, .78, .028, .16, .002, ton()).name = 'Deckel';
    for (const s of [-1, 1]) {
      const y = .198 + i * .116;
      b.kasten(b.holz, x, y, z + s * .228, .78, .116, .024, .003, ton());
      b.kasten(b.holz, x + s * .378, y, z, .024, .116, .432, .003, ton());
      for (const t of [-1, 1]) {
        const ort = x + t * .34;
        if (!i) b.kasten(b.holz, ort, .198, z + s * .19, .052, .348, .052, .002, ton());
        b.walze(b.eisen, ort, y, z + s * .24, .005, .005, .003, 8).rotation.x = Math.PI / 2;
      }
    }
  }
}

/** Trockene Halme in drei Streifen neben Kiste, Rucksack und Bettfüßen.
 * Setzungen: Länge 4–18 cm, Durchmesser 2–5 mm, untere Facette auf y = 0. */
export function stroh(b: Stubenbau) {
  const halm = new THREE.CylinderGeometry(1, 1, 1, 6, 1, true, Math.PI / 6).rotateX(Math.PI / 2);
  const streu = new THREE.InstancedMesh(halm, new THREE.MeshStandardMaterial({ roughness: .97 }), 760);
  streu.name = 'Stroh';
  streu.receiveShadow = true;
  const lage = new THREE.Object3D();
  const hell = new THREE.Color(0xd7b776), dunkel = new THREE.Color(0x89633e);
  for (let i = 0; i < streu.count; i++) {
    const radius = .001 + .0015 * b.zufall();
    const x = -.98 + 2.45 * b.zufall();
    const von = x < -.35 ? 1.16 : x < .18 ? .98 : .42;
    const z = von + (1.55 - von) * b.zufall() ** 2;
    lage.position.set(x, radius * Math.cos(Math.PI / 6), z);
    lage.rotation.y = Math.sin(8 * x + 5 * z) * 2 + 2 * b.zufall();
    lage.scale.set(radius, radius, .04 + .14 * b.zufall());
    lage.updateMatrix();
    streu.setMatrixAt(i, lage.matrix);
    streu.setColorAt(i, dunkel.clone().lerp(hell, b.zufall()));
  }
  b.gruppe.add(streu);
}

export function baueLager(b: Stubenbau) {
  feldbett(b);
  rucksack(b);
  laterneUndBecher(b);
  torflager(b);
  brettkiste(b);
  stroh(b);
}
