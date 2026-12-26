/**
 * D1226: Strich und Farbe des Haars aus dem Vorlagenfoto. Je Ansicht misst ein Strukturtensor, wohin die Strähnen im Bild laufen; über die gelöste Fotokamera (`assets/kopf`) wird daraus
 * eine Richtung auf der Kopfhaut. Das Bild kennt nur die Linie, nicht Wurzel und Spitze: Das Vorzeichen und alles Ungesehene (Hinterkopf, linke Seite) kommt aus einem Grundstrich.
 */
import { readFileSync } from 'node:fs';
import sharp from 'sharp';
import { FELDER, haarlinie, kopfhaut, KRANZ, MITTE } from './haarbau.mjs';
import { FIGUR } from './menschkopf.mjs';
const G = Math.PI / 180, klemme = v => Math.min(1, Math.max(0, v)), weich = (a, b, v) => { const t = klemme((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], eins = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); }, auf = (d, v) => { const k = dot(d, v); return v.map((x, i) => x - k * d[i]); };
const richtung = (az, el) => [Math.sin(az * G) * Math.cos(el * G), Math.sin(el * G), -Math.cos(az * G) * Math.cos(el * G)];
/** Kasten dreimal, nahe an einer Glocke. */
const glaette = (q, B, H, r) => { for (let l = 0; l < 3; l++) for (const [n, m, s, t] of [[B, H, 1, B], [H, B, B, 1]]) { const z = new Float32Array(q.length); for (let j = 0; j < m; j++) { let a = 0; const o = i => j * t + Math.min(n - 1, Math.max(0, i)) * s; for (let i = -r; i <= r; i++) a += q[o(i)]; for (let i = 0; i < n; i++) { z[o(i)] = a / (2 * r + 1); a += q[o(i + r + 1)] - q[o(i - r)]; } } q = z; } return q; };
/** Rot zu Grün von Haut (kein Haar) bis Haar. D1353: Die Vorlagen von Förster und Schmiedin sind wärmer, dort liegt das Haar bei 1,1 bis 1,55 und die Haut ab 1,72 (`haarton` in `menschkopf.mjs`). */
const HAARTON = FIGUR.haarton ?? [1.62, 1.35];
/** Liest ein Foto: Strukturtensor, Haarfarbe und Haaranteil je Bildpunkt. */
export async function lies({ datei }) {
  const { data, info: { width: B, height: H } } = await sharp(datei).removeAlpha().toColourspace('srgb').raw().toBuffer({ resolveWithObject: true }), n = B * H, L = new Float32Array(n), m = new Float32Array(n), far = [0, 1, 2].map(() => new Float32Array(n));
  for (let i = 0; i < n; i++) { const [r, g, b] = [0, 1, 2].map(k => ((data[3 * i + k] / 255 + .055) / 1.055) ** 2.4); L[i] = Math.log(.02 + .2126 * r + .7152 * g + .0722 * b); m[i] = weich(...HAARTON, r / Math.max(.004, g)); [r, g, b].forEach((v, k) => { far[k][i] = v * m[i]; }); }
  const xx = new Float32Array(n), xy = new Float32Array(n), yy = new Float32Array(n), f = glaette(L, B, H, 1);
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < B - 1; x++) { const o = y * B + x, a = f[o + 1] - f[o - 1], b = f[o + B] - f[o - B], w = m[o]; xx[o] = w * a * a; xy[o] = w * a * b; yy[o] = w * b * b; }
  return { B, H, T: [xx, xy, yy].map(q => glaette(q, B, H, 5)), farbe: far.map(q => glaette(q, B, H, 4)), da: glaette(m, B, H, 4) };
}
/**
 * `ort(d, h)` = Punkt h Meter über der Kopfhaut (Spielmass), `rand(d)` = Grad im Haar, `grund(d)` = Grundstrich (Wurzel → Spitze), `gewicht` = wie stark der Grundstrich gegen das Bild zählt.
 * Liefert `strich(d)` und `farbe(d)` (Helligkeit und Farbe gegen das Mittel des Haars, 1 = Mittel; `null`, wo kein Foto hinsieht).
 */
export async function haarfoto(netz, { ort, rand, grund, hoch = () => .009, gewicht = .2, glatt = 7 }) {
  const { ansichten } = JSON.parse(readFileSync(netz, 'utf8')), bilder = await Promise.all(ansichten.map(lies)), punkte = [];
  const mm = p => [-1000 * p[0], 1000 * (p[1] - 1.6524), -1000 * (p[2] + .076)], wurf = (k, [x, y, z]) => { const [u, v, w] = [0, 4, 8].map(i => k[i] * x + k[i + 1] * y + k[i + 2] * z + k[i + 3]); return [u / w, v / w]; };
  for (let el = -36; el < 90; el += 3) for (let i = 0, n = Math.max(1, Math.round(120 * Math.cos(el * G))); i < n; i++) {
    const d = richtung(360 * i / n - 180, el), r = rand(d); if (r < -1) continue; const g = eins(auf(d, grund(d))), e = [g, [d[1] * g[2] - d[2] * g[1], d[2] * g[0] - d[0] * g[2], d[0] * g[1] - d[1] * g[0]]], s = [0, 0], f = [0, 0, 0]; let fw = 0;
    ansichten.forEach((a, q) => { for (const seite of a.halb ? [1, -1] : [1]) { // Schrägansicht: rechts gesehen; gespiegelt gilt sie links nur unterhalb des Oberkopfs, der Scheitel sitzt nicht mittig.
      const spiegel = v => seite < 0 ? [-v[0], v[1], v[2]] : v, D = spiegel(d), h = hoch(d), p = mm(spiegel(ort(d, h))), blick = eins(a.auge.map((v, k) => v - p[k])), nor = [-D[0], D[1], -D[2]], w0 = weich(.2, .62, dot(blick, nor)) * (seite < 0 ? .7 * weich(56, 34, el) : 1) * (a.halb ? 1.3 : 1); if (w0 < .01 || a.halb && p[0] * a.halb < -30) continue;
      const { B, H, T, farbe, da } = bilder[q], [u, v] = wurf(a.kamera, p), x = Math.round(u), y = Math.round(v); if (x < 2 || y < 2 || x > B - 3 || y > H - 3) continue; const o = y * B + x; if (da[o] < .35) continue;
      const [xx, xy, yy] = T.map(t => t[o]), stark = Math.hypot(xx - yy, 2 * xy) / (xx + yy + 1e-9), th = .5 * Math.atan2(2 * xy, xx - yy) + Math.PI / 2, zeig = [Math.cos(th), Math.sin(th)];
      const J = e.map(t => { const z = wurf(a.kamera, mm(spiegel(ort(d, h).map((c, k) => c + .001 * t[k])))); return [z[0] - u, z[1] - v]; }), det = J[0][0] * J[1][1] - J[1][0] * J[0][1]; if (Math.abs(det) < 1e-3) continue;
      let t = [(zeig[0] * J[1][1] - J[1][0] * zeig[1]) / det, (J[0][0] * zeig[1] - zeig[0] * J[0][1]) / det]; const l = Math.hypot(...t), w = w0 * da[o] * weich(.12, .5, stark); t = t.map(c => c / l * (t[0] < 0 ? -1 : 1)); s[0] += w * t[0]; s[1] += w * t[1]; const wf = w0 * da[o]; fw += wf; for (let k = 0; k < 3; k++) f[k] += wf * farbe[k][o] / da[o];
    } });
    punkte.push({ d, v: e[0].map((c, k) => s[0] * c + s[1] * e[1][k] + gewicht * g[k]), w: Math.hypot(...s), f, fw, haar: weich(2, 8, r) });
  }
  const mittel = [0, 0, 0, 0]; for (const p of punkte) if (p.fw > .3) { mittel[3] += p.haar * p.fw; for (let k = 0; k < 3; k++) mittel[k] += p.haar * p.f[k]; } for (let k = 0; k < 3; k++) mittel[k] /= mittel[3];
  const um = (d, breit, tu) => { const c0 = Math.cos(2.6 * breit * G), s = 1 / (breit * G) ** 2; for (const p of punkte) { const c = dot(p.d, d); if (c > c0) tu(p, Math.exp(-(1 - c) * s)); } };
  return { punkte, mittel,
    strich: d => { const v = [0, 0, 0]; um(d, glatt, (p, g) => { for (let k = 0; k < 3; k++) v[k] += g * p.v[k]; }); return eins(auf(d, Math.hypot(...v) > 1e-6 ? v : grund(d))); },
    farbe: d => { const f = [0, 0, 0]; let w = 0; um(d, 4, (p, g) => { if (p.fw < .05) return; w += g * p.fw; for (let k = 0; k < 3; k++) f[k] += g * p.f[k]; }); return w > .15 ? f.map((c, k) => c / w / mittel[k]) : null; } };
}

const sub = (a, b) => a.map((v, k) => v - b[k]), plus = (a, b, t = 1) => a.map((v, k) => v + b[k] * t), kreuz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const winkel = d => [Math.atan2(d[0], -d[2]) / G, Math.asin(Math.max(-1, Math.min(1, d[1]))) / G];
/** Grundstrich: vom Oberkopf nach allen Seiten hinab, seitlich zusätzlich nach hinten. Quelle ist die Strecke `quelle` (zwei Punkte aus Seitenwinkel und Höhe), `zug` kämmt den Oberkopf zur Seite.
 * Vorher strahlte das Haar von der Geheimratsecke aus: Man sah dort auf lauter Wurzeln, das war der dunkle Wirbel. Auf dem Foto liegen an der Ecke Spitzen. */
export const grundstrich = ({ quelle, seitlich, zug = [0, 0, 0] }) => { const [A, B] = quelle.map(q => richtung(...q)), v = sub(B, A), l = dot(v, v); return d => { const t = klemme(dot(sub(d, A), v) / l), weg = eins(auf(d, sub(d, plus(A, v, t)).map((c, k) => c + 1e-4 * k))), tief = weich(62, 20, winkel(d)[1]); return eins(auf(d, plus(plus(weg, [0, 0, 1], seitlich * tief * weich(.7, .1, d[2])), plus([0, -1, 0].map(c => c * .5 * tief), zug, 1 - tief)))); }; };
const wuerfel = (x, y, z, s = 0) => { const h = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + s * 53.3) * 43758.5453; return 2 * (h - Math.floor(h)) - 1; };
/** Weiches Rauschen auf der Kopfhaut, −1 … 1; `fein` 7 sind rund 14 mm breite Büschel. */
const rausch = (d, fein, s = 0) => { const p = d.map(v => v * fein + 40), i = p.map(Math.floor), f = p.map((v, k) => { const t = v - i[k]; return t * t * (3 - 2 * t); }); let a = 0; for (let k = 0; k < 8; k++) { const e = [k & 1, k >> 1 & 1, k >> 2]; a += e.reduce((w, q, j) => w * (q ? f[j] : 1 - f[j]), 1) * wuerfel(i[0] + e[0], i[1] + e[1], i[2] + e[2], s); } return a; };

/**
 * Vorgaben. `lang` und `stand` je [oben, seitlich, Schläfe und Kotelette, Nacken] in Metern: Haarlänge und Höhe über der Kopfhaut. `ueber` = Grad, um die Spitzen höchstens über die Haarlinie auf die Haut fallen, `stirn` = so viele Grad fällt vorn alles darüber,
 * `wirr` = Streuung der Richtung je Büschel, `farbe` = wie stark Farbe und Helligkeit dem Foto folgen (Exponent; 1 buke das Studiolicht mit ein, der Hinterkopf stünde im Schatten schwarz da), `ton` = Helligkeit des Mittels, `kuehl` = Farbton gegen die Haarfarbe der Figur (gemessen im Foto: Rot zu Blau 1,5 an der Seite, 1,7 oben), `hinten` = Helligkeit, wo kein Foto hinsieht, `grau` = Anteil grauer Karten [überall, an hellen Stellen der Seite], `schlaefe` = Dichte an der Schläfenkante, 0–1, `fransen` = wie spitz und locker die Karten über der Stirn auslaufen, 0–1 (D1229: breite Enden standen dort als Klumpen), `luecken` = so viele flache Karten schliessen am Schluss die grössten Lücken, durch die sonst die Kopfhaut dunkel schien. `lagen` = [Karten, Höhe 0–1, Helligkeit, Felder im Strähnenbild, Breite].
 */
const FOTOHAAR = {
  saat: 7, quelle: [[-170, 86], [150, 64]], seitlich: .55, zug: [.6, 0, 0], lang: [.052, .040, .022, .017], stand: [.017, .010, .0045, .003], legen: .55, ueber: 7, stirn: 2.4, wirr: .2, breit: .0046, farbe: .42, ton: .64, kuehl: [1, 1, 1.04], hinten: 1.35, grau: [.06, .8], schlaefe: .05, fransen: 0, luecken: 0,
  lagen: { grund: [500, .12, .74, [0, 1], 1.35], mitte: [640, .55, .9, [0, 1, 3], 1.05], deck: [560, .95, 1, [0, 3, 1, 3], .95], einzeln: [190, 1.25, 1, [5, 6], .7] }, saum: 400, scheitel: 110,
};
/** Kopfhaut geglättet: Das 3-Grad-Raster schwankt von Zelle zu Zelle um rund 1 mm, jede Karte knickte an jedem Glied. */
const ebne = haut => {
  const NA = 90, NE = 45, R = new Float32Array(NA * NE); for (let e = 0; e < NE; e++) for (let a = 0; a < NA; a++) { let s = 0, w = 0; const el = -90 + 4 * (e + .5), az = -180 + 4 * (a + .5), c = Math.max(.12, Math.cos(el * G)); for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) { const g = Math.exp(-(i * i + j * j) / 4); w += g; s += g * haut(richtung(az + 2.2 * i / c, el + 2.2 * j)); } R[e * NA + a] = s / w; }
  const w = (e, a) => { if (e >= NE) { e = 2 * NE - 1 - e; a += NA / 2; } return R[Math.max(0, e) * NA + (a + 2 * NA) % NA]; }, g = t => [(1 - t) ** 3 / 6, (3 * t ** 3 - 6 * t * t + 4) / 6, (-3 * t ** 3 + 3 * t * t + 3 * t + 1) / 6, t ** 3 / 6];
  return d => { const [az, el] = winkel(d), y = (el + 90) / 4 - .5, x = (az + 180) / 4 - .5, e = Math.floor(y), a = Math.floor(x), p = g(y - e), q = g(x - a); let s = 0; for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) s += p[j] * q[i] * w(e + j - 1, a + i - 1); return s; };
};
/** D1227: Das Raster nimmt je Zelle einen Mittelwert, die Glättung zieht Kuppen weiter ein. Oben rechts lag der Schädel dadurch über der Unterlage, flache Karten verschwanden in ihm: Das war das schwarze Loch am Scheitel. Hebt die Unterlage weich über jede Ecke des Schädels. */
const huelle = (kopf, glatt) => {
  const B = []; for (let i = 0; i < kopf.length; i += 3) { const v = sub(kopf.slice(i, i + 3), MITTE), r = Math.hypot(...v), d = v.map(x => x / r); if (kopf[i + 1] < 1.66 || r > .16) continue; const h = r - glatt(d); if (h > -.002) B.push([d, h]); }
  const beule = d => { let m = 0; for (const [q, h] of B) { const c = dot(q, d); if (c > .99) m = Math.max(m, h * weich(.99, .996, c)); } return m; }; console.log('Kopfhaut angehoben um höchstens', (1000 * Math.max(0, ...B.map(b => b[1]))).toFixed(1), 'mm'); const z = ebne(d => beule(d)); return d => glatt(d) + z(d);
};
/** D1226: Kurzes Haar nach dem Vorlagenfoto (`FIGUR.haar.strich = 'foto'`). Ausgabe wie `baueKurzhaar`. */
export async function baueFotohaar(kopf, eigene, netz) {
  kopf = kopf.map((v, i) => i % 3 === 0 && Math.abs(v) > .076 && kopf[i + 1] > 1.585 && kopf[i + 1] < 1.69 && kopf[i + 2] > -.03 && kopf[i + 2] < .07 ? Math.sign(v) * .076 : v); // Ohren zählen nicht zur Kopfhaut.
  const art = { ...FOTOHAAR, ...eigene }; let z = art.saat; const zufall = () => { z = z * 1664525 + 1013904223 >>> 0; return z / 4294967296; }, um = b => (zufall() * 2 - 1) * b;
  const haut = huelle(kopf, ebne(kopfhaut(kopf, [], { ohr: 0, ...art }).haut)), ort = (d, h) => plus(MITTE, d, haut(d) + h), { zug, abstand } = haarlinie(art.ansatz, art.kranz), rand = d => abstand(...winkel(d));
  const foto = await haarfoto(netz, { ort, rand, grund: grundstrich(art) });
  const wirbelnah = d => Math.exp(-((quelle(d) / .3) ** 2)); // Um den Wirbel folgen die Büschel verstreuten Nachbarstellen, sonst liegt das Haar dort als Stern.
  const feld = (d, streu) => { const v = foto.strich(eins(plus(d, streu, wirbelnah(d)))), q = kreuz(d, v), w = art.wirr * (rausch(d, 5, 1) + .7 * rausch(d, 12, 2)); return eins(v.map((x, k) => x * Math.cos(w) + q[k] * Math.sin(w))); };
  const [A, B] = art.quelle.map(q => richtung(...q)), quelle = d => { const v = sub(B, A); return Math.hypot(...sub(d, plus(A, v, klemme(dot(sub(d, A), v) / dot(v, v))))); }; // Am Wirbel liegt das Haar flach an, sonst stehen dort Büschel auf.
  const schlaefe = d => { const [az, el] = winkel(d); return weich(100, 90, Math.abs(az)) * weich(50, 38, el); };
  /** Mischt die vier Zonen: Oberkopf, Seite, Schläfe samt Kotelette, Nacken. */
  const zone = (d, [o, s, k, n]) => { const [az, el] = winkel(d), a = Math.abs(az), schl = weich(104, 88, a) * weich(44, 22, el), nack = weich(100, 120, a) * weich(8, -22, el); let v = s + (o - s) * weich(28, 56, el); v += (k - v) * schl; return v + (n - v) * nack; };
  const faerbe = f => f ? f.map(v => Math.min(3.2, Math.max(.6, v)) ** art.farbe * (1 + (art.hinten - 1) * weich(1, .55, f[1]))) : [1, 1, 1].map(() => art.hinten); // Dunkle Stellen des Fotos liegen im Studio auf der Schattenseite, zum Teil also nicht an der Haarfarbe.
  const aus = { pos: [], nor: [], uv: [], far: [], art: [], idx: [] };
  /** 1, wo das Haar auseinanderläuft und niemand die Wurzeln deckt (D1227). */
  const offenheit = d => { const v = foto.strich(d); return weich(.85, .2, dot(v, foto.strich(eins(plus(d, v, -.16))))); };
  const karte = (d0, hoehe, hell, muster, breite, { kurz = 1, frei = 0, name, quer = 0 } = {}) => {
    const r0 = rand(d0), franse = art.fransen * weich(60, 42, Math.abs(winkel(d0)[0])) * weich(22, 8, r0); if (franse > .3 && muster < 3 && name !== 'grund') muster = 3 + (aus.pos.length / 3 & 1); const nah = Math.exp(-((quelle(d0) / .3) ** 2)), soll = (1 - .3 * nah) * kurz * zone(d0, art.lang) * (.72 + .5 * zufall() + .2 * rausch(d0, 9, 3)), nacken = weich(110, 130, Math.abs(winkel(d0)[0])), grenze = -(.4 + art.stirn * weich(56, 36, Math.abs(winkel(d0)[0])) + (art.ueber + 3 * nacken) * zufall() ** (3 - 1.6 * nacken) + 1.2 * rausch(d0, 22, 8)), schritt = .0045, weg = [d0], naht = [r0]; const streu = [21, 22, 23].map(k => .28 * rausch(d0, 5, k) + um(.09)); let v = feld(d0, streu), wende = 0; const offen = offenheit(d0); if (quer) { const q = kreuz(d0, v); v = eins(v.map((x, k) => x * Math.cos(quer) + q[k] * Math.sin(quer))); wende = -1.4; } const licht = 11 * zufall(); d0 = eins(plus(d0, v, -.34 * soll * weich(5, 14, r0) / haut(d0))); let d = d0, lang = 0, drunter = 0, p0 = ort(d, 0); weg[0] = d; // Im Haar beginnt die Karte ein Stück vor ihrer Stelle, Wurzeln liegen dann unter Nachbarn.
   
    while (lang < soll && wende < .85) { const alt = v; v = eins(auf(d, plus(v.map(c => .72 * c), feld(d, streu), .28))); wende += Math.acos(Math.min(1, dot(alt, v))); d = eins(plus(d, v, schritt / haut(d))); const p = ort(d, 0), s = Math.hypot(...sub(p, p0)), r = rand(d); lang += s; if (r < 0) drunter += s; p0 = p; weg.push(d); naht.push(r); if ((r < grenze + licht * schlaefe(d) || nacken * drunter > .003 + .0008 * licht) && lang > .008) break; } // `lang` zählt die Strecke auf der Haut: `drunter` die Strecke unter der Haarlinie. Als Winkel gemessen wurden Karten am steilen Nacken mehrfach zu lang und hingen als Zöpfchen herab. Haar ist steif: Es dreht nur träge in den Strich ein, sonst knickt es am Wirbel; nach rund 50 Grad endet die Karte, sonst klappt sie um. Vor der Schläfe enden viele schon im Haar, dort zeigt die Haut das Haar des Fotos. Spitzen enden verstreut an und vor der Linie, statt auf ihr geschnitten.
    if (weg.length < 3) return; const n = name === 'grund' ? 4 : lang > .034 ? 7 : lang > .018 ? 5 : 4, stand = zone(d0, art.stand) * (.25 + .75 * weich(-1, 13, r0)) * (.35 + .65 * hoehe) * (1 + .4 * rausch(d0, 6, 4)) * (.2 + .8 * weich(.05, .6, quelle(d0))) * (1 - .8 * offen), steil = Math.max(offen, weich(.7, .2, quelle(d0))) /* Am Wirbel stiegen die Karten steil auf und knickten über der Kuppe ab: Von vorn standen dort eckige Stummel (D1227). */, bild = foto.farbe(weg[weg.length >> 1]), farben = [], alt = art.grau[0] + (art.grau[1] - art.grau[0]) * (bild ? weich(.9, 2.1, bild[1]) : 0) * weich(66, 44, winkel(weg[weg.length >> 1])[1]), dreh = um(.38), ab = aus.pos.length / 3, bahn = []; if (zufall() < alt) muster = ergraut[muster];
    for (let i = 0; i < n; i++) { const s = i / (n - 1), x = s * (weg.length - 1), k = Math.min(weg.length - 2, Math.floor(x)), e = eins(plus(weg[k].map(v => v * (1 - x + k)), weg[k + 1], x - k)), fest = (farben.push(faerbe(foto.farbe(e))), weich(-2, 12, naht[k] + (naht[k + 1] - naht[k]) * (x - k))); bahn.push(ort(e, .0005 + .0011 * hoehe + stand * (1 - (1 - s) ** (2.2 - .9 * steil)) * (1 - (art.legen + (1 - art.legen) * .8 * (1 - fest)) * s * s) + frei * s * s)); }
    bahn.forEach((p, i) => {
      const s = i / (n - 1), t = eins(sub(bahn[Math.min(n - 1, i + 1)], bahn[Math.max(0, i - 1)])), a = eins(sub(p, MITTE)); let q = eins(kreuz(t, a)); const b = kreuz(t, q); q = eins(q.map((v, k) => v * Math.cos(dreh) + b[k] * Math.sin(dreh))); let m = eins(kreuz(q, t)); if (dot(m, a) < 0) m = m.map(v => -v);
      const h = art.breit * breite * (1 - .35 * nah) * (1 - (.4 + .45 * offen) * weich(.3, 0, s)) * (1 - (.4 + .45 * franse) * weich(.5 - .25 * franse, 1, s)), saum = weich(9, 1, r0), f = hell * (1 - (.34 - .26 * saum) * weich(.5, 0, s));
      for (const v of [-1, 1]) { aus.pos.push(...plus(p, q, v * h)); aus.nor.push(...eins(m.map((w, k) => .45 * w + .55 * a[k] + .2 * v * q[k]))); aus.uv.push((muster + .5 + v * .48) / FELDER, 1 - (1 - s) * Math.min(.8, .12 + lang / .075) - .005); aus.far.push(...farben[i].map((c, k) => Math.min(1, art.ton * f * c * art.kuehl[k]))); aus.art.push(i > 1 ? 1 : i ? 1 - .5 * weich(10, 2, r0) : 1 - weich(16, 8, r0)); }
      if (i) { const e = ab + 2 * i, vorn = dot(kreuz(q, t), m) > 0; aus.idx.push(...(vorn ? [e - 2, e - 1, e, e, e - 1, e + 1] : [e - 2, e, e - 1, e, e + 1, e - 1])); }
    });
  };
  /** Dichte am Rand, 0–1. An Schläfe und Kotelette trägt die Haut das Haar des Fotos, dort liegen nur einzelne Karten darüber; dicht stand da ein dunkler Block mit gerader Vorderkante. */
  const duenn = (d, g) => { const schl = schlaefe(d); return (1 - schl) * Math.min(1, .16 + .055 * g) + schl * (art.schlaefe + (1 - art.schlaefe) * weich(4, 17, g)); };
  const zahl = {}, zaehle = (name, tu) => { const a = aus.idx.length; tu(); zahl[name] = (aus.idx.length - a) / 3; };
  for (const [name, [anzahl, hoehe, hell, felder, breite]] of Object.entries(art.lagen)) zaehle(name, () => {
    const N = Math.round(anzahl * 1.9); for (let i = 0; i < N; i++) { const y = 1 - 1.62 * (i + zufall()) / N, w = i * 2.39996 + um(.2), r = Math.sqrt(Math.max(0, 1 - y * y)), d = [r * Math.sin(w), y, -r * Math.cos(w)], g = rand(d) + 1.7 * rausch(d, 14, 8) + 1.1 * rausch(d, 31, 9); if (g < (hoehe > .8 ? 2 : .3) || duenn(d, g) < zufall()) continue; karte(d, hoehe + um(.12), hell * (1 + um(.05) + .12 * rausch(d, 8, 6)), felder[i % felder.length], breite, name === 'einzeln' ? { kurz: 1.05, frei: .001 + .005 * zufall() } : { name }); }
  });
  // Über die Trennlinie fallen flache Strähnen schräg hinweg, sonst klafft sie als schwarzer Spalt.
  zaehle('scheitel', () => { for (let i = 0, k = 0; i < 9000 && k < art.scheitel; i++) { const y = .55 + .45 * zufall(), w = 360 * G * zufall(), r = Math.sqrt(1 - y * y), d = [r * Math.sin(w), y, -r * Math.cos(w)]; if (rand(d) < 12 || offenheit(d) < .25 + .4 * zufall()) continue; karte(d, .25 + .5 * zufall(), .9 + um(.05), [0, 1, 3][k % 3], 1.25, { kurz: .85, quer: (k++ % 2 ? 1 : -1) * (.5 + .7 * zufall()) }); } });
  // Einzelne Haare wurzeln bis 9 mm vor der Linie, nach aussen seltener, schmaler und kürzer (D1223). Gleichmässig entlang der Linie und quer zu ihr versetzt.
  zaehle('saum', () => { const st = []; let s = 0; zug.slice(1).forEach(([bx, by], k) => { const [ax, ay] = zug[k], c = Math.cos((ay + by) / 2 * G), l = Math.hypot((bx - ax) * c, by - ay), q = [-(by - ay) / l, (bx - ax) * c / l], v = abstand((ax + bx) / 2 + q[0] / c, (ay + by) / 2 + q[1]) < 0 ? -1 : 1; st.push({ a: [ax, ay], b: [bx, by], ab: s, l, q: q.map(x => x * v) }); s += l; });
    for (let i = 0; i < art.saum; i++) { const w = (i * .618034 % 1) * s, { a, b, ab, l, q } = st.findLast(x => x.ab <= w), t = (w - ab) / l, az0 = a[0] + t * (b[0] - a[0]), el0 = a[1] + t * (b[1] - a[1]), aussen = 1 - Math.sqrt(1 - zufall()), hinein = 5 - 9 * aussen + 1.3 * rausch(richtung(az0, el0), 14, 8); karte(richtung((i % 2 ? 1 : -1) * (az0 + q[0] / Math.cos(el0 * G) * hinein), el0 + q[1] * hinein), .15 + .4 * zufall(), .95 + um(.12), 5 + (i >> 1) % 2, .8 - .3 * aussen, { kurz: 1 - .45 * aussen }); } });
  if (art.luecken) zaehle('luecken', () => {
    const mitten = []; for (let i = 0; i < aus.idx.length; i += 3) { const [a, b, c] = [0, 1, 2].map(k => aus.pos.slice(3 * aus.idx[i + k], 3 * aus.idx[i + k] + 3)), art3 = Math.min(aus.art[aus.idx[i]], aus.art[aus.idx[i + 1]], aus.art[aus.idx[i + 2]]); if (art3 < .8 || aus.uv[2 * aus.idx[i]] * FELDER >= 5) continue; mitten.push(eins(sub(a.map((v, k) => (v + b[k] + c[k]) / 3), MITTE))); }
    const N = 5000, frei = []; for (let i = 0; i < N; i++) { const y = 1 - 1.5 * i / N, w = i * 2.39996, r = Math.sqrt(Math.max(0, 1 - y * y)), d = [r * Math.sin(w), y, -r * Math.cos(w)]; if (rand(d) < 9) continue; let deck = 0; for (const m of mitten) { const c = dot(m, d); if (c > .9986) deck += (c - .9986) / .0014; } frei.push([deck, d]); } // 3 Grad um die Stelle, rund 5 mm
    frei.sort((a, b) => a[0] - b[0]); const gesetzt = []; for (const [, d] of frei) { if (gesetzt.length >= art.luecken) break; if (gesetzt.some(g => dot(g, d) > .9975)) continue; gesetzt.push(d); karte(eins(plus(d, foto.strich(d), -.06)), .4, .88, gesetzt.length % 2, 1.5, { name: 'grund' }); }
  });
  return { n: aus, zahl };
}

/** D1228: Farbe je Stelle aus dem Foto für gebundenes Haar (`baueHaar`). Die Bahnen bleiben, nur Helligkeit und Farbton folgen dem Bild, gegen das Mittel des Haars und wie dort gedämpft. */
export async function fotofarbe(kopf, grund, { ansatz, farbe = .5, hinten = 1, ton = [1, 1, 1], spanne = [.6, 2.4] }, netz) {
  const { haut } = kopfhaut(kopf, grund, { ohr: 0, ansatz }), { abstand } = haarlinie(ansatz, KRANZ), knoten = [0, 0, 1], foto = await haarfoto(netz, { ort: (d, h) => plus(MITTE, d, haut(d) + h), rand: d => abstand(...winkel(d)), grund: d => auf(d, sub(knoten, d).map(v => v + 1e-4)), hoch: () => .004 });
  return p => { const f = foto.farbe(eins(sub(p, MITTE))); return f ? f.map((v, k) => Math.min(spanne[1], Math.max(spanne[0], v)) ** farbe * ton[k]) : ton.map(t => t * hinten); };
}

/** D1227: Einzelne Haare stehen über der gemalten Braue ab, innen steil nach oben, aussen zur Schläfe hin. Ohne sie blieb die Braue im Streiflicht und im Profil ein flacher Farbfleck. `mitte(x)` = Höhe der Braue, `flaeche(x, y)` = Haut davor (z, vorn −).
 * D1238: `anliegen` 0–1 legt sie an die Haut, `grau: false` lässt das Feld mit den grauen Haaren weg: Beim Burschen standen graue Büschel vom Rand der braunen Braue ab. */
export function brauenhaare(aus, { mitte, flaeche, luecke = () => false, je = 15, hell = .5, saat = 11, anliegen = 0, grau = true }) {
  let z = saat; const zufall = () => { z = z * 1664525 + 1013904223 >>> 0; return z / 4294967296; }, vor = aus.idx.length;
  for (const seite of [-1, 1]) for (let i = 0; i < je; i++) {
    const t = (i + .2 + .6 * zufall()) / je, x0 = .0155 + .036 * t, hoch = (1.15 - 1.15 * t + .35 * (zufall() - .5)), l = (.0095 - .002 * t) * (.8 + .4 * zufall()) * (1 - .6 * weich(.7, 1, t)) /* D1344: Die äussersten ragten über das gemalte Brauenende hinaus und standen dort als dunkler Strich. */, ab = aus.pos.length / 3, y0 = mitte(x0) - .0022 + .0042 * zufall(), muster = grau ? 5 + i % 2 : 5, h = .0024, steh = (.0012 + .0016 * zufall()) * (1 - anliegen);
    const w = [Math.cos(hoch), Math.sin(hoch)], bahn = [0, .5, 1].map(s => { const b = hoch - .5 * s * s, x = x0 + l * s * Math.cos(b), y = y0 + l * s * Math.sin(b); return [seite * x, y, flaeche(seite * x, y) - .0003 - steh * s ** 1.5]; });
    if (luecke(bahn[1])) continue; // Narbe in der Braue
    bahn.forEach((p, k) => { const s = k / 2; for (const v of [-1, 1]) { const q = [seite * -w[1] * v * h, w[0] * v * h]; aus.pos.push(p[0] + q[0], p[1] + q[1], Math.min(p[2], flaeche(p[0] + q[0], p[1] + q[1]) - .0003 - steh * s ** 1.5)); aus.nor.push(...eins([seite * (.35 + .3 * t), .25, -1])); aus.uv.push((muster + .5 + v * .48) / FELDER, .45 + .545 * s); const f = hell * (.85 + .3 * zufall()); aus.far.push(f * 1.02, f, f * .98); aus.art.push(s ? 1 : .6); }
      if (k) { const e = ab + 2 * k; aus.idx.push(...(seite > 0 ? [e - 2, e, e - 1, e, e + 1, e - 1] : [e - 2, e - 1, e, e, e - 1, e + 1])); } });
  }
  return (aus.idx.length - vor) / 3;
}

/** Strähnenbild für `baueFotohaar`, Felder wie in `haarbild`: 0–2 dicht, 3–4 locker, 5–6 einzelne Haare, 7 geschlossen. Je Zeile: Büschel, Haare je Büschel, Halbmesser, freie Haare, Schwung, Anteil grauer Haare.
 * Kurzes Haar liegt in flachen Bögen, nicht in Wellen; die Wellen des langen Haars lasen sich hier als Würmer. Graue Haare sind hell und kühler als die Haarfarbe; `ergraut` nennt je Feld das graue Gegenstück (D1226). */
const BUESCHEL = [[7, 44, .10, 170, .05, .13], [6, 46, .11, 170, .07, .17], [7, 44, .10, 170, .06, .33], [5, 34, .09, 80, .09, .18], [5, 32, .09, 80, .09, .36], [2, 13, .10, 12, .12, .1], [2, 12, .12, 12, .14, .5], [8, 44, .10, 160, .02, .1]];
/** D1402: Barthaar steht einzeln, dick und ungleich hell, nicht in Büscheln: Die Felder des Kopfhaars lasen sich im Bart als breite Pinselstriche. Letzte Zahl = Dicke gegen Kopfhaar. */
const BARTHAAR = [[0, 0, 0, 58, .2, .42, 1.6], [0, 0, 0, 26, .3, .6, 1.6]];
export const ergraut = [2, 2, 2, 4, 4, 6, 6];
export function feinbild({ kb = 192, h = 1024, grauanteil = 1 } = {}) {
  const REIHEN = FELDER > BUESCHEL.length ? [...BUESCHEL, ...BARTHAAR] : BUESCHEL, F = REIHEN.length, b = kb * F, d = new Uint8Array(b * h * 4), zufall = i => { const x = Math.sin(i * 127.1 + 31.7) * 43758.5453; return x - Math.floor(x); };
  REIHEN.forEach(([nb, je, rb, frei, bogen, grau, dick = 0], k) => {
    const voll = k === BUESCHEL.length - 1, hoehe = new Float32Array(kb * h).fill(-9), licht = new Float32Array(kb * h).fill(.26), deck = new Float32Array(kb * h), kuehl = new Uint8Array(kb * h); if (voll) deck.fill(1);
    for (let i = 0; i < frei + nb * je; i++) {
      const q = 1000 * k + i * 7.31, los = i < frei, c = los ? 0 : (i - frei) % nb, y0 = 500 + 31 * k + c * 3.7, o = los ? 0 : (zufall(q + 1) + zufall(q + 2) - 1) * 1.1, mitte = los ? .07 + .86 * zufall(q) : (c + .5 + .5 * (zufall(y0) - .5)) / nb;
      const schwung = bogen * (los ? 2 * zufall(q + 5) - 1 : 1.2 * (2 * zufall(y0 + 3) - 1) + .35 * (2 * zufall(q + 5) - 1)), s2 = .4 * bogen * (2 * zufall((los ? q : y0) + 4) - 1), ende = voll ? 1.3 : dick ? .55 + .45 * zufall(q + 6) : los ? .5 + .48 * zufall(q + 6) : .82 + .16 * zufall(y0 + 4) - .4 * zufall(q + 6) ** 1.6, anfang = voll ? 0 : .1 * zufall(q + 7) ** 1.5;
      const weiss = zufall(q + 13) < grau * grauanteil, halb = kb / 256 * (.7 + .55 * zufall(q + 8)) * (weiss ? 1.5 : 1) * (dick || 1), kern = 1 - Math.min(1, o * o), tief = (los ? -.5 * zufall(q + 9) : .5 * kern + .5 * zufall(q + 9)) + (weiss ? .1 : 0), hell = (weiss ? .6 + .3 * zufall(q + 10) : .3 + .1 * kern + .22 * zufall(q + 10)) * (los ? 1 : .88 + .24 * zufall(y0 + 5));
      for (let y = 0; y < h; y++) {
        const t = y / h; if (t < anfang) continue; const rest = klemme((ende - t) / .2); if (rest <= 0) break;
        const x = (.5 + (mitte - .5) * .92 * (1 - (voll ? 0 : .14) * t) + o * rb * (voll ? 1 : 1 - .3 * weich(.05, .45, t) - .3 * weich(.6, 1, t)) + (voll ? .3 : 1) * (schwung * t * t + s2 * Math.sin(4.2 * t + 6 * mitte))) * kb, w = halb * (.35 + .65 * rest);
        for (let e = Math.max(0, Math.floor(x - w - 1)); e <= Math.min(kb - 1, Math.ceil(x + w + 1)); e++) { const a = klemme(w - Math.abs(e + .5 - x) + .5), n = y * kb + e; if (a <= 0) continue; deck[n] = Math.max(deck[n], a); if (a > .3 && tief > hoehe[n]) { hoehe[n] = tief; licht[n] = hell * (.8 + .2 * weich(0, .12, t)); kuehl[n] = +weiss; } }
      }
    }
    for (let y = 0; y < h; y++) for (let e = 0; e < kb; e++) { const o = (y * b + k * kb + e) * 4; const w = kuehl[y * kb + e]; [w ? .97 : 1, 1, w ? 1.035 : 1].forEach((t, c) => { d[o + c] = Math.round(255 * klemme(t * licht[y * kb + e])); }); d[o + 3] = Math.round(255 * deck[y * kb + e]); }
  });
  return { d, b, h };
}
