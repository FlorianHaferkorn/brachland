/** D1709 · Geometrie und Mixer ohne Renderer. --tempo nur auf dem Zielgerät. */
import assert from 'node:assert/strict';
import * as T from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { armprobe, ladeStand } from '../tools/mess/standmasse.js';
import { standGewaehlt } from '../src/bewohner/standhaltung.js';
import { bereiteGelenke, stelleGelenke } from '../src/spieler/gelenkbindung.js';
import { standClips } from '../src/spieler/standclips.js';
import { FEILE, TRESEN, WANDTRESEN, WERKBANK } from '../src/world/stube.js';
import { Figurlaufzeit } from '../src/data/schema.js';
import { FIGUR } from '../src/figur/werte.js';

assert(standGewaehlt('?standhaltung=1'));
for (const wert of ['', '?standhaltung=0', '?standhaltung=true', '?schneider=1']) assert(!standGewaehlt(wert));
Figurlaufzeit.parse(FIGUR);
const v = () => new T.Vector3();
const kamera = v();
const seiten = ['l', 'r'] as const;
const fehler: string[] = [];
function pruefe(ok: boolean, grund: string) { if (!ok) fehler.push(grund); }

// Flächen anhand des dominanten Knochengewichts trennen, auch beim
// zusammengefassten Kleid. Haar und vereinfachte Schattenhülle auslassen.
function flaechen(scene: T.Object3D) {
  const netze: { m: T.SkinnedMesh; namen: string[] }[] = [];
  scene.traverse(m => {
    if (!(m instanceof T.SkinnedMesh) || /Schatten|Haar/.test(m.name)) return;
    const { skinIndex, skinWeight } = m.geometry.attributes;
    const namen = Array.from({ length: skinIndex.count }, (_, i) => {
      let j = 0;
      for (let k = 1; k < 4; k++) if (skinWeight.getComponent(i, k) > skinWeight.getComponent(i, j)) j = k;
      return m.skeleton.bones[skinIndex.getComponent(i, j)].name;
    });
    netze.push({ m, namen });
  });
  return (muster: RegExp) => {
    const punkte: T.Vector3[] = [], index: number[] = [];
    for (const { m, namen } of netze) {
      const nummer = namen.map((n, i) => muster.test(n) ? punkte.push(m.getVertexPosition(i, v()).applyMatrix4(m.matrixWorld)) - 1 : -1);
      const feld = m.geometry.index;
      for (let i = 0; i < (feld?.count ?? nummer.length); i += 3) {
        const a = nummer[feld?.getX(i) ?? i], b = nummer[feld?.getX(i + 1) ?? i + 1], c = nummer[feld?.getX(i + 2) ?? i + 2];
        if (Math.min(a, b, c) >= 0) index.push(a, b, c);
      }
    }
    return { punkte, index };
  };
}
type Netz = ReturnType<ReturnType<typeof flaechen>>;
// Positiv ist die kürzeste Strecke Ecke–Dreieck, negativ die nötige
// Verschiebung bis zur Schnittfreiheit entlang der Kontaktnormalen.
// Auf volle mm aufrunden. Bei mehr als 5 mm ist die Probe gescheitert.
function kontakt(hand: Netz, ziel: Netz, achse: T.Vector3) {
  const g = new T.BufferGeometry().setFromPoints(ziel.punkte);
  g.setIndex(ziel.index);
  const baum = new MeshBVH(g);
  const h = new T.BufferGeometry().setFromPoints(hand.punkte); h.setIndex(hand.index);
  const lage = new T.Matrix4();
  if (hand.index.length) h.boundsTree = new MeshBVH(h);
  let innenweg = 0;
  while (hand.index.length && innenweg < 6 && baum.intersectsGeometry(h, lage)) lage.makeTranslation(achse.clone().multiplyScalar(++innenweg * .001));
  h.dispose();
  if (innenweg) { g.dispose(); return -innenweg * .001; }
  let abstand = Infinity;
  for (const p of hand.punkte) {
    const treffer = baum.closestPointToPoint(p)!;
    abstand = Math.min(abstand, treffer.distance);
  }
  g.dispose();
  return abstand;
}

for (const name of ['wirt', 'alte', 'bursche', 'magd', 'schmied', 'foerster', 'schneider', 'draussen', 'wand']) {
  const id = 'dorf-' + (name === 'schneider' ? 'foerster' : name === 'draussen' || name === 'wand' ? 'wirt' : name);
  const { scene, art, haltung, clips } = await ladeStand(id, name === 'schneider');
  const bank = name === 'schmied';
  const gestuetzt = bank || name === 'wirt' || name === 'wand';
  const hoehe = bank ? WERKBANK.hoehe : name === 'wand' ? WANDTRESEN.sockel + WANDTRESEN.platte : TRESEN.hoehe;
  const neu = standClips(clips, scene, art, haltung, gestuetzt ? hoehe : undefined);
  for (const [i, c] of clips.entries()) if (!['Idle', 'Idle_Ruhig'].includes(c.name)) assert.equal(neu[i], c);
  const mixer = new T.AnimationMixer(scene);
  mixer.clipAction(clips.find(c => c.name === 'Idle')!).play();
  mixer.setTime(0);
  const arme = seiten.map(s => {
    const lies = armprobe(scene, s);
    return { lies, ruhe: lies() };
  });
  mixer.stopAllAction();
  bereiteGelenke(scene, haltung);
  const clip = neu.find(c => c.name === 'Idle_Ruhig')!;
  assert(clip.validate());
  mixer.clipAction(clip).play();
  function stelle(t: number) {
    mixer.setTime(t);
    stelleGelenke(scene, kamera);
    scene.updateMatrixWorld(true);
  }
  stelle(0);
  const paletten = new Set<T.Skeleton>();
  const puffer = new Map<T.BufferAttribute | T.InterleavedBuffer, number>();
  scene.traverse(m => {
    if (!(m instanceof T.SkinnedMesh)) return;
    paletten.add(m.skeleton);
    for (const a of [...Object.values(m.geometry.attributes), ...m.geometry.morphAttributes.position ?? []]) {
      const feld = a as T.BufferAttribute | T.InterleavedBufferAttribute;
      const b = feld instanceof T.InterleavedBufferAttribute ? feld.data : feld;
      puffer.set(b, b.version);
    }
  });
  const feld = flaechen(scene);
  const ort = (n: string) => scene.getObjectByName(n)!.getWorldPosition(v());
  const fuesse = ['foot_l', 'foot_r', 'ball_l', 'ball_r'];
  const fest = fuesse.map(ort);
  const bewegung = new Map(['pelvis', 'spine_03', 'Head', ...(gestuetzt && !bank ? ['hand_l'] : [])].map(n => [n, new T.Box3()]));
  const schulterlinie = () => ort('upperarm_l').y - ort('upperarm_r').y;
  const schultern: number[] = [];

  for (let i = 0; i < 96; i++) {
    stelle(clip.duration * i / 96);
    for (const [n, box] of bewegung) box.expandByPoint(ort(n));
    schultern.push(schulterlinie());
    for (const [j, n] of fuesse.entries()) assert(ort(n).distanceTo(fest[j]) < .0005, name + ' rutscht ' + n);
    // Quasistatisches Segmentmodell, Massenanteile als Setzung.
    // Rumpf 50 %, Kopf 8 %, pro Seite Arm 5 %, Bein 16 %.
    const anteil = (a: string, b: string, masse: number) => ort(a).lerp(ort(b), .5).multiplyScalar(masse);
    const lot = anteil('pelvis', 'neck_01', .50).addScaledVector(ort('Head'), .08);
    for (const s of seiten) {
      lot.add(anteil('upperarm_' + s, 'lowerarm_' + s, .028)).add(anteil('lowerarm_' + s, 'hand_' + s, .016))
        .add(anteil('hand_' + s, 'middle_01_' + s, .006)).add(anteil('thigh_' + s, 'calf_' + s, .10))
        .add(anteil('calf_' + s, 'foot_' + s, .045)).add(anteil('foot_' + s, 'ball_' + s, .015));
    }
    // Zwischen den Sohlen, vom Knöchel bis 55 mm vor den Ballen.
    const vorne = Math.max(fest[2].z, fest[3].z) - .055;
    const hinten = Math.min(fest[0].z, fest[1].z);
    assert(lot.x > fest[0].x && lot.x < fest[1].x && lot.z < hinten && lot.z > vorne, name + ' Standfläche ' + lot.toArray());
    if (gestuetzt) {
      // Momentengleichgewicht um die Mitte der Füße. Der Druckpunkt
      // am Tresen liegt als Setzung in der Mitte beider Handballen.
      const fuss = (vorne + hinten) / 2;
      const last = (fuss - lot.z) / (fuss - (ort('hand_l').z + ort('hand_r').z) / 2);
      if (bank) assert(lot.x > 0 && ort('pelvis').x > 0, 'rechtes Standbein');
      assert(last > 0 && last < 1, 'positive Stützlast');
    }
    if (i % 12) continue;
    for (const [j, s] of seiten.entries()) {
      const { lies, ruhe } = arme[j], a = lies(), V = a.volumen / ruhe.volumen;
      const wer = name + ' ' + s + ' ' + i;
      const dreh = scene.getObjectByName('unterarm_ende_' + s)!;
      pruefe(dreh.quaternion.angleTo(new T.Quaternion()) < Math.PI * .51, wer + ' Drall ' + Math.round(dreh.quaternion.angleTo(new T.Quaternion()) * 180 / Math.PI));
      pruefe(Math.abs(V - 1) <= .1, wer + ' Volumen ' + V.toFixed(3));
      for (const u of ['oberarm', 'unterarm'] as const)
        pruefe(Math.abs(a[u] / ruhe[u] - 1) <= .1, wer + ' ' + u + ' ' + (a[u] / ruhe[u]).toFixed(3));
      pruefe(a.beugung <= 150 && a.hand <= 85, wer + ' Beugung ' + a.beugung.toFixed(1) + ' Hand ' + a.hand.toFixed(1));
      if (haltung === 'locker') {
        pruefe(a.vor >= 5 && a.vor <= 20 && Math.abs(a.ab) <= 15 && a.abstand < .09, wer + ' Schulter ' + a.vor + ' ' + a.ab + ' ' + a.abstand);
        pruefe(a.beugung >= 10 && a.beugung <= 25 && a.hand < 12, wer + ' Ruhebeuge');
        const finger = [1, 2, 3].map(k => ort('middle_0' + k + '_' + s));
        const winkel = T.MathUtils.radToDeg(finger[1].clone().sub(finger[0]).angleTo(finger[2].clone().sub(finger[1])));
        pruefe(winkel > 20 && winkel < 40 && finger[2].y < ort('hand_' + s).y - .12, wer + ' Finger ' + winkel);
      }
      const handflaeche = (seite: string) => new RegExp('^(hand|thumb|index|middle|pinky|ring)_.*' + seite + '$');
      const hand = feld(handflaeche(s)), gegen = s === 'l' ? 'r' : 'l';
      const zusammen = haltung === 'schuerze' || name === 'draussen';
      const ziel = zusammen ? handflaeche(gegen) : /^(pelvis|thigh_|spine_)/;
      const normal = v().set(0, 0, zusammen && s === 'r' ? 1 : -1);
      if (haltung === 'locker') {
        const luft = kontakt(hand, feld(ziel), normal);
        pruefe(luft > 0 && luft < .13, wer + ' Hand neben der Hose ' + luft);
        continue;
      }
      const d = gestuetzt ? Math.min(...hand.punkte.map(p => p.y)) - hoehe : kontakt(hand, feld(ziel), normal);
      if (haltung === 'strickjacke' && s === 'l') {
        const rechts = feld(/^(hand|thumb|index|middle|pinky|ring)_.*r$/);
        pruefe(kontakt(hand, rechts, v().set(0, 1, 0)) >= -.005, wer + ' Hände schneiden sich');
      }
      if (bank) {
        const ballen = feld(new RegExp('^hand_' + s + '$'));
        const heft = s === 'r';
        const auf = ballen.punkte.filter(p => heft
          ? Math.abs(p.x - FEILE.x) < FEILE.heft / 2 - FEILE.rundung && Math.abs(p.z + FEILE.z) < FEILE.breite / 2 - FEILE.rundung
          : Math.abs(-p.z - WERKBANK.mitte) < WERKBANK.tiefe / 2 && Math.abs(p.x) < WERKBANK.breite / 2);
        const tiefe = Math.min(...auf.map(p => p.y)) - hoehe - (heft ? FEILE.hoehe : 0);
        pruefe(Math.abs(tiefe) < .0015 && a.schulter < ruhe.schulter, wer + ' Auflage ' + tiefe);
      } else if (gestuetzt) {
        // Tropfblech aus stubenausstattung.ts, Weltachsen gegenüber dem Wirt gespiegelt.
        pruefe(name === 'wand' || !hand.punkte.some(p => -p.x > .2255 && -p.z > .382 && -p.z < .538 && p.y < hoehe + .014), wer + ' Tropfblech');
        const ballen = feld(new RegExp('^hand_' + s + '$'));
        const tief = Math.min(...ballen.punkte.map(p => p.y));
        assert(ballen.punkte.some(p => Math.abs(p.y - hoehe) <= .005 && Math.abs(-p.z - TRESEN.mitte) < TRESEN.tiefe / 2), wer + ' Platte');
        pruefe(Math.abs(tief - hoehe) <= .005, wer + ' Handballen ' + (tief - hoehe));
      } else {
        const leib = feld(/^(pelvis|thigh_|spine_)/);
        if (haltung === 'guertel') {
          const daumen = feld(new RegExp('^thumb_.*' + s + '$'));
          const bund = ort('thigh_' + s).y + .006; // tools/bewohnerkleid.mjs
          pruefe(daumen.punkte.some(p => Math.abs(p.y - bund) < .018), wer + ' Daumen am Bund');
          const amBund = daumen.punkte.filter(p => Math.abs(p.y - bund) <= .018);
          const g = kontakt({ punkte: amBund, index: [] }, leib, v().set(0, 0, -1));
          pruefe(Math.abs(g) <= .005, wer + ' Daumen ' + g);
        }
        if (haltung === 'schuerze' || name === 'draussen') {
          const g = kontakt(hand, leib, v().set(0, 0, -1));
          pruefe(g >= -.005, wer + ' Hand im Rumpf ' + g);
        }
      }
      pruefe(Math.abs(d) <= .005, wer + ' Kontakt mm ' + (d * 1000).toFixed(1));
    }
  }
  for (const [n, box] of bewegung)
    assert(box.getSize(v()).x > (n === 'hand_l' ? .10 : .005), name + ' bewegt ' + n);
  assert(Math.max(...schultern) > 0 && Math.min(...schultern) < 0, name + ' Schulterwechsel');
  if (process.argv.includes('--tempo')) {
    const bild = () => {
      mixer.update(1 / 60);
      stelleGelenke(scene, kamera);
      scene.updateMatrixWorld(true);
      for (const sk of paletten) sk.update();
    };
    for (let i = 0; i < 200; i++) bild();
    const start = performance.now();
    for (let i = 0; i < 2000; i++) bild();
    const ms = (performance.now() - start) / 2000;
    console.log(name, ms, 'ms je Figur und Bild');
    pruefe(ms <= .1, name + ' überschreitet 0,1 ms');
  }
  for (const [feld, version] of puffer) assert.equal(feld.version, version, name + ' lädt Punktdaten hoch');
}
assert.deepEqual(fehler, []);
