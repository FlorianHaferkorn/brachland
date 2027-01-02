/**
 * BRACHLAND: Hausrat. Je Gegenstandsart genau eine Funktion; Räume rufen sie auf und geben Ort, Drehung und Merkmale an.
 *
 * Regel von Flo (31.12.2026): Was es schon gibt, wird wiederverwendet und nur abgewandelt. Wird ein Stück besser, ändert sich das Stammstück
 * hier, nicht der eine Raum. Benutzt vom Torfstadel (`stadellager.ts`, D1646 bis D1655) und von den eingerichteten Räumen
 * (`stubeneinrichtung.ts`, D1745, D1762). Alle Maße in m als Setzung; `y` ist die Auflage, wo nichts anderes steht.
 *
 * Merkmale sind reine Daten (Zahlen, Texte, Listen). Ohne Angabe entsteht das Stammstück unverändert. `saat` macht ein Stück eigen, ohne
 * den Zufall der übrigen Stücke im Raum zu verschieben.
 */
import * as THREE from 'three';
import { BALLEN, heuhalm, heustapel, milchkanne } from '../ui/buehnengeraet.js';
import { LATERNE } from './torfstadel.js';
import { amStueck, stoff, Stubenbau } from './stubenbau.js';
import { papierbild, type Alterart, type Papierart } from './gebrauch.js';
import { mulberry, wertrauschen } from './wandschaden.js';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { FELDBETT } from '../ui/oberflaeche.js';

export type Punkt = [number, number, number];
/** Baut mit eigenem Startwert; danach läuft der Zufall des Raums weiter, als wäre nichts gewesen. Ohne `saat` zieht das Stück aus dem Raum. */
export function mitSaat(b: Stubenbau, saat: number | undefined, tu: () => void) {
  if (saat === undefined) { tu(); return; }
  const raum = b as { zufall: () => number }, zuvor = raum.zufall; raum.zufall = mulberry(0x51ab ^ saat * 7919);
  try { tu(); } finally { raum.zufall = zuvor; }
}
/** Merkmale einer Wolldecke. `muster`: 0 einfarbig, 1 gestreift, 2 kariert; `quer`: Streifen quer zur Länge. `abnutzung` 0 bis 1 bleicht aus. `flicken`: Mitte längs und quer (0 bis 1, auf der Liegefläche), Kante in m, Farbe. */
export interface Decke { farbe: number; saat?: number; gewebe?: Gewebe; muster?: 0 | 1 | 2 | 3; quer?: boolean; abnutzung?: number; flicken?: readonly (readonly [number, number, number, number])[] }
const verschossen = (farbe: number, wie = 0) => new THREE.Color(farbe).lerp(new THREE.Color(0x8d8474), .6 * wie).getHex();
/** Zwei feste Phasen für den Faltenwurf; ohne Startwert der Wurf des Stammstücks. */
const wurfphasen = (saat?: number): [number, number] => { if (saat === undefined) return [0, 0]; const w = mulberry(0x3a7 ^ saat * 7919); return [w() * 6.28, w() * 6.28]; };
/** Lichtmitte der Laterne im Torfstadel, nicht ihr Fuß. */
export const FLAMME: Punkt = [-.797, .585, .825];
export function bogen(b: Stubenbau, m: THREE.Material, r: number, punkte: Punkt[], geschlossen = false, seiten = 7) {
  const kurve = new THREE.CatmullRomCurve3(punkte.map(p => new THREE.Vector3(...p)), geschlossen);
  return b.teil(m, new THREE.TubeGeometry(kurve, punkte.length * 3, r, seiten, geschlossen), 0, 0, 0);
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
export function feldbett(...a: Parameters<typeof feldbettschritte>) { amStueck(feldbettschritte(...a)); }
export function* feldbettschritte(b: Stubenbau, tief = FELDBETT, saat?: number): Generator<void, void> {
  const [p1, p2] = wurfphasen(saat);
  const leinen = b.stoff.clone();
  leinen.color.set(0xb7a58d);
  // Drei Scheren unter den Holmen. Füße liegen auf y = 0, Gelenke verbinden
  // die seitlich versetzten Streben. Die Leinwand hängt zur Mitte 25 mm durch.
  for (const x of [-.70, .11, .92]) {
    yield;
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
  yield;
  b.teil(leinen, bahn(12, 24, (u, v) =>
    [1.06 - 1.90 * u, .468 - .025 * Math.sin(v * Math.PI) * Math.sin(u * Math.PI), (v - .5) * .70]), 0, 0, 0).name = 'Bett';
  // Gesteppte Unterlage auf dem Tuch. Die Oberseite greift um wenige mm
  // in die tiefen Falten, damit an den Rändern kein Lichtspalt bleibt.
  yield;
  const polster = b.kasten(leinen, .11, tief ? .454 : .476, 0, 1.89, .055, .695, .024);
  const p = polster.geometry.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const rand = Math.abs(p.getZ(i)) / .348;
    const senke = .012 * Math.cos(p.getX(i) * Math.PI / 1.89) * (1 - rand);
    p.setY(i, p.getY(i) + .012 * rand - senke);
  }
  polster.geometry.computeVertexNormals();
  polster.name = 'Unterlage';
  yield;
  huelle(b, leinen, [-.62, .592, .008], [.207, .093, .296], true);
  yield;

  const wolle = b.stoff.clone();
  wolle.side = THREE.DoubleSide;
  wolle.color.set(0xffffff);
  wolle.vertexColors = true;
  // Der vordere Saum fällt ab der Rundung des Holms unter seinem Gewicht.
  const decke = (u: number, v: number): Punkt => {
    const x = 1.04 - 1.5 * u + .009 * Math.sin(v * 12 + u);
    const falte = Math.sin(x * 29 + v * 3 + p1) * .008 + Math.cos(x * 58 - v * 5 + p2) * .004;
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
  // Ohne obere Stirn, weil sie im Saum verschwindet.
  const buendel = new THREE.CylinderGeometry(1, .53, 1, 6, 1).translate(0, -.5, 0), flaechen = [...buendel.index!.array], stirn = buendel.groups[1]!;
  flaechen.splice(stirn.start, stirn.count); buendel.setIndex(flaechen).clearGroups();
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
/** Segeltuchrucksack. Steht ohne `ort` dort, wo er im Torfstadel steht; mit `ort` Bodenmitte und Drehung. `mass` 1 ist 38 × 56 cm. `ohne`: Vortasche oder Lederflicken weglassen. */
export interface Rucksack { ort?: Punkt; dreh?: number; mass?: number; farbe?: number; abnutzung?: number; ohne?: readonly ('vortasche' | 'lederflicken')[] }
export function rucksack(b: Stubenbau, { ort, dreh = 0, mass = 1, farbe = 0x796445, abnutzung = 0, ohne = [] }: Rucksack = {}) {
  const ab = b.gruppe.children.length;
  const segeltuch = b.stoff.clone();
  segeltuch.color.set(verschossen(farbe, abnutzung));
  segeltuch.roughness = .97;
  segeltuch.bumpMap = segeltuch.map;
  segeltuch.bumpScale = .002;
  const x = -.158;
  huelle(b, segeltuch, [x, .246, .687], [.19, .246, .128]).name = 'Rucksack';
  if (!ohne.includes('vortasche')) huelle(b, segeltuch, [x, .159, .824], [.13, .112, .042]);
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
  if (!ohne.includes('lederflicken') && !ohne.includes('vortasche')) {
    b.kasten(b.leder, x, .17, .866, .111, .078, .007, .003).rotation.z = .08;
    for (let i = -4; i <= 4; i++) for (const s of [-1, 1]) {
      b.kasten(b.stoff, x + .012 * i, .17 + s * .034 + i * .001, .87, .003, .012, .002);
    }
  }
  if (!ort) return;
  const lage = new THREE.Matrix4().makeTranslation(...ort).multiply(new THREE.Matrix4().makeRotationY(dreh)).multiply(new THREE.Matrix4().makeScale(mass, mass, mass)).multiply(new THREE.Matrix4().makeTranslation(-x, 0, -.687));
  for (const o of b.gruppe.children.slice(ab)) o.applyMatrix4(lage);
}

export function laterneUndBecher(b: Stubenbau, mitBecher = true, farbe = 0x35534b, seg = 32) {
  const fuss = .40, draht = seg < 20 ? 3 : 7;
  const [x, y, z] = FLAMME;
  function profil(m: THREE.Material, radien: number[][], ort = x, tiefe = z) {
    return b.teil(m, new THREE.LatheGeometry(radien.map(([r, h]) => new THREE.Vector2(r, h)), seg), ort, fuss, tiefe);
  }
  const lack = new THREE.MeshStandardMaterial({ color: farbe, roughness: .47, metalness: .42 });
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
    bogen(b, russ, .009, [[x + s * .055, .467, z], [x + s * .087, .51, z], [x + s * .08, .63, z], [x + s * .036, .68, z]], false, draht).userData.draht = true;
    bogen(b, russ, .0018, [[x - .083, .61, z], [x, .555, z + s * .062], [x + .083, .61, z]], false, draht).userData.draht = true;
  }
  bogen(b, b.eisen, .003, [[x - .08, .638, z], [x - .084, .73, z - .02], [x, .783, z - .03],
    [x + .084, .73, z - .02], [x + .08, .638, z]], false, draht).userData.draht = true;
  if (!mitBecher) return;
  const emaille = new THREE.MeshStandardMaterial({ color: 0xd0c8b3, roughness: .34 });
  const becher = -.612;
  profil(emaille, [[.039, 0], [.043, .004], [.046, .093], [.043, .093], [.04, .006], [0, .006]], becher, z).name = 'Becher';
  b.teil(b.eisen, new THREE.TorusGeometry(.045, .0024, 6, 32), becher, .493, z).rotation.x = Math.PI / 2;
  bogen(b, emaille, .005, [[becher + .044, .478, z], [becher + .07, .474, z], [becher + .069, .447, z], [becher + .042, .422, z]]);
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
/** Oberkanten der Bretter von `regal.glb`, gemessen an den waagerechten Flächen. */
export const REGAL = [.14, .38, .66, .94, 1.224, 1.505, 1.787];
/** Deckelhöhe der gepackten Kiste laut `tests/stubenbild.test.ts`. */
export const KISTE = .33694;
/** Baut mit `tu` um den Ursprung und stellt das Ergebnis an seinen Platz. */
export function stelle(b: Stubenbau, [x, y, z]: [number, number, number], dreh: number, tu: () => void) {
  const ab = b.gruppe.children.length;
  tu();
  const lage = new THREE.Matrix4().makeRotationY(dreh).setPosition(x, y, z);
  for (const teil of b.gruppe.children.slice(ab)) teil.applyMatrix4(lage);
}
/** Wie `stelle`, für Teile, die in Schritten entstehen. */
export function* stellschritte(b: Stubenbau, wohin: [number, number, number], dreh: number, tu: () => Generator<void, void>) {
  const ab = b.gruppe.children.length; yield* tu();
  const neu = b.gruppe.children.slice(ab), lage = new THREE.Matrix4().makeRotationY(dreh).setPosition(...wohin); for (const teil of neu) teil.applyMatrix4(lage);
}
const lacke = new WeakMap<Stubenbau, Map<string, THREE.MeshStandardMaterial>>();
/** Ein Werkstoff je Farbe und Raum, damit `buendeln` gleiche Teile in einem Zug zeichnet. */
/** Rost bekommt nur, was Metall ist; Glasur, Kunststoff, Leder und Holzfarbe werden bloß matt und fleckig. Email hat `metall` .1: Unter dem Abplatzer sitzt Eisen. */
export function lack(b: Stubenbau, farbe: number, rau = .8, metall = 0) {
  if (!lacke.has(b)) lacke.set(b, new Map());
  const vorrat = lacke.get(b)!, name = `${farbe}/${rau}/${metall}`;
  if (!vorrat.has(name)) { const m = stoff(farbe, rau, metall); m.userData.art = (metall >= .4 ? 'metall' : metall > 0 && rau < .85 ? 'lack' : 'matt') satisfies Alterart; vorrat.set(name, m); }
  return vorrat.get(name)!;
}
export type Gewebe = 'leinen' | 'loden' | 'wollkoeper';
/** Stoff aus den Gewebeproben der Försterkleidung (D1690, CC0). `grob`: Faden so viel dicker als am Rock, für Sackleinen. */
export function tuch(b: Stubenbau, farbe: number, gewebe: Gewebe = 'loden', grob = 1, muster = 0) {
  const m = b.stoff.clone(); m.color.set(farbe); m.side = THREE.DoubleSide; m.userData.gewebe = gewebe; m.userData.grob = grob; m.userData.muster = muster; return m;
}
/** Weiche Lage: Decke im Stapel, Strohsack. Kanten rund, Fläche eingesunken, Umriss ungleich. Mitte auf x/y/z. */
export function weichlage(b: Stubenbau, m: THREE.Material, x: number, y: number, z: number, breit: number, hoch: number, tief: number, wulst = .004, raster = .035) {
  const roh = new THREE.BoxGeometry(breit, hoch, tief, Math.ceil(breit / raster), 2, Math.ceil(tief / raster)); roh.deleteAttribute('normal'); roh.deleteAttribute('uv');
  const g = mergeVertices(roh), p = g.attributes.position!, ph = b.zufall() * 60; roh.dispose();
  for (let i = 0; i < p.count; i++) {
    const a = p.getX(i) / breit * 2, c = p.getZ(i) / tief * 2, h = p.getY(i) / hoch * 2, r = Math.max(Math.abs(a), Math.abs(c)) ** 7, welle = Math.sin(11 * a + ph + 2 * c) * Math.sin(7 * c - ph) + .6 * Math.sin(23 * c + 5 * a + ph);
    p.setXYZ(i, p.getX(i) * (1 - .035 * h * h) + .5 * wulst * Math.sin(9 * c + ph) * r, p.getY(i) * (1 - .3 * r) - (h > .5 ? wulst * (1 - r) * (.7 + .5 * welle) : 0), p.getZ(i) * (1 - .035 * h * h) + .5 * wulst * Math.sin(8 * a - ph) * r);
  }
  g.setAttribute('uv', new THREE.BufferAttribute(Float32Array.from({ length: 2 * p.count }, (_, i) => i % 2 ? p.getZ(i >> 1) + p.getY(i >> 1) : p.getX(i >> 1) + p.getY(i >> 1)), 2)); g.userData.faden = true; g.computeVertexNormals();
  return b.teil(m, g, x, y, z);
}
/** Gefaltete Decke aus Lagen, Unterkante auf `y`. Jede Lage liegt etwas anders. */
export function faltdecke(b: Stubenbau, m: THREE.Material, x: number, y: number, z: number, breit: number, tief: number, lagen = 5) {
  for (let i = 0; i < lagen; i++) weichlage(b, m, x + (b.zufall() - .5) * .022, y + .0115 + i * .019, z + (b.zufall() - .5) * .022, breit - .02 * b.zufall(), .023, tief - .02 * b.zufall(), .003, .06).rotation.y = (b.zufall() - .5) * .07;
}
/** Altes Vollholz mit ausgebrochenen, rund gelaufenen Kanten. Länge entlang x (`steht` = entlang y), Maserung in Laufrichtung. */
export function altholz(b: Stubenbau, x: number, y: number, z: number, lang: number, breit: number, dick: number, farbe: number, steht = false) {
  const n = Math.max(6, Math.round(lang / .022)), ring = 28, pos: number[] = [], uv: number[] = [], ix: number[] = [], ph = b.zufall() * 90, s0 = Math.min(breit, dick) * .5, hb = breit / 2, hd = dick / 2;
  for (let i = 0; i <= n; i++) {
    let um = 0, va = 0, vc = 0;
    const l = (i / n - .5) * lang, ende = Math.min(1, (lang / 2 - Math.abs(l)) / .012), bogen = .004 * Math.sin(l * 2.1 + ph);
    for (let k = 0; k <= ring; k++) {
      // Je Ecke fünf Punkte auf einem Bogen, dessen Halbmesser entlang der Kante schwankt: abgegriffen, mit Scharten. Davor und danach je einer mit festem Abstand, damit die Flächen ruhig bleiben.
      const q = k % ring, e = Math.floor(q / 7), j = q % 7, w = (e + Math.min(1, Math.max(0, (j - 1) / 4))) * Math.PI / 2, sx = e === 0 || e === 3 ? 1 : -1, sy = e < 2 ? 1 : -1;
      const rau = wertrauschen(l * 9 + ph + e * 7, e * 3, 3), scharte = Math.max(0, wertrauschen(l * 31 + ph, e * 5 + 2, 4) - .62) * .075, r = Math.min(s0 * .95, .003 + .009 * rau + scharte) + (1 - ende) * .004;
      const fest = Math.min(s0 * .97, .021), halt = j === 0 || j === 6, a = halt ? (Math.abs(Math.cos(w)) > .5 ? sx * hb : sx * (hb - fest)) : sx * (hb - r) + r * Math.cos(w), c = halt ? (Math.abs(Math.sin(w)) > .5 ? sy * hd : sy * (hd - fest)) : sy * (hd - r) + r * Math.sin(w), welle = .003 * (wertrauschen(l * 3 + ph, w * .8, 5) - .5);
      const u = a * (1 - (1 - ende) * .02) + bogen + welle, v = c + welle;
      if (steht) pos.push(u, l, v); else pos.push(l, u, v);
      // Quer zur Faser zählt der wahre Weg um das Holz, sonst zieht sich die Maserung über die Breitseite.
      if (k) um += Math.hypot(a - va, c - vc); va = a; vc = c; uv.push(um, l);
    }
  }
  const m = ring + 1; for (let i = 0; i < n; i++) for (let k = 0; k < ring; k++) { const p = i * m + k, q = p + m; ix.push(...(steht ? [p, q, p + 1, q, q + 1, p + 1] : [p, p + 1, q, q, p + 1, q + 1])); }
  for (const [i, um] of [[0, !steht], [n, steht]] as const) for (let k = 1; k < ring - 1; k++) { const p = i * m; ix.push(...(um ? [p, p + k + 1, p + k] : [p, p + k, p + k + 1])); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals();
  const o = b.teil(b.holz, g, x, y, z); o.userData.ton = farbe; return o;
}
export const ton = (b: Stubenbau, hex: number, von = .7) => new THREE.Color(hex).multiplyScalar(von + (1 - von) * b.zufall()).getHex();
/** Rahmen, Kreuz und Fensterbrett in der Rückwand. */
/** `bekleidung` setzt breite, alte Bretter um die Öffnung und einen eigenen Flügel mit Kreuz hinein (Zielbild der Remise). */
export const fensterrahmen = (...a: Parameters<typeof rahmenschritte>) => amStueck(rahmenschritte(...a));
export function* rahmenschritte(b: Stubenbau, tief: number, fenster: { mitte: [number, number, number]; breite: number; hoehe: number }, bekleidung = false, { farbe = 0xc0a888, brett = 0xa8967d, vor = .05 }: { /** Rahmen und Kreuz. */ farbe?: number; /** Fensterbrett. */ brett?: number; /** So weit sitzt das Brett vor der Flucht. */ vor?: number } = {}) {
  if (bekleidung) { yield* bekleidet(b, tief, fenster); return; }
  const [fx, fy] = fenster.mitte, D = .12, oben = fy + fenster.hoehe / 2, unten = fy - fenster.hoehe / 2;
  const z = -tief / 2 + .01;
  for (const s of [-1, 1]) b.kasten(b.holz, fx + s * (fenster.breite / 2 + .02), fy, z, .06, fenster.hoehe + .1, D + .04, .004, farbe);
  b.kasten(b.holz, fx, oben + .03, z, fenster.breite + .1, .07, D + .04, .004, farbe);
  b.kasten(b.holz, fx, unten - .02, z + vor, fenster.breite + .16, .04, D + .14, .006, brett);
  b.kasten(b.holz, fx + .004, fy, z - .02, .04, fenster.hoehe + .02, .05, .003, farbe).rotation.z = .012;
  b.kasten(b.holz, fx, fy + .06, z - .02, fenster.breite + .02, .035, .05, .003, farbe).rotation.z = -.014;
}
function* bekleidet(b: Stubenbau, tief: number, { mitte: [fx, fy], breite: w, hoehe: h }: { mitte: [number, number, number]; breite: number; hoehe: number }) {
  const z = -tief / 2, wand = z + .06, hell = 0xe0cba6, dunkel = 0xa38c6c;
  // Leibung, 12 cm tief.
  for (const s of [-1, 1]) b.kasten(b.holz, fx + s * (w / 2 + .004), fy, z + .004, .022, h, .13, .003, 0x6f5a45);
  for (const s of [-1, 1]) b.kasten(b.holz, fx, fy + s * (h / 2 + .004), z + .004, w + .03, .022, .13, .003, 0x6f5a45);
  // Flügel: vier Hölzer und ein schmales Kreuz, etwas aus dem Winkel.
  const f = .05, zf = z + .012;
  for (const s of [-1, 1]) { yield; altholz(b, fx + s * (w / 2 - .007 - f / 2), fy, zf, h - .014, f, .042, dunkel, true); }
  for (const s of [-1, 1]) { yield; altholz(b, fx, fy + s * (h / 2 - .007 - f / 2), zf + .002, w - .014, f, .042, dunkel); }
  yield; altholz(b, fx + .003, fy, zf - .004, h - .1, .028, .03, dunkel, true).rotation.z = .006;
  yield; altholz(b, fx, fy + .012, zf - .002, w - .1, .028, .03, dunkel).rotation.z = -.008;
  // Bekleidung: Seiten stehen auf dem unteren Brett, der Sturz liegt darüber und ragt über.
  const br = .118, vor = wand + .012, unten = fy - h / 2, oben = fy + h / 2;
  for (const s of [-1, 1]) { yield; altholz(b, fx + s * (w / 2 + br / 2 - .004), fy + .004, vor, h + .03, br, .034, hell, true).rotation.z = s * .004; }
  yield; altholz(b, fx - .004, oben + .062, vor + .007, w + 2 * br + .05, .1, .046, hell).rotation.z = .009;
  yield; altholz(b, fx + .003, unten - .052, vor + .009, w + 2 * br + .035, .098, .05, hell).rotation.z = -.004;
}
/** Ungleich breite Bretter: Grenzen von 0 bis `lang`, im Mittel `mitte` breit. */
export function lagen(w: () => number, lang: number, mitte: number): number[] {
  const g = [0]; while (g[g.length - 1]! < lang - mitte * .7) g.push(g[g.length - 1]! + mitte * (.62 + .76 * w()));
  const f = lang / g[g.length - 1]!; return g.map(x => x * f);
}
/** Ein Brett der Wand `seite` (hinten: Raum bei +z; −1/1: linke/rechte Wand). Es sitzt bis 9 mm hinter der Flucht, leicht verdreht und gekippt; vor ihr nie. */
export function wandbohle(b: Stubenbau, w: () => number, seite: 0 | -1 | 1, lage: number, m: number, y: number, breit: number, hoch: number, farbe: number) {
  const ruhig: number = b.gruppe.userData.ruhig ?? 1, D = .12, kipp = (w() - .5) * .06 * ruhig, zurueck = .001 + Math.abs(kipp) * Math.min(breit, hoch) / 2 + .005 * ruhig * w() ** 1.6, dreh = (w() - .5) * .007 * ruhig, stehend = hoch > breit;
  const n = seite ? b.kasten(b.holz, lage + seite * zurueck, y, m, D, hoch, breit, 0, farbe) : b.kasten(b.holz, m, y, lage - zurueck, breit, hoch, D, 0, farbe);
  // An beiden Enden genagelt, breite Bretter doppelt.
  const orte = (b.gruppe.userData.naegel ??= []) as [number, number, number, number, number][], lang = Math.max(breit, hoch), quer = Math.min(breit, hoch), vor = D / 2 - zurueck + .0015;
  if (lang > .3) for (const e of [-1, 1]) for (const q of quer > .16 ? [-.28, .28] : [0]) { const l = e * (lang / 2 - .045), frei = stehend ? (e < 0 ? .045 : 9) : 9, a = m + (stehend ? q * quer : l), c = y + (stehend ? l : q * quer); orte.push(seite ? [lage - seite * vor, c, a, -seite * Math.PI / 2, frei] : [a, c, lage + vor, 0, frei]); }
  if (seite) { n.rotation.x = dreh; if (stehend) n.rotation.y = kipp; else n.rotation.z = kipp; } else { n.rotation.z = dreh; if (stehend) n.rotation.y = kipp; else n.rotation.x = kipp; }
}
/** Dielen, ungleich breit, gestoßen, einzeln abgesenkt; nirgends über y = 0. */
export function dielen(b: Stubenbau, w: () => number, breit: number, tief: number, farbe: number, mitte = .19) {
  const g = lagen(w, breit + .1, mitte);
  for (let i = 1; i < g.length; i++) { const x = (g[i - 1]! + g[i]!) / 2 - breit / 2 - .05, d = g[i]! - g[i - 1]! - .003 - .005 * w(), stoss = -tief / 2 + tief * (.25 + .5 * w()); for (const [von, bis] of [[-tief / 2, stoss - .002], [stoss + .002, tief / 2]] as const) { const kipp = (w() - .5) * .02; b.kasten(b.holz, x, -.0135 - Math.abs(kipp) * d / 2 - .003 * w(), (von + bis) / 2, d, .026, bis - von, 0, ton(b, farbe, .55)).rotation.z = kipp; } }
}
/** Balken der Zeichen im Raster 1 × 2: [x, y, liegend]. Je Buchstabe die gezeichneten Balken. */
const BALKEN: readonly (readonly [number, number, boolean])[] = [[0, 1, true], [.5, .5, false], [.5, -.5, false], [0, -1, true], [-.5, -.5, false], [-.5, .5, false], [0, 0, true]];
const ZEICHEN: Record<string, string> = { A: '012456', E: '03456', H: '12456', L: '345', P: '01456', U: '12345', 0: '012345', 1: '12', 2: '01346', 3: '01236', 4: '1256', 5: '02356', 7: '012', 8: '0123456', 9: '012356' };
/** Kennzeichen 52 × 11 cm, Vorderseite nach +z. */
export function kennzeichen(b: Stubenbau, x: number, y: number, z: number, text: string, dreh = 0) {
  const blech = lack(b, 0xb9b8b0, .5, .3), blau = lack(b, 0x2b3f63, .55, .2), schwarz = lack(b, 0x25262a, .7), ab = b.gruppe.children.length;
  b.kasten(blech, 0, 0, 0, .52, .11, .004, .001); b.kasten(blau, -.237, 0, .0025, .042, .1, .001);
  [...text].forEach((c, i) => { for (const k of ZEICHEN[c] ?? '') { const [u, v, quer] = BALKEN[Number(k)]!; b.kasten(schwarz, -.185 + i * .058 + u * .034, v * .034, .0026, quer ? .038 : .009, quer ? .009 : .036, .0012); } });
  const lage = new THREE.Matrix4().makeRotationZ(dreh).setPosition(x, y, z);
  for (const o of b.gruppe.children.slice(ab)) o.applyMatrix4(lage);
}
/** Eine Scheibe fehlt: vier Kennzeichen überlappend von innen auf den Rahmen genagelt. `s`/`o`: Feld links/rechts, unten/oben. */
export function scheibenflicken(b: Stubenbau, s: -1 | 1, o: -1 | 1, texte: string[]) {
  for (const [i, text] of texte.entries()) kennzeichen(b, .936 + s * .237, 1.475 + o * .215 - .165 + i * .102, -2.115 - i * .003, text, (b.zufall() - .5) * .03);
}
/** Zimmertür mit Füllungen, liegend. Oberkante auf `y`. */
export function tuerblatt(b: Stubenbau, y: number, lang: number, tief: number) {
  const lack = 0xc9c3b2;
  b.kasten(b.holz, 0, y - .02, 0, lang, .04, tief, .004, lack).name = 'Tischplatte';
  for (const x of [-.27, .23]) for (const s of [-1, 1]) {
    b.kasten(b.holz, x * lang, y + .002, s * tief * .21, lang * .4, .004, .012, 0, 0x776a58);
    b.kasten(b.holz, x * lang, y + .002, s * tief * .42, lang * .4, .004, .012, 0, 0x776a58);
  }
  b.kasten(b.eisen, lang * .47, y + .002, -tief * .02, .035, .004, .16, .001);
  b.walze(b.messing, lang * .47, y + .03, .03, .011, .011, .055);
  b.walze(b.messing, lang * .47 - .045, y + .055, .03, .009, .009, .11).rotation.z = Math.PI / 2;
}
/** Leere Kabeltrommel aus Sperrholz als Hocker, 44 cm hoch. */
export function kabeltrommel(b: Stubenbau) {
  for (const y of [.02, .42]) b.walze(b.holz, 0, y, 0, .27, .27, .04, 28).userData.ton = 0xb59a78;
  b.walze(b.holz, 0, .22, 0, .13, .13, .36, 20).userData.ton = 0x8f7758;
  for (let i = 0; i < 4; i++) b.walze(b.eisen, .19 * Math.cos(i * Math.PI / 2 + .4), .444, .19 * Math.sin(i * Math.PI / 2 + .4), .014, .014, .008, 6);
}
/** Mantel am Haken: Schultern oben schmal, unten weit, Falten nach unten tiefer. Rücken an der Wand bei z = 0. */
export function mantel(b: Stubenbau, x: number, y: number, lang: number, farbe: number, { gewebe = farbe % 2 ? 'wollkoeper' : 'loden', weite = 1, abnutzung = 0, saat }: { gewebe?: Gewebe; weite?: number; abnutzung?: number; saat?: number } = {}) {
  if (saat !== undefined) { mitSaat(b, saat, () => mantel(b, x, y, lang, farbe, { gewebe, weite, abnutzung })); return; }
  const loden = tuch(b, verschossen(farbe, abnutzung), gewebe), ph = b.zufall() * 6, neigt = (b.zufall() - .5) * .05;
  const punkt = (u: number, v: number): [number, number, number] => {
    const w = u * Math.PI * 2, weit = v < .2 ? .03 + .14 * Math.sin(v / .2 * Math.PI / 2) : .17 + .055 * (v - .2);
    const falte = .034 * v * Math.sin(5 * w + 2.4 * v + ph) + .017 * v * Math.sin(11 * w - 3 * v + ph) - .02 * Math.exp(-(((w - 1.5 - .12 * v) / .1) ** 2)) * v, dick = .03 + .04 * Math.min(1, v * 3);
    return [x + neigt * v + weite * (weit + falte) * Math.cos(w), y - v * lang - (.016 * Math.sin(2 * w + ph) + .008 * Math.sin(5 * w)) * v - .02 * Math.abs(Math.cos(w)) * Math.min(1, v * 6), Math.max(.032, .055 + (dick + 1.3 * falte) * Math.sin(w))];
  };
  b.teil(loden, bahn(72, 24, punkt), 0, 0, 0).name = 'Mantel';
  for (const s of [-1, 1]) b.teil(loden, bahn(24, 18, (u, v) => {
    const w = u * Math.PI * 2, r = (.058 - .014 * v) * Math.min(1, .25 + v * 5) + .007 * Math.sin(3 * w + 14 * v + ph) + .005 * Math.sin(26 * v + s) * Math.exp(-(((v - .5) / .2) ** 2)), fall = v * lang * (.6 + .02 * s);
    return [x + neigt * v + s * weite * (.135 + .06 * Math.min(1, v * 4) + .02 * v) + r * Math.cos(w), y - .06 - fall, .075 + .045 * v * v + r * .9 * Math.sin(w)];
  }), 0, 0, 0);
}
/** Nagel in der Wand bei z = 0. */
export const nagel = (b: Stubenbau, x: number, y: number, lang = .04) => { b.walze(b.eisen, x, y, lang / 2 + .002, .004, .004, lang, 8).rotation.x = Math.PI / 2; };
/** Hakenleiste, Rückseite an der Wand bei z = 0. `gross`: geschmiedete Kleiderhaken in S-Form, 9 cm vor der Leiste, 14 cm hoch, von Hand gebogen und etwas zur Seite gedreht, damit das S auch von vorn zu sehen ist. */
export function haken(b: Stubenbau, von: number, bis: number, y: number, n: number, { gross = false, farbe = 0x8f7b63 }: { gross?: boolean; farbe?: number } = {}) {
  b.kasten(b.holz, (von + bis) / 2, y, .012, bis - von, gross ? .15 : .09, .024, .004, farbe);
  for (let i = 0; i < n; i++) { const x = von + (i + .5) * (bis - von) / n; if (gross) { const s = [-.34, .22, -.26, .3][i % 4]!, schwarz = lack(b, 0x1c1714, .55, .5); bogen(b, schwarz, .0065, ([[.02, .028], [-.028, .034], [-.034, .060], [-.004, .080], [.036, .054], [.064, .058], [.084, .094], [.110, .107]] as const).map(([h, t]): [number, number, number] => [x + s * (t - .03), y + h, t]), false, 5); b.teil(schwarz, new THREE.SphereGeometry(.0115, 9, 7), x + s * .077, y + .114, .108); b.kasten(schwarz, x, y + .01, .027, .026, .07, .006, .002); continue; } bogen(b, b.eisen, .006, [[x, y + .01, .024], [x, y + .005, .07], [x, y + .04, .085]]); }
}
/** Aufgeschossenes Seil am Haken. */
export function seil(b: Stubenbau, x: number, y: number, r = .13, { windungen = 5, farbe = 0xa08a62 }: { windungen?: number; farbe?: number } = {}) {
  const hanf = lack(b, farbe, .95);
  for (let i = 0; i < windungen; i++) { const s = r + (b.zufall() - .5) * .03, ab = .55 + i * .03; bogen(b, hanf, .008, Array.from({ length: 16 }, (_, k): [number, number, number] => { const w = k / 16 * Math.PI * 2; return [x + s * .62 * Math.sin(w), y - s * ab * 2 + s * 2 * ab * Math.cos(w) * .98, .03 + i * .013]; }), true); }
}
/** Geschmiedeter Haken an der Wand, `lang` von der Oberkante bis zum Bogen. */
export function wandhaken(b: Stubenbau, x: number, oben: number, lang: number) {
  bogen(b, b.eisen, lang * .045, [[x, oben, .014], [x, oben - lang * .65, .018], [x + lang * .08, oben - lang, lang * .28], [x + lang * .22, oben - lang, lang * .45], [x + lang * .28, oben - lang * .72, lang * .48]]);
}
/** Eiserner Haken unter einem Balken; `oben` ist die Unterkante des Balkens. */
export function balkenhaken(b: Stubenbau, x: number, oben: number, z: number) {
  bogen(b, b.eisen, .005, [[x, oben, z], [x, oben - .055, z], [x + .012, oben - .075, z + .01], [x + .025, oben - .06, z + .02]]);
}
/** Brett auf zwei Winkeln, Rückseite an der Wand bei z = 0, Oberkante auf `y`. */
export function wandbrett(b: Stubenbau, x: number, y: number, lang: number) {
  b.kasten(b.holz, x, y - .014, .11, lang, .028, .22, .003, 0xa8937a).name = 'Wandbrett';
  for (const s of [-1, 1]) { b.kasten(b.eisen, x + s * lang * .38, y - .1, .006, .025, .16, .006); b.kasten(b.eisen, x + s * lang * .38, y - .032, .09, .025, .006, .17); }
}
/** Einmachglas mit Schraubdeckel, Boden auf `y`. */
export function glas(b: Stubenbau, x: number, y: number, z: number, inhalt: number) {
  b.walze(lack(b, inhalt, .75), x, y + .05, z, .036, .036, .096, 16);
  b.walze(b.glas, x, y + .062, z, .041, .041, .124, 20);
  b.walze(b.eisen, x, y + .131, z, .038, .038, .016, 20);
}
export function buecher(b: Stubenbau, x: number, y: number, z: number, farben: number[], dreh = 0, schnitt = false) {
  let h = y;
  for (const f of farben) {
    const d = .022 + b.zufall() * .02, breit = .15 + b.zufall() * .03, lang = .21 + b.zufall() * .03;
    const winkel = dreh + (b.zufall() - .5) * .4;
    if (!schnitt) b.kasten(lack(b, f, .85), x, h + d / 2, z, breit, d, lang, .003).rotation.y = winkel;
    else stelle(b, [x, h, z], winkel, () => {
      // D1849, Buch links vorn im langen Saal. Der Papierschnitt liegt hinter den beiden überstehenden Deckeln.
      const m = lack(b, 0xffffff, .92), dick = .003;
      for (const oben of [dick / 2, d - dick / 2]) b.kasten(m, 0, oben, 0, breit, dick, lang, .001, f).name = 'Buchdeckel';
      b.kasten(m, -.5 * breit + dick, d / 2, 0, 2 * dick, d - 2 * dick, lang, .003, f).name = 'Buchrücken';
      b.kasten(m, .001, d / 2, 0, breit - .01, d - 2 * dick, lang - .009, 0, 0xcbb387).name = 'Papierschnitt';
    });
    h += d;
  }
}
/** Papier an der Wand bei z = 0, oben mit zwei Nägeln fest, unten wellt es sich ab. `rand`: untere Ecke eingerollt. */
export function aushang(b: Stubenbau, x: number, y: number, breit: number, hoch: number, art: Papierart, saat: number, dreh = 0, rissig = false, vor = 0, { raster = breit > .6 ? [34, 28] : [10, 10], bild, hell = 1 }: { raster?: [number, number]; /** Breite der Zeichnung in Bildpunkten, für Karten in der Ferne. */ bild?: number; /** Weniger vergilbt als sonst: Faktor auf die Papierfarbe. */ hell?: number } = {}) {
  const m = stoff(0xffffff, .92); m.map = papierbild(art, saat, breit, hoch, a => b.nachher.push(a), bild); m.color.setScalar(hell); m.side = THREE.DoubleSide; m.userData.art = 'papier' satisfies Alterart; if (rissig) m.alphaTest = .5;
  const ecke = saat % 2 ? 1 : -1, ab = b.gruppe.children.length;
  // Große Karte: ausgefranster Rand, unten rechts ein Riss, das Papier beult zwischen den Nägeln.
  if (rissig) b.teil(m, bahn(...raster, (u, v) => {
    const a = u - .5, c = v - .5, innen = (t: number) => Math.max(0, 1 - t / .04);
    return [a * breit * 1.03, c * hoch * 1.03, .003 + .014 * wertrauschen(u * 3.1 + saat, v * 2.7, 53) * (1 - .8 * v) + .03 * Math.max(0, u + (1 - v) - 1.72) + .012 * innen(v)];
  }), 0, 0, 0).name = 'Papier';
  else b.teil(m, bahn(14, 14, (u, v) => { const a = u - .5, tief = 1 - v, roll = Math.max(0, tief + ecke * a - .95) / .55; return [(a - ecke * .06 * roll * roll) * breit, (v - .5) * hoch + .05 * roll * roll * hoch, .001 + .006 * tief * (1 + Math.sin(7 * a + saat)) + .045 * roll ** 1.6]; }), 0, 0, 0).name = 'Papier';
  for (const s of [-1, 1]) nagel(b, s * (breit / 2 - .012), hoch / 2 - .012, .011);
  const lage = new THREE.Matrix4().makeRotationZ(dreh).setPosition(x, y, vor); for (const o of b.gruppe.children.slice(ab)) o.applyMatrix4(lage);
}
/** Lichtbild ohne Rahmen: vergilbter Abzug mit hellem Rand, zwei Stifte. */
export function abzug(b: Stubenbau, x: number, y: number, breit: number, hoch: number, aus: [number, number, number], dreh = 0) {
  const m = fotos.get(b) ?? stoff(0x2a2018, .5); m.userData.art = 'papier' satisfies Alterart; m.userData.foto = true; fotos.set(b, m);
  const ab = b.gruppe.children.length, rand = .022, wolbe = (u: number, v: number) => .002 + .012 * (2 * u - 1) ** 2 * (1 - .7 * v), zacke = (k: number) => .004 * (wertrauschen(k * 21, x * 9, 54) - .5);
  b.teil(lack(b, 0x7f6c4a, .92), bahn(9, 7, (u, v) => [(u - .5) * breit + (u < .01 || u > .99 ? zacke(v) : 0), (v - .5) * hoch + (v < .01 || v > .99 ? zacke(u + 3) : 0), wolbe(u, v)]), 0, 0, 0).name = 'Abzug';
  const g = bahn(9, 7, (u, v) => { const p = (u - .5) * (breit - 2 * rand) / breit + .5, q = (v - .5) * (hoch - 2 * rand) / hoch + .5; return [(p - .5) * breit, (q - .5) * hoch, wolbe(p, q) + .0012]; }), uv = g.attributes.uv!;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, aus[0] + uv.getX(i) * aus[2], aus[1] + uv.getY(i) * aus[2] * 2 * hoch / breit);
  b.teil(m, g, 0, 0, 0).name = 'Lichtbild'; for (const s of [-1, 1]) nagel(b, s * (breit / 2 - .01), hoch / 2 - .01, .016);
  const lage = new THREE.Matrix4().makeRotationZ(dreh).setPosition(x, y, 0); for (const o of b.gruppe.children.slice(ab)) o.applyMatrix4(lage);
}
/** Runde Gardinenstange auf zwei Haltern, Wand bei z = 0. */
export function gardinenstange(b: Stubenbau, von: number, bis: number, y: number, z: number) {
  const lang = bis - von; b.walze(b.holz, (von + bis) / 2, y, z, .013, .013, lang, 10).rotation.z = Math.PI / 2; b.gruppe.children.at(-1)!.userData.ton = 0x6d5338;
  for (const s of [-1, 1]) { const k = b.walze(b.holz, (von + bis) / 2 + s * (lang / 2 + .012), y, z, .021, .021, .028, 10); k.rotation.z = Math.PI / 2; k.userData.ton = 0x6d5338; b.kasten(b.eisen, (von + bis) / 2 + s * (lang / 2 - .06), y - .018, z / 2, .016, .012, z, .002); }
}
/** Altes Lichtbild im Holzrahmen, hängt schief am Nagel. `aus`: Ausschnitt der Vorlage, links unten u/v und Breite. */
export function lichtbild(b: Stubenbau, x: number, y: number, breit: number, hoch: number, aus: [number, number, number], dreh = .035) {
  const m = fotos.get(b) ?? stoff(0x2a2018, .5); m.userData.art = 'papier' satisfies Alterart; m.userData.foto = true; fotos.set(b, m);
  const ab = b.gruppe.children.length, g = new THREE.PlaneGeometry(breit, hoch), uv = g.attributes.uv!, r = .028; for (let i = 0; i < uv.count; i++) uv.setXY(i, aus[0] + uv.getX(i) * aus[2], aus[1] + uv.getY(i) * aus[2] * 2 * hoch / breit);
  b.teil(m, g, 0, 0, .014).name = 'Lichtbild'; b.kasten(b.holz, 0, 0, .006, breit, hoch, .01, 0, 0x5a4a3a);
  for (const s of [-1, 1]) { b.kasten(b.holz, s * (breit / 2 + r / 2 - .004), 0, .012, r, hoch + 2 * r - .008, .022, .004, 0x6d5338); b.kasten(b.holz, 0, s * (hoch / 2 + r / 2 - .004), .012, breit, r, .022, .004, 0x6d5338); }
  const lage = new THREE.Matrix4().makeRotationZ(dreh).setPosition(x, y, 0); for (const o of b.gruppe.children.slice(ab)) o.applyMatrix4(lage);
  nagel(b, x - dreh * .1, y + hoch / 2 + r + .012, .03);
}
export const fotos = new WeakMap<Stubenbau, THREE.MeshStandardMaterial>();
/** Geflickt: aufgenageltes Blech oder Brett auf der Wand bei z = 0. */
export function flicken(b: Stubenbau, x: number, y: number, breit: number, hoch: number, dreh: number, art: 'blech' | 'brett' | 'platte') {
  const ab = b.gruppe.children.length;
  // Ein Rest Wellblech: Wellen im Abstand von 7,6 cm, Ecken verbogen.
  if (art === 'blech') b.teil(lack(b, 0x4c4d4a, .72, .45), bahn(Math.ceil(breit / .0095), 5, (u, v) => [(u - .5) * breit + .006 * Math.sin(9 * v), (v - .5) * hoch + .007 * Math.sin(8 * u), .012 + .009 * Math.cos((u - .5) * breit / .076 * 6.283) + .03 * Math.max(0, u + v - 1.72) ** 1.3]), 0, 0, 0);
  else if (art === 'platte') { b.kasten(lack(b, 0x77746d, .7), 0, 0, .009, breit, hoch, .004, .001); for (const y of [-.5, .5]) for (const x of [-.25, .25]) b.walze(b.eisen, x * breit, y * (hoch - .044), .013, .005, .005, .005, 7).rotation.x = Math.PI / 2; } else b.kasten(b.holz, 0, 0, .011, breit, hoch, .022, .003, ton(b, 0xc4ad8c));
  for (const s of [-1, 1]) for (const t of [-1, 0, 1]) b.walze(b.eisen, s * (breit / 2 - .025), t * (hoch / 2 - .022), art === 'blech' ? .02 : art === 'platte' ? .013 : .023, .006, .006, .006, 7).rotation.x = Math.PI / 2;
  const lage = new THREE.Matrix4().makeRotationZ(dreh).setPosition(x, y, 0); for (const o of b.gruppe.children.slice(ab)) o.applyMatrix4(lage);
}
/** Was an Schuhen hängt und der Wind hereinträgt: Laub, Späne und Bröckchen, dicht an den Wänden, dünn im Raum. Liegt flach. */
export function kehricht(b: Stubenbau, breit: number, tief: number, zahl: number, farben: number[]) {
  const g = new THREE.CircleGeometry(1, 5), p = g.attributes.position!; for (let i = 0; i < p.count; i++) p.setZ(i, .25 * p.getX(i) ** 2 + .1 * p.getY(i)); g.computeVertexNormals();
  const n = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: .95 }), zahl), o = new THREE.Object3D(), f = new THREE.Color(); n.name = 'Streu'; n.receiveShadow = true;
  for (let i = 0; i < zahl; i++) {
    const r = .09 + .5 * b.zufall() ** 2.4, seite = Math.floor(b.zufall() * 3), quer = b.zufall() - .5; o.position.set(seite ? (seite === 1 ? -1 : 1) * (breit / 2 - r) : quer * (breit - .2), .003, seite ? quer * (tief - 1.4) - .5 : -tief / 2 + r);
    const s = .006 + .02 * b.zufall() ** 2; o.rotation.set(-Math.PI / 2 + (b.zufall() - .5) * .3, 0, b.zufall() * 6.28, 'YXZ'); o.scale.set(s, s * (.4 + .5 * b.zufall()), s); o.updateMatrix(); n.setMatrixAt(i, o.matrix); n.setColorAt(i, f.set(farben[Math.floor(b.zufall() * farben.length)]!).multiplyScalar(.5 + .6 * b.zufall()));
  }
  b.gruppe.add(n);
}
/** Das Revier auf einem alten Messtischblatt, die Grenze mit rotem Garn abgesteckt. */
export function karte(b: Stubenbau, x: number, y: number) {
  aushang(b, x, y, .66, .5, 'karte', 41, -.022);
  const rot = lack(b, 0x7c3a2b, .9), ecken = [[-.24, .14], [-.05, .17], [.06, .08], [.05, -.06], [-.09, -.13], [-.25, -.1]] as const;
  for (const [i, [a, c]] of ecken.entries()) { const [d, e] = ecken[(i + 1) % ecken.length]!; bogen(b, rot, .0016, [[x + a, y + c, .022], [x + (a + d) / 2, y + (c + e) / 2 - .004, .021], [x + d, y + e, .022]]); nagel(b, x + a, y + c, .024); }
}
/** Fernglas, liegend, Boden auf `y`. */
export function fernglas(b: Stubenbau, x: number, y: number, z: number, dreh: number) {
  stelle(b, [x, y, z], dreh, () => {
    const gummi = lack(b, 0x474c3d, .7);
    for (const s of [-1, 1]) { b.walze(gummi, s * .035, .028, .03, .028, .022, .09, 16).rotation.x = Math.PI / 2; b.walze(gummi, s * .032, .026, -.045, .018, .018, .06, 14).rotation.x = Math.PI / 2; }
    b.kasten(gummi, 0, .028, 0, .03, .022, .05, .004);
  });
}
export function stiefel(b: Stubenbau, x: number, z: number, dreh: number) {
  stelle(b, [x, 0, z], dreh, () => {
    for (const s of [-1, 1]) {
      const gummi = lack(b, 0x2d3128, .61);
      b.teil(gummi, bahn(24, 14, (u, v) => { const w = u * Math.PI * 2, r = .055 + .012 * Math.sin(3 * v + s); return [s * .075 + r * Math.cos(w) * .9, .06 + v * .3, r * Math.sin(w) + .012 * Math.sin(v * 5)]; }), 0, 0, 0).userData.innen = true;
      gummi.side = THREE.DoubleSide;
      b.kasten(gummi, s * .075, .045, .055, .095, .07, .25, .03);
      b.kasten(lack(b, 0x1c1d1a, .8), s * .075, .009, .055, .1, .018, .27, .006);
    }
  });
}
/** Feldbett längs der rechten Wand, Kissen zum Fenster, Decke zum Raum. `feldbett` baut entlang x um die Mitte .11. */
export function* pritsche(b: Stubenbau, x: number, z: number, decke: Pick<Decke, 'farbe' | 'saat' | 'abnutzung'>): Generator<void, void> {
  const ab = b.gruppe.children.length;
  yield* stellschritte(b, [x, 0, z - .11], -Math.PI / 2, function* () {
    yield* feldbettschritte(b, true, decke.saat);
    for (const o of b.gruppe.children.slice(ab)) if (o instanceof THREE.Mesh) {
      if (o.material.vertexColors) o.material.color.set(verschossen(decke.farbe, decke.abnutzung));
    }
  });
}
/** Wolldecke auf einem Bett, Länge entlang x von `von` bis `bis`: liegt auf `auf`, am Rand `halb` neben der Mitte auf `kante`, dahinter hängt sie. `quer` breit, um `mitte` versetzt. `wild`: zerwühlt. */
export function wolldecke(b: Stubenbau, lage: { von: number; bis: number; halb: number; quer: number; mitte?: number; auf: number; kante: number; wild?: boolean; umschlag?: number; raster?: [number, number] }, decke: Decke) {
  const { von, bis, halb, quer, mitte = 0, auf, kante, wild = false, umschlag = 0, raster = [40, 26] } = lage, [p1, p2] = wurfphasen(decke.saat);
  const punkt = (u: number, v: number): Punkt => {
    const l = von + u * (bis - von), q = (v - .5) * -quer + mitte + (wild ? .1 * Math.sin(4 * u + 1 + p1) : 0), a = Math.abs(q), hang = Math.max(0, a - halb), rand = (Math.min(a, halb) / halb) ** 4;
    const wurf = wild ? .028 * (1 + Math.sin(l * 19 + q * 9 + p1)) + .02 * (1 + Math.sin(l * 9 - q * 17 + p2)) : .007 * (1 + Math.sin(l * 14 + q * 6 + p1)) + .006 * (1 + Math.sin(l * 5 - q * 11 + p2));
    return [l + (wild ? .03 * Math.sin(q * 8 + p2) : 0), auf - (auf - kante) * rand + wurf * (1 - rand) - hang * .95 + (u < .05 ? umschlag * Math.sin(u / .05 * Math.PI) : 0),
      Math.sign(q) * (Math.min(a, halb) + Math.min(hang, .012) + .008 * (1 + Math.sin(l * 21 + p2)) * Math.min(1, hang * 9))];
  };
  const farbe = verschossen(decke.farbe, decke.abnutzung), gewebe = decke.gewebe ?? 'wollkoeper', muster = decke.muster ?? 0;
  const g = bahn(...raster, punkt), uv = g.attributes.uv!; if (decke.quer) for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i), uv.getX(i));
  b.teil(tuch(b, farbe, gewebe, 2.2, muster), g, 0, 0, 0).name = 'Decke';
  // Aufgenähte Flicken folgen den Falten und liegen 3 mm auf.
  for (const [u, v, kantenmass, f] of decke.flicken ?? []) { const du = kantenmass / (bis - von), dv = kantenmass / quer; b.teil(tuch(b, f, 'loden', 2), bahn(6, 6, (s, t) => { const [x, y, z] = punkt(u + (s - .5) * du, v + (t - .5) * dv); return [x, y + .003, z]; }), 0, 0, 0).name = 'Flicken'; }
}
/** Zwei Lagen Paletten, darauf ein Strohsack und eine zurückgeschlagene Decke. Länge entlang z. */
export function palettenbett(b: Stubenbau, x: number, z: number, decke: Decke) {
  for (const y of [0, .144]) for (const s of [-1, 1]) {
    for (let i = 0; i < 9; i++) b.kasten(b.holz, x, y + .133, z + s * .5 - .4 + i * .1, .82, .022, .078, .002, ton(b, 0xc9b190));
    for (const q of [-1, 0, 1]) { b.kasten(b.holz, x + q * .36, y + .011, z + s * .5, .1, .022, .9, .002, ton(b, 0xb79c7a)); for (const r of [-1, 0, 1]) b.kasten(b.holz, x + q * .36, y + .072, z + s * .5 + r * .39, .1, .1, .12, .002, ton(b, 0xb79c7a)); }
  }
  const sack = tuch(b, 0xa89878, 'leinen', 1.7);
  huelle(b, sack, [x, .385, z], [.4, .1, .96], true);
  const kissen = tuch(b, 0xbdb29c, 'leinen'); huelle(b, kissen, [x, .53, z - .72], [.3, .075, .2], true);
  // Zum Raum hängt sie über, zur Wand ist sie eingeschlagen.
  stelle(b, [x, 0, z], -Math.PI / 2, () => wolldecke(b, { von: -.42, bis: .7, halb: .42, quer: .98, mitte: .13, auf: .5, kante: .47, umschlag: .03, raster: [60, 40] }, decke));
}
/** Petroleumlaterne und Becher; `laterneUndBecher` steht auf y = .40 bei x = −.797. Brennt als Arbeitslicht, Lichtstärke wie draußen (D1430). */
export function laterne(b: Stubenbau, x: number, y: number, z: number, staerke = .4, { becher, farbe }: { becher?: boolean; farbe?: number } = {}) {
  stelle(b, [x + .797, y - .40, z - .825], 0, () => laterneUndBecher(b, becher, farbe));
  flamme(b, x, y, z, staerke);
}
/** Merkt sich, wo es qualmt; darüber schwärzt `gebrauch.ts` Wand und Decke. */
export const russ = (b: Stubenbau, x: number, y: number, z: number, stark: number) => { ((b.gruppe.userData.russ ??= []) as THREE.Vector4[]).push(new THREE.Vector4(x, y, z, stark)); };
export function flamme(b: Stubenbau, x: number, y: number, z: number, staerke: number, schatten = true) {
  russ(b, x, y + .3, z, .6);
  const licht = new THREE.PointLight(0xffaf61, LATERNE.candela * staerke, 0, 2);
  licht.position.set(x, y + .185, z);
  // Schatten wie im Torfstadel, sonst überstrahlt die Flamme ihr eigenes Gehäuse.
  licht.castShadow = schatten; licht.shadow.camera.near = .018; licht.shadow.camera.far = 6; licht.shadow.normalBias = .002; licht.shadow.mapSize.set(512, 512);
  b.gruppe.add(licht);
}
/** Ofen aus einer Gasflasche, Ofenrohr durch die Wand bei x = `wand`. Die Tür steht einen Spalt offen, daraus kommt der Schein; `glutrest` unter 1: nur noch lau. */
export function flaschenofen(b: Stubenbau, x: number, z: number, wand = 2.56, glutrest = 1, { rohrhoehe = 1.86, farbe = 0x2f2c29 }: { rohrhoehe?: number; farbe?: number } = {}) {
  const s = Math.sign(wand); russ(b, x, .72, z, .75);
  const guss = lack(b, farbe, .7, .4), rost = lack(b, 0x6b4330, .9, .15), glut = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff8a3c).multiplyScalar(glutrest), toneMapped: false });
  b.teil(guss, new THREE.LatheGeometry([[0, .16], [.13, .16], [.18, .2], [.18, .7], [.176, .72], [0, .725]].map(([r, h]) => new THREE.Vector2(r, h)), 32), x, 0, z).name = 'Ofen';
  b.walze(rost, x, .735, z, .2, .2, .012, 32);
  for (let i = 0; i < 3; i++) { const w = i * 2.094 + .5; bogen(b, b.eisen, .014, [[x + .12 * Math.cos(w), .2, z + .12 * Math.sin(w)], [x + .2 * Math.cos(w), 0, z + .2 * Math.sin(w)]]); }
  stelle(b, [x, 0, z], -.55 * s, () => {
    b.teil(glut, new THREE.PlaneGeometry(.17, .15), 0, .42, .181).castShadow = false;
    for (const s of [-1, 1]) { b.kasten(rost, s * .098, .42, .178, .025, .2, .03, .003); b.kasten(rost, 0, .42 + s * .088, .178, .2, .025, .03, .003); }
    b.kasten(guss, -.052, .42, .2, .1, .17, .012, .004); b.walze(b.messing, -.02, .42, .218, .008, .008, .05);
  });
  // Rohr hinter der Kochplatte nach oben, mit Knie in die Wand.
  const h = rohrhoehe; b.walze(rost, x + s * .1, (.74 + h) / 2, z - .06, .055, .055, h - .74, 20);
  for (const y of [1.05, 1.45]) b.walze(rost, x + s * .1, y, z - .06, .059, .059, .03, 20);
  bogen(b, rost, .056, [[x + s * .1, h - .03, z - .06], [x + s * .11, h + .05, z - .06], [x + s * .18, h + .09, z - .06], [wand, h + .09, z - .06]]);
  b.walze(rost, wand - s * .028, h + .09, z - .06, .1, .1, .012, 24).rotation.z = Math.PI / 2;
  const licht = new THREE.PointLight(0xff8f45, 2.6 * glutrest, 0, 2); licht.position.set(x - s * .16, .42, z + .32); b.gruppe.add(licht);
}
/** Emailletopf mit Deckel, Boden auf `y`. */
export function topf(b: Stubenbau, x: number, y: number, z: number, farbe = 0x6f7f86, { mass, dreh = 0, spiegel }: { /** Breite und Höhe gegen die übliche Größe (21 × 17 cm). */ mass?: [number, number]; dreh?: number; /** Blankes, gebrauchtes Metall statt Email: was sich darin spiegelt (`raumspiegel`). */ spiegel?: THREE.Texture } = {}) {
  if (mass) { const ab = b.gruppe.children.length; topf(b, 0, 0, 0, farbe, { spiegel }); const lage = new THREE.Matrix4().makeRotationY(dreh).setPosition(x, y, z).multiply(new THREE.Matrix4().makeScale(mass[0], mass[1], mass[0])); for (const o of b.gruppe.children.slice(ab)) o.applyMatrix4(lage); return; }
  if (spiegel) {
    // Eisen vom Herd: Wand rußig und fleckig, Deckelfläche und Griffe angelaufen, blank nur am Bördelrand und an der Deckelkante.
    const m = gealtert('patina', .26, .85, spiegel), G = 0x3a3027, D = 0x463b2f, K = 0xc2a57c; m.name = 'Topf'; stelle(b, [x, y, z], 0, () => {
      gefaess(b, m, [[.090, 0, .1], [.099, .003, .9], [.102, .010, .5], [.103, .05, .22], [.103, .10, .3], [.104, .124, .5], [.109, .127, 1, K], [.110, .131, 1, K], [.106, .134, .9, K], [.101, .135, 0, D], [.104, .138, 1, K], [.100, .143, .3, D], [.074, .151, .18, D], [.036, .157, .15, D], [0, .159, .15, D]], farbe, 1, 30).name = 'Topf';
      rohr(b, m, [[-.030, .156, 0], [-.027, .174, 0], [0, .180, 0], [.027, .174, 0], [.030, .156, 0]], () => .0048, G, .15, 6);
      for (const s of [-1, 1]) rohr(b, m, [[s * .100, .098, -.032], [s * .132, .102, -.024], [s * .138, .103, 0], [s * .132, .102, .024], [s * .100, .098, .032]], () => .0052, G, .15, 6);
    }); return;
  }
  const email = lack(b, farbe, .4, .1), rand = lack(b, 0x23262a, .5);
  b.walze(email, x, y + .065, z, .105, .1, .13, 28); b.walze(rand, x, y + .131, z, .109, .109, .008, 28); b.walze(email, x, y + .142, z, .06, .106, .018, 28); b.walze(rand, x, y + .162, z, .014, .01, .022, 12);
  for (const s of [-1, 1]) bogen(b, rand, .006, [[x + s * .1, y + .1, z - .035], [x + s * .135, y + .1, z - .02], [x + s * .135, y + .1, z + .02], [x + s * .1, y + .1, z + .035]]);
}
/** Kommode, unterste Lade fehlt und dient offen als Fach. Oberkante auf .8. */
export function kommode(b: Stubenbau, x: number, z: number) {
  const L = 1.02, T = .46, lack1 = 0xc7b799;
  b.kasten(b.holz, x, .785, z, L + .05, .03, T + .04, .005, 0xd0c1a4).name = 'Tischplatte';
  for (const s of [-1, 1]) b.kasten(b.holz, x + s * (L / 2 - .012), .41, z, .024, .72, T, .002, lack1);
  b.kasten(b.holz, x, .41, z - T / 2 + .01, L, .72, .012, 0, 0x7d6d59);
  for (const y of [.06, .29, .53]) b.kasten(b.holz, x, y, z, L - .05, .02, T - .02, 0, 0x9a8a72);
  for (const y of [.41, .65]) { b.kasten(b.holz, x, y, z + T / 2 + .004, L - .035, .215, .022, .004, ton(b, lack1, .85)); for (const s of [-1, 1]) { b.walze(b.messing, x + s * .27, y, z + T / 2 + .03, .015, .01, .03, 14).rotation.x = Math.PI / 2; } }
  for (const s of [-1, 1]) b.kasten(b.holz, x + s * (L / 2 - .05), .025, z + T / 2 - .05, .06, .05, .06, .002, lack1);
}
/** Schreibtisch aus Stahlblech, aus einem Büro geholt. Ein Fuß fehlt, darunter liegen Ziegel. Oberkante auf .74. */
export function buerotisch(b: Stubenbau, x: number, z: number) {
  const L = 1.5, T = .7, grau = lack(b, 0x7c8580, .5, .35), kante = lack(b, 0x4b504d, .5, .4), ziegel = lack(b, 0x8a5644, .95);
  b.kasten(lack(b, 0x5c4a3a, .6), x, .725, z, L, .03, T, .004).name = 'Tischplatte'; b.kasten(kante, x, .705, z, L + .01, .012, T + .01, .003);
  b.kasten(grau, x - L / 2 + .22, .39, z, .42, .62, T - .06, .006);
  for (let i = 0; i < 3; i++) { const y = .6 - i * .2; b.kasten(grau, x - L / 2 + .22, y, z + T / 2 - .028, .39, .185, .016, .004); b.kasten(kante, x - L / 2 + .22, y + .05, z + T / 2 - .014, .12, .018, .016, .004); }
  for (const s of [-1, 1]) b.kasten(kante, x + L / 2 - .05, .35 + (s > 0 ? .06 : 0), z + s * (T / 2 - .06), .04, .7 - (s > 0 ? .12 : 0), .04, .003);
  for (const y of [.03, .09]) b.kasten(ziegel, x + L / 2 - .06, y, z + T / 2 - .07, .24, .058, .115, .004).rotation.y = y * 2;
  for (const s of [-1, 1]) b.kasten(kante, x - L / 2 + .22 + s * .16, .04, z + T / 2 - .1, .04, .08, .04);
}
/** Vordersitz aus einem Auto auf zwei Kanthölzern, Blick nach +z. */
export function autositz(b: Stubenbau) {
  const bezug = tuch(b, 0x5b5f63, 'wollkoeper'); const wange = lack(b, 0x2c2d30, .75);
  for (const s of [-1, 1]) b.kasten(b.holz, s * .2, .05, 0, .09, .1, .62, .004, ton(b, 0xb09676));
  for (const s of [-1, 1]) b.kasten(b.eisen, s * .17, .12, .02, .03, .035, .5, .003);
  b.kasten(wange, 0, .2, .02, .5, .13, .5, .05); b.kasten(bezug, 0, .275, .03, .32, .07, .47, .03);
  for (const s of [-1, 1]) b.kasten(bezug, s * .205, .29, .02, .09, .09, .46, .04);
  const ab = b.gruppe.children.length;
  b.kasten(wange, 0, .3, -.03, .47, .62, .1, .045); b.kasten(bezug, 0, .3, .03, .3, .56, .06, .028);
  for (const s of [-1, 1]) b.kasten(bezug, s * .195, .27, .035, .09, .5, .1, .04);
  for (const s of [-1, 1]) b.walze(b.eisen, s * .06, .66, 0, .006, .006, .12, 8);
  b.kasten(bezug, 0, .76, .01, .26, .16, .09, .04);
  const lehne = new THREE.Matrix4().makeRotationX(-.24).setPosition(0, .24, -.22);
  for (const o of b.gruppe.children.slice(ab)) o.applyMatrix4(lehne);
}
/** Rehkrone auf einem Brettchen an der Wand bei z = 0. */
export function gehoern(b: Stubenbau, x: number, y: number, gross = 1) {
  const horn = lack(b, 0x5f4a36, .85), bein = lack(b, 0xbcae92, .8);
  b.kasten(b.holz, x, y, .01, .13 * gross, .2 * gross, .02, .008, 0x7d6448); b.kasten(bein, x, y + .04 * gross, .028, .038 * gross, .06 * gross, .026, .011);
  for (const s of [-1, 1]) {
    const p = (a: number, h: number, v: number): [number, number, number] => [x + s * a * gross, y + h * gross, .03 + v * gross];
    bogen(b, horn, .009 * gross, [p(.018, .06, 0), p(.045, .13, .02), p(.065, .2, .035), p(.06, .29, .03)]);
    bogen(b, horn, .006 * gross, [p(.052, .15, .025), p(.066, .18, .07), p(.07, .22, .085)]); bogen(b, horn, .006 * gross, [p(.064, .21, .034), p(.09, .24, .02), p(.095, .28, .005)]);
  }
}
/** Fischernetz an drei Nägeln, durchhängend. Rückseite an der Wand bei z = 0. */
export function netz(b: Stubenbau, x: number, y: number, lang: number, hoch: number) {
  const garn = lack(b, 0x7f8468, .95), punkt = (u: number, v: number): [number, number, number] => {
    const haengt = .09 * Math.sin(u * 2 * Math.PI) ** 2; return [x + (u - .5) * lang * (1 - .18 * v), y - haengt * (1 - .5 * v) - v * hoch * (1 - .18 * Math.abs(2 * u - 1)), .02 + .035 * Math.abs(Math.sin(u * 9 + v * 2)) * v]; };
  for (let i = -8; i <= 14; i++) for (const s of [-1, 1]) {
    const weg: [number, number, number][] = [];
    for (let k = 0; k <= 8; k++) { const v = k / 8, u = s > 0 ? (i + 8 * v) / 14 : 1 - (i + 8 * v) / 14; if (u >= 0 && u <= 1) weg.push(punkt(u, v)); }
    if (weg.length > 1) bogen(b, garn, .0013, weg);
  }
  for (const v of [0, 1]) bogen(b, garn, .004, Array.from({ length: 15 }, (_, i) => punkt(i / 14, v)));
  for (let i = 1; i < 7; i++) { const [a, h, c] = punkt(i / 7, 0); b.walze(lack(b, 0xa8713f, .9), a, h, c, .022, .022, .035, 12).rotation.z = Math.PI / 2; }
}
/** Wäscheleine mit Tüchern, von `a` nach `c`. */
export function leine(b: Stubenbau, a: [number, number, number], c: [number, number, number], tuecher: [number, number, number, number][]) {
  const auf = (t: number): [number, number, number] => [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t - .22 * t * (1 - t), a[2] + (c[2] - a[2]) * t];
  bogen(b, lack(b, 0xa08a62, .95), .003, Array.from({ length: 12 }, (_, i) => auf(i / 11)));
  const l = Math.hypot(c[0] - a[0], c[2] - a[2]), q = [-(c[2] - a[2]) / l, (c[0] - a[0]) / l];
  for (const [t, breit, lang, farbe] of tuecher) {
    b.teil(tuch(b, farbe, 'leinen'), bahn(28, 18, (u, v) => { const [x, y, z] = auf(t + (u - .5) * breit / l), w = (.012 + .02 * v) * Math.sin(u * 15 + v * 1.5); return [x + q[0]! * w, y - v * lang + .008 * Math.sin(u * 8), z + q[1]! * w]; }), 0, 0, 0).name = 'Tuch';
    for (const s of [-1, 1]) { const [x, y, z] = auf(t + s * breit * .42 / l); b.kasten(b.holz, x, y - .012, z, .012, .07, .016, .002, 0xd0ba96); }
  }
}
/** Zinkwanne, Boden auf 0. */
export function wanne(b: Stubenbau, x: number, z: number) {
  const zink = lack(b, 0x8b918f, .5, .45); zink.side = THREE.DoubleSide;
  b.teil(zink, bahn(48, 6, (u, v) => { const w = u * Math.PI * 2, r = .3 + .06 * v; return [x + r * 1.25 * Math.cos(w), v * .27, z + r * Math.sin(w)]; }), 0, 0, 0);
  bogen(b, zink, .009, Array.from({ length: 28 }, (_, i): [number, number, number] => { const w = i / 28 * Math.PI * 2; return [x + .45 * Math.cos(w), .27, z + .36 * Math.sin(w)]; }), true);
  b.walze(lack(b, 0x56666a, .12), x, .19, z, .335, .335, .004, 40).scale.x = 1.24;
}
/** Glasflasche mit langem Hals, Boden auf `y`. `klar`: Weißglas, sonst dunkel. */
export function glasflasche(b: Stubenbau, x: number, y: number, z: number, { farbe = 0x25321f, hoch = .31, klar = false }: { farbe?: number; hoch?: number; klar?: boolean } = {}) {
  const m = lack(b, klar ? 0x59645c : farbe, klar ? .1 : .2), f = hoch / .303; if (klar) { m.transparent = true; m.opacity = .52; m.depthWrite = false; }
  b.teil(m, new THREE.LatheGeometry([[0, 0], [.036, 0], [.0385, .006], [.0385, .186], [.034, .214], [.017, .244], [.0135, .288], [.0165, .29], [.0165, .302], [.011, .303]].map(([r, h]) => new THREE.Vector2(r! * f, h! * f)), 18), x, y, z).name = 'Glasflasche';
}
/** Gerahmte Schultafel an der Wand bei z = 0, Mitte auf x/y, mit Fünferbündeln in Kreide. */
export function kreidetafel(b: Stubenbau, x: number, y: number, breit: number, hoch: number, reihen: number[], gross = 2.4) {
  b.kasten(lack(b, 0x3b3a37, .95), x, y, .012, breit - .08, hoch - .08, .016).name = 'Kreidetafel';
  for (const s of [-1, 1]) { b.kasten(b.holz, x + s * (breit - .055) / 2, y, .019, .055, hoch, .036, .004, 0x8f7862); b.kasten(b.holz, x, y + s * (hoch - .055) / 2, .018, breit - .11, .055, .034, .004, 0x8f7862); }
  stelle(b, [0, 0, .0205], 0, () => striche(b, x - breit * .27, y + hoch * .27, reihen, 0x99968b, gross));
  schnur(b, [[x - .05, y + hoch / 2 - .01, .03], [x, y + hoch / 2 + .045, .012], [x + .05, y + hoch / 2 - .01, .03]]); nagel(b, x, y + hoch / 2 + .045);
}
/** Blechschirm über einer Hängelaterne, Unterkante auf `y`, innen heller Lack. */
export function lampenschirm(b: Stubenbau, x: number, y: number, z: number, r: number) {
  const aussen = lack(b, 0x6b6152, .5, .4), innen = lack(b, 0xa08a60, .75), form = (d: number) => new THREE.LatheGeometry([[r, -.012], [r, 0], [r * .93, .02], [r * .52, .085], [.085, .128], [.07, .15], [.066, .2], [.045, .215]].map(([a, h]) => new THREE.Vector2(a! - d, h! - d)), 40);
  aussen.side = innen.side = THREE.DoubleSide;
  b.teil(aussen, form(0), x, y, z).name = 'Lampenschirm'; b.teil(innen, form(.004), x, y, z);
}
/** Punkt eines Gefäßprofils: Radius, Höhe, Abrieb (0 Kehle, 1 Kante), dazu die Farbe, wenn sie wechselt. */
export type Profil = readonly (readonly [number, number, number, number?])[];
/** Gedrehter Körper aus einem Profil, außen hoch und innen wieder hinunter. Abrieb und Farbe sitzen je Ecke, die Alterung (`patina`, `keramik`, `email`) liest sie. */
export function gefaess(b: Stubenbau, m: THREE.Material, profil: Profil, farbe: number, f = 1, seg = 26) {
  const g = new THREE.LatheGeometry(profil.map(([r, h]) => new THREE.Vector2(r * f, h * f)), seg), n = profil.length, c = new THREE.Color(), farben: number[] = [], uv = g.attributes.uv!;
  for (let i = 0; i <= seg; i++) for (let j = 0; j < n; j++) { c.set(profil[j]![3] ?? farbe).toArray(farben, farben.length); uv.setXY(i * n + j, i / seg, profil[j]![2]); }
  g.setAttribute('color', new THREE.Float32BufferAttribute(farben, 3)); return b.teil(m, g, 0, 0, 0);
}
/** Gebogenes Rohr mit veränderlicher Stärke: Tüllen, Henkel. */
export function rohr(b: Stubenbau, m: THREE.Material, punkte: Punkt[], dick: (t: number) => number, farbe: number, abrieb = .5, seg = 8) {
  const kurve = new THREE.CatmullRomCurve3(punkte.map(p => new THREE.Vector3(...p))), lang = punkte.length * 4, g = new THREE.TubeGeometry(kurve, lang, 1, seg), p = g.attributes.position!, uv = g.attributes.uv!, c = new THREE.Color(farbe), farben: number[] = [];
  for (let i = 0; i <= lang; i++) { const o = kurve.getPointAt(i / lang), d = dick(i / lang); for (let k = 0; k <= seg; k++) { const e = i * (seg + 1) + k; p.setXYZ(e, o.x + (p.getX(e) - o.x) * d, o.y + (p.getY(e) - o.y) * d, o.z + (p.getZ(e) - o.z) * d); uv.setXY(e, 0, abrieb); c.toArray(farben, e * 3); } }
  g.setAttribute('color', new THREE.Float32BufferAttribute(farben, 3)); return b.teil(m, g, 0, 0, 0);
}
/** Was sich in Metall und Glasur spiegelt: dunkler Raum, links das Fenster, oben die Lampe, vorn die offene Tür. Gerechnet, kein Bild. */
export function raumspiegel(hell: number): THREE.DataTexture {
  const W = 128, H = 64, d = new Float32Array(W * H * 4), v = new THREE.Vector3(), lampe = new THREE.Vector3(.15, .75, .5).normalize();
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const a = ((i + .5) / W - .5) * Math.PI * 2, e = ((j + .5) / H - .5) * Math.PI; v.set(Math.cos(e) * Math.cos(a), Math.sin(e), Math.cos(e) * Math.sin(a));
    const wand = .05 + .05 * Math.max(0, v.y), fenster = v.x < -.55 && Math.abs(v.z / v.x) < .5 && v.y > -.05 && v.y < .5 ? 2.6 * hell : 0, tuer = v.z > .7 && Math.abs(v.x / v.z - .2) < .22 && v.y > -.45 && v.y < .3 ? .8 * hell : 0, licht = 9 * Math.exp(-((1 - v.dot(lampe)) / .012));
    d.set([wand * 1.25 + fenster * .86 + tuer + licht, wand + fenster * .95 + tuer * .92 + licht * .62, wand * .78 + fenster + tuer * .82 + licht * .27, 1], (j * W + i) * 4);
  }
  const t = new THREE.DataTexture(d, W, H, THREE.RGBAFormat, THREE.FloatType); t.mapping = THREE.EquirectangularReflectionMapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}
const gealtert = (art: Alterart, rau: number, metall: number, spiegel?: THREE.Texture) => { const m = stoff(0xffffff, rau, metall); m.userData.art = art; m.envMap = spiegel ?? null; return m; };
/** Zapfsäule aus Zinn mit einem Hahn nach rechts, Fuß auf `y`. */
export function zapfsaeule(b: Stubenbau, x: number, y: number, z: number, hoch = .66, spiegel?: THREE.Texture) {
  const zinn = gealtert('patina', .3, .8, spiegel), griff = lack(b, 0x17130f, .3), f = hoch, Z = 0x7a7063;
  stelle(b, [x, y, z], 0, () => {
    gefaess(b, zinn, [[0, 0, 0], [.206, 0, .2], [.213, .008, .7], [.213, .036, .7], [.207, .045, 1], [.15, .052, .1], [.141, .058, 0], [.139, .075, .5], [.13, .092, .6], [.117, .104, .7], [.12, .11, 1], [.118, .118, .9], [.106, .124, 0], [.108, .135, .1], [.12, .155, .6], [.125, .178, .9], [.121, .2, .7], [.108, .217, .1], [.108, .224, .8], [.101, .23, .7], [.097, .24, .1], [.096, .3, .5], [.095, .4, .5], [.096, .515, .3], [.097, .53, 0], [.108, .535, .9], [.112, .543, 1], [.108, .552, .8], [.099, .558, 0], [.1, .6, .4], [.107, .66, .4], [.117, .69, .1], [.136, .697, .8], [.142, .707, 1], [.14, .72, .9], [.128, .727, .1], [.123, .75, .5], [.106, .778, .7], [.076, .8, .3], [.062, .806, 0], [.066, .812, 1], [.062, .819, .5], [.047, .826, 0], [.048, .842, .3], [.066, .862, .6], [.075, .89, .9], [.07, .917, .8], [.05, .938, .5], [.024, .95, .1], [.013, .96, .1], [.018, .972, 1], [.014, .984, .8], [0, 1, 1]], Z, f, 36).name = 'Zapfsäule';
    const h = .642 * f, arm: Profil = [[0, 0, 0], [.036, 0, 0], [.036, .012, .8], [.027, .02, .2], [.026, .075, .5], [.033, .08, 1], [.033, .09, 1], [.024, .097, .1], [.024, .14, .5], [.031, .146, 1], [.031, .155, .9], [.023, .162, .1], [.027, .19, .6], [.034, .2, .9], [.034, .235, .9], [.028, .243, 1], [0, .246, .8]];
    const a = gefaess(b, zinn, arm, 0x4f4033, f, 16); a.rotation.z = -Math.PI / 2; a.position.set(.09 * f, h, 0); const hx = .09 * f + .217 * f;
    rohr(b, zinn, [[hx, h - .015, 0], [hx + .003, h - .035, 0], [hx + .014, h - .062, 0]], t => .0125 - .0035 * t, 0x4f4033, .6);
    const steg = gefaess(b, zinn, [[.016, 0, 0], [.018, .01, .9], [.011, .02, .1], [.011, .035, .5], [.017, .042, 1], [.012, .05, .3]], 0x4f4033, f, 12); steg.position.set(hx, h + .03 * f, 0);
    b.teil(griff, new THREE.LatheGeometry([[0, 0], [.013, 0], [.0145, .004], [.012, .012], [.0165, .045], [.0205, .08], [.0195, .1], [.012, .113], [0, .117]].map(([r, q]) => new THREE.Vector2(r! * f * 1.35, q! * f * 1.35)), 16), hx, h + .075 * f, 0);
  });
}
/** Bauchige Blechkanne mit Tülle nach −x, Deckel und Schlaufengriff. `kessel` ist der gerade Topf mit Drahtbügel. */
export function blechkanne(b: Stubenbau, x: number, y: number, z: number, dreh: number, f = 1, spiegel?: THREE.Texture, farbe = 0x625a51) {
  const blech = gealtert('patina', .32, .78, spiegel);
  stelle(b, [x, y, z], dreh, () => {
    gefaess(b, blech, [[0, .002, 0], [.104, 0, .1], [.112, .004, .8], [.113, .012, 1], [.108, .018, .2], [.107, .023, 0], [.119, .032, .4], [.127, .05, .5], [.13, .08, .6], [.13, .115, .6], [.128, .14, .6], [.123, .158, .7], [.112, .173, .4], [.1, .182, 0], [.101, .189, .1]], farbe, f, 34).name = 'Kanne';
    gefaess(b, blech, [[.1, .186, 0], [.109, .188, .5], [.113, .193, 1], [.112, .2, 1], [.105, .204, .3], [.1, .204, 0], [.09, .208, .5], [.06, .214, .6], [.026, .219, .3], [.011, .221, 0], [.008, .229, .1], [.014, .235, .7], [.018, .244, 1], [.015, .254, 1], [0, .26, .9]], farbe, f, 34);
    rohr(b, blech, ([[-.112, .062, 0], [-.142, .078, 0], [-.156, .115, 0], [-.165, .158, 0], [-.183, .19, 0], [-.203, .202, 0]] as Punkt[]).map(p => p.map(q => q * f) as Punkt), t => f * (.03 - .019 * Math.min(1, t * 1.25) + .004 * Math.max(0, t - .85) / .15), farbe, .6, 12);
    rohr(b, blech, ([[.108, .158, 0], [.14, .178, 0], [.172, .21, 0], [.19, .218, 0], [.193, .203, 0], [.172, .176, 0], [.14, .15, 0], [.12, .138, 0]] as Punkt[]).map(p => p.map(q => q * f) as Punkt), () => .0062 * f, farbe, .8);
  });
}
/** Trinkgefäße: gerade Emailletasse, bauchiger Milchkrug mit gemalter Blüte, Steinzeugtasse, Tasse mit Bändern. Henkel zeigt nach `dreh`. */
export function becher(b: Stubenbau, x: number, y: number, z: number, art: 'email' | 'krug' | 'steinzeug' | 'band', dreh = 0, f = 1, spiegel?: THREE.Texture) {
  const m = art === 'email' ? gealtert('email', .34, .05, spiegel) : gealtert('keramik', .26, 0, spiegel), innen = (r: number, h: number, farbe: number): Profil => [[r - .004, h - .002, .3, farbe], [r - .005, h - .02, 0, farbe], [r - .008, .012, 0, 0x3a2c20], [0, .01, 0, 0x33261b]];
  stelle(b, [x, y, z], dreh, () => {
    if (art === 'email') {
      gefaess(b, m, [[0, .002, 1], [.048, .001, 1], [.0515, .004, .95], [.053, .012, .7], [.0525, .025, .36], [.0525, .05, .16], [.053, .08, .2], [.054, .096, .4], [.0545, .1, .5, 0x3a2a1e], [.0562, .103, .5, 0x2e2119], [.0555, .1065, .5, 0x2e2119], ...innen(.055, .106, 0x9a8a70)], 0xa6977e, f).name = 'Tasse';
      rohr(b, m, ([[.052, .083, 0], [.074, .084, 0], [.083, .064, 0], [.076, .036, 0], [.052, .022, 0]] as Punkt[]).map(p => p.map(q => q * f) as Punkt), () => .0045 * f, 0x82735c, .42);
    } else if (art === 'krug') {
      const profil: Profil = [[0, .003, .6], [.034, .002, .9], [.0375, .004, .9], [.0365, .009, .2], [.041, .02, .1], [.0505, .038, .1], [.0535, .056, .15], [.051, .074, .1], [.045, .09, .05], [.0428, .1, .1], [.045, .111, .3, 0x8d8878], [.0475, .116, .8, 0x66655f], [.0472, .119, .9, 0x66655f], ...innen(.047, .119, 0xa3947c)], n = gefaess(b, m, profil, 0xa89b88, f); n.name = 'Tasse';
      // Ausguss: Der Rand ist gegenüber dem Henkel ausgezogen.
      const p = n.geometry.attributes.position!; for (let i = 0; i < p.count; i++) { const h = p.getY(i) / f, w = Math.max(0, -p.getX(i) / Math.max(1e-5, Math.hypot(p.getX(i), p.getZ(i)))) ** 9 * Math.max(0, (h - .085) / .034); p.setX(i, p.getX(i) - .016 * f * w); p.setY(i, p.getY(i) + .005 * f * w); }
      n.geometry.computeVertexNormals();
      rohr(b, m, ([[.044, .103, 0], [.063, .11, 0], [.079, .098, 0], [.078, .072, 0], [.064, .046, 0], [.05, .036, 0]] as Punkt[]).map(q => q.map(e => e * f) as Punkt), t => f * (.0052 + .0012 * Math.sin(t * Math.PI)), 0xa89b88, .2);
      const r = (h: number) => { let i = 1; while (profil[i + 1]![1] < h) i++; const [a, u] = profil[i]!, [c, o] = profil[i + 1]!; return a + (c - a) * (h - u) / (o - u); };
      // Blüte: jeder Pinseltupfer eine kleine Scheibe auf der Wölbung, nach vorn (+z).
      const tupfer = (s: number, h: number, lang: number, breit: number, d: number, farbe: number) => { const w = Math.PI / 2 - dreh + s / .052, g = new THREE.CircleGeometry(1, 7).scale(lang * f, breit * f, 1).rotateZ(d), q = g.attributes.position!; for (let i = 0; i < q.count; i++) { const hh = h + q.getY(i) / f, ww = w - q.getX(i) / f / .052, rr = (r(hh) + .0007) * f; q.setXYZ(i, rr * Math.cos(ww), hh * f, rr * Math.sin(ww)); } g.computeVertexNormals(); const u = g.attributes.uv!; for (let i = 0; i < u.count; i++) u.setXY(i, 0, 0); const o = b.teil(m, g, 0, 0, 0); o.userData.ton = farbe; o.castShadow = true; };
      const bluete = (s: number, h: number, g: number, z: number) => { for (let i = 0; i < z; i++) { const a = i / z * 6.283 + .3; tupfer(s + g * Math.cos(a), h + g * Math.sin(a), g * .62, g * .36, a, i % 2 ? 0x2c3d63 : 0x43577f); } tupfer(s, h, g * .3, g * .3, 0, 0x8a7a52); };
      bluete(0, .05, .0118, 8); bluete(-.0215, .066, .0082, 6); bluete(.022, .063, .0072, 6); bluete(-.002, .08, .0066, 6);
      for (const [s, h, d] of [[-.016, .05, .7], [-.012, .04, .4], [.013, .04, -.5], [.018, .05, -.8], [0, .034, 1.57], [.01, .074, .9], [-.012, .076, 2.2]] as const) tupfer(s, h, .0058, .0017, d, 0x33466a);
    } else if (art === 'steinzeug') {
      gefaess(b, m, [[0, .003, .5], [.044, .002, .9], [.047, .005, .8, 0x452717], [.0465, .012, .1, 0x382013], [.051, .028, .1], [.0545, .05, .1], [.0545, .07, .1], [.0515, .092, .1], [.049, .105, .1, 0x482919], [.0485, .114, .2, 0x382013], [.0505, .122, .6, 0x301c11], [.05, .1255, .7, 0x301c11], ...innen(.049, .125, 0x3a2215)], 0x54301e, f).name = 'Tasse';
      rohr(b, m, ([[.049, .1, 0], [.069, .104, 0], [.082, .088, 0], [.079, .06, 0], [.066, .038, 0], [.051, .032, 0]] as Punkt[]).map(p => p.map(q => q * f) as Punkt), t => f * (.0066 - .0012 * t), 0x4c2c1c, .15);
    } else {
      const T = 0xa1978a, B = 0x3d5649, S = 0x2f463c;
      gefaess(b, m, [[0, .003, .6], [.0455, .002, .9], [.0482, .006, .7], [.049, .014, .1], [.049, .0142, .1, 0x8a7b66], [.049, .017, .1, 0x8a7b66], [.049, .0172, .1], [.0495, .05, .05], [.0497, .066, .05], [.0497, .0662, .05, S], [.0497, .0695, .05, S], [.0497, .0697, .05, 0xa59472], [.0498, .079, .05, 0xa59472], [.0498, .0792, .05, B], [.0499, .0895, .05, B], [.0499, .0897, .05], [.05, .093, .05], [.05, .0932, .05, S], [.05, .0948, .05, S], [.05, .095, .05], [.0502, .118, .2], [.0508, .124, .6, 0x59503f], [.0502, .1275, .8, 0x59503f], ...innen(.05, .127, 0x9c8b72)], T, f).name = 'Tasse';
      rohr(b, m, ([[.049, .103, 0], [.069, .106, 0], [.079, .088, 0], [.074, .058, 0], [.049, .042, 0]] as Punkt[]).map(p => p.map(q => q * f) as Punkt), () => .0054 * f, 0x857c6c, .15);
    }
  });
}
/** Schanktisch mit Kassettenfront zum Gast, Blechplatte mit blanker Kante. `felder`: Grenzen der Kassetten in x. `geflickt`: Dieses Feld ist mit einem fremden Brett ausgebessert. */
export function theke(b: Stubenbau, [x0, x1]: [number, number], [z0, z1]: [number, number], h: number, felder: readonly (readonly [number, number])[], geflickt = -1, dunkel = 0xb98560, spiegel?: THREE.Texture, blech: number | null = 0x5a5147) {
  const w = () => ton(b, dunkel, .72), mx = (x0 + x1) / 2, breit = x1 - x0, v = z1 - .05;
  // Die Wirtsstube kann hier stattdessen eine Platte aus eigenen Brettern auflegen.
  if (blech !== null) {
    const zink = stoff(blech, .32, .4), blank = stoff(0x7a7368, .26, .4);
    for (const m of [zink, blank]) {
      m.userData.art = 'zink' satisfies Alterart;
      m.envMap = spiegel ?? null;
      if (blech !== 0x5a5147) { m.envMapIntensity = .4; m.userData.lampenhof = 2; }
    }
    b.kasten(zink, mx, h - .016, (z0 + z1) / 2 - .001, breit, .032, z1 - z0 - .002, .008).name = 'Tresen';
    // Speckige Kante: Hier lehnen seit Jahrzehnten Ärmel, das Blech ist rund und blank.
    b.kasten(blank, mx, h - .0165, z1 - .006, breit - .012, .027, .012, .0055);
  }
  b.kasten(b.holz, mx, h - .045, z1 - .035, breit - .05, .026, .05, .006, w()); b.kasten(b.holz, mx, h - .066, z1 - .044, breit - .07, .018, .03, .004, w());
  const l = x0 + .06, r = x1 - .045, oben = h - .19, unten = .245;
  b.kasten(b.holz, (l + r) / 2, h - .13, v - .015, r - l, .12, .03, .003, w()); b.kasten(b.holz, (l + r) / 2, .185, v - .015, r - l, .12, .03, .003, w());
  // Sockelbrett, läuft 2 cm in den Boden, damit keine Fuge aufsteht.
  b.kasten(b.holz, (l + r) / 2, .055, v + .004, r - l + .02, .15, .034, .004, w()); b.kasten(b.holz, (l + r) / 2, .134, v + .002, r - l + .012, .016, .026, .004, w());
  const grenzen = [l, ...felder.flat(), r];
  for (let i = 0; i < grenzen.length; i += 2) b.kasten(b.holz, (grenzen[i]! + grenzen[i + 1]!) / 2, (oben + unten) / 2, v - .015, grenzen[i + 1]! - grenzen[i]!, oben - unten, .03, .003, w());
  for (const [i, [a, c]] of felder.entries()) {
    const n = i % 2 ? 2 : 3, g = [0, ...Array.from({ length: n - 1 }, (_, k) => (k + 1) / n + (b.zufall() - .5) * .12), 1].map(u => a + u * (c - a));
    for (let k = 1; k < g.length; k++) b.kasten(b.holz, (g[k - 1]! + g[k]!) / 2, (oben + unten) / 2, v - .044 - .003 * b.zufall(), g[k]! - g[k - 1]! - .003, oben - unten, .016, 0, new THREE.Color(ton(b, dunkel, .8)).multiplyScalar(.62).getHex());
    for (const s of [-1, 1]) { b.kasten(b.holz, s < 0 ? a + .008 : c - .008, (oben + unten) / 2, v - .012, .016, oben - unten, .026, .005, w()); b.kasten(b.holz, (a + c) / 2, s < 0 ? unten + .008 : oben - .008, v - .012, c - a - .03, .016, .026, .005, w()); }
    if (i === geflickt) { const m = b.kasten(b.holz, (a + c) / 2 + .012, unten + .2, v + .004, c - a + .05, .155, .017, .002, 0x98836f); m.rotation.z = -.035; for (const s of [-1, 1]) for (const q of [-1, 1]) stelle(b, [(a + c) / 2 + .012 + s * (c - a) * .47, unten + .2 + q * .045 - s * .009, v + .0125], 0, () => nagel(b, 0, 0, .003)); }
  }
  b.kasten(b.holz, (l + r) / 2, (oben + unten) / 2, v - .074, r - l - .03, oben - unten + .08, .02, 0, 0x4a3323); // Rückwand der Kassetten, sonst scheint die Lampe durch die Fugen.
  for (const s of [-1, 1]) b.kasten(b.holz, s < 0 ? l + .012 : r - .012, (h - .06) / 2 - .01, (z0 + .04 + v - .03) / 2, .024, h - .05, v - .03 - z0 - .04, .002, w());
  b.kasten(b.holz, mx, .52, (z0 + v) / 2, r - l - .06, .024, v - z0 - .1, .002, w());
  // Unten zerschrammt: Schuhspitzen und Stuhlbeine, blankes Holz in kurzen Zügen.
  const kratzer = lack(b, 0x9c7650, .8); for (let i = 0; i < 70; i++) { const tief = b.zufall() ** 1.7, n = b.kasten(kratzer, l + .03 + (r - l - .06) * b.zufall(), .02 + .3 * tief, v + (tief < .37 ? .0212 : tief < .75 ? .0003 : -.0255), .012 + .07 * b.zufall(), .0012 + .003 * b.zufall(), .0008); n.rotation.z = (b.zufall() - .5) * .9; }
}
/** Bündel getrockneter Kräuter, kopfüber an der Schnur, Aufhängung auf `y`. */
export function kraeuter(b: Stubenbau, x: number, y: number, z: number, farbe: number, voll?: number) {
  const kraut = lack(b, farbe, .95), hanf = lack(b, 0xa08a62, .95);
  b.walze(hanf, x, y - .04, z, .0025, .0025, .08, 6); b.walze(hanf, x, y - .09, z, .014, .012, .02, 10);
  // `voll`: dichtes Bund dieser Länge, feine Stängel mit Blättern und trockenen Blüten bis unten.
  if (voll) for (let i = 0; i < 30; i++) {
    const w = b.zufall() * 6.28, r = voll * (.05 + .2 * Math.sqrt(b.zufall())), l = voll * (.62 + .38 * b.zufall()), c = Math.cos(w), s = Math.sin(w), ort = (t: number): Punkt => [x + r * c * t ** 1.5, y - .09 - l * t, z + r * s * t ** 1.5];
    bogen(b, i % 3 ? kraut : hanf, .0016, [ort(0), ort(.5), ort(1)]);
    for (let k = 0; k < 5; k++) { const [a, h, e] = ort(.42 + .58 * b.zufall()), n = b.teil(k ? kraut : hanf, new THREE.OctahedronGeometry(.007 + .008 * b.zufall(), 0), a + .02 * (b.zufall() - .5), h, e + .02 * (b.zufall() - .5)); n.scale.set(.5, 1.6, .5); n.rotation.set(b.zufall() * 2 - 1, 0, b.zufall() * 2 - 1); }
  }
  else for (let i = 0; i < 14; i++) {
    const w = b.zufall() * 6.28, r = .02 + .05 * b.zufall(), l = .16 + .1 * b.zufall();
    bogen(b, kraut, .0025, [[x, y - .08, z], [x + r * .5 * Math.cos(w), y - .08 - l * .5, z + r * .5 * Math.sin(w)], [x + r * Math.cos(w), y - .08 - l, z + r * Math.sin(w)]]);
    b.teil(kraut, new THREE.IcosahedronGeometry(.012 + .01 * b.zufall(), 0), x + r * Math.cos(w), y - .08 - l * (.7 + .3 * b.zufall()), z + r * Math.sin(w));
  }
}
/** Strichliste in Fünferbündeln, Kohle auf Putz oder Kreide auf Holz bei z = 0. */
export function striche(b: Stubenbau, x: number, y: number, reihen: number[], farbe = 0x2a2622, gross = 1) {
  const kohle = lack(b, farbe, 1);
  for (const [r, n] of reihen.entries()) for (let i = 0; i < n; i++) {
    const g = Math.floor(i / 5), k = i % 5;
    const m = b.kasten(kohle, x + gross * (g * .15 + (k < 4 ? k * .024 : .036)), y - r * gross * .1 + (b.zufall() - .5) * .006, .0015, .005 * gross, gross * (k < 4 ? .066 : .115), .002);
    m.rotation.z = k < 4 ? (b.zufall() - .5) * .18 : 1.0;
  }
}
/** Blechkanister 20 l mit drei Griffen und Prägekreuz, Boden auf `y`. */
export function kanister(b: Stubenbau, x: number, y: number, z: number, dreh: number, farbe = 0x5a6147) {
  stelle(b, [x, y, z], dreh, () => {
    const blech = lack(b, farbe, .55, .25);
    b.kasten(blech, 0, .2, 0, .345, .4, .165, .03);
    for (const s of [-1, 1]) { for (const w of [-1, 1]) b.kasten(blech, 0, .2, s * .084, .34, .018, .008, .003).rotation.z = w * .8; }
    for (const s of [-1, 0, 1]) bogen(b, blech, .008, [[-.1, .395, s * .045], [-.09, .44, s * .045], [.05, .44, s * .045], [.06, .395, s * .045]]);
    b.walze(blech, .125, .42, 0, .028, .03, .05, 14).rotation.z = -.35;
  });
}
/** Trinkflasche aus Kunststoff, halb voll. */
export function flasche(b: Stubenbau, x: number, y: number, z: number) {
  b.walze(lack(b, 0x8fa6a8, .2), x, y + .07, z, .038, .038, .13, 14);
  const pet = lack(b, 0xb4ccd0, .16); pet.transparent = true; pet.opacity = .34; pet.depthWrite = false;
  b.walze(pet, x, y + .11, z, .042, .042, .22, 16); b.walze(pet, x, y + .245, z, .014, .042, .05, 16);
  b.walze(lack(b, 0x3f5f86, .5), x, y + .28, z, .015, .015, .02, 12);
}
/** Radkappe als Schale, Boden auf `y`. */
export function radkappe(b: Stubenbau, x: number, y: number, z: number, inhalt: number) {
  b.teil(lack(b, 0xa9a9a4, .35, .6), new THREE.LatheGeometry([[0, .004], [.07, .004], [.12, .022], [.17, .05], [.176, .056], [.168, .056], [.115, .03], [0, .012]].map(([r, h]) => new THREE.Vector2(r, h)), 32), x, y, z);
  for (let i = 0; i < 9; i++) b.teil(lack(b, inhalt, .8), new THREE.IcosahedronGeometry(.026 + .008 * b.zufall(), 1), x + .085 * Math.cos(i * 2.4) * Math.sqrt(i / 9), y + .042, z + .085 * Math.sin(i * 2.4) * Math.sqrt(i / 9));
}
/** Verkehrsschild rund, Rückseite nach unten: Oberkante auf `y` als Tischplatte. */
export function schildplatte(b: Stubenbau, x: number, y: number, z: number) {
  b.walze(lack(b, 0x9a3a30, .55, .2), x, y - .004, z, .3, .3, .006, 40); b.walze(lack(b, 0xc9c6bb, .55, .2), x, y - .001, z, .225, .225, .005, 40);
}
/** Speichenrad an der Wand, Achse nach vorn. */
export function laufrad(b: Stubenbau, x: number, y: number) {
  nagel(b, x + .04, y + .29, .07);
  const chrom = lack(b, 0x9b9b97, .4, .6), gummi = lack(b, 0x2a2a28, .85);
  b.teil(gummi, new THREE.TorusGeometry(.33, .017, 8, 48), x, y, .05); b.teil(chrom, new THREE.TorusGeometry(.308, .009, 6, 48), x, y, .05);
  b.walze(chrom, x, y, .05, .013, .013, .055, 12).rotation.x = Math.PI / 2;
  for (let i = 0; i < 24; i++) { const w = i / 24 * Math.PI * 2, v = w + (i % 2 ? .25 : -.25); bogen(b, chrom, .0014, [[x + .02 * Math.cos(v), y + .02 * Math.sin(v), .05 + (i % 4 < 2 ? .03 : -.03)], [x + .3 * Math.cos(w), y + .3 * Math.sin(w), .05]]); }
}
/** Angelruten schräg auf zwei Nägeln. */
export function angeln(b: Stubenbau, x: number, y: number, n: number) {
  for (let i = 0; i < n; i++) {
    const v = i * .09;
    bogen(b, lack(b, [0x7a6238, 0x5a4630, 0x86754e][i % 3]!, .6), .007, [[x - .75, y - v - .02, .03], [x, y - v + .015, .035], [x + .85, y - v - .015, .03]]);
    b.walze(lack(b, 0x2f3030, .4, .4), x - .5, y - v - .045, .05, .028, .028, .035, 16).rotation.x = Math.PI / 2;
  }
  for (const s of [-.4, .4]) for (let i = 0; i < n; i++) b.walze(b.eisen, x + s, y - i * .09 - .012, .03, .004, .004, .06, 6).rotation.x = Math.PI / 2;
}
/** Schlüssel an Nägeln. */
export function schluesselbrett(b: Stubenbau, x: number, y: number) {
  b.kasten(b.holz, x, y, .01, .5, .26, .02, .004, 0x8a765e);
  for (let r = 0; r < 2; r++) for (let i = 0; i < 6; i++) {
    if (b.zufall() < .2) continue;
    const a = x - .2 + i * .08, h = y + .08 - r * .12, m = i % 2 ? b.messing : b.eisen;
    b.walze(b.eisen, a, h, .03, .003, .003, .03, 6).rotation.x = Math.PI / 2;
    b.teil(m, new THREE.TorusGeometry(.012, .003, 6, 16), a, h - .012, .034); b.kasten(m, a, h - .048, .034, .006, .05, .004); b.kasten(m, a + .007, h - .066, .034, .012, .01, .003);
  }
}
/** Zugenähte Säcke, liegend gestapelt. `y` ist die Mitte der Lage. */
export function sack(b: Stubenbau, x: number, y: number, z: number, farbe: number, dreh = 0) {
  const jute = tuch(b, farbe, 'leinen', 2.4);
  stelle(b, [x, y, z], dreh, () => { huelle(b, jute, [0, 0, 0], [.33, .1, .2], true); for (const s of [-1, 1]) b.kasten(lack(b, 0x6a5c44, .95), s * .3, .012, 0, .006, .012, .3, .002); });
}
/** Schultertrage zum Wasserholen, an zwei Haken. */
export function trage(b: Stubenbau, x: number, y: number) {
  for (const s of [-1, 1]) bogen(b, b.eisen, .005, [[x + s * .22, y - .02, .004], [x + s * .22, y - .021, .06], [x + s * .22, y + .03, .095]]);
  bogen(b, b.holz, .024, [[x - .5, y - .05, .05], [x - .22, y + .01, .06], [x, y + .03, .09], [x + .22, y + .01, .06], [x + .5, y - .05, .05]]);
  for (const s of [-1, 1]) { bogen(b, lack(b, 0xa08a62, .95), .005, [[x + s * .46, y - .02, .05], [x + s * .465, y - .25, .045], [x + s * .46, y - .48, .05]]); bogen(b, b.eisen, .005, [[x + s * .46, y - .48, .05], [x + s * .49, y - .52, .05], [x + s * .46, y - .55, .05], [x + s * .44, y - .52, .05]]); }
}
/** Stellt aufrecht Gebautes schräg an die Wand bei z = 0; der Fuß steht um `weg` vor ihr. */
export function lehne(b: Stubenbau, x: number, weg: number, hoch: number, tu: () => void, seit = 0) {
  const ab = b.gruppe.children.length; tu();
  const lage = new THREE.Matrix4().makeTranslation(x, 0, weg).multiply(new THREE.Matrix4().makeRotationZ(seit)).multiply(new THREE.Matrix4().makeRotationX(-Math.asin(Math.min(.9, (weg - .03) / hoch))));
  const teile = b.gruppe.children.slice(ab), tief = new THREE.Box3(); for (const teil of teile) { teil.applyMatrix4(lage); tief.expandByObject(teil, true); }
  for (const teil of teile) teil.position.y -= tief.min.y;
}
/** Stielgeräte, aufrecht um den Ursprung, Fuß auf 0. Besen und Hacke: `reisigbesen`, `haue`. */
export function geraet(b: Stubenbau, art: 'rechen' | 'gabel' | 'schaufel' | 'ruder' | 'stock') {
  const holz = lack(b, 0x8d7452, .75), stiel = (von: number, bis: number, r = .015) => b.walze(holz, 0, (von + bis) / 2, 0, r * .92, r, bis - von, 12);
  if (art === 'rechen') { stiel(0, 1.62); b.kasten(b.holz, 0, 1.62, 0, .62, .035, .035, .004, 0xb49a78); for (let i = 0; i < 11; i++) b.walze(holz, -.28 + i * .056, 1.62, .045, .005, .006, .09, 7).rotation.x = Math.PI / 2; }
  if (art === 'gabel') { stiel(0, 1.3); b.walze(b.eisen, 0, 1.32, 0, .017, .018, .1, 12); for (const s of [-1, 0, 1]) bogen(b, b.eisen, .0055, [[0, 1.35, 0], [s * .075, 1.42, .012], [s * .095, 1.56, .03], [s * .088, 1.7, .015]]); }
  if (art === 'schaufel') { stiel(.26, 1.45); b.teil(b.eisen, bahn(12, 10, (u, v) => { const t = 2 * u - 1, w = .12 * (v < .3 ? Math.sqrt(1 - (1 - v / .3) ** 2 * .9) : 1); return [t * w, v * .3, .025 * t * t + .012 * Math.sin(v * 3)]; }), 0, 0, 0); b.eisen.side = THREE.DoubleSide; b.walze(b.eisen, 0, .32, .008, .018, .022, .12, 12); }
  if (art === 'ruder') { stiel(.5, 1.95, .02); b.teil(holz, new THREE.SphereGeometry(1, 16, 14).scale(.065, .3, .014), 0, .3, 0); b.walze(holz, 0, 1.97, 0, .024, .024, .08, 12); }
  if (art === 'stock') { stiel(.02, .86, .012); b.walze(b.eisen, 0, .012, 0, .009, .006, .024, 10); bogen(b, holz, .012, [[0, .85, 0], [.006, .9, 0], [.045, .935, 0], [.09, .915, 0], [.1, .87, 0]]); }
}
/** Konservendose mit Papieretikett, Boden auf `y`. */
export function dose(b: Stubenbau, x: number, y: number, z: number, etikett: number) {
  b.walze(lack(b, 0x9a9a94, .4, .6), x, y + .055, z, .042, .042, .11, 18); b.walze(lack(b, etikett, .8), x, y + .055, z, .0425, .0425, .08, 18);
}
/** Gesteinsprobe, Auflage auf `y`, Halbmesser `r`. */
export function stein(b: Stubenbau, x: number, y: number, z: number, r: number, farbe: number, dreh = 0) {
  b.teil(lack(b, farbe, .95), new THREE.IcosahedronGeometry(r, 1).scale(1.2, .8, .9), x, y + r * .76, z).rotation.y = dreh;
}
const PECH = 0x15120f;
/** Pechspiegel in einem Eimer, dessen Boden auf `y` steht; auf Wunsch lehnt ein Pinsel darin. */
export function eimerpech(b: Stubenbau, x: number, y: number, z: number, { pinsel: mitPinsel = false }: { pinsel?: boolean } = {}) {
  b.walze(lack(b, PECH, .62), x, y + .19, z, .118, .118, .012, 24); if (mitPinsel) pinsel(b, x - .04, y + .17, z, -.2);
}
/** Eimerdeckel mit einem Klecks Pech, Auflage auf `y`. */
export function farbdeckel(b: Stubenbau, x: number, y: number, z: number) {
  b.walze(b.eisen, x, y + .008, z, .165, .165, .014, 32); b.walze(lack(b, PECH, .62), x + .01, y + .0165, z + .01, .07, .07, .003, 14);
}
/** Breiter Pinsel voll Pech, Borsten auf `y`, um `kipp` zur Seite gelehnt. */
export function pinsel(b: Stubenbau, x: number, y: number, z: number, kipp = 0) {
  const ab = b.gruppe.children.length; b.walze(b.holz, 0, .24, 0, .014, .018, .3, 12); b.kasten(b.eisen, 0, .085, 0, .07, .05, .028, .003); b.kasten(lack(b, PECH, .62), 0, .035, 0, .068, .07, .024, .004);
  for (const o of b.gruppe.children.slice(ab)) o.applyMatrix4(new THREE.Matrix4().makeRotationZ(kipp).setPosition(x, y, z));
}
/** Gespannte Hanfschnur durch die Punkte. */
export function schnur(b: Stubenbau, punkte: Punkt[]) { bogen(b, lack(b, 0xa08a62, .95), .003, punkte); }
/** Kreideumriss eines Geräts, das fehlt: Hier hing es. Wand bei z = 0. */
export function umriss(b: Stubenbau, x: number, y: number, art: 'saege' | 'beil' | 'sichel') {
  const form = { saege: [[-.28, .05], [.12, .09], [.2, .1], [.29, .03], [.25, -.08], [.15, -.07], [-.28, 0]], beil: [[-.02, -.24], [.015, -.24], [.02, .1], [.12, .07], [.13, .2], [.02, .18], [-.05, .17], [-.05, .1], [-.02, .1]], sichel: [[.02, -.2], [.05, -.2], [.05, -.05], [.16, .06], [.12, .2], [-.03, .25], [-.14, .2], [.02, .19], [.1, .1], [.02, -.04]] }[art];
  bogen(b, lack(b, 0xc9c3b2, 1), .0035, form.map(([a, c]): [number, number, number] => [x + a!, y + c!, .004]), true);
  b.walze(b.eisen, x, y + .13, .024, .004, .004, .05, 6).rotation.x = Math.PI / 2;
}
/** Brettertür, aufrecht um den Ursprung, Leisten zum Raum (+z). `schrift`: Pfeil und „heim“ ins Türblatt geritzt.
 * `nurBlatt`: nur die Bretter, Leisten und Beschlag setzt der Ort selbst; die Töne kommen aus der übergebenen Folge, damit sich im Raum sonst nichts verschiebt. */
export function brettertuer(b: Stubenbau, breit: number, hoch: number, farbe: number, schrift = false, nurBlatt?: () => number) {
  const n = Math.round(breit / .17), w = breit / n;
  for (let i = 0; i < n; i++) b.kasten(b.holz, -breit / 2 + (i + .5) * w, hoch / 2, 0, w - .003, hoch, .028, .002, nurBlatt ? new THREE.Color(farbe).multiplyScalar(.8 + .2 * nurBlatt()).getHex() : ton(b, farbe, .8));
  if (nurBlatt) return;
  for (const y of [.26, hoch - .3]) b.kasten(b.holz, 0, y, .026, breit - .04, .12, .024, .003, ton(b, farbe, .7));
  if (!schrift) { const l = Math.hypot(breit - .2, hoch - .68); b.kasten(b.holz, 0, (hoch - .04) / 2, .026, .11, l, .022, .003, ton(b, farbe, .7)).rotation.z = -Math.atan((breit - .2) / (hoch - .68)); }
  for (const y of [.26, hoch - .3]) { b.kasten(b.eisen, -breit / 2 + .19, y, .04, .34, .035, .005, .002); b.walze(b.eisen, -breit / 2 + .01, y, .04, .012, .012, .07, 10); }
  bogen(b, b.eisen, .007, [[breit / 2 - .08, hoch * .5 - .07, .014], [breit / 2 - .08, hoch * .5 - .05, .05], [breit / 2 - .08, hoch * .5 + .05, .05], [breit / 2 - .08, hoch * .5 + .07, .014]]);
  if (!schrift) return;
  const kerbe = lack(b, 0xd8bd92, .9), zug = (p: [number, number][], x: number, y: number, g: number) => bogen(b, kerbe, .0045, p.map(([a, c]): [number, number, number] => [x + a * g, y + c * g, .0145]));
  zug([[-.3, 0], [-.05, .012], [.3, 0]], 0, 1.33, 1); zug([[.17, .09], [.24, .05], [.31, 0]], 0, 1.33, 1); zug([[.17, -.1], [.25, -.045], [.31, 0]], 0, 1.33, 1);
  const buchstaben: [number, number][][][] = [[[[0, 1.7], [.02, .8], [0, 0]], [[.02, .7], [.3, 1], [.52, .75], [.55, 0]]], [[[.05, .5], [.55, .56], [.45, .95], [.12, .85], [.04, .35], [.25, 0], [.55, .16]]], [[[.1, .95], [.12, .5], [.1, 0]], [[.1, 1.3], [.12, 1.38]]], [[[0, 1], [.02, .5], [0, 0]], [[.02, .75], [.2, 1], [.36, .75], [.37, 0]], [[.38, .75], [.56, 1], [.74, .72], [.75, 0]]]];
  let x = -.23; for (const [i, bs] of buchstaben.entries()) { for (const strich of bs) zug(strich, x, 1.05, .1); x += [.085, .085, .045, .1][i]!; }
}
/** Loses Heu oder Stroh als geschlossener Körper, darauf liegen Halme. `grenze`: x von/bis, z von/bis; was darüber läuge, staut sich an der Wand. */
export function* heuhaufen(b: Stubenbau, x: number, z: number, rx: number, rz: number, hoch: number, grenze: [number, number, number, number],
  o: { mulde?: [number, number, number, number, number]; farbe?: number; halme?: number } = {}): Generator<void> {
  const [p1, p2, p3, p4] = Array.from({ length: 4 }, () => b.zufall() * 6.28) as [number, number, number, number], [x0, x1, z0, z1] = grenze;
  const klemm = (a: number, c: number): [number, number] => [Math.min(x1, Math.max(x0, a)), Math.min(z1, Math.max(z0, c))];
  const hoehe = (a: number, c: number) => {
    const u = (a - x) / rx, v = (c - z) / rz, w = Math.atan2(v, u), q = Math.min(1, Math.hypot(u, v) / (1 + .07 * Math.sin(3 * w + p1) + .04 * Math.sin(7 * w + p2)));
    let y = hoch * (1 - q ** 1.9) * (1 + .07 * Math.sin(5 * a + p3) * Math.sin(6 * c + p4) + .035 * Math.sin(17 * a + 3 * c) * Math.sin(15 * c - 4 * a));
    if (o.mulde) { const [mx, mz, mrx, mrz, t] = o.mulde, d = ((a - mx) / mrx) ** 2 + ((c - mz) / mrz) ** 2; y += t * (.22 * Math.exp(-((Math.sqrt(d) - 1.25) ** 2) / .06) * Math.min(1, y / .3) - Math.exp(-(d ** 1.6))); }
    return Math.max(.012 * (1 - q), y);
  };
  const g = bahn(110, 56, (u, v) => {
    const w = u * Math.PI * 2, unten = v < .08, r = unten ? v / .08 : 1 - (v - .08) / .92, rand = 1 + .07 * Math.sin(-3 * w + p1) + .04 * Math.sin(-7 * w + p2), [a, c] = klemm(x + rx * r * rand * Math.cos(w), z - rz * r * rand * Math.sin(w));
    // Umlauf gegen −z, damit die Flächen nach außen zeigen; der Winkel zählt deshalb hier rückwärts.
    return [a, unten ? 0 : hoehe(a, c) + (u > .003 && u < .997 && v < .97 ? .022 * (b.zufall() - .5) * Math.min(1, hoehe(a, c) / .1) : 0), c];
  });
  yield;
  const p = g.attributes.position!, farben = new Float32Array(p.count * 3), grund = new THREE.Color(o.farbe ?? 0x8f7a4c), f = new THREE.Color();
  for (let i = 0; i < p.count; i++) f.copy(grund).multiplyScalar(.3 + .3 * Math.min(1, p.getY(i) / .16) + .12 * Math.sin(23 * p.getX(i) + 9 * p.getY(i)) * Math.sin(27 * p.getZ(i) - 11 * p.getY(i)) + .16 * b.zufall() + .16 * p.getY(i) / hoch).toArray(farben, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(farben, 3));
  const heu = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .97, side: THREE.DoubleSide }); heu.userData.art = 'heu' satisfies Alterart; b.teil(heu, g, 0, 0, 0).name = 'Heu';
  const halme = new THREE.InstancedMesh(heuhalm(), new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: .97 }), o.halme ?? 3600), lage = new THREE.Matrix4();
  halme.name = 'Halme'; halme.receiveShadow = true;
  const hell = grund.clone().lerp(new THREE.Color(0xe6cf92), .75), dunkel = grund.clone().multiplyScalar(.5), n = new THREE.Vector3(), t = new THREE.Vector3(), q = new THREE.Vector3(), ort = new THREE.Vector3(), ende = new THREE.Vector3();
  let i = 0;
  for (let versuch = 0; versuch < 6 * halme.count && i < halme.count; versuch++) {
    if (versuch % 700 === 0) yield;
    const w = b.zufall() * 6.283, r = Math.sqrt(b.zufall()) * .99, a = x + rx * r * Math.cos(w), c = z + rz * r * Math.sin(w);
    if (a < x0 + .02 || a > x1 - .02 || c < z0 + .02 || c > z1 - .02) continue;
    const y = hoehe(a, c); if (y < .02) continue;
    n.set(hoehe(a - .02, c) - hoehe(a + .02, c), .04, hoehe(a, c - .02) - hoehe(a, c + .02)).normalize();
    t.set(Math.cos(6.283 * b.zufall()), 0, Math.sin(6.283 * b.zufall())).addScaledVector(n, -t.dot(n)).normalize(); q.crossVectors(n, t);
    const lang = .07 + .15 * b.zufall(), dick = .003 + .005 * b.zufall(), ab = .012 + .034 * b.zufall() ** 2;
    ort.set(a, y - .004, c); ende.copy(ort).addScaledVector(t, lang).addScaledVector(n, ab);
    if (ende.y < .004 || ende.x < x0 || ende.x > x1 || ende.z < z0 || ende.z > z1 || ende.y < hoehe(ende.x, ende.z) - .03) continue;
    lage.makeBasis(t.clone().multiplyScalar(lang), q.clone().multiplyScalar(dick), n.clone().multiplyScalar(ab)).setPosition(ort);
    halme.setMatrixAt(i, lage); halme.setColorAt(i++, f.copy(dunkel).lerp(hell, b.zufall() ** 1.4));
  }
  halme.count = i; b.gruppe.add(halme);
}
/** Verstreute Halme auf dem Boden. */
export function streu(b: Stubenbau, [x0, x1, z0, z1]: [number, number, number, number], zahl: number, farbe = 0xb39c63) {
  const halme = new THREE.InstancedMesh(heuhalm(), new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: .97 }), zahl), lage = new THREE.Object3D(), f = new THREE.Color(farbe);
  halme.name = 'Streu'; halme.receiveShadow = true;
  for (let i = 0; i < zahl; i++) {
    const lang = .05 + .12 * b.zufall(); lage.position.set(x0 + (x1 - x0) * b.zufall(), .001, z0 + (z1 - z0) * b.zufall()); lage.rotation.set(-Math.PI / 2, 0, b.zufall() * 6.283); lage.scale.set(lang, .003 + .003 * b.zufall(), .006); lage.updateMatrix();
    halme.setMatrixAt(i, lage.matrix); halme.setColorAt(i, f.clone().multiplyScalar(.55 + .6 * b.zufall()));
  }
  b.gruppe.add(halme);
}
/** Pressheu der Editorbühne (D1608): drei Kleinballen, Mitte des Stapels auf x/z. */
export function pressheu(b: Stubenbau, x: number, z: number) {
  const { kern, garn, halme } = heustapel(), dx = x + 1.07, dz = z - 1.88, stroh = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .97 });
  for (const l of BALLEN) { b.teil(stroh, kern.clone(), l.x + dx, l.y, l.z + dz).rotation.y = l.winkel; b.teil(lack(b, 0xa08a62, .95), garn.clone(), l.x + dx, l.y, l.z + dz).rotation.y = l.winkel; }
  // Zwei von sieben Halmen genügen neben der übrigen Scheune.
  const lage = new THREE.Matrix4(); let n = 0; for (let i = 0; i < halme.count; i++) if (i % 7 < 2) { halme.getMatrixAt(i, lage); halme.setMatrixAt(n++, lage); } halme.count = n;
  kern.dispose(); garn.dispose(); halme.name = 'Halme'; halme.position.set(dx, 0, dz); halme.receiveShadow = true; b.gruppe.add(halme);
}
/** Zufluchten: Die Flamme ist 7 cm hoch, ein dünner Draht davor wirft keinen Schlagschatten. Dazu der Rückwurf von Boden und Wänden ohne eigenen Schatten, wie im Torfstadel. */
export function weich(b: Stubenbau, ab: number, x: number, y: number, z: number, staerke: number, klar = false, zusatz = true, rundum = false) {
  // Tank, Haube und Draht werfen keinen Schatten: Eine Flamme als Punkt zöge daraus einen harten schwarzen Kreis auf Boden und Decke. In Wahrheit streuen Glas und Haube das Licht dorthin. Vereinfachung.
  for (const o of b.gruppe.children.slice(ab)) if (o instanceof THREE.PointLight) { o.shadow.intensity = .8; o.shadow.camera.near = .2; o.shadow.radius = 5; }
  if (zusatz) for (const [dx, dy, dz, teil] of klar ? [[.1, -.1, -1, .56], [.1, -.25, 1.9, .38]] as const : [[.35, -.45, 1.3, .7]] as const) { const licht = new THREE.PointLight(0xffa860, LATERNE.candela * staerke * teil, klar ? 4 : 0, 2); licht.position.set(x + dx, y + dy, z + dz); b.gruppe.add(licht); }
  // Heller Kern im verrußten Glas und ein schwacher Hof im Dunst des Raums, immer zum Auge gedreht.
  for (const [breit, hoch, hell, vor] of [[.13, .17, .95, .02], [.62, .62, klar ? .1 : .3, .1]] as const) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: schein(), color: new THREE.Color(0xffb45c).multiplyScalar(hell), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false, fog: false }));
    s.raycast = () => {}; s.scale.set(breit, hoch, 1); s.position.set(x, y + .185, z + (rundum ? 0 : vor)); b.gruppe.add(s);
    // Wer um die Laterne herumgeht: Der Schein rückt je Bild zum Auge, sonst stünde sie von hinten schwarz vor ihrem eigenen Hof.
    if (rundum) s.onBeforeRender = (_r, _s, auge) => { s.updateMatrixWorld(); const m = s.matrixWorld.elements, a = auge.matrixWorld.elements, d = [a[12]! - m[12]!, a[13]! - m[13]!, a[14]! - m[14]!], l = Math.hypot(...d) || 1; for (let i = 0; i < 3; i++) m[12 + i]! += d[i]! / l * vor; };
  }
}
/** Runder Verlauf, weiß auf schwarz. */
export function schein(): THREE.DataTexture {
  const n = 64, d = new Uint8Array(n * n * 4);
  for (let i = 0; i < n * n; i++) { const r = Math.min(1, Math.hypot((i % n + .5) / n - .5, (Math.floor(i / n) + .5) / n - .5) * 2), v = 255 * (1 - r) ** 2.4; d.set([v, v, v, 255], i * 4); }
  const t = new THREE.DataTexture(d, n, n); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}
/** Laterne ohne Becher an einem Draht, Fuß auf `y`, Haken bei `oben`. */
export function haengelaterne(b: Stubenbau, x: number, y: number, z: number, oben: number, staerke = .4, { farbe, mass = 1, glut = .16, klar = false, schatten = true, zusatz = true, seg = 32, rundum = false }: { /** Blech und Schein leuchten aus jeder Richtung gleich, nicht nur zur Tür hin. */ rundum?: boolean; /** Wirft die Flamme Schatten? Im langen Saal nur die vorderste (D1801). */ schatten?: boolean; /** Zusatzlichter für das gestreute Licht. */ zusatz?: boolean; /** Ecken je Umlauf des Gehäuses, weniger in der Ferne. */ seg?: number; /** Gehäuse lesbar statt Umriss, Kette statt Draht; das gestreute Licht geht in den Raum dahinter. */ klar?: boolean; farbe?: number; /** Größe; 1 = 34 cm hoch. */ mass?: number; /** Wie dicht das verrußte Glas leuchtet. */ glut?: number } = {}) {
  const ab = b.gruppe.children.length, blech = new THREE.MeshBasicMaterial({ color: farbe === undefined ? 0x1b1410 : 0x2c1d13 }); laterneUndBecher(b, false, undefined, seg);
  // Verrußtes Blech im Gegenlicht als Umriss: Drei Zentimeter neben der Flamme überstrahlt sonst jede Farbe.
  for (const o of b.gruppe.children.slice(ab)) if (o instanceof THREE.Mesh && o.material instanceof THREE.MeshStandardMaterial) o.material = blech;
  for (const o of b.gruppe.children.slice(ab)) {
    if (glut !== .16 && o instanceof THREE.Mesh && o.material instanceof THREE.MeshBasicMaterial && o.material.transparent) o.material.opacity = glut;
    if (mass !== 1) { o.applyMatrix4(new THREE.Matrix4().makeTranslation(.797, -.40, -.825)); o.applyMatrix4(new THREE.Matrix4().makeScale(mass, mass, mass)); o.applyMatrix4(new THREE.Matrix4().makeTranslation(x, y, z)); }
    else o.applyMatrix4(new THREE.Matrix4().makeTranslation(x + .797, y - .40, z - .825));
  }
  if (klar) {
    // Schein der Flamme auf dem eigenen Blech, je Ecke gerechnet: innen und an den Bügeln hell, außen nur der Raum.
    const licht = new THREE.Vector3(x, y + .185 * mass, z), p = new THREE.Vector3(), q = new THREE.Vector3(), nm = new THREE.Matrix3(), warm = new THREE.Color(0xff9a48), m = new THREE.MeshBasicMaterial({ vertexColors: true });
    for (const o of b.gruppe.children.slice(ab)) if (o instanceof THREE.Mesh && o.material === blech) {
      o.updateMatrix(); nm.getNormalMatrix(o.matrix); const g = o.geometry as THREE.BufferGeometry, n = g.attributes.normal!, f = new Float32Array(n.count * 3);
      for (let i = 0; i < n.count; i++) { p.fromBufferAttribute(g.attributes.position!, i).applyMatrix4(o.matrix); q.fromBufferAttribute(n, i).applyMatrix3(nm).normalize(); const weg = licht.clone().sub(p), d = weg.length(), ein = Math.max(0, q.dot(weg) / d), s = .0019 * (ein + .1) / Math.max(.004, d * d) + .02 * (rundum ? Math.hypot(q.x, q.z) : Math.max(0, q.z)) + .02 * Math.max(0, q.y); f.set([.012 + warm.r * s, .008 + warm.g * s, .006 + warm.b * s], i * 3); }
      g.setAttribute('color', new THREE.BufferAttribute(f, 3)); o.material = m;
    }
    const von = y + .38 * mass, n = Math.round((oben - von) / .034); for (let i = 0; i < n; i++) { const k = b.teil(b.eisen, new THREE.TorusGeometry(.017, .0036, seg < 20 ? 3 : 5, seg < 20 ? 6 : 10), x, von + (i + .5) * (oben - von) / n, z - .032 * mass); k.scale.y = 1.35; k.rotation.y = i % 2 * Math.PI / 2 + .3; k.userData.draht = true; }
  }
  else bogen(b, b.eisen, .0022, [[x, y + .38 * mass, z - .032 * mass], [x + .006, y + (mass === 1 ? .41 : .38 * mass + .02), z - .03], [x, oben - .03, z - .03]]);
  bogen(b, b.eisen, .005, [[x, oben, z - .03], [x, oben - .03, z - .03], [x + .014, oben - .045, z - .03], [x + .022, oben - .025, z - .03]]);
  const docht = y + .185 * (mass - 1); flamme(b, x, docht, z, staerke, schatten); weich(b, ab, x, docht, z, staerke, klar, zusatz, rundum);
  if (farbe !== undefined) for (const o of b.gruppe.children.slice(ab)) if (o instanceof THREE.PointLight) o.color.set(farbe);
  for (const o of b.gruppe.children.slice(ab)) o.userData.lot = [x, oben, z];
}
/** Scheitholz im Sechseckverband auf zwei Kanthölzern, Stirnseiten nach vorn. x von links, `reihen` hoch, Rücken bei z − tief / 2. */
export function scheitholz(b: Stubenbau, x: number, z: number, lang: number, reihen: number, tief = .32, { fehlt = 0 }: { /** So viele Scheite sind oben rechts schon verheizt. */ fehlt?: number } = {}) {
  for (const s of [-1, 1]) b.kasten(b.holz, x + lang / 2, .02, z + s * tief * .3, lang, .04, .05, .003, 0x8d7861);
  for (const s of [-1, 1]) for (const t of [-1, 1]) b.kasten(b.holz, x + lang / 2 + s * (lang / 2 + .03), (reihen * .085 + .14) / 2, z + t * tief * .3, .045, reihen * .085 + .14, .045, .003, 0x9a856d);
  for (let r = 0; r < reihen; r++) for (let i = 0; i < Math.floor(lang / .1) - r % 2 - (r === reihen - 1 ? fehlt : 0); i++) {
    const a = x + .05 + (r % 2) * .05 + i * .1, y = .085 + r * .085, n = 3 + Math.floor(b.zufall() * 4), dreh = b.zufall() * 6.28, dick = .051 + .006 * b.zufall(), kurz = tief - .03 * b.zufall();
    for (const [mat, rr, l, f] of [[b.holz, dick, kurz, 0x6d5844], [b.holz, dick * .9, kurz + .006, 0xdcc29a]] as const) { const m = b.walze(mat, a, y, z, rr, rr, l, n); m.rotation.set(Math.PI / 2, dreh, 0); m.userData.ton = ton(b, f, .8); }
  }
}
/** Kachelofen über Eck, Feuertür nach vorn. Er zieht: Glut hinter dem Rost. */
export function kachelofen(b: Stubenbau, x: number, z: number, hoch: number) {
  russ(b, x + .1, .5, z + .46, .8);
  const stein = lack(b, 0x8a8378, .9), kachel = [0x5d7258, 0x657a5e, 0x566a55].map(f => lack(b, f, .32)), fuge = lack(b, 0x4a453d, .95), fries = lack(b, 0x4c5f4a, .35);
  b.kasten(stein, x, .1, z, .96, .2, .96, .012);
  const mantelstueck = (mass: number, y0: number, reihen: number, tuer: boolean) => {
    const n = Math.round(mass / .21), w = mass / n; b.kasten(fuge, x, y0 + reihen * w / 2, z, mass - .02, reihen * w, mass - .02);
    for (let r = 0; r < reihen; r++) for (let i = 0; i < n; i++) {
      const u = -mass / 2 + (i + .5) * w, y = y0 + (r + .5) * w; if (!(tuer && r === 1 && (i === 1 || i === 2))) b.kasten(kachel[Math.floor(b.zufall() * 3)]!, x + u, y, z + mass / 2 - .004, w - .006, w - .006, .024, .008);
      for (const s of [-1, 1]) b.kasten(kachel[Math.floor(b.zufall() * 3)]!, x + s * (mass / 2 - .004), y, z + u, .024, w - .006, w - .006, .008);
    }
    return y0 + reihen * w;
  };
  let y = mantelstueck(.84, .2, 4, true); b.kasten(fries, x, y + .025, z, .94, .05, .94, .014);
  y = mantelstueck(.63, y + .05, 4, false); b.kasten(fries, x, y + .025, z, .72, .05, .72, .014);
  b.kasten(b.putz, x - .08, (y + .05 + hoch) / 2, z + .02, .3, hoch - y - .05, .26, 0, 0xb8ae9c);
  // Feuertür: Rahmen, Rost, dahinter die Glut.
  const guss = lack(b, 0x2f2c29, .7, .4), glut = new THREE.MeshBasicMaterial({ color: 0xff8a3c, toneMapped: false }), v = z + .42;
  b.teil(glut, new THREE.PlaneGeometry(.3, .15), x, .515, v - .002).castShadow = false;
  for (const s of [-1, 1]) { b.kasten(guss, x + s * .18, .515, v + .008, .06, .21, .03, .004); b.kasten(guss, x, .515 + s * .09, v + .008, .42, .035, .03, .004); }
  for (let i = 0; i < 6; i++) b.kasten(guss, x - .125 + i * .05, .515, v + .008, .014, .15, .018, .003);
  const licht = new THREE.PointLight(0xff8f45, 5, 0, 2), rueckwurf = new THREE.PointLight(0xffa060, 3.2, 0, 2); licht.position.set(x + .1, .5, z + .82); rueckwurf.position.set(x + 1.25, 1.1, z + 1.7); b.gruppe.add(licht, rueckwurf);
}
/** Emailtasse, Boden auf `y`. `mass`: Verhältnis zum Stammstück (8 cm hoch). Ohne `henkel` ist er abgebrochen. */
export function tasse(b: Stubenbau, x: number, y: number, z: number, farbe: number, dreh = 0, { mass = 1, henkel = true, hoch = 1 }: { mass?: number; henkel?: boolean; hoch?: number } = {}) {
  const email = lack(b, farbe, .38, .1);
  b.teil(email, new THREE.LatheGeometry([[0, .003], [.034, .003], [.04, .01], [.043, .08], [.039, .08], [.036, .012], [0, .01]].map(([r, h]) => new THREE.Vector2(r! * mass, h! * mass * hoch)), 22), x, y, z);
  const c = Math.cos(dreh) * mass, s = Math.sin(dreh) * mass; if (henkel) bogen(b, email, .0045, [[.04, .066], [.066, .064], [.066, .034], [.038, .024]].map(([r, h]): Punkt => [x + r! * c, y + h! * mass * hoch, z + r! * s]));
}
/** Tisch aus Brettern um den Ursprung, Oberkante auf `hoch`. */
export function brettertisch(b: Stubenbau, lang: number, tief: number, hoch = .74, farbe = 0xc0a888) {
  const n = Math.round(tief / .16), w = tief / n;
  for (let i = 0; i < n; i++) b.kasten(b.holz, 0, hoch - .017, -tief / 2 + (i + .5) * w, lang, .034, w - .002, .003, ton(b, farbe, .8)).name = 'Tischplatte';
  for (const s of [-1, 1]) { b.kasten(b.holz, 0, hoch - .08, s * (tief / 2 - .07), lang - .16, .09, .026, .002, ton(b, farbe)); for (const t of [-1, 1]) b.kasten(b.holz, t * (lang / 2 - .08), (hoch - .034) / 2, s * (tief / 2 - .07), .065, hoch - .034, .065, .004, ton(b, farbe)); }
}
/** Sitzbank um den Ursprung, 44 cm hoch. */
export function holzbank(b: Stubenbau, lang: number, farbe = 0xb39b7c) {
  for (const s of [-1, 1]) b.kasten(b.holz, 0, .42, s * .075, lang, .04, .147, .004, ton(b, farbe, .8));
  for (const s of [-1, 1]) b.kasten(b.holz, s * (lang / 2 - .15), .2, 0, .045, .4, .27, .004, ton(b, farbe)); b.kasten(b.holz, 0, .16, 0, lang - .3, .07, .03, .003, ton(b, farbe));
}
/** Pritsche aus Brettern um den Ursprung, Kopf bei −x, 1,9 × 0,74 m. `zustand`: frei (Decke gefaltet), glatt, zerwühlt. */
export function liege(b: Stubenbau, decke: Decke, zustand: 'frei' | 'glatt' | 'zerwuehlt') {
  for (const s of [-1, 1]) { b.kasten(b.holz, 0, .27, s * .35, 1.9, .11, .035, .003, ton(b, 0xb79f80)); b.kasten(b.holz, s * .93, .27, 0, .035, .11, .665, .003, ton(b, 0xb79f80)); for (const t of [-1, 1]) b.kasten(b.holz, t * .89, .107, s * .3, .06, .214, .06, .003, ton(b, 0xa28b6e)); }
  for (let i = 0; i < 9; i++) b.kasten(b.holz, -.84 + i * .21, .334, 0, .17, .018, .73, .002, ton(b, 0xc4ad8c));
  weichlage(b, tuch(b, 0xa3957a, 'leinen', 1.7), 0, .383, 0, 1.84, .08, .68, .012, .09);
  huelle(b, tuch(b, 0xc2b8a2, 'leinen'), [-.7, .475, 0], [.17, .06, .27], true, [36, 12]);
  if (zustand === 'frei') { mitSaat(b, decke.saat, () => faltdecke(b, tuch(b, verschossen(decke.farbe, decke.abnutzung), decke.gewebe ?? 'wollkoeper', 2.2, decke.muster ?? 0), .6, .424, .02, .42, .5)); return; }
  const wild = zustand === 'zerwuehlt';
  wolldecke(b, { von: wild ? -.05 : -.4, bis: .9, halb: .37, quer: 1.02, auf: .428, kante: .426, wild }, decke);
}
/** Reisigbesen, Spitzen auf 0: gebogene Ruten in einem Netz, drei Weidenringe, krummer Stiel. */
export function reisigbesen(b: Stubenbau) {
  const n = 150, pos: number[] = [], farbe: number[] = [], f = new THREE.Color(), w = () => b.zufall();
  for (let i = 0; i < n; i++) {
    const a = i * 2.4, r = Math.sqrt((i + .5) / n), unten = .02 + .1 * w() ** 2, x = r * Math.cos(a), z = r * Math.sin(a), wirr = (w() - .5) * .08;
    const bahnen = [[.034 * x, .8 - .05 * w(), .03 * z], [.05 * x, .56, .042 * z], [.17 * x + wirr * .5, .3, .07 * z], [.29 * x + wirr, unten, .09 * z + wirr * .4]] as const;
    f.set([0x6b4f33, 0x523b26, 0x7d5f3e][i % 3]!).multiplyScalar(.6 + .6 * w());
    const ecke = (k: number, s: number) => { const d = [.003, .003, .0024, .0009][k]!, c = s * 2.094 + a; return [bahnen[k]![0] + d * Math.cos(c), bahnen[k]![1], bahnen[k]![2] + d * Math.sin(c)]; };
    for (let k = 0; k < 3; k++) for (let s = 0; s < 3; s++) for (const [q, t] of [[k, s], [k, s + 1], [k + 1, s], [k + 1, s], [k, s + 1], [k + 1, s + 1]] as const) { pos.push(...ecke(q, t)); farbe.push(f.r, f.g, f.b); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(farbe, 3)); g.computeVertexNormals();
  b.teil(lack(b, 0xffffff, .97), g, 0, 0, 0).name = 'Reisig';
  const weide = lack(b, 0x9a7c52, .9); for (const [y, r] of [[.74, .037], [.66, .042], [.55, .05]] as const) for (const d of [0, .013]) bogen(b, weide, .0065, Array.from({ length: 8 }, (_, i): [number, number, number] => [r * Math.cos(i * .785), y + d + .004 * Math.sin(i * 2), r * .86 * Math.sin(i * .785)]), true);
  bogen(b, lack(b, 0x86694a, .85), .0185, [[0, .5, 0], [.006, .9, .004], [-.008, 1.35, -.004], [.004, 2, 0]]);
}
/** Hacke mit breitem Blatt, Blatt am Boden. */
export function haue(b: Stubenbau) {
  bogen(b, lack(b, 0x86694a, .85), .018, [[0, .04, 0], [-.006, .45, .003], [.007, .9, 0], [0, 1.41, 0]]);
  b.walze(b.eisen, 0, 1.41, 0, .034, .03, .012, 12);
  b.walze(b.eisen, 0, .07, 0, .023, .025, .07, 12); b.kasten(b.eisen, 0, .05, .045, .3, .008, .1, .002).rotation.x = .75;
}
/** Wasserkessel mit Tülle und Bügel, Boden auf `y`. Ruß unten. */
export function kessel(b: Stubenbau, x: number, y: number, z: number, dreh: number, farbe = 0x6a5f52) {
  const blech = lack(b, farbe, .44, .6), draht = lack(b, 0x3a3530, .6, .5);
  stelle(b, [x, y, z], dreh, () => {
    b.teil(blech, new THREE.LatheGeometry([[0, .002], [.098, .002], [.106, .008], [.106, .016], [.101, .02], [.1, .192], [.106, .196], [.106, .204], [.098, .208], [.07, .222], [.03, .232], [0, .234]].map(([r, h]) => new THREE.Vector2(r, h)), 26), 0, 0, 0);
    b.walze(draht, 0, .243, 0, .013, .01, .022, 12); bogen(b, blech, .0125, [[.095, .06, 0], [.125, .085, 0], [.132, .15, 0], [.15, .2, 0]]);
    bogen(b, draht, .004, [[-.1, .185, 0], [-.095, .245, 0], [0, .3, 0], [.095, .245, 0], [.1, .185, 0]]);
  });
}
/** Schutzhelm, Rand auf `y`. */
export function helm(b: Stubenbau, x: number, y: number, z: number, farbe: number, dreh = 0) {
  stelle(b, [x, y, z], dreh, () => {
    const schale = lack(b, farbe, .55); b.teil(schale, new THREE.SphereGeometry(1, 26, 12, 0, Math.PI * 2, 0, Math.PI / 2).scale(.115, .13, .14), 0, .012, 0); schale.side = THREE.DoubleSide;
    b.walze(schale, 0, .008, .014, .128, .132, .012, 28).scale.z = 1.22; for (const s of [-1, 0, 1]) b.teil(schale, new THREE.TorusGeometry(.13, .006, 6, 20, Math.PI * .8).rotateZ(Math.PI * .1).rotateY(Math.PI / 2).scale(1, 1, 1.04), s * .03, .016, 0);
  });
}
/** Stellhebel mit Drahtzügen, um den Ursprung, Bedienseite +z. Zwei Hebel stehen umgelegt. */
export function hebelbank(b: Stubenbau, zahl: number) {
  const L = zahl * .15 + .12, guss = lack(b, 0x363b38, .6, .45), blank = lack(b, 0x9a9a94, .35, .7);
  b.kasten(guss, 0, .05, 0, L, .1, .42, .01); b.kasten(guss, 0, .36, 0, L, .05, .34, .01); for (const s of [-1, 1]) b.kasten(guss, s * (L / 2 - .03), .21, 0, .05, .3, .32, .008);
  for (let i = 0; i < zahl; i++) {
    const x = -L / 2 + .135 + i * .15, um = i === 1 || i === 4; b.teil(guss, new THREE.CylinderGeometry(.2, .2, .03, 28, 1, false, 0, Math.PI).rotateZ(Math.PI / 2), x, .385, 0).rotation.x = Math.PI;
    const ab = b.gruppe.children.length; b.kasten(blank, 0, .42, 0, .016, .84, .036, .004); b.walze(blank, 0, .88, 0, .013, .013, .1, 12); b.walze(lack(b, [0xa23a2c, 0xa23a2c, 0x34567c, 0x34567c, 0xc9c6bb, 0xa23a2c][i % 6]!, .45), 0, .72, 0, .021, .021, .2, 14);
    const lage = new THREE.Matrix4().makeRotationX(um ? .62 : -.3).setPosition(x, .38, 0); for (const o of b.gruppe.children.slice(ab)) o.applyMatrix4(lage);
    b.kasten(lack(b, 0xd6d1c2, .4), x, .345, .182, .06, .05, .005, .002); b.kasten(lack(b, 0x25262a, .7), x, .345, .1855, i % 2 ? .008 : .026, .028, .002);
  }
}
/** Gleistafel: weiße Gleise auf dunklem Blech, Wand bei z = 0. */
export function gleistafel(b: Stubenbau, x: number, y: number) {
  const linie = lack(b, 0xc9c6bb, .6), rot = lack(b, 0xa23a2c, .5); b.kasten(lack(b, 0x2c3a35, .5, .2), x, y, .008, .86, .4, .016, .004); b.kasten(b.holz, x, y - .212, .014, .9, .026, .028, .002, 0x8d7861); b.kasten(b.holz, x, y + .212, .014, .9, .026, .028, .002, 0x8d7861);
  for (const [i, w] of [[-.4, .4], [-.24, .3], [-.1, .4], [-.32, .1]].entries()) { const h = y + .12 - i * .08; bogen(b, linie, .0035, [[x + w[0]!, h, .0175], [x + w[1]!, h, .0175]]); if (i) bogen(b, linie, .0035, [[x + w[0]!, h, .0175], [x + w[0]! - .07, h + .08, .0175]]); }
  for (const [a, c] of [[-.3, .12], [.12, .04], [.22, -.04], [-.2, -.12]]) b.walze(rot, x + a!, y + c! + .022, .018, .008, .008, .004, 12).rotation.x = Math.PI / 2;
}
/** Schubkarre um den Ursprung, Rad nach −x. */
export function schubkarre(b: Stubenbau) {
  const blech = lack(b, 0x5c6b52, .6, .3), gummi = lack(b, 0x2a2a28, .85); blech.side = THREE.DoubleSide;
  b.teil(blech, bahn(32, 8, (u, v) => { const w = u * Math.PI * 2, r = .62 + .38 * v, e = (a: number) => Math.sign(a) * Math.abs(a) ** .55; return [-.02 + .4 * r * e(Math.cos(w)) - .05 * v, .3 + .24 * v, .29 * r * e(Math.sin(w))]; }), 0, 0, 0); b.kasten(blech, -.02, .3, 0, .44, .008, .32, .002);
  b.teil(gummi, new THREE.TorusGeometry(.155, .035, 10, 32), -.62, .19, 0); b.walze(blech, -.62, .19, 0, .13, .13, .03, 20).rotation.x = Math.PI / 2; b.walze(b.eisen, -.62, .19, 0, .01, .01, .26, 10).rotation.x = Math.PI / 2;
  for (const s of [-1, 1]) { bogen(b, b.eisen, .014, [[-.64, .19, s * .11], [-.35, .27, s * .15], [.2, .29, s * .2], [.62, .5, s * .27], [.86, .53, s * .28]]); b.walze(gummi, .83, .53, s * .279, .019, .019, .12, 12).rotation.z = Math.PI / 2 + .1; bogen(b, b.eisen, .012, [[.2, .29, s * .2], [.26, .14, s * .22], [.27, .012, s * .23]]); }
}
/** Sense, Blatt nach oben, an zwei Nägeln an der Wand bei z = 0. */
export function sense(b: Stubenbau, x: number, y: number) {
  const holz = lack(b, 0x8d7452, .75); bogen(b, holz, .015, [[x, y - .85, .04], [x + .01, y - .3, .05], [x - .01, y + .3, .05], [x + .02, y + .66, .04]]); for (const h of [-.25, .2]) bogen(b, holz, .012, [[x, y + h, .06], [x - .06, y + h + .01, .09], [x - .13, y + h + .015, .09]]);
  b.teil(b.eisen, bahn(24, 3, (u, v) => { const s = u * .78, r = (.055 * Math.sin(Math.min(1, (1 - u) * 1.6) * Math.PI / 2)) * v; return [x + .02 + s, y + .68 + .1 * Math.sin(u * 2.4) - r - .16 * u * u, .035 + .006 * v]; }), 0, 0, 0); b.eisen.side = THREE.DoubleSide; for (const h of [-.5, .42]) b.walze(b.eisen, x + .005, y + h, .025, .004, .004, .05, 6).rotation.x = Math.PI / 2;
}
/** Vesper des Warts: Brot auf dem Brett, Messer, Speck. Die Dose liegt im Stollen. Boden auf `y`. */
export function brotzeit(b: Stubenbau, x: number, y: number, z: number) {
  b.kasten(b.holz, x, y + .008, z, .34, .016, .21, .004, 0xd9c19a); b.teil(lack(b, 0x7a5230, .9), new THREE.SphereGeometry(1, 20, 12).scale(.095, .055, .07), x - .06, y + .068, z - .02);
  for (let i = 0; i < 2; i++) b.kasten(lack(b, 0xb99a6c, .95), x + .065 + i * .02, y + .024 + i * .015, z - .02 + i * .02, .1, .014, .085, .006); b.kasten(lack(b, 0xa8655a, .7), x + .12, y + .031, z + .068, .07, .03, .035, .006);
  b.kasten(b.eisen, x - .03, y + .018, z + .075, .12, .0025, .02, .001); b.kasten(b.leder, x - .135, y + .023, z + .075, .095, .013, .018, .005);
}
/** Milchkanne der Editorbühne (D1608), Boden auf 0. */
export function kanne(b: Stubenbau, x: number, z: number, dreh: number) {
  const { korpus, buegel } = milchkanne(); b.teil(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .52, metalness: .5 }), korpus, x, 0, z).rotation.y = dreh; b.teil(b.eisen, buegel, x, 0, z).rotation.y = dreh;
}

// ---------------------------------------------------------------- Langer Saal (D1801)

/** Blechschild eines erfundenen Bodenmittels: verblasste blaue Welle über einem Strich, darunter Name und Satz. Emaille auf Blech, Rost von den Rändern und Schrauben her.
 * Gezeichnet wird erst, wenn `male` gerufen ist; vorher ist das Blech leer (Tests, langsame Schrift). */
export function schildbild(breit: number, hoch: number, saat = 1801): { karte: THREE.CanvasTexture; male: (schrift: string) => void } {
  const c = document.createElement('canvas'), W = c.width = 512, H = c.height = Math.round(512 * hoch / breit), karte = new THREE.CanvasTexture(c); karte.colorSpace = THREE.SRGBColorSpace; karte.anisotropy = 8;
  const male = (schrift: string) => {
    const x = c.getContext('2d', { willReadFrequently: true })!, blau = '#2f6684';
    x.fillStyle = '#aa9f88'; x.fillRect(0, 0, W, H);
    // Einzelwelle: ein Berg, ein Tal, links hoch angesetzt und rechts flach auslaufend; der Strich darunter ist der Boden.
    x.strokeStyle = blau; x.lineCap = 'butt'; x.lineWidth = H * .07; x.beginPath(); x.moveTo(W * .17, H * .30); x.bezierCurveTo(W * .24, H * .36, W * .30, H * .10, W * .42, H * .16); x.bezierCurveTo(W * .53, H * .22, W * .56, H * .40, W * .67, H * .36); x.bezierCurveTo(W * .75, H * .33, W * .78, H * .20, W * .83, H * .31); x.stroke();
    x.fillStyle = blau; x.fillRect(W * .17, H * .43, W * .66, H * .06);
    x.textAlign = 'center'; x.textBaseline = 'alphabetic'; x.fillStyle = '#28536b'; x.font = `600 ${Math.round(H * .16)}px ${schrift}`;
    const name = 'VERIDIA', weit = W * .018, breiten = [...name].map(z => x.measureText(z).width), ganz = breiten.reduce((a, b) => a + b + weit, -weit); let ab = (W - ganz) / 2; x.textAlign = 'left'; [...name].forEach((z, i) => { x.fillText(z, ab, H * .67); ab += breiten[i]! + weit; });
    x.textAlign = 'center'; x.fillStyle = '#35342c'; x.font = `500 ${Math.round(H * .085)}px ${schrift}`; x.fillText('Wir machen Ihren Boden', W / 2, H * .785, W * .8); x.fillText('wieder gesund.', W / 2, H * .88, W * .8);
    // Verwitterung: ausgeblichen, abgeplatzt, Rost frisst vom Rand und von den vier Schrauben.
    const d = x.getImageData(0, 0, W, H), p = d.data, schrauben = [[.045, .09], [.955, .09], [.045, .91], [.955, .91]] as const;
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const u = i / W * breit, v = j / H * hoch, rand = Math.min(u, breit - u, v, hoch - v), k = 4 * (j * W + i), g = wertrauschen(u * 14 + saat, v * 14, 61), f = wertrauschen(u * 60, v * 60 + saat, 62), n = wertrauschen(u * 5 + 3, v * 5 + saat, 63);
      let naeh = 9; for (const [a, b] of schrauben) naeh = Math.min(naeh, Math.hypot(u - a * breit, v - b * hoch));
      const rost = .05 * n + .022 * g + .010 * f - rand + .014 * (naeh < .03 ? 1 : 0) - .018, platz = g * .55 + f * .45 - .86, zahl = Math.max(rost / .012, platz / .02), blass = .06 + .22 * n;
      for (let q = 0; q < 3; q++) p[k + q] = p[k + q]! * (1 - blass) + [168, 156, 132][q]! * blass;
      const fahne = Math.max(0, wertrauschen(u * 26 + saat, v * 1.6, 64) - .62) * 1.5 * (1 - v / hoch * .3); for (let q = 0; q < 3; q++) p[k + q] = p[k + q]! * (1 - fahne) + [138, 88, 48][q]! * fahne;
      if (zahl > 0) { const t = Math.min(1, zahl), dunkel = .55 + .7 * f; for (let q = 0; q < 3; q++) p[k + q] = p[k + q]! * (1 - t) + [88, 54, 34][q]! * dunkel * t; }
    }
    x.putImageData(d, 0, 0); karte.needsUpdate = true;
  };
  return { karte, male };
}
/** Das Schild an der Wand (z = 0): gerundete Ecken, leicht verbogen, vier Schrauben. Gibt die Zeichenfunktion zurück. */
export function blechschild(b: Stubenbau, x: number, y: number, breit: number, hoch: number, dreh = 0, farbe = 0xffffff, gewoelbt = false): (schrift: string) => void {
  const { karte, male } = schildbild(breit, hoch), m = stoff(farbe, gewoelbt ? .5 : .55, .1), ab = b.gruppe.children.length, r = .035; m.map = karte; m.side = THREE.DoubleSide; m.userData.art = (gewoelbt ? 'matt' : 'papier') satisfies Alterart;
  const punkt = (u: number, v: number): Punkt => {
    // Rechteck mit runden Ecken: Zeilen am Rand werden kürzer. Eine Ecke ist aufgebogen.
    const a = (v - .5) * hoch, innen = Math.max(0, Math.abs(a) - (hoch / 2 - r)), ein = r - Math.sqrt(Math.max(0, r * r - innen * innen)), q = (u - .5) * (breit - 2 * ein);
    const bauch = gewoelbt ? .02 * 16 * u * (1 - u) * v * (1 - v) : 0;
    return [q, a, .010 + bauch + .004 * Math.sin(7 * u + 2 * v) + .05 * Math.max(0, u + (1 - v) - 1.78) ** 1.4];
  };
  // Am Rand der Emailplatte ist das Blech bis zur Wand umgelegt. Rost an Falz und Schrauben wie am Schild über der Garderobe.
  const nx = 16, ny = gewoelbt ? 24 : 8, g = bahn(nx, ny, punkt), p = g.attributes.position!, uv = g.attributes.uv!;
  if (gewoelbt) {
    const rost = lack(b, 0x593421, .85, .45);
    for (const s of [0, 1]) for (const quer of [true, false]) {
      const falz = bahn(quer ? nx : ny, 1, (u, v) => {
        const [a, h, tiefe] = quer ? punkt(u, s) : punkt(s, u);
        return [a, h, v * tiefe];
      });
      rost.side = THREE.DoubleSide;
      b.teil(rost, falz, 0, 0, 0).name = 'Rostfalz';
    }
  }
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / breit + .5, p.getY(i) / hoch + .5);
  b.teil(m, g, 0, 0, 0).name = 'Blechschild';
  for (const [i, j] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
    const hinten = gewoelbt ? punkt(.5 + .455 * i, .5 + .41 * j)[2] + .002 : .013;
    b.walze(b.eisen, i * breit * .455, j * hoch * .41, hinten, .007, .007, .008, 7).rotation.x = Math.PI / 2;
  }
  const lage = new THREE.Matrix4().makeRotationZ(dreh).setPosition(x, y, 0); for (const o of b.gruppe.children.slice(ab)) o.applyMatrix4(lage);
  return male;
}
/** Holzpferd zum Ziehen, 15 cm lang: aus einem Brett gesägt, Kanten gebrochen, auf vier Rädern, mit Schnur. Blick nach +x, Ursprung unten in der Mitte. */
export function holzpferd(b: Stubenbau, x: number, y: number, z: number, dreh = 0, farbe = 0xd8b27c) {
  const m = lack(b, farbe, .75), ab = b.gruppe.children.length, s = new THREE.Shape();
  const umriss = [[-.050, .030], [-.036, .030], [-.032, .058], [.020, .058], [.026, .030], [.041, .030], [.042, .066], [.050, .088], [.072, .082], [.078, .092], [.060, .110], [.048, .122], [.044, .112], [.030, .100], [.016, .084], [-.044, .086], [-.062, .072], [-.064, .046], [-.058, .046], [-.055, .066]] as const;
  s.moveTo(...umriss[0]); for (const [p, q] of umriss.slice(1)) s.lineTo(p, q); s.closePath();
  b.teil(m, new THREE.ExtrudeGeometry(s, { depth: .016, bevelEnabled: true, bevelSize: .002, bevelThickness: .002, bevelSegments: 1 }), 0, 0, -.008).name = 'Holzpferd';
  b.kasten(m, 0, .026, 0, .150, .009, .042, .002);
  for (const a of [-.052, .052]) { b.walze(m, a, .016, 0, .0035, .0035, .062, 6).rotation.x = Math.PI / 2; for (const c of [-1, 1]) b.walze(m, a, .016, c * .028, .016, .016, .009, 14).rotation.x = Math.PI / 2; }
  bogen(b, lack(b, 0xa08a62, .95), .0014, [[.074, .027, 0], [.10, .010, .012], [.13, .003, -.004], [.155, .004, .018]]);
  const lage = new THREE.Matrix4().makeRotationY(dreh).setPosition(x, y, z); for (const o of b.gruppe.children.slice(ab)) o.applyMatrix4(lage);
}
/** Angeschnittener Brotlaib, 24 cm: Kruste mit zwei Einschnitten, die Krume zeigt nach +x. Ursprung unten in der Mitte; mit `brett` liegt er auf einem Schneidebrett. */
export function brotlaib(b: Stubenbau, x: number, y: number, z: number, dreh = 0, brett = false, eingeschnitten = false) {
  const m = lack(b, 0xffffff, .92), ab = b.gruppe.children.length, c = new THREE.Color(), schnitt = .62, L = .125, B = .08, H = .095;
  // D1849, Anschnitt im Tischbild. Zwei schräge Schnitte öffnen sich beim Backen, darin bleibt die Kruste hell.
  const kerbe = (t: number, seite: number) => Math.min(Math.abs(t + .53 + .2 * seite), Math.abs(t - .12 + .2 * seite));
  const kruste = bahn(eingeschnitten ? 28 : 22, eingeschnitten ? 40 : 16, (u, v) => {
    // Von der Schnittfläche her gesehen im Uhrzeigersinn, damit die Normale nach außen weist.
    const w = (eingeschnitten ? -u : u) * Math.PI * 2, t = -1 + v * (1 + schnitt), r = Math.sqrt(Math.max(0, 1 - Math.abs(t) ** 2.6));
    if (eingeschnitten) {
      const seite = r * Math.cos(w), oben = r * Math.sin(w);
      const riss = Math.max(0, 1 - kerbe(t, seite) / .084) * Math.max(0, oben);
      return [t * L, Math.max(0, .034 + (oben > 0 ? H - .034 : .040) * oben - .011 * riss), B * seite];
    }
    const beule = 1 + .05 * (wertrauschen(u * 6, v * 5, 71) - .5) * Math.min(1, 6 * r) - (Math.sin(w) > .3 ? .05 * Math.exp(-((((t + .2 * Math.cos(w)) % .42 + .2) / .05) ** 2)) : 0);
    return [t * L, Math.max(.0015, .034 + r * beule * (Math.sin(w) > 0 ? H - .034 : .034) * Math.sin(w)), r * beule * B * Math.cos(w)];
  });
  const farben = (g: THREE.BufferGeometry, f: (i: number) => number, hell: (i: number) => number) => { const p = g.attributes.position!, a = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) c.set(f(i)).multiplyScalar(hell(i)).toArray(a, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
  const p = kruste.attributes.position!; b.teil(m, farben(kruste, i => eingeschnitten && p.getY(i) > .044 && kerbe(p.getX(i) / L, p.getZ(i) / B) < .056 ? 0xc59254 : 0x7c5230, i => .45 + .8 * wertrauschen(p.getX(i) * 40, p.getZ(i) * 40 + p.getY(i) * 30, 72)), 0, 0, 0).name = 'Brotlaib';
  /** Quadrat auf Kreis. */
  const rund = (u: number, v: number) => { const a = 2 * u - 1, c = 2 * v - 1; return [a * Math.sqrt(1 - c * c / 2), c * Math.sqrt(1 - a * a / 2)] as const; };
  const r = Math.sqrt(1 - schnitt ** 2.6), krume = bahn(12, 12, (u, v) => { const [a, c] = rund(u, v); return [schnitt * L + .0005 - .0022 * wertrauschen(u * 9, v * 9, 74) * Math.min(1, 5 * (1 - Math.hypot(a, c))), Math.max(eingeschnitten ? 0 : .0015, .034 + r * c * (c > 0 ? H - .034 : eingeschnitten ? .040 : .034)), -r * a * B]; }), q = krume.attributes.uv!; // Gleichmäßiges Netz: Von der Mitte strahlende Dreiecke sahen wie ein Stern aus.
 
  b.teil(m, farben(krume, i => Math.hypot(...rund(q.getX(i), q.getY(i))) > .97 ? 0x9a6a38 : 0xd9b987, i => .74 + .4 * wertrauschen(krume.attributes.position!.getY(i) * 70, krume.attributes.position!.getZ(i) * 70, 73)), 0, 0, 0).name = 'Krume';
  for (let i = 0; i < 7; i++) { const g = .003 + .006 * b.zufall(); b.kasten(m, L * .8 + .07 * b.zufall(), g / 2, (b.zufall() - .5) * .12, g * 1.5, g, g * 1.2, 0, 0xc9a06a).rotation.y = 6 * b.zufall(); }
  if (brett) { for (const o of b.gruppe.children.slice(ab)) o.position.y += .018; b.kasten(b.holz, .02, .009, -.01, .36, .018, .24, .004, 0xb98a58); }
  const lage = new THREE.Matrix4().makeRotationY(dreh).setPosition(x, y, z); for (const o of b.gruppe.children.slice(ab)) o.applyMatrix4(lage);
}
/** Weiße Emailschale mit blauem Rand, 21 cm, ein Rest Suppe, darin ein Löffel. */
export function emailschale(b: Stubenbau, x: number, y: number, z: number, dreh = 0, mass = 1, boerdel = false) {
  const m = lack(b, 0xffffff, boerdel ? .25 : .36, .1), ab = b.gruppe.children.length, w = 0xd9d3c4, blau = boerdel ? 0x173e72 : 0x35506e;
  // Aufgerollter Rand, heller Schmelz bis unmittelbar unter den blauen Wulst.
  const rand: Profil = boerdel
    ? [[.098, .045, .3], [.099, .046, .4, blau], [.105, .045, .6, blau], [.108, .048, .9, blau], [.107, .052, .9, blau], [.103, .054, .8, blau], [.098, .052, .5, blau], [.096, .048, .2, blau]]
    : [[.099, .047, .4, blau], [.106, .050, .9, blau], [.107, .052, .9, blau], [.101, .0515, .5, blau]];
  gefaess(b, m, [[0, .003, .2], [.052, boerdel ? 0 : .003, .6], [.056, .007, .4], [.088, .036, .2], ...rand, [.094, .046, .2], [.080, .032, .2], [.058, .016, .2], [0, .013, .2]], w, 1, boerdel ? 32 : 18);
  const blech = b.eisen;
  if (boerdel) {
    // Bis zur Innenwand bei 8 cm. Der Löffel ruht mit der Mulde am Boden und mit dem flachen Stiel auf dem Rand.
    const suppe = b.teil(lack(b, 0x956331, .18), new THREE.CircleGeometry(.080, 32).rotateX(-Math.PI / 2), 0, .032, 0);
    // Der Tisch verzieht sich mit dem Haus, der Flüssigkeitsspiegel bleibt waagerecht.
    suppe.name = 'Suppe'; suppe.userData.lot = [x, y, z];
    const mulde = new THREE.SphereGeometry(1, 16, 5, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).scale(.029, .011, .018);
    b.teil(blech, mulde, .019, .026, 0);
    const stiel = rohr(b, blech, [[.044, .025, 0], [.063, .035, 0], [.105, .0565, 0], [.151, .08, 0]], t => .004 + .004 * t ** 4, 0xffffff);
    const p = stiel.geometry.attributes.position!;
    for (let i = 0; i < p.count; i++) {
      const mitte = .025 + (p.getX(i) - .044) * .514;
      p.setY(i, mitte + .34 * (p.getY(i) - mitte));
    }
    stiel.geometry.computeVertexNormals(); stiel.name = 'Löffelstiel';
  } else {
    b.teil(lack(b, 0x8a6234, .5), new THREE.CircleGeometry(.0675, 18).rotateX(-Math.PI / 2), 0, .0225, 0);
    bogen(b, blech, .0028, [[.035, .026, 0], [.07, .044, .002], [.10, .058, .004], [.148, .071, .005]]); b.teil(blech, new THREE.SphereGeometry(1, 10, 5, 0, 6.284, 1.571, 1.571).scale(.024, .008, .016), .02, .030, 0);
  }
  const lage = new THREE.Matrix4().makeRotationY(dreh).setPosition(x, y, z).multiply(new THREE.Matrix4().makeScale(mass, mass, mass)); for (const o of b.gruppe.children.slice(ab)) o.applyMatrix4(lage);
}
/** Bleistift an der Schnur, hängt vom Nagel (x/y) vor der Wand z = 0. `lang`: Länge der Schnur. */
export function bleistift(b: Stubenbau, x: number, y: number, lang: number) {
  const ab = b.gruppe.children.length, gelb = lack(b, 0xc58a35, .6), holz = lack(b, 0xd8b27c, .75), v = .014; nagel(b, x, y, .02);
  bogen(b, lack(b, 0xa08a62, .95), .0013, [[x, y, v], [x + .004, y - lang * .5, v], [x, y - lang, v]]);
  b.walze(b.eisen, x, y - lang - .004, v, .0045, .0045, .012, 8); b.walze(gelb, x, y - lang - .068, v, .0042, .0042, .118, 6); b.walze(holz, x, y - lang - .137, v, .0042, .001, .02, 6); b.walze(lack(b, 0x1c1714, .55, .5), x, y - lang - .149, v, .001, .0002, .005, 5);
  for (const o of b.gruppe.children.slice(ab)) o.userData.lot = [x, y, 0];
}
/** Geschirrtuch über der Tischkante: Kante bei z = 0, der Tisch bei −z, Platte auf `y`. `auf` liegt oben, `ab` hängt; zwei rote Webstreifen an jedem Ende. */
export function geschirrtuch(b: Stubenbau, x: number, y: number, breit: number, auf: number, ab: number) {
  const m = tuch(b, 0xffffff, 'leinen', 1.1), lang = auf + ab, g = bahn(18, 32, (u, v) => {
    const s = (1 - v) * lang, a = (u - .5) * breit, h = Math.max(0, s - auf), r = .012, falte = Math.min(1, h / .12), welle = .010 * Math.sin(15 * u + 1.2) + .006 * Math.sin(31 * u + 2 + 5 * h), eng = 1 - .10 * falte;
    if (s < auf) { const t = auf - s; return [a + .10 * t * (u - .3), y + .0025 + .004 * Math.max(0, Math.sin(9 * u + 14 * t)) * Math.min(1, t / .06), -t + .004 * Math.sin(8 * u)]; }
    const w = Math.min(Math.PI / 2, h / r), rest = Math.max(0, h - r * Math.PI / 2);
    return [a * eng + .015 * h, y + .0025 - r * (1 - Math.cos(w)) - rest, r * Math.sin(w) + .003 + falte * (.012 + welle)];
  }), uv = g.attributes.uv!, f = new Float32Array(uv.count * 3), c = new THREE.Color();
  for (let i = 0; i < uv.count; i++) { const e = Math.min(uv.getX(i) * breit, (1 - uv.getX(i)) * breit), l = Math.min(uv.getY(i), 1 - uv.getY(i)) * lang, rot = l > .045 && l < .062 || l > .078 && l < .086 || e > .028 && e < .040; c.set(rot ? 0x8a3a30 : 0xb7a98e).toArray(f, i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(f, 3)); b.teil(m, g, x, 0, 0).name = 'Geschirrtuch';
}
