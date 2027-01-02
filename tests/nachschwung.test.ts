/** D1335 — Nachschwung: Lasten und Hände folgen verzögert, kommen zur Ruhe, driften nicht; Schritte streuen, das Tempo bleibt. */
import * as THREE from 'three';
import { NodeIO } from '@gltf-transform/core'; import { ALL_EXTENSIONS } from '@gltf-transform/extensions'; import { MeshoptDecoder } from 'meshoptimizer';
import { leereHaende, spiegle } from '../src/spieler/leerehaende.js';
import { folge, Handschwung, neuerFolger, neueSchrittwahl, schrittWahl, streuung, Traglast, weichBegrenzt } from '../src/figur/nachschwung.js';
import { Koerperfein } from '../src/figur/laufzeit.js';
import { RIG_MENSCH } from '../src/figur/ebenen.js';
import { FIGUR } from '../src/figur/werte.js';

let gut = 0, schlecht = 0;
const pruefe = (ok: boolean, was: string) => { if (ok) gut++; else { schlecht++; console.log(`  ✗ ${was}`); } };
const N = FIGUR.nachschwung, GRAD = Math.PI / 180;

{ // Feder: gleich bei 30, 60 und 120 Bildern je Sekunde
  const lauf = (fps: number) => { const f = neuerFolger(); let gross = 0; for (let i = 0; i <= fps * 2; i++) { const t = i / fps; folge(f, t < .5 ? t * 2 : 1, 3, .3, i ? 1 / fps : 0); gross = Math.max(gross, Math.abs(f.x)); } return { gross, ende: Math.abs(f.x) }; };
  const a = lauf(30), b = lauf(60), c = lauf(120);
  pruefe(a.gross > .02 && Math.abs(a.gross - c.gross) < .15 * c.gross && Math.abs(b.gross - c.gross) < .1 * c.gross, `Rückstand gleich gross bei 30/60/120 Bildern (${a.gross.toFixed(3)}/${b.gross.toFixed(3)}/${c.gross.toFixed(3)})`);
  pruefe(a.ende < .002 && c.ende < .002, 'die Feder kommt zur Ruhe');
  const f = neuerFolger(); folge(f, 0, 3, .3, 0); pruefe(folge(f, .1, 3, .3, 1 / 60) < 0, 'ein Ziel, das vorläuft, lässt die Masse zurück');
  pruefe(Math.abs(weichBegrenzt(9, .1)) <= .1 && Math.abs(weichBegrenzt(.001, .1) - .001) < 1e-6, 'weiche Grenze');
}

const figur = new THREE.Group(), brust = new THREE.Bone(), last = new THREE.Group(); figur.add(brust); brust.position.y = 1.3; brust.rotation.set(.2, .4, -.1); brust.add(last);
last.quaternion.setFromEuler(new THREE.Euler(.3, .1, 2.6)); last.position.set(.05, .3, .2); figur.updateMatrixWorld(true);
const q0 = last.quaternion.clone(), p0 = last.position.clone(), t = new Traglast(last, figur, .44, N.ruecken);
{ // Last am Rücken
  const achse = () => new THREE.Vector3(0, -1, 0).applyQuaternion(last.quaternion), a0 = achse(); let kipp = 0, tief = 0, hub = 0;
  const z = new THREE.Vector3(0, 0, 1).applyQuaternion(brust.quaternion.clone().invert()), pt = (o = last) => new THREE.Vector3(0, -.44, 0).applyQuaternion(o.quaternion).add(o.position), pt0 = pt();
  for (let i = 0; i < 600; i++) { const s = i / 60 * 2.9 * 2 * Math.PI; brust.rotation.y = .4 + .15 * Math.sin(s / 2); figur.position.set(0, .05 * Math.sin(s), -4.2 * i / 60); figur.updateMatrixWorld(true); t.schritt(1 / 60, 1);
    if (i > 60) { kipp = Math.max(kipp, achse().angleTo(a0)); tief = Math.max(tief, Math.abs(achse().sub(a0).dot(z))); hub = Math.max(hub, pt().distanceTo(pt0)); } }
  pruefe(kipp > .6 * GRAD && kipp < 8 * GRAD, `Speer schwingt sichtbar, aber begrenzt (${(kipp / GRAD).toFixed(1)}°)`);
  pruefe(tief <= Math.sin(N.ruecken.tiefGrad * GRAD) * 1.35, `kippt kaum in den Rücken (${(Math.asin(tief) / GRAD).toFixed(1)}°)`);
  pruefe(hub > .002 && hub <= N.ruecken.hubMax + 1e-6, `hüpft im Riemen (${(hub * 100).toFixed(1)} cm)`);
  t.loese(); pruefe(last.quaternion.angleTo(q0) < 1e-6 && last.position.distanceTo(p0) < 1e-9, 'nach 600 Bildern genau die alte Lage, keine Drift');
  t.schritt(1 / 60, 0); pruefe(last.quaternion.angleTo(q0) < 1e-6, 'in der Rolle liegt sie fest');
  figur.position.x += 500; figur.updateMatrixWorld(true); t.schritt(1 / 60, 1); pruefe(achse().angleTo(a0) < 1e-4, 'nach einem Ortswechsel kein Ausschlag');
  for (let i = 0; i < 180; i++) t.schritt(1 / 60, 1); pruefe(achse().angleTo(a0) < .1 * GRAD, 'im Stand ruhig');
}
// D1338: Anregung im Schritt- und Doppelschritttakt. Winkel und Hub sind Testvorgaben,
// die Ebenen liegen wie in trageAmKoerper am Rücken und an der linken Hüfte.
for (const [ort, richtung, auf] of [
  ['ruecken', [-.60, .80, 0], .44], ['ruecken', [.42, .90, 0], .36], ['guertel', [.1, -.94, .32], .25],
] as const) {
  const wurzel = new THREE.Group(), knochen = new THREE.Bone(), waffe = new THREE.Group();
  wurzel.add(knochen, waffe);
  knochen.rotation.set(.3, -.2, .4);
  waffe.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), new THREE.Vector3(...richtung).normalize());
  knochen.attach(waffe);
  const feder = new Traglast(waffe, wurzel, auf, N[ort], ort);
  const normale = (ort === 'ruecken' ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(1, 0, 0)).applyQuaternion(knochen.quaternion.clone().invert());
  const anfang = waffe.quaternion.clone(), ort0 = waffe.position.clone();
  const abstand = () => new THREE.Vector3(.05, -1, .05).applyQuaternion(waffe.quaternion).add(waffe.position).dot(normale);
  const start = abstand();
  for (const [tempo, weite] of [[4.2, 1.44], [8.5, 1.92]]) {
    let gross = 0, fehler = 0;
    for (let i = 0; i < 180; i++) {
      const s = i / 60 * Math.PI * tempo / weite;
      wurzel.rotation.set(-.2 + .05 * Math.sin(s * 2), .16 * Math.cos(s), .08 * Math.sin(s));
      wurzel.position.set(0, .025 * Math.sin(2 * s), -tempo * i / 60);
      feder.schritt(1 / 60, 1);
      gross = Math.max(gross, waffe.quaternion.angleTo(anfang) / GRAD);
      fehler = Math.max(fehler, Math.abs(abstand() - start));
    }
    pruefe(gross > .5 && gross < 7 && fehler < 1e-8, `${ort} bei ${tempo} m/s: ${gross.toFixed(2)}° parallel zur Trageebene, Abstandsfehler ${fehler} m`);
    feder.schritt(1 / 60, 0);
    pruefe(waffe.quaternion.angleTo(anfang) < 1e-6 && waffe.position.distanceTo(ort0) < 1e-9, 'im Stand am Tragepunkt');
  }
}
{ // Hand
  const arm = new THREE.Bone(), hand = new THREE.Bone(), fg = ['index_01_l', 'middle_01_l'].map(n => { const b = new THREE.Bone(); b.name = n; b.position.set(0, .09, 0); return b; }); arm.add(hand); hand.position.y = .25; hand.add(...fg);
  const h = new Handschwung(hand, N.hand); let gross = 0;
  for (let i = 0; i < 300; i++) { arm.rotation.x = .5 * Math.sin(i / 60 * 1.45 * 2 * Math.PI); hand.quaternion.identity(); fg.forEach(b => b.quaternion.identity()); arm.updateMatrixWorld(true); h.schritt(1 / 60, 1); if (i > 60) gross = Math.max(gross, 2 * Math.acos(Math.min(1, Math.abs(hand.quaternion.w)))); }
  pruefe(gross > 2 * GRAD && gross <= N.hand.maxGrad * GRAD + 1e-6, `Handgelenk gibt nach (${(gross / GRAD).toFixed(1)}°)`);
}
{ // Schrittwahl
  const w = N.schritt, lauf = (st: number, un: number) => { const s = neueSchrittwahl(), a: number[] = []; for (let i = 0; i < 400; i++) { let f = 1; for (let j = 0; j < 20; j++) f = schrittWahl(s, i, st, un, w, 1 / 60); a.push(f); } const m = a.reduce((x, y) => x + y, 0) / a.length; return { m, sd: Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / a.length) }; };
  const eben = lauf(0, 0), rau = lauf(0, .2), berg = lauf(.4, 0);
  pruefe(Math.abs(eben.m - 1) < .005 && eben.sd > .005 && eben.sd < .02, `eben: im Mittel dieselbe Schrittlänge, Streuung ${(eben.sd * 100).toFixed(1)} %`);
  pruefe(rau.sd > 2.5 * eben.sd, `uneben ungleicher (${(rau.sd * 100).toFixed(1)} %)`);
  pruefe(berg.m < .92 && berg.m > w.min, `bergauf kürzer (${berg.m.toFixed(2)})`);
  pruefe(streuung(7) === streuung(7) && Math.abs(streuung(7)) <= 1, 'feste Streuung');
}
{ // D1336: freie Arme stehen vom Körper ab und vorn, spiegelgleich; mit Last oder im Kampf bleibt der Clip
  const bau = () => { const w = new THREE.Group(), k = (n: string, p: THREE.Object3D, x: number, y: number, z = 0) => { const b = new THREE.Bone(); b.name = n; b.position.set(x, y, z); p.add(b); return b; };
    const brust = k('spine_03', w, 0, 1.3); return { w, ...Object.fromEntries((['l', 'r'] as const).map(s => { const v = s === 'l' ? -1 : 1, c = k('clavicle_' + s, brust, .03 * v, .1), o = k('upperarm_' + s, c, .13 * v, 0), u = k('lowerarm_' + s, o, 0, -.26, .05); return [s, { o, u, h: k('hand_' + s, u, 0, -.05, -.24) }]; })) } as unknown as { w: THREE.Group } & Record<'l' | 'r', Record<'o' | 'u' | 'h', THREE.Bone>>; };
  const lage = (e: object) => { const f = bau(), fein = new Koerperfein(f.w, RIG_MENSCH), ein = { gier: 0, tempo: 4.2, straff: 0, staerke: 1, ...e } as Parameters<Koerperfein['schritt']>[1], q = [f.l, f.r].flatMap(a => [a.o.parent!, a.o, a.u]);
    for (let i = 0; i < 90; i++) { q.forEach(b => b.quaternion.identity()); f.w.getObjectByName('spine_03')!.quaternion.identity(); fein.schritt(1 / 60, ein); f.w.updateMatrixWorld(true); fein.knochen(1 / 60, ein); f.w.updateMatrixWorld(true); }
    return (['l', 'r'] as const).map(s => { const p = (b: THREE.Object3D) => b.getWorldPosition(new THREE.Vector3()), o = p(f[s].o), r = p(f[s].u).sub(o).normalize(), v = s === 'l' ? -1 : 1; return { ab: Math.asin(r.x * v) / GRAD, vor: Math.atan2(-r.z, -r.y) / GRAD, schulter: -o.z * 100, hand: p(f[s].h).x * v }; }); };
  const [l, r] = lage({ lebendig: true, armeFrei: true }), [aus] = lage({ lebendig: true, armeFrei: false }), [alt] = lage({ lebendig: false, armeFrei: true });
  pruefe(l.ab > 18 && l.ab < 28 && l.vor - aus.vor > 12 && l.schulter - aus.schulter > 2 && l.hand > aus.hand && l.hand < aus.hand + .08, `Oberarm ${l.ab.toFixed(0)}° ab, ${(l.vor - aus.vor).toFixed(0)}° und Schulter ${(l.schulter - aus.schulter).toFixed(1)} cm weiter vorn`);
  pruefe((['ab', 'vor', 'schulter', 'hand'] as const).every(n => Math.abs(l[n] - r[n]) < 1e-3), 'links wie rechts');
  pruefe(Math.abs(aus.ab) < 1 && Math.abs(alt.ab) < 1e-6, 'mit Last und ohne Schalter bleibt der Arm des Clips');
}
{ // Neigung: Antritt nach vorn, Bremsen zurück, im gleichmässigen Lauf aufrecht
  const wurzel = new THREE.Group(), becken = new THREE.Bone(); becken.name = 'pelvis'; wurzel.add(becken);
  const fein = new Koerperfein(wurzel, RIG_MENSCH); let vor = 0, zurueck = 0, lauf = 0;
  for (let i = 0; i < 150; i++) { const z = i / 60, v = z < .42 ? z * 10 : z < 1.7 ? 4.2 : Math.max(0, 4.2 - (z - 1.7) * 12); const a = fein.schritt(1 / 60, { gier: 0, tempo: v, straff: 0, staerke: 1, lebendig: true } as Parameters<Koerperfein['schritt']>[1]); vor = Math.min(vor, a.nicken); zurueck = Math.max(zurueck, a.nicken); if (Math.abs(z - 1.6) < .01) lauf = a.nicken; }
  pruefe(-vor / GRAD > 9 && -vor / GRAD <= N.neigung.vorGrad, `Antritt ${(-vor / GRAD).toFixed(1)}° nach vorn`);
  let lang = 0; for (let i = 0; i < 90; i++) { const v = Math.max(4.2, 8.5 - i / 60 * 12), a = fein.schritt(1 / 60, { gier: 0, tempo: v, straff: 0, staerke: 1, lebendig: true } as Parameters<Koerperfein['schritt']>[1]); if (i > 6) lang = Math.max(lang, a.nicken); }
  pruefe(lang / GRAD < 1.5, `vom Rennen ins Laufen lehnt sie sich nicht zurück (${(lang / GRAD).toFixed(1)}°)`);
  pruefe(zurueck / GRAD > 3 && zurueck / GRAD <= N.neigung.zurueckGrad, `Bremsen ${(zurueck / GRAD).toFixed(1)}° zurück`);
  pruefe(Math.abs(lauf) < .5 * GRAD, 'im gleichmässigen Lauf keine zusätzliche Neigung');
}
{ // Leere Hände: rechter Arm im Sprint gespiegelt, Finger locker, kein Sprung am Gelenk
  await MeshoptDecoder.ready;
  const d = await new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder }).read('public/figuren/held/held-clips.glb');
  const a = d.getRoot().listAnimations().find(x => x.getName() === 'Koerper_Sprint')!, spuren = a.listChannels().filter(c => c.getTargetPath() === 'rotation').map(c => { const s = c.getSampler()!, o = s.getOutput()!, w: number[] = []; for (let i = 0; i < o.getCount(); i++) w.push(...(o.getElement(i, []) as number[])); return new THREE.QuaternionKeyframeTrack(`${c.getTargetNode()!.getName()}.quaternion`, [...s.getInput()!.getArray()!].map(Number), w); });
  const alt = new THREE.AnimationClip('Koerper_Sprint', -1, spuren), neu = leereHaende(alt, true), lies = (c: THREE.AnimationClip, n: string, z: number) => new THREE.Quaternion().fromArray(c.tracks.find(s => s.name === `${n}.quaternion`)!.InterpolantFactoryMethodLinear(new Float32Array(4)).evaluate(z % c.duration) as unknown as number[]);
  const ruhe = (c: THREE.AnimationClip) => Math.max(...[...Array(24)].map((_, i) => lies(c, 'hand_r', i / 24 * c.duration).angleTo(new THREE.Quaternion()) / GRAD));
  pruefe(ruhe(alt) > 120 && ruhe(neu) < 40, `Sprint: rechtes Handgelenk ${ruhe(alt).toFixed(0)} → ${ruhe(neu).toFixed(0)}° aus der Ruhelage`);
  pruefe([...Array(12)].every((_, i) => { const z = i / 12 * neu.duration; return ['upperarm', 'lowerarm'].every(k => lies(neu, `${k}_r`, z).angleTo(spiegle(lies(alt, `${k}_l`, z + neu.duration / 2))) < 3 * GRAD); }), 'rechter Arm ist der linke, einen halben Doppelschritt später');
  pruefe(lies(neu, 'middle_01_r', 0).angleTo(spiegle(lies(neu, 'middle_01_l', 0))) < .001 && neu.duration === alt.duration && neu.tracks.length === alt.tracks.length, 'Finger beider Hände gleich locker, keine Spur verloren');
}
console.log(`Nachschwung: ${gut} bestanden, ${schlecht} fehlgeschlagen`);
if (schlecht) process.exit(1);
