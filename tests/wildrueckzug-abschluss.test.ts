import { deepStrictEqual, ok, strictEqual } from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { Oekonomie, Region, Revierkarte } from '../src/data/schema.js';
import { REINIGEN, SCHRITT, neueMarke, setzeReinigenAn, simuliere } from '../src/kampf/echtzeit.js';
import { baueKampfwelt } from '../src/kampf/gegnerregister.js';
import { neuerKampfabschluss, type Kampfmeldung } from '../src/kampf/kampfabschluss.js';
import { kampfbericht } from '../src/kampf/kampfende.js';
import { folgenDerBegegnung } from '../src/spiel/begegnungen.js';
import { reviereBeiRast } from '../src/spiel/fahlmoos-zuwanderung.js';
import { markenFassung, markenLadung } from '../src/spiel/marke.js';
import { neueRastschreibung } from '../src/spiel/rastschreibung.js';
import { baueRevierwelt, ladungNachRast, regelnAus, revierZustaende, vermerkeBegegnung } from '../src/spiel/reviere.js';
import { ladePlatz, schluessel, schreibePlatz, type Ablage } from '../src/spiel/speicherformat.js';
import { LEERER_STAND, ergaenzeStand, type Spielstand } from '../src/spiel/spielstand.js';
import { regionaleVorkommenId } from '../src/world/vorkommen-id.js';

const lies = (pfad: string) => JSON.parse(readFileSync(new URL('../content/' + pfad, import.meta.url), 'utf8'));
const region = Region.parse(lies('regions/fahlmoos.json'));
const revierwelt = baueRevierwelt([Revierkarte.parse(lies('reviere/fahlmoos.json'))], [region]);
const regeln = regelnAus(Oekonomie.parse(lies('oekonomie.json')));
const tier = regionaleVorkommenId('myzelmolch:7:1', region.id);
const gesehen = ['myzelmolch'];
const basis: Spielstand = { ...LEERER_STAND, region: region.id, position: [1, 0],
  letzteZuflucht: 'torfstadel', marke: { ladung: 2 }, beutel: { kraeutersud: 3 } };
const rahmen = { begegnung: tier, vorkommen: tier, region: region.id, zeit: 2 };

function begegne(stand = basis) {
  const kampf = baueKampfwelt(1, 0, 0, ['myzelmolch'], false, [0, 0]);
  kampf.friedlich = true;
  kampf.marke = neueMarke();
  kampf.marke.ladung = markenLadung(stand);
  const abschluss = neuerKampfabschluss();
  abschluss.bindeLeser(() => kampfbericht(kampf, ['myzelmolch']));
  return { kampf, abschluss };
}

test('Offener Einzelwildkampf endet nach dem Bild genau einmal als Rückzug', async () => {
  const { kampf, abschluss } = begegne();
  const bericht = kampfbericht(kampf, ['myzelmolch']);
  const uebernommen: Kampfmeldung[] = [];
  const melden = (meldung: Kampfmeldung) => {
    const ende = abschluss.uebernimm(meldung);
    if (!ende) return;
    uebernommen.push(meldung);
    deepStrictEqual(ende, { sieg: false, bericht });
    const folgen = folgenDerBegegnung(basis, bericht, rahmen);
    deepStrictEqual(folgen.stand, basis);
    deepStrictEqual(folgen.ereignisse, []);
  };
  abschluss.meldeRueckzug(() => true, melden);
  abschluss.meldeRueckzug(() => true, melden);
  deepStrictEqual(uebernommen, []);
  await Promise.resolve();
  deepStrictEqual(uebernommen, [{ art: 'rueckzug' }]);
  strictEqual(abschluss.uebernimm({ art: 'regulaer', sieg: false, bericht }), undefined);
  strictEqual(abschluss.durchUmweltBeendet(), false);
});

test('Eine später im Bild gefallene Spielerin bleibt eine reguläre Niederlage', async () => {
  const { kampf, abschluss } = begegne();
  let meldungen = 0;
  abschluss.meldeRueckzug(() => kampf.spielerin.phase !== 'gefallen', () => { meldungen++; });
  kampf.spielerin.phase = 'gefallen';
  await Promise.resolve();
  strictEqual(meldungen, 0);
  const bericht = kampfbericht(kampf, ['myzelmolch']);
  deepStrictEqual(abschluss.uebernimm({ art: 'regulaer', sieg: false, bericht }), { sieg: false, bericht });
});

test('Umweltniederlage im selben Bild bewahrt echte Reinigung und verbrauchte Ladung bis zur Rast', async () => {
  const { kampf, abschluss } = begegne();
  const molch = kampf.gegner[0];
  molch.leben = molch.werte.lebenMax * REINIGEN.schwelle * 0.9;
  for (let versuch = 0; versuch < 8 && molch.ausgang !== 'gereinigt'; versuch++) {
    molch.phase = 'betaeubt'; molch.zeit = 0; molch.betaeubtFuer = 0.01;
    strictEqual(setzeReinigenAn(kampf, molch.id), true);
    for (let zeit = 0; zeit < 2; zeit += SCHRITT) simuliere(kampf, SCHRITT);
  }
  strictEqual(molch.ausgang, 'gereinigt');
  ok(molch.leben > 0);
  ok(kampf.marke && kampf.marke.ladung < basis.marke.ladung);

  let rueckzuege = 0;
  abschluss.meldeRueckzug(() => true, () => { rueckzuege++; });
  const ende = abschluss.uebernimm({ art: 'umwelt' });
  strictEqual(ende?.sieg, false);
  ok(ende.bericht);
  strictEqual(ende.bericht.sieg, false);
  strictEqual(ende.bericht.markenLadung, kampf.marke.ladung);
  await Promise.resolve();
  strictEqual(rueckzuege, 0);
  strictEqual(abschluss.uebernimm({ art: 'umwelt' }), undefined);

  const folgen = folgenDerBegegnung(basis, ende.bericht, rahmen);
  strictEqual(folgen.ereignisse.length, 1);
  const meldung = folgen.ereignisse[0];
  const danach = vermerkeBegegnung({ ...folgen.stand, gesehen }, meldung);
  strictEqual(vermerkeBegegnung(danach, meldung), danach);

  const roh = new Map<string, unknown>();
  const ablage: Ablage = {
    lies: async k => structuredClone(roh.get(k)),
    schreibe: async (k, wert) => { roh.set(k, structuredClone(wert)); },
    schluessel: async () => [...roh.keys()],
    sicherePaar: async (aktuell, rast, huelle, raste) => {
      roh.set(aktuell, structuredClone(huelle));
      if (raste || !roh.has(rast)) roh.set(rast, structuredClone(huelle));
    },
  };
  const schreiben = neueRastschreibung(async (stand, opt) => {
    const aus = await schreibePlatz(ablage, 1, stand, opt);
    ok(aus.ok, aus.ok ? '' : aus.grund);
    return aus.ok;
  });
  async function laden() {
    const geladen = await ladePlatz(ablage, 1, ergaenzeStand);
    ok(geladen.art === 'geladen');
    return geladen.stand;
  }
  await schreiben(basis, { rast: true });
  const alteRast = roh.get(schluessel(1, 'rast'));
  await schreiben(danach);
  deepStrictEqual(roh.get(schluessel(1, 'rast')), alteRast);

  const nachNiederlage = await laden();
  strictEqual(nachNiederlage.marke.ladung, kampf.marke.ladung);
  const zweiterMolch = begegne(nachNiederlage);
  const zweiteKennung = regionaleVorkommenId('myzelmolch:7:2', region.id);
  let nachRueckzug: Spielstand | undefined;
  zweiterMolch.abschluss.meldeRueckzug(() => true, meldung => {
    const aus = zweiterMolch.abschluss.uebernimm(meldung);
    ok(aus?.bericht);
    strictEqual(aus.sieg, false);
    const rueckzug = folgenDerBegegnung(nachNiederlage, aus.bericht, {
      ...rahmen, begegnung: zweiteKennung, vorkommen: zweiteKennung,
    });
    deepStrictEqual(rueckzug.ereignisse, []);
    nachRueckzug = rueckzug.stand;
  });
  await Promise.resolve();
  ok(nachRueckzug);
  deepStrictEqual(nachRueckzug, nachNiederlage);
  await schreiben(nachRueckzug);

  const vorRast = await laden();
  strictEqual(vorRast.marke.ladung, kampf.marke.ladung);
  const fassung = markenFassung(vorRast);
  const ladung = ladungNachRast({ ladung: markenLadung(vorRast), fassung, zuflucht: true, ruhig: false }, regeln);
  await schreiben({ ...vorRast, marke: { ladung } }, {
    rast: true, berechneReviere: bereit => reviereBeiRast(revierwelt, regeln, bereit, region.regent),
  });
  const nachRast = await laden();
  strictEqual(nachRast.marke.ladung, fassung);
  strictEqual(nachRast.reviere.rasten, vorRast.reviere.rasten + 1);
  deepStrictEqual(roh.get(schluessel(1, 'aktuell')), roh.get(schluessel(1, 'rast')));
  for (const stand of [vorRast, nachRast]) {
    deepStrictEqual(stand.gereinigt, [tier]);
    deepStrictEqual(stand.besiegt, basis.besiegt);
    deepStrictEqual(stand.beutel, basis.beutel);
    deepStrictEqual(stand.gesehen, gesehen);
    strictEqual(stand.begegnungen.length, 1);
    strictEqual([...revierZustaende(revierwelt, stand).values()].reduce((summe, r) => summe + r.gereinigt, 0), 1);
  }
});

test('Ohne Bericht oder nach einem echten Abschluss darf Rückzug den Leser nicht verbrauchen', () => {
  const { kampf, abschluss } = begegne();
  kampf.gegner[0].phase = 'gefallen';
  const bericht = kampfbericht(kampf, ['myzelmolch']);
  strictEqual(abschluss.uebernimm({ art: 'rueckzug' }), undefined);
  deepStrictEqual(abschluss.uebernimm({ art: 'regulaer', sieg: true, bericht }), { sieg: true, bericht });
  const ohneLeser = neuerKampfabschluss();
  strictEqual(ohneLeser.uebernimm({ art: 'rueckzug' }), undefined);
  deepStrictEqual(ohneLeser.uebernimm({ art: 'umwelt' }), { sieg: false, bericht: undefined });
});

test('Beim Szenentausch verfällt der angekündigte Rückzug des alten Lesers', async () => {
  const { kampf, abschluss } = begegne();
  const lesen = () => kampfbericht(kampf, ['myzelmolch']);
  const abmelden = abschluss.bindeLeser(lesen);
  let meldungen = 0;
  abschluss.meldeRueckzug(() => true, () => { meldungen++; });
  abmelden();
  abschluss.bindeLeser(lesen);
  await Promise.resolve();
  strictEqual(meldungen, 0);
  strictEqual(abschluss.uebernimm({ art: 'umwelt' })?.bericht?.gegner[0].ausgang, 'steht');
});
