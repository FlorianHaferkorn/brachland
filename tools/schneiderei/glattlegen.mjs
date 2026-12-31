/**
 * D1767 · Zwei Stellen, die der Stofffall am Wirt nicht so legt wie g150-wirt-ganz-01 (Stand, m, vorn −Z):
 * der Ärmelansatz fällt dort glatt von der Schulter, der Hosenschlitz liegt am Bauch an.
 */
import assert from 'node:assert/strict';
import * as T from 'three';
import { MeshBVH } from 'three-mesh-bvh';

const v = () => new T.Vector3(), stufe = (a, b, x) => T.MathUtils.smoothstep(x, a, b), key = p => p.toArray().map(x => Math.round(x * 1e5)).join('/');
const ecken = (bahnen, r) => Object.keys(bahnen).filter(n => r.test(n)).flatMap(n => bahnen[n]);

/** Gewicht je Ecke: voll an der Armlochnaht, 90 bis 190 mm darunter auslaufend. Glättet das Netz und gibt das Gewicht für die Karten zurück. */
export function aermelansatz({ P, N, bahnen }, { voll = .09, aus = .19, laeufe = 60 } = {}) {
  const I = ecken(bahnen, /^hemd-(aermel|vorderteil|ruecken|passe)/), arm = new Set(ecken(bahnen, /^hemd-aermel/)), nr = new Map(), punkt = [], mitglied = [], nachbar = [];
  const zu = i => { const k = key(P[i]); if (!nr.has(k)) { nr.set(k, punkt.length); punkt.push(P[i].clone()); mitglied.push([]); nachbar.push(new Set()); } return nr.get(k); };
  const e = new Map([...new Set(I)].map(i => { const k = zu(i); mitglied[k].push(i); return [i, k]; }));
  for (let k = 0; k < I.length; k += 3) for (const a of [0, 1, 2]) for (const b of [0, 1, 2]) if (a !== b) nachbar[e.get(I[k + a])].add(e.get(I[k + b]));
  const naht = mitglied.flatMap((m, k) => m.some(i => arm.has(i)) && m.some(i => !arm.has(i)) ? [punkt[k].clone()] : []); assert(naht.length > 40, 'Armlochnaht');
  const kraft = punkt.map((p, k) => { const d = Math.min(...naht.map(q => q.distanceTo(p))); return mitglied[k].some(i => arm.has(i)) ? (1 - stufe(voll, aus, d)) * stufe(1.16, 1.24, p.y) : 1 - stufe(0, .02, d); });
  for (let lauf = 0; lauf < laeufe; lauf++) for (const f of [.5, -.526]) { // Der zweite Gang gibt den Umfang zurück, den der erste nimmt: Nur kurze Falten gehen, die Schulterbreite bleibt.
    const b = punkt.map(p => p.clone());
    punkt.forEach((p, k) => { if (!kraft[k] || nachbar[k].size < 3) return; const m = v(); for (const q of nachbar[k]) m.add(b[q]); p.lerp(m.divideScalar(nachbar[k].size), f * kraft[k]); });
  }
  const gewicht = new Map(); let weit = 0;
  punkt.forEach((p, k) => { if (!kraft[k]) return; for (const i of mitglied[k]) { weit = Math.max(weit, P[i].distanceTo(p)); P[i].copy(p); gewicht.set(i, kraft[k]); } });
  const summe = punkt.map(v);
  for (let k = 0; k < I.length; k += 3) { const t = new T.Triangle(P[I[k]], P[I[k + 1]], P[I[k + 2]]), n = t.getNormal(v()).multiplyScalar(t.getArea()); for (const a of [0, 1, 2]) summe[e.get(I[k + a])].add(n); }
  for (const [i, w] of gewicht) { const n = summe[e.get(i)]; if (n.lengthSq()) N[i].lerp(n.clone().normalize(), w).normalize(); }
  console.log(`Ärmelansatz geglättet, größter Weg ${(1000 * weit).toFixed(0)} mm`);
  return gewicht;
}

/** Die Schlitzleiste lief unter dem Schritt als Zipfel weiter. Sie endet jetzt darüber und liegt auf der Hose. */
export function hosenschlitz({ P, N, bahnen }, { ende = .755, fest = .81 } = {}) {
  const leiste = [...new Set(ecken(bahnen, /^hose-besatz-schlitzleiste/))]; if (!leiste.length) return;
  const unten = Math.min(...leiste.map(i => P[i].y)), vorn = new MeshBVH(new T.BufferGeometry().setFromPoints(P).setIndex(ecken(bahnen, /^hose-(vorderteil|hinterteil)/)));
  const alt = new Map(leiste.map(i => [i, P[i].clone()]));
  for (const i of leiste) {
    const p = P[i], tief = Math.min(...leiste.filter(k => Math.hypot(alt.get(k).x - alt.get(i).x, alt.get(k).y - alt.get(i).y) < .006).map(k => alt.get(k).z)), hinten = alt.get(i).z - tief > .0015;
    if (p.y < fest) p.y = T.MathUtils.mapLinear(p.y, unten, fest, ende, fest);
    const treffer = [-.003, 0, .003].flatMap(x => [-.003, 0, .003].map(y => vorn.raycastFirst(new T.Ray(v().set(p.x + x, p.y + y, -.6), v().set(0, 0, 1)), T.DoubleSide))).filter(Boolean); if (!treffer.length) continue;
    p.z = Math.min(...treffer.map(t => t.point.z)) + (hinten ? .002 : -.0016);
    const n = treffer.reduce((q, t) => q.add(t.face.normal.z > 0 ? t.face.normal.clone().negate() : t.face.normal), v()); if (!hinten && n.lengthSq()) N[i].copy(n).normalize();
  }
}

/** Die gebackenen Falten gehören zum alten Ansatz: Relief und Verdeckung gehen dort zurück, wo das Netz geglättet ist. */
export function kartenGlatt({ I, uv, bahnen, gewicht }, { normale, orm, breite }, texel) {
  const staerke = new Map(); // je Bildpunkt einmal, die Ränder der Dreiecke überlappen
  for (const n of Object.keys(bahnen).filter(n => /^hemd-(aermel|vorderteil|ruecken|passe)/.test(n))) {
    const [ab, l] = bahnen[n];
    for (let k = ab; k < ab + l; k += 3) { const w = [0, 1, 2].reduce((s, a) => s + (gewicht.get(I[k + a]) ?? 0) / 3, 0); if (w > .02) for (const q of texel(uv, I, k, 3, breite)) staerke.set(q, Math.max(w, staerke.get(q) ?? 0)); }
  }
  for (const [q, w] of staerke) {
    const x = (normale[q] / 127.5 - 1) * (1 - .8 * w), y = (normale[q + 1] / 127.5 - 1) * (1 - .8 * w), z = Math.sqrt(Math.max(.01, 1 - x * x - y * y));
    [x, y, z].forEach((c, j) => { normale[q + j] = Math.round(127.5 * (c + 1)); }); orm[q] = Math.round(orm[q] + (235 - Math.min(235, orm[q])) * .8 * w);
  }
}
