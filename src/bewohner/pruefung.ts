/** BRACHLAND — Prüfung der Bewohner und Gespräche (D862): Verweise, Erreichbarkeit, Grenzen aus ADR-0022. Rein. */
import { wegZwischen } from './tageslauf.js';
import { ENDE, type Bewohner, type Bewohnerbedingung, type Gespraech, type Wanderfigur } from '../data/schema.js';
import { antwortenVon } from './gespraech.js';

export interface Bestand {
  orte: ReadonlyMap<string, { art: string; region: string }>;
  auftraege: ReadonlySet<string>; fragmente: ReadonlySet<string>; regenten: ReadonlySet<string>;
  gegenstaende: ReadonlySet<string>; gespraeche: ReadonlyMap<string, Gespraech>;
  /** Tiere mit fester Kennung, deren Ausgang ein Gespräch abfragen darf. */
  begegnungen: ReadonlySet<string>;
  /** Wer laut Stück vom Wasser trinkt (D867). */
  trinkende: ReadonlySet<string>;
  /** Wegelager, nach denen ein Gespräch fragen darf. */
  lager?: ReadonlySet<string>;
  /** Merker je Bewohner, für `merker` mit `bei`. */
  merkerVon: (bewohner: string) => ReadonlySet<string> | undefined;
}
/** Mehr zeigt das Fenster nicht auf einen Blick. ADR-0022 nennt zwei oder drei Antworten, dazu kommt das Weggehen. */
const ANTWORTEN_MAX = 4;

function bedingungen(b: Bestand, wenn: readonly Bewohnerbedingung[] | undefined, wo: string,
  merker: ReadonlySet<string> | undefined, bezuege: Gespraech['bezuege'] | undefined, melde: (t: string) => void) {
  for (const roh of wenn ?? []) {
    const x = roh.art === 'nicht' ? roh.b : roh;
    const id = (art: keyof Gespraech['bezuege'], name: string) => {
      const v = bezuege?.[art][name];
      return v === undefined ? name : v;
    };
    if (x.art === 'finde') { const f = id('fragmente', x.fragment); if (f !== null && !b.fragmente.has(f)) melde(`${wo}: Fragment „${f}“ fehlt`); }
    if (x.art === 'auftrag' || x.art === 'erreicht') { const a = id('auftraege', x.auftrag); if (a !== null && !b.auftraege.has(a)) melde(`${wo}: Auftrag „${a}“ fehlt`); }
    if ((x.art === 'regent' || x.art === 'heile') && !b.regenten.has(x.regent)) melde(`${wo}: Regent „${x.regent}“ fehlt`);
    if (x.art === 'ausgang' && bezuege?.begegnungen[x.begegnung] === undefined) melde(`${wo}: Begegnung „${x.begegnung}“ steht nicht in bezuege`);
    else if (x.art === 'ausgang') { const t = bezuege!.begegnungen[x.begegnung]; if (t !== null && !b.begegnungen.has(t)) melde(`${wo}: Tier „${t}“ fehlt`); }
    if (x.art === 'lager' && !b.lager?.has(x.lager)) melde(`${wo}: Wegelager „${x.lager}“ fehlt`);
    if (x.art === 'getrunken' && !b.trinkende.has(x.wer)) melde(`${wo}: „${x.wer}“ trinkt laut Stück nie`);
    if (x.art === 'merker') {
      const m = x.bei ? b.merkerVon(x.bei) : merker;
      if (!m?.has(x.merker)) melde(`${wo}: Merker „${x.merker}“ ist nirgends erklärt`);
    }
  }
}

export function pruefeGespraech(d: Gespraech, b: Bestand): string[] {
  const fehler: string[] = [], melde = (t: string) => fehler.push(`${d.id} · ${t}`);
  const merker = new Set(Object.keys(d.merker)), gesetzt = new Set<string>();
  const letzter = d.einstiege.at(-1)!;
  if (letzter.wenn || letzter.einmal) melde('der letzte Einstieg muss ohne Bedingung gelten');
  if (!d.knoten[letzter.knoten]?.still || d.knoten[letzter.knoten].fassungen.some(f => f.wenn)) melde('der letzte Einstieg braucht einen stillen Knoten ohne Bedingung');
  const offen: string[] = [], gesehen = new Set<string>();
  const gehe = (k: string, wo: string) => {
    if (k === ENDE) return;
    if (!d.knoten[k]) melde(`${wo}: Knoten „${k}“ fehlt`);
    else if (!gesehen.has(k)) { gesehen.add(k); offen.push(k); }
  };
  for (const e of d.einstiege) { bedingungen(b, e.wenn, `Einstieg ${e.knoten}`, merker, d.bezuege, melde); gehe(e.knoten, 'Einstieg'); }
  while (offen.length) {
    const name = offen.pop()!, k = d.knoten[name];
    if (k.liste && !d.listen[k.liste]) { melde(`${name}: Liste „${k.liste}“ fehlt`); continue; }
    const antworten = antwortenVon(d, k);
    if (antworten.length > ANTWORTEN_MAX) melde(`${name}: ${antworten.length} Antworten, höchstens ${ANTWORTEN_MAX}`);
    // Derselbe Wortlaut darf je nach Lage woanders hinführen; ununterscheidbar darf er nicht sein.
    if (new Set(antworten.map(a => a.text + JSON.stringify(a.wenn ?? null))).size !== antworten.length) melde(`${name}: zwei gleiche Antworten`);
    for (const f of k.fassungen) bedingungen(b, f.wenn, name, merker, d.bezuege, melde);
    for (const a of antworten) { bedingungen(b, a.wenn, name, merker, d.bezuege, melde); gehe(a.nach, name); }
    for (const f of [...k.folgen ?? [], ...antworten.flatMap(a => a.folgen ?? [])]) {
      if (f.art === 'merke') { gesetzt.add(f.merker); if (!merker.has(f.merker)) melde(`${name}: Merker „${f.merker}“ ist nicht erklärt`); }
      if (f.art === 'gib' && !b.gegenstaende.has(f.gegenstand)) melde(`${name}: Gegenstand „${f.gegenstand}“ fehlt`);
      if (f.art === 'auftrag') {
        const id = d.bezuege.auftraege[f.auftrag] === undefined ? f.auftrag : d.bezuege.auftraege[f.auftrag];
        if (id !== null && !b.auftraege.has(id)) melde(`${name}: Auftrag „${id}“ fehlt`);
      }
    }
  }
  for (const k of Object.keys(d.knoten)) if (!gesehen.has(k)) melde(`Knoten „${k}“ ist nicht erreichbar`);
  for (const m of merker) if (!gesetzt.has(m)) melde(`Merker „${m}“ wird nie gesetzt`);
  return fehler;
}

export function pruefeBewohner(x: Bewohner, b: Bestand): string[] {
  const fehler: string[] = [], melde = (t: string) => fehler.push(`${x.id} · ${t}`);
  const g = x.gespraech ? b.gespraeche.get(x.gespraech) : undefined;
  if (b.orte.get(x.ort)?.art !== 'bewohner') melde(`Ort „${x.ort}“ ist kein Bewohner`);
  if ((x.fenster || x.drinnen) && !x.gespraech) melde('`fenster` und `drinnen` brauchen ein Gespräch');
  if (x.gespraech && !g) melde(`Gespräch „${x.gespraech}“ fehlt`);
  const merker = g && new Set(Object.keys(g.merker));
  for (const [i, f] of x.bemerkungen.entries()) {
    bedingungen(b, f.wenn, `Bemerkung ${i + 1}`, merker, g?.bezuege, melde);
    if (f.zeilen.length !== 1) melde(`Bemerkung ${i + 1}: genau eine Replik`);
  }
  for (const w of x.wege) for (const p of [w.von, w.nach]) if (!x.plaetze[p]) melde(`Weg ${w.von}–${w.nach}: Platz „${p}“ fehlt`);
  const l = x.geleit;
  if (l) {
    if (l.wer !== x.id) melde(`Geleit nennt „${l.wer}“`);
    if (l.nachMerker && !merker?.has(l.nachMerker)) melde(`Geleit: Merker „${l.nachMerker}“ ist nirgends erklärt`);
    if (!l.nachMerker) melde('Geleit braucht `nachMerker`');
    if (l.neben && !b.orte.has(l.neben.meidet)) melde(`Geleit: „${l.neben.meidet}“ fehlt`);
  }
  const letzter = x.ablaeufe.at(-1);
  if (letzter?.wenn) melde('der letzte Ablauf muss ohne Bedingung gelten');
  for (const a of x.ablaeufe) {
    bedingungen(b, a.wenn, `Ablauf ${a.id}`, merker, g?.bezuege, melde);
    a.bloecke.forEach((k, i) => { if (i && k.ab <= a.bloecke[i - 1].ab) melde(`Ablauf ${a.id}: Blöcke nicht aufsteigend`); });
    // Jeder Wechsel, der im Tageslauf vorkommen kann, braucht einen Fußweg.
    const folge = a.bloecke.map(k => k.stationen);
    const paare = folge.flatMap((s, i) => {
      const danach = folge[(i + 1) % folge.length][0].platz;
      return s.flatMap((y, n) => [[y.platz, s[(n + 1) % s.length].platz], [y.platz, danach]]);
    });
    for (const [von, nach] of paare) {
      if (!x.plaetze[von]) { melde(`Ablauf ${a.id}: Platz „${von}“ fehlt`); continue; }
      if (von !== nach && x.plaetze[nach]) try { wegZwischen(x, von, nach, p => p); } catch { melde(`Ablauf ${a.id}: kein Weg ${von}–${nach}`); }
    }
  }
  return fehler;
}

/**
 * D1108: Jede Station hat einen Einstieg, der nur dort und nur einmal gilt, und das Gespräch fragt nach keiner anderen.
 * Weitere Bedingungen darf er nur haben, wenn ein Einstieg davor genau den Gegenfall aufnimmt. Sonst bliebe die Figur stumm.
 */
export function pruefeWanderfigur(f: Wanderfigur, b: Bestand): string[] {
  if (!f.gespraech) return [];
  const g = b.gespraeche.get(f.gespraech);
  if (!g) return [`${f.id} · Gespräch „${f.gespraech}“ fehlt`];
  const fehler: string[] = [], plaetze = f.stationen.map((_, i) => `station-${i + 1}`);
  const platz = (wenn?: readonly Bewohnerbedingung[]) => (wenn ?? []).flatMap(x => (x.art === 'platz' ? [x.platz] : []));
  for (const e of g.einstiege) for (const p of platz(e.wenn)) if (!plaetze.includes(p)) fehler.push(`${f.id} · Einstieg ${e.knoten}: „${p}“ gibt es nicht`);
  const dort = (p: string) => g.einstiege.filter(e => platz(e.wenn)[0] === p).map(e => ({ einmal: e.einmal, rest: e.wenn!.filter(x => x.art !== 'platz') }));
  const deckt = (vorher: { rest: Bewohnerbedingung[] }[], x: Bewohnerbedingung) => x.art === 'nicht' && vorher.some(v => v.rest.length === 1 && JSON.stringify(v.rest[0]) === JSON.stringify(x.b));
  for (const p of plaetze) if (!dort(p).some((e, i, alle) => e.einmal && e.rest.every(x => deckt(alle.slice(0, i), x)))) fehler.push(`${f.id} · ${p} hat keinen einmaligen Einstieg`);
  return fehler;
}
