import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import { act, createElement, useLayoutEffect, useRef, useState } from 'react';
import { geraet, name, probe } from './standardpad.js';
import kerbeRoh from '../content/auftraege/die-letzte-kerbe.json';
import magdRoh from '../content/orte/dorf-magd.json';
import wirtRoh from '../content/orte/dorf-wirt.json';
import { Auftrag, Ort } from '../src/data/schema.js';
import { beiGeber, type Auftragsstand } from '../src/spiel/auftraege.js';
import { OrtsEingabe, ortsFokus } from '../src/ui/ortsEingabe.js';

// Für diese Ortsfenster wird keine Schmiede gerendert. Vite-Glob und GPU braucht die Probe nicht.
const inhalte = registerHooks({
  resolve(specifier, kontext, weiter) {
    if (specifier === '../data/inhalte.js' && kontext.parentURL?.endsWith('/src/ui/Ortsfenster.tsx')) {
      return { shortCircuit: true, url: 'data:text/javascript,export const GEGENSTAENDE = new Map(), KREATUREN = new Map();' };
    }
    return weiter(specifier, kontext);
  },
});
const { Ortsfenster } = await import('../src/ui/Ortsfenster.js').finally(() => inhalte.deregister());
const MAGD = Ort.parse(magdRoh);
const WIRT = Ort.parse(wirtRoh);
const KERBE = Auftrag.parse(kerbeRoh);

test('Am Wirt bestätigt erst ein neuer A-Druck des Ersatzpads den echten Auftrag.', async t => {
  const ui = await probe(t);
  const dialog = () => ui.anker.querySelector('[role="dialog"]');
  const angenommen: string[] = [];
  const eingabe = new OrtsEingabe();
  const fokus = ortsFokus(() => dialog()?.querySelectorAll('button') ?? [], () => ui.dokument.activeElement);
  let ortNahe = MAGD;
  function Dorf() {
    const [ort, setOrt] = useState<Ort | null>(null);
    const [stand, setStand] = useState<Record<string, Auftragsstand>>({});
    const angebot = useRef<HTMLButtonElement>(null);
    const schliesse = () => { eingabe.schliesst(); setOrt(null); };
    useLayoutEffect(() => eingabe.binde(ui.fenster, {
      fundAktiv: () => false, kannOeffnen: () => !eingabe.aktiv(),
      oeffne: () => { if (eingabe.beginne()) setOrt(ortNahe); },
      schliesse, fokus,
    }), []);
    useLayoutEffect(() => {
      if (ort) {
        fokus.anfang();
        return eingabe.sichtbar(ui.fenster);
      }
      eingabe.verborgen();
      angebot.current?.focus();
    }, [ort]);
    return ort ? createElement(Ortsfenster, {
      ort, auftraege: beiGeber([KERBE], ort.id, stand, {
        besiegt: [], gefangen: [], gereinigt: [], fragmente: [], regenten: [], geheilt: [],
      }),
      onAnnehmen: id => {
        angenommen.push(id);
        setStand(alt => ({ ...alt, [id]: 'angenommen' }));
      },
      onRasten: () => assert.fail('Keine Rast im Testdialog.'),
      onAbholen: () => assert.fail('Nur die Annahme wird geprüft.'),
      onSchliessen: schliesse,
    }) : createElement('button', { ref: angebot, type: 'button' }, 'Ansprechen');
  }
  await act(() => ui.root.render(createElement(Dorf)));

  // Weiter gehaltenes A aus dem Einstiegsabschnitt. X öffnet den ersten Ortsdialog.
  await ui.pad([0]);
  await ui.pad([0, 2]);
  await ui.pad([0]);
  await ui.bild();
  assert.match(dialog()?.textContent ?? '', new RegExp(MAGD.name));
  assert.match(name(ui.dokument.activeElement), /^Schließen/);
  assert.deepEqual(angenommen, []);
  await ui.pad([]);
  await ui.taste('Escape');
  assert.equal(dialog(), null);
  assert.equal(name(ui.dokument.activeElement), 'Ansprechen');

  ortNahe = WIRT;
  const weltdruecke: string[] = [];
  ui.fenster.addEventListener('keydown', e => weltdruecke.push((e as KeyboardEvent).code));
  await ui.pad([0, 2]);
  await ui.pad([0]);
  await ui.bild();
  assert.match(dialog()?.textContent ?? '', new RegExp(KERBE.titel));
  assert.equal(name(ui.dokument.activeElement), 'Annehmen');
  assert.deepEqual(angenommen, [], 'A aus dem Öffnungsbild bleibt am echten Auftrag wirkungslos');
  assert.deepEqual(weltdruecke, [], 'A+X beim Ansprechen erreicht den Sprung-Listener nicht');
  await ui.pad([]);

  ui.trenne();
  ui.verbinde(geraet(1), [0]);
  await ui.bild();
  await ui.bild();
  assert.deepEqual(angenommen, [], 'Ein schon gedrücktes A des Ersatzpads ist keine Auftragsannahme.');
  assert.equal(name(ui.dokument.activeElement), 'Annehmen');

  await ui.pad([]);
  await ui.druck(0);
  assert.deepEqual(angenommen, [KERBE.id]);
  assert.match(dialog()?.textContent ?? '', /läuft/);
  assert.match(name(ui.dokument.activeElement), /^Schließen/, 'Fokus nach der Annahme');
  ui.trenne();
  await ui.bild();
  await ui.taste('Enter');
  assert.equal(dialog(), null);
  assert.equal(name(ui.dokument.activeElement), 'Ansprechen');
});

test('Geräteverlust beendet B-Halten, erzeugt keine Rolle und erfasst eine neue A-Flanke.', async t => {
  const ui = await probe(t);
  await ui.pad([1]); // Der Druck ist noch ein möglicher Tipp.
  ui.trenne();
  // Gleicher Steckplatz und gleiche Gerätekennung, noch vor der nächsten Abfrage.
  const ersatz = geraet(ui.erstes.index, ui.erstes.id);
  ersatz.axes[2] = .95;
  ui.verbinde(ersatz, [0]);
  await ui.bild();
  assert.deepEqual(ui.padEreignisse, [], 'Kein B-Tipp, A oder Zielruck aus dem Verbindungswechsel.');

  ersatz.axes[2] = 0;
  await ui.pad([]);
  await ui.druck(0);
  assert.deepEqual(ui.padEreignisse, ['keydown Pad:A', 'keyup Pad:A']);
  ersatz.axes[2] = .95;
  await ui.bild();
  assert.deepEqual(ui.padEreignisse.slice(-2), ['keydown Pad:RS-Rechts', 'keyup Pad:RS-Rechts']);
  ui.padEreignisse.length = 0;

  await ui.pad([1]);
  await ui.bild(350);
  assert.deepEqual(ui.padEreignisse, ['keydown Pad:B:halten']);
  ui.trenne();
  await ui.bild();
  assert.deepEqual(ui.padEreignisse, ['keydown Pad:B:halten', 'keyup Pad:B:halten']);

  ui.verbinde(geraet(2), [1]);
  await ui.bild();
  await ui.pad([]);
  assert.deepEqual(ui.padEreignisse, ['keydown Pad:B:halten', 'keyup Pad:B:halten']);
  await ui.druck(1);
  assert.deepEqual(ui.padEreignisse.slice(-2), ['keydown Pad:B:tippen', 'keyup Pad:B:tippen']);
});

test('Schon vor dem Szenenstart verbundenes Pad reagiert auch ohne zweites Anstecken', async t => {
  const ui = await probe(t, [0]);
  await ui.bild();
  await ui.pad([0, 2]);
  await ui.pad([]);
  assert.deepEqual(ui.padEreignisse, ['keydown Pad:X', 'keyup Pad:X']);
  await ui.druck(0);
  assert.deepEqual(ui.padEreignisse.slice(2), ['keydown Pad:A', 'keyup Pad:A']);
});
