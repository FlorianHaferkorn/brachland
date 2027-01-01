/** D1818 · Umfang, Breite und Tiefe von Ärmel und Hosenbein gegen die Ganzkörperstudie.
 * node --import tsx tools/mess/gliedmass.ts [brachgaengerin] [--modell <datei.glb>]
 * Gemessen wird das Modell in der Haltung der Studie, je Stelle ein Schnitt quer zum Glied. */
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import * as T from 'three';
import { ladeFigur, type Figur } from './koerperbild.js';

export interface Stelle { name: string; von: string; bis: string; t?: number; hoehe?: number; breite?: number; tiefe?: number; umfang?: number }
export const GLIEDER = (({ herkunft: _, ...rest }) => rest)(JSON.parse(readFileSync(new URL('./gliedmass.json', import.meta.url), 'utf8')) as { herkunft: string } & Record<string, unknown>) as Record<string, { id: string; stellen: Stelle[] }>;
/** Körpergrösse ohne Haar in mm, Bezug der 1,5 % wie in `koerperbild.ts`. */
export const GROESSE = 1742;
const ARM = 2, BEIN = 3, HAND = 5, v = () => new T.Vector3();

/** Haltung der Studie: Arme 16 Grad abgespreizt, Beine 2,6 Grad. So stimmt die Breite über beide Arme von der Schulter bis zur Hand auf 1,4 % der Körpergrösse je Seite. */
export async function inStudienhaltung(id: string, datei?: string): Promise<Figur> {
  const f = await ladeFigur(id, false, false, undefined, datei); f.stelle({ arm: [.28, .28], ell: [.12, .12], bein: [.045, .045] }); return f;
}
/** Breite, Tiefe und Umfang (Maßband um die äussere Hülle) in mm. */
export function schnitt(f: Figur, netze: ReturnType<Figur['netze']>, s: Stelle, seite: 'r' | 'l'): { breite: number; tiefe: number; umfang: number } {
  const a = f.ort(s.von + '_' + seite), b = f.ort(s.bis + '_' + seite), arm = s.von !== 'thigh' && s.von !== 'calf', teile = arm ? [ARM, HAND] : [BEIN];
  const sohle = Math.min(...netze.map(n => { let y = 9; for (let i = 1; i < n.P.length; i += 3) y = Math.min(y, n.P[i]!); return y; }));
  // Am Bein liegt der Schnitt waagrecht wie eine Bildzeile der Studie, am Arm quer zum Knochen.
  const r = arm ? b.clone().sub(a).normalize() : new T.Vector3(0, -1, 0), c = a.clone().lerp(b, s.t ?? (a.y - sohle - s.hoehe!) / (a.y - b.y));
  const quer = v().crossVectors(new T.Vector3(0, 0, 1), r).normalize(), vor = v().crossVectors(r, quer).normalize(), pts: [number, number][] = [];
  for (const n of netze) for (let j = 0; j < n.I.length; j += 3) {
    const k = [n.I[j]!, n.I[j + 1]!, n.I[j + 2]!]; if (!k.every(i => teile.includes(n.teil[i]!) && Math.sign(n.P[3 * i]!) === Math.sign(a.x))) continue;
    const p = k.map(i => v().fromArray(n.P, 3 * i).sub(c)), d = p.map(x => x.dot(r));
    for (const [x, y] of [[0, 1], [1, 2], [2, 0]] as const) if (d[x]! * d[y]! < 0) { const m = p[x]!.clone().lerp(p[y]!, d[x]! / (d[x]! - d[y]!)); if (m.length() < .16) pts.push([1000 * m.dot(quer), 1000 * m.dot(vor)]); }
  }
  if (pts.length < 6) throw new Error('Kein Schnitt bei ' + s.name);
  const weite = (i: 0 | 1) => Math.max(...pts.map(p => p[i])) - Math.min(...pts.map(p => p[i]));
  pts.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  const kreuz = (o: number[], p: number[], q: number[]) => (p[0]! - o[0]!) * (q[1]! - o[1]!) - (p[1]! - o[1]!) * (q[0]! - o[0]!);
  const halb = (l: [number, number][]) => { const h: [number, number][] = []; for (const p of l) { while (h.length > 1 && kreuz(h.at(-2)!, h.at(-1)!, p) <= 0) h.pop(); h.push(p); } return h.slice(0, -1); };
  const h = [...halb(pts), ...halb([...pts].reverse())];
  return { breite: weite(0), tiefe: weite(1), umfang: h.reduce((z, p, i) => z + Math.hypot(p[0] - h[(i + 1) % h.length]![0], p[1] - h[(i + 1) % h.length]![1]), 0) };
}
export interface Gliedfehler { name: string; seite: 'r' | 'l'; ist: ReturnType<typeof schnitt>; soll: Stelle; /** Grösster Versatz einer Kante, Anteil der Körpergrösse. */ kante: number; /** Abweichung des Umfangs, Anteil des Solls. */ umfang: number }
export function missGlieder(f: Figur, stellen: Stelle[]): Gliedfehler[] {
  const netze = f.netze();
  return stellen.flatMap(soll => (['r', 'l'] as const).map(seite => {
    const ist = schnitt(f, netze, soll, seite), kanten = (['breite', 'tiefe'] as const).flatMap(k => soll[k] === undefined ? [] : [Math.abs(ist[k] - soll[k]) / 2 / GROESSE]);
    return { name: soll.name, seite, ist, soll, kante: Math.max(0, ...kanten), umfang: soll.umfang ? ist.umfang / soll.umfang - 1 : 0 };
  }));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const wer = process.argv[2] ?? 'brachgaengerin', m = process.argv.indexOf('--modell'), g = GLIEDER[wer]; if (!g) throw new Error('Unbekannte Figur ' + wer);
  const z = (n?: number) => n === undefined ? '   –' : n.toFixed(0).padStart(4);
  console.log('Stelle            Seite  Breite ist/soll  Tiefe ist/soll  Umfang ist/soll        Kante');
  for (const e of missGlieder(await inStudienhaltung(g.id, m > 0 ? process.argv[m + 1] : undefined), g.stellen)) console.log(e.name.padEnd(18), e.seite, '    ', z(e.ist.breite), z(e.soll.breite), '     ', z(e.ist.tiefe), z(e.soll.tiefe), '     ', z(e.ist.umfang), z(e.soll.umfang), (e.soll.umfang ? (100 * e.umfang).toFixed(1) + ' %' : '').padStart(8), (100 * e.kante).toFixed(2).padStart(6) + ' %');
}
