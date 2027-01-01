/**
 * D1818 · node --import tsx tools/schneiderei/gaengerhose.mjs <hose-hoch.glb> <koerperordner> <ziel.json.gz>
 * Die in hose.py gefallene Hose der Brachgängerin aus dem Stand in die Bindepose legen, als Kleidungsteil neben Jacke und
 * Schultertuch (Format wie `kleidbau.mjs nach`). Gewichte vom Körper darunter, m im Binderaum, vorn −Z.
 */
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import * as T from 'three';
import { bereit, io, rueckbindung, skelett, vektor } from './einkleiden.mjs';

const [quelle, ordner, ziel] = process.argv.slice(2), MODELL = 'public/figuren/held/w-waldlaeufer-fein.glb';
/** Rapport der Hosenbahnen in hosenbesatz.py: UV mal diese Länge ergibt Meter im Zuschnitt. */
const RAPPORT = .16;
/** Kleine Aufsätze, die unter Jacke und Hemdschoß hervorschauen. Gürtel, Bund und Garn liegen verdeckt oder tragen im Spielabstand nichts bei. */
const AUFSATZ = /^(Gesäßtasche|Knieflicken)/;
const glatt = (a, b, v) => { const t = T.MathUtils.clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/** Export aus Blender (vorn +Z) in den Figurenraum (vorn −Z): halbe Drehung um die Hochachse. */
const drehe = v => v.set(-v.x, v.y, -v.z);

await bereit;
const punkte = a => Array.from({ length: a.getCount() }, (_, i) => drehe(vektor(a, i)));

// ---- Körper im Stand mit seinen Gewichten, in Zellen von 4 cm.
const haut = (await io.read(join(ordner, 'koerper.glb'))).getRoot().listMeshes()[0].listPrimitives()[0], G = haut.getExtras().gewichte;
const weg = punkte(haut.listTargets()[0].getAttribute('POSITION')), K = punkte(haut.getAttribute('POSITION')).map((p, i) => p.add(weg[i]));
assert.equal(G.length, K.length);
const ZELLE = .04, zellen = new Map(), zelle = p => [p.x, p.y, p.z].map(v => Math.floor(v / ZELLE));
const BEIN = /^(pelvis|spine_01|thigh|calf|foot|ball)/;
K.forEach((p, i) => { if (!G[i].some(([b, w]) => w > .3 && BEIN.test(b))) return; const s = zelle(p).join(); if (!zellen.has(s)) zellen.set(s, []); zellen.get(s).push(i); });
/** Mitte zwischen den Beinen: das Tuch einer Seite folgt unter dem Schritt nie dem anderen Bein. */
const SCHRITT = .8;
function gewichte(p) {
  const [a, b, c] = zelle(p), m = new Map();
  for (let r = 1; r < 6; r++) {
    m.clear(); let summe = 0;
    for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) for (let k = -r; k <= r; k++) for (const e of zellen.get([a + i, b + j, c + k].join()) ?? []) {
      const q = K[e], fremd = Math.sign(q.x) !== Math.sign(p.x) ? glatt(SCHRITT + .03, SCHRITT - .05, p.y) : 0;
      const w = Math.exp(-q.distanceToSquared(p) / (2 * .028 ** 2)) * (1 - fremd); if (w < 1e-9) continue;
      summe += w; for (const [n, v] of G[e]) m.set(n, (m.get(n) ?? 0) + w * v);
    }
    if (summe > 1e-5) break;
  }
  const l = [...m].filter(([n]) => !fremdesBein(n, p)).sort((x, y) => y[1] - x[1]).slice(0, 4), s = l.reduce((x, [, w]) => x + w, 0);
  assert(s > 0, 'Kein Körper bei ' + p.toArray()); return l.map(([n, w]) => [n, w / s]).filter(([, w]) => w > 1e-3);
}
const fremdesBein = (n, p) => p.y < SCHRITT - .05 && (n.endsWith('_l') && p.x > 0 || n.endsWith('_r') && p.x < 0);

// ---- Hose: nur die Aussenseite. `SOLIDIFY` hängt die zweite Seite geschlossen hinter die erste, danach folgen die Ränder.
const d = await io.read(quelle), teile = [];
for (const n of d.getRoot().listNodes()) for (const p of n.getMesh()?.listPrimitives() ?? []) if (n.getName() === 'Hose' || AUFSATZ.test(n.getName())) {
  const I = Array.from(p.getIndices().getArray()), P = punkte(p.getAttribute('POSITION')), N = punkte(p.getAttribute('NORMAL')), uv = Array.from({ length: P.length }, (_, i) => p.getAttribute('TEXCOORD_0').getElement(i, []).map(v => v * RAPPORT));
  teile.push({ name: n.getName(), I, P, N, uv });
}
const hose = teile.find(t => t.name === 'Hose'); assert(hose, 'Hose fehlt');
{
  const { I, P } = hose, z = I.length / 3, mitte = t => P[I[3 * t]].clone().add(P[I[3 * t + 1]]).add(P[I[3 * t + 2]]).divideScalar(3);
  const M = Array.from({ length: z }, (_, t) => mitte(t)), passt = n => { for (let t = 0; t < n; t += Math.max(1, Math.floor(n / 400))) if (M[t].distanceTo(M[t + n]) > .012) return false; return true; };
  let n = Math.floor(z / 2); while (n > z / 3 && !passt(n)) n--; assert(passt(n), 'Zwei Stoffseiten nicht gefunden');
  // Aussen ist die Hälfte, deren Dreiecke von der Beinachse weg zeigen.
  const achse = p => { const s = Math.sign(p.x) || 1, h = K.filter(q => Math.abs(q.y - p.y) < .02 && Math.sign(q.x) === s && Math.abs(q.x) < .25); return h.reduce((a, q) => a.add(q), new T.Vector3()).divideScalar(h.length || 1); };
  let aussen = 0; for (let t = 0; t < n; t += 97) { const [a, b, c] = [0, 1, 2].map(k => P[I[3 * t + k]]), f = b.clone().sub(a).cross(c.clone().sub(a)), r = M[t].clone().sub(achse(M[t])).setY(0); aussen += Math.sign(f.dot(r)); }
  const ab = aussen > 0 ? 0 : n; hose.I = I.slice(3 * ab, 3 * (ab + n)); console.log('Hose', n, 'Dreiecke je Seite von', z, 'aussen', ab ? 'hinten' : 'vorn');
}

/**
 * Beinumfang, Breite und Lage gegen die Studie: Der Fall trifft den Zuschnitt nur auf einige Prozent, links und rechts verschieden, und
 * schnürte das Bein auf 33 cm Höhe bis 23 mm nach innen ein (X-Beine). Je Höhe wird das Tuch um seine Mitte auf Breite und Umfang
 * gezogen und die Mitte neben die Linie Hüfte, Knie, Knöchel gelegt. Oben am Gesäß und am gerafften Saum läuft es aus, die Falten bleiben gerechnet.
 */
const MASS = JSON.parse(readFileSync(new URL('./schnittmasse.json', import.meta.url), 'utf8')).brachgaengerin.umfang, rig = await skelett(await io.read(MODELL), null, 'w');
const tafel = name => { const S = MASS[name].slice().reverse(); return y => { let k = 1; while (k < S.length - 1 && S[k][0] < y) k++; const [a, b] = [S[k - 1], S[k]]; return a[1] + (b[1] - a[1]) * T.MathUtils.clamp((y - a[0]) / (b[0] - a[0]), 0, 1); }; };
const soll = tafel('bein'), breite = tafel('breite'), neben = tafel('mitte');
/** Gelenk im Stand, m. */
const gelenk = n => { const m = rig.ziehe([new T.Vector3().fromArray(rig.gelenke.find(g => g.getName() === n).getWorldTranslation())], [[[n, 1]]]); return m.getVertexPosition(0, new T.Vector3()); };
const beinlinie = s => { const l = ['thigh', 'calf', 'foot'].map(n => gelenk(n + s)); return y => { const [a, b] = y > l[1].y ? [l[0], l[1]] : [l[1], l[2]]; return a.x + (b.x - a.x) * (a.y - y) / (a.y - b.y); }; };
function massband(q) {
  q = q.map(p => [p.x, p.z]).sort((a, b) => a[0] - b[0] || a[1] - b[1]); const kreuz = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), h = [];
  for (const l of [q, [...q].reverse()]) { const ab = h.length; for (const p of l) { while (h.length > ab + 1 && kreuz(h.at(-2), h.at(-1), p) <= 0) h.pop(); h.push(p); } h.pop(); }
  return h.reduce((s, p, i) => s + Math.hypot(p[0] - h[(i + 1) % h.length][0], p[1] - h[(i + 1) % h.length][1]), 0);
}
// Drei Läufe: Ein einzelner lässt an engen Stauchfalten einen Rest, weil die Werte über die Höhe geglättet sind.
for (const lauf of [1, 2, 3]) for (const seite of [1, -1]) {
  const linie = beinlinie(seite > 0 ? '_r' : '_l'), da = [...new Set(hose.I)].map(i => hose.P[i]).filter(p => Math.sign(p.x) === seite), Z = 80, reihen = [], wirkt = y => glatt(.76, .69, y) * glatt(.15, .2, y);
  for (let j = 0; j < Z; j++) {
    const y = j / 100, q = da.filter(p => Math.abs(p.y - y) < .012); if (q.length < 20) { reihen.push(null); continue; }
    const [x0, x1] = [Math.min(...q.map(p => p.x)), Math.max(...q.map(p => p.x))], mx = (x0 + x1) / 2, mz = q.reduce((s, p) => s + p.z, 0) / q.length, kx = T.MathUtils.clamp(breite(y) / (x1 - x0), .78, 1.28); let kz = 1;
    for (let r = 0; r < 12; r++) kz *= (soll(y) / massband(q.map(p => ({ x: p.x * kx, z: p.z * kz })))) ** 1.4; kz = T.MathUtils.clamp(kz, .8, 1.25);
    reihen.push([kx, kz, mx, mz, linie(y) + seite * neben(y) - mx]); if (lauf === 1 && j % 5 === 0 && y > .14 && y < .75) console.log(seite > 0 ? 'rechts' : 'links ', y.toFixed(2), 'Umfang', (100 * massband(q)).toFixed(1), 'soll', (100 * soll(y)).toFixed(1), 'Breite', (1000 * (x1 - x0)).toFixed(0), 'soll', (1000 * breite(y)).toFixed(0), 'Mitte rückt', (1000 * seite * reihen[j][4]).toFixed(0), 'mm nach aussen, Tiefe mal', kz.toFixed(2));
  }
  const weich = y => { const s = [0, 0, 0, 0, 0]; let g = 0; for (let j = 0; j < Z; j++) { if (!reihen[j]) continue; const w = Math.exp(-(((j / 100 - y) / .02) ** 2)); g += w; reihen[j].forEach((v, k) => { s[k] += w * v; }); } return g > 1e-6 ? s.map(v => v / g) : null; };
  for (const teil of teile) for (const p of teil.P) if (Math.sign(p.x) === seite && p.y < .76) { const e = weich(p.y); if (!e) continue; const f = wirkt(p.y); p.x = e[2] + (p.x - e[2]) * (1 + (e[0] - 1) * f) + e[4] * f; p.z = e[3] + (p.z - e[3]) * (1 + (e[1] - 1) * f); }
}

/** Einzelne Falten stehen seitlich bis 13 mm über die Kante der Studie hinaus. Innen- und Außenkante rücken zu neun Zehnteln dorthin, innen nur unterhalb des Schritts, vorn und hinten bleiben die Falten. */
const KANTE = .9;
for (const seite of [1, -1]) {
  const linie = beinlinie(seite > 0 ? '_r' : '_l'), da = [...new Set(hose.I)].map(i => hose.P[i]).filter(p => Math.sign(p.x) === seite), Z = 160, zug = [];
  for (let j = 0; j < Z; j++) {
    const y = j / 200, q = da.filter(p => Math.abs(p.y - y) < .008).map(p => seite * p.x); if (q.length < 12) { zug.push(null); continue; }
    const m = seite * linie(y) + neben(y), b = breite(y) / 2; zug.push([m - b - Math.min(...q), m + b - Math.max(...q), m, b]);
  }
  const weich = y => { const s = [0, 0, 0, 0]; let g = 0; for (let j = 0; j < Z; j++) { if (!zug[j]) continue; const w = Math.exp(-(((j / 200 - y) / .01) ** 2)); g += w; zug[j].forEach((v, k) => { s[k] += w * v; }); } return g > 1e-6 ? s.map(v => v / g) : null; };
  for (const teil of teile) for (const p of teil.P) if (Math.sign(p.x) === seite && p.y < .7) { const e = weich(p.y); if (!e) continue; const a = T.MathUtils.clamp((seite * p.x - e[2]) / e[3], -1, 1); p.x += seite * KANTE * glatt(.7, .62, p.y) * glatt(.2, .26, p.y) * a * a * (a > 0 ? e[1] : e[0] * glatt(.6, .54, p.y)); }
}

/**
 * Der Saum liegt auf dem Schaft: Die Zugabe staut sich darüber, der Rand rollt auf den letzten 2,5 cm nach innen bis ans Leder. Der Fall lässt ihn
 * als steifes Rohr abstehen, weil der doppelte Umschlag dort seine Form behält.
 */
const LUFT = .003, ROLLE = .026, stiefel = JSON.parse(readFileSync(join(ordner, 'stiefel.json'), 'utf8')).p.map(([x, z, y]) => new T.Vector3(-x, y, z));
for (const seite of [1, -1]) {
  const FACH = 48, da = [...new Set(hose.I)].map(i => hose.P[i]).filter(p => Math.sign(p.x) === seite && p.y < .26), schaft = stiefel.filter(p => Math.sign(p.x) === seite && p.y > .11), rand = da.filter(p => p.y < .2);
  const [mx, mz] = ['x', 'z'].map(k => (Math.min(...rand.map(p => p[k])) + Math.max(...rand.map(p => p[k]))) / 2), fach = p => ((Math.atan2(p.x - mx, p.z - mz) / (2 * Math.PI) + 1) * FACH) % FACH, weit = p => Math.hypot(p.x - mx, p.z - mz), ring = (f, aus) => Array.from({ length: FACH }, (_, k) => aus(f.filter(p => { const d = Math.abs(fach(p) - k); return Math.min(d, FACH - d) < 1.2; })));
  const tief = ring(da, q => Math.min(...q.map(p => p.y))), stelle = (t, p) => { const f = fach(p), a = Math.floor(f), u = f - a; return t[a % FACH] * (1 - u) + t[(a + 1) % FACH] * u; };
  const leder = ring(schaft, q => q); let bewegt = 0;
  for (const p of da) { const h = p.y - stelle(tief, p), g = glatt(ROLLE, 0, h); if (g <= 0) continue; const q = leder[Math.round(fach(p)) % FACH].filter(s => Math.abs(s.y - p.y) < .014), ziel = Math.max(...q.map(weit)) + LUFT, r = weit(p); if (!q.length || r <= ziel) continue; const f = 1 + (ziel / r - 1) * g; p.x = mx + (p.x - mx) * f; p.z = mz + (p.z - mz) * f; bewegt = Math.max(bewegt, r * (1 - f)); }
  console.log(seite > 0 ? 'rechts' : 'links ', 'Saum', (1000 * Math.min(...tief)).toFixed(0), 'bis', (1000 * Math.max(...tief)).toFixed(0), 'mm, rollt bis', (1000 * bewegt).toFixed(0), 'mm nach innen');
}

/**
 * Stoff folgt dem Knochen nicht wie Haut: Zug verteilt sich über das Tuch. Die Gewichte der nächsten Haut springen am Knie auf 17 mm von einem
 * Knochen zum anderen und im Schritt von Bein zu Bein, dort wurden Dreiecke 84 mm lang. Deshalb laufen sie entlang des Gewebes aus, nicht durch die Luft.
 */
const LAEUFE = 100;
function verteilt(W, F) {
  const nachbar = W.map(() => new Set()); for (const q of F) for (let k = 0; k < 3; k++) { nachbar[q[k]].add(q[(k + 1) % 3]); nachbar[q[(k + 1) % 3]].add(q[k]); }
  const namen = [...new Set(W.flatMap(g => g.map(([n]) => n)))], B = namen.length, nr = new Map(namen.map((n, i) => [n, i])), N = nachbar.map(s => [...s]); let a = new Float64Array(W.length * B), b = new Float64Array(a.length);
  W.forEach((g, i) => { for (const [n, w] of g) a[i * B + nr.get(n)] = w; });
  for (let l = 0; l < LAEUFE; l++) { for (let i = 0; i < W.length; i++) for (let k = 0; k < B; k++) { let s = 0; for (const j of N[i]) s += a[j * B + k]; b[i * B + k] = .4 * a[i * B + k] + .6 * s / N[i].length; } [a, b] = [b, a]; }
  return W.map((_, i) => { const g = namen.map((n, k) => [n, a[i * B + k]]).sort((x, y) => y[1] - x[1]).slice(0, 4).filter(([, w]) => w > 1e-3), s = g.reduce((x, [, w]) => x + w, 0); return g.map(([n, w]) => [n, w / s]); });
}
let tuch; teile.sort((a, b) => (b === hose) - (a === hose));

const aus = { P: [], F: [], G: [], karte: [], teil: [] };
for (const t of teile) {
  // Harte Kanten liegen doppelt im Netz, jeder Ort bekommt eine Ecke. Die Bildorte bleiben je Dreieckecke.
  const nr = new Map(), von = [], ecke = t.P.map((p, i) => { const s = p.toArray().map(v => Math.round(v * 2e5)).join(); if (!nr.has(s)) { nr.set(s, von.length); von.push(i); } return nr.get(s); });
  const F = []; for (let k = 0; k < t.I.length; k += 3) { const q = [t.I[k], t.I[k + 1], t.I[k + 2]]; if (new Set(q.map(i => ecke[i])).size === 3) F.push(q); }
  const da = [...new Set(F.flat().map(i => ecke[i]))], neu = new Map(da.map((e, i) => [e, i])), P = da.map(e => t.P[von[e]]);
  // Aufgesetzte Taschen folgen dem Tuch, auf dem sie sitzen.
  const W = t === hose ? verteilt(P.map(gewichte), F.map(q => q.map(i => neu.get(ecke[i])))) : P.map(p => tuch.W[tuch.P.reduce((b, q, i) => { const d = q.distanceToSquared(p); return d < b[0] ? [d, i] : b; }, [9, 0])[1]]);
  if (t === hose) tuch = { P, W };
  const { bindung } = rueckbindung(rig, P, da.map(e => t.N[von[e]].normalize()), W), start = aus.P.length;
  aus.P.push(...bindung.map(p => p.toArray().map(v => Math.round(v * 1e5) / 1e5))); aus.G.push(...W.map(g => g.map(([b, w]) => [b, Math.round(w * 1e4) / 1e4])));
  const versatz = teile.indexOf(t) * 3; // Jedes Teil eigene Bildinsel
  for (const q of F) { aus.F.push(q.map(i => start + neu.get(ecke[i]))); aus.karte.push(q.map(i => t.uv[i].map((v, k) => Math.round((v + (k ? 0 : versatz)) * 1e4) / 1e4))); aus.teil.push(t.name === 'Hose' ? 0 : 1); }
  console.log(t.name, P.length, 'Ecken', F.length, 'Dreiecke, Höhe', Math.min(...bindung.map(p => p.y)).toFixed(3), 'bis', Math.max(...bindung.map(p => p.y)).toFixed(3));
}
const roh = gzipSync(JSON.stringify(aus), { level: 9 }); writeFileSync(ziel, roh); console.log(ziel, (roh.length / 1024).toFixed(0), 'KB');
