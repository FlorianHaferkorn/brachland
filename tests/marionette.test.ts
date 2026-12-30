import test from 'node:test';
import assert from 'node:assert/strict';
import { lade } from './tierlader.js';
import { Box3, Vector3, type SkinnedMesh } from 'three';
import { baueKampfwelt } from '../src/kampf/gegnerregister.js';
import { neuerKampfabschluss } from '../src/kampf/kampfabschluss.js';
import federstahl from '../content/gegenstaende/federstahl.json';
import { neueMarke, kannReinigen } from '../src/kampf/echtzeit.js';
import { drueckeReinigen, reinigenLage, GRIFF_MELDUNG } from '../src/kampf/markengriff.js';
import { kampfbericht } from '../src/kampf/kampfende.js';
import { folgenDerBegegnung, materialVonGetoeteten } from '../src/spiel/begegnungen.js';
import { LEERER_STAND, ergaenzeStand } from '../src/spiel/spielstand.js';
import { verpacke, oeffne } from '../src/spiel/speicherformat.js';
import { MARIONETTE, marionettenLage } from '../src/spiel/befall.js';
import { FUCHSMASS, baueSpuerfuchsBewegung } from '../src/world/spuerfuchs-bewegung.js';

function begegnung(tot: boolean) {
  const w = baueKampfwelt(0, 0, 0, ['fuchs'], false, [0, -1], tot);
  const f = w.gegner[0];
  f.leben = 1;
  f.phase = 'betaeubt';
  w.marke = neueMarke();
  w.marke.reinkultur = true;
  w.ziel = f.id;
  return w;
}

test('Der Endwirt verbraucht auch im offenen Fenster weder Reinkultur noch Ladung', () => {
  const w = begegnung(true);
  const zuvor = structuredClone(w.marke);
  assert.equal(kannReinigen(w, w.gegner[0]), false);
  assert.equal(reinigenLage(w)?.stufe, 'aus');
  assert.equal(drueckeReinigen(w), 'wirtTot');
  assert.match(GRIFF_MELDUNG.wirtTot, /Wirt ist tot/);
  assert.deepEqual(w.marke, zuvor);
  const lebend = begegnung(false);
  lebend.gegner[0].zustand = 'verhaertet';
  assert.equal(drueckeReinigen(lebend), 'begonnen');
});

test('Nur der neue Endwirt im Œntal erlischt. Keine Jagd, Heilung oder Revierbuchung', () => {
  const w = begegnung(true);
  const rahmen = { region: 'oental', zeit: 1, vorkommen: MARIONETTE.id, begegnung: MARIONETTE.id };
  const vorher = structuredClone(LEERER_STAND);
  assert.equal(marionettenLage(vorher, 'oental'), 'aktiv');
  assert.equal(marionettenLage(vorher, 'fahlmoos'), 'bestand');
  assert.equal(marionettenLage({ ...vorher, geheilt: ['flussvater'] }, 'oental'), 'erloschen');
  assert.deepEqual(folgenDerBegegnung(vorher, kampfbericht(w, ['fuchs']), rahmen).stand, vorher);
  w.gegner[0].phase = 'gefallen';
  const bericht = kampfbericht(w, ['fuchs']);
  const ergebnis = folgenDerBegegnung(vorher, bericht, rahmen);
  assert.deepEqual(ergebnis.stand, { ...vorher, marionette: 'erloschen' });
  assert.deepEqual(ergebnis.ereignisse, []);
  assert.equal(ergebnis.getoetet + ergebnis.gereinigt, 0);
  const laden = oeffne(verpacke(ergebnis.stand), ergaenzeStand);
  assert(laden.art === 'ok');
  assert.equal(marionettenLage(laden.huelle.spiel, 'oental'), 'erloschen');
  const alt = structuredClone(vorher);
  delete alt.marionette;
  const altLaden = oeffne(verpacke(alt), ergaenzeStand);
  assert(altLaden.art === 'ok');
  assert.equal(marionettenLage(altLaden.huelle.spiel, 'oental'), 'bestand');
  assert.equal(folgenDerBegegnung(altLaden.huelle.spiel, bericht, rahmen).getoetet, 1);
  assert.equal(folgenDerBegegnung(vorher, bericht, { ...rahmen, vorkommen: 'spuerfuchs:269:313' }).getoetet, 1);
});

test('Endwirt bei vollem Stapel: kein Fund durch Sieg, Rückzug, Umwelt oder Talheilung', () => {
  const rahmen = { region: 'oental', zeit: 1, vorkommen: MARIONETTE.id, begegnung: MARIONETTE.id };
  for (const art of ['regulaer', 'rueckzug', 'umwelt', 'heilung'] as const) {
    const s = structuredClone(LEERER_STAND);
    s.beutel[federstahl.id] = federstahl.traglast;
    s.funde = ['stollenmund'];
    const erwartet = structuredClone(s);
    let stand = s;
    if (art === 'heilung') {
      stand = { ...s, regenten: ['flussvater'], geheilt: ['flussvater'] };
    } else {
      const w = begegnung(true), abschluss = neuerKampfabschluss();
      const lese = () => kampfbericht(w, ['fuchs']);
      abschluss.bindeLeser(lese);
      if (art === 'regulaer') w.gegner[0].phase = 'gefallen';
      const ende = abschluss.uebernimm(art === 'regulaer' ? { art, sieg: true, bericht: lese() } : { art });
      assert(ende?.bericht);
      const folgen = folgenDerBegegnung(s, ende.bericht, rahmen);
      assert.deepEqual(materialVonGetoeteten(folgen.ereignisse), {});
      assert.equal(abschluss.uebernimm({ art: 'regulaer', sieg: true, bericht: lese() }), undefined);
      stand = folgen.stand;
    }
    const geladen = oeffne(JSON.parse(JSON.stringify(verpacke(stand))), ergaenzeStand);
    assert(geladen.art === 'ok');
    const neu = geladen.huelle.spiel;
    assert.equal(marionettenLage(neu, 'oental'), art === 'regulaer' || art === 'heilung' ? 'erloschen' : 'aktiv');
    for (const k of ['beutel', 'funde', 'besiegt', 'gereinigt', 'begegnungen', 'marke'] as const)
      assert.deepEqual(neu[k], erwartet[k], `${art} · ${k}`);
  }
});

for (const [datei, nah] of [['spuerfuchs-endwirt', ['Fell', 'Geflecht', 'Glanz']], ['spuerfuchs-marionette', ['Fell', 'Geflecht', 'Haare']]] as const) test(`${datei}: Körper folgt derselben Bodenbahn in Welt und Kampf`, async () => {
  const modell = await lade(datei);
  const pose = baueSpuerfuchsBewegung(modell, FUCHSMASS, x => x * .02);
  try {
    for (let i = 0; i < 90; i++) {
      const z = -i / 120;
      const schritt = pose.zeichne({ x: 0, y: 0, z, kurs: 0, tempo: 1, gang: 1 }, 1 / 60, i >= 45, i >= 45 ? Math.sin((i - 45) * Math.PI / 45) : 0);
      assert.equal(pose.objekt.position.z, z);
      assert.equal(schritt.fuesse.length, 4);
      assert(schritt.fuesse.every(f => f.zeh.matrixWorld.elements.every(Number.isFinite)));
      if (i % 9) continue;
      // D761: verformtes Fell statt Skelett — keine Ecke im Boden, keine gestreckte Haut.
      const fell = pose.objekt.getObjectByName('Fell') as SkinnedMesh, huelle = new Box3(), v = new Vector3();
      for (let k = 0; k < fell.geometry.attributes.position.count; k += 5) huelle.expandByPoint(fell.getVertexPosition(k, v).applyMatrix4(fell.matrixWorld));
      const g = huelle.getSize(new Vector3());
      assert(huelle.min.y > -.03 && huelle.min.y < .03, `Bild ${i}: tiefster Punkt ${huelle.min.y.toFixed(3)} m`);
      assert(g.y < .8 && g.z < 1.35 && g.x < .45, `Bild ${i}: ${g.toArray().map(x => x.toFixed(2)).join(' × ')} m`);
    }
    const sichtbar = () => { const n: string[] = []; pose.objekt.traverse(o => { if ((o as SkinnedMesh).isSkinnedMesh && o.visible) n.push(o.name); }); return n.sort(); };
    assert.deepEqual(sichtbar(), [...nah]);
    pose.setzeAbstand(17); assert.deepEqual(sichtbar(), ['Fell_fern', 'Geflecht_fern']);
    pose.setzeAbstand(15); assert.deepEqual(sichtbar(), ['Fell_fern', 'Geflecht_fern']);
    pose.setzeAbstand(12); assert.deepEqual(sichtbar(), [...nah]);
  } finally { pose.loese(); }
});
