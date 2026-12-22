import assert from 'node:assert/strict';
import { test } from 'node:test';
import { aktionenVon, tastenVon } from '../src/spieler/eingabe.js';
import { knopfCodes, PAD_KNOEPFE } from '../src/spieler/gamepad.js';
import { FundtextEingabe } from '../src/ui/fundtextEingabe.js';
import { OrtsEingabe, ortsFokus } from '../src/ui/ortsEingabe.js';
import { ReiseEingabe } from '../src/ui/reiseEingabe.js';
import { RegentenEingabe } from '../src/ui/regentenEingabe.js';
import { RegentenPad } from '../src/ui/regentenPad.js';
import { bindeMenueeingabe } from '../src/ui/karte.js';
import { fokussiereSpielfeld, MenueSchalter } from '../src/ui/menueSchalter.js';

const START = [...knopfCodes(PAD_KNOEPFE.map((_, i) => ({ pressed: i === 9, value: 0 })))][0];
const ESCAPE = tastenVon('menue').find(code => !code.startsWith('Pad:'))!;

function bedienung(frei = () => true) {
  const fenster = new EventTarget();
  const schalter = new MenueSchalter();
  const anfragen: boolean[] = [];
  const loesen = schalter.binde(fenster, { frei, setzeOffen: offen => anfragen.push(offen) });
  const sende = (art: 'keydown' | 'keyup', code: string, repeat = false, ctrlKey = false) => {
    const e = Object.assign(new Event(art, { bubbles: true, cancelable: !code.startsWith('Pad:') }),
      { code, key: code === ESCAPE ? 'Escape' : '', repeat, ctrlKey });
    fenster.dispatchEvent(e);
    return e.defaultPrevented;
  };
  return {
    fenster, schalter, anfragen, loesen, sende,
    druck: (code: string, repeat = false, ctrlKey = false) => sende('keydown', code, repeat, ctrlKey),
    los: (code: string) => sende('keyup', code),
  };
}

test('Belegte Taste und Standardpad öffnen und schließen jeweils einmal, auch beim Tastenwechsel', () => {
  assert.deepEqual(tastenVon('menue'), ['Escape', 'Pad:Start']);
  assert.deepEqual(aktionenVon(START), ['menue']);
  for (const [auf, zu] of [[START, ESCAPE], [ESCAPE, START]]) {
    const b = bedienung();
    b.druck(auf);
    assert.deepEqual(b.anfragen, [true]);
    assert.equal(b.schalter.aktiv(), true, 'Öffnungsanfrage sperrt Weltaktionen schon vor dem Commit');
    assert.equal(b.schalter.nachCommit(true), false);
    b.druck(auf, true);
    b.druck(zu);
    b.los(auf);
    b.druck(zu);
    assert.deepEqual(b.anfragen, [true], 'beide Tasten müssen losgelassen werden');
    b.los(zu);
    b.druck(zu);
    assert.deepEqual(b.anfragen, [true, false]);
    assert.equal(b.schalter.nachCommit(false), true);
    assert.equal(b.schalter.aktiv(), false);
    b.druck(zu);
    assert.deepEqual(b.anfragen, [true, false], 'gehaltene Schließtaste öffnet nicht wieder');
    b.los(zu);
    b.druck(auf);
    assert.deepEqual(b.anfragen, [true, false, true]);
  }
});

test('Vor dem Commit wird ein zweiter Druck ignoriert und Pad X gelangt nicht in den Ort', () => {
  const b = bedienung();
  const welt: string[] = [];
  b.fenster.addEventListener('keydown', e => welt.push(`runter:${(e as KeyboardEvent).code}`));
  b.fenster.addEventListener('keyup', e => welt.push(`hoch:${(e as KeyboardEvent).code}`));
  b.druck(START);
  b.druck('Pad:X');
  b.los('Pad:X');
  b.los(START);
  b.druck(ESCAPE);
  b.los(ESCAPE);
  assert.deepEqual(b.anfragen, [true]);
  assert.deepEqual(welt, ['hoch:Pad:X', `hoch:${START}`, `hoch:${ESCAPE}`]);
  b.schalter.nachCommit(true);
  b.druck(START);
  b.druck('Pad:A');
  assert.deepEqual(b.anfragen, [true, false]);
  assert.equal(welt.length, 3, 'Sprung bleibt auch im Schließübergang aus');
  b.schalter.nachCommit(false);
  b.druck('KeyW');
  assert.equal(welt.at(-1), 'runter:KeyW');
});

test('Runde-11-Menü übernimmt Reiter und Bestätigung, der Spielschalter allein schließt', () => {
  const b = bedienung();
  b.druck(START);
  b.los(START);
  b.schalter.nachCommit(true);
  const innen: string[] = [];
  const abhaengen = bindeMenueeingabe(b.fenster, aktionenVon, art => innen.push(art), false);
  b.druck('Pad:RB');
  b.druck('Pad:A');
  b.druck(START);
  assert.deepEqual(innen, ['reiterVor', 'bestaetigen']);
  assert.deepEqual(b.anfragen, [true, false]);
  abhaengen();

  const nurKarte = new EventTarget();
  const ohneSpielschalter: string[] = [];
  bindeMenueeingabe(nurKarte, aktionenVon, art => ohneSpielschalter.push(art));
  nurKarte.dispatchEvent(Object.assign(new Event('keydown'), { code: START, key: '' }));
  assert.deepEqual(ohneSpielschalter, ['schliessen']);
});

function bildfolge() {
  const bilder: FrameRequestCallback[] = [];
  return {
    requestAnimationFrame: (cb: FrameRequestCallback) => bilder.push(cb),
    cancelAnimationFrame: () => {},
    zeige: () => { while (bilder.length) bilder.shift()?.(0); },
  };
}

test('Echter Fundtext erhält Escape und hält den Menüzugang bis zum Loslassen geschlossen', () => {
  const fund = new FundtextEingabe();
  const b = bedienung(() => !fund.istAktiv());
  let geschlossen = 0;
  fund.binde(b.fenster, () => { geschlossen++; fund.verborgen(); });
  fund.oeffne('ein-fund');
  const bilder = bildfolge();
  fund.nachSichtbaremBild('ein-fund', bilder);
  bilder.zeige();

  b.druck(ESCAPE);
  assert.equal(geschlossen, 1);
  b.druck(ESCAPE, true);
  assert.deepEqual(b.anfragen, []);
  b.los(ESCAPE);
  b.druck(ESCAPE);
  assert.deepEqual(b.anfragen, [true]);
});

test('Ortslistener erhält Start für Ortsfenster, Reise und Regentenwahl vor dem Menü', () => {
  for (const name of ['Ort', 'Reise', 'Regentenwahl']) {
    const ort = new OrtsEingabe();
    const reise = new ReiseEingabe();
    const regent = new RegentenEingabe();
    const regentenPad = new RegentenPad(() => ({ a: false, b: false, x: false, andere: false }));
    const b = bedienung(() => !ort.aktiv() && !reise.aktiv() && !regent.aktiv());
    let geschlossen = 0;
    ort.binde(b.fenster, {
      fundAktiv: () => false, kannOeffnen: () => false, oeffne: () => {},
      schliesse: () => {
        if (reise.aktiv()) assert.ok(reise.abbrechen());
        if (regent.aktiv()) { assert.ok(regent.abbrechen()); regentenPad.schliesse(); }
        ort.verborgen();
        geschlossen++;
      },
      fokus: ortsFokus(() => [], () => null),
      regentenPad: {
        runter: (code, bereit) => regentenPad.runter(code, bereit),
        hoch: code => regentenPad.hoch(code),
      },
    });
    if (name === 'Reise') {
      assert.ok(reise.oeffne({ nach: 'fahlmoos', text: 'Am Kartenrand' }, () => ort.beginne()));
    } else if (name === 'Regentenwahl') {
      assert.ok(regent.oeffne('flussvater', () => ort.beginne()));
      regentenPad.oeffne();
    } else {
      assert.ok(ort.beginne());
    }
    const bilder = bildfolge();
    ort.sichtbar(bilder, () => regentenPad.sichtbar());
    bilder.zeige();

    b.druck(START);
    b.druck(START);
    assert.equal(geschlossen, 1, name);
    assert.equal(reise.aktiv() || regent.aktiv() || ort.aktiv(), false, name);
    assert.deepEqual(b.anfragen, []);
    b.los(START);
    b.druck(START);
    assert.deepEqual(b.anfragen, [true]);
  }
});

test('Aufwachen, Editor, Laden und Kampf behalten ihre Eingaben. Browserkombinationen laufen weiter.', () => {
  let blockiert = true;
  const b = bedienung(() => !blockiert);
  let weiter = 0;
  b.fenster.addEventListener('keydown', () => { weiter++; });
  for (const sperre of ['Aufwachen', 'Editor', 'Laden', 'Kampf']) {
    assert.equal(b.druck(ESCAPE), false, sperre);
    b.los(ESCAPE);
  }
  blockiert = false;
  assert.equal(b.druck(ESCAPE, false, true), false);
  b.los(ESCAPE);
  assert.equal(weiter, 5);
  assert.deepEqual(b.anfragen, []);
  b.loesen();
  b.druck(ESCAPE);
  assert.equal(weiter, 6);
});

test('Nach Schließen per UI geht der freie Fokus ins Spielfeld. Neue Dialoge behalten ihren Fokus.', () => {
  const b = bedienung();
  const setze = (offen: boolean) => b.anfragen.push(offen);
  b.schalter.anfordern(true, setze);
  b.druck(START);
  assert.deepEqual(b.anfragen, [true], 'HUD-Klick und Start fordern nur einmal an');
  assert.equal(b.schalter.nachCommit(true), false);
  b.los(START);
  b.schalter.anfordern(false, setze);
  b.schalter.anfordern(false, setze);
  assert.deepEqual(b.anfragen, [true, false], 'Bestätigung löst nur eine Rückkehr aus');
  assert.equal(b.schalter.nachCommit(false), true);
  const body = {} as HTMLElement;
  const dokument = { body, activeElement: body as Element };
  let fokus = 0;
  const spielfeld = { isConnected: true, focus: (optionen?: FocusOptions) => {
    assert.equal(optionen?.preventScroll, true);
    fokus++;
  } };
  fokussiereSpielfeld(dokument, spielfeld);
  assert.equal(fokus, 1);
  fokussiereSpielfeld(dokument, { ...spielfeld, isConnected: false });
  dokument.activeElement = {} as Element;
  fokussiereSpielfeld(dokument, spielfeld);
  assert.equal(fokus, 1);
  const bewegung: string[] = [];
  b.fenster.addEventListener('keydown', e => bewegung.push(...aktionenVon((e as KeyboardEvent).code)));
  b.druck('KeyW');
  b.druck('Space');
  assert.ok(bewegung.includes('vor') && bewegung.includes('springen'));
});

test('Start gewinnt im selben Standardpad-Bild gegen A und Angriffs-RB. A allein bleibt Spieleingabe.', () => {
  const b = bedienung();
  const welt: string[] = [];
  b.fenster.addEventListener('keydown', e => welt.push((e as KeyboardEvent).code));
  const pad = {
    connected: true, mapping: 'standard', buttons: PAD_KNOEPFE.map(() => ({ pressed: false, value: 0 })),
  };
  const vorher = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { getGamepads: () => [pad] } });
  try {
    // Der echte Poller übernimmt die Reihenfolge der Knopfindizes aus knopfCodes.
    const bild = (...nummern: number[]) => {
      pad.buttons.forEach((knopf, i) => { knopf.pressed = nummern.includes(i); });
      for (const code of knopfCodes(pad.buttons)) b.druck(code);
    };
    bild(0); // A allein springt.
    assert.deepEqual(welt, ['Pad:A']);
    b.los('Pad:A');
    bild(0, 5, 9); // A und RB werden vor Start gemeldet.
    assert.deepEqual(b.anfragen, [true]);
    assert.deepEqual(welt, ['Pad:A']);
    b.schalter.nachCommit(true);
    b.los(START);
    const menue: string[] = [];
    const entferne = bindeMenueeingabe(b.fenster, aktionenVon, art => menue.push(art), false);
    bild(0, 5, 9); // Derselbe Akkord beim Schließen darf nichts bestätigen.
    assert.deepEqual(b.anfragen, [true, false]);
    assert.deepEqual(menue, []);
    entferne();
  } finally {
    if (vorher) Object.defineProperty(globalThis, 'navigator', vorher);
    else Reflect.deleteProperty(globalThis, 'navigator');
  }
});
