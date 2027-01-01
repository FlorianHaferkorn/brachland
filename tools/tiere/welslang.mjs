/**
 * D1781: Flussvater als ganzes langes Tier im mittleren Durchlass des Betonwehrs. Gerade gebaut (Kopf −z, z = 0 im Durchlass, y = 0 auf dem Spiegel),
 * die Gelenke tragen die Lage: vorn 19 m im See, hinten über die Schwelle auf den Kies. Reines Node.
 *   node tools/tiere/welslang.mjs <ausgabe.glb> [karte=2048] [zelle=.055] [soll=52000]
 * Vorlagen: Körper, Lage und Verwachsung docs/bilder/zielbild/regent-flussvater-lage.jpg und -schwanz.jpg, Haut, Falten, Stäbe und Maul regent-flussvater-haut.jpg;
 * Masse des Kopfs, Lage von Augen, Barteln, Afterflosse nach Fotos lebender Welse (Silurus glanis; nur angesehen, Quellen im Ledger D1781).
 * Abweichung: ein Auge je Seite (das Bild zeigt drei), kein Kirchenbankstück (die Stadt ist trocken, D1772), Höhe des Wehrs aus dem Spiel.
 */
import { readFile, stat } from 'node:fs/promises';
import { Document } from '@gltf-transform/core';
import { EXTMeshoptCompression, EXTTextureWebP } from '@gltf-transform/extensions';
import { prune, quantize, reorder, resample } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import { CatmullRomCurve3, Matrix4, Quaternion, Vector3 } from 'three';
import { mitStreifen } from './befallbau.mjs';
import { ell, glatt, klemme, kurve, misch, mischF, normiere, oberflaeche, rausch, vereine, verringere } from './formnetz.mjs';
import { abwickeln, backe, bilder, eckeUV, einheit, felder, netzUV, quer, rau3, rauP, schreibe, seil } from './hautbau.mjs';
import { dateien } from './tierkoerper.mjs';

const io = await dateien(), ziel = process.argv[2]; if (!ziel) throw new Error('Aufruf: node tools/tiere/welslang.mjs <ausgabe.glb>');
const arg = (n, v) => +(process.argv.find(a => a.startsWith(n + '='))?.slice(n.length + 1) ?? v), KARTE = arg('karte', 2048), ZELLE = arg('zelle', .055), SOLL = arg('soll', 52000), t0 = Date.now();
let saat = 1781; const wuerfel = () => { saat = (saat + 0x6d2b79f5) | 0; let t = Math.imul(saat ^ (saat >>> 15), 1 | saat); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }, zwischen = (a, b) => misch(a, b, wuerfel());

// ---- Lage: x nach Osten, z nach Süden ab Mitte des mittleren Durchlasses, y über dem Spiegel.
const BAHN = [[-16.1, .34, 10.6], [-13.2, .24, 8.2], [-10.33, .14, 5.77], [-7.6, .14, 3.75], [-5, .28, 1.95], [-2.4, .28, .7], [0, .0, 0], [1.7, -.42, -.12], [3.2, -1.42, -.06], [4.75, -2.58, -.02], [6.4, -3.08, -.62], [7.7, -2.96, -1.85], [8.2, -2.74, -3.45], [7.85, -2.78, -5], [7.0, -3.34, -6.25]];
const KURVE = new CatmullRomCurve3(BAHN.map(p => new Vector3(...p)), false, 'centripetal'); KURVE.arcLengthDivisions = 800; const LANG = KURVE.getLength();
let VORN = 0; { let nah = 9; for (let i = 0; i <= 800; i++) { const p = KURVE.getPointAt(i / 800), d = Math.hypot(p.x, p.z); if (d < nah) { nah = d; VORN = i / 800 * LANG; } } }
const Z0 = -VORN, Z1 = LANG - VORN;
/** Rahmen der Lage an der Stelle z: Ort und Achsen (quer, hoch, längs zum Schwanz). */
function rahmen(z) { const s = z - Z0, u = klemme(s / LANG), p = KURVE.getPointAt(u), t = KURVE.getTangentAt(u), q = new Vector3(0, 1, 0).cross(t).normalize(), h = new Vector3().crossVectors(t, q); p.addScaledVector(t, s - u * LANG); return new Matrix4().makeBasis(q, h, t).setPosition(p); }

// ---- Gelenke
const KETTE = [['Leib_0', 0], ['Leib_1', -2.6], ['Leib_2', -5.6], ['Leib_3', -8.8], ['Nacken', -12.0], ['Kopf', -15.2]], HECK = [['Schwanz_1', 1.6], ['Schwanz_2', 3.1], ['Schwanz_3', 4.6], ['Schwanz_4', 6.3], ['Schwanz_5', 8.3], ['Schwanz_6', 10.4], ['Schwanz_7', 12.4]];
const GELENK = [['Wurzel', null, [0, 0, 0]]]; for (const L of [KETTE, HECK]) L.forEach(([n, z], i) => GELENK.push([n, i ? L[i - 1][0] : L === KETTE ? 'Wurzel' : 'Leib_0', [0, 0, z]]));
GELENK.push(['Kiefer', 'Kopf', [0, -.38, Z0 + 2.2]]);
for (const [f, L] of [[-1, 'L'], [1, 'R']]) GELENK.push(['Kiemendeckel_' + L, 'Kopf', [1.75 * f, 0, Z0 + 3.9]], ['Brustflosse_' + L, 'Nacken', [1.62 * f, -.55, Z0 + 5.75]], ['Bartel_' + L, 'Kopf', [1.50 * f, .20, Z0 + .85]], ['Bartelmitte_' + L, 'Bartel_' + L, [2.75 * f, .45, Z0 + .78]], ['Bartelspitze_' + L, 'Bartelmitte_' + L, [4.2 * f, .22, Z0 + 2.4]]);
const NR = Object.fromEntries(GELENK.map((g, i) => [g[0], i])), G = l => normiere(l.map(([n, w]) => [NR[n], w])), ACHSE = [...KETTE].reverse().concat(HECK);
/** Kette längs der Achse, weich von Gelenk zu Gelenk. */
const kette = z => { let i = 0; while (i < ACHSE.length - 2 && z > ACHSE[i + 1][1]) i++; const t = glatt(ACHSE[i][1], ACHSE[i + 1][1], z); return [[ACHSE[i][0], 1 - t], [ACHSE[i + 1][0], t]]; };

// ---- Form. s ab Maulspitze: halbe Breite, Rücken, Bauch.
const PROFIL = [[0, 1.30, .30, .46], [.22, 1.66, .40, .64], [.7, 1.92, .50, .84], [1.7, 2.06, .66, 1.02], [3.4, 2.06, .95, 1.14], [5.2, 1.98, 1.24, 1.22], [7.4, 1.78, 1.56, 1.38], [10, 1.68, 1.70, 1.52], [13.5, 1.66, 1.62, 1.50], [16.5, 1.98, 1.36, 1.56], [19.4, 2.48, 1.50, 1.76], [21.4, 2.44, 2.20, 1.72], [23.4, 2.10, 2.12, 1.52], [25.6, 1.66, 1.78, 1.26], [28, 1.16, 1.28, .96], [30.5, .66, .70, .64], [32.6, .24, .38, .32], [LANG - .4, .11, .28, .20], [LANG, .05, .2, .12]];
function masse(s) { let i = 0; while (i < PROFIL.length - 2 && PROFIL[i + 1][0] < s) i++; const a = PROFIL[i], b = PROFIL[i + 1], q = PROFIL[Math.max(0, i - 1)], e = PROFIL[Math.min(PROFIL.length - 1, i + 2)], h = b[0] - a[0], t = klemme((s - a[0]) / h);
  return [1, 2, 3].map(k => { const ma = i ? (b[k] - q[k]) / (b[0] - q[0]) * h : (b[k] - a[k]), mb = (e[k] - a[k]) / (e[0] - a[0] || 1) * h, t2 = t * t, t3 = t2 * t; return Math.max(.03, (2 * t3 - 3 * t2 + 1) * a[k] + (t3 - 2 * t2 + t) * ma + (3 * t2 - 2 * t3) * b[k] + (t3 - t2) * mb); }); }
/** D1812, nach den Fotos von vorn und von der Seite: Der Mundwinkel liegt kurz vor dem Auge, die Spalte ist breiter als tief, der Unterkiefer dick und steht vor. */
const MAUL = { ecke: 1.5, y: -.10, vor: .16 }, maulhoehe = s => MAUL.y - .16 * glatt(.4, MAUL.ecke, s);
/** Risse in der Flanke, in denen Stäbe und Treibgut stecken: Mitte, Halbmesser. Links liegt die Kiesbank, dort klafft der grosse. */
const RISSE = [[[-1.60, .44, -5.3], [1.02, .92, 2.45]], [[-1.72, -.02, -9.25], [.52, .42, .85]], [[1.62, .30, -5.6], [.74, .56, 1.20]], [[-2.42, .30, 2.05], [.42, .34, .62]]];
/** Rechenstäbe des Wehrs, von oben innen nach unten aussen durch das Fleisch. */
const STAEBE = [[-1, -2.7, .10], [-1, -3.45, -.05], [-1, -4.15, .16], [-1, -4.95, -.12], [-1, -5.75, .08], [-1, -6.7, -.18], [-1, -8.0, .12], [-1, -8.7, -.10], [1, -3.3, .10], [1, -4.6, -.10], [1, -5.4, .14], [1, -6.2, -.06], [1, -7.4, .10]].map(([f, z, k]) => { const o = zwischen(.02, .95) * (wuerfel() < .3 ? .3 : 1), u = zwischen(.05, .5); k += zwischen(-.22, .22); return [[f * zwischen(.62, .82), 1.42 + o, z + k * 1.6], [f * zwischen(1.80, 1.98), -.95 - u, z - k * 1.2]]; });
/** Hautstränge: aus dem Durchlass nach vorn, um die Stäbe herum. Winkel, Halbmesser, Ende vorn, Welle, Seite. */
const STRAENGE = []; for (const f of [-1, 1]) for (let i = 0; i < 11; i++) { const q = i / 10; STRAENGE.push({ f, a: misch(-1.05, 1.40, q) + zwischen(-.07, .07), r: [.20, .11, .16, .25, .12, .19, .10][(i + (f > 0 ? 3 : 0)) % 7] * zwischen(.9, 1.15), v: zwischen(-13.4, -7.6), w: zwischen(.05, .15), l: zwischen(2.6, 4.4), p: zwischen(0, 6.3), dreh: zwischen(-.05, .05) }); }
/** Die Stränge weichen den Rissen aus: Seite, Winkel, Mitte z, Länge, Weg. */
const UMWEG = [[-1, .27, -5.3, 2.2, .52], [-1, .0, -9.25, .8, .26], [1, .20, -5.6, 1.1, .34]];
// Falten hinter dem Mundwinkel laufen am Hals aus.
for (const f of [-1, 1]) for (const [a, r, v, h] of [[-.55, .20, Z0 + 1.8, Z0 + 9], [-.28, .17, Z0 + 2.2, Z0 + 8], [-.86, .19, Z0 + 2.1, Z0 + 8.5], [-.02, .13, Z0 + 2.8, Z0 + 7]]) STRAENGE.push({ f, a, r, v, h, w: .04, l: 3.1, p: a * 9, dreh: 0 });
/** Haut, die über die Kästen gewachsen ist: ein Wulst um den Rumpf jedes Kastens. */
const KRAGEN = [[[.74, 1.22, -2.55], [.62, .42, .80]], [[1.70, .56, 2.30], [.52, .56, .70]]];
const HALT = {}; /** Mitten und Halbmesser aller Stränge im Schnitt bei z. */
function straenge(z) { const k = Math.round(z * 2000); if (HALT.k === k) return HALT.l; const s = klemme(z - Z0, 0, LANG), [w, o, u] = masse(s), l = [];
  for (const t of STRAENGE) { const kurz = t.h !== undefined, hinten = kurz ? t.h : 3.4 + .5 * Math.sin(t.p); if (z < t.v || z > hinten) continue; const ein = glatt(t.v, t.v + (kurz ? 1.2 : 3.5), z), aus = glatt(hinten, hinten - (kurz ? 2.6 : 2.2), z), d = ein * aus; if (d < .02) continue;
    let a = t.a + t.w * Math.sin(z / t.l * 6.283 + t.p) + .4 * t.w * Math.sin(z / t.l * 14.1 + t.p * 2) + t.dreh * (z + 5); for (const [f, m, zm, l, weg] of UMWEG) if (f === t.f && !kurz) { const q = a - m; a += Math.sign(q) * weg * Math.exp(-(((z - zm) / l) ** 4)) * Math.exp(-((q / .55) ** 2)); }
    const c = Math.cos(a), q = Math.sin(a), r = t.r * misch(.35, 1, d) * (1 + .16 * Math.sin(z * 2.1 + t.p * 3)), h = q > 0 ? o : u;
    // Im Durchlass spannt sich der Strang an den Pfeiler und an die Tafel darüber.
    const an = Math.exp(-(((z - .1) / 1.55) ** 2)), tief = 1 - (.015 + .26 * (1 - d)); let x = t.f * w * c * tief, y = h * q * tief; x = misch(x, t.f * misch(2.60, 1.5, glatt(.7, 1.4, a)), an * .94); y = misch(y, q > 0 ? q * 1.02 + .22 * t.f * .9 : q * 1.5, an * .8);
    l.push([x, y, r]); }
  HALT.k = k; HALT.l = l; return l; }
/** Falten im Kleinen, längs; stark um die Verwachsung. */
const falten = (x, y, z, s) => { const w = Math.atan2(y, x), cx = Math.cos(w), cy = Math.sin(w), stark = .085 * glatt(-10, -3, z) * glatt(4.5, .8, z) + .06 * glatt(2.6, 4.2, s) * glatt(9.5, 6, s) * glatt(.5, -.35, y) + .02, n = rausch(cx * 2.6 + 3, cy * 2.6, z * .22 + 5), m = rausch(cx * 6, cy * 6 + 3, z * .4 + 1.2 * rausch(cx, cy, z * .3)), grat = v => 1 - Math.abs(2 * v - 1) * 1.6; return stark * (.55 * grat(n) + .45 * grat(m) - .38); };
const abStab = (x, y, z) => { let m = 9; for (const [A, B] of STAEBE) { if (Math.abs(z - A[2]) > 1 && Math.abs(z - B[2]) > 1) continue; const d0 = B[0] - A[0], d1 = B[1] - A[1], d2 = B[2] - A[2], t = klemme(((x - A[0]) * d0 + (y - A[1]) * d1 + (z - A[2]) * d2) / (d0 * d0 + d1 * d1 + d2 * d2)); m = Math.min(m, Math.hypot(x - A[0] - d0 * t, y - A[1] - d1 * t, z - A[2] - d2 * t)); } return m; };
/** Mundhöhle hinter den Lippen. */
const mundraum = (x, y, z) => ell(x, y, z, [0, maulhoehe(1.45) - .09, Z0 + 1.45], [1.52, .40, 1.25]);
/** Leib ohne Risse und Stränge; damit weiss der Stoff, wie tief eine Stelle liegt. */
function leib(x, y, z) {
  const s = z - Z0 + MAUL.vor * glatt(.02, -.12, y - MAUL.y) * glatt(2.6, 1.1, z - Z0), sk = klemme(s, 0, LANG); let [w, o, u] = masse(sk), e = misch(2.5, 2, glatt(4, 9, sk));
  // Der Leib füllt den Durchlass von Pfeiler zu Pfeiler; die Tafel darüber hängt schief, links tief, rechts hoch.
  /* Ohne den Abzug bliebe am Ende eine Stufe von 4 mm: ein dunkler Strich quer über den Rücken (D1837). */ const an = Math.exp(-(((z - .1) / 1.45) ** 2)) * 1.004 - .004; if (an > 0) { w = misch(w, 2.60, an); o = misch(o, .84, an); u = misch(u, 1.75, an); e = misch(e, 3.2, an); y -= .16 * x * an * glatt(-.4, .4, y); }
  // Auf dem Kies liegt er mit seinem Gewicht: unten flach, dafür breiter.
  const liegt = glatt(4.6, 6.6, z) * glatt(LANG - 1, LANG - 4, sk); if (liegt > 0) { w *= 1 + .10 * liegt; if (y < 0) y -= .55 * liegt * Math.max(0, -y - .62 * u) * (y < -.62 * u ? 1 : 0); }
  const h = y > 0 ? o : u, ax = Math.abs(x) / w, ay = Math.abs(y) / h, k = (ax ** e + ay ** e) ** (1 / e), kopf = Math.max(0, -s, s - LANG);
  const d = (k - 1) * Math.min(w, h) * misch(1, Math.max(w, h) / Math.min(w, h), klemme(ax / (ax + ay + 1e-6)) * (w > h ? 1 : 0) + klemme(ay / (ax + ay + 1e-6)) * (h > w ? 1 : 0)) * .8; /* Stirnseite stumpf statt spitz */ return Math.hypot(Math.max(d, 0), kopf) + (kopf > 0 && d < 0 ? -.17 * (1 - Math.exp(d / .17)) : Math.min(d, 0));
}
const rissmass = (x, y, z) => { let m = 9; for (const [M, R] of RISSE) if (Math.abs(z - M[2]) < R[2] + .8) m = Math.min(m, ell(x, y, z, M, R.map((v, i) => v * (1 + .16 * (rausch(x * 1.7 + i, y * 1.7, z * 1.3) - .5) * 2)))); return m; };
function haut(x, y, z) {
  const s = z - Z0; let d = leib(x, y, z); if (Math.abs(d) > 1.6) return d;
  if (s < 4.2) { // Maul: breite Spalte rund um die Schnauze, Lippenwülste, dahinter die Mundhöhle; der Unterkiefer steht vor.
    const my = maulhoehe(s), q = y - my, da = glatt(MAUL.ecke + .4, MAUL.ecke - .35, s), aussen = d;
    d -= da * (.13 * Math.exp(-(((q - .17) / .13) ** 2)) + .17 * Math.exp(-(((q + .18) / .14) ** 2)));
    const innen = glatt(-.22, -.75, aussen); d = Math.max(d, -Math.max(Math.abs(q) - (.055 + .10 * innen * glatt(.62, 1.15, s)) * da, s - MAUL.ecke - .5 * innen));
    // Dahinter eine gewölbte Mundhöhle: Offen zeigt sie Gaumen, Zungengrund und Schlund statt einer gestreckten Wand.
    d = Math.max(d, -mundraum(x, y, z));
    for (const f of [-1, 1]) { d = vereine(d, ell(x, y, z, [1.66 * f, .36, Z0 + 1.75], [.24, .17, .28]), .22); d = vereine(d, ell(x, y, z, [.62 * f, .42, Z0 + .55], [.10, .10, .13]), .12); d = vereine(d, ell(x, y, z, [1.50 * f, .18, Z0 + .84], [.17, .14, .17]), .12); }
  }
  if (z > -10.5 && z < 3.4) { const r = rissmass(x, y, z); d = vereine(d, 9, .1); d = -vereine(-d, r, .16); d -= .07 * Math.exp(-(((r - .16) / .11) ** 2)); }
  for (const [m, r] of KRAGEN) if (Math.abs(z - m[2]) < 1.6) d = vereine(d, ell(x, y, z, m, r), .24);
  if (z > Z0 + 2 && z < 4.4) { let m = 9; for (const [cx, cy, r] of straenge(z)) { const q = Math.hypot(x - cx, y - cy) - r; m = m > 8 ? q : vereine(m, q, .035); } if (m < 1.5) d = vereine(d, m, .07); }
  if (z > -9.8 && z < -1.8) { const r = abStab(x, y, z); d -= .11 * Math.exp(-(((r - .17) / .085) ** 2)); }
  const kd = s - 5.5 + .55 * (y + .1) ** 2 - .25 * Math.abs(x); if (Math.abs(kd) < 1.2 && y < .75) d += glatt(.75, .3, y) * (.16 * Math.exp(-((kd - .16) ** 2) / .03) - .12 * Math.exp(-((kd + .22) ** 2) / .09));
  return d - falten(x, y, z, s);
}
/** Gewichte: Kette, dazu Unterkiefer und Kiemendeckel. */
function gewicht(x, y, z) {
  const s = z - Z0, l = kette(z), f = x < 0 ? 'L' : 'R', kf = s < 4.2 ? glatt(1, -1, (y - maulhoehe(s)) / misch(.02, .30, glatt(1.3, 2.3, s))) * glatt(3.0, 1.5, s) : 0, kd = s - 5.5 + .55 * (y + .1) ** 2 - .25 * Math.abs(x), kg = s > 3.6 && y < .8 ? glatt(3.9, 5.2, s) * glatt(.05, -.05, kd) * glatt(.5, 1.3, Math.abs(x)) * glatt(.8, .4, y) * .9 : 0, r = 1 - Math.min(1, kf + kg);
  return G([...l.map(([n, w]) => [n, w * r]), ['Kiefer', kf], ['Kiemendeckel_' + f, Math.min(kg, 1 - kf)]]);
}

// ---- Stoff (linear): Rücken dunkel marmoriert, Bauch hell; Stränge fleischig blass und gesprenkelt; Lippen rahmhell mit Rostflecken.
const TON = { tief: [.017, .017, .014], mitte: [.055, .050, .034], gold: [.120, .084, .038], bauch: [.270, .205, .150], strang: [.200, .140, .108], blau: [.125, .096, .098], fleck: [.060, .040, .026], roh: [.120, .036, .028], wund: [.190, .080, .062], tiefe: [.010, .006, .005], lippe: [.330, .245, .165], rost: [.125, .058, .024], moos: [.040, .046, .010] };
function stoff([x, y, z], n) {
  const s = z - Z0, [w, o, u] = masse(klemme(s, 0, LANG)), hoch = y / (y > 0 ? o : u), gross = rau3(x * 1.0, y * 1.2, z * .7), mittel = rau3(x * 3.1, y * 3.1, z * 2.2 + 9), klein = rau3(x * 9, y * 9, z * 6.5), korn = rau3(x * 31, y * 31, z * 27), um = Math.atan2(Math.abs(x) / w, hoch);
  const strich = rau3(z * .9 + um * .5, um * 9 + .5 * mittel, x * 2) * .6 + rau3(z * 2.4, um * 22 + .4 * mittel, x * 2 + 7) * .4;
  let f = mischF(TON.tief, TON.mitte, glatt(-.35, .55, .5 * gross + .5 * mittel + .5 * strich)); f = mischF(f, TON.gold, .50 * glatt(.12, .40, .45 * klein + .42 * rau3(x * 17, y * 17, z * 12) + .30 * strich) * glatt(-.5, .2, hoch));
  const bauch = glatt(.05, -.55, hoch + .25 * mittel + .18 * strich); f = mischF(f, mischF(TON.bauch, TON.fleck, .75 * glatt(.0, .42, .6 * klein + .5 * mittel)), bauch * .85);
  let r = klemme(.24 + .08 * korn - .08 * gross, .12, .5), h = .003 * korn + .010 * klein;
  // Stränge und gespannte Haut an der Verwachsung
  let nah = 9; if (s > 2 && z < 4.4) for (const [cx, cy, q] of straenge(z)) nah = Math.min(nah, Math.hypot(x - cx, y - cy) - q * 1.15);
  const tief = leib(x, y, z), str = glatt(.16, -.04, nah) * glatt(2.2, 4, s) * misch(.55, 1, glatt(-11, -6, z)), quer2 = rau3(z * 7, um * 5, x * 3), laengs = rau3(z * 1.3, um * 34 + mittel, x * 5);
  if (str > 0) { const g = mischF(mischF(TON.strang, TON.blau, klemme(.45 + .9 * mittel)), TON.fleck, .8 * glatt(.12, .45, .55 * klein + .45 * rau3(x * 15, y * 15, z * 10))); f = mischF(f, g.map(v => v * (1 + .28 * laengs)), str * misch(.92, .45, glatt(.35, 1, hoch) * glatt(-3, -8, z))); h += str * (.012 * laengs + .006 * quer2); const rinne = str * glatt(.13, .0, tief) * glatt(-.45, -.1, tief); f = f.map((v, i) => v * misch(1, [.34, .26, .25][i], rinne)); r = misch(r, .17, str * .7); }
  if (z > -10.5 && z < 3.4) { const saum = glatt(.42, .05, rissmass(x, y, z) + .16 * klein); f = mischF(f, mischF(TON.wund, TON.roh, klemme(.5 + mittel)), saum * .8); r = misch(r, .14, saum); }
  const riss = z > -10.5 && z < 3.4 ? glatt(-.16, -.42, tief) * (1 - str * .75) : 0; if (riss > 0) { f = mischF(f, mischF(TON.roh, TON.tiefe, glatt(-.30, -.75, tief)), riss); r = misch(r, .14, riss); }
  // Rost läuft aus den Einstichen der Stäbe, Moos sitzt oben an der Anlage.
  if (z > -9.8 && z < -1.8) { const st = abStab(x, y, z), lauf = glatt(.55, .08, st + .22 * mittel) * (.6 + .4 * glatt(-.2, .4, klein)); f = mischF(f, TON.rost, lauf * .72); f = mischF(f, TON.wund, .75 * glatt(.24, .10, st + .05 * klein)); }
  if (z > -7 && z < 3.4) { const m = glatt(.45, .85, n[1]) * glatt(-7, -2.6, z) * glatt(3.4, 1.6, z) * glatt(-.05, .35, .6 * mittel + .5 * klein + .25 * gross); f = mischF(f, TON.moos.map(v => v * (1 + .5 * korn)), m * .8); r = misch(r, .7, m * .7); h += .015 * m * (.5 + klein); }
  // Falten dunkeln
  const falz = Math.abs(rau3(x * 2.6 + mittel, y * 5, z * 3.6)), fk = glatt(.16, 0, falz) * .5; f = f.map(v => v * (1 - fk) * (1 + .14 * korn)); h -= .008 * fk;
  if (s < 4.0) {
    const my = maulhoehe(s), q = y - my, da = glatt(MAUL.ecke + .45, MAUL.ecke - .3, s), oben = q > 0, l = da * (oben ? glatt(.42, .16, q + .10 * mittel + .06 * klein) : glatt(-.60, -.30, q + .10 * mittel)), pig = glatt(-.02, .34, .50 * klein + .45 * rau3(x * 14, y * 14, z * 14) + .22 * mittel);
    f = mischF(f, mischF(TON.lippe, oben ? [.085, .046, .020] : [.150, .082, .038], pig * (oben ? .82 : .6)), l * .92); r = misch(r, .16, l); h += l * (.004 * korn - .010 * glatt(.10, 0, Math.abs(rau3(x * 7, 3, z * 7))));
    const in2 = Math.max(glatt(-.05, -.17, tief) * glatt(.26, .16, Math.abs(q)) * da, glatt(.12, .02, mundraum(x, y, z)) * glatt(-.05, -.2, tief)); f = mischF(f, mischF([.120, .042, .036], TON.tiefe, glatt(1.2, 2.5, s) * .85), in2);
    const biss = glatt(-.12, -.18, tief) * glatt(-.42, -.34, tief) * glatt(.15, .08, Math.abs(q)) * da * glatt(-.2, .25, rau3(x * 45, y * 40, z * 45)); f = mischF(f, [.36, .28, .20], biss * .8);
  }
  return { f: f.map(v => klemme(v)), r, h };
}
const flossenbild = (u, v) => { const n = 26, q = Math.abs((u * n) % 1 - .5) * 2, strahl = glatt(.50, .95, q), fl = rauP(u * 16, v * 5, 16, 97), k = rauP(u * 64, v * 14, 64, 97, 3); return { f: mischF(mischF([.105, .074, .056], [.205, .148, .112], strahl), [.046, .034, .026], glatt(.0, .6, fl) * .75).map(e => e * (1 + .25 * k) * misch(.75, 1.1, v)), r: .30 + .1 * k, h: 3.4 * strahl + .8 * k }; };
const bartelbild = (u, v) => { const a = rauP(u * 27, v * 2, 27, 2, 5), b = rauP(u * 74, v * 5, 74, 5, 15), k = rauP(u * 90, v * 8, 90, 8, 1), ring = Math.abs(rauP(u * 64, .5, 64, 3, 8)); return { f: mischF([.250, .185, .135], [.120, .080, .056], glatt(-.25, .45, a + .6 * b) * .75).map(q => q * (1 + .14 * k)), r: .24, h: k - .6 * glatt(.08, 0, ring) }; };

// ---- Haut bauen
const flaeche = oberflaeche(haut, [-3.1, -2.6, Z0 - .9], [6.2, 5.0, LANG + 1.4], ZELLE), roh = flaeche.dreiecke.length / 3;
const koerper = verringere(flaeche, haut, (x, y, z) => [glatt(.2, -.5, y), z - Z0 < 5 ? 1 : 0, abStab(x, y, z) < .3 ? 1 : 0], gewicht, SOLL);
console.log(`Länge ${LANG.toFixed(1)} m, vor dem Durchlass ${VORN.toFixed(1)}; ${roh} → ${koerper.idx.length / 3} Dreiecke, ${((Date.now() - t0) / 1000).toFixed(1)} s`);
const atlas = abwickeln(koerper, KARTE, { teil: p => { const s = p[2] - Z0; return s < 4.4 ? [1, 1.7] : p[2] < -9.5 ? [2, .95] : p[2] < 1.5 ? [3, 1.25] : [4, .75]; }, rand: 4, ab: 5 });
const e1 = mitStreifen(backe(atlas, stoff), KARTE / 8, flossenbild), e2 = mitStreifen(e1.felder, KARTE / 32, bartelbild), N = atlas.netz, vb = v => e2.v(e1.v(v)), FL = e1.streifen.map(e2.v), BA = e2.streifen;
N.uv = N.uv.map((v, i) => (i % 2 ? vb(v) : v));
N.col = Array.from({ length: N.pos.length / 3 }, (_, i) => { const p = N.pos.slice(i * 3, i * 3 + 3), n = N.nor.slice(i * 3, i * 3 + 3); let ao = 1; for (const r of [.07, .18, .40]) ao -= .27 * klemme((r - haut(...p.map((v, k) => v + n[k] * r))) / r); const v = klemme(ao, .16, 1); return [v, v, v]; }).flat();

// ---- Flossen: `ort(t, q)` läuft längs t und nach aussen q
const feld = (U, V, ort, gew, bahnen) => { const ab = N.pos.length / 3, P = (i, j) => ort(klemme(i / U), klemme(j / V)); for (let i = 0; i <= U; i++) for (let j = 0; j <= V; j++) { const a = P(i, j), du = P(i + .5, j).map((v, k) => v - P(i - .5, j)[k]), dv = P(i, j + .5).map((v, k) => v - P(i, j - .5)[k]), v = klemme(.55 + .45 * j / V); eckeUV(N, a, einheit(quer(du, dv)), [v, v, v], gew(i / U, j / V, a), [i / U * bahnen, misch(FL[0], FL[1], j / V)]); if (i < U && j < V) { const e = ab + i * (V + 1) + j, g = e + V + 1; N.idx.push(e, g, e + 1, e + 1, g, g + 1); } } };
const amLeib = (t, q, p) => G(kette(p[2]));
feld(170, 5, (t, q) => { const s = misch(14.8, LANG - .45, t), z = Z0 + s, [w, , u] = masse(s), an = Math.exp(-(((z - .1) / 1.3) ** 2)), l = 1.15 * glatt(0, .05, t) * misch(1, .72, glatt(.55, 1, t)) * (1 + .08 * Math.sin(t * 95) * q) * (1 - .8 * an), welle = .10 * Math.sin(t * 34 + q) + .05 * Math.sin(t * 81);
  // Auf dem Kies trägt der Saum nichts: Er legt sich zur Südseite um und liegt flach auf.
  const um = glatt(3.6, 6.2, z), w0 = um * 1.42 * glatt(0, .45, q), seite = um * .55 * w; return [-seite - Math.sin(w0) * q * l + welle * q * l * 1.6 * (1 - um), -u * misch(.93, .80, um) - Math.cos(w0) * q * l * misch(1, .35, um) + welle * q * .5 * um, z + q * l * .55]; }, amLeib, 6);
// Ohne Wasser hält nichts die Schwanzflosse aufrecht: Sie kippt zur selben Seite wie der Saum und liegt auf.
feld(28, 5, (t, q) => { const w = misch(-1.75, 1.75, t), l = .18 + q * 1.30 * (1 - .10 * Math.abs(Math.sin(w)) + .03 * Math.sin(t * 60)), hoch = Math.sin(w) * l * .95, um = 1.22 * glatt(0, .5, q); return [hoch * Math.sin(um) + .04 * Math.sin(t * 11 + q * 2) * q, .03 + hoch * Math.cos(um) - .22 * q * glatt(0, 1, q) + .05 * Math.sin(t * 13) * q, Z1 - .42 + Math.cos(w) * l * .95]; }, amLeib, 1);
feld(12, 4, (t, q) => { const s = 8.7 + t * .85, [, o] = masse(s), l = .95 * Math.sin(Math.PI * misch(.28, .92, t)) ** .8; return [.03 * Math.sin(t * 9) * q, o * .95 + q * l, Z0 + s + q * l * .7]; }, amLeib, .5);
for (const [f, L] of [[-1, 'L'], [1, 'R']]) {
  feld(20, 6, (t, q) => { const w = misch(-.35, 1.15, t), l = q * 2.1 * (1 - .28 * t) * (1 + .03 * Math.sin(t * 40)); return [f * (1.62 + Math.cos(.5) * Math.cos(w) * l * .62), -.55 - .30 * l - .1 * Math.sin(t * 7) * q, Z0 + 5.75 + Math.sin(w) * l + l * .45]; }, (t, q, p) => { const k = glatt(0, .25, q); return G([...kette(p[2]).map(([n, w]) => [n, w * (1 - k)]), ['Brustflosse_' + L, k]]); }, 1);
  feld(12, 4, (t, q) => { const w = misch(-.1, 1.1, t), l = q * .95; return [f * (.62 + Math.cos(w) * l * .7), -1.42 - .25 * l, Z0 + 13.2 + Math.sin(w) * l + l * .4]; }, amLeib, .5);
  const B = kurve([[1.46 * f, .18, Z0 + .86], [2.1 * f, .44, Z0 + .5], [2.9 * f, .46, Z0 + .8], [3.8 * f, .30, Z0 + 1.7], [4.6 * f, .16, Z0 + 3.1], [5.0 * f, .20, Z0 + 5.0]], 36), hell = q => { const v = misch(.6, 1, glatt(0, .15, q)); return [v, v, v]; };
  seil(N, B, t => .018 + .088 * (1 - t) ** .8 + .03 * Math.exp(-t / .05), t => { const q = typeof t === 'number' ? t : .5; return G([['Bartel_' + L, glatt(.36, .16, q)], ['Bartelmitte_' + L, glatt(.16, .36, q) * glatt(.72, .48, q)], ['Bartelspitze_' + L, glatt(.48, .72, q)]]); }, { seiten: 8, streifen: BA, meter: 2.4, farbe: hell, beule: .06, saat: f });
  for (const [P, r] of [[[[.75, -.84, 1.15], [.9, -1.16, 1.0], [1.0, -1.62, 1.4], [1.05, -2.0, 2.0]], .05], [[[.35, -.82, .70], [.42, -1.12, .5], [.45, -1.48, .8], [.5, -1.82, 1.3]], .045]]) seil(N, kurve(P.map(([a, b, c]) => [a * f, b, Z0 + c]), 12), t => r * (1 - .7 * t), G([['Kiefer', 1]]), { seiten: 5, streifen: BA, meter: 1.6, farbe: hell, beule: .08, saat: f * 3 });
}
const hautbild = await bilder(e2.felder, { farbeQ: 78, normalQ: 58, normalB: KARTE, rauB: 512, rauQ: 46 });
console.log(`Haut: ${N.idx.length / 3} Dreiecke, Karten ${Object.values(hautbild).map(b => (b.length / 1024).toFixed(0)).join(' + ')} KB, ${((Date.now() - t0) / 1000).toFixed(1)} s`);

// ---- Augen: klein, bernstein, matt
const augen = netzUV(); for (const f of [-1, 1]) { const m = [1.79 * f, .42, Z0 + 1.70], r = .105, U = 18, V = 12, ab = augen.pos.length / 3, blick = einheit([f * .92, .30, -.25]); for (let i = 0; i <= V; i++) for (let j = 0; j <= U; j++) { const a = i / V * Math.PI, b = j / U * 6.283, n = [Math.sin(a) * Math.cos(b), Math.cos(a), Math.sin(a) * Math.sin(b)], v = n[0] * blick[0] + n[1] * blick[1] + n[2] * blick[2]; eckeUV(augen, m.map((c, k) => c + n[k] * r), n, v > .93 ? [.004, .003, .003] : v > .72 ? mischF([.34, .20, .05], [.16, .09, .03], glatt(.93, .74, v)) : [.05, .035, .025], G([['Kopf', 1]]), [0, 0]); if (i < V && j < U) { const e = ab + i * (U + 1) + j, g = e + U + 1; augen.idx.push(e, e + 1, g, e + 1, g + 1, g); } } }

// ---- Verwachsene Teile der Anlage: Stäbe, Schaltkasten mit Leitungen, Treibgut
const rostbild = (u, v) => { const a = rauP(u * 12, v * 4, 12, 4, 2), b = rauP(u * 48, v * 12, 48, 12, 6), k = rauP(u * 128, v * 32, 128, 32, 9), narbe = glatt(.05, .5, b + .4 * a); return { f: mischF(mischF([.150, .066, .030], [.062, .034, .021], glatt(-.3, .4, a)), [.270, .125, .046], narbe * .6).map(q => q * (1 + .3 * k)), r: .72 + .12 * k, h: 1.6 * narbe + .9 * k }; };
const holzbild = (u, v) => { const a = rauP(u * 5, v * 26, 5, 26, 4), b = rauP(u * 14, v * 64, 14, 64, 8), riss = glatt(.12, 0, Math.abs(rauP(u * 4, v * 9, 4, 9, 11))); return { f: mischF([.215, .170, .122], [.082, .062, .044], glatt(-.3, .4, a + .5 * b)).map(q => q * (1 - .7 * riss)), r: .62, h: 1.2 * b + a - 2.5 * riss }; };
const s1 = mitStreifen(felder(512, 0), 192, rostbild), s2 = mitStreifen(s1.felder, 192, holzbild), RO = s1.streifen.map(s2.v), HO = s2.streifen, T = netzUV(), weiss = v => [v, v, v];
const dunkelAn = p => weiss(klemme(misch(.42, 1, glatt(-.75, -.10, leib(...p))), .42, 1));
for (const [A, B] of STAEBE) { const n = 10, P = Array.from({ length: n + 1 }, (_, i) => A.map((v, k) => misch(v, B[k], i / n) + (k === 2 ? .05 * Math.sin(i * .9 + A[2] * 7) : 0))); seil(T, P, () => .058 + .012 * Math.sin(A[2] * 9), (t, p) => G(kette((p ?? A)[2])), { seiten: 7, streifen: RO, meter: 1.1, farbe: (t, p) => dunkelAn(p), beule: .10, saat: A[2] }); const o = P[0], r = .066; const ab = T.pos.length / 3, dir = einheit(A.map((v, k) => v - B[k])); for (let j = 0; j < 7; j++) { const w = j / 7 * 6.283; eckeUV(T, [o[0] + Math.cos(w) * r, o[1], o[2] + Math.sin(w) * r], dir, weiss(.9), G(kette(o[2])), [.5 + .04 * Math.cos(w), misch(...RO, .5 + .1 * Math.sin(w))]); } for (let j = 1; j < 6; j++) T.idx.push(ab, ab + j + 1, ab + j); }
/** Quader an `m`, gedreht um `d` (Euler x, y, z), halbe Masse `h`; `offen` verzieht die Enden. */
const quader = (m, d, h, streifen, meter, farbe = dunkelAn) => { const q = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), d[1]).multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), d[0])).multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), d[2])), dreh = v => new Vector3(...v).applyQuaternion(q).toArray(), g = G(kette(m[2])), vs = wuerfel();
  for (let a = 0; a < 3; a++) for (const e of [-1, 1]) { const b = (a + 1) % 3, c = (a + 2) % 3, ab = T.pos.length / 3, lang = h[b] > h[c] ? b : c, kurz = lang === b ? c : b; for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const p = [0, 0, 0], n = [0, 0, 0]; p[a] = e * h[a]; p[b] = i * h[b]; p[c] = j * h[c]; n[a] = e; const o = dreh(p).map((v, k) => v + m[k]); eckeUV(T, o, dreh(n), farbe(o), g, [vs + p[lang] / meter, misch(...streifen, klemme(.5 + p[kurz] / meter * 2.6 + (vs - .5) * .2))]); } T.idx.push(...(e > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]).map(v => v + ab)); } };
// Zerdrückte Kiste und Bretter im grossen Riss, eine Bohle ragt heraus
for (const [m, d, h] of [[[-1.24, .92, -5.15], [.10, .06, .42], [.05, .13, 1.45]], [[-1.36, .62, -5.30], [.04, .10, .30], [.05, .14, 1.62]], [[-1.42, .32, -5.20], [.12, .04, .22], [.05, .13, 1.55]], [[-1.44, .04, -5.45], [-.05, .12, .10], [.05, .14, 1.40]], [[-1.30, .46, -6.15], [1.42, .1, .3], [.06, .10, .72]], [[-1.30, .46, -4.35], [1.66, .2, .3], [.06, .10, .70]], [[-1.66, .30, -6.30], [-.42, .42, .1], [.055, .14, 1.25]], [[-1.58, .62, -4.10], [.62, -.26, .4], [.05, .11, .95]], [[-1.50, -.05, -9.20], [.5, .3, .2], [.05, .11, .75]], [[1.42, .32, -5.55], [.3, -.3, -.3], [.05, .11, .80]], [[1.38, .10, -5.75], [-.4, -.2, -.2], [.05, .10, .70]]]) quader(m, d, h, HO, 1.3);
// Schaltkasten der Schützsteuerung, halb im Rücken; Leitungen tauchen in die Haut
{ const m = [.78, 1.36, -2.55]; quader(m, [.10, .22, -.34], [.30, .52, .40], RO, 3.0); quader([m[0] + .22, m[1] + .52, m[2] + .02], [.10, .22, -.34], [.34, .03, .45], RO, 2.6); quader([m[0] + .30, m[1] + .02, m[2] - .06], [.10, .22, -.34], [.03, .38, .28], RO, 2.2);
  // Klemmkasten hinten am Nordpfeiler (`ort-wehr-hinten.jpg`), Haut darüber gewachsen
  { const k = [1.86, .96, 2.34]; quader(k, [.06, -.10, .16], [.42, .52, .54], RO, 3.0); quader([k[0] + .05, k[1], k[2] + .56], [.06, -.10, .16], [.34, .44, .03], RO, 2.2); }
  for (const [i, [x, y, z]] of [[-.15, .95, -4.6], [.45, 1.15, -5.3], [1.30, .55, -4.0], [-.55, 1.05, -3.6]].entries()) seil(T, kurve([[m[0] - .1 + i * .07, m[1] + .25, m[2] - .30], [misch(m[0], x, .35), 1.86 - i * .06, misch(m[2], z, .4)], [misch(m[0], x, .75), 1.62 - .1 * i, misch(m[2], z, .75)], [x, y, z]], 12), () => .042, (t, p) => G(kette((p ?? m)[2])), { seiten: 6, streifen: RO, meter: .9, farbe: () => weiss(.5), beule: .05, saat: i }); }
const teilbild = await bilder(s2.felder, { farbeQ: 62, normalQ: 50, rauQ: 40, rauB: 256 });

// ---- Datei: gerade gebunden, in Ruhe auf der Lagebahn
const d = new Document(), puffer = d.createBuffer(), szene = d.createScene('Flussvater'), knoten = {}, WELT = {};
const lageVon = ([n, , o]) => { const m = n === 'Wurzel' ? new Matrix4() : rahmen(o[2]); return n === 'Wurzel' ? m : m.multiply(new Matrix4().makeTranslation(o[0], o[1], 0)); };
for (const g of GELENK) { const [n, e] = g, W = WELT[n] = lageVon(g), l = (e ? WELT[e].clone().invert() : new Matrix4()).multiply(W), t = new Vector3(), q = new Quaternion(), s = new Vector3(); l.decompose(t, q, s); knoten[n] = d.createNode(n).setTranslation(t.toArray()).setRotation(q.toArray()); if (e) knoten[e].addChild(knoten[n]); }
szene.addChild(knoten.Wurzel); const skin = d.createSkin('Skelett').setSkeleton(knoten.Wurzel).setInverseBindMatrices(d.createAccessor().setBuffer(puffer).setType('MAT4').setArray(Float32Array.from(GELENK.flatMap(([, , o]) => new Matrix4().makeTranslation(...o).invert().toArray())))); for (const [n] of GELENK) skin.addJoint(knoten[n]);

// ---- Bewegung. Drehvektoren im eigenen Raum der Gelenke (Radiant): +x hebt, was davor liegt, +y schwenkt es nach links, +z rollt.
// Vorlagen: Ausfall Cucherousset u. a. 2012 (PLOS ONE 7(12) e50840, CC BY): Welse werfen den Vorderleib in unter 1 bis 4 s aufs Ufer, vorher richten sie die Oberkieferbarteln auf.
// Sterben: Reihenfolge der Zeichen nach WOAH, Aquatic Animal Health Code, Kapitel Betäuben und Töten von Fischen: erst enden gezielte Bewegungen, dann das Gleichgewicht, zuletzt die
// Kiemen. Schlaguhr: Der Treffer liegt genau am Ende der Ansage (`content/regentenkampf/flussvater.json`). Abweichung (D398): Ein Tier dieser Masse schlüge langsamer; die Kampfwerte bleiben.
const REGELN = JSON.parse(await readFile('content/regentenkampf/flussvater.json', 'utf8')), ZEIT = Object.fromEntries(REGELN.schlaege.map(k => [k.move, [k.vorlauf, k.aktiv, k.erholung]])), kampf = {}, NULL = [0, 0, 0];
const VERLAUF = { s: q => q * q * (3 - 2 * q), f: q => q * q, a: q => 1 - (1 - q) ** 2 }, plus = (...l) => [0, 1, 2].map(k => l.reduce((a, v) => a + (v?.[k] ?? 0), 0));
const spurwert = (S, t) => { let i = 1; while (i < S.length - 1 && t > S[i][0]) i++; const a = S[i - 1], b = S[i], q = VERLAUF[b[2] ?? 's'](klemme((t - a[0]) / (b[0] - a[0]))); return a[1].map((v, k) => v + (b[1][k] - v) * q); };
const RUHE = Object.fromEntries(GELENK.map(([n]) => [n, new Quaternion().fromArray(knoten[n].getRotation())])), VORNE = ['Leib_1', 'Leib_2', 'Leib_3', 'Nacken', 'Kopf'], HINTEN = HECK.map(h => h[0]);
/** Clip aus einer Funktion der Zeit: je Gelenk ein Drehvektor. Nur bewegte Gelenke bekommen eine Spur. */
function clip(name, T, stelle, takt = 15, marken = []) {
  const zeit = [...new Set([...Array.from({ length: Math.round(T * takt) + 1 }, (_, i) => i * T / Math.round(T * takt)), ...marken])].sort((a, b) => a - b), D = zeit.map(stelle), a = d.createAnimation(name), ein = d.createAccessor().setBuffer(puffer).setType('SCALAR').setArray(Float32Array.from(zeit));
  for (const n of new Set(D.flatMap(o => Object.keys(o)))) { let vor = null; const w = D.flatMap(o => { const v = o[n] ?? NULL, l = Math.hypot(...v), q = RUHE[n].clone(); if (l > 1e-7) q.multiply(new Quaternion().setFromAxisAngle(new Vector3(...v).divideScalar(l), l)); if (vor && vor.dot(q) < 0) q.set(-q.x, -q.y, -q.z, -q.w); vor = q; return q.toArray(); });
    const s = d.createAnimationSampler().setInput(ein).setOutput(d.createAccessor().setBuffer(puffer).setType('VEC4').setArray(Float32Array.from(w))).setInterpolation('LINEAR'); a.addSampler(s).addChannel(d.createAnimationChannel().setTargetNode(knoten[n]).setTargetPath('rotation').setSampler(s)); } }
/** Verteilt einen Schwung über den Vorderleib; der Anteil je Gelenk wächst nach vorn, die Bewegung läuft vom Durchlass zum Kopf (`spaet` Sekunden je Gelenk). */
const leibspur = (S, t, spaet = 0, anteil = [.5, .8, 1, 1.1, 1.2]) => Object.fromEntries(VORNE.map((n, i) => [n, spurwert(S, t + (VORNE.length - 1 - i) * spaet).map(v => v * anteil[i])]));
const maul = (S, t) => ({ Kiefer: [-spurwert(S.map(([a, w, v]) => [a, [w, 0, 0], v]), t)[0], 0, 0] }), deckel = (S, t) => { const w = spurwert(S.map(([a, w, v]) => [a, [w, 0, 0], v]), t)[0]; return { Kiemendeckel_R: [0, w, 0], Kiemendeckel_L: [0, -w, 0] }; };
/** Barteln: aufgerichtet (`hoch`) und nachschleppend gegen den Schwung. */
const bart = (hoch, zug = 0) => Object.fromEntries([['R', 1], ['L', -1]].flatMap(([L, f]) => [['Bartel_' + L, [0, zug * .5, .42 * f * hoch]], ['Bartelmitte_' + L, [.10 * hoch, zug, .20 * f * hoch]], ['Bartelspitze_' + L, [.18 * hoch, zug * 1.3, .10 * f * hoch]]])), brust = w => ({ Brustflosse_R: [0, 0, w], Brustflosse_L: [0, 0, -w] });
{ // Ruhe, 24 s: acht Atemzüge (rund zwanzig je Minute beim Menschenwels, die Szene verlangsamt nach Masse); Maul saugt, die Deckel folgen. Der Schwanz schwingt aus.
  const T = 24, w = t => t / T * 2 * Math.PI; clip('Ruhe', T, t => { const o = {}, zug = (t / T * 8) % 1, auf = Math.max(0, Math.sin(zug * 2 * Math.PI)) ** 1.5, raus = Math.max(0, Math.sin((zug - .30) * 2 * Math.PI)) ** 1.5; VORNE.forEach((n, i) => { o[n] = [.004 * Math.sin(w(t) * 2 - i * .8), .010 * Math.sin(w(t) * 2 - i * .7), .006 * Math.sin(w(t) * 3 + i)]; });
    HINTEN.forEach((n, i) => { if (i > 3) o[n] = [0, .020 * (i - 3) * Math.sin(w(t) * 3 - i * .9), 0]; }); /* Gebaut ist das Maul einen Spalt offen, damit es aufgehen kann; in Ruhe liegt der Unterkiefer an. */ o.Kiefer = [.048 - .062 * auf, 0, 0]; o.Kiemendeckel_R = [0, .10 * raus, 0]; o.Kiemendeckel_L = [0, -.10 * raus, 0]; Object.assign(o, brust(.10 * Math.sin(w(t) * 4)));
    for (const [L, f, p] of [['R', 1, 0], ['L', -1, 1.9]]) { o['Bartel_' + L] = [0, .07 * Math.sin(w(t) * 3 + p), .05 * f * Math.sin(w(t) * 2 + p)]; o['Bartelmitte_' + L] = [.03 * Math.sin(w(t) * 3 + p), .10 * Math.sin(w(t) * 3 + p - .8), 0]; o['Bartelspitze_' + L] = [.05 * Math.sin(w(t) * 3 + p - 1), .14 * Math.sin(w(t) * 3 + p - 1.6), 0]; } return o; }, 5); }
const angriff = (name, zeiten, stelle) => { const T = zeiten.reduce((a, b) => a + b, 0); kampf[name] = zeiten; clip(name, T, t => { const o = stelle(t), aus = glatt(T, T - .3, t) * glatt(0, .12, t); return Object.fromEntries(Object.entries(o).map(([n, v]) => [n, v.map(x => x * aus)])); }, 20, [zeiten[0]]); };
for (const [L, f] of [['L', 1], ['R', -1]]) { // Seitlicher Schlag: Der Vorderleib krümmt sich zur Gegenseite, dann schnellt er herum und klatscht auf.
  const [v, a, n] = ZEIT.wehrschlag, T = v + a + n; angriff('Wehrschlag_' + L, ZEIT.wehrschlag, t => ({ ...leibspur([[0, NULL], [.55, [.018, -.052 * f, .02 * f]], [v - .42, [.022, -.058 * f, .02 * f]], [v, [-.012, .082 * f, -.03 * f], 'f'], [v + a, [-.014, .088 * f, -.03 * f], 'a'], [v + a + .35, [-.010, .070 * f, -.02 * f]], [T, NULL]], t, .03), ...maul([[0, 0], [.6, .12], [v - .1, .34], [v + .06, .05, 'f'], [T, 0]], t), ...deckel([[0, 0], [.6, .05], [v, .30], [v + .5, .12], [T, 0]], t), ...bart(spurwert([[0, NULL], [.35, [1, 0, 0]], [v, [.5, 0, 0]], [T, NULL]], t)[0], .5 * f * spurwert([[0, NULL], [v - .3, NULL], [v, [-1, 0, 0]], [v + .4, [.4, 0, 0]], [T, NULL]], t)[0]), ...brust(.5 * spurwert([[0, NULL], [.5, [1, 0, 0]], [v, [-.6, 0, 0], 'f'], [T, NULL]], t)[0]) })); }
{ const [v, a, n] = ZEIT.wehrschlag, T = v + a + n; // Wer an der Flanke steht: Der Leib hebt sich zum Buckel und schlägt der Länge nach auf.
  angriff('Wehrschlag_S', ZEIT.wehrschlag, t => { const h = spurwert([[0, NULL], [.6, [1, 0, 0]], [v - .30, [1.05, 0, 0]], [v, [-.18, 0, 0], 'f'], [v + a, [-.10, 0, 0], 'a'], [T, NULL]], t)[0]; return { Leib_1: [.075 * h, 0, 0], Leib_2: [.020 * h, 0, .03 * h], Leib_3: [-.060 * h, 0, .03 * h], Nacken: [-.050 * h, 0, 0], Kopf: [-.020 * h, 0, 0], ...maul([[0, 0], [.6, .08], [v, .22], [T, 0]], t), ...deckel([[0, 0], [v, .26], [T, 0]], t), ...brust(.7 * h) }; }); }
{ const [v, a, n] = ZEIT.stauwelle, T = v + a + n; // Ausfall nach vorn: Barteln auf, Vorderleib hoch, Maul weit offen, dann fällt alles und schiebt die Welle.
  angriff('Stauwelle', ZEIT.stauwelle, t => ({ ...leibspur([[0, NULL], [.70, [.066, 0, 0]], [v - .60, [.070, 0, 0]], [v, [-.024, 0, 0], 'f'], [v + a, [-.016, 0, 0], 'a'], [v + a + .5, [-.012, 0, 0]], [T, NULL]], t), ...maul([[0, 0], [.7, .30], [v - .30, .46], [v + .03, .02, 'f'], [T, 0]], t), ...deckel([[0, 0], [v - .1, .04], [v + .05, .42, 'f'], [v + .6, .25], [T, 0]], t), ...bart(spurwert([[0, NULL], [.5, [1.2, 0, 0]], [v - .3, [1.2, 0, 0]], [v, [-.2, 0, 0], 'f'], [T, NULL]], t)[0]), ...brust(spurwert([[0, NULL], [.8, [.8, 0, 0]], [v, [-.5, 0, 0], 'f'], [T, NULL]], t)[0]) })); }
{ const [v, a, n] = ZEIT.schlickgriff, T = v + a + n; // Er wälzt sich: Eine Welle läuft durch den Vorderleib, die Brustflossen schlagen links und rechts in den Schlick.
  angriff('Schlickgriff', ZEIT.schlickgriff, t => { const k = glatt(.1, .7, t) * glatt(T - .1, v + a + .1, t), o = {}; VORNE.forEach((g, i) => { o[g] = [.012 * k * glatt(v, v - .3, t), .062 * k * Math.sin((t - v) * 7.5 - i * .85 + 1.6), .05 * k * Math.sin((t - v) * 7.5 - i * .5)]; }); return { ...o, ...maul([[0, 0], [.5, .16], [v, .20], [T, 0]], t), ...deckel([[0, 0], [.6, .2], [v, .1], [v + .4, .24], [T, 0]], t), ...bart(.5 * k, .3 * k * Math.sin((t - v) * 7.5)), ...brust(spurwert([[0, NULL], [.7, [1, 0, 0]], [v - .25, [1.05, 0, 0]], [v, [-.7, 0, 0], 'f'], [T, NULL]], t)[0]) }; }); }
{ const [v, a, n] = ZEIT.klaerstrom, T = v + a + n; // Saugen wie beim Fressen: Maul weit auf, Kiemen zu; dann schnappt es zu und die Deckel drücken alles hinaus.
  angriff('Klaerstrom', ZEIT.klaerstrom, t => { const b = glatt(v - .5, v, t) * glatt(v + 1.0, v + .1, t); return { ...leibspur([[0, NULL], [.9, [.020, 0, 0]], [v - .15, [.024, 0, 0]], [v + .15, [-.010, 0, 0]], [T, NULL]], t), ...maul([[0, 0], [.8, .44], [v - .16, .50], [v, .02, 'f'], [T, 0]], t), ...deckel([[0, 0], [v - .1, .01], [v + .02, .55, 'f'], [v + .7, .40 ], [T, 0]], t), ...bart(.8 * glatt(0, .6, t) * glatt(T, v, t), .10 * b * Math.sin(t * 24)) }; }); }
{ const T = REGELN.betaeubt; angriff('Betaeubt', [T], t => { const s = spurwert([[0, NULL], [.55, [1, 0, 0], 'f'], [.68, [.9, 0, 0], 'a'], [.8, [1, 0, 0]], [T - .55, [1, 0, 0]], [T, NULL]], t)[0]; return { ...Object.fromEntries(VORNE.map((g, i) => [g, [-.010 * s, .012 * s * (i % 2 ? 1 : -1), .085 * s]])), ...maul([[0, 0], [.4, .20], [.9, .10], [1.3, .26], [1.8, .10], [T, 0]], t), ...deckel([[0, 0], [.5, .24], [1.1, .10], [1.55, .30], [T, 0]], t), ...bart(-.35 * s) }; }); }
{ const T = REGELN.umschalten; angriff('Umschalten', [T], t => { const k = glatt(0, .6, t) * glatt(T, 1.9, t); return { ...Object.fromEntries(VORNE.map((g, i) => [g, [.030 * k, .018 * k * Math.sin(t * 9 - i), .010 * k * Math.sin(t * 23 + i)]])), ...maul([[0, 0], [.5, .40], [1.9, .36], [T, 0]], t), ...deckel([[0, 0], [.55, .50], [1.9, .45], [T, 0]], t), ...bart(1.1 * k, .08 * k * Math.sin(t * 25)), ...brust(.8 * k) }; }); }
{ // Auftritt (D1789, `szenen.md` Szene 1, 5): Er reisst sich vom Ufer los, hebt den Vorderleib aus dem Wasser und lässt sich fallen. Fallhöhe des Kopfs rund 5 m, dafür 1,05 s (freier Fall).
  // Vorlage ist der Ausfall aus Cucherousset u. a. 2012; Abweichung (D398): Kein Wels dieser Masse hält sich so weit über Wasser, der Pilz trägt ihn einen Augenblick lang.
  const v = 4.35, a = .15, n = 2.1, T = v + a + n; angriff('Aufbaeumen', [v, a, n], t => { const riss = Math.exp(-(((t - .28) / .20) ** 2)), k = glatt(.3, 1.4, t) * glatt(T, v, t); return { ...leibspur([[0, NULL], [.35, [-.006, 0, 0]], [2.9, [.130, 0, 0]], [v - 1.05, [.134, 0, 0]], [v, [-.022, 0, 0], 'f'], [v + a, [-.016, 0, 0], 'a'], [v + a + .6, [-.010, 0, 0]], [T, NULL]], t, .02),
    Nacken: plus(leibspur([[0, NULL], [2.9, [.130, 0, 0]], [v - 1.05, [.134, 0, 0]], [v, [-.022, 0, 0], 'f'], [T, NULL]], t).Nacken, [0, .05 * riss, .04 * riss]), ...maul([[0, 0], [.3, .10], [2.6, .42], [v - .35, .50], [v + .05, .04, 'f'], [T, 0]], t), ...deckel([[0, 0], [2.4, .32], [v - .1, .10], [v + .08, .45, 'f'], [v + .9, .16], [T, 0]], t), ...bart(1.25 * k, .10 * k * Math.sin(t * 4)), ...brust(.8 * k) }; }); }
{ // Sterben, 17 s (D1789, Szene 1, 7): Der Kopf liegt auf, die Fäden erlöschen vom Kopf zum Schwanz (`FADENTOD`, Szene). Dann bäumt er sich ein letztes Mal, schlägt auf, der Schlag läuft durch den Leib ins
  // Wehr, und alles an ihm lässt los: erst die Bewegung, dann das Gleichgewicht, zuletzt die Kiemen (WOAH, s. o.). Der Aufschlag steht als zweite Zeit im Modell.
  const T = 17, schlag = 10.45, ZUEGE = [[.6, .30], [2.7, .30], [5.4, .25], [9.2, .30], [12.4, .13]], atem = (t, nach) => ZUEGE.reduce((m, [z, w]) => m + w * Math.exp(-(((t - z - nach) / .42) ** 2)), 0); kampf.Sterben = [T, schlag];
  clip('Sterben', T, t => { const l = leibspur([[0, NULL], [1.3, [-.010, 0, 0]], [7.8, [-.014, 0, 0]], [9.4, [.074, 0, 0]], [schlag - .80, [.076, 0, 0]], [schlag, [-.024, 0, 0], 'f'], [schlag + .5, [-.014, 0, 0]], [schlag + 1.3, [-.026, 0, 0]], [T, [-.034, 0, 0]]], t, .02), roll = glatt(11.2, 15.8, t), stoss = t > schlag ? Math.exp(-(t - schlag) * 1.7) : 0, o = {};
    VORNE.forEach((g, i) => { o[g] = plus(l[g], [0, .008 * roll, .115 * roll]); });
    // Der Stoss läuft vom Durchlass nach hinten; die Flosse klatscht zuletzt auf den Kies.
    HINTEN.forEach((g, i) => { const q = Math.max(0, t - schlag - .10 * i); o[g] = [(t > schlag + .10 * i ? -.045 * Math.exp(-q * 2.6) * Math.sin(q * 9) : 0), i > 2 ? .012 * stoss * (i - 2) * Math.sin(q * 6) : 0, .02 * roll * (i > 2 ? 1 : 0)]; });
    const ein = glatt(0, .15, t), schlaff = glatt(12.5, 15.5, t); o.Kiefer = [-ein * (atem(t, 0) + .06 * glatt(.5, 2, t) + .12 * schlaff), 0, 0]; const w = ein * (atem(t, .35) * 1.1 + .16 * schlaff); o.Kiemendeckel_R = [0, w, 0]; o.Kiemendeckel_L = [0, -w, 0];
    return { ...o, ...bart(.8 * glatt(7.8, 9.2, t) * glatt(schlag + .8, schlag, t) - .45 * glatt(11, 14, t) - .2 * glatt(0, 2, t) * glatt(9, 7.8, t)), ...brust(.4 * glatt(7.8, 9.2, t) * glatt(schlag + .5, schlag, t) - .35 * roll) }; }, 10, [schlag]); }

const summe = schreibe(d, szene, skin, [{ name: 'Haut', netz: N, bilder: hautbild, doppelt: true, raster: 1024 }, { name: 'Augen', netz: augen, rau: .06, raster: 2048 }, { name: 'Anlage', netz: T, bilder: teilbild, raster: 1024 }]);
// Wasserlinie (`src/world/welswasser.ts`): Spanten des Vorderleibs vom Maul bis an den Pfeiler, dazu Fäden, die von Barteln und Strängen tropfen.
const rund3 = v => Math.round(v * 1e3) / 1e3;
const wasser = { spanten: [], gelenke: [], faeden: [] };
for (let i = 0; i < 34; i++) { const z = misch(Z0 + .05, -1.5, (i / 33) ** 1.25), [b, o, u] = masse(z - Z0); wasser.spanten.push([z, 0, b, o, u, 2.1, b * .94].map(rund3)); wasser.gelenke.push(kette(z).filter(([, w]) => w > .004).map(([n, w]) => [n, rund3(w)])); }
for (const [L, f] of [['R', 1], ['L', -1]]) { for (let i = 0; i < 5; i++) wasser.faeden.push(['Bartelmitte_' + L, ...[(2.8 + .3 * i) * f, .40 - .05 * i, Z0 + .80 + .33 * i].map(rund3), 1.4]); for (let i = 0; i < 9; i++) { const z = -2 - i * 1.15, [b] = masse(z - Z0); wasser.faeden.push([kette(z).sort((a, c) => c[1] - a[1])[0][0], ...[(b + .12) * f, .55 + .25 * Math.sin(i * 2.4 + f), z].map(rund3), 1.6]); } }
szene.listChildren().find(k => k.getName() === 'Haut').setExtras({ wasser, kampf, vorn: +VORN.toFixed(3), lang: +LANG.toFixed(3) });
d.createExtension(EXTTextureWebP).setRequired(true); d.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
await d.transform(prune({ keepLeaves: true, keepAttributes: true }), resample(), reorder({ encoder: MeshoptEncoder, target: 'size' }), quantize({ pattern: /^(NORMAL|TEXCOORD_0|WEIGHTS_0)$/, quantizeNormal: 10, quantizeTexcoord: 14 }));
await io.write(ziel, d); console.log(`${ziel}: ${summe} Dreiecke, ${GELENK.length} Gelenke, ${((await stat(ziel)).size / 1024).toFixed(0)} KB, ${((Date.now() - t0) / 1000).toFixed(1)} s`);
