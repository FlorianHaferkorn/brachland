/** D760: die spielbare Brachgängerin gegen Skelett, Namen und Bewegungen, die das Spiel im Modell erwartet. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'meshoptimizer';
import { gestaltPfad, legeGestaltAn, nutzeSchattenhuelle, STANDARD_HELD } from '../src/spieler/held.js';
import { baueKleiderfall } from '../src/spieler/kleiderfall.js';
import { baueSohlenkontakt } from '../src/spieler/sohlenkontakt.js';
import { baueLidschlag, lidform } from '../src/spieler/lidschlag.js';

const lader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
lader.register(parser => { parser.loadTextureImage = async () => new THREE.Texture(); return { name: 'Netzprobe' }; });
const lade = (p: string) => lader.parseAsync(Uint8Array.from(readFileSync('public' + p)).buffer, '');

// Die Studie ist nicht die Vorgabe, solange Haar und Brauen beim Verringern zerfallen (`?heldfein=1`).
assert.equal(gestaltPfad(STANDARD_HELD), '/figuren/held/w-waldlaeufer.glb');
const STUDIE = '/figuren/held/w-waldlaeufer-fein.glb';
assert.equal(gestaltPfad({ koerper: 'm', kleid: 'waldlaeufer' }), '/figuren/held/m-waldlaeufer.glb');
const { scene } = await lade(STUDIE), { animations } = await lade('/figuren/held/held-clips.glb');
legeGestaltAn(scene, STANDARD_HELD, 'oberflaeche');
const netze: THREE.SkinnedMesh[] = [];
scene.traverse(o => { if (o instanceof THREE.SkinnedMesh) netze.push(o); });
const sichtbar = netze.filter(o => o.visible);
const dreiecke = sichtbar.reduce((s, o) => s + o.geometry.index!.count / 3, 0);
assert.equal(new Set(netze.map(o => o.skeleton)).size, 1, 'eine Knochenpalette');
assert(sichtbar.length <= 5, 'Zeichenaufrufe ' + sichtbar.length);
assert(dreiecke > 50_000 && dreiecke <= 90_000, 'Dreiecke ' + dreiecke);
for (const o of netze) {
  const g = o.geometry.getAttribute('skinWeight');
  for (let i = 0; i < g.count; i++) assert(Math.abs(g.getX(i) + g.getY(i) + g.getZ(i) + g.getW(i) - 1) < .02, o.name + ' Gewichtssumme');
}
// Jede Frisur der Auswahl ist vorhanden und schliesst die anderen aus.
for (const haar of ['Buzzed', 'BuzzedFemale', 'SimpleParted', 'Long', 'Buns'] as const) {
  legeGestaltAn(scene, { ...STANDARD_HELD, haar }, 'oberflaeche');
  assert.deepEqual(netze.filter(o => o.visible && o.name.startsWith('Haar_')).map(o => o.name), ['Haar_' + haar]);
}
legeGestaltAn(scene, STANDARD_HELD, 'oberflaeche');

// Haarbänder: kein Dreieck breiter als eine Strähne. Eine falsch gelesene Ringgrösse machte daraus zentimetergrosse Platten.
{
  const haar = netze.find(o => o.name === 'Haar_Long')!, idx = haar.geometry.index!, e = [0, 1, 2].map(() => new THREE.Vector3());
  let breit = 0;
  for (let i = 0; i < idx.count; i += 3) {
    e.forEach((v, k) => v.fromBufferAttribute(haar.geometry.attributes.position, idx.getX(i + k)));
    const kanten = [e[0].distanceTo(e[1]), e[1].distanceTo(e[2]), e[2].distanceTo(e[0])].sort((a, b) => a - b);
    if (kanten[0] > .012) breit++;
  }
  assert(breit < idx.count / 3 * .01, `Haar: ${breit} Dreiecke breiter als 12 mm`);
}

// Schattenhülle: wirft allein, folgt demselben Skelett und deckt den Umriss der Figur im Stand auf 5 cm.
{
  const huelle = netze.find(o => o.name === 'Schattenhuelle')!;
  assert(huelle && !huelle.visible, 'Ohne Szene bleibt die Hülle aus');
  assert(huelle.geometry.index!.count / 3 <= 4000);
  assert(nutzeSchattenhuelle(scene, 1));
  assert.deepEqual(netze.filter(o => o.castShadow).map(o => o.name), ['Schattenhuelle']);
  assert.equal(huelle.layers.mask, 2);
  const box = (l: THREE.SkinnedMesh[]) => { const b = new THREE.Box3(), v = new THREE.Vector3(); for (const o of l) for (let i = 0; i < o.geometry.attributes.position.count; i++) b.expandByPoint(o.getVertexPosition(i, v).applyMatrix4(o.matrixWorld)); return b; };
  scene.updateMatrixWorld(true);
  const a = box([huelle]), b = box(sichtbar);
  for (const k of ['x', 'y', 'z'] as const) assert(Math.abs(a.min[k] - b.min[k]) < .05 && Math.abs(a.max[k] - b.max[k]) < .05, `Hülle ${k}: ${a.min[k].toFixed(3)}..${a.max[k].toFixed(3)} statt ${b.min[k].toFixed(3)}..${b.max[k].toFixed(3)}`);
  // Das Gesamtmass bemerkt fehlendes Haar und offene Knöchel nicht: Beide Stellen brauchen Ecken in der Bindepose.
  const ecken = huelle.geometry.attributes.position, zaehle = (f: (x: number, y: number, z: number) => boolean) => { let n = 0; for (let i = 0; i < ecken.count; i++) if (f(ecken.getX(i), ecken.getY(i), ecken.getZ(i))) n++; return n; };
  assert(zaehle((_, y, z) => y > 1.57 && z > .12) >= 8, 'Haarknoten fehlt in der Hülle');
  assert(zaehle((x, y) => Math.abs(x) > .06 && y > .1 && y < .2) >= 24, 'Stiefelschaft fehlt in der Hülle');
}

// Lidschlag: schliesst ganz, öffnet ganz, und beide Netze laufen gleich.
assert.equal(lidform(0), 0); assert.equal(lidform(.1), 1); assert.equal(lidform(1), 0);
const lid = baueLidschlag(scene, () => 0)!;
assert(lid, 'Lidschluss fehlt');
const traeger = netze.filter(o => o.morphTargetDictionary?.Lidschluss !== undefined);
assert.deepEqual(traeger.map(o => o.name), ['Kopf']);
let zu = 0, schlaege = 0, war = false;
for (let i = 0; i < 60 * 30; i++) {
  lid.schritt(1 / 60);
  const w = traeger.map(o => o.morphTargetInfluences![0]);
  zu = Math.max(zu, w[0]);
  if (w[0] > .5 && !war) schlaege++;
  war = w[0] > .5;
}
assert.equal(zu, 1); assert(schlaege >= 9 && schlaege <= 12, 'Schläge in 30 s: ' + schlaege);
assert.equal(baueLidschlag(new THREE.Group()), null);

const stoff = baueKleiderfall(scene)!;
assert(stoff, 'Jackensaum fehlt');
stoff.loese();
assert(baueSohlenkontakt(scene), 'Sohlenkontakt findet keine Stiefel');
// Bewegungen der Spielfigur: keine Ecke verlässt den Körper, die Stiefel stehen im Stand auf dem Boden.
const p = new THREE.Vector3(), mixer = new THREE.AnimationMixer(scene);
for (const [name, unten] of [['Idle', .03], ['Walk', .08], ['Run', .3], ['Koerper_Gang', .08]] as const) {
  const clip = animations.find(c => c.name === name)!; assert(clip, name);
  mixer.stopAllAction(); mixer.clipAction(clip).reset().play();
  let tief = Infinity;
  for (const t of [0, .25, .5, .75]) {
    mixer.setTime(t * clip.duration); scene.updateMatrixWorld(true);
    let tiefste = Infinity;
    for (const o of sichtbar) for (let i = 0; i < o.geometry.attributes.position.count; i += 7) {
      o.getVertexPosition(i, p).applyMatrix4(o.matrixWorld);
      assert(p.y > -.12 && p.y < 2.1 && Math.hypot(p.x, p.z) < 1.4, `${name} ${o.name}: ${p.toArray()}`);
      tiefste = Math.min(tiefste, p.y);
    }
    tief = Math.min(tief, Math.abs(tiefste));
  }
  assert(tief < unten, `${name}: Sohle ${tief.toFixed(3)} m über dem Boden`);
}
// CC BY 4.0: Das Menü zeigt Autor, Lizenz und den ersten Teil der Quelle. Beide Werke müssen darin samt Adresse stehen (D760).
{
  const e = (JSON.parse(readFileSync('public/herkunft.json', 'utf8')) as { datei: string; autor: string; lizenz: string; quelle: string }[]).find(x => x.datei === 'held/w-waldlaeufer-fein.glb')!;
  const gezeigt = `${e.autor}, ${e.lizenz} · ${e.quelle.split(',')[0]}`;
  for (const w of ['thunk3d.scanner', 'Alexander Antipov', 'CC BY 4.0', 'verändert', 'ba56b4630f77467f9df8beec32772860', 'e774147bf2224e6f83ec89f67ec2ecb6']) assert(gezeigt.includes(w), 'Herkunft im Menü ohne ' + w);
  assert(readFileSync('src/ui/Menue.tsx', 'utf8').includes('creativecommons.org/licenses/by/4.0'));
}
console.log(`✓ Brachgängerin: ${dreiecke} Dreiecke, ${sichtbar.length} Netze, eine Palette, ${schlaege} Lidschläge in 30 s`);
