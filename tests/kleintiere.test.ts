/** Kleintiere reinigen ohne Kampf (D901). */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import oekonomie from '../content/oekonomie.json';
import flussvater from '../content/regenten/flussvater.json';
import brutmutter from '../content/regenten/brutmutter.json';
import { wildbegegnungsArt } from '../src/kampf/gegnerregister.js';
import { vermerkeBegegnung } from '../src/spiel/reviere.js';
import { wildZustand } from '../src/spiel/heilung.js';
import { GRIFFWEITE, KEINE_ANNAEHERUNG, KLEINTIERE, istKleintier, naehere, reinigeKleintier, vertreibeKleintier, type Annaeherung, type Nahtier } from '../src/spiel/kleintiere.js';
import { laeuterung, markenLadung } from '../src/spiel/marke.js';
import { tatenAus } from '../src/spiel/auftragstaten.js';
import { ergaenzeStand, LEERER_STAND, type Spielstand } from '../src/spiel/spielstand.js';
import { oeffne, verpacke } from '../src/spiel/speicherformat.js';
import { eingriffe } from '../src/spiel/wanderfiguren.js';
import { lage } from '../src/spiel/auftraege.js';
import { Auftrag } from '../src/data/schema.js';
import { readFileSync, readdirSync } from 'node:fs';
import { vorkommenSaatId } from '../src/world/vorkommen-id.js';
import { ladeBestand } from '../tools/durchspielen.js';

const tier = (abstand: number, id = 'firnhase:1:2'): Nahtier => ({ id, kreatur: 'firnhase', x: 10, z: 20, abstand });
const schritte = (a: Annaeherung, n: number, t: Nahtier | null, tempo = 0, ladung = 4) => {
  for (let i = 0; i < n; i++) a = naehere(a, t, tempo, 0.1, ladung, false);
  return a;
};

test('Langsam heran, greifen, zwei Sekunden stillhalten', () => {
  let a = naehere(KEINE_ANNAEHERUNG, tier(4), 4.2, 0.1, 4, false);
  assert.equal(a.lage, 'fern');
  a = naehere(a, tier(1.5), 4.2, 0.1, 4, false);
  assert.equal(a.lage, 'bereit');
  a = naehere(a, tier(1.5), 0, 0.1, 4, true);
  assert.equal(a.lage, 'haelt');
  assert.equal(schritte(a, Math.round(KLEINTIERE.dauerS / 0.1) - 1, tier(1.5)).lage, 'haelt');
  let n = 0;
  while (a.lage === 'haelt' && n < 100) { a = naehere(a, tier(1.5), 0, 0.1, 4, false); n++; }
  assert.equal(a.lage, 'fertig');
  assert.ok(Math.abs(n * 0.1 - KLEINTIERE.dauerS) <= 0.11, `${n * 0.1} s`);
});

test('Rennen schreckt auf, auch mitten im Griff; danach muss man warten', () => {
  const haelt = naehere(naehere(KEINE_ANNAEHERUNG, tier(1), 0, 0.1, 4, false), tier(1), 0, 0.1, 4, true);
  const scheu = naehere(haelt, tier(1), 8.5, 0.1, 4, false);
  assert.deepEqual([scheu.lage, scheu.fortschritt], ['scheu', 0]);
  assert.equal(naehere(scheu, tier(1), 0, 0.1, 4, true).lage, 'scheu', 'Greifen hilft nicht');
  assert.equal(schritte(scheu, Math.round(KLEINTIERE.beruhigungS / 0.1) + 1, tier(1)).lage, 'bereit');
});

test('Weggehen oder ein anderes Tier bricht ab, ohne Ladung geht nichts', () => {
  const haelt = naehere(naehere(KEINE_ANNAEHERUNG, tier(1), 0, 0.1, 4, false), tier(1), 0, 0.1, 4, true);
  assert.equal(naehere(haelt, tier(GRIFFWEITE + 0.1), 1, 0.1, 4, false).lage, 'fern');
  assert.equal(naehere(haelt, null, 0, 0.1, 4, false).lage, 'fern');
  assert.deepEqual(naehere(haelt, tier(1, 'firnhase:9:9'), 0, 0.1, 4, false).lage, 'bereit');
  assert.equal(naehere(KEINE_ANNAEHERUNG, tier(1), 0, 0.1, 0, true).lage, 'leer');
});

test('Gebucht wird wie nach einem Kampf: Ladung, Läuterung, Revier und Auftrag, und nur einmal', () => {
  const s: Spielstand = { ...LEERER_STAND, gereinigt: [], marke: { ladung: 4 } };
  const neu = reinigeKleintier(s, tier(1), 'oental', 7)!;
  const danach = neu.ereignisse.reduce(vermerkeBegegnung, { ...s, ...neu.stand });
  assert.equal(markenLadung(danach), 3);
  assert.equal(laeuterung(danach), 1);
  assert.deepEqual(danach.besiegt, s.besiegt);
  assert.equal(danach.begegnungen.length, 1);
  assert.deepEqual([danach.begegnungen[0].art, danach.begegnungen[0].gegnerId], ['gereinigt', 'firnhase:1:2']);
  assert.ok(tatenAus('oental', danach).gereinigt?.includes('firnhase:1:2'));
  assert.equal(reinigeKleintier(danach, tier(1), 'oental', 8), null);
  assert.equal(reinigeKleintier({ ...s, marke: { ladung: 0 } }, tier(1), 'oental', 7), null);
});

test('Wer kämpft, ist kein Kleintier; der Molch nur dort, wo er nicht kämpft', () => {
  for (const k of ['wurzelkeiler', 'k7-wolf', 'spuerfuchs', 'nebelgams', 'grathorn', 'kiemenbiber', 'moderotter']) assert.equal(istKleintier(k, 'oental'), false, k);
  assert.deepEqual([istKleintier('myzelmolch', 'oental'), istKleintier('myzelmolch', 'fahlmoos')], [true, false]);
});

test('Damit hat fast jedes befallene Tier eine Handlung, und im Œntal stimmt die Rechnung aus D393', async () => {
  const bestand = await ladeBestand();
  const offen: Record<string, Record<string, number>> = {};
  for (const [region, befall] of [['oental', flussvater.befall], ['fahlmoos', brutmutter.befall]] as const) {
    const krank = bestand[region].filter(t => wildZustand(vorkommenSaatId(t.id), befall, false) === 'befallen');
    const geht = krank.filter(t => istKleintier(t.kreatur, region) || wildbegegnungsArt(t.kreatur, region, true, false, false));
    if (region === 'oental') assert.ok(Math.abs(geht.length - oekonomie.regionen.oental.annahmen.tiere) <= 10, `${geht.length}`);
    for (const t of krank) if (!geht.includes(t)) ((offen[region] ??= {})[t.kreatur] ??= 0, offen[region][t.kreatur]++);
  }
  // Biber und Otter wehren sich und brauchen Bewegungen (G-201).
  assert.deepEqual(offen, { oental: { kiemenbiber: 4 }, fahlmoos: { kiemenbiber: 38, moderotter: 21 } });
});

const AUFTRAEGE = readdirSync('content/auftraege').filter(f => f.endsWith('.json'))
  .map(f => Auftrag.parse(JSON.parse(readFileSync('content/auftraege/' + f, 'utf8'))));
const hahn = (n: number, mehr: Partial<Nahtier> = {}): Nahtier =>
  ({ id: `sporenhahn:${n}:1`, kreatur: 'sporenhahn', x: 0, z: 0, abstand: 4, jagd: true, gesund: false, ...mehr });

test('D904: Losrennen verscheucht nur Auftragstiere, Gehen nie', () => {
  assert.equal(naehere(KEINE_ANNAEHERUNG, hahn(1), 8.5, 0.1, 4, false).lage, 'vertrieben');
  assert.equal(naehere(KEINE_ANNAEHERUNG, hahn(1, { jagd: false }), 8.5, 0.1, 4, false).lage, 'scheu');
  assert.equal(naehere(KEINE_ANNAEHERUNG, hahn(1), 4.2, 0.1, 4, false).lage, 'jagbar');
  assert.equal(naehere(KEINE_ANNAEHERUNG, hahn(1, { abstand: 1 }), 0, 0.1, 4, false).lage, 'bereit', 'reinigen geht weiter');
  assert.equal(naehere(KEINE_ANNAEHERUNG, hahn(1, { abstand: 1 }), 0, 0.1, 0, false).lage, 'jagbar', 'auch ohne Ladung');
  assert.equal(naehere(KEINE_ANNAEHERUNG, hahn(1, { abstand: 1, gesund: true }), 0, 0.1, 4, true).lage, 'jagbar', 'ein gesundes Tier nimmt keine Marke');
});

test('D904: Drei verscheuchte Hähne erfüllen den Auftrag, ohne Tötung, und überstehen das Speichern', () => {
  const streuner = AUFTRAEGE.find(a => a.id === 'streuner')!;
  let s: Spielstand = { ...LEERER_STAND, auftraege: { streuner: 'angenommen' } };
  for (const n of [1, 2, 3]) {
    assert.equal(lage(streuner, s.auftraege, tatenAus('oental', s)), 'angenommen');
    s = { ...s, ...vertreibeKleintier(s, hahn(n))! };
  }
  assert.equal(vertreibeKleintier(s, hahn(1)), null, 'derselbe zählt einmal');
  assert.equal(vertreibeKleintier(s, hahn(9, { jagd: false })), null);
  const auf = oeffne(JSON.parse(JSON.stringify(verpacke(s))), ergaenzeStand);
  assert.equal(auf.art, 'ok');
  const geladen = (auf as { huelle: { spiel: Spielstand } }).huelle.spiel;
  assert.deepEqual(geladen.vertrieben, s.vertrieben);
  assert.equal(lage(streuner, geladen.auftraege, tatenAus('oental', geladen)), 'erfuellt');
  assert.deepEqual([geladen.besiegt, geladen.gereinigt, geladen.begegnungen, eingriffe(geladen), laeuterung(geladen)], [[], [], [], 0, 0]);
  // Ein Stand von vorher kennt das Feld nicht.
  assert.equal(ergaenzeStand({ ...LEERER_STAND } as unknown as Record<string, unknown>).vertrieben, undefined);
});

test('D904: Kein Auftrag verlangt ein Kleintier rein, das ein anderer derselben Region los sein will', async () => {
  const bestand = await ladeBestand();
  const klein = AUFTRAEGE.filter(a => (a.ziel.art === 'besiege') && istKleintier(a.ziel.kreatur, a.region));
  assert.deepEqual(klein.map(a => a.id).sort(), ['harz-fuer-die-esse', 'streuner']);
  for (const a of klein) {
    const z = a.ziel as { kreatur: string; anzahl: number };
    assert.ok(!AUFTRAEGE.some(b => b.region === a.region && b.ziel.art === 'reinige' && b.ziel.kreatur === z.kreatur), a.id);
    assert.ok(bestand[a.region].filter(t => t.kreatur === z.kreatur).length >= z.anzahl, a.id);
  }
});
