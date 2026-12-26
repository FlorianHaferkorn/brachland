/** Sammelt Flächen für ein Netz aus wenigen Zeichenaufrufen (D1410): Ort, Normale, UV in Metern, Farbe je Punkt. */
import * as THREE from 'three';

export type P3 = readonly [number, number, number];
type P2 = readonly [number, number];
export type Ton = readonly [number, number, number];

export const ton = (hex: string, faktor = 1): Ton => { const c = new THREE.Color(hex); return [c.r * faktor, c.g * faktor, c.b * faktor]; };
export const mal = (t: Ton, f: number): Ton => [t[0] * f, t[1] * f, t[2] * f];

/** Örtliches System an einer Wand: x von außen gesehen nach rechts, y nach oben, z aus der Wand heraus. */
export interface Rahmen { x: number; y: number; z: number; nx: number; nz: number }
export const imRahmen = (r: Rahmen, x: number, y: number, z: number): P3 => [r.x + r.nz * x + r.nx * z, r.y + y, r.z - r.nx * x + r.nz * z];

export class Netzbau {
  readonly ort: number[] = []; readonly normale: number[] = []; readonly uv: number[] = []; readonly farbe: number[] = [];
  /** Weitere Werte je Punkt, zum Beispiel Moos oder Scheibenmaße. */
  readonly mehr: number[] = [];

  punkt(p: P3, n: P3, uv: P2, t: Ton, mehr?: readonly number[]) {
    this.ort.push(...p); this.normale.push(...n); this.uv.push(...uv); this.farbe.push(...t);
    if (mehr) this.mehr.push(...mehr);
  }

  /** Viereck, dessen Vorderseite nach `n` zeigt; die Reihenfolge der Ecken ist gleichgültig, solange sie umläuft. */
  viereck(p: readonly P3[], n: P3, uv: readonly P2[], t: Ton | readonly Ton[], normalen?: readonly P3[], mehr?: readonly (readonly number[])[]) {
    const [a, b, c, d] = p;
    // Kreuzprodukt der Diagonalen: bleibt auch dann richtig, wenn zwei Ecken zusammenfallen.
    const e = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], f = [d[0] - b[0], d[1] - b[1], d[2] - b[2]];
    const s = (e[1] * f[2] - e[2] * f[1]) * n[0] + (e[2] * f[0] - e[0] * f[2]) * n[1] + (e[0] * f[1] - e[1] * f[0]) * n[2];
    const einzeln = typeof t[0] === 'number';
    for (const i of s >= 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2])
      this.punkt(p[i], normalen?.[i] ?? n, uv[i], einzeln ? t as Ton : (t as readonly Ton[])[i], mehr?.[i]);
  }

  /** Quader im Wandsystem; die Faser läuft entlang der längsten Kante. `neig` senkt die Vorderkante der Oberseite. */
  kasten(r: Rahmen, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, t: Ton, seiten = 'vloru', neig = 0) {
    const l = [x1 - x0, y1 - y0, z1 - z0], lang = l.indexOf(Math.max(...l)), v = y1 - neig;
    const su = Math.abs(x0 * 3.17 + y0 * 1.91 + z0 * 5.3 + r.x * .73) % 1, sv = Math.abs(x1 * 2.3 + y1 * .77 + r.z * .41) % 1;
    const P = (x: number, y: number, z: number) => imRahmen(r, x, y, z);
    const flaeche = (e: readonly P3[], n: P3, quer: number, faktor = 1) => this.viereck(e.map(q => P(...q)), n, e.map((q): P2 => {
      const m = [q[0] - x0, q[1] - y0, q[2] - z0];
      return quer === lang ? [m[(lang + 1) % 3] + su, m[(lang + 2) % 3] + sv] : [m[3 - quer - lang] + su, m[lang] + sv];
    }), faktor === 1 ? t : mal(t, faktor));
    const aus: P3 = [r.nx, 0, r.nz], links: P3 = [-r.nz, 0, r.nx], rechts: P3 = [r.nz, 0, -r.nx];
    if (seiten.includes('v')) flaeche([[x0, y0, z1], [x1, y0, z1], [x1, v, z1], [x0, v, z1]], aus, 2);
    if (seiten.includes('h')) flaeche([[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]], [-r.nx, 0, -r.nz], 2);
    if (seiten.includes('l')) flaeche([[x0, y0, z0], [x0, y0, z1], [x0, v, z1], [x0, y1, z0]], links, 0);
    if (seiten.includes('r')) flaeche([[x1, y0, z0], [x1, y0, z1], [x1, v, z1], [x1, y1, z0]], rechts, 0);
    if (seiten.includes('o')) flaeche([[x0, y1, z0], [x1, y1, z0], [x1, v, z1], [x0, v, z1]], [0, 1, 0], 1);
    if (seiten.includes('u')) flaeche([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], [0, -1, 0], 1, .7);
  }

  /** Rohr entlang eines Linienzugs; `r` je Punkt oder fest. Die Faser läuft längs. */
  rohr(punkte: readonly P3[], r: number | readonly number[], seiten: number, t: Ton | ((i: number, k: number) => Ton), deckel = false, uvMass = 1) {
    const V = (p: P3) => new THREE.Vector3(...p), n = punkte.length, ringe: { p: P3; n: P3; uv: P2 }[][] = [];
    let quer = new THREE.Vector3(), lang = 0;
    const radius = (i: number) => typeof r === 'number' ? r : r[i];
    for (let i = 0; i < n; i++) {
      const vor = V(punkte[Math.min(n - 1, i + 1)]).sub(V(punkte[Math.max(0, i - 1)])).normalize();
      if (!i) quer = new THREE.Vector3(Math.abs(vor.y) > .9 ? 1 : 0, Math.abs(vor.y) > .9 ? 0 : 1, 0);
      else lang += V(punkte[i]).distanceTo(V(punkte[i - 1]));
      quer = quer.sub(vor.clone().multiplyScalar(quer.dot(vor))).normalize();
      const hoch = new THREE.Vector3().crossVectors(vor, quer);
      ringe.push(Array.from({ length: seiten + 1 }, (_, k) => {
        const w = k / seiten * Math.PI * 2, d = quer.clone().multiplyScalar(Math.cos(w)).addScaledVector(hoch, Math.sin(w));
        return { p: V(punkte[i]).addScaledVector(d, radius(i)).toArray() as unknown as P3, n: d.toArray() as unknown as P3, uv: [k / seiten * 6.283 * Math.max(radius(i), .02) * uvMass + punkte[0][0] % 1, lang * uvMass + punkte[0][2] % 1] as P2 };
      }));
    }
    const farbe = (i: number, k: number) => typeof t === 'function' ? t(i, k) : t;
    for (let i = 0; i + 1 < n; i++) for (let k = 0; k < seiten; k++) {
      const e = [ringe[i][k], ringe[i][k + 1], ringe[i + 1][k + 1], ringe[i + 1][k]];
      const m: P3 = [e[0].n[0] + e[2].n[0], e[0].n[1] + e[2].n[1], e[0].n[2] + e[2].n[2]];
      this.viereck(e.map(q => q.p), m, e.map(q => q.uv), [farbe(i, k), farbe(i, k + 1), farbe(i + 1, k + 1), farbe(i + 1, k)], e.map(q => q.n));
    }
    if (deckel) for (const i of [0, n - 1]) {
      const vor = V(punkte[i]).sub(V(punkte[i ? n - 2 : 1])).normalize().toArray() as unknown as P3;
      for (let k = 0; k < seiten; k++) {
        const e = [punkte[i], ringe[i][k].p, ringe[i][k + 1].p, punkte[i]] as const, w = (q: number): P2 => [.5 + Math.cos(q / seiten * 6.283) * radius(i), .5 + Math.sin(q / seiten * 6.283) * radius(i)];
        this.viereck(e, vor, [[.5, .5], w(k), w(k + 1), [.5, .5]], [mal(farbe(i, 0), 1.5), farbe(i, 0), farbe(i, 0), mal(farbe(i, 0), 1.5)]);
      }
    }
  }

  geometrie(mehr?: [name: string, groesse: number]): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.ort, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.normale, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.farbe, 3));
    if (mehr) g.setAttribute(mehr[0], new THREE.Float32BufferAttribute(this.mehr, mehr[1]));
    return g;
  }
}
