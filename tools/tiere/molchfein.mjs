/**
 * D842, D1000 ff.: Myzelmolch, feine Fassung mit gebackenen Karten. Abstandsfunktion, Gelenke und Clips, reines Node, kein Fremdmodell.
 *   node tools/tiere/molchfein.mjs <ausgabe.glb>
 * Der Körper folgt den Seitenrissen „Gesund“ und „Schwer“ aus docs/bilder/zielbild/g150-myzelmolch-studie-01.png
 * (108 Bildpunkte je Meter, Boden bei Zeile 926, z = 0 bei Spalte 136), Füsse, Kopf und Fächer dem grossen Bild. Clips: `molchclips.mjs`.
 * Netze: Koerper (gesund allein sichtbar), Augen, Befall (Haut, Fächer, Gewebe); je eine Fernstufe `…_fern`.
 * Blick −Z, Boden y = 0. Abweichungen von der Wirklichkeit (D398): rund 2,3 m lang statt 0,2 m, wie das bisherige Spielmodell; der Schwanz
 * trägt einen niedrigen Saum und ist hinten seitlich abgeflacht, beim Feuersalamander ist er rund. Der Myzelmolch schwimmt, der Salamander kaum.
 */
import { stat } from 'node:fs/promises';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression, EXTTextureWebP } from '@gltf-transform/extensions';
import { quantize, reorder, resample } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import { band, mitFasern, mitStreifen, waben } from './befallbau.mjs';
import { fern, glatt, kapsel, klemme, kurve, misch, mischF, netz, normale, oberflaeche, rausch, streu, vereine } from './formnetz.mjs';
import { abwickeln, anliegend, backe, bilder, eckeUV, einheit, faserzug, quer, rau3, schreibe } from './hautbau.mjs';
import { Vector3 } from 'three';
import { GANG, baueClips } from './molchclips.mjs';
import { ruhespuren } from './tierkoerper.mjs';

const ziel = process.argv[2];
if (!ziel) throw Error('Aufruf: node tools/tiere/molchfein.mjs <ausgabe.glb>');
await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const ZELLE = .0085, KOERPER_DREIECKE = 19000;

// ---- Werkzeug in formnetz.mjs
let saat = 71; const wuerfel = () => { saat = Math.imul(saat ^ (saat >>> 15), 2246822519) + 1013904223 | 0; return ((saat ^ (saat >>> 13)) >>> 0) / 4294967296; };

// ---- Form. Längsschnitt: z, Mitte y, halbe Breite, halbe Höhe; Ober- und Unterkante am Seitenriss „Gesund“
const SCHNITT = [[-1.17, .484, .040, .024], [-1.163, .485, .076, .042], [-1.148, .485, .110, .058], [-1.12, .485, .143, .075], [-1.085, .488, .165, .088], [-1.04, .492, .186, .104], [-.98, .493, .200, .116],
  [-.889, .480, .214, .146], [-.796, .462, .206, .174], [-.704, .4185, .202, .192], [-.611, .386, .206, .197], [-.519, .3705, .216, .2035], [-.333, .361, .228, .222], [-.148, .360, .234, .227],
  [.037, .366, .212, .199], [.13, .3665, .188, .1815], [.222, .362, .168, .155], [.315, .347, .149, .134], [.407, .312, .129, .116], [.5, .2535, .108, .1045], [.593, .207, .088, .096],
  [.685, .170, .066, .073], [.778, .142, .047, .055], [.87, .124, .035, .041], [.963, .108, .026, .0305], [1.046, .094, .0165, .021], [1.11, .080, .0105, .013], [1.15, .070, .005, .006]];
function schnitt(z, aus) {
  z = klemme(z, SCHNITT[0][0], SCHNITT.at(-1)[0]);
  let i = 0; while (i < SCHNITT.length - 2 && z > SCHNITT[i + 1][0]) i++;
  const a = SCHNITT[i], b = SCHNITT[i + 1], t = (z - a[0]) / (b[0] - a[0]), h = b[0] - a[0];
  const v = SCHNITT[Math.max(0, i - 1)], n = SCHNITT[Math.min(SCHNITT.length - 1, i + 2)];
  for (let k = 1; k < 4; k++) {
    // Monotone Steigungen nach Fritsch und Carlson: Zwischen zwei Schnitten entsteht keine Beule.
    const s = (b[k] - a[k]) / h, s0 = i ? (a[k] - v[k]) / (a[0] - v[0]) : s, s1 = n === b ? s : (n[k] - b[k]) / (n[0] - b[0]);
    const m0 = s0 * s > 0 ? 2 * s0 * s / (s0 + s) : 0, m1 = s1 * s > 0 ? 2 * s1 * s / (s1 + s) : 0;
    const t2 = t * t, t3 = t2 * t;
    aus[k - 1] = (2 * t3 - 3 * t2 + 1) * a[k] + (t3 - 2 * t2 + t) * h * m0 + (3 * t2 - 2 * t3) * b[k] + (t3 - t2) * h * m1;
  }
  return z;
}
const GELENK = { v: { schulter: [.15, .30, -.48], ellbogen: [.315, .262, -.395], hand: [.322, .041, -.462] }, h: { schulter: [.12, .29, .215], ellbogen: [.318, .268, .212], hand: [.365, .041, .300] } };
const DICKE = { v: [.080, .056, .046], h: [.094, .064, .051] };
/** Zehen: Winkel gegen die Fussachse und Länge ab dem Gelenk. Die Fussachse zeigt vorn 24°, hinten 52° nach aussen (Zielbild, Seitenriss und grosses Bild). */
const ZEHEN = { v: [[-66, .165], [-27, .225], [8, .232], [46, .180]], h: [[-72, .150], [-37, .200], [-4, .228], [29, .215], [66, .155]] }, FUSSACHSE = { v: 24, h: 52 };
const zehen = Object.fromEntries(['v', 'h'].map(b => [b, ZEHEN[b].map(([grad, lang]) => {
  const w = (grad + FUSSACHSE[b]) * Math.PI / 180, h = GELENK[b].hand, r = [Math.sin(w), -Math.cos(w)], an = (l, y) => [h[0] + r[0] * l, y, h[2] + r[1] * l];
  return [an(.034, .038), an(lang * .54, .047), an(lang - .020, .0215)];
})]));
function bein(b, x, y, z) {
  const g = GELENK[b], [r0, r1, r2] = DICKE[b], k = [g.hand[0], .070, g.hand[2]], m = g.ellbogen.map((v, i) => misch(v, k[i], .42));
  let d = vereine(kapsel(x, y, z, g.schulter, g.ellbogen, r0, r1), Math.min(kapsel(x, y, z, g.ellbogen, k, r1, r2), kapsel(x, y, z, g.ellbogen, m, r1 * .98, r1 * .96)), .045);
  if (y > .14) return d;   // Darüber ist jede Zehe weiter weg als ein Rasterblock.
  const q = Math.hypot((x - g.hand[0] - .012) / .068, (y - .028) / .028, (z - g.hand[2] + .010) / .070); d = vereine(d, (q - 1) * .028, .036);
  let e = 9; for (const [a, m2, s] of zehen[b]) e = Math.min(e, kapsel(x, y, z, a, m2, .0310, .0245), kapsel(x, y, z, m2, s, .0245, .0190), Math.hypot(x - s[0], y - s[1], z - s[2]) - .0215);
  return vereine(d, e, .022);
}
/** Niedriger Saum oben und unten am hinteren Schwanz; er liegt innerhalb des Umrisses im Zielbild. */
const saum = z => (z < .4 ? 0 : .013 * glatt(.42, .64, z) * glatt(1.14, .98, z));
const AUGE = [.156, .570, -.985], AUGE_R = .049, LID = [.93, .70, .80];
const KIEFER = { y: .437, z: -.862, winkel: .24 };
const p3 = [0, 0, 0];
function rumpf(x, y, z) {
  const zk = schnitt(z, p3), [cy, rx, r3] = p3, ax = Math.abs(x), sa = saum(z), q = 2 + .4 * glatt(-.70, -.92, z);
  const ry = (r3 - sa) * (y < cy ? 1 - .05 * glatt(-.72, -.55, z) * glatt(.26, .06, z) : 1), ex = ax / rx, ey = Math.abs(y - cy) / ry;
  // Der Kopf ist breiter und flacher als eine Ellipse, deshalb wächst dort der Exponent.
  const k0 = q === 2 ? Math.hypot(ex, ey) : (ex ** q + ey ** q) ** (1 / q), g = q === 2 ? Math.hypot(ex / rx, ey / ry) / (k0 || 1) : Math.hypot(ex ** (q - 1) / rx, ey ** (q - 1) / ry) / (k0 || 1) ** (q - 1);
  let d = k0 > 1e-6 ? (k0 - 1) / g : -Math.min(rx, ry);
  if (z !== zk) d = Math.hypot(Math.max(d, 0), z - zk);
  if (sa > 0) d = vereine(d, Math.hypot(ax, Math.max(0, Math.abs(y - cy) - (r3 - .0058))) - .0058, .020);
  if (z < -.6) {
    const E = (mx, my, mz, a, b, c) => (Math.hypot((ax - mx) / a, (y - my) / b, (z - mz) / c) - 1) * Math.min(a, b, c);
    d = vereine(d, E(.130, .568, -.805, .060, .046, .130), .080);                       // Ohrdrüse
    d = vereine(d, E(.154, .425, -.83, .058, .060, .120), .070);                       // Kiefermuskel
    d = vereine(d, E(.116, .598, -.975, .050, .032, .100), .030);                      // Überaugenwulst
    d = vereine(d, kapsel(ax, y, z, [.112, .566, -1.045], [.062, .530, -1.125], .026, .018), .032);   // Kante vom Auge zum Nasenloch
    d = vereine(d, Math.hypot(ax - AUGE[0] - .014, y - AUGE[1] - .001, z - AUGE[2]) - .0530, .022);   // Lider, 4 mm über dem Augapfel
    d += .009 * Math.exp(-((ax / .050) ** 2)) * glatt(.52, .58, y) * glatt(-1.10, -1.03, z) * glatt(-.84, -.92, z);   // Mulde zwischen den Brauen
    // Lidspalte: liegende Ellipse, das Oberlid deckt etwas mehr als das Unterlid.
    const dz = (z - AUGE[2]) / AUGE_R, dy = (y - AUGE[1] - .001) / AUGE_R, spalt = Math.max(AUGE[0] + .004 - ax, (Math.hypot(dz / LID[0], dy / (dy > 0 ? LID[1] : LID[2])) - 1) * AUGE_R * .72); d = Math.max(d, -spalt);
    const n = Math.hypot(ax - .058, y - .512, z + 1.142); d += .014 * Math.exp(-n * n / .00016);
    d += .006 * glatt(.42, .32, y) * Math.exp(-(((z + .735) / .020) ** 2)); // Kehlfalte
    d += .003 * Math.exp(-(((ax - .168) / .014) ** 2)) * glatt(-.94, -.90, z) * glatt(-.72, -.80, z) * glatt(.47, .51, y); // Furche unter der Drüse
  }
  // Rippenfurchen: 12 je Seite zwischen den Läufen, ungleich tief, das Feine steht in der Karte.
  if (z > -.48 && z < .18) d += .0080 * glatt(-.48, -.42, z) * glatt(.18, .12, z) * Math.abs(Math.cos(Math.PI * (z + ax * .16 + .012 * rau3(z * 9, y * 7, x < 0 ? 1 : 6)) / .064)) ** 6 * glatt(.08, .15, ax) * glatt(.16, .26, y) * glatt(.57, .49, y) * (.72 + .28 * rau3(z * 14, y * 5, x < 0 ? 3 : 8));
  if (z > .3) d += .0030 * Math.abs(Math.cos(Math.PI * (z + .008 * rau3(z * 11, 2, 5)) / .046)) ** 7 * glatt(1.0, .8, z);
  return d;
}
const co = Math.cos(KIEFER.winkel), si = Math.sin(KIEFER.winkel);
/** Lage eines Punkts im geschlossenen Kiefer. In der Bindepose steht das Maul offen, die Clips schliessen es. */
const zuKiefer = (y, z) => { const a = y - KIEFER.y, b = z - KIEFER.z; return [KIEFER.y + a * co - b * si, KIEFER.z + a * si + b * co]; };
function kopfteil(x, y, z) {
  if (z > KIEFER.z + .06) return [rumpf(x, y, z), 0];
  const d = rumpf(x, y, z), gaumen = .014 * glatt(.16, .05, Math.abs(x)) * glatt(-1.13, -1.03, z);
  const oben = Math.max(d, KIEFER.y + gaumen - y), hinten = Math.max(d, KIEFER.z - z);
  const [ky, kz] = zuKiefer(y, z);
  const unten = Math.max(rumpf(x, ky, kz), ky - KIEFER.y + gaumen * .6, kz - KIEFER.z - .02);
  const fest = Math.min(oben, hinten);
  return [Math.min(fest, unten), unten < fest ? 1 : 0];
}
function grob(x, y, z) {
  const ax = Math.abs(x); let d = kopfteil(x, y, z)[0];
  if (z > -.86 && z < -.16) d = vereine(d, bein('v', ax, y, z), .055);
  if (z > -.08 && z < .62) d = vereine(d, bein('h', ax, y, z), .055);
  return d;
}
/** Leichte Unruhe der Haut; nur für die Normalen und die letzte Verschiebung. */
const fein = (x, y, z) => .0009 * rausch(x * 34 + 7, y * 34, z * 34);
const haut = (x, y, z) => grob(x, y, z) + fein(x, y, z);

const { punkte, dreiecke } = oberflaeche(haut, [-.66, -.02, -1.24], [1.32, .74, 2.44], ZELLE);
console.log(`Raster: ${punkte.length / 3} Ecken, ${dreiecke.length / 3} Dreiecke`);

// ---- Farbe
// Nach dem Spielbild unter `klartag` eingestellt (D1004): Dort ziehen Sonne und Bildkurve helles Gelb ins Cremefarbene und Schwarz ins Braune, die Karte ist deshalb satter und kühler als das Zielbild.
const GELB = [.46, .312, .021], GELB2 = [.57, .394, .042], SCHWARZ = [.0140, .0143, .0162];
// Flecken nach dem Seitenriss „Gesund“: [z, Winkel vom Rücken, halbe Länge, halbe Breite in m]
const FLECKEN = [[-1.03, .62, .052, .038], [-.90, .62, .10, .036], [-.755, .80, .125, .043], [-.965, 1.55, .055, .022], [-1.02, 1.98, .10, .017], [-.70, 1.62, .022, .035], [-.68, 2.1, .03, .03], [-.48, .66, .062, .038], [-.24, .62, .080, .043], [-.014, .66, .075, .045], [.19, .72, .066, .036], [.375, .72, .046, .034], [.52, .8, .044, .034], [.64, .85, .052, .030], [.82, .9, .046, .024], [.98, .9, .03, .015],
  [-.12, 1.95, .055, .038], [.085, 1.75, .026, .055], [.045, 1.95, .018, .03], [-.36, 1.95, .035, .035], [-.02, 2.3, .05, .025], [.30, 1.7, .03, .03]];
const BEINFLECKEN = [[.250, .350, -.445, .052], [.362, .150, -.425, .046], [.325, .062, -.535, .034], [.352, .046, -.625, .024], [.235, .355, .215, .052], [.374, .250, .225, .046], [.380, .078, .335, .036], [.478, .046, .395, .024]];
function gelbmass(x, y, z) {
  const ax = Math.abs(x), s = x < 0 ? 0 : 31; schnitt(z, p3); const [cy, rx, ry] = p3, w = Math.atan2(ax / rx, (y - cy) / ry), R = (rx + ry) / 2; let m = 9;
  if (Math.hypot(ax / rx, (y - cy) / ry) < (z < -.6 ? 2 : 1.35)) for (const [i, f] of FLECKEN.entries()) { const vz = (streu(i, s, 3) - .5) * .045, g = .82 + streu(i, s, 9) * .34; m = Math.min(m, Math.hypot((z - f[0] - vz) / (f[2] * g * 1.18), (w - f[1]) * R / (f[3] * g * 1.2))); }
  for (const [i, f] of BEINFLECKEN.entries()) m = Math.min(m, Math.hypot(ax - f[0], y - f[1], z - f[2]) / (f[3] * (.75 + streu(i, s, 5) * .45)));
  return m + rausch(x * 17 + s, y * 17, z * 17) * .62 + rausch(x * 46, y * 46 + s, z * 46) * .20 + Math.max(0, rausch(x * 120, y * 120, z * 120 + s) - .52) * 2.2;
}
const SDF_AO = (x, y, z, n) => { let ao = 1; for (const r of [.015, .04, .09]) ao -= .27 * klemme((r - grob(x + n[0] * r, y + n[1] * r, z + n[2] * r)) / r); return klemme(ao); };
/** Weg quer zu den Hautrunzeln in Metern und ihre Stärke: am Rumpf entlang der Wirbelsäule, am Bein entlang des Knochens, am stärksten in den Beugen. */
function runzelweg(x, y, z) {
  const ax = Math.abs(x); let weg = z + .10 * Math.abs(y - .35), stark = .55 + .45 * glatt(-.60, -.70, z) * glatt(-.86, -.76, z) - .55 * glatt(-.86, -.96, z);
  for (const b of ['v', 'h']) {
    const { schulter: S, ellbogen: E, hand: H } = GELENK[b]; if (Math.abs(z - H[2]) > .32) continue;
    const du = kapsel(ax, y, z, S, E, DICKE[b][0], DICKE[b][1]), dv = kapsel(ax, y, z, E, H, DICKE[b][1], DICKE[b][2]), an = glatt(.030, .004, Math.min(du, dv)) * glatt(S[0], S[0] + .09, ax); if (an <= 0) continue;
    const l = Math.hypot(...E.map((v, i) => v - S[i])), t = du < dv ? klemme(((ax - S[0]) * (E[0] - S[0]) + (y - S[1]) * (E[1] - S[1]) + (z - S[2]) * (E[2] - S[2])) / l) : l + Math.max(0, E[1] - y);
    weg = misch(weg, t, an > .5 ? 1 : 0); stark = misch(stark, .45 + .55 * Math.max(glatt(.07, .0, Math.abs(t - l)), glatt(.12, .07, y) * glatt(.03, .06, y)), an);
  }
  return [weg, stark];
}
/** Haut an einer Stelle: Farbe, Rauheit, Höhe. Warzen von rund 12 mm und Runzeln brechen den Glanz; ohne sie liest sich nasses Schwarz als Kunststoff. */
function haut3([x, y, z], n) {
  const m = gelbmass(x, y, z), gelb = glatt(1.05, .95, m), korn = rausch(x * 70, y * 70, z * 70), poren = rau3(x * 210, y * 210, z * 210), bauch = glatt(-.3, -.85, n[1]) * glatt(.30, .16, y - (z < -.6 ? .19 : 0)), fleck = rau3(x * 9 + 4, y * 9, z * 9);
  const [weg, stark] = runzelweg(x, y, z), verbogen = weg + .011 * rau3(x * 13, y * 13, z * 13) + .004 * rau3(x * 38, y * 38, z * 38), lauf = verbogen / .0185, rille = glatt(.36, .04, Math.abs(lauf - Math.floor(lauf) - .5)) * klemme(.55 + .9 * rau3(x * 24, y * 24, Math.floor(lauf) * 3.7)) * stark;
  const W = waben([x + .003 * poren, y, z], .0128), warze = glatt(.66, .14, W.mitte) * (.55 + .45 * W.nr) * (1 - .55 * rille), nass = klemme(.5 + .7 * rau3(x * 15, y * 15 + 9, z * 15) + .25 * n[1]);
  const dunkel = mischF(mischF(SCHWARZ, [.028, .026, .028], klemme(.22 + .55 * warze + .35 * fleck)), mischF([.038, .030, .025], [.14, .100, .070], klemme(.5 + .7 * korn + .5 * fleck)), bauch * .85);
  let f = mischF(dunkel, mischF(GELB, GELB2, klemme(.3 + .7 * korn)).map(v => v * misch(.58, 1.04, glatt(1.02, .72, m)) * (.90 + .20 * warze) * (1 - .28 * rille)), gelb * (1 - bauch * .55));
  let h = .0027 * warze * (1 - .35 * gelb) - .0012 * rille + .0004 * poren + .0010 * gelb, r = misch(misch(.30, .14, nass), .27, gelb * .6) + .10 * bauch + .08 * rille - .05 * warze; f = f.map(v => v * (1 - .30 * rille));
  // Drüsenporen auf der Ohrdrüse
  const druese = glatt(1.5, .7, Math.hypot((Math.abs(x) - .134) / .062, (y - .590) / .05, (z + .79) / .14)); if (druese > 0) { const punkt = glatt(.32, .1, waben([x, y, z], .019).mitte) * druese; h -= .004 * punkt; f = f.map(v => v * (1 - .7 * punkt)); }
  // Zehen schwarz, nur die Kuppen einen Hauch heller; die Sohlen graubraun und matter.
  if (y < .07) { const ax = Math.abs(x); let k = 0; for (const b of ['v', 'h']) for (const [, , s] of zehen[b]) k = Math.max(k, glatt(.030, .006, Math.hypot(ax - s[0], y - s[1], z - s[2]) + .010 * rau3(x * 60, y * 60, z * 60))); const sohle = Math.max(k * .40, glatt(-.5, -.9, n[1]) * .6); f = mischF(f, [.085, .058, .036], sohle * (1 - gelb) * .85); r = misch(r, .42, sohle); }
  const tz = z < KIEFER.z + .005, offen = tz && Math.abs(n[1]) > .8 && (() => { const [ky, kz] = zuKiefer(y, z), innen = rumpf(x, n[1] < 0 ? y : ky, n[1] < 0 ? z : kz) < -.019; return innen && (Math.abs(y - KIEFER.y) < .017 && n[1] < 0 || Math.abs(ky - KIEFER.y) < .017 && n[1] > 0); })();
  if (z < -.9) {
    // Nasenloch dunkel, Lidrand etwas heller und glatt.
    const ax = Math.abs(x), loch = glatt(.015, .007, Math.hypot(ax - .058, y - .512, z + 1.142)); f = f.map(v => v * (1 - .9 * loch)); r = misch(r, .6, loch);
    const lid = glatt(.0085, .0015, Math.abs(Math.hypot(ax - AUGE[0] - .014, y - AUGE[1], z - AUGE[2]) - AUGE_R - .0040)) * glatt(.165, .185, ax); f = mischF(f, [.040, .032, .032], lid * .8); r = misch(r, .2, lid); h -= .0008 * lid;
  }
  if (offen) { f = [.085, .032, .026]; r = .3; } const ao = misch(.3, 1, SDF_AO(x, y, z, n));
  return { f: f.map(v => klemme(v * ao)), r: klemme(r, .10, 1), h };
}
const farbe = (x, y, z, n) => haut3([x, y, z], n).f;

// ---- Gelenke
const KERN = [-.21, .405, -.56], SCHWANZ = ['Schwanz1', 'Schwanz2', 'Schwanz3', 'Schwanz4', 'Schwanz5'], SPITZE = [0, .070, 1.15];
// Die Füsse hängen an der Wurzel (siehe molchclips.mjs), die drei Glieder des Fächers an der Brust.
const KNOCHEN = [['Wurzel', null, [0, 0, 0]], ['Becken', 'Wurzel', [0, .355, .20]], ['Rumpf1', 'Becken', [0, .363, 0]], ['Rumpf2', 'Rumpf1', [0, .361, -.23]], ['Brust', 'Rumpf2', [0, .365, -.47]],
  ['Hals', 'Brust', [0, .40, -.68]], ['Kopf', 'Hals', [0, .45, -.81]], ['Kiefer', 'Kopf', [0, KIEFER.y, KIEFER.z]], ['Kehle', 'Hals', [0, .30, -.79]],
  ['Schwanz1', 'Becken', [0, .345, .32]], ['Schwanz2', 'Schwanz1', [0, .2535, .50]], ['Schwanz3', 'Schwanz2', [0, .176, .67]], ['Schwanz4', 'Schwanz3', [0, .131, .83]], ['Schwanz5', 'Schwanz4', [0, .106, .975]],
  ['Faecher1', 'Brust', KERN], ['Faecher2', 'Faecher1', [-.23, .605, -.27]], ['Faecher3', 'Faecher2', [-.25, .78, -.02]],
  ...['v', 'h'].flatMap(b => [['l', -1], ['r', 1]].flatMap(([s, f]) => ['schulter', 'ellbogen', 'hand'].map((g, i) =>
    [['Ober', 'Unter', 'Fuss'][i] + '_' + b + s, [b === 'v' ? 'Brust' : 'Becken', 'Ober_' + b + s, 'Wurzel'][i], [GELENK[b][g][0] * f, GELENK[b][g][1], GELENK[b][g][2]]])))];
const NR = Object.fromEntries(KNOCHEN.map(([n], i) => [n, i])), LAGE = Object.fromEntries(KNOCHEN.map(([n, , p]) => [n, p]));
/** Drehpunkte entlang der Wirbelsäule und die Glieder dazwischen: Das Becken trägt beide Nachbarn, jedes andere Gelenk nur die Seite, die von ihm wegführt. */
const PUNKTE = ['Kopf', 'Hals', 'Brust', 'Rumpf2', 'Rumpf1', ...SCHWANZ].map(n => LAGE[n][2]), GLIEDER = ['Kopf', 'Hals', 'Brust', 'Rumpf2', 'Rumpf1', 'Becken', ...SCHWANZ];
/** Am Drehpunkt gehört die Haut beiden Gliedern je zur Hälfte, knapp ein halbes Glied weiter nur noch einem. */
function achse(z, g, faktor) {
  let i = 0; while (i < PUNKTE.length && z > PUNKTE[i]) i++;
  const vor = i ? PUNKTE[i - 1] : z - 1, nach = i < PUNKTE.length ? PUNKTE[i] : z + 1, weit = Math.min(nach - vor, .24) * .46, a = i ? .5 * glatt(weit, 0, z - vor) : 0, b = i < PUNKTE.length ? .5 * glatt(weit, 0, nach - z) : 0;
  for (const [n, v] of [[GLIEDER[i], 1 - a - b], [GLIEDER[i - 1], a], [GLIEDER[i + 1], b]]) if (v > 0) g[n] = (g[n] ?? 0) + faktor * v;
}
function gewichte(x, y, z) {
  const g = {}, ax = Math.abs(x), s = x < 0 ? 'l' : 'r';
  let beinteil = 0, b = null;
  if (z > -.86 && z < -.16) b = 'v'; else if (z > -.08 && z < .62) b = 'h';
  if (b) {
    const L = GELENK[b], db = bein(b, ax, y, z), dr = rumpf(x, y, z);
    beinteil = Math.max(glatt(-.012, .042, dr - db) * glatt(L.schulter[0] - .01, L.schulter[0] + .09, ax), glatt(.09, .06, y) * glatt(.04, .08, dr - db));
    if (beinteil > 0) {
      const auf = (p, q) => { const d = q.map((v, i) => v - p[i]), l = d[0] ** 2 + d[1] ** 2 + d[2] ** 2; return ((ax - p[0]) * d[0] + (y - p[1]) * d[1] + (z - p[2]) * d[2]) / l; };
      const du = kapsel(ax, y, z, L.schulter, L.ellbogen, .04, .04), dv = kapsel(ax, y, z, L.ellbogen, L.hand, .04, .04);
      const unten = glatt(-.024, .024, du - dv), fuss = Math.max(glatt(.72, 1.0, auf(L.ellbogen, L.hand)), glatt(.075, .045, y));
      g['Ober_' + b + s] = beinteil * (1 - unten) * (1 - fuss); g['Unter_' + b + s] = beinteil * unten * (1 - fuss); g['Fuss_' + b + s] = beinteil * fuss;
    }
  }
  // Oben beginnt der Schwanz früher als unten, wie am Zielbild.
  achse(z + .4 * (y - .335) * glatt(.14, .22, z) * glatt(.52, .40, z), g, 1 - beinteil);
  if (z < KIEFER.z + .1) {
    const unten = kopfteil(x, y, z)[1], k = unten ? glatt(KIEFER.z + .02, KIEFER.z - .03, z) : 0;
    for (const n of Object.keys(g)) g[n] *= 1 - k; g.Kiefer = k;
  }
  const kehle = glatt(-.69, -.76, z) * glatt(-.90, -.83, z) * glatt(.36, .30, y) * .9;
  if (kehle > 0) { for (const n of Object.keys(g)) g[n] *= 1 - kehle; g.Kehle = kehle; }
  const vier = Object.entries(g).filter(e => e[1] > .004).sort((a, c) => c[1] - a[1]).slice(0, 4), summe = vier.reduce((t, e) => t + e[1], 0);
  while (vier.length < 4) vier.push(['Wurzel', 0]);
  return [vier.map(e => NR[e[0]]), vier.map(e => e[1] / summe)];
}

// ---- Körper verringern, Flecken bleiben scharf
const roh = Float32Array.from(punkte), beiwerk = new Float32Array(roh.length * 2);
for (let i = 0; i < roh.length; i += 3) {
  const p = [roh[i], roh[i + 1], roh[i + 2]], n = normale(haut, ...p); beiwerk.set(n, i * 2); beiwerk.set(farbe(...p, n), i * 2 + 3);
}
const [wenig, fehler] = MeshoptSimplifier.simplifyWithAttributes(Uint32Array.from(dreiecke), roh, 3, beiwerk, 6, [.25, .25, .25, .7, .7, .7], null, KOERPER_DREIECKE * 3, .02, ['Prune']);
const koerper = netz(), neu = new Map();
for (const i of wenig) {
  if (!neu.has(i)) {
    neu.set(i, koerper.pos.length / 3);
    const p = [roh[i * 3], roh[i * 3 + 1], roh[i * 3 + 2]], [j, w] = gewichte(...p);
    koerper.pos.push(...p); koerper.nor.push(...beiwerk.slice(i * 6, i * 6 + 3)); koerper.col.push(...beiwerk.slice(i * 6 + 3, i * 6 + 6)); koerper.jo.push(...j); koerper.we.push(...w);
  }
  koerper.idx.push(neu.get(i));
}
console.log(`Körper: ${koerper.idx.length / 3} Dreiecke, relativer Fehler ${fehler.toFixed(5)}`);

// ---- Augen
const augen = netz();
for (const f of [-1, 1]) {
  const ab = augen.pos.length / 3, U = 18, V = 12;
  for (let v = 0; v <= V; v++) for (let u = 0; u <= U; u++) {
    const a = v / V * Math.PI, b = u / U * 2 * Math.PI, n = [Math.sin(a) * Math.cos(b), Math.cos(a), Math.sin(a) * Math.sin(b)];
    augen.pos.push((AUGE[0] + .014) * f + n[0] * AUGE_R, AUGE[1] - .001 + n[1] * AUGE_R, AUGE[2] + n[2] * AUGE_R); augen.nor.push(...n);
    const rand = glatt(.86, .8, n[0] * f * .93 - n[2] * .3 + n[1] * .12); augen.col.push(misch(.0030, .0105, rand), misch(.0030, .0082, rand), misch(.0032, .0068, rand));
    augen.jo.push(NR.Kopf, 0, 0, 0); augen.we.push(1, 0, 0, 0);
    if (v < V && u < U) { const q = ab + v * (U + 1) + u; augen.idx.push(q, q + 1, q + U + 1, q + 1, q + U + 2, q + U + 1); }
  }
  // Nasser Lidrand: ein schmaler Wulst entlang der Lidspalte, er deckt die Schnittkante der Haut.
  const M = [(AUGE[0] + .014) * f, AUGE[1] + .001, AUGE[2]], bahn = Array.from({ length: 29 }, (_, i) => { const w = i / 28 * 2 * Math.PI, dz = Math.cos(w) * LID[0], dy = Math.sin(w) * (Math.sin(w) > 0 ? LID[1] : LID[2]), R = .0522; return new Vector3(M[0] + Math.sqrt(R * R - (dz * dz + dy * dy) * AUGE_R ** 2) * f, M[1] + dy * AUGE_R, M[2] + dz * AUGE_R); }), a0 = augen.pos.length / 3;
  bahn.forEach((p, i) => { const n = p.clone().sub(new Vector3(...M)).normalize(), l = bahn[(i + 1) % 28].clone().sub(bahn[(i + 27) % 28]).normalize(), q = new Vector3().crossVectors(l, n); for (let k = 0; k <= 5; k++) { const w = k / 5 * 2 * Math.PI, o = n.clone().multiplyScalar(Math.cos(w)).addScaledVector(q, Math.sin(w)); augen.pos.push(p.x + o.x * .0040, p.y + o.y * .0040, p.z + o.z * .0040); augen.nor.push(o.x, o.y, o.z); augen.col.push(.0135, .0125, .0130); augen.jo.push(NR.Kopf, 0, 0, 0); augen.we.push(1, 0, 0, 0); if (i < 28 && k < 5) { const e = a0 + i * 6 + k; augen.idx.push(e, e + 1, e + 6, e + 1, e + 7, e + 6); } } });
}

// ---- Form des Fächers und seines Ansatzes
// Umriss des Fächers am Seitenriss „Schwer“, vom Kern aus gemessen: [Winkel über der Waagrechten, Länge]
const UMRISS = [[-.6, .34], [-.45, .40], [-.2, .43], [0, .48], [.09, .60], [.15, .80], [.21, .93], [.31, .97], [.41, .95], [.45, 1.0], [.52, 1.03], [.61, .99], [.66, 1.03], [.75, .99], [.83, .90], [.96, .875], [1.0, .81], [1.18, .72], [1.26, .61], [1.39, .57], [1.45, .51], [1.54, .55], [1.74, .55], [1.95, .46], [2.15, .41], [2.4, .41]];
const weite = a => { let i = 0; while (i < UMRISS.length - 2 && a > UMRISS[i + 1][0]) i++; const [p, q] = [UMRISS[i], UMRISS[i + 1]]; return misch(p[1], q[1], klemme((a - p[0]) / (q[0] - p[0]))); };
/**
 * Punkt der Seitenansicht zu Winkel und Abstand. Der Ansatz ist kein Punkt, sondern eine stehende Linie von 31 cm vom Nacken zur Schulter, oben weiter vorn (D1308):
 * `w` und `R` sind Ellipsenkoordinaten um diese Linie. Fasern verlassen sie waagrecht und biegen erst weiter aussen in ihren Winkel, wie eine geraffte Garbe; ab 60 cm ist es der alte Kreis.
 */
const RAFF = .155;
const vonKern = (w, R, x, q = 0) => { const n = 1 - glatt(.20, .60, R), s = Math.sin(w), c = Math.cos(w); return [x, Math.max(.13, KERN[1] - .045 * n + Math.sqrt(R * R + (RAFF * n) ** 2) * s + c * q), KERN[2] + R * c - .055 * n * s - s * q]; };
/** Umkehrung: Winkel und Abstand zu einer Stelle der Seitenansicht. */
const kernlage = (y, z) => {
  let a = y - KERN[1], b = z - KERN[2], w = 0, R = 0;
  for (let i = 0; i < 24; i++) { w = Math.atan2(a, b); R = Math.hypot(a, b); const p = vonKern(w, R, 0); a += .7 * (y - p[1]); b += .7 * (z - p[2]); }
  return [w < WA ? w + 2 * Math.PI : w, R];
};
// Rückwand: ein aufgestelltes Blatt über der linken Schulter, unten ausserhalb des Rumpfs, oben zur Rückenlinie. Ihr gekräuselter Rand ist der Umriss.
const wandX = w => misch(-.268, -.045, glatt(-.15, .95, w));
/** Quer zur Mitte: Lage der Rückwand am Winkel `w` und Abstand `R`. Die Häute setzen daran an und stechen nicht hindurch. */
const wandLage = (w, R) => {
  const t = klemme(R / (weite(w) * 1.02)), k = t ** 5, bogen = w * R;
  return misch(KERN[0], wandX(w), glatt(0, .3, t)) + k * (.032 * Math.sin(bogen * 36 + 1.5 * rau3(w * 5, 3, 1)) + .013 * Math.sin(bogen * 83)) + .012 * Math.sin(w * 9 + t * 4) * glatt(.1, .5, t) + .015 * glatt(1.1, 1.6, w) * glatt(.15, .6, t) * (1 - k) * Math.sin(w * 30 + 4 * t);
};
/**
 * Häute (D1308), Saum und Grund am Riss „Schwer“ nachgezogen (sechsfach vergrössert, 648 Bildpunkte je Meter, Boden Zeile 768, z = 0 bei Spalte 806, das Tier steht dort 5 cm tiefer).
 * Der Grund liegt an der Rückwand, der Saum steht um `tief` davor. Zwischen dem Saum einer Haut und dem Grund der nächsten bleibt die Tasche offen, in der die Wand im Dunkeln liegt.
 */
const HAEUTE = [
  { n: 'lappen', tief: .055, U: 22, saum: [[505, 628], [560, 640], [620, 655], [690, 690], [740, 712], [775, 690], [800, 655], [835, 630]], grund: [[490, 610], [560, 598], [640, 596], [700, 602], [760, 612], [800, 618], [835, 622]] },
  { n: 'A', tief: .15, U: 32, saum: [[468, 648], [486, 606], [535, 590], [590, 576], [640, 571], [700, 579], [750, 600], [790, 611], [838, 632]], grund: [[462, 625], [494, 574], [555, 546], [630, 545], [700, 546], [770, 560], [832, 602]] },
  { n: 'I', tief: .10, U: 26, saum: [[470, 606], [505, 566], [560, 548], [630, 544], [700, 540], [760, 528], [830, 512]], grund: [[462, 590], [500, 545], [560, 522], [630, 512], [700, 505], [770, 495], [835, 486]] },
  { n: 'B', tief: .30, U: 40, saum: [[452, 606], [466, 572], [500, 541], [545, 520], [590, 511], [640, 516], [690, 500], [735, 482], [790, 484], [835, 477], [870, 455], [905, 438], [942, 446], [965, 466], [988, 484]], grund: [[445, 580], [466, 525], [515, 490], [580, 464], [650, 452], [720, 449], [800, 446], [860, 424], [910, 395], [960, 375], [1020, 420]] },
  { n: 'G', tief: .09, U: 26, saum: [[448, 566], [462, 512], [500, 470], [555, 438], [620, 402], [700, 372], [780, 332], [850, 292]], grund: [[440, 548], [452, 488], [494, 442], [550, 406], [620, 372], [700, 340], [780, 300], [848, 262]] },
  { n: 'C2', tief: .09, U: 20, saum: [[438, 588], [431, 535], [442, 484], [468, 442], [500, 424], [532, 424]], grund: [[430, 566], [420, 506], [430, 452], [460, 412], [500, 396], [534, 402]] },
  { n: 'C', tief: .30, U: 40, saum: [[424, 548], [432, 484], [452, 438], [482, 408], [522, 397], [560, 408], [600, 402], [650, 376], [692, 350], [730, 326], [764, 298], [790, 252], [816, 215], [860, 185], [884, 150], [930, 130]], grund: [[417, 526], [420, 456], [448, 400], [495, 360], [560, 312], [620, 276], [680, 238], [740, 204], [800, 168], [860, 136], [920, 118]] },
  { n: 'H', tief: .08, U: 24, saum: [[416, 470], [436, 402], [476, 352], [535, 330], [610, 303], [690, 256], [770, 204]], grund: [[408, 446], [424, 372], [466, 320], [530, 296], [605, 268], [690, 222], [770, 176]] },
  { n: 'D', tief: .23, U: 36, saum: [[402, 498], [410, 440], [426, 388], [450, 340], [478, 301], [512, 285], [560, 271], [600, 246], [640, 214], [680, 199], [720, 191], [746, 164], [775, 135], [800, 98]], grund: [[394, 474], [400, 412], [420, 350], [450, 296], [492, 256], [545, 226], [602, 194], [652, 168], [702, 144], [752, 116], [800, 84]] },
  { n: 'E', tief: .10, U: 26, saum: [[372, 436], [386, 368], [414, 318], [452, 280], [500, 250], [560, 216], [622, 182], [690, 146], [756, 112]], grund: [[360, 416], [370, 340], [400, 288], [444, 248], [496, 220], [556, 190], [618, 158], [688, 122], [752, 92]] },
  { n: 'F', tief: .09, U: 20, saum: [[346, 424], [352, 362], [372, 306], [398, 252], [424, 214], [462, 198]], grund: [[332, 412], [334, 340], [350, 280], [376, 228], [408, 196], [448, 184]] },
], HAUT = Object.fromEntries(HAEUTE.map((h, i) => [h.n, i]));
const ausRiss = ([x, y]) => [0, (768 - y) / 648 + .05, (x - 806) / 648];
/** Gleichmässig nach der Länge geteilte Linie: `lage(s)` gibt den Ort zu 0 bis 1. */
const linie = punkte => {
  const K = kurve(punkte.map(ausRiss), 96).map(p => [...p]), L = [0]; for (let i = 1; i < K.length; i++) L.push(L[i - 1] + Math.hypot(K[i][1] - K[i - 1][1], K[i][2] - K[i - 1][2]));
  return { lang: L.at(-1), lage: s => { const l = klemme(s) * L.at(-1); let i = 1; while (i < L.length - 1 && L[i] < l) i++; const t = (l - L[i - 1]) / (L[i] - L[i - 1] || 1); return [misch(K[i - 1][1], K[i][1], t), misch(K[i - 1][2], K[i][2], t)]; } };
};
for (const h of HAEUTE) { h.S = linie(h.saum); h.G = linie(h.grund); }
const WA = -1.0, WB = 4.55;
/**
 * Mantel (D1007): eine geschlossene Fläche um den Ansatz. Sie liegt wie ein nasses Tuch von links über Hals, Schulter und Rückwand; darin strahlen Kämme vom Ansatz aus,
 * hinten laufen sie in die Häute über, vorn zu Nacken, Braue, Wange und Kehle. Beschrieben in Winkel `w` um den Kern und Anteil `r` der Reichweite.
 */
const MU = 120, MR = [0, .11, .22, .34, .46, .57, .68, .78, .88, .95, 1], KAMM = [-.92, -.50, -.10, .30, .70, 1.10, 1.50, 1.90, 2.32, 2.64, 2.93, 3.24, 3.56, 3.90, 4.22];
const linksX = (y, z) => { let x = -.44; for (let i = 0; i < 70 && x < .02; i++) { const d = kopfteil(x, y, z)[0]; if (d < .0012) return x; x += Math.max(d * .7, .0025); } return 9; };
const auflage = (w, R) => { const p = vonKern(w, R, 0), k = linksX(p[1], p[2]), h = w > -.45 && w < 2.3 ? wandLage(w, R) : 9; return Math.min(k, h); };
const REICH = Array.from({ length: MU + 1 }, (_, i) => {
  const w = misch(WA, WB, i / MU); let R = (.17 + .25 * glatt(1.9, 2.6, w) - .06 * glatt(2.95, 3.35, w) + .04 * glatt(3.6, 4.1, w)) * (1 + .22 * rau3(w * 3.1, 5, 2) + .10 * rau3(w * 11, 5, 7) + .20 * glatt(2.1, 2.5, w) * rau3(w * 24, 5, 9));
  if (Math.abs(w - 2.78) < .30) R = Math.min(R, .368);   // hier steht das Auge
  while ((w > 1.9 || w < -.45) && R > .06 && auflage(w, R) > -.035) R -= .008; return R;
});
const reich = w => { const f = klemme((w - WA) / (WB - WA)) * MU, i = Math.min(MU - 1, Math.floor(f)); return misch(REICH[i], REICH[i + 1], f - i); };
const kaemme = R => KAMM.map((w, i) => w + .24 * rau3(R * 6, i * 3, 4) * glatt(0, .1, R));
const MANTEL = (() => {
  const X0 = MR.map(r => REICH.map((R, i) => auflage(misch(WA, WB, i / MU), R * Math.max(0, r))));
  // Greift ein Punkt neben dem Hals ins Leere, gilt die Lage seines inneren Nachbarn. Sonst stand dort ein Dreieck 9 m weit ab.
  for (let j = 1; j < X0.length; j++) X0[j].forEach((x, i) => { if (x > 1) X0[j][i] = X0[j - 1][i]; });
  let X = X0.map(z => [...z]);
  // Gespanntes Tuch: Es überbrückt Mulden und kann nirgends tiefer liegen als seine Auflage.
  for (let n = 0; n < 14; n++) X = X.map((z, j) => z.map((x, i) => Math.min(X0[j][i], .5 * x + .125 * (X[Math.max(0, j - 1)][i] + X[Math.min(MR.length - 1, j + 1)][i] + z[Math.max(0, i - 1)] + z[Math.min(MU, i + 1)]))));
  return MR.map((r, j) => REICH.map((Rm, i) => {
    const w = misch(WA, WB, i / MU), innen = r <= 0, R = Rm * r, K = kaemme(R); let k = 0; while (k < K.length - 2 && w > K[k + 1]) k++;
    const t = klemme((w - K[k]) / (K[k + 1] - K[k])), falte = w < K[0] || w > K.at(-1) ? .3 : (.5 + .5 * Math.cos(2 * Math.PI * t)) ** 1.5, stark = 1 + .8 * rau3((t < .5 ? k : k + 1) * 2.7, R * 6, 1);
    const hoch = innen ? -.004 : (.012 + .020 * glatt(.03, .20, R)) * falte * stark * glatt(1.02, .70, r) + .005 * rau3(w * 9, R * 22, 5) * glatt(1, .8, r) + misch(.012, misch(.006, -.008, glatt(2.1, 2.45, w)), glatt(.80, 1, r));
    return { p: vonKern(w, R, misch(X[j][i], X0[j][i], glatt(.70, .94, r)) - hoch), falte: innen ? 0 : falte, w, r: Math.max(0, r) };
  }));
})();
const mantel = (w, r) => { const f = klemme((w - WA) / (WB - WA)) * MU, i = Math.min(MU - 1, Math.floor(f)); let j = 0; while (j < MR.length - 2 && (r > MR[j + 1] || !j)) j++; const a = f - i, b = klemme((r - MR[j]) / (MR[j + 1] - MR[j])); return [0, 1, 2].map(k => misch(misch(MANTEL[j][i].p[k], MANTEL[j][i + 1].p[k], a), misch(MANTEL[j + 1][i].p[k], MANTEL[j + 1][i + 1].p[k], a), b)); };
/** Liegt diese Hautstelle ganz unter dem Mantel? */
const verdeckt = ([x, y, z]) => { if (x > -.05) return false; const [w, R] = kernlage(y, z); return w < WB - .1 && w > WA + .1 && R < reich(w) * .74; };

/** Wie weit liegt eine Stelle links unter dem Mantel (1 = ganz)? Dort bleibt die Decke flach, sonst stösst sie durch. */
const unterMantel = ([x, y, z]) => { if (x > 0) return 0; const [w, R] = kernlage(y, z); return w < WB ? glatt(1.12, .82, R / reich(w)) : 0; };

// ---- Befall: Haut über Nacken und linker Schulter, daraus der Fächer aus breiten, gewellten Häuten, dazwischen gespanntes Gewebe
const G4 = l => { const v = l.filter(e => e[1] > .004).sort((a, c) => c[1] - a[1]).slice(0, 4), t = v.reduce((q, e) => q + e[1], 0); while (v.length < 4) v.push(['Wurzel', 0]); return [v.map(e => NR[e[0]]), v.map(e => e[1] / t)]; };
const herd = ([x, y, z]) => Math.max(glatt(.31, .06, Math.hypot((x + .15) * .8, (y - .475) * .75, (z + .62) * .78) + rausch(x * 13, y * 13, z * 13) * .15 + rausch(x * 45, y * 45, z * 45) * .05), .8 * glatt(.105, .03, Math.hypot(x + .165, (y - .612) * 1.2, (z + .915) * .72) + .03 * rausch(x * 30, y * 30, z * 30)));
const decke = netz();
{
  const nr = new Map();
  for (let t = 0; t < koerper.idx.length; t += 3) {
    const e = koerper.idx.slice(t, t + 3), O = e.map(i => koerper.pos.slice(i * 3, i * 3 + 3)); if (Math.max(...O.map(herd)) < .015 || O.every(verdeckt) || O.some(p => p[2] < -1.0 || Math.hypot(Math.abs(p[0]) - AUGE[0], p[1] - AUGE[1], p[2] - AUGE[2]) < .061)) continue;
    for (const i of e) {
      if (!nr.has(i)) { nr.set(i, decke.pos.length / 3); const p = koerper.pos.slice(i * 3, i * 3 + 3), n = koerper.nor.slice(i * 3, i * 3 + 3), w = herd(p), hoch = -.0015 + w * (.005 + .011 * klemme(.5 + rausch(p[0] * 30, p[1] * 30, p[2] * 30))) + .004 * glatt(0, .2, w) - (.002 + .013 * w) * unterMantel(p); decke.pos.push(...p.map((v, k) => v + n[k] * hoch)); decke.nor.push(...n); decke.col.push(1, 1, 1); decke.jo.push(...koerper.jo.slice(i * 4, i * 4 + 4)); decke.we.push(...koerper.we.slice(i * 4, i * 4 + 4)); }
      decke.idx.push(nr.get(i));
    }
  }
}
const FL = { tief: [.030, .021, .023], mitte: [.080, .058, .059], hell: [.25, .232, .236] };
/** Fleisch über Nacken und Schulter: fleckiger Grund, darüber zwei Lagen heller Fäden, die sich zum Kern hin kreuzen. Wo es dünn ist, bleibt die Haut als Insel stehen. */
function deckstoff(p, n) {
  const w = herd(p), st = anliegend(p.map((v, k) => v - KERN[k] + (k ? 0 : .001)), n), q3 = quer(n, st), dreh = g => st.map((v, k) => v * Math.cos(g) + q3[k] * Math.sin(g)), g0 = .5 * rau3(p[0] * 9, p[1] * 9, p[2] * 9);
  // Fäden sind die Nulllinien langgezogenen Rauschens: dünne Linien, die sich verzweigen und treffen, statt heller Flächen.
  const a = Math.abs(faserzug(p, dreh(.28 + g0), 52, .018, 6, 3)), b = Math.abs(faserzug(p, dreh(-.42 + g0), 78, .014, 6, 9)), grob = faserzug(p, dreh(g0), 30, .026, 5, 5), dichte = klemme(.55 + .7 * rau3(p[0] * 15, p[1] * 15 + 3, p[2] * 15)), faden = klemme(Math.max(glatt(.17, .03, a), .75 * glatt(.20, .04, b)) * dichte), fleck = klemme(.45 + .55 * rau3(p[0] * 24, p[1] * 24, p[2] * 24) + .45 * grob);
  const c = waben(p.map((v, k) => v + .02 * rau3(p[1] * 14 + k * 5, p[2] * 14, p[0] * 14)), .058), loch = glatt(.42, .16, c.mitte) * (c.nr > .6 ? 1 : 0) * glatt(.35, .7, w), insel = glatt(.12, .34, rau3(p[0] * 10 + 7, p[1] * 10, p[2] * 10)) * glatt(.72, .40, w);
  let f = mischF(FL.tief, FL.mitte, fleck); f = mischF(f, [.013, .009, .010], loch * .9);
  const da = klemme(glatt(.02, .26, w + .20 * (fleck - .5)) * 1.1) * (1 - .92 * insel), netz2 = faden * glatt(.01, .12, w) * (1 - .7 * loch), q = haut3(p, n); f = mischF(mischF(q.f, f, da), FL.hell, netz2 * .75);
  return { f, r: misch(misch(q.r, misch(.20, .40, fleck), da), .34, netz2), h: misch(q.h, .0035 * fleck - .008 * loch, da) + .0016 * netz2 };
}
/** Grat eines Streifenmusters: 1 auf der Linie, 0 ab der Breite `b` daneben. */
const grat = (c, b) => klemme(1 - Math.abs(c - Math.floor(c) - .5) / b);
/**
 * Häutchen: `u` läuft von der Wurzel zur Spitze (rund 1 m), `v` vom Grund zum Saum (rund 0,35 m). Am Ansatz braun und zu Zügen gebündelt, dann blassgelb,
 * am Saum fast klar: Dort bleibt zwischen den Adern nur ein dunklerer Schleier. Adern steigen schräg zum Saum, gabeln sich und schliessen ein Netz ein.
 * Die Farben liegen kühler als im Zielbild, weil die Sonne unter `klartag` Rot gegen Blau rund verdoppelt (D1006). Der Ansatz ist dort warm braun (Rot zu Blau 2,0 bis 2,6), nicht lila (D1308).
 */
function haeutchen(u, v) {
  const c = u - .42 * v ** 1.25 + .040 * rau3(u * 5, v * 2.4, 6) + .012 * rau3(u * 17, v * 8, 2), rand = glatt(.905, .95, v), wurzel = glatt(.52, .10, u + .14 * rau3(u * 6, v * 5, 13)), klar = glatt(.52, .88, v + .10 * rau3(u * 11, v * 3, 19)) * (1 - wurzel) * (1 - rand);
  const wirr = .55 * rau3(u * 9, v * 5, 1), a1 = grat(c * 9 + .35 * wirr, .045) * misch(.95, .45, v), a2 = grat(c * 21 + .25 + .7 * wirr, .06) * glatt(.25, .55, v) * .55, n1 = waben([u * 29 + 1.6 * wirr, v * 10.5 + .9 * wirr, .5], 1).grat ** 9 * .60, n2 = waben([u * 74 + 1.4 * wirr, v * 28 + .7 * wirr, 4.5], 1).grat ** 6 * .66, adern = klemme(Math.max(a1, a2, n1, n2));
  const wolke = klemme(.5 + .8 * rau3(u * 4, v * 3.2, 11)), fein = rau3(u * 90, v * 32, 3), k = v + .05 * rau3(u * 5, v * 4, 23) - .10 * u, buendel = klemme(.5 + .75 * rau3(u * 3.2, k * 17, 27) + .55 * rau3(u * 6, k * 44, 29));
  let f = mischF([.200, .178, .138], [.268, .240, .194], wolke); f = mischF(f, [.265, .208, .066], .88 * glatt(.94, .62, v) * glatt(.28, .60, v) * glatt(.12, .5, u)); f = mischF(f, [.165, .148, .110], klar * .40);
  f = mischF(f, mischF([.030, .021, .022], [.122, .091, .096], buendel), wurzel * .94); f = mischF(f, [.56, .53, .52], adern * misch(.82, .26, wurzel)); f = mischF(f, [.62, .59, .56], rand * misch(.95, .50, wurzel));
  return { f: f.map(x => x * .82 * (1 + .08 * fein)), r: misch(misch(.32, .46, wolke), .26, wurzel) - .03 * adern, h: .9 * adern + .9 * wolke + .3 * fein + 1.8 * buendel * wurzel + .8 * rand };
}
/** Mantel: `x` läuft um den Ansatz der Häute (Winkel von `WA` bis `WB`), `v` vom Ansatz nach aussen. Faserzüge strahlen aus, gabeln sich und werden nach aussen heller; dazwischen bleiben dunkle Mulden, vorn einzelne Inseln der Haut. */
function fleischhaut(x, v) {
  const w = misch(WA, WB, x), nah = (1 - v) ** 2, X = x + .010 * nah * rau3(x * 9, v * 3, 71), c = X + .026 * rau3(x * 11, v * 2.2, 4) + .009 * rau3(x * 36, v * 5, 8), linie = (n, lang, saat, b) => glatt(b, b * .18, Math.abs(rau3(c * n, v * lang, saat))), schraeg = (x * 1.5 + v * .34) * 20 + .5 * rau3(x * 30, v * 6, 3);
  const strang = klemme(.5 + .85 * rau3(c * 30, v * 1.9, 37) + .55 * rau3(c * 88, v * 3.4, 39)), dichte = klemme(.50 + .9 * rau3(x * 26, v * 5, 21)), faden = klemme(Math.max(linie(38, 1.6, 1.5, .13), .8 * linie(96, 2.6, 7.5, .14), .55 * linie(220, 4, 13.5, .17), .6 * glatt(.10, .02, Math.abs(rau3(schraeg, v * 5, 17)))) * dichte);
  const m = rau3(x * 24 + 3, v * 5, 41) + .45 * rau3(x * 70, v * 18, 43), insel = glatt(.20, .32, m) * glatt(.60, .72, x) * glatt(.35, .62, v) * (1 - faden), gelb = glatt(.30, .38, m + .25 * rau3(x * 40, v * 12, 47));
  // Gespinst (D1309): Zellen von 2 und 1 cm, gezogen zum Ansatz hin; die Linien sind verschieden stark und reissen stellenweise ab.
  const zx = x * 82 + 1.3 * rau3(x * 30, v * 6, 81), zv = v * 12 + 1.1 * rau3(x * 34, v * 7, 83), n1 = waben([zx, zv, .5], 1).grat, n2 = waben([zx * 2.1 + 5, zv * 2.1, 3.5], 1).grat, netz = klemme(Math.max(glatt(.66, .93, n1), .68 * glatt(.68, .95, n2)) * klemme(.78 + 1.2 * rau3(x * 41, v * 6, 87))) * glatt(.02, .34, v);
  const loch = glatt(.20, .42, rau3(c * 34, v * 1.7, 61) + .25 * rau3(c * 90, v * 5, 63)) * glatt(.95, .55, v) * glatt(1, .4, strang * .6 + faden);   // dunkle Hohlräume zwischen den Zügen
  let f = mischF([.017, .0115, .0115], mischF([.095, .062, .058], [.150, .112, .104], v), strang ** 1.4); f = mischF(f, mischF(SCHWARZ, GELB, gelb), insel * .92); f = mischF(f, [.010, .007, .007], loch); f = mischF(f, mischF([.23, .195, .195], [.47, .42, .39], glatt(.25, .75, v)), klemme(Math.max(faden * misch(.42, .80, glatt(.2, .8, v)), .88 * netz * glatt(.30, .55, x)) * (1 - .5 * loch)));
  return { f, r: misch(misch(.42, .27, strang), .36, faden), h: 1.9 * strang + 1.1 * Math.max(faden, netz) + .4 * rau3(x * 400, v * 60, 51) - .5 * insel - 1.6 * loch };
}
/** `PALETTE.befall.signal` (#cfe9f2) in linearem Licht: nur als einzelne Punkte am Befall. */
const SIGNAL = [.624, .815, .888];
const at = abwickeln(decke, 1024, { teil: () => [0, 1] }), eins = mitStreifen(backe(at, deckstoff), 320, haeutchen), rot = mitStreifen(eins.felder, 176, fleischhaut), zwei = mitFasern(rot.felder, 96, { tief: [.060, .048, .050], mitte: [.170, .155, .162], hell: [.34, .33, .345] }), drei = mitStreifen(zwei.felder, 16, () => ({ f: SIGNAL, r: .22, h: 0 }));
const befall = at.netz, ab1 = v => drei.v(zwei.v(rot.v(eins.v(v)))), [h0, h1] = eins.streifen.map(v => drei.v(zwei.v(rot.v(v)))), [f0, f1] = rot.streifen.map(v => drei.v(zwei.v(v))), [s0, s1] = zwei.streifen.map(drei.v), signalV = (drei.streifen[0] + drei.streifen[1]) / 2; befall.uv = befall.uv.map((x, i) => (i % 2 ? ab1(x) : x)); befall.col = Array.from({ length: befall.pos.length / 3 }, () => [1, 1, 1]).flat();
const pilzbild = await bilder(drei.felder, { farbeQ: 58, normalQ: 33, rauB: 512, rauQ: 42 });

/** Hautstelle zu Längslage und Winkel um den Körper (0 = Rücken, positiv = links). */
function stelle(z, w, hoch = 0) {
  schnitt(z, p3); const cy = p3[0], r = [-Math.sin(w), Math.cos(w)]; let a = .02, b = .4;
  for (let i = 0; i < 24; i++) { const m = (a + b) / 2; if (grob(r[0] * m, cy + r[1] * m, z) < 0) a = m; else b = m; }
  return [r[0] * (a + hoch), cy + r[1] * (a + hoch), z];
}
/** Gelenkanteile nach dem Abstand vom Kern: innen die Brust, dann die drei Glieder des Fächers. */
const faecherlast = s => G4(['Brust', 'Faecher1', 'Faecher2', 'Faecher3'].map((n, i) => { const m = [0, .16, .46, .78][i], v = [-1, 0, .16, .46][i], h = [.16, .46, .78, 2][i]; return [n, s < m ? klemme((s - v) / (m - v)) : i === 3 ? 1 : klemme((h - s) / (h - m))]; })), vomKern = p => faecherlast(klemme(Math.hypot(p[0] - KERN[0], p[1] - KERN[1], p[2] - KERN[2])));
/** Eine Haut als Gitter: `ort(s, t)` mit dem Saum bei t = 1, ab der Reihe `ab2` doppelt so fein geteilt. Am Saum biegen zwei weitere Reihen um, so hat die Kante eine Dicke, die Licht fängt. */
function membran(U, REIHE, ab2, ort, mal, karte, rolle, seite) {
  const R0 = REIHE.length, reihen = [], rand = [], ecke = befall.pos.length / 3;
  const norm = (s, t) => { const e = .45 / U, a = ort(Math.min(1, s + e), t), b = ort(Math.max(0, s - e), t), c = ort(s, Math.min(1, t + .03)), d = ort(s, Math.max(REIHE[0], t - .03)); return einheit(quer(a.map((v, k) => v - b[k]), c.map((v, k) => v - d[k]))); };
  for (let v = 0; v < R0 + 2; v++) {
    const n = v < ab2 ? U : 2 * U, t = REIHE[Math.min(v, R0 - 1)], ab = befall.pos.length / 3; reihen.push([ab, n]);
    for (let u = 0; u <= n; u++) {
      const s = u / n; let p = ort(s, t), N = norm(s, t); const g = vomKern(p), [ku, kv] = karte(s, t);
      if (v === ab2 && u % 2) { const a = ort((u - 1) / n, t), b = ort((u + 1) / n, t); p = p.map((x, k) => misch(x, (a[k] + b[k]) / 2, .5)); }
      if (v >= R0) { const [vor, tief, kipp] = v === R0 ? [.75, .55, .75] : [.35, 1.45, 1.9], i = ort(s, .95), o = einheit(p.map((x, k) => x - i[k])), d = seite(N), r = rolle(s) * (.75 + .5 * rau3(u * .9, ecke * .01, 2)); p = p.map((x, k) => x + o[k] * r * vor + N[k] * d * r * tief); N = einheit(N.map((x, k) => x * Math.cos(kipp) - o[k] * d * Math.sin(kipp))); }
      befall.pos.push(...p); befall.nor.push(...N); befall.jo.push(...g[0]); befall.we.push(...g[1]); befall.col.push(...mal(s, t).map(x => x * (v === R0 + 1 ? .85 : 1))); befall.uv.push(ku, misch(h0, h1, v < R0 ? kv * .93 : v === R0 ? .965 : 1));
      if (t > .55 && v < R0 && s > .1) rand.push({ p, g, n: N, saum: v === R0 - 1, seite: -seite(N) });
    }
    if (!v) continue; const [A, m] = reihen[v - 1];
    if (m === n) for (let u = 0; u < n; u++) befall.idx.push(A + u, A + u + 1, ab + u, A + u + 1, ab + u + 1, ab + u);
    else for (let u = 0; u < m; u++) { const o = ab + 2 * u; befall.idx.push(A + u, o + 1, o, A + u, A + u + 1, o + 1, A + u + 1, o + 2, o + 1); }
  }
  return { ort, rand };
}
/** Vorn am Nacken sind die Häute dicker und fleischfarben, hinten dünn und gelblich hell. */
const fleisch = w => mischF([1, 1, 1], [.80, .71, .78], glatt(.90, 1.45, w));
/** Wie weit liegt die Rückwand hier in einer Tasche (1 = ganz)? Zwischen den Häuten ist sie dunkel und dicht, weiter aussen ein gelber Schleier, durch den man hindurchsieht. */
const TIEFE = [[-.6, .50], [.05, .60], [.45, .60], [.62, .50], [.85, .46], [1.1, .40], [1.3, .28], [1.7, .20], [2.4, .16]];
const taschentief = (w, R) => { let i = 0; while (i < TIEFE.length - 2 && w > TIEFE[i + 1][0]) i++; const [a, b] = [TIEFE[i], TIEFE[i + 1]], g = misch(a[1], b[1], klemme((w - a[0]) / (b[0] - a[0]))) + .05 * rau3(w * 9, 3, 3); return glatt(g + .09, g - .05, R); };
const wand = membran(40, [.10, .26, .42, .54, .65, .77, .90, 1], 5, (s, t) => {
  const w = 2.42 - 2.96 * s, R = weite(w) * t * (1.02 + t ** 4 * (.020 * Math.sin(w * 15 + 1) + .016 * Math.sin(w * 34) + .025 * rau3(w * 6, 1, 2)) - t ** 8 * (.035 * Math.max(0, rau3(w * 13, 4, 6)) + .025 * Math.max(0, rau3(w * 34, 4, 9)))), bogen = w * R, k = t ** 5;
  const p = vonKern(w, R, wandLage(w, R), k * .012 * Math.sin(bogen * 52)), T = w > -.3 ? taschentief(w, R) : 0; if (T > 0) { const h = linksX(p[1], p[2]); if (h < 9) p[0] = Math.min(p[0], misch(p[0], h - .008, Math.min(1, T * 2))); } return p;
}, (s, t) => {
  // Vorn am Nacken ist die Wand ein heller, graurosa Schleier, hinten versinkt ihr Grund in den Taschen.
  const w = 2.42 - 2.96 * s, tasche = taschentief(w, weite(w) * t), vorn = glatt(.44, .26, s), h = misch(1, .16, tasche) * misch(misch(.10, .36, vorn), .98, glatt(misch(.34, .12, vorn), misch(.96, .72, vorn), t)), n = glatt(.40, .9, t), k = fleisch(2.42 - 2.96 * s);
  return [h * k[0], h * misch(misch(.93, .98, n), .78, tasche) * k[1], h * misch(misch(misch(.88, .96, vorn), 1, glatt(.72, 1, t)), .66, tasche) * k[2]];
}, (s, t) => [s < .4 ? .64 - .60 * s : s < .5 ? .40 + 5.7 * (s - .4) : .97 - 1.12 * (s - .5), misch(t, Math.min(t, .26), taschentief(2.42 - 2.96 * s, weite(2.42 - 2.96 * s) * t))], () => .0045, n => (n[0] < 0 ? -1 : 1));
const blaetter = HAEUTE.map(({ n: name, tief, U, S, G }, f) => {
  const ph = f * 2.31, gross = glatt(.06, .22, tief), frei = name === 'A' || name === 'lappen';
  // Seitenansicht: Der Saum trägt Wellen von 6 bis 10 cm quer zu seiner Linie, zu ihnen kommen kurze Falten und Kerben; am Ansatz läuft er glatt.
  const seite = (s, t) => {
    const g = G.lage(s), a = S.lage(s), lauf = s * S.lang, d = einheit([0, a[0] - g[0], a[1] - g[1]]), ruhig = glatt(.10, .34, s), k = t ** 3 * ruhig;
    // Rauschen statt Sinus: Im Zielbild ist keine Falte so breit wie ihre Nachbarin.
    const gr = rau3(lauf * 6.2, f * 4, 2), kl = rau3(lauf * 17, f * 3, 5), stark = .55 + .9 * klemme(.5 + .9 * rau3(lauf * 3.5, f * 4, 12));
    const q = k * stark * (misch(.007, .024, gross) * gr + misch(.004, .008, gross) * kl) - t ** 10 * ruhig * (.014 * Math.max(0, rau3(lauf * 21, f * 3, 15)) + .010 * Math.max(0, rau3(lauf * 44, f * 7, 9))) * (frei ? 1.6 : 1);
    const b = t ** 1.35; return [misch(g[0], a[0], b) + d[1] * q, misch(g[1], a[1], b) + d[2] * q, lauf, stark * ruhig];
  };
  return membran(U, [0, .22, .44, .64, .82, .94, 1], 4, (s0, t) => {
    const s = .01 + .99 * s0, [y, z, lauf, stark] = seite(s, t), [w, R] = kernlage(y, z), frei = Math.min(wandLage(w, R), linksX(y, z)), W = frei < 1 ? frei : KERN[0];   // Neben dem Leib gibt es keinen Halt: dort gilt die Ebene des Ansatzes.
    // Erst nach aussen, dann hängend: So liegt die Oberseite im Licht und der Saum vor der Tasche.
    const weit = tief * glatt(-.05, .42, s) * Math.sqrt(1 - .93 * s ** 7) * t ** .72;
    return [Math.min(W - .010, W - .010 - weit - .016 * gross * Math.sin(Math.PI * t) * rau3(lauf * 11, f * 2, 31) - t ** 2.2 * stark * (misch(.008, .034, gross) * rau3(lauf * 6.2 + 3.7, f * 4, 22) + misch(.003, .009, gross) * rau3(lauf * 17 + 2, f * 3, 25))), Math.max(.10, y), z];
  }, (s, t) => {
    // Am Grund liegt die Tasche im Dunkeln, zum Saum hin wird die Haut hell und dünn; am Ansatz bleibt sie dunkel und braun.
    const e = glatt(.14, .90, t), h = misch(misch(tief < .105 && (name === 'E' || name === 'F') ? .34 : .10, .42, glatt(.60, 1, s)), 1.08, e ** 1.15) * misch(.26, 1, glatt(.02, .58, s)) * misch(.80, 1, gross), k = fleisch(name === 'F' ? 1.2 : name === 'E' ? 1.05 : .5), g = glatt(.55, .15, s);
    return [h * k[0] * misch(1, .92, g), h * misch(.92, 1, glatt(.3, .9, t)) * k[1] * misch(1, .84, g), h * misch(.90, 1, glatt(.45, .98, t)) * k[2] * misch(1, .80, g)];
  }, (s, t) => { const l = klemme(S.lang / 1.05, .3, 1); return [.03 + .94 * l * s + (f % 3) * .02 * (1 - s), t]; }, s => misch(.0095, .0068, glatt(0, .4, s)) * Math.sqrt(Math.max(.05, 1 - s ** 6)), n => (n[1] - .4 * n[0] < 0 ? 1 : -1));
});
// Gewebe: gespannte Züge von Wange, Nacken, Brust und Arm in die Wurzeln der Häute, Fäden von Saum zu Saum, Tropffäden an Bauch und Säumen
const zwischen = (a, b) => misch(a, b, wuerfel()), streif = i => [misch(s0, s1, (i % 3) / 3), misch(s0, s1, (i % 3 + 1) / 3)], aussen = (_, p) => einheit([p[0] - .02, (p[1] - .37) * .8, 0]), ARM = GELENK.v;
const mischG = (a, b, t) => { const g = {}; for (const [[j, w], f] of [[a, 1 - t], [b, t]]) j.forEach((n, i) => { g[KNOCHEN[n][0]] = (g[KNOCHEN[n][0]] ?? 0) + w[i] * f; }); return G4(Object.entries(g)); };
/** Hinten hängt der Mantel an den Gliedern des Fächers, vorn an Hals und Kopf. */
const mantellast = (p, w) => mischG(vomKern(p), gewichte(...p), glatt(1.8, 2.5, w));
{
  const ab = befall.pos.length / 3, an = (j, i) => MANTEL[klemme(j, 0, MR.length - 1)][klemme(i, 0, MU)].p;
  MANTEL.forEach((z, j) => z.forEach(({ p, falte, w, r }, i) => {
    let n = einheit(quer(an(j + 1, i).map((v, k) => v - an(j - 1, i)[k]), an(j, i + 1).map((v, k) => v - an(j, i - 1)[k]))); if (n[0] > 0) n = n.map(v => -v); if (!j) n = [-1, 0, 0];
    const h = misch(misch(.30, .85, falte ** .8), .95, glatt(.30, .60, r)), hinten = misch(1, .30, glatt(-.15, .55, Math.cos(w))); eckeUV(befall, p, n, [h * hinten, h * hinten * misch(.90, .97, falte), h * hinten * misch(.94, 1, falte)], mantellast(p, w), [.01 + .98 * i / MU, misch(f0, f1, Math.max(.004, r))]);
    if (j < MR.length - 1 && i < MU) { const k = ab + j * (MU + 1) + i; befall.idx.push(k + 1, k + MU + 2, k + MU + 1, k, k + 1, k + MU + 1); }
  }));
}
// Wenige freie Stränge: Die einen lösen sich längs vom Mantel und kreuzen einen Kamm, die anderen spannen sich von Braue und Wange zum Saum der Häute.
for (let i = 0; i < 12; i++) {
  const w0 = misch(.2, 3.9, (i + wuerfel()) / 12), w1 = w0 + zwischen(.10, .30) * (i % 2 ? 1 : -1), r0 = zwischen(.10, .30), r1 = zwischen(.75, .97), B = i % 4 ? zwischen(.0014, .0026) : zwischen(.004, .006), hell = zwischen(.65, 1), P = [], G = [];
  for (let k = 0; k <= 7; k++) { const t = k / 7, w = misch(w0, w1, t), p = mantel(w, misch(r0, r1, t)); p[0] -= .002 + .016 * Math.sin(Math.PI * t); P.push(p); G.push(mantellast(p, w)); }
  let nr = 0; band(befall, P, t => B * (.25 + .9 * Math.sin(Math.PI * t) ** .6), aussen, () => G[nr++], streif(i), { farbe: [hell, hell * .97, hell * .99], versatz: wuerfel() });
}
for (let i = 0; i < 7; i++) {
  const a = stelle(zwischen(-.92, -.80), misch(2.1, .85, (i + wuerfel()) / 7), .001); if (Math.hypot(Math.abs(a[0]) - AUGE[0], a[1] - AUGE[1], a[2] - AUGE[2]) < .080) continue;
  const f = HAUT[['B', 'C', 'D', 'C2', 'A'][i % 5]], c = blaetter[f].ort(zwischen(.10, .42), zwischen(.80, 1)), ga = gewichte(...a), lang = Math.hypot(...a.map((x, k) => x - c[k])), B = zwischen(.0012, .0028), hell = zwischen(.75, 1), P = kurve([a, a.map((x, k) => misch(x, c[k], .5) - (k === 1 ? .12 * lang : k ? 0 : .025)), c], 8), gc = vomKern(c); let nr = 0;
  band(befall, P, t => B * (.7 + 1.4 * (2 * t - 1) ** 4), aussen, () => mischG(ga, gc, nr++ / 8), streif(i), { farbe: [hell, hell * .97, hell * .99], versatz: wuerfel() });
}
// Über das linke Auge hängt von der Braue bis zur Wange eine Hautfalte, sie verdeckt sein oberes Drittel.
{
  const C = [-AUGE[0] - .014, AUGE[1] + .001, AUGE[2]], an = (d, R) => einheit(d).map((v, k) => C[k] + v * R);
  for (const [R, h, B] of [[.0560, 0, .030], [.0588, .24, .034]]) band(befall, kurve([an([-.50, .50 + h, -.72], R), an([-.66, .74 + h, -.12], R + .002), an([-.72, .58 + h, .42], R + .001), an([-.66, .12 + h, .80], R + .002), [-.201, .548 + h * .05, -.900], [-.214, .535 + h * .06, -.845]], 14),
    t => B * (.35 + .75 * Math.sin(Math.PI * klemme(t * .9 + .08))), (_, p) => einheit(p.map((v, k) => v - C[k])), p => gewichte(...p), streif(1), { farbe: [.60, .46, .47], versatz: .3 + h });
}
// Vom Oberarm steigen einzelne Züge in die unteren Häute.
for (let i = 0; i < 9; i++) {
  const s = zwischen(.15, .95), a = [0, 1, 2].map(k => misch(ARM.schulter[k], ARM.ellbogen[k], s) * (k ? 1 : -1) + [-.02, .064, zwischen(-.05, .05)][k]), ende = blaetter[HAUT[['A', 'lappen', 'B'][i % 3]]].ort(zwischen(.12, .34), zwischen(.3, .9)), n = aussen(0, a), m = a.map((x, k) => misch(x, ende[k], .45) + n[k] * zwischen(.01, .03)), B = zwischen(.002, .006);
  band(befall, kurve([a, m, ende], 7), t => B * (.4 + .7 * Math.sin(Math.PI * t)), aussen, p => (Math.hypot(p[0] - a[0], p[1] - a[1], p[2] - a[2]) < .10 ? gewichte(...p) : vomKern(p)), streif(i), { versatz: wuerfel() });
}
// In den Taschen stehen Fäden wie Säulen von der Unterseite der oberen Haut zur Oberseite der unteren, an den Säumen hängen einzelne längere.
const TASCHEN = [['C', 'B', 16], ['D', 'C', 14], ['B', 'A', 14], ['A', 'lappen', 6], ['E', 'D', 6]];
for (const [oben, unten, zahl] of TASCHEN) for (let i = 0; i < zahl; i++) {
  const innen = i % 6 > 0, s = misch(.14, .88, klemme((i + zwischen(-.8, 1.8)) / zahl)), schief = zwischen(-.055, .035), t = innen ? zwischen(.03, .24) : 1, a = blaetter[HAUT[oben]].ort(s, t); let c = null, nah = 9;
  // Das untere Ende liegt senkrecht darunter, etwas nach vorn gezogen.
  for (let k = 0; k <= 40; k++) { const q = blaetter[HAUT[unten]].ort(k / 40, innen ? t : .75), d = Math.abs(q[2] - a[2] - schief) + (q[1] > a[1] ? 1 : 0); if (d < nah) { nah = d; c = q; } }
  if (nah > .05) continue; const lang = Math.hypot(...a.map((x, k) => x - c[k])), B = innen ? (i % 5 ? zwischen(.0018, .0042) : zwischen(.006, .010)) : zwischen(.0014, .0026), hell = innen ? zwischen(.34, .62) : .9, m = a.map((x, k) => misch(x, c[k], .5) + zwischen(-.018, .018));
  band(befall, kurve([a, m, c], 5), u => B * (.55 + 1.3 * Math.abs(2 * u - 1) ** 3), () => [-1, .2, 0], vomKern, streif(i), { farbe: [hell, hell * .95, hell * .84], versatz: wuerfel() });
}
/**
 * Gespinst (D1309): blasse Fadennetze von der Brust und den unteren Häuten zum Vorderlauf. Sie lesen den äusseren Teil des Mantelstreifens, in dem nur die Fäden stehen (`klareHaeute`).
 * `A` und `B` sind zwei Linien, dazwischen hängt das Netz um `ab` durch; das Bild wird quer hin und her gespiegelt, damit seine Zellen ihre Grösse behalten.
 */
const vorderlauf = [[-.300, .285, -.465], [-.338, .235, -.485], [-.345, .160, -.505], [-.338, .085, -.508]], GESPINST = [
  [[-.64, -.60, -.56, -.52].map(z => stelle(z, 1.95 + (z + .64) * 3, .004)), vorderlauf, .020, 8, 8],
  [[-.52, -.48, -.44].map((z, i) => [-.215 - .012 * i, .425 - .012 * i, z]), [[-.285, .335, -.485], [-.350, .318, -.425], [-.365, .290, -.365]], .012, 7, 7],
  [[-.60, -.55, -.50, -.46].map(z => stelle(z, 2.35, .004)), [[-.300, .215, -.475], [-.312, .160, -.490], [-.318, .110, -.492], [-.318, .075, -.490]], .034, 7, 7],
];
GESPINST.forEach(([A, B, ab, L, Q], nr) => {
  const ka = kurve(A, Q).map(p => [...p]), kb = kurve(B, Q).map(p => [...p]), an = (i, j) => { const u = klemme(i, 0, L) / L, q = klemme(j, 0, Q); return ka[q].map((x, k) => misch(x, kb[q][k], u) - (k === 1 ? 1 : k === 0 ? .4 : 0) * ab * Math.sin(Math.PI * u) * (1 + .6 * rau3(q * .7, u * 3, nr))); }, k0 = befall.pos.length / 3;
  for (let i = 0; i <= L; i++) for (let j = 0; j <= Q; j++) {
    let n = einheit(quer(an(i + 1, j).map((v, k) => v - an(i - 1, j)[k]), an(i, j + 1).map((v, k) => v - an(i, j - 1)[k]))); if (n[0] > 0) n = n.map(v => -v);
    const lang = Math.hypot(...ka[j].map((x, k) => x - kb[j][k])), breit = Math.hypot(...an(i, 0).map((x, k) => x - an(i, Q)[k])), w = j / Q * breit / .062 + nr * .4, zack = Math.abs(w - 2 * Math.round(w / 2));
    eckeUV(befall, an(i, j), n, [1, 1, 1], mischG(gewichte(...ka[j]), gewichte(...kb[j]), i / L), [.62 + .1 * nr + i / L * lang / 1.75, misch(f0, f1, .70 + .17 * zack)]);
    if (i < L && j < Q) { const e = k0 + i * (Q + 1) + j; befall.idx.push(e, e + 1, e + Q + 1, e + 1, e + Q + 2, e + Q + 1); }
  }
});
/** Tropffaden: hängt gerade, unten sitzt ein Tropfen. `frei` ist der Platz bis zum Boden, wenn der Bauch schleift. */
const tropf = (a, g, lang, i) => { const l = Math.min(a[1] - .13, lang), B = zwischen(.002, .005); if (l > .015) band(befall, kurve([a, [a[0] - .006, a[1] - l * .45, a[2] + .006], [a[0] - .004, a[1] - l, a[2] + .003]], 5), t => B * (.6 + 1.6 * (1 - t) ** 5 + 1.4 * t ** 7), () => [-1, 0, 0], () => g, streif(i), { versatz: wuerfel() }); };
for (let i = 0; i < 9; i++) { const a = stelle(zwischen(-.70, -.30), zwischen(1.8, 2.6), -.004); tropf(a, gewichte(...a), zwischen(.03, .16), i); }
for (let i = 0; i < 14; i++) { const r = blaetter[[HAUT.lappen, HAUT.A, HAUT.B][i % 3]].rand.filter(x => x.saum), q = r[Math.floor(wuerfel() * r.length)]; tropf(q.p, q.g, i % 3 === 2 ? zwischen(.012, .024) : zwischen(.03, .12), i); }
/** Signalpunkte: einzelne Tropfen auf Säumen und Adern, wenige Millimeter gross. Alle Ecken lesen denselben Bildpunkt, sonst mischt die Grafikkarte die Nachbarstreifen hinein. */
for (let i = 0; i < 44; i++) {
  const r = (i % 4 ? blaetter[i % blaetter.length] : wand).rand, q = r[Math.floor(wuerfel() * r.length)], R = zwischen(.003, .0065), ab = befall.pos.length / 3, { seite } = q;
  for (let v = 0; v <= 3; v++) for (let u = 0; u <= 5; u++) { const a = v / 3 * Math.PI, b = u / 5 * 2 * Math.PI, n = [Math.sin(a) * Math.cos(b), Math.cos(a), Math.sin(a) * Math.sin(b)]; eckeUV(befall, q.p.map((x, k) => x + q.n[k] * seite * R * .5 + n[k] * R), n, [1, 1, 1], q.g, [.5, signalV]); if (v < 3 && u < 5) { const o = ab + v * 6 + u; if (v) befall.idx.push(o, o + 1, o + 6); if (v < 2) befall.idx.push(o + 1, o + 7, o + 6); } }
}
console.log(`Pilzbild: ${Object.values(pilzbild).map(b => (b.length / 1024).toFixed(0)).join(' + ')} KB`);

// ---- Körperkarten
const hautatlas = abwickeln(koerper, 1024, { teil: p => (p[2] < -.74 ? [1, 1.45] : p[2] > .5 ? [2, .8] : p[1] < .14 ? [3, 1.1] : [0, 1]) }), hautbild = await bilder(backe(hautatlas, haut3), { farbeQ: 72, normalQ: 42, rauB: 512, rauQ: 46 }); console.log(`Hautbild: ${Object.values(hautbild).map(b => (b.length / 1024).toFixed(0)).join(' + ')} KB`);

// ---- Clips
const { CLIPS, knochen, ruhe, mess } = baueClips({ KNOCHEN, LAGE, KIEFER, SCHWANZ, SPITZE });

// ---- Datei
const d = new Document(), puffer = d.createBuffer(), szene = d.createScene('Myzelmolch'), acc = (typ, feld) => d.createAccessor().setBuffer(puffer).setType(typ).setArray(feld);
const knoten = {}; for (const [n, e] of KNOCHEN) { knoten[n] = d.createNode(n).setTranslation(ruhe[n].toArray()); if (e) knoten[e].addChild(knoten[n]); }
const figur = d.createNode('Myzelmolch').addChild(knoten.Wurzel); szene.addChild(figur);
const skin = d.createSkin('Myzelmolch').setSkeleton(knoten.Wurzel).setInverseBindMatrices(acc('MAT4', Float32Array.from(KNOCHEN.flatMap(([, , p]) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -p[0], -p[1], -p[2], 1]))));
for (const [n] of KNOCHEN) skin.addJoint(knoten[n]);
/** Der Befall aus der Ferne (D1308): Farbe je Reihe aus dem Bild statt eines Grautons für alles, ohne Fäden und Tropfen und ohne den Mantel dort, wo er in der Nähe durchsichtig ausläuft. */
const fernbefall = (() => {
  const { B, H, farbe } = drei.felder, reihe = Array.from({ length: H }, (_, y) => { const m = [0, 0, 0]; for (let x = 0; x < B; x++) for (let k = 0; k < 3; k++) m[k] += farbe[(y * B + x) * 3 + k] / B; return m; });
  const v = i => befall.uv[i * 2 + 1], zeile = i => Math.min(H - 1, Math.max(0, Math.floor(v(i) * H))), haut = i => v(i) > h0 && v(i) < h1, tuch = i => v(i) > f0 && v(i) < f1, idx = [];
  for (let t = 0; t < befall.idx.length; t += 3) { const e = befall.idx.slice(t, t + 3), m = e.reduce((q, i) => q + (v(i) - f0) / (f1 - f0), 0) / 3; if (e.every(haut) || (e.every(tuch) && m < .52) || e.every(i => !haut(i) && !tuch(i) && v(i) < Math.min(h0, f0, s0))) idx.push(...e); }
  return { ...befall, idx, col: befall.col.map((c, i) => c * reihe[zeile((i - i % 3) / 3)][i % 3]) };
})();
const summe = schreibe(d, figur, skin, [
  { name: 'Koerper', netz: hautatlas.netz, bilder: hautbild, farben: false }, { name: 'Augen', netz: augen, rau: .11 }, { name: 'Befall', netz: befall, bilder: pilzbild, doppelt: true, raster: 4096 },
  { name: 'Koerper_fern', netz: fern(koerper, 3400), rau: .3 }, { name: 'Befall_fern', netz: fern(fernbefall, 2400), rau: .4, doppelt: true },
]);
d.getRoot().listMaterials().find(m => m.getName() === 'Befall').setExtras({ haut: [h0, h1], mantel: [f0, f1], kern: KERN, ansatz: MANTEL[0].map(e => e.p).filter((_, i) => i % 12 === 0).flat().map(v => +v.toFixed(4)) });   // liest `haeuteDurchlicht`
for (const [name, [dauer, pose]] of Object.entries(CLIPS)) {
  const bilder = Math.round(dauer * (dauer > 3 ? 12 : 30)), zeiten = acc('SCALAR', Float32Array.from({ length: bilder + 1 }, (_, i) => i / bilder * dauer)), q = {}, p = {}, clip = d.createAnimation(name);
  for (const [n] of KNOCHEN) { q[n] = []; p[n] = []; }
  mess.rest = 0;
  for (let i = 0; i <= bilder; i++) { pose(i / bilder * dauer); for (const [n] of KNOCHEN) { const b = knochen[n].quaternion.toArray(), v = q[n].slice(-4); q[n].push(...(v.length && v.reduce((s, x, k) => s + x * b[k], 0) < 0 ? b.map(x => -x) : b)); p[n].push(...knochen[n].position.toArray()); } }
  const spur = (n, pfad, typ, werte) => { const s = d.createAnimationSampler().setInput(zeiten).setOutput(acc(typ, Float32Array.from(werte))); clip.addSampler(s).addChannel(d.createAnimationChannel().setTargetNode(knoten[n]).setTargetPath(pfad).setSampler(s)); };
  for (const [n] of KNOCHEN) { if (n !== 'Wurzel') spur(n, 'rotation', 'VEC4', q[n]); if (n === 'Becken' || n === 'Kehle' || n.startsWith('Fuss_')) spur(n, 'translation', 'VEC3', p[n]); }
  if (mess.rest > .001) console.log(`${name}: Der Arm reicht nicht, ${(mess.rest * 1000).toFixed(1)} mm fehlen`);
}
d.getRoot().setExtras({ schrittlaenge: GANG.Walk.weite, takt: GANG.Walk.dauer });
ruhespuren(d.getRoot(), ['Becken']); d.createExtension(EXTTextureWebP).setRequired(true);
await d.transform(resample(), reorder({ encoder: MeshoptEncoder, target: 'size' }), quantize({ pattern: /^(NORMAL|TEXCOORD_0|WEIGHTS_0)$/, quantizeNormal: 10, quantizeTexcoord: 14 }));
d.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
await io.write(ziel, d); console.log(`${ziel}: ${summe} Dreiecke, ${((await stat(ziel)).size / 1024).toFixed(0)} KB`);
