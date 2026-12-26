/** D1450: Regeln und Kontakte an den ausgelieferten Modellen, ohne Browser und Renderer. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { AnimationMixer, Group, Mesh, Vector3 } from 'three';
import ROH from '../content/fussspuren.json';
import { Fussspuren } from '../src/data/schema.js';
import { eindruck, fusslagen, fusswechsel, modelltritte, spurfeuchte, spurplaetze, type Spurgrund } from '../src/spiel/fussspuren.js';
import { ladeSpielwelt } from '../tools/spielwelt.js';
import type { Spurauflage } from '../src/spiel/fussspuren.js';
import { baueSohlenkontakt } from '../src/spieler/sohlenkontakt.js';
import { baueGelenktier } from '../src/world/gelenktier.js';
import { MOLCH_ALT, MOLCH_FEIN } from '../src/world/molch-bewegung.js';
import { WOLF_K7, WOLF_K7_FEIN } from '../src/world/wolf-bewegung.js';
import { profil } from '../src/world/trittboden.js';
import { lade } from './tierlader.js';

const w = Fussspuren.parse(ROH);
const welt = await ladeSpielwelt('fahlmoos', 'fussspuren=1');
const { bereiteSkelett } = await import('../src/spieler/held.js');
const { haltungFuer } = await import('../src/spieler/koerpermass.js');
test('Nur weiche Auflage, kein Fels, Straßenbelag, Steilhang oder tiefes Wasser', () => {
  const grund: Spurgrund = { biom: 'wiese', befestigt: false, schlamm: false, nass: 0, wasser: 0, steigung: 0 };
  const feuchte = (g: Partial<Spurgrund>) => spurfeuchte(w, { ...grund, ...g });
  assert.equal(feuchte({}), 0);
  assert.ok(feuchte({ biom: 'moor' }) > 0 && feuchte({ schlamm: true }) > 0);
  assert.equal(feuchte({ nass: .7 }), .7);
  assert.equal(feuchte({ wasser: .01 }), 1);
  for (const g of [{ biom: 'fels' }, { befestigt: true }, { steigung: 1 }, { wasser: .15 }] as const)
    assert.equal(feuchte({ nass: 1, schlamm: true, ...g }), 0);
});

test('Tiefe nach Last und Nässe, kürzere Standzeit im Nassen, ungültige Setzungen abweisen', () => {
  const a = w.arten.spieler, trocken = eindruck(w, a, 1, .4), nass = eindruck(w, a, 1, 1);
  assert.ok(trocken.tiefe < nass.tiefe && trocken.dauer > nass.dauer);
  assert.ok(eindruck(w, { ...a, kg: a.kg / 2 }, 1, 1).tiefe < nass.tiefe);
  assert.ok(eindruck(w, a, 1.4, 1).tiefe > nass.tiefe);
  for (const falsch of [{ nassS: w.trockenS }, { grenze: 0 }, { uferAb: 0 }, { arten: {} }])
    assert.equal(Fussspuren.safeParse({ ...w, ...falsch }).success, false);
});

test('Plätze bleiben begrenzt, nach dem letzten Tritt ruht das Netz', () => {
  const p = spurplaetze(2);
  assert.equal(p.belege(2), 0); p.weiter(1);
  assert.equal(p.belege(3), 1); assert.equal(p.belege(1), 0);
  p.weiter(2); assert.equal(p.zahl, 2);
  p.weiter(1); assert.equal(p.zahl, 0);
  assert.equal(p.belege(1), 0);
});

test('Schuh mit Absatz, Pfote mit Zehen und zwei getrennte Schalen', () => {
  assert.ok(profil(w, 'schuh', 0, -.35) > .9);
  assert.ok(profil(w, 'pfote', .11, .4) > .9);
  assert.equal(profil(w, 'schale', 0, 0), 0);
  for (const q of [-.18, .18]) assert.ok(profil(w, 'schale', q, 0) > .9);
});

test('Shadergang setzt beim Wechsel zum Stand in Weltmetern auf, auch nach Drehung', () => {
  const orte: number[][] = [], melde = modelltritte([{ x: .2, z: .3, paar: 1 }], (...v) => orte.push(v));
  const l = { x: 5, z: 7, kurs: Math.PI / 2, tempo: 1, gang: 1 };
  for (const takt of [0, Math.PI / 2 + .00001, Math.PI, 2*Math.PI]) melde(l, takt, 2);
  melde({ ...l, tempo: 0 }, Math.PI, 2);
  melde(l, Math.PI, 2);
  assert.equal(orte.length, 1);
  assert.ok(Math.abs(orte[0][0] - 5.82) < 1e-6 && Math.abs(orte[0][1] - 6.6) < 1e-6);
  assert.equal(orte[0][2], l.kurs);
});

test('Alle Tiere mit Shadergang haben für jedes Bein eine Auflage am Modell', async () => {
  for (const [id, art] of Object.entries(w.arten)) {
    if (['spieler', 'myzelmolch', 'k7-wolf'].includes(id)) continue;
    const { scene } = await lade(id);
    const mesh = scene.getObjectByProperty('isMesh', true) as Mesh;
    const f = fusslagen(mesh.geometry.getAttribute('position'), art.beine);
    assert.equal(f.length, art.beine, id);
    assert.equal(f.filter(p => p.paar === 1).length, art.beine / 2, id);
  }
});

test('K7 und Molch setzen mit den echten Fußgelenken auf, keine Abdrücke im Stand oder beim Versetzen', async () => {
  for (const art of [WOLF_K7, WOLF_K7_FEIN, MOLCH_ALT, MOLCH_FEIN]) {
    const tier = baueGelenktier(art, await lade(art.datei.split('/').pop()!.slice(0, -4)), () => 0, false);
    const l = { x: 1, y: 0, z: 0, kurs: 0 }, ort = new Vector3();
    const namen = art.laeufe?.map(b => b.pfote) ?? art.auflage!.namen;
    const kontakte = new Set<string>();
    let zahl = 0;
    const spur = tier.spur((x, z) => {
      const fuss = namen.find(n => {
        tier.objekt.getObjectByName(n)!.getWorldPosition(ort);
        return x === ort.x && z === ort.z && ort.y < .05;
      });
      assert.ok(fuss, art.datei); kontakte.add(fuss); zahl++;
    });
    const bild = () => tier.zeichne(l, 1/30, undefined, 0, 1, spur);
    bild();
    for (let i = 0; i < 180; i++) { l.z -= .5/30; bild(); }
    assert.equal(kontakte.size, 4, art.datei);
    const vorher = zahl;
    l.z += 40;
    for (let i = 0; i < 30; i++) bild();
    assert.equal(zahl, vorher);
    tier.loese();
  }
});

for (const name of ['Auf_Gang', 'Auf_Lauf', 'Koerper_Sprint']) test('Wanderin hinterlässt abwechselnd einen Abdruck pro Stiefel: ' + name, async () => {
  const { scene } = await lade('../figuren/held/w-waldlaeufer-fein');
  bereiteSkelett(scene, 'w');
  const { animations } = await lade('../figuren/held/held-clips' + (name.startsWith('Auf_') ? '-aufnahmen' : ''));
  const gruppe = new Group(); gruppe.add(scene);
  const m = new AnimationMixer(scene), sohle = baueSohlenkontakt(scene), wechsel = fusswechsel();
  assert.ok(sohle);
  const bank = name.startsWith('Auf_') ? animations : haltungFuer(animations, scene, 'w');
  const gang = bank.find(c => c.name === name)!;
  m.clipAction(gang).play();
  const seiten: number[] = [];
  for (let i = 0; i < 120; i++) {
    gruppe.position.z = -i * .04; scene.position.y = 0; m.update(1 / 30);
    sohle.liesSchritt(); sohle.setze(() => 0, 1 / 30);
    sohle.tritte(wechsel, (x, z, kurs, seite) => {
      assert.ok(Math.abs(x) < .3 && Math.abs(z - gruppe.position.z) < .7);
      seiten.push(seite);
    }, 0, () => 0);
  }
  assert.ok(seiten.length >= 5);
  for (let i = 1; i < seiten.length; i++) assert.notEqual(seiten[i], seiten[i-1]);
});

test('Am Torfstadel liegt der Tritt auf der Torfdecke, zeigt vorwärts und vergeht in Spielzeit', async () => {
  const { baueSpuren } = await import('../src/scenes/Fussspuren.js');
  const { baueTorfboden } = await import('../src/world/torfstadelbau.js');
  const { fuellePfuetzen, torfrelief } = await import('../src/world/torfstadel.js');
  const { hoeheAufFlaeche } = await import('../src/world/lod.js');
  const { indiziere } = await import('../src/world/trittflaeche.js');
  const feld = { ...welt.feld, feinrelief: torfrelief(welt.feld.feldwegrelief) };
  const h = (x: number, z: number) => hoeheAufFlaeche(feld, x, z);
  const lot: { probe?: Spurauflage } = {}, torf = baueTorfboden(h, fuellePfuetzen(h), lot);
  const x = -532.2, z = 574.6, figur = new Group();
  figur.position.set(x, h(x,z), z);
  const spur = baueSpuren(welt.welt, feld, feld, { current: figur });
  assert.ok(lot.probe);
  spur.decken.add(lot.probe);
  const tritt = spur.fuer('spieler')!;
  tritt(x, z, Math.PI/2, -1, 1);
  assert.equal(spur.netz.count, 1);
  const m = spur.netz.instanceMatrix.array;
  assert.ok(m[8] > 0 && Math.abs(m[10]) < .01, 'lokal −Z weist nach Westen');
  const y = indiziere(torf, .25)(x, z, -Infinity);
  assert.ok(m[13] > y && m[13] < y + .005);
  spur.weiter(0); assert.equal(spur.netz.count, 1);
  spur.weiter(w.trockenS); assert.equal(spur.netz.count, 0);
  spur.entsorge(); torf.dispose();
});
