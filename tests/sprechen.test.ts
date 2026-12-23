import assert from 'node:assert/strict';
import { baueSprechen, lautfolge } from '../src/spieler/sprechen.js';

const dauer = (s: string) => lautfolge(s).reduce((a, l) => a + l.dauer, 0);
const satz = 'Wenn Sie schlafen wollen, drüben im Schuppen liegt Stroh.', zeit = dauer(satz);
// Ruhiges Deutsch: 13 bis 18 Zeichen je Sekunde.
assert(satz.length / zeit > 11 && satz.length / zeit < 19, `Sprechtempo: ${(satz.length / zeit).toFixed(1)} Zeichen je Sekunde`);
assert.deepEqual(lautfolge('').length, 0); assert(lautfolge('… … —').every(l => l.offen < .05));
assert(lautfolge('Mama').filter(l => l.offen === 0).length === 2, 'M schliesst die Lippen');
assert(lautfolge('du')[1]!.rund > .9 && lautfolge('da')[1]!.offen > .9, 'U rundet, A öffnet');

const s = baueSprechen(); s.beginne(satz, .5);
let vorher = 0, ruck = 0, auf = 0, wechsel = 0, steigt = false, zu = 0;
for (let i = 0; i < 60 * (zeit + 1.5); i++) {
  const { offen } = s.schritt(1 / 60); if (i < 29) assert.equal(offen, 0, 'erst nach dem Zögern');
  ruck = Math.max(ruck, Math.abs(offen - vorher)); auf = Math.max(auf, offen); if (offen > vorher + .01 !== steigt && Math.abs(offen - vorher) > .01) { steigt = !steigt; wechsel++; } if (offen < .08) zu++; vorher = offen;
}
assert(auf > .5 && auf <= 1, 'Öffnung ' + auf); assert(ruck < .32, 'Sprung je Bild ' + ruck); assert(wechsel / 2 / zeit > 2 && wechsel / 2 / zeit < 8, 'Öffnungen je Sekunde ' + wechsel / 2 / zeit);
assert(zu > 20); assert.equal(s.ist.offen, 0); assert.equal(s.ist.rund, 0); assert(!s.spricht, 'am Ende geschlossen');
// Unterbrochen schliesst sich der Mund, ein langes Bild überspringt nichts Unendliches.
s.beginne(satz); for (let i = 0; i < 30; i++) s.schritt(1 / 60); s.beginne(null); for (let i = 0; i < 60; i++) s.schritt(1 / 60); assert.equal(s.ist.offen, 0);
s.beginne(satz); s.schritt(99); assert(!s.spricht);
console.log(`✓ Sprechen: ${(satz.length / zeit).toFixed(1)} Zeichen und ${(wechsel / 2 / zeit).toFixed(1)} Öffnungen je Sekunde`);
