/**
 * BRACHLAND — Fingerhaltung je Figur und Waffe (D1327): npx tsx tools/griffe.ts [figur] [waffe]
 * D1463: `node --import tsx tools/griffe.ts --kimodo` erneuert nur die
 * Griffe am gepackten Standardmodell. Der normale Komplettlauf baut beide Sätze.
 * Schliesst die Hand wie eine wirkliche: Der Stiel liegt im Handteller am Fingeransatz an, dann beugt sich jedes Glied vom Ansatz zur
 * Spitze, bis seine Haut den Stiel berührt; zuletzt legt sich der Daumen gegenüber um den Stiel. Gerechnet an der Haut der Figurdatei
 * (Ecken, Kantenmitten, Flächenmitten), nicht an gedachten Fingerstärken. Schreibt `src/kampf/griffe.json`; gesetzt wird in `griff.ts`.
 */
import { execFile } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { NodeIO, type Node } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import * as T from 'three';
import anatomie from '../content/anatomie.json';
import { WAFFE_AN_HELD_HAND } from '../src/kampf/waffenhand.js';
import { MASSE, MIT_MASS } from '../src/spieler/koerpermass.js';

/** Dateien unter `public/figuren/held`; der Name ist zugleich der Schlüssel in `griffe.json` (D1348). `w-bauer` zuerst, an ihr misst sich das Richten. */
const DATEIEN = ['w-bauer', 'w-waldlaeufer', 'w-waldlaeufer-fein', 'm-waldlaeufer', 'm-waldlaeufer-fein', 'm-bauer'];
/** D1400: jede Figur noch einmal mit der Hand nach menschlichem Mass; am gleich dicken Stiel schliesst sich die kleinere Hand anders. */
const FIGUREN = [...DATEIEN, ...DATEIEN.map(f => f + MIT_MASS)];
/** Reihenfolge der Fingerknochen in `finger`. */
const REIHE = ['index', 'middle', 'ring', 'pinky', 'thumb'].flatMap(f => [1, 2, 3].map(g => `${f}_0${g}`));
// Ohne Angabe: alle Figuren, drei zugleich, jede in einem eigenen Prozess. Geschrieben wird erst, wenn alle fertig sind.
if (!process.argv.slice(2).length) {
  const ordner = mkdtempSync(join(tmpdir(), 'griffe-')), rest = [...FIGUREN], lauf = promisify(execFile);
  await Promise.all([0, 1, 2].map(async () => { for (let f = rest.shift(); f; f = rest.shift()) { const { stdout } = await lauf(process.execPath, ['--import', 'tsx', 'tools/griffe.ts', f, `--teil=${join(ordner, f)}`], { maxBuffer: 1e8 }); console.log(stdout.split('\n').filter(z => z.startsWith(`${f} `)).join('\n')); } }));
  const teile = FIGUREN.map(f => [f, JSON.parse(readFileSync(join(ordner, f), 'utf8'))] as const), nimm = (k: 'gelenke' | 'aus') => Object.fromEntries(teile.flatMap(([f, t]) => (t[k][f] ? [[f, t[k][f]]] : [])));
  const griffdatei = join(ordner, 'kimodo');
  await lauf(process.execPath, ['--import', 'tsx', 'tools/griffe.ts', '--kimodo', `--teil=${griffdatei}`]);
  const zusatz = JSON.parse(readFileSync(griffdatei, 'utf8')).aus;
  writeFileSync('src/kampf/griffe.json', JSON.stringify({ reihe: REIHE, gelenke: nimm('gelenke'), griffe: nimm('aus'), kimodo: zusatz }).replace(/("[wm]-)/g, '\n$1') + '\n'); rmSync(ordner, { recursive: true }); process.exit(0);
}
const kimodo = process.argv.includes('--kimodo');
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
await MeshoptDecoder.ready;
/** Halbe Stärke des Griffs an der Hand, Meter: quer zur Schneide und längs dazu (gemessen an den Modellen in `fein/`). `links`: zweite Hand. */
export const STAERKE: Record<string, { rechts: [number, number]; links?: [number, number] }> = {
  klinge: { rechts: [.015, .015] }, gatterblatt: { rechts: [.0165, .011] },
  axt: { rechts: [.015, .011], links: [.018, .014] }, einsatzaxt: { rechts: [.0165, .0135], links: [.0165, .0135] },
  speer: { rechts: [.019, .019], links: [.0185, .0185] }, jagdspiess: { rechts: [.017, .017], links: [.0165, .0165] },
};
/** Diese Modelle sind auf ihr Skelett gebaut (`koerperwechsel.mjs`): Knochen und Hautknick liegen höchstens 1,1 cm auseinander, wie bei der Frau. */
const PASST = (f: string) => f[0] === 'w' || f.replace(MIT_MASS, '').endsWith('-fein');
const FINGER = ['index', 'middle', 'ring', 'pinky'] as const;
/** Höchste Beugung der drei Fingergelenke, Grad (Grundgelenk 90, Mittelgelenk 105, Endgelenk 70). */
const GRENZE = [90, 105, 70];
const GRAD = Math.PI / 180;

interface Punkt { unterarm?: boolean; b: number[]; w: number[]; o: T.Vector3[]; haupt: string }
async function ladeHand(datei: string, s: 'l' | 'r') {
  const gross = datei.endsWith(MIT_MASS) ? MASSE[datei[0] as 'm' | 'w'].hand : 1, d = await io.read(`public/figuren/held/${datei.replace(MIT_MASS, '')}.glb`), hand = d.getRoot().listNodes().find(n => n.getName() === `hand_${s}`)!;
  const namen: string[] = [], eltern: number[] = [], lage: T.Matrix4[] = [], ruhe: T.Quaternion[] = [], ort: T.Vector3[] = [];
  const sammle = (n: Node, e: number) => {
    const i = namen.length; namen.push(n.getName()); eltern.push(e); lage.push(new T.Matrix4());
    ruhe.push(new T.Quaternion().fromArray(n.getRotation())); ort.push(new T.Vector3().fromArray(n.getTranslation()));
    for (const c of n.listChildren()) sammle(c, i);
  };
  sammle(hand, -1); ruhe[0].identity(); ort[0].set(0, 0, 0);
  const punkte: Punkt[] = [], dreiecke: Punkt[][] = [];
  for (const n of d.getRoot().listNodes()) {
    const m = n.getMesh(), sk = n.getSkin(); if (!m || !sk || /Schatten/.test(n.getName())) continue;
    const J = sk.listJoints(), I = J.map((_, i) => new T.Matrix4().fromArray(sk.getInverseBindMatrices()!.getElement(i, [])));
    for (const p of m.listPrimitives()) {
      const a = p.getAttribute('POSITION')!, ji = p.getAttribute('JOINTS_0'), wi = p.getAttribute('WEIGHTS_0'), ix = p.getIndices()!.getArray()!;
      if (!ji || !wi) continue;
      // Am rechten Daumen, Kopf Ecke 9177, liegen noch 5/255 des
      // Gewichts am Unterarm. In der Bindung übernimmt das die Hand.
      // Der Test prüft die tatsächliche Haut mit allen Gewichten.
      const handNr=J.indexOf(hand);
      const gew = (i: number) => {
        const j: number[] = ji.getElement(i, []), w: number[] = wi.getElement(i, []);
        const r = new Map<number, number>();
        j.forEach((k, q) => {
          if (w[q] <= 0) return;
          const knochen = kimodo && handNr >= 0 && w[q] < .02 && J[k].getName() === 'lowerarm_'+s ? handNr : k;
          r.set(knochen, (r.get(knochen) ?? 0) + w[q]);
        });
        return r;
      };
      const inHand = (i: number) => [...gew(i)].every(([k]) => namen.includes(J[k].getName()));
      const mische = (is: number[]) => {
        const v = new T.Vector3(), g = new Map<number, number>();
        for (const i of is) { v.add(new T.Vector3().fromArray(a.getElement(i, [])).multiplyScalar(1 / is.length)); for (const [k, w] of gew(i)) g.set(k, (g.get(k) ?? 0) + w / is.length); }
        const sum = [...g.values()].reduce((x, y) => x + y, 0), e = [...g].map(([k, w]) => ({ k, w: w / sum })), h = e.reduce((x, y) => (y.w > x.w ? y : x));
        punkte.push({ b: e.map(q => namen.indexOf(J[q.k].getName())), w: e.map(q => q.w), o: e.map(q => v.clone().applyMatrix4(I[q.k])), haupt: J[h.k].getName() });
      };
      const ok = new Set<number>(); for (let i = 0; i < a.getCount(); i++) if (inHand(i)) ok.add(i);
      const ecke = new Map<number, Punkt>(); for (const i of ok) { mische([i]); const punkt=punkte.at(-1)!;
        if(kimodo) punkt.unterarm=ji.getElement(i,[]).some((k,q)=>wi.getElement(i,[])[q]>0 && J[k].getName()==='lowerarm_'+s);
        ecke.set(i,punkt); }
      for (let i = 0; i < ix.length; i += 3) { const t = [ix[i], ix[i + 1], ix[i + 2]]; if (!t.every(q => ok.has(q))) continue; if (!/Schatten/.test(n.getName())) dreiecke.push(t.map(q => ecke.get(q)!)); mische(t); mische([t[0], t[1]]); mische([t[1], t[2]]); mische([t[2], t[0]]); }
    }
  }
  if (gross !== 1) { for (const o of ort) o.multiplyScalar(gross); for (const p of punkte) for (const o of p.o) o.multiplyScalar(gross); }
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
  return { namen, ruhe, q, punkte, dreiecke, rechne, haut, wo, s, ringe, richte, ort };
}
const _t = new T.Vector3(), _v = new T.Vector3(), X = new T.Vector3(1, 0, 0), Z = new T.Vector3(0, 0, 1), Y = new T.Vector3(0, 1, 0);
type Hand = Awaited<ReturnType<typeof ladeHand>>;
/** `x` beugt, `z` spreizt, `y` dreht das Glied um sich selbst, `e` neigt die Beugeebene (Grad): Gebeugte Finger laufen zur Daumenwurzel zusammen. */
const beuge = (h: Hand, n: string, x: number, z = 0, y = 0, e = 0) => { const i = h.namen.indexOf(n); h.q[i].copy(h.ruhe[i]); if (e) h.q[i].multiply(new T.Quaternion().setFromAxisAngle(Y, e * GRAD)); if (z) h.q[i].multiply(new T.Quaternion().setFromAxisAngle(Z, z * GRAD)); h.q[i].multiply(new T.Quaternion().setFromAxisAngle(X, x * GRAD)); if (y) h.q[i].multiply(new T.Quaternion().setFromAxisAngle(Y, y * GRAD)); };
/** Achsen der Hand: Fingerrichtung, Handteller (wohin sich die Finger beugen), Zeigefingerseite. */
function achsen(h: Hand) {
  const F = h.wo(`middle_01_${h.s}`).normalize(), i = h.wo(`index_01_${h.s}`).sub(h.wo(`pinky_01_${h.s}`)); i.addScaledVector(F, -i.dot(F)).normalize();
  const P = new T.Vector3().crossVectors(F, i).normalize(), a = h.wo(`middle_03_${h.s}`); beuge(h, `middle_01_${h.s}`, 20); h.rechne();
  if (h.wo(`middle_03_${h.s}`).sub(a).dot(P) < 0) P.negate(); beuge(h, `middle_01_${h.s}`, 0); h.rechne();
  return { F, P, I: i };
}

/** In m. D1327 rechnet mit 1,5 mm Nachgiebigkeit. D1463 lässt in
 * der ersten Suche 0,3 mm Luft für die Mischung der beiden Griffbilder. */
const WEICH = kimodo ? -.0003 : .0015;
// Radien der Rippen bzw. des Schellenbands in waffenentwurf.py
// (Lenker, Spalthammer und Fanggabel), ohne vorstehende Beschläge.
// Kreis um die große Halbachse für jede Rollrichtung des Stiels.
const rundgriff = (r: number): [number, number] => [r, r];
const radius = anatomie.waffenarm.radius;
const STAERKE_KIMODO: typeof STAERKE = {
  klinge: { rechts: rundgriff(radius.klinge) },
  axt: { rechts: rundgriff(radius.axt), links: rundgriff(radius.axt) },
  speer: { rechts: rundgriff(radius.speer), links: rundgriff(radius.speer) },
};
/** D1351: Der Stiel läuft schräg durch die Faust, entlang der Knöchel von Zeige- zu Kleinfinger und noch etwas steiler. Quer dazu stand er wie in einer Zange. */
const SCHRAEG = 6;
/** Der flachste Griff, Grad: fast quer zur Hand, wie am Hammer. Zwischen beiden blendet `griff.ts` je nach Lage des Unterarms. */
const QUER = 4;
/** Winkel der Kuppe um den Stiel, Grad: 0 vor dem Fingeransatz, 90 gegenüber dem Handteller, 180 am Daumenballen. */
const UMSCHLUSS = 130;
const strecke = (v: T.Vector3, A: T.Vector3, B: T.Vector3) => { const dx = B.x - A.x, dy = B.y - A.y, dz = B.z - A.z, t = Math.max(0, Math.min(1, ((v.x - A.x) * dx + (v.y - A.y) * dy + (v.z - A.z) * dz) / (dx * dx + dy * dy + dz * dz))); return Math.hypot(v.x - A.x - dx * t, v.y - A.y - dy * t, v.z - A.z - dz * t); };

function schliesse(h: Hand, [rx, rz]: [number, number], vorn: T.Vector3, quer: T.Vector3) {
  const { s } = h; for (let i = 1; i < h.namen.length; i++) h.q[i].copy(h.ruhe[i]); h.rechne();
  const { F, P } = achsen(h), tief3 = new T.Vector3().crossVectors(vorn, quer).normalize(), c = new T.Vector3();
  /** Abstand der Haut zum Stiel, Meter (negativ = steckt darin). */
  const ab = (v: T.Vector3) => { const X0 = v.x - c.x, Y0 = v.y - c.y, Z0 = v.z - c.z, x = X0 * quer.x + Y0 * quer.y + Z0 * quer.z, z = X0 * tief3.x + Y0 * tief3.y + Z0 * tief3.z, k = Math.hypot(x / rx, z / rz); return k < 1e-6 ? -rx : Math.hypot(x, z) * (1 - 1 / k); };
  const ansatz = h.wo(`middle_01_${s}`), pn = P.clone().addScaledVector(vorn, -P.dot(vorn)).normalize(), quF = F.clone().addScaledVector(vorn, -F.dot(vorn)).normalize();
  const teller = h.punkte.filter(p => p.haupt === `hand_${s}` || /^(index|middle|ring|pinky)_01/.test(p.haupt)).map(p => h.haut(p, new T.Vector3())).filter(v => v.dot(F) < ansatz.dot(F) + .004);
  const glied = Object.fromEntries(FINGER.map(f => [f, [1, 2, 3].map(g => h.punkte.filter(p => p.haupt === `${f}_0${g}_${s}` || (g === 3 && p.haupt.startsWith(`${f}_04`))))]));
  /** Halbe Breite jedes Fingers (quer zur Beugung, nicht seine Dicke), gemessen an der Haut des Mittelglieds: So weit stehen Nachbarn auseinander, wenn sie sich berühren. */
  const dick = Object.fromEntries(FINGER.map(f => { const A = h.wo(`${f}_02_${s}`), l0 = h.wo(`${f}_03_${s}`).sub(A).normalize(), I = achsen(h).I, seit = I.clone().addScaledVector(l0, -I.dot(l0)).normalize(), l = glied[f][1].map(p => h.haut(p, new T.Vector3()).sub(A).dot(seit)).sort((x, y) => x - y); return [f, (l[Math.floor(l.length * .95)] - l[Math.floor(l.length * .05)]) / 2 || .007]; }));
  const reihe = ['middle', 'index', 'ring', 'pinky'] as const, nachbar: Record<string, string | null> = { middle: null, index: 'middle', ring: 'middle', pinky: 'ring' };
  const achse = (f: string) => [2, 3].map(g => h.wo(`${f}_0${g}_${s}`)).concat(h.wo(`${f}_04_leaf_${s}`));
  const stelle = (f: string, p: number[]) => { beuge(h, `${f}_01_${s}`, p[0], p[1], 0, p[4]); beuge(h, `${f}_02_${s}`, p[2]); beuge(h, `${f}_03_${s}`, p[3]); h.rechne(); };
  /** Ein Finger: alle drei Glieder zugleich, so wie eine Sehne sie zieht. Berühren, nicht stecken, am Nachbarfinger anliegen. */
  const finger = (f: string, start: number[]) => {
    const n = nachbar[f], N = n ? achse(n) : null, soll = n ? (dick[f] + dick[n]) * .96 : 0;
    const kosten = (p: number[]) => {
      if(kimodo && (p[0]>=89.5 || p[2]>=99 || p[3]>=69 || p[3]<5 || p[2]<5 ||p[0]<5)) return Infinity;
      stelle(f, p); let k = 0;
      for (let g = 0; g < 3; g++) { let m = 9, tief = 0; for (const q of glied[f][g]) { const d = ab(h.haut(q, _v)); if (d < m) m = d; if (d < -WEICH) tief = Math.max(tief, -d - WEICH); } k += (tief * 1000) ** 2 * (kimodo ? 60 : 4) + (Math.max(0, m + WEICH * .5) * 1000) ** 2 * [.12, .5, .8][g]; }
      if (N) { const A = achse(f); for (const [i, a] of A.entries()) { const d = Math.min(strecke(a, N[0], N[1]), strecke(a, N[1], N[2])); k += ((d - soll) * 1000) ** 2 * (d < soll ? 1.2 : .5) * (i ? 1 : .8); } }
      // Umschluss: Die Kuppe soll dem Handteller gegenüber liegen, nicht an der Seite stehenbleiben.
      { const e = h.wo(`${f}_04_leaf_${s}`).sub(c), w = Math.atan2(e.dot(pn), e.dot(quF)) / GRAD; k += (Math.max(0, UMSCHLUSS - (w < -90 ? w + 360 : w)) / 10) ** 2 * .6; }
      k += ((p[3] - .62 * p[2]) / 10) ** 2 * .8 + (p[1] / 10) ** 2 * .8 + (p[4] / 10) ** 2 * .3;
      GRENZE.forEach((g, i) => { const w = p[[0, 2, 3][i]]; k += Math.max(0, w - g) ** 2 + Math.max(0, 5 - w) ** 2; }); k += Math.max(0, Math.abs(p[1]) - 12) ** 2 + Math.max(0, Math.abs(p[4]) - 20) ** 2;
      return k;
    };
    let p = start.slice(), k = kosten(p);
    for (const q of [[70, 0, 80, 50, 0], [45, 0, 95, 60, 0], [60, 0, 60, 40, 0]]) { const e = kosten(q); if (e < k) { k = e; p = q; } }
    for (let w = 12; w > .4; w *= .55) for (let r = 0; r < 4; r++) { let besser = false; for (const v of [[1, 0, 0, 0, 0], [0, 1, 0, 0, 0], [0, 0, 1, 0, 0], [0, 0, 0, 1, 0], [0, 0, 0, 0, 1], [1, 0, -1, 0, 0], [0, 0, 1, .6, 0], [1, 0, 1, .6, 0]]) for (const d of [w, -w]) { const e = p.map((x, i) => x + d * v[i]), kn = kosten(e); if (kn < k) { k = kn; p = e; besser = true; } } if (!besser) break; }
    stelle(f, p); return { p, k };
  };
  // 1. Stiel an den Handteller, dann schliesst sich die Faust. Wie weit hinter dem Fingeransatz er liegt, entscheidet, wo sie am dichtesten anliegt.
  let beste = { k: 1e9, u: 0, w: {} as Record<string, number[]>, c: new T.Vector3() };
  // D1463: 24 mm aus D1327. An den dickeren Schäften am Rig um
  // die größte Durchmesserdifferenz weiter zur Handwurzel (auf mm aufgerundet).
  // Dann trifft die Daumenkuppe die Außenseite des Zeigefingers.
  const schmal = STAERKE_KIMODO.klinge.rechts[0];
  const zugabe = Math.ceil(2000 * (STAERKE_KIMODO.speer.rechts[0] - schmal)) / 1000;
  const sitz = rx > schmal ? .024 + zugabe : .024;
  for (const u of kimodo ? [sitz] : [.004, .009, .014, .019, .024]) {
    for (const f of FINGER) stelle(f, [0, 0, 0, 0, 0]);
    for (let t = .06; t > 0; t -= .0005) { c.copy(ansatz).addScaledVector(quF, -u).addScaledVector(pn, t); let m = 9; for (const v of teller) m = Math.min(m, ab(v)); if (m < (kimodo && rx>schmal ? -.0015 : -WEICH)) break; }
    let k = 0; const w: Record<string, number[]> = {};
    for (const f of reihe) { const e = finger(f, nachbar[f] ? w[nachbar[f]!] : [60, 0, 80, 50, 0]); w[f] = e.p; k += e.k; }
    if (k < beste.k) beste = { k, u, w, c: c.clone() };
  }
  c.copy(beste.c); for (const f of FINGER) stelle(f, beste.w[f]);
  // 2. Daumen: legt sich dem Handteller gegenüber um den Stiel, auf das Mittelglied von Zeige- und Mittelfinger, ohne in ihnen zu stecken.
  const zeige = achse('index'), mittel = achse('middle'), daumen = h.punkte.filter(p => p.haupt.startsWith('thumb_0') && !p.haupt.startsWith('thumb_01')), dickD = kimodo ? .0055 : .0095;
  // D1327 zielt auf den Mittelfinger. Foto 4 (Cane knife, Kguirnela)
  // zeigt den Daumen über dem Zeigefinger. Die Näherung über Achsen
  // dient hier nur als Start für die anschließende Suche am Netz.
  const ziel = kimodo ? zeige[2].clone() : mittel[1].clone().lerp(zeige[1], .3); { const a = ziel.clone().sub(c); a.addScaledVector(vorn, -a.dot(vorn)).normalize(); ziel.addScaledVector(a, dickD + dick.middle * .8); }
  const zeigespitze = kimodo ? glied.index[2].map(p=>h.haut(p,new T.Vector3())) : [];
  const kostenD = (p: number[]) => {
    if(kimodo && (p[3]<5 || p[4]<5 || p[3]>45 || p[4]>48)) return Infinity;
    beuge(h, `thumb_01_${s}`, p[0], p[1], p[2]); beuge(h, `thumb_02_${s}`, p[3]); beuge(h, `thumb_03_${s}`, p[4]); h.rechne();
    let k = 0, naechst = 9, tief = 0; const A = [2, 3].map(g => h.wo(`thumb_0${g}_${s}`)).concat(h.wo(`thumb_04_leaf_${s}`));
    for (const q of daumen) { const x = ab(h.haut(q, _v)); if (x < -WEICH) tief = Math.max(tief, -x - WEICH); if (/0[34]/.test(q.haupt)) naechst = Math.min(naechst, x); }
    k += (tief * 1000) ** 2 * (kimodo ? 60 : 4);
    // Auf den Fingern liegen: nächster Abstand der Achsen gleich der Dicke beider.
    let nahF = 9; for (const [N, d0] of [[zeige, dick.index], [mittel, dick.middle]] as const) for (let i = 0; i <= 8; i++) for (const [a, b] of [[A[0], A[1]], [A[1], A[2]]]) { _w.copy(a).lerp(b, i / 8); for (const [e, g] of [[N[0], N[1]], [N[1], N[2]]]) { const d = strecke(_w, e, g) - (dickD + d0) * .93; nahF = Math.min(nahF, d); if (d < 0) k += (d * 1000) ** 2 * .5; } }
    k += (Math.max(0, Math.min(nahF, naechst)) * 1000) ** 2 * .6 + (Math.max(0, naechst - .012) * 1000) ** 2 * .2;
    k += (A[2].distanceTo(ziel) * 100) ** 2 * (kimodo ? 30 : 4);
    if (kimodo) {
      // Foto 4: Das Endglied liegt quer auf dem Zeigefinger. Seine
      // Unterseite liegt direkt auf, die Kuppe ragt darüber hinaus.
      const abstand = strecke(A[2], zeige[1], zeige[2]);
      k += ((abstand - dickD - dick.index) * 1000) ** 2;
      let rand=Infinity;
      for(const z of zeigespitze) rand=Math.min(rand,strecke(z,A[1],A[2]));
      k += ((rand-.005)*1000)**2*8;
      k += Math.max(0,ab(zeige[1])+.005-ab(A[2]))**2*5e6;
      k += Math.max(0, 25 - p[4])**2;
      k += Math.max(0, Math.abs(p[2]) - 28)**2;
    }
    const zuKuppe = A[2].clone().sub(c); zuKuppe.addScaledVector(vorn, -zuKuppe.dot(vorn)).normalize(); k += (1 - zuKuppe.dot(pn)) * 25;
    k += (p[2] / 25) ** 2 * 3 + (Math.max(0, 5 - p[3]) + Math.max(0, 5 - p[4])) ** 2 + (Math.max(0, p[3] - 55) + Math.max(0, p[4] - 70) + Math.max(0, Math.abs(p[0]) - 50) + Math.max(0, Math.abs(p[1]) - 50)) ** 2;
    return k;
  };
  let bD = { k: 1e9, p: [0, 0, 0, 25, 25] };
  for (const x of [-30, 0, 30]) for (const z of [-30, 0, 30]) for (const y of [-15, 15]) {
    let p = [x, z, y, 25, 25], k = kostenD(p);
    for (let w = 16; w > .6; w *= .55) for (let r = 0; r < 3; r++) for (let i = 0; i < 5; i++) for (const d of [w, -w]) { const n = p.slice(); n[i] += d; const kn = kostenD(n); if (kn < k) { k = kn; p = n; } }
    if (k < bD.k) bD = { k, p };
  }
  kostenD(bD.p);
  const naehe: Record<string, number> = {}; for (const p of h.punkte) { const k = p.haupt.slice(0, -2); naehe[k] = Math.min(naehe[k] ?? 9, ab(h.haut(p, _v))); }
  const eng = reihe.slice(1).map(f => { const A = achse(f), N = achse(nachbar[f]!); return `${f[0]} ${A.map(a => ((Math.min(strecke(a, N[0], N[1]), strecke(a, N[1], N[2])) - dick[f] - dick[nachbar[f]!]) * 1000).toFixed(0)).join('/')}`; }).join(' '), um = FINGER.map(f => { const e = h.wo(`${f}_04_leaf_${s}`).sub(c), w = Math.atan2(e.dot(pn), e.dot(quF)) / GRAD; return Math.round(w < -90 ? w + 360 : w); }).join('/');
  return { eng: `${FINGER.map(f => (dick[f] * 2000).toFixed(0)).join('/')} breit, ${eng}`, zielD: h.wo(`thumb_04_leaf_${s}`).distanceTo(ziel) * 1000, um, c: c.clone(), winkel: beste.w, daumen: bD.p.map(Math.round), kosten: beste.k, kostenD: bD.k, tiefe: beste.u, glied: naehe };
}
type Griffbild = {ort:number[];vorn:number[];finger:number[][]};
/** Foto 4. In einer zweiten Suche die Lücke an der Haut statt an den
 * Achsen schließen. Die Zwischenlagen mitprüfen, weil die Schäfte am
 * Handteller gerade gleiten, die Kuppen aber Kreisbögen beschreiben. */
function legeAn(h: Hand, flach: Griffbild, schief: Griffbild, radius:number, art:string) {
  const seite=h.s;
  const ecken=[...new Set(h.dreiecke.flat())];
  const lagen=[flach,schief];
  const winkel=lagen.map(l=>l.finger.map(a=>new T.Quaternion().fromArray(a).normalize()));
  const index=REIHE.map(n=>h.namen.indexOf(n+'_'+seite));
  const grenzen=winkel.map(w=>w.map((q,i)=>new T.Euler().setFromQuaternion(i%3?q:h.ruhe[index[i]].clone().invert().multiply(q),'XZY')));
  // Aufziehen Bild 6 in anatomielauf.ts. Für den Anschluss an die
  // freie Hand bei 3000 Grad/s bleiben pro Bild höchstens 50 Grad.
  const grundMax=(i:number,j:number)=>{
    if(seite==='r' && art==='axt' && i===0) return [78,70][j];
    if(seite==='r' && art==='speer' && i===3) return [75,77][j];
    return 85.9;
  };
  for (const j of [0,1]) for(const i of [0,3]) grenzen[j][i].x=Math.min(grenzen[j][i].x,grundMax(i,j)*GRAD);
  const stufen=(art==='speer' && seite==='r' ? [0,.125,.25,.375,.5,.625,.75,.875,1] : [0,.25,.5,.75,1]).map(t=>({
    t,mitte:new T.Vector3().fromArray(flach.ort).lerp(new T.Vector3().fromArray(schief.ort),t),
    vorn:new T.Vector3().fromArray(flach.vorn).lerp(new T.Vector3().fromArray(schief.vorn),t).normalize(),
  }));
  for (const finger of [['middle'],['ring'],['pinky'],['thumb','index']]) {
    const glieder=index.flatMap((_,i)=>finger.includes(REIHE[i].split('_')[0])?[i]:[]);
    const teil=ecken.filter(p=>finger.includes(p.haupt.split('_')[0])).map(p=>({
      p,ort:new T.Vector3(),radial:new T.Vector3(),
    }));
    const nachPunkt=new Map(teil.map(t=>[t.p,t]));
    const kanten=h.dreiecke.flatMap(d=>d.flatMap((p,i)=>{
      const a=nachPunkt.get(p), b=nachPunkt.get(d[(i+1)%3]);
      return a && b ? [[a,b]]:[];
    }));
    const daumen=teil.filter(z=>/^thumb_0[34]/.test(z.p.haupt));
    const zeige=teil.filter(z=>/^index_0[34]/.test(z.p.haupt));
    const ursprung=winkel.map(w=>w.map(q=>q.clone()));
    const pruefe=(druck:number)=>{
      let k=0;
      for(const j of [0,1]) for(const i of glieder) {
        const q=winkel[j][i].setFromEuler(grenzen[j][i]);
        if(i%3===0) q.premultiply(h.ruhe[index[i]]).normalize();
        k+=q.angleTo(ursprung[j][i])**2;
      }
      for(const {t,mitte,vorn} of stufen) {
        for(const i of glieder) h.q[index[i]].slerpQuaternions(winkel[0][i],winkel[1][i],t);
        h.rechne();
        for(const a of teil) a.radial.copy(h.haut(a.p,a.ort)).sub(mitte).projectOnPlane(vorn);
        let tief=Infinity;
        for(const a of teil) tief=Math.min(tief,a.radial.lengthSq());
        for(const [a,b] of kanten) {
          const v=_v.subVectors(b.radial,a.radial);
          const f=T.MathUtils.clamp(-v.dot(a.radial)/(v.lengthSq()||1),0,1);
          tief=Math.min(tief,v.multiplyScalar(f).add(a.radial).lengthSq());
        }
        k+=Math.max(0,radius-.0004-Math.sqrt(tief))**2*1e6*druck;
        if(!daumen.length) continue;
        // Der Restanteil des Unterarms zieht die Kuppe am Speer
        // im leichten Stoß an Ecke 9177 um bis zu 1,4 mm einwärts.
        if(art==='speer' && seite==='r') for(const a of daumen) if(a.p.unterarm)
          k+=Math.max(0,radius+.00085-a.radial.length())**2*1e6*druck;
        let luecke=Infinity;
        for(const a of daumen) for(const b of zeige) luecke=Math.min(luecke,a.ort.distanceToSquared(b.ort));
        k+=Math.max(0,Math.sqrt(luecke)-.00025)**2*1e6*(seite==='r' && art==='speer'?4:1);
        const ab=(n:string)=>h.wo(n+'_'+seite).sub(mitte).projectOnPlane(vorn).length();
        k+=Math.max(0,ab('index_03')+.001-ab('thumb_04_leaf'))**2*1e6;
      }
      return k;
    };
    // Erst anlegen, dann die Durchdringung stärker gewichten. Alle
    // Suchschritte, Gewichte und Reserven sind numerische Setzungen.
    for(const druck of [1,100]) {
      let k=pruefe(druck);
      if(k===0) continue;
      for(let d=8;d>.015;d*=.5) for(let r=0;r<8;r++) {
        let besser=false;
        for(const j of [0,1]) for(const i of glieder) for(const a of ['x','z','y'] as const) {
          if(i%3 && a!=='x') continue;
          const e=grenzen[j][i];
          for(const vz of [-1,1]) {
            const alt=e[a], neu=alt+vz*d*GRAD;
            if((i===0 || i===3) && a==='x' && neu>grundMax(i,j)*GRAD) continue;
            if(a==='x' && i!==12 && (neu<0 || neu>(i>=13?47:i%3===0?85.9:i%3===1?98:69)*GRAD)) continue;
            if(a!=='x' && Math.abs(neu)>(i===12?36:24)*GRAD) continue;
            e[a]=neu;
            const ziel=pruefe(druck);
            if(ziel<k) { k=ziel; besser=true; }
            else e[a]=alt;
          }
        }
        // Gemeinsamer Schritt zweier Nachbargelenke hält die Kuppe
        // nahe am Stiel, während das Mittelglied Platz schafft.
        for(const j of [0,1]) for(const i of glieder) {
          if(i%3===2) continue;
          for(const vz of [-1,1]) for(const faktor of [1.5,2,2.5,3]){
            const a=grenzen[j][i], b=grenzen[j][i+1];
            const da=vz*d*GRAD, db=-da*faktor;
            if((i===0 || i===3) && a.x+da>grundMax(i,j)*GRAD) continue;
            if(a.x+da>85.9*GRAD || i!==12 && a.x+da<0 || b.x+db<0 || b.x+db>(i>=12?47:69)*GRAD) continue;
            a.x+=da;b.x+=db;
            const ziel=pruefe(druck);
            if(ziel<k) { k=ziel; besser=true; }
            else {a.x-=da;b.x-=db;}
          }
        }
        if(!besser) break;
      }
    }
    pruefe(100);
    lagen.forEach((l,j)=>{for(const i of glieder) l.finger[i]=rund(winkel[j][i].toArray(),6);});
  }
}
const _w = new T.Vector3();

/** Prüfbild ohne Grafikkarte: die Hand am Stiel aus vier Blicken (Kuppen, Handrücken, Daumen, den Stiel entlang). Farbe je Fingerglied hell bis dunkel, Stiel gelb. */
function zeichne(h: Hand, c: T.Vector3, vorn: T.Vector3, quer: T.Vector3, [rx, rz]: [number, number]) {
  const B = 330, tief3 = new T.Vector3().crossVectors(vorn, quer).normalize(), { F, P } = { F: Y, P: c.clone().addScaledVector(Y, -c.y).normalize() }, bild = Buffer.alloc(B * B * 4 * 3), W = new T.Vector3();
  const netz: { v: T.Vector3[]; f: number[] }[] = h.dreiecke.map(t => ({ v: t.map(p => h.haut(p, new T.Vector3())), f: /thumb/.test(t[0].haupt) ? [235, 170, 140] : /index|ring/.test(t[0].haupt) ? [225, 185, 160] : /middle|pinky/.test(t[0].haupt) ? [205, 160, 135] : [215, 172, 148] }));
  const ring = (w: number, y: number) => c.clone().addScaledVector(quer, Math.cos(w) * rx).addScaledVector(tief3, Math.sin(w) * rz).addScaledVector(vorn, y);
  for (let i = 0; i < 40; i++) { const a = i * Math.PI / 20, b = a + Math.PI / 20; for (let y = -.12; y < .12; y += .02) { const q = [ring(a, y), ring(b, y), ring(b, y + .02), ring(a, y + .02)], f = Math.round(y / .02) % 2 ? [190, 150, 40] : [215, 175, 60]; netz.push({ v: [q[0], q[1], q[2]], f }, { v: [q[0], q[2], q[3]], f }); } }
  const mitte = c.clone().lerp(h.wo(`middle_01_${h.s}`), .4), blicke: [T.Vector3, T.Vector3][] = [[P.clone().addScaledVector(F, .25), vorn], [P.clone().negate(), vorn], [P.clone().multiplyScalar(.7).addScaledVector(F, -.5).addScaledVector(vorn, .7), vorn], [vorn, P]];
  blicke.forEach(([d0, oben], n) => {
    const d = d0.clone().normalize(), r = new T.Vector3().crossVectors(oben, d).normalize(), o = new T.Vector3().crossVectors(d, r), Zp = new Float32Array(B * B).fill(-9), L = d.clone().addScaledVector(o, .6).addScaledVector(r, -.4).normalize();
    for (const { v, f } of netz) { const q = v.map(p => { W.copy(p).sub(mitte); return [W.dot(r) * 1500 + B / 2, B / 2 - W.dot(o) * 1500, W.dot(d)]; }), nn = new T.Vector3().crossVectors(v[1].clone().sub(v[0]), v[2].clone().sub(v[0])).normalize(), l = .35 + .65 * Math.abs(nn.dot(L)), D = (q[1][0] - q[0][0]) * (q[2][1] - q[0][1]) - (q[1][1] - q[0][1]) * (q[2][0] - q[0][0]); if (Math.abs(D) < 1e-9) continue;
      for (let y = Math.max(0, Math.ceil(Math.min(q[0][1], q[1][1], q[2][1]))); y <= Math.min(B - 1, Math.max(q[0][1], q[1][1], q[2][1])); y++) for (let x = Math.max(0, Math.ceil(Math.min(q[0][0], q[1][0], q[2][0]))); x <= Math.min(B - 1, Math.max(q[0][0], q[1][0], q[2][0])); x++) { const a = ((x - q[0][0]) * (q[2][1] - q[0][1]) - (y - q[0][1]) * (q[2][0] - q[0][0])) / D, b = ((q[1][0] - q[0][0]) * (y - q[0][1]) - (q[1][1] - q[0][1]) * (x - q[0][0])) / D; if (a < 0 || b < 0 || a + b > 1) continue; const z = q[0][2] + a * (q[1][2] - q[0][2]) + b * (q[2][2] - q[0][2]); if (z <= Zp[y * B + x]) continue; Zp[y * B + x] = z; const i = (y * B * 4 + n * B + x) * 3; for (let k = 0; k < 3; k++) bild[i + k] = f[k] * l; } }
  });
  return { bild, b: B * 4, h: B };
}

const teilAn = process.argv.find(a => a.startsWith('--teil='))?.slice(7);
const [nurF = kimodo ? 'w-waldlaeufer-fein' + MIT_MASS : undefined, nurW] = process.argv.slice(2).filter(a => !a.startsWith('--')), bildAn = process.argv.find(a => a.startsWith('--bild='))?.slice(7), stuecke: { bild: Buffer; b: number; h: number }[] = [], aus: Record<string, Record<string, Record<string, { ort: number[]; vorn: number[]; finger: number[][]; quer?: { ort: number[]; vorn: number[]; finger: number[][] } }>>> = {};
const rund = (l: number[], n = 4) => l.map(v => +v.toFixed(n));
const gelenke: Record<string, Record<string, number[][]>> = {}, mass = new Map<string, { ring: T.Vector3; ort: T.Vector3 }>();
for (const figur of FIGUREN) {
  if (nurF && nurF !== figur && (PASST(nurF) || figur !== 'w-bauer')) continue;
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
  const vorn0 = new T.Vector3(0, -1, 0).applyQuaternion(WAFFE_AN_HELD_HAND.drehung), quer0 = new T.Vector3(1, 0, 0).applyQuaternion(WAFFE_AN_HELD_HAND.drehung);
  const knoechel = Math.atan2(r.wo('index_01_r').sub(r.wo('pinky_01_r')).dot(aR.F), r.wo('index_01_r').sub(r.wo('pinky_01_r')).dot(aR.I)) + SCHRAEG * GRAD; console.log(figur, 'Stiel schräg in der Faust', QUER, 'bis', (knoechel / GRAD).toFixed(0), 'Grad');
  const achseR = (w: number) => { const n = new T.Quaternion().setFromUnitVectors(vorn0, vorn0.clone().multiplyScalar(Math.cos(w)).addScaledVector(aR.F, Math.sin(w)).normalize()); return [vorn0.clone().applyQuaternion(n), quer0.clone().applyQuaternion(n)] as const; };
  const spiegele = (v: T.Vector3) => new T.Vector3().addScaledVector(aL.F, v.dot(aR.F)).addScaledVector(aL.P, v.dot(aR.P)).addScaledVector(aL.I, v.dot(aR.I)).normalize();
  for (const [waffe, st] of Object.entries(kimodo ? STAERKE_KIMODO : STAERKE)) {
    if ((nurW && nurW !== waffe) || (nurF && nurF !== figur)) continue;
    aus[figur][waffe] = {};
    for (const [h, m] of [[r, st.rechts], [l, st.links]] as const) for (const w of [QUER * GRAD, knoechel]) {
      if (!m) continue;
      const [vR, qR] = achseR(w), vorn = h === r ? vR : spiegele(vR), quer = h === r ? qR : spiegele(qR), e = schliesse(h, m, vorn, quer), flach = aus[figur][waffe][h.s];
      aus[figur][waffe][h.s] = { ort: rund(e.c.toArray(), 5), vorn: rund(vorn.toArray()), finger: REIHE.map(n => rund(h.q[h.namen.indexOf(`${n}_${h.s}`)].toArray())), ...(flach && { quer: flach }) };
      if (kimodo && flach) legeAn(h,flach,aus[figur][waffe][h.s],m[0],waffe);
      if (bildAn) stuecke.push(zeichne(h, e.c, vorn, quer, m));
      console.log(figur, waffe, h.s, 'Ort', rund(e.c.toArray().map(v => v * 100), 1).join(' '), 'vorn', rund(vorn.toArray(), 2).join(' '), '|', `hinter Ansatz ${e.tiefe * 1000} mm |`, FINGER.map(f => e.winkel[f].map(Math.round).join('/')).join('  '), '| Daumen', e.daumen.join('/'), `K ${e.kosten.toFixed(0)} D ${e.kostenD.toFixed(0)} | Lücken mm ${e.eng} | Umschluss ${e.um} | Daumen am Ziel bis auf ${e.zielD.toFixed(0)} mm`, '| mm', Object.entries(e.glied).filter(([k]) => !/leaf/.test(k)).map(([k, v]) => `${k.replace('_0', '')} ${(v * 1000).toFixed(1)}`).join(' '));
    }
  }
}
if (bildAn) { const { default: sharp } = await import('sharp'); await sharp({ create: { width: stuecke[0].b, height: stuecke.length * stuecke[0].h, channels: 3, background: '#111' } }).composite(stuecke.map((q, i) => ({ input: q.bild, raw: { width: q.b, height: q.h, channels: 3 as const }, left: 0, top: i * q.h }))).jpeg({ quality: 88 }).toFile(bildAn); }
if (teilAn) writeFileSync(teilAn, JSON.stringify({ gelenke, aus }));

if (kimodo && !teilAn) {
  const pfad='src/kampf/griffe.json';
  const daten=JSON.parse(readFileSync(pfad,'utf8'));
  daten.kimodo ??= {};
  for(const [figur,griffe] of Object.entries(aus)) Object.assign(daten.kimodo[figur] ??= {},griffe);
  writeFileSync(pfad,JSON.stringify(daten).replace(/("[wm]-)/g, '\n$1')+'\n');
}
