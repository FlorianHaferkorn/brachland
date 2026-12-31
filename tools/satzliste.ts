/**
 * D1802: Prüft `content/erloesen-saetze.json`. Rot wird, was im Spiel still nichts täte: ein alter Satz, den es nicht mehr
 * gibt, eine Datei, die nicht über die Auswahl läuft (`src/spiel/saetze.ts`), ein Eintrag im Code ohne `textfassung`.
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { questfassung, type Satzliste } from '../src/data/schema.js';
import { satzfassung } from '../src/spiel/saetze.js';

/** Ordner und Dateien mit Sätzen für Spielende. Wer sie in `src/` direkt importiert, muss sie umschließen. */
const SPRECHORDNER = ['auftraege', 'bewohner', 'creatures', 'fassaden', 'fragmente', 'gegenstaende', 'gespraeche', 'moves', 'orte', 'regenten', 'regions',
  'strecken', 'stueck', 'wanderfiguren'];
const SPRECHDATEIEN = ['enden', 'heftnotizen', 'kartenzeichnungen', 'spuerfuchs-endzustand', 'techniken'];
/** Lesen nur Zahlen und Kennungen. */
const NUR_WERTE = new Set(['src/world/lod.ts → content/regions/oental.json', 'src/main.tsx → content/strecken/weg-nach-brannburg/lernbogen.json']);

const quelltexte = () => new Map(readdirSync('src', { recursive: true }).map(p => join('src', String(p)).replaceAll('\\', '/'))
  .filter(p => /\.tsx?$/.test(p)).map(p => [p, readFileSync(p, 'utf8')] as const));

/** Ordner, die `src/data/inhalte.ts` als Ganzes über `lade` liest. */
function geladeneOrdner(inhalte: string): Set<string> {
  const ordner = new Set<string>();
  for (const [, name, pfad] of inhalte.matchAll(/const (\w+) = import\.meta\.glob\('\.\.\/\.\.\/content\/([\w-]+)\/\*\.json'/g))
    if (new RegExp(`\\blade\\(${name},`).test(inhalte)) ordner.add(pfad);
  return ordner;
}

/** Direkte Importe von Textdateien, die an der Auswahl vorbeigehen. */
export function ungedeckteImporte(quellen = quelltexte()): string[] {
  const raus: string[] = [];
  for (const [pfad, text] of quellen) for (const m of text.matchAll(/from '(?:\.\.\/)+(content\/([^']+)\.json)'/g)) {
    const sprich = m[2].includes('/') ? SPRECHORDNER.includes(m[2].split('/')[0]) : SPRECHDATEIEN.includes(m[2]);
    if (sprich && !text.includes(`satzfassung('${m[1]}'`) && !NUR_WERTE.has(`${pfad} → ${m[1]}`)) raus.push(`${pfad} → ${m[1]}`);
  }
  return raus;
}

export function pruefeSatzliste(liste: Satzliste, schemas: Record<string, { safeParse: (x: unknown) => { success: boolean } }> = {}): string[] {
  const quellen = quelltexte(), ordner = geladeneOrdner(quellen.get('src/data/inhalte.ts')!);
  const fehler = ungedeckteImporte(quellen).map(x => `Textdatei ohne Auswahl: ${x}`);
  const code = new Map<string, string>();
  for (const { datei, alt, neu } of liste) {
    if (!existsSync(datei)) { fehler.push(`'${datei}' gibt es nicht`); continue; }
    if (!datei.startsWith('src/')) continue;
    if (!quellen.get(datei)?.includes(`textfassung('${alt}'`)) fehler.push(`${datei}: textfassung('${alt}') fehlt im Code`);
    if (code.has(alt) && code.get(alt) !== neu) fehler.push(`„${alt}“ hat im Code zwei neue Sätze`);
    code.set(alt, neu);
  }
  for (const datei of new Set(liste.map(s => s.datei).filter(d => d.startsWith('content/') && existsSync(d)))) {
    const [, oben, ...rest] = datei.split('/');
    if (!(rest.length === 1 && ordner.has(oben)) && ![...quellen.values()].some(t => t.includes(`satzfassung('${datei}'`)))
      fehler.push(`'${datei}' läuft nicht über satzfassung, der neue Satz erschiene nie`);
    try {
      const neu = satzfassung(datei, JSON.parse(readFileSync(datei, 'utf8')) as unknown, true, liste);
      const schema = rest.length === 1 ? schemas[oben] : undefined;
      for (const an of [false, true]) if (schema && !schema.safeParse(questfassung(neu, an)).success) fehler.push(`'${datei}' passt mit den neuen Sätzen nicht mehr ins Schema`);
    } catch (e) { fehler.push((e as Error).message); }
  }
  return fehler;
}
