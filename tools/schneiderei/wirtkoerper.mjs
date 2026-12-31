/**
 * D1767 · node --import tsx tools/schneiderei/wirtkoerper.mjs <aus.glb>
 * Der nackte Schnittkörper des Wirts mit Kopf, Händen und Stiefeln der Spielfigur: Darauf wird gemessen, bevor Stoff zugeschnitten wird.
 */
import * as T from 'three';
import { BEWOHNER } from '../bewohnerschnitt.mjs';
import { koerperform, normalen, verdichte } from '../kleidbau.mjs';
import { baueKoerper } from '../koerperbau.mjs';
import { kopfform } from './kopfform.mjs';
import { bereit, io, knoten, netz } from './einkleiden.mjs';

const FORM = koerperform(.48, 1, 'male');
FORM.formen.push(['stomach/stomach-pregnant-incr', .35], ['torso/torso-scale-horiz-incr', .5]);
const { smoothstep: stufe, clamp, lerp } = T.MathUtils;
/** Halbe Breite des Rumpfs unter dem Stoff je Höhe der Ruhelage, abgelesen aus g150-wirt-ganz-01 abzüglich Stoff (Weste und Hemd 12 mm, Hose 10 mm). */
const BREITE = [[.80, .200], [.88, .206], [1.0, .205], [1.125, .205], [1.25, .200], [1.334, .195]];
/** Formt die Grundfigur nach dem Bild: gerader Rumpf mit Bauch, hoher Nackenmuskel, kräftige Arme und Beine. Tiefe ist im Bild nicht zu sehen; sie wächst halb so stark wie die Breite. */
function forme(P, G) {
  const anteil = (i, art) => G[i].reduce((s, [b, w]) => s + (art.test(b) ? w : 0), 0), arm = P.map((_, i) => anteil(i, /^(upperarm|lowerarm|hand)/));
  const ist = y => { let r = 0; P.forEach((p, i) => { if (arm[i] < .3 && Math.abs(p[1] - y) < .012) r = Math.max(r, Math.abs(p[0])); }); return r; };
  const mal = BREITE.map(([y, b]) => [y, Math.max(1, b / ist(y))]), faktor = y => { let k = 1; while (k < mal.length - 1 && mal[k][0] < y) k++; const [a, b] = [mal[k - 1], mal[k]]; return lerp(a[1], b[1], stufe(y, a[0], b[0])); };
  console.log('Rumpf, Faktor der Breite', mal.map(m => m.map(v => v.toFixed(3)).join(': ')).join('  '));
  return P.map(([x, y, z], i) => {
    const f = 1 + (faktor(clamp(y, .8, 1.334)) - 1) * stufe(y, .62, .84) * (1 - stufe(y, 1.334, 1.42)) * (1 - arm[i]), s = Math.sign(x) || 1, bein = (1 - stufe(y, .74, .9)) * stufe(y, .12, .3);
    let q = [x * f, y, .02 + (z - .02) * (1 + (f - 1) * .5)];
    q = [q[0] + (x - s * .114) * .14 * bein, y, q[2] + (z - .036) * .14 * bein];
    const a = arm[i] * (1 - stufe(Math.abs(x), .6, .69)); q[1] += (y - 1.455) * .12 * a; q[2] += (z - .068) * .12 * a;
    q[1] += .034 * Math.exp(-(((Math.abs(x) - .11) / .065) ** 2)) * stufe(y, 1.43, 1.5); return q;
  });
}
/** Ganzer Grundkörper des Wirts in der Ruhelage des Grundskeletts. */
export function wirtkoerper(orte) { const k = baueKoerper(FORM, orte); k.P = forme(k.P, k.G); return k; }
/** Körper in der Ruhelage des Grundskeletts, nur Haut unter Stoff: ohne Kopf, Hände und Füsse. */
export function schnittkoerper(orte) {
  const k = wirtkoerper(orte), blank = i => k.G[i].reduce((s, [b, w]) => s + (/^(Head|neck|hand|index|middle|ring|pinky|thumb|foot|ball)/.test(b) ? w : 0), 0) > .5;
  const { F, P, von } = verdichte(k.F.filter((f, i) => k.gruppe[i] === 'body' && !f.every(blank)), k.P);
  return { F, P, N: normalen(F, P), G: von.map(i => k.G[i]) };
}
if (process.argv[1]?.endsWith('wirtkoerper.mjs')) {
  await bereit;
  const d = await io.read('public/figuren/held/m-wirt-schneider.glb'), grund = await io.read(BEWOHNER.wirt.skelett), puffer = d.getRoot().listBuffers()[0];
  const orte = new Map(grund.getRoot().listSkins()[0].listJoints().map(b => [b.getName(), b.getWorldTranslation()]));
  const { F, P, N, G } = schnittkoerper(orte), nr = new Map(d.getRoot().listSkins()[0].listJoints().map((b, i) => [b.getName(), i])), p = netz(d, 'SchneiderKleid');
  for (const s of p.listSemantics()) if (!['POSITION', 'NORMAL', 'JOINTS_0', 'WEIGHTS_0'].includes(s)) p.setAttribute(s, null);
  const acc = (typ, feld) => d.createAccessor().setType(typ).setArray(feld).setBuffer(puffer), vier = (l, n) => [0, 1, 2, 3].map(k => l[k]?.[n] ?? 0);
  p.setAttribute('POSITION', acc('VEC3', Float32Array.from(P.flat()))); p.setAttribute('NORMAL', acc('VEC3', Float32Array.from(N.flat())));
  p.setAttribute('JOINTS_0', acc('VEC4', Uint8Array.from(G.flatMap(g => [0, 1, 2, 3].map(k => g[k] ? nr.get(g[k][0]) : 0))))); p.setAttribute('WEIGHTS_0', acc('VEC4', Float32Array.from(G.flatMap(g => vier(g, 1)))));
  p.setIndices(acc('SCALAR', Uint32Array.from(F.flatMap(f => f.slice(2).flatMap((_, i) => [f[0], f[i + 1], f[i + 2]])))));
  knoten(d, 'SchneiderKleid').setExtras({ bau: 'wirtSchneider' }).getMesh().setExtras({}); knoten(d, 'Schattenhuelle')?.dispose();
  kopfform(d);
  await io.write(process.argv[2], d); console.log(process.argv[2], P.length, 'Ecken', T.REVISION);
}
