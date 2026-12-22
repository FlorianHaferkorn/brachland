import assert from 'node:assert/strict';
import { FundtextEingabe } from '../src/ui/fundtextEingabe.js';

function probe() {
  const fund = new FundtextEingabe();
  const ziel = new EventTarget();
  let geschlossen = 0;
  let nummer = 0;
  const bilder = new Map<number, FrameRequestCallback>();
  const fenster = {
    requestAnimationFrame(fn: FrameRequestCallback) { bilder.set(++nummer, fn); return nummer; },
    cancelAnimationFrame(id: number) { bilder.delete(id); },
  };
  const bild = () => {
    const laeufe = [...bilder.values()];
    bilder.clear();
    for (const fn of laeufe) fn(nummer);
  };
  const abhaengen = fund.binde(ziel, () => { geschlossen++; });
  const weiter: string[] = [];
  ziel.addEventListener('keydown', e => weiter.push(`runter:${(e as KeyboardEvent).code}`));
  ziel.addEventListener('keyup', e => weiter.push(`hoch:${(e as KeyboardEvent).code}`));
  const sende = (art: 'keydown' | 'keyup', code: string, repeat = false, cancelable = true) => {
    const e = Object.assign(new Event(art, { cancelable }), { code, repeat });
    ziel.dispatchEvent(e);
    return e.defaultPrevented;
  };
  const oeffne = (id = 'fund') => { fund.oeffne(id); return fund.nachSichtbaremBild(id, fenster); };
  return { fund, bild, sende, oeffne, weiter, abhaengen, geschlossen: () => geschlossen };
}

for (const code of ['Escape', 'Enter', 'NumpadEnter', 'Space', 'Pad:A']) {
  const p = probe();
  p.oeffne();
  p.bild();
  p.bild();
  const istPad = code.startsWith('Pad:');
  assert.equal(p.sende('keydown', code, false, !istPad), !istPad);
  assert.equal(p.geschlossen(), 1);
  assert.deepEqual(p.weiter, [], 'Schliessen gelangt nicht zur nächsten Eingabe');
  p.fund.verborgen();
  p.sende('keydown', code, true);
  assert.deepEqual(p.weiter, [], 'Wiederholung nach Schliessen bleibt bis zum Loslassen gesperrt');
  p.sende('keyup', code);
  p.sende('keydown', code);
  assert.deepEqual(p.weiter, [`hoch:${code}`, `runter:${code}`]);
}

{
  const p = probe();
  p.sende('keydown', 'Space');
  p.oeffne();
  p.bild();
  p.bild();
  p.sende('keydown', 'Space', true);
  assert.equal(p.geschlossen(), 0, 'Vor dem Fund gehaltener Tastendruck schliesst nicht');
  p.sende('keyup', 'Space');
  p.sende('keydown', 'Space');
  assert.equal(p.geschlossen(), 1);
  assert.deepEqual(p.weiter, ['runter:Space', 'hoch:Space']);
}

{
  const p = probe();
  // Pad meldet den Druck nur einmal. Das keyup und erst der nächste Druck dürfen den Fund weiterschalten.
  p.sende('keydown', 'Pad:A', false, false);
  p.oeffne();
  p.bild();
  p.bild();
  p.sende('keyup', 'Pad:A', false, false);
  assert.equal(p.geschlossen(), 0);
  p.sende('keydown', 'Pad:A', false, false);
  assert.equal(p.geschlossen(), 1);
  assert.deepEqual(p.weiter, ['runter:Pad:A', 'hoch:Pad:A']);
}

{
  const p = probe();
  p.oeffne();
  p.sende('keydown', 'Pad:A', false, false);
  p.bild();
  p.sende('keydown', 'Escape');
  p.bild();
  assert.equal(p.geschlossen(), 0, 'Auch der Druck im ersten sichtbaren Bild schliesst nicht');
  p.sende('keyup', 'Pad:A', false, false);
  p.sende('keydown', 'Pad:A', false, false);
  p.sende('keydown', 'Enter');
  assert.equal(p.geschlossen(), 1, 'Bis zum Commit schliesst höchstens ein Druck');
  assert.deepEqual(p.weiter, ['hoch:Pad:A']);
}

{
  const p = probe();
  const abbrechen = p.oeffne('erster Fund');
  p.bild();
  abbrechen();
  p.fund.schliesse(); // Maus
  p.fund.verborgen();
  p.oeffne('zweiter Fund');
  p.bild();
  p.sende('keydown', 'Enter');
  assert.equal(p.geschlossen(), 0);
  p.bild();
  p.sende('keyup', 'Enter');
  p.sende('keydown', 'Enter');
  assert.equal(p.geschlossen(), 1, 'Ein späterer Fund reagiert erst nach seinem eigenen Bild');
  p.sende('keydown', 'KeyW');
  assert.ok(p.weiter.includes('runter:KeyW'), 'Unbeteiligte Tasten bleiben beim Spiel');
  p.abhaengen();
  p.sende('keydown', 'Pad:A', false, false);
  assert.ok(p.weiter.includes('runter:Pad:A'), 'Cleanup entfernt den Capture-Listener');
}
console.log('Fundtexte: Schliessen, Capture, Wiederholung, Loslassen, Öffnungsbild und Cleanup geprüft');
