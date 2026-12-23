/**
 * BRACHLAND — Wie viele Kämpfe hält man zwischen zwei Rasten durch? (D900)
 *
 * Der Kampfbot (`tools/kampfbot.ts`) kämpft einzeln gegen dasselbe Tier, bis der Lebensvorrat leer ist. Zwischen den
 * Kämpfen trinkt er aus der Sudflasche, sobald ein Schluck ganz hineinpasst oder das Leben unter die Hälfte fällt.
 * Verglichen werden: ohne Flasche, die Flasche am Anfang und voll ausgebaut.
 *
 * Jeder Kampf wird mit vollem Leben gerechnet und sein Schaden vom Vorrat abgezogen. Das ist genau, solange der Bot
 * seine Spielweise nicht am Leben ausrichtet; das tut er nicht.
 *
 *   npx tsx tools/flaschensim.ts [reisen=300] [waffe=klinge]
 */
import { FUCHS, GRATHORN, KEILER, SPIELERIN, WOLF, type KampfWerte, type WaffenArt } from '../src/kampf/echtzeit.js';
import { flascheninhalt, trinke } from '../src/spiel/sudflasche.js';
import { LEERER_STAND, type Spielstand } from '../src/spiel/spielstand.js';
import { kampf, BOT_D407, PROFILE } from './kampfbot.js';

const reisen = Number(process.argv[2] ?? 300), waffe = (process.argv[3] ?? 'klinge') as WaffenArt;
const HOECHSTENS = 40;
const FLASCHEN: Record<string, Spielstand['flasche'] | null> = {
  ohne: null, anfang: undefined, ausgebaut: { rast: 0, getrunken: 0, schlucke: 3, staerke: 2 },
};
const median = (a: number[]) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];

console.log(`Kämpfe bis zur Niederlage, Median (höchstens ${HOECHSTENS}) · ${reisen} Reisen · ${waffe}`);
for (const [name, tier] of Object.entries({ fuchs: FUCHS, wolf: WOLF, keiler: KEILER, grathorn: GRATHORN } as Record<string, KampfWerte>)) {
  for (const p of PROFILE.slice(0, 2)) {
    // Dieselben Kämpfe für alle drei Flaschen.
    const verlust = Array.from({ length: reisen }, (_, r) => {
      const reihe: number[] = [];
      return (n: number) => reihe[n] ??= kampf([tier], waffe, p, 5000 + r * HOECHSTENS + n, undefined, 1, undefined, undefined, BOT_D407).erlitten / SPIELERIN.lebenMax;
    });
    const zeile = Object.entries(FLASCHEN).map(([art, f]) => {
      const n = verlust.map(schaden => {
        let leben = 1, s: Spielstand = { ...LEERER_STAND, beutel: {}, ...(f ? { flasche: f } : {}) };
        for (let i = 0; i < HOECHSTENS; i++) {
          leben -= schaden(i);
          if (leben <= 1e-9) return i;
          while (f !== null && (leben <= 0.5 || leben + flascheninhalt(s).staerke <= 1)) {
            const e = trinke(s, leben);
            if (e.art !== 'getrunken') break;
            leben = e.leben; s = { ...s, ...e.stand };
          }
        }
        return HOECHSTENS;
      });
      return `${art} ${String(median(n)).padStart(2)}`;
    });
    console.log(`${name.padEnd(9)} ${p.name.padEnd(11)} ${zeile.join(' · ')}`);
  }
}
