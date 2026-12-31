/** D1241 · Vergleich auf dem gepackten m-bauer, ohne Renderer. */
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { AnimationMixer, Group, Vector3 } from 'three';
import { BVHLoader } from 'three/addons/loaders/BVHLoader.js';
import { lade } from './tierlader.js';
import { Figurgegner } from '../src/data/schema.js';
import { GEGNERBILD } from '../src/figur/gegnerwerte.js';
import { baueKlingenprobe, klingenQuer } from '../src/figur/klingenprobe.js';
import { FIGUR } from '../src/figur/werte.js';
import { sohlenpunkte } from '../src/figur/fortbewegung.js';
import { Koerperfein, PosenTraegheit, sammleKnochen } from '../src/figur/laufzeit.js';
import { RIG_MENSCH } from '../src/figur/ebenen.js';
import { hiebClipzeit } from '../src/figur/kette.js';
import { neuerKaempfer, setzeSchlagAn, schrittKaempfer, imBogen, SCHRITT, WEGELAGERER, loeseTreffer } from '../src/kampf/echtzeit.js';
import marken from '../content/clipmarken.json';
import { schalterAn } from '../src/spiel/region.js';

const nah = (ist: number, soll: number, fehler = 1e-6) => assert.ok(Math.abs(ist - soll) <= fehler, `${ist} statt ${soll} ±${fehler}`);
const p = Figurgegner.parse(GEGNERBILD).klingenprobe;
assert.equal(schalterAn('klingenprobe', ''), false);
assert.equal(schalterAn('klingenprobe', '?klingenprobe=1'), true);
assert.equal(baueKlingenprobe(new Group()), undefined);
const modell = (await lade('../figuren/held/m-bauer')).scene;
const clip = (await lade('../figuren/held/held-clips-video')).animations.find(a => a.name === 'Gegner_Hieb_B')!;
const ort = (name: string) => modell.getObjectByName(name)!.getWorldPosition(new Vector3());
const bein = ort('thigh_l').distanceTo(ort('calf_l')) + ort('calf_l').distanceTo(ort('foot_l'));
nah(bein, 0.887589);

// Lokal alle Stützstellen unabhängig aus BVH lesen. CI braucht keine Rohdaten.
const datei = '.cache/belege/cmu-klinge-alltag/02_08.bvh';
if (existsSync(datei)) {
  const bvh = readFileSync(datei);
  assert.equal(createHash('sha256').update(bvh).digest('hex'), '6b0e2dfc0d3f5085851952673c295057e3586961ec91a78f8ea52ec7b2ba85da');
  const quelle = new BVHLoader().parse(bvh.toString());
  const wurzel = quelle.skeleton.bones[0], mixer = new AnimationMixer(wurzel);
  mixer.clipAction(quelle.clip).play();
  const faktor = bein / (wurzel.getObjectByName('LeftLeg')!.position.length() + wurzel.getObjectByName('LeftFoot')!.position.length());
  const mittel = (bild: number, rechts: boolean) => {
    let summe = 0;
    for (let j = bild - 2; j <= bild + 2; j++) {
      mixer.setTime(quelle.clip.tracks[0].times[j]);
      summe += rechts ? wurzel.getObjectByName('RightFoot')!.getWorldPosition(new Vector3()).y : -wurzel.position.z;
    }
    return summe * faktor / 5;
  };
  for (const [rechts, ende] of [[false, 528], [true, 378]] as const) {
    const a = mittel(228, rechts), b = mittel(ende, rechts), werte = rechts ? p.rechts.hub : p.quer;
    assert.equal(werte.length, 1 + (ende - 228) / 10);
    werte.forEach((v, i) => nah(v, mittel(228 + i * 10, rechts) - a - (b - a) * i / (werte.length - 1), 0.000051));
  }
  console.log('CMU 02_08 · 31 Becken- und 16 Knöchelwerte geprüft');
}

const mixer = new AnimationMixer(modell), aktion = mixer.clipAction(clip).play();
const gruppe = new Group(); gruppe.add(modell);
const probe = baueKlingenprobe(modell)!;
const s = WEGELAGERER.schlag;
assert.deepEqual([s.vorlauf, s.aktiv, s.erholung, s.reichweite, s.schaden, s.schritt], [0.5, 0.12, 0.35, 2.3, 18, 0.3]);
for (const abstand of [2.299, 2.301]) {
  const rand = neuerKaempfer('rand', WEGELAGERER, 0, -abstand - WEGELAGERER.radius);
  assert.equal(imBogen(neuerKaempfer('weg', WEGELAGERER, 0, 0), rand), abstand < 2.3);
}
const g = neuerKaempfer('weg', WEGELAGERER, 2, 3, Math.PI / 3);
assert.ok(setzeSchlagAn(g));
assert.equal(g.schlagLinie, 'rechts');
const m = marken.clips.Klinge_Hieb_B, hz = marken.bildrate;
const marke = { scheitel: m.scheitel / hz, durchzug: m.durchzug / hz, kontakt: m.kontakt / hz, kettenpose: m.kette / hz, dauer: clip.duration };
const zeit = (phase: 'vorlauf' | 'aktiv' | 'erholung', t: number) => hiebClipzeit(phase, t, s, marke, false, 0.999, GEGNERBILD.kampfbild.spannen);
nah(zeit('vorlauf', s.vorlauf), 7.7 / 24);
nah(zeit('aktiv', 0), zeit('vorlauf', s.vorlauf));
nah(zeit('aktiv', s.aktiv), zeit('erholung', 0));
for (const [phase, t, quer] of [['vorlauf', 0, 0], ['vorlauf', 0.2, -0.099], ['vorlauf', 0.5, 0.0387],
  ['aktiv', 0, 0.0387], ['aktiv', 0.12, 0.1677], ['erholung', 0, 0.1677], ['erholung', 0.35, 0]] as const)
  nah(klingenQuer({ ...g, phase, zeit: t }), quer);

for (const [i, ende] of [[0, 'start'], [12, 'ende']] as const) {
  mixer.setTime(i / hz);
  for (const [seite, bahn] of [['l', p.links], ['r', p.rechts]] as const) {
    const f = ort('foot_' + seite);
    nah(f.x, bahn[ende][0], 0.00001); nah(f.z, bahn[ende][1], 0.00001);
  }
}
// Den Längsweg und den linken Hub auf dem wirklichen Gegnerskelett nachlesen.
for (const [seite, bahn, von, bis] of [['l', p.links, 4, 8], ['r', p.rechts, 1, 4]] as const) {
  const punkte = Array.from({ length: (bis - von) * 4 + 1 }, (_, i) => {
    mixer.setTime((von + i / 4) / hz);
    const fuss = ort('foot_' + seite);
    const f = sohlenpunkte({ ...fuss, t: 0 }, { ...ort('ball_' + seite), t: 0 }, FIGUR.gang.sohle);
    return { z: fuss.z, y: Math.min(f.ferse.y, f.ballen.y) };
  });
  const start = punkte[0], ende = punkte.at(-1)!;
  assert.equal(punkte.length, bahn.weg.length);
  punkte.forEach(({ z, y }, i) => {
    nah(bahn.weg[i], (z - start.z) / (ende.z - start.z), 0.000501);
    if (seite === 'l') nah(bahn.hub[i], y - start.y - (ende.y - start.y) * i / (punkte.length - 1), 0.000501);
  });
}
mixer.setTime(0);
function durchlauf(blockiert: boolean) {
  const g = neuerKaempfer('weg', WEGELAGERER, 2, 3, Math.PI / 3);
  assert.ok(setzeSchlagAn(g));
  const fein = new Koerperfein(modell, RIG_MENSCH), tr = new PosenTraegheit(sammleKnochen(modell));
  const boden = () => 0, rechts = new Vector3(Math.cos(g.blick), 0, -Math.sin(g.blick));
  const stand = new Map<string, Vector3>();
  const ziel = neuerKaempfer('ziel', WEGELAGERER, g.x - Math.sin(g.blick), g.z - Math.cos(g.blick), g.blick);
  let treffer = 0, aktiv = 0, tief = 0;
  while (g.schwung === 1) {
    assert.ok(g.phase === 'vorlauf' || g.phase === 'aktiv' || g.phase === 'erholung');
    gruppe.position.set(g.x, 0, g.z); gruppe.rotation.y = g.blick;
    gruppe.updateMatrixWorld(true);
    aktion.time = zeit(g.phase, g.zeit); aktion.timeScale = 0;
    mixer.update(SCHRITT); tr.nachMixer(SCHRITT);
    const kb = GEGNERBILD.kampfbild;
    tief += ((g.phase === 'erholung' ? kb.standTief : kb.holtTief) - tief) * SCHRITT / kb.tiefZeit;
    const e = { gier: g.blick, tempo: 0, rennen: 3, straff: 1, fokus: null, steht: false, hoeheAn: boden,
      fuesse: true, halten: g.phase === 'vorlauf', staerke: 1, weite: 1, tiefer: tief };
    fein.schritt(SCHRITT, e); fein.knochen(SCHRITT, e);
    const vorher = ort('pelvis'), hand = ort('hand_r').sub(vorher);
    probe(g, 'Gegner_Hieb_A', boden);
    nah(ort('pelvis').distanceTo(vorher), 0);
    const regel = JSON.stringify(g);
    probe(g, clip.name, boden); tr.ende();
    assert.equal(JSON.stringify(g), regel);
    nah(ort('pelvis').sub(vorher).dot(rechts), klingenQuer(g));
    nah(ort('hand_r').sub(ort('pelvis')).distanceTo(hand), 0);
    for (const seite of ['l', 'r']) {
      const punkt = (k: string) => ({ ...ort(k + '_' + seite), t: 0 });
      const sohle = sohlenpunkte(punkt('foot'), punkt('ball'), FIGUR.gang.sohle);
      if (g.phase !== 'vorlauf' || (seite === 'l' ? g.zeit <= 0.25 : g.zeit >= 0.25)) {
        nah(Math.min(sohle.ballen.y, sohle.ferse.y), 0, FIGUR.gang.sohle.toleranz);
      }
      const kontakt = g.phase === 'aktiv' || (g.phase === 'erholung' && g.zeit <= s.erholung - GEGNERBILD.uebergang.angriff)
        || (g.phase === 'vorlauf' && (seite === 'l' ? g.zeit <= 0.25 : g.zeit >= 0.25));
      if (kontakt) {
        const aufstand = new Vector3(sohle.ballen.x, sohle.ballen.y, sohle.ballen.z);
        const id = seite === 'l' && g.phase === 'vorlauf' ? 'anfang' : seite;
        if (!stand.has(id)) stand.set(id, aufstand);
        nah(aufstand.distanceTo(stand.get(id)!), 0, FIGUR.gang.sohle.toleranz);
      }
    }
    if (g.phase === 'aktiv') aktiv++;
    if (g.phase === 'vorlauf' && Math.abs(g.zeit - 7 / 60) < 1e-6) {
      const f = sohlenpunkte({ ...ort('foot_r'), t: 0 }, { ...ort('ball_r'), t: 0 }, FIGUR.gang.sohle);
      nah(Math.min(f.ferse.y, f.ballen.y), 0.0868, FIGUR.gang.sohle.toleranz);
    }
    treffer += loeseTreffer(g, [ziel]).length;
    schrittKaempfer(g, SCHRITT, blockiert ? () => [g.x, g.z] : undefined);
  }
  assert.equal(treffer, 1); assert.equal(aktiv, 15);
  assert.equal(g.schlagLinie, 'links'); assert.equal(g.schwung, 2);
  nah(Math.hypot(g.x - 2, g.z - 3), blockiert ? 0 : 0.3);
  const ende = ort('pelvis');
  probe(g, clip.name, boden);
  nah(ort('pelvis').distanceTo(ende), 0);
}
durchlauf(false);
durchlauf(true);
console.log('Klingenprobe · Boden, Stand, Becken, Waffenarm, Treffer und Kette geprüft');
