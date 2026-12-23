import assert from 'node:assert/strict';
import { test } from 'node:test';
import roh from '../content/stueck/der-eimer.json';
import { readFileSync } from 'node:fs';
import { werteZiel, zielText } from '../src/spiel/auftraege.js';
import { Bewohner, Stueck } from '../src/data/schema.js';
import { stueckAktiv, stueckausgang, muldeVerlassen, stueckstimme, stuecktiere, type Stueckstand } from '../src/spiel/stueck.js';
import type { GegnerAusgang } from '../src/kampf/kampfende.js';
import { folgenDerBegegnung } from '../src/spiel/begegnungen.js';
import { oeffne, verpacke } from '../src/spiel/speicherformat.js';
import { ergaenzeStand, LEERER_STAND, type Spielstand } from '../src/spiel/spielstand.js';
import { einzelvorkommen } from '../src/world/vorkommen.js';

const s = Stueck.parse(roh);
const leer: Stueckstand = { besiegt: [], gereinigt: [], fragmente: [] };
const tot = { ...leer, besiegt: [s.wolf.id], fragmente: ['eimer-am-becken'] };
const rein = { ...leer, gereinigt: [s.wolf.id], fragmente: ['eimer-am-becken'] };

test('ohne Schalter bleibt das Stück aus', () => {
  assert.equal(stueckAktiv(''), false);
  assert.equal(stueckAktiv('?stueck=0'), false);
  assert.equal(stueckAktiv('?region=oental&stueck=1'), true);
});

test('der Ausgang folgt aus dem Stand', () => {
  assert.equal(stueckausgang(s, leer), null);
  assert.equal(stueckausgang(s, tot), 'getoetet');
  assert.equal(stueckausgang(s, rein), 'gereinigt');
  assert.equal(stueckausgang(s, { ...leer, fragmente: ['eimer-am-becken'] }), 'umgangen');
});

const gesagt = (t: number) => ({ je: { 'dorf-magd': { merker: { 'wolf-tot': t } } } });

test('jede Stimme klingt je Ausgang anders, und vorher sagt niemand etwas', () => {
  const spaeter = { ...tot, bewohner: gesagt(.4) }, danach = { ...rein, auftraege: { [s.auftrag.id]: 'abgeholt' } };
  for (const ort of Object.keys(s.rueckkehr)) {
    assert.equal(stueckstimme(s, leer, ort, 1.3), undefined);
    assert.ok(stueckstimme(s, spaeter, ort, 1.3));
    assert.notEqual(stueckstimme(s, spaeter, ort, 1.3), stueckstimme(s, danach, ort, 1.3));
  }
  assert.equal(stueckstimme(s, tot, 'gibt-es-nicht', 1.3), undefined);
});

test('gewechselt wird nur nach der Entscheidung und außer Sicht', () => {
  assert.equal(muldeVerlassen(s, leer, 5000), false);
  assert.equal(muldeVerlassen(s, { ...leer, fragmente: ['eimer-am-becken'] }, 5000), false);
  for (const stand of [rein, tot]) {
    assert.equal(muldeVerlassen(s, stand, 20), false);
    assert.equal(muldeVerlassen(s, stand, s.wolf.folgtAb), true);
  }
});

test('gereinigt geht der Wolf an den Bach, tot kommen die drei Hasen herunter', () => {
  const orte = (stand: Stueckstand, weg: boolean) => stuecktiere(s, stand, { verlassen: weg, wolfDa: weg }).map(t => [t.id, t.ort]);
  assert.deepEqual(orte(leer, false), [[s.wolf.id, s.wolf.mulde.ort]]);
  assert.deepEqual(orte(rein, false), [[s.wolf.id, s.wolf.mulde.ort]]);
  assert.deepEqual(orte(rein, true), [[s.wolf.id, s.wolf.bach.ort]]);
  assert.equal(orte(tot, false).length, 1);
  assert.deepEqual(orte(tot, true).slice(1), s.nachTod.map(t => [t.id, t.ort]));
  assert.equal(s.nachTod.length, 3, 'Die Alte zählt drei');
});

/** Speichern, Text, Laden: derselbe Weg wie beim Neustart. */
function neustart(stand: Spielstand): Spielstand {
  const o = oeffne(JSON.parse(JSON.stringify(verpacke(stand))), ergaenzeStand);
  assert.equal(o.art, 'ok');
  return (o as Extract<typeof o, { art: 'ok' }>).huelle.spiel;
}

test('der Ausgang des Kampfs steht unter dem Namen des Wolfs und überlebt den Neustart', () => {
  const frisch: Spielstand = { ...LEERER_STAND, region: s.region };
  for (const [ausgang, soll] of [['gereinigt', 'gereinigt'], ['getoetet', 'getoetet'], ['steht', null]] as [GegnerAusgang, string | null][]) {
    const { stand } = folgenDerBegegnung(frisch, {
      sieg: ausgang !== 'steht', markenLadung: null,
      gegner: [{ id: 'wolf-1', art: s.wolf.gegnerart, kreatur: s.wolf.kreatur, mensch: false, platz: 1, ausgang, aufgegeben: false, x: -790, z: 594 }],
    }, { begegnung: s.wolf.id, region: s.region, zeit: 1, vorkommen: s.wolf.id });
    assert.equal(stueckausgang(s, stand), soll);
    assert.equal(stueckausgang(s, neustart(neustart(stand))), soll);
  }
});

test('der Wolf hat einen festen Platz: gleiche Daten, gleicher Ort, kein Würfel', () => {
  const [tier] = [{ id: s.wolf.id, kreatur: s.wolf.kreatur, stufe: s.wolf.stufe, x: -790, z: 594, drehung: 0 }];
  const setze = () => einzelvorkommen([tier], () => 3, () => 451);
  assert.deepEqual(setze(), setze());
  assert.deepEqual(setze()[0].position, [-790, 451, 594]);
});

test('nach der Übergabe bleibt die Lage am Bach auch nach dem Laden', () => {
  const auftraege = { [s.auftrag.id]: 'abgeholt' };
  assert.equal(muldeVerlassen(s, { ...rein, auftraege }, 5), true);
  assert.equal(muldeVerlassen(s, { ...tot, auftraege }, 5), true);
});

test('niemand spricht aus, was die Magd verschweigt', () => {
  assert.doesNotMatch(JSON.stringify([s.auftrag.text, s.fragmente, s.plaetze, s.rueckkehr]), /befallen|infiziert|Pilz/i);
});

test('der Wirt redet erst am Tag nach der Magd vom guten Wasser', () => {
  assert.equal(stueckstimme(s, tot, 'dorf-wirt', .5), undefined, 'Magd weiß noch nichts');
  assert.equal(stueckstimme(s, { ...tot, bewohner: gesagt(.4) }, 'dorf-wirt', .8), undefined, 'derselbe Abend');
  assert.match(stueckstimme(s, { ...tot, bewohner: gesagt(.4) }, 'dorf-wirt', 1.3)!, /guten Wasser/);
  assert.ok(stueckstimme(s, { ...tot, bewohner: gesagt(.4) }, 'dorf-alte', .8), 'die anderen warten nicht');
});

test('eine Quelle: Plätze stehen nur bei den Bewohnern, die Magd spricht nur in ihrem Gespräch', () => {
  for (const [id, p] of Object.entries(s.plaetze)) {
    const b = Bewohner.parse(JSON.parse(readFileSync(`content/bewohner/${id}.json`, 'utf8')));
    assert.ok(b.plaetze[p.platz], `${id}: ${p.platz}`);
    // D919: Mit `fenster` gilt im Stück das Ortsfenster, also der Ortstext.
    const spricht = !!b.gespraech && !b.fenster;
    assert.equal(spricht, p.text === undefined, `${id}: Gespräch oder Ortstext, nicht beides`);
    if (spricht) assert.equal(s.rueckkehr[id], undefined);
  }
});

test('das Ziel steht in den Worten der Magd', () => {
  const zeile = (fragmente: string[]) => zielText(s.auftrag.ziel, werteZiel(s.auftrag.ziel, { ...leer, geheilt: [], regenten: [], fragmente } as never), s.auftrag.zielsatz);
  assert.equal(zeile([]), 'Wasser aus der Mulde holen');
  assert.equal(zeile(['eimer-am-becken']), 'Wasser geholt, zurück zur Magd');
});

test('vor der Rückkehr nennt die Magd die Hasen nicht', () => {
  const g = JSON.parse(readFileSync('content/gespraeche/magd.json', 'utf8'));
  for (const [k, v] of Object.entries(g.knoten)) if (/^(ankunft|bitte|zusage|offen|gesehen)/.test(k)) assert.doesNotMatch(JSON.stringify(v), /Hase/, k);
  assert.doesNotMatch(s.auftrag.text, /Hase/);
});
