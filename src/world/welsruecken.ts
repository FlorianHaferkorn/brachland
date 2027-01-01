/**
 * BRACHLAND — Der Rücken des Flussvaters liegt an der Schütztafel an (D1812)
 *
 * Das Tier ist gebaut wie gemessen, die Tafel hängt je nach Wehr verschieden hoch und schief. Statt zweier Dateien folgt der Rücken im Durchlass einmal beim Laden der Unterkante:
 * Er steigt oder sinkt in einem weichen Bogen längs des Leibs, unmittelbar unter der Tafel wird das Fleisch flach gedrückt. Bauch, Kopf und Schwanz bleiben, Knochen und Trefferkörper auch.
 */
import { BufferAttribute, Matrix3, Vector3, type Mesh, type SkinnedMesh } from 'three';
import type { HoehenFeld } from './lod.js';

export interface Ruecktafel { x: number; kante: (z: number) => number }
/** Luft zwischen Haut und Blech, halbe Dicke der Tafel samt Riegeln, Auslauf des Bogens zur See- und zur Talseite (m). */
export const ANLAGE = { luft: .03, halb: .30, see: 1.7, tal: 2.6 };
const glatt = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Verändert die Netze; nur einmal je Netz aufrufen. */
export function legeRueckenAn(netze: readonly (Mesh | SkinnedMesh)[], haut: SkinnedMesh, { x: tafel, kante }: Ruecktafel): void {
  const p = new Vector3(), n = new Vector3(), lage = (o: Mesh | SkinnedMesh, i: number, aus: Vector3) => { aus.fromBufferAttribute(o.geometry.getAttribute('position'), i); if ('isSkinnedMesh' in o && o.isSkinnedMesh) (o as SkinnedMesh).applyBoneTransform(i, aus); return aus.applyMatrix4(o.matrixWorld); };
  // Höhe des Rückens unter der Tafel, in Streifen quer zum Leib und über drei Streifen gemittelt.
  const N = 14, B = 5.6, hoch = new Float64Array(N).fill(-9), P = haut.geometry.getAttribute('position');
  // Gemessen wird auf den Flächen, nicht an den Ecken: Grosse Dreiecke lassen oben ganze Streifen ohne Ecke, dann galt dort die Flanke als Rücken und das Fleisch stieg durchs Blech (D1837).
  const I = haut.geometry.index!, orte = new Float32Array(P.count * 3), ecke = [new Vector3(), new Vector3(), new Vector3()], TEILE = 10; for (let i = 0; i < P.count; i++) lage(haut, i, p).toArray(orte, i * 3);
  for (let t = 0; t < I.count; t += 3) {
    ecke.forEach((e, k) => e.fromArray(orte, I.getX(t + k) * 3)); const [e0, e1, e2] = ecke; if (Math.min(e0.x, e1.x, e2.x) > tafel + ANLAGE.halb || Math.max(e0.x, e1.x, e2.x) < tafel - ANLAGE.halb) continue;
    for (let u = 0; u <= TEILE; u++) for (let v = 0; v <= TEILE - u; v++) { p.copy(e0).multiplyScalar(1 - (u + v) / TEILE).addScaledVector(e1, u / TEILE).addScaledVector(e2, v / TEILE); if (Math.abs(p.x - tafel) > ANLAGE.halb) continue; const k = Math.floor((p.z + B / 2) / B * N); if (k >= 0 && k < N) hoch[k] = Math.max(hoch[k], p.y); }
  }
  for (let k = 1; k < N; k++) if (hoch[k] < -8) hoch[k] = hoch[k - 1]; for (let k = N - 2; k >= 0; k--) if (hoch[k] < -8) hoch[k] = hoch[k + 1];
  const mittel = hoch.map((_, k) => (hoch[Math.max(0, k - 1)] + hoch[k] + hoch[Math.min(N - 1, k + 1)]) / 3), ruecken = (z: number) => { const f = Math.min(N - 1.001, Math.max(0, (z + B / 2) / B * N - .5)), k = Math.floor(f); return mittel[k] + (mittel[k + 1] - mittel[k]) * (f - k); };
  /** Hub an einer Stelle: über dem Bauch voll, darunter keiner; an den Flanken läuft er aus. */
  const hub = (x: number, y: number, z: number) => { const d = (x - tafel) / (x < tafel ? ANLAGE.see : ANLAGE.tal); if (Math.abs(d) > 2.6) return 0; const h = kante(z) - ANLAGE.luft - ruecken(z); return h * Math.exp(-d * d) * glatt(-1.3, ruecken(z) - .15, y); };
  const E = .02, m = new Vector3(), c = [new Vector3(), new Vector3(), new Vector3()], J = new Matrix3(), JT = new Matrix3(), K = new Matrix3();
  for (const o of netze) {
    // Die Datei speichert Orte gepackt, und die Bindung trägt den Maßstab dazu: erst auspacken, dann je Ecke mit ihrer eigenen Abbildung zurückrechnen.
    for (const name of ['position', 'normal']) { const q = o.geometry.getAttribute(name), a = new Float32Array(q.count * 3); for (let i = 0; i < q.count; i++) { a[i * 3] = q.getX(i); a[i * 3 + 1] = q.getY(i); a[i * 3 + 2] = q.getZ(i); } o.geometry.setAttribute(name, new BufferAttribute(a, 3)); }
    const Q = o.geometry.getAttribute('position') as BufferAttribute, NN = o.geometry.getAttribute('normal') as BufferAttribute, haut3 = (v: Vector3) => { if ('isSkinnedMesh' in o && o.isSkinnedMesh) (o as SkinnedMesh).applyBoneTransform(jetzt, v); return v.applyMatrix4(o.matrixWorld); }; let jetzt = 0;
    for (let i = 0; i < Q.count; i++) {
      lage(o, i, p); let h = hub(p.x, p.y, p.z); const unter = Math.abs(p.x - tafel) < ANLAGE.halb && Math.abs(p.z) < 2.75, gx = (hub(p.x + E, p.y, p.z) - hub(p.x - E, p.y, p.z)) / (2 * E), gy = (hub(p.x, p.y + E, p.z) - hub(p.x, p.y - E, p.z)) / (2 * E), gz = (hub(p.x, p.y, p.z + E) - hub(p.x, p.y, p.z - E)) / (2 * E);
      const decke = kante(p.z) - ANLAGE.luft; let platt = false; if (unter && p.y + h > decke) { h = decke - p.y; platt = true; }
      if (!h) continue;
      jetzt = i; for (let k = 0; k < 3; k++) { m.fromBufferAttribute(Q, i); m.setComponent(k, m.getComponent(k) + 1); haut3(m); c[k].copy(m).sub(p); }
      J.set(c[0].x, c[1].x, c[2].x, c[0].y, c[1].y, c[2].y, c[0].z, c[1].z, c[2].z); JT.copy(J).transpose(); J.invert();
      m.set(0, h, 0).applyMatrix3(J); Q.setXYZ(i, Q.getX(i) + m.x, Q.getY(i) + m.y, Q.getZ(i) + m.z);
      // Normale in die Welt (Kehrwert der Abbildung), mit dem Bogen kippen, zurück.
      n.fromBufferAttribute(NN, i).applyMatrix3(K.copy(J).transpose()).normalize(); const f = n.y / Math.max(.2, 1 + gy); n.set(n.x - f * gx, f, n.z - f * gz); if (platt) n.set(n.x * .3, 1, n.z * .3); n.normalize().applyMatrix3(JT).normalize(); NN.setXYZ(i, n.x, n.y, n.z);
    }
    Q.needsUpdate = NN.needsUpdate = true; o.geometry.computeBoundingSphere();
  }
}

/**
 * Lage der mittleren Tafel im Raum des Modells: `x` längs, `kante(z)` ihre Unterkante über dem Spiegel; `null` ohne Betonwehr. Das neue Wehr nennt seine Masse in den Daten (D1786). Im älteren
 * (`wehrbau.ts`, D1780) stehen sie in der Bauformel: Dort hängt die Tafel tiefer und stark verkantet. Der Test misst beide am gebauten Stahl nach.
 */
export function rueckentafel(feld: HoehenFeld, ziel: boolean): Ruecktafel | null {
  const W = feld.staubecken?.plan.wehr; if (!W) return null; const b = W.weite / 2;
  if (ziel && W.ziel) { const T = W.ziel.tafelmitte; return { x: -.28, kante: z => T.unten - T.kipp * z / (2 * (b - .03)) }; }
  return { x: .06, kante: z => .80 - .85 * (z / (2 * (b - .1)) + .5) };
}
