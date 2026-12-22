import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { PAD_KNOEPFE } from '../src/spieler/gamepad.js';
import { Aufwachdialog } from '../src/ui/Aufwachdialog.js';
import { Aufwachwahl, starteAufwachPad } from '../src/ui/aufwachbedienung.js';
import { FundtextEingabe } from '../src/ui/fundtextEingabe.js';
import { OrtsEingabe, ortsFokus } from '../src/ui/ortsEingabe.js';
import { planeRastende, RASTMELDUNG_MS } from '../src/ui/rastmeldung.js';

test('Ein Rast-Erfolg endet separat, ein veralteter Timer löscht keinen neueren Erfolg', () => {
  let zeit = 0, nummer = 0;
  const timer = new Map<number, { ende: number; fn: () => void }>();
  const abgebrochen: (() => void)[] = [];
  const uhr = {
    setTimeout(fn: () => void, dauer: number) {
      timer.set(++nummer, { ende: zeit + dauer, fn });
      return nummer;
    },
    clearTimeout(id: number) {
      const t = timer.get(id);
      if (t) abgebrochen.push(t.fn);
      timer.delete(id);
    },
  };
  function vorlauf(ms: number) {
    zeit += ms;
    for (const [id, t] of timer) if (zeit >= t.ende) {
      timer.delete(id);
      t.fn();
    }
  }
  const warnung = { rast: 'Rast nicht gespeichert.', reise: 'Die Reise konnte nicht gestartet werden.',
    text: 'Am Kartenrand geht es weiter.' };
  const vorher = { ...warnung };
  const erste = Symbol();
  let sichtbar: symbol | null = erste;
  const setze = (update: (x: symbol | null) => symbol | null) => { sichtbar = update(sichtbar); };
  const abbrechen = planeRastende(erste, setze, uhr);
  vorlauf(RASTMELDUNG_MS - 1);
  assert.equal(sichtbar, erste);
  const zweite = Symbol();
  sichtbar = zweite;
  abbrechen();
  planeRastende(zweite, setze, uhr);
  abgebrochen[0]();
  assert.equal(sichtbar, zweite);
  vorlauf(RASTMELDUNG_MS);
  assert.equal(sichtbar, null);
  assert.deepEqual(warnung, vorher);
});

test('Retry und Rückfall teilen eine Sperre. Eine verweigerte Wiederholung bleibt erneut bedienbar', () => {
  const wahl = new Aufwachwahl();
  let erneut = 0, fortsetzen = 0;
  assert.equal(wahl.ausloesen(() => { erneut++; return false; }), false);
  assert.equal(wahl.ausloesen(() => { erneut++; }), true);
  assert.equal(wahl.ausloesen(() => { erneut++; }), false);
  assert.equal(wahl.ausloesen(() => { fortsetzen++; }), false);
  assert.deepEqual([erneut, fortsetzen], [2, 0]);
  wahl.zuruecksetzen();
  assert.equal(wahl.ausloesen(() => { fortsetzen++; }), true);
  assert.deepEqual([erneut, fortsetzen], [2, 1]);
});

test('Die tatsächliche Ansicht hat einen benannten Fehlerdialog, Fokusziel und nativen Rückfall-Link', () => {
  const html = renderToStaticMarkup(createElement(Aufwachdialog, {
    ref: null, meldung: 'Die Reise braucht freien Sitzungsspeicher.',
    warnung: 'Rast nicht gespeichert. Bitte erneut rasten.',
    onErneut() {}, vorFortsetzen() {},
  }));
  assert.match(html, /role="alertdialog".*aria-modal="true".*aria-labelledby=/);
  assert.match(html, /role="alert"[^>]*>Die Reise braucht freien Sitzungsspeicher/);
  assert.match(html, /role="alert"[^>]*>Rast nicht gespeichert/);
  assert.match(html, /data-ort-fokus="anfang"[^>]*>Aufwachen erneut versuchen<\/button>/);
  assert.match(html, /<a [^>]*href="\/"[^>]*>Am letzten gesicherten Ort fortsetzen<\/a>/);
});

test('Kalt gestartetes Pad und Tastatur bedienen beide Ziele vor einem unterliegenden Fundtext', () => {
  const ziel = new EventTarget();
  const fund = new FundtextEingabe();
  const ort = new OrtsEingabe();
  const wahl = new Aufwachwahl();
  const buttons = PAD_KNOEPFE.map(() => ({ pressed: false, value: 0 }));
  const pad = { buttons, mapping: 'standard', connected: true, axes: [0, 0, 0, 0] };
  let nummer = 0;
  let callbacks = new Map<number, FrameRequestCallback>();
  const fenster = {
    requestAnimationFrame(fn: FrameRequestCallback) { callbacks.set(++nummer, fn); return nummer; },
    cancelAnimationFrame(id: number) { callbacks.delete(id); },
  };
  class Tastendruck extends Event {
    readonly code: string;
    readonly repeat = false;
    constructor(art: string, init: KeyboardEventInit) { super(art, init); this.code = init.code ?? ''; }
  }
  const globals = { window: ziel, navigator: { getGamepads: () => [pad] }, KeyboardEvent: Tastendruck,
    requestAnimationFrame: fenster.requestAnimationFrame };
  const vorher = Object.entries(globals).map(([name]) => [name, Object.getOwnPropertyDescriptor(globalThis, name)] as const);
  function bild(...gedrueckt: (typeof PAD_KNOEPFE)[number][]) {
    buttons.forEach((b, i) => { b.pressed = gedrueckt.includes(PAD_KNOEPFE[i]); b.value = Number(b.pressed); });
    const laufen = callbacks;
    callbacks = new Map();
    for (const fn of laufen.values()) fn(nummer);
  }
  const druck = (code: string) => {
    ziel.dispatchEvent(new Tastendruck('keydown', { code, cancelable: true }));
    ziel.dispatchEvent(new Tastendruck('keyup', { code, cancelable: true }));
  };
  let aktiv: unknown;
  const taten: string[] = [];
  const erneut = { disabled: false, hidden: false, tabIndex: 0, dataset: { ortFokus: 'anfang' },
    focus() { aktiv = this; }, click() { wahl.ausloesen(() => { taten.push('erneut'); }); } };
  const weiter = { hidden: false, tabIndex: 0, dataset: {},
    focus() { aktiv = this; }, click() { wahl.ausloesen(() => { taten.push('weiter'); }); } };
  const fokus = ortsFokus(() => [erneut, weiter], () => aktiv);
  try {
    for (const [name, value] of Object.entries(globals)) Object.defineProperty(globalThis, name, { value, configurable: true });
    fund.oeffne('Fund');
    fund.nachSichtbaremBild('Fund', fenster);
    fund.binde(ziel, () => taten.push('Fund geschlossen'), () => false);
    ort.binde(ziel, {
      fundAktiv: () => false, oeffne: () => assert.fail('Ortsangebot'), kannOeffnen: () => false,
      schliesse: () => {}, fokus,
    });
    starteAufwachPad(ziel as unknown as Window);
    fokus.anfang();
    ort.sichtbar(fenster);
    bild('A');
    bild('A');
    bild('A');
    assert.equal(aktiv, erneut);
    assert.deepEqual(taten, [], 'Beim Erscheinen gehaltenes A löst nichts aus');
    bild();
    bild('Start');
    bild();
    bild('Runter');
    assert.equal(aktiv, weiter);
    bild();
    bild('A');
    bild('A');
    bild();
    druck('Tab');
    assert.equal(aktiv, erneut);
    druck('Enter');
    assert.deepEqual(taten, ['weiter']);
    wahl.zuruecksetzen();
    druck('Enter');
    assert.deepEqual(taten, ['weiter', 'erneut']);
  } finally {
    for (const [name, attr] of vorher) {
      if (attr) Object.defineProperty(globalThis, name, attr);
      else Reflect.deleteProperty(globalThis, name);
    }
  }
});
