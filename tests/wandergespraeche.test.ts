/**
 * D1108: Gespräche der Wanderfiguren. Durchgespielt wird jede Weltlage, die ihre Stationen unterscheiden kann: Jede
 * Station hat ein Gespräch, jeder Weg endet, kein Knoten ist tot, und was im Heft steht, hat die Figur auch gesagt.
 */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { Auftrag, Gespraech, Ort, questfassung, Wanderfigur, type Gespraechsantwort, type Stationsbedingung } from '../src/data/schema.js';
import { lage } from '../src/spiel/auftraege.js';
import { exportiere, importiere } from '../src/spiel/speicherformat.js';
import { ergaenzeStand, LEERER_STAND, type Spielstand } from '../src/spiel/spielstand.js';
import { talwandelBeiRast } from '../src/spiel/talwandel.js';
import { mitBewohner, NEUES_GEDAECHTNIS, vonBewohner } from '../src/bewohner/gedaechtnis.js';
import { antworte, beende, beginne, type Schritt } from '../src/bewohner/gespraech.js';
import { pruefeWanderfigur, type Bestand } from '../src/bewohner/pruefung.js';
import { alleGelten, type Augenblick } from '../src/bewohner/bedingungen.js';
import { stationstext, stationVon, type Weltstand } from '../src/spiel/wanderfiguren.js';
import { notizbuch } from '../src/spiel/notizbuch.js';

const lies = (p: string) => JSON.parse(readFileSync(p, 'utf8'));
const figuren = (neu: boolean) => readdirSync('content/wanderfiguren').filter(f => f.endsWith('.json'))
  .map(f => Wanderfigur.parse(questfassung(lies(`content/wanderfiguren/${f}`), neu)));
const FIGUREN = figuren(false), NEUE_FIGUREN = figuren(true);
const gespraech = (id: string, neu = false) => Gespraech.parse(questfassung(lies(`content/gespraeche/${id}.json`), neu));
const LEER: Weltstand = { fragmente: [], regenten: [], geheilt: [], auftraege: {}, besiegt: [], gereinigt: [], begegnungen: [] };
const TIERE = Array.from({ length: 60 }, (_, i) => `fuchs:${i}:0`);

/** Lässt eine Bedingung eintreten; wer heilt, hat den Regenten auch besiegt. */
const mache = (w: Weltstand, b: Stationsbedingung): Weltstand => {
  switch (b.art) {
    case 'finde': return { ...w, fragmente: [...w.fragmente, b.fragment] };
    case 'regent': return { ...w, regenten: [...w.regenten, b.regent] };
    case 'heile': case 'nachbarGeheilt': return { ...w, regenten: [...w.regenten, b.regent], geheilt: [...w.geheilt, b.regent] };
    case 'auftrag': return { ...w, auftraege: { ...w.auftraege, [b.auftrag]: 'abgeholt' } };
    default: return { ...w, besiegt: TIERE };
  }
};
/** Dazu alles, wonach das Gespräch selbst fragt: Fundstücke und Regenten. */
function lagen(f: Wanderfigur, d: Gespraech): Weltstand[] {
  const fragen = new Map<string, Stationsbedingung>();
  const merke = (b: Stationsbedingung) => fragen.set(JSON.stringify(b), b);
  for (const s of f.stationen) for (const b of [s.ab, s.bis]) if (b) merke(b);
  JSON.stringify(d, (_, v) => { if (v?.art === 'finde' || v?.art === 'regent' || v?.art === 'heile') merke(v); return v; });
  return [...fragen.values()].reduce<Weltstand[]>((l, b) => [...l, ...l.map(w => mache(w, b))], [LEER]);
}
const augenblick = (d: Gespraech, welt: Weltstand, station: number, merker: readonly string[] = [], z: Partial<Augenblick> = {}): Augenblick => ({
  welt, auftrag: () => 'offen', tag: .5, jetztMs: 1e9, waffe: false, tut: 'stehen', platz: `station-${station + 1}`,
  gedaechtnis: { ...NEUES_GEDAECHTNIS, merker: Object.fromEntries(merker.map(m => [m, .1])) }, andere: () => NEUES_GEDAECHTNIS, ...z });
/** Nichts gemerkt, je eines, alle. */
const gemerkt = (d: Gespraech): string[][] => { const m = Object.keys(d.merker); return [[], ...(m.length > 1 ? m.map(x => [x]) : []), ...(m.length ? [m] : [])]; };

test('alle neun Wanderfiguren haben ein Gespräch', () => {
  assert.equal(FIGUREN.length, 9);
  for (const f of FIGUREN) assert.equal(f.gespraech, f.id);
});

for (const neu of [false, true]) for (const f of neu ? NEUE_FIGUREN : FIGUREN) test(`${neu ? 'Questsprache' : 'Bestand'} · ${f.id}: jede Station spricht, jeder Weg endet, kein Knoten ist tot`, () => {
  const d = gespraech(f.gespraech!, neu), besucht = new Set<string>(), stationen = new Set<number>(), gesehen = new Set<string>();
  const gehe = (s: Schritt, a: Augenblick, bisher: string[]) => {
    assert.deepEqual(s.wirkungen, [], 'eine Wanderfigur vergibt keinen Auftrag und nichts zum Mitnehmen');
    if (!s.lauf) return;
    const { knoten, antworten } = s.lauf;
    assert(!bisher.includes(knoten), `Kreis: ${[...bisher, knoten].join(' → ')}`);
    assert(bisher.length < 9, `zu lang: ${bisher.join(' → ')}`);
    besucht.add(knoten);
    // Zwei gleiche Antworten nebeneinander könnte niemand unterscheiden.
    assert.equal(new Set(antworten.map(x => x.text)).size, antworten.length, knoten);
    for (const w of antworten as Gespraechsantwort[]) gehe(antworte(d, w, { ...a, gedaechtnis: s.gedaechtnis }), a, [...bisher, knoten]);
  };
  for (const davor of lagen(f, d)) for (const rast of neu && davor.regenten.includes('flussvater') ? [false, true] : [false]) {
    const welt = rast ? { ...davor, ...talwandelBeiRast(davor) } : davor;
    const i = stationVon(f, welt);
    if (i === null) continue;
    stationen.add(i);
    const kennung = JSON.stringify([i, rast, [...welt.fragmente].sort(), [...new Set(welt.regenten)].sort(), welt.geheilt, welt.besiegt!.length]);
    if (gesehen.has(kennung)) continue;
    gesehen.add(kennung);
    for (const m of gemerkt(d)) for (const spaet of [false, true]) {
      // `spaet`: Alle Aufträge sind erledigt, und der Zähler hat einen Gruß mitgegeben.
      let a = augenblick(d, welt, i, m, { auftrag: () => (spaet ? 'abgeholt' : 'offen'),
        andere: () => ({ ...NEUES_GEDAECHTNIS, merker: (spaet ? { gruss: .1 } : {}) as Record<string, number> }) });
      // Fünfmal ansprechen: erstes Gespräch, Nachtrag, Wiedersehen, dann bleibt eine Geste. Nie redet sie wie an einer anderen Station.
      for (let mal = 0; mal < 5; mal++) {
        const s = beginne(d, a);
        assert(s.lauf!.knoten.startsWith(`s${i + 1}`), `${s.lauf!.knoten} an Station ${i + 1}`);
        if (mal === 0) assert(!d.knoten[s.lauf!.knoten].still);
        if (mal === 4) assert(d.knoten[s.lauf!.knoten].still);
        gehe(s, a, []);
        a = { ...a, gedaechtnis: { ...s.gedaechtnis, gespraeche: s.gedaechtnis.gespraeche + 1, zuletzt: a.tag }, tag: a.tag + .01 };
      }
    }
  }
  assert.equal(stationen.size, f.stationen.length);
  assert.deepEqual(Object.keys(d.knoten).filter(k => !besucht.has(k)), ['still'], 'nie erreichte Knoten');
});

for (const neu of [false, true]) test(`${neu ? 'Questsprache' : 'Bestand'} · was das Heft als gesagt vermerkt, sagt die Figur im ersten Knoten der Station`, () => {
  const glatt = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  let saetze = 0;
  for (const f of neu ? NEUE_FIGUREN : FIGUREN) for (const [i, s] of f.stationen.entries()) {
    const gesagt = glatt(gespraech(f.gespraech!, neu).knoten[`s${i + 1}`].fassungen[0].zeilen.map(z => z.sagt ?? '').join(' '));
    for (const [, zitat] of s.text.matchAll(/„([^“]+)“/g)) { saetze++; assert(gesagt.includes(glatt(zitat)), `${f.id} ${i + 1}: „${zitat}“`); }
  }
  assert(saetze > 40);
});

test('ist der Flussvater tot, redet an der ersten Station niemand mehr von ihm wie von einem Lebenden', () => {
  for (const id of ['pegelwartin', 'zaehler']) {
    const d = gespraech(id), welt = { ...LEER, regenten: ['flussvater'] }, f = FIGUREN.find(x => x.id === id)!;
    assert.equal(stationVon(f, welt), 0);
    // Auch beim zweiten und dritten Ansprechen nicht, und nicht, wenn man vorher schon da war.
    for (const vorher of [LEER, welt]) {
      let gedaechtnis = beginne(d, augenblick(d, vorher, 0)).gedaechtnis;
      const folge = [1, 2, 3].map(() => { const s = beginne(d, augenblick(d, welt, 0, [], { gedaechtnis })); gedaechtnis = s.gedaechtnis; return s.lauf!.knoten; });
      assert.deepEqual(folge, vorher === LEER ? ['s1-leer', 's1-still', 's1-still'] : ['s1-still', 's1-still', 's1-still'], id);
    }
  }
});

test('D1110: das alte Ortsfenster und das Heft wissen es auch', () => {
  const glatt = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const sieg: Weltstand = { ...LEER, regenten: ['flussvater'] };
  for (const id of ['pegelwartin', 'zaehler']) {
    const f = FIGUREN.find(x => x.id === id)!, s = f.stationen[0];
    assert.deepEqual(stationstext(s, LEER), { text: s.text, danach: false });
    assert.deepEqual(stationstext(s, sieg), { text: s.danach!.text, danach: true });
    const gesagt = glatt(gespraech(id).knoten['s1-leer'].fassungen[0].zeilen.map(z => z.sagt ?? '').join(' '));
    for (const [, zitat] of s.danach!.text.matchAll(/„([^“]+)“/g)) assert(gesagt.includes(glatt(zitat)), zitat);
    // Wer vorher und nachher dort war, hat beides gehört; ein alter Stand kennt nur den ersten Satz.
    const heft = (...orte: string[]) => notizbuch({ fragmente: [], auftraege: {}, orte: orte.map(o => `wanderfigur-${id}:${o}`) }, { figuren: FIGUREN, fragmente: [], orte: [], auftraege: [] });
    assert.deepEqual(heft('0').map(n => n.text), [s.text]);
    assert.deepEqual(heft('0n').map(n => n.text), [s.danach!.text]);
    assert.deepEqual(heft('0', '0n', '0n').map(n => n.station), [{ figur: id, nummer: 0 }, { figur: id, nummer: 0, danach: true }]);
    assert.deepEqual(heft('1n').map(n => n.text), [f.stationen[1].text], 'ohne `danach` bleibt es beim Satz der Station');
  }
});

test('D1110: ist das Lager am Bruchweg geschlagen, kassiert der Vorarbeiter im Gespräch des Warts nicht mehr', () => {
  const d = gespraech('wart'), sagt = (knoten: string, leer: boolean) => {
    const a = augenblick(d, LEER, 0, [], { platz: undefined, lager: id => leer && id === 'lager-bruchweg' });
    const k = d.knoten[knoten], f = k.fassungen.find(x => alleGelten(x.wenn, a))!;
    return f.zeilen.map(z => z.sagt ?? '').join(' ');
  };
  assert.match(sagt('mauer', false), /sitzt jetzt am Bruchweg und kassiert/);
  assert.match(sagt('nach-mauer-dose', false), /rückt sie nicht heraus/);
  for (const k of ['mauer', 'nach-mauer-dose']) { assert.doesNotMatch(sagt(k, true), /kassiert|rückt sie nicht heraus/); assert.match(sagt(k, true), /Stange/); }
  const [duebel] = lies('content/bewohner/steinbruch-wart.json').bemerkungen;
  assert.deepEqual(duebel.wenn.at(-1), { art: 'nicht', b: { art: 'lager', lager: 'lager-bruchweg' } });
});

test('es spricht sich herum: Gruß an die Eizählerin, Nachricht an den Wirt', () => {
  const bei = (m: string): Partial<Augenblick> => ({ andere: id => (id === 'wanderfigur-zaehler' ? { ...NEUES_GEDAECHTNIS, merker: { [m]: .1 } } : NEUES_GEDAECHTNIS) });
  const ei = gespraech('eizaehlerin'), wahl = (z?: Partial<Augenblick>) => beginne(ei, augenblick(ei, LEER, 0, [], z)).lauf!.antworten.map(a => a.nach);
  assert(!wahl().includes('s1-gruss'));
  assert(wahl(bei('gruss')).includes('s1-gruss'));
  const wirt = gespraech('wirt'), a = (z?: Partial<Augenblick>): Augenblick => ({ ...augenblick(wirt, LEER, 0, [], z), platz: undefined,
    auftrag: id => (id === 'was-der-tresen-weiss' ? 'erfuellt' : 'gesperrt') });
  const nach = (z?: Partial<Augenblick>) => {
    const s = beginne(wirt, a(z)), w = s.lauf!.antworten.find(x => x.nach === 'nach-tafel-dienstag')!;
    return antworte(wirt, w, { ...a(z), gedaechtnis: s.gedaechtnis }).lauf!.antworten.map(x => x.nach);
  };
  assert(!nach().includes('nach-tafel-kirche'));
  assert(nach(bei('dienstag')).includes('nach-tafel-kirche'));
});

function lade(s: Spielstand) {
  const r = importiere(exportiere(s).text, ergaenzeStand);
  assert.ok(r.ok);
  return r.stand;
}

test('Gruß von der Wehrkrone überlebt das Laden, am Schalenbrett bleibt der frühere Heftvermerk erhalten', () => {
  const auftrag = Auftrag.parse(questfassung(lies('content/auftraege/was-im-heft-steht.json'), true));
  const alte = Ort.parse(lies('content/orte/dorf-alte.json'));
  let stand: Spielstand = { ...LEERER_STAND, regenten: ['flussvater'], geheilt: ['flussvater'], talwandel: true,
    orte: [alte.id], auftraege: { [auftrag.vorher!]: 'abgeholt', [auftrag.id]: 'angenommen' } };
  function besuch(id: string, station: number, ziel?: string) {
    const f = NEUE_FIGUREN.find(x => x.id === id)!, d = gespraech(f.gespraech!, true), ort = `wanderfigur-${id}`;
    stand = { ...stand, region: f.region };
    assert.equal(stationVon(f, stand), station);
    const a = augenblick(d, stand, station, [], { gedaechtnis: vonBewohner(stand.bewohner, ort),
      auftrag: wer => wer === auftrag.id ? lage(auftrag, stand.auftraege, stand) : 'gesperrt',
      andere: wer => vonBewohner(stand.bewohner, wer) });
    const einstieg = beginne(d, a);
    assert.equal(einstieg.lauf?.knoten, `s${station + 1}`);
    const antwort = einstieg.lauf!.antworten.find(w => w.nach === ziel);
    if (ziel) assert.ok(antwort, ziel);
    const s = antwort ? antworte(d, antwort, { ...a, gedaechtnis: einstieg.gedaechtnis }) : einstieg;
    assert.deepEqual(s.wirkungen, []);
    const ende = beende({ ...a, gedaechtnis: s.gedaechtnis });
    stand = lade({ ...stand, orte: [...new Set([...stand.orte, ort, `${ort}:${station}`])],
      bewohner: mitBewohner(stand.bewohner, a.tag, ort, ende.gedaechtnis) });
    return s.lauf!;
  }

  const gruss = besuch('zaehler', 3, 's4-weiter');
  assert.match(gruss.fassung.zeilen[0].sagt!, /Sagen Sie ihr einen Gruß/);
  const empfang = besuch('eizaehlerin', 0, 's1-gruss');
  assert.match(empfang.fassung.zeilen[1].sagt!, /bei mir sind es elf/);
  assert.ok('gruss-gehoert' in vonBewohner(stand.bewohner, 'wanderfigur-eizaehlerin').merker);
  const liesHeft = () => notizbuch(stand, { figuren: NEUE_FIGUREN, orte: [alte], auftraege: [auftrag], fragmente: [] });
  const vorher = liesHeft().filter(n => n.station);
  assert.deepEqual(vorher.map(n => n.text), [
    NEUE_FIGUREN.find(f => f.id === 'zaehler')!.stationen[3].text,
    NEUE_FIGUREN.find(f => f.id === 'eizaehlerin')!.stationen[0].text,
  ]);
  stand = lade({ ...stand, fragmente: [...stand.fragmente, 'leere-schalen'] });
  const brett = besuch('eizaehlerin', 1);
  assert.ok(!brett.antworten.some(w => w.nach === 's1-gruss'));
  const heft = liesHeft(), stationen = heft.filter(n => n.station);
  assert.deepEqual(stationen.map(n => n.wo), ['Wehrkrone', 'Kranichrain', 'Am Brett mit den Schalen']);
  assert.deepEqual(stationen.slice(0, 2), vorher);
  const eintrag = stationen[2];
  assert.deepEqual(eintrag.station, { figur: 'eizaehlerin', nummer: 1 });
  assert.equal(eintrag.text, NEUE_FIGUREN.find(f => f.id === 'eizaehlerin')!.stationen[1].text);
  // Im Heft unterbricht „sagt sie“ die direkte Rede. Nur diesen Einschub zurücknehmen.
  const [rede, handlung] = brett.fassung.zeilen;
  assert.equal(eintrag.text.replace('“, sagt sie, „', ', '), `„${rede.sagt}“ ${handlung.tut}`);
  assert.deepEqual(heft.filter(n => n.auftrag), [
    { art: 'gesagt', quelle: alte.name, text: auftrag.text, auftrag: auftrag.titel, erledigt: false },
  ]);
});

test('was man erst später erfährt, kann man an derselben Station noch sagen', () => {
  const zweites = (id: string, station: number, vorher: Augenblick, z: Partial<Augenblick>) => {
    const d = gespraech(id), s = beginne(d, vorher);
    return beginne(d, { ...vorher, ...z, gedaechtnis: s.gedaechtnis }).lauf!.knoten + ' ' + station;
  };
  const p = gespraech('pegelwartin'), e = gespraech('eizaehlerin'), z = gespraech('zaehler');
  assert.equal(zweites('pegelwartin', 1, augenblick(p, LEER, 0), { welt: { ...LEER, fragmente: ['pegellatte'] } }), 's1-nachtrag 1');
  assert.equal(zweites('eizaehlerin', 1, augenblick(e, LEER, 0), { andere: () => ({ ...NEUES_GEDAECHTNIS, merker: { gruss: .1 } }) }), 's1-nachtrag 1');
  assert.equal(zweites('zaehler', 2, augenblick(z, LEER, 1), { auftrag: () => 'angenommen' }), 's2-nachtrag 2');
});

test('die Prüfung findet eine Station ohne Gespräch und eine, die es nicht gibt', () => {
  const f = FIGUREN.find(x => x.id === 'fuhrmann')!, d = gespraech('fuhrmann');
  const mit = (g: Gespraech) => pruefeWanderfigur(f, { gespraeche: new Map([[g.id, g]]) } as unknown as Bestand);
  assert.deepEqual(mit(d), []);
  assert.equal(mit({ ...d, einstiege: d.einstiege.filter(e => e.knoten !== 's2') }).length, 1);
  assert.equal(mit({ ...d, einstiege: [{ wenn: [{ art: 'platz', platz: 'station-9' }], knoten: 's2' }, ...d.einstiege] }).length, 1);
  assert.equal(pruefeWanderfigur(f, { gespraeche: new Map() } as unknown as Bestand).length, 1);
});

test('Bote am Silo: Erstkontakt, Angebot und Zusage bleiben auseinander', () => {
  const d = gespraech('bote-erbe', true), bote = NEUE_FIGUREN.find(f => f.id === d.id)!;
  const vorRast = { ...LEER, regenten: ['flussvater'] };
  const sieg = { ...vorRast, ...talwandelBeiRast(vorRast) }, heil = { ...sieg, geheilt: ['flussvater'] };
  assert.equal(stationVon(bote, vorRast), null);
  assert.equal(stationVon(bote, sieg), 0);
  assert.equal(stationVon(bote, heil), 1);
  const bahnhof = augenblick(d, sieg, stationVon(bote, sieg)!);
  const silo = augenblick(d, heil, stationVon(bote, heil)!);
  const sage = (a: Augenblick, s: Schritt, nach: string) => {
    const wahl = s.lauf?.antworten.find(w => w.nach === nach);
    assert(wahl, nach);
    return antworte(d, wahl, { ...a, gedaechtnis: s.gedaechtnis });
  };
  const wortlaut = (s: Schritt) => s.lauf!.fassung.zeilen.map(z => z.sagt).join(' ');
  const erst = beginne(d, silo);
  assert.match(wortlaut(erst), /wollte ich Ihnen am Bahnhof einen Handel anbieten/);
  assert(!erst.lauf!.antworten.some(w => w.nach === 's2-zusage'));
  const erklaert = sage(silo, erst, 's2-welcher');
  assert.match(wortlaut(erklaert), /Dafür hört hier wieder etwas auf Sie/);
  const fort = sage(silo, erklaert, 'ende');
  const wieder = beginne(d, { ...silo, gedaechtnis: fort.gedaechtnis, tag: silo.tag + 1 });
  assert.equal(wieder.lauf!.knoten, 's2-wieder');
  for (const s of [erklaert, wieder]) {
    assert.equal(s.gedaechtnis.merker.handel, undefined);
    assert.equal(s.gedaechtnis.merker.zugesagt, undefined);
    assert.doesNotMatch(wortlaut(s), /Angebot vom Bahnhof|So war der Handel nicht/);
  }

  const angebot = sage(bahnhof, beginne(d, bahnhof), 's1-hoeren');
  for (const zusage of [false, true]) {
    const antwort = sage(bahnhof, angebot, zusage ? 's1-ja' : 's1-nein');
    const ort = `wanderfigur-${bote.id}`;
    const g = sage(bahnhof, antwort, 'ende').gedaechtnis;
    const stand = lade({ ...LEERER_STAND, regenten: heil.regenten, geheilt: heil.geheilt, talwandel: heil.talwandel, besiegt: ['regent:flussvater'],
      bewohner: mitBewohner(undefined, bahnhof.tag, ort, g) });
    const amSilo = beginne(d, { ...silo, welt: stand, gedaechtnis: vonBewohner(stand.bewohner, ort) });
    assert.match(wortlaut(amSilo), zusage ? /So war der Handel nicht/ : /Angebot vom Bahnhof erledigt/);
    assert.equal(amSilo.lauf!.antworten.some(w => w.nach === 's2-zusage'), zusage);
    assert(!amSilo.lauf!.antworten.some(w => w.nach === 's2-welcher'));
  }
});

test('Pegelwartin nach dem Laden – nur wer den Wirt gedrängt hat, kennt seinen Aufschub', () => {
  const d = gespraech('pegelwartin', true), wirt = gespraech('wirt', true);
  const a = augenblick(wirt, { ...LEER, fragmente: ['pegellatte'] }, 0, [], {
    auftrag: id => id === 'die-letzte-kerbe' ? 'erfuellt' : 'gesperrt',
  });
  const start = beginne(wirt, a);
  const zahl = antworte(wirt, start.lauf!.antworten.find(x => x.nach === 'nach-kerbe-neunzehn')!,
    { ...a, gedaechtnis: start.gedaechtnis });
  for (const draengen of [false, true]) {
    const wahl = zahl.lauf!.antworten.find(x => x.nach === (draengen ? 'nach-kerbe-andere' : 'nach-kerbe-warum'))!;
    const reaktion = antworte(wirt, wahl, { ...a, gedaechtnis: zahl.gedaechtnis });
    const stand = lade({ ...LEERER_STAND, fragmente: ['pegellatte'], auftraege: { 'die-letzte-kerbe': 'abgeholt' },
      bewohner: mitBewohner(undefined, a.tag, 'dorf-wirt', reaktion.gedaechtnis) });
    const b = augenblick(d, stand, 0, ['latte', 'wirt', 'einstieg:s1'], {
      auftrag: () => 'abgeholt', andere: id => vonBewohner(stand.bewohner, id),
    });
    const frage = beginne(d, b);
    assert.equal(frage.lauf?.knoten, 's1-wieder');
    const antwort = frage.lauf.antworten;
    assert.equal(antwort.length, 1);
    assert.equal(antwort[0].text.includes('Suppe'), draengen);
    const folge = antworte(d, antwort[0], { ...b, gedaechtnis: frage.gedaechtnis });
    assert.equal(folge.lauf?.fassung.zeilen.some(z => z.sagt?.includes('Suppe')), draengen);
  }
});

test('Versprechen am Gleis – bei späterer Heilung weiß die Pegelwartin noch vom Tod', () => {
  const d = gespraech('pegelwartin', true);
  const a = augenblick(d, { ...LEER, fragmente: ['stauwehr'] }, 1);
  let s = beginne(d, a);
  for (const nach of ['s2-heilen', 's2-klinge']) {
    const wahl = s.lauf!.antworten.find(w => w.nach === nach)!;
    s = antworte(d, wahl, { ...a, gedaechtnis: s.gedaechtnis });
  }
  for (const direkt of [true, false]) {
    const stand = lade({ ...LEERER_STAND, fragmente: ['stauwehr'], regenten: ['flussvater'], geheilt: ['flussvater'],
      besiegt: direkt ? [] : ['regent:flussvater'], talwandel: true,
      bewohner: mitBewohner(undefined, a.tag, 'wanderfigur-pegelwartin', s.gedaechtnis) });
    const b = augenblick(d, stand, 3, [], { gedaechtnis: vonBewohner(stand.bewohner, 'wanderfigur-pegelwartin') });
    const wieder = beginne(d, b);
    const wahl = wieder.lauf!.antworten.find(w => w.nach === 's4-klinge')!;
    const antwort = antworte(d, wahl, { ...b, gedaechtnis: wieder.gedaechtnis });
    assert.match(antwort.lauf!.fassung.zeilen[0].sagt!, direkt ? /lebt er noch/ : /nachher mit den Proben/);
  }
});
