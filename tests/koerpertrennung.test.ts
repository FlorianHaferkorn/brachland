/** D794 — Figur und Gegner stecken nicht ineinander, werden aber auch nie auseinandergeschleudert. */
import {
  SPIELERIN, WOLF, KEILER, WEGELAGERER, WACHWOLF, SCHRITT, TRENN_TEMPO, blickAuf, neuerKaempfer, puffere, randAbstand, setzeSchlagAn,
  simuliere, type Kampfwelt, type KampfWerte,
} from '../src/kampf/echtzeit.js';

let bestanden = 0, gescheitert = 0;
const pruefe = (name: string, gut: boolean, info = '') => {
  if (gut) bestanden++; else { gescheitert++; console.log(`✗ ${name} ${info}`); }
};
const baue = (roh: KampfWerte, z: number, koerperfest = true) => {
  const werte = { ...roh, koerperfest };
  const s = neuerKaempfer('s', SPIELERIN, 0, z), g = neuerKaempfer('g', werte, 0, 0, blickAuf(0, 0, 0, 1));
  s.blick = blickAuf(0, z, 0, 0);
  const w: Kampfwelt = { spielerin: s, gegner: [g], ziel: null };
  return { w, s, g, tief: () => s.werte.radius - randAbstand(s, g) };
};

for (const [name, werte] of [['Wolf', WOLF], ['Keiler', KEILER], ['Wegelagerer', WEGELAGERER]] as const) {
  // Sie läuft 6 s mit 4,5 m/s stur auf ihn zu und schlägt, wann immer es geht.
  const { w, s, g, tief } = baue(werte, 4);
  let max = 0, sprung = 0;
  for (let t = 0; t < 6; t += SCHRITT) {
    s.leben = 100; g.leben = werte.lebenMax; s.ausdauer.wert = 100;
    if (s.phase === 'bereit') {
      const d = Math.hypot(g.x - s.x, g.z - s.z) || 1;
      s.blick = blickAuf(s.x, s.z, g.x, g.z);
      s.x += (g.x - s.x) / d * 4.5 * SCHRITT; s.z += (g.z - s.z) / d * 4.5 * SCHRITT;
      if (Math.floor(t * 2) % 2) setzeSchlagAn(s);
    }
    const x = s.x, z = s.z, stoss = !!s.stoss;
    simuliere(w, SCHRITT);
    if (!stoss && !s.stoss && s.phase === 'bereit') sprung = Math.max(sprung, Math.hypot(s.x - x, s.z - z));
    max = Math.max(max, tief());
  }
  pruefe(`${name}: höchstens 10 cm ineinander`, max <= 0.1, max.toFixed(3));
  pruefe(`${name}: kein Sprung`, sprung <= TRENN_TEMPO * SCHRITT + 1e-6, sprung.toFixed(3));
}
{
  const { w, s, g } = baue(WOLF, 1.6);
  g.phase = 'betaeubt'; g.betaeubtFuer = 5;
  puffere(s, 'rolle', 0, -1);
  for (let t = 0; t < 0.55; t += SCHRITT) simuliere(w, SCHRITT);
  pruefe('die Rolle taucht hindurch', s.z < -1, s.z.toFixed(2));
}
{
  const { w, s, g, tief } = baue(WOLF, 0.2);
  g.phase = 'betaeubt'; g.betaeubtFuer = 5;
  const x = g.x, z = g.z;
  for (let t = 0; t < 1; t += SCHRITT) simuliere(w, SCHRITT);
  pruefe('aus dem Körper heraus, der Betäubte bleibt liegen', tief() <= 1e-3 && g.x === x && g.z === z, tief().toFixed(3));
  pruefe('genau aufeinander bleibt alles endlich', (() => { s.x = g.x; s.z = g.z; simuliere(w, SCHRITT); return Number.isFinite(s.x + s.z); })());
}

{
  const { w, s } = baue(WOLF, 0.2, false);
  const z = s.z;
  simuliere(w, SCHRITT);
  pruefe('ohne `koerperfest` ändert sich nichts', s.z === z);
  pruefe('die Wachlinie ist körperfest, die übrigen Gegner noch nicht', WACHWOLF.koerperfest === true && [WOLF, KEILER, WEGELAGERER].every(g => !g.koerperfest));
}

console.log(`${bestanden} bestanden, ${gescheitert} fehlgeschlagen`);
if (gescheitert) process.exit(1);
