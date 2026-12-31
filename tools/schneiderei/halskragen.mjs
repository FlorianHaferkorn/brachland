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
/** So weit rückt die Ansatznaht auf den Umbruch zu: Im Bild ist vom Steg nur ein Streifen von 14 mm zu sehen. */
const ANSATZ = [[0, 0], [2, .3], [4, .5], [6, .52], [9, .4], [12, .2], [15, .05], [18, 0], [36, 0]];
/** Saum des Blatts: Marke, Abstand zur Halsmitte, Höhe (vorn) oder Tiefe (ab der Schulter). Spitze 0,56 neben und 0,32 unter dem Kinn. */
const SAUM = [[9, .119, 1.492], [12, .113, , -.036], [15, .105, , -.014], [18, .100, , .008], [21, .096, , .030], [24, .089, , .054]];

export function halskragen({ P, N, bahnen, faden, farbe, haut }) {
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
    const n = vornan(a), y = kurve(UMBRUCH, n), w = Math.atan2(p.x - MITTE, TIEFE - p.z), r0 = Math.hypot(p.x - MITTE, p.z - TIEFE);
    const h = [-.006, 0, .006].map(d => hautweite(w, y + d)).filter(x => x !== null), eng = (h.length ? Math.max(...h) : r0 - .012) + .0055;
    const r = T.MathUtils.lerp(r0 - .008, eng, stufe(0, 9, n));
    return v().set(MITTE + r * Math.sin(w), y, TIEFE - r * Math.cos(w));
  });
  for (let lauf = 0; lauf < 4; lauf++) { const b = umbruch.map(p => p.clone()); for (let a = 1; a < 26; a++) { const m = b[a - 1].clone().add(b[a + 1]).multiplyScalar(.5); umbruch[a].x += .5 * (m.x - b[a].x); umbruch[a].z += .5 * (m.z - b[a].z); } }
  naht.forEach((p, a) => p.lerp(umbruch[a], kurve(ANSATZ, vornan(a))));

  // 3. Das Hemd folgt der Naht, auslaufend über 80 mm.
  const weg = naht.map((p, a) => p.clone().sub(alt[a][0])), hemd = Object.keys(bahnen).filter(n => /^hemd-(vorderteil|passe|ruecken|besatz-uebertritt|besatz-knoepfe|leistenansatz)/.test(n));
  const strecke = new T.Line3(), nah = v(), bewegt = new Set();
  const kragenknopf = new Set(ids('hemd-besatz-knoepfe').filter(i => P[i].y > 1.44)); // bleibt starr
  for (const i of new Set(hemd.flatMap(ids))) {
    const p = P[i]; if (kragenknopf.has(i) || p.y < 1.37 || Math.abs(p.x) > .19) continue;
    let d = Infinity; const w = v();
    for (let a = 1; a < 27; a++) { strecke.set(alt[a - 1][0], alt[a][0]); const t = strecke.closestPointToPointParameter(p, true); strecke.at(t, nah); const e = nah.distanceTo(p); if (e < d) { d = e; w.copy(weg[a - 1]).lerp(weg[a], t); } }
    const f = 1 - stufe(.002, .080, d); if (f <= 0) continue;
    p.addScaledVector(w, f); if (w.length() * f > .0005) bewegt.add(i);
  }
  // Die Westenschulter trägt ihr Gewicht auf dem Hemd. Vom Förster umgepasst stand sie neben dem Hals 8 bis 20 mm hohl, im Bild als schwarzes Loch.
  {
    const teile = Object.keys(bahnen).filter(n => /^weste-/.test(n)), weste = [...new Set(teile.flatMap(n => bahnen[n]))].filter(i => P[i].y > 1.38 && Math.abs(P[i].x - MITTE) < .2);
    const boden = new MeshBVH(new T.BufferGeometry().setFromPoints(P).setIndex(Object.keys(bahnen).filter(n => /^hemd-(vorderteil|passe|ruecken)/.test(n)).flatMap(n => bahnen[n])));
    const luft = weste.map(i => { const t = boden.raycastFirst(new T.Ray(v().set(P[i].x, 1.7, P[i].z), v().set(0, -1, 0)), T.DoubleSide); return t && P[i].y - t.point.y < .03 ? P[i].y - t.point.y : NaN; });
    // Alle Lagen einer Stelle gehen gemeinsam: kleinste Luft im Umkreis von 14 mm, danach über 30 mm geglättet.
    const kleinste = weste.map(i => Math.min(...weste.map((k, m) => Number.isFinite(luft[m]) && Math.hypot(P[i].x - P[k].x, P[i].z - P[k].z) < .014 ? luft[m] : Infinity)));
    const weg = weste.map(i => { let a = 0, b = 0; weste.forEach((k, m) => { if (!Number.isFinite(kleinste[m])) return; const w = Math.exp(-(((P[i].x - P[k].x) ** 2 + (P[i].z - P[k].z) ** 2) / .015 ** 2)); a += w * Math.max(0, kleinste[m] - .004); b += w; }); return b > 1e-6 ? a / b * stufe(1.40, 1.46, P[i].y) : 0; });
    weste.forEach((i, m) => { P[i].y -= weg[m]; });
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
    if (hier) { const [, w, y, z] = hier, x = MITTE + s * w, t = baum.raycastFirst(y ? new T.Ray(v().set(x, y, -1), v().set(0, 0, 1)) : new T.Ray(v().set(x, 2, z), v().set(0, -1, 0)), T.DoubleSide); if (t) return heraus(t.point.clone(), .004); }
    // Im Nacken deckt das Blatt die Ansatznaht um 16 mm.
    return heraus(naht[a].clone().addScaledVector(radial(ab), .014).setY(naht[a].y - .016), .004);
  });
  for (let lauf = 0; lauf < 3; lauf++) { const b = saum.map(p => p?.clone()); for (let a = 1; a < 26; a++) if (b[a - 1] && b[a] && b[a + 1]) saum[a].lerp(b[a - 1].clone().add(b[a + 1]).multiplyScalar(.5), .5); }
  const gitter = umbruch.map((ab, a) => {
    const n = vornan(a), auf = ab.clone().sub(naht[a]).normalize(), aus = radial(ab).projectOnPlane(auf).normalize(), r = T.MathUtils.lerp(.0011, .0032, stufe(6, 12, n)), reihe = [naht[a]];
    for (let j = 0; j <= 4; j++) { const w = Math.PI * j / 4; reihe.push(ab.clone().addScaledVector(aus, r * (1 - Math.cos(w))).addScaledVector(auf, r * Math.sin(w))); }
    const bruch = reihe.at(-1);
    if (!saum[a]) reihe.push(...[.2, .4, .6, .8, 1].map(f => bruch.clone().addScaledVector(auf, -.0025 * f)));
    else { const luft = radial(ab).multiplyScalar(.7).add(v().set(0, .45, n < 18 ? -.5 : 0)).normalize(); reihe.push(...[.12, .32, .55, .78, 1].map(f => heraus(bruch.clone().lerp(saum[a], f).addScaledVector(luft, .008 * Math.sin(Math.PI * f ** .7)), .0035))); }
    return reihe;
  });

  // Auf der Schulter geht das Blatt von der Weste auf das Hemd über. Ohne Ausgleich längs des Kragens stand dort eine Ecke ab.
  for (let lauf = 0; lauf < 2; lauf++) { const b = gitter.map(r => r.map(p => p.clone())); for (let a = 1; a < 26; a++) if (vornan(a) >= 15) for (let j = 6; j < 11; j++) heraus(gitter[a][j].lerp(b[a - 1][j].clone().add(b[a + 1][j]).multiplyScalar(.5), .5 * (j - 5) / 5), .003); }
  // Zwischen zwei Marken liegen bis 35 mm: auch dort über dem Stoff bleiben, sonst sticht der Besatz der Weste durch.
  for (let lauf = 0; lauf < 12; lauf++) {
    let tief = 0; const hub = gitter.map(r => r.map(() => 0));
    for (let a = 0; a < 26; a++) for (let j = 5; j < 10; j++) if (saum[a] && saum[a + 1]) for (const s of [0, .25, .5, .75, 1]) for (const t of [0, .33, .67, 1]) {
      const e = [[a, j, (1 - s) * (1 - t)], [a + 1, j, s * (1 - t)], [a, j + 1, (1 - s) * t], [a + 1, j + 1, s * t]], p = e.reduce((q, [x, y, w]) => q.addScaledVector(gitter[x][y], w), v());
      const h = heraus(p.clone(), .0025).sub(p), d = h.dot(hoch(p)); if (d <= .0002) continue;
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
  const ux = unterst.map(i => P[i].x), links0 = Math.max(...ux), rechts0 = Math.min(...ux), ox = (naht[0].x + naht[26].x) / 2;
  const hoehen = [...leiste].sort((a, b) => zeichen(b)[1] - zeichen(a)[1]);
  const zug = [], umkehren = [];
  for (let r = 0; r < 5; r++) {
    // Die letzte Reihe füllt den Schlitz zwischen den beiden Kragenenden.
    const t = Math.min(1, r / 3), y = r < 4 ? T.MathUtils.lerp(1.412, oben, t) : oben + .015, halb = r < 4 ? .012 : .008, paar = hoehen.slice(2 * r, 2 * r + 2).sort((a, b) => zeichen(a)[0] - zeichen(b)[0]);
    const xs = [T.MathUtils.lerp(links0, ox + halb, t), T.MathUtils.lerp(rechts0, ox - halb, t)]; let z = Math.min(...[0, .25, .5, .75, 1].map(f => davor(T.MathUtils.lerp(xs[0], xs[1], f), y))) - .0012;
    if (r === 4) z = zug[3][1] + .003;
    if (r === 0) z += .0008; // Das untere Ende taucht hinter die alte Leiste, sonst stand es als aufgesetzter Lappen davor.
    zug.push([y, z]);
    paar.forEach((i, k) => { P[i].set(xs[k], y, z); N[i].set(0, .25, -1).normalize(); faden.setElement(i, [k * .024, 1 - (y - 1.412)]);
      // Werkstoff wie der Kragen, fern der Steppnaht: Im Atlas ist die Verdeckung hier schwarz gebacken.
      farbe.setElement(i, [.51, .10, .10, ...farbe.getElement(i, []).slice(3)]); });
  }
  const L = bahnen['hemd-leistenansatz']; if (new T.Triangle(P[L[0]], P[L[1]], P[L[2]]).getNormal(v()).z > 0) umkehren.push('hemd-leistenansatz');
  // Das Vorderteil liegt hinter der Leiste, sonst stechen seine Falten durch.
  for (const i of new Set(Object.keys(bahnen).filter(n => /^hemd-vorderteil/.test(n)).flatMap(ids))) { const p = P[i]; if (Math.abs(p.x - ox) < .026 && p.y > 1.404 && p.y < zug[4][0] + .004 && p.z < 0) p.z = Math.max(p.z, kurve(zug, p.y) + .0040); }
  const sitz = v().set(ox, oben - .017, 0), lage = knopf.reduce((q, i) => q.add(P[i]), v()).divideScalar(knopf.length), achse = knopf.reduce((q, i) => q.add(N[i]), v());
  // Dünnste Richtung der Scheibe nach vorn drehen.
  let duenn = Infinity, flach = v().set(0, 0, -1); for (let a = 0; a < 6000; a++) { const h = 1 - a / 6000, w = a * 2.39996, q = v().set(Math.sqrt(1 - h * h) * Math.cos(w), Math.sqrt(1 - h * h) * Math.sin(w), -h), d = knopf.map(i => P[i].clone().sub(lage).dot(q)), b = Math.max(...d) - Math.min(...d); if (b < duenn) { duenn = b; flach = q; } }
  if (achse.dot(flach) < 0 && achse.length() > 1) flach.negate();
  const steigung = (kurve(zug, sitz.y + .008) - kurve(zug, sitz.y - .008)) / .016, dreh = new T.Quaternion().setFromUnitVectors(flach, v().set(0, steigung, -1).normalize()); sitz.z = kurve(zug, sitz.y) - duenn / 2 - .0016;
  for (const i of knopf) { P[i].sub(lage).applyQuaternion(dreh).add(sitz); N[i].applyQuaternion(dreh); }
  // 5. Zurückschreiben: Orte, Normalen, Fadenlauf und Abstand zur Kante für die Steppnaht.
  const lauf = [0]; for (let a = 1; a < 27; a++) lauf.push(lauf.at(-1) + gitter[a][0].distanceTo(gitter[a - 1][0]) * .5 + gitter[a][10].distanceTo(gitter[a - 1][10]) * .5);
  const zuRand = kante => { const k = kante.slice(1).map((p, i) => new T.Line3(kante[i], p)); return p => Math.min(...k.map(l => p.distanceTo(l.closestPointToPoint(p, true, v())))); };
  const links = zuRand(gitter[0]), rechts = zuRand(gitter[26]), unten = zuRand(gitter.map(r => r[10])), kanten = new Set(ids('hemd-kragen-kante'));
  const normale = (a, j) => { const q = gitter[Math.min(a + 1, 26)][j].clone().sub(gitter[Math.max(a - 1, 0)][j]), h = gitter[a][Math.min(j + 1, 10)].clone().sub(gitter[a][Math.max(j - 1, 0)]), n = v().crossVectors(h, q).normalize(); return j >= 1 && j <= 5 ? n.copy(gitter[a][j]).sub(gitter[a][1].clone().lerp(gitter[a][5], .5)).normalize() : n; };
  for (const i of alle) {
    const [a, j] = platz.get(i), n = normale(a, j), g = gitter[a], w = [0]; for (let k = 1; k < 11; k++) w.push(w.at(-1) + g[k].distanceTo(g[k - 1]));
    P[i].copy(g[j]).addScaledVector(n, seite.get(i) * DICKE);
    faden.setElement(i, [lauf[a], 1 - (w[10] - w[j])]);
    if (kanten.has(i) && !flaeche.includes(i)) continue;
    N[i].copy(n).multiplyScalar(seite.get(i));
    farbe.setElement(i, [.51, .01 + Math.min(links(g[j]), rechts(g[j])), .01 + unten(g[j]), ...farbe.getElement(i, []).slice(3)]);
  }
  const I = bahnen['hemd-kragen-kante']; for (let k = 0; k < I.length; k += 3) { const n = new T.Triangle(P[I[k]], P[I[k + 1]], P[I[k + 2]]).getNormal(v()); for (const i of [I[k], I[k + 1], I[k + 2]]) N[i].copy(n); }
  // Verschobene Hemdecken bekommen die Normale der neuen Fläche, über Bildnähte hinweg gleich.
  const ort = p => p.toArray().map(x => Math.round(x * 1e4)).join('/'), summe = new Map();
  for (const n of hemd.filter(n => /vorderteil|passe|ruecken/.test(n))) for (let k = 0; k < bahnen[n].length; k += 3) { const e = bahnen[n].slice(k, k + 3), t = new T.Triangle(...e.map(i => P[i])), q = t.getNormal(v()).multiplyScalar(t.getArea()); for (const i of e) { const o = ort(P[i]); if (!summe.has(o)) summe.set(o, v()); summe.get(o).add(q); } }
  for (const i of bewegt) { const n = summe.get(ort(P[i])); if (n) N[i].copy(n).normalize().multiplyScalar(n.dot(N[i]) < 0 ? -1 : 1); }
  return { umkehren, leiste, knopf, gitter, umbruch: umbruch.map(p => p.y), naht };
}
