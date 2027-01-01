/**
 * BRACHLAND — Der tote Flussvater zerbricht im Durchlass (D1813)
 *
 * Solange er lebt und stirbt, ist er ein Netz mit Gelenken. Danach hält kein Pilz mehr den Leib: Er wird in der Haltung des Todes in feste Stücke zerlegt. Der Vorderleib bleibt auf dem
 * Ufer liegen; was im Wehr steckt und dahinter liegt, rutscht erst ruckweise, bricht beim Durchbruch und wird vom Wasser ins Tal gerissen. Die Schnittflächen sind geschlossen (`innen`).
 * Strömung: Zum Loch hin zieht das Wasser wie zu einem Abfluss (Menge / Halbzylinder), dahinter läuft es mit rund 7 m/s an und wird im Tal langsamer.
 */
import { BufferAttribute, BufferGeometry, Group, Mesh, Quaternion, Vector3, type Material, type Object3D, type SkinnedMesh } from 'three';
import { PHYSIK } from '../engine/physik.js';
import { BRUCH, zerfallsbeginn } from './welslang.js';

/** Schnitte in Metern ab dem Maul und in wie viele Keile jeder Abschnitt zerfällt. Der erste ist der Vorderleib. */
export const SCHNITTE = [[BRUCH.stelle, 1], [16.5, 2], [19, 3], [21.3, 3], [23.7, 3], [27, 2], [31, 2], [99, 1]] as const;
/** So viele Sekunden nach dem Durchbruch löst sich der Abschnitt: zuerst, was im Loch steckt. */
const LOEST = [Infinity, 1.1, .3, 0, .05, .28, .5, .8];
/** Weg des Wassers unterhalb, im Raum des Modells: Mitte [x, z] des Bachbetts, abgelesen am Höhenfeld. */
export const BETT: readonly (readonly [number, number])[] = [[-20, 0], [0, 0], [5, 2.6], [9, 3], [13, 2.4], [17, .2], [21, -2.4], [26, -3.4], [31, -4.6], [40, -6.6], [52, -8.4]];
/** Rucke, in denen der Leib vor dem Durchbruch talwärts rutscht: [Sekunde nach dem Fallen, Meter]. */
export const RUCKE = [[19.3, .10], [21.4, .16], [23.6, .22], [25.5, .30], [26.6, .34]] as const;

const glatt = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const saat = (i: number, k: number) => { const x = Math.sin((i + 1) * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); };
export const bettmitte = (x: number): number => { let i = 0; while (i < BETT.length - 2 && BETT[i + 1][0] < x) i++; const [a, b] = [BETT[i], BETT[i + 1]], t = Math.min(1, Math.max(0, (x - a[0]) / (b[0] - a[0]))); return a[1] + (b[1] - a[1]) * t; };
export const rutscht = (t: number): number => RUCKE.reduce((s, [ab, weit]) => s + weit * glatt(ab, ab + .35, t), 0);

/** Zu welchem Stück die Stelle gehört: `s` Meter ab dem Maul, `w` Winkel um den Leib. Bruchkanten laufen nie gerade. */
export function stueckbei(s: number, w: number): number {
  const q = s + .30 * Math.sin(w * 3 + 1.3) + .16 * Math.sin(w * 7 + s) + .09 * Math.sin(w * 13 + 2 * s); let nr = 0;
  for (let i = 0; i < SCHNITTE.length; i++) { const [bis, keile] = SCHNITTE[i]; if (q < bis || i === SCHNITTE.length - 1) { const a = (w + Math.PI + i * 1.1 + .22 * Math.sin(s * 3.1) + .12 * Math.sin(s * 7.7)) / (2 * Math.PI); return nr + Math.floor((a - Math.floor(a)) * keile); } nr += keile; }
  return nr;
}
export const STUECKE = SCHNITTE.reduce((n, [, k]) => n + k, 0);
export const abschnitt = (nr: number): number => { let i = 0; while (nr >= SCHNITTE[i][1]) nr -= SCHNITTE[i++][1]; return i; };

interface Teil { netz: Mesh; quelle: SkinnedMesh; ecken: Uint32Array; fertig: number; /** Kanten der Bruchfläche als Paare in `ecken`. */ rand: number[] }
export interface Bruchstueck { nr: number; abschnitt: number; gruppe: Group; teile: Teil[]; mitte: Vector3; weg: Vector3; tempo: Vector3; achse: Vector3; dreht: number; dreh: Quaternion; radius: number; frei: number }

/** Zerlegt die Netze einmal beim Laden: welches Dreieck zu welchem Stück gehört und wo die Bruchkanten laufen. Die Haltung kommt erst später dazu (`uebernimm`). */
export function zerlege(netze: readonly { quelle: SkinnedMesh; stoff: Material; /** Die Haut bricht quer durch, Eingewachsenes bleibt ganz. */ bricht: boolean }[], vorn: number): Bruchstueck[] {
  const stuecke = Array.from({ length: STUECKE }, (_, nr): Bruchstueck => { const g = new Group(); g.name = `Bruchstück ${nr}`; return { nr, abschnitt: abschnitt(nr), gruppe: g, teile: [], mitte: new Vector3(), weg: new Vector3(), tempo: new Vector3(), achse: new Vector3(saat(nr, 1) - .5, .5 * (saat(nr, 2) - .5), 1).normalize().multiplyScalar(-1), dreht: 0, dreh: new Quaternion(), radius: 1, frei: BRUCH.bricht + LOEST[abschnitt(nr)] + .25 * saat(nr, 3) }; });
  for (const { quelle, stoff, bricht } of netze) {
    const g = quelle.geometry, P = g.getAttribute('position'), I = g.index!, n = I.count / 3, zu = new Uint8Array(n);
    // Gleiche Orte sind an Nähten der Karte doppelt vorhanden; für Nachbarn zählt der Ort.
    const orte = new Map<string, number>(), eins = new Uint32Array(P.count); for (let i = 0; i < P.count; i++) { const k = `${Math.round(P.getX(i) * 2e3)},${Math.round(P.getY(i) * 2e3)},${Math.round(P.getZ(i) * 2e3)}`; let e = orte.get(k); if (e === undefined) orte.set(k, e = i); eins[i] = e; }
    if (bricht) for (let t = 0; t < n; t++) { const [a, b, c] = [0, 1, 2].map(k => I.getX(t * 3 + k)), z = (P.getZ(a) + P.getZ(b) + P.getZ(c)) / 3, x = (P.getX(a) + P.getX(b) + P.getX(c)) / 3, y = (P.getY(a) + P.getY(b) + P.getY(c)) / 3; zu[t] = stueckbei(z + vorn, Math.atan2(x, y)); }
    else {
      const wurzel = Uint32Array.from(eins), finde = (i: number) => { while (wurzel[i] !== i) i = wurzel[i] = wurzel[wurzel[i]]; return i; };
      for (let t = 0; t < n; t++) { const a = finde(eins[I.getX(t * 3)]); for (const k of [1, 2]) wurzel[finde(eins[I.getX(t * 3 + k)])] = a; }
      const summe = new Map<number, number[]>(); for (let i = 0; i < P.count; i++) { const w = finde(eins[i]), s = summe.get(w) ?? [0, 0, 0, 0]; s[0] += P.getX(i); s[1] += P.getY(i); s[2] += P.getZ(i); s[3]++; summe.set(w, s); }
      for (let t = 0; t < n; t++) { const [x, y, z, m] = summe.get(finde(eins[I.getX(t * 3)]))!; zu[t] = stueckbei(z / m + vorn, Math.atan2(x / m, y / m)); }
    }
    const kante = new Map<number, number>(), schluessel = (a: number, b: number) => eins[a] * P.count + eins[b];
    if (bricht) for (let t = 0; t < n; t++) for (let k = 0; k < 3; k++) kante.set(schluessel(I.getX(t * 3 + k), I.getX(t * 3 + (k + 1) % 3)), zu[t]);
    for (const st of stuecke) {
      const neu = new Map<number, number>(), index: number[] = [], rand: number[] = [], e = (i: number) => { let q = neu.get(i); if (q === undefined) neu.set(i, q = neu.size); return q; };
      for (let t = 0; t < n; t++) if (zu[t] === st.nr) for (let k = 0; k < 3; k++) { const a = I.getX(t * 3 + k), b = I.getX(t * 3 + (k + 1) % 3); index.push(e(a)); if (bricht) { const nachbar = kante.get(schluessel(b, a)); if (nachbar !== undefined && nachbar !== st.nr) rand.push(e(a), e(b)); } }
      if (!index.length) continue;
      const ecken = Uint32Array.from(neu.keys()), m = ecken.length, neuG = new BufferGeometry(), leib = new Float32Array(m * 4);
      for (const name of ['color', 'uv']) { const q = g.getAttribute(name); if (!q) continue; const w = q.itemSize, f = new Float32Array(m * w); for (let i = 0; i < m; i++) for (let k = 0; k < w; k++) f[i * w + k] = q.getComponent(ecken[i], k); neuG.setAttribute(name, new BufferAttribute(f, w)); }
      for (let i = 0; i < m; i++) { const z = P.getZ(ecken[i]); leib.set([P.getX(ecken[i]), P.getY(ecken[i]), z, st.abschnitt ? st.frei + 2.6 + saat(st.nr, 4) : zerfallsbeginn(z + vorn)], i * 4); }
      neuG.setAttribute('position', new BufferAttribute(new Float32Array(m * 3), 3)); neuG.setAttribute('normal', new BufferAttribute(new Float32Array(m * 3), 3)); neuG.setAttribute('leib', new BufferAttribute(leib, 4)); neuG.setAttribute('innen', new BufferAttribute(new Float32Array(m), 1)); neuG.setIndex(index);
      const netz = new Mesh(neuG, stoff); netz.castShadow = netz.receiveShadow = true; netz.renderOrder = -600; netz.name = `${quelle.name} ${st.nr}`; st.gruppe.add(netz); st.teile.push({ netz, quelle, ecken, fertig: 0, rand });
    }
  }
  return stuecke;
}

const a = new Vector3(), b = new Vector3();
/** Überträgt die Haltung des Todes auf die Stücke, höchstens `menge` Ecken je Bild; `true`, wenn alles übernommen ist. Gerechnet im Raum von `wurzel`. */
export function uebernimm(stuecke: readonly Bruchstueck[], wurzel: Object3D, menge: number): boolean {
  const um = wurzel.matrixWorld.clone().invert();
  for (const st of stuecke) for (const T of st.teile) {
    if (T.fertig >= T.ecken.length) continue;
    const P = T.netz.geometry.getAttribute('position') as BufferAttribute, N = T.netz.geometry.getAttribute('normal') as BufferAttribute, q = T.quelle, QP = q.geometry.getAttribute('position'), QN = q.geometry.getAttribute('normal'), m = um.clone().multiply(q.matrixWorld);
    for (; T.fertig < T.ecken.length && menge > 0; T.fertig++, menge--) { const e = T.ecken[T.fertig]; a.fromBufferAttribute(QP, e); b.fromBufferAttribute(QN, e).multiplyScalar(.01).add(a); q.applyBoneTransform(e, a); q.applyBoneTransform(e, b); a.applyMatrix4(m); b.applyMatrix4(m).sub(a).normalize(); P.setXYZ(T.fertig, a.x, a.y, a.z); N.setXYZ(T.fertig, b.x, b.y, b.z); }
    if (T.fertig < T.ecken.length) return false; if (menge <= 0) return false;
  }
  glaetteKanten(stuecke);
  // Die Keile eines Abschnitts laufen auf dieselbe Leibesachse zu: So sind sie dick und keine Schalen.
  const achsen = SCHNITTE.map((_, i) => { const m = new Vector3(); let n = 0; for (const st of stuecke) if (st.abschnitt === i && st.teile[0]) { const P = st.teile[0].netz.geometry.getAttribute('position'); for (let k = 0; k < P.count; k++) m.add(a.fromBufferAttribute(P, k)); n += P.count; } return m.divideScalar(Math.max(1, n)); });
  for (const st of stuecke) schliesse(st, achsen[st.abschnitt]); return true;
}

const stelle = (P: { getX(i: number): number; getY(i: number): number; getZ(i: number): number }, i: number) => `${Math.round(P.getX(i) * 1e3)},${Math.round(P.getY(i) * 1e3)},${Math.round(P.getZ(i) * 1e3)}`;
/** Die Bruchkanten laufen entlang der Dreiecke, also im Zickzack. Beide Seiten werden gemeinsam geglättet, damit zwischen ihnen kein Spalt entsteht. */
function glaetteKanten(stuecke: readonly Bruchstueck[]) {
  const punkte = new Map<string, { p: Vector3; bei: Set<string>; wer: [BufferAttribute, number][] }>(), fassen = (P: BufferAttribute, i: number) => { const k = stelle(P, i); let e = punkte.get(k); if (!e) punkte.set(k, e = { p: new Vector3().fromBufferAttribute(P, i), bei: new Set(), wer: [] }); return [k, e] as const; };
  for (const st of stuecke) for (const T of st.teile) { if (!T.rand.length) continue; const P = T.netz.geometry.getAttribute('position') as BufferAttribute; for (let k = 0; k < T.rand.length; k += 2) { const [ka, ea] = fassen(P, T.rand[k]), [kb, eb] = fassen(P, T.rand[k + 1]); ea.bei.add(kb); eb.bei.add(ka); } for (let i = 0; i < P.count; i++) punkte.get(stelle(P, i))?.wer.push([P, i]); }
  for (let n = 0; n < 4; n++) { const neu = [...punkte.values()].map(e => { const m = new Vector3(); for (const k of e.bei) m.add(punkte.get(k)!.p); return m.divideScalar(e.bei.size).lerp(e.p, .5); }); let i = 0; for (const e of punkte.values()) e.p.copy(neu[i++]); }
  for (const e of punkte.values()) for (const [P, i] of e.wer) P.setXYZ(i, e.p.x, e.p.y, e.p.z);
}
/** Ordnet die Randkanten eines Stücks zu geschlossenen Zügen. */
function kantenzuege(T: Teil): number[][] {
  const P = T.netz.geometry.getAttribute('position'), von = new Map<string, number[]>(), R = T.rand, frei = new Set<number>(), zuege: number[][] = [];
  for (let k = 0; k < R.length; k += 2) { const s = stelle(P, R[k]); (von.get(s) ?? von.set(s, []).get(s)!).push(k); frei.add(k); }
  for (const start of frei) { const zug: number[] = []; let k: number | undefined = start, ende = 0; while (k !== undefined) { frei.delete(k); zug.push(R[k]); ende = R[k + 1]; k = von.get(stelle(P, R[k + 1]))?.find(q => frei.has(q)); } if (stelle(P, ende) !== stelle(P, zug[0])) zug.push(ende); /* An einer Flosse oder am Kragen hört die Haut auf; dort schliesst eine Sehne. */ if (zug.length > 2) zuege.push(zug); }
  return zuege;
}

/** Nur die `k` tiefsten Schwingungen eines geschlossenen Zugs. Blosses Mitteln liess jede Zacke als Falte bis zur Mitte laufen, das sah nach Papier aus. */
function teiltoene(zug: readonly Vector3[], k: number, aus: Vector3[]) {
  const n = zug.length, c = new Vector3(), d = new Vector3(), m = new Vector3(); for (const p of zug) m.add(p); m.divideScalar(n); for (const p of aus) p.copy(m);
  for (let h = 1; h <= k; h++) { c.set(0, 0, 0); d.set(0, 0, 0); for (let i = 0; i < n; i++) { const w = 2 * Math.PI * h * i / n; c.addScaledVector(zug[i], 2 / n * Math.cos(w)); d.addScaledVector(zug[i], 2 / n * Math.sin(w)); } for (let i = 0; i < n; i++) { const w = 2 * Math.PI * h * i / n; aus[i].addScaledVector(c, Math.cos(w)).addScaledVector(d, Math.sin(w)); } }
}
/** Setzt den Ursprung jedes Stücks und schliesst seine Bruchfläche: von jedem Rand in Ringen zur Mitte, knollig und uneben. */
function schliesse(st: Bruchstueck, achse: Vector3) {
  const haut = st.teile.find(t => t.rand.length); let zahl = 0, tief = Infinity; st.mitte.set(0, 0, 0);
  for (const T of st.teile) { const P = T.netz.geometry.getAttribute('position'); for (let i = 0; i < P.count; i++) { st.mitte.add(a.fromBufferAttribute(P, i)); tief = Math.min(tief, a.y); } zahl += P.count; }
  st.mitte.divideScalar(Math.max(1, zahl)); if (!st.abschnitt) st.mitte.y = tief;
  if (haut) {
    const g = haut.netz.geometry, P = g.getAttribute('position'), L = g.getAttribute('leib'), m = P.count, ort: number[] = [], bind: number[] = [], von: number[] = [], index: number[] = [];
    for (const zug of kantenzuege(haut)) {
      const n = zug.length, rund = zug.map(i => new Vector3().fromBufferAttribute(P, i)), innen = zug.map(i => new Vector3().fromBufferAttribute(L, i)), kern = new Vector3(), kernL = new Vector3(); for (let i = 0; i < n; i++) { kern.add(rund[i]); kernL.add(innen[i]); } kern.divideScalar(n); kernL.divideScalar(n);
      // Die grosse Bruchfläche des Vorderleibs wölbt sich in den Leib.
      if (!st.abschnitt && n > 12) kern.lerp(st.mitte.clone().setY(kern.y), .10); else if (st.abschnitt && n > 20) kern.lerp(achse, .85);
      const ringe = n > 12 ? 6 : 2, ab = m + von.length, reihe = rund.map(p => p.clone());
      for (let r = 0; r < ringe; r++) { const t = r / ringe;
        // Nach innen verliert sich die Zackung des Rands; dafür kommen Knollen und Fasern des Fleischs dazu.
        if (r && n > 12) teiltoene(rund, [0, 7, 4, 3, 2, 1][r], reihe);
        for (let i = 0; i < n; i++) { b.copy(reihe[i]).lerp(kern, t); if (r) { const h = Math.sin(b.x * 3.1 + b.y * 2.3) * Math.sin(b.y * 3.7 - b.z * 2.9) * .55 + Math.sin(b.x * 7.7 - b.z * 6.1) * Math.sin(b.y * 8.3 + 1.7) * .30 + (saat(i, r) - .5) * .22, w = Math.min(.24, reihe[i].distanceTo(kern) * .16) * h; b.x += w; b.y += .5 * w; b.z -= .6 * w; } ort.push(b.x, b.y, b.z); a.copy(innen[i]).lerp(kernL, t); bind.push(a.x, a.y, a.z); von.push(zug[i]); }
        if (r) for (let i = 0; i < n; i++) { const j = (i + 1) % n, p = ab + (r - 1) * n; index.push(p + j, p + i, p + n + i, p + j, p + n + i, p + n + j); } }
      const mitte = m + von.length; ort.push(kern.x, kern.y, kern.z); bind.push(kernL.x, kernL.y, kernL.z); von.push(zug[0]); for (let i = 0; i < n; i++) index.push(ab + (ringe - 1) * n + (i + 1) % n, ab + (ringe - 1) * n + i, mitte);
    }
    const deckel = new BufferGeometry(), alle = new Float32Array((m + von.length) * 3); alle.set(P.array as Float32Array); alle.set(ort, m * 3); deckel.setAttribute('position', new BufferAttribute(alle, 3)); deckel.setIndex(index); deckel.computeVertexNormals();
    const N = deckel.getAttribute('normal').array as Float32Array; N.set(g.getAttribute('normal').array as Float32Array, 0);
    for (const name of ['color', 'uv', 'leib', 'innen']) { const q = g.getAttribute(name); if (!q) continue; const w = q.itemSize, f = new Float32Array((m + von.length) * w); f.set(q.array as Float32Array); von.forEach((i, j) => { for (let k = 0; k < w; k++) f[(m + j) * w + k] = name === 'innen' ? 1 : name === 'leib' && k < 3 ? bind[j * 3 + k] : q.getComponent(i, k); }); g.setAttribute(name, new BufferAttribute(f, w)); }
    g.setAttribute('position', new BufferAttribute(alle, 3)); g.setAttribute('normal', new BufferAttribute(N, 3)); g.setIndex([...Array.from(g.index!.array), ...index]);
  }
  let r = 0; for (const T of st.teile) { const g = T.netz.geometry; g.translate(-st.mitte.x, -st.mitte.y, -st.mitte.z); for (const n of ['position', 'normal']) g.getAttribute(n).needsUpdate = true; g.computeBoundingSphere(); r = Math.max(r, g.boundingSphere!.radius); }
  st.radius = r; setze(st);
}
const setze = (st: Bruchstueck) => { st.gruppe.position.copy(st.mitte).add(st.weg); st.gruppe.quaternion.copy(st.dreh); };

/** Tempo des Wassers im Raum des Modells, wenn durch das Loch `menge` m³/s gehen. */
export function stroemung(x: number, z: number, menge: number, aus: Vector3): Vector3 {
  if (x < 0) { const r = Math.max(1.4, Math.hypot(x, z)), v = Math.min(7, menge / (Math.PI * r * 3.4)); return aus.set(-x / r * v, 0, -z / r * v); }
  const v = 7 * Math.min(1, menge / 45) / (1 + Math.max(0, x - 6) / 22), dz = bettmitte(x + 4) - z, l = Math.hypot(4, dz); return aus.set(4 / l * v, 0, dz / l * v);
}
const u = new Vector3(), q = new Quaternion();
/** Bewegt die Stücke um `dt`; `t` Sekunden nach dem Fallen, `menge` m³/s im mittleren Feld, `boden` und `pegel` (Seespiegel) als Höhe im Raum des Modells. */
export function treibeStuecke(stuecke: readonly Bruchstueck[], dt: number, t: number, menge: number, boden: (x: number, z: number) => number, pegel: number): void {
  for (const st of stuecke) {
    if (!st.abschnitt) { st.weg.y = -Math.min(.3, -.5 * pegel); setze(st); continue; }
    if (t < st.frei) { // Vor dem Durchbruch: Rucke talwärts, jedes Stück ein wenig anders, so gehen Risse auf.
      const w = rutscht(t), eigen = .55 + .75 * saat(st.nr, 5), seit = (saat(st.nr, 6) - .5) * .25; st.weg.set(w * eigen * (st.abschnitt === 1 ? .35 : 1), -.12 * w * eigen, w * seit); st.dreh.setFromAxisAngle(st.achse, .09 * w * eigen); st.tempo.set(.6, 0, 0); setze(st); continue;
    }
    const x = st.mitte.x + st.weg.x, y = st.mitte.y + st.weg.y, z = st.mitte.z + st.weg.z, halb = Math.min(1, st.radius * .45), grund = boden(x, z), spiegel = x < 0 ? pegel : grund + 1.5 * Math.exp(-x / 30) + .5;
    stroemung(x, z + (saat(st.nr, 7) - .5) * 1.4 * Math.min(1, Math.max(0, x) / 6), menge, u); const nass = y - halb < spiegel, zieht = 1 - Math.exp(-dt * (nass ? 2.6 : .15));
    st.tempo.x += (u.x - st.tempo.x) * zieht; st.tempo.z += (u.z - st.tempo.z) * zieht;
    // Auftrieb: Er ist kaum leichter als Wasser und schwimmt tief.
    if (nass) st.tempo.y += ((spiegel - .75 * halb - y) * 3.2 - st.tempo.y) * (1 - Math.exp(-dt * 3)); else st.tempo.y -= PHYSIK.schwerkraft * dt;
    st.weg.addScaledVector(st.tempo, dt); const unten = boden(st.mitte.x + st.weg.x, st.mitte.z + st.weg.z) + halb - st.mitte.y; if (st.weg.y < unten && x > .6) { st.weg.y = unten; st.tempo.y = Math.max(0, st.tempo.y); }
    // Es überschlägt sich, solange das Wasser schneller ist als sein Halt am Grund.
    const soll = Math.min(2.4, Math.hypot(st.tempo.x, st.tempo.z) / Math.max(1, st.radius) * (.35 + .5 * saat(st.nr, 8))); st.dreht += (soll - st.dreht) * (1 - Math.exp(-dt * 2)); st.dreh.premultiply(q.setFromAxisAngle(st.achse, st.dreht * dt)); setze(st);
  }
}
