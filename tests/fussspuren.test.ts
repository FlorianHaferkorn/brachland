/** D1450: Regeln und Kontakte an den ausgelieferten Modellen, ohne Browser und Renderer. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { AnimationMixer, CustomBlending, DataUtils, DirectionalLight, Group, Mesh, SrcColorFactor, Vector3, ZeroFactor } from 'three';
import ROH from '../content/fussspuren.json';
import { Fussspuren } from '../src/data/schema.js';
import { eindruck, fusslagen, modelltritte, schuhwechsel, spurfeuchte, spurplaetze, spursonne, spurstreuung, type Spurauflage, type Spurgrund } from '../src/spiel/fussspuren.js';
import { FIGUR } from '../src/figur/werte.js';
import { ladeSpielwelt } from '../tools/spielwelt.js';
import { baueSpurnetz } from '../src/world/spurnetz.js';
import { baueSohlenkontakt } from '../src/spieler/sohlenkontakt.js';
import { baueGelenktier } from '../src/world/gelenktier.js';
import { MOLCH_ALT, MOLCH_FEIN } from '../src/world/molch-bewegung.js';
import { WOLF_K7, WOLF_K7_FEIN } from '../src/world/wolf-bewegung.js';
import { profil, SCHUH } from '../src/world/trittboden.js';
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
  assert.equal(feuchte({ biom: 'acker', nass: .7 }), .7);
  assert.equal(feuchte({ biom: 'wasser', wasser: .01 }), 1);
  for (const biom of ['wiese', 'wald', 'gebuesch'] as const) {
    assert.equal(feuchte({ biom, nass: 1 }), 0);
    assert.equal(feuchte({ biom, nass: .7, schlamm: true }), .7);
  }
  for (const g of [{ biom: 'fels' }, { befestigt: true }, { steigung: 1 }, { wasser: .15 }] as const)
    assert.equal(feuchte({ nass: 1, schlamm: true, ...g }), 0);
});

test('Tiefe nach Last und Nässe, kürzere Standzeit im Nassen, ungültige Setzungen abweisen', () => {
  const a = w.arten.spieler, trocken = eindruck(w, a, 1, .4), nass = eindruck(w, a, 1, 1);
  assert.ok(trocken.tiefe < nass.tiefe && trocken.dauer > nass.dauer);
  assert.ok(eindruck(w, { ...a, kg: a.kg / 2 }, 1, 1).tiefe < nass.tiefe);
  assert.ok(eindruck(w, a, 1.4, 1).tiefe > nass.tiefe);
  for (const falsch of [{ nassS: w.trockenS }, { grenze: 0 }, { uferAb: 0 }, { arten: {} },
    { schritt: { ...w.schritt, traegt: w.schritt.entlastet } }, { relief: { ...w.relief, streuung: 1 } }])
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
  const m = new AnimationMixer(scene), sohle = baueSohlenkontakt(scene), wechsel = schuhwechsel(w);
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

async function torfweg() {
  const { baueSpuren } = await import('../src/scenes/Fussspuren.js');
  const { baueTorfboden } = await import('../src/world/torfstadelbau.js');
  const { fuellePfuetzen, torfrelief } = await import('../src/world/torfstadel.js');
  const { hoeheAufFlaeche } = await import('../src/world/lod.js');
  const feld = { ...welt.feld, feinrelief: torfrelief(welt.feld.feldwegrelief) };
  const h = (x: number, z: number) => hoeheAufFlaeche(feld, x, z);
  const lot: { probe?: Spurauflage } = {}, torf = baueTorfboden(h, fuellePfuetzen(h), lot);
  const figur = new Group(), spur = baueSpuren(welt.welt, feld, feld, { current: figur });
  assert.ok(lot.probe);
  spur.decken.add(lot.probe);
  return { h, figur, spur, torf };
}

test('Am Torfstadel liegt der Tritt auf der Torfdecke, zeigt vorwärts und vergeht in Spielzeit', async () => {
  const { indiziere } = await import('../src/world/trittflaeche.js');
  const { h, figur, spur, torf } = await torfweg();
  const x = -532.2, z = 574.6;
  figur.position.set(x, h(x,z), z);
  const tritt = spur.fuer('spieler')!;
  tritt(x, z, Math.PI/2, -1, 1);
  assert.equal(spur.netz.count, 1);
  const m = spur.netz.instanceMatrix.array;
  const winkel = spurstreuung(w, x, z).winkel;
  assert.ok(m[8] > 0 && Math.abs(m[10] / m[8] + Math.tan(winkel)) < .01, 'lokal −Z weist nach Westen mit Streuung');
  const y = indiziere(torf, .25)(x, z, -Infinity);
  assert.ok(m[13] > y && m[13] < y + .005);
  spur.weiter(0); assert.equal(spur.netz.count, 1);
  spur.weiter(w.trockenS); assert.equal(spur.netz.count, 0);
  spur.entsorge(); torf.dispose();
});

for (const koerper of ['w', 'm'] as const) for (const hz of [10, 15, 30, 60]) for (const gang of FIGUR.gang.aufnahmen.slice(0, 2))
test('Jeder Schritt auf dem Torfweg belegt einen Platz: ' + [koerper, gang.clip, hz].join(' '), async () => {
  const { h, figur, spur, torf } = await torfweg();
  const { scene } = await lade('../figuren/held/' + koerper + '-waldlaeufer-fein');
  bereiteSkelett(scene, koerper);
  const { animations } = await lade('../figuren/held/held-clips-aufnahmen');
  const clip = animations.find(c => c.name === gang.clip)!;
  const kurs = 139 * Math.PI / 180;
  figur.add(scene); figur.rotation.y = kurs;
  const tritt = spur.fuer('spieler')!, sohle = baueSohlenkontakt(scene)!, wechsel = spur.wechsel();
  const mixer = new AnimationMixer(scene);
  mixer.clipAction(clip).play();
  const bilder = Math.ceil(clip.duration * hz), dt = clip.duration / bilder;
  const runden = gang.clip === 'Auf_Lauf' ? 3 : 1;
  const seiten: number[] = [];
  // Vorlauf für den ersten Lastwechsel. Der Clip umfasst mehrere Doppelschritte.
  for (let i = -bilder; i < bilder * runden; i++) {
    const weg = i * dt * gang.tempo;
    const x = -532.2 - Math.sin(kurs) * weg, z = 574.6 - Math.cos(kurs) * weg;
    figur.position.set(x, h(x,z), z); scene.position.y = 0;
    mixer.update(dt); sohle.liesSchritt(); sohle.setze(h, dt, false, false, FIGUR.fuss.hang.becken);
    sohle.tritte(wechsel, (a, b, k, seite, skala) => {
      if (i < 0) return;
      seiten.push(seite);
      tritt(a, b, k, seite, skala);
      assert.equal(spur.netz.count, seiten.length, 'Auflage bei ' + [a,b]);
    }, kurs, h);
  }
  assert.equal(seiten.length, 2 * gang.zyklen * runden);
  for (let i = 1; i < seiten.length; i++) assert.notEqual(seiten[i], seiten[i-1]);
  spur.entsorge(); torf.dispose();
});

test('Grasweg und Asphalt sperren die Abdrücke auch über nassem Moor', async () => {
  const { baueSpuren } = await import('../src/scenes/Fussspuren.js');
  const feld = { ...welt.feld, biom: () => 'moor' as const, wasserTiefe: () => 0, nass: () => 1 };
  const [s, w, n, o] = welt.welt.bbox;
  for (const oberflaeche of ['mud', 'asphalt', 'grass']) {
    const karte = { ...welt.welt, wege: [{ art: 'track', breite: 3, quelle: { osmId: 1, oberflaeche },
      punkte: [[(s+n)/2, w], [(s+n)/2, o]] as [number, number][] }] };
    const spur = baueSpuren(karte, feld, feld, { current: new Group() });
    spur.fuer('spieler')!(0, 0, 0, 1, 1);
    assert.equal(spur.netz.count, oberflaeche === 'mud' ? 1 : 0, oberflaeche);
    spur.entsorge();
  }
});

test('Beim Abrollen kein zweiter Tritt, nach dem Sprung können beide Sohlen aufsetzen', () => {
  const wechsel = schuhwechsel(w);
  const tritt = (i: number, spalt = 0) => wechsel.auflage(i, 0, 1) && wechsel.aufgesetzt(i, spalt, true);
  assert.equal(tritt(0), false);
  wechsel.auflage(0, .04, .5);
  assert.equal(tritt(0, .02), false);
  assert.equal(tritt(0), true);
  wechsel.auflage(0, .04, .5);
  assert.equal(tritt(0), false);
  wechsel.abgehoben();
  assert.ok(tritt(0) && tritt(1));
  assert.ok(!tritt(0) && !tritt(1));
});

test('Der Absatz ist getrennt, Stollen und aufgeworfene Krume sind unregelmäßig', () => {
  const tiefe = (q: number, l: number) => profil(w, 'schuh', q / SCHUH.lang, l / SCHUH.lang);
  assert.ok(tiefe(0, -.103) > .9 && tiefe(0, -.047) < .15);
  assert.ok(tiefe(0, -.103 + w.relief.profilabstandM / 2) < .55);
  assert.ok(tiefe(0, .057) > .8 && tiefe(0, .073) < .5);
  // Ein Querschnitt längs des geraden Absatzrandes enthält Lücken und Erhöhungen.
  const rand = Array.from({ length: 41 }, (_, i) => tiefe(.040, -.127 + i * .001));
  assert.ok(rand.some(h => h < -.01) && rand.some(h => h === 0));
  assert.ok(rand.every(h => h >= -w.relief.wulstAnteil));
  assert.equal(tiefe(.055, -.107), 0);
  const a = spurstreuung(w, -532.2, 574.6), b = spurstreuung(w, -532.7, 575.2);
  assert.deepEqual(spurstreuung(w, -532.2, 574.6), a);
  assert.notEqual(a.tiefe, b.tiefe); assert.notEqual(a.winkel, b.winkel);
  assert.ok(Math.abs(a.tiefe - 1) <= w.relief.streuung && Math.abs(a.winkel) <= w.relief.drehungGrad * Math.PI / 180);
});

test('Sonnenwechsel am Absatz, keine Eigenfarbe und keine Lichtkante bei Nacht oder Wolkendecke', () => {
  const spur = baueSpurnetz(w), licht = new DirectionalLight(0xffffff, 3);
  const { material, geometry } = spur.netz, u = material.uniforms;
  assert.equal(material.blending, CustomBlending);
  assert.equal(material.blendSrc, ZeroFactor);
  assert.equal(material.blendDst, SrcColorFactor);
  assert.equal(material.toneMapped, false);
  // Die Obergrenze muss auch im ausgelieferten Shader und für alle drei Kanäle gelten.
  assert.match(material.fragmentShader, /float faktor = clamp\([^;]+, 0\., 1\.\);/);
  assert.match(material.fragmentShader, /gl_FragColor = vec4\(vec3\(faktor\), 1\.\);/);
  for (const nass of [.5, 1]) {
    const { tiefe, dauer } = eindruck(w, w.arten.spieler, 1, nass);
    spur.setze(0, 0, 0, 0, 0, 0, 1, 'schuh', SCHUH.lang, tiefe, dauer, nass);
  }
  const { data, width } = u.uRelief.value.image;
  const innen = geometry.getAttribute('innen'), druck = geometry.getAttribute('spur');
  // Referenzrechnung zum Fragmentshader aus den tatsächlich hochgeladenen Daten
  // für einen rechten Schuh auf ebenem Grund. Kein gerendertes Bild.
  const roh = (j: number, i = 1) => {
    const r = (kanal: number) => DataUtils.fromHalfFloat(data[4*j + kanal]);
    const d = druck.getY(i), lot = new Vector3(r(0)*d, 1, -r(1)*d).normalize();
    const sonne = u.uSonne.value;
    const delta = Math.max(0, lot.dot(sonne)) - Math.max(0, sonne.y);
    return 1 - r(2)*innen.getX(i) + u.uAnteil.value * delta;
  };
  const faktor = (j: number, i = 1) => Math.max(0, Math.min(1, roh(j, i)));
  const zeile = Math.floor(width * (.5 - .103 / (1.4 * SCHUH.lang)));
  const stelle = (q: number) => zeile * width + Math.floor(width * (.5 + q / (1.4 * SCHUH.lang)));
  const links = stelle(-.031), rechts = stelle(.031), mitte = stelle(0);
  licht.target.position.set(6, 0, 3);
  const tag = spursonne(true, .001, 0, 0, false);
  for (const seite of [1, -1]) {
    licht.position.copy(licht.target.position).add(new Vector3(seite, .5, 0));
    spur.licht(licht, 2, tag);
    assert.ok(seite * (faktor(links) - faktor(rechts)) > 0);
    const hell = seite > 0 ? links : rechts;
    assert.ok(roh(hell) > 1, 'Die Lichtkante beansprucht die Obergrenze');
    assert.equal(faktor(hell), 1);
  }
  for (const diffus of [spursonne(false, .001, 0, 0, false), spursonne(true, 0, 0, 0, false),
    spursonne(true, .001, 1, 0, false), spursonne(true, .001, 0, 1, false)]) {
    spur.licht(licht, 2, diffus);
    assert.equal(u.uAnteil.value, 0);
    assert.equal(faktor(stelle(.040)), 1);
    assert.ok(faktor(mitte) < faktor(mitte, 0) && faktor(mitte, 0) < 1);
  }
  spur.entsorge();
});
