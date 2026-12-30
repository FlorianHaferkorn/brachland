/** D1519 · Kurzdurchlauf aller Paarungen und Gegenproben für die Auswertung. */
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import test from 'node:test';
import { KampfprobeDaten } from '../src/data/schema.js';
import {
  GEGNER_KI, MYZELMOLCH, SCHRITT, SPIELERIN, neuerKaempfer, setzeRolleAn, schrittKaempfer, unverwundbar,
} from '../src/kampf/echtzeit.js';
import { kampfbericht } from '../src/kampf/kampfende.js';
import { KAMPFPROBE, schalterAn } from '../src/spiel/region.js';
import { DATEN, GEGNER, WAFFENARTEN, decktRolle, duell, gegnersinnBefund, wilson, zeile, zuKurz } from '../tools/kampfprobe.js';

const dateien = (ordner: string) => readdirSync('content/' + ordner).filter(f => f.endsWith('.json')).map(f => f.slice(0, -5)).sort();
const finde = (id: string) => GEGNER.find(g => g.id === id)!;

test('Gegnersinn prüft beide Richtungen, die längste Pause und fehlende Folgeangriffe vor dem Runden', () => {
  const aus = { siege: 100, n: 200, maxPause: 120 };
  for (const richtung of [-1, 1]) {
    const an = { ...aus, siege: aus.siege + 10 * richtung, maxPause: 144 };
    assert.deepEqual(gegnersinnBefund(aus, an), { punkte: 5 * richtung, quote: true, pause: true });
    assert.equal(gegnersinnBefund(aus, { ...an, siege: an.siege + richtung }).quote, false);
    assert.equal(gegnersinnBefund(aus, { ...an, maxPause: 145 }).pause, false);
  }
  const einzeln = { ...aus, maxPause: undefined };
  assert.equal(gegnersinnBefund(aus, einzeln).pause, undefined);
  assert.equal(gegnersinnBefund(einzeln, aus).pause, undefined);
  assert.throws(() => gegnersinnBefund(aus, { ...aus, n: 199 }), RangeError);
});

test('Nur die eigene Adresse schaltet ein. Alle Profile und der ganze Bestand sind erfasst', () => {
  assert.equal(KAMPFPROBE, false);
  assert(!schalterAn('kampfprobe', '?kampf=1&flut=1&kampfprobe=0'));
  assert(schalterAn('kampfprobe', '?kampfprobe=1'));
  assert.deepEqual([...WAFFENARTEN].sort(), dateien('waffen'));
  assert.deepEqual(dateien('regenten'), dateien('regentenkampf'));
  const ids = GEGNER.map(g => g.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const id of [...dateien('gegner'), ...dateien('regenten'), 'flussvater-gross']) assert(ids.includes(id), id);
  const [m, g, s] = DATEN.profile;
  assert(m.reaktion > g.reaktion && g.reaktion > s.reaktion);
  assert(m.fehler > g.fehler && g.fehler > s.fehler);
  assert(m.reserve < g.reserve && g.reserve < s.reserve);
  assert(!KampfprobeDaten.safeParse({ ...DATEN, profile: [m, g, { ...s, fehler: 1.01 }] }).success);
  const [von, bis] = wilson(DATEN.laeufe / 2, DATEN.laeufe);
  assert(von > .45 && bis < .55 && Math.abs(von + bis - 1) < 1e-12);
  assert.throws(() => zeile(finde('wolf'), 'klinge', m, 0), RangeError);
});

test('Ein Saatwert je Gegner, Waffe und Profil bis zum echten Kampfende', () => {
  for (const g of GEGNER) for (const w of WAFFENARTEN) for (const p of DATEN.profile) {
    const e = duell(g, w, p, DATEN.saat), wer = [g.id, w, p.name].join('/');
    assert.notEqual(e.ausgang, 'Zeitgrenze', wer);
    assert.equal(e.ausgang === 'Sieg', kampfbericht(e.welt, [g.id]).sieg, wer);
    assert.equal(e.welt.spielerin.waffe, w, wer);
    assert.equal([...e.buch.tode.values()].reduce((a, b) => a + b, 0), Number(e.ausgang === 'Tod'), wer);
    assert(e.treffer >= [...e.buch.ohneRolle.values()].reduce((a, b) => a + b, 0), wer);
    assert(e.buch.hiebe.size > 0 && e.buch.angriffe.size > 0, wer);
    if (e.lauf && e.ausgang === 'Sieg') assert.equal(e.lauf.phase, e.lauf.schwellen.length, wer);
  }
});

test('Die Haltelinie des Molchs liegt hinter dem Körperkontakt. Vorher Patt, danach Angriff und Sieg', () => {
  const molch = finde('myzelmolch');
  assert('werte' in molch);
  const kontakt = SPIELERIN.radius + MYZELMOLCH.radius + MYZELMOLCH.halbLaenge!;
  const halt = MYZELMOLCH.schlag.reichweite * GEGNER_KI.abstand + SPIELERIN.radius + .01;
  assert(Math.abs(kontakt - 1.48) < 1e-9 && Math.abs(kontakt - halt - .008) < 1e-9);
  assert(kontakt <= MYZELMOLCH.schlag.reichweite + SPIELERIN.radius);
  const alt = zeile({ ...molch, werte: { ...molch.werte, kontaktAngriff: false } }, 'klinge', DATEN.profile[1], 1);
  assert.deepEqual([alt.siege, alt.patt, alt.zeit, alt.treffer, alt.ursachen, alt.nie], [0, 1, DATEN.grenze, 0, [], ['Schnappen']]);
  const neu = zeile(molch, 'klinge', DATEN.profile[1], 1);
  assert.deepEqual([neu.siege, neu.patt, neu.nie], [1, 0, []]);
});

test('Rollfenster Schritt für Schritt wie in der Engine, Rollweg in m', () => {
  const s = neuerKaempfer('s', SPIELERIN, 0, 0);
  assert(setzeRolleAn(s, 1, 0));
  for (let i = 1; i <= Math.ceil(s.werte.rolle.dauer / SCHRITT) + 1; i++) {
    schrittKaempfer(s, SCHRITT);
    assert.equal(decktRolle(i), unverwundbar(s));
    assert(Math.abs(s.x - s.werte.rolle.strecke * Math.min(1, i * SCHRITT / s.werte.rolle.dauer)) < 1e-9);
  }
});

test('Ein verpasster Block allein belegt kein fehlendes Rollfenster. Tod und Kettenglied bleiben reproduzierbar', () => {
  const langsam = zeile(finde('speermann'), 'klinge', DATEN.profile[0], 1);
  assert(langsam.ohneRolle.some(([k]) => k === 'Nachstoss (spät)'));
  const schnell = zeile(finde('axtmann'), 'klinge', DATEN.profile[1], 1);
  assert(schnell.treffer > 0 && !schnell.ohneRolle.length);
  const lauf = () => zeile(finde('werksleib'), 'klinge', DATEN.profile[1], 3);
  const a = lauf();
  assert.deepEqual(a, lauf());
  assert.equal(a.ursachen[0][0], 'kesselschlag+1');
  assert(a.ohneRolle.some(([k]) => k === 'kesselschlag+1 (gebunden)'));
});

test('Bei Mindestreaktion hat jeder einzelne Schlag ein Fenster. Reaktion und Vorlauf entscheiden im Grenzfall', () => {
  for (const g of GEGNER) assert.deepEqual(zuKurz(g, DATEN.mindestens), [], g.id);
  assert.deepEqual(zuKurz(finde('wolf'), DATEN.profile[0].reaktion), ['Nachbiss']);
  assert.deepEqual(zuKurz(finde('wolf'), DATEN.profile[1].reaktion), []);
  assert.deepEqual(zuKurz(finde('speermann'), DATEN.profile[1].reaktion), ['Nachstoss']);
});
