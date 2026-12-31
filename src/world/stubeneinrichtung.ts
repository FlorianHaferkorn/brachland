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
import { altere, brettlage, fadenlauf, legeNaegel, naegel, neigung, papierbild, putzflaeche, rauschkarte, schmutzscheibe, verziehe, verzugsfeld, type Alterart, type Papierart, type Raumlage } from './gebrauch.js';
import { datei } from './stubendatei.js';
import { mulberry, wertrauschen } from './wandschaden.js';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

/** Stellplatz eines Modells; bei `tuch/…` dazu die Farbe des Stoffs. */
export type Platz = [name: string, x: number, y: number, z: number, winkel?: number, farbe?: number];
export interface Einrichtung { bau: Stubenbau; plaetze: Platz[]; /** Neigung des Raums je Stellplatz, vor die Lage des Modells zu setzen. */ stand: THREE.Matrix4[]; /** Neigung des Raums am Fenster; Schmutzfilm und Scheibe stehen damit schief wie ihr Rahmen. */ fensterstand: THREE.Matrix4; lage: Raumlage }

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
/** Rost bekommt nur, was Metall ist; Glasur, Kunststoff, Leder und Holzfarbe werden bloß matt und fleckig. Email hat `metall` .1: Unter dem Abplatzer sitzt Eisen. */
function lack(b: Stubenbau, farbe: number, rau = .8, metall = 0) {
  if (!lacke.has(b)) lacke.set(b, new Map());
  const vorrat = lacke.get(b)!, name = `${farbe}/${rau}/${metall}`;
  if (!vorrat.has(name)) { const m = stoff(farbe, rau, metall); m.userData.art = (metall >= .4 ? 'metall' : metall > 0 && rau < .85 ? 'lack' : 'matt') satisfies Alterart; vorrat.set(name, m); }
  return vorrat.get(name)!;
}
type Gewebe = 'leinen' | 'loden' | 'wollkoeper';
/** Stoff aus den Gewebeproben der Försterkleidung (D1690, CC0). `grob`: Faden so viel dicker als am Rock, für Sackleinen. */
function tuch(b: Stubenbau, farbe: number, gewebe: Gewebe = 'loden', grob = 1, muster = 0) {
  const m = b.stoff.clone(); m.color.set(farbe); m.side = THREE.DoubleSide; m.userData.gewebe = gewebe; m.userData.grob = grob; m.userData.muster = muster; return m;
}
/** Weiche Lage: Decke im Stapel, Strohsack. Kanten rund, Fläche eingesunken, Umriss ungleich. Mitte auf x/y/z. */
function weichlage(b: Stubenbau, m: THREE.Material, x: number, y: number, z: number, breit: number, hoch: number, tief: number, wulst = .004, raster = .035) {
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
function faltdecke(b: Stubenbau, m: THREE.Material, x: number, y: number, z: number, breit: number, tief: number, lagen = 5) {
  for (let i = 0; i < lagen; i++) weichlage(b, m, x + (b.zufall() - .5) * .022, y + .0115 + i * .019, z + (b.zufall() - .5) * .022, breit - .02 * b.zufall(), .023, tief - .02 * b.zufall(), .003, .06).rotation.y = (b.zufall() - .5) * .07;
}
const ton = (b: Stubenbau, hex: number, von = .7) => new THREE.Color(hex).multiplyScalar(von + (1 - von) * b.zufall()).getHex();

/** Rahmen, Kreuz und Fensterbrett in der Rückwand. */
function fensterrahmen(b: Stubenbau, tief: number, fenster: { mitte: [number, number, number]; breite: number; hoehe: number }) {
  const [fx, fy] = fenster.mitte, D = .12, oben = fy + fenster.hoehe / 2, unten = fy - fenster.hoehe / 2;
  const z = -tief / 2 + .01;
  for (const s of [-1, 1]) b.kasten(b.holz, fx + s * (fenster.breite / 2 + .02), fy, z, .06, fenster.hoehe + .1, D + .04, .004, 0xc0a888);
  b.kasten(b.holz, fx, oben + .03, z, fenster.breite + .1, .07, D + .04, .004, 0xc0a888);
  b.kasten(b.holz, fx, unten - .02, z + .05, fenster.breite + .16, .04, D + .14, .006, 0xa8967d);
  b.kasten(b.holz, fx + .004, fy, z - .02, .04, fenster.hoehe + .02, .05, .003, 0xc0a888).rotation.z = .012;
  b.kasten(b.holz, fx, fy + .06, z - .02, fenster.breite + .02, .035, .05, .003, 0xc0a888).rotation.z = -.014;
}

/** Ungleich breite Bretter: Grenzen von 0 bis `lang`, im Mittel `mitte` breit. */
function lagen(w: () => number, lang: number, mitte: number): number[] {
  const g = [0]; while (g[g.length - 1]! < lang - mitte * .7) g.push(g[g.length - 1]! + mitte * (.62 + .76 * w()));
  const f = lang / g[g.length - 1]!; return g.map(x => x * f);
}
/** Ein Brett der Wand `seite` (hinten: Raum bei +z; −1/1: linke/rechte Wand). Es sitzt bis 9 mm hinter der Flucht, leicht verdreht und gekippt; vor ihr nie. */
function wandbohle(b: Stubenbau, w: () => number, seite: 0 | -1 | 1, lage: number, m: number, y: number, breit: number, hoch: number, farbe: number) {
  const D = .12, kipp = (w() - .5) * .06, zurueck = .001 + Math.abs(kipp) * Math.min(breit, hoch) / 2 + .005 * w() ** 1.6, dreh = (w() - .5) * .007, stehend = hoch > breit;
  const n = seite ? b.kasten(b.holz, lage + seite * zurueck, y, m, D, hoch, breit, 0, farbe) : b.kasten(b.holz, m, y, lage - zurueck, breit, hoch, D, 0, farbe);
  // An beiden Enden genagelt, breite Bretter doppelt.
  const orte = (b.gruppe.userData.naegel ??= []) as [number, number, number, number, number][], lang = Math.max(breit, hoch), quer = Math.min(breit, hoch), vor = D / 2 - zurueck + .0015;
  if (lang > .3) for (const e of [-1, 1]) for (const q of quer > .16 ? [-.28, .28] : [0]) { const l = e * (lang / 2 - .045), frei = stehend ? (e < 0 ? .045 : 9) : 9, a = m + (stehend ? q * quer : l), c = y + (stehend ? l : q * quer); orte.push(seite ? [lage - seite * vor, c, a, -seite * Math.PI / 2, frei] : [a, c, lage + vor, 0, frei]); }
  if (seite) { n.rotation.x = dreh; if (stehend) n.rotation.y = kipp; else n.rotation.z = kipp; } else { n.rotation.z = dreh; if (stehend) n.rotation.y = kipp; else n.rotation.x = kipp; }
}
/** Dielen, ungleich breit, gestoßen, einzeln abgesenkt; nirgends über y = 0. */
function dielen(b: Stubenbau, w: () => number, breit: number, tief: number, farbe: number) {
  const g = lagen(w, breit + .1, .19);
  for (let i = 1; i < g.length; i++) { const x = (g[i - 1]! + g[i]!) / 2 - breit / 2 - .05, d = g[i]! - g[i - 1]! - .003 - .005 * w(), stoss = -tief / 2 + tief * (.25 + .5 * w()); for (const [von, bis] of [[-tief / 2, stoss - .002], [stoss + .002, tief / 2]] as const) { const kipp = (w() - .5) * .02; b.kasten(b.holz, x, -.0135 - Math.abs(kipp) * d / 2 - .003 * w(), (von + bis) / 2, d, .026, bis - von, 0, ton(b, farbe, .55)).rotation.z = kipp; } }
}

/** Dielen, Täfer, Putz und Balken in den Maßen von `baueStube`, mit derselben Fensteröffnung. */
function wohnraum(b: Stubenbau, art: InnenArt, fenster: { mitte: [number, number, number]; breite: number; hoehe: number }) {
  const { b: breit, t: tief, h: hoch } = RAUM[art], D = .12, [fx, fy] = fenster.mitte;
  b.holz.color.set(0xf2dcc0); b.putz.color.set(0xe9e2d4);
  const unten = fy - fenster.hoehe / 2, oben = fy + fenster.hoehe / 2, links = fx - fenster.breite / 2, rechts = fx + fenster.breite / 2;
  const w = mulberry(art.length * 97 + Math.round(b.zufall() * 1e6)); dielen(b, w, breit, tief, 0xb7a58f);
  b.kasten(b.holz, 0, hoch + .02, 0, breit + D, .04, tief, 0, 0x6f6152);
  for (let z = -tief / 2 + .5; z < tief / 2; z += .9) { const n = b.kasten(b.holz, 0, hoch - .08, z + (w() - .5) * .024, breit, .16, .11 + .026 * w(), .014, ton(b, 0x8a745c)); n.rotation.y = (w() - .5) * .012; n.userData.balken = true; }
  // Oben Putz, unten senkrechtes Täfer bis 1 m, in der Rückwand um die Fensteröffnung herum.
  const TAEFER = 1, wand = (seite: 0 | -1 | 1, von: number, bis: number, u: number, o: number) => {
    const flucht = seite ? seite * breit / 2 : -tief / 2;
    if (o > TAEFER) { const uu = Math.max(u, TAEFER), n = b.teil(b.putz, putzflaeche(bis - von, o - uu, D, Math.floor(w() * 999)), seite ? flucht : (von + bis) / 2, (uu + o) / 2, seite ? (von + bis) / 2 : flucht); n.rotation.y = -seite * Math.PI / 2; n.userData.ton = 0xd8cebb; }
    if (u < TAEFER) { const g = lagen(w, bis - von, .16); for (let i = 1; i < g.length; i++) wandbohle(b, w, seite, flucht, von + (g[i - 1]! + g[i]!) / 2, (u + Math.min(o, TAEFER)) / 2, g[i]! - g[i - 1]! - .004, Math.min(o, TAEFER) - u, ton(b, 0xa08d74, .55)); }
  };
  for (const [von, bis, u, o] of [[-breit / 2 - D / 2, links, 0, hoch], [rechts, breit / 2 + D / 2, 0, hoch], [links, rechts, 0, unten], [links, rechts, oben, hoch]] as const) wand(0, von, bis, u, o);
  for (const s of [-1, 1] as const) {
    wand(s, -tief / 2, tief / 2, 0, hoch);
    b.kasten(b.holz, s * (breit / 2 - D / 2 - .012), TAEFER + .02, 0, .035, .05, tief, .004, 0x8d7861);
  }
  for (const [von, bis] of [[-breit / 2, links - .05], [rechts + .05, breit / 2]]) b.kasten(b.holz, (von + bis) / 2, TAEFER + .02, -tief / 2 + D / 2 + .012, bis - von, .05, .035, .004, 0x8d7861);
  fensterrahmen(b, tief, fenster);
}

/** D1762. Hülle aus Brettern für Schuppen, Stadel und Blockhütte. `ton` färbt das Holz, `nass` dunkelt die Bretter bis zu dieser Höhe. */
/** Offene Tore in der Rückwand: von, bis, Höhe. */
export const TOR: Record<string, [number, number, number]> = { 'stadel-hangweg': [-2.6, -1.05, 2.2] };
interface Bretterhuelle { ton: number; stehend?: boolean; dielen?: boolean; nass?: number; staender?: number[]; /** x eines Balkens längs unter den Deckenbalken. */ unterzug?: number; /** Offenes Tor in der Rückwand: von, bis, Höhe. */ tor?: [number, number, number] }
function bretterraum(b: Stubenbau, art: InnenArt, fenster: { mitte: [number, number, number]; breite: number; hoehe: number }, h: Bretterhuelle) {
  const { b: breit, t: tief, h: hoch } = RAUM[art], D = .12, [fx, fy] = fenster.mitte;
  b.holz.color.set(h.ton); b.torf.color.set(0xcbb498);
  const unten = fy - fenster.hoehe / 2, oben = fy + fenster.hoehe / 2, links = fx - fenster.breite / 2, rechts = fx + fenster.breite / 2;
  const w = mulberry(h.ton + Math.round(b.zufall() * 1e6));
  if (h.dielen) dielen(b, w, breit, tief, 0xc2ad92);
  else {
    // Gestampfte Erde, höchstens 6 mm uneben und nirgends über y = 0. Die Bildkarte liegt in Metern.
    const g = bahn(40, 30, (u, v) => { const x = (u - .5) * breit, z = (.5 - v) * tief; return [x, -.003 * (1 + Math.sin(3.1 * x + 1.7 * Math.sin(2.3 * z)) * Math.cos(2.7 * z + x)), z]; }), { uv, position: p } = g.attributes;
    for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 1.6, p.getZ(i) / 1.6);
    b.teil(b.torf, g, 0, 0, 0).name = 'Boden';
  }
  const dach = lagen(w, breit, .22); for (let i = 1; i < dach.length; i++) b.kasten(b.holz, (dach[i - 1]! + dach[i]!) / 2 - breit / 2, hoch + .02 + .008 * w(), 0, dach[i]! - dach[i - 1]! - .003 - .006 * w(), .03, tief, 0, ton(b, 0xa58c70, .5)).rotation.z = (w() - .5) * .05;
  for (let z = -tief / 2 + .5; z < tief / 2; z += h.stehend ? 1.3 : .9) { const n = b.kasten(b.holz, 0, hoch - .08, z + (w() - .5) * .024, breit - D, .16, .15 + .04 * w(), .022, ton(b, 0xb89c7c)); n.rotation.y = (w() - .5) * .03; n.userData.balken = true; }
  // Unterzug längs unter den Balken.
  if (h.unterzug) b.kasten(b.holz, h.unterzug, hoch - .225, 0, .15, .13, tief - .13, .018, 0xb89c7c);
  const reihen = [0, 1, 2].map(() => lagen(w, hoch, .25));
  const wand = (seite: 0 | -1 | 1, von: number, bis: number, u: number, o: number) => {
    if (bis - von < .01 || o - u < .01) return;
    const flucht = seite ? seite * breit / 2 : -tief / 2, farbe = (y: number) => ton(b, h.nass && y < h.nass ? 0x7c7468 : [0xb9a68e, 0xa89a88, 0xc4a988, 0x9d8b74][Math.floor(w() * 4)]!, .5);
    if (h.stehend) { const g = lagen(w, bis - von, .2); for (let i = 1; i < g.length; i++) wandbohle(b, w, seite, flucht, von + (g[i - 1]! + g[i]!) / 2, (u + o) / 2, g[i]! - g[i - 1]! - .003 - .008 * w(), o - u, farbe(9)); return; }
    // Lagen auf durchgehenden Höhen, damit die Fugen neben und unter dem Fenster fluchten; lange Bretter sind gestoßen.
    const g = reihen[seite + 1]!;
    for (let i = 1; i < g.length; i++) {
      const s = Math.max(u, g[i - 1]!), e = Math.min(o, g[i]!); if (e - s < .012) continue;
      const stoss = bis - von > 1.7 && w() < .6 ? [von, von + (bis - von) * (.25 + .5 * w()), bis] : [von, bis];
      for (let k = 1; k < stoss.length; k++) wandbohle(b, w, seite, flucht, (stoss[k - 1]! + stoss[k]!) / 2, (s + e) / 2, stoss[k]! - stoss[k - 1]! - .003, e - s - .003 - .006 * w(), farbe(g[i - 1]!));
    }
  };
  const [tv, tb, th] = h.tor ?? [links, links, 0], ganz = breit / 2 + D / 2;
  // Außen sitzt eine zweite Lage auf den Fugen: Man sieht in dunkles Holz statt ins Nichts.
  const deck = (x: number, y: number, z: number, bx: number, hy: number, tz: number) => { b.kasten(b.holz, x, y, z, bx, hy, tz, 0, 0x4a3d30); };
  for (const [von, bis, u, o] of [[-ganz, tv, 0, hoch], [tv, tb, th, hoch], [tb, links, 0, hoch], [rechts, ganz, 0, hoch], [links, rechts, 0, unten], [links, rechts, oben, hoch]] as const) if (bis - von > .01 && o - u > .01) deck((von + bis) / 2, (u + o) / 2, -tief / 2 - .02, bis - von, o - u, .02);
  for (const s of [-1, 1]) deck(s * (breit / 2 + .02), hoch / 2, 0, .02, hoch, tief);
  for (const [von, bis, u, o] of [[-ganz, tv, 0, hoch], [tv, tb, th, hoch], [tb, links, 0, hoch], [rechts, ganz, 0, hoch], [links, rechts, 0, unten], [links, rechts, oben, hoch]] as const) wand(0, von, bis, u, o);
  for (const s of [-1, 1] as const) wand(s, -tief / 2 + D / 2, tief / 2, 0, hoch);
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
  const loden = tuch(b, farbe, farbe % 2 ? 'wollkoeper' : 'loden'), ph = b.zufall() * 6, neigt = (b.zufall() - .5) * .05;
  const punkt = (u: number, v: number): [number, number, number] => {
    const w = u * Math.PI * 2, weit = v < .2 ? .03 + .14 * Math.sin(v / .2 * Math.PI / 2) : .17 + .055 * (v - .2);
    const falte = .034 * v * Math.sin(5 * w + 2.4 * v + ph) + .017 * v * Math.sin(11 * w - 3 * v + ph) - .02 * Math.exp(-(((w - 1.5 - .12 * v) / .1) ** 2)) * v, dick = .03 + .04 * Math.min(1, v * 3);
    return [x + neigt * v + (weit + falte) * Math.cos(w), y - v * lang - (.016 * Math.sin(2 * w + ph) + .008 * Math.sin(5 * w)) * v - .02 * Math.abs(Math.cos(w)) * Math.min(1, v * 6), Math.max(.032, .055 + (dick + 1.3 * falte) * Math.sin(w))];
  };
  b.teil(loden, bahn(72, 24, punkt), 0, 0, 0).name = 'Mantel';
  for (const s of [-1, 1]) b.teil(loden, bahn(24, 18, (u, v) => {
    const w = u * Math.PI * 2, r = (.058 - .014 * v) * Math.min(1, .25 + v * 5) + .007 * Math.sin(3 * w + 14 * v + ph) + .005 * Math.sin(26 * v + s) * Math.exp(-(((v - .5) / .2) ** 2)), fall = v * lang * (.6 + .02 * s);
    return [x + neigt * v + s * (.135 + .06 * Math.min(1, v * 4) + .02 * v) + r * Math.cos(w), y - .06 - fall, .075 + .045 * v * v + r * .9 * Math.sin(w)];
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

/** Papier an der Wand bei z = 0, oben mit zwei Nägeln fest, unten wellt es sich ab. `rand`: untere Ecke eingerollt. */
function aushang(b: Stubenbau, x: number, y: number, breit: number, hoch: number, art: Papierart, saat: number, dreh = 0) {
  const m = stoff(0xffffff, .92); m.map = papierbild(art, saat, breit, hoch); m.side = THREE.DoubleSide; m.userData.art = 'papier' satisfies Alterart;
  const ecke = saat % 2 ? 1 : -1, ab = b.gruppe.children.length;
  b.teil(m, bahn(14, 14, (u, v) => { const a = u - .5, tief = 1 - v, roll = Math.max(0, tief + ecke * a - .95) / .55; return [(a - ecke * .06 * roll * roll) * breit, (v - .5) * hoch + .05 * roll * roll * hoch, .001 + .006 * tief * (1 + Math.sin(7 * a + saat)) + .045 * roll ** 1.6]; }), 0, 0, 0).name = 'Papier';
  for (const s of [-1, 1]) nagel(b, s * (breit / 2 - .012), hoch / 2 - .012, .011);
  const lage = new THREE.Matrix4().makeRotationZ(dreh).setPosition(x, y, 0); for (const o of b.gruppe.children.slice(ab)) o.applyMatrix4(lage);
}
/** Altes Lichtbild im Holzrahmen, hängt schief am Nagel. `aus`: Ausschnitt der Vorlage, links unten u/v und Breite. */
function lichtbild(b: Stubenbau, x: number, y: number, breit: number, hoch: number, aus: [number, number, number], dreh = .035) {
  const m = fotos.get(b) ?? stoff(0x2a2018, .5); m.userData.art = 'papier' satisfies Alterart; m.userData.foto = true; fotos.set(b, m);
  const ab = b.gruppe.children.length, g = new THREE.PlaneGeometry(breit, hoch), uv = g.attributes.uv!, r = .028; for (let i = 0; i < uv.count; i++) uv.setXY(i, aus[0] + uv.getX(i) * aus[2], aus[1] + uv.getY(i) * aus[2] * 2 * hoch / breit);
  b.teil(m, g, 0, 0, .014).name = 'Lichtbild'; b.kasten(b.holz, 0, 0, .006, breit, hoch, .01, 0, 0x5a4a3a);
  for (const s of [-1, 1]) { b.kasten(b.holz, s * (breit / 2 + r / 2 - .004), 0, .012, r, hoch + 2 * r - .008, .022, .004, 0x6d5338); b.kasten(b.holz, 0, s * (hoch / 2 + r / 2 - .004), .012, breit, r, .022, .004, 0x6d5338); }
  const lage = new THREE.Matrix4().makeRotationZ(dreh).setPosition(x, y, 0); for (const o of b.gruppe.children.slice(ab)) o.applyMatrix4(lage);
  nagel(b, x - dreh * .1, y + hoch / 2 + r + .012, .03);
}
const fotos = new WeakMap<Stubenbau, THREE.MeshStandardMaterial>();
/** Geflickt: aufgenageltes Blech oder Brett auf der Wand bei z = 0. */
function flicken(b: Stubenbau, x: number, y: number, breit: number, hoch: number, dreh: number, art: 'blech' | 'brett') {
  const ab = b.gruppe.children.length;
  // Ein Rest Wellblech: Wellen im Abstand von 7,6 cm, Ecken verbogen.
  if (art === 'blech') b.teil(lack(b, 0x4c4d4a, .72, .45), bahn(Math.ceil(breit / .0095), 5, (u, v) => [(u - .5) * breit + .006 * Math.sin(9 * v), (v - .5) * hoch + .007 * Math.sin(8 * u), .012 + .009 * Math.cos((u - .5) * breit / .076 * 6.283) + .03 * Math.max(0, u + v - 1.72) ** 1.3]), 0, 0, 0); else b.kasten(b.holz, 0, 0, .011, breit, hoch, .022, .003, ton(b, 0xc4ad8c));
  for (const s of [-1, 1]) for (const t of [-1, 0, 1]) b.walze(b.eisen, s * (breit / 2 - .025), t * (hoch / 2 - .022), art === 'blech' ? .02 : .023, .006, .006, .006, 7).rotation.x = Math.PI / 2;
  const lage = new THREE.Matrix4().makeRotationZ(dreh).setPosition(x, y, 0); for (const o of b.gruppe.children.slice(ab)) o.applyMatrix4(lage);
}
/** Was an Schuhen hängt und der Wind hereinträgt: Laub, Späne und Bröckchen, dicht an den Wänden, dünn im Raum. Liegt flach. */
function kehricht(b: Stubenbau, breit: number, tief: number, zahl: number, farben: number[]) {
  const g = new THREE.CircleGeometry(1, 5), p = g.attributes.position!; for (let i = 0; i < p.count; i++) p.setZ(i, .25 * p.getX(i) ** 2 + .1 * p.getY(i)); g.computeVertexNormals();
  const n = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: .95 }), zahl), o = new THREE.Object3D(), f = new THREE.Color(); n.name = 'Streu'; n.receiveShadow = true;
  for (let i = 0; i < zahl; i++) {
    const r = .09 + .5 * b.zufall() ** 2.4, seite = Math.floor(b.zufall() * 3), quer = b.zufall() - .5; o.position.set(seite ? (seite === 1 ? -1 : 1) * (breit / 2 - r) : quer * (breit - .2), .003, seite ? quer * (tief - 1.4) - .5 : -tief / 2 + r);
    const s = .006 + .02 * b.zufall() ** 2; o.rotation.set(-Math.PI / 2 + (b.zufall() - .5) * .3, 0, b.zufall() * 6.28, 'YXZ'); o.scale.set(s, s * (.4 + .5 * b.zufall()), s); o.updateMatrix(); n.setMatrixAt(i, o.matrix); n.setColorAt(i, f.set(farben[Math.floor(b.zufall() * farben.length)]!).multiplyScalar(.5 + .6 * b.zufall()));
  }
  b.gruppe.add(n);
}

/** Das Revier auf einem alten Messtischblatt, die Grenze mit rotem Garn abgesteckt. */
function karte(b: Stubenbau, x: number, y: number) {
  aushang(b, x, y, .66, .5, 'karte', 41, -.022);
  const rot = lack(b, 0x7c3a2b, .9), ecken = [[-.24, .14], [-.05, .17], [.06, .08], [.05, -.06], [-.09, -.13], [-.25, -.1]] as const;
  for (const [i, [a, c]] of ecken.entries()) { const [d, e] = ecken[(i + 1) % ecken.length]!; bogen(b, rot, .0016, [[x + a, y + c, .022], [x + (a + d) / 2, y + (c + e) / 2 - .004, .021], [x + d, y + e, .022]]); nagel(b, x + a, y + c, .024); }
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
  const sack = tuch(b, 0xa89878, 'leinen', 1.7);
  huelle(b, sack, [x, .385, z], [.4, .1, .96], true);
  const kissen = tuch(b, 0xbdb29c, 'leinen'); huelle(b, kissen, [x, .53, z - .72], [.3, .075, .2], true);
  const wolle = tuch(b, decke, 'wollkoeper', 2.2, 1 + decke % 2);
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
/** Merkt sich, wo es qualmt; darüber schwärzt `gebrauch.ts` Wand und Decke. */
const russ = (b: Stubenbau, x: number, y: number, z: number, stark: number) => { ((b.gruppe.userData.russ ??= []) as THREE.Vector4[]).push(new THREE.Vector4(x, y, z, stark)); };
function flamme(b: Stubenbau, x: number, y: number, z: number, staerke: number) {
  russ(b, x, y + .3, z, .6);
  const licht = new THREE.PointLight(0xffaf61, LATERNE.candela * staerke, 0, 2);
  licht.position.set(x, y + .185, z);
  // Schatten wie im Torfstadel, sonst überstrahlt die Flamme ihr eigenes Gehäuse.
  licht.castShadow = true; licht.shadow.camera.near = .018; licht.shadow.camera.far = 6; licht.shadow.normalBias = .002; licht.shadow.mapSize.set(512, 512);
  b.gruppe.add(licht);
}

/** Ofen aus einer Gasflasche, Ofenrohr durch die Wand bei x = `wand`. Die Tür steht einen Spalt offen, daraus kommt der Schein; `glutrest` unter 1: nur noch lau. */
function flaschenofen(b: Stubenbau, x: number, z: number, wand = 2.56, glutrest = 1) {
  const s = Math.sign(wand); russ(b, x, .72, z, .75);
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
  const email = lack(b, farbe, .4, .1), rand = lack(b, 0x23262a, .5);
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
    b.teil(tuch(b, farbe, 'leinen'), bahn(28, 18, (u, v) => { const [x, y, z] = auf(t + (u - .5) * breit / l), w = (.012 + .02 * v) * Math.sin(u * 15 + v * 1.5); return [x + q[0]! * w, y - v * lang + .008 * Math.sin(u * 8), z + q[1]! * w]; }), 0, 0, 0).name = 'Tuch';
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
function striche(b: Stubenbau, x: number, y: number, reihen: number[], farbe = 0x2a2622, gross = 1) {
  const kohle = lack(b, farbe, 1);
  for (const [r, n] of reihen.entries()) for (let i = 0; i < n; i++) {
    const g = Math.floor(i / 5), k = i % 5;
    const m = b.kasten(kohle, x + gross * (g * .15 + (k < 4 ? k * .024 : .036)), y - r * gross * .1 + (b.zufall() - .5) * .006, .0015, .005 * gross, gross * (k < 4 ? .066 : .115), .002);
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
  const jute = tuch(b, farbe, 'leinen', 2.4);
  stelle(b, [x, y, z], dreh, () => { huelle(b, jute, [0, 0, 0], [.33, .1, .2], true); for (const s of [-1, 1]) b.kasten(lack(b, 0x6a5c44, .95), s * .3, .012, 0, .006, .012, .3, .002); });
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
  const heu = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .97, side: THREE.DoubleSide }); heu.userData.art = 'heu' satisfies Alterart; b.teil(heu, g, 0, 0, 0).name = 'Heu';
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
  // Zwei von fünf Halmen genügen neben der übrigen Scheune.
  const lage = new THREE.Matrix4(); let n = 0; for (let i = 0; i < halme.count; i++) if (i % 5 < 2) { halme.getMatrixAt(i, lage); halme.setMatrixAt(n++, lage); } halme.count = n;
  kern.dispose(); garn.dispose(); halme.name = 'Halme'; halme.position.set(dx, 0, dz); halme.receiveShadow = true; b.gruppe.add(halme);
}

/** Zufluchten: Die Flamme ist 7 cm hoch, ein dünner Draht davor wirft keinen Schlagschatten. Dazu der Rückwurf von Boden und Wänden ohne eigenen Schatten, wie im Torfstadel. */
function weich(b: Stubenbau, ab: number, x: number, y: number, z: number, staerke: number) {
  // Tank, Haube und Draht werfen keinen Schatten: Eine Flamme als Punkt zöge daraus einen harten schwarzen Kreis auf Boden und Decke. In Wahrheit streuen Glas und Haube das Licht dorthin. Vereinfachung.
  for (const o of b.gruppe.children.slice(ab)) if (o instanceof THREE.PointLight) { o.shadow.intensity = .8; o.shadow.camera.near = .2; o.shadow.radius = 5; }
  const licht = new THREE.PointLight(0xffa860, LATERNE.candela * staerke * .7, 0, 2); licht.position.set(x + .35, y - .45, z + 1.3); b.gruppe.add(licht);
  // Heller Kern im verrußten Glas und ein schwacher Hof im Dunst des Raums, immer zum Auge gedreht.
  for (const [breit, hoch, hell, vor] of [[.13, .17, .95, .02], [.62, .62, .3, .1]] as const) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: schein(), color: new THREE.Color(0xffb45c).multiplyScalar(hell), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false, fog: false }));
    s.raycast = () => {}; s.scale.set(breit, hoch, 1); s.position.set(x, y + .185, z + vor); b.gruppe.add(s);
  }
}
/** Runder Verlauf, weiß auf schwarz. */
function schein(): THREE.DataTexture {
  const n = 64, d = new Uint8Array(n * n * 4);
  for (let i = 0; i < n * n; i++) { const r = Math.min(1, Math.hypot((i % n + .5) / n - .5, (Math.floor(i / n) + .5) / n - .5) * 2), v = 255 * (1 - r) ** 2.4; d.set([v, v, v, 255], i * 4); }
  const t = new THREE.DataTexture(d, n, n); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}
/** Laterne ohne Becher an einem Draht, Fuß auf `y`, Haken bei `oben`. */
function haengelaterne(b: Stubenbau, x: number, y: number, z: number, oben: number, staerke = .4) {
  const ab = b.gruppe.children.length, blech = new THREE.MeshBasicMaterial({ color: 0x1b1410 }); laterneUndBecher(b, false);
  // Verrußtes Blech im Gegenlicht als Umriss: Drei Zentimeter neben der Flamme überstrahlt sonst jede Farbe.
  for (const o of b.gruppe.children.slice(ab)) if (o instanceof THREE.Mesh && o.material instanceof THREE.MeshStandardMaterial) o.material = blech;
  for (const o of b.gruppe.children.slice(ab)) o.applyMatrix4(new THREE.Matrix4().makeTranslation(x + .797, y - .40, z - .825));
  bogen(b, b.eisen, .0022, [[x, y + .38, z - .032], [x + .006, y + .41, z - .03], [x, oben - .03, z - .03]]);
  bogen(b, b.eisen, .005, [[x, oben, z - .03], [x, oben - .03, z - .03], [x + .014, oben - .045, z - .03], [x + .022, oben - .025, z - .03]]);
  flamme(b, x, y, z, staerke); weich(b, ab, x, y, z, staerke);
  for (const o of b.gruppe.children.slice(ab)) o.userData.lot = [x, oben, z];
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

/** Tasse mit Henkel, Boden auf `y`. */
function tasse(b: Stubenbau, x: number, y: number, z: number, farbe: number, dreh = 0) {
  const email = lack(b, farbe, .38, .1);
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
  weichlage(b, tuch(b, 0xa3957a, 'leinen', 1.7), 0, .383, 0, 1.84, .08, .68, .012, .09);
  huelle(b, tuch(b, 0xc2b8a2, 'leinen'), [-.7, .475, 0], [.17, .06, .27], true, [36, 12]);
  const wolle = tuch(b, decke, decke % 3 ? 'loden' : 'wollkoeper', 2.2, decke % 3);
  if (zustand === 'frei') { faltdecke(b, wolle, .6, .424, .02, .42, .5); return; }
  const wild = zustand === 'zerwuehlt', von = wild ? -.05 : -.4;
  b.teil(wolle, bahn(40, 26, (u, v) => {
    const l = von + u * (.9 - von), q = (v - .5) * -1.02 + (wild ? .1 * Math.sin(4 * u + 1) : 0), a = Math.abs(q), hang = Math.max(0, a - .37);
    const wurf = wild ? .028 * (1 + Math.sin(l * 19 + q * 9)) + .02 * (1 + Math.sin(l * 9 - q * 17)) : .007 * (1 + Math.sin(l * 14 + q * 6)) + .006 * (1 + Math.sin(l * 5 - q * 11));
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

/** Aus krumm gewachsenem Holz gesägt: Mittellinie in z/y mit Breite je Punkt, `dick` quer dazu, Mitte bei x. */
function schwungholz(b: Stubenbau, x: number, dick: number, punkte: readonly (readonly [number, number, number])[], farbe: number) {
  const mitte = new THREE.SplineCurve(punkte.map(([z, y]) => new THREE.Vector2(z, y))), n = 14, links: THREE.Vector2[] = [], rechts: THREE.Vector2[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, p = mitte.getPoint(t), r = mitte.getTangent(t), k = t * (punkte.length - 1), j = Math.min(punkte.length - 2, Math.floor(k)), w = (punkte[j]![2] + (punkte[j + 1]![2] - punkte[j]![2]) * (k - j)) / 2;
    links.push(new THREE.Vector2(p.x - r.y * w, p.y + r.x * w)); rechts.push(new THREE.Vector2(p.x + r.y * w, p.y - r.x * w));
  }
  const g = new THREE.ExtrudeGeometry(new THREE.Shape([...links, ...rechts.reverse()]), { depth: dick - .012, bevelThickness: .006, bevelSize: .006, bevelOffset: -.006, bevelSegments: 1 }).translate(0, 0, -(dick - .012) / 2).rotateY(-Math.PI / 2);
  const { uv, position: q } = g.attributes; for (let i = 0; i < q.count; i++) uv!.setXY(i, q.getX(i) + q.getZ(i), q.getY(i));
  b.teil(b.holz, g, x, 0, 0).userData.ton = farbe;
}
/** Hörnerschlitten ohne Kufen, längs z auf zwei Klötzen, Hörner an allen vier Ecken. Der Kasten passt zu `tools/stubenstoffe.py`. */
function schlitten(b: Stubenbau) {
  for (const z of [-.5, .46]) b.kasten(b.holz, 0, .04, z, .5, .08, .16, .008, ton(b, 0x8b765d));
  for (const s of [-1, 1]) {
    for (const [i, y] of [.15, .29, .43].entries()) b.kasten(b.holz, s * .29, y, 0, .034, .136, 1.46 - .05 * i, .005, ton(b, 0xf4dcbc));
    for (const z of [-.42, .1, .5]) { b.kasten(b.eisen, s * .3085, .29, z, .003, .4, .036); for (const y of [.13, .27, .42]) b.walze(b.eisen, s * .311, y, z, .007, .007, .006, 8).rotation.z = Math.PI / 2; }
    schwungholz(b, s * .29, .062, [[.7, .02, .1], [.745, .2, .1], [.755, .42, .085], [.79, .62, .07], [.87, .74, .055], [.93, .72, .04]], ton(b, 0xf0d6b4, .85));
    schwungholz(b, s * .29, .062, [[-.72, .02, .1], [-.755, .2, .1], [-.77, .42, .08], [-.81, .58, .06], [-.87, .65, .045]], ton(b, 0xf0d6b4, .85));
  }
  for (const [z, h] of [[.72, .34], [-.72, .34]] as const) for (let i = 0; i < 2; i++) b.kasten(b.holz, 0, .17 + i * .17, z, .53, h / 2 - .006, .032, .004, ton(b, 0xf4dcbc));
  for (let i = 0; i < 4; i++) b.kasten(b.holz, -.195 + i * .13, .1, 0, .124, .03, 1.38, .003, ton(b, 0x9d8a70));
  for (const z of [-.34, .3]) b.kasten(b.holz, 0, .222, z, .54, .03, .2, .004, ton(b, 0xb09878));
  // Was unter der Decke liegt.
  const jute = tuch(b, 0x7a6a50, 'leinen', 2.2); huelle(b, jute, [-.02, .32, -.17], [.115, .115, .14], false, [20, 12]); huelle(b, jute, [.05, .305, .28], [.11, .055, .09], false, [20, 12]);
}

/** Gebrannter Ziegel mit abgestoßenen Ecken. */
function ziegel(b: Stubenbau, m: THREE.Material, x: number, y: number, z: number, lang: number, dreh: number) {
  const roh = new RoundedBoxGeometry(lang, .066, .112, 2, .011), p = roh.attributes.position!, ph = b.zufall() * 90, halb = [lang / 2, .033, .056];
  for (let i = 0; i < p.count; i++) {
    const v = [p.getX(i), p.getY(i), p.getZ(i)], rand = v.filter((c, k) => Math.abs(c) > halb[k]! - .012).length, ab = Math.max(0, wertrauschen(v[0]! * 22 + ph, v[2]! * 22 + v[1]! * 31, 3) - .45) * (rand > 1 ? .075 : .014);
    p.setXYZ(i, v[0]! * (1 - ab / halb[0]!), v[1]! * (1 - ab / halb[1]! * .5), v[2]! * (1 - ab / halb[2]!));
  }
  const n = b.teil(m, roh, x + (b.zufall() - .5) * .012, y, z + (b.zufall() - .5) * .012); n.rotation.set((b.zufall() - .5) * .04, dreh + (b.zufall() - .5) * .1, (b.zufall() - .5) * .04);
  n.userData.ton = new THREE.Color([0x86594a, 0x74493c, 0x8f6552, 0x5e453d, 0x94806e, 0x806657][Math.floor(b.zufall() * 5)]!).multiplyScalar(.45 + .5 * b.zufall()).getHex();
}
/** Offene Feuerstelle: Ziegelring in drei Lagen, vorn eine Lage niedriger, Rost darüber. Sauber ausgekehrt, nur grauer Schleier und Ruß. */
function feuerstelle(b: Stubenbau) {
  const m = stoff(0xffffff, .96), fuge = stoff(0x5a5148, 1), L = .245, W = 3 * L, r = W / 2 - .056;
  m.userData.art = fuge.userData.art = 'ziegel' satisfies Alterart;
  b.teil(lack(b, 0x3a3633, 1), new THREE.CircleGeometry(.3, 24), 0, .006, 0).rotation.x = -Math.PI / 2;
  for (let k = 0; k < 3; k++) {
    const y = .034 + k * .073, stehend = k % 2 === 0;
    for (const s of [-1, 1]) {
      // Lagen im Wechsel durchgehend und eingebunden, damit keine Stoßfuge über der anderen liegt.
      if (s < 0 || k < 2) for (let i = 0; i < (stehend ? 3 : 2); i++) ziegel(b, m, (i - (stehend ? 1 : .5)) * L, y, s * r, L - .012, 0);
      for (let i = 0; i < (stehend ? 2 : 3); i++) if (s < 0 || k < 2 || i > -1) ziegel(b, m, s * r, y, (i - (stehend ? .5 : 1)) * L, L - .012, Math.PI / 2);
    }
    for (const s of [-1, 1]) { if (s < 0 || k < 2) b.kasten(fuge, 0, y - .002, s * r, W - .04, k === 2 || s > 0 && k === 1 ? .05 : .073, .086); b.kasten(fuge, s * r, y, 0, .086, k === 2 ? .05 : .073, W - .04); }
  }
  const oben = .034 + 2 * .073 + .0335, rost = lack(b, 0x4a3a30, .8, .5);
  for (let i = 0; i < 11; i++) b.walze(rost, -.24 + i * .048, oben + .018, -.09, .0055, .0055, .5, 8).rotation.x = Math.PI / 2;
  for (const z of [-.31, -.09, .13]) b.walze(rost, 0, oben + .007, z, .0065, .0065, .66, 8).rotation.z = Math.PI / 2;
}

/** Reisigbesen, Spitzen auf 0: gebogene Ruten in einem Netz, drei Weidenringe, krummer Stiel. */
function reisigbesen(b: Stubenbau) {
  const n = 150, pos: number[] = [], farbe: number[] = [], f = new THREE.Color(), w = () => b.zufall();
  for (let i = 0; i < n; i++) {
    const a = i * 2.4, r = Math.sqrt((i + .5) / n), unten = .02 + .1 * w() ** 2, x = r * Math.cos(a), z = r * Math.sin(a), wirr = (w() - .5) * .05;
    const bahnen = [[.034 * x, .8 - .05 * w(), .03 * z], [.05 * x, .56, .042 * z], [.15 * x + wirr * .5, .3, .07 * z], [.25 * x + wirr, unten, .09 * z + wirr * .4]] as const;
    f.set([0x7a5c3c, 0x64492f, 0x8d6d48][i % 3]!).multiplyScalar(.6 + .6 * w());
    const ecke = (k: number, s: number) => { const d = [.003, .003, .0024, .0009][k]!, c = s * 2.094 + a; return [bahnen[k]![0] + d * Math.cos(c), bahnen[k]![1], bahnen[k]![2] + d * Math.sin(c)]; };
    for (let k = 0; k < 3; k++) for (let s = 0; s < 3; s++) for (const [q, t] of [[k, s], [k, s + 1], [k + 1, s], [k + 1, s], [k, s + 1], [k + 1, s + 1]] as const) { pos.push(...ecke(q, t)); farbe.push(f.r, f.g, f.b); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(farbe, 3)); g.computeVertexNormals();
  b.teil(lack(b, 0xffffff, .97), g, 0, 0, 0).name = 'Reisig';
  const weide = lack(b, 0x9a7c52, .9); for (const [y, r] of [[.74, .037], [.66, .042], [.55, .05]] as const) for (const d of [0, .013]) bogen(b, weide, .0065, Array.from({ length: 8 }, (_, i): [number, number, number] => [r * Math.cos(i * .785), y + d + .004 * Math.sin(i * 2), r * .86 * Math.sin(i * .785)]), true);
  bogen(b, lack(b, 0xa0835c, .8), .0165, [[0, .5, 0], [.006, .9, .004], [-.008, 1.3, -.004], [.004, 1.72, 0]]);
}
/** Hacke mit breitem Blatt, Blatt am Boden. */
function haue(b: Stubenbau) {
  bogen(b, lack(b, 0xa0835c, .8), .0165, [[0, .04, 0], [-.006, .45, .003], [.007, .85, 0], [0, 1.22, 0]]);
  b.walze(b.eisen, 0, .07, 0, .023, .025, .07, 12); b.kasten(b.eisen, 0, .036, .07, .16, .007, .13, .002).rotation.x = .32;
}
/** Wasserkessel mit Tülle und Bügel, Boden auf `y`. Ruß unten. */
function kessel(b: Stubenbau, x: number, y: number, z: number, dreh: number) {
  const blech = lack(b, 0x8a857a, .42, .6), draht = lack(b, 0x3a3530, .6, .5);
  stelle(b, [x, y, z], dreh, () => {
    b.teil(blech, new THREE.LatheGeometry([[0, .002], [.082, .002], [.092, .014], [.09, .06], [.078, .115], [.058, .138], [.056, .146], [.05, .152], [.018, .162], [0, .163]].map(([r, h]) => new THREE.Vector2(r, h)), 26), 0, 0, 0);
    b.walze(draht, 0, .172, 0, .012, .009, .02, 12); bogen(b, blech, .0125, [[.082, .06, 0], [.115, .085, 0], [.13, .125, 0], [.15, .14, 0]]);
    bogen(b, draht, .004, [[-.066, .128, 0], [-.085, .19, 0], [0, .255, 0], [.085, .19, 0], [.066, .128, 0]]);
  });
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
type Raumbau = (b: Stubenbau, rechts: AnWand, o: { hinten: AnWand; links: AnWand; spindOffen?: boolean }) => Platz[];
/** D1762: Räume mit Bretterwänden; alle anderen haben Täfer und Putz. Jeder Ort bekommt sein eigenes Holz. */
const HUELLE: Record<string, Bretterhuelle> = {
  'steinbruch-wart': { ton: 0xcdb89a }, almhuette: { ton: 0xf4e0c4, dielen: true }, 'unterstand-mitte': { ton: 0xbdb8ac }, 'remise-am-steig': { ton: 0xd2b08a, unterzug: -1.28 },
  'schuppen-nordufer': { ton: 0xb4b5ae, nass: .8 }, 'feldscheune-waldrand': { ton: 0xf0dcc0, stehend: true, staender: [-1.55, 2.3] },
  'heustadel-graben': { ton: 0xf0dab8, stehend: true, staender: [-1.2, .62, 2.3] }, 'stadel-hangweg': { ton: 0xdcd0bc, stehend: true, staender: [-2.9, .62, 2.3], tor: TOR['stadel-hangweg'] },
};
/** `rechts` baut an der rechten Wand: x läuft vom Fenster nach vorn, z zeigt in den Raum. `links`: x läuft von vorn zum Fenster, 0 in Raummitte. `hinten`: x wie im Raum. */
export const RAEUME: Record<string, Raumbau> = {
  /** „Bis zur Kante da vorn ist es mein Revier.“ Karte mit rotem Strich, Fernglas am Fenster, Rehkronen, alles griffbereit. */
  'dorf-foerster': (b, rechts, { hinten }) => {
    hinten(() => lichtbild(b, .2, 1.62, .26, .18, [.35, .2, .5]));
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
    hinten(() => { nagel(b, 1.35, 2.2); aushang(b, .14, 1.55, .2, .26, 'zeichnung', 12, .05); }); rechts(() => nagel(b, -1.5 + RAUM.stube.t * .18, 2.2));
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
  'dorf-bursche': (b, rechts, { hinten }) => {
    hinten(() => lichtbild(b, .12, 1.6, .26, .18, [.05, .3, .45], -.05));
    const tisch = 2 * KISTE + .012;
    schildplatte(b, 1.42, tisch, -1.72); fernglas(b, 1.36, tisch + .003, -1.64, -.4); flasche(b, 1.56, tisch + .003, -1.82);
    stelle(b, [.74, 0, -1.2], 2.2, () => autositz(b)); stiefel(b, 1.22, -1.05, .5); kanister(b, 1.98, 0, -1.98, .1, 0x7a3c30);
    palettenbett(b, 2.085, -.56, 0x5f7486); scheibenflicken(b, 1, -1, ['A2075', 'EL931', 'UE4408', 'HA712']);
    rechts(() => { angeln(b, .1, 2.12, 2); netz(b, -.05, 1.84, 1, .62); laufrad(b, .82, 1.45); });
    return [['kiste', 1.42, 0, -1.72], ['kiste', 1.42, KISTE, -1.72, .08]];
  },
  /** Trägt Wasser vom Bach herauf: Eimer, Kanister, Flaschen, Wanne und die Schultertrage. Wäsche trocknet am Fenster. */
  'dorf-magd': (b, rechts, { hinten }) => {
    hinten(() => { nagel(b, 1.45, 2.12); aushang(b, .12, 1.5, .21, .28, 'zeichnung', 7, -.04); }); rechts(() => nagel(b, -.7 + RAUM.stube.t * .18, 2.08));
    wandbrett(b, .94, .84, 1.3); for (const o of b.gruppe.children.slice(-5)) o.position.z -= 2.14;
    for (let i = 0; i < 7; i++) flasche(b, .46 + i * .12, .84, -1.966);
    wanne(b, 1.6, -1.56); kanister(b, .64, 0, -1.92, .1, 0x46607a); kanister(b, 1.02, 0, -1.94, -.1, 0xb0a890);
    palettenbett(b, 2.085, -.24, 0x8a6a58); leine(b, [1.45, 2.12, -2.12], [2.52, 2.08, -.7], [[.22, .34, .5, 0xb3aa98], [.52, .3, .42, 0x8f9aa0], [.8, .32, .62, 0xa58a74]]);
    rechts(() => { trage(b, .62, 1.72); kennzeichen(b, .6, 1.17, .0045, 'PAHU21', .01); });
    return [['eimer', .6, 0, -.86, .4], ['eimer', .96, 0, -1.14, 1.9]];
  },
  /** „Tor zu.“ Schlüssel, Werkzeug und Saatgut gehören ihr, und sie weiß von jedem Stück, wo es ist. Der Tisch kommt aus einem Büro. */
  'hof-tremmel': (b, rechts, { hinten }) => {
    hinten(() => { aushang(b, .16, 1.56, .24, .36, 'kalender', 23, .015); aushang(b, -.16, 1.46, .15, .2, 'zettel', 24, -.06); });
    buerotisch(b, 1.1, -1.76); laterne(b, .58, .74, -1.8); buecher(b, 1.055, .742, -1.7, [0x3a3f4a, 0x5a3a30, 0x4b4a38], .1);
    sack(b, .8, .1, -.92, 0x9a8a68, .1); sack(b, .78, .29, -.94, 0x85785c, -.12); sack(b, .82, .47, -.9, 0xa39372, .2);
    // Regal längs der rechten Wand: Gläser mit Saatgut, Rechnungsbücher, Konserven.
    for (const [i, f] of [0x8a6a3a, 0x59602f, 0xa08a5a, 0x6a4a2c, 0x7a7a4a].entries()) glas(b, 2.38, REGAL[4]!, -.26 + i * .13, f);
    for (const [i, f] of [0x4a3a30, 0x2f3b45, 0x5b5a3c].entries()) buecher(b, 2.33, REGAL[3]! + .002, -.2 + i * .3, [f, 0x6f6450, f], 1.4);
    for (let i = 0; i < 7; i++) { const z = -.26 + i * .11; if (i !== 3) { b.walze(lack(b, 0x9a9a94, .4, .6), 2.38, REGAL[2]! + .055, z, .042, .042, .11, 18); b.walze(lack(b, i % 2 ? 0x7a3c30 : 0x4a6048, .8), 2.38, REGAL[2]! + .055, z, .0425, .0425, .08, 18); } }
    for (const s of [-.16, .22]) topf(b, 2.33, REGAL[1]!, .12 + s, s < 0 ? 0x8a8f8a : 0x5f4a3a); topf(b, 2.33, REGAL[5]! + .003, .3, 0x7d6a50);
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
      haken(b, -1.36, -.36, 1.68, 4); mantel(b, -.985, 1.68, .86, 0x4a5568); aushang(b, -.5, 1.4, .24, .36, 'kalender', 31, -.03); lehne(b, -.38, .22, .93, () => geraet(b, 'stock')); lehne(b, 1.4, .34, 1.45, () => geraet(b, 'schaufel'));
    });
    return [['kiste', .84, 0, -1.24]];
  },
  /** Der Ofen zieht, das Holz ist trocken gestapelt, sechs Tassen im Regal. Seit Jahren bewirtschaftet sie keiner: aufgeräumt, nichts liegt herum. */
  almhuette: (b, _, { hinten, links }) => {
    kachelofen(b, -1.92, -1.5, 2.19); scheitholz(b, -1.28, -1.96, 1.3, 8);
    stelle(b, [1.02, 0, -1.32], 0, () => brettertisch(b, 1.4, .74)); stelle(b, [1.02, 0, -.66], 0, () => holzbank(b, 1.3)); buecher(b, .78, .74, -1.3, [0x5a3a30], .3); glas(b, 1.12, .74, -1.42, 0x8a6a3a);
    stelle(b, [-1.45, 0, .22], 0, () => liege(b, 0x7a4a3c, 'frei'));
    hinten(() => {
      wandbrett(b, -.62, 1.3, 1.06); for (let i = 0; i < 6; i++) tasse(b, -1.03 + i * .16, 1.3, .11, [0xd0c8b3, 0x5f7486, 0xd0c8b3, 0x9a4a3a, 0xd0c8b3, 0x7b8a5a][i]!, .6 + (i % 3) * .4);
      wandbrett(b, -.62, 1.68, 1.06); topf(b, -.94, 1.68, .115, 0x7d8a8f); topf(b, -.62, 1.68, .115, 0x8a5a48); for (const [i, f] of [0x6a4a2c, 0x59602f].entries()) glas(b, -.36 + i * .13, 1.68, .11, f);
      lichtbild(b, .09, 1.74, .2, .15, [.1, .25, .4]); aushang(b, .08, 1.36, .16, .22, 'zettel', 44, .03);
    });
    links(() => { haken(b, .42, .86, 1.72, 2); seil(b, .75, 1.72, .12); });
    return [];
  },
  /** Wo früher Stühle waren, stehen Pritschen in zwei Reihen, eine ist frei. Wer Wache hat, dessen Decke liegt noch, wie er aufgestanden ist. */
  'terrasse-saal': (b, _, { hinten, links }) => {
    hinten(() => { lichtbild(b, -1.62, 1.66, .34, .24, [.05, .1, .6]); lichtbild(b, -1.16, 1.58, .22, .28, [.5, .1, .28], -.06); aushang(b, -.52, 1.6, .5, .38, 'karte', 51, .02); });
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
    hinten(() => { flicken(b, -1.36, 1.42, .56, .15, .05, 'brett'); flicken(b, -.92, 1.2, .32, .26, -.06, 'blech'); lehne(b, -.27, .36, 1.9, () => brettertuer(b, .85, 1.9, 0xa8987f), .02); });
    links(() => { umriss(b, 1.12, 1.62, 'saege'); umriss(b, .66, 1.6, 'beil'); umriss(b, .3, 1.62, 'sichel'); });
    stelle(b, [.6, 0, -.92], .3, () => schubkarre(b)); haengelaterne(b, -1.42, 1.62, -1.17, 2.24, .5);
    return [];
  },
  /** Schlitten ohne Kufen, Feuerstelle aus Ziegeln, sauber ausgekehrt, der Besen daneben. Fünferbündel an der Wand, im letzten vier. */
  'remise-am-steig': (b, _, { hinten, links }) => {
    stelle(b, [-1.34, 0, -.42], .1, () => schlitten(b)); stelle(b, [-.22, 0, -.42], .06, () => feuerstelle(b)); haengelaterne(b, -.66, 1.64, -.27, 2.24, .9);
    hinten(() => {
      striche(b, -.37, 1.53, [19], 0xd8d2c4, 1.02); haken(b, -1.76, -1.56, 1.98, 1);
      lehne(b, -.72, .24, 1.66, () => reisigbesen(b), .05); lehne(b, -.46, .3, 1.2, () => haue(b), -.05);
    });
    links(() => { wandbrett(b, .92, 1.52, .84); kessel(b, .78, 1.52, .11, .5); tasse(b, 1.1, 1.52, .12, 0x9a968a, .6); kraeuter(b, 1.24, 1.49, .12, 0x7d7045); });
    streu(b, [-1.95, -.75, .1, 1.05], 70, 0x8a7446); streu(b, [-1.0, 1.4, -1.6, -1.2], 90, 0x8a7446); streu(b, [-.7, .5, -.2, .5], 26, 0x7a6640);
    return [['fass', .92, 0, -1.26], ['tuch/schlitten', -1.34, .012, -.42, .1, 0x6e6455], ['tuch/lappen', -1.66, 2.02, -1.565, 0, 0x9a8a6e]];
  },
  /** Der Kahn mit dem Spind darunter bleibt, wie ihn der Spielstand braucht (D941). Pinsel im Eimer, der Deckel liegt daneben. Die unteren Bretter sind nass. */
  'schuppen-nordufer': (b, _, { hinten, links, spindOffen }) => {
    b.teil(lack(b, 0xffffff, .9), norduferboot(spindOffen ?? false), 0, 0, 0).name = 'Kahn';
    const pech = lack(b, 0x15120f, .62), y = KISTE; b.walze(pech, .44, y + .19, .3, .118, .118, .012, 24);
    b.walze(b.eisen, .84, y + .008, .3, .165, .165, .014, 32); b.walze(pech, .85, y + .0165, .31, .07, .07, .003, 14);
    const pinsel = b.gruppe.children.length; b.walze(b.holz, 0, .24, 0, .014, .018, .3, 12); b.kasten(b.eisen, 0, .085, 0, .07, .05, .028, .003); b.kasten(pech, 0, .035, 0, .068, .07, .024, .004);
    for (const o of b.gruppe.children.slice(pinsel)) o.applyMatrix4(new THREE.Matrix4().makeRotationZ(-.2).setPosition(.4, y + .17, .3));
    hinten(() => { lehne(b, -1.62, .3, 2.12, () => geraet(b, 'ruder')); lehne(b, -1.38, .34, 2.12, () => geraet(b, 'ruder'), .03); netz(b, -.55, 2.02, 1.2, .62); });
    links(() => { angeln(b, .6, 1.95, 2); flicken(b, .5, 1.3, .4, .3, .06, 'blech'); }); haengelaterne(b, -1.25, 1.6, -.27, 2.24, .5);
    return [['kiste', .64, 0, .3], ['eimer', .44, KISTE, .3, .5]];
  },
  /** Der Ofen ist noch lau, Holz liegt daneben: Wer geht, legt nach. Die Stellhebel führen zu Weichen, die keiner mehr stellt. */
  blockstelle: (b, _, { hinten }) => {
    stelle(b, [.32, 0, -1.22], 0, () => hebelbank(b, 5)); flaschenofen(b, -1.6, -.92, -2.06, .3); topf(b, -1.54, .741, -.86, 0x5f7486);
    scheitholz(b, -1.3, -1.44, .9, 4); stelle(b, [-1.86, 0, .02], Math.PI / 2, () => holzbank(b, .9)); haengelaterne(b, -.38, 1.66, -1.17, 2.24, .5);
    hinten(() => { gleistafel(b, -1.08, 1.56); aushang(b, -.42, 1.42, .2, .27, 'zettel', 61, -.03); aushang(b, .06, 1.6, .24, .36, 'kalender', 63, .02); });
    return [['eimer', -1.22, 0, -.62, .6]];
  },
  /** Ins Türblatt ist ein Pfeil geritzt, daneben steht: heim. Pressheu, Milchkannen und Gerät für die Wiese vor dem Tor. */
  'feldscheune-waldrand': (b, _, { hinten }) => {
    pressheu(b, -2.6, -1.72); faltdecke(b, tuch(b, 0x7a4a3c, 'wollkoeper', 2.2, 2), -2.56, .681, -1.75, .5, .36, 3);
    kanne(b, -1.5, -2.16, .4); kanne(b, -1.68, -1.8, 2); haengelaterne(b, -.98, 1.78, -.92, 3.44, 2); radkappe(b, .9, KISTE, -1.9, 0x8a5a3a); flasche(b, 1.24, KISTE, -1.92); streu(b, [-3, 1.4, -2.4, 1.2], 330);
    hinten(() => {
      stelle(b, [-.6, .012, .016], 0, () => brettertuer(b, .95, 2, 0xa8957a, true));
      for (const s of [-1, 1]) b.kasten(b.holz, -.6 + s * .53, 1.02, .025, .1, 2.04, .05, .004, 0x8d7861); b.kasten(b.holz, -.6, 2.09, .025, 1.18, .1, .05, .004, 0x8d7861);
      lehne(b, .33, .42, 1.62, () => geraet(b, 'rechen')); lehne(b, -1.3, .4, 1.7, () => geraet(b, 'gabel')); sense(b, -2.6, 1.85); flicken(b, -1.86, 1.62, .4, .5, .04, 'blech'); flicken(b, 2.75, 1.5, .17, .95, .05, 'brett');
    });
    return [['kiste', 1.02, 0, -1.9]];
  },
  /** Das Heu vom Vorjahr ist noch drin, fast bis unter die Balken. Gabel, Rechen und Sense hängen, wo man sie im Sommer wieder braucht. */
  'heustadel-graben': (b, _, { hinten }) => {
    heuhaufen(b, -2.6, -1.8, 2.2, 1.95, 2, [-3.43, 3.43, -2.53, 2], { farbe: 0x94814e, halme: 7000 }); heuhaufen(b, 2.05, -1.85, 1.4, .95, .95, [-3.4, 3.3, -2.53, 2], { farbe: 0x8d7c50, halme: 2500 });
    haengelaterne(b, .18, 1.72, -.92, 3.44, 1.7); streu(b, [-1, 1.6, -2.3, 1.3], 420, 0xa48f58);
    hinten(() => { flicken(b, 2.75, 1.75, .18, 1, -.05, 'brett'); flicken(b, 2.8, .95, .42, .34, .04, 'blech'); sense(b, -.55, 1.8); lehne(b, .39, .42, 1.7, () => geraet(b, 'gabel')); lehne(b, -.06, .46, 1.62, () => geraet(b, 'rechen')); });
    return [];
  },
  /** Das Tor zum Hang steht offen, zur Seite geschoben. Im Heu ist eine Mulde, so lang wie ein Mensch. */
  'stadel-hangweg': (b, _, { hinten }) => {
    heuhaufen(b, .3, -1.2, 1.55, 1.1, .82, [-3.43, 3.43, -2.5, 2], { mulde: [.18, -1.02, .74, .34, .4], farbe: 0x968553, halme: 6800 }); streu(b, [-2.6, 1.5, -2.5, 1.2], 520);
    kanne(b, -3.05, -2.2, .3); kanne(b, -2.98, -1.82, 1.6); haengelaterne(b, -.42, 1.86, -.92, 3.44, .8);
    hinten(() => {
      flicken(b, 2.72, 1.5, .42, .5, -.04, 'blech'); flicken(b, -3.2, 1.6, .18, 1.1, .02, 'brett');
      stelle(b, [-.23, .03, .05], 0, () => brettertuer(b, 1.52, 2.2, 0xa8987f)); b.kasten(b.eisen, -1.06, 2.34, .018, 3.2, .05, .036, .003);
      for (const x of [-.8, .34]) { b.kasten(b.eisen, x, 2.24, .073, .05, .3, .016, .002); b.walze(b.eisen, x, 2.34, .05, .045, .045, .026, 18).rotation.x = Math.PI / 2; }
    });
    // Hinter dem Tor steht dasselbe Tal wie im Fenster; das Bild legt `Stubenmoebel.tsx` auf.
    const [von, bis, hoch] = TOR['stadel-hangweg']!, tal = b.teil(new THREE.MeshBasicMaterial(), new THREE.PlaneGeometry(bis - von, hoch), (von + bis) / 2, hoch / 2, -2.8); tal.castShadow = false; tal.userData.draussen = 1;
    return [];
  },
};

/** Wie weit der Raum heruntergekommen ist: 1 = üblich. Wer Ordnung hält, putzt auch. */
const ZUSTAND: Record<string, number> = { almhuette: .7, 'hof-tremmel': .75, 'dorf-magd': .8, 'unterstand-mitte': 1.15, 'schuppen-nordufer': 1.15 };
/** Bretterscans aus `haus6/holz` für Boden, Wand und Möbel: 0 grau, 2 braun, 4 alter grüner Anstrich. */
const BRETTER: Record<string, [number, number, number]> = {
  'dorf-foerster': [0, 4, 2], 'dorf-alte': [0, 2, 0], 'dorf-bursche': [2, 0, 0], 'dorf-magd': [0, 4, 0], 'hof-tremmel': [2, 2, 2], 'terrasse-saal': [0, 4, 2], blockstelle: [2, 4, 0],
  'steinbruch-wart': [0, 0, 2], almhuette: [2, 2, 2], 'unterstand-mitte': [0, 0, 0], 'remise-am-steig': [0, 2, 0], 'schuppen-nordufer': [0, 0, 2], 'feldscheune-waldrand': [0, 2, 0], 'heustadel-graben': [0, 0, 2], 'stadel-hangweg': [0, 0, 0],
};
/** Hier ist der Putz bis auf die Ziegel ab (`haus6/bruch`); in den anderen Stuben ist er nur alt. */
const BRUCHPUTZ = new Set(['terrasse-saal', 'blockstelle', 'dorf-bursche', 'dorf-magd']);
/** Standort der Person in den fünf Stuben, wie `baueStube`; dort bleibt der Boden eben. */
const PERSON: Partial<Record<InnenArt, [number, number]>> = { stube: [RAUM.stube.b * .12, -RAUM.stube.t * .05] };

/** `spindOffen` nur im Schuppen am Nordufer. */
export function baueEinrichtung(art: InnenArt, id: string, fenster: { mitte: [number, number, number]; breite: number; hoehe: number }, spindOffen?: boolean): Einrichtung {
  const saat = 1745 + id.length * 31 + id.charCodeAt(id.length - 1), bau = new Stubenbau(saat), { b, t, h } = RAUM[art];
  if (HUELLE[id]) bretterraum(bau, art, fenster, HUELLE[id]); else wohnraum(bau, art, fenster);
  for (const o of bau.gruppe.children) o.userData.schale = o.position.y < .02 ? 'boden' : 'wand';
  if (BRUCHPUTZ.has(id)) bau.putz.userData.bruch = true;
  const plaetze = RAEUME[id]!(bau, tu => stelle(bau, [b / 2 - .06, 0, -t * .18], -Math.PI / 2, tu), {
    hinten: tu => stelle(bau, [0, 0, -t / 2 + .06], 0, tu), links: tu => stelle(bau, [-b / 2 + .06, 0, 0], Math.PI / 2, tu), spindOffen });
  kehricht(bau, b, t, id === 'almhuette' || id === 'remise-am-steig' || art === 'stadel' ? 45 : Math.round(150 * (ZUSTAND[id] ?? 1)), [0x6b5a42, 0x8a744e, 0x4f4030, 0x9a8a68, 0x5f5a40]);
  for (const o of bau.gruppe.children) if (o instanceof THREE.Mesh && (o.material === bau.stoff || o.material.userData.gewebe)) fadenlauf(o.geometry);
  naegel(bau, bau.gruppe.userData.naegel ?? [], saat);
  // Jedes Holzteil bekommt sein eigenes Brett; Dielen, Wände und Möbel eines Raums aus denselben ein, zwei Sorten.
  const wahl = mulberry(saat ^ 0x3b3b), [bau1, bau2, moebel] = BRETTER[id] ?? [2, 2, 2];
  for (const o of bau.gruppe.children) if (o instanceof THREE.Mesh && o.material === bau.holz) {
    const wand = o.userData.schale as 'boden' | 'wand' | undefined, sorte = wand === 'boden' ? bau1 : wand === 'wand' ? bau2 : moebel;
    brettlage(o, sorte + (wahl() < .5 ? 0 : 1), 1 + Math.floor(wahl() * 97));
    o.userData.ton = new THREE.Color(o.userData.ton ?? 0xffffff).multiply(new THREE.Color(...o.userData.gleich as [number, number, number]));
  }
  const feld = verzugsfeld(saat, [b, t, h], PERSON[art]);
  verziehe(bau, feld, saat); legeNaegel(bau);
  // Blinde Scheibe 4 mm vor dem hellen Himmel; der Rahmen deckt ihren Rand.
  const [fx, fy, fz] = fenster.mitte, fensterstand = neigung(feld, fx, fy, fz), stark = ZUSTAND[id] ?? 1;
  const schmutz = bau.teil(new THREE.MeshBasicMaterial({ map: schmutzscheibe(saat, stark), transparent: true, depthWrite: false, toneMapped: false }), new THREE.PlaneGeometry(fenster.breite + .02, fenster.hoehe + .02).translate(fx, fy, fz - .016).applyMatrix4(fensterstand), 0, 0, 0);
  schmutz.receiveShadow = false; schmutz.name = 'Scheibenschmutz';
  const lage: Raumlage = { mass: [b, t, h], fenster: [fx, fy, fenster.breite / 2, fenster.hoehe / 2], russ: bau.gruppe.userData.russ ?? [], stark, tuer: b * .08 };
  return { bau, plaetze, stand: plaetze.map(([, x, y, z]) => neigung(feld, x, y, z)), fensterstand, lage };
}

/** Bilder und Modelle nachreichen; endet auch, wenn etwas fehlt. */
export async function ladeEinrichtung({ bau, plaetze, stand, lage }: Einrichtung, signal: AbortSignal): Promise<void> {
  bau.buendeln();
  const netze = () => bau.gruppe.children.filter((o): o is THREE.Mesh<THREE.BufferGeometry, THREE.Material> => o instanceof THREE.Mesh && !(o instanceof THREE.InstancedMesh));
  const hat = (m: THREE.Material) => netze().some(o => o.material === m), rausch = rauschkarte();
  // Was `buendeln` nicht zusammenfassen konnte, trägt denselben Werkstoff wie der Rest und altert mit.
  const eigen = new Map<THREE.Material, Alterart>([[bau.holz, 'holz'], [bau.putz, 'putz'], [bau.torf, 'erde'], [bau.eisen, 'metall'], [bau.messing, 'metall'], [bau.leder, 'matt']]);
  for (const { material: m } of netze()) { const art = eigen.get(m) ?? m.userData.art as Alterart | undefined; if (art && !m.transparent) altere(m, art, lage, rausch); }
  const tuecher = new Map<Gewebe, THREE.MeshStandardMaterial[]>();
  for (const { material: m } of netze()) if (m instanceof THREE.MeshStandardMaterial && (m === bau.stoff || m.userData.gewebe)) { const g = (m.userData.gewebe ?? 'leinen') as Gewebe; tuecher.set(g, [...tuecher.get(g) ?? [], m]); }
  // In Blender gefallene Tücher (`tools/stubenstoffe.py`): Netz aus der Datei, Stoff und Alterung wie bei allem anderen Gewebe.
  const wuerfe = plaetze.map(p => p[0].startsWith('tuch/') ? { Tuch: tuch(bau, p[5] ?? 0x8a7c66, 'loden', 1.8), Flicken: tuch(bau, 0x7d3f30, 'leinen', 1.4) } : null);
  for (const w of wuerfe) if (w) { tuecher.set('loden', [...tuecher.get('loden') ?? [], w.Tuch]); tuecher.set('leinen', [...tuecher.get('leinen') ?? [], w.Flicken]); }
  const foto = fotos.get(bau);
  /** Karten mit eigener Größe im Deckungskanal: unverrechnet lesen, sonst färbt die Deckung auf die anderen Kanäle ab. */
  const bild = async (pfad: string, farbe: boolean) => {
    const roh = await createImageBitmap(await (await datei(pfad, signal)).blob(), { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
    if (signal.aborted) { roh.close(); signal.throwIfAborted(); }
    const k = new THREE.Texture(roh); k.wrapS = k.wrapT = THREE.RepeatWrapping; k.anisotropy = 8; if (farbe) k.colorSpace = THREE.SRGBColorSpace; k.needsUpdate = true; return k;
  };
  const fertig = await Promise.allSettled([
    bild('/material/haus6/holz-farbe.webp', true).then(k => { bau.holz.map = k; bau.holz.needsUpdate = true; }),
    bild('/material/haus6/holz-relief.webp', false).then(k => { bau.holz.normalMap = k; bau.holz.normalScale.setScalar(1.3); bau.holz.needsUpdate = true; }),
    ...(!hat(bau.putz) ? [] : bau.putz.userData.bruch ? [
      bild('/material/haus6/bruch-farbe.webp', true).then(k => { k.repeat.setScalar(1 / 1.85); bau.putz.map = k; bau.putz.needsUpdate = true; }),
      bild('/material/haus6/bruch-relief.webp', false).then(k => { k.repeat.setScalar(1 / 1.85); bau.putz.normalMap = k; bau.putz.normalScale.setScalar(1.2); bau.putz.needsUpdate = true; }),
    ] : [beziehe([bau.putz], '/stuben/putz.webp', 'map', signal), beziehe([bau.putz], '/stuben/putz-normal.webp', 'normalMap', signal)]),
    ...(hat(bau.torf) ? [beziehe([bau.torf], '/material/dorf-erde.webp', 'map', signal), beziehe([bau.torf], '/material/dorf-erde-relief.webp', 'normalMap', signal)] : []),
    ...(foto ? [beziehe([foto], '/material/dorf-menueausblick.webp', 'map', signal).then(() => { foto.color.set(0xffffff); })] : []),
    // Gewebeproben der Försterkleidung; ihre Deckung ist Rauheit, deshalb unverrechnet lesen. Ohne sie bleibt das gerechnete Gewebe.
    ...[...tuecher].map(async ([name, stoffe]) => {
      const karte = await bild(`/figuren/held/schneider/${name}.webp`, false);
      for (const m of stoffe) { m.map = null; m.roughness = .96; Object.assign(m, { gewebekarte: karte }); altere(m, 'stoff', lage, rausch, { karte: { value: karte }, jeMeter: 1 / (.27 * (m.userData.grob ?? 1)), muster: m.userData.muster ?? 0 }); }
    }),
    ...plaetze.map(async (p, i) => {
      const netz = await ladeModell(bau, p.slice(0, 5) as Stellplatz, signal, true); if (!netz) return;
      netz.visible = !bau.gruppe.userData.verborgen; netz.updateMatrix(); netz.matrixAutoUpdate = false; netz.matrix.premultiply(stand[i]!);
      const wurf = wuerfe[i];
      if (wurf) netz.traverse(o => {
        if (!(o instanceof THREE.Mesh)) return;
        const alt = o.material as THREE.Material; o.material = alt.name === 'Flicken' ? wurf.Flicken : wurf.Tuch; alt.dispose();
      });
      else netz.traverse(o => { if (o instanceof THREE.Mesh) for (const m of [o.material].flat()) { if (p[0] === 'fass' && m instanceof THREE.MeshStandardMaterial) m.color.multiply(new THREE.Color(1.25, .72, 1.05)); altere(m, ['kiste', 'regal', 'eimer', 'leiter'].includes(p[0]) ? 'matt' : 'lack', lage, rausch); } });
    })]);
  if (!signal.aborted) for (const e of fertig) if (e.status === 'rejected') console.warn('Stube ohne Ausstattungsdetail', e.reason);
}
