import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { setzeBelegung } from '../src/spieler/eingabe.js';
import { FundtextEingabe } from '../src/ui/fundtextEingabe.js';
import { OrtsEingabe, ortsFokus, ortsTastenhinweis } from '../src/ui/ortsEingabe.js';
import { ReiseEingabe, ortsOderReiseknopf, sichtbaresReiseangebot } from '../src/ui/reiseEingabe.js';
import { Reisedialog } from '../src/ui/Reisedialog.js';

const angebot = { nach: 'fahlmoos', text: 'Dahinter liegt das Fahlmoos.' };
const anderesAngebot = { nach: 'oental', text: 'Dahinter liegt das Œntal.' };
assert.equal(sichtbaresReiseangebot(angebot, angebot.text, false), angebot);
assert.equal(sichtbaresReiseangebot(angebot, 'Ein anderer Hinweis', false), null);
assert.equal(sichtbaresReiseangebot(angebot, angebot.text, true), null, 'Ein anderer Kontext hat Vorrang');

function probe() {
  const events = new EventTarget();
  const ort = new OrtsEingabe();
  const reise = new ReiseEingabe();
  const fund = new FundtextEingabe();
  const navigationen: string[] = [];
  const weltTasten: string[] = [];
  let aktiv: unknown;
  let frage = false;
  let regent = false;
  let ortSichtbar = false;
  let ortBesuche = 0;
  let nummer = 0;
  let bilder = new Map<number, FrameRequestCallback>();
  const fenster = {
    requestAnimationFrame(fn: FrameRequestCallback) { bilder.set(++nummer, fn); return nummer; },
    cancelAnimationFrame(id: number) { bilder.delete(id); },
  };
  const bild = () => {
    const laeufe = bilder;
    bilder = new Map();
    for (const fn of laeufe.values()) fn(nummer);
  };
  const sichtbar = () => sichtbaresReiseangebot(angebot, angebot.text, regent || ortSichtbar || fund.istAktiv());
  const knopf = (click: () => void, erster = false) => ({
    disabled: false, hidden: false, tabIndex: 0, dataset: erster ? { ortFokus: 'anfang' } : {},
    click, focus() { aktiv = this; },
  });
  const auf = knopf(() => { if (sichtbar() && reise.oeffne(angebot, () => ort.beginne())) frage = true; });
  const ortsknopf = knopf(() => { ortBesuche++; });
  const abbrechen = knopf(() => {
    if (!reise.abbrechen()) return;
    ort.schliesst();
    frage = false;
  }, true);
  const reisen = knopf(() => {
    const aktuell = sichtbar();
    if (aktuell) reise.bestaetige(aktuell, ort.bereit(), nach => {
      ort.schliesst();
      navigationen.push(nach);
    });
  });
  const fokus = ortsFokus(() => [abbrechen, reisen], () => aktiv);
  const aktionsknopf = () => ortsOderReiseknopf(ortSichtbar ? ortsknopf : null, !frage && sichtbar() ? auf : null, null);
  fund.binde(events, () => fund.verborgen());
  ort.binde(events, {
    fundAktiv: () => fund.istAktiv(),
    kannOeffnen: () => !!aktionsknopf(), oeffne: () => aktionsknopf()?.click(),
    schliesse: abbrechen.click, fokus,
  });
  events.addEventListener('keydown', e => weltTasten.push((e as KeyboardEvent).code));
  const sende = (art: string, code: string, repeat = false) =>
    events.dispatchEvent(Object.assign(new Event(art, { cancelable: !code.startsWith('Pad:') }), { code, repeat }));
  const druck = (code: string) => { sende('keydown', code); sende('keyup', code); };
  const commit = () => {
    if (!frage) { ort.verborgen(); auf.focus(); return; }
    fokus.anfang();
    ort.sichtbar(fenster, () => { reisen.disabled = false; });
    reisen.disabled = true;
  };
  return {
    reise, fund, ort, reisen, abbrechen, auf, sende, druck, commit, bild, navigationen, weltTasten,
    fokus: () => aktiv, frage: () => frage, ortBesuche: () => ortBesuche,
    setzeRegent: (nah: boolean) => { regent = nah; }, zeigeOrt: () => { ortSichtbar = true; },
    oeffneFund: () => { fund.oeffne('Fund'); fund.nachSichtbaremBild('Fund', fenster); bild(); bild(); },
  };
}

// Maus: Doppelklick auf den Öffner und selbst ein zu früher Bestätigungsklick lösen keine Reise aus.
{
  const p = probe();
  p.auf.click();
  p.auf.click();
  p.commit();
  assert.equal(p.fokus(), p.abbrechen, 'Abbrechen erhält den Anfangsfokus');
  p.reisen.click();
  p.bild();
  p.reisen.click();
  assert.deepEqual(p.navigationen, []);
  p.bild();
  p.reisen.click();
  p.reisen.click();
  p.druck('Enter');
  p.druck('Pad:A');
  assert.deepEqual(p.navigationen, ['fahlmoos']);
}

// Die aktuelle Tastenbelegung gilt. Eingabe direkt nach dem Öffnen wählt Abbrechen; keine Navigation.
{
  const p = probe();
  try {
    setzeBelegung({ interagieren: ['KeyN'] });
    assert.equal(ortsTastenhinweis(), 'N / Pad X');
    p.druck('KeyF');
    assert.equal(p.frage(), false);
    p.druck('KeyN');
    p.commit();
    p.bild();
    p.bild();
    p.druck('Enter');
    p.commit();
    assert.equal(p.frage(), false);
    assert.equal(p.fokus(), p.auf);
    assert.deepEqual(p.navigationen, []);
    p.druck('KeyN');
    p.commit();
    p.bild();
    p.bild();
    p.druck('Tab');
    p.druck('Enter');
    assert.deepEqual(p.navigationen, ['fahlmoos']);
    assert.ok(!p.weltTasten.includes('Tab'), 'Kein Waffenwechsel im Dialog');
  } finally { setzeBelegung({}); }
}

// X vom Pad öffnet. Ein im Öffnungsframe gedrücktes A muss erst losgelassen werden.
{
  const p = probe();
  p.sende('keydown', 'Pad:X');
  p.commit();
  p.sende('keydown', 'Pad:A');
  p.bild();
  p.bild();
  p.sende('keydown', 'Pad:A', true);
  assert.equal(p.fokus(), p.abbrechen);
  p.sende('keyup', 'Pad:X');
  p.sende('keyup', 'Pad:A');
  p.druck('Pad:Runter');
  assert.equal(p.fokus(), p.reisen);
  p.sende('keydown', 'Pad:A');
  p.sende('keydown', 'Pad:A', true);
  p.sende('keyup', 'Pad:A');
  p.druck('Pad:A');
  assert.deepEqual(p.navigationen, ['fahlmoos']);
  assert.deepEqual(p.weltTasten, []);
}

// Esc und Start abbrechen, ohne das Menü zu erreichen. Nearby Ortsangebot gewinnt vor der Reise.
for (const schliessen of ['Escape', 'Pad:Start']) {
  const p = probe();
  p.druck('Pad:X');
  p.commit();
  p.bild();
  p.bild();
  p.druck(schliessen);
  p.commit();
  assert.equal(p.fokus(), p.auf);
  assert.deepEqual(p.navigationen, []);
  assert.ok(!p.weltTasten.includes(schliessen));
  p.zeigeOrt();
  p.druck('KeyF');
  assert.equal(p.ortBesuche(), 1);
  assert.equal(p.frage(), false);
}

// Fund, Regent, ungültiges Angebot und Wiederherstellung: kein spontaner Reiseabschluss.
{
  const p = probe();
  p.oeffneFund();
  p.druck('Pad:X');
  assert.equal(p.frage(), false);
  p.druck('Pad:A');
  p.setzeRegent(true);
  p.druck('KeyF');
  assert.equal(p.frage(), false);
  p.setzeRegent(false);
  p.druck('KeyF');
  p.commit();
  p.bild();
  p.bild();
  p.setzeRegent(true);
  p.reisen.click();
  assert.deepEqual(p.navigationen, []);
  p.reise.zuruecksetzen();
  assert.equal(p.reise.bestaetige(angebot, true, nach => p.navigationen.push(nach)), false);
}
{
  const reise = new ReiseEingabe();
  assert.equal(reise.oeffne(angebot, () => true), true);
  assert.equal(reise.bestaetige(anderesAngebot, true, () => assert.fail('Fremdes Angebot')), false);
  assert.equal(reise.bestaetige({ ...angebot }, true, () => assert.fail('Erneuertes Angebot')), false);
  assert.equal(reise.abbrechen(), true);
  assert.equal(reise.bestaetige(angebot, true, () => assert.fail('Abgebrochenes Angebot')), false);
}

// Tageszeitregler bleibt im normalen HUD bedienbar und kann die Reise nicht öffnen.
{
  const tageszeit = { closest: (query: string) => query.includes('input') ? ({} as Element) : null };
  assert.equal(ortsOderReiseknopf(null, 'Reise', tageszeit), null);
  assert.equal(ortsOderReiseknopf('Ort', 'Reise', null), 'Ort');
  assert.equal(ortsOderReiseknopf(null, 'Reise', null), 'Reise');
}

// Die tatsächliche UI kennzeichnet den Dialog und lässt „Reisen“ bis zur Freigabe deaktiviert.
{
  const html = renderToStaticMarkup(createElement(Reisedialog, {
    ref: null, ziel: 'Fahlmoos', bereit: false, reist: false, onAbbrechen() {}, onReisen() {},
  }));
  assert.match(html, /role="dialog"/);
  assert.match(html, /Ins Fahlmoos reisen\?/);
  assert.match(html, /data-ort-fokus="anfang"[^>]*>Abbrechen<\/button>/);
  assert.match(html, /<button[^>]*disabled[^>]*>Reisen<\/button>/);
}

console.log('Reiseangebot: getrennte Bestätigung, Fokus, Abbruch, Tastenpriorität und Einmal-Übergabe geprüft');
