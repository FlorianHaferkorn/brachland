/**
 * D1353: Vollbart aus Haarkarten nach dem Vorlagenfoto (`FIGUR.vollbart`). Wo Bart wächst, wie dicht, wie hell und in welche Richtung sagt das Bild über die gelösten Kameras; unter dem Kiefer und
 * hinten sieht kein Foto hin, dort gelten Vorgaben. Jede Karte wurzelt auf der Haut und übernimmt deren Weg beim Sprechen: Ohne das bliebe der Bart stehen, während sich das Kinn senkt.
 */
import { readFileSync } from 'node:fs';
import { lies } from './haarfoto.mjs';
import { FELDER } from './haarbau.mjs';
import { raster } from './kleidbau.mjs';
const klemme = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), weich = (a, b, v) => { const t = klemme((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], eins = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); }, plus = (a, b, t = 1) => a.map((v, k) => v + b[k] * t), sub = (a, b) => a.map((v, k) => v - b[k]), kreuz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const auf = (n, v) => plus(v, n, -dot(n, v));
/** Vorgaben. `lang` und `stand` in Metern je [Oberlippe, Wange und Kotelette, Kinn, Kehle]; `lagen` = [Karten, Höhe 0–1, Helligkeit, Felder im Strähnenbild, halbe Breite m]. `farbe` = Anteil des Fotos (Exponent), `ton` = Helligkeit des Mittels, `kuehl` = Farbton gegen die Haarfarbe. Grenzen in mm unter den Pupillen, auf den Fotos gesetzt: Nase −50, Mundlinie −80, Kinn −118. */
export const BART = {
  saat: 1353, lang: [.0125, .012, .024, .012], stand: [.0032, .003, .0075, .003], wirr: .42, lippe: -77, farbe: 1, ton: .62, kuehl: [1, 1, 1], unten: -130, hinten: 78,
  lagen: { grund: [240, .1, .6, [0, 1], .0034], mitte: [420, .5, .8, [8], .0034], deck: [420, .95, 1, [8, 8, 9], .0032], einzeln: [560, 1.4, 1.1, [9], .003] } /* Felder 8 und 9 = Barthaar (D1402) */,
};
/**
 * `kopf` = Netz mit `pos nor idx mimik` (Meter, vorn −z, Augenhöhe 1,6524), `netz` = Datei der Fotokameras, `formen` = Zahl der Mimikformen. Ergebnis wie `baueFotohaar`, dazu `mimik`.
 */
export async function baueBart(kopf, netz, formen, eigene = {}) {
  const art = { ...BART, ...eigene }; let z = art.saat; const zufall = () => { z = z * 1664525 + 1013904223 >>> 0; return z / 4294967296; }, um = b => (2 * zufall() - 1) * b;
  const { ansichten } = JSON.parse(readFileSync(netz, 'utf8')), bilder = await Promise.all(ansichten.map(lies)), mm = p => [-1000 * p[0], 1000 * (p[1] - 1.6524), -1000 * (p[2] + .076)];
  const wurf = (k, [x, y, w]) => { const [u, v, t] = [0, 4, 8].map(i => k[i] * x + k[i + 1] * y + k[i + 2] * w + k[i + 3]); return [u / t, v / t]; };
  /** Was die Fotos an einer Stelle zeigen: `da` 0–1 Haar statt Haut, `farbe` linear, `strich` auf der Haut (Vorzeichen offen), `sicht` = Vertrauen. */
  const foto = (p, n) => {
    const s = { da: 0, farbe: [0, 0, 0], strich: null, sicht: 0 }, t1 = eins(auf(n, [0, -1, 0])), t2 = kreuz(n, t1), r = [0, 0]; let fw = 0;
    ansichten.forEach((a, q) => { const seite = a.halb ? Math.sign(-p[0] || 1) * a.halb : 1, sp = v => seite < 0 ? [-v[0], v[1], v[2]] : v, P = mm(sp(plus(p, n, .003))), N = sp(n), blick = eins(a.auge.map((v, k) => v - P[k])), w = weich(.25, .7, dot(blick, [-N[0], N[1], -N[2]])) * (a.halb ? .9 : 1); if (w < .02) return;
      const { B, H, T, farbe, da } = bilder[q], [u, v] = wurf(a.kamera, P), x = Math.round(u), y = Math.round(v); if (x < 2 || y < 2 || x > B - 3 || y > H - 3) return; const o = y * B + x; s.sicht += w; s.da += w * da[o]; const wf = w * da[o]; for (const dy of [-8, 0, 8]) for (const dx of [-8, 0, 8]) { const f = Math.min(H - 1, Math.max(0, y + dy)) * B + Math.min(B - 1, Math.max(0, x + dx)); if (da[f] < .2) continue; const wg = w * da[f]; fw += wg; for (let k = 0; k < 3; k++) s.farbe[k] += wg * farbe[k][f] / da[f]; } // Farbe über 5 mm gemittelt: Einzelne helle Haare des Fotos färbten sonst ganze Karten.
      const [xx, xy, yy] = T.map(t => t[o]), stark = Math.hypot(xx - yy, 2 * xy) / (xx + yy + 1e-9), th = .5 * Math.atan2(2 * xy, xx - yy) + Math.PI / 2, J = [t1, t2].map(t => { const e = wurf(a.kamera, mm(sp(plus(plus(p, n, .003), t, .001)))); return [e[0] - u, e[1] - v]; }), det = J[0][0] * J[1][1] - J[1][0] * J[0][1]; if (Math.abs(det) < 1e-3) return;
      let c = [(Math.cos(th) * J[1][1] - J[1][0] * Math.sin(th)) / det, (J[0][0] * Math.sin(th) - Math.cos(th) * J[0][1]) / det]; const l = Math.hypot(...c) * (c[0] < 0 ? -1 : 1); r[0] += wf * stark * c[0] / l; r[1] += wf * stark * c[1] / l; });
    if (s.sicht) s.da /= s.sicht; if (fw) s.farbe = s.farbe.map(v => v / fw); else s.farbe = null; if (Math.hypot(...r) > .05) s.strich = plus(t1.map(v => v * r[0]), t2, r[1]); return s;
  };
  const E = kopf.pos.length / 3, ort = i => kopf.pos.slice(3 * i, 3 * i + 3), nor = i => kopf.nor.slice(3 * i, 3 * i + 3), zone = [], P = [], N = [];
  for (let i = 0; i < E; i++) { const p = ort(i); if (p[1] < 1.5 || p[1] > 1.67 || Math.abs(p[0]) > .095) continue; zone.push(i); P.push(p); N.push(nor(i)); }
  const nah = raster(P, .012), flaeche = p => { const g = nah(p, 6), q = [0, 0, 0], n = [0, 0, 0]; let s = 0; for (const [d, i] of g) { const w = 1 / (d + .0008); s += w; for (let k = 0; k < 3; k++) { q[k] += w * P[i][k]; n[k] += w * N[i][k]; } } const e = eins(n); return { n: e, h: dot(sub(p, q.map(v => v / s)), e) }; };
  /** Bartfläche in mm: unter der Linie vom Ohransatz zur Nase, über der Kehle, vor dem Ohr. Das Foto entscheidet darin über die Dichte. */
  const flaechenzone = ([x, y, t]) => { const a = Math.abs(x), oben = -52 - 5 * weich(12, 6, a) + 8 * weich(24, 50, a) + 24 * weich(50, 62, a) + 14 * weich(62, 70, a); return weich(oben + 3, oben - 4, y) * weich(art.unten, art.unten + 12, y) * weich(-art.hinten - 6, -art.hinten + 4, t); };
  const lage = p => { const [x, y, t] = mm(p), a = Math.abs(x), kinn = Math.exp(-((x / 27) ** 2)) * weich(-88, -100, y) * weich(-22, -4, t), lippe = weich(36, 30, a) * weich(-86, -79, y) * weich(-20, -8, t), kehle = weich(-110, -121, y) * weich(5, -20, t); let r = [0, 1, 0, 0]; const zu = (k, w) => { r = r.map((v, i) => v * (1 - w) + (i === k ? w : 0)); }; zu(3, kehle); zu(2, kinn); zu(0, lippe); return r; };
  const misch = (r, v) => r.reduce((s, w, k) => s + w * v[k], 0);
  /** Wuchs ohne Foto: Oberlippe zur Seite und hinab, Wange hinab und leicht nach vorn, Kehle nach vorn zum Kinn. */
  const grund = (p, n, r) => eins(auf(n, [Math.sign(p[0] || 1) * (.75 * r[0] * weich(0, .012, Math.abs(p[0])) - .12 * r[1]), -.8, -.28 * r[1] - .9 * r[3] - .2 * r[2]]));
  // Dreiecke der Bartfläche, gewichtet nach Fläche × Dichte
  const inZone = new Uint8Array(E); for (const i of zone) inZone[i] = 1; const D = []; let summe = 0; const farbmittel = [0, 0, 0, 0];
  for (let i = 0; i < kopf.idx.length; i += 3) { const e = [0, 1, 2].map(k => kopf.idx[i + k]); if (!e.every(q => inZone[q])) continue; const Q = e.map(ort), m = [0, 1, 2].map(k => (Q[0][k] + Q[1][k] + Q[2][k]) / 3), c = kreuz(sub(Q[1], Q[0]), sub(Q[2], Q[0])), f = Math.hypot(...c) / 2, n = eins(plus(plus(nor(e[0]), nor(e[1])), nor(e[2]))), g = flaechenzone(mm(m)); if (g < .02 || f < 1e-10) continue;
    const s = foto(m, n), dicht = g * (s.sicht > .05 ? weich(.16, .55, s.da) * weich(.05, .3, s.sicht) + .8 * weich(.3, .05, s.sicht) : .8); if (dicht < .03) continue; if (s.farbe) { farbmittel[3] += f * dicht; for (let k = 0; k < 3; k++) farbmittel[k] += f * dicht * s.farbe[k]; } D.push({ e, n, dicht, bis: summe += f * dicht }); }
  if (!D.length) throw new Error('Kein Bart im Foto gefunden'); for (let k = 0; k < 3; k++) farbmittel[k] /= farbmittel[3] || 1; const mittelhell = dot(farbmittel, [.2126, .7152, .0722]);
  const aus = { pos: [], nor: [], uv: [], far: [], art: [], idx: [], mimik: [] }, zahl = {};
  for (const [name, [anzahl, hoch, hell, felder, breite]] of Object.entries(art.lagen)) { const vor = aus.idx.length;
    for (let i = 0; i < anzahl; i++) {
      const w = (i + zufall()) / anzahl * summe; let lo = 0, hi = D.length - 1; while (lo < hi) { const m = lo + hi >> 1; D[m].bis < w ? lo = m + 1 : hi = m; } const { e, dicht } = D[lo]; let a = zufall(), b = zufall(); if (a + b > 1) { a = 1 - a; b = 1 - b; } const g = [1 - a - b, a, b], wurzel = [0, 1, 2].map(k => g.reduce((s, v, q) => s + v * kopf.pos[3 * e[q] + k], 0)), n0 = eins([0, 1, 2].map(k => g.reduce((s, v, q) => s + v * kopf.nor[3 * e[q] + k], 0)));
      const r = lage(wurzel), s = foto(wurzel, n0), gr = grund(wurzel, n0, r); let v = gr; if (s.strich) { const f = eins(s.strich), t = dot(f, gr) < 0 ? -1 : 1; v = eins(plus(gr.map(c => .45 * c), f, t * .75)); } const q0 = kreuz(n0, v), dreh = um(art.wirr) * (hoch > 1 ? 1.7 : 1); v = eins(v.map((c, k) => c * Math.cos(dreh) + q0[k] * Math.sin(dreh)));
      const soll = misch(r, art.lang) * (.6 + .65 * zufall()) * (.55 + .45 * dicht) * (name === 'grund' ? .6 : hoch > 1 ? 1.15 : 1), stand = misch(r, art.stand) * hoch, GL = name === 'grund' ? 3 : 4, bahn = [plus(wurzel, n0, -.0006)]; let p = bahn[0], d = eins(plus(v, n0, .35 + .5 * hoch)); const schwung = um(.3);
      for (let k = 1; k < GL; k++) { p = plus(p, d, soll / (GL - 1)); const f = flaeche(p), mindest = .0008 + stand * Math.sin(Math.PI * Math.min(1, .25 + .6 * k / (GL - 1))); if (f.h < mindest) p = plus(p, f.n, mindest - f.h); bahn.push(p); const quer = kreuz(f.n, v); d = eins(plus(plus(d.map(c => .5 * c), plus(auf(f.n, v), [0, -1, 0], .3), .5), quer, .3 * schwung)); }
      // Der Mund bleibt frei: Karten der Oberlippe enden, wo das Foto Lippe zeigt.
      let n = bahn.length; if (r[0] > .4) for (let k = 1; k < n; k++) { const [x, y] = mm(bahn[k]); if (Math.abs(x) < 24 && y < art.lippe + .06 * Math.abs(x)) { n = k; break; } } if (n < 2) continue;
      const roh = s.farbe ?? farbmittel.slice(0, 3) /* Die vierte Zahl ist die Fläche. Mitgeschrieben verschob sie alle folgenden Eckfarben um einen Kanal, der Bart schillerte bunt. */, grau = dot(roh, [.2126, .7152, .0722]) / mittelhell, bild = roh.map((c, k) => klemme(grau, .3, 3) ** art.farbe * klemme(c / farbmittel[k] / (grau || 1), .92, 1.08)), /* Helligkeit aus dem Bild, der Farbton nur gedämpft: Je Kanal übernommen, stand das Rauschen des Fotos als buntes Laub im Bart. */ feld = felder[Math.floor(zufall() * felder.length)], muster = grau > 1.15 && feld < 5 && zufall() < .75 ? (feld < 3 ? 2 : 4) : feld, dreh2 = um(.5), ab = aus.pos.length / 3, form = Array.from({ length: 3 * formen }, (_, q) => g.reduce((t, w, j) => t + w * (kopf.mimik?.[3 * formen * e[j] + q] ?? 0), 0)), licht = hell * (1 + um(.2));
      for (let k = 0; k < n; k++) { const x = k / (n - 1), t = eins(sub(bahn[Math.min(n - 1, k + 1)], bahn[Math.max(0, k - 1)])), f = flaeche(bahn[k]).n; let q = eins(kreuz(t, f)); const m0 = kreuz(q, t); q = eins(plus(q.map(c => c * Math.cos(dreh2)), m0, Math.sin(dreh2))); let m = eins(kreuz(q, t)); if (dot(m, f) < 0) m = m.map(c => -c); const h = breite * (.75 + .25 * (1 - x)) * (1 - .45 * x);
        for (const seite of [-1, 1]) { aus.pos.push(...plus(bahn[k], q, seite * h)); aus.nor.push(...eins(m.map((c, j) => .3 * c + .7 * f[j] + .15 * seite * q[j]))); aus.uv.push((muster + .5 + seite * .46) / FELDER, 1 - Math.min(.9, .3 + soll / .05) * (1 - x) - .01); aus.far.push(...bild.map((c, j) => Math.min(1, art.ton * art.kuehl[j] * licht * c * (.72 + .28 * weich(0, .6, x))))); aus.art.push(name === 'grund' ? (k ? 1 : .75) : k ? 1 : .12 /* Der Ansatz läuft aus, sonst endet jede Karte als stumpfes Blatt. */); aus.mimik.push(...form); }
        if (k) { const c = ab + 2 * k, vorn = dot(kreuz(q, t), m) > 0; aus.idx.push(...(vorn ? [c - 2, c - 1, c, c, c - 1, c + 1] : [c - 2, c, c - 1, c, c + 1, c - 1])); } }
    } zahl[name] = (aus.idx.length - vor) / 3; }
  if (aus.far.length !== aus.pos.length) throw new Error(`Bart: ${aus.far.length} Farbwerte für ${aus.pos.length} Ortswerte`);
  return { n: aus, zahl, mittel: farbmittel };
}
