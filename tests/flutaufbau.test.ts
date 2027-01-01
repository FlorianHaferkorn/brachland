/** D1788: Jede Region baut mit `?flut=1` auf. Die Szene plant dann dieselben Häuser zweimal, ehe der erste Garten steht; ohne eigene Halmkacheln je Hauslage brach sie dabei ab, und die ganze Welt blieb leer. */
import assert from 'node:assert/strict'; import { readdirSync, readFileSync } from 'node:fs'; import { test } from 'node:test'; import * as THREE from 'three';
Object.defineProperty(globalThis, 'location', { value: new URL('http://localhost/?weltlook=1&flut=1'), configurable: true });
const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js'), { MeshoptDecoder } = await import('three/examples/jsm/libs/meshopt_decoder.module.js');
const { entpackeWelt } = await import('../src/world/osm.js'), { baueHoehenfeld } = await import('../src/world/lod.js'), { baueFeldwegrelief } = await import('../src/world/feldwegrelief.js'), { treibholz } = await import('../src/world/treibholz.js');
const { hausauflage, ladeMusterhaeuser } = await import('../src/scenes/Hausmodell.js'), { krautMaterial } = await import('../src/scenes/Hofkraut.js'), { baueTerrain } = await import('../src/world/terrain.js'), { propsWieSzene } = await import('../src/world/szenenprops.js');
const lies = (p: string) => JSON.parse(readFileSync(p, 'utf8')), regionen = readdirSync('content/regions').filter(d => d.endsWith('.json') && !d.startsWith('_')).map(d => lies(`content/regions/${d}`));
const orte = new Map<string, { region: string; ort: [number, number] }>(readdirSync('content/orte').filter(d => d.endsWith('.json')).map(d => lies(`content/orte/${d}`)).map(o => [o.id, o])), blaetter = Object.fromEntries(readdirSync('content/hausblaetter').filter(d => d.endsWith('.json')).map(d => [d, lies(`content/hausblaetter/${d}`)]));
let gaerten = 0;

for (const region of regionen) test(`${region.id} baut mit flut=1 auf, auch wenn die Häuser zweimal geplant werden`, async t => {
  // Ersetzt sind nur der Transport und das leere Bildelement.
  const datei = (url: string) => Uint8Array.from(readFileSync('public' + url.split('?')[0])), lader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), g = globalThis as { self?: unknown; document?: unknown; createImageBitmap?: unknown }; g.createImageBitmap ??= () => new Promise(() => {}); // Bilder entpackt nur der Browser.
 
  if (!('self' in g)) { g.self = globalThis; t.after(() => { delete g.self; }); } t.after(() => { delete g.document; });
  t.mock.method(globalThis, 'fetch', async (url: string) => new Response(datei(url))); t.mock.method(GLTFLoader.prototype, 'loadAsync', async (url: string) => lader.parseAsync(datei(url).buffer, ''));
  t.mock.method(THREE.ImageLoader.prototype, 'load', (src: string, fertig: (bild: unknown) => void) => { queueMicrotask(() => fertig({ src, width: 1, height: 1 })); }); const warnungen = t.mock.method(console, 'warn', () => {});
  const welt = entpackeWelt(lies(`public/world/${region.id}.json`).welt), feld = baueHoehenfeld(welt, undefined, undefined, region.nahhoehen), [s, w, n, o] = welt.bbox; feld.feldwegrelief = baueFeldwegrelief(welt, feld);
  assert(propsWieSzene(welt, baueTerrain(welt), feld).length > 0); assert.equal(!!feld.staubecken, region.id === 'oental', 'Die Flut steht im Œntal'); if (feld.staubecken) assert(treibholz(feld).length > 0);
  const paket = await ladeMusterhaeuser(region.id, id => { const a = orte.get(id); return a && a.region === region.id ? [((a.ort[1] - w) / (o - w) - .5) * feld.breiteMeter, ((n - a.ort[0]) / (n - s) - .5) * feld.tiefeMeter] : undefined; }, blaetter, `?region=${region.id}&weltlook=1&flut=1`);
  assert.deepEqual(warnungen.mock.calls.map(c => c.arguments.join(' ')), []); if (!paket) return; t.after(() => paket.entsorge());
  g.document = { createElementNS: () => ({ addEventListener() {}, removeEventListener() {} }) };
  const plaene = [paket.aufstellen(welt, feld), paket.aufstellen(welt, feld)];
  for (const plan of plaene) { assert(plan?.haeuser.length); for (const haus of plan.haeuser) {
    assert(hausauflage(haus).dach.getAttribute('position').count > 0); const garten = haus.modell.garten; if (!garten) continue; gaerten++;
    const bau = garten.baue(haus.lage, plan.feld, { value: 0 }, false, () => {}, krautMaterial); let halme = 0;
    bau.gruppe.traverse(k => { if (!(k instanceof THREE.InstancedMesh)) return; assert(k.instanceMatrix.array.every(Number.isFinite), k.name); const kachel = k.geometry.getAttribute('aKachel'); if (kachel) { halme += k.instanceMatrix.count; assert((kachel.array as Float32Array).every(Number.isFinite)); } });
    assert(halme > 0, 'Halme'); bau.entsorge(); } }
});
test('Mindestens ein Garten wurde zweimal gebaut', () => assert(gaerten >= 2));
