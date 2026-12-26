/**
 * D1028. Das Treibholz im Riegel des Staubeckens: gestrandete Stämme quer und längs, dazwischen verkeiltes Astwerk.
 * Die Stämme liegen auf dem Grund oder schwimmen an, jeder stützt sich auf den, der vor ihm kam. Gezeichnet werden sie
 * mit dem Uferholz (`uferholz.ts`) in einem Zug.
 */
import * as THREE from 'three';
import { hoeheAufFlaeche, type HoehenFeld } from './lod.js';
import { mulberry } from './props.js';
import type { Staubecken } from './staubecken.js';

export interface Holzgruppe { fuss: THREE.Vector3; wurzel: boolean; teile: { matrix: THREE.Matrix4; farbe: THREE.Color }[] }
const HOCH = new THREE.Vector3(0, 1, 0);

export function riegelholz(feld: HoehenFeld): Holzgruppe[] {
  const becken = feld.staubecken;
  if (!becken) return [];
  const { linie, scharten } = becken.plan.damm, S = becken.spiegel, gruppen: Holzgruppe[] = [], zuf = mulberry(102_801);
  const boden = (x: number, z: number) => hoeheAufFlaeche(feld, x, z);
  for (let i = 1; i < linie.length; i++) {
    const [ax, az] = linie[i - 1], [bx, bz] = linie[i], lang = Math.hypot(bx - ax, bz - az), tx = (bx - ax) / lang, tz = (bz - az) / lang;
    const ort = (s: number, ab: number) => new THREE.Vector3(ax + tx * s - tz * ab, 0, az + tz * s + tx * ab);
    for (let s0 = 0; s0 < lang; s0 += 2.2) {
      const fuss = ort(s0 + 1.1, .1);
      fuss.y = boden(fuss.x, fuss.z);
      // Wo das Ufer höher steht als die Krone, kommt kein Treibholz mehr hin; in den Scharten zieht das Wasser es fort.
      if (!((becken.riegel(fuss.x, fuss.z)?.hoch ?? -9) > fuss.y - .06)) continue;
      const teile: Holzgruppe['teile'] = [], haufen: { p: THREE.Vector3; r: number }[] = [];
      const ast = (a: THREE.Vector3, b: THREE.Vector3, r: number, ton: THREE.Color) => {
        const v = b.clone().sub(a), h = v.length();
        teile.push({ matrix: new THREE.Matrix4().compose(a.clone().lerp(b, .5), new THREE.Quaternion().setFromUnitVectors(HOCH, v.normalize()), new THREE.Vector3(r, h, r * .92)), farbe: ton.clone().multiplyScalar(Math.min(a.y, b.y) < S + .06 ? .55 : .8 + .4 * zuf()) });
      };
      const auflage = (p: THREE.Vector3, r: number) => { let y = Math.max(boden(p.x, p.z), S - r * 1.1) + r * .7; for (const h of haufen) if (Math.hypot(h.p.x - p.x, h.p.z - p.z) < h.r + r + .05) y = Math.max(y, h.p.y + (h.r + r) * .82); return y; };
      const lege = (s: number, ab: number, winkel: number, l: number, r: number, farbe: string) => {
        const m = ort(s, ab), dx = tx * Math.cos(winkel) - tz * Math.sin(winkel), dz = tz * Math.cos(winkel) + tx * Math.sin(winkel), a = m.clone(), b = m.clone();
        a.x -= dx * l / 2; a.z -= dz * l / 2; b.x += dx * l / 2; b.z += dz * l / 2; a.y = auflage(a, r); b.y = auflage(b, r * .7);
        // Der Stamm ruht auf dem höchsten Auflager dazwischen, nicht nur auf seinen Enden.
        for (const t of [.25, .5, .75]) { const q = a.clone().lerp(b, t), h = auflage(q, r) - q.y; if (h > 0) { a.y += h; b.y += h * .8; } }
        // Höher als eine Mannslänge türmt kein Hochwasser einen kleinen Bach auf.
        const zuviel = Math.max(a.y, b.y) - S - 1.1; if (zuviel > 0) { a.y -= zuviel; b.y -= zuviel; }
        ast(a, b, r, new THREE.Color(farbe));
        for (const t of [.1, .3, .5, .7, .9]) haufen.push({ p: a.clone().lerp(b, t), r });
        return [a, b] as const;
      };
      for (let k = 0; k < 2; k++) lege(s0 + 1.1 + (zuf() - .5), -.75 + k * .85 + (zuf() - .5) * .4, (zuf() - .5) * .7, 3.4 + 3.2 * zuf(), .13 + .13 * zuf(), k ? '#7c6a55' : '#5b4a3a');
      const [a, b] = lege(s0 + 2.2 * zuf(), -.1, Math.PI / 2 + (zuf() - .5) * .9, 2.6 + 2 * zuf(), .09 + .08 * zuf(), '#87755f');
      // Ein abgebrochener Aststumpf am Querstamm.
      { const m = a.clone().lerp(b, .3 + .4 * zuf()), e = m.clone().add(new THREE.Vector3((zuf() - .5) * .8, .35 + .4 * zuf(), (zuf() - .5) * .8)); ast(m, e, .04, new THREE.Color('#8d7d68')); }
      for (let k = 0; k < 9; k++) lege(s0 + 2.4 * zuf(), -1.5 + 2.6 * zuf(), zuf() * 6.28, .8 + 1.9 * zuf(), .018 + .04 * zuf() ** 2, zuf() < .4 ? '#92836f' : '#5f4e3e');
      if (scharten.some(o => Math.hypot(o.ort[0] - fuss.x, o.ort[1] - fuss.z) < 1.6)) continue;
      gruppen.push({ fuss, wurzel: false, teile });
    }
  }
  if (becken.plan.verhau) gruppen.push(...verhau(feld, becken, becken.plan.verhau));
  return gruppen;
}

/**
 * D1366: Was die Flut angeschwemmt hat. Hinter dem Tier türmen sich ganze Bäume gegen den Riegel, davor treiben Stämme, am Ufer liegt ein Saum aus Ästen.
 * Der Platz des Flussvaters bleibt frei; in der Lücke zwischen den Haufen liegt er selbst.
 */
function verhau(feld: HoehenFeld, becken: Staubecken, V: NonNullable<Staubecken['plan']['verhau']>): Holzgruppe[] {
  const { umriss, damm: { linie }, rinne, wende } = becken.plan, S = becken.spiegel, gruppen: Holzgruppe[] = [], zuf = mulberry(136_601);
  const boden = (x: number, z: number) => hoeheAufFlaeche(feld, x, z), TOENE = ['#5b4a3a', '#6d5b49', '#7c6a55', '#4e4135'].map(f => new THREE.Color(f));
  const [ux, uz] = [rinne.bis[0] - rinne.von[0], rinne.bis[1] - rinne.von[1]], ul = ux * ux + uz * uz;
  const beimTier = (x: number, z: number, luft: number) => { const t = Math.max(-.25, Math.min(1, ((x - rinne.von[0]) * ux + (z - rinne.von[1]) * uz) / ul)); return Math.hypot(x - rinne.von[0] - ux * t, z - rinne.von[1] - uz * t) < 3.1 + luft || Math.hypot(x - wende.ort[0], z - wende.ort[1]) < wende.radius - .6 + luft; };
  const stab = (a: THREE.Vector3, b: THREE.Vector3, r: number): Holzgruppe['teile'][number] => {
    const v = b.clone().sub(a), h = v.length(), nass = Math.min(a.y, b.y) < S + .1;
    return { matrix: new THREE.Matrix4().compose(a.clone().lerp(b, .5), new THREE.Quaternion().setFromUnitVectors(HOCH, v.normalize()), new THREE.Vector3(r, h, r * .92)), farbe: TOENE[Math.floor(zuf() * TOENE.length)].clone().multiplyScalar(nass ? .6 : .85 + .4 * zuf()) };
  };
  /** Ein Stamm mit Aststümpfen, am dicken Ende mit Wurzelteller. */
  const baum = (a: THREE.Vector3, b: THREE.Vector3, r: number, wurzel: boolean) => {
    const teile = [stab(a, b, r)], v = b.clone().sub(a), l = v.length();
    for (let k = 0; k < Math.round(l * .8); k++) { const t = .35 + .6 * zuf(), m = a.clone().lerp(b, t), w = zuf() * 6.28, q = (.4 + 1.1 * zuf()) * (1.15 - t * .6); teile.push(stab(m, m.clone().add(new THREE.Vector3(Math.cos(w) * q + v.x / l * q * .6, Math.abs(Math.sin(w)) * q * .8, Math.sin(w) * q + v.z / l * q * .6)), r * (.16 + .16 * zuf()))); }
    if (wurzel) for (let k = 0; k < 8; k++) { const w = k * .785 + zuf() * .5, quer = new THREE.Vector3(-v.z / l, 0, v.x / l), e = a.clone().addScaledVector(quer, Math.cos(w) * r * 3.4).addScaledVector(v, -.5 * r / l); e.y += Math.sin(w) * r * 3.4; teile.push(stab(a, e, r * .3)); }
    return teile;
  };
  // Der Verhau: hinten hoch, zum Wasser hin flach; jeder Stamm liegt auf denen darunter.
  for (let i = 1; i < linie.length; i++) {
    const [ax, az] = linie[i - 1], [bx, bz] = linie[i], lang = Math.hypot(bx - ax, bz - az), tx = (bx - ax) / lang, tz = (bz - az) / lang;
    for (let s0 = 0; s0 < lang; s0 += 2.2) {
      const mx = ax + tx * (s0 + 1.1), mz = az + tz * (s0 + 1.1), grund = boden(mx, mz);
      if (!((becken.riegel(mx, mz)?.hoch ?? -9) > grund - .06)) continue;
      const teile: Holzgruppe['teile'] = [], rand = Math.min(1, Math.min(s0, lang - s0) / 9 + .25);
      for (let k = 0; k < V.lagen; k++) {
        const u = (k + zuf() * .7) / V.lagen, ab = .7 - (V.tief + .7) * u ** 1.4, y = S + (V.hoch * (1 - u) ** 1.3 * (.65 + .5 * zuf())) * rand, r = .17 + .2 * zuf() ** 2, l = 4.5 + 5 * zuf(), steil = zuf() < .22;
        const w = (zuf() - .5) * (steil ? 2.4 : 1.1), dx = tx * Math.cos(w) - tz * Math.sin(w), dz = tz * Math.cos(w) + tx * Math.sin(w), px = mx - tz * ab, pz = mz + tx * ab, nick = steil ? .35 + .35 * zuf() : (zuf() - .5) * .16;
        const a = new THREE.Vector3(px - dx * l / 2, y - l / 2 * nick, pz - dz * l / 2), b = new THREE.Vector3(px + dx * l / 2, y + l / 2 * nick, pz + dz * l / 2);
        if ([0, .25, .5, .75, 1].some(t => { const q = a.clone().lerp(b, t); return beimTier(q.x, q.z, .3); })) continue;
        teile.push(...baum(a, b, r, zuf() < .35));
      }
      if (teile.length) gruppen.push({ fuss: new THREE.Vector3(mx, grund, mz), wurzel: false, teile });
    }
  }
  const xs = umriss.map(p => p[0]), zs = umriss.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
  // Treibende Stämme: Sie sammeln sich vor dem Riegel, weiter oben sind es einzelne.
  for (let k = 0, n = 0; k < V.treiber * 40 && n < V.treiber; k++) {
    const x = linie[0][0] - (x1 - x0) * zuf() ** 2.4, z = z0 + (z1 - z0) * zuf(), l = 2.5 + 5.5 * zuf(), r = .1 + .15 * zuf(), w = zuf() * 6.28, dx = Math.cos(w) * l / 2, dz = Math.sin(w) * l / 2;
    if ([-1, 0, 1].some(t => (becken.tiefe(x + dx * t, z + dz * t) ?? 0) < .45 || beimTier(x + dx * t, z + dz * t, 1.6))) continue;
    n++; gruppen.push({ fuss: new THREE.Vector3(x, S, z), wurzel: false, teile: baum(new THREE.Vector3(x - dx, S - r * .25, z - dz), new THREE.Vector3(x + dx, S - r * .45, z + dz), r, zuf() < .4) });
  }
  // Schwemmsaum: wo der Spiegel ans Land stösst, liegen Äste längs zum Ufer.
  const G = 1.1;
  for (let x = x0; x < x1; x += G) for (let z = z0; z < z1; z += G) {
    if (zuf() > V.saum) continue;
    const t = becken.tiefe(x, z); if (t === undefined || t <= .01 || t > .16) continue;
    const gx = boden(x + .5, z) - boden(x - .5, z), gz = boden(x, z + .5) - boden(x, z - .5), w0 = Math.atan2(gx, -gz), teile: Holzgruppe['teile'] = [];
    for (let k = 0; k < 4; k++) {
      const w = w0 + (zuf() - .5) * .9, l = .5 + 1.5 * zuf(), r = .014 + .03 * zuf() ** 2, px = x + (zuf() - .5) * G, pz = z + (zuf() - .5) * G, p = (s: number) => { const qx = px + Math.cos(w) * l / 2 * s, qz = pz + Math.sin(w) * l / 2 * s; return new THREE.Vector3(qx, Math.max(S, boden(qx, qz)) + r * .6, qz); };
      teile.push(stab(p(-1), p(1), r));
    }
    gruppen.push({ fuss: new THREE.Vector3(x, S, z), wurzel: false, teile });
  }
  return gruppen;
}
