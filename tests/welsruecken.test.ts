/** D1812: Der Rücken des langen Flussvaters folgt der Schütztafel, in beiden Fassungen des Wehrs, gemessen am gebauten Stahl. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Vector3, type BufferGeometry, type SkinnedMesh } from 'three';

Object.defineProperty(globalThis, 'location', { value: new URL('http://localhost/?region=oental&weltlook=1&flut=1&wehrziel=1&welslang=1'), configurable: true });
const { entpackeWelt } = await import('../src/world/osm.js'), { baueHoehenfeld } = await import('../src/world/lod.js'), { baueWehr } = await import('../src/world/wehrbau.js'), { baueWehrziel } = await import('../src/world/wehrziel.js');
const { welslager } = await import('../src/world/welslang.js'), { legeRueckenAn, rueckentafel } = await import('../src/world/welsruecken.js'), { lade } = await import('./tierlader.js');
const region = JSON.parse(readFileSync('content/regions/oental.json', 'utf8')), welt = entpackeWelt(JSON.parse(readFileSync('public/world/oental.json', 'utf8')).welt);
const feld = baueHoehenfeld(welt, undefined, undefined, region.nahhoehen), ort = new Vector3(...welslager(feld)!);
/** Punkte auf allen Stahlflächen rund um die mittlere Tafel, im Raum des Modells. */
function stahlpunkte(g: BufferGeometry): Vector3[] {
  const p = (g.index ? g.toNonIndexed() : g).getAttribute('position'), aus: Vector3[] = [], [a, b, c] = [new Vector3(), new Vector3(), new Vector3()];
  for (let i = 0; i < p.count; i += 3) { [a, b, c].forEach((v, k) => v.fromBufferAttribute(p, i + k).sub(ort)); if (Math.min(a.z, b.z, c.z) > 2.6 || Math.max(a.z, b.z, c.z) < -2.6 || Math.min(a.x, b.x, c.x) > 1 || Math.max(a.x, b.x, c.x) < -1.1) continue;
    for (let k = 0; k <= 12; k++) for (let l = 0; l <= 12 - k; l++) aus.push(a.clone().multiplyScalar(1 - (k + l) / 12).addScaledVector(b, k / 12).addScaledVector(c, l / 12)); }
  return aus.filter(v => Math.abs(v.z) < 2.45 && Math.abs(v.x) < 1);
}
async function abstand(ziel: boolean) {
  const { scene } = await lade('flussvater-lang'); scene.updateMatrixWorld(true); const netze = ['Haut', 'Augen', 'Anlage'].map(n => scene.getObjectByName(n) as SkinnedMesh), ecken = (o: SkinnedMesh) => { const n = o.geometry.getAttribute('position').count; return Array.from({ length: n }, (_, i) => { const v = new Vector3().fromBufferAttribute(o.geometry.getAttribute('position'), i); return o.applyBoneTransform(i, v).applyMatrix4(o.matrixWorld); }); };
  const vorher = ecken(netze[0]); legeRueckenAn(netze, netze[0], rueckentafel(feld, ziel)!); const haut = ecken(netze[0]), stahl = stahlpunkte((ziel ? baueWehrziel(feld)! : baueWehr(feld)!).stahl);
  // Zellen von 15 mal 30 cm: tiefster Stahl gegen höchste Haut.
  const zelle = (v: Vector3) => `${Math.round(v.x / .15)},${Math.round(v.z / .3)}`, unten = new Map<string, number>(), oben = new Map<string, number>(); for (const v of stahl) if (v.y > -.4) unten.set(zelle(v), Math.min(unten.get(zelle(v)) ?? 9, v.y)); for (const v of haut) if (Math.abs(v.x) < 1) oben.set(zelle(v), Math.max(oben.get(zelle(v)) ?? -9, v.y));
  const spalt = [...unten].filter(([k]) => oben.has(k)).map(([k, y]) => y - oben.get(k)!), fern = haut.map((v, i) => [v, vorher[i]] as const).filter(([, a]) => a.x < -6 || a.x > 8 || a.y < -1.4);
  return { spalt, bewegt: Math.max(...fern.map(([a, b]) => a.distanceTo(b))), heil: haut.every(v => Number.isFinite(v.x + v.y + v.z)) };
}
for (const [name, ziel] of [['neuen', true], ['alten', false]] as const) test(`Der Rücken liegt an der Tafel des ${name} Wehrs an und geht nicht durchs Blech`, async t => {
  const { spalt, bewegt, heil } = await abstand(ziel); spalt.sort((a, b) => a - b); t.diagnostic(`${spalt.length} Zellen, kleinster Spalt ${(spalt[0] * 100).toFixed(1)} cm, Mitte ${(spalt[spalt.length >> 1] * 100).toFixed(1)} cm`);
  assert(heil, 'Ecken ohne Ort'); assert(spalt.length > 20); assert(spalt[0] > -.005, `Die Haut steckt ${(-spalt[0] * 100).toFixed(1)} cm im Stahl`); assert(spalt[0] < (ziel ? .04 : .09), 'Der Rücken berührt die Tafel nicht');
  assert(bewegt < .03, `Kopf, Bauch oder Schwanz haben sich um ${(bewegt * 100).toFixed(0)} cm bewegt`);
});
