/** D867: der volle Eimer, wer davon trinkt, das Geleit des Burschen und die Zweige im Gespräch der Magd. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { Bewohner, Gespraech, Stueck, type Bewohnergedaechtnis, type Eimerstand } from '../src/data/schema.js';
import type { Augenblick } from '../src/bewohner/bedingungen.js';
import { bemerkung } from '../src/bewohner/bemerkungen.js';
import { NEUES_GEDAECHTNIS } from '../src/bewohner/gedaechtnis.js';
import { aufWeg, GELEIT_ANFANG, geleitschritt, type Geleitlauf } from '../src/bewohner/geleit.js';
import { antworte, beende, beginne, type Schritt } from '../src/bewohner/gespraech.js';
import { BRAUCHT_HAENDE, getrunken, gibAb, stelleHin, haelt, nimmAuf, ruck, schoepfe, schuetteAus, stelleAb, trage, vorHandtat, wasserlage, weichtVor } from '../src/spiel/eimer.js';
import { ergaenzeStand } from '../src/spiel/spielstand.js';

const lies = (p: string) => JSON.parse(readFileSync(p, 'utf8'));
const s = Stueck.parse(lies('content/stueck/der-eimer.json')), r = s.eimer!, g = s.geleit!;
const magd = Gespraech.parse(lies('content/gespraeche/magd.json'));
const voll: Eimerstand = { wo: 'hand', fuellung: r.fuellung };
const gehe = (e: Eimerstand, tempo: number, sekunden: number, dt = 1 / 60) => {
  let liter = 0;
  for (let t = 0; t < sekunden - 1e-9; t += dt) { const x = trage(r, e, tempo, dt); e = x.stand; liter += x.verschuettet; }
  return { e, liter };
};

test('Gehen verschüttet nichts, Rennen schon, und irgendwann schwappt nichts mehr', () => {
  assert.equal(gehe(voll, 4.2, 240).e.fuellung, .75, 'der ganze Rückweg im Gehen');
  const kurz = gehe(voll, 8.5, 5), lang = gehe(voll, 8.5, 120);
  assert(kurz.e.fuellung < .75 && kurz.e.fuellung > .5, `kurz ${kurz.e.fuellung}`);
  assert(Math.abs(lang.e.fuellung - r.schwappen.restBeimRennen) < .01, 'bleibt am Rest stehen');
  assert(Math.abs(lang.liter - (.75 - lang.e.fuellung) * r.liter) < 1e-6, 'kein Wasser verschwindet ungezählt');
  assert(haelt(r, 0) === 1 && haelt(r, 6) < haelt(r, 5) && Math.abs(haelt(r, 99) - r.schwappen.restBeimRennen) < 1e-9);
});
test('Verschütten hängt nicht an der Bildrate', () => {
  assert(Math.abs(gehe(voll, 8.5, 10, 1 / 30).e.fuellung - gehe(voll, 8.5, 10, 1 / 120).e.fuellung) < 1e-3);
});
test('Zum Kämpfen steht er am Boden, mit allem, was drin ist', () => {
  for (const tat of BRAUCHT_HAENDE) assert.notEqual(vorHandtat(voll, tat, [3, 4])!.wo === 'hand' && tat !== 'schwimmen', true, tat);
  const steht = vorHandtat(voll, 'kampf', [3, 4])!;
  assert.deepEqual(steht, { wo: 'steht', fuellung: .75, ort: [3, 4] });
  assert.equal(ruck(r, steht, 'treffer').stand, steht);
  assert.equal(nimmAuf(r, steht, [30, 4]), steht, 'zu weit weg');
  assert.deepEqual(nimmAuf(r, steht, [4, 4]), voll);
  assert.equal(vorHandtat(undefined, 'kampf', [0, 0]), undefined);
  assert.equal(vorHandtat(voll, 'schwimmen', [0, 0])!.fuellung, 0);
  assert(ruck(r, voll, 'treffer').stand.fuellung < ruck(r, voll, 'sprung').stand.fuellung);
  assert.equal(ruck(r, voll, 'sturz').stand.fuellung, 0);
});
test('Schöpfen nur am Becken, nachfüllen geht, nach dem Ende nicht mehr', () => {
  assert.equal(schoepfe(r, undefined, [50, 0], [0, 0]), undefined);
  assert.deepEqual(schoepfe(r, { wo: 'hand', fuellung: .1 }, [1, 0], [0, 0]), voll);
  const fort = stelleAb(voll, [90, 0]);
  assert.equal(schoepfe(r, fort, [1, 0], [0, 0]), fort, 'der Eimer steht woanders');
  const weg = schuetteAus(voll, 1)!;
  assert.equal(schoepfe(r, weg, [0, 0], [0, 0]), weg);
});
test('Wer getrunken hat, zeigt sich später, und nur soweit das Wasser reicht', () => {
  const ab = gibAb(r, voll, 1.4)!;
  assert.deepEqual(getrunken(r, ab, 1.9), ['dorf-magd']);
  assert.deepEqual(getrunken(r, ab, 2.1), ['dorf-magd', 'dorf-alte', 'dorf-wirt']);
  assert.deepEqual(getrunken(r, ab, 3.1).length, 4);
  assert.deepEqual(getrunken(r, gibAb(r, { wo: 'hand', fuellung: .45 }, 1.4), 9), ['dorf-magd', 'dorf-alte']);
  assert.equal(gibAb(r, { wo: 'hand', fuellung: .1 }, 1)!.wo, 'hand');
  assert.deepEqual(getrunken(r, schuetteAus(voll, 1), 9), []);
  const rein = { besiegt: [], gereinigt: [s.wolf.id], fragmente: [] };
  assert.deepEqual(weichtVor(s, rein, 9), ['dorf-magd']);
  assert(weichtVor(s, { ...rein, eimer: ab }, 2.1).includes('dorf-alte'));
  assert.deepEqual(weichtVor(s, { ...rein, gereinigt: [], besiegt: [s.wolf.id], eimer: ab }, 9), []);
});
test('Spielstand: alter Stand lädt ohne Eimer, ein beschädigter Eimer kostet nichts', () => {
  assert.equal(ergaenzeStand({ region: 'oental' }).eimer, undefined);
  assert.deepEqual(ergaenzeStand({ region: 'oental', eimer: voll }).eimer, voll);
  const kaputt = ergaenzeStand({ region: 'oental', fragmente: ['x'], eimer: { wo: 'steht', fuellung: 9 } });
  assert.equal(kaputt.eimer, undefined);
  assert.deepEqual(kaputt.fragmente, ['x']);
});

const weg: [number, number][] = [[0, 0], [100, 0], [100, 100]];
/** Der Spieler läuft den Weg mit festem Tempo ab. */
function begleite(tempo: (t: number) => number, sekunden: number, kampfAb = Infinity) {
  let lauf: Geleitlauf = GELEIT_ANFANG, s = 0;
  const gesagt: string[] = [], dt = .1; let weiteste = 0, sprung = 0;
  for (let t = 0; t < sekunden; t += dt) {
    s = Math.min(200, s + tempo(t) * dt);
    const vor = aufWeg(weg, lauf.s).ort, x = geleitschritt(g, weg, lauf, { spieler: aufWeg(weg, s).ort, dt, imKampf: t >= kampfAb, bereit: true });
    lauf = x.lauf; if (x.sagt) gesagt.push(x.sagt);
    const nach = aufWeg(weg, lauf.s).ort;
    sprung = Math.max(sprung, Math.hypot(nach[0] - vor[0], nach[1] - vor[1]) / dt); weiteste = Math.max(weiteste, lauf.s);
  }
  return { lauf, gesagt, weiteste, sprung };
}
test('Der Bursche geht mit, sagt alles in Ruhe und kehrt am Ende um', () => {
  const x = begleite(() => 4.2, 400);
  assert.deepEqual(x.gesagt, [g.anfang, ...g.saetze.map(y => y.sagt), g.abschied]);
  assert.equal(x.lauf.phase, 'fertig');
  assert(x.sprung <= g.tempo + 1e-6, `Tempo ${x.sprung}`);
});
test('Wer davonrennt, hört einen Zuruf und verliert ihn; im Kampf läuft er wortlos', () => {
  const x = begleite(() => 8.5, 200);
  assert.deepEqual(x.gesagt.slice(-2), [g.ruf, g.abbruch]);
  assert.equal(x.lauf.phase, 'fertig');
  const k = begleite(() => 4.2, 300, 5);
  assert.deepEqual(k.gesagt, [g.anfang]);
  assert.equal(k.lauf.phase, 'fertig');
});
test('Bleibt der Spieler stehen, bleibt er stehen, und ohne Auftrag geht er nicht los', () => {
  const x = begleite(t => (t < 10 ? 4.2 : 0), 100);
  assert.equal(x.lauf.phase, 'geht');
  assert(x.weiteste < 42 + g.vor + 1);
  assert.equal(geleitschritt(g, weg, GELEIT_ANFANG, { spieler: [0, 0], dt: 1, imKampf: false, bereit: false }).lauf.phase, 'wartet');
});

test('Der Weg des Burschen beginnt an seinem Platz, trägt alle Sätze und endet bei den Spuren', () => {
  const m = ([la, lo]: readonly number[]) => [lo * 111320 * Math.cos(47.733 * Math.PI / 180), la * 111320];
  const d = (a: readonly number[], b: readonly number[]) => Math.hypot(m(a)[0] - m(b)[0], m(a)[1] - m(b)[1]);
  assert(d(g.weg[0], Bewohner.parse(lies(`content/bewohner/${g.wer}.json`)).plaetze.bach.ort) < 5);
  assert(d(g.weg.at(-1)!, s.fragmente[0].ort) < 8);
  const lang = g.weg.slice(1).reduce((n, p, i) => n + d(p, g.weg[i]), 0);
  assert(g.saetze.at(-1)!.beiMeter + g.pause * g.tempo < lang + 10, `Weg ${lang}`);
  assert(g.saetze.every((x, i, l) => !i || x.beiMeter > l[i - 1].beiMeter));
});

const LEER = { fragmente: [] as string[], regenten: [], geheilt: [], auftraege: {}, besiegt: [] as string[], gereinigt: [] as string[], begegnungen: [] };
const jetzt = (e: Eimerstand | undefined, was: 'tot' | 'rein' | 'geht', gd: Bewohnergedaechtnis = NEUES_GEDAECHTNIS, tag = .5, abgeholt = false): Augenblick => ({
  welt: { ...LEER, fragmente: ['eimer-am-becken'], besiegt: was === 'tot' ? [s.wolf.id] : [], gereinigt: was === 'rein' ? [s.wolf.id] : [] },
  auftrag: id => (id === s.auftrag.id ? abgeholt ? 'abgeholt' : 'erfuellt' : 'gesperrt'), gedaechtnis: gd, tag, jetztMs: 0, waffe: false, tut: 'stehen',
  wasser: { lage: wasserlage(r, e), getrunken: getrunken(r, e, tag) } });
const waehle = (x: Schritt, text: string, a: Augenblick): Schritt => {
  const w = x.lauf!.antworten.filter(y => y.text.includes(text));
  assert.equal(w.length, 1, `„${text}“ steht ${w.length}-mal in ${x.lauf!.antworten.map(y => y.text)}`);
  return antworte(magd, w[0], { ...a, gedaechtnis: x.gedaechtnis });
};
test('Abgeben führt in die bekannte Heimkehr, Ausschütten beendet ohne Lohn', () => {
  for (const [was, knoten] of [['tot', 'nach-tot'], ['geht', 'nach-umgangen']] as const) {
    const a = jetzt(voll, was), x = beginne(magd, a);
    assert.equal(x.lauf!.knoten, 'wasser-bringen');
    const gibt = waehle(x, 'hinstellen', a);
    assert.equal(gibt.lauf!.knoten, knoten);
    assert(gibt.wirkungen.some(w => w.art === 'wasser' && w.tat === 'abgeben') && gibt.wirkungen.some(w => w.art === 'auftrag' && w.tat === 'abschliessen'));
    const kippt = waehle(x, 'ausschütten', a);
    assert.equal(kippt.lauf!.knoten, 'ausgeschuettet');
    assert.deepEqual(kippt.wirkungen.map(w => w.art === 'gib' ? '' : w.tat), ['ausschuetten', 'beenden']);
    const morgen = beginne(magd, jetzt(schuetteAus(voll, .5), was, kippt.gedaechtnis, 1.3, true));
    assert.equal(morgen.lauf!.knoten, 'morgen-ohne-wasser');
  }
  const a = jetzt(voll, 'rein'), x = beginne(magd, a);
  assert.equal(x.lauf!.knoten, 'nach-rein');
  assert.equal(waehle(x, 'ausschütten', a).lauf!.knoten, 'ausgeschuettet');
  assert(waehle(x, 'tut keinem', a).wirkungen.some(w => w.art === 'wasser' && w.tat === 'abgeben'));
});
test('Leer heimgekommen: noch einmal gehen oder den Rest hinstellen, nie eine Sackgasse', () => {
  const e: Eimerstand = { wo: 'hand', fuellung: .2 };
  for (const [was, knoten] of [['tot', 'rest-tot'], ['geht', 'rest-geht']] as const) {
    const a = jetzt(e, was), x = beginne(magd, a);
    assert.equal(x.lauf!.knoten, 'wasser-leer');
    const nochmal = waehle(x, 'noch einmal', a);
    assert.equal(nochmal.wirkungen.length, 0);
    assert.equal(beginne(magd, { ...jetzt(voll, was), gedaechtnis: nochmal.gedaechtnis }).lauf!.knoten, 'wasser-bringen');
    const rest = waehle(x, 'was noch da ist', a);
    assert.equal(rest.lauf!.knoten, knoten);
    assert(rest.wirkungen.some(w => w.art === 'auftrag' && w.tat === 'abschliessen'));
  }
});
test('D1200: Wer das Gespräch immer wieder abbricht, hat den Eimer noch in der Hand, und sie tut nicht, als hätte sie ihn', () => {
  for (const [e, knoten] of [[voll, 'wasser-bringen'], [{ wo: 'hand', fuellung: .2 }, 'wasser-leer']] as [Eimerstand, string][]) for (const was of ['tot', 'geht'] as const) {
    let gd = NEUES_GEDAECHTNIS;
    for (let i = 0; i < 6; i++) {
      const x = beginne(magd, jetzt(e, was, gd));
      assert.equal(x.lauf!.knoten, i < 3 ? knoten : knoten + '-still');
      assert(x.lauf!.antworten.some(w => /[Hh]instellen/.test(w.text)));
      gd = beende({ ...jetzt(e, was), gedaechtnis: x.gedaechtnis }).gedaechtnis;
    }
  }
});
test('D873: Fast leer hingestellt steht er auf dem Boden, aus der Hand ist er in jedem Fall', () => {
  const rest = stelleHin(r, { wo: 'hand', fuellung: .2 }, [3, 4], .6);
  assert.deepEqual(rest, { wo: 'steht', fuellung: .2, ort: [3, 4] });
  assert.deepEqual(getrunken(r, rest, 9), []);
  assert.equal(stelleHin(r, voll, [3, 4], .6).wo, 'abgegeben');
});
test('D874: Nach dem Reinigen sieht sie den fast leeren Eimer, sagt es einmal und nimmt ihn trotzdem', () => {
  const rest: Eimerstand = { wo: 'hand', fuellung: .2 };
  const sagt = (x: Schritt) => x.lauf!.fassung.zeilen.map(z => z.sagt ?? '').join(' ');
  for (const [wahl, wort] of [['Meinen Sie mich', /nicht mehr drin/], ['tut keinem', /nichts mehr drin/]] as const) {
    const a = jetzt(rest, 'rein'), x = waehle(beginne(magd, a), wahl, a), v = jetzt(voll, 'rein');
    assert.match(sagt(x), wort);
    assert.doesNotMatch(sagt(waehle(beginne(magd, v), wahl, v)), wort, 'beim vollen Eimer nicht');
    assert(x.wirkungen.some(w => w.art === 'wasser' && w.tat === 'abgeben'));
    const steht = stelleHin(r, rest, [0, 0], .5);
    assert.notEqual(beginne(magd, jetzt(steht, 'rein', x.gedaechtnis, .6, true)).lauf!.knoten, 'rest-nachgereicht', 'er steht schon da');
  }
  // Mitten in der Übergabe weggegangen: Der Eimer ist noch in der Hand.
  const x = beginne(magd, jetzt(rest, 'rein')), b = jetzt(rest, 'rein', x.gedaechtnis, .6, true), spaeter = beginne(magd, b);
  assert.equal(spaeter.lauf!.knoten, 'rest-nachgereicht');
  const hin = waehle(spaeter, 'hinstellen', b);
  assert.equal(hin.lauf, null);
  assert.deepEqual(hin.wirkungen, [{ art: 'wasser', tat: 'abgeben' }]);
  assert(hin.gedaechtnis.merker['eimer-steht'] !== undefined);
});
test('D875: Erst der große, dann der kleine Eimer: beides geht in einem Gespräch', () => {
  for (const [e, knoten] of [[{ wo: 'hand', fuellung: .2 }, 'rest-dazu'], [voll, 'wasser-danke']] as [Eimerstand, string][]) {
    const a = jetzt(e, 'rein'), frage = waehle(beginne(magd, a), 'großen Eimer', a);
    for (const antwort of ['stand oben', 'unterwegs', 'Nichts sagen']) {
      const x = waehle(frage, antwort, a), y = waehle(x, 'kleinen auch', a);
      assert.equal(y.lauf!.knoten, knoten);
      assert(y.wirkungen.some(w => w.art === 'wasser' && w.tat === 'abgeben'));
    }
  }
  const { wasser: _, ...ohne } = jetzt(undefined, 'rein');
  assert.deepEqual(waehle(waehle(beginne(magd, ohne), 'großen Eimer', ohne), 'stand oben', ohne).lauf!.antworten.map(x => x.text), ['[Weitergehen.]']);
});
test('D875: Nachts, wenn sie im Schuppen ist, wird nichts übergeben; am Morgen schon', () => {
  const nachts = { ...jetzt(voll, 'rein', NEUES_GEDAECHTNIS, .97), tut: 'drinnen' as const, platz: 'schuppen' }, x = beginne(magd, nachts);
  assert.equal(x.lauf!.knoten, 'rein-nachts');
  assert.deepEqual([x.wirkungen.length, x.gedaechtnis.merker['wolf-rein']], [0, undefined]);
  assert.equal(beginne(magd, { ...nachts, gedaechtnis: x.gedaechtnis }).lauf!.knoten, 'rein-nachts-still');
  assert.equal(beginne(magd, { ...nachts, tut: 'stehen' }).lauf!.knoten, 'rein-nachts', 'auch auf dem Heimweg');
  assert.equal(beginne(magd, jetzt(voll, 'rein', x.gedaechtnis, 1.3)).lauf!.knoten, 'nach-rein');
});
test('Weggegangen, ohne abzugeben: Sie fragt noch einmal nach', () => {
  const a = jetzt(voll, 'rein'), x = beginne(magd, a);
  assert.equal(beginne(magd, { ...jetzt(voll, 'rein', x.gedaechtnis, .6, true) }).lauf!.knoten, 'wasser-nachgereicht');
});
test('Ohne Eimer bleibt alles, wie es war', () => {
  const ohne = (was: 'tot' | 'rein' | 'geht') => { const { wasser: _, ...a } = jetzt(undefined, was); return beginne(magd, a).lauf!.knoten; };
  assert.deepEqual([ohne('tot'), ohne('rein'), ohne('geht')], ['nach-tot', 'nach-rein', 'nach-umgangen']);
});
test('Alte, Wirt und Bursche verändern sich erst, nachdem sie getrunken haben', () => {
  for (const [id, wort] of [['dorf-alte', /nicht gezählt/], ['dorf-wirt', /zu schade/], ['dorf-bursche', /um vier/]] as const) {
    const b = Bewohner.parse(lies(`content/bewohner/${id}.json`)), ab = gibAb(r, voll, .5);
    const satz = (tag: number) => { const f = bemerkung(b, { ...jetzt(ab, 'tot', NEUES_GEDAECHTNIS, tag, true), andere: () => NEUES_GEDAECHTNIS }, undefined); return f?.zeilen[0].sagt ?? ''; };
    assert.doesNotMatch(satz(.9), wort, id);
    assert.match(satz(2.4), wort, id);
  }
});
