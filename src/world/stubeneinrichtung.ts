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
import {
  bahn, balkenhaken, wandhaken, REGAL, KISTE, stelle, lack, type Gewebe, tuch, faltdecke, ton, rahmenschritte, lagen, wandbohle, dielen, kennzeichen,
  scheibenflicken, tuerblatt, kabeltrommel, mantel, nagel, haken, seil, wandbrett, glas, buecher, aushang, abzug, gardinenstange, lichtbild, fotos, flicken,
  kehricht, karte, fernglas, stiefel, pritsche, palettenbett, laterne, flaschenofen, topf, kommode, buerotisch, autositz, gehoern, netz,
  leine, wanne, kraeuter, striche, kanister, flasche, radkappe, schildplatte, laufrad, angeln, schluesselbrett, sack, trage, lehne, geraet,
  umriss, brettertuer, heuhaufen, streu, pressheu, weich, haengelaterne, scheitholz, kachelofen, tasse, brettertisch, holzbank, liege,
  reisigbesen, haue, kessel, helm, hebelbank, gleistafel, schubkarre, sense, brotzeit, kanne, dose,
  stein, eimerpech, farbdeckel, schnur,
} from './hausrat.js';
import { norduferboot } from './norduferboot.js';
import { ANSICHT, RAUM, type InnenArt } from './stube.js';
import { beziehe, ladeKarte, ladeModell, type Stellplatz } from './stubenbild.js';
import { inHaeppchen, naechstesBild, Stubenbau } from './stubenbau.js';
import { altere, fadenlauf, nagelschritte, naegel, neigung, putzflaeche, rauschkarte, rauschschritte, scheibenschritte, schmutzscheibe, verlegeBretter, verzugsfeld, verzugsschritte, type Alterart, type Raumlage } from './gebrauch.js';
import { mulberry } from './wandschaden.js';

/** Wie ein Stoff aussieht und liegt. `muster`: 1 Streifen, 2 Karo in der Farbe `streif`. `mass` streckt das Modell, `tief: -1` spiegelt es für einen zweiten Faltenwurf. */
export interface Tuchwahl { gewebe?: Gewebe; /** Fadenstärke, 1.8 = Loden der Remise. */ grob?: number; muster?: 0 | 1 | 2 | 3 | 4; streif?: number; flicken?: number; mass?: [number, number, number]; tief?: -1 }
/** Stellplatz eines Modells; bei `tuch/…` dazu die Farbe des Stoffs. */
export type Platz = [name: string, x: number, y: number, z: number, winkel?: number, farbe?: number, wie?: Tuchwahl];
/** Lage eines Modells im Raum, ohne die Neigung des Hauses (`stand`). */
export const platzlage = ([, x, y, z, w = 0, , wie]: Platz) => new THREE.Matrix4().makeRotationY(w).setPosition(x, y, z).multiply(new THREE.Matrix4().makeScale(...(wie?.mass ?? [1, 1, wie?.tief ?? 1])));
export interface Einrichtung { bau: Stubenbau; plaetze: Platz[]; /** Neigung des Raums je Stellplatz, vor die Lage des Modells zu setzen. */ stand: THREE.Matrix4[]; /** Neigung des Raums am Fenster; Schmutzfilm und Scheibe stehen damit schief wie ihr Rahmen. */ fensterstand: THREE.Matrix4; lage: Raumlage }

/** Abweichungen einer Stube vom üblichen Ausbau, nach dem Zielbild. */
interface Wohnhuelle { /** Raumhöhe. */ hoch: number; /** Höhe des Täfers. */ taefer: number; /** Balken: z-Lagen; Unterkante 20 cm unter der Decke. */ balken: readonly number[]; /** Farben: Balken, Deckenbretter, Täfer, Leiste, Dielen. */ toene: readonly [number, number, number, number, number]; /** Wandvorsprung links vorn an der Tür: Vorderfläche x, Beginn z. */ windfang: { x: number; ab: number } }
const WINDFANG = { x: -1.555, ab: 1.445 };
const WOHNHUELLE: Record<string, Wohnhuelle> = { 'terrasse-saal': { hoch: ANSICHT['terrasse-saal']!.hoch!, taefer: 1.1, balken: [-2.03, -.36, .87, 1.95], toene: [0x7a5638, 0xffa858, 0xffc078, 0x8a6442, 0xc48c54], windfang: WINDFANG } };
/** Dielen, Täfer, Putz und Balken in den Maßen von `baueStube`, mit derselben Fensteröffnung. */
function* wohnraum(b: Stubenbau, art: InnenArt, fenster: { mitte: [number, number, number]; breite: number; hoehe: number }, eigen?: Wohnhuelle): Generator<void> {
  const { b: breit, t: tief, h: ueblich } = RAUM[art], hoch = eigen?.hoch ?? ueblich, D = .12, [fx, fy] = fenster.mitte;
  b.holz.color.set(0xf2dcc0); b.putz.color.set(0xe9e2d4);
  const unten = fy - fenster.hoehe / 2, oben = fy + fenster.hoehe / 2, links = fx - fenster.breite / 2, rechts = fx + fenster.breite / 2;
  const w = mulberry(art.length * 97 + Math.round(b.zufall() * 1e6));
  yield; if (eigen) {
    // Dielen quer, Deckenbretter längs über schweren Balken.
    stelle(b, [0, 0, 0], Math.PI / 2, () => dielen(b, w, tief, breit, eigen.toene[4], .125));
    const dach = lagen(w, breit + D, .2); for (let i = 1; i < dach.length; i++) b.kasten(b.holz, (dach[i - 1]! + dach[i]!) / 2 - (breit + D) / 2, hoch + .016 + .005 * w(), 0, dach[i]! - dach[i - 1]! - .004, .026, tief, 0, ton(b, eigen.toene[1], .6)).rotation.z = (w() - .5) * .03;
    b.kasten(b.holz, 0, hoch + .042, 0, breit + D, .012, tief, 0, 0x3a2f26);
    for (const z of eigen.balken) { const n = b.kasten(b.holz, 0, hoch - .1, z, breit, .2, .15 + .03 * w(), .016, ton(b, eigen.toene[0], .5)); n.rotation.y = (w() - .5) * .01; n.userData.balken = true; }
  } else {
    dielen(b, w, breit, tief, 0xb7a58f);
    b.kasten(b.holz, 0, hoch + .02, 0, breit + D, .04, tief, 0, 0x6f6152);
  }
  yield; if (!eigen) for (let z = -tief / 2 + .5; z < tief / 2; z += .9) { const n = b.kasten(b.holz, 0, hoch - .08, z + (w() - .5) * .024, breit, .16, .11 + .026 * w(), .014, ton(b, 0x8a745c)); n.rotation.y = (w() - .5) * .012; n.userData.balken = true; }
  // Oben Putz, unten senkrechtes Täfer bis 1 m, in der Rückwand um die Fensteröffnung herum.
  const TAEFER = eigen?.taefer ?? 1, holzton = eigen?.toene[2] ?? 0xa08d74, leiste = eigen?.toene[3] ?? 0x8d7861, wand = (seite: 0 | -1 | 1, von: number, bis: number, u: number, o: number, flucht = seite ? seite * breit / 2 : -tief / 2) => {
    if (o > TAEFER) { const uu = Math.max(u, TAEFER), n = b.teil(b.putz, putzflaeche(bis - von, o - uu, D, Math.floor(w() * 999)), seite ? flucht : (von + bis) / 2, (uu + o) / 2, seite ? (von + bis) / 2 : flucht); n.rotation.y = -seite * Math.PI / 2; n.userData.ton = !eigen ? 0xd8cebb : flucht === eigen.windfang.x - D / 2 ? 0x332c24 : 0xd8cebb; }
    if (u < TAEFER) { const g = lagen(w, bis - von, .16); for (let i = 1; i < g.length; i++) wandbohle(b, w, seite, flucht, von + (g[i - 1]! + g[i]!) / 2, (u + Math.min(o, TAEFER)) / 2, g[i]! - g[i - 1]! - .004, Math.min(o, TAEFER) - u, ton(b, eigen && seite > 0 && flucht > 0 ? 0xa0703e : holzton, .55)); }
  };
  yield; for (const [von, bis, u, o] of [[-breit / 2 - D / 2, links, 0, hoch], [rechts, breit / 2 + D / 2, 0, hoch], [links, rechts, 0, unten], [links, rechts, oben, hoch]] as const) wand(0, von, bis, u, o);
  yield; for (const s of [-1, 1] as const) {
    wand(s, -tief / 2, tief / 2, 0, hoch);
    b.kasten(b.holz, s * (breit / 2 - D / 2 - .012), TAEFER + .02, 0, .035, .05, tief, .004, leiste);
  }
  yield; for (const [von, bis] of [[-breit / 2, links - .05], [rechts + .05, breit / 2]]) b.kasten(b.holz, (von + bis) / 2, TAEFER + .02, -tief / 2 + D / 2 + .012, bis - von, .05, .035, .004, leiste);
  yield; if (eigen) {
    const { x, ab } = eigen.windfang, bis = tief / 2;
    wand(-1, ab, bis, 0, hoch, x - D / 2); b.kasten(b.holz, x + .012, TAEFER + .02, (ab + bis) / 2, .035, .05, bis - ab, .004, leiste);
    // Stirnseite zum Raum, vom Eingang aus nicht zu sehen; sie hält das Licht ab.
    b.kasten(b.holz, (x - D - breit / 2 + D / 2) / 2, hoch / 2, ab + .03, breit / 2 - D / 2 + x - D, hoch, .05, 0, holzton);
  }
  yield* rahmenschritte(b, tief, fenster, false, eigen ? { farbe: 0x6a4c34, brett: 0x8d867a, vor: .012 } : undefined);
}

/** D1762. Hülle aus Brettern für Schuppen, Stadel und Blockhütte. `ton` färbt das Holz, `nass` dunkelt die Bretter bis zu dieser Höhe. */
/** Offene Tore in der Rückwand: von, bis, Höhe. */
export const TOR: Record<string, [number, number, number]> = { 'stadel-hangweg': [-2.6, -1.05, 2.2] };
interface Bretterhuelle { ton: number; /** Breite Bretter um das Fenster und ein eigener Flügel. */ bekleidung?: boolean; stehend?: boolean; dielen?: boolean; nass?: number; staender?: number[]; /** Freie Balken: Mitte an beiden Enden, Breite, Höhe. */ balken?: readonly [von: readonly number[], bis: readonly number[], breit: number, hoch: number, farbe?: number][]; /** Die linke Wand steht so weit außerhalb des Grundmaßes (`ANSICHT`). */ anbau?: number; /** Nur die linke Wand aus stehenden Brettern. */ linksStehend?: boolean; /** Fugen, Kippen und Versatz der Bretter; 1 = üblich. */ ruhig?: number; /** Offenes Tor in der Rückwand: von, bis, Höhe. */ tor?: [number, number, number] }
function* bretterraum(b: Stubenbau, art: InnenArt, fenster: { mitte: [number, number, number]; breite: number; hoehe: number }, h: Bretterhuelle): Generator<void> {
  const { b: grund, t: tief, h: hoch } = RAUM[art], D = .12, [fx, fy] = fenster.mitte, anbau = h.anbau ?? 0, breit = grund + anbau, mx = -anbau / 2, ruhig = h.ruhig ?? 1;
  if (h.ruhig) b.gruppe.userData.ruhig = h.ruhig;
  b.holz.color.set(h.ton); b.torf.color.set(0xcbb498);
  const unten = fy - fenster.hoehe / 2, oben = fy + fenster.hoehe / 2, links = fx - fenster.breite / 2, rechts = fx + fenster.breite / 2;
  const w = mulberry(h.ton + Math.round(b.zufall() * 1e6));
  yield; if (h.dielen) dielen(b, w, breit, tief, 0xc2ad92);
  else {
    // Gestampfte Erde, höchstens 6 mm uneben und nirgends über y = 0. Die Bildkarte liegt in Metern.
    const g = bahn(40, 30, (u, v) => { const x = (u - .5) * breit + mx, z = (.5 - v) * tief; return [x, -.003 * (1 + Math.sin(3.1 * x + 1.7 * Math.sin(2.3 * z)) * Math.cos(2.7 * z + x)), z]; }), { uv, position: p } = g.attributes;
    for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 1.6, p.getZ(i) / 1.6);
    b.teil(b.torf, g, 0, 0, 0).name = 'Boden';
  }
  const dach = lagen(w, breit, .22); for (let i = 1; i < dach.length; i++) b.kasten(b.holz, (dach[i - 1]! + dach[i]!) / 2 - breit / 2 + mx, hoch + .02 + .008 * w(), 0, dach[i]! - dach[i - 1]! - ruhig * (.003 + .006 * w()), .03, tief, 0, ton(b, 0xa58c70, .5)).rotation.z = (w() - .5) * .05;
  yield; for (let z = -tief / 2 + .5; z < tief / 2; z += h.stehend ? 1.3 : .9) { const n = b.kasten(b.holz, mx, hoch - .08, z + (w() - .5) * .024, breit - D, .16, .15 + .04 * w(), .022, ton(b, 0xb89c7c)); n.rotation.y = (w() - .5) * .03; n.userData.balken = true; }
  yield; for (const [von, bis, dick, stark, farbe = 0xb89c7c] of h.balken ?? []) {
    const d = bis.map((v, i) => v - von[i]!) as [number, number, number], lang = Math.hypot(...d), [a, y, c] = von.map((v, i) => (v + bis[i]!) / 2) as [number, number, number], achse = d.map(Math.abs).indexOf(Math.max(...d.map(Math.abs)));
    const n = b.kasten(b.holz, a, y, c, achse === 0 ? lang : dick, achse === 1 ? lang : stark, achse === 2 ? lang : achse === 1 ? stark : dick, .012, ton(b, farbe)); n.userData.balken = true;
    if (achse === 0) { n.rotation.z = Math.asin(d[1] / lang); n.rotation.y = -Math.atan2(d[2], d[0]); } else if (achse === 2) { n.rotation.x = -Math.asin(d[1] / lang); n.rotation.y = Math.atan2(d[0], d[2]); }
  }
  const reihen = [0, 1, 2].map(() => lagen(w, hoch, .25));
  const wand = (seite: 0 | -1 | 1, von: number, bis: number, u: number, o: number) => {
    if (bis - von < .01 || o - u < .01) return;
    const flucht = seite ? seite * breit / 2 + mx : -tief / 2, farbe = (y: number) => ton(b, h.nass && y < h.nass ? 0x7c7468 : [0xb9a68e, 0xa89a88, 0xc4a988, 0x9d8b74][Math.floor(w() * 4)]!, .5);
    if (h.stehend || h.linksStehend && seite < 0) { const g = lagen(w, bis - von, .2); for (let i = 1; i < g.length; i++) wandbohle(b, w, seite, flucht, von + (g[i - 1]! + g[i]!) / 2, (u + o) / 2, g[i]! - g[i - 1]! - ruhig * (.003 + .008 * w()), o - u, farbe(9)); return; }
    // Lagen auf durchgehenden Höhen, damit die Fugen neben und unter dem Fenster fluchten; lange Bretter sind gestoßen.
    const g = reihen[seite + 1]!;
    for (let i = 1; i < g.length; i++) {
      const s = Math.max(u, g[i - 1]!), e = Math.min(o, g[i]!); if (e - s < .012) continue;
      const stoss = bis - von > 1.7 && w() < .6 ? [von, von + (bis - von) * (.25 + .5 * w()), bis] : [von, bis];
      for (let k = 1; k < stoss.length; k++) wandbohle(b, w, seite, flucht, (stoss[k - 1]! + stoss[k]!) / 2, (s + e) / 2, stoss[k]! - stoss[k - 1]! - .003 * ruhig, e - s - ruhig * (.003 + .006 * w()), farbe(g[i - 1]!));
    }
  };
  const [tv, tb, th] = h.tor ?? [links, links, 0], ganz = grund / 2 + D / 2, linksaus = -ganz - anbau;
  // Außen sitzt eine zweite Lage auf den Fugen: Man sieht in dunkles Holz statt ins Nichts.
  const deck = (x: number, y: number, z: number, bx: number, hy: number, tz: number) => { b.kasten(b.holz, x, y, z, bx, hy, tz, 0, h.ruhig ? 0x5e4e3c : 0x4a3d30); };
  yield; for (const [von, bis, u, o] of [[linksaus, tv, 0, hoch], [tv, tb, th, hoch], [tb, links, 0, hoch], [rechts, ganz, 0, hoch], [links, rechts, 0, unten], [links, rechts, oben, hoch]] as const) if (bis - von > .01 && o - u > .01) deck((von + bis) / 2, (u + o) / 2, -tief / 2 - .02, bis - von, o - u, .02);
  yield; for (const s of [-1, 1]) deck(s * (breit / 2 + .02) + mx, hoch / 2, 0, .02, hoch, tief);
  yield; for (const [von, bis, u, o] of [[linksaus, tv, 0, hoch], [tv, tb, th, hoch], [tb, links, 0, hoch], [rechts, ganz, 0, hoch], [links, rechts, 0, unten], [links, rechts, oben, hoch]] as const) wand(0, von, bis, u, o);
  yield; for (const s of [-1, 1] as const) wand(s, -tief / 2 + D / 2, tief / 2, 0, hoch);
  // Ständer in den Ecken; im Stadel auch vor der Wand, mit Kopfband.
  yield; for (const s of [-1, 1]) b.kasten(b.holz, s * (breit / 2 - .12) + mx, hoch / 2, -tief / 2 + .12, .12, hoch, .12, .005, 0x9a856d);
  yield; for (const x of h.staender ?? []) {
    b.kasten(b.holz, x, hoch / 2, -tief / 2 + .13, .15, hoch, .14, .006, ton(b, 0x9a856d));
    for (const s of [-1, 1]) if (Math.abs(x + s * .36) + .4 < breit / 2) b.kasten(b.holz, x + s * .36, hoch - .5, -tief / 2 + .125, 1.02, .11, .1, .004, 0x8d7861).rotation.z = -s * .8;
  }
  yield; if (h.tor) for (const x of [tv, tb]) b.kasten(b.holz, x, th / 2, -tief / 2, .1, th, D + .05, .005, 0x9a856d);
  yield; if (h.tor) b.kasten(b.holz, (tv + tb) / 2, th + .05, -tief / 2, tb - tv + .1, .1, D + .05, .005, 0x9a856d);
  yield* rahmenschritte(b, tief, fenster, h.bekleidung);
}

type AnWand = (tu: () => void) => void;
/** Jeder Raum gibt nach jedem Stück ab, damit das Spiel zwischen zwei Möbeln weiterläuft. */
type Raumbau = (b: Stubenbau, rechts: AnWand, o: { hinten: AnWand; links: AnWand; spindOffen?: boolean }) => Generator<void, Platz[]>;
/** D1762: Räume mit Bretterwänden; alle anderen haben Täfer und Putz. Jeder Ort bekommt sein eigenes Holz. */
const HUELLE: Record<string, Bretterhuelle> = {
  'steinbruch-wart': { ton: 0xcdb89a }, almhuette: { ton: 0xf4e0c4, dielen: true }, 'unterstand-mitte': { ton: 0xbdb8ac }, 'remise-am-steig': { ton: 0xe6be92, bekleidung: true, anbau: ANSICHT['remise-am-steig']!.anbau, linksStehend: true, ruhig: .2, balken: [
    // Strebe von der Rückwand schräg zum Ständer am Tor, daran ein Zangenholz quer, Wechsel dazwischen, Ständer vor der Rückwand und am Tor.
    [[-2.07, 2.405, -1.62], [-1.36, 1.645, 1], .12, .15, 0x74604a], [[-1.62, 2.08, -.24], [2.02, 2.235, -.24], .14, .15, 0x7a6450],
    [[-1.02, 2.2, -.12], [-1.02, 2.26, -1.52], .08, .09], [[.06, 2.22, -.12], [.06, 2.27, -1.52], .08, .09], [[1.1, 2.24, -.12], [1.1, 2.28, -1.52], .08, .09],
    [[-1.66, 0, -1.55], [-1.66, 2.3, -1.55], .145, .1], [[-1.43, 0, 1], [-1.43, 2.4, 1], .14, .1, 0x4c4a46]] },
  'schuppen-nordufer': { ton: 0xb4b5ae, nass: .8 }, 'feldscheune-waldrand': { ton: 0xf0dcc0, stehend: true, staender: [-1.55, 2.3] },
  'heustadel-graben': { ton: 0xf0dab8, stehend: true, staender: [-1.2, .62, 2.3] }, 'stadel-hangweg': { ton: 0xdcd0bc, stehend: true, staender: [-2.9, .62, 2.3], tor: TOR['stadel-hangweg'] },
};
/** `rechts` baut an der rechten Wand: x läuft vom Fenster nach vorn, z zeigt in den Raum. `links`: x läuft von vorn zum Fenster, 0 in Raummitte. `hinten`: x wie im Raum. */
export const RAEUME: Record<string, Raumbau> = {
  /** „Bis zur Kante da vorn ist es mein Revier.“ Karte mit rotem Strich, Fernglas am Fenster, Rehkronen, alles griffbereit. */
  'dorf-foerster': function* (b, rechts, { hinten }) {
    hinten(() => lichtbild(b, .2, 1.62, .26, .18, [.35, .2, .5]));
    yield; const tisch = 2 * KISTE + .056;
    yield; stelle(b, [.98, 0, -1.72], 0, () => tuerblatt(b, tisch, 1.72, .72));
    yield; laterne(b, .6, tisch, -1.72); yield; fernglas(b, 1.12, tisch, -1.56, .5); buecher(b, 1.5, tisch, -1.78, [0x4a5a45, 0x6b4a35, 0x8a7d62], .2);
    yield; stelle(b, [.86, 0, -.72], .3, () => kabeltrommel(b)); yield; stiefel(b, 1.575, -1.12, -.5);
    yield; scheibenflicken(b, -1, 1, ['PA4187', 'HE2059', 'LA7312', 'PE845']); yield* pritsche(b, 2.12, -1.05, { farbe: 0x8d9a7c, saat: 1 });
    yield; rechts(() => { haken(b, -.75, .1, 1.72, 3); mantel(b, -.28, 1.72, .92, 0x6a7356); seil(b, .06, 1.72, .11); karte(b, .6, 1.34); gehoern(b, .36, 1.78, 1.1); gehoern(b, .62, 1.8, 1.25); gehoern(b, .9, 1.78, 1); });
    return [['kiste', .42, 0, -1.72], ['kiste', .42, KISTE, -1.72, .06], ['kiste', 1.31, 0, -1.72], ['kiste', 1.31, KISTE, -1.72, -.05]];
  },
  /** Sie zählt nachts die Tiere und schreibt jeden Morgen eine andere Zahl an die Wand. Sie kocht Sud: Ofen, Topf, Kräuter, Gläser. */
  'dorf-alte': function* (b, rechts, { hinten }) {
    hinten(() => { nagel(b, 1.35, 2.2); aushang(b, .14, 1.55, .2, .26, 'zeichnung', 12, .05); }); yield; rechts(() => nagel(b, -1.5 + RAUM.stube.t * .18, 2.2));
    yield; kommode(b, .88, -1.88); yield; radkappe(b, .62, .8, -1.82, 0x7b8a4a); yield; for (const [i, f] of [0x6a4a2c, 0x74762f, 0x5a2f2a].entries()) glas(b, .96 + i * .12, .8, -1.94 + i % 2 * .07, f);
    yield; flaschenofen(b, 2.18, -.92); yield; topf(b, 2.12, .741, -.88);
    yield; stelle(b, [.8, 0, -.78], .7, () => kabeltrommel(b)); yield* pritsche(b, 2.12, .72, { farbe: 0xc7aab6, saat: 2 });
    yield; schnur(b, [[1.35, 2.2, -2.1], [1.9, 2.13, -1.8], [2.52, 2.2, -1.5]]);
    yield; for (const [i, f] of [0x6f7446, 0x7d6a45, 0x5c6a3f, 0x84703f].entries()) { const u = i / 3; kraeuter(b, 1.5 + u * .85, 2.2 - .05 * Math.sin(Math.PI * (.15 + .7 * u)), -2.0 + u * .5, f); }
    yield; rechts(() => { wandbrett(b, .5, 1.8, .86); for (const [i, f] of [0x7a4a2a, 0x59602f, 0x8a6a3a, 0x4a3527, 0x6f7a3c, 0x8a4a35].entries()) glas(b, .18 + i * .125, 1.8, .11, f);
      striche(b, .2, 1.52, [23, 25, 19, 24, 21]); });
    return [];
  },
  /** „Bloß nach dem Wetter“: Fernglas am Fenster, Angeln und Netz an der Wand, Stiefel bereit, im Autositz schaut er dem Wasser zu. */
  'dorf-bursche': function* (b, rechts, { hinten }) {
    hinten(() => lichtbild(b, .12, 1.6, .26, .18, [.05, .3, .45], -.05));
    yield; const tisch = 2 * KISTE + .012;
    yield; schildplatte(b, 1.42, tisch, -1.72); yield; fernglas(b, 1.36, tisch + .003, -1.64, -.4); flasche(b, 1.56, tisch + .003, -1.82);
    yield; stelle(b, [.74, 0, -1.2], 2.2, () => autositz(b)); yield; stiefel(b, 1.22, -1.05, .5); yield; kanister(b, 1.98, 0, -1.98, .1, 0x7a3c30);
    yield; palettenbett(b, 2.085, -.56, { farbe: 0x5f7486, muster: 1, quer: true, saat: 3, flicken: [[.62, .42, .13, 0x6d5a42]] }); yield; scheibenflicken(b, 1, -1, ['A2075', 'EL931', 'UE4408', 'HA712']);
    yield; rechts(() => { angeln(b, .1, 2.12, 2); netz(b, -.05, 1.84, 1, .62); laufrad(b, .82, 1.45); });
    return [['kiste', 1.42, 0, -1.72], ['kiste', 1.42, KISTE, -1.72, .08]];
  },
  /** Trägt Wasser vom Bach herauf: Eimer, Kanister, Flaschen, Wanne und die Schultertrage. Wäsche trocknet am Fenster. */
  'dorf-magd': function* (b, rechts, { hinten }) {
    hinten(() => { nagel(b, 1.45, 2.12); aushang(b, .12, 1.5, .21, .28, 'zeichnung', 7, -.04); }); yield; rechts(() => nagel(b, -.7 + RAUM.stube.t * .18, 2.08));
    yield; wandbrett(b, .94, .84, 1.3); for (const o of b.gruppe.children.slice(-5)) o.position.z -= 2.14;
    yield; for (let i = 0; i < 7; i++) flasche(b, .46 + i * .12, .84, -1.966);
    yield; wanne(b, 1.6, -1.56); yield; kanister(b, .64, 0, -1.92, .1, 0x46607a); yield; kanister(b, 1.02, 0, -1.94, -.1, 0xb0a890);
    yield; palettenbett(b, 2.085, -.24, { farbe: 0x8a6a58, muster: 1, quer: true, saat: 4, abnutzung: .4 }); yield; leine(b, [1.45, 2.12, -2.12], [2.52, 2.08, -.7], [[.22, .34, .5, 0xb3aa98], [.52, .3, .42, 0x8f9aa0], [.8, .32, .62, 0xa58a74]]);
    yield; rechts(() => { trage(b, .62, 1.72); kennzeichen(b, .6, 1.17, .0045, 'PAHU21', .01); });
    return [['eimer', .6, 0, -.86, .4], ['eimer', .96, 0, -1.14, 1.9]];
  },
  /** „Tor zu.“ Schlüssel, Werkzeug und Saatgut gehören ihr, und sie weiß von jedem Stück, wo es ist. Der Tisch kommt aus einem Büro. */
  'hof-tremmel': function* (b, rechts, { hinten }) {
    hinten(() => { aushang(b, .16, 1.56, .24, .36, 'kalender', 23, .015); aushang(b, -.16, 1.46, .15, .2, 'zettel', 24, -.06); });
    yield; buerotisch(b, 1.1, -1.76); yield; laterne(b, .58, .74, -1.8); buecher(b, 1.055, .742, -1.7, [0x3a3f4a, 0x5a3a30, 0x4b4a38], .1);
    yield; sack(b, .8, .1, -.92, 0x9a8a68, .1); yield; sack(b, .78, .29, -.94, 0x85785c, -.12); yield; sack(b, .82, .47, -.9, 0xa39372, .2);
    // Regal längs der rechten Wand: Gläser mit Saatgut, Rechnungsbücher, Konserven.
    yield; for (const [i, f] of [0x8a6a3a, 0x59602f, 0xa08a5a, 0x6a4a2c, 0x7a7a4a].entries()) glas(b, 2.38, REGAL[4]!, -.26 + i * .13, f);
    yield; for (const [i, f] of [0x4a3a30, 0x2f3b45, 0x5b5a3c].entries()) buecher(b, 2.33, REGAL[3]! + .002, -.2 + i * .3, [f, 0x6f6450, f], 1.4);
    yield; for (let i = 0; i < 7; i++) if (i !== 3) dose(b, 2.38, REGAL[2]!, -.26 + i * .11, i % 2 ? 0x7a3c30 : 0x4a6048);
    yield; for (const s of [-.16, .22]) topf(b, 2.33, REGAL[1]!, .12 + s, s < 0 ? 0x8a8f8a : 0x5f4a3a); yield; topf(b, 2.33, REGAL[5]! + .003, .3, 0x7d6a50);
    yield; scheibenflicken(b, 1, 1, ['HEL902', 'PA7741', 'E5180', 'LA338']);
    yield; rechts(() => { schluesselbrett(b, -.42, 1.6); haken(b, -.05, .2, 1.78, 2); mantel(b, .08, 1.78, .95, 0x6f5744); });
    return [['werkzeugkasten', 1.5, .74, -1.76, -.15], ['saege', .86, .74, -1.5, 1.4], ['regal', 2.38, 0, .12, -Math.PI / 2]];
  },
  /** Kommt jeden Morgen und geht seine Runde; er wohnt hier nicht. Vier Helme für vier Mann, die Sonntagsjacke, Brotzeit ohne Dose. Seil und Eisen liegen im Stollen. */
  'steinbruch-wart': function* (b, _, { hinten }) {
    stelle(b, [-.95, 0, -1.26], 0, () => brettertisch(b, .92, .56)); yield; brotzeit(b, -.92, .74, -1.16);
    yield; const ab = b.gruppe.children.length; yield; laterne(b, .74, KISTE, -1.24); yield; weich(b, ab, .74, KISTE, -1.24, .15);
    yield; for (const [i, [x, r]] of [[.48, .05], [.68, .036], [.98, .044]].entries()) stein(b, x!, 1.05, -1.565, r!, [0x8b8a83, 0xa09b8d, 0x77756d][i]!, i * 1.3);
    yield; hinten(() => {
      wandbrett(b, -.8, 1.92, 1.14); for (const [i, f] of [0xc9b04a, 0xb8b4a6, 0xc9b04a, 0xa8603a].entries()) helm(b, -1.2 + i * .27, 1.92, .168, f, (i - 1.5) * .12);
      haken(b, -1.36, -.36, 1.68, 4); mantel(b, -.985, 1.68, .86, 0x4a5568); aushang(b, -.5, 1.4, .24, .36, 'kalender', 31, -.03); lehne(b, -.38, .22, .93, () => geraet(b, 'stock')); lehne(b, 1.4, .34, 1.45, () => geraet(b, 'schaufel'));
    });
    return [['kiste', .84, 0, -1.24]];
  },
  /** Der Ofen zieht, das Holz ist trocken gestapelt, sechs Tassen im Regal. Seit Jahren bewirtschaftet sie keiner: aufgeräumt, nichts liegt herum. */
  almhuette: function* (b, _, { hinten, links }) {
    kachelofen(b, -1.92, -1.5, 2.19); yield; scheitholz(b, -1.28, -1.96, 1.3, 8);
    yield; stelle(b, [1.02, 0, -1.32], 0, () => brettertisch(b, 1.4, .74)); yield; stelle(b, [1.02, 0, -.66], 0, () => holzbank(b, 1.3)); buecher(b, .78, .74, -1.3, [0x5a3a30], .3); yield; glas(b, 1.12, .74, -1.42, 0x8a6a3a);
    yield; stelle(b, [-1.45, 0, .22], 0, () => liege(b, { farbe: 0x7a4a3c, muster: 0 }, 'frei'));
    yield; hinten(() => {
      wandbrett(b, -.62, 1.3, 1.06); for (let i = 0; i < 6; i++) tasse(b, -1.03 + i * .16, 1.3, .11, [0xd0c8b3, 0x5f7486, 0xd0c8b3, 0x9a4a3a, 0xd0c8b3, 0x7b8a5a][i]!, .6 + (i % 3) * .4, { mass: [1, .92, 1.1, 1, .88, 1.05][i], henkel: i !== 4 });
      wandbrett(b, -.62, 1.68, 1.06); topf(b, -.94, 1.68, .115, 0x7d8a8f); topf(b, -.62, 1.68, .115, 0x8a5a48); for (const [i, f] of [0x6a4a2c, 0x59602f].entries()) glas(b, -.36 + i * .13, 1.68, .11, f);
      lichtbild(b, .09, 1.74, .2, .15, [.1, .25, .4]); aushang(b, .08, 1.36, .16, .22, 'zettel', 44, .03);
    });
    yield; links(() => { haken(b, .42, .86, 1.72, 2); seil(b, .75, 1.72, .12); });
    return [];
  },
  /** Wo früher Stühle waren, stehen Pritschen in zwei Reihen, eine ist frei. Wer Wache hat, dessen Decke liegt noch, wie er aufgestanden ist. */
  'terrasse-saal': function* (b, _, { hinten }) {
    haengelaterne(b, -.707, 1.847, .78, 2.797, 1.8, { farbe: 0xffbd80, mass: 1.25, glut: .5, klar: true });
    yield; hinten(() => {
      aushang(b, -1.485, 1.8, 1.31, 1.09, 'gelaende', 7, 0, true); abzug(b, -.295, 2.005, .385, .3, [.05, .1, .6], -.035); abzug(b, -.533, 1.702, .385, .28, [.4, .12, .5], .045);
      gardinenstange(b, .02, 1.36, 2.335, .1);
    });
    yield; stelle(b, [WINDFANG.x, 0, 0], Math.PI / 2, () => haken(b, -2.19, -1.465, 1.86, 4, { gross: true, farbe: 0x3c2a1a }));
    // Bett: Kopf an der Wand, Fuß zum Gang. Links Fuß bei +x, rechts um 180° gedreht.
    yield; const L = -1.575, R = 1.235, bett = [[L, -1.235], [L, -.245], [L, 1], [R, -1.47], [R, -.2], [R, 1.2]] as const, um = (i: number) => i > 2 ? Math.PI : 0;
    // Kein Satz: Die Betten an der Rückwand sind höher als die vorderen.
    yield; const hoch = [1.16, 1.07, 1, 1.16, 1.05, 1] as const;
    yield; const lege = (name: string, i: number, x: number, y: number, z: number, dreh: number, farbe: number, wie: Tuchwahl): Platz => { const s = i > 2 ? -1 : 1; return [name, bett[i]![0] + s * x, y + .483 * (hoch[i]! - 1), bett[i]![1] + s * z, um(i) + dreh, farbe, { grob: 3, ...wie }]; };
    return [
      ...bett.map(([x, z], i): Platz => ['raum/pritsche', x, .006, z, um(i), undefined, { mass: [1, hoch[i]!, 1] }]),
      lege('tuch/decke-wirr', 0, 0, .032, 0, 0, 0x4a3c36, { muster: 2, streif: 0x5a221c, tief: -1 }), lege('tuch/decke-wirr', 1, 0, .032, 0, 0, 0x33322a, {}),
      lege('tuch/decke-hang', 2, 0, .032, -.004, -.012, 0x645644, { mass: [1, 1, .985], muster: 1, streif: 0x5c221c, flicken: 0x4a4740 }),
      lege('tuch/decke-wirr', 3, 0, .032, 0, 0, 0x4a4642, {}), lege('tuch/decke-wirr', 4, 0, .032, 0, 0, 0x35313a, { muster: 2, streif: 0x7a2a26, tief: -1 }),
      lege('tuch/gefaltet', 5, .29, .487, -.08, .04, 0x3a342b, { muster: 1, streif: 0x5c221c }),
      lege('tuch/kissen', 0, -.42, .54, .03, .12, 0x9c8c72, { gewebe: 'leinen' }), lege('tuch/kissen', 1, -.46, .53, .06, -.1, 0x978669, { gewebe: 'leinen' }), lege('tuch/kissen', 2, -.66, .494, 0, .06, 0x8a7a64, { gewebe: 'leinen' }),
      lege('tuch/kissen', 3, .56, .497, -.02, 1.4, 0x958467, { gewebe: 'leinen' }), lege('tuch/kissen', 4, -.66, .487, 0, -.08, 0x6e6050, { gewebe: 'leinen' }),
      ['raum/stuhl', -.03, 0, -1.82, -.06], ['raum/hocker', -.495, .003, -1.875], ['raum/leiterstuhl', -.48, .498, -1.845],
      ['raum/stiefel', -1.44, 0, 1.895, -.45], ['raum/stiefel', -1.42, 0, 1.612, -.3],
      ...([[2.0975, 0x1b190f, 0x22232b], [1.9125, 0x16171f, 0x4d3a22], [1.7275, 0x2d1a0e, 0x2d1a0e]] as const).map(([z, farbe, flicken], i): Platz => ['tuch/mantel', WINDFANG.x + .108, [1.87, 1.865, 1.82][i]!, z, Math.PI / 2, farbe, { grob: 3, flicken, mass: [1.05, [.87, .835, .80][i]!, .75] }]),
      ['tuch/vorhang', 1.15, 2.33, -2.03, 0, 0x5f5138, { gewebe: 'leinen', flicken: 0x5e2c22 }],
    ];
  },
  /** Halb ausgeräumt: Von drei Werkzeugen ist nur der Umriss da. Stroh hereingetragen, die Tür ausgehängt und angelehnt. */
  'unterstand-mitte': function* (b, _, { hinten, links }) {
    yield* heuhaufen(b, -1.22, -.5, .92, .78, .44, [-2.03, 2.03, -1.5, 1.5], { mulde: [-1.12, -.4, .42, .28, .2], farbe: 0xa8925c, halme: 5000 }); streu(b, [-1.7, .9, -1.2, .7], 260);
    yield; hinten(() => { flicken(b, -1.36, 1.42, .56, .15, .05, 'brett'); flicken(b, -.92, 1.2, .32, .26, -.06, 'blech'); lehne(b, -.27, .36, 1.9, () => brettertuer(b, .85, 1.9, 0xa8987f), .02); });
    yield; links(() => { umriss(b, 1.12, 1.62, 'saege'); umriss(b, .66, 1.6, 'beil'); umriss(b, .3, 1.62, 'sichel'); });
    yield; stelle(b, [.6, 0, -.92], .3, () => schubkarre(b)); yield; haengelaterne(b, -1.42, 1.62, -1.17, 2.24, .5);
    return [];
  },
  /** Schlitten ohne Kufen, Feuerstelle aus Ziegeln mit erkalteter Kohle (Flo, 31.12.2026), der Besen daneben. Fünferbündel an der Wand, im letzten vier. Maße und Orte aus dem Zielbild `docs/bilder/zielbild/raum-remise-am-steig.jpg`. */
  'remise-am-steig': function* (b, _, { hinten, links }) {
    haengelaterne(b, -1.2, 1.425, -.13, 2.02, 1.15, { farbe: 0xffbd80, mass: 1.25, glut: .3 }); yield; balkenhaken(b, -1.965, 2.194, -1.2);
    yield; hinten(() => {
      striche(b, -.79, 1.54, [19], 0xd8d2c4, 1.12); aushang(b, -1.39, 1.405, .36, .52, 'fetzen', 67, .03, true); aushang(b, -1.33, 1.56, .2, .24, 'fetzen', 72, -.12, true, .014);
      lehne(b, -1.1, .31, 1.94, () => reisigbesen(b), -.125); lehne(b, -.66, .3, 1.418, () => haue(b), .12);
    });
    yield; links(() => {
      wandbrett(b, .71, 1.775, 1.42); kessel(b, .92, 1.775, .12, Math.PI); tasse(b, 1.3, 1.775, .14, 0x867a68, 2.6, { mass: 1.5, hoch: 1.35 }); kraeuter(b, 1.21, 1.745, .15, 0x6f6236, .5);
      wandhaken(b, .86, 1.67, .17); wandhaken(b, 1.02, 2.2, .13);
    });
    yield; streu(b, [-1.95, -1.0, .15, 1.05], 70, 0x8a7446); streu(b, [-1.0, 1.4, -1.6, -1.2], 90, 0x8a7446); streu(b, [-.1, .9, -.7, .5], 26, 0x7a6640);
    return [['raum/feuerstelle', -.62, 0, -.15, .03], ['raum/fass', .35, 0, -1.29, .2], ['raum/schlitten', -1.926, 0, -.564, -.175], ['tuch/schlitten', -1.918, .013, -.564, -.175, 0x4c463d, { grob: 3 }], ['tuch/lappen', -1.955, 2.137, -1.19, .15, 0x6f6149, { mass: [1, .96, 1] }]];
  },

  /** Der Kahn mit dem Spind darunter bleibt, wie ihn der Spielstand braucht (D941). Pinsel im Eimer, der Deckel liegt daneben. Die unteren Bretter sind nass. */
  'schuppen-nordufer': function* (b, _, { hinten, links, spindOffen }) {
    b.teil(lack(b, 0xffffff, .9), norduferboot(spindOffen ?? false), 0, 0, 0).name = 'Kahn';
    yield; eimerpech(b, .44, KISTE, .3, { pinsel: true }); yield; farbdeckel(b, .84, KISTE, .3);
    yield; hinten(() => { lehne(b, -1.62, .3, 2.12, () => geraet(b, 'ruder')); lehne(b, -1.38, .34, 2.12, () => geraet(b, 'ruder'), .03); netz(b, -.55, 2.02, 1.2, .62); });
    yield; links(() => { angeln(b, .6, 1.95, 2); flicken(b, .5, 1.3, .4, .3, .06, 'blech'); }); yield; haengelaterne(b, -1.25, 1.6, -.27, 2.24, .5);
    return [['kiste', .64, 0, .3], ['eimer', .44, KISTE, .3, .5]];
  },
  /** Der Ofen ist noch lau, Holz liegt daneben: Wer geht, legt nach. Die Stellhebel führen zu Weichen, die keiner mehr stellt. */
  blockstelle: function* (b, _, { hinten }) {
    stelle(b, [.32, 0, -1.22], 0, () => hebelbank(b, 5)); yield; flaschenofen(b, -1.6, -.92, -2.06, .3); yield; topf(b, -1.54, .741, -.86, 0x5f7486);
    yield; scheitholz(b, -1.3, -1.44, .9, 4, .32, { fehlt: 3 }); yield; stelle(b, [-1.86, 0, .02], Math.PI / 2, () => holzbank(b, .9)); yield; haengelaterne(b, -.38, 1.66, -1.17, 2.24, .5);
    yield; hinten(() => { gleistafel(b, -1.08, 1.56); aushang(b, -.42, 1.42, .2, .27, 'zettel', 61, -.03); aushang(b, .06, 1.6, .24, .36, 'kalender', 63, .02); });
    return [['eimer', -1.22, 0, -.62, .6]];
  },
  /** Ins Türblatt ist ein Pfeil geritzt, daneben steht: heim. Pressheu, Milchkannen und Gerät für die Wiese vor dem Tor. */
  'feldscheune-waldrand': function* (b, _, { hinten }) {
    pressheu(b, -2.6, -1.72); yield; faltdecke(b, tuch(b, 0x7a4a3c, 'wollkoeper', 2.2, 2), -2.56, .681, -1.75, .5, .36, 3);
    yield; kanne(b, -1.5, -2.16, .4); yield; kanne(b, -1.68, -1.8, 2); yield; haengelaterne(b, -.98, 1.78, -.92, 3.44, 2); yield; radkappe(b, .9, KISTE, -1.9, 0x8a5a3a); flasche(b, 1.24, KISTE, -1.92); streu(b, [-3, 1.4, -2.4, 1.2], 330);
    yield; hinten(() => {
      stelle(b, [-.6, .012, .016], 0, () => brettertuer(b, .95, 2, 0xa8957a, true));
      for (const s of [-1, 1]) b.kasten(b.holz, -.6 + s * .53, 1.02, .025, .1, 2.04, .05, .004, 0x8d7861); b.kasten(b.holz, -.6, 2.09, .025, 1.18, .1, .05, .004, 0x8d7861);
      lehne(b, .33, .42, 1.62, () => geraet(b, 'rechen')); lehne(b, -1.3, .4, 1.7, () => geraet(b, 'gabel')); sense(b, -2.6, 1.85); flicken(b, -1.86, 1.62, .4, .5, .04, 'blech'); flicken(b, 2.75, 1.5, .17, .95, .05, 'brett');
    });
    return [['kiste', 1.02, 0, -1.9]];
  },
  /** Das Heu vom Vorjahr ist noch drin, fast bis unter die Balken. Gabel, Rechen und Sense hängen, wo man sie im Sommer wieder braucht. */
  'heustadel-graben': function* (b, _, { hinten }) {
    yield* heuhaufen(b, -2.6, -1.8, 2.2, 1.95, 2, [-3.43, 3.43, -2.53, 2], { farbe: 0x94814e, halme: 7000 }); yield* heuhaufen(b, 2.05, -1.85, 1.4, .95, .95, [-3.4, 3.3, -2.53, 2], { farbe: 0x8d7c50, halme: 2500 });
    yield; haengelaterne(b, .18, 1.72, -.92, 3.44, 1.7); streu(b, [-1, 1.6, -2.3, 1.3], 420, 0xa48f58);
    yield; hinten(() => { flicken(b, 2.75, 1.75, .18, 1, -.05, 'brett'); flicken(b, 2.8, .95, .42, .34, .04, 'blech'); sense(b, -.55, 1.8); lehne(b, .39, .42, 1.7, () => geraet(b, 'gabel')); lehne(b, -.06, .46, 1.62, () => geraet(b, 'rechen')); });
    return [];
  },
  /** Das Tor zum Hang steht offen, zur Seite geschoben. Im Heu ist eine Mulde, so lang wie ein Mensch. */
  'stadel-hangweg': function* (b, _, { hinten }) {
    yield* heuhaufen(b, .3, -1.2, 1.55, 1.1, .82, [-3.43, 3.43, -2.5, 2], { mulde: [.18, -1.02, .74, .34, .4], farbe: 0x968553, halme: 6800 }); streu(b, [-2.6, 1.5, -2.5, 1.2], 520);
    yield; kanne(b, -3.05, -2.2, .3); yield; kanne(b, -2.98, -1.82, 1.6); yield; haengelaterne(b, -.42, 1.86, -.92, 3.44, .8);
    yield; hinten(() => {
      flicken(b, 2.72, 1.5, .42, .5, -.04, 'blech'); flicken(b, -3.2, 1.6, .18, 1.1, .02, 'brett');
      stelle(b, [-.23, .03, .05], 0, () => brettertuer(b, 1.52, 2.2, 0xa8987f)); b.kasten(b.eisen, -1.06, 2.34, .018, 3.2, .05, .036, .003);
      for (const x of [-.8, .34]) { b.kasten(b.eisen, x, 2.24, .073, .05, .3, .016, .002); b.walze(b.eisen, x, 2.34, .05, .045, .045, .026, 18).rotation.x = Math.PI / 2; }
    });
    // Hinter dem Tor steht dasselbe Tal wie im Fenster; das Bild legt `Stubenmoebel.tsx` auf.
    yield; const [von, bis, hoch] = TOR['stadel-hangweg']!, tal = b.teil(new THREE.MeshBasicMaterial(), new THREE.PlaneGeometry(bis - von, hoch), (von + bis) / 2, hoch / 2, -2.8); yield; tal.castShadow = false; yield; tal.userData.draussen = 1;
    return [];
  },
};

/** Wie weit der Raum heruntergekommen ist: 1 = üblich. Wer Ordnung hält, putzt auch. */
const ZUSTAND: Record<string, number> = { almhuette: .7, 'hof-tremmel': .75, 'dorf-magd': .8, 'unterstand-mitte': 1.15, 'schuppen-nordufer': 1.15 };
/** Bretterscans aus `haus6/holz` für Boden, Wand und Möbel: 0 grau, 2 braun, 4 alter grüner Anstrich. */
const BRETTER: Record<string, [number, number, number]> = {
  'dorf-foerster': [0, 4, 2], 'dorf-alte': [0, 2, 0], 'dorf-bursche': [2, 0, 0], 'dorf-magd': [0, 4, 0], 'hof-tremmel': [2, 2, 2], 'terrasse-saal': [2, 2, 2], blockstelle: [2, 4, 0],
  'steinbruch-wart': [0, 0, 2], almhuette: [2, 2, 2], 'unterstand-mitte': [0, 0, 0], 'remise-am-steig': [0, 2, 0], 'schuppen-nordufer': [0, 0, 2], 'feldscheune-waldrand': [0, 2, 0], 'heustadel-graben': [0, 0, 2], 'stadel-hangweg': [0, 0, 0],
};
/** Hier ist der Putz bis auf die Ziegel ab (`haus6/bruch`); in den anderen Stuben ist er nur alt. */
const BRUCHPUTZ = new Set(['blockstelle', 'dorf-bursche', 'dorf-magd']);
/** Standort der Person in den fünf Stuben, wie `baueStube`; dort bleibt der Boden eben. */
const PERSON: Partial<Record<InnenArt, [number, number]>> = { stube: [RAUM.stube.b * .12, -RAUM.stube.t * .05] };

/** `spindOffen` nur im Schuppen am Nordufer. */
export function baueEinrichtung(...a: Parameters<typeof einrichtungsschritte>): Einrichtung {
  const schritte = einrichtungsschritte(...a); let r = schritte.next(); while (!r.done) r = schritte.next(); return r.value;
}
/** Derselbe Bau mit Pausen, damit das Spiel draußen weiterläuft, während der Raum vor der Tür entsteht. */
export function* einrichtungsschritte(art: InnenArt, id: string, fenster: { mitte: [number, number, number]; breite: number; hoehe: number }, spindOffen?: boolean): Generator<Stubenbau, Einrichtung> {
  fenster = ANSICHT[id]?.fenster ?? fenster;
  const saat = 1745 + id.length * 31 + id.charCodeAt(id.length - 1), bau = new Stubenbau(saat), { b, t } = RAUM[art], h = ANSICHT[id]?.hoch ?? RAUM[art].h;
  for (const _ of HUELLE[id] ? bretterraum(bau, art, fenster, HUELLE[id]) : wohnraum(bau, art, fenster, WOHNHUELLE[id])) yield bau;
  for (const o of bau.gruppe.children) o.userData.schale = o.position.y < .02 ? 'boden' : 'wand';
  if (BRUCHPUTZ.has(id)) bau.putz.userData.bruch = true;
  if (WOHNHUELLE[id]) bau.putz.userData.glatt = true;
  yield bau;
  const stellen = RAEUME[id]!(bau, tu => stelle(bau, [b / 2 - .06, 0, -t * .18], -Math.PI / 2, tu), {
    hinten: tu => stelle(bau, [0, 0, -t / 2 + .06], 0, tu), links: tu => stelle(bau, [-b / 2 - (HUELLE[id]?.anbau ?? 0) + .06, 0, 0], Math.PI / 2, tu), spindOffen });
  let platz = stellen.next(); while (!platz.done) { yield bau; platz = stellen.next(); }
  const plaetze = platz.value;
  yield bau;
  kehricht(bau, b, t, id === 'almhuette' || id === 'remise-am-steig' || art === 'stadel' ? 45 : Math.round(150 * (ZUSTAND[id] ?? 1)), [0x6b5a42, 0x8a744e, 0x4f4030, 0x9a8a68, 0x5f5a40]);
  for (const o of bau.gruppe.children) if (o instanceof THREE.Mesh && (o.material === bau.stoff || o.material.userData.gewebe)) fadenlauf(o.geometry);
  naegel(bau, bau.gruppe.userData.naegel ?? [], saat);
  yield bau;
  // Jedes Holzteil bekommt sein eigenes Brett; Dielen, Wände und Möbel eines Raums aus denselben ein, zwei Sorten.
  verlegeBretter(bau, saat, BRETTER[id] ?? [2, 2, 2]);
  const feld = verzugsfeld(saat, [b, t, h], PERSON[art]), stark = ZUSTAND[id] ?? 1;
  yield bau;
  for (const arbeit of [verzugsschritte(bau, feld, saat), nagelschritte(bau), scheibenschritte(saat, stark)]) for (const _ of arbeit) yield bau;
  // Blinde Scheibe 4 mm vor dem hellen Himmel; der Rahmen deckt ihren Rand.
  const [fx, fy, fz] = fenster.mitte, fensterstand = neigung(feld, fx, fy, fz);
  const schmutz = bau.teil(new THREE.MeshBasicMaterial({ map: schmutzscheibe(saat, stark), transparent: true, depthWrite: false, toneMapped: false }), new THREE.PlaneGeometry(fenster.breite + .02, fenster.hoehe + .02).translate(fx, fy, fz - .016).applyMatrix4(fensterstand), 0, 0, 0);
  schmutz.receiveShadow = false; schmutz.name = 'Scheibenschmutz';
  const lage: Raumlage = { mass: [b, t, h], fenster: [fx, fy, fenster.breite / 2, fenster.hoehe / 2], russ: bau.gruppe.userData.russ ?? [], stark, tuer: b * .08 };
  return { bau, plaetze, stand: plaetze.map(([, x, y, z]) => neigung(feld, x, y, z)), fensterstand, lage };
}

/** Bilder und Modelle nachreichen; endet auch, wenn etwas fehlt. */
/** `gebaut` meldet, dass zusammengefasst und gealtert ist: Vorher darf niemand den Raum übersetzen. */
export async function ladeEinrichtung({ bau, plaetze, stand, lage }: Einrichtung, signal: AbortSignal, gebaut?: () => void): Promise<void> {
  for (const arbeit of [...bau.nachher.splice(0), bau.buendelschritte(), rauschschritte()]) { await inHaeppchen(arbeit, signal); if (signal.aborted) return; }
  await naechstesBild(); if (signal.aborted) return;
  const netze = () => bau.gruppe.children.filter((o): o is THREE.Mesh<THREE.BufferGeometry, THREE.Material> => o instanceof THREE.Mesh && !(o instanceof THREE.InstancedMesh));
  const hat = (m: THREE.Material) => netze().some(o => o.material === m), rausch = rauschkarte();
  // Was `buendeln` nicht zusammenfassen konnte, trägt denselben Werkstoff wie der Rest und altert mit.
  const eigen = new Map<THREE.Material, Alterart>([[bau.holz, 'holz'], [bau.putz, 'putz'], [bau.torf, 'erde'], [bau.eisen, 'metall'], [bau.messing, 'metall'], [bau.leder, 'matt']]);
  for (const { material: m } of netze()) { const art = eigen.get(m) ?? m.userData.art as Alterart | undefined; if (art && !m.transparent) altere(m, art, lage, rausch); }
  const tuecher = new Map<Gewebe, THREE.MeshStandardMaterial[]>();
  for (const { material: m } of netze()) if (m instanceof THREE.MeshStandardMaterial && (m === bau.stoff || m.userData.gewebe)) { const g = (m.userData.gewebe ?? 'leinen') as Gewebe; tuecher.set(g, [...tuecher.get(g) ?? [], m]); }
  // In Blender gefallene Tücher (`tools/stubenstoffe.py`): Netz aus der Datei, Stoff und Alterung wie bei allem anderen Gewebe.
  const wuerfe = plaetze.map(([name, , , , , farbe = 0x8a7c66, wie = {}]) => name.startsWith('tuch/') ? { Tuch: tuch(bau, farbe, wie.gewebe ?? 'loden', wie.grob ?? 1.8, wie.muster), Flicken: tuch(bau, wie.flicken ?? 0x5e2c22, 'leinen', 1.4) } : null);
  for (const [i, w] of wuerfe.entries()) if (w) { const g = plaetze[i]![6]?.gewebe ?? 'loden'; w.Tuch.userData.streif = plaetze[i]![6]?.streif; tuecher.set(g, [...tuecher.get(g) ?? [], w.Tuch]); tuecher.set('leinen', [...tuecher.get('leinen') ?? [], w.Flicken]); }
  gebaut?.();
  const foto = fotos.get(bau);
  const bild = (pfad: string, farbe: boolean) => ladeKarte(pfad, farbe, signal);
  const vorrat = new Map<string, Promise<THREE.Object3D | null>>();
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
      for (const m of stoffe) { m.map = null; m.roughness = .96; Object.assign(m, { gewebekarte: karte }); altere(m, 'stoff', lage, rausch, { karte: { value: karte }, jeMeter: 1 / (.27 * (m.userData.grob ?? 1)), muster: m.userData.muster ?? 0, streif: m.userData.streif }); }
    }),
    ...plaetze.map(async (p, i) => {
      // Dasselbe Modell mehrfach im Raum: einmal laden, danach Netze und Karten teilen.
      const erster = vorrat.get(p[0]); let netz: THREE.Object3D | undefined;
      if (erster) { const vorbild = await erster; if (!vorbild || signal.aborted) return; netz = vorbild.clone(true); bau.gruppe.add(netz); }
      else { const lauf = ladeModell(bau, p.slice(0, 5) as Stellplatz, signal, true); vorrat.set(p[0], lauf); netz = await lauf ?? undefined; if (!netz) return; }
      netz.visible = !bau.gruppe.userData.verborgen; netz.matrixAutoUpdate = false; netz.matrix.copy(platzlage(p)).premultiply(stand[i]!);
      const wurf = wuerfe[i];
      if (wurf) netz.traverse(o => {
        if (!(o instanceof THREE.Mesh)) return;
        const alt = o.material as THREE.Material; o.userData.flicken ??= alt.name === 'Flicken' || alt.name === 'Naht'; o.material = o.userData.flicken ? wurf.Flicken : wurf.Tuch; if (!erster) alt.dispose();
      });
      else netz.traverse(o => { if (o instanceof THREE.Mesh) for (const m of [o.material].flat()) { altere(m, ['kiste', 'regal', 'eimer', 'leiter'].includes(p[0]) || p[0].startsWith('raum/') ? 'matt' : 'lack', lage, rausch); } });
    })]);
  if (!signal.aborted) for (const e of fertig) if (e.status === 'rejected') console.warn('Stube ohne Ausstattungsdetail', e.reason);
}
