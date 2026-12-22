import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test, type TestContext } from 'node:test';
import { act, createElement, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { padAchsen } from '../src/spieler/gamepad.js';
import { STANDARD_HELD, type HeldWahl } from '../src/spieler/held.js';

// Der echte Editor rendert seine HTML-Bedienung. Für die isolierte Vorschau ist kein WebGL nötig.
const grafik = registerHooks({
  resolve(specifier, kontext, weiter) {
    const quelle = specifier === '@react-three/fiber'
      ? 'export const Canvas = () => null; export function useFrame(){throw Error("Vorschau nicht erwartet");}'
      : specifier === '@react-three/drei' ? 'export function useGLTF(){throw Error("Kein Renderlauf");}' : undefined;
    if (quelle) return { url: 'data:text/javascript,' + encodeURIComponent(quelle), shortCircuit: true };
    return weiter(specifier, kontext);
  },
});
const { HeldEditor } = await import('../src/ui/HeldEditor.js').finally(() => grafik.deregister());

interface Dokument {
  nodeType: number;
  activeElement: Knoten;
  body: Knoten;
  defaultView: EventTarget;
  createElement: (tag: string) => Knoten;
  createTextNode: (text: string) => Knoten;
}

class Knoten extends EventTarget {
  readonly namespaceURI = 'http://www.w3.org/1999/xhtml';
  readonly style: Partial<CSSStyleDeclaration> = {};
  readonly attribute = new Map<string, string>();
  readonly childNodes: Knoten[] = [];
  parentNode: Knoten | null = null;
  nodeValue: string | null = null;
  value = '';

  constructor(readonly nodeName: string, readonly ownerDocument: Dokument, readonly nodeType = 1) { super(); }
  get type() { return this.getAttribute('type') ?? 'text'; }
  set type(wert: string) { this.setAttribute('type', wert); }
  get tagName() { return this.nodeName.toUpperCase(); }
  get localName() { return this.nodeName; }
  get parentElement() { return this.parentNode; }
  get children(): Knoten[] { return this.childNodes.filter(k => k.nodeType === 1); }
  get childElementCount() { return this.children.length; }
  get firstChild() { return this.childNodes[0] ?? null; }
  get isConnected(): boolean { return this === this.ownerDocument.body || !!this.parentNode?.isConnected; }
  get textContent(): string { return this.nodeValue ?? this.childNodes.map(k => k.textContent).join(''); }
  set textContent(text: string) {
    for (const kind of [...this.childNodes]) this.removeChild(kind);
    if (text) this.appendChild(this.ownerDocument.createTextNode(text));
  }
  setAttribute(name: string, wert: string) { this.attribute.set(name, String(wert)); }
  getAttribute(name: string) { return this.attribute.get(name) ?? null; }
  hasAttribute(name: string) { return this.attribute.has(name); }
  removeAttribute(name: string) { this.attribute.delete(name); }
  appendChild(kind: Knoten) { return this.insertBefore(kind, null); }
  insertBefore(kind: Knoten, vor: Knoten | null) {
    kind.parentNode?.removeChild(kind);
    this.childNodes.splice(vor ? this.childNodes.indexOf(vor) : this.childNodes.length, 0, kind);
    kind.parentNode = this;
    return kind;
  }
  removeChild(kind: Knoten) {
    this.childNodes.splice(this.childNodes.indexOf(kind), 1);
    kind.parentNode = null;
    if (kind.contains(this.ownerDocument.activeElement)) this.ownerDocument.activeElement = this.ownerDocument.body;
    return kind;
  }
  contains(kind: unknown): boolean { return this === kind || this.childNodes.some(k => k.contains(kind)); }

  matches(suche: string): boolean {
    if (this.nodeType !== 1) return false;
    return suche.split(',').some(teil => {
      const selector = teil.trim();
      const tag = /^\w+/.exec(selector)?.[0];
      if ((tag && this.nodeName !== tag) || (selector.endsWith(':not(:disabled)') && this.hasAttribute('disabled'))) return false;
      return [...selector.matchAll(/\[([\w-]+)(?:="([^"]*)")?\]/g)].every(([, attribut, wert]) =>
        this.hasAttribute(attribut) && (wert === undefined || this.getAttribute(attribut) === wert));
    });
  }
  closest(suche: string): Knoten | null {
    return this.matches(suche) ? this : this.parentNode?.closest(suche) ?? null;
  }
  querySelectorAll(suche: string): Knoten[] {
    return this.children.flatMap(k => [...(k.matches(suche) ? [k] : []), ...k.querySelectorAll(suche)]);
  }
  querySelector(suche: string) { return this.querySelectorAll(suche)[0] ?? null; }
  focus() { this.ownerDocument.activeElement = this; }
  click() {
    if (this.hasAttribute('disabled')) return;
    const event = Object.assign(new Event('click', { bubbles: true, cancelable: true }), { button: 0 });
    Object.defineProperty(event, 'target', { value: this });
    this.closest('[data-probewurzel]')?.dispatchEvent(event);
  }
}

function name(knopf: Knoten) {
  return knopf.getAttribute('aria-label') ?? (knopf.nodeName === 'button'
    ? knopf.firstChild?.textContent ?? knopf.textContent : knopf.nodeName);
}

class TastaturEreignis extends Event {
  readonly code: string;
  readonly key: string;
  readonly repeat: boolean;
  readonly shiftKey: boolean;
  constructor(art: string, opt: KeyboardEventInit) {
    super(art, opt);
    this.code = opt.code ?? '';
    this.key = opt.key ?? '';
    this.repeat = opt.repeat ?? false;
    this.shiftKey = opt.shiftKey ?? false;
  }
}

async function probe(t: TestContext, vorverbunden: boolean) {
  let nummer = 0;
  const bilder = new Map<number, FrameRequestCallback>();
  const fenster = Object.assign(new EventTarget(), {
    HTMLIFrameElement: class {},
    requestAnimationFrame: (cb: FrameRequestCallback) => { bilder.set(++nummer, cb); return nummer; },
    cancelAnimationFrame: (id: number) => bilder.delete(id),
  });
  const dokument = Object.assign(new EventTarget(), {
    nodeType: 9, defaultView: fenster,
    createElement: (tag: string): Knoten => new Knoten(tag, dokument),
    createTextNode: (text: string): Knoten => Object.assign(new Knoten('#text', dokument, 3), { nodeValue: text }),
  }) as unknown as EventTarget & Dokument;
  dokument.body = dokument.activeElement = dokument.createElement('body');
  Object.assign(fenster, { document: dokument });
  const spielfeld = dokument.body.appendChild(dokument.createElement('main'));
  spielfeld.setAttribute('aria-label', 'Spielfeld');
  const anker = spielfeld.appendChild(dokument.createElement('div'));
  anker.setAttribute('data-probewurzel', '');
  const pad = {
    connected: true, mapping: 'standard', axes: [0, 0, 0, 0],
    buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })),
  };
  const globals = globalThis as Record<string, unknown>;
  const alt = Object.getOwnPropertyDescriptors(globals);
  const dom = {
    window: fenster, document: dokument, HTMLElement: Knoten, Element: Knoten,
    location: new URL('http://localhost/'),
    KeyboardEvent: TastaturEreignis, IS_REACT_ACT_ENVIRONMENT: true,
    requestAnimationFrame: fenster.requestAnimationFrame, cancelAnimationFrame: fenster.cancelAnimationFrame,
  };
  Object.assign(globals, dom);
  Object.defineProperty(globals, 'navigator', { configurable: true, value: { getGamepads: () => vorverbunden ? [pad] : [] } });
  const root = createRoot(anker as unknown as Element);
  t.after(async () => {
    await act(() => root.unmount());
    for (const key of [...Object.keys(dom), 'navigator']) {
      if (alt[key]) Object.defineProperty(globals, key, alt[key]);
      else delete globals[key];
    }
  });

  async function bild() {
    const runde = [...bilder.values()];
    bilder.clear();
    await act(async () => { runde.forEach((cb, i) => cb(i)); });
  }
  const setze = (tasten: number[]) => {
    pad.buttons.forEach((k, i) => { k.pressed = tasten.includes(i); k.value = Number(k.pressed); });
  };
  const wahlen: HeldWahl[] = [];
  return {
    wahlen, bild, setze, spielfeld,
    aktiv: () => dokument.activeElement,
    weltEingaben: () => {
      const codes: string[] = [];
      fenster.addEventListener('keydown', e => codes.push((e as TastaturEreignis).code));
      return codes;
    },
    oeffne: (start: HeldWahl | null = null) => act(() => root.render(createElement(StrictMode, null, createElement(HeldEditor, {
      start,
      onFertig: w => { wahlen.push(w); root.render(null); },
      onGalerie: () => assert.fail('Ein Pad-Einstieg darf die Galerie nicht öffnen.'),
    })))),
    taste: async (code: string, opt: KeyboardEventInit = {}) => {
      const event = new TastaturEreignis('keydown', { code, key: code, cancelable: true, ...opt });
      await act(async () => { fenster.dispatchEvent(event); });
      return event;
    },
    pad: async (tasten: number[], anzahl = 1) => {
      setze(tasten);
      for (let i = 0; i < anzahl; i++) await bild();
    },
  };
}

test('Vorverbundenes Pad ohne neues Verbindungsereignis wählt und startet eine Figur.', async t => {
  const ui = await probe(t, true);
  const A = 0, HOCH = 12, RUNTER = 13, RECHTS = 15;
  const druck = async (taste: number) => { await ui.pad([taste]); await ui.pad([]); };
  async function waehle(text: string) {
    for (let i = 0; i < 30 && name(ui.aktiv()) !== text; i++) await druck(RUNTER);
    assert.equal(name(ui.aktiv()), text);
  }

  ui.setze([A]);
  await ui.oeffne(null);
  const weltEingaben = ui.weltEingaben();
  await ui.pad([A], 4);
  assert.equal(padAchsen().verbunden, true, 'Der echte Poller läuft ohne ein zweites Einstecken.');
  assert.equal(name(ui.aktiv()), 'weiblich');
  assert.equal(ui.aktiv().getAttribute('aria-pressed'), 'true');
  await ui.pad([]);
  await ui.pad([A, RECHTS]);
  assert.equal(name(ui.aktiv()), 'männlich');
  assert.equal(ui.aktiv().getAttribute('aria-pressed'), 'false', 'A plus Richtung ändert nur den Fokus.');
  await ui.pad([]);
  await druck(A);
  assert.equal(ui.aktiv().getAttribute('aria-pressed'), 'true');

  await waehle('Landvolk');
  await druck(A);
  await waehle('kahl');
  await druck(A);
  await waehle('Haut');
  assert.equal(Number(ui.aktiv().value), 0.4);
  await druck(RECHTS);
  await druck(RECHTS);
  assert.equal(name(ui.aktiv()), 'Haut');
  assert.equal(Number(ui.aktiv().value), 0.42);
  await waehle('Aufbrechen');
  await ui.pad([A], 8);
  assert.deepEqual(ui.wahlen, [{
    ...STANDARD_HELD, name: 'Wanderer', geschlecht: 'm', koerper: 'm', haut: 0.42, haar: 'Kahl', kleid: 'bauer',
  }]);
  assert(ui.aktiv() === ui.spielfeld, 'Fokus zurück auf dem Spielfeld');
  assert.deepEqual(weltEingaben, [], 'Aufbrechen löst in der Welt keinen Sprung aus.');
  await ui.pad([]);

  // A wird noch vor dem ersten Pollbild im neu montierten Dialog losgelassen.
  ui.setze([A]);
  await ui.oeffne(ui.wahlen[0]);
  assert.equal(name(ui.aktiv()), 'männlich');
  ui.setze([]);
  await ui.bild();
  await druck(HOCH);
  assert.equal(name(ui.aktiv()), 'weiblich');
  await druck(A);
  assert.equal(ui.aktiv().getAttribute('aria-pressed'), 'true', 'Die erste neue A-Flanke ist sofort wieder wirksam.');
});

test('Name und Haut bleiben per Tastatur fokussierbar, Texteingabe bleibt nativ.', async t => {
  const ui = await probe(t, false);
  await ui.oeffne(null);
  assert.equal(name(ui.aktiv()), 'weiblich');
  await ui.taste('Tab', { shiftKey: true });
  assert.equal(name(ui.aktiv()), 'Name');
  const leer = await ui.taste('Space');
  assert.equal(leer.defaultPrevented, false, 'Leerzeichen im Namen bleibt eine native Eingabe.');
  await ui.taste('Tab', { shiftKey: true });
  assert.equal(name(ui.aktiv()), 'Galerie: Figur mit Waffen ansehen');
  await ui.taste('Tab', { shiftKey: true });
  assert.equal(name(ui.aktiv()), 'Aufbrechen');
  await ui.taste('Tab', { shiftKey: true });
  assert.equal(name(ui.aktiv()), 'Haut');
  const pfeil = await ui.taste('ArrowRight');
  assert.equal(pfeil.defaultPrevented, false, 'Die Pfeiltaste bleibt an der nativen Hautskala.');
});
