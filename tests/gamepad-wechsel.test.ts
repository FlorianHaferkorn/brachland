import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test, type TestContext } from 'node:test';
import { act, createElement, useLayoutEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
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
      return { shortCircuit: true, url: 'data:text/javascript,export const GEGENSTAENDE = new Map();' };
    }
    return weiter(specifier, kontext);
  },
});
const { Ortsfenster } = await import('../src/ui/Ortsfenster.js').finally(() => inhalte.deregister());
const MAGD = Ort.parse(magdRoh);
const WIRT = Ort.parse(wirtRoh);
const KERBE = Auftrag.parse(kerbeRoh);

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
  get dataset(): Record<string, string> {
    return Object.fromEntries([...this.attribute.entries()].filter(([name]) => name.startsWith('data-'))
      .map(([name, wert]) => [name.slice(5).replace(/-([a-z])/g, (_, buchstabe: string) => buchstabe.toUpperCase()), wert]));
  }
  get hidden() { return this.hasAttribute('hidden'); }
  get disabled() { return this.hasAttribute('disabled'); }
  get tabIndex() { return this.nodeName === 'button' ? 0 : -1; }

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

function geraet(index: number, id = 'Standardpad ' + index) {
  return {
    id, index, connected: true, mapping: 'standard', axes: [0, 0, 0, 0],
    buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })),
  };
}

function knoepfe(pad: ReturnType<typeof geraet>, tasten: number[]) {
  pad.buttons.forEach((b, i) => { b.pressed = tasten.includes(i); b.value = Number(b.pressed); });
}

async function probe(t: TestContext, vorDemLaden?: number[]) {
  const erstes = geraet(0);
  let aktuell: typeof erstes | null = erstes;
  let zeit = 0;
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
  const globals = globalThis as Record<string, unknown>;
  const alt = Object.getOwnPropertyDescriptors(globals);
  const dom = {
    window: fenster, document: dokument, HTMLElement: Knoten, Element: Knoten, KeyboardEvent: TastaturEreignis,
    requestAnimationFrame: fenster.requestAnimationFrame, IS_REACT_ACT_ENVIRONMENT: true,
  };
  Object.assign(globals, dom);
  Object.defineProperty(globals, 'navigator', { configurable: true, value: { getGamepads: () => [aktuell && { ...aktuell }] } });
  t.mock.method(performance, 'now', () => zeit);
  const anker = dokument.body.appendChild(dokument.createElement('div'));
  anker.setAttribute('data-probewurzel', '');
  const root = createRoot(anker as unknown as Element);
  t.after(async () => {
    await act(() => root.unmount());
    for (const key of [...Object.keys(dom), 'navigator']) {
      if (alt[key]) Object.defineProperty(globals, key, alt[key]);
      else delete globals[key];
    }
  });

  // Jede Probe besitzt einen eigenen seitenweiten Poller.
  const pfad = '../src/spieler/gamepad.js?' + encodeURIComponent(t.name);
  const { starteGamepad } = await import(pfad) as typeof import('../src/spieler/gamepad.js');
  const padEreignisse: string[] = [];
  for (const art of ['keydown', 'keyup']) fenster.addEventListener(art, e => {
    const { code } = e as KeyboardEvent;
    if (code.startsWith('Pad:')) padEreignisse.push(art + ' ' + code);
  }, { capture: true });
  const verbindung = (art: string, gamepad: typeof erstes) =>
    fenster.dispatchEvent(Object.assign(new Event(art), { gamepad }));

  if (vorDemLaden) knoepfe(erstes, vorDemLaden);
  starteGamepad(() => ({ totzoneLinks: .15, totzoneRechts: .15 }));
  if (!vorDemLaden) verbindung('gamepadconnected', erstes);
  async function bild(ms = 16) {
    zeit += ms;
    const runde = [...bilder.values()];
    bilder.clear();
    await act(async () => { runde.forEach(cb => cb(zeit)); });
  }
  async function pad(tasten: number[]) {
    assert(aktuell);
    knoepfe(aktuell, tasten);
    await bild();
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
