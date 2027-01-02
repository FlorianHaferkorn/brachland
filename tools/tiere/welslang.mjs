/**
 * D1781: Flussvater als ganzes langes Tier im mittleren Durchlass des Betonwehrs. Gerade gebaut (Kopf −z, z = 0 im Durchlass, y = 0 auf dem Spiegel),
 * die Gelenke tragen die Lage: vorn 19 m im See, hinten über die Schwelle auf den Kies. Reines Node.
 *   node tools/tiere/welslang.mjs <ausgabe.glb> [karte=2304] [zelle=.055] [soll=54800]
 * Vorlagen: Körper, Lage und Verwachsung docs/bilder/zielbild/regent-flussvater-lage.jpg und -schwanz.jpg, Haut, Falten, Stäbe und Maul regent-flussvater-haut.jpg;
 * D1830: Umrisse nach regent-flussvater-{kopf,heck}-spiel.jpg, auf feste Wehrpunkte ausgerichtet (.cache/bilder/D1830/r3/).
 * Fotos .cache/vorlagen-flussvater/wels-{kopf,vorn,portraet,frei}.jpg und Zielbild ort-wehr-hinten.jpg.
 * Masse des Kopfs, Lage von Augen, Barteln, Afterflosse nach Fotos lebender Welse (Silurus glanis; nur angesehen, Quellen im Ledger D1781).
 * Abweichung: ein Auge je Seite (das Bild zeigt drei), kein Kirchenbankstück (die Stadt ist trocken, D1772), Höhe des Wehrs aus dem Spiel.
 */
import sharp from 'sharp';
import { homedir } from 'node:os';
import { readFile, stat, writeFile } from 'node:fs/promises';
import { Document } from '@gltf-transform/core';
import { EXTMeshoptCompression, EXTTextureWebP } from '@gltf-transform/extensions';
import { prune, quantize, reorder, resample } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import { CatmullRomCurve3, Matrix4, Quaternion, Ray, Vector3 } from 'three';
import { mitStreifen } from './befallbau.mjs';
import { ell, glatt, klemme, kurve, misch, mischF, normiere, oberflaeche, rausch, vereine, verringere } from './formnetz.mjs';
import { abwickeln, backe, bilder, eckeUV, einheit, felder, netzUV, quer, rau3, rauP, schreibe, seil } from './hautbau.mjs';
import { dateien } from './tierkoerper.mjs';

const io = await dateien(), ziel = process.argv[2]; if (!ziel) throw new Error('Aufruf: node tools/tiere/welslang.mjs <ausgabe.glb>');
const arg = (n, v) => +(process.argv.find(a => a.startsWith(n + '='))?.slice(n.length + 1) ?? v), KARTE = arg('karte', 2304), ZELLE = arg('zelle', .055), SOLL = arg('soll', 54800), t0 = Date.now();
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
const PROFIL = [[0, 1.96, .55, .82], [.26, 2.00, .65, .86], [.7, 2.04, .86, .92], [1.7, 2.12, 1.01, 1.04], [2.65, 2.57, 1.14, 1.10], [3.4, 2.59, 1.21, 1.14], [5.2, 2.57, 1.34, 1.22],
  // regent-flussvater-lage: Scheitel vor dem Steg (2,75 m), grösste Breite erst am Rechen.
  [7, 2.59, 1.41, 1.38], [8, 2.585, 1.70, 1.43], [9.5, 2.575, 2.11, 1.54], [10, 2.57, 2.24, 1.57], [11, 2.50, 2.49, 1.61], [12.5, 2.51, 2.575, 1.69],
  [14, 2.505, 2.39, 1.78], [15.5, 2.602, 2.15, 1.83], [17.6, 2.47, 1.96, 1.86], [19.4, 2.51, 1.84, 1.76],
  [20.55, 2.43, 1.62, 1.82], [21.4, 2.27, 1.50, 1.78], [23.4, 1.91, 1.46, 1.56], [25.6, 1.49, 1.41, 1.26],
  [28, 1.16, 1.28, .96], [30.5, .66, .70, .64], [32.6, .24, .38, .32], [LANG - .4, .11, .28, .20], [LANG, .05, .2, .12]];
function masse(s) { let i = 0; while (i < PROFIL.length - 2 && PROFIL[i + 1][0] < s) i++; const a = PROFIL[i], b = PROFIL[i + 1], q = PROFIL[Math.max(0, i - 1)], e = PROFIL[Math.min(PROFIL.length - 1, i + 2)], h = b[0] - a[0], t = klemme((s - a[0]) / h);
  return [1, 2, 3].map(k => { const ma = i ? (b[k] - q[k]) / (b[0] - q[0]) * h : (b[k] - a[k]), mb = (e[k] - a[k]) / (e[0] - a[0] || 1) * h, t2 = t * t, t3 = t2 * t; return Math.max(.03, (2 * t3 - 3 * t2 + 1) * a[k] + (t3 - 2 * t2 + t) * ma + (3 * t2 - 2 * t3) * b[k] + (t3 - t2) * mb); }); }
/** D1830, wels-vorn und wels-portraet: Lippenbogen aus kopf-spiel, in Metern im Kopfrahmen. Die Achse fällt um 3 cm/m. */
const MAUL = { ecke: 1.5, y: .034 }, maulhoehe = s => MAUL.y - .005 * glatt(.1, MAUL.ecke, s);
// Spielbild maul, Mittelpunkte (480,456) und (1008,490). Blick schräg
// vorwärts, die Öffnung im Wulst liegt quer dazu (wels-kopf).
const AUGE = [1.826, .701, Z0 + 1.36], blickachse = new Vector3(.43, .32, -.85).normalize();
const augenquer = new Vector3(0, 1, 0).cross(blickachse).normalize(), augenhoch = blickachse.clone().cross(augenquer);
/** Rechenstäbe des Wehrs, von oben innen nach unten aussen durch das Fleisch. */
const STAEBE = [[-1, -2.7, .10], [-1, -3.45, -.05], [-1, -4.15, .16], [-1, -4.95, -.12], [-1, -5.75, .08], [-1, -6.7, -.18], [-1, -8.0, .12], [-1, -8.7, -.10], [1, -3.3, .10], [1, -4.6, -.10], [1, -5.4, .14], [1, -6.2, -.06], [1, -7.4, .10]].map(([f, z, k]) => { const o = zwischen(.02, .95) * (wuerfel() < .3 ? .3 : 1), u = zwischen(.05, .5); k += zwischen(-.22, .22); return [[f * zwischen(.94, 1.14), 1.82 + o + .55 * glatt(-2, -5, z), z + k * 1.6], [f * zwischen(2.18, 2.40), -.95 - u, z - k * 1.2]]; });
/** regent-flussvater-haut und beide Spielansichten: drei geschlossene
 * Falten je Seite. Breiten am halben Hub (m). Die obere folgt dem Rechen,
 * die untere greift um die Kiste, die kurze dritte um die Pfeilerkante. */
function wulst(x, y, z) {
  const an = glatt(-7.65, -5.55, z) * glatt(2.15, .55, z) * glatt(.45, 1.42, Math.abs(x));
  if (!an) return 0;
  const bogen = Math.exp(-(((z + 5.3) / (x < 0 ? 2.22 : 1.47)) ** 2));
  const kante = glatt(-3.2, -.55, z), kasten = Math.exp(-(((z + 2.55) / .95) ** 2));
  const falte = (mitte, breite) => Math.exp(-2.773 * ((y - mitte) / breite) ** 2);
  return an * (
    .255 * falte(.94 + .38 * bogen + (x > 0 ? .50 : .12) * kasten + .21 * kante, .44)
    + .185 * falte(.55 + .22 * bogen + .14 * kante, .32)
    + .19 * falte(.16 - .18 * bogen + .12 * kante, .38 + .13 * bogen)
    + .25 * kante * falte(-.48 + .34 * kante + .32 * (Math.abs(x) - 2.2), .34 + .14 * kante));
}
/** Falten im Kleinen, längs; stark um die Verwachsung. */
const falten = (x, y, z, s) => { const w = Math.atan2(y, x), cx = Math.cos(w), cy = Math.sin(w), stark = .044 * glatt(-10, -3, z) * glatt(4.5, .8, z) + .06 * glatt(2.6, 4.2, s) * glatt(9.5, 6, s) * glatt(.5, -.35, y) + .02, n = rausch(cx * 2.6 + 3, cy * 2.6, z * .22 + 5), m = rausch(cx * 6, cy * 6 + 3, z * .4 + 1.2 * rausch(cx, cy, z * .3)), grat = v => 1 - Math.abs(2 * v - 1) * 1.6; return stark * (.55 * grat(n) + .45 * grat(m) - .38); };
const abStab = (x, y, z) => { let m = 9; for (const [A, B] of STAEBE) { if (z < Math.min(A[2], B[2]) - 1 || z > Math.max(A[2], B[2]) + 1) continue; const d0 = B[0] - A[0], d1 = B[1] - A[1], d2 = B[2] - A[2], t = klemme(((x - A[0]) * d0 + (y - A[1]) * d1 + (z - A[2]) * d2) / (d0 * d0 + d1 * d1 + d2 * d2)); m = Math.min(m, Math.hypot(x - A[0] - d0 * t, y - A[1] - d1 * t, z - A[2] - d2 * t)); } return m; };
/** Mundhöhle hinter den Lippen. */
const mundraum = (x, y, z) => ell(x, y, z, [0, maulhoehe(1.45) - .09, Z0 + 1.45], [1.52, .40, 1.25]);
/** Leib ohne Wülste; damit weiss der Stoff, wie tief eine Stelle liegt. */
function leib(x, y, z) {
  const s = z - Z0, sk = klemme(s, 0, LANG); let [w, o, u] = masse(sk), e = misch(2.5, 2, glatt(4, 9, sk));
  // Der Rücken steigt hinter den Augen als ein Keil bis zum Rechen.
  e += 1.06 * glatt(1.7, 3.4, sk) * glatt(11, 7, sk) * glatt(0, .45, y);
  // Seitlicher Druck im Durchlass. Die Höhe an der schiefen Tafel folgt erst beim Laden.
  const an = Math.exp(-(((z - .1) / 1.26) ** 2));
  w = misch(w, 2.65, an);
  // Auf dem Kies liegt er mit seinem Gewicht: unten flach, dafür breiter.
  w *= 1 + .10 * glatt(4.6, 6.6, z) * glatt(LANG - 1, LANG - 4, sk);
  const h = y > 0 ? o : u, ax = Math.abs(x) / w, ay = Math.abs(y) / h, k = (ax ** e + ay ** e) ** (1 / e), kopf = Math.max(0, -s, s - LANG);
  const d = (k - 1) * Math.min(w, h) * misch(1, Math.max(w, h) / Math.min(w, h), klemme(ax / (ax + ay + 1e-6)) * (w > h ? 1 : 0) + klemme(ay / (ax + ay + 1e-6)) * (h > w ? 1 : 0)) * .8; // Die Stirn rundet zur Wange. Die Fläche in der Mitte hängt nicht vom Polarwinkel ab.
  const stirn = -s - .026 + .235 * ax ** 4 + .28 * glatt(.31, .88, y);
  return misch(-vereine(-d, -stirn, .26), Math.hypot(Math.max(d, 0), kopf) + (kopf > 0 && d < 0 ? -.17 * (1 - Math.exp(d / .17)) : Math.min(d, 0)), glatt(.4, 1, s));
}
function haut(x, y, z) {
  const s = z - Z0; let d = leib(x, y, z); if (Math.abs(d) > 1.6) return d;
  if (s < 4.2) {
    // regent-flussvater-haut: überhängende Oberlippe, schmalerer unterer Saum.
    // Zum Vernetzen zwei Zellen Luft lassen. Nach der Vereinfachung schliesst sich der Spalt.
    const q = y - maulhoehe(s), da = glatt(MAUL.ecke + .25, MAUL.ecke - .27, s), innen = glatt(-.24, -.68, d);
    // Die beiden Rundungen laufen zum Furchengrund zurück. Die obere wirft
    // einen Schatten, die untere bleibt bis zum Spiegel vor der Wange.
    d -= da * (.056 * Math.exp(-(((q - .43) / .16) ** 2)) + .207 * Math.exp(-(((q - .245) / .137) ** 2)) + .173 * Math.exp(-(((q + .224) / .135) ** 2))
      - .105 * Math.exp(-((q / .105) ** 2)));
    d = Math.max(d, -Math.max(Math.abs(q) - (.074 + .07 * innen * glatt(.58, 1.1, s)), s - MAUL.ecke - .5 * innen), -mundraum(x, y, z));
    // Das Lid liegt über dem oberen Viertel der 16-cm-Kugel.
    const dx = Math.abs(x) - AUGE[0], dy = y - AUGE[1], dz = z - AUGE[2];
    const ort = v => dx * v.x + dy * v.y + dz * v.z;
    const a = ort(blickachse), b = ort(augenquer), c = ort(augenhoch);
    d = vereine(d, ell(Math.abs(x), y, z, [AUGE[0] - .095, AUGE[1] - .08, AUGE[2] + .065], [.245, .22, .32]), .13);
    const rand = Math.hypot(b, (c + .014) * 1.36);
    d = vereine(d, Math.hypot(a - .042, rand - .13) - (.045 + .026 * glatt(-.075, .05, c)), .047);
    d = Math.max(d, Math.min(.082 - rand + .32 * Math.max(0, a - .084), a + .04));
    for (const f of [-1, 1]) {
      d = vereine(d, ell(x, y, z, [.62 * f, .39, Z0 + .55], [.10, .10, .13]), .12);
      d = vereine(d, ell(x, y, z, [1.50 * f, .18, Z0 + .84], [.17, .14, .17]), .12);
    }
  }
  d -= wulst(x, y, z);
  // Drucksaum um jeden Einstich, bis in die angrenzende Falte.
  d -= glatt(-10, -9.4, z) * glatt(-1.3, -2, z) * .119 * Math.exp(-(((abStab(x, y, z) - .19) / .15) ** 2));
  const kd = s - 5.5 + .55 * (y + .1) ** 2 - .25 * Math.abs(x); if (Math.abs(kd) < 1.2 && y < .75) d += glatt(.75, .3, y) * (.048 * Math.exp(-((kd - .16) ** 2) / .03) - .06 * Math.exp(-((kd + .22) ** 2) / .09));
  d -= glatt(1.65, 3.2, s) * falten(x, y, z, s);
  // Druck der beiden Pfeiler. Der breiteste Querschnitt liegt vor der Engstelle.
  const halb = 2.675 - .035 * glatt(-3.9, -1.6, z);
  return misch(d, -vereine(-d, halb - Math.abs(x), .068), glatt(-7.3, -6.2, z));
}
/** Gewichte: Kette, dazu Unterkiefer und Kiemendeckel. */
function gewicht(x, y, z) {
  const s = z - Z0, l = kette(z), f = x < 0 ? 'L' : 'R', kf = s < 4.2 ? glatt(1, -1, (y - maulhoehe(s)) / misch(.015, .30, glatt(1.52, 2.3, s))) * glatt(3.0, 1.5, s) : 0, kd = s - 5.5 + .55 * (y + .1) ** 2 - .25 * Math.abs(x), kg = s > 3.6 && y < .8 ? glatt(3.9, 5.2, s) * glatt(.05, -.05, kd) * glatt(.5, 1.3, Math.abs(x)) * glatt(.8, .4, y) * .9 : 0, r = 1 - Math.min(1, kf + kg);
  return G([...l.map(([n, w]) => [n, w * r]), ['Kiefer', kf], ['Kiemendeckel_' + f, Math.min(kg, 1 - kf)]]);
}

// D1850. Poly Haven, Rob Tuytel, CC0. Aus der 50-cm-Aufnahme nur
// das glatte Feld rechts der Naht. Der 40-cm-Scan ist zu gleichförmig.
// Der Massstab gilt für den Regenten (2,50 m, 4,096 px/cm).
const quelle = process.env.WELSHAUT ?? homedir() + '/Documents/Claude/Projects/brachland/.cache/cc0/menschen';
async function feinhaut() {
  const B = 1024, U = 128, H = B + U;
  const rau = () => sharp(quelle + '/fabric_leather_02/fabric_leather_02_rough_2k.jpg').extract({ left: 926, top: 460, width: 1088, height: 1088 }).resize(H).greyscale();
  const haut = await rau().blur(1.3).raw().toBuffer(), grund = await rau().blur(7).raw().toBuffer();
  const falte = await sharp(quelle + '/fabric_leather_02/fabric_leather_02_nor_gl_2k.jpg')
    .extract({ left: 926, top: 460, width: 1088, height: 1088 }).resize(H).blur(2).raw().toBuffer();
  // Nur im Überlappungsbereich blenden. Das schmale Rauheitsband
  // moduliert die schwachen Helligkeitsunterschiede an den Poren.
  const bild = Buffer.alloc(B * B * 3);
  const pore = i => haut[i] - grund[i];
  for (let y = 0; y < B; y++) for (let x = 0; x < B; x++) {
    let a = 0, b = 0, c = 0;
    for (const u of [0, B]) for (const v of [0, B]) {
      const w = glatt(u ? U : 0, u ? 0 : U, x) * glatt(v ? U : 0, v ? 0 : U, y);
      if (!w) continue;
      const i = (v + y) * H + u + x;
      a += w * 2.5 * (falte[3*i] - 128);
      b += w * 2.5 * (128 - falte[3*i+1]);
      c += w * .8 * pore(i);
    }
    const p = 3 * (y * B + x);
    for (const [k, h] of [a,b,c].entries()) bild[p+k] = Math.round(klemme(128+h, 0, 255));
  }
  const webp = await sharp(bild, {raw: {width: B, height: B, channels: 3}}).webp({quality: 73, effort: 5, smartSubsample: true}).toBuffer();
  if (webp.length > 150000) throw Error('Feinhaut zu gross ' + webp.length);
  await writeFile('public/creatures/flussvater-feinhaut.webp', webp);
  console.log('Feinhaut', webp.length);
}
await feinhaut();
// D1850. Mulden des CC0-Reliefs als Stützstellen im Volumen.
// Ihre Ränge liefern je eine Lage in der Zelle und die Pigmentstärke.
// Die Schrittweiten lesen voneinander entfernte Stellen derselben Aufnahme.
// Die Zellen dienen nur der Nachbarsuche. Kein ebener Schnitt durch den Scan.
const relief = await sharp(quelle + '/brown_leather/brown_leather_disp_2k.jpg').resize(256).greyscale().raw().toBuffer();
const rang = new Float64Array(256);
for (const h of relief) rang[h]++;
let summeRang = 0;
for (const [h, n] of rang.entries()) {
  rang[h] = (summeRang + n / 2) / relief.length;
  summeRang += n;
}
const probe = Float32Array.from(relief, h => rang[h]);
function wolke(x, y, z, punkt = false) {
  const a = Math.floor(x), b = Math.floor(y), c = Math.floor(z);
  let wert = 0;
  for (let i = a-1; i <= a+1; i++) for (let j = b-1; j <= b+1; j++) for (let k = c-1; k <= c+1; k++) {
    const p = i*103 + j*9721 + k*27103;
    const dx = x-i-probe[p & 65535], dy = y-j-probe[(p+16384) & 65535], dz = z-k-probe[(p+32768) & 65535];
    const d = dx*dx + dy*dy + dz*dz;
    if (d >= 1) continue;
    const tiefe = probe[(p+49152) & 65535];
    if (punkt) {
      const r = (.005 + .01*tiefe)*punkt;
      wert = Math.max(wert, (.52+.48*probe[(p+8192)&65535])*glatt(r+.17, r-.17, Math.sqrt(d)));
    } else {
      wert += (tiefe-.5) * (1-d)**3;
    }
  }
  return wert * (punkt ? 1 : 6);
}
const TON = {
  tief: [.037,.031,.026], braun: [.043,.031,.023], ocker: [.136,.092,.049],
  bauch: [.18,.134,.109], rahm: [.183,.130,.077], rost: [.032,.017,.007], grund: [.008,.005,.004],
};
// Heck im Tal, Glanz über dem Bogen. Kurze Bündel statt umlaufender
// Ringe. In Metern der Bindelage, auf dem Rücken quer in x, seitlich
// in y. Die Listen pro Viertelmeter beschleunigen nur die Suche.
const abstaende = [], richtungen = [];
function faltenfeld(start) {
  const feld = new Map();
  let i = start;
  const scan = () => probe[(i += 103) & 65535];
  for (let u = -3; u < 3; u += .27) for (let v = -1; v < LANG+1; v += .23) {
    const x = u + .27*scan(), s = v + .23*scan();
    const winkel = 52*scan()-26, laenge = .10 + .50*scan();
    const n = 3 + Math.floor(5*scan());
    let versatz = 0;
    for (let j = 0; j < n; j++) {
      // Eng stehende Äste und breite Zwischenräume, 2–8 cm.
      if (j) {
        const d = .02 + .06*scan()**2;
        abstaende.push(d);
        versatz += d;
      }
      const grad = winkel + 18*scan()-9, a = grad*Math.PI/180;
      richtungen.push(grad);
      const f = {
        x: x + .14*(scan()-.5) - versatz*Math.sin(a), s: s + versatz*Math.cos(a),
        cos: Math.cos(a), sin: Math.sin(a), halb: .5*misch(laenge,.10+.50*scan(),.36),
        breite: .014 + .018*scan(), tiefe: .0025 + .0065*scan(),
        ast: scan() < .38 ? (scan()-.5)*.8 : 0,
      };
      const r = f.halb + .09;
      for (let k = Math.floor((f.x-r)*4); k <= (f.x+r)*4; k++)
        for (let l = Math.floor((f.s-r)*4); l <= (f.s+r)*4; l++) {
          const key = k*256+l;
          if (!feld.has(key)) feld.set(key, []);
          feld.get(key).push(f);
        }
    }
  }
  return (x, s) => {
    let h = 0;
    for (const f of feld.get(Math.floor(x*4)*256 + Math.floor(s*4)) ?? []) {
      const dx = x-f.x, ds = s-f.s;
      const t = (dx*f.cos + ds*f.sin)/f.halb;
      if (Math.abs(t) >= 1) continue;
      const q = (ds*f.cos - dx*f.sin)/f.breite + .52*t*t;
      const ast = t > 0 && f.ast ? .64*glatt(1,0,Math.abs(q-t*f.ast*f.halb/f.breite)) : 0;
      h -= f.tiefe * (1-t*t)**2 * Math.max(glatt(1,0,Math.abs(q)), ast);
    }
    return h;
  };
}
const rueckenfalten = faltenfeld(0), seitenfalten = faltenfeld(32768);
function verteilung(liste, ab, schritt, n) {
  const m = liste.reduce((a,b) => a+b)/liste.length;
  const streuung = Math.sqrt(liste.reduce((a,b) => a+(b-m)**2,0)/liste.length);
  const anzahl = Array(n).fill(0);
  for (const x of liste) anzahl[Math.floor((x-ab)/schritt)]++;
  return JSON.stringify({ ab, schritt, anzahl, mittel: m, streuung });
}
console.log('Bündelabstand in cm', verteilung(abstaende.map(v => v*100),2,1,6));
console.log('Richtung in Grad', verteilung(richtungen,-35,10,7));
// D1850. Die schrägen Kämme zwischen Kopf und Rechen im Kopf-Zielbild,
// auf die Körperachse übertragen. Abstand 0,4–0,9 m laut Auftrag.
// Die Stützpunkte beiderseits lassen den ersten und letzten Kamm auslaufen.
const kaemme = [2.28, 3.14, 3.93, 4.81, 5.54, 6.35, 7.03, 7.89, 8.53, 9.28, 9.94, 10.51, 11.18, 11.70];
// Kopf-Spielbild, Falten vom Scheitel zu den Flanken. Je Kamm
// linkes und rechtes Ende in m, halbe Breite, Schräglage, Gabelseite.
// Kurze Gegenäste laufen vor der Mittellinie aus.
const verlaeufe = [
  [-2.4,.84,.30,.29,0],[-1.3,2.5,.38,.16,1],[-2.5,1.58,.27,.11,0],
  [-2.5,2.1,.35,.27,-1],[-.93,2.5,.32,.32,0],[-2.4,1.32,.23,.18,0],
  [-1.6,2.5,.36,.12,1],[-2.5,.90,.24,.21,0],[-2.4,2.5,.31,.33,-1],
  [-1.25,2.5,.27,.19,0],[-2.5,1.72,.24,.09,0],[-1.4,2.4,.26,.23,1],
];
function rueckenhaut(s, x, hoch, gross, mittel) {
  if (s < 1 || s > 15 || hoch <= .06) return 0;
  let profil = 0;
  for (let i = 0; i < verlaeufe.length; i++) {
    const [links,rechts,halb,schraeg,gabel] = verlaeufe[i];
    const ort = s - kaemme[i+1] - schraeg*x - .14*x*x + .046*gross + .014*mittel;
    if (Math.abs(ort) > 1) continue;
    const an = glatt(links,links+.75,x)*glatt(rechts,rechts-.72,x);
    const ast = gabel ? glatt(.12,1.3,gabel*x) : 0;
    const breite = halb * (1+.11*gross-.27*ast);
    const kamm = d => glatt(1,0,Math.abs(d)/breite);
    const hub = Math.max(an*kamm(ort), ast*kamm(ort-.43*ast));
    const ende = glatt(.64,.26,Math.abs(ort));
    profil += (1.55*hub-.55*ende*an) * klemme(.78+.18*gross+.10*mittel,.32,1);
  }
  return glatt(.06,.68,hoch)*klemme(profil,-1,1);
}
function stoff([x,y,z], normal) {
  const s = z - Z0, [,o,u] = masse(s), hoch = y / (y > 0 ? o : u);
  // backe interpoliert den Ort in der Bindelage in Metern, auch über
  // Kartengrenzen. z folgt dem Leib. Ockerwolken längs etwa doppelt
  // so lang, Übergang mit kleineren Mulden über 10–30 cm aufgelöst.
  const gross = wolke(x/.52, y/.52, z/1.04);
  const mittel = wolke(x/.145, y/.145, z/.16);
  const klein = wolke(x/.038, y/.038, z/.038);
  // Auch innerhalb der hellen Felder bleibt die feine Zeichnung erhalten.
  const pigment = .82*gross + .48*mittel + .33*klein;
  const flanke = glatt(.95, .18, hoch), bauch = glatt(-.24, -.78, hoch + .06*mittel);
  const gold = glatt(.08, 2.12, pigment) * glatt(-1.65, .56, .55*mittel + klein);
  let f = mischF(mischF(TON.tief, TON.braun, flanke), TON.ocker, gold * (.6+.32*flanke));
  f = mischF(f, TON.bauch, bauch * (.75+.04*klein)).map(c => c * (1 + .135*klein + .092*mittel));
  const oben = glatt(.24,.76,Math.abs(normal[1]));
  const ort = s + .006*mittel + .003*klein;
  let h = glatt(-.78,.06,hoch) * (.00085*klein +
    (oben ? oben*rueckenfalten(x,ort) : 0) +
    (oben < 1 ? (1-oben)*seitenfalten(y,ort + (x < 0 ? .7 : 0)) : 0));
  // Hub in Metern nur für die Kartenableitung. Die Kämme sind
  // glatter als die dunklen Täler. Dort bleibt der Film im Schatten.
  const kamm = rueckenhaut(s,x,hoch,gross,mittel);
  h += .020*kamm;
  const tal = Math.max(0,-kamm);
  f = f.map(c => c*(1-.62*tal));
  // In der Rückenmitte bleiben die gemessenen Abstände und der
  // Rauheitsverlauf der Freigabe. Zu den Seiten folgt der Film den Ästen.
  let grat = kamm;
  const lauf = s - .20*x - .14*x*x + .046*gross + .014*mittel;
  if (Math.abs(x) < .48 && lauf > kaemme[0] && lauf < kaemme.at(-1)) {
    let i = 1;
    while (lauf > kaemme[i]) i++;
    const t = (lauf-kaemme[i-1]) / (kaemme[i]-kaemme[i-1]);
    const rand = glatt(.06,.68,hoch)*glatt(2.28,3.14,lauf)*glatt(11.70,11.18,lauf);
    grat = misch(rand*Math.cos(2*Math.PI*t),kamm,glatt(.10,.48,Math.abs(x)));
  }
  let r = .22 + .015*mittel - .079*grat;
  if (z > -10 && z < -1) {
    const narbe = glatt(.43,.11,abStab(x,y,z)) * glatt(-10,-9,z) * glatt(-1,-1.7,z);
    f = mischF(f, TON.tief, narbe * .85);
    r += .09 * narbe;
  }
  if (s < 2.2) {
    const q = Math.abs(y - maulhoehe(s) + senkung);
    // Im Kopf-Bild erreicht der Rahm das untere Drittel. Die Stirn
    // übernimmt den Rückenton, nur an den Augen bleiben Ockerfelder.
    const stirn = glatt(.23,.58,q) * glatt(2.2,1.3,s) * glatt(1.95,1.15,Math.abs(x));
    f = mischF(f, TON.tief.map(c => c*(1+.18*klein+.10*mittel)), .87*stirn);
    const lippe = glatt(1.6,.32,s) * glatt(.59,.16,q + .044*mittel + .027*klein);
    const gruppe = glatt(-1.3, .32, mittel + .28*gross + .74*glatt(.56,.10,q));
    // Halber Kugeldurchmesser, vierfache Raumdichte ergibt doppelt
    // so viele Schnitte je Fläche. Am Saum verjüngen sich die Punkte.
    const zelle = .045 / Math.cbrt(4);
    const tupfen = wolke(x/zelle, y/zelle, z/zelle, (.55+.45*lippe)/zelle);
    const rost = gruppe * (.86*tupfen + .25*glatt(-.45, .55, klein));
    f = mischF(f, mischF(TON.rahm, TON.rost, rost).map(c => c * (.96 + .20*klein + .13*mittel)), lippe);
    const innen = glatt(-.04,-.23,leib(x,y,z)) * glatt(.28,.11,q);
    const spalt = Math.max(innen, glatt(.145,.045,q)*glatt(1.48,1.07,s));
    // Die gepresste Kontaktlinie sitzt knapp unter der Maulhöhe.
    // Bis dorthin tragen die einwärts laufenden Ränder Lippenfarbe.
    const kontakt = glatt(.032,.006,Math.abs(y-.010)) * glatt(1.48,1.07,s);
    const rand = [.116,.070,.041].map(c => c*(1+.17*klein+.08*mittel));
    f = mischF(mischF(f, rand, spalt), TON.grund, kontakt);
    // Von der Lippenmitte aus auffächernde feine Falten. Die
    // Höhenkarte führt sie bis in die abgeschattete Mundfurche.
    const oben = glatt(.012,.10,y) * glatt(.62,.27,y) * glatt(.32,-.34,s);
    const mitte = glatt(.60,.28,Math.abs(x))*oben;
    const furche = glatt(.15,0,Math.abs(x+.006*mittel))*oben;
    const strahl = x/(1+.85*q);
    const falte = wolke(strahl/.037, q/.21, z/(.16+.26*mitte));
    // Die Fältchen fächern vom Lippenkontakt nach oben auf.
    // 2–5 cm breit, die Mulde selbst bleibt flach und weich.
    const bahn = x/(1+2.4*q);
    const faden = mitte * glatt(.14,1.1,wolke(bahn/.026,q/.46,z/.65));
    h += (.0032*falte + .0014*klein) * Math.max(lippe, spalt) - .003*furche - .0018*faden;
    f = f.map(c => c * (1-.21*furche) * (1-.15*faden));
    r += .11*lippe + .48*spalt;
  }
  return { f, r, h };
}
// Bisheriger Flossenstreifen.
const mulden = await sharp(quelle + '/brown_leather/brown_leather_disp_2k.jpg').resize(32).greyscale().raw().toBuffer();
function flossenmulde(a, b) {
  const x = Math.floor(a), y = Math.floor(b), i = x & 31, j = (x+1) & 31, u = (y & 31)*32, v = ((y+1) & 31)*32;
  return (misch(misch(mulden[u+i], mulden[u+j], a-x), misch(mulden[v+i], mulden[v+j], a-x), b-y) - 138) / 32;
}
const flossenbild = (u, v) => { const n = 24, q = Math.abs((u * n) % 1 - .5) * 2, strahl = glatt(.50, .95, q) * (.55 + .3 * flossenmulde(u * 32, v * 3)), fl = rauP(u * 16, v * 5, 16, 97), k = rauP(u * 64, v * 14, 64, 97, 3); return { f: mischF(mischF([.088, .073, .058], [.126, .105, .083], strahl), [.056, .049, .041], glatt(.0, .6, fl) * .58).map(e => e * (1 + .25 * k) * misch(.75, 1.1, v)), r: .30 + .1 * k, h: 1.1 * strahl + .8 * k }; };
// Dunkle nasse Barteln ohne Ringzeichnung nach kopf-spiel.
const bartelbild = () => ({ f: [.032, .032, .031], r: .20, h: 0 });

// ---- Haut bauen
const flaeche = oberflaeche(haut, [-3.1, -2.6, Z0 - .9], [6.2, 5.55, LANG + 1.4], ZELLE), roh = flaeche.dreiecke.length / 3;
const koerper = verringere(flaeche, haut, (x, y, z) => [glatt(.2, -.5, y) * glatt(6, 1, z), glatt(.16, .02, Math.abs(y - maulhoehe(z - Z0))) * glatt(2, 1.5, z - Z0), wulst(x, y, z) * 3 + glatt(.34, .12, abStab(x, y, z))], gewicht, SOLL);
console.log(`Länge ${LANG.toFixed(1)} m, vor dem Durchlass ${VORN.toFixed(1)}; ${roh} → ${koerper.idx.length / 3} Dreiecke, ${((Date.now() - t0) / 1000).toFixed(1)} s`);
const N = koerper, HOEHE = KARTE + 160;
N.uv = Array(N.pos.length / 3 * 2).fill(0);
const FL = [(KARTE + 1.5) / HOEHE, (KARTE + 126.5) / HOEHE], BA = [(KARTE + 129.5) / HOEHE, 1 - 1.5 / HOEHE];
N.col = Array.from({ length: N.pos.length / 3 }, (_, i) => { const p = N.pos.slice(i * 3, i * 3 + 3), n = N.nor.slice(i * 3, i * 3 + 3); let ao = 1; for (const r of [.07, .18, .40]) ao -= .27 * klemme((r - haut(...p.map((v, k) => v + n[k] * r))) / r); const v = klemme(ao, .16, 1); return [v, v, v]; }).flat();

// Ausgerichtete Freigabe, Rückprojektion an der Lippe (m). Das Lid folgt der Schale.
const vorbau = .40, senkung = .015, lid = .09;
// Spalt erst im fertigen Netz zusammenführen. Der Übergang sitzt im Lippenfleisch,
// Kopf und Kiefer tragen die beiden Flächen der Spalte getrennt.
for (let i = 0; i < N.pos.length; i += 3) {
  const s = N.pos[i + 2] - Z0, q = N.pos[i + 1] - maulhoehe(s);
  const weg = glatt(2.16, 1.54, s) * glatt(.42, .16, Math.abs(q));
  // Der Kinnbogen weicht zum Wasser zurück. Der vorderste Punkt der
  // Trefferpille bleibt in der Mitte unter dem Lippenwulst eingeschlossen.
  const kinn = glatt(-.18, -.43, q) * glatt(1.75, .12, s);
  const x = N.pos[i], vorn = glatt(3.2, 1.6, s);
  // Der äussere Bogen hängt zur breiten Spitze hin. Das Furchenbett
  // und beide Kiefer folgen der gleichen Krümmung bis zum Winkel.
  const bogen = glatt(.05, 1.62, x) * glatt(1.02, .26, s);
  N.pos[i + 2] += .16 * kinn * glatt(.32, 1.85, Math.abs(x)) - vorbau * vorn - .15 * bogen;
  N.pos[i + 1] -= .024 * bogen + vorn * (senkung + lid * glatt(.18, .49, q) * glatt(.85, 1.5, Math.abs(x)));
  // Die Ausladung bleibt innerhalb der Treffergrenze.
  N.pos[i] = misch(x, Math.sign(x) * vereine(Math.abs(x), 2.245, .12), vorn) - .136 * bogen;
  // Im Umriss geht die hängende Spitze ohne Absatz in die Wange über.
  const spitze = glatt(1.13, 1.94, x) * glatt(1.23, .42, s) * glatt(.13, .23, q);
  N.pos[i] -= .132 * spitze;
  N.pos[i + 1] -= .046 * spitze;
  // Übergang vom Lid zum Rücken und gerundete Schulter vor dem Rechen.
  N.pos[i + 1] += .10 * glatt(1.62, 2.5, s) * glatt(4.5, 2.65, s) * glatt(.3, .92, q) * glatt(.45, 1.25, x);
  N.pos[i + 1] -= .13 * glatt(8, 10.4, s) * glatt(14, 12, s) * glatt(.15, 1.08, x) * glatt(.7, 1.6, q);
  N.pos[i] -= .083 * glatt(8.35, 9.35, s) * glatt(11.25, 9.6, s) * glatt(-1.35, -2.35, x);
  // Auslauf der obersten Falte zur Pfeilerkante, unterhalb des Scheitels.
  N.pos[i + 1] += .08 * glatt(-.65, -1.65, x) * glatt(1, 1.85, q)
    * glatt(12.6, 14.3, s) * glatt(17.5, 15, s);
  // Unterlippe in kopf-spiel, Mitte hängt leicht, Kontaktlinie bleibt stehen.
  N.pos[i + 1] -= .033 * glatt(1.48, 0, Math.abs(x)) * glatt(-.16, -.28, q) * glatt(.62, .05, s);
  N.pos[i + 1] -= weg * Math.sign(q) * Math.min(.947 * Math.abs(q), .092);
}

// ---- Flossen: längs t und nach aussen q
const feld = (U, V, ort, gew, bahnen) => { const ab = N.pos.length / 3, P = (i, j) => ort(klemme(i / U), klemme(j / V)); for (let i = 0; i <= U; i++) for (let j = 0; j <= V; j++) { const a = P(i, j), du = P(i + .5, j).map((v, k) => v - P(i - .5, j)[k]), dv = P(i, j + .5).map((v, k) => v - P(i, j - .5)[k]), v = klemme(.55 + .45 * j / V); eckeUV(N, a, einheit(quer(du, dv)), [v, v, v], gew(i / U, j / V, a), [i / U * bahnen, misch(FL[0], FL[1], j / V)]); if (i < U && j < V) { const e = ab + i * (V + 1) + j, g = e + V + 1; N.idx.push(e, g, e + 1, e + 1, g, g + 1); } } };
const amLeib = (t, q, p) => G(kette(p[2]));
const rumpfEnde = N.pos.length / 3, rumpfIndex = N.idx.length;
feld(12, 4, (t, q) => { const s = 8.7 + t * .85, [, o] = masse(s), l = .95 * Math.sin(Math.PI * misch(.28, .92, t)) ** .8; return [.03 * Math.sin(t * 9) * q, o * .95 + q * l * .17, Z0 + s + q * l * .95]; }, amLeib, .5);
for (const [f, L] of [[-1, 'L'], [1, 'R']]) {
  feld(20, 6, (t, q) => { const w = misch(-.35, 1.15, t), l = q * 2.1 * (1 - .28 * t) * (1 + .03 * Math.sin(t * 40)); return [f * (1.62 + Math.cos(.5) * Math.cos(w) * l * .62), -.55 - .30 * l - .1 * Math.sin(t * 7) * q, Z0 + 5.75 + Math.sin(w) * l + l * .45]; }, (t, q, p) => { const k = glatt(0, .25, q); return G([...kette(p[2]).map(([n, w]) => [n, w * (1 - k)]), ['Brustflosse_' + L, k]]); }, 1);
  feld(12, 4, (t, q) => { const w = misch(-.1, 1.1, t), l = q * .95; return [f * (.62 + Math.cos(w) * l * .7), -1.42 - .25 * l, Z0 + 13.2 + Math.sin(w) * l + l * .4]; }, amLeib, .5);
  const B = kurve([[1.46 * f, .18, Z0 + .86], [2.1 * f, .44, Z0 + .5], [2.9 * f, .46, Z0 + .8], [3.8 * f, .30, Z0 + 1.7], [4.6 * f, .16, Z0 + 3.1], [5.0 * f, .20, Z0 + 5.0]], 36), hell = q => { const v = misch(.6, 1, glatt(0, .15, q)); return [v, v, v]; };
  seil(N, B, t => .018 + .088 * (1 - t) ** .8 + .03 * Math.exp(-t / .05), t => { const q = typeof t === 'number' ? t : .5; return G([['Bartel_' + L, glatt(.36, .16, q)], ['Bartelmitte_' + L, glatt(.16, .36, q) * glatt(.72, .48, q)], ['Bartelspitze_' + L, glatt(.48, .72, q)]]); }, { seiten: 8, streifen: BA, meter: 2.4, farbe: hell, beule: .06, saat: f });
  for (const [P, r] of [[[[.75, -.84, 1.15], [.9, -1.16, 1.0], [1.0, -1.62, 1.4], [1.05, -2.0, 2.0]], .05], [[[.35, -.82, .70], [.42, -1.12, .5], [.45, -1.48, .8], [.5, -1.82, 1.3]], .045]]) seil(N, kurve(P.map(([a, b, c]) => [a * f, b, Z0 + c]), 12), t => r * (1 - .7 * t), G([['Kiefer', 1]]), { seiten: 5, streifen: BA, meter: 1.6, farbe: hell, beule: .08, saat: f * 3 });
}
// ---- Augen: Die Ringe liegen quer zur Blickrichtung, damit die kleine Pupille rund bleibt.
const augen = netzUV();
for (const f of [-1, 1]) {
  const m = new Vector3(AUGE[0] * f, AUGE[1] - senkung - lid, AUGE[2] - vorbau), blick = blickachse.clone().multiply(new Vector3(f, 1, 1));
  const quer = new Vector3(0, 1, 0).cross(blick).normalize(), hoch = blick.clone().cross(quer);
  const U = 20;
  // Bernstein nur als Rückstrahlfarbe, ohne Eigenlicht.
  for (const [i, a] of [0, .35, .50, .55, .72, .93, 1.01, 1.34, 1.8, 2.3, Math.PI].entries()) {
    const farbe = a < .53 ? [.004, .003, .003] : a < 1 ? mischF([.064, .039, .017], [.026, .019, .011], glatt(.4, 1, a)) : [.016, .012, .008];
    for (let j = 0; j <= U; j++) {
      const b = j / U * Math.PI * 2, n = blick.clone().multiplyScalar(Math.cos(a)).addScaledVector(quer, Math.sin(a) * Math.cos(b)).addScaledVector(hoch, Math.sin(a) * Math.sin(b));
      const e = eckeUV(augen, m.clone().addScaledVector(n, .08).toArray(), n.toArray(), farbe, G([['Kopf', 1]]), [0, 0]);
      if (i && j) augen.idx.push(e - U - 2, e - 1, e, e - U - 2, e, e - U - 1);
    }
  }
}

// ---- Verwachsene Teile der Anlage: Stäbe, Schaltkasten mit Leitungen, Treibgut
const rostbild = (u, v) => { const a = rauP(u * 12, v * 4, 12, 4, 2), b = rauP(u * 48, v * 12, 48, 12, 6), k = rauP(u * 128, v * 32, 128, 32, 9), narbe = glatt(.05, .5, b + .4 * a); return { f: mischF(mischF([.091, .040, .020], [.050, .025, .014], glatt(-.3, .4, a)), [.123, .054, .026], narbe * .6).map(q => q * (1 + .3 * k)), r: .44 + .08 * k, h: 1.6 * narbe + .9 * k }; };
const holzbild = (u, v) => { const a = rauP(u * 5, v * 26, 5, 26, 4), b = rauP(u * 14, v * 64, 14, 64, 8), riss = glatt(.12, 0, Math.abs(rauP(u * 4, v * 9, 4, 9, 11))); return { f: mischF([.215, .170, .122], [.082, .062, .044], glatt(-.3, .4, a + .5 * b)).map(q => q * (1 - .7 * riss)), r: .62, h: 1.2 * b + a - 2.5 * riss }; };
const s1 = mitStreifen(felder(512, 0), 192, rostbild), s2 = mitStreifen(s1.felder, 192, holzbild), RO = s1.streifen.map(s2.v), HO = s2.streifen, T = netzUV(), weiss = v => [v, v, v];
const dunkelAn = p => weiss(klemme(misch(.42, 1, glatt(-.75, -.10, leib(...p))), .42, 1));
for (const [A, B] of STAEBE) { const n = 10, P = Array.from({ length: n + 1 }, (_, i) => A.map((v, k) => misch(v, B[k], i / n) + (k === 2 ? .05 * Math.sin(i * .9 + A[2] * 7) : 0))); seil(T, P, () => .058 + .012 * Math.sin(A[2] * 9), (t, p) => G(kette((p ?? A)[2])), { seiten: 7, streifen: RO, meter: 1.1, farbe: (t, p) => dunkelAn(p), beule: .10, saat: A[2] }); const o = P[0], r = .066; const ab = T.pos.length / 3, dir = einheit(A.map((v, k) => v - B[k])); for (let j = 0; j < 7; j++) { const w = j / 7 * 6.283; eckeUV(T, [o[0] + Math.cos(w) * r, o[1], o[2] + Math.sin(w) * r], dir, weiss(.9), G(kette(o[2])), [.5 + .04 * Math.cos(w), misch(...RO, .5 + .1 * Math.sin(w))]); } for (let j = 1; j < 6; j++) T.idx.push(ab, ab + j + 1, ab + j); }
/** Quader an `m`, gedreht um `d` (Euler x, y, z), halbe Masse `h`; `offen` verzieht die Enden. */
const quader = (m, d, h, streifen, meter, farbe = dunkelAn) => { const q = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), d[1]).multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), d[0])).multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), d[2])), dreh = v => new Vector3(...v).applyQuaternion(q).toArray(), g = G(kette(m[2])), vs = wuerfel();
  for (let a = 0; a < 3; a++) for (const e of [-1, 1]) { const b = (a + 1) % 3, c = (a + 2) % 3, ab = T.pos.length / 3, lang = h[b] > h[c] ? b : c, kurz = lang === b ? c : b; for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const p = [0, 0, 0], n = [0, 0, 0]; p[a] = e * h[a]; p[b] = i * h[b]; p[c] = j * h[c]; n[a] = e; const o = dreh(p).map((v, k) => v + m[k]); eckeUV(T, o, dreh(n), farbe(o), g, [vs + p[lang] / meter, misch(...streifen, klemme(.5 + p[kurz] / meter * 2.6 + (vs - .5) * .2))]); } T.idx.push(...(e > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]).map(v => v + ab)); } };
// Die Bohlen sind unter der oberen Falte eingeklemmt. Ihre Enden bleiben im Fleisch.
for (const [m, d, h] of [[[-1.24, .92, -5.15], [.10, .06, .42], [.05, .13, 1.45]], [[-1.36, .62, -5.30], [.04, .10, .30], [.05, .14, 1.62]], [[-1.42, .32, -5.20], [.12, .04, .22], [.05, .13, 1.55]], [[-1.44, .04, -5.45], [-.05, .12, .10], [.05, .14, 1.40]], [[-1.30, .46, -6.15], [1.42, .1, .3], [.06, .10, .72]], [[-1.30, .46, -4.35], [1.66, .2, .3], [.06, .10, .70]], [[-1.66, .30, -6.30], [-.42, .42, .1], [.055, .14, 1.25]], [[-1.58, .62, -4.10], [.62, -.26, .4], [.05, .11, .95]], [[-1.50, -.05, -9.20], [.5, .3, .2], [.05, .11, .75]], [[1.42, .32, -5.55], [.3, -.3, -.3], [.05, .11, .80]], [[1.38, .10, -5.75], [-.4, -.2, -.2], [.05, .10, .70]]]) {
  const seite = Math.sign(m[0]), amRechen = glatt(-8.8, -6.5, m[2]);
  quader([m[0] + seite * (.36 + .64 * amRechen), m[1] + .24, m[2]], d, h, HO, 1.3);
}
// Schaltkasten der Schützsteuerung, halb im Rücken; Leitungen tauchen in die Haut
{ const m = [1.01, 2.06, -2.55]; quader(m, [.10, .22, -.34], [.30, .52, .40], RO, 3.0); quader([m[0] + .22, m[1] + .52, m[2] + .02], [.10, .22, -.34], [.34, .03, .45], RO, 2.6); quader([m[0] + .30, m[1] + .02, m[2] - .06], [.10, .22, -.34], [.03, .38, .28], RO, 2.2);
  // Klemmkasten hinten am Nordpfeiler (`ort-wehr-hinten.jpg`), Haut darüber gewachsen
  { const k = [1.86, .38, 2.34]; quader(k, [.06, -.10, .16], [.42, .52, .54], RO, 3.0); quader([k[0] + .05, k[1], k[2] + .56], [.06, -.10, .16], [.34, .44, .03], RO, 2.2); }
  for (const [i, [x, y, z]] of [[-.15, .95, -4.6], [.45, 1.15, -5.3], [1.30, .55, -4.0], [-.55, 1.05, -3.6]].entries()) seil(T, kurve([[m[0] - .1 + i * .07, m[1] + .25, m[2] - .30], [misch(m[0], x, .35), 2.38 - i * .06, misch(m[2], z, .4)], [misch(m[0], x, .75), 2.12 - .1 * i, misch(m[2], z, .75)], [x, y, z]], 12), () => .042, (t, p) => G(kette((p ?? m)[2])), { seiten: 6, streifen: RO, meter: .9, farbe: () => weiss(.5), beule: .05, saat: i }); }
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
{ // Ruhe, 24 s: acht Atemzüge (rund zwanzig je Minute beim Menschenwels, die Szene verlangsamt nach Masse); Maul saugt, die Deckel folgen. Reibung im Kies dämpft das Ausschwingen der Flosse.
  const T = 24, w = t => t / T * 2 * Math.PI; clip('Ruhe', T, t => { const o = {}, zug = (t / T * 8) % 1, auf = Math.max(0, Math.sin(zug * 2 * Math.PI)) ** 1.5, raus = Math.max(0, Math.sin((zug - .30) * 2 * Math.PI)) ** 1.5; VORNE.forEach((n, i) => { o[n] = [.00135 * Math.sin(w(t) * 2 - i * .8), .010 * Math.sin(w(t) * 2 - i * .7), .006 * Math.sin(w(t) * 3 + i)]; });
    HINTEN.forEach((n, i) => { if (i > 3) o[n] = [0, .001 * (i - 3) * Math.sin(w(t) * 3 - i * .9), 0]; }); /* Am 2,55 m langen Hebel knapp 8 mm Atemweg. */ o.Kiefer = [-.003 * auf, 0, 0]; o.Kiemendeckel_R = [0, .10 * raus, 0]; o.Kiemendeckel_L = [0, -.10 * raus, 0]; Object.assign(o, brust(.10 * Math.sin(w(t) * 4)));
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

// D1830, flussvaterkopf01-boden.txt, b43bb221. Weltmeter [x,z,y] für Mitte, links, rechts ab x 1088.
const KIES = [
  [1088.00, 858.90, 42.51, 1087.81, 856.26, 43.18, 1088.18, 861.54, 42.41],
  [1088.49, 858.83, 42.52, 1088.31, 856.29, 42.94, 1088.67, 861.37, 42.41],
  [1089.00, 858.88, 42.53, 1089.10, 856.42, 43.17, 1088.89, 861.34, 42.43],
  [1089.50, 858.89, 42.54, 1089.60, 856.50, 43.30, 1089.39, 861.28, 42.43],
  [1089.99, 858.93, 42.54, 1090.09, 856.64, 43.20, 1089.90, 861.22, 42.44],
  [1090.49, 858.96, 42.54, 1090.64, 856.80, 43.01, 1090.34, 861.12, 42.47],
  [1090.99, 858.98, 42.55, 1091.13, 856.97, 42.86, 1090.85, 861.00, 42.49],
  [1091.47, 858.90, 42.56, 1091.11, 856.93, 42.88, 1091.83, 860.86, 42.54],
  [1091.99, 858.95, 42.57, 1091.66, 857.13, 42.84, 1092.33, 860.77, 42.63],
  [1092.48, 858.82, 42.62, 1091.57, 857.00, 42.86, 1093.39, 860.63, 42.62],
  [1093.01, 858.76, 42.67, 1092.15, 857.04, 42.86, 1093.88, 860.48, 42.60],
  [1093.53, 858.68, 42.72, 1092.74, 857.09, 42.86, 1094.32, 860.26, 42.67],
  [1093.95, 858.27, 42.80, 1092.94, 857.05, 42.87, 1094.96, 859.50, 42.72],
  [1094.38, 858.01, 42.88, 1093.38, 856.80, 42.91, 1095.38, 859.23, 42.75],
  [1094.68, 857.49, 42.96, 1093.36, 856.72, 42.92, 1096.00, 858.27, 43.06],
  [1095.12, 857.17, 43.04, 1093.95, 856.48, 42.99, 1096.30, 857.86, 43.13],
  [1095.38, 856.64, 43.12, 1094.16, 856.24, 43.04, 1096.59, 857.05, 43.23],
  [1095.44, 856.14, 43.18, 1094.35, 855.77, 43.11, 1096.52, 856.50, 43.26],
  [1095.56, 855.56, 43.24, 1094.43, 855.48, 43.26, 1096.70, 855.65, 43.37],
  [1095.53, 854.98, 43.40, 1094.57, 855.14, 43.40, 1096.49, 854.82, 43.36],
  [1095.46, 854.39, 43.43, 1094.65, 854.72, 43.42, 1096.28, 854.07, 43.32],
  [1095.18, 853.94, 43.37, 1094.51, 854.27, 43.36, 1095.84, 853.61, 43.29],
  [1095.02, 853.43, 43.24, 1094.39, 853.79, 43.24, 1095.65, 853.07, 43.19],
  [1094.88, 852.79, 43.12, 1094.27, 853.32, 43.15, 1095.48, 852.27, 42.91],
  [1094.27, 852.70, 42.94, 1093.25, 853.38, 43.18, 1095.29, 852.02, 42.69],
  [1094.43, 852.43, 42.72, 1093.25, 852.22, 42.41, 1095.62, 852.64, 43.07],
  [1094.51, 851.93, 42.46, 1093.53, 851.76, 42.35, 1095.48, 852.11, 42.81],
];
const messpunkte = [...KIES.flatMap(r => [0, 3, 6].map(i => r.slice(i, i + 3))), [1094.20, 851.60, 42.40]];
// Gleitende Ausgleichsebene durch die benachbarten Messpunkte. Die Gewichtung läuft
// über die Messweite von 0,5 m weich aus, auch wo sich die Querschnitte kreuzen.
function kies(x, z) {
  let a = 0, b = 0, c = 0, d = 0, e = 0, f = 0, g = 0, h = 0, k = 0;
  for (const [px, pz, y] of messpunkte) {
    const u = px - x, v = pz - z, w = 1 / (.08 + u * u + v * v) ** 3;
    a += w; b += w * u; c += w * v; d += w * u * u; e += w * u * v; f += w * v * v;
    g += y * w; h += y * w * u; k += y * w * v;
  }
  const A = d * f - e * e, B = c * e - b * f, C = b * e - c * d;
  return (g * A + h * B + k * C) / (a * A + b * B + c * C);
}

// Die Gelenke bleiben an ihrem Ort. Dieselbe gewichtete Abbildung wie im Spiel
// überführt jede Ecke in die Ruhelage und den Druck des Grunds zurück ins Netz.
const bindung = GELENK.map(([n, , o]) => WELT[n].clone().multiply(new Matrix4().makeTranslation(...o).invert()));
const wehr = JSON.parse(await readFile('content/staubecken.json', 'utf8')).flut.wehr;
const rumpf = [];
const rahmenpunkt = new Matrix4(), punkt = new Vector3();
for (let i = 0; i < rumpfEnde; i++) {
  const z = N.pos[3 * i + 2];
  if (z < -6) continue;
  rahmenpunkt.elements.fill(0);
  for (let j = 4 * i; j < 4 * i + 4; j++) {
    const m = bindung[N.jo[j]].elements;
    for (let k = 0; k < 16; k++) rahmenpunkt.elements[k] += m[k] * N.we[j];
  }
  punkt.fromArray(N.pos, 3 * i).applyMatrix4(rahmenpunkt);
  // 5,40 m lichte Weite. Zum Vorkopf hin darf die Flanke um die Pfeilerkante quellen.
  const x = punkt.x, druck = glatt(-3.05, -2.35, x) * glatt(3.1, 2.5, x);
  const grenze = wehr.weite / 2 - .023 - .021 * glatt(.10, .55, punkt.y);
  // Das Blech drückt die oberen Flanken nach aussen. Am talwärtigen
  // Pfeiler läuft die untere Wange bis zum ersten Saumstrahl weiter.
  punkt.z *= 1 + .24 * glatt(0, 1.3, punkt.y) * glatt(-2, -.55, x) * glatt(2.8, 1, x);
  punkt.z += .88 * glatt(.2, 1.35, punkt.z) * glatt(.5, -2.8, punkt.y) * glatt(.55, 1.55, x) * glatt(3.78, 1.83, x);
  punkt.z = misch(punkt.z, vereine(punkt.z, 2.34, .16), glatt(1.5, 2, x));
  punkt.z = misch(punkt.z, Math.sign(punkt.z) * vereine(Math.abs(punkt.z), grenze, .18), druck);
  // Nur der Scheitel berührt den Riegel. Am höchsten Punkt misst
  // legeRueckenAn beim Laden den Hub zur jeweiligen Blechkante (D1812).
  const dach = 1.86 + .47 * glatt(-.65, -2.55, x) - .14 * Math.max(0, x) ** 2
    - (.17 + .015 * glatt(0, 1, x)) * punkt.z ** 2 * glatt(-1.14, -.34, x) * glatt(2.85, 1.25, x);
  punkt.y = misch(punkt.y, vereine(punkt.y, dach, .115), glatt(-2.95, -1.85, x) * glatt(3.1, 2.5, x));
  // An der Aussenkurve rollt die untere Flanke unter den Rumpf
  // (Saumansatz in heck-spiel). Der Grundriss der Achse bleibt stehen.
  const einzug = glatt(4.0, 6.35, z) * glatt(12.45, 10.1, z)
    * glatt(.15, 1, -N.pos[3 * i]) * glatt(.25, -.55, N.pos[3 * i + 1]);
  const bogen = glatt(4, 5.7, z) * glatt(10, 8, z);
  punkt.x -= (.38 + .59 * bogen) * einzug;
  punkt.z -= .40 * bogen * einzug;
  // Der obere Schwanzlappen läuft rund in die Strahlen aus.
  punkt.z -= .32 * glatt(11.25, 12.85, z) * glatt(-.04, .20, N.pos[3 * i + 1]);
  const auf = glatt(.58, 2.52, x);
  if (auf) {
    const grund = kies(1087 + punkt.x, 859 + punkt.z) - 46.5;
    const s = z - Z0, [, o, u] = masse(s), y = N.pos[3 * i + 1];
    // Unter dem Gewicht liegt der mittlere Teil des Bauches 12,5 cm im Kies.
    // An der Schwanzwurzel folgt auch der dünne Rücken dem Gefälle zur Flosse.
    const flach = glatt(30.3, 33.25, s);
    const tiefe = (.93 - .19 * glatt(30.5, 32.4, s)) * u;
    const h = -vereine(0, -(tiefe + y), .05);
    const bauch = grund - .125 + h;
    const oben = misch(punkt.y, grund - .125 + tiefe + y, flach);
    punkt.y = misch(punkt.y, misch(bauch, oben, glatt(-.66 * u, .27 * o, y)), auf);
  }
  const ort = punkt.clone().applyMatrix4(rahmenpunkt.clone().invert());
  // Die Spanten stehen schräg im Durchlass. Auch quer zum Spant darf
  // die Druckfalte nicht breiter als der Rücken vor dem Wehr werden.
  const eng = glatt(-2.2, -1.35, z) * glatt(1.8, .45, z);
  ort.x = misch(ort.x, Math.sign(ort.x) * vereine(Math.abs(ort.x), 2.65, .075), eng);
  ort.toArray(N.pos, 3 * i);
  rumpf[i] = ort.applyMatrix4(rahmenpunkt);
}

// Heck-Spielbild: den Ansatz am bereits gebogenen und aufliegenden Leib
// schneiden. Im Bogen ist die Haut deutlich schmaler als der unbelastete
// Querschnitt. Ein festes Vielfaches der Spantbreite liesse hier Luft.
const saumAnfang = N.pos.length / 3;
function saumschnitt(z) {
  const m = rahmen(z), mitte = new Vector3().setFromMatrixPosition(m);
  const aussen = new Vector3().setFromMatrixColumn(m, 0).negate();
  const grund = kies(1087 + mitte.x, 859 + mitte.z) - 46.5;
  mitte.y = grund + .775 + .085 * glatt(3.9, 2, z) - .46 * glatt(9.2, 12.6, z);
  const strahl = new Ray(mitte, aussen), treffer = new Vector3();
  let breite = 0;
  for (let i = 0; i < rumpfIndex; i += 3) {
    const a = rumpf[N.idx[i]], b = rumpf[N.idx[i + 1]], c = rumpf[N.idx[i + 2]];
    if (!a || !b || !c || Math.abs(a.x - mitte.x) > 3) continue;
    if (strahl.intersectTriangle(a, b, c, false, treffer)) {
      const d = treffer.distanceTo(mitte);
      if (d < 2.6) breite = Math.max(breite, d);
    }
  }
  if (breite < .2) throw Error('Kein Saumansatz bei ' + z);
  const wurzel = mitte.addScaledVector(aussen, breite - .112 + .029 * glatt(3.25, 2.2, z));
  const rand = wurzel.clone().addScaledVector(aussen, .275 - .087 * glatt(4.3, 5.8, z) * glatt(8.8, 7.4, z) + .402 * glatt(8.7, 12.6, z));
  rand.z = vereine(rand.z, 2.365, .12);
  return { wurzel, rand, z };
}
const schnitte = Array.from({ length: 61 }, (_, i) => saumschnitt(misch(2.07, 12.6, i / 60)));
// Der Fächer dreht sich aus der letzten Rippe um die aufliegende Spitze
// (Messpunkt 1094,20 / 851,60). Die inneren Kanten bleiben im Schwanz.
const ende = schnitte.at(-1), mitte = new Vector3().setFromMatrixPosition(rahmen(12.6));
mitte.y = ende.wurzel.y;
for (const [x, z] of [[8.55, -5.94], [8.29, -6.45], [7.81, -6.94], [7.48, -7.25], [7.2, -7.4], [6.88, -7.31], [6.43, -6.99], [6.3, -6.6], [6.43, -6.1], [6.94, -5.52], [7.36, -5.11]]) {
  const rand = new Vector3(x, mitte.y, z);
  schnitte.push({ wurzel: mitte.clone().addScaledVector(rand.clone().sub(mitte).normalize(), .14), rand, z: 12.6 });
}
// Gleichmässige Strahlenabstände entlang der freien Kante, vier Abschnitte
// pro Rippe. Die Karte folgt derselben Phase. Wellenhöhe am Rand 24 mm.
// Teilung am Kies entlang, am Fächer im Grundriss.
const kante = new CatmullRomCurve3(schnitte.map(({ rand, z }) => {
  const p = z < 12.6 ? rand : ende.rand;
  return new Vector3(rand.x, kies(1087 + p.x, 859 + p.z) - 46.5, rand.z);
}));
kante.arcLengthDivisions = 1000;
const ansatz = new CatmullRomCurve3(schnitte.map(s => s.wurzel));
const rippen = Math.round(kante.getLength() / .30);
function saum(t, q) {
  const u = kante.getUtoTmapping(t), i = Math.min(schnitte.length - 2, Math.floor(u * (schnitte.length - 1)));
  const z = misch(schnitte[i].z, schnitte[i + 1].z, u * (schnitte.length - 1) - i);
  // Schräg zurücklaufende Strahlen aus heck-spiel. Wechsel der Randtiefe
  // an den aus der Übermalung abgelesenen Büscheln längs der Aussenkurve.
  const zug = glatt(2.4, 4.3, z) * glatt(12.1, 10.4, z);
  const w = ansatz.getPoint(kante.getUtoTmapping(t - .24 * zug / kante.getLength())), r = kante.getPoint(u), rippe = (.5 + .5 * Math.cos(2 * Math.PI * rippen * t)) ** 2;
  // An der gemessenen Spitze läuft die Randwelle aus, damit der
  // äusserste Punkt weder über den Messort noch über 5 cm Luft gerät.
  const spitze = glatt(-6.8, -7.34, r.z);
  const welle = .04 + .055 * (glatt(4, 5, z) * glatt(6.7, 5.2, z) + glatt(7, 8.6, z) * glatt(9.4, 8.7, z) + glatt(9.8, 10.4, z) * glatt(11.9, 10.9, z));
  const p = w.clone().lerp(r, q + welle * q * (rippe - .5) * (1 - spitze));
  const grund = kies(1087 + p.x, 859 + p.z) - 46.5;
  p.y = misch(w.y, grund + .031, q) + rippe * q * (.022 - .005 * spitze + .075 * (1 - q));
  // Die aufgefächerten Strahlen tragen die Membran bis zum aufliegenden Rand.
  p.y += .055 * glatt(.75, 1.45, Math.hypot(w.x - r.x, w.z - r.z)) * 6.75 * q ** 2 * (1 - q);
  const m = new Matrix4(); m.elements.fill(0);
  for (const [n, g] of kette(z)) for (let k = 0; k < 16; k++) m.elements[k] += bindung[NR[n]].elements[k] * g;
  return { ort: p.applyMatrix4(m.invert()).toArray(), gew: G(kette(z)) };
}
feld(4 * rippen, 7, (t, q) => saum(t, q).ort, (t, q) => saum(t, q).gew, rippen / 24);
const saumEnde = N.pos.length / 3;
console.log('Saum', rippen, 'Rippen auf', kante.getLength().toFixed(2), 'm');

// Den gebogenen Saum, die Auflageflächen und Lippen neu ausleuchten. UV-Nähte
// teilen sich dieselbe Flächennormale, auch über die letzte Rippe zum Fächer.
const sammlung = new Map(), normalen = [];
for (let i = 0; i < saumEnde; i++) {
  if (i >= rumpfEnde && i < saumAnfang) continue;
  const ort = N.pos.slice(i * 3, i * 3 + 3).map(v => Math.round(v * 1e5)).join(',');
  if (!sammlung.has(ort)) sammlung.set(ort, new Vector3());
  normalen[i] = sammlung.get(ort);
}
for (let i = 0; i < N.idx.length; i += 3) {
  const [a, b, c] = N.idx.slice(i, i + 3);
  if (!normalen[a] && !normalen[b] && !normalen[c]) continue;
  const [A, B, C] = [a, b, c].map(k => new Vector3().fromArray(N.pos, k * 3));
  const n = B.sub(A).cross(C.sub(A));
  if (n.dot(punkt.fromArray(N.nor, a * 3)) < 0) n.negate();
  for (const k of [a, b, c]) normalen[k]?.add(n);
}
normalen.forEach((n, i) => { if (n.lengthSq()) n.normalize().toArray(N.nor, i * 3); });

// Erst jetzt abwickeln. Gelenke, Druck am Blech und Kiesauflage zählen
// zur Oberfläche. Farbe und Gelenkgewichte bleiben in der Bindelage.
const lage = Array.from({ length: rumpfEnde }, (_, i) => {
  const p = new Vector3().fromArray(N.pos, i * 3), q = new Vector3();
  for (let j = 4 * i; j < 4 * i + 4; j++) q.addScaledVector(p.clone().applyMatrix4(bindung[N.jo[j]]), N.we[j]);
  return q;
});
const atlas = abwickeln({ ...N, idx: N.idx.slice(0, rumpfIndex) }, KARTE, {
  lage, teil: p => p[2] - Z0 < 4.4 ? [1, 1.2] : [2, 1], rand: 2,
});
const H = atlas.netz, versatz = H.pos.length / 3 - rumpfEnde;
const e1 = mitStreifen(backe(atlas, stoff), 128, flossenbild), e2 = mitStreifen(e1.felder, 32, bartelbild);
const hautbild = await bilder(e2.felder, { farbeQ: 54, normalQ: 61, normalB: KARTE * .75, rauB: 576, rauQ: 46 });
console.log('Hautkarten KiB', Object.values(hautbild).map(b => Math.round(b.length / 1024)));
H.uv = H.uv.map((v, i) => i % 2 ? e2.v(e1.v(v)) : v);
for (const [feld, zahl] of [['pos', 3], ['nor', 3], ['col', 3], ['jo', 4], ['we', 4], ['uv', 2]]) H[feld].push(...N[feld].slice(rumpfEnde * zahl));
for (const i of N.idx.slice(rumpfIndex)) H.idx.push(i + versatz);

// Die geschlossene Fläche aus oberflaeche hat bereits je Kante zwei
// entgegengesetzte Umlaufrichtungen. Der gemeinsame Schreiber richtet
// einzelne Dreiecke nach der gemittelten Normale aus. An Druckfalten
// trennt das Nachbarn für welsbruch. Den Umlauf des Rumpfs beibehalten.
const umlauf = Uint16Array.from(H.idx.slice(0, rumpfIndex));
const summe = schreibe(d, szene, skin, [{ name: 'Haut', netz: H, uvRaster: 32768, bilder: hautbild, doppelt: true, raster: 1024 }, { name: 'Augen', netz: augen, rau: .06, raster: 2048 }, { name: 'Anlage', netz: T, bilder: teilbild, raster: 1024 }]);
const hautknoten = szene.listChildren().find(k => k.getName() === 'Haut');
hautknoten.getMesh().listPrimitives()[0].getIndices().getArray().set(umlauf);
// Wasserlinie (`src/world/welswasser.ts`): Spanten des Vorderleibs vom Maul bis an den Pfeiler, dazu Fäden, die von Barteln und Wülsten tropfen.
const rund3 = v => Math.round(v * 1e3) / 1e3;
const wasser = { spanten: [], gelenke: [], faeden: [] };
for (let i = 0; i < 34; i++) { const z = misch(Z0 + .05, -1.5, (i / 33) ** 1.25), [b, o, u] = masse(z - Z0); wasser.spanten.push([z, 0, b, o, u, 2.1, b * .94].map(rund3)); wasser.gelenke.push(kette(z).filter(([, w]) => w > .004).map(([n, w]) => [n, rund3(w)])); }
for (const [L, f] of [['R', 1], ['L', -1]]) { for (let i = 0; i < 5; i++) wasser.faeden.push(['Bartelmitte_' + L, ...[(2.8 + .3 * i) * f, .40 - .05 * i, Z0 + .80 + .33 * i].map(rund3), 1.4]); for (let i = 0; i < 9; i++) { const z = -2 - i * 1.15, [b] = masse(z - Z0); wasser.faeden.push([kette(z).sort((a, c) => c[1] - a[1])[0][0], ...[(b + .12) * f, .55 + .25 * Math.sin(i * 2.4 + f), z].map(rund3), 1.6]); } }
hautknoten.setExtras({ wasser, kampf, vorn: +VORN.toFixed(3), lang: +LANG.toFixed(3) });
d.createExtension(EXTTextureWebP).setRequired(true); d.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
await d.transform(prune({ keepLeaves: true, keepAttributes: true }), resample(), reorder({ encoder: MeshoptEncoder, target: 'size' }), quantize({ pattern: /^(NORMAL|TEXCOORD_0|WEIGHTS_0)$/, quantizeNormal: 10, quantizeTexcoord: 14 }));
await io.write(ziel, d); console.log(`${ziel}: ${summe} Dreiecke, ${GELENK.length} Gelenke, ${((await stat(ziel)).size / 1024).toFixed(0)} KB, ${((Date.now() - t0) / 1000).toFixed(1)} s`);
