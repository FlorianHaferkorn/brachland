/** D343: Die Materialprobe bleibt beim Spieler opt-in und am animierten Kleidungsstück befestigt. */
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { trittflaeche } from '../src/world/trittflaeche.js';
import { baueSohlenkontakt } from '../src/spieler/sohlenkontakt.js';
import { Koerperfein } from '../src/figur/laufzeit.js';
import { RIG_MENSCH } from '../src/figur/ebenen.js';
import { neuerFussZustand, setzeFuesse } from '../src/spieler/fussik.js';
import { begrenzeBewohner, HELD_KNOCHEN, legeGestaltAn, legeWahlAn, STANDARD_HELD } from '../src/spieler/held.js';

const albedo = new THREE.Texture(), normale = new THREE.Texture(), metall = new THREE.Texture();
const original = new THREE.MeshStandardMaterial({ map: albedo, normalMap: normale, metalnessMap: metall });
original.name = 'MI_Ranger';
const geometrie = new THREE.BufferGeometry(), skelett = new THREE.Skeleton([new THREE.Bone()]);
const stiefel = new THREE.SkinnedMesh(geometrie, original);
stiefel.name = 'Female_Ranger_Feet';
stiefel.bind(skelett, new THREE.Matrix4());
const tunika = new THREE.Mesh(geometrie, original);
tunika.name = 'Female_Ranger_Body';
const hautMaterial = new THREE.MeshStandardMaterial();
hautMaterial.name = 'MI_Regular_Female';
const arm = new THREE.Mesh(geometrie, [original, hautMaterial]);
arm.name = 'Female_Ranger_Arms';
const figur = new THREE.Group().add(stiefel, tunika, arm);
const shader = (material: THREE.MeshStandardMaterial) => {
  const programm = {
    vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader,
    uniforms: {},
  } as Parameters<THREE.Material['onBeforeCompile']>[0];
  material.onBeforeCompile(programm, {} as THREE.WebGLRenderer);
  return programm;
};

legeWahlAn(figur, STANDARD_HELD);
const stiefelMaterial = stiefel.material;
assert.notEqual(stiefelMaterial, original);
const vorher = shader(stiefelMaterial);
assert.doesNotMatch(vorher.fragmentShader, /uKleiderwerte/);

legeWahlAn(figur, STANDARD_HELD, true);
const detail = shader(stiefelMaterial);
assert.equal(stiefel.material, stiefelMaterial);
assert.equal(stiefelMaterial.map, albedo);
assert.equal(stiefelMaterial.normalMap, normale);
assert.equal(stiefelMaterial.metalnessMap, metall);
assert.equal(stiefel.geometry, geometrie);
assert.equal(stiefel.skeleton, skelett);
assert.ok(detail.vertexShader.indexOf('vKleiderPos = position;') < detail.vertexShader.indexOf('#include <skinning_vertex>'));
assert.match(detail.vertexShader, /vKleiderPos = position;/);
assert.match(detail.fragmentShader, /smoothstep\(\.06, \.42, metalnessFactor\)/);
assert.equal(detail.uniforms.uKleiderwerte.value.y, 1);
assert.equal(shader(tunika.material).uniforms.uKleiderwerte.value.y, 0);
assert.doesNotMatch(shader(arm.material[1]).fragmentShader, /uKleiderwerte/);

// Standardlicht und Schatten bleiben für Haut, Ausrüstung und Stoff identisch.
// Zusätze innerhalb dieses Abschnitts hatten Haut und Silhouette im Schatten aufgehellt.
function lichtrechnung(quelle: string): string {
  return quelle.slice(quelle.indexOf('#include <lights_physical_fragment>'), quelle.indexOf('#include <opaque_fragment>'));
}
const weltlicht = lichtrechnung(THREE.ShaderLib.standard.fragmentShader);
assert.ok(weltlicht.includes('#include <lights_fragment_begin>'));
for (const mat of [stiefelMaterial, tunika.material, ...arm.material]) {
  assert.equal(lichtrechnung(shader(mat).fragmentShader), weltlicht);
  assert.equal(mat.envMap, null);
  assert.ok(mat.emissive.getHex() === 0);
}
assert.equal(lichtrechnung(vorher.fragmentShader), weltlicht);

legeWahlAn(figur, STANDARD_HELD, false);
assert.deepEqual(shader(stiefelMaterial), vorher, 'Die Kleiderprobe kann nach der Aktivierung vollständig abgeschaltet werden');
console.log('✓ Stiefelabrieb sitzt vor dem Skinning, Originalkarten und Materialrückfall bleiben erhalten');

// D481: Hauptbild und Schatten dürfen eine mehrknochig verformte Figur nur außerhalb ihrer Hülle verwerfen.
const g = new THREE.BufferGeometry();
g.setAttribute('position', new THREE.Float32BufferAttribute([0, 1, 0, 2, 1, 0, -1, 0, 1], 3));
g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute([0, 1, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0], 4));
g.setAttribute('skinWeight', new THREE.Float32BufferAttribute([.5, .5, 0, 0, 1, 0, 0, 0, .75, .25, 0, 0], 4));
const links = new THREE.Bone(), rechts = new THREE.Bone(), rock = new THREE.SkinnedMesh(g, original);
const bewohner = new THREE.Group().add(links, rechts, rock);
bewohner.updateMatrixWorld(true);
rock.bind(new THREE.Skeleton([links, rechts]));
const altKugel = rock.boundingSphere;
const loese = begrenzeBewohner(bewohner);
for (const winkel of [0, 0.7, -2, Math.PI]) {
  bewohner.position.set(-814, 450, 597); bewohner.rotation.y = winkel;
  links.position.x = 2 * winkel; rechts.rotation.z = winkel; rechts.scale.set(1.3, 0.65, 1.7);
  bewohner.updateMatrixWorld(true);
  for (let i = 0; i < 3; i++) assert.ok(rock.boundingSphere.containsPoint(rock.getVertexPosition(i, new THREE.Vector3())));
}
loese();
assert.equal(rock.boundingSphere, altKugel);

// Ein abweichender zweiter Knochen ist kein konstanter lokaler Faktor.
const andereBindung = new THREE.Skeleton([links, rechts], [new THREE.Matrix4(), new THREE.Matrix4().makeTranslation(0, .25, 0)]);
const fremdeHaut = new THREE.SkinnedMesh(g, original);
fremdeHaut.bind(andereBindung, new THREE.Matrix4());
bewohner.add(fremdeHaut);
legeWahlAn(bewohner, STANDARD_HELD);
assert.equal(fremdeHaut.skeleton, andereBindung);
assert.notEqual(rock.skeleton, fremdeHaut.skeleton);

// Gemeinsamer Binderaum muss auch beim Umhängen und beim Wechsel von lokaler
// Animation zurück zur Identität denselben Zustand wie der Three-Pfad liefern.
const zweiteGruppe = new THREE.Group();
const probeBinderaum = () => {
  fremdeHaut.parent!.updateMatrixWorld(true);
  const welt = fremdeHaut.matrixWorld.clone(), invers = fremdeHaut.bindMatrixInverse.clone();
  const lokal = fremdeHaut.matrix.clone();
  THREE.SkinnedMesh.prototype.updateMatrixWorld.call(fremdeHaut, true);
  assert(welt.equals(fremdeHaut.matrixWorld) && invers.equals(fremdeHaut.bindMatrixInverse) && lokal.equals(fremdeHaut.matrix));
};
bewohner.rotation.set(.2, .9, -.17);
bewohner.scale.set(1.4, .8, 1.05);
probeBinderaum();
fremdeHaut.position.y = .37;
probeBinderaum();
fremdeHaut.position.y = 0;
probeBinderaum();
zweiteGruppe.add(fremdeHaut);
probeBinderaum();

// Die wirklichen exportierten Eckpunkte einschließlich WebP-/Meshopt-GLBs verformen. Nur das
// Dekodieren der Pixel entfällt im CPU-Test. Skinning, Namen und Bindematrizen kommen vom Loader.
const { readFileSync } = await import('node:fs');
const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
const { MeshoptDecoder } = await import('meshoptimizer');
const { baueKleiderfall } = await import('../src/spieler/kleiderfall.js');
const lader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
lader.register(parser => {
  parser.loadTextureImage = async () => new THREE.Texture();
  return { name: 'Kleiderprobe' };
});
for (const koerper of ['m', 'w']) for (const kleid of ['bauer', 'waldlaeufer']) for (const leicht of ['', '-leicht']) {
  const datei = koerper + '-' + kleid + leicht;
  const bytes = readFileSync('public/figuren/held/' + datei + '.glb');
  const { scene } = await lader.parseAsync(Uint8Array.from(bytes).buffer, '');
  const rock = scene.getObjectByName((koerper === 'm' ? 'Male' : 'Female') + (kleid === 'bauer' ? '_Peasant_Body' : '_Ranger_Body')) as THREE.SkinnedMesh;
  assert(rock?.isSkinnedMesh, datei);
  const knie = scene.getObjectByName('calf_r')!;
  const ruhe = knie.quaternion.clone();
  knie.rotateX(.4);
  scene.updateMatrixWorld(true);
  const hautteile = new Map<THREE.SkinnedMesh, THREE.Vector3[]>();
  scene.traverse(o => {
    if (!(o instanceof THREE.SkinnedMesh)) return;
    hautteile.set(o, Array.from({ length: o.geometry.attributes.position.count }, (_,i) => o.getVertexPosition(i, new THREE.Vector3())));
  });
  legeWahlAn(scene, STANDARD_HELD);
  assert.equal(new Set([...hautteile.keys()].map(o => o.skeleton)).size, 1, datei + ': eine Knochenpalette für alle Körperteile');
  let maxFehler = 0;
  for (const [o, vorher] of hautteile) {
    const p = new THREE.Vector3();
    for (let i = 0; i < vorher.length; i++) maxFehler = Math.max(maxFehler, o.getVertexPosition(i,p).distanceTo(vorher[i]));
  }
  assert.ok(maxFehler < .000002, datei + ': Abweichung der Haut nach gemeinsamer Palette ' + maxFehler);
  // D710: der untere Teil von Eyebrows enthält die Wimpern beider Augen.
  const braue = scene.getObjectByName('Eyebrows') as THREE.SkinnedMesh;
  const basisBraue = braue.geometry;
  const haar = scene.getObjectByName('Haar_Long') as THREE.SkinnedMesh;
  const farbe = (haar.material as THREE.MeshStandardMaterial).color.clone();
  legeGestaltAn(scene, STANDARD_HELD);
  const fein = braue.geometry;
  assert.notEqual(fein, basisBraue);
  assert.deepEqual(fein.index!.array, basisBraue.index!.array);
  for (const name of ['skinIndex', 'skinWeight', 'uv']) {
    assert.deepEqual(fein.attributes[name].array, basisBraue.attributes[name].array);
  }
  const vor = basisBraue.attributes.position, nach = fein.attributes.position;
  let wimpern = 0, geaendert = 0;
  for (let i = 0; i < vor.count; i++) {
    assert.equal(vor.getX(i), nach.getX(i));
    assert.equal(vor.getZ(i), nach.getZ(i));
    if (vor.getY(i) <= (koerper === 'm' ? -.085 : 0)) {
      wimpern++;
      assert.equal(vor.getY(i), nach.getY(i));
    } else if (vor.getY(i) !== nach.getY(i)) geaendert++;
  }
  assert.equal(wimpern, koerper === 'm' ? 160 : 524);
  assert(geaendert > 300);
  legeGestaltAn(scene, STANDARD_HELD);
  assert.equal(braue.geometry, fein);
  const matte = haar.material as THREE.MeshStandardMaterial;
  assert(matte.color.equals(farbe));
  assert.match(shader(matte).fragmentShader, /fwidth\(phase\)/);
  console.log('✓ ' + datei + ': ' + hautteile.size + ' Hautteile teilen eine Palette, maximale Abweichung ' + (maxFehler*1e6).toFixed(3) + ' µm');
  knie.quaternion.copy(ruhe);
  const original = rock.geometry;
  scene.updateMatrixWorld(true);
  const p = new THREE.Vector3(), ort = new THREE.Vector3();
  const pos = original.getAttribute('position');
  const nullpose = Array.from({ length: pos.count }, (_, i) => rock.getVertexPosition(i, new THREE.Vector3()));
  const stoff = baueKleiderfall(scene)!;
  assert(stoff, datei);
  const w = rock.morphTargetInfluences!;
  assert.equal(rock.geometry.index?.count, original.index?.count);
  scene.traverse(o => {
    if (o instanceof THREE.Mesh && o !== rock) assert(!o.geometry.morphAttributes.position?.length, o.name);
  });
  const ende = begrenzeBewohner(scene);
  stoff.schritt(1 / 60, ort, 0);
  for (let i = 0; i < 90; i++) { ort.z -= 3 / 60; stoff.schritt(1 / 60, ort, 0); }
  assert(w[2] > .7 && w[3] === 0, 'Blick nach -Z: Stoff folgt nach +Z');
  scene.updateMatrixWorld(true);
  let weg = 0;
  const grenzeY = rock.geometry.boundingBox!.min.y + .35 * (rock.geometry.boundingBox!.max.y - rock.geometry.boundingBox!.min.y);
  for (let i = 0; i < pos.count; i++) {
    rock.getVertexPosition(i, p);
    const d = p.distanceTo(nullpose[i]);
    assert(rock.boundingSphere!.containsPoint(p), datei + ': bewegte Ecke in Schattenhülle');
    if (pos.getY(i) >= grenzeY) assert(d < 1e-7, datei + ': obere Naht bleibt befestigt');
    weg = Math.max(weg, d);
  }
  assert(weg > .015 && weg < .09, datei + ': Auslenkung am tatsächlichen Modell in Metern ' + weg);
  // Eine abrupte Vierteldrehung darf den bereits nach +Z ausgelenkten Stoff
  // nicht seitlich durch die Welt schleudern. In der neuen Körperbasis ist +Z jetzt −X.
  for (const richtung of [-1, 1]) {
    const vorher: number = w[2] - w[3];
    stoff.schritt(1 / 60, ort, richtung * Math.PI / 2);
    const weltZ = -richtung * (w[0] - w[1]);
    assert(weltZ > .95 * vorher && Math.abs(w[2] - w[3]) < .05, datei + ': Saum behält bei der Wende seine Weltrichtung');
    stoff.schritt(1, ort, 0);
    for (let i = 0; i < 90; i++) { ort.z -= 3 / 60; stoff.schritt(1 / 60, ort, 0); }
  }
  for (let i = 1; i <= 12; i++) stoff.schritt(1 / 60, ort, Math.PI / 2 * i / 12);
  assert(w[4] < -.3, 'Hüfte wendet nach links, Saum dreht relativ dazu rechts');
  for (let i = 0; i < 90; i++) { ort.x -= 3 / 60; stoff.schritt(1 / 60, ort, Math.PI / 2); }
  assert(w[2] > .7 && w[3] === 0, 'Blick nach -X: Nachlauf liegt weiter hinten am Körper');
  for (let i = 0; i < 14; i++) { ort.y -= 4 / 60; stoff.schritt(1 / 60, ort, Math.PI / 2); }
  assert(w[5] > .3, 'Im Fall bleibt der Saum erst oben');
  for (let i = 0; i < 12; i++) stoff.schritt(1 / 60, ort, Math.PI / 2);
  assert(w[5] < 0, 'Bei Bodenkontakt fällt der Saum kurz nach unten');
  for (let i = 0; i < 120; i++) stoff.schritt(1 / 60, ort, Math.PI / 2);
  assert(w.every(v => v === 0), 'Im Stand fällt der Saum vollständig zurück');
  if (datei === 'w-waldlaeufer') {
    const clips = readFileSync('public/figuren/held/held-clips.glb');
    const bank = await lader.parseAsync(Uint8Array.from(clips).buffer, '');
    const mixer = new THREE.AnimationMixer(scene), gang = bank.animations.find(c => c.name === 'Koerper_Gang')!;
    const aktion = mixer.clipAction(gang).play();
    const werte: number[][] = [];
    for (const hz of [30, 60, 120]) {
      ort.set(0, 0, 0); aktion.reset().play(); mixer.update(0); stoff.schritt(1, ort, 0);
      let links = 0, rechts = 0;
      for (let j = 1; j <= hz * 2; j++) {
        ort.z = -3 * j / hz; mixer.update(1 / hz); stoff.schritt(1 / hz, ort, 0);
        links = Math.max(links, w[0]); rechts = Math.max(rechts, w[1]);
      }
      assert(links > .015 && rechts > .015, 'Der reale Gangclip bewegt den Saum zu beiden Seiten');
      werte.push([...w]);
    }
    for (let j = 0; j < w.length; j++) assert(Math.abs(werte[0][j] - werte[2][j]) < .025, '30/120 Hz: gleiche Gangpose ergibt vergleichbaren Saum');
    stoff.schritt(1, ort, 0);
    for (let j = 0; j < 90; j++) { ort.x -= .1; ort.z -= .1; stoff.schritt(1 / 60, ort, 0); }
    const diagonal = Math.hypot(w[0] - w[1], w[2] - w[3]);
    assert(diagonal > .99 && diagonal <= 1.000001, 'Diagonaler Sprint bleibt im radialen Bewegungsraum des Saums');
    ort.x = 800;
    stoff.schritt(1 / 60, ort, 0); assert(w.every(v => v === 0), 'Versetzen beginnt ohne veralteten Impuls');
    mixer.stopAllAction();
  }
  ende(); stoff.loese(); assert.equal(rock.geometry, original);
  console.log('✓ ' + datei + ': Laufsaum ' + (weg * 100).toFixed(1) + ' cm, Wende, Landung, Halt und Schattenhülle geprüft');
}

// D493: Die Weltabfragen der Fußsetzung brauchen nur die betroffenen Elternketten.
// Referenzpositionen der bisherigen vollständigen Matrixfortschreibung bei Bild 90.
{
  const lade = (name: string) => lader.parseAsync(Uint8Array.from(readFileSync('public/figuren/held/' + name + '.glb')).buffer, '');
  const { scene } = await lade('w-bauer-leicht'), { animations } = await lade('held-clips');
  const mixer = new THREE.AnimationMixer(scene);
  mixer.clipAction(animations.find(c => c.name === 'Koerper_Gang')!).play();
  const bein = (n: 'ol' | 'ul' | 'fl' | 'or' | 'ur' | 'fr') => scene.getObjectByName(HELD_KNOCHEN[n])!;
  const beine = { ol: bein('ol'), ul: bein('ul'), fl: bein('fl'), or: bein('or'), ur: bein('ur'), fr: bein('fr') };
  const wurzel = new THREE.Group().add(scene), zustand = neuerFussZustand();
  const hoehe = (x: number, z: number) => .14 * x - .09 * z;
  const loese = begrenzeBewohner(scene), fort = scene.updateMatrixWorld;
  let huellen = 0;
  scene.updateMatrixWorld = function (kraft) { huellen++; fort.call(this, kraft); };
  for (let i = 0; i < 90; i++) {
    wurzel.position.set(i * .008, hoehe(i * .008, .1), .1);
    wurzel.rotation.y = .45 * Math.sin(i * .04);
    mixer.setTime(i / 60);
    setzeFuesse(beine, scene, hoehe, zustand, 1 / 60, true);
    wurzel.updateMatrixWorld(true);
  }
  assert.equal(huellen, 90, 'Ein vollständiger Hüllendurchlauf je gezeichneter Pose');
  const soll = [
    [.5837435, .9551870, .1366588], [.5813810, .5488998, .1906395], [.5250051, .1831085, .4739555],
    [.8049841, .9480431, .1619846], [.8807153, .7001008, -.1554711], [.8313551, .2385156, -.1136118],
  ];
  Object.values(beine).forEach((b, i) => assert(b.getWorldPosition(new THREE.Vector3())
    .distanceTo(new THREE.Vector3().fromArray(soll[i])) < 1e-6, b.name + ': Referenzpose auf dem Hang'));
  loese();
}

// D494: Der Knöchel allein kann den Stand korrekt melden, während Ferse oder Spitze
// im erhöhten Belag stecken. Die unabhängige Prüfung misst jeden Vertex beider Schuhe.
{
  const grund = (x: number, z: number) => 180 + .23 * (x - 1450) - .12 * (z - 395);
  const belag = (x: number, z: number) => grund(x,z) + .055 + (x >= 1450 ? .11 : 0);
  const feld = { hoehe: grund, breiteMeter: 4000, tiefeMeter: 4000, wasserTiefe: () => 0, nass: () => 0,
    teiche: [], bodenfarbe: () => new THREE.Color(), biom: () => 'wiese' as const };
  const tritt = trittflaeche(feld);
  const bau = (von: number, bis: number) => {
    const y = von === 1450 ? .165 : .055;
    const a = [von,grund(von,380)+y,380], b = [von,grund(von,400)+y,400];
    const c = [bis,grund(bis,400)+y,400], d = [bis,grund(bis,380)+y,380];
    return new THREE.BufferGeometry().setAttribute('position',new THREE.Float32BufferAttribute([...a,...b,...c,...a,...c,...d],3));
  };
  const gehweg = [bau(1448,1450),bau(1450,1452)];
  const entferne = tritt.anmelden(gehweg, true);
  const vergleich = trittflaeche({ ...feld });
  const abmelden = vergleich.anmelden([bau(1448,1450), bau(1450,1452)]);
  for (let i = 0; i <= 64; i++) for (let j = 0; j <= 80; j++) {
    const x = 1448 + i / 16, z = 380 + j / 4;
    assert.equal(tritt.hoehe(x,z), vergleich.hoehe(x,z));
  }
  abmelden();
  assert(Math.abs(tritt.hoehe(1449,390)-belag(1449,390)) < .00002);
  assert(Math.abs(tritt.hoehe(1451,390)-belag(1451,390)) < .00002);
  const lade = (n: string) => lader.parseAsync(Uint8Array.from(readFileSync('public/figuren/held/' + n + '.glb')).buffer,'');
  const { animations } = await lade('held-clips');
  const v = new THREE.Vector3(), boden = tritt.hoehe;
  for (const modell of ['w-waldlaeufer','w-bauer-leicht','m-waldlaeufer-leicht']) {
    const { scene } = await lade(modell);
    const mixer = new THREE.AnimationMixer(scene);
    mixer.clipAction(animations.find(c => c.name === 'Koerper_Gang')!).play();
    const wurzel = new THREE.Group().add(scene);
    const sohle = baueSohlenkontakt(scene)!;
    assert(sohle, modell);
    const knoten = (name: keyof typeof HELD_KNOCHEN) => scene.getObjectByName(HELD_KNOCHEN[name])!;
    const k = { ol:knoten('ol'), ul:knoten('ul'), fl:knoten('fl'), or:knoten('or'), ur:knoten('ur'), fr:knoten('fr') };
    const zustand = neuerFussZustand(), fein = new Koerperfein(scene,RIG_MENSCH);
    const schuhe = scene.getObjectByProperty('name', modell === 'w-waldlaeufer' ? 'Female_Ranger_Feet'
      : modell === 'm-waldlaeufer-leicht' ? 'Male_Ranger_Feet_Boots' : 'Female_Peasant_Feet') as THREE.SkinnedMesh;
    const pos = schuhe.geometry.getAttribute('position'), ind = schuhe.geometry.getAttribute('skinIndex');
    const miss = (hoehe: (x:number,z:number)=>number) => {
      const tief = [Infinity,Infinity];
      for (let i=0; i<pos.count; i++) {
        schuhe.getVertexPosition(i,v).applyMatrix4(schuhe.matrixWorld);
        const fuss = schuhe.skeleton.bones[ind.getX(i)].name.endsWith('_l') ? 0 : 1;
        tief[fuss] = Math.min(tief[fuss],v.y-hoehe(v.x,v.z));
      }
      return tief;
    };
    let niedrig = 0, hoch = 0, schwung = 0, doppelt = 0;
    const e = { gier:0, tempo:3, rennen:5, straff:0, fokus:null, steht:false, hoeheAn:boden, fuesse:true, halten:true, staerke:1, weite:1 };
    for (let i=0; i<120; i++) {
      const x = 1449.995, z = 395-i/20;
      wurzel.position.set(x,boden(x,z),z);
      mixer.setTime(i/60); wurzel.updateMatrixWorld(true);
      const figury = scene.getWorldPosition(v).y;
      const clip = miss(()=>figury), tief = Math.min(...clip);
      sohle.liesSchritt();
      if (modell === 'w-waldlaeufer') {
        fein.schritt(1/60,e); fein.knochen(1/60,e);
      } else setzeFuesse(k,scene,boden,zustand,1/60,true);
      sohle.setze(boden); wurzel.updateMatrixWorld(true);
      const abstand = miss(belag);
      niedrig = Math.min(niedrig,...abstand);
      for (let j=0; j<2; j++) if (clip[j] < tief + .006 && tief < .038) hoch = Math.max(hoch,abstand[j]);
      if (Math.abs(clip[0] - clip[1]) < .006 && tief < .038) doppelt++;
      schwung = Math.max(schwung,...abstand);
    }
    assert(niedrig > -.003 && hoch < .003 && schwung > .025 && doppelt > 0,
      modell + ': Durchdringung, Stützspalt, Schwung, Doppelstand ' + [niedrig,hoch,schwung,doppelt].join(', '));
    console.log('✓ ' + modell + ': ganzer Stiefel am 11-cm-Bord, maximal ' + (-1000*niedrig).toFixed(2)
      + ' mm Einsinken, ' + (1000*hoch).toFixed(2) + ' mm Standspalt, ' + (schwung*1000).toFixed(1) + ' mm Schwung');
  }
  entferne();
  assert(Math.abs(tritt.hoehe(1451,390)-grund(1451,390)) < 1e-9, 'Abgemeldeter Gehweg trägt keine Figur mehr');
}

// Im selben Gangbild liegt ein Stiefel auf und der andere schwingt frei.
// Die reine Verschiebung der Figur um 4 cm macht beide Wege direkt vergleichbar.
{
  const lade = (name: string) => lader.parseAsync(Uint8Array.from(readFileSync('public/figuren/held/' + name + '.glb')).buffer, '');
  const { scene } = await lade('w-waldlaeufer'), { animations } = await lade('held-clips');
  const gruppe = new THREE.Group().add(scene), mixer = new THREE.AnimationMixer(scene);
  mixer.clipAction(animations.find(c => c.name === 'Koerper_Sprint')!).play();
  const schuhe = scene.getObjectByName('Female_Ranger_Feet') as THREE.SkinnedMesh;
  const sohle = baueSohlenkontakt(scene)!;
  const knochen = schuhe.skeleton.bones, ind = schuhe.geometry.getAttribute('skinIndex');
  const punkt = new THREE.Vector3(), pose = knochen.map(k => k.quaternion.clone());
  const tiefe = [0, 0], ecken = [-1, -1];
  function sprintphase(gewuenscht: (tief: number, hoch: number) => boolean) {
    scene.position.y = 0;
    for (let i = 0; i < 80; i++) {
      mixer.setTime(i / 120); gruppe.updateMatrixWorld(true);
      tiefe.fill(Infinity);
      for (let j = 0; j < ind.count; j++) {
        const seite = knochen[ind.getX(j)].name.endsWith('_l') ? 0 : 1;
        schuhe.getVertexPosition(j, punkt).applyMatrix4(schuhe.matrixWorld);
        if (punkt.y < tiefe[seite]) { tiefe[seite] = punkt.y; ecken[seite] = j; }
      }
      if (gewuenscht(Math.min(...tiefe), Math.max(...tiefe))) {
        knochen.forEach((k,j) => pose[j].copy(k.quaternion));
        return true;
      }
    }
    return false;
  }
  assert(sprintphase((tief, hoch) => tief < .015 && hoch > .08), 'Sprintclip mit einem aufliegenden und einem schwingenden Stiefel');
  const stand = tiefe[0] < tiefe[1] ? 0 : 1;
  const bild = (x: number, steht = true, kurve = false) => {
    gruppe.position.x = x; scene.position.y = 0;
    knochen.forEach((k, i) => k.quaternion.copy(pose[i]));
    sohle.liesSchritt(); sohle.setze(() => 0, 1/60, steht, kurve);
    gruppe.updateMatrixWorld(true);
    return ecken.map(i => schuhe.getVertexPosition(i, punkt).applyMatrix4(schuhe.matrixWorld).x);
  };
  const start = bild(0), gestoert = bild(.04);
  assert(Math.abs(gestoert[stand] - start[stand]) < .015, 'Standsohle fängt die 4-cm-Störung ab');
  assert(Math.abs(gestoert[1-stand] - start[1-stand] - .04) < .001, 'Schwungsohle folgt der Figur frei');
  sohle.loeseStand();
  const neu = bild(.08);
  assert(Math.abs(neu[stand] - start[stand] - .08) < .001, 'Nach Freigabe wirkt keine alte Standbindung');

  sohle.loeseStand();
  const kurvenstart = bild(0, false, true), kurvenbild = bild(.04, false, true);
  assert(Math.abs(kurvenbild[stand] - kurvenstart[stand]) < .015, 'Kurvenstütze hält den belasteten Stiefel: ' + [tiefe, kurvenstart, kurvenbild]);
  assert(Math.abs(kurvenbild[1-stand] - kurvenstart[1-stand] - .04) < .001, 'Im Kurvensprint bleibt der Schwungstiefel frei');
  const bremse = bild(.06, true);
  assert(Math.abs(bremse[stand] - kurvenbild[stand]) < .015, 'Beim Bremsen bleibt die belastete Sohle am Aufstand');

  // Flugbild aus demselben Sprintclip suchen. Beide Schuhe müssen gleichzeitig
  // Abstand zum Boden haben, damit eine unbedingte beidseitige Bindung auffällt.
  sohle.loeseStand();
  assert(sprintphase(tief => tief > .05), 'Der Sprintclip enthält eine beidseitig freie Flugphase');
  const frei = bild(0, false, true), weiter = bild(.04, false, true);
  for (let i = 0; i < 2; i++) assert(Math.abs(weiter[i] - frei[i] - .04) < .001, 'Im Flug wird keine Sohle neu gebunden');
}

// D709 · Das feinere Gewebe ergänzt die vorhandene Alterung.
legeWahlAn(figur, STANDARD_HELD, 'oberflaeche');
const relief = shader(stiefelMaterial).fragmentShader;
assert.match(relief, /fwidth\(stoffUV\)/);
assert.match(relief, /kleiderFleck\(vKleiderPos/);
assert.match(shader(arm.material[1]).fragmentShader, /zeichnung/);
assert.equal(lichtrechnung(relief), weltlicht);

const { bewohnerWahl } = await import('../src/spieler/held.js');
const { menschlicheMasse } = await import('../src/spieler/koerpermass.js');
const { heldVorschauKamera } = await import('../src/ui/heldVorschauKamera.js');
for (const ansicht of ['ganz', 'gesicht'] as const) {
  const breit = heldVorschauKamera(ansicht, 1.8);
  const schmal = heldVorschauKamera(ansicht, .42);
  assert(schmal.entfernung > breit.entfernung && schmal.zielY === breit.zielY);
}
for (const [art, ort, profil] of [['magd', 'dorf-magd', 'magd'], ['wirt', 'dorf-wirt', 'wirt'],
  ['arbeiter', 'steinbruch-wart', 'wart']] as const) {
  const wahl = bewohnerWahl(art, 0, undefined, ort)!;
  assert.equal(wahl.gesichtsprofil, profil);
  const bytes = readFileSync('public/figuren/held/' + wahl.koerper + '-bauer-leicht.glb');
  const { scene } = await lader.parseAsync(Uint8Array.from(bytes).buffer, '');
  const kopf = scene.getObjectByName('Kopf') as THREE.SkinnedMesh;
  const basis = kopf.geometry;
  legeWahlAn(scene, wahl);
  const eigen = kopf.geometry;
  assert.notEqual(eigen, basis);
  assert.deepEqual(eigen.attributes.skinWeight.array, basis.attributes.skinWeight.array);
  legeWahlAn(scene, wahl);
  assert.equal(kopf.geometry, eigen);
  legeWahlAn(scene, { ...wahl, gesichtsprofil: undefined });
  assert.equal(kopf.geometry, basis);
  // Im Spiel kommt zuerst das Körpermaß. Das eigene Gesicht muss es überstehen (D1728).
  const { scene: figur } = await lader.parseAsync(Uint8Array.from(bytes).buffer, '');
  menschlicheMasse(figur, wahl.koerper);
  const k = figur.getObjectByName('Kopf') as THREE.SkinnedMesh, vor = k.geometry.getAttribute('position');
  legeWahlAn(figur, wahl);
  const nach = k.geometry.getAttribute('position'), gepackt = eigen.getAttribute('position'), roh = basis.getAttribute('position');
  let groesste = 0, erwartet = 0;
  for (let i = 0; i < nach.count; i++) {
    groesste = Math.max(groesste, Math.abs(nach.getX(i) - vor.getX(i)));
    erwartet = Math.max(erwartet, Math.abs(gepackt.getX(i) - roh.getX(i)) * (wahl.koerper === 'w' ? .14041948 : .13773489));
  }
  assert(erwartet > .0005 && Math.abs(groesste - erwartet) < .0004, `${ort}: ${groesste} statt ${erwartet} m`);
}
assert.equal(bewohnerWahl('arbeiter', 0, undefined, 'torfhuette-stecherin')?.gesichtsprofil, undefined);

const { wolfFell } = await import('../src/world/kreaturgestalt.js');
for (const unterordner of ['', 'kampf/']) {
  const bytes = readFileSync('public/creatures/' + unterordner + 'k7-wolf.glb');
  const { scene } = await lader.parseAsync(Uint8Array.from(bytes).buffer, '');
  const quelle = (scene.getObjectByProperty('isMesh', true) as THREE.Mesh).geometry;
  const fell = wolfFell(quelle);
  assert.equal(wolfFell(quelle), fell);
  assert.notEqual(quelle, fell);
  assert.equal(fell.attributes.position.count, 1962 * 3);
  const basis = quelle.index ? quelle.toNonIndexed() : quelle;
  for (const name of ['position', 'skinIndex', 'skinWeight']) {
    assert.deepEqual(fell.attributes[name]?.array, basis.attributes[name]?.array);
  }
  assert.notDeepEqual(fell.attributes.color.array, basis.attributes.color.array);
  const n = new THREE.Vector3();
  for (let i = 0; i < fell.attributes.normal.count; i++) {
    assert(Math.abs(n.fromBufferAttribute(fell.attributes.normal, i).length() - 1) < .001);
  }
}
console.log('✓ Gewebe, Porträt, drei Bewohnerprofile und beide Wolfsmodelle geprüft');

// G-150: Der leichte Wirt trägt die Schürze vor Tunika und Hose, auch in zwei echten Clips.
{
  const { baueWirtSchuerze } = await import('../src/spieler/wirt-schuerze.js');
  const lade = (name: string) => lader.parseAsync(
    Uint8Array.from(readFileSync('public/figuren/held/' + name + '.glb')).buffer, '',
  );
  const ort = JSON.parse(readFileSync('content/orte/dorf-wirt.json', 'utf8'));
  const wahl = bewohnerWahl(ort.figur, ort.blick, ort.farben, ort.id);
  assert(wahl, 'Wirt hat eine aktive Bewohnergestalt');
  const { scene } = await lade(wahl.koerper + '-' + wahl.kleid + '-leicht');
  const { animations } = await lade('held-clips');
  legeGestaltAn(scene, wahl);
  const kinder = scene.children.length;
  const schuerze = baueWirtSchuerze(scene);
  assert(schuerze);
  const { mesh } = schuerze;
  assert.equal(mesh.parent, scene);
  const pruefmaterial = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  const koerper = ['Male_Peasant_Body', 'Male_Peasant_Legs'].map(name => {
    const teil = scene.getObjectByName(name);
    assert(teil instanceof THREE.SkinnedMesh, name);
    teil.material = pruefmaterial;
    return teil;
  });
  const mixer = new THREE.AnimationMixer(scene);
  const strahl = new THREE.Raycaster(new THREE.Vector3(), new THREE.Vector3(0, 0, 1));
  const pos = mesh.geometry.getAttribute('position');
  let weg = 0, alteGangtiefe: number[] | undefined;
  let geometrieFrei = false, materialFrei = false;
  mesh.geometry.addEventListener('dispose', () => { geometrieFrei = true; });
  mesh.material.addEventListener('dispose', () => { materialFrei = true; });
  try {
    for (const name of ['Idle_Ruhig', 'Walk']) {
      const clip = animations.find(c => c.name === name);
      assert(clip && clip.duration > 0, name);
      mixer.stopAllAction();
      mixer.clipAction(clip).reset().play();
      for (const phase of [.14, .43, .76]) {
        mixer.setTime(phase * clip.duration);
        schuerze.passeAn();
        mesh.geometry.computeBoundingSphere();
        for (const teil of koerper) teil.computeBoundingSphere();
        mesh.geometry.computeBoundingBox();
        const box = mesh.geometry.boundingBox;
        assert(box && !box.isEmpty());
        assert(box.min.y > .60 && box.max.y < 1.20, 'Schürze bleibt zwischen Hüfte und Knie');
        for (const hoehe of [.25, .48, .72]) {
          let treffer = 0, nah = 0;
          for (const breite of [.15, .32, .50, .68, .85]) {
            strahl.ray.origin.set(
              THREE.MathUtils.lerp(box.min.x, box.max.x, breite),
              THREE.MathUtils.lerp(box.min.y, box.max.y, hoehe), -1,
            );
            const [stoff] = strahl.intersectObject(mesh, false);
            assert(stoff, 'Durchgehende Schürzenfläche im inneren Raster');
            const [haut] = strahl.intersectObjects(koerper, false);
            if (!haut) continue; // Zwischen den Beinen darf der Stoff frei hängen.
            const abstand = haut.distance - stoff.distance;
            assert(abstand > .001, name + ': Stoff muss vor dem Körper liegen, Abstand ' + abstand);
            treffer++;
            if (abstand < .075) nah++;
          }
          assert(treffer >= 2 && nah >= 1, name + ': Schürze sitzt am Körper, Höhe ' + hoehe);
        }
        if (name === 'Walk') {
          const tiefe = Array.from({ length: pos.count }, (_, i) => pos.getZ(i) - box.max.z);
          const vorher = alteGangtiefe;
          if (vorher) tiefe.forEach((z, i) => { weg = Math.max(weg, Math.abs(z - vorher[i])); });
          alteGangtiefe = tiefe;
        }
      }
    }
    assert(weg > .005, 'Walk verändert die Tiefenform des Stoffs um mindestens 5 mm');
  } finally {
    mixer.stopAllAction();
    schuerze.loese();
    pruefmaterial.dispose();
  }
  assert(!mesh.parent, 'Schürze hängt nach Abbau noch an der Figur');
  assert.equal(scene.children.length, kinder);
  assert(geometrieFrei && materialFrei, 'Eigene Schürzenressourcen freigegeben');
  console.log('✓ Wirtsschürze: Körperseite, sechs echte Posen, Bewegung und Abbau geprüft');
}
