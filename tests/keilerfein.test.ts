/**
 * D1369: Wurzelkeiler mit Skelett hinter `?tierfein=1`. Geprüft wird die ausgelieferte, gepackte Datei: geschlossener Körper, Gelenke des
 * Kampfs, stehende Klauen im Schritt und ein Schritt, der zur Vorlage passt (Muybridge, Animal Locomotion, Tafel 674, `tools/tiere/keilerclips.mjs`).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { AnimationMixer, Box3, FrontSide, Vector3, type AnimationClip, type Material, type Object3D, type SkinnedMesh } from 'three';
import { lade } from './tierlader.js';
import { RIG_VIERBEINER } from '../src/figur/vierbeiner.js';
import { baueStufen } from '../src/world/gelenktier.js';
import { KEILER_FEIN } from '../src/world/keiler-bewegung.js';

const { scene, animations } = await lade('wurzelkeiler-fein'), netz = (n: string) => scene.getObjectByName(n) as SkinnedMesh;
const NETZE = ['Fell', 'Haare', 'Glanz', 'Befall', 'Fell_fern', 'Befall_fern'], ort = (n: string) => scene.getObjectByName(n)!.getWorldPosition(new Vector3());
const spiele = (name: string) => { const clip = animations.find((c: AnimationClip) => c.name === name)!, m = new AnimationMixer(scene as Object3D); m.clipAction(clip).play(); return { clip, bei(t: number) { m.setTime(t); scene.updateMatrixWorld(true); }, ende() { m.stopAllAction(); scene.updateMatrixWorld(true); } }; };

test('Der Kampf findet jedes Gelenk, das er an Vierbeinern führt', () => {
  const p = RIG_VIERBEINER, namen = [p.becken, ...p.wirbel, ...(p.halsKette ?? []), p.kopf, ...p.beine.flatMap(b => [b.ober, b.unter, b.fuss, b.pfote!])];
  for (const n of namen) assert(scene.getObjectByName(n), 'Gelenk fehlt: ' + n);
  for (const n of NETZE) assert(netz(n)?.isSkinnedMesh, 'Netz fehlt: ' + n);
  assert.deepEqual(animations.map((c: AnimationClip) => c.name).sort(), ['Idle', 'Walk'], 'für Trab, Stoss und Sturz liegt keine Vorlage vor');
});

test('Der Körper ist geschlossen und einseitig: Man sieht nicht hindurch', () => {
  const g = netz('Fell').geometry, P = g.attributes.position, I = g.index!, ecke = new Map<string, number>(), kanten = new Map<string, number>();
  assert.equal((netz('Fell').material as Material).side, FrontSide);
  const id = Array.from({ length: P.count }, (_, i) => { const k = [P.getX(i), P.getY(i), P.getZ(i)].map(v => v.toFixed(5)).join(); if (!ecke.has(k)) ecke.set(k, ecke.size); return ecke.get(k)!; });
  for (let i = 0; i < I.count; i += 3) { const t = [0, 1, 2].map(k => id[I.getX(i + k)]); if (new Set(t).size < 3) continue; for (let k = 0; k < 3; k++) { const a = t[k], b = t[(k + 1) % 3], s = a < b ? `${a}:${b}` : `${b}:${a}`; kanten.set(s, (kanten.get(s) ?? 0) + 1); } }
  const offen = [...kanten.values()].filter(n => n === 1).length; assert(offen <= 6, `${offen} offene Kanten von ${kanten.size}`);
});

test('Masse des Körpers bleiben beim Vorbild im Kampf, alle Stufen zusammen unter dem Budget', () => {
  scene.updateMatrixWorld(true); const v = new Vector3(), kasten = (n: string) => { const h = new Box3(), f = netz(n); for (let i = 0; i < f.geometry.attributes.position.count; i++) h.expandByPoint(f.getVertexPosition(i, v).applyMatrix4(f.matrixWorld)); return h; }, h = kasten('Fell'), rand = h.clone().expandByScalar(.24);
  for (const n of NETZE) assert(rand.containsBox(kasten(n)), `${n} reicht über das Tier hinaus: ${kasten(n).min.toArray()} bis ${kasten(n).max.toArray()}`);
  const [breit, hoch, lang] = h.getSize(new Vector3()).toArray(); assert(hoch > .85 && hoch < 1.15, `Höhe ${hoch.toFixed(2)}`); assert(lang > 1.2 && lang < 1.75, `Länge ${lang.toFixed(2)}`); assert(breit > .28 && breit < .6, `Breite ${breit.toFixed(2)}`);
  const zahl = (n: string) => netz(n).geometry.index!.count / 3; assert(NETZE.reduce((s, n) => s + zahl(n), 0) <= 65000); assert(zahl('Fell_fern') + zahl('Befall_fern') <= 4600);
});

test('Im Schritt stehen die Klauen: Sie wandern mit dem Boden, stecken nicht darin und tragen zu 72 %', () => {
  const s = spiele('Walk'), D = s.clip.duration, tempo = KEILER_FEIN.schritt / D, N = 104, dt = D / N;
  assert(tempo > .8 && tempo < 1.2, `${tempo.toFixed(2)} m/s`);
  const aufsatz: Record<string, number> = {};
  for (const [bein, n] of [['hl', 'BackLowerLegL_Sohle'], ['vl', 'FrontLowerLegL_Sohle'], ['hr', 'BackLowerLegR_Sohle'], ['vr', 'FrontLowerLegR_Sohle']]) {
    const P = Array.from({ length: N + 1 }, (_, i) => { s.bei(Math.min(D - 1e-4, i * dt)); return ort(n); }), steht: boolean[] = []; let rutsch = 0, zahl = 0;
    for (let i = 0; i < N; i++) { const v = (P[i + 1].z - P[i].z) / dt, unten = P[i].y < .02; steht.push(unten && v > 0); if (P[i].y < .004 && P[i + 1].y < .004) { rutsch += Math.abs(v - tempo) * dt; zahl++; } assert(P[i].y > -.006, `${bein} ${(P[i].y * 1000).toFixed(0)} mm im Boden`); }
    const anteil = steht.filter(Boolean).length / N; assert(anteil > .62 && anteil < .80, `${bein} trägt ${(anteil * 100).toFixed(0)} %`); assert(rutsch / (zahl * dt) < .06 * tempo, `${bein} rutscht ${(rutsch / zahl / dt).toFixed(3)} m/s`);
    aufsatz[bein] = steht.findIndex((x, i) => x && !steht[(i + N - 1) % N]) / N;
  }
  s.ende(); const nach = (b: string) => (aufsatz[b] - aufsatz.hl + 1) % 1;
  assert(nach('vl') < nach('hr') && nach('hr') < nach('vr'), 'Fussfolge der Tafel: hinten links, vorn links, hinten rechts, vorn rechts');
});

test('Nah- und Fernstufe wechseln, gereinigt fallen die Wurzeln weg', () => {
  const stufe = baueStufen(KEILER_FEIN, scene), da = () => NETZE.filter(n => netz(n).visible).sort();
  stufe(6, false, true); assert.deepEqual(da(), ['Befall', 'Fell', 'Glanz', 'Haare']); stufe(20, false, true); assert.deepEqual(da(), ['Befall_fern', 'Fell_fern']);
  stufe(6, false, false); assert.deepEqual(da(), ['Fell', 'Glanz', 'Haare']);
});
