/**
 * D772: Hautfarbe aus dem eigenen Zielbild auf die UV des Kopfs. Das Licht des Zielbilds wird herausgerechnet: Die Flächenrichtung ist an
 * jeder Stelle bekannt, neun Kugelfunktionen beschreiben das weiche Studiolicht. Seit D779 trägt das Bild rund 4 Punkte je Millimeter,
 * Poren und Sommersprossen kommen von dort; nur wo kein Bild hinsieht, zeichnet noch das Hautbild der Studie.
 */
import { readFileSync } from 'node:fs';
import sharp from 'sharp';
import { ansatzabstand, ansatzmass, KRANZ, MITTE } from './haarbau.mjs';
import { FIGUR } from './menschkopf.mjs';
const klemme = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), stufe = (a, b, v) => { const t = klemme((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const lin = v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4, srgb = v => 255 * (v <= .0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - .055), hell = c => .2126 * c[0] + .7152 * c[1] + .0722 * c[2];
/** Kopfform mit gelösten Kameras (`tools/gesicht`, D779): je Ansicht mm im Spielnetz → Bildpunkt, 3 × 4. Damit liegt das Bild so auf der Form, wie der Löser es sah. */
const { ansichten, braue: BRAUE, narbe } = JSON.parse(readFileSync(FIGUR.netz, 'utf8'));
/** Bildort. Schrägansichten (`halb` ±1) gelten gespiegelt für beide Gesichtshälften. */
const wurf = ({ kamera: k, halb }, [x, y, z]) => { if (halb) x = halb * Math.abs(x); const [u, v, w] = [0, 4, 8].map(i => k[i] * x + k[i + 1] * y + k[i + 2] * z + k[i + 3]); return [u / w, v / w]; };
/** Vertrauen aus dem Blickwinkel: 1 in Aufsicht, 0 im Streifblick. Die Vorderansicht führt, sie trennt links und rechts. */
const aufsicht = ({ auge, halb }, [x, y, z], [a, b, c], von = .42, bis = .84) => { if (halb) { a *= Math.sign(x || 1) * halb; x = halb * Math.abs(x); } const d = [auge[0] - x, auge[1] - y, auge[2] - z]; return stufe(von, bis, (d[0] * a + d[1] * b + d[2] * c) / Math.hypot(...d)) * (halb ? .8 : 1); };
/** Höhe der Brauenmitte über den Pupillen je Abstand zur Gesichtsmitte, mm. */
export const brauenhoehe = x => { const s = klemme(Math.abs(x), BRAUE[0][0], BRAUE.at(-1)[0]), i = Math.max(1, BRAUE.findIndex(b => b[0] >= s)), [a, b] = [BRAUE[i - 1], BRAUE[i]]; return a[1] + (b[1] - a[1]) * (s - a[0]) / (b[0] - a[0]); };
/** Abstand zur Narbe in der linken Braue, mm (x, y ab Pupillenmitte). Ohne Narbe unendlich. */
export const narbenabstand = ([x, y]) => { if (!narbe) return Infinity; const [[ax, ay], [bx, by]] = narbe, t = klemme(((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2)); return Math.hypot(x - ax - t * (bx - ax), y - ay - t * (by - ay)); };
/** Abstand zum offenen Auge, mm (innen negativ), aus der wirklichen Lidkante je Seite. Nur dort liegt keine Haut im Bild; Falte, Wimpernansatz und Braue kommen aus dem Bild selbst (D779). */
function lidspalt(kanten) {
  const seiten = kanten.map(k => { const q = k.map(([x, y]) => [Math.abs(x), y]).sort((a, b) => a[0] - b[0]), a = q[0], e = q.at(-1), sehne = x => a[1] + (e[1] - a[1]) * (x - a[0]) / (e[0] - a[0]); return [a, e, [a, ...q.filter(([x, y]) => y > sehne(x) + .3), e], [a, ...q.filter(([x, y]) => y < sehne(x) - .3), e]]; });
  const hoehe = (z, x) => { let i = 1; while (i < z.length - 1 && z[i][0] < x) i++; const [a, b] = [z[i - 1], z[i]]; return a[1] + (b[1] - a[1]) * klemme((x - a[0]) / Math.max(.01, b[0] - a[0])); };
  return ([x, y]) => { const [a, e, oben, unten] = seiten[x < 0 ? 0 : 1], s = Math.abs(x); return Math.max(y - hoehe(oben, s), hoehe(unten, s) - y, a[0] - s, s - e[0]); };
}
/** Haar und Hintergrund im Bild, 0–1 in Bildgrösse: dunkel oder grau, weich nach aussen. Gilt nur am Rand des Gesichts, sonst fielen Nasenlöcher und Brauen heraus. */
/** D1343 (`FIGUR.bart`): Stoppeln am Kiefer sind so dunkel wie Haar, aber rötlich (Rot zu Grün 2,2 bis 2,8, Haar 1,1 bis 1,5). Unterhalb der Nase zählt deshalb nur, was dunkel und grau ist; sonst endete der Bart als Ring um den Mund. */
const bartzone = FIGUR.bart || FIGUR.vollbart ? ([, y]) => stufe(-24, -40, y) : () => 0;
/** Wo am Kiefer Stoppeln wachsen, 0–1: unter der Linie vom Ohrläppchen zum Mundwinkel, bis unter die Kieferkante. Hinten zeigt kein Foto die Haut; dort trägt `zielhaut` den Bart mit dem Ton und der Streuung ein, die er vorn hat. */
const kieferbart = ([x, y, z]) => stufe(2, -12, y - (-8 - 34 * klemme((z + 78) / 70))) * stufe(-108, -88, y) * stufe(-88, -78, z);
/** D1354: Das Profilbild gilt gespiegelt auch links. Was nur rechts oder nur links ist (Narbe am Kiefer, Russ auf der Wange), zeigt dort allein das vordere Bild. `FIGUR.einseitig` = [x, y, z, Halbmesser] in mm auf der linken Seite. */
const einseitig = p => p[0] <= 0 ? 1 : FIGUR.einseitig.reduce((w, [x, y, z, r]) => w * (.002 + .998 * stufe(.75 * r, r, Math.hypot(p[0] - x, p[1] - y, p[2] - z))), 1);
const GRAUTON = FIGUR.haarton ? [FIGUR.haarton[0] - .08, FIGUR.haarton[1] - .1] : [1.42, 1.2]; // D1353: wärmere Vorlagen, siehe `HAARTON` in `haarfoto.mjs`
async function haarmaske(data, info, LIN, r, bart = false) {
  const n = info.width * info.height, m = Buffer.alloc(n); for (let i = 0; i < n; i++) { const R = LIN[data[3 * i]], G = LIN[data[3 * i + 1]], B = LIN[data[3 * i + 2]]; m[i] = 255 * Math.max(stufe(.075, .035, .2126 * R + .7152 * G + .0722 * B) * (bart ? stufe(1.95, 1.6, R / Math.max(.004, G)) : 1), stufe(...GRAUTON, R / Math.max(.004, G))); }
  return sharp(m, { raw: { width: info.width, height: info.height, channels: 1 } }).blur(r).toColourspace('b-w').raw().toBuffer();
}
const rand = ([x, y, z]) => Math.max(stufe(26, 34, y), stufe(52, 60, Math.abs(x)) * stufe(-20, -8, y), stufe(-34, -46, z), stufe(-100, -112, y));
const kugel = ([x, y, z]) => [1, x, y, z, x * y, y * z, 3 * z * z - 1, x * z, x * x - y * y];
/** Kleinste Quadrate über die Normalgleichungen, leicht gedämpft. */
function loese(A, b) { const n = b.length, M = A.map((z, i) => [...z, b[i]]); for (let i = 0; i < n; i++) { M[i][i] *= 1.002; } for (let i = 0; i < n; i++) { let p = i; for (let j = i + 1; j < n; j++) if (Math.abs(M[j][i]) > Math.abs(M[p][i])) p = j; [M[i], M[p]] = [M[p], M[i]]; for (let j = 0; j < n; j++) { if (j === i) continue; const f = M[j][i] / M[i][i]; for (let k = i; k <= n; k++) M[j][k] -= f * M[i][k]; } } return M.map((z, i) => z[n] / z[i]); }
/** Weichzeichnen mit Maske: Leere Punkte zählen nicht mit. `ch` Kanäle, `r` Halbmesser, drei Kastenläufe. */
export function weich(feld, maske, B, H, ch, r) {
  let a = new Float32Array(feld.length), m = Float32Array.from(maske); for (let i = 0; i < B * H; i++) for (let k = 0; k < ch; k++) a[ch * i + k] = feld[ch * i + k] * m[i];
  const lauf = (q, c, n, schritt, zeilen, zs) => { const z = new Float32Array(q.length); for (let y = 0; y < zeilen; y++) for (let k = 0; k < c; k++) { let s = 0; const o = i => (y * zs + i * schritt) * c + k; for (let i = -r; i < n; i++) { if (i + r < n) s += q[o(i + r)]; if (i - r - 1 >= 0) s -= q[o(i - r - 1)]; if (i >= 0) z[o(i)] = s / (2 * r + 1); } } return z; };
  for (let l = 0; l < 3; l++) { a = lauf(lauf(a, ch, B, 1, H, B), ch, H, B, B, 1); m = lauf(lauf(m, 1, B, 1, H, B), 1, H, B, B, 1); }
  for (let i = 0; i < B * H; i++) for (let k = 0; k < ch; k++) a[ch * i + k] = m[i] > 1e-5 ? a[ch * i + k] / m[i] : 0; return { feld: a, maske: m };
}
/** Ausgleich zum Tonwert des Spiels, gemessen an Gesichtspunkten gegen das Vorbild (D773, für das neue Bild D779): Ohne ihn wirkt die Haut blass. */
const STICH = FIGUR.stich ?? [.96, .74, .645];
/** Die Tonkurve des Spiels schluckt feine Zeichnung; Sommersprossen und Falten deshalb etwas kräftiger. Nur unter rund 3 mm: Gröber verstärkt, standen Schattenreste als Flecken auf der Wange. */
const ZEICHNUNG = FIGUR.zeichnung ?? 1.3;
/** Wimpernlinie am Oberlid und Lidfalte darüber, je 0–1, aus der wirklichen Lidkante (mm ab Pupillenmitte, eine Liste je Seite). Beides liess `hautrein` mit dem offenen Auge weg (D775). */
export function lidstrich(kanten) {
  const oben = kanten.map(k => { const q = k.map(([x, y]) => [Math.abs(x), y]).sort((a, b) => a[0] - b[0]), a = q[0], e = q.at(-1); return [a, ...q.filter(([x, y]) => y > a[1] + (e[1] - a[1]) * (x - a[0]) / (e[0] - a[0]) + .4), e]; });
  return ([x, y]) => {
    const q = oben[x < 0 ? 0 : 1], s = Math.abs(x); if (s < q[0][0] - 2 || s > q.at(-1)[0] + 3 || Math.abs(y) > 14) return [0, 0];
    let i = 1; while (i < q.length - 1 && q[i][0] < s) i++; const [a, b] = [q[i - 1], q[i]], kante = a[1] + (b[1] - a[1]) * klemme((s - a[0]) / Math.max(.01, b[0] - a[0]), 0, 1.4), t = klemme((s - q[0][0]) / (q.at(-1)[0] - q[0][0])), d = y - kante;
    const rand = stufe(-.06, .06, t) * stufe(1.05, .96, t), weit = .8 + 1.1 * Math.sin(Math.PI * klemme(t, .02, .95)) ** .7;
    return [stufe(1.15 + .5 * t, .35, d) * stufe(-1.6, -.5, d) * rand * (.6 + .4 * stufe(.1, .4, t)), stufe(.9, .15, Math.abs(d - weit)) * rand];
  };
}
/** Haarwurzeln auf der Haut am Ansatz, 0–1 (D922): vor der Linie einzelne, dahinter dichte Striche in Kämmrichtung. Ohne sie steht das Haar wie eine Perücke auf nackter Stirn. */
const wurzeln = FIGUR.haar ? (() => {
  // D1223: Kurzes Haar misst den echten Abstand. Nach dem Höhenwinkel sprang die Haut an der steilen Schläfe auf einem Millimeter ins Schwarze, das war die Kappenkante. Die Striche folgen dort der Linie.
  const kurz = !!FIGUR.haar.kranz, mass = (kurz ? ansatzabstand : ansatzmass)(FIGUR.haar.ansatz, FIGUR.haar.kranz), wurf = i => { const x = Math.sin(i * 127.1 + 74.7) * 43758.5453; return x - Math.floor(x); }, rausch = x => { const i = Math.floor(x), t = x - i, g = t * t * (3 - 2 * t); return wurf(i) * (1 - g) + wurf(i + 1) * g; };
  return ([x, y, z]) => { const p = [-x / 1000, 1.6524 + y / 1000, -.076 - z / 1000], d = mass(p); if (d === null || d < (kurz ? -7 : -4)) return 0; const seite = Math.atan2(p[0] - MITTE[0], MITTE[2] - p[2]) * 180 / Math.PI, az = (kurz ? seite + Math.sign(seite) * (90 - Math.asin(Math.min(1, (p[1] - MITTE[1]) / Math.hypot(...p.map((v, k) => v - MITTE[k])))) * 180 / Math.PI) : seite) + .25 * Math.sin(d * .7), dicht = kurz ? stufe(-5, 11, d + 5 * (rausch(az * .8) - .5)) : stufe(-2.5, 4.5, d + 3 * (rausch(az * .8) - .5)); return klemme(.4 * dicht ** 2 + klemme((1.25 * dicht - .55 * rausch(az * 2.7 + 90) - .45 * rausch(az * 5.1)) * 2.4)); };
})() : () => 0;
/** D1228: `haar.unten` = [frei, voll] in mm über den Pupillen: so tief reicht das Haar an der Schläfe. Darunter verdeckt das Ohr die Sicht, der Haarton stand dort als dunkler Lappen auf der Wange. */
const ohrwaerts = ([x, y]) => { const u = FIGUR.haar?.unten; return u ? 1 - stufe(48, 56, Math.abs(x)) * (1 - stufe(u[0], u[1], y)) : 1; };
/** D1224: Haaransatz aus dem Vorlagenfoto wie das Gesicht (`FIGUR.haar.foto`), 0–1: von der Stirn bis rund 3 cm hinter die Haarlinie. Gemalte Striche blieben als Rand lesbar. Vor dem Ohr ist Schluss, dahinter verdeckt es den Kopf. */
const FOTO = FIGUR.haar?.foto ? (() => { const mass = ansatzabstand(FIGUR.haar.ansatz, FIGUR.haar.kranz ?? KRANZ); return p => { const d = mass([-p[0] / 1000, 1.6524 + p[1] / 1000, -.076 - p[2] / 1000]); return stufe(-9, -6, d) * stufe(17, 11, d) * stufe(-80, -70, p[2]) * ohrwaerts(p); }; })() : () => 0;
/** Tonwert für Haar im Foto: Der `STICH` der Haut zöge graues Haar ins Rotbraune. */
const HAARSTICH = [.68, .56, .49];
/** Lose Strähnen, die im Bild in die Stirn fallen, 0–1 bis `FIGUR.straehnen` Grad (je rund 1,8 mm) vor der Haarlinie (D929, Bursche): Auf der Haut standen sie als dunkle Kante wie eine Narbe. */
const stirnhaar = FIGUR.straehnen ? (() => { const mass = ansatzmass(FIGUR.haar.ansatz, FIGUR.haar.kranz), weit = FIGUR.straehnen; return ([x, y, z]) => { if (y < 30) return 0; const d = mass([-x / 1000, 1.6524 + y / 1000, -.076 - z / 1000]); return d === null ? 0 : stufe(-weit, -.7 * weit, d); }; })() : () => 0;
/** Gesichtsinsel in Anteilen der UV. Nur dieser Ausschnitt wird gerechnet. */
const FELD = [.63, .16, 1, .86], HALB = 1;
/** `netz` in Metern (vorn −z; `lid` = Weg beim Schliessen: Haut, die dabei weit wandert, trägt im Bild Wimpernschatten und bekommt den Grundton, sonst ist das geschlossene Lid grau, D922), `studie` RGB-Rohbild B × H über die ganze UV. Liefert das neue Rohbild. */
export async function zielhaut(netz, studie, B, H, kanten) {
  const LIN = Float32Array.from({ length: 256 }, (_, i) => lin(i)), offen = lidspalt(kanten);
  const bilder = await Promise.all(ansichten.map(async a => { const { data, info } = await sharp(a.datei).removeAlpha().toColourspace('srgb').raw().toBuffer({ resolveWithObject: true }); return { data, info, haar: await haarmaske(data, info, LIN, info.width / 260), bart: FIGUR.bart ? await haarmaske(data, info, LIN, info.width / 260, true) : FIGUR.vollbart ? Buffer.alloc(info.width * info.height) /* D1353: Unter dem Vollbart trägt die Haut den Bart des Fotos, er zählt nicht als fremdes Haar. */ : null }; }));
  const pix = ({ data, info, haar, bart }, x, y) => { x = klemme(x - .5, 0, info.width - 1.01); y = klemme(y - .5, 0, info.height - 1.01); const X = x | 0, Y = y | 0, a = x - X, b = y - Y, o = (i, j, k) => LIN[data[3 * ((Y + j) * info.width + X + i) + k]]; return [...[0, 1, 2].map(k => (o(0, 0, k) * (1 - a) + o(1, 0, k) * a) * (1 - b) + (o(0, 1, k) * (1 - a) + o(1, 1, k) * a) * b), haar[Y * info.width + X] / 255, bart ? bart[Y * info.width + X] / 255 : 0]; };
  const x0 = Math.floor(FELD[0] * B / HALB), y0 = Math.floor(FELD[1] * H / HALB), b = Math.floor(FELD[2] * B / HALB) - x0, h = Math.floor(FELD[3] * H / HALB) - y0, z = b * h;
  const da = new Uint8Array(z), lt = new Float32Array(z), ruhe = new Float32Array(z), lose = new Float32Array(z), bartfeld = new Float32Array(z), kiefer = new Float32Array(z), strich = lidstrich(kanten), foto = new Float32Array(z * 3), fg = new Float32Array(z), fh = new Float32Array(z), grundhaar = new Float32Array(z), P = i => [-1000 * netz.pos[3 * i], 1000 * (netz.pos[3 * i + 1] - 1.6524), -1000 * (netz.pos[3 * i + 2] + .076)], N = i => [-netz.nor[3 * i], netz.nor[3 * i + 1], -netz.nor[3 * i + 2]];
  const schichten = ansichten.map((a, i) => ({ ...a, bild: bilder[i], farbe: new Float32Array(z * 3), w: new Float32Array(z), fw: new Float32Array(z), fh: new Float32Array(z), nor: new Float32Array(z * 3) }));
  for (let t = 0; t < netz.idx.length; t += 3) {
    const e = [0, 1, 2].map(k => netz.idx[t + k]), s = e.map(i => [netz.uv[2 * i] * B / HALB - x0, netz.uv[2 * i + 1] * H / HALB - y0]), A = (s[1][0] - s[0][0]) * (s[2][1] - s[0][1]) - (s[2][0] - s[0][0]) * (s[1][1] - s[0][1]); if (!A || s.some(p => p[0] < 0 || p[1] < 0 || p[0] >= b || p[1] >= h)) continue;
    const Q = e.map(P), M = e.map(N), xs = s.map(p => p[0]), ys = s.map(p => p[1]);
    for (let y = Math.max(0, Math.floor(Math.min(...ys))); y <= Math.min(h - 1, Math.max(...ys)); y++) for (let x = Math.max(0, Math.floor(Math.min(...xs))); x <= Math.min(b - 1, Math.max(...xs)); x++) {
      const v = ((x + .5 - s[0][0]) * (s[2][1] - s[0][1]) - (s[2][0] - s[0][0]) * (y + .5 - s[0][1])) / A, c = ((s[1][0] - s[0][0]) * (y + .5 - s[0][1]) - (x + .5 - s[0][0]) * (s[1][1] - s[0][1])) / A, a = 1 - v - c, o = y * b + x; if (a < -.05 || v < -.05 || c < -.05 || da[o]) continue; da[o] = 1;
      const p = [0, 1, 2].map(k => a * Q[0][k] + v * Q[1][k] + c * Q[2][k]), zug = netz.lid ? 1000 * Math.hypot(...[0, 1, 2].map(k => a * netz.lid[3 * e[0] + k] + v * netz.lid[3 * e[1] + k] + c * netz.lid[3 * e[2] + k])) : 0, n = [0, 1, 2].map(k => a * M[0][k] + v * M[1][k] + c * M[2][k]), l = Math.hypot(...n); for (let k = 0; k < 3; k++) n[k] /= l;
      lose[o] = stirnhaar(p); [lt[o]] = strich(p); lt[o] = Math.max(lt[o], .92 * wurzeln(p)); ruhe[o] = stufe(1, 1.5, Math.hypot(p[0] / 27, (p[1] + 72) / 14)) * stufe(1, 1.35, Math.hypot((Math.abs(p[0]) - 32) / 24, (p[1] - 6) / 17)); const rein = stufe(.2, .8, offen(p)) * (1 - .8 * stufe(2, 5, zug)), aussen = rand(p), nahtlos = FOTO(p), bz = bartzone(p); bartfeld[o] = bz; if (FIGUR.bart) kiefer[o] = kieferbart(p); let sicht = 0;
      for (const q of schichten) { let w = aufsicht(q, p, n) * rein; const wh = nahtlos && aufsicht(q, p, n, .22, .6) * rein; /* Haar verträgt flacheren Blick: oben am Ansatz sieht es sonst kein Bild */ if (w < .004 && wh < .004) continue; if (q !== schichten[0] && FIGUR.einseitig) w *= einseitig(p); const f = pix(q.bild, ...wurf(q, p)); if (nahtlos) { q.fw[o] = wh; q.fh[o] = f[3]; sicht = Math.max(sicht, wh); } w *= 1 - aussen * stufe(.08, .4, f[3] + (f[4] - f[3]) * bz); if (w < .004 && !nahtlos) continue; q.w[o] = w < .004 ? 0 : w; for (let k = 0; k < 3; k++) { q.farbe[3 * o + k] = f[k]; q.nor[3 * o + k] = n[k]; } }
      if (nahtlos) fg[o] = nahtlos * stufe(.05, .3, sicht);
      if (FIGUR.haar?.foto) { lt[o] = strich(p)[0]; grundhaar[o] = wurzeln(p) * ohrwaerts(p); }
    }
  }
  // Licht je Ansicht: Helligkeit gegen Kugelfunktionen der Normalen, nur helle Haut (ohne Brauen, Lippen, Nasenlöcher).
  for (const v of schichten) {
    const A = Array.from({ length: 9 }, () => new Array(9).fill(0)), r = new Array(9).fill(0); let mittel = 0, W = 0;
    for (let o = 0; o < z; o++) { const w = v.w[o]; if (w < .2) continue; const c = v.farbe.subarray(3 * o, 3 * o + 3), l = hell(c); if (l < .06 || c[0] < 1.2 * c[1]) continue; const k = kugel(v.nor.subarray(3 * o, 3 * o + 3)); for (let i = 0; i < 9; i++) { r[i] += w * k[i] * l; for (let j = 0; j < 9; j++) A[i][j] += w * k[i] * k[j]; } mittel += w * l; W += w; }
    const s = loese(A, r); mittel /= W; v.licht = [9, 0];
    for (let o = 0; o < z; o++) { if (!v.w[o] && !v.fw[o]) continue; const l = klemme(kugel(v.nor.subarray(3 * o, 3 * o + 3)).reduce((a, x, i) => a + x * s[i], 0) / mittel, .5, 1.6), f = l ** -.85; v.licht = [Math.min(v.licht[0], l), Math.max(v.licht[1], l)]; for (let q = 0; q < 3; q++) v.farbe[3 * o + q] *= f; }
  }
  // Farbabgleich der übrigen Ansichten an die vordere, wo beide sehen. Die bessere Ansicht gewinnt klar: Gemittelt verschwämmen die Sommersprossen.
  const [vorn, ...weitere] = schichten, ziel = new Float32Array(z * 3), W = new Float32Array(z); vorn.gleich = [1, 1, 1];
  for (const q of weitere) { const sv = [0, 0, 0], ss = [0, 0, 0]; for (let o = 0; o < z; o++) { const w = Math.min(vorn.w[o], q.w[o]); if (w > .05) for (let k = 0; k < 3; k++) { sv[k] += w * vorn.farbe[3 * o + k]; ss[k] += w * q.farbe[3 * o + k]; } } q.gleich = sv.map((v, k) => v / ss[k]); }
  for (const q of schichten) console.log('Zielhaut', q.name, 'Licht', q.licht.map(v => v.toFixed(2)).join('..'), 'Abgleich', q.gleich.map(v => v.toFixed(2)).join('/'));
  for (let o = 0; o < z; o++) { let s = 0; for (const q of schichten) { const p = q.w[o] ** 5; s += p; W[o] = Math.max(W[o], q.w[o]); for (let k = 0; k < 3; k++) ziel[3 * o + k] += p * q.farbe[3 * o + k] * q.gleich[k]; } if (s) for (let k = 0; k < 3; k++) ziel[3 * o + k] /= s; }
  for (let o = 0; o < z; o++) { if (!fg[o]) continue; let s = 0; for (const q of schichten) { const p = q.fw[o] ** 5; s += p; fh[o] += p * q.fh[o]; for (let k = 0; k < 3; k++) foto[3 * o + k] += p * q.farbe[3 * o + k] * q.gleich[k]; } fh[o] /= s; for (let k = 0; k < 3; k++) foto[3 * o + k] /= s; }
  // Unter den Karten, wo kein Bild hinsieht, liegt der dunklere Haarton des Fotos statt abgedunkelter Haut: Die stand als rotbrauner Streif am Ansatz.
  const ht = [0, 0, 0, 0]; for (let o = 0; o < z; o++) if (fg[o] > .8 && fh[o] > .8) { ht[3]++; for (let k = 0; k < 3; k++) ht[k] += foto[3 * o + k]; } const haarton = ht.slice(0, 3).map((v, k) => (FIGUR.haar?.grundton ?? .8) * HAARSTICH[k] * v / (ht[3] || 1)); if (ht[3]) console.log('Haarton aus dem Foto', haarton.map(v => Math.round(srgb(v))).join('/'));
  if (ht[3]) { const m = hell(ht.slice(0, 3).map(v => v / ht[3])); for (let o = 0; o < z; o++) { if (!fh[o]) continue; const l = hell(foto.subarray(3 * o, 3 * o + 3)) / m, f = l > 1 ? l ** (-.45 * stufe(.15, .6, fh[o])) : 1; for (let k = 0; k < 3; k++) foto[3 * o + k] *= f; } } // Streiflicht im Foto stand als blasser Fleck an der Geheimratsecke
  // Wo das Zielbild nichts zeigt, bekommt das Studienbild dessen Grundfarbe.
  const HB = b * HALB, HH = h * HALB, voll = new Float32Array(HB * HH * 3), alt = new Float32Array(z * 3); for (let y = 0; y < HH; y++) for (let x = 0; x < HB; x++) for (let k = 0; k < 3; k++) { const v = LIN[studie[3 * ((y + y0 * HALB) * B + x + x0 * HALB) + k]]; voll[3 * (y * HB + x) + k] = v; alt[3 * ((y / HALB | 0) * b + (x / HALB | 0)) + k] += v / HALB ** 2; }
  const mm = B / HALB / 2048 * 4.6, grob = Math.round(7 * mm), mask = Float32Array.from(da), a = weich(alt, mask, b, h, 3, grob).feld, zg = weich(ziel, W, b, h, 3, grob), fern = weich(ziel, W, b, h, 3, 6 * grob).feld, zm = weich(ziel, W, b, h, 3, Math.max(2, Math.round(1.6 * mm))).feld, fein = weich(voll, new Float32Array(HB * HH).fill(1), HB, HH, 3, Math.round(1.1 * mm * HALB)).feld;
  const g0 = [0, 0, 0], z0 = [0, 0, 0]; let n0 = 0; for (let o = 0; o < z; o++) if (W[o] > .5) { n0++; for (let k = 0; k < 3; k++) { g0[k] += alt[3 * o + k]; z0[k] += ziel[3 * o + k]; } }
  // `ruhe`: Restlicht des Studios (Nasenflanke, Kieferschatten) halb zum Grundton ziehen, Mund und Augenpartie bleiben, wie sie sind.
  // Je halbem Bildpunkt: Zielfarbe und Grundton, danach auf voller Auflösung mit den Poren verrechnet. Mittlere Zeichnung der Studie bleibt weg, sie trägt gemalte Strähnen.
  const zf = new Float32Array(z * 3), sf = new Float32Array(z * 3), wf = new Float32Array(z);
  for (let o = 0; o < z; o++) { const nah = klemme(zg.maske[o] * 6); wf[o] = stufe(.3, .85, W[o]); for (let k = 0; k < 3; k++) { const i = 3 * o + k, grund = nah * zg.feld[i] + (1 - nah) * (fern[i] || z0[k] / n0); const gr = Math.max(.004, zg.feld[i]), mi = Math.max(.004, zm[i]), f = fern[i] || gr, ru = ruhe[o] * (1 - .92 * bartfeld[o]) /* D1343: Der Bart ist dunkler als die Wange, das ist kein Restlicht. Angeglichen endete er als Ring um den Mund. */, stoppel = Math.max(ruhe[o], bartfeld[o]), s = lose[o], eng = (v, u, o, q) => klemme(v, u + (q - u) * s, o + (2 - q - o) * s); zf[i] = W[o] ? f * eng(gr / f, .45, 1.7, .93) ** (1 - .7 * ru) * eng(mi / gr, .4, 1.6, .98) ** (1 - .4 * ru) * eng(ziel[i] / mi, .05, 1.6 - (1.6 - (FIGUR.stoppelhell ?? 1.6)) * (FIGUR.bart ? stoppel : ru) /* D1228: Helle Stoppeln sind im Foto Lichtpunkte. In der Spielsonne kam das Licht ein zweites Mal dazu, der Bart stand krümelig da. */, .94) ** (1 + (ZEICHNUNG - 1) * ru) : grund; sf[i] = .5 * grund + .5 * a[i] * z0[k] / g0[k]; } }
  // D1401: `ruhe` glättet Restlicht, je Kanal gerechnet nahm sie auch die Röte mit: Auf dem Foto des Försters steht Grün zu Rot an der Nase bei .46, an der Stirn bei .59, im Spiel waren es .60 und .62.
  // Restlicht ist nur hell und dunkel. Der Farbunterschied kommt deshalb zurück, die Helligkeit bleibt geglättet.
  if (FIGUR.roete) for (let o = 0; o < z; o++) {
    const ru = ruhe[o] * (1 - .92 * bartfeld[o]) * (1 - lose[o]) * wf[o] * FIGUR.roete; if (ru <= 0) continue; const nimm = q => Math.max(.004, q), i = 3 * o, F = [0, 1, 2].map(k => nimm(fern[i + k])), G = [0, 1, 2].map(k => nimm(zg.feld[i + k])), M = [0, 1, 2].map(k => nimm(zm[i + k])), lg = hell(G) / hell(F), lm = hell(M) / hell(G);
    for (let k = 0; k < 3; k++) zf[i + k] *= klemme(G[k] / F[k] / lg, .6, 1.6) ** (.7 * ru) * klemme(M[k] / G[k] / lm, .7, 1.4) ** (.4 * ru);
  }
  // D1343: Ton des Barts gegen die Haut ringsum, je Kanal, gemessen wo ein Foto ihn zeigt.
  const bartton = [1, 1, 1]; if (FIGUR.bart) { const s = [0, 0, 0, 0]; for (let o = 0; o < z; o++) if (wf[o] > .9 && kiefer[o] > .8 && ruhe[o] > .5) { s[3]++; for (let k = 0; k < 3; k++) s[k] += Math.log(klemme(zf[3 * o + k] / Math.max(.004, fern[3 * o + k]), .2, 2)); } if (s[3]) for (let k = 0; k < 3; k++) bartton[k] = Math.min(1, Math.exp(s[k] / s[3])); bartton[0] = .5 * (bartton[0] + bartton[1]); /* Stoppeln sind graubraun; der Rest Rot kommt von der Haut dazwischen. */ console.log('Bartton', bartton.map(v => v.toFixed(2)).join('/'), 'aus', s[3], 'Punkten'); }
  // Seitlich hinter dem Bildrand (Kiefer, Schläfe, vor dem Ohr) wäre die Haut glatt und die Zeichnung bräche an einer Kante ab (D922). Dort liegt die Zeichnung eines gut gesehenen Wangenstücks, gespiegelt gekachelt.
  let gekachelt = false; { const T = Math.round(17 * mm); let best = [0, 0, 0]; const wahl = []; for (let y = 0; y + T < h; y += 6) for (let x = 0; x + T < b; x += 6) { let m = 9; for (let j = 0; j <= T && m > .7 * best[0]; j += 6) for (let i = 0; i <= T; i += 6) { const o = (y + j) * b + x + i; m = Math.min(m, W[o] * ruhe[o] * (lt[o] ? 0 : 1)); } if (m > best[0]) best = [m, x, y]; if (m > .3) wahl.push([m, x, y]); }
    // Poren (unter 1,6 mm) kommen fast voll mit, Falten und Flecken nur zu einem Viertel: Gekachelt und am Hals gestreckt lasen sie sich als Marmor (D928).
    // Unter den gut gesehenen das ruhigste Stück: Eine Falte darin stünde gekachelt als Wellenmuster am Hals.
    let still = 9; const guete = best[0]; for (const s of wahl) { if (s[0] < .7 * guete) continue; let r = 0; for (let j = 0; j <= T; j += 4) for (let i = 0; i <= T; i += 4) { const o = 3 * ((s[2] + j) * b + s[1] + i) + 1; r += Math.abs(Math.log(Math.max(.004, zm[o]) / Math.max(.004, fern[o]))) + .5 * Math.abs(Math.log(Math.max(.004, zf[o]) / Math.max(.004, zm[o]))); } if (r / (T / 4) ** 2 < still) { still = r / (T / 4) ** 2; best = s; } }
    console.log('Hautstück', T, 'Punkte bei', best.slice(1).join('/'), 'Güte', best[0].toFixed(2));
    // Gespiegelt gekachelt stand das Stück als Stern- und Wabenmuster am Hals (D929). Jetzt mischt jede Stelle drei zufällig verschobene und gedrehte Abzüge aus einem Dreiecksgitter, die Streuung bleibt gleich gross.
    const KORN = FIGUR.halskorn ?? 1; // Falten und Bartstoppeln im Wangenstück lasen sich am Hals der Männer als Adern (D929).
    const L = T * .42, spiel = T / 2 - L - 1, zahl = (i, j, s) => { const v = Math.sin(i * 127.1 + j * 311.7 + s * 74.7) * 43758.5453; return v - Math.floor(v); };
    const abzug = (x, y, i, j) => { const X = (i + .5 * j) * L, Y = j * L * .8660254, w = 6.2832 * zahl(i, j, 1), c = Math.cos(w), s = Math.sin(w), dx = x - X, dy = y - Y; return Math.round(best[2] + T / 2 + (2 * zahl(i, j, 2) - 1) * spiel + s * dx + c * dy) * b + Math.round(best[1] + T / 2 + (2 * zahl(i, j, 3) - 1) * spiel + c * dx - s * dy); };
    gekachelt = best[0] > .3; if (gekachelt) for (let o = 0; o < z; o++) { const f = 1 - wf[o]; if (!da[o] || f <= 0) continue; const x = o % b, y = o / b | 0, v = y / (L * .8660254), u = x / L - .5 * v, i = Math.floor(u), j = Math.floor(v), p = u - i, r = v - j, ecken = p + r < 1 ? [[i, j, 1 - p - r], [i + 1, j, p], [i, j + 1, r]] : [[i + 1, j + 1, p + r - 1], [i, j + 1, 1 - p], [i + 1, j, 1 - r]], norm = Math.hypot(...ecken.map(e => e[2])), stellen = ecken.map(e => [abzug(x, y, e[0], e[1]), e[2] / norm]);
      for (let k = 0; k < 3; k++) { let pore = 0, fleck = 0; for (const [q, g] of stellen) { const mitte = Math.max(.004, zm[3 * q + k]); pore += g * Math.log(klemme(zf[3 * q + k] / mitte, .6, 1.4)); fleck += g * Math.log(klemme(mitte / Math.max(.004, fern[3 * q + k]), .6, 1.4)); } sf[3 * o + k] *= Math.exp(f * KORN * (.85 * pore + .2 * fleck)); } } }
  const aus = Buffer.from(studie);
  for (let y = 0; y < HH; y++) for (let x = 0; x < HB; x++) {
    const X = klemme((x + .5) / HALB - .5, 0, b - 1.01), Y = klemme((y + .5) / HALB - .5, 0, h - 1.01), i = X | 0, j = Y | 0, p = X - i, q = Y - j, o = j * b + i, m = [(1 - p) * (1 - q), p * (1 - q), (1 - p) * q, p * q], e = [o, o + 1, o + b, o + b + 1], n = 3 * (y * HB + x), nach = 3 * ((y + y0 * HALB) * B + x + x0 * HALB); let w = 0, li = 0, kb = 0, F = 0, hr = 0, gh = 0; for (let c = 0; c < 4; c++) { w += m[c] * wf[e[c]]; li += m[c] * lt[e[c]]; kb += m[c] * kiefer[e[c]]; F += m[c] * fg[e[c]]; hr += m[c] * fh[e[c]]; gh += m[c] * grundhaar[e[c]]; } hr = stufe(.15, .6, hr);
    // Je Stoppel ein Punkt von rund einem halben Millimeter, die Dichte streut in Flecken von gut 3 mm.
    const korn = kb && ((Math.sin(Math.floor(x / Math.max(1, .5 * mm * HALB)) * 127.1 + Math.floor(y / Math.max(1, .5 * mm * HALB)) * 311.7) * 43758.5453 % 1 + 1) % 1), dicht = kb && .5 + .5 * Math.sin(x / (1.1 * mm * HALB) + 2 * Math.sin(y / (1.7 * mm * HALB))) * Math.sin(y / (1.3 * mm * HALB)), stopp = 1.5 * kb * (.75 + .25 * dicht) * (.55 + .9 * korn);
    // Feines aus dem Studienbild trägt vor dem Ohr gemalte Strähnen, sie sahen aus wie Adern.
    for (let k = 0; k < 3; k++) { let zi = 0, st = 0, fo = 0; for (let c = 0; c < 4; c++) { fo += m[c] * foto[3 * e[c] + k]; zi += m[c] * zf[3 * e[c] + k]; st += m[c] * sf[3 * e[c] + k]; } if (kb) st *= bartton[k] ** stopp; const pore = klemme(voll[n + k] / Math.max(.004, fein[n + k]), .75, 1.3) ** (gekachelt ? .15 : 1 - .85 * w); aus[nach + k] = Math.round(klemme(srgb((((w * zi + (1 - w) * st) * pore * STICH[k] * (1 - gh) + haarton[k] * gh) * (1 - F) + fo * F * (STICH[k] * (1 - hr) + HAARSTICH[k] * hr)) * (1 - [.6, .64, .66][k] * li)), 0, 255)); }
  }
  return aus;
}

/** D1222: Das Augenweiss lag im Schatten bei der halben Helligkeit der Haut, in den Vorlagen beim 1,3-Fachen. Den Lidschatten tragen seit D1221 Eckfarbe und Selbstschatten, im Bild bleibt nur ein Rest. */
const LEDERHELL = 1.15;
/** Iris, Limbus, Lederhaut und Glanz als Bild von `n` Punkten, `mm` Punkte je Millimeter, Mitte = Pupille. sRGB, rechtes und linkes Auge teilen es. */
export function augenbild(n, mm, ton = FIGUR.iris) {
  const aus = Buffer.alloc(n * n * 3), wurf = (i, s) => { const x = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return x - Math.floor(x); }, glatt = t => t * t * (3 - 2 * t);
  const ring = (w, zahl, s) => { const t = (w / (2 * Math.PI) + 1) * zahl, i = Math.floor(t); return wurf(i % zahl, s) * (1 - glatt(t - i)) + wurf((i + 1) % zahl, s) * glatt(t - i); };
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const dx = (x + .5 - n / 2) / mm, dy = (n / 2 - y - .5) / mm, l = Math.hypot(dx, dy), w = Math.atan2(dy, dx), r = l / 6.1, faser = .5 * ring(w + .05 * Math.sin(l * 3), 90, 1) + .3 * ring(w, 210, 2) + .2 * ring(w - .04 * l, 37, 3), krause = stufe(.66, .36, r + .08 * (ring(w, 31, 5) - .5));
    // Iris: Fasern strahlen aus, am Pupillenrand die hellere Krause, aussen der dunkle Limbus. Oben liegt der Schatten des Lids.
    const iris = ton.innen.map((c, k) => { const g = c * krause + ton.aussen[k] * (1 - krause); return g * (.74 + .52 * faser) * (1 - .55 * stufe(.76, 1.02, r)) * (.62 + .38 * stufe(4.2, .4, dy)) * (1 + .2 * stufe(1, -5, dy)); });
    const ader = Math.max(0, 1 - Math.abs(ring(w + .13 * Math.sin(l * 1.7) + .05 * Math.sin(l * 4.1), 44, 7) - .5) * 26) * stufe(7.5, 12, l), rosa = stufe(8, 13.5, l), leder = ton.leder.map((c, k) => LEDERHELL * c * (1 - [.05, .15, .17][k] * rosa) * (1 - [.06, .24, .24][k] * ader) * (.84 + .16 * stufe(5.6, 7.2, l)) * (.8 + .2 * stufe(4.2, .2, dy)));
    const p = stufe(2.1, 1.8, l), i = stufe(6.4, 5.6, l), o = 3 * (y * n + x); for (let k = 0; k < 3; k++) aus[o + k] = Math.round(klemme((leder[k] * (1 - i) + iris[k] * i) * (1 - p) + [9, 8, 8][k] * p, 0, 255));
  }
  return aus;
}
