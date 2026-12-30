/**
 * D760: Haar der Brachgängerin als Karten entlang geführter Bahnen: vom Scheitel über die Schläfen zum Knoten, dazu lose
 * Locken und Flaum. Form nach dem Zielbild G-150, Kopfhaut und Ansatz aus dem Unterhaar der Studie. Reines Node, fester Saatwert.
 */
/** D1402: Wer Vollbart trägt, hat zwei Felder mehr im Strähnenbild (`BARTHAAR` in `haarfoto.mjs`). */
export const FELDER = process.env.FIGUR === 'foerster' ? 10 : 8, VOLL = 7;
/** Gleicht die mittlere Helligkeit des Strähnenbilds an die Haarfarbe in `held.ts` an. */
const HELL = 1;
/** Helligkeitsunterschied zwischen einzelnen Haaren (1 = voll). Aus Gesprächsnähe fallen mehrere Haare auf einen Bildpunkt, mit vollem Unterschied sah das nach Draht aus (D922). */
const UNTERSCHIED = .62;
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], plus = (a, b, t = 1) => [a[0] + b[0] * t, a[1] + b[1] * t, a[2] + b[2] * t];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], kreuz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const eins = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); }, klemme = v => Math.min(1, Math.max(0, v)), G = Math.PI / 180;
const weich = (a, b, v) => { const t = klemme((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const MITTE = [0, 1.665, .015];
/** Azimut 0 = Gesicht (−z), positiv nach +x. */
const richtung = (az, el) => [Math.sin(az * G) * Math.cos(el * G), Math.sin(el * G), -Math.cos(az * G) * Math.cos(el * G)];

/** Der Knoten der Studie ist klein. Im Zielprofil liegt seine Mitte 41 mm unter und 212 mm hinter den Pupillen, er misst rund 7 cm. Ändert die Ecken am Ort. */
export function hebeKnoten(pos, { mass = [1.12, 1.12, 1.25], schub = [0, -.001, .012] } = {}) {
  const m = [0, 0, 0]; for (let i = 0; i < pos.length; i++) m[i % 3] += pos[i] / (pos.length / 3);
  for (let i = 0; i < pos.length; i++) pos[i] = m[i % 3] + (pos[i] - m[i % 3]) * mass[i % 3] + schub[i % 3];
}
/**
 * Die Haarkappe der Studie steht 15–25 mm über dem Schädel; mit dem Haar darüber wurde der Hinterkopf 15–30 mm zu tief (D776).
 * Zieht sie an die Haut heran, am dünnen Rand kaum. Ändert die Ecken am Ort. Streng zurückgebundenes Haar liegt auf 7–9 mm (`kappe` .16–.22): Mit .6 war es
 * an den Schläfen 17 % breiter als die Ohren, auf beiden Vorbildern schliesst es mit ihnen ab (D922).
 */
export function senkeKappe(grund, kopf, anteil = .6) {
  const NA = 60, NE = 30, R = new Float32Array(NA * NE), ort = p => { const d = sub(p, MITTE), r = Math.hypot(...d); return [d, r, (Math.asin(d[1] / r) / G + 90) / 6 - .5, (Math.atan2(d[0], -d[2]) / G + 180) / 6 - .5]; };
  for (let i = 0; i < kopf.length; i += 3) { const [, r, e, a] = ort(kopf.slice(i, i + 3)), k = Math.min(NE - 1, Math.max(0, Math.round(e))) * NA + (Math.round(a) + NA) % NA; if (r < .2) R[k] = Math.max(R[k], r); }
  for (let n = 0; n < 30; n++) for (let e = 0; e < NE; e++) for (let a = 0; a < NA; a++) if (!R[e * NA + a]) { let s = 0, m = 0; for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const v = R[Math.min(NE - 1, Math.max(0, e + j)) * NA + (a + i + NA) % NA]; if (v) { s += v; m++; } } if (m) R[e * NA + a] = s / m; }
  for (let i = 0; i < grund.length; i += 3) {
    const [d, r, e, a] = ort(grund.slice(i, i + 3)), e0 = Math.floor(e), a0 = Math.floor(a), w = (y, x) => R[Math.min(NE - 1, Math.max(0, y)) * NA + (x + NA) % NA], h = (w(e0, a0) * (1 - a + a0) + w(e0, a0 + 1) * (a - a0)) * (1 - e + e0) + (w(e0 + 1, a0) * (1 - a + a0) + w(e0 + 1, a0 + 1) * (a - a0)) * (e - e0), dick = r - h, fest = anteil < .5 ? .0025 : .004;
    if (dick > fest) { const n = h + fest + (dick - fest) * anteil; for (let k = 0; k < 3; k++) grund[i + k] = MITTE[k] + d[k] / r * n; }
  }
}
/** Haaransatz des Zielbilds G-150 von der Stirnmitte bis vor das Ohr, mm: Abstand zur Mitte, Höhe über den Pupillen (Vorderansicht), Tiefe vor der Hornhaut (Profil). */
export const ANSATZ = [[0, 76, 1], [12, 74, 1], [24, 69, -2], [34, 61, -8], [42, 50, -17], [49, 35, -28], [55, 18, -39], [59, 2, -49], [63, -10, -57]];
/** Haarlinie kurzer Haare hinter dem gemessenen Ansatz (D929), [Seitenwinkel, Höhenwinkel] in Grad um `MITTE`: Unterkante der Koteletten, Bogen über das Ohr, dahinter hinab zum Nacken. */
export const KRANZ = [[60, -15], [79, -15], [83, -5], [103, -4], [108, -9], [113, -22], [119, -38], [130, -45], [152, -47], [180, -49]];
/** Ansatz als Höhenwinkel je Seitenwinkel; hinter dem letzten Punkt gilt `kranz`, ohne ihn `null`. */
export function ansatzwinkel(ansatz = ANSATZ, kranz) {
  const p = ansatz.map(([x, y, z]) => { const d = eins(sub([x / 1000, 1.6524 + y / 1000, -.076 - z / 1000], MITTE)); return [Math.atan2(d[0], -d[2]) / G, Math.asin(d[1]) / G]; });
  return az => { const s = Math.abs(az); if (s > p.at(-1)[0]) { if (!kranz) return null; const w = Math.min(180, s > 180 ? 360 - s : s), i = Math.max(1, kranz.findIndex(q => q[0] >= w)), [a, b] = [kranz[i - 1], kranz[i]]; return a[1] + (b[1] - a[1]) * weich(a[0], b[0], w); } const i = Math.max(1, p.findIndex(q => q[0] >= s)), [a, b] = [p[i - 1], p[i]]; return a[1] + (b[1] - a[1]) * klemme((s - a[0]) / Math.max(1e-6, b[0] - a[0])); };
}
/** Winkelabstand eines Punkts zum Ansatz in Grad: positiv im Haar, `null` ausserhalb der gemessenen Linie. */
/** Echter Abstand zur Haarlinie in Grad, im Haar positiv (D929). Der Höhenwinkel allein log an der Schläfe: Dort läuft die Linie steil, zwei Grad Höhe waren kaum ein Millimeter. */
export const zurLinie = linie => (az, el) => { const c = Math.cos(el * G); let b = 99; for (let i = -14; i <= 14; i++) { const l = linie(az + i); if (l === null) return null; b = Math.min(b, Math.hypot(i * c, l - el)); } return el > linie(az) ? b : -b; };
/** D1223: Haarlinie als Zug in der Fläche (Seitenwinkel, Höhe) von der Stirnmitte bis zum Nacken, eine Kopfhälfte. Als Höhe je Seitenwinkel ging jede Stelle verloren, an der die Linie unter
 * der Geheimratsecke wieder nach vorn kommt: Das Schläfenhaar begann 2 cm zu weit hinten, mit senkrechtem Schnitt. `abstand` in Grad, im Haar positiv. */
export function haarlinie(ansatz, kranz) {
  const p = ansatz.map(([x, y, z]) => { const d = eins(sub([x / 1000, 1.6524 + y / 1000, -.076 - z / 1000], MITTE)); return [Math.atan2(d[0], -d[2]) / G, Math.asin(d[1]) / G]; }), weit = Math.max(...p.map(q => q[0]));
  const zug = [...p, ...kranz.filter(q => q[0] > weit + 1)], ring = [...zug, [180, 90], [0, 90]];
  const abstand = (az, el) => { az = Math.abs(az); if (az > 180) az = 360 - az; const c = Math.cos(el * G); let b = 1e9, drin = false;
    for (let i = 0; i < ring.length; i++) { const [ax, ay] = ring[i], [bx, by] = ring[(i + 1) % ring.length]; if (ay > el !== by > el && az < ax + (el - ay) / (by - ay) * (bx - ax)) drin = !drin; if (i >= zug.length - 1) continue; const vx = (bx - ax) * c, vy = by - ay, wx = (az - ax) * c, wy = el - ay, t = klemme((wx * vx + wy * vy) / (vx * vx + vy * vy || 1)); b = Math.min(b, Math.hypot(wx - t * vx, wy - t * vy)); }
    return drin ? b : -b; };
  return { zug, abstand };
}
export function ansatzabstand(ansatz, kranz) { const { abstand } = haarlinie(ansatz, kranz); return p => { const d = eins(sub(p, MITTE)); return abstand(Math.atan2(d[0], -d[2]) / G, Math.asin(d[1]) / G); }; }
export function ansatzmass(ansatz, kranz) { const w = ansatzwinkel(ansatz, kranz); return p => { const d = eins(sub(p, MITTE)), a = w(Math.atan2(d[0], -d[2]) / G); return a === null ? null : Math.asin(d[1]) / G - a; }; }
/** Kappe am Ansatz auf die Haut auslaufen lassen (D922). Sonst endet sie vorn als dicke Schale mit dunklem Spalt darunter, das war die Perückenkante. Volle Dicke erst 17° (rund 3 cm) hinter der Linie. */
export function laufeAus(grund, kopf, ansatz) {
  const mass = ansatzmass(ansatz), K = [], [x, , z] = ansatz.at(-1), ende = Math.atan2(x / 1000, .076 + z / 1000 + MITTE[2]) / G; for (let i = 0; i < kopf.length; i += 3) if (kopf[i + 1] > 1.63 && kopf[i + 2] < .06) { const d = sub(kopf.slice(i, i + 3), MITTE), r = Math.hypot(...d); K.push([...d.map(v => v / r), r]); }
  for (let i = 0; i < grund.length; i += 3) {
    const p = grund.slice(i, i + 3), m = mass(p); if (m === null || m > 17) continue; const d = sub(p, MITTE), r = Math.hypot(...d), u = d.map(v => v / r), az = Math.abs(Math.atan2(d[0], -d[2]) / G), nah = [[-1, 0], [-1, 0], [-1, 0], [-1, 0]];
    for (const k of K) { const c = k[0] * u[0] + k[1] * u[1] + k[2] * u[2]; if (c > nah[3][0]) { nah[3] = [c, k[3]]; nah.sort((a, b) => b[0] - a[0]); } }
    let s = 0, h = 0; for (const [c, w] of nah) { const g = 1 / (1e-6 + 1 - c); s += g; h += g * w; } h /= s; const t = Math.max(weich(-1, 17, m), weich(ende - 12, ende, az)), n = h + .0004 + Math.max(0, r - h) * t; if (n < r) for (let k = 0; k < 3; k++) grund[i + k] = MITTE[k] + u[k] * n;
  }
}
/** Vorgaben je Figur: Höhe der Lagen übereinander (`stapel`), Bündelhöhe, Fülle, Welle (Faktoren), lose Locken je Seite, Anteil grauer Karten, Scheitel in Grad, Abstand der dichten Lagen vom Ansatz in Grad, `ab` = lose Locken erst ab diesem Anteil des Wegs von der Schläfe zum Nacken, `lang` = ihre Länge (Faktor), `kraus` = Zahl kurzer krauser Härchen über dem Umriss, `wurzel` = so viel der Bildhöhe überspringen die vorderen Karten: Im Strähnenbild beginnen die Haare versetzt, auf einer 15 cm langen Karte blieben am Ansatz
 * sonst 1 bis 2 cm Kappe als glattes Band frei. `ruhig` = so viel des Helligkeits- und Wölbungsunterschieds zwischen den Karten fällt weg: Voll lesen sie sich in der Sonne als Tonwülste. `ohr` = so viele Grad reicht das
 * Haar zwischen Schläfe und Ohr tiefer als die Kappe der Studie, sonst steht dort nackte Haut. `wickel` = Karten um den Knoten, `faden` = feine lose Strähnen je Seite, vor und hinter dem Ohr (D937).
 * `licht` gesetzt = dünnes Haar am Ansatz: helle Wurzeln, helle Haut darunter. `zacken` = so viele Grad weicht die Haarlinie unregelmässig zurück. */
export const FRISUR = { stapel: 1, hub: 1, voll: 1, welle: 1, je: 25, grau: 0, scheitel: -11, luft: 0, ab: 0, lang: 1, kraus: 0, wurzel: 0, ruhig: 0, ohr: 0, saum: 0, knotenton: 1 /* Helligkeit des Knotens, 1 = wie der Kopf (D1229: im Foto der Magd ist er das dunkelste Haar) */, schlaefe: 72, schlaefbis: 88 /* Seitenwinkel, bis zu dem sie stehen; 108 bricht auch die Kante über dem Ohr (D1229) */, nacken: 1, wickel: 96, faden: 0, vorohr: 3, licht: 0, zacken: 0 };
/**
 * D1229: Strähnenrichtung (Wurzel → Spitze) je Ecke für das Glanzband in `held.ts`, Werte −1 … 1. Aus den Bildableitungen war sie je Dreieck eine andere, das Band sprang an jeder Karte und
 * einzelne Kartenstücke leuchteten als Rechtecke auf. Hier folgt sie aus Netz und Bildspur und mischt sich zu `anteil` mit den Nachbarn im Umkreis `weit`, gewichtet nach Abstand und Lage.
 */
export function strichfeld({ pos, nor, uv, idx }, { weit = .014, anteil = .85 } = {}) {
  const n = pos.length / 3, roh = new Float32Array(3 * n), aus = new Float32Array(4 * n);
  for (let i = 0; i < idx.length; i += 3) {
    const [a, b, c] = [idx[i], idx[i + 1], idx[i + 2]], u1 = uv[2 * b] - uv[2 * a], u2 = uv[2 * c] - uv[2 * a], v1 = uv[2 * b + 1] - uv[2 * a + 1], v2 = uv[2 * c + 1] - uv[2 * a + 1], det = u1 * v2 - u2 * v1; if (Math.abs(det) < 1e-12) continue;
    const t = [0, 1, 2].map(k => (u1 * (pos[3 * c + k] - pos[3 * a + k]) - u2 * (pos[3 * b + k] - pos[3 * a + k])) * Math.sign(det)), l = Math.hypot(...t) || 1; for (const e of [a, b, c]) for (let k = 0; k < 3; k++) roh[3 * e + k] += t[k] / l;
  }
  for (let i = 0; i < n; i++) { const o = 3 * i, l = Math.hypot(roh[o], roh[o + 1], roh[o + 2]) || 1; for (let q = 0; q < 3; q++) roh[o + q] /= l; }
  const zelle = i => [0, 1, 2].map(k => Math.floor(pos[3 * i + k] / weit)), schl = (x, y, z) => ((x + 512) * 1024 + y + 512) * 1024 + z + 512, faecher = new Map(); for (let i = 0; i < n; i++) { const s = schl(...zelle(i)); (faecher.get(s) ?? faecher.set(s, []).get(s)).push(i); }
  for (let i = 0; i < n; i++) {
    const [x, y, z] = zelle(i), o = 3 * i, m = [0, 0, 0], flaeche = [0, 0, 0]; let w = 0;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) for (const j of faecher.get(schl(x + a, y + b, z + c)) ?? []) {
      const q = 3 * j, d2 = ((pos[q] - pos[o]) ** 2 + (pos[q + 1] - pos[o + 1]) ** 2 + (pos[q + 2] - pos[o + 2]) ** 2) / weit ** 2; if (d2 >= 1) continue; const lage = nor[q] * nor[o] + nor[q + 1] * nor[o + 1] + nor[q + 2] * nor[o + 2]; if (lage < .3) continue;
      const k = roh[q] * roh[o] + roh[q + 1] * roh[o + 1] + roh[q + 2] * roh[o + 2], g = (1 - d2) ** 2 * lage * k; /* Vorzeichen und Gewicht: Quer Laufendes zählt kaum. */ w += Math.abs(g); for (let e = 0; e < 3; e++) { m[e] += g * roh[q + e]; flaeche[e] += (1 - d2) ** 2 * lage * nor[q + e]; }
    }
    const f = eins(flaeche); let t = [0, 1, 2].map(k => (1 - anteil) * roh[o + k] + (w ? anteil * m[k] / w : 0)); const aufF = dot(t, f); t = t.map((v, k) => v - aufF * f[k]); const l = Math.hypot(...t); /* Gegen die gemittelte Fläche gerichtet: Die Neigung der einzelnen Karte stünde sonst wieder im Glanz. */ if (l > 1e-6) for (let k = 0; k < 3; k++) aus[4 * i + k] = t[k] / l;
  }
  return aus;
}
/** Kopfhaut als Abstand je Richtung (`haut`) und Haarlinie als Höhenwinkel je Seitenwinkel (`linie`), aus Kopf und Unterhaar. */
export function kopfhaut(kopf, grund, art) {
  // Kopfhaut als Abstand je Richtung (3°-Raster, danach geglättet), aus Kopf und Unterhaar.
  const NA = 120, NE = 60, R = new Float32Array(NA * NE), ansatz = new Float32Array(NA).fill(90);
  const trage = (pos, istGrund) => { for (let i = 0; i < pos.length; i += 3) {
    const d = sub(pos.slice(i, i + 3), MITTE), r = Math.hypot(...d), el = Math.asin(d[1] / r) / G, az = Math.atan2(d[0], -d[2]) / G, a = Math.floor((az + 180) / 3) % NA, e = Math.min(NE - 1, Math.floor((el + 90) / 3));
    if (r < .2) R[e * NA + a] = Math.max(R[e * NA + a], r); if (istGrund) ansatz[a] = Math.min(ansatz[a], el);
  } };
  trage(kopf, false); trage(grund, true);
  for (let n = 0; n < 40; n++) for (let e = 0; e < NE; e++) for (let a = 0; a < NA; a++) if (!R[e * NA + a]) { let s = 0, m = 0; for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const v = R[Math.min(NE - 1, Math.max(0, e + j)) * NA + (a + i + NA) % NA]; if (v) { s += v; m++; } } if (m) R[e * NA + a] = s / m; }
  const haut = d => { const el = (Math.asin(Math.max(-1, Math.min(1, d[1]))) / G + 90) / 3 - .5, az = (Math.atan2(d[0], -d[2]) / G + 180) / 3 - .5, e0 = Math.floor(el), a0 = Math.floor(az), fe = el - e0, fa = az - a0;
    const w = (e, a) => R[Math.min(NE - 1, Math.max(0, e)) * NA + (a + 2 * NA) % NA]; return (w(e0, a0) * (1 - fa) + w(e0, a0 + 1) * fa) * (1 - fe) + (w(e0 + 1, a0) * (1 - fa) + w(e0 + 1, a0 + 1) * fa) * fe; };
  const gemessen = ansatzwinkel(art.ansatz, art.kranz), linie = az => { const m = gemessen(az > 180 ? az - 360 : az); if (m !== null) return m; let s = 0; const a = Math.floor((az + 180) / 3); for (let k = -2; k <= 2; k++) s += Math.min(60, ansatz[(a + k + 2 * NA) % NA]) / 5; return s - art.ohr * weich(60, 74, Math.abs(az)) * weich(103, 90, Math.abs(az)); };
  return { haut, linie };
}
export function baueHaar(kopf, grund, knoten, { saat = 7, bahnen, ...eigene } = {}) { // `bahnen`: Liste, die Mittellinie, Querrichtung und halbe Breite jeder Karte aufnimmt (Haarprobe mit echten Strähnen).
  const art = { ...FRISUR, ...eigene }; let z = saat; const zufall = () => { z = z * 1664525 + 1013904223 >>> 0; return z / 4294967296; }, um = b => (zufall() * 2 - 1) * b;
  let z2 = saat + 99; const zufall2 = () => { z2 = z2 * 1664525 + 1013904223 >>> 0; return z2 / 4294967296; }; // Eigene Folge: Die übrige Frisur bleibt Strähne für Strähne gleich.
  const { haut, linie } = kopfhaut(kopf, grund, art);
  const kn = [0, 0, 0]; for (let i = 0; i < knoten.length; i++) kn[i % 3] += knoten[i] / (knoten.length / 3);

  /** D937: Eine Haarlinie wie mit dem Lineal liest sich als Perücke. Büschelweise beginnt das Haar bis zu `zacken` Grad später, an Stirn und Schläfe. */
  const buchtig = az => art.zacken * weich(88, 68, Math.abs(az)) * (.5 + .27 * Math.sin(az * .31 + 1.3) + .23 * Math.sin(az * .83 + .4)), wurzelton = s => { const t = .28 * weich(0, .3, s); return art.licht ? 1.12 - .12 * weich(.08, .4, s) : .72 + t; };
  let tiefstes = 9; for (let i = 1; i < grund.length; i += 3) tiefstes = Math.min(tiefstes, grund[i]);
  const aus = { pos: [], nor: [], uv: [], far: [], art: [], idx: [] };
  /** Karte entlang einer Bahn. `ein` blendet sie auf diesem Anteil ihrer Länge ein (D932): Mit übersprungenem Bildanfang (`v0`) setzte sie sonst als gerader Schnitt ein. `halb(s)` halbe Breite, `roll` kippt sie um die Bahn, `quer` ersetzt die Querrichtung. */
  let nr = 0; const grau = p => { const x = Math.sin(++nr * 91.7 + saat) * 43758.5453; return art.grau && x - Math.floor(x) < art.grau * (.4 + 1.8 * weich(.02, -.06, p[2] - MITTE[2])) ? 1.7 - .45 * art.ruhig : 1; }; // Grau kommt zuerst an Ansatz und Schläfen, hinten bleibt das Haar dunkel.
  const karte = (bahn, muster, halb, ton, { roll = 0, quer, kopfform = .62, v0 = 0, v1 = 1, ein = 0, dunkel = 1 } = {}) => {
    // Karten zum Knoten begannen bis zu 4 cm unter der Haarkappe und hingen als dunkle Strähne frei hinter dem Hals (D932).
    if (art.hell) { const ab = bahn.findIndex(p => p[1] > tiefstes + .002); if (ab < 0 || bahn.length - ab < 4) return; bahn = bahn.slice(ab); }
    ton = (.74 + (ton - .74) * (1 - art.ruhig)) * dunkel; let weiss = grau(bahn[0]); const ergraut = weiss > 1; if (art.foto) { if (weiss > 1) muster = art.ergraut[muster]; weiss = 1; } /* D1228: Grau je Haar im Strähnenbild statt je Karte */ const farbe = weiss > 1 ? [1, 1.13, 1.28] : [1, 1, 1]; ton *= weiss; const ab = aus.pos.length / 3, n = bahn.length, merk = bahnen && { p: [], q: [], h: [], ton, grau: ergraut }; if (merk) bahnen.push(merk);
    bahn.forEach((p, i) => {
      const s = i / (n - 1), t = eins(sub(bahn[Math.min(n - 1, i + 1)], bahn[Math.max(0, i - 1)])), a = eins(sub(p, MITTE)), l = eins([a[0], Math.max(-.12, a[1]), a[2]]); // Unter dem Kopf zeigte die Wölbung zum Boden, helles Nackenhaar stand schwarz in der Sonne (D932).
      let q = quer ? quer(i, t) : eins(kreuz(t, a)); if (roll) { const b = kreuz(t, q); q = eins(q.map((v, k) => v * Math.cos(roll) + b[k] * Math.sin(roll))); }
      let m = eins(kreuz(q, t)); if (dot(m, a) < 0) m = m.map(v => -v); const h = halb(s) * (weiss > 1 && art.licht ? .75 : 1); /* Graue Haare stehen einzeln; breit lagen sie als helle Streifen auf dem Kopf (D938). */ if (merk) { merk.p.push(p); merk.q.push(q); merk.h.push(h); }
      for (const v of [-1, 1]) {
        aus.pos.push(...plus(p, q, v * h)); aus.nor.push(...eins(m.map((x, k) => (1 - kopfform) * x + kopfform * l[k] + v * .28 * (1 - .8 * art.ruhig) * q[k])));
        aus.uv.push((muster + .5 + v * .48) / FELDER, v0 + (v1 - v0) * (.005 + .99 * s)); { const bild = art.farbton?.(p); aus.far.push(...farbe.map((f, k) => f * ton * wurzelton(s) * (bild ? bild[k] : 1))); } aus.art.push(ein ? weich(-.15 * ein, ein, s) : 1);
      }
      if (i) { // Vorderseite dorthin, wohin die Normale zeigt: Beidseitiges Material dreht sie sonst um, das Haar wird schwarz oder silbern.
        const e = ab + 2 * i, vorn = dot(kreuz(q, t), m) > 0; aus.idx.push(...(vorn ? [e - 2, e - 1, e, e, e - 1, e + 1] : [e - 2, e, e - 1, e, e + 1, e - 1])); }
    });
  };
  const zahl = {}, SCHEITEL = art.scheitel; // Im Zielbild 18 mm rechts der Bildmitte (D776), vorher auf der falschen Seite.
  /** Haar liegt in Bündeln: Benachbarte Karten teilen Höhe, Welle und Phase. Lagen alle gleich hoch, wirkte der Hinterkopf wie eine Kappe. */
  const buendel = Array.from({ length: 46 }, () => ({ hub: zufall() ** 1.4, ph: 6.28 * zufall(), wl: 1.5 + 1.2 * zufall(), hell: um(.16) }));
  const zu = (az, el) => buendel[(Math.floor((az + 180) / 17) * 2 + (el > 42 ? 1 : 0) + 46) % 46];
  /** Bahn vom Ansatz zum Knoten über einen Führungspunkt an der Seite. */
  const zug = (az, el, seite, lage, stuetzen, { welle = .0032, voll = 1, ende = 1, b = zu(az, el), locker = 1, dicht = 1 } = {}) => {
    const vorn = klemme(1 - Math.abs(az) / 110), oben = weich(35, 80, el);
    const d0 = richtung(az, el), hinten = weich(100, 150, Math.abs(az)), tief = hinten * (1 - weich(20, 45, el)),
      // Zurückgekämmt (D779): Von der Stirnmitte läuft das Haar über den Oberkopf, von der Schläfe über dem Ohr nach hinten. Vorher lag es quer über der Stirn wie ein Band.
      quer = weich(0, 62, Math.abs(az)), mitteAz = seite * ((64 + 34 * quer + .34 * Math.abs(az)) * (1 - hinten) + (.35 * Math.abs(az) + .65 * 176) * hinten + um(7)),
      mitteEl = ((80 - 60 * quer) * (1 - oben) + (62 - 20 * quer) * oben + um(6) * vorn) * (1 - hinten) + (tief ? .6 * el - 12 : 24) * hinten + um(6), d1 = richtung(mitteAz, mitteEl), dk = eins(sub(plus(kn, [um(.014), um(.016), 0]), MITTE));
    lage *= art.stapel; welle *= art.welle * (1 - .8 * (1 - quer) * (1 - hinten)); locker *= art.hub; voll *= art.voll; const ph = b.ph + um(.7), wl = (b.wl + um(.15)) * dicht, bahn = [];
    for (let i = 0; i < stuetzen; i++) {
      const s = i / (stuetzen - 1) * ende, u = 1 - s, w = 1.55 * 2 * u * s, d = eins([0, 1, 2].map(k => u * u * d0[k] + w * d1[k] + s * s * dk[k]));
      const hub = .0012 + (lage + locker * .0060 * b.hub * weich(.12, .4, s) * (1 - .6 * weich(.7, 1, s)) + voll * (.0062 - .001 * vorn) * Math.sin(Math.PI * Math.min(1, .3 * oben + s * (1.05 - .3 * oben))) ** .7) * weich(-.2 * oben, .13 - .07 * oben, s) * (1 - .55 * weich(.75, 1, s)) * (1 - .6 * (1 - quer) * (1 - hinten)) * (ende < 1 ? 1 - weich(.55 * ende, ende, s) : 1);
      const p = plus(MITTE, d, haut(d) + hub), auf = Math.sin(ph + wl * 6.28 * s) * welle * weich(.05, .35, s);
      bahn.push(plus(plus(p, [0, 1, 0], auf), d, .6 * Math.cos(ph + wl * 6.28 * s) * welle * weich(.05, .35, s)));
    }
    return bahn;
  };
  const start = aus.idx.length; let marke = start; const zaehle = n => { for (const b of bahnen ?? []) b.art ??= n; zahl[n] = (aus.idx.length - marke) / 3; marke = aus.idx.length; };
  // Drei Lagen von innen nach aussen: unten dicht und breit, aussen schmaler und welliger.
  for (const [l, [n, hoch, breit, wel, st]] of [[76, .001, .0095, .0018, 11], [112, .0032, .0090, .0045, 15], [96, .0052, .0078, .0080, 21]].entries()) for (let i = 0; i < n; i++) {
    const rand = i % 5 < 3; let az, el, seite;
    if (rand) { az = -150 + 300 * ((i * .618034) % 1); seite = az < SCHEITEL ? -1 : 1; el = linie(az) + buchtig(az) + (l ? 9 * zufall() * l : 1.2 * zufall()) + art.luft * weich(100, 60, Math.abs(az)); }
    else { seite = i % 2 ? 1 : -1; const lauf = zufall(); el = linie(0) + 1 + (144 - linie(0)) * lauf; az = SCHEITEL * (1 - lauf) + seite * (1 + (3 + 30 * weich(.35, 1, lauf)) * zufall()); if (el > 90) { el = 180 - el; az = 180 - az; if (az > 180) az -= 360; } }
    karte(zug(az, el, seite, hoch + .0025 * zufall(), st, { welle: wel, locker: l / 2, dicht: l === 2 ? 1.2 : 1 }), l === 2 ? 3 + i % 2 : i % 3, s => breit * (.75 + .25 * zufall()) * (.7 + .3 * weich(0, .2, s)) * (1 - .35 * weich(.7, 1, s)), (i % 6 === 0 ? .92 : .58 + .1 * l) + um(.08) + zu(az, el).hell * l / 2, { v0: rand ? art.wurzel * weich(110, 70, Math.abs(az)) : 0, ein: rand && Math.abs(az) < 110 ? .05 + .07 * zufall2() : art.foto ? .14 + .05 * (i % 4) : 0, roll: um(l ? .08 + .24 * weich(25, 75, Math.abs(az)) : .06) });
  }
  // Hinterkopf: vom Wirbel gerade hinab zum Knoten, sonst liegt dort die Kappe frei. Winkel über 90° beginnen vor dem Wirbel und schliessen den Scheitel.
  for (let i = 0; i < 46; i++) { const az = 180 + um(62), seite = az < 180 ? 1 : -1; karte(zug(az > 180 ? az - 360 : az, 48 + 66 * zufall(), seite, .003 + .006 * zufall(), 12, { welle: .003, voll: .8 }), i % 5, s => .0082 * (.6 + .4 * weich(0, .2, s)), (i % 6 === 0 ? .95 : .66) + um(.1), { roll: um(.2), ein: art.foto ? .16 + .05 * (i % 4) : 0 }); }
  // Am Scheitel beginnen die Haare knapp jenseits der Linie und fallen zur eigenen Seite: Das schliesst die Linie wie bei echtem Haar, frei lag dort die Kappe als Streifen (D776).
  for (let i = 0; i < 34; i++) {
    const seite = i % 2 ? 1 : -1, lauf = (((i >> 1) + zufall()) / 17) ** 1.7, el0 = linie(SCHEITEL) + .4 + (134 - linie(SCHEITEL)) * lauf, ueber = SCHEITEL * (1 - lauf) - seite * (1.5 + 3.5 * zufall()); let az = ueber, el = el0; if (el > 90) { el = 180 - el; az = 180 - az; if (az > 180) az -= 360; }
    karte(zug(az, el, seite, (.0042 + .0028 * zufall()) * (1 - .5 * art.ruhig), 14, { welle: .0066, voll: .85, dicht: 1.1 }), i % 4 ? i % 3 : 3 + (i >> 2) % 2, s => .0084 * (.7 + .3 * zufall()) * (.7 + .3 * weich(0, .2, s)) * (1 - .3 * weich(.75, 1, s)), .74 + um(.14), { roll: um(.12), ein: art.foto ? .12 + .04 * (i % 4) : 0 });
  }
  zaehle('Zug');
  // Ansatz: dünne, lockere Karten knapp vor der Haargrenze, damit sie ausläuft statt als Kante zu stehen.
  for (let i = 0; i < 128; i++) { const az = -172 + 344 * ((i * .618034) % 1), seite = az < SCHEITEL ? -1 : 1; karte(zug(az, linie(az) + buchtig(az) - (i % 3 ? 1.5 : 3.6) * weich(130, 95, Math.abs(az)) + 4 * zufall(), seite, .0008 + .003 * zufall(), 9, { welle: .0015, voll: .75, ende: .45 + .25 * zufall() + .3 * weich(60, 20, Math.abs(az)) }), i % 3 ? 3 + i % 2 : 5 + (i >> 2) % 2, s => .0066 * (.55 + .45 * weich(0, .3, s)), .86 + um(.14), { v0: art.wurzel * (.5 + .5 * (i % 4) / 3) * weich(110, 70, Math.abs(az)), ein: .1 + .12 * zufall2(), roll: um(.06 + .09 * weich(25, 75, Math.abs(az))) }); }
  // Dichte, anliegende Wurzeln über der Kante der Kappe (`saum` = Zahl). Unter weissem Haar stand ihr Schatten als dunkler Strich auf der Stirn (D929).
  for (let i = 0; i < art.saum; i++) { const az = -112 + 224 * ((i + zufall()) / art.saum), seite = az < SCHEITEL ? -1 : 1; karte(zug(az, linie(az) - 2.6 + 2 * zufall(), seite, .0002 + .0008 * zufall(), 8, { welle: .0012, voll: .7, ende: .3 + .2 * zufall() }), i % 3, s => .0052 * (.7 + .3 * weich(0, .3, s)), .9 + um(.12), { v0: .1, ein: .25, roll: um(.12) }); }
  // D938: Über dem Ohr schien zwischen den dünnen Strähnen die Haut durch. Dort liegt eine dichte Lage flach darunter.
  if (art.licht) for (let i = 0; i < 28; i++) { const seite = i % 2 ? 1 : -1, az = seite * (62 + 34 * ((i >> 1) + zufall2()) / 14); karte(zug(az, linie(az) + 1.5 + 13 * ((i >> 1) % 4 + zufall2()) / 4, seite, .0022, 9, { welle: .0012, voll: .5, ende: .42 }), art.foto ? 3 + i % 2 : i % 3, s => .0088 * (.75 + .25 * weich(0, .2, s)), .62 + .14 * (zufall2() - .5), { v0: .12, ein: .12 }); }
  zaehle('Ansatz');
  // D932: Kurzes Haar vor dem Ohr. Von der Schläfenspitze zum Ohr endete das Haar als gerade Unterkante auf nackter Haut.
  for (let i = 0; i < art.schlaefe; i++) {
    const seite = i % 2 ? 1 : -1, w = seite * (58 + (art.schlaefbis - 58) * ((i >> 1) + zufall2()) / (art.schlaefe / 2)), e0 = linie(w) + 2.5 - 5 * zufall2(), lang = 5 + 7 * zufall2(), bahn = [];
    for (let j = 0; j < 6; j++) { const u = j / 5, d = richtung(w + seite * lang * .75 * u, e0 - lang * .8 * u * (1 - .35 * u)); bahn.push(plus(MITTE, d, haut(d) + .0008 + .0012 * u)); }
    karte(bahn, i % 3 || art.foto ? 5 + (i >> 1) % 2 : 3, s => .0042 * (1 - .4 * s), .84 + .24 * (zufall2() - .5), { ein: .35, kopfform: .85 });
  }
  zaehle('Schläfe');
  // Knoten: Karten, die ihn umwickeln.
  // Halbmesser je Richtung aus der Knotenform, sonst bleibt sie oben als glatte Kappe frei.
  const kp = Array.from({ length: knoten.length / 3 }, (_, i) => sub(knoten.slice(3 * i, 3 * i + 3), kn)), kr = u => { let m = .024; for (const p of kp) { const l = Math.hypot(...p); if (l > m && dot(p, u) > .955 * l) m = l; } return m; };
  for (let i = 0; i < art.wickel; i++) {
    const aussen = i >= art.wickel * 2 / 3, bog = (aussen ? 1.3 : 1.9) + 1.1 * zufall(), lage = .001 + (aussen ? .004 : .002) * zufall(), ph = 6.28 * zufall(), hoehe = -.35 + 2 * zufall(), w0 = 6.28 * zufall(), k = eins([um(.4), um(.4), 1]), e1 = eins(kreuz(k, [.1, 1, .3])), e2 = kreuz(k, e1);
    const bahn = []; for (let j = 0; j < 11; j++) { const w = w0 + bog * j / 10, u = eins(plus(plus(k.map(v => v * hoehe), e1, Math.cos(w)), e2, Math.sin(w))); bahn.push(plus(kn, u, kr(u) + lage + .0015 * Math.sin(ph + 1.7 * j) + (aussen ? .006 * (j / 10) ** 3 : 0))); }
    for (let r = 0; r < 2; r++) for (let j = 1; j < 10; j++) bahn[j] = bahn[j].map((v, q) => .5 * v + .25 * (bahn[j - 1][q] + bahn[j + 1][q]));
    karte(bahn, aussen ? 4 + i % 3 : i % 5, s => (aussen ? .0045 : .0072) * (1 - .4 * Math.abs(2 * s - 1)), .82 + um(.18), { dunkel: art.knotenton, quer: (j, t) => eins(kreuz(t, eins(sub(bahn[j], kn)))), kopfform: .15 });
  }
  zaehle('Knoten');
  // Lose Strähnen rund um den Kopf, je Seite gleichmässig von der Schläfe bis in den Nacken verteilt. Sie bestehen aus
  // einzelnen Haaren auf breiter Karte: Dichtes Haar auf schmaler Karte sah wie Schnur aus, gebündelt vor dem Ohr doppelt.
  const JE = art.je;
  for (let i = 0; i < 2 * JE; i++) {
    const seite = i % 2 ? 1 : -1, t = art.ab + (1 - art.ab) * ((i >> 1) + .15 + .7 * zufall()) / JE, nacken = t > .74; if (t > .55 && art.hell) continue; /* Helle Locken hinter dem Ohr und im Nacken hingen im Schatten des Knotens als dunkle Strähne (D932). */ const ohr = t > .4 && t <= .74, az = seite * (60 + (ohr || nacken ? 110 : 80) * t), el = nacken ? -13 + 9 * zufall() : ohr ? 12 + 16 * zufall() : 6 + 34 * zufall();
    const d0 = richtung(az, Math.max(el, linie(az) + 1)), w0 = plus(MITTE, d0, haut(d0) + .006 + .008 * zufall()), lang = (nacken ? .025 + .04 * zufall() : ohr ? .055 + .07 * zufall() : .095 + .09 * zufall()) * art.lang, aussen = eins([d0[0], 0, d0[2]]), gang = lang / (.038 + .022 * zufall()), n = Math.min(30, Math.max(nacken ? 9 : 14, Math.round(7.5 * gang) + 2)); // Sieben Stützpunkte je Welle, darunter wird sie eckig.
    const ph = 6.28 * zufall(), weit = .0055 + .0055 * zufall(), ab = (.003 + .017 * zufall()) * art.hub, seitl = [aussen[2], 0, -aussen[0]], vorn = um(.016), bahn = [];
    for (let j = 0; j < n; j++) {
      const s = j / (n - 1), a = weit * weich(0, .3, s) * (1 - .15 * s), w = ph + 6.28 * gang * s; let p = plus(plus(plus(w0, aussen, ab * Math.sin(Math.min(1, s * 1.4) * 1.57)), [0, -1, 0], lang * s ** 1.15), seitl, vorn * s);
      const d = eins(sub(p, MITTE)), f = haut(d) + .005 - Math.hypot(...sub(p, MITTE)); if (f > 0 && p[1] > 1.57) p = plus(p, d, f);
      bahn.push(plus(plus(p, aussen, .6 * a * Math.cos(w)), seitl, a * Math.sin(w)));
    }
    // Wo die Kopfhaut die Bahn hinausschiebt, entstünde ein Knick.
    for (let k = 0; k < 2; k++) for (let j = 1; j < n - 1; j++) bahn[j] = bahn[j].map((v, q) => .5 * v + .25 * (bahn[j - 1][q] + bahn[j + 1][q]));
    // Zwei gekreuzte Karten mit fester Querrichtung, die zweite schmaler. Drehten sie sich mit der Welle, sähen sie wie geflochten aus.
    for (const dreh of i % 2 && !art.foto ? [0, 1] : [0]) karte(bahn, dreh || i % 5 > 2 || art.foto ? 5 + (i >> 1) % 2 : 3 + (i >> 1) % 2, s => (dreh ? .0046 : art.foto ? .0042 : .0068) * (.6 + .6 * (i % 5) / 4) * (.7 + .3 * weich(0, .2, s)) * (1 - .45 * s), .95 + um(.14), { quer: (j, t) => { const q = eins(sub(seitl, t.map(v => v * dot(seitl, t)))); return dreh ? eins(kreuz(t, q)) : q; }, kopfform: .7, ein: art.foto ? .15 : 0 });
  }
  // D937: Feine lose Strähnen, die sich aus dem Zopf gelöst haben: wenige vor dem Ohr, die meisten dahinter bis unter den Kiefer. Sie hängen, folgen der Haut und schwingen am Ende leicht aus.
  for (let i = 0; i < 2 * art.faden; i++) {
    const seite = i % 2 ? 1 : -1, k = i >> 1, vor = art.vorohr > 0 && k % art.vorohr === 0 /* jede dritte; 0 = keine, auf glatter Wange lasen sie sich als Risse (D939) */, az = seite * (vor ? 66 + 12 * zufall2() : 106 + 34 * zufall2()), d0 = richtung(az, linie(az) + 1.5 + (vor ? 5 : 9) * zufall2()), aussen = eins([d0[0], 0, d0[2]]), seitl = [aussen[2], 0, -aussen[0]];
    const w0 = plus(MITTE, d0, haut(d0) + .0015), lang = vor ? .045 + .04 * zufall2() : .05 + .045 * zufall2(), ph = 6.28 * zufall2(), gang = .6 + .7 * zufall2(), weit = .002 + .003 * zufall2(), schwung = (zufall2() - .35) * .016 * (vor ? -seite : seite), bahn = [];
    for (let j = 0; j < 10; j++) {
      const s = j / 9, a = weit * weich(0, .4, s), w = ph + 6.28 * gang * s; let p = plus(plus(plus(w0, [0, -1, 0], lang * s), aussen, .004 * Math.sin(3.14 * s) + .005 * s * s + .6 * a * Math.cos(w)), seitl, schwung * s * s + a * Math.sin(w));
      const d = eins(sub(p, MITTE)), f = haut(d) + .0025 - Math.hypot(...sub(p, MITTE)); if (f > 0 && p[1] > 1.57) p = plus(p, aussen, Math.min(.02, f)); bahn.push(p);
    }
    for (let r = 0; r < 2; r++) for (let j = 1; j < 9; j++) bahn[j] = bahn[j].map((v, q) => .5 * v + .25 * (bahn[j - 1][q] + bahn[j + 1][q]));
    karte(bahn, 5 + k % 2, s => (.003 + .0022 * (k % 4) / 3) * (1 - .45 * s), 1 + .24 * (zufall2() - .5), { ein: .2, quer: (j, t) => eins(sub(seitl, t.map(v => v * dot(seitl, t)))), kopfform: .8 });
  }
  zaehle('Locken');
  // Nacken: kurze Haare laufen über die Haargrenze nach unten aus, sonst endet das Unterhaar dort wie abgeschnitten.
  for (let i = 0; i < 56; i++) {
    const seite = i % 2 ? 1 : -1, az = seite * (98 + 82 * ((i >> 1) + zufall()) / 28), e0 = linie(az) + 4 * zufall(), lang = (.012 + .018 * zufall()) * art.nacken, dreh = seite * um(9) - seite * 4, ph = 6.28 * zufall(), bahn = []; let wurzel;
    for (let j = 0; j < 6; j++) { const u = j / 5, d0 = richtung(az + dreh * u + 1.6 * Math.sin(ph + 5 * u) * u, e0), quer = eins([d0[0], 0, d0[2]]), ort = plus(MITTE, d0, haut(d0) + .0045); wurzel ??= ort;
      // Steil unter dem Kopf ändert ein Grad Drehung den Abstand um Zentimeter, das Haar stand bei der Magd als Fächer vom Hals ab (D922): Höhe und Abstand zur Kopfachse bleiben die der Wurzel.
      const r0 = Math.hypot(wurzel[0] - MITTE[0], wurzel[2] - MITTE[2]), frei = [MITTE[0] + quer[0] * r0, wurzel[1] - lang * u, MITTE[2] + quer[2] * r0]; let ein = 0;
      // Der Hals weicht unter der Haargrenze zurück: höchstens so weit nach innen, bis die Haut erreicht ist.
      for (let k = 0; k < 14; k++) { const d = sub(plus(frei, quer, -.001 * (k + 1)), MITTE); if (Math.hypot(...d) < haut(eins(d)) + .003 + .004 * u * (i % 4) / 3) break; ein = .001 * (k + 1); } bahn.push(plus(frei, quer, -Math.min(ein, .5 * lang * u))); }
    if (wurzel[1] < tiefstes + .004) continue; // Wurzel unter der Haargrenze: Der Strahl lief am Hals entlang.
    karte(bahn, i % 3 || art.foto ? 5 + (i >> 2) % 2 : 3, s => .0062 * (1 - (art.foto ? .8 : .35) * s) /* Kurze Karten stauchen das Strähnenbild, dicht belegt endeten sie stumpf (D1228) */, .82 + um(.14), { roll: um(art.foto ? .12 : .35), ein: art.foto ? .3 : 0, kopfform: art.foto ? .85 : .62 });
  }
  zaehle('Nacken');
  // Flaum: einzelne Haare, die sich über den ganzen Umriss heben, dazu kurze am Ansatz.
  for (let i = 0; i < 84; i++) {
    const seite = i % 2 ? 1 : -1, t = ((i >> 1) + zufall()) / 42, az = i % 4 < 2 ? SCHEITEL * (1 - t) + seite * (3 + 172 * t) : seite * (30 + 145 * t), el = i % 4 < 2 ? 35 + 45 * zufall() : linie(az) + 1 + 8 * zufall();
    karte(zug(az, el, seite, .004 + .008 * zufall() ** 1.5, 12, { welle: .003 + .0025 * zufall(), ende: .3 + .4 * zufall() }), 5 + (i >> 2) % 2, s => .0036 * (1 - .4 * s), 1 + um(.18), { roll: um(1) });
  }
  for (let i = 0; i < art.kraus; i++) { // Kurzes, widerspenstiges Haar, meist grau: hebt sich am Umriss und an den Schläfen ab.
    const seite = i % 2 ? 1 : -1, az = seite * 172 * zufall() ** .8, el = i % 3 ? linie(az) + 2 + 60 * zufall() : linie(az) + 5 * zufall(), ende = .07 + .13 * zufall();
    const heb = .002 + .007 * zufall() ** 2, bahn = zug(az, el, seite, .003 + .004 * zufall(), 7, { welle: (.003 + .005 * zufall()) / art.welle, ende }).map((p, j) => plus(p, eins(sub(p, MITTE)), heb * (j / 6) ** 1.4));
    karte(bahn, 5 + i % 2, s => .0034 * (1 - .5 * s), (art.grau ? 1.25 : .9) + um(.3), { roll: um(1.4) });
  }
  zaehle('Flaum');
  return { n: aus, zahl };
}

/**
 * Sieben Muster (0–2 dicht, 3–4 locker, 5–6 einzelne Locken), Feld 7 voll gedeckt mit Strähnenzeichnung. Rot/Grün/Blau = Helligkeit, Alpha = Deckung.
 * D776: Strähnen rund 0,1 mm statt 0,45 mm dick, zu gewellten Büscheln gefasst, Wurzeln versetzt. Vorbild ist die Blender-Probe mit 38.000 echten Strähnen.
 */
const BUESCHEL = [ // Büschel, Strähnen je Büschel, Halbmesser, freie Strähnen, Wellenhöhe, Wellen je Karte, Wurzelversatz
  [5, 44, .125, 70, .034, 3.1, .11], [6, 38, .11, 70, .040, 3.7, .11], [5, 44, .13, 70, .046, 2.6, .11], [4, 30, .085, 34, .055, 3.3, .14], [4, 28, .08, 34, .065, 2.7, .14], [2, 26, .085, 12, .085, 2.2, .16], [2, 22, .075, 14, .10, 1.7, .16], [8, 44, .10, 160, .018, 2, 0],
];
export async function haarbild(kb = 192, h = 1024) {
  const b = kb * BUESCHEL.length, d = new Uint8Array(b * h * 4), zufall = i => { const x = Math.sin(i * 127.1 + 31.7) * 43758.5453; return x - Math.floor(x); };
  for (let k = 0; k < BUESCHEL.length; k++) {
    const voll = k === VOLL, [nb, je, rb, frei, wh, wz, versatz] = BUESCHEL[k], hoehe = new Float32Array(kb * h).fill(-9), licht = new Float32Array(kb * h).fill(.3), deck = new Float32Array(kb * h), ph = 6.28 * zufall(k + 900); if (voll) deck.fill(1);
    for (let i = 0; i < frei + nb * je; i++) {
      const q = 1000 * k + i * 7.31, los = i < frei, c = los ? -1 : (i - frei) % nb, z = 500 + 31 * k + c * 3.7, mitte = los ? .06 + .88 * zufall(q) : (c + .5 + .5 * (zufall(z) - .5)) / nb, o = los ? 0 : (zufall(q + 1) + zufall(q + 2) - 1) * 1.15;
      const phase = ph + (los ? 2 * (zufall(q + 3) - .5) + 4 * mitte : .8 * c + 1.2 * (zufall(z + 1) - .5)), wellen = wz * (los ? .8 + .4 * zufall(q + 4) : .9 + .2 * zufall(z + 2)), hub = wh * (los ? .6 + .8 * zufall(q + 5) : .8 + .4 * zufall(z + 3)), ende = voll ? 1.3 : (los ? .55 + .5 * zufall(q + 6) : .86 + .18 * zufall(z + 4) - .16 * zufall(q + 6) ** 2), anfang = versatz * zufall(q + 7) ** 1.5;
      const halb = kb / 256 * (los ? .8 : 1) * (.75 + .5 * zufall(q + 8)), kamm = 1 - Math.min(1, o * o), tief = los ? -.6 * zufall(q + 9) : .55 * kamm + .45 * zufall(q + 9), hell = los ? .34 + .3 * zufall(q + 10) : (.40 + .30 * kamm + .22 * (zufall(q + 10) - .3)) * (.86 + .28 * zufall(z + 5)), e1 = .004 + .006 * zufall(q + 11), f1 = 5 + 9 * zufall(q + 12);
      for (let y = 0; y < h; y++) {
        const t = y / h; if (t < anfang) continue; const rest = klemme((ende - t) / .16); if (rest <= 0) break;
        const eng = 1 - .5 * weich(.05, .5, t) + .12 * Math.sin(6.28 * wellen * t + phase + 1.2), zu = voll ? 1 : 1 - .45 * weich(.72, 1.02, t), x = (.5 + (mitte - .5) * .92 * (voll ? 1 : 1 - .16 * t) + o * rb * eng * zu + hub * weich(0, .22, t) * Math.sin(6.28 * wellen * t + phase) + e1 * Math.sin(f1 * t * 3 + 9 * o + i)) * kb;
        const w = halb * (.45 + .55 * rest) * Math.min(1, .4 + (t - anfang) * 30), glanz = 1 + .16 * Math.cos(6.28 * wellen * t + phase); // Wellenkämme fangen Licht.
        for (let c1 = Math.max(0, Math.floor(x - w - 1)); c1 <= Math.min(kb - 1, Math.ceil(x + w + 1)); c1++) { const a = klemme(w - Math.abs(c1 + .5 - x) + .5), n = y * kb + c1; if (a <= 0) continue; if (a > deck[n]) deck[n] = a; if (a > .3 && tief > hoehe[n]) { hoehe[n] = tief; licht[n] = hell * glanz * (.82 + .18 * weich(0, .12, t)); } }
      }
    }
    for (let y = 0; y < h; y++) for (let c = 0; c < kb; c++) { const o = (y * b + k * kb + c) * 4, v = Math.round(255 * klemme((.44 + UNTERSCHIED * (licht[y * kb + c] - .44)) * HELL * (k > 2 && !voll ? 1.25 : 1))); d[o] = d[o + 1] = d[o + 2] = v; d[o + 3] = Math.round(255 * deck[y * kb + c]); }
  }
  return { d, b, h };
}
