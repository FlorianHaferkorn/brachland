/**
 * BRACHLAND — Stoffwerte der Bewohnerkleidung (D594), renderfrei: `tools/stoffwerte.json` ist die eine Quelle für die
 * Stoffsimulation (`tools/bewohnerstoff.py`). Geprüft wird, dass die Werte Daten mit Herkunft bleiben und zur
 * Wirklichkeit passen (D398 „Physik muss stimmen“):
 *  1. jeder Stoff hat Flächengewicht, Dicke und eine Quelle; die Werte liegen in realen Bereichen
 *     (Gewebe 100–700 g/m², Leder 900–2500 g/m²; Dicke 0,2–4 mm);
 *  2. die Reihenfolge stimmt: Leinen leichter als Loden, Leder am schwersten und steifsten, Gestrick am dehnbarsten;
 *  3. Blender-Steifigkeiten positiv, Reibung zur Haut 0,2–0,9 (Gewebe auf Haut);
 *  4. jeder Stoff, den eine Figur trägt (`tools/bewohnerbau.py` `FIGUREN`), steht in der Datei;
 *  5. Mehrweite (Bequemlichkeitszugabe) radial 5–35 mm, Jacke weiter als Hemd.
 */
import { readFileSync } from 'node:fs';

let bestanden = 0, gefallen = 0;
function pruefe(name: string, ok: boolean, hinweis = '') {
  if (ok) { bestanden++; return; }
  gefallen++;
  console.log(`  ✗ ${name}${hinweis ? ` — ${hinweis}` : ''}`);
}

type Stoff = { name: string; g_m2: number; dicke_mm: number; quelle: string; spannung: number; druck: number; scherung: number; biegung: number; reibung_haut: number; reibung: number; daempfung: number };
const W = JSON.parse(readFileSync('tools/stoffwerte.json', 'utf8')) as { stoffe: Record<string, Stoff>; mehrweite_m: Record<string, number | string>; _bezug: { g_m2: number; masse_vertex_kg: number; kante_m: number; quelle: string } };
const S = W.stoffe;

pruefe('Bezug (Blender-Voreinstellung) mit Quelle', W._bezug.g_m2 > 0 && W._bezug.masse_vertex_kg > 0 && W._bezug.kante_m > 0 && W._bezug.quelle.length > 20);
for (const [k, s] of Object.entries(S)) {
  const leder = /leder/.test(k);
  pruefe(`${k}: Flächengewicht real (${s.g_m2} g/m²)`, leder ? s.g_m2 >= 900 && s.g_m2 <= 2500 : s.g_m2 >= 100 && s.g_m2 <= 700);
  pruefe(`${k}: Dicke 0,2–4 mm`, s.dicke_mm >= 0.2 && s.dicke_mm <= 4);
  pruefe(`${k}: Quelle genannt`, typeof s.quelle === 'string' && s.quelle.length > 25);
  pruefe(`${k}: Steifigkeiten positiv`, [s.spannung, s.druck, s.scherung, s.biegung, s.daempfung, s.reibung].every(x => typeof x === 'number' && x > 0));
  pruefe(`${k}: Reibung zur Haut 0,2–0,9`, s.reibung_haut >= 0.2 && s.reibung_haut <= 0.9);
}
pruefe('Leinen leichter als Loden', S.leinen.g_m2 < S.loden.g_m2);
pruefe('Leder am schwersten', Object.values(S).every(s => s.g_m2 <= S.rindleder.g_m2));
pruefe('Leder am steifsten (Biegung)', Object.values(S).every(s => s.biegung <= S.rindleder.biegung));
pruefe('Loden biegesteifer als Leinen (dicker, gewalkt)', S.loden.biegung > S.leinen.biegung);
pruefe('Gestrick am dehnbarsten', Object.values(S).every(s => s.spannung >= S.strick.spannung));

// Jeder getragene Stoff steht in der Datei (die Figuren nennen ihn in `kleid`)
const bau = readFileSync('tools/bewohnerbau.py', 'utf8');
const figuren = bau.slice(bau.indexOf('FIGUREN = {'), bau.indexOf('# ───────────────────────────── Grundlagen'));
const getragen = new Set<string>();
for (const m of figuren.matchAll(/(?:oben|hose|weste)=\('(\w+)'/g)) getragen.add(m[1]);
for (const m of figuren.matchAll(/stoff='(\w+)'/g)) getragen.add(m[1]);
pruefe('Figuren tragen Stoffe (gefunden)', getragen.size >= 4, [...getragen].join(','));
for (const g of getragen) pruefe(`getragener Stoff ${g} hat Werte`, g in S);

const mw = W.mehrweite_m;
for (const k of ['hemd', 'jacke', 'hose', 'weste', 'bluse']) pruefe(`Mehrweite ${k} 5–35 mm`, typeof mw[k] === 'number' && (mw[k] as number) >= 0.005 && (mw[k] as number) <= 0.035);
pruefe('Jacke weiter als Hemd', (mw.jacke as number) > (mw.hemd as number));
pruefe('Mehrweite mit Quelle', typeof mw._quelle === 'string' && (mw._quelle as string).length > 20);

console.log(`Stoffwerte: ${bestanden} bestanden, ${gefallen} fehlgeschlagen`);
if (gefallen) process.exit(1);
