import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bindeMenueeingabe, kartenlayout, KARTENABSTAND, KARTENTEXTBREITE,
  menueeingabe, menueFokusindex, menueScrollschritt } from '../src/ui/karte.js';

test('960×540 bleibt bei tatsächlichen Innenmaßen zweispaltig. Die Höhe folgt der umgebrochenen Legende.', () => {
  const breit = kartenlayout(924, 448, 49, true);
  assert.equal(breit.nebeneinander, true);
  assert.ok(breit.kartenspalte + KARTENABSTAND + KARTENTEXTBREITE <= 924);
  assert.equal(breit.kante + 2 + 49, 448);
  const hoehereLegende = kartenlayout(924, 448, 81, true);
  assert.equal(hoehereLegende.kartenspalte, breit.kartenspalte);
  assert.equal(hoehereLegende.kante, breit.kante - 32);
});

test('640×540 und schmale Fenster stapeln Wegtext und Karte. Kurze Fenster dürfen vertikal scrollen.', () => {
  for (const [breite, hoehe] of [[604, 448], [324, 348], [284, 160], [100, 100]] as const) {
    const plan = kartenlayout(breite, hoehe, 76, true);
    assert.equal(plan.nebeneinander, false);
    assert.ok(plan.kartenspalte <= breite);
    assert.ok(plan.kante + 2 <= plan.kartenspalte);
    assert.ok(plan.kante > 0);
  }
  assert.equal(kartenlayout(659, 448, 54, true).nebeneinander, false);
  assert.equal(kartenlayout(660, 448, 54, true).nebeneinander, true);
  assert.equal(kartenlayout(924, 448, 54, false).nebeneinander, false, 'Ohne Text bleibt eine zentrierte Karte');
});

test('Kurze Scrollbereiche überspringen auch mit Controller und Seitentaste keine vertikale Strecke', () => {
  for (const hoehe of [16, 44, 80, 120, 448]) {
    assert.ok(menueScrollschritt(hoehe, false) < hoehe);
    assert.ok(menueScrollschritt(hoehe, true) < hoehe);
  }
  assert.equal(menueScrollschritt(448, false), 64);
});

test('Tabs, Controller-Wechsel, Scrollen und Bestätigung haben eigene Menüaktionen', () => {
  assert.equal(menueeingabe('Tab', 'Tab', false, ['waffe_tausch']), 'vor');
  assert.equal(menueeingabe('Tab', 'Tab', true, ['waffe_tausch']), 'zurueck');
  assert.equal(menueeingabe('Pad:A', '', false, ['springen']), 'bestaetigen');
  assert.equal(menueeingabe('Pad:LB', '', false, ['block']), 'reiterZurueck');
  assert.equal(menueeingabe('Pad:RB', '', false, ['angriff_leicht']), 'reiterVor');
  assert.equal(menueeingabe('Pad:Runter', '', false, []), 'runter');
  assert.equal(menueeingabe('PageDown', 'PageDown', false, []), 'seiteRunter');
  assert.equal(menueeingabe('End', 'End', false, []), 'ende');
  assert.equal(menueeingabe('Pad:Start', '', false, ['menue']), 'schliessen');
  assert.equal(menueeingabe('KeyW', 'w', false, ['vor']), 'sperren');
  assert.equal(menueeingabe('Pad:B:tippen', '', false, ['rolle']), 'abbrechen');
  assert.equal(menueFokusindex(4, 5, 1), 0);
  assert.equal(menueFokusindex(0, 5, -1), 4);
  assert.equal(menueFokusindex(-1, 5, 1), 0);
  assert.equal(menueFokusindex(-1, 0, 1), -1);
});

test('Menütasten werden abgefangen, Loslassen und Eingaben nach Schließen erreichen die Szene', () => {
  const ziel = new EventTarget();
  const taten: string[] = [];
  const welt: string[] = [];
  const abhaengen = bindeMenueeingabe(ziel, code => code === 'KeyW' ? ['vor'] : [], (art, frisch) => {
    taten.push(`${art}:${frisch}`);
  });
  const codeVon = (e: Event) => (e as KeyboardEvent).code;
  ziel.addEventListener('keydown', e => welt.push(`runter:${codeVon(e)}`));
  ziel.addEventListener('keyup', e => welt.push(`hoch:${codeVon(e)}`));
  const sende = (art: string, code: string, repeat = false, ctrlKey = false) => {
    const e = Object.assign(new Event(art, { cancelable: !code.startsWith('Pad:') }), { code, repeat, ctrlKey });
    ziel.dispatchEvent(e);
    return e.defaultPrevented;
  };
  assert.equal(sende('keydown', 'Tab'), true);
  sende('keydown', 'Pad:A');
  sende('keydown', 'Pad:A', true);
  sende('keyup', 'Pad:A');
  sende('keydown', 'Pad:Hoch');
  sende('keydown', 'KeyW');
  sende('keyup', 'KeyW');
  assert.equal(sende('keydown', 'KeyW', false, true), false, 'Native Browserkombination bleibt verfügbar');
  assert.deepEqual(taten, ['vor:true', 'bestaetigen:true', 'bestaetigen:false', 'hoch:true', 'sperren:true']);
  assert.deepEqual(welt, ['hoch:Pad:A', 'hoch:KeyW']);
  abhaengen();
  sende('keydown', 'Pad:A');
  assert.equal(welt.at(-1), 'runter:Pad:A');
});
