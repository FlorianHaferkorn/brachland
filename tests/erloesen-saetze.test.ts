/**
 * D1802: Die neuen Sätze sind seit 01.01.2027 Vorgabe. Mit `?erloesen=0` bleibt jeder Text Zeichen für Zeichen, wie er in
 * der Datei steht. Je Adresse ein eigener Prozess, weil die Schalter Konstanten der Module sind.
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import * as S from '../src/data/schema.js';
import { ladeSpielinhalte } from '../tools/spielwelt.js';

const LISTE = S.Satzliste.parse(JSON.parse(readFileSync('content/erloesen-saetze.json', 'utf8')));
const suche = process.argv[2];
if (suche?.startsWith('?')) await vergleiche(suche);
else await pruefeListe();

/** Was das Spiel lädt, gegen die Datei auf der Platte. Die neuen Sätze setzt hier der Test selbst ein, nicht `saetze.ts`. */
async function vergleiche(adresse: string) {
  Object.defineProperty(globalThis, 'location', { value: new URL('http://localhost/' + adresse) });
  const an = !adresse.includes('erloesen=0'), questsprache = adresse.includes('questsprache=1');
  const im = (s: string) => JSON.stringify(s).slice(1, -1);
  const lies = (datei: string): any => {
    let text = readFileSync(datei, 'utf8');
    if (an) for (const s of LISTE) if (s.datei === datei) text = text.replaceAll(im(s.alt), im(s.neu));
    return JSON.parse(text);
  };
  const I = await ladeSpielinhalte();
  const ordner = { auftraege: [S.Auftrag, I.AUFTRAEGE], bewohner: [S.Bewohner, I.BEWOHNER], creatures: [S.Kreatur, I.KREATUREN], fassaden: [S.Fassade, I.FASSADEN],
    fragmente: [S.Fragment, I.FRAGMENTE], gespraeche: [S.Gespraech, I.GESPRAECHE], moves: [S.Move, I.MOVES], orte: [S.Ort, I.ORTE],
    regenten: [S.Regent, I.REGENTEN], regions: [S.Region, I.REGIONEN], wanderfiguren: [S.Wanderfigur, I.WANDERFIGUREN], gegenstaende: [S.Gegenstand, I.GEGENSTAENDE] } as const;
  let dateien = 0;
  for (const [name, [schema, geladen]] of Object.entries(ordner)) {
    const da = new Map([...geladen.values()].map(x => [x.id, x]));
    for (const n of readdirSync('content/' + name).filter(x => x.endsWith('.json'))) {
      const soll = schema.parse(S.questfassung(lies(`content/${name}/${n}`), questsprache));
      if (name === 'gegenstaende' && !da.has(soll.id)) continue; // nur mit `?ausruestung=1`
      assert.deepEqual(da.get(soll.id), soll, `${name}/${n}`);
      dateien++;
    }
  }
  assert(dateien > 200, `nur ${dateien} Dateien verglichen`);
  assert.deepEqual(I.ENDEN, S.Enden.parse(S.questfassung(lies('content/enden.json'), questsprache)));

  // Alle Sätze der direkten Importe laufen durch dieselbe Funktion. Mit der alten Regel ist es dasselbe Objekt.
  const { satzfassung, textfassung } = await import('../src/spiel/saetze.js');
  for (const datei of readdirSync('content', { recursive: true }).map(p => 'content/' + String(p).replaceAll('\\', '/')).filter(p => p.endsWith('.json'))) {
    const roh = JSON.parse(readFileSync(datei, 'utf8'));
    if (an) assert.deepEqual(satzfassung(datei, roh), lies(datei), datei);
    else assert.equal(satzfassung(datei, roh), roh, datei);
  }
  for (const s of LISTE.filter(x => x.datei.startsWith('src/'))) assert.equal(textfassung(s.alt), an ? s.neu : s.alt);

  // Feste Texte im Code, abgeschrieben vom Stand vor D1802.
  const { zielText, werteZiel, lage } = await import('../src/spiel/auftraege.js'), { REGENTENAKTIONEN } = await import('../src/ui/regentenEingabe.js');
  const { GRIFF_MELDUNG } = await import('../src/kampf/markengriff.js');
  const ziel = { art: 'regent', regent: 'flussvater' } as const, leer = { besiegt: [], gefangen: [], gereinigt: [], fragmente: [], regenten: [], geheilt: [] };
  const text = (t: object) => zielText(ziel, werteZiel(ziel, { ...leer, ...t }));
  const direkt = { regenten: ['flussvater'], geheilt: ['flussvater'] }, sieg = { regenten: ['flussvater'], besiegt: ['regent:flussvater'] };
  assert.deepEqual([text({}), text(sieg), text(direkt)],
    an ? ['den Regenten erlösen', 'Regent erlöst', 'Regent gereinigt'] : ['den Regenten stellen oder reinigen', 'Regent besiegt', 'Regent gereinigt']);
  assert.deepEqual([REGENTENAKTIONEN.stellen.text, REGENTENAKTIONEN.reinigen.text, REGENTENAKTIONEN.reinigen.zusatz, REGENTENAKTIONEN.umschreiben.text],
    ['Stellen', 'Mit Reinkulturen reinigen', 'Verbraucht alle drei Proben', 'Reinkulturen einsetzen']);
  assert.deepEqual(GRIFF_MELDUNG, { ...GRIFF_MELDUNG, begonnen: 'Griff', 'nichts-befallen': 'nichts zu reinigen', mensch: 'die Marke greift nicht bei Menschen',
    wirtTot: 'Der Wirt ist tot. Die Marke findet nur noch das Geflecht.', verhaertet: 'verhärtet — ohne Reinkultur greift sie nicht', leer: 'Marke leer — rasten',
    'nicht-wund': 'erst niederringen', 'zu-weit': 'zu weit — heran', beschaeftigt: 'erst ausschwingen', 'kein-fenster': 'auf die Lücke warten' });

  // Am Werkstor hat jeder Stand genau eine Antwort zum Flussvater, auch ein alter mit direkt gereinigtem.
  const { gilt } = await import('../src/bewohner/bedingungen.js');
  const antworten = (t: object) => {
    const welt = { ...leer, ...t };
    return I.GESPRAECHE.get('werkstor')!.knoten['nach-wehr-weg'].antworten!.filter(a => (a.wenn ?? []).every(b =>
      gilt(b, { welt, auftrag: (id: string) => lage(I.AUFTRAEGE.find(x => x.id === id)!, {}, welt) } as unknown as Parameters<typeof gilt>[1]))).map(a => a.text);
  };
  const nachher = (alt: string) => [questsprache ? an ? '„Ich hab ihn erlöst.“' : alt : '„Darum habe ich mich schon gekümmert.“'];
  assert.deepEqual([antworten({}), antworten(sieg), antworten(direkt)],
    [['„Ich versuche es.“', '„Das ist mir zu groß.“'], nachher('„Ich hab ihn getötet.“'), nachher('„Ich hab ihn gereinigt. Er lebt.“')]);
}

async function pruefeListe() {
  for (const adresse of ['?', '?questsprache=1', '?erloesen=0', '?erloesen=0&questsprache=1']) {
    test(adresse, () => { execFileSync(process.execPath, ['--import', 'tsx', fileURLToPath(import.meta.url), adresse], { encoding: 'utf8' }); });
  }

  const { satzfassung } = await import('../src/spiel/saetze.js'), { pruefeSatzliste, ungedeckteImporte } = await import('../tools/satzliste.js');
  const datei = 'content/gespraeche/werkstor.json', fehlend = { datei, alt: 'Diesen Satz gibt es nicht.', neu: 'x' };

  test('Die Liste passt zu den Dateien', () => assert.deepEqual(pruefeSatzliste(LISTE), []));

  test('Ein fehlender alter Satz wird rot, in der Prüfung und beim Laden', () => {
    assert.match(pruefeSatzliste([...LISTE, fehlend]).join('\n'), /werkstor\.json' fehlt der alte Satz „Diesen Satz gibt es nicht\.“/);
    assert.throws(() => satzfassung(datei, JSON.parse(readFileSync(datei, 'utf8')), true, [fehlend]), /fehlt der alte Satz/);
  });

  test('Rot sind auch fehlende Dateien, Code ohne textfassung und Dateien an der Auswahl vorbei', () => {
    const eine = (d: string, alt: string) => pruefeSatzliste([{ datei: d, alt, neu: 'x' }]).join('\n');
    assert.match(eine('content/gespraeche/niemand.json', 'a'), /gibt es nicht/);
    assert.match(eine('src/spiel/auftraege.ts', 'ein Fundstück lesen'), /fehlt im Code/);
    assert.match(eine('content/oekonomie.json', 'a'), /läuft nicht über satzfassung/);
    assert.deepEqual(ungedeckteImporte(new Map([['src/x.ts', "import a from '../content/orte/dorf-wirt.json';"]])), ['src/x.ts → content/orte/dorf-wirt.json']);
  });
}
