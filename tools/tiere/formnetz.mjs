/**
 * D761/D763: gemeinsames Werkzeug der Tierbauten — Rauschen, Oberfläche aus einer Abstandsfunktion, Verringern.
 * Kein Aufruf für sich; `fuchsbau.mjs` und `molchbau.mjs` nutzen es.
 */
import assert from 'node:assert/strict';
import { MeshoptSimplifier } from 'meshoptimizer';
import { Vector3 } from 'three';

export const klemme = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const glatt = (a, b, v) => { const t = klemme((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const misch = (a, b, t) => a + (b - a) * t;
export const vereine = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * .25; };
export const streu = (x, y, z) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
export function rausch(x, y, z) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z);
  const u = glatt(0, 1, x - i), v = glatt(0, 1, y - j), w = glatt(0, 1, z - k);
  const e = (a, b, c) => streu(i + a, j + b, k + c);
  return misch(misch(misch(e(0, 0, 0), e(1, 0, 0), u), misch(e(0, 1, 0), e(1, 1, 0), u), v),
    misch(misch(e(0, 0, 1), e(1, 0, 1), u), misch(e(0, 1, 1), e(1, 1, 1), u), v), w) * 2 - 1;
}

export const netz = () => ({ pos: [], nor: [], col: [], jo: [], we: [], idx: [] });
export function kapsel(px, py, pz, a, b, ra, rb) {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], ex = px - a[0], ey = py - a[1], ez = pz - a[2];
  const t = klemme((ex * dx + ey * dy + ez * dz) / (dx * dx + dy * dy + dz * dz));
  return Math.hypot(ex - dx * t, ey - dy * t, ez - dz * t) - misch(ra, rb, t);
}
export function normale(f, x, y, z, e = .0025) {
  const n = [f(x + e, y, z) - f(x - e, y, z), f(x, y + e, z) - f(x, y - e, z), f(x, y, z + e) - f(x, y, z - e)], l = Math.hypot(...n) || 1;
  return n.map(v => v / l);
}
/** Surface Net der Fläche `haut = 0` im Kasten; leere Blöcke werden übersprungen. */
export function oberflaeche(haut, lo, mass, ZELLE) {
  const N = mass.map(v => Math.ceil(v / ZELLE)), B = 6;
  const [nx, ny, nz] = N.map(v => Math.ceil(v / B) * B + 1), feld = new Float32Array(nx * ny * nz).fill(1), id = (i, j, k) => i + nx * (j + ny * k);
  const ort = (i, k) => lo[k] + i * ZELLE;
  for (let k = 0; k < nz - 1; k += B) for (let j = 0; j < ny - 1; j += B) for (let i = 0; i < nx - 1; i += B) {
    const m = haut(ort(i + B / 2, 0), ort(j + B / 2, 1), ort(k + B / 2, 2)), tief = Math.abs(m) > B * ZELLE * 2.2;
    for (let c = 0; c <= B; c++) for (let b = 0; b <= B; b++) for (let a = 0; a <= B; a++) {
      const q = id(i + a, j + b, k + c);
      if (tief) { if (m < 0 && feld[q] === 1) feld[q] = -1; } else feld[q] = haut(ort(i + a, 0), ort(j + b, 1), ort(k + c, 2));
    }
  }
  const punkte = [], nummer = new Int32Array(feld.length).fill(-1), dreiecke = [];
  const KANTEN = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const w = []; let innen = 0;
    for (let e = 0; e < 8; e++) { const v = feld[id(i + (e & 1), j + (e >> 1 & 1), k + (e >> 2))]; w.push(v); if (v < 0) innen++; }
    if (!innen || innen === 8) continue;
    let x = 0, y = 0, z = 0, n = 0;
    for (const [a, b] of KANTEN) if (w[a] < 0 !== w[b] < 0) {
      const t = w[a] / (w[a] - w[b]);
      x += misch(a & 1, b & 1, t); y += misch(a >> 1 & 1, b >> 1 & 1, t); z += misch(a >> 2, b >> 2, t); n++;
    }
    nummer[id(i, j, k)] = punkte.length / 3;
    punkte.push(lo[0] + (i + x / n) * ZELLE, lo[1] + (j + y / n) * ZELLE, lo[2] + (k + z / n) * ZELLE);
  }
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const a = feld[id(i, j, k)] < 0;
    for (const [u, v, b] of [[[0, 1, 0], [0, 0, 1], id(i + 1, j, k)], [[0, 0, 1], [1, 0, 0], id(i, j + 1, k)], [[1, 0, 0], [0, 1, 0], id(i, j, k + 1)]]) {
      if (a === feld[b] < 0) continue;
      const q = (s, t) => nummer[id(i - u[0] * s - v[0] * t, j - u[1] * s - v[1] * t, k - u[2] * s - v[2] * t)];
      const [e, f, g, h] = [q(0, 0), q(1, 0), q(1, 1), q(0, 1)];
      assert(e >= 0 && f >= 0 && g >= 0 && h >= 0, 'Netz geschlossen');
      if (a) dreiecke.push(e, f, g, e, g, h); else dreiecke.push(e, g, f, e, h, g);
    }
  }
  return { punkte, dreiecke };
}
/** Fernstufe: dieselben Ecken, weniger Dreiecke. */
export function fern(n, soll) {
  const ecken = n.pos.length / 3, beiwerk = new Float32Array(ecken * 6);
  for (let i = 0; i < ecken; i++) { beiwerk.set(n.nor.slice(i * 3, i * 3 + 3), i * 6); beiwerk.set(n.col.slice(i * 3, i * 3 + 3), i * 6 + 3); }
  const [idx] = MeshoptSimplifier.simplifyWithAttributes(Uint32Array.from(n.idx), Float32Array.from(n.pos), 3, beiwerk, 6, [.1, .1, .1, .5, .5, .5], null, soll * 3, .08, ['Prune']);
  const neu = netz(), nr = new Map(), feld = { pos: 3, nor: 3, col: 3, jo: 4, we: 4 };
  for (const i of idx) { if (!nr.has(i)) { nr.set(i, nr.size); for (const [k, b] of Object.entries(feld)) neu[k].push(...n[k].slice(i * b, i * b + b)); } neu.idx.push(nr.get(i)); }
  return neu;
}


// ---- Bausteine der Tiere auf vorhandenem Skelett (D761, D764)
export function normiere(liste) {
  const vier = liste.filter(e => e[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, 4), s = vier.reduce((t, e) => t + e[1], 0);
  while (vier.length < 4) vier.push([0, 0]);
  return [vier.map(e => e[0]), vier.map(e => e[1] / s)];
}
export const ell = (x, y, z, m, r) => { const a = (x - m[0]) / r[0], b = (y - m[1]) / r[1], c = (z - m[2]) / r[2], k = Math.hypot(a, b, c), l = Math.hypot(a / r[0], b / r[1], c / r[2]); return l < 1e-9 ? -Math.min(...r) : k * (k - 1) / l; };
export const mischF = (a, b, t) => a.map((v, k) => misch(v, b[k], t));
/** Hängt eine Ecke an: Ort, Normale, Farbe, [Gelenke, Gewichte]. */
export const setze = (n, p, nn, c, g) => { n.pos.push(...p); n.nor.push(...nn); n.col.push(...c.map(v => klemme(v))); n.jo.push(...g[0]); n.we.push(...g[1]); return n.pos.length / 3 - 1; };
export const kurve = (punkte, n) => { const P = punkte.map(p => new Vector3(...p)); return Array.from({ length: n + 1 }, (_, i) => { const f = i / n * (P.length - 1), k = Math.min(P.length - 2, Math.floor(f)), t = f - k, [a, b, c, e] = [P[Math.max(0, k - 1)], P[k], P[k + 1], P[Math.min(P.length - 1, k + 2)]]; return [0, 1, 2].map(q => { const [A, B, C, D] = [a, b, c, e].map(v => v.getComponent(q)); return .5 * (2 * B + (C - A) * t + (2 * A - 5 * B + 4 * C - D) * t * t + (3 * B - A - 3 * C + D) * t * t * t); }); }); };
export function kugel(glanz, m, r, farbe, g, U = 12, W = 8) {
  const ab = glanz.pos.length / 3;
  for (let v = 0; v <= W; v++) for (let u = 0; u <= U; u++) { const a = v / W * Math.PI, b = u / U * 2 * Math.PI, n = [Math.sin(a) * Math.cos(b), Math.cos(a), Math.sin(a) * Math.sin(b)]; setze(glanz, m.map((q, k) => q + n[k] * r[k]), n, farbe(n), g); if (v < W && u < U) { const q = ab + v * (U + 1) + u; glanz.idx.push(q, q + 1, q + U + 1, q + 1, q + U + 2, q + U + 1); } }
}
const TIEF = [.009, .0055, .004], GRAT = [.082, .037, .021];
/** Röhre entlang einer Punktfolge mit Radius, Farbe und Gewicht je Stützstelle. `rille` gibt der Rinde Längsgrate. */
export function strang(geflecht, bahn, radius, gew, { seiten = 5, dreh = 0, farbe } = {}) {
  const P = bahn.map(p => new Vector3(...p)), ab = geflecht.pos.length / 3; let u = null;
  P.forEach((p, i) => {
    const t = P[Math.min(P.length - 1, i + 1)].clone().sub(P[Math.max(0, i - 1)]).normalize();
    u = u ? u.addScaledVector(t, -u.dot(t)).normalize() : new Vector3(0, 1, 0).cross(t).lengthSq() > 1e-3 ? new Vector3(0, 1, 0).cross(t).normalize() : new Vector3(1, 0, 0);
    const v = t.clone().cross(u), s = i / (P.length - 1), r = typeof radius === 'function' ? radius(s) : radius, g = typeof gew === 'function' ? gew(s, p) : gew;
    for (let k = 0; k < seiten; k++) {
      const w = k / seiten * Math.PI * 2 + dreh * s, n = u.clone().multiplyScalar(Math.cos(w)).addScaledVector(v, Math.sin(w)), x = p.x * 90, grat = klemme(.5 + .5 * rausch(x + k * 3.7, p.y * 90, p.z * 90) + .35 * n.y);
      setze(geflecht, p.clone().addScaledVector(n, r * (.86 + .28 * grat)).toArray(), n.toArray(), farbe ? farbe.map(c => c * (.7 + .6 * grat)) : mischF(TIEF, GRAT, grat * grat), g);
      if (i < P.length - 1) { const a = ab + i * seiten + k, b = ab + i * seiten + (k + 1) % seiten; geflecht.idx.push(a, b, a + seiten, b, b + seiten, a + seiten); }
    }
  });
}
/** Gewichte aus dem Umkreis der nächsten Ecken eines vorhandenen Körpers. `alt`: [{p, j, w}]. */
export function gewichtsfeld(alt, RASTER, beinhoch) {
  const zellen = new Map(), zelle = (x, y, z) => Math.floor(x / RASTER) + ',' + Math.floor(y / RASTER) + ',' + Math.floor(z / RASTER);
  for (const e of alt) { const z = zelle(...e.p); if (!zellen.has(z)) zellen.set(z, []); zellen.get(z).push(e); }
  return (x, y, z) => {
    let nah = [];
    for (let r = 1; r < 5 && nah.length < 6; r++) {
      nah = [];
      for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) for (let c = -r; c <= r; c++) for (const e of zellen.get(zelle(x + a * RASTER, y + b * RASTER, z + c * RASTER)) ?? []) {
        // Ein Lauf darf keine Gewichte vom gegenüberliegenden erben.
        if (y < beinhoch && Math.abs(x) > .02 && e.p[0] * x < 0) continue;
        nah.push([(e.p[0] - x) ** 2 + (e.p[1] - y) ** 2 + (e.p[2] - z) ** 2, e]);
      }
    }
    assert(nah.length, `keine Gewichte bei ${x} ${y} ${z}`);
    nah.sort((a, b) => a[0] - b[0]); const g = new Map();
    for (const [q, e] of nah.slice(0, 8)) e.j.forEach((n, k) => g.set(n, (g.get(n) ?? 0) + e.w[k] / (q + 1e-5)));
    return normiere([...g]);
  };
}
/** Verringert die Rasterfläche; Farbkanten und Normalen zählen beim Zusammenziehen mit. */
export function verringere({ punkte, dreiecke }, haut, farbe, gewicht, soll) {
  const roh = Float32Array.from(punkte), beiwerk = new Float32Array(roh.length * 2);
  for (let i = 0; i < roh.length; i += 3) { const p = [roh[i], roh[i + 1], roh[i + 2]], n = normale(haut, ...p, .0014); beiwerk.set(n, i * 2); beiwerk.set(farbe(...p, n), i * 2 + 3); }
  const [wenig] = MeshoptSimplifier.simplifyWithAttributes(Uint32Array.from(dreiecke), roh, 3, beiwerk, 6, [.15, .15, .15, .6, .6, .6], null, soll * 3, .02, ['Prune']);
  const aus = netz(), neu = new Map();
  for (const i of wenig) { if (!neu.has(i)) neu.set(i, setze(aus, [...roh.slice(i * 3, i * 3 + 3)], [...beiwerk.slice(i * 6, i * 6 + 3)], [...beiwerk.slice(i * 6 + 3, i * 6 + 6)], gewicht(roh[i * 3], roh[i * 3 + 1], roh[i * 3 + 2]))); aus.idx.push(neu.get(i)); }
  return aus;
}
/** Hängt die Netze `[Name, Netz, Rauheit, doppelseitig]` an das Skelett und gibt die Zahl der Dreiecke zurück. */
export function schreibeNetze(d, elter, skin, liste) {
  const puffer = d.getRoot().listBuffers()[0], acc = (typ, feld) => d.createAccessor().setBuffer(puffer).setType(typ).setArray(feld);
  let summe = 0;
  for (const [name, n, rau, doppelt] of liste) {
    const ecken = n.pos.length / 3; assert(ecken < 65536 && n.idx.every(i => i < ecken) && [...n.pos, ...n.nor, ...n.col, ...n.we].every(Number.isFinite), name);
    const prim = d.createPrimitive().setIndices(acc('SCALAR', Uint16Array.from(n.idx))).setMaterial(d.createMaterial(name).setRoughnessFactor(rau).setMetallicFactor(0).setDoubleSided(doppelt))
      .setAttribute('POSITION', acc('VEC3', Float32Array.from(n.pos))).setAttribute('NORMAL', acc('VEC3', Float32Array.from(n.nor))).setAttribute('COLOR_0', acc('VEC3', Uint16Array.from(n.col, v => Math.round(65535 * v))).setNormalized(true))
      .setAttribute('JOINTS_0', acc('VEC4', Uint8Array.from(n.jo))).setAttribute('WEIGHTS_0', acc('VEC4', Float32Array.from(n.we)));
    elter.addChild(d.createNode(name).setMesh(d.createMesh(name).addPrimitive(prim)).setSkin(skin)); console.log(`${name}: ${n.idx.length / 3} Dreiecke`); summe += n.idx.length / 3;
  }
  return summe;
}
/** Fellbüschel aus je drei Dreiecken. Angaben je Hautstelle: Dichte, Strichrichtung, Länge [von, bis], Abstehen, tiefste Spitze. */
export function straehnen(fell, zahl, { dicht, strich: richtung, lang: laenge, hub: heben, tief, boden }, wuerfel, gewicht) {
  const zwischen = (a, b) => misch(a, b, wuerfel()), n0 = fell.idx.length, flaeche = []; let summe = 0; const V = i => new Vector3(...fell.pos.slice(i * 3, i * 3 + 3));
  for (let t = 0; t < n0; t += 3) {
    const [a, b, c] = [0, 1, 2].map(k => V(fell.idx[t + k])), m = a.clone().add(b).add(c).divideScalar(3);
    summe += b.sub(a).cross(c.sub(a)).length() * dicht(m); flaeche.push(summe);
  }
  let t = 0;
  for (let i = 0; i < zahl; i++) {
    const s = (i + wuerfel()) / zahl * summe; while (flaeche[t] < s) t++;
    const e = [0, 1, 2].map(k => fell.idx[t * 3 + k]); let u = wuerfel(), v = wuerfel(); if (u + v > 1) { u = 1 - u; v = 1 - v; }
    const g = [1 - u - v, u, v], hol = (f, b) => Array.from({ length: b }, (_, k) => e.reduce((q, j, m) => q + f[j * b + k] * g[m], 0));
    const p = hol(fell.pos, 3), n = new Vector3(...hol(fell.nor, 3)).normalize(), farbe = hol(fell.col, 3), strich = new Vector3(...richtung(p));
    strich.x += zwischen(-.35, .35); strich.y += zwischen(-.25, .25); strich.addScaledVector(n, -strich.dot(n)).normalize();
    const lang = zwischen(...laenge(p)), quer = new Vector3().crossVectors(n, strich).multiplyScalar(lang * zwischen(.075, .125)), hub = heben(p), unten = boden(p);
    const w = gewicht(...p), hell = zwischen(.75, 1.5), P = new Vector3(...p).addScaledVector(n, -tief), m = P.clone().addScaledVector(strich, lang * .5).addScaledVector(n, lang * hub * .75), z = P.clone().addScaledVector(strich, lang).addScaledVector(n, lang * hub); z.y -= lang * .12;
    z.y = Math.max(z.y, unten); m.y = Math.max(m.y, unten + .003);
    // Die Normale folgt der Haut darunter, so liest sich das Büschel als Fell und nicht als Blatt.
    const q1 = n.clone().addScaledVector(quer, .065 / tief).normalize().toArray(), q2 = n.clone().addScaledVector(quer, -.065 / tief).normalize().toArray(), nn = n.toArray();
    const a = setze(fell, P.clone().add(quer).toArray(), q1, farbe.map(x => x * .55), w), b = setze(fell, P.clone().sub(quer).toArray(), q2, farbe.map(x => x * .55), w);
    const c = setze(fell, m.clone().addScaledVector(quer, .8).toArray(), q1, farbe.map(x => x * hell), w), f = setze(fell, m.clone().addScaledVector(quer, -.8).toArray(), q2, farbe.map(x => x * hell), w), k = setze(fell, z.toArray(), nn, farbe.map(x => x * hell * 1.25), w);
    fell.idx.push(a, c, b, b, c, f, c, k, f);
  }
}
/** `RINDE`: Farben tief, hut, saum, falte. */
/** Konsolenpilz: gewölbter Hut mit gewelltem Saum, darunter helle Falten. `aus` zeigt vom Träger weg. */
export function konsolenpilz(geflecht, RINDE, wuerfel, m, aus, r, gew, stufe = 0) {
  const zwischen = (a, b) => misch(a, b, wuerfel());
  const A = new Vector3(...aus).setY(0).normalize(), Q = new Vector3(0, 1, 0).cross(A), U = 18, R = 4, ph = zwischen(0, 6), M = new Vector3(...m), ab = [];
  for (const unten of [0, 1]) {
    ab.push(geflecht.pos.length / 3);
    for (let j = 0; j <= R; j++) for (let i = 0; i <= U; i++) {
      const w = misch(-1.75, 1.75, i / U), t = j / R, welle = .13 * Math.sin(i * .62 + ph) + .075 * Math.sin(i * 1.23 + ph * 2), l = r * t * (1 + 1.5 * welle * t) * (.62 + .38 * Math.cos(w)), hoch = r * (.17 * (1 - t * t) - .1 * t * t * t + welle * 1.15 * t * t + .05 * Math.sin(t * 15 + ph) * t) - (unten ? r * .3 * (1 - t) ** .7 : 0) + stufe;
      const p = M.clone().addScaledVector(A, Math.cos(w) * l).addScaledVector(Q, Math.sin(w) * l); p.y += hoch;
      const n = new Vector3().addScaledVector(A, Math.cos(w) * t * .8).addScaledVector(Q, Math.sin(w) * t * .8), falte = Math.abs(Math.sin(i * Math.PI / 2 + .4));
      if (unten) { n.multiplyScalar(-.35); n.y = -1; n.addScaledVector(Q, (i % 2 ? .55 : -.55)); } else n.y = 1;
      const ring = .5 + .5 * Math.sin(t * 17 + ph + rausch(p.x * 80, p.y * 80, p.z * 80) * 2);
      setze(geflecht, p.toArray(), n.normalize().toArray(), unten ? mischF(mischF(RINDE.falte, [.13, .08, .05], falte * .75), RINDE.hut, glatt(.25, 0, t)) : mischF(mischF(RINDE.tief, RINDE.hut, .35 + .65 * ring), RINDE.saum, glatt(.86, 1, t)), gew);
      if (j < R && i < U) { const q = ab[unten] + j * (U + 1) + i; geflecht.idx.push(...(unten ? [q, q + 1, q + U + 1, q + 1, q + U + 2, q + U + 1] : [q, q + U + 1, q + 1, q + 1, q + U + 1, q + U + 2])); }
    }
  }
}
