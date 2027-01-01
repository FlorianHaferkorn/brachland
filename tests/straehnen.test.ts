/** D1230: Einzelsträhnen der Brachgängerin. Datei, Haarnetz und Schalter müssen zusammenpassen, sonst fehlt Haar über dem Ohr. */
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'meshoptimizer';
import { HELD_STRAEHNEN, straehnenVerstoesse } from '../tools/figurentor.js';
import { bewohnerNahPfad, bewohnerWahl, legeGestaltAn, STANDARD_HELD } from '../src/spieler/held.js';
import { baueStraehnen, duenneKarten, strangausschnitt, straehnenAnteil, STRAEHNEN_DATEI, straehnenGewaehlt, type Strangstufe } from '../src/spieler/straehnen.js';
import { teileWimpern } from '../src/spieler/wimpern.js';

assert.equal(straehnenGewaehlt(''), true, 'seit D1346 Vorgabe'); assert.equal(straehnenGewaehlt('?straehnen=0'), false);
const lies = (p: string) => Uint8Array.from(readFileSync('public' + p)).buffer, kb = (f: string) => statSync('public/figuren/held/' + f).size / 1024;
const lader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
lader.register(parser => { parser.loadTextureImage = async () => new THREE.Texture(); return { name: 'Netzprobe' }; });

for (const [name, pfad] of Object.entries(STRAEHNEN_DATEI).map(([n, d]) => [n, d.datei] as const)) {
  const datei = pfad.replace('/figuren/held/', ''), grenze = HELD_STRAEHNEN.get(datei)!, wahl = name === 'w-magd' || name === 'w-schmiedin' ? { ...STANDARD_HELD, eigen: name } : name === 'm-waldlaeufer' ? { ...STANDARD_HELD, geschlecht: 'm' as const, koerper: 'm' as const } : STANDARD_HELD;
  assert(grenze, datei + ' ohne Grenze'); assert.equal(grenze.figur, name + '-fein.glb');
  const g = baueStraehnen(lies(pfad)), p = g.getAttribute('position'), index = g.index!, stufen = g.userData.stufen as Strangstufe[], dreiecke = stufen[0]!.zahl / 3;
  for (let i = 0; i < index.count; i++) assert(index.getX(i) < p.count);
  g.computeBoundingBox(); const { min, max } = g.boundingBox!;
  assert(min.y > 1.4 && max.y < 1.82 + Math.max(0, -STRAEHNEN_DATEI[name]!.hals) && max.x - min.x < .24 && max.z - min.z < .3, `${name}: Strähnen liegen am Kopf`);

  const { scene } = await lader.parseAsync(lies(`/figuren/held/${name}-fein.glb`), ''), haar = scene.getObjectByName('Haar_Long') as THREE.SkinnedMesh, vorher = haar.geometry.index!.count;
  // Die Strähnen hängen starr am Kopfknochen. Das geht nur, solange die Karten es auch tun.
  const kopf = haar.skeleton.bones.findIndex(b => b.name === 'Head'), knochen = haar.geometry.getAttribute('skinIndex'), last = haar.geometry.getAttribute('skinWeight');
  for (let i = 0; i < knochen.count; i++) { let w = 0; for (let k = 0; k < 4; k++) if (knochen.getComponent(i, k) === kopf) w += last.getComponent(i, k); assert(w > .99, `${name}: Ecke ${i} hängt nicht am Kopf`); }

  const deckung = g.userData.deckung as Uint8Array, duenn = duenneKarten(haar.geometry, deckung);
  assert(duenn, `${name}: Strähnendatei gehört zu einem anderen Haarnetz, tools/haarstraehnen.mjs neu laufen lassen`);
  assert(duenn.index!.count < vorher && duenn.index!.count > .5 * vorher, 'Karten bleiben als Unterlage');
  assert.equal(haar.geometry.index!.count, vorher, 'das geladene Netz bleibt unberührt');
  assert.equal(duenneKarten(haar.geometry, deckung.slice(1)), null, 'fremdes Haarnetz wird abgewiesen');
  // D1235: Die Karten wellen sich mit (Magd, seit D1341 auch Brachgängerin und Brachgänger), um höchstens 13 mm: D1236 schiebt sie zusätzlich in die Lücke über der linken Schläfe, D1237 legt das Seitenhaar an.
  const ort = haar.geometry.getAttribute('position'), neu = duenn.getAttribute('position'); let weit = 0;
  for (let i = 0; i < ort.count; i++) weit = Math.max(weit, Math.hypot(neu.getX(i) - ort.getX(i), neu.getY(i) - ort.getY(i), neu.getZ(i) - ort.getZ(i)));
  assert(weit > .002 && weit < .0128, `${name}: Karten um ${weit} m versetzt`);
  assert.throws(() => baueStraehnen(lies(pfad).slice(0, 5000)));

  // D1231: Grenzen der ganzen Figur mit Strähnen, von Flo freigegeben.
  legeGestaltAn(scene, wahl, 'oberflaeche');
  let figur = duenn.index!.count / 3 - vorher / 3; scene.traverse(o => { if (o instanceof THREE.SkinnedMesh && o.visible) figur += o.geometry.index!.count / 3; });
  // D1237: Die neuen Wimpern ersetzen die alten Bänder. In der Spielkamera (6 m) werden sie nicht gezeichnet.
  const gesicht = scene.getObjectByName('Kopf') as THREE.SkinnedMesh, lid = teileWimpern(gesicht.geometry, gesicht.morphTargetDictionary)!, mehr = (lid.wimpern.index!.count + lid.kopf.index!.count - gesicht.geometry.index!.count) / 3;
  const nah = figur + dreiecke + mehr, spiel = figur + strangausschnitt(stufen, 6).zahl / 3, gross = kb(datei) + kb(grenze.figur);
  console.log(`Einzelsträhnen ${name}: ${dreiecke} Dreiecke, Karten ${vorher / 3} → ${duenn.index!.count / 3}, Figur ${nah} nah, ${Math.round(spiel)} im Spiel, ${gross.toFixed(0)} KB`);
  assert(nah <= grenze.nah && spiel <= grenze.spiel, `${name} mit Strähnen: ${nah} nah, ${spiel} im Spiel`);
  // D1345: Weiter weg weniger Punkte je Strähne, gezeichnet wird nur innerhalb der eigenen Stufe, Anfang und Ende jeder Strähne bleiben.
  for (const [i, s] of stufen.entries()) { const t = strangausschnitt(stufen, s.ab || .3); assert.equal(t.start, s.start); assert(t.start + t.zahl <= s.start + s.zahl); if (i) assert(s.zahl < stufen[i - 1]!.zahl, 'jede Stufe ist leichter'); assert(s.zahl / 6 >= new DataView(lies(pfad)).getUint32(0, true)); }
  assert.deepEqual(straehnenVerstoesse(datei, kb(datei), kb(grenze.figur)), []);
}
assert.equal(straehnenVerstoesse('w-waldlaeufer-straehnen.bin', 1100, 2660).length, 1); assert.equal(straehnenVerstoesse('w-alte-straehnen.bin', 1, 1).length, 1, 'andere Figuren sind nicht freigegeben');

assert.match(bewohnerNahPfad(bewohnerWahl('foerster', 0, undefined, 'dorf-foerster')) ?? '', /m-foerster-fein/, 'D1353: Förster ist Vorgabe'); assert.match(bewohnerNahPfad(bewohnerWahl('werkfrau', 0, undefined, 'dorf-schmied')) ?? '', /w-schmiedin-fein/, 'D1354: Schmiedin ist Vorgabe');
assert.equal(straehnenAnteil(.5), 1); assert.equal(straehnenAnteil(100), .12); assert(straehnenAnteil(4) < straehnenAnteil(2)); assert.equal(straehnenAnteil(1.25), 1, 'im Gespräch alle Strähnen');
