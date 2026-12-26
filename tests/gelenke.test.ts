/** D1485–D1489 · Geometrieprobe ohne Renderer. Lauf mit npx tsx tests/gelenke.test.ts. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'meshoptimizer';
import { FORM, gelenkeGewaehlt, mischeLast, nahanteil, ordneWechsel } from '../src/figur/gelenke.js';
import { bereiteGelenke, stelleGelenke } from '../src/spieler/gelenkbindung.js';
import { menschlicheMasse } from '../src/spieler/koerpermass.js';
import { baueKleiderfall } from '../src/spieler/kleiderfall.js';
import { anteile, drehtMit } from '../src/spieler/unterarm.js';
import { Figurlaufzeit } from '../src/data/schema.js';
import { FIGUR, GRAD } from '../src/figur/werte.js';

assert(!gelenkeGewaehlt('') && !gelenkeGewaehlt('?gelenke=0') && gelenkeGewaehlt('?gelenke=1'));
Figurlaufzeit.parse(FIGUR);
assert.equal(FORM.nah, 18);
assert.equal(nahanteil(FORM.nah - FORM.ausblenden), 1);
assert.equal(nahanteil(FORM.nah - FORM.ausblenden / 2), .5);
assert.equal(nahanteil(FORM.nah), 0);
const winkel = [0, 45, 60, 75, 90, 100, 110, 130], nah = new T.Vector3(), fern = new T.Vector3(0, 0, FORM.nah + 1);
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
    const teile = [0, 0];
    const tetraeder = (a: T.Vector3, b: T.Vector3, c: T.Vector3) => a.dot(b.clone().cross(c)) / 6;
    // Beide Dreiecke jedes Feldes einzeln gegen das Innere prüfen, auch an der Naht.
    function mantel(a: number, b: number, c: number, i: number) {
      const v = tetraeder(p[a], p[b], p[c]);
      volumen += v;
      teile[Math.min(a, b, c) < index(L / 2, 0) ? 0 : 1] += v;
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
      // Beide Hälften an der gemeinsamen Schnittfläche gegensinnig schliessen.
      const m = index(L / 2, j), schnitt = tetraeder(mitte[L / 2], p[m], p[m + 1]);
      teile[0] += tetraeder(mitte[0], p[j], p[j + 1]) - schnitt;
      teile[1] += tetraeder(mitte[L], p[index(L, j + 1)], p[index(L, j)]) + schnitt;
    }
    // Projektion auf die Streckseite der Winkelhalbierenden, bezogen auf
    // den ursprünglichen Gelenkort. Die Querachse bleibt bei dieser Beugung X.
    const halb = grad * GRAD / 2;
    const vorn = new T.Vector3(0, Math.sin(halb), -Math.cos(halb));
    function form(ringe: T.Vector3[]) {
      const ring = ringe.slice(index(L / 2, 0), index(L / 2, N));
      const x = ring.map(q => q.x);
      if (neu && !arm && (grad === 90 || grad === 130)) {
        // Der Stoff flacht zur Spitze hin auf beiden Seiten ab.
        const profil = (i: number) => ringe[index(L / 2 + i, 3 * N / 4)].dot(vorn);
        for (const i of [-1, 1]) {
          const abfall = profil(0) - profil(i);
          assert(abfall > 0 && abfall < profil(i) - profil(2 * i), 'Rundung an der Kniescheibe');
        }
      }
      return {
        quer: Math.max(...x) - Math.min(...x),
        spitze: Math.max(...ring.map(q => q.clone().sub(unten.position).dot(vorn))),
      };
    }
    return { umfang, volumen, teile, innen, aussen, haut: form(p), stoff: form(kleid) };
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
    if (art === 'knie') {
      assert(b.teile.every((v, i) => Math.abs(v / ruhe.teile[i] - 1) < .07), 'Volumen Oberschenkel und Wade ' + grad);
    }
    for (const lage of ['haut', 'stoff'] as const) {
      if (art === 'knie' && (grad === 90 || grad === 130)) {
        assert(b[lage].quer <= 1.1 * ruhe[lage].quer, 'Breitengrenze der Leitung');
        assert(b[lage].quer < ruhe[lage].quer && b[lage].spitze > ruhe[lage].spitze, 'Knie quer verjüngt, Spitze vorn');
      }
      if (art === 'ellbogen' && grad >= 60 && grad <= 110) {
        // Setzung am Prüfkörper: ab 60° wenigstens 2,5 mm über dem Ruheradius.
        assert(b[lage].spitze >= ruhe[lage].spitze + .0025, 'Ellbogenspitze ' + lage + ' ' + grad);
      }
    }
  }
}

// Ungünstigster Fall der Blende: zwei vollständig verschiedene Vierergruppen.
// Beidseits jedes Platzwechsels muss die Last je Knochen stetig bleiben.
{
  const feld = (start: number) => ({
    nummern: Uint16Array.of(start, start + 1, start + 2, start + 3),
    werte: Float32Array.of(.4, .3, .2, .1),
  });
  const a = feld(0), b = feld(4), ziel = feld(0);
  ordneWechsel(a, b, 0);
  const last = (t: number) => {
    mischeLast(a, b, ziel, Uint32Array.of(0), t);
    const w = Array<number>(8).fill(0);
    ziel.nummern.forEach((nr, j) => { w[nr] += ziel.werte[j]; });
    assert(w.every(x => x >= 0) && Math.abs(w.reduce((s, x) => s + x, 0) - 1) < 1e-6);
    return w;
  };
  assert.deepEqual(last(0).slice(0, 4), [...feld(0).werte]);
  assert.deepEqual(last(1).slice(4), [...feld(4).werte]);
  for (const t of [.2, .4, .6, .8]) {
    const vor = last(t - 1e-7), nach = last(t + 1e-7);
    assert(vor.every((w, j) => Math.abs(w - nach[j]) < 1e-5));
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
    // Dieselben Hosenecken beidseits der Gelenkmitte verfolgen (Band ±2 cm,
    // Setzung). Die lokale X-Achse dreht sich mit der Figur.
    const band = [...new Set(felder.flat())].filter(i => Math.abs(vorher[i].y) <= .02);
    const breite = (p: T.Vector3[]) => {
      const quer = band.map(i => p[i].x);
      return Math.max(...quer) - Math.min(...quer);
    };
    const ruhe = b.quaternion.clone();
    return {
      beuge(grad: number) { b.quaternion.copy(ruhe); b.rotateX(grad * GRAD); },
      pruefe(grad: number, drall = 0) {
        const nachher = punkte(stoff).map(p => p.applyMatrix4(inv));
        if (name === 'calf' && (grad === 90 || grad === 130)) {
          assert(band.length && breite(vorher) > 0);
          assert(breite(nachher) <= 1.1 * breite(vorher), datei + ' Kniebreite ' + seite + ' ' + grad);
        }
        if (name === 'lowerarm' && grad >= 60 && grad <= 110 && !drall) {
          // Am Ärmel im selben Band mindestens 1,5 mm über der Ruheform
          // (Setzung, Abstand der äussersten Stoffecke zur Gelenkachse).
          const spitze = (p: T.Vector3[], w: number) => Math.max(...band.map(i => p[i].y * Math.sin(w) - p[i].z * Math.cos(w)));
          const ruhe = spitze(vorher, 0), gebeugt = spitze(nachher, grad * GRAD / 2);
          assert(gebeugt >= ruhe + .0015, datei + ' Ärmel ' + seite + ' ' + grad + ' ' + ruhe + ' → ' + gebeugt);
        }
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
  // Gleiche gebeugte Pose auf beiden Wegen. Die Grenze muss auch dann
  // halten, wenn das Netz wie bei Bewohnern an einem anderen Träger sitzt.
  const traeger = new T.Group();
  traeger.position.z = 3;
  const ausAbstand = (d: number) => {
    stelleGelenke(scene, new T.Vector3(0, 0, traeger.position.z + d), traeger);
    scene.updateMatrixWorld(true);
    return [haut, stoff].flatMap(punkte);
  };
  const innen: number = FORM.nah - FORM.ausblenden;
  const voll = ausAbstand(innen), original = ausAbstand(FORM.nah);
  const gleich = (a: T.Vector3[], b: T.Vector3[]) => a.every((p, i) => p.distanceTo(b[i]) < .0001);
  assert(!gleich(voll, original));
  for (const weg of [1, -1]) {
    const rand: number[] = [innen, innen + .01, (innen + FORM.nah) / 2, FORM.nah - .01, FORM.nah, FORM.nah + .01];
    for (const d of weg > 0 ? rand : rand.reverse()) {
      const pose = ausAbstand(d);
      if (d <= innen + .01) assert(gleich(pose, voll), datei + ' Sprung bei ' + innen);
      else if (d >= FORM.nah - .01) assert(gleich(pose, original), datei + ' Sprung bei ' + FORM.nah);
      else assert(!gleich(pose, voll) && !gleich(pose, original));
      for (const [m, i, j] of naehte) assert(punkt(m, i).distanceTo(punkt(m, j)) < .0001, datei + ' Naht bei ' + d);
    }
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
