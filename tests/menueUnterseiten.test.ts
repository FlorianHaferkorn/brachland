import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import { readFileSync, readdirSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { act, createElement, StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { MenueProps } from '../src/ui/Menue.js';
import { oentalWegtext } from '../src/spiel/oental-wegtext.js';
import { fahlmoosKapitelweg } from '../src/spiel/fahlmoos-kapitelweg.js';
import { LEERER_STAND, type Spielstand } from '../src/spiel/spielstand.js';
import tuerImSchlamm from '../content/fragmente/tuer-im-schlamm.json';
import dienstvorschrift from '../content/fragmente/diensthuette-hochrunst.json';
import tauchzeug from '../content/gegenstaende/tauchzeug.json';
import gleiter from '../content/gegenstaende/gleiter.json';
import { FELDBUCH_CSS } from '../src/ui/menueGestaltung.js';
import { MenueRahmen } from '../src/ui/MenueRahmen.js';
import { MenueSchalter } from '../src/ui/menueSchalter.js';
import { einstellungen } from '../src/spiel/einstellungen.js';
import { aktionenVon, ladeFreieBelegung, setzeBelegung } from '../src/spieler/eingabe.js';
import { istErsterLehrfund } from '../src/spiel/lehrstrecke.js';
import type { Platz, PlatzKopf } from '../src/spiel/speicherformat.js';
import { benutzeSteuerung, type Eingabe } from '../src/spieler/steuerung.js';
import type { PlatzFortsetzen, SpielstandAktionen } from '../src/ui/MenueUnterseiten.js';

interface Dokument {
  nodeType: number;
  activeElement: Knoten;
  hidden: boolean;
  body: Knoten;
  defaultView: EventTarget;
  createElement: (tag: string) => Knoten;
  createTextNode: (text: string) => Knoten;
}

/** Kleines Host-DOM für echte React-Commits im Node-Prozess. */
class Knoten extends EventTarget {
  readonly namespaceURI = 'http://www.w3.org/1999/xhtml';
  readonly style: Partial<CSSStyleDeclaration> = {};
  readonly attribute = new Map<string, string>();
  readonly childNodes: Knoten[] = [];
  parentNode: Knoten | null = null;
  clientHeight = 540;
  clientWidth = 640;
  offsetHeight = 48;
  offsetTop = 0;
  sichtaufrufe: ScrollIntoViewOptions[] = [];
  scrollHeight = 540;
  scrollTop = 0;
  nodeValue: string | null = null;

  constructor(readonly nodeName: string, readonly ownerDocument: Dokument, readonly nodeType = 1) { super(); }

  get tagName() { return this.nodeName.toUpperCase(); }
  get localName() { return this.nodeName.toLowerCase(); }
  get firstChild() { return this.childNodes[0] ?? null; }
  get isConnected(): boolean { return this === this.ownerDocument.body || !!this.parentNode?.isConnected; }
  get tabIndex() { return Number(this.getAttribute('tabindex') ?? (this.nodeName === 'button' ? 0 : -1)); }
  get textContent(): string { return this.nodeValue ?? this.childNodes.map(k => k.textContent).join(''); }
  set textContent(text: string) {
    for (const kind of [...this.childNodes]) this.removeChild(kind);
    if (text) this.appendChild(this.ownerDocument.createTextNode(text));
  }
  setAttribute(name: string, wert: string) { this.attribute.set(name, String(wert)); }
  getAttribute(name: string) { return this.attribute.get(name) ?? null; }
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
    return suche.split(',').some(teil => {
      const match = /^(\w+)?(?:\[([\w-]+)(?:="([^"]*)")?\])?(?::not\(:disabled\))?$/.exec(teil.trim());
      if (!match || this.nodeType !== 1) return false;
      const [, tag, attribut, wert] = match;
      if (tag && this.nodeName !== tag) return false;
      if (attribut && (!this.attribute.has(attribut) || (wert !== undefined && this.getAttribute(attribut) !== wert))) return false;
      return !teil.endsWith(':not(:disabled)') || !this.attribute.has('disabled');
    });
  }
  closest(suche: string): Knoten | null { return this.matches(suche) ? this : this.parentNode?.closest(suche) ?? null; }
  querySelectorAll(suche: string): Knoten[] {
    return this.childNodes.flatMap(k => [...(k.matches(suche) ? [k] : []), ...k.querySelectorAll(suche)]);
  }
  querySelector(suche: string): Knoten | null { return this.querySelectorAll(suche)[0] ?? null; }
  focus() { this.ownerDocument.activeElement = this; }
  scrollIntoView(optionen: ScrollIntoViewOptions) { this.sichtaufrufe.push(optionen); }
  getContext() { return null; }
  click() {
    if (this.attribute.has('disabled')) return;
    const event = Object.assign(new Event('click', { bubbles: true, cancelable: true }), { button: 0 });
    Object.defineProperty(event, 'target', { value: this });
    this.ownerDocument.body.firstChild?.dispatchEvent(event);
  }
}

const plaetze: PlatzKopf[] = [
  { platz: 1, belegt: true, version: 3, geschrieben: '2026-12-17T00:00:00Z', region: 'oental' },
  { platz: 2, belegt: false, version: null, geschrieben: null, region: null },
  { platz: 3, belegt: true, version: 3, geschrieben: '2026-12-17T00:01:00Z', region: 'fahlmoos' },
];

async function probe(t: TestContext, aktionen?: SpielstandAktionen, opt: {
  onPlatzFortsetzen?: PlatzFortsetzen;
  aktiverPlatz?: () => Platz;
  mitSteuerung?: boolean;
  pad?: { axes: number[]; buttons: { pressed: boolean; value: number }[] };
  ausgabepegel?: number[];
} = {}) {
  const fenster = Object.assign(new EventTarget(), { HTMLIFrameElement: class {} });
  const dokument = Object.assign(new EventTarget(), {
    nodeType: 9, defaultView: fenster, hidden: false,
    createElement: (tag: string): Knoten => new Knoten(tag, dokument),
    createTextNode: (text: string): Knoten => Object.assign(new Knoten('#text', dokument, 3), { nodeValue: text }),
  }) as unknown as EventTarget & Dokument;
  dokument.body = dokument.activeElement = dokument.createElement('body');
  Object.assign(fenster, { document: dokument });
  let bild = 0;
  const bilder = new Map<number, FrameRequestCallback>();
  const ersatz = {
    document: dokument, window: fenster, HTMLElement: Knoten, Element: Knoten,
    HTMLInputElement: class extends Knoten {}, IS_REACT_ACT_ENVIRONMENT: true,
    requestAnimationFrame: (cb: FrameRequestCallback) => { bilder.set(++bild, cb); return bild; },
    cancelAnimationFrame: (id: number) => bilder.delete(id),
  };
  const globals = globalThis as Record<string, unknown>;
  const alt = Object.getOwnPropertyDescriptors(globals);
  Object.assign(globals, ersatz);
  if (opt.pad) Object.defineProperty(globals, 'navigator', {
    configurable: true, value: {
      getGamepads: () => [{ connected: true, mapping: 'standard', ...opt.pad }],
    },
  });

  if (opt.ausgabepegel) {
    const pegel = opt.ausgabepegel;
    Object.assign(fenster, {
      AudioContext: class {
        currentTime = 0;
        destination = {};
        resume = async () => {};
        createGain = () => ({
          connect() {},
          gain: { value: 0, setTargetAtTime: (wert: number) => pegel.push(wert) },
        });
      },
      requestIdleCallback: () => 1,
    });
    await import('../src/ton/kampfton.js');
    fenster.dispatchEvent(new Event('pointerdown'));
  }

  const schalter = new MenueSchalter();
  schalter.nachCommit(true);
  let geschlossen = 0;
  let verberge = () => {};
  const schliessen = () => {
    geschlossen++;
    schalter.nachCommit(false);
    verberge();
  };
  const loesen = schalter.binde(fenster, {
    frei: () => true,
    setzeOffen: offen => { if (!offen) schliessen(); },
  });
  const zeigerflaeche = opt.mitSteuerung ? dokument.createElement('div') : null;
  let eingabe: Eingabe | undefined;
  const zaehler = dokument.body.appendChild(dokument.createElement('div'));
  const root = createRoot(zaehler as unknown as Element);
  t.after(async () => {
    await act(() => root.unmount());
    loesen();
    for (const name of [...Object.keys(ersatz), ...(opt.pad ? ['navigator'] : [])]) {
      if (alt[name]) Object.defineProperty(globals, name, alt[name]);
      else delete globals[name];
    }
  });

  const ladePlaetze = async () => plaetze;
  function Rahmenprobe() {
    const [offen, setOffen] = useState(true);
    const steuerung = benutzeSteuerung(zeigerflaeche as unknown as HTMLElement | null);
    useEffect(() => {
      verberge = () => setOffen(false);
      eingabe = steuerung.current;
    }, [steuerung]);
    return offen ? createElement(MenueRahmen, {
      schalterImSpiel: true, onSchliessen: schliessen, kinder: r => r,
      aktiverPlatz: opt.aktiverPlatz ?? (() => 1 as const), ladePlaetze,
      regionname: id => id === 'oental' ? 'Œntal' : 'Fahlmoos',
      spielstandAktionen: aktionen, onPlatzFortsetzen: opt.onPlatzFortsetzen,
    }) : null;
  }
  await act(() => root.render(createElement(StrictMode, null, createElement(Rahmenprobe))));
  async function sende(art: string, code: string, repeat = false, shiftKey = false) {
    const event = Object.assign(new Event(art, { cancelable: !code.startsWith('Pad:') }),
      { code, key: code === 'Escape' ? 'Escape' : '', repeat, shiftKey });
    await act(async () => { fenster.dispatchEvent(event); });
  }
  return {
    wurzel: zaehler, geschlossen: () => geschlossen,
    fokus: () => dokument.activeElement.getAttribute('aria-label') ?? dokument.activeElement.textContent,
    klick: async (name: string) => {
      const knopf = zaehler.querySelectorAll('button').find(k => k.getAttribute('aria-label') === name);
      assert.ok(knopf, name);
      await act(() => knopf.click());
    },
    mauszug: () => {
      assert.ok(zeigerflaeche && eingabe);
      const pointer = (art: string, x: number, y: number) => Object.assign(new Event(art),
        { pointerId: 1, pointerType: 'mouse', clientX: x, clientY: y });
      zeigerflaeche.dispatchEvent(pointer('pointerdown', 400, 100));
      fenster.dispatchEvent(pointer('pointermove', 432, 132));
      fenster.dispatchEvent(pointer('pointerup', 432, 132));
      return [eingabe.drehDelta, eingabe.neigDelta];
    },
    rennt: () => eingabe?.rennen,
    stickwirkung: () => [eingabe?.seit, eingabe?.neigRate],
    sichtbarkeit: (verborgen: boolean) => {
      dokument.hidden = verborgen;
      dokument.dispatchEvent(new Event('visibilitychange'));
    },
    padMelden: async () => { await act(() => { fenster.dispatchEvent(new Event('gamepadconnected')); }); },
    down: (code: string, repeat = false) => sende('keydown', code, repeat),
    up: (code: string) => sende('keyup', code),
    taste: async (code: string, shift = false) => { await sende('keydown', code, false, shift); await sende('keyup', code); },
    bildfolge: async () => {
      for (let i = 0; i < 2; i++) {
        const runde = [...bilder.values()];
        bilder.clear();
        await act(() => { runde.forEach(cb => cb(i)); });
      }
    },
  };
}

test('Tab und Controller erreichen Einstellungen. Escape geht erst zum Auslöser und danach in die Welt.', async t => {
  const ui = await probe(t);
  assert.equal(ui.fokus(), 'Karte');
  for (let i = 0; i < 4; i++) await ui.taste('Tab');
  assert.equal(ui.fokus(), 'Einstellungen');
  await ui.taste('Pad:A');
  assert.equal(ui.fokus(), 'Zurück');
  await ui.bildfolge();
  await ui.taste('Pad:Runter');
  assert.equal(ui.fokus(), 'Gesamtlautstärke verringern');
  const vorher = Number(einstellungen().wert('lautstaerke-gesamt'));
  t.after(async () => { await act(() => { einstellungen().setze('lautstaerke-gesamt', vorher); }); });
  await ui.taste('Pad:A');
  assert.equal(einstellungen().wert('lautstaerke-gesamt'), vorher - 5);
  await ui.taste('Tab', true);
  assert.equal(ui.fokus(), 'Zurück');
  await ui.taste('Pad:A');
  assert.equal(ui.fokus(), 'Einstellungen', 'sichtbarer Zurück-Knopf stellt den Fokus wieder her');
  await ui.bildfolge();
  await ui.taste('Enter');
  await ui.bildfolge();
  await ui.down('Escape');
  assert.equal(ui.fokus(), 'Einstellungen');
  assert.equal(ui.geschlossen(), 0);
  await ui.down('Escape', true);
  await ui.up('Escape');
  await ui.bildfolge();
  await ui.taste('Escape');
  assert.equal(ui.geschlossen(), 1);
});

test('Platzliste bleibt ohne freigegebene Aktionen lesbar. B führt zurück zum Auslöser.', async t => {
  const ui = await probe(t);
  for (let i = 0; i < 3; i++) await ui.taste('Tab');
  assert.equal(ui.fokus(), 'Spielstände');
  await ui.taste('Enter');
  await ui.bildfolge();
  assert.equal(ui.fokus(), 'Zurück');
  assert.match(ui.wurzel.textContent, /Platz 1 · aktivŒntal/);
  assert.match(ui.wurzel.textContent, /Platz 2Kein aktueller Stand/);
  assert.doesNotMatch(ui.wurzel.textContent, /Löschen/);
  await ui.taste('Pad:B:halten');
  assert.equal(ui.fokus(), 'Zurück', 'Halten ist kein B-Tipp');
  await ui.taste('Pad:B:tippen');
  assert.equal(ui.fokus(), 'Spielstände');
  assert.equal(ui.geschlossen(), 0);
  await ui.bildfolge();
  await ui.taste('Pad:B:tippen');
  assert.equal(ui.geschlossen(), 1);
});

for (const aktion of ['neu', 'loeschen'] as const) {
  test(`${aktion} verlangt zwei getrennte Rückfragen. Abbruch und gehaltenes A lösen nichts aus.`, async t => {
    const aufrufe: number[] = [];
    let beende: (ok: boolean) => void = () => {};
    const ui = await probe(t, { [aktion]: (platz: Platz) => {
      aufrufe.push(platz);
      return new Promise<boolean>(resolve => { beende = resolve; });
    } });
    for (let i = 0; i < 3; i++) await ui.taste('Tab');
    await ui.taste('Enter');
    await ui.bildfolge();
    await ui.taste('Tab');
    const ausloeser = ui.fokus();
    assert.match(ausloeser, /Platz 1/);
    await ui.down('Pad:A');
    assert.ok(ui.wurzel.querySelector('[role="alertdialog"]'));
    assert.equal(ui.fokus(), 'Abbrechen');
    await ui.bildfolge();
    await ui.down('Pad:A', true);
    assert.deepEqual(aufrufe, []);
    await ui.up('Pad:A');
    await ui.taste('Pad:B:tippen');
    assert.equal(ui.fokus(), ausloeser);
    assert.equal(ui.geschlossen(), 0);
    await ui.bildfolge();
    await ui.taste('Pad:A');
    await ui.bildfolge();
    await ui.taste('Tab');
    assert.equal(ui.fokus(), 'Weiter');
    await ui.down('Pad:A');
    assert.equal(ui.fokus(), 'Abbrechen');
    await ui.bildfolge();
    await ui.down('Pad:A', true);
    assert.deepEqual(aufrufe, []);
    await ui.up('Pad:A');
    await ui.taste('Tab');
    await ui.taste('Pad:A');
    await ui.taste('Pad:A');
    assert.deepEqual(aufrufe, [1]);
    assert.equal(ui.fokus(), 'Aktion läuft …');
    await ui.taste('Escape');
    assert.equal(ui.geschlossen(), 0);
    await act(async () => { beende(aktion === 'neu'); });
    if (aktion === 'neu') {
      assert.match(ui.wurzel.textContent, /Neues Spiel vorbereitet/);
      assert.equal(ui.fokus(), 'Zurück');
      return;
    }
    assert.match(ui.wurzel.textContent, /fehlgeschlagen/);
    assert.equal(ui.fokus(), ausloeser);
  });
}

test('Nach Escape erreicht erst ein neuer B-Tipp die Welt', () => {
  const fenster = new EventTarget();
  let b = true;
  const schalter = new MenueSchalter(() => ({ b }));
  schalter.nachCommit(true);
  schalter.binde(fenster, { frei: () => true, setzeOffen: offen => schalter.nachCommit(offen) });
  const welt: string[] = [];
  fenster.addEventListener('keydown', e => welt.push((e as KeyboardEvent).code));
  const sende = (art: string, code: string) => {
    fenster.dispatchEvent(Object.assign(new Event(art), { code, key: code === 'Escape' ? 'Escape' : '' }));
  };
  sende('keydown', 'Escape');
  sende('keyup', 'Escape');
  b = false;
  sende('keydown', 'Pad:B:tippen');
  sende('keyup', 'Pad:B:tippen');
  assert.deepEqual(welt, [], 'Loslassen aus dem Menü wird nicht zur Rolle');
  sende('keydown', 'Pad:B:tippen');
  sende('keyup', 'Pad:B:tippen');
  assert.deepEqual(welt, ['Pad:B:tippen'], 'der nächste B-Tipp erreicht die Welt');
});

async function oeffnePlatzliste(ui: Awaited<ReturnType<typeof probe>>) {
  for (let i = 0; i < 3; i++) await ui.taste('Tab');
  await ui.taste('Enter');
  await ui.bildfolge();
  await ui.taste('Tab');
}

test('Nur ein anderer belegter Platz ist fortsetzbar. B oder Escape bricht ab und stellt den Fokus wieder her.', async t => {
  const ziele: Platz[] = [];
  const ui = await probe(t, undefined, { onPlatzFortsetzen: async platz => {
    ziele.push(platz);
    return { ok: true };
  } });
  await oeffnePlatzliste(ui);
  assert.equal(ui.fokus(), 'Platz 3 fortsetzen');
  assert.equal(ui.wurzel.querySelectorAll('button[data-menue-fokus="fortsetzen-3"]').length, 1);
  assert.equal(ui.wurzel.querySelector('button[data-menue-fokus="fortsetzen-1"]'), null);
  assert.equal(ui.wurzel.querySelector('button[data-menue-fokus="fortsetzen-2"]'), null);
  for (const abbruch of ['Pad:B:tippen', 'Escape']) {
    await ui.down('Pad:A');
    assert.match(ui.wurzel.textContent, /Sie wechseln von Platz 1 zu Platz 3.*Fahlmoos/);
    assert.equal(ui.fokus(), 'Abbrechen');
    await ui.bildfolge();
    await ui.down('Pad:A', true);
    await ui.up('Pad:A');
    assert.deepEqual(ziele, []);
    await ui.taste(abbruch);
    assert.equal(ui.fokus(), 'Platz 3 fortsetzen');
    assert.equal(ui.geschlossen(), 0);
    await ui.bildfolge();
  }
});

test('Platzwechsel bleibt während der Prüfung und nach angeforderter Navigation gesperrt.', async t => {
  const ziele: Platz[] = [];
  let wechselFertig: (wert: Awaited<ReturnType<PlatzFortsetzen>>) => void = () => {};
  const ui = await probe(t, undefined, { onPlatzFortsetzen: platz => {
    ziele.push(platz);
    return new Promise(resolve => { wechselFertig = resolve; });
  } });
  await oeffnePlatzliste(ui);
  await ui.taste('Pad:A');
  await ui.bildfolge();
  await ui.taste('Pad:Runter');
  assert.equal(ui.fokus(), 'Fortsetzen');
  await ui.taste('Pad:A');
  assert.equal(ui.fokus(), 'Platzwechsel läuft …');
  for (const taste of ['Pad:A', 'Escape', 'Pad:Start', 'Pad:B:tippen']) await ui.taste(taste);
  assert.equal(ui.geschlossen(), 0);
  assert.deepEqual(ziele, [3]);
  await act(async () => { wechselFertig({ ok: true }); });
  await ui.taste('Enter');
  await ui.taste('Escape');
  assert.equal(ui.fokus(), 'Platzwechsel läuft …');
  assert.equal(ui.geschlossen(), 0);
  assert.deepEqual(ziele, [3]);
});

test('Sofortiger identischer Fehler ist bei jedem Versuch sichtbar und gibt den sicheren Fokus zurück.', async t => {
  let aufrufe = 0;
  const ui = await probe(t, undefined, { onPlatzFortsetzen: async () => {
    aufrufe++;
    return { ok: false, grund: 'Die Region des Zielstands ist offline nicht verfügbar.' };
  } });
  await oeffnePlatzliste(ui);
  await ui.taste('Enter');
  await ui.bildfolge();
  for (let i = 1; i <= 2; i++) {
    await ui.taste('Tab');
    await ui.taste('Enter');
    assert.equal(aufrufe, i);
    assert.equal(ui.fokus(), 'Abbrechen');
    assert.equal(ui.wurzel.querySelector('[role="alert"]')?.textContent,
      'Die Region des Zielstands ist offline nicht verfügbar.');
    assert.equal(ui.geschlossen(), 0);
    await ui.bildfolge();
  }
  await ui.taste('Escape');
  assert.equal(ui.fokus(), 'Platz 3 fortsetzen');
  assert.equal(ui.geschlossen(), 0);
});

test('Eine abgelehnte Navigation zeigt einen Ersatzfehler und gibt Abbrechen frei.', async t => {
  const ui = await probe(t, undefined, { onPlatzFortsetzen: async () => { throw Error('Testfehler'); } });
  await oeffnePlatzliste(ui);
  await ui.taste('Enter');
  await ui.bildfolge();
  await ui.taste('Tab');
  await ui.taste('Enter');
  assert.match(ui.wurzel.querySelector('[role="alert"]')?.textContent ?? '', /Platz 3 konnte nicht geladen werden/);
  assert.equal(ui.fokus(), 'Abbrechen');
  await ui.bildfolge();
  await ui.taste('Enter');
  assert.equal(ui.fokus(), 'Platz 3 fortsetzen');
});

test('Ein inzwischen geänderter Quellplatz stoppt die Bestätigung vor dem Aufruf.', async t => {
  let quelle: Platz = 1;
  let aufrufe = 0;
  const ui = await probe(t, undefined, {
    aktiverPlatz: () => quelle,
    onPlatzFortsetzen: async () => { aufrufe++; return { ok: true }; },
  });
  await oeffnePlatzliste(ui);
  await ui.taste('Enter');
  await ui.bildfolge();
  quelle = 3;
  await ui.taste('Tab');
  await ui.taste('Enter');
  assert.equal(aufrufe, 0);
  assert.match(ui.wurzel.querySelector('[role="alert"]')?.textContent ?? '', /Platzwahl hat sich geändert/);
  assert.equal(ui.fokus(), 'Zurück');
});

test('Im Menü geänderte Empfindlichkeit, Blickumkehr und Rennmodus erreichen die echte Spielersteuerung.', async t => {
  const speicher = einstellungen();
  const ids = ['mausempfindlichkeit', 'blick-y-umkehren', 'rennen-modus'] as const;
  const vorher = ids.map(id => speicher.wert(id));
  speicher.setze('mausempfindlichkeit', 1);
  speicher.setze('blick-y-umkehren', false);
  speicher.setze('rennen-modus', 'halten');
  t.after(async () => { await act(() => { ids.forEach((id, i) => speicher.setze(id, vorher[i])); }); });
  const ui = await probe(t, undefined, { mitSteuerung: true });
  for (let i = 0; i < 4; i++) await ui.taste('Tab');
  await ui.taste('Enter');
  await ui.bildfolge();
  await ui.klick('Mausempfindlichkeit erhöhen');
  await ui.klick('Blick hoch/runter umkehren');
  await ui.klick('Rennen: Halten');
  await ui.taste('Escape');
  await ui.bildfolge();
  await ui.taste('Escape');
  assert.equal(ui.geschlossen(), 1);
  assert.equal(ui.wurzel.querySelector('[role="dialog"]'), null);
  const [drehung, neigung] = ui.mauszug();
  assert.ok(Math.abs(drehung + 0.11) < 1e-10, '32 px bei Faktor 1,1 ergeben −0,11 rad');
  assert.ok(Math.abs(neigung - 0.11) < 1e-10, 'derselbe Mauszug neigt durch Umkehr nach oben');
  await ui.taste('ShiftLeft');
  assert.equal(ui.rennt(), true, 'Umschalten bleibt nach Loslassen wirksam');
  await ui.taste('ShiftLeft');
  assert.equal(ui.rennt(), false);
});

test('Höhere Totzonen im Menü wirken im laufenden Standard-Pad-Poller auf beide Sticks.', async t => {
  const speicher = einstellungen();
  const ids = ['gamepad-totzone-links', 'gamepad-totzone-rechts'] as const;
  const vorher = ids.map(id => speicher.wert(id));
  ids.forEach(id => speicher.setze(id, 15));
  t.after(async () => { await act(() => { ids.forEach((id, i) => speicher.setze(id, vorher[i])); }); });
  const ui = await probe(t, undefined, {
    mitSteuerung: true,
    pad: { axes: [0.18, 0, 0, 0.18], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) },
  });
  await ui.padMelden();
  await ui.bildfolge();
  const [seit, neigung] = ui.stickwirkung();
  assert.ok(seit !== undefined && seit > 0);
  assert.ok(neigung !== undefined && neigung < 0);
  for (let i = 0; i < 4; i++) await ui.taste('Tab');
  await ui.taste('Enter');
  await ui.bildfolge();
  await ui.klick('Totzone linker Stick erhöhen');
  await ui.klick('Totzone rechter Stick erhöhen');
  assert.deepEqual(ids.map(id => speicher.wert(id)), [20, 20]);
  await ui.bildfolge();
  assert.deepEqual(ui.stickwirkung(), [0, 0], 'der unveränderte Ausschlag liegt nun in beiden Totzonen');
});

test('Lautstärke, Effekte und Hintergrundstumm verändern den Pegel am echten Kampfton-Aufrufer.', async t => {
  const speicher = einstellungen();
  const ids = ['lautstaerke-gesamt', 'lautstaerke-effekte', 'stumm-im-hintergrund'] as const;
  const vorher = ids.map(id => speicher.wert(id));
  speicher.setze('lautstaerke-gesamt', 80);
  speicher.setze('lautstaerke-effekte', 100);
  speicher.setze('stumm-im-hintergrund', false);
  t.after(async () => { await act(() => { ids.forEach((id, i) => speicher.setze(id, vorher[i])); }); });
  const pegel: number[] = [];
  const ui = await probe(t, undefined, { ausgabepegel: pegel });
  assert.equal(pegel.at(-1), 0.8);
  for (let i = 0; i < 4; i++) await ui.taste('Tab');
  await ui.taste('Enter');
  await ui.bildfolge();
  await ui.klick('Gesamtlautstärke verringern');
  assert.equal(pegel.at(-1), 0.75);
  await ui.klick('Effekte verringern');
  assert.ok(Math.abs((pegel.at(-1) ?? 0) - 0.7125) < 1e-10);
  ui.sichtbarkeit(true);
  assert.ok((pegel.at(-1) ?? 0) > 0);
  await ui.klick('Stumm, wenn der Tab im Hintergrund liegt');
  assert.equal(pegel.at(-1), 0);
  ui.sichtbarkeit(false);
  assert.ok(Math.abs((pegel.at(-1) ?? 0) - 0.7125) < 1e-10);
});

type NeuPlatzkopf = PlatzKopf & { wirklichLeer?: boolean };
type LeerstartOptionen = Partial<Pick<Parameters<typeof MenueRahmen>[0],
  'onLeerenPlatzStarten' | 'onPlatzFortsetzen' | 'spielstandAktionen' | 'aktiverPlatz' | 'ladePlaetze'>>;

const leereUebersicht: NeuPlatzkopf[] = plaetze.map(k => ({
  ...k, wirklichLeer: k.platz === 2,
}));

async function ladeMenueFuerNode() {
  // Wie die CPU-Ortsproben lädt der Test dieselben JSON-Inhalte wie Vite.
  const hook = registerHooks({
    load(url, kontext, weiter) {
      const modul = weiter(url, kontext);
      if (!url.endsWith('/src/data/inhalte.ts')) return modul;
      const quelle = typeof modul.source === 'string' ? modul.source : new TextDecoder().decode(modul.source ?? undefined);
      const source = quelle.replace(/import\.meta\.glob\((['"])([^'"]+)\/\*\.json\1,\s*\{[^}]+\}\)/g,
        (_: string, _quote: string, pfad: string) => {
          const ordner = new URL(pfad + '/', url);
          const namen = readdirSync(ordner).filter(name => name.endsWith('.json')).sort();
          const inhalte = namen.map(name => [pfad + '/' + name, JSON.parse(readFileSync(new URL(name, ordner), 'utf8'))]);
          return JSON.stringify(Object.fromEntries(inhalte));
        });
      return { ...modul, source };
    },
  });
  return import('../src/ui/Menue.js').finally(() => hook.deregister());
}

async function leerstartProbe(t: TestContext, opt: LeerstartOptionen, karte?: MenueProps) {
  const fenster = Object.assign(new EventTarget(), { HTMLIFrameElement: class {} });
  const dokument = Object.assign(new EventTarget(), {
    nodeType: 9, defaultView: fenster, hidden: false,
    createElement: (tag: string): Knoten => new Knoten(tag, dokument),
    createTextNode: (text: string): Knoten => Object.assign(new Knoten('#text', dokument, 3), { nodeValue: text }),
  }) as unknown as EventTarget & Dokument;
  dokument.body = dokument.activeElement = dokument.createElement('body');
  Object.assign(fenster, { document: dokument });
  let bild = 0;
  const bilder = new Map<number, FrameRequestCallback>();
  const ersatz = {
    document: dokument, window: fenster, HTMLElement: Knoten, Element: Knoten, IS_REACT_ACT_ENVIRONMENT: true,
    requestAnimationFrame: (cb: FrameRequestCallback) => { bilder.set(++bild, cb); return bild; },
    cancelAnimationFrame: (id: number) => bilder.delete(id),
    ResizeObserver: class { observe() {} disconnect() {} },
  };
  const globals = globalThis as Record<string, unknown>;
  const alt = Object.getOwnPropertyDescriptors(globals);
  Object.assign(globals, ersatz);

  const ersetzteNamen = new Set(Object.keys(ersatz));
  const pad = {
    connected: true, mapping: 'standard', axes: [0, 0, 0, 0],
    buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })),
  };

  let geschlossen = 0;
  const schalter = new MenueSchalter();
  schalter.nachCommit(true);
  const loesen = schalter.binde(fenster, {
    frei: () => true,
    setzeOffen: offen => { if (!offen) geschlossen++; },
  });
  const weltdruecke: string[] = [];
  fenster.addEventListener('keydown', e => weltdruecke.push((e as KeyboardEvent).code));
  const wurzel = dokument.body.appendChild(dokument.createElement('div'));
  const root = createRoot(wurzel as unknown as Element);
  t.after(async () => {
    await act(() => root.unmount());
    loesen();
    for (const name of ersetzteNamen) {
      if (alt[name]) Object.defineProperty(globals, name, alt[name]);
      else delete globals[name];
    }
  });
  const Menue = karte ? (await ladeMenueFuerNode()).Menue : undefined;
  const inhalt = karte && Menue ? createElement(Menue, karte)
    : createElement(MenueRahmen, {
      schalterImSpiel: true, onSchliessen: () => { geschlossen++; }, kinder: r => r,
      aktiverPlatz: () => 1 as const, ladePlaetze: async () => leereUebersicht,
      regionname: id => id === 'oental' ? 'Œntal' : id,
      ...opt,
    });
  await act(() => root.render(createElement(StrictMode, null, inhalt)));
  async function sende(art: string, code: string, repeat = false) {
    await act(async () => {
      fenster.dispatchEvent(Object.assign(new Event(art, { cancelable: !code.startsWith('Pad:') }),
        { code, key: code === 'Escape' ? 'Escape' : '', repeat }));
    });
  }
  async function bildfolge(anzahl = 2) {
    for (let i = 0; i < anzahl; i++) {
      const runde = [...bilder.values()];
      bilder.clear();
      await act(async () => { runde.forEach(cb => cb(i)); });
    }
  }
  return {
    wurzel, weltdruecke, geschlossen: () => geschlossen,
    setzeMenue: async (props: MenueProps) => {
      assert.ok(Menue);
      await act(() => root.render(createElement(StrictMode, null, createElement(Menue, props))));
    },
    klick: async (knoten: Knoten) => { await act(() => knoten.click()); },
    fokus: () => dokument.activeElement.getAttribute('aria-label') ?? dokument.activeElement.textContent,
    down: (code: string, repeat = false) => sende('keydown', code, repeat),
    up: (code: string) => sende('keyup', code),
    taste: async (code: string) => { await sende('keydown', code); await sende('keyup', code); },
    bildfolge,
    startePad: async () => {
      // Der reguläre Modulstand ist schon vom Totzonentest eingehängt.
      const modul = '../src/spieler/gamepad.js?' + encodeURIComponent(t.name);
      const { starteGamepad } = await import(modul) as typeof import('../src/spieler/gamepad.js');
      Object.defineProperty(globals, 'navigator', {
        configurable: true, value: { getGamepads: () => [pad] },
      });
      globals.KeyboardEvent = class extends Event {
        readonly code: string;
        constructor(art: string, opt: KeyboardEventInit) {
          super(art, opt);
          this.code = opt.code ?? '';
        }
      };
      ersetzteNamen.add('navigator');
      ersetzteNamen.add('KeyboardEvent');
      starteGamepad(() => ({ totzoneLinks: 0.15, totzoneRechts: 0.15 }));
      fenster.dispatchEvent(new Event('gamepadconnected'));
      return async (tasten: number[], anzahl = 2) => {
        pad.buttons.forEach((knopf, i) => {
          knopf.pressed = tasten.includes(i);
          knopf.value = Number(knopf.pressed);
        });
        await bildfolge(anzahl);
      };
    },
  };
}

async function oeffneLeerstartListe(ui: Awaited<ReturnType<typeof leerstartProbe>>) {
  for (let i = 0; i < 3; i++) await ui.taste('Tab');
  await ui.taste('Enter');
  await ui.bildfolge();
  await ui.taste('Tab');
}

test('Nur ein ausdrücklich leerer anderer Platz bietet einen Start an.', async t => {
  const ui = await leerstartProbe(t, {
    onLeerenPlatzStarten: async () => ({ ok: true }),
    ladePlaetze: async () => [
      { platz: 1, belegt: false, wirklichLeer: true, version: null, geschrieben: null, region: null }, // aktiver Platz
      leereUebersicht[1],
      { platz: 3, belegt: false, version: null, geschrieben: null, region: null }, // kein positiver Leerbeleg
    ],
  });
  await oeffneLeerstartListe(ui);
  assert.equal(ui.fokus(), 'Auf Platz 2 neu starten');
  const aktionen = ui.wurzel.querySelectorAll('button').map(k => k.getAttribute('aria-label') ?? k.textContent);
  assert.deepEqual(aktionen, ['Zurück', 'Auf Platz 2 neu starten']);
});

test('Beim Laden und nach gescheiterter Übersicht bleibt der Start ausgeblendet.', async t => {
  let abweisen = () => {};
  const ui = await leerstartProbe(t, {
    onLeerenPlatzStarten: async () => ({ ok: true }),
    ladePlaetze: () => new Promise<NeuPlatzkopf[]>((_, reject) => {
      abweisen = () => reject(Error('Kein Zugriff'));
    }),
  });
  await oeffneLeerstartListe(ui);
  assert.match(ui.wurzel.textContent, /Spielstände werden gelesen/);
  assert.equal(ui.wurzel.querySelector('button[data-menue-fokus="neu-2"]'), null);
  await act(async () => { abweisen(); });
  assert.match(ui.wurzel.querySelector('[role="alert"]')?.textContent ?? '', /gerade nicht lesbar/);
  assert.equal(ui.wurzel.querySelector('button[data-menue-fokus="neu-2"]'), null);
});

test('Neu startet nur nach frischer Bestätigung. B und Escape brechen ab und bringen den Fokus zurück.', async t => {
  const ziele: Platz[] = [];
  let fertig: (wert: Awaited<ReturnType<PlatzFortsetzen>>) => void = () => {};
  const ui = await leerstartProbe(t, {
    onPlatzFortsetzen: async () => { assert.fail('Ein Neustart darf Fortsetzen nicht aufrufen'); },
    onLeerenPlatzStarten: platz => {
      ziele.push(platz);
      return new Promise(resolve => { fertig = resolve; });
    },
  });
  await oeffneLeerstartListe(ui);
  const ausloeser = 'Auf Platz 2 neu starten';
  assert.equal(ui.fokus(), ausloeser);
  for (const abbruch of ['Escape', 'Pad:B:tippen']) {
    await ui.down('Pad:A');
    const frage = ui.wurzel.querySelector('[role="alertdialog"]');
    assert.match(frage?.textContent ?? '', /Auf Platz 2 ein neues Spiel beginnen.*Spiel bleibt auf Platz 1/);
    assert.equal(ui.fokus(), 'Abbrechen');
    await ui.bildfolge();
    await ui.down('Pad:A', true);
    await ui.up('Pad:A');
    assert.deepEqual(ziele, []);
    await ui.taste(abbruch);
    assert.equal(ui.fokus(), ausloeser);
    assert.equal(ui.geschlossen(), 0);
    await ui.bildfolge();
  }
  await ui.taste('Enter');
  await ui.bildfolge();
  await ui.taste('Tab');
  assert.equal(ui.fokus(), 'Neues Spiel starten');
  await ui.down('Pad:A');
  assert.equal(ui.fokus(), 'Neues Spiel wird vorbereitet …');
  await ui.down('Pad:A', true);
  await ui.up('Pad:A');
  for (const taste of ['Escape', 'Pad:B:tippen', 'Pad:Start', 'Enter']) await ui.taste(taste);
  assert.deepEqual(ziele, [2]);
  assert.equal(ui.geschlossen(), 0);
  await act(async () => { fertig({ ok: true }); });
  await ui.taste('Escape');
  assert.equal(ui.fokus(), 'Neues Spiel wird vorbereitet …');
  assert.equal(ui.geschlossen(), 0);
  assert.deepEqual(ziele, [2]);
});

test('Eine konkurrierende Belegung wird angezeigt und der Rückweg liest den Platz neu.', async t => {
  const ziele: Platz[] = [];
  const ui = await leerstartProbe(t, {
    onLeerenPlatzStarten: async platz => {
      ziele.push(platz);
      return { ok: false, grund: 'Dieser Platz wurde inzwischen belegt.' };
    },
    onPlatzFortsetzen: async () => ({ ok: true }),
    ladePlaetze: async () => ziele.length
      ? leereUebersicht.map(k => k.platz === 2 ? { ...k, belegt: true, wirklichLeer: false, region: 'oental' } : k)
      : leereUebersicht,
  });
  await oeffneLeerstartListe(ui);
  await ui.taste('Enter');
  await ui.bildfolge();
  await ui.taste('Tab');
  await ui.taste('Enter');
  assert.deepEqual(ziele, [2]);
  assert.equal(ui.wurzel.querySelector('[role="alert"]')?.textContent, 'Dieser Platz wurde inzwischen belegt.');
  assert.equal(ui.fokus(), 'Abbrechen');
  await ui.bildfolge();
  await ui.taste('Pad:B:tippen');
  assert.equal(ui.fokus(), 'Zurück');
  assert.equal(ui.geschlossen(), 0);
  assert.equal(ui.wurzel.querySelector('button[data-menue-fokus="neu-2"]'), null);
  assert.ok(ui.wurzel.querySelector('button[data-menue-fokus="fortsetzen-2"]'));
});

test('Wenn der Zielplatz inzwischen der aktive Platz ist, wird der Callback nicht aufgerufen.', async t => {
  let quelle: Platz = 1;
  let aufrufe = 0;
  const ui = await leerstartProbe(t, {
    aktiverPlatz: () => quelle,
    onLeerenPlatzStarten: async () => { aufrufe++; return { ok: true }; },
  });
  await oeffneLeerstartListe(ui);
  await ui.taste('Enter');
  await ui.bildfolge();
  quelle = 2;
  await ui.taste('Tab');
  await ui.taste('Enter');
  assert.equal(aufrufe, 0);
  assert.match(ui.wurzel.querySelector('[role="alert"]')?.textContent ?? '', /Platzwahl hat sich geändert/);
  assert.equal(ui.fokus(), 'Zurück');
});

test('Der Leerstart benutzt seinen eigenen Callback auch bei vorhandenen internen Aktionen.', async t => {
  const ziele: Platz[] = [];
  const ui = await leerstartProbe(t, {
    onLeerenPlatzStarten: async platz => { ziele.push(platz); return { ok: true }; },
    spielstandAktionen: {
      neu: () => { assert.fail('Der Leerstart darf den bestehenden Ersetzen-Abruf nicht verwenden'); },
      loeschen: () => { assert.fail('Der Leerstart darf Löschen nicht aufrufen'); },
    },
    ladePlaetze: async () => leereUebersicht.map(k => k.platz === 3 ? {
      ...k, belegt: false, wirklichLeer: true, version: 3,
    } : k),
  });
  await oeffneLeerstartListe(ui);
  assert.ok(ui.wurzel.querySelector('button[data-menue-fokus="leerstart-2"]'));
  assert.equal(ui.wurzel.querySelector('button[data-menue-fokus="neu-2"]'), null);
  assert.equal(ui.wurzel.querySelector('button[data-menue-fokus="leerstart-3"]'), null);
  await ui.taste('Tab'); // Interne Neu- und Löschen-Knöpfe auf Platz 1 bleiben vorhanden.
  await ui.taste('Tab');
  assert.equal(ui.fokus(), 'Auf Platz 2 neu starten');
  await ui.taste('Enter');
  await ui.bildfolge();
  await ui.taste('Tab');
  await ui.taste('Enter');
  assert.deepEqual(ziele, [2]);
});

test('Ein Pad-Bild mit A und Start oder Steuerkreuz bestätigt keinen Spielstand.', async t => {
  const ziele: Array<[string, Platz]> = [];
  const ui = await leerstartProbe(t, {
    onLeerenPlatzStarten: async platz => {
      ziele.push(['neu', platz]);
      return { ok: false, grund: 'Start gescheitert.' };
    },
    onPlatzFortsetzen: async platz => {
      ziele.push(['fortsetzen', platz]);
      return { ok: false, grund: 'Wechsel gescheitert.' };
    },
  });
  const pad = await ui.startePad();
  const A = 0, B = 1, START = 9, HOCH = 12, RUNTER = 13;
  async function druck(taste: number) {
    await pad([taste]);
    await pad([]);
  }
  function dialog() { return ui.wurzel.querySelector('[role="alertdialog"]'); }

  await oeffneLeerstartListe(ui);
  await druck(A);
  assert.equal(ui.fokus(), 'Abbrechen');
  await druck(RUNTER);
  assert.equal(ui.fokus(), 'Neues Spiel starten');
  await pad([A, START]);
  assert.deepEqual(ziele, [], 'Start hat Vorrang vor A im selben Pad-Bild');
  assert.equal(dialog(), null);
  assert.equal(ui.fokus(), 'Auf Platz 2 neu starten');
  await pad([A], 4);
  assert.equal(dialog(), null, 'Gehaltenes A öffnet die Rückfrage nicht erneut');
  await pad([]);

  await druck(A);
  await druck(RUNTER);
  await pad([A, HOCH]);
  assert.deepEqual(ziele, [], 'A darf die alte Auswahl vor dem Fokusschritt nicht auslösen');
  assert.equal(ui.fokus(), 'Abbrechen');
  await pad([]);
  await druck(RUNTER);
  await pad([A], 6);
  assert.deepEqual(ziele, [['neu', 2]]);
  assert.equal(dialog()?.querySelector('[role="alert"]')?.textContent, 'Start gescheitert.');
  assert.equal(ui.fokus(), 'Abbrechen');
  await pad([]);
  await druck(B);
  assert.equal(dialog(), null);
  assert.equal(ui.fokus(), 'Zurück');
  assert.equal(ui.geschlossen(), 0);

  await ui.bildfolge();
  await druck(RUNTER);
  await druck(RUNTER);
  assert.equal(ui.fokus(), 'Platz 3 fortsetzen');
  await druck(A);
  await druck(RUNTER);
  assert.equal(ui.fokus(), 'Fortsetzen');
  await pad([A, START]);
  assert.deepEqual(ziele, [['neu', 2]]);
  assert.equal(dialog(), null);
  assert.equal(ui.fokus(), 'Platz 3 fortsetzen');
  await pad([]);
  await druck(A);
  await druck(RUNTER);
  await pad([A], 6);
  assert.deepEqual(ziele, [['neu', 2], ['fortsetzen', 3]]);
  assert.equal(dialog()?.querySelector('[role="alert"]')?.textContent, 'Wechsel gescheitert.');
  assert.equal(ui.fokus(), 'Abbrechen');
});

test('Kartenführung, Kulturenzeilen, Karte und Ziellegende sind einzelne Lesefokusse.', async t => {
  const wegtext = oentalWegtext('oental', {
    orte: ['dorf-wirt', 'werkstor'], fragmente: ['stauwehr', 'absetzbecken', 'oberstollen'],
    geheilt: [], regenten: [], besiegt: [], gefangen: [], gereinigt: [],
    beutel: { 'saatgut-rein': 1, 'katalysator-v3': 1 },
    auftraege: { 'das-stehende-wasser': 'abgeholt', 'was-im-stau-liegt': 'angenommen',
      'nach-vorher-schmecken': 'abgeholt', 'was-am-stollen-steht': 'abgeholt', 'was-der-tresen-weiss': 'angenommen' },
  });
  assert.equal(wegtext?.proben?.length, 3);
  const ui = await leerstartProbe(t, {}, {
    region: 'oental', wegtext, beutel: {}, fragmente: [], besuchteOrte: [],
    welt: {
      bbox: [47, 12, 47.01, 12.01], aufloesung: 1, hoehen: [[0]], hoeheMin: 0, hoeheMax: 0,
      biome: [['wiese']], flaechen: [], linien: [], gebaeude: [], wege: [], marker: [], attribution: '',
    },
    spieler: [0, 0], ziel: { x: 25, z: 30, name: 'Abholen · Der Wirt' },
    schalterImSpiel: true, onSchliessen: () => assert.fail('Ein Lesefokus schließt das Menü nicht.'),
  });
  for (let i = 0; i < 6; i++) await ui.taste('Tab');
  assert.equal(ui.fokus(), 'Menüinhalt');
  await ui.taste('Tab');
  assert.equal(ui.fokus(), wegtext?.titel);
  const beschrieben = (leseziel: string) => {
    const ids = ui.wurzel.querySelector(leseziel)?.getAttribute('aria-describedby');
    assert.ok(ids, leseziel);
    return ids.split(' ').map(id => {
      const beschreibung = ui.wurzel.querySelector(`[id="${id}"]`);
      assert.ok(beschreibung, id);
      return beschreibung.textContent;
    }).join(' ');
  };
  assert.equal(beschrieben('[id="karten-wegtext"]'), wegtext?.text);
  assert.match(beschrieben('canvas[aria-label="Regionskarte"]'), /Eingezeichnet.*Abholen · Der Wirt/);
  const pad = await ui.startePad();
  async function druck(taste: number) {
    await pad([taste]);
    await pad([]);
  }
  for (const zeile of wegtext?.proben ?? []) {
    await druck(15); // Rechts
    assert.equal(ui.fokus(), `${zeile.name} · ${zeile.hinweis}`);
    await druck(0); // A hat auf Lesefokus keine Klickaktion.
    assert.equal(ui.fokus(), `${zeile.name} · ${zeile.hinweis}`);
  }
  await druck(15);
  assert.equal(ui.fokus(), 'Regionskarte');
  await druck(15);
  assert.equal(ui.fokus(), 'Abholen · Der Wirt');
  await ui.taste('Enter');
  assert.equal(ui.fokus(), 'Abholen · Der Wirt');
  await druck(4); // LB funktioniert auch aus der Legende.
  assert.equal(ui.fokus(), 'Heft');
});

test('Scrolltasten bringen den Inhalt auch bei Überlauf des niedrigen Menürahmens ins Bild.', async t => {
  const ui = await leerstartProbe(t, {});
  const menue = ui.wurzel.querySelector('[role="dialog"]');
  const panel = ui.wurzel.querySelector('[data-menue-inhalt]');
  assert.ok(menue && panel);
  assert.equal(ui.fokus(), 'Karte');
  menue.clientHeight = 96;
  menue.scrollHeight = 218; // Reiter und Hinweis lassen dem Mindestlesefenster zu wenig Höhe.
  panel.clientHeight = 96;
  await ui.taste('Pad:Runter');
  assert.equal(ui.fokus(), 'Menüinhalt');
  assert.deepEqual(panel.sichtaufrufe, [{ block: 'nearest' }]);
  assert.ok(panel.scrollTop > 0);
  await ui.taste('Home');
  assert.equal(panel.scrollTop, 0);
  assert.equal(menue.style.overflowY, 'auto');
  assert.equal(panel.style.minHeight, '96px');

  menue.clientHeight = menue.scrollHeight;
  await ui.taste('PageDown');
  assert.equal(panel.sichtaufrufe.length, 2, 'Normale Fenster scrollen nur im Inhalt.');
});

test('Im echten Beutel bleiben Auswahl und Detail per Tastatur, Maus und Bestandswechsel erreichbar.', async t => {
  const ka: MenueProps = {
    region: 'oental', beutel: { kraeutersud: 2, tauchzeug: 1, chitinweste: 1, unbekannt: 5, harzverband: 0 },
    fragmente: [], besuchteOrte: [],
    welt: {
      bbox: [47, 12, 47.01, 12.01], aufloesung: 1, hoehen: [[0]], hoeheMin: 0, hoeheMax: 0,
      biome: [['wiese']], flaechen: [], linien: [], gebaeude: [], wege: [], marker: [], attribution: '',
    },
    spieler: [0, 0], onSchliessen() {},
  };
  const ui = await leerstartProbe(t, {}, ka);
  const knopf = (titel: string) => {
    const k = ui.wurzel.querySelectorAll('button').find(el => el.textContent.startsWith(titel));
    assert.ok(k, titel);
    return k;
  };
  const details = () => ui.wurzel.querySelector('[aria-label="Ausgewählter Gegenstand"]')!;
  const vorrat = () => {
    const liste = ui.wurzel.querySelector('[aria-label="Gegenstände"]');
    assert.ok(liste, 'Der Beutel bietet eine bedienbare Gegenstandsauswahl');
    return liste;
  };
  await ui.taste('Tab');
  assert.equal(ui.fokus(), 'Beutel');
  await ui.taste('Enter');
  assert.equal(vorrat().querySelectorAll('button').length, 3);
  assert.match(knopf('Kräutersud').textContent, /×2/);
  assert.match(details().textContent, /35.*vollen Lebens.*Sudflasche leer/);
  for (let i = 0; i < 10 && !ui.fokus()?.startsWith('Tauchzeug'); i++) await ui.taste('Tab');
  assert.match(ui.fokus() ?? '', /^Tauchzeug/);
  await ui.taste('Enter');
  assert.equal(knopf('Tauchzeug').getAttribute('aria-pressed'), 'true');
  assert.match(details().textContent, /Tauchen.*durch Besitz verfügbar/);
  await ui.klick(knopf('Chitinweste'));
  assert.match(ui.fokus() ?? '', /^Chitinweste/);
  assert.equal(knopf('Chitinweste').getAttribute('aria-pressed'), 'true');
  assert.match(details().textContent, /Schaden erlitten -15\s%.*Tempo zu Fuß.*-5\s%.*Nass bis zu 0,65\skg schwerer/);
  assert.equal(vorrat().parentNode?.getAttribute('class'), 'feldbuch-beutel');
  assert.match(FELDBUCH_CSS, /@media \(max-width: 36rem\)\s*\{\s*\.feldbuch-beutel \{\s*grid-template-columns: minmax\(0, 1fr\)/);
  assert.equal(details().getAttribute('tabindex'), '0');
  await ui.setzeMenue({ ...ka, beutel: { tauchzeug: 1, chitinweste: 1, kraeutersud: 1 } });
  assert.equal(knopf('Chitinweste').getAttribute('aria-pressed'), 'true');
  await ui.klick(knopf('Heft'));
  await ui.klick(knopf('Beutel'));
  assert.equal(knopf('Chitinweste').getAttribute('aria-pressed'), 'true');
  await ui.setzeMenue({ ...ka, beutel: { kraeutersud: 1 } });
  assert.equal(knopf('Kräutersud').getAttribute('aria-pressed'), 'true');
  await ui.setzeMenue({ ...ka, beutel: {} });
  assert.match(ui.wurzel.textContent, /Der Beutel ist leer/);
  assert.equal(ui.geschlossen(), 0);
});

test('Feldbuch hält Register getrennt von Spieloptionen und setzt den Lesebereich beim Wechsel zurück.', async t => {
  const ui = await leerstartProbe(t, {});
  const menue = ui.wurzel.querySelector('[role="dialog"]')!;
  const panel = ui.wurzel.querySelector('[data-menue-inhalt]')!;
  const register = ui.wurzel.querySelector('[aria-label="Feldbuchregister"]')!;
  const optionen = ui.wurzel.querySelector('[aria-label="Spieloptionen"]')!;
  assert.ok(menue && panel && register && optionen);
  assert.deepEqual(register.querySelectorAll('button').map(k => k.textContent), ['Karte', 'Beutel', 'Heft']);
  assert.deepEqual(optionen.querySelectorAll('button').map(k => k.textContent), ['Spielstände', 'Einstellungen']);
  assert.equal(register.querySelector('[aria-pressed="true"]')?.textContent, 'Karte');
  menue.scrollTop = 90;
  panel.scrollTop = 80;
  await ui.taste('Tab');
  await ui.taste('Enter');
  assert.equal(ui.fokus(), 'Beutel');
  assert.equal(register.querySelector('[aria-pressed="true"]')?.textContent, 'Beutel');
  assert.equal(menue.scrollTop, 0);
  assert.equal(panel.scrollTop, 0);
  await ui.klick(register.querySelector('button[data-menue-reiter="heft"]')!);
  assert.equal(register.querySelector('[aria-pressed="true"]')?.textContent, 'Heft');
  assert.equal(ui.geschlossen(), 0);
});

for (const fund of [tuerImSchlamm, dienstvorschrift]) {
  test(`Feldbuch ${fund.region}: echter Wegtext, Fundtext und Beutelauswahl bleiben über Registerwechsel verbunden`, async t => {
    const oental = fund.region === 'oental';
    const stand: Spielstand = {
      ...LEERER_STAND,
      region: fund.region,
      orte: oental ? ['dorf-wirt', 'werkstor'] : ['torfhuette-stecherin'],
      fragmente: oental ? ['stauwehr', 'absetzbecken', 'oberstollen', fund.id] : [fund.id],
      beutel: { harzverband: 1, kraeutersud: 2, ...(oental ? { 'saatgut-rein': 1, 'katalysator-v3': 1 } : {}) },
      auftraege: oental
        ? { 'das-stehende-wasser': 'abgeholt', 'was-im-stau-liegt': 'angenommen', 'nach-vorher-schmecken': 'abgeholt',
            'was-am-stollen-steht': 'abgeholt', 'was-der-tresen-weiss': 'angenommen' }
        : { 'die-karte-hinter-glas': 'angenommen' },
    };
    const wegtext = oental ? oentalWegtext(fund.region, stand) : fahlmoosKapitelweg(fund.region, stand);
    assert.ok(wegtext && wegtext.text.length >= 150);
    assert.ok(fund.text.length >= 280);
    const ui = await leerstartProbe(t, {}, {
      region: stand.region, wegtext, beutel: stand.beutel, fragmente: stand.fragmente, besuchteOrte: stand.orte,
      welt: {
        bbox: [47, 12, 47.01, 12.01], aufloesung: 1, hoehen: [[0]], hoeheMin: 0, hoeheMax: 0,
        biome: [['wiese']], flaechen: [], linien: [], gebaeude: [], wege: [], marker: [], attribution: '',
      },
      spieler: [0, 0], onSchliessen: () => assert.fail('Ein Registerwechsel schließt das Feldbuch nicht.'),
    });
    const panel = ui.wurzel.querySelector('[data-menue-inhalt]')!;
    const wegBeschreibung = () => panel.querySelector('[id="karten-wegbeschreibung"]')?.textContent;
    assert.equal(wegBeschreibung(), wegtext.text);
    assert.equal(ui.fokus(), 'Karte');
    const pad = await ui.startePad();
    const druck = async (taste: number) => { await pad([taste]); await pad([]); };
    await druck(5); // RB → Beutel
    assert.equal(ui.fokus(), 'Beutel');
    const sud = () => panel.querySelectorAll('button').find(knopf => knopf.textContent.startsWith('Kräutersud'))!;
    assert.notEqual(sud().getAttribute('aria-pressed'), 'true');
    await ui.klick(sud());
    assert.match(panel.querySelector('[aria-label="Ausgewählter Gegenstand"]')!.textContent, /35.*Sudflasche leer/);
    await druck(5); // RB → Heft
    assert.equal(ui.fokus(), 'Heft');
    const eintrag = panel.querySelectorAll('summary').find(knoten => knoten.textContent === fund.titel);
    assert.ok(eintrag);
    assert.equal(eintrag.parentNode?.querySelector('[class="feldbuch-hefttext"]')?.textContent, fund.text);
    await druck(4); // LB → erneut Beutel
    assert.equal(sud().getAttribute('aria-pressed'), 'true');
    assert.match(sud().textContent, /×2/);
    await druck(4); // LB → erneut Karte
    assert.equal(ui.fokus(), 'Karte');
    assert.equal(wegBeschreibung(), wegtext.text);
  });
}

test('Nach Leerstart-Abbruch und Escape schließt ein frischer Start-Akkord schon im ersten Rückkehrbild', async t => {
  const ui = await leerstartProbe(t, {
    onLeerenPlatzStarten: async () => assert.fail('Abbruch und Start-Akkord dürfen nichts schreiben'),
  });
  const pad = await ui.startePad();
  await oeffneLeerstartListe(ui);
  await ui.taste('Enter');
  assert.equal(ui.fokus(), 'Abbrechen');
  await ui.bildfolge();

  await pad([1]); // B tippen, dann bis zum fertig gerenderten Rückweg loslassen.
  await pad([], 3);
  assert.equal(ui.fokus(), 'Auf Platz 2 neu starten');
  await ui.taste('Escape');
  assert.equal(ui.fokus(), 'Spielstände');
  assert.equal(ui.geschlossen(), 0);

  await pad([0, 5, 9], 1); // A + RB + Start im ersten Bild nach Escape.
  assert.equal(ui.geschlossen(), 1);
  await pad([0, 5, 9], 1);
  await pad([]);
  assert.equal(ui.geschlossen(), 1, 'Gehaltenes Start darf nicht erneut schließen');
});

test('Direkte Pad-Events erreichen beim Blättern und Bestätigen keinen vorher gebundenen Weltlistener', async t => {
  const ui = await leerstartProbe(t, {});
  const pad = await ui.startePad();
  const druck = async (nr: number) => { await pad([nr], 1); await pad([]); };
  await druck(5); // RB → Beutel
  assert.equal(ui.fokus(), 'Beutel');
  await druck(0); // A auf dem Beutel-Register
  await druck(5); // RB → Heft
  assert.equal(ui.fokus(), 'Heft');
  assert.deepEqual(ui.weltdruecke, [], 'Die Weltspur muss schon vor dem abschließenden Start-Akkord leer sein');

  await pad([0, 5, 9], 1);
  assert.equal(ui.geschlossen(), 1);
  await pad([]);
  assert.deepEqual(ui.weltdruecke, [], 'Auch der abschließende Start-Akkord bleibt ausschließlich im Menü');
});

test('Der Talweg und der erste Lehrfund führen zur Steuerung, spätere Funde erhalten keinen Startverweis.', () => {
  const weg = oentalWegtext('oental', LEERER_STAND);
  assert.match(weg?.titel ?? '', /Talweg/);
  assert.match(weg?.text ?? '', /Kampf, Sprint und Kamera.*Feldbuch unter „Steuerung“/);
  assert.equal(istErsterLehrfund('hoftor-fahrweg'), true);
  assert.equal(istErsterLehrfund('halle-gabelung'), false);
  assert.equal(istErsterLehrfund(null), false);
});

test('Steuerung im Feldbuch zeigt geladene Umbelegungen und Modi; Pad erreicht Hilfe und den Auslöser.', async t => {
  const speicher = einstellungen();
  const rennenVorher = speicher.wert('rennen-modus');
  const blockVorher = speicher.wert('blocken-modus');
  await act(async () => {
    speicher.setze('rennen-modus', 'umschalten');
    speicher.setze('blocken-modus', 'halten');
  });
  setzeBelegung(ladeFreieBelegung({
    getItem: () => JSON.stringify({ version: 1, frei: {
      angriff_leicht: ['Digit7'], angriff_schwer: ['Digit8'], block: ['Digit9', 'Maus2'],
      rolle: ['Digit0'], rennen: ['ShiftRight'], zielen: ['KeyM'],
    } }),
    setItem() {},
  }));
  t.after(() => act(async () => {
    setzeBelegung({});
    speicher.setze('rennen-modus', rennenVorher);
    speicher.setze('blocken-modus', blockVorher);
  }));
  const ui = await leerstartProbe(t, {});
  const pad = await ui.startePad();
  const druck = async (nr: number) => { await pad([nr], 1); await pad([]); };
  assert.equal(ui.fokus(), 'Karte');
  await druck(14); // Links von Karte führt zum letzten Bedienziel im Feldbuchfuß.
  assert.equal(ui.fokus(), 'Steuerung');
  await druck(0);
  const anzeige = ui.wurzel.querySelector('[aria-labelledby="menue-steuerung"]');
  assert.ok(anzeige);
  assert.equal(ui.fokus(), 'Steuerung');
  const zeilen = anzeige.querySelectorAll('dt').map(titel => titel.parentNode?.textContent ?? '');
  assert.equal(zeilen.length, 10);
  assert.match(zeilen[0], /Leichter Angriff7 · Pad RB/);
  assert.match(zeilen[1], /Schwerer Angriff8 · Pad RT/);
  assert.match(zeilen[2], /Block9 · Rechte Maustaste · Pad LBHalten/);
  for (const [i, richtung] of ['oben', 'unten', 'links', 'rechts'].entries()) { // D832
    assert.match(zeilen[3 + i], new RegExp(`Linie ${richtung}.*Pad LB \\+ rechter Stick ${richtung}`));
  }
  assert.match(zeilen[7], /Rolle0 · Pad B antippen/);
  assert.match(zeilen[8], /SprintUmschalt rechts · Pad L3 \(linken Stick drücken\) · Pad B halten \(ab 0,3 s\)Umschalten/);
  assert.doesNotMatch(zeilen[8], /Umschalt links/);
  assert.match(zeilen[9], /Kamera zentrieren.*M · Pad R3/);
  assert.ok(aktionenVon('Digit7').includes('angriff_leicht'));
  assert.ok(!aktionenVon('KeyJ').includes('angriff_leicht'));
  assert.ok(aktionenVon('KeyM').includes('zielen'));

  await druck(13); // nächste lesbare Zeile
  assert.match(ui.fokus() ?? '', /Leichter Angriff/);
  await act(async () => {
    speicher.setze('rennen-modus', 'halten');
    speicher.setze('blocken-modus', 'umschalten');
  });
  assert.match(anzeige.textContent, /Sprint.*\(ab 0,3 s\)Halten/);
  assert.match(anzeige.textContent, /Block.*Pad LBUmschalten/);
  await druck(1);
  assert.equal(ui.wurzel.querySelector('[aria-labelledby="menue-steuerung"]'), null);
  assert.equal(ui.fokus(), 'Steuerung', 'B kehrt zum Feldbuch-Link zurück');
  assert.equal(ui.geschlossen(), 0);
});

test('Beutel: reale Auswahl mit Tastatur und Pad hält Liste und Detail getrennt sichtbar', async t => {
  const ui = await leerstartProbe(t, {}, {
    region: 'oental', beutel: { kraeutersud: 2, tauchzeug: 1, gleiter: 1 },
    fragmente: [], besuchteOrte: [],
    welt: {
      bbox: [47, 12, 47.01, 12.01], aufloesung: 1, hoehen: [[0]], hoeheMin: 0, hoeheMax: 0,
      biome: [['wiese']], flaechen: [], linien: [], gebaeude: [], wege: [], marker: [], attribution: '',
    },
    spieler: [0, 0], schalterImSpiel: true, onSchliessen: () => assert.fail('Ein Auswahlwechsel schließt das Menü nicht.'),
  });
  const panel = ui.wurzel.querySelector('[data-menue-inhalt]');
  assert(panel);
  panel.clientHeight = 220; // Kurze Inhaltsfläche einer 640 × 360 Ansicht.
  panel.clientWidth = 598;
  await ui.taste('Tab');
  assert.equal(ui.fokus(), 'Beutel');
  await ui.taste('Enter');
  const liste = panel.querySelector('[aria-label="Gegenstände"]');
  const detail = panel.querySelector('[data-menue-leseziel]');
  const vorschau = panel.querySelector('[class="feldbuch-beutelvorschau"]');
  assert(liste && detail);
  const anzahlFelder = liste.parentNode?.childNodes.length;
  assert.equal(panel.querySelector('img')?.getAttribute('src'), '/kraeutersud.webp');
  const [sud, taucher, flieger] = liste.querySelectorAll('button');
  assert(sud && taucher && flieger);
  liste.clientHeight = 90;
  liste.scrollHeight = 144;
  taucher.offsetTop = 48;
  flieger.offsetTop = 96;
  detail.clientHeight = 120;
  detail.scrollHeight = 290;

  // Die Navigation behält die bisherigen Links-/Rechts- und Bestätigungstasten.
  sud.focus();
  await ui.taste('ArrowRight');
  assert.equal(ui.fokus(), 'Tauchzeug×1');
  assert.equal(sud.getAttribute('aria-pressed'), 'true', 'Fokussieren wählt noch nichts aus');
  detail.scrollTop = 72;
  await ui.taste('Enter');
  assert.equal(taucher.getAttribute('aria-pressed'), 'true');
  assert.equal(ui.fokus(), 'Tauchzeug×1');
  assert.equal(liste.parentNode?.childNodes.length, anzahlFelder, 'Die Felderzahl bleibt ohne Bild gleich');
  assert(vorschau);
  assert.equal(detail.scrollTop, 0);
  assert.equal(liste.scrollTop, 6);
  assert.equal(panel.scrollTop, 0);
  assert.equal(panel.querySelector('[class="feldbuch-beutelvorschau"]'), vorschau);
  assert.equal(vorschau.querySelector('img'), null);
  assert.match(vorschau.textContent, /Vorrat1Pro Stück5\s?kg/);
  assert(detail.textContent.includes(tauchzeug.beschreibung));

  const pad = await ui.startePad();
  async function druck(taste: number) {
    await pad([taste]);
    await pad([]);
  }
  await druck(15); // Rechts
  await druck(0); // A
  assert.equal(flieger.getAttribute('aria-pressed'), 'true');
  assert.equal(ui.fokus(), 'Gleiter×1');
  assert.equal(liste.scrollTop, 54);
  assert.equal(panel.querySelector('[data-menue-leseziel]'), detail);
  assert(detail.textContent.includes(gleiter.beschreibung));
  await druck(15);
  assert.equal(ui.fokus(), 'Ausgewählter Gegenstand');
  await druck(13); // Runter scrollt den Text, ohne die Liste oder das Menü zu verschieben.
  assert(detail.scrollTop > 0);
  assert.equal(liste.scrollTop, 54);
  assert.equal(panel.scrollTop, 0);
  await ui.taste('Home');
  assert.equal(detail.scrollTop, 0);

  // Vom gewählten Gegenstand aus: Erst rollt die Liste, und wenn sie nicht weiter rollt, der abgeschnittene Text.
  flieger.focus();
  liste.scrollTop = 0;
  await ui.taste('End');
  assert.deepEqual([liste.scrollTop > 0, detail.scrollTop], [true, 0]);
  for (const weg of [() => ui.taste('ArrowDown'), () => ui.taste('PageDown'), () => ui.taste('End'), () => druck(13)]) {
    liste.scrollTop = liste.scrollHeight - liste.clientHeight;
    detail.scrollTop = 0;
    await weg();
    assert(detail.scrollTop > 0, `Der Text rollt nicht: ${weg}`);
    assert.equal(ui.fokus(), 'Gleiter×1');
    liste.scrollTop = 0;
    await ui.taste('Home');
    assert.equal(detail.scrollTop, 0);
  }
  liste.scrollTop = 54;
  detail.focus();

  await druck(14); // Links zum Gleiter.
  await druck(14);
  await druck(14);
  await druck(0);
  assert.equal(sud.getAttribute('aria-pressed'), 'true');
  assert.equal(liste.scrollTop, 0);
  assert.equal(vorschau.querySelector('img')?.getAttribute('src'), '/kraeutersud.webp');
  assert.equal(panel.querySelector('[aria-label="Gegenstände"]'), liste);
  assert.equal(panel.querySelector('[data-menue-leseziel]'), detail);
  assert.equal(ui.geschlossen(), 0);
});

test('Beutel reserviert dieselben drei Bereiche für Bild und Bestandsangaben in allen Anordnungen', () => {
  assert.match(FELDBUCH_CSS, /grid-template-areas: "liste vorschau detail";/);
  assert.match(FELDBUCH_CSS, /grid-template-areas: "liste vorschau" "liste detail";/);
  assert.match(FELDBUCH_CSS, /grid-template-areas: "liste" "vorschau" "detail";/);
  assert.match(FELDBUCH_CSS, /\.feldbuch-beutelliste, \.feldbuch-beuteldetail \{[^}]*overflow-y: auto;/);
  assert.match(FELDBUCH_CSS, /\.feldbuch-beutelvorschau \{\s*grid-area: vorschau;/);
});
