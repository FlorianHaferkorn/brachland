/**
 * D920: Menschlicher Körper aus dem Grundnetz von MPFB (CC0) in der Ruhepose unseres Skeletts. Arme und Hände sind Haut der Figur,
 * der Rest trägt die Kleidung (`kleidbau.py`). MPFB führt dieselben Knochennamen wie `held-clips.glb`, jeder Knochen wird
 * einzeln an seinen Platz gedreht und gestreckt, die Gewichte bleiben die von MPFB.
 * Ergebnis in Metern, vorn −z, links −x, wie das Spiel.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { lade, MPFB, plus } from './menschkopf.mjs';

const sub = (a, b) => a.map((v, k) => v - b[k]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], laenge = a => Math.hypot(...a), eins = a => { const l = laenge(a) || 1; return a.map(v => v / l); };
const kreuz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], klemme = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
/** Dreht `v` um die Einheitsachse `n` um `w` (Rodrigues). */
const drehe = (v, n, w) => { const c = Math.cos(w), s = Math.sin(w), x = kreuz(n, v), d = dot(n, v) * (1 - c); return v.map((e, k) => e * c + x[k] * s + n[k] * d); };
/** Kürzeste Drehung von `a` nach `b` als Funktion. */
const kuerzeste = (a, b) => { const n = kreuz(a, b), s = laenge(n), w = Math.atan2(s, dot(a, b)); return s < 1e-6 ? v => v : v => drehe(v, n.map(e => e / s), w); };
/** Ruheort eines Gelenks aus seiner inversen Bindematrix (starr oder gleichmässig skaliert). */
function ruheort(m) {
  const s2 = m[0] ** 2 + m[1] ** 2 + m[2] ** 2, t = [m[12], m[13], m[14]]; return [0, 1, 2].map(k => -(m[4 * k] * t[0] + m[4 * k + 1] * t[1] + m[4 * k + 2] * t[2]) / s2);
}
export const gelenkorte = haut => new Map(haut.listJoints().map((g, i) => [g.getName(), ruheort(haut.getInverseBindMatrices().getElement(i, []))]));

/** Folgeknochen, der die Richtung vorgibt. Fingerspitzen enden bei uns in `…_04_leaf`. */
const FOLGE = { clavicle: 'upperarm', upperarm: 'lowerarm', lowerarm: 'hand', hand: 'middle_01', thigh: 'calf', calf: 'foot', foot: 'ball' };
const RUMPF = /^(Root|pelvis|spine|neck|head|clavicle)/;

/**
 * `plan`: { formen: [[Ziel, Anteil], …] }. Ergebnis: `P` Orte, `G` je Ecke [[Gelenkname, Gewicht], …], dazu Flächen, UV und Gruppen des Grundnetzes.
 */
export function baueKoerper(plan, orte) {
  const n = lade(); for (const [name, t] of plan.formen) plus(n.V, name, t);
  const V = n.V.map(([x, y, z]) => [-x, y, -z]), wuerfel = new Map();
  n.F.forEach((f, i) => { if (n.G[i].startsWith('joint-')) for (const e of f) (wuerfel.get(n.G[i]) ?? wuerfel.set(n.G[i], new Set()).get(n.G[i])).add(e); });
  const mitte = name => { const e = [...wuerfel.get(name)]; return [0, 1, 2].map(k => e.reduce((s, i) => s + V[i][k], 0) / e.length); };
  const rig = JSON.parse(readFileSync(join(MPFB, 'rigs/standard/rig.game_engine.json'), 'utf8')), bones = rig.bones ?? rig, ort = (b, ende) => { const e = bones[b][ende]; assert.equal(e.strategy, 'CUBE', b); return mitte(e.cube_name); };
  const von = b => ort(b, 'head'), folge = b => { const [, g, s] = b.match(/^(.*)_([lr])$/) ?? []; if (FOLGE[g]) return FOLGE[g] + '_' + s; const m = g?.match(/^(.*_0)([12])$/); return m ? `${m[1]}${+m[2] + 1}_${s}` : null; };
  // Rumpf: ein Massstab, Höhe stückweise zwischen Hüfte, Schulter und Halsansatz. Nur Träger der Kleidung, die Haut am Hals gehört zum Kopf.
  const HY = [von('thigh_l')[1], von('upperarm_l')[1], von('neck_01')[1]], ZY = [orte.get('thigh_l')[1], orte.get('upperarm_l')[1], orte.get('neck_01')[1]], M = (ZY[1] - ZY[0]) / (HY[1] - HY[0]);
  const zv = von('thigh_l')[2], zh = orte.get('thigh_l')[2];
  const rumpf = p => { const y = p[1] < HY[0] ? ZY[0] + (p[1] - HY[0]) * M : p[1] < HY[1] ? ZY[0] + (p[1] - HY[0]) * M : p[1] < HY[2] ? ZY[1] + (p[1] - HY[1]) * (ZY[2] - ZY[1]) / (HY[2] - HY[1]) : ZY[2] + (p[1] - HY[2]) * M; return [p[0] * M, y, zh + (p[2] - zv) * M]; };
  const wege = new Map(), bericht = [];
  for (const b of Object.keys(bones)) {
    if (RUMPF.test(b)) { wege.set(b, rumpf); continue; }
    const s = b.at(-1), f = folge(b), a = von(b), e = f ? von(f) : ort(b, 'tail'), A = orte.get(b), leaf = b.replace(/_03_([lr])$/, '_04_leaf_$1'), E = f ? orte.get(f) : orte.get(leaf === b ? b.replace('ball', 'ball_leaf') : leaf);
    assert(A && E, 'Gelenk fehlt: ' + b); const d = eins(sub(e, a)), D = eins(sub(E, A)), streck = laenge(sub(E, A)) / laenge(sub(e, a)), dreh = kuerzeste(d, D); bericht.push([b, streck / M]);
    // Hand und Finger: Drehung um die Längsachse aus der Linie Zeigefinger → kleiner Finger. Der Unterarm nimmt sie zum Handgelenk hin auf.
    let rolle = 0; const arm = /^(lowerarm|hand|index|middle|ring|pinky|thumb)/.test(b);
    if (arm) { const h = 'hand_' + s, dh = eins(sub(von('middle_01_' + s), von(h))), DH = eins(sub(orte.get('middle_01_' + s), orte.get(h))), q = kuerzeste(dh, DH)(sub(von('pinky_01_' + s), von('index_01_' + s))), Q = sub(orte.get('pinky_01_' + s), orte.get('index_01_' + s)), frei = v => eins(v.map((x, k) => x - dot(v, DH) * DH[k])), u = frei(q), U = frei(Q); rolle = Math.atan2(dot(kreuz(u, U), DH), dot(u, U)); }
    const unterarm = b.startsWith('lowerarm'), l = laenge(sub(e, a));
    wege.set(b, p => { const v = sub(p, a), t = dot(v, d), w = dreh(v.map((x, k) => (x - t * d[k]) * M)), r = drehe(w, D, unterarm ? rolle * klemme((t / l - .1) / .9) : rolle); return A.map((x, k) => x + r[k] + D[k] * t * M * streck / M); });
  }
  const gewichte = JSON.parse(readFileSync(join(MPFB, 'rigs/standard/weights.game_engine.json'), 'utf8')).weights, G = V.map(() => []);
  for (const [b, l] of Object.entries(gewichte)) for (const [i, w] of l) if (w > 1e-4) G[i].push([b, w]);
  const NAME = { Root: 'root', head: 'Head' }, P = V.map((p, i) => { const g = G[i], s = g.reduce((a, [, w]) => a + w, 0); if (!s) return rumpf(p); const o = [0, 0, 0]; for (const [b, w] of g) wege.get(b)(p).forEach((v, k) => { o[k] += v * w / s; }); return o; });
  for (const g of G) { g.sort((a, b) => b[1] - a[1]); g.length = Math.min(4, g.length); const s = g.reduce((a, [, w]) => a + w, 0) || 1; for (const e of g) { e[0] = NAME[e[0]] ?? e[0]; e[1] /= s; assert(orte.has(e[0]), 'Gelenk ' + e[0]); } }
  return { P, G, F: n.F, FT: n.FT, T: n.T, gruppe: n.G, massstab: M, bericht };
}
