/** D1576–D1580. Eigener Prozess für die Schalter beim Spielstart. */
import assert from 'node:assert/strict';
import { ladeSpielinhalte } from '../tools/spielwelt.js';
import { test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Oekonomie, Stoff } from '../src/data/schema.js';
import type { Spielstand } from '../src/spiel/spielstand.js';
import belohnungen from '../content/belohnungen.json';
import wirtschaft from '../content/oekonomie.json';

Object.defineProperty(globalThis, 'location', { value: new URL('http://localhost/?ausruestung=1'), configurable: true });
const { AUSRUESTUNG_AN, schalterAn } = await import('../src/spiel/region.js');
const { spielstartAdresse, istStartsuche } = await import('../src/spieler/controller.js');
const { GEHEN, BEWEGUNG } = await import('../src/spieler/tempo.js');
const { lenkeMitLast, hangtempo } = await import('../src/spieler/wegphysik.js');
const { kaelteSchritt, neueKaelte, kaelteLeben } = await import('../src/spieler/bewegung.js');
const { SCHLEICHEN_AN, wahrnehmung, wolfsreiz } = await import('../src/spiel/schleichen.js');
const { FUNDE_AN, kleiderfunde, nimmFunde } = await import('../src/spiel/funde.js');
const { FUNDWAFFEN_AN, fehlendeWaffen, uebergabe } = await import('../src/spiel/fundwaffen.js');
const { TAUSCH_AN, tausche } = await import('../src/spiel/tausch.js');
const { KLEIDUNG_AN, kleiderlast, kleidungswerte, Kleidernaesse, getragen, istTragbar, ziehe } = await import('../src/spiel/kleidung.js');
const { ergaenzeStand, LEERER_STAND } = await import('../src/spiel/spielstand.js');
const { oeffne, verpacke } = await import('../src/spiel/speicherformat.js');
const { fasseKern, fassungBei, waehleAngebot } = await import('../src/spiel/schmiede.js');
const { SPIELERIN, UEBUNGSGEGNER, loeseTreffer, neuerKaempfer, WAFFEN } = await import('../src/kampf/echtzeit.js');
const { BeutelReiter } = await import('../src/ui/MenueBeutel.js');

const { GEGENSTAENDE: waren, FRAGMENTE: stellen } = await ladeSpielinhalte();
const stoffe = kleiderfunde(stellen, waren.values());
const funde = [...stellen.values(), ...stoffe];
const stand = (neu: Partial<Spielstand> = {}): Spielstand => ({ ...LEERER_STAND, ...neu });
const an = (id: string) => kleidungswerte({ beutel: { [id]: 1 }, kleidung: id }, waren);
const nahe = (ist: number, soll: number) => assert.ok(Math.abs(ist - soll) < 1e-10, ist + ' statt ' + soll);

test('Ein Schalter ab Spielstart, keine Freischaltung durch eine andere Probe', () => {
  for (const suche of ['', '?kleidung=1', '?ausruestung=0', '?ausruestung=ja']) assert(!schalterAn('ausruestung', suche));
  assert(AUSRUESTUNG_AN && KLEIDUNG_AN && TAUSCH_AN && FUNDWAFFEN_AN && FUNDE_AN && SCHLEICHEN_AN);
  assert(istStartsuche('?ausruestung=1'));
  assert.equal(spielstartAdresse('?region=fahlmoos&ausruestung=1'), '/?ausruestung=1');
  assert.deepEqual(fehlendeWaffen(stand()), ['axt', 'speer']);
  assert.equal(uebergabe(stand({ auftraege: { 'bis-zur-kante': 'abgeholt' } }))[0].waffe, 'speer');
  assert.equal(waehleAngebot('klinge', 0, { harzverband: 5 }), null);
  assert.deepEqual(waehleAngebot('klinge', 0, { chitinspan: 8 })?.preis, { chitinspan: 8 });
});

test('Lesen, mitnehmen, umziehen und speichern, auch wenn am Ort schon Stahl lag', () => {
  const alt = stand({ fragmente: ['hoftor-fahrweg'], funde: ['hoftor-fahrweg'] });
  assert.equal(nimmFunde(stand(), funde, waren), null);
  assert.deepEqual(nimmFunde(alt, funde, waren)?.genommen, { stalljanker: 1 });
  const orte = ['hoftor-fahrweg', 'steg-an-der-furt', 'erstes-haus', 'opferstock', 'werkstor-aushang'];
  const s = stand({ fragmente: orte });
  const fund = nimmFunde(s, funde, waren)!;
  assert.equal(fund.genommen.federstahl, 3);
  assert.equal(fund.genommen.eichsiegel, 2);
  assert.equal(stoffe.length, 5);
  assert.equal(nimmFunde({ ...s, ...fund.stand }, funde, waren), null);
  const mach = (n: number) => tausche('dorf-schmied:chitinweste', stand({ beutel: { ...fund.stand.beutel, chitinspan: n } }), () => false);
  assert.equal(mach(19), null);
  const genietet = mach(20)!;
  assert.equal(genietet.beutel.chitinspan, 0);
  assert.equal(genietet.beutel.federstahl, 1);
  let jetzt = { ...s, ...fund.stand, ...genietet };
  assert.equal(tausche('dorf-schmied:chitinweste', { ...jetzt, beutel: { chitinweste: 1, chitinspan: 20, federstahl: 2 } }, () => false), null);
  const idListe = ['stalljanker', 'paddeljacke', 'wachstuchkittel', 'flechtenkutte', 'werkskluft', 'chitinweste'].sort();
  assert.deepEqual([...waren.keys()].filter(id => istTragbar(id, waren)).sort(), idListe);
  assert.deepEqual([...belohnungen.unikate.ruestung.oental].sort(), idListe, 'Jedes Stück gehört genau einmal in den Rüstungsvorrat des Œntals');
  for (const id of idListe) {
    jetzt = { ...jetzt, ...ziehe(id, jetzt, waren) };
    assert.equal(getragen(jetzt, waren), id);
    assert.equal(jetzt.beutel[id], 1);
    const naesse = new Kleidernaesse();
    naesse.schritt(an(id).stoff, true, 60);
    const ansicht = renderToStaticMarkup(createElement(BeutelReiter, {
      beutel: jetzt.beutel, gegenstaende: waren, auswahl: id, onAuswahl() {},
      kleidung: { naesse, getragen: id, tragbar: g => istTragbar(g, waren), ziehe() {} },
    }));
    assert.match(ansicht, /Angelegt.*Hörweite im Gras.*Nass bis zu.*Trocken.*Jetzt.*Ausziehen/);
    assert.doesNotMatch(ansicht, /Entwurfswerte/);
  }
  const geladen = oeffne(JSON.parse(JSON.stringify(verpacke(jetzt))), ergaenzeStand);
  assert(geladen.art === 'ok');
  assert.equal(getragen(geladen.huelle.spiel, waren), jetzt.kleidung);
  assert.equal(nimmFunde(geladen.huelle.spiel, funde, waren), null);
  assert.deepEqual(ziehe(jetzt.kleidung!, jetzt, waren), { kleidung: undefined });
  assert.equal(ziehe('chitinweste', stand(), waren), null);
  assert.equal(ziehe('federstahl', jetzt, waren), null);
});

test('Die Weste wiegt genau einmal. Impulszuwachs ist Kraft mal Zeit, der Schnitt begrenzt das Tempo', () => {
  const kg = kleiderlast({ chitinweste: 1, federstahl: 2 }, waren);
  assert.equal(kg, 4);
  const m = BEWEGUNG.tragtier.reiterLast, dt = .05, a = BEWEGUNG.laufen.laufAntritt;
  const lauf = { x: 0, z: 0 }, stoff = an('chitinweste').stoff!;
  lenkeMitLast(lauf, GEHEN, 0, dt, false, a, kg, stoff.schritt);
  nahe((m + kg) * lauf.x, m * a * dt);
  lenkeMitLast(lauf, GEHEN, 0, 1, false, a, kg, stoff.schritt);
  nahe(lauf.x, hangtempo(GEHEN, 0, kg, false) * stoff.schritt);
  assert(lauf.x < GEHEN && an('chitinweste').schaden === .85 && an('chitinweste').erholung === .9);
  assert.equal(an('wachstuchkittel').griff, -.15);
});

test('Nässe bleibt beim Wechsel im Gepäck. Zeitschritt, Sättigung, Kälte und Anzug', () => {
  const wolle = an('stalljanker').stoff!, neopren = an('paddeljacke').stoff!;
  assert(!Stoff.safeParse({ ...wolle, trocknenS: 0 }).success);
  const nass = new Kleidernaesse();
  for (let i = 0; i < 80; i++) nass.schritt(wolle, true, wolle.saugenS / 80);
  nahe(nass.kg, wolle.wasserKg * (1 - 1 / Math.E));
  const vorher = nass.kg;
  nass.schritt(neopren, false, wolle.trocknenS);
  nahe(nass.kg, vorher / Math.E);
  nass.schritt(neopren, true, neopren.saugenS);
  nahe(nass.kg, vorher * Math.exp(-1 - neopren.saugenS / wolle.trocknenS) + neopren.wasserKg * (1 - 1 / Math.E));
  assert(neopren.wasserKg < wolle.wasserKg && neopren.kaelte < wolle.kaelte);
  const dt = BEWEGUNG.kaelte.leerNach;
  assert.equal(kaelteLeben(kaelteSchritt(neueKaelte(), dt, true, false)), 0);
  assert(kaelteLeben(kaelteSchritt(neueKaelte(), dt, true, false, neopren.kaelte)) > 0);
  assert.equal(kaelteSchritt(neueKaelte(), dt, true, true, neopren.kaelte).sekunden, 0);
});

test('Kutte mindert die Sicht, Wolle dämpft das Rascheln, Chitin verrät sich dem Wolf gegen den Wind', () => {
  const reiz = (id: string, tempo = 1) => wahrnehmung(1.2, true, tempo, false, an(id));
  nahe(reiz('flechtenkutte').sicht, BEWEGUNG.schleichen.sichtGedeckt * .7);
  assert.equal(an('flechtenkutte').schaden, 1.1);
  assert(reiz('stalljanker').rascheln < reiz('wachstuchkittel').rascheln);
  assert.equal(reiz('chitinweste', 0).rascheln, 0);
  const p = { x: 0, y: 0, z: 0 }, wolf = { ...p, x: -2.4, z: -1.8 };
  assert.equal(wolfsreiz(reiz('stalljanker', 0), wolf, p), 'nichts');
  assert.equal(wolfsreiz(reiz('chitinweste', 0), wolf, p), 'entdeckt');
});

test('Nur ein Glas. Der geheilte Flussvater behält es. Werkskluft lädt mit vier statt fünf Treffern', () => {
  const { bei, nach } = Oekonomie.parse(wirtschaft).wasserfunke;
  const s = stand({ regenten: ['flussvater'], auftraege: { [nach]: 'abgeholt' }, beutel: { harzverband: 2 } });
  const id = fassungBei(bei, s)[0].id;
  assert.equal(fasseKern(id, { ...s, geheilt: s.regenten }), null);
  assert.equal(fasseKern(id, { ...s, beutel: { harzverband: 1 } }), null);
  assert.equal(fasseKern(id, { ...s, auftraege: {} }), null);
  const neu = fasseKern(id, s)!;
  assert.equal(neu.beutel.harzverband, 0);
  assert.equal(fasseKern(id, { ...s, waffenStufen: neu.waffenStufen }), null);
  const kleid = an('werkskluft');
  assert.equal(kleid.griff, .1);
  for (const [zeit, anzahl] of [[kleid.funkeLadezeit, 4], [undefined, 5]] as const) {
    const a = neuerKaempfer('s', SPIELERIN, 0, 0, 0);
    a.element = neu.waffenStufen.funke;
    a.funkeLadezeit = zeit;
    for (let i = 0; i < anzahl; i++) {
      assert((a.ladung ?? 0) < 1);
      a.phase = 'aktiv'; a.schlag = WAFFEN.klinge.schlag; a.schwung++;
      loeseTreffer(a, [neuerKaempfer('g' + i, UEBUNGSGEGNER, 0, -2, Math.PI)]);
    }
    assert.equal(a.ladung, 1);
  }
});
