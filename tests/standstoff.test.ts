/** D1709/D1710 · Abstände am angezogenen Spielnetz, einschließlich der
 * nach dem Anziehen verdeckten Hemdbahnen. Alle Rechnungen in Metern. */
import assert from 'node:assert/strict';
import { statSync } from 'node:fs';
import * as T from 'three';
import { ExtendedTriangle, MeshBVH } from 'three-mesh-bvh';
import { ladeStand } from '../tools/mess/standmasse.js';
import { bereiteGelenke, stelleGelenke } from '../src/spieler/gelenkbindung.js';
import { standClips } from '../src/spieler/standclips.js';
import { FEILE, WERKBANK, feilenteile } from '../src/world/stube.js';
import { schmiede } from '../src/world/stubenausstattung.js';
import { Stubenbau } from '../src/world/stubenbau.js';

const v = () => new T.Vector3();
const mm = (x: number) => (1000 * x).toFixed(3);
const phasen = 48;
type Punkte = T.Vector3[];

function flaechen(feld: number[], gilt: (i: number) => boolean) {
  const aus: number[] = [];
  for (let j = 0; j < feld.length; j += 3) {
    const a = feld[j], b = feld[j + 1], c = feld[j + 2];
    if (gilt(a) && gilt(b) && gilt(c)) aus.push(a, b, c);
  }
  return aus;
}

// Auch Kante gegen Kante prüfen. Die erweiterte Hülle spart nur Paare
// aus, die weiter als das bisherige Minimum oder die Suchweite liegen.
function abstand(p: Punkte, a: number[], q: Punkte, b: number[], weite: number) {
  assert(a.length && b.length);
  const g = new T.BufferGeometry().setFromPoints(q).setIndex(b.slice());
  const baum = new MeshBVH(g);
  const d = new ExtendedTriangle(), box = new T.Box3();
  let min = Infinity;
  for (let j = 0; j < a.length; j += 3) {
    d.set(p[a[j]], p[a[j + 1]], p[a[j + 2]]);
    d.needsUpdate = true;
    box.makeEmpty().expandByPoint(d.a).expandByPoint(d.b).expandByPoint(d.c).expandByScalar(Math.min(weite, min));
    baum.shapecast({
      intersectsBounds: r => box.intersectsBox(r),
      intersectsTriangle: t => {
        const weg = d.distanceToTriangle(t);
        if (weg <= weite) min = Math.min(min, weg);
        return min === 0;
      },
    });
    if (!min) break;
  }
  g.dispose();
  return min;
}

function anteil(m: T.SkinnedMesh, muster: RegExp) {
  const { skinIndex, skinWeight } = m.geometry.attributes;
  const passt = m.skeleton.bones.map(b => muster.test(b.name));
  return (i: number) => {
    let w = 0;
    for (let k = 0; k < 4; k++) if (passt[skinIndex.getComponent(i, k)]) w += skinWeight.getComponent(i, k);
    return w;
  };
}

function welt(m: T.SkinnedMesh) {
  return Array.from({ length: m.geometry.attributes.position.count }, (_, i) =>
    m.getVertexPosition(i, v()).applyMatrix4(m.matrixWorld));
}

for (const an of [false, true]) {
  const bau = new Stubenbau(1648);
  schmiede(bau, an);
  for (const teil of feilenteile) {
    const o = bau.gruppe.getObjectByName(teil.name);
    if (!an) { assert(!o); continue; }
    assert(o);
    const box = new T.Box3().setFromObject(o, true);
    assert(Math.abs(box.min.y - WERKBANK.hoehe) < 1e-6);
    assert(Math.abs(box.max.y - WERKBANK.hoehe - teil.hoehe) < 1e-6);
    assert(Math.abs(box.getCenter(v()).x - teil.x) < 1e-6);
    assert(Math.abs(box.getCenter(v()).z - FEILE.z) < 1e-6);
  }
}

for (const schneider of [true, false]) {
  const id = schneider ? 'dorf-foerster' : 'dorf-schmied';
  const datei = schneider ? 'm-foerster-schneider' : 'w-schmiedin-fein';
  const bytes = statSync('public/figuren/held/' + datei + '.glb').size;
  assert(bytes <= 4_640_000);
  const { scene, clips, art, haltung } = await ladeStand(id, schneider);
  const kleid = scene.getObjectByName(schneider ? 'SchneiderKleid' : 'Magd_Kleid_Feet');
  const haut = scene.getObjectByName('Kopf');
  assert(kleid instanceof T.SkinnedMesh && haut instanceof T.SkinnedMesh);
  const index = Array.from(kleid.geometry.index!.array, Number);
  const bahnen = kleid.userData.bahnen as Record<string, [number, number]>;
  const bahn = (muster: RegExp) => Object.entries(bahnen).flatMap(([name, [ab, n]]) =>
    muster.test(name) ? index.slice(ab, ab + n) : []);
  const lage = (i: number) => Math.round(kleid.geometry.attributes._lage.getX(i));
  const hemd = schneider ? bahn(/^hemd-/) : flaechen(index, i => lage(i) === 0);
  const aussen = schneider ? bahn(/^weste-/) : flaechen(index, i => lage(i) === 2);
  const mixer = new T.AnimationMixer(scene);
  const clip = standClips(clips, scene, art, haltung, WERKBANK.hoehe).find(c => c.name === 'Idle_Ruhig')!;
  bereiteGelenke(scene, haltung);
  mixer.clipAction(clip).play();
  const stelle = (t: number) => {
    mixer.setTime(t);
    stelleGelenke(scene, v());
    scene.updateMatrixWorld(true);
  };
  stelle(0);
  const arm = anteil(kleid, /arm|ellbogen/);
  const hautarm = anteil(haut, /arm|hand|thumb|index|middle|ring|pinky/);
  const frei = flaechen(Array.from(haut.geometry.index!.array), i => hautarm(i) > .5);
  // Am selben Hemd sind Ärmel und Rumpf an der Naht verbunden. Beim
  // Schneider die gemeinsame Kante ausnehmen, beim einteiligen Leinen
  // der Schmiedin die Mischzone der beiden Gelenkgruppen.
  const aermel = schneider ? bahn(/^hemd-aermel-/) : flaechen(hemd, i => arm(i) > .55);
  const leib = schneider ? bahn(/^hemd-(vorderteil|ruecken|passe)/) : flaechen(hemd, i => arm(i) < .25);
  const p0 = welt(kleid);
  // Getrennte UV-Inseln kodieren dieselbe Naht leicht verschieden.
  // Maximal 10 µm Abstand (Setzung), unabhängig von Rastergrenzen.
  const rand = [...new Set(leib)].map(i => p0[i]);
  const anNaht = new Set([...new Set(aermel)].filter(i => rand.some(q => q.distanceToSquared(p0[i]) <= 1e-10)));
  const lose = schneider ? flaechen(aermel, i => !anNaht.has(i)) : aermel;
  const verdeckt = (index.length - kleid.geometry.index!.count) / 3;
  const maske = new Set<number>();
  if (schneider) {
    assert(verdeckt > 0);
    const sichtbar = kleid.geometry.index!;
    let k = 0;
    for (let i = 0; i < index.length; i += 3) {
      if ([0, 1, 2].every(j => index[i + j] === sichtbar.getX(k + j))) k += 3;
      else for (let j = 0; j < 3; j++) maske.add(index[i + j]);
    }
    assert.equal(k, sichtbar.count);
  }
  let spalt = Infinity, armloch = Infinity, achsel = Infinity, hautluft = Infinity;
  for (let j = 0; j < phasen; j++) {
    stelle(clip.duration * j / phasen);
    const p = welt(kleid), q = welt(haut);
    spalt = Math.min(spalt, abstand(p, hemd, p, aussen, .006));
    armloch = Math.min(armloch, abstand(p, aermel, p, aussen, .012));
    achsel = Math.min(achsel, abstand(p, lose, p, leib, .01));
    hautluft = Math.min(hautluft, abstand(q, frei, p, [...leib, ...aussen], .012));
    if (schneider) {
      // Neun Richtungen um die Vorder- bzw. Rückansicht der Figur.
      const mantel = new MeshBVH(new T.BufferGeometry().setFromPoints(p).setIndex(aussen.slice()));
      const strahl = new T.Ray();
      for (const i of maske) {
        strahl.origin.copy(p[i]);
        for (const x of [-.6, 0, .6]) for (const y of [-.4, 0, .4]) {
          strahl.direction.set(x, y, Math.sign(p[i].z)).normalize();
          assert(mantel.raycastFirst(strahl, T.DoubleSide, 0, .14), 'Hemdmaske außerhalb der Weste ' + i);
        }
      }
      mantel.geometry.dispose();
    } else {
      // Vom Werkzeug nur die Hüllquader verwenden. Für die Oberseite
      // zählen auch Dreiecke, die die Heftkante ohne Ecke innen queren.
      for (const teil of feilenteile) {
        const box = new T.Box3().setFromCenterAndSize(v().set(-teil.x, WERKBANK.hoehe + teil.hoehe / 2, -FEILE.z),
          v().set(teil.laenge, teil.hoehe, teil.breite));
        box.max.y -= .0005; // Setzung, höchstens 0,5 mm nachgiebige Haut
        const d = new T.Triangle();
        for (let k = 0; k < frei.length; k += 3) {
          d.set(q[frei[k]], q[frei[k + 1]], q[frei[k + 2]]);
          assert(!box.intersectsTriangle(d), teil.name + ' drückt durch die Hand');
        }
      }
      assert(frei.every(i => q[i].y >= WERKBANK.hoehe - .0005), 'Werkbank drückt durch die Hand');
    }
  }
  console.log(id, bytes, 'Byte,', phasen, 'Phasen,', verdeckt, 'verdeckt, Mindestabstände in mm',
    { lagen: mm(spalt), armloch: mm(armloch), achsel: mm(achsel), haut: Number.isFinite(hautluft) ? mm(hautluft) : '>12' });
  assert(Number.isFinite(spalt) && spalt > 0 && (!schneider || spalt >= .004));
  assert(armloch > 0 && achsel > 0 && hautluft > 0);
}
