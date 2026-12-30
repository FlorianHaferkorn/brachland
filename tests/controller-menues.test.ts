/** D1512: Echte Menüs, Standardpad und gesteuerte Bildfolge. Kein Canvas, kein Browser. */
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { test, type TestContext } from 'node:test';
import { act, createElement as element, type ReactElement } from 'react';
import { Knoten, name, probe } from './standardpad.js';
import { NEUES_GEDAECHTNIS } from '../src/bewohner/gedaechtnis.js';

Object.assign(globalThis, {
  // Die bisherige Oberfläche; die neue prüft oberflaeche.test.ts am selben Pad.
  location: { search: '?controller=1&aktionsblick=1&oberflaeche=0' },
  ResizeObserver: class { observe() {} disconnect() {} },
});
Object.assign(Knoten.prototype, {
  clientWidth: 640, clientHeight: 450, offsetHeight: 48, offsetTop: 0, scrollHeight: 450, scrollTop: 0,
  getContext: () => null, scrollIntoView() {},
});

// Wie in menueUnterseiten.test.ts: Vites Glob aus lokalen Inhalten befüllen.
const ersatz = registerHooks({
  resolve(s, kontext, weiter) {
    const quelle = s === '@react-three/fiber' ? 'export const Canvas = () => null; export function useFrame() {}'
      : s === '@react-three/drei' ? 'export function useGLTF() {}' : null;
    return quelle ? { shortCircuit: true, url: 'data:text/javascript,' + encodeURIComponent(quelle) } : weiter(s, kontext);
  },
  load(url, kontext, weiter) {
    if (url.endsWith('/src/ui/Kampfbuehne.tsx')) {
      return { format: 'module', source: 'export function Kampfbuehne(){throw Error("Unerwartete Bühne");}', shortCircuit: true };
    }
    const modul = weiter(url, kontext);
    if (!url.endsWith('/src/data/inhalte.ts')) return modul;
    const quelle = typeof modul.source === 'string' ? modul.source : new TextDecoder().decode(modul.source ?? undefined);
    const source = quelle.replace(/import\.meta\.glob\((['"])([^'"]+)\/\*\.json\1,\s*\{[^}]+\}\)/g,
      (_: string, _quote: string, pfad: string) => {
        const ordner = new URL(pfad + '/', url);
        const dateien = readdirSync(ordner).filter(name => name.endsWith('.json')).sort();
        return JSON.stringify(Object.fromEntries(dateien.map(n => [pfad + '/' + n, JSON.parse(readFileSync(new URL(n, ordner), 'utf8'))])));
      });
    return { ...modul, source };
  },
});
const { Menue } = await import('../src/ui/Menue.js');
const { HeldEditor } = await import('../src/ui/HeldEditor.js');
const { Kampfbildschirm } = await import('../src/ui/BattleScreen.js');
const { baueKaempfer, baueRegent } = await import('../src/data/inhalte.js');
ersatz.deregister();
const { bindeEingabeart } = await import('../src/ui/eingabeart.js');
const { MenueRahmen } = await import('../src/ui/MenueRahmen.js');
const { OrtsEingabe, ortsFokus } = await import('../src/ui/ortsEingabe.js');
const { FundtextEingabe } = await import('../src/ui/fundtextEingabe.js');
const { Gespraech } = await import('../src/ui/Gespraech.js');
const { RegentenDialog } = await import('../src/ui/RegentenDialog.js');
const { Reisedialog } = await import('../src/ui/Reisedialog.js');
const { Abspann } = await import('../src/ui/Abspann.js');
const { Enden } = await import('../src/data/schema.js');
const { Aufwachdialog } = await import('../src/ui/Aufwachdialog.js');
const { einstellungen } = await import('../src/spiel/einstellungen.js');
const { RegentenPad } = await import('../src/ui/regentenPad.js');
const { PAD_KNOEPFE } = await import('../src/spieler/gamepad.js');

type Knopf = typeof PAD_KNOEPFE[number];
async function spiel(t: TestContext, seitenPad = false) {
  const ui = await probe(t, undefined, seitenPad);
  t.after(bindeEingabeart(ui.fenster));
  const druck = async (...folge: Knopf[]) => {
    for (const k of folge) {
      await ui.druck(PAD_KNOEPFE.indexOf(k));
      await ui.bild(); // B meldet beim Loslassen. Danach zwei vollständige Bilder für den Unterseitenwechsel.
      await ui.bild();
    }
  };
  const zeige = async (ansicht: ReactElement) => { await act(() => ui.root.render(ansicht)); };
  const fokus = () => ui.dokument.activeElement;
  const waehle = async (text: string) => {
    const besucht = new Set<Knoten>();
    while (!(fokus().textContent.startsWith(text) || name(fokus()) === text)) {
      assert(!besucht.has(fokus()), 'Nicht erreichbar: ' + text);
      besucht.add(fokus());
      await druck('Runter');
    }
    assert.ok(fokus().isConnected && !fokus().disabled);
  };
  return { ...ui, druck, zeige, fokus, waehle };
}

test('Karte, Beutel, Heft und Einstellungen ohne Maus, auch bei mehreren Knöpfen je Bild', async t => {
  const ui = await spiel(t);
  let geschlossen = 0;
  await ui.zeige(element(Menue, {
    region: 'oental', beutel: { kraeutersud: 1, tauchzeug: 1 }, fragmente: ['tuer-im-schlamm'], besuchteOrte: [],
    welt: { bbox: [47, 12, 47.01, 12.01], aufloesung: 1, hoehen: [[0]], hoeheMin: 0, hoeheMax: 0,
      biome: [['wiese']], flaechen: [], linien: [], gebaeude: [], wege: [], marker: [], attribution: '' },
    spieler: [0, 0], onSchliessen: () => { geschlossen++; },
  }));
  assert.equal(name(ui.fokus()), 'Karte');
  await ui.druck('RB');
  assert.equal(name(ui.fokus()), 'Beutel');
  await ui.waehle('Tauchzeug');
  await ui.druck('A');
  assert.equal(ui.fokus().getAttribute('aria-pressed'), 'true');
  await ui.druck('RB');
  assert.equal(name(ui.fokus()), 'Heft');
  await ui.waehle('An der Haustür');
  assert.equal(ui.fokus().nodeName, 'summary');
  let gelesen = 0;
  t.mock.method(ui.fokus(), 'click', () => { gelesen++; });
  await ui.druck('A');
  assert.equal(gelesen, 1);
  await ui.druck('RT');
  assert.equal(name(ui.fokus()), 'Menüinhalt');
  await ui.druck('LB', 'LB');
  assert.equal(name(ui.fokus()), 'Karte');
  await ui.waehle('Einstellungen');
  await ui.druck('A');
  assert.equal(name(ui.fokus()), 'Zurück');
  assert.doesNotMatch(ui.anker.textContent, /Eingabe \/ A|Tab \/|Esc \/|Pfeil hoch|Maustaste/);
  const laut = Number(einstellungen().wert('lautstaerke-gesamt'));
  await ui.pad([0, 13, 15]); // A und diagonal: genau ein Schritt, kein Klick auf Zurück.
  await ui.pad([]);
  assert.equal(name(ui.fokus()), 'Gesamtlautstärke verringern');
  await ui.druck('A');
  assert.equal(einstellungen().wert('lautstaerke-gesamt'), laut - 5);
  await ui.druck('Rechts', 'A');
  assert.equal(einstellungen().wert('lautstaerke-gesamt'), laut);
  await ui.druck('B');
  assert.equal(name(ui.fokus()), 'Einstellungen');
  await ui.druck('Start');
  assert.equal(geschlossen, 1);
});

for (const pause of [false, true]) test(pause ? 'Kampfpause erlaubt nur Einstellungen und Rückweg' : 'Neu auf leerem Platz braucht einen eigenen A-Druck', async t => {
  const ui = await spiel(t);
  const gestartet: number[] = [];
  let geschlossen = 0;
  await ui.zeige(element(MenueRahmen, {
    nurPause: pause, kinder: r => r, aktiverPlatz: () => 1 as const, regionname: id => id,
    ladePlaetze: async () => [{ platz: 2 as const, belegt: false, wirklichLeer: true, version: null, geschrieben: null, region: null }],
    onLeerenPlatzStarten: async platz => { gestartet.push(platz); return { ok: true as const }; },
    onSchliessen: () => { geschlossen++; },
  }));
  if (pause) {
    assert.equal(name(ui.fokus()), 'Einstellungen');
    assert.equal(ui.anker.querySelector('[data-menue-reiter]'), null);
    await ui.druck('A', 'B');
    assert.equal(name(ui.fokus()), 'Einstellungen');
    await ui.druck('B');
    assert.equal(geschlossen, 1);
    return;
  }
  await ui.waehle('Spielstände');
  await ui.druck('A', 'Runter');
  assert.equal(name(ui.fokus()), 'Auf Platz 2 neu starten');
  await ui.druck('A');
  assert.equal(name(ui.fokus()), 'Abbrechen');
  await ui.druck('B', 'A', 'Runter');
  assert.equal(name(ui.fokus()), 'Neues Spiel starten');
  assert.deepEqual(gestartet, []);
  await ui.druck('A');
  assert.deepEqual(gestartet, [2]);
});

test('X, Antworten und Aktionswahl, Reise, Fundtext und Aufwachen bleiben vom Spiel getrennt', async t => {
  const ui = await spiel(t);
  const ort = new OrtsEingabe(), regent = new RegentenPad(), fund = new FundtextEingabe();
  const taten: string[] = [], welt: string[] = [];
  const fokus = ortsFokus(() => ui.anker.querySelectorAll('button, a[data-aufwachaktion]'), ui.fokus);
  const sicht = async (ansicht: ReactElement) => {
    await ui.zeige(ansicht);
    fokus.anfang();
    ort.sichtbar(window);
    await ui.bild();
    await ui.bild();
  };
  const ende = () => { ort.schliesst(); ort.verborgen(); regent.schliesse(); };
  t.after(fund.binde(ui.fenster, () => { taten.push('gelesen'); fund.verborgen(); }));
  t.after(ort.binde(ui.fenster, {
    fundAktiv: () => fund.istAktiv(), kannOeffnen: () => !ort.aktiv(), fokus,
    oeffne: () => { if (ort.beginne()) taten.push('ansprechen'); },
    schliesse: () => { taten.push('zurück'); ende(); }, regentenPad: regent,
  }));
  ui.fenster.addEventListener('keydown', e => welt.push((e as KeyboardEvent).code));
  await ui.pad([0, 2]);
  await ui.pad([]);
  assert.deepEqual(taten, ['ansprechen']);
  await sicht(element(Gespraech, {
    gespraech: { id: 'gast', name: 'Gast', lauf: {
      knoten: 'anfang', fassung: { zeilen: [{ sagt: 'Guten Tag.' }, { sagt: 'Wohin?' }] },
      antworten: [{ text: 'Zum Bach', nach: 'bach' }, { text: 'Zum Hof', nach: 'hof' }], gedaechtnis: NEUES_GEDAECHTNIS,
    } },
    onAntwort: a => { taten.push(a.nach); }, onSchliessen: ende,
  }));
  assert.equal(name(ui.fokus()), 'Weiter');
  await ui.druck('A', 'Runter');
  assert.equal(name(ui.fokus()), 'Zum Hof');
  await ui.druck('A', 'B');
  assert.deepEqual(taten, ['ansprechen', 'hof', 'zurück']);
  regent.oeffne();
  await sicht(element(RegentenDialog, {
    ref: null, name: 'Regent', bereit: true, aktionen: ['stellen', 'reinigen'],
    onAktion: a => { taten.push(a); ende(); }, onAbbrechen: ende,
  }));
  assert.equal(name(ui.fokus()), 'Abbrechen');
  const dialog = ui.anker.querySelector('[role="dialog"]')!;
  Object.assign(dialog, { scrollHeight: 950 });
  await ui.druck('RT', 'A');
  assert.equal(ui.fokus(), dialog, 'Ein weggeblätterter Knopf ist nicht aktiv');
  assert.equal(taten.at(-1), 'zurück');
  await ui.druck('Runter', 'A');
  assert.equal(taten.at(-1), 'stellen');
  await sicht(element(Reisedialog, {
    ref: null, ziel: 'Fahlmoos', bereit: true, reist: false,
    onReisen: () => { taten.push('Reise'); }, onAbbrechen: ende,
  }));
  await ui.druck('Rechts');
  assert.equal(name(ui.fokus()), 'Reisen');
  await ui.druck('Start');
  assert.equal(taten.at(-1), 'zurück');
  const geschichte = Enden.parse(JSON.parse(readFileSync('content/enden.json', 'utf8')));
  const schluss = geschichte.enden[0];
  await sicht(element(Abspann, {
    ort: geschichte.ort, reif: true, lagen: [{ ende: schluss, offen: true, faeden: [] }],
    onSchliessen: () => { taten.push('Ende'); ende(); },
  }));
  assert.equal(name(ui.fokus()), 'B schließen');
  await ui.druck('Runter', 'A');
  for (const bild of schluss.bilder) {
    assert.ok(ui.anker.textContent.includes(bild));
    assert.equal(name(ui.fokus()), 'Weiter');
    await ui.druck('A');
  }
  await ui.druck('A');
  assert.equal(taten.at(-1), 'Ende');
  fund.oeffne('brief');
  fund.nachSichtbaremBild('brief', window);
  await ui.druck('A');
  assert(fund.istAktiv());
  await ui.druck('RB', 'B');
  assert.equal(taten.at(-1), 'gelesen');
  await sicht(element(Aufwachdialog, {
    ref: null, meldung: 'Ankunft offen', onErneut: () => { taten.push('erneut'); return false as const; },
    vorFortsetzen: () => { taten.push('fortsetzen'); },
  }));
  assert.equal(name(ui.fokus()), 'Aufwachen erneut versuchen');
  await ui.druck('A', 'Runter');
  assert.equal(ui.fokus().getAttribute('href'), '/?controller=1&aktionsblick=1&oberflaeche=0');
  await ui.druck('A');
  assert.deepEqual(taten.slice(-2), ['erneut', 'fortsetzen']);
  assert.deepEqual(welt, [], 'Keine Rolle, kein Schlag und kein Sprung');
});

test('Rundenkampf: Niederlage und Weiter sind getrennte Drücke', async t => {
  const ui = await spiel(t);
  const grathorn = baueKaempfer('grathorn', 3, 'rein');
  grathorn.kp = 1;
  const ende: string[] = [];
  await ui.zeige(element(Kampfbildschirm, {
    team: { kaempfer: [grathorn], aktiv: 0 }, gegner: baueRegent('flussvater'), seed: 33, fangbar: false,
    onEnde: ergebnis => { ende.push(ergebnis); },
  }));
  assert.equal(name(ui.fokus()), 'Auftakt überspringen');
  await ui.druck('A');
  assert.equal(name(ui.fokus()), 'Plattenstoß');
  Object.assign(ui.anker, { scrollHeight: 950 });
  await ui.druck('RT', 'A');
  assert.equal(ui.fokus().getAttribute('role'), 'dialog');
  assert.equal(grathorn.kp, 1, 'Kein verdeckter Zug beim Blättern');
  await ui.druck('Runter');
  assert.equal(name(ui.fokus()), 'Plattenstoß');
  await ui.pad([0]);
  await ui.bild();
  assert.equal(name(ui.fokus()), 'Weiter');
  assert.deepEqual(ende, []);
  await ui.pad([]);
  await ui.druck('A');
  assert.deepEqual(ende, ['niederlage']);
});

test('Neubeginn im Editor mit Namenswahl, Vorschau und Aufbruch', async t => {
  const ui = await spiel(t, true);
  let aufbruch = '';
  await ui.zeige(element(HeldEditor, { onFertig: w => { aufbruch = w.name; } }));
  await ui.waehle('Name');
  const vorher = ui.anker.querySelector('input') as unknown as HTMLInputElement;
  const alt = vorher.value;
  await ui.druck('Rechts', 'A', 'LB', 'RB');
  assert.equal(vorher.value, alt + 'b');
  await ui.druck('X', 'Rechts', 'A', 'B');
  assert.equal(name(ui.fokus()), 'Aufbrechen');
  assert.equal(aufbruch, '');
  await ui.druck('A');
  assert.equal(aufbruch, alt + 'c');

  // Der Editor hat den echten Seiten-Poller gestartet. Bei B und X am Regenten
  // darf der alte B-Tipp weder abbrechen noch den nächsten B-Tipp verschlucken.
  await ui.zeige(element('div'));
  const ort = new OrtsEingabe(), regent = new RegentenPad();
  let beendet = 0;
  t.after(ort.binde(ui.fenster, {
    fundAktiv: () => false, kannOeffnen: () => !ort.aktiv(),
    oeffne: () => { ort.beginne(); regent.oeffne(); ort.sichtbar(window, () => regent.sichtbar()); },
    schliesse: () => { beendet++; }, fokus: ortsFokus(() => [], ui.fokus), regentenPad: regent,
  }));
  await ui.pad([1, 2]);
  await ui.bild();
  await ui.bild();
  await ui.pad([]);
  assert.equal(beendet, 0);
  await ui.druck('B');
  assert.equal(beendet, 1);
});
