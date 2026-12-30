/** D1241 · Beide Plätze über den Spielpfad, mit den Browser-Vorgaben vor dem ersten Import. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { AnimationMixer, Line3, SkinnedMesh, Vector3, type Object3D } from 'three';
import { achsabstand, gatterblatt } from './schneidenspur.js';
import type { Zielbild } from './schneidenziel.js';
import type { Kaempfer, Treffer } from '../src/kampf/echtzeit.js';
import griffe from '../src/kampf/griffe.json';
import marken from '../content/clipmarken.json';
import type { HoehenFeld } from '../src/world/lod.js';

const kontaktzeit = process.argv.includes('--kontaktzeit');
const schneide = kontaktzeit || process.argv.includes('--schneide');
const klinge = schneide || process.argv.includes('--klingenprobe');
const adresse = schneide ? '?kampf=wegelagerer&gegnermass=1&klingenprobe=1'
  : '?zeit=.42&kampf=wegelagerer&bildzeit=1&pixel=2&klingenprobe=' + Number(klinge);
const ort = { search: adresse };
Object.assign(globalThis, { location: ort });
const platz = await import('../src/kampf/Kampfplatz.js');
const { lade } = await import('./tierlader.js');
const { HELD_CLIPS, gestaltPfad } = await import('../src/spieler/held.js');
const { VIDEO_HELD, mitVideoclips, DECKUNGSCLIP, deckungsart } = await import('../src/spieler/videoclips.js');
const { bereiteFein } = await import('../src/kampf/waffenfein.js');
const { baueKampfwelt } = await import('../src/kampf/gegnerregister.js');
const { SCHRITT, setzeSchlagAn, schrittKaempfer, simuliere, blickAuf, setzeBlockAn, ruesteAus,
  randAbstand, imBogen, unverwundbar, neueMarke, WAFFEN, WEGELAGERER, SPIELERIN, GEGNER_KI, vorwaerts, TREFFERSTOPP } =
  await import('../src/kampf/echtzeit.js');
const { WAFFE_AN_HELD_HAND } = await import('../src/kampf/waffenhand.js');
const { GEHEN } = await import('../src/spieler/tempo.js');
const { rolleImGriff } = await import('../src/kampf/markengriff.js');
const { rollrichtung } = await import('../src/kampf/freieaktionen.js');
const { schritt: ausdauerSchritt } = await import('../src/spieler/ausdauer.js');
const { FIGUR } = await import('../src/figur/werte.js');
const { KOERPER_AN, menschlicheMasse } = await import('../src/spieler/koerpermass.js');
assert.ok(KOERPER_AN);
// Testsetzung: ebene Trittfläche über dem Weltursprung, damit Welt- und Lokalhöhe unterscheidbar sind.
const feld: HoehenFeld = {
  hoehe: () => 180, wasserTiefe: () => 0, nass: () => 0, teiche: [], biom: () => 'wiese',
  bodenfarbe: (_x, _z, ziel) => ziel, breiteMeter: 100, tiefeMeter: 100,
};
const glb = (pfad: string) => lade('..' + pfad.replace(/\.glb$/, ''));
const clips = mitVideoclips((await glb(HELD_CLIPS)).animations, (await glb(VIDEO_HELD)).animations);
const waffen: Object3D[] = [];
for (const [i, name] of ['Klinge', 'Axt', 'Speer'].entries()) {
  const waffe = bereiteFein((await glb(platz.GEGNERWAFFEN[i])).scene).getObjectByName(name);
  assert.ok(waffe);
  waffen.push(waffe);
}
const wahl = [platz.WEGELAGERER_WAHL, platz.AXTMANN_WAHL, platz.SPEERMANN_WAHL];
async function vorlagen() {
  const m = (await glb(gestaltPfad(wahl[0]))).scene, w = (await glb(gestaltPfad(wahl[2]))).scene;
  return {
    wegelagerer: { scene: m, clips, waffe: waffen[0], wahl: wahl[0] },
    axtmann: { scene: m, clips, waffe: waffen[1], wahl: wahl[1] },
    speermann: { scene: w, clips, waffe: waffen[2], wahl: wahl[2] },
  };
}

type Vorlagen = Awaited<ReturnType<typeof vorlagen>>;
type Art = keyof Vorlagen;
const paar: Art[] = ['wegelagerer', 'wegelagerer'];
const nah = (ist: number, soll: number, toleranz = 1e-6) =>
  assert.ok(Math.abs(ist - soll) <= toleranz, `${ist} statt ${soll} ±${toleranz} m`);
const welt = (o: Object3D) => o.getWorldPosition(new Vector3());
const laenge = (b: Object3D) => welt(b).distanceTo(welt(b.parent!));
const segmente = ['calf_l', 'foot_l', 'calf_r', 'foot_r', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'Head'];
const netze = (o: Object3D) => {
  const liste: SkinnedMesh[] = [];
  o.traverse(m => { if (m instanceof SkinnedMesh) liste.push(m); });
  return liste;
};

// Unabhängig von den Kontaktproben im Spiel jede Ecke beider verformter Stiefel prüfen.
function sohlen(m: SkinnedMesh, boden: number) {
  const tief = [Infinity, Infinity], p = new Vector3();
  const { position, skinIndex } = m.geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    const seite = Number(m.skeleton.bones[skinIndex.getX(i)].name.endsWith('_l'));
    m.getVertexPosition(i, p).applyMatrix4(m.matrixWorld);
    tief[seite] = Math.min(tief[seite], p.y - boden);
  }
  return tief;
}

function lauf(rigs: Vorlagen, arten: Art[], an: boolean, regent = false) {
  ort.search = adresse + (an ? '&gegnermass=1' : '');
  const probe = an && !regent;
  const { puppen } = platz.baueKampfzeichnung(arten, {}, rigs, regent);
  const { spielerin, gegner } = baueKampfwelt(0, 0, 0, arten);
  spielerin.y = feld.hoehe(0, 0);
  const kamera = new Vector3(0, spielerin.y, 0);
  const modelle = puppen.map((pu, j) => {
    const art = arten[j], vorlage = rigs[art], o = pu.leib;
    assert.ok(pu.fein && pu.rig?.waffe);
    assert.equal(!!pu.fein.sohle, probe);
    assert.equal(!!pu.fein.klingenprobe, klinge && j === 0 && art === 'wegelagerer');
    const original = netze(vorlage.scene), klon = netze(o);
    assert.equal(original.length, art === 'speermann' ? 13 : 14);
    assert.ok(original.every(m => m.skeleton.bones.every((b, i) => b === original[0].skeleton.bones[i])));
    const knochen = segmente.map(n => o.getObjectByName(n)!);
    const soll = segmente.map(n => laenge(vorlage.scene.getObjectByName(n)!));
    if (art !== 'speermann') {
      nah(soll[0] + soll[1], 0.887589);
      nah(soll[4], 0.128092);
    } else {
      nah(soll[0] + soll[1], 0.875965);
      nah(soll[4], 0.126555);
    }
    const schuhe = klon.find(m => m.name.endsWith('_Feet'))!;
    assert.ok(schuhe?.visible);
    if (probe) {
      // Der zweite Klon darf nur die Geometrie der Probe wiederverwenden.
      assert.equal(new Set(klon.map(m => m.skeleton)).size, 1);
      assert.ok(klon.every(m => !original.some(v => v.geometry === m.geometry)));
      // Jede Entquantisierung muss zur ursprünglichen Bindung aller Gelenke passen.
      // Testtoleranz für gepackte Matrizen: größte Komponentendifferenz im GLB unter 0,00001334.
      vorlage.scene.updateMatrixWorld(true);
      for (const m of original) {
        const neu = klon.find(n => n.name === m.name)!;
        m.skeleton.bones.forEach((b, i) => {
          const alt = b.matrixWorld.clone().multiply(m.skeleton.boneInverses[i]).multiply(m.bindMatrix);
          assert.ok(alt.elements.every((v, k) => Math.abs(v - neu.bindMatrix.elements[k]) < 0.000014), m.name);
        });
      }
      const vorher = knochen.map(laenge);
      menschlicheMasse(o, vorlage.wahl.koerper);
      assert.deepEqual(knochen.map(laenge), vorher);
      vorher.forEach((v, i) => nah(v, soll[i]));
    } else {
      // Bestandsfehler vor dem ersten Bild: Bindung des ersten Netzes statt Meter.
      const sk = original[0].skeleton;
      const bindung = (n: string) => new Vector3().setFromMatrixPosition(
        sk.boneInverses[sk.bones.findIndex(b => b.name === n)].clone().invert());
      nah(laenge(knochen[4]), bindung('pelvis').distanceTo(bindung('spine_01')));
    }
    return { knochen, soll, schuhe, clips: new Set<string>(), phasen: new Set<string>() };
  });
  assert.equal(modelle.length, 2);
  assert.notEqual(modelle[0].knochen[0], modelle[1].knochen[0]);
  assert.notEqual(modelle[0].schuhe.skeleton, modelle[1].schuhe.skeleton);
  let stand = 0, kontakt = 0;
  // Testsetzung in Regelschritten. Versetzte Angriffe lassen Platz zwei zunächst in der Hut.
  for (let i = 0; i < (probe ? 720 : 240); i++) {
    for (const [j, pu] of puppen.entries()) {
      const g = gegner[j], beginn = 240 + 60 * j;
      if (i === beginn) assert.ok(setzeSchlagAn(g));
      const { knochen, soll, schuhe, clips, phasen } = modelle[j];
      // Zusätzlich identische Bilder wie im Trefferstopp: keine fortgeschriebene Regelzeit.
      if (i === 180 || i === beginn + 24) {
        for (let n = 0; n < 30; n++) {
          platz.zeichnePuppe(pu, g, feld, feld.hoehe, 1000 + i * SCHRITT * 1000, 0, spielerin, kamera);
          if (probe) {
            pu.gruppe.updateMatrixWorld(true);
            knochen.forEach((b, k) => nah(laenge(b), soll[k]));
            nah(Math.min(...sohlen(schuhe, g.y)), 0, FIGUR.gang.sohle.toleranz);
          }
        }
      }
      platz.zeichnePuppe(pu, g, feld, feld.hoehe, 1000 + i * SCHRITT * 1000, SCHRITT, spielerin, kamera);
      pu.gruppe.updateMatrixWorld(true);
      const clip = pu.rig!.aktiv!.getClip().name;
      clips.add(clip); phasen.add(g.phase);
      const hoehe = welt(knochen.at(-1)!).y - welt(knochen[1]).y;
      if (i < beginn) assert.ok(clip.endsWith('_Stand'));
      if (probe) {
        knochen.forEach((b, k) => nah(laenge(b), soll[k]));
        assert.ok(hoehe > 0 && hoehe < g.werte.hoehe);
        const y = sohlen(schuhe, g.y);
        kontakt = Math.max(kontakt, Math.abs(Math.min(...y)));
        if (i < beginn || i === 719) stand = Math.max(stand, ...y.map(Math.abs));
      } else if (pu.art === 'wegelagerer') {
        assert.ok(hoehe > 22);
        // Abstand pelvis → spine_01 beider Plätze in .cache/belege/mass17/0-takt0.json.
        nah(laenge(knochen[4]), 2.054717759853);
      }
      schrittKaempfer(g, SCHRITT);
    }
  }
  if (!probe) return;
  for (const [j, m] of modelle.entries()) {
    assert.deepEqual([...m.phasen], ['bereit', 'vorlauf', 'aktiv', 'erholung']);
    assert.equal(gegner[j].phase, 'bereit');
    for (const name of { wegelagerer: ['Gegner_Hieb_B', 'Gegner_Hieb_A'], axtmann: ['Axt_Schwer'], speermann: ['Speer_Stoss'] }[arten[j]]) {
      assert.ok(m.clips.has(name), name);
    }
  }
  console.log(arten.join(' + '), 'größter Bodenfehler in m', { stand, kontakt });
  nah(stand, 0, FIGUR.gang.sohle.toleranz);
  nah(kontakt, 0, FIGUR.gang.sohle.toleranz);
}

function kontrollfaelle() {
  nah(SCHRITT, 1 / 120);
  // Testsetzung in m, Achse (3, 5..6, -2), Radius 0,4 m. Nächster Punkt
  // mitten auf der Strecke, an der oberen Kappe und am unteren Streckenende.
  const spalt = (a: Vector3, b: Vector3) => achsabstand(a, b, 3, -2, 5, 6) - 0.4;
  for (const d of [0, 0.4, 1]) nah(spalt(new Vector3(2, 5.5, d - 2), new Vector3(4, 5.5, d - 2)), d - 0.4);
  nah(spalt(new Vector3(2, 6.3, -1.6), new Vector3(4, 6.3, -1.6)), 0.1);
  nah(spalt(new Vector3(3, 4, -2), new Vector3(3, 3, -2)), 0.6);
  nah(spalt(new Vector3(3, 4, -2), new Vector3(3, 7, -2)), -0.4);
  const { spielerin: s, gegner: [g] } = baueKampfwelt(0, 0, 0, paar);
  assert.equal(s.werte.radius, SPIELERIN.radius);
  g.x = 0;
  for (const delta of [-0.01, 0.01]) {
    g.z = -(g.schlag.reichweite + s.werte.radius + delta);
    g.blick = blickAuf(g.x, g.z, s.x, s.z);
    nah(randAbstand(g, s), g.schlag.reichweite + delta);
    assert.equal(imBogen(g, s), delta < 0);
    g.blick += Math.PI;
    assert.equal(imBogen(g, s), false);
  }
}

// Diagnose der Baukette, keine zusätzliche Bewegung. Gleiche Ruhelagen
// wie tools/clipnachbau.py und identische Auswertung der drei Spielrigs.
async function uebertragung(rigs: Vorlagen, serien: Bild[][][]) {
  type Pose = { koerper: number[]; fuss_l: number[]; hand: number[] };
  type Vorlage = { name: string; quelle: string; schluessel: [number, Pose | 'stand'][] };
  const { hiebe }: { hiebe: Vorlage[] } = JSON.parse(readFileSync(new URL('../tools/videoclips.json', import.meta.url), 'utf8'));
  const alt = (await glb('/figuren/wanderin.glb')).scene;
  const basis = (await glb('/figuren/held/w-waldlaeufer.glb')).scene;
  const faktor = welt(basis.getObjectByName('pelvis')!).y / welt(alt.getObjectByName('Body')!).y;
  assert.ok(Number.isFinite(faktor) && faktor > 0);
  const original = new AnimationMixer(basis);
  const { puppen } = platz.baueKampfzeichnung(paar, {}, rigs, false);
  for (const [j, pu] of puppen.entries()) {
    const name = j ? 'Gegner_Hieb_A' : 'Gegner_Hieb_B';
    const vorlage = hiebe.find(h => h.name === name)!;
    assert.ok(vorlage.quelle.includes('keine Aufnahme'));
    // tools/waffenclips.py: koerper[0], fuss_l[0], hand[1] sind vorwärts.
    // VORAUS ist zwischen Bild 4 und 23 voll wirksam. Becken +1 Bild,
    // Fuß +1,5, Hand +0. Nur die beiden ganzzahligen Beckenmarken
    // und Handziele sind unmittelbar mit dem Clip vergleichbar.
    const schluessel = (bild: number) => {
      const pose = vorlage.schluessel.find(([nr]) => nr === bild)?.[1];
      assert.ok(pose && pose !== 'stand' && pose.koerper && pose.fuss_l && pose.hand);
      return { becken: pose.koerper[0], fuss: pose.fuss_l[0], hand: pose.hand[1] };
    };
    const start = schluessel(6), ende = schluessel(9);
    nah(ende.becken - start.becken, .37);
    nah(ende.fuss - start.fuss, .36);
    const rig = pu.rig!, aktion = rig.aktion(name)!;
    assert.ok(aktion && rig.waffe?.obj.userData.griff && rig.gleite && rig.loese);
    const halter = rig.waffe!.obj, { stuecke } = gatterblatt(halter);
    const quelle = original.clipAction(aktion.getClip()).play();
    aktion.play();
    const messen = (obj: Object3D) => {
      const vor = (n: string) => -welt(obj.getObjectByName(n)!).z;
      return { becken: vor('pelvis'), fuss: vor('foot_l'), hand: vor('hand_r') };
    };
    const marke = j ? marken.clips.Klinge_Hieb_A : marken.clips.Klinge_Hieb_B;
    const treffer = serien.map(folge => folge[j].find(b => b.ereignis)!);
    assert.ok(treffer.every(b => b.clip === name));
    const bilder = new Set([4, 5, 6, marke.kontakt, 8, 9, 12, ...treffer.map(b => b.clipbild)]);
    const werte = [...bilder].sort((a, b) => a - b).map(bild => {
      rig.loese!();
      quelle.time = aktion.time = bild / marken.bildrate;
      original.update(0); rig.mixer.update(0); rig.gleite!();
      pu.gruppe.updateMatrixWorld(true);
      const vor = (p: Vector3) => -p.clone().applyMatrix4(halter.matrixWorld).z;
      return { bild, clip: messen(basis), bauer: messen(pu.leib),
        schneideM: Math.max(...stuecke.map(l => Math.max(vor(l.start), vor(l.end)))) };
    });
    const bei = (bild: number) => werte.find(w => w.bild === bild)!;
    const weg = (art: 'clip' | 'bauer') => ({
      becken5bis8M: bei(8)[art].becken - bei(5)[art].becken,
      hand6bis9M: bei(9)[art].hand - bei(6)[art].hand,
      fuss4bis8M: bei(8)[art].fuss - bei(4)[art].fuss,
    });
    const beckenSollM = (ende.becken - start.becken) * faktor;
    // Beim Nachhieb liegt der tatsächliche Treffertakt hinter der Marke.
    // Vergleich in Blickrichtung relativ zum Regelort, ohne den Gruppenweg.
    const amTreffer = treffer.map(b => {
      const roh = bei(b.clipbild);
      return { angreifer: b.angreifer, bild: b.clipbild, spaltM: b.spalt,
        beckenDifferenzM: b.becken - roh.bauer.becken, handDifferenzM: b.hand - roh.bauer.hand,
        fussDifferenzM: b.fuss - roh.bauer.fuss, schneideDifferenzM: b.schneide - roh.schneideM,
        restSelbstBeiVollemBeckenwegM: b.spalt - beckenSollM };
    });
    console.log(JSON.stringify({ uebertragung: name, faktor, schluessel6: start, schluessel9: ende, amTreffer,
      beckenSollM, handZielwegM: (ende.hand - start.hand) * faktor, clip: weg('clip'), bauer: weg('bauer'),
      differenzBeckenClipZumSollM: weg('clip').becken5bis8M - beckenSollM,
      differenzBeckenBauerZumClipM: weg('bauer').becken5bis8M - weg('clip').becken5bis8M, werte }));
    quelle.stop(); aktion.stop();
  }
}

function messpunkte(pu: ReturnType<typeof platz.baueKampfzeichnung>['puppen'][number], j: number) {
  assert.ok(pu.fein?.sohle && pu.rig?.waffe);
  assert.equal(!!pu.fein.klingenprobe, j === 0);
  const halter = pu.rig.waffe.obj, hand = pu.leib.getObjectByName('hand_r')!;
  assert.equal(halter.parent, hand);
  assert.equal(halter.userData.griff, true);
  const { kante: rand, stuecke, stahl } = gatterblatt(halter);
  const schuhe = netze(pu.leib).find(m => m.name.endsWith('_Feet'))!;
  const wirbel = pu.leib.getObjectByName('spine_01')!;
  const griff = griffe.griffe['m-bauer+mass'].gatterblatt.r;
  const ballen = ['ball_l', 'ball_r'].map(name => pu.leib.getObjectByName(name)!);
  return (g: Kaempfer, s: Kaempfer, ereignis?: Treffer) => {
    const clip = pu.rig!.aktiv!.getClip().name;
    assert.equal(clip, g.schwung === 1 ? 'Gegner_Hieb_B' : 'Gegner_Hieb_A');
    assert.equal(g.schlagLinie, g.schwung === 1 ? 'rechts' : 'links');
    const clipbild = pu.rig!.aktiv!.time * marken.bildrate;
    if (g.phase === 'aktiv') {
      const m = marken.clips[g.schwung === 1 ? 'Klinge_Hieb_B' : 'Klinge_Hieb_A'];
      const bis = m.kontakt + Math.min(m.durchzug - m.scheitel, (m.kette - m.kontakt) * 0.75);
      nah(clipbild, m.kontakt + (bis - m.kontakt) * g.zeit / g.schlag.aktiv);
    }
    nah(laenge(wirbel), 0.128092);
    assert.ok(halter.visible && !pu.rig!.waffe!.liegt);
    const inWelt = (p: Vector3) => p.clone().applyMatrix4(halter.matrixWorld);
    const kante = rand.map(inWelt);
    const r = s.werte.radius;
    const weltlinien = stuecke.map(l => new Line3(inWelt(l.start), inWelt(l.end)));
    const abstand = (a: Vector3, b: Vector3) => achsabstand(a, b, s.x, s.z, s.y + r, s.y + s.werte.hoehe - r) - r;
    const spalt = Math.min(...weltlinien.map(l => abstand(l.start, l.end)));
    // Frühere Ringverbindungen aus gegner19-leitung.log am identischen Bild.
    let ringSpalt = Infinity;
    for (let i = 1; i < kante.length; i++) ringSpalt = Math.min(ringSpalt, abstand(kante[i - 1], kante[i]));
    // Untergrenze für den Griffversatz: alle von Halt.stelle interpolierbaren
    // Handtellerorte gegen die Griffachse innerhalb der Schalen (klinge_c).
    const ort = (v: number[]) => halter.worldToLocal(new Vector3().fromArray(v).applyMatrix4(hand.matrixWorld));
    const versatz = achsabstand(ort(griff.quer.ort), ort(griff.ort), 0, 0, -0.065, 0.127);
    const mass = halter.getWorldScale(new Vector3()).y;
    nah(mass, WAFFE_AN_HELD_HAND.massstab, 0.00001);
    const axial = kante[0].distanceTo(new Vector3(rand[0].x, rand.at(-1)!.y, 0).applyMatrix4(halter.matrixWorld));
    nah(axial, 0.660 * mass, 0.0005);
    const achse = new Vector3(0, 1, 0).transformDirection(halter.matrixWorld);
    const direkt = (p: Vector3) => p.clone().applyMatrix4(stahl.netz.matrixWorld).sub(welt(halter)).dot(achse);
    const spitze = direkt(stahl.spitze), gesamt = direkt(stahl.ende) - spitze;
    nah(spitze, -0.765 * mass, 0.0005);
    nah(gesamt, 0.9 * mass, 0.001);
    const mitte = Math.hypot(g.x - s.x, g.z - s.z), zielrand = randAbstand(g, s);
    nah(zielrand, mitte - r);
    if (ereignis) {
      assert.equal(ereignis.von, g.id);
      assert.equal(ereignis.auf, s.id);
      assert.ok(imBogen(g, s) && g.phase === 'aktiv');
    }
    // Zielraum wie die Gruppe der Spielfigur, vorwärts ist dort -Z.
    const ursprung = new Vector3(s.x, s.y, s.z), oben = new Vector3(0, 1, 0);
    const zuZiel = (p: Vector3) => p.sub(ursprung).applyAxisAngle(oben, -s.blick);
    const strecken = g.phase === 'aktiv' ? weltlinien.map(l => new Line3(zuZiel(l.start.clone()), zuZiel(l.end.clone()))) : [];
    const pose = s.phase === 'block' ? DECKUNGSCLIP[deckungsart(s, [g])] : WAFFEN.klinge.haltung;
    const [fx, fz] = vorwaerts(g.blick);
    const vorn = (p: Vector3) => (p.x - g.x) * fx + (p.z - g.z) * fz;
    return { weltlinien, radius: g.werte.radius, vorlauf: g.schlag.vorlauf,
      becken: vorn(welt(pu.leib.getObjectByName('pelvis')!)), hand: vorn(welt(hand)),
      fuss: vorn(welt(pu.leib.getObjectByName('foot_l')!)),
      clip, clipbild, phase: g.phase, zeit: g.zeit, ereignis, spalt, ringSpalt, griff: versatz * mass, blatt: axial,
      mitte, zielrand, strecken, pose, gesamt, angreifer: g.id, ziel: s.id,
      reichweite: g.schlag.reichweite, imBogen: imBogen(g, s), zielphase: s.phase, unverwundbar: unverwundbar(s),
      vor: Math.max(...kante.map(vorn)), schneide: Math.max(...weltlinien.map(l => Math.max(vorn(l.start), vorn(l.end)))),
      fenster: g.schlag.aktiv, rolle: s.phase === 'rolle',
      sohlen: sohlen(schuhe, g.y), ballen: ballen.map(b => welt(b).setY(0)), x: g.x, z: g.z };
  };
}

type Bild = ReturnType<ReturnType<typeof messpunkte>> & { takt: number };
type Abwehr = 'Stand' | 'Block' | 'Rolle B' | 'Rolle A' | 'Annäherung' | 'Reichweitenprobe';
type Zieltest = Awaited<ReturnType<typeof import('./schneidenziel.js').pruefziele>>;
type Versuch = { ziel: Zieltest; gehen: number; reichweite: number };

function bericht(bilder: Bild[], platz: number, abwehr: Abwehr, wand: boolean, versuch: Versuch) {
  const aktiv = bilder.filter(b => b.phase === 'aktiv'), entscheid = bilder.find(b => b.ereignis);
  assert.ok(aktiv.length && bilder.some(b => b.phase === 'erholung'));
  assert.ok(bilder.filter(b => b.ereignis).length <= 1);
  const bezug = entscheid ?? aktiv[0], e = entscheid?.ereignis;
  const ms = (b: Bild) => (b.takt - bezug.takt) * SCHRITT * 1000;
  const kontakt = bilder.find(b => b.spalt <= 0);
  const minimum = (reihe: Bild[]) => reihe.reduce((a, b) => a.spalt <= b.spalt ? a : b);
  const naechstes = minimum(bilder), imFenster = minimum(aktiv);
  const beiRolle = aktiv.filter(b => b.rolle);
  let stoppbilder = 0;
  for (let i = 1; i < aktiv.length; i++) {
    const dt = aktiv[i].zeit - aktiv[i - 1].zeit;
    if (dt) nah(dt, SCHRITT);
    else {
      stoppbilder++;
      nah(aktiv[i].clipbild, aktiv[i - 1].clipbild);
    }
  }
  assert.equal(stoppbilder, e && e.schaden > 0 ? Math.ceil(TREFFERSTOPP / SCHRITT) : 0);
  // Eine Standfigur wäre kein Beleg für den Körper in der Rolle. Auch bei
  // Schaden bleibt die Hut ein separat ausgewiesener starrer Vergleich.
  const vergleiche = !beiRolle.length && !abwehr.startsWith('Rolle');
  const schnitt = (teil: 'leib' | 'stahl') => {
    for (const b of aktiv) for (const { start, end } of b.strecken) {
      const ort = versuch.ziel(b.pose, start, end, teil);
      if (ort) return { ...ort, ms: ms(b), takt: b.takt, clipbild: b.clipbild,
        zielrandM: b.zielrand, spaltM: b.spalt, segmentM: [start.toArray(), end.toArray()] };
    }
    return null;
  };
  const leib = vergleiche ? schnitt('leib') : undefined;
  const stahl = vergleiche ? schnitt('stahl') : undefined;
  const ersterAktivkontakt = aktiv.find(b => b.spalt <= 0);
  const weg = Math.hypot(bilder[0].x - bilder.at(-1)!.x, bilder[0].z - bilder.at(-1)!.z);
  if (wand) nah(weg, 0);
  else assert.ok(weg > 0);
  if (abwehr === (bezug.clip === 'Gegner_Hieb_B' ? 'Rolle B' : 'Rolle A')) {
    assert.ok(aktiv[0].rolle && aktiv[0].unverwundbar && (!e || e.ausgewichen));
  }
  const ausgang = !e ? 'vorbei' : e.ausgewichen ? 'ausgewichen' : e.geblockt ? 'geblockt' : 'Treffer';
  console.log(JSON.stringify({ platz, abwehr, wand, clip: bezug.clip, ausgang, wegM: weg,
    angreifer: bezug.angreifer, ziel: bezug.ziel, zielphase: bezug.zielphase,
    reihe: versuch.gehen ? 'Annäherung' : abwehr === 'Reichweitenprobe' ? abwehr : 'Bestand',
    schritteSpielerin: versuch.gehen, annaeherungM: versuch.gehen * SCHRITT * GEHEN,
    reichweiteM: bezug.reichweite, haltSollM: versuch.reichweite * GEGNER_KI.abstand,
    beginnRandM: bilder[0].zielrand, mitteM: bezug.mitte, imBogen: bezug.imBogen, unverwundbar: bezug.unverwundbar,
    rollbilderAktiv: beiRolle.length, stoppbilder, regelzeitAktivMs: bezug.zeit * 1000,
    aktivbilder: aktiv.map(b => [b.takt, b.zeit * 1000, b.clipbild, b.zielrand, b.spalt]),
    minimumAktivRingM: Math.min(...aktiv.map(b => b.ringSpalt)),
    abweichungRingMaxM: Math.max(...bilder.map(b => Math.abs(b.ringSpalt - b.spalt))),
    reichweiteSchneideVornMaxM: Math.max(...aktiv.map(b => b.vor)), gesamtAxialM: bezug.gesamt,
    vergleichspose: vergleiche ? bezug.pose : null, leib, stahl,
    ersterAktivkontaktMs: ersterAktivkontakt ? ms(ersterAktivkontakt) : null,
    bezug: e ? 'Regelereignis' : 'Aktivbeginn', ereignisMs: entscheid ? entscheid.takt * SCHRITT * 1000 : null,
    fensterRegelMs: bezug.fenster * 1000, erstesAktivbildMs: ms(aktiv[0]), letztesAktivbildMs: ms(aktiv.at(-1)!),
    zielrandM: bezug.zielrand, spaltM: bezug.spalt, minimumAktivM: imFenster.spalt, minimumAktivMs: ms(imFenster),
    minimumM: naechstes.spalt, minimumMs: ms(naechstes), ersterKontaktMs: kontakt ? ms(kontakt) : null,
    blattAxialM: bezug.blatt, griffUntergrenzeMaxM: Math.max(...bilder.map(b => b.griff)),
    sohlenM: bezug.sohlen, standFehlerMaxM: Math.max(...bilder.map(b => Math.abs(Math.min(...b.sohlen)))),
    ballenWegAktivM: [0, 1].map(i => Math.max(...aktiv.map(b => b.ballen[i].distanceTo(aktiv[0].ballen[i])))),
  }, (_, v) => typeof v === 'number' ? Number(v.toFixed(5)) : v));
  if (abwehr === 'Block') assert.ok(e?.geblockt && !e.pariert);
  if (abwehr === 'Stand' && platz === 1) {
    if (wand && bezug.clip === 'Gegner_Hieb_A') assert.equal(e, undefined);
    else assert.ok(e && e.schaden > 0);
  }
  return { platz, clip: bezug.clip, wand, leib, stahl, kapsel: !!ersterAktivkontakt, beginn: bilder[0].zielrand,
    schritteSpielerin: versuch.gehen, annaeherungM: versuch.gehen * SCHRITT * GEHEN,
    spalt: imFenster.spalt, ausgang, distanz: bezug.zielrand };
}

async function pruefeSchneide(rigs: Vorlagen, abwehr: Abwehr, wand: boolean, versuch: Versuch) {
  const { mitFestenKoerpern, mitFolgeAnsage, mitParadeLohn, ZEICHEN, KAMPFBILD } = await import('../src/kampf/kampfbild.js');
  const { GEGNERBILD } = await import('../src/figur/gegnerwerte.js');
  assert.ok(platz.GEGNERWAFFEN[0].endsWith('/gatterblatt-0.glb'));
  const { puppen } = platz.baueKampfzeichnung(paar, {}, rigs, false);
  const w = baueKampfwelt(0, 0, 0, paar), { spielerin: s, gegner } = w;
  // Beide Startorte aus mass18/0-takt0.json. Die Standbilder liefern kein Höhenfeld für den Anlauf.
  assert.deepEqual(gegner.map(g => [g.x, g.z]), [[-2.5, -9], [3, -10.5]]);
  assert.deepEqual([s.id, ...gegner.map(g => g.id)], ['spielerin', 'wegelagerer-1', 'wegelagerer-2']);
  assert.ok(KAMPFBILD && ZEICHEN);
  for (const g of gegner) {
    const werte = versuch.reichweite === WEGELAGERER.schlag.reichweite ? g.werte : mitReichweite(versuch.reichweite);
    g.werte = mitParadeLohn(mitFolgeAnsage(werte), GEGNERBILD.zeichen.paradeOffen);
  }
  mitFestenKoerpern(w);
  w.richtung = true;
  w.marke = neueMarke();
  s.ausdauerFremd = true;
  ruesteAus(s, 'klinge');
  for (const k of [s, ...gegner]) k.y = feld.hoehe(k.x, k.z);
  const kamera = new Vector3(s.x, s.y, s.z), lesen = puppen.map(messpunkte);
  const ziele: Zielbild[] = [];
  const serien = puppen.map((): Bild[][] => [[], []]);
  // Vor dem ersten Tastendruck zeichnet der Platz, ohne simuliere aufzurufen.
  for (const [j, pu] of puppen.entries()) {
    platz.zeichnePuppe(pu, gegner[j], feld, feld.hoehe, 1000, SCHRITT, s, kamera);
    assert.equal(gegner[j].schwung, 0);
  }
  const { kampfdruck, neueKampfabsicht } = await import('../src/kampf/kampfeingabe.js');
  const absicht = neueKampfabsicht();
  kampfdruck(absicht, 'ArrowRight', false, false);
  assert.equal(absicht.linie, 'rechts');
  s.linie = absicht.linie;
  const gegangen = new Map(gegner.map(g => [g, 0]));
  // Testhindernis nur am Angreifer. Der Anlauf, die Rolle und der Rückstoß bleiben frei.
  const sperre = (x: number, z: number): [number, number] => {
    const g = gegner.find(k => (k.phase === 'vorlauf' || k.phase === 'aktiv') && Math.hypot(k.x - x, k.z - z) < k.werte.radius);
    return g ? [g.x, g.z] : [x, z];
  };
  // Ein Bild je Regelschritt. Trefferstopps zählen zur Zeit und werden ebenfalls gezeichnet.
  let takt = 0;
  for (; takt < 15 / SCHRITT; takt++) {
    const g = gegner.find(k => k.phase === 'vorlauf');
    if (g) {
      s.blick = blickAuf(s.x, s.z, g.x, g.z);
      // Gerade Annäherung im ersten Vorlauf wie die externe Ortsübergabe
      // von Spieler an Kampfplatz. Kein Versetzen von Waffe oder Ziel im Bild.
      const n = gegangen.get(g)!;
      if (g.schwung === 1 && n < versuch.gehen) {
        assert.equal(s.phase, 'bereit');
        const [fx, fz] = vorwaerts(s.blick);
        s.x += fx * GEHEN * SCHRITT;
        s.z += fz * GEHEN * SCHRITT;
        gegangen.set(g, n + 1);
      }
      if (abwehr === 'Block') {
        s.linie = g.schlagLinie;
        if (s.phase !== 'block') assert.ok(setzeBlockAn(s));
      }
      // Testeingabe 100 ms vor dem Fenster, getrennt für Erst- und Nachhieb.
      if (abwehr === (g.schwung === 1 ? 'Rolle B' : 'Rolle A') &&
          g.schlag.vorlauf - g.zeit <= 0.1 + 1e-9 && s.phase !== 'rolle') {
        rolleImGriff(w, ...rollrichtung(s.blick, 0, 1));
        assert.equal(s.puffer?.art, 'rolle');
      }
    }
    s.ausdauer = ausdauerSchritt(s.ausdauer, SCHRITT);
    const ereignisse = simuliere(w, SCHRITT, wand ? sperre : undefined);
    if (kontaktzeit) {
      const e = ereignisse.find(t => t.auf === s.id && t.schaden > 0);
      const von = e && gegner.find(k => k.id === e.von);
      ziele.push({ x: s.x, y: s.y, z: s.z, blick: s.blick, phase: s.phase,
        von: von && e ? { x: von.x, z: von.z, schaden: e.schaden } : undefined });
    }
    for (const [j, pu] of puppen.entries()) {
      const k = gegner[j];
      platz.zeichnePuppe(pu, k, feld, feld.hoehe, 1000 + (takt + 1) * SCHRITT * 1000, SCHRITT, s, kamera);
      pu.gruppe.updateMatrixWorld(true);
      if (k.phase === 'bereit') continue;
      assert.equal(k.schlag.reichweite, versuch.reichweite);
      assert.ok(k.schwung === 1 || k.schwung === 2);
      const bild = lesen[j](k, s, ereignisse.find(e => e.von === k.id && e.auf === s.id));
      assert.ok(Number.isFinite(bild.spalt + bild.ringSpalt + bild.griff + bild.blatt + Math.min(...bild.sohlen)));
      serien[j][k.schwung - 1].push({ ...bild, takt: takt + 1 });
    }
    if (gegner.every(k => k.schwung === 2 && k.phase === 'bereit')) break;
  }
  assert.ok(takt < 15 / SCHRITT, 'Beide Ketten müssen vollständig sein');
  for (const n of gegangen.values()) assert.equal(n, versuch.gehen);
  if (kontaktzeit) {
    const { untersuche } = await import('./kontaktzeit.js');
    assert.equal(ziele.filter(z => z.von).length, 4);
    if (abwehr === 'Stand') await uebertragung(rigs, serien);
    for (const bilder of serien.flat()) await untersuche(bilder, ziele, clips, achsabstand);
  }
  return serien.flatMap((folge, i) => folge.map(b => bericht(b, i + 1, abwehr, wand, versuch)));
}

// Ausschließlich für lokale Kampfwelt und Bot. Keine geteilten Schlagobjekte
// überschreiben. Die KI berechnet aus dem ersten Hieb auch ihren Halteabstand.
function mitReichweite(reichweite: number) {
  return { ...WEGELAGERER, schlag: { ...WEGELAGERER.schlag, reichweite },
    kette: WEGELAGERER.kette?.map(s => ({ ...s, reichweite })) };
}

async function botvergleich(reichweiten: number[]) {
  const { kampf, PROFILE } = await import('../tools/kampfbot.js');
  const { GEGNERBILD } = await import('../src/figur/gegnerwerte.js');
  const vorher = JSON.stringify(WEGELAGERER);
  // Testumfang 20 gepaarte Saaten je Profil. Wie messe() ab 1000, keine
  // Balancefreigabe. Ergebnis.treffer zählt die Angriffe der Spielerin!
  const anzahl = 20;
  for (const profil of PROFILE) {
    let basis: number | undefined;
    for (const reichweite of new Set(reichweiten)) {
      let siege = 0, schaden = 0, geblockt = 0, pariert = 0;
      const einschlaege = [[0, 0], [0, 0]];
      for (let i = 0; i < anzahl; i++) {
        const paarBot = [mitReichweite(reichweite), mitReichweite(reichweite)];
        const e = kampf(paarBot, 'klinge', profil, 1000 + i, undefined, 1, undefined, undefined, {
          feste: true, folgeAnsage: true, paradeOffen: GEGNERBILD.zeichen.paradeOffen,
          ereignis: t => {
            if (t.art !== 'einschlag' || t.schaden <= 0) return;
            assert.ok(t.von === 'g0' || t.von === 'g1');
            einschlaege[t.von === 'g0' ? 0 : 1][Number(t.kette)]++;
          },
        });
        siege += Number(e.sieg); schaden += e.erlitten; geblockt += e.blocks; pariert += e.paraden;
      }
      const treffer = einschlaege.flat().reduce((a, b) => a + b, 0);
      basis ??= treffer;
      console.log(JSON.stringify({ bot: profil.name, anzahl, reichweite, haltM: reichweite * GEGNER_KI.abstand,
        gegnerTrefferJePlatzErstUndFolge: einschlaege, treffer, differenzZumBestand: treffer - basis,
        siegeSpielerin: siege, schadenSpielerinProKampf: schaden / anzahl, geblockt, pariert }));
    }
  }
  assert.equal(JSON.stringify(WEGELAGERER), vorher);
}

async function distanzreihe(rigs: Vorlagen) {
  kontrollfaelle();
  const { pruefziele } = await import('./schneidenziel.js');
  const ziel = await pruefziele(clips);
  const reichweite = WEGELAGERER.schlag.reichweite;
  const bestand: ReturnType<typeof bericht>[] = [];
  for (const abwehr of ['Stand', 'Block', 'Rolle B', 'Rolle A'] as const) {
    for (const wand of [false, true]) {
      const reihe = await pruefeSchneide(rigs, abwehr, wand, { ziel, gehen: 0, reichweite });
      if (abwehr === 'Stand') bestand.push(...reihe);
    }
  }
  const grenzen: number[] = [];
  const fehlt: string[] = [];
  for (const wand of [false, true]) {
    const stand = bestand.filter(b => b.wand === wand);
    const reihen = [...stand];
    // Testabstand je sechs Gehtakte, am Ende bis an die festen Körper.
    // Ohne Wand Platz für den ganzen Vorschritt lassen. Kein Durchschieben.
    const schritt = wand ? 0 : WEGELAGERER.schlag.schritt!;
    const bis = Math.floor((reichweite * GEGNER_KI.abstand - WEGELAGERER.radius - schritt) / (GEHEN * SCHRITT));
    const gelaufen = new Set<number>();
    const lauf = async (gehen: number) => {
      if (gelaufen.has(gehen)) return;
      gelaufen.add(gehen);
      reihen.push(...await pruefeSchneide(rigs, 'Annäherung', wand, { ziel, gehen, reichweite }));
    };
    const kontakte = (b: typeof stand[number]) => reihen.filter(z => z.platz === b.platz && z.clip === b.clip && z.leib);
    for (let n = 6; n < bis; n += 6) await lauf(n);
    await lauf(bis);
    // Bei schmalen Kontaktbereichen auch die Zwischenschritte prüfen.
    for (let n = 1; n < bis && stand.some(b => !kontakte(b).length); n++) await lauf(n);
    for (const b of stand) {
      const fern = kontakte(b).sort((a, z) => z.leib!.zielrandM - a.leib!.zielrandM)[0];
      console.log(JSON.stringify({ distanzreihe: b.clip, platz: b.platz, wand, stand: b, fernsterNachweis: fern ?? null }));
      if (!fern) fehlt.push([b.platz, b.clip, wand ? 'Wand' : 'frei'].join(' '));
      if (!wand && fern) grenzen.push(fern.leib!.zielrandM);
    }
  }
  // Die Grenzwerte sind Stichproben am sichtbaren Vergleichskörper.
  // Neue vollständige Abläufe prüfen, da sich KI-Halt und Rückstoß auswirken.
  const frei = bestand.filter(b => !b.wand);
  if (frei.every(b => b.ausgang === 'Treffer' && b.spalt > 0 && !b.leib) && grenzen.length === frei.length) {
    const varianten = [reichweite, Math.min(...grenzen), Math.max(...grenzen)];
    for (const wert of new Set(varianten.slice(1))) {
      assert.ok(wert > 0 && wert < reichweite);
      await pruefeSchneide(rigs, 'Reichweitenprobe', false, { ziel, gehen: 0, reichweite: wert });
    }
    await botvergleich(varianten);
  }
  assert.deepEqual(fehlt, [], 'Kein Dreieckskontakt am Vergleichskörper in der Distanzreihe');
}

if (!klinge) {
  lauf(await vorlagen(), paar, false);
  lauf(await vorlagen(), ['axtmann', 'speermann'], false);
  lauf(await vorlagen(), paar, true, true);
}
const rigs = await vorlagen();
if (kontaktzeit) {
  kontrollfaelle();
  const { pruefeDurchgang } = await import('./schneidenspur.js');
  pruefeDurchgang();
  const { pruefeKapseldurchgang } = await import('./kontaktzeit.js');
  pruefeKapseldurchgang(achsabstand);
  const { pruefziele } = await import('./schneidenziel.js');
  const ziel = await pruefziele(clips);
  // Exakte Bot-Zeilen aus .cache/belege/gegner20-leitung.log, keine
  // gerundeten Reichweiten aus den Einzelbildern und keine neue Suche.
  const bestand = WEGELAGERER.schlag.reichweite;
  for (const [reichweite, takte] of [
    [bestand, [null, null, null, null]],
    [0.6435271317829457, [395, 496, 897, 999]],
    [1.0974242424242422, [387, 488, 891, 991]],
  ] as const) {
    const reihe = await pruefeSchneide(rigs, reichweite === bestand ? 'Stand' : 'Reichweitenprobe',
      false, { ziel, gehen: 0, reichweite });
    assert.deepEqual(reihe.map(b => b.ausgang), Array(4).fill('Treffer'));
    assert.deepEqual(reihe.map(b => b.leib?.takt ?? null), takte);
  }
  assert.equal(WEGELAGERER.schlag.reichweite, bestand);
} else if (schneide) {
  await distanzreihe(rigs);
} else {
  lauf(rigs, paar, true);
  lauf(rigs, ['axtmann', 'speermann'], true);
  lauf(rigs, paar, true); // erneuter Aufbau aus demselben Cache
  lauf(await vorlagen(), paar, true); // frisches GLB
}
