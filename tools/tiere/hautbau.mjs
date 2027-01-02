/**
 * D840: Oberflächen für Gelenktiere ohne Blender — Abwicklung, gebackene Karten, Fellkarten, Rindenatlas, Datei.
 * Kein Aufruf für sich. Ein Tier liefert Form und Stoff als Funktionen des Ortes, hier werden daraus Bilder:
 *   abwickeln(netz, …)  Flächen nach Hauptrichtung und Körperteil trennen, als Karten in einen Atlas packen
 *   backe(atlas, stoff) je Bildpunkt Farbe, Rauheit und Höhe; die Normale folgt aus der Höhe im Tangentenraum von three.js
 *   faserzug(…)         Rauschen entlang des Strichs gemittelt: gerichtete Haare statt Flecken
 */
import { packe } from '../../src/world/haarzug.ts';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { klemme, misch, streu } from './formnetz.mjs';

// ---- schnelles Rauschen über Tabelle
const TAB = new Float32Array(65536), PERM = new Uint16Array(65536);
for (let i = 0; i < 65536; i++) { TAB[i] = streu(i, 7, 3) * 2 - 1; PERM[i] = streu(i, 91, 13) * 65536; }
const s3 = t => t * t * (3 - 2 * t);
export function rau3(x, y, z) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), u = s3(x - i), v = s3(y - j), w = s3(z - k);
  const a = PERM[(k * 7919) & 65535], b = PERM[((k + 1) * 7919) & 65535], a0 = PERM[(a + j) & 65535], a1 = PERM[(a + j + 1) & 65535], b0 = PERM[(b + j) & 65535], b1 = PERM[(b + j + 1) & 65535];
  const e = (q, d) => TAB[(q + i + d) & 65535], m = (p, q, t) => p + (q - p) * t;
  return m(m(m(e(a0, 0), e(a0, 1), u), m(e(a1, 0), e(a1, 1), u), v), m(m(e(b0, 0), e(b0, 1), u), m(e(b1, 0), e(b1, 1), u), v), w);
}
/** Periodisches Rauschen in der Ebene mit den ganzzahligen Perioden `px`, `py`. */
export function rauP(x, y, px, py, saat = 0) {
  const i = Math.floor(x), j = Math.floor(y), u = s3(x - i), v = s3(y - j), g = (n, p) => ((n % p) + p) % p;
  const e = (a, b) => TAB[(PERM[(g(b, py) * 263 + saat * 4099) & 65535] + g(a, px)) & 65535];
  return misch(misch(e(i, j), e(i + 1, j), u), misch(e(i, j + 1), e(i + 1, j + 1), u), v);
}
/** Rauschen entlang der Richtung `d` gemittelt (beidseits `n` Schritte zu `schritt` m); Ergebnis etwa −1…1. */
export function faserzug(p, d, freq, schritt, n, saat = 0) {
  let s = 0, g = 0;
  for (let i = -n; i <= n; i++) { const w = 1 - Math.abs(i) / (n + 1), t = i * schritt; s += w * rau3((p[0] + d[0] * t) * freq + saat, (p[1] + d[1] * t) * freq, (p[2] + d[2] * t) * freq); g += w * w; }
  return klemme(s / Math.sqrt(g) * 1.5, -1, 1);
}
// Zwei feste Frequenzen überblenden: eine mit dem Ort wachsende Frequenz verzerrt das Muster zu Schuppen.
export const zug = (p, st, f0, f1, k, schritt, n, saat = 0) => k <= 0 ? faserzug(p, st, f0, schritt, n, saat) : k >= 1 ? faserzug(p, st, f1, schritt, n, saat) : misch(faserzug(p, st, f0, schritt, n, saat), faserzug(p, st, f1, schritt, n, saat), k);
export const quer = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const mal = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const einheit = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
/** Richtung `d` in die Tangentialebene zu `n` gelegt. */
export const anliegend = (d, n) => { const q = mal(d, n); return einheit([d[0] - n[0] * q, d[1] - n[1] * q, d[2] - n[2] * q]); };

const ACHSE = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
/**
 * Wickelt `n` ab. `teil(p)` → [Kennung, Dichte]. Rückgabe: neues Netz mit `uv`, dazu die Karten für `backe`.
 * Verschmilzt Splitter mit dem Nachbarn, damit wenige Nähte bleiben.
 */
export function abwickeln(n, G, { lage, teil = () => [0, 1], rand = 5, klein = 24, /** Bildpunkte je Meter, ab denen gesucht wird; grosse Tiere liegen darunter. */ ab = 50 } = {}) {
  if (lage) return hautatlas(n, G, lage, teil, rand);
  const T = n.idx.length / 3, ecke = new Map(), nr = new Int32Array(n.pos.length / 3);
  for (let i = 0; i < nr.length; i++) { const k = n.pos.slice(i * 3, i * 3 + 3).map(v => Math.round(v * 1e5)).join(); if (!ecke.has(k)) ecke.set(k, ecke.size); nr[i] = ecke.get(k); }
  const achse = new Int8Array(T), tl = new Int32Array(T), dichte = new Map(), nor = [], kante = new Map(), nachbar = Array.from({ length: T }, () => []);
  for (let t = 0; t < T; t++) {
    const e = [0, 1, 2].map(k => n.idx[t * 3 + k]), P = e.map(i => n.pos.slice(i * 3, i * 3 + 3)), m = [0, 1, 2].map(k => (P[0][k] + P[1][k] + P[2][k]) / 3);
    const f = einheit(quer(P[1].map((v, k) => v - P[0][k]), P[2].map((v, k) => v - P[0][k]))), w = einheit([0, 1, 2].map(k => e.reduce((s, i) => s + n.nor[i * 3 + k], 0) * .33 + f[k])); nor.push(f);
    let b = 0; ACHSE.forEach((a, k) => { if (mal(a, w) > mal(ACHSE[b], w) + .02) b = k; }); achse[t] = b;
    const [id, d] = teil(m, w); tl[t] = id; dichte.set(id, d);
    for (let k = 0; k < 3; k++) { const a = nr[e[k]], c = nr[e[(k + 1) % 3]], s = a < c ? a + '_' + c : c + '_' + a; if (kante.has(s)) { const o = kante.get(s); nachbar[t].push(o); nachbar[o].push(t); } else kante.set(s, t); }
  }
  let insel; const suche = () => {
    insel = new Int32Array(T).fill(-1); const liste = [];
    for (let s = 0; s < T; s++) { if (insel[s] >= 0) continue; const q = [s], id = liste.length; insel[s] = id; for (let i = 0; i < q.length; i++) for (const o of nachbar[q[i]]) if (insel[o] < 0 && achse[o] === achse[s] && tl[o] === tl[s]) { insel[o] = id; q.push(o); } liste.push(q); }
    return liste;
  };
  let liste = suche();
  for (let r = 0; r < 6; r++) {
    let neu = 0;
    for (const q of liste) if (q.length < klein) { const st = new Map(); for (const t of q) for (const o of nachbar[t]) if (insel[o] !== insel[t] && q.every(x => mal(nor[x], ACHSE[achse[o]]) > .12)) { const k = achse[o] * 1000 + tl[o]; st.set(k, (st.get(k) ?? 0) + 1); } const [k] = [...st].sort((a, b) => b[1] - a[1])[0] ?? []; if (k !== undefined) { for (const t of q) { achse[t] = Math.floor(k / 1000); tl[t] = k % 1000; } neu++; } }
    liste = suche(); if (!neu) break;
  }
  const karten = liste.map(q => {
    const a = achse[q[0]], U = a < 2 ? 2 : 0, V = a === 2 || a === 3 ? 2 : 1; let u0 = 9, u1 = -9, v0 = 9, v1 = -9;
    for (const t of q) for (let k = 0; k < 3; k++) { const i = n.idx[t * 3 + k], u = n.pos[i * 3 + U], v = n.pos[i * 3 + V]; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
    return { q, U, V, u0, v0, b: u1 - u0, h: v1 - v0, d: dichte.get(tl[q[0]]), dreh: v1 - v0 > u1 - u0 };
  });
  // Regalpackung; die grösste Dichte, bei der alles passt.
  const packe = m => { let x = 0, y = 0, hoch = 0; const s = karten.map(k => ({ k, w: Math.ceil((k.dreh ? k.h : k.b) * m * k.d) + 2 * rand, h: Math.ceil((k.dreh ? k.b : k.h) * m * k.d) + 2 * rand })).sort((a, b) => b.h - a.h || b.w - a.w); const frei = [];
    for (const e of s) { if (e.w > G) return null; const f = frei.find(r => r.w >= e.w && r.h >= e.h); if (f) { e.k.x = f.x; e.k.y = f.y; f.x += e.w; f.w -= e.w; continue; } if (x + e.w > G) { frei.push({ x, y, w: G - x, h: hoch }); x = 0; y += hoch; hoch = 0; } if (!hoch) hoch = e.h; if (y + hoch > G) return null; e.k.x = x; e.k.y = y; if (e.h < hoch) frei.push({ x, y: y + e.h, w: e.w, h: hoch - e.h }); x += e.w; } return true; };
  let lo = ab, hi = 20000; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (packe(m)) lo = m; else hi = m; } assert(packe(lo), 'Atlas');
  const aus = { pos: [], nor: [], col: [], jo: [], we: [], idx: [], uv: [] }, mass = lo;
  for (const k of karten) {
    k.m = mass * k.d; k.ab = aus.idx.length; const map = new Map();
    for (const t of k.q) for (let e = 0; e < 3; e++) {
      const i = n.idx[t * 3 + e];
      if (!map.has(i)) { map.set(i, aus.pos.length / 3); for (const [f, b] of [['pos', 3], ['nor', 3], ['col', 3], ['jo', 4], ['we', 4]]) aus[f].push(...n[f].slice(i * b, i * b + b)); const u = (n.pos[i * 3 + k.U] - k.u0) * k.m, v = (n.pos[i * 3 + k.V] - k.v0) * k.m; aus.uv.push((k.x + rand + (k.dreh ? v : u)) / G, (k.y + rand + (k.dreh ? u : v)) / G); }
      aus.idx.push(map.get(i));
    }
    k.bis = aus.idx.length;
  }
  console.log(`Atlas ${G}: ${karten.length} Karten, ${(1000 / mass).toFixed(2)} mm je Bildpunkt bei Dichte 1, ${nr.length} → ${aus.pos.length / 3} Ecken`);
  return { netz: aus, karten, G };
}

// D1850. Die Spanten sind beim Anlegen schon verformt. In dieser Lage
// zusammenhängende Flächen mit ähnlicher Normale suchen, die Karten an
// ihren tatsächlichen Umrissen ineinanderschieben. Nur UV-Nähte verdoppeln.
function hautatlas(n, G, P, teil, rand) {
  const kanten = new Map(), paare = [], inseln = [], flaechen = [];
  for (let t = 0; t < n.idx.length; t += 3) {
    const e = n.idx.slice(t, t + 3), [a, b, c] = e.map(i => P[i]);
    const v = b.clone().sub(a).cross(c.clone().sub(a)), f = v.length();
    const [id, d] = teil(n.pos.slice(e[0] * 3, e[0] * 3 + 3));
    const j = flaechen.length;
    flaechen.push({ e, normal: v.clone().normalize() });
    inseln.push({ id, d, f, v, liste: [j] });
    for (let k = 0; k < 3; k++) {
      const x = e[k], y = e[(k + 1) % 3], key = Math.min(x, y) * 65536 + Math.max(x, y);
      if (kanten.has(key)) paare.push([j, kanten.get(key), P[x].distanceTo(P[y])]);
      else kanten.set(key, j);
    }
  }
  // Lange gemeinsame Kanten zuerst. Die kleinste zulässige Projektion
  // sinkt erst für die Splitter an den Lippen und in engen Falten.
  paare.sort((a, b) => b[2] - a[2]);
  for (const grenze of [.997, .99, .97, .94, .9, .86, .78, .68, .49, .24]) {
    const laengen = new Map();
    for (const p of paare) {
      const a = inseln[p[0]].liste[0], b = inseln[p[1]].liste[0], key = Math.min(a,b)*65536+Math.max(a,b);
      p[3] = key;
      laengen.set(key,(laengen.get(key) ?? 0)+p[2]);
    }
    for (const p of paare) p[4] = laengen.get(p[3]) / Math.sqrt(Math.min(inseln[p[0]].f, inseln[p[1]].f));
    paare.sort((a,b)=>b[4]-a[4]);
    const rest = [];
    for (const paar of paare) {
      let a = inseln[paar[0]], b = inseln[paar[1]];
      if (a === b || a.id !== b.id) continue;
      if (b.liste.length > a.liste.length) [a, b] = [b, a];
      if (grenze < .6 && b.f > .06) continue;
      const v = a.v.clone().add(b.v), achse = v.clone().normalize();
      const passt = j => flaechen[j].normal.dot(achse) > grenze;
      if (v.length() < (a.f + b.f) * .914 || !b.liste.every(passt) || !a.liste.every(passt)) {
        rest.push(paar); continue;
      }
      a.v = v; a.f += b.f;
      for (const j of b.liste) { inseln[j] = a; a.liste.push(j); }
    }
    paare.length = 0;
    for (const paar of rest) paare.push(paar);
  }
  const karten = [...new Set(inseln)].map(({ v, liste, d, f }) => {
    const ecken = [...new Set(liste.flatMap(j => flaechen[j].e))];
    const achse = v.clone().normalize(), u = v.clone().set(0, 0, 1);
    if (Math.abs(achse.z) > .9) u.set(1, 0, 0);
    u.cross(achse).normalize();
    const w = achse.clone().cross(u);
    // Kleinste umschliessende Box, Drehung in der Tangentialebene.
    let beste;
    for (let i = 0; i < 18; i++) {
      const t = i * Math.PI / 36, U = u.clone().multiplyScalar(Math.cos(t)).addScaledVector(w, Math.sin(t)), V = achse.clone().cross(U);
      let x = Infinity, y = Infinity, r = -Infinity, s = -Infinity;
      for (const j of ecken) {
        const a = P[j].dot(U), b = P[j].dot(V);
        x = Math.min(x, a); y = Math.min(y, b); r = Math.max(r, a); s = Math.max(s, b);
      }
      if (!beste || (r - x) * (s - y) < beste.b * beste.h) beste = { U, V, x, y, b: r - x, h: s - y };
    }
    if (beste.h > beste.b) {
      const { U, V, x, y, b, h } = beste;
      beste = { U: V, V: U.negate(), x: y, y: -x-b, b: h, h: b };
    }
    const uv = new Map();
    for (const j of ecken) uv.set(j, [P[j].dot(beste.U) - beste.x, P[j].dot(beste.V) - beste.y]);
    return { ...beste, uv, liste, d, fl: v.length() * .5 * d * d, gewicht: f * d * d };
  }).sort((a, b) => b.gewicht - a.gewicht);

  // Jede Zeile enthält die belegten Intervalle der Dreiecke samt Rand.
  // Auch in die Einbuchtungen einer grossen Insel passen kleine Karten.
  function packe(m) {
    const frei = Array.from({ length: G }, () => [[0, G]]);
    for (const k of karten) {
      k.m = m * k.d;
      let platz;
      for (let quer = 0; quer < 2; quer++) {
      const W = Math.ceil((quer ? k.h : k.b) * k.m) + 2 * rand, H = Math.ceil((quer ? k.b : k.h) * k.m) + 2 * rand;
      if (W > G || H > G) return false;
      const zeilen = Array.from({ length: H }, () => []);
      for (const j of k.liste) {
        const e = flaechen[j].e.map(i => {
          const [a,b] = k.uv.get(i);
          return quer ? [b*k.m, (k.b-a)*k.m] : [a*k.m, b*k.m];
        });
        const oben = Math.floor(Math.min(...e.map(p => p[1]))), unten = Math.floor(Math.max(...e.map(p => p[1])));
        for (let r = oben; r <= unten; r++) {
          let l = W, h = 0;
          for (let i = 0; i < 3; i++) {
            const [a,b] = e[i], [c,d] = e[(i+1)%3];
            if (Math.max(b,d) < r || Math.min(b,d) > r+1) continue;
            const x = a + (c-a)*klemme((r-b)/(d-b || 1e-8)), u = a + (c-a)*klemme((r+1-b)/(d-b || 1e-8));
            l = Math.min(l,x,u); h = Math.max(h,x,u);
          }
          const streifen = [Math.max(0, Math.floor(l)), Math.min(W, Math.ceil(h)+2*rand)];
          for (let y = Math.max(0, r); y < H && y <= r+2*rand; y++) zeilen[y].push(streifen);
        }
      }
      const teile = [];
      zeilen.forEach((liste, r) => {
        let vor;
        for (const [a,b] of liste.sort((p,q) => p[0]-q[0])) {
          if (vor && vor[2] >= a) vor[2] = Math.max(vor[2], b);
          else { vor = [r,a,b]; teile.push(vor); }
        }
      });
      teile.sort((a,b) => (b[2]-b[1])-(a[2]-a[1]));
      for (const dreh of [1,-1]) {
        const form = dreh === 1 ? teile : teile.map(([r,a,b]) => [H-r-1,W-b,W-a]);
        suche: for (let y=0; y+H<=G && (!platz || y+H<platz.y+platz.H); y+=2) {
          let x=0;
          while (x+W<=G) {
            let weit=x;
            for (const [r,a,b] of form) {
              const l = frei[y+r];
              let j=0;
              while(j<l.length && (l[j][1]<x+b || l[j][1]-l[j][0]<b-a)) j++;
              if (j===l.length) continue suche;
              if (l[j][0]>x+a) { weit=l[j][0]-a; break; }
            }
            if (weit===x) { platz={x,y,dreh,form,quer,W,H}; break suche; }
            x=weit;
          }
        }
      }
      }
      if (!platz) return false;
      const {x,y,dreh,form,W,H,quer} = platz;
      k.quer = quer;
      for (const [r,l,h] of form) {
        const reihe = frei[y+r], i=reihe.findIndex(([a,b]) => a<=x+l && b>=x+h);
        const [a,b] = reihe[i];
        reihe.splice(i,1,...[[a,x+l],[x+h,b]].filter(([u,v])=>v>u));
      }
      k.x0 = x + (dreh<0 ? W-rand : rand); k.y0 = y+(dreh<0 ? H-rand : rand); k.richtung=dreh;
    }
    return true;
  }
  const fl = karten.reduce((s, k) => s + k.fl, 0);
  console.log('Inseln', karten.length);
  let belegung = .66;
  while (!packe(G * Math.sqrt(belegung / fl))) {
    belegung -= .02;
    if (belegung < .25) throw Error('Zu viele Nahtzugaben für den Atlas');
  }
  const aus = netzUV();
  for (const k of karten) {
    const map = new Map();
    k.ab = aus.idx.length;
    for (const j of k.liste) for (const i of flaechen[j].e) {
      if (!map.has(i)) {
        map.set(i, aus.pos.length / 3);
        for (const [feld, zahl] of [['pos', 3], ['nor', 3], ['col', 3], ['jo', 4], ['we', 4]]) aus[feld].push(...n[feld].slice(i * zahl, (i + 1) * zahl));
        const [u, v] = k.uv.get(i), m = k.m * k.richtung;
        aus.uv.push((k.x0 + (k.quer ? v : u) * m) / G, (k.y0 + (k.quer ? k.b-u : v) * m) / G);
      }
      aus.idx.push(map.get(i));
    }
    k.bis = aus.idx.length;
  }
  console.log('Hautatlas', G, karten.length, 'Karten', aus.pos.length / 3, 'Ecken', belegung.toFixed(2), 'belegt', (G * Math.sqrt(belegung / fl)).toFixed(1), 'px/m');
  return { netz: aus, karten, G };
}

/** Bildfelder eines Atlas; `dehne` füllt den Rand der Karten gegen Nähte in den Mipstufen. */
export const felder = (B, H = B) => ({ B, H, farbe: new Float32Array(B * H * 3), rau: new Float32Array(B * H), norm: new Float32Array(B * H * 3), da: new Uint8Array(B * H) });
export function dehne(f, runden = 10) {
  const { B, H } = f; let rand = [];
  for (let r = 0; r < runden; r++) {
    const neu = [];
    for (let y = 0; y < H; y++) for (let x = 0; x < B; x++) {
      const q = y * B + x; if (f.da[q]) continue; let s = 0; const a = [0, 0, 0, 0, 0, 0, 0];
      for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + i, Y = y + j, o = Y * B + X; if (X < 0 || Y < 0 || X >= B || Y >= H || !f.da[o]) continue; s++; for (let k = 0; k < 3; k++) { a[k] += f.farbe[o * 3 + k]; a[k + 3] += f.norm[o * 3 + k]; } a[6] += f.rau[o]; }
      if (s) neu.push([q, a.map(v => v / s)]);
    }
    for (const [q, a] of neu) { f.farbe.set(a.slice(0, 3), q * 3); f.norm.set(a.slice(3, 6), q * 3); f.rau[q] = a[6]; f.da[q] = 1; }
  }
  const m = [0, 0, 0, 0]; let s = 0; for (let q = 0; q < B * H; q++) if (f.da[q]) { s++; for (let k = 0; k < 3; k++) m[k] += f.farbe[q * 3 + k]; m[3] += f.rau[q]; }
  for (let q = 0; q < B * H; q++) if (!f.da[q]) { f.farbe.set([m[0] / s, m[1] / s, m[2] / s], q * 3); f.rau[q] = m[3] / s; f.norm.set([0, 0, 1], q * 3); }
}
/** Rastert den Atlas und fragt je Bildpunkt `stoff(p, n)` → { f: Farbe linear, r: Rauheit, h: Höhe in m }. */
export function backe({ netz: N, karten, G }, stoff) {
  const f = felder(G), hoehe = new Float32Array(G * G), ort = new Float32Array(G * G * 3), nn = new Float32Array(G * G * 3), zu = new Int32Array(G * G).fill(-1);
  const V = (i, a, b = 3) => Array.from({ length: b }, (_, k) => a[i * b + k]);
  karten.forEach((k, id) => { for (let t = k.ab; t < k.bis; t += 3) {
    const e = [N.idx[t], N.idx[t + 1], N.idx[t + 2]], q = e.map(i => [N.uv[i * 2] * G, N.uv[i * 2 + 1] * G]), P = e.map(i => V(i, N.pos)), M = e.map(i => V(i, N.nor));
    const F = (q[1][0] - q[0][0]) * (q[2][1] - q[0][1]) - (q[1][1] - q[0][1]) * (q[2][0] - q[0][0]); if (Math.abs(F) < 1e-7) continue;
    const x0 = Math.max(0, Math.floor(Math.min(...q.map(p => p[0])) - 1)), x1 = Math.min(G - 1, Math.ceil(Math.max(...q.map(p => p[0])) + 1)), y0 = Math.max(0, Math.floor(Math.min(...q.map(p => p[1])) - 1)), y1 = Math.min(G - 1, Math.ceil(Math.max(...q.map(p => p[1])) + 1)), l = 1.2 / Math.sqrt(Math.abs(F));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const px = x + .5, py = y + .5, v = ((px - q[0][0]) * (q[2][1] - q[0][1]) - (py - q[0][1]) * (q[2][0] - q[0][0])) / F, w = ((q[1][0] - q[0][0]) * (py - q[0][1]) - (q[1][1] - q[0][1]) * (px - q[0][0])) / F, u = 1 - v - w, s = y * G + x;
      const innen = u >= 0 && v >= 0 && w >= 0; if (!innen && (u < -l || v < -l || w < -l || zu[s] >= 0)) continue;
      zu[s] = id; for (let k = 0; k < 3; k++) { ort[s * 3 + k] = P[0][k] * u + P[1][k] * v + P[2][k] * w; nn[s * 3 + k] = M[0][k] * u + M[1][k] * v + M[2][k] * w; }
    }
  } });
  const n = [0, 0, 0], p = [0, 0, 0];
  for (let s = 0; s < G * G; s++) { if (zu[s] < 0) continue; for (let k = 0; k < 3; k++) { p[k] = ort[s * 3 + k]; n[k] = nn[s * 3 + k]; } const l = Math.hypot(...n) || 1; for (let k = 0; k < 3; k++) nn[s * 3 + k] = n[k] /= l; const a = stoff(p, n); hoehe[s] = a.h; f.rau[s] = klemme(a.r, .04, 1); for (let k = 0; k < 3; k++) f.farbe[s * 3 + k] = klemme(a.f[k]); f.da[s] = 1; }
  // Höhe → Normale: Ableitung im Bild, zurück auf die Fläche und in das Dreibein, das three.js aus den UV ableitet.
  for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) {
    const s = y * G + x; if (zu[s] < 0) continue;
    const g = (dx, dy) => { const a = s + dx + dy * G, b = s - dx - dy * G, A = zu[a] === zu[s], B = zu[b] === zu[s]; return A && B ? (hoehe[a] - hoehe[b]) / 2 : A ? hoehe[a] - hoehe[s] : B ? hoehe[s] - hoehe[b] : 0; };
    const k = karten[zu[s]];
    // Im längentreuen Atlas sind die Ableitungen bereits metrisch.
    if (k.richtung) {
      f.norm.set(einheit([-g(1, 0) * k.m, -g(0, 1) * k.m, 1]), s * 3);
      continue;
    }
    let hu = g(1, 0) * k.m, hv = g(0, 1) * k.m; const N0 = V(s, nn), eu = [0, 0, 0], ev = [0, 0, 0]; eu[k.dreh ? k.V : k.U] = 1; ev[k.dreh ? k.U : k.V] = 1;
    // Steigung auf der schrägen Fläche: `gu` liegt in der Ebene und erfüllt gu·(dP/du)=1, gu·(dP/dv)=0.
    const gu = eu.map((v, i) => v - N0[i] * mal(eu, N0)), gv = ev.map((v, i) => v - N0[i] * mal(ev, N0)), M = einheit([0, 1, 2].map(i => N0[i] - klemme(hu, -3, 3) * gu[i] - klemme(hv, -3, 3) * gv[i]));
    const len = 1 / Math.max(Math.hypot(...gu), Math.hypot(...gv), 1e-6), Tn = gu.map(v => v * len), Bn = gv.map(v => v * len);
    const tt = mal(Tn, Tn), tb = mal(Tn, Bn), bb = mal(Bn, Bn), a = mal(M, Tn), b = mal(M, Bn), det = tt * bb - tb * tb, c = mal(M, N0);
    const mx = Math.abs(det) > .02 ? (a * bb - b * tb) / det : a, my = Math.abs(det) > .02 ? (b * tt - a * tb) / det : b;
    f.norm.set(einheit([klemme(mx, -2, 2), klemme(my, -2, 2), Math.max(.15, c)]), s * 3);
  }
  dehne(f); return f;
}
/** Normalen eines Streifenatlas aus der Höhe in Bildpunkten; `u` läuft periodisch, `grenze(y)` hält die Streifen getrennt. */
export function normalen(f, hoehe, grenze) {
  const { B, H } = f;
  for (let y = 0; y < H; y++) { const [a, b, rund] = grenze(y), J = j => (rund ? a + ((j - a) % (b - a) + (b - a)) % (b - a) : klemme(j, a, b - 1)); for (let x = 0; x < B; x++) { const s = y * B + x, h = (i, j) => hoehe[J(j) * B + (i + B) % B]; f.norm.set(einheit([-(h(x + 1, y) - h(x - 1, y)) / 2, -(h(x, y + 1) - h(x, y - 1)) / 2, 1]), s * 3); f.da[s] = 1; } }
}
const srgb = v => (v < .0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - .055);
/** Karten als WebP. glTF zählt Grün nach oben, die UV hier laufen nach unten; der Lader kehrt es um. */
export async function bilder(f, { farbeQ = 80, normalQ = 82, rauQ = 70, normalB = f.B, rauB = f.B / 2 } = {}) {
  const N = f.B * f.H, K = f.alpha ? 4 : 3, a = Buffer.alloc(N * K), b = Buffer.alloc(N * 3), c = Buffer.alloc(N * 3);
  // Alpha nie ganz 0: WebP verwirft sonst die Farbe darunter, und die Mipstufen ziehen schwarze Säume.
  for (let i = 0; i < N; i++) { for (let k = 0; k < 3; k++) a[i * K + k] = Math.round(255 * srgb(klemme(f.farbe[i * 3 + k]))); if (K === 4) a[i * 4 + 3] = Math.max(1, Math.round(255 * f.alpha[i])); }
  for (let i = 0; i < N * 3; i++) { b[i] = Math.round(127.5 + 127.5 * (i % 3 === 1 ? -f.norm[i] : f.norm[i])); }
  for (let i = 0; i < N; i++) { c[i * 3] = 255; c[i * 3 + 1] = Math.round(255 * f.rau[i]); }
  const w = (x, breite, q, channels = 3) => sharp(x, { raw: { width: f.B, height: f.H, channels } }).resize(breite, Math.round(breite * f.H / f.B)).webp({ quality: q, alphaQuality: 60, smartSubsample: true, effort: 5 }).toBuffer();
  return { farbe: await w(a, f.B, farbeQ, K), normal: await w(b, normalB, normalQ), rau: await w(c, rauB, rauQ) };
}

// ---- Fellkarten: Atlas aus gemalten Haarbüscheln mit Alpha
/** Zeichnet je Feld Haare von unten (Wurzel) nach oben (Spitze). `male`: Funktion je Feld → Liste { punkte, dick, hell, band? }; `band(t)` hellt oder dunkelt längs (gebänderte Granne). */
export async function haarkarten(B, spalten, zeilen, male, { qualitaet = 72 } = {}) {
  const SS = 2, W = B * SS, fw = W / spalten, fh = W / zeilen, rgb = new Float32Array(W * W).fill(0), al = new Float32Array(W * W);
  for (let z = 0; z < zeilen; z++) for (let s = 0; s < spalten; s++) for (const h of male(s, z)) {
    const n = 64; for (let i = 0; i <= n; i++) {
      const t = i / n, k = Math.min(h.punkte.length - 2, Math.floor(t * (h.punkte.length - 1))), q = t * (h.punkte.length - 1) - k, rund = j => { const [a, b, c, e] = [k - 1, k, k + 1, k + 2].map(i => h.punkte[klemme(i, 0, h.punkte.length - 1)][j]); return b + .5 * q * (c - a + q * (2 * a - 5 * b + 4 * c - e + q * (3 * (b - c) + e - a))); }, x = (s + klemme(rund(0), .02, .98)) * fw, y = (z + 1 - klemme(rund(1), .01, .985)) * fh, r = Math.max(.7, h.dick * fw * (typeof h.lauf === 'function' ? h.lauf(t) : 1 - .85 * t));
      for (let Y = Math.floor(y - r - 1); Y <= y + r + 1; Y++) for (let X = Math.floor(x - r - 1); X <= x + r + 1; X++) { if (X < s * fw || X >= (s + 1) * fw || Y < z * fh || Y >= (z + 1) * fh) continue; const d = Math.hypot(X + .5 - x, Y + .5 - y), a = klemme(r - d + .5); if (a <= 0) continue; const o = Y * W + X, c = h.hell * (.55 + .45 * Math.sqrt(1 - Math.min(1, d / (r + .5)) ** 2)) * misch(h.wurzel ?? .45, 1, Math.min(1, t * 1.8)) * (h.band ? h.band(t) : 1); rgb[o] = misch(rgb[o], c, a); al[o] = Math.max(al[o], a); }
    }
  }
  // Farbe unter den durchsichtigen Rand ziehen, sonst entstehen dunkle Säume.
  const mittel = [...rgb].reduce((s, v, i) => s + (al[i] > .5 ? v : 0), 0) / al.reduce((s, a) => s + (a > .5), 0), farbe = Buffer.alloc(W * W), deckung = Buffer.alloc(W * W);
  for (let i = 0; i < W * W; i++) { farbe[i] = Math.round(255 * srgb(klemme(al[i] > 0 ? rgb[i] : mittel))); deckung[i] = Math.round(255 * al[i]); }
  // Getrennt verkleinern und die Farbe unter der Deckung 0 behalten: Sonst steht dort Schwarz, und die Verkleinerungsstufen ziehen es ab einigen Metern ins Fell.
  const [f, d] = await Promise.all([farbe, deckung].map(b => sharp(b, { raw: { width: W, height: W, channels: 1 } }).resize(B, B, { kernel: 'cubic' }).extractChannel(0).raw().toBuffer())), bild = Buffer.alloc(B * B * 4); for (let i = 0; i < B * B; i++) bild.set([f[i], f[i], f[i], d[i]], i * 4);
  return sharp(bild, { raw: { width: B, height: B, channels: 4 } }).webp({ quality: qualitaet, alphaQuality: 70, effort: 5, exact: true }).toBuffer();
}

/** Dreht Dreiecke um, deren Wicklung gegen die Eckennormalen steht. Bei doppelseitigem Stoff kippt der Renderer sonst die Normale und die Fläche wird falsch beleuchtet; einseitig fehlt sie ganz. Einseitig nur bei klarem Widerspruch, sonst rissen Falten auf. */
export function windung(n, doppelt) {
  let zahl = 0; const V = (a, i) => [a[i * 3], a[i * 3 + 1], a[i * 3 + 2]];
  for (let t = 0; t < n.idx.length; t += 3) { const [a, b, c] = [n.idx[t], n.idx[t + 1], n.idx[t + 2]], A = V(n.pos, a), F = einheit(quer(V(n.pos, b).map((v, k) => v - A[k]), V(n.pos, c).map((v, k) => v - A[k]))), N = einheit([a, b, c].map(i => V(n.nor, i)).reduce((s, v) => s.map((x, k) => x + v[k]))); if (mal(F, N) < (doppelt ? 0 : -.5)) { n.idx[t + 1] = c; n.idx[t + 2] = b; zahl++; } }
  return zahl;
}
/** Hängt Netze an das Skelett. `liste`: { name, netz, rau, doppelt, bilder?: {farbe, normal, rau}, maske?: Schwelle, raster?: Stufen je Meter, farben?: false } */
/** Gewichte in Zweiunddreissigsteln, Summe bleibt 1: Für Haarkarten unsichtbar, in der Datei ein Drittel kleiner. */
function grob(we) {
  const aus = we.map(v => Math.round(v * 32) / 32); for (let i = 0; i < aus.length; i += 4) { let m = i; for (let k = i + 1; k < i + 4; k++) if (aus[k] > aus[m]) m = k; aus[m] += 1 - (aus[i] + aus[i + 1] + aus[i + 2] + aus[i + 3]); } return aus;
}
/** Haarkarten als Wurzeln (D859): ein Punkt je Karte, räumlich sortiert, damit sich Nachbarn gleichen. Der Index ist nur Form, gezogen wird im Browser. */
function haarwurzeln(d, wurzeln, klassen, raster, acc) {
  assert(klassen.length <= 16 && wurzeln.length < 65536);
  const platz = w => { let m = 0; const q = w.p.map(v => Math.round((v + 2) * 48)); for (let b = 9; b >= 0; b--) for (const v of q) m = m * 2 + (v >> b & 1); return m; }, W = wurzeln.map(w => [platz(w), w]).sort((a, b) => a[0] - b[0]).map(x => x[1]), k = W.map(packe), n = W.length, idx = Array.from({ length: Math.ceil(n / 3) * 3 }, (_, i) => (i < n ? i : i - n));
  return d.createPrimitive().setIndices(acc('SCALAR', Uint16Array.from(idx))).setAttribute('POSITION', acc('VEC3', Float32Array.from(W.flatMap(w => w.p), v => Math.round(v * raster) / raster)))
    .setAttribute('JOINTS_0', acc('VEC4', Uint8Array.from(W.flatMap(w => w.g[0])))).setAttribute('WEIGHTS_0', acc('VEC4', Float32Array.from(grob(W.flatMap(w => w.g[1])))))
    .setAttribute('COLOR_0', acc('VEC3', Uint8Array.from(k.flatMap(x => x.ton))).setNormalized(true)).setAttribute('_HAAR', acc('VEC4', Uint8Array.from(k.flatMap(x => x.haar)))).setAttribute('_MASS', acc('VEC4', Uint8Array.from(k.flatMap(x => x.mass)))).setExtras({ klassen });
}
export function schreibe(d, elter, skin, liste) {
  const puffer = d.getRoot().listBuffers()[0], acc = (typ, feld) => d.createAccessor().setBuffer(puffer).setType(typ).setArray(feld), tex = new Map(); let summe = 0;
  const bild = (b, n) => { if (!tex.has(b)) tex.set(b, d.createTexture(n).setImage(new Uint8Array(b)).setMimeType('image/webp')); return tex.get(b); };
  for (const { name, netz: n, rau = 1, doppelt = false, bilder: b, maske, farben = true, raster = 8192, uvB, uvRaster = 2048, wurzeln, klassen } of liste) {
    if (wurzeln) { const p = haarwurzeln(d, wurzeln, klassen, raster, acc).setMaterial(d.createMaterial(name).setRoughnessFactor(rau).setMetallicFactor(0).setDoubleSided(doppelt).setBaseColorTexture(bild(b.farbe, name + '_farbe')).setAlphaMode('MASK').setAlphaCutoff(maske)); elter.addChild(d.createNode(name).setMesh(d.createMesh(name).addPrimitive(p)).setSkin(skin)); const z = wurzeln.reduce((s, w) => s + (klassen[w.klasse].knick ? 4 : 2), 0); summe += z; console.log(`${name}: ${wurzeln.length} Wurzeln, im Browser ${z} Dreiecke`); continue; }
    const gedreht = windung(n, doppelt), ecken = n.pos.length / 3; assert(ecken < 65536 && n.idx.every(i => i < ecken) && [...n.pos.slice(0), ...n.nor.slice(0), ...n.we.slice(0)].every(Number.isFinite), name); assert(!b || n.uv.length === ecken * 2, name + ' uv');
    const m = d.createMaterial(name).setRoughnessFactor(rau).setMetallicFactor(0).setDoubleSided(doppelt);
    if (b?.farbe) m.setBaseColorTexture(bild(b.farbe, name + '_farbe')); if (b?.normal) m.setNormalTexture(bild(b.normal, name + '_normal')); if (b?.rau) m.setMetallicRoughnessTexture(bild(b.rau, name + '_rauheit'));
    if (maske) m.setAlphaMode('MASK').setAlphaCutoff(maske);
    const p = d.createPrimitive().setMaterial(m).setIndices(acc('SCALAR', Uint16Array.from(n.idx))).setAttribute('POSITION', acc('VEC3', Float32Array.from(n.pos, v => Math.round(v * raster) / raster))).setAttribute('NORMAL', uvB === 8 ? acc('VEC3', Int8Array.from(n.nor, v => Math.round(127 * klemme(v, -1, 1)))).setNormalized(true) : acc('VEC3', Float32Array.from(n.nor)))
      .setAttribute('JOINTS_0', acc('VEC4', Uint8Array.from(n.jo))).setAttribute('WEIGHTS_0', acc('VEC4', Float32Array.from(uvB === 8 ? grob(n.we) : n.we)));
    if (farben) p.setAttribute('COLOR_0', acc('VEC3', Uint8Array.from(n.col, v => Math.round(255 * klemme(v)))).setNormalized(true));
    if (b && uvB === 8) p.setAttribute('TEXCOORD_0', acc('VEC2', Uint8Array.from(n.uv, v => Math.round(255 * klemme(v)))).setNormalized(true)); else if (b) p.setAttribute('TEXCOORD_0', acc('VEC2', Float32Array.from(n.uv, v => Math.round(v * uvRaster) / uvRaster)));
    elter.addChild(d.createNode(name).setMesh(d.createMesh(name).addPrimitive(p)).setSkin(skin)); summe += n.idx.length / 3; console.log(`${name}: ${n.idx.length / 3} Dreiecke, ${ecken} Ecken${gedreht ? `, ${gedreht} umgedreht` : ''}`);
  }
  return summe;
}

// ---- Bausteine der Geometrie mit UV
export const netzUV = () => ({ pos: [], nor: [], col: [], jo: [], we: [], idx: [], uv: [] });
const eckeUV = (n, p, nn, c, g, uv) => { n.pos.push(p[0], p[1], p[2]); n.nor.push(nn[0], nn[1], nn[2]); n.col.push(c[0], c[1], c[2]); n.jo.push(...g[0]); n.we.push(...g[1]); n.uv.push(uv[0], uv[1]); return n.pos.length / 3 - 1; };
export { eckeUV };
/** Seil entlang `bahn`: `u` läuft mit der Länge, `v` um den Umfang im Streifen des Rindenatlas. */
export function seil(net, bahn, radius, gew, { seiten = 6, streifen = [0, .375], meter = .22, farbe = () => [1, 1, 1], beule = .12, saat = 0, flach = 1 } = {}) {
  const ab = net.pos.length / 3, L = bahn.length; let u = null, lang = 0;
  for (let i = 0; i < L; i++) {
    const p = bahn[i], a = bahn[Math.max(0, i - 1)], b = bahn[Math.min(L - 1, i + 1)], t = einheit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]); if (i) lang += Math.hypot(p[0] - bahn[i - 1][0], p[1] - bahn[i - 1][1], p[2] - bahn[i - 1][2]);
    u = u ? anliegend(u, t) : Math.abs(t[1]) < .95 ? anliegend([0, 1, 0], t) : anliegend([1, 0, 0], t); const v = quer(t, u), s = i / (L - 1), r = radius(s), g = typeof gew === 'function' ? gew(s, p) : gew, f = farbe(s, p);
    for (let k = 0; k <= seiten; k++) { const w = (k % seiten) / seiten * Math.PI * 2, c = Math.cos(w), q = Math.sin(w), n = [0, 1, 2].map(j => u[j] * c + v[j] * q), R = r * (1 + beule * rau3(p[0] * 60 + (k % seiten) * 3.1 + saat, p[1] * 60, p[2] * 60)); eckeUV(net, [0, 1, 2].map(j => p[j] + (u[j] * c * flach + v[j] * q) * R), n, f, g, [lang / meter, misch(streifen[0], streifen[1], k / seiten)]); if (i < L - 1 && k < seiten) { const A = ab + i * (seiten + 1) + k; net.idx.push(A, A + 1, A + seiten + 1, A + 1, A + seiten + 2, A + seiten + 1); } }
  }
}
/** Konsolenpilz: Der Hut steigt nach aussen an, die Lamellen darunter bleiben von der Seite sichtbar. */
export function pilzhut(net, m, aus, r, gew, wuerfel, { hut = [.5, .75], lamellen = [.75, 1], steil = .35, U = 20, R = 4, farbe = [1, 1, 1], tief = .5, kraus = 1, dicke = .025, buckel = 0, zone = () => 1 } = {}) {
  const A = einheit([aus[0], 0, aus[2]]), Q = quer([0, 1, 0], A), ph = wuerfel() * 6, ph2 = wuerfel() * 6;
  const P = (w, t, unten) => { const welle = .10 * Math.sin(w * 3.1 + ph) + kraus * (.07 * Math.sin(w * 6.7 + ph2) + .035 * Math.sin(w * 13.3 + ph * 3)), l = r * t * (1 + 1.1 * welle * t) * (.66 + .34 * Math.cos(w)), y = r * (steil * t + .16 * Math.sin(Math.PI * t) - .16 * t ** 5 + welle * 1.3 * t * t) - (unten ? r * tief * (1 - t) ** 1.4 * Math.min(1, t * 3 + .35) + r * dicke : 0); return [0, 1, 2].map(j => m[j] + A[j] * Math.cos(w) * l + Q[j] * Math.sin(w) * l + (j === 1 ? y + (buckel ? buckel * r * t * rau3(w * 4 + ph * 9, t * 5, ph2) : 0) : 0)); };
  for (const unten of [0, 1]) {
    const ab = net.pos.length / 3, [v0, v1] = unten ? lamellen : hut;
    for (let j = 0; j <= R; j++) for (let i = 0; i <= U; i++) {
      const w = misch(-1.7, 1.7, i / U), t = j / R, e = .02, p = P(w, t, unten), du = P(w + e, Math.max(.05, t), unten).map((v, k) => v - P(w - e, Math.max(.05, t), unten)[k]), dv = P(w, Math.min(1, t + .05), unten).map((v, k) => v - P(w, Math.max(0, t - .05), unten)[k]); let n = einheit(quer(du, dv)); if (n[1] < 0 !== !!unten) n = n.map(v => -v);
      const dunkel = unten ? misch(.45, 1, Math.min(1, t * 1.6)) : misch(.7, 1, t); eckeUV(net, p, n, farbe.map(v => v * dunkel * zone(t, w + ph, unten)), gew, [i / U * Math.max(1, Math.round(r / .05)), misch(v0 + .008, v1 - .008, t)]);
      if (j < R && i < U) { const q = ab + j * (U + 1) + i; net.idx.push(...(unten ? [q, q + 1, q + U + 1, q + 1, q + U + 2, q + U + 1] : [q, q + U + 1, q + 1, q + 1, q + U + 1, q + U + 2])); }
    }
  }
}
/** Karte aus zwei Feldern entlang `strich`; `feld` = [Spalte, Zeile, Spalten, Zeilen] im Haaratlas. */
export function karte(net, p, n, strich, lang, breit, hub, farbe, g, feld, { fall = .12, unten = -1, spitze = 1, tief = .002, knick = true } = {}) {
  const q = quer(n, strich), [s, z, S, Z] = feld, ab = net.pos.length / 3, W = knick ? [[0, 0, 1], [.5, hub * .72, 1], [1, hub, spitze]] : [[0, 0, 1], [1, hub, spitze]];
  for (const [t, h, hell] of W) for (const e of [-1, 1]) { const o = [0, 1, 2].map(k => p[k] - n[k] * tief + strich[k] * lang * t + n[k] * lang * h + q[k] * breit * .5 * e); o[1] = Math.max(o[1] - lang * fall * t * t, unten + (1 - t) * .003); eckeUV(net, o, einheit([0, 1, 2].map(k => n[k] + q[k] * e * .35 + strich[k] * .15 * t)), farbe.map(v => v * hell), g, [(s + .5 + e * .49) / S, (z + 1 - .01 - t * .98) / Z]); }
  for (const a of knick ? [0, 2] : [0]) net.idx.push(ab + a, ab + a + 2, ab + a + 1, ab + a + 1, ab + a + 2, ab + a + 3);
}
/** Streut `zahl` Stellen gleichmässig nach Dichte über ein Netz und ruft `setze({p, n, c, g})`. Mit `abstand` hält jede Stelle Abstand zu den schon gesetzten: keine Löcher, keine Haufen. */
export function streue(N, zahl, dicht, wuerfel, setze, { abstand = false } = {}) {
  if (abstand) {
    const alle = []; let ganz = 0; streue(N, zahl * 4, (p, n) => dicht(p, n), wuerfel, x => alle.push(x)); for (let i = alle.length - 1; i > 0; i--) { const j = Math.floor(wuerfel() * (i + 1)); [alle[i], alle[j]] = [alle[j], alle[i]]; }
    for (let t = 0; t < N.idx.length; t += 3) { const [a, b, c] = [0, 1, 2].map(k => N.idx.slice(t + k, t + k + 1)[0] * 3), P = N.pos, e = [0, 1, 2].map(k => P[b + k] - P[a + k]), f = [0, 1, 2].map(k => P[c + k] - P[a + k]); ganz += Math.hypot(...quer(e, f)) / 2 * Math.max(0, dicht([0, 1, 2].map(k => (P[a + k] + P[b + k] + P[c + k]) / 3), [N.nor[a], N.nor[a + 1], N.nor[a + 2]])); }
    const Z = .04, gitter = new Map(), fertig = new Set(), zelle = p => p.map(v => Math.floor(v / Z)); let k = 0;
    for (const weit of [1, .85, .7, .55, .4, 0]) for (const x of alle) {
      if (k >= zahl) return; if (fertig.has(x)) continue; const d = Math.min(Z, weit * Math.sqrt(ganz / zahl / Math.max(1e-3, dicht(x.p, x.n)))), [X, Y, W] = zelle(x.p); let frei = true;
      for (let a = -1; a < 2 && frei; a++) for (let b = -1; b < 2 && frei; b++) for (let c = -1; c < 2 && frei; c++) for (const y of gitter.get(`${X + a},${Y + b},${W + c}`) ?? []) if (Math.hypot(y.p[0] - x.p[0], y.p[1] - x.p[1], y.p[2] - x.p[2]) < d && mal(y.n, x.n) > 0) { frei = false; break; }
      if (!frei) continue; const s = `${X},${Y},${W}`; if (!gitter.has(s)) gitter.set(s, []); gitter.get(s).push(x); fertig.add(x); setze(x, k++);
    }
    return;
  }
  const T = N.idx.length / 3, summe = new Float64Array(T); let s = 0; const V = (f, i) => [f[i * 3], f[i * 3 + 1], f[i * 3 + 2]];
  for (let t = 0; t < T; t++) { const [a, b, c] = [0, 1, 2].map(k => V(N.pos, N.idx[t * 3 + k])), e = b.map((v, k) => v - a[k]), f = c.map((v, k) => v - a[k]), m = a.map((v, k) => (v + b[k] + c[k]) / 3), nn = V(N.nor, N.idx[t * 3]); s += Math.hypot(...quer(e, f)) * Math.max(0, dicht(m, nn)); summe[t] = s; }
  let t = 0;
  for (let i = 0; i < zahl; i++) { const z = (i + wuerfel()) / zahl * s; while (t < T - 1 && summe[t] < z) t++; let u = wuerfel(), v = wuerfel(); if (u + v > 1) { u = 1 - u; v = 1 - v; } const e = [0, 1, 2].map(k => N.idx[t * 3 + k]), g = [1 - u - v, u, v], hol = f => [0, 1, 2].map(k => e.reduce((q, j, m) => q + f[j * 3 + k] * g[m], 0)); // Gelenkgewichte aus allen drei Ecken: Mit denen der nächsten Ecke löst sich die Karte auf grossen Dreiecken bis zu 20 cm von der Haut.
    const w = new Map(); e.forEach((j, m) => { for (let k = 0; k < 4; k++) { const x = N.we[j * 4 + k] * g[m]; if (x > 0) w.set(N.jo[j * 4 + k], (w.get(N.jo[j * 4 + k]) ?? 0) + x); } }); const vier = [...w].sort((a, b) => b[1] - a[1]).slice(0, 4), ganz = vier.reduce((q, x) => q + x[1], 0); while (vier.length < 4) vier.push([0, 0]);
    setze({ p: hol(N.pos), n: einheit(hol(N.nor)), c: hol(N.col), g: [vier.map(x => x[0]), vier.map(x => x[1] / ganz)] }, i); }
}

/** Rindenatlas B × B: Seil, Faser, Huthaut, Lamellen (Streifen wie die Vorgaben von `seil` und `pilzhut`). */
export async function rindenatlas(B, F, opt) {
  const f = felder(B), h = new Float32Array(B * B), S = [0, .375, .5, .75, 1].map(v => Math.round(v * B)), mf = (a, b, t) => a.map((v, k) => misch(v, b[k], klemme(t)));
  const grat = (x, w = 1) => (1 - Math.abs(((x % 1) + 1) % 1 * 2 - 1)) ** w, fbm = (u, v, a, b, s) => .5 * rauP(u * a, v * b, a, b, s) + .3 * rauP(u * a * 2, v * b * 2, a * 2, b * 2, s + 1) + .2 * rauP(u * a * 4, v * b * 4, a * 4, b * 4, s + 2);
  for (let y = 0; y < B; y++) { const st = y < S[1] ? 0 : y < S[2] ? 1 : y < S[3] ? 2 : 3, v = (y - S[st] + .5) / (S[st + 1] - S[st]); for (let x = 0; x < B; x++) {
    const u = (x + .5) / B, q = y * B + x; let H, c, r;
    if (st < 2) {
      const K = st ? 3 : 5, wx = .16 * rauP(u * 7, v * 3, 7, 3, 5) + .07 * rauP(u * 19, v * 8, 19, 8, 6);
      // Drei Lagen gedrehter Stränge übereinander; die höchste gewinnt.
      H = 0; let lage = 0; for (const [i, dreh, zahl, hoch] of [[0, 2, K, .8], [1, -3, K + 1, .72], [2, 5, K - 1, .92]]) { const e = grat((v + wx * (1 + i * .4)) * zahl + u * dreh, .55) * (hoch + .3 * rauP(u * 6, v * 3, 6, 3, 20 + i)); if (e > H) { H = e; lage = i; } }
      const faser = fbm(u + v * .04, v + wx * .5, 10, 46, 30 + lage), quer2 = rauP(u * 90, v * 10, 90, 10, 41); H = H * .78 + faser * .2 + quer2 * .035;
      c = mf(mf(F.tief, F.mitte, H * 1.5 - .25), F.grat, (H - .62) * 2.6 + faser * .5); c = mf(c, F.saum, klemme(rauP(u * 40, v * 24, 40, 24, 50) - .62) * 1.6); const mo = klemme(fbm(u, v, 5, 4, 60) * 2.4 - .55) * (F.moosig ?? 1); c = mf(c, F.moos, mo * .75 * (.5 + H)); H += mo * .12 * rauP(u * 120, v * 60, 120, 60, 61); r = misch(.62, .3, H) + mo * .4; H *= (st ? 9 : 22) * B / 1024;
    } else if (st === 2) {
      const t = v + .035 * rauP(u * 6, v * 2, 6, 64, 70), ring = grat(t * 5.5, 1.3), strahl = fbm(u, v * .5, 36, 5, 72); H = .5 + .34 * ring + .3 * strahl; const rand = klemme((v - .9 + .05 * rauP(u * 30, v * 3, 30, 64, 77)) / .07);
      c = mf(mf(F.hutTief, F.hut, .35 + .5 * ring + .6 * strahl), F.saum, rand * .95 + klemme(ring * strahl - .15) * .5); const mo = klemme(fbm(u, v, 7, 5, 75) * 2.2 - .45) * (1 - v) * (F.moosig ?? 1); c = mf(c, F.moos, mo); r = misch(.3, .5, strahl + .5) + mo * .4 + rand * .2; H *= 13 * B / 1024;
    } else {
      // Lamellen laufen vom Ansatz zum Saum und gabeln sich nach aussen.
      const w = .012 * rauP(u * 14, v * 4, 14, 64, 80), a = grat((u + w) * 26, .8), b = grat((u + w) * 52 + .5, .9) * klemme((v - .4) * 3), l = Math.max(a, b * .8); H = l; c = mf(F.falteTief, F.falte, l * 1.15 - .1 + .15 * rauP(u * 60, v * 9, 60, 64, 81)); c = mf(c, F.hut, klemme((.16 - v) / .16) * .8 + klemme((v - .95) / .05) * .6); r = .62; H *= 11 * B / 1024;
    }
    h[q] = H; f.rau[q] = klemme(r, .05, 1); f.farbe.set(c.map(z => klemme(z)), q * 3);
  } }
  normalen(f, h, y => (y < S[1] ? [0, S[1], true] : y < S[2] ? [S[1], S[2], true] : y < S[3] ? [S[2], S[3], false] : [S[3], S[4], false]));
  return bilder(f, opt);
}
