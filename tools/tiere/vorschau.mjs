/**
 * D761: Formvorschau eines Tiermodells in reinem Node (Tiefenpuffer, Sonne mit Schatten, Himmelslicht).
 * Für Form, Farbe und Pose beim Bauen. Kein Ersatz für Bilder aus dem Spiel: anderes Licht, kein Nebel, keine Karten.
 *   node tools/tiere/vorschau.mjs <modell.glb> <ziel.png> "drei@Halt:1.4,seite@Schritt:0.5" [breite=760] [ausblenden=Netz+Netz]
 */
import { readFile } from 'node:fs/promises';
import sharp from 'sharp';
import { AnimationMixer, Color, Vector3 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

const [pfad, ziel, liste = 'drei', ...rest] = process.argv.slice(2);
const wahl = Object.fromEntries(rest.map(r => r.split('='))), B = +(wahl.breite ?? 760), H = Math.round(B * .72), weg = (wahl.ausblenden ?? '').split('+');
const modell = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(new Uint8Array(await readFile(pfad)).buffer, '');
const mixer = new AnimationMixer(modell.scene), SS = 2, W = B * SS, HH = H * SS;
const BLICK = { drei: [-.75, .32, -1], rechts: [.75, .32, -1], seite: [-1, .1, 0], vorn: [0, .1, -1], hinten: [.6, .35, 1], oben: [-.05, 1, -.02], kopf: [-.8, .22, -1] };

function netze(clip, zeit) {
  mixer.stopAllAction();
  if (clip) { const c = modell.animations.find(a => a.name === clip); if (!c) throw Error('Clip fehlt: ' + clip); mixer.clipAction(c).play(); mixer.setTime(zeit); }
  modell.scene.updateMatrixWorld(true);
  const aus = [], v = new Vector3(), c = new Color();
  modell.scene.traverse(o => {
    if (!o.isMesh || o.name.endsWith('_fern') !== !!wahl.fern && !(wahl.fern && o.name === 'Augen') || weg.includes(o.name)) return;
    if (o.skeleton) o.skeleton.update();
    const g = o.geometry; if (!g.attributes.normal) g.computeVertexNormals(); const n = g.attributes.position.count, p = new Float32Array(n * 3), f = new Float32Array(n * 3), nn = new Float32Array(n * 3), idx = g.index.array, A = new Vector3(), Q = new Vector3();
    for (let i = 0; i < n; i++) {
      o.getVertexPosition(i, v).applyMatrix4(o.matrixWorld).toArray(p, i * 3);
      // Normale über einen kleinen Versatz durch dieselbe Verformung.
      if (o.isSkinnedMesh) { A.fromBufferAttribute(g.attributes.normal, i).multiplyScalar(.001).add(Q.fromBufferAttribute(g.attributes.position, i)); o.applyBoneTransform(i, A); A.applyMatrix4(o.matrixWorld); } else A.fromBufferAttribute(g.attributes.normal, i).transformDirection(o.matrixWorld).multiplyScalar(.001).add(v);
      A.sub(v).normalize().toArray(nn, i * 3);
      if (g.attributes.color) c.fromBufferAttribute(g.attributes.color, i); else c.setRGB(1, 1, 1); c.multiply(o.material.color).toArray(f, i * 3);
    }
    aus.push({ p, f, nn, idx, rau: o.material.roughness ?? .8, beid: o.material.side === 2 });
  });
  return aus;
}
/** Rastert Dreiecke in einen Tiefenpuffer; `male` bekommt Bildpunkt, Gewichte und Ecken. */
function raster(xy, idx, w, h, tiefe, male) {
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3, ax = xy[a], ay = xy[a + 1], bx = xy[b], by = xy[b + 1], cx = xy[c], cy = xy[c + 1], F = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    if (Math.abs(F) < 1e-9) continue;
    const x0 = Math.max(0, Math.ceil(Math.min(ax, bx, cx) - .5)), x1 = Math.min(w - 1, Math.floor(Math.max(ax, bx, cx) - .5)), y0 = Math.max(0, Math.ceil(Math.min(ay, by, cy) - .5)), y1 = Math.min(h - 1, Math.floor(Math.max(ay, by, cy) - .5));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const px = x + .5, py = y + .5, v = ((px - ax) * (cy - ay) - (py - ay) * (cx - ax)) / F, u = ((bx - ax) * (py - ay) - (by - ay) * (px - ax)) / F, s = 1 - u - v;
      if (s < 0 || u < 0 || v < 0) continue;
      const z = s * xy[a + 2] + v * xy[b + 2] + u * xy[c + 2], q = y * w + x;
      if (z < tiefe[q]) { tiefe[q] = z; male?.(q, a, b, c, s, v, u); }
    }
  }
}
const bilder = [];
for (const eintrag of liste.split(',')) {
  const [ansicht, was] = eintrag.split('@'), [clip, zeit] = (was ?? '').split(':'), N = netze(clip, +(zeit ?? 0));
  const lo = [9, 9, 9], hi = [-9, -9, -9]; for (const n of N) for (let i = 0; i < n.p.length; i++) { lo[i % 3] = Math.min(lo[i % 3], n.p[i]); hi[i % 3] = Math.max(hi[i % 3], n.p[i]); }
  const mitte = new Vector3(...lo.map((v, k) => (v + hi[k]) / 2)), gross = new Vector3(...hi).sub(new Vector3(...lo)).length();
  let ausschnitt = gross * .56; if (ansicht === 'kopf') { mitte.set(0, 0, 0); let n = 0; for (const m of N) for (let i = 0; i < m.p.length; i += 3) if (m.p[i + 2] < lo[2] + gross * .17) { mitte.x += m.p[i]; mitte.y += m.p[i + 1]; mitte.z += m.p[i + 2]; n++; } mitte.divideScalar(n); ausschnitt = gross * .17; }
  const vor = new Vector3(...BLICK[ansicht]).normalize(), re = new Vector3(0, 1, 0).cross(vor).normalize(), ho = vor.clone().cross(re), sonne = new Vector3(-.55, .72, -.42).normalize(), sr = new Vector3(0, 1, 0).cross(sonne).normalize(), sh = sonne.clone().cross(sr);
  const proj = (p, r, u, f, w, h, m) => { const o = new Float32Array(p.length); for (let i = 0; i < p.length; i += 3) { const x = p[i] - mitte.x, y = p[i + 1] - mitte.y, z = p[i + 2] - mitte.z; o[i] = w / 2 + (x * r.x + y * r.y + z * r.z) * m; o[i + 1] = h / 2 - (x * u.x + y * u.y + z * u.z) * m; o[i + 2] = -(x * f.x + y * f.y + z * f.z); } return o; };
  const boden = { p: new Float32Array([-4, lo[1], -4, 4, lo[1], -4, 4, lo[1], 4, -4, lo[1], 4]), f: new Float32Array(12).fill(.09), nn: new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]), idx: [0, 1, 2, 0, 2, 3], rau: 1, beid: true };
  const alle = [...N, boden], T = 1400, ms = T / gross / 1.15, licht = new Float32Array(T * T).fill(1e9); for (const n of N) raster(proj(n.p, sr, sh, sonne, T, T, ms), n.idx, T, T, licht);
  const farbe = new Float32Array(W * HH * 3).fill(.035), tiefe = new Float32Array(W * HH).fill(1e9), mass = HH / 2 / ausschnitt / .72, P = new Vector3(), n3 = new Vector3(), halb = sonne.clone().add(vor).normalize();
  for (const n of alle) raster(proj(n.p, re, ho, vor, W, HH, mass), n.idx, W, HH, tiefe, (q, a, b, c, s, v, u) => {
    const hol = (f, k) => f[a + k] * s + f[b + k] * v + f[c + k] * u; n3.set(hol(n.nn, 0), hol(n.nn, 1), hol(n.nn, 2)).normalize(); if (n.beid && n3.dot(vor) < 0) n3.negate();
    P.set(hol(n.p, 0), hol(n.p, 1), hol(n.p, 2)).addScaledVector(n3, gross * .003).sub(mitte); const lx = Math.floor(T / 2 + P.dot(sr) * ms), ly = Math.floor(T / 2 - P.dot(sh) * ms); let hell = 0;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const z = licht[(ly + j) * T + lx + i]; if (z === undefined || z > -P.dot(sonne) - gross * .002) hell += 1 / 9; }
    const d = Math.max(0, n3.dot(sonne)) * hell, him = .5 + .5 * n3.y, hoch = 2 / Math.max(.0004, n.rau ** 4) - 2, glanz = .04 * (hoch + 2) / 8 * Math.pow(Math.max(0, n3.dot(halb)), hoch) * d * 1.8;
    for (let k = 0; k < 3; k++) farbe[q * 3 + k] = hol(n.f, k) * (d * [1.9, 1.6, 1.25][k] + him * [.45, .5, .58][k] + .12) + glanz;
  });
  const roh = Buffer.alloc(W * HH * 3); for (let i = 0; i < roh.length; i++) { const v = farbe[i] / (1 + farbe[i] * .35); roh[i] = Math.min(255, 255 * (v < .0031 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - .055)); }
  bilder.push(await sharp(roh, { raw: { width: W, height: HH, channels: 3 } }).resize(B, H).png().toBuffer());
}
const sp = Math.min(2, bilder.length), ze = Math.ceil(bilder.length / sp);
await sharp({ create: { width: B * sp, height: H * ze, channels: 3, background: '#000' } }).composite(bilder.map((input, i) => ({ input, left: B * (i % sp), top: H * Math.floor(i / sp) }))).png().toFile(ziel);
console.log(`${ziel}: ${bilder.length} Ansichten`);
