/** D1739 · Hemdkragen des Wirts am eigenen Hals (Stand, m, vorn −Z).
 * `kragen.mjs` formt ihn am Förster: 16 mm Luft ringsum, das Kinn sass wie in einem Trichter. Hier bleiben Netz und
 * Bindung, die Lage folgt g150-wirt-ganz-01 und g150-wirt-vorn-01: Umbruch am Hals, Blätter fallen auf die Weste, kleines V.
 * Alle Bildmaße in Ohrbreiten (Ohr zu Ohr, 211 mm am Modell), so fallen Kamera und Bildgröße heraus. */
import assert from 'node:assert/strict';
import * as T from 'three';
import { MeshBVH } from 'three-mesh-bvh';

const v = () => new T.Vector3(), stufe = (a, b, x) => T.MathUtils.smoothstep(x, a, b);
const MARKEN = [0, 2, 4, 6, 9, 12, 15, 18, 21, 24, 27, 30, 33, 36, 39, 42, 45, 48, 51, 54, 57, 60, 63, 66, 68, 70, 72];
const MITTE = -.0145, TIEFE = .012, BLATT = 9, DICKE = .00075;
const kurve = (tab, x) => { let k = 1; while (k < tab.length - 1 && tab[k][0] < x) k++; const [a, b] = [tab[k - 1], tab[k]]; return a[1] + (b[1] - a[1]) * T.MathUtils.clamp((x - a[0]) / (b[0] - a[0]), 0, 1); };
/** Höhe des Umbruchs je Marke ab der Kragenspitze vorn (0) bis zum Nacken (36). Vorn der Rand des V im Bild, seitlich bis über das Kinn. */
const UMBRUCH = [[0, 1.476], [2, 1.486], [4, 1.500], [6, 1.516], [9, 1.542], [12, 1.563], [15, 1.575], [18, 1.581], [27, 1.586], [36, 1.588]];
/** Am eigenen Körper liegt die Oberkante seitlich höher, im Zielbild unter dem Kiefer (D1767). */
const HOCH = 0.006;
/** Weiches, oft gewaschenes Leinen: Das Blatt wellt sich um 1,8 mm, statt als Platte zu liegen (Setzung nach g150-wirt-ganz-01). */
const WELLE = .0018;
/** Offen getragen steht der Bruch vorn weiter auf: Marke, Winkel (Grad), Abstand vom Hals (m). Mit 12 mm klaffte neben dem Hals ein schwarzes Dreieck (D1820), im Zielbild liegt der Kragen an. */
const OFFEN = [[0, 0, 0], [2, 0, 0], [4, 4, .002], [6, 7, .003], [9, 3, .001], [12, 1, .0005], [15, 1, 0], [18, 0, 0], [36, 0, 0]];
/** So weit rückt die Ansatznaht auf den Umbruch zu: Im Bild ist vom Steg nur ein Streifen von 14 mm zu sehen. */
const ANSATZ = [[0, 0], [2, .3], [4, .5], [6, .52], [9, .4], [12, .2], [15, .05], [18, 0], [36, 0]];
/** Saum des Blatts: Marke, Abstand zur Halsmitte, Höhe (vorn) oder Tiefe (ab der Schulter). Spitze 0,56 neben und 0,32 unter dem Kinn. */
const SAUM = [[9, .119, 1.492], [12, .113, , -.036], [15, .105, , -.014], [18, .100, , .008], [21, .096, , .030], [24, .089, , .054]];

/** Kopf, an dem die Tafeln oben abgelesen sind (m): Ohr zu Ohr, Kinn und Mitte des Halses 3 cm darunter. */
const VORBILD = { breite: .2098, kinn: 1.568, x: MITTE, z: TIEFE };
/** Abbildung vom Kopf der Figur in die Maße der Tafeln (D1767): Sitzt das Kinn tiefer oder ist der Kopf breiter, geht der Kragen mit. */
export function kopfrahmen(Q) {
  const hoch = Q.reduce((a, q) => Math.max(a, q.y), -Infinity), front = Q.reduce((a, q) => Math.min(a, q.z), Infinity), ohr = Q.filter(q => Math.abs(q.y - hoch + .13) < .07).map(q => q.x);
  const l = Math.min(...ohr), r = Math.max(...ohr), kinn = Math.min(...Q.filter(q => Math.abs(q.x - (l + r) / 2) < .012 && q.z < front + .045 && q.y > hoch - .29).map(q => q.y));
  const hals = Q.filter(q => Math.abs(q.y - kinn + .03) < .006 && Math.abs(q.x) < .1).map(q => q.z), mal = (r - l) / VORBILD.breite;
  assert(mal > .8 && mal < 1.4 && Number.isFinite(kinn) && hals.length > 8, 'Kopfmaß für den Kragen');
  const von = v().set((l + r) / 2, kinn, (Math.min(...hals) + Math.max(...hals)) / 2), nach = v().set(VORBILD.x, VORBILD.kinn, VORBILD.z);
  return { mal, kinn, hin: p => p.sub(von).divideScalar(mal).add(nach), her: p => p.sub(nach).multiplyScalar(mal).add(von) };
}

/** `eigen`: Hemd mit durchgehender Knopfleiste, am Körper der Figur gefallen (D1767). Der Kragenknopf ist offen und liegt unter dem Blatt. */
export function halskragen({ P, N, bahnen, faden, farbe, haut, eigen = false }) {
  const ids = n => [...new Set(bahnen[n])], art = ['hemd-steg', 'hemd-kragen', 'hemd-kragen-futter', 'hemd-kragen-kante'];
  const zeichen = i => faden.getElement(i, []);
  // 1. Gitter aus den Fadenmaßen zurücklesen: Reihe je Marke, darin elf Punkte vom Ansatz zum Saum.
  const flaeche = [...new Set(art.slice(0, 3).flatMap(ids))], alle = [...new Set(art.flatMap(ids))];
  const klassen = (werte, eps) => { const s = [...werte].sort((a, b) => a - b), aus = [s[0]]; for (const x of s) if (x - aus.at(-1) > eps) aus.push(x); return aus; };
  const us = klassen(flaeche.map(i => zeichen(i)[0]), .002); assert.equal(us.length, MARKEN.length, 'Kragengitter');
  const reiheVon = i => us.reduce((b, u, k) => Math.abs(u - zeichen(i)[0]) < Math.abs(us[b] - zeichen(i)[0]) ? k : b, 0);
  const zeilen = us.map(() => []); for (const i of flaeche) zeilen[reiheVon(i)].push(i);
  const vs = zeilen.map(z => { const a = klassen(z.map(i => zeichen(i)[1]), .00012); assert.equal(a.length, 11, 'Kragenreihe'); return a; });
  const platz = new Map(alle.map(i => { const a = reiheVon(i), y = zeichen(i)[1]; return [i, [a, vs[a].reduce((b, x, k) => Math.abs(x - y) < Math.abs(vs[a][b] - y) ? k : b, 0)]]; }));
  const alt = us.map((_, a) => vs[a].map((_, j) => { const z = zeilen[a].filter(i => platz.get(i)[1] === j); return z.reduce((s, i) => s.add(P[i]), v()).divideScalar(z.length); }));
  const seite = new Map(); // außen oder innen, aus der alten Dicke
  const normaleAlt = (a, j) => { const q = alt[Math.min(a + 1, 26)][j].clone().sub(alt[Math.max(a - 1, 0)][j]), h = alt[a][Math.min(j + 1, 10)].clone().sub(alt[a][Math.max(j - 1, 0)]); const n = v().crossVectors(h, q).normalize(); return j >= 1 && j <= 5 ? n.copy(alt[a][j]).sub(alt[a][1].clone().lerp(alt[a][5], .5)).normalize() : n; };
  for (const i of alle) { const [a, j] = platz.get(i); seite.set(i, P[i].clone().sub(alt[a][j]).dot(normaleAlt(a, j)) >= 0 ? 1 : -1); }

  // 2. Umbruch auf die Haut des Halses.
  const vornan = a => Math.min(MARKEN[a], 72 - MARKEN[a]);
  const hautweite = (w, y) => { const ziel = haut.raycast(new T.Ray(v().set(MITTE, y, TIEFE), v().set(Math.sin(w), 0, -Math.cos(w))), T.DoubleSide).map(h => h.distance).filter(d => d < .1 && d > .02); return ziel.length ? Math.max(...ziel) : null; };
  const naht = alt.map(r => r[0].clone());
  // Die offene Leiste schliesst bis auf 6 mm, dort sitzt der erste Knopf.
  for (const [a, x] of [[0, -.0125], [26, -.0055]]) { const zu = x - naht[a].x; for (const [m, f] of [[0, 1], [1, .72], [2, .36], [3, .12]]) naht[a ? a - m : m].x += zu * f; }
  const umbruch = naht.map((p, a) => {
    const n = vornan(a), y = kurve(UMBRUCH, n) + (eigen ? HOCH * stufe(6, 15, n) : 0), w = Math.atan2(p.x - MITTE, TIEFE - p.z), r0 = Math.hypot(p.x - MITTE, p.z - TIEFE);
    const h = [-.006, 0, .006].map(d => hautweite(w, y + d)).filter(x => x !== null), eng = (h.length ? Math.max(...h) : r0 - .012) + .0055;
    const r = T.MathUtils.lerp(r0 - .008, eng, stufe(0, 9, n));
    return v().set(MITTE + r * Math.sin(w), y, TIEFE - r * Math.cos(w));
  });
  for (let lauf = 0; lauf < 4; lauf++) { const b = umbruch.map(p => p.clone()); for (let a = 1; a < 26; a++) { const m = b[a - 1].clone().add(b[a + 1]).multiplyScalar(.5); umbruch[a].x += .5 * (m.x - b[a].x); umbruch[a].z += .5 * (m.z - b[a].z); } }
  // Offen getragen klappt das Blatt vorn weiter auf: Seine innere Ecke liegt im Bild 33 statt 22 % der Kopfbreite neben der Mitte.
  if (eigen) for (let a = 0; a < 27; a++) { const n = vornan(a), p = umbruch[a], w = Math.atan2(p.x - MITTE, TIEFE - p.z), z = w + Math.sign(w) * kurve(OFFEN.map(([m, g]) => [m, g]), n) * Math.PI / 180, r = Math.hypot(p.x - MITTE, p.z - TIEFE) + kurve(OFFEN.map(([m, , b]) => [m, b]), n); p.x = MITTE + r * Math.sin(z); p.z = TIEFE - r * Math.cos(z); }
  naht.forEach((p, a) => p.lerp(umbruch[a], kurve(ANSATZ, vornan(a))));
  // Offen getragen endet der Ausschnitt an der Spitze des V. Der Stoff gibt über 80 mm nach.
  if (eigen) naht.forEach((p, a) => { const n = vornan(a), hoch = umbruch[a].y - .004 - .0012 * n; if (n <= 9) p.y = Math.min(p.y, T.MathUtils.lerp(hoch, p.y, stufe(5, 9, n))); });

  // 3. Das Hemd folgt der Naht, auslaufend über 80 mm.
  const weg = naht.map((p, a) => p.clone().sub(alt[a][0])), hemd = Object.keys(bahnen).filter(n => /^hemd-(vorderteil|passe|ruecken|besatz-uebertritt|besatz-knoepfe|leistenansatz)/.test(n));
  const strecke = new T.Line3(), nah = v(), bewegt = new Set(), nahtrand = new Set();
  // Am eigenen Hemd ist es die oberste Knopfgruppe bis zur ersten Lücke. Eine feste Höhe griff in den Knopf darunter und zog ihn zu einem Spieß.
  let grenze = 1.44; if (eigen) { const ys = ids('hemd-besatz-knoepfe').map(i => P[i].y).sort((a, b) => b - a); grenze = ys[0]; for (const y of ys) { if (grenze - y > .003) break; grenze = y; } assert(ys[0] - grenze < .02, 'Kragenknopf nicht einzeln'); grenze -= 1e-6; }
  const kragenknopf = new Set(ids('hemd-besatz-knoepfe').filter(i => P[i].y > grenze)); // bleibt starr
  const zweiter = []; if (eigen) { const rest = ids('hemd-besatz-knoepfe').filter(i => !kragenknopf.has(i)).sort((a, b) => P[b].y - P[a].y); let y = P[rest[0]].y; for (const i of rest) { if (y - P[i].y > .003) break; y = P[i].y; zweiter.push(i); } assert(zweiter.length > 20 && P[zweiter[0]].y - y < .02, 'Oberster Leistenknopf'); }
  const starr = new Set([...kragenknopf, ...zweiter]);
  for (const i of new Set(hemd.flatMap(ids))) {
    const p = P[i]; if (starr.has(i) || p.y < 1.37 || Math.abs(p.x) > .19) continue;
    let d = Infinity; const w = v();
    for (let a = 1; a < 27; a++) { strecke.set(alt[a - 1][0], alt[a][0]); const t = strecke.closestPointToPointParameter(p, true); strecke.at(t, nah); const e = nah.distanceTo(p); if (e < d) { d = e; w.copy(weg[a - 1]).lerp(weg[a], t); } }
    if (eigen && d < .003) nahtrand.add(i);
    const f = 1 - stufe(.002, .080, d); if (f <= 0) continue;
    p.addScaledVector(w, f); if (w.length() * f > .0005) bewegt.add(i);
  }
  // Mit der Naht gestauchter Stoff legt sich glatt: Umgebungsmittel, an der Naht fest, auslaufend über 70 mm.
  if (eigen) {
    const schluessel = i => P[i].toArray().map(x => Math.round(x * 1e5)).join('/'), nr = new Map(), punkt = [], mitglied = [], nachbar = [];
    const zu = i => { const k = schluessel(i); if (!nr.has(k)) { nr.set(k, punkt.length); punkt.push(P[i].clone()); mitglied.push([]); nachbar.push(new Set()); } return nr.get(k); };
    for (const n of hemd.filter(n => /vorderteil|passe|ruecken/.test(n))) { const m = new Map(ids(n).map(i => { const k = zu(i); mitglied[k].push(i); return [i, k]; })); const I = bahnen[n]; for (let k = 0; k < I.length; k += 3) for (const a of [0, 1, 2]) for (const b of [0, 1, 2]) if (a !== b) nachbar[m.get(I[k + a])].add(m.get(I[k + b])); }
    const kraft = punkt.map(p => { let d = Infinity; for (let a = 1; a < 27; a++) { strecke.set(naht[a - 1], naht[a]); strecke.closestPointToPoint(p, true, nah); d = Math.min(d, nah.distanceTo(p)); } return stufe(.001, .006, d) * (1 - stufe(.035, .070, d)); });
    for (let lauf = 0; lauf < 30; lauf++) { const b = punkt.map(p => p.clone()); punkt.forEach((p, k) => { if (!kraft[k] || nachbar[k].size < 3) return; const m = v(); for (const q of nachbar[k]) m.add(b[q]); p.lerp(m.divideScalar(nachbar[k].size), .6 * kraft[k]); }); }
    punkt.forEach((p, k) => { if (kraft[k]) for (const i of mitglied[k]) { P[i].copy(p); bewegt.add(i); } });
  }
  // Die Westenschulter trägt ihr Gewicht auf dem Hemd. Vom Förster umgepasst stand sie neben dem Hals 8 bis 20 mm hohl, im Bild als schwarzes Loch.
  {
    const teile = Object.keys(bahnen).filter(n => /^weste-/.test(n)), weste = [...new Set(teile.flatMap(n => bahnen[n]))].filter(i => P[i].y > 1.38 && Math.abs(P[i].x - MITTE) < .2);
    // Der Halsausschnitt liegt 14 mm außerhalb der Kragennaht und damit ringsum unter dem Blatt. Aus dem Fall kam er neben dem Kragen heraus; enger geschnitten
    // rutschte die Weste nur nach außen. Der Träger wird dafür zum Hals hin breiter angelegt, auslaufend über 90 mm (Setzung, D1767).
    if (eigen) {
      const winkel = p => Math.atan2(p.x - MITTE, p.z - TIEFE), weit = p => Math.hypot(p.x - MITTE, p.z - TIEFE), FACH = 48, fach = w => (w / (2 * Math.PI) + .5) * FACH;
      const ring = punkte => { const r = Array(FACH).fill(Infinity); for (const p of punkte) { const k = Math.floor(fach(winkel(p))) % FACH; r[k] = Math.min(r[k], weit(p)); } return r; };
      const dicht = naht.slice(1).flatMap((p, k) => Array.from({ length: 12 }, (_, m) => naht[k].clone().lerp(p, m / 12))), kante = ring(weste.filter(i => P[i].y > 1.44).map(i => P[i])), soll = ring(dicht);
      const enger = kante.map((r, k) => Number.isFinite(r) && Number.isFinite(soll[k]) ? Math.max(0, r - soll[k] - .014) : 0), glatt = enger.map((_, k) => { let a = 0, b = 0; for (let d = -3; d <= 3; d++) { const g = Math.exp(-((d / 1.8) ** 2)); a += g * enger[(k + d + FACH) % FACH]; b += g; } return a / b; });
      const lies = (f, w) => { const x = fach(w) - .5, k = Math.floor(x), t = x - k; return f[(k + FACH) % FACH] * (1 - t) + f[(k + 1) % FACH] * t; };
      const rand = kante.map(r => Number.isFinite(r) ? r : 0);
      // Nur seitlich und hinten. Vorn gibt die offene Kante den Ausschnitt vor.
      for (const i of weste) { const p = P[i], w = winkel(p), r = weit(p), z = lies(glatt, w) * (1 - stufe(0, .09, r - lies(rand, w))) * stufe(1.42, 1.48, p.y) * stufe(-.075, -.035, p.z - TIEFE); if (z > 0) { p.x -= (p.x - MITTE) / r * z; p.z -= (p.z - TIEFE) / r * z; } }
      console.log(`Halsausschnitt der Weste bis ${(1000 * Math.max(...glatt)).toFixed(0)} mm zum Hals hin`);
    }
    const boden = new MeshBVH(new T.BufferGeometry().setFromPoints(P).setIndex(Object.keys(bahnen).filter(n => /^hemd-(vorderteil|passe|ruecken)/.test(n)).flatMap(n => bahnen[n])));
    const luft = weste.map(i => { const t = boden.raycastFirst(new T.Ray(v().set(P[i].x, 1.7, P[i].z), v().set(0, -1, 0)), T.DoubleSide); return t && P[i].y - t.point.y < .03 ? P[i].y - t.point.y : NaN; });
    // Alle Lagen einer Stelle gehen gemeinsam: kleinste Luft im Umkreis von 14 mm, danach über 30 mm geglättet.
    const kleinste = weste.map(i => Math.min(...weste.map((k, m) => Number.isFinite(luft[m]) && Math.hypot(P[i].x - P[k].x, P[i].z - P[k].z) < (eigen ? .007 : .014) ? luft[m] : Infinity)));
    const weg = weste.map(i => { let a = 0, b = 0; weste.forEach((k, m) => { if (!Number.isFinite(kleinste[m])) return; const w = Math.exp(-(((P[i].x - P[k].x) ** 2 + (P[i].z - P[k].z) ** 2) / (eigen ? .008 : .015) ** 2)); a += w * Math.max(0, kleinste[m] - .004); b += w; }); return b > 1e-6 ? a / b * (eigen ? stufe(1.515, 1.55, P[i].y) * (1 - stufe(.05, .08, P[i].z)) : stufe(1.40, 1.46, P[i].y)) : 0; }); // Am eigenen Körper nur oben auf der Schulter, am steilen Rücken riss die Senkung eine Kante.
    weste.forEach((i, m) => { P[i].y -= weg[m]; });
    // Die Nackenkante stand danach noch 20 bis 40 mm frei hinter dem Kragen. Am steilen Rücken geht der Weg zur nächsten Hemdfläche statt senkrecht nach unten.
    if (eigen) for (let lauf = 0; lauf < 4; lauf++) {
      const oben = weste.filter(i => P[i].y > 1.44), hin = oben.map(i => { const t = boden.closestPointToPoint(P[i]); return { d: t.distance, r: t.point.clone().sub(P[i]).divideScalar(Math.max(1e-6, t.distance)) }; });
      const nah = oben.map(i => oben.map((k, m) => [m, P[i].distanceTo(P[k])]).filter(([, d]) => d < .030)), knapp = nah.map(n => Math.min(...n.filter(([, d]) => d < .009).map(([m]) => hin[m].d)));
      const zug = nah.map(n => { const q = v(); let g = 0; for (const [m, d] of n) { const w = Math.exp(-((d / .011) ** 2)); g += w; q.addScaledVector(hin[m].r, w * Math.max(0, knapp[m] - .0035)); } return q.divideScalar(g); });
      oben.forEach((i, m) => P[i].addScaledVector(zug[m], stufe(1.44, 1.50, P[i].y)));
    }
  }
  // Im Zielbild steigt die Schulter zum Hals hin höher an, als der Körper sie gibt: 11 mm am Halsansatz (Setzung, D1767). Alle Lagen gehen gemeinsam, die Haut darunter ist verdeckt.
  if (eigen) {
    const hub = p => { const d = Math.abs(p.x - MITTE); return .010 * stufe(.045, .078, d) * (1 - stufe(.092, .165, d)) * (1 - stufe(.045, .10, Math.abs(p.z - TIEFE - .02))) * stufe(1.45, 1.51, p.y); };
    for (const i of new Set(Object.keys(bahnen).filter(n => /^(weste-|hemd-(vorderteil|passe|ruecken))/.test(n)).flatMap(n => bahnen[n]))) P[i].y += hub(P[i]);
    for (const p of naht) p.y += hub(p);
  }
  // Die Hemdkante steckt 6 mm hoch im Steg, 1,5 mm dahinter. Kante an Kante blieb ein Hautstreifen offen.
  for (const i of nahtrand) {
    const p = P[i]; let d = Infinity, a0 = 1, t0 = 0;
    for (let a = 1; a < 27; a++) { strecke.set(naht[a - 1], naht[a]); const t = strecke.closestPointToPointParameter(p, true); strecke.at(t, nah); const e = nah.distanceTo(p); if (e < d) { d = e; a0 = a; t0 = t; } }
    const unten = naht[a0 - 1].clone().lerp(naht[a0], t0), auf = umbruch[a0 - 1].clone().lerp(umbruch[a0], t0).sub(unten), n = auf.length(), innen = v().set(MITTE - unten.x, 0, TIEFE - unten.z).normalize();
    p.copy(unten).addScaledVector(auf, Math.min(.006, n * .4) / n).addScaledVector(innen, .0015);
  }
  // Nach dem Vereinfachen stachen einzelne Hemddreiecke durch die Weste. Rund um die Körperachse 2 mm dahinter zurücknehmen.
  if (eigen) {
    const weste = new MeshBVH(new T.BufferGeometry().setFromPoints(P).setIndex(Object.keys(bahnen).filter(n => /^weste-(vorderteil|ruecken|seite)/.test(n)).flatMap(n => bahnen[n])));
    const I = Object.keys(bahnen).filter(n => /^hemd-(vorderteil|ruecken|passe)/.test(n)).flatMap(n => bahnen[n]), schluessel = i => P[i].toArray().map(x => Math.round(x * 1e5)).join('/');
    const gleich = new Map(); for (const i of new Set(I)) { const k = schluessel(i); if (!gleich.has(k)) gleich.set(k, []); gleich.get(k).push(i); }
    const gruppe = new Map(); for (const g of gleich.values()) for (const i of g) gruppe.set(i, g);
    for (let lauf = 0; lauf < 6; lauf++) {
      const hub = new Map();
      for (let k = 0; k < I.length; k += 3) for (const [a, b, c] of [[1, 0, 0], [0, 1, 0], [0, 0, 1], [.5, .5, 0], [0, .5, .5], [.5, 0, .5], [.34, .33, .33]]) {
        const e = [I[k], I[k + 1], I[k + 2]], p = v().addScaledVector(P[e[0]], a).addScaledVector(P[e[1]], b).addScaledVector(P[e[2]], c); if (p.y > 1.56 || Math.abs(p.x) > .22) continue;
        // Um die Körpermitte, oben um einen Punkt auf Höhe der Achsel: So trifft der Strahl auch die Schulter von innen.
        const kern = v().set(MITTE + T.MathUtils.clamp(p.x - MITTE, -.07, .07) * stufe(1.36, 1.46, p.y), Math.min(p.y, 1.42), .03), aus = p.clone().sub(kern), r = aus.length(); aus.divideScalar(r);
        const tiefe = weste.raycast(new T.Ray(kern, aus), T.DoubleSide).map(h => h.distance).filter(d => d > r - .012 && d < r + .002); if (!tiefe.length) continue;
        const d = r - Math.min(...tiefe) + .002; for (const [i, w] of [[e[0], a], [e[1], b], [e[2], c]]) if (w) for (const m of gruppe.get(i)) if (d > (hub.get(m)?.d ?? 0)) hub.set(m, { d, aus });
      }
      if (!hub.size) break;
      for (const [i, { d, aus }] of hub) { P[i].addScaledVector(aus, -d); bewegt.add(i); }
    }
  }
  // 4. Blatt: vom Umbruch auf Weste und Hemd fallend.
  const unterlage = Object.keys(bahnen).filter(n => /^weste-(?!.*knoepfe)/.test(n) || /^hemd-(vorderteil|ruecken|passe)/.test(n)).flatMap(n => bahnen[n]);
  const baum = new MeshBVH(new T.BufferGeometry().setFromPoints(P).setIndex(unterlage));
  const radial = p => v().set(p.x - MITTE, 0, p.z - TIEFE).normalize();
  /** Auf der Schulter fast senkrecht, vorn und im Nacken schräg nach außen: Schräg angehoben rutschte der Saum dort 23 mm über die Westenkante. */
  const hoch = p => { const r = radial(p), s = r.x * r.x; return r.multiplyScalar(.7 - .6 * s).setY(.7).normalize(); };
  /** Hebt einen Punkt längs einer festen Richtung (nach außen und oben) über den Stoff. Der nächste Punkt als Maß riss den Saum auf der Schulter auf. */
  function heraus(p, luft) {
    const auf = hoch(p), t = baum.raycastFirst(new T.Ray(p.clone().addScaledVector(auf, .09), auf.clone().negate()), T.DoubleSide, 0, .09 + luft);
    return t ? p.copy(t.point).addScaledVector(auf, luft) : p;
  }
  const saum = umbruch.map((ab, a) => {
    const n = vornan(a); if (n < BLATT) return null;
    const hier = SAUM.find(([m]) => m === n), s = Math.sign(ab.x - MITTE);
    if (hier) { const [, w0, y0, z] = hier, y = y0 && eigen ? y0 - .0165 : y0, w = w0 * (eigen ? T.MathUtils.lerp(.93, .85, stufe(9, 15, n)) : 1), x = MITTE + s * w, t = baum.raycastFirst(y ? new T.Ray(v().set(x, y, -1), v().set(0, 0, 1)) : new T.Ray(v().set(x, 2, z), v().set(0, -1, 0)), T.DoubleSide); if (t) return heraus(t.point.clone(), .004); }
    // Im Nacken deckt das Blatt die Ansatznaht um 16 mm.
    return heraus(naht[a].clone().addScaledVector(radial(ab), .014).setY(naht[a].y - (eigen ? .026 : .016)), .004);
  });
  for (let lauf = 0; lauf < 3; lauf++) { const b = saum.map(p => p?.clone()); for (let a = 1; a < 26; a++) if (b[a - 1] && b[a] && b[a + 1]) saum[a].lerp(b[a - 1].clone().add(b[a + 1]).multiplyScalar(.5), .5); }
  // Am eigenen Körper seitlich enger gelegt: Der Bruch stand im Umriss 6 mm weiter ab als im Zielbild (D1767).
  const gitter = umbruch.map((ab, a) => {
    const n = vornan(a), auf = ab.clone().sub(naht[a]).normalize(), aus = radial(ab).projectOnPlane(auf).normalize(), r = T.MathUtils.lerp(.0011, eigen ? 0.0022 : .0032, stufe(6, 12, n)), reihe = [naht[a]];
    for (let j = 0; j <= 4; j++) { const w = Math.PI * j / 4; reihe.push(ab.clone().addScaledVector(aus, r * (1 - Math.cos(w))).addScaledVector(auf, r * Math.sin(w))); }
    const bruch = reihe.at(-1);
    if (!saum[a]) reihe.push(...[.2, .4, .6, .8, 1].map(f => bruch.clone().addScaledVector(auf, -.0025 * f)));
    else { const luft = radial(ab).multiplyScalar(.7).add(v().set(0, .45, n < 18 ? -.5 : 0)).normalize(); reihe.push(...[.12, .32, .55, .78, 1].map(f => heraus(bruch.clone().lerp(saum[a], f).addScaledVector(luft, (eigen ? T.MathUtils.lerp(.0105, .0045, stufe(9, 15, n)) : .008) * Math.sin(Math.PI * f ** .7) + (eigen ? WELLE * Math.sin(a * 1.15 + 2.2 * f) * f * (1 - .5 * f) * stufe(8, 12, n) : 0)), eigen && n < 15 ? .0035 + .003 * f : .0035))); }
    return reihe;
  });

  // Vorderkante leicht nach unten gebogen, Spitze rund statt als scharfes Dreieck.
  if (eigen) for (const a of [0, 1].map(k => umbruch.findIndex((_, i) => vornan(i) === BLATT && (i > 13) === !!k))) {
    const g = gitter[a], b = gitter[a < 13 ? a + 1 : a - 1], spitze = g[10].clone();
    for (let j = 6; j < 10; j++) g[j].y -= .005 * Math.sin(Math.PI * (j - 5) / 5);
    g[10].lerp(g[8], .22).lerp(b[10], .14); g[9].lerp(spitze, .12);
    for (let j = 6; j < 11; j++) heraus(g[j], .0045);
  }
  // Auf der Schulter geht das Blatt von der Weste auf das Hemd über. Ohne Ausgleich längs des Kragens stand dort eine Ecke ab.
  for (let lauf = 0; lauf < 2; lauf++) { const b = gitter.map(r => r.map(p => p.clone())); for (let a = 1; a < 26; a++) if (vornan(a) >= 15) for (let j = 6; j < 11; j++) heraus(gitter[a][j].lerp(b[a - 1][j].clone().add(b[a + 1][j]).multiplyScalar(.5), .5 * (j - 5) / 5), .003); }
  // Zwischen zwei Marken liegen bis 35 mm: auch dort über dem Stoff bleiben, sonst sticht der Besatz der Weste durch.
  for (let lauf = 0; lauf < 12; lauf++) {
    let tief = 0; const hub = gitter.map(r => r.map(() => 0));
    for (let a = 0; a < 26; a++) for (let j = 5; j < 10; j++) if (saum[a] && saum[a + 1]) for (const s of [0, .25, .5, .75, 1]) for (const t of [0, .33, .67, 1]) {
      const e = [[a, j, (1 - s) * (1 - t)], [a + 1, j, s * (1 - t)], [a, j + 1, (1 - s) * t], [a + 1, j + 1, s * t]], p = e.reduce((q, [x, y, w]) => q.addScaledVector(gitter[x][y], w), v());
      const h = heraus(p.clone(), eigen && vornan(a) < 15 ? .0045 : .0025).sub(p), d = h.dot(hoch(p)); if (d <= .0002) continue;
      tief = Math.max(tief, d); for (const [x, y, w] of e) if (w > .2 && y > 5) hub[x][y] = Math.max(hub[x][y], h.length());
    }
    // Im Nacken bleibt das Blatt außerdem 4 mm außerhalb des eigenen Stegs.
    for (let a = 0; a < 27; a++) if (saum[a] && vornan(a) >= 15) for (let j = 6; j < 11; j++) { const p = gitter[a][j], u = gitter[a][5], q = naht[a]; if (p.y < q.y - .004) continue; const t = T.MathUtils.clamp((u.y - p.y) / Math.max(.001, u.y - q.y), 0, 1), r = T.MathUtils.lerp(Math.hypot(u.x - MITTE, u.z - TIEFE), Math.hypot(q.x - MITTE, q.z - TIEFE), t) + .004 * Math.min(1, 2 * t), ist = Math.hypot(p.x - MITTE, p.z - TIEFE); if (ist < r - .0002) { p.addScaledVector(radial(p), r - ist); tief = Math.max(tief, .001); } }
    if (!tief) break;
    // Kein Ruck an einer einzelnen Marke: Der Hub verteilt sich längs des Kragens.
    for (let r = 0; r < 2; r++) { const b = hub.map(x => [...x]); for (let a = 1; a < 26; a++) for (let j = 6; j < 11; j++) hub[a][j] = Math.max(b[a][j], .6 * Math.max(b[a - 1][j], b[a + 1][j])); }
    gitter.forEach((r, a) => r.forEach((p, j) => { if (hub[a][j]) p.addScaledVector(hoch(p), .7 * hub[a][j]); }));
  }
  // Die Leiste reicht im Bild bis in die Spitze des V, darauf der erste Knopf 17 mm darunter. Vorher klaffte hier ein Spalt mit Haut.
  const vorn = new MeshBVH(new T.BufferGeometry().setFromPoints(P).setIndex(unterlage.concat(bahnen['hemd-besatz-uebertritt-und-manschettenkanten']))), davor = (x, y) => vorn.raycastFirst(new T.Ray(v().set(x, y, -.4), v().set(0, 0, 1)), T.DoubleSide)?.point.z ?? Infinity;
  const leiste = ids('hemd-leistenansatz'), knopf = [...kragenknopf]; assert.equal(leiste.length, 10, 'Leistenansatz'); assert(knopf.length > 20, 'Kragenknopf');
  const oben = (naht[0].y + naht[26].y) / 2 + .003, unterst = ids('hemd-besatz-uebertritt-und-manschettenkanten').filter(i => Math.abs(P[i].x) < .05 && P[i].z < 0 && P[i].y < 1.425 && P[i].y > 1.395);
  const ux = unterst.map(i => P[i].x), links0 = Math.max(...ux), rechts0 = Math.min(...ux), ox = eigen ? (links0 + rechts0) / 2 : (naht[0].x + naht[26].x) / 2;
  // Die fünf Reihen aus dem Netz lesen, zwei Dreiecke je Feld. Nach der Höhe sortiert vertauschten sich nach dem Vereinfachen zwei Ecken und die Spitze klappte um.
  const streifen = bahnen['hemd-leistenansatz'], felder4 = [0, 1, 2, 3].map(k => new Set(streifen.slice(6 * k, 6 * k + 6))), teilt = (a, b) => [...a].filter(i => b.has(i)), ohne = (a, b) => [...a].filter(i => !b.has(i));
  const reihen = [ohne(felder4[0], felder4[1]), teilt(felder4[0], felder4[1]), teilt(felder4[1], felder4[2]), teilt(felder4[2], felder4[3]), ohne(felder4[3], felder4[2])]; assert(reihen.every(r => r.length === 2), 'Leistenansatz ohne fünf Reihen');
  if (zeichen(reihen[0][0])[1] < zeichen(reihen[4][0])[1]) reihen.reverse();
  const zug = [], umkehren = [], anfang = eigen ? oben - .048 : 1.412;
  for (let r = 0; r < 5; r++) {
    // Die letzte Reihe füllt den Schlitz zwischen den beiden Kragenenden.
    const t = Math.min(1, r / 3), y = r < 4 ? T.MathUtils.lerp(anfang, oben, t) : oben + (eigen ? .004 : .015), halb = r < 4 ? (eigen ? (links0 - rechts0) / 2 : .012) : .008, paar = reihen[r];
    const xs = [T.MathUtils.lerp(links0, ox + halb, t), T.MathUtils.lerp(rechts0, ox - halb, t)]; let z = Math.min(...[0, .25, .5, .75, 1].map(f => davor(T.MathUtils.lerp(xs[0], xs[1], f), y))) - .0012;
    if (r === 4) z = zug[3][1] + .003;
    if (r === 0) z += .0008; // Das untere Ende taucht hinter die alte Leiste, sonst stand es als aufgesetzter Lappen davor.
    zug.push([y, z]);
    paar.forEach((i, k) => { P[i].set(xs[k], y, z); N[i].set(0, .25, -1).normalize(); faden.setElement(i, [k * .024, 1 - (y - anfang)]);
      // Leinen wie das übrige Hemd, mit dem Kennwert des Kragens stand hier ein helleres Rechteck.
      farbe.setElement(i, [.50591, .43287, .34157, ...farbe.getElement(i, []).slice(3)]); });
  }
  { const n = [...Array(8)].map((_, k) => new T.Triangle(...streifen.slice(3 * k, 3 * k + 3).map(i => P[i])).getNormal(v()).z); assert(n.every(z => z * n[0] > 0), `Leistenansatz klappt um: ${n.map(z => z.toFixed(2))}`); }
  const L = bahnen['hemd-leistenansatz']; if (new T.Triangle(P[L[0]], P[L[1]], P[L[2]]).getNormal(v()).z > 0) umkehren.push('hemd-leistenansatz');
  // Das Vorderteil liegt hinter der Leiste, sonst stechen seine Falten durch.
  for (const i of new Set(Object.keys(bahnen).filter(n => /^hemd-vorderteil/.test(n)).flatMap(ids))) { const p = P[i]; if (Math.abs(p.x - ox) < .026 && p.y > anfang - .008 && p.y < zug[4][0] + .004 && p.z < 0) p.z = Math.max(p.z, kurve(zug, p.y) + .0040); }
  // Gleiches gilt für die ganze Knopfleiste, deren Stoff nach dem Vereinfachen stellenweise davor lag.
  if (eigen) {
    const vorne = new MeshBVH(new T.BufferGeometry().setFromPoints(P).setIndex(bahnen['hemd-besatz-uebertritt-und-manschettenkanten'].concat(bahnen['hemd-leistenansatz'])));
    for (const i of new Set(Object.keys(bahnen).filter(n => /^hemd-vorderteil/.test(n)).flatMap(ids))) {
      const p = P[i]; if (p.z > 0 || Math.abs(p.x - ox) > .05) continue;
      for (const d of [0, -.006, .006]) { const h = vorne.raycastFirst(new T.Ray(v().set(p.x + d, p.y, -.6), v().set(0, 0, 1)), T.DoubleSide); if (h && h.point.z > p.z - .003 && h.point.z < p.z + .03) p.z = h.point.z + .003; }
    }
  }
  // Das zerdrückte Ende der alten Leiste verschwindet unter dem neuen Ansatz.
  if (eigen) for (const i of ids('hemd-besatz-uebertritt-und-manschettenkanten')) { const p = P[i]; if (p.z < 0 && Math.abs(p.x - ox) < .04 && p.y > anfang + .003) { p.y = anfang + .003; p.x = T.MathUtils.clamp(p.x, rechts0 + .001, links0 - .001); p.z = kurve(zug, p.y) + .002; } }
  // Und umgekehrt: Wo das grobe Vorderteil trotzdem davor steht, rückt die Leiste samt Knöpfen vor.
  if (eigen) {
    const stoff = new MeshBVH(new T.BufferGeometry().setFromPoints(P).setIndex(Object.keys(bahnen).filter(n => /^hemd-vorderteil/.test(n)).flatMap(n => bahnen[n])));
    const band = [...new Set([...ids('hemd-besatz-uebertritt-und-manschettenkanten'), ...ids('hemd-besatz-knoepfe'), ...leiste])].filter(i => P[i].z < 0 && Math.abs(P[i].x - ox) < .03 && !starr.has(i)), ort = band.map(i => P[i].clone());
    const not = ort.map(p => Math.max(0, ...[-.012, -.004, .004, .012].flatMap(d => [-.012, -.006, 0, .006, .012].map(h => [d, h])).map(([d, h]) => stoff.raycastFirst(new T.Ray(v().set(ox + d, p.y + h, -.6), v().set(0, 0, 1)), T.DoubleSide)).filter(Boolean).map(h => p.z - h.point.z + .0015).filter(d => d < .02)));
    band.forEach((i, k) => { let w = 0; ort.forEach((q, m) => { const d = Math.hypot(q.x - ort[k].x, q.y - ort[k].y); if (d < .03) w = Math.max(w, not[m] * (1 - stufe(.014, .030, d))); }); P[i].z -= w; });
  }
  const sitz = v().set(ox, oben - .017, 0), lage = knopf.reduce((q, i) => q.add(P[i]), v()).divideScalar(knopf.length), achse = knopf.reduce((q, i) => q.add(N[i]), v());
  // Dünnste Richtung der Scheibe nach vorn drehen.
  let duenn = Infinity, flach = v().set(0, 0, -1); for (let a = 0; a < 6000; a++) { const h = 1 - a / 6000, w = a * 2.39996, q = v().set(Math.sqrt(1 - h * h) * Math.cos(w), Math.sqrt(1 - h * h) * Math.sin(w), -h), d = knopf.map(i => P[i].clone().sub(lage).dot(q)), b = Math.max(...d) - Math.min(...d); if (b < duenn) { duenn = b; flach = q; } }
  if (achse.dot(flach) < 0 && achse.length() > 1) flach.negate();
  const steigung = (kurve(zug, sitz.y + .008) - kurve(zug, sitz.y - .008)) / .016, dreh = new T.Quaternion().setFromUnitVectors(flach, v().set(0, steigung, -1).normalize()); sitz.z = kurve(zug, sitz.y) - duenn / 2 - .0016;
  if (eigen) sitz.copy(gitter[21][7]).lerp(gitter[21][8], .5).addScaledVector(radial(gitter[21][7]), -.004);
  for (const i of knopf) { P[i].sub(lage).applyQuaternion(dreh).add(sitz); N[i].applyQuaternion(dreh); }
  if (eigen) {
    // Der Knopf darunter sitzt wie im Bild 19 mm unter der Spitze des V, starr verschoben.
    const vorne = new MeshBVH(new T.BufferGeometry().setFromPoints(P).setIndex([...bahnen['hemd-besatz-uebertritt-und-manschettenkanten'], ...bahnen['hemd-leistenansatz'], ...Object.keys(bahnen).filter(n => /^hemd-vorderteil/.test(n)).flatMap(n => bahnen[n])]));
    const p = v().set(ox, oben - .019, 0), mitte = zweiter.reduce((q, i) => q.add(P[i]), v()).divideScalar(zweiter.length), dicke = Math.max(...zweiter.map(i => P[i].z - mitte.z)), probe = [-.005, 0, .005];
    p.z = Math.min(...probe.flatMap(x => probe.map(y => vorne.raycastFirst(new T.Ray(v().set(p.x + x, p.y + y, -.6), v().set(0, 0, 1)), T.DoubleSide)?.point.z ?? Infinity))) - .7 * dicke; for (const i of zweiter) P[i].add(p).sub(mitte);
  }
  // 5. Zurückschreiben: Orte, Normalen, Fadenlauf und Abstand zur Kante für die Steppnaht.
  const lauf = [0]; for (let a = 1; a < 27; a++) lauf.push(lauf.at(-1) + gitter[a][0].distanceTo(gitter[a - 1][0]) * .5 + gitter[a][10].distanceTo(gitter[a - 1][10]) * .5);
  const zuRand = kante => { const k = kante.slice(1).map((p, i) => new T.Line3(kante[i], p)); return p => Math.min(...k.map(l => p.distanceTo(l.closestPointToPoint(p, true, v())))); };
  const links = zuRand(gitter[0]), rechts = zuRand(gitter[26]), unten = zuRand(gitter.map(r => r[10])), kanten = new Set(ids('hemd-kragen-kante'));
  const normale = (a, j) => { const q = gitter[Math.min(a + 1, 26)][j].clone().sub(gitter[Math.max(a - 1, 0)][j]), h = gitter[a][Math.min(j + 1, 10)].clone().sub(gitter[a][Math.max(j - 1, 0)]), n = v().crossVectors(h, q).normalize(); return j >= 1 && j <= 5 ? n.copy(gitter[a][j]).sub(gitter[a][1].clone().lerp(gitter[a][5], .5)).normalize() : n; };
  for (const i of alle) {
    const [a, j] = platz.get(i), n = normale(a, j), g = gitter[a], w = [0]; for (let k = 1; k < 11; k++) w.push(w.at(-1) + g[k].distanceTo(g[k - 1]));
    P[i].copy(g[j]).addScaledVector(n, seite.get(i) * (eigen ? .0013 : DICKE));
    faden.setElement(i, [lauf[a], 1 - (w[10] - w[j])]);
    if (kanten.has(i) && !flaeche.includes(i)) continue;
    N[i].copy(n).multiplyScalar(seite.get(i));
    farbe.setElement(i, [.51, .01 + Math.min(links(g[j]), rechts(g[j])), .01 + unten(g[j]), ...farbe.getElement(i, []).slice(3)]);
  }
  // Das obere Ende der offenen Westenkante stach durch das Blatt. Wo das Blatt darüber liegt, geht die Weste 5 mm dahinter.
  if (eigen) {
    const blatt = new MeshBVH(new T.BufferGeometry().setFromPoints(P).setIndex(bahnen['hemd-kragen']));
    const kante = ids('weste-umschlag').filter(i => P[i].z < 0 && P[i].y > 1.4).map(i => P[i].clone());
    for (const i of new Set(Object.keys(bahnen).filter(n => /^weste-(?!besatz)/.test(n)).flatMap(ids))) {
      const p = P[i]; if (p.z > 0 || p.y < 1.4 || !kante.some(q => Math.hypot(q.x - p.x, q.y - p.y) < .006)) continue; let tief = -Infinity;
      for (const dx of [-.004, 0, .004]) for (const dy of [-.004, 0, .006]) { const h = blatt.raycastFirst(new T.Ray(v().set(p.x + dx, p.y + dy, -.6), v().set(0, 0, 1)), T.DoubleSide); if (h && h.point.z > p.z - .003 && h.point.z < p.z + .03) tief = Math.max(tief, h.point.z); }
      if (tief > -Infinity) p.z = tief + .005;
    }
  }
  const I = bahnen['hemd-kragen-kante']; for (let k = 0; k < I.length; k += 3) { const n = new T.Triangle(P[I[k]], P[I[k + 1]], P[I[k + 2]]).getNormal(v()); for (const i of [I[k], I[k + 1], I[k + 2]]) N[i].copy(n); }
  // Verschobene Hemdecken bekommen die Normale der neuen Fläche, über Bildnähte hinweg gleich. Die alte gibt kein Vorzeichen vor, sonst standen Nachbarn gegeneinander und wurden schwarz. Der unter dem Kragen zurückgelegte Rand zählt nicht mit.
  const ort = p => p.toArray().map(x => Math.round(x * 1e4)).join('/'), summe = new Map();
  for (const n of hemd.filter(n => /vorderteil|passe|ruecken/.test(n))) for (let k = 0; k < bahnen[n].length; k += 3) { const e = bahnen[n].slice(k, k + 3), t = new T.Triangle(...e.map(i => P[i])), q = t.getNormal(v()).multiplyScalar(t.getArea()); if (eigen && /vorderteil/.test(n) && q.z > 0 && P[e[0]].z < -.03) continue; for (const i of e) { const o = ort(P[i]); if (!summe.has(o)) summe.set(o, v()); summe.get(o).add(q); } }
  for (const i of bewegt) { const n = summe.get(ort(P[i])); if (n) N[i].copy(n).normalize(); }
  return { umkehren, leiste, knopf, zweiter, gitter, umbruch: umbruch.map(p => p.y), naht };
}
