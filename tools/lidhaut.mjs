/**
 * BRACHLAND — Haut des geschlossenen Oberlids (D1238)
 *
 * Bei offenem Auge liegt der grösste Teil des Oberlids in der Falte, kein Foto zeigt ihn. `zielhaut` füllte solche Stellen mit dem Mittel der nächsten
 * Fotostellen: bei Schlupflidern (Wirt, Magd) fast nur Lidfalte und Wimpernschatten. Beim Lidschlag stand dort ein dunkelbrauner Fleck.
 * Hier bekommt das Lid den Hautton der Umgebung, etwas dunkler und röter: Lidhaut ist dünner, das Blut scheint durch. Was bei offenem Auge zu sehen
 * ist, bleibt fast unverändert, ebenso die Wimpernlinie.
 */
import { verdecker } from './selbstschatten.mjs';
const klemme = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), stufe = (a, b, v) => { const t = klemme((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const lin = v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4, srgb = v => 255 * (v <= .0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - .055);
/** Umkreis um die Augenmitte in m, Lidton gegen die Haut ringsum (linear), Anteil der Korrektur, wo das Lid schon bei offenem Auge zu sehen ist. */
const WEIT = .034, LIDTON = [.90, .82, .80], SICHTBAR = .8;
/** Blicke auf das offene Auge (vorn −z): gerade, von beiden Seiten, von unten und oben. */
const BLICKE = [[0, 0, -1], [.5, 0, -.87], [-.5, 0, -.87], [0, -.4, -.92], [0, .35, -.94]];

/** Mittel über 5 × 5 Punkte, zweimal: Das Lid ist im Bild nur wenige Punkte hoch und wird beim Schliessen weit gezogen, jede Stufe stünde dort als Riffel. */
function glatt(f, da, b, h) { for (let l = 0; l < 2; l++) { const a = Float32Array.from(f); for (let o = 0; o < f.length; o++) { if (!da[o]) continue; let s = 0, n = 0; for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const q = o + j * b + i; if (q < 0 || q >= f.length || !da[q]) continue; s += a[q]; n++; } f[o] = s / n; } } }

/** `netz` in Metern mit `lid` = Weg beim Schliessen; `haut(i)` = Ecke gehört zur Haut (Augen verdecken mit, werden aber nicht gemalt); `kante` = Punkte der Oberlidkante, je offen und geschlossen (sechs Werte); `roh` RGB, B × H. Gibt das neue Rohbild und die mittlere Helligkeit des Lids gegen die Umgebung davor und danach. */
export function lidhaut({ pos, nor, uv, idx, lid, haut = () => true }, kante, roh, B, H) {
  const zu = verdecker(pos, idx), aus = Buffer.from(roh), bericht = [], P = i => [pos[3 * i], pos[3 * i + 1], pos[3 * i + 2]], sicht = new Map();
  const offen = i => { let s = sicht.get(i); if (s === undefined) { const l = Math.hypot(nor[3 * i], nor[3 * i + 1], nor[3 * i + 2]) || 1, o = P(i).map((v, k) => v + nor[3 * i + k] / l * .0006); s = BLICKE.reduce((a, d) => a + (nor[3 * i] * d[0] + nor[3 * i + 1] * d[1] + nor[3 * i + 2] * d[2] > .1 * l && !zu(o, d)), 0) / BLICKE.length; sicht.set(i, s); } return s; };
  for (const seite of [-1, 1]) {
    const rand = kante.filter(p => p[0] * seite > 0), m = [0, 1, 2].map(k => rand.reduce((s, p) => s + p[k], 0) / rand.length), dreiecke = [];
    let x0 = B, y0 = H, x1 = 0, y1 = 0;
    for (let t = 0; t < idx.length; t += 3) { const e = [idx[t], idx[t + 1], idx[t + 2]]; if (e.some(i => !haut(i) || Math.hypot(...P(i).map((v, k) => v - m[k])) > WEIT)) continue; const s = e.map(i => [uv[2 * i] * B, uv[2 * i + 1] * H]); dreiecke.push([e, s]); for (const [x, y] of s) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } }
    x0 = Math.max(0, Math.floor(x0) - 2); y0 = Math.max(0, Math.floor(y0) - 2); const b = Math.min(B, Math.ceil(x1) + 2) - x0, h = Math.min(H, Math.ceil(y1) + 2) - y0, z = b * h, da = new Uint8Array(z), zug = new Float32Array(z), auf = new Float32Array(z), linie = new Float32Array(z);
    for (const [e, s] of dreiecke) {
      const A = (s[1][0] - s[0][0]) * (s[2][1] - s[0][1]) - (s[2][0] - s[0][0]) * (s[1][1] - s[0][1]); if (Math.abs(A) < 1e-9) continue; const xs = s.map(p => p[0] - x0), ys = s.map(p => p[1] - y0), w = e.map(i => 1000 * Math.hypot(lid[3 * i], lid[3 * i + 1], lid[3 * i + 2])), beweglich = Math.max(...w) > .8;
      for (let y = Math.max(0, Math.floor(Math.min(...ys)) - 1); y <= Math.min(h - 1, Math.max(...ys) + 1); y++) for (let x = Math.max(0, Math.floor(Math.min(...xs)) - 1); x <= Math.min(b - 1, Math.max(...xs) + 1); x++) {
        const v = ((x + .5 - xs[0]) * (s[2][1] - s[0][1]) - (s[2][0] - s[0][0]) * (y + .5 - ys[0])) / A, c = ((s[1][0] - s[0][0]) * (y + .5 - ys[0]) - (x + .5 - xs[0]) * (s[1][1] - s[0][1])) / A, a = 1 - v - c, o = y * b + x, innen = a >= -.01 && v >= -.01 && c >= -.01; if (da[o] === 2 || (!innen && (da[o] || Math.min(a, v, c) < -.6))) continue; da[o] = innen ? 2 : 1;
        const g = f => klemme(a) * f(e[0]) + klemme(v) * f(e[1]) + klemme(c) * f(e[2]), n = klemme(a) + klemme(v) + klemme(c); zug[o] = (klemme(a) * w[0] + klemme(v) * w[1] + klemme(c) * w[2]) / n; if (!beweglich) { auf[o] = 1; continue; } auf[o] = g(offen) / n;
        const p = [0, 1, 2].map(k => g(i => pos[3 * i + k] + lid[3 * i + k]) / n); let d = 1; for (const q of rand) d = Math.min(d, Math.hypot(p[0] - q[3], p[1] - q[4], p[2] - q[5])); linie[o] = stufe(.0026, .0008, d);
      }
    }
    glatt(auf, da, b, h); glatt(zug, da, b, h); glatt(linie, da, b, h);
    const F = new Float32Array(z * 3); for (let o = 0; o < z; o++) { const n = 3 * ((o / b | 0) * B + y0 * B + x0 + o % b); for (let k = 0; k < 3; k++) F[3 * o + k] = lin(roh[n + k]); }
    // Hautton ringsum: ruhende, gut sichtbare Haut. Braue, Falten und Flecken fallen über den Median heraus.
    const hell = o => .2126 * F[3 * o] + .7152 * F[3 * o + 1] + .0722 * F[3 * o + 2], ring = []; for (let o = 0; o < z; o++) if (da[o] === 2 && zug[o] < .5 && auf[o] > .9) ring.push(o); ring.sort((p, q) => hell(p) - hell(q));
    const kern = ring.slice(Math.floor(ring.length * .45), Math.floor(ring.length * .8)), ton = [0, 1, 2].map(k => kern.reduce((s, o) => s + F[3 * o + k], 0) / kern.length), tl = .2126 * ton[0] + .7152 * ton[1] + .0722 * ton[2];
    let vor = 0, nach = 0, zahl = 0;
    for (let o = 0; o < z; o++) {
      if (!da[o]) continue; const s = stufe(1.2, 3.5, zug[o]) * (1 - linie[o]) * (SICHTBAR + (1 - SICHTBAR) * stufe(.6, .15, auf[o])); if (s <= 0) continue; const n = 3 * ((o / b | 0) * B + y0 * B + x0 + o % b); let neu = 0;
      // Feine Zeichnung bleibt: Verhältnis zum Mittel der Nachbarn im Umkreis von rund 1 mm.
      const mi = [0, 0, 0]; let w = 0; for (let j = -4; j <= 4; j += 2) for (let i = -4; i <= 4; i += 2) { const q = o + j * b + i; if (q < 0 || q >= z || !da[q]) continue; w++; for (let k = 0; k < 3; k++) mi[k] += F[3 * q + k]; }
      for (let k = 0; k < 3; k++) { const fein = klemme(F[3 * o + k] * w / Math.max(1e-4, mi[k]), .88, 1.12), v = F[3 * o + k] * (1 - s) + s * ton[k] * LIDTON[k] * fein; neu += [.2126, .7152, .0722][k] * v; aus[n + k] = Math.round(klemme(srgb(v), 0, 255)); }
      if (zug[o] > 4 && auf[o] < .3) { vor += hell(o); nach += neu; zahl++; }
    }
    bericht.push([vor / zahl / tl, nach / zahl / tl].map(v => +v.toFixed(2)));
  }
  return { roh: aus, bericht };
}
