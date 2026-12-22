import { deepStrictEqual, ok, strictEqual } from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
import { SpielstandDaten } from '../src/data/schema.ts';
import { ergaenzeStand, LEERER_STAND } from '../src/spiel/spielstand.ts';
import * as format from '../src/spiel/speicherformat.ts';
import { neueSpielplatzbindung } from '../src/spiel/spielplatz.ts';
import { starteSpiel } from '../src/start.ts';

const { schluessel, ALTER_SCHLUESSEL, AKTUELLE_VERSION } = format;
const datei = name => JSON.parse(readFileSync(new URL('./staende/' + name + '.json', import.meta.url), 'utf8'));
const alt = datei('v1-oental-unterwegs');
const frueh = datei('v1-frueh-ohne-neue-felder');
const v2 = datei('v2-oental-mit-wild');
const kaputt = { ...v2, spiel: { ...v2.spiel, team: 'kaputt' } };
const zukunft = { ...v2, version: AKTUELLE_VERSION + 1 };
// Dieselben Produktionsfunktionen, mit einer kontrollierbaren IndexedDB-Transaktionsgrenze.
const quelle = new URL('../src/spiel/spielstand.ts', import.meta.url);
const quelltext = ts.createSourceFile(quelle.pathname, readFileSync(quelle, 'utf8'), ts.ScriptTarget.Latest, true);
const namen = [
  'schreibePaar', 'ablage', 'belegschluessel', 'legeLeereFassungenAn', 'schreibeMitPlatzbeleg',
  'platzbasis', 'letzterLadeversuch', 'hatEinstiegGeprueft', 'fremdeSchreibung', 'fremderStand',
  'letzteMeldungen', 'leseWiederaufnahmeRegion', 'ladeStand', 'problem', 'hoerer', 'schreibeBestaetigt',
  'ersetzeMitPlatzbeleg', 'beginneNeuesSpiel', 'importiereStand',
];
const teile = namen.map(name => {
  const dekl = quelltext.statements.find(k => (ts.isFunctionDeclaration(k) && k.name?.text === name)
    || (ts.isVariableStatement(k) && k.declarationList.declarations.some(d => d.name.getText() === name)));
  ok(dekl, name);
  return dekl.getText().replace(/^export /, '');
});
const code = ts.transpileModule(teile.join('\n') + '\n({ ladeStand, leseWiederaufnahmeRegion, schreibeBestaetigt, beginneNeuesSpiel, importiereStand, meldungen: () => letzteMeldungen });',
  { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;

function profil(eintraege, platz = 1) {
  const daten = new Map(Object.entries(eintraege));
  const versucht = [];
  let verweigert = false, nachSicherung;
  const lies = k => structuredClone(daten.get(k));
  const speicher = new Map([['brachland.platz', String(platz)]]);
  const wahl = { getItem: k => speicher.get(k) ?? null, setItem: (k, v) => { speicher.set(k, v); }, removeItem: k => speicher.delete(k) };
  const spielplatz = neueSpielplatzbindung({
    dauerhaft: () => wahl, sitzung: () => wahl, leseZielregion: async () => undefined,
    speicherproblem: () => null, belegeAbfahrt: () => undefined, neuStarten: () => {},
  });
  const db = {
    get: async (_laden, k) => lies(k),
    put: async (_laden, wert, k) => {
      if (verweigert) throw new DOMException('Schreibung verweigert', 'QuotaExceededError');
      daten.set(k, structuredClone(wert));
      if (k.startsWith('sicherung/') && k.endsWith('-rast') && nachSicherung) {
        const jetzt = nachSicherung;
        nachSicherung = undefined;
        jetzt();
      }
    },
    count: async () => daten.size, getAllKeys: async () => [...daten.keys()],
    transaction() {
      const pending = new Map();
      let abgebrochen = false;
      const done = new Promise((ok, fehler) => setImmediate(() => {
        if (abgebrochen) return fehler(new DOMException('Prüftransaktion abgebrochen', 'AbortError'));
        for (const [k, wert] of pending) daten.set(k, wert);
        ok();
      }));
      const put = async (wert, k) => {
        versucht.push(k);
        if (verweigert) throw new DOMException('Schreibung verweigert', 'QuotaExceededError');
        pending.set(k, structuredClone(wert));
      };
      return { abort: () => { abgebrochen = true; }, done,
        store: { get: async k => lies(k), getKey: async k => daten.has(k) ? k : undefined, put, add: put } };
    },
  };
  return {
    daten, versucht, sperre: wert => { verweigert = wert; }, nachSicherung: fn => { nachSicherung = fn; },
    async fort() {
      const location = new URL('https://brachland.invalid/');
      const api = runInNewContext(code, {
        ...format, ergaenzeStand, LEERER_STAND, SpielstandDaten, spielplatz, location, URLSearchParams, console,
        hole: async () => db, LADEN: 'spielstand', aktiverPlatz: spielplatz.aktiverPlatz,
      });
      let stand;
      await starteSpiel(location, api.leseWiederaufnahmeRegion, async id => id === 'fahlmoos',
        url => { location.href = new URL(url, location).href; }, async () => { stand = await api.ladeStand(); });
      return { api, stand, location };
    },
  };
}

test('Bei verweigerter v1-Übernahme bleibt der echte Altstand lesbar und schreibgeschützt', async () => {
  const fremd = schluessel(2, 'aktuell');
  const p = profil({ [ALTER_SCHLUESSEL]: alt, [fremd]: v2 });
  const vorher = structuredClone(p.daten);
  p.sperre(true);
  const a = await p.fort();
  ok(a.stand, 'Fortsetzen muss den lesbaren v1-Stand trotz Quota liefern');
  deepStrictEqual(a.stand.team, alt.team);
  deepStrictEqual(a.stand.position, alt.position);
  ok(a.api.meldungen().some(s => /nicht gespeichert|schreibgeschützt/.test(s)));
  p.sperre(false);
  strictEqual(await a.api.schreibeBestaetigt({ ...a.stand, position: [500, 600] }), false);
  deepStrictEqual(p.daten, vorher, 'Schreibschutz bleibt bis zum erneuten Laden bestehen');
  const neu = await p.fort();
  deepStrictEqual(neu.stand.position, alt.position);
  deepStrictEqual(p.daten.get(ALTER_SCHLUESSEL), alt);
  deepStrictEqual(p.daten.get(fremd), v2);
  strictEqual(p.daten.get(schluessel(1, 'aktuell')).version, AKTUELLE_VERSION);
  deepStrictEqual(p.daten.get(schluessel(1, 'aktuell')), p.daten.get(schluessel(1, 'rast')));
});

test('Beschädigter Hauptstand bei verweigerter Sicherung lässt die intakte alte Rast fortsetzen', async () => {
  const p = profil({ [schluessel(1, 'aktuell')]: kaputt, [schluessel(1, 'rast')]: frueh,
    [schluessel(2, 'aktuell')]: v2 });
  const vorher = structuredClone(p.daten);
  p.sperre(true);
  const a = await p.fort();
  ok(a.stand);
  deepStrictEqual(a.stand.position, frueh.position);
  p.sperre(false);
  strictEqual(await a.api.schreibeBestaetigt(a.stand), false);
  deepStrictEqual(p.daten, vorher);
});

for (const seite of ['aktuell', 'rast']) {
  test('Älterer Worker überschreibt keine neuere unbekannte ' + seite + '-Fassung', async () => {
    const aktuell = schluessel(1, 'aktuell'), rast = schluessel(1, 'rast');
    const p = profil({ [aktuell]: seite === 'aktuell' ? zukunft : v2, [rast]: seite === 'rast' ? zukunft : alt,
      [schluessel(2, 'aktuell')]: frueh });
    const paar = [aktuell, rast].map(k => structuredClone(p.daten.get(k)));
    const a = await p.fort();
    ok(a.stand, 'Die bekannte Fassung bleibt lesbar');
    strictEqual(await a.api.schreibeBestaetigt({ ...a.stand, position: [510, 610] }, { rast: true }), false);
    deepStrictEqual([aktuell, rast].map(k => p.daten.get(k)), paar);
    deepStrictEqual(p.daten.get(schluessel(2, 'aktuell')), frueh);
  });
}

test('Widersprüchliche ältere Positionen und ein unvollständiges Paar bleiben platzgebunden', async () => {
  const f1 = schluessel(1, 'aktuell'), f2 = schluessel(2, 'rast');
  const widerspruch = { ...v2, spiel: { ...v2.spiel, region: 'fahlmoos', position: [100, 200] } };
  const haelften = { [f1]: alt, [schluessel(1, 'rast')]: widerspruch, [f2]: frueh };
  const zuerst = await profil(haelften).fort();
  strictEqual(zuerst.location.search, '');
  deepStrictEqual(zuerst.stand.position, alt.position, 'Aktuell hat Vorrang vor abweichender Rastregion');
  const p = profil(haelften, 2);
  const a = await p.fort();
  deepStrictEqual(a.stand.position, frueh.position);
  strictEqual(await a.api.schreibeBestaetigt({ ...a.stand, position: [77, 88] }), true);
  deepStrictEqual(p.daten.get(f1), alt);
  deepStrictEqual(p.daten.get(schluessel(1, 'rast')), widerspruch);
  deepStrictEqual(p.daten.get(f2), frueh);
});

test('Neuere Rast zwischen Laden und Paarschreibung wird in derselben Transaktion erkannt', async () => {
  const aktuell = schluessel(1, 'aktuell'), rast = schluessel(1, 'rast');
  const p = profil({ [aktuell]: v2, [rast]: alt });
  const a = await p.fort();
  ok(a.stand);
  p.daten.set(rast, zukunft);
  strictEqual(await a.api.schreibeBestaetigt(a.stand, { rast: true }), false);
  deepStrictEqual(p.daten.get(aktuell), v2);
  deepStrictEqual(p.daten.get(rast), zukunft);
});

for (const aktion of ['Neustart', 'Import']) {
  test(aktion + ' ersetzt keine nach der Sicherung eingegangene fremde Hülle', async () => {
    const aktuell = schluessel(2, 'aktuell'), rast = schluessel(2, 'rast'), andererPlatz = schluessel(1, 'aktuell');
    const p = profil({ [aktuell]: v2, [rast]: alt, [andererPlatz]: frueh }, 2);
    const a = await p.fort();
    ok(a.stand);
    const fremd = format.verpacke({ ...a.stand, position: [51, 52] }, new Date(7));
    p.nachSicherung(() => p.daten.set(aktuell, fremd));
    const neu = { ...a.stand, position: [80, 90] };
    const ersetze = async api => aktion === 'Neustart' ? api.beginneNeuesSpiel(neu)
      : (await api.importiereStand(new Blob([JSON.stringify(format.verpacke(neu))]))).ok;
    strictEqual(await ersetze(a.api), false, 'Die ausdrückliche Ersetzung muss bei geändertem Paar abgewiesen werden');
    deepStrictEqual(p.daten.get(aktuell), fremd);
    deepStrictEqual(p.daten.get(rast), alt);
    deepStrictEqual(p.daten.get(andererPlatz), frueh);
    const backups = [...p.daten].filter(([k]) => k.startsWith('sicherung/')).map(([, wert]) => wert.roh);
    ok(backups.some(h => JSON.stringify(h) === JSON.stringify(v2)));
    ok(backups.some(h => JSON.stringify(h) === JSON.stringify(alt)));
    strictEqual(p.versucht.length, 0, 'Vergleich findet vor den beiden puts statt');

    const wieder = await p.fort();
    strictEqual(await ersetze(wieder.api), true, 'Bestätigte Ersetzung nach Neuladen bleibt möglich');
    deepStrictEqual(p.daten.get(aktuell).spiel.position, neu.position);
    deepStrictEqual(p.daten.get(rast).spiel.position, neu.position);
    ok([...p.daten].filter(([k]) => k.startsWith('sicherung/'))
      .some(([, h]) => JSON.stringify(h.roh) === JSON.stringify(fremd)), 'Der zuletzt gültige Vorgänger bleibt als Sicherung erhalten');
    deepStrictEqual(p.daten.get(andererPlatz), frueh);
  });
}

test('Bewusstes Ersetzen nach Sicherung bleibt auch mit einer unbekannten neueren Hülle möglich', async () => {
  const aktuell = schluessel(1, 'aktuell'), rast = schluessel(1, 'rast');
  const p = profil({ [aktuell]: zukunft, [rast]: alt });
  const a = await p.fort();
  ok(a.stand);
  const neu = { ...a.stand, position: [18, 19] };
  strictEqual(await a.api.beginneNeuesSpiel(neu), true);
  deepStrictEqual(p.daten.get(aktuell).spiel.position, neu.position);
  deepStrictEqual(p.daten.get(rast).spiel.position, neu.position);
  for (const [fassung, vorgaenger] of [['aktuell', zukunft], ['rast', alt]]) {
    const sicherungen = [...p.daten].filter(([k]) => k.startsWith('sicherung/') && k.endsWith('-' + fassung));
    ok(sicherungen.some(([, h]) => JSON.stringify(h.roh) === JSON.stringify(vorgaenger)));
  }
});
