/** D760: die spielbare Brachgängerin gegen Skelett, Namen und Bewegungen, die das Spiel im Modell erwartet. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'meshoptimizer';
import { frisuren, gestaltPfad, gezeigteFrisur, HAARE, hautFarbe, legeGestaltAn, nutzeSchattenhuelle, STANDARD_HELD } from '../src/spieler/held.js';
import { baueKleiderfall } from '../src/spieler/kleiderfall.js';
import { baueSohlenkontakt } from '../src/spieler/sohlenkontakt.js';
import { baueLidschlag, lidform } from '../src/spieler/lidschlag.js';
import { haarbild } from '../tools/haarbau.mjs';

const lader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
lader.register(parser => { parser.loadTextureImage = async () => new THREE.Texture(); return { name: 'Netzprobe' }; });
const lade = (p: string) => lader.parseAsync(Uint8Array.from(readFileSync('public' + p)).buffer, '');

// D1346: Die feinen Figuren sind Vorgabe, sie und er; das Landvolk-Kleid hat noch kein feines Modell. `?heldfein=0` zeigt die alten.
assert.equal(gestaltPfad(STANDARD_HELD), '/figuren/held/w-waldlaeufer-fein.glb');
const STUDIE = '/figuren/held/w-waldlaeufer-fein.glb';
assert.equal(gestaltPfad({ koerper: 'm', kleid: 'waldlaeufer' }), '/figuren/held/m-waldlaeufer-fein.glb');
assert.equal(gestaltPfad({ koerper: 'w', kleid: 'bauer' }), '/figuren/held/w-bauer.glb'); assert.deepEqual(frisuren(STANDARD_HELD), ['Long']); assert.deepEqual(frisuren({ koerper: 'w', kleid: 'bauer' }), HAARE);
const { scene, parser } = await lade(STUDIE), { animations } = await lade('/figuren/held/held-clips.glb');
legeGestaltAn(scene, STANDARD_HELD, 'oberflaeche');
const netze: THREE.SkinnedMesh[] = [];
scene.traverse(o => { if (o instanceof THREE.SkinnedMesh) netze.push(o); });
const sichtbar = netze.filter(o => o.visible && o.name !== 'Wimpern'); // Die Wimpern (D1237, rund 1.700 Dreiecke, nur bis 5 m) entstehen erst im Spiel; `straehnen.test.ts` zählt sie mit.
const dreiecke = sichtbar.reduce((s, o) => s + o.geometry.index!.count / 3, 0);
assert.equal(new Set(netze.map(o => o.skeleton)).size, 1, 'eine Knochenpalette');
assert(sichtbar.length <= 5, 'Zeichenaufrufe ' + sichtbar.length);
assert(dreiecke > 50_000 && dreiecke <= 76_000, 'Dreiecke ' + dreiecke);
for (const o of netze) {
  const g = o.geometry.getAttribute('skinWeight');
  for (let i = 0; i < g.count; i++) assert(Math.abs(g.getX(i) + g.getY(i) + g.getZ(i) + g.getW(i) - 1) < .02, o.name + ' Gewichtssumme');
}
{ // D923: Der Axtstiel liegt auf der Kapuze, statt in ihr zu stecken. Das Modell bringt den Abstand mit, `trageAmKoerper` hängt die Axt danach auf.
  const tief = scene.userData.axtTiefe as number, p = new THREE.Vector3(); assert(tief > .2 && tief < .27, 'Axtabstand ' + tief); let vor = 0, nah = 0;
  scene.updateMatrixWorld(true);
  for (const o of sichtbar) { if (o.name.startsWith('Haar_') || o.name === 'Kopf') continue; const pos = o.geometry.getAttribute('position'); for (let i = 0; i < pos.count; i++) { o.getVertexPosition(i, p).applyMatrix4(o.matrixWorld); if (p.y < 1 || p.y > 1.5 || p.z < .1 || Math.abs(p.x * .9 - (p.y - 1.22) * .42) > .02) continue; nah++; if (p.z > tief - .018) vor++; } }
  assert(nah > 40, 'Rücken unter dem Stiel fehlt: ' + nah); assert.equal(vor, 0, `${vor} Ecken stecken im Axtstiel`);
}
// D1340: Auf dem feinen Kopf sitzt nur das zurückgebundene Haar. Ein Spielstand mit alter Frisur oder Bart zeigt es, seine Wahl bleibt darin stehen; auf den alten Modellen gilt sie weiter.
for (const haar of HAARE) for (const bart of [false, true]) {
  const stand = { ...STANDARD_HELD, haar, bart }, vorher = JSON.stringify(stand);
  legeGestaltAn(scene, stand, 'oberflaeche');
  assert.deepEqual(netze.filter(o => o.visible && o.name.startsWith('Haar_')).map(o => o.name), ['Haar_Long']);
  assert.equal(JSON.stringify(stand), vorher, 'Der Spielstand wurde verändert');
  assert.deepEqual(gezeigteFrisur(stand, false), { haar, bart });
}
legeGestaltAn(scene, STANDARD_HELD, 'oberflaeche');

// Haarkarten: `haarbau.mjs` baut sie bis 19 mm breit, breiter wären es Platten. Kappe und Knoten sind geschlossene Flächen und zählen nicht.
{
  const haar = netze.find(o => o.name === 'Haar_Long')!, idx = haar.geometry.index!, e = [0, 1, 2].map(() => new THREE.Vector3());
  let breit = 0, karten = 0, falsch = 0; const nn = haar.geometry.attributes.normal, n = new THREE.Vector3(), g = new THREE.Vector3(); const uv = haar.geometry.attributes.uv, [mat, rand] = haar.material as unknown as THREE.MeshStandardMaterial[], versatz = mat.map!;
  versatz.updateMatrix(); const feld = (i: number) => new THREE.Vector2(uv.getX(i), uv.getY(i)).applyMatrix3(versatz.matrix).x * 8;
  for (let i = 0; i < idx.count; i += 3) {
    e.forEach((v, k) => v.fromBufferAttribute(haar.geometry.attributes.position, idx.getX(i + k)));
    const kanten = [e[0].distanceTo(e[1]), e[1].distanceTo(e[2]), e[2].distanceTo(e[0])].sort((a, b) => a - b);
    if (feld(idx.getX(i)) >= 7) continue;
    karten++; if (kanten[0] > .0195) breit++;
    n.set(0, 0, 0); for (let k = 0; k < 3; k++) n.add(g.fromBufferAttribute(nn, idx.getX(i + k)));
    if (g.crossVectors(e[1].sub(e[0]), e[2].sub(e[0])).dot(n) < 0) falsch++;
  }
  assert(karten > 12000, `nur ${karten} Kartendreiecke`); assert.equal(breit, 0, `Haar: ${breit} Dreiecke breiter als 19,5 mm`); assert(mat.alphaTest > .3, 'Karten ohne Ausschnitt');
  assert(rand!.transparent && !rand!.depthWrite && rand!.alphaTest < .1 && haar.geometry.groups.length === 2, 'D932: weicher Haarrand fehlt');
  // Beidseitiges Material dreht die Normale der Rückseite um: Verkehrt gewickelte Karten werden schwarz oder glänzen silbern.
  assert(falsch < karten * .03, `${falsch} von ${karten} Kartendreiecken verkehrt gewickelt`);
  // Das Strähnenbild deckt am Ansatz mehr als an der Spitze, einzelne Haare bleiben licht.
  const { d, b, h } = await haarbild(), deckung = (k: number, von: number, bis: number) => { let n = 0, z = 0; for (let y = Math.floor(von * h); y < bis * h; y++) for (let x = k * b / 8; x < (k + 1) * b / 8; x++) { z++; if (d[(y * b + x) * 4 + 3] > 102) n++; } return n / z; };
  for (let k = 0; k < 7; k++) assert(deckung(k, .1, .4) > 1.5 * deckung(k, .85, 1), `Muster ${k} läuft nicht aus`);
  assert(deckung(0, .1, .6) > .6 && deckung(6, .1, .6) < .7 && deckung(7, 0, 1) === 1);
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

// ---- Offener Kragen: im Ausschnitt liegt Haut vorn, daneben Stoff davor
{
  const strahl = new THREE.Raycaster(), vorn = (x: number, y: number) => { strahl.set(new THREE.Vector3(x, y, -1), new THREE.Vector3(0, 0, 1)); return strahl.intersectObjects(sichtbar.filter(o => !o.name.startsWith('Haar_')), false)[0]; };
  scene.updateMatrixWorld(true);
  // D923: Das Halstuch schliesst unten enger als der alte Kragen, Haut liegt ab 1,47 m vorn.
  for (const y of [1.47, 1.49, 1.51]) assert.equal(vorn(0, y)?.object.name, 'Kopf', `Ausschnitt bei ${y} m verdeckt`);
  for (const x of [-.09, .09]) for (const y of [1.4, 1.44]) assert.notEqual(vorn(x, y)?.object.name, 'Kopf', `Haut stösst bei ${x}/${y} m durch die Jacke`);
  // D777: Zwischen Vorderansicht und Profil begrenzte nichts die Wange, sie wurde zur Hamsterbacke. Mass: Tiefe hinter der Hornhaut (z −.076) neben und unter dem Mund, in mm.
  for (const seite of [-1, 1]) for (const [x, y, mindest] of [[50, -60, 10], [55, -60, 18], [60, -50, 24]]) {
    const t = vorn(seite * x / 1000, 1.6524 + y / 1000); assert.equal(t?.object.name, 'Kopf'); const tief = (t.point.z + .076) * 1000;
    assert(tief > mindest, `Wange bei ${seite * x}/${y} mm nur ${tief.toFixed(1)} mm hinter der Hornhaut`);
  }
}

// D778: Offen standen die Lider 11 mm und wirkten aufgerissen, geschlossen blieben 1,5 mm frei. Gemessen von vorn, je Lot durchs Auge: Höhe, auf der vor allem anderen Auge statt Haut liegt. Wimpern (Deckwert 0) zählen nicht.
{
  const netz = sichtbar.find(o => o.name === 'Kopf')!, g = netz.geometry, ort = g.attributes.position!, farbe = g.attributes.color!, form = g.morphAttributes.position![netz.morphTargetDictionary!.Lidschluss!]!, ix = g.index!;
  const spalt = (zu: number, lote: number[]) => {
    const p = (i: number) => new THREE.Vector3(ort.getX(i) + zu * form.getX(i), ort.getY(i) + zu * form.getY(i), ort.getZ(i) + zu * form.getZ(i)), nah: { t: THREE.Triangle; auge: boolean }[] = [];
    for (let i = 0; i < ix.count; i += 3) { const e = [ix.getX(i), ix.getX(i + 1), ix.getX(i + 2)] as const, t = new THREE.Triangle(p(e[0]), p(e[1]), p(e[2])); if (farbe.getW(e[0]) > .25 && Math.abs(t.a.y - 1.6524) < .014 && t.a.z < -.055 && Math.abs(Math.abs(t.a.x) - .031) < .02) nah.push({ t, auge: farbe.getW(e[0]) < .75 }); }
    const von = new THREE.Ray(new THREE.Vector3(), new THREE.Vector3(0, 0, 1)), treffer = new THREE.Vector3();
    return lote.map(x => { let hoch = 0; for (let y = 9; y > -10; y -= .2) { von.origin.set(x / 1000, 1.6524 + y / 1000, -1); let tiefe = Infinity, auge = false; for (const n of nah) if (von.intersectTriangle(n.t.a, n.t.b, n.t.c, false, treffer) && treffer.z < tiefe) { tiefe = treffer.z; auge = n.auge; } if (auge) hoch += .2; } return hoch; });
  };
  for (const [i, h] of spalt(0, [-31, 31]).entries()) assert(h > 8 && h < 10.4, `Auge ${i} steht ${h.toFixed(1)} mm offen, Zielbild rund 9,5 mm`);
  for (const [i, h] of spalt(1, [-37, -31, -25, 25, 31, 37]).entries()) assert(h < .5, `Lid schliesst an Lot ${i} nicht: ${h.toFixed(1)} mm`);
}

// Lidschlag: schliesst ganz, öffnet ganz, und beide Netze laufen gleich.
assert.equal(lidform(0), 0); assert.equal(lidform(.1), 1); assert.equal(lidform(1), 0);
const lid = baueLidschlag(scene, () => 0)!;
assert(lid, 'Lidschluss fehlt');
const traeger = netze.filter(o => o.morphTargetDictionary?.Lidschluss !== undefined);
assert.deepEqual(traeger.map(o => o.name).sort(), ['Kopf', 'Wimpern']);
let zu = 0, schlaege = 0, war = false;
for (let i = 0; i < 60 * 30; i++) {
  lid.schritt(1 / 60);
  const w = traeger.map(o => o.morphTargetInfluences![0]); assert.equal(w[0], w[1], 'Wimpern folgen dem Lid');
  zu = Math.max(zu, w[0]);
  if (w[0] > .5 && !war) schlaege++;
  war = w[0] > .5;
}
assert.equal(zu, 1); assert(schlaege >= 9 && schlaege <= 12, 'Schläge in 30 s: ' + schlaege);
assert.equal(baueLidschlag(new THREE.Group()), null);
// D773: Netzgüte der Gesichtshaut. Spitze Splitter (Kante über dem Achtfachen der Höhe) verderben Schattierung und Mimik.
{
  const g = traeger[0]!.geometry, idx = g.index!, farbe = g.attributes.color!, e = [0, 1, 2].map(() => new THREE.Vector3()); let haut = 0, spitz = 0;
  for (let i = 0; i < idx.count; i += 3) {
    e.forEach((v, k) => v.fromBufferAttribute(g.attributes.position!, idx.getX(i + k)));
    if (e.some((v, k) => v.y < 1.54 || v.y > 1.73 || v.z > -.03 || farbe.getW(idx.getX(i + k)) < .9)) continue;
    const lang = Math.max(e[0]!.distanceTo(e[1]!), e[1]!.distanceTo(e[2]!), e[2]!.distanceTo(e[0]!)), doppelt = e[1]!.clone().sub(e[0]!).cross(e[2]!.clone().sub(e[0]!)).length();
    haut++; if (lang * lang > 8 * doppelt) spitz++;
  }
  assert(haut > 8000, 'Gesicht zu grob: ' + haut); assert(spitz < .03 * haut, `Gesicht: ${spitz} von ${haut} Dreiecken sind Splitter`);
}
// D773: Blick und Ausdrücke. Der Blick bleibt unter 9 Grad und kehrt zurück, Augäpfel drehen sich ohne aus den Lidern zu treten.
{
  const kopf = traeger[0]!, form = kopf.morphTargetDictionary!, werte = kopf.morphTargetInfluences!;
  for (const n of ['BlickSeite', 'BlickHoch', 'Laecheln', 'Ernst', 'Sorge']) assert(form[n] !== undefined, 'Form fehlt: ' + n);
  let saat = 1; const wuerfel = () => (saat = saat * 16807 % 2147483647) / 2147483647, leben = baueLidschlag(scene, wuerfel)!;
  let weit = 0, spruenge = 0, mitte = 0, alt = 0; const schritte = 60 * 60;
  for (let i = 0; i < schritte; i++) { leben.schritt(1 / 60); const x = werte[form.BlickSeite!]!, y = werte[form.BlickHoch!]!; weit = Math.max(weit, Math.hypot(x, y)); if (Math.abs(x - alt) > .004) spruenge++; alt = x; if (Math.hypot(x, y) < .31) mitte++; }
  assert(weit > .2 && weit <= .76, 'Blickweite ' + weit); assert(spruenge > 20, 'Blicksprünge ' + spruenge); assert(mitte > .7 * schritte, 'Blick meist nach vorn: ' + mitte / schritte);
  leben.zeige('Laecheln', .8); for (let i = 0; i < 120; i++) leben.schritt(1 / 60); assert(Math.abs(werte[form.Laecheln!]! - .8) < .01);
  leben.zeige(null); for (let i = 0; i < 180; i++) leben.schritt(1 / 60); assert.equal(werte[form.Laecheln!], 0);
  leben.sieh(.8, 0, 1); for (let i = 0; i < 30; i++) leben.schritt(1 / 60); assert(Math.abs(werte[form.BlickSeite!]! - .8) < .01, 'Wegsehen'); for (let i = 0; i < 40; i++) leben.schritt(1 / 60); assert(Math.abs(werte[form.BlickSeite!]!) < .4, 'Blick kehrt zurück');
  { let weg = 0; for (let i = 0; i < 60 * 60; i++) { leben.schritt(1 / 60, true); if (Math.abs(werte[form.BlickSeite!]!) > .6) weg++; } assert(weg > 60 && weg < 60 * 30, 'Im Gespräch sieht sie zeitweise weg: ' + weg); for (let i = 0; i < 600; i++) leben.schritt(1 / 60); }
  leben.zoegere(); for (let i = 0; i < 30; i++) leben.schritt(1 / 60); assert(werte[form.BlickHoch!]! < -.55, 'Zögern senkt den Blick');
  const v = new THREE.Vector3(), farbe = kopf.geometry.attributes.color!, ruhe = new THREE.Vector3(); let bewegt = 0; werte.fill(0);
  for (let i = 0; i < farbe.count; i++) { werte[form.BlickSeite!] = 0; kopf.getVertexPosition(i, ruhe); werte[form.BlickSeite!] = 1; const d = kopf.getVertexPosition(i, v).distanceTo(ruhe); if (d > .0005) { bewegt++; assert(farbe.getW(i) > .25 && farbe.getW(i) < .75, 'Blick bewegt Haut'); assert(d < .004); } }
  assert(bewegt > 200, 'Augäpfel stehen still'); werte.fill(0);
}

// D923: Jacke, Hose und Stiefel liegen in einem Netz. Der Saum schwingt trotzdem, Hose, Hände und alles über der Hüfte bleiben ruhig.
{
  const netz = sichtbar.find(o => o.geometry.getAttribute('_saum'))!; assert(netz, 'Saumfeld fehlt'); const saum = netz.geometry.getAttribute('_saum'), pos = netz.geometry.getAttribute('position'), p = new THREE.Vector3(), ruhe = Array.from({ length: pos.count }, (_, i) => netz.getVertexPosition(i, new THREE.Vector3()));
  const stoff = baueKleiderfall(scene)!, ort = new THREE.Vector3(); assert(stoff, 'Jackensaum fehlt'); stoff.schritt(1 / 60, ort, 0); for (let i = 0; i < 90; i++) { ort.z -= 3 / 60; stoff.schritt(1 / 60, ort, 0); }
  let weit = 0, tasche = 0; for (let i = 0; i < pos.count; i++) { const d = netz.getVertexPosition(i, p).distanceTo(ruhe[i]!); if (saum.getX(i) < .5) assert(d < 1e-7, 'Hose, Stiefel oder Hand schwingt mit'); else { if (ruhe[i]!.y > 1.2) assert(d < 1e-7, 'Rumpf schwingt mit'); if (saum.getX(i) > .99) weit = Math.max(weit, d); else tasche = Math.max(tasche, d); } }
  assert(weit > .015 && weit < .09, 'Saum schwingt ' + weit); assert(tasche > .015, 'Taschen und Flicken bleiben stehen: ' + tasche);
  stoff.loese(); assert.equal(netz.geometry.morphAttributes.position, undefined);
}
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

// D1343: Der Brachgänger trägt das Skelett seiner bisherigen Gestalt, damit jede Bewegung und jede Waffe sitzt, und hält dieselben Grenzen.
{
  const er = await lade('/figuren/held/m-waldlaeufer-fein.glb'), alt = await lade('/figuren/held/m-waldlaeufer.glb'), wahl = { ...STANDARD_HELD, geschlecht: 'm' as const, koerper: 'm' as const };
  legeGestaltAn(er.scene, wahl, 'oberflaeche'); const teile: THREE.SkinnedMesh[] = []; er.scene.traverse(o => { if (o instanceof THREE.SkinnedMesh) teile.push(o); });
  const zu = teile.filter(o => o.visible && o.name !== 'Wimpern'), summe = zu.reduce((s, o) => s + o.geometry.index!.count / 3, 0), huelle = teile.find(o => o.name.startsWith('Schattenhuelle'))!;
  assert.deepEqual(zu.map(o => o.name.replace(/_\d+$/, '')).sort(), sichtbar.map(o => o.name.replace(/_\d+$/, '')).sort(), 'dieselben Teile wie bei ihr');
  assert(summe > 50_000 && summe <= 76_000, `Brachgänger ${summe} Dreiecke`); assert(huelle.geometry.index!.count / 3 <= 4000); assert.equal(new Set(teile.map(o => o.skeleton)).size, 1);
  er.scene.updateMatrixWorld(true); alt.scene.updateMatrixWorld(true); const a = new THREE.Vector3(), b = new THREE.Vector3(); let knochen = 0;
  const zwischen = teile[0]!.skeleton.bones.filter(k => /^unterarm_(mitte|ende)_[rl]$/.test(k.name)); assert.equal(zwischen.length, 4, 'D1351: je Arm zwei Zwischenknochen, sie entstehen erst beim Laden'); // nicht im alten Modell
  for (const k of teile[0]!.skeleton.bones) { if (zwischen.includes(k)) continue; const g = alt.scene.getObjectByName(k.name); assert(g, `Knochen ${k.name} fehlt im bisherigen Mann`); knochen++; assert(k.getWorldPosition(a).distanceTo(g.getWorldPosition(b)) < .001, `Knochen ${k.name} liegt anders`); }
  for (const o of teile) { const g = o.geometry.getAttribute('skinWeight'); for (let i = 0; i < g.count; i += 7) assert(Math.abs(g.getX(i) + g.getY(i) + g.getZ(i) + g.getW(i) - 1) < .02, `${o.name}: Gewichte`); }
  assert.equal(gezeigteFrisur({ ...wahl, haar: 'Buzzed' }, true).haar, 'Long', 'auch er zeigt nur die Frisur, die sitzt'); console.log(`✓ Brachgänger: ${summe} Dreiecke, ${knochen} Knochen am alten Ort`);
}

{ // D1239: derselbe gepackte Kopf, nur sein Standardmaterial bekommt einen anderen Shader.
  const kopf = sichtbar.find(o => o.name === 'Kopf')!, mat = kopf.material as THREE.MeshStandardMaterial;
  const shader = () => {
    const s = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
    (mat.onBeforeCompile as unknown as (s: object) => void)(s);
    return s;
  };
  const vorher = shader(), alt = mat.customProgramCacheKey(), geometrie = kopf.geometry;
  assert.doesNotMatch(vorher.fragmentShader, /float wurzel/);
  const pfad = '../src/spieler/held.js?vergleichD1239';
  const ort = Object.getOwnPropertyDescriptor(globalThis, 'location');
  Object.defineProperty(globalThis, 'location', { configurable: true, value: { search: '?heldfein=1&kopflicht=1' } });
  try {
    const variante: typeof import('../src/spieler/held.js') = await import(pfad);
    variante.legeWahlAn(scene, STANDARD_HELD, 'oberflaeche');
    const nachher = shader();
    assert.notEqual(mat.customProgramCacheKey(), alt);
    assert.equal(nachher.vertexShader, vorher.vertexShader);
    assert.equal(kopf.geometry, geometrie);
    const uv = geometrie.getAttribute('uv'), farbe = geometrie.getAttribute('color');
    for (const seite of [-1, 1]) {
      let haut = 0;
      for (let i = 0; i < uv.count; i++) {
        if (farbe.getW(i) <= .75 || Math.abs(uv.getX(i) * 2048 - 575) >= 32 || Math.abs(uv.getY(i) * 2048 - 965 - seite * 96) >= 56) continue;
        haut++;
        const frei = farbe.getY(i);
        assert(frei > 0 && frei <= 1);
        // Obergrenze beim ideal weissen Rückstrahler, einschliesslich eines Rückwurfs.
        assert(frei * (1 + (1 - frei)) <= 1);
      }
      assert.equal(haut, 630, 'Lidbereich im gepackten Atlas verschoben');
    }
    assert.match(nachher.fragmentShader, /reflectedLight.indirectDiffuse \*= 1. \+ rueckwurf/);
    assert.match(nachher.fragmentShader, /reflectedLight.directDiffuse \*= mix/);
    assert.match(nachher.fragmentShader, /float wurzel/);
    // gesichtsform.ts ergänzt uniform vec4 iris beim Laden der Editorwahl.
    assert.doesNotMatch(nachher.fragmentShader, /\bfloat\s+iris\b/);
    // D1239: Beide beweglichen Augäpfel teilen die Mitte des 440-Pixel-Felds.
    // Farbgrenzen aus augenbild, nicht die weichere Reflexmaske der Hornhaut.
    const blick = geometrie.morphAttributes.position![kopf.morphTargetDictionary!.BlickSeite!]!;
    for (const seite of [-1, 1]) {
      let mitte = Infinity;
      for (let i = 0; i < uv.count; i++) {
        if (farbe.getW(i) <= .25 || farbe.getW(i) >= .75 || !blick.getX(i)) continue;
        if (kopf.getVertexPosition(i, p).applyMatrix4(kopf.matrixWorld).x * seite <= 0) continue;
        mitte = Math.min(mitte, Math.hypot(uv.getX(i) * 2048 - 1284, uv.getY(i) * 2048 - 1060));
      }
      assert(mitte < .5, 'Pupillenmitte weicht um mindestens einen halben Bildpunkt ab');
    }
    assert(nachher.fragmentShader.includes('length(atlas - vec2(1284.,1060.)) * (26. / 440.)'));
    assert(nachher.fragmentShader.includes('smoothstep(1.8, 2.1, augenabstandMm) * (1. - smoothstep(5.6, 6.4, augenabstandMm))'));
    // Zwei dunkle Texel am Stirnansatz der gepackten Fassung. Der feste
    // Mindestton war bei beiden gleich, der neue folgt ihrer linearen Helligkeit.
    const { default: sharp } = await import('sharp');
    const bild = parser.json.images.find((b: { name: string }) => b.name === 'Kopf Farbe');
    const daten = await parser.getDependency('bufferView', bild.bufferView);
    const { data, info } = await sharp(Buffer.from(daten)).raw().toBuffer({ resolveWithObject: true });
    assert.deepEqual([info.width, info.height], [2048, 2048]);
    const hell = (y: number) => {
      const i = (y * info.width + 350) * info.channels;
      const c = new THREE.Color().setRGB(data[i]! / 255, data[i + 1]! / 255, data[i + 2]! / 255, THREE.SRGBColorSpace);
      return (.2126 * c.r + .7152 * c.g + .0722 * c.b) / .22;
    };
    const a = hell(951), b = hell(952);
    assert(.04 < b && b < a && a < .22);
    // Selbst wenn die gesamte Leuchtdichte im Grünkanal läge, greift
    // bei der hellen Haarwahl an beiden Stellen die Untergrenze.
    const haut = hautFarbe(STANDARD_HELD.haut), gruen = new THREE.Color('#c9a36a').g;
    const grenze = (.2126 * haut.r + .7152 * haut.g + .0722 * haut.b) / .7152;
    assert(grenze * a < gruen && grenze * .22 < gruen);
    assert(gruen * a / .22 > gruen * b / .22);
    assert(nachher.fragmentShader.includes('vec3 wurzelTon = brauenTon * min(1., wurzelHell / .22)'));
    assert(nachher.fragmentShader.includes('max(diffuseColor.rgb, wurzelTon)'));
    assert.match(nachher.fragmentShader, /float irisFasern/);
    assert.match(nachher.fragmentShader, /dot\(spiegel, directionalLights\[0\].direction\)/);
    assert.match(nachher.fragmentShader, /mapN.xy \*= normalScale \* \(1. \+ .14 \* gesicht\)/);
    assert.match(nachher.fragmentShader, /float lid = gesicht/);
    assert.match(nachher.fragmentShader, /#define RE_Direct hautlicht/);
    assert.equal((nachher.fragmentShader.match(/texture2D\( normalMap/g) ?? []).length, (THREE.ShaderChunk.normal_fragment_maps.match(/texture2D\( normalMap/g) ?? []).length);
    const teile: THREE.SkinnedMesh[] = [];
    scene.traverse(o => { if (o instanceof THREE.SkinnedMesh) teile.push(o); });
    assert.deepEqual(teile.map(o => o.uuid), netze.map(o => o.uuid));
    for (const w of [{ ...STANDARD_HELD, koerper: 'm' as const }, { ...STANDARD_HELD, eigen: 'w-magd' }]) {
      variante.legeWahlAn(scene, w);
      assert.equal(mat.customProgramCacheKey(), alt);
      assert.equal(shader().fragmentShader, vorher.fragmentShader);
    }
  } finally {
    if (ort) Object.defineProperty(globalThis, 'location', ort);
    else Reflect.deleteProperty(globalThis, 'location');
  }
}
