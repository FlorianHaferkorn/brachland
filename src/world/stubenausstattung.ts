/** D1647–D1649. Tragende Teile und Ausstattung, alle Maße in m als Setzung.
 * Ursprung unter den Füßen der Figur bzw. neben der Mitte des Feldbetts. */
import { SCHNEIDER_AN } from '../spieler/schneiderstoff.js';
import { FEILE, TRESEN, WERKBANK, feilenteile, tresenhoehe } from './stube.js';
import * as THREE from 'three';
import { stoff, type Stubenbau } from './stubenbau.js';

type Punkt = [number, number, number];
function rohr(b: Stubenbau, mat: THREE.Material, r: number, punkte: Punkt[]) {
  const weg = new THREE.CatmullRomCurve3(punkte.map(p => new THREE.Vector3(...p)));
  return b.teil(mat, new THREE.TubeGeometry(weg, 24, r, 10), 0, 0, 0);
}

/** Vier Stücke um die Öffnung. In der Rückwand fällt die Kamera durch echtes Glas ins Tal.
 * Das zweite Fenster links vorne ist die Quelle des Seitenlichts. */
export function rohbau(b: Stubenbau, stadel: boolean, wirt: boolean) {
  const links = stadel ? -2.4 : -1.26;
  const hinten = stadel ? -2.5 : -1.95;
  const mitte = stadel ? 1.15 : -.81;
  const breite = stadel ? .78 : .84;
  const unten = stadel ? 1.2 : 1.06, oben = stadel ? 2.45 : 2.22;
  const hoehe = stadel ? 3.25 : 2.65;
  const ton = () => new THREE.Color(0xe4d9c6).multiplyScalar(.62 + b.zufall() * .38).getHex();

  for (let x = links; x < 3; x += .174) {
    b.kasten(b.holz, x + .087, -.024, .75, .172, .048, 6.7, .002, ton());
  }
  b.kasten(b.holz, 0, hoehe + .05, .75, 6, .1, 6.7);
  for (let z = hinten; z < 4; z += 1.35) {
    b.kasten(b.holz, 0, hoehe - .1, z, 6, .2, .15, .005, 0xb5997b);
  }
  if (stadel) {
    for (let i = -18; i < 10; i++) {
      const l = mitte + i * .195;
      const spalt = .008 + b.zufall() * .014;
      const brett = (a: number, e: number) =>
        b.kasten(b.holz, l + .0975, (a + e) / 2, hinten, .195 - spalt, e - a, .053, .003, ton());
      // Ein fehlendes Brett zwischen den Riegeln gibt den Blick zum Mond frei.
      if (i === -1) { brett(0, unten); brett(2.74, hoehe); }
      else brett(0, hoehe);
    }
    for (const x of [-2, -.62, 1.92]) {
      b.kasten(b.holz, x, hoehe / 2, hinten + .11, .16, hoehe, .17, .006, 0x997556);
      b.kasten(b.holz, x + .4, hoehe - .52, hinten + .1, 1.12, .13, .14, .004).rotation.z = .78;
    }
    for (const y of [.29, 1.12, 2.81]) b.kasten(b.holz, .2, y, hinten + .245, 4.65, .14, .11, .004);
    b.kasten(b.holz, links, hoehe / 2, .8, .08, hoehe, 6.7);
  } else {
    const ende = mitte + breite / 2;
    b.kasten(b.putz, (ende + 3) / 2, hoehe / 2, hinten, 3 - ende, hoehe, .16);
    b.kasten(b.putz, mitte, unten / 2, hinten, breite, unten, .16);
    b.kasten(b.putz, mitte, (oben + hoehe) / 2, hinten, breite, hoehe - oben, .16);
    for (const [von, bis] of [[hinten, .18], [2, 4]]) {
      b.kasten(b.putz, links, hoehe / 2, (von + bis) / 2, .16, hoehe, bis - von);
    }
    b.kasten(b.putz, links, .48, 1.09, .16, .96, 1.82);
    b.kasten(b.putz, links, (hoehe + 2.35) / 2, 1.09, .16, hoehe - 2.35, 1.82);
    b.kasten(b.glas, links, 1.655, 1.09, .008, 1.39, 1.82);
    for (const y of [.98, 2.33]) b.kasten(b.holz, links, y, 1.09, .21, .055, 1.82);
    for (const z of [.2, 1.98]) b.kasten(b.holz, links, 1.655, z, .2, 1.39, .06);
    b.kasten(b.holz, 0, 2.36, hinten + .12, 3, .18, .16, .004);
    const keramik = stoff(wirt ? 0x827c6f : 0x4d4640, .39);
    for (let i = 0; i < 15; i++) for (let j = 0; j < 5; j++) {
      b.kasten(keramik, -1.1 + .21 * i, .105 + j * .21, hinten + .089, .207, .207, .018, .003, ton());
    }
  }
  // Seitliche Wand rechts außerhalb des Dialogausschnitts schließt die Balkenlage.
  b.kasten(stadel ? b.holz : b.putz, 2.96, hoehe / 2, .75, .08, hoehe, 6.7);
  if (stadel) return;
  const y = (unten + oben) / 2;
  for (const s of [-1, 1]) {
    b.kasten(b.holz, mitte + s * (breite - .052) / 2, y, hinten, .052, oben - unten, .21, .003);
    b.kasten(b.holz, mitte, s < 0 ? unten : oben, hinten + .033, breite + .08, .056, s < 0 ? .33 : .19, .004);
  }
  b.kasten(b.holz, mitte - .063, y, hinten, .029, oben - unten, .072, .002);
  b.kasten(b.holz, mitte, y + .09, hinten, breite, .03, .072, .002);
  b.kasten(b.glas, mitte, y, hinten - .04, breite, oben - unten, .006).name = 'Fensterglas';
  // Eingeriebene Beschläge vorn auf dem Mittelholz. Die Bänder fassen
  // die beiden Rahmenhölzer, der Hebel sitzt auf der Achse der Rosette.
  for (const s of [-1, 1]) for (const t of [-1, 1]) {
    const x = mitte + s * (breite - .052) / 2;
    b.walze(b.eisen, x, y + t * .32, hinten + .11, .008, .008, .083, 10);
    b.kasten(b.eisen, x, y + t * .32, hinten + .106, .036, .064, .005, .002);
  }
  b.kasten(b.eisen, mitte - .063, y - .107, hinten + .04, .023, .087, .01, .003);
  b.walze(b.messing, mitte - .063, y - .107, hinten + .061, .011, .013, .043).rotation.x = Math.PI / 2;
  b.walze(b.messing, mitte - .063, y - .143, hinten + .081, .006, .009, .08);
  if (wirt) {
    const band = stoff(0xb7a887, .48);
    band.transparent = true;
    band.opacity = .62;
    band.depthWrite = false;
    for (const [i, winkel] of [.21, -.91, .39].entries()) {
      b.kasten(band, -.57 + i * .012, 1.78 + i * .035, hinten - .035 + i * .001, .037, .234, .0005).rotation.z = winkel;
    }
  }
}

function tisch(b: Stubenbau, y: number, z: number, breite: number, tiefe: number, wirt: boolean) {
  for (let i = 0; i < 3; i++) {
    b.kasten(b.holz, 0, y - .034, z + (i - 1) * tiefe / 3, breite, .068, tiefe / 3 - .001, .004,
      wirt ? [0x80766b, 0x71675f, 0x786f65][i] : 0xa29688).name = wirt ? 'Tresen' : 'Werkbank';
  }
  for (const s of [-1, 1]) {
    b.kasten(b.holz, 0, y - .125, z + s * (tiefe / 2 - .09), breite - .1, .114, .048);
    for (const t of [-1, 1]) b.kasten(b.holz, t * (breite / 2 - .13), (y - .068) / 2,
      z + s * (tiefe / 2 - .09), .09, y - .068, .09, .003);
  }
  // Dünne dunkle Tassenränder und freigelegte Fasern im Lack.
  if (wirt && z > 0) {
    const fleck = stoff(0x211711, .84);
    for (const [x, t] of [[-.342, .59], [-.378, .574], [.174, .627]]) {
      const ring = new THREE.RingGeometry(.034, .036, 44, 1, b.zufall() * 2, 4.7);
      b.teil(fleck, ring, x, y + .0002, t).rotation.x = -Math.PI / 2;
    }
  }
  const abrieb = stoff(wirt ? 0x776b59 : 0x916a45, .55);
  for (let i = 0; i < 57; i++) {
    b.kasten(abrieb, b.zufall() * 1.17 - .59, y + .00008, z + (b.zufall() - .5) * (tiefe - .05),
      .004 + .048 * b.zufall(), .00016, .0004 + b.zufall() * .0012).rotation.y = b.zufall() - .5;
  }
}

export function schenke(b: Stubenbau) {
  const y = tresenhoehe(SCHNEIDER_AN);
  tisch(b, y, TRESEN.mitte, 2.12, TRESEN.tiefe, true);
  const chrom = stoff(0xb8b8b2, .26, .69), bakelit = stoff(0x1d1b19, .29);
  rohr(b, chrom, .032, [[.438, y, .428], [.438, 1.335, .428], [.429, 1.382, .428],
    [.394, 1.399, .428], [.27, 1.399, .428]]).name = 'Zapfsäule';
  b.walze(chrom, .438, y + .012, .428, .048, .052, .024);
  for (const x of [.284, .365]) {
    b.walze(b.messing, x, 1.394, .428, .022, .021, .089);
    b.walze(chrom, x, 1.46, .428, .006, .008, .053);
    b.walze(bakelit, x, 1.516, .428, .012, .009, .067);
    b.teil(bakelit, new THREE.SphereGeometry(.012, 12, 8), x, 1.549, .428);
    b.walze(chrom, x, 1.328, .428, .01, .008, .052);
  }
  b.kasten(chrom, .322, y + .009, .46, .193, .018, .156, .004);
  for (let i = 0; i < 13; i++) b.kasten(bakelit, .24 + i * .0135, y + .018, .46, .006, .001, .13);
  // Hinterer Anrichttisch mit Emaillekanne.
  tisch(b, 1.01, -.94, 2.23, .42, true);
  const emaille = stoff(0xb7ad94, .36);
  b.teil(emaille, new THREE.LatheGeometry([[0, 0], [.082, 0], [.088, .018], [.073, .19], [.063, .21],
    [.076, .218], [.076, .223], [.043, .235], [0, .24]].map(([r, h]) => new THREE.Vector2(r, h)), 32),
    .411, 1.01, -.91).name = 'Kanne';
  b.walze(bakelit, .411, 1.26, -.91, .019, .011, .023);
  rohr(b, emaille, .012, [[.477, 1.2, -.91], [.527, 1.183, -.91], [.529, 1.1, -.91], [.491, 1.075, -.91]]);
  rohr(b, emaille, .018, [[.336, 1.104, -.91], [.306, 1.16, -.91], [.27, 1.205, -.91]]);
  // An zwei Ketten abgehängt. Kein Leuchtmaterial, kein Eigenlicht.
  for (const x of [.25, .92]) b.walze(b.eisen, x, 2.386, -1.24, .004, .004, .528);
  b.kasten(b.eisen, .585, 2.096, -1.24, .87, .052, .141, .006);
  for (const x of [.2, .97]) b.kasten(bakelit, x, 2.048, -1.24, .04, .05, .067, .005);
  b.walze(emaille, .585, 2.043, -1.24, .017, .017, .753).rotation.z = Math.PI / 2;
  // Ablagehöhen der gepackten Shelf_01. Flaschen passen unter das jeweils nächste Brett.
  const flasche = stoff(0x20271e, .46);
  for (const h of [1.22371, 1.50517, 1.78662]) for (let i = 0; i < 9; i++) {
    if (b.zufall() < .24) continue;
    const x = .052 + .097 * i;
    b.walze(flasche, x, h + .072, -1.671, .032, .034, .144);
    b.walze(flasche, x, h + .158, -1.671, .013, .032, .028);
    b.walze(flasche, x, h + .195, -1.671, .013, .013, .046);
  }
}

/** D1709 · Mit der Werkbank nach Werkstoff zusammengefasst. Den schrägen
 * Hieb durch 32 gröbere Kerben im Blatt annähern (0,25 mm tief, Setzung). */
export function flachfeile(b: Stubenbau, stahl: THREE.Material) {
  const y = WERKBANK.hoehe;
  const [h, f] = feilenteile;
  b.kasten(b.holz, h.x, y + h.hoehe / 2, FEILE.z, h.laenge, h.hoehe, h.breite,
    FEILE.rundung, 0x9b6640).name = h.name;
  const n = 64;
  const blatt = new THREE.BoxGeometry(f.laenge, f.hoehe, f.breite, n).toNonIndexed();
  const p = blatt.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const k = Math.round((p.getX(i) / f.laenge + .5) * n);
    if (!k || k === n || p.getY(i) < 0) continue;
    p.setX(i, p.getX(i) + .18 * p.getZ(i));
    if (k % 2) p.setY(i, p.getY(i) - .00025);
  }
  blatt.computeVertexNormals();
  b.teil(stahl, blatt, f.x, y + f.hoehe / 2, FEILE.z).name = f.name;
}

export function schmiede(b: Stubenbau, mitFeile = false) {
  // Kalte gemauerte Feldesse. Haube und Rohr sitzen an der Wand.
  const ziegel = stoff(0x493a33), russ = stoff(0x232323, .96), stahl = stoff(0xa6a198, .32, .62);
  for (let j = 0; j < 11; j++) for (let i = 0; i < 5; i++) {
    b.kasten(ziegel, .148 + i * .235, j * .08 + .04, -1.412, .232, .08, .74, .005,
      new THREE.Color().setScalar(.46 + b.zufall() * .54).getHex());
  }
  b.kasten(russ, .62, .92, -1.412, 1.23, .08, .82, .012).name = 'Feuerplatte';
  b.kasten(russ, .62, 1.267, -1.784, 1.2, .614, .083);
  // Nicht überlappende Einzelstücke. Jeweils die unterste Facette liegt auf der Platte.
  for (let k = 0; k < 5; k++) for (let i = 0; i < 10; i++) {
    if (b.zufall() < .16) continue;
    const r = .015 + b.zufall() * .017;
    const koks = new THREE.DodecahedronGeometry(r);
    const normale = new THREE.Vector3().fromBufferAttribute(koks.attributes.normal, 0);
    koks.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(normale, new THREE.Vector3(0, -1, 0)));
    koks.rotateY(b.zufall() * Math.PI);
    koks.computeBoundingBox();
    b.teil(russ, koks, .27 + i * .078 + .01 * b.zufall(), .96 - koks.boundingBox!.min.y, -1.59 + k * .08 + .01 * b.zufall());
  }
  // Rechteckiger Rauchfang mit Falzen und genieteter Unterkante.
  const haube = b.walze(russ, .62, 1.79, -1.345, .34, .86, .51, 4);
  haube.geometry.rotateY(Math.PI / 4).scale(1, 1, .84);
  b.kasten(russ, .62, 1.55, -1.345, 1.245, .092, 1.04, .005);
  b.kasten(russ, .62, 2.344, -1.345, .48, .612, .40);
  for (let i = 0; i < 10; i++) b.walze(b.eisen, .076 + .12 * i, 1.55, -.823, .008, .008, .014, 8).rotation.x = Math.PI / 2;

  // Amboss mit eingeschnürter Taille und Horn auf einem bereiften Eichenstock.
  const x = -.414, z = .127;
  b.walze(b.holz, x, .409, z, .166, .18, .818, 16);
  for (const y of [.12, .73]) b.walze(b.eisen, x, y, z, .185 - y * .017, .186 - y * .017, .044);
  const schnitt = new THREE.Shape();
  schnitt.moveTo(-.145, 0);
  schnitt.lineTo(.126, 0);
  schnitt.bezierCurveTo(.033, .148, .08, .152, .17, .179);
  schnitt.lineTo(.17, .216);
  schnitt.lineTo(-.165, .216);
  schnitt.lineTo(-.165, .156);
  schnitt.bezierCurveTo(-.04, .142, -.076, .052, -.145, 0);
  b.teil(b.eisen, new THREE.ExtrudeGeometry(schnitt, { depth: .118, bevelSize: .003, bevelThickness: .003, bevelSegments: 2 }),
    x, .821, z - .059).name = 'Amboss';
  b.kasten(stahl, x, 1.046, z, .342, .012, .133, .003);
  b.walze(stahl, x - .24, .998, z, .005, .051, .159).rotation.z = Math.PI / 2;

  // Schraubstock am vorderen Rand.
  tisch(b, WERKBANK.hoehe, WERKBANK.mitte, WERKBANK.breite, WERKBANK.tiefe, false);
  const lack = stoff(0x46514f, .52, .28);
  b.walze(lack, .345, .996, .806, .083, .091, .032);
  b.kasten(lack, .345, 1.055, .806, .095, .09, .244, .011).name = 'Schraubstock';
  for (const z of [.796, .878]) {
    b.kasten(lack, .345, 1.124, z, .136, .068, .045, .008);
    b.kasten(stahl, .345, 1.167, z, .14, .022, .047, .002);
  }
  b.walze(stahl, .345, 1.055, .94, .024, .024, .048).rotation.x = Math.PI / 2;
  b.walze(stahl, .345, 1.048, .948, .006, .006, .151);
  for (const y of [.972, 1.124]) b.teil(b.eisen, new THREE.SphereGeometry(.012, 12, 8), .345, y, .948);
  for (let i = 0; i < 7; i++) {
    b.walze(i % 2 ? stahl : b.eisen, -.462 + .033 * i, WERKBANK.hoehe + .009 * Math.cos(Math.PI / 6), .781 + b.zufall() * .028, .009, .009, .128, 6)
      .rotation.set(Math.PI / 2, Math.PI / 6, 0);
  }
  if (mitFeile) flachfeile(b, stahl);
}
