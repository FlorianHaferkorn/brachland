/** D1823 · Umhängetasche in Leinen mit gerollter Decke, nach g150-brachgaengerin-studie-01 (Ansicht von vorn und hinten).
 * Die Form der Tasche bleibt die vorhandene (`haengeTasche` in gaengerkleid.mjs setzt sie an ihren Platz). Hier bekommt sie ihren Stoff, dazu die Rolle obenauf.
 * Varianten für weitere Figuren: `platz`, `LEINEN`, `ROLLE`. Farben linear gegen `GRUND`, gemessen in der Studie. */
import { zu } from '../magdkleid.mjs';

export const LEINEN = zu('#5a4838'), ROLLE = zu('#82756a'), GURT = zu('#3a281d'), FUGE = zu('#3d352d');
const plus = (a, b, t = 1) => a.map((v, k) => v + b[k] * t), lang = a => Math.hypot(...a), klemme = v => Math.min(1, Math.max(0, v));
/** Weiches Rauschen für Abrieb, Zellgröße `s` in m. */
const krume = (p, s, saat) => { const q = p.map(v => v / s), i = q.map(Math.floor), f = q.map((v, k) => { const t = v - i[k]; return t * t * (3 - 2 * t); }); let r = 0; for (let e = 0; e < 8; e++) { const c = [e & 1, e >> 1 & 1, e >> 2], h = Math.sin((i[0] + c[0]) * 127.1 + (i[1] + c[1]) * 311.7 + (i[2] + c[2]) * 74.7 + saat * 19.3) * 43758.5453; r += (h - Math.floor(h)) * c.reduce((g, v, k) => g * (v ? f[k] : 1 - f[k]), 1); } return r; };

/** Gewachstes Leinen auf die Taschenteile: Kanten und Boden abgerieben, Kachel in echten Metern. */
export function inLeinen(n, kachel) {
  const P = i => n.pos.slice(3 * i, 3 * i + 3), U = i => n.uv.slice(2 * i, 2 * i + 2), N = i => n.nor.slice(3 * i, 3 * i + 3), z = n.pos.length / 3, mass = [], kante = new Float32Array(z), nachbar = new Uint16Array(z); let lo = 9, hi = -9;
  for (let i = 0; i < z; i++) { lo = Math.min(lo, n.pos[3 * i + 1]); hi = Math.max(hi, n.pos[3 * i + 1]); }
  for (let f = 0; f < n.idx.length; f += 3) for (let k = 0; k < 3; k++) { const a = n.idx[f + k], b = n.idx[f + (k + 1) % 3], l = lang(plus(P(a), P(b), -1)), u = Math.hypot(U(a)[0] - U(b)[0], U(a)[1] - U(b)[1]); if (u > 1e-5 && l > 1e-4) mass.push(l / u); const knick = 1 - N(a).reduce((s, v, q) => s + v * N(b)[q], 0); kante[a] += knick; kante[b] += knick; nachbar[a]++; nachbar[b]++; }
  mass.sort((a, b) => a - b); const f = mass[mass.length >> 1] / kachel; n.uv = n.uv.map(v => v * f);
  n.far = Array.from({ length: z }, (_, i) => { const p = P(i), ab = klemme(2.2 * kante[i] / Math.max(1, nachbar[i])), dreck = klemme((lo + .05 - p[1]) / .05), h = (.66 + .44 * krume(p, .045, 3) + .22 * krume(p, .014, 6)) * (1 + .4 * ab) * (1 - .4 * dreck * krume(p, .02, 8)); return LEINEN.map(v => v * h); }).flat();
  return n;
}

/** Gerollte Decke: Spirale aus Tuch, außen ein Gurt. Mitte `p`, Achse `quer`, `rauf` senkrecht dazu, starr mit den Gewichten der Tasche. */
export function deckenrolle({ p, quer, rauf, vor, gel, gew }, kachel, { lang: L = .105, r = .03, gaenge = 2.2, dick = .0072 } = {}) {
  const n = { pos: [], nor: [], uv: [], far: [], gel: [], gew: [], idx: [] }, Z = 38;
  const ecke = (x, a, rad, nor, far) => { const q = plus(plus(plus(p, quer, x), rauf, Math.sin(a) * rad), vor, Math.cos(a) * rad); n.pos.push(...q); n.nor.push(...nor); n.uv.push(x / kachel, a * rad / kachel); n.far.push(...far); n.gel.push(...gel); n.gew.push(...gew); return n.pos.length / 3 - 1; };
  const nach = a => plus(rauf.map(v => v * Math.sin(a)), vor, Math.cos(a)), vier = (a, b, c, d) => n.idx.push(a, b, c, a, c, d);
  const rad = a => r - (r - dick * .7) * (1 - a / (2 * Math.PI * gaenge)) * .94, A = k => 2 * Math.PI * gaenge * k / Z;
  const tuch = (x, a) => ROLLE.map(v => v * (.82 + .36 * krume([x, Math.cos(a) * r, Math.sin(a) * r], .016, 5)));
  for (const s of [-1, 1]) { // Stirn: Kante des Tuchs als Spirale, dazwischen dunkle Fuge, innen etwas eingezogen.
    const x = k => s * (L / 2 - .004 * (1 - k / Z)), nor = quer.map(v => v * s); let vorher;
    for (let k = 0; k <= Z; k++) { const a = A(k), R = rad(a), e = [ecke(x(k), a, R, nor, tuch(s, a)), ecke(x(k), a, Math.max(.0008, R - dick), nor, tuch(s, a))]; if (vorher) s > 0 ? vier(vorher[0], e[0], e[1], vorher[1]) : vier(e[0], vorher[0], vorher[1], e[1]); vorher = e; }
    const m = ecke(s * (L / 2 - .007), 0, 0, nor, FUGE), ring = Array.from({ length: 12 }, (_, k) => ecke(s * (L / 2 - .007), k / 6 * Math.PI, r * .9, nor, FUGE)); ring.forEach((e, k) => { const f = ring[(k + 1) % 12]; s > 0 ? n.idx.push(m, e, f) : n.idx.push(m, f, e); });
  }
  const zylinder = (x0, x1, um, farbe) => { const M = 15; let v; for (let k = 0; k <= M; k++) { const a = A(Z) - 2 * Math.PI * (1 - k / M), R = rad(a) + um, e = [x0, x1].map(x => ecke(x, a, R, nach(a), farbe(x, a))); if (v) vier(v[0], e[0], e[1], v[1]); v = e; } };
  const E = L / 2 - .001, g = L * .08; zylinder(-E, g, 0, tuch); zylinder(g, E, 0, tuch); zylinder(g - .006, g + .006, .0018, () => GURT); // Gurt drückt nicht ein, er liegt auf.
  return n;
}
