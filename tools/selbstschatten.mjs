/**
 * BRACHLAND — Selbstschatten des Kopfs (D1221)
 *
 * Die Schattenkarte der Welt hat 24 cm je Bildpunkt und nimmt Figuren im Nahbereich aus (D1060). Nase, Braue und Kinn warfen deshalb keinen
 * Schatten auf das eigene Gesicht, und Lidkante und Ohr leuchteten in der Sonne, die der Kopf verdeckt. Hier steht je Ecke, woher Licht sie
 * erreicht: die mittlere freie Richtung und der Kosinus des Öffnungswinkels einer Kugelkappe mit gleich viel freiem Himmel. Der Hautshader
 * (`src/spieler/held.ts`) blendet jede Lichtquelle ausserhalb dieser Kappe aus. Gilt für das ruhige Gesicht; Mimik und Lidschlag ändern nichts daran.
 */
const ZELLE = .012, WEIT = .28, STRAHLEN = 128;
const klemme = v => Math.min(1, Math.max(0, v)), stufe = (a, b, x) => { const t = klemme((x - a) / (b - a)); return t * t * (3 - 2 * t); };

/** Verdeckungsprobe gegen ein Dreiecksnetz: `(ort, richtung) => trifft`, ab 0,8 mm bis 28 cm. */
export function verdecker(pos, idx) {
  const gitter = new Map(), key = (a, b, c) => (a + 512) * 1048576 + (b + 512) * 1024 + c + 512, F = new Float64Array(idx.length * 3), marke = new Int32Array(idx.length / 3).fill(-1); let lauf = 0;
  for (let t = 0; t < idx.length; t += 3) {
    const [a, b, c] = [0, 1, 2].map(j => [0, 1, 2].map(k => pos[3 * idx[t + j] + k])); F.set([...a, ...b.map((v, k) => v - a[k]), ...c.map((v, k) => v - a[k])], 3 * t);
    const u = [0, 1, 2].map(k => Math.floor(Math.min(a[k], b[k], c[k]) / ZELLE)), o = [0, 1, 2].map(k => Math.floor(Math.max(a[k], b[k], c[k]) / ZELLE));
    for (let i = u[0]; i <= o[0]; i++) for (let j = u[1]; j <= o[1]; j++) for (let k = u[2]; k <= o[2]; k++) { const q = key(i, j, k); (gitter.get(q) ?? gitter.set(q, []).get(q)).push(t / 3); }
  }
  return (o, d) => {
    lauf++; let alt = -1;
    for (let s = 0; s < WEIT; s += ZELLE * .5) {
      const q = key(Math.floor((o[0] + d[0] * s) / ZELLE), Math.floor((o[1] + d[1] * s) / ZELLE), Math.floor((o[2] + d[2] * s) / ZELLE)); if (q === alt) continue; alt = q;
      for (const t of gitter.get(q) ?? []) {
        if (marke[t] === lauf) continue; marke[t] = lauf;
        const i = 9 * t, e1x = F[i + 3], e1y = F[i + 4], e1z = F[i + 5], e2x = F[i + 6], e2y = F[i + 7], e2z = F[i + 8], px = d[1] * e2z - d[2] * e2y, py = d[2] * e2x - d[0] * e2z, pz = d[0] * e2y - d[1] * e2x, det = e1x * px + e1y * py + e1z * pz; if (Math.abs(det) < 1e-14) continue;
        const tx = o[0] - F[i], ty = o[1] - F[i + 1], tz = o[2] - F[i + 2], u = (tx * px + ty * py + tz * pz) / det; if (u < 0 || u > 1) continue;
        const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x, v = (d[0] * qx + d[1] * qy + d[2] * qz) / det; if (v < 0 || u + v > 1) continue;
        if ((e2x * qx + e2y * qy + e2z * qz) / det > .0008) return true;
      }
    }
    return false;
  };
}

/** Vier Werte je Ecke, −1 bis 1: freie Richtung und Kosinus der Öffnung. `gilt(ort)` = false lässt die Ecke ganz frei (Hände: ihre Haltung ist nicht die der Bindepose). */
export function selbstschatten({ pos, nor, idx }, gilt = () => true) {
  const zu = verdecker(pos, idx), z = pos.length / 3, frei = new Float32Array(4 * z);
  const R = Array.from({ length: STRAHLEN }, (_, i) => { const y = 1 - 2 * (i + .5) / STRAHLEN, r = Math.sqrt(1 - y * y), a = i * 2.399963; return [r * Math.cos(a), y, r * Math.sin(a)]; });
  for (let i = 0; i < z; i++) {
    const p = [pos[3 * i], pos[3 * i + 1], pos[3 * i + 2]], l = Math.hypot(nor[3 * i], nor[3 * i + 1], nor[3 * i + 2]) || 1, n = [nor[3 * i] / l, nor[3 * i + 1] / l, nor[3 * i + 2] / l];
    if (!gilt(p)) { frei.set([...n, -1], 4 * i); continue; }
    const o = p.map((v, k) => v + n[k] * .0012), b = [0, 0, 0]; let offen = 0;
    for (const r of R) if (r[0] * n[0] + r[1] * n[1] + r[2] * n[2] > 0 && !zu(o, r)) { offen++; for (let k = 0; k < 3; k++) b[k] += r[k]; }
    const m = Math.hypot(...b), c = 1 - 2 * offen / STRAHLEN;
    frei.set([...(m > 1e-6 ? b.map(v => v / m) : n), Math.max(-1, c - .3 * stufe(.08, .01, c))], 4 * i); // Fast offene Ecken ganz öffnen, sonst dunkelte die Stirn vor der Schattengrenze.
  }
  return frei;
}

/**
 * D1239: Das Haar kommt oben nicht vor. Stand die Sonne hinter der Figur, lief die Schattengrenze deshalb über Schläfe und Haaransatz, und das Rot des Streulichts
 * blieb als Linie auf der Haut stehen. In Wirklichkeit liegt dort der Schatten des Haars: Eine Kante der Höhe h verdeckt im Abstand d alles Licht, das flacher als
 * h/√(h²+d²) einfällt, bei 6 mm Haar und 7 Grad also rund 5 cm weit. So weit öffnet sich die Kappe höchstens. Mehr als `HAARSAUM` schliesst sie nicht, sonst dunkelte
 * die Haut zwischen den Strähnen, und ab `WEITAB` bleibt alles, wie es war. Vereinfacht ist, dass die Kappe rundum gleich schliesst, auch auf der haarfreien Seite.
 */
const HAARSAUM = .2, HAARHOEHE = .006, WEITAB = .06;
export function haarschatten(pos, haar, frei) {
  const gitter = new Map(), key = (a, b, c) => (a + 512) * 1048576 + (b + 512) * 1024 + c + 512, f = v => Math.floor(v / WEITAB), neu = Float32Array.from(frei); let zahl = 0;
  for (let i = 0; i < haar.length; i += 3) { const q = key(f(haar[i]), f(haar[i + 1]), f(haar[i + 2])); (gitter.get(q) ?? gitter.set(q, []).get(q)).push(haar[i], haar[i + 1], haar[i + 2]); }
  for (let i = 0; i < pos.length / 3; i++) {
    const x = pos[3 * i], y = pos[3 * i + 1], z = pos[3 * i + 2]; let q = WEITAB * WEITAB;
    for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let c = -1; c < 2; c++) { const h = gitter.get(key(f(x) + a, f(y) + b, f(z) + c)); if (h) for (let j = 0; j < h.length; j += 3) q = Math.min(q, (h[j] - x) ** 2 + (h[j + 1] - y) ** 2 + (h[j + 2] - z) ** 2); }
    const d = Math.sqrt(q), w = frei[4 * i + 3], soll = w + (Math.min(HAARSAUM, HAARHOEHE / Math.hypot(HAARHOEHE, d)) - w) * stufe(WEITAB, .045, d); if (soll > w + 1e-3) { neu[4 * i + 3] = soll; zahl++; }
  }
  return { frei: neu, zahl };
}

/**
 * D1344: Wo Hals- und Brusthaut des Burschen und des Wirts übereinander liegen, kippten die Normalen der Halskante nach unten, und die Kante verdeckte sich selbst: Quer unter dem
 * Kehlkopf stand eine gezackte dunkle Linie. Die Haut darunter ist aber eine Fläche. Normalen und freie Richtung werden dort über beide Lagen gemittelt, nur aus Ecken, die von aussen zu sehen sind.
 * `band` = [unten, oben] in Metern, `feld` = Werte je Ecke (`breite` je Ecke, die ersten drei eine Richtung).
 */
export function glaetteNaht({ pos, idx }, band, felder) {
  const zu = verdecker(pos, idx), Z = .012, S = .007, drin = [], gitter = new Map(), key = p => p.map(v => Math.floor(v / Z)).join();
  for (let i = 0; i < pos.length / 3; i++) { const p = [pos[3 * i], pos[3 * i + 1], pos[3 * i + 2]]; if (p[1] < band[0] - .02 || p[1] > band[1] + .02 || Math.abs(p[0]) > .1 || p[2] > .035) continue; const l = Math.hypot(p[0], p[2] - .034) || 1; drin.push({ i, p, offen: !zu(p, [p[0] / l, 0, (p[2] - .034) / l]) }); }
  for (const e of drin) if (e.offen) { const k = key(e.p); (gitter.get(k) ?? gitter.set(k, []).get(k)).push(e); }
  const neu = drin.map(({ p }) => { const a = stufe(band[0] - .012, band[0], p[1]) * (1 - stufe(band[1], band[1] + .012, p[1])); if (!a) return null; const g = p.map(v => Math.floor(v / Z)), m = felder.map(f => new Array(f.breite).fill(0)); let w = 0;
    for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) for (const e of gitter.get([g[0] + x, g[1] + y, g[2] + z].join()) ?? []) { const q = Math.exp(-((Math.hypot(e.p[0] - p[0], e.p[1] - p[1], e.p[2] - p[2]) / S) ** 2)); w += q; felder.forEach((f, j) => { for (let k = 0; k < f.breite; k++) m[j][k] += q * f.werte[f.breite * e.i + k]; }); }
    return w > .5 ? { a, m: m.map(v => v.map(x => x / w)) } : null; });
  let zahl = 0; drin.forEach(({ i }, j) => { const n = neu[j]; if (!n) return; zahl++; felder.forEach((f, q) => { const o = f.breite * i; for (let k = 0; k < f.breite; k++) f.werte[o + k] += n.a * (n.m[q][k] - f.werte[o + k]); const l = Math.hypot(f.werte[o], f.werte[o + 1], f.werte[o + 2]) || 1; for (let k = 0; k < 3; k++) f.werte[o + k] /= l; }); }); return zahl;
}
