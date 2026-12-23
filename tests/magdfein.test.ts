/** D920: die Magd hinter `?heldfein=1`: nah und fern gegen Skelett, Namen und Bewegungen, die das Spiel erwartet, dazu der Wechsel dazwischen. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'meshoptimizer';
import { HAUT_AUSGLEICH, SONNENSEITE, bewohnerNahPfad, bewohnerPfad, bewohnerWahl, bindeAnSkelett, legeGestaltAn, nutzeSchattenhuelle } from '../src/spieler/held.js';
import { baueLidschlag } from '../src/spieler/lidschlag.js';
import { baueSohlenkontakt } from '../src/spieler/sohlenkontakt.js';
import { loeseFuesse, neuerFussZustand, setzeFuesse } from '../src/spieler/fussik.js';
import { bewohnerClips, TATCLIPS, TRAGEND } from '../src/spieler/bewohnerclips.js';
import { kuerzeSonnenlicht } from '../src/scenes/sonnenschatten.js';
import { NAH, zeigtNah } from '../src/scenes/nahfigur.js';

// Ohne Schalter bleibt die leichte Gestalt.
const wahl = bewohnerWahl('magd', 27, { haar: '#3a2c24' }, 'dorf-magd')!;
assert.equal(bewohnerPfad(wahl), '/figuren/held/w-bauer-leicht.glb'); assert.equal(bewohnerNahPfad(wahl), null);
assert.equal(bewohnerPfad(bewohnerWahl('wirt', 0, undefined, 'dorf-wirt')!), '/figuren/held/m-bauer-leicht.glb');

const lader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
lader.register(parser => { parser.loadTextureImage = async () => new THREE.Texture(); return { name: 'Netzprobe' }; });
const lade = (p: string) => lader.parseAsync(Uint8Array.from(readFileSync('public/figuren/held/' + p)).buffer, '');
const { scene } = await lade('w-magd-fein.glb'), { animations } = await lade('held-clips.glb');
legeGestaltAn(scene, { ...wahl, haar: 'Long' });
const netze: THREE.SkinnedMesh[] = []; scene.traverse(o => { if (o instanceof THREE.SkinnedMesh) netze.push(o); });
const sichtbar = netze.filter(o => o.visible), dreiecke = sichtbar.reduce((s, o) => s + o.geometry.index!.count / 3, 0);
assert.equal(new Set(netze.map(o => o.skeleton)).size, 1, 'eine Knochenpalette');
assert.deepEqual(sichtbar.map(o => o.name).sort(), ['Haar_Long', 'Kopf', 'Magd_Kleid_Feet']);
assert(dreiecke > 40_000 && dreiecke <= 76_000, 'Dreiecke ' + dreiecke);
for (const o of netze) { const g = o.geometry.getAttribute('skinWeight'); for (let i = 0; i < g.count; i++) assert(Math.abs(g.getX(i) + g.getY(i) + g.getZ(i) + g.getW(i) - 1) < .02, o.name + ' Gewichtssumme'); }

const huelle = netze.find(o => o.name === 'Schattenhuelle')!;
assert(huelle.geometry.index!.count / 3 <= 4000); assert(nutzeSchattenhuelle(scene, 1));
assert.deepEqual(netze.filter(o => o.castShadow).map(o => o.name), ['Schattenhuelle']);
const leben = baueLidschlag(scene, () => 0); assert(leben, 'Lidschluss fehlt');
const kopf = netze.find(o => o.name === 'Kopf')!, lippen = kopf.morphTargetDictionary!.Lippen!; leben.zoegere(1); for (let i = 0; i < 40; i++) leben.schritt(1 / 60);
assert(kopf.morphTargetInfluences![lippen]! > .7, 'Zögern presst die Lippen zusammen'); for (let i = 0; i < 180; i++) leben.schritt(1 / 60); assert(kopf.morphTargetInfluences![lippen]! < .01, 'Lippen lösen sich'); assert(baueSohlenkontakt(scene), 'Sohlenkontakt findet keine Stiefel');

// Sie trägt Schürze vor Jacke, Hemd im Ausschnitt und Haut an Hals und Händen: ein Strahl von vorn trifft jeweils das richtige Netz, die Stofflage steht in `_lage`.
scene.updateMatrixWorld(true);
const strahl = new THREE.Raycaster(), vorn = (x: number, y: number) => { strahl.set(new THREE.Vector3(x, y, -1), new THREE.Vector3(0, 0, 1)); const t = strahl.intersectObjects(sichtbar.filter(o => !o.name.startsWith('Haar_')), false)[0], m = t?.object as THREE.SkinnedMesh | undefined; return !m ? '' : m.name === 'Kopf' ? 'Haut' : ['Strick', 'Rippe', 'Leinen', 'Hemd', 'Gummi', 'Hose'][Math.round(m.geometry.getAttribute('_lage').getX(t!.face!.a))]; };
for (const [x, y, soll] of [[0, 1.48, 'Haut'], [0, 1.15, 'Leinen'], [.05, .8, 'Leinen'], [-.1, 1.36, 'Leinen'], [-.15, 1.36, 'Strick'], [.3, 1.418, 'Strick'], [.11, .25, 'Gummi'], [-.11, .25, 'Gummi'], [.6, 1.418, 'Haut'], [-.6, 1.418, 'Haut']] as const) assert.equal(vorn(x, y), soll, `bei ${x}/${y}`);

// Bewegung: keine Ecke verlässt den Körper, die Stiefel stehen auf dem Boden.
const p = new THREE.Vector3(), mixer = new THREE.AnimationMixer(scene);
for (const [name, unten] of [['Idle', .03], ['Idle_Ruhig', .03], ['Walk', .08], ['Gruss', .03]] as const) {
  const clip = animations.find(c => c.name === name)!; assert(clip, name); mixer.stopAllAction(); mixer.clipAction(clip).reset().play(); let tief = Infinity;
  for (const t of [0, .33, .66]) {
    mixer.setTime(t * clip.duration); scene.updateMatrixWorld(true); let tiefste = Infinity;
    for (const o of sichtbar) for (let i = 0; i < o.geometry.attributes.position.count; i += 7) { o.getVertexPosition(i, p).applyMatrix4(o.matrixWorld); assert(p.y > -.12 && p.y < 2.1 && Math.hypot(p.x, p.z) < 1.2, `${name} ${o.name}: ${p.toArray()}`); tiefste = Math.min(tiefste, p.y); }
    tief = Math.min(tief, Math.abs(tiefste));
  }
  assert(tief < unten, `${name}: Sohle ${tief.toFixed(3)} m über dem Boden`);
}

// Fern: ein leichtes Netz aus ihrer eigenen Hülle, mit ihren Bewegungen. Nah und fern tragen dieselben Knochen, der Wechsel ändert die Haltung nicht.
const fern = await lade('w-magd-fern.glb'), leicht: THREE.SkinnedMesh[] = []; fern.scene.traverse(o => { if (o instanceof THREE.SkinnedMesh) leicht.push(o); });
assert.deepEqual(leicht.map(o => o.name).sort(), ['Fernfigur_Feet', 'Schattenhuelle']); leicht.sort((a, b) => a.name < b.name ? -1 : 1); assert(leicht[0]!.geometry.index!.count / 3 <= 9000); assert(leicht[1]!.geometry.index!.count / 3 <= 4000);
// Beim Vereinfachen fielen schon einmal beide Unterarme weg, im Netz wie im Schatten.
for (const o of [huelle, ...leicht]) { const p = o.geometry.getAttribute('position'), ix = o.geometry.index!; for (const s of [-1, 1]) { let n = 0; for (let i = 0; i < ix.count; i += 3) if (s * p.getX(ix.getX(i)) > .55) n++; assert(n > 80, `${o.name}: nur ${n} Dreiecke an einer Hand`); } }
 assert(baueSohlenkontakt(fern.scene), 'Sohlenkontakt fern');
const farben = leicht[0]!.geometry.getAttribute('color'), mittel = [0, 1, 2].map(k => { let s = 0; for (let i = 0; i < farben.count; i++) s += farben.getComponent(i, k); return s / farben.count; });
assert(mittel.every(v => v > .02 && v < .5) && mittel[0]! > mittel[2]!, 'gedeckte, warme Farben: ' + mittel.map(v => v.toFixed(3)));
assert(readFileSync('tools/fernfigur.mjs', 'utf8').includes(`AUSGLEICH = [${HAUT_AUSGLEICH.join(', ')}]`), 'Haut nah und fern rechnet verschieden');
const bank = bewohnerClips(animations, fern.animations); for (const { clip } of Object.values(TATCLIPS)) assert(fern.animations.some(c => c.name === clip), clip);
assert(bank.some(c => c.name === 'Walk' + TRAGEND) && bank.some(c => c.name === 'Idle' + TRAGEND), 'Tragen fehlt');
{ // D927: Beim Kosten taucht die Hand in den rechten Eimer (Rand 29 cm) und kommt danach am Mund an. Der erste Clip hielt nur die Arme hoch.
  const f = (await lade('w-magd-fern.glb')).scene, ort = (n: string) => f.getObjectByName(n)!.getWorldPosition(new THREE.Vector3()), c = bank.find(x => x.name === TATCLIPS.schmecken!.clip)!, m = new THREE.AnimationMixer(f); m.clipAction(c).play();
  let mund = Infinity, tief = Infinity, tauchtBei = 0, kostetBei = 0; for (let s = 0; s < c.duration; s += .05) { m.setTime(s); f.updateMatrixWorld(true); const h = ort('middle_01_r'), d = h.distanceTo(new THREE.Vector3(0, .016, .097).applyMatrix4(f.getObjectByName('Head')!.matrixWorld)); if (d < mund) { mund = d; kostetBei = s; } const y = ort('middle_03_r').y; if (y < tief) { tief = y; tauchtBei = s; } }
  assert(tief < .3, `Hand taucht nur bis ${tief.toFixed(2)} m`); assert(mund < .08, `Hand bleibt ${mund.toFixed(2)} m vor dem Mund`); assert(tauchtBei < kostetBei, 'erst schöpfen, dann kosten');
}
{ // Der Streulichtstreifen der Haut hängt am Wortlaut der Lichtkürzung. Ändert die sich, stünde wieder ein harter roter Saum auf der Wange.
  kuerzeSonnenlicht(); assert(THREE.ShaderChunk.lights_fragment_begin.includes(SONNENSEITE), 'Lichtkürzung umgeschrieben, Hautlicht nachziehen');
}
{ // D926: Beim Waschen stehen die Beine im Clip still. Die Fusskorrektur am Hang darf sich dann nicht von Bild zu Bild aufaddieren.
  const f = (await lade('w-magd-fern.glb')).scene, k = (n: string) => f.getObjectByName(n)!, beine = { ol: k('thigh_l'), ul: k('calf_l'), fl: k('foot_l'), or: k('thigh_r'), ur: k('calf_r'), fr: k('foot_r') };
  const m = new THREE.AnimationMixer(f), sohle = baueSohlenkontakt(f)!, z = neuerFussZustand(), hang = (x: number) => .2 * x, q = new THREE.Quaternion(), vor = new THREE.Quaternion(); let sprung = 0; m.clipAction(bank.find(c => c.name === 'Koerper_Haendewaschen')!).play();
  for (let i = 0; i < 300; i++) { loeseFuesse(beine, z); m.update(1 / 60); sohle.liesSchritt(); setzeFuesse(beine, f, hang, z, 1 / 60, true); sohle.setze(hang); beine.or.getWorldQuaternion(q); if (i > 40) sprung = Math.max(sprung, q.angleTo(vor)); vor.copy(q); }
  assert(sprung < .02, `Bein springt beim Waschen um ${(sprung * 57.3).toFixed(0)} Grad`);
}
const zweit = await lade('w-magd-fein.glb'), gebunden = bindeAnSkelett(zweit.scene, fern.scene); assert(gebunden, 'Knochen fehlen');
fern.scene.position.set(3, 1, -2); fern.scene.rotation.y = 1.1; const wurzel = new THREE.Group(); wurzel.add(fern.scene, gebunden);
const m2 = new THREE.AnimationMixer(fern.scene), kniet = bank.find(c => c.name === 'Koerper_Schoepfen')!; m2.clipAction(kniet).play(); m2.setTime(2.2); wurzel.updateMatrixWorld(true);
const kasten = (l: THREE.SkinnedMesh[]) => { const b = new THREE.Box3(); for (const o of l) for (let i = 0; i < o.geometry.attributes.position.count; i += 5) b.expandByPoint(o.getVertexPosition(i, p).applyMatrix4(o.matrixWorld)); return b; };
const nahkasten = kasten((gebunden.children as THREE.SkinnedMesh[]).filter(o => o.name !== 'Schattenhuelle')), fernkasten = kasten(leicht.slice(0, 1)), versatz = Math.max(...(['min', 'max'] as const).flatMap(e => nahkasten[e].clone().sub(fernkasten[e]).toArray().map(Math.abs)));
assert(versatz < .06, `Nah und fern liegen kniend ${(versatz * 100).toFixed(1)} cm auseinander`);
assert(zeigtNah(NAH.zeigen - 1, false) && !zeigtNah(NAH.zeigen + 1, false) && zeigtNah(NAH.zeigen + 1, true) && !zeigtNah(NAH.loesen + 1, true) && NAH.laden > 2 * NAH.loesen, 'Grenzen mit Abstand');
console.log(`✓ Magd: ${dreiecke} Dreiecke, ${sichtbar.length} Netze, Schattenhülle ${huelle.geometry.index!.count / 3}, fern ${leicht[0]!.geometry.index!.count / 3}, Versatz ${(versatz * 100).toFixed(1)} cm`);
