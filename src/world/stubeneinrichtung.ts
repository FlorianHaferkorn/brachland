/**
 * BRACHLAND: Einrichtung der einfachen Stuben (D1745), nur mit `?einrichtung=1`.
 *
 * Fünfzig Jahre nach dem Zusammenbruch wohnt man mit dem, was übrig ist: Türblatt als Tisch, Autositz als Sessel, Kennzeichen
 * statt Fensterscheibe. Raummaße, Fenster, Kamera und Standort der Person kommen unverändert aus `stube.ts`; hier entstehen Wände
 * und Möbel aus den Werkstoffen des Stubenbilds (`stubenbau.ts`) und den vorhandenen Modellen in `public/stuben`.
 *
 * Die Kamera zeigt bei Bewohnern nur das Fenster links hinter der Person und die rechte Wand (`.38` der Bildbreite gehören dem
 * Dialog). Dort steht die Einrichtung, der Rest des Raums bleibt frei. Alle Maße in m als Setzung.
 */
import * as THREE from 'three';
import { bahn, bogen, feldbett, huelle, laterneUndBecher } from './stadellager.js';
import { RAUM, type InnenArt } from './stube.js';
import { LATERNE } from './torfstadel.js';
import { beziehe, ladeModell, type Stellplatz } from './stubenbild.js';
import { stoff, Stubenbau } from './stubenbau.js';

export interface Einrichtung { bau: Stubenbau; plaetze: Stellplatz[] }

/** Oberkanten der Bretter von `regal.glb`, gemessen an den waagerechten Flächen. */
const REGAL = [.14, .38, .66, .94, 1.224, 1.505, 1.787];
/** Deckelhöhe der gepackten Kiste laut `tests/stubenbild.test.ts`. */
const KISTE = .33694;

/** Baut mit `tu` um den Ursprung und stellt das Ergebnis an seinen Platz. */
function stelle(b: Stubenbau, [x, y, z]: [number, number, number], dreh: number, tu: () => void) {
  const ab = b.gruppe.children.length;
  tu();
  const lage = new THREE.Matrix4().makeRotationY(dreh).setPosition(x, y, z);
  for (const teil of b.gruppe.children.slice(ab)) teil.applyMatrix4(lage);
}
const lacke = new WeakMap<Stubenbau, Map<string, THREE.MeshStandardMaterial>>();
/** Ein Werkstoff je Farbe und Raum, damit `buendeln` gleiche Teile in einem Zug zeichnet. */
function lack(b: Stubenbau, farbe: number, rau = .8, metall = 0) {
  if (!lacke.has(b)) lacke.set(b, new Map());
  const vorrat = lacke.get(b)!, name = `${farbe}/${rau}/${metall}`;
  if (!vorrat.has(name)) vorrat.set(name, stoff(farbe, rau, metall));
  return vorrat.get(name)!;
}
const ton = (b: Stubenbau, hex: number, von = .7) => new THREE.Color(hex).multiplyScalar(von + (1 - von) * b.zufall()).getHex();

/** Dielen, Täfer, Putz und Balken in den Maßen von `baueStube`, mit derselben Fensteröffnung. */
function wohnraum(b: Stubenbau, art: InnenArt, fenster: { mitte: [number, number, number]; breite: number; hoehe: number }) {
  const { b: breit, t: tief, h: hoch } = RAUM[art], D = .12, [fx, fy] = fenster.mitte;
  b.holz.color.set(0xf2dcc0); b.putz.color.set(0xe9e2d4);
  const unten = fy - fenster.hoehe / 2, oben = fy + fenster.hoehe / 2, links = fx - fenster.breite / 2, rechts = fx + fenster.breite / 2;
  for (let x = -breit / 2; x < breit / 2 - .01; x += .19) b.kasten(b.holz, x + .095, -.02, 0, .187, .04, tief, .002, ton(b, 0xb7a58f, .6));
  b.kasten(b.holz, 0, hoch + .03, 0, breit + D, .06, tief, 0, 0x6f6152);
  for (let z = -tief / 2 + .5; z < tief / 2; z += .9) b.kasten(b.holz, 0, hoch - .08, z, breit, .16, .14, .004, ton(b, 0x8a745c));
  // Oben Putz, unten senkrechtes Täfer bis 1 m, in der Rückwand um die Fensteröffnung herum.
  const TAEFER = 1, wand = (von: number, bis: number, u: number, o: number, setze: (m: number, y: number, w: number, h: number, holz: boolean) => void) => {
    if (o > TAEFER) setze((von + bis) / 2, (Math.max(u, TAEFER) + o) / 2, bis - von, o - Math.max(u, TAEFER), false);
    if (u < TAEFER) { const n = Math.max(1, Math.round((bis - von) / .16)), w = (bis - von) / n; for (let i = 0; i < n; i++) setze(von + (i + .5) * w, (u + Math.min(o, TAEFER)) / 2, w - .004, Math.min(o, TAEFER) - u, true); }
  };
  const hinten = (m: number, y: number, w: number, h: number, holz: boolean) => b.kasten(holz ? b.holz : b.putz, m, y, -tief / 2, w, h, D, 0, holz ? ton(b, 0xa08d74) : 0xd8cebb);
  for (const [von, bis, u, o] of [[-breit / 2 - D / 2, links, 0, hoch], [rechts, breit / 2 + D / 2, 0, hoch], [links, rechts, 0, unten], [links, rechts, oben, hoch]] as const) wand(von, bis, u, o, hinten);
  for (const s of [-1, 1]) {
    wand(-tief / 2, tief / 2, 0, hoch, (m, y, w, h, holz) => b.kasten(holz ? b.holz : b.putz, s * breit / 2, y, m, D, h, w, 0, holz ? ton(b, 0xa08d74) : 0xd8cebb));
    b.kasten(b.holz, s * (breit / 2 - D / 2 - .012), TAEFER + .02, 0, .035, .05, tief, .004, 0x8d7861);
  }
  for (const [von, bis] of [[-breit / 2, links - .05], [rechts + .05, breit / 2]]) b.kasten(b.holz, (von + bis) / 2, TAEFER + .02, -tief / 2 + D / 2 + .012, bis - von, .05, .035, .004, 0x8d7861);
  // Rahmen, Kreuz und Fensterbrett.
  const z = -tief / 2 + .01;
  for (const s of [-1, 1]) b.kasten(b.holz, fx + s * (fenster.breite / 2 + .02), fy, z, .06, fenster.hoehe + .1, D + .04, .004, 0x9c8a72);
  b.kasten(b.holz, fx, oben + .03, z, fenster.breite + .1, .07, D + .04, .004, 0x9c8a72);
  b.kasten(b.holz, fx, unten - .02, z + .05, fenster.breite + .16, .04, D + .14, .006, 0xa8967d);
  b.kasten(b.holz, fx, fy, z - .02, .04, fenster.hoehe, .05, .003, 0x9c8a72);
  b.kasten(b.holz, fx, fy + .06, z - .02, fenster.breite, .035, .05, .003, 0x9c8a72);
}

/** Balken der Zeichen im Raster 1 × 2: [x, y, liegend]. Je Buchstabe die gezeichneten Balken. */
const BALKEN: readonly (readonly [number, number, boolean])[] = [[0, 1, true], [.5, .5, false], [.5, -.5, false], [0, -1, true], [-.5, -.5, false], [-.5, .5, false], [0, 0, true]];
const ZEICHEN: Record<string, string> = { A: '012456', E: '03456', H: '12456', L: '345', P: '01456', U: '12345', 0: '012345', 1: '12', 2: '01346', 3: '01236', 4: '1256', 5: '02356', 7: '012', 8: '0123456', 9: '012356' };

/** Kennzeichen 52 × 11 cm, Vorderseite nach +z. */
function kennzeichen(b: Stubenbau, x: number, y: number, z: number, text: string, dreh = 0) {
  const blech = lack(b, 0xb9b8b0, .5, .3), blau = lack(b, 0x2b3f63, .55, .2), schwarz = lack(b, 0x25262a, .7), ab = b.gruppe.children.length;
  b.kasten(blech, 0, 0, 0, .52, .11, .004, .001); b.kasten(blau, -.237, 0, .0025, .042, .1, .001);
  [...text].forEach((c, i) => { for (const k of ZEICHEN[c] ?? '') { const [u, v, quer] = BALKEN[Number(k)]!; b.kasten(schwarz, -.185 + i * .058 + u * .034, v * .034, .0026, quer ? .038 : .009, quer ? .009 : .036, .0012); } });
  const lage = new THREE.Matrix4().makeRotationZ(dreh).setPosition(x, y, z);
  for (const o of b.gruppe.children.slice(ab)) o.applyMatrix4(lage);
}

/** Eine Scheibe fehlt: vier Kennzeichen überlappend von innen auf den Rahmen genagelt. `s`/`o`: Feld links/rechts, unten/oben. */
function scheibenflicken(b: Stubenbau, s: -1 | 1, o: -1 | 1, texte: string[]) {
  for (const [i, text] of texte.entries()) kennzeichen(b, .936 + s * .237, 1.475 + o * .215 - .165 + i * .102, -2.115 - i * .003, text, (b.zufall() - .5) * .03);
}

/** Zimmertür mit Füllungen, liegend. Oberkante auf `y`. */
function tuerblatt(b: Stubenbau, y: number, lang: number, tief: number) {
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
function kabeltrommel(b: Stubenbau) {
  for (const y of [.02, .42]) b.walze(b.holz, 0, y, 0, .27, .27, .04, 28).userData.ton = 0xb59a78;
  b.walze(b.holz, 0, .22, 0, .13, .13, .36, 20).userData.ton = 0x8f7758;
  for (let i = 0; i < 4; i++) b.walze(b.eisen, .19 * Math.cos(i * Math.PI / 2 + .4), .444, .19 * Math.sin(i * Math.PI / 2 + .4), .014, .014, .008, 6);
}

/** Mantel am Haken: Schultern oben schmal, unten weit, Falten nach unten tiefer. Rücken an der Wand bei z = 0. */
function mantel(b: Stubenbau, x: number, y: number, lang: number, farbe: number) {
  const tuch = b.stoff.clone(); tuch.color.set(farbe); tuch.side = THREE.DoubleSide;
  const punkt = (u: number, v: number): [number, number, number] => {
    const w = u * Math.PI * 2, weit = v < .16 ? .03 + .16 * Math.sin(v / .16 * Math.PI / 2) : .19 + .05 * v;
    const falte = .02 * v * Math.sin(7 * w + 2 * v) + .012 * v * Math.sin(13 * w), dick = .03 + .045 * Math.min(1, v * 4);
    return [x + (weit + falte) * Math.cos(w), y - v * lang - .01 * Math.sin(3 * w) * v, Math.max(.032, .055 + (dick + falte) * Math.sin(w))];
  };
  b.teil(tuch, bahn(72, 24, punkt), 0, 0, 0).name = 'Mantel';
  for (const s of [-1, 1]) b.teil(tuch, bahn(24, 16, (u, v) => {
    const w = u * Math.PI * 2, r = .055 - .012 * v + .006 * Math.sin(5 * w + 9 * v);
    return [x + s * (.17 + .05 * v) + r * Math.cos(w), y - .07 - v * lang * .62, .085 + .03 * v + r * Math.sin(w)];
  }), 0, 0, 0);
}

/** Hakenleiste, Rückseite an der Wand bei z = 0. */
function haken(b: Stubenbau, von: number, bis: number, y: number, n: number) {
  b.kasten(b.holz, (von + bis) / 2, y, .012, bis - von, .09, .024, .004, 0x8f7b63);
  for (let i = 0; i < n; i++) { const x = von + (i + .5) * (bis - von) / n; bogen(b, b.eisen, .006, [[x, y + .01, .024], [x, y + .005, .07], [x, y + .04, .085]]); }
}

/** Aufgeschossenes Seil am Haken. */
function seil(b: Stubenbau, x: number, y: number, r = .13) {
  const hanf = lack(b, 0xa08a62, .95);
  for (let i = 0; i < 5; i++) { const s = r + (b.zufall() - .5) * .03, ab = .55 + i * .03; bogen(b, hanf, .008, Array.from({ length: 16 }, (_, k): [number, number, number] => { const w = k / 16 * Math.PI * 2; return [x + s * .62 * Math.sin(w), y - s * ab * 2 + s * 2 * ab * Math.cos(w) * .98, .03 + i * .013]; }), true); }
}

/** Brett auf zwei Winkeln, Rückseite an der Wand bei z = 0, Oberkante auf `y`. */
function wandbrett(b: Stubenbau, x: number, y: number, lang: number) {
  b.kasten(b.holz, x, y - .014, .11, lang, .028, .22, .003, 0xa8937a).name = 'Wandbrett';
  for (const s of [-1, 1]) { b.kasten(b.eisen, x + s * lang * .38, y - .1, .006, .025, .16, .006); b.kasten(b.eisen, x + s * lang * .38, y - .032, .09, .025, .006, .17); }
}

/** Einmachglas mit Schraubdeckel, Boden auf `y`. */
function glas(b: Stubenbau, x: number, y: number, z: number, inhalt: number) {
  b.walze(lack(b, inhalt, .75), x, y + .05, z, .036, .036, .096, 16);
  b.walze(b.glas, x, y + .062, z, .041, .041, .124, 20);
  b.walze(b.eisen, x, y + .131, z, .038, .038, .016, 20);
}

function buecher(b: Stubenbau, x: number, y: number, z: number, farben: number[], dreh = 0) {
  let h = y;
  for (const f of farben) { const d = .022 + b.zufall() * .02, m = b.kasten(lack(b, f, .85), x, h + d / 2, z, .15 + b.zufall() * .03, d, .21 + b.zufall() * .03, .003); m.rotation.y = dreh + (b.zufall() - .5) * .4; h += d; }
}

/** Reviergrenzen auf einem alten Messtischblatt, mit Nägeln an der Wand bei z = 0. */
function karte(b: Stubenbau, x: number, y: number) {
  const papier = lack(b, 0xb9ab8a, .95), strich = lack(b, 0x6d5a41, .95), rot = lack(b, 0x7c3a2b, .9), gruen = lack(b, 0x8b9070, .95);
  b.kasten(papier, x, y, .006, .62, .46, .002);
  for (const [cx, cy, r] of [[-.17, .07, .1], [-.1, -.09, .08], [.18, .1, .07]]) b.teil(gruen, new THREE.CircleGeometry(r!, 9), x + cx!, y + cy!, .0075);
  for (let i = 0; i < 6; i++) bogen(b, strich, .0009, Array.from({ length: 8 }, (_, k): [number, number, number] => [x - .29 + k * .083, y - .19 + i * .07 + .025 * Math.sin(k * 1.1 + i * .6), .008]));
  bogen(b, rot, .0022, [[-.24, .14], [-.05, .17], [.06, .08], [.05, -.06], [-.09, -.16], [-.25, -.1]].map(([a, c]): [number, number, number] => [x + a!, y + c!, .0085]), true);
  for (const s of [-1, 1]) for (const t of [-1, 1]) b.walze(b.eisen, x + s * .295, y + t * .215, .01, .005, .005, .006, 8).rotation.x = Math.PI / 2;
}

/** Fernglas, liegend, Boden auf `y`. */
function fernglas(b: Stubenbau, x: number, y: number, z: number, dreh: number) {
  stelle(b, [x, y, z], dreh, () => {
    const gummi = lack(b, 0x474c3d, .7);
    for (const s of [-1, 1]) { b.walze(gummi, s * .035, .028, .03, .028, .022, .09, 16).rotation.x = Math.PI / 2; b.walze(gummi, s * .032, .026, -.045, .018, .018, .06, 14).rotation.x = Math.PI / 2; }
    b.kasten(gummi, 0, .028, 0, .03, .022, .05, .004);
  });
}

function stiefel(b: Stubenbau, x: number, z: number, dreh: number) {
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
function pritsche(b: Stubenbau, x: number, z: number, decke: number) {
  const ab = b.gruppe.children.length;
  stelle(b, [x, 0, z - .11], -Math.PI / 2, () => {
    feldbett(b, true);
    for (const o of b.gruppe.children.slice(ab)) if (o instanceof THREE.Mesh) {
      if (o.material.vertexColors) o.material.color.set(decke);
    }
  });
}

/** Zwei Lagen Paletten, darauf ein Strohsack und eine zurückgeschlagene Decke. Länge entlang z. */
function palettenbett(b: Stubenbau, x: number, z: number, decke: number) {
  for (const y of [0, .144]) for (const s of [-1, 1]) {
    for (let i = 0; i < 9; i++) b.kasten(b.holz, x, y + .133, z + s * .5 - .4 + i * .1, .82, .022, .078, .002, ton(b, 0xc9b190));
    for (const q of [-1, 0, 1]) { b.kasten(b.holz, x + q * .36, y + .011, z + s * .5, .1, .022, .9, .002, ton(b, 0xb79c7a)); for (const r of [-1, 0, 1]) b.kasten(b.holz, x + q * .36, y + .072, z + s * .5 + r * .39, .1, .1, .12, .002, ton(b, 0xb79c7a)); }
  }
  const sack = b.stoff.clone(); sack.color.set(0xa89878);
  huelle(b, sack, [x, .385, z], [.4, .1, .96], true);
  const kissen = b.stoff.clone(); kissen.color.set(0xbdb29c); huelle(b, kissen, [x, .53, z - .72], [.3, .075, .2], true);
  const wolle = b.stoff.clone(); wolle.color.set(decke); wolle.side = THREE.DoubleSide;
  b.teil(wolle, bahn(40, 60, (u, v) => {
    // Zum Raum hängt sie über, zur Wand ist sie eingeschlagen.
    const q = u * .98 - .62, a = Math.abs(q), l = z - .42 + v * 1.12, ueber = Math.max(0, a - .42), wurf = .012 * Math.sin(l * 9 + q * 5) + .008 * Math.sin(l * 21 - q * 8);
    return [x + Math.sign(q) * (Math.min(a, .42) + Math.min(ueber, .02) + .012 * Math.sin(l * 17) * Math.min(1, ueber * 9)), .5 - .03 * (a / .42) ** 4 * (a < .42 ? 1 : 0) - (a >= .42 ? .03 : 0) - ueber * .95 + Math.abs(wurf) + (v < .05 ? .03 * Math.sin(v / .05 * Math.PI) : 0), l];
  }), 0, 0, 0).name = 'Decke';
}

/** Petroleumlaterne und Becher; `laterneUndBecher` steht auf y = .40 bei x = −.797. Brennt als Arbeitslicht, Lichtstärke wie draußen (D1430). */
function laterne(b: Stubenbau, x: number, y: number, z: number, staerke = .4) {
  stelle(b, [x + .797, y - .40, z - .825], 0, () => laterneUndBecher(b));
  const licht = new THREE.PointLight(0xffaf61, LATERNE.candela * staerke, 0, 2);
  licht.position.set(x, y + .185, z);
  // Schatten wie im Torfstadel, sonst überstrahlt die Flamme ihr eigenes Gehäuse.
  licht.castShadow = true; licht.shadow.camera.near = .018; licht.shadow.camera.far = 6; licht.shadow.normalBias = .002; licht.shadow.mapSize.set(512, 512);
  b.gruppe.add(licht);
}

/** Ofen aus einer Gasflasche an der rechten Wand, Ofenrohr hindurch. Die Tür steht einen Spalt offen, daraus kommt der Schein. */
function flaschenofen(b: Stubenbau, x: number, z: number) {
  const guss = lack(b, 0x2f2c29, .7, .4), rost = lack(b, 0x6b4330, .9, .15), glut = new THREE.MeshBasicMaterial({ color: 0xff8a3c, toneMapped: false });
  b.teil(guss, new THREE.LatheGeometry([[0, .16], [.13, .16], [.18, .2], [.18, .7], [.176, .72], [0, .725]].map(([r, h]) => new THREE.Vector2(r, h)), 32), x, 0, z).name = 'Ofen';
  b.walze(rost, x, .735, z, .2, .2, .012, 32);
  for (let i = 0; i < 3; i++) { const w = i * 2.094 + .5; bogen(b, b.eisen, .014, [[x + .12 * Math.cos(w), .2, z + .12 * Math.sin(w)], [x + .2 * Math.cos(w), 0, z + .2 * Math.sin(w)]]); }
  stelle(b, [x, 0, z], -.55, () => {
    b.teil(glut, new THREE.PlaneGeometry(.17, .15), 0, .42, .181).castShadow = false;
    for (const s of [-1, 1]) { b.kasten(rost, s * .098, .42, .178, .025, .2, .03, .003); b.kasten(rost, 0, .42 + s * .088, .178, .2, .025, .03, .003); }
    b.kasten(guss, -.052, .42, .2, .1, .17, .012, .004); b.walze(b.messing, -.02, .42, .218, .008, .008, .05);
  });
  // Rohr hinter der Kochplatte nach oben, mit Knie in die rechte Wand.
  const h = 1.86; b.walze(rost, x + .1, (.74 + h) / 2, z - .06, .055, .055, h - .74, 20);
  for (const y of [1.05, 1.45]) b.walze(rost, x + .1, y, z - .06, .059, .059, .03, 20);
  bogen(b, rost, .056, [[x + .1, h - .03, z - .06], [x + .11, h + .05, z - .06], [x + .18, h + .09, z - .06], [2.56, h + .09, z - .06]]);
  b.walze(rost, 2.532, h + .09, z - .06, .1, .1, .012, 24).rotation.z = Math.PI / 2;
  const licht = new THREE.PointLight(0xff8f45, 2.6, 0, 2); licht.position.set(x - .16, .42, z + .32); b.gruppe.add(licht);
}

/** Emailletopf mit Deckel, Boden auf `y`. */
function topf(b: Stubenbau, x: number, y: number, z: number, farbe = 0x6f7f86) {
  const email = lack(b, farbe, .4), rand = lack(b, 0x23262a, .5);
  b.walze(email, x, y + .065, z, .105, .1, .13, 28); b.walze(rand, x, y + .131, z, .109, .109, .008, 28); b.walze(email, x, y + .142, z, .06, .106, .018, 28); b.walze(rand, x, y + .162, z, .014, .01, .022, 12);
  for (const s of [-1, 1]) bogen(b, rand, .006, [[x + s * .1, y + .1, z - .035], [x + s * .135, y + .1, z - .02], [x + s * .135, y + .1, z + .02], [x + s * .1, y + .1, z + .035]]);
}

/** Kommode, unterste Lade fehlt und dient offen als Fach. Oberkante auf .8. */
function kommode(b: Stubenbau, x: number, z: number) {
  const L = 1.02, T = .46, lack1 = 0xc7b799;
  b.kasten(b.holz, x, .785, z, L + .05, .03, T + .04, .005, 0xd0c1a4).name = 'Tischplatte';
  for (const s of [-1, 1]) b.kasten(b.holz, x + s * (L / 2 - .012), .41, z, .024, .72, T, .002, lack1);
  b.kasten(b.holz, x, .41, z - T / 2 + .01, L, .72, .012, 0, 0x7d6d59);
  for (const y of [.06, .29, .53]) b.kasten(b.holz, x, y, z, L - .05, .02, T - .02, 0, 0x9a8a72);
  for (const y of [.41, .65]) { b.kasten(b.holz, x, y, z + T / 2 + .004, L - .035, .215, .022, .004, ton(b, lack1, .85)); for (const s of [-1, 1]) { b.walze(b.messing, x + s * .27, y, z + T / 2 + .03, .015, .01, .03, 14).rotation.x = Math.PI / 2; } }
  for (const s of [-1, 1]) b.kasten(b.holz, x + s * (L / 2 - .05), .025, z + T / 2 - .05, .06, .05, .06, .002, lack1);
}

/** Schreibtisch aus Stahlblech, aus einem Büro geholt. Ein Fuß fehlt, darunter liegen Ziegel. Oberkante auf .74. */
function buerotisch(b: Stubenbau, x: number, z: number) {
  const L = 1.5, T = .7, grau = lack(b, 0x7c8580, .5, .35), kante = lack(b, 0x4b504d, .5, .4), ziegel = lack(b, 0x8a5644, .95);
  b.kasten(lack(b, 0x5c4a3a, .6), x, .725, z, L, .03, T, .004).name = 'Tischplatte'; b.kasten(kante, x, .705, z, L + .01, .012, T + .01, .003);
  b.kasten(grau, x - L / 2 + .22, .39, z, .42, .62, T - .06, .006);
  for (let i = 0; i < 3; i++) { const y = .6 - i * .2; b.kasten(grau, x - L / 2 + .22, y, z + T / 2 - .028, .39, .185, .016, .004); b.kasten(kante, x - L / 2 + .22, y + .05, z + T / 2 - .014, .12, .018, .016, .004); }
  for (const s of [-1, 1]) b.kasten(kante, x + L / 2 - .05, .35 + (s > 0 ? .06 : 0), z + s * (T / 2 - .06), .04, .7 - (s > 0 ? .12 : 0), .04, .003);
  for (const y of [.03, .09]) b.kasten(ziegel, x + L / 2 - .06, y, z + T / 2 - .07, .24, .058, .115, .004).rotation.y = y * 2;
  for (const s of [-1, 1]) b.kasten(kante, x - L / 2 + .22 + s * .16, .04, z + T / 2 - .1, .04, .08, .04);
}

/** Vordersitz aus einem Auto auf zwei Kanthölzern, Blick nach +z. */
function autositz(b: Stubenbau) {
  const bezug = b.stoff.clone(); bezug.color.set(0x5b5f63); const wange = lack(b, 0x2c2d30, .75);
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
function gehoern(b: Stubenbau, x: number, y: number, gross = 1) {
  const horn = lack(b, 0x5f4a36, .85), bein = lack(b, 0xbcae92, .8);
  b.kasten(b.holz, x, y, .01, .13 * gross, .2 * gross, .02, .008, 0x7d6448); b.kasten(bein, x, y + .04 * gross, .028, .038 * gross, .06 * gross, .026, .011);
  for (const s of [-1, 1]) {
    const p = (a: number, h: number, v: number): [number, number, number] => [x + s * a * gross, y + h * gross, .03 + v * gross];
    bogen(b, horn, .009 * gross, [p(.018, .06, 0), p(.045, .13, .02), p(.065, .2, .035), p(.06, .29, .03)]);
    bogen(b, horn, .006 * gross, [p(.052, .15, .025), p(.066, .18, .07), p(.07, .22, .085)]); bogen(b, horn, .006 * gross, [p(.064, .21, .034), p(.09, .24, .02), p(.095, .28, .005)]);
  }
}

/** Fischernetz an drei Nägeln, durchhängend. Rückseite an der Wand bei z = 0. */
function netz(b: Stubenbau, x: number, y: number, lang: number, hoch: number) {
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
function leine(b: Stubenbau, a: [number, number, number], c: [number, number, number], tuecher: [number, number, number, number][]) {
  const auf = (t: number): [number, number, number] => [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t - .22 * t * (1 - t), a[2] + (c[2] - a[2]) * t];
  bogen(b, lack(b, 0xa08a62, .95), .003, Array.from({ length: 12 }, (_, i) => auf(i / 11)));
  const l = Math.hypot(c[0] - a[0], c[2] - a[2]), q = [-(c[2] - a[2]) / l, (c[0] - a[0]) / l];
  for (const [t, breit, lang, farbe] of tuecher) {
    const tuch = b.stoff.clone(); tuch.color.set(farbe); tuch.side = THREE.DoubleSide;
    b.teil(tuch, bahn(28, 18, (u, v) => { const [x, y, z] = auf(t + (u - .5) * breit / l), w = (.012 + .02 * v) * Math.sin(u * 15 + v * 1.5); return [x + q[0]! * w, y - v * lang + .008 * Math.sin(u * 8), z + q[1]! * w]; }), 0, 0, 0).name = 'Tuch';
    for (const s of [-1, 1]) { const [x, y, z] = auf(t + s * breit * .42 / l); b.kasten(b.holz, x, y - .012, z, .012, .07, .016, .002, 0xd0ba96); }
  }
}

/** Zinkwanne, Boden auf 0. */
function wanne(b: Stubenbau, x: number, z: number) {
  const zink = lack(b, 0x8b918f, .5, .45); zink.side = THREE.DoubleSide;
  b.teil(zink, bahn(48, 6, (u, v) => { const w = u * Math.PI * 2, r = .3 + .06 * v; return [x + r * 1.25 * Math.cos(w), v * .27, z + r * Math.sin(w)]; }), 0, 0, 0);
  bogen(b, zink, .009, Array.from({ length: 28 }, (_, i): [number, number, number] => { const w = i / 28 * Math.PI * 2; return [x + .45 * Math.cos(w), .27, z + .36 * Math.sin(w)]; }), true);
  b.walze(lack(b, 0x56666a, .12), x, .19, z, .335, .335, .004, 40).scale.x = 1.24;
}

/** Bündel getrockneter Kräuter, kopfüber an der Schnur, Aufhängung auf `y`. */
function kraeuter(b: Stubenbau, x: number, y: number, z: number, farbe: number) {
  const kraut = lack(b, farbe, .95), hanf = lack(b, 0xa08a62, .95);
  b.walze(hanf, x, y - .04, z, .0025, .0025, .08, 6); b.walze(hanf, x, y - .09, z, .014, .012, .02, 10);
  for (let i = 0; i < 14; i++) {
    const w = b.zufall() * 6.28, r = .02 + .05 * b.zufall(), l = .16 + .1 * b.zufall();
    bogen(b, kraut, .0025, [[x, y - .08, z], [x + r * .5 * Math.cos(w), y - .08 - l * .5, z + r * .5 * Math.sin(w)], [x + r * Math.cos(w), y - .08 - l, z + r * Math.sin(w)]]);
    b.teil(kraut, new THREE.IcosahedronGeometry(.012 + .01 * b.zufall(), 0), x + r * Math.cos(w), y - .08 - l * (.7 + .3 * b.zufall()), z + r * Math.sin(w));
  }
}

/** Strichliste in Fünferbündeln, Kohle auf Putz bei z = 0. */
function striche(b: Stubenbau, x: number, y: number, reihen: number[]) {
  const kohle = lack(b, 0x2a2622, 1);
  for (const [r, n] of reihen.entries()) for (let i = 0; i < n; i++) {
    const g = Math.floor(i / 5), k = i % 5;
    const m = b.kasten(kohle, x + g * .15 + (k < 4 ? k * .024 : .036), y - r * .1 + (b.zufall() - .5) * .006, .0015, .005, k < 4 ? .066 : .115, .002);
    m.rotation.z = k < 4 ? (b.zufall() - .5) * .18 : 1.0;
  }
}

/** Blechkanister 20 l mit drei Griffen und Prägekreuz, Boden auf `y`. */
function kanister(b: Stubenbau, x: number, y: number, z: number, dreh: number, farbe = 0x5a6147) {
  stelle(b, [x, y, z], dreh, () => {
    const blech = lack(b, farbe, .55, .25);
    b.kasten(blech, 0, .2, 0, .345, .4, .165, .03);
    for (const s of [-1, 1]) { for (const w of [-1, 1]) b.kasten(blech, 0, .2, s * .084, .34, .018, .008, .003).rotation.z = w * .8; }
    for (const s of [-1, 0, 1]) bogen(b, blech, .008, [[-.1, .395, s * .045], [-.09, .44, s * .045], [.05, .44, s * .045], [.06, .395, s * .045]]);
    b.walze(blech, .125, .42, 0, .028, .03, .05, 14).rotation.z = -.35;
  });
}

/** Trinkflasche aus Kunststoff, halb voll. */
function flasche(b: Stubenbau, x: number, y: number, z: number) {
  b.walze(lack(b, 0x8fa6a8, .2), x, y + .07, z, .038, .038, .13, 14);
  const pet = lack(b, 0xb4ccd0, .16); pet.transparent = true; pet.opacity = .34; pet.depthWrite = false;
  b.walze(pet, x, y + .11, z, .042, .042, .22, 16); b.walze(pet, x, y + .245, z, .014, .042, .05, 16);
  b.walze(lack(b, 0x3f5f86, .5), x, y + .28, z, .015, .015, .02, 12);
}

/** Radkappe als Schale, Boden auf `y`. */
function radkappe(b: Stubenbau, x: number, y: number, z: number, inhalt: number) {
  b.teil(lack(b, 0xa9a9a4, .35, .6), new THREE.LatheGeometry([[0, .004], [.07, .004], [.12, .022], [.17, .05], [.176, .056], [.168, .056], [.115, .03], [0, .012]].map(([r, h]) => new THREE.Vector2(r, h)), 32), x, y, z);
  for (let i = 0; i < 9; i++) b.teil(lack(b, inhalt, .8), new THREE.IcosahedronGeometry(.026 + .008 * b.zufall(), 1), x + .085 * Math.cos(i * 2.4) * Math.sqrt(i / 9), y + .042, z + .085 * Math.sin(i * 2.4) * Math.sqrt(i / 9));
}

/** Verkehrsschild rund, Rückseite nach unten: Oberkante auf `y` als Tischplatte. */
function schildplatte(b: Stubenbau, x: number, y: number, z: number) {
  b.walze(lack(b, 0x9a3a30, .55, .2), x, y - .004, z, .3, .3, .006, 40); b.walze(lack(b, 0xc9c6bb, .55, .2), x, y - .001, z, .225, .225, .005, 40);
}

/** Speichenrad an der Wand, Achse nach vorn. */
function laufrad(b: Stubenbau, x: number, y: number) {
  const chrom = lack(b, 0x9b9b97, .4, .6), gummi = lack(b, 0x2a2a28, .85);
  b.teil(gummi, new THREE.TorusGeometry(.33, .017, 8, 48), x, y, .05); b.teil(chrom, new THREE.TorusGeometry(.308, .009, 6, 48), x, y, .05);
  b.walze(chrom, x, y, .05, .013, .013, .055, 12).rotation.x = Math.PI / 2;
  for (let i = 0; i < 24; i++) { const w = i / 24 * Math.PI * 2, v = w + (i % 2 ? .25 : -.25); bogen(b, chrom, .0014, [[x + .02 * Math.cos(v), y + .02 * Math.sin(v), .05 + (i % 4 < 2 ? .03 : -.03)], [x + .3 * Math.cos(w), y + .3 * Math.sin(w), .05]]); }
}

/** Angelruten schräg auf zwei Nägeln. */
function angeln(b: Stubenbau, x: number, y: number, n: number) {
  for (let i = 0; i < n; i++) {
    const v = i * .09;
    bogen(b, lack(b, [0x7a6238, 0x5a4630, 0x86754e][i % 3]!, .6), .007, [[x - .75, y - v - .02, .03], [x, y - v + .015, .035], [x + .85, y - v - .015, .03]]);
    b.walze(lack(b, 0x2f3030, .4, .4), x - .5, y - v - .045, .05, .028, .028, .035, 16).rotation.x = Math.PI / 2;
  }
  for (const s of [-.4, .4]) for (let i = 0; i < n; i++) b.walze(b.eisen, x + s, y - i * .09 - .012, .03, .004, .004, .06, 6).rotation.x = Math.PI / 2;
}

/** Schlüssel an Nägeln. */
function schluesselbrett(b: Stubenbau, x: number, y: number) {
  b.kasten(b.holz, x, y, .01, .5, .26, .02, .004, 0x8a765e);
  for (let r = 0; r < 2; r++) for (let i = 0; i < 6; i++) {
    if (b.zufall() < .2) continue;
    const a = x - .2 + i * .08, h = y + .08 - r * .12, m = i % 2 ? b.messing : b.eisen;
    b.walze(b.eisen, a, h, .03, .003, .003, .03, 6).rotation.x = Math.PI / 2;
    b.teil(m, new THREE.TorusGeometry(.012, .003, 6, 16), a, h - .012, .034); b.kasten(m, a, h - .048, .034, .006, .05, .004); b.kasten(m, a + .007, h - .066, .034, .012, .01, .003);
  }
}

/** Zugenähte Säcke, liegend gestapelt. `y` ist die Mitte der Lage. */
function sack(b: Stubenbau, x: number, y: number, z: number, farbe: number, dreh = 0) {
  const tuch = b.stoff.clone(); tuch.color.set(farbe);
  stelle(b, [x, y, z], dreh, () => { huelle(b, tuch, [0, 0, 0], [.33, .1, .2], true); for (const s of [-1, 1]) b.kasten(lack(b, 0x6a5c44, .95), s * .3, .012, 0, .006, .012, .3, .002); });
}

/** Schultertrage zum Wasserholen, an zwei Haken. */
function trage(b: Stubenbau, x: number, y: number) {
  bogen(b, b.holz, .024, [[x - .5, y - .05, .05], [x - .22, y + .01, .06], [x, y + .03, .09], [x + .22, y + .01, .06], [x + .5, y - .05, .05]]);
  for (const s of [-1, 1]) { bogen(b, lack(b, 0xa08a62, .95), .005, [[x + s * .46, y - .02, .05], [x + s * .465, y - .25, .045], [x + s * .46, y - .48, .05]]); bogen(b, b.eisen, .005, [[x + s * .46, y - .48, .05], [x + s * .49, y - .52, .05], [x + s * .46, y - .55, .05], [x + s * .44, y - .52, .05]]); }
}

type Raumbau = (b: Stubenbau, rechts: (tu: () => void) => void) => Stellplatz[];
/** `rechts` baut an der rechten Wand: x läuft vom Fenster nach vorn, z zeigt in den Raum. */
export const RAEUME: Record<string, Raumbau> = {
  /** „Bis zur Kante da vorn ist es mein Revier.“ Karte mit rotem Strich, Fernglas am Fenster, Rehkronen, alles griffbereit. */
  'dorf-foerster': (b, rechts) => {
    const tisch = 2 * KISTE + .056;
    stelle(b, [.98, 0, -1.72], 0, () => tuerblatt(b, tisch, 1.72, .72));
    laterne(b, .6, tisch, -1.72); fernglas(b, 1.12, tisch, -1.56, .5); buecher(b, 1.5, tisch, -1.78, [0x4a5a45, 0x6b4a35, 0x8a7d62], .2);
    stelle(b, [.86, 0, -.72], .3, () => kabeltrommel(b)); stiefel(b, 1.575, -1.12, -.5);
    scheibenflicken(b, -1, 1, ['PA4187', 'HE2059', 'LA7312', 'PE845']); pritsche(b, 2.12, -1.05, 0x8d9a7c);
    rechts(() => { haken(b, -.75, .1, 1.72, 3); mantel(b, -.28, 1.72, .92, 0x6a7356); seil(b, .06, 1.72, .11); karte(b, .6, 1.34); gehoern(b, .36, 1.78, 1.1); gehoern(b, .62, 1.8, 1.25); gehoern(b, .9, 1.78, 1); });
    return [['kiste', .42, 0, -1.72], ['kiste', .42, KISTE, -1.72, .06], ['kiste', 1.31, 0, -1.72], ['kiste', 1.31, KISTE, -1.72, -.05]];
  },
  /** Sie zählt nachts die Tiere und schreibt jeden Morgen eine andere Zahl an die Wand. Sie kocht Sud: Ofen, Topf, Kräuter, Gläser. */
  'dorf-alte': (b, rechts) => {
    kommode(b, .88, -1.88); radkappe(b, .62, .8, -1.82, 0x7b8a4a); for (const [i, f] of [0x6a4a2c, 0x74762f, 0x5a2f2a].entries()) glas(b, .96 + i * .12, .8, -1.94 + i % 2 * .07, f);
    flaschenofen(b, 2.18, -.92); topf(b, 2.12, .741, -.88);
    stelle(b, [.8, 0, -.78], .7, () => kabeltrommel(b)); pritsche(b, 2.12, .72, 0xc7aab6);
    bogen(b, lack(b, 0xa08a62, .95), .003, [[1.35, 2.2, -2.1], [1.9, 2.13, -1.8], [2.52, 2.2, -1.5]]);
    for (const [i, f] of [0x6f7446, 0x7d6a45, 0x5c6a3f, 0x84703f].entries()) { const u = i / 3; kraeuter(b, 1.5 + u * .85, 2.2 - .05 * Math.sin(Math.PI * (.15 + .7 * u)), -2.0 + u * .5, f); }
    rechts(() => { wandbrett(b, .5, 1.8, .86); for (const [i, f] of [0x7a4a2a, 0x59602f, 0x8a6a3a, 0x4a3527, 0x6f7a3c, 0x8a4a35].entries()) glas(b, .18 + i * .125, 1.8, .11, f);
      striche(b, .2, 1.52, [23, 25, 19, 24, 21]); });
    return [];
  },
  /** „Bloß nach dem Wetter“: Fernglas am Fenster, Angeln und Netz an der Wand, Stiefel bereit, im Autositz schaut er dem Wasser zu. */
  'dorf-bursche': (b, rechts) => {
    const tisch = 2 * KISTE + .012;
    schildplatte(b, 1.42, tisch, -1.72); fernglas(b, 1.36, tisch + .003, -1.64, -.4); flasche(b, 1.56, tisch + .003, -1.82);
    stelle(b, [.74, 0, -1.2], 2.2, () => autositz(b)); stiefel(b, 1.22, -1.05, .5); kanister(b, 1.98, 0, -1.98, .1, 0x7a3c30);
    palettenbett(b, 2.085, -.56, 0x5f7486); scheibenflicken(b, 1, -1, ['A2075', 'EL931', 'UE4408', 'HA712']);
    rechts(() => { angeln(b, .1, 2.12, 2); netz(b, -.05, 1.84, 1, .62); laufrad(b, .82, 1.45); });
    return [['kiste', 1.42, 0, -1.72], ['kiste', 1.42, KISTE, -1.72, .08]];
  },
  /** Trägt Wasser vom Bach herauf: Eimer, Kanister, Flaschen, Wanne und die Schultertrage. Wäsche trocknet am Fenster. */
  'dorf-magd': (b, rechts) => {
    wandbrett(b, .94, .84, 1.3); for (const o of b.gruppe.children.slice(-5)) o.position.z -= 2.14;
    for (let i = 0; i < 7; i++) flasche(b, .46 + i * .12, .84, -1.966);
    wanne(b, 1.6, -1.56); kanister(b, .64, 0, -1.92, .1, 0x46607a); kanister(b, 1.02, 0, -1.94, -.1, 0xb0a890);
    palettenbett(b, 2.085, -.24, 0x8a6a58); leine(b, [1.45, 2.12, -2.12], [2.52, 2.08, -.7], [[.22, .34, .5, 0xb3aa98], [.52, .3, .42, 0x8f9aa0], [.8, .32, .62, 0xa58a74]]);
    rechts(() => { trage(b, .62, 1.72); kennzeichen(b, .6, 1.17, .012, 'PAHU21', .01); });
    return [['eimer', .6, 0, -.86, .4], ['eimer', .96, 0, -1.14, 1.9]];
  },
  /** „Tor zu.“ Schlüssel, Werkzeug und Saatgut gehören ihr, und sie weiß von jedem Stück, wo es ist. Der Tisch kommt aus einem Büro. */
  'hof-tremmel': (b, rechts) => {
    buerotisch(b, 1.1, -1.76); laterne(b, .58, .74, -1.8); buecher(b, 1.045, .74, -1.7, [0x3a3f4a, 0x5a3a30, 0x4b4a38], .1);
    sack(b, .8, .1, -.92, 0x9a8a68, .1); sack(b, .78, .29, -.94, 0x85785c, -.12); sack(b, .82, .47, -.9, 0xa39372, .2);
    // Regal längs der rechten Wand: Gläser mit Saatgut, Rechnungsbücher, Konserven.
    for (const [i, f] of [0x8a6a3a, 0x59602f, 0xa08a5a, 0x6a4a2c, 0x7a7a4a].entries()) glas(b, 2.38, REGAL[4]!, -.26 + i * .13, f);
    for (const [i, f] of [0x4a3a30, 0x2f3b45, 0x5b5a3c].entries()) buecher(b, 2.33, REGAL[3]!, -.2 + i * .3, [f, 0x6f6450, f], 1.4);
    for (let i = 0; i < 7; i++) { const z = -.26 + i * .11; if (i !== 3) { b.walze(lack(b, 0x9a9a94, .4, .6), 2.38, REGAL[2]! + .055, z, .042, .042, .11, 18); b.walze(lack(b, i % 2 ? 0x7a3c30 : 0x4a6048, .8), 2.38, REGAL[2]! + .055, z, .0425, .0425, .08, 18); } }
    for (const s of [-.16, .22]) topf(b, 2.33, REGAL[1]!, .12 + s, s < 0 ? 0x8a8f8a : 0x5f4a3a); topf(b, 2.33, REGAL[5]!, .3, 0x7d6a50);
    scheibenflicken(b, 1, 1, ['HEL902', 'PA7741', 'E5180', 'LA338']);
    rechts(() => { schluesselbrett(b, -.42, 1.6); haken(b, -.05, .2, 1.78, 2); mantel(b, .08, 1.78, .95, 0x6f5744); });
    return [['werkzeugkasten', 1.5, .74, -1.76, -.15], ['saege', .86, .74, -1.5, 1.4], ['regal', 2.38, 0, .12, -Math.PI / 2]];
  },
};

export function baueEinrichtung(art: InnenArt, id: string, fenster: { mitte: [number, number, number]; breite: number; hoehe: number }): Einrichtung {
  const bau = new Stubenbau(1745 + id.length * 31 + id.charCodeAt(id.length - 1)), { b, t } = RAUM[art];
  wohnraum(bau, art, fenster);
  const plaetze = RAEUME[id]!(bau, tu => stelle(bau, [b / 2 - .06, 0, -t * .18], -Math.PI / 2, tu));
  return { bau, plaetze };
}

/** Bilder und Modelle nachreichen; endet auch, wenn etwas fehlt. */
export async function ladeEinrichtung({ bau, plaetze }: Einrichtung, signal: AbortSignal): Promise<void> {
  bau.buendeln();
  const fertig = await Promise.allSettled([
    beziehe([bau.holz], '/material/dorf-holz.webp', 'map', signal), beziehe([bau.holz], '/material/dorf-holz-relief.webp', 'normalMap', signal),
    beziehe([bau.putz], '/stuben/putz.webp', 'map', signal), beziehe([bau.putz], '/stuben/putz-normal.webp', 'normalMap', signal),
    ...plaetze.map(p => ladeModell(bau, p, signal, true))]);
  if (!signal.aborted) for (const e of fertig) if (e.status === 'rejected') console.warn('Stube ohne Ausstattungsdetail', e.reason);
}
