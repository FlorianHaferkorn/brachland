/**
 * D1230: Einzelne Haarsträhnen über den Haarkarten der Brachgängerin, seit D1232 auch der Magd. Die Karten bleiben als dichte Unterlage, die Strähnen
 * nehmen ihnen das Kappenhafte: feiner Auslauf an Ansatz, Ohr und Nacken, überkreuzte Strähnen, abstehendes Haar, gewickelter Knoten.
 *
 *   FIGUR=<figur> HAARBAHNEN=<bahnen.json> … node tools/heldfein.mjs <weg.glb>     schreibt die Bahnen der Karten
 *   node tools/haarstraehnen.mjs <bahnen.json> <feines modell.glb> <ziel.bin>
 *
 * Reines Node, fester Saatwert. Format siehe `src/spieler/straehnen.ts`.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';
import { FRISUR, MITTE, kopfhaut } from './haarbau.mjs';

const [quelle, modell, ziel] = process.argv.slice(2), daten = JSON.parse(readFileSync(quelle, 'utf8')), art = { ...FRISUR, ...daten.haar };
let saat = 1230; const zufall = () => { saat = saat * 1664525 + 1013904223 >>> 0; return saat / 4294967296; }, um = b => (2 * zufall() - 1) * b, glocke = () => zufall() + zufall() + zufall() - 1.5;
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], plus = (a, b, t = 1) => [a[0] + b[0] * t, a[1] + b[1] * t, a[2] + b[2] * t], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], kreuz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const lang = a => Math.hypot(...a), eins = a => { const l = lang(a) || 1; return a.map(v => v / l); }, G = Math.PI / 180, weich = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const richtung = (az, el) => [Math.sin(az * G) * Math.cos(el * G), Math.sin(el * G), -Math.cos(az * G) * Math.cos(el * G)], azimut = p => Math.atan2(p[0] - MITTE[0], -(p[2] - MITTE[2])) / G, hoehe = p => { const d = eins(sub(p, MITTE)); return Math.asin(d[1]) / G; };
const { haut, linie } = kopfhaut(daten.kopf, daten.grund, art), kn = [0, 0, 0]; for (let i = 0; i < daten.knoten.length; i++) kn[i % 3] += daten.knoten[i] / (daten.knoten.length / 3);

// ---- Hülle der Karten je Richtung: Was darunter liegt, sähe niemand.
await MeshoptDecoder.ready; const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder }), glb = await io.read(modell), haar = glb.getRoot().listMeshes().find(m => m.getName() === 'Haar_Long' || m.listPrimitives()[0].getAttribute('_STRICH')).listPrimitives()[0];
/** `heldfein.mjs` staucht nach dem Haarbau den Hals und schiebt Kopf und Haar nach unten. Gerechnet wird hier im Raum davor, geschrieben im Raum danach. */
const [HALS, VON, BIS] = daten.hals, [, WY, WZ] = daten.weg ?? [0, 0, 0] /* D1343: Der Kopf des Brachgängers sitzt als Ganzes höher und weiter hinten */, runter = p => [p[0], p[1] + WY - (Math.abs(p[0]) > .14 ? 0 : HALS * weich(VON, BIS, p[1])), p[2] + WZ], hoch = p => { let y = p[1] - WY; for (let i = 0; i < 24; i++) y += p[1] - runter([p[0], y, p[2]])[1]; return [p[0], y, p[2] - WZ]; };
const roh = haar.getAttribute('POSITION'), orte = Array.from({ length: roh.getCount() }, (_, i) => hoch(roh.getElement(i, []))), P = { getElement: i => orte[i], getCount: () => orte.length };
const NA = 180, NE = 90, H = new Float32Array(NA * NE), J = haar.getIndices().getArray();
const trage = p => { const d = sub(p, MITTE), r = lang(d); if (lang(sub(p, kn)) < .042) return; const a = Math.floor((azimut(p) + 180) / 2) % NA, e = Math.floor((Math.asin(d[1] / r) / G + 90) / 2); H[e * NA + a] = Math.max(H[e * NA + a], r); };
for (let i = 0; i < J.length; i += 3) { const [a, b, c] = [0, 1, 2].map(k => P.getElement(J[i + k], [])); for (let u = 0; u <= 4; u++) for (let v = 0; v + u <= 4; v++) trage([0, 1, 2].map(k => a[k] + (b[k] - a[k]) * u / 4 + (c[k] - a[k]) * v / 4)); }
const huelle = p => { const a = Math.floor((azimut(p) + 180) / 2) % NA, e = Math.floor((hoehe(p) + 90) / 2); let s = 0, n = 0; for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) { const v = H[Math.min(NE - 1, Math.max(0, e + y)) * NA + (a + x + NA) % NA]; if (v) { s += v; n++; } } return n ? s / n : 0; };
/** Mittlere Helligkeit des Strähnenbilds, wo es deckt: Strähnen und Karten sollen im Mittel gleich hell sein. */
const bild = await sharp(Buffer.from(haar.getMaterial().getBaseColorTexture().getImage())).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); 
/** Je Feld des Strähnenbilds: 2, 4 und 6 sind im geteilten Bild die ergrauten Gegenstücke von 0, 3 und 5 (`ergraut` in `haarfoto.mjs`). */
const klasse = felder => { const s = [0, 0, 0]; let n = 0; for (let i = 0; i < bild.data.length; i += 4 * 7) if (bild.data[i + 3] > 128 && felder.includes(Math.floor(i / 4 % bild.info.width / bild.info.width * 8))) { for (let k = 0; k < 3; k++) s[k] += (bild.data[i + k] / 255) ** 2.2; n++; } return s.map(v => v / n); };
const DUNKEL = klasse([0, 1, 3, 5]), GEMISCHT = klasse([2, 4, 6]), WEISSANTEIL = .3, WEISS = GEMISCHT.map((v, k) => Math.max(DUNKEL[k], (v - (1 - WEISSANTEIL) * DUNKEL[k]) / WEISSANTEIL)), MITTEL = DUNKEL[1];
/** Mittlere Eckfarbe der Karten: `heldfein.mjs` gleicht mit ihr das Strähnenbild an die Haarfarbe an, ohne sie standen die Strähnen rot da. */
const ECKE = [0, 0, 0]; { const c = haar.getAttribute('COLOR_0'), n = c.getCount(); for (let i = 0; i < n; i++) c.getElement(i, []).slice(0, 3).forEach((v, k) => { ECKE[k] += v / n; }); }
/** Die Eckfarbe enthält den Farbstich des Fotos schon einmal. Aus der Farbe je Stelle bleibt deshalb nur die Abweichung vom Mittel. */
const STICH = [0, 0, 0]; { let n = 0; for (const b of daten.bahnen) for (const f of b.f ?? []) { n++; f.forEach((v, k) => { STICH[k] += v; }); } STICH.forEach((v, k) => { STICH[k] = n ? v / n : 1; }); }

// ---- Strähnen
/** Wie stark das Haar gewellt ist (`gewellt` in `menschkopf.mjs`), 0 = glatt wie bisher. */
const WELLIG = art.gewellt ?? 0;
const aus = [], zaehler = {};
/** Bahn gleichmässig auf `n` Punkte zwischen `s0` und `s1` bringen (Catmull-Rom). */
const teile = (b, n, s0 = 0, s1 = 1) => Array.from({ length: n }, (_, i) => { const x = (s0 + (s1 - s0) * i / (n - 1)) * (b.length - 1), k = Math.min(b.length - 2, Math.floor(x)), t = x - k, q = j => b[Math.min(b.length - 1, Math.max(0, k + j))];
  return [0, 1, 2].map(c => { const [a, d, e, f] = [q(-1)[c], q(0)[c], q(1)[c], q(2)[c]]; return .5 * (2 * d + (e - a) * t + (2 * a - 5 * d + 4 * e - f) * t * t + (3 * d - a - 3 * e + f) * t ** 3); }); });
/**
 * D1236 (`angleichen`): Farbe nach dem Foto der Magd, gemessen gegen die Stirn im selben Bild. Dunkelbraun, am Hinterkopf und Knoten am dunkelsten; Grau nur vorn an Ansatz und Schläfe.
 * `vorn` 0 bis 1, `dunkel` Faktor je Farbe für Karten und dunkle Haare, `grau` für ergraute Haare.
 */
const FEIN = art.angleichen ?? 0, BRAUN = FEIN === 'braun';
/**
 * D1341 (`angleichen: 'braun'`): Haar der Brachgängerin nach ihrem Foto, gegen die Stirn im selben Bild gemessen. Schwarzbraun ohne Grau, am Ansatz etwas heller und wärmer, zur Seite und nach hinten am dunkelsten.
 */
const BRAUNTON = { ansatz: [1.1, .98, .84], tief: [1, .99, .95], hell: +(process.env.BRAUNHELL ?? .95) };
const zoneBraun = p => { const az = Math.abs(azimut(p)), v = hoehe(p) - linie(azimut(p)), vorn = weich(26, 4, v) * weich(112, 88, az), hinten = weich(70, 140, az) * weich(80, 50, hoehe(p)), ohr = weich(58, 78, az) * weich(118, 100, az) * weich(24, 8, v), knoten = weich(.075, .045, lang(sub(p, kn)));
  const hell = BRAUNTON.hell * (1 + .85 * vorn * (1 - ohr)) * (1 + .35 * hinten) * (1 - .2 * knoten), ton = BRAUNTON.tief.map((c, k) => (c + (BRAUNTON.ansatz[k] - c) * vorn) * hell); return { vorn: 0, karte: ton.map(c => c * .55) /* dunkle Fugen zwischen den Partien */, dunkel: ton, grau: ton }; };
const zone = p => { if (BRAUN) return zoneBraun(p); const az = Math.abs(azimut(p)), v = hoehe(p) - linie(azimut(p)), vorn = weich(66, 18, v) * weich(104, 74, az), hinten = weich(70, 140, az) * weich(80, 50, hoehe(p)), ohr = weich(66, 80, az) * weich(118, 100, az) * weich(16, 6, v), knoten = weich(.075, .045, lang(sub(p, kn))), hell = (1 - (art.anliegend ? .5 : 0) * weich(10, 24, az) * weich(66, 48, az) * weich(28, 12, v) /* D1237: im Profil war der Ansatz doppelt so hell wie im Foto */) * (1 - .38 * hinten) * (1 - .14 * ohr) * (1 - .35 * knoten), ton = (a, b) => a.map((c, k) => c + (b[k] - c) * vorn);
  return { vorn, karte: ton([1.1, .98, .82], [.99, 1, 1.03]).map(c => c * hell * .66), dunkel: ton([1.18, .98, .73], [.93, 1, 1.12]).map(c => c * hell * (.66 - .14 * vorn)), grau: [.93, 1, 1.08].map(c => c * (.75 + .43 * vorn) * (art.anliegend ? Math.min(1, hell * 1.02) : 1)) }; };
/**
 * D1237 (`anliegend` in `menschkopf.mjs`): Von vorn stand das Haar über den Ohren 4 bis 9 mm weiter ab als im Foto, gemessen in Pupillenabständen je Höhe über der Augenlinie. `WEG` = Höhe (m), Weg zum Kopf (m).
 * Gestaucht wird die Luft über der Kopfhaut, die untersten 2 mm bleiben: So behalten Karten und Strähnen ihre Reihenfolge. Der Knoten wächst um seine Mitte.
 */
const ANLIEGEND = art.anliegend ?? 0, WEG = [[1.648, 0], [1.6586, .004], [1.6648, .006], [1.671, .0085], [1.6834, .0085], [1.6896, .0078], [1.6958, .0065], [1.7144, .0055], [1.7268, .0045], [1.7455, .001], [1.755, 0]], VOLLER = 1 + .2 * ANLIEGEND;
const weg = y => { for (let i = 1; i < WEG.length; i++) if (y < WEG[i][0]) return y < WEG[0][0] ? 0 : WEG[i - 1][1] + (WEG[i][1] - WEG[i - 1][1]) * (y - WEG[i - 1][0]) / (WEG[i][0] - WEG[i - 1][0]); return 0; };
const lege_an = p => { if (!ANLIEGEND) return p; const k = lang(sub(p, kn)), rund = 1 - weich(.036, .06, k); p = plus(kn, sub(p, kn), 1 + (VOLLER - 1) * rund);
  const a = Math.abs(azimut(p)), s = ANLIEGEND * weg(p[1]) * weich(38, 62, a) * weich(158, 128, a) * weich(.045, .07, k); if (!s) return p; const d = eins(sub(p, MITTE)), h = haut(d), c = lang(sub(p, MITTE)) - h, C = Math.max(.004, huelle(p) - h), u = .002; if (c <= u) return p;
  const D = Math.max(.003, C - s); return plus(MITTE, d, h + (c < C ? u + (c - u) * (D - u) / (C - u) : c - (C - D))); };
const legeFein = (name, p, r, ton, f) => { ton *= p.hell ?? 1; if (!p.wellig) glaette(p); const a = zone(p[Math.floor(.15 * p.length)]), b = zone(p[p.length - 1]), grau = !BRAUN && zufall() < (name === 'Silber' ? .3 + .55 * a.vorn : .04 + .4 * a.vorn), art = grau ? 'grau' : 'dunkel', haarton = (grau ? WEISS : DUNKEL).map(v => v / MITTEL); if (name === 'Silber') ton /= 1.42;
  aus.push({ p: p.map(lege_an).map(runter), r: r * .7, ende: b[art][1] / a[art][1], f: f.map((v, k) => v * STICH[1] / STICH[k] * ton * ECKE[k] * 1.12 * haarton[k] * a[art][k]) }); zaehler[name] = (zaehler[name] ?? 0) + 1; };
const lege = (name, p, r, ton, f) => { if (FEIN) return legeFein(name, p, r, ton, f); if (!p.wellig) for (let j = 1; j < p.length - 1; j++) p[j] = p[j].map((v, c) => .5 * v + .25 * (p[j - 1][c] + p[j + 1][c])); aus.push({ p: p.map(runter), r, f: f.map((v, k) => v * STICH[1] / STICH[k] * ton * ECKE[k] * 1.12 * f.haar[k]) }); zaehler[name] = (zaehler[name] ?? 0) + 1; };
const wahl = (liste, mass) => { let s = 0; const s0 = liste.map(b => s += mass(b)); return () => { const x = zufall() * s; let a = 0, b = s0.length - 1; while (a < b) { const m = a + b >> 1; if (s0[m] < x) a = m + 1; else b = m; } return liste[a]; }; };
const bahnlaenge = b => { let l = 0; for (let i = 1; i < b.p.length; i++) l += lang(sub(b.p[i], b.p[i - 1])); return l; };
/** Farbe an der Stelle `s`; `haar` = Farbe dieses einen Haars gegen das Mittel: In einer ergrauten Karte sind einzelne Haare weiss, die übrigen dunkel. */
const farbe = (b, s, anteil = WEISSANTEIL) => { const f = [...(b.f ? b.f[Math.round(s * (b.f.length - 1))] : [1, 1, 1])], h = b.grau && zufall() < anteil ? WEISS : DUNKEL; f.haar = h.map(v => v / MITTEL); return f; };
/** Helligkeit je Haar: Die meisten liegen dicht beieinander, wenige sind deutlich heller oder dunkler. */
const tonwert = () => MITTEL * (BRAUN ? Math.max(.3, 1 + .42 * glocke() + (zufall() < .1 ? .7 : 0)) /* im Foto liegen helle Haare beim Zweifachen des Mittels */ : Math.max(.35, 1 + .38 * glocke() + (zufall() < .08 ? .5 : 0)));
/**
 * D1234 (`gewellt`): Im Foto der Magd schwingt jedes Haar für sich, rund 4 bis 6 cm je Welle, ein Drittel enger gelockt mit dichteren Punkten, und wenige Millimeter weit, die Haare kreuzen sich. Nachbarn einer Karte teilen
 * dazu eine längere, flache Welle. Beides läuft nach Weglänge, `q` = quer zur Bahn, `d` = vom Kopf weg. Erst nach dem Glätten aufgelegt, sonst schluckte es die Wellen.
 */
const ABSTAND = art.abstand ?? .0067; // D1354: Der grössere Kopf der Schmiedin braucht weitere Punkte, sonst läge sie über 350.000 Dreiecken.
/** Schwung einer ganzen Haarpartie, je Bahn einmal gelost: Karte und Strähnen machen ihn gemeinsam (D1235). Nachbarn liegen nahe beieinander, sonst klafften die Karten auseinander. */
const schwung = b => b.schwung ??= (() => { const az = azimut(b.p[0]); return { phase: 2.4 * Math.sin(az * .1) + 1.7 * Math.sin(az * .043 + 1) + um(.7), lam: .052 + .022 * zufall(), weit: WELLIG * (BRAUN ? 1.35 : 1) * (.0024 + .0016 * zufall()) }; })();
const gruppe = (sw, l, wurzel) => { const an = weich(0, wurzel, l), x = l / sw.lam, w = sw.phase + 6.28 * x + 1.3 * Math.sin(2.7 * x + 1.9 * sw.phase); /* ungleich lang und ungleich hoch, sonst wirkt es wie mit dem Kreppeisen gemacht */ return [an * sw.weit * (.62 + .38 * Math.sin(3.7 * x + 2.3 * sw.phase)) * Math.sin(w), an * .22 * sw.weit * (1 + Math.cos(w))]; };
const welle = (p, quer, ab, { sw, ab0 = 0, eng = false, stark = 1, wurzel = .012, mit = .6 + .5 * zufall() } = {}) => {
  const lam = eng ? .025 + .011 * zufall() : .036 + .02 * zufall(), a = WELLIG * stark * (eng ? .0012 + .0014 * zufall() : .0007 + .0024 * zufall() ** 1.3), f1 = 6.28 * zufall(), f2 = 6.28 * zufall(), hoch1 = .25 + .5 * zufall(); let l = 0;
  const aus = p.map((o, j) => { if (j) l += lang(sub(o, p[j - 1])); const an = weich(0, wurzel, l), q = eins(quer(j)), d = eins(ab(o)), w = 6.28 * l / lam, [g, h] = sw ? gruppe(sw, ab0 + l, .02).map((v, c) => c ? v : v * mit) : [0, 0]; return plus(plus(o, q, an * a * Math.sin(f1 + w) + g), d, an * a * hoch1 * (1 + Math.sin(f2 + .83 * w)) + h); });
  aus.wellig = true; return aus; };
const glaette = p => { for (let j = 1; j < p.length - 1; j++) p[j] = p[j].map((v, c) => .5 * v + .25 * (p[j - 1][c] + p[j + 1][c])); return p; };
/** Eine Strähne in der Karte `b`: seitlich versetzt, wandert leicht zur Nachbarin, liegt knapp über der Hülle. */
/** D1341: Im Foto reichen die Partien vom 0,3- bis zum 2,2-fachen des Mittels, mit hellen Rücken und dunklen Fugen. Je Bahn einmal gelost, die Karte darunter macht mit. */
const licht = b => b.licht ??= BRAUN ? Math.exp(1.15 * glocke() - .17) : 1;
const inKarte = (b, n, s0, s1, { heb = .0007, breit = 1.15, quer = .5, drauf = true, ab = 0, form, mitte = 0, stark = 1, locken = .34 } = {}) => {
  const eng = WELLIG && zufall() < locken; if (WELLIG) n = Math.max(6, Math.min(eng ? 27 : 21, Math.round(bahnlaenge(b) * (s1 - s0) / (eng ? .0053 : ABSTAND)) + 1));
  const z0 = um(1), c0 = mitte + breit * (BRAUN ? Math.sign(z0) * Math.abs(z0) ** 1.7 : z0), c1 = c0 + um(BRAUN ? .6 * quer : quer), hell = BRAUN && !form ? licht(b) * (1.3 - .85 * Math.min(1, Math.abs(c0)) ** 2) : 1, ph = 6.28 * zufall(), wl = 3 + 5 * zufall(), wh = .0003 + .0007 * zufall() ** 2, h0 = heb * zufall() ** 1.3, p = teile(b.p, n, s0, s1), q = teile(b.q, n, s0, s1);
  const fertig = p.map((o, j) => { const u = j / (n - 1), s = s0 + (s1 - s0) * u, h = b.h[Math.round(s * (b.h.length - 1))], x = plus(o, eins(q[j]), h * (c0 + (c1 - c0) * u) + wh * Math.sin(ph + wl * u)), d = form ? eins(sub(x, form)) : eins(sub(x, MITTE)); let r = 0;
    if (drauf && lang(sub(x, kn)) > .046) { const dick = huelle(x) - lang(sub(x, MITTE)); if (dick > 0 && dick < .009) r = dick; }
    return plus(x, d, r + h0 + wh * .6 * Math.cos(ph + wl * u) + ab * u ** 1.6); });
  const aus = WELLIG ? welle(glaette(fertig), j => q[j], o => sub(o, form ?? MITTE), { sw: form ? null : schwung(b), ab0: s0 * bahnlaenge(b), eng, stark }) : fertig; aus.hell = hell; return aus;
};
/** So viele Strähnenpunkte sollen in 5 Grad um eine Stelle des Oberkopfs liegen, je Figur (`dicht` in `menschkopf.mjs`, 0 = nicht auffüllen). */
const SOLL = art.dicht ?? 0;
const art_ = n => daten.bahnen.filter(b => b.art === n), zug = art_('Zug').filter(b => b.p.length > 5), ansatz = art_('Ansatz'), alle = [...zug, ...ansatz];
const DICHTE = +(process.env.DICHTE ?? 1), mal = (n, tu) => { for (let i = 0; i < n * DICHTE; i++) tu(i); };
// Deckhaar: folgt den Karten bis in den Knoten, beginnt und endet an verschiedenen Stellen.
/** D1233: Zahl der grauen Strähnen (`silber` in `menschkopf.mjs`). Im Foto der Magd ist das Grau gebündelt: helle Züge von Stirn und Schläfe nach hinten, dazwischen dunkles Haar. */
const SILBER = art.silber ?? 0, JE = WELLIG ? 36 : 40;
const wz = wahl(zug, b => bahnlaenge(b) * b.h[2]); mal(4200 - SILBER * JE - (art.auslauf ? 520 : 0) - (WELLIG ? 1000 : 0) - (FEIN ? 510 : 0), i => { const b = wz(), s0 = .5 * zufall() ** 1.4, s1 = Math.min(1, s0 + .45 + .5 * zufall()); lege('Deckhaar', inKarte(b, 13, s0, s1, { heb: i % 9 ? .0008 : .0022 }), .00008 + .00005 * zufall(), tonwert() * .9 * b.ton / .74, farbe(b, s0)); });
// Graue Strähnen: Haare einer Bahn bleiben schmal beieinander und liegen obenauf. Sie ersetzen Deckhaar, die Zahl der Dreiecke bleibt gleich.
if (SILBER) { const vorn = zug.filter(b => { const az = Math.abs(azimut(b.p[0])); return az > 8 && az < 82 && hoehe(b.p[0]) - linie(azimut(b.p[0])) < 16; }).sort((a, b) => azimut(a.p[0]) - azimut(b.p[0]));
  for (let k = 0; k < SILBER; k++) { const b = vorn[Math.min(vorn.length - 1, Math.floor((k + .15 + .7 * zufall()) / SILBER * vorn.length))], mitte = um(.6), eng = WELLIG ? .2 + .75 * zufall() : .16 + .3 * zufall(), viele = WELLIG ? Math.round(JE * (.35 + 1.3 * zufall())) : JE, weiss = .72 + .26 * zufall(), ende = .5 + .5 * zufall();
    mal(viele, () => { const s0 = .22 * zufall() ** 1.5, s1 = Math.min(1, s0 + ende * (.7 + .3 * zufall())); lege('Silber', inKarte(b, 13, s0, s1, { heb: .0016, breit: eng, quer: WELLIG ? .7 : .22, mitte, locken: .5 }), .00008 + .00005 * zufall(), tonwert() * 1.42, farbe({ f: b.f, grau: true }, s0, WELLIG ? weiss * (.6 + .4 * zufall()) : weiss)); }); } }
// Seitlich hinter dem Ohr und im Nacken laufen die Bahnen kurz, nach Länge gelost kamen dort kaum Strähnen an.
{ const tief = zug.filter(b => Math.abs(azimut(b.p[0])) > 100 && hoehe(b.p[0]) < 22), wt = wahl(tief, b => b.h[2]); mal(WELLIG ? 1200 : 1300, () => { const b = wt(), s0 = .3 * zufall() ** 1.5; lege('Hinterohr', inKarte(b, 11, s0, Math.min(1, s0 + .5 + .4 * zufall()), { heb: .0016, breit: 1.6, quer: 1 }), .00007 + .00005 * zufall(), tonwert() * .9 * b.ton / .74, farbe(b, s0)); }); }
// Ansatz: kurze, dünne Haare beginnen verstreut vor der Haarlinie und laufen in die nächste Bahn ein. Über dem Ohr und an der Schläfe dichter.
/** Ort `v` Grad hinter (negativ: vor) der Haarlinie. Mit `auslauf` quer zu ihr gemessen: Vor dem Ohr fällt sie fast senkrecht, nur in der Höhe gestreut stand die Kotelette als scharfer Keil auf der Haut (D1233). */
const vorLinie = (az, v) => { if (!art.auslauf || Math.abs(az) > 100) return [az, linie(az) + v]; const st = (linie(az + 1) - linie(az - 1)) / 2, l = Math.hypot(st, 1); return [az - v * st / l, linie(az) + v / l]; };
const wurzeln = alle.map(b => ({ b, az: azimut(b.p[0]), el: hoehe(b.p[0]) })); mal(WELLIG ? 3400 : 4200, i => {
  const az = i % 5 < 3 ? (i % 2 ? 1 : -1) * (56 + 104 * zufall() ** 1.15) : um(170), vor = 4.2 * zufall() ** 1.7 * (Math.abs(az) > 112 ? 1.3 : 1), [az1, el] = vorLinie(az, 2.5 * zufall() - vor), nah = wurzeln.filter(w => Math.abs(w.az - az1) < 9 && Math.abs(w.el - el) < 9); if (!nah.length) return; const { b } = nah[Math.floor(zufall() * nah.length)], d0 = richtung(az1, el), w = plus(MITTE, d0, haut(d0) + .0003), l = .018 + .04 * zufall(), s1 = Math.min(.8, l / bahnlaenge(b)), n = 8, p = teile(b.p, n, 0, s1), v = sub(w, p[0]), hub = .0006 + .0014 * zufall(), dreh = um(.006);
  const kurz = p.map((o, j) => { const u = j / (n - 1), x = plus(plus(o, v, 1 - .6 * weich(0, 1, u)), eins(b.q[0]), dreh * u * u), d = eins(sub(x, MITTE)), boden = haut(d) + .0003 + hub * weich(0, .5, u), dach = huelle(x), frei = Math.max(boden, dach && dach - haut(d) < .012 ? haut(d) + (dach - haut(d) + .0004) * weich(.05, .6, u) : boden); return plus(MITTE, d, frei); }); lege('Ansatz', WELLIG ? welle(glaette(kurz), () => b.q[0], o => sub(o, MITTE), { sw: schwung(b), wurzel: .012 }) : kurz, .00005 + .00004 * zufall(), tonwert() * .95, farbe(b, 0)); });
// Schläfenecke: Vorn läuft das Haar über den Kopf, seitlich über das Ohr, dazwischen blieb ein Loch mit Blick auf Haut und Kappe. Dort laufen Strähnen zwischen der nächsten Bahn darüber und der nächsten darunter (D1233).
if (art.auslauf) mal(620, i => { const seite = i % 2 ? 1 : -1, az = seite * (37 + 27 * zufall()), [az1, el] = vorLinie(az, -1.5 + 15 * zufall() ** 1.3), d0 = richtung(az1, el), nah = (wo) => wurzeln.filter(w => w.b.art === 'Zug' && w.az * seite > 0 && wo(w)).map(w => ({ w, m: Math.hypot((w.az - az1) * .8, w.el - el) + 3 * zufall() })).sort((a, b) => a.m - b.m)[0];
  const A = nah(w => Math.abs(w.az) < Math.abs(az1)), B = nah(w => Math.abs(w.az) >= Math.abs(az1)); if (!A || !B) return; const t = A.m / (A.m + B.m), n = 11, l = .035 + .055 * zufall(), pa = teile(A.w.b.p, n, 0, Math.min(1, l / bahnlaenge(A.w.b))), pb = teile(B.w.b.p, n, 0, Math.min(1, l / bahnlaenge(B.w.b))), w = plus(MITTE, d0, haut(d0) + .0003), v = sub(w, pa[0].map((x, c) => x + (pb[0][c] - x) * t)), hub = .0008 + .0028 * zufall(), dreh = um(.004);
  const ecke = pa.map((o, j) => { const u = j / (n - 1), x = plus(plus(o.map((q, c) => q + (pb[j][c] - q) * t), v, 1 - .5 * weich(0, 1, u)), eins(A.w.b.q[0]), dreh * u * u), d = eins(sub(x, MITTE)), dach = huelle(x), luft = dach ? Math.min(.007, Math.max(0, dach - haut(d))) : 0; return plus(MITTE, d, haut(d) + .0003 + Math.max(hub, luft + .0003) * weich(0, .45, u)); }); lege('Ecke', WELLIG ? welle(glaette(ecke), () => A.w.b.q[0], o => sub(o, MITTE), { sw: schwung(A.w.b), wurzel: .012 }) : ecke, .00006 + .00005 * zufall(), tonwert() * .95, farbe({ f: A.w.b.f, grau: true }, 0, .35)); });
// Lücke zwischen zwei Bahnen am Umriss (D1236): Über der linken Schläfe der Magd laufen auf 17 Grad keine Karten, von vorn stand dort eine Kerbe. Durchgehende Haare zwischen der letzten Bahn davor und der ersten danach schliessen sie.
const LUECKEN = [], polar = p => Math.atan2(p[0], p[1] - MITTE[1] - .012) / G;
if (FEIN) { const quer = zug.map(b => ({ b, q: b.p.reduce((a, p) => Math.abs(p[2] - .01) < Math.abs(a[2] - .01) ? p : a) })).filter(w => Math.abs(w.q[2] - .01) < .02).map(w => ({ b: w.b, a: polar(w.q) })).sort((x, y) => x.a - y.a);
  for (let k = 1; k < quer.length; k++) { const u = quer[k - 1].a, v = quer[k].a; if (v - u < 14 || Math.max(Math.abs(u), Math.abs(v)) > 72) continue; const A = quer.filter(w => w.a <= u && w.a > u - 6), B = quer.filter(w => w.a >= v && w.a < v + 6); console.log('Lücke am Umriss', u.toFixed(0), 'bis', v.toFixed(0), 'Grad');
    LUECKEN.push([u, v]); mal(Math.round(21 * (v - u)), () => { const a = A[Math.floor(zufall() * A.length)].b, b = B[Math.floor(zufall() * B.length)].b, x = zufall(), s0 = .3 * zufall() ** 1.4, s1 = Math.min(1, s0 + .5 + .45 * zufall()), n = Math.max(8, Math.min(21, Math.round(bahnlaenge(a) * (s1 - s0) / ABSTAND) + 1)), pa = teile(a.p, n, s0, s1), pb = teile(b.p, n, s0, s1), hub = .0012 * zufall();
      // Auf der Sehne läge das Haar unter der Wölbung: Der Abstand vom Kopfmittelpunkt wird für sich gemischt.
      const p = pa.map((o, j) => { const m = o.map((c, i) => c + (pb[j][i] - c) * x), w = lang(sub(o, MITTE)) * (1 - x) + lang(sub(pb[j], MITTE)) * x, d = eins(sub(m, MITTE)); return lang(sub(m, kn)) < .046 ? m : plus(MITTE, d, Math.max(w, haut(d) + .002) + hub); });
      lege('Umriss', welle(glaette(p), () => a.q[0], o => sub(o, MITTE), { sw: schwung(x < .5 ? a : b), ab0: s0 * bahnlaenge(a) }), .00008 + .00005 * zufall(), tonwert() * .9 * (a.ton ?? .74) / .74, farbe(x < .5 ? a : b, s0)); }); } }
// Über dem Ohr: Haare aus der Schläfe hängen verschieden weit durch und liegen auf dem Ohr auf, wenige tief, die meisten knapp. Sonst endet das Haar dort wie mit dem Lineal.
const seitlich = wurzeln.filter(w => Math.abs(w.az) > 48 && Math.abs(w.az) < 84 && w.el - linie(w.az) < 13 && bahnlaenge(w.b) > .06); mal(620, i => { const { b } = seitlich[Math.floor(zufall() * seitlich.length)], s1 = Math.min(1, .09 / bahnlaenge(b) + .3 * zufall()), tief = .013 * zufall() ** 1.8, p = inKarte(b, 13, .04 * zufall(), s1, { heb: .0012, quer: .8 });
  lege('Ohr', p.map((o, j) => { const u = j / 12, x = plus(o, [0, -1, 0], tief * Math.sin(3.1416 * u ** .8)), d = eins(sub(x, MITTE)); return plus(MITTE, d, Math.max(lang(sub(x, MITTE)), haut(d) + .0008)); }), .00005 + .00005 * zufall(), tonwert(), farbe(b, .2)); });
// Knoten: gewickelte Strähnen, einige lösen sich am Ende.
const wickel = art_('Knoten'); mal(WELLIG ? 760 : 1100, i => { const b = wickel[i % wickel.length], s0 = .3 * zufall(), los = i % 14 === 0; lege('Knoten', inKarte(b, 12, s0, Math.min(1, s0 + .6 + .3 * zufall()), { heb: .0014, breit: 1.3, quer: .9, drauf: false, form: kn, stark: .55, ab: los ? .004 + .010 * zufall() : 0 }), .00008 + .00005 * zufall(), tonwert() * .85, farbe(b, .5)); });
// Lose Locken und Nacken: jede Karte wird zu einem Büschel einzelner Haare, das zur Spitze auseinandergeht.
for (const b of art_('Locken')) mal(9, () => lege('Locken', inKarte(b, 14, .05 * zufall(), .6 + .4 * zufall(), { heb: .002, breit: 1.2, quer: 1.6, drauf: false, ab: um(.004) }), .00006 + .00004 * zufall(), tonwert(), farbe(b, .3)));
for (const b of art_('Nacken')) mal(WELLIG ? 19 : 24, () => lege('Nacken', inKarte(b, 7, .1 * zufall(), .55 + .45 * zufall(), { heb: .0012, breit: 1.5, quer: 1.2, drauf: false }), .00005 + .00004 * zufall(), tonwert() * .9, farbe(b, .3)));
// Abstehendes Haar: hebt sich flach aus dem Deckhaar und bricht den Umriss.
// Ergrautes Haar ist gröber und störrischer: Dort steht mehr ab, und jedes zweite abstehende Haar ist grau (Foto der Magd).
const GRAU = art.grau ?? 0, WILD = GRAU ? 1 : 0, W = art.wild ?? 1, HUB = Math.min(1.35, W); if (WELLIG) mal((BRAUN ? 430 : 1450) * W, i => { // Abgebrochene und kurze Haare: biegen sich als Bogen oder Häkchen aus der Frisur, statt ihr zu folgen.
  const b = wz(), s = .02 + .85 * zufall() ** 1.2, x0 = teile(b.p, 3, s, Math.min(1, s + .04)), t0 = eins(sub(x0[2], x0[0])), q0 = eins(b.q[Math.round(s * (b.q.length - 1))]), h = b.h[2], n = W > 1 ? 10 : 13 /* bleibt so unter 350.000 Dreiecken (D1402) */, l = (.022 + .045 * zufall() ** 1.3) * (W > 1 ? 1.25 : 1); let o = plus(x0[0], q0, um(h)), a = eins(sub(o, MITTE)); const dach = huelle(o); o = plus(MITTE, a, Math.max(lang(sub(o, MITTE)), dach + .0002));
  let t = eins(plus(plus(t0, a, .15 + .65 * zufall() ** 1.5), q0, um(.8))); const achse = eins(plus(plus(q0, a, um(1.4)), t0, um(.5))), rund = (zufall() < .5 ? -1 : 1) * (.9 + 3.2 * zufall() ** 1.3) / (n - 1), zieh = .5 + .5 * zufall(), p = [o];
  for (let j = 1; j < n; j++) { const k = kreuz(achse, t), w = rund * (zieh + (1 - zieh) * 2 * j / n); t = eins(plus(t.map(v => v * Math.cos(w)), k, Math.sin(w))); o = plus(o, t, l / (n - 1)); const d = eins(sub(o, MITTE)), boden = (huelle(o) || haut(d)) + .0002; if (lang(sub(o, kn)) > .046) { const e = lang(sub(o, MITTE)) - boden; o = plus(MITTE, d, boden + (e > 0 ? .017 * HUB * Math.tanh(e / (.017 * HUB)) : 0)); } p.push(o); }
  p.wellig = true; lege('Flug', p, .00004 + .00003 * zufall(), tonwert() * 1.1, farbe({ f: b.f, grau: true }, s, .5)); });
else mal(560 + 640 * WILD, i => { const b = wz(), s0 = .02 + .7 * zufall(), l = .03 + .08 * zufall() ** 1.5, s1 = Math.min(1, s0 + l / bahnlaenge(b)); lege('Flug', inKarte(b, 10, s0, s1, { heb: .001, quer: 2.5, ab: .0015 + (.009 + .009 * WILD) * zufall() ** 2.2 }), .00005 + .00003 * zufall(), tonwert() * 1.1, farbe(WILD ? { f: b.f, grau: true } : b, s0, .5)); });
// D1341 (`zipfel`): Im Foto der Brachgängerin rollen sich seitlich und am Oberkopf kleine Büschel aus dem zurückgekämmten Haar nach aussen. Haare eines Büschels teilen Wurzel, Bogen und Richtung und gehen zur Spitze auseinander.
const ZIPFEL = art.zipfel ?? 0; for (let z = 0; z < ZIPFEL; z++) { const seite = z % 2 ? 1 : -1, oben = z % 5 === 0, nah = zug.filter(b => b.p.some(p => { const a = azimut(p) * seite, h = hoehe(p); return oben ? h > 58 && a > 0 : a > 62 && a < 122 && h > linie(azimut(p)) + 5 && h < 58; })); if (!nah.length) continue;
  const b = nah[Math.floor(zufall() * nah.length)], orte = b.p.map((p, j) => [p, j]).filter(([p]) => { const a = azimut(p) * seite, h = hoehe(p); return oben ? h > 58 && a > 0 : a > 62 && a < 122 && h > linie(azimut(p)) + 5 && h < 58; }), [, j0] = orte[Math.floor(zufall() * orte.length)], s = Math.min(.93, j0 / (b.p.length - 1));
  const x0 = teile(b.p, 3, s, Math.min(1, s + .05)), t0 = eins(sub(x0[2], x0[0])), q0 = eins(b.q[Math.round(s * (b.q.length - 1))]), viele = 9 + Math.floor(10 * zufall()), l0 = .02 + .018 * zufall(), dreh0 = (zufall() < .5 ? -1 : 1) * (1.2 + 1.3 * zufall()), auf0 = .16 + .28 * zufall(), kipp = um(.4), breit = .0012 + .0014 * zufall(), hell = tonwert() * 1.05;
  mal(viele, () => { let o = plus(plus(x0[0], q0, um(breit)), t0, um(.004)), a = eins(sub(o, MITTE)); o = plus(MITTE, a, Math.max(lang(sub(o, MITTE)), huelle(o) - .0008)); let t = eins(plus(plus(t0, a, auf0 * (.7 + .6 * zufall())), q0, kipp + um(.08))); const n = 12, l = l0 * (.6 + .55 * zufall()), achse = eins(plus(plus(q0, a, kipp), t0, um(.1))), rund = dreh0 * (.85 + .3 * zufall()) / (n - 1), p = [o];
    for (let j = 1; j < n; j++) { const w = rund * (.35 + 1.3 * j / n), k = kreuz(achse, t); t = eins(plus(t.map(v => v * Math.cos(w)), k, Math.sin(w))); o = plus(o, t, l / (n - 1)); const d = eins(sub(o, MITTE)), boden = (huelle(o) || haut(d)) + .0002, e = lang(sub(o, MITTE)) - boden; if (lang(sub(o, kn)) > .046) o = plus(MITTE, d, boden + (e > 0 ? .012 * Math.tanh(e / .012) : 0)); p.push(o); }
    p.wellig = true; lege('Zipfel', p, .00006 + .00004 * zufall(), hell * (.75 + .5 * zufall()), farbe(b, s)); }); }
// Feine lose Haare an Schläfe, Ohr und Hals: hängen, folgen der Haut mit etwas Luft und schwingen aus. Im Foto stehen sie einzeln, nicht als Locke.
mal((90 + 150 * WILD) * W, i => { const seite = i % 2 ? 1 : -1, az = seite * (98 + 60 * zufall()), d0 = richtung(az, linie(az) + 1 + 4 * zufall()), w = plus(MITTE, d0, haut(d0) + .001), a = eins([d0[0], 0, d0[2]]), t = [a[2], 0, -a[0]], l = .025 + .06 * zufall(), ph = 6.28 * zufall(), wl = 2 + 4 * zufall(), wh = .001 + .003 * zufall(), sch = um(.014), ab = .002 + .007 * zufall();
  lege('Lose', Array.from({ length: 12 }, (_, j) => { const u = j / 11; let p = plus(plus(plus(w, [0, -1, 0], l * u), a, ab * Math.sin(1.57 * u) + wh * u * Math.cos(ph + wl * u)), t, sch * u * u + wh * u * Math.sin(ph + wl * u)); const d = eins(sub(p, MITTE)), f = haut(d) + .0015 - lang(sub(p, MITTE)); if (f > 0 && p[1] > 1.56) p = plus(p, d, f); return p; }), .00005 + .00003 * zufall(), tonwert() * 1.1, farbe({ grau: zufall() < art.grau }, 0)); });

// Dünne Stellen: Wo kaum Bahnen laufen, deckten bisher die Einzelhaar-Karten, die gleich ausgeblendet werden. Dort laufen Strähnen entlang dieser Karten (D1232, Kerbe über der Schläfe der Magd).
if (SOLL) { const netz = aus.flatMap(a => a.p).map(p => eins(sub(hoch(p), MITTE))), COS = Math.cos(5 * Math.PI / 180), nahe = d => netz.reduce((s, e) => s + (e[0] * d[0] + e[1] * d[1] + e[2] * d[2] > COS), 0);
  for (const b of [...art_('Flaum').filter(b => !art.auslauf || b.p.length > 7) /* kurze krause Karten gäben Schlaufen (D1233) */, ...zug]) { const m = b.p[b.p.length >> 1], az = azimut(m), el = hoehe(m); if (el < 25 || el > 65 || el - linie(az) < 6) continue; const n = nahe(eins(sub(m, MITTE))), fehlt = Math.max(0, SOLL - n) / SOLL;
    if (fehlt) mal(Math.round(26 * fehlt), () => { const s0 = .3 * zufall(); lege('Lücke', inKarte(b, 11, s0, Math.min(1, s0 + .6 + .3 * zufall()), { heb: .0008, breit: 1.8, quer: 1.2 }), .00008 + .00005 * zufall(), tonwert() * .9 * (b.ton ?? .74) / .74, farbe(b, s0)); }); } }

// ---- Karten, die den Strähnen weichen: Einzelhaare auf Karten (Muster 5 und 6) ganz, um das Ohr laufen die übrigen zur Haarlinie aus. Ein Byte je Ecke des Haarnetzes.
/** Lage jeder Ecke auf ihrer Karte, 0 = Anfang, 1 = Ende: Karten sind zusammenhängende Stücke des Netzes, ihr Bild läuft längs. */
const LAGE = (() => { const n = P.getCount(), uv = haar.getAttribute('TEXCOORD_0'), e = Array.from({ length: n }, (_, i) => i), f = i => { while (e[i] !== i) i = e[i] = e[e[i]]; return i; }; for (let i = 0; i < J.length; i += 3) { e[f(J[i])] = f(J[i + 1]); e[f(J[i + 1])] = f(J[i + 2]); }
  const lo = {}, hi = {}, v = Array.from({ length: n }, (_, i) => uv.getElement(i, [])[1]); v.forEach((x, i) => { const k = f(i); lo[k] = Math.min(lo[k] ?? 9, x); hi[k] = Math.max(hi[k] ?? -9, x); }); return v.map((x, i) => { const k = f(i); return { s: (x - lo[k]) / Math.max(1e-6, hi[k] - lo[k]), k }; }); })();
/** D1233: An Stirn und Schläfe setzt jede Karte erst allmählich ein und läuft aus, je Karte verschieden weit. Sonst stehen ihre breiten Anfänge als helle Ecken im Haar. */
const auslauf = (i, az, el) => { if (!art.auslauf) return 1; const { s, k } = LAGE[i], ort = weich(104, 88, Math.abs(az)) * weich(34, 20, el - linie(az)), lang = .14 + .14 * ((k * .618034) % 1); return 1 - ort * (1 - weich(.04, lang, s)); };
const U = haar.getAttribute('TEXCOORD_0'), DECK = Uint8Array.from({ length: P.getCount() }, (_, i) => { const u = U.getElement(i, [])[0] * 8, p = P.getElement(i, []), az = azimut(p), a = Math.abs(az); if (u > 5 && u < 7) return 0; if (lang(sub(p, kn)) < .045) return 255; const ohr = weich(52, 66, a) * weich(178, 166, a); return Math.round(255 * (1 - ohr * (1 - weich(.5, 8, hoehe(p) - linie(az)))) * auslauf(i, az, hoehe(p))); });

/** D1236: Die Karten neben einer Lücke am Umriss rücken bis 4,5 mm hinein, am Rand am weitesten. Ihre Breite allein reicht nicht darüber. */
const hinein = b => b.hinein ??= (() => { const q = b.p.reduce((a, p) => Math.abs(p[2] - .01) < Math.abs(a[2] - .01) ? p : a), a = polar(q); if (Math.abs(q[2] - .01) > .02) return 0; for (const [u, v] of LUECKEN) { if (a <= u + .01 && a > u - 9) return .0045 * (1 - (u - a) / 9); if (a >= v - .01 && a < v + 9) return -.0045 * (1 - (a - v) / 9); } return 0; })();

// ---- Karten mitwellen (D1235): Unter gewellten Strähnen lagen glatte Karten, aus der Ferne sah man vor allem sie. Je Ecke drei Bytes Versatz, hinter der Deckung.
/** Mit Farbkarte in Zehntelmillimetern: Das angelegte Seitenhaar rückt bis 12 mm (D1237). */
const BAHN = [], SCHRITT = FEIN ? 1 / 10000 : 1 / 20000, VERSATZ = WELLIG ? new Int8Array(3 * P.getCount()) : null;
if (VERSATZ) { const fach = new Map(), key = p => p.map(v => Math.round(v / .004)).join(); daten.bahnen.forEach(b => { if (!['Zug', 'Ansatz', 'Flaum', 'Nacken', 'Locken'].includes(b.art)) return; let l = 0; b.p.forEach((o, j) => { if (j) l += lang(sub(o, b.p[j - 1])); for (const v of [-1, 1]) { const x = plus(o, b.q[j], v * b.h[j]), k = key(x); if (!fach.has(k)) fach.set(k, []); fach.get(k).push({ x, b, j, l }); } }); });
  let ohne = 0; for (let i = 0; i < P.getCount(); i++) {  const p = P.getElement(i, []); let best = null, m = .0006; for (let a = -1; a <= 1; a++) for (let c = -1; c <= 1; c++) for (let e = -1; e <= 1; e++) for (const f of fach.get([p[0] / .004 + a, p[1] / .004 + c, p[2] / .004 + e].map(Math.round).join()) ?? []) { const d = lang(sub(f.x, p)); if (d < m) { m = d; best = f; } }
    if (!best) { ohne++; if (ANLIEGEND) lege_an(p).forEach((z, c) => { VERSATZ[3 * i + c] = Math.max(-127, Math.min(127, Math.round((z - p[c]) / SCHRITT))); }); continue; } BAHN[i] = best.b; const nah = weich(.046, .062, lang(sub(p, kn))), [g, h] = gruppe(schwung(best.b), best.l, .02), v = plus(best.b.q[best.j].map(x => x * g * nah), eins(sub(p, MITTE)), h * nah); const rein = FEIN && hinein(best.b); if (rein) { const l = Math.hypot(p[0], p[1] - MITTE[1] - .012), w = rein * nah * weich(0, .03, best.l); v[0] += w * (p[1] - MITTE[1] - .012) / l; v[1] -= w * p[0] / l; } if (ANLIEGEND) { const z = lege_an(plus(p, v)); for (let c = 0; c < 3; c++) v[c] = z[c] - p[c]; } for (let c = 0; c < 3; c++) VERSATZ[3 * i + c] = Math.max(-127, Math.min(127, Math.round(v[c] / SCHRITT))); }
  console.log('Karten gewellt', P.getCount() - ohne, 'von', P.getCount(), 'Ecken'); }

/** D1236: Farbfaktor je Ecke, 100 = unverändert. Karten und Strähnen folgen derselben Farbkarte. */
const TON = FEIN && VERSATZ ? new Uint8Array(3 * P.getCount()) : null; if (TON) for (let i = 0; i < P.getCount(); i++) zone(P.getElement(i, [])).karte.forEach((v, c) => { TON[3 * i + c] = Math.min(255, Math.round(100 * v * (BAHN[i] ? Math.sqrt(licht(BAHN[i])) : 1))); });

// ---- Mischen: Ein Anfangsstück der Liste ist immer eine gleichmässige Stichprobe, aus der Ferne zeichnet das Spiel nur dieses.
for (let i = aus.length - 1; i > 0; i--) { const j = Math.floor(zufall() * (i + 1)); [aus[i], aus[j]] = [aus[j], aus[i]]; }
const punkte = aus.reduce((s, a) => s + a.p.length, 0), min = [9, 9, 9], max = [-9, -9, -9]; for (const { p } of aus) for (const x of p) for (let c = 0; c < 3; c++) { min[c] = Math.min(min[c], x[c]); max[c] = Math.max(max[c], x[c]); }
const mass = Math.max(...max.map((v, c) => v - min[c])), puffer = Buffer.alloc(24 + aus.length * 6 + punkte * 6 + DECK.length + (VERSATZ?.length ?? 0) + (TON?.length ?? 0)); puffer.writeUInt32LE(aus.length, 0); puffer.writeUInt32LE(punkte, 4); min.forEach((v, c) => puffer.writeFloatLE(v, 8 + 4 * c)); puffer.writeFloatLE(mass, 20);
let o = 24; for (const { p, r, f, ende } of aus) { puffer[o++] = p.length; puffer[o++] = Math.min(255, Math.round(r * 1e6)); for (const v of f) puffer[o++] = Math.min(255, Math.max(1, Math.round(255 * Math.sqrt(v)))); puffer[o++] = ende ? Math.min(255, Math.max(1, Math.round(100 * ende))) : 0; }
for (const { p } of aus) for (const x of p) for (let c = 0; c < 3; c++) { puffer.writeUInt16LE(Math.round((x[c] - min[c]) / mass * 65535), o); o += 2; }
puffer.set(DECK, o); if (VERSATZ) puffer.set(new Uint8Array(VERSATZ.buffer), o + DECK.length); if (TON) puffer.set(TON, o + 4 * DECK.length); writeFileSync(ziel, puffer); console.log(`${ziel}: ${aus.length} Strähnen, ${punkte} Punkte, ${2 * (punkte - aus.length)} Dreiecke, ${(puffer.length / 1024).toFixed(0)} KB, Bildmittel ${MITTEL.toFixed(3)}`, zaehler, 'dunkel', DUNKEL.map(v => +v.toFixed(3)), 'weiss', WEISS.map(v => +v.toFixed(3)), 'Box', min.map(v => +v.toFixed(3)), max.map(v => +v.toFixed(3)));
