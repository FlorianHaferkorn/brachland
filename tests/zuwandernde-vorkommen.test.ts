import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import type { Vorkommen } from '../src/world/vorkommen.js';
import type { ZuwanderndesVorkommen } from '../src/world/zuwandernde-vorkommen.js';

Object.defineProperty(globalThis, 'location', {
  value: new URL('http://localhost/?region=fahlmoos&weltlook=1'), configurable: true,
});
const { mitZuwanderndenVorkommen } = await import('../src/world/zuwandernde-vorkommen.js');
const { Kreatur, Region, Regent } = await import('../src/data/schema.js');
const { entpackeWelt } = await import('../src/world/osm.js');
const { baueHoehenfeld, hoeheAufFlaeche } = await import('../src/world/lod.js');
const { baueFeldwegrelief } = await import('../src/world/feldwegrelief.js');
const { mitTorfhuettenGrundrissen } = await import('../src/world/torfhuette.js');
const { verteileKreaturen, rueckkehrVorkommen } = await import('../src/world/vorkommen.js');
const { lokaleVorkommenVermerke, regionaleVorkommen } = await import('../src/world/vorkommen-id.js');
const { mutationBei } = await import('../src/spiel/fortschritt.js');
const { wildZustand } = await import('../src/spiel/heilung.js');

const lies = (pfad: string) => JSON.parse(readFileSync(pfad, 'utf8'));
const welt = mitTorfhuettenGrundrissen(entpackeWelt(lies('public/world/fahlmoos.json').welt));
const region = Region.parse(lies('content/regions/fahlmoos.json'));
const brutmutter = Regent.parse(lies('content/regenten/brutmutter.json'));
const roh = baueHoehenfeld(welt, undefined, undefined, region.nahhoehen);
const ausgebaut = new Set(region.strassenkulisse?.flatMap(s => s.wege.map(w => w.osmWeg)));
const feld = { ...roh, feldwegrelief: baueFeldwegrelief(welt, roh, ausgebaut, true) };
const [sued, west, nord, ost] = welt.bbox;
const [lat, lon] = brutmutter.ort;
const gelege: [number, number] = [((lon-west)/(ost-west)-.5)*feld.breiteMeter, ((nord-lat)/(nord-sued)-.5)*feld.tiefeMeter];
const kreaturen = readdirSync('content/creatures').filter(n => n.endsWith('.json')).sort()
  .map(n => Kreatur.parse(lies('content/creatures/' + n))).filter(k => region.kreaturen.includes(k.id));
const ortNachRaster = (i: number, j: number): [number, number] =>
  [(j/(welt.aufloesung-1)-.5)*feld.breiteMeter, (i/(welt.aufloesung-1)-.5)*feld.tiefeMeter];
const hoehe = (x: number, z: number) => hoeheAufFlaeche(feld, x, z);
const grund = regionaleVorkommen(verteileKreaturen(welt, kreaturen, ortNachRaster, hoehe, feld.breiteMeter, feld.tiefeMeter), 'fahlmoos');
const rueckkehr = regionaleVorkommen(rueckkehrVorkommen(
  brutmutter.nachHeilung ?? [], gelege, id => kreaturen.find(k => k.id === id)?.stufen.length ?? 1, hoehe,
), 'fahlmoos');
const vollerBestand = grund.concat(rueckkehr);
const keineKollision = { schiebeRaus: (x: number, z: number): [number, number] => [x, z] };

const vorlage: ZuwanderndesVorkommen = {
  id: 'myzelmolch:zuwanderung:test-ost', kreatur: 'myzelmolch', region: 'fahlmoos',
  quellRegion: 'oental', quellId: 'myzelmolch:306:255', x: 533, z: -530, stufe: 17, drehung: 0.125,
};
const zweiter: ZuwanderndesVorkommen = {
  ...vorlage, id: 'myzelmolch:zuwanderung:test-suedost', quellId: 'myzelmolch:314:247',
  x: 616, z: -459, stufe: 23, drehung: 1.75,
};

test('Bestätigte Molche erscheinen genau einmal am belegten trockenen Platz mit ihrer übernommenen Stufe', () => {
  const neuerBestand = mitZuwanderndenVorkommen(vollerBestand, [vorlage, zweiter, vorlage], 'fahlmoos', kreaturen, feld, keineKollision);
  assert.equal(grund.filter(v => v.kreatur === 'myzelmolch').length, 161);
  assert.equal(rueckkehr.filter(v => v.kreatur === 'myzelmolch').length, 2);
  assert.equal(neuerBestand.length, vollerBestand.length + 2);
  assert.equal(new Set(neuerBestand.map(v => v.id)).size, neuerBestand.length);
  assert.equal(neuerBestand[0], vollerBestand[0]);
  for (const [i, eintrag] of [vorlage, zweiter].entries()) {
    const { x, z, stufe, drehung } = eintrag;
    const sichtbar = neuerBestand[vollerBestand.length + i];
    const stufen = kreaturen.find(k => k.id === 'myzelmolch')!.stufen.length;
    assert.deepEqual(sichtbar, {
      id: eintrag.id, kreatur: 'myzelmolch', position: [x, hoehe(x, z), z], stufe, drehung,
      mutation: mutationBei(stufe, stufen),
    });
    assert(vollerBestand.every(v => Math.hypot(v.position[0] - x, v.position[2] - z) > 39));
    for (let dz = -13; dz <= 13; dz++) for (let dx = -13; dx <= 13; dx++) {
      if (Math.hypot(dx, dz) <= 13) assert.equal(feld.wasserTiefe(x + dx, z + dz), 0);
    }
  }
});

test('In der Quelle verschwindet nur das tatsächlich umgesiedelte Tier, auch nach erneutem Laden', () => {
  const oentalMolch: Vorkommen = {
    id: 'myzelmolch:306:255:region:oental', kreatur: 'myzelmolch', stufe: 17, mutation: 0, position: [20, 2, 0], drehung: 0.125,
  };
  const naechster = { ...oentalMolch, id: 'myzelmolch:307:255' };
  const oental = [oentalMolch, naechster];
  assert.equal(mitZuwanderndenVorkommen(oental, undefined, 'oental', kreaturen, feld, keineKollision), oental);
  const bestaetigt = JSON.parse(JSON.stringify([vorlage])) as ZuwanderndesVorkommen[];
  assert.deepEqual(mitZuwanderndenVorkommen(oental, bestaetigt, 'oental', kreaturen, feld, keineKollision), [naechster]);
  const fahlmoos = mitZuwanderndenVorkommen(grund, bestaetigt, 'fahlmoos', kreaturen, feld, keineKollision);
  const verbraucht = lokaleVorkommenVermerke([vorlage.id], 'fahlmoos');
  assert.equal(fahlmoos.at(-1)?.id, vorlage.id);
  assert(verbrauchteIdBleibtVerborgen(fahlmoos, verbraucht));
  assert.equal(wildZustand(vorlage.id, brutmutter.befall, true), 'rein');
  assert.deepEqual(mitZuwanderndenVorkommen(oental, bestaetigt, 'oental', kreaturen, feld, keineKollision), [naechster]);
  const lokalerGeber = grund.find(v => v.kreatur === 'myzelmolch')!;
  const lokal = mitZuwanderndenVorkommen(grund, [
    { ...vorlage, quellId: lokalerGeber.id, quellRegion: 'fahlmoos' },
  ], 'fahlmoos', kreaturen, feld, keineKollision);
  assert(!lokal.some(v => v.id === lokalerGeber.id));
  assert.equal(lokal.at(-1)?.id, vorlage.id);
});

function verbrauchteIdBleibtVerborgen(liste: Vorkommen[], verbraucht: ReadonlySet<string>) {
  // Dieselbe Kennung, die Kreaturen aus der sichtbaren Liste abzieht.
  return liste.filter(v => !verbraucht.has(v.id)).every(v => v.id !== vorlage.id);
}

test('Fremde Region, alte Kennungen, Doppelquelle und physisch ungeeignete Stellen erzeugen keine zweite Kreatur', () => {
  const fuege = (liste: ZuwanderndesVorkommen[], f = feld, k = keineKollision) =>
    mitZuwanderndenVorkommen(vollerBestand, liste, 'fahlmoos', kreaturen, f, k);
  assert.equal(mitZuwanderndenVorkommen(vollerBestand, [vorlage], 'spiegelland', kreaturen, feld, keineKollision), vollerBestand);
  for (const variante of [
    { ...vorlage, region: 'oental' }, { ...vorlage, id: 'myzelmolch:113:200' },
    { ...vorlage, id: 'myzelmolch:heil:1' }, { ...vorlage, x: Infinity },
    { ...vorlage, z: feld.tiefeMeter }, { ...vorlage, quellId: 'myzelmolch:heil:1' },
    { ...vorlage, quellRegion: 'oental', quellId: 'myzelmolch:306:255:region:fahlmoos' },
    { ...vorlage, x: vollerBestand[0].position[0], z: vollerBestand[0].position[2] },
  ]) assert.equal(fuege([variante]), vollerBestand);
  assert.equal(fuege([vorlage], { ...feld, wasserTiefe: () => 1.6 }), vollerBestand);
  assert.equal(fuege([vorlage], feld, { schiebeRaus: (x, z) => [x + 1, z] }), vollerBestand);
  assert.equal(fuege([vorlage, { ...zweiter, quellId: vorlage.quellId }]).length, vollerBestand.length + 1);
  assert.equal(fuege([vorlage, { ...zweiter, x: vorlage.x, z: vorlage.z }]).length, vollerBestand.length + 1);
});

test('Zwei mögliche Nordhang-Donoren verlieren nur ihre alten Plätze und behalten ihre echten Kampfwerte', () => {
  const talWelt = entpackeWelt(lies('public/world/oental.json').welt);
  const talRegion = Region.parse(lies('content/regions/oental.json'));
  const talKreaturen = readdirSync('content/creatures').filter(n => n.endsWith('.json')).sort()
    .map(n => Kreatur.parse(lies('content/creatures/' + n))).filter(k => talRegion.kreaturen.includes(k.id));
  const talFeld = baueHoehenfeld(talWelt, undefined, undefined, talRegion.nahhoehen);
  const talRaster = talWelt.aufloesung - 1;
  const talBestand = regionaleVorkommen(verteileKreaturen(talWelt, talKreaturen,
    (i, j) => [(j/talRaster-.5)*talFeld.breiteMeter, (i/talRaster-.5)*talFeld.tiefeMeter],
    (x, z) => hoeheAufFlaeche(talFeld, x, z), talFeld.breiteMeter, talFeld.tiefeMeter), 'oental');
  const quellIds = ['myzelmolch:14:156', 'myzelmolch:18:94'];
  const flussvater = Regent.parse(lies('content/regenten/flussvater.json'));
  const quellen = quellIds.map(id => {
    const vorkommen = talBestand.find(v => v.id === id);
    assert(vorkommen && wildZustand(vorkommen.id, flussvater.befall, false) === 'befallen');
    return vorkommen;
  });
  const uebergabe = [vorlage, zweiter].map((eintrag, i) => ({
    ...eintrag, quellId: quellen[i].id, stufe: quellen[i].stufe, drehung: quellen[i].drehung,
  }));
  const amNordhang = mitZuwanderndenVorkommen(talBestand, uebergabe, 'oental', talKreaturen, talFeld, keineKollision);
  const imMoor = mitZuwanderndenVorkommen(grund, uebergabe, 'fahlmoos', kreaturen, feld, keineKollision);
  assert.equal(amNordhang.length, talBestand.length - 2);
  assert(quellIds.every(id => !amNordhang.some(v => v.id === id)));
  assert.equal(imMoor.length, grund.length + 2);
  assert.deepEqual(imMoor.slice(-2).map(v => [v.stufe, v.mutation, v.drehung]),
    quellen.map(v => [v.stufe, v.mutation, v.drehung]));
});

test('Ein verbrauchter Zuwanderer hält den Platz für den Nachfolger nicht besetzt, seine Quelle bleibt leer', () => {
  const nachfolger = { ...zweiter, x: vorlage.x, z: vorlage.z };
  const zug = [vorlage, nachfolger];
  const verbraucht = new Set([vorlage.id]);
  const ziel = mitZuwanderndenVorkommen(grund, zug, 'fahlmoos', kreaturen, feld, keineKollision, verbraucht);
  assert(!ziel.some(v => v.id === vorlage.id));
  assert.equal(ziel.filter(v => v.id === nachfolger.id).length, 1);
  const quellen = regionaleVorkommen(zug.map(v => ({ ...grund[0], id: v.quellId })), 'oental');
  const quelle = mitZuwanderndenVorkommen(quellen, zug, 'oental', kreaturen, feld, keineKollision, verbraucht);
  assert.deepEqual(quelle, []);
});
