import { deepStrictEqual, equal, ok } from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { Oekonomie, Ort, Regent, Region, Revierkarte } from '../src/data/schema.js';
import { starteSpiel } from '../src/start.js';
import { regentAbgeschlossen, regentenfortschritt } from '../src/spiel/heilung.js';
import { markenFassung, markenLadung } from '../src/spiel/marke.js';
import { neueRastschreibung } from '../src/spiel/rastschreibung.js';
import { ankunft } from '../src/spiel/region.js';
import { baueRevierwelt, ladungNachRast, masseAus, regelnAus, werteRastAus } from '../src/spiel/reviere.js';
import { ladePlatz, oeffne, schluessel, schreibePlatz, type Ablage, type Fassung } from '../src/spiel/speicherformat.js';
import { ergaenzeStand, LEERER_STAND, type Spielstand } from '../src/spiel/spielstand.js';
import { talIstTrockengefallen, talwandelBeiRast } from '../src/spiel/talwandel.js';
import { entwerteReise, pruefeReise, vermerkeReise } from '../src/spiel/wiederaufnahme.js';
import { koerperFolge } from '../src/spieler/bewegung.js';

function neueAblage() {
  const daten = new Map<string, unknown>();
  const ablage: Ablage = {
    lies: async (k) => structuredClone(daten.get(k)),
    schreibe: async (k, wert) => { daten.set(k, structuredClone(wert)); },
    schluessel: async () => [...daten.keys()],
    sicherePaar: async (aktuell, rast, huelle, raste) => {
      const transaktion = new Map(daten);
      transaktion.set(aktuell, structuredClone(huelle));
      if (raste || !transaktion.has(rast)) transaktion.set(rast, structuredClone(huelle));
      if (warte) await warte;
      for (const [k, h] of transaktion) daten.set(k, h);
    },
  };
  let warte: Promise<void> | null = null;
  const abgeschlossen: Array<'erfolg' | 'fehler'> = [];
  const neueSchreibfolge = () => neueRastschreibung(async (stand, opt) => {
    try {
      const ergebnis = await schreibePlatz(ablage, 1, stand, opt);
      abgeschlossen.push(ergebnis.ok ? 'erfolg' : 'fehler');
      return ergebnis.ok;
    } catch {
      abgeschlossen.push('fehler');
      return false;
    }
  });
  const fassung = async (art: Fassung) => {
    const ergebnis = oeffne(await ablage.lies(schluessel(1, art)), ergaenzeStand);
    equal(ergebnis.art, 'ok');
    if (ergebnis.art !== 'ok') throw new Error('Fassung fehlt');
    return ergebnis.huelle.spiel;
  };
  return {
    ablage, abgeschlossen, speichere: neueSchreibfolge(), neueSchreibfolge, fassung,
    halteTransaktion() {
      let bestaetigen!: () => void;
      let abbrechen!: (fehler: Error) => void;
      warte = new Promise<void>((erfolg, fehler) => { bestaetigen = erfolg; abbrechen = fehler; });
      return {
        abbrechen: () => { warte = null; abbrechen(new Error('Rasttransaktion abgebrochen')); },
        bestaetigen: () => { warte = null; bestaetigen(); },
      };
    },
  };
}

const sieg: Spielstand = { ...LEERER_STAND, regenten: ['flussvater'], beutel: {} };
const regulaereRast = { rast: true, schliesstTalwandelAb: true };

test('Rastabbruch lässt beide Fassungen nass, auch nach eingereihtem und anschließendem Autosave', async () => {
  const a = neueAblage();
  await a.speichere(sieg);
  const positionBeiRast: Spielstand = { ...sieg, position: [1, 2] };
  const sperre = a.halteTransaktion();
  let veroeffentlicht = false;
  const rast = a.speichere(positionBeiRast, {
    ...regulaereRast, beiErfolg: () => { veroeffentlicht = true; },
  });
  const imLauf = a.speichere({ ...sieg, position: [3, 4] });
  equal(veroeffentlicht, false);
  equal(talIstTrockengefallen(await a.fassung('aktuell')), false);
  equal(talIstTrockengefallen(await a.fassung('rast')), false);
  sperre.abbrechen();
  await Promise.all([rast, imLauf]);
  equal(veroeffentlicht, false);
  deepStrictEqual((await a.fassung('aktuell')).position, [3, 4]);
  deepStrictEqual(a.abgeschlossen, ['erfolg', 'fehler', 'erfolg']);
  await a.speichere({ ...sieg, position: [5, 6] });
  equal(talIstTrockengefallen(await a.fassung('aktuell')), false);
  equal(talIstTrockengefallen(await a.fassung('rast')), false);
  deepStrictEqual((await a.fassung('aktuell')).position, [5, 6]);
  deepStrictEqual((await a.fassung('rast')).position, sieg.position);

  const erneuteRast: Spielstand = { ...sieg, region: 'fahlmoos', position: [7, 8] };
  await a.speichere(erneuteRast, {
    ...regulaereRast, beiErfolg: (stand) => { veroeffentlicht = talIstTrockengefallen(stand); },
  });
  equal(veroeffentlicht, true);
  deepStrictEqual(await a.fassung('aktuell'), await a.fassung('rast'));
  equal((await a.fassung('rast')).region, 'fahlmoos');
  equal(talIstTrockengefallen(await a.fassung('rast')), true);
  equal(erneuteRast.talwandel, undefined);
});

test('bestätigte Rast wechselt vor einem gleichzeitig wartenden Autosave und bleibt nach Wiederholung trocken', async () => {
  const a = neueAblage();
  await a.speichere(sieg);
  const sperre = a.halteTransaktion();
  let markerBeiErfolg: boolean | undefined;
  const rast = a.speichere({ ...sieg, position: [3, 2] }, {
    ...regulaereRast, beiErfolg: (stand) => { markerBeiErfolg = stand.talwandel; },
  });
  const auto = a.speichere({ ...sieg, position: [5, 4] });
  equal(markerBeiErfolg, undefined);
  sperre.bestaetigen();
  await Promise.all([rast, auto]);
  equal(markerBeiErfolg, true);
  equal(talIstTrockengefallen(await a.fassung('rast')), true);
  equal(talIstTrockengefallen(await a.fassung('aktuell')), true);
  deepStrictEqual((await a.fassung('aktuell')).position, [5, 4]);
  deepStrictEqual((await a.fassung('rast')).position, [3, 2]);

  const geladen = await ladePlatz(a.ablage, 1, ergaenzeStand);
  if (geladen.art !== 'geladen') throw new Error('Rast nicht geladen');
  const neuGeladen = neueRastschreibung(async (stand, opt) => (await schreibePlatz(a.ablage, 1, stand, opt)).ok);
  await neuGeladen(geladen.stand, regulaereRast);
  equal(talIstTrockengefallen(await a.fassung('aktuell')), true);
  equal(talIstTrockengefallen(await a.fassung('rast')), true);
});

test('echter v1-Altstand mit ergänzt gespieltem Sieg und Heilung wartet auf die erste reguläre Rast', async () => {
  const a = neueAblage();
  const v1 = JSON.parse(readFileSync(new URL('./staende/v1-frueh-ohne-neue-felder.json', import.meta.url), 'utf8'));
  const geheilt = ['flussvater'];
  const beutel = { harzverband: 2 };
  await a.ablage.schreibe('aktuell', { ...v1, regenten: sieg.regenten, geheilt, beutel });
  const l = await ladePlatz(a.ablage, 1, ergaenzeStand);
  if (l.art !== 'geladen') throw new Error('Altstand nicht geladen');
  equal(l.vonVersion, 1);
  equal(talIstTrockengefallen(l.stand), false);
  await a.speichere(l.stand, { rast: true });
  equal(talIstTrockengefallen(await a.fassung('rast')), false);
  await a.speichere(l.stand, regulaereRast);
  for (const fassung of ['aktuell', 'rast'] as const) {
    const stand = await a.fassung(fassung);
    equal(talIstTrockengefallen(stand), true);
    deepStrictEqual(stand.geheilt, geheilt);
    deepStrictEqual(stand.beutel, beutel);
  }
});

test('reguläre Rast vor Sieg und bloßes Speichern des Siegs ändern den Marker nicht', async () => {
  const a = neueAblage();
  await a.speichere(LEERER_STAND, regulaereRast);
  await a.speichere(sieg);
  equal(talIstTrockengefallen(await a.fassung('rast')), false);
  equal(talIstTrockengefallen(await a.fassung('aktuell')), false);
  equal((await a.fassung('aktuell')).regenten.includes('flussvater'), true);
});

test('Schemafehler und fehlende Paartransaktion veröffentlichen keinen Wandel', async () => {
  const a = neueAblage();
  await a.speichere(sieg);
  await a.speichere({ ...sieg, fragmente: [''] }, {
    ...regulaereRast, beiErfolg: () => { throw new Error('Ungültiger Stand veröffentlicht'); },
  });
  const { sicherePaar: _, ...einzeln } = a.ablage;
  const ergebnis = await schreibePlatz(einzeln, 1, { ...sieg, talwandel: true }, { rast: true });
  equal(ergebnis.ok, false);
  equal(talIstTrockengefallen(await a.fassung('aktuell')), false);
  equal(talIstTrockengefallen(await a.fassung('rast')), false);
});

const liesInhalt = (pfad: string): unknown => JSON.parse(readFileSync(new URL('../content/' + pfad, import.meta.url), 'utf8'));

async function geladeneFassung(ablage: Ablage, nurLesen = false) {
  const ladung = await ladePlatz(ablage, 1, ergaenzeStand, new Date(), nurLesen);
  if (ladung.art !== 'geladen') throw Error('Fixture-Stand konnte nicht geladen werden');
  return ladung;
}

test('Flussvater → Torfstadel → Œntal: bestätigte erste Rast übersteht Tod, Rückreise und Wiederaufnahme', async () => {
  const a = neueAblage();
  const oental = Region.parse(liesInhalt('regions/oental.json'));
  const fahlmoos = Region.parse(liesInhalt('regions/fahlmoos.json'));
  const torfstadel = Ort.parse(liesInhalt('orte/torfstadel.json'));
  const flussvater = Regent.parse(liesInhalt('regenten/flussvater.json'));
  const revierwelt = baueRevierwelt([Revierkarte.parse(liesInhalt('reviere/oental.json'))], [oental, fahlmoos]);
  const regeln = regelnAus(Oekonomie.parse(liesInhalt('oekonomie.json')));
  equal(torfstadel.region, fahlmoos.id);
  equal(torfstadel.art, 'zuflucht');

  const sieg = regentenfortschritt(flussvater, LEERER_STAND, 'sieg');
  ok(sieg);
  await a.speichere({ ...LEERER_STAND, ...sieg });
  equal(talIstTrockengefallen(await a.fassung('aktuell')), false);

  const weiter = async (ziel: typeof fahlmoos) => {
    const stand = (await geladeneFassung(a.ablage)).stand;
    const sitzung = new Map<string, string>();
    const ablage = {
      getItem: (k: string) => sitzung.get(k) ?? null,
      setItem: (k: string, v: string) => { sitzung.set(k, v); },
      removeItem: (k: string) => { sitzung.delete(k); },
    };
    const adresse = new URL('/?region=' + ziel.id, 'https://brachland.test');
    adresse.search = vermerkeReise(ablage, adresse, { platz: 1, von: stand.region, nach: ziel.id }, 'fixture-reise');
    const reise = pruefeReise(ablage, adresse, { platz: 1, standregion: stand.region, nach: ziel.id });
    ok(reise);
    equal(reise.art, 'offen');
    const { breite, tiefe } = masseAus(ziel.bbox);
    const position = ankunft(ziel, stand.region, breite, tiefe);
    const speichere = a.neueSchreibfolge();
    await speichere({ ...stand, region: ziel.id, position }, {
      beiErfolg: () => entwerteReise(ablage, reise),
    });
    equal(pruefeReise(ablage, adresse, { platz: 1, standregion: ziel.id, nach: ziel.id }), undefined);
    return { speichere, position };
  };

  const fahrtInsMoor = await weiter(fahlmoos);
  const vorRast = (await geladeneFassung(a.ablage)).stand;
  equal(vorRast.region, fahlmoos.id);
  equal(talIstTrockengefallen(vorRast), false);
  const [sued, west, nord, ost] = fahlmoos.bbox;
  const { breite, tiefe } = masseAus(fahlmoos.bbox);
  const [lat, lon] = torfstadel.ort;
  const positionBeiRast: Spielstand['position'] = [
    ((lon - west) / (ost - west) - 0.5) * breite,
    ((nord - lat) / (nord - sued) - 0.5) * tiefe,
  ];
  const { reviere } = werteRastAus(revierwelt, vorRast, regeln, { geheilt: vorRast.geheilt.includes(fahlmoos.regent) });
  const ladung = ladungNachRast({
    ladung: markenLadung(vorRast), fassung: markenFassung(vorRast), zuflucht: true, ruhig: false,
  }, regeln);
  const raststand: Spielstand = {
    ...vorRast, position: positionBeiRast, letzteZuflucht: torfstadel.id, reviere, marke: { ladung },
  };
  const sperre = a.halteTransaktion();
  const veroeffentlicht: Spielstand[] = [];
  const rast = fahrtInsMoor.speichere(raststand, {
    ...regulaereRast, beiErfolg: stand => { veroeffentlicht.push(stand); },
  });
  equal(veroeffentlicht.length, 0);
  equal(talIstTrockengefallen(await a.fassung('aktuell')), false);
  equal(talIstTrockengefallen(await a.fassung('rast')), false);
  sperre.bestaetigen();
  await rast;

  const bestaetigt = await a.fassung('rast');
  deepStrictEqual(veroeffentlicht, [bestaetigt]);
  deepStrictEqual(await a.fassung('aktuell'), bestaetigt);
  equal(bestaetigt.letzteZuflucht, torfstadel.id);
  equal(bestaetigt.reviere.rasten, vorRast.reviere.rasten + 1);
  deepStrictEqual(bestaetigt.geheilt, [], 'Der frühe Sieg genügt');
  equal(talwandelBeiRast(bestaetigt), null);

  // Im selben Gebiet führt der Körperpfad zum Torfstadel. Die nächste normale
  // Schreibung übernimmt die Aufwachposition und erhält die Rastfassung.
  equal(koerperFolge(0, null), 'aufwachen');
  const [ax, az] = torfstadel.aufwachen ?? [2, 2];
  const aufwachposition: Spielstand['position'] = [positionBeiRast[0] + ax, positionBeiRast[1] + az];
  const geladenImMoor = (await geladeneFassung(a.ablage)).stand;
  await a.neueSchreibfolge()({ ...geladenImMoor, position: aufwachposition });
  const nachTod = (await geladeneFassung(a.ablage)).stand;
  deepStrictEqual(nachTod.position, aufwachposition);
  equal(nachTod.talwandel, true);
  deepStrictEqual(await a.fassung('rast'), bestaetigt);

  const rueckreise = await weiter(oental);
  const nachRueckreise = (await geladeneFassung(a.ablage)).stand;
  equal(nachRueckreise.region, oental.id);
  equal(nachRueckreise.talwandel, true);
  equal(nachRueckreise.letzteZuflucht, torfstadel.id);
  deepStrictEqual(nachRueckreise.position, rueckreise.position);
  equal(talwandelBeiRast(nachRueckreise), null);
  deepStrictEqual(await a.fassung('rast'), bestaetigt);

  const adresse = new URL('https://brachland.test/');
  const fortsetzen = () => starteSpiel(adresse, async () => (await geladeneFassung(a.ablage, true)).stand.region,
    async id => id === fahlmoos.id, pfad => { adresse.search = new URL(pfad, adresse).search; }, async () => {});
  await fortsetzen();
  equal(adresse.search, '');

  await a.ablage.schreibe(schluessel(1, 'aktuell'), { kaputt: true });
  const rueckfall = await geladeneFassung(a.ablage);
  equal(rueckfall.fassung, 'rast');
  deepStrictEqual(rueckfall.stand, bestaetigt);
  await fortsetzen();
  equal(adresse.search, '?region=fahlmoos');
});

for (const [name, nachweis] of [
  ['technischem Siegschlüssel', { besiegt: ['regent:flussvater'] }],
  ['vorhandener Heilung', { geheilt: ['flussvater'] }],
] as const) {
  test('Altstand mit ' + name + ' wechselt erst bei regulärer Rast im Fahlmoos', async () => {
    const v1 = JSON.parse(readFileSync(new URL('./staende/v1-frueh-ohne-neue-felder.json', import.meta.url), 'utf8'));
    const a = neueAblage();
    await a.ablage.schreibe('aktuell', { ...v1, region: 'fahlmoos', ...nachweis });
    const stand = (await geladeneFassung(a.ablage)).stand;
    deepStrictEqual(stand.regenten, []);
    equal(regentAbgeschlossen('flussvater', stand), true);
    await a.speichere({ ...stand, letzteZuflucht: 'torfstadel' }, { rast: true });
    equal(talIstTrockengefallen(await a.fassung('rast')), false);
    await a.speichere({ ...stand, letzteZuflucht: 'torfstadel' }, regulaereRast);
    for (const fassung of ['aktuell', 'rast'] as const) {
      const geladen = await a.fassung(fassung);
      equal(geladen.talwandel, true, JSON.stringify(nachweis));
      equal(geladen.region, 'fahlmoos');
      equal(geladen.letzteZuflucht, 'torfstadel');
      equal(talwandelBeiRast(geladen), null);
    }
  });
}
