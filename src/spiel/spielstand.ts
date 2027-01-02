/**
 * BRACHLAND — Spielstand
 *
 * Was gespeichert wird, ist die kürzeste Beschreibung dessen, was der Spieler getan
 * hat: Team, gefangene und besiegte Vorkommen, Position. Alles andere — wo welche
 * Kreatur steht, wie das Terrain aussieht — folgt deterministisch aus Weltdaten und
 * Seed und wäre gespeichert nur Ballast.
 *
 * IndexedDB statt localStorage: Der Spielstand wächst mit dem Team und den besiegten
 * Vorkommen, und localStorage ist synchron — jeder Schreibvorgang würde ein Bild
 * kosten. `idb` ist bereits Abhängigkeit für genau diesen Zweck.
 */
import { openDB, type IDBPDatabase } from 'idb';

import { Bewohnerstand, Eimerstand, SpielstandDaten, SpielzeitMs, VorschauWebp } from '../data/schema.js';
import { AKTUELLE_VERSION, ALTER_SCHLUESSEL, PLAETZE, beginneNeu, erkenneVersion, exportiere, importiere, ladePlatz, listePlaetze,
         listeSicherungen, schluessel, schreibePlatz, verpacke, type Ablage, type Einfuhr, type Platz,
         type Huelle, type PlatzKopf, type Schreibung } from './speicherformat.js';
import type { Zustand } from '../engine/battle.js';
import { spielstartAdresse } from '../spieler/controller.js';
import type { HeldWahl } from '../spieler/held.js';
import type { WaffenStufen } from './schmiede.js';
import { LEERER_REVIERSTAND, type Begegnung, type Revierstand } from './reviere.js';
import type { Tauchluft } from '../spieler/tauchen.js';
import { fuelleMarke, hebeMarke } from './marke.js';
import { neueSpielplatzbindung, type Platzwechsel } from './spielplatz.js';
import { seitennavigation } from './wiederaufnahme.js';

/**
 * Version des Speicherformats (D415): 2 = Stand in der Hülle (`spiel/speicherformat.ts`), 3 = mit Revieren (D416).
 * Version 1 war der nackte Stand bis D415; er wird beim Laden migriert, nicht verworfen.
 */
export const SPIELSTAND_VERSION = AKTUELLE_VERSION;

export interface TeamEintrag {
  kreatur: string;
  /**
   * Stufe im Sinne von **Erfahrungsstufe** (1…40), nicht Mutationsstufe.
   *
   * Die Mutation folgt daraus (`mutationBei`) und wird nicht gespeichert: Sie ist
   * ableitbar, und was ableitbar ist, gehört nicht in einen Spielstand — sonst
   * driften die beiden auseinander, sobald sich eine Schwelle ändert.
   */
  stufe: number;
  erfahrung: number;
  /** Rest-KP. Wird beim Laden übernommen, damit ein Rückzug etwas kostet. */
  kp: number;
  /**
   * Befall-Zustand (G-138). Nicht ableitbar: Ein befallener Wildling bleibt befallen, bis ihn eine
   * Reinigung zurückführt — und die Narbe folgt dann aus der Herkunft (`NARBE`), nicht aus dem
   * Stand. Fehlt in älteren Ständen und heisst dann `rein`. Ohne Versionssprung (siehe `orte`).
   */
  zustand?: Zustand;
}

export interface Spielstand {
  /** Optional seit dem zweiten Durchgang. Echte aktive Spielzeit und WebP als Datenadresse. */
  spielzeitMs?: number;
  vorschau?: string;
  version: number;
  team: TeamEintrag[];
  /** IDs bereits gefangener Vorkommen — die stehen nicht mehr in der Welt. */
  gefangen: string[];
  /**
   * IDs besiegter Vorkommen. Kommen später wieder, aber nicht in derselben Sitzung. Seit D417 auch die im
   * Echtzeitkampf **getöteten Tiere** (`<kreatur>:<lager>:<platz>:<zeit>`, `spiel/begegnungen.ts`).
   */
  besiegt: string[];
  /** Fehlt bei früheren Spielständen. Der damals lebende Fuchs bleibt heilbar. */
  marionette?: 'aktiv' | 'erloschen';
  /**
   * D417: IDs der mit der Marke **gereinigten** Tiere, Format wie `besiegt`. Aufträge mit Ziel `reinige`,
   * die Läuterung (`spiel/marke.ts`) und der Zähler der Mönche (¼) lesen diese Liste. Migration v3 übernimmt
   * die alten `gefangen` (bis D417 zählte das Aufnehmen als Reinigen, D375).
   */
  gereinigt: string[];
  /**
   * D417: die Marke — nur die Ladungen jetzt. Fassung, Läuterung und Stufe folgen aus `gereinigt` und
   * `regenten` (`spiel/marke.ts`), werden also nicht gespeichert.
   */
  marke: { ladung: number };
  /** D780: Lebensvorrat der Spielfigur als Anteil (0…1]; fehlt = voll (`kampf/lebensvorrat.ts`). Ohne Versionssprung. */
  leben?: number;
  /** D411: verbleibende Flaschenluft und Nummer der letzten bestätigten Füllung. */
  tauchluft?: Tauchluft;
  /** D863: Uhr und Gedächtnis der Bewohner. Auch die Oberfläche speichert die Uhr beim Warten. */
  bewohner?: Bewohnerstand;
  /** D867: der volle Eimer im Stück (`spiel/eimer.ts`); nur mit `?stueck=1` geschrieben. Ohne Versionssprung. */
  eimer?: Eimerstand;
  position: [number, number];
  /**
   * Region, in deren Metern `position` steht (ADR-0014). Alte Stände kennen das Feld nicht und
   * bekommen über `LEERER_STAND` das Œntal — dort sind sie entstanden.
   */
  region: string;
  gesehen: string[];
  /** Gegenstände im Beutel: ID zu Anzahl. Nicht vorhandene ID heißt null Stück. */
  beutel: Record<string, number>;
  /** Gelesene Fragmente. Die Leseliste im Spiel besteht aus genau diesen. */
  fragmente: string[];
  /**
   * Besuchte Orte — die Karte zeichnet **nur** diese ein.
   *
   * Ohne das Feld wäre die Karte entweder allwissend (verrät jede Zuflucht, bevor
   * man sie gefunden hat) oder leer. Beides wäre falsch.
   *
   * **Ohne Versionssprung hinzugefügt**, und das war Absicht: Bis D415 verwarf `ladeStand`
   * bei abweichender Version den ganzen Stand, ergänzte aber fehlende Felder aus
   * `LEERER_STAND`. Seit D415 gibt es eine Migrationskette (`spiel/speicherformat.ts`);
   * ein neues Feld mit sicherem Standard braucht trotzdem keinen Sprung (`ergaenzeStand`).
   */
  orte: string[];
  /**
   * Besiegte Regenten. Ein Regent ist kein Vorkommen in `besiegt`.
   */
  regenten: string[];
  /**
   * Geheilte Regionen nach Regenten-ID (D240): besiegt **und** Reinkulturen eingesetzt. Nicht
   * ableitbar — das Einsetzen verbraucht Gegenstände. Ohne Versionssprung (siehe `orte`).
   */
  geheilt: string[];
  /** G-146: Der Stau ist seit der ersten erfolgreich gespeicherten Rast nach dem Sieg abgeflossen. */
  talwandel?: boolean;
  /**
   * Aufträge: angenommen oder Belohnung abgeholt.
   *
   * Der **Fortschritt** steht bewusst nicht hier: Ob drei Sporenhähne besiegt sind,
   * folgt aus `besiegt` (siehe `spiel/auftraege.ts`). Gespeichert wird nur, was
   * nicht ableitbar ist — sonst gäbe es zwei Wahrheiten über dieselbe Sache.
   */
  auftraege: Record<string, 'angenommen' | 'abgeholt'>;
  /**
   * D355: Richtungskampf (ADR-0009) an oder aus — eine Spieleinstellung, kein Weltzustand. Ohne
   * Versionssprung ergänzt (Standard an, wie bisher), siehe `orte`.
   */
  richtungskampf: boolean;
  /**
   * Die Hauptfigur aus dem Charakter-Editor (D175). `null` heisst: noch nicht gewählt — dann zeigt
   * das Spiel den Editor vor dem ersten Schritt. Ohne Versionssprung (siehe `orte`).
   */
  held: HeldWahl | null;
  /** Stufen aus der Schmiede (D177), je Waffe 0…3. Ohne Versionssprung. */
  waffenStufen: WaffenStufen;
  /**
   * Wann ein Wegelager zuletzt geschlagen wurde (D178, ms seit 1970). Nach `LAGER_RUHE_MS` sitzt
   * dort wieder jemand — das Kopfgeld-Brett beim Wirt zeigt, wo. Ohne Versionssprung.
   */
  lagerSieg: Record<string, number>;
  /** D899: bei welcher Rast (`reviere.rasten`) ein Tausch „einmal je Rast“ zuletzt lief, je Tausch-ID. Ohne Versionssprung. */
  getauscht?: Record<string, number>;
  /** D899: Reviere, die ihren Lohn für die Ruhe schon gegeben haben. Ohne Versionssprung. */
  ruhelohn?: string[];
  /**
   * D904: Kleintiere, die ein Auftrag loswerden will und die weggelaufen sind. Eigenes Feld, weil `besiegt` als Töten zählt
   * (Reviere, Zähler der Mönche, Bewohner). Fehlt in Ständen davor.
   */
  vertrieben?: string[];
  /**
   * D1802: Tiere und Regenten (`regent:<id>`), die nur noch erlöst werden konnten. Sie sind tot und stehen nicht mehr in der
   * Welt. Ob sie zusätzlich als gereinigt oder getötet zählen, sagt `content/erloesen.json`. Ohne Versionssprung.
   */
  erloest?: string[];
  /** D1802: Erlöste, die noch etwas tragen. Sie liegen, bis es genommen ist (`liegende.ts`). Ohne Versionssprung. */
  liegende?: import('./liegende.js').Liegender[];
  /** D1803: Regenten, die mit `?regentenlohn=1` fielen und deshalb keinen Gleiter geben. Ältere Siege fehlen hier und geben ihn weiter. */
  ohneGleiter?: string[];
  /**
   * D900: Sudflasche. `getrunken` gilt nur für die Rast `rast` (`reviere.rasten`), danach ist sie wieder voll;
   * `schlucke` und `staerke` zählen den Ausbau bei der Magd. Ohne Versionssprung.
   */
  flasche?: { rast: number; getrunken: number; schlucke: number; staerke: number;
    /** D907: Kraut in der Flasche, gilt nur für die Rast `rast`. */
    beigabe?: { gegenstand: string; rast: number; dazu?: string } };
  /** D907: gepflückte Sammelstellen → Zahl der Rasten in diesem Augenblick. Ohne Versionssprung. */
  gepflueckt?: Record<string, number>;
  /** D911: Bündel, die nach einem Tod draußen liegen oder getragen werden. Ohne Versionssprung. */
  buendel?: import('./buendel.js').Buendel[];
  /** D915: Fundstücke, deren Fund schon im Beutel war (`funde.ts`). */
  funde?: string[];
  /** D909: gelernte Techniken. Die verdiente Einsicht folgt aus dem Stand und wird nicht gespeichert. Ohne Versionssprung. */
  gelernt?: string[];
  /** D908: gekochte Dauersude, jeder mit dem Gegner, dessen Mark oder Abwurf darin ist. Ohne Versionssprung. */
  gebraut?: { sud: string; von: string }[];
  /** D906: getragenes Kleidungsstück, ein Platz. Es bleibt im Beutel. Ohne Versionssprung. */
  kleidung?: string;
  /** Zuletzt benutzte Zuflucht (D179): Dort wacht man nach einer Niederlage auf. */
  letzteZuflucht?: string;
  /**
   * D416 (Version 3): was der Kampf je Begegnung gemeldet hat — getötet, gereinigt, umgangen, mit Lage. Das Revier
   * folgt aus der Lage (`spiel/reviere.ts`), es wird nicht gespeichert. Geschrieben von `vermerkeBegegnung`.
   */
  begegnungen: Begegnung[];
  /** D416 (Version 3): was Rasten an den Revieren entschieden haben (Verhärtung, Nachwachsen, Zahl der Rasten). */
  reviere: Revierstand;
}

const BASIS_STAND: Spielstand = {
  version: SPIELSTAND_VERSION,
  held: null,
  waffenStufen: { klinge: 0, axt: 0, speer: 0 },
  lagerSieg: {},
  team: [],
  gefangen: [],
  besiegt: [],
  gereinigt: [],
  // Die Marke startet voll: Fassung ohne Regent und ohne Läuterung (`content/reinigen.json`, heute 4).
  marke: fuelleMarke({ gereinigt: [], regenten: [] }),
  position: [0, 0],
  region: 'oental',
  gesehen: [],
  // Zwei Sude als Reisevorrat.
  beutel: { kraeutersud: 2 },
  fragmente: [],
  orte: [],
  regenten: [],
  geheilt: [],
  auftraege: {},
  richtungskampf: true,
  begegnungen: [],
  reviere: LEERER_REVIERSTAND,
};

// Neue Begegnungen nur bei Spielbeginn anlegen, nie durch das Auffüllen früherer Stände.
export const LEERER_STAND: Spielstand = { ...BASIS_STAND, marionette: 'aktiv' };

/**
 * Fehlende Felder älterer Stände aus `BASIS_STAND` ergänzen, statt den Stand zu verwerfen — ein
 * verlorener Spielstand ist schlimmer als ein leerer Beutel. Läuft nach jeder Migration (D415).
 */
export function ergaenzeStand(roh: Record<string, unknown>): Spielstand {
  // D417: Felder der Marke aus dem alten Stand ableiten (idempotent, wie Migration v3) — nicht aus
  // `LEERER_STAND`, sonst begänne `gereinigt` leer und alte `gefangen` verlören ihren Auftragsfortschritt.
  roh = hebeMarke(roh);
  // D863: Ein beschädigtes Gedächtnis der Bewohner darf nicht den ganzen Stand kosten.
  const { bewohner: rohBewohner, eimer: rohEimer, vorschau, spielzeitMs, ...rest } = roh, bewohner = Bewohnerstand.safeParse(rohBewohner).data;
  const eimer = Eimerstand.safeParse(rohEimer).data;
  roh = { ...rest, ...(bewohner && { bewohner }), ...(eimer && { eimer }),
    ...(spielzeitMs !== undefined && SpielzeitMs.safeParse(spielzeitMs).success && { spielzeitMs }),
    ...(vorschau !== undefined && VorschauWebp.safeParse(vorschau).success && { vorschau }) };
  return {
    ...BASIS_STAND, ...roh,
    beutel: roh.beutel ?? {},
    fragmente: roh.fragmente ?? [],
    orte: roh.orte ?? [],
    regenten: roh.regenten ?? [],
    auftraege: roh.auftraege ?? {},
    begegnungen: roh.begegnungen ?? [],
    reviere: roh.reviere ?? LEERER_REVIERSTAND,
  } as Spielstand;
}

const DB = 'brachland';
/**
 * Version der **Datenbank**, nicht des Speicherformats. Bis D415 hiessen beide `SPIELSTAND_VERSION`;
 * getrennt, weil ein Formatsprung sonst ein IndexedDB-Upgrade auslöste und ein älterer Build die
 * Datenbank danach nicht mehr öffnen könnte (`VersionError`).
 */
const DB_VERSION = 1;
const LADEN = 'spielstand';

let db: Promise<IDBPDatabase> | null = null;
function hole() {
  db ??= openDB(DB, DB_VERSION, {
    upgrade(d) { if (!d.objectStoreNames.contains(LADEN)) d.createObjectStore(LADEN); },
  });
  return db;
}

// Der Beleg enthält die tatsächlich gelesenen Hüllen, solange das Dokument auf deren Stand spielt.
type Platzbeleg = Map<string, string | undefined>;

async function schreibePaar(aktuell: string, rast: string, huelle: Huelle, raste: boolean,
  erwartet?: Platzbeleg, vorgaengerGesichert = false): Promise<boolean> {
  const tx = (await hole()).transaction(LADEN, 'readwrite');
  // Auch ein synchroner Fehler beim zweiten Auftrag kann den ersten nachträglich ablehnen.
  const auftraege: Promise<unknown>[] = [tx.done];
  try {
    let vorhandeneRast: unknown;
    if (erwartet) {
      const gelesen = new Map(await Promise.all(
        [...new Set([aktuell, rast, ...erwartet.keys()])].map(async k => [k, await tx.store.get(k)] as const)));
      vorhandeneRast = gelesen.get(rast);
      // Ein älteres Dokument darf auch bei Rückfall auf eine bekannte Rast keine neuere Hülle ersetzen.
      const neuer = [gelesen.get(aktuell), vorhandeneRast].some(roh => (erkenneVersion(roh) ?? 0) > AKTUELLE_VERSION);
      const fremd = [...erwartet].some(([k, stand]) => JSON.stringify(gelesen.get(k)) !== stand);
      if ((neuer && !vorgaengerGesichert) || fremd) {
        await tx.done;
        return false;
      }
    }
    auftraege.push(tx.store.put(huelle, aktuell));
    if (raste) auftraege.push(tx.store.put(huelle, rast));
    else if (vorhandeneRast === undefined) auftraege.push(tx.store.getKey(rast).then(key =>
      key === undefined ? tx.store.put(huelle, rast) : key));
    await Promise.all(auftraege);
    return true;
  } catch (fehler) {
    try { tx.abort(); } catch { /* bereits beendet */ }
    await Promise.allSettled(auftraege);
    throw fehler;
  }
}

/** IndexedDB als `Ablage` für `spiel/speicherformat.ts`. */
const ablage: Ablage & { vorschau?: Platzvorschau } = {
  lies: async k => (await hole()).get(LADEN, k),
  schreibe: async (k, v) => { await (await hole()).put(LADEN, v, k); },
  sicherePaar: async (...argumente) => { await schreibePaar(...argumente); },
  schluessel: async () => (await (await hole()).getAllKeys(LADEN)).map(String),
};

/** Die Spielseite bindet die Bildquelle in der neuen Oberfläche (Vorgabe, `oberflaeche=0` ohne). */
interface Platzvorschau {
  lade: (stand: Spielstand) => void;
  schreibe: (stand: Spielstand, rast?: boolean) => Spielstand;
}
export function setzePlatzvorschau(vorschau: Platzvorschau) { ablage.vorschau = vorschau; }

/** Jede vorhandene Fassung zählt, auch wenn sie sich nicht lesen lässt. */
function belegschluessel(platz: Platz): string[] {
  const schluesselDesPlatzes = [schluessel(platz, 'aktuell'), schluessel(platz, 'rast')];
  if (platz === 1) schluesselDesPlatzes.push(ALTER_SCHLUESSEL);
  return schluesselDesPlatzes;
}

/** Leere prüfen und beide Fassungen einfügen, bevor ein anderer Tab denselben Platz schreiben kann. */
async function legeLeereFassungenAn(platz: Platz, aktuell: string, rast: string, huelle: Huelle): Promise<boolean> {
  const tx = (await hole()).transaction(LADEN, 'readwrite');
  const auftraege: Promise<unknown>[] = [tx.done];
  try {
    const belege = await Promise.all(belegschluessel(platz).map(k => tx.store.getKey(k)));
    if (belege.some(k => k !== undefined)) {
      await tx.done;
      return false;
    }
    auftraege.push(tx.store.add(huelle, aktuell));
    auftraege.push(tx.store.add(huelle, rast));
    await Promise.all(auftraege);
    return true;
  } catch (fehler) {
    try { tx.abort(); } catch { /* bereits beendet */ }
    await Promise.allSettled(auftraege);
    throw fehler;
  }
}

type SchreibungMitBeleg = { ok: true; beleg: Platzbeleg } | { ok: false; grund: string; fremd?: true };

async function schreibeMitPlatzbeleg(platz: Platz, stand: Spielstand, opt: { rast?: boolean },
  erwartet?: Platzbeleg): Promise<SchreibungMitBeleg> {
  let beleg: Platzbeleg | undefined;
  const ergebnis = await schreibePlatz({
    ...ablage,
    sicherePaar: async (aktuell, rast, huelle, raste) => {
      const geschrieben = erwartet
        ? await schreibePaar(aktuell, rast, huelle, raste, erwartet)
        : await legeLeereFassungenAn(platz, aktuell, rast, huelle);
      if (geschrieben) beleg = new Map([[aktuell, JSON.stringify(huelle)]]);
    },
  }, platz, stand, opt);
  if (!ergebnis.ok) return ergebnis;
  if (beleg) return { ok: true, beleg };
  return { ok: false, fremd: true, grund: erwartet
    ? `Platz ${platz} wurde inzwischen in einem anderen Fenster gespeichert. Bitte neu laden.`
    : `Platz ${platz} ist inzwischen belegt oder enthält eine unlesbare Fassung.` };
}

// Ein expliziter Import oder Neustart sichert die Vorgänger und erhält den Beleg der eigenen Transaktion.
async function ersetzeMitPlatzbeleg(platz: Platz, stand: Spielstand): Promise<Schreibung> {
  const vorgaenger: Platzbeleg = new Map();
  let ersetzt = false;
  const ergebnis = await beginneNeu({
    ...ablage,
    lies: async k => {
      const roh = await ablage.lies(k);
      vorgaenger.set(k, JSON.stringify(roh));
      return roh;
    },
    sicherePaar: async (aktuell, rast, huelle, raste) => {
      // BeginneNeu hat genau diese Vorgänger gesichert. Neu eingetroffene Fassungen bleiben stehen.
      ersetzt = await schreibePaar(aktuell, rast, huelle, raste, vorgaenger, true);
      if (ersetzt) platzbasis = new Map([[aktuell, JSON.stringify(huelle)]]);
    },
  }, platz, stand);
  if (!ergebnis.ok || ersetzt) return ergebnis;
  platzbasis = 'fremd';
  return { ok: false, grund: `Platz ${platz} wurde während der Sicherung geändert. Bitte neu laden.` };
}

const spielplatz = neueSpielplatzbindung({
  dauerhaft: () => localStorage,
  sitzung: () => sessionStorage,
  leseZielregion: async platz => {
    const stand = await ladePlatz(ablage, platz, ergaenzeStand, undefined, true);
    return stand.art === 'geladen' ? stand.stand.region : undefined;
  },
  speicherproblem: () => problem,
  belegeAbfahrt: () => {
    if (!seitennavigation.beginneReise()) return undefined;
    if (seitennavigation.fahreAb()) return seitennavigation.brichReiseAb;
    seitennavigation.brichReiseAb();
    return undefined;
  },
  neuStarten: () => {
    if (!seitennavigation.darfSchreiben()) throw Error('Das Dokument kann nicht wechseln');
    location.replace(spielstartAdresse(location.search));
  },
});

/** Der Platz dieses Dokuments bleibt auch während eines Wechsels fest gebunden. */
export function aktiverPlatz(): Platz {
  return spielplatz.aktiverPlatz();
}

export function wechsleSpielplatz(platz: Platz, letzterAuftrag: () => Promise<void>,
  regionBekannt: (region: string) => boolean): Promise<Platzwechsel> {
  return spielplatz.wechsle(platz, letzterAuftrag, regionBekannt);
}

/** Legt ausschließlich auf einem leeren anderen Platz einen vollständigen Startstand an. */
export function starteLeerenSpielplatz(platz: Platz, position: Spielstand['position'], letzterAuftrag: () => Promise<void>): Promise<Platzwechsel> {
  return spielplatz.starteLeer(platz, letzterAuftrag, async ziel => {
    try { return await schreibeMitPlatzbeleg(ziel, { ...LEERER_STAND, position }, { rast: true }); }
    catch { return { ok: false, grund: 'Der neue Spielstand konnte nicht gesichert werden.' }; }
  });
}

// Nur eine erfolgreich geprüfte Leere erlaubt den ersten Autosave.
type Platzbasis = 'unbekannt' | 'leer' | 'fremd' | Platzbeleg;
let platzbasis: Platzbasis = 'unbekannt';
let letzterLadeversuch = 0;
let hatEinstiegGeprueft = false;
const fremdeSchreibung = Symbol('Platz wurde inzwischen gespeichert');

/** Die Reisekennung bindet den Aufbruch an genau die zuletzt gelesenen oder geschriebenen Fassungen.
 * Nur im eigenen Sitzungsspeicher, nie in der URL. Auch die Rückfallebene der Rast bleibt erkennbar. */
export function reisebeleg(): string | undefined {
  return typeof platzbasis === 'string' ? undefined : JSON.stringify([...platzbasis]);
}

/** Der laufende Stand muss nach einer fremden Schreibung neu geladen werden. */
export const fremderStand = (): boolean => platzbasis === 'fremd';

/**
 * Meldungen der letzten Ladung (migriert, Rückfall auf die Rast, Sicherung aufbewahrt, Speicher gesperrt)
 * — `main.tsx` zeigt die erste als Hinweis. Leer, wenn alles glatt ging.
 */
export let letzteMeldungen: string[] = [];

/** Vor dem Szenenimport lesen. Der reguläre Start bearbeitet Migration und Sicherungen. */
export async function leseWiederaufnahmeRegion(): Promise<string | null | undefined> {
  try {
    if (!spielplatz.hatLesbareWahl()) return undefined;
    hatEinstiegGeprueft = true;
    const platz = aktiverPlatz();
    // Nur ein nachweislich leerer Speicher erlaubt den frühen Standardabruf.
    if (await (await hole()).count(LADEN) === 0) return null;
    const ladung = await ladePlatz(ablage, platz, ergaenzeStand, new Date(), true);
    return ladung.art === 'geladen' ? ladung.stand.region : undefined;
  } catch {
    return undefined;
  }
}

/** Den gewählten Platz laden. Ohne offene Reise muss die Spielkarte zum geladenen Stand gehören. */
export async function ladeStand(kartenregion?: string): Promise<Spielstand | null> {
  if (!spielplatz.hatLesbareWahl()) {
    letzteMeldungen = ['Die Spielstandwahl ist gesperrt. Bitte neu laden, sobald der Sitzungsspeicher wieder erreichbar ist.'];
    return null;
  }
  const versuch = ++letzterLadeversuch;
  const kartePasst = (stand: Spielstand) => stand.region === (kartenregion
    ?? (hatEinstiegGeprueft && typeof location !== 'undefined'
      ? new URLSearchParams(location.search).get('region') ?? LEERER_STAND.region
      : stand.region));
  const beleg: Platzbeleg = new Map();
  try {
    const l = await spielplatz.schreibe(platz => ladePlatz({
      ...ablage,
      lies: async k => {
        const roh = await ablage.lies(k);
        beleg.set(k, JSON.stringify(roh));
        return roh;
      },
      sicherePaar: async (aktuell, rast, huelle, raste) => {
        // Auch die Migration darf keinen in der Zwischenzeit gespeicherten Stand ersetzen.
        if (!await schreibePaar(aktuell, rast, huelle, raste, beleg)) throw fremdeSchreibung;
        beleg.clear();
        beleg.set(aktuell, JSON.stringify(huelle));
      },
    }, platz, ergaenzeStand));
    if (!l) return null;
    if (versuch === letzterLadeversuch) {
      ablage.vorschau?.lade(l.art === 'geladen' ? l.stand : LEERER_STAND);
      letzteMeldungen = l.meldungen;
      if (l.art === 'geladen') {
        // Eine alte ausdrückliche Kartenadresse kann ebenfalls vom neuesten Spielort abweichen.
        platzbasis = kartePasst(l.stand) ? beleg : 'fremd';
        if (fremderStand()) letzteMeldungen.push('Der Spielstand liegt inzwischen in einer anderen Region. Bitte neu laden.');
      } else {
        platzbasis = l.meldungen.length ? 'unbekannt' : 'leer';
      }
    }
    if (l.art === 'geladen') return l.stand;
    // D577. Bei belegten Plätzen prüft oeffne bereits beim Laden das Schema.
    // Beim Neustart die erste Verpackung samt Zeitstempel und Prüfung vorziehen.
    // Kein Schreibzugriff hier. Jeder spätere Stand wird weiterhin vollständig geprüft.
    if (versuch === letzterLadeversuch && !SpielstandDaten.safeParse(verpacke(LEERER_STAND).spiel).success) {
      letzteMeldungen.push('Der Startstand entspricht nicht dem Speicherformat.');
    }
    return null;
  } catch (fehler) {
    if (versuch === letzterLadeversuch) {
      platzbasis = fehler === fremdeSchreibung ? 'fremd' : 'unbekannt';
      letzteMeldungen = [fremderStand()
        ? 'Der Spielstand wurde inzwischen in einem anderen Fenster gespeichert. Bitte neu laden.'
        : 'Der Spielstand konnte nicht gelesen werden. Dieser Durchgang wird nicht gesichert.'];
    }
    if (fehler === fremdeSchreibung || versuch !== letzterLadeversuch) return null;
    // Eine fehlgeschlagene Migration oder Sicherung soll lesbare Fortschritte nicht verdecken.
    const lesbar = await ladePlatz(ablage, aktiverPlatz(), ergaenzeStand, undefined, true).catch(() => undefined);
    if (lesbar?.art !== 'geladen' || versuch !== letzterLadeversuch) return null;
    if (!kartePasst(lesbar.stand)) {
      platzbasis = 'fremd';
      letzteMeldungen = ['Der Spielstand liegt inzwischen in einer anderen Region. Bitte neu laden.'];
    } else {
      letzteMeldungen = ['Die bisherige Fassung wurde geladen. Dieser Durchgang ist schreibgeschützt. Bitte später neu laden.'];
    }
    return lesbar.stand;
  }
}

/**
 * Den gewählten Platz schreiben. `rast` (D415, A-29 (7)) schreibt zusätzlich die Fassung der letzten
 * Rast, auf die das Laden zurückfällt. Ein ungültiger Stand wird nicht geschrieben (`schreibePlatz`).
 */
export async function speichereStand(stand: Spielstand, opt: { rast?: boolean } = {}): Promise<void> {
  await schreibeBestaetigt(stand, opt);
}

// Ein fehlgeschlagener Raststand bleibt auch nach einer erfolgreichen
// Positionssicherung gemeldet. Erst die nächste Rast ersetzt beide Fassungen.
type Speicherproblem = 'rast' | 'aktuell' | null;
let problem: Speicherproblem = null;
const hoerer = new Set<() => void>();
export const speicherproblem = (): Speicherproblem => problem;
export function beobachteSpeicher(fn: () => void): () => void {
  hoerer.add(fn);
  return () => { hoerer.delete(fn); };
}

export async function schreibeBestaetigt(stand: Spielstand, opt: { rast?: boolean } = {}): Promise<boolean> {
  return (await spielplatz.schreibe(async platz => {
    let ok = false;
    const vorherFremd = fremderStand();
    try {
      if (platzbasis !== 'unbekannt' && platzbasis !== 'fremd') {
        const erwartet = platzbasis === 'leer' ? undefined : platzbasis;
        const mitBild = ablage.vorschau?.schreibe(stand, opt.rast) ?? stand;
        let r: SchreibungMitBeleg;
        try {
          r = await schreibeMitPlatzbeleg(platz, mitBild, opt, erwartet);
        } catch (fehler) {
          // Ein knappes Speicherbudget darf wegen der optionalen Vorschau keine Rast kosten.
          if (!ablage.vorschau || !mitBild.vorschau || !(fehler instanceof DOMException)
            || fehler.name !== 'QuotaExceededError') throw fehler;
          r = await schreibeMitPlatzbeleg(platz, { ...mitBild, vorschau: undefined }, opt, erwartet);
        }
        ok = r.ok;
        if (r.ok) platzbasis = r.beleg;
        else {
          if (r.fremd) platzbasis = 'fremd';
          console.warn(`Spielstand nicht geschrieben, der letzte gute bleibt: ${r.grund}`);
        }
      }
    } catch { /* Auch abgebrochene Transaktionen melden. */ }
    const neu = problem === 'rast' && !opt.rast ? 'rast' : ok ? null : opt.rast ? 'rast' : 'aktuell';
    if (neu !== problem || fremderStand() !== vorherFremd) {
      problem = neu;
      for (const fn of hoerer) fn();
    }
    return ok;
  })) ?? false;
}

/** „Neues Spiel“ auf dem gewählten Platz: der alte Stand wandert unter `sicherung/`, gelöscht wird nichts. */
export async function beginneNeuesSpiel(neu: Spielstand): Promise<boolean> {
  try {
    return (await spielplatz.schreibe(async platz => (await ersetzeMitPlatzbeleg(platz, neu)).ok)) ?? false;
  } catch { return false; }
}

/** Der Beleg gehört zur angezeigten Liste. Ändert ein zweiter Tab eine Fassung, verfällt die Bestätigung. */
export function loeschbeleg(platz: Platz, daten: ReadonlyMap<string, unknown>): string {
  return JSON.stringify(belegschluessel(platz).map(k => [k, JSON.stringify(daten.get(k))]));
}

type Loeschspeicher = {
  get(k: string): Promise<unknown>;
  delete(k: string): Promise<void>;
  add(wert: unknown, k: string): Promise<unknown>;
};

/** Aufrufer hält eine gemeinsame Schreibtransaktion für Prüfung und Löschen. Keine fremden Plätze oder Sicherungen. */
export async function loescheFassungen(speicher: Loeschspeicher, platz: Platz, beleg: string, jetzt = new Date()): Promise<boolean> {
  if (!PLAETZE.includes(platz)) return false;
  const daten = new Map(await Promise.all(belegschluessel(platz).map(async k => [k, await speicher.get(k)] as const)));
  if (beleg !== loeschbeleg(platz, daten) || ![...daten.values()].some(v => v !== undefined)) return false;
  const alt = daten.get(ALTER_SCHLUESSEL);
  if (alt !== undefined) {
    // Das unveränderte Original vor D415 in die Sicherungen verschieben.
    const aufbewahrt = jetzt.toISOString();
    await speicher.add({ herkunft: ALTER_SCHLUESSEL, aufbewahrt, roh: alt }, 'sicherung/' + aufbewahrt + '/platz-1-alt');
  }
  await Promise.all([...daten.keys()].map(k => speicher.delete(k)));
  return true;
}

/** Die bestätigte Fassung muss bei Beginn der Transaktion noch dieselbe sein. */
export async function loescheSpielplatz(platz: Platz, beleg?: string): Promise<boolean> {
  if (!beleg || !spielplatz.hatLesbareWahl() || !seitennavigation.darfSchreiben()) return false;
  const aktiv = platz === aktiverPlatz();
  if (aktiv && (fremderStand() || problem || !seitennavigation.beginneReise())) return false;
  let geloescht = false;
  try {
    if (aktiv && !seitennavigation.fahreAb()) return false;
    const tx = (await hole()).transaction(LADEN, 'readwrite');
    try {
      const passt = await loescheFassungen(tx.store, platz, beleg);
      await tx.done;
      geloescht = passt;
    } catch {
      try { tx.abort(); } catch { /* Bereits beendet. */ }
      await tx.done.catch(() => {});
    }
    if (aktiv && geloescht) {
      // Keine Positionssicherung des alten Dokuments in den gerade geleerten Platz.
      platzbasis = 'unbekannt';
      location.replace(spielstartAdresse());
    }
    return geloescht;
  } finally {
    if (aktiv && !geloescht) seitennavigation.brichReiseAb();
  }
}

/** Liste und Löschbeleg aus demselben Datenbankstand lesen. */
export async function plaetzeMitVorschau(): Promise<PlatzUebersicht[]> {
  try {
    const tx = (await hole()).transaction(LADEN);
    const werte = Promise.all(PLAETZE.flatMap(belegschluessel).map(async k => [k, await tx.store.get(k)] as const));
    const [daten] = await Promise.all([werte, tx.done]);
    return plaetze(new Map(daten));
  } catch { return []; }
}

/** Die Platzliste zeigt bei Rückfall dieselbe Region, die Fortsetzen laden würde. */
export type PlatzUebersicht = PlatzKopf & Pick<Spielstand, 'spielzeitMs' | 'vorschau'> & {
  wirklichLeer: boolean;
  loeschbeleg?: string;
};

export async function plaetze(daten?: ReadonlyMap<string, unknown>): Promise<PlatzUebersicht[]> {
  try {
    const quelle = daten ? { ...ablage, lies: async (k: string) => daten.get(k),
      schluessel: async () => [...daten.keys()].filter(k => daten.get(k) !== undefined) } : ablage;
    const koepfe = await listePlaetze(quelle);
    const vorhandeneSchluessel = new Set(await quelle.schluessel());
    return await Promise.all(koepfe.map(async kopf => {
      const hatSchluessel = belegschluessel(kopf.platz).some(k => vorhandeneSchluessel.has(k));
      const eintrag: PlatzUebersicht = { ...kopf, belegt: kopf.belegt || hatSchluessel, wirklichLeer: !kopf.belegt && !hatSchluessel };
      if (eintrag.wirklichLeer) return eintrag;
      const stand = await ladePlatz(quelle, kopf.platz, ergaenzeStand, undefined, true);
      if (daten) {
        eintrag.loeschbeleg = loeschbeleg(kopf.platz, daten);
        if (stand.art === 'geladen') {
          eintrag.spielzeitMs = stand.stand.spielzeitMs;
          eintrag.vorschau = stand.stand.vorschau;
        } else eintrag.region = null;
      }
      if (stand.art === 'geladen' && stand.fassung !== 'rast') {
        return { ...eintrag, region: stand.stand.region };
      }
      if (stand.art === 'leer' && kopf.belegt) return eintrag;
      const rast = await quelle.lies(schluessel(kopf.platz, 'rast'));
      if (rast === undefined) return eintrag;
      const geschrieben = (rast as { geschrieben?: unknown } | null)?.geschrieben;
      return {
        ...eintrag, version: erkenneVersion(rast),
        geschrieben: typeof geschrieben === 'string' ? geschrieben : null,
        region: stand.art === 'geladen' ? stand.stand.region : null,
      };
    }));
  } catch { return []; }
}

/** Aufbewahrte Sicherungen (unlesbare, neuere, ersetzte Stände) — zum Herunterladen für die Fehlersuche. */
export async function sicherungen(): Promise<string[]> {
  try { return await listeSicherungen(ablage); } catch { return []; }
}

/** Eine Datei im Browser herunterladen lassen (`Blob` + Link). */
function herunterladen(name: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Export als Datei (Doc §6.7 `spielstand-sichern`). Persönliche Einstellungen nur, wenn übergeben. */
export function exportiereStand(stand: Spielstand, einstellungen?: Record<string, unknown>): void {
  const d = exportiere(stand, { einstellungen });
  herunterladen(d.name, d.text);
}

/** Eine aufbewahrte Sicherung unverändert als Datei herunterladen. */
export async function exportiereSicherung(k: string): Promise<boolean> {
  try {
    const roh = await ablage.lies(k);
    if (roh === undefined) return false;
    herunterladen(`brachland-${k.replace(/[^a-z0-9-]/gi, '_')}.json`, JSON.stringify(roh, null, 2));
    return true;
  } catch { return false; }
}

/**
 * Import einer Datei (Doc §6.7 `spielstand-laden`): geprüft, migriert, validiert. Gelingt es, wird der
 * gewählte Platz wie bei „Neues Spiel“ ersetzt (alter Stand nach `sicherung/`). Das Menü lädt danach neu.
 */
export async function importiereStand(datei: Blob): Promise<Einfuhr> {
  try {
    const ergebnis = await spielplatz.schreibe<Einfuhr>(async platz => {
      const r = importiere(await datei.text(), ergaenzeStand);
      if (!r.ok) return r;
      const s = await ersetzeMitPlatzbeleg(platz, r.stand);
      return s.ok ? r : { ok: false, grund: s.grund };
    });
    return ergebnis ?? { ok: false, grund: 'Der Spielstand wechselt gerade.' };
  } catch { return { ok: false, grund: 'Der Spielstand konnte nicht gelesen oder gespeichert werden.' }; }
}
