/**
 * BRACHLAND — feine Waffen in `public/figuren/kampf/fein/` (D1320, `?waffenfein=1`).
 *
 * Sie ersetzen nur das Bild. Spitze und Ende liegen deshalb dort, wo `waffen.glb` sie hat (±1 cm, daran hängt die
 * Reichweite), die Hand liegt im Griff, die Masse bleibt in der Spanne aus `tests/waffenmodelle.test.ts`. Dazu die Faust:
 * `fasseAn` schiebt die Waffe nur quer zur eigenen Achse, dreht sie nicht und wartet auf geschlossene Finger.
 */
import { existsSync, readFileSync } from 'node:fs';
import * as THREE from 'three';
import { WAFFENFEIN, fasseAn, faustmitte, feinePfad } from '../src/kampf/waffenfein.js';

let bestanden = 0, gefallen = 0;
function pruefe(name: string, ok: boolean, hinweis = '') {
  if (ok) { bestanden++; return; }
  gefallen++;
  console.log(`  ✗ ${name}${hinweis ? ` — ${hinweis}` : ''}`);
}

interface Knoten { name: string; mesh?: number; children?: number[]; scale?: number[]; translation?: number[]; rotation?: number[]; extras?: { masse_kg?: number } }
interface Datei {
  nodes: Knoten[]; meshes: { primitives: { attributes: Record<string, number>; indices: number; material: number }[] }[];
  accessors: { min: number[]; max: number[]; normalized?: boolean; componentType: number; count: number }[];
  materials: { name: string; normalTexture?: unknown; pbrMetallicRoughness?: { baseColorTexture?: unknown; metallicRoughnessTexture?: unknown } }[];
}
const TEILER: Record<number, number> = { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535, 5126: 1 };
function lies(pfad: string): Datei {
  const buf = readFileSync(pfad);
  return JSON.parse(buf.subarray(20, 20 + buf.readUInt32LE(12)).toString('utf8')) as Datei;
}
/** Grenzen auf der Waffenachse (y) über alle Netzteile. */
function achse(g: Datei, k: Knoten): [number, number] {
  let lo = Infinity, hi = -Infinity;
  const s = k.scale?.[1] ?? 1, t = k.translation?.[1] ?? 0;
  for (const p of g.meshes[k.mesh!].primitives) {
    const a = g.accessors[p.attributes.POSITION], d = a.normalized ? TEILER[a.componentType] : 1;
    lo = Math.min(lo, a.min[1] / d * s + t); hi = Math.max(hi, a.max[1] / d * s + t);
  }
  return [lo, hi];
}

const grob = lies('public/figuren/kampf/waffen.glb');
for (const stufe of [0, 1, 2, 3]) {
  const pfad = `public${feinePfad('klinge', stufe)}`, name = stufe === 3 ? 'Klinge3' : 'Klinge';
  pruefe(`${pfad} vorhanden`, existsSync(pfad));
  if (!existsSync(pfad)) continue;
  const g = lies(pfad), k = g.nodes.find(n => n.mesh !== undefined)!, alt = grob.nodes.find(n => n.name === name)!;
  const [lo, hi] = achse(g, k), [altLo, altHi] = achse(grob, alt);
  pruefe(`Klinge Stufe ${stufe}: Spitze wie ${name}`, Math.abs(lo - altLo) <= 0.01, `${lo.toFixed(3)} statt ${altLo.toFixed(3)}`);
  pruefe(`Klinge Stufe ${stufe}: Ende wie ${name}`, Math.abs(hi - altHi) <= 0.01, `${hi.toFixed(3)} statt ${altHi.toFixed(3)}`);
  pruefe(`Klinge Stufe ${stufe}: ungedreht`, !k.rotation || Math.abs(k.rotation[3]) > 0.9999);
  const masse = g.nodes.find(n => n.extras?.masse_kg)?.extras?.masse_kg ?? 0;
  pruefe(`Klinge Stufe ${stufe}: Masse in der Spanne`, masse >= 0.9 && masse <= (stufe === 3 ? 1.35 : 1.3), `${masse} kg`);
  const dreiecke = g.meshes[k.mesh!].primitives.reduce((s, p) => s + g.accessors[p.indices].count / 3, 0);
  pruefe(`Klinge Stufe ${stufe}: höchstens 6000 Dreiecke`, dreiecke <= 6000, `${dreiecke}`);
  const stahl = g.materials.find(m => /Steel/.test(m.name));
  pruefe(`Klinge Stufe ${stufe}: Stahl mit Farbe, Rauheit und Relief`, !!stahl?.normalTexture && !!stahl.pbrMetallicRoughness?.baseColorTexture && !!stahl.pbrMetallicRoughness.metallicRoughnessTexture);
}
pruefe('Stufe 9 lädt die höchste vorhandene', feinePfad('klinge', 9).endsWith('klinge-3.glb'));
pruefe('ohne Schalter aus', !WAFFENFEIN);

// Eine Hand aus Knochen: Fingerglieder 45 und 28 mm, einmal gestreckt, einmal um einen Griff gekrümmt
function hand(gekruemmt: boolean): THREE.Object3D {
  const h = new THREE.Object3D(); h.position.set(3, 1, -2); h.rotation.set(.4, 1.1, -.3);
  for (const [i, f] of ['middle', 'ring'].entries()) {
    let eltern = h;
    for (const [n, ort] of ([[0, .1, .02 * i], [gekruemmt ? .035 : 0, gekruemmt ? 0 : .045, 0], [gekruemmt ? 0 : 0, gekruemmt ? -.028 : .028, 0]] as const).entries()) {
      const g = new THREE.Object3D(); g.name = `${f}_0${n + 1}_r`; g.position.set(ort[0], ort[1], ort[2]); eltern.add(g); eltern = g;
    }
  }
  h.updateMatrixWorld(true);
  return h;
}
pruefe('gestreckte Finger sind keine Faust', faustmitte(hand(false)) === null);
const h = hand(true), waffe = new THREE.Group(), netz = new THREE.Mesh();
waffe.add(netz); h.add(waffe); waffe.position.set(.04, .02, .05); waffe.rotation.set(.2, -.5, 1.2);
const ortVorher = waffe.position.clone(), drehVorher = waffe.quaternion.clone();
const zeichne = () => netz.onBeforeRender(null as never, null as never, null as never, null as never, null as never, null as never);
const zurueck = fasseAn(waffe); zeichne(); h.updateMatrixWorld(true);
const mitte = faustmitte(h)!, a = new THREE.Vector3(0, 1, 0).applyQuaternion(waffe.quaternion);
const rest = mitte.clone().sub(waffe.position); rest.addScaledVector(a, -rest.dot(a));
pruefe('Griffachse geht durch die Faustmitte', rest.length() < 1e-6, `${(rest.length() * 1000).toFixed(2)} mm daneben`);
pruefe('verschoben nur quer zur Waffe', Math.abs(waffe.position.clone().sub(ortVorher).dot(a)) < 1e-9);
pruefe('nicht gedreht', waffe.quaternion.equals(drehVorher));
const nachher = waffe.position.clone(); zeichne();
pruefe('nur einmal gesetzt', waffe.position.equals(nachher));
zurueck();
pruefe('Rückweg stellt die alte Lage her', waffe.position.equals(ortVorher));

console.log(`waffenfein: ${bestanden} bestanden, ${gefallen} gefallen`);
if (gefallen) process.exit(1);
