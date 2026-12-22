import assert from 'node:assert/strict';
import { test } from 'node:test';
import { beutelZeilenabstand } from '../src/ui/MenueBeutel.js';

const verschiebe = (zeilen: readonly { top: number; bottom: number }[], n: number) =>
  zeilen.map(z => ({ top: z.top + n, bottom: z.bottom + n }));

test('Schriftzeilen der knappen Beschreibungsfläche liegen am Anfang und Ende vollständig im Ausschnitt', () => {
  const zeilen = [{ top: 263.5, bottom: 279.5 }, { top: 282.9375, bottom: 298.9375 }];
  const viewportEnde = 287.609375; // Geometrie aus der M1-Beutelspur bei 640 × 360.
  const davor = beutelZeilenabstand(zeilen, viewportEnde, 'anfang');
  assert.equal(davor, 5);
  const eingerueckt = verschiebe(zeilen, davor);
  assert(eingerueckt[0].bottom <= viewportEnde);
  assert(eingerueckt[1].top >= viewportEnde);

  const scrollport = 157;
  const ende = [{ top: 141.54, bottom: 157.54 }, { top: 160.98, bottom: 176.98 }];
  const danach = beutelZeilenabstand(ende, scrollport, 'ende');
  assert.equal(danach, 1);
  const amEnde = verschiebe(ende, -danach);
  assert(amEnde[0].bottom <= scrollport && amEnde[1].top >= scrollport);
});

test('Voll sichtbare Zeilen, Zwischenraum und leere Beschreibungen erzeugen keinen Abstand', () => {
  const zeilen = [{ top: 10, bottom: 27 }, { top: 29, bottom: 46 }];
  for (const kante of [0, 27, 28, 29, 46, 60]) {
    assert.equal(beutelZeilenabstand(zeilen, kante, 'anfang'), 0);
    assert.equal(beutelZeilenabstand(zeilen, kante, 'ende'), 0);
  }
  assert.equal(beutelZeilenabstand([], 30, 'ende'), 0);
});

test('Gleiter am Scrollende berücksichtigt die angeschnittene Kontextzeile oberhalb der ganzen Beschreibung', () => {
  const rand = 158;
  // Die Kontextposition ist aus dem r1246-Bild angenähert, die Beschreibungsposition stammt aus dessen Spur.
  const kontext = [{ top: 153, bottom: 169 }, { top: 169.25, bottom: 185.25 }];
  const beschreibung = [{ top: 205.9375, bottom: 221.9375 }, { top: 264.25, bottom: 280.25 }];
  assert.equal(beutelZeilenabstand(beschreibung, rand, 'ende'), 0);
  const endabstand = beutelZeilenabstand([...kontext, ...beschreibung], rand, 'ende');
  assert.equal(endabstand, 11);
  const [erste, zweite] = verschiebe(kontext, -endabstand);
  assert(erste.bottom <= rand && zweite.top >= rand);
});
