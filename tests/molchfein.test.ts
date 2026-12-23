/**
 * D1000 ff.: Myzelmolch, feine Fassung. Gemessen wird am verformten Netz aus der Datei, nicht am Generator.
 * Jede Prüfung scheitert am Modell von D842; die gemeinsamen Anforderungen stehen in `tiergelenke.test.ts`.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { AnimationMixer, Vector3, type SkinnedMesh } from 'three';
import { lade } from './tierlader.js';
import { MOLCH_FEIN, MOLCH_SCHWIMMT, baueMolch, haeuteDurchlicht, molchImWasser } from '../src/world/molch-bewegung.js';

const { scene, animations } = await lade('myzelmolch-fein');
const netz = (n: string) => { const o = scene.getObjectByName(n) as SkinnedMesh | undefined; assert(o?.isSkinnedMesh, 'Netz fehlt: ' + n); return o; };
const mixer = new AnimationMixer(scene);
/** Stellt einen Clip auf einen Zeitanteil und gibt seine Dauer zurück. */
function stelle(clip: string, anteil: number) {
  const c = animations.find(a => a.name === clip); assert(c, 'Clip fehlt: ' + clip);
  mixer.stopAllAction(); mixer.clipAction(c).play(); mixer.setTime(c.duration * Math.min(.9999, anteil)); scene.updateMatrixWorld(true); return c.duration;
}
const ort = (n: string) => scene.getObjectByName(n)!.getWorldPosition(new Vector3());
/** Verformte Ecken eines Netzes, deren Gewicht zur Hälfte oder mehr auf den genannten Gelenken liegt. */
function ecken(o: SkinnedMesh, gelenke?: RegExp) {
  o.skeleton.update(); const P: Vector3[] = [], J = o.geometry.attributes.skinIndex, W = o.geometry.attributes.skinWeight;
  for (let i = 0; i < J.count; i++) { let g = 0; for (let k = 0; k < 4; k++) if (!gelenke || gelenke.test(o.skeleton.bones[J.getComponent(i, k)].name)) g += W.getComponent(i, k); if (g >= .5) P.push(o.getVertexPosition(i, new Vector3()).applyMatrix4(o.matrixWorld)); }
  assert(P.length > 20, `keine Ecken an ${gelenke}`); return P;
}
const spanne = (P: Vector3[], k: 'x' | 'y' | 'z') => { let a = Infinity, b = -Infinity; for (const p of P) { a = Math.min(a, p[k]); b = Math.max(b, p[k]); } return [a, b, b - a] as const; };

test('Kein Dreieck liegt gegen seine Eckennormalen: Die Häute des Befalls werden richtig beleuchtet', () => {
  const a = new Vector3(), b = new Vector3(), c = new Vector3(), n = new Vector3(), m = new Vector3();
  for (const [name, doppelt] of [['Befall', true], ['Befall_fern', true], ['Koerper', false], ['Augen', false]] as const) {
    const g = netz(name).geometry, i = g.index!, P = g.attributes.position, N = g.attributes.normal; let falsch = 0;
    for (let t = 0; t < i.count; t += 3) {
      const [e, f, h] = [i.getX(t), i.getX(t + 1), i.getX(t + 2)]; a.fromBufferAttribute(P, e); b.fromBufferAttribute(P, f).sub(a); c.fromBufferAttribute(P, h).sub(a); b.cross(c).normalize();
      n.fromBufferAttribute(N, e).add(m.fromBufferAttribute(N, f)).add(m.fromBufferAttribute(N, h)).normalize(); if (b.lengthSq() > .5 && b.dot(n) < (doppelt ? -.05 : -.55)) falsch++;
    }
    assert(falsch <= i.count / 3 * .002, `${name}: ${falsch} von ${i.count / 3} Dreiecken verkehrt`);
  }
});

test('Grundform: lange Zehen, schlanke Läufe, flacher Schwanz mit Saum, Hals ohne Kante, sichtbare Rippenfurchen', () => {
  stelle('Idle', .1); const K = netz('Koerper');
  for (const [b, soll] of [['vl', .24], ['vr', .24], ['hl', .24], ['hr', .24]] as const) { const F = ecken(K, new RegExp('^Fuss_' + b)), lang = Math.max(spanne(F, 'z')[2], spanne(F, 'x')[2]); assert(lang > soll && lang < .40, `Fuss ${b}: ${lang.toFixed(3)} m`); }
  // Hinterer Schwanz: höher als breit, oben und unten eine Kante.
  const S = ecken(K, /^Schwanz[45]$/), scheibe = S.filter(p => Math.abs(p.z - .87) < .035); assert(spanne(scheibe, 'y')[2] / spanne(scheibe, 'x')[2] > 1.1, `Schwanz: ${spanne(scheibe, 'y')[2].toFixed(3)} hoch, ${spanne(scheibe, 'x')[2].toFixed(3)} breit`);
  // Furchen: Wie weit liegt eine Ecke der Flanke unter dem Mittel ihrer Umgebung (7 cm längs, 3 cm hoch)? Die Nachbarn dürfen ausserhalb des Streifens liegen, sonst misst der Rand die Verjüngung zur Hüfte mit.
  const L = ecken(K, /^(Rumpf|Brust|Becken)/).filter(p => p.x < 0), F = L.filter(p => p.y > .32 && p.y < .40 && p.z > -.26 && p.z < .04), tief = F.map(p => { const N = L.filter(q => Math.abs(q.z - p.z) < .035 && Math.abs(q.y - p.y) < .015); return p.x - N.reduce((s, q) => s + q.x, 0) / N.length; }).sort((x, y) => x - y);
  const furche = tief[Math.floor(tief.length * .97)]; assert(furche > .0020 && furche < .0055, `Furchentiefe ${(furche * 1000).toFixed(1)} mm`);
  // Unterarm: mittlere Dicke quer zum Knochen in der Mitte des Glieds, im Zielbild 8 bis 11 cm.
  for (const b of ['vl', 'vr']) { const U = ort('Unter_' + b), A = ort('Fuss_' + b).sub(U), l = A.length(); A.normalize(); const q = ecken(K, new RegExp(`^(Unter|Fuss)_${b}`)).map(p => p.sub(U)).filter(p => p.dot(A) > .42 * l && p.dot(A) < .66 * l).map(p => p.addScaledVector(A, -p.dot(A)).length()), d = 2 * q.reduce((s, x) => s + x, 0) / q.length; assert(d > .08 && d < .112, `Unterarm ${b}: ${d.toFixed(3)} m`); }
  // Vom Kopf zum Rumpf: keine Stufe im Rücken, keine Taille.
  const H = ecken(K, /^(Kopf|Kiefer|Kehle|Hals|Brust|Rumpf)/).filter(p => p.y > .38), schnitt = (z: number, k: 'x' | 'y') => spanne(H.filter(p => Math.abs(p.z - z) < .02), k), kopf = schnitt(-.84, 'x')[2];
  for (let z = -.80; z < -.55; z += .04) { const stufe = schnitt(z, 'y')[1] - schnitt(z + .04, 'y')[1]; assert(stufe < .0205, `Stufe im Nacken bei ${z.toFixed(2)}: ${(stufe * 1000).toFixed(0)} mm`); }
  assert(schnitt(-.64, 'x')[2] > kopf * .87, `Hals ${schnitt(-.64, 'x')[2].toFixed(3)} m, Kopf ${kopf.toFixed(3)} m`);
});

test('Gänge: Jeder Fuss steht in der Stützphase, Schulter und Becken drehen gegeneinander', () => {
  const beginn = { hl: 0, vr: .06, hr: .5, vl: .56 }, gaenge = [...MOLCH_FEIN.gaenge!.krank, ...MOLCH_FEIN.gaenge!.gesund];
  for (const [clip, weite] of [...gaenge.map(g => [g.clip, g.weite] as const), [MOLCH_FEIN.gaenge!.rueck.clip, -MOLCH_FEIN.gaenge!.rueck.weite] as const]) {
    for (const [b, ab] of Object.entries(beginn)) {
      const w: Vector3[] = []; for (let i = 0; i <= 16; i++) { const u = .03 + .62 * i / 16; stelle(clip, (ab + u) % 1); const p = ort('Fuss_' + b); p.z -= u * weite; w.push(p); }
      for (const k of ['x', 'y', 'z'] as const) assert(spanne(w, k)[2] < .012, `${clip} ${b}: ${(spanne(w, k)[2] * 1000).toFixed(1)} mm ${k}`);
    }
    let summe = 0, kraft = 0; for (let i = 0; i < 12; i++) { stelle(clip, i / 12); const gier = (n: string) => { const a = ort(`Ober_${n}l`), b = ort(`Ober_${n}r`); return Math.atan2(a.z - b.z, b.x - a.x); }, v = gier('v'), h = gier('h'); summe += v * h; kraft = Math.max(kraft, Math.abs(v - h)); }
    assert(summe < 0 && kraft > .2, `${clip}: Biegung ${kraft.toFixed(2)} rad`);
  }
});

test('Schwimmen: Die Welle wächst zum Schwanz, die Beine liegen am Leib', () => {
  const kopf: Vector3[] = [], ende: Vector3[] = []; let breit = 0;
  for (let i = 0; i < 16; i++) { stelle('Schwimmen', i / 16); kopf.push(ort('Kopf')); ende.push(ort('Schwanz5')); for (const b of ['vl', 'vr', 'hl', 'hr']) breit = Math.max(breit, ort('Fuss_' + b).distanceTo(ort('Ober_' + b).lerp(ort(b[0] === 'v' ? 'Rumpf2' : 'Schwanz2'), .8))); }
  const k = spanne(kopf, 'x')[2], s = spanne(ende, 'x')[2]; assert(s > .20 && s > k * 1.6, `Kopf ${k.toFixed(2)} m, Schwanz ${s.toFixed(2)} m`); assert(breit < .30, `Fuss ${breit.toFixed(2)} m vom Leib`);
  assert.deepEqual(molchImWasser(1, .9), { schwimmt: false, hoehe: .9 }); assert(molchImWasser(1, .2).schwimmt); assert.equal(MOLCH_SCHWIMMT.clip, 'Schwimmen');
});

test('Gewicht: Krank liegt der Bauch tiefer und schleift im Gang, der Fächer hebt sich mit dem Atem', () => {
  const K = netz('Koerper'), B = netz('Befall'), bauch = () => spanne(ecken(K, /^(Rumpf|Brust|Becken)/), 'y')[0];
  stelle('Idle', .2); const frei = bauch(); stelle('Lauern', .2); const last = bauch(); assert(frei > .10, `frei ${frei.toFixed(3)} m`); assert(last < frei - .04, `frei ${frei.toFixed(3)} m, Last ${last.toFixed(3)} m`);
  let tief = 9; for (let i = 0; i < 8; i++) { stelle('Schleppen', i / 8); tief = Math.min(tief, bauch()); } assert(tief > -.025 && tief < .03, `Schleppen ${tief.toFixed(3)} m`);
  const hoch: number[] = []; for (let i = 0; i < 10; i++) { stelle('Lauern', i / 20); hoch.push(spanne(ecken(B, /^Faecher3$/), 'y')[1]); }
  const hub = Math.max(...hoch) - Math.min(...hoch); assert(hub > .04 && hub < .20, `Fächerhub ${hub.toFixed(3)} m`);
});

test('Im Spiel: Krank schleppt und lauert er, beim Reinigen schüttelt er den Befall ab', async () => {
  const molch = baueMolch(await lade('myzelmolch-fein'), () => 0, true, MOLCH_FEIN), l = { x: 0, y: 0, z: 0, kurs: 0 }, bild = (t: number, tempo = 0) => { for (let i = 0; i < t * 60; i++) { l.z -= tempo / 60; molch.zeichne(l, 1 / 60); } molch.objekt.updateMatrixWorld(true); };
  const hoehe = () => molch.objekt.getObjectByName('Brust')!.getWorldPosition(new Vector3()).y;
  bild(1); const krank = hoehe(); bild(1, .5); assert(hoehe() < krank); bild(1);
  const befall = molch.objekt.getObjectByName('Befall')!; assert(befall.visible); molch.setzeBefall(false); bild(1); assert(befall.visible); bild(2); assert(!befall.visible); assert(hoehe() > krank + .04, `${krank.toFixed(3)} → ${hoehe().toFixed(3)} m`);
  molch.loese();
});

test('Riss „Schwer“: Der Schwanz setzt kräftig und hoch an, hinter der Rumpfmitte bleibt die Flanke unter dem Fächer frei', () => {
  stelle('Lauern', .1); const K = ecken(netz('Koerper'), /^(Rumpf|Brust|Becken|Schwanz)/), B = ecken(netz('Befall'));
  const dicke = (z: number, breit = .03) => spanne(K.filter(p => Math.abs(p.z - z) < breit && Math.abs(p.x) < .2), 'y'), rumpf = dicke(-.15)[2];
  // Im Zielbild 0,52 der Rumpfhöhe an der Wurzel (z = 0,52) und 0,26 bis 0,32 auf halber Länge.
  const wurzel = dicke(.52)[2] / rumpf, mitte = dicke(.72)[2] / rumpf; assert(wurzel > .47 && wurzel < .62, `Schwanzwurzel ${wurzel.toFixed(2)} der Rumpfhöhe`); assert(mitte > .27 && mitte < .42, `Schwanzmitte ${mitte.toFixed(2)}`);
  assert(dicke(.36)[1] > .44, `Schwanzansatz ${dicke(.36)[1].toFixed(3)} m hoch`);
  // Er trägt ihn: Bei z = 0,9 liegt die Mitte in beiden Rissen 11 bis 13 cm hoch.
  const lage = (dicke(.9)[0] + dicke(.9)[1]) / 2; assert(lage > .10 && lage < .145, `Schwanz hinten auf ${lage.toFixed(3)} m`);
  const unten = Math.min(...B.filter(p => p.z > .10 && p.z < .32).map(p => p.y)); assert(unten > .34, `Fächer reicht über der Hüfte bis ${unten.toFixed(3)} m`);
});

test('Durchlicht: Die Datei nennt die Häute, der Eingriff greift in die Lichtrechnung von three', () => {
  const m = netz('Befall').material as unknown as { userData: { haut?: number[] }; onBeforeCompile: (s: object) => void }; assert.equal(m.userData.haut?.length, 2); haeuteDurchlicht(scene);
  const s = { uniforms: {} as Record<string, unknown>, vertexShader: '#include <shadowmap_vertex>', fragmentShader: '#include <lights_physical_pars_fragment>\n#include <lights_fragment_begin>' }; m.onBeforeCompile(s);
  assert(s.uniforms.uHaut); assert.match(s.vertexShader, /shadowWorldNormal = - shadowWorldNormal/); assert.match(s.fragmentShader, /#define RE_Direct hautlicht/); assert.match(s.fragmentShader, /hautFarbe = uHaut/); assert.match(s.fragmentShader, /RE_Direct\( directLight/);
});
