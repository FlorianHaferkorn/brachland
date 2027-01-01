/** D1596–D1599. Kalender, Wasserhaushalt und Auswirkungen ohne Szene. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { TAG_SEKUNDEN } from '../src/bewohner/uhr.js';
import { Wetterdaten, Stoff } from '../src/data/schema.js';
import { erholungImFreien, speicherMm, trittBeiNaesse, wasserstand, wetterBei, WETTERWERTE as W } from '../src/engine/wetter.js';
import { PHYSIK } from '../src/engine/physik.js';
import { WETTER_AN, vorgabeAn } from '../src/spiel/region.js';
import { Wetterlauf } from '../src/spiel/wetter.js';
import { wetterhinweisFrei, wettersatz } from '../src/ui/Witterung.js';
import { entdeckungsabstand, wahrnehmung } from '../src/spiel/schleichen.js';
import { Kleidernaesse, regenlast } from '../src/spiel/kleidung.js';
import { istStartsuche, spielstartAdresse } from '../src/spieler/controller.js';
import { gleitbahn, lenkeMitLast } from '../src/spieler/wegphysik.js';
import { klanglage } from '../src/ton/klanglage.js';
import kittel from '../content/gegenstaende/wachstuchkittel.json';
import janker from '../content/gegenstaende/stalljanker.json';

const fast = (ist: number, soll: number, toleranz = 1e-10) =>
  assert.ok(Math.abs(ist - soll) <= toleranz, `${ist} statt ${soll}`);
const regen = wetterBei(W.saat, .4 * TAG_SEKUNDEN, W.bezugM);

test('Vorgabe an, nur wetter=0 schaltet ab, Neubeginn behält das Abschalten und den Lehrstart', () => {
  assert.equal(WETTER_AN, true);
  assert.equal(vorgabeAn('wetter', '?wetter=0'), false);
  assert.equal(vorgabeAn('wetter', ''), true);
  assert.ok(istStartsuche('?wetter=0'));
  assert.equal(spielstartAdresse('?wetter=0&zeit=0.4'), '/?wetter=0');
  assert.equal(spielstartAdresse('?zeit=0.4'), '/');
  const aus = new Wetterlauf(false);
  aus.stelle(.4, 500, [], false);
  assert.equal(aus.amOrt(0, 0, 0), undefined);
});

test('Beim Wetterwechsel ein kurzer Satz, keine Messwerte und keine Wiederholung', () => {
  const l = (lage: string, rutschig = false) => ({ lage, rutschig });
  assert.equal(wettersatz(undefined, l('trocken')), '');
  assert.equal(wettersatz(l('trocken'), l('landregen')), 'Es regnet.');
  assert.equal(wettersatz(l('landregen'), l('landregen')), '');
  assert.equal(wettersatz(l('landregen'), l('landregen', true)), 'Der Boden ist rutschig.');
  assert.equal(wettersatz(l('landregen', true), l('trocken', true)), 'Der Regen hört auf.');
  assert.equal(wettersatz(l('trocken'), l('bedeckt')), '');
});

test('Der Wetterhinweis erscheint erst, wenn das Ladebild ausgeblendet ist', () => {
  assert.equal(wetterhinweisFrei(true, null, 90000), false);
  assert.equal(wetterhinweisFrei(true, 1000, 1799), false);
  assert.equal(wetterhinweisFrei(true, 1000, 1800), true);
  assert.equal(wetterhinweisFrei(false, null, 0), true);
});

test('Lehrweg samt Zwischenstück und feste Kämpfe setzen alle Verbraucher zurück', () => {
  const lauf = new Wetterlauf(true);
  lauf.stelle(.4, 500, [[[0, 0], [300, 0]]], false);
  assert.equal(lauf.amOrt(150, 0, 0), undefined);
  assert.deepEqual(lauf.amOrt(150, 100, 0), regen);
  fast(lauf.amOrt(150, 100, 1000)!.temperaturC, regen.temperaturC - 6.5);
  assert.equal(lauf.amOrt(150, 0, 0), undefined);
  lauf.stelle(.4, 500, [], true);
  assert.equal(lauf.amOrt(150, 100, 0), undefined);
  lauf.stelle(.4, 500, [], false);
  assert.deepEqual(lauf.amOrt(150, 0, 0), regen);
});

test('Sieben Lagen, Gewichte und Jahresäquivalent der gesetzten Raten', () => {
  Wetterdaten.parse(W);
  for (const falsch of [{ wechselH: 9 }, { wasser: { ...W.wasser, bodenH: 0 } },
    { lagen: { ...W.lagen, trocken: { ...W.lagen.trocken, gewicht: 49 } } }])
    assert.equal(Wetterdaten.safeParse({ ...W, ...falsch }).success, false);
  const mittel = Object.values(W.lagen).reduce((s, l) => s + l.regenMmH * l.gewicht / 100, 0);
  fast(mittel * 24 * 365, 1219.392);
  const gesehen = new Set<string>();
  for (let i = 0; i < 1600; i++) {
    const w = wetterBei(W.saat, i * TAG_SEKUNDEN / 4 + 150, 600);
    gesehen.add(w.lage);
    assert.ok(w.feuchte >= 0 && w.feuchte <= 1 && w.bodennaesse >= 0 && w.bodennaesse <= 1);
    assert.ok(w.regenMmH >= 0 && w.bachPlusM >= 0);
    if (w.lage === 'foehn') assert.ok(w.windZ < 0 && w.feuchte < .5);
    fast(w.windMs, Math.hypot(w.windX, w.windZ));
  }
  assert.deepEqual([...gesehen].sort(), Object.keys(W.lagen).sort());
});

test('Zwei Minuten weicher Wechsel, Böe, reproduzierbar nach Zeitsprung und Tageswechsel', () => {
  const bei = (s: number) => wetterBei(W.saat, s, 500);
  assert.equal(bei(360).regenMmH, 0);
  fast(bei(420).regenMmH, .95);
  fast(bei(480).regenMmH, 1.9);
  assert.notEqual(bei(500).windMs, bei(505).windMs);
  for (const t of [360, 480, 720, 840, TAG_SEKUNDEN]) {
    const a = bei(t - 1e-5), b = bei(t + 1e-5);
    for (const k of ['regenMmH', 'windX', 'windZ', 'temperaturC', 'bodennaesse', 'bachPlusM'] as const) fast(a[k], b[k], .0001);
  }
  assert.notDeepEqual(wetterBei(3, 576, 500), regen);
  assert.deepEqual(bei(576), regen);
});

test('2 mm/h füllen in einer Zeitkonstante 1 − 1/e des Speichers, der Bach reagiert später', () => {
  const schauer = (h: number) => h >= 0 && h < 4 ? 2 : 0;
  fast(speicherMm(schauer, 4, 4), 8 * (1 - 1 / Math.E));
  const a = wasserstand(schauer, 1), b = wasserstand(schauer, 4);
  const c = wasserstand(schauer, 5), d = wasserstand(schauer, 20);
  assert.ok(a.bodennaesse > 0 && b.bodennaesse > a.bodennaesse && a.bachPlusM === 0);
  assert.ok(c.bodennaesse < b.bodennaesse && c.bachPlusM > b.bachPlusM);
  assert.ok(d.bodennaesse < a.bodennaesse && d.bachPlusM < b.bachPlusM);
});

test('Haftgrenze μg für alle Richtungen und geringere Wegleistung im Schlamm', () => {
  const trocken = trittBeiNaesse(0, 'wiese'), nass = trittBeiNaesse(1, 'fels'), schlamm = trittBeiNaesse(1, 'acker');
  assert.equal(trocken.tempo, 1);
  assert.ok(trocken.tempo > nass.tempo && nass.tempo > schlamm.tempo);
  assert.ok(trocken.grenze > nass.grenze && nass.grenze > schlamm.grenze);
  const v = { x: 3, z: 4 };
  lenkeMitLast(v, 0, 0, .1, true, schlamm.grenze, 20, schlamm.tempo);
  fast(5 - Math.hypot(v.x, v.z), .1 * W.tritt.schlamm * PHYSIK.schwerkraft);
});

test('Regen maskiert Geruch und Rascheln, der Wind trägt die Spur vom Spieler weg', () => {
  const mitwind = { ...regen, windX: 4, windZ: 0, windMs: 4 };
  const still = wahrnehmung(1.2, true, 1, false, undefined, { ...mitwind, regenMmH: 0 });
  const nass = wahrnehmung(1.2, true, 1, false, undefined, mitwind);
  assert.ok(nass.rascheln < still.rascheln && nass.geruch! < still.geruch!);
  assert.equal(nass.sicht, still.sicht);
  const abstand = (x: number) => entdeckungsabstand(nass.sicht, x, 0, nass.geruch, nass.wetter);
  assert.ok(abstand(1) > abstand(-1));
  fast(regen.pollen.x / regen.pollen.z, regen.windX / regen.windZ);
  const flaute = { ...mitwind, windMs: 0, windX: 0 };
  fast(entdeckungsabstand(0, 1, 0, 1, flaute), entdeckungsabstand(0, -1, 0, 1, flaute));
});

test('Regenlast ist durch Zufluss und Aufnahme begrenzt, Wachs schützt besser als Wolle im Regen', () => {
  const q = 10 * W.stoff.flaecheM2 / 3600;
  fast(regenlast(0, 1, q, 1e9, 1e9), q);
  const a = Stoff.parse(kittel.wirkung.stoff), b = Stoff.parse(janker.wirkung.stoff);
  const kurz = new Kleidernaesse(), lang = new Kleidernaesse();
  for (let i = 0; i < 120; i++) kurz.schritt(a, false, 1, 10);
  lang.schritt(a, false, 120, 10);
  fast(kurz.kg, lang.kg);
  assert.ok(kurz.kg > 0 && kurz.kg < a.wasserKg && kurz.kg < 120 * q);
  lang.schritt(b, false, 120, 10);
  assert.ok(lang.wasserKg(a) < kurz.kg && lang.wasserKg(b) > kurz.kg);
  assert.ok(erholungImFreien(regen, kurz.kg) > erholungImFreien(regen, lang.wasserKg(b)));
  assert.ok(erholungImFreien(regen, 0, .72) > erholungImFreien(regen, 0));
});

test('Ortsklang behält ohne Wetter die alten Pegel und deckt im Regen Vogelrufe zu', () => {
  const r = { biome: [['wiese']], breite: 50, tiefe: 50 } as const;
  const alt = klanglage(r, 0, 0, .4), nass = klanglage(r, 0, 0, .4, regen);
  assert.equal(alt.wasser, 0);
  assert.ok(nass.wasser > 0 && nass.voegel < alt.voegel);
});

test('Im Gleitflug bleibt die Fahrt relativ zur Luft gleich. Seitenwind versetzt die Bahn', () => {
  const wind = { windX: 0, windZ: -3 };
  const still = gleitbahn({ x: 12, z: 0 }, -4, 1, 0, 0, 1);
  const bewegt = gleitbahn({ x: 12, z: -3 }, -4, 1, 0, wind, 1);
  fast(bewegt.dx, still.dx);
  fast(bewegt.dz, still.dz - 3);
  fast(bewegt.hub, still.hub);
});
