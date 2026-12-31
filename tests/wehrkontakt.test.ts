/** D905 Regenten21. Erster Angriff ohne erzwungenen Move. Spielnetz gegen den
 * Standraum der Figur, kein Rückschluss von einer Warnfläche auf eine Berührung. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { AnimationMixer, Group, Line3, Triangle, Vector3, type SkinnedMesh } from 'three';
import { ladeSpielwelt } from '../tools/spielwelt.js';
import type { Kaempfer } from '../src/kampf/echtzeit.js';
import type { Wurf } from '../src/world/welswasser.js';

const { feld, nachWelt } = await ladeSpielwelt('oental');
const { REGENTEN, REGENTENKAEMPFE } = await import('../src/data/inhalte.js');
const { hoeheAufFlaeche } = await import('../src/world/lod.js');
const { wehrlager, wehrhoehe, bauchhoehe, TIEFGANG, WELSGROESSE } = await import('../src/world/wehrlager.js');
const { blickAuf, SCHRITT, winkelDiff } = await import('../src/kampf/echtzeit.js');
const { baueRegentenkampf, grosseFassung, moeglich, regentenbild, simuliereRegent } = await import('../src/spiel/regentenkampf.js');
const { kampfclip, kampfspiel, mischerstand, WEHRCLIP, ZEITMASS } = await import('../src/scenes/Flussvater.js');
const { lade } = await import('./tierlader.js');

const regent = REGENTEN.get('flussvater')!, daten = grosseFassung(REGENTENKAEMPFE.get(regent.id)!);
const becken = feld.staubecken!, boden = (x: number, z: number) => hoeheAufFlaeche(feld, x, z);
const lager = wehrlager(boden, ...nachWelt(regent.ort), 6, becken.einlass, WELSGROESSE);
const achse = lager.drehung, sn = Math.sin(achse), cs = Math.cos(achse), vor = daten.gross!.vor;
const ort = { x: lager.x - sn * vor, z: lager.z - cs * vor, achse };
type Punkt = readonly [number, number];
const bank = Math.sign(becken.lokal(lager.x + cs, lager.z - sn)[1] - becken.lokal(lager.x, lager.z)[1]);
const flanke = (d: number): Punkt => [ort.x + cs * bank * d, ort.z - sn * bank * d];

function start([x, z]: Punkt) {
  const k = baueRegentenkampf(daten, regent, ort, { x, z, blick: blickAuf(x, z, ort.x, ort.z) });
  k.welt.spielerin.y = boden(x, z);
  k.welt.gegner[0].y = bauchhoehe(boden(ort.x, ort.z), feld.wasserTiefe(ort.x, ort.z), TIEFGANG.gross);
  return k;
}
function wahl(p: Punkt) {
  const { lauf, welt } = start(p);
  return moeglich(lauf, welt.gegner[0], welt.spielerin).map(h => h.daten.move);
}

// Dreiecke auf die Höhe der stehenden Spielfigur beschneiden, erst dann
// horizontal prüfen. Ein Rand kann schneiden, auch wenn keine Ecke innen ist.
function schnitt(ecken: Vector3[], y: number, oben: boolean) {
  const rest: Vector3[] = [];
  let a = ecken.at(-1)!;
  for (const b of ecken) {
    if ((a.y - y) * (b.y - y) < 0) rest.push(a.clone().lerp(b, (y - a.y) / (b.y - a.y)));
    if (oben ? b.y >= y : b.y <= y) rest.push(b);
    a = b;
  }
  return rest;
}

function abstand(netz: SkinnedMesh, s: Kaempfer) {
  netz.skeleton.update();
  const g = netz.geometry, index = g.index!, fuss = new Vector3(s.x, 0, s.z), decke = s.y + s.werte.hoehe;
  const punkte = Array.from({ length: g.attributes.position.count }, (_, i) =>
    netz.getVertexPosition(i, new Vector3()).applyMatrix4(netz.matrixWorld));
  const dreieck = new Triangle(), kante = new Line3(), nah = new Vector3();
  let d = Infinity, beruehrt = 0;
  for (let i = 0; i < index.count; i += 3) {
    const a = punkte[index.getX(i)], b = punkte[index.getX(i + 1)], c = punkte[index.getX(i + 2)];
    if (Math.max(a.y, b.y, c.y) < s.y || Math.min(a.y, b.y, c.y) > decke) continue;
    const teil = schnitt(schnitt([a, b, c], s.y, true), decke, false);
    // Auch ein senkrechtes Dreieck kann treffen. Seine Projektion ist eine Strecke.
    let rand = Infinity;
    for (let j = 0; j < teil.length; j++) {
      kante.set(teil[j], teil[(j + 1) % teil.length]);
      kante.start.y = kante.end.y = 0;
      if (j > 0 && j + 1 < teil.length) {
        dreieck.set(teil[0], kante.start, kante.end);
        dreieck.a.y = 0;
        if (dreieck.containsPoint(fuss)) { rand = 0; break; }
      }
      if (kante.start.equals(kante.end)) nah.copy(kante.start);
      else kante.closestPointToPoint(fuss, true, nah);
      rand = Math.min(rand, nah.distanceTo(fuss));
    }
    if (rand <= s.werte.radius) beruehrt++;
    d = Math.min(d, rand);
  }
  return { luft: d - s.werte.radius, beruehrt };
}

/** Höchster Punkt des betroffenen Bogens, ohne einen angenäherten Gelenkhebel. */
function scheitel(bogen: SkinnedMesh, seite: string) {
  const { position, skinIndex, skinWeight } = bogen.geometry.attributes;
  const nr = bogen.skeleton.bones.findIndex(b => b.name === 'Filterbogen_' + seite);
  assert(nr >= 0);
  const v = new Vector3();
  let y = -Infinity;
  for (let i = 0; i < position.count; i++) {
    for (let k = 0; k < skinIndex.itemSize; k++) {
      if (skinIndex.getComponent(i, k) !== nr || skinWeight.getComponent(i, k) <= .5) continue;
      y = Math.max(y, bogen.getVertexPosition(i, v).applyMatrix4(bogen.matrixWorld).y);
    }
  }
  return y - becken.spiegel;
}

async function ersterTreffer(p: Punkt, takt: boolean, erwartet: string) {
  const { lauf, welt } = start(p), g = welt.gegner[0], s = welt.spielerin;
  if (takt) lauf.bildtakt = { schritte: 0 };
  const { scene, animations } = await lade('flussvater-fein');
  const gruppe = new Group();
  gruppe.add(scene);
  gruppe.scale.setScalar(WELSGROESSE);
  gruppe.position.set(lager.x, wehrhoehe(boden(lager.x, lager.z), becken.spiegel, TIEFGANG.gross), lager.z);
  gruppe.rotation.y = achse;
  const netz = (n: string) => scene.getObjectByName(n) as SkinnedMesh;
  const haut = netz('Haut'), bogen = netz('Befall'), zeiten = haut.userData.kampf;
  const mixer = new AnimationMixer(scene), wasser: Wurf[] = [];
  const spiel = kampfspiel(mixer, animations, zeiten, haut.userData.fall, scene, w => wasser.push(...w), true)!;
  const roh = mischerstand(['Filterbogen_L', 'Filterbogen_R', 'Schwanz_1', 'Kopf'].map(n => scene.getObjectByName(n)!));
  // Eingeschwungene Wehrhaltung. Der Atem beginnt an Clipstelle 0.
  mixer.clipAction(animations.find(a => a.name === WEHRCLIP.nah)!).setEffectiveTimeScale(ZEITMASS.nah * WELSGROESSE ** -.75).play();
  let name = '', ansage = 0, vorher = 0;
  const hieb = daten.schlaege.find(h => h.move === erwartet)!;
  const seiten = erwartet === 'stauwelle' ? ['L', 'R'] : [bank < 0 ? 'L' : 'R'];
  const hoehen = () => {
    gruppe.updateMatrixWorld(true);
    bogen.skeleton.update();
    return seiten.map(seite => scheitel(bogen, seite));
  };
  let vorzeichen: number[] | undefined;
  for (let i = 1; i * SCHRITT <= daten.pausen[0] + hieb.vorlauf + hieb.aktiv; i++) {
    const { ereignisse, treffer } = simuliereRegent(welt, lauf, SCHRITT);
    const bild = regentenbild(lauf, g), clip = kampfclip(bild, zeiten, name), dt = bild.dt ?? SCHRITT;
    if (ereignisse.some(e => e.art === 'ansage')) {
      assert.equal(bild.move, erwartet);
      ansage = i;
      assert.equal(clip?.name, erwartet === 'stauwelle' ? 'Stauwelle' : bank < 0 ? 'Wehrschlag_L' : 'Wehrschlag_R');
    }
    roh.vor();
    spiel.stelle(bild, dt);
    mixer.update(dt);
    roh.nach();
    spiel.ziele(bild);
    if (g.phase === 'vorlauf' && !vorzeichen && g.zeit >= hieb.vorlauf / 2) vorzeichen = hoehen();
    if (!treffer.length) {
      assert.equal(wasser.length, 0, 'Schwall vor dem Treffer');
      name = clip?.name ?? '';
      vorher = clip?.t ?? 0;
      continue;
    }
    assert(ansage && clip && clip.name === name && bild.phase === 'aktiv');
    const aufschlag = zeiten[name][0];
    assert.equal(aufschlag * daten.takt!, hieb.vorlauf);
    assert(vorher < aufschlag && clip.t >= aufschlag && clip.t < aufschlag + SCHRITT / daten.takt!);
    assert.equal(wasser.length, erwartet === 'stauwelle' ? 3 : 1);
    const unten = hoehen();
    assert(vorzeichen);
    vorzeichen.forEach((y, j) => assert(Number.isFinite(unten[j]) && y > unten[j], name + ' fällt nicht'));
    const arm = abstand(bogen, s), hautabstand = abstand(haut, s);
    assert(Number.isFinite(arm.luft));
    if (erwartet === 'stauwelle') assert(Math.min(arm.luft, hautabstand.luft) > 0, 'Fernwirkung berührt die Figur');
    console.log({ name, takt, x: s.x, z: s.z, entfernung: Math.hypot(s.x - g.x, s.z - g.z),
      winkel: winkelDiff(achse, bild.ziel) * 180 / Math.PI, ansage, treffer: i, vorher, clip: clip.t, vorzeichen, unten, arm, hautabstand });
    assert((welt.stopp ?? 0) > 0);
    simuliereRegent(welt, lauf, SCHRITT);
    const halt = regentenbild(lauf, g);
    assert.equal(halt.dt, takt ? 0 : undefined);
    assert.deepEqual(kampfclip(halt, zeiten, name), clip);
    return { ansage, treffer: i, name, vorzeichen, unten, arm, hautabstand };
  }
  assert.fail('Kein Treffer im ersten Fenster');
}

test('D905 · Wehrschlag von der Kiesbank und erste Stauwelle vom Ufer, beide Takte', async () => {
  // Vorhandene Stände aus grosserwels.test.ts, Beckenplan und Wehrfang-Fußweg.
  const ufer: Punkt[] = [becken.plan.fund, [1066, 871], [1068, 872], [1076, 880]];
  const fern = ufer.find(p => wahl(p).join() === 'stauwelle' && !feld.wasserTiefe(...p));
  assert(fern, 'Kein trockener Stauwellenstand');
  for (const p of [flanke(5), flanke(6.2), fern]) {
    const move: 'stauwelle' | 'wehrschlag' = p === fern ? 'stauwelle' : 'wehrschlag';
    assert.deepEqual(wahl(p), [move]);
    const alt = await ersterTreffer(p, false, move), neu = await ersterTreffer(p, true, move);
    assert.deepEqual(neu, alt, 'Bei synchronem Schritt und festem Ziel müssen beide Takte übereinstimmen');
  }
});
