/** D1710 · Maße am gepackten Schneider-GLB in der angezogenen Standlage, in m. */
import assert from 'node:assert/strict';
import { statSync } from 'node:fs';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import { MeshBVH } from 'three-mesh-bvh';
import * as T from 'three';
import { skelett } from '../tools/schneiderei/einkleiden.mjs';
import { schneiderShader } from '../src/spieler/schneiderstoff.js';

const datei = (process.env.SCHNEIDER_ORDNER ?? 'public/figuren/held') + '/m-foerster-schneider.glb';
assert(statSync(datei).size <= 4640000);
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const modell = await io.read(datei);
const rig = await skelett(modell);
const v = () => new T.Vector3();

function lage(name) {
  const knoten = modell.getRoot().listNodes().find(n => n.getName() === name);
  const netz = knoten.getMesh().listPrimitives()[0];
  const wert = (typ, i) => netz.getAttribute(typ).getElement(i, []);
  const punkte = Array.from({ length: netz.getAttribute('POSITION').getCount() }, (_, i) => v().fromArray(wert('POSITION', i)));
  const g = punkte.map((_, i) => wert('JOINTS_0', i).map((nr, j) =>
    [rig.gelenke[nr].getName(), wert('WEIGHTS_0', i)[j]]).filter(([, w]) => w > 0));
  const stand = rig.ziehe(punkte, g);
  const ort = punkte.map((_, i) => stand.getVertexPosition(i, v()));
  const index = Array.from(netz.getIndices().getArray());
  const bahn = name => {
    const [ab, n] = knoten.getExtras().bahnen[name];
    return index.slice(ab, ab + n);
  };
  const baum = (feld = index) => new MeshBVH(new T.BufferGeometry().setFromPoints(ort).setIndex(feld));
  return { ort, bahn, baum, wert };
}

const { ort, bahn, baum, wert } = lage('SchneiderKleid');
const haut = lage('Kopf').baum(), kleid = baum();
const aussen = new Set([...bahn('hemd-kragen'), ...bahn('hemd-steg')]);
const innen = new Set(bahn('hemd-kragen-futter'));
const faden = i => wert('TEXCOORD_1', i);
const gegen = new Map([...innen].map(i => [faden(i).join('/'), i]));
const reihen = new Map();
for (const i of aussen) {
  const [x, y] = faden(i);
  const j = gegen.get([x, y].join('/'));
  assert(innen.has(j), 'Innenseite fehlt');
  assert(Math.abs(ort[i].distanceTo(ort[j]) - .0015) < .00001, 'Stoffdicke');
  const [rot, gruen, blau] = wert('COLOR_0', i);
  assert(Math.abs(rot - .51) < .001 && gruen > 0 && blau < .15, 'Kragenmaterial');
  if (y === 1) assert(Math.abs(blau - .01) < .00002, 'Saum als Nullpunkt der Naht');
  if (!reihen.has(x)) reihen.set(x, []);
  reihen.get(x).push({ y, mitte: ort[i].clone().lerp(ort[j], .5), innen: ort[j], gruen });
}
const schnitte = [...reihen.entries()].sort(([a], [b]) => a - b).map(([, r]) => r.sort((a, b) => a.y - b.y));
assert(schnitte.length >= 24);
const weiten = [];
for (const r of schnitte) {
  const p = r.map(e => e.mitte);
  assert(Math.abs(p[0].distanceTo(p[1]) - .030) < .00001, 'Steg');
  const mitte = p[1].clone().lerp(p[5], .5);
  for (const q of p.slice(1, 6)) assert(Math.abs(q.distanceTo(mitte) - .004) < .00001, 'Umbruchradius');
  const weg = p.slice(4).reduce((s, q, i) => s + q.distanceTo(p[i + 3]), 0);
  assert(weg >= .065 && weg <= .075, 'Umschlag ' + weg);
  weiten.push(weg);
}
const hemden = baum(['hemd-vorderteil-p', 'hemd-vorderteil-m'].flatMap(bahn));
const spitzen = [schnitte[0], schnitte.at(-1)];
for (const r of spitzen) {
  assert(r.every(e => Math.abs(e.gruen - .01) < .00002), 'Vorderkante als Nullpunkt der Naht');
  const luft = hemden.closestPointToPoint(r.at(-1).innen).distance;
  assert(luft <= .005, 'Spitze über dem Hemd ' + luft);
}
assert(spitzen[0][1].mitte.distanceTo(spitzen[1][1].mitte) > .025, 'Halsöffnung');
const knoepfe = [...new Set(bahn('hemd-besatz-knoepfe'))];
assert(knoepfe.every(i => ort[i].y > 1.10), 'Unterster Knopf im Übertritt über dem Gürtel');
const offen = knoepfe.filter(i => ort[i].y > 1.46);
assert(offen.length && offen.every(i => ort[i].x > 0), 'Halsknopf an der rechten Seite');
const futter = baum(bahn('hemd-kragen-futter'));
assert(Math.min(...offen.map(i => futter.closestPointToPoint(ort[i]).distance)) < .0005, 'Knopfauflage');

// R9 ließ frontal bei x = −11 mm, y = 1435 mm bis zur Rückwand durchblicken.
// 1-mm-Raster über das Ende des V. Der Strahl endet vor dem Rücken.
for (let x = -24; x <= 5; x++) for (let y = 1427; y <= 1457; y++) {
  const strahl = new T.Ray(v().set(x / 1000, y / 1000, -.5), v().set(0, 0, 1));
  assert(kleid.raycastFirst(strahl, T.DoubleSide, 0, .5) || haut.raycastFirst(strahl, T.DoubleSide, 0, .5),
    'Durchblick am V bei ' + x + '/' + y + ' mm');
}
const material = new T.MeshStandardMaterial({ emissiveMap: new T.Texture(), vertexColors: true });
schneiderShader(material);
const programm = { ...T.ShaderLib.standard, uniforms: {} };
material.onBeforeCompile(programm, {});
assert.match(programm.fragmentShader, /min\(naht.x, naht.y\) - \.005/, '5 mm Absteppung');
console.log(schnitte.length, 'Querschnitte, Steg 30 mm, Umschlag',
  (1000 * Math.min(...weiten)).toFixed(2), 'bis', (1000 * Math.max(...weiten)).toFixed(2), 'mm, V geschlossen.');
