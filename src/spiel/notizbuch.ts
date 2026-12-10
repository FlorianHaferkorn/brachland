/**
 * BRACHLAND — Das Heft: was der Brachgänger gehört, gelesen und gesehen hat (D392)
 *
 * `docs/design/BRACHLAND_Quests_v1.md` §2: Es gibt kein Auftragslog und keine Kartenmarke für Ziele
 * (Story-Struktur v1). Was es stattdessen gibt, ist ein Heft, das **wörtlich** festhält, was gesagt
 * wurde, was auf einem Fundstück stand und was an einer Zuflucht zu sehen war — mit dem Ort in
 * Worten, nicht als Marke. Es sagt nie, was als Nächstes zu tun ist; es sagt nur, was schon bekannt ist.
 * Das ist die Antwort auf den häufigsten Einwand gegen diese Bauweise: Wer nach drei Wochen
 * weiterspielt, weiss sonst nicht mehr, wer wo was wollte.
 *
 * **Abgeleitet, nicht mitgeschrieben** (wie `spiel/auftraege.ts`): Der Spielstand weiss bereits, welche
 * Fundstücke gelesen, welche Orte geöffnet und welche Aufträge angenommen sind. Das Heft ist eine
 * Sicht darauf. Das Einzige, was dafür neu im Stand steht, ist die Station einer Wanderfigur
 * (`wanderfigur-<id>:<n>` in `orte`, geschrieben in `main.tsx` `oeffneOrt`) — ohne sie wäre der Satz
 * einer Figur fort, sobald sie weiterzieht.
 *
 * **D572:** Angezeigt im Reiter „Heft“ (`ui/Menue.tsx` `Heft`), gegliedert von `heftSeiten` nach Person, Ort und
 * Fundstück. Dazu kommt, was eine Figurenlinie beim Festhalten eines Zweigs als **gesehen** vermerkt (`heft` am Zweig,
 * `content/figurenlinien/`) — etwa, dass der Mann am Bruchweg nicht mehr aufsteht. Was eine Figur gesagt hat, bleibt
 * stehen, wenn ihre Linie zerstört ist (Quests v1 §2.4 Regel 6).
 *
 * Reines Modul ohne three.js und React (`tests/notizbuch.test.ts`).
 */
import type { Auftrag, Figurenlinie, Fragment, Ort, Wanderfigur } from '../data/schema.js';

/** Der Teil des Spielstands, aus dem das Heft entsteht. Die Listen stehen in der Reihenfolge des Findens. */
export interface Heftstand {
  fragmente: readonly string[];
  orte: readonly string[];
  /** Aufträge mit Stand (`angenommen` | `abgeholt`); `unbekannt` steht nicht im Heft. */
  auftraege: Readonly<Record<string, string>>;
  /** D572: festgehaltene Zweige der Figurenlinien (`stand.linien`). Fehlt in alten Aufrufen: keine. */
  linien?: Readonly<Record<string, string>>;
}

export interface Heftinhalt {
  fragmente: readonly Fragment[];
  orte: readonly Ort[];
  auftraege: readonly Auftrag[];
  figuren: readonly Wanderfigur[];
  /** D572: Figurenlinien; nur Zweige mit `heft` schreiben etwas hinein. */
  linien?: readonly Figurenlinie[];
}

export interface Notiz {
  /** `gelesen`: Fundstück. `gesagt`: Bewohner, Wanderfigur, Auftrag. `gesehen`: Zuflucht. */
  art: 'gelesen' | 'gesagt' | 'gesehen';
  /** Wer oder was: Titel des Fundstücks, Name der Figur, Name der Zuflucht. */
  quelle: string;
  /** Wo, in Worten — nur wo es sich nicht aus `quelle` ergibt (Station einer Wanderfigur). */
  wo?: string;
  /** Der Wortlaut, unverändert aus den Inhalten. */
  text: string;
  /** Nur bei Aufträgen: der Titel, unter dem der Geber es gesagt hat. */
  auftrag?: string;
  /** Nur bei Aufträgen: Der Lohn ist abgeholt — die Sache ist zwischen beiden erledigt. */
  erledigt?: boolean;
  /** D572: woher die Notiz stammt — danach sortiert das Heft in seine Kategorien (`heftSeiten`). */
  von?: 'fundstueck' | 'figur' | 'bewohner' | 'auftrag' | 'zuflucht' | 'linie';
}

const STATION = /^wanderfigur-([a-z0-9-]+):(\d+)$/;

/**
 * Alle Einträge des Hefts: erst das Gelesene, dann Gesagtes und Gesehenes je Ort, jeweils in der
 * Reihenfolge, in der der Spieler es gefunden hat. Was er einem Bewohner an Aufträgen abgenommen hat,
 * steht direkt unter dessen Satz — so bleibt beisammen, was derselbe Mensch gesagt hat.
 *
 * Unbekannte IDs (Inhalt entfernt, anderer Stand) fallen still heraus: Das Heft darf nie der Grund
 * sein, dass ein alter Spielstand nicht lädt.
 */
export function notizbuch(stand: Heftstand, inhalt: Heftinhalt): Notiz[] {
  const raus: Notiz[] = [];
  for (const id of stand.fragmente) {
    const f = inhalt.fragmente.find(x => x.id === id);
    if (f) raus.push({ art: 'gelesen', von: 'fundstueck', quelle: f.titel, text: f.text });
  }
  for (const id of stand.orte) {
    const st = STATION.exec(id);
    if (st) {
      const figur = inhalt.figuren.find(x => x.id === st[1]);
      const station = figur?.stationen[Number(st[2])];
      if (figur && station) raus.push({ art: 'gesagt', von: 'figur', quelle: figur.name, wo: station.wo, text: station.text });
      continue;
    }
    const o = inhalt.orte.find(x => x.id === id);
    if (!o) continue;
    raus.push(o.art === 'bewohner' ? { art: 'gesagt', von: 'bewohner', quelle: o.name, text: o.text }
      : { art: 'gesehen', von: 'zuflucht', quelle: o.name, text: o.text });
    for (const a of inhalt.auftraege) {
      const s = stand.auftraege[a.id];
      if (a.geber !== o.id || (s !== 'angenommen' && s !== 'abgeholt')) continue;
      raus.push({ art: 'gesagt', von: 'auftrag', quelle: o.name, text: a.text, auftrag: a.titel, erledigt: s === 'abgeholt' });
    }
  }
  // D572: Was beim Festhalten eines Zweigs zu sehen war. Die Reihenfolge der Linien ist die der Daten — wann es
  // geschah, steht nicht im Stand; es kommt nach allem anderen, weil es eine Folge ist.
  for (const l of inhalt.linien ?? []) {
    const z = l.zweige.find(x => x.id === stand.linien?.[l.id]);
    if (z?.heft) raus.push({ art: 'gesehen', von: 'linie', quelle: z.heft.quelle, ...(z.heft.wo ? { wo: z.heft.wo } : {}), text: z.heft.text });
  }
  return raus;
}

/** Eine Seite im Heft: alles, was von einer Quelle stammt, in der Reihenfolge des Findens. */
export interface Heftseite { quelle: string; eintraege: Notiz[] }

/** Die Kategorien des Hefts in ihrer Reihenfolge (Unterreiter, D572 nach D574: Aufbau wie ein Kodex). */
export const HEFT_KATEGORIEN = [
  { id: 'personen', name: 'Personen' },
  { id: 'orte', name: 'Orte' },
  { id: 'gesehenes', name: 'Gesehenes' },
  { id: 'gelesenes', name: 'Gelesenes' },
] as const;
export type Heftkategorie = typeof HEFT_KATEGORIEN[number]['id'];

const KATEGORIE_VON: Record<NonNullable<Notiz['von']>, Heftkategorie> = {
  figur: 'personen', bewohner: 'personen', auftrag: 'personen', zuflucht: 'orte', linie: 'gesehenes', fundstueck: 'gelesenes',
};
/** Ohne `von` (Aufrufer vor D572): nach der Art. */
const kategorieVon = (n: Notiz): Heftkategorie =>
  n.von ? KATEGORIE_VON[n.von] : n.art === 'gesagt' ? 'personen' : n.art === 'gelesen' ? 'gelesenes' : 'orte';

/**
 * Das Heft zum Lesen gegliedert (Quests v1 §2.3: „ordnet nach Person und Ort“): **Personen** — unter einer Person
 * alles, was sie je gesagt hat, an jeder Station, ihre Aufträge darunter; **Orte** — was an einer Zuflucht zu sehen
 * war; **Gesehenes** — was bei einer Tat zu sehen war (festgehaltene Linienzweige); **Gelesenes** — Fundstücke im
 * Wortlaut. Jede Seite in der Reihenfolge, in der ihre erste Notiz kam; innerhalb einer Seite die Reihenfolge der
 * Notizen. Keine Zählung, kein Ziel, nichts Offenes.
 */
export function heftSeiten(notizen: readonly Notiz[]): Record<Heftkategorie, Heftseite[]> {
  const raus: Record<Heftkategorie, Heftseite[]> = { personen: [], orte: [], gesehenes: [], gelesenes: [] };
  for (const n of notizen) {
    const seiten = raus[kategorieVon(n)];
    const s = seiten.find(x => x.quelle === n.quelle);
    if (s) s.eintraege.push(n); else seiten.push({ quelle: n.quelle, eintraege: [n] });
  }
  return raus;
}

/**
 * Schlüssel einer Notiz für „schon gesehen“ (`stand.heftGesehen`, D572): Quelle, Ort, Auftrag und dessen Stand — ein
 * Auftrag, dessen Lohn abgeholt ist, gilt also wieder als neu. Der Wortlaut gehört nicht dazu (er kann in den
 * Inhalten nachgebessert werden, ohne dass das Heft alles als neu meldet).
 */
export const notizSchluessel = (n: Notiz) =>
  [n.art, n.quelle, n.wo ?? '', n.auftrag ?? '', n.erledigt ? 'erledigt' : ''].join('|');

/** Hat die Seite eine Notiz, die noch nicht gesehen ist? Nur ein Vermerk „neu“, keine Zahl. */
export const seiteNeu = (s: Heftseite, gesehen: ReadonlySet<string>) => s.eintraege.some(n => !gesehen.has(notizSchluessel(n)));

/**
 * An welchen Stationen der Spieler eine Figur angesprochen hat — die Grundlage dafür, ob sie ihm
 * später traut (Quests v1 §5). Aufsteigend, ohne Doppelte.
 */
export function gehoerteStationen(orte: readonly string[], figur: string): number[] {
  const n = orte.map(id => STATION.exec(id)).filter(m => m && m[1] === figur).map(m => Number(m![2]));
  return [...new Set(n)].sort((a, b) => a - b);
}
