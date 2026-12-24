/** D909: Einsicht aus dem Spielstand, Lernen, Fährte, Sammlerblick, Speicherrunde. */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { Auftrag, Oekonomie, Region, Revierkarte } from '../src/data/schema.js';
import type { Stelle } from '../src/spiel/kraeuter.js';
import { baueRevierwelt, regelnAus } from '../src/spiel/reviere.js';
import { GRATHORN, KEILER, REINIGEN } from '../src/kampf/echtzeit.js';
import { HEILER, PROFILE, kampf } from '../tools/kampfbot.js';
import { oeffne, verpacke } from '../src/spiel/speicherformat.js';
import { ergaenzeStand, LEERER_STAND, type Spielstand } from '../src/spiel/spielstand.js';
import { KLETTERN_JE_SEK, neueAusdauer, schritt, verbrauche, type Ausdauer } from '../src/spieler/ausdauer.js';
import { KLETTERN_TEMPO } from '../src/spieler/tempo.js';
import { bekanntePflanze, dauerzehrung, faehrte, faehrtentext, freieEinsicht, griffwerte, kann, lernbar, lerne, TECHNIKEN, verdient, WIRKT } from '../src/spiel/techniken.js';

const lies = (p: string) => JSON.parse(readFileSync(p, 'utf8'));
const alle = (ordner: string) => readdirSync(ordner).filter(f => f.endsWith('.json')).map(f => lies(`${ordner}/${f}`));
const auftraege = alle('content/auftraege').map(a => Auftrag.parse(a)), regionen = alle('content/regions').map(r => Region.parse(r));
const Q = { auftraege, regionen };
const welt = baueRevierwelt(alle('content/reviere').map(k => Revierkarte.parse(k)), regionen), regeln = regelnAus(Oekonomie.parse(lies('content/oekonomie.json')));
const stand = (neu: Partial<Spielstand> = {}): Spielstand => ({ ...LEERER_STAND, region: 'oental', ...neu });
const fertig = (region: string): Partial<Spielstand> => ({
  auftraege: Object.fromEntries(auftraege.filter(a => a.region === region).map(a => [a.id, 'abgeholt' as const])),
  fragmente: regionen.filter(r => r.id === region).flatMap(r => (r.verborgeneOrte ?? []).flatMap(o => o.fragment ? [o.fragment] : [])),
});

test('Einsicht kommt aus Orten, Folgeaufträgen, Linien und Regenten, nicht aus Kämpfen', () => {
  assert.equal(verdient(stand({ besiegt: ['wolf:1:1', 'verhaertet:a'], gereinigt: ['wolf:2:2'] } as Partial<Spielstand>), Q), 0);
  assert.equal(verdient(stand({ regenten: ['flussvater'] }), Q), 2);
  assert.equal(verdient(stand({ fragmente: ['kirchturm'] }), Q), 1);
  assert.equal(verdient(stand({ auftraege: { 'wer-wirklich-kommt': 'abgeholt' } }), Q), 2, 'Figurenlinie');
  assert.equal(verdient(stand({ auftraege: { 'der-kern-im-stau': 'abgeholt' } }), Q), 1, 'Folgeauftrag');
  assert.equal(verdient(stand({ auftraege: { 'harz-fuer-die-esse': 'abgeholt', 'der-kern-im-stau': 'angenommen' } }), Q), 0);
});

test('Œntal und Fahlmoos zusammen geben genug für alle elf Techniken', () => {
  const o = fertig('oental'), f = fertig('fahlmoos');
  const ganz = verdient(stand({ auftraege: { ...o.auftraege, ...f.auftraege }, fragmente: [...o.fragmente!, ...f.fragmente!], regenten: ['flussvater', 'brutmutter'] }), Q);
  assert(ganz >= TECHNIKEN.reduce((a, t) => a + t.kosten, 0), `${ganz}`);
});

test('Lernen kostet Einsicht, einmal, und bietet nur an, was wirkt', () => {
  let s = stand({ regenten: ['flussvater'] });
  assert.deepEqual(lernbar(stand(), Q).map(z => [z.id, z.kann]), TECHNIKEN.filter(t => WIRKT.has(t.id) && !(t.vorher && WIRKT.has(t.vorher))).map(t => t.id).map(id => [`lernen:${id}`, false]));
  s = { ...s, ...lerne('lernen:wundblick', s, Q)! };
  assert.equal(freieEinsicht(s, Q), 1);
  assert.equal(lerne('lernen:wundblick', s, Q), null);
  assert.equal(lerne('lernen:leiser-tritt', s, Q), null, 'wirkt noch nicht');
  s = { ...s, ...lerne('lernen:faehrte', s, Q)! };
  assert.equal(lerne('lernen:sammlerblick', s, Q), null, 'keine Einsicht mehr');
  assert.deepEqual([kann('faehrte', s), kann('sammlerblick', s)], [true, false]);
  assert.equal(lerne('dorf-alte:sud-lebenssud', s, Q), null);
});

test('Fährte: Zustand des Reviers und die nächste Grenze', () => {
  const kern = welt.reviereVon('oental').find(r => r.id === 'oental-terrasse')!.kern;
  assert.equal(faehrte(welt, regeln, stand(), kern[0], kern[1], false)!.hier, 'befallen');
  assert.equal(faehrte(welt, regeln, stand(), kern[0], kern[1], true)!.hier, 'ruhig', 'geheilte Region');
  const tot = (art: 'getoetet' | 'gereinigt') => stand({ begegnungen: Array.from({ length: 30 }, (_, i) => ({ art, gegnerId: `t${i}`, region: 'oental', x: kern[0], z: kern[1], zeit: i })) });
  assert.equal(faehrte(welt, regeln, tot('getoetet'), kern[0], kern[1], false)!.hier, 'leer');
  assert.equal(faehrte(welt, regeln, tot('gereinigt'), kern[0], kern[1], false)!.hier, 'ruhig');
  // Von der Mitte nach Westen laufen: Irgendwo meldet sich die Grenze, und dahinter liegt ein anderes Revier.
  let x = kern[0]; while (!faehrte(welt, regeln, stand(), x, kern[1], false)!.grenze) x -= 20;
  assert(faehrte(welt, regeln, stand(), x, kern[1], false)!.grenze! <= 160);
  assert.equal(faehrtentext({ hier: 'befallen', grenze: 60, dahinter: 'ruhig' }), 'Revier befallen, Grenze 60 m, dort ruhig');
  assert.equal(faehrtentext({ hier: 'leer', grenze: 60, dahinter: 'leer' }), 'Revier leer, Grenze 60 m');
});

test('Sammlerblick zeigt nur bekannte Pflanzen, die gerade stehen', () => {
  const stellen: Stelle[] = [{ id: 'a', gegenstand: 'schafgarbe', x: 0, z: 10 }, { id: 'b', gegenstand: 'schafgarbe', x: 0, z: 90 }, { id: 'c', gegenstand: 'baldrianwurzel', x: 0, z: 5 }];
  assert.equal(bekanntePflanze(stellen, stand(), 0, 0), null);
  assert.equal(bekanntePflanze(stellen, stand({ beutel: { schafgarbe: 1 } }), 0, 0)?.stelle.id, 'a');
  assert.equal(bekanntePflanze(stellen, stand({ gepflueckt: { a: 0 } }), 0, 0)?.stelle.id, 'b', 'a ist abgeerntet');
  assert.equal(bekanntePflanze(stellen, stand({ gepflueckt: { a: 0 } }), 0, -150), null, 'zu weit weg');
});

test('D917: Langer Atem trägt an der höchsten Klippe hinauf und bis zur Tafel im Absetzbecken, nicht über die Flut', () => {
  assert.equal(dauerzehrung(stand()), 1);
  const s = stand({ gelernt: ['langer-atem'] }), anteil = dauerzehrung(s);
  const sekunden = (rate: number, dauerzehrung?: number) => { let a: Ausdauer = { ...neueAusdauer(), dauerzehrung }, t = 0; while (!a.erschoepft) { a = schritt(a, 1 / 60, rate); t += 1 / 60; } return t; };
  const wand = (d?: number) => sekunden(KLETTERN_JE_SEK, d) * KLETTERN_TEMPO, wasser = (d?: number) => sekunden(9, d) * 1.6;
  // 14 m misst die höchste Klippe (`baueKlippen`), 21 m das Wasser vor der Tafel, 248 m die kürzeste Werkzeugstrecke (Traversal v2).
  assert.ok(wand() < 14 && wand(anteil) > 14, `${wand()} ${wand(anteil)}`);
  assert.ok(wasser() < 21 && wasser(anteil) > 21 && wasser(anteil) < 248 / 4, `${wasser()} ${wasser(anteil)}`);
  // Ein Sprung kostet weiter dasselbe, und Verschnaufen geht nicht schneller.
  assert.equal(verbrauche({ ...neueAusdauer(), dauerzehrung: anteil }, 12).wert, 88);
  assert.equal(schritt({ wert: 50, seitZehrung: 5, erschoepft: false, dauerzehrung: anteil }, 1).wert, schritt({ wert: 50, seitZehrung: 5, erschoepft: false }, 1).wert);
});

test('Der Spielstand behält Gelerntes, alte Stände laden ohne', () => {
  const runde = (s: Spielstand) => (oeffne(JSON.parse(JSON.stringify(verpacke(s))), ergaenzeStand) as unknown as { huelle: { spiel: Spielstand } }).huelle.spiel;
  assert.deepEqual(runde(stand({ gelernt: ['wundblick'] })).gelernt, ['wundblick']);
  assert.equal(kann('wundblick', runde(stand())), false);
});

test('D910: Ruhige Hand erst nach Wundblick; beide Techniken helfen beim Reinigen und machen es nicht sicher', () => {
  let s = stand({ regenten: ['flussvater', 'brutmutter', 'werksleib'] });
  assert.equal(lerne('lernen:ruhige-hand', s, Q), null);
  assert.equal(griffwerte(s), undefined);
  for (const id of ['wundblick', 'ruhige-hand', 'zweiter-griff']) s = { ...s, ...lerne(`lernen:${id}`, s, Q)! };
  assert.deepEqual(griffwerte(s), { behaltBeiTreffer: 0.9, verfallJeSekunde: 0 });
  assert.equal(freieEinsicht(s, Q), 0);
  const siege = (werte: object) => Array.from({ length: 80 }, (_, i) => kampf([KEILER, GRATHORN], 'klinge', PROFILE[1], i + 1, undefined, 1, undefined,
    { modus: 'immer', werte: { ...REINIGEN, ...werte } }, HEILER)).filter(e => e.sieg).length;
  const ohne = siege({}), mit = siege(griffwerte(s)!);
  assert(mit > ohne && mit < 78, `${mit} statt ${ohne} von 80`);
});
