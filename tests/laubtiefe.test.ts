/** D1851: Der Tiefendurchgang des Laubs folgt seinem Netz und lässt ohne ihn alles beim Alten. */
import assert from 'node:assert/strict';
import { BoxGeometry, EqualDepth, Frustum, Group, InstancedMesh, LessEqualDepth, Matrix4, Mesh, MeshStandardMaterial, PerspectiveCamera, Scene, ShaderLib, type Material, type WebGLRenderer } from 'three';
import { mitLaubtiefe, nurTiefe, richteLaubtiefeEin } from '../src/world/laubtiefe.js';

// Der Schnitt liegt hinter jedem Ausschnitt von three und behält sie alle.
const voll = ShaderLib.standard.fragmentShader, kurz = nurTiefe(voll);
for (const teil of ['clipping_planes_fragment', 'map_fragment', 'alphatest_fragment', 'alphahash_fragment']) assert.ok(kurz.includes(`#include <${teil}>`), teil);
assert.ok(!kurz.includes('lights_fragment_begin'), 'ohne Licht');
const spaet = voll.replace('#include <opaque_fragment>', 'if (x) discard;\n#include <opaque_fragment>');
assert.equal(nurTiefe(spaet), spaet, 'ein später Ausschnitt bleibt erhalten');

const szene = new Scene(), gruppe = new Group(), stoff = new MeshStandardMaterial({ alphaTest: .5 }); gruppe.position.set(5, 0, 0); szene.add(gruppe);
stoff.defines = { ...stoff.defines, KRONENFORM: 1 };
let gebaut = 0, gesetzt = 0; stoff.onBeforeCompile = s => { gebaut++; s.fragmentShader = s.fragmentShader.replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (loch) discard;'); };
stoff.onBeforeRender = () => { gesetzt++; };
const baum = new InstancedMesh(new BoxGeometry(), stoff, 8); baum.name = 'baum:laubbaum:1:mittel'; baum.count = 3; baum.frustumCulled = false; gruppe.add(baum);
const krone = new Mesh(new BoxGeometry(), new MeshStandardMaterial({ alphaTest: .5 })); krone.name = 'island_tree_01_2'; szene.add(krone);
const holz = new Mesh(new BoxGeometry(), new MeshStandardMaterial()); holz.name = 'island_tree_01'; szene.add(holz);
assert.equal(richteLaubtiefeEin(szene), 0, 'Vorgabe aus'); assert.equal(richteLaubtiefeEin(szene, 'aus', 'aus'), 0); assert.equal(baum.children.length, 0, 'aus heißt unverändert'); assert.equal(baum.renderOrder, 0);
assert.equal(richteLaubtiefeEin(szene, 'tiefe', 'aus'), 1); assert.equal(krone.children.length, 0, 'getrennt schaltbar');
assert.equal(richteLaubtiefeEin(szene, 'tiefe', 'tiefe'), 1); assert.equal(holz.children.length, 0, 'Holz ohne Ausschnitt bleibt');
assert.equal(richteLaubtiefeEin(szene, 'tiefe', 'tiefe'), 0, 'kein zweites Mal'); assert.equal(mitLaubtiefe(baum), null);

const kind = baum.children[0] as InstancedMesh, tief = kind.material as MeshStandardMaterial, kamera = new PerspectiveCamera(), spiegel = new PerspectiveCamera(), gl = {} as WebGLRenderer, f = new Frustum().setFromProjectionMatrix(new Matrix4());
assert.ok(0 < kind.renderOrder && kind.renderOrder < baum.renderOrder && baum.renderOrder < 1, 'nach den festen Körpern, erst Tiefe, dann Farbe, vor dem Kraut');
assert.equal(tief.colorWrite, false); assert.equal(tief.depthWrite, true); assert.equal(kind.castShadow, false); assert.equal(tief.defines!.KRONENFORM, 1, 'Kronenform bleibt');
const bau = (m: Material) => { const s = { vertexShader: ShaderLib.standard.vertexShader, fragmentShader: voll, uniforms: {} }; m.onBeforeCompile(s as never, gl); return s; };
const a = bau(stoff), b = bau(tief);
assert.equal(gebaut, 2); assert.equal(a.vertexShader, b.vertexShader, 'gleiche Lage in beiden Durchgängen'); assert.ok(a.vertexShader.startsWith('invariant gl_Position;'));
assert.ok(b.fragmentShader.includes('if (loch) discard;') && a.fragmentShader.startsWith(b.fragmentShader.slice(0, 400))); assert.notEqual(stoff.customProgramCacheKey(), tief.customProgramCacheKey());
tief.onBeforeRender(gl, szene, kamera, baum.geometry, baum, null as never); assert.equal(gesetzt, 1, 'Werte je Bild gelten auch für die Tiefe');

// Anzahl, Lagen und Ebenen folgen.
baum.count = 7; assert.equal(kind.intersectsFrustum(f), true); assert.equal(kind.count, 7); assert.equal(kind.instanceMatrix, baum.instanceMatrix);
baum.count = 0; assert.equal(kind.intersectsFrustum(f), false); baum.count = 5;
baum.frustumCulled = true; baum.intersectsFrustum = () => false; assert.equal(kind.intersectsFrustum(f), false); baum.frustumCulled = false; kind.intersectsFrustum(f);
baum.layers.set(7); assert.equal(kind.layers.mask, baum.layers.mask); szene.updateMatrixWorld(true); assert.equal(kind.matrixWorld.elements[12], 5);
const neu = new MeshStandardMaterial({ alphaTest: .5 }); baum.material = neu; kind.intersectsFrustum(f); assert.notEqual(kind.material, tief, 'neuer Stoff, neue Tiefe'); baum.material = stoff; kind.intersectsFrustum(f); assert.equal(kind.material, tief);

// Nur hinter dem eigenen Tiefendurchgang derselben Kamera wird auf Gleichheit geprüft, danach gilt der alte Stand.
const farbe = (k: PerspectiveCamera) => { baum.onBeforeRender(gl, szene, k, baum.geometry, stoff, null as never); const r = [stoff.depthFunc, stoff.depthWrite]; baum.onAfterRender(gl, szene, k, baum.geometry, stoff, null as never); return r; };
assert.deepEqual(farbe(kamera), [LessEqualDepth, true], 'ohne Tiefe wie bisher');
kind.onBeforeRender(gl, szene, kamera, baum.geometry, tief, null as never); assert.deepEqual(farbe(kamera), [EqualDepth, false]);
assert.deepEqual([stoff.depthFunc, stoff.depthWrite], [LessEqualDepth, true]); assert.deepEqual(farbe(kamera), [LessEqualDepth, true]);
kind.onBeforeRender(gl, szene, kamera, baum.geometry, tief, null as never); assert.deepEqual(farbe(spiegel), [LessEqualDepth, true], 'andere Kamera');
const spaet2 = new Mesh(new BoxGeometry(), new MeshStandardMaterial()); spaet2.name = 'baum:nadelbaum:1:fern'; szene.add(spaet2);
assert.equal(richteLaubtiefeEin(szene, 'rang', 'aus'), 1); assert.equal(spaet2.children.length, 0, 'nur die Reihenfolge'); assert.ok(spaet2.renderOrder > 0); assert.equal(richteLaubtiefeEin(szene, 'rang', 'aus'), 0);
let weg = 0; tief.addEventListener('dispose', () => weg++); stoff.dispose(); assert.equal(weg, 1);
console.log('laubtiefe: ok');
