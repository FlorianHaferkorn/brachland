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
  // D1830: Nur der Scheitel stützt die Tafel. Ein gemeinsamer Hub erhält die
  // Rundung. Das Maximum über dem schiefen Blech liegt an einer Ecke oder am
  // Schnitt einer Dreieckskante mit den beiden Grenzen des Riegels.
  const I = haut.geometry.index!, P = haut.geometry.getAttribute('position');
  const orte = Array.from({ length: P.count }, (_, i) => lage(haut, i, new Vector3()));
  const ab = tafel - ANLAGE.halb, bis = tafel + ANLAGE.halb;
  let hubMitte = Infinity;
  function beruehre(y: number, z: number) {
    hubMitte = Math.min(hubMitte, kante(z) - ANLAGE.luft - y);
  }
  for (const a of orte) if (a.x >= ab && a.x <= bis) beruehre(a.y, a.z);
  for (let i = 0; i < I.count; i += 3) {
    for (let j = 0; j < 3; j++) {
      const a = orte[I.getX(i + j)], b = orte[I.getX(i + (j + 1) % 3)];
      if (a.x >= b.x || b.x < ab || a.x > bis) continue;
      for (const x of [ab, bis]) if (x > a.x && x < b.x) {
        const t = (x - a.x) / (b.x - a.x);
        beruehre(a.y + t * (b.y - a.y), a.z + t * (b.z - a.z));
      }
    }
  }
  if (!Number.isFinite(hubMitte)) return;
  const hub = (x: number, y: number) => {
    const d = Math.max(0, Math.abs(x - tafel) - ANLAGE.halb) / (x < tafel ? ANLAGE.see : ANLAGE.tal);
    return hubMitte * Math.exp(-d * d) * glatt(2.6, 2, d) * glatt(-1.3, 1.4, y);
  };
  const E = .02, m = new Vector3(), c = [new Vector3(), new Vector3(), new Vector3()], J = new Matrix3(), JT = new Matrix3(), K = new Matrix3();
  for (const o of netze) {
    // Die Datei speichert Orte gepackt, und die Bindung trägt den Maßstab dazu: erst auspacken, dann je Ecke mit ihrer eigenen Abbildung zurückrechnen.
    for (const name of ['position', 'normal']) { const q = o.geometry.getAttribute(name), a = new Float32Array(q.count * 3); for (let i = 0; i < q.count; i++) { a[i * 3] = q.getX(i); a[i * 3 + 1] = q.getY(i); a[i * 3 + 2] = q.getZ(i); } o.geometry.setAttribute(name, new BufferAttribute(a, 3)); }
    const Q = o.geometry.getAttribute('position') as BufferAttribute, NN = o.geometry.getAttribute('normal') as BufferAttribute, haut3 = (v: Vector3) => { if ('isSkinnedMesh' in o && o.isSkinnedMesh) (o as SkinnedMesh).applyBoneTransform(jetzt, v); return v.applyMatrix4(o.matrixWorld); }; let jetzt = 0;
    for (let i = 0; i < Q.count; i++) {
      lage(o, i, p);
      const h = hub(p.x, p.y), gx = (hub(p.x + E, p.y) - hub(p.x - E, p.y)) / (2 * E);
      const gy = (hub(p.x, p.y + E) - hub(p.x, p.y - E)) / (2 * E);
      if (!h) continue;
      jetzt = i; for (let k = 0; k < 3; k++) { m.fromBufferAttribute(Q, i); m.setComponent(k, m.getComponent(k) + 1); haut3(m); c[k].copy(m).sub(p); }
      J.set(c[0].x, c[1].x, c[2].x, c[0].y, c[1].y, c[2].y, c[0].z, c[1].z, c[2].z); JT.copy(J).transpose(); J.invert();
      m.set(0, h, 0).applyMatrix3(J); Q.setXYZ(i, Q.getX(i) + m.x, Q.getY(i) + m.y, Q.getZ(i) + m.z);
      // Normale in die Welt (Kehrwert der Abbildung), mit dem Bogen kippen, zurück.
      n.fromBufferAttribute(NN, i).applyMatrix3(K.copy(J).transpose()).normalize(); const f = n.y / Math.max(.2, 1 + gy); n.set(n.x - f * gx, f, n.z); n.normalize().applyMatrix3(JT).normalize(); NN.setXYZ(i, n.x, n.y, n.z);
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
  // wehrbau.am bei y = 0: −0,26 + 0,5 × 0,8 und 0,62 + 0,25.
  return { x: .14, kante: z => .87 - .85 * (z / (2 * (b - .1)) + .5) };
}
