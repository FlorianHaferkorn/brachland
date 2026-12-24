/**
 * D1108: Gespräche der Wanderfiguren. Durchgespielt wird jede Weltlage, die ihre Stationen unterscheiden kann: Jede
 * Station hat ein Gespräch, jeder Weg endet, kein Knoten ist tot, und was im Heft steht, hat die Figur auch gesagt.
 */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { Gespraech, Wanderfigur, type Gespraechsantwort, type Stationsbedingung } from '../src/data/schema.js';
import { NEUES_GEDAECHTNIS } from '../src/bewohner/gedaechtnis.js';
import { antworte, beginne, type Schritt } from '../src/bewohner/gespraech.js';
import { pruefeWanderfigur, type Bestand } from '../src/bewohner/pruefung.js';
import type { Augenblick } from '../src/bewohner/bedingungen.js';
import { stationVon, type Weltstand } from '../src/spiel/wanderfiguren.js';

const lies = (p: string) => JSON.parse(readFileSync(p, 'utf8'));
const FIGUREN = readdirSync('content/wanderfiguren').filter(f => f.endsWith('.json')).map(f => Wanderfigur.parse(lies(`content/wanderfiguren/${f}`)));
const gespraech = (id: string) => Gespraech.parse(lies(`content/gespraeche/${id}.json`));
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

for (const f of FIGUREN) test(`${f.id}: jede Station spricht, jeder Weg endet, kein Knoten ist tot`, () => {
  const d = gespraech(f.gespraech!), besucht = new Set<string>(), stationen = new Set<number>(), gesehen = new Set<string>();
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
  for (const welt of lagen(f, d)) {
    const i = stationVon(f, welt);
    if (i === null) continue;
    stationen.add(i);
    const kennung = JSON.stringify([i, [...welt.fragmente].sort(), [...new Set(welt.regenten)].sort(), welt.geheilt, welt.besiegt!.length]);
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

test('was das Heft als gesagt vermerkt, sagt die Figur im ersten Knoten der Station', () => {
  const glatt = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  let saetze = 0;
  for (const f of FIGUREN) for (const [i, s] of f.stationen.entries()) {
    const gesagt = glatt(gespraech(f.gespraech!).knoten[`s${i + 1}`].fassungen[0].zeilen.map(z => z.sagt ?? '').join(' '));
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
