/** D1690 · Schnitt → Haut → Bindung → GLB. Keine Dateien oder Bilder aus der Schneiderei erforderlich. */
import assert from 'node:assert/strict';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import * as T from 'three';
import sharp from 'sharp';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { readFile } from 'node:fs/promises';
import { haltungFuer, menschlicheMasse } from '../src/spieler/koerpermass.ts';
import { drehtMit, manschettenanteile } from '../src/spieler/unterarm.ts';
import { zugausgleich } from '../tools/schneiderei/zugausgleich.mjs';
import { deckung, einkleiden, hautsuche, hemdrand, normiere, rueckbindung, schnitt, skelett, uebertrage } from '../tools/schneiderei/einkleiden.mjs';

await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const v = (x, y, z) => new T.Vector3(x, y, z), vorn = v(0, 0, -1);
const punkt = (b, w = 1) => [[b, w]];
const nah = (a, b, eps = 1e-6) => assert(Math.abs(a - b) < eps, a + ' statt ' + b);

for (const s of [0, .35, .72, .87, 1]) {
  const anteile = manschettenanteile(s);
  nah(anteile.reduce((a, b) => a + b), 1);
  if (s >= .72) nah(anteile[2], 1);
}

// Die nähere der zwei Ebenen zeigt weg. Die Gewichte müssen vom Lot auf
// die vordere Fläche stammen, die nächste Ecke allein hätte Gewicht 1.
const dreieck = z => [v(0, 0, z), v(0, 1, z), v(1, 0, z)];
// Ein Gelenk verschiebt die Spitze eines 10-mm-Dreiecks um 12 mm.
// Zwei starre Punkte bleiben an der Naht, der dritte darf nachgeben.
{
  const punkte = dreieck(0).map((p, i) => ({
    p: p.multiplyScalar(.01), b: i === 2 ? ['a', 'b'] : ['a'], g: punkt(i === 2 ? 'b' : 'a'),
  }));
  const lage = x => new Map([['a', new T.Matrix4()], ['b', new T.Matrix4().makeTranslation(x, 0, 0)]]);
  zugausgleich([{ name: 'hemd-passe', punkte, I: [0, 1, 2] }], { lagen: [lage(0), lage(.012)], arm: {} });
  assert.deepEqual(punkte[0].g, punkt('a'));
  assert.deepEqual(punkte[1].g, punkt('a'));
  const w = new Map(punkte[2].g);
  nah(w.get('a') + w.get('b'), 1);
  assert(w.get('b') >= 0 && .012 * w.get('b') <= .006);
}
const basis = {
  P: [...dreieck(0), ...dreieck(-.009)], I: [0, 1, 2, 3, 5, 4],
  G: ['spine_01', 'spine_02', 'spine_03', 'pelvis', 'pelvis', 'pelvis'].map(b => punkt(b)),
};
const g = new Map(hautsuche(basis)(v(.3, .2, -.01), vorn, () => true));
nah(g.get('spine_01'), .5); nah(g.get('spine_02'), .2); nah(g.get('spine_03'), .3);
assert.throws(() => normiere([]));
const vier = normiere([1, 2, 3, 4, 5].map(b => [b, b]));
assert.equal(vier.length, 4); nah(vier.reduce((s, [, w]) => s + w, 0), 1);

const stueck = (name, P) => ({ name, art: name.split('-')[0], P, N: P.map(() => vorn.clone()), I: [0, 1, 2] });
const unter = deckung([stueck('weste-vorderteil-p', dreieck(-.01))], 'weste', .018);
assert(unter(v(.3, .2, 0), vorn));
assert(!unter(v(.01, .2, 0), vorn), '18 mm Überdeckung schützen den Rand');

const haut = { P: [], I: [], G: [] };
for (const [x, y, b] of [[-.19, 1.24, 'upperarm_l'], [-.1, 1.25, 'spine_03'], [-.11, .42, 'calf_l'],
  [0, 1.45, 'neck_01'], [-.25, .92, 'lowerarm_l']]) {
  const i = haut.P.length;
  haut.P.push(v(x - .1, y - .1, 0), v(x, y + .1, 0), v(x + .1, y - .1, 0));
  haut.I.push(i, i + 1, i + 2);
  haut.G.push(...Array.from({ length: 3 }, () => punkt(b)));
}
const probe = (x, y, z) => [v(x, y, z), v(x, y + .02, z), v(x + .02, y, z)];
const teile = [stueck('hemd-aermel-p', probe(-.19, 1.24, -.01)), stueck('hemd-vorderteil-p', probe(-.1, 1.25, -.01)),
  stueck('hemd-manschette-p', probe(-.26, .9, -.06)), stueck('hemd-steg', probe(0, 1.45, -.04)),
  stueck('hose-bund', probe(.04, 1, -.1)), stueck('hose-besatz-lederguertel', probe(.04, 1, -.11)),
  stueck('weste-vorderteil-p', probe(-.1, 1.25, -.02)), stueck('hose-vorderteil-p', probe(-.11, .42, -.05))];
uebertrage(teile, haut);
for (const [i, b] of ['upperarm_l', 'spine_03', 'lowerarm_l', 'neck_01', 'pelvis', 'pelvis', 'spine_03', 'calf_l'].entries()) {
  for (const g of teile[i].G) assert.deepEqual(g, punkt(b));
}

// Die Naht ist gegenüber der Weltmitte versetzt. Kein Wechsel zum
// anderen Bein an x=0, auch wenn dort die andere Hautseite näher liegt.
const bein = stueck('hose-vorderteil-p', probe(.001, .42, -.05));
const beinHaut = { P: [...probe(.001, .42, 0), ...probe(.001, .42, -.04)], I: [0,1,2,3,4,5],
  G: ['calf_l','calf_l','calf_l','calf_r','calf_r','calf_r'].map(b => punkt(b)) };
uebertrage([bein], beinHaut);
assert(bein.G.every(g => g[0][0] === 'calf_l'));

// Leinen und Loden liegen auf verschiedenen Seiten einer künstlichen
// Hautfalte. Die Weste muss die Bindung der Hemdbahn übernehmen.
const loden = stueck('weste-vorderteil-p', probe(.1, .2, -.031));
const leinen = stueck('hemd-vorderteil-p', probe(.1, .2, -.001));
uebertrage([leinen,loden], { ...beinHaut, P: [...dreieck(0), ...dreieck(-.03)],
  G: ['spine_02','spine_02','spine_02','spine_03','spine_03','spine_03'].map(b => punkt(b)) });
assert.deepEqual(loden.G, leinen.G);
assert.deepEqual(loden.G[0], punkt('spine_02'));

// An der offenen Vorderkante ist der erste Punkt frei. Über den Stoff
// gemessen bleiben 25 mm einschließlich des überspannenden Dreiecks.
const streifen = stueck('hemd-vorderteil-p', []);
streifen.I = [];
for (let i = 0; i < 7; i++) {
  for (const y of [1.2, 1.21]) streifen.P.push(v(.04 + i * .01, y, -.12));
  const k = 2 * i;
  if (i) streifen.I.push(k - 2, k - 1, k, k, k - 1, k + 1);
}
streifen.punkte = streifen.P.map(p => ({ p, zonen: new Set(['rumpf']), nachbarn: new Set() }));
for (let i = 0; i < streifen.I.length; i += 3) {
  const f = streifen.I.slice(i, i + 3).map(k => streifen.punkte[k]);
  for (const a of f) for (const b of f) if (a !== b) a.nachbarn.add(b);
}
const decke = stueck('weste-vorderteil-p', [v(.048, 1, -.13), v(.048, 1.5, -.13), v(.4, 1, -.13)]);
const vorher = streifen.P.map(p => p.clone());
hemdrand([streifen, decke]);
nah(streifen.P[0].distanceTo(vorher[0]), 0);
nah(streifen.P[4].distanceTo(vorher[4]), .003);
assert.equal(Math.max(...streifen.I), 7);

// Derselbe Streifen entlang der Ärmelnaht liegt im Stand ganz unter
// der Weste. Beim Rückschwung muss seine seitliche Deckung bleiben.
for (const e of streifen.punkte) e.p.x += .10;
streifen.P = streifen.punkte.map(e => e.p);
const mitArm = [...streifen.I];
hemdrand([streifen, decke, stueck('hemd-aermel-p', probe(.18, 1.21, 0))]);
assert.deepEqual(streifen.I, mitArm);

// Zwei Knöpfe im selben Netz, aber an verschiedenen Teilen der Wirbelsäule.
// Eine starre Komponente hat an allen drei Punkten dieselbe Drehung.
const knoepfe = stueck('weste-besatz-sieben-hornknoepfe',
  [...probe(.05, .01, -.01), ...probe(.05, .8, -.01)]);
knoepfe.I.push(3, 4, 5);
uebertrage([knoepfe], basis);
for (let i = 0; i < 6; i++) assert.deepEqual(knoepfe.G[i], punkt(i < 3 ? 'spine_01' : 'spine_02'));

// An der Schulter darf sich auch bei getrennten UV-Inseln kein Spalt öffnen.
const aermel = stueck('hemd-aermel-p', probe(-.19, 1.24, -.01));
const brust = stueck('hemd-vorderteil-p', [aermel.P[0].clone(), ...probe(-.1, 1.25, -.01).slice(1)]);
uebertrage([brust, aermel], haut);
assert.deepEqual(aermel.G[0], punkt('clavicle_l'));
assert.deepEqual(brust.G[0], aermel.G[0]);
assert(aermel.G.flat().every(([b]) => !b.startsWith('spine')));
assert(brust.G.flat().every(([b]) => !b.includes('arm')));

const d = await io.read('public/figuren/held/m-foerster-fein.glb'), rig = await skelett(d);
const P = [v(-.25, .9, -.08), v(.1, .45, .05), v(.14, 1.3, 0)];
const N = P.map(() => v(.2, .5, -.8).normalize());
const G = [punkt('lowerarm_l'), [['thigh_r', .3], ['calf_r', .7]], [['spine_03', .7], ['clavicle_r', .3]]];
const { bindung, normale } = rueckbindung(rig, P, N, G), m = rig.ziehe(bindung, G);
for (let i = 0; i < P.length; i++) {
  const ort = m.getVertexPosition(i, new T.Vector3());
  nah(ort.distanceTo(P[i]), 0, .000002);
  const ende = m.applyBoneTransform(i, new T.Vector3().fromBufferAttribute(m.geometry.attributes.position, i).add(normale[i]));
  nah(ende.sub(ort).normalize().distanceTo(N[i]), 0, .000002);
}

// Wie Blender mit +Z nach vorn, zwei UV-Sätzen und einem Netz je Bahn.
const glb = new Document(), szene = glb.createScene(), puffer = glb.createBuffer();
const feld = (art, werte) => glb.createAccessor().setBuffer(puffer).setType(art).setArray(werte);
for (const { name, P, I } of teile) {
  const p = glb.createPrimitive().setIndices(feld('SCALAR', Uint16Array.from(I)))
    .setAttribute('POSITION', feld('VEC3', Float32Array.from(P.flatMap(p => [-p.x, p.y, -p.z]))))
    .setAttribute('NORMAL', feld('VEC3', Float32Array.from(P.flatMap(() => [0, 0, 1]))))
    .setAttribute('TEXCOORD_0', feld('VEC2', Float32Array.from([0, 0, .2, 0, 0, .2])))
    .setAttribute('TEXCOORD_1', feld('VEC2', Float32Array.from([0, 0, -.02, 0, 0, .02])));
  szene.addChild(glb.createNode(name).setMesh(glb.createMesh().addPrimitive(p)));
}
const bilder = { breite: 4, farbe: Buffer.alloc(48, 120), normale: Buffer.alloc(48, 128),
  maske: Buffer.from(Array.from({ length: 16 }, (_, i) => i % 7 * 40)), orm: Buffer.alloc(48, 220) };
const { fein, weit } = await einkleiden(schnitt(glb), bilder, () => haut);
const nahmodell = (await io.readBinary(fein)).getRoot(), fernmodell = (await io.readBinary(weit)).getRoot();
const primitive = (d, name) => d.listNodes().find(n => n.getName() === name).getMesh().listPrimitives()[0];
assert.equal(nahmodell.listMeshes().length, 5); assert.equal(fernmodell.listMeshes().length, 2);
assert(primitive(nahmodell, 'Kopf').listTargets().length > 1);
assert(primitive(nahmodell, 'Haar_Long').getAttribute('_STRICH'));
assert.deepEqual(primitive(nahmodell, 'Schattenhuelle').getIndices().getArray(), primitive(fernmodell, 'Schattenhuelle').getIndices().getArray());
const stoff = primitive(nahmodell, 'SchneiderKleid'), mat = stoff.getMaterial();
assert.equal(mat.getName(), 'Schneider');
assert(mat.getOcclusionTexture() === mat.getMetallicRoughnessTexture(), 'ORM doppelt oder fehlt');
assert(stoff.getAttribute('TEXCOORD_1').getMin([])[0] < 0);
const schuh = primitive(nahmodell, 'Stiefel_Feet'), vorherSchuh = primitive(d.getRoot(), 'Magd_Kleid_Feet');
assert.deepEqual([...new Set(schuh.getAttribute('_LAGE').getArray().map(Math.round))].sort(), [2, 4]);
assert.equal(schuh.getMaterial().getName(), 'Brachland Lagenstoff');
assert.deepEqual(schuh.listSemantics().sort(), vorherSchuh.listSemantics().sort());
for (const kanal of ['getBaseColorTexture', 'getNormalTexture', 'getMetallicRoughnessTexture']) {
  assert.deepEqual(schuh.getMaterial()[kanal]().getImage(), vorherSchuh.getMaterial()[kanal]().getImage());
}
assert.deepEqual([...await sharp(mat.getEmissiveTexture().getImage()).extractChannel(0).raw().toBuffer()], [...bilder.maske]);
assert(nahmodell.listTextures().every(t => t.getMimeType() === 'image/webp'));
const w = stoff.getAttribute('WEIGHTS_0');
for (let i = 0; i < w.getCount(); i++) nah(w.getElement(i, []).reduce((a, b) => a + b), 1);
// Der Spiel-Lader liest die WebP-Verweise ohne Browser. Auch nach dem
// Packen und den beiden Umbauten muss die Vorderseite in der Standlage sein.
const lader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
lader.register(parser => {
  parser.loadTextureImage = async () => new T.Texture();
  return { name: 'Schnittprobe' };
});
const { scene } = await lader.parseAsync(Uint8Array.from(fein).buffer, '');
const { animations } = await lader.parseAsync(Uint8Array.from(await readFile('public/figuren/held/held-clips.glb')).buffer, '');
const kleid = scene.getObjectByName('SchneiderKleid');
assert(kleid.material.emissiveMap && kleid.material.roughnessMap && kleid.material.aoMap);
assert(kleid.geometry.getAttribute('uv1'));
assert.deepEqual(kleid.userData.schneider.hemd, [0, 12]);
menschlicheMasse(scene, 'm');
drehtMit(scene);
const mixer = new T.AnimationMixer(scene);
mixer.clipAction(haltungFuer(animations, scene, 'm', true).find(c => c.name === 'Idle')).play();
mixer.setTime(0);
scene.updateMatrixWorld(true);
for (const [k, t] of [...teile.slice(0, 4), teile[6], teile[4], teile[5], teile[7]].entries()) {
  for (const [i, p] of t.P.entries()) {
    const q = kleid.getVertexPosition(3 * k + i, new T.Vector3()).applyMatrix4(kleid.matrixWorld);
    nah(q.distanceTo(p), 0, .00001);
  }
}
console.log('D1690 · Flächengewichte, Rückbindung, zwei UV-Sätze, Maske und beide GLBs mit künstlichen Bahnen geprüft.');
