import assert from 'node:assert/strict';
import test from 'node:test';
import { freieWaffenwahl, neuerKampfdruck, rollrichtung, unterbrichFreieAktion } from '../src/kampf/freieaktionen.js';
import { restlicherRollendruck } from '../src/kampf/rollenvorrang.js';
import { baueKampfwelt } from '../src/kampf/gegnerregister.js';
import { puffere, ruesteAus, simuliere } from '../src/kampf/echtzeit.js';
import { gerolltBeiLandung } from '../src/spieler/bewegung.js';
import { Doppelknopf, starteGamepad, verwerfePadTipp } from '../src/spieler/gamepad.js';

test('Weltangriff → Begegnung → Welt übernimmt die Waffe und bezahlt jede Aktion einmal', () => {
  const welt = baueKampfwelt(0, 0, 0, []);
  const wahl = freieWaffenwahl('klinge', false, 'axt');
  ruesteAus(welt.spielerin, wahl.waffe);
  welt.spielerin.ausdauerFremd = true;
  puffere(welt.spielerin, 'leicht');
  simuliere(welt, .1);
  assert.equal(welt.spielerin.phase, 'vorlauf');
  const rest = welt.spielerin.ausdauer;
  puffere(welt.spielerin, 'schwer');
  unterbrichFreieAktion(welt);

  const kampf = baueKampfwelt(welt.spielerin.x, welt.spielerin.z, welt.spielerin.blick, ['keiler']);
  ruesteAus(kampf.spielerin, wahl.waffe);
  kampf.spielerin.ausdauer = rest;
  kampf.spielerin.ausdauerFremd = true;
  simuliere(kampf, .1);
  assert.equal(kampf.spielerin.phase, 'bereit');
  assert.equal(kampf.spielerin.ausdauer, rest);
  ruesteAus(kampf.spielerin, 'speer');

  const rueckkehr = baueKampfwelt(kampf.spielerin.x, kampf.spielerin.z, kampf.spielerin.blick, []);
  ruesteAus(rueckkehr.spielerin, kampf.spielerin.waffe!);
  assert.deepEqual(freieWaffenwahl(rueckkehr.spielerin.waffe!, false, 'tausch'), { waffe: 'speer', gezogen: true });
});

test('Nach Demontage oder Fokusverlust kann die Tastaturwiederholung keinen Block erneuern', () => {
  const tasten = new Set<string>();
  assert.equal(neuerKampfdruck(tasten, 'KeyU'), true);
  assert.equal(neuerKampfdruck(tasten, 'KeyU'), false);
  tasten.clear();
  assert.equal(neuerKampfdruck(tasten, 'KeyU', true), false);
  assert.deepEqual([...tasten], []);
  assert.equal(neuerKampfdruck(tasten, 'KeyU'), true);
});

test('Ein begonnener Pad-Tipp erreicht den neuen Modus beim Loslassen nicht', () => {
  const b = new Doppelknopf('Pad:B:tippen', 'Pad:B:halten', .3);
  assert.deepEqual(b.schritt(true, 0).runter, []);
  b.verwerfeTipp();
  assert.deepEqual(b.schritt(false, .12), { runter: [], hoch: [] });
  b.schritt(true, .2);
  assert.deepEqual(b.schritt(false, .3), { runter: ['Pad:B:tippen'], hoch: ['Pad:B:tippen'] });
});

test('B halten schaltet weiterhin Sprint und ein Stick nach rechts rollt nach rechts', () => {
  const b = new Doppelknopf('Pad:B:tippen', 'Pad:B:halten', .3);
  b.schritt(true, 0);
  b.verwerfeTipp();
  assert.deepEqual(b.schritt(true, .35).runter, ['Pad:B:halten']);
  b.verwerfeTipp();
  assert.deepEqual(b.schritt(false, .5), { runter: [], hoch: ['Pad:B:halten'] });

  const w = baueKampfwelt(0, 0, 0, ['keiler']);
  puffere(w.spielerin, 'rolle', ...rollrichtung(0, 0, .8));
  simuliere(w, .1);
  assert.equal(w.spielerin.phase, 'rolle');
  assert.ok(w.spielerin.x > 0);
  assert.equal(w.spielerin.z, 0);
});

test('Ein verwendeter Rollendruck entfällt, ein späterer Druck in der Luft bleibt gültig', () => {
  assert.equal(gerolltBeiLandung(1000, 1100), true);
  assert.equal(gerolltBeiLandung(restlicherRollendruck(1000, 1000), 1100), false);
  assert.equal(gerolltBeiLandung(restlicherRollendruck(1080, 1000), 1100), true);
});

test('Das echte Pad-Polling übergibt nach Wechsel nur einen frischen synthetischen Rollendruck', t => {
  const fenster = new EventTarget();
  const tasten = Array.from({ length: 17 }, () => ({ pressed: false, value: 0 }));
  const bilder: FrameRequestCallback[] = [];
  let zeit = 0;
  class TestTaste extends Event {
    readonly code: string;
    constructor(art: string, opt: KeyboardEventInit) {
      super(art);
      this.code = opt.code ?? '';
    }
  }
  const ersatz = {
    window: fenster,
    navigator: { getGamepads: () => [{ id: 'CPU Standardpad', index: 0, connected: true,
      mapping: 'standard', axes: [0, 0, 0, 0], buttons: tasten }] },
    requestAnimationFrame: (cb: FrameRequestCallback) => bilder.push(cb),
    KeyboardEvent: TestTaste,
  };
  for (const [k, wert] of Object.entries(ersatz)) {
    const alt = Object.getOwnPropertyDescriptor(globalThis, k);
    Object.defineProperty(globalThis, k, { configurable: true, value: wert });
    t.after(() => alt ? Object.defineProperty(globalThis, k, alt) : Reflect.deleteProperty(globalThis, k));
  }
  t.mock.method(performance, 'now', () => zeit);
  const codes: string[] = [];
  fenster.addEventListener('keydown', e => codes.push((e as TestTaste).code));
  starteGamepad(() => ({ totzoneLinks: .2, totzoneRechts: .2 }));
  const bild = (ms: number, gedrueckt: boolean) => {
    zeit = ms;
    tasten[1].pressed = gedrueckt;
    const cb = bilder.shift();
    assert.ok(cb);
    cb(zeit);
  };
  bild(10, true);
  verwerfePadTipp('Pad:B:tippen');
  bild(100, false);
  assert.deepEqual(codes, []);
  bild(200, true);
  bild(250, false);
  assert.deepEqual(codes, ['Pad:B:tippen']);
});
