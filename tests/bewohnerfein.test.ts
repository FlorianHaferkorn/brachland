/** D929: Bursche, Wirt und die Alte (seit D1346 Vorgabe): nah und fern gegen Skelett, Namen, Kleidung und Bewegungen, die das Spiel erwartet. Die Magd prüft `magdfein.test.ts`. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'meshoptimizer';
import { bewohnerNahPfad, bewohnerPfad, bewohnerWahl, bindeAnSkelett, legeGestaltAn, nutzeSchattenhuelle } from '../src/spieler/held.js';
import { STOFFLICHT } from '../src/spieler/lagenstoff.js';
import { BILDER_MIT_DECKUNG, GETEILTE_BILDER } from '../src/scenes/nahfigur.js';
import { baueLidschlag } from '../src/spieler/lidschlag.js';
import { baueSohlenkontakt } from '../src/spieler/sohlenkontakt.js';

const ORDNER = process.env.FIGUREN ?? 'public/figuren/held';
// D1570: Eine einzelne Nahprobe mit dem unveränderten Dorf gemeinsam prüfen.
const probe = process.env.FOERSTERPROBE;
const nahdatei = (d: string) => d === 'm-foerster' && probe ? probe : `${ORDNER}/${d}-fein.glb`;
const lader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
lader.register(parser => { parser.loadTextureImage = async () => new THREE.Texture(); return { name: 'Netzprobe' }; });
const lade = (p: string) => lader.parseAsync(Uint8Array.from(readFileSync(p)).buffer, '');
const netzeVon = (o: THREE.Object3D) => { const l: THREE.SkinnedMesh[] = []; o.traverse(n => { if (n instanceof THREE.SkinnedMesh) l.push(n); }); return l; };
const { animations } = await lade('public/figuren/held/held-clips.glb'), p = new THREE.Vector3();

/** Strahl von vorn: x, y in der Bindepose und das Netz, das dort liegen muss. Haut im Ausschnitt, an Hals und Händen, sonst Kleidung. */
const FIGUREN: Record<string, { datei: string; ort?: string; treffer: (readonly [number, number, 'Kopf' | 'Magd_Kleid_Feet'])[] }> = {
  bursche: { datei: 'm-bursche', treffer: [[0, 1.42, 'Kopf'], [0, 1.2, 'Magd_Kleid_Feet'], [.12, 1.3, 'Magd_Kleid_Feet'], [-.1, .7, 'Magd_Kleid_Feet'], [.1, .06, 'Magd_Kleid_Feet']] },
  wirt: { datei: 'm-wirt', treffer: [[0, 1.51, 'Kopf'], [0, 1.2, 'Magd_Kleid_Feet'], [.13, 1.2, 'Magd_Kleid_Feet'], [-.1, .7, 'Magd_Kleid_Feet'], [.1, .06, 'Magd_Kleid_Feet']] },
  alte: { datei: 'w-alte', treffer: [[0, 1.48, 'Kopf'], [0, 1.2, 'Magd_Kleid_Feet'], [.12, 1.2, 'Magd_Kleid_Feet'], [0, .6, 'Magd_Kleid_Feet'], [.1, .06, 'Magd_Kleid_Feet']] },
  foerster: { datei: 'm-foerster', treffer: [[0, 1.58, 'Kopf'], [0, 1.2, 'Magd_Kleid_Feet'], [.13, 1.2, 'Magd_Kleid_Feet'], [-.1, .7, 'Magd_Kleid_Feet'], [.1, .06, 'Magd_Kleid_Feet']] },
  werkfrau: { datei: 'w-schmiedin', ort: 'dorf-schmied', treffer: [[0, 1.48, 'Kopf'], [0, 1.2, 'Magd_Kleid_Feet'], [.12, 1.2, 'Magd_Kleid_Feet'], [0, .6, 'Magd_Kleid_Feet'], [.1, .06, 'Magd_Kleid_Feet']] },
};
/** Oberkante der Haut in der Bindepose, Meter (D935). */
const SCHEITEL: Record<string, number> = { bursche: 1.795, wirt: 1.792, alte: 1.74, foerster: 1.79, werkfrau: 1.727 };
/** Bilder einer Datei: Name und Prüfsumme, mit `deckung` nur die mit Deckkraft (WebP: Merker im Kopf `VP8X`). */
const bilderVon = (f: string, deckung = false) => { const r = readFileSync(f), n = r.readUInt32LE(12), j = JSON.parse(r.subarray(20, 20 + n).toString()); return new Map<string, string>(j.images.map((q: { name: string; bufferView: number }) => { const v = j.bufferViews[q.bufferView], o = 28 + n + (v.byteOffset ?? 0); if (deckung && !(r.toString('latin1', o + 12, o + 16) === 'VP8X' && r[o + 20]! & 16)) return ['', '']; return [q.name, createHash('sha1').update(r.subarray(o, o + v.byteLength)).digest('hex')]; })); };
{ // Geteilt wird nach Namen: Dahinter muss in jeder Datei dasselbe Bild stehen.
  const alle = ['w-magd', 'w-waldlaeufer', ...Object.values(FIGUREN).map(f => f.datei)].map(d => [d, bilderVon(nahdatei(d))] as const);
  for (const name of GETEILTE_BILDER) { const mit = alle.filter(([, b]) => b.has(name)); for (const [d, b] of mit) assert.equal(b.get(name), mit[0]![1].get(name), `${d}: ${name} weicht von ${mit[0]![0]} ab`); }
  // D1226: Ein Bild mit Deckkraft, das nicht auf der Liste steht, verliert sie beim Hochladen.
  for (const datei of ['w-magd', 'w-waldlaeufer', ...Object.values(FIGUREN).map(f => f.datei)]) { const mit = [...bilderVon(nahdatei(datei), true).keys()].filter(Boolean); assert.equal(mit.length, 1, `${datei}: genau ein Haarbild mit Deckkraft`); assert(BILDER_MIT_DECKUNG.has(mit[0]!), `${datei}: ${mit[0]} fehlt in BILDER_MIT_DECKUNG`); }
}
{ // D1342: Das Fernmodell backt dieselben Stoffwerte, die der Schattierer in der Nähe rechnet.
  const s = readFileSync('tools/fernfigur.mjs', 'utf8').match(/STOFFLICHT = (\{[^}]*\})/)![1]!; assert.deepEqual(Object.fromEntries([...s.matchAll(/(\w+): ([\d.]+)/g)].map(m => [m[1], +m[2]!])), { ...STOFFLICHT });
}
for (const [figur, { datei, treffer, ort }] of Object.entries(FIGUREN)) {
  const wahl = bewohnerWahl(figur, 0, undefined, ort ?? 'dorf-' + figur)!; assert.equal(bewohnerNahPfad(wahl), `/figuren/held/${datei}-fein.glb`); assert.equal(bewohnerPfad(wahl), `/figuren/held/${datei}-fern.glb`); assert.equal(bewohnerNahPfad(bewohnerWahl(figur, 0, undefined, 'anderswo')), null, 'nur am eigenen Ort');
  assert.equal(bewohnerNahPfad(wahl, true), figur === 'foerster' ? '/.cache/d1575-foerster-4.glb' : bewohnerNahPfad(wahl));
  assert.equal(bewohnerNahPfad(wahl, 5), figur === 'foerster' ? '/.cache/d1575-foerster-5.glb' : bewohnerNahPfad(wahl));
  const { scene, animations: eigeneClips } = await lade(nahdatei(datei)); legeGestaltAn(scene, { ...wahl, haar: 'Long' });
  const netze = netzeVon(scene), sichtbar = netze.filter(o => o.visible && o.name !== 'Wimpern') /* entstehen erst im Spiel (D1237), im Modell zählen sie nicht */, dreiecke = sichtbar.reduce((s, o) => s + o.geometry.index!.count / 3, 0);
  assert.equal(new Set(netze.map(o => o.skeleton)).size, 1, figur + ': eine Knochenpalette');
  assert.deepEqual(sichtbar.map(o => o.name).sort(), ['Haar_Long', 'Kopf', 'Magd_Kleid_Feet'], figur);
  // Mehr Dreiecke für den Faltenwurf nur in der beauftragten Försterprobe.
  const zuschnitt = figur === 'foerster' && (probe || process.env.FIGUREN);
  if (zuschnitt) {
    assert(readFileSync(nahdatei(datei)).length <= 3200 * 1024, 'Försterprobe über 3.200 KB');
    if (probe) {
      const kleid = sichtbar.find(n => n.name === 'Magd_Kleid_Feet')!;
      const material = kleid.material as THREE.MeshStandardMaterial;
      assert.equal(eigeneClips.length, 0, 'Eigene Clips würden die Standhand überlagern');
      if (process.env.FOERSTERSTOFF === '5') {
        assert.equal(material.userData.foersterstoff, 5, 'Falsche Försterprobe');
        assert.equal(material.userData.filzabgleich.length, 3);
        assert(material.userData.filzabgleich.every((v: number) => v >= .35 && v <= 1.8));
      }
      assert(material.userData.stofffall && material.aoMap, 'Faltenkarte fehlt');
      const uv = kleid.geometry.getAttribute('uv1');
      assert.equal(uv.count, kleid.geometry.getAttribute('position').count);
      for (let i = 0; i < uv.count; i++) {
        assert(uv.getX(i) >= 0 && uv.getX(i) <= 1 && uv.getY(i) >= 0 && uv.getY(i) <= 1);
      }
    }
  }
  assert(dreiecke > 40_000 && dreiecke <= (zuschnitt ? 90_000 : 76_000), `${figur}: ${dreiecke} Dreiecke`);
  for (const o of netze) { const g = o.geometry.getAttribute('skinWeight'); for (let i = 0; i < g.count; i++) assert(Math.abs(g.getX(i) + g.getY(i) + g.getZ(i) + g.getW(i) - 1) < .02, `${figur} ${o.name} Gewichtssumme`); }
  const huelle = netze.find(o => o.name === 'Schattenhuelle')!; assert(huelle.geometry.index!.count / 3 <= 4000); assert(nutzeSchattenhuelle(scene, 1)); assert.deepEqual(netze.filter(o => o.castShadow).map(o => o.name), ['Schattenhuelle']);
  assert(baueLidschlag(scene, () => 0), figur + ': Lidschluss fehlt'); assert(baueSohlenkontakt(scene), figur + ': Sohlenkontakt findet keine Stiefel');

  scene.updateMatrixWorld(true); const strahl = new THREE.Raycaster(), fest = sichtbar.filter(o => !o.name.startsWith('Haar_'));
  for (const [x, y, soll] of treffer) { strahl.set(new THREE.Vector3(x, y, -1), new THREE.Vector3(0, 0, 1)); assert.equal(strahl.intersectObjects(fest, false)[0]?.object.name, soll, `${figur} bei ${x}/${y}`); }
  { // D935: Der Kopf sitzt tiefer als bei der Brachgängerin, deren langen Hals alle geerbt hatten. Die Schattenhülle ist nah und fern dieselbe: Weicht sie ab, ist das Fernmodell veraltet und der Kopf springt beim Wechsel.
    const hoch = (o: THREE.SkinnedMesh) => { const P = o.geometry.getAttribute('position'); let h = 0; for (let i = 0; i < P.count; i++) h = Math.max(h, P.getY(i)); return h; }, scheitel = hoch(sichtbar.find(o => o.name === 'Kopf')!);
    assert(Math.abs(scheitel - SCHEITEL[figur]!) < .004, `${figur}: Scheitel ${scheitel.toFixed(3)} m`); const nah = hoch(huelle), weit = hoch(netzeVon((await lade(`${ORDNER}/${datei}-fern.glb`)).scene).find(o => o.name === 'Schattenhuelle')!); assert(Math.abs(nah - weit) < .001, `${figur}: Fernmodell veraltet, Hülle nah ${nah.toFixed(3)}, fern ${weit.toFixed(3)} m`); }
  // Hosenbeine: Der Stoff hing im ersten Zuschnitt am andern Bein und stand beim Gehen in Zacken.
  if (figur !== 'alte' && figur !== 'werkfrau') /* Rock und Schürze hängen an beiden Beinen */ { const o = sichtbar.find(n => n.name === 'Magd_Kleid_Feet')!, g = o.geometry, P = g.getAttribute('position'), J = g.getAttribute('skinIndex'), W = g.getAttribute('skinWeight'), namen = o.skeleton.bones.map(b => b.name); let fremd = 0;
    for (let i = 0; i < P.count; i++) { if (P.getY(i) > .7) continue; const seite = P.getX(i) < 0 ? '_r' : '_l'; for (let k = 0; k < 4; k++) if (W.getComponent(i, k) > .05 && namen[J.getComponent(i, k)]!.endsWith(seite)) fremd++; } assert.equal(fremd, 0, `${figur}: ${fremd} Ecken hängen am andern Bein`); }

  const mixer = new THREE.AnimationMixer(scene);
  for (const [name, unten] of [['Idle', .03], ['Walk', .08], ['Gruss', .03]] as const) {
    const clip = animations.find(c => c.name === name)!; assert(clip, name); mixer.stopAllAction(); mixer.clipAction(clip).reset().play(); let tief = Infinity;
    for (const t of [0, .33, .66]) { mixer.setTime(t * clip.duration); scene.updateMatrixWorld(true); let tiefste = Infinity;
      for (const o of sichtbar) for (let i = 0; i < o.geometry.attributes.position!.count; i += 7) { o.getVertexPosition(i, p).applyMatrix4(o.matrixWorld); assert(p.y > -.12 && p.y < 2.1 && Math.hypot(p.x, p.z) < 1.2, `${figur} ${name} ${o.name}: ${p.toArray()}`); tiefste = Math.min(tiefste, p.y); }
      tief = Math.min(tief, Math.abs(tiefste)); }
    assert(tief < unten, `${figur} ${name}: Sohle ${tief.toFixed(3)} m über dem Boden`);
  }
  const fern = (await lade(`${ORDNER}/${datei}-fern.glb`)).scene, leicht = netzeVon(fern).sort((a, b) => a.name < b.name ? -1 : 1); assert.deepEqual(leicht.map(o => o.name), ['Fernfigur_Feet', 'Schattenhuelle']);
  assert(leicht[0]!.geometry.index!.count / 3 <= 9000); assert(baueSohlenkontakt(fern), figur + ': Sohlenkontakt fern'); assert(bindeAnSkelett((await lade(nahdatei(datei))).scene, fern), figur + ': Knochen fehlen');
  console.log(`✓ ${figur}: ${dreiecke} Dreiecke, ${sichtbar.length} Netze, Schattenhülle ${huelle.geometry.index!.count / 3}, fern ${leicht[0]!.geometry.index!.count / 3}`);
}
