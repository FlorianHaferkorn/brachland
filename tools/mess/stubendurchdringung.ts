/**
 * D1745, D1762: Stecken in den eingerichteten Räumen Möbel ineinander oder in der Wand, oder schwebt eines? Rechnerisch, ohne Browser.
 *
 *   node --import tsx tools/mess/stubendurchdringung.ts [dorf-foerster …]
 *
 * Jedes Möbel ist ein Stück, samt den Modellen aus `public/stuben`. Proben alle 3 cm auf seiner Oberfläche gelten als eingedrungen,
 * wenn sie in einem Körper eines anderen Stücks liegen (drei Strahlen, je ungerade Zahl von Schnitten); gemeldet wird die Tiefe ab
 * 3 mm. Teile desselben Möbels zählen nicht. Jedes Stück muss außerdem auf 6 mm an den Boden, die Wand oder ein anderes Stück heranreichen,
 * das selbst gehalten ist; lose Halme zählen nicht als Halt. Was so gewollt ist, steht mit Grund in `GEWOLLT`, alles andere lässt die Probe scheitern.
 */
import * as THREE from 'three';
import { readFileSync } from 'node:fs';
import { MeshBVH } from 'three-mesh-bvh';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { Stubenbau } from '../../src/world/stubenbau.js';
import { baueStube } from '../../src/world/stube.js';
import { baueEinrichtung, RAEUME } from '../../src/world/stubeneinrichtung.js';
// Welches Möbel ein Teil gehört, sagt der Aufrufstapel: `pritsche@Zeile:Spalte`.
Error.stackTraceLimit = 60;
const AB = .003;
/** Stück in Stück bis zu so vielen mm. */
const GEWOLLT: readonly [string, string, number, string][] = [
  ['scheibenflicken', 'raum', 17, 'im Fensterrahmen eingelassen'], ['flaschenofen', 'raum', 21, 'Ofenrohr durch die Wand'],
  ['ohne:Fransen', 'pritsche', 6, 'Deckensaum liegt auf dem Tuch'], ['sack', 'sack', 21, 'Säcke drücken sich ein'],
  ['tuerblatt', 'buecher', 5, 'aufgenagelte Leisten unter dem Buch'], ['MODELL kiste', 'MODELL kiste', 6, 'Deckelleiste unter der oberen Kiste'],
  ['frei', 'frei', 16, 'Etikett um die Dose'], ['topf', 'MODELL regal', 5, 'Henkel am Pfosten'],
  ['seil', 'haken', 6, 'Seil liegt im Haken'], ['haken', 'seil', 6, 'Seil liegt im Haken'],
];
let rot = 0;
const QUELLE = readFileSync('src/world/stubeneinrichtung.ts', 'utf8'), zeile = (text: string) => QUELLE.slice(0, QUELLE.indexOf(text)).split('\n').length;
// Was direkt im Raum gebaut wird, ohne eigene Funktion, heißt nach seiner Zeile `frei@…`.
const RAUM_AB = zeile('export const RAEUME'), RAUM_BIS = zeile('export function baueEinrichtung');
// Räume und Hausrat stehen in zwei Dateien; Zeilen zählen nur, wenn sie aus der Raumliste kommen.
const STUECKE = new Set([QUELLE, readFileSync('src/world/hausrat.ts', 'utf8')].flatMap(q => [...q.matchAll(/^(?:export )?function (\w+)/gm)].map(x => x[1]!)));
if (STUECKE.size < 80) throw new Error(`Nur ${STUECKE.size} Stückarten gefunden, die Probe wäre blind`);
const imRaum = (x: RegExpExecArray) => x[4]!.includes('stubeneinrichtung') && Number(x[2]) > RAUM_AB && Number(x[2]) < RAUM_BIS;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
interface Koerper { bvh: MeshBVH; geo: THREE.BufferGeometry; box: THREE.Box3; punkte: THREE.Vector3[] }
interface Stueck { name: string; k: Koerper[]; box: THREE.Box3 }
const R = [[.31, .83, .46], [-.72, .21, .66], [.55, -.4, -.73]].map(r => new THREE.Vector3(...r as [number, number, number]).normalize());
function koerper(g0: THREE.BufferGeometry, m: THREE.Matrix4): Koerper {
  const g = new THREE.BufferGeometry(); const q = g0.index ? g0.toNonIndexed() : g0.clone(); g.setAttribute('position', q.getAttribute('position').clone()); g.applyMatrix4(m); g.computeBoundingBox();
  const p = g.getAttribute('position'), punkte: THREE.Vector3[] = [], a = new THREE.Vector3(), b = a.clone(), c = a.clone();
  const n = p.count / 3, hoechstens = 1500, schritt = Math.max(1, Math.floor(n / hoechstens));
  for (let i = 0; i < n; i += schritt) { a.fromBufferAttribute(p, i * 3); b.fromBufferAttribute(p, i * 3 + 1); c.fromBufferAttribute(p, i * 3 + 2);
    const lang = Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a)), t = Math.min(24, Math.max(1, Math.ceil(lang / .03)));
    for (let u = 0; u <= t; u++) for (let v = 0; v <= t - u; v++) punkte.push(a.clone().multiplyScalar(u / t).addScaledVector(b, v / t).addScaledVector(c, 1 - (u + v) / t)); }
  return { bvh: new MeshBVH(g), geo: g, box: g.boundingBox!.clone(), punkte };
}
const ray = new THREE.Ray();
function tiefe(p: THREE.Vector3, k: Koerper): number {
  if (!k.box.containsPoint(p)) return 0;
  ray.origin.copy(p);
  for (const r of R) { ray.direction.copy(r); const h = k.bvh.raycast(ray, THREE.DoubleSide); const d = new Set(h.map(x => Math.round(x.distance * 1e6))); if (d.size % 2 === 0) return 0; }
  return k.bvh.closestPointToPoint(p)!.distance;
}
for (const id of (process.argv.length > 2 ? process.argv.slice(2) : Object.keys(RAEUME))) {
  const art = JSON.parse(readFileSync(`content/orte/${id}.json`, 'utf8')).innen, stube = baueStube(art, id);
  const herkunft = new Map<THREE.Object3D, string>(), alt = Stubenbau.prototype.teil;
  Stubenbau.prototype.teil = function (this: any, ...a: any[]) { const n = (alt as any).apply(this, a); 
    const f = new Error().stack!.split('\n').slice(2).map(z => { const x = /at (?:new )?(?:Object\.)?([\w.<>-]+)? ?\(?.*?:(\d+):(\d+)\)?$/.exec(z); x?.push(z); return x; }).filter(Boolean) as RegExpExecArray[];
    let i = -1; f.forEach((x, j) => { if (STUECKE.has(x[1]!) && !['stelle', 'lehne', 'baueEinrichtung'].includes(x[1]!)) i = j; });
    herkunft.set(n, i < 0 ? 'frei@' + (f.find(imRaum)?.[2] ?? '?') + ':' + (f.find(imRaum)?.[3] ?? '') : ['wohnraum', 'bretterraum'].includes(f[i][1]) ? 'raum' : `${f[i][1]}@${f[i + 1]?.[2]}:${f[i + 1]?.[3]}`); return n; } as any;
  const { bau, plaetze, stand } = baueEinrichtung(art, id, stube.fenster); Stubenbau.prototype.teil = alt; bau.gruppe.updateMatrixWorld(true);
  const st = new Map<string, Stueck>();
  const dazu = (n: string, k: Koerper) => { const s = st.get(n) ?? { name: n, k: [], box: new THREE.Box3() }; s.k.push(k); s.box.union(k.box); st.set(n, s); };
  bau.gruppe.traverse(o => { if (!(o instanceof THREE.Mesh)) return; let w: THREE.Object3D | null = o, n: string | undefined; while (w && !(n = herkunft.get(w))) w = w.parent;
    // Flach aufliegende Zeichnung statt Körper: Rostfahnen der Nägel und der Schmutzfilm in der Scheibe.
    if (o.name === 'Halme' || o.name === 'Streu' || o.name === 'Naegel' || o.name === 'Scheibenschmutz' || o.userData.draussen) return;
    if (o instanceof THREE.InstancedMesh) { const m = new THREE.Matrix4(); for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m); dazu(n ?? 'ohne:' + o.name, koerper(o.geometry, m.premultiply(o.matrixWorld))); } }
    else dazu(n ?? 'ohne:' + o.name + o.geometry.type, koerper(o.geometry, o.matrixWorld)); });
  for (const [i, [name, x, y, z, w = 0]] of plaetze.entries()) { const d = await io.read(`public/stuben/${name}.glb`), platz = new THREE.Matrix4().makeRotationY(w).setPosition(x, y, z).premultiply(stand[i]!);
    for (const n of d.getRoot().listNodes()) { const m = n.getMesh(); if (!m) continue; const welt = new THREE.Matrix4().fromArray(n.getWorldMatrix()).premultiply(platz);
      for (const pr of m.listPrimitives()) { const g = new THREE.BufferGeometry(); const at = pr.getAttribute('POSITION')!, f = new Float32Array(at.getCount() * 3), e: number[] = []; for (let q = 0; q < at.getCount(); q++) { at.getElement(q, e); f.set(e.slice(0, 3), q * 3); } g.setAttribute('position', new THREE.BufferAttribute(f, 3)); if (pr.getIndices()) g.setIndex(Array.from(pr.getIndices()!.getArray()!)); dazu(`MODELL ${name}#${i}`, koerper(g, welt)); } } }
  const l = [...st.values()]; console.log(`== ${id}: ${l.length} Stücke, ${l.reduce((n, s) => n + s.k.length, 0)} Teile`);
  // Halt: vom Raum aus über alles, was sich auf 6 mm nahekommt.
  const nah = (a: Stueck, c: Stueck) => { const weit = a.box.clone().expandByScalar(.006); if (!weit.intersectsBox(c.box)) return false;
    for (const x of a.k) for (const y of c.k) { if (!x.box.clone().expandByScalar(.006).intersectsBox(y.box)) continue; for (const [p, k] of [[x.punkte, y], [y.punkte, x]] as const) for (const q of p) if (k.box.distanceToPoint(q) <= .006 && k.bvh.closestPointToPoint(q, {} as never, 0, .006)) return true; } return false; };
  const gehalten = new Set(l.filter(s => s.name === 'raum')), offen = [...gehalten];
  while (offen.length) { const s = offen.pop()!; for (const u of l) if (!gehalten.has(u) && nah(u, s)) { gehalten.add(u); offen.push(u); } }
  for (const s of l) if (!gehalten.has(s) && !s.name.startsWith('ohne:')) { rot++; console.log(`  SCHWEBT  ${s.name}, Unterkante ${(s.box.min.y * 1000).toFixed(0)} mm, bei ${s.box.getCenter(new THREE.Vector3()).toArray().map(v => v.toFixed(2))}`); }
  for (let i = 0; i < l.length; i++) for (let j = 0; j < l.length; j++) { if (i === j || !l[i].box.intersectsBox(l[j].box) || l[i].name === 'raum') continue;
    // Eine gefallene Decke ist eine offene Bahn ohne Inneres: Was unter ihr liegt, steckt nicht in ihr. Umgekehrt zählt jeder ihrer Punkte in einem anderen Stück.
    if (l[j].name.startsWith('MODELL tuch/')) continue;
    let best = 0, wo = new THREE.Vector3(), zahl = 0;
    for (const a of l[i].k) for (const b of l[j].k) { if (!a.box.intersectsBox(b.box)) continue; for (const p of a.punkte) { const t = tiefe(p, b); if (t > AB) zahl++; if (t > best) { best = t; wo.copy(p); } } }
    if (best <= AB) continue;
    const ok = GEWOLLT.find(([a, b, mm]) => l[i].name.startsWith(a) && l[j].name.startsWith(b) && best * 1000 <= mm); if (!ok) rot++;
    console.log(`  ${ok ? 'gewollt' : 'STECKT '} ${l[i].name} in ${l[j].name}: ${(best * 1000).toFixed(0)} mm bei ${wo.toArray().map(v => v.toFixed(2))} (${zahl} Punkte)${ok ? ' · ' + ok[3] : ''}`); }
}
console.log(rot ? `${rot} Stellen stecken ineinander oder schweben` : 'Kein Möbel steckt in einem anderen, keines schwebt');
process.exit(rot ? 1 : 0);
