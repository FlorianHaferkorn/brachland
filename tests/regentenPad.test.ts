import assert from 'node:assert/strict';
import { PAD_KNOEPFE, starteGamepad } from '../src/spieler/gamepad.js';
import { OrtsEingabe, ortsFokus } from '../src/ui/ortsEingabe.js';
import { RegentenPad } from '../src/ui/regentenPad.js';

const ziel = new EventTarget();
const ort = new OrtsEingabe();
const regentenPad = new RegentenPad();
const weiter: string[] = [];
const taten: string[] = [];
const buttons = PAD_KNOEPFE.map(() => ({ pressed: false, value: 0 }));
const pad = { buttons, mapping: 'standard', connected: true, axes: [0, 0, 0, 0] };
let zeit = 0, nummer = 0;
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
const attrs = { window: ziel, navigator: { getGamepads: () => [pad] }, KeyboardEvent: Tastendruck,
  requestAnimationFrame: fenster.requestAnimationFrame, performance: { now: () => zeit } };
const vorher = Object.entries(attrs).map(([name]) => [name, Object.getOwnPropertyDescriptor(globalThis, name)] as const);

function bild(gedrueckt: readonly (typeof PAD_KNOEPFE)[number][], dauer = 16) {
  zeit += dauer;
  buttons.forEach((b, i) => { b.pressed = gedrueckt.includes(PAD_KNOEPFE[i]); b.value = Number(b.pressed); });
  const laeufe = callbacks;
  callbacks = new Map();
  for (const fn of laeufe.values()) fn(zeit);
}

let regent = true;
let aktiv: unknown;
const schliessen = () => {
  taten.push('Abbrechen');
  regentenPad.schliesse();
  ort.verborgen();
};
const knopf = (name: string, click: () => void, erster = false) => ({
  name, disabled: false, hidden: false, tabIndex: 0, dataset: erster ? { ortFokus: 'anfang' } : {},
  click, focus() { aktiv = this; },
});
const stellen = knopf('Stellen', () => {
  taten.push('Stellen');
  regentenPad.schliesse();
  ort.verborgen();
});
const reinigen = knopf('Reinigen', () => {
  taten.push('Reinigen');
  regentenPad.schliesse();
  ort.verborgen();
});
const abbrechen = knopf('Abbrechen', schliessen, true);
const fokus = ortsFokus(() => [stellen, reinigen, abbrechen], () => aktiv);
ort.binde(ziel, {
  fundAktiv: () => false, kannOeffnen: () => true, schliesse: schliessen, fokus,
  regentenPad: {
    runter: (code, bereit) => regentenPad.runter(code, bereit, () => regent),
    hoch: code => regentenPad.hoch(code),
  },
  oeffne: () => {
    if (!regent) { taten.push('Ort ansprechen'); return; }
    if (!ort.beginne()) return;
    taten.push('Öffnen');
    regentenPad.oeffne();
    fokus.anfang();
    ort.sichtbar(fenster, () => regentenPad.sichtbar());
  },
});
ziel.addEventListener('keydown', e => weiter.push((e as KeyboardEvent).code));
const druck = (taste: (typeof PAD_KNOEPFE)[number]) => { bild([taste]); bild([]); };
const taste = (code: string) => {
  ziel.dispatchEvent(new Tastendruck('keydown', { code, cancelable: true }));
  ziel.dispatchEvent(new Tastendruck('keyup', { code, cancelable: true }));
};

try {
  for (const [name, value] of Object.entries(attrs)) Object.defineProperty(globalThis, name, { value, configurable: true });
  starteGamepad(() => ({ totzoneLinks: 0.1, totzoneRechts: 0.1 }));
  ziel.dispatchEvent(new Event('gamepadconnected'));

  // B war schon vor dem Dialog gedrückt. Sein Loslassen ist weder Abbruch noch Rolle.
  bild(['B']);
  bild(['B', 'X']);
  bild(['B']);
  bild(['B']);
  bild([]);
  assert.deepEqual(taten, ['Öffnen']);
  assert.deepEqual(weiter, []);
  assert.equal(aktiv, abbrechen);
  druck('B');
  assert.deepEqual(taten, ['Öffnen', 'Abbrechen']);
  assert.deepEqual(weiter, []);

  // A wird im echten Poller vor dem Steuerkreuz gemeldet. Die rohe Gleichzeitigkeit
  // darf den zuvor fokussierten Knopf nicht bestätigen. Auch ein gehaltenes X sperrt A.
  bild(['X', 'A']);
  bild(['X']);
  bild(['X']);
  bild(['X', 'A']);
  bild([]);
  assert.equal(aktiv, abbrechen);
  bild(['Runter', 'Rechts']);
  bild([]);
  assert.equal(aktiv, stellen, 'Ein diagonales Steuerkreuz bewegt den Fokus nur einmal');
  bild(['A', 'Runter']);
  assert.equal(aktiv, reinigen);
  bild(['A']);
  assert.deepEqual(taten, ['Öffnen', 'Abbrechen', 'Öffnen']);
  bild([]);
  druck('A');
  assert.deepEqual(taten, ['Öffnen', 'Abbrechen', 'Öffnen', 'Reinigen']);

  // Abbruch über Start bei noch gehaltenem B. Das verspätete B rollt nach Schließen nicht.
  druck('X');
  bild([]);
  bild(['B']);
  bild(['B', 'Start']);
  bild([]);
  assert.deepEqual(taten.slice(-2), ['Öffnen', 'Abbrechen']);
  assert.deepEqual(weiter, []);
  druck('B');
  assert.deepEqual(weiter, ['Pad:B:tippen'], 'Eine neue B-Geste funktioniert in der Welt normal');

  // Auch das Ende der B-Halteaktion räumt die Sperre auf.
  bild(['B']);
  bild(['B', 'X']);
  bild(['B'], 350);
  bild(['B']);
  bild([]);
  assert.equal(taten.at(-1), 'Öffnen');
  druck('B');
  assert.equal(taten.at(-1), 'Abbrechen');
  assert.deepEqual(weiter, ['Pad:B:tippen']);

  // Der Poller meldet B-los vor dem frischen A desselben Bildes. A springt danach nicht.
  druck('X');
  bild([]);
  bild(['B']);
  bild(['A']);
  bild([]);
  assert.deepEqual(taten.slice(-2), ['Öffnen', 'Abbrechen']);
  assert.deepEqual(weiter, ['Pad:B:tippen']);

  // Tastaturwahl und Ansprache anderer Orte behalten ihren bisherigen Weg.
  taste('KeyF');
  bild([]);
  bild([]);
  taste('Tab');
  taste('Enter');
  assert.deepEqual(taten.slice(-2), ['Öffnen', 'Stellen']);
  regent = false;
  druck('X');
  taste('KeyF');
  assert.deepEqual(taten.slice(-2), ['Ort ansprechen', 'Ort ansprechen']);
  const davor = weiter.length;
  bild(['X', 'A']);
  bild([]);
  assert.equal(weiter.length, davor, 'Auch der normale Ort gewinnt den Akkord gegen Springen');
  assert.equal(taten.at(-1), 'Ort ansprechen');
  druck('A');
  assert.equal(weiter.at(-1), 'Pad:A', 'A allein bleibt beim normalen Ort ein Sprung');

  // Selbst eine gesperrte Gamepad-API darf die native Tastaturwahl nicht blockieren.
  const standardPad = Object.getOwnPropertyDescriptor(globalThis, 'navigator')!;
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: {
    getGamepads() { throw new Error('Zugriff gesperrt'); },
  } });
  regent = true;
  taste('KeyF');
  assert.equal(taten.at(-1), 'Öffnen');
  Object.defineProperty(globalThis, 'navigator', standardPad);
  bild([]);
  bild([]);
  taste('Escape');
  assert.equal(taten.at(-1), 'Abbrechen');
} finally {
  for (const [name, attr] of vorher) {
    if (attr) Object.defineProperty(globalThis, name, attr);
    else Reflect.deleteProperty(globalThis, name);
  }
}
console.log('Regentenpad: echter Poller mit simuliertem Standardcontroller, passende Tastenkanten und unveränderte Ortsansprache');
