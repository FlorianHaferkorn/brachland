import assert from 'node:assert/strict';
import { aktionenVon, setzeBelegung } from '../src/spieler/eingabe.js';
import { PAD_KNOEPFE, starteGamepad } from '../src/spieler/gamepad.js';
import { FundtextEingabe } from '../src/ui/fundtextEingabe.js';
import { OrtsEingabe, ortsFokus, ortsTastenhinweis } from '../src/ui/ortsEingabe.js';
import { MenueSchalter } from '../src/ui/menueSchalter.js';

function probe(art: 'zuflucht' | 'bewohner', mitMenue = false) {
  const events = new EventTarget();
  const eingabe = new OrtsEingabe();
  const fund = new FundtextEingabe();
  const welt: string[] = [];
  const taten: string[] = [];
  let aktiv: unknown;
  let nah = true;
  let blockiert = false;
  let offen = false;
  let nummer = 0;
  let rahmen = new Map<number, FrameRequestCallback>();
  const fenster = {
    requestAnimationFrame(fn: FrameRequestCallback) { rahmen.set(++nummer, fn); return nummer; },
    cancelAnimationFrame(id: number) { rahmen.delete(id); },
  };
  const bild = () => {
    const laeufe = rahmen;
    rahmen = new Map();
    for (const fn of laeufe.values()) fn(nummer);
  };
  const knopf = (name: string, ausloesen: () => void, disabled = false, erster = false) => ({
    name, disabled, hidden: false, tabIndex: 0, dataset: erster ? { ortFokus: 'anfang' } : {},
    click: ausloesen,
    focus() { aktiv = this; },
  });
  const schliessen = () => { eingabe.schliesst(); offen = false; taten.push('schliessen'); };
  const oeffner = knopf('Ort', () => {
    if (fund.istAktiv() || !eingabe.beginne()) return;
    offen = true;
    taten.push(art === 'zuflucht' ? 'Zuflucht öffnen' : 'Ansprechen');
  });
  const schluss = knopf('Schließen', schliessen);
  const raste = knopf('Rasten', () => { taten.push('rasten'); eingabe.schliesst(); offen = false; }, false, true);
  const annahme = knopf('Annehmen', () => taten.push('Annehmen'));
  const schmiede = knopf('Schmiede', () => taten.push('Schmiede'), true);
  const fokus = ortsFokus(() => art === 'zuflucht' ? [schmiede, raste, schluss] : [annahme, schluss], () => aktiv);
  const commit = () => {
    if (offen) {
      fokus.anfang();
      eingabe.sichtbar(fenster);
    } else {
      eingabe.verborgen();
      if (nah) oeffner.focus();
    }
  };
  const menue = new MenueSchalter();
  const menueAnfragen: boolean[] = [];
  const menueLos = mitMenue ? menue.binde(events, {
    frei: () => !fund.istAktiv() && !eingabe.aktiv(), setzeOffen: offen => menueAnfragen.push(offen),
  }) : () => {};
  const fundLos = fund.binde(events, () => taten.push('Fund schließen'));
  const ortLos = eingabe.binde(events, {
    fundAktiv: () => fund.istAktiv(), kannOeffnen: () => nah && !blockiert,
    oeffne: oeffner.click, schliesse: schliessen, fokus,
  });
  events.addEventListener('keydown', e => welt.push(`runter:${(e as KeyboardEvent).code}`));
  events.addEventListener('keyup', e => welt.push(`hoch:${(e as KeyboardEvent).code}`));

  const taste = (code: string, option: { repeat?: boolean; shiftKey?: boolean; ctrlKey?: boolean } = {}, art = 'keydown') => {
    const e = Object.assign(new Event(art, { cancelable: !code.startsWith('Pad:') }), { code, ...option });
    events.dispatchEvent(e);
    return e.defaultPrevented;
  };
  const hoch = (code: string) => taste(code, {}, 'keyup');
  const druck = (code: string, option?: { shiftKey?: boolean; ctrlKey?: boolean }) => { taste(code, option); hoch(code); };
  return {
    events, welt, taten, taste, hoch, druck, commit, bild, fund, eingabe, oeffner, raste, schluss, annahme, menue, menueAnfragen,
    fokus: () => aktiv, blockiere: () => { blockiert = true; }, verliereOrt: () => { nah = false; },
    fundZulassen() { fund.oeffne('Fund'); fund.nachSichtbaremBild('Fund', fenster); bild(); bild(); },
    entfernen() { menueLos(); fundLos(); ortLos(); },
  };
}

// Tastatur: F öffnet die Zuflucht. Erst die gesonderte Eingabe am fokussierten Knopf rastet.
{
  const p = probe('zuflucht');
  assert.equal(p.taste('KeyF'), true);
  p.taste('KeyF', { repeat: true });
  assert.deepEqual(p.taten, ['Zuflucht öffnen']);
  p.commit();
  assert.equal(p.fokus(), p.raste);
  p.bild();
  p.druck('Enter');
  assert.deepEqual(p.taten, ['Zuflucht öffnen'], 'Direkt beim Öffnen folgt keine Rast');
  p.bild();
  p.druck('Tab');
  assert.equal(p.fokus(), p.schluss);
  p.druck('Tab', { shiftKey: true });
  assert.equal(p.fokus(), p.raste, 'Deaktivierte Schmiede wird übersprungen');
  p.druck('Space');
  p.commit();
  assert.equal(p.fokus(), p.oeffner);
  assert.deepEqual(p.taten, ['Zuflucht öffnen', 'rasten']);
  assert.ok(p.welt.every(e => e.startsWith('hoch:')), 'Kein Waffenwechsel, Sprung oder Wiederöffnen');
}

// Controller: X spricht an, D-Pad wählt und A bestätigt einmal. Start schließt vor dem Menü.
{
  const p = probe('bewohner');
  p.druck('Pad:X');
  p.commit();
  p.bild();
  p.bild();
  assert.equal(p.fokus(), p.annahme);
  p.druck('Pad:Runter');
  assert.equal(p.fokus(), p.schluss);
  p.druck('Pad:Runter');
  assert.equal(p.fokus(), p.annahme);
  p.druck('Pad:A');
  p.druck('Pad:B:tippen');
  p.taste('Pad:Start');
  p.commit();
  p.taste('Pad:Start', { repeat: true });
  p.hoch('Pad:Start');
  assert.equal(p.fokus(), p.oeffner);
  assert.deepEqual(p.taten, ['Ansprechen', 'Annehmen', 'schliessen']);
  assert.ok(p.welt.every(e => e.startsWith('hoch:')), 'Pad A springt nicht, B rollt nicht und Start erreicht das Menü nicht');
}

// Echte Gamepad-Abfrage mit synthetischen Browserereignissen. Kein Browser oder Canvas erforderlich.
{
  const p = probe('zuflucht', true);
  const buttons = PAD_KNOEPFE.map(() => ({ pressed: false, value: 0 }));
  const pad = { buttons, mapping: 'standard', connected: true, axes: [0, 0, 0, 0] };
  let naechstes: FrameRequestCallback | undefined;
  class Tastendruck extends Event {
    readonly code: string;
    readonly repeat = false;
    constructor(art: string, init: KeyboardEventInit) { super(art, init); this.code = init.code ?? ''; }
  }
  const attrs = {
    window: p.events, navigator: { getGamepads: () => [pad] }, KeyboardEvent: Tastendruck,
    requestAnimationFrame: (fn: FrameRequestCallback) => { naechstes = fn; return 1; },
  };
  const vorher = Object.entries(attrs).map(([name]) => [name, Object.getOwnPropertyDescriptor(globalThis, name)] as const);
  try {
    for (const [name, value] of Object.entries(attrs)) Object.defineProperty(globalThis, name, { value, configurable: true });
    const bild = (...gedrueckt: (typeof PAD_KNOEPFE)[number][]) => {
      buttons.forEach((b, i) => { b.pressed = gedrueckt.includes(PAD_KNOEPFE[i]); });
      const fn = naechstes;
      assert.ok(fn);
      fn(performance.now());
    };
    starteGamepad(() => ({ totzoneLinks: 0.1, totzoneRechts: 0.1 }));
    p.events.dispatchEvent(new Event('gamepadconnected'));
    bild('X');
    p.commit();
    bild('X', 'A');
    p.bild();
    p.bild();
    bild('A');
    assert.deepEqual(p.taten, ['Zuflucht öffnen'], 'A aus dem Öffnungsbild bleibt blockiert, solange es gehalten wird');
    bild();
    bild('A');
    p.commit();
    bild('A');
    bild();
    assert.deepEqual(p.taten, ['Zuflucht öffnen', 'rasten']);
    assert.equal(p.fokus(), p.oeffner);

    bild('X');
    p.commit();
    p.bild();
    p.bild();
    bild('A', 'Runter');
    assert.deepEqual(p.taten, ['Zuflucht öffnen', 'rasten', 'Zuflucht öffnen'],
      'Richtung vor A im selben Pad-Bild: keine Rast am alten Fokus');
    assert.equal(p.fokus(), p.schluss);
    bild('A');
    assert.equal(p.taten.at(-1), 'Zuflucht öffnen', 'Gehaltenes A betätigt den neuen Fokus nicht');
    bild();
    bild('A');
    p.commit();
    bild();

    bild('X');
    p.commit();
    p.bild();
    p.bild();
    bild('A', 'Start');
    assert.deepEqual(p.taten, ['Zuflucht öffnen', 'rasten', 'Zuflucht öffnen', 'schliessen',
      'Zuflucht öffnen', 'schliessen'], 'Start schließt statt einer Bestätigung am alten Fokus');
    p.commit();
    bild();
    assert.equal(p.fokus(), p.oeffner);
    assert.ok(p.welt.every(e => e.startsWith('hoch:')));

    // Gleicher Poller, jetzt die Capture-Kette wie in Main mit Start, Fund und Ort.
    p.welt.length = 0;
    bild('A', 'X');
    p.commit();
    p.bild();
    p.bild();
    bild('A');
    assert.equal(p.taten.at(-1), 'Zuflucht öffnen');
    assert.equal(p.fokus(), p.raste);
    bild();
    bild('B');
    bild('B', 'Start');
    p.commit();
    bild('B', 'Start');
    bild();
    const ortAktionen = p.welt.filter(e => e.startsWith('runter:'));
    assert.equal(p.fokus(), p.oeffner);
    assert.deepEqual(p.menueAnfragen, [], 'Der Start-Druck schließt nur den Ort');

    p.welt.length = 0;
    p.fundZulassen();
    bild('B');
    bild('B', 'A');
    assert.equal(p.taten.at(-1), 'Fund schließen');
    p.fund.verborgen(); // Commit nach dem Schließen
    bild('B', 'A');
    bild();
    const fundAktionen = p.welt.filter(e => e.startsWith('runter:'));
    assert.deepEqual({ ortAktionen, fundAktionen }, { ortAktionen: [], fundAktionen: [] },
      'Öffnen mit A+X darf keinen Sprung puffern. Ein in Ort oder Fund begonnenes B darf nach dem Schließen nicht rollen.');

    bild('A'); // Frische Flanken in der Welt.
    bild();
    bild('B');
    bild();
    assert.deepEqual(p.welt.filter(e => e.startsWith('runter:')), ['runter:Pad:A', 'runter:Pad:B:tippen']);
    bild('Start');
    assert.deepEqual(p.menueAnfragen, [true], 'Frisches Start öffnet das Feldbuch');
    p.menue.nachCommit(true);
    bild('Start');
    bild();
    bild('A', 'Start');
    assert.deepEqual(p.menueAnfragen, [true, false], 'Start schließt ausschließlich das Feldbuch');
    p.menue.nachCommit(false);
    bild('A');
    bild();
    assert.deepEqual(p.welt.filter(e => e.startsWith('runter:')), ['runter:Pad:A', 'runter:Pad:B:tippen']);

    p.verliereOrt();
    p.welt.length = 0;
    bild('A', 'X');
    bild();
    assert.deepEqual(p.welt.filter(e => e.startsWith('runter:')), ['runter:Pad:A', 'runter:Pad:X'],
      'Ohne erreichbares Ortsangebot behalten A und X ihren Weltpfad');
  } finally {
    for (const [name, attr] of vorher) {
      if (attr) Object.defineProperty(globalThis, name, attr);
      else Reflect.deleteProperty(globalThis, name);
    }
  }
}

// F vom Kampf bleibt verfügbar, wenn kein Ortsangebot freigegeben ist. Escape ohne Ort bleibt beim Menü.
{
  const p = probe('zuflucht');
  p.blockiere();
  p.druck('KeyF');
  p.druck('Escape');
  assert.ok(aktionenVon('KeyF').includes('reinigen'));
  assert.ok(p.welt.includes('runter:KeyF'));
  assert.ok(p.welt.includes('runter:Escape'));
  assert.deepEqual(p.taten, []);
}
{
  const p = probe('zuflucht');
  p.verliereOrt();
  p.druck('Pad:X');
  assert.ok(p.welt.includes('runter:Pad:X'));
  assert.deepEqual(p.taten, []);
}

// Ein bereits gedrücktes A wird nach dem Öffnen nicht zur Rast. Escape ohne Wiederholungsleck.
{
  const p = probe('zuflucht');
  p.taste('Pad:A');
  p.druck('Pad:X');
  p.commit();
  p.bild();
  p.bild();
  p.taste('Pad:A');
  p.hoch('Pad:A');
  p.taste('Escape');
  p.commit();
  p.taste('Escape', { repeat: true });
  p.hoch('Escape');
  assert.deepEqual(p.taten, ['Zuflucht öffnen', 'schliessen']);
  assert.deepEqual(p.welt.filter(e => e.startsWith('runter:')), ['runter:Pad:A']);
}

// F und Pad X überholen einen aktiven Fund nicht. Pad A erreicht ausschließlich den Fund.
{
  const p = probe('zuflucht');
  p.fundZulassen();
  p.druck('KeyF');
  p.druck('Pad:X');
  p.druck('Pad:A');
  assert.deepEqual(p.taten, ['Fund schließen']);
  assert.ok(!p.welt.includes('runter:Pad:A'));
  p.fund.verborgen();
  p.druck('KeyF');
  assert.deepEqual(p.taten, ['Fund schließen', 'Zuflucht öffnen']);
}

// Freie Belegung wird ausgewertet und angezeigt. Modifizierte Browser-Tasten bleiben frei.
{
  const p = probe('bewohner');
  try {
    setzeBelegung({ interagieren: ['KeyN'] });
    assert.equal(ortsTastenhinweis(), 'N / Pad X');
    p.druck('KeyF');
    p.druck('KeyN', { ctrlKey: true });
    assert.deepEqual(p.taten, []);
    p.druck('KeyN');
    assert.deepEqual(p.taten, ['Ansprechen']);
    p.entfernen();
    p.druck('Enter');
    assert.ok(p.welt.includes('runter:Enter'));
  } finally { setzeBelegung({}); }
}
console.log('Ortsinteraktionen: Öffnen, Fokus, Rasten, Ansprechen, Menü-/Fundvorrang und Eingabekanten geprüft');
