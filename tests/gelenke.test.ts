/** D1485–D1489 · Geometrieprobe ohne Renderer. Lauf mit npx tsx tests/gelenke.test.ts. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'meshoptimizer';
import { FORM, gelenkeGewaehlt } from '../src/figur/gelenke.js';
import { bereiteGelenke, stelleGelenke } from '../src/spieler/gelenkbindung.js';
import { menschlicheMasse } from '../src/spieler/koerpermass.js';
import { baueKleiderfall } from '../src/spieler/kleiderfall.js';
import { anteile, drehtMit } from '../src/spieler/unterarm.js';
import { Figurlaufzeit } from '../src/data/schema.js';
import { FIGUR, GRAD } from '../src/figur/werte.js';

assert(!gelenkeGewaehlt('') && !gelenkeGewaehlt('?gelenke=0') && gelenkeGewaehlt('?gelenke=1'));
Figurlaufzeit.parse(FIGUR);
const winkel = [0, 45, 90, 130], nah = new T.Vector3(), fern = new T.Vector3(0, 0, FORM.nah + 1);
const punkt = (m: T.SkinnedMesh, i: number) => m.getVertexPosition(i, new T.Vector3()).applyMatrix4(m.matrixWorld);
const punkte = (m: T.SkinnedMesh) => Array.from({ length: m.geometry.attributes.position.count }, (_, i) => punkt(m, i));

/** Prüfkörper (Setzungen): 32 Segmente im Umfang, 40 entlang des Glieds,
 * 4 bzw. 6 cm Radius. Der Stoff liegt 4 mm darüber und hat eine andere Gewichtsrampe. */
const N = 32, L = 40, index = (i: number, j: number) => i * (N + 1) + j;
function probe(art: 'ellbogen' | 'knie', neu: boolean) {
  const figur = new T.Group(), oben = new T.Bone(), unten = new T.Bone(), arm = art === 'ellbogen';
  oben.name = arm ? 'upperarm_l' : 'thigh_l'; unten.name = arm ? 'lowerarm_l' : 'calf_l';
  unten.position.y = arm ? .27 : .41;
  figur.add(oben); oben.add(unten); figur.updateMatrixWorld(true);
  const sk = new T.Skeleton([oben, unten]), zone = FORM[art].zone;
  function rohr(stoff: boolean) {
    const r = (arm ? .04 : .06) + (stoff ? .004 : 0), breite = zone * (stoff ? .65 : .5);
    const g = new T.BufferGeometry(), p: number[] = [], b: number[] = [], w: number[] = [];
    for (let i = 0; i <= L; i++) {
      const s = zone * (2 * i / L - 1), t = T.MathUtils.smoothstep(s, -breite, breite);
      for (let j = 0; j <= N; j++) {
        const a = 2 * Math.PI * (j % N) / N;
        p.push(r * Math.cos(a), unten.position.y + s, r * Math.sin(a));
        if (j === N) { b.push(1, 0, 0, 0); w.push(t, 1 - t, 0, 0); }
        else { b.push(0, 1, 0, 0); w.push(1 - t, t, 0, 0); }
      }
    }
    g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
    g.setAttribute('skinIndex', new T.Uint16BufferAttribute(b, 4));
    g.setAttribute('skinWeight', new T.Float32BufferAttribute(w, 4));
    const m = new T.SkinnedMesh(g); figur.add(m); m.bind(sk, new T.Matrix4());
    return m;
  }
  const haut = rohr(false), stoff = rohr(true);
  if (neu) bereiteGelenke(figur);
  return (grad: number) => {
    unten.rotation.x = grad * GRAD;
    if (neu) stelleGelenke(figur, nah);
    figur.updateMatrixWorld(true);
    assert.equal(haut.skeleton, stoff.skeleton);
    const p = punkte(haut), kleid = punkte(stoff);
    const mitte = Array.from({ length: L + 1 }, (_, i) => p[index(i, 0)].clone().lerp(p[index(i, N / 2)], .5));
    let umfang = 0, volumen = 0, innen = 0, aussen = 0;
    const tetraeder = (a: T.Vector3, b: T.Vector3, c: T.Vector3) => a.dot(b.clone().cross(c)) / 6;
    // Beide Dreiecke jedes Feldes einzeln gegen das Innere prüfen, auch an der Naht.
    function mantel(a: number, b: number, c: number, i: number) {
      volumen += tetraeder(p[a], p[b], p[c]);
      if (!neu) return;
      const normale = T.Triangle.getNormal(p[a], p[b], p[c], new T.Vector3());
      assert(normale.dot(p[a].clone().sub(mitte[i])) > 0, art + ' umgestülpt bei ' + grad + '°, Ring ' + i);
      const stoffnormale = T.Triangle.getNormal(kleid[a], kleid[b], kleid[c], new T.Vector3());
      for (const j of [a, b, c]) assert(stoffnormale.dot(kleid[j].clone().sub(p[j])) > 0, art + ' Haut durch Stoff');
    }
    for (let i = 0; i <= L; i++) {
      assert(p[index(i, 0)].distanceTo(p[index(i, N)]) < 1e-6);
      if (i === L) break;
      for (let j = 0; j < N; j++) {
        const a = index(i, j), b = index(i + 1, j);
        mantel(a, b, a + 1, i); mantel(b, b + 1, a + 1, i + 1);
        if (i === L / 2) umfang += p[a].distanceTo(p[a + 1]);
        if (j === N / 4) innen += p[a].distanceTo(p[b]);
        if (j === 3 * N / 4) aussen += p[a].distanceTo(p[b]);
      }
    }
    for (let j = 0; j < N; j++) {
      volumen += tetraeder(mitte[0], p[j], p[j + 1]);
      volumen += tetraeder(mitte[L], p[index(L, j + 1)], p[index(L, j)]);
    }
    return { umfang, volumen, innen, aussen };
  };
}
for (const art of ['ellbogen', 'knie'] as const) {
  const vorher = probe(art, false), nachher = probe(art, true), ruhe = vorher(0);
  for (const grad of winkel) {
    const a = vorher(grad), b = nachher(grad);
    const werte = (x: typeof a) => [(x.umfang * 100).toFixed(2), (x.volumen * 1e6).toFixed(1)].join(' / ');
    console.log(art, grad + '° Umfang (cm) / Volumen (cm³)', werte(a), '→', werte(b));
    for (const k of ['umfang', 'volumen'] as const) {
      const fehler = (x: typeof a) => Math.abs(x[k] / ruhe[k] - 1);
      assert(fehler(b) < .07 && (grad === 0 || fehler(b) < fehler(a)), art + ' ' + k + ' ' + grad);
    }
    if (grad) assert(b.innen < ruhe.innen && b.aussen > ruhe.aussen);
  }
}

/** Echte Haut gegen die Innenseite der Manschette. Die Probe folgt denselben
 * Hautpunkten durch alle Posen, unabhängig von deren nächstem Stoffdreieck. */
function manschette(haut: T.SkinnedMesh, stoff: T.SkinnedMesh, arm: T.Bone, hand: T.Bone) {
  const ort = hand.getWorldPosition(new T.Vector3()), achse = ort.clone().sub(arm.getWorldPosition(new T.Vector3())).normalize();
  const stellen = punkte(haut).flatMap((p, i) => {
    const s = p.sub(ort).dot(achse);
    return s >= -.042 && s <= -.022 ? [i] : [];
  });
  const ecken = stoff.geometry.index!, lage = stoff.geometry.getAttribute('_lage'), flaechen: number[][] = [];
  for (let i = 0; i < ecken.count; i += 3) {
    const feld = [0, 1, 2].map(j => ecken.getX(i + j));
    if (feld.every(j => Math.round(lage.getX(j)) === 2)) flaechen.push(feld);
  }
  assert(stellen.length >= 10 && flaechen.length > 0);
  return () => {
    const dreiecke = flaechen.map(([a, b, c]) => new T.Triangle(punkt(stoff, a), punkt(stoff, b), punkt(stoff, c)));
    // Die Flächen auf der Innenseite der Manschette zeigen zur Armachse.
    const q = new T.Vector3(), normale = new T.Vector3();
    for (const i of stellen) {
      const p = punkt(haut, i);
      let abstand = Infinity, innen = 0;
      for (const d of dreiecke) {
        d.closestPointToPoint(p, q);
        const ab = q.distanceTo(p);
        if (ab >= abstand) continue;
        abstand = ab; innen = p.clone().sub(q).dot(d.getNormal(normale));
      }
      assert(innen > 0, 'Haut an Manschette ' + i + ', Abstand innen ' + innen);
    }
  };
}

const lader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
lader.register(parser => { parser.loadTextureImage = async () => new T.Texture(); return { name: 'Netzprobe' }; });
for (const art of ['w', 'm'] as const) {
  const datei = art + '-waldlaeufer-fein.glb';
  const { scene } = await lader.parseAsync(Uint8Array.from(readFileSync('public/figuren/held/' + datei)).buffer, '');
  menschlicheMasse(scene, art); drehtMit(scene); scene.updateMatrixWorld(true);
  const netze: T.SkinnedMesh[] = [];
  scene.traverse(o => { if (o instanceof T.SkinnedMesh) netze.push(o); });
  const bone = (name: string) => scene.getObjectByName(name) as T.Bone;
  const haut = netze.find(m => m.name === 'Kopf')!, stoff = netze.find(m => m.name.endsWith('_Feet'))!;
  const arm = bone('lowerarm_l'), hand = bone('hand_l');
  const saum = baueKleiderfall(scene);
  const kleid = manschette(haut, stoff, arm, hand);
  const alt = netze.map(m => ({ m, g: m.geometry, sk: m.skeleton, p: punkte(m) }));
  bereiteGelenke(scene); stelleGelenke(scene, fern); scene.updateMatrixWorld(true);
  assert(!bone('beuge_knie_l'));
  stelleGelenke(scene, nah); scene.updateMatrixWorld(true);
  if (saum) assert.equal(stoff.geometry.morphAttributes.position?.length, 6);
  assert.equal(haut.skeleton, stoff.skeleton);
  const naehte: [T.SkinnedMesh, number, number][] = [];
  for (const { m, p } of alt) {
    const { position, skinIndex, skinWeight } = m.geometry.attributes;
    assert.equal(skinIndex.itemSize, 4); assert.equal(skinWeight.itemSize, 4);
    const gesehen = new Map<string, number>();
    for (let i = 0; i < position.count; i++) {
      assert(punkt(m, i).distanceTo(p[i]) <= .0001, datei + ' Ruhe ' + m.name + ' ' + i);
      const schluessel = new T.Vector3().fromBufferAttribute(position, i).toArray().join(',');
      const j = gesehen.get(schluessel);
      if (j === undefined) gesehen.set(schluessel, i);
      else naehte.push([m, i, j]);
      let summe = 0;
      for (let k = 0; k < 4; k++) {
        const w = skinWeight.getComponent(i, k);
        assert(w >= 0 && skinIndex.getComponent(i, k) < m.skeleton.bones.length);
        summe += w;
      }
      assert(Math.abs(summe - 1) < 1e-6);
    }
  }
  assert(naehte.length > 1000);
  // Nur die zu diesem Glied gehörigen Flächen. Bei der schmalen Hüfte
  // liegen auch Dreiecke des anderen Beins im räumlichen Suchbereich.
  const glieder = ['l', 'r'].flatMap(seite => ['calf', 'lowerarm'].map(name => {
    const b = bone(name + '_' + seite), inv = b.matrixWorld.clone().invert();
    const zone = (name === 'calf' ? FORM.knie : FORM.ellbogen).zone;
    const vorher = punkte(stoff).map(p => p.applyMatrix4(inv)), I = stoff.geometry.index!;
    const felder: number[][] = [], { skinIndex } = stoff.geometry.attributes;
    for (let i = 0; i < I.count; i += 3) {
      const t = [I.getX(i), I.getX(i + 1), I.getX(i + 2)];
      if (t.every(k => Math.abs(vorher[k].y) < zone && stoff.skeleton.bones[skinIndex.getX(k)].name.endsWith('_' + seite))) felder.push(t);
    }
    assert(felder.length > 700);
    const ruhe = b.quaternion.clone();
    return {
      beuge(grad: number) { b.quaternion.copy(ruhe); b.rotateX(grad * GRAD); },
      pruefe(grad: number, drall = 0) {
        const nachher = punkte(stoff).map(p => p.applyMatrix4(inv));
        for (const [i, j, k] of felder) {
          const normal = (p: T.Vector3[]) => T.Triangle.getNormal(p[i], p[j], p[k], new T.Vector3());
          const s = (vorher[i].y + vorher[j].y + vorher[k].y) / 3;
          const n = normal(vorher);
          if (drall && b === arm) {
            const [, mitte, ende] = anteile(s / hand.position.length());
            const t = mitte / 2 + ende;
            n.applyAxisAngle(new T.Vector3(0, 1, 0), drall * GRAD * t * Math.max(0, s / zone));
          }
          n.applyAxisAngle(new T.Vector3(1, 0, 0), grad * GRAD * .5 * (1 + s / zone));
          assert(n.dot(normal(nachher)) > 0, datei + ' ' + b.name + ' ' + grad + '° Drall ' + drall + '° Dreieck ' + [i, j, k]);
        }
      },
    };
  }));
  const ruheHand = hand.quaternion.clone(), sk = stoff.skeleton;
  bereiteGelenke(scene);
  for (const grad of winkel) {
    for (const g of glieder) g.beuge(grad);
    hand.quaternion.copy(ruheHand);
    stelleGelenke(scene, nah); scene.updateMatrixWorld(true);
    assert.equal(stoff.skeleton, sk);
    for (const g of glieder) g.pruefe(grad);
    kleid();
    for (const drall of [grad, -grad]) {
      // D1351 wählt den zum letzten Winkel nächsten Umlauf. Vor dem
      // Wechsel der Drehrichtung die Hand über die Mitte führen.
      hand.quaternion.copy(ruheHand);
      stelleGelenke(scene, nah); scene.updateMatrixWorld(true);
      const achse = hand.position.clone().normalize();
      const quer = new T.Vector3(1, 0, 0).cross(achse).normalize();
      hand.quaternion.setFromAxisAngle(achse, drall * GRAD)
        .multiply(new T.Quaternion().setFromAxisAngle(quer, grad * GRAD / 4)).multiply(ruheHand);
      stelleGelenke(scene, nah); scene.updateMatrixWorld(true);
      kleid();
      const mitte = bone('unterarm_mitte_l').quaternion, ende = bone('unterarm_ende_l').quaternion;
      assert(Math.abs(mitte.angleTo(ende) - Math.abs(drall) * GRAD / 2) < 1e-4);
      assert(Math.abs(bone('beuge_hand_l').quaternion.angleTo(ende) - grad * GRAD / 8) < 1e-4);
      for (const g of glieder) g.pruefe(grad, drall);
      for (const [m, i, j] of naehte) assert(punkt(m, i).distanceTo(punkt(m, j)) < .0001, datei + ' Naht ' + m.name + ' ' + i);
    }
    for (const name of ['knie', 'ellbogen']) {
      const k = bone('beuge_' + name + '_l');
      assert(Math.abs(k.quaternion.angleTo(new T.Quaternion()) - grad * GRAD / 2) < 1e-5);
    }
  }
  for (const [name, gelenk] of [['upperarm_l', 'schulter'], ['thigh_l', 'huefte']]) {
    const b = bone(name), q = b.quaternion.clone();
    b.rotateZ(90 * GRAD);
    stelleGelenke(scene, nah);
    assert(Math.abs(bone('beuge_' + gelenk + '_l').quaternion.angleTo(new T.Quaternion()) - 45 * GRAD) < 1e-5);
    b.quaternion.copy(q);
  }
  stelleGelenke(scene, fern);
  for (const { m, g, sk } of alt) { assert.equal(m.geometry, g); assert.equal(m.skeleton, sk); }
  assert(!bone('beuge_ellbogen_l'));
  stelleGelenke(scene, nah);
  scene.updateMatrixWorld(true);
  assert.equal(stoff.skeleton, sk);
  assert.equal(sk.bones.filter(b => b.name.startsWith('beuge_')).length, 10);
  stelleGelenke(scene, fern);
  saum?.loese();
  console.log(datei, naehte.length, 'Nahtpaare, Ruhe und Manschette geprüft');
}
