/**
 * BRACHLAND: Die Wirtsstube nach `docs/bilder/zielbild/raum-dorf-wirt.jpg` (D1782), nur mit `?wirtsstube=1`.
 *
 * Maße aus der Raumakte `tools/raum/dorf-wirt.json`, x nach rechts, z zum Betrachter, Ursprung unter den Füßen des Wirts. Tresen und Standort
 * bleiben, wo Griff und Aufnahmen sie brauchen (`TRESEN`). Das Bild zeigt hinter dem Tresen nur 40 cm Platz; hier sind es 1,2 m, damit dort
 * jemand stehen kann. Dafür steht die Kamera weiter weg, alles sitzt im Bild an seiner Stelle.
 *
 * Bewusst anders als das Bild (abgestimmt, D1783): kein Schnee, keine Blumen, Schachboden matt und auf dem Laufweg schmutzig, Tresenkante speckig,
 * Front unten zerschrammt und ein Feld geflickt, Farbschäden gehäuft statt verteilt. Das untere Bord bleibt für den Gegenstand des Wirts frei.
 */
import * as THREE from 'three';
import { LEBENDIG_AN } from '../bewohner/lebendig.js';
import PLAN from '../../content/lebendig.json';
import {
  bahn, becher, blechkanne, brettertisch, dielen, flicken, glasflasche, haengelaterne, haken, kreidetafel, lampenschirm, nagel, raumspiegel, schnur, stelle, stellschritte, theke, ton, topf, tuch, zapfsaeule,
} from './hausrat.js';
import { brettlage, legeNaegel, neigung, verlegeBretter, verzugsschritte, type Alterart, type Raumlage } from './gebrauch.js';
import { SCHNEIDER_AN } from '../spieler/schneiderstoff.js';
import { TRESEN, tresenhoehe } from './stube.js';
import { ladeEinrichtung, type Einrichtung, type Platz } from './stubeneinrichtung.js';
import { WIRTSBLICK } from './stubenbild.js';
import { stoff, Stubenbau } from './stubenbau.js';
import { ladeTalaufnahme, stubenlicht, talbild } from './stubental.js';
import { ANSTRICH, belag, beide, fliesenschritte, kachelschritte, oeffnung, plattenkoerper, PUTZDICKE, putzschritte, sockelschritte, umrisse, type Fehlt, type Loch } from './wandbelag.js';
import { mulberry, wertrauschen } from './wandschaden.js';

/** Raumhülle: linke und rechte Wand, Rückwand, Decke, Oberkante des Ölsockels, Beginn der Dielen. */
export const WIRTSRAUM = { links: -1.7, rechts: 4.75, hinten: -.95, vorn: 5.62, hoch: 2.81, sockel: 1.13, schwelle: .7, kueche: -4.34 } as const;
const R = WIRTSRAUM, MITTE: [number, number] = [(R.links + R.rechts) / 2, (R.hinten + R.vorn) / 2];
/** Tür zur Küche in der Rückwand, Fenster in der linken Wand (dort läuft x der Wand nach hinten, also gegen z). */
const TUER = [1.76, -.1, 2.86, 2.25] as const, FENSTER = [-1.14, 1.22, .56, 2.41] as const, STICH = .13;
const SAAT = 1782;
/** Anstrich, gegen die Farbfelder des Zielbilds gemessen: nachgedunkeltes Ocker, darunter grüner Ölsockel. */
const WAND = { ton: 0x856c4d, kante: 0xa08f6e, grund: 0x74736e, roh: 0x7e7363, ab: 1.1 }, OEL = { ton: 0x484d3e, kante: 0x7d7460 };

export interface Wirtsstube extends Einrichtung { karte: THREE.CanvasTexture; nacht: number; /** Putze, die sich die Karten der Wand leihen. */ putze: THREE.MeshStandardMaterial[] }

const werkstoff = (art: Alterart, rau: number, metall = 0) => { const m = stoff(0xffffff, rau, metall); m.userData.art = art; return m; };

/** Wasserfleck an der Decke: heller Hof, brauner Rand, wie er beim Trocknen in Ringen stehen bleibt. */
function* wasserfleck(): Generator<void, THREE.DataTexture> {
  const n = 256, d = new Uint8Array(n * n * 4);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    if (!i) yield;
    const x = i / n * 2 - 1, y = j / n * 2 - 1, r = Math.hypot(x, y) + .5 * (wertrauschen(x * 2.2 + 9, y * 2.2, 3) - .5) + .24 * (wertrauschen(x * 6, y * 6 + 4, 4) - .5) + .07 * (wertrauschen(x * 19, y * 19, 6) - .5);
    const ring = Math.exp(-(((r - .74) / .022) ** 2)) + .4 * Math.exp(-(((r - .52) / .05) ** 2)), hof = r < .74 ? .42 + .25 * r : 0;
    d.set([112, 92, 60, 255 * Math.min(.9, .5 * ring + hof)], (j * n + i) * 4);
  }
  const t = new THREE.DataTexture(d, n, n); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}

/** Fenster mit tiefer, geputzter Laibung in der linken Wand; eine Scheibe ist durch Blech ersetzt. Bauebene ist die Wand (z = 0, Raum bei +z). */
function bogenfenster(b: Stubenbau, putz: THREE.Material, stein: THREE.Material) {
  const [l, u, r, o] = FENSTER, tief = .19, m = (l + r) / 2, breit = r - l, n = 18;
  // Laibung samt Bogen, nach außen etwas enger.
  const rand = (t: number): [number, number] => { const h = o - u, weg = t * (2 * h + breit); return weg < h ? [l, u + weg] : weg > h + breit ? [r, o - (weg - h - breit)] : [l + weg - h, o + STICH * (1 - ((l + weg - h - m) / (breit / 2)) ** 2)]; };
  const g = bahn(n * 3, 2, (s, v) => { const [x, y] = rand(s), eng = 1 - .05 * v; return [m + (x - m) * eng, y - .035 * v * Math.max(0, (y - u) / (o - u)), PUTZDICKE * .7 - (tief + PUTZDICKE) * v + .006 * Math.sin(x * 9 + y * 7) * v]; }).toNonIndexed(), p = g.attributes.position!, uv = g.attributes.uv!;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) + p.getZ(i), p.getY(i) + p.getZ(i)); g.computeVertexNormals();
  const laibung = b.teil(putz, g, 0, 0, 0); laibung.userData.ton = 0xcbc6bc; laibung.name = 'Laibung'; (putz as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
  // Steinbank, vorn ausgebrochen.
  const bank = plattenkoerper(umrisse((_, y) => y + .085 - .03 * wertrauschen(_ * 5, 1, 5) - .055 * wertrauschen(_ * 11, 3, 7) ** 3 - .008 * wertrauschen(_ * 37, 2, 6), [l - .07, -.12, r + .07, tief], .012), { dick: .05, schraeg: .006, farbe: 0xaeaaa1, kante: 0xa39e94 }).rotateX(-Math.PI / 2);
  b.teil(stein, bank, 0, u - .052, 0).name = 'Fensterbank';
  const zr = -tief + .075, h = 0x8a7862, unten = u + .03, oben = o - .05, mitte = m - .02, quer = unten + (oben - unten) * .54;
  for (const x of [l + .055, r - .055]) b.kasten(b.holz, x, (unten + oben) / 2, zr, .07, oben - unten, .06, .005, h);
  for (const y of [unten + .03, oben]) b.kasten(b.holz, m, y, zr, breit - .06, .075, .058, .005, h);
  // Der Rahmen ist gerade und sitzt ganz in der Öffnung; den Stich darüber schließt ein ausgesägtes Brett.
  const stich = new THREE.Shape(); stich.moveTo(l - .02, oben); stich.lineTo(r + .02, oben); for (let i = 0; i <= 14; i++) { const x = r + .02 - (breit + .04) * i / 14; stich.lineTo(x, o + .012 + STICH * Math.max(0, 1 - ((x - m) / (breit / 2)) ** 2)); } stich.closePath();
  const brett = b.teil(b.holz, new THREE.ExtrudeGeometry(stich, { depth: .03, bevelEnabled: false }), 0, 0, zr - .03); brett.userData.ton = 0x6a5a48;
  b.kasten(b.holz, mitte, (unten + oben) / 2, zr + .006, .085, oben - unten - .07, .064, .006, h); b.kasten(b.holz, m, quer, zr + .002, breit - .16, .045, .05, .005, h);
  const felder = [[l + .09, mitte - .043], [mitte + .043, r - .09]] as const;
  for (const [a, c] of felder) b.kasten(b.glas, (a + c) / 2, (unten + oben) / 2, zr - .012, c - a, oben - unten - .1, .004).name = 'Seitenglas';
  const [a, c] = felder[1]; stelle(b, [0, 0, zr + .004], 0, () => flicken(b, (a + c) / 2, (unten + quer) / 2 + .01, c - a + .03, quer - unten - .03, .006, 'platte'));
}

/** Tischläufer mit roten Streifen, liegt auf und hängt vorn 12 cm über. */
function laeufer(b: Stubenbau, x: number, y: number, z0: number, z1: number, breit: number) {
  const m = tuch(b, 0x968a78, 'leinen', 1.2, 3); m.userData.streif = 0x7a4038;
  const fall = .12, lang = z1 - z0 + fall;
  const n = b.teil(m, bahn(14, 46, (u, v) => {
    const s = v * lang, ueber = Math.max(0, s - (z1 - z0)), q = (u - .5) * breit, falte = .0035 * Math.max(0, Math.sin(q * 21 + s * 5) * Math.sin(s * 9 - q * 4));
    return [x + q + .012 * Math.sin(s * 4), y + .003 + falte - ueber + (ueber ? .004 : 0), Math.min(z1 + .006, z0 + s) + (ueber ? .012 * Math.sin(q * 17) * ueber / fall : 0)];
  }), 0, 0, 0), uv = n.geometry.attributes.uv!; n.name = 'Läufer';
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * breit, uv.getY(i) * lang); // In Metern, damit Fäden und Webstreifen ihre Größe behalten.
}

export function baueWirtsstube(zeit: number, tag: number, geheilt: boolean, lebendig = LEBENDIG_AN, neuerWirt = SCHNEIDER_AN): Wirtsstube {
  const s = bauschritte(zeit, tag, geheilt, lebendig, neuerWirt);
  for (;;) { const r = s.next(); if (r.done) return r.value; }
}
/** Derselbe Bau in Schritten: Vor der Tür läuft das Spiel weiter, dort darf kein Schritt lange anhalten. Jeder liefert den Bau, damit ein Abbruch ihn wegräumen kann. */
export function* bauschritte(zeit: number, tag: number, geheilt: boolean, lebendig = LEBENDIG_AN, neuerWirt = SCHNEIDER_AN): Generator<Stubenbau | void, Wirtsstube> {
  const b = new Stubenbau(SAAT); b.gruppe.userData.ruhig = .25; // Kanten und Fugen des Holzes ruhig (Flo, D1762).
  const w = mulberry(SAAT ^ 0x1ab), licht = stubenlicht(zeit, tag, geheilt);
  b.holz.color.set(0xffffff); b.putz.color.set(0xffffff); b.putz.userData.heil = b.putz.userData.anstrich = true; b.putz.side = THREE.DoubleSide;
  const grund = werkstoff('putz', .95), decke = werkstoff('putz', .95), farbe = werkstoff('oel', .5), glasur = werkstoff('glasur', .42), bett = werkstoff('matt', .95), fliese = werkstoff('fliese', .82);
  for (const m of [grund, decke]) m.userData.heil = m.userData.anstrich = true;
  const st = { grund, putz: b.putz, farbe }, hinten = (tu: () => Generator<void, void>) => stellschritte(b, [0, 0, R.hinten - PUTZDICKE], 0, tu), links = (tu: () => Generator<void, void>) => stellschritte(b, [R.links - PUTZDICKE, 0, 0], Math.PI / 2, tu);

  yield b;
  // --- Böden: Dielen im Gastraum, Schachfliesen hinter dem Tresen und in der Küche, dazwischen die Messingschiene.
  const DIELE = 0xac927c, tx0 = -1.2, m = .28;
  stelle(b, [MITTE[0], 0, (R.schwelle + R.vorn) / 2], 0, () => dielen(b, w, R.rechts - R.links, R.vorn - R.schwelle, DIELE, .165));
  stelle(b, [(R.links + tx0) / 2, 0, (R.hinten + R.schwelle) / 2], 0, () => dielen(b, w, tx0 - R.links - .1, R.schwelle - R.hinten, DIELE, .165));
  const loch: Loch[] = [[2.44, .07, .235, .17, .1], [2.24, -.74, .2, .15, -.2], [2.72, -2.7, .2, .22]], toene = [0x7a4638, 0x34373a] as const;
  yield* fliesenschritte(b, { fliese, bett: grund }, { feld: [tx0, R.schwelle - 6 * m, R.rechts, R.schwelle], mass: m, loch, toene }, SAAT);
  yield* fliesenschritte(b, { fliese, bett: grund }, { feld: [tx0 + 10 * m, R.kueche, tx0 + 17 * m, R.schwelle - 6 * m], mass: m, loch, toene }, SAAT + 1);
  // Zwischen den Dielen sitzt der Kehricht von Jahrzehnten, die Fugen sind fast voll.
  for (const [x0, x1, z0, z1] of [[R.links, R.rechts, R.schwelle + .03, R.vorn], [R.links, tx0 - .06, R.hinten, R.schwelle]] as const) b.kasten(bett, (x0 + x1) / 2, -.0225, (z0 + z1) / 2, x1 - x0, .02, z1 - z0, 0, 0x2a211a).name = 'Kehricht';
  b.kasten(b.messing, (tx0 + R.rechts) / 2, .001, R.schwelle + .016, R.rechts - tx0, .013, .06, .003).name = 'Schiene';
  for (let x = tx0 + .15; x < R.rechts; x += .31) b.walze(b.eisen, x, .0052, R.schwelle + .016, .005, .005, .002, 8);

  yield b;
  // --- Rückwand: Putz über Ölsockel, Kachelspiegel hinter der Anrichte, Tür zur Küche.
  const boden = -.02, feld = [R.links - .02, boden, R.rechts, R.hoch] as const, KACHEL = [R.links + PUTZDICKE, 1.04, 1.18, 1.648] as const; // Bis in die Ecke, wie im Zielbild hinter der Zapfsäule.
  let putz!: Fehlt;
  yield* hinten(function* () {
    const offen = beide(oeffnung([...TUER]), oeffnung([KACHEL[0] + .004, KACHEL[1] + .004, KACHEL[2] - .004, KACHEL[3] - .004]));
    putz = yield* putzschritte(b, st, [...feld], [[-1.29, 1.83, .23, .085, .42], [1.6, 2.5, .2, .11, -.5], [1.72, 2.36, .1, .09], [1.53, 1.7, .085, .13, .2], [1.33, 1.19, .1, .055, .5], [4.35, .1, .2, .1], [3.02, .06, .1, .12]], 3, { offen, ...WAND });
  });
  yield b;
  yield* hinten(function* () {
    // Farbe blättert, wo Stuhllehnen, Schuhe und Wischwasser hinkommen: am Wandfuß neben der Tür und in Lehnenhöhe.
    yield* sockelschritte(b, st, [feld[0], boden, feld[2]], R.sockel, putz, [[3.44, .56, .11, .07, .9], [3.7, .77, .15, .075, 1.05], [3.62, .52, .035, .05], [3.12, .24, .05, .06, .5], [3.4, .13, .05, .03, .1], [4.2, .4, .05, .08, .6], [1.5, .5, .06, .2], [1.68, .9, .03, .11], [2.95, 1.0, .02, .05], [2.945, .74, .025, .06], [2.95, .3, .022, .05], [1.66, .45, .02, .06]], 5, OEL);
  });
  yield b;
  yield* hinten(function* () {
    yield* kachelschritte(b, { glasur, bett }, { feld: [...KACHEL], mass: [(KACHEL[2] - KACHEL[0]) / 19, .152], ton: 0xa09281, fehlt: [[16, 2], [17, 2], [16, 1], [17, 1], [14, 1], [15, 0]], bruch: [[14.8, .95, .42, .42, .3], [16.15, .9, .42, .3, -.2], [15.96, 1.1, .2, .2], [15.08, 2.98, .12, .07], [16.02, 2.95, .07, .1], [6.03, 1.97, .07, .05], [9.95, 3.03, .05, .06], [18.06, 1.02, .1, .08]], spruenge: [[[14.25, 4], [13.9, 3.45], [13.5, 3.05], [13.35, 2.5], [13.1, 2.15]], [[12.3, 2.95], [12.75, 2.5], [13.1, 2.15], [13.4, 1.9], [13.95, 1.75]], [[14, 1.98], [13.85, 1.45], [13.5, 1.05]], [[13.85, 1.45], [14, .8], [13.9, .5]]] }, SAAT);
    // Abgehängte Bilder: Dahinter ist die Wand hell geblieben, die Nägel stecken noch.
    for (const [x, y, br, ho] of [[-1.31, 2.255, .33, .43], [.935, 2.49, .355, .3]] as const) {
      belag(b, b.putz, () => 1, [x - br / 2, y - ho / 2, x + br / 2, y + ho / 2], PUTZDICKE + ANSTRICH, { dick: .0006, farbe: 0x9a8968, uv: [3 * .37, 0], gerade: [x - br / 2, y - ho / 2, x + br / 2, y + ho / 2] });
      stelle(b, [0, 0, PUTZDICKE], 0, () => { for (const s of [-1, 1]) nagel(b, x + s * (br / 2 - .02), y + ho / 2 - .02, .012); });
    }
  });
  yield b;
  const wandbord = (y: number, von: number, bis: number, konsolen: boolean) => {
    b.kasten(b.holz, (von + bis) / 2, y - .017, R.hinten + .104, bis - von, .034, .208, .005, 0x6e5a45).name = 'Wandbord'; b.kasten(b.holz, (von + bis) / 2, y - .043, R.hinten + .178, bis - von - .03, .02, .02, .004, 0x655340);
    if (konsolen) for (const x of [von + .085, bis - .085]) {
      // Ausgesägte Konsole: oben tief, nach unten in zwei Schwüngen auslaufend.
      const s = new THREE.Shape(); s.moveTo(0, 0); s.lineTo(.185, 0); s.lineTo(.185, -.03); s.bezierCurveTo(.12, -.05, .13, -.12, .075, -.15); s.bezierCurveTo(.05, -.17, .06, -.22, .035, -.27); s.lineTo(0, -.29); s.closePath();
      const g = new THREE.ExtrudeGeometry(s, { depth: .036, bevelEnabled: false, curveSegments: 5 }); g.rotateY(-Math.PI / 2); const n = b.teil(b.holz, g, x + .018, y - .034, R.hinten); n.userData.ton = 0x655340;
    }
  };
  wandbord(2.225, -1.07, 1.33, true); wandbord(1.835, -1.05, 1.305, true);
  yield;
  glasflasche(b, -.818, 2.225, R.hinten + .11, { hoch: .34, farbe: 0x314835 }); glasflasche(b, -.605, 2.225, R.hinten + .1, { hoch: .31, klar: true });
  glasflasche(b, 1.159, 2.225, R.hinten + .11, { hoch: .345, farbe: 0x1d2c1e }); glasflasche(b, 1.09, 1.835, R.hinten + .1, { hoch: .28, klar: true });
  yield;
  // Anrichte: Blech auf Brettern, davor der Gang des Wirts.
  const zink = stoff(0x6f6c66, .46, .28); zink.userData.art = 'zink' satisfies Alterart;
  const ax0 = R.links + .03, ax1 = 1.26, av = R.hinten + .4; b.kasten(zink, (ax0 + ax1) / 2, 1.022, R.hinten + .205, ax1 - ax0, .03, .41, .006).name = 'Anrichte';
  for (let x = ax0 + .02, i = 0; x < ax1 - .08; i++) { const br = .15 + .07 * b.zufall(), e = Math.min(ax1 - .02, x + br); b.kasten(b.holz, (x + e) / 2, .5, av - .02, e - x - .003, 1.012, .022, .002, ton(b, 0x846f5a)); x = e; }
  b.kasten(b.holz, ax1 - .012, .5, R.hinten + .19, .024, 1.012, 0.37, .002, 0x846f5a);

  yield;
  // --- Tür: Futter und schmale Bekleidung, dahinter die dunkle Küche.
  const [dl, , dr, dh] = TUER, futter = 0xa89a88, wt = .17;
  for (const [x, s] of [[dl, 1], [dr, -1]] as const) { b.kasten(b.holz, x + s * .012, dh / 2, R.hinten - wt / 2 + .012, .026, dh, wt + .03, .003, futter); b.kasten(b.holz, x + s * -.02, dh / 2 + .02, R.hinten + .009, .06, dh + .05, .022, .004, futter); }
  b.kasten(b.holz, (dl + dr) / 2, dh - .012, R.hinten - wt / 2 + .012, dr - dl, .026, wt + .03, .003, futter); b.kasten(b.holz, (dl + dr) / 2, dh + .02, R.hinten + .01, dr - dl + .1, .06, .024, .004, futter);
  yield;
  const kl = 1.62, kr = 3.45, kh = 2.5, dunkel = 0x57534c, gruen = 0x3c4237;
  const kwand = (breit: number) => { for (const [u, o, f] of [[-.02, R.sockel, gruen], [R.sockel, kh, dunkel]] as const) belag(b, grund, () => 1, [-breit / 2, u, breit / 2, o], 0, { dick: 0, farbe: f }); };
  stelle(b, [(kl + kr) / 2, 0, R.kueche], 0, () => kwand(kr - kl)); for (const [x, s] of [[kl, 1], [kr, -1]] as const) stelle(b, [x, 0, (R.kueche + R.hinten) / 2 - .02], s * Math.PI / 2, () => kwand(R.hinten - R.kueche));
  b.kasten(b.holz, (kl + kr) / 2, kh + .02, (R.kueche + R.hinten) / 2 - .06, kr - kl, .04, R.hinten - R.kueche - .1, 0, 0x6a5646);
  stelle(b, [0, 0, R.kueche], 0, () => haken(b, 2.62, 3.1, 1.99, 3, { farbe: 0x3f3024 }));
  yield;
  stelle(b, [3.17, 0, -2.5], Math.PI / 2, () => { brettertisch(b, 1.7, .5, .97, 0x8a7660); b.kasten(b.holz, 0, .34, 0, 1.44, .025, .3, .003, 0x80705c); });
  topf(b, 3.12, .97, -1.98, 0x565a5a); topf(b, 3.12, .3525, -2.2, 0x4d5152); topf(b, 3.2, .97, -2.75, 0x32363a);

  yield b;
  // --- Linke Wand mit Fenster; ihr x läuft nach hinten.
  yield* links(function* () {
    const lf = [-R.vorn, boden, -R.hinten + .02, R.hoch] as const, [l, u, r, o] = FENSTER;
    const offen = oeffnung([l, u, r, o], STICH);
    const putz = yield* putzschritte(b, st, [...lf], [[r + .03, 1.31, .07, .13], [l - .02, 1.27, .06, .16], [l + .3, 1.15, .16, .05], [r - .35, 1.14, .13, .06], [-.42, 1.13, .1, .045], [l - .04, 2.2, .05, .1]], 7, { offen, ...WAND });
    yield* sockelschritte(b, st, [lf[0], boden, lf[2]], R.sockel + .05, putz, [[-1.05, .86, .07, .13, .2], [-.82, .72, .045, .1], [-.2, .92, .2, .07, .15], [-.62, .97, .16, .06, -.1], [.25, .87, .07, .13], [-1.25, .5, .035, .06], [-.4, .3, .1, .16], [-1.7, .14, .3, .08, .05], [-.3, .09, .4, .06]], 9, OEL);
    bogenfenster(b, b.putz, grund);
  });
  yield b;
  // Rechte Wand, im weiten Blick gerade außerhalb; sie schließt den Raum für Licht und Schatten.
  yield* stellschritte(b, [R.rechts + PUTZDICKE, 0, 0], -Math.PI / 2, function* () { const f = [R.hinten - .02, boden, R.vorn, R.hoch] as const, putz = yield* putzschritte(b, st, [...f], [], 11, WAND); yield* sockelschritte(b, st, [f[0], boden, f[2]], R.sockel, putz, [], 13, OEL); });

  yield b;
  // --- Decke: verrußter Putz, zwei Balken, der alte Wasserfleck.
  const d = plattenkoerper(umrisse(() => 1, [R.links - .1, R.hinten - .1, R.rechts + .1, R.vorn], .5), { dick: 0, farbe: 0xa8a19a }).rotateX(Math.PI / 2);
  b.teil(decke, d, 0, R.hoch, 0).name = 'Decke';
  for (const x of [-.674, 1.83]) { const n = b.kasten(b.holz, x, R.hoch - .085, MITTE[1] - .02, .185 + .01 * w(), .19, R.vorn - R.hinten + .02, .014, 0xc8ac98); n.userData.balken = true; }
  const fleck = new THREE.MeshStandardMaterial({ map: yield* wasserfleck(), transparent: true, depthWrite: false, roughness: .95 }), nass = b.teil(fleck, new THREE.PlaneGeometry(.95, 1.5).rotateX(Math.PI / 2), 1.0, R.hoch - .003, .02); nass.receiveShadow = true; nass.name = 'Wasserfleck'; nass.renderOrder = 1;

  yield b;
  // --- Tresen und was darauf steht.
  const spiegel = raumspiegel(licht.licht), amTresen = lebendig && neuerWirt;
  yield;
  const ab = b.gruppe.children.length, h = tresenhoehe(neuerWirt), tz = [TRESEN.mitte - TRESEN.tiefe / 2, TRESEN.mitte + TRESEN.tiefe / 2] as [number, number];
  theke(b, [-1.28, 1.49], tz, h, [[-1.105, -.53], [-.43, -.012], [.106, .574], [.695, 1.268]], 3, 0x907560, spiegel, amTresen ? null : neuerWirt ? 0x3d362f : undefined);
  yield;
  zapfsaeule(b, -.88, h, .52, .6, spiegel);
  yield;
  blechkanne(b, .8, h, .46, .1, 1.12, spiegel);
  yield;
  becher(b, .66, h, .7, 'email', -.15, 1.12, spiegel); becher(b, .99, h, .7, 'krug', -.1, 1.12, spiegel); becher(b, 1.165, h, .69, 'steinzeug', -.25, 1.12, spiegel); becher(b, 1.36, h, .67, 'band', -.35, 1.12, spiegel);
  yield;
  for (const o of b.gruppe.children.slice(ab)) o.userData.theke = true;
  yield;
  stelle(b, [0, 0, R.hinten], 0, () => kreidetafel(b, 3.47, 1.695, .815, .895, [10, 5]));

  yield b;
  // --- Licht der Hängelaterne unter dem Blechschirm.
  const LAMPE = [.22, 2.05, 1.0] as const, vorLampe = b.gruppe.children.length;
  // D1844: Nur der sichtbare Docht. Kein zusätzlicher Punkt vor oder
  // hinter der Lampe. Der Raum erhält wieder den Rückwurf von oben.
  haengelaterne(b, ...LAMPE, R.hoch, .115, { klar: true, mass: 1.2, glut: .3, farbe: 0xffc58a, zusatz: !amTresen });
  yield;
  lampenschirm(b, LAMPE[0], LAMPE[1] + .33, LAMPE[2], .3);
  for (const o of b.gruppe.children.slice(vorLampe)) o.userData.lot = [LAMPE[0], R.hoch, LAMPE[2]];

  // --- Vorn links ein Gasttisch, am Fenster der kaputte Stuhl mit geschientem Bein.
  const tisch = [-.98, 3.02] as const; stelle(b, [tisch[0], 0, tisch[1]], 0, () => { brettertisch(b, 1.38, .98, .76, 0x78614f); laeufer(b, -.02, .76, -.36, .49, .46); });
  const [sx, sz, sw] = [-1.43, 1.12, .22] as const;
  stelle(b, [sx, 0, sz], sw, () => { for (const [x, dreh] of [[-.16, -.07], [-.236, -.07]] as const) b.kasten(b.holz, x, .225, .205, .016, .43, .03, .003, 0xc9a777).rotation.z = dreh; for (const y of [.09, .13, .24, .28]) schnur(b, [[-.147, y, .19], [-.195, y + .004, .236], [-.243, y, .19], [-.195, y - .004, .17], [-.147, y, .19]]); });
  const plaetze: Platz[] = [
    ['raum/stuhl', sx, 0, sz, sw], ['raum/stuhl', -.195, 0, 3.185, -1.6],
    ['tuch/lappen', 2.86, 1.955, R.kueche + .09, .2, 0x7d746a, { gewebe: 'leinen', grob: 1, muster: 3, streif: 0x6a3a34, flicken: 0x746b61, mass: [.8, .74, .8] }],
    ['tuch/wischtuch', neuerWirt ? -.5 : .3, h, tz[1], 0, 0x7d6e60, { gewebe: 'leinen', grob: 1.1, muster: 3, streif: 0x7a3c34 }],
  ];

  yield b;
  for (const o of b.gruppe.children) o.userData.schale = 'wand';
  verlegeBretter(b, SAAT, [2, 2, 2]);
  yield b;
  // Die Wände stehen aus dem Lot, der Tresen steht gerade: Daran hängen Griff und Auflage des Wirts.
  const beimWirt = (x: number, y: number, z: number) => y < 1.8 && z > tz[0] - .02 && z < tz[1] + .05 && x > -1.32 && x < 1.55;
  const verzug = (x: number, y: number, z: number): [number, number, number] => beimWirt(x, y, z) ? [0, 0, 0] : [.007 * y, 0, -.006 * y];
  yield* verzugsschritte(b, verzug, SAAT); legeNaegel(b);
  if (amTresen) {
    // haltung-wirt.jpg: lange Bohlen, zwei schmale Fugen zur Vorderkante hin.
    // Der Wirt wischt täglich (content/orte/dorf-wirt.json), am Griff ist das Öl ab.
    // Nach dem Verzug einbauen, damit die Ebene für Hand und Kanne eben bleibt
    // und der Zufallsstrom der übrigen Möbel unverändert durchläuft.
    const tief = (tz[1] - tz[0]) / 3;
    for (let i = 0; i < 3; i++) {
      const o = b.kasten(b.holz, .105, h - .016, tz[0] + tief * (i + .5), 2.77, .032, tief - .001, i === 2 ? .004 : .001);
      o.name = 'Tresen'; o.userData.theke = true;
      brettlage(o, 2 + i % 2, i + 1);
      o.userData.ton = new THREE.Color(0x4b3c34).multiply(new THREE.Color(...o.userData.gleich as [number, number, number]));
    }
  }
  yield b;

  // --- Draußen: dieselbe Talaufnahme wie in den anderen Räumen, quer zum Blick aus der Tür durch das Fenster.
  const karte = talbild(licht, false, undefined, true), auge = new THREE.Vector3(...WIRTSBLICK.auge), glas = new THREE.Vector3(R.links - .2, 1.86, .39), weg = glas.clone().sub(auge), tafel = new THREE.Mesh(new THREE.PlaneGeometry(12, 6), new THREE.MeshBasicMaterial({ map: karte, color: new THREE.Color(1.75, 1.8, 1.9), toneMapped: false }));
  weg.y = 0; weg.normalize(); tafel.position.copy(auge).addScaledVector(weg, 12).add(new THREE.Vector3(weg.z, 0, -weg.x).multiplyScalar(1.5)); tafel.position.y = 1.5; tafel.rotation.y = Math.atan2(-weg.x, -weg.z); tafel.name = 'Ausblick'; b.gruppe.add(tafel);

  // --- Licht: Fensterfläche als weiter Kegel, dazu der gerichtete Anteil auf Gesicht und Hände wie im bisherigen Raum (D1711, D1737).
  const nah = lebendig ? PLAN.licht : undefined, kuehl = licht.farbe.clone().lerp(new THREE.Color(0xdce9f5), .5), cd = (nah?.fensterCd ?? 26) * licht.licht;
  const seite = new THREE.SpotLight(kuehl, cd, 0, nah?.halbwinkelRad ?? .41, .61, 2); seite.position.set(R.links + .04, 1.92, .95); seite.target.position.set(0, 1.36, .17); seite.castShadow = true;
  seite.shadow.intensity = .75; seite.shadow.mapSize.set(1024, 1024); seite.shadow.camera.near = .09; seite.shadow.camera.far = 8; seite.shadow.normalBias = .003; seite.shadow.radius = 4;
  const flaeche = new THREE.SpotLight(kuehl, 16 * licht.licht, 0, 1.1, 1, 2); flaeche.position.set(R.links - .12, 1.8, .4); flaeche.target.position.set(.6, .7, 1.3);
  const streu = new THREE.HemisphereLight(0xe4e8f0, 0x8c857c, 2.3 * (.35 + licht.licht));
  const nische = new THREE.PointLight(kuehl, 1.4 * licht.licht, 1.6, 2); nische.position.set(R.links - .42, 1.75, .29);
  const dielenlicht = new THREE.SpotLight(kuehl.clone().lerp(new THREE.Color(0xffe2c0), .6), 115 * licht.licht, 0, .4, 1, 2);
  if (amTresen) {
    // Die Dielen bekommen Licht aus der vorderen Scheibe. Gleicher Lichtstrom
    // wie am Eingang: bei voller Halbschattenbreite proportional zu I (1 − cos α).
    dielenlicht.position.set(R.links + .04, 2.12, .95);
    dielenlicht.target.position.set(.1, .1, R.vorn / 2);
    dielenlicht.color.copy(kuehl);
    dielenlicht.intensity *= (1 - Math.cos(dielenlicht.angle)) / (1 - Math.cos(.5));
    dielenlicht.angle = .5;
  } else {
    // Durch die offene Haustür hinter dem Betrachter auf Tresenfront und Dielen.
    dielenlicht.position.set(1.3, 2.1, 5.4); dielenlicht.target.position.set(.1, .1, 1.2);
  }
  b.gruppe.add(dielenlicht.target, nische, seite, seite.target, flaeche, flaeche.target, streu, dielenlicht);
  for (const l of [seite, flaeche]) l.name = 'Fensterlicht';

  const russ = ((b.gruppe.userData.russ ?? []) as THREE.Vector4[]).map(r => new THREE.Vector4(r.x - MITTE[0], r.y, r.z - MITTE[1], r.w));
  const lage: Raumlage = { mass: [R.rechts - R.links + .12, R.vorn - R.hinten + .12, R.hoch], fenster: [99, 0, .1, .1], russ, stark: 1, tuer: 2.15 - MITTE[0], mitte: MITTE, trocken: true, stand: [[-1.22, tz[0] + .04, 1.445, tz[1] - .04], [ax0, R.hinten, ax1, av]] };
  return { bau: b, plaetze, stand: plaetze.map(([, x, y, z]) => neigung(verzug, x, y, z)), fensterstand: new THREE.Matrix4(), lage, karte, nacht: licht.nacht, putze: [grund, decke] };
}

export const WIRTSDATEIEN: readonly string[] = ['/material/dorf-menueausblick.webp', '/material/haus6/holz-farbe.webp', '/material/haus6/holz-relief.webp', '/stuben/putz.webp', '/stuben/putz-normal.webp', '/figuren/held/schneider/leinen.webp',
  '/stuben/raum/stuhl.glb', '/stuben/tuch/lappen.glb', '/stuben/tuch/wischtuch.glb'];

export async function richteWirtsstubeEin(e: Wirtsstube, signal: AbortSignal, zeichne: () => void): Promise<void> {
  await Promise.all([ladeTalaufnahme(e.karte, e.nacht, signal), ladeEinrichtung(e, signal)]);
  if (signal.aborted) return;
  for (const m of e.putze) { m.map = e.bau.putz.map; m.normalMap = e.bau.putz.normalMap; m.normalScale.copy(e.bau.putz.normalScale); m.needsUpdate = true; }
  // Die Stühle kommen hell aus der Datei; hier sind sie so dunkel geölt wie der Tresen.
  const schon = new Set<THREE.Material>();
  e.bau.gruppe.traverse(o => { if (o instanceof THREE.Mesh && o.parent !== e.bau.gruppe && !o.material.userData.gewebe && o.material.map && !schon.has(o.material)) { schon.add(o.material); o.material.color.multiply(new THREE.Color(0x9c8a78)); } });
  zeichne();
}
