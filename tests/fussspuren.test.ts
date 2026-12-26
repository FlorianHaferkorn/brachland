/** D1450: Regeln und Kontakte an den ausgelieferten Modellen, ohne Browser und Renderer. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { AnimationMixer, Color, CustomBlending, DataUtils, DirectionalLight, DstColorFactor, Group, MathUtils, Matrix4, Mesh, OneFactor, SrcColorFactor, Vector3, ZeroFactor } from 'three';
import ROH from '../content/fussspuren.json';
import { Fussspuren } from '../src/data/schema.js';
import { eindruck, fusslagen, modelltritte, schuhwechsel, spurfeuchte, spurplaetze, spursonne, spurstreuung, type Spurauflage, type Spurgrund } from '../src/spiel/fussspuren.js';
import { messeGang } from '../src/figur/laufzeit.js';
import { gangStufen } from '../src/figur/fortbewegung.js';
import { himmelslicht } from '../src/world/sonnenlauf.js';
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
const { ersterZyklus } = await import('../src/spieler/aufnahmen.js');
const { STIMMUNG } = await import('../src/world/stimmung.js');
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
    { schritt: { ...w.schritt, traegt: w.schritt.entlastet } },
    { schritt: { ...w.schritt, abstandZyklen: .5 } }, { relief: { ...w.relief, streuung: 1 } },
    { relief: { ...w.relief, lichtMax: .26 } }, { relief: { ...w.relief, wandNassM: 0 } }])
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
  return { h, figur, spur, torf, decke: lot.probe };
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

for (const koerper of ['w', 'm'] as const) for (const hz of [10, 15, 30, 60]) for (const gang of FIGUR.gang.aufnahmen)
test('Jeder Schritt auf dem Torfweg belegt einen Platz: ' + [koerper, gang.clip, hz].join(' '), async () => {
  const { h, figur, spur, torf, decke } = await torfweg();
  const faktor = lichtprobe(spur.netz);
  const tag = STIMMUNG.klartagmoor, licht = new DirectionalLight(tag.sonne, tag.sonneStaerke);
  licht.position.set(...himmelslicht(.4).stand);
  spur.licht(licht, tag.umgebungStaerke, spursonne(true, tag.scheibe, tag.wolken!, 0, false), new Color(tag.umgebung));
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
    sohle.tritte(wechsel, (a, b, k, seite, skala) => {
      if (i < 0) return;
      seiten.push(seite);
      tritt(a, b, k, seite, skala);
      assert.equal(spur.netz.count, seiten.length, 'Auflage bei ' + [a,b]);
      const j = seiten.length - 1;
      assert.equal(spur.netz.geometry.getAttribute('spur').getX(j), seite);
      const ort = new Vector3(), m = new Matrix4();
      spur.netz.getMatrixAt(j, m);
      const breite = spur.netz.material.uniforms.uRand.value * SCHUH.lang;
      for (const l of [-.103, .057]) {
        ort.set(0, 0, -l / breite).applyMatrix4(m);
        const boden = decke(ort.x, ort.z)?.y ?? h(ort.x, ort.z);
        assert.ok(ort.y > boden, 'Torf verdeckt Tritt ' + [j, l]);
        const wert = faktor(j, 0, l);
        assert.ok(wert >= .70 && wert <= .85, 'Sohle ' + [j, seite, l, wert]);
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
  for (let i = 1; i <= 86; i++) {
    const weg = i * dt * tempo;
    const x = -532.2 - Math.sin(kurs) * weg, z = 574.6 - Math.cos(kurs) * weg;
    figur.position.set(x, h(x,z), z); scene.position.y = 0;
    aktionen.forEach((a, j) => { a.time = ((i*dt*gm.rate + gaenge[j].versatz) % arten[j].zyklen) * gaenge[j].dauer; });
    mixer.update(dt); sohle.liesSchritt(); sohle.setze(h, dt, false, false, FIGUR.fuss.hang.becken);
    sohle.tritte(wechsel, tritt, kurs, h, true, i * dt * gm.rate);
  }
  // Vorher fehlte bei m nach knapp 7 m ein rechter Tritt, die Sperre verschluckte
  // auch den linken. Bei w lagen Tritte teils nur 14 cm auseinander.
  assert.equal(spur.netz.count, Math.round(2 * 86 * dt * gm.rate));
  const daten = spur.netz.geometry.getAttribute('spur'), m = spur.netz.instanceMatrix.array;
  for (let i = 1; i < spur.netz.count; i++) {
    assert.equal(daten.getX(i), -daten.getX(i-1));
    const k = 16*i + 12;
    const abstand = Math.hypot(m[k] - m[k-16], m[k+2] - m[k-14]);
    const schritt = tempo / (2 * gm.rate);
    assert.ok(abstand > .5 * schritt && abstand < 1.5 * schritt, 'Abstand ' + [i, abstand]);
  }
  spur.entsorge(); torf.dispose();
});

/** Den skalaren GLSL-Funktionskörper aus dem Material ausführen. Nur die Typen
 * übersetzen und die eingebauten Funktionen sowie Texturzugriffe bereitstellen.
 * Kein Browser, keine Annahme über Bildfilter, Belichtung oder Tonemapping. */
function lichtprobe(netz: ReturnType<typeof baueSpurnetz>['netz']) {
  const { material, geometry } = netz, u = material.uniforms;
  assert.equal(material.blending, CustomBlending);
  assert.equal(material.blendSrc, DstColorFactor);
  assert.equal(material.blendDst, SrcColorFactor);
  assert.equal(material.blendSrcAlpha, ZeroFactor);
  assert.equal(material.blendDstAlpha, OneFactor);
  assert.equal(material.toneMapped, false);
  assert.match(material.fragmentShader, /gl_FragColor = vec4\(vec3\(\.5 \* spurlicht\(\)\), 1\.\);/);
  assert.match(material.fragmentShader, /return mix\(h.x, h.y, vDruck.z\);/);
  const rumpf = /float spurlicht\(\) \{([\s\S]+?)\n      \}/.exec(material.fragmentShader)![1];
  const rechne = new Function('tiefe', 'vLicht', 'vDruck', 'uAnteil', 'uSchritt', 'uWulst', 'uDunkel', 'uHell',
    'mix', 'smoothstep', 'clamp', 'sqrt', 'max', 'abs', rumpf.replace(/\b(float|int) /g, 'let ').replace(/float\(i\)/g, 'i'));
  const { data, width: n } = u.uRelief.value.image;
  const innen = geometry.getAttribute('innen'), druck = geometry.getAttribute('spur');
  const glatt = (a: number, b: number, x: number) => MathUtils.smoothstep(x, a, b);
  return (i: number, quer: number, laengs: number): number => {
    const m = new Matrix4();
    netz.getMatrixAt(i, m);
    const seite = Math.sign(druck.getX(i));
    const licht = u.uSonne.value.clone().transformDirection(m.transpose()).multiply(new Vector3(seite, 1, -1));
    const rest = 1 - glatt(0, druck.getW(i), u.uZeit.value - druck.getZ(i));
    const last = { x: druck.getY(i) * rest, y: innen.getX(i), z: innen.getY(i), w: rest };
    // Bilineare Abtastung der beiden Halbfloat-Kanäle der Schuhkarte auf Stufe null.
    const tiefe = (q: number, l: number) => {
      const stelle = (a: number) => MathUtils.clamp((.5 + a / u.uRand.value) * n - .5, 0, n-1);
      const x = stelle(seite * quer / SCHUH.lang + q), y = stelle(laengs / SCHUH.lang + l);
      const punkt = (a: number, b: number) => {
        const k = 2 * (b*n + a);
        return MathUtils.lerp(DataUtils.fromHalfFloat(data[k]), DataUtils.fromHalfFloat(data[k+1]), last.z);
      };
      const zeile = (b: number) => MathUtils.lerp(punkt(Math.floor(x), b), punkt(Math.ceil(x), b), x % 1);
      return MathUtils.lerp(zeile(Math.floor(y)), zeile(Math.ceil(y)), y % 1);
    };
    // Faktor für einen linearen Bodenwert von 1: Quelle × Ziel + Ziel × Quelle.
    const quelle = .5 * rechne(tiefe, licht, last, u.uAnteil.value, u.uSchritt.value, u.uWulst.value, u.uDunkel.value, u.uHell.value,
      MathUtils.lerp, glatt, MathUtils.clamp, Math.sqrt, Math.max, Math.abs);
    return quelle + quelle;
  };
}

test('Sonnenwechsel, Eigenschatten und Verdeckung am echten Schuhrelief', () => {
  const spur = baueSpurnetz(w), licht = new DirectionalLight(0xffffff, 3);
  const faktor = lichtprobe(spur.netz);
  for (const nass of [w.moorfeuchte, 1]) for (const seite of [1, -1]) {
    const { tiefe, dauer } = eindruck(w, w.arten.spieler, 1, nass);
    spur.setze(0, 0, 0, 0, 0, 0, seite, 'schuh', SCHUH.lang, tiefe, dauer, nass);
  }
  licht.target.position.set(6, 0, 3);
  const tag = spursonne(true, .001, 0, 0, false);
  // Dieselbe Wandform, halbe Tiefe. Der Schatten endet vor dem Stollen.
  spur.setze(0, 0, 0, 0, 0, 0, 1, 'schuh', SCHUH.lang, w.tiefeM / 2, w.nassS, 1);
  for (const seite of [1, -1]) {
    licht.position.copy(licht.target.position).add(new Vector3(seite, .5, 0));
    spur.licht(licht, 2, tag);
    for (let i = 0; i < 4; i++) {
      // Querschnitt durch die Lastfläche. Die dunkle Innenwand liegt auf der
      // Sonnenseite des Lochs. Ihre Normale weist von der Sonne weg.
      const dunkel = faktor(i, seite * .032, -.103), sohle = faktor(i, 0, .057);
      const hell = faktor(i, -seite * .034, -.103);
      assert.ok(dunkel >= .40 && dunkel <= .55, 'Innenwand ' + dunkel);
      assert.ok(sohle >= .70 && sohle <= .85, 'Ballen ' + sohle);
      assert.ok(hell > 1 && hell <= 1.25, 'Gegenkante ' + hell);
      assert.equal(faktor(i, seite * .060, -.103), 1);
    }
    // Der ebene Stollen 12 mm von der Mitte liegt nur bei flacher Sonne
    // im Wandschatten. Bei 19 mm Tiefe reicht dieser etwa 38 bzw. 9,5 mm.
    const flach = faktor(2, seite * .012, -.103);
    assert.ok(faktor(4, seite * .012, -.103) >= .70);
    const auswurf = Array.from({ length: 41 }, (_, j) => faktor(2, .040, -.127 + j * .001));
    assert.ok(auswurf.some(f => f === 1) && auswurf.some(f => f !== 1), 'Unterbrochener Auswurf');
    licht.position.copy(licht.target.position).add(new Vector3(seite, 2, 0));
    spur.licht(licht, 2, tag);
    const steil = faktor(2, seite * .012, -.103);
    assert.ok(flach >= .40 && flach <= .55, 'Stollen im Wandschatten ' + flach);
    assert.ok(steil >= .70 && steil <= .85, 'Besonnter Stollen ' + steil);
  }
  for (const diffus of [spursonne(false, .001, 0, 0, false), spursonne(true, 0, 0, 0, false),
    spursonne(true, .001, 1, 0, false), spursonne(true, .001, 0, 1, false)]) {
    spur.licht(licht, 2, diffus);
    assert.equal(spur.netz.material.uniforms.uAnteil.value, 0);
    assert.equal(faktor(2, .040, -.103), 1);
    assert.ok(faktor(2, 0, -.103) < faktor(0, 0, -.103) && faktor(0, 0, -.103) < 1);
  }
  spur.entsorge();
});
