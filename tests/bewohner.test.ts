/** D862: Bewohner — Bedingungen, Gespräch als Graph, Gedächtnis, Tageslauf. */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { Bewohner, Gespraech, type Bewohnergedaechtnis, type Fassung } from '../src/data/schema.js';
import { gilt, zuTagesbeginn, type Augenblick } from '../src/bewohner/bedingungen.js';
import { bemerkung, BEMERKUNG_PAUSE } from '../src/bewohner/bemerkungen.js';
import { ausgangVon, merke, NEUES_GEDAECHTNIS, RUHE_TAGE, wortlaut } from '../src/bewohner/gedaechtnis.js';
import { antworte, beende, beginne, type Schritt } from '../src/bewohner/gespraech.js';
import { ablaufVon, aufenthalt, baueFahrplan, gehtHeim, type Punkt } from '../src/bewohner/tageslauf.js';
import { Spieluhr, TAG_SEKUNDEN } from '../src/bewohner/uhr.js';
import { pruefeBewohner, pruefeGespraech, type Bestand } from '../src/bewohner/pruefung.js';
import { oeffne, verpacke } from '../src/spiel/speicherformat.js';
import { ergaenzeStand } from '../src/spiel/spielstand.js';
import type { Weltstand } from '../src/spiel/wanderfiguren.js';

const lies = (p: string) => JSON.parse(readFileSync(p, 'utf8'));
const vorlage = lies('tests/vorlagen/bewohner-eimer.json');
const roh = Gespraech.parse(lies('content/gespraeche/magd.json'));
/** Mit Platzhalter-IDs, solange story die echten nicht geliefert hat. */
const magd: Gespraech = { ...roh, bezuege: { auftraege: vorlage.auftraege, begegnungen: vorlage.begegnungen, fragmente: vorlage.fragmente } };
const WOLF: string = vorlage.begegnungen.wolf, EIMER: string = vorlage.fragmente.eimer, MULDE: string = vorlage.auftraege.mulde;

const LEER: Weltstand = { fragmente: [], regenten: [], geheilt: [], auftraege: {}, besiegt: [], gereinigt: [], begegnungen: [] };
const begegnung = (art: 'getoetet' | 'gereinigt' | 'umgangen', id = WOLF, zeit = 0) => ({ art, gegnerId: id, region: 'oental', x: 0, z: 0, zeit });
const augenblick = (z: Partial<Augenblick> = {}): Augenblick => ({
  welt: LEER, auftrag: id => (id === MULDE ? 'offen' : 'gesperrt'), gedaechtnis: NEUES_GEDAECHTNIS, tag: .3, jetztMs: 1e9,
  waffe: false, tut: 'schoepfen', ...z });
const satz = (f: Fassung) => f.zeilen.map(z => z.sagt ?? '').join(' ').trim();
/** Ein Gespräch mit festen Antworten führen; gibt alles Gehörte und das Gedächtnis danach zurück. */
function fuehre(a: Augenblick, ...antworten: string[]) {
  let s: Schritt = beginne(magd, a);
  const start = s.lauf!.knoten, gehoert = [satz(s.lauf!.fassung)], wirkungen = [...s.wirkungen], knoten = [start];
  for (const text of antworten) {
    const wahl = s.lauf!.antworten.find(x => x.text.includes(text));
    assert(wahl, `„${text}“ steht nicht zur Wahl: ${s.lauf!.antworten.map(x => x.text).join(' | ')}`);
    s = antworte(magd, wahl, { ...a, gedaechtnis: s.gedaechtnis });
    wirkungen.push(...s.wirkungen);
    if (s.lauf) { gehoert.push(satz(s.lauf.fassung)); knoten.push(s.lauf.knoten); }
  }
  return { start, knoten, gehoert, wirkungen, g: s.lauf ? beende({ ...a, gedaechtnis: s.gedaechtnis }).gedaechtnis : s.gedaechtnis };
}

test('Ausgang zählt nur dieses eine Tier, der schwerste gilt', () => {
  const w = (...b: ReturnType<typeof begegnung>[]) => ({ ...LEER, begegnungen: b });
  assert.equal(ausgangVon(w(begegnung('getoetet', 'k7-wolf:3:4')), WOLF), 'keiner');
  assert.equal(ausgangVon(w(begegnung('umgangen')), WOLF), 'gesehen');
  assert.equal(ausgangVon(w(begegnung('umgangen'), begegnung('gereinigt')), WOLF), 'gereinigt');
  assert.equal(ausgangVon(w(begegnung('gereinigt'), begegnung('getoetet')), WOLF), 'getoetet');
});

test('D1106: `erreicht` fragt das Ziel eines Auftrags ab, ohne Auskunft gilt es nie', () => {
  const b = { art: 'erreicht', auftrag: MULDE } as const;
  assert.equal(gilt(b, augenblick()), false);
  assert.equal(gilt(b, augenblick({ erreicht: id => id === MULDE })), true);
  assert.equal(gilt({ art: 'nicht', b }, augenblick({ erreicht: id => id === MULDE })), false);
  assert.match(readFileSync('src/bewohner/benutzeBewohner.ts', 'utf8'), /erreicht: a => .*werteZiel\(x\.ziel, taten\)\.erfuellt/);
});

test('Nicht gelieferte IDs schlafen: kein Zweig des Stücks geht auf', () => {
  const a = augenblick({ welt: { ...LEER, begegnungen: [begegnung('getoetet')], fragmente: [EIMER] }, auftrag: () => 'offen',
    gedaechtnis: { ...NEUES_GEDAECHTNIS, gespraeche: 1 } });
  const ohne: Gespraech = { ...magd, bezuege: { auftraege: { mulde: null }, begegnungen: { wolf: null }, fragmente: { eimer: null } } };
  assert.equal(beginne(ohne, a).lauf!.knoten, 'saat');
  assert.equal(beginne(magd, a).lauf!.knoten, 'nach-tot');
});

const zugesagt = () => fuehre(augenblick(), 'tragen Sie da', 'Brauchen Sie', 'Was tut er', 'gehe hinauf');
const angenommen = (id: string) => (id === MULDE ? 'angenommen' as const : 'gesperrt' as const);

test('Bitte: Rasten und Weg stehen im ersten Gespräch, die Zusage nimmt den Auftrag an', () => {
  const r = zugesagt();
  assert.equal(r.start, 'ankunft');
  assert.match(r.gehoert[0], /im Schuppen/);
  assert.deepEqual(r.wirkungen, [{ art: 'auftrag', auftrag: MULDE, tat: 'annehmen' }]);
  assert(r.g.merker['mulde-zugesagt'] !== undefined && r.g.gespraeche === 1);
});

test('Rückkehr nach Töten, Reinigen, Begegnen und unverrichtet: vier Verläufe ohne gemeinsamen Satz', () => {
  const g = zugesagt().g;
  const nach = (...b: ReturnType<typeof begegnung>[]) => {
    const a = augenblick({ gedaechtnis: g, tag: .8, auftrag: angenommen, welt: { ...LEER, begegnungen: b } });
    const s = beginne(magd, a), k = s.lauf!.knoten;
    const texte = new Set<string>([satz(s.lauf!.fassung)]);
    for (const w of s.lauf!.antworten) { const n = antworte(magd, w, { ...a, gedaechtnis: s.gedaechtnis }); if (n.lauf) texte.add(satz(n.lauf.fassung)); }
    return { k, texte, wirkungen: s.wirkungen, merker: s.gedaechtnis.merker };
  };
  const tot = nach(begegnung('getoetet')), rein = nach(begegnung('gereinigt')), gesehen = nach(begegnung('umgangen')), keiner = nach();
  assert.deepEqual([tot.k, rein.k, gesehen.k, keiner.k], ['nach-tot', 'nach-rein', 'offen-gesehen', 'offen-keiner']);
  const alle = [tot, rein, gesehen, keiner].flatMap(x => [...x.texte]);
  assert.equal(new Set(alle).size, alle.length);
  for (const x of [tot, rein]) assert.deepEqual(x.wirkungen, [{ art: 'auftrag', auftrag: MULDE, tat: 'abschliessen' }]);
  for (const x of [gesehen, keiner]) assert.deepEqual(x.wirkungen, []);
  assert('wolf-tot' in tot.merker && 'wolf-rein' in rein.merker);
});

test('Der Eimer: nur wer ihn hat, hat die drei Antworten; jede wirkt sofort und am nächsten Morgen', () => {
  const g = zugesagt().g, welt = { ...LEER, begegnungen: [begegnung('getoetet')] };
  const ohne = beginne(magd, augenblick({ gedaechtnis: g, auftrag: angenommen, welt }));
  assert(!ohne.lauf!.antworten.some(x => x.nach === 'eimer'));
  const morgen = new Map<string, string>(), sofort = new Set<string>();
  for (const [wahl, merker] of [['stand oben', 'eimer-oben'], ['unterwegs', 'eimer-unterwegs'], ['Nichts sagen', 'eimer-geschwiegen']]) {
    const a = augenblick({ gedaechtnis: g, tag: .8, auftrag: angenommen, welt: { ...welt, fragmente: [EIMER] } });
    const r = fuehre(a, 'großen Eimer', wahl);
    assert(r.g.merker[merker] !== undefined, merker);
    sofort.add(r.gehoert.at(-1)!);
    const danach = (tag: number) => beginne(magd, { ...a, gedaechtnis: r.g, tag, auftrag: () => 'abgeholt', tut: 'stehen' }).lauf!;
    assert.notEqual(danach(.95).knoten.slice(0, 6), 'morgen', 'am selben Tag noch nicht');
    morgen.set(merker, danach(1.3).knoten);
  }
  assert.equal(sofort.size, 3);
  assert.deepEqual([...morgen.values()], ['morgen-oben', 'morgen-unterwegs', 'morgen-geschwiegen']);
});

test('Umgangen: Eimer gefunden, Wolf lebt. Eigenes Gespräch, der Auftrag endet, der Wolf bleibt offen', () => {
  const g = zugesagt().g, a = augenblick({ gedaechtnis: g, tag: .8, auftrag: id => (id === MULDE ? 'erfuellt' : 'gesperrt'), welt: { ...LEER, fragmente: [EIMER] } });
  const r = fuehre(a, 'nicht noch einmal');
  assert.equal(r.start, 'nach-umgangen');
  assert.deepEqual(r.wirkungen, [{ art: 'auftrag', auftrag: MULDE, tat: 'abschliessen' }]);
  const spaeter = beginne(magd, { ...a, gedaechtnis: r.g, tag: .9, welt: { ...a.welt, besiegt: [WOLF] } }).lauf!;
  assert.equal(spaeter.knoten, 'nach-tot');
  assert.match(satz(spaeter.fassung), /Sie waren oben/);
});

test('Tag der Magd: jeder Ablauf geht auf, jeder Platz ist erreichbar, sie geht nie schneller als ihr Tempo', () => {
  const b = Bewohner.parse(lies('content/bewohner/dorf-magd.json'));
  const [sued, west, nord, ost] = lies('content/regions/oental.json').bbox;
  const B = (ost - west) * 111320 * Math.cos((sued + nord) * Math.PI / 360), T = (nord - sued) * 111320;
  const meter = ([lat, lon]: Punkt): Punkt => [((lon - west) / (ost - west) - .5) * B, ((nord - lat) / (nord - sued) - .5) * T];
  const waschen = new Map<string, number>();
  for (const ablauf of b.ablaeufe) {
    const f = baueFahrplan(b, ablauf, meter);
    let vor = aufenthalt(b, f, 0, meter), nass = 0;
    for (let s = 1; s < TAG_SEKUNDEN; s++) {
      const h = aufenthalt(b, f, s, meter);
      assert(Math.hypot(h.x - vor.x, h.z - vor.z) < 1.35, `${ablauf.id} springt bei ${s} s`);
      if (h.tut === 'waschen') nass++;
      vor = h;
    }
    waschen.set(ablauf.id, nass);
    assert.equal(aufenthalt(b, f, .02 * TAG_SEKUNDEN, meter).tut, 'drinnen');
  }
  assert(waschen.get('nach-tot')! > 200 && waschen.get('nach-tot')! > 2 * waschen.get('alltag')!, JSON.stringify([...waschen]));
});

test('Den Eimer nachreichen: wer erst später zurückgeht, kann ihn noch bringen', () => {
  const g = merke(merke({ ...NEUES_GEDAECHTNIS, gespraeche: 2 }, 'mulde-zugesagt', .3), 'wolf-tot', .8);
  const a = augenblick({ gedaechtnis: g, tag: .9, auftrag: () => 'abgeholt', welt: { ...LEER, begegnungen: [begegnung('getoetet')], fragmente: [EIMER] } });
  assert.equal(beginne(magd, a).lauf!.knoten, 'eimer-nachgereicht');
});

test('Waffe, Blut und Tageszeit', () => {
  const g = { ...NEUES_GEDAECHTNIS, gespraeche: 1 }, still = () => 'abgeholt' as const;
  assert.equal(beginne(magd, augenblick({ gedaechtnis: g, waffe: true })).lauf!.knoten, 'waffe');
  const welt = { ...LEER, begegnungen: [begegnung('getoetet', 'spuerfuchs:1:1', 1e9 - 60_000)] };
  assert.equal(beginne(magd, augenblick({ gedaechtnis: g, welt, auftrag: still })).lauf!.knoten, 'blut');
  assert.notEqual(beginne(magd, augenblick({ gedaechtnis: g, welt, auftrag: still, jetztMs: 1e9 + 600_000 })).lauf!.knoten, 'blut');
  assert.equal(beginne(magd, augenblick({ gedaechtnis: g, auftrag: still, tag: .4 })).lauf!.knoten, 'tag');
  assert.equal(beginne(magd, augenblick({ gedaechtnis: g, auftrag: still, tag: .8 })).lauf!.knoten, 'abend');
});

test('Das Spiel erklärt ihr Geheimnis nie', () => {
  const texte = JSON.stringify([roh.knoten, ...readdirSync('content/bewohner').filter(f => f.endsWith('.json')).map(f => lies('content/bewohner/' + f).bemerkungen)]);
  assert.doesNotMatch(texte, /befall|Sporen|Pilz|Myzel|angesteckt|infiziert|krank|verwandel|Schimmer|vorbeigelassen/i);
});

test('Zufallsgespräche: immer eine Antwort, kein gesprochener Satz kehrt vor der Ruhezeit wörtlich zurück', () => {
  let z = 7; const wuerfel = () => (z = (z * 48271) % 2147483647) / 2147483647;
  for (let lauf = 0; lauf < 60; lauf++) {
    let g: Bewohnergedaechtnis = NEUES_GEDAECHTNIS, welt = LEER, tag = .26;
    const gehoert = new Map<string, number>(), lagen: Record<string, 'offen' | 'angenommen' | 'abgeholt'> = {};
    for (let n = 0; n < 40; n++) {
      tag += wuerfel() * .4;
      if (n === 10) welt = { ...welt, begegnungen: [begegnung((['umgangen', 'gereinigt', 'getoetet'] as const)[lauf % 3])] };
      if (n === 14 && lauf % 2) welt = { ...welt, fragmente: [EIMER, 'saatkammer'] };
      const a = () => augenblick({ gedaechtnis: g, welt, tag, waffe: wuerfel() < .1, tut: wuerfel() < .2 ? 'waschen' : 'stehen',
        auftrag: id => lagen[id] === 'angenommen' && id !== MULDE && welt.fragmente.includes('saatkammer') ? 'erfuellt' : lagen[id] ?? 'offen' });
      let s = beginne(magd, a()), tiefe = 0;
      const wirke = () => { g = s.gedaechtnis; for (const w of s.wirkungen) if (w.art === 'auftrag') lagen[w.auftrag] = w.tat === 'annehmen' ? 'angenommen' : 'abgeholt'; };
      wirke();
      while (s.lauf) {
        assert(++tiefe < 12, 'Gespräch endet nicht');
        const t = satz(s.lauf.fassung), h = wortlaut(s.lauf.fassung);
        if (t) { assert(!gehoert.has(h) || tag - gehoert.get(h)! >= RUHE_TAGE, `wörtlich wiederholt: ${t}`); gehoert.set(h, tag); }
        const w = s.lauf.antworten[Math.floor(wuerfel() * s.lauf.antworten.length)];
        if (!w) { s = beende({ ...a(), gedaechtnis: g }); wirke(); break; }
        s = antworte(magd, w, { ...a(), gedaechtnis: g }); wirke();
      }
    }
  }
});

test('Prüfung findet Sackgasse, toten Verweis und unerreichbaren Knoten', () => {
  const b: Bestand = { orte: new Map(), auftraege: new Set([MULDE, 'nach-vorher-schmecken']), fragmente: new Set([EIMER]), begegnungen: new Set([WOLF]), trinkende: new Set(), regenten: new Set(['flussvater']),
    gegenstaende: new Set(), gespraeche: new Map(), merkerVon: () => undefined };
  assert.deepEqual(pruefeGespraech(magd, b), []);
  const kaputt = structuredClone(magd);
  kaputt.knoten['bitte-was'].antworten[0].nach = 'nirgends';
  kaputt.knoten.insel = kaputt.knoten['bitte-nein'];
  kaputt.einstiege.pop();
  const m = pruefeGespraech(kaputt, b).join('\n');
  for (const t of ['„nirgends“ fehlt', '„insel“ ist nicht erreichbar', 'letzte Einstieg']) assert(m.includes(t), t);
});

test('Die anderen fünf: Bemerkung nach Merkern der Magd, einmal, mit Pause', () => {
  const alte = Bewohner.parse(lies('content/bewohner/dorf-alte.json'));
  const mg = merke(NEUES_GEDAECHTNIS, 'wolf-rein', .5);
  const a = augenblick({ tag: .6, andere: () => mg });
  const f = bemerkung(alte, a, undefined)!;
  assert.match(satz(f), /Gestern sind Sie allein/);
  assert.equal(bemerkung(alte, a, .6 - BEMERKUNG_PAUSE / 2), undefined);
  assert.equal(bemerkung(alte, augenblick({ tag: .6, andere: () => NEUES_GEDAECHTNIS }), undefined), undefined);
  assert.equal(readdirSync('content/bewohner').filter(x => /^dorf-(alte|bursche|wirt|foerster|schmied)\.json$/.test(x)).length, 5);
});

const probe = Bewohner.parse({ id: 'p', ort: 'p', stand: 'Test', plaetze: { a: { wo: 'a', ort: [0, 0], blick: 0 }, b: { wo: 'b', ort: [0, 100], blick: 90 } },
  wege: [{ von: 'a', nach: 'b', punkte: [[50, 50]] }], tempo: { leer: 1, beladen: .8 },
  ablaeufe: [{ id: 'danach', wenn: [{ art: 'merker', merker: 'x' }], bloecke: [{ ab: 0, stationen: [{ platz: 'b', tut: 'stehen' }] }] },
    { id: 'tag', bloecke: [{ ab: 0, stationen: [{ platz: 'a', tut: 'drinnen' }] },
      { ab: .25, stationen: [{ platz: 'b', tut: 'schoepfen', dauer: 20, last: 'voll' }, { platz: 'a', tut: 'abstellen', dauer: 10, last: 'leer' }] },
      { ab: .75, stationen: [{ platz: 'a', tut: 'drinnen' }] }] }] });
const m = (p: Punkt): Punkt => p;

test('Tageslauf: lückenlos, ohne Sprung, höchstens im eigenen Schritt', () => {
  const plan = baueFahrplan(probe, probe.ablaeufe[1], m);
  let vor = aufenthalt(probe, plan, 0, m);
  for (let s = .5; s <= TAG_SEKUNDEN; s += .5) {
    const j = aufenthalt(probe, plan, s, m);
    assert(Math.hypot(j.x - vor.x, j.z - vor.z) <= .51, `Sprung bei ${s}`);
    vor = j;
  }
  assert.equal(aufenthalt(probe, plan, .1 * TAG_SEKUNDEN, m).tut, 'drinnen');
  assert.equal(aufenthalt(probe, plan, .9 * TAG_SEKUNDEN, m).tut, 'drinnen');
  const voll = plan.abschnitte.find(x => x.strecke && x.last === 'voll')!;
  assert(Math.abs((voll.bis - voll.von) - 100 * Math.SQRT2 / .8) < 1e-6);
});

test('Ein neuer Ablauf gilt erst ab dem nächsten Tag', () => {
  const g = merke(NEUES_GEDAECHTNIS, 'x', 1.4);
  assert.equal(ablaufVon(probe, zuTagesbeginn(augenblick({ gedaechtnis: g, tag: 1.6 }))).id, 'tag');
  assert.equal(ablaufVon(probe, zuTagesbeginn(augenblick({ gedaechtnis: g, tag: 2.1 }))).id, 'danach');
  assert(gilt({ art: 'merker', merker: 'x', vorHeute: true }, augenblick({ gedaechtnis: g, tag: 2.1 })));
});

test('Uhr: läuft zwischen den Takten weiter, steht im Menü, geht nie zurück', () => {
  const u = new Spieluhr(3.26);
  u.schritt(2, 1000);
  assert(Math.abs((u.jetzt(2000) - u.stand) * TAG_SEKUNDEN - 1) < 1e-6);
  assert(u.jetzt(60_000) - u.stand < 3 / TAG_SEKUNDEN);
  u.halte(); assert.equal(u.jetzt(2000), u.stand);
  u.stelleTageszeit(.2); assert(Math.abs(u.stand - 4.2) < 1e-9);
});

test('D863 Spielstand: alte Stände laden ohne Gedächtnis, neue behalten es, ein beschädigtes kostet nicht den Stand', () => {
  for (const f of ['v1-oental-unterwegs', 'v1-frueh-ohne-neue-felder', 'v2-oental-mit-wild']) {
    const o = oeffne(lies(`tests/staende/${f}.json`), ergaenzeStand);
    assert(o.art === 'ok' && o.huelle.spiel.bewohner === undefined, f);
  }
  const o = oeffne(lies('tests/staende/v1-oental-unterwegs.json'), ergaenzeStand);
  assert(o.art === 'ok');
  const g = fuehre(augenblick(), 'tragen Sie da', 'Brauchen Sie', 'gehe hinauf').g;
  const mit = { ...o.huelle.spiel, bewohner: { uhr: 2.4, je: { 'dorf-magd': g } } };
  const wieder = oeffne(JSON.parse(JSON.stringify(verpacke(mit))), ergaenzeStand);
  assert(wieder.art === 'ok');
  assert.deepEqual(wieder.huelle.spiel.bewohner, mit.bewohner);
  assert.equal(beginne(magd, augenblick({ gedaechtnis: wieder.huelle.spiel.bewohner!.je['dorf-magd'], auftrag: angenommen, tag: 2.4 })).lauf!.knoten, 'offen-keiner');
  const kaputt = oeffne(JSON.parse(JSON.stringify(verpacke({ ...mit, bewohner: { uhr: 'x' } as never }))), ergaenzeStand);
  assert(kaputt.art === 'ok' && kaputt.huelle.spiel.bewohner === undefined && kaputt.huelle.spiel.position[0] === o.huelle.spiel.position[0]);
});

test('Muster für neue Bewohner: gültig, begehbar, Folge erst am nächsten Morgen', () => {
  const roh = lies('tests/vorlagen/bewohner-muster.json');
  const b = Bewohner.parse(roh.bewohner), g = Gespraech.parse(roh.gespraech);
  const bestand: Bestand = { orte: new Map([['muster-schmied', { art: 'bewohner', region: 'oental' }]]), auftraege: new Set(), fragmente: new Set(),
    begegnungen: new Set(), trinkende: new Set(), regenten: new Set(), gegenstaende: new Set(), gespraeche: new Map([[g.id, g]]), merkerVon: () => undefined };
  assert.deepEqual([...pruefeGespraech(g, bestand), ...pruefeBewohner(b, bestand)], []);
  const erst = beginne(g, augenblick({ tag: .4 }));
  assert.equal(erst.lauf!.knoten, 'erstes');
  const hilft = antworte(g, erst.lauf!.antworten[0], augenblick({ tag: .4, gedaechtnis: erst.gedaechtnis }));
  assert.equal(beginne(g, augenblick({ tag: .5, gedaechtnis: hilft.gedaechtnis })).lauf!.knoten === 'danach', false);
  assert.equal(beginne(g, augenblick({ tag: 1.4, gedaechtnis: hilft.gedaechtnis })).lauf!.knoten, 'danach');
});

test('D876: Abends geht sie den Weg ins Haus und steht nicht erst am Bach und dann nirgends', () => {
  const b = Bewohner.parse(JSON.parse(readFileSync('content/bewohner/dorf-magd.json', 'utf8')));
  const m = ([la, lo]: Punkt): Punkt => [(lo - 12.0815) * 75000, (47.733 - la) * 111000];
  const f = baueFahrplan(b, b.ablaeufe.at(-1)!, m), da = f.abschnitte.findIndex(a => a.tut === 'drinnen' && a.von > .5 * TAG_SEKUNDEN);
  const los = f.abschnitte[da - 1], bach = m(b.plaetze.drueben.ort);
  assert.equal(los.tut, 'gehen');
  assert.equal(gehtHeim(f, los.von - 1), false);
  for (const s of [los.von + .1, los.bis + 1, .02 * TAG_SEKUNDEN]) assert.equal(gehtHeim(f, s), true);
  const a = aufenthalt(b, f, los.von + .1, m);
  assert(Math.hypot(a.x - bach[0], a.z - bach[1]) < 30, 'kein Versatz beim Losgehen');
  for (let s = .3 * TAG_SEKUNDEN; s < .85 * TAG_SEKUNDEN; s += 5) assert.equal(gehtHeim(f, s), false, `tagsüber bei ${s}`);
});
