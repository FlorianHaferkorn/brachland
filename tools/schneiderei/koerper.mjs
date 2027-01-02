/**
 * D1656, D1767 · node --import tsx tools/schneiderei/koerper.mjs [Ausgabeordner] [foerster|wirt|brachgaengerin]
 * Der geschlossene MPFB-Grundkörper der Figur (CC0, lokale Daten wie in
 * koerperbau.mjs), ohne Kleidung, Haar oder Hilfsflächen. Längen in Metern.
 * GLB mit +Y oben und +Z nach vorn, Maße in Blender-Achsen (+Z oben, −Y vorn).
 * Beim Absenken gilt Gewicht Stand = t und Gewicht Bogen = 4 t (1 − t).
 */
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import * as T from 'three';
import { BAUTEN, MASSE, baueHaltung, leseBindung, menschlicheMasse } from '../../src/spieler/koerpermass.ts';
import { BEWOHNER } from '../bewohnerschnitt.mjs';
import { GAENGERKOERPER, verdichte } from '../kleidbau.mjs';
import { baueKoerper } from '../koerperbau.mjs';
import { wirtkoerper } from './wirtkoerper.mjs';

// Je Figur: Bau im Spiel, Grundkörper, Messhöhe der Brust in m, erlaubte Spannen für Brustumfang und Höhe.
const FIGUREN = {
  foerster: { bau: 'foersterSchnitt', form: orte => baueKoerper(BEWOHNER.foerster.koerper, orte), brust: 1.33, umfang: [.9, 1.1], hoehe: [1.7, 1.85] },
  // D1818 · Maße nach MASSE.w ohne eigenen Bau, wie im Spiel. Skelett aus der Figur selbst.
  brachgaengerin: { art: 'w', skelett: 'public/figuren/held/w-waldlaeufer-fein.glb', form: orte => baueKoerper(GAENGERKOERPER, orte), brust: 1.31, umfang: [.78, 1.05], hoehe: [1.6, 1.8] },
  wirt: { bau: 'wirtSchneider', form: wirtkoerper, brust: 1.22, umfang: [.95, 1.2], hoehe: [1.6, 1.75] },
};
const wer = process.argv[3] ?? 'foerster', figur = FIGUREN[wer];
assert(figur, 'Unbekannte Figur ' + wer);
const bau = figur.bau, art = figur.art ?? 'm', masz = { arm: 1, ...BAUTEN[bau] };
const ausgabe = process.argv[2] ?? '.cache/schneiderei';
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const gelenke = (await io.read(figur.skelett ?? BEWOHNER[wer].skelett)).getRoot().listSkins()[0].listJoints();
const nummer = new Map(gelenke.map((g, i) => [g.getName(), i]));
const koerper = figur.form(new Map(gelenke.map(g => [g.getName(), g.getWorldTranslation()])));
const { P, F, von } = verdichte(koerper.F.filter((_, i) => koerper.gruppe[i] === 'body'), koerper.P);
const dreiecke = F.flatMap(([a, b, c, d]) => [[a, b, c], [a, c, d]]);
const knochen = gelenke.map(g => {
  const b = new T.Bone();
  b.name = g.getName();
  b.position.fromArray(g.getTranslation());
  b.quaternion.fromArray(g.getRotation());
  return b;
});
const gelenk = name => knochen[nummer.get(name)];
const wurzel = gelenk('root');
for (const [i, g] of gelenke.entries()) {
  if (knochen[i] !== wurzel) gelenk(g.getParentNode().getName()).add(knochen[i]);
}
wurzel.quaternion.fromArray(gelenke[nummer.get('root')].getWorldRotation());
wurzel.updateMatrixWorld(true);

function hautnetz() {
  const netz = new T.BufferGeometry();
  const index = [], gewicht = [];
  for (const i of von) {
    const anteile = koerper.G[i];
    assert(anteile.length > 0 && anteile.length <= 4);
    for (let j = 0; j < 4; j++) {
      index.push(anteile[j] ? nummer.get(anteile[j][0]) : 0);
      gewicht.push(anteile[j]?.[1] ?? 0);
    }
  }
  netz.setAttribute('position', new T.Float32BufferAttribute(P.flat(), 3));
  netz.setAttribute('skinIndex', new T.Uint16BufferAttribute(index, 4));
  netz.setAttribute('skinWeight', new T.Float32BufferAttribute(gewicht, 4));
  const haut = new T.SkinnedMesh(netz);
  haut.bind(new T.Skeleton(knochen));
  haut.userData.bau = bau;
  menschlicheMasse(haut, art);
  return haut;
}
const haut = hautnetz();
const bindung = leseBindung(haut.skeleton);
const ort = name => gelenk(name).getWorldPosition(new T.Vector3());

// Beide Seiten in A exakt 45° zur Lotrechten, Ellenbogen gestreckt.
// Die gesamte Hand behält die Orientierung relativ zum Unterarm.
function aHaltung() {
  for (const seite of ['l', 'r']) {
    const achse = new T.Vector3(seite === 'l' ? -1 : 1, -1, 0).normalize();
    for (const [von, bis] of [['upperarm_', 'lowerarm_'], ['lowerarm_', 'hand_']]) {
      const b = gelenk(von + seite);
      const weg = ort(bis + seite).sub(ort(b.name)).normalize();
      const dreh = new T.Quaternion().setFromUnitVectors(weg, achse);
      const welt = b.getWorldQuaternion(new T.Quaternion()).premultiply(dreh);
      b.quaternion.copy(b.parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(welt));
    }
  }
  wurzel.updateMatrixWorld(true);
}

// Gleiche Lage wie im Spiel, erstes Bild im ruhenden Stand.
async function stand() {
  const quelle = (await io.read('public/figuren/held/held-clips.glb')).getRoot();
  const idle = quelle.listAnimations().find(c => c.getName() === 'Idle');
  const spuren = idle.listChannels().map(c => {
    const s = c.getSampler(), name = c.getTargetNode().getName(), dreh = c.getTargetPath() === 'rotation';
    const Spur = dreh ? T.QuaternionKeyframeTrack : T.VectorKeyframeTrack;
    return new Spur(name + (dreh ? '.quaternion' : '.position'), s.getInput().getArray(), s.getOutput().getArray());
  });
  const [pose] = baueHaltung([new T.AnimationClip('Idle', -1, spuren)], bindung, art, BAUTEN[bau]);
  for (const spur of pose.tracks) {
    const [name, feld] = spur.name.split('.');
    if (name !== 'root') gelenk(name)[feld].fromArray(spur.values);
  }
  wurzel.updateMatrixWorld(true);
}

const blender = ({ x, y, z }) => [-x, z, y];
function punkte() {
  return P.map((_, i) => {
    const { x, y, z } = haut.getVertexPosition(i, new T.Vector3());
    return new T.Vector3(-x, y, -z);
  });
}
aHaltung();
const A = punkte();
const anfang = knochen.map(b => ({ ort: b.position.clone(), dreh: b.quaternion.clone() }));
const arm = seite => ({
  schulter: blender(ort('upperarm_' + seite)),
  ellenbogen: blender(ort('lowerarm_' + seite)),
  handgelenk: blender(ort('hand_' + seite)),
});
const masse = arm('l'), rechts = arm('r');
await stand();
const Stand = punkte();
masse.stand = arm('l');
rechts.stand = arm('r');

// Das lineare Formziel allein zieht die Hände auf einer Sehne einwärts.
// Die Mitte am Skelett mit halben Gelenkwinkeln lösen. Das zweite Ziel
// ergänzt die Abweichung von der Sehne als quadratische Näherung.
for (const [i, b] of knochen.entries()) {
  b.position.lerp(anfang[i].ort, .5);
  b.quaternion.slerp(anfang[i].dreh, .5);
}
wurzel.updateMatrixWorld(true);
const mitte = punkte(), halb = arm('l'), halbRechts = arm('r');
const bogen = mitte.map((p, i) => p.clone().sub(A[i].clone().lerp(Stand[i], .5)));

// Waagerechter Schnitt. Nur den Rumpf wählen, das Maßband überspannt Mulden.
function umfang(punkte, hoehe) {
  const schnitt = new Map(), kanten = new Map();
  for (const f of dreiecke) {
    const paar = [];
    for (let i = 0; i < 3; i++) {
      const a = f[i], b = f[(i + 1) % 3], p = punkte[a], q = punkte[b];
      if ((p.y > hoehe) === (q.y > hoehe)) continue;
      const kante = Math.min(a, b) * P.length + Math.max(a, b);
      const ort = p.clone().lerp(q, (hoehe - p.y) / (q.y - p.y));
      schnitt.set(kante, new T.Vector2(ort.x, -ort.z));
      if (!kanten.has(kante)) kanten.set(kante, []);
      paar.push(kante);
    }
    if (!paar.length) continue;
    assert.equal(paar.length, 2);
    const [a, b] = paar;
    kanten.get(a).push(b);
    kanten.get(b).push(a);
  }
  while (kanten.size) {
    const ring = [];
    let k = kanten.keys().next().value;
    while (k !== undefined) {
      ring.push(schnitt.get(k));
      const nachbarn = kanten.get(k);
      kanten.delete(k);
      k = nachbarn.find(n => kanten.has(n));
    }
    if (!ring.some(p => p.x > 0) || !ring.some(p => p.x < 0)) continue;
    ring.sort((a, b) => a.x - b.x || a.y - b.y);
    function halb(liste) {
      const h = [];
      for (const p of liste) {
        while (h.length > 1 && h.at(-1).clone().sub(h.at(-2)).cross(p.clone().sub(h.at(-1))) <= 0) h.pop();
        h.push(p);
      }
      return h.slice(0, -1);
    }
    const band = [...halb(ring), ...halb(ring.reverse())];
    return band.reduce((s, p, i) => s + p.distanceTo(band.at(i - 1)), 0);
  }
  throw new Error('Rumpf fehlt auf Höhe ' + hoehe);
}

// Messhöhe als Setzung am vordersten Brustpunkt unter der Achsel.
masse.figur = wer;
masse.brusthoehe = figur.brust;
masse.brustumfang = umfang(A, masse.brusthoehe);
assert(masse.brustumfang > figur.umfang[0] && masse.brustumfang < figur.umfang[1], 'Brustumfang ' + masse.brustumfang);
let groessterFehler = 0;
for (const [seite, zwischen] of [[masse, halb], [rechts, halbRechts]]) for (let schritt = 0; schritt <= 100; schritt++) {
  const t = schritt / 100;
  const punkt = name => {
    const start = new T.Vector3(...seite[name]), ende = new T.Vector3(...seite.stand[name]);
    const hub = new T.Vector3(...zwischen[name]).sub(start.clone().lerp(ende, .5));
    return start.lerp(ende, t).addScaledVector(hub, 4 * t * (1 - t));
  };
  for (const [start, ende, soll] of [['schulter', 'ellenbogen', 'oberarm'], ['ellenbogen', 'handgelenk', 'unterarm']]) {
    const weg = punkt(ende).sub(punkt(start));
    const fehler = Math.abs(weg.length() - (masz.masse?.[soll] ?? MASSE[art][soll]) * masz.arm * (masz.mal ?? 1));
    groessterFehler = Math.max(groessterFehler, fehler);
    if (schritt % 50 === 0) assert(fehler < 1e-5);
    if (!schritt) assert(Math.abs(weg.angleTo(new T.Vector3(0, 0, -1)) - Math.PI / 4) < 1e-5);
  }
}
console.log('Größte Längenabweichung am Arm im Wechsel:', (1000 * groessterFehler).toFixed(3), 'mm');
assert(groessterFehler < .001);
assert(masse.stand.handgelenk[0] < masse.handgelenk[0] && masse.stand.handgelenk[2] < masse.handgelenk[2]);

function ausfuhr() {
  const d = new Document(), puffer = d.createBuffer();
  const feld = (art, werte) => d.createAccessor().setBuffer(puffer).setType(art).setArray(werte);
  const position = punkte => feld('VEC3', Float32Array.from(punkte.flatMap(p => p.toArray())));
  const weg = Stand.map((p, i) => p.clone().sub(A[i]));
  const form = d.createPrimitiveTarget('Stand').setAttribute('POSITION', position(weg));
  const korrektur = d.createPrimitiveTarget('Bogen').setAttribute('POSITION', position(bogen));
  // Extras halten den statischen Körper für Blender skelettfrei. Einkleiden
  // braucht dadurch keinen Zugriff auf die externe MPFB-Installation.
  const haut = d.createPrimitive().setExtras({ gewichte: von.map(i => koerper.G[i]) })
    .setAttribute('POSITION', position(A))
    .setIndices(feld('SCALAR', Uint16Array.from(dreiecke.flat()))).addTarget(form).addTarget(korrektur);
  const netz = d.createMesh('Förster').addPrimitive(haut).setWeights([0, 0]).setExtras({ targetNames: ['Stand', 'Bogen'] });
  const szene = d.createScene().addChild(d.createNode('Förster').setMesh(netz));
  d.getRoot().setDefaultScene(szene);
  return io.writeBinary(d);
}

// Am exportierten Netz prüfen, dass jede Kante in beiden Richtungen genau
// einmal vorkommt. Die beiden Formen müssen nichtentartet und nach außen zeigen.
async function pruefe(glb) {
  const netz = (await io.readBinary(glb)).getRoot().listMeshes()[0];
  assert.deepEqual(netz.getExtras().targetNames, ['Stand', 'Bogen']);
  assert.deepEqual(netz.getWeights(), [0, 0]);
  const haut = netz.listPrimitives()[0], index = haut.getIndices().getArray();
  const grund = haut.getAttribute('POSITION'), weg = haut.listTargets()[0].getAttribute('POSITION');
  const hub = haut.listTargets()[1].getAttribute('POSITION');
  assert.equal(grund.getCount(), P.length);
  assert.equal(weg.getCount(), P.length);
  assert.equal(hub.getCount(), P.length);
  const kanten = new Set();
  for (let i = 0; i < index.length; i += 3) {
    for (let j = 0; j < 3; j++) {
      const a = index[i + j], b = index[i + (j + 1) % 3];
      assert(!kanten.has(a * P.length + b), 'Doppelte gerichtete Kante');
      kanten.add(a * P.length + b);
    }
  }
  for (const k of kanten) assert(kanten.has((k % P.length) * P.length + Math.floor(k / P.length)), 'Offene Kante');
  assert.equal(P.length - kanten.size / 2 + index.length / 3, 2);
  console.log(P.length, 'Punkte,', index.length / 3, 'Dreiecke, 0 offene Kanten');
  for (const [name, t, soll] of [['A', 0, A], ['Mitte', .5, mitte], ['Stand', 1, Stand]]) {
    const punkte = Array.from({ length: P.length }, (_, i) => {
      const p = new T.Vector3(...grund.getElement(i, []))
        .addScaledVector(new T.Vector3(...weg.getElement(i, [])), t)
        .addScaledVector(new T.Vector3(...hub.getElement(i, [])), 4 * t * (1 - t));
      assert(p.distanceTo(soll[i]) < 1e-6);
      return p;
    });
    const hoehe = new T.Box3().setFromPoints(punkte).getSize(new T.Vector3()).y;
    assert(hoehe > figur.hoehe[0] && hoehe < figur.hoehe[1], 'Höhe ' + hoehe);
    let volumen = 0;
    for (let i = 0; i < index.length; i += 3) {
      const a = punkte[index[i]], b = punkte[index[i + 1]], c = punkte[index[i + 2]];
      const normal = b.clone().sub(a).cross(c.clone().sub(a));
      assert(normal.lengthSq() > 0, 'Entartetes Dreieck bei ' + i / 3);
      volumen += normal.dot(a) / 6;
    }
    assert(volumen > 0, 'Volumen ' + volumen);
    console.log(name, 'Höhe', hoehe.toFixed(4), 'm, Volumen', (volumen * 1000).toFixed(2), 'l');
  }
}
const glb = await ausfuhr();
await pruefe(glb);
await mkdir(ausgabe, { recursive: true });
await writeFile(ausgabe + '/koerper.glb', glb);
await writeFile(ausgabe + '/masse.json', JSON.stringify(masse, null, 2) + '\n');
console.log('Maße in Metern:', masse);
