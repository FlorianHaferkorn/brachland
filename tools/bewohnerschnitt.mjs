/**
 * D929: Schnitte für Bursche, Wirt und die Alte zur Stoffrechnung (`kleidbau.mjs`, `FIGUR=<name>`). Vorbild sind ihre Ganzkörperbilder unter
 * `docs/bilder/zielbild/g150-*-ganz-01.jpg`: Leinen- und Wollhemd, Arbeitshose über dem Stiefel, offene Weste, Strickjacke, Rock. Meter, Bindepose, vorn −z.
 */
import { gewichte, koerperform, normalen, raster, spannweite, verdichte } from './kleidbau.mjs';

const klemme = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), stufe = (a, b, v) => { const t = klemme((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const MITTE = .02, winkel = p => Math.atan2(p[0], -(p[2] - MITTE)), radius = p => Math.hypot(p[0], p[2] - MITTE), am = (a, r, y) => [Math.sin(a) * r, y, MITTE - Math.cos(a) * r];
/** Skelett, Körper und Teile je Figur. Alter auf MPFBs Reihe zwischen jung (25) und alt (90), Fülle zwischen Durchschnitt und schwer. */
export const BEWOHNER = {
  bursche: { skelett: 'public/figuren/held/m-bauer.glb', koerper: koerperform(0, 0, 'male'), baue: t => { const hose = beinkleid(t), hemd = oberteil(t, { aermel: t.mass.elle + .035, luft: .017, bauschen: 1.07 }); return { hemd, hose }; } },
  wirt: { skelett: 'public/figuren/held/m-bauer.glb', koerper: koerperform(.48, .6, 'male'), baue: t => { const hose = beinkleid(t), hemd = oberteil(t, { aermel: t.mass.hand - .012, luft: .014, bauschen: 1.05 }); return { hemd, weste: weste(t), hose }; } },
  // D1353: Der Förster ist schlank, Hemd und Weste fallen lockerer als beim Wirt. D1354: Die Schmiedin hat die kräftige Muskelform, Ärmel bis unter den Ellbogen.
  foerster: { skelett: 'public/figuren/held/m-bauer.glb', koerper: koerperform(.5, 0, 'male'), baue: t => { const hose = beinkleid(t), hemd = oberteil(t, { aermel: t.mass.hand - .012, luft: .017, bauschen: 1.06 }); return { hemd, weste: weste(t), hose }; } },
  schmiedin: { skelett: 'public/figuren/held/w-bauer.glb', senken: .84, koerper: koerperform(.3, .15, 'female', .55), baue: t => { const hose = beinkleid(t), hemd = oberteil(t, { aermel: t.mass.elle + .04, luft: .016, bauschen: 1.06 }); return { hemd, hose, lederschuerze: lederschuerze(t, [...hemd.start, ...hose.start]) }; } },
  alte: { skelett: 'public/figuren/held/w-bauer.glb', senken: .84, koerper: koerperform(.78, .05), baue: t => ({ rock: rock(t), strickjacke: oberteil(t, { aermel: t.mass.hand + .004, luft: .02, offen: .05, saum: .85, bauschen: 1.03, hals: .012, unterlage: .012 }) }) },
};
/** Masse aus dem Skelett: Armhöhe und Tiefe, Ellenbogen und Handgelenk (Abstand zur Mitte), Hüftgelenk, Halsansatz, Bund der Hose. */
export const masse = orte => { const o = n => orte.get(n); return { arm: { y: o('upperarm_l')[1], z: (o('upperarm_l')[2] + o('lowerarm_l')[2]) / 2 }, schulter: -o('upperarm_l')[0], elle: -o('lowerarm_l')[0], hand: -o('hand_l')[0], huefte: o('thigh_l')[1], hals: o('neck_01')[1], bund: o('thigh_l')[1] + .012, bein: -o('thigh_l')[0], fuss: o('foot_l')[1] }; };

/** Was unter der Hüfte als ein Stück hängt: am Bund das Becken, unten je Seite der Oberschenkel. */
export function haengegewichte(p, m, oben, anteil = .9) {
  const bein = stufe(m.huefte, m.huefte - .22, p[1]) * anteil, r = stufe(-.1, .1, p[0]), halt = oben ? stufe(m.huefte - .03, m.huefte + .06, p[1]) : 0, s = new Map([['pelvis', (1 - bein) * (1 - halt)], ['thigh_l', bein * (1 - r) * (1 - halt)], ['thigh_r', bein * r * (1 - halt)]]);
  if (halt) for (const [b, w] of oben) s.set(b, (s.get(b) ?? 0) + w * halt); const l = [...s].filter(e => e[1] > 1e-3).sort((a, b) => b[1] - a[1]).slice(0, 4), n = l.reduce((a, b) => a + b[1], 0); return l.map(([b, w]) => [b, w / n]);
}
function nachbarn(F, z) { const N = Array.from({ length: z }, () => new Set()); for (const q of F) q.forEach((a, j) => { const b = q[(j + 1) % q.length]; N[a].add(b); N[b].add(a); }); return N.map(s => [...s]); }
/** Offene Kanten, gerichtet wie die Flächen: Anfang → Ende. */
const kanten = F => { const da = new Set(), aus = new Map(); for (const q of F) q.forEach((a, j) => da.add(a + ',' + q[(j + 1) % q.length])); for (const s of da) { const [a, b] = s.split(',').map(Number); if (!da.has(b + ',' + a)) aus.set(a, b); } return aus; };
const flaechenmitte = (q, P) => [0, 1, 2].map(k => q.reduce((s, i) => s + P[i][k], 0) / q.length);
/** Nimmt Flächen weg, die nur noch mit einer Kante am Stück hängen: Aus ihnen werden Zipfel am Halsausschnitt. */
const ohneZipfel = F => { for (let r = 0; r < 4; r++) { const k = new Set(); for (const q of F) q.forEach((a, j) => k.add(a + ',' + q[(j + 1) % q.length])); const n = F.filter(q => q.filter((a, j) => !k.has(q[(j + 1) % q.length] + ',' + a)).length < 3); if (n.length === F.length) break; F = n; } return F; };
/** Tuch hängt von Brust und Schulterblatt fast gerade herab: Je Zentimeter gibt es `nach` nach. Halbmesser nach Höhe und Winkel. */
function haengeform(t, hoch, nach = .994) {
  const huelle = spannweite(t.P), AZ = 72, tafel = []; for (let z = 0; z < 60; z++) tafel.push(Array.from({ length: AZ }, (_, j) => Math.max(huelle(hoch - z * .01, j / AZ * 2 * Math.PI), (tafel[z - 1]?.[j] ?? 0) * nach)));
  return (y, a) => { const z = klemme((hoch - y) / .01, 0, 58.99), j = ((a / (2 * Math.PI) + 1) % 1) * AZ, u = Math.floor(z), v = Math.floor(j) % AZ, f = z - u, g = j - Math.floor(j), w = (v + 1) % AZ; return (tafel[u][v] * (1 - g) + tafel[u][w] * g) * (1 - f) + (tafel[u + 1][v] * (1 - g) + tafel[u + 1][w] * g) * f; };
}
/** Bildkarte in Metern: Rumpf nach Winkel und Höhe, Ärmel nach Winkel und Länge. Die Naht liegt am Armloch und hinten. */
const rumpfkarte = (F, P, m) => F.map(q => { const arm = q.reduce((s, i) => s + (P[i][1] > m.arm.y - .17 ? Math.abs(P[i][0]) : 0), 0) / q.length > m.schulter + .03, w = q.map(i => arm ? Math.atan2(P[i][1] - m.arm.y, m.arm.z - P[i][2]) : winkel(P[i])), a = w[0]; return q.map((i, j) => { let d = w[j]; if (d - a > Math.PI) d -= 2 * Math.PI; if (a - d > Math.PI) d += 2 * Math.PI; return arm ? [2 + Math.sign(P[i][0]) + d * .06, Math.abs(P[i][0])] : [d * .165, P[i][1]]; }); });

/**
 * Hemd oder Strickjacke. `aermel` = Ende des Ärmels (Abstand zur Mitte), `luft` = Abstand zum Körper, `bauschen` = Überlänge des Rumpfs.
 * Ohne `offen` steckt der Saum im Hosenbund, sonst klaffen die Vorderkanten so weit und der Schoss fällt bis `saum`.
 */
export function oberteil(t, { aermel, luft, bauschen = 1.05, offen = 0, saum = 0, hals = 0, weit = 1.1, unterlage = 0 }) {
  const m = t.mass, unten = offen ? m.huefte + .005 : m.bund - .012, // Die Strickjacke ist rund um den Hals geschnitten: Auf der fast waagerechten Schulter franst ein Schnitt nach Höhe aus.
    rand = offen ? ([x, y, z]) => Math.max(Math.hypot(x, (z - .018) * (z > .018 ? 1.65 : .95)) - .098, m.hals - (z > .018 ? .03 : .085) - y) : ([x, y, z]) => m.hals + .004 - hals + .018 * stufe(.02, .09, z) - .03 * stufe(.03, 0, z) * Math.max(0, 1 - Math.abs(x) / .07) - y, armab = m.arm.y - .17;
  const roh = t.F.filter(q => { const c = flaechenmitte(q, t.P), s = Math.abs(c[0]); return s > m.schulter + .013 && c[1] > armab ? s < aermel : s < .3 && c[1] > unten && rand(c) > 0; }), v = verdichte(ohneZipfel(roh), t.P); let F = v.F, P = v.P.map(p => [...p]);
  const seite = new Map(); if (offen) { const links = new Map(); P.forEach((p, i) => { if (Math.abs(p[0]) < 2e-3 && p[2] < 0) links.set(i, 0); }); for (const i of links.keys()) { links.set(i, P.length); P.push([...P[i]]); } F = F.map(q => q.reduce((s, i) => s + P[i][0], 0) < 0 ? q.map(i => links.get(i) ?? i) : q); for (const [a, b] of links) { seite.set(a, 1); seite.set(b, -1); } }
  const N = nachbarn(F, P.length), rk = kanten(F), kante = new Set([...rk].flat()), arm = (s, y) => stufe(m.schulter, m.schulter + .06, s) * stufe(armab - .05, armab + .03, y);
  for (let r = 0; r < 12; r++) P = P.map((p, i) => { const g = N[i].filter(j => !kante.has(i) || kante.has(j)), w = .5 * (p[1] < armab ? 1 : stufe(m.schulter + .09, m.schulter, Math.abs(p[0]))) + (kante.has(i) ? .2 : 0); return p.map((a, k) => k === 0 && seite.has(i) ? a : a + w * (g.reduce((s, j) => s + P[j][k], 0) / g.length - a)); });
  const hoch = armab + .06, spann = haengeform(t, hoch), nah = raster(t.P), bund = p => offen ? 0 : stufe(unten + .045, unten + .012, p[1]) * (1 - arm(Math.abs(p[0]), p[1]));
  P = P.map(p => { const w = stufe(hoch, hoch - .07, p[1]) * (Math.abs(p[0]) < .26 ? 1 : 0); if (!w) return p; const a = winkel(p), r = radius(p); return am(a, r + w * Math.max(0, spann(p[1], a) - r), p[1]); });
  const n0 = normalen(F, P), oben = P.map(p => gewichte(nah(p, 6), t.G)), start = [], schnitt = [], halt = [], G = [], ymitte = (hoch + unten) / 2;
  P.forEach((p, i) => {
    const s = Math.abs(p[0]), a = arm(s, p[1]), b0 = bund(p), l = (luft - .35 * luft * a) * (1 - .75 * b0), [, b] = nah(p, 1)[0], tief = p.reduce((x, w, k) => x + (w - t.P[b][k]) * t.N[b][k], 0), q = p.map((w, k) => w + t.N[b][k] * Math.max(0, l - tief) * .7 + n0[i][k] * l * .4);
    if (offen && unterlage) { const f = stufe(1.12, 1.07, p[1]) * unterlage, a = winkel(q); q[0] += Math.sin(a) * f; q[2] -= Math.cos(a) * f; }
    if (offen) q[0] += (seite.get(i) ?? Math.sign(p[0])) * (p[2] < MITTE ? stufe(.14, 0, s) * (1 - a) : 0) * offen * (.8 + .4 * stufe(m.huefte, m.arm.y, p[1]));
    const ende = p[1] > armab ? stufe(aermel - .03, aermel - .014, s) : 0, w = weit - (weit - 1.02) * Math.max(ende, b0); start.push(q);
    schnitt.push(a > .5 ? [q[0] * 1.05, m.arm.y + (q[1] - m.arm.y) * w, m.arm.z + (q[2] - m.arm.z) * w] : [q[0] * w, ymitte + (q[1] - ymitte) * bauschen, MITTE + (q[2] - MITTE) * w]);
    halt.push(Math.max(ende, b0 > .7 ? 1 : 0, (1 - a) * stufe(.06, .022, rand(p)))); G.push(offen ? haengegewichte(p, m, oben[i]) : oben[i]);
  });
  if (offen) schoss({ F, P, start, schnitt, halt, G, rk, seite, spann, m, saum, luft: luft + .004 + unterlage, weit });
  // Die offene Strickjacke liegt über dem Rockbund. Schwach gehalten bleibt sie aussen und schlägt nicht um (siehe `weste`).
  if (offen) start.forEach((q, i) => { halt[i] = Math.max(halt[i], Math.abs(q[0]) > m.schulter + .06 && q[1] > armab ? .1 : .17 + .15 * stufe(1.16, 1.06, q[1])); });
  return { F, start, schnitt, halt, G, karte: rumpfkarte(F, start, m) };
}
/** Schoss: Der untere Rand läuft in Reihen bis `saum(a)` weiter, weit genug für Gesäss und Oberschenkel. */
function schoss({ F, P, start, schnitt, halt, G, rk, seite, spann, m, saum, luft, weit, reihen = 7 }) {
  const kette = [...rk].filter(([a, b]) => start[a][1] < m.huefte + .045 && start[b][1] < m.huefte + .045 && Math.abs(P[a][1] - P[b][1]) < .02 && !(seite.has(a) && seite.has(b)) && Math.abs(P[a][0]) < .3), folge = new Map(kette), ziele = new Set(folge.values()), a0 = [...folge.keys()].find(a => !ziele.has(a)), ring = [a0]; while (folge.has(ring.at(-1))) ring.push(folge.get(ring.at(-1)));
  const y0 = ring.map(i => start[i][1]), w0 = ring.map(i => winkel(start[i])), ende = typeof saum === 'function' ? saum : () => saum; let r0 = ring.map(i => radius(start[i])), vorher = ring;
  for (let z = 1; z <= reihen; z++) {
    const f = z / reihen, reihe = [], hoehe = ring.map((_, j) => y0[j] + (ende(w0[j]) - y0[j]) * f); r0 = ring.map((_, j) => Math.max(r0[j] + .0006, spann(hoehe[j], w0[j]) + luft + .006 * f)); r0 = r0.map((r, j) => .5 * r + .25 * ((r0[j - 1] ?? r) + (r0[j + 1] ?? r)));
    ring.forEach((_, j) => { const p = am(w0[j], r0[j], hoehe[j]); reihe.push(start.length); start.push(p); schnitt.push([p[0] * weit, 1.2 + (p[1] - 1.2) * 1.02, MITTE + (p[2] - MITTE) * weit]); halt.push(0); G.push(haengegewichte(p, m, G[ring[j]])); });
    for (let j = 0; j + 1 < ring.length; j++) F.push([vorher[j + 1], vorher[j], reihe[j], reihe[j + 1]]); vorher = reihe;
  }
}

/** Offene Weste über dem Hemd: ohne Ärmel, tiefer Ausschnitt, vorn zwei Spitzen unter dem Gürtel. */
export function weste(t) {
  const m = t.mass, unten = m.huefte + .005, loch = (y, z) => m.schulter - .012 + .03 * stufe(m.arm.y - .1, m.arm.y - .17, y) + .01 * stufe(.02, .1, z), rand = ([x, y, z]) => m.hals - .008 - .012 * stufe(.02, .09, z) - y, vorn = y => .03 + .042 * stufe(m.arm.y - .19, m.arm.y + .05, y);
  const roh = t.F.filter(q => { const c = flaechenmitte(q, t.P), s = Math.abs(c[0]); return s < loch(c[1], c[2]) && c[1] > unten && rand(c) > 0 && !(c[2] < .02 && s < vorn(c[1])) ; }), v = verdichte(ohneZipfel(roh), t.P), F = v.F; let P = v.P.map(p => [...p]);
  const N = nachbarn(F, P.length), rk = kanten(F), kante = new Set([...rk].flat()); for (let r = 0; r < 14; r++) P = P.map((p, i) => { const g = N[i].filter(j => !kante.has(i) || kante.has(j)); return p.map((a, k) => a + .5 * (g.reduce((s, j) => s + P[j][k], 0) / g.length - a)); });
  const hoch = m.arm.y - .11, spann = haengeform(t, hoch, .997), nah = raster(t.P); P = P.map(p => { const w = stufe(hoch, hoch - .07, p[1]); if (!w) return p; const a = winkel(p), r = radius(p); return am(a, r + w * Math.max(0, spann(p[1], a) - r), p[1]); });
  const n0 = normalen(F, P), start = [], schnitt = [], halt = [], G = [], LUFT = .027; P.forEach((p, i) => { const [, b] = nah(p, 1)[0], tief = p.reduce((x, w, k) => x + (w - t.P[b][k]) * t.N[b][k], 0), q = p.map((w, k) => w + t.N[b][k] * Math.max(0, LUFT - tief) * .7 + n0[i][k] * LUFT * .4), o = gewichte(nah(p, 6), t.G), f = .012 * stufe(1.04, 1, p[1]), w = winkel(q); q[0] += Math.sin(w) * f; q[2] -= Math.cos(w) * f; start.push(q); schnitt.push([q[0] * 1.05, 1.2 + (q[1] - 1.2) * 1.01, MITTE + (q[2] - MITTE) * 1.05]); halt.push(stufe(m.hals - .09, m.hals - .03, p[1])); G.push(haengegewichte(p, m, o)); });
  schoss({ F, P, start, schnitt, halt, G, rk: new Map([...rk]), seite: new Map(), spann, m, saum: a => m.huefte - .045 - .035 * Math.exp(-(((Math.abs(a) - .55) / .3) ** 2)), luft: LUFT + .016, weit: 1.05, reihen: 5 });
  // Gewachster Stoff steht: Ein schwacher Halt (Gewicht hoch vier, hier rund 4 mm Durchhang) lässt Falten zu, aber kein Wegschwingen, wenn die Arme sinken.
  return { F, start, schnitt, halt: halt.map(h => Math.max(h, .18)), G, karte: rumpfkarte(F, start, { ...m, schulter: 9 }) };
}

/** Arbeitshose: am Bund gehalten, gerade Beine, die sich über dem Stiefel stauchen. */
export function beinkleid(t, { hem = .115, weite = .079, lang = 1.05 } = {}) {
  const m = t.mass, v = verdichte(t.F.filter(q => { const c = flaechenmitte(q, t.P); return Math.abs(c[0]) < .3 && c[1] < m.bund + .02 && c[1] > hem; }), t.P), F = v.F; let P = v.P.map(p => [...p]);
  const N = nachbarn(F, P.length), rk = kanten(F), kante = new Set([...rk].flat()); for (let r = 0; r < 8; r++) P = P.map((p, i) => { const g = N[i].filter(j => !kante.has(i) || kante.has(j)); return p.map((a, k) => a + .5 * (g.reduce((s, j) => s + P[j][k], 0) / g.length - a)); });
  // Beinachse je Höhe: Mitte des Querschnitts, geglättet.
  const Z = 80, achse = Array.from({ length: Z }, (_, z) => { const y = z * .0125, L = t.P.filter(p => p[0] > .012 && p[0] < .26 && Math.abs(p[1] - y) < .016); return L.length ? [0, 2].map(k => (Math.min(...L.map(p => p[k])) + Math.max(...L.map(p => p[k]))) / 2) : null; }); for (let z = 0; z < Z; z++) achse[z] ??= achse[z - 1] ?? [m.bein, .07]; for (let r = 0; r < 10; r++) achse.forEach((a, z) => { achse[z] = a.map((w, k) => .5 * w + .25 * (achse[Math.max(0, z - 1)][k] + achse[Math.min(Z - 1, z + 1)][k])); });
  const mitte = y => { const z = klemme(y / .0125, 0, Z - 1.01), i = z | 0; return achse[i].map((w, k) => w * (1 - z + i) + achse[i + 1][k] * (z - i)); }, schritt = m.huefte - .13, huelle = spannweite(t.P), nah = raster(t.P), start = [], schnitt = [], halt = [], G = [];
  P = P.map(p => { const w = stufe(schritt - .03, schritt + .04, p[1]); if (!w) return p; const a = winkel(p), r = radius(p); return am(a, r + w * Math.max(0, huelle(p[1], a) - r), p[1]); });
  // Der Schritt ist eine weiche Mulde, keine Kante.
  for (let r = 0; r < 24; r++) P = P.map((p, i) => { const w = .5 * Math.exp(-(((p[1] - schritt) / .07) ** 2)) * stufe(.13, .05, Math.abs(p[0])); return w < .01 ? p : p.map((a, k) => a + w * (N[i].reduce((s, j) => s + P[j][k], 0) / N[i].length - a)); }); const n0 = normalen(F, P);
  P.forEach((p, i) => {
    const [, b] = nah(p, 1)[0], tief = p.reduce((x, w, k) => x + (w - t.P[b][k]) * t.N[b][k], 0), bund = stufe(m.bund - .04, m.bund - .012, p[1]), luft = .016 - .009 * bund, s = Math.sign(p[0]) || 1, [ax, az] = mitte(p[1]), frei = stufe(schritt, schritt - .12, p[1]); let q = p.map((w, k) => w + t.N[b][k] * Math.max(0, luft - tief) * .7 + n0[i][k] * luft * .4);
    const d = [q[0] - s * ax, q[2] - az], r = Math.hypot(...d) || 1, innen = -s * d[0] / r, ziel = Math.max(r, Math.min(weite + .012 * stufe(.35, .7, p[1]), innen > .05 ? (ax - .006) / innen : 9)); if (frei) q = [s * ax + d[0] / r * (r + frei * (ziel - r)), q[1], az + d[1] / r * (r + frei * (ziel - r))];
    for (let r = 0; r < 3; r++) { const [, c] = nah(q, 1)[0], h = q.reduce((x, w, k) => x + (w - t.P[c][k]) * t.N[c][k], 0); if (h < .007) q = q.map((w, k) => w + t.N[c][k] * (.007 - h)); }
    if (Math.abs(p[0]) > 2e-3) q[0] = s * Math.max(.004, s * q[0]); start.push(q); const y = m.huefte + (q[1] - m.huefte) * lang; schnitt.push(frei > .3 ? [s * ax + (q[0] - s * ax) * 1.05, y, az + (q[2] - az) * 1.05] : [q[0] * 1.04, y, MITTE + (q[2] - MITTE) * 1.04]); // Ohne Halt schleuderte die Rechnung einmal das Bein des Burschen, einmal das des Wirts heraus: Am Schritt liegen vier Lagen auf 4 cm.
    halt.push(bund > .6 ? 1 : Math.max(.1, .36 * Math.exp(-(((p[1] - schritt - .02) / .075) ** 2)) * stufe(.15, .07, Math.abs(p[0]))));
    const eigen = frei > .15 && nah(p, 18).filter(([, c]) => Math.sign(t.P[c][0]) === s).slice(0, 6); G.push(gewichte(eigen?.length > 2 ? eigen : nah(p, 6), t.G)); // Am Innenbein nur das eigene Bein, sonst zieht das andere mit und der Stoff steht in Zacken.
  });
  // Rund um den Schritt geht das Gewicht weich von einem Bein zum andern über.
  { const w = P.map(p => .6 * Math.exp(-(((p[1] - schritt) / .085) ** 2)) * stufe(.2, .1, Math.abs(p[0]))); for (let r = 0; r < 18; r++) { const alt = G.slice(); w.forEach((v, i) => { if (v < .02) return; const m = new Map(); for (const [b, g] of alt[i]) m.set(b, g * (1 - v)); for (const j of N[i]) for (const [b, g] of alt[j]) m.set(b, (m.get(b) ?? 0) + g * v / N[i].length); G[i] = [...m]; }); }
    G.forEach((g, i) => { if (w[i] < .02) return; const l = g.sort((a, b) => b[1] - a[1]).slice(0, 4), n = l.reduce((a, b) => a + b[1], 0); G[i] = l.map(([b, v]) => [b, v / n]); }); trenneBeine(start, G, m).forEach((g, i) => { G[i] = g; }); }
  // Innenbein: glatt gezogen, ohne über die Mitte zu treten. Sonst schiebt sich der Stoff dort zu Zacken zusammen.
  for (let r = 0; r < 26; r++) { const alt = start.map(p => [...p]); start.forEach((p, i) => { const w = .5 * stufe(.075, .03, Math.abs(P[i][0])) * stufe(.52, .62, P[i][1]) * stufe(.93, .88, P[i][1]); if (w < .01) return; const s = Math.sign(P[i][0]) || 1; let q = p.map((v, k) => v + w * (N[i].reduce((x, j) => x + alt[j][k], 0) / N[i].length - v)); const [d, c] = nah(q, 1)[0], h = q.reduce((x, v, k) => x + (v - t.P[c][k]) * t.N[c][k], 0); if (d < .03 && h < .006) q = q.map((v, k) => v + t.N[c][k] * (.006 - h)); q[0] = Math.abs(P[i][0]) > 2e-3 ? s * Math.max(.004, s * q[0]) : 0; start[i] = q; const y = m.huefte + (q[1] - m.huefte) * lang; schnitt[i] = [q[0] * 1.04, y, MITTE + (q[2] - MITTE) * 1.04]; }); }
  const karte = F.map(q => { const c = flaechenmitte(q, start), s = Math.sign(c[0]) || 1, bein = c[1] < schritt, w = q.map(i => { const [ax, az] = mitte(start[i][1]); return bein ? Math.atan2(start[i][0] - s * ax, -(start[i][2] - az)) : winkel(start[i]); }), a = w[0]; return q.map((i, j) => { let d = w[j]; if (d - a > Math.PI) d -= 2 * Math.PI; if (a - d > Math.PI) d += 2 * Math.PI; return bein ? [4 + s + d * .085, start[i][1]] : [d * .165, start[i][1]]; }); });
  return { F, start, schnitt, halt, G, karte };
}

/** D1354: Lederschürze der Schmiedin. Steifes Leder hängt vom Latz gerade herab, liegt um die Hüfte bis an die Seiten und ist hinten offen. `unter` = was darunter liegt. */
export const SCHURZ = { masche: .0125, halb: 25, latz: 10, hoch: 22, lang: 52, taille: 1.055 };
export function lederschuerze(t, unter) {
  const { masche: E, halb: HB, latz: LA, hoch: HO, lang: LG, taille: Y0 } = SCHURZ, m = t.mass, L = [...unter, ...t.P].filter(p => Math.abs(p[0]) < (p[1] > m.arm.y - .2 ? .15 : .27)), nah = raster(t.P), kreis = new Map();
  const huelle = (y, w) => { const s = Math.round(y / .0125); if (!kreis.has(s)) kreis.set(s, spannweite(L.filter(p => Math.abs(p[1] - s * .0125) < .02))); return kreis.get(s)(s * .0125, w); };
  const weit = [0]; for (let i = 1; i <= HB; i++) weit.push(weit[i - 1] + E / (huelle(Y0, weit[i - 1]) + .012)); const w = i => Math.sign(i) * weit[Math.abs(i)], nr = new Map(), start = [], schnitt = [], halt = [], G = [], F = [], karte = [], da = (i, j) => j <= 0 || Math.abs(i) <= LA + Math.max(0, 3 - j) * 2;
  const lege = (i, j, r, y, x, h) => { nr.set(i + ',' + j, start.length); const p = am(w(i), r, y); start.push(p); schnitt.push([x, y, -.5]); halt.push(h); G.push(y > m.huefte + .06 ? gewichte(nah(p, 8), t.G) : haengegewichte(p, m, gewichte(nah(p, 8), t.G), .8)); };
  let r0 = Array.from({ length: 2 * HB + 1 }, () => 0);
  for (let j = 0; j >= -LG; j--) { const y = Y0 + j * E; r0 = r0.map((r, k) => Math.max(r + .0005, y > m.huefte - .36 ? huelle(y, w(k - HB)) + .009 + .012 * stufe(0, -10, j) : 0)); for (let n = 0; n < 3; n++) r0 = r0.map((r, k) => Math.max(r, ((r0[k - 1] ?? r) + 2 * r + (r0[k + 1] ?? r)) / 4)); let x = 0; const X = [0]; for (let i = 1; i <= HB; i++) X.push(x += (w(i) - w(i - 1)) * (r0[HB + i] + r0[HB - i] + r0[HB + i - 1] + r0[HB - i + 1]) / 4); r0.forEach((r, k) => lege(k - HB, j, r, y, Math.sign(k - HB) * X[Math.abs(k - HB)] * 1.02, j ? (j > -4 ? .3 : .1) : 1)); }
  // Latz: von oben nach unten gespannt wie ein Brett, er liegt nur an der Brust an.
  for (let i = -LA - 6; i <= LA + 6; i++) { const H = []; for (let j = 0; j <= HO; j++) { const p = [j, huelle(Y0 + j * E, w(i)) + .011]; while (H.length > 1) { const [a, b] = H.slice(-2); if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) >= 0) H.pop(); else break; } H.push(p); }
    for (let j = 1, h = 0; j <= HO; j++) { while (H[h + 1] && H[h + 1][0] < j) h++; if (!da(i, j)) continue; const a = H[h], b = H[h + 1] ?? a, r = a[1] + (b[1] - a[1]) * (j - a[0]) / (b[0] - a[0] || 1); lege(i, j, r, Y0 + j * E, i * E * 1.01, j === HO ? 1 : .34); } }
  for (let j = -LG; j < HO; j++) for (let i = -HB; i < HB; i++) { const q = [[i, j + 1], [i, j], [i + 1, j], [i + 1, j + 1]]; if (!q.every(e => da(...e) && nr.has(e.join()))) continue; const e = q.map(k => nr.get(k.join())); F.push(e); karte.push(e.map(k => [schnitt[k][0], start[k][1]])); }
  { const v = F[Math.floor(F.length / 2)].map(i => start[i]), a = v[1].map((c, k) => c - v[0][k]), b = v[2].map((c, k) => c - v[0][k]); if ((a[0] * b[1] - a[1] * b[0]) > 0) F.forEach((q, i) => { q.reverse(); karte[i].reverse(); }); } // Aussenseite nach vorn (−z)
  return { F, start, schnitt, halt, G, karte };
}

/** Rock bis zur Wade: ein geschlossener Kegel, am Bund gereiht. */
export function rock(t, { oben = 1.075, saum = .262, B = 84, R = 44, reihung = 1.34 } = {}) {
  const m = t.mass, huelle = spannweite(t.P), start = [], schnitt = [], halt = [], G = [], F = [], karte = []; let r0 = Array.from({ length: B }, () => 0); const nah = raster(t.P);
  for (let z = 0; z <= R; z++) {
    const f = z / R, y = oben + (saum - oben) * f; r0 = r0.map((r, j) => { const a = j / B * 2 * Math.PI, h = y > m.huefte - .3 ? huelle(y, a) + .006 + .014 * stufe(.12, .3, f) : 0; return Math.max(r + .0012, h); }); for (let n = 0; n < 2; n++) r0 = r0.map((r, j) => Math.max(r, (r0.at(j - 1) + 2 * r + r0[(j + 1) % B]) / 4));
    for (let j = 0; j < B; j++) { const a = j / B * 2 * Math.PI, p = am(a, r0[j] + .004 * Math.sin(j * 2.1) * stufe(.1, .3, f), y), w = 1 + .04 * stufe(0, .06, f) + (reihung - 1.04) * stufe(.24, .5, f); /* Glatt über der Hüfte, weit erst darunter: Sonst drückt der Rock durch den Saum der Jacke. */ start.push(p); schnitt.push([Math.sin(a) * r0[j] * w, y, MITTE - Math.cos(a) * r0[j] * w]); halt.push(z < 2 ? 1 : .55 * stufe(.66, .86, y)); G.push(haengegewichte(p, m, gewichte(nah(p, 6), t.G), .85)); } // Oben unter der Jacke darf sich der Rock nicht bauschen.
  }
  for (let z = 0; z < R; z++) for (let j = 0; j < B; j++) { const k = (j + 1) % B, u = (a, b) => [(j < B / 2 ? b : b - B) * .0195, oben + (saum - oben) * a / R]; F.push([z * B + j, z * B + k, (z + 1) * B + k, (z + 1) * B + j]); karte.push([u(z, j), u(z, j + 1), u(z + 1, j + 1), u(z + 1, j)]); } // Aussenseite nach aussen: Blender schiebt die Jacke entlang der Flächenrichtung vom Rock weg. Verkehrt herum zog er sie hinein.
  return { F, start, schnitt, halt, G, karte };
}
/**
 * Unterhalb des Schritts gehört jede Ecke nur zu ihrem Bein. Die Körpergewichte mischen innen am Oberschenkel bis zu 40 %
 * des anderen Beins hinein; auf der Haut fällt das nicht auf, der Hosenstoff stand davon in Zacken. Über 6 cm läuft es aus.
 */
export function trenneBeine(P, G, m) {
  const schritt = m.huefte - .13; return G.map((g, i) => {
    const f = stufe(schritt + .035, schritt - .025, P[i][1]), s = P[i][0] < 0 ? '_l' : '_r', fremd = s === '_l' ? '_r' : '_l'; if (!f || Math.abs(P[i][0]) > .3) return g;
    const n = new Map(); for (const [b, w] of g) { const x = /^(thigh|calf|foot|ball)/.test(b) && b.endsWith(fremd); n.set(b, (n.get(b) ?? 0) + (x ? w * (1 - f) : w)); if (x) n.set('thigh' + s, (n.get('thigh' + s) ?? 0) + w * f); }
    const l = [...n].filter(e => e[1] > 1e-4).sort((a, b) => b[1] - a[1]).slice(0, 4), z = l.reduce((a, b) => a + b[1], 0); return l.map(([b, w]) => [b, w / z]); });
}
/** Körper der Rechnung: Am Knöchel steckt ein Stiefel in der Hose. */
export const fallkoerper = t => { // Zwischen den Oberschenkeln bleiben 4 cm frei: Dort liegen zwei Stofflagen. Berühren sich die Beine, drückt die Rechnung den Stoff mit Gewalt heraus.
  const schritt = t.mass.huefte - .13, W = .075, L = .02; return { P: t.P.map((p, i) => { const q = p.map((v, k) => v + t.N[i][k] * .013 * stufe(.24, .16, p[1]) * (Math.abs(p[0]) < .3 ? 1 : 0)), x = Math.abs(q[0]), f = stufe(schritt + .03, schritt - .03, p[1]); if (f && x < W) q[0] = (q[0] < 0 ? -1 : 1) * (x + f * L * (1 - x / W)); return q; }), G: t.G }; };
