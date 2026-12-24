/**
 * BRACHLAND — Was bringt ein Schluck mitten im Kampf? (D903)
 *
 * Der Kampfbot beginnt verwundet und hat eine Sudflasche. Verglichen werden mehrere Dauern bis zum Schluck, jeweils mit
 * einem Bot, der auf eine Lücke wartet, und einem, der trinkt, sobald gerade niemand ausholt.
 *
 *   npx tsx tools/trinksim.ts [kaempfe=300] [leben=0.4] [verschuettet]
 */
import { TRINKEN } from '../src/kampf/echtzeit.js';
import { flascheninhalt } from '../src/spiel/sudflasche.js';
import { LEERER_STAND } from '../src/spiel/spielstand.js';
import { BOT_D407, GEGNER, kampf, PROFILE, type BotOptionen } from './kampfbot.js';

export interface Trinkzeile { siege: number; rest: number; getrunken: number; gestoert: number; zeit: number }

export function messeTrinken(gegner: string, profil: number, kaempfe: number, leben: number, flasche?: BotOptionen['flasche']): Trinkzeile {
  const z: Trinkzeile = { siege: 0, rest: 0, getrunken: 0, gestoert: 0, zeit: 0 };
  for (let i = 0; i < kaempfe; i++) {
    const e = kampf(GEGNER[gegner], 'klinge', PROFILE[profil], 9000 + i, undefined, 1, undefined, undefined, { ...BOT_D407, leben, flasche });
    if (e.sieg) z.siege++;
    z.rest += Math.max(0, 100 - e.erlitten); z.getrunken += e.getrunken ?? 0; z.gestoert += e.gestoert ?? 0; z.zeit += e.zeit;
  }
  return { siege: z.siege / kaempfe, rest: z.rest / kaempfe, getrunken: z.getrunken / kaempfe, gestoert: z.gestoert / kaempfe, zeit: z.zeit / kaempfe };
}

if (process.argv[1]?.endsWith('trinksim.ts')) {
  const n = Number(process.argv[2] ?? 300), leben = Number(process.argv[3] ?? 0.4);
  TRINKEN.verschuettet = process.argv.includes('verschuettet');
  const { schlucke, staerke } = flascheninhalt(LEERER_STAND);
  const p = (x: number) => `${Math.round(x * 100)}`.padStart(3);
  console.log(`Beginn mit ${leben * 100} % Leben, ${schlucke} Schlucke zu ${staerke * 100} %, ${n} Kämpfe je Zelle, abgebrochen ${TRINKEN.verschuettet ? 'kostet' : 'kostet nichts'}`);
  console.log('Siege in % / getrunken / abgebrochen je Kampf');
  for (const g of ['fuchs', 'wolf', 'keiler', 'grathorn', 'wegelagerer', 'wolf+wolf']) for (const i of [0, 1]) {
    const spalten = [`ohne ${p(messeTrinken(g, i, n, leben).siege)}`];
    for (const d of [0.8, 1, 1.2, 1.5]) for (const wann of ['luecke', 'sofort'] as const) {
      TRINKEN.bisSchluck = d;
      const z = messeTrinken(g, i, n, leben, { schlucke, staerke, ab: 0.65, wann });
      spalten.push(`${d}${wann[0]} ${p(z.siege)} ${z.getrunken.toFixed(1)} ${z.gestoert.toFixed(1)}`);
    }
    console.log(`${g.padEnd(11)} ${PROFILE[i].name.padEnd(10)} ${spalten.join(' | ')}`);
  }
}
