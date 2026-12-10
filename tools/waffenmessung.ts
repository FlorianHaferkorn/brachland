/**
 * BRACHLAND — eine Waffe im Kampfbot über alle Zellen (D452): jedes Tier einzeln und im Rudel (`AUFSTELLUNGEN` aus
 * `reinigensim.ts`), je drei Profile, „töten“ und „immer reinigen“, dazu die Menschen bis zum Tod und mit der
 * Aufgabe-Regel (D426). Bot D407 (`BOT_D407`), Saat 5000…, Kampf `i` mit `5000 + i` — dieselben Würfe für jede Fassung.
 *
 *   npx tsx tools/waffenmessung.ts [kämpfe=1000] [waffe=axt] > a.json
 *
 * Gebraucht für D452 (Axt: Trefferfenster A gegen B, `docs/design/BRACHLAND_Waffenbewegungen_v1.md` §5.2): einmal mit
 * `content/waffen/<waffe>.json` wie es ist, einmal mit den geänderten Werten, und die beiden JSON-Ausgaben vergleichen.
 * Ausgabe je Zelle: Siegquote, Zeit bis zum Sieg (nur Siege), erlittener Schaden, Anteil gereinigter Tiere, Aufgaben, Treffer.
 *
 * D570: `npx tsx tools/waffenmessung.ts [kämpfe] [waffe] [schalter]` — `waffe` darf eine Messwaffe sein (`kriegsmesser`,
 * `content/kampfgewicht.json`), `schalter` eine Liste der Gewichtsregeln (`abbruch,ausdauer,finte,ruestung`, `alle`;
 * fehlt sie: alle aus). Für `abbruch` ohne die Rolle nach der Bremszeit: `abbruch-kette`.
 */
import {
  WEGELAGERER, SPEERMANN, AXTMANN, WOLF, MESSWAFFEN, GEWICHTSREGELN, KAMPFGEWICHT, schalteGewicht, waffenwerk,
  type GewichtsRegel, type KampfWerte, type WaffenArt,
} from '../src/kampf/echtzeit.js';
import { kampf, PROFILE, BOT_D407, type BotOptionen, type Profil } from './kampfbot.js';
import { AUFSTELLUNGEN } from './reinigensim.js';

const n = Number(process.argv[2] ?? 1000);
const wahl = process.argv[3] ?? 'axt';
const messwaffe = wahl in MESSWAFFEN ? wahl : undefined;
const waffe = (messwaffe ? 'klinge' : wahl) as WaffenArt;
const regeln = (process.argv[4] ?? '').split(',').filter(Boolean);
if (regeln.includes('abbruch-kette')) { regeln.push('abbruch'); KAMPFGEWICHT.abbruch.rolleNachBremszeit = false; }
schalteGewicht(Object.fromEntries(GEWICHTSREGELN.map(r => [r, regeln.includes('alle') || regeln.includes(r)])) as Record<GewichtsRegel, boolean>);
// D570: fünftes Argument `gierig` — Gegenprobe mit dem Bot, der nicht auf ein offenes Fenster wartet.
const mit: BotOptionen = { ...(messwaffe ? { messwaffe } : {}), ...(process.argv[5] === 'gierig' ? { gierig: true } : {}) };
const w = waffenwerk({ waffe, messwaffe });
console.error(`${wahl} [${regeln.join(',') || 'aus'}]: ` + [...w.leicht, w.schwer, w.lauf].map(s => `${s.name} ${s.vorlauf}/${s.aktiv}/${s.erholung} s`
  + ` K ${s.kosten}${s.abbruchAb !== undefined ? ` ab ${s.abbruchAb}` : ''}${s.rolleAb !== undefined ? ` rolle ${s.rolleAb.toFixed(3)}` : ''}`
  + `${s.finteBis !== undefined ? ` finte ${s.finteBis}` : ''}${s.standfest ? ` standfest ab ${s.standfestAb ?? 0}` : ''}`).join(', '));

export interface MessZelle { gruppe: 'tier' | 'mensch'; name: string; modus: 'töten' | 'immer' | 'tod' | 'aufgabe'; profil: string;
  siege: number; zeit: number; erlitten: number; gereinigt: number; aufgegeben: number; treffer: number }
const raus: MessZelle[] = [];

function zelle(gruppe: MessZelle['gruppe'], name: string, aufst: KampfWerte[], modus: MessZelle['modus'], p: Profil) {
  let s = 0, z = 0, e = 0, ger = 0, auf = 0, tr = 0;
  for (let i = 0; i < n; i++) {
    const spiel = modus === 'immer' ? { modus: 'immer' as const } : undefined;
    const opt = modus === 'aufgabe' ? { ...BOT_D407, ...mit, aufgabe: true } : { ...BOT_D407, ...mit };
    const x = kampf(aufst, waffe, p, 5000 + i, undefined, 1, undefined, spiel, opt);
    if (x.sieg) { s++; z += x.zeit; }
    e += x.erlitten; ger += x.gereinigt ?? 0; auf += x.aufgegeben ?? 0; tr += x.treffer;
  }
  raus.push({ gruppe, name, modus, profil: p.name, siege: s / n, zeit: s ? z / s : NaN, erlitten: e / n,
    gereinigt: ger / (n * aufst.length), aufgegeben: auf / n, treffer: tr / n });
}

for (const [name, a] of Object.entries(AUFSTELLUNGEN)) for (const modus of ['töten', 'immer'] as const) for (const p of PROFILE) zelle('tier', name, a, modus, p);
const MENSCHEN: Record<string, KampfWerte[]> = { wegelagerer: [WEGELAGERER], speermann: [SPEERMANN], axtmann: [AXTMANN], 'wegelagerer+wolf': [WEGELAGERER, WOLF] };
for (const [name, a] of Object.entries(MENSCHEN)) for (const modus of ['tod', 'aufgabe'] as const) for (const p of PROFILE) zelle('mensch', name, a, modus, p);
console.log(JSON.stringify(raus));
