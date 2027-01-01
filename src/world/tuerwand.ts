/** D1832, D1833: Teile der Türwand im langen Saal, Zielbild `docs/bilder/zielbild/raum-saal-tuerwand.jpg`, auch für andere Räume brauchbar.
 * Alles im Wandmaß: die Wand steht bei z = 0, der Raum bei +z, x nach rechts, wie man davorsteht, y hoch. Maße in m. */
import * as THREE from 'three';
import { bahn, bogen, gardinenstange, lack, lehne, reisigbesen, tuch } from './hausrat.js';
import type { Stubenbau } from './stubenbau.js';

/** Lichte Öffnung 1,00 × 2,05 m, Zarge 12 cm breit und 5 cm vor der Wand. */
export const TUER = { breit: 1, hoch: 2.05, zarge: .12, vor: .05 } as const;
const HOLZ = 0xc08c58, ZARGE = 0x8a6038, FLICKEN = 0xd0a06c;

const nagelkopf = (b: Stubenbau, x: number, y: number, z: number) => { b.walze(b.eisen, x, y, z, .008, .009, .006, 10).rotation.x = Math.PI / 2; };

/** Drücker mit Schild, Mitte des Schilds bei x/y, Vorderseite des Türblatts bei z. Der Griff zeigt nach links. */
export function tuerklinke(b: Stubenbau, x: number, y: number, z: number) {
  const blech = lack(b, 0x8d887e, .42, .85), loch = lack(b, 0x17130f, .9);
  b.kasten(blech, x, y, z + .004, .048, .24, .008, .003);
  b.walze(blech, x, y + .04, z + .03, .012, .014, .046, 14).rotation.x = Math.PI / 2;
  b.walze(blech, x - .058, y + .04, z + .054, .011, .013, .128, 14).rotation.z = Math.PI / 2;
  b.walze(loch, x, y - .055, z + .009, .008, .008, .002, 10).rotation.x = Math.PI / 2;
  b.kasten(loch, x, y - .07, z + .009, .007, .022, .002);
  for (const dy of [-.105, .105]) nagelkopf(b, x, y + dy, z + .008);
}

/** Brettertür mit Zarge: fünf Bretter, Flicken oben links, drei aufgesetzte Bretter unten mit Nägeln, Klinke rechts, Bänder links. */
export function brettertuer(b: Stubenbau, w: () => number) {
  const { breit: B, hoch: H, zarge: Zb, vor } = TUER;
  // Unter dem Täferrand läge hinter den Fugen sonst nichts.
  b.teil(b.holz, new THREE.PlaneGeometry(B, 1.02), 0, .51, .001).userData.ton = 0x1c1510;
  for (const s of [-1, 1]) b.kasten(b.holz, s * (B + Zb) / 2, (H + Zb) / 2, vor / 2, Zb, H + Zb, vor, .006, ZARGE);
  b.kasten(b.holz, 0, H + Zb / 2, vor / 2 + .001, B + 2 * Zb, Zb, vor + .002, .006, ZARGE);
  const n = 5, breite = B / n;
  for (let i = 0; i < n; i++) {
    const dick = .022 + .003 * (i % 3), hell = .86 + .14 * w();
    b.kasten(b.holz, -B / 2 + (i + .5) * breite, .006 + (H - .006) / 2, .004 + dick / 2, breite - .006, H - .006, dick, .004, new THREE.Color(HOLZ).multiplyScalar(hell).getHex());
  }
  const blatt = .032;
  const flicken = b.kasten(b.holz, -.34, 1.5, blatt + .005, .24, .34, .012, .004, FLICKEN); flicken.rotation.z = .035;
  for (const [dx, dy] of [[-.09, -.14], [.09, -.14], [-.09, .14], [.09, .14]] as const) nagelkopf(b, -.34 + dx, 1.5 + dy, blatt + .013);
  for (const [y, von, bis, dreh] of [[.41, -.46, -.03, .012], [.265, -.47, .46, -.006], [.12, -.46, .27, .004]] as const) {
    b.kasten(b.holz, (von + bis) / 2, y, blatt + .008, bis - von, .125, .018, .005, new THREE.Color(FLICKEN).multiplyScalar(.82 + .18 * w()).getHex()).rotation.z = dreh;
    for (const x of [von + .035, bis - .035]) for (const dy of [-.032, .032]) nagelkopf(b, x, y + dy, blatt + .019);
  }
  for (const y of [.6, 1.74]) {
    b.kasten(b.eisen, -B / 2 + .11, y, blatt + .004, .22, .036, .007, .002);
    for (const x of [-B / 2 + .05, -B / 2 + .19]) nagelkopf(b, x, y, blatt + .009);
    b.walze(b.eisen, -B / 2 + .006, y, blatt + .012, .013, .013, .1, 12);
  }
  tuerklinke(b, .37, 1.05, blatt);
}

/** Matte aus grobem Gewebe mit dunklem Rand, flach auf den Dielen, Mitte bei x = 0 und `abstand` vor der Wand. */
export function fussmatte(b: Stubenbau, abstand: number, breit = 1.1, tief = .55) {
  const grob = tuch(b, 0xffffff, 'leinen', 3.4);
  b.kasten(grob, 0, .006, abstand, breit - .08, .012, tief - .08, .005, 0x6e5636);
  for (const s of [-1, 1]) {
    b.kasten(grob, 0, .0065, abstand + s * (tief / 2 - .022), breit, .013, .044, .005, 0x4a3822);
    b.kasten(grob, s * (breit / 2 - .022), .0068, abstand, .044, .0132, tief - .088, .005, 0x4a3822);
  }
}

/** Zinkeimer, 29 cm hoch und 28 cm weit (wie die Eimer der Magd, D864), Drahtbügel umgelegt. Boden auf y = 0. */
export function zinkeimer(b: Stubenbau, x: number, z: number) {
  const zink = lack(b, 0x8a918f, .46, .7), HOCH = .29; zink.side = THREE.DoubleSide;
  b.teil(zink, new THREE.CylinderGeometry(.14, .105, HOCH, 22, 1, true), x, HOCH / 2, z);
  b.teil(zink, new THREE.CircleGeometry(.105, 22).rotateX(-Math.PI / 2), x, .008, z);
  for (const [y, r, d] of [[HOCH, .141, .007], [.2, .129, .004], [.012, .108, .006]] as const) b.teil(zink, new THREE.TorusGeometry(r, d, 6, 24).rotateX(Math.PI / 2), x, y, z);
  bogen(b, lack(b, 0x6b706e, .5, .7), .0038, Array.from({ length: 9 }, (_, i): [number, number, number] => { const a = Math.PI * i / 8; return [x + .145 * Math.cos(a), HOCH - .02 - .11 * Math.sin(a), z + .148 * Math.sin(a)]; }));
}

/** Reisigbesen, 1,7 m, mit dem Stiel an die Wand gelehnt; `weg`: Abstand der Rutenspitzen von der Wand. */
export function angelehnterBesen(b: Stubenbau, x: number, weg = .22) {
  lehne(b, x, weg, 1.7, () => {
    const ab = b.gruppe.children.length; reisigbesen(b);
    for (const o of b.gruppe.children.slice(ab)) { o.position.multiplyScalar(.85); o.scale.multiplyScalar(.85); }
  });
}

const glatt = (t: number) => { const s = Math.min(1, Math.max(0, t)); return s * s * (3 - 2 * s); };
/** Ein Vorhang an kurzer Stange, auf 1,25 m zur rechten Seite gebunden: dasselbe Leinen wie an den Fenstern, mit zwei roten Streifen über dem Saum. */
export function bindevorhang(b: Stubenbau, { oben = 2.19, unten = .2, bund = 1.25 } = {}) {
  // Linke und rechte Kante je Höhe: oben weit, am Band zusammengefasst, darunter wieder offen.
  const links = (y: number) => y >= bund ? .56 - .27 * ((y - bund) / (oben - bund)) ** .65 : .56 - .12 * glatt((bund - y) / .45);
  const rechts = (y: number) => y >= bund ? .66 + .02 * (y - bund) / (oben - bund) : .66 + .06 * glatt((bund - y) / .45);
  const g = bahn(36, 64, (u, v) => {
    const y = unten + (oben - unten) * v, l = links(y), r = rechts(y), offen = (r - l) / .39;
    const tief = .010 + .016 * Math.min(1, offen), falte = Math.sin(u * Math.PI * 7 + .7 * Math.sin(2.3 * y)) + .35 * Math.sin(u * 17 + 4 * y);
    return [l + (r - l) * u, y - .012 * Math.sin(9 * u) * (1 - glatt(v * 12)), .095 + tief * falte];
  });
  const p = g.attributes.position!, f = new Float32Array(p.count * 3), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) { const y = p.getY(i), rot = y > .34 && y < .385 || y > .44 && y < .462; c.set(rot ? 0x6e2a22 : 0x8c7f66).toArray(f, 3 * i); }
  g.setAttribute('color', new THREE.BufferAttribute(f, 3));
  b.teil(tuch(b, 0xffffff, 'leinen', 1.4), g, 0, 0, 0).name = 'Bindevorhang';
  gardinenstange(b, .26, .72, oben + .025, .095);
  const band = lack(b, 0x6a5538, .95), mitte = (links(bund) + rechts(bund)) / 2, halb = (rechts(bund) - links(bund)) / 2 + .012;
  bogen(b, band, .011, Array.from({ length: 12 }, (_, i): [number, number, number] => { const a = i / 12 * Math.PI * 2; return [mitte + halb * Math.cos(a), bund + .02 * Math.cos(a), .095 + .042 * Math.sin(a)]; }), true);
  bogen(b, band, .006, [[mitte + halb, bund + .02, .095], [.70, bund + .05, .05], [.72, bund + .06, .004]]);
}
