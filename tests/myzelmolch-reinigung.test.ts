import { deepStrictEqual, equal, ok } from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { Auftrag, Kreatur, Regent, Region } from '../src/data/schema.js';
import {
  blickAuf, kannReinigen, loeseBlock, neueMarke, puffere, reinigungsGriffe, REINIGEN, ruesteAus, SCHRITT,
  setzeBlockAn, simuliere,
} from '../src/kampf/echtzeit.js';
import { baueKampfwelt, GEGNER_WERTE, wildbegegnungsArt } from '../src/kampf/gegnerregister.js';
import { kampfbericht } from '../src/kampf/kampfende.js';
import { drueckeReinigen } from '../src/kampf/markengriff.js';
import { lage, werteZiel } from '../src/spiel/auftraege.js';
import { folgenDerBegegnung } from '../src/spiel/begegnungen.js';
import { wildZustand } from '../src/spiel/heilung.js';
import { markenLadung } from '../src/spiel/marke.js';
import { vermerkeBegegnung } from '../src/spiel/reviere.js';
import { ergaenzeStand, LEERER_STAND, type Spielstand } from '../src/spiel/spielstand.js';
import { oeffne, verpacke } from '../src/spiel/speicherformat.js';
import { entpackeWelt } from '../src/world/osm.js';

Object.defineProperty(globalThis, 'location', { value: new URL('http://localhost/?region=fahlmoos') });
const { baueHoehenfeld, hoeheAufFlaeche } = await import('../src/world/lod.js');
const { verteileKreaturen } = await import('../src/world/vorkommen.js');

const lies = (pfad: string) => JSON.parse(readFileSync(pfad, 'utf8'));
const region = Region.parse(lies('content/regions/fahlmoos.json'));
const brutmutter = Regent.parse(lies('content/regenten/brutmutter.json'));
const gelege = Auftrag.parse(lies('content/auftraege/ein-gelege-ohne-fahl.json'));
const welt = entpackeWelt(lies('public/world/fahlmoos.json').welt);
const feld = baueHoehenfeld(welt, undefined, undefined, region.nahhoehen);
const linien = readdirSync('content/creatures').filter(n => n.endsWith('.json')).sort()
  .map(n => Kreatur.parse(lies(`content/creatures/${n}`))).filter(k => region.kreaturen.includes(k.id));
const raster = welt.aufloesung - 1;
const hoehe = (x: number, z: number) => hoeheAufFlaeche(feld, x, z);
const vorkommen = verteileKreaturen(welt, linien,
  (i, j) => [(j / raster - 0.5) * feld.breiteMeter, (i / raster - 0.5) * feld.tiefeMeter],
  hoehe, feld.breiteMeter, feld.tiefeMeter);

test('Molchregister erhält bestehende Routingfälle und schaltet nur befallene Fahlmooser Molche zum Markengriff', () => {
  equal(wildbegegnungsArt('myzelmolch', 'fahlmoos', true, false, false), 'myzelmolch');
  equal(wildbegegnungsArt('myzelmolch', 'fahlmoos', true, true, false), 'myzelmolch');
  equal(wildbegegnungsArt('myzelmolch', 'fahlmoos', false, true, false), null);
  equal(wildbegegnungsArt('myzelmolch', 'oental', true, false, false), null);
  equal(wildbegegnungsArt('myzelmolch', 'oental', true, true, false), 'runde');
  equal(wildbegegnungsArt('wurzelkeiler', 'fahlmoos', true, false, false), 'keiler');
  equal(wildbegegnungsArt('wurzelkeiler', 'fahlmoos', true, true, false), 'runde');
  equal(wildbegegnungsArt('firnhase', 'oental', false, false, true), 'runde');
  const kreatur = linien.find(k => k.id === 'myzelmolch');
  ok(kreatur);
  deepStrictEqual(GEGNER_WERTE.myzelmolch.elemente, kreatur.elemente);
  equal(GEGNER_WERTE.myzelmolch.lebenMax, kreatur.stufen[0].werte.kp);
});

function ringeNiederUndReinige(stand: Spielstand, id: string, beimVorbereiten: boolean) {
  const wild = vorkommen.find(v => v.id === id);
  ok(wild, id);
  const befallen = !stand.gereinigt.includes(id) && wildZustand(id, brutmutter.befall, false) === 'befallen';
  const art = wildbegegnungsArt(wild.kreatur, 'fahlmoos', befallen, beimVorbereiten, false);
  equal(art, 'myzelmolch');
  if (art !== 'myzelmolch') throw new Error('Das Spiel startet hier keinen Molchkampf.');
  const [x, , z] = wild.position;
  const w = baueKampfwelt(x, z + 4.5, 0, [art], false, [x, z]);
  w.richtung = true;
  w.marke = neueMarke();
  w.marke.ladung = markenLadung(stand);
  const [molch] = w.gegner;
  const s = w.spielerin;
  deepStrictEqual([molch.x, molch.z], [x, z]);
  equal(molch.leben, molch.werte.lebenMax);
  equal(drueckeReinigen(w), 'nicht-wund');
  ruesteAus(s, 'klinge');
  s.linie = 'unten';

  let griffe = 0, treffer = 0, paraden = 0;
  // Nur reguläre Kampfaktionen setzen. Der Molch beginnt voll, greift selbst an
  // und wird weder in ein künstliches Fenster noch unter die Lebensschwelle gesetzt.
  for (let t = 0; t < 45 && s.phase !== 'gefallen' && molch.phase !== 'gefallen'; t += SCHRITT) {
    s.y = hoehe(s.x, s.z);
    molch.y = hoehe(molch.x, molch.z);
    if (s.phase === 'block' && molch.phase !== 'vorlauf' && molch.phase !== 'aktiv') loeseBlock(s);
    if (s.phase === 'bereit') s.blick = blickAuf(s.x, s.z, molch.x, molch.z);
    if (kannReinigen(w, molch)) {
      if (drueckeReinigen(w) === 'begonnen') griffe++;
    } else if (s.phase === 'bereit' && molch.phase === 'vorlauf' && molch.schlag.vorlauf - molch.zeit <= 0.1) {
      setzeBlockAn(s);
    } else if (s.phase === 'bereit' && molch.leben > REINIGEN.schwelle * molch.werte.lebenMax
        && (molch.phase === 'betaeubt' || molch.phase === 'erholung')) {
      puffere(s, 'leicht');
    }
    for (const e of simuliere(w, SCHRITT)) {
      if (e.von === s.id && e.auf === molch.id && e.schaden > 0) treffer++;
      if (e.pariert) paraden++;
    }
  }

  ok(treffer > 0 && paraden > 0);
  equal(griffe, reinigungsGriffe(REINIGEN, molch));
  ok(molch.leben > 0);
  const bericht = kampfbericht(w, [art]);
  equal(bericht.sieg, true);
  equal(bericht.gegner[0].kreatur, 'myzelmolch');
  equal(bericht.gegner[0].ausgang, 'gereinigt');
  const folgen = folgenDerBegegnung(stand, bericht, {
    begegnung: id, vorkommen: id, region: region.id, zeit: 1,
  });
  equal(folgen.getoetet, 0);
  equal(folgen.gereinigt, 1);
  deepStrictEqual(folgen.ereignisse.map(e => [e.art, e.gegnerId, e.region]), [['gereinigt', id, region.id]]);
  return folgen.ereignisse.reduce(vermerkeBegegnung, folgen.stand);
}

test('zwei echte Kämpfe an verschiedenen Weltvorkommen erfüllen den Auftrag und erhalten den Spielstand', () => {
  const ersteId = 'myzelmolch:110:242', zweiteId = 'myzelmolch:151:252';
  const start = { ...LEERER_STAND, region: region.id };
  const einer = ringeNiederUndReinige(start, ersteId, false);
  equal(lage(gelege, {}, einer), 'gesperrt');
  deepStrictEqual(einer.gereinigt, [ersteId]);
  equal(einer.marke.ladung, markenLadung(start) - REINIGEN.ladung);

  const angenommen: Spielstand = { ...einer, auftraege: { 'die-karte-hinter-glas': 'abgeholt', [gelege.id]: 'angenommen' } };
  equal(werteZiel(gelege.ziel, angenommen).ist, 1);
  const zwei = ringeNiederUndReinige(angenommen, zweiteId, true);
  deepStrictEqual(zwei.gereinigt, [ersteId, zweiteId]);
  deepStrictEqual(zwei.besiegt, []);
  deepStrictEqual(zwei.gefangen, []);
  equal(zwei.marke.ladung, markenLadung(start) - 2 * REINIGEN.ladung);
  equal(lage(gelege, zwei.auftraege, zwei), 'erfuellt');
  equal(zwei.beutel['eiprobe-rein'], undefined);
  const gespeichert = oeffne(JSON.parse(JSON.stringify(verpacke(zwei))), ergaenzeStand);
  if (gespeichert.art !== 'ok') throw new Error('Gespeicherte Reinigung ist unlesbar.');
  equal(lage(gelege, gespeichert.huelle.spiel.auftraege, gespeichert.huelle.spiel), 'erfuellt');
  deepStrictEqual(gespeichert.huelle.spiel.gereinigt, [ersteId, zweiteId]);
});
