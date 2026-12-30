/** Standard-Gamepad, Bildschritte und minimales DOM für die Eingabetests ohne Browser. */
import assert from 'node:assert/strict';
import type { TestContext } from 'node:test';
import { act } from 'react';
import { createRoot } from 'react-dom/client';

interface Dokument {
  nodeType: number;
  activeElement: Knoten;
  body: Knoten;
  defaultView: EventTarget;
  createElement: (tag: string) => Knoten;
  createTextNode: (text: string) => Knoten;
}

export class Knoten extends EventTarget {
  readonly namespaceURI = 'http://www.w3.org/1999/xhtml';
  readonly style: Partial<CSSStyleDeclaration> = {};
  readonly attribute = new Map<string, string>();
  readonly childNodes: Knoten[] = [];
  parentNode: Knoten | null = null;
  nodeValue: string | null = null;
  get dataset(): Record<string, string> {
    return Object.fromEntries([...this.attribute.entries()].filter(([name]) => name.startsWith('data-'))
      .map(([name, wert]) => [name.slice(5).replace(/-([a-z])/g, (_, buchstabe: string) => buchstabe.toUpperCase()), wert]));
  }
  get hidden() { return this.hasAttribute('hidden'); }
  get disabled() { return this.hasAttribute('disabled'); }
  get tabIndex() { return Number(this.getAttribute('tabindex') ?? (['button', 'a', 'summary'].includes(this.nodeName) ? 0 : -1)); }

  constructor(readonly nodeName: string, readonly ownerDocument: Dokument, readonly nodeType = 1) { super(); }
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

export function name(knopf: Knoten) {
  return knopf.getAttribute('aria-label') ?? (knopf.nodeName === 'button'
    ? knopf.firstChild?.textContent ?? knopf.textContent : knopf.nodeName);
}

class TastaturEreignis extends Event {
  readonly code: string;
  readonly key: string;
  readonly repeat: boolean;
  readonly shiftKey: boolean;
  gestoppt = false;
  override stopImmediatePropagation() {
    this.gestoppt = true;
    super.stopImmediatePropagation();
  }
  constructor(art: string, opt: KeyboardEventInit) {
    super(art, opt);
    this.code = opt.code ?? '';
    this.key = opt.key ?? '';
    this.repeat = opt.repeat ?? false;
    this.shiftKey = opt.shiftKey ?? false;
  }
}

/** Node ruft Listener am Ziel in Anmeldereihenfolge. Am Browserfenster kommt auch ein
 * später geöffnetes Menü in der Erfassungsphase vor den Spielaktionen. */
class Fenster extends EventTarget {
  private readonly erfassung = new EventTarget();
  override addEventListener(art: string, fn: EventListenerOrEventListenerObject | null, opt?: boolean | AddEventListenerOptions) {
    if (art.startsWith('key') && (opt === true || (opt && opt.capture))) this.erfassung.addEventListener(art, fn);
    else super.addEventListener(art, fn, opt);
  }
  override removeEventListener(art: string, fn: EventListenerOrEventListenerObject | null, opt?: boolean | EventListenerOptions) {
    if (art.startsWith('key') && (opt === true || (opt && opt.capture))) this.erfassung.removeEventListener(art, fn);
    else super.removeEventListener(art, fn, opt);
  }
  override dispatchEvent(e: Event) {
    if (e instanceof TastaturEreignis) {
      this.erfassung.dispatchEvent(e);
      if (e.gestoppt) return !e.defaultPrevented;
    }
    return super.dispatchEvent(e);
  }
}

export function geraet(index: number, id = 'Standardpad ' + index) {
  return {
    id, index, connected: true, mapping: 'standard', axes: [0, 0, 0, 0],
    buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })),
  };
}

function knoepfe(pad: ReturnType<typeof geraet>, tasten: number[]) {
  pad.buttons.forEach((b, i) => { b.pressed = tasten.includes(i); b.value = Number(b.pressed); });
}

export async function probe(t: TestContext, vorDemLaden?: number[], seitenPad = false) {
  const erstes = geraet(0);
  let aktuell: typeof erstes | null = erstes;
  let zeit = 0;
  let nummer = 0;
  const bilder = new Map<number, FrameRequestCallback>();
  // Auch Bibliotheken, die über window.navigator lesen, sehen dasselbe Testgerät.
  const navigator = { maxTouchPoints: 0, getGamepads: () => [aktuell && { ...aktuell }] };
  const fenster = Object.assign(new Fenster(), {
    navigator, HTMLIFrameElement: class {},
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
  const globals = globalThis as Record<string, unknown>;
  const alt = Object.getOwnPropertyDescriptors(globals);
  const dom = {
    window: fenster, document: dokument, HTMLInputElement: class {}, HTMLElement: Knoten, Element: Knoten, KeyboardEvent: TastaturEreignis,
    requestAnimationFrame: fenster.requestAnimationFrame, cancelAnimationFrame: fenster.cancelAnimationFrame, IS_REACT_ACT_ENVIRONMENT: true,
  };
  Object.assign(globals, dom);
  Object.defineProperty(globals, 'navigator', { configurable: true, value: navigator });
  t.mock.method(performance, 'now', () => zeit);
  const anker = dokument.body.appendChild(dokument.createElement('div'));
  anker.setAttribute('data-probewurzel', '');
  const root = createRoot(anker as unknown as Element);
  t.after(async () => {
    try {
      await act(() => root.unmount());
    } finally {
      for (const key of [...Object.keys(dom), 'navigator']) {
        if (alt[key]) Object.defineProperty(globals, key, alt[key]);
        else delete globals[key];
      }
    }
  });

  // Bei Tests der echten Steuerung teilen sich Spiel und Probe den Poller.
  const pfad = '../src/spieler/gamepad.js' + (seitenPad ? '' : '?' + encodeURIComponent(t.name));
  const { starteGamepad } = await import(pfad) as typeof import('../src/spieler/gamepad.js');
  const padEreignisse: string[] = [];
  for (const art of ['keydown', 'keyup']) fenster.addEventListener(art, e => {
    const { code } = e as KeyboardEvent;
    if (code.startsWith('Pad:')) padEreignisse.push(art + ' ' + code);
  }, { capture: true });
  const verbindung = (art: string, gamepad: typeof erstes) =>
    fenster.dispatchEvent(Object.assign(new Event(art), { gamepad }));

  if (vorDemLaden) knoepfe(erstes, vorDemLaden);
  if (!seitenPad) starteGamepad(() => ({ totzoneLinks: .15, totzoneRechts: .15 }));
  if (!vorDemLaden) verbindung('gamepadconnected', erstes);
  async function bild(ms = 16) {
    zeit += ms;
    const runde = [...bilder.values()];
    bilder.clear();
    await act(async () => { runde.forEach(cb => cb(zeit)); });
  }
  async function pad(tasten: number[], ms = 16) {
    assert(aktuell);
    knoepfe(aktuell, tasten);
    await bild(ms);
  }
  return {
    fenster, root, anker, dokument, padEreignisse, erstes, bild, pad,
    druck: async (taste: number) => { await pad([taste]); await pad([]); },
    trenne: () => {
      const weg = aktuell;
      assert(weg);
      aktuell = null;
      verbindung('gamepaddisconnected', weg);
    },
    verbinde: (neu: typeof erstes, tasten: number[]) => {
      aktuell = neu;
      knoepfe(neu, tasten);
      verbindung('gamepadconnected', neu);
    },
    taste: async (code: string) => {
      await act(async () => {
        for (const art of ['keydown', 'keyup']) {
          fenster.dispatchEvent(new TastaturEreignis(art, { code, key: code, cancelable: true }));
        }
      });
    },
  };
}
