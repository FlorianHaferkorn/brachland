/**
 * D923: Schnitt der Brachgängerin für die Stoffsimulation: offene Feldjacke aus Segeltuch bis über die Hüfte und ein ausgefranstes Schultertuch
 * darüber. Vorbild ist das eigene Zielbild G-150. Gleicher Weg wie bei der Magd (`kleidbau.mjs`, `FIGUR=brachgaengerin`). Meter, Bindepose, vorn −z.
 */
import { gewichte, normalen, raster, spannweite, verdichte } from './kleidbau.mjs';
import { krume } from './magdkleid.mjs';

const klemme = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), stufe = (a, b, v) => { const t = klemme((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const ARM = { y: 1.418, z: .055 }, ENDE = .632, MITTE = .02, HUEFTE = .95, SAUM = .925, REIHEN = 4;
const winkel = p => Math.atan2(p[0], -(p[2] - MITTE)), radius = p => Math.hypot(p[0], p[2] - MITTE), am = (a, r, y) => [Math.sin(a) * r, y, MITTE - Math.cos(a) * r];

/** Unter der Hüfte teilt sich der Träger in zwei Beine. Der Schoss hängt dort als ein Stück: innen am Becken, unten je Seite am Oberschenkel, fast voll: Sonst sticht das Bein beim Schritt durch den Schoss. */
export function schossgewichte(p, oben) {
  const bein = stufe(.98, .78, p[1]) * .9, r = stufe(-.1, .1, p[0]), halt = stufe(HUEFTE - .02, HUEFTE + .06, p[1]);
  const m = new Map(); for (const [b, w] of [['pelvis', 1 - bein], ['thigh_l', bein * (1 - r)], ['thigh_r', bein * r]]) m.set(b, w * (1 - halt)); if (halt) for (const [b, w] of oben) m.set(b, (m.get(b) ?? 0) + w * halt);
  const l = [...m].filter(e => e[1] > 1e-3).sort((a, b) => b[1] - a[1]).slice(0, 4), n = l.reduce((a, b) => a + b[1], 0); return l.map(([b, w]) => [b, w / n]);
}
function nachbarn(F, z) { const N = Array.from({ length: z }, () => new Set()); for (const q of F) q.forEach((a, j) => { const b = q[(j + 1) % q.length]; N[a].add(b); N[b].add(a); }); return N.map(s => [...s]); }
/** Offene Kanten, gerichtet wie die Flächen: Anfang → Ende. */
const kanten = F => { const da = new Set(), aus = new Map(); for (const q of F) q.forEach((a, j) => da.add(a + ',' + q[(j + 1) % q.length])); for (const s of da) { const [a, b] = s.split(',').map(Number); if (!da.has(b + ',' + a)) aus.set(a, b); } return aus; };

/** Festes Tuch hängt von Brust und Schulterblatt gerade herunter: Je Zentimeter gibt es höchstens 0,15 % nach, die Taille zeichnet sich nur an. Halbmesser nach Höhe und Winkel. */
function haengeform(t) {
  const huelle = spannweite(t.P), HOCH = 1.31, AZ = 72, tafel = []; for (let z = 0; z < 56; z++) tafel.push(Array.from({ length: AZ }, (_, j) => Math.max(huelle(HOCH - z * .01, j / AZ * 2 * Math.PI), (tafel[z - 1]?.[j] ?? 0) * .9985)));
  return (y, a) => { const z = klemme((HOCH - y) / .01, 0, 54.99), j = ((a / (2 * Math.PI) + 1) % 1) * AZ, u = Math.floor(z), v = Math.floor(j) % AZ, f = z - u, g = j - Math.floor(j), w = (Math.floor(j) + 1) % AZ; return (tafel[u][v] * (1 - g) + tafel[u][w] * g) * (1 - f) + (tafel[u + 1][v] * (1 - g) + tafel[u + 1][w] * g) * f; };
}
/** Körper für die Stoffrechnung: Mulden unter Brust, Kreuz und Gesäss sind gefüllt. Weiches Rechentuch legte sich sonst wie eine Folie hinein, Segeltuch überspannt sie. */
export function haengekoerper(t) {
  const spann = haengeform(t), P = [], G = [];
  t.P.forEach((p, i) => {
    const w = stufe(1.33, 1.24, p[1]) * stufe(.7, .78, p[1]) * (Math.abs(p[0]) < .24 ? 1 : 0), a = winkel(p), r = radius(p);
    // Unter der Hüfte bewegt sich die gefüllte Fläche wie der Schoss darüber, sonst stiesse der ausgestellte Schenkel in der Startlage durch.
    P.push(w ? am(a, r + w * Math.max(0, spann(p[1], a) - .013 * stufe(.97, .88, p[1]) - r), p[1]) : [...p]); G.push(w > .5 && p[1] < HUEFTE + .06 ? schossgewichte(P[i], t.G[i]) : t.G[i]);
  });
  // Von der Brust abwärts ein geschlossener Mantel im Mass der gespannten Fläche: Zwischen den Beinen ist der Körper offen, dort fiele das Tuch in den Spalt.
  const nah = raster(t.P), F = [], B = 72, H = 20, ab = P.length;
  for (let j = 0; j <= H; j++) for (let i = 0; i < B; i++) { const y = 1.27 - .49 * j / H, a = i / B * 2 * Math.PI - Math.PI, p = am(a, spann(y, a) - .006, y); P.push(p); G.push(schossgewichte(p, gewichte(nah(p, 6), t.G))); if (j) { const n = (i + 1) % B, q = ab + j * B; F.push([q - B + i, q - B + n, q + n, q + i]); } }
  return { P, G, F: [...t.F, ...F] };
}

/** D1818: Weite des Ärmels je Abstand von der Körpermitte (m, Bindepose) gegen den geraden Schnitt, abgelesen aus g150-brachgaengerin-studie-01 (vorn und seitlich). Der Ellenbogen liegt bei 0,415. */
export const AERMELFORM = [[.2, .97], [.27, .87], [.345, 1.16], [.415, 1.1], [.5, 1.02], [.57, 1.15], [.62, 1.14]];
const armweite = (form, s) => { if (!form) return 1; let k = 1; while (k < form.length - 1 && form[k][0] < s) k++; const [a, b] = [form[k - 1], form[k]]; return a[1] + (b[1] - a[1]) * stufe(a[0], b[0], s); };
export function feldjacke(t, form) {
  const halsrand = ([x, y, z]) => 1.489 - .012 * stufe(.02, .09, z) - .03 * stufe(.03, 0, z) * Math.max(0, 1 - Math.abs(x) / .07) - y;
  const roh = t.F.filter(q => { const m = [0, 1, 2].map(k => q.reduce((s, i) => s + t.P[i][k], 0) / 4), s = Math.abs(m[0]); return s > .165 && m[1] > 1.25 ? s < ENDE : s < .3 && m[1] > HUEFTE && halsrand(m) > 0; });
  const v = verdichte(roh, t.P); let F = v.F, P = v.P.map(p => [...p]);
  // Vorn offen: Die Mittelnaht wird aufgetrennt, die linke Seite bekommt eigene Ecken.
  const links = new Map(); P.forEach((p, i) => { if (Math.abs(p[0]) < 2e-3 && p[2] < 0) links.set(i, 0); }); for (const i of links.keys()) { links.set(i, P.length); P.push([...P[i]]); }
  F = F.map(q => q.reduce((s, i) => s + P[i][0], 0) < 0 ? q.map(i => links.get(i) ?? i) : q); const seite = new Map([...links].flatMap(([a, b]) => [[a, 1], [b, -1]]));
  const N = nachbarn(F, P.length), rand = kanten(F), kante = new Set([...rand].flat());
  // Segeltuch spannt sich über Mulden, noch straffer als Wolle.
  for (let r = 0; r < 16; r++) P = P.map((p, i) => { const g = N[i].filter(j => !kante.has(i) || kante.has(j)), w = .5 * (p[1] < 1.25 ? 1 : stufe(.24, .15, Math.abs(p[0]))) + (kante.has(i) ? .2 : 0); return p.map((a, k) => k === 0 && seite.has(i) ? a : a + w * (g.reduce((s, j) => s + P[j][k], 0) / g.length - a)); });
  const spann = haengeform(t), nah = raster(t.P);
  P = P.map(p => { const w = stufe(1.31, 1.24, p[1]) * (Math.abs(p[0]) < .24 ? 1 : 0); if (!w) return p; const a = winkel(p), r = radius(p); return am(a, r + w * Math.max(0, spann(p[1], a) - r), p[1]); });
  const n0 = normalen(F, P), oben = P.map(p => gewichte(nah(p, 6), t.G)), start = [], schnitt = [], halt = [], G = [];
  P.forEach((p, i) => {
    const s = Math.abs(p[0]), armteil = stufe(.15, .21, s) * stufe(1.2, 1.28, p[1]), luft = .021 - .008 * armteil, [, b] = nah(p, 1)[0], tief = p.reduce((a, v, k) => a + (v - t.P[b][k]) * t.N[b][k], 0); let q = p.map((v, k) => v + t.N[b][k] * Math.max(0, luft - tief) * .7 + n0[i][k] * luft * .4);
    const auf = seite.get(i) ?? Math.sign(p[0]), vorn = p[2] < MITTE ? stufe(.13, 0, s) * (1 - armteil) : 0; q[0] += auf * vorn * (.038 + .012 * stufe(1.2, 1.42, p[1])); // Der Pullover zeigt sich zwischen den Kanten.
    const bund = p[1] > 1.25 ? stufe(ENDE - .03, ENDE - .015, s) : 0, weit = 1.07 - .04 * bund;
    const mehr = 1 + (armweite(form, s) - 1) * armteil; if (mehr !== 1) q = [q[0], ARM.y + (q[1] - ARM.y) * mehr, ARM.z + (q[2] - ARM.z) * mehr];
    start.push(q); schnitt.push(armteil > .5 ? [q[0] * 1.05, ARM.y + (q[1] - ARM.y) * weit, ARM.z + (q[2] - ARM.z) * weit] : [q[0] * weit, 1.2 + (q[1] - 1.2) * 1.02, MITTE + (q[2] - MITTE) * weit]);
    halt.push(Math.max(bund, (1 - armteil) * stufe(.07, .025, halsrand(p)))); G.push(schossgewichte(p, oben[i]));
  });
  // Schoss: Der untere Rand läuft in Reihen weiter, weit genug für Gesäss und Oberschenkel.
  let kette = [...rand].filter(([a, b]) => start[a][1] < 1 && start[b][1] < 1 && Math.abs(P[a][1] - P[b][1]) < .02 && !(seite.has(a) && seite.has(b)) && Math.abs(P[a][0]) < .3), folge = new Map(kette), ziele = new Set(folge.values()), a0 = [...folge.keys()].find(a => !ziele.has(a)), ring = [a0]; while (folge.has(ring.at(-1))) ring.push(folge.get(ring.at(-1)));
  const y0 = ring.map(i => start[i][1]), w00 = ring.map(i => winkel(start[i])); let r0 = ring.map(i => radius(start[i])), vorher = ring; const r00 = r0;
  for (let z = 1; z <= REIHEN; z++) {
    // Nach unten springen die Vorderkanten etwas zurück. Gerade geschnitten fielen sie am Saum übereinander und zogen ihn zusammen.
    const f = z / REIHEN, reihe = [], w0 = w00.map(w => w + Math.sign(w) * .07 * f * Math.exp(-((w / .45) ** 2))); r0 = ring.map((_, j) => { const y = y0[j] + (SAUM - y0[j]) * f; return Math.max(r0[j] + .0006, spann(y, w0[j]) + .026 + .008 * f); }); r0 = r0.map((r, j) => .5 * r + .25 * ((r0[j - 1] ?? r) + (r0[j + 1] ?? r)));
    ring.forEach((_, j) => { const y = y0[j] + (SAUM - y0[j]) * f, p = am(w0[j], r0[j], y); reihe.push(start.length); start.push(p); { const weit = 1.07 + .03 * f, s = am(w0[j], r00[j] + (r0[j] - r00[j]) * stufe(0, .5, f), y); schnitt.push([s[0] * weit, 1.2 + (y - 1.2) * 1.01, MITTE + (s[2] - MITTE) * weit]); } halt.push(0); G.push(schossgewichte(p, G[ring[j]])); });
    for (let j = 0; j + 1 < ring.length; j++) F.push([vorher[j + 1], vorher[j], reihe[j], reihe[j + 1]]); vorher = reihe;
  }
  // Bildkarte in Metern wie bei der Strickjacke: Rumpf nach Winkel und Höhe, Ärmel nach Winkel und Länge.
  const karte = F.map(q => { const arm = q.reduce((s, i) => s + (start[i][1] > 1.25 ? Math.abs(start[i][0]) : 0), 0) / 4 > .19, w = q.map(i => arm ? Math.atan2(start[i][1] - ARM.y, ARM.z - start[i][2]) : winkel(start[i])), a = w[0]; return q.map((i, j) => { let d = w[j]; if (d - a > Math.PI) d -= 2 * Math.PI; if (a - d > Math.PI) d += 2 * Math.PI; return arm ? [2 + Math.sign(start[i][0]) + d * .062, Math.abs(start[i][0])] : [d * .17, start[i][1]]; }); });
  return { F, start, schnitt, halt, G, karte };
}

/** Schultertuch: ein Stück der Jackenfläche, 1 cm darüber, unten ausgefranst, unter den Achseln offen. Es ruht am Hals und fällt über die Schultern. */
export function schultertuch(jacke) {
  const N = normalen(jacke.F, jacke.start), P = jacke.start, tief = p => { const s = Math.abs(p[0]), f = krume(p, .03, 4) - .5; return Math.max((p[2] < MITTE ? 1.335 : 1.29) + .028 * f - p[1], s - .232 - .02 * f, stufe(.13, .18, s) * (1.392 + .02 * f) + (1 - stufe(.13, .18, s)) * 1.2 - p[1], p[2] < 0 ? .062 + .01 * f - s : -1); };
  const wahl = jacke.F.map((_, i) => i).filter(i => tief([0, 1, 2].map(k => jacke.F[i].reduce((s, e) => s + P[e][k], 0) / 4)) < 0), nr = new Map(), von = [], F = wahl.map(i => jacke.F[i].map(e => nr.get(e) ?? (nr.set(e, von.length), von.push(e), von.length - 1)));
  const start = von.map(e => P[e].map((v, k) => v + N[e][k] * .011)), s0 = von.map(e => jacke.schnitt[e]);
  return { F, start, schnitt: s0.map(([x, y, z]) => [x * 1.02, 1.42 + (y - 1.42) * 1.02, MITTE + (z - MITTE) * 1.03]), halt: von.map(e => jacke.halt[e] > .5 && Math.abs(P[e][0]) < .2 ? 1 : 0), G: von.map(e => jacke.G[e]), karte: wahl.map(i => jacke.karte[i]) };
}

/** Abgelegte Kapuze: ein leerer Beutel, oben flach an den Kragen geheftet, unten mit einer Naht geschlossen. In der Rechnung sackt er in sich zusammen. */
export function kapuze(jacke) {
  const RUND = 40, TIEF = 17, OBEN = 1.488, LANG = .185, HALBBREIT = .15, nah = raster(jacke.start), start = [], schnitt = [], halt = [], F = [], karte = [];
  /** Rücken der Jacke an der Stelle (x, y): der hinterste Punkt in der Nähe. */
  const ruecken = (x, y) => { let z = -9; for (const p of jacke.start) if (p[2] > 0 && Math.abs(p[0] - x) < .03 && Math.abs(p[1] - y) < .025) z = Math.max(z, p[2]); return z > -9 ? z : .12; };
  const reihen = [];
  for (let j = 0; j <= TIEF; j++) {
    const v = j / TIEF, breit = HALBBREIT * (.86 + .14 * Math.sin(Math.PI * Math.min(1, 1.1 * v))) * (1 - (.93 * v) ** 4.5) ** .5, dick = .008 + .038 * Math.sin(Math.PI * Math.min(1, v ** .8)) ** .8, y = OBEN - LANG * v, reihe = [], unten = j === TIEF;
    for (let i = 0; i < RUND; i++) {
      if (unten && i > RUND / 2) { reihe.push(reihe[RUND - i]); continue; } // Naht: vorn und hinten teilen sich die Ecken.
      const w = i / RUND * 2 * Math.PI, x = breit * Math.cos(w), tief = unten ? 0 : dick * Math.sin(w), z = ruecken(x * .9, y) + .02 + dick + tief, p = [x, y - .012 * (x / HALBBREIT) ** 2 * (1 - v), z];
      reihe.push(start.length); start.push(p); schnitt.push([p[0] * 1.12, OBEN + (p[1] - OBEN) * (1.02 + .2 * Math.max(0, Math.sin(w)) ** .5), .16 + (z - .16) * 1.2]); halt.push(j ? 0 : 1);
    }
    reihen.push(reihe);
  }
  for (let j = 0; j < TIEF; j++) for (let i = 0; i < RUND; i++) { const n = (i + 1) % RUND, q = [reihen[j][i], reihen[j][n], reihen[j + 1][n], reihen[j + 1][i]], e = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([a, b]) => [4 + a * .0155, b * LANG / TIEF]); if (new Set(q).size < 4) { const k = [0, 1, 2, 3].filter(a => q.indexOf(q[a]) === a); if (k.length < 3) continue; F.push(k.map(a => q[a])); karte.push(k.map(a => e[a])); } else { F.push(q); karte.push(e); } }
  return { F, start, schnitt, halt, G: start.map(p => gewichte(nah(p, 5), jacke.G)), karte };
}
