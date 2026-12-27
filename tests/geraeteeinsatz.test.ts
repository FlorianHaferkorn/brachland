/** D1586–D1590. Vom Druck bis zum Ende der Wirkung in echten Regelschritten. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Geraetewerte, Gegenstand } from '../src/data/schema.js';
import { KEILER, GRATHORN, WEGELAGERER, SPIELERIN, SCHRITT, WAFFEN, kannReinigen, neueMarke, neuerKaempfer,
  schlingeAnlegen, setzeGeraetAn, simuliere, type Kampfwelt, type KampfWerte } from '../src/kampf/echtzeit.js';
import { balgstoss, BETRIEB, co2Kg, folgeKoeder, konzentration, legeAn, neuerGurt, treibe, waehleGeraet,
  wirfKoeder, zaunimpuls, type Griff } from '../src/kampf/geraeteeinsatz.js';
import { istStartsuche, spielstartAdresse } from '../src/spieler/controller.js';
import { nimm } from '../src/spiel/sudflasche.js';
import { schalterAn } from '../src/spiel/region.js';
import { kampfdruck, neueKampfabsicht } from '../src/kampf/kampfeingabe.js';
import kante from '../content/auftraege/bis-zur-kante.json';
import harz from '../content/gegenstaende/harzverband.json';
import sud from '../content/gegenstaende/kraeutersud.json';
import hof from '../content/auftraege/eine-fuer-den-hof.json';
import zaun from '../content/auftraege/streuner.json';

const nah = (a: number, b: number, e = 1e-8) => assert(Math.abs(a - b) <= e, a + ' statt ' + b);
const stille = { windX: 0, windZ: 0, regenMmH: 0, bodennaesse: 0 };
function platz(art: Griff = 'raeucherkanne', d = 1.7, werte: KampfWerte = KEILER) {
  const s = neuerKaempfer('ich', SPIELERIN, 0, 0), tier = neuerKaempfer('Tier', werte, 0, -d, Math.PI);
  const w: Kampfwelt = { spielerin: s, gegner: [tier], marke: neueMarke(), ziel: null, friedlich: true };
  const g = neuerGurt();
  g.wetter = { ...stille };
  legeAn(w, g);
  if (art !== g.wahl) assert(waehleGeraet(w, art));
  return { w, g, s, tier, fach: g.fach[art] };
}
test('Vorgabe aus, Schalter bleibt am Spielstart, keine Flamme am Gurt', () => {
  for (const suche of ['', '?geraete=0', '?geraete=ja']) assert(!schalterAn('geraete', suche));
  assert(istStartsuche('?geraete=1'));
  assert.equal(spielstartAdresse('?geraete=1&kampf=1'), '/?geraete=1');
  assert.deepEqual(Object.keys(neuerGurt().fach), ['raeucherkanne', 'loescher', 'zaungeraet']);
  assert(Geraetewerte.safeParse(BETRIEB).success);
  assert(!Geraetewerte.safeParse({ ...BETRIEB, zaun: { ...BETRIEB.zaun, energieJ: 6 } }).success);
  const { w } = platz();
  delete w.gurt; delete w.geraet;
  assert.equal(setzeGeraetAn(w), 'kein-geraet');
  assert(!schlingeAnlegen(w));
});
test('Transport aus Ruhe quer zum Strahl, Auftrieb, Massenerhalt, Verdünnung und Windwechsel', () => {
  const { fach, s } = platz(), r = BETRIEB.rauch;
  const q = balgstoss(s, fach.aufsatz), c = konzentration(q, q);
  for (let i = 0; i < 120; i++) treibe(q, { windX: 3, windZ: 0 }, SCHRITT);
  nah(q.x, 3 * (1 - r.mitnahmeS * (1 - Math.exp(-1 / r.mitnahmeS))));
  nah(q.varianz, r.sigmaM ** 2 + 2 * r.diffusionM2s);
  nah(konzentration(q, q) * (2 * Math.PI * q.varianz) ** 1.5, r.masseMg);
  assert(q.y > r.hoeheM && q.vy > 0 && konzentration(q, q) < c);
  const x = q.x;
  treibe(q, { windX: -4, windZ: 0 }, SCHRITT);
  assert(q.x > x);
  treibe(q, { windX: -4, windZ: 0 }, 1);
  assert(q.x < x);
});
test('Nur befallene Tiere im Rauch, kein Schaden, kein automatisches Reinigen, Ende nach letzter Exposition', () => {
  const { w, g, tier, fach } = platz();
  const mensch = neuerKaempfer('Mensch', WEGELAGERER, 0, -1.7);
  const gesund = neuerKaempfer('gesund', KEILER, 0, -1.7); gesund.zustand = 'rueckgefuehrt';
  const hoch = neuerKaempfer('hoch', KEILER, 0, -1.7); hoch.y = 4;
  const stein = neuerKaempfer('Stein', GRATHORN, 0, -1.9);
  w.gegner.push(mensch, gesund, hoch, stein, neuerKaempfer('fern', KEILER, 0, -3.1));
  assert.equal(setzeGeraetAn(w), 'begonnen');
  assert(!waehleGeraet(w, 'loescher'));
  assert.equal(simuliere(w, .3).length, 0); assert.equal(fach.fuellung, 4);
  assert.equal(simuliere(w, 1.5).length, 0); assert.equal(fach.fuellung, 3);
  assert.equal(g.wolken.length, 2);
  assert.equal(tier.leben, KEILER.lebenMax); assert.equal(tier.haltung, KEILER.haltungMax);
  assert.equal(tier.einwirkung?.ruhig, 6);
  assert(stein.einwirkung!.ruhig > 6);
  for (const k of [mensch, gesund, hoch, w.gegner.at(-1)!]) assert(!k.einwirkung);
  assert(!kannReinigen(w, tier)); tier.leben = 30; assert(kannReinigen(w, tier));
  simuliere(w, 3); assert.equal(g.wolken.length, 0);
  const rest = tier.einwirkung!.ruhig;
  simuliere(w, rest + SCHRITT); assert(!tier.einwirkung); assert(!kannReinigen(w, tier));
});
test('Seitenwind verfehlt das Tier, Gegenwind löst Husten aus, Wände halten die Wolke auf', () => {
  const a = platz('raeucherkanne', 2.7), b = platz(), c = platz();
  a.g.wetter!.windX = 9; b.g.wetter!.windZ = 5; c.g.versperrt = (_, __, z) => z < -.6;
  for (const p of [a, b, c]) { setzeGeraetAn(p.w); simuliere(p.w, 1.7); }
  assert(!a.tier.einwirkung && !c.tier.einwirkung);
  assert(b.g.husten > 0);
});
test('Ruhige Tiere beginnen keinen Angriff, danach greifen sie wieder an', () => {
  const { w, tier, g } = platz();
  setzeGeraetAn(w); simuliere(w, 2); w.friedlich = false;
  simuliere(w, 4); assert.equal(tier.schwung, 0); assert(!g.wolken.length);
  simuliere(w, 5); assert(tier.schwung > 0);
});
test('Rainfarn nimmt einmal Haltung und treibt zurück, nasses Laub blendet auch die Trägerin', () => {
  const { w, tier, fach, g, s } = platz();
  waehleGeraet(w, 'raeucherkanne'); setzeGeraetAn(w); simuliere(w, 1.8);
  nah(tier.haltung, KEILER.haltungMax - fach.aufsatz.haltung * WAFFEN.klinge.leicht[0].haltungsschaden);
  w.friedlich = false; simuliere(w, .7); assert(tier.z < -1.7);
  waehleGeraet(w, 'raeucherkanne'); g.wetter!.windZ = 5;
  setzeGeraetAn(w); simuliere(w, 1.7);
  assert(s.einwirkung?.blind); assert.equal(fach.fuellung, 1);
});
test('Zunder erst nach dem Wechsel abziehen, Abbruch und leerer Beutel', () => {
  const { w, g, s, fach } = platz(); fach.fuellung = 0;
  assert.equal(setzeGeraetAn(w), 'tauscht'); simuliere(w, 1); s.phase = 'zucken'; simuliere(w, 1);
  assert.equal(g.tasche.anzahl('zunder'), 3); assert.equal(fach.fuellung, 0);
  for (let i = 2; i >= 0; i--) {
    assert.equal(setzeGeraetAn(w), 'tauscht'); simuliere(w, 3);
    assert.equal(g.tasche.anzahl('zunder'), i); assert.equal(fach.fuellung, 4); fach.fuellung = 0;
  }
  assert.equal(setzeGeraetAn(w), 'leer');
});
test('2 kg, fünfmal 2 s, unterbrochener Strahl nur anteilig, 2,5 m bis zur Kapsel', () => {
  const { w, fach, tier } = platz('loescher', 2.5 + KEILER.radius, { ...KEILER, halbLaenge: 0 });
  for (let i = 1; i <= 5; i++) {
    assert.equal(setzeGeraetAn(w), 'begonnen');
    const t = simuliere(w, 3.2);
    assert.equal(t.length, 1); assert.equal(t[0].schaden, 0); assert(tier.einwirkung?.kalt);
    nah(co2Kg(fach), 2 - i * .4);
  }
  assert.equal(setzeGeraetAn(w), 'tauscht'); simuliere(w, 4); nah(co2Kg(fach), 2);
  const p = platz('loescher', 2.51 + KEILER.radius, { ...KEILER, halbLaenge: 0 });
  setzeGeraetAn(p.w); assert.equal(simuliere(p.w, 1.5).length, 0);
  p.s.phase = 'zucken'; simuliere(p.w, 2); nah(co2Kg(p.fach), 1.8);
  assert(!p.tier.einwirkung);
});
test('Kälte öffnet den Griff und halbiert das Annähern', () => {
  const p = platz('loescher'), q = platz('loescher');
  setzeGeraetAn(p.w); simuliere(p.w, 3.1); p.tier.leben = 30;
  assert(kannReinigen(p.w, p.tier));
  for (const a of [p, q]) {
    a.tier.z = -7; a.w.friedlich = false; simuliere(a.w, .45);
  }
  nah(p.tier.z + 7, (q.tier.z + 7) / 2);
});
test('8 kV, 3 J insgesamt, Kontakt nur einmal und nur vorn, Nässe teilt die Energie', () => {
  const i = zaunimpuls(1);
  nah(i.farad, 93.75e-9, 1e-15); nah(i.eigenJ + i.zielJ, 3);
  const trocken = platz('zaungeraet', 1.5), nass = platz('zaungeraet', 1.5), regen = platz('zaungeraet', 1.5);
  nass.g.imWasser = true; regen.g.wetter!.regenMmH = 4;
  for (const a of [trocken, nass, regen]) {
    a.w.gegner.unshift(neuerKaempfer('zweites', KEILER, 0, -1.8));
    a.tier.phase = 'vorlauf'; setzeGeraetAn(a.w);
    const t = simuliere(a.w, .45);
    assert.equal(t.length, 1); assert.equal(t[0].auf, 'Tier'); assert.equal(a.tier.phase, 'betaeubt');
    assert.equal(a.fach.fuellung, 9); assert(a.g.sperre > .9);
  }
  assert.equal(trocken.s.phase, 'aktiv'); assert.equal(nass.s.phase, 'betaeubt');
  assert.equal(regen.s.phase, 'betaeubt'); assert(nass.tier.leben > trocken.tier.leben);
  const fern = platz('zaungeraet', 1.21 + KEILER.radius, { ...KEILER, halbLaenge: 0 });
  fern.g.imWasser = true; setzeGeraetAn(fern.w); assert(!simuliere(fern.w, 2).length);
});
test('Köder fliegt nach der Wurfparabel, lockt in Welt und Kampf erst nach Landung und läuft ab', () => {
  const { w, g, s, tier } = platz();
  assert(wirfKoeder(g, s)); assert(!wirfKoeder(g, s)); assert.equal(g.tasche.anzahl('koeder'), 3);
  simuliere(w, .5); nah(g.koeder!.y, 1.25 + 4 * .5 - 9.81 * .5 ** 2 / 2);
  const wild = { x: 0, z: -5, y: 0, kurs: 0 };
  const folge = () => folgeKoeder(g, wild, .1, ziel => ziel, () => true);
  assert(!folge()); simuliere(w, 1); assert(g.koeder!.liegt); assert(folge()); assert(wild.z < -5);
  w.friedlich = false; tier.blick = 0; simuliere(w, 1); assert(tier.z < -1.7);
  simuliere(w, 10); assert(!g.koeder);
});
test('Schlinge nur in Griffweite bei wundem Tier mit Ladung, genau ein Griff', () => {
  const { w, g, tier } = platz();
  assert(!schlingeAnlegen(w)); tier.leben = 20; tier.z = -8; assert(!schlingeAnlegen(w));
  tier.z = -1.5; w.marke!.ladung = 0; assert(!schlingeAnlegen(w));
  assert.equal(g.tasche.anzahl('netzschlinge'), 2);
  w.marke!.ladung = 1; tier.phase = 'vorlauf'; assert(schlingeAnlegen(w));
  assert.equal(w.marke!.ziel, tier.id); assert(!schlingeAnlegen(w));
  simuliere(w, 1.5); assert.equal(w.marke!.ziel, null); assert.equal(g.tasche.anzahl('netzschlinge'), 1);
  assert(tier.leben > 0); assert.equal(tier.phase, 'bereit');
});
test('Auftragsbeute und spürbare Heilung aus dem Beutel, voller Lebensbalken kostet nichts', () => {
  assert(kante.belohnung.harzverband && kante.belohnung.zunder);
  assert(zaun.belohnung.koeder && zaun.belohnung.kraeutersud && hof.belohnung.netzschlinge);
  for (const ding of [harz, sud]) {
    const { id, wirkung } = Gegenstand.parse(ding);
    assert(wirkung.art === 'heilung');
    const stand = { beutel: { [id]: 1 } }, erfolg = nimm(id, wirkung.anteil, stand, .1);
    assert(erfolg.art === 'getrunken'); nah(erfolg.leben, id === 'harzverband' ? .8 : .45);
    assert.equal(erfolg.stand.beutel![id], 0); assert.equal(nimm(id, wirkung.anteil, stand, 1).art, 'heil');
  }
});
test('Ohne Freigabe lösen R und die neuen Ziffern keine Geräteaktion aus', () => {
  const a = neueKampfabsicht();
  for (const code of ['KeyR', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8']) kampfdruck(a, code, false, false);
  assert(!a.gurt && !a.geraet);
  const { w } = platz();
  delete w.gurt;
  assert.equal(setzeGeraetAn(w), 'kein-geraet');
});
test('Gerätewechsel erhält Restmengen, zehn Impulse pro Batterie, leerer Altbestand', () => {
  const { w, g, fach } = platz('zaungeraet', 8);
  for (let n = 0; n < 10; n++) {
    assert.equal(setzeGeraetAn(w), 'begonnen'); simuliere(w, 2);
    assert.equal(fach.fuellung, 9 - n);
    assert(waehleGeraet(w, 'loescher')); nah(co2Kg(w.geraet!), 2);
    assert(waehleGeraet(w, 'zaungeraet')); assert.equal(w.geraet!.fuellung, 9 - n);
  }
  assert.equal(setzeGeraetAn(w), 'tauscht'); simuliere(w, 3);
  assert.equal(g.tasche.anzahl('zaunbatterie'), 0); assert.equal(fach.fuellung, 10);
  fach.fuellung = 0; assert.equal(setzeGeraetAn(w), 'leer');
});
test('Bei 30 und 120 Bildern gleicher Transport und Verbrauch trotz Wind', () => {
  const lauf = (hz: number) => {
    const { w, g, fach, tier } = platz(); g.wetter = undefined;
    setzeGeraetAn(w);
    for (let i = 0; i < 2 * hz; i++) simuliere(w, 1 / hz);
    return [g.wolken, fach.fuellung, tier.einwirkung];
  };
  assert.deepEqual(lauf(30), lauf(120));
});
