/** D1450: Regeln und Kontakte an den ausgelieferten Modellen, ohne Browser und Renderer. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { AnimationMixer, Group, Mesh, Vector3 } from 'three';
import ROH from '../content/fussspuren.json';
import { Fussspuren } from '../src/data/schema.js';
import { eindruck, fusslagen, modelltritte, schuhwechsel, spurfeuchte, type Spurauflage, type Spurgrund } from '../src/spiel/fussspuren.js';
import { messeGang } from '../src/figur/laufzeit.js';
import { gangStufen } from '../src/figur/fortbewegung.js';
import { FIGUR } from '../src/figur/werte.js';
import { ladeSpielwelt } from '../tools/spielwelt.js';
import { RASTER_M, SEITE } from '../src/spiel/spurkarte.js';
import { baueSohlenkontakt } from '../src/spieler/sohlenkontakt.js';
import { baueGelenktier } from '../src/world/gelenktier.js';
import { MOLCH_ALT, MOLCH_FEIN } from '../src/world/molch-bewegung.js';
import { WOLF_K7, WOLF_K7_FEIN } from '../src/world/wolf-bewegung.js';
import { profil, SCHUH } from '../src/world/trittboden.js';
import { lade } from './tierlader.js';

const w = Fussspuren.parse(ROH);
const welt = await ladeSpielwelt('fahlmoos', 'fussspuren=1');
const { ersterZyklus } = await import('../src/spieler/aufnahmen.js');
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
  const a = w.arten.spieler, torf = { biom: 'moor' as const, schlamm: false, steigung: 0 };
  const trocken = eindruck(w, a, 1, .02, .4, torf), nass = eindruck(w, a, 1, .02, 1, torf);
  assert.ok(Math.abs(nass.kraft - 882.9) < 1e-8 && Math.abs(nass.druck - 44145) < 1e-8);
  assert.ok(trocken.tiefe < nass.tiefe && trocken.dauer > nass.dauer);
  assert.ok(eindruck(w, { ...a, kg: a.kg / 2 }, 1, .02, 1, torf).tiefe < nass.tiefe);
  assert.ok(eindruck(w, a, 1.4, .02 * 1.4**2, 1, torf).tiefe > nass.tiefe);
  assert.ok(eindruck(w, a, 1, .04, 1, torf).tiefe < nass.tiefe);
  assert.ok(eindruck(w, a, 1, .02, 1, { ...torf, biom: 'acker' }).tiefe < nass.tiefe);
  assert.ok(eindruck(w, a, 1, .02, 1, { ...torf, schlamm: true }).tiefe > nass.tiefe);
  assert.ok(eindruck(w, a, 1, .02, 1, { ...torf, steigung: .5 }).kraft < nass.kraft);
  for (const falsch of [{ nassS: w.trockenS }, { grenze: 0 }, { uferAb: 0 }, { arten: {} },
    { schritt: { ...w.schritt, traegt: w.schritt.entlastet } },
    { schritt: { ...w.schritt, abstandZyklen: .5 } }, { boden: { ...w.boden, bezugPa: 0 } },
    { umkreisM: 4 }, { relief: { ...w.relief, wandNassM: 0 } }])
    assert.equal(Fussspuren.safeParse({ ...w, ...falsch }).success, false);
});

test('Schuh mit Absatz, Pfote mit Zehen und zwei getrennte Schalen', () => {
  assert.ok(profil(w, 'schuh', 0, -.35) > .9);
  assert.ok(profil(w, 'pfote', .11, .4) > .9);
  assert.equal(profil(w, 'schale', 0, 0), 0);
  for (const q of [-.18, .18]) assert.ok(profil(w, 'schale', q, 0) > .9);
});

test('Shadergang setzt beim Wechsel zum Stand in Weltmetern auf, auch nach Drehung', () => {
  const orte: number[][] = [], melde = modelltritte([{ x: .2, z: .3, paar: 1 }], (x,z,kurs) => orte.push([x,z,kurs]));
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
  return { h, figur, spur, torf, decke: lot.probe };
}

function tiefeBei(spur: Awaited<ReturnType<typeof torfweg>>['spur'], x: number, z: number) {
  const feld = spur.uniformen.uSpurkarte.value.image.data;
  const i = Math.floor(x / RASTER_M) & (SEITE-1), j = Math.floor(z / RASTER_M) & (SEITE-1);
  return feld![4*(j*SEITE+i)+2] - 128;
}

test('Am Torfstadel trifft der Stiefel die Torfdecke und vergeht in Spielzeit', async () => {
  const { h, figur, spur, torf, decke } = await torfweg();
  const x = -532.2, z = 574.6;
  figur.position.set(x, h(x,z), z);
  assert.equal(decke(x,z)?.art, 'torf');
  spur.fuer('spieler')!(x, z, Math.PI/2, -1, 1);
  spur.weiter(0);
  assert.ok(tiefeBei(spur, x + .103, z) > 0 && tiefeBei(spur, x - .057, z) > 0);
  assert.equal(tiefeBei(spur, x, z+.103), 0);
  spur.weiter(w.trockenS);
  assert.equal(tiefeBei(spur, x+.103, z), 0);
  spur.entsorge(); torf.dispose();
});

for (const koerper of ['w', 'm'] as const) for (const hz of [10, 15, 30, 60]) for (const gang of FIGUR.gang.aufnahmen)
test('Jeder Schritt auf dem Torfweg erreicht die Tiefenkarte: ' + [koerper, gang.clip, hz].join(' '), async () => {
  const { h, figur, spur, torf } = await torfweg();
  const { scene } = await lade('../figuren/held/' + koerper + '-waldlaeufer-fein');
  bereiteSkelett(scene, koerper);
  const aufnahme = gang.clip.startsWith('Auf_');
  const { animations } = await lade('../figuren/held/held-clips' + (aufnahme ? '-aufnahmen' : ''));
  const bank = aufnahme ? animations : haltungFuer(animations, scene, koerper);
  const clip = bank.find(c => c.name === gang.clip)!;
  const kurs = 139 * Math.PI / 180;
  figur.add(scene); figur.rotation.y = kurs;
  const tritt = spur.fuer('spieler')!, sohle = baueSohlenkontakt(scene)!, wechsel = spur.wechsel();
  const mixer = new AnimationMixer(scene);
  mixer.clipAction(clip).play();
  const bilder = Math.ceil(clip.duration * hz), dt = clip.duration / bilder;
  const runden = gang.clip === 'Auf_Gang' ? 1 : 3;
  const seiten: number[] = [];
  // Vorlauf für den ersten Lastwechsel. Der Clip umfasst mehrere Doppelschritte.
  for (let i = -bilder; i < bilder * runden; i++) {
    const weg = i * dt * gang.tempo;
    const x = -532.2 - Math.sin(kurs) * weg, z = 574.6 - Math.cos(kurs) * weg;
    figur.position.set(x, h(x,z), z); scene.position.y = 0;
    mixer.update(dt); sohle.liesSchritt(); sohle.setze(h, dt, false, false, FIGUR.fuss.hang.becken);
    sohle.tritte(wechsel, (a, b, k, seite, skala, sohle) => {
      if (i < 0) return;
      seiten.push(seite);
      assert.ok(sohle && sohle.lang > .15 && sohle.lang < .4 && sohle.breit > .05 && sohle.breit < .18, JSON.stringify(sohle));
      tritt(a, b, k, seite, skala, sohle);
      spur.weiter(0);
      for (const l of [-.35, .19]) {
        const px: number = a - Math.sin(k)*l*sohle.lang, pz: number = b - Math.cos(k)*l*sohle.lang;
        assert.ok(tiefeBei(spur, px, pz) > 0, 'Kein Abdruck ' + [i, seite, l, a, b]);
      }
    }, kurs, h, true, i * gang.zyklen / bilder);
  }
  assert.equal(seiten.length, 2 * gang.zyklen * runden);
  for (let i = 1; i < seiten.length; i++) assert.notEqual(seiten[i], seiten[i-1]);
  spur.entsorge(); torf.dispose();
});

test('Grasweg und Asphalt sperren die Abdrücke auch über nassem Moor', async () => {
  const { baueSpuren } = await import('../src/scenes/Fussspuren.js');
  const feld = { ...welt.feld, biom: () => 'moor' as const, wasserTiefe: () => 0, nass: () => 1 };
  const [s, w, n, o] = welt.welt.bbox;
  for (const oberflaeche of ['mud', 'asphalt', 'grass', 'paving_stones', 'cobblestone']) {
    const karte = { ...welt.welt, wege: [{ art: 'track', breite: 3, quelle: { osmId: 1, oberflaeche },
      punkte: [[(s+n)/2, w], [(s+n)/2, o]] as [number, number][] }] };
    const spur = baueSpuren(karte, feld, feld, { current: new Group() });
    spur.fuer('spieler')!(0, 0, 0, 1, 1);
    spur.weiter(0);
    assert.equal(tiefeBei(spur, 0, .103) > 0, oberflaeche === 'mud', oberflaeche);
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
});

for (const koerper of ['w', 'm'] as const)
test('Keine Lücke und kein vorzeitiger Tritt im Mischgang ' + koerper, async () => {
  const { h, figur, spur, torf } = await torfweg();
  const { scene } = await lade('../figuren/held/' + koerper + '-waldlaeufer-fein');
  bereiteSkelett(scene, koerper);
  const { animations } = await lade('../figuren/held/held-clips-aufnahmen');
  const g = FIGUR.gang, arten = g.aufnahmen.slice(0, 2);
  const clips = arten.map(a => animations.find(c => c.name === a.clip)!);
  const fuesse = ['foot_l', 'foot_r'].map(n => scene.getObjectByName(n)!);
  const ballen = ['ball_l', 'ball_r'].map(n => scene.getObjectByName(n)!);
  const mess = clips.map((c, i) => messeGang(scene, ersterZyklus(c, arten[i].zyklen), fuesse, g.standHoehe, 64, { ballen, mass: g.sohle }));
  const gaenge = mess.map((m, i) => ({ tempo: m.tempo!, dauer: clips[i].duration / arten[i].zyklen,
    versatz: (m.standMitte! - mess[0].standMitte! + 1) % 1 }));
  const tempo = 1.4, dt = .1, kurs = 139 * Math.PI / 180, gm = gangStufen(tempo, gaenge, g);
  const mixer = new AnimationMixer(scene);
  const aktionen = clips.map((c, i) => mixer.clipAction(c).setEffectiveWeight(i ? gm.rennen : 1 - gm.rennen).setEffectiveTimeScale(0).play());
  figur.add(scene); figur.rotation.y = kurs;
  const sohle = baueSohlenkontakt(scene)!, wechsel = spur.wechsel(), tritt = spur.fuer('spieler')!;
  const tritte: { x: number; z: number; seite: number }[] = [];
  for (let i = 1; i <= 86; i++) {
    const weg = i * dt * tempo;
    const x = -532.2 - Math.sin(kurs) * weg, z = 574.6 - Math.cos(kurs) * weg;
    figur.position.set(x, h(x,z), z); scene.position.y = 0;
    aktionen.forEach((a, j) => { a.time = ((i*dt*gm.rate + gaenge[j].versatz) % arten[j].zyklen) * gaenge[j].dauer; });
    mixer.update(dt); sohle.liesSchritt(); sohle.setze(h, dt, false, false, FIGUR.fuss.hang.becken);
    sohle.tritte(wechsel, (x,z,k,seite,skala,mass) => {
      tritt(x,z,k,seite,skala,mass);
      spur.weiter(0);
      assert.ok(tiefeBei(spur, x - Math.sin(k)*.19*mass!.lang, z - Math.cos(k)*.19*mass!.lang) > 0);
      tritte.push({ x, z, seite });
    }, kurs, h, true, i * dt * gm.rate);
  }
  // Vorher fehlte bei m nach knapp 7 m ein rechter Tritt, die Sperre verschluckte
  // auch den linken. Bei w lagen Tritte teils nur 14 cm auseinander.
  assert.equal(tritte.length, Math.round(2 * 86 * dt * gm.rate));
  for (let i = 1; i < tritte.length; i++) {
    const a = tritte[i-1], b = tritte[i];
    assert.equal(a.seite, -b.seite);
    const abstand = Math.hypot(a.x-b.x, a.z-b.z);
    const schritt = tempo / (2 * gm.rate);
    assert.ok(abstand > .5 * schritt && abstand < 1.5 * schritt, 'Abstand ' + [i, abstand]);
  }
  spur.entsorge(); torf.dispose();
});
