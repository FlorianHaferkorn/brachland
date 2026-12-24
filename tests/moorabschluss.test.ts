import assert from 'node:assert/strict';
import { after, test, type TestContext } from 'node:test';
import { registerHooks } from 'node:module';
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { Vector3 } from 'three';
import type { Kaempfer, Team } from '../src/engine/battle.js';
import type { KampfEnde } from '../src/ui/BattleScreen.js';
import { wildbegegnungsArt } from '../src/kampf/gegnerregister.js';
import { Auftrag, SpielstandDaten, SpielstandHuelle } from '../src/data/schema.js';
import { lage } from '../src/spiel/auftraege.js';
import { fahlmoosAuftragstaten } from '../src/spiel/fahlmoos-heilweg.js';
import { fahlmoosRueckmeldungAmOrt } from '../src/spiel/fahlmoos-rueckmeldung.js';
import { fehlende, regentenfortschritt, wildZustand } from '../src/spiel/heilung.js';
import { markenFassung } from '../src/spiel/marke.js';
import { neueRastschreibung } from '../src/spiel/rastschreibung.js';
import { AKTUELLE_VERSION, FORMAT, ladePlatz, schluessel, schreibePlatz, type Ablage, type Fassung, type Huelle } from '../src/spiel/speicherformat.js';
import { ergaenzeStand, LEERER_STAND, type Spielstand } from '../src/spiel/spielstand.js';
import { STANDARD_HELD } from '../src/spieler/held.js';
import { GEHEN } from '../src/spieler/tempo.js';
import { regentenAktionen } from '../src/ui/regentenEingabe.js';
import { vorkommenSaatId } from '../src/world/vorkommen-id.js';
import { ladeMoorfangwege, moorfangfolge } from '../tools/mess/moorfang.mjs';
import { abstand, GRENZEN, ladeMoorroute, ladeMoorweg, messeMoorsegment, type Punkt } from '../tools/mess/moorweg-probe.js';
import { fahreSpielweg } from '../tools/mess/spielweg.mjs';
import { bildeKreaturen } from '../tools/mess/wehrfang-probe.js';
import { liesKampfbild, wehrteam } from '../tools/mess/wehrkampf.mjs';
// @ts-expect-error Der Browserhelfer hat in diesem Kandidaten keine MJS-Typdeklaration.
import { fuehreBrutmutterkampf, fuehreMoorabschluss, moorabschlussWege } from '../tools/mess/moorabschluss.mjs';

interface Dokument {
  nodeType: number;
  activeElement: Knoten;
  hidden: boolean;
  body: Knoten;
  defaultView: EventTarget;
  createElement: (tag: string) => Knoten;
  createTextNode: (text: string) => Knoten;
}

/** Host-DOM nach der bestehenden Ressourcenprobe. Hier rendert das echte Rundenmenü. */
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

const welt = await ladeMoorweg();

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

async function kampfUI(t: TestContext, team: Team, gegner: Kaempfer, beutel: Record<string, number>) {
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
  await act(() => root.render(createElement(Kampfbildschirm, { team, gegner, seed: 33, fangbar: false, beutel,
    onEnde: ergebnis => { ende = ergebnis; },
    onVerbraucht: () => { throw Error('In dieser Folge wird kein Mittel aus dem Beutel benötigt.'); },
  })));
  const auftakt = alle(anker).find(k => k.nodeType === 1 && k.textContent === 'REGENT');
  if (auftakt) await act(() => auftakt.parentNode?.click());
  const druecke = async (text: string, wechsel = false) => {
    const knoepfe = alle(anker).filter(k => k.nodeName === 'button' && !k.attribute.has('disabled')
      && (wechsel ? k.firstChild?.firstChild?.textContent === text : k.textContent === text || k.firstChild?.textContent === text || k.textContent.startsWith(text + ' —')));
    assert.equal(knoepfe.length, 1, 'Eindeutiger aktiver Knopf ' + text);
    await act(() => knoepfe[0].click());
  };
  return {
    druecke, entsorge, ergebnis: () => ende,
    lies: () => liesKampfbild(anker.children[0] as unknown as Element),
  };
}


const { MIT_MODELL } = await import('../src/world/kreaturgestalt.js');
const regent = daten.REGENTEN.get('brutmutter')!;
const ort = daten.ORTE.get('torfhuette-stecherin')!;
const KERN = 'was-unter-dem-torf-bruetet';
const BERICHT = 'wenn-die-brutwaerme-nachlaesst';
const wege: { zumGelege: Punkt[]; zuHinterauer: Punkt[] } = moorabschlussWege();
const startGelege = wege.zuHinterauer[0];
const moorroute = ladeMoorroute();

function antritt(): Spielstand {
  return {
    ...structuredClone(LEERER_STAND), region: regent.region, held: STANDARD_HELD, position: [...startGelege],
    orte: [ort.id, 'torfstadel'], letzteZuflucht: 'torfstadel', marke: { ladung: 4 },
    beutel: { 'regelkarte-inkubator': 2, 'eiprobe-rein': 1, harzverband: 2 },
    auftraege: { 'die-karte-hinter-glas': 'abgeholt', 'ein-gelege-ohne-fahl': 'abgeholt', [BERICHT]: 'angenommen' },
    regenten: ['flussvater'], besiegt: ['regent:flussvater'], geheilt: ['flussvater'], talwandel: true,
    fragmente: ['diensthuette-hochrunst'], gereinigt: moorroute.abschnitte.filter(a => a.art === 'molch').map(a => a.id),
    gefangen: moorfangfolge.map(m => m.id),
    team: [{ kreatur: 'grathorn', stufe: 3, kp: 135, zustand: 'rein', erfahrung: 0 },
      ...moorfangfolge.map(m => ({ kreatur: 'sporenhahn', stufe: m.stufe, kp: m.kp, zustand: 'rein' as const, erfahrung: 0 }))],
  };
}

async function spielablage(anfang: Spielstand, vomWehr = false) {
  const datenbank = new Map<string, unknown>();
  const db: Ablage = {
    lies: async k => structuredClone(datenbank.get(k)),
    schreibe: async (k, wert) => { datenbank.set(k, structuredClone(wert)); },
    schluessel: async () => [...datenbank.keys()],
    sicherePaar: async (aktuell, rast, huelle, raste) => {
      datenbank.set(aktuell, structuredClone(huelle));
      if (raste || !datenbank.has(rast)) datenbank.set(rast, structuredClone(huelle));
    },
  };
  const schreiben = neueRastschreibung(async (s, o) => (await schreibePlatz(db, 1, s, o)).ok);
  const rastanfang = { ...anfang, team: vomWehr ? anfang.team : [], gefangen: vomWehr ? anfang.gefangen : [], position: [...welt.stadel] as [number, number] };
  await schreiben(rastanfang, { rast: true });
  await schreiben(anfang);
  const fassungen: Fassung[] = ['aktuell', 'rast'];
  const lies = async () => Promise.all(fassungen.map(async f => {
    // Der Browser liest die Hülle aus IndexedDB. Beim Laden können Altdaten
    // normalisiert werden. Das würde eine fehlende Auszahlung hier verdecken.
    const roh = await db.lies(schluessel(1, f));
    const huelle = SpielstandHuelle.parse(roh);
    assert.equal(huelle.format, FORMAT);
    assert.equal(huelle.version, AKTUELLE_VERSION);
    SpielstandDaten.parse(huelle.spiel);
    return roh as Huelle;
  }));
  const warte = async (passt: (hüllen: Huelle[]) => boolean, grund: string) => {
    const gelesen = await lies();
    assert(passt(gelesen), grund);
    return gelesen;
  };
  return { db, lies, schreiben, warte };
}

/** Nur die Spielersteuerung wird abgetastet. Tierlauf und Begegnung stammen aus der echten Szene. */
function fussweg(stand: () => Spielstand) {
  const frame = bildeKreaturen(MIT_MODELL);
  const position = new Vector3(startGelege[0], welt.hoehe(startGelege), startGelege[1]);
  let zeitMs = 0, blick = -.8, gehalten = false;
  const props: Parameters<ReturnType<typeof bildeKreaturen>>[0] = {
    vorkommen: welt.vorkommen,
    verbraucht: new Set([...stand().gefangen, ...stand().besiegt]),
    ziel: { current: { position } }, hoeheAn: (x, z) => welt.hoehe([x, z]), tiefeAn: (x, z) => welt.wasser([x, z]), kollision: welt.kollision,
    onBegegnung(v) {
      const s = stand();
      if (s.gereinigt.includes(v.id)) return false;
      const befallen = wildZustand(vorkommenSaatId(v.id), regent.befall, s.geheilt.includes(regent.id)) === 'befallen';
      assert.equal(wildbegegnungsArt(v.kreatur, regent.region, befallen, false, false), null,
        'Unerwartete Begegnung auf dem Gelegeweg: ' + v.id);
      return false;
    },
  };
  const punkt = (): [number, number] => [position.x, position.z];

  async function gehe(weg: readonly Punkt[]) {
    assert(abstand(punkt(), weg[0]) <= 1);
    let laenge = 0, maxTiefe = 0;
    for (const [i, ende] of weg.slice(1).entries()) {
      const m = messeMoorsegment(welt, weg[i], ende);
      assert(m.schub < .001 && m.tiefe < GRENZEN.waten && m.steigung <= GRENZEN.gefaelle);
      laenge += m.meter; maxTiefe = Math.max(maxTiefe, m.tiefe);
    }
    const punkte = [punkt(), ...weg.slice(1)];
    const halte = Object.fromEntries(punkte.slice(1).map((_, i) => [i + 1, { radius: .45 }]));
    const lauf = await fahreSpielweg({
      lies: () => ({ x: position.x, z: position.z, zeitMs }),
      vorwaerts: aktiv => { gehalten = aktiv; },
      drehen: px => { assert(!gehalten); blick -= px / 320; return px; },
      warten(ms) {
        const dt = Math.min(ms / 1000, .1);
        zeitMs += ms;
        if (gehalten) {
          const dx = -Math.sin(blick), dz = -Math.cos(blick);
          const voraus = welt.hoehe([position.x + GRENZEN.tastweite * dx, position.z + GRENZEN.tastweite * dz]);
          assert((voraus - position.y) / GRENZEN.tastweite <= GRENZEN.gefaelle);
          const soll: Punkt = [position.x + dx * GEHEN * dt, position.z + dz * GEHEN * dt];
          const neu = welt.kollision.schiebeRaus(...soll);
          assert(abstand(soll, neu) < .001 && welt.wasser(neu) < GRENZEN.waten);
          position.set(neu[0], welt.hoehe(neu), neu[1]);
        }
        frame(props, zeitMs / 1000, dt);
      },
    }, { blick, punkte, halte }, { abweichungM: .80 });
    assert(lauf.fertig && !gehalten && abstand(punkt(), weg.at(-1)!) <= .45, JSON.stringify(lauf.fehler));
    return { geplant: laenge, meter: lauf.gegangenM, maxTiefe };
  }

  return { punkt, gehe };
}

async function spieleRegent(t: TestContext, stand: Spielstand, vomWehr: boolean) {
  const team: Team = { kaempfer: stand.team.map(e => {
    const k = daten.baueKaempfer(e.kreatur, e.stufe, e.zustand);
    k.kp = e.kp;
    return k;
  }), aktiv: 0 };
  assert(regentenAktionen(regent, stand, false).includes('stellen'));
  const hud = await kampfUI(t, team, daten.baueRegent(regent.id), stand.beutel);
  try {
    assert.equal(hud.ergebnis(), undefined);
    const zuege: { aktion: string; kp: number }[] = await fuehreBrutmutterkampf(hud, vomWehr);
    const ende = hud.ergebnis();
    assert(ende === 'sieg');
    const ergebnis = regentenfortschritt(regent, stand, ende);
    assert(ergebnis);
    return { zuege, ergebnis, team: stand.team.map((e, i) => ({ ...e, kp: Math.max(0, team.kaempfer[i].kp) })) };
  } finally { await hud.entsorge(); }
}

after(() => welt.entsorge());

for (const vomWehr of [false, true]) test(vomWehr ? 'Ohne Moorfang vom Gelege bis zur gespeicherten Rückmeldung mit dem Wehrteam'
  : 'Nach dem fünften Fang folgen echter HUD-Sieg, Torfkern, spätere Heilung und bestätigte Rückmeldung', async t => {
  const fangwege = await ladeMoorfangwege();
  assert.deepEqual(fangwege.at(-1)?.punkte.at(-1), startGelege, 'Anschluss an das echte Ende des Fanglaufs');
  assert(abstand(startGelege, welt.gelege) < GRENZEN.gelege);
  assert(abstand(wege.zumGelege[0], welt.huette) < GRENZEN.ort);
  assert(abstand(wege.zumGelege[0], welt.huettengang) < GRENZEN.ort);

  let stand = antritt();
  if (vomWehr) {
    stand = {
      ...stand, geheilt: [],
      beutel: { ...LEERER_STAND.beutel, 'regelkarte-inkubator': 1, 'eiprobe-rein': 1 },
      auftraege: { 'die-karte-hinter-glas': 'abgeholt', 'ein-gelege-ohne-fahl': 'abgeholt', [KERN]: 'angenommen' },
      gefangen: wehrteam.slice(1).map(t => t.id!),
      team: wehrteam.map(({ kreatur, stufe, kp }) => ({ kreatur, stufe, kp, erfahrung: 0, zustand: 'rein' })),
    };
  }
  const a = await spielablage(stand, vomWehr), [, rast] = await a.lies(), weg = fussweg(() => stand);
  const schritte: string[] = [];
  const sichern = async (aenderung: Partial<Spielstand>) => {
    stand = { ...stand, ...aenderung, position: weg.punkt() };
    await a.schreiben(stand);
  };

  const abgeschlossen = await fuehreMoorabschluss({
    ...a, vomWehr,
    async kampf() {
      const sieg = await spieleRegent(t, stand, vomWehr);
      await sichern({ ...sieg.ergebnis, team: sieg.team });
      assert.deepEqual(fehlende(regent, stand), ['torfkern']);
      assert.deepEqual(regentenAktionen(regent, stand, false), []);
      schritte.push('Sieg');
      return sieg.zuege;
    },
    gehe: (p: Punkt[]) => weg.gehe(p),
    async besucheHinterauer(aufruf: (o: object) => Promise<Spielstand>) {
      assert(abstand(weg.punkt(), welt.huette) < GRENZEN.ort && abstand(weg.punkt(), welt.huettengang) < GRENZEN.ort);
      return aufruf({
        async druecke(roh: unknown, knopf: 'Annehmen' | 'Abschließen') {
          const a = Auftrag.parse(roh);
          assert.equal(a.geber, ort.id);
          const tatsache = lage(a, stand.auftraege, fahlmoosAuftragstaten(regent.region, stand));
          assert.equal(tatsache, knopf === 'Annehmen' ? 'offen' : 'erfuellt');
          const beutel = { ...stand.beutel };
          if (knopf === 'Abschließen') {
            for (const [id, n] of Object.entries(a.belohnung)) beutel[id] = (beutel[id] ?? 0) + n;
          }
          await sichern({ beutel, auftraege: { ...stand.auftraege, [a.id]: knopf === 'Annehmen' ? 'angenommen' : 'abgeholt' } });
          schritte.push(knopf + ' ' + a.id);
        },
        warteAufAntwort: (text: string) => assert.equal(fahlmoosRueckmeldungAmOrt(ort.id, stand), text),
      });
    },
    async heile() {
      assert(abstand(weg.punkt(), welt.gelege) < GRENZEN.gelege);
      assert.deepEqual(regentenAktionen(regent, stand, false), ['umschreiben']);
      const heilung = regentenfortschritt(regent, stand, 'umschreiben');
      assert(heilung);
      await sichern(heilung);
      assert.equal(regentenfortschritt(regent, stand, 'umschreiben'), null);
      schritte.push('Umschreiben');
    },
  });

  assert.deepEqual(schritte, vomWehr
    ? ['Sieg', 'Abschließen ' + KERN, 'Umschreiben', 'Annehmen ' + BERICHT, 'Abschließen ' + BERICHT]
    : ['Sieg', 'Annehmen ' + KERN, 'Abschließen ' + KERN, 'Umschreiben', 'Abschließen ' + BERICHT]);
  assert.equal(abgeschlossen.zuege.length, vomWehr ? 11 : 16);
  assert.equal(abgeschlossen.zuege.at(-1).kp, 0);
  assert.equal(markenFassung(abgeschlossen.sieg), markenFassung(antritt()) + 2);
  assert.deepEqual(abgeschlossen.bericht.marke, antritt().marke);
  assert.deepEqual(abgeschlossen.bericht.beutel, vomWehr ? LEERER_STAND.beutel : { 'regelkarte-inkubator': 1, harzverband: 2 });
  assert.equal(abgeschlossen.bericht.auftraege[BERICHT], 'abgeholt');
  assert.deepEqual(abgeschlossen.bericht.geheilt, vomWehr ? ['brutmutter'] : ['flussvater', 'brutmutter']);
  assert.deepEqual((await a.lies())[1], rast);
  const geladen = await ladePlatz(a.db, 1, ergaenzeStand);
  assert.equal(geladen.art, 'geladen');
  assert.deepEqual(geladen.stand, abgeschlossen.bericht);
  t.diagnostic(JSON.stringify({ zuege: abgeschlossen.zuege, hin: abgeschlossen.zurProbe,
    zurueck: abgeschlossen.zumHeilen, meldung: abgeschlossen.zumBericht, position: geladen.stand.position,
    regenten: geladen.stand.regenten, geheilt: geladen.stand.geheilt,
    teamKP: geladen.stand.team.map(e => e.kp), beutel: geladen.stand.beutel }));
});

test('Abweichende Gegner-KP stoppen die Eingabe vor Weiter', async () => {
  const gedrueckt: string[] = [];
  await assert.rejects(fuehreBrutmutterkampf({
    lies: () => ({ gegner: regent.name, kp: gedrueckt.length ? 484 : 500, max: 500, ende: null }),
    druecke: (name: string) => gedrueckt.push(name),
  }), /Unerwartete Gegnerkarte/);
  assert.deepEqual(gedrueckt, ['Plattenstoß']);
});

test('Sieg mit veränderter Rast, falscher Position oder vorweggenommener Heilung stoppt', async () => {
  for (const [fehler, erwartung] of [
    ['rast', /letzte Rastfassung/],
    ['position', /Gespeicherte Position verfehlt/],
    ['fruehheilung', /Unerwartete Änderung an geheilt/],
    ['team', /Gespeicherte Team-KP/],
  ] as const) {
    const stand = antritt(), a = await spielablage(stand);
    const sieg = regentenfortschritt(regent, stand, 'sieg');
    assert(sieg);
    let aufbruch = false;
    await assert.rejects(fuehreMoorabschluss({
      ...a,
      async kampf() {
        await a.schreiben({
          ...stand, ...sieg,
          team: fehler === 'team' ? stand.team : stand.team.map((e, i) => ({ ...e, kp: i < 5 ? 0 : e.kp })),
          position: fehler === 'position' ? [...welt.huette] : stand.position,
          geheilt: fehler === 'fruehheilung' ? [...stand.geheilt, regent.id] : stand.geheilt,
        }, { rast: fehler === 'rast' });
        return [];
      },
      gehe: () => { aufbruch = true; },
    }), erwartung);
    assert(!aufbruch);
  }
});

test('Ein bestätigter Torfkern-Auftrag ohne tatsächliche Probe führt nicht zur Heilung', async () => {
  let stand = antritt();
  const a = await spielablage(stand);
  const sieg = regentenfortschritt(regent, stand, 'sieg');
  assert(sieg);
  let wegeGegangen = 0, geheilt = false;
  await assert.rejects(fuehreMoorabschluss({
    ...a,
    async kampf() {
      stand = { ...stand, ...sieg, team: stand.team.map((e, i) => ({ ...e, kp: i < 5 ? 0 : e.kp })) };
      await a.schreiben(stand);
      return [];
    },
    gehe(weg: readonly Punkt[]) {
      wegeGegangen++;
      stand = { ...stand, position: [...weg.at(-1)!] };
    },
    besucheHinterauer: (arbeit: (o: object) => Promise<Spielstand>) => arbeit({
      async druecke(roh: unknown, knopf: 'Annehmen' | 'Abschließen') {
        const auftrag = Auftrag.parse(roh);
        assert.equal(auftrag.id, KERN);
        stand = { ...stand, auftraege: { ...stand.auftraege, [KERN]: knopf === 'Annehmen' ? 'angenommen' : 'abgeholt' } };
        // Nachgestellter Speicherfehler: Die Abholung steht im Beleg, die Belohnung fehlt.
        await a.schreiben(stand);
      },
    }),
    heile: () => { geheilt = true; },
  }), /Unerwartete Änderung an beutel/);
  assert.equal(wegeGegangen, 1);
  assert(!geheilt);
});
