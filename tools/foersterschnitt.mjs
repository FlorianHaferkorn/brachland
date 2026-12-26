/**
 * D1407: Formen des Försters nach seinem Ganzkörperbild (`docs/bilder/zielbild/g150-foerster-ganz-01.jpg`). Die gerechnete Weste stand oben weit offen und lief unten zusammen, im
 * Bild ist es umgekehrt. Deshalb entsteht sie hier als eigene Fläche: Steifer Filz überspannt Hemd und Schultern, fällt ab der Achsel gerade herab, und ihre Kanten sind am Bild
 * abgelesen. Umrechnung bei 1400 Punkten Bildhöhe: Höhe = 1,416 − (Punkt − 318) / 745 m, seitlich 725 Punkte je Meter. Meter, Bindepose, vorn −z, +x ist im Bild links.
 */
const klemme = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), stufe = (a, b, v) => { const t = klemme((v - a) / (b - a)); return t * t * (3 - 2 * t); };
/** Linear durch Stützen [y, Wert], y aufsteigend. */
const zug = (S, y) => { let i = 1; while (i < S.length - 1 && S[i][0] < y) i++; const [a, u] = S[i - 1], [b, v] = S[i]; return u + (v - u) * klemme((y - a) / (b - a)); };
/** Halbe Öffnung vorn je Höhe: Hemdspalt, darüber der Halsausschnitt. */
const SPALT = { 1: [[0.89, 0.102], [0.984, 0.075], [1.011, 0.071], [1.095, 0.059], [1.172, 0.0515], [1.219, 0.045], [1.26, 0.039], [1.302, 0.0355], [1.329, 0.032], [1.357, 0.0265], [1.3775, 0.0215], [1.4, 0.02], [1.414, 0.026], [1.419, 0.036], [1.425, 0.05], [1.4327, 0.063], [1.4465, 0.082], [1.46, 0.093], [1.474, 0.097], [1.488, 0.102], [1.5017, 0.104], [1.55, 0.109]], '-1': [[0.89, 0.128], [0.984, 0.088], [1.011, 0.083], [1.095, 0.063], [1.172, 0.0555], [1.219, 0.049], [1.26, 0.043], [1.302, 0.0395], [1.329, 0.036], [1.357, 0.0305], [1.3775, 0.0255], [1.4, 0.02], [1.414, 0.026], [1.419, 0.036], [1.425, 0.05], [1.4327, 0.063], [1.4465, 0.082], [1.46, 0.093], [1.474, 0.097], [1.488, 0.102], [1.5017, 0.104], [1.55, 0.109]] };
export const WESTENMASS = { knoepfe: [1.399, 1.328, 1.257, 1.183, 1.11, 1.036, .985], halskante: 1.423 };
/** Über 0 heisst weggeschnitten: Vorderkante und Hals, Saum, Armloch. */
function schnitt([x, y, z]) {
  const a = Math.abs(x), hals = z < .03 ? zug(SPALT[x < 0 ? -1 : 1], y) - a : y > 1.4 ? .109 * Math.sqrt(Math.max(0, 1 - ((z - .03) / .109) ** 2)) - a : -1;
  return Math.max(hals, (z < .02 ? .928 - .03 * stufe(.2, .11, a) : .928) - y, y > 1.24 ? a - .176 - .075 * stufe(1.37, 1.265, y) : -1);
}
/** `stuetzen` = Punkte von Hemd und Körper in der Bindepose ohne Arme, `G` = Gewichte zu einem Punkt. */
export function westenform(stuetzen, gewicht) {
  const O = [0, 1.3, .02], AZ = 132, U = 30, E = 36, STEIL = 1.42, HALB = .234, reihen = [];
  const richtung = (r, w) => { if (r <= U) return { o: [0, .88 + (1.3 - .88) * r / U, .02], d: [Math.sin(w), 0, -Math.cos(w)] }; const e = (r - U) / E * STEIL; return { o: O, d: [Math.sin(w) * Math.cos(e), Math.sin(e), -Math.cos(w) * Math.cos(e)] }; };
  const R = []; for (let r = 0; r <= U + E; r++) { const zeile = []; for (let i = 0; i < AZ; i++) {
    const { o, d } = richtung(r, i / AZ * 2 * Math.PI - Math.PI); let weit = .06;
    for (const p of stuetzen) { const x = p[0] - o[0], y = p[1] - o[1], z = p[2] - o[2]; if (r <= U && Math.abs(y) > .035) continue; const l = x * d[0] + y * d[1] + z * d[2]; if (l < weit) continue; const q = Math.sqrt(Math.max(0, x * x + y * y + z * z - l * l)); weit = Math.max(weit, l - q * q / .11); } // Eine rollende Kugel statt der Hülle selbst: Filz überspannt Mulden.
    zeile.push(weit + .009); } R.push(zeile); }
  // Unter der Achsel fällt der Stoff gerade: nie enger als eine Handbreit darüber, an der Seite so breit wie im Bild.
  for (let r = U + 2; r >= 0; r--) for (let i = 0; i < AZ; i++) { const w = i / AZ * 2 * Math.PI - Math.PI, seite = 1 / Math.sqrt((Math.sin(w) / HALB) ** 2 + (Math.cos(w) / .15) ** 2) * stufe(U + 4, U - 8, r); R[r][i] = Math.max(R[r][i], R[r + 1][i] * .9985, r <= U ? seite : 0); }
  const roh = R.map(z => [...z]); let S = R; for (let n = 0; n < 14; n++) S = S.map((z, r) => z.map((v, i) => { const g = (a, b) => S[klemme(a, 0, U + E)][(b + AZ) % AZ]; return Math.max(roh[r][i] - .004, .4 * v + .15 * (g(r - 1, i) + g(r + 1, i) + g(r, i - 1) + g(r, i + 1))); }));
  const radius = (r, i) => { r = klemme(r, 0, U + E - 1e-6); const a = Math.floor(r), b = Math.floor(i), f = r - a, g = i - b, h = (p, q) => S[p][(q % AZ + AZ) % AZ]; return (h(a, b) * (1 - g) + h(a, b + 1) * g) * (1 - f) + (h(a + 1, b) * (1 - g) + h(a + 1, b + 1) * g) * f; };
  const ort = (r, i) => { const w = i / AZ * 2 * Math.PI - Math.PI, { o, d } = richtung(r, w), unten = stufe(1.12, .9, o[1]), l = radius(r, i) + (r <= U ? .0035 * unten * Math.sin(5 * w + .7) * Math.sin(w) ** 2 : 0); return o.map((v, k) => v + d[k] * l); }; // Unten schwingt der Saum ein wenig.
  // Netz, danach rücken die Randecken in der Fläche auf den Schnitt.
  const lage = [], F0 = []; for (let r = 0; r <= U + E; r++) for (let i = 0; i <= AZ; i++) lage.push([r, i]); const nr = (r, i) => r * (AZ + 1) + i, P0 = lage.map(([r, i]) => ort(r, i));
  for (let r = 0; r < U + E; r++) for (let i = 0; i < AZ; i++) { const q = [nr(r, i), nr(r, i + 1), nr(r + 1, i + 1), nr(r + 1, i)], m = [0, 1, 2].map(k => q.reduce((s, e) => s + P0[e][k], 0) / 4); if (schnitt(m) <= 0) F0.push(q); }
  const zahl = new Map(); for (const q of F0) q.forEach((a, j) => { const b = q[(j + 1) % 4], s = [a % (AZ + 1) === AZ ? a - AZ : a, b % (AZ + 1) === AZ ? b - AZ : b].sort((x, y) => x - y).join(); zahl.set(s, (zahl.get(s) ?? 0) + 1); }); const rand = new Set([...zahl].filter(e => e[1] === 1).flatMap(e => e[0].split(',').map(Number)));
  for (const e of rand) { let [r, i] = lage[e]; for (let n = 0; n < 8; n++) { const g = schnitt(ort(r, i)), a = (schnitt(ort(r + .05, i)) - schnitt(ort(r - .05, i))) / .1, b = (schnitt(ort(r, i + .05)) - schnitt(ort(r, i - .05))) / .1, l = a * a + b * b; if (l < 1e-9) break; r += klemme(-g * a / l, -.5, .5); i += klemme(-g * b / l, -.5, .5); } if (Math.hypot(r - lage[e][0], i - lage[e][1]) < 1.6) lage[e] = [r, i]; }
  const P = [], F = [], karte = [], tuch = [], neu = new Map(), bogen = [0]; for (let i = 1; i <= AZ; i++) bogen.push(bogen[i - 1] + Math.hypot(...ort(20, i).map((v, k) => v - ort(20, i - 1)[k]))); const mitte = bogen[AZ / 2];
  for (const q of F0) { const ids = q.map(e => { const s = e % (AZ + 1) === AZ ? e - AZ : e; if (!neu.has(s)) { neu.set(s, P.length); P.push(ort(...lage[s])); } return neu.get(s); }); F.push(ids); karte.push(q.map(e => { const s = e % (AZ + 1) === AZ ? e - AZ : e, [r, i] = lage[s], p = ort(r, i), w = (i + (s === e ? 0 : AZ)) / AZ * 2 * Math.PI - Math.PI; return [w * .165, p[1]]; }));
    tuch.push(q.map(e => { const s = e % (AZ + 1) === AZ ? e - AZ : e, [r, i] = lage[s], b = klemme(i + (s === e ? 0 : AZ), 0, AZ - 1e-6), j = Math.floor(b); return [bogen[j] + (b - j) * (bogen[j + 1] - bogen[j]) - mitte, ort(r, i)[1]]; })); }
  // Aussenseite nach aussen.
  let s = 0; F.forEach(q => { const [a, b, , d] = q.map(e => P[e]), u = b.map((v, k) => v - a[k]), v = d.map((x, k) => x - a[k]); s += (u[1] * v[2] - u[2] * v[1]) * a[0] + (u[0] * v[1] - u[1] * v[0]) * (a[2] - .02); }); if (s < 0) for (const L of [F, karte, tuch]) L.forEach((q, i) => { L[i] = [...q].reverse(); });
  return { P, F, karte, tuch, G: P.map(gewicht) };
}
/** Ärmel in der Bindepose (Arme waagrecht): weit bis über den Ellenbogen hinaus, vor der schmalen Manschette in Falten gelegt. */
export function aermelform(P, koerper) {
  const Z = .02, sammle = P => { const mitte = new Map(); for (const p of P) if (Math.abs(p[0]) > .28) { const s = Math.sign(p[0]) * Math.round(Math.abs(p[0]) / Z), m = mitte.get(s) ?? [0, 0, 0]; mitte.set(s, [m[0] + 1, m[1] + p[1], m[2] + p[2]]); } return mitte; }, ende = Math.max(...P.map(p => p[0]));
  const achse = mitte => x => { const v = Math.sign(x), t = Math.abs(x) / Z, h = k => { for (let d = 0; d < 9; d++) for (const s of [k - d, k + d]) { const m = mitte.get(v * s); if (m) return [m[1] / m[0], m[2] / m[0]]; } return [0, 0]; }, a = Math.floor(t), A = h(a), B = h(a + 1); return A.map((c, k) => c + (B[k] - c) * (t - a)); }, stoff = achse(sammle(P)), arm = achse(sammle(koerper)); // Die Manschette sitzt um den Arm, nicht um die Mitte des gerechneten Ärmels.
  return P.map(p => { const x = Math.abs(p[0]); if (x < .3) return p; const am = stufe(ende - .16, ende - .09, x), A = stoff(p[0]), B = arm(p[0]), cy = A[0] + am * (B[0] - A[0]), cz = A[1] + am * (B[1] - A[1]), dy = p[1] - cy, dz = p[2] - cz, r = Math.hypot(dy, dz) || 1e-6, w = Math.atan2(dy, dz), bund = stufe(ende - .096, ende - .076, x), weit = 1 + .24 * stufe(.3, .5, x), falten = stufe(ende - .19, ende - .1, x) * (1 - .8 * bund) * .0032 * Math.sin(13 * w + 9 * x + 1.3 * Math.sin(3 * w)) + wurf(ARMFALTEN, w * Math.sign(p[0]), x);
    const ziel = (r * weit + falten) * (1 - bund) + bund * (.0365 - .0025 * stufe(ende - .05, ende, x) + .0006 * Math.sin(17 * w)); return [p[0], cy + dy / r * ziel, cz + dz / r * ziel]; });
}
/** Einzelne Stoffwürfe auf einem Rohr: [Winkel, Ort, Steigung je Radiant, Höhe, Breite]. Ein Wurf ist ein Rücken mit einer Mulde darunter und läuft nach beiden Seiten aus. */
const wurf = (L, w, ort) => L.reduce((s, [w0, o0, steig, hoch, breit]) => { let d = w - w0; d -= 2 * Math.PI * Math.round(d / (2 * Math.PI)); const q = (ort - o0 - steig * d) / breit; return Math.abs(q) > 4 ? s : s + hoch * Math.exp(-((d / .95) ** 2)) * (Math.exp(-q * q) - .75 * Math.exp(-((q + 1.7) ** 2))); }, 0);
/** Winkel 0 = vorn, + aussen. Schräge Würfe wie im Bild, zum Umschlag hin dichter; dazu Zug zur Kniekehle. */
const BEINFALTEN = [[.3, .41, .06, .009, .018], [-.6, .365, -.055, .011, .016], [.75, .325, .06, .013, .016], [-.25, .285, -.05, .013, .014], [.6, .245, .045, .012, .013], [-.7, .222, -.03, .009, .011], [2.7, .4, .06, .007, .02], [-2.5, .33, .055, .007, .018], [2.5, .27, -.05, .007, .016], [-1.5, .53, .05, .008, .02], [1.6, .47, -.05, .008, .018]];
/** Ärmel: Winkel um den Arm, Ort = Abstand von der Körpermitte. Gebeugter Ellenbogen, darunter hängt die Weite. */
const ARMFALTEN = [[-1.4, .415, .035, .0044, .013], [-2.2, .45, -.03, .0055, .013], [-1.2, .485, .03, .0055, .012], [-2, .52, -.03, .0050, .012], [1.2, .47, .03, .0038, .014], [.4, .54, -.03, .0044, .013], [2.6, .56, .03, .0050, .012], [-.5, .585, .025, .0044, .011]];
/** Hose im Stand: weites Bein, tief sitzender Schritt, über dem Umschlag staut sich der Stoff in Querfalten. */
export function hosenform(P) {
  const Z = .02, M = new Map(); for (const p of P) if (p[1] < .8) { const s = Math.sign(p[0]) + ',' + Math.round(p[1] / Z), m = M.get(s) ?? [9, -9, 9, -9]; M.set(s, [Math.min(m[0], p[0]), Math.max(m[1], p[0]), Math.min(m[2], p[2]), Math.max(m[3], p[2])]); }
  const an = (v, y) => { const h = k => { for (let d = 0; d < 9; d++) for (const q of [k - d, k + d]) { const m = M.get(v + ',' + q); if (m) return [(m[0] + m[1]) / 2, (m[2] + m[3]) / 2]; } return [v * .1, 0]; }, t = y / Z, a = Math.floor(t), A = h(a), B = h(a + 1); return A.map((c, k) => c + (B[k] - c) * (t - a)); };
  return P.map(p => { let [x, y, z] = p; const v = Math.sign(x) || 1, bein = stufe(.9, .72, y); if (bein > 0) { const [cx, cz] = an(v, Math.min(y, .79)), w = Math.atan2(x - cx, z - cz), aussen = stufe(-.3, .6, v * Math.sin(w)), weit = 1 + bein * (.05 + .07 * aussen + .1 * stufe(.5, .3, y)) * stufe(.135, .2, y), falte = stufe(.15, .19, y) * wurf(BEINFALTEN, Math.atan2(v * (x - cx), cz - z), y); const r = Math.hypot(x - cx, z - cz) || 1e-6, f = weit + falte / r; x = cx + (x - cx) * f; z = cz + (z - cz) * f; if (v * x < .004) x = v * .004; }
    { const unten = stufe(.222, .2, y); if (unten > 0) { const [cx, cz] = an(v, .16), w = Math.atan2((x - cx) / .06, (z - cz) / .078); x += unten * (cx + .06 * Math.sin(w) - x); z += unten * (cz + .078 * Math.cos(w) - z); y += unten * (.15 + (y - .15) * .5 - y); } } // Der Bund über dem Umschlag ist fest vernäht und liegt glatt.
    y -= .062 * stufe(.085, .01, Math.abs(p[0])) * stufe(.62, .8, p[1]) * stufe(.93, .86, p[1]); return [x, y, z]; });
}
/** Aufgesetzter Ring um ein Rohr: `mitten` = [Mitte, zwei Halbachsen] am Anfang und am Ende, `profil` = [Anteil des Wegs, Abstand]. `e`, `f` spannen den Querschnitt auf. */
export function ring(mitten, e, f, profil, B = 40) {
  const P = [], F = [], karte = [], [A, C] = mitten; for (const [t, h] of profil) for (let i = 0; i < B; i++) { const w = i / B * 2 * Math.PI, m = [0, 1, 2].map(k => A[0][k] + (C[0][k] - A[0][k]) * t), a = A[1] + (C[1] - A[1]) * t + h, b = A[2] + (C[2] - A[2]) * t + h; P.push(m.map((v, k) => v + e[k] * a * Math.cos(w) + f[k] * b * Math.sin(w))); }
  const weg = Math.hypot(...A[0].map((v, k) => C[0][k] - v)); for (let j = 0; j + 1 < profil.length; j++) for (let i = 0; i < B; i++) { const q = (i + 1) % B; F.push([j * B + i, j * B + q, (j + 1) * B + q, (j + 1) * B + i]); const u = [i, i + 1].map(v => v / B * 2 * Math.PI * A[1]), v = [j, j + 1].map(r => profil[r][0] * weg + 2 * profil[r][1]); karte.push([[u[0], v[0]], [u[1], v[0]], [u[1], v[1]], [u[0], v[1]]]); }
  return { P, F, karte };
}
/** Mitte und Halbachsen des Querschnitts bei `wert` auf Achse `achse`, über die Achsen `a` und `b`. */
export function querschnitt(P, achse, wert, a, b, weit = .006) { const Q = P.filter(p => Math.abs(p[achse] - wert) < weit), s = k => [Math.min(...Q.map(p => p[k])), Math.max(...Q.map(p => p[k]))], x = s(a), y = s(b), m = [0, 0, 0]; m[achse] = wert; m[a] = (x[0] + x[1]) / 2; m[b] = (y[0] + y[1]) / 2; return [m, (x[1] - x[0]) / 2, (y[1] - y[0]) / 2]; }
