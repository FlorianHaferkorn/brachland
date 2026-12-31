/**
 * D1745, D1762, D1763: Welches Möbel gehört zu welchem Teil? Baut einen eingerichteten Raum ohne Browser und nennt jedes Teil nach der
 * Funktion, die es gebaut hat. Gemeinsame Grundlage von `stubendurchdringung.ts` und `raumabgleich.ts`.
 */
import * as THREE from 'three';
import { readFileSync } from 'node:fs';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { Stubenbau } from '../../src/world/stubenbau.js';
import { baueStube } from '../../src/world/stube.js';
import { baueEinrichtung, platzlage } from '../../src/world/stubeneinrichtung.js';
import { baueWirtsstube } from '../../src/world/wirtsstube.js';
import { baueLangenSaal } from '../../src/world/saal.js';
/** D1801: Schlüssel des langen Saals; Ortsdatei und kurzer Saal heißen `terrasse-saal`. */
export const LANGSAAL = 'terrasse-saal-lang';
// Welches Möbel ein Teil gehört, sagt der Aufrufstapel: `pritsche@Zeile:Spalte`.
Error.stackTraceLimit = 60;
const QUELLE = readFileSync('src/world/stubeneinrichtung.ts', 'utf8'), zeile = (text: string) => QUELLE.slice(0, QUELLE.indexOf(text)).split('\n').length;
// Was direkt im Raum gebaut wird, ohne eigene Funktion, heißt nach seiner Zeile `frei@…`.
const RAUM_AB = zeile('export const RAEUME'), RAUM_BIS = zeile('export function baueEinrichtung');
// Räume und Hausrat stehen in zwei Dateien; Zeilen zählen nur, wenn sie aus der Raumliste kommen.
const STUECKE = new Set([QUELLE, ...['hausrat', 'wandbelag', 'wirtsstube', 'saal'].map(n => readFileSync(`src/world/${n}.ts`, 'utf8'))].flatMap(q => [...q.matchAll(/^(?:export )?function\*? (\w+)/gm)].map(x => x[1]!)));
if (STUECKE.size < 80) throw new Error(`Nur ${STUECKE.size} Stückarten gefunden, die Probe wäre blind`);
const imRaum = (x: RegExpExecArray) => x[4]!.includes('stubeneinrichtung') && Number(x[2]) > RAUM_AB && Number(x[2]) < RAUM_BIS;
/** Gehört zum Haus, nicht zur Einrichtung. */
const HUELLE = ['wohnraum', 'bretterraum', 'belag', 'putzwand', 'oelsockel', 'kachelspiegel', 'fliesenboden', 'bogenfenster', 'dielen', 'belagschritte', 'putzschritte', 'sockelschritte', 'kachelschritte', 'fliesenschritte'], SAALHUELLE = ['boden', 'bretterhimmel', 'waende'];
// Karten auf Leinwänden zählen hier nicht, nur Körper.
const stift: unknown = new Proxy(function () {}, { get: (_, k) => k === Symbol.toPrimitive ? () => 0 : stift, set: () => true, apply: () => stift });
(globalThis as { document?: unknown }).document ??= { createElement: () => ({ getContext: () => stift }) };
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
export const ortsakte = (id: string) => JSON.parse(readFileSync(`content/orte/${id === LANGSAAL ? 'terrasse-saal' : id}.json`, 'utf8'));

/** Jedes sichtbare Teil des Raums: Name des Stücks, Netz, Lage. Rostfahnen, Halme und Schmutzfilm sind Zeichnung, kein Körper. */
export async function raumteile(id: string): Promise<{ name: string; geo: THREE.BufferGeometry; lage: THREE.Matrix4 }[]> {
  const art = ortsakte(id).innen, wirt = id === 'dorf-wirt', lang = id === LANGSAAL, imBau = (x: RegExpExecArray) => lang ? x[4]!.includes('world/saal.ts') : imRaum(x);
  const herkunft = new Map<THREE.Object3D, string>(), alt = Stubenbau.prototype.teil;
  Stubenbau.prototype.teil = function (this: any, ...a: any[]) { const n = (alt as any).apply(this, a);
    const f = new Error().stack!.split('\n').slice(2).map(z => { const x = /at (?:new )?(?:Object\.)?([\w.<>-]+)? ?\(?.*?:(\d+):(\d+)\)?$/.exec(z); x?.push(z); return x; }).filter(Boolean) as RegExpExecArray[];
    let i = -1; f.forEach((x, j) => { if (STUECKE.has(x[1]!) && !['stelle', 'lehne', 'baueEinrichtung', 'baueWirtsstube', 'baueLangenSaal', 'bauschritte', 'einrichtungsschritte', 'stellschritte', 'verzugsschritte', 'schneide'].includes(x[1]!)) i = j; });
    herkunft.set(n, i < 0 && wirt ? 'raum' : i < 0 ? 'frei@' + (f.find(imBau)?.[2] ?? '?') + ':' + (f.find(imBau)?.[3] ?? '') : (lang ? SAALHUELLE : HUELLE).includes(f[i]![1]!) ? 'raum' : `${f[i]![1]}@${f[i + 1]?.[2]}:${f[i + 1]?.[3]}`); return n; } as any;
  const { bau, plaetze, stand } = wirt ? baueWirtsstube(.5, 0, false, true) : lang ? baueLangenSaal(.5) : baueEinrichtung(art, id, baueStube(art, id).fenster); Stubenbau.prototype.teil = alt; bau.gruppe.updateMatrixWorld(true);
  const teile: { name: string; geo: THREE.BufferGeometry; lage: THREE.Matrix4 }[] = [];
  bau.gruppe.traverse(o => { if (!(o instanceof THREE.Mesh)) return; let w: THREE.Object3D | null = o, n: string | undefined; while (w && !(n = herkunft.get(w))) w = w.parent;
    if (o.name === 'Halme' || o.name === 'Streu' || o.name === 'Naegel' || o.name === 'Scheibenschmutz' || o.name === 'Ausblick' || o.userData.draussen) return;
    if (o instanceof THREE.InstancedMesh) for (let i = 0; i < o.count; i++) { const m = new THREE.Matrix4(); o.getMatrixAt(i, m); teile.push({ name: n ?? 'ohne:' + o.name, geo: o.geometry, lage: m.premultiply(o.matrixWorld) }); }
    else teile.push({ name: n ?? 'ohne:' + o.name + o.geometry.type, geo: o.geometry, lage: o.matrixWorld }); });
  for (const [i, p] of plaetze.entries()) { const d = await io.read(`public/stuben/${p[0]}.glb`), [name] = p, platz = platzlage(p).premultiply(stand[i]!);
    for (const n of d.getRoot().listNodes()) { const m = n.getMesh(); if (!m) continue; const welt = new THREE.Matrix4().fromArray(n.getWorldMatrix()).premultiply(platz);
      for (const pr of m.listPrimitives()) { const g = new THREE.BufferGeometry(), at = pr.getAttribute('POSITION')!, f = new Float32Array(at.getCount() * 3), e: number[] = []; for (let q = 0; q < at.getCount(); q++) { at.getElement(q, e); f.set(e.slice(0, 3), q * 3); } g.setAttribute('position', new THREE.BufferAttribute(f, 3)); if (pr.getIndices()) g.setIndex(Array.from(pr.getIndices()!.getArray()!)); teile.push({ name: `MODELL ${name}#${i}`, geo: g, lage: welt }); } } }
  return teile;
}
