/** D1823 · Abrieb, Falten und Lehm der Jacke aus der Ganzkörperstudie der Brachgängerin, als Faktor je Punkt der Stoffkarte.
 *   node --import tsx tools/schneiderei/gaengerabrieb.mjs <gebaute Figur.glb> <ziel.webp> [--plan <bild.png>]
 * Verfahren wie an der Weste des Wirts (D1767): Die Figur steht in der Haltung der Studie, jeder Punkt der Karte fragt das Bild, auf dem er
 * am geradesten zu sehen ist (vorn, hinten, rechte Seite; links gespiegelt). Riemen, Tasche und Flicken der Studie sind ausgespart,
 * dort gilt die andere Körperseite. Weiche Verläufe zählen halb: Das Licht macht im Spiel der Schattierer. */
import { writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import sharp from 'sharp';

export const KANTE = 1024;
/** Bereiche der Stoffkarte in Metern [u0, v0, u1, v1] und ihr Platz auf der Abriebkarte [x, y, Bildpunkte je Meter]. Jacke: Rumpf, zwei Ärmel. Schulterbesatz (`TUCHPLATZ` daneben): Rumpf, zwei Ärmelansätze. */
export const BEREICHE = [
  { wo: [-.60, .91, .62, 1.53], platz: [4, 4, 720] }, { wo: [.74, .17, 1.26, .67], platz: [4, 456, 700] }, { wo: [2.74, .17, 3.26, .67], platz: [376, 456, 700] },
  { wo: [5.42, 1.28, 6.62, 1.53], platz: [4, 814, 720], tuch: true }, { wo: [6.78, .17, 7.24, .27], platz: [750, 456, 560], tuch: true }, { wo: [8.78, .17, 9.24, .27], platz: [750, 520, 560], tuch: true }];
/** Ruhiger Punkt für alles ohne Abrieb: Faktor 1. */
export const RUHIG = [1000.5 / KANTE, 1000.5 / KANTE];
/** Stoffkarte in Metern → Abriebkarte 0…1. */
export function abriebort(u, v) {
  const b = BEREICHE.find(({ wo }) => u >= wo[0] && u <= wo[2] && v >= wo[1] && v <= wo[3]); if (!b) return RUHIG;
  return [(b.platz[0] + (u - b.wo[0]) * b.platz[2]) / KANTE, (b.platz[1] + (v - b.wo[1]) * b.platz[2]) / KANTE];
}

const BILD = new URL('../../docs/bilder/zielbild/g150-brachgaengerin-studie-01.png', import.meta.url).pathname, MM = .003107, SOHLE = 577, SAUM = .885; // Saumhöhe der Jacke, in der Studie je Ansicht (`saum`) etwas anders: Ohne Angleich läge dort der Schlagschatten über dem Hemd auf der Jacke.
/** Ansichten der Studie: Bildspalten, Blickrichtung (Normale zur Kamera), Ausgespartes als Vielecke in Bildpunkten. */
const SICHTEN = [
  { name: 'vorn', saum: .905, von: 130, bis: 350, n: [0, 0, -1], quer: p => -p[0], weg: [[[210, 104], [238, 104], [304, 240], [270, 236]], [[280, 222], [326, 222], [326, 312], [280, 312]]] },
  { name: 'hinten', saum: .905, von: 838, bis: 1058, n: [0, 0, 1], quer: p => p[0], weg: [[[978, 112], [1008, 92], [940, 242], [908, 236]], [[858, 214], [928, 214], [928, 312], [858, 312]], [[1020, 188], [1046, 188], [1046, 234], [1020, 234]], [[983, 245], [1020, 245], [1020, 285], [983, 285]]] },
  { name: 'rechts', saum: .893, von: 505, bis: 660, n: [1, 0, 0], quer: p => -p[2], weg: [[[546, 184], [581, 184], [581, 234], [546, 234]], [[530, 248], [562, 248], [562, 288], [530, 288]]] },
];
const drin = (x, y, V) => { let i = false; for (let a = 0, b = V.length - 1; a < V.length; b = a++) if (V[a][1] > y !== V[b][1] > y && x < (V[b][0] - V[a][0]) * (y - V[a][1]) / (V[b][1] - V[a][1]) + V[a][0]) i = !i; return i; };
const linear = Float32Array.from({ length: 256 }, (_, i) => { const c = i / 255; return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; }), stufe = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Weichzeichner mit Gewicht, drei Kastenläufe. */
function weich(feld, gewicht, B, H, r) {
  let a = feld.map((v, i) => v * gewicht[i]), g = Float32Array.from(gewicht);
  const lauf = (q, n, schritt, m, sprung) => { const aus = new Float32Array(q.length); for (let j = 0; j < m; j++) { let s = 0; const o = j * sprung; for (let i = -r; i < n; i++) { if (i + r < n) s += q[o + (i + r) * schritt]; if (i - r - 1 >= 0) s -= q[o + (i - r - 1) * schritt]; if (i >= 0) aus[o + i * schritt] = s / (2 * r + 1); } } return aus; };
  for (let k = 0; k < 3; k++) { a = lauf(lauf(a, B, 1, H, B), H, B, B, 1); g = lauf(lauf(g, B, 1, H, B), H, B, B, 1); }
  return a.map((v, i) => g[i] > 1e-4 ? v / g[i] : 0);
}

async function main([datei, ziel]) {
  const { inStudienhaltung } = await import('../mess/gliedmass.js'), f = await inStudienhaltung('w', datei), netze = f.netze();
  let kleid; f.scene.traverse(o => { if (o.isSkinnedMesh && o.geometry.attributes._lage && !o.name.startsWith('Schattenhuelle')) kleid = o; });
  const g = kleid.geometry, L = g.attributes._lage, U = g.attributes.uv, N = netze.find(n => n.name === kleid.name), sohle = Math.min(...netze.map(n => { let y = 9; for (let i = 1; i < n.P.length; i += 3) y = Math.min(y, n.P[i]); return y; }));
  const { data, info: { width: W, height: H } } = await sharp(BILD).removeAlpha().raw().toBuffer({ resolveWithObject: true });

  // ---- Je Ansicht: Tiefe der Figur, Umriss je Zeile auf den der Studie, Stoff nach Farbe getrennt.
  const sichten = SICHTEN.map(s => {
    const B = s.bis - s.von, P = netze.flatMap(n => n.name.startsWith('Haar') ? [] : [n]), tief = new Float32Array(B * 2 * H * 2).fill(9), vor = p => -(p[0] * s.n[0] + p[2] * s.n[2]), zeile = y => SOHLE - (y - sohle) / MM, mitte = B / 2;
    for (const n of P) for (let i = 0; i < n.I.length; i += 3) { // Doppelte Auflösung, 1,6 mm
      const e = [0, 1, 2].map(k => { const o = 3 * n.I[i + k], p = [n.P[o], n.P[o + 1], n.P[o + 2]]; return [2 * (s.quer(p) / MM + mitte), 2 * zeile(p[1]), vor(p)]; }), D = (e[1][0] - e[0][0]) * (e[2][1] - e[0][1]) - (e[2][0] - e[0][0]) * (e[1][1] - e[0][1]); if (!D) continue;
      for (let y = Math.max(0, Math.ceil(Math.min(e[0][1], e[1][1], e[2][1]))); y <= Math.min(2 * H - 1, Math.max(e[0][1], e[1][1], e[2][1])); y++) for (let x = Math.max(0, Math.ceil(Math.min(e[0][0], e[1][0], e[2][0]))); x <= Math.min(2 * B - 1, Math.max(e[0][0], e[1][0], e[2][0])); x++) {
        const u = ((x - e[0][0]) * (e[2][1] - e[0][1]) - (e[2][0] - e[0][0]) * (y - e[0][1])) / D, v = ((e[1][0] - e[0][0]) * (y - e[0][1]) - (x - e[0][0]) * (e[1][1] - e[0][1])) / D; if (u < 0 || v < 0 || u + v > 1) continue;
        const z = e[0][2] + u * (e[1][2] - e[0][2]) + v * (e[2][2] - e[0][2]), k = y * 2 * B + x; if (z < tief[k]) tief[k] = z;
      }
    }
    const px = (x, y) => { const o = 3 * (y * W + s.von + x); return [linear[data[o]], linear[data[o + 1]], linear[data[o + 2]]]; }, hell = c => .2126 * c[0] + .7152 * c[1] + .0722 * c[2];
    const rand = Array.from({ length: H }, (_, y) => { let a = 0, b = B - 1, c = 0, d = 2 * B - 1; while (a < b && hell(px(a, y)) > .13) a++; while (b > a && hell(px(b, y)) > .13) b--; while (c < d && tief[2 * y * 2 * B + c] > 8) c++; while (d > c && tief[2 * y * 2 * B + d] > 8) d--; return [a, b, c / 2, d / 2]; });
    const glatt = rand.map((_, y) => [0, 1, 2, 3].map(k => { const q = rand.slice(Math.max(0, y - 6), y + 7).map(r => r[k]).sort((m, n) => m - n); return q[q.length >> 1]; }));
    const Y = new Float32Array(B * H), farbe = [0, 1, 2].map(() => new Float32Array(B * H)), braun = new Float32Array(B * H), gruen = new Float32Array(B * H);
    for (let y = 80; y < 300; y++) for (let x = 0; x < B; x++) { const c = px(x, y), k = y * B + x, l = Math.max(1e-4, hell(c)); Y[k] = l; c.forEach((v, q) => { farbe[q][k] = v / l; }); if (l > .13 || s.weg.some(V => drin(s.von + x, y, V))) continue;
      const rg = c[0] / Math.max(1e-4, c[1]); braun[k] = stufe(1.12, 1.3, rg) * stufe(.004, .01, l); gruen[k] = (1 - stufe(1.08, 1.22, rg)) * stufe(.006, .014, l); }
    const stoff = m => { let w = 0, mittel = 0; const ton = [0, 0, 0]; for (let i = 0; i < m.length; i++) if (m[i] > .5) { w++; mittel += Y[i]; farbe.forEach((t, q) => { ton[q] += t[i]; }); } return { m, breit: weich(Y, m, B, H, 7), mittel: mittel / w, ton: ton.map(t => t / w) }; };
    const S = { braun: stoff(braun), gruen: stoff(gruen) }; console.log(s.name, 'Jacke linear', S.braun.ton.map(t => (t * S.braun.mittel).toFixed(4)).join(' '), 'Besatz', S.gruen.ton.map(t => (t * S.gruen.mittel).toFixed(4)).join(' '));
    // Am Ärmel stecken in der Studie Falten, die das Modell selbst schon wirft: Dort zählt das Bild schwächer, sonst läge der Kontrast doppelt so hoch wie in der Vorlage.
    /** Faktor an einem Punkt der Figur, `null` wenn dort nichts zu lesen ist. */
    const lies = (p, tuch, rumpf) => {
      const y = zeile(p[1]), x0 = s.quer(p) / MM + mitte, zy = Math.round(2 * y), zx = Math.round(2 * x0); if (y < 82 || y > 298 || zx < 0 || zx >= 2 * B) return null;
      if (vor(p) > tief[zy * 2 * B + zx] + .02) return null; const r = glatt[Math.round(y)], h = p[1] - sohle, yb = rumpf && h < 1 ? zeile(sohle + 1 - (1 - h) * (1 - s.saum) / (1 - SAUM)) : y, x = r[0] + (x0 - r[2]) / Math.max(1, r[3] - r[2]) * (r[1] - r[0]), q = tuch ? S.gruen : S.braun, a = Math.floor(x), b = Math.floor(yb); let w = 0; const aus = [0, 0, 0];
      for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { const k = (b + j) * B + a + i, t = (i ? x - a : 1 - x + a) * (j ? yb - b : 1 - yb + b) * (q.m[k] ?? 0); if (!t) continue; w += t; const d = Y[k] / q.breit[k], [hoch, tief2, scharf, flach] = rumpf || tuch ? [2.2, .4, .95, .45] : [1.55, .55, .62, .22], l = Math.min(hoch, Math.max(tief2, d ** scharf * (q.breit[k] / q.mittel) ** flach)); for (let c = 0; c < 3; c++) aus[c] += t * l * (1 + (Math.min(1.35, Math.max(.75, farbe[c][k] / q.ton[c])) ** .6 - 1) * stufe(.012, .03, Y[k])); } // In den dunklen Falten ist die Buntheit Bildrauschen.
      return w > .35 ? aus.map(v => v / w) : null;
    };
    return { ...s, lies };
  });

  // ---- Jeder Punkt der Karte fragt die Ansicht, die ihn am geradesten sieht.
  const F = new Float32Array(KANTE * KANTE * 3), G = new Float32Array(KANTE * KANTE), belegt = new Uint8Array(KANTE * KANTE), v3 = (i, a) => [a[3 * i], a[3 * i + 1], a[3 * i + 2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  for (let i = 0; i < N.I.length; i += 3) {
    const e = [N.I[i], N.I[i + 1], N.I[i + 2]]; if (!e.every(q => Math.floor(L.getX(q) + .5) === 0)) continue;
    const uv = e.map(q => [U.getX(q) * .15, U.getY(q) * .15]), b = BEREICHE.find(({ wo }) => uv.every(([x, y]) => x >= wo[0] && x <= wo[2] && y >= wo[1] && y <= wo[3])); if (!b) continue;
    const X = uv.map(([x, y]) => abriebort(x, y).map(t => t * KANTE)), P = e.map(q => v3(q, N.P)), k1 = P[1].map((v, c) => v - P[0][c]), k2 = P[2].map((v, c) => v - P[0][c]), n = [k1[1] * k2[2] - k1[2] * k2[1], k1[2] * k2[0] - k1[0] * k2[2], k1[0] * k2[1] - k1[1] * k2[0]], l = Math.hypot(...n) || 1; n.forEach((v, c) => { n[c] = v / l; });
    const D = (X[1][0] - X[0][0]) * (X[2][1] - X[0][1]) - (X[2][0] - X[0][0]) * (X[1][1] - X[0][1]); if (!D) continue;
    for (let y = Math.ceil(Math.min(X[0][1], X[1][1], X[2][1]) - .5); y <= Math.max(X[0][1], X[1][1], X[2][1]) + .5; y++) for (let x = Math.ceil(Math.min(X[0][0], X[1][0], X[2][0]) - .5); x <= Math.max(X[0][0], X[1][0], X[2][0]) + .5; x++) {
      const u = ((x - X[0][0]) * (X[2][1] - X[0][1]) - (X[2][0] - X[0][0]) * (y - X[0][1])) / D, w = ((X[1][0] - X[0][0]) * (y - X[0][1]) - (x - X[0][0]) * (X[1][1] - X[0][1])) / D; if (u < -.05 || w < -.05 || u + w > 1.05) continue;
      const p = [0, 1, 2].map(c => P[0][c] + u * k1[c] + w * k2[c]), k = y * KANTE + x; belegt[k] = 1;
      for (const s of sichten) for (const spiegel of [1, -1]) { const m = [n[0] * spiegel, n[1], n[2]], gerade = dot(m, s.n); if (gerade < .25 || (s.n[0] && spiegel > 0 !== p[0] > 0)) continue; const r = s.lies([p[0] * spiegel, p[1], p[2]], b.tuch, b === BEREICHE[0]); if (!r) continue; const t = gerade ** 4 * (spiegel > 0 || s.n[0] ? 1 : .02); G[k] += t; r.forEach((v, c) => { F[3 * k + c] += t * v; }); }
    }
  }
  // Lücken füllen sich aus der Umgebung, je weiter weg, desto ruhiger. Ganz ohne Nachbarn gilt 1.
  let leer = 0, voll = 0; const da = Float32Array.from(G, v => v > 1e-3 ? 1 : 0), aus = Buffer.alloc(KANTE * KANTE * 3), eins = new Float32Array(G.length).fill(1), stufen = [3, 10, 30].map(r => [r, weich(da, eins, KANTE, KANTE, r)]);
  for (let c = 0; c < 3; c++) { const q = Float32Array.from(G, (g, i) => g > 1e-3 ? F[3 * i + c] / g : 1); let w = eins; for (const [r, dicht] of [...stufen].reverse()) { const b = weich(q, da, KANTE, KANTE, r), unten = w; w = unten.map((u, i) => u + (b[i] - u) * stufe(.05, .6, dicht[i])); }
    for (let i = 0; i < q.length; i++) { const v = da[i] ? w[i] + (q[i] - w[i]) * stufe(.5, .85, stufen[0][1][i]) : w[i]; aus[3 * i + c] = Math.round(127.5 * Math.sqrt(Math.min(3.9, Math.max(.12, v)))); } }
  for (let i = 0; i < G.length; i++) if (belegt[i]) { voll++; if (!da[i]) leer++; }
  for (let y = 990; y < 1012; y++) for (let x = 990; x < 1012; x++) for (let c = 0; c < 3; c++) aus[3 * (y * KANTE + x) + c] = 128;
  await writeFile(ziel, await sharp(aus, { raw: { width: KANTE, height: KANTE, channels: 3 } }).webp({ quality: 82 }).toBuffer());
  console.log('belegt', voll, 'ohne Vorlage', leer, (100 * leer / voll).toFixed(1) + ' %');
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main(process.argv.slice(2));
