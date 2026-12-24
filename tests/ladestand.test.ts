/** D1067: Die Anzeige beim Laden zählt nur, was wirklich gezählt ist. */
import assert from 'node:assert/strict';
import { aufbauLaeuft, ladestand, meldeAufbau, meldeFertig } from '../src/scenes/ladezeit.js';

const fertig = { angemeldet: 9, erledigt: 9 };
assert.deepEqual(ladestand(false, { erwartet: 4, da: 4 }, fertig), { text: 'Gelände wird gebaut', da: 0, von: 0 });
assert.equal(ladestand(true, { erwartet: Infinity, da: 0 }, fertig).von, 0, 'Umkreis noch unbekannt: keine Zahl');
assert.deepEqual([ladestand(true, { erwartet: 4, da: 3 }, fertig).da, ladestand(true, { erwartet: 4, da: 3 }, fertig).von], [3, 4]);
assert.deepEqual([ladestand(true, { erwartet: 4, da: 4 }, { angemeldet: 12, erledigt: 9 }).da, ladestand(true, { erwartet: 4, da: 4 }, { angemeldet: 12, erledigt: 9 }).von], [9, 12]);
assert.equal(ladestand(true, { erwartet: 0, da: 0 }, fertig).text, 'Gleich geht es los');
// Der Aufbau läuft, bis alles einmal stand, und danach wieder, sobald ein Teil es meldet.
assert.ok(aufbauLaeuft());
for (const teil of ['terrain', 'baender', 'ortsvorlauf', 'hoffichte', 'wehrrinde', 'weltholz', 'weltstreu', 'bodenflach', 'bodenbusch', 'weltmobiliar', 'weltprogramme'] as const) meldeFertig(teil);
assert.ok(!aufbauLaeuft()); meldeAufbau('programme', true); assert.ok(aufbauLaeuft()); meldeAufbau('programme', false); assert.ok(!aufbauLaeuft());
console.log('Ladestand: gezählt, nicht geschätzt.');
