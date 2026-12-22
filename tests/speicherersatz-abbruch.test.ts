import { deepStrictEqual, rejects, strictEqual } from 'node:assert/strict';
import { test } from 'node:test';
import {
  ALTER_SCHLUESSEL, beginneNeu, ladePlatz, schluessel, verpacke, type Ablage,
} from '../src/spiel/speicherformat.js';
import { ergaenzeStand, LEERER_STAND } from '../src/spiel/spielstand.js';

const platz = 2;
const aktuell = schluessel(platz, 'aktuell');
const rast = schluessel(platz, 'rast');
const vorher = new Date('2026-12-16T08:00:00Z');
const jetzt = new Date('2026-12-16T09:00:00Z');
const alterStand = verpacke({ ...LEERER_STAND, position: [10, 20] }, vorher);
const alterRaststand = verpacke({ ...LEERER_STAND, position: [5, 15] }, vorher);
const neuerStand = verpacke({ ...LEERER_STAND, position: [30, 40] }, jetzt);
const schreibfehler = new Error('Fixture: Schreiben der Rast fehlgeschlagen');

function ablageMitRastfehler(fehlerBei = rast) {
  const daten = new Map<string, unknown>([[aktuell, alterStand], [rast, alterRaststand]]);
  let fehlerAusloesen = true;
  function pruefeSchreiben(k: string) {
    if (k === fehlerBei && fehlerAusloesen) throw schreibfehler;
  }
  const ablage: Ablage = {
    lies: async k => structuredClone(daten.get(k)),
    schreibe: async (k, wert) => {
      pruefeSchreiben(k);
      daten.set(k, structuredClone(wert));
    },
    sicherePaar: async (kAktuell, kRast, huelle, raste) => {
      const mussRastSchreiben = raste || !daten.has(kRast);
      if (mussRastSchreiben) pruefeSchreiben(kRast);
      daten.set(kAktuell, structuredClone(huelle));
      if (mussRastSchreiben) daten.set(kRast, structuredClone(huelle));
    },
    schluessel: async () => [...daten.keys()],
  };
  return { ablage, fehlerAufheben: () => { fehlerAusloesen = false; } };
}

test('Nach gescheitertem Ersetzen bleiben beide Fassungen des alten Spiels ladbar', async () => {
  const { ablage } = ablageMitRastfehler();
  await rejects(beginneNeu(ablage, platz, neuerStand.spiel, jetzt), schreibfehler);

  const ladung = await ladePlatz(ablage, platz, ergaenzeStand, jetzt);
  strictEqual(ladung.art, 'geladen');
  deepStrictEqual(ladung.stand.position, alterStand.spiel.position,
    'Nach gemeldetem Schreibfehler muss Fortsetzen die bisherige Position laden');
  deepStrictEqual(await ablage.lies(rast), alterRaststand);
});

test('Nach wegfallendem Schreibfehler ersetzt ein erneuter Versuch beide Fassungen', async () => {
  const { ablage, fehlerAufheben } = ablageMitRastfehler();
  await rejects(beginneNeu(ablage, platz, neuerStand.spiel, jetzt), schreibfehler);
  fehlerAufheben();

  deepStrictEqual(await beginneNeu(ablage, platz, neuerStand.spiel, jetzt), { ok: true });
  deepStrictEqual(await ablage.lies(aktuell), neuerStand);
  deepStrictEqual(await ablage.lies(rast), neuerStand);
});

test('Abbruch der Übernahme eines Altstands hinterlässt keinen halben Platz', async () => {
  const { ablage, fehlerAufheben } = ablageMitRastfehler(schluessel(1, 'rast'));
  const alt = { ...alterStand.spiel, version: 1 };
  await ablage.schreibe(ALTER_SCHLUESSEL, alt);
  await rejects(ladePlatz(ablage, 1, ergaenzeStand, jetzt), schreibfehler);
  strictEqual(await ablage.lies(schluessel(1, 'aktuell')), undefined);
  strictEqual(await ablage.lies(schluessel(1, 'rast')), undefined);
  fehlerAufheben();
  const ladung = await ladePlatz(ablage, 1, ergaenzeStand, jetzt);
  strictEqual(ladung.art, 'geladen');
  strictEqual(ladung.fassung, 'alt');
  deepStrictEqual(await ablage.lies(ALTER_SCHLUESSEL), alt);
  deepStrictEqual(await ablage.lies(schluessel(1, 'aktuell')), await ablage.lies(schluessel(1, 'rast')));
});
