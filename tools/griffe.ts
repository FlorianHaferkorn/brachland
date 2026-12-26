/**
 * BRACHLAND — Fingerhaltung je Figur und Waffe (D1327): npx tsx tools/griffe.ts [figur] [waffe]
 * Schliesst die Hand wie eine wirkliche: Der Stiel liegt im Handteller am Fingeransatz an, dann beugt sich jedes Glied vom Ansatz zur
 * Spitze, bis seine Haut den Stiel berührt; zuletzt legt sich der Daumen gegenüber um den Stiel. Gerechnet an der Haut der Figurdatei
 * (Ecken, Kantenmitten, Flächenmitten), nicht an gedachten Fingerstärken. Schreibt `src/kampf/griffe.json`; gesetzt wird in `griff.ts`.
 */
import { writeFileSync } from 'node:fs';
import { NodeIO, type Node } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import * as T from 'three';
import { WAFFE_AN_HELD_HAND } from '../src/kampf/waffenhand.js';

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
await MeshoptDecoder.ready;
/** Halbe Stärke des Griffs an der Hand, Meter: quer zur Schneide und längs dazu (gemessen an den Modellen in `fein/`). `links`: zweite Hand. */
export const STAERKE: Record<string, { rechts: [number, number]; links?: [number, number] }> = {
  klinge: { rechts: [.015, .015] }, gatterblatt: { rechts: [.0165, .011] },
  axt: { rechts: [.015, .011], links: [.018, .014] }, einsatzaxt: { rechts: [.0165, .0135], links: [.0165, .0135] },
  speer: { rechts: [.019, .019], links: [.0185, .0185] }, jagdspiess: { rechts: [.017, .017], links: [.0165, .0165] },
};
/** Dateien unter `public/figuren/held`; der Name ist zugleich der Schlüssel in `griffe.json` (D1348). `w-bauer` zuerst, an ihr misst sich das Richten. */
const FIGUREN = ['w-bauer', 'w-waldlaeufer', 'w-waldlaeufer-fein', 'm-waldlaeufer', 'm-waldlaeufer-fein', 'm-bauer'];
/** Diese Modelle sind auf ihr Skelett gebaut (`koerperwechsel.mjs`): Knochen und Hautknick liegen höchstens 1,1 cm auseinander, wie bei der Frau. */
const PASST = (f: string) => f[0] === 'w' || f.endsWith('-fein');
const FINGER = ['index', 'middle', 'ring', 'pinky'] as const;
/** Höchste Beugung der drei Fingergelenke, Grad (Grundgelenk 90, Mittelgelenk 105, Endgelenk 70). */
const GRENZE = [90, 105, 70];
const TIEF = .0008, GRAD = Math.PI / 180;

interface Punkt { b: number[]; w: number[]; o: T.Vector3[]; haupt: string }
async function ladeHand(datei: string, s: 'l' | 'r') {
  const d = await io.read(`public/figuren/held/${datei}.glb`), hand = d.getRoot().listNodes().find(n => n.getName() === `hand_${s}`)!;
  const namen: string[] = [], eltern: number[] = [], lage: T.Matrix4[] = [], ruhe: T.Quaternion[] = [], ort: T.Vector3[] = [];
  const sammle = (n: Node, e: number) => {
    const i = namen.length; namen.push(n.getName()); eltern.push(e); lage.push(new T.Matrix4());
    ruhe.push(new T.Quaternion().fromArray(n.getRotation())); ort.push(new T.Vector3().fromArray(n.getTranslation()));
    for (const c of n.listChildren()) sammle(c, i);
  };
  sammle(hand, -1); ruhe[0].identity(); ort[0].set(0, 0, 0);
  const punkte: Punkt[] = [];
  for (const n of d.getRoot().listNodes()) {
    const m = n.getMesh(), sk = n.getSkin(); if (!m || !sk) continue;
    const J = sk.listJoints(), I = J.map((_, i) => new T.Matrix4().fromArray(sk.getInverseBindMatrices()!.getElement(i, [])));
    for (const p of m.listPrimitives()) {
      const a = p.getAttribute('POSITION')!, ji = p.getAttribute('JOINTS_0'), wi = p.getAttribute('WEIGHTS_0'), ix = p.getIndices()!.getArray()!;
      if (!ji || !wi) continue;
      const gew = (i: number) => { const j = ji.getElement(i, []), w = wi.getElement(i, []), r = new Map<number, number>(); j.forEach((k, q) => { if (w[q] > 0) r.set(k, (r.get(k) ?? 0) + w[q]); }); return r; };
      const inHand = (i: number) => [...gew(i)].every(([k]) => namen.includes(J[k].getName()));
      const mische = (is: number[]) => {
        const v = new T.Vector3(), g = new Map<number, number>();
        for (const i of is) { v.add(new T.Vector3().fromArray(a.getElement(i, [])).multiplyScalar(1 / is.length)); for (const [k, w] of gew(i)) g.set(k, (g.get(k) ?? 0) + w / is.length); }
        const sum = [...g.values()].reduce((x, y) => x + y, 0), e = [...g].map(([k, w]) => ({ k, w: w / sum })), h = e.reduce((x, y) => (y.w > x.w ? y : x));
        punkte.push({ b: e.map(q => namen.indexOf(J[q.k].getName())), w: e.map(q => q.w), o: e.map(q => v.clone().applyMatrix4(I[q.k])), haupt: J[h.k].getName() });
      };
      const ok = new Set<number>(); for (let i = 0; i < a.getCount(); i++) if (inHand(i)) ok.add(i);
      for (const i of ok) mische([i]);
      for (let i = 0; i < ix.length; i += 3) { const t = [ix[i], ix[i + 1], ix[i + 2]]; if (!t.every(q => ok.has(q))) continue; mische(t); mische([t[0], t[1]]); mische([t[1], t[2]]); mische([t[2], t[0]]); }
    }
  }
  const q = ruhe.map(r => r.clone());
  /**
   * Gelenkstellen aus der Haut: Mitte der Punkte, die sich zwei Glieder teilen, im Raum der Hand. Die Männerkleidung hängt an einem fremden
   * Skelett (`heldbau.py` `binde`): Ihre Fingerknochen liegen 3 cm vor den Knöcheln, jede Beugung dreht um den falschen Punkt.
   */
  const ringe = () => namen.map((n, i) => { if (!/_0[123]_/.test(n)) return null; const m = new T.Vector3(); let k = 0; for (const p of punkte) { const a = p.b.indexOf(i), b = p.b.indexOf(eltern[i]); if (a < 0 || b < 0 || p.w[a] < .2 || p.w[b] < .2) continue; haut(p, _v); m.add(_v); k++; } return k ? m.multiplyScalar(1 / k) : null; });
  /** Setzt die Gelenke um: `neu` sind Stellen im Raum der Hand (Ruhelage); die Haut bleibt dabei, wo sie ist. */
  const richte = (neu: (T.Vector3 | null)[]) => {
    const alt = lage.map(m => m.clone());
    for (let i = 1; i < namen.length; i++) { const v = neu[i]; if (v) ort[i].copy(v).applyMatrix4(lage[eltern[i]].clone().invert()); rechne(); }
    for (const p of punkte) p.o = p.o.map((o, j) => o.clone().applyMatrix4(alt[p.b[j]]).applyMatrix4(lage[p.b[j]].clone().invert()));
  };
  const rechne = () => { for (let i = 0; i < namen.length; i++) { lage[i].compose(ort[i], q[i], new T.Vector3(1, 1, 1)); if (eltern[i] >= 0) lage[i].premultiply(lage[eltern[i]]); } };
  const haut = (p: Punkt, v: T.Vector3) => { v.set(0, 0, 0); for (let i = 0; i < p.b.length; i++) v.addScaledVector(_t.copy(p.o[i]).applyMatrix4(lage[p.b[i]]), p.w[i]); return v; };
  const wo = (n: string) => new T.Vector3().setFromMatrixPosition(lage[namen.indexOf(n)]);
  rechne();
  return { namen, ruhe, q, punkte, rechne, haut, wo, s, ringe, richte, ort };
}
const _t = new T.Vector3(), _v = new T.Vector3(), X = new T.Vector3(1, 0, 0), Z = new T.Vector3(0, 0, 1), Y = new T.Vector3(0, 1, 0);
type Hand = Awaited<ReturnType<typeof ladeHand>>;
const beuge = (h: Hand, n: string, x: number, z = 0, y = 0) => { const i = h.namen.indexOf(n); h.q[i].copy(h.ruhe[i]); if (z) h.q[i].multiply(new T.Quaternion().setFromAxisAngle(Z, z * GRAD)); h.q[i].multiply(new T.Quaternion().setFromAxisAngle(X, x * GRAD)); if (y) h.q[i].multiply(new T.Quaternion().setFromAxisAngle(Y, y * GRAD)); };
/** Achsen der Hand: Fingerrichtung, Handteller (wohin sich die Finger beugen), Zeigefingerseite. */
function achsen(h: Hand) {
  const F = h.wo(`middle_01_${h.s}`).normalize(), i = h.wo(`index_01_${h.s}`).sub(h.wo(`pinky_01_${h.s}`)); i.addScaledVector(F, -i.dot(F)).normalize();
  const P = new T.Vector3().crossVectors(F, i).normalize(), a = h.wo(`middle_03_${h.s}`); beuge(h, `middle_01_${h.s}`, 20); h.rechne();
  if (h.wo(`middle_03_${h.s}`).sub(a).dot(P) < 0) P.negate(); beuge(h, `middle_01_${h.s}`, 0); h.rechne();
  return { F, P, I: i };
}

function schliesse(h: Hand, [rx, rz]: [number, number], vorn: T.Vector3, quer: T.Vector3) {
  const { s } = h; for (let i = 1; i < h.namen.length; i++) h.q[i].copy(h.ruhe[i]); h.rechne();
  const { F, P } = achsen(h), tief3 = new T.Vector3().crossVectors(vorn, quer).normalize(), c = new T.Vector3();
  /** Abstand der Haut zum Stiel, Meter (negativ = steckt darin). */
  const ab = (v: T.Vector3) => { _t.subVectors(v, c); const x = _t.dot(quer), z = _t.dot(tief3), k = Math.hypot(x / rx, z / rz); return k < 1e-6 ? -rx : Math.hypot(x, z) * (1 - 1 / k); };
  const nah = (f: (p: Punkt) => boolean) => { let m = 9; for (const p of h.punkte) if (f(p)) { h.haut(p, _v); m = Math.min(m, ab(_v)); } return m; };
  // 1. Stiel an den Handteller: 9 mm hinter dem Fingeransatz, bis die Haut anliegt.
  const ansatz = h.wo(`middle_01_${s}`), teller = h.punkte.filter(p => p.haupt === `hand_${s}` || /^(index|middle|ring|pinky)_01/.test(p.haupt));
  const pn = P.clone().addScaledVector(vorn, -P.dot(vorn)).normalize();
  for (let u = .06; u > 0; u -= .0005) { c.copy(ansatz).addScaledVector(F, -.009).addScaledVector(pn, u); let m = 9; for (const p of teller) { h.haut(p, _v); if (_v.dot(F) > ansatz.dot(F) - .004) continue; m = Math.min(m, ab(_v)); } if (m < .0005) break; }
  // 2. Finger: Glied für Glied bis zur Berührung.
  const winkel: Record<string, number[]> = {};
  for (const f of FINGER) {
    /** Schliesst den Finger; `nach`: um so viel Grad bleibt das Grundgelenk hinter der Berührung zurück. Rückgabe: Winkel und Restabstand. */
    const beugeFinger = (nach: number) => {
      const w3: number[] = []; let rest = 0;
      for (let g = 1; g <= 3; g++) { beuge(h, `${f}_0${g}_${s}`, 0); } h.rechne();
      for (let g = 1; g <= 3; g++) {
        const n = `${f}_0${g}_${s}`, eigen = (p: Punkt) => p.haupt === n || (g === 3 && p.haupt.startsWith(`${f}_04`)); let w = 0;
        for (; w < GRENZE[g - 1]; w += 1) { beuge(h, n, w); h.rechne(); if (nah(eigen) < -TIEF && w > (g === 1 ? 25 : 14)) { w -= 1; break; } }
        if (g === 1) w -= nach;
        beuge(h, n, w); h.rechne(); w3.push(Math.round(w)); rest += Math.abs(nah(eigen)) * (g === 1 ? .5 : 1);
      }
      return { w3, rest };
    };
    // Der kürzere kleine Finger käme sonst mit dem Mittelglied zu früh an und bliebe offen.
    let gut = 0, wenig = 9; for (let nach = 0; nach <= 30; nach += 3) { const { rest } = beugeFinger(nach); if (rest + nach * .00005 < wenig) { wenig = rest + nach * .00005; gut = nach; } }
    winkel[f] = beugeFinger(gut).w3;
  }
  // 3. Daumen: legt sich dem Handteller gegenüber um den Stiel, auf oder neben die Finger, ohne in ihnen zu stecken.
  const fingerhaut = h.punkte.filter(p => /^(index|middle)_0[234]/.test(p.haupt)).map(p => h.haut(p, new T.Vector3()));
  const glieder = h.punkte.filter(p => p.haupt.startsWith('thumb_0') && !p.haupt.startsWith('thumb_01'));
  const mitteF = fingerhaut.reduce((a, v) => a.add(v), new T.Vector3()).multiplyScalar(1 / fingerhaut.length);
  const kosten = (p: number[]) => {
    beuge(h, `thumb_01_${s}`, p[0], p[1], p[2]); beuge(h, `thumb_02_${s}`, p[3]); beuge(h, `thumb_03_${s}`, p[4]); h.rechne();
    let k = 0, naechst = 9, inFinger = 0; const a = h.wo(`thumb_02_${s}`), b = h.wo(`thumb_03_${s}`), e = h.wo(`thumb_04_leaf_${s}`);
    for (const q of glieder) { h.haut(q, _v); const x = ab(_v); if (x < 0) k += (x * 1000) ** 2 * .6; if (/0[34]/.test(q.haupt)) naechst = Math.min(naechst, x); }
    const strecke = (v: T.Vector3, A: T.Vector3, B: T.Vector3) => { const d = B.clone().sub(A), t = Math.max(0, Math.min(1, v.clone().sub(A).dot(d) / d.lengthSq())); return v.distanceTo(A.clone().addScaledVector(d, t)); };
    for (const v of fingerhaut) { const d = Math.min(strecke(v, a, b), strecke(v, b, e)); if (d < .0085) inFinger += ((.0085 - d) * 1000) ** 2; }
    k += inFinger * .25 + (Math.max(0, naechst) * 1000) ** 2 * .5;
    // Die Kuppe gehört auf die dem Handteller abgewandte Seite, dicht an die Mittelglieder von Zeige- und Mittelfinger.
    const zuKuppe = e.clone().sub(c); zuKuppe.addScaledVector(vorn, -zuKuppe.dot(vorn)).normalize(); k += (1 - zuKuppe.dot(pn)) * 60;
    k += (e.distanceTo(mitteF) * 100) ** 2 * 1.5;
    k += (p[2] / 25) ** 2 * 3 + (Math.max(0, -p[3]) + Math.max(0, -p[4])) ** 2 + (Math.max(0, p[3] - 60) + Math.max(0, p[4] - 75) + Math.max(0, Math.abs(p[0]) - 45) + Math.max(0, Math.abs(p[1]) - 45)) ** 2;
    return k;
  };
  let beste = { k: 1e9, p: [0, 0, 0, 25, 25] };
  for (const x of [-30, 0, 30]) for (const z of [-30, 0, 30]) for (const y of [-20, 0, 20]) {
    let p = [x, z, y, 25, 25], k = kosten(p);
    for (let schritt = 16; schritt > .6; schritt *= .55) for (let r = 0; r < 3; r++) for (let i = 0; i < 5; i++) for (const d of [schritt, -schritt]) { const n = p.slice(); n[i] += d; const kn = kosten(n); if (kn < k) { k = kn; p = n; } }
    if (k < beste.k) beste = { k, p };
  }
  kosten(beste.p);
  const glied: Record<string, number> = {}; for (const p of h.punkte) { h.haut(p, _v); const k = p.haupt.slice(0, -2); glied[k] = Math.min(glied[k] ?? 9, ab(_v)); }
  return { c: c.clone(), winkel, daumen: beste.p.map(Math.round), kosten: beste.k, glied };
}

const nurF = process.argv[2], nurW = process.argv[3], aus: Record<string, Record<string, Record<string, { ort: number[]; vorn: number[]; finger: number[][] }>>> = {};
const rund = (l: number[], n = 4) => l.map(v => +v.toFixed(n));
const gelenke: Record<string, Record<string, number[][]>> = {}, mass = new Map<string, { ring: T.Vector3; ort: T.Vector3 }>();
/** Reihenfolge der Fingerknochen in `finger`. */
const REIHE = ['index', 'middle', 'ring', 'pinky', 'thumb'].flatMap(f => [1, 2, 3].map(g => `${f}_0${g}`));
for (const figur of FIGUREN) {
  const r = await ladeHand(figur, 'r'), l = await ladeHand(figur, 'l');
  // Wie weit der Ring um das Gelenk vom Knochen weg liegt, zeigt die Frau, deren Skelett zur Haut passt; danach wird der Mann gerichtet.
  for (const h of [r, l]) {
    const ringe = h.ringe();
    if (PASST(figur)) { if (figur === 'w-bauer') h.namen.forEach((n, i) => { if (ringe[i]) mass.set(n, { ring: ringe[i]!, ort: h.wo(n) }); }); continue; }
    // Einzelne Ringe haben nur wenige Punkte. Gemeinsam eingepasst (Lage und Grösse, kleinste Quadrate) trägt das Gerüst der Frauenhand.
    const paare = h.namen.flatMap((n, i) => (ringe[i] && mass.has(n) ? [[mass.get(n)!.ring, ringe[i]!] as const] : [])), a0 = new T.Vector3(), b0 = new T.Vector3();
    for (const [a, b] of paare) { a0.addScaledVector(a, 1 / paare.length); b0.addScaledVector(b, 1 / paare.length); }
    const dreh = new T.Quaternion(); let g = 1;
    for (let r = 0; r < 12; r++) {
      let oben = 0, unten = 0; const m = new T.Vector3(), I = [0, 0, 0, 0, 0, 0, 0, 0, 0];
      for (const [a, b] of paare) { const u = a.clone().sub(a0).applyQuaternion(dreh), w = b.clone().sub(b0); oben += u.dot(w); unten += u.lengthSq(); u.multiplyScalar(g); m.add(u.clone().cross(w)); const l = u.lengthSq(), k = u.toArray(); for (let i = 0; i < 9; i++) I[i] += (i % 4 ? 0 : l) - k[i % 3] * k[(i / 3) | 0]; }
      g = oben / unten; m.applyMatrix3(new T.Matrix3().fromArray(I).invert()); dreh.premultiply(new T.Quaternion().setFromAxisAngle(m.clone().normalize(), m.length())).normalize();
    }
    const setze = (v: T.Vector3) => v.clone().sub(a0).applyQuaternion(dreh).multiplyScalar(g).add(b0);
    console.log(figur, h.s, 'Massstab', g.toFixed(3), 'gedreht um', (2 * Math.acos(Math.min(1, Math.abs(dreh.w))) * 57.3).toFixed(1), 'Rest cm', paare.map(([a, b]) => (setze(a).distanceTo(b) * 100).toFixed(1)).join(' '));
    const neu = h.namen.map(n => (mass.has(n) ? setze(mass.get(n)!.ort) : null)), weit = h.namen.map((n, i) => (neu[i] ? neu[i]!.distanceTo(h.wo(n)) : 0));
    console.log(figur, h.s, 'Gelenke gerichtet um cm', h.namen.map((n, i) => (neu[i] ? `${n.slice(0, -2)} ${(weit[i] * 100).toFixed(1)}` : '')).filter(Boolean).join(' '), '| middle', ['middle_01', 'middle_02', 'middle_03', 'thumb_01', 'thumb_02', 'thumb_03'].map(n => { const v = neu[h.namen.indexOf(`${n}_${h.s}`)]; return v ? v.toArray().map(q => (q * 100).toFixed(1)).join(',') : '-'; }).join(' '));
    h.richte(neu); (gelenke[figur] ??= {})[h.s] = REIHE.map(n => rund(h.ort[h.namen.indexOf(`${n}_${h.s}`)].toArray(), 5));
  }
  const aR = achsen(r), aL = achsen(l); aus[figur] = {};
  const vornR = new T.Vector3(0, -1, 0).applyQuaternion(WAFFE_AN_HELD_HAND.drehung), querR = new T.Vector3(1, 0, 0).applyQuaternion(WAFFE_AN_HELD_HAND.drehung);
  const spiegele = (v: T.Vector3) => new T.Vector3().addScaledVector(aL.F, v.dot(aR.F)).addScaledVector(aL.P, v.dot(aR.P)).addScaledVector(aL.I, v.dot(aR.I)).normalize();
  for (const [waffe, st] of Object.entries(STAERKE)) {
    if ((nurW && nurW !== waffe) || (nurF && nurF !== figur)) continue;
    aus[figur][waffe] = {};
    for (const [h, m, vorn, quer] of [[r, st.rechts, vornR, querR], [l, st.links, spiegele(vornR), spiegele(querR)]] as const) {
      if (!m) continue;
      const e = schliesse(h, m, vorn, quer);
      aus[figur][waffe][h.s] = { ort: rund(e.c.toArray(), 5), vorn: rund(vorn.toArray()), finger: REIHE.map(n => rund(h.q[h.namen.indexOf(`${n}_${h.s}`)].toArray())) };
      console.log(figur, waffe, h.s, 'Ort', rund(e.c.toArray().map(v => v * 100), 1).join(' '), 'vorn', rund(vorn.toArray(), 2).join(' '), '|', FINGER.map(f => e.winkel[f].join('/')).join('  '), '| Daumen', e.daumen.join('/'), `K ${e.kosten.toFixed(0)}`, '| mm', Object.entries(e.glied).filter(([k]) => !/leaf/.test(k)).map(([k, v]) => `${k.replace('_0', '')} ${(v * 1000).toFixed(1)}`).join(' '));
    }
  }
}
if (!nurF && !nurW) writeFileSync('src/kampf/griffe.json', JSON.stringify({ reihe: REIHE, gelenke, griffe: aus }).replace(/("[wm]-)/g, '\n$1') + '\n');
