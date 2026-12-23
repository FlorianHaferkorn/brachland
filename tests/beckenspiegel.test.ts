/** D731: Wann das Spiegelbild der Felsmulde stehen bleiben darf. */
import assert from 'node:assert/strict';
import { BECKENHALT, haeltSpiegelbild } from '../src/world/felsmuldenbecken.js';

const faelle: [string, boolean, boolean][] = [
  ['Stand, frische Aufnahme, schon einmal kopiert', haeltSpiegelbild(0, 0, 50, false, true), true],
  ['Stand, kurz vor Ablauf', haeltSpiegelbild(0, 0, BECKENHALT.ruhe - 1, false, true), true],
  ['Stand, Frist abgelaufen', haeltSpiegelbild(0, 0, BECKENHALT.ruhe, false, true), false],
  ['Stand mit Figur, kurze Frist abgelaufen', haeltSpiegelbild(0, 0, BECKENHALT.figur, true, true), false],
  ['Langsamer Gang: höchstens ein wiederholtes Bild', haeltSpiegelbild(.05, 0, 20, false, false), true],
  ['Langsamer Gang: danach neu', haeltSpiegelbild(.05, 0, 20, false, true), false],
  ['Langsame Drehung: danach neu', haeltSpiegelbild(0, .01, 20, false, true), false],
  ['Weiter Schritt: sofort neu', haeltSpiegelbild(.2, 0, 5, false, false), false],
  ['Schnelle Drehung: sofort neu', haeltSpiegelbild(0, .05, 5, false, false), false],
];
let fehler = 0;
for (const [name, ist, soll] of faelle) {
  try { assert.equal(ist, soll); console.log('  ok  ' + name); } catch { fehler++; console.log('FEHLER ' + name); }
}
console.log(`${faelle.length - fehler} bestanden, ${fehler} fehlgeschlagen`);
process.exitCode = fehler ? 1 : 0;
