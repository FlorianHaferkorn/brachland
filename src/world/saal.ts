/**
 * BRACHLAND: Der lange Schlafsaal an der Terrasse (D1801), Vorgabe seit D1849, aus mit `?saal=0`. Bauziel `docs/bilder/zielbild/raum-saal-lang.jpg`.
 *
 * Zwanzig Betten in zwei Reihen, genau eins ist frei. Das Zielbild wirkt länger und niedriger, als das Haus ist: Die Maße kommen von
 * Haus 1719 (Feld `gebaeude` am Ort), die Aufteilung vom Bild. Lage der Dinge aus `tools/raum/terrasse-saal-lang.json`.
 *
 * Aufwand: Vorn stehen die vollen Modelle, in der Mitte leichtere Decken, hinten nur noch leichte Fassungen aus denselben Werkzeugen
 * (`tools/stubenmodelle.py`, `tools/stubenstoffe.py`). Gleiche Modelle sind ein `InstancedMesh`. Die Hülle besteht nur aus Flächen,
 * die man vom Eingang aus sehen kann. Lädt erst mit dem Schalter.
 *
 * Achsen: x quer (links −), y hoch, z zum Eingang. Wandflächen bei x = ±2,60 und z = ±6,00. Alle Maße in m als Setzung.
 */
import * as THREE from 'three';
import {
  aushang, blechschild, bleistift, brettertisch, brotlaib, buecher, emailschale, gardinenstange, geschirrtuch, haengelaterne, haken, holzbank, holzpferd,
  fotos, kehricht, lagen, lehne, lichtbild, nagel, raumspiegel, reisigbesen, stelle, ton, topf, tuch, type Gewebe,
} from './hausrat.js';
import { altere, fadenlauf, nagelschritte, naegel, neigung, verlegeBretter, verzugsschritte, verzugsfeld, type Alterart, type Feld, type Raumlage } from './gebrauch.js';
import { ladeKarte, ladeModell, type Stellplatz } from './stubenbild.js';
import { ladeEinrichtung, platzlage, type Einrichtung, type Platz, type Tuchwahl } from './stubeneinrichtung.js';
import { ladeTalaufnahme, blaueStunde, daemmere, stubenlicht, talbild } from './stubental.js';
import { Stubenbau } from './stubenbau.js';
import { mulberry, wertrauschen } from './wandschaden.js';
import { bindevorhang, fussmatte, TUER, zargeMitBlatt, zinkeimer } from './tuerwand.js';
import { KAMERA, kameraSchritt, START, TUERSTUECKE } from './saalgang.js';
import { BALKEN, BANK, BETT, FREI, LATERNE, LATERNEN as GANGLATERNEN, REIHEN, SAAL, TISCH } from './saalmass.js';
// Die Maße stehen in `saalmass.ts`, damit das Gehen (`saalgang.ts`) dieselben liest, ohne three.js mitzuladen.
export { BALKEN, BETT, FREI, REIHEN, SAAL };
// D1801: Nur der feste Blick aus der offenen Tür behält seine seitlichen Lampen.
export const LATERNEN = [[-1.13, 4.6], [-.86, 1.94], [-.76, -.72]] as const;

const SAAT = 1801;
/** Halbe Innenmaße. */
const X = SAAL.b / 2, Z = SAAL.t / 2;
/** Auge anderthalb Meter vor der nicht gebauten Stirnwand, damit Tisch, Gang und die rechte Bettreihe neben die Ortsspalte passen. `versatz` schiebt den Fluchtpunkt nach links (rund 40 % der Breite). */
export const SAALBLICK = { ort: [-.43, 1.35, 7.5], ziel: [-.43, 1.03, -2.5], fov: 70, versatz: 8.8 } as const;
export function stelleSaalkamera(cam: THREE.PerspectiveCamera, bildformat: number, begehbar = false) {
  // Wer gehen darf, sieht von Anfang an von innen: Von draußen stünde die Tür vor dem Bild.
  if (begehbar) {
    const k = kameraSchritt(null, START.x, START.z, START.gier, KAMERA.neigung, 0);
    cam.position.set(k.x, k.y, k.z); cam.rotation.set(-KAMERA.neigung, START.gier, 0, 'YXZ'); cam.fov = KAMERA.winkel; cam.filmOffset = 0; cam.updateProjectionMatrix(); return;
  }
  cam.position.set(...SAALBLICK.ort); cam.lookAt(...SAALBLICK.ziel); cam.fov = SAALBLICK.fov;
  // Der Fluchtpunkt bleibt in jedem Format beim selben Anteil der Breite.
  cam.filmOffset = SAALBLICK.versatz * bildformat / (16 / 9); cam.updateProjectionMatrix();
}
/** Täfer bis hier, darüber Putz. */
const TAEFER = 1;
/** Fenster in der linken Längswand: Mitten in z. Im Haus sitzen sie alle 3,3 m, das Bild zeigt vier hinter Mänteln und Schild; darum enger. */
export const FENSTER = { orte: [2.95, .35, -2.25, -4.85], breit: 1, unten: 1.06, oben: 2.21, tief: .16 } as const;

// ---------------------------------------------------------------- Hülle

/** Brett nur aus Oberseite und zwei Längskanten, Länge entlang x, Oberseite bei y = 0. Kanten ungleich, nie breiter als gegeben. */
function brett(lang: number, breit: number, saat: number, { teile = 2, kante = .012, rau = .003 } = {}): THREE.BufferGeometry {
  const pos: number[] = [], uv: number[] = [], reihe = (i: number) => {
    const x = (i / teile - .5) * lang, a = breit / 2 - rau * wertrauschen(x * 1.7 + saat, 0, 3), c = breit / 2 - rau * wertrauschen(x * 1.7 + saat, 9, 3);
    return [[x, -kante, -a, 0], [x, 0, -a, kante], [x, 0, c, kante + a + c], [x, -kante, c, a + c + 2 * kante]] as const;
  };
  for (let i = 0; i < teile; i++) { const p = reihe(i), q = reihe(i + 1); for (let k = 0; k < 3; k++) for (const e of [p[k]!, p[k + 1]!, q[k + 1]!, p[k]!, q[k + 1]!, q[k]!]) { pos.push(e[0], e[1], e[2]); uv.push(e[3], e[0]); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals(); return g;
}
/** Behauener Balken entlang x: zwei Seiten und Unterseite mit gebrochenen, ungleichen Kanten. Oben liegt er an den Brettern. */
function balken(lang: number, hoch: number, breit: number, saat: number): THREE.BufferGeometry {
  const pos: number[] = [], uv: number[] = [], n = 10, r = (x: number, k: number) => wertrauschen(x * 1.4 + saat * 3.1, k, 5), schnitt = (i: number) => {
    const x = (i / n - .5) * lang, a = .012 + .016 * r(x * 3, 1), c = .012 + .016 * r(x * 3, 2), v = breit / 2 - .010 * r(x, 3), h = breit / 2 - .010 * r(x, 4), u = -hoch / 2 + .008 * r(x, 5);
    const p = [[x, hoch / 2, -h], [x, u + a, -h], [x, u, -h + a], [x, u, v - c], [x, u + c, v], [x, hoch / 2, v]]; let s = 0; return p.map((q, k) => { if (k) s += Math.hypot(q[1]! - p[k - 1]![1]!, q[2]! - p[k - 1]![2]!); return [...q, s]; });
  };
  for (let i = 0; i < n; i++) { const p = schnitt(i), q = schnitt(i + 1); for (let k = 0; k < 5; k++) for (const e of [p[k]!, q[k]!, q[k + 1]!, p[k]!, q[k + 1]!, p[k + 1]!]) { pos.push(e[0]!, e[1]!, e[2]!); uv.push(e[3]!, e[0]!); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals(); return g;
}
/** Verputzte Wandfläche in der Ebene z = 0, Raum bei +z, mit Beulen der Kelle bis 9 mm nach hinten. An `offen` (x0, y0, x1, y1) fehlt sie, dort liegt sie genau in der Flucht. */
function mauerflaeche([x0, y0, x1, y1]: readonly [number, number, number, number], offen: readonly (readonly [number, number, number, number])[], raster: number, saat: number): THREE.BufferGeometry {
  const linien = (a: number, b: number, fest: number[]) => { const l = [a, ...fest, b].sort((p, q) => p - q), aus: number[] = []; for (let i = 1; i < l.length; i++) { const n = Math.max(1, Math.round((l[i]! - l[i - 1]!) / raster)); for (let k = 0; k < n; k++) aus.push(l[i - 1]! + (l[i]! - l[i - 1]!) * k / n); } return [...aus, b]; };
  const xs = linien(x0, x1, offen.flatMap(o => [o[0], o[2]])), ys = linien(y0, y1, offen.length ? [offen[0]![1], offen[0]![3]] : []), pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (const y of ys) for (const x of xs) {
    const rand = Math.min(x - x0, x1 - x, y - y0, ...offen.map(o => Math.hypot(Math.max(o[0] - x, x - o[2], 0), Math.max(o[1] - y, y - o[3], 0))));
    pos.push(x, y, -Math.min(1, rand / .15) * (.009 * wertrauschen(x * 1.9 + saat, y * 1.9, 11))); uv.push(x + saat * .37, y);
  }
  const w = xs.length;
  for (let j = 0; j + 1 < ys.length; j++) for (let i = 0; i + 1 < w; i++) { const mx = (xs[i]! + xs[i + 1]!) / 2, my = (ys[j]! + ys[j + 1]!) / 2; if (offen.some(o => mx > o[0] && mx < o[2] && my > o[1] && my < o[3])) continue; const a = j * w + i; idx.push(a, a + 1, a + w + 1, a, a + w + 1, a + w); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}

// D1849, relative lineare Stofffarben nach der Tafel der Leitung.
// Aus Ziel/Ist nach Rücknahme von ACES und Lichtwechsel, siehe saalgang.test.
// Der blaue Kanal des Türtäfers war abgeschnitten, Anhebung dort begrenzt.
export const SAALTON = {
  decke: [2.3, 2.7, 1.4], links: [3, 2.9, 3.2], rechts: [.84, 1, 1.9],
  taefer: [.63, .88, 1.8], gang: [1.6, 1.68, 1.85], tuer: [.50, .51, .47],
  tuerLinks: [.52, .55, .78], tuerRechts: [1.2, 1.10, 1.35], taeferTuer: [1.68, 2.66, 6.8],
  nuss: [.8, 1.1, 1.6],
} as const;

// Durchgehender Anstrich je Wand. An der Tür treffen die beiden Kalkfelder
// über dem Sturz aufeinander. Die örtliche x-Achse läuft im Rückblick nach rechts.
function kalkton(o: THREE.Mesh) {
  const p = o.geometry.attributes.position!, farben = new Float32Array(p.count * 3);
  const ton = new THREE.Color().fromArray(o.position.x < -X + .1 ? SAALTON.links : o.position.x > X - .1 ? SAALTON.rechts : [1, 1, 1]);
  const rechts = new THREE.Color(...SAALTON.tuerRechts);
  for (let i = 0; i < p.count; i++) {
    // Hinter Liste, Haken und Schild frischer gekalkt (örtlich −x = zum Eingang), ausgeblendet bis zum ersten Fenster. Setzung nach raum-saal-lang.
    if (o.position.x < -X + .1) ton.fromArray(SAALTON.links).multiplyScalar(1 + .28 * THREE.MathUtils.smoothstep(-p.getX(i), 2.9, 4.1));
    if (o.position.z > Z - .1) ton.fromArray(SAALTON.tuerLinks).lerp(rechts, THREE.MathUtils.smoothstep(p.getX(i), -TUER.breit / 2, TUER.breit / 2));
    ton.toArray(farben, i * 3);
  }
  o.geometry.setAttribute('kalk', new THREE.BufferAttribute(farben, 3));
}

const TON = { balken: 0x7a5638, decke: 0xc4925c, taefer: 0xdca468, leiste: 0x8a6442, dielen: 0xd49b6b, putz: 0x7c7174, putzRechts: 0x766e69, putzHinten: 0xa1968a, rahmen: 0x6a4c34 } as const;

/** Werkstoffe aus demselben Holz. Dielen: glatt gelaufen, der Schein liegt in Holzfarbe auf den Fasern wie bei geschliffenem Holz; three.js färbt einen Glanz
 * nur über `metalness` ein, darum steht dort ein Wert, obwohl es kein Metall ist (benannte Vereinfachung). Deckenbretter: sägerau, ohne Glanz. */
const DIELEN = { roughness: .48, metalness: .35 } as const, DECKENBRETT = { roughness: 1 } as const;

/** Wände stehen vor der Ebene z = 0 mit dem Raum bei +z. */
const links = (b: Stubenbau, tu: () => void) => stelle(b, [-X, 0, 0], Math.PI / 2, tu);
const rechts = (b: Stubenbau, tu: () => void) => stelle(b, [X, 0, 0], -Math.PI / 2, tu);
const hinten = (b: Stubenbau, tu: () => void) => stelle(b, [0, 0, -Z], 0, tu);

function boden(b: Stubenbau, w: () => number) {
  // Dielen quer, je Reihe ein Stoß. Darunter dunkel, damit man durch die Fugen ins Leere sieht.
  const g = lagen(w, SAAL.t, .135);
  for (let i = 1; i < g.length; i++) {
    const z = -Z + (g[i - 1]! + g[i]!) / 2, d = g[i]! - g[i - 1]! - .003 - .004 * w(), stoss = -X + SAAL.b * (.25 + .5 * w()), vorn = z > -1;
    for (const [von, bis] of [[-X, stoss - .002], [stoss + .002, X]] as const) { const kipp = (w() - .5) * .02, n = b.teil(b.holz, brett(bis - von, d, w() * 90, { teile: vorn ? 2 : 1 }), (von + bis) / 2, -.001 - Math.abs(kipp) * d / 2 - .0015 * w(), z); n.rotation.x = kipp; n.userData.ton = ton(b, TON.dielen, .55); }
  }
  b.teil(b.holz, new THREE.PlaneGeometry(SAAL.b, SAAL.t, 4, 10).rotateX(-Math.PI / 2), 0, -.018, 0).userData.ton = 0x1c1510;
}

function bretterhimmel(b: Stubenbau, w: () => number, begehbar: boolean) {
  const g = lagen(w, SAAL.b, .2);
  for (let i = 1; i < g.length; i++) {
    // Kein Brett ist zwölf Meter lang: Jedes stößt über einem Balken.
    const x = -X + (g[i - 1]! + g[i]!) / 2, d = g[i]! - g[i - 1]! - .004, stoss = BALKEN.orte[2 + Math.floor(5 * w())]!;
    for (const [von, bis] of [[-Z, stoss - .002], [stoss + .002, Z]] as const) { const n = b.teil(b.holz, brett(bis - von, d, w() * 90, { teile: Math.ceil((bis - von) / 1.4) }), x, SAAL.h + .003 + .005 * w(), (von + bis) / 2); n.rotation.set(Math.PI + (w() - .5) * .03, Math.PI / 2, 0, 'YXZ'); n.userData.ton = ton(b, TON.decke, .6); n.userData.deckenbrett = true; }
  }
  // Auch der Falz unter den 4-mm-Fugen ist unpoliert. Sonst spiegelt dort die Flamme.
  const falz = b.teil(b.holz, new THREE.PlaneGeometry(SAAL.b, SAAL.t, 4, 10).rotateX(Math.PI / 2), 0, SAAL.h + .022, 0);
  falz.userData.ton = 0x1c1510;
  if (begehbar) falz.userData.deckenbrett = true;
  for (const [i, z] of BALKEN.orte.entries()) { const n = b.teil(b.holz, balken(SAAL.b + .04, BALKEN.hoch, BALKEN.breit + .02 * w(), i + 1), 0, SAAL.h - BALKEN.hoch / 2, z); n.rotation.y = (w() - .5) * .008; n.userData.ton = ton(b, TON.balken, .5); if (i === BALKEN.orte.length - 1) n.userData.vornhell = true; n.userData.balken = true; }
}

/** Länge nach oben, Oberseite in den Raum. */
const STEHEND = new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0));
/** Täfer aus stehenden Brettern vor der Ebene z = 0, von `von` bis `bis`. Gibt die Nagelorte an der Wand zurück. */
function taefer(b: Stubenbau, w: () => number, von: number, bis: number, mitte: number) {
  const g = lagen(w, bis - von, mitte);
  for (let i = 1; i < g.length; i++) { const d = g[i]! - g[i - 1]! - .004, x = von + (g[i - 1]! + g[i]!) / 2, n = b.teil(b.holz, brett(TAEFER, d, w() * 90, { teile: 1, kante: .02 }), x, TAEFER / 2, .019 - .004 * w()); n.quaternion.setFromRotationMatrix(STEHEND); n.rotateY((w() - .5) * .004); n.userData.ton = ton(b, TON.taefer, .55); n.userData.brettmitte = x; }
  b.teil(b.holz, new THREE.PlaneGeometry(bis - von, TAEFER, Math.ceil((bis - von) / 1.4), 1), (von + bis) / 2, TAEFER / 2, .001).userData.ton = 0x1c1510;
  b.kasten(b.holz, (von + bis) / 2, TAEFER + .012, .022, bis - von, .05, .044, 0, TON.leiste);
  b.kasten(b.holz, (von + bis) / 2, .05, .026, bis - von, .1, .016, 0, 0x7d5a3a);
}

function fensterfeld(b: Stubenbau, laibung: THREE.Material, m: number) {
  const { breit: B, unten, oben, tief: T } = FENSTER, H = oben - unten, my = (oben + unten) / 2;
  // Laibung: vier Flächen in der dicken Mauer, unten das Fensterbrett.
  for (const s of [-1, 1]) b.teil(laibung, new THREE.PlaneGeometry(T, H, 2, 4), m + s * B / 2, my, -T / 2).rotation.y = -s * Math.PI / 2;
  b.teil(laibung, new THREE.PlaneGeometry(B, T, 4, 2), m, oben, -T / 2).rotation.x = Math.PI / 2;
  b.kasten(b.holz, m, unten - .012, -T / 2 + .03, B + .1, .034, T + .06, .006, 0x8d867a);
  // Rahmen, eine Sprosse hoch, zwei quer: sechs Scheiben.
  const z = -T + .035, f = TON.rahmen;
  for (const s of [-1, 1]) { b.kasten(b.holz, m + s * (B / 2 - .028), my, z, .056, H, .06, 0, f); b.kasten(b.holz, m, my + s * (H / 2 - .028), z + .001, B - .1, .056, .058, 0, f); }
  b.kasten(b.holz, m + .003, my, z, .044, H - .1, .05, 0, f).rotation.z = .006;
  for (const [y, d] of [[1 / 3, -.007], [2 / 3, .005]] as const) b.kasten(b.holz, m, unten + H * y, z, B - .1, .032, .046, 0, f).rotation.z = d;
}

function putzfeld(b: Stubenbau, feld: readonly [number, number, number, number], offen: readonly (readonly [number, number, number, number])[], raster: number, saat: number, farbe: number = TON.putz) {
  const n = b.teil(b.putz, mauerflaeche(feld, offen, raster, saat), 0, 0, 0); n.userData.ton = farbe; n.name = 'Putz';
}

/** `hoch`: Oberkante des Putzes. */
function waende(b: Stubenbau, w: () => number, laibung: THREE.Material, hoch: number) {
  const { breit: B, unten, oben } = FENSTER, putz = (...a: [Parameters<typeof putzfeld>[1], Parameters<typeof putzfeld>[2], number, number, number?]) => putzfeld(b, ...a);
  // Links läuft das örtliche x nach hinten.
  links(b, () => { putz([-Z, TAEFER, Z, hoch], FENSTER.orte.map(z => [-z - B / 2, unten, -z + B / 2, oben] as const), .2, 3); taefer(b, w, -Z, Z, .15); for (const z of FENSTER.orte) fensterfeld(b, laibung, -z); });
  rechts(b, () => { putz([-Z, TAEFER, Z, hoch], [], .45, 5, TON.putzRechts); taefer(b, w, -Z, Z, .17); });
  hinten(b, () => { putz([-X, TAEFER, X, hoch], [], .2, 7, TON.putzHinten); taefer(b, w, -X, X, .15); });
  // Genagelt ist jedes Brett, gezeichnet sind die Köpfe, die man vom Eingang aus sieht.
  const orte = (b.gruppe.userData.naegel ??= []) as [number, number, number, number, number][];
  for (const n of b.gruppe.children) { const m = n.userData.brettmitte as number | undefined; if (m === undefined) continue; const p = n.position; if (p.x < -X + .1 && p.z > -1.5) orte.push([p.x + .002, .9, p.z, Math.PI / 2, 9]); else if (p.z < -Z + .1) orte.push([p.x, .9, p.z + .002, 0, 9]); }
}

/** D1832, D1833: Die Wand im Rücken, nur wer gehen darf, sieht sie. Tür in der Mitte, Vorhang und Klinke zum Tisch hin, Besen und Eimer zum freien Bett.
 * Die Wand ist nach innen gedreht: Ihr örtliches x läuft gegen das des Raums. */
function tuerseite(b: Stubenbau, hoch: number) {
  const w = mulberry(SAAT ^ 0x7e1), ab = b.gruppe.children.length, rand = TUER.breit / 2 + TUER.zarge;
  stelle(b, [0, 0, Z], Math.PI, () => {
    putzfeld(b, [-X, TAEFER, X, hoch], [], .2, 9, TON.putzHinten);
    taefer(b, w, -X, -rand, .15); taefer(b, w, rand, X, .15);
    const anfang = b.gruppe.children.length;
    zargeMitBlatt(b, w);
    for (const o of b.gruppe.children.slice(anfang)) o.userData.tuerholz = true;
    bindevorhang(b); fussmatte(b, .36);
    // Der Besen ist das Stammstück, auf 85 % (rund 1,7 m) und mit dem Stiel an die Wand gelehnt.
    for (const [name, tu] of [['Besen', () => lehne(b, -TUERSTUECKE.besen.x, TUERSTUECKE.besen.weg, 1.7, () => {
      const von = b.gruppe.children.length; reisigbesen(b);
      for (const o of b.gruppe.children.slice(von)) { o.position.multiplyScalar(.85); o.scale.multiplyScalar(.85); }
    })], ['Eimer', () => zinkeimer(b, -TUERSTUECKE.eimer.x, TUERSTUECKE.eimer.weg)]] as const) {
      const von = b.gruppe.children.length; tu(); for (const o of b.gruppe.children.slice(von)) o.userData.steht = name;
    }
  });
  for (const o of b.gruppe.children.slice(ab)) o.userData.schale = 'wand';
}

// ---------------------------------------------------------------- Betten

/** Tuchsorten der Schläfer. Karo und Streifen brauchen je einen eigenen Werkstoff, einfarbige teilen sich einen. */
const KARO: Tuchwahl = { muster: 2, streif: 0x5a1c1a }, GLATT: Tuchwahl = {}, LEINEN: Tuchwahl = { gewebe: 'leinen' };
/** Decken von vorn nach hinten: Farbe, Karo. */
const DECKEN: Record<'links' | 'rechts', readonly (readonly [number, boolean])[]> = {
  links: [[0x6a6155, false], [0x3a2428, true], [0x4b4839, false], [0x5e5141, false], [0x37393c, false], [0x43291f, true], [0x4a4436, false], [0x33363d, false], [0x4d2c20, true], [0x57493a, false]],
  rechts: [[0, false], [0x4a3034, true], [0x5f513f, false], [0x42443a, false], [0x3f2222, true], [0x4d412f, false], [0x363433, false], [0x4c4130, false], [0x35302e, false], [0x3d3328, false]],
};
const KISSEN = [0x9b8a6e, 0x8f8068, 0x85765e, 0x94836a, 0x7d6f59];

/** Alle Betten samt Tuch. Ort im Bett: x zum Fuß, z nach vorn (links) bzw. hinten (rechts). */
function betten(begehbar: boolean): Platz[] {
  const w = mulberry(SAAT ^ 0x3c1), p: Platz[] = [];
  for (const seite of ['links', 'rechts'] as const) for (const [i, mitte] of REIHEN[seite].entries()) {
    const s = seite === 'links' ? 1 : -1, um = s > 0 ? 0 : Math.PI, frei = seite === FREI.seite && i === FREI.nummer, vorn = i < 2, mittel = i < 4;
    const bx = -s * BETT.x + (vorn ? 0 : (w() - .5) * .02), bz = mitte + (vorn ? 0 : (w() - .5) * .02), dreh = um + (vorn ? 0 : (w() - .5) * .03), hell = Math.round(200 + 55 * w());
    const lege = (name: string, x: number, y: number, z: number, d: number, farbe: number, wie: Tuchwahl): Platz => { const c = Math.cos(dreh), n = Math.sin(dreh); return [name, bx + x * c + z * n, y, bz - x * n + z * c, dreh + d, farbe, { grob: 3, ...wie }]; };
    p.push([vorn ? 'raum/pritsche' : 'raum/pritsche-fern', bx, .002, bz, dreh, hell << 16 | Math.round(hell * .95) << 8 | Math.round(hell * .9)]);
    if (frei) { p.push(lege('tuch/laken', 0, .012, 0, 0, 0xa59679, LEINEN), lege('tuch/gefaltet', .49, .490, -.02, .05, 0x5a5040, { muster: 1, streif: 0x6a201c })); continue; }
    const [farbe, karo] = DECKEN[seite][i]!, art = karo ? KARO : GLATT, kissen = KISSEN[Math.floor(w() * KISSEN.length)]!;
    if (seite === 'links' && i === 0) {
      // Graubraune Wolle, roter aufgesetzter Flicken und ausgefranster Saum aus dem Fallmodell.
      const tuchwahl: Tuchwahl = begehbar ? { grob: 2, flicken: 0x4a2622 } : { muster: 2, streif: 0x463f33, flicken: 0x561c1a };
      p.push(lege('tuch/decke-hang', 0, .032, -.004, -.012, begehbar ? 0x63503e : farbe, { mass: [1, 1, .985], ...tuchwahl }),
        lege('tuch/jacke', -.24, begehbar ? .538 : .58, .13, -.75, 0x2f2f1a, { grob: 2 }));
    }
    else p.push(lege(vorn ? 'tuch/decke-wirr' : mittel ? 'tuch/decke-mittel' : w() < .5 ? 'tuch/decke-fern' : 'tuch/decke-fern-b', 0, .03, 0, 0, farbe, { ...art }));
    if (seite === 'rechts' && i === 1) p.push(lege('tuch/jacke', .40, begehbar ? .552 : .625, .02, 1.9, 0x34351c, { grob: 2 }));
    p.push(lege(i < (s > 0 ? 3 : 2) ? 'tuch/kissen' : 'tuch/kissen-fern', -.62 + .04 * w(), .487, (w() - .5) * .08, 1.571 + (w() - .5) * .3, kissen, LEINEN));
  }
  return p;
}

// ---------------------------------------------------------------- Aufbau

/** Drei gleiche Laternen bringen dreimal dieselben Werkstoffe mit. Zusammengelegt bleiben es wenige Züge. */
function teileWerkstoffe(b: Stubenbau) {
  const gleich = new Map<string, THREE.Material>();
  for (const o of b.gruppe.children) if (o instanceof THREE.Mesh && o.material instanceof THREE.MeshBasicMaterial && !o.material.map) {
    const m = o.material, k = [m.color.getHex(), m.opacity, m.transparent, m.vertexColors, m.toneMapped, m.depthWrite].join('|'), alt = gleich.get(k);
    if (!alt) gleich.set(k, m); else if (alt !== m) { o.material = alt; m.dispose(); }
  }
}

export interface Langsaal extends Einrichtung { begehbar: boolean; karte: THREE.CanvasTexture; nacht: number; laibung: THREE.MeshStandardMaterial; /** Boden und Decke: dasselbe Holz, anderer Glanz. */ hoelzer: THREE.MeshStandardMaterial[]; ausblick: THREE.MeshBasicMaterial; male: (schrift: string) => void }

/** Vielfache des 10-cd-Brenners aus torfstadel.ts. D1849: Vorne bleibt die Summe aus Flamme und bisherigem Türanteil.
 * Hinten und in der Mitte dasselbe Direktlicht auf dem Boden, vorne mehr (Türwand).
 * 11 cd hinten als Setzung nahe dem 10-cd-Brenner. Mit f(d) = h³/(h²+d²)^(3/2), h = 2,272 m,
 * d = 3,99 m ist die mittlere Stärke 11 − 13,24 × (f(d) − f(2d))/(1 − f(d)) ≈ 9,5 cd. */
export const LICHT = {
  bild: { laternen: [.96, .45, 2.45], tuer: 3.64, fenster: 1, streu: 1.3 },
  gang: { laternen: [1.324, .95, 1.1], fenster: 1 },
};

/** Baut den Raum in kurzen Schritten. Jeder Schritt gibt den Bau heraus, damit ein Abbruch ihn freigeben kann. */
export function* bauschritte(zeit: number, tag: number, geheilt: boolean, begehbar = false): Generator<Stubenbau, Langsaal> {
  // Wer geht, sieht die Fuge zwischen Wand und Decke: Dann reicht der Putz 3 cm hinein.
  const putzhoch = SAAL.h + (begehbar ? .03 : 0);
  const b = new Stubenbau(SAAT), w = mulberry(SAAT ^ 0x2f), licht = stubenlicht(zeit, tag, geheilt);
  b.holz.color.set(0xf2dcc0); b.putz.color.set(0xe9e2d4); b.putz.userData.glatt = b.putz.userData.dunkelgrund = true;
  // Das Himmelslicht in der Laibung: Dort trifft es die Mauer fast streifend, als eigenes Licht wäre es teurer als alles andere im Raum.
  const helligkeit = 4.5 * licht.licht * (1 - .7 * licht.nacht), himmel = licht.farbe.clone().lerp(new THREE.Color(0xa9bce8), .5), daemmer = blaueStunde(licht.nacht);
  const laibung = new THREE.MeshStandardMaterial({ color: 0xcfc6b6, roughness: 1, emissive: himmel, emissiveIntensity: 0.0182 * helligkeit + 0.0208 * daemmer }); laibung.userData.art = 'putz' satisfies Alterart; laibung.userData.glatt = laibung.userData.dunkelgrund = true;
  if (begehbar) {
    // Die 16 cm tiefe Laibung trägt denselben Kalk wie die Wand.
    laibung.color.set(0x9caabd);
    laibung.emissiveIntensity = 0;
  }
  boden(b, w); yield b;
  bretterhimmel(b, w, begehbar); yield b;
  waende(b, w, laibung, putzhoch); yield b;
  for (const o of b.gruppe.children) o.userData.schale = o.position.y < .02 ? 'boden' : 'wand';

  // --- Linke Wand vorn: Liste, Mäntel, Schild. Örtliches x ist −z.
  let male: (schrift: string) => void = () => {};
  links(b, () => {
    aushang(b, -4.83, 1.53, .2, .4, begehbar ? 'liste' : 'zettel', 44, .025, false, 0, { bild: begehbar ? 448 : undefined }); nagel(b, -4.83, 1.735, .02); bleistift(b, -4.725, 1.71, .19);
    haken(b, -4.62, -3.92, 1.93, 4, { gross: true, farbe: 0x6a4a2e });
    male = blechschild(b, -4.2, 2.29, .66, .38, -.03, begehbar ? 0xd6e4f2 : 0x8c9ca6, begehbar);
    b.grob = true; for (const [i, z] of FENSTER.orte.entries()) gardinenstange(b, -z - (i ? .62 : .88), -z + (i ? .62 : .60), 2.33, .1); b.grob = false;
  });
  yield b;
  // --- Rückwand: Bergkarte und zwei gerahmte Bilder.
  b.grob = true; hinten(b, () => aushang(b, -.86, 1.72, 1.16, .78, 'gelaende', 7, 0, true, 0, { raster: [14, 10], bild: 300, hell: 1.45 })); yield b;
  hinten(b, () => { lichtbild(b, .13, 1.88, .38, .24, [.05, .1, .6], .012); lichtbild(b, .10, 1.60, .25, .17, [.4, .12, .5], -.015); }); b.grob = false;
  yield b;

  // --- Vorn links Tisch und Bank, davor alles vom letzten Essen.
  const tx = TISCH.x, tz = TISCH.z, H = TISCH.hoch, tisch = b.gruppe.children.length;
  stelle(b, [tx, 0, tz], Math.PI / 2, () => brettertisch(b, TISCH.lang, TISCH.breit, H, begehbar ? 0xb48457 : 0xc79a68)); stelle(b, [BANK.x, 0, BANK.z], Math.PI / 2, () => holzbank(b, BANK.lang, begehbar ? 0xa9774c : 0xc0925f));
  for (const o of b.gruppe.children.slice(tisch)) o.userData.vorn = true;
  topf(b, -2.29, H, 4.94, 0x6a5e52, { mass: [1.32, 1.45], dreh: 1.9, spiegel: raumspiegel(.12 * helligkeit) });
  emailschale(b, begehbar ? -1.885 : -1.91, H, begehbar ? 5.025 : 5, -.7, 1.08, begehbar);
  emailschale(b, -1.97, H, 4.81, -.5, 1.02, begehbar);
  brotlaib(b, -2.1, H, 5.26, -.35, true, begehbar);
  stelle(b, [tx + .4, 0, 5.54], Math.PI / 2, () => geschirrtuch(b, 0, H, .34, .2, .25));
  yield b;

  const satz = begehbar ? LICHT.gang : LICHT.bild;
  for (const [i, [x, z]] of (begehbar ? GANGLATERNEN : LATERNEN).entries()) {
    const fuss = begehbar ? LATERNE.unten : [1.79, 1.86, 1.97][i]!;
    haengelaterne(b, x, fuss, z, SAAL.h - BALKEN.hoch, satz.laternen[i]!, {
      farbe: begehbar ? 0xffb875 : 0xffc48c, mass: 1.2, glut: .5, klar: true,
      schatten: i === 0, zusatz: false, seg: i ? 12 : 24, rundum: begehbar,
    });
  }
  teileWerkstoffe(b);
  for (const o of b.gruppe.children) if (o instanceof THREE.PointLight && o.castShadow) { o.shadow.camera.far = 9; o.shadow.mapSize.set(1024, 1024); o.shadow.camera.near = .32; o.shadow.autoUpdate = false; } // Der Tank läge sonst als harter Ring auf dem Boden.

  // --- Auf den vorderen Betten: Buch und Holzpferd. Höhen von der Oberfläche der gefallenen Decken.
  const ablageort = (n: number, x: number, z: number) => [-BETT.x + x, REIHEN.links[n]! + z] as const;
  { const [x, z] = ablageort(0, ...ABLAGE.buch.ort); buecher(b, x, begehbar ? .529 : ABLAGE.buch.y, z, [begehbar ? 0x49352c : 0x5a3020], 1.15, begehbar); }
  { const [x, z] = ablageort(1, ...ABLAGE.pferd.ort); holzpferd(b, x, begehbar ? .535 : ABLAGE.pferd.y, z, Math.PI + .25); }

  const mantelfarben = begehbar
    ? [[0x4b4633, 0x46464a], [0x464342, 0x4a3828], [0x624a35, 0x3d2c24], [0x58432f, 0x3d2e22]] as const
    : [[0x36342a, 0x3e4046], [0x24262e, 0x302f30], [0x3e3022, 0x3e3022], [0x423022, 0x423022]] as const;
  const vorhang: Tuchwahl = { gewebe: 'leinen', grob: 1.4, flicken: begehbar ? 0x4e2420 : 0x5e2420 };
  const plaetze: Platz[] = [
    ...betten(begehbar),
    ...mantelfarben.map(([farbe, flicken], i): Platz => {
      // Vier Haken, 17,5 cm auseinander. Die Mäntel sind so breit gebaut, wie sie hängen (rund 36 cm), und überdecken sich am Rand.
      const z = 4.62 - (i + .5) * .175, hoehe = begehbar ? 1.92 : [1.965, 1.96, 1.95, 1.955][i]!;
      const breite = [1, .94, 1, .96][i]!;
      return [i ? 'tuch/mantel-leicht' : 'tuch/mantel', -X + (begehbar ? .07 : .135), hoehe, z, Math.PI / 2, farbe,
        { grob: begehbar ? 1.7 : 2.4, flicken, mass: [breite, [1.0, .98, .95, .97][i]!, begehbar ? .95 : .8] }];
    }),
    ['tuch/vorhang', -X + .1, begehbar ? 2.33 : 2.325, 3.6, Math.PI / 2, begehbar ? 0x806f59 : 0x665b47, { ...vorhang, mass: [begehbar ? .94 : .72, .93, 1] }],
    // Hinten je Fenster zwei schmale Bahnen, zur Seite geschoben.
    ...FENSTER.orte.slice(1).flatMap((z, i): Platz[] => (i < 2 ? [-1, 1] : [1]).map((s): Platz => ['tuch/vorhang-leicht', -X + .1, begehbar ? 2.33 : 2.325, z + s * (begehbar ? .44 : .53), Math.PI / 2, begehbar ? 0x726351 : [0x5a503f, 0x544a3a, 0x4e4537][i]!, { ...vorhang, mass: [(begehbar ? .65 : .36) + .04 * (i % 2), .9, begehbar ? 1 : .7] }])),
    ['raum/schnuerschuhe', -.93, .002, 4.24, -.72, undefined, { mass: [.92, .92, .92] }],
    ['raum/stuhl-fern', .42, 0, -5.58, -.22], ['raum/hocker-fern', -.10, .003, -5.63, .1], ['raum/leiterstuhl-fern', -.09, .498, -5.61, .12],
  ];
  kehricht(b, SAAL.b, SAAL.t, 60, [0x6b5a42, 0x8a744e, 0x4f4030, 0x9a8a68]);
  yield b;
  if (begehbar) { tuerseite(b, putzhoch); yield b; }

  for (const o of b.gruppe.children) if (o instanceof THREE.Mesh && (o.material === b.stoff || o.material.userData.gewebe)) fadenlauf(o.geometry);
  naegel(b, b.gruppe.userData.naegel ?? [], SAAT);
  verlegeBretter(b, SAAT, [2, 2, 2]);
  if (begehbar) {
    // Das Täfer bleibt geschützt, Tisch und Bank werden gewischt. Wie an der Türwand
    // dunklere stehende Bretter, heller abgeriebene waagrechte Flächen.
    b.holz.defines = { ...b.holz.defines, GEPFLEGT: 1 };
    for (const o of b.gruppe.children) if (o instanceof THREE.Mesh) {
      if (o.material === laibung) o.userData.ton = 0x65738a;
      if (o.material === b.putz) kalkton(o);
      if (o.material !== b.holz) continue;
      const ton = o.userData.ton as THREE.Color;
      if (o.userData.brettmitte !== undefined) ton.multiplyScalar(.52).multiply(new THREE.Color().fromArray(o.position.z > Z - .1 ? SAALTON.taeferTuer : SAALTON.taefer));
      else if (o.userData.tuerholz) ton.multiply(new THREE.Color(...SAALTON.tuer));
      else if (o.userData.balken) ton.multiply(new THREE.Color(...SAALTON.nuss));
    }
    b.putz.onBeforeCompile = s => {
      s.vertexShader = 'attribute vec3 kalk; varying vec3 vKalk;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vKalk = kalk;');
      s.fragmentShader = 'varying vec3 vKalk;\n' + s.fragmentShader.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n diffuseColor.rgb = min(vec3(1.), diffuseColor.rgb * vKalk);');
    };
    b.putz.customProgramCacheKey = () => 'saalkalk';
  }
  // Nur im festen Blick D1801 bleibt die zur Tür zeigende Balkenstirn heller getönt.
  for (const o of b.gruppe.children) if (!begehbar && o instanceof THREE.Mesh && o.userData.vornhell) {
    const p = o.geometry.attributes.position!, n = o.geometry.attributes.normal!, t = o.userData.ton as THREE.Color, f = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) { const hell = n.getZ(i) > .5 ? [5.2, 5.8, 6.8] : [1, 1, 1]; f.set([t.r * hell[0]!, t.g * hell[1]!, t.b * hell[2]!], i * 3); }
    o.geometry.setAttribute('color', new THREE.BufferAttribute(f, 3));
  }
  yield b;
  // Halb so welliger Boden wie in den kleinen Stuben: Zwanzig starre Betten müssen auf allen vier Pfosten stehen.
  const roh = verzugsfeld(SAAT, [SAAL.b, SAAL.t, SAAL.h]), feld: Feld = (x, y, z) => { const [a, c, d] = roh(x, y, z); return [a, c - .5 * roh(x, 0, z)[1] * Math.max(0, 1 - y / SAAL.h), d]; };
  for (const arbeit of [verzugsschritte(b, feld, SAAT), nagelschritte(b)]) for (const _ of arbeit) yield b;
  // Nagelköpfe sind durchsichtige Scheiben mit zwei Seiten, three.js zeichnete sie zweimal: erst die Seite zur Wand, die niemand sieht.
  for (const o of b.gruppe.children) if (o instanceof THREE.Mesh && o.name === 'Naegel') o.material.forceSinglePass = true;
  // Zwanzig Schläfer laufen den Gang glatt und wachsen ihn mit ihren Sohlen: Der Schein der Laternen liegt im Gang und nicht an der Decke.
  const [dielen, deckenbrett] = ([['Dielen', DIELEN], ['Deckenbretter', DECKENBRETT]] as const).map(([name, wie]) => { const m = new THREE.MeshStandardMaterial({ color: b.holz.color, ...wie }); m.name = name; m.userData.art = 'holz' satisfies Alterart; return m; }) as [THREE.MeshStandardMaterial, THREE.MeshStandardMaterial];
  if (begehbar) {
    // Die Dielen bleiben die gleichen 13,5-cm-Bretter. Der Glanz kommt vom glatt gelaufenen Holz, ein Fünftel davon in Holzfarbe (siehe DIELEN).
    dielen.roughness = .39; dielen.metalness = .2;
    // Wie in hausrat.weich streuen Glas und Haube nach oben. Keine zweite Abschwächung.
    deckenbrett.color.multiply(new THREE.Color(0xad856d));
    for (const [m, f] of [[deckenbrett, SAALTON.decke], [dielen, SAALTON.gang]] as const) {
      m.onBeforeCompile = s => {
        s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
          diffuseColor.rgb = min(vec3(1.), diffuseColor.rgb * vec3(${f.join(',')}));`);
      };
      m.customProgramCacheKey = () => 'saal-' + m.name;
    }
  }
  for (const o of b.gruppe.children) if (o instanceof THREE.Mesh && o.material === b.holz) { if (o.userData.schale === 'boden') o.material = dielen; else if (o.userData.deckenbrett) o.material = deckenbrett; }

  // --- Draußen: dieselbe Talaufnahme wie überall. Eine Tafel für alle vier Fenster, quer zum schrägen Blick aus der Tür.
  const karte = talbild(licht, false, undefined, true), ausblick = new THREE.MeshBasicMaterial({ map: karte, color: new THREE.Color(1 + .9 * daemmer, 1 + .9 * daemmer, 1 + 1.1 * daemmer), toneMapped: false, fog: false });
  let tafel: THREE.Mesh;
  if (begehbar) tafel = talwand(karte, ausblick);
  else {
    tafel = new THREE.Mesh(new THREE.PlaneGeometry(18, 9), ausblick); const a = .33, q = -5.6; tafel.position.set(SAALBLICK.ort[0] - 20 * Math.sin(a) + q * Math.cos(a), 1.7, SAALBLICK.ort[2] - 20 * Math.cos(a) - q * Math.sin(a)); // Seitlich so, dass im vorderen Fenster die Berge stehen; die Bildwaage liegt auf Augenhöhe.
    tafel.rotation.y = a;
  }
  tafel.name = 'Ausblick'; b.gruppe.add(tafel);

  // --- Licht: Am Tag kommt es durch die Fenster, in der Dämmerung bleibt davon ein kühler Rest.
  // D1849: Die Punktquellen bleiben im Glas, einschließlich des Raumverzugs. Die Fensterreihe wird
  // wie bisher durch eine Quelle angenähert, jetzt außerhalb, hinter dem mittleren Fenster.
  const fenster = new THREE.PointLight(himmel, 1.6 * helligkeit * satz.fenster, 9, 2);
  if (begehbar) fenster.position.set(-X - FENSTER.tief - FENSTER.breit / 2, 1.7, FENSTER.orte[1]);
  else fenster.position.set(-X + 1.3, 1.7, -.9);
  fenster.name = 'Fensterlicht'; b.gruppe.add(fenster);
  if (begehbar) {
    // Mittlerer Lichtstrom je m² Innenfläche. Diffuse Rückstrahlgrade als
    // Setzungen nach den Stoffen der Raumakte, Öffnungen absorbieren. Die
    // Folge der weiteren Reflexionen summiert sich zu 1/(1-rho).
    const grund = SAAL.b * SAAL.t, umfang = 2 * (SAAL.b + SAAL.t), flaeche = 2 * grund + umfang * SAAL.h;
    const taefer = umfang * TAEFER, putz = umfang * (SAAL.h - TAEFER) - FENSTER.orte.length * FENSTER.breit * (FENSTER.oben - FENSTER.unten);
    const wand = .18 * taefer + .48 * putz, rho = (wand + grund * (.24 + .16)) / flaeche;
    const rueckwurf = new THREE.Color(0);
    for (const o of b.gruppe.children) if (o instanceof THREE.PointLight && o !== fenster)
      rueckwurf.add(o.color.clone().multiplyScalar(o.power / flaeche / (1 - rho)));
    // Vier gleich große Fenster, ein gemeinsamer diffuser Anteil. Je Halbraum
    // je die halbe Wand und entweder die Decke oder die Dielen.
    const blau = himmel.clone().multiplyScalar(fenster.power * FENSTER.orte.length / flaeche);
    const anteil = (grad: number) => rueckwurf.clone().multiplyScalar((2 * grund * grad + wand) / flaeche).add(blau);
    const streu = new THREE.HemisphereLight(anteil(.16), anteil(.24), 1); streu.name = 'Rückwurf'; b.gruppe.add(streu);
  } else {
    const l = new THREE.PointLight(0xffcf9e, LICHT.bild.tuer, 7, 2); l.position.set(-1.3, 1.45, 5.7); l.name = 'Türlicht'; b.gruppe.add(l);
    const streu = new THREE.HemisphereLight(himmel.clone().lerp(new THREE.Color(0xffe0c0), .2), 0x6a6478, (0.273 + 0.227 * helligkeit) * LICHT.bild.streu); streu.name = 'Streulicht'; b.gruppe.add(streu);
  }

  const lage: Raumlage = { mass: [SAAL.b + .12, SAAL.t + .12, SAAL.h], fenster: [99, 0, .1, .1], russ: b.gruppe.userData.russ ?? [], stark: .9, tuer: 0 };
  return { begehbar, bau: b, plaetze, stand: plaetze.map(([, x, y, z]) => neigung(feld, x, y, z)), fensterstand: new THREE.Matrix4(), lage, karte, nacht: licht.nacht, laibung, hoelzer: [dielen, deckenbrett], ausblick, male };
}
/** Wer geht, sieht aus jedem Winkel durch die Fenster: Die Tafel steht gleichlaufend 4 m hinter der Fensterwand und ist so groß, dass kein Blick
 * durch eine Laibung an ihr vorbeigeht. Das Bild liegt in seinem Seitenverhältnis 9 × 4,5 m darauf, den Horizont auf Augenhöhe, längs der Wand
 * gespiegelt wiederholt; darüber und darunter laufen seine Randzeilen weiter (benannte Vereinfachung). */
function talwand(karte: THREE.Texture, stoff: THREE.Material): THREE.Mesh {
  const ABSTAND = 4, BILD = [9, 4.5] as const, AUGE = 1.5, BREIT = 66, HOCH = 60, MITTE_Z = -1;
  const g = new THREE.PlaneGeometry(BREIT, HOCH), p = g.attributes.position!, uv = g.attributes.uv!;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / BILD[0] + .5, p.getY(i) / BILD[1] + .5);
  karte.wrapS = THREE.MirroredRepeatWrapping;
  const m = new THREE.Mesh(g, stoff); m.position.set(-X - ABSTAND, AUGE, MITTE_Z); m.rotation.y = Math.PI / 2; return m;
}

/** In einem Zug, für Tests und Rechenproben. */
export function baueLangenSaal(zeit = .8, tag = 0, geheilt = false, begehbar = false): Langsaal { const s = bauschritte(zeit, tag, geheilt, begehbar); let r = s.next(); while (!r.done) r = s.next(); return r.value; }

/** Ablage auf den Betten: Ort im Bett (x zum Fuß, z nach vorn) und Höhe, nachgemessen mit `tests/saal.test.ts`. */
export const ABLAGE = { buch: { ort: [.42, .1] as const, y: .553 }, pferd: { ort: [.64, 0] as const, y: .567 } };

// ---------------------------------------------------------------- Laden

export const SAALDATEIEN: readonly string[] = ['/material/dorf-menueausblick.webp', '/material/haus6/holz-farbe.webp', '/material/haus6/holz-relief.webp', '/stuben/putz.webp', '/stuben/putz-normal.webp', '/figuren/held/schneider/leinen.webp', '/figuren/held/schneider/loden.webp',
  ...['raum/pritsche', 'raum/pritsche-fern', 'raum/schnuerschuhe', 'raum/stuhl-fern', 'raum/hocker-fern', 'raum/leiterstuhl-fern', ...['decke-hang', 'decke-wirr', 'decke-mittel', 'decke-fern', 'decke-fern-b', 'gefaltet', 'laken', 'jacke', 'kissen', 'kissen-fern', 'mantel', 'mantel-leicht', 'vorhang', 'vorhang-leicht'].map(n => 'tuch/' + n)].map(n => `/stuben/${n}.glb`)];

/** Gleiches Modell in gleichem Stoff ist ein Zug. Farbe steht je Instanz. */
export const zuege = (plaetze: readonly Platz[]): Map<string, number[]> => {
  const m = new Map<string, number[]>();
  for (const [i, [name, , , , , , wie = {}]] of plaetze.entries()) { const k = name.startsWith('tuch/') ? [name, wie.gewebe ?? 'loden', wie.grob ?? 1.8, wie.muster ?? 0, wie.streif ?? '', wie.flicken ?? '', wie.tief ?? 1].join('|') : name; m.set(k, [...m.get(k) ?? [], i]); }
  return m;
};

/** D1849. Die Stoffsimulation hatte zum Zerwühlen einen 13 cm hohen Klotz unter der Decke
 * (tools/stubenstoffe.py, decke_wirr: knie). Im langen Saal liegen die Decken flach auf dem Sack.
 * Drei lange, leicht schräge Falten über die Bettbreite wie auf raum-saal-lang links vom Gang.
 * Maßübertragung auf 69 cm Sackbreite, 2 cm Faltenhöhe gesetzt. Nur einmal vor dem Instanzieren. */
export function streicheGlatt(modell: THREE.Object3D) {
  modell.updateMatrixWorld(true);
  modell.traverse(o => {
    if (!(o instanceof THREE.Mesh)) return;
    const g = o.geometry as THREE.BufferGeometry, p = g.attributes.position!, ort = new THREE.Vector3(), zurueck = o.matrixWorld.clone().invert();
    for (let i = 0; i < p.count; i++) {
      ort.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld);
      const { x, y, z } = ort, sack = .47;
      // Fransen, Saum und Flicken gemeinsam über der Diele halten. Auf dem Kissen die Auflage des Fallmodells erhalten.
      if (y < sack) ort.y = sack - .72 * (sack - y);
      else {
        const falte = .02 * (.5 + .5 * Math.cos(2 * Math.PI * (z + .12 * x) / .23)) ** 2;
        const flach = sack + .25 * (y - sack) + falte * THREE.MathUtils.smoothstep(y, sack, sack + .02);
        ort.y = THREE.MathUtils.lerp(y, flach, THREE.MathUtils.smoothstep(x, -.48, -.32));
      }
      ort.applyMatrix4(zurueck);
      p.setXYZ(i, ort.x, ort.y, ort.z);
    }
    g.computeVertexNormals(); g.computeBoundingSphere(); g.computeBoundingBox();
  });
}

// tools/stubenstoffe.py, vorhang: 46 cm an der Stange, Faltentiefe
// 24 bis 46 mm. Oben an der Stange fassen, unten die vorhandenen Falten
// um ein Drittel öffnen. Flicken und Fransen folgen im selben Bezugssystem.
function raffung(modell: THREE.Object3D) {
  modell.updateMatrixWorld(true);
  modell.traverse(o => {
    if (!(o instanceof THREE.Mesh)) return;
    const g = o.geometry as THREE.BufferGeometry, p = g.attributes.position!, ort = new THREE.Vector3(), zurueck = o.matrixWorld.clone().invert();
    for (let i = 0; i < p.count; i++) {
      ort.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld);
      const fall = THREE.MathUtils.smoothstep(-ort.y, .012, .16);
      ort.z = THREE.MathUtils.lerp(0, .035 + (ort.z - .035) * 4 / 3, fall);
      ort.applyMatrix4(zurueck);
      p.setXYZ(i, ort.x, ort.y, ort.z);
    }
    g.computeVertexNormals(); g.computeBoundingSphere(); g.computeBoundingBox();
  });
}

async function stelleModelle({ bau, plaetze, stand, lage, begehbar }: Langsaal, signal: AbortSignal): Promise<void> {
  const rausch = (bau.holz as unknown as { rauschkachel: THREE.Texture }).rauschkachel, karten = new Map<Gewebe, Promise<THREE.Texture>>();
  const weben = async (m: THREE.MeshStandardMaterial, g: Gewebe, grob: number, muster: number, streif?: number) => {
    if (!karten.has(g)) karten.set(g, ladeKarte(`/figuren/held/schneider/${g}.webp`, false, signal));
    m.map = null; m.roughness = .96; m.userData.instanz = true; const karte = await karten.get(g)!; Object.assign(m, { gewebekarte: karte }); altere(m, 'stoff', lage, rausch, { karte: { value: karte }, jeMeter: 1 / (.27 * grob), muster, streif });
  };
  // Je Datei ein Netz im Speicher, auch wenn verschiedene Stoffe darauf liegen.
  const vorrat = new Map<string, Promise<THREE.Object3D | null>>();
  const hole = ([name]: Platz) => {
    const vorhanden = vorrat.get(name);
    if (vorhanden) return vorhanden;
    const modell = ladeModell(bau, [name, 0, 0, 0] as Stellplatz, signal, true).then(m => {
      m?.removeFromParent();
      if (m && begehbar && name.startsWith('tuch/vorhang')) raffung(m);
      if (m && begehbar && name.startsWith('tuch/decke-')) streicheGlatt(m);
      return m;
    });
    vorrat.set(name, modell);
    return modell;
  };
  const ergebnis = await Promise.allSettled([...zuege(plaetze).values()].map(async nummern => {
    const p = plaetze[nummern[0]!]!, [name, , , , , , wie = {}] = p, vorbild = await hole(p); if (!vorbild || signal.aborted) return;
    vorbild.updateMatrixWorld(true); const netze: THREE.Mesh[] = []; vorbild.traverse(o => { if (o instanceof THREE.Mesh) netze.push(o); });
    for (const q of netze) {
      const alt = q.material as THREE.MeshStandardMaterial, faden = alt.name === 'Naht', geflickt = faden || alt.name === 'Flicken'; let m = alt;
      if (name.startsWith('tuch/')) {
        m = tuch(bau, faden ? 0xb8a078 : geflickt ? wie.flicken ?? 0x5e2c22 : 0xffffff, geflickt ? 'leinen' : wie.gewebe ?? 'loden', geflickt ? 1.4 : wie.grob ?? 1.8, wie.muster);
        await weben(m, geflickt ? 'leinen' : wie.gewebe ?? 'loden', geflickt ? 1.4 : wie.grob ?? 1.8, geflickt ? 0 : wie.muster ?? 0, geflickt ? undefined : wie.streif); if (signal.aborted) { m.dispose(); return; }
      } else { m.userData.instanz = true; altere(m, 'matt', lage, rausch); }
      const n = new THREE.InstancedMesh(q.geometry, m, nummern.length), f = new THREE.Color();
      for (const [k, i] of nummern.entries()) {
        n.setMatrixAt(k, platzlage(plaetze[i]!).premultiply(stand[i]!).multiply(q.matrixWorld));
        f.set(geflickt ? 0xffffff : plaetze[i]![5] ?? 0xffffff);
        if (begehbar && name.startsWith('raum/pritsche')) f.multiply(new THREE.Color(...SAALTON.nuss));
        n.setColorAt(k, f);
      }
      // Was hinten steht, liegt im eigenen Halbdunkel; dort sähe man seinen Schatten nicht.
      n.castShadow = !name.includes('fern') && !name.includes('vorhang-leicht'); n.receiveShadow = true; n.name = name; n.computeBoundingSphere(); n.visible = !bau.gruppe.userData.verborgen; bau.gruppe.add(n);
    }
  }));
  if (!signal.aborted) for (const e of ergebnis) if (e.status === 'rejected') console.warn('Saal ohne Ausstattungsdetail', e.reason);
}

const SCHRIFT = '"Brach Jost", "Futura", "Century Gothic", sans-serif';
export async function richteSaalEin(e: Langsaal, signal: AbortSignal, zeichne: () => void, gebaut?: () => void): Promise<void> {
  const schrift = document.fonts?.load(`600 40px "Brach Jost"`, 'VERIDIA').catch(() => []) ?? Promise.resolve([]);
  await Promise.all([
    ladeTalaufnahme(e.karte, e.nacht, signal).then(() => { if (!signal.aborted) daemmere(e.karte, e.nacht); }),
    ladeEinrichtung({ ...e, plaetze: [], stand: [] }, signal, gebaut).then(() => signal.aborted ? undefined : stelleModelle(e, signal)),
    Promise.race([schrift, new Promise(ok => setTimeout(ok, 1500))]).then(() => { if (!signal.aborted) e.male(SCHRIFT); }),
  ]);
  if (signal.aborted) return;
  fotos.get(e.bau)?.color.setScalar(1.9); // Die Bilder hängen in zehn Metern Entfernung, sonst bleiben sie schwarze Rechtecke.
  const p = e.bau.putz; e.laibung.map = p.map; e.laibung.normalMap = p.normalMap; e.laibung.normalScale.copy(p.normalScale); e.laibung.needsUpdate = true;
  const h = e.bau.holz;
  for (const m of e.hoelzer) {
    m.map = h.map; m.normalMap = h.normalMap; m.normalScale.copy(h.normalScale);
    if (e.begehbar && m.name === 'Dielen') m.normalScale.multiplyScalar(.5);
    m.needsUpdate = true;
  }
  zeichne();
}
