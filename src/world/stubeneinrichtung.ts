/**
 * BRACHLAND: Einrichtung der einfachen Stuben (D1745), des Warts und der neun Zufluchten (D1762), nur mit `?einrichtung=1`.
 *
 * Fünfzig Jahre nach dem Zusammenbruch wohnt man mit dem, was übrig ist: Türblatt als Tisch, Autositz als Sessel, Kennzeichen
 * statt Fensterscheibe. Raummaße, Fenster, Kamera und Standort der Person kommen unverändert aus `stube.ts`; hier entstehen Wände
 * und Möbel aus den Werkstoffen des Stubenbilds (`stubenbau.ts`) und den vorhandenen Modellen in `public/stuben`.
 *
 * Die Kamera zeigt bei Bewohnern nur das Fenster links hinter der Person und die rechte Wand (`.38` der Bildbreite gehören dem
 * Dialog). In den Zufluchten steht niemand, dort sieht man Rückwand und linke Wand. Dort steht die Einrichtung, der Rest des Raums
 * bleibt frei. Was der Ortstext an die Tür oder über den Eingang setzt (Liste, Zettel, Kreidezahl), liegt hinter der Kamera und fehlt.
 * Alle Maße in m als Setzung.
 */
import * as THREE from 'three';
import { bahn, bogen, feldbett, huelle, laterneUndBecher } from './stadellager.js';
import { BALLEN, heuhalm, heustapel, milchkanne } from '../ui/buehnengeraet.js';
import { norduferboot } from './norduferboot.js';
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

/** Rahmen, Kreuz und Fensterbrett in der Rückwand. */
function fensterrahmen(b: Stubenbau, tief: number, fenster: { mitte: [number, number, number]; breite: number; hoehe: number }) {
  const [fx, fy] = fenster.mitte, D = .12, oben = fy + fenster.hoehe / 2, unten = fy - fenster.hoehe / 2;
  const z = -tief / 2 + .01;
  for (const s of [-1, 1]) b.kasten(b.holz, fx + s * (fenster.breite / 2 + .02), fy, z, .06, fenster.hoehe + .1, D + .04, .004, 0x9c8a72);
  b.kasten(b.holz, fx, oben + .03, z, fenster.breite + .1, .07, D + .04, .004, 0x9c8a72);
  b.kasten(b.holz, fx, unten - .02, z + .05, fenster.breite + .16, .04, D + .14, .006, 0xa8967d);
  b.kasten(b.holz, fx, fy, z - .02, .04, fenster.hoehe, .05, .003, 0x9c8a72);
  b.kasten(b.holz, fx, fy + .06, z - .02, fenster.breite, .035, .05, .003, 0x9c8a72);
}

/** Dielen, Täfer, Putz und Balken in den Maßen von `baueStube`, mit derselben Fensteröffnung. */
function wohnraum(b: Stubenbau, art: InnenArt, fenster: { mitte: [number, number, number]; breite: number; hoehe: number }) {
  const { b: breit, t: tief, h: hoch } = RAUM[art], D = .12, [fx, fy] = fenster.mitte;
  b.holz.color.set(0xf2dcc0); b.putz.color.set(0xe9e2d4);
  const unten = fy - fenster.hoehe / 2, oben = fy + fenster.hoehe / 2, links = fx - fenster.breite / 2, rechts = fx + fenster.breite / 2;
  // Die letzte Diele endet in der Wand.
  for (let x = -breit / 2; x < breit / 2 - .01; x += .19) { const w = Math.min(.187, breit / 2 + .125 - x); b.kasten(b.holz, w < .187 ? x + w / 2 : x + .095, -.02, 0, w, .04, tief, .002, ton(b, 0xb7a58f, .6)); }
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
  fensterrahmen(b, tief, fenster);
}

/** D1762. Hülle aus Brettern für Schuppen, Stadel und Blockhütte. `ton` färbt das Holz, `nass` dunkelt die Bretter bis zu dieser Höhe. */
interface Bretterhuelle { ton: number; stehend?: boolean; dielen?: boolean; nass?: number; staender?: number[]; /** Offenes Tor in der Rückwand: von, bis, Höhe. */ tor?: [number, number, number] }
function bretterraum(b: Stubenbau, art: InnenArt, fenster: { mitte: [number, number, number]; breite: number; hoehe: number }, h: Bretterhuelle) {
  const { b: breit, t: tief, h: hoch } = RAUM[art], D = .12, [fx, fy] = fenster.mitte;
  b.holz.color.set(h.ton); b.torf.color.set(0x9a8a78);
  const unten = fy - fenster.hoehe / 2, oben = fy + fenster.hoehe / 2, links = fx - fenster.breite / 2, rechts = fx + fenster.breite / 2;
  if (h.dielen) for (let x = -breit / 2; x < breit / 2 - .01; x += .2) b.kasten(b.holz, x + .1, -.02, 0, .197, .04, tief, .002, ton(b, 0xc2ad92, .7));
  else {
    // Gestampfte Erde, höchstens 6 mm uneben und nirgends über y = 0. Die Bildkarte liegt in Metern.
    const g = bahn(40, 30, (u, v) => { const x = (u - .5) * breit, z = (.5 - v) * tief; return [x, -.003 * (1 + Math.sin(3.1 * x + 1.7 * Math.sin(2.3 * z)) * Math.cos(2.7 * z + x)), z]; }), { uv, position: p } = g.attributes;
    for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 1.6, p.getZ(i) / 1.6);
    b.teil(b.torf, g, 0, 0, 0).name = 'Boden';
  }
  for (let x = -breit / 2; x < breit / 2 - .01; x += .25) b.kasten(b.holz, x + .125, hoch + .03, 0, .246, .05, tief, 0, ton(b, 0x7d6d5c));
  for (let z = -tief / 2 + .5; z < tief / 2; z += h.stehend ? 1.3 : .9) b.kasten(b.holz, 0, hoch - .08, z, breit - D, .16, .14, .004, ton(b, 0x94806a));
  const wand = (von: number, bis: number, u: number, o: number, setze: (m: number, y: number, w: number, h: number, farbe: number) => void) => {
    if (bis - von < .01 || o - u < .01) return;
    const farbe = (y: number) => ton(b, h.nass && y < h.nass ? 0x7c7468 : 0xb9a68e, .62);
    if (h.stehend) { const n = Math.max(1, Math.round((bis - von) / .2)), w = (bis - von) / n; for (let i = 0; i < n; i++) setze(von + (i + .5) * w, (u + o) / 2, w - .003 - .004 * b.zufall(), o - u, farbe(9)); }
    // Lagen auf durchgehenden Höhen, damit die Fugen neben und unter dem Fenster fluchten.
    else for (let y = 0; y < o - .01; y += .2) { const s = Math.max(u, y), e = Math.min(o, y + .2); if (e - s > .01) setze((von + bis) / 2, (s + e) / 2, bis - von, e - s - .004, farbe(y)); }
  };
  const [tv, tb, th] = h.tor ?? [links, links, 0], ganz = breit / 2 + D / 2;
  for (const [von, bis, u, o] of [[-ganz, tv, 0, hoch], [tv, tb, th, hoch], [tb, links, 0, hoch], [rechts, ganz, 0, hoch], [links, rechts, 0, unten], [links, rechts, oben, hoch]] as const)
    wand(von, bis, u, o, (m, y, w, hh, f) => b.kasten(b.holz, m, y, -tief / 2, w, hh, D, 0, f));
  for (const s of [-1, 1]) wand(-tief / 2 + D / 2, tief / 2, 0, hoch, (m, y, w, hh, f) => b.kasten(b.holz, s * breit / 2, y, m, D, hh, w, 0, f));
  // Ständer in den Ecken; im Stadel auch vor der Wand, mit Kopfband.
  for (const s of [-1, 1]) b.kasten(b.holz, s * (breit / 2 - .12), hoch / 2, -tief / 2 + .12, .12, hoch, .12, .005, 0x9a856d);
  for (const x of h.staender ?? []) {
    b.kasten(b.holz, x, hoch / 2, -tief / 2 + .13, .15, hoch, .14, .006, ton(b, 0x9a856d));
    for (const s of [-1, 1]) if (Math.abs(x + s * .36) + .4 < breit / 2) b.kasten(b.holz, x + s * .36, hoch - .5, -tief / 2 + .125, 1.02, .11, .1, .004, 0x8d7861).rotation.z = -s * .8;
  }
  if (h.tor) for (const x of [tv, tb]) b.kasten(b.holz, x, th / 2, -tief / 2, .1, th, D + .05, .005, 0x9a856d);
  if (h.tor) b.kasten(b.holz, (tv + tb) / 2, th + .05, -tief / 2, tb - tv + .1, .1, D + .05, .005, 0x9a856d);
  fensterrahmen(b, tief, fenster);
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

/** Nagel in der Wand bei z = 0. */
const nagel = (b: Stubenbau, x: number, y: number, lang = .04) => { b.walze(b.eisen, x, y, lang / 2 + .002, .004, .004, lang, 8).rotation.x = Math.PI / 2; };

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
  flamme(b, x, y, z, staerke);
}
function flamme(b: Stubenbau, x: number, y: number, z: number, staerke: number) {
  const licht = new THREE.PointLight(0xffaf61, LATERNE.candela * staerke, 0, 2);
  licht.position.set(x, y + .185, z);
  // Schatten wie im Torfstadel, sonst überstrahlt die Flamme ihr eigenes Gehäuse.
  licht.castShadow = true; licht.shadow.camera.near = .018; licht.shadow.camera.far = 6; licht.shadow.normalBias = .002; licht.shadow.mapSize.set(512, 512);
  b.gruppe.add(licht);
}

/** Ofen aus einer Gasflasche, Ofenrohr durch die Wand bei x = `wand`. Die Tür steht einen Spalt offen, daraus kommt der Schein; `glutrest` unter 1: nur noch lau. */
function flaschenofen(b: Stubenbau, x: number, z: number, wand = 2.56, glutrest = 1) {
  const s = Math.sign(wand);
  const guss = lack(b, 0x2f2c29, .7, .4), rost = lack(b, 0x6b4330, .9, .15), glut = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff8a3c).multiplyScalar(glutrest), toneMapped: false });
  b.teil(guss, new THREE.LatheGeometry([[0, .16], [.13, .16], [.18, .2], [.18, .7], [.176, .72], [0, .725]].map(([r, h]) => new THREE.Vector2(r, h)), 32), x, 0, z).name = 'Ofen';
  b.walze(rost, x, .735, z, .2, .2, .012, 32);
  for (let i = 0; i < 3; i++) { const w = i * 2.094 + .5; bogen(b, b.eisen, .014, [[x + .12 * Math.cos(w), .2, z + .12 * Math.sin(w)], [x + .2 * Math.cos(w), 0, z + .2 * Math.sin(w)]]); }
  stelle(b, [x, 0, z], -.55 * s, () => {
    b.teil(glut, new THREE.PlaneGeometry(.17, .15), 0, .42, .181).castShadow = false;
    for (const s of [-1, 1]) { b.kasten(rost, s * .098, .42, .178, .025, .2, .03, .003); b.kasten(rost, 0, .42 + s * .088, .178, .2, .025, .03, .003); }
    b.kasten(guss, -.052, .42, .2, .1, .17, .012, .004); b.walze(b.messing, -.02, .42, .218, .008, .008, .05);
  });
  // Rohr hinter der Kochplatte nach oben, mit Knie in die Wand.
  const h = 1.86; b.walze(rost, x + s * .1, (.74 + h) / 2, z - .06, .055, .055, h - .74, 20);
  for (const y of [1.05, 1.45]) b.walze(rost, x + s * .1, y, z - .06, .059, .059, .03, 20);
  bogen(b, rost, .056, [[x + s * .1, h - .03, z - .06], [x + s * .11, h + .05, z - .06], [x + s * .18, h + .09, z - .06], [wand, h + .09, z - .06]]);
  b.walze(rost, wand - s * .028, h + .09, z - .06, .1, .1, .012, 24).rotation.z = Math.PI / 2;
  const licht = new THREE.PointLight(0xff8f45, 2.6 * glutrest, 0, 2); licht.position.set(x - s * .16, .42, z + .32); b.gruppe.add(licht);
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

/** Strichliste in Fünferbündeln, Kohle auf Putz oder Kreide auf Holz bei z = 0. */
function striche(b: Stubenbau, x: number, y: number, reihen: number[], farbe = 0x2a2622) {
  const kohle = lack(b, farbe, 1);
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
  nagel(b, x + .04, y + .29, .07);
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
  for (const s of [-1, 1]) bogen(b, b.eisen, .005, [[x + s * .22, y - .02, .004], [x + s * .22, y - .021, .06], [x + s * .22, y + .03, .095]]);
  bogen(b, b.holz, .024, [[x - .5, y - .05, .05], [x - .22, y + .01, .06], [x, y + .03, .09], [x + .22, y + .01, .06], [x + .5, y - .05, .05]]);
  for (const s of [-1, 1]) { bogen(b, lack(b, 0xa08a62, .95), .005, [[x + s * .46, y - .02, .05], [x + s * .465, y - .25, .045], [x + s * .46, y - .48, .05]]); bogen(b, b.eisen, .005, [[x + s * .46, y - .48, .05], [x + s * .49, y - .52, .05], [x + s * .46, y - .55, .05], [x + s * .44, y - .52, .05]]); }
}

/** Stellt aufrecht Gebautes schräg an die Wand bei z = 0; der Fuß steht um `weg` vor ihr. */
function lehne(b: Stubenbau, x: number, weg: number, hoch: number, tu: () => void, seit = 0) {
  const ab = b.gruppe.children.length; tu();
  const lage = new THREE.Matrix4().makeTranslation(x, 0, weg).multiply(new THREE.Matrix4().makeRotationZ(seit)).multiply(new THREE.Matrix4().makeRotationX(-Math.asin(Math.min(.9, (weg - .03) / hoch))));
  const teile = b.gruppe.children.slice(ab), tief = new THREE.Box3(); for (const teil of teile) { teil.applyMatrix4(lage); tief.expandByObject(teil, true); }
  for (const teil of teile) teil.position.y -= tief.min.y;
}

/** Stielgeräte, aufrecht um den Ursprung, Fuß auf 0. */
function geraet(b: Stubenbau, art: 'rechen' | 'gabel' | 'schaufel' | 'besen' | 'hacke' | 'ruder' | 'stock') {
  const holz = lack(b, 0x8d7452, .75), stiel = (von: number, bis: number, r = .015) => b.walze(holz, 0, (von + bis) / 2, 0, r * .92, r, bis - von, 12);
  if (art === 'rechen') { stiel(0, 1.62); b.kasten(b.holz, 0, 1.62, 0, .62, .035, .035, .004, 0xb49a78); for (let i = 0; i < 11; i++) b.walze(holz, -.28 + i * .056, 1.62, .045, .005, .006, .09, 7).rotation.x = Math.PI / 2; }
  if (art === 'gabel') { stiel(0, 1.3); b.walze(b.eisen, 0, 1.32, 0, .017, .018, .1, 12); for (const s of [-1, 0, 1]) bogen(b, b.eisen, .0055, [[0, 1.35, 0], [s * .075, 1.42, .012], [s * .095, 1.56, .03], [s * .088, 1.7, .015]]); }
  if (art === 'schaufel') { stiel(.26, 1.45); b.teil(b.eisen, bahn(12, 10, (u, v) => { const t = 2 * u - 1, w = .12 * (v < .3 ? Math.sqrt(1 - (1 - v / .3) ** 2 * .9) : 1); return [t * w, v * .3, .025 * t * t + .012 * Math.sin(v * 3)]; }), 0, 0, 0); b.eisen.side = THREE.DoubleSide; b.walze(b.eisen, 0, .32, .008, .018, .022, .12, 12); }
  if (art === 'besen') { stiel(.3, 1.4); const reis = lack(b, 0x5d4a33, .95); for (let i = 0; i < 26; i++) { const w = i * 2.4, r = Math.sqrt(i / 26); bogen(b, reis, .0032, [[.022 * r * Math.cos(w), .46, .022 * r * Math.sin(w)], [.05 * r * Math.cos(w), .24, .04 * r * Math.sin(w)], [.1 * r * Math.cos(w + .2), .006 + .03 * (1 - r), .055 * r * Math.sin(w + .2)]]); } for (const y of [.37, .43]) b.walze(lack(b, 0xa08a62, .95), 0, y, 0, .034, .036, .018, 14); }
  if (art === 'hacke') { stiel(0, .92, .019); bogen(b, b.eisen, .016, [[-.26, .8, 0], [-.12, .88, 0], [0, .9, 0], [.12, .88, 0], [.26, .8, 0]]); b.walze(b.eisen, 0, .895, 0, .032, .032, .06, 14); }
  if (art === 'ruder') { stiel(.5, 1.95, .02); b.teil(holz, new THREE.SphereGeometry(1, 16, 14).scale(.065, .3, .014), 0, .3, 0); b.walze(holz, 0, 1.97, 0, .024, .024, .08, 12); }
  if (art === 'stock') { stiel(.02, .86, .012); b.walze(b.eisen, 0, .012, 0, .009, .006, .024, 10); bogen(b, holz, .012, [[0, .85, 0], [.006, .9, 0], [.045, .935, 0], [.09, .915, 0], [.1, .87, 0]]); }
}

/** Kreideumriss eines Geräts, das fehlt: Hier hing es. Wand bei z = 0. */
function umriss(b: Stubenbau, x: number, y: number, art: 'saege' | 'beil' | 'sichel') {
  const form = { saege: [[-.28, .05], [.12, .09], [.2, .1], [.29, .03], [.25, -.08], [.15, -.07], [-.28, 0]], beil: [[-.02, -.24], [.015, -.24], [.02, .1], [.12, .07], [.13, .2], [.02, .18], [-.05, .17], [-.05, .1], [-.02, .1]], sichel: [[.02, -.2], [.05, -.2], [.05, -.05], [.16, .06], [.12, .2], [-.03, .25], [-.14, .2], [.02, .19], [.1, .1], [.02, -.04]] }[art];
  bogen(b, lack(b, 0xc9c3b2, 1), .0035, form.map(([a, c]): [number, number, number] => [x + a!, y + c!, .004]), true);
  b.walze(b.eisen, x, y + .13, .024, .004, .004, .05, 6).rotation.x = Math.PI / 2;
}

/** Brettertür, aufrecht um den Ursprung, Leisten zum Raum (+z). `schrift`: Pfeil und „heim“ ins Türblatt geritzt. */
function brettertuer(b: Stubenbau, breit: number, hoch: number, farbe: number, schrift = false) {
  const n = Math.round(breit / .17), w = breit / n;
  for (let i = 0; i < n; i++) b.kasten(b.holz, -breit / 2 + (i + .5) * w, hoch / 2, 0, w - .003, hoch, .028, .002, ton(b, farbe, .8));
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
function heuhaufen(b: Stubenbau, x: number, z: number, rx: number, rz: number, hoch: number, grenze: [number, number, number, number],
  o: { mulde?: [number, number, number, number, number]; farbe?: number; halme?: number } = {}) {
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
  const p = g.attributes.position!, farben = new Float32Array(p.count * 3), grund = new THREE.Color(o.farbe ?? 0x8f7a4c), f = new THREE.Color();
  for (let i = 0; i < p.count; i++) f.copy(grund).multiplyScalar(.3 + .3 * Math.min(1, p.getY(i) / .16) + .12 * Math.sin(23 * p.getX(i) + 9 * p.getY(i)) * Math.sin(27 * p.getZ(i) - 11 * p.getY(i)) + .16 * b.zufall() + .16 * p.getY(i) / hoch).toArray(farben, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(farben, 3));
  b.teil(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .97, side: THREE.DoubleSide }), g, 0, 0, 0).name = 'Heu';
  const halme = new THREE.InstancedMesh(heuhalm(), new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: .97 }), o.halme ?? 3600), lage = new THREE.Matrix4();
  halme.name = 'Halme'; halme.receiveShadow = true;
  const hell = grund.clone().lerp(new THREE.Color(0xe6cf92), .75), dunkel = grund.clone().multiplyScalar(.5), n = new THREE.Vector3(), t = new THREE.Vector3(), q = new THREE.Vector3(), ort = new THREE.Vector3(), ende = new THREE.Vector3();
  let i = 0;
  for (let versuch = 0; versuch < 6 * halme.count && i < halme.count; versuch++) {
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
function streu(b: Stubenbau, [x0, x1, z0, z1]: [number, number, number, number], zahl: number, farbe = 0xb39c63) {
  const halme = new THREE.InstancedMesh(heuhalm(), new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: .97 }), zahl), lage = new THREE.Object3D(), f = new THREE.Color(farbe);
  halme.name = 'Streu'; halme.receiveShadow = true;
  for (let i = 0; i < zahl; i++) {
    const lang = .05 + .12 * b.zufall(); lage.position.set(x0 + (x1 - x0) * b.zufall(), .001, z0 + (z1 - z0) * b.zufall()); lage.rotation.set(-Math.PI / 2, 0, b.zufall() * 6.283); lage.scale.set(lang, .003 + .003 * b.zufall(), .006); lage.updateMatrix();
    halme.setMatrixAt(i, lage.matrix); halme.setColorAt(i, f.clone().multiplyScalar(.55 + .6 * b.zufall()));
  }
  b.gruppe.add(halme);
}

/** Pressheu der Editorbühne (D1608): drei Kleinballen, Mitte des Stapels auf x/z. */
function pressheu(b: Stubenbau, x: number, z: number) {
  const { kern, garn, halme } = heustapel(), dx = x + 1.07, dz = z - 1.88, stroh = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .97 });
  for (const l of BALLEN) { b.teil(stroh, kern.clone(), l.x + dx, l.y, l.z + dz).rotation.y = l.winkel; b.teil(lack(b, 0xa08a62, .95), garn.clone(), l.x + dx, l.y, l.z + dz).rotation.y = l.winkel; }
  kern.dispose(); garn.dispose(); halme.name = 'Halme'; halme.position.set(dx, 0, dz); halme.receiveShadow = true; b.gruppe.add(halme);
}

/** Zufluchten: Die Flamme ist 7 cm hoch, ein dünner Draht davor wirft keinen Schlagschatten. Dazu der Rückwurf von Boden und Wänden ohne eigenen Schatten, wie im Torfstadel. */
function weich(b: Stubenbau, ab: number, x: number, y: number, z: number, staerke: number) {
  for (const o of b.gruppe.children.slice(ab)) { if (o.userData.draht) o.castShadow = false; if (o instanceof THREE.PointLight) o.shadow.intensity = .65; }
  const licht = new THREE.PointLight(0xffb070, LATERNE.candela * staerke * .3, 0, 2); licht.position.set(x + .5, y + .1, z + 1.3); b.gruppe.add(licht);
}
/** Laterne ohne Becher an einem Draht, Fuß auf `y`, Haken bei `oben`. */
function haengelaterne(b: Stubenbau, x: number, y: number, z: number, oben: number, staerke = .4) {
  const ab = b.gruppe.children.length; laterneUndBecher(b, false);
  for (const o of b.gruppe.children.slice(ab)) o.applyMatrix4(new THREE.Matrix4().makeTranslation(x + .797, y - .40, z - .825));
  bogen(b, b.eisen, .0022, [[x, y + .38, z - .032], [x + .006, y + .41, z - .03], [x, oben - .03, z - .03]]);
  bogen(b, b.eisen, .005, [[x, oben, z - .03], [x, oben - .03, z - .03], [x + .014, oben - .045, z - .03], [x + .022, oben - .025, z - .03]]);
  flamme(b, x, y, z, staerke); weich(b, ab, x, y, z, staerke);
}

/** Scheitholz im Sechseckverband auf zwei Kanthölzern, Stirnseiten nach vorn. x von links, `reihen` hoch, Rücken bei z − tief / 2. */
function scheitholz(b: Stubenbau, x: number, z: number, lang: number, reihen: number, tief = .32) {
  for (const s of [-1, 1]) b.kasten(b.holz, x + lang / 2, .02, z + s * tief * .3, lang, .04, .05, .003, 0x8d7861);
  for (const s of [-1, 1]) for (const t of [-1, 1]) b.kasten(b.holz, x + lang / 2 + s * (lang / 2 + .03), (reihen * .085 + .14) / 2, z + t * tief * .3, .045, reihen * .085 + .14, .045, .003, 0x9a856d);
  for (let r = 0; r < reihen; r++) for (let i = 0; i < Math.floor(lang / .1) - r % 2; i++) {
    const a = x + .05 + (r % 2) * .05 + i * .1, y = .085 + r * .085, n = 3 + Math.floor(b.zufall() * 4), dreh = b.zufall() * 6.28, dick = .051 + .006 * b.zufall(), kurz = tief - .03 * b.zufall();
    for (const [mat, rr, l, f] of [[b.holz, dick, kurz, 0x6d5844], [b.holz, dick * .9, kurz + .006, 0xdcc29a]] as const) { const m = b.walze(mat, a, y, z, rr, rr, l, n); m.rotation.set(Math.PI / 2, dreh, 0); m.userData.ton = ton(b, f, .8); }
  }
}

/** Kachelofen über Eck, Feuertür nach vorn. Er zieht: Glut hinter dem Rost. */
function kachelofen(b: Stubenbau, x: number, z: number, hoch: number) {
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

/** Tasse mit Henkel, Boden auf `y`. */
function tasse(b: Stubenbau, x: number, y: number, z: number, farbe: number, dreh = 0) {
  const email = lack(b, farbe, .38);
  b.teil(email, new THREE.LatheGeometry([[0, .003], [.034, .003], [.04, .01], [.043, .08], [.039, .08], [.036, .012], [0, .01]].map(([r, h]) => new THREE.Vector2(r, h)), 22), x, y, z);
  const c = Math.cos(dreh), s = Math.sin(dreh); bogen(b, email, .0045, [[.04, .066], [.066, .064], [.066, .034], [.038, .024]].map(([r, h]): [number, number, number] => [x + r! * c, y + h!, z + r! * s]));
}

/** Tisch aus Brettern um den Ursprung, Oberkante auf `hoch`. */
function brettertisch(b: Stubenbau, lang: number, tief: number, hoch = .74, farbe = 0xc0a888) {
  const n = Math.round(tief / .16), w = tief / n;
  for (let i = 0; i < n; i++) b.kasten(b.holz, 0, hoch - .017, -tief / 2 + (i + .5) * w, lang, .034, w - .002, .003, ton(b, farbe, .8)).name = 'Tischplatte';
  for (const s of [-1, 1]) { b.kasten(b.holz, 0, hoch - .08, s * (tief / 2 - .07), lang - .16, .09, .026, .002, ton(b, farbe)); for (const t of [-1, 1]) b.kasten(b.holz, t * (lang / 2 - .08), (hoch - .034) / 2, s * (tief / 2 - .07), .065, hoch - .034, .065, .004, ton(b, farbe)); }
}

/** Sitzbank um den Ursprung, 44 cm hoch. */
function holzbank(b: Stubenbau, lang: number, farbe = 0xb39b7c) {
  for (const s of [-1, 1]) b.kasten(b.holz, 0, .42, s * .075, lang, .04, .147, .004, ton(b, farbe, .8));
  for (const s of [-1, 1]) b.kasten(b.holz, s * (lang / 2 - .15), .2, 0, .045, .4, .27, .004, ton(b, farbe)); b.kasten(b.holz, 0, .16, 0, lang - .3, .07, .03, .003, ton(b, farbe));
}

/** Pritsche aus Brettern um den Ursprung, Kopf bei −x, 1,9 × 0,74 m. `zustand`: frei (Decke gefaltet), glatt, zerwühlt. */
function liege(b: Stubenbau, decke: number, zustand: 'frei' | 'glatt' | 'zerwuehlt') {
  for (const s of [-1, 1]) { b.kasten(b.holz, 0, .27, s * .35, 1.9, .11, .035, .003, ton(b, 0xb79f80)); b.kasten(b.holz, s * .93, .27, 0, .035, .11, .665, .003, ton(b, 0xb79f80)); for (const t of [-1, 1]) b.kasten(b.holz, t * .89, .107, s * .3, .06, .214, .06, .003, ton(b, 0xa28b6e)); }
  for (let i = 0; i < 9; i++) b.kasten(b.holz, -.84 + i * .21, .334, 0, .17, .018, .73, .002, ton(b, 0xc4ad8c));
  const sack = b.stoff.clone(); sack.color.set(0xa3957a); b.kasten(sack, 0, .383, 0, 1.84, .08, .68, .034);
  const kissen = b.stoff.clone(); kissen.color.set(0xc2b8a2); huelle(b, kissen, [-.7, .475, 0], [.17, .06, .27], true, [36, 12]);
  const wolle = b.stoff.clone(); wolle.color.set(decke); wolle.side = THREE.DoubleSide;
  if (zustand === 'frei') { for (let i = 0; i < 3; i++) b.kasten(wolle, .6, .442 + i * .034, .01 * i, .42 - .012 * i, .033, .5 - .016 * i, .015); return; }
  const wild = zustand === 'zerwuehlt', von = wild ? -.05 : -.4;
  b.teil(wolle, bahn(40, 26, (u, v) => {
    const l = von + u * (.9 - von), q = (v - .5) * -1.02 + (wild ? .1 * Math.sin(4 * u + 1) : 0), a = Math.abs(q), hang = Math.max(0, a - .37);
    const wurf = wild ? .028 * (1 + Math.sin(l * 19 + q * 9)) + .02 * (1 + Math.sin(l * 9 - q * 17)) : .006 * (1 + Math.sin(l * 14 + q * 6));
    return [l + (wild ? .03 * Math.sin(q * 8) : 0), a < .37 ? .428 + wurf * (1 - (a / .37) ** 4) : .426 - hang * .95, Math.sign(q) * (Math.min(a, .37) + Math.min(hang, .012) + .008 * (1 + Math.sin(l * 21)) * Math.min(1, hang * 9))];
  }), 0, 0, 0).name = 'Decke';
}

/** Gestapelte Stahlrohrstühle um den Ursprung, Lehne bei −z. */
function stuhlstapel(b: Stubenbau, zahl: number) {
  const rohr = lack(b, 0x6b6d6c, .4, .6);
  for (let i = 0; i < zahl; i++) {
    const y = i * .075, z = i * .012;
    for (const s of [-1, 1]) { bogen(b, rohr, .0105, [[s * .2, y + .001, z - .2], [s * .19, y + .25, z - .19], [s * .185, y + .44, z - .185], [s * .18, y + .84, z - .235]]); bogen(b, rohr, .0105, [[s * .2, y + .001, z + .2], [s * .19, y + .25, z + .19], [s * .186, y + .425, z + .17], [s * .185, y + .435, z], [s * .185, y + .435, z - .185]]); }
    b.kasten(b.holz, 0, y + .452, z, .4, .013, .39, .005, ton(b, 0xc9a878, .8)); b.kasten(b.holz, 0, y + .74, z - .212, .38, .17, .012, .005, ton(b, 0xc9a878, .8)).rotation.x = -.13;
  }
}

/** Hörnerschlitten ohne Kufen, längs z auf zwei Holzklötzen, Hörner nach vorn. */
function schlitten(b: Stubenbau) {
  for (const z of [-.42, .4]) b.kasten(b.holz, 0, .1, z, .62, .2, .2, .012, ton(b, 0x8b765d));
  for (const s of [-1, 1]) {
    // Die Holme: unten die leeren Zapfenlöcher, wo die Kufen saßen.
    b.kasten(b.holz, s * .27, .235, -.08, .055, .07, 1.36, .006, ton(b, 0xb0967a)); for (const z of [-.6, -.14, .32]) { b.kasten(b.holz, s * .27, .36, z, .045, .18, .05, .004, ton(b, 0xa58c70)); b.walze(lack(b, 0x1d1712, 1), s * .299, .235, z, .013, .013, .003, 12).rotation.z = Math.PI / 2; }
    b.kasten(b.holz, s * .27, .468, -.14, .05, .036, 1.2, .004, ton(b, 0xb0967a)); bogen(b, lack(b, 0x8d7452, .75), .023, [[s * .27, .24, .55], [s * .272, .25, .68], [s * .278, .36, .8], [s * .284, .62, .84], [s * .286, .92, .8]]);
  }
  for (let i = 0; i < 7; i++) b.kasten(b.holz, 0, .497, -.68 + i * .18, .66, .022, .13, .003, ton(b, 0xc4ad8c)); for (const z of [-.6, -.14, .32]) b.kasten(b.holz, 0, .3, z, .5, .045, .045, .003, ton(b, 0xa58c70));
}

/** Feuerstelle: Ziegelkranz um eine Steinplatte, sauber ausgekehrt, vorn offen. Um den Ursprung. */
function feuerstelle(b: Stubenbau) {
  b.kasten(lack(b, 0x57524b, .95), 0, .016, 0, .84, .032, .74, .006); b.teil(lack(b, 0x2c2825, 1), new THREE.CircleGeometry(.23, 28), .02, .0325, -.03).rotation.x = -Math.PI / 2;
  for (let r = 0; r < 3; r++) {
    const y = .032 + .035 + r * .072, stein = (x: number, z: number, quer: boolean) => { const m = b.kasten(lack(b, [0x8a5644, 0x7b4b3c, 0x96614c][Math.floor(b.zufall() * 3)]!, .95), x, y, z, .235, .068, .112, .006); m.rotation.y = (quer ? Math.PI / 2 : 0) + (b.zufall() - .5) * .04; };
    for (let i = 0; i < 3; i++) stein(-.245 + i * .245, -.3, false); for (const s of [-1, 1]) for (let i = 0; i < 2; i++) stein(s * .355, -.115 + i * .245 + (r % 2 ? .02 : 0), true);
  }
  for (let i = 0; i < 5; i++) b.walze(b.eisen, -.2 + i * .1, .254, .0, .007, .007, .62, 8).rotation.x = Math.PI / 2; for (const z of [-.28, .24]) b.walze(b.eisen, 0, .2545, z, .007, .007, .8, 8).rotation.z = Math.PI / 2;
}

/** Schutzhelm, Rand auf `y`. */
function helm(b: Stubenbau, x: number, y: number, z: number, farbe: number, dreh = 0) {
  stelle(b, [x, y, z], dreh, () => {
    const schale = lack(b, farbe, .55); b.teil(schale, new THREE.SphereGeometry(1, 26, 12, 0, Math.PI * 2, 0, Math.PI / 2).scale(.115, .13, .14), 0, .012, 0); schale.side = THREE.DoubleSide;
    b.walze(schale, 0, .008, .014, .128, .132, .012, 28).scale.z = 1.22; for (const s of [-1, 0, 1]) b.teil(schale, new THREE.TorusGeometry(.13, .006, 6, 20, Math.PI * .8).rotateZ(Math.PI * .1).rotateY(Math.PI / 2).scale(1, 1, 1.04), s * .03, .016, 0);
  });
}

/** Stellhebel mit Drahtzügen, um den Ursprung, Bedienseite +z. Zwei Hebel stehen umgelegt. */
function hebelbank(b: Stubenbau, zahl: number) {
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
function gleistafel(b: Stubenbau, x: number, y: number) {
  const linie = lack(b, 0xc9c6bb, .6), rot = lack(b, 0xa23a2c, .5); b.kasten(lack(b, 0x2c3a35, .5, .2), x, y, .008, .86, .4, .016, .004); b.kasten(b.holz, x, y - .212, .014, .9, .026, .028, .002, 0x8d7861); b.kasten(b.holz, x, y + .212, .014, .9, .026, .028, .002, 0x8d7861);
  for (const [i, w] of [[-.4, .4], [-.24, .3], [-.1, .4], [-.32, .1]].entries()) { const h = y + .12 - i * .08; bogen(b, linie, .0035, [[x + w[0]!, h, .0175], [x + w[1]!, h, .0175]]); if (i) bogen(b, linie, .0035, [[x + w[0]!, h, .0175], [x + w[0]! - .07, h + .08, .0175]]); }
  for (const [a, c] of [[-.3, .12], [.12, .04], [.22, -.04], [-.2, -.12]]) b.walze(rot, x + a!, y + c! + .022, .018, .008, .008, .004, 12).rotation.x = Math.PI / 2;
}

/** Schubkarre um den Ursprung, Rad nach −x. */
function schubkarre(b: Stubenbau) {
  const blech = lack(b, 0x5c6b52, .6, .3), gummi = lack(b, 0x2a2a28, .85); blech.side = THREE.DoubleSide;
  b.teil(blech, bahn(32, 8, (u, v) => { const w = u * Math.PI * 2, r = .62 + .38 * v, e = (a: number) => Math.sign(a) * Math.abs(a) ** .55; return [-.02 + .4 * r * e(Math.cos(w)) - .05 * v, .3 + .24 * v, .29 * r * e(Math.sin(w))]; }), 0, 0, 0); b.kasten(blech, -.02, .3, 0, .44, .008, .32, .002);
  b.teil(gummi, new THREE.TorusGeometry(.155, .035, 10, 32), -.62, .19, 0); b.walze(blech, -.62, .19, 0, .13, .13, .03, 20).rotation.x = Math.PI / 2; b.walze(b.eisen, -.62, .19, 0, .01, .01, .26, 10).rotation.x = Math.PI / 2;
  for (const s of [-1, 1]) { bogen(b, b.eisen, .014, [[-.64, .19, s * .11], [-.35, .27, s * .15], [.2, .29, s * .2], [.62, .5, s * .27], [.86, .53, s * .28]]); b.walze(gummi, .83, .53, s * .279, .019, .019, .12, 12).rotation.z = Math.PI / 2 + .1; bogen(b, b.eisen, .012, [[.2, .29, s * .2], [.26, .14, s * .22], [.27, .012, s * .23]]); }
}

/** Sense, Blatt nach oben, an zwei Nägeln an der Wand bei z = 0. */
function sense(b: Stubenbau, x: number, y: number) {
  const holz = lack(b, 0x8d7452, .75); bogen(b, holz, .015, [[x, y - .85, .04], [x + .01, y - .3, .05], [x - .01, y + .3, .05], [x + .02, y + .66, .04]]); for (const h of [-.25, .2]) bogen(b, holz, .012, [[x, y + h, .06], [x - .06, y + h + .01, .09], [x - .13, y + h + .015, .09]]);
  b.teil(b.eisen, bahn(24, 3, (u, v) => { const s = u * .78, r = (.055 * Math.sin(Math.min(1, (1 - u) * 1.6) * Math.PI / 2)) * v; return [x + .02 + s, y + .68 + .1 * Math.sin(u * 2.4) - r - .16 * u * u, .035 + .006 * v]; }), 0, 0, 0); b.eisen.side = THREE.DoubleSide; for (const h of [-.5, .42]) b.walze(b.eisen, x + .005, y + h, .025, .004, .004, .05, 6).rotation.x = Math.PI / 2;
}

/** Vesper des Warts: Brot auf dem Brett, Messer, Speck. Die Dose liegt im Stollen. Boden auf `y`. */
function brotzeit(b: Stubenbau, x: number, y: number, z: number) {
  b.kasten(b.holz, x, y + .008, z, .34, .016, .21, .004, 0xd9c19a); b.teil(lack(b, 0x7a5230, .9), new THREE.SphereGeometry(1, 20, 12).scale(.095, .055, .07), x - .06, y + .068, z - .02);
  for (let i = 0; i < 2; i++) b.kasten(lack(b, 0xb99a6c, .95), x + .065 + i * .02, y + .024 + i * .015, z - .02 + i * .02, .1, .014, .085, .006); b.kasten(lack(b, 0xa8655a, .7), x + .12, y + .031, z + .068, .07, .03, .035, .006);
  b.kasten(b.eisen, x - .03, y + .018, z + .075, .12, .0025, .02, .001); b.kasten(b.leder, x - .135, y + .023, z + .075, .095, .013, .018, .005);
}

/** Milchkanne der Editorbühne (D1608), Boden auf 0. */
function kanne(b: Stubenbau, x: number, z: number, dreh: number) {
  const { korpus, buegel } = milchkanne(); b.teil(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .52, metalness: .5 }), korpus, x, 0, z).rotation.y = dreh; b.teil(b.eisen, buegel, x, 0, z).rotation.y = dreh;
}

type AnWand = (tu: () => void) => void;
type Raumbau = (b: Stubenbau, rechts: AnWand, o: { hinten: AnWand; links: AnWand; spindOffen?: boolean }) => Stellplatz[];
/** D1762: Räume mit Bretterwänden; alle anderen haben Täfer und Putz. Jeder Ort bekommt sein eigenes Holz. */
const HUELLE: Record<string, Bretterhuelle> = {
  'steinbruch-wart': { ton: 0xcdb89a }, almhuette: { ton: 0xf0cfa0, dielen: true }, 'unterstand-mitte': { ton: 0xbdb8ac }, 'remise-am-steig': { ton: 0xc7a582 },
  'schuppen-nordufer': { ton: 0xb4b5ae, nass: .8 }, 'feldscheune-waldrand': { ton: 0xd0b48e, stehend: true, staender: [-1.55, 2.3] },
  'heustadel-graben': { ton: 0xe0bb88, stehend: true, staender: [-1.2, .62, 2.3] }, 'stadel-hangweg': { ton: 0xbcae9a, stehend: true, staender: [-2.9, .62, 2.3], tor: [-2.6, -1.05, 2.2] },
};
/** `rechts` baut an der rechten Wand: x läuft vom Fenster nach vorn, z zeigt in den Raum. `links`: x läuft von vorn zum Fenster, 0 in Raummitte. `hinten`: x wie im Raum. */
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
  'dorf-alte': (b, rechts, { hinten }) => {
    hinten(() => nagel(b, 1.35, 2.2)); rechts(() => nagel(b, -1.5 + RAUM.stube.t * .18, 2.2));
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
  'dorf-magd': (b, rechts, { hinten }) => {
    hinten(() => nagel(b, 1.45, 2.12)); rechts(() => nagel(b, -.7 + RAUM.stube.t * .18, 2.08));
    wandbrett(b, .94, .84, 1.3); for (const o of b.gruppe.children.slice(-5)) o.position.z -= 2.14;
    for (let i = 0; i < 7; i++) flasche(b, .46 + i * .12, .84, -1.966);
    wanne(b, 1.6, -1.56); kanister(b, .64, 0, -1.92, .1, 0x46607a); kanister(b, 1.02, 0, -1.94, -.1, 0xb0a890);
    palettenbett(b, 2.085, -.24, 0x8a6a58); leine(b, [1.45, 2.12, -2.12], [2.52, 2.08, -.7], [[.22, .34, .5, 0xb3aa98], [.52, .3, .42, 0x8f9aa0], [.8, .32, .62, 0xa58a74]]);
    rechts(() => { trage(b, .62, 1.72); kennzeichen(b, .6, 1.17, .0045, 'PAHU21', .01); });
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
  /** Kommt jeden Morgen und geht seine Runde; er wohnt hier nicht. Vier Helme für vier Mann, die Sonntagsjacke, Brotzeit ohne Dose. Seil und Eisen liegen im Stollen. */
  'steinbruch-wart': (b, _, { hinten }) => {
    stelle(b, [-.95, 0, -1.26], 0, () => brettertisch(b, .92, .56)); brotzeit(b, -.92, .74, -1.16);
    const ab = b.gruppe.children.length; laterne(b, .74, KISTE, -1.24); weich(b, ab, .74, KISTE, -1.24, .15);
    for (const [i, [x, r]] of [[.48, .05], [.68, .036], [.98, .044]].entries()) { const s = b.teil(lack(b, [0x8b8a83, 0xa09b8d, 0x77756d][i]!, .95), new THREE.IcosahedronGeometry(r!, 1).scale(1.2, .8, .9), x!, 1.05 + r! * .76, -1.565); s.rotation.y = i * 1.3; }
    hinten(() => {
      wandbrett(b, -.8, 1.92, 1.14); for (const [i, f] of [0xc9b04a, 0xb8b4a6, 0xc9b04a, 0xa8603a].entries()) helm(b, -1.2 + i * .27, 1.92, .168, f, (i - 1.5) * .12);
      haken(b, -1.36, -.36, 1.68, 4); mantel(b, -.985, 1.68, .86, 0x4a5568); lehne(b, -.38, .22, .93, () => geraet(b, 'stock')); lehne(b, 1.4, .34, 1.45, () => geraet(b, 'schaufel'));
    });
    return [['kiste', .84, 0, -1.24]];
  },
  /** Der Ofen zieht, das Holz ist trocken gestapelt, sechs Tassen im Regal. Seit Jahren bewirtschaftet sie keiner: aufgeräumt, nichts liegt herum. */
  almhuette: (b, _, { hinten, links }) => {
    kachelofen(b, -1.92, -1.5, 2.4); scheitholz(b, -1.28, -1.96, 1.3, 8);
    stelle(b, [1.02, 0, -1.32], 0, () => brettertisch(b, 1.4, .74)); stelle(b, [1.02, 0, -.66], 0, () => holzbank(b, 1.3)); buecher(b, .78, .74, -1.3, [0x5a3a30], .3); glas(b, 1.12, .74, -1.42, 0x8a6a3a);
    stelle(b, [-1.45, 0, .22], 0, () => liege(b, 0x7a4a3c, 'frei'));
    hinten(() => {
      wandbrett(b, -.62, 1.3, 1.06); for (let i = 0; i < 6; i++) tasse(b, -1.03 + i * .16, 1.3, .11, [0xd0c8b3, 0x5f7486, 0xd0c8b3, 0x9a4a3a, 0xd0c8b3, 0x7b8a5a][i]!, .6 + (i % 3) * .4);
      wandbrett(b, -.62, 1.68, 1.06); topf(b, -.94, 1.68, .115, 0x7d8a8f); topf(b, -.62, 1.68, .115, 0x8a5a48); for (const [i, f] of [0x6a4a2c, 0x59602f].entries()) glas(b, -.36 + i * .13, 1.68, .11, f);
    });
    links(() => { haken(b, .42, .86, 1.72, 2); seil(b, .75, 1.72, .12); });
    return [];
  },
  /** Wo früher Stühle waren, stehen Pritschen in zwei Reihen, eine ist frei. Wer Wache hat, dessen Decke liegt noch, wie er aufgestanden ist. */
  'terrasse-saal': (b, _, { links }) => {
    const reihe: [number, number, number, 'frei' | 'glatt' | 'zerwuehlt'][] = [[-1, -1.7, 0x6f4f42, 'zerwuehlt'], [-1, -.76, 0x5f7486, 'frei'], [-1, .18, 0x7c7350, 'glatt'], [1, -1.7, 0x4f5b4a, 'glatt'], [1, -.76, 0x8a6a58, 'zerwuehlt'], [1, .18, 0x5b5f78, 'glatt']];
    for (const [s, z, farbe, zustand] of reihe) stelle(b, [s * 1.55, 0, z], s < 0 ? 0 : Math.PI, () => liege(b, farbe, zustand));
    stelle(b, [0, 0, -1.8], 0, () => stuhlstapel(b, 6)); stiefel(b, -.4, -1.32, .3); stiefel(b, .4, .02, 2.9); sack(b, .3, .1, -1.16, 0x7b6a4a, .5);
    haengelaterne(b, .02, 1.66, -.8, 2.24, .8);
    links(() => { haken(b, .35, 1.95, 1.74, 5); mantel(b, .82, 1.74, .84, 0x6a5a44); mantel(b, 1.47, 1.74, .9, 0x4b5648); });
    return [];
  },
  /** Halb ausgeräumt: Von drei Werkzeugen ist nur der Umriss da. Stroh hereingetragen, die Tür ausgehängt und angelehnt. */
  'unterstand-mitte': (b, _, { hinten, links }) => {
    heuhaufen(b, -1.22, -.5, .92, .78, .44, [-2.03, 2.03, -1.5, 1.5], { mulde: [-1.12, -.4, .42, .28, .2], farbe: 0xa8925c, halme: 5000 }); streu(b, [-1.7, .9, -1.2, .7], 260);
    hinten(() => lehne(b, -.27, .36, 1.9, () => brettertuer(b, .85, 1.9, 0xa8987f), .02));
    links(() => { umriss(b, 1.12, 1.62, 'saege'); umriss(b, .66, 1.6, 'beil'); umriss(b, .3, 1.62, 'sichel'); });
    stelle(b, [.6, 0, -.92], .3, () => schubkarre(b)); haengelaterne(b, -1.42, 1.62, -1.17, 2.24, .5);
    return [];
  },
  /** Schlitten ohne Kufen, Feuerstelle aus Ziegeln, sauber ausgekehrt, der Besen daneben. Fünferbündel an der Wand, im letzten vier. */
  'remise-am-steig': (b, _, { hinten }) => {
    stelle(b, [-1.38, 0, -.62], .07, () => schlitten(b)); stelle(b, [-.42, 0, -.98], 0, () => feuerstelle(b)); haengelaterne(b, .12, 1.5, -1.17, 2.24, .5);
    hinten(() => { striche(b, -1.3, 1.62, [25, 25, 25, 19], 0xd2cbbb); lehne(b, .1, .28, 1.4, () => geraet(b, 'besen'), .03); lehne(b, .42, .3, .92, () => geraet(b, 'hacke'), .03); });
    return [['fass', .92, 0, -1.3]];
  },
  /** Der Kahn mit dem Spind darunter bleibt, wie ihn der Spielstand braucht (D941). Pinsel im Eimer, der Deckel liegt daneben. Die unteren Bretter sind nass. */
  'schuppen-nordufer': (b, _, { hinten, links, spindOffen }) => {
    b.teil(lack(b, 0xffffff, .9), norduferboot(spindOffen ?? false), 0, 0, 0).name = 'Kahn';
    const pech = lack(b, 0x15120f, .62), y = KISTE; b.walze(pech, .44, y + .19, .3, .118, .118, .012, 24);
    b.walze(b.eisen, .84, y + .008, .3, .165, .165, .014, 32); b.walze(pech, .85, y + .0165, .31, .07, .07, .003, 14);
    const pinsel = b.gruppe.children.length; b.walze(b.holz, 0, .24, 0, .014, .018, .3, 12); b.kasten(b.eisen, 0, .085, 0, .07, .05, .028, .003); b.kasten(pech, 0, .035, 0, .068, .07, .024, .004);
    for (const o of b.gruppe.children.slice(pinsel)) o.applyMatrix4(new THREE.Matrix4().makeRotationZ(-.2).setPosition(.4, y + .17, .3));
    hinten(() => { lehne(b, -1.62, .3, 2.12, () => geraet(b, 'ruder')); lehne(b, -1.38, .34, 2.12, () => geraet(b, 'ruder'), .03); netz(b, -.55, 2.02, 1.2, .62); });
    links(() => angeln(b, .6, 1.95, 2)); haengelaterne(b, -1.25, 1.6, -.27, 2.24, .5);
    return [['kiste', .64, 0, .3], ['eimer', .44, KISTE, .3, .5]];
  },
  /** Der Ofen ist noch lau, Holz liegt daneben: Wer geht, legt nach. Die Stellhebel führen zu Weichen, die keiner mehr stellt. */
  blockstelle: (b, _, { hinten }) => {
    stelle(b, [.32, 0, -1.22], 0, () => hebelbank(b, 5)); flaschenofen(b, -1.6, -.92, -2.06, .3); topf(b, -1.54, .741, -.86, 0x5f7486);
    scheitholz(b, -1.3, -1.44, .9, 4); stelle(b, [-1.86, 0, .02], Math.PI / 2, () => holzbank(b, .9)); haengelaterne(b, -.38, 1.66, -1.17, 2.24, .5);
    hinten(() => gleistafel(b, -1.08, 1.56));
    return [['eimer', -1.22, 0, -.62, .6]];
  },
  /** Ins Türblatt ist ein Pfeil geritzt, daneben steht: heim. Pressheu, Milchkannen und Gerät für die Wiese vor dem Tor. */
  'feldscheune-waldrand': (b, _, { hinten }) => {
    pressheu(b, -2.6, -1.72); const decke = b.stoff.clone(); decke.color.set(0x7a4a3c); for (let i = 0; i < 3; i++) b.kasten(decke, -2.56, .698 + i * .034, -1.75, .5 - .014 * i, .034, .36 - .012 * i, .015);
    kanne(b, -1.5, -2.16, .4); kanne(b, -1.68, -1.8, 2); haengelaterne(b, -.98, 1.78, -.92, 3.44, 1.3); radkappe(b, .9, KISTE, -1.9, 0x8a5a3a); flasche(b, 1.24, KISTE, -1.92); streu(b, [-3, 1.4, -2.4, 1.2], 520);
    hinten(() => {
      stelle(b, [-.6, .012, .016], 0, () => brettertuer(b, .95, 2, 0xa8957a, true));
      for (const s of [-1, 1]) b.kasten(b.holz, -.6 + s * .53, 1.02, .025, .1, 2.04, .05, .004, 0x8d7861); b.kasten(b.holz, -.6, 2.09, .025, 1.18, .1, .05, .004, 0x8d7861);
      lehne(b, .33, .42, 1.62, () => geraet(b, 'rechen')); lehne(b, -1.3, .4, 1.7, () => geraet(b, 'gabel')); sense(b, -2.6, 1.85);
    });
    return [['kiste', 1.02, 0, -1.9]];
  },
  /** Das Heu vom Vorjahr ist noch drin, fast bis unter die Balken. Gabel, Rechen und Sense hängen, wo man sie im Sommer wieder braucht. */
  'heustadel-graben': (b, _, { hinten }) => {
    heuhaufen(b, -2.6, -1.8, 2.2, 1.95, 2, [-3.43, 3.43, -2.53, 2], { farbe: 0x94814e, halme: 9000 }); heuhaufen(b, 2.05, -1.85, 1.4, .95, .95, [-3.4, 3.3, -2.53, 2], { farbe: 0x8d7c50, halme: 3200 });
    haengelaterne(b, .18, 1.72, -.92, 3.44, 1.2); streu(b, [-1, 1.6, -2.3, 1.3], 420, 0xa48f58);
    hinten(() => { sense(b, -.55, 1.8); lehne(b, .39, .42, 1.7, () => geraet(b, 'gabel')); lehne(b, -.06, .46, 1.62, () => geraet(b, 'rechen')); });
    return [];
  },
  /** Das Tor zum Hang steht offen, zur Seite geschoben. Im Heu ist eine Mulde, so lang wie ein Mensch. */
  'stadel-hangweg': (b, _, { hinten }) => {
    heuhaufen(b, .3, -1.2, 1.55, 1.1, .82, [-3.43, 3.43, -2.5, 2], { mulde: [.18, -1.02, .74, .34, .4], farbe: 0x968553, halme: 9000 }); streu(b, [-2.6, 1.5, -2.5, 1.2], 520);
    kanne(b, -3.05, -2.2, .3); kanne(b, -2.98, -1.82, 1.6); haengelaterne(b, -.42, 1.86, -.92, 3.44, .8);
    hinten(() => {
      stelle(b, [-.23, .03, .05], 0, () => brettertuer(b, 1.52, 2.2, 0xa8987f)); b.kasten(b.eisen, -1.06, 2.34, .018, 3.2, .05, .036, .003);
      for (const x of [-.8, .34]) { b.kasten(b.eisen, x, 2.24, .073, .05, .3, .016, .002); b.walze(b.eisen, x, 2.34, .05, .045, .045, .026, 18).rotation.x = Math.PI / 2; }
    });
    // Draußen steigt der Hang nach links, darauf zwei Fichten. Nur Umriss, die Farbe kommt vom Himmel (`draussen`).
    const [von, bis, hoch] = HUELLE['stadel-hangweg']!.tor!, breit = bis - von, flaeche = (g: THREE.BufferGeometry, x: number, y: number, z: number, hell: number) => { const n = b.teil(new THREE.MeshBasicMaterial({ toneMapped: false }), g, x, y, z); n.castShadow = false; n.userData.draussen = hell; };
    flaeche(new THREE.PlaneGeometry(breit, hoch), (von + bis) / 2, hoch / 2, -2.8, 1);
    const linie = (x: number) => 1.02 - .42 * x / breit + .02 * Math.sin(9 * x), umrisse = new THREE.Shape(); umrisse.moveTo(0, 0); for (let i = 0; i <= 60; i++) umrisse.lineTo(i / 60 * breit, linie(i / 60 * breit) + .022 * (i % 2) * b.zufall()); umrisse.lineTo(breit, 0); flaeche(new THREE.ShapeGeometry(umrisse), von, 0, -2.79, .3);
    for (const [x, h] of [[.34, .85], [.62, .58]] as const) { const f = new THREE.Shape(); f.moveTo(x, linie(x) - .05); for (const s of [1, -1]) for (let i = 0; i <= 14; i++) { const k = s > 0 ? i / 14 : 1 - i / 14; f.lineTo(x + s * .25 * h * (1 - k) * (i % 2 ? 1 : .74), linie(x) - .03 + h * k); } flaeche(new THREE.ShapeGeometry(f), von, 0, -2.785, .2); }
    return [];
  },
};

/** `spindOffen` nur im Schuppen am Nordufer. */
export function baueEinrichtung(art: InnenArt, id: string, fenster: { mitte: [number, number, number]; breite: number; hoehe: number }, spindOffen?: boolean): Einrichtung {
  const bau = new Stubenbau(1745 + id.length * 31 + id.charCodeAt(id.length - 1)), { b, t } = RAUM[art];
  if (HUELLE[id]) bretterraum(bau, art, fenster, HUELLE[id]); else wohnraum(bau, art, fenster);
  const plaetze = RAEUME[id]!(bau, tu => stelle(bau, [b / 2 - .06, 0, -t * .18], -Math.PI / 2, tu), {
    hinten: tu => stelle(bau, [0, 0, -t / 2 + .06], 0, tu), links: tu => stelle(bau, [-b / 2 + .06, 0, 0], Math.PI / 2, tu), spindOffen });
  return { bau, plaetze };
}

/** Bilder und Modelle nachreichen; endet auch, wenn etwas fehlt. */
export async function ladeEinrichtung({ bau, plaetze }: Einrichtung, signal: AbortSignal): Promise<void> {
  bau.buendeln();
  const hat = (m: THREE.Material) => bau.gruppe.children.some(o => o instanceof THREE.Mesh && o.material === m);
  const fertig = await Promise.allSettled([
    beziehe([bau.holz], '/material/dorf-holz.webp', 'map', signal), beziehe([bau.holz], '/material/dorf-holz-relief.webp', 'normalMap', signal),
    ...(hat(bau.putz) ? [beziehe([bau.putz], '/stuben/putz.webp', 'map', signal), beziehe([bau.putz], '/stuben/putz-normal.webp', 'normalMap', signal)] : []),
    ...(hat(bau.torf) ? [beziehe([bau.torf], '/material/dorf-erde.webp', 'map', signal)] : []),
    ...plaetze.map(p => ladeModell(bau, p, signal, true))]);
  if (!signal.aborted) for (const e of fertig) if (e.status === 'rejected') console.warn('Stube ohne Ausstattungsdetail', e.reason);
}
