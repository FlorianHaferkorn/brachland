/**
 * D1111: Lohnt sich die Parade? Rolle, Parade und Einstecken im Vergleich, für drei Spieler, mit falsch gelesenen Linien
 * und mit Vorschlägen für den Lohn der Parade. Rechnet nur, ändert keinen Spielwert.
 *
 *     npx tsx tools/paradesim.ts [Kämpfe=400] [folge|lohn|koerper|rudel]
 *
 * folge: der Nachbiss mit 0,1 s (heute) gegen 0,4 s (`?zeichen=1`, D959). lohn: Fenster und Haltungsschaden nach der Parade.
 * koerper: feste Körper an und aus (`?kampfbild=1`, D957). rudel: drei Wölfe.
 *
 * Annahmen, nicht am Menschen gemessen: 0,06 s Bild- und Eingabeverzug (D958); der Anfänger braucht 0,33 s (± 0,1) und lässt
 * sich von jedem dritten Angriff überraschen; nach einer gelungenen Parade schlägt jeder erst nach seiner Reaktionszeit zurück.
 */
import { kampf, GEGNER, PROFILE, type BotOptionen, type Profil } from './kampfbot.js';
import { SPEERMANN, AXTMANN, WEGELAGERER, WOLF, type KampfWerte, type WaffenArt } from '../src/kampf/echtzeit.js';
import daten from '../content/figurgegner.json' with { type: 'json' };

const VERZUG = 0.06;
export const SPIELER: Record<string, Pick<Profil, 'reaktion' | 'streuung' | 'patzer'>> = {
  aufmerksam: PROFILE[0]!, müde: PROFILE[1]!, Anfänger: { reaktion: 0.33, streuung: 0.1, patzer: 0.33 },
};
export type Stil = 'Rolle' | 'Parade' | 'Einstecken';
/** Pariert wird auf das Zeichen aus D958. `falscheLinie`: Anteil der Schläge, deren Seite er falsch liest. */
export function profil(name: string, stil: Stil, falscheLinie = 0): Profil {
  const p: Profil = { ...SPIELER[name]!, name, verzug: VERZUG };
  return stil === 'Rolle' ? p : stil === 'Einstecken' ? { ...p, stecktEin: true }
    : { ...p, parade: true, reiz: 'gelb', zeichenVor: daten.zeichen.vor, falscheLinie, jedenSchlag: true, merktParade: true };
}
export interface Wert { siege: number; zeit: number; schaden: number; paraden: number; offen: number }
/** `offen`: Anteil der Kämpfe, die in die Zeitgrenze laufen — größer null heißt, der Bot hängt. */
export function reihe(gegner: KampfWerte[], waffe: WaffenArt, p: Profil, n: number, opt: BotOptionen = {}): Wert {
  let siege = 0, zeit = 0, schaden = 0, paraden = 0, offen = 0;
  for (let i = 0; i < n; i++) {
    const e = kampf(gegner, waffe, p, 1000 + i * 7, undefined, 1, undefined, undefined, { reichweite: 'schritt', passend: true, ...opt });
    if (e.sieg) { siege++; zeit += e.zeit; } else if (e.erlitten < 100) offen++;
    schaden += e.erlitten; paraden += e.paraden;
  }
  return { siege: siege / n, zeit: siege ? zeit / siege : NaN, schaden: schaden / n, paraden: paraden / n, offen: offen / n };
}

if (process.argv[1]?.endsWith('paradesim.ts')) {
  const n = Number(process.argv[2] ?? 400), was = process.argv[3] ?? 'folge', NAMEN = Object.keys(SPIELER), LINIEN = [0, 0.2, 0.4];
  const AUF: Record<string, KampfWerte[]> = { ...GEGNER, speermann: [SPEERMANN], axtmann: [AXTMANN], 'wegelagerer+speermann': [WEGELAGERER, SPEERMANN], 'wegelagerer+axtmann': [WEGELAGERER, AXTMANN] };
  const z = (w: Wert) => `${(w.siege * 100).toFixed(0).padStart(3)} % ${w.zeit.toFixed(1).padStart(4)} s ${w.schaden.toFixed(0).padStart(3)}${w.offen ? ` (${(w.offen * 100).toFixed(0)} % offen)` : ''}`;
  const tafel = (g: KampfWerte[], w: WaffenArt, opt: BotOptionen, parade = LINIEN) => (stil: Stil) =>
    NAMEN.map(name => (stil === 'Parade' ? parade : [0]).map(f => z(reihe(g, w, profil(name, stil, f), n, opt))).join(' / ')).join(' | ');
  const kopf = `Siege, Dauer, erlittener Schaden für ${NAMEN.join(' | ')}; Parade mit 0 / 20 / 40 % falsch gelesener Linie`;
  const STILE: Stil[] = ['Rolle', 'Einstecken', 'Parade'];
  console.log(`${n} Kämpfe je Zelle. ${kopf}`);
  if (was === 'folge') for (const g of ['wolf', 'wolf+wolf']) for (const w of ['klinge', 'axt', 'speer'] as const) for (const folgeAnsage of [false, true]) {
    console.log(`\n${g}, ${w}, Nachbiss ${folgeAnsage ? '0,4 s' : '0,1 s'}`);
    for (const s of STILE) console.log(`  ${s.padEnd(10)} ${tafel(AUF[g]!, w, { folgeAnsage })(s)}`);
  }
  if (was === 'lohn') for (const g of ['wolf', 'wolf+wolf', 'wegelagerer', 'speermann', 'axtmann']) for (const w of ['klinge', 'axt', 'speer'] as const) {
    console.log(`\n${g}, ${w}`);
    for (const s of ['Rolle', 'Einstecken'] as const) console.log(`  ${s.padEnd(26)} ${tafel(AUF[g]!, w, { folgeAnsage: true })(s)}`);
    for (const [offen, haltung] of [[0.45, 0], [0.45, 30], [0.6, 0], [0.7, 0], [0.8, 0], [0.7, 25]] as const)
      console.log(`  Parade ${offen} s, Haltung ${haltung}`.padEnd(29) + tafel(AUF[g]!, w, { folgeAnsage: true, nachParade: { offen, haltung } })('Parade'));
  }
  if (was === 'koerper') for (const g of ['wegelagerer', 'speermann', 'axtmann', 'wegelagerer+wegelagerer', 'wegelagerer+speermann', 'wegelagerer+axtmann']) for (const w of ['klinge', 'speer'] as const) {
    const auf = AUF[g] ?? [WEGELAGERER, WEGELAGERER];
    console.log(`\n${g}, ${w}`);
    for (const offen of [0.45, 0.7]) for (const [titel, p, opt] of [
      ['Bot aus D957', PROFILE[2]!, { passend: false, reichweite: undefined }], ['aufmerksam', profil('aufmerksam', 'Parade', 0.2), {}], ['Anfänger', profil('Anfänger', 'Parade', 0.2), {}],
    ] as [string, Profil, BotOptionen][]) console.log(`  ${titel.padEnd(13)} ${offen} s: ` + [undefined, true].map(koerperfest => z(reihe(auf.map(k => ({ ...k, koerperfest })), w, p, n, { ...opt, nachParade: { offen } }))).join(' → '));
  }
  if (was === 'rudel') for (const w of ['klinge', 'axt', 'speer'] as const) {
    const auf = [WOLF, WOLF, WOLF];
    console.log(`\ndrei Wölfe, ${w}`);
    for (const s of ['Rolle', 'Einstecken'] as const) console.log(`  ${s.padEnd(10)} ${tafel(auf, w, { folgeAnsage: true })(s)}`);
    for (const offen of [0.45, 0.6, 0.7, 0.9]) console.log(`  Parade ${offen}`.padEnd(14) + tafel(auf, w, { folgeAnsage: true, nachParade: { offen } })('Parade'));
  }
}
