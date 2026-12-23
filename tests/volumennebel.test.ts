/** D560: Volumennebel — Dichte nach der Höhenformel des Zielbilds, Henyey-Greenstein-Phase, Shadertext. */
import { DUNST_SPIEL, HOFDUNST, VOLUMENNEBEL, VOLUMENNEBEL_FRAGMENT, hgPhase, nebelDichte } from '../src/world/volumennebel.js';

let ok = 0, fehler = 0;
function pruefe(name: string, gut: boolean, info = '') {
  console.log('  ' + (gut ? '✓' : '✗') + ' ' + name + ' ' + info); gut ? ok++ : fehler++;
}
const nah = (a: number, b: number, e = 1e-4) => Math.abs(a - b) < e * Math.max(1, Math.abs(b));

console.log('Dichte (Zielbild: 0,0009 · exp(−h/12 m) ab 8 m unter der Terrasse)');
pruefe('Unterkante = Zielbild-Dichte', nah(nebelDichte(-8, 0), HOFDUNST.dichte));
pruefe('auf der Terrasse um exp(−8/12) gesunken', nah(nebelDichte(0, 0), 0.0009 * Math.exp(-8 / 12)));
pruefe('Spieldichte = Faktor × Zielbild (D561)', DUNST_SPIEL.faktor === 4 && nah(nebelDichte(-8, 0, DUNST_SPIEL.faktor), 0.0036));
pruefe('ausserhalb des Kastens 0', nebelDichte(-9, 0) === 0 && nebelDichte(27, 0) === 0);

console.log('Phase');
// Numerisch über die Kugel integrieren: ∫ p dω = 2π ∫ p(μ) dμ = 1
let summe = 0; const n = 20000;
for (let i = 0; i < n; i++) { const mu = -1 + (i + 0.5) * 2 / n; summe += hgPhase(mu) * 2 / n; }
pruefe('über die Kugel normiert', nah(2 * Math.PI * summe, 1, 1e-3), (2 * Math.PI * summe).toFixed(4));
pruefe('vorwärts stärker als rückwärts (g > 0)', hgPhase(1) > hgPhase(-1));
pruefe('g = 0 ist isotrop 1/4π', nah(hgPhase(0.3, 0), 1 / (4 * Math.PI)));

console.log('Shadertext');
pruefe('feste Schrittzahl', VOLUMENNEBEL_FRAGMENT.includes(`SCHRITTE = ${VOLUMENNEBEL.schritte}`));
pruefe('Schattenkarte als Vergleichsabtaster', VOLUMENNEBEL_FRAGMENT.includes('sampler2DShadow'));
pruefe('Zusatzdämpfung nur für den Faktoranteil', VOLUMENNEBEL_FRAGMENT.includes('ZUSATZ = 0.7500') && VOLUMENNEBEL_FRAGMENT.includes('pow(T, ZUSATZ)'));
pruefe('Dichte und g aus dem Zielbild', VOLUMENNEBEL_FRAGMENT.includes(HOFDUNST.dichte.toFixed(6)) && VOLUMENNEBEL_FRAGMENT.includes(HOFDUNST.g.toFixed(3)));

console.log(`\n${ok} bestanden, ${fehler} fehlgeschlagen`);
if (fehler) process.exit(1);
