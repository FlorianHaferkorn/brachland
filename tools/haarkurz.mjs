/**
 * D929: Kurzes Haar als Karten ab der Haarwurzel. Der Strich folgt dem Wirbel am Hinterkopf (oben nach vorn, seitlich nach vorn unten, hinten hinab), dazu kommt der
 * Kamm der Figur. Länge und Stand hängen vom Ort ab: oben lang, an Schläfe, Ohr und Nacken kurz und anliegend. Bild und Kopfhaut wie in `haarbau.mjs`.
 */
import { FELDER, haarlinie, kopfhaut, KRANZ, MITTE } from './haarbau.mjs';
const G = Math.PI / 180, sub = (a, b) => a.map((v, k) => v - b[k]), plus = (a, b, t = 1) => a.map((v, k) => v + b[k] * t), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], kreuz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const eins = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); }, klemme = v => Math.min(1, Math.max(0, v)), weich = (a, b, v) => { const t = klemme((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const richtung = (az, el) => [Math.sin(az * G) * Math.cos(el * G), Math.sin(el * G), -Math.cos(az * G) * Math.cos(el * G)], winkel = d => [Math.atan2(d[0], -d[2]) / G, Math.asin(Math.max(-1, Math.min(1, d[1]))) / G];
const auf = (d, v) => eins(plus(v, d, -dot(d, v))); // in die Tangentenebene
/** Weiches Rauschen auf der Kopfhaut, −1 … 1. `fein` = Zellen je Einheit: 7 sind rund 14 mm breite Büschel. */
const wurf = (x, y, z, s = 0) => { const h = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + s * 53.3) * 43758.5453; return 2 * (h - Math.floor(h)) - 1; };
const rausch = (d, fein, s = 0) => { const p = d.map(v => v * fein + 40), i = p.map(Math.floor), f = p.map((v, k) => { const t = v - i[k]; return t * t * (3 - 2 * t); }); let a = 0; for (let k = 0; k < 8; k++) { const e = [k & 1, k >> 1 & 1, k >> 2]; a += e.reduce((w, q, j) => w * (q ? f[j] : 1 - f[j]), 1) * wurf(i[0] + e[0], i[1] + e[1], i[2] + e[2], s); } return a; };
/** `lang` = [oben, seitlich, Rand] in Metern, `stand` = Abstand der Spitzen von der Kopfhaut dort, `kamm` = zusätzliche Richtung oben (x rechts, z hinten), `wirr` = Streuung der Richtung je Büschel, `grau` = Anteil heller Karten an den Schläfen, `locke` = wie stark sich Büschel in Höhe und Helligkeit voneinander absetzen, `legen` = wie weit sich die Spitzen wieder anlegen, `saum` = feine Karten an der Haarlinie. */
const KURZ = { kranz: KRANZ, saat: 7, wirbel: [150, 62], lang: [.045, .022, .009], stand: [.016, .008, .002], kamm: [0, 0, 0], wirr: .5, grau: 0, karten: 1500, breit: .0062, ohr: 0, ruhig: 0, tief: 1, locke: 0, legen: 0, saum: 480 };
export function baueKurzhaar(kopf, eigene = {}) {
  kopf = kopf.map((v, i) => i % 3 === 0 && Math.abs(v) > .076 && kopf[i + 1] > 1.585 && kopf[i + 1] < 1.69 && kopf[i + 2] > -.03 && kopf[i + 2] < .07 ? Math.sign(v) * .076 : v); // Ohren zählen nicht zur Kopfhaut (dort ist der Schädel 75 bis 77 mm halb breit), sonst stehen die Schläfenhaare als Büschel ab.
  const art = { ...KURZ, ...eigene }; let z = art.saat; const zufall = () => { z = z * 1664525 + 1013904223 >>> 0; return z / 4294967296; }, um = b => (zufall() * 2 - 1) * b;
  const { haut } = kopfhaut(kopf, [], art), W = richtung(...art.wirbel), aus = { pos: [], nor: [], uv: [], far: [], idx: [] }, ort = (d, h) => plus(MITTE, d, haut(d) + h);
  const { zug: halb, abstand } = haarlinie(art.ansatz, art.kranz), rand = d => abstand(...winkel(d)), franse = d => 1.7 * rausch(d, 14, 8) + 1.1 * rausch(d, 31, 9); // Grad bis zur Haarlinie; die Linie selbst ist nie gerade
  /** Strich an der Stelle d: weg vom Wirbel, oben zum Kamm hin, je Büschel gedreht. */
  const strich = d => { const weg = auf(d, sub(d, W).map((v, k) => v + 1e-4 * k)), oben = weich(25, 62, winkel(d)[1]) * weich(.15, .6, Math.hypot(...sub(d, W))); let v = auf(d, plus(plus(weg, art.kamm, oben), [0, -1, 0], .5 * (1 - oben))); const q = kreuz(d, v), w = art.wirr * (.35 + .65 * oben) * (rausch(d, 5, 1) + .6 * rausch(d, 12, 2)); v = eins(v.map((x, k) => x * Math.cos(w) + q[k] * Math.sin(w))); return v; };
  const mass = (d, [o, s, r]) => { const el = winkel(d)[1], oben = weich(28, 58, el); return r + ((s + (o - s) * oben) - r) * weich(0, 16, rand(d)); };
  let nr = 0; const karte = (d0, lage, muster, ton, duenn = 0) => {
    const saum = 1 - weich(1, 11, rand(d0)); ton += .34 * art.locke * rausch(d0, 6, 4); ton += (.94 - ton) * .75 * saum; // Am Saum stehen einzelne Haare vor heller Haut, dunkle Wurzeln zögen dort einen Strich.
    const lang = (1 - .4 * duenn) * mass(d0, art.lang) * (.78 + .3 * zufall() + .22 * rausch(d0, 9, 3)), stand = mass(d0, art.stand) * (.55 + .45 * lage) * (1 + (.5 + .6 * art.locke) * rausch(d0, 6, 4)), n = lang > .03 ? 6 : lang > .015 ? 5 : 4, bahn = []; let d = d0;
    for (let i = 0; i < n; i++) { const s = i / (n - 1); if (i) { const v = strich(d), r = haut(d) + stand; d = eins(plus(d, v, lang / (n - 1) / r)); } bahn.push(ort(d, .0006 + stand * (1 - (1 - s) ** 2.2) * (1 - art.legen * s * s) + (lage > .8 ? .003 * art.wirr * s * s * rausch(d0, 16, 5) : 0))); }
    const ab = aus.pos.length / 3, dreh = um(.35), [az] = winkel(d0), x = Math.sin(++nr * 91.7) * 43758.5453, hell = art.grau && x - Math.floor(x) < art.grau * .35 + art.grau * (1.4 * weich(30, 80, Math.abs(az)) * (1 - weich(20, 60, winkel(d0)[1]))) ? 1.8 : art.tief + (.95 - art.tief) * .8 * saum; // `tief`: Eckfarben enden bei 1. Graue Karten werden nur heller als die braunen, wenn die Haarfarbe selbst heller ist und die braunen dunkler werden.
    bahn.forEach((p, i) => {
      const s = i / (n - 1), t = eins(sub(bahn[Math.min(n - 1, i + 1)], bahn[Math.max(0, i - 1)])), a = eins(sub(p, MITTE)); let q = eins(kreuz(t, a)); const b = kreuz(t, q); q = eins(q.map((v, k) => v * Math.cos(dreh) + b[k] * Math.sin(dreh))); let m = eins(kreuz(q, t)); if (dot(m, a) < 0) m = m.map(v => -v);
      const h = art.breit * (lang < .012 ? .7 : 1) * (.8 + .4 * weich(0, .3, s)) * (1 - .45 * weich(.55, 1, s)) * (1 - .35 * saum) * (1 - .5 * duenn);
      for (const v of [-1, 1]) { aus.pos.push(...plus(p, q, v * h)); aus.nor.push(...eins(m.map((w, k) => .45 * w + .55 * a[k] + .2 * v * q[k]))); aus.uv.push((muster + .5 + v * .48) / FELDER, 1 - (1 - s) * Math.min(.62, lang / .075) - .005); const f = ton * hell * (.62 + .3 * saum + (.38 - .3 * saum) * weich(0, .55, s)); aus.far.push(f, f * (hell > 1 ? 1.13 : 1), f * (hell > 1 ? 1.28 : 1)); }
      if (i) { const e = ab + 2 * i, vorn = dot(kreuz(q, t), m) > 0; aus.idx.push(...(vorn ? [e - 2, e - 1, e, e, e - 1, e + 1] : [e - 2, e, e - 1, e, e + 1, e - 1])); }
    });
  };
  // Gleichmässig über die Kugel (goldener Winkel), nur im Haar. Innen dicht und breit, aussen locker mit einzelnen Spitzen.
  const zahl = {}; for (const [name, anteil, lage, m] of [['innen', .42, .25, i => i % 3], ['mitte', .34, .65, i => i % 5 < 3 ? i % 3 : 3 + i % 2], ['aussen', .24, 1, i => i % 3 ? 3 + i % 2 : 5 + (i >> 2) % 2]]) {
    const ziel = Math.round(art.karten * anteil), N = Math.round(ziel * 1.9), start = aus.idx.length; for (let i = 0; i < N; i++) { const y = 1 - 1.62 * (i + zufall()) / N, w = i * 2.39996 + um(.2), r = Math.sqrt(Math.max(0, 1 - y * y)), d = [r * Math.sin(w), y, -r * Math.cos(w)], g = rand(d) + franse(d); if (g < (lage > .8 ? 2 : .3) || g < 6 && zufall() > .45 + .1 * g) continue; karte(d, lage + um(.12), m(i), (lage < .4 ? .62 : .8) + um(.1) + .14 * rausch(d, 8, 6)); } zahl[name] = (aus.idx.length - start) / 3;
  }
  // Haarlinie (D1223): Einzelne Haare wurzeln bis 5 Grad (rund 9 mm) vor der Linie, nach aussen seltener, schmaler und kürzer. Mit allen Wurzeln auf einer Linie sass das Haar wie eine Kappe auf.
  // Gleichmässig entlang der Linie und quer zu ihr versetzt: An der Schläfe läuft sie fast senkrecht, nach dem Höhenwinkel rückten die Haare dort nur an ihr entlang.
  { const start = aus.idx.length, zug = []; let s = 0; halb.slice(1).forEach(([bx, by], k) => { const [ax, ay] = halb[k], c = Math.cos((ay + by) / 2 * G), l = Math.hypot((bx - ax) * c, by - ay), g = ax < 104 ? 2 : 1, q = [-(by - ay) / l, (bx - ax) * c / l], um = abstand((ax + bx) / 2 + q[0] / c, (ay + by) / 2 + q[1]) < 0 ? -1 : 1; zug.push({ a: [ax, ay], b: [bx, by], ab: s, l: l * g, q: q.map(v => v * um) }); s += l * g; });
    for (let i = 0; i < art.saum; i++) { const w = ((i * .618034) % 1) * s, { a, b, ab, l, q } = zug.findLast(z => z.ab <= w), t = (w - ab) / l, az0 = a[0] + t * (b[0] - a[0]), el0 = a[1] + t * (b[1] - a[1]), aussen = 1 - Math.sqrt(1 - zufall()), hinein = 4 - 9 * aussen + .8 * franse(richtung(az0, el0)), az = (i % 2 ? 1 : -1) * (az0 + q[0] / Math.cos(el0 * G) * hinein), el = el0 + q[1] * hinein; karte(richtung(az, el), .15 + .35 * zufall(), aussen > .3 || i % 3 === 0 ? 5 + (i >> 1) % 2 : 3 + i % 2, .88 + um(.12), weich(.1, .8, aussen)); } zahl.rand = (aus.idx.length - start) / 3; }
  return { n: aus, zahl };
}
