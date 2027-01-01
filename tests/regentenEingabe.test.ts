import './alteregel.js';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import flussvater from '../content/regenten/flussvater.json';
import brutmutter from '../content/regenten/brutmutter.json';
import { regentenfortschritt, type Regentenstand } from '../src/spiel/heilung.js';
import { protokollNachAnsprache } from '../src/spiel/regentenprotokoll.js';
import { FundtextEingabe } from '../src/ui/fundtextEingabe.js';
import { OrtsEingabe, ortsFokus } from '../src/ui/ortsEingabe.js';
import { RegentenDialog } from '../src/ui/RegentenDialog.js';
import { RegentenEingabe, regentenAktionen, type Regentenaktion, type RegentenAuswahl } from '../src/ui/regentenEingabe.js';

const voll = (r = flussvater) => Object.fromEntries(r.reinkulturen.map(id => [id, 1]));
assert.deepEqual(regentenAktionen(flussvater, {}, false), ['stellen', 'vorbereiten']);
assert.deepEqual(regentenAktionen(flussvater, { beutel: voll() }, true), ['stellen', 'reinigen', 'vorbereitung-beenden']);
// Bibel §6 gilt für jeden Regenten: stellen oder mit vollständigem Satz reinigen (D807).
assert.deepEqual(regentenAktionen(brutmutter, {}, false), ['stellen', 'vorbereiten']);
assert.deepEqual(regentenAktionen(brutmutter, { beutel: voll(brutmutter) }, false), ['stellen', 'reinigen', 'vorbereiten']);
assert.deepEqual(regentenAktionen(flussvater, { besiegt: ['regent:flussvater'], beutel: voll() }, false), ['umschreiben']);
assert.deepEqual(regentenAktionen(flussvater, { regenten: ['flussvater'] }, false), []);
assert.deepEqual(regentenAktionen(flussvater, { geheilt: ['flussvater'] }, false), []);

function probe(vorgabe: Regentenstand = { beutel: voll() }) {
  const events = new EventTarget();
  const ort = new OrtsEingabe();
  const regent = new RegentenEingabe();
  const fund = new FundtextEingabe();
  const handlungen: string[] = [];
  const durchgelassen: string[] = [];
  let stand = { ...vorgabe, fragmente: [] as string[] };
  let nah = true;
  let overlay = false;
  let ortsangebot = false;
  let aktiv: unknown;
  let auswahl: RegentenAuswahl | null = null;
  let vorbereitung = false;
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
  const knopf = (click: () => void, erster = false) => ({
    disabled: false, hidden: false, tabIndex: 0, dataset: erster ? { ortFokus: 'anfang' } : {},
    click, focus() { aktiv = this; },
  });
  const auf = knopf(() => { if (nah && !overlay && !fund.istAktiv()) auswahl = regent.oeffne(flussvater.id, () => ort.beginne()); });
  const ortsknopf = knopf(() => handlungen.push('Ort'));
  const protokoll = knopf(() => {
    const id = protokollNachAnsprache(stand, flussvater, nah && !ort.aktiv() && !fund.istAktiv());
    if (id) { handlungen.push('Protokoll'); fund.oeffne(id); }
  });
  const wahl = (aktion: Regentenaktion, token: RegentenAuswahl | null) => {
    if (!regentenAktionen(flussvater, stand, vorbereitung).includes(aktion)) return;
    if (!regent.ausloesen(token, nah && !overlay && !fund.istAktiv() && (token ? ort.bereit() : !ort.aktiv()))) return;
    if (token) { ort.schliesst(); auswahl = null; }
    handlungen.push(aktion);
    if (aktion === 'reinigen' || aktion === 'umschreiben') {
      stand = { ...stand, ...regentenfortschritt(flussvater, stand, aktion) };
    }
    if (aktion === 'vorbereiten') vorbereitung = true;
    if (aktion === 'vorbereitung-beenden') vorbereitung = false;
  };
  const schliessen = () => {
    if (regent.abbrechen()) { ort.schliesst(); auswahl = null; }
  };
  const abbrechen = knopf(schliessen, true);
  let optionen: ReturnType<typeof knopf>[] = [];
  const fokus = ortsFokus(() => [...optionen, abbrechen], () => aktiv);
  const aktionsknopf = () => ortsangebot ? ortsknopf : !nah || overlay || auswahl ? null :
    protokollNachAnsprache(stand, flussvater, nah) ? protokoll : auf;
  fund.binde(events, () => fund.verborgen());
  ort.binde(events, {
    fundAktiv: () => fund.istAktiv(), kannOeffnen: () => !!aktionsknopf(), oeffne: () => aktionsknopf()?.click(),
    schliesse: schliessen, fokus,
  });
  events.addEventListener('keydown', e => durchgelassen.push((e as KeyboardEvent).code));
  const sende = (art: string, code: string, repeat = false) =>
    events.dispatchEvent(Object.assign(new Event(art, { cancelable: !code.startsWith('Pad:') }), { code, repeat }));
  const druck = (code: string) => { sende('keydown', code); sende('keyup', code); };
  let vorigeBildplanung: (() => void) | undefined;
  const commit = () => {
    vorigeBildplanung?.();
    regent.nachCommit();
    if (!auswahl) { ort.verborgen(); aktionsknopf()?.focus(); return; }
    const token = auswahl;
    optionen = regentenAktionen(flussvater, stand, vorbereitung).map(aktion => knopf(() => wahl(aktion, token)));
    fokus.anfang();
    vorigeBildplanung = ort.sichtbar(fenster);
  };
  return {
    handlungen, durchgelassen, ort, fund, auf, abbrechen, wahl, commit, bild, sende, druck,
    auswahl: () => auswahl, fokus: () => aktiv, stand: () => stand,
    leereBeutel: () => { stand = { ...stand, beutel: {} }; },
    meldeNah: (wert: boolean) => { if (!wert) schliessen(); nah = wert; },
    zeigeOrt: () => { ortsangebot = true; }, blockiere: () => { overlay = true; },
  };
}

// Stellen ist weder Standardaktion von F noch von Enter ohne eigene Auswahl.
{
  const p = probe();
  p.druck('KeyF');
  assert.ok(p.auswahl());
  p.commit();
  p.bild();
  p.bild();
  assert.equal(p.fokus(), p.abbrechen);
  p.druck('Enter');
  p.commit();
  assert.deepEqual(p.handlungen, []);
  assert.equal(p.fokus(), p.auf);
  p.druck('KeyF');
  p.commit();
  p.bild();
  p.bild();
  p.druck('Tab');
  p.sende('keydown', 'Enter');
  p.sende('keydown', 'Enter', true);
  p.sende('keyup', 'Enter');
  p.druck('Enter');
  assert.deepEqual(p.handlungen, ['stellen']);
  assert.deepEqual(p.durchgelassen, []);
}

// Ein A aus dem Öffnungsbild bleibt gesperrt. D-Pad erlaubt die absichtliche Reinigung.
{
  const p = probe();
  p.sende('keydown', 'Pad:X');
  p.commit();
  p.sende('keydown', 'Pad:A');
  p.bild();
  p.bild();
  p.sende('keydown', 'Pad:A', true);
  assert.deepEqual(p.handlungen, []);
  p.sende('keyup', 'Pad:X');
  p.sende('keyup', 'Pad:A');
  p.druck('Pad:Runter');
  p.druck('Pad:Runter');
  p.druck('Pad:A');
  p.druck('Pad:A');
  assert.deepEqual(p.handlungen, ['reinigen']);
  assert.deepEqual(p.stand().beutel, {});
  assert.deepEqual(p.stand().geheilt, ['flussvater']);
  assert.deepEqual(p.durchgelassen, []);
}

// Verlassen widerruft den offenen Schlüssel auch dann, wenn vor dem Commit erneut Reichweite gemeldet wird.
{
  const p = probe();
  p.druck('Pad:X');
  const alt = p.auswahl();
  assert.ok(alt);
  p.commit();
  p.bild();
  p.bild();
  p.meldeNah(false);
  p.wahl('reinigen', alt);
  p.meldeNah(true);
  p.wahl('stellen', alt);
  assert.equal(p.auswahl(), null);
  assert.deepEqual(p.handlungen, []);
  p.commit();
  p.druck('Pad:X');
  assert.notEqual(p.auswahl(), alt);
  p.commit();
  p.bild();
  p.bild();
  p.wahl('reinigen', alt);
  assert.deepEqual(p.handlungen, []);
  p.druck('Pad:Start');
  p.commit();
  assert.equal(p.auswahl(), null);
  assert.equal(p.fokus(), p.auf);
  assert.ok(!p.durchgelassen.includes('Pad:Start'));
}

// Ein alter Klick auf derselben Karte kann eine aktive Auswahl nicht umgehen. Die Kulturen werden erneut geprüft.
{
  const p = probe();
  p.druck('KeyF');
  const token = p.auswahl();
  assert.ok(token);
  p.commit();
  p.bild();
  p.bild();
  p.wahl('stellen', null);
  p.leereBeutel();
  p.wahl('reinigen', token);
  assert.deepEqual(p.handlungen, []);
  p.wahl('stellen', token);
  assert.deepEqual(p.handlungen, ['stellen']);
}

// Auch nach früherem Kampfsieg erreicht Pad X die späte Heilung erst nach eigener Wahl.
{
  const p = probe({ besiegt: ['regent:flussvater'], beutel: voll() });
  p.druck('Pad:X');
  p.commit();
  p.bild();
  p.bild();
  assert.equal(p.fokus(), p.abbrechen);
  p.druck('Pad:Runter');
  p.druck('Pad:A');
  assert.deepEqual(p.handlungen, ['umschreiben']);
}

// Die sichtbaren Mausaufrufe arbeiten direkt und einmal. Nach dem Sieg bleibt die späte Heilung erhalten.
{
  const p = probe({ besiegt: ['regent:flussvater'], beutel: voll() });
  p.wahl('umschreiben', null);
  p.wahl('umschreiben', null);
  assert.deepEqual(p.handlungen, ['umschreiben']);
  assert.deepEqual(p.stand().regenten, ['flussvater']);
  assert.deepEqual(p.stand().besiegt, ['regent:flussvater']);
}
{
  const p = probe();
  p.wahl('stellen', null);
  p.wahl('stellen', null);
  assert.deepEqual(p.handlungen, ['stellen']);
}

// Der bestehende Protokollpfad behält F und Pad X. Ort und Fund haben Vorrang.
for (const code of ['KeyF', 'Pad:X']) {
  const p = probe({ regenten: ['flussvater'], geheilt: ['flussvater'] });
  p.druck(code);
  assert.deepEqual(p.handlungen, ['Protokoll']);
  assert.equal(p.auswahl(), null);
  p.druck(code);
  assert.deepEqual(p.handlungen, ['Protokoll']);
  const q = probe();
  q.zeigeOrt();
  q.druck(code);
  assert.deepEqual(q.handlungen, ['Ort']);
  const r = probe();
  r.blockiere();
  r.druck(code);
  assert.deepEqual(r.handlungen, []);
  assert.equal(r.auswahl(), null);
}

// Darstellung: schädliche Optionen sind anfangs deaktiviert, Abbrechen bleibt erreichbar.
{
  const html = renderToStaticMarkup(createElement(RegentenDialog, {
    ref: null, name: flussvater.name, aktionen: ['stellen', 'reinigen'], bereit: false, onAktion() {}, onAbbrechen() {},
  }));
  assert.match(html, /role="dialog"/);
  assert.match(html, /<button[^>]*disabled[^>]*>Stellen<\/button>/);
  assert.match(html, /Verbraucht alle drei Proben/);
  assert.match(html, /data-ort-fokus="anfang"[^>]*>Abbrechen<\/button>/);
}

console.log('Regentenwahl: Öffnen, Fokus, Bestätigen, native Klicks, Reichweitenverlust und direkte Ansprache geprüft');
