/**
 * D923: Schnitt der Brachgängerin für die Stoffsimulation: offene Feldjacke aus Segeltuch bis über die Hüfte und ein ausgefranstes Schultertuch
 * darüber. Vorbild ist das eigene Zielbild G-150. Gleicher Weg wie bei der Magd (`kleidbau.mjs`, `FIGUR=brachgaengerin`). Meter, Bindepose, vorn −z.
 */
import { gewichte, normalen, raster, spannweite, verdichte, verfeinere } from './kleidbau.mjs';
import { Grund, falle, STOFF } from './stofffall.mjs';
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
export function schultertuch(jacke, form) {
  if (form) return schulterbahn(PASSE, false);
  const N = normalen(jacke.F, jacke.start), P = jacke.start, tief = p => { const s = Math.abs(p[0]), f = krume(p, .03, 4) - .5; return Math.max((p[2] < MITTE ? 1.335 : 1.29) + .028 * f - p[1], s - .232 - .02 * f, stufe(.13, .18, s) * (1.392 + .02 * f) + (1 - stufe(.13, .18, s)) * 1.2 - p[1], p[2] < 0 ? .062 + .01 * f - s : -1); };
  const wahl = jacke.F.map((_, i) => i).filter(i => tief([0, 1, 2].map(k => jacke.F[i].reduce((s, e) => s + P[e][k], 0) / 4)) < 0), nr = new Map(), von = [], F = wahl.map(i => jacke.F[i].map(e => nr.get(e) ?? (nr.set(e, von.length), von.push(e), von.length - 1)));
  const start = von.map(e => P[e].map((v, k) => v + N[e][k] * .011)), s0 = von.map(e => jacke.schnitt[e]);
  return { F, start, schnitt: s0.map(([x, y, z]) => [x * 1.02, 1.42 + (y - 1.42) * 1.02, MITTE + (z - MITTE) * 1.03]), halt: von.map(e => jacke.halt[e] > .5 && Math.abs(P[e][0]) < .2 ? 1 : 0), G: von.map(e => jacke.G[e]), karte: wahl.map(i => jacke.karte[i]) };
}

/** Abgelegte Kapuze: ein leerer Beutel, oben flach an den Kragen geheftet, unten mit einer Naht geschlossen. In der Rechnung sackt er in sich zusammen. */
export function kapuze(jacke, form) {
  if (form) return schulterbahn(UMSCHLAG, true);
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

/**
 * D1836 · G150 Ganzfigur, Draufsicht aus Vorder-, Rücken- und rechtem Seitenriss.
 * Halbe Querschnitte vom Rücken zur vorderen Öffnung. Je Punkt [Abstand von der
 * Mitte in mm, Bildzeile, Tiefe in mm]. Profilspalte 572 an der Schulterachse
 * z=54 mm, 3,107 mm/px. Verdeckte Tiefen folgen der gefallenen Jacke (D1825).
 * Die Bindeschulter liegt bei 1418 mm, in Studienhaltung 1421 mm über der Sohle.
 * Beide Lagen ruhen zuerst am Rumpf. Erst nach dem Fall übernimmt das Tuch
 * die Gewichte der Jacke, damit die hochgestellten Arme die Vorlage nicht spreizen.
 */
const UMSCHLAG = [
  // Halsansatz, nach innen sichtbarer Rand, Bruch, Außenblatt bis zur stumpfen Spitze und Rückschlag.
  [[0,94,129],[49,94,119],[78,94,92],[87,94,62],[87,94,30],[76,96,-12],[53,103,-43],[14,113,-62]],
  [[0,82,119],[53,81,114],[88,79,91],[104,78,66],[103,78,25],[91,82,-18],[61,95,-52],[12,112,-68]],
  [[0,80,150],[62,80,143],[104,80,123],[122,79,87],[126,81,40],[111,86,-10],[69,97,-56],[12,112,-73]],
  [[0,83,180],[72,83,174],[122,84,145],[144,85,109],[145,87,48],[129,92,-14],[81,101,-57],[11,113,-77]],
  [[0,91,212],[79,91,202],[137,92,170],[163,93,119],[157,95,54],[141,96,-15],[87,103,-62],[12,114,-80]],
  [[0,100,232],[80,100,222],[138,100,187],[170,98,133],[162,98,66],[144,98,-9],[89,105,-61],[12,115,-80]],
  [[0,112,251],[78,111,240],[132,109,203],[163,106,146],[160,100,81],[142,100,2],[90,106,-57],[13,116,-78]],
  [[0,125,249],[71,124,238],[121,119,205],[152,112,154],[153,102,97],[137,100,21],[88,106,-50],[15,116,-74]],
  [[0,138,232],[60,136,221],[108,129,196],[136,118,163],[142,104,115],[127,99,42],[84,105,-43],[18,115,-70]],
  [[0,148,204],[46,145,197],[86,137,184],[115,124,170],[126,107,132],[112,98,64],[77,104,-37],[21,114,-66]],
  [[0,152,179],[38,148,179],[73,140,175],[100,126,167],[106,110,151],[94,97,87],[67,102,-31],[25,112,-61]],
];
const PASSE = [
  [[0,95,132],[33,95,129],[60,95,120],[82,94,111],[96,93,95],[100,92,75],[100,92,51],[97,93,25],[90,95,4],[80,97,-14],[67,100,-32],[49,104,-48]],
  [[0,106,150],[44,106,153],[86,105,150],[116,102,136],[137,100,114],[150,98,89],[153,97,53],[144,98,20],[128,101,-9],[111,104,-31],[87,106,-48],[59,109,-60]],
  [[0,120,151],[57,120,157],[107,119,154],[146,115,140],[176,110,121],[191,106,95],[197,105,51],[185,107,14],[162,111,-19],[140,116,-49],[105,115,-64],[71,113,-67]],
  [[0,135,152],[68,135,158],[127,132,147],[167,129,135],[200,124,120],[220,116,94],[224,114,52],[215,117,12],[192,122,-18],[155,128,-56],[114,124,-75],[80,116,-70]],
  [[0,150,155],[76,148,160],[143,145,149],[181,142,135],[211,136,118],[233,130,92],[244,125,54],[231,129,10],[208,135,-18],[166,141,-54],[125,132,-80],[85,118,-72]],
];
/** Zwischen den Messquerschnitten kubisch interpolieren. Die beiden Hälften teilen die ganze Mittelkante. */
function schulterbahn(reihen, kapuze) {
  const start = [], halt = [], F = [], karte = [], G = [], uv = [];
  const halb = 2 * (reihen[0].length - 1), breit = 2 * halb + 1, tief = (reihen.length - 1) * (kapuze ? 1 : 2);
  const zwischen = (liste, t) => {
    const i = Math.floor(t), f = t - i, [a,b,c,d] = [-1,0,1,2].map(j => liste[klemme(i + j, 0, liste.length - 1)]);
    return b.map((x, k) => x + .5 * f * (c[k] - a[k] + f * (2*a[k] - 5*x + 4*c[k] - d[k] + f * (3*(x-c[k]) + d[k]-a[k]))));
  };
  for (let j = 0; j <= tief; j++) for (let i = -halb; i <= halb; i++) {
    const [x, zeile, z] = zwischen(reihen.map(r => zwischen(r, Math.abs(i) / 2)), j * (reihen.length - 1) / tief);
    const bogen = kapuze ? 0 : (i > 0 ? 1 : -1) * stufe(halb - 6, halb, Math.abs(i)) * stufe(.5, 1, j/tief) * 2;
    const p = [Math.sign(i) * x / 1000, (577 - zeile + bogen) * .003107 - .003, z / 1000], e = start.length;
    start.push(p); G.push([['spine_03', 1]]);
    // Am Hals eingenäht. Der Umbruch und die abgelesene Saumlinie führen den Fall weich
    // (Rückstellterm des vorhandenen Lösers), die Felder dazwischen sind frei.
    halt.push(!j || kapuze && Math.abs(i) === halb ? 1 :
      kapuze ? j === 2 || j === 10 ? .32 : 0 : j === tief ? .3 : 0);
    uv.push(kapuze ? [4.5 + i * .023, j * .019] : [i * .019, 1.505 - j * .024]);
    if (i > -halb && j) {
      const q = [e - breit - 1, e - 1, e, e - breit];
      F.push(q); karte.push(q.map(k => uv[k]));
    }
  }
  return { F, start, schnitt: start, halt, G, karte };
}

/** D1839. G150, Z. 142–282. Vorn 4 Bildpunkte Luft, zum Schoß hin
 * rund 35. Die beiden Belege liegen neben dieser offenen Kante. */
export const leiste = y => .013 + .019 * stufe(1.31,1.08,y) + .023 * stufe(1.07,.914,y);

/** Die alte Passe ist der Grundschnitt für Armloch und Schulter. Vom
 * Passenschnitt an drei neue Bahnen bis zum Saum. Die Nahtpunkte werden
 * geteilt, auch zwischen Vorder- und Rückenbahn sowie den Ärmelhälften.
 * Maße in m im Stand, Fadenlängen im geschlossenen, unbelasteten Schnitt. */
export function feldbahnen(form, darunter, gelenk) {
  const { P, G } = form, uv = [], F = [], karte = [];
  form.F.forEach((q,i) => {
    const feld = form.karte[i];
    q.forEach((e,j) => uv[e] = feld[j]);
    if (feld.some(([u,v]) => u > .7 || v > 1.31)) {
      F.push(q); karte.push(feld);
    }
  });
  const rand = kanten(F), anschluss = [...rand.keys()].filter(i => uv[i][1] > 1.29 && uv[i][1] <= 1.31);
  const an = anschluss.find(i => P[i][0] < 0 && !anschluss.some(j => rand.get(j) === i));
  const ring = [an];
  while (anschluss.includes(rand.get(ring.at(-1)))) ring.push(rand.get(ring.at(-1)));
  if (ring.length < 100) throw Error('Passenschnitt nicht durchgehend');
  // Bogenlänge über beide Seitennähte. Die Stufen des alten Quadnetzes
  // werden in der Zugabe der Passe ausgeglichen.
  const lauf = [0], ende = ring.length-1;
  for (let j=1; j<=ende; j++) lauf.push(lauf[j-1]+Math.hypot(...P[ring[j]].map((v,c)=>v-P[ring[j-1]][c])));
  // D1841. An der ausgestellten Hüfte ist der nächste Punkt oft
  // eine Manschette. Die Seitenbahnen hängen an Taille und Becken.
  const rumpf = P.map((_,i)=>i).filter(i=>uv[i]?.[0]<.7 &&
    G[i].every(([name])=>!/arm|hand/.test(name)));
  const nah = raster(rumpf.map(i=>P[i])), traeger = rumpf.map(i=>G[i]);
  const neu = verdichte(F,P);
  const g = neu.von.map(i=>G[i]), p = neu.von.map(i=>[...P[i]]);
  const id = new Map(neu.von.map((e,i)=>[e,i]));
  const zugabe = [], halt = [];

  for (let i=0; i<p.length; i++) {
    const [u,v] = uv[neu.von[i]], q = p[i], s = Math.sign(q[0]), arm = u > .7;
    // Mehrweite der Armkugel aus der fehlenden Breite bei Z. 160.
    const a = gelenk('upperarm_'+(s>0?'r':'l')), b = gelenk('lowerarm_'+(s>0?'r':'l'));
    const o = q.reduce((w,x,c)=>w+(x-a[c])*(b[c]-a[c]),0) / b.reduce((w,x,c)=>w+(x-a[c])**2,0);
    const armloch = stufe(.12,.17,Math.abs(q[0]))*stufe(.12,.35,o)*stufe(.91,.55,o);
    q[0] += .017*s*armloch;
    // G150 Detail Ellenbogen. Die rückwärtige Bahn ist länger als
    // der innere Bogen. Die Zugabe staut sich über dem Umschlag.
    const hinten = arm ? stufe(.035,.16,Math.abs(u-2-s)) : 0;
    const beuge = arm ? stufe(.32,.405,v)*stufe(.59,.53,v) : 0;
    // Die Falte an der Beuge braucht die Zugabe längs des Ärmels.
    // Quer nahm sie im ersten Fall auch 7 % Umfang am Ellenbogen zu.
    const mehr = beuge*(.009+.016*hinten);
    if (arm) {
      const h = gelenk('hand_'+(s>0?'r':'l'));
      const achse = h.map((x,j)=>x-a[j]), l = Math.hypot(...achse);
      const weg = q.reduce((w,x,j)=>w+(x-b[j])*achse[j]/l,0);
      const ell = stufe(.058,.024,Math.abs(weg)), unter = stufe(.065,.024,Math.abs(weg-.093));
      q[0] -= (q[0]-b[0]-weg*achse[0]/l)*(.045*ell+(s<0?.075:0)*unter);
      q[2] -= (q[2]-b[2]-weg*achse[2]/l)*(.025*ell+(s>0?.047:0)*unter);
    }
    zugabe.push(q.map((x,c)=>x+mehr*(x-b[c])));
    halt.push(arm ? Math.max(stufe(.57,.61,v),1-.76*beuge) : 1);
  }
  const breite = a => .17 * (a>Math.PI ? a-2*Math.PI : a);
  let vorher = ring.map(e=>id.get(e));
  const zeilen = 42;
  for (let z=1; z<=zeilen; z++) {
    const r = z/zeilen, reihe = [], y = 1.31-(1.31-.914)*r;
    const tafel = j => {
      const t = lauf[j]/lauf[ende], winkel = leiste(y)/.17;
      return winkel + t*(2*Math.PI-2*winkel);
    };
    for(let j=0; j<=ende; j++) {
      const a = tafel(j), v = Math.min(a,2*Math.PI-a);
      // Taille und ausgestellte Hüfte, Profilspalten 531–615.
      const taille = stufe(1.13,1.31,y), huefte = stufe(1.13,.914,y);
      // G150 Z. 155/180/200/220/250. Die Seitenkante liegt im
      // Bild nur 3–4 px weiter innen als unter der Achsel.
      // An der Achsel berührt die Seitenbahn den hängenden
      // Ärmel. Der äußere Bogen von G150 Z. 155–180 ist dort
      // vom Ärmel verdeckt. Die Falte läuft zur Taille hin aus.
      const achsel = stufe(1.17,1.255,y)*stufe(1.32,1.29,y)*stufe(.75,.98,Math.abs(Math.sin(a)));
      // D1841. Fehlende halbe Weite D1845 im Stand Z. 220/250
      // (21/37 mm). Keile ab der Taille, die Zugabe endet an der
      // Hüfte, damit der untere Rand nicht weiter absteht.
      const keil = .064*stufe(1.19,1.064,y);
      const x = .165+.003*taille+.037*huefte-.013*achsel+keil;
      const tief = .130+.004*taille+.024*huefte;
      const q = [-Math.sin(a)*x, y+.014*stufe(.55,.36,v)*huefte**3,
        .023+.021*huefte-tief*Math.cos(a)-.009*stufe(.82,.24,v)*huefte];
      const oben = p[id.get(ring[j])], f = stufe(0,.47,r);
      q[0] += (oben[0]+Math.sin(tafel(j))*.168)*(1-f);
      q[1] += (oben[1]-1.31)*(1-r);
      q[2] += (oben[2]-.023+.134*Math.cos(a))*(1-f);
      // Lange Züge unter der Passe bei Sp. 201, 211 und 271.
      // Die Zugabe läuft vor dem Taschenansatz aus.
      const zug = (mitte,b) => Math.exp(-(((v-mitte-.11*r)/b)**2));
      q[2] -= stufe(.0,.17,r)*stufe(.75,.49,r)*(.006*zug(.62,.085)+.004*zug(.89,.095));
      reihe.push(p.length); p.push(q);
      zugabe.push(q.map((w,c)=> w+(w-[0,1.13,.023][c])*.018*f));
      halt.push(.055+.26*stufe(.7,.28,v));
      g.push(schossgewichte(q,gewichte(nah(q,6),traeger)));
      if(j) {
        neu.F.push([vorher[j],vorher[j-1],reihe[j-1],reihe[j]]);
        const feld = [j,j-1,j-1,j].map((e,k)=>{
          const h = k<2 ? y+.396/zeilen : y, w = leiste(h)/.17;
          return [-breite(w+lauf[e]/lauf[ende]*(2*Math.PI-2*w)),h];
        });
        if(feld[0][0]*feld[1][0]<0) for(const v of feld) if(v[0]<0) v[0]+=2*Math.PI*.17;
        karte.push(feld);
      }
    }
    vorher = reihe;
  }
  const grund = new Grund();
  for (const k of darunter) grund.dazu(k.F,Float64Array.from(k.P.flat()));
  const fall = falle('feldjacke',{info:{F:neu.F,schnitt:zugabe,halt,z:p.length},P:Float64Array.from(p.flat())},
    grund,{...STOFF.feldjacke,imStand:0},.20);
  const jacke = {F:neu.F,G:g,karte,P:p.map((_,i)=>Array.from(fall.subarray(3*i,3*i+3)))};
  jacke.fein = aermelfall(jacke);
  return jacke;
}


/** D1845. Zweiter Fall nur im Ärmel. Die abgelesenen Querzüge in
 * G150 (Z. 172, 183, 191, 197, 201, 208, 216, 223, 229, 236, 242,
 * 246, 251) bestimmen Lage und Schräglauf der Stauchung. In der
 * Ellenbeuge und über dem Aufschlag sind die Abstände am kleinsten.
 * Maße auf der Ärmelbahn in mm, Steigung je Meter Umfang. */
function aermelfall(k) {
  const brueche = [[274,.10],[309,-.11],[339,.16],[354,-.07],[373,.11],[390,-.10],
    [421,.15],[450,-.11],[467,-.045],[489,.105],[512,-.12],[527,.08],[546,.05]];
  const wahl=k.karte.flatMap((q,f)=>q.every(([u,v])=>u>.7 && v>.225 && v<.592)?[f]:[]);
  const v=verdichte(wahl.map(i=>k.F[i]),k.P);
  const a=verfeinere({...v,G:v.von.map(i=>k.G[i]),karte:wahl.map(i=>k.karte[i])},v.P,true);
  const N=normalen(a.F,a.P), uv=[], halt=[], schnitt=[];
  a.F.forEach((q,f)=>q.forEach((e,j)=>uv[e]=a.karte[f][j]));
  // Die Ärmelinnenseite liegt zwischen Rumpf und Arm. Beim zweiten
  // Fall wechselte die nächstgelegene Fläche vom Arm zum Brustkorb.
  // Auf der schon gefallenen Bahn bleiben, mit einer halben Stoffdicke
  // Spielraum nach innen. Der Index der Kontaktstelle folgt der Masche.
  const auflage = a.P, dick = STOFF.feldjacke.dick;
  const grund = { ebene(x,y,z,E,j) {
    const i=j/6, p=auflage[i], n=N[i];
    for(let c=0;c<3;c++) { E[j+c]=p[c]-1.5*dick*n[c]; E[j+3+c]=n[c]; }
  }};
  a.P=a.P.map((p,i)=>{
    const [u,y]=uv[i], x=Math.abs(u-Math.round(u)), innen=stufe(.15,.035,x);
    const frei=stufe(.252,.31,y)*stufe(.565,.54,y);
    const falte=brueche.reduce((z,[ort,m])=>{
      const d=(y-.001*ort-(x-.10)*m)/.007;
      return z+(1-2*d*d)*Math.exp(-d*d);
    },0);
    // Fadenlänge aus den Querschnitten der Falten (etwa 1 px
    // Hub auf 5–9 px Weg). Quer bleibt das Maß am Arm erhalten.
    const zugabe=.055;
    schnitt.push([p[0],p[1]+(p[1]-1.15)*zugabe,p[2]]);
    halt.push(1-.70*frei);
    return p.map((w,j)=>w+N[i][j]*frei*(.0028+.0012*innen)*falte);
  });
  const P=falle('Ärmel',{info:{F:a.F,schnitt,halt,z:a.P.length},P:Float64Array.from(a.P.flat())},
    grund,{...STOFF.feldjacke,...STOFF.feldjacke.fein,selbst:0,imStand:0},.12);
  // Der erste Fall trägt den Ärmel im Spiel, der zweite liefert
  // nur die Falten für die Differenzkarte gegen das Spielnetz.
  return {steh:P,uv:uv.flat(),idx:a.F.flatMap(([i,j,l,m])=>[i,j,l,i,l,m])};
}
