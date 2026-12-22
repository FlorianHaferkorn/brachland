import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import { registerHooks } from 'node:module';
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import type { Kaempfer, Team } from '../src/engine/battle.js';
import type { KampfEnde } from '../src/ui/BattleScreen.js';
import { wildbegegnungsArt } from '../src/kampf/gegnerregister.js';
import { ladeOentalAntritt, messeOentalSegment } from '../tools/mess/oental-antritt-probe.js';
import { lage } from '../src/spiel/auftraege.js';
import { reviereBeiRast } from '../src/spiel/fahlmoos-zuwanderung.js';
import { regentenfortschritt, regentenlage, wildZustand } from '../src/spiel/heilung.js';
import { neueRastschreibung } from '../src/spiel/rastschreibung.js';
import { FLUSSVATER_PROTOKOLL, protokollNachAnsprache } from '../src/spiel/regentenprotokoll.js';
import { ladePlatz, oeffne, schluessel, schreibePlatz, type Ablage, type Fassung } from '../src/spiel/speicherformat.js';
import { LEERER_STAND, ergaenzeStand, type Spielstand } from '../src/spiel/spielstand.js';
import { regentenAktionen } from '../src/ui/regentenEingabe.js';
import { vorkommenSaatId } from '../src/world/vorkommen-id.js';
import { ladeWehrvorkommen } from '../tools/mess/wehrkampf-daten.js';
import {
  fangeWehrtier, fuehreWehrkampf, istErsteWehrrast, liesKampfbild,
  pruefeSiegstand, pruefeSpaetheilung, wehrteam, wehrweg,
} from '../tools/mess/wehrkampf.mjs';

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
  readonly style = {};
  readonly attribute = new Map<string, string>();
  readonly childNodes: Knoten[] = [];
  parentNode: Knoten | null = null;
  nodeValue: string | null = null;

  constructor(readonly nodeName: string, readonly ownerDocument: Dokument, readonly nodeType = 1) { super(); }

  get tagName() { return this.nodeName.toUpperCase(); }
  get localName() { return this.nodeName.toLowerCase(); }
  get children(): Knoten[] { return this.childNodes.filter(k => k.nodeType === 1); }
  get childElementCount() { return this.children.length; }
  querySelectorAll(tag: string) { return alle(this).slice(1).filter(k => k.nodeName === tag); }
  querySelector(tag: string) { return this.querySelectorAll(tag)[0] ?? null; }
  get firstChild() { return this.childNodes[0] ?? null; }
  get isConnected(): boolean { return this === this.ownerDocument.body || !!this.parentNode?.isConnected; }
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

  click() {
    if (this.attribute.has('disabled')) return;
    const event = Object.assign(new Event('click', { bubbles: true, cancelable: true }), { button: 0 });
    Object.defineProperty(event, 'target', { value: this });
    this.ownerDocument.body.firstChild?.dispatchEvent(event);
  }
}

const welt = await ladeOentalAntritt();
const daten = await import('../src/data/inhalte.js');
// Die normale Komponente bleibt unverändert. Ohne Bild-Prop wird ihre
// dekorative Bühne nicht benötigt. Der Stub meldet jeden Render als Fehler.
const grafik = registerHooks({
  load(url, kontext, weiter) {
    if (!url.endsWith('/src/ui/Kampfbuehne.tsx')) return weiter(url, kontext);
    return { format: 'module', source: 'export function Kampfbuehne(){throw Error("Unerwartete Bühne");}', shortCircuit: true };
  },
});
const { Kampfbildschirm } = await import('../src/ui/BattleScreen.js').finally(() => grafik.deregister());

function alle(k: Knoten): Knoten[] { return [k, ...k.childNodes.flatMap(alle)]; }

async function kampfUI(t: TestContext, team: Team, gegner: Kaempfer, seed: number, beutel: Record<string, number> = {}) {
  const fenster = Object.assign(new EventTarget(), { HTMLIFrameElement: class {} });
  const dokument = Object.assign(new EventTarget(), {
    nodeType: 9, defaultView: fenster, hidden: false,
    createElement: (tag: string): Knoten => new Knoten(tag, dokument),
    createTextNode: (text: string): Knoten => Object.assign(new Knoten('#text', dokument, 3), { nodeValue: text }),
  }) as unknown as EventTarget & Dokument;
  dokument.body = dokument.activeElement = dokument.createElement('body');
  Object.assign(fenster, { document: dokument });
  const dom = { document: dokument, window: fenster, IS_REACT_ACT_ENVIRONMENT: true };
  const globals = globalThis as Record<string, unknown>;
  const alt = Object.getOwnPropertyDescriptors(globals);
  Object.assign(globals, dom);
  const anker = dokument.body.appendChild(dokument.createElement('div'));
  const root = createRoot(anker as unknown as Element);
  let ende: KampfEnde | undefined;
  let gemountet = true;
  const entsorge = async () => {
    if (!gemountet) return;
    gemountet = false;
    await act(() => root.unmount());
    for (const name of Object.keys(dom)) {
      if (alt[name]) Object.defineProperty(globals, name, alt[name]);
      else delete globals[name];
    }
  };
  t.after(entsorge);
  await act(() => root.render(createElement(Kampfbildschirm, { team, gegner, seed, beutel,
    fangbar: !gegner.phasen, onEnde: ergebnis => { ende = ergebnis; },
    onVerbraucht: id => { beutel[id]--; },
  })));
  const auftakt = alle(anker).find(k => k.nodeType === 1 && k.textContent === 'REGENT');
  if (auftakt) await act(() => auftakt.parentNode?.click());
  const druecke = async (text: string) => {
    const knoepfe = alle(anker).filter(k => k.nodeName === 'button' && !k.attribute.has('disabled')
      && (k.textContent === text || k.firstChild?.textContent === text || k.textContent.startsWith(text + ' —')));
    assert.equal(knoepfe.length, 1, 'Eindeutiger aktiver Knopf ' + text);
    await act(() => knoepfe[0].click());
  };
  return {
    druecke, entsorge, ergebnis: () => ende,
    lies: () => liesKampfbild(anker.children[0] as unknown as Element),
  };
}


function pruefablage() {
  const daten = new Map<string, unknown>();
  const ablage: Ablage = {
    lies: async key => structuredClone(daten.get(key)),
    schreibe: async (key, wert) => { daten.set(key, structuredClone(wert)); },
    schluessel: async () => [...daten.keys()],
    sicherePaar: async (aktuell, rast, huelle, raste) => {
      daten.set(aktuell, structuredClone(huelle));
      if (raste || !daten.has(rast)) daten.set(rast, structuredClone(huelle));
    },
  };
  return {
    ablage,
    speichere: neueRastschreibung(async (stand, opt) => (await schreibePlatz(ablage, 1, stand, opt)).ok),
    async lies(art: Fassung) {
      const gelesen = oeffne(await ablage.lies(schluessel(1, art)), ergaenzeStand);
      assert(gelesen.art === 'ok', 'Gültige ' + art + '-Fassung erwartet');
      return gelesen.huelle.spiel;
    },
  };
}

function kulturbelohnungen(vorher: Spielstand) {
  // D660. Das Lesen der drei Fundstücke ist die CPU-Vorstufe zur regulären Abgabe.
  const auftragsIds = ['nach-vorher-schmecken', 'was-am-stollen-steht', 'was-der-tresen-weiss'];
  const stand = { ...vorher, fragmente: [...vorher.fragmente], auftraege: { ...vorher.auftraege }, beutel: { ...vorher.beutel } };
  for (const id of auftragsIds) {
    const auftrag = daten.AUFTRAEGE.find(a => a.id === id);
    assert(auftrag?.ziel.art === 'finde');
    assert.equal(lage(auftrag, stand.auftraege, stand), 'offen');
    stand.auftraege[id] = 'angenommen';
    assert.equal(lage(auftrag, stand.auftraege, stand), 'angenommen');
    stand.fragmente.push(auftrag.ziel.fragment);
    assert.equal(lage(auftrag, stand.auftraege, stand), 'erfuellt');
    for (const [gegenstand, menge] of Object.entries(auftrag.belohnung)) {
      stand.beutel[gegenstand] = (stand.beutel[gegenstand] ?? 0) + menge;
    }
    stand.auftraege[id] = 'abgeholt';
  }
  return stand;
}

test('Zwei normale Fänge, acht Eingaben gegen den Flussvater, erste Saalrast, spätere Heilung', async t => {
  const r = daten.REGENTEN.get('flussvater');
  const saal = daten.ORTE.get('terrasse-saal');
  assert(r && saal?.art === 'zuflucht' && saal.region === r.region);
  const a = pruefablage();
  const vorbereitet: Spielstand = { ...LEERER_STAND, fragmente: ['stauwehr'] };
  const team: Team = { kaempfer: [daten.baueKaempfer('grathorn', 3, 'rein')], aktiv: 0 };
  const wild = await ladeWehrvorkommen(daten);
  for (const tier of wehrteam.slice(1)) {
    const v = wild.find(v => vorkommenSaatId(v.id) === tier.id);
    assert(v && tier.punkt && tier.name);
    assert.equal(v.kreatur, tier.kreatur);
    assert.equal(v.stufe, tier.stufe);
    assert(Math.hypot(v.position[0] - tier.punkt[0], v.position[2] - tier.punkt[1]) < .02);
    assert(daten.KREATUREN.get(v.kreatur)?.fangbar);
    assert.equal(wildbegegnungsArt(v.kreatur, r.region, false, true, false), 'runde');
    const zustand = wildZustand(vorkommenSaatId(v.id), r.befall, false);
    assert.equal(zustand, 'rein');
    const gegner = daten.baueKaempfer(v.kreatur, v.stufe, zustand);
    const ui = await kampfUI(t, team, gegner, vorkommenSaatId(v.id).length * 7919 + v.stufe);
    await fangeWehrtier(ui, { name: tier.name, kp: tier.kp });
    assert.equal(ui.ergebnis(), 'gefangen');
    team.kaempfer.push(daten.baueKaempfer(v.kreatur, v.stufe, gegner.zustand));
    vorbereitet.gefangen = [...vorbereitet.gefangen, v.id];
    await ui.entsorge();
  }
  const standteam = () => team.kaempfer.map(k => {
    const { kreatur, stufe } = daten.ausKaempferId(k.id);
    return { kreatur, stufe, zustand: k.zustand, kp: k.kp, erfahrung: 0 };
  });
  const saalPosition = (await wehrweg({ zurZuflucht: true, position: [1076, 880], blick: 0 })).punkte.at(-1) as [number, number];
  const vorSieg = { ...vorbereitet, region: r.region, letzteZuflucht: saal.id, team: standteam() };
  const reguliereRast = {
    rast: true, schliesstTalwandelAb: true,
    berechneReviere: (s: Spielstand) => reviereBeiRast(daten.REVIERWELT, daten.REVIERREGELN, s, r.id),
  };
  assert.deepEqual(regentenAktionen(r, vorSieg, true), ['stellen', 'vorbereitung-beenden']);
  await a.speichere({ ...vorSieg, position: saalPosition }, reguliereRast);
  const alteRast = await a.lies('rast');
  assert.notEqual(alteRast.talwandel, true);
  assert.equal(alteRast.reviere.rasten, 1);
  const amWehr: Spielstand = { ...alteRast, position: [1076, 880] };
  await a.speichere(amWehr);

  const gegner = daten.baueRegent(r.id);
  const ui = await kampfUI(t, team, gegner, 33, { ...amWehr.beutel });
  const zuege = await fuehreWehrkampf({
    lies: ui.lies,
    druecke: async name => {
      assert.equal(ui.ergebnis(), undefined, 'Ohne Weiter gab es noch keinen Abschluss');
      await ui.druecke(name);
    },
  });
  assert.equal(zuege.length, 8);
  t.diagnostic('Beobachtete Gegner-KP: ' + [zuege[0].vorher, ...zuege.map(z => z.danach)].join(' → '));
  // Derselbe bestätigte UI-Wert steuert beendeRegent in Main.
  const ende = ui.ergebnis();
  assert.equal(ende, 'sieg');
  const sieg = regentenfortschritt(r, amWehr, ende);
  assert(sieg);
  await ui.entsorge();
  await a.speichere({ ...amWehr, ...sieg, team: standteam() });
  const nachSieg = await a.lies('aktuell');
  pruefeSiegstand(amWehr, nachSieg);
  assert.deepEqual(nachSieg.beutel, amWehr.beutel);
  assert.deepEqual(await a.lies('rast'), alteRast);

  for (const k of team.kaempfer) k.kp = k.maxKp;
  await a.speichere({ ...nachSieg, position: saalPosition, team: standteam() }, reguliereRast);
  const rast = await a.lies('rast');
  assert(istErsteWehrrast(rast, nachSieg));
  assert.deepEqual(await a.lies('aktuell'), rast);

  assert.equal(regentenlage(r, rast), 'unvollstaendig');
  assert.equal(regentenfortschritt(r, rast, 'umschreiben'), null);
  const vorHeilung = kulturbelohnungen({ ...rast, position: amWehr.position });
  assert.deepEqual(regentenAktionen(r, vorHeilung, false), ['umschreiben']);
  await a.speichere(vorHeilung);
  const heile = regentenfortschritt(r, vorHeilung, 'umschreiben');
  assert(heile);
  await a.speichere({ ...vorHeilung, ...heile });
  const geladen = await ladePlatz(a.ablage, 1, ergaenzeStand);
  assert(geladen.art === 'geladen');
  pruefeSpaetheilung(vorHeilung, geladen.stand, r.reinkulturen);
  assert.deepEqual(await a.lies('rast'), rast);
  assert.equal(regentenfortschritt(r, geladen.stand, 'umschreiben'), null);
  assert.equal(protokollNachAnsprache(geladen.stand, r, true), FLUSSVATER_PROTOKOLL.id);
});

test('Der unverstärkte Starter endet regulär in Niederlage und eine spätere Rast kann die erste nicht vortäuschen', async t => {
  const team: Team = { kaempfer: [daten.baueKaempfer('grathorn', 3, 'rein')], aktiv: 0 };
  const ui = await kampfUI(t, team, daten.baueRegent('flussvater'), 33);
  await assert.rejects(() => fuehreWehrkampf(ui), /Unerwarteter Bildschirmzustand/);
  assert.equal(ui.lies().ende, 'Niederlage');
  assert.equal(ui.ergebnis(), undefined);
  await ui.druecke('Weiter');
  assert.equal(ui.ergebnis(), 'niederlage');
  const sieg = { ...LEERER_STAND, regenten: ['flussvater'], besiegt: ['regent:flussvater'] };
  const rast = { ...sieg, letzteZuflucht: 'terrasse-saal', talwandel: true };
  assert.equal(istErsteWehrrast(rast, sieg), false, 'Marker ohne neue Rast genügt nicht');
  assert.equal(istErsteWehrrast({ ...rast, reviere: { ...rast.reviere, rasten: 2 } }, sieg), false, 'Zweite Rast genügt nicht');
});

test('Saal und Wehr verbinden beide Laufrichtungen mit denselben bestehenden Stützpunkten', async () => {
  const hin = await wehrweg({ zurZuflucht: true, position: [1076, 880], blick: 0 });
  const saal = hin.punkte.at(-1);
  assert(saal);
  const rueck = await wehrweg({ zurZuflucht: false, position: saal, blick: 1 });
  assert.equal(hin.punkte.length, 47);
  assert.deepEqual(hin.punkte.slice().reverse(), rueck.punkte);
  assert.deepEqual(hin.punkte[1], [1072, 872]);
  assert.equal(hin.halte[46].id, 'terrasse-saal');
  assert.equal(rueck.halte[46].id, 'flussvater');
  await assert.rejects(wehrweg({ zurZuflucht: true, position: [1078, 880], blick: 0 }), /Ausgangspunkt/);
});

test('Wehr–Saal: beide Richtungen mit lokalen Trittflächen, Wasser und Kollision', async t => {
  const weg = await wehrweg({ zurZuflucht: true, position: [1076, 880], blick: 0 });
  const netz = welt.trittnetze(weg.punkte);
  try {
    assert(netz.bandnetze > 0 && netz.strassenkoerper > 0);
    assert.deepEqual(welt.kampfkontakte(weg.punkte), []);
    for (const punkte of [weg.punkte, weg.punkte.slice().reverse()]) {
      const messe = (puffer: number) => punkte.slice(1).map((b, i) => messeOentalSegment(welt, punkte[i], b, puffer, .25, true));
      const korridor = messe(.95), laufmitte = messe(0);
      assert(Math.max(...korridor.map(m => m.schub)) < .01);
      assert(Math.max(...korridor.map(m => m.tiefe)) < 1.35);
      assert(Math.max(...laufmitte.map(m => m.steil)) < Math.tan(40 * Math.PI / 180));
      t.diagnostic(JSON.stringify({
        start: punkte[0], meter: korridor.reduce((n, m) => n + m.meter, 0),
        maxTiefe: Math.max(...korridor.map(m => m.tiefe)),
        maxHangLaufmitte: Math.atan(Math.max(...laufmitte.map(m => m.steil))) * 180 / Math.PI,
        maxHangKorridor: Math.atan(Math.max(...korridor.map(m => m.steil))) * 180 / Math.PI,
      }));
    }
    const saal = welt.pruefeOrtsradius('terrasse-saal', weg.punkte[46]);
    assert(saal && saal.maxTagsueber + .9 < weg.halte[46].aktionsradius);
  } finally { netz.entsorge(); }
});
