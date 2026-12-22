import { deepStrictEqual, notStrictEqual, ok, strictEqual } from 'node:assert/strict';
import { test } from 'node:test';
import { neuerKampfabschluss } from '../src/kampf/kampfabschluss.js';
import { kampfbericht } from '../src/kampf/kampfende.js';
import { FUCHS, SPIELERIN, WOLF, neueMarke, neuerKaempfer, type Kampfwelt } from '../src/kampf/echtzeit.js';

function kampf(): Kampfwelt {
  const rein = neuerKaempfer('fuchs-1', FUCHS, 120, 45);
  rein.phase = 'gefallen';
  rein.ausgang = 'gereinigt';
  const steht = neuerKaempfer('wolf-2', WOLF, 123, 46);
  const marke = neueMarke();
  marke.ladung = 1;
  return { spielerin: neuerKaempfer('spielerin', SPIELERIN, 123, 48), gegner: [rein, steht], marke, ziel: null };
}

test('Umweltniederlage liest den tatsächlichen Zwischenstand einmal und verbraucht die Instanz', () => {
  const welt = kampf();
  const abschluss = neuerKampfabschluss();
  let gelesen = 0;
  abschluss.bindeLeser(() => {
    gelesen++;
    return kampfbericht(welt, ['fuchs', 'wolf']);
  });
  const uebernommen = abschluss.uebernimm({ art: 'umwelt' });
  strictEqual(uebernommen?.sieg, false);
  ok(uebernommen.bericht);
  strictEqual(uebernommen.bericht.markenLadung, 1);
  deepStrictEqual(uebernommen.bericht.gegner.map(g => g.ausgang), ['gereinigt', 'steht']);
  welt.gegner[1].phase = 'gefallen';
  welt.marke!.ladung = 0;
  const spaet = kampfbericht(welt, ['fuchs', 'wolf']);
  strictEqual(abschluss.uebernimm({ art: 'regulaer', sieg: true, bericht: spaet }), undefined);
  strictEqual(abschluss.uebernimm({ art: 'umwelt' }), undefined);
  strictEqual(abschluss.durchUmweltBeendet(), true);
  deepStrictEqual(uebernommen.bericht.gegner.map(g => g.ausgang), ['gereinigt', 'steht']);
  strictEqual(gelesen, 1);
});

test('Eine richtige reguläre Meldung gewinnt ohne Abfrage des Lesers', () => {
  const welt = kampf();
  welt.gegner[1].phase = 'gefallen';
  const bericht = kampfbericht(welt, ['fuchs', 'wolf']);
  const abschluss = neuerKampfabschluss();
  abschluss.bindeLeser(() => { throw Error('Konkurrierender Zustandsabruf'); });
  deepStrictEqual(abschluss.uebernimm({ art: 'regulaer', sieg: true, bericht }), { sieg: true, bericht });
  strictEqual(abschluss.uebernimm({ art: 'umwelt' }), undefined);
  strictEqual(abschluss.durchUmweltBeendet(), false);
});

test('Leser und Bereinigung gehören zur Instanz und zur konkreten Registrierung', () => {
  const erste = neuerKampfabschluss();
  const zweite = neuerKampfabschluss();
  notStrictEqual(erste.kennung, zweite.kennung);
  const bericht = kampfbericht(kampf(), ['fuchs', 'wolf']);
  const lese = () => bericht;
  erste.bindeLeser(() => { throw Error('Leser der falschen Instanz'); });
  const alteBereinigung = zweite.bindeLeser(lese);
  zweite.bindeLeser(lese);
  alteBereinigung();
  strictEqual(zweite.uebernimm({ art: 'umwelt' })?.bericht?.markenLadung, 1);
});

test('Fehlender, noch leerer und abgemeldeter Leser ergeben eine Niederlage ohne Bericht', () => {
  const fehlt = neuerKampfabschluss();
  const leer = neuerKampfabschluss();
  const unmontiert = neuerKampfabschluss();
  leer.bindeLeser(() => undefined);
  const loese = unmontiert.bindeLeser(() => { throw Error('Unmontierter Kampfplatz'); });
  loese();
  for (const abschluss of [fehlt, leer, unmontiert]) {
    const ende = abschluss.uebernimm({ art: 'umwelt' });
    strictEqual(ende?.sieg, false);
    strictEqual(ende?.bericht, undefined);
    strictEqual(abschluss.uebernimm({ art: 'umwelt' }), undefined);
  }
});
