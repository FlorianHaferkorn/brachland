import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { test, type TestContext } from 'node:test';
import { act, createElement, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import type { KampfEnde, KampfProps } from '../src/ui/BattleScreen.js';
import { starteGamepad } from '../src/spieler/gamepad.js';
import { fangeWehrtier, fuehreWehrkampf, liesKampfbild, wehrteam } from '../tools/mess/wehrkampf.mjs';

const hook = registerHooks({
  load(url, kontext, weiter) {
    // Die CPU-Probe lädt dieselben Inhalte wie Vite und braucht kein Bühnenbild.
    if (url.endsWith('/src/ui/Kampfbuehne.tsx')) {
      return { format: 'module', source: 'export function Kampfbuehne(){throw Error("Unerwartete Bühne");}', shortCircuit: true };
    }
    const modul = weiter(url, kontext);
    if (!url.endsWith('/src/data/inhalte.ts')) return modul;
    const quelle = typeof modul.source === 'string' ? modul.source : new TextDecoder().decode(modul.source ?? undefined);
    const source = quelle.replace(/import\.meta\.glob\((['"])([^'"]+)\/\*\.json\1,\s*\{[^}]+\}\)/g,
      (_: string, _quote: string, pfad: string) => {
        const ordner = new URL(pfad + '/', url);
        const namen = readdirSync(ordner).filter(name => name.endsWith('.json')).sort();
        return JSON.stringify(Object.fromEntries(namen.map(name =>
          [pfad + '/' + name, JSON.parse(readFileSync(new URL(name, ordner), 'utf8'))])));
      });
    return { ...modul, source };
  },
});
const [{ Kampfbildschirm }, { baueKaempfer, baueRegent }] = await Promise.all([
  import('../src/ui/BattleScreen.js'), import('../src/data/inhalte.js'),
]).finally(() => hook.deregister());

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
  clientHeight = 360;
  scrollHeight = 715;
  scrollTop = 0;
  sichtaufrufe: ScrollIntoViewOptions[] = [];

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

  matches(suche: string) {
    const m = /^(\w+)?(?:\[([\w-]+)(?:="([^"]*)")?\])?(?::not\(:disabled\))?$/.exec(suche);
    if (!m || this.nodeType !== 1) return false;
    const [, tag, attribut, wert] = m;
    return (!tag || this.nodeName === tag)
      && (!attribut || (this.hasAttribute(attribut) && (wert === undefined || this.getAttribute(attribut) === wert)))
      && (!suche.endsWith(':not(:disabled)') || !this.hasAttribute('disabled'));
  }
  closest(suche: string): Knoten | null {
    return this.matches(suche) ? this : this.parentNode?.closest(suche) ?? null;
  }
  querySelectorAll(suche: string): Knoten[] {
    return this.children.flatMap(k => [...(k.matches(suche) ? [k] : []), ...k.querySelectorAll(suche)]);
  }
  querySelector(suche: string) { return this.querySelectorAll(suche)[0] ?? null; }
  focus() { this.ownerDocument.activeElement = this; }
  scrollIntoView(optionen: ScrollIntoViewOptions) { this.sichtaufrufe.push(optionen); }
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

async function probe(t: TestContext, mitPad = false) {
  const fenster = Object.assign(new EventTarget(), { HTMLIFrameElement: class {} });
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
  const bilder: FrameRequestCallback[] = [];
  const pad = {
    connected: true, mapping: 'standard', axes: [0, 0, 0, 0],
    buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })),
  };
  const globals = globalThis as Record<string, unknown>;
  const alt = Object.getOwnPropertyDescriptors(globals);
  const dom = {
    window: fenster, document: dokument, HTMLElement: Knoten, Element: Knoten,
    KeyboardEvent: TastaturEreignis, IS_REACT_ACT_ENVIRONMENT: true,
    requestAnimationFrame: (cb: FrameRequestCallback) => bilder.push(cb),
  };
  Object.assign(globals, dom);
  Object.defineProperty(globals, 'navigator', { configurable: true, value: { getGamepads: () => mitPad ? [pad] : [] } });
  const root = createRoot(anker as unknown as Element);
  t.after(async () => {
    await act(() => root.unmount());
    for (const key of [...Object.keys(dom), 'navigator']) {
      if (alt[key]) Object.defineProperty(globals, key, alt[key]);
      else delete globals[key];
    }
  });
  const ergebnisse: KampfEnde[] = [], feldplaetze: number[] = [];
  async function bild() {
    const runde = bilder.splice(0);
    await act(async () => { runde.forEach((cb, i) => cb(i)); });
  }
  if (mitPad) {
    starteGamepad(() => ({ totzoneLinks: .15, totzoneRechts: .15 }));
    fenster.dispatchEvent(new Event('gamepadconnected'));
  }
  return {
    ergebnisse, feldplaetze, bild, aktiv: () => dokument.activeElement,
    lies: () => liesKampfbild(anker.children[0] as unknown as Element),
    knoepfe: () => anker.querySelectorAll('button:not(:disabled)'),
    spielfeld, scrollfeld: anker,
    oeffne: (p: KampfProps) => act(() => root.render(createElement(StrictMode, null, createElement(Kampfbildschirm, {
      ...p, onEnde: (ergebnis, platz) => { feldplaetze.push(platz); ergebnisse.push(ergebnis); root.render(null); },
    })))),
    sende: (art: string, code: string, repeat = false, shiftKey = false) => act(async () => {
      fenster.dispatchEvent(new TastaturEreignis(art, { code, key: code, repeat, shiftKey, cancelable: true }));
    }),
    pad: async (tasten: number[], anzahl = 1) => {
      pad.buttons.forEach((k, i) => { k.pressed = tasten.includes(i); k.value = Number(k.pressed); });
      for (let i = 0; i < anzahl; i++) await bild();
    },
  };
}

test('Tastatur hält den Fokus von der Regentenkarte zur Niederlage und zurück ins Spielfeld.', async t => {
  const ui = await probe(t);
  const grathorn = baueKaempfer('grathorn', 3, 'rein');
  grathorn.kp = 1;
  await ui.oeffne({ team: { kaempfer: [grathorn], aktiv: 0 }, gegner: baueRegent('flussvater'), seed: 33, fangbar: false });
  assert.equal(name(ui.aktiv()), 'Auftakt überspringen');
  await ui.sende('keydown', 'Enter');
  assert.equal(name(ui.aktiv()), 'Plattenstoß');
  await ui.sende('keydown', 'Enter', true);
  assert.equal(grathorn.kp, 1, 'Gehaltenes Enter löst nach dem Auftakt keinen Zug aus.');
  await ui.sende('keyup', 'Enter');

  await ui.sende('keydown', 'Tab');
  await ui.sende('keyup', 'Tab');
  assert.notEqual(name(ui.aktiv()), 'Plattenstoß');
  await ui.sende('keydown', 'Tab', false, true);
  await ui.sende('keyup', 'Tab');
  assert.equal(name(ui.aktiv()), 'Plattenstoß');
  await ui.sende('keydown', 'PageDown');
  await ui.sende('keyup', 'PageDown');
  assert(ui.scrollfeld.scrollTop > 0);
  await ui.sende('keydown', 'Home');
  await ui.sende('keyup', 'Home');
  assert.equal(ui.scrollfeld.scrollTop, 0);

  await ui.sende('keydown', 'Enter');
  assert.equal(ui.lies().ende, 'Niederlage');
  assert.equal(name(ui.aktiv()), 'Weiter');
  assert.deepEqual(ui.aktiv().parentElement?.sichtaufrufe, [{ block: 'nearest' }]);
  await ui.sende('keydown', 'Enter', true);
  assert.deepEqual(ui.ergebnisse, []);
  await ui.sende('keyup', 'Enter');
  await ui.sende('keydown', 'Enter');
  await ui.bild();
  assert.deepEqual(ui.ergebnisse, ['niederlage']);
  assert(ui.aktiv() === ui.spielfeld, 'Fokus zurück auf dem Spielfeld');
});

test('Mit Standard-Pad zwei Wehrtierfänge und den Flussvater abschließen.', async t => {
  const ui = await probe(t, true);
  const team: KampfProps['team'] = { kaempfer: [baueKaempfer('grathorn', 3, 'rein')], aktiv: 0 };
  const druck = async (taste: number) => { await ui.pad([taste]); await ui.pad([]); };
  async function waehle(aktion: string) {
    const anzahl = ui.knoepfe().length;
    for (let i = 0; i < anzahl && name(ui.aktiv()) !== aktion; i++) await druck(15); // Rechts
    assert.equal(name(ui.aktiv()), aktion);
  }
  async function druecke(aktion: string) {
    await waehle(aktion);
    await ui.pad([0], 4); // gehaltenes A
    if (ui.knoepfe().some(k => name(k) === 'Weiter')) {
      assert.equal(name(ui.aktiv()), 'Weiter');
      assert.deepEqual(ui.aktiv().parentElement?.sichtaufrufe, [{ block: 'nearest' }]);
    }
    await ui.pad([]);
  }
  for (const tier of wehrteam.slice(1)) {
    assert(tier.id && tier.name);
    await ui.oeffne({ team, gegner: baueKaempfer(tier.kreatur, tier.stufe, 'rein'),
      seed: tier.id.length * 7919 + tier.stufe, fangbar: true });
    const ersterZug = ui.knoepfe()[0];
    assert.equal(name(ui.aktiv()), name(ersterZug));
    await waehle('Fangen — 20 %');
    await ui.pad([0, 12]); // A und Hoch müssen zuerst den Fokus bewegen.
    assert.equal(ui.lies().ende, null);
    assert.notEqual(name(ui.aktiv()), 'Fangen — 20 %');
    await ui.pad([]);
    await fangeWehrtier({ lies: ui.lies, druecke }, { name: tier.name, kp: tier.kp });
    assert(ui.aktiv() === ui.spielfeld, 'Fokus zurück auf dem Spielfeld');
    assert.equal(ui.ergebnisse.at(-1), 'gefangen');
    team.kaempfer.push(baueKaempfer(tier.kreatur, tier.stufe, 'rein'));
  }
  await ui.oeffne({ team, gegner: baueRegent('flussvater'), seed: 33, fangbar: false });
  assert.equal(name(ui.aktiv()), 'Auftakt überspringen');
  await druck(0);
  assert.equal(name(ui.aktiv()), 'Plattenstoß');
  assert(!ui.knoepfe().some(knopf => name(knopf) === 'nicht fangbar'));
  const wechsel = ui.knoepfe().find(k => name(k).startsWith('Wechseln'));
  assert(wechsel);
  await druecke(name(wechsel));
  assert.equal(name(ui.aktiv()), 'Zurück');
  await ui.pad([1]); // B kommt erst beim Loslassen.
  await ui.pad([0]); // dieselbe Abfrage darf keinen Wechselzug auslösen.
  assert.equal(name(ui.aktiv()), name(wechsel));
  await ui.pad([]);
  assert.equal(team.aktiv, 0);
  assert.equal(ui.lies().kp, 480);

  assert.equal((await fuehreWehrkampf({ lies: ui.lies, druecke })).length, 8);
  assert.deepEqual(ui.ergebnisse, ['gefangen', 'gefangen', 'sieg']);
  assert(ui.aktiv() === ui.spielfeld, 'Fokus zurück auf dem Spielfeld');
});

test('Fangen per Tab und Eingabe braucht eine eigene Bestätigung zum Verlassen.', async t => {
  const ui = await probe(t);
  const tier = wehrteam[1];
  assert(tier.id && tier.name);
  await ui.oeffne({
    team: { kaempfer: [baueKaempfer('grathorn', 3, 'rein')], aktiv: 0 },
    gegner: baueKaempfer(tier.kreatur, tier.stufe, 'rein'), seed: tier.id.length * 7919 + tier.stufe,
  });
  const druck = async (code: string) => { await ui.sende('keydown', code); await ui.sende('keyup', code); };
  for (let i = 0; i < ui.knoepfe().length && name(ui.aktiv()) !== 'Fangen — 20 %'; i++) await druck('Tab');
  assert.equal(name(ui.aktiv()), 'Fangen — 20 %');
  await druck('Enter');
  assert.equal(ui.lies().ende, tier.name + ' ist jetzt bei Ihnen');
  assert.equal(name(ui.aktiv()), 'Weiter');
  assert.deepEqual(ui.ergebnisse, []);
  await druck('Space');
  await ui.bild();
  assert.deepEqual(ui.ergebnisse, ['gefangen']);
  assert(ui.aktiv() === ui.spielfeld, 'Fokus zurück auf dem Spielfeld');
});

test('Nach Teamwechsel und Sud bleiben Feldplatz und die KP nach dem Gegenzug zusammen.', async t => {
  const ui = await probe(t);
  const kaempfer = wehrteam.map(k => baueKaempfer(k.kreatur, k.stufe, 'rein'));
  const gegner = baueRegent('flussvater');
  const verbrauch: [string, number][] = [];
  const zeige = (vorrat = 2 - verbrauch.length) => ui.oeffne({
    team: { kaempfer, aktiv: 0 }, gegner, seed: 33, fangbar: false,
    beutel: { kraeutersud: vorrat },
    onVerbraucht: id => verbrauch.push([id, kaempfer[1].kp]),
  });
  const waehle = async (titel: string) => {
    const knopf = ui.knoepfe().find(k => name(k).startsWith(titel));
    assert(knopf, titel + ' fehlt unter ' + ui.knoepfe().map(name).join(', '));
    await act(() => knopf.click());
  };
  await zeige();
  await waehle('Auftakt überspringen');
  await waehle('Wechseln');
  await waehle('Witterfuchs');
  await waehle('Kräutersud ×2');
  await zeige();
  assert(ui.knoepfe().some(k => name(k).startsWith('Kräutersud ×1')), 'Der Vorrat sinkt nach wirksamer Einnahme');
  assert(kaempfer[0].kp > 0 && kaempfer[1].kp > 0);
  await zeige();
  assert(ui.knoepfe().some(k => name(k) === 'Sensorsprung'), 'Das erste lebende Tier verdrängt den Witterfuchs');
  assert.deepEqual(verbrauch, [['kraeutersud', kaempfer[1].kp]]);
  await zeige(0);
  assert(!ui.knoepfe().some(k => name(k).startsWith('Kräutersud')), 'Kein Schnellmittel bei leerem Vorrat');
});

for (const [tier, platz] of [['sporenhahn', 1], ['grathorn', 0]] as const) {
  test('Feldplatz bei Sieg nach Wechsel gegen ' + tier, async t => {
    const ui = await probe(t);
    const kaempfer = wehrteam.slice(0, 2).map(k => baueKaempfer(k.kreatur, k.stufe, 'rein'));
    const gegner = baueKaempfer(tier, 1, 'rein');
    const zeige = () => ui.oeffne({ team: { kaempfer, aktiv: 0 }, gegner, seed: 33 });
    const wahl = async (titel: string) => {
      const knopf = ui.knoepfe().find(k => name(k).startsWith(titel));
      assert(knopf, titel + ' fehlt unter ' + ui.knoepfe().map(name).join(', '));
      await act(() => knopf.click());
    };
    await zeige();
    await wahl('Wechseln');
    await wahl('Witterfuchs');
    for (let zug = 0; zug < 12 && gegner.kp > 0 && kaempfer[0].kp > 0; zug++) {
      await zeige();
      await wahl(kaempfer[1].kp > 0 ? 'Schnappbiss' : 'Plattenstoß');
    }
    assert(gegner.kp <= 0);
    assert(kaempfer[0].kp > 0);
    assert.equal(kaempfer[1].kp > 0, platz === 1);
    await zeige();
    await wahl('Weiter');
    assert.deepEqual(ui.ergebnisse, ['sieg']);
    assert.deepEqual(ui.feldplaetze, [platz]);
  });
}
