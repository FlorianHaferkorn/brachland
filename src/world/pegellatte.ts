import {
  BoxGeometry, BufferGeometry, Color, CylinderGeometry, Float32BufferAttribute,
  Mesh, MeshStandardMaterial, Quaternion, Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

type Ort = readonly [x: number, z: number];
type Ecke = readonly [x: number, y: number, z: number];
/** Vermessener Außenstand, relativ zum vorhandenen Fundanker. */
const STAND: Ort = [-2.20, 2.25];
const DREHUNG = -.66;
const FUSS_RADIUS = .13;

const LINKS = -.20, RECHTS = .20;
const UNTERKANTE = .25, OBERKANTE = 1.99;
const FRONT = .135, RUECKEN = .105;
const KERBEN_Y = 1.64, KERBEN_HOEHE = .052, KERBEN_BREITE = .013, KERBEN_TIEFE = .006;
const SKALENNULL = .29;

const ROST = new Color('#815846');
const STAHL = new Color('#aaa99a');
const ROSTFLECK = new Color('#4d3328');
const SKALENFARBE = new Color('#c0b9a2');
const KERBENSOHLE = new Color('#3c2c25');
const FEILKANTE = new Color('#bba78f');

function plattenfarbe(x: number, y: number) {
  const patina = .52 + .24 * Math.sin(x * 114 + y * 31) + .16 * Math.sin(x * 67 - y * 44);
  return ROST.clone().lerp(STAHL, y >= KERBEN_Y ? .52 + .32 * patina : .17 + .29 * patina)
    .lerp(ROSTFLECK, Math.max(0, .35 - patina) * .8);
}

function baueEisenlatte() {
  const positionen: number[] = [], farben: number[] = [];
  function dreieck(a: Ecke, b: Ecke, c: Ecke, farbe?: Color) {
    for (const ecke of [a, b, c]) {
      positionen.push(...ecke);
      farben.push(...(farbe ?? plattenfarbe(ecke[0], ecke[1])).toArray());
    }
  }
  function viereck(a: Ecke, b: Ecke, c: Ecke, d: Ecke, farbe?: Color) {
    dreieck(a, b, c, farbe);
    dreieck(a, c, d, farbe);
  }
  function front(l: number, r: number, u: number, o: number, farbe?: Color) {
    viereck([l, u, FRONT], [r, u, FRONT], [r, o, FRONT], [l, o, FRONT], farbe);
  }

  const unten = KERBEN_Y - KERBEN_HOEHE / 2, oben = KERBEN_Y + KERBEN_HOEHE / 2;
  // Alle 19 Marken liegen auf demselben Pegel. Die Feile wurde jeden Morgen
  // neu angesetzt. Die V-Nut läuft an beiden Enden aus und bleibt mittig am tiefsten.
  let links = LINKS;
  for (let i = 0; i < 19; i++) {
    const x = (i - 9) * .019 + .0013 * Math.sin(i * 3.74);
    const breite = KERBEN_BREITE * (.77 + .21 * Math.cos(i * 4.12));
    const a = x - breite / 2, b = x + breite / 2;
    const schief = .0028 * Math.sin(i * 4.83);
    const fuss: Ecke = [x - schief, unten + .005 + .004 * Math.cos(i * 1.41), FRONT];
    const kopf: Ecke = [x + schief, oben - .006 + .005 * Math.sin(i * 2.45), FRONT];
    const grund: Ecke = [x, KERBEN_Y, FRONT - KERBEN_TIEFE * (.86 + .14 * Math.cos(i * 2.67))];
    const l: Ecke = [a, KERBEN_Y, FRONT], r: Ecke = [b, KERBEN_Y, FRONT];
    const lu: Ecke = [a, unten, FRONT], ru: Ecke = [b, unten, FRONT];
    const lo: Ecke = [a, oben, FRONT], ro: Ecke = [b, oben, FRONT];
    front(links, a, unten, oben);
    dreieck(lu, ru, fuss); dreieck(lu, fuss, l); dreieck(ru, r, fuss);
    dreieck(lo, kopf, ro); dreieck(lo, l, kopf); dreieck(ro, kopf, r);
    dreieck(l, fuss, grund, FEILKANTE); dreieck(l, grund, kopf, FEILKANTE);
    dreieck(fuss, r, grund, KERBENSOHLE); dreieck(grund, r, kopf, KERBENSOHLE);
    links = b;
  }
  front(links, RECHTS, unten, oben);

  // Die gestrichene Teilung liegt in derselben Geometrie, ohne aufgesetzte Flächen.
  let y = UNTERKANTE;
  for (let i = 0; i <= 16; i++) {
    const mitte = SKALENNULL + i / 10;
    const a = mitte - .004, b = mitte + .004;
    if (y <= unten && mitte >= oben) {
      front(LINKS, RECHTS, y, unten);
      y = oben;
    }
    const l = LINKS + .025, r = l + (i % 5 === 0 ? .086 : .047);
    front(LINKS, RECHTS, y, a);
    front(LINKS, l, a, b);
    front(l, r, a, b, SKALENFARBE);
    front(r, RECHTS, a, b);
    y = b;
  }
  front(LINKS, RECHTS, y, OBERKANTE);

  viereck([RECHTS, UNTERKANTE, RUECKEN], [LINKS, UNTERKANTE, RUECKEN], [LINKS, OBERKANTE, RUECKEN], [RECHTS, OBERKANTE, RUECKEN], ROST);
  viereck([LINKS, UNTERKANTE, RUECKEN], [LINKS, UNTERKANTE, FRONT], [LINKS, OBERKANTE, FRONT], [LINKS, OBERKANTE, RUECKEN], ROST);
  viereck([RECHTS, UNTERKANTE, FRONT], [RECHTS, UNTERKANTE, RUECKEN], [RECHTS, OBERKANTE, RUECKEN], [RECHTS, OBERKANTE, FRONT], ROST);
  viereck([LINKS, UNTERKANTE, RUECKEN], [RECHTS, UNTERKANTE, RUECKEN], [RECHTS, UNTERKANTE, FRONT], [LINKS, UNTERKANTE, FRONT], ROST);
  viereck([LINKS, OBERKANTE, FRONT], [RECHTS, OBERKANTE, FRONT], [RECHTS, OBERKANTE, RUECKEN], [LINKS, OBERKANTE, RUECKEN], STAHL);
  const netz = new BufferGeometry();
  netz.setAttribute('position', new Float32BufferAttribute(positionen, 3));
  netz.setAttribute('color', new Float32BufferAttribute(farben, 3));
  netz.computeVertexNormals();
  return netz;
}

export function bauePegellatte(region: string | undefined, anker: Ort | undefined, hoeheAn: (x: number, z: number) => number) {
  if (region !== 'oental' || !anker?.every(Number.isFinite)) return undefined;
  const x = anker[0] + STAND[0], z = anker[1] + STAND[1];
  const boden = hoeheAn(x, z);
  const kanten = [0, 1, 2, 3, 4, 5, 6, 7].map(i => {
    const a = DREHUNG + i * Math.PI / 4;
    return hoeheAn(x + Math.sin(a) * FUSS_RADIUS, z + Math.cos(a) * FUSS_RADIUS);
  });
  if (![boden, ...kanten].every(Number.isFinite)) return undefined;
  const sohle = Math.min(boden, ...kanten) - boden - .045;
  const teile = [baueEisenlatte()];

  function teil(geo: BufferGeometry, hex: string) {
    const flach = geo.index ? geo.toNonIndexed() : geo;
    if (flach !== geo) geo.dispose();
    const pos = flach.getAttribute('position');
    const farben: number[] = [], grund = new Color(hex);
    for (let i = 0; i < pos.count; i++) {
      const fleck = .86 + .07 * Math.sin(pos.getY(i) * 47 + pos.getX(i) * 91 + pos.getZ(i) * 33);
      farben.push(grund.r * fleck, grund.g * fleck, grund.b * fleck);
    }
    flach.deleteAttribute('uv');
    flach.setAttribute('color', new Float32BufferAttribute(farben, 3));
    teile.push(flach);
  }
  function rohr(a: Ecke, b: Ecke, r1: number, r2: number, farbe: string, seiten = 8) {
    const von = new Vector3(...a), bis = new Vector3(...b), achse = bis.clone().sub(von);
    const geo = new CylinderGeometry(r2, r1, achse.length(), seiten);
    geo.applyQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), achse.normalize()));
    geo.translate(...von.addScaledVector(bis.sub(von), .5).toArray());
    teil(geo, farbe);
  }

  rohr([0, sohle, 0], [0, .19, 0], FUSS_RADIUS, .087, '#55534b');
  rohr([0, .16, 0], [0, 3.78, 0], .069, .042, '#676862');
  rohr([0, 3.77, 0], [0, 4.02, .17], .041, .032, '#726d62');
  rohr([0, 4.02, .17], [0, 4.05, .58], .032, .027, '#726d62');
  teil(new BoxGeometry(.214, .106, .285).translate(0, 4.025, .67), '#4a453e');
  teil(new BoxGeometry(.160, .022, .212).translate(0, 3.968, .665), '#aaa18a');

  for (const y of [.35, 1.86]) {
    teil(new BoxGeometry(.17, .044, .058).translate(0, y, .078), '#6b5b4c');
    const wicklung: Ecke[] = [[-.208, y, .144], [.208, y + .004, .144], [.083, y + .011, -.073],
      [-.083, y + .013, -.073], [-.208, y + .008, .144]];
    for (let i = 1; i < wicklung.length; i++) rohr(wicklung[i - 1], wicklung[i], .005, .005, '#a29985', 6);
    rohr(wicklung[4], [-.223, y - .028, .147], .005, .003, '#a29985', 6);
  }

  const geometrie = mergeGeometries(teile);
  for (const g of teile) g.dispose();
  if (!geometrie) return undefined;
  geometrie.computeBoundingBox();
  geometrie.computeBoundingSphere();
  const material = new MeshStandardMaterial({ vertexColors: true, roughness: .88, metalness: .12 });
  const netz = new Mesh(geometrie, material);
  netz.name = 'Pegellatte am Laternenmast';
  netz.position.set(x, boden, z);
  netz.rotation.y = DREHUNG;
  netz.castShadow = true;
  netz.receiveShadow = true;
  return { netz, entsorge() { geometrie.dispose(); material.dispose(); } };
}
