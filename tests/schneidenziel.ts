/** D1241 · Starre Vergleichsposen für --schneide und zeitgerechter
 * Stand mit Trefferantwort für --kontaktzeit. Keine Eingabesteuerung. */
import assert from 'node:assert/strict';
import { AnimationMixer, Box3, Group, LoopOnce, Mesh, Ray, SkinnedMesh, Vector3, type AnimationClip } from 'three';
import { STANDARD_HELD, bereiteSkelett, gestaltPfad } from '../src/spieler/held.js';
import { haltungFuer, MIT_MASS } from '../src/spieler/koerpermass.js';
import { DECKUNGSCLIP } from '../src/spieler/videoclips.js';
import { baueGriff, griffgestalt } from '../src/kampf/griff.js';
import { haengeAnHand } from '../src/kampf/waffenhand.js';
import { bereiteFein, feinePfad } from '../src/kampf/waffenfein.js';
import { RIG_MENSCH } from '../src/figur/ebenen.js';
import { Koerperfein, messeGang, PosenTraegheit, sammleKnochen } from '../src/figur/laufzeit.js';
import { trefferClipName, uebergangsDauer, type Bewegungsart } from '../src/figur/kette.js';
import { FIGUR } from '../src/figur/werte.js';
import { wegVomAngreifer } from '../src/kampf/gewicht.js';
import { baueSohlenkontakt } from '../src/spieler/sohlenkontakt.js';
import { AUFNAHMEN_HELD, ersterZyklus } from '../src/spieler/aufnahmen.js';
import { RENNEN } from '../src/spieler/tempo.js';
import { SCHRITT, SPIELERIN, WAFFEN } from '../src/kampf/echtzeit.js';
import { lade } from './tierlader.js';

export type Flaeche = { a: Vector3; b: Vector3; c: Vector3; netz: string; dreieck: number };
type Baum = { raum: Box3 } & ({ links: Baum; rechts: Baum } | { flaechen: Flaeche[] });

// Nur Beschleunigung der Suche. Eine Box allein ist nie ein Kontakt.
function teile(flaechen: Flaeche[]): Baum {
  assert.ok(flaechen.length);
  const raum = new Box3();
  for (const f of flaechen) raum.expandByPoint(f.a).expandByPoint(f.b).expandByPoint(f.c);
  if (flaechen.length <= 16) return { raum, flaechen };
  const { x, y, z } = raum.getSize(new Vector3());
  const achse = x >= Math.max(y, z) ? 'x' : y >= z ? 'y' : 'z';
  flaechen.sort((a, b) => a.a[achse] - b.a[achse]);
  const m = Math.floor(flaechen.length / 2);
  return { raum, links: teile(flaechen.slice(0, m)), rechts: teile(flaechen.slice(m)) };
}

function suche(baum: Baum, strahl: Ray, laenge: number): { netz: string; dreieck: number; punkt: number[] } | null {
  if (!strahl.intersectsBox(baum.raum)) return null;
  if ('links' in baum) return suche(baum.links, strahl, laenge) ?? suche(baum.rechts, strahl, laenge);
  const p = new Vector3();
  for (const f of baum.flaechen) {
    if (strahl.intersectTriangle(f.a, f.b, f.c, false, p) && p.distanceTo(strahl.origin) <= laenge) {
      return { netz: f.netz, dreieck: f.dreieck, punkt: p.toArray() };
    }
  }
  return null;
}

function schnitt(baum: Baum, a: Vector3, b: Vector3) {
  const d = b.clone().sub(a), l = d.length();
  return l ? suche(baum, new Ray(a, d.normalize()), l) : null;
}

function netzprobe(m: Mesh) {
  const { index, attributes } = m.geometry;
  const ecken = Array.from({ length: attributes.position.count }, () => new Vector3());
  const ecke = (i: number) => ecken[index ? index.getX(i) : i];
  const aus: Flaeche[] = [];
  for (let i = 0; i < (index?.count ?? ecken.length); i += 3) {
    aus.push({ a: ecke(i), b: ecke(i + 1), c: ecke(i + 2), netz: m.name, dreieck: i / 3 });
  }
  return { aus, lies() {
    for (let i = 0; i < ecken.length; i++) m.getVertexPosition(i, ecken[i]).applyMatrix4(m.matrixWorld);
  } };
}

function flaechen(m: Mesh) {
  const netz = netzprobe(m);
  netz.lies();
  return netz.aus;
}

export async function pruefziele(clips: AnimationClip[]) {
  // Kontrollfläche in z = 0. Der verlängerte Strahl allein darf nicht genügen.
  const kontrolle = teile([{ a: new Vector3(-1, -1, 0), b: new Vector3(1, -1, 0),
    c: new Vector3(0, 1, 0), netz: 'Kontrolle', dreieck: 0 }]);
  const start = new Vector3(0, 0, -1);
  assert.equal(schnitt(kontrolle, start, new Vector3(0, 0, -0.01)), null);
  assert.ok(schnitt(kontrolle, start, new Vector3(0, 0, 1))?.punkt.every(v => v === 0));

  const { pfad, figur, bank, halter, griff, mixer } = await zielrig(clips);
  const ziele = new Map<string, { leib: Baum; stahl: Baum }>();
  for (const name of [WAFFEN.klinge.haltung, DECKUNGSCLIP.rechts, DECKUNGSCLIP.hoch]) {
    const clip = bank.find(c => c.name === name);
    assert.ok(clip, name);
    griff.loese();
    mixer.stopAllAction();
    const aktion = mixer.clipAction(clip).setLoop(LoopOnce, 1).play();
    aktion.clampWhenFinished = true;
    // Hut Bild 1 laut clipmarken.json, Deckung gehalten wie in RegionsSzene.
    mixer.update(name === WAFFEN.klinge.haltung ? 1 / 24 : clip.duration);
    griff.schritt();
    figur.updateMatrixWorld(true);
    const haut: Flaeche[] = [], metall: Flaeche[] = [];
    figur.traverseVisible(m => {
      // Das Körpernetz der feinen Waldläuferin heißt nach dem Zusammenlegen Female_Ranger_Feet.
      if (m instanceof SkinnedMesh && /^(Female_Ranger_|Kopf$)/.test(m.name)) haut.push(...flaechen(m));
    });
    halter.traverseVisible(m => {
      if (m instanceof Mesh && m.material.name === 'FeinSteel') metall.push(...flaechen(m));
    });
    assert.ok(haut.some(f => f.netz.startsWith('Female_Ranger_')) && haut.some(f => f.netz === 'Kopf'));
    const leib = teile(haut), stahl = teile(metall);
    ziele.set(name, { leib, stahl });
    const { radius: r, hoehe: h } = SPIELERIN;
    let aussen = -Infinity;
    for (const { a, b, c } of haut) for (const p of [a, b, c]) {
      aussen = Math.max(aussen, Math.hypot(p.x, p.z, Math.max(r - p.y, 0, p.y - h + r)) - r);
    }
    console.log(JSON.stringify({ vergleichspose: name, pfad, kapsel: { r, h }, koerperM: leib.raum,
      stahlM: stahl.raum, groessterEckabstandZurKapselM: aussen }));
  }
  return (pose: string, a: Vector3, b: Vector3, teil: 'leib' | 'stahl') => {
    const ziel = ziele.get(pose);
    assert.ok(ziel, pose);
    return schnitt(ziel[teil], a, b);
  };
}


async function zielrig(clips: AnimationClip[]) {
  const pfad = gestaltPfad(STANDARD_HELD);
  const glb = (datei: string) => lade('..' + datei.replace(/\.glb$/, ''));
  const figur = bereiteSkelett((await glb(pfad)).scene, STANDARD_HELD.koerper);
  const bank = haltungFuer(clips, figur, STANDARD_HELD.koerper);
  const halter = new Group();
  assert.ok(haengeAnHand(figur, halter));
  const griff = baueGriff(figur, halter, 'klinge', griffgestalt(pfad) + MIT_MASS);
  assert.ok(griff);
  const klinge = bereiteFein((await glb(feinePfad('klinge', 0))).scene).getObjectByName('Klinge');
  assert.ok(klinge);
  halter.add(klinge);
  const mixer = new AnimationMixer(figur);
  return { pfad, figur, bank, halter, griff, mixer, glb };
}

export type Zielbild = {
  x: number; y: number; z: number; blick: number; phase: string;
  von?: { x: number; z: number; schaden: number };
};

// Standzweig von SpielerFigur in RegionsSzene. Gleiche Bildzeit wie die Puppe,
// auch im Regelstopp. Kein Lock-on, kein Gang, eine ebene Fläche. Ein neues
// Rig je Wiederholung, damit Treffer B in der Vorgeschichte von A erhalten bleibt.
export async function standfolge(clips: AnimationClip[]) {
  const { figur, bank, griff, mixer, glb } = await zielrig(clips);
  const gruppe = new Group(), neigung = new Group();
  gruppe.add(neigung); neigung.add(figur);
  const g = FIGUR.gang, erster = g.aufnahmen[0];
  const gang = (await glb(AUFNAHMEN_HELD)).animations.find(c => c.name === erster.clip);
  assert.ok(gang);
  const beine = RIG_MENSCH.beine;
  const mess = messeGang(figur, ersterZyklus(gang, erster.zyklen), beine.map(b => figur.getObjectByName(b.fuss)!),
    g.standHoehe, 64, { ballen: beine.map(b => figur.getObjectByName(b.ballen!)!), mass: g.sohle });
  const fein = new Koerperfein(figur, RIG_MENSCH, mess.tief);
  const traegheit = new PosenTraegheit(sammleKnochen(figur)), sohle = baueSohlenkontakt(figur);
  const aktion = (name: string) => {
    const clip = bank.find(c => c.name === name);
    assert.ok(clip, name);
    return mixer.clipAction(clip);
  };
  const hut = aktion(WAFFEN.klinge.haltung);
  const zucken = aktion(trefferClipName('zucken')).setLoop(LoopOnce, 1);
  let art: Bewegungsart = 'stand', uhr = 0, bis = 0;
  const netze: SkinnedMesh[] = [];
  figur.traverseVisible(m => {
    if (m instanceof SkinnedMesh && /^(Female_Ranger_|Kopf$)/.test(m.name)) netze.push(m);
  });
  assert.ok(netze.some(m => m.name === 'Kopf') && netze.some(m => m.name.startsWith('Female_Ranger_')));
  // Nur zwei Nachbarbilder müssen gleichzeitig leben. Beim Fixieren
  // wird das Schreiben vollständig angehalten.
  const puffer = [0, 1].map(() => {
    const proben = netze.map(netzprobe), haut = proben.flatMap(p => p.aus);
    return () => { for (const p of proben) p.lies(); return haut; };
  });
  let bild = 0;
  return (s: Zielbild) => {
    assert.ok(s.phase === 'bereit' || s.phase === 'zucken');
    const boden = () => s.y;
    gruppe.position.set(s.x, s.y, s.z);
    griff.loese();
    uhr += SCHRITT;
    if (s.von) bis = uhr + .35; // KampfVor.trefferBis
    const getroffen = s.phase === 'zucken' || uhr < bis;
    const neu = getroffen ? 'treffer' : 'hut', ziel = getroffen ? zucken : hut;
    if (neu !== art || s.von) {
      traegheit.wechsel(uebergangsDauer(art, neu, FIGUR.uebergang));
      (getroffen ? hut : zucken).stop();
      ziel.reset().play();
      art = neu;
    }
    mixer.update(SCHRITT);
    traegheit.nachMixer(SCHRITT);
    if (s.phase === 'bereit') sohle?.liesSchritt();
    const e = { gier: s.blick, tempo: 0, rennen: RENNEN, straff: .5, fokus: null,
      steht: !getroffen, hoeheAn: boden, fuesse: true, halten: !getroffen, staerke: 1, weite: 1 };
    if (s.von) fein.stoss(...wegVomAngreifer(s.x - s.von.x, s.z - s.von.z, gruppe.rotation.y), s.von.schaden);
    const lage = fein.schritt(SCHRITT, e);
    gruppe.rotation.y = lage.huefte;
    neigung.rotation.set(lage.nicken, 0, lage.rollen);
    fein.knochen(SCHRITT, e);
    if (s.phase === 'bereit') sohle?.setze(boden, SCHRITT);
    else sohle?.loeseStand();
    traegheit.ende();
    griff.schritt();
    gruppe.updateMatrixWorld(true);
    return { clip: ziel.getClip().name, sek: ziel.time, haut: puffer[bild++ % 2] };
  };
}
