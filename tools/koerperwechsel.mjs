/**
 * D1343: Der Brachgänger. `heldfein.mjs` baut ihn wie die Brachgängerin, mit eigenem Kopf, am Ort ihres Skeletts. Zuletzt wandern Kleidung, Hände und Stiefel
 * hier vom Körper der Frau auf den des Mannes und bekommen dessen Skelett. Beide Körper kommen aus demselben Grundnetz (`koerperbau.mjs`): Zu jeder Hautstelle der
 * einen gehört dieselbe Ecke der anderen, der Stoff folgt dem weichen Mittel dieser Wege. Falten und Bildkarten bleiben, neu simuliert wird nichts.
 */
import { baueKoerper } from './koerperbau.mjs';
import { GAENGERKOERPER, koerperform, raster } from './kleidbau.mjs';

/** Mitte dreissig, drahtig wie sie. */
export const GAENGERMANN = koerperform(.16, .06, 'male');
const klemme = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), stufe = (a, b, v) => { const t = klemme((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const sub = (a, b) => a.map((v, k) => v - b[k]), kreuz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], eins = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); };

/** `von`, `nach`: Gelenkorte beider Skelette. Liefert `weg(p)` = Versatz einer Stelle an der Kleidung und `kopf` = Versatz des starren Kopfs. */
export function koerperwechsel(von, nach) {
  const a = baueKoerper(GAENGERKOERPER, von), b = baueKoerper(GAENGERMANN, nach), haut = new Set(a.F.flatMap((q, i) => a.gruppe[i] === 'body' || a.gruppe[i] === 'helper-tights' ? q : [])), e = [...haut], A = e.map(i => a.P[i]), D = e.map(i => sub(b.P[i], a.P[i])), nah = raster(A);
  /** Je weiter der Stoff absteht, desto breiter das Mittel; an den Fingern bleibt es schmal, sonst klebten sie zusammen. */
  const weg = p => { const l = nah(p, 40), s = klemme(1.3 * l[0][0] + .009, .009, .05), d = [0, 0, 0]; let g = 0; for (const [r, i] of l) { const w = Math.exp(-((r / s) ** 2)) + 1e-9; g += w; for (let k = 0; k < 3; k++) d[k] += w * D[i][k]; } return d.map(v => v / g); };
  return { weg, kopf: sub(nach.get('Head'), von.get('Head')) };
}
/** Netz versetzen, die Normalen mit der Verformung drehen. */
export function versetze(n, weg) {
  const E = .003; for (let i = 0; i < n.pos.length; i += 3) {
    const p = n.pos.slice(i, i + 3), N = eins(n.nor.slice(i, i + 3)), t = eins(kreuz(N, Math.abs(N[1]) < .8 ? [0, 1, 0] : [1, 0, 0])), u = kreuz(N, t), d = weg(p), am = v => { const q = p.map((x, k) => x + E * v[k]), w = weg(q); return q.map((x, k) => x + w[k] - p[k] - d[k]); }, M = eins(kreuz(am(t), am(u))), s = M[0] * N[0] + M[1] * N[1] + M[2] * N[2] < 0 ? -1 : 1;
    for (let k = 0; k < 3; k++) { n.pos[i + k] = p[k] + d[k]; n.nor[i + k] = s * M[k]; }
  }
}
/** Haut am Hals: oben starr mit dem Kopf, unten mit dem Rumpf. */
export const halsweg = ({ weg, kopf }) => p => { const s = stufe(1.44, 1.53, p[1]); if (s === 1) return kopf; const w = weg(p); return w.map((v, k) => v + (kopf[k] - v) * s); };
