/**
 * BRACHLAND — Echtzeitkampf, Stufe 1: die Regeln ohne Bild (ADR-0007)
 *
 * Reines Modul ohne three.js und ohne React, aus demselben Grund wie `spieler/ausdauer.ts`: Was
 * hier steht, lässt sich in `tests/echtzeit.test.ts` Schritt für Schritt nachrechnen. Ein
 * Echtzeitkampf hat Zahlen, die kein Bildtor sieht — Fenster in Millisekunden, Reichweiten in
 * Metern, Winkel —, und genau die prüft der Test. Die Szene zeichnet nur, was hier entschieden ist.
 *
 * ## Was übernommen ist (ADR-0007 §1)
 *
 * Das Regelwerk der Gattung, nicht die Gestalt eines Vorbilds: ein Schlag mit Vorlauf, aktiver
 * Phase und Erholung; eine Ausweichrolle mit Unverwundbarkeitsfenster; Ausdauer als gemeinsame
 * Kasse für beides; Haltung, die erst nach mehreren Treffern bricht; ein Gegner, der seinen
 * Angriff **telegrafiert** und sich im Vorlauf nur langsam nachdreht.
 *
 * ## Richtungen
 *
 * Wie in der Szene: `blick` ist die Gier in Radiant, vorwärts ist `(−sin, −cos)` — die Figur
 * schaut bei `blick = 0` nach −Z. Siehe `Spieler` in `RegionsSzene.tsx`.
 *
 * ## Zeit
 *
 * `simuliere` rechnet in festen Teilschritten von 1/120 s, egal wie gross das Bild-dt ist. Ohne
 * das könnte ein langsames Bild (100 ms) das aktive Fenster eines Schlags (120 ms) überspringen,
 * und ob ein Treffer zählt, hinge an der Bildrate statt am Spiel.
 */
import { sichtFrei } from './sichtlinie.js';
import { abgelenkt, BETRIEB, co2Kg, schrittGurt, weicheAus, wirkungAn, type Einwirkung, type Gurt } from './geraeteeinsatz.js';
import { jagdart, jage, nachBiss, type Jagd } from './gegnersinn.js';
import { brenne, elementFaktor, entzuende, geraetSchlag, type Aufsatz, type Brand, type Geraet } from './geraete.js';
import { schadensfaktor, GegnerDaten, WaffenDaten, ReinigenDaten, type Element as ElementName, type SchlagDaten } from '../data/schema.js';
import REINIGEN_ROH from '../../content/reinigen.json';
import KLINGE_ROH from '../../content/waffen/klinge.json';
import AXT_ROH from '../../content/waffen/axt.json';
import SPEER_ROH from '../../content/waffen/speer.json';
import UEBUNGSGEGNER_ROH from '../../content/gegner/uebungsgegner.json';
import KEILER_ROH from '../../content/gegner/keiler.json';
import GRATHORN_ROH from '../../content/gegner/grathorn.json';
import WOLF_ROH from '../../content/gegner/wolf.json';
import WACHWOLF_ROH from '../../content/gegner/wachwolf.json';
import FUCHS_ROH from '../../content/gegner/fuchs.json';
import GAMS_ROH from '../../content/gegner/gams.json';
import MYZELMOLCH_ROH from '../../content/gegner/myzelmolch.json';
import WEGELAGERER_ROH from '../../content/gegner/wegelagerer.json';
import SPEERMANN_ROH from '../../content/gegner/speermann.json';
import AXTMANN_ROH from '../../content/gegner/axtmann.json';
import AUFGABE_ROH from '../../content/aufgabe.json';
import TRINKEN_ROH from '../../content/trinken.json';
import { AufgabeDaten, TrinkenDaten } from '../data/schema.js';
import { BEWEGUNG } from '../spieler/tempo.js';
import { neueAusdauer, reicht, schritt as ausdauerSchritt, verbrauche, type Ausdauer } from '../spieler/ausdauer.js';
// D427: Trefferstopp nach Wucht. `gewicht.ts` nimmt aus diesem Modul nur Typen — kein Kreis zur Laufzeit.
import { gleiteNach, waffentreffer, type Kampffluss, type Einschlag } from './kampffluss.js';
import { schlagWucht, trefferImpuls, trefferstopp, type Waffenkoerper } from './gewicht.js';

export type Phase = 'bereit' | 'vorlauf' | 'aktiv' | 'erholung' | 'rolle' | 'schritt' | 'block' | 'betaeubt' | 'zucken' | 'gefallen'
  /** D376: Die Spielerin kanalisiert die Marke auf einen gebundenen Gegner — nur mit `Kampfwelt.marke`. */
  | 'reinigen'
  /** D903: Die Spielerin trinkt aus der Sudflasche — nur mit `Kampfwelt.flasche`. */
  | 'trinken';

/**
 * Linien (ADR-0009 Stufe 2, D174): woher ein Schlag kommt. Block und Deckung gelten je Linie — gegen
 * Menschen. Tiere schlagen ohne Linie (Stufe 3); gegen sie hält jeder Block wie in Stufe 1.
 */
export type Linie = 'oben' | 'unten' | 'links' | 'rechts';
export const LINIEN: readonly Linie[] = ['oben', 'rechts', 'unten', 'links'];

/** Ein Schlag: drei Phasen, Bogen, Wirkung. Zeiten in Sekunden, Strecken in Metern. */
export interface Schlag {
  vorlauf: number;
  aktiv: number;
  erholung: number;
  /** Bis wohin der Bogen reicht — von der Mitte des Angreifers bis zum **Rand** des Ziels. */
  reichweite: number;
  /** Halber Öffnungswinkel des Bogens in Radiant. */
  halbwinkel: number;
  schaden: number;
  /** Wie viel Haltung ein Treffer nimmt. */
  haltungsschaden: number;
  /** Ausdauerkosten beim Ansetzen. 0 heisst: kostet nichts (Gegner). */
  kosten: number;
  /** Wie schnell der Angreifer sich im Vorlauf noch nachdreht, rad/s. Im Aktiven dreht niemand. */
  nachdrehen: number;
  /** Name für Anzeige und Protokoll (D171). */
  name?: string;
  /**
   * Der Clip dazu und wo in ihm Scheitel und Durchzug liegen, in Clipsekunden (D171). Die Figur
   * legt Vorlauf auf 0…Scheitel, Aktiv auf Scheitel…Durchzug, Erholung auf den Rest.
   */
  clip?: string;
  hieb?: { scheitel: number; durchzug: number };
  /**
   * Vorschritt in Metern (D171): Der Körper geht mit dem Schlag mit — verteilt über das letzte
   * Drittel des Vorlaufs und das Aktive. Ein Schwert, das aus dem Stand trifft, sieht aus wie ein
   * Wedeln; ein Schritt in den Hieb ist das, was ihn schwer macht.
   */
  schritt?: number;
  /** D1463: Beginn des Vorschritts als Anteil des Vorlaufs, ohne Angabe 2/3. */
  schrittAb?: number;
  /** Wie weit der Treffer das Ziel zurückstösst, Meter (D171). Ohne Angabe 0,2. */
  rueckstoss?: number;
  /**
   * D181: Standfest — wer so ausholt, zuckt bei einem Treffer im Vorlauf/Aktiven nicht, der Schlag
   * geht durch (Schaden nimmt er trotzdem). Die Rolle der Axt gegen Überzahl.
   */
  standfest?: boolean;
  /** D181: Wirft den Getroffenen aus der Handlung — so lange (s) betäubt, sein Vorlauf ist verloren. */
  wirft?: number;
  /** Grundlinie des Schlags (D174); die Spielerin kann sie mit den Pfeiltasten überschreiben. */
  linie?: Linie;
  /** Geht durch jeden Block (ADR-0009 Stufe 1, D173) — der Rammstoss des Keilers. Nur ausweichen hilft. */
  durch?: boolean;
  /** D1380: Kein Hieb, sondern ein Gerät (`geraete.ts`): Element, Nachbrand gesamt und Sekunden; `wechsel` = Kartusche tauschen, trifft nichts. */
  geraet?: { element: ElementName; nachbrand: number; dauer: number; wechsel?: boolean };
}

/** Die Ausweichrolle. */
export interface Rolle {
  dauer: number;
  /** D1338: Bremsbetrag (m/s²), ohne Angabe wie bisher gleichförmig. */
  bremsen?: number;
  /** Unverwundbar von … bis, Sekunden ab Beginn der Rolle. */
  unverwundbarVon: number;
  unverwundbarBis: number;
  /** Weg über die ganze Rolle. */
  strecke: number;
  kosten: number;
}

export interface KampfWerte {
  /** Schlüssel aus content/gegner, bleibt auch bei Nacht und Verhärtung erhalten. */
  gegnerart?: string;
  /** D1463 · Nur die Spielerin mit ?kimodo=1 benutzt die Aufnahmen vom Holzhacken. */
  holzhacken?: true;
  schlag: Schlag;
  /** D189: Elemente des Tiers (aus `content/creatures`, im Test gegengeprüft) — Menschen haben keins. */
  elemente?: readonly ElementName[];
  /**
   * Was nach `schlag` ohne Pause folgt (D171) — der Doppelbiss des Wolfs. Der nächste Schlag beginnt,
   * sobald die Erholung des vorigen um ist; das Angriffsrecht bleibt dabei.
   */
  kette?: Schlag[];
  /** D959: Mindestvorlauf der Folgeschläge, sobald sie ein eigenes Zeichen bekommen (`kampfbild.ts` `mitFolgeAnsage`). */
  folgeVorlauf?: number;
  /** D1247: So lange (s) steht dieser Gegner nach einer Parade offen; ohne Angabe `PARADE_BETAEUBT`. Eine Wachlinie hat ihr eigenes `haken`. */
  paradeOffen?: number;
  /** D791: Wachlinie — siehe `denkeWache`. */
  wache?: { ab: number; hinken: number; zusammenbruch: number; ablassen: number; linie: number; kreis: number; gang: number; takt: number; haken: number; lahmAb: number; aufbaeumen: Schlag };
  /** Lauftempo der KI in m/s; ohne Angabe `GEGNER_KI.tempo`. */
  tempo?: number;
  rolle: Rolle;
  /** D1462: Nur die Spielerin mit Kimodo kann kurz ausweichen. Zeiten in s. */
  schritt?: typeof BEWEGUNG.schritt;
  lebenMax: number;
  haltungMax: number;
  /** Haltung je Sekunde zurück, sobald `haltungRuhe` s lang kein Treffer kam. */
  haltungErholung: number;
  haltungRuhe: number;
  /** Wie lange ein Haltungsbruch lähmt. */
  betaeubt: number;
  /** Kapsel: Radius in der Ebene und Höhe. */
  radius: number;
  hoehe: number;
  /**
   * Halbe Länge des Körpers entlang des Blicks (D170). 0 = runde Kapsel (Mensch). Ein Vierbeiner
   * ist eine Pille: Kopf und Hinterteil reichen weiter als die Flanke.
   */
  halbLaenge?: number;
  /** D794: Sein Körper hält stand — Spielerin und er stehen aneinander an, statt ineinanderzulaufen. */
  koerperfest?: boolean;
  /** D1516: Der eigene Körper kann das Erreichen der Haltelinie verhindern. */
  kontaktAngriff?: boolean;
  /**
   * Wie lange ein Treffer den Kämpfer aus seiner Handlung reisst (D170). 0 heisst: Er schlägt
   * durch — Gegner brechen nur über die Haltung. Die Spielerin zuckt, und ein Treffer im Vorlauf
   * kostet sie den eigenen Schlag.
   */
  zucken?: number;
  /**
   * Mensch (D174): schlägt in Linien (`linienFolge`, reihum nach Schwung), deckt eine Linie und liest
   * die Spielerin — dreimal dieselbe Linie getroffen, dann deckt er sie.
   */
  mensch?: { linienFolge: readonly Linie[]; deckung: Linie;
    /** D426: gibt beim ersten Haltungsbruch auf (ohne Angabe ja) — `false` für die, die nicht aufgeben. */
    gibtAuf?: boolean;
    /** D1324: Modell seiner Waffe, nur fürs Bild (`Kampfplatz.tsx`). */
    waffe?: { modell: string; herkunft: string } };
  /**
   * Linien eines Tiers (ADR-0009 Stufe 3, D175) — aus dem Körperbau, reihum nach Schwung: Keiler und
   * Fuchs von unten, Grathorn und Gams von oben, der Wolf dreht den Kopf (links, dann rechts).
   */
  linien?: readonly Linie[];
  /**
   * D389: eigene Reinigungswerte (`content/gegner/*.json` `reinigen`) — Kanaldauer über alle Griffe,
   * Griffdauer, und `freiwillig` für den Menschen, der den Befall gewählt hat (D385). Ohne den Block
   * rechnet `reinigungsDauer` nach der Grösse (`content/reinigen.json`).
   */
  reinigen?: { dauer: number; halten?: number; freiwillig?: true };
}

const GRAD = Math.PI / 180;

/**
 * Das Waffenwerk liegt als Daten in `content/waffen/` (ADR-0004: Inhalte sind Daten, nie Code) und
 * wird hier gegen `WaffenDaten` geprüft — eine Datei, die dem Schema widerspricht, bricht schon beim
 * Laden, nicht erst im Kampf. Die Dateien führen Grad und Clipbilder (24 Hz, Holzhacken 120 Hz), die Regeln rechnen
 * in Radiant und Clipsekunden.
 */
export const WAFFEN_DATEN = {
  klinge: WaffenDaten.parse(KLINGE_ROH),
  axt: WaffenDaten.required({ kimodo: true }).parse(AXT_ROH),
  speer: WaffenDaten.parse(SPEER_ROH),
};
const CLIP_BILDRATE = 24;

function schlagAusDaten(d: SchlagDaten): Schlag {
  const { halbwinkelGrad, hieb, ...rest } = d;
  const schlag: Schlag = { ...rest, halbwinkel: halbwinkelGrad * GRAD };
  if (hieb) schlag.hieb = { scheitel: hieb.scheitel / CLIP_BILDRATE, durchzug: hieb.durchzug / CLIP_BILDRATE };
  return schlag;
}

/**
 * Gegner (D194) aus `content/gegner/` — geprüft gegen `GegnerDaten` beim Laden. Gegner rollen nicht;
 * die leere Rolle setzt der Lader, damit sie nicht neunmal in den Daten steht.
 */
function gegnerAusDaten(roh: unknown): KampfWerte {
  const { id: gegnerart, schlag, kette, wache, ...rest } = GegnerDaten.parse(roh);
  const werte: KampfWerte = {
    ...rest, gegnerart,
    schlag: schlagAusDaten(schlag),
    rolle: { dauer: 0, unverwundbarVon: 0, unverwundbarBis: 0, strecke: 0, kosten: 0 },
  };
  if (kette) werte.kette = kette.map(schlagAusDaten);
  if (wache) werte.wache = { ...wache, aufbaeumen: schlagAusDaten(wache.aufbaeumen) };
  return werte;
}

/**
 * Die Spielerin.
 *
 * Der Schlag ist schnell angesetzt (0,18 s) und lang erholt (0,32 s): Wer trifft, ist danach eine
 * halbe Sekunde festgelegt. Genau das macht Timing zur Entscheidung statt zum Tastenrhythmus. Die
 * Rolle ist 0,30 s unverwundbar — das aktive Fenster des Übungsgegners dauert 0,15 s.
 */
export const SPIELERIN: KampfWerte = {
  // Der Grundschlag der Klinge (`content/waffen/klinge.json`, erster leichter), ohne Clip und Linie.
  schlag: (({ vorlauf, aktiv, erholung, reichweite, halbwinkel, schaden, haltungsschaden, kosten, nachdrehen }) =>
    ({ vorlauf, aktiv, erholung, reichweite, halbwinkel, schaden, haltungsschaden, kosten, nachdrehen }))(
    schlagAusDaten(WAFFEN_DATEN.klinge.leicht[0])),
  rolle: { dauer: BEWEGUNG.ausweichen.standard, ...BEWEGUNG.ausweichen.gemeinsam },
  lebenMax: 100, haltungMax: 60, haltungErholung: 30, haltungRuhe: 1.2, betaeubt: 0.45,
  radius: 0.4, hoehe: 1.7, zucken: 0.3,
};

/** D1338: Dieselbe Regel für Welt, Arena, Regenten, Clip und Bot. */
export const KIMODO_SPIELERIN: KampfWerte = {
  ...SPIELERIN,
  holzhacken: true,
  schritt: BEWEGUNG.schritt,
  rolle: { ...SPIELERIN.rolle, dauer: BEWEGUNG.ausweichen.kimodo, bremsen: BEWEGUNG.ausweichen.bremsen },
};

type Schrittbahn = typeof BEWEGUNG.schritt.bahnen.seite;

/** D1462 · Beide Seiten teilen sich dieselbe Aufnahme. Schräg zurück
 * ist der Rückwärtsschritt um 45° gedreht. Sektor 0 führt zur Rolle. */
export function schrittBahn(sektor: number, werte = BEWEGUNG.schritt): Schrittbahn {
  const d = Math.abs(sektor);
  return d === 1 ? werte.bahnen.schraeg : d === 2 ? werte.bahnen.seite : werte.bahnen.zurueck;
}

/** D1462 · Integrierte CMU-Stützen. Gleich breite Intervalle, darin
 * lineares Tempo, zum und vom Stillstand ein halber Kosinus. Beide
 * ergeben über ein ganzes Intervall die gleiche Trapezfläche. */
function beckenbahn(s: Schrittbahn, zeit: number, tempo: boolean): number {
  if (zeit <= 0) return 0;
  if (zeit >= s.dauer) return tempo ? 0 : s.strecke;
  const v = s.beckentempo, n = v.length - 1, h = s.dauer / n;
  const i = Math.min(n - 1, Math.floor(zeit / h)), u = zeit / h - i;
  const rand = i === 0 || i === n - 1;
  let ganz = 0, bis = 0;
  for (let j = 0; j < n; j++) {
    if (j === i) bis = ganz;
    ganz += (v[j] + v[j+1]) / 2;
  }
  const dv = v[i+1] - v[i], faktor = s.strecke / ganz;
  if (tempo) return faktor / h * (v[i] + dv * (rand ? (1 - Math.cos(Math.PI*u)) / 2 : u));
  const flaeche = rand ? (u - Math.sin(Math.PI*u) / Math.PI) / 2 : u*u / 2;
  return faktor * (bis + v[i]*u + dv*flaeche);
}

export function schrittweg(s: Schrittbahn, zeit: number): number {
  return beckenbahn(s, zeit, false);
}

export function schritttempo(s: Schrittbahn, zeit: number): number {
  return beckenbahn(s, zeit, true);
}

/** Mittlere Geschwindigkeit über ein Teilstück bei konstanter Bremskraft.
 * Ohne Probe bleibt auch die Reihenfolge der Gleitkommaoperationen erhalten. */
function rolltempo(r: Rolle, ab: number, dt: number): number {
  const mittel = r.strecke / r.dauer;
  return r.bremsen ? mittel + r.bremsen * ((r.dauer - dt) / 2 - ab) : mittel;
}

/** Weg in m ab Beginn bis zur gegebenen Zeit (s), vor Kollision. */
export function rollenweg(r: Rolle, zeit: number): number {
  const t = Math.min(r.dauer, Math.max(0, zeit));
  return t > 0 ? t * rolltempo(r, 0, t) : 0;
}

/**
 * Das Waffenwerk (ADR-0008): zwei Klassen, jede mit **eigenem Fenster**.
 *
 * Die Klinge ist der Schlag der Spielerin von D166, unverändert. Die Axt tauscht Tempo gegen
 * Reichweite und Haltung: langer Vorlauf (0,42 s), dafür 2,9 m und ein Haltungsschaden, der den
 * Übungsgegner (Haltung 50) mit **einem** Treffer bricht. Damit sind die Klassen Werkzeuge für
 * verschiedene Lagen, keine Stufen: Die Klinge macht mehr Schaden je Sekunde, die Axt öffnet die
 * Deckung. Das Tor prüft beides, auch dass die Axt je Sekunde **nicht** mehr Schaden macht.
 */
export type WaffenArt = 'klinge' | 'axt' | 'speer';
/**
 * D188: Kernfunken (Story-Bibel §5: die Direktivkerne der Regenten). Bisher nur Wasser (Flussvater).
 * Wirkung „Flutstoss“: der schwere Schlag mit voller Ladung wirft weit zurück, betäubt, +25 % Schaden;
 * gegen Menschen halb so lange betäubt — sie stemmen sich dagegen, Tiere werden weggespült.
 */
export type Element = 'wasser' | 'stein';
export const LADUNG = { treffer: 0.2, parade: 0.35 };
export const FLUT = { schaden: 1.25, stoss: 3, betaeubt: 0.7, betaeubtMensch: 0.35 };
/**
 * D190: Steinfunke „Bruchschlag“ — kein Wegspülen, sondern Wucht: Haltungsschaden ×2,5 (bricht fast
 * jede Deckung), +10 % Schaden, und ein Mensch verliert seine gedeckte Linie (liest neu).
 * Die Antwort auf den Axtmann und die Speerfrau, die sich hinter ihrer Linie verschanzen.
 */
export const BRUCH = { schaden: 1.1, haltung: 2.5 };
/**
 * D189: Die Elementmatrix der Kreaturenkämpfe gilt auch für den Funken — gedämpft (Wurzel), weil ein
 * Echtzeittreffer sonst mit ×4 einen Wolf auf einen Schlag nimmt: 4 → 2, 2 → 1,41, 0,5 → 0,71, 0,25 → 0,5.
 * Wirkt auf Schaden und Betäubung des Flutstosses.
 */
export function funkenFaktor(element: Element, ziel: KampfWerte): number {
  return ziel.elemente?.length ? Math.sqrt(schadensfaktor(element, [...ziel.elemente])) : 1;
}
/** Der schwere Schlag jeder Waffe — nur er entlädt den Funken. */
export function istSchwer(s: Schlag): boolean {
  // Nach Namen, nicht nach Objekt: Der Puffer legt Kopien an (D190 im Bild gefunden — keine Entladung).
  return s.name === WAFFEN.klinge.schwer.name || s.name === WAFFEN.axt.schwer.name || s.name === WAFFEN.speer.schwer.name;
}
/**
 * Ein Moveset je Waffe (D171) — wie in der Gattung: leichte Kette, schwerer Schlag, Laufangriff.
 * `schlag` ist der erste der leichten Kette und bleibt, was die älteren Prüfungen meinen.
 */
export interface Waffe {
  /** D1594: Masse und Geometrie des tatsächlichen Werkstücks. */
  koerper?: Waffenkoerper;
  name: string;
  schlag: Schlag;
  leicht: Schlag[];
  schwer: Schlag;
  lauf: Schlag;
  /** Kampfhaltung im Stand (Clip). */
  haltung: string;
}

function waffeAusDaten(d: WaffenDaten): Waffe {
  const leicht = d.leicht.map(schlagAusDaten);
  return { name: d.name, haltung: d.haltung, schlag: leicht[0], leicht,
    schwer: schlagAusDaten(d.schwer), lauf: schlagAusDaten(d.lauf) };
}

/**
 * Die Klinge: drei leichte (Hieb, Rückhand, Stich — der Stich reicht weiter und schmaler), ein
 * schwerer Zweihandhieb von oben, ein Laufstich mit langem Ausfall. Die Axt: zwei leichte (von oben,
 * dann quer mit breitem Bogen), ein schwerer Hieb mit weitem Ausholen, ein Laufhieb schräg.
 * Klinge: Hieb, Rückhand, Zweihand und Laufstich aus der UAL2 (`tools/ual2uebertrag.py`, D173,
 * `hieb` gemessen an der Klingenspitze); Stich und alle Axtclips baut `tools/waffenclips.py`.
 *
 * Axthieb D180: Vorlauf 0,42 → 0,37 s (Test: > 2 × Klinge), Schaden 38 → 36 (Schaden/s bleibt unter
 * der Klinge). Mit 0,42 s passte der Hieb in kaum ein Strafenfenster der Wegelagerer — Almsteig mit
 * Axt 7–37 % (`tools/durchlauf.ts`).
 *
 * D183: Der Speer — Abstand statt Wucht. Reicht am weitesten (3,1–4,0 m), sticht schmal (±12–20°)
 * und stösst den Getroffenen weit zurück; wenig Haltungsschaden, weniger Schaden je Sekunde als
 * die Klinge. Gegen Tiere, die anspringen, hält er sie draussen; gegen drei Menschen fehlt ihm
 * der Bogen. Seit D184 eigene beidhändige Clips (`tools/waffenclips.py`: Speer_Stand/Stoss/Weit/Lauf/Block).
 *
 * Werte: `content/waffen/*.json`, Schema `WaffenDaten` in `src/data/schema.ts`.
 */
export const WAFFEN: Record<WaffenArt, Waffe> = {
  klinge: waffeAusDaten(WAFFEN_DATEN.klinge),
  axt: waffeAusDaten(WAFFEN_DATEN.axt),
  speer: waffeAusDaten(WAFFEN_DATEN.speer),
};

/**
 * Eingaben bleiben so lange gültig (D171) — wer im Schlag schon den nächsten drückt, wird bedient.
 * Im Aktiven und in der Erholung vor `KOMBO_AB` läuft die Uhr nicht (siehe `schrittKaempfer`).
 */
export const PUFFER = 0.3;

/**
 * D182: Nach einem Wurf ist der Getroffene so lange (s) gegen den nächsten gefeit. Länger als
 * eine Axtkette (Axthieb + Querhieb ≈ 1,6 s), damit die zweite Hälfte ihn nicht erneut festnagelt.
 */
export const WURF_SPERRE = 2.0;
/** Ab diesem Anteil der Erholung darf der nächste leichte Schlag die Erholung abbrechen (D171). */
export const KOMBO_AB = 0.35;
/** So lange nach dem Ende eines Schlags setzt der nächste leichte die Kette fort (D171). */
export const KOMBO_FENSTER = 0.45;
/**
 * Trefferstopp (D171): Nach einem Treffer steht die Welt so lange still. Seit D427 (D423) gilt das nur noch für
 * Treffer **ohne Waffenmasse** (Gegner); ein Treffer der Spielerin hält nach seiner Wucht an (`trefferstoppVon`).
 */
export const TREFFERSTOPP = 0.06;
/** Über so viele Sekunden läuft ein Rückstoss aus (D171) — ein Ruck statt eines Sprungs. */
export const STOSS_DAUER = 0.15;
/**
 * Block und Parade (ADR-0009 Stufe 1, D173). Geblockt wird frontal (±70° um den Blick). Wer den
 * Block höchstens `PARADE` s vor dem Treffer hob, pariert: kein Schaden, keine Ausdauer, der
 * Angreifer ist `PARADE_BETAEUBT` s betäubt. Sonst kostet der Block Ausdauer (halber
 * Haltungsschaden); reicht sie nicht, bricht er — betäubt und erschöpft.
 */
export const BLOCK = { halbwinkel: 70 * GRAD, kosten: 0.5, rueckstoss: 0.5 };
export const PARADE = 0.15;
/** Schlag in die gedeckte Linie eines Menschen: Ausdauer des Angreifers = Schaden × das (D174). */
export const DECKUNG_KOSTEN = 0.5;
export const PARADE_BETAEUBT = 0.45;

/** D914: Was gelernte Techniken im Kampf ändern (`content/techniken.json` `kampf`). Ohne Angabe wie bisher. */
export interface Kampftechnik {
  /** Nachsetzen: Nach einer Parade trifft der nächste leichte Schlag die Haltung so viel härter, wenn er rechtzeitig sitzt. */
  haltungNachParade?: number; nachParadeS?: number;
  /** Wechsel im Fluss: Die Waffe lässt sich auch in der Erholung wechseln. */
  wechselInErholung?: boolean;
}

/** Waffe wechseln — aus dem Stand, mit der Technik auch in der Erholung, nie mitten im Schlag oder in der Rolle. */
export function ruesteAus(k: Kaempfer, art: WaffenArt): boolean {
  const waffe = gefuehrteWaffe(k, art);
  if (k.phase === 'erholung' && k.technik?.wechselInErholung) {
    // Die Erholung des alten Schlags läuft zu Ende (`k.schlag` bleibt), die Kette beginnt mit der neuen Waffe von vorn.
    k.werte = { ...k.werte, schlag: waffe.schlag };
    k.kombo = -1; k.waffe = art;
    return true;
  }
  if (k.phase !== 'bereit') return false;
  k.werte = { ...k.werte, schlag: waffe.schlag };
  k.schlag = waffe.schlag;
  k.kombo = 0; k.komboOffen = 0;
  k.waffe = art;
  return true;
}

/**
 * Der Übungsgegner — ein Platzhalter ohne Asset (ADR-0007 Stufe 1).
 *
 * Der Vorlauf von **0,75 s** ist das Telegraf. Wer auf das erste Zucken hin sofort rollt, ist zu
 * früh: Die Unverwundbarkeit ist vorbei, bevor der Schlag ankommt. Das Fenster, in dem eine Rolle
 * auf der Stelle den Treffer schluckt, liegt in der zweiten Hälfte des Vorlaufs — der Test rechnet
 * es aus und prüft, dass es nach einer menschlichen Reaktionszeit beginnt und breit genug ist.
 */
export const UEBUNGSGEGNER: KampfWerte = gegnerAusDaten(UEBUNGSGEGNER_ROH);

/**
 * Der Wurzelkeiler als Gegner (D169, ADR-0007 Stufe 2) — der erste aus einem Körperbauplan
 * (Huftier/Vierbeiner), mit dem Modell aus der Welt statt einer Kapsel.
 *
 * Ein Keiler rammt: langer Vorlauf (0,85 s — er senkt den Kopf und scharrt), kurzer, weiter Stoss
 * (2,6 m, weil er sich dabei nach vorn wirft), schmaler Bogen (±35° — was neben ihm steht, trifft
 * er nicht), lange Erholung (1,0 s), in der er offen steht. Mehr Leben und Haltung als der
 * Übungsgegner: Die Klinge braucht drei Treffer für die Haltung, die Axt zwei. Seit D170 eine
 * Pille entlang des Körpers statt einer runden Kapsel (vorher r 0,55 m bei 1,8 m Länge — von der
 * Seite zu leicht, von vorn zu schwer zu treffen): halbe Breite 0,31 m, Körper 1,8 m lang.
 * D173: Der Rammstoss geht durch jeden Block (`durch`).
 */
export const KEILER: KampfWerte = gegnerAusDaten(KEILER_ROH);

/**
 * Der Grathorn als Gegner (D170) — zweiter Körperbauplan (Huftier mit Gehörn, Steinbock).
 *
 * Er stösst mit dem Gehörn: steigt kurz auf (0,6 s — der Kopf geht **hoch**, nicht runter wie beim
 * Keiler), dann kracht er schräg nach unten nach vorn. Schneller als der Keiler, kürzer (2,2 m),
 * noch schmaler (±30°) und leichter: Wer den Keiler gelernt hat, muss hier früher rollen.
 */
export const GRATHORN: KampfWerte = gegnerAusDaten(GRATHORN_ROH);

/**
 * Der K7-Wolf als Gegner (D171) — dritter Körperbauplan (Raubtier), der erste mit einer **Kette**.
 *
 * Er beisst zweimal: Der erste Biss kommt nach kurzem Ducken (0,5 s), der zweite ohne neues
 * Telegraf 0,32 s nach dem Ende des ersten, mit einem Satz nach vorn. Wer auf der Stelle unter den
 * ersten rollt, steht beim zweiten wieder da und wird gebissen — sicher ist die Rolle **weg** oder
 * eine zweite Rolle gleich hinterher. Das ist die erste Lektion, die nicht „wann", sondern „wohin"
 * heisst. Dafür wenig Leben und Haltung: Die Klinge bricht ihn mit dem zweiten Treffer.
 */
export const WOLF: KampfWerte = gegnerAusDaten(WOLF_ROH);
/** D791: derselbe Wolf als Wachlinie (`wache` in den Daten) — Werte unverändert, anderes Verhalten. */
export const WACHWOLF: KampfWerte = gegnerAusDaten(WACHWOLF_ROH);

/**
 * Der Spürfuchs als Gegner (D173) — klein, schnell, schwach. Er schnappt nach kurzem Ducken
 * (0,4 s): zu schnell, um erst beim Ausholen zu reagieren — wer ihn parieren will, muss seinen
 * Rhythmus lesen. Wenig Leben, geringer Schaden; im Rudel mit dem Wolf ist er der Störer.
 */
export const FUCHS: KampfWerte = gegnerAusDaten(FUCHS_ROH);

/**
 * Die Nebelgams als Gegner (D173) — Huftier wie der Grathorn, aber leicht: ein kurzer Kopfstoss
 * (0,45 s) mit weitem Rückstoss. Sie trifft selten hart, wirft aber aus der Stellung — wer am Rand
 * steht oder zwischen zwei Gegnern, merkt das.
 */
export const GAMS: KampfWerte = gegnerAusDaten(GAMS_ROH);

/** Myzelmolch: tiefe Nahansage und kurze Reichweite aus der Körperform. */
export const MYZELMOLCH: KampfWerte = gegnerAusDaten(MYZELMOLCH_ROH);

/**
 * Der Wegelagerer (D174, ADR-0009 Stufe 2) — der erste Mensch als Gegner, mit Klinge. Er schlägt in
 * Linien (reihum nach `linienFolge`, der zweite Schlag der Kette aus einer anderen), deckt eine Linie
 * und wechselt sie nach eigenem Angriff und nach jedem Treffer; wer ihn dreimal aus derselben Linie
 * trifft, wird gelesen. Tempo und Schaden wie ein Mensch: langsamer als der Wolf, härter.
 */
export const WEGELAGERER: KampfWerte = gegnerAusDaten(WEGELAGERER_ROH);

/**
 * D184: Der Speermann — sticht aus 3 m, bevor die Klinge heran ist, stösst zurück, deckt unten und
 * oben. Weniger Leben, leichtere Treffer. Wer an seiner Spitze vorbeikommt, hat ihn.
 * D190: Leben 75 → 65 — die Axt verlor nachts 77 % gegen sie; Schere ja, Sackgasse nein.
 */
export const SPEERMANN: KampfWerte = gegnerAusDaten(SPEERMANN_ROH);

/**
 * D184: Der Axtmann — langsam (0,7 s Vorlauf), aber ein Treffer kostet ein Drittel des Lebens und
 * bricht fast die Deckung. Kein Nachschlag; nach dem Hieb steht er lange offen.
 */
export const AXTMANN: KampfWerte = gegnerAusDaten(AXTMANN_ROH);

/** Werte: `content/gegner/*.json`, Schema `GegnerDaten` in `src/data/schema.ts` (D194). */

/**
 * Gegnerwerte für die Nacht (D179): mehr Leben und Haltung, härtere Schläge, gleiche Fenster.
 * Die Fenster bleiben, weil sie das Lesbare sind — nachts ist es gefährlicher, nicht unfair.
 */
export function naechtlich(w: KampfWerte, f = { leben: 1.3, schaden: 1.2 }): KampfWerte {
  const s = (x: Schlag): Schlag => ({ ...x, schaden: x.schaden * f.schaden, haltungsschaden: x.haltungsschaden * f.schaden });
  return {
    ...w, schlag: s(w.schlag), kette: w.kette?.map(s),
    lebenMax: w.lebenMax * f.leben, haltungMax: w.haltungMax * f.leben,
  };
}

/** Wie weit und in welchem Kegel die Zielaufschaltung greift, und wie schnell sie den Blick zieht. */
export const ZIELEN = {
  reichweite: 18, halbwinkel: 70 * GRAD, drehrate: 7,
  /** Bis zu welchem Winkel der Angreifer beim Aufschalten vorgeht (D168). */
  angreiferWinkel: 110 * GRAD,
  /** D942: Steht im Kegel niemand, zählt bis hierher (m) auch, wer im Rücken steht. */
  rundum: 6,
};

/** Gegnerverhalten des Platzhalters. `abstand` ist der Anteil der Reichweite, auf den er aufrückt. */
export const GEGNER_KI = {
  wachAb: 11, tempo: 2.4, drehrate: 3.5, abstand: 0.9, zielt: 20 * GRAD,
  /**
   * Wer kein Angriffsrecht hat, wartet so viel weiter draussen als die Haltelinie (D167) — ausser
   * Reichweite, aber nah genug, um nach dem Wechsel in unter einer Sekunde dran zu sein.
   */
  warteAbstand: 1.4,
  /**
   * Atempause (D172): Nach einem Angriff greift so lange niemand an, sobald mehr als einer steht.
   * Ohne sie kam im Rudel der nächste Biss, während die Spielerin noch aus dem letzten rollte — der
   * Kampfbot gewann gegen drei Wölfe 9 %, und das nicht durch Sterben, sondern weil er nie zuschlagen
   * konnte. Die Gattung macht es so: Wer wartet, lauert; der Druck kommt aus der Zahl, nicht aus
   * einer Kette ohne Lücke.
   */
  atempause: 1.0,
  /** Tempo beim Umkreisen, als Anteil von `tempo`. */
  kreisen: 0.45,
};

/** Die feste Teilschrittweite der Simulation. */
export const SCHRITT = 1 / 120;

export interface Kaempfer {
  einwirkung?: Einwirkung;
  jagd?: Jagd;
  kampffluss?: Kampffluss;
  /** D1594: Geschwindigkeit aus Waffenkontakten in m/s, zusätzlich zum eigenen Schritt. */
  gleiten?: { x: number; z: number };
  id: string;
  werte: KampfWerte;
  x: number; y: number; z: number;
  blick: number;
  leben: number;
  haltung: number;
  /** Sekunden seit dem letzten erlittenen Treffer — für die Haltungserholung. */
  seitTreffer: number;
  ausdauer: Ausdauer;
  phase: Phase;
  /** Sekunden in der aktuellen Phase. */
  zeit: number;
  /** Zählt die Schläge; die Szene erkennt daran einen neuen Schwung. */
  schwung: number;
  /** Wen der laufende Schwung schon erreicht hat — ein Schwung trifft jedes Ziel höchstens einmal. */
  erreicht: Set<string>;
  /** Richtung der laufenden Rolle oder des Ausweichschritts, Einheitsvektor oder (0, 0) für eine Rolle auf der Stelle. */
  rolleX: number; rolleZ: number;
  /** D1462 · Gier der Eingabe, auch beim Nachführen des Blicks fest. */
  schrittBlick?: number;
  schrittSektor?: number;
  /** Richtungstaste oder Stick trotz der Bewegungssperre gehalten. */
  gehwunsch?: boolean;
  /** Bewegungsrichtung nach Kollision, Länge höchstens eins. */
  schrittX?: number; schrittZ?: number;
  /** Horizontales Tempo in m/s nach dem Abkürzen des Schritts. */
  restschwung?: { x: number; z: number };
  /** Sekunden seit dem letzten Schlagbeginn — wer am längsten nicht dran war, bekommt das Angriffsrecht. */
  seitSchlag: number;
  /** Geführte Waffe (ADR-0008); Gegner führen keine. */
  waffe?: WaffenArt;
  /** D1582: Die Ausrüstung gehört nur diesem Kämpfer. */
  werkstatt?: Partial<Record<WaffenArt, Waffe>>;
  /** D188: Kernfunke in der Waffe (Element des besiegten Regenten). */
  element?: Element;
  /** 0…1 — füllt sich mit Treffern und Paraden; voll entlädt der nächste schwere Schlag das Element. */
  ladung?: number;
  /** D1579: Anteil der nötigen Treffer/Paraden, die Grundladung bleibt D188. */
  funkeLadezeit?: number;
  /** Schwung, in dem das Element entladen wird (trifft jedes Ziel dieses Schwungs). */
  entladung?: number;
  /** Der Schlag, der gerade läuft oder zuletzt lief (D171) — nicht immer `werte.schlag`. */
  schlag: Schlag;
  /** Was nach diesem Schlag ohne Pause folgt (Kette, D171). */
  folge: Schlag[];
  /** Stelle in der leichten Kette der Waffe, und wie lange sie nach dem letzten Schlag noch offen ist. */
  kombo: number;
  komboOffen: number;
  /** Gepufferte Eingabe (D171) mit Restzeit. */
  puffer: { art: 'leicht' | 'schwer' | 'rolle' | 'schritt'; rest: number; rx: number; rz: number; blick?: number; danach?: 'leicht' | 'schwer' } | null;
  /** Rennt die Spielerin gerade? Dann wird aus dem leichten Schlag der Laufangriff. Setzt die Szene. */
  rennt?: boolean;
  /**
   * Die Ausdauer erholt jemand anderes (D171): In der Szene tut das `Spieler` — die Simulation
   * zieht nur ab. Ohne das erholte sie sich doppelt, sobald ein Gegner in der Nähe steht.
   */
  ausdauerFremd?: boolean;
  /** Laufender Rückstoss (D171): Rest in Metern je Achse und Restzeit. */
  stoss?: { x: number; z: number; rest: number } | null;
  /** Gewählte Linie (D174): Pfeiltasten der Spielerin — für Angriff und Block. */
  linie?: Linie;
  /** D355: Richtungskampf ausgeschaltet — Schläge tragen keine Linie, jeder frontale Block hält voll. */
  ohneLinien?: boolean;
  /** Linie des laufenden Schlags, beim Ansetzen festgelegt. */
  schlagLinie?: Linie;
  /** Gedeckte Linie eines Menschen (D174). */
  deckung?: Linie;
  /** Die letzten Linien, in die er getroffen wurde — fürs Lesen. */
  gelesen?: Linie[];
  /** Schadensfaktor der geschmiedeten Waffe (D177, `spiel/schmiede.ts`); ohne Angabe 1. */
  schadenFaktor?: number;
  /** D914: gelernte Techniken der Spielfigur. */
  technik?: Kampftechnik;
  /** D914: Sekunden, die nach einer Parade noch zum Nachsetzen bleiben. */
  nachsatz?: number;
  /** Dauer der laufenden Betäubung, wenn sie nicht `werte.betaeubt` ist (Parade, D173). */
  betaeubtFuer?: number;
  /** D182: Sekunden seit dem letzten Wurf (`wirft`) — darunter `WURF_SPERRE` wirft ihn nichts. */
  seitWurf?: number;
  /**
   * D376: Zustand nach der Creature-Bible §3. Ohne Angabe gilt ein Tier (Gegner mit `elemente`) als
   * befallen; `verhaertet` lässt sich nur mit Reinkultur reinigen, `rueckgefuehrt` trägt kein Geflecht mehr.
   */
  zustand?: 'befallen' | 'verhaertet' | 'rueckgefuehrt' | 'wirtTot';
  /** D376: Fortschritt der Reinigung, 0…1 — bleibt am Tier, verfällt ohne Kanal. */
  reinigung?: number;
  /** D791: Posten einer Wachlinie (Ort beim ersten Denken) und ob eine Parade sie gestellt hat. */
  posten?: { x: number; z: number };
  gestellt?: boolean;
  /** D793: Schwer verwundet wieder aufgestanden — ab jetzt ist die Wachlinie tödlich verwundbar. */
  hinkt?: boolean;
  /** D795: Zusammengebrochen — geschieht einmal, danach steht sie auf und hinkt. */
  bricht?: boolean;
  /**
   * D376: Wie einer aus dem Kampf ging. `phase === 'gefallen'` heisst seit D376 „aus dem Kampf“;
   * gereinigt steht hier. Ohne Angabe: besiegt, wie bisher. D426: `verschont` — ein Mensch, der aufgab und ging.
   */
  ausgang?: 'gereinigt' | 'erloest' | 'verschont';
  /** D1802: Der gelungene Griff endet mit `erloest`, das Tier stirbt daran. Griff, Dauer und Kosten bleiben gleich. */
  nurErloesen?: boolean;
  /** D426: Sekunden seit der Aufgabe (erster Haltungsbruch eines Menschen); ohne Angabe kämpft er. */
  aufgegeben?: number;
  /** D944: Umgeht gerade ein Hindernis: Seite, Meter bis zum Seitenwechsel, Länge dieses Versuchs, Kurs (rad). */
  umweg?: { seite: 1 | -1; rest: number; weg: number; kurs: number };
  /** D1380: Es brennt noch `rest` s; `offen` ist der Schaden, der seit dem letzten Puls aufgelaufen ist. */
  brand?: Brand;
}

export function neuerKaempfer(id: string, werte: KampfWerte, x: number, z: number, blick = 0, y = 0): Kaempfer {
  return {
    id, werte, x, y, z, blick,
    leben: werte.lebenMax, haltung: werte.haltungMax, seitTreffer: 99,
    ausdauer: neueAusdauer(), phase: 'bereit', zeit: 0, schwung: 0, erreicht: new Set(),
    rolleX: 0, rolleZ: 0, seitSchlag: 99,
    schlag: werte.schlag, folge: [], kombo: 0, komboOffen: 0, puffer: null,
    deckung: werte.mensch?.deckung,
  };
}

/** Vorwärtsrichtung zu einer Gier — dieselbe Formel wie in `Spieler`. */
export function vorwaerts(blick: number): [number, number] {
  return [-Math.sin(blick), -Math.cos(blick)];
}

/** Die Gier, unter der man von (vx, vz) nach (nx, nz) schaut. Umkehrung von `vorwaerts`. */
export function blickAuf(vx: number, vz: number, nx: number, nz: number): number {
  return Math.atan2(-(nx - vx), -(nz - vz));
}

/** Kleinster Winkel von `a` nach `b`, in (−π, π]. */
export function winkelDiff(a: number, b: number): number {
  let d = (b - a) % (2 * Math.PI);
  if (d > Math.PI) d -= 2 * Math.PI;
  if (d <= -Math.PI) d += 2 * Math.PI;
  return d;
}

/** Den Blick mit begrenzter Rate auf `ziel` drehen. */
export function drehe(k: Kaempfer, ziel: number, rate: number, dt: number): void {
  const d = winkelDiff(k.blick, ziel);
  // D1582: Die automatische Zielhilfe folgt im Vorlauf höchstens so schnell,
  // wie die geführte Waffe nachdrehen kann. Die freie Kamerasteuerung bleibt.
  const folgt = k.werkstatt && !k.schlag.geraet && k.phase === 'vorlauf';
  const max = (folgt ? Math.min(rate, k.schlag.nachdrehen) : rate) * dt;
  k.blick += Math.abs(d) <= max ? d : Math.sign(d) * max;
}

/** Schlag, Block, erneutes Ausweichen und Losgehen dürfen den Schritt abkürzen. */
export function schrittAbbrechbar(k: Kaempfer): boolean {
  return k.phase === 'schritt' && k.zeit >= k.werte.schritt!.folgeAb;
}

/** Die freie Bewegung setzt am aktuellen Ort ein. Der Restschwung geht
 * wie bei einem Folgeschlag weiter durch die Kollision. */
export function geheAusSchritt(k: Kaempfer): boolean {
  if (!schrittAbbrechbar(k)) return false;
  uebernimmSchwung(k);
  k.phase = 'bereit'; k.zeit = 0;
  return true;
}

/** Darf ein Schlag beginnen? Aus dem Stand oder am Ende des Schritts, mit Ausdauer. */
export function kannSchlagen(k: Kaempfer, s: Schlag = k.werte.schlag): boolean {
  if (k.phase !== 'bereit' && !schrittAbbrechbar(k)) return false;
  return s.kosten <= 0 || reicht(k.ausdauer, s.kosten);
}

export function setzeSchlagAn(k: Kaempfer, s: Schlag = k.werte.schlag): boolean {
  if (!kannSchlagen(k, s)) return false;
  beginneSchlag(k, s);
  // Die Kette eines Gegners (D171) hängt am ersten Schlag seines Angriffs.
  k.folge = s === k.werte.schlag && k.werte.kette ? [...k.werte.kette] : [];
  return true;
}

/** Die Linie, aus der `k` den Schlag `s` jetzt führt (D174). */
/** Aus welcher Linie `k` den Schlag `s` als nächsten führt (vor dem Zählen); vor einem Folgeschlag zeigt sie dessen Linie (D958). */
export function linieFuer(k: Kaempfer, s: Schlag): Linie | undefined {
  if (k.ohneLinien) return undefined;
  const m = k.werte.mensch;
  if (m) return m.linienFolge[k.schwung % m.linienFolge.length];
  const t = k.werte.linien;
  if (t?.length) return t[k.schwung % t.length];
  return k.linie ?? s.linie;
}

/** Nächste Linie reihum, die nicht `nicht` ist. */
export function andereLinie(l: Linie | undefined, nicht?: Linie): Linie {
  let i = l ? LINIEN.indexOf(l) : -1;
  for (;;) { i = (i + 1) % LINIEN.length; if (LINIEN[i] !== nicht) return LINIEN[i]; }
}

function beginneSchlag(k: Kaempfer, s: Schlag): void {
  if (k.phase === 'schritt') uebernimmSchwung(k);
  if (s.kosten > 0) k.ausdauer = verbrauche(k.ausdauer, s.kosten);
  k.schlagLinie = s.geraet ? undefined : linieFuer(k, s);
  k.schlag = s;
  if (k.kampffluss) k.kampffluss.kontakt = undefined;
  k.phase = 'vorlauf'; k.zeit = 0; k.schwung++; k.erreicht = new Set(); k.seitSchlag = 0;
}

/**
 * Eine Eingabe der Spielerin puffern (D171). Ausgeführt wird sie im nächsten Teilschritt, in dem es
 * geht — in der Erholung also schon ab `KOMBO_AB`, statt verloren zu gehen, weil sie 80 ms zu früh
 * kam. Das ist der Unterschied zwischen „reagiert nicht" und „flüssig".
 */
export function puffere(k: Kaempfer, art: 'leicht' | 'schwer' | 'rolle' | 'schritt', rx = 0, rz = 0, blick = k.blick): void {
  if (art === 'schritt') {
    if (!k.werte.schritt) return;
    if (schrittSektor(blick, rx, rz) === 0) art = 'rolle';
  }
  if (k.kampffluss) {
    // Bis zur ersten Regelauswertung können zwei echte Druckereignisse ankommen.
    // Nur ein Folgewunsch. Das Ausweichen ersetzt beide und behält seine Richtung.
    if (art === 'rolle' || art === 'schritt') k.kampffluss.wechsel = undefined;
    else if (weichtAus(k)) return;
    else if (k.puffer?.rest === PUFFER && k.phase === 'bereit') { k.puffer.danach = art; return; }
  }
  k.puffer = art === 'schritt' ? { art, rest: PUFFER, rx, rz, blick } : { art, rest: PUFFER, rx, rz };
}

/** Vorgemerktes Ausweichen, Rolle oder kurzer Schritt (D1462). */
function weichtAus(k: Kaempfer): boolean {
  return k.puffer?.art === 'rolle' || k.puffer?.art === 'schritt';
}

// Eine Fassung je Werkstück. Die Regel und das Bild fragen dieselbe Waffe in jedem Bild ab.
const holzaexte = new WeakMap<Waffe, Waffe>();

/** D1463 · Axthiebe aus Aufnahmen (`content/waffen/axt.json`, `kimodo`): beide leichten aus Kimodo, der schwere aus
 * CMU 124_07. Zeiten, Schaden, Reichweite und Bogen bleiben die der Waffe; Clip, Marken und Vorschritt kommen aus der
 * Aufnahme, damit der stehende Fuß in der Welt stehen bleibt. Für den Laufhieb fehlt die Vorlage. */
export function holzhacken(axt: Waffe): Waffe {
  const vorhanden = holzaexte.get(axt);
  if (vorhanden) return vorhanden;
  const bilder = WAFFEN_DATEN.axt.kimodo;
  function uebertrage(s: Schlag, b: typeof bilder.schwer): Schlag {
    const vorlauf = b.vorlauf / 120, aktiv = b.aktiv / 120;
    return { ...s, clip: b.clip, schritt: b.schritt, ...(b.schrittAb === undefined ? {} : { schrittAb: b.schrittAb }), hieb: { scheitel: vorlauf, durchzug: vorlauf + aktiv } };
  }
  const leicht = axt.leicht.map((s, i) => uebertrage(s, bilder.leicht[i]!));
  const neu = { ...axt, schlag: leicht[0]!, leicht, schwer: uebertrage(axt.schwer, bilder.schwer) };
  holzaexte.set(axt, neu);
  return neu;
}

export function gefuehrteWaffe(k: Kaempfer, art = k.waffe ?? 'klinge'): Waffe {
  const waffe = k.werkstatt?.[art] ?? WAFFEN[art];
  return art === 'axt' && k.werte.holzhacken ? holzhacken(waffe) : waffe;
}

/** Welcher Schlag käme jetzt bei `art`? Kette, Laufangriff, schwer — aus der Waffe. */
export function naechsterSchlag(k: Kaempfer, art: 'leicht' | 'schwer'): { schlag: Schlag; kombo: number } {
  const waffe = gefuehrteWaffe(k);
  if (art === 'schwer') return { schlag: waffe.schwer, kombo: k.kampffluss ? -1 : 0 };
  const inKette = k.phase === 'erholung' || k.komboOffen > 0;
  if (!inKette && k.rennt) return { schlag: waffe.lauf, kombo: k.kampffluss ? -1 : 0 };
  const i = inKette ? (k.kombo + 1) % waffe.leicht.length : 0;
  return { schlag: waffe.leicht[i], kombo: i };
}

/** D1591–D1595: Nur der jeweilige Kampf trägt die Erweiterung, auch in der Probe. */
export function aktiviereKampffluss(w: Kampfwelt): void {
  for (const k of [w.spielerin, ...w.gegner]) k.kampffluss ??= {};
}

/** Der Besitz wird wie bei der Sofortwahl vor dem Vormerken geprüft. */
export function merkeWechsel(k: Kaempfer, art: WaffenArt, faktor: number): void {
  if (!k.kampffluss) return;
  k.kampffluss.wechsel = art === k.waffe || weichtAus(k) ? undefined : { art, rest: PUFFER, faktor };
}

function pruefeAbsichten(k: Kaempfer, f: Kampffluss): void {
  // Ein vollständiger Tipp zwischen zwei Bildabfragen bekommt genau einen Regelschritt.
  const block = f.block || f.blockTipp;
  f.blockTipp = false;
  if (!block && f.block === false) loeseBlock(k);
  if (f.wechsel && ruesteAus(k, f.wechsel.art)) {
    k.schadenFaktor = f.wechsel.faktor;
    f.wechsel = undefined;
  }
  // Ein Rollendruck kommt vor der gehaltenen Deckung. Ohne bezahlbare Rolle bleibt sie oben.
  if (block && k.phase !== 'block' && !(k.puffer?.art === 'rolle' && kannRollen(k))
    && !(k.puffer?.art === 'schritt' && kannSchreiten(k))) setzeBlockAn(k);
}

// D1591: Der Grenzschritt zählt noch. 36 Schritte des Axthiebs ergeben gerundet etwas mehr als 300 ms.
function pufferVerfallen(k: Kaempfer, rest: number): boolean {
  return k.kampffluss ? rest < -1e-9 : rest <= 0;
}

/** Die gepufferte Eingabe ausführen, wenn es geht. `true`, wenn etwas begann. */
export function verarbeitePuffer(k: Kaempfer): boolean {
  const p = k.puffer;
  if (!p || pufferVerfallen(k, p.rest)) { k.puffer = null; return false; }
  if (p.art === 'rolle' || p.art === 'schritt') {
    const begonnen = p.art === 'rolle' ? setzeRolleAn(k, p.rx, p.rz) : setzeSchrittAn(k, p.rx, p.rz, p.blick);
    if (!begonnen) return false;
    k.puffer = null; k.kombo = 0; k.komboOffen = 0;
    return true;
  }
  if (k.kampffluss?.wechsel) return false;
  const konter = k.phase === 'block' && (k.kampffluss?.konter ?? 0) > 0;
  const abbrechbar = k.phase === 'erholung' && k.zeit >= k.schlag.erholung * KOMBO_AB;
  if (k.phase !== 'bereit' && !abbrechbar && !konter && !schrittAbbrechbar(k)) return false;
  const { schlag, kombo } = naechsterSchlag(k, p.art);
  if (schlag.kosten > 0 && !reicht(k.ausdauer, schlag.kosten)) return false;
  beginneSchlag(k, schlag);
  k.folge = [];
  k.kombo = kombo; k.komboOffen = 0;
  k.puffer = null;
  if (k.kampffluss) {
    k.kampffluss.konter = undefined;
    if (p.danach) puffere(k, p.danach);
  }
  return true;
}

/**
 * Ausweichen aus dem Stand und aus der **Erholung** — die Erholung abbrechen zu
 * dürfen ist das, was einen verfehlten Schlag überlebbar macht. Aus dem Vorlauf nicht: Wer
 * ausholt, hat sich festgelegt.
 */
function darfAusweichen(k: Kaempfer): boolean {
  return k.phase === 'bereit' || k.phase === 'erholung' || setztAb(k) || schrittAbbrechbar(k)
    || (!!k.kampffluss && k.phase === 'block');
}

export function kannSchreiten(k: Kaempfer): boolean {
  return !!k.werte.schritt && darfAusweichen(k) && reicht(k.ausdauer, k.werte.schritt.kosten);
}

/** Acht Sektoren relativ zum Blick. 0 vorwärts einschließlich ±22,5°,
 * links positiv, rechts negativ, 4 rückwärts auch ohne Richtung. */
export function schrittSektor(blick: number, x: number, z: number): number {
  if (Math.hypot(x, z) <= 1e-6) return 4;
  const d = winkelDiff(blick, blickAuf(0, 0, x, z));
  if (Math.abs(d) <= Math.PI / 8 + 1e-12) return 0;
  const sektor = Math.round(d / (Math.PI / 4));
  return sektor === -4 ? 4 : sektor;
}

/** Vor dem Phasenwechsel sichern, bevor eine neue Richtung die alte ersetzt. */
function uebernimmSchwung(k: Kaempfer): void {
  const v = schritttempo(schrittBahn(k.schrittSektor!, k.werte.schritt), k.zeit);
  const x = (k.schrittX ?? k.rolleX) * v, z = (k.schrittZ ?? k.rolleZ) * v;
  if (x || z) k.restschwung = { x, z };
}

/** Die Richtung bleibt im Raum fest, auch wenn sich der Blick zum Ziel weiterdreht. */
export function setzeSchrittAn(k: Kaempfer, richtX: number, richtZ: number, blick = k.blick): boolean {
  if (!k.werte.schritt) return false;
  const sektor = schrittSektor(blick, richtX, richtZ);
  if (sektor === 0) return setzeRolleAn(k, richtX, richtZ);
  if (!kannSchreiten(k)) return false;
  if (k.phase === 'schritt') uebernimmSchwung(k);
  k.schrittBlick = blick;
  k.schrittSektor = sektor;
  k.schrittX = k.schrittZ = undefined;
  k.ausdauer = verbrauche(k.ausdauer, k.werte.schritt!.kosten);
  const l = Math.hypot(richtX, richtZ);
  k.rolleX = l > 1e-6 ? richtX / l : Math.sin(blick);
  k.rolleZ = l > 1e-6 ? richtZ / l : Math.cos(blick);
  k.phase = 'schritt'; k.zeit = 0;
  return true;
}

export function kannRollen(k: Kaempfer): boolean {
  if (!darfAusweichen(k)) return false;
  if (k.werte.rolle.dauer <= 0) return false;
  return reicht(k.ausdauer, k.werte.rolle.kosten);
}

export function setzeRolleAn(k: Kaempfer, richtX: number, richtZ: number): boolean {
  if (!kannRollen(k)) return false;
  if (k.phase === 'schritt') uebernimmSchwung(k);
  k.ausdauer = verbrauche(k.ausdauer, k.werte.rolle.kosten);
  const l = Math.hypot(richtX, richtZ);
  k.rolleX = l > 1e-6 ? richtX / l : 0;
  k.rolleZ = l > 1e-6 ? richtZ / l : 0;
  k.phase = 'rolle'; k.zeit = 0;
  return true;
}

/** Block heben (D173): aus dem Stand oder der abbrechbaren Erholung, mit etwas Ausdauer. */
export function kannBlocken(k: Kaempfer): boolean {
  if (k.werte.rolle.dauer <= 0) return false; // Gegner blocken nicht — wer nicht rollt, blockt nicht.
  const abbrechbar = k.phase === 'erholung' && k.zeit >= k.schlag.erholung * KOMBO_AB;
  return (k.phase === 'bereit' || abbrechbar || schrittAbbrechbar(k)) && reicht(k.ausdauer, 0);
}
export function setzeBlockAn(k: Kaempfer): boolean {
  if (!kannBlocken(k)) return false;
  if (k.phase === 'schritt') uebernimmSchwung(k);
  k.phase = 'block'; k.zeit = 0; k.puffer = null; k.kombo = 0; k.komboOffen = 0;
  if (k.kampffluss) k.kampffluss.konter = undefined;
  return true;
}
export function loeseBlock(k: Kaempfer): void {
  if (k.phase === 'block') { k.phase = 'bereit'; k.zeit = 0; }
}
/** Steht der Angreifer vor dem Blockenden? */
export function blocktFrontal(z: Kaempfer, a: Kaempfer): boolean {
  return Math.abs(winkelDiff(z.blick, blickAuf(z.x, z.z, a.x, a.z))) <= BLOCK.halbwinkel;
}

function betaeube(k: Kaempfer, dauer?: number): void {
  k.phase = 'betaeubt'; k.zeit = 0; k.folge = []; k.puffer = null; k.betaeubtFuer = dauer;
}

export function unverwundbar(k: Kaempfer): boolean {
  const r = k.phase === 'rolle' ? k.werte.rolle : k.phase === 'schritt' ? k.werte.schritt : undefined;
  return !!r && k.zeit >= r.unverwundbarVon && k.zeit < r.unverwundbarBis;
}

/** Kann einer handeln oder sich bewegen? Die Szene sperrt das Gehen, solange nicht. */
export function frei(k: Kaempfer): boolean {
  return k.phase === 'bereit';
}

/**
 * Liegt das Ziel im Bogen des Angreifers?
 *
 * Gemessen wird bis zum **Rand** der Zielkapsel, und der Winkel bekommt den halben Sichtwinkel der
 * Kapsel als Zugabe: Ein Gegner, dessen Schulter noch im Bogen steht, wird getroffen, auch wenn
 * seine Mitte knapp daneben liegt. Anders fühlt sich ein Nahkampf an wie Zielschiessen.
 */
export function imBogen(a: Kaempfer, z: Kaempfer): boolean {
  const s = a.schlag;
  if (Math.abs(z.y - a.y) > Math.max(a.werte.hoehe, z.werte.hoehe)) return false;
  const r = z.werte.radius;
  const [fx, fz] = vorwaerts(a.blick);
  // D170: Das Ziel ist eine Pille entlang seines Blicks. Geprüft werden der nächste Punkt der
  // Mittellinie und ihre beiden Enden — liegt einer davon mit seinem Kreis im Bogen, trifft es.
  const h = z.werte.halbLaenge ?? 0;
  const [bx, bz] = vorwaerts(z.blick);
  const punkte: [number, number][] = [[z.x, z.z]];
  if (h > 0) {
    const t = Math.max(-h, Math.min(h, (a.x - z.x) * bx + (a.z - z.z) * bz));
    punkte.push([z.x + bx * t, z.z + bz * t], [z.x + bx * h, z.z + bz * h], [z.x - bx * h, z.z - bz * h]);
  }
  for (const [px, pz] of punkte) {
    const dx = px - a.x, dz = pz - a.z;
    const d = Math.hypot(dx, dz);
    if (d - r > s.reichweite) continue;
    if (d <= r) return true;
    const winkel = Math.acos(Math.max(-1, Math.min(1, (fx * dx + fz * dz) / d)));
    if (winkel <= s.halbwinkel + Math.asin(Math.min(1, r / d))) return true;
  }
  return false;
}

export interface Treffer {
  geraet?: 'loescher' | 'zaungeraet';
  von: string;
  auf: string;
  schaden: number;
  /** Haltung gebrochen — das Ziel ist betäubt. */
  gebrochen: boolean;
  toedlich: boolean;
  /** Das Schutzfenster von Rolle oder Schritt hat den Schlag abgefangen. */
  ausgewichen: boolean;
  /** Der Block hat ihn gefangen (D173) — kein Schaden, Ausdauer weg. */
  geblockt?: boolean;
  /** Parade (D173): gefangen im ersten Moment des Blocks, der Angreifer ist betäubt. */
  pariert?: boolean;
  /** D188: Das Element wurde mit diesem Treffer entladen. */
  element?: Element;
  /** D189: Wirkung nach der Elementmatrix. */
  wirkung?: 'stark' | 'schwach';
  /** In die gedeckte Linie eines Menschen geschlagen (D174): kein Schaden, der Angreifer zahlt Ausdauer. */
  gedeckt?: boolean;
  /** D1380: aus der Flamme eines Geräts oder vom Nachbrennen. Kein Trefferstopp, kein Waffenton. */
  brand?: 'flamme' | 'nach';
  /** Block in der falschen Linie (D174): halber Schaden. */
  falscheLinie?: boolean;
  /** Linie des Schlags. */
  linie?: Linie;
  /** D427: Waffe der Spielerin, die getroffen hat (Gegner führen keine). */
  waffe?: WaffenArt;
  /** D1594: Richtung in der Welt und übertragener Impuls in N·s. */
  einschlag?: Einschlag;
  /** D427: Wucht des Schlags gegen den ersten leichten derselben Waffe (`gewicht.ts` `schlagWucht`). */
  wucht?: number;
}

/** Impuls je Waffe beim ersten leichten Schlag, einmal gerechnet (`gewicht.ts`). */
const IMPULS: Partial<Record<WaffenArt, number>> = {};

/**
 * D427 (D423): Trefferstopp nach Wucht — der stärkste Treffer mit Schaden in diesem Teilschritt zählt
 * (`trefferstopp(trefferImpuls(waffe, wucht))`, 30–120 ms, +Haltungsbruch, +tödlich, höchstens 150 ms).
 * Treffer ohne Waffe (Gegner) behalten `TREFFERSTOPP` (60 ms) bis zur Messung (Baukasten §28 Nr. 7). 0 = kein Stopp.
 */
export function trefferstoppVon(neu: readonly Treffer[]): number {
  let s = 0;
  for (const e of neu) {
    if (e.schaden <= 0 || e.brand) continue;
    if (!e.waffe) { s = Math.max(s, TREFFERSTOPP); continue; }
    const j = (IMPULS[e.waffe] ??= trefferImpuls(e.waffe)) * (e.wucht ?? 1);
    s = Math.max(s, trefferstopp(j, e));
  }
  return s;
}

/**
 * Treffer des laufenden Schwungs gegen `ziele` auflösen.
 *
 * Ein Schwung, der durch ein unverwundbares Ziel geht, ist **ausgewichen** und zählt auch dann
 * nicht mehr, wenn die Unverwundbarkeit im selben aktiven Fenster endet. Ohne diese Regel würde
 * eine Rolle, die exakt richtig liegt, im nächsten Teilschritt doch noch getroffen.
 */
export function loeseTreffer(a: Kaempfer, ziele: readonly Kaempfer[], gurt?: Gurt): Treffer[] {
  if (a.phase !== 'aktiv' || a.schlag.geraet?.wechsel) return [];
  const probe = a.schlag.geraet && gurt;
  // Rauch trifft nur über die Wolke. Der Treibstab gibt genau einen Impuls
  // an die nächste berührte Kapsel ab, auch wenn der Arm länger vorn bleibt.
  if (probe?.wahl === 'raeucherkanne') return [];
  if (probe?.wahl === 'zaungeraet') {
    if (!probe.impuls) return [];
    ziele = [...ziele].sort((x, y) => randAbstand(a, x) - randAbstand(a, y));
  }
  const raus: Treffer[] = [];
  for (const z of ziele) {
    if (z === a || z.phase === 'gefallen' || a.erreicht.has(z.id)) continue;
    if (!imBogen(a, z)) continue;
    if (probe && z.aufgegeben !== undefined) continue;
    if (probe?.versperrt && !sichtFrei([a.x, a.y + BETRIEB.rauch.hoeheM, a.z],
      [z.x, z.y + z.werte.hoehe * BETRIEB.rauch.atemAnteil, z.z], probe.versperrt, z.werte.radius)) continue;
    if (probe?.wahl === 'loescher' && randAbstand(a, z) > a.zeit * BETRIEB.loescher.strahlMs) continue;
    a.erreicht.add(z.id);
    if (unverwundbar(z)) {
      raus.push({ von: a.id, auf: z.id, schaden: 0, gebrochen: false, toedlich: false, ausgewichen: true });
      continue;
    }
    const s = a.schlag;
    const linie = a.schlagLinie;
    // D174: Gegen einen Linienschlag hält der Block nur in derselben Linie; sonst fängt die Waffe halb.
    const linieFalsch = !!linie && z.phase === 'block' && z.linie !== linie;
    // D188/D190: vor Deckung und Block entschieden — Entladung — der schwere Schlag mit voller Ladung trägt das Element (ein Schwung, alle Ziele).
    if (a.element && (a.ladung ?? 0) >= 1 && istSchwer(s) && a.entladung !== a.schwung) { a.entladung = a.schwung; a.ladung = 0; }
    const flut = !!a.element && a.entladung === a.schwung;
    // Deckung eines Menschen: in die gedeckte Linie geschlagen kostet den Angreifer Ausdauer. Ein
    // entladener Funke geht durch die gedeckte Linie (D190: sonst entlud er nie gegen Menschen).
    if (!flut && z.deckung && linie === z.deckung && !s.durch && z.phase !== 'betaeubt' && blocktFrontal(z, a)) {
      const kosten = s.schaden * DECKUNG_KOSTEN;
      a.ausdauer = reicht(a.ausdauer, kosten) ? verbrauche(a.ausdauer, kosten) : { ...a.ausdauer, wert: 0, seitZehrung: 0, erschoepft: true };
      const einschlag = a.kampffluss ? waffentreffer(a, z, istSchwer(s)) : undefined;
      raus.push({ von: a.id, auf: z.id, schaden: 0, gebrochen: false, toedlich: false, ausgewichen: false,
        geblockt: true, gedeckt: true, linie, ...(einschlag ? { einschlag } : {}) });
      continue;
    }
    if (z.phase === 'block' && !s.durch && !linieFalsch && blocktFrontal(z, a)) {
      const dx = z.x - a.x, dz = z.z - a.z, d = Math.hypot(dx, dz) || 1;
      if (z.zeit <= PARADE) {
        // D791: Die Wachlinie lebt vom Takt — pariert hakt sie, und die Marke findet sie offen.
        betaeube(a, a.werte.wache?.haken ?? a.werte.paradeOffen ?? PARADE_BETAEUBT);
        if (a.werte.wache) a.gestellt = true;
        if (z.kampffluss) z.kampffluss.konter = a.betaeubtFuer;
        if (z.technik?.haltungNachParade) z.nachsatz = z.technik.nachParadeS ?? 2;
        if (z.element) z.ladung = Math.min(1, (z.ladung ?? 0) + LADUNG.parade / (z.funkeLadezeit ?? 1));
        raus.push({ von: a.id, auf: z.id, schaden: 0, gebrochen: false, toedlich: false, ausgewichen: false,
          geblockt: true, pariert: true, linie });
        continue;
      }
      const kosten = s.haltungsschaden * BLOCK.kosten;
      const haelt = reicht(z.ausdauer, kosten);
      z.ausdauer = haelt ? verbrauche(z.ausdauer, kosten) : { ...z.ausdauer, wert: 0, seitZehrung: 0, erschoepft: true };
      if (!haelt) betaeube(z);
      const einschlag = a.kampffluss ? waffentreffer(a, z, istSchwer(s)) : undefined;
      if (!einschlag) z.stoss = { x: dx / d * (s.rueckstoss ?? 0.2) * BLOCK.rueckstoss, z: dz / d * (s.rueckstoss ?? 0.2) * BLOCK.rueckstoss, rest: STOSS_DAUER };
      raus.push({ von: a.id, auf: z.id, schaden: 0, gebrochen: !haelt, toedlich: false, ausgewichen: false,
        geblockt: true, linie, ...(einschlag ? { einschlag } : {}) });
      continue;
    }
    const ef = flut && a.element ? funkenFaktor(a.element, z.werte) : 1;
    const stein = flut && a.element === 'stein', wasser = flut && a.element === 'wasser';
    // D1380: Ein Gerät wirkt nach dem Elementkreis; Schmiedestufe, Funke und Technik gehören der Waffe.
    const gf = s.geraet ? elementFaktor(s.geraet.element, z.werte.elemente) : 0;
    const energie = probe?.impuls ? probe.impuls.zielJ / BETRIEB.zaun.energieJ : 1;
    const f = gf ? gf * energie : (linieFalsch && blocktFrontal(z, a) && !s.durch ? 0.5 : 1) * (a.schadenFaktor ?? 1)
      * (wasser ? FLUT.schaden * ef : stein ? BRUCH.schaden * ef : 1);
    const schaden = s.schaden * f;
    z.leben = Math.max(0, z.leben - schaden);
    // D793: Eine Wachlinie stirbt nie mitten im Schlagabtausch. Sie bricht zusammen und steht noch einmal auf —
    // erst danach tötet ein Hieb. So ist das Töten eine Entscheidung, nicht der Rest einer Kette.
    // D795: Und nur, wenn die Spielerin vorher von ihr abgelassen hat (`ablassen`) — blindes Weiterhämmern tötete sie
    // sonst 0,1–1,3 s nach dem Aufstehen, das war keine Entscheidung.
    if (z.werte.wache && (!z.hinkt || z.seitTreffer < z.werte.wache.ablassen)) z.leben = Math.max(1, z.leben);
    const nachgesetzt = (a.nachsatz ?? 0) > 0 && !istSchwer(s) && !gf;
    z.haltung -= s.haltungsschaden * f * (stein ? BRUCH.haltung : 1) * (nachgesetzt ? a.technik?.haltungNachParade ?? 1 : 1);
    if (nachgesetzt) a.nachsatz = 0;
    if (stein && z.werte.mensch) { z.deckung = undefined; z.gelesen = []; }
    // D174: Ein Mensch liest — dreimal dieselbe Linie, dann deckt er sie; sonst wechselt er weg.
    if (z.werte.mensch && linie && z.aufgegeben === undefined) {
      z.gelesen = [...(z.gelesen ?? []), linie].slice(-3);
      z.deckung = z.gelesen.length === 3 && z.gelesen.every(l => l === linie) ? linie : andereLinie(z.deckung, linie);
    }
    z.seitTreffer = 0;
    let gebrochen = false;
    const toedlich = z.leben <= 0;
    if (a.element && !flut && !gf) a.ladung = Math.min(1, (a.ladung ?? 0) + LADUNG.treffer / (a.funkeLadezeit ?? 1));
    if (probe?.wahl === 'loescher') {
      const e = wirkungAn(z);
      e.kalt = Math.max(e.kalt, probe.fach.loescher.aufsatz.dauerSek * gf);
    }
    if (!probe && gf && !toedlich && z.aufgegeben === undefined) z.brand = entzuende(s.geraet!, gf);
    if (toedlich) { z.phase = 'gefallen'; z.zeit = 0; }
    else if (z.werte.wache && z.bricht && !z.hinkt) {
      // D795: Sie liegt schon oder kommt gerade hoch — weitere Hiebe beginnen den Zusammenbruch nicht neu.
      z.haltung = Math.max(1, z.haltung);
    } else if (z.werte.wache && istLahm(z) && !z.hinkt) {
      // D795: Schwer verwundet bricht sie sofort zusammen, gleich was sie tat. Man sieht, dass etwas entschieden ist.
      z.bricht = true; z.gestellt = false; betaeube(z, z.werte.wache.zusammenbruch); gebrochen = true;
    } else if (z.haltung <= 0) {
      betaeube(z); z.haltung = z.werte.haltungMax; gebrochen = true;
    } else if (probe?.wahl === 'zaungeraet') {
      betaeube(z, probe.fach.zaungeraet.aufsatz.dauerSek * f);
    } else if (s.wirft && (z.seitWurf ?? Infinity) >= WURF_SPERRE) {
      // D181: Ein wuchtiger Treffer wirft aus der Handlung — auch Gegner, die sonst nicht zucken.
      // D182: aber nicht zweimal kurz hintereinander, sonst hält die Axt einen Einzelnen fest.
      betaeube(z, s.wirft); z.seitWurf = 0;
    } else if (!probe && (z.werte.zucken ?? 0) > 0 && !((z.phase === 'vorlauf' || z.phase === 'aktiv') && z.schlag.standfest)) {
      // D170: Der Treffer reisst aus der Handlung — ein Schlag im Vorlauf ist verloren.
      z.phase = 'zucken'; z.zeit = 0; z.folge = []; z.puffer = null;
    }
    // Die Flut ist ein eigener Spielimpuls. Ein normaler Waffenkontakt ersetzt den festen Weg vollständig.
    const einschlag = !probe && a.kampffluss && !wasser ? waffentreffer(a, z, istSchwer(s)) : undefined;
    if (!probe && !toedlich && !einschlag) {
      // Rückstoss (D171): weg vom Angreifer. Ein Treffer, der nichts bewegt, sieht aus wie Durchfassen.
      const dx = z.x - a.x, dz = z.z - a.z, d = Math.hypot(dx, dz) || 1;
      const r = (s.rueckstoss ?? 0.2) * (wasser ? FLUT.stoss : 1);
      z.stoss = { x: dx / d * r, z: dz / d * r, rest: STOSS_DAUER };
      if (wasser && !gebrochen) betaeube(z, (z.werte.mensch ? FLUT.betaeubtMensch : FLUT.betaeubt) * ef);
    }
    raus.push({ von: a.id, auf: z.id, schaden, gebrochen, toedlich, ausgewichen: false,
      ...(einschlag ? { einschlag } : {}),
      ...(probe ? { geraet: probe.wahl } : gf ? { brand: 'flamme' as const, wirkung: gf > 1.05 ? 'stark' as const : gf < 0.95 ? 'schwach' as const : undefined } : a.waffe ? { waffe: a.waffe, wucht: schlagWucht(s, WAFFEN[a.waffe].leicht[0]) } : {}),
      ...(f < 1 && !gf ? { falscheLinie: true } : {}), ...(flut ? { element: a.element, wirkung: ef > 1.05 ? 'stark' as const : ef < 0.95 ? 'schwach' as const : undefined } : {}), linie });
    if (probe?.wahl === 'zaungeraet') break;
  }
  return raus;
}

function phasenDauer(k: Kaempfer): number {
  const w = k.werte;
  switch (k.phase) {
    case 'vorlauf': return k.schlag.vorlauf;
    case 'aktiv': return k.schlag.aktiv;
    case 'erholung': return k.schlag.erholung;
    case 'rolle': return w.rolle.dauer;
    case 'schritt': return schrittBahn(k.schrittSektor!, w.schritt).dauer;
    case 'betaeubt': return k.betaeubtFuer ?? w.betaeubt;
    case 'zucken': return w.zucken ?? 0;
    case 'trinken': return TRINKEN.bisSchluck + TRINKEN.absetzen;
    default: return Infinity;
  }
}

const NAECHSTE: Partial<Record<Phase, Phase>> = {
  vorlauf: 'aktiv', aktiv: 'erholung', erholung: 'bereit', rolle: 'bereit', schritt: 'bereit', betaeubt: 'bereit',
  zucken: 'bereit', trinken: 'bereit',
};

/** Weiterschieben einer Position durch Kollision und Gelände — die Szene reicht ihre ein. */
export type Schieber = (x: number, z: number) => [number, number];

/** Ein Teilschritt für einen Kämpfer: Uhren, Ausdauer, Haltung, Rollweg, Phasenwechsel. */
/**
 * Schneller (m/s) drückt die Trennung nicht — sonst spränge auseinander, wer aus der Rolle im Gegner landet.
 * 8 fängt zwei Vorschritte gegeneinander auf (je rund 4 m/s; mit 5 steckten Figur und Wolf kurz 12 cm ineinander).
 */
export const TRENN_TEMPO = 8;

/**
 * D794: Körper gehen nicht durcheinander. Wer in den anderen hineinläuft oder -schlägt, steht an ihm an; beide weichen
 * je zur Hälfte, nur ein Betäubter gibt nicht nach (er stemmt sich nicht, aber er läuft auch nicht).
 * Nur für Gegner mit `koerperfest` in ihren Daten: Es ändert die Abstände und damit die Balance (Kampfbot: Wegelagerer
 * parierend 85 statt ≥ 90 % Siege), das ist je Gegner nachzumessen. Ausgenommen ist die Rolle: Unter dem Biss hindurch zu tauchen ist gewollt; danach drückt es sie weich hinaus.
 * Beim aufrechten Ausweichschritt bleibt der Körperkontakt erhalten.
 */
export function trenneKoerper(s: Kaempfer, g: Kaempfer, dt: number, schiebe?: Schieber): void {
  if (!g.werte.koerperfest || s.phase === 'gefallen' || g.phase === 'gefallen' || s.phase === 'rolle' || g.phase === 'rolle') return;
  const tief = s.werte.radius - randAbstand(s, g);
  if (tief <= 1e-6) return;
  // Weg vom nächsten Punkt der Pille; genau darauf: rückwärts aus Sicht der Spielerin.
  const h = g.werte.halbLaenge ?? 0, [bx, bz] = vorwaerts(g.blick);
  const t = Math.max(-h, Math.min(h, (s.x - g.x) * bx + (s.z - g.z) * bz));
  let dx = s.x - g.x - bx * t, dz = s.z - g.z - bz * t;
  const d = Math.hypot(dx, dz);
  if (d < 1e-4) { const [vx, vz] = vorwaerts(s.blick); dx = -vx; dz = -vz; } else { dx /= d; dz /= d; }
  const weg = Math.min(tief, TRENN_TEMPO * dt), anteil = g.phase === 'betaeubt' ? 1 : 0.5;
  const ruecke = (k: Kaempfer, m: number) => {
    let nx = k.x + dx * m, nz = k.z + dz * m;
    if (schiebe) [nx, nz] = schiebe(nx, nz);
    k.x = nx; k.z = nz;
  };
  ruecke(s, weg * anteil);
  if (anteil < 1) ruecke(g, -weg * (1 - anteil));
}

export function schrittKaempfer(k: Kaempfer, dt: number, schiebe?: Schieber, erholung = 1): void {
  if (dt <= 0) return;
  const w = k.werte;
  k.seitTreffer += dt;
  if (k.seitWurf !== undefined) k.seitWurf += dt;
  if (k.nachsatz) k.nachsatz = Math.max(0, k.nachsatz - dt);
  k.seitSchlag += dt;
  // Die Uhr des Puffers steht, solange der eigene Schwung läuft und noch nicht abbrechbar ist (D171,
  // im Bild gefunden): Bei der Axt lagen 0,77 s zwischen Druck und Abbruchpunkt — ein Druck im
  // Durchzug verfiel, bevor er dran war. Beim Ausholen gilt das nur für Kimodos Ausweichen.
  const haelt = k.phase === 'aktiv' || (k.phase === 'erholung' && k.zeit < k.schlag.erholung * KOMBO_AB)
    // D1462: Auch früh im Schlag genau eine Ausweichabsicht behalten. Nicht über Zucken und Betäubung:
    // Die verspätete Rolle nach dem Treffer kostete Ausdauer und den müden Bot 83,8 → 80,0 % seiner Siege.
    || (k.werte.schritt && (k.puffer?.art === 'schritt' || k.puffer?.art === 'rolle') && k.phase === 'vorlauf');
  if (k.kampffluss) {
    const f = k.kampffluss;
    if (f.konter) f.konter = k.phase === 'block' && f.konter > dt + 1e-9 ? f.konter - dt : undefined;
    // Ein Wechsel wartet bis zur Freigabe. Kein Übertrag durch Treffer oder Tod.
    if (k.phase === 'gefallen' || k.phase === 'zucken' || k.phase === 'betaeubt') f.wechsel = undefined;
    if (f.wechsel && k.phase !== 'aktiv' && k.phase !== 'erholung') {
      f.wechsel.rest -= dt;
      if (pufferVerfallen(k, f.wechsel.rest)) f.wechsel = undefined;
    }
    if (k.gleiten) gleiteNach(k, dt, schiebe);
  }
  if (k.puffer && !haelt && !(k.kampffluss?.wechsel && k.phase === 'erholung')) {
    k.puffer.rest -= dt;
    if (pufferVerfallen(k, k.puffer.rest)) k.puffer = null;
  }
  if (k.komboOffen > 0) k.komboOffen = Math.max(0, k.komboOffen - dt);
  if (!k.ausdauerFremd) k.ausdauer = ausdauerSchritt(k.ausdauer, dt, 0, erholung);
  // Rückstoss: der Rest gleichmässig über die Restzeit, durch Kollision und Gelände.
  if (k.stoss && k.stoss.rest > 0) {
    const t = Math.min(dt, k.stoss.rest), f = t / k.stoss.rest;
    const mx = k.stoss.x * f, mz = k.stoss.z * f;
    let nx = k.x + mx, nz = k.z + mz;
    if (schiebe) [nx, nz] = schiebe(nx, nz);
    k.x = nx; k.z = nz;
    k.stoss = k.stoss.rest - t > 1e-9 ? { x: k.stoss.x - mx, z: k.stoss.z - mz, rest: k.stoss.rest - t } : null;
  }
  if (k.seitTreffer >= w.haltungRuhe) k.haltung = Math.min(w.haltungMax, k.haltung + w.haltungErholung * dt);
  if (k.phase === 'gefallen') { k.zeit += dt; return; }

  // Später Tastendruck im Ausklang. Bei durchgehend gehaltener Richtung
  // wird bereits unten beim Erreichen von folgeAb freigegeben.
  if (k.phase === 'schritt' && k.gehwunsch) geheAusSchritt(k);
  // D1462 · Die Folgeaktion behält ihre eigene Uhr und ihren Vorschritt.
  // Restweg = mittleres Tempo × Zeit bis zum Halt, auch im letzten Teilbild.
  if (k.restschwung) {
    const { x, z } = k.restschwung, v = Math.hypot(x, z), a = w.schritt!.bremsen;
    const t = Math.min(dt, v / a), rest = Math.max(0, 1 - a * t / v);
    const f = t * (1 + rest) / 2;
    let nx = k.x + x * f, nz = k.z + z * f;
    if (schiebe) [nx, nz] = schiebe(nx, nz);
    // Die Wand nimmt die Normalkomponente auf. Ein Hinausschieben
    // aus einer Überlappung darf den Restschwung nicht vergrößern.
    const dx = nx - k.x, dz = nz - k.z;
    const faktor = rest / Math.max(f, Math.hypot(dx, dz) / v);
    k.restschwung = rest > 1e-9 && dx * x + dz * z > 0
      ? { x: dx * faktor, z: dz * faktor } : undefined;
    k.x = nx; k.z = nz;
  }
  if (k.phase === 'schritt') {
    const r = schrittBahn(k.schrittSektor!, w.schritt);
    const weg = schrittweg(r, k.zeit + dt) - schrittweg(r, k.zeit);
    let nx = k.x + k.rolleX * weg, nz = k.z + k.rolleZ * weg;
    if (schiebe) [nx, nz] = schiebe(nx, nz);
    const dx = nx - k.x, dz = nz - k.z;
    const faktor = dx * k.rolleX + dz * k.rolleZ > 0 ? 1 / Math.max(weg, Math.hypot(dx, dz)) : 0;
    k.schrittX = dx * faktor; k.schrittZ = dz * faktor;
    k.x = nx; k.z = nz;
  } else if (k.phase === 'rolle' && (k.rolleX !== 0 || k.rolleZ !== 0)) {
    const t = Math.min(dt, Math.max(0, w.rolle.dauer - k.zeit));
    if (t > 0) {
      const v = rolltempo(w.rolle, k.zeit, t);
      let nx = k.x + k.rolleX * v * t, nz = k.z + k.rolleZ * v * t;
      if (schiebe) [nx, nz] = schiebe(nx, nz);
      k.x = nx; k.z = nz;
    }
  }

  // Vorschritt (D171): im letzten Drittel des Vorlaufs und im Aktiven, in Blickrichtung.
  const sw = k.schlag.schritt ?? 0;
  if (sw > 0 && (k.phase === 'vorlauf' || k.phase === 'aktiv')) {
    const ab = k.schlag.vorlauf * (k.schlag.schrittAb ?? 2 / 3);
    const spanne = k.schlag.vorlauf - ab + k.schlag.aktiv;
    const t0 = k.phase === 'vorlauf' ? k.zeit : k.schlag.vorlauf + k.zeit;
    const anteil = Math.max(0, Math.min(t0 + dt, ab + spanne) - Math.max(t0, ab));
    if (anteil > 0) {
      const [fx, fz] = vorwaerts(k.blick);
      let nx = k.x + fx * sw * anteil / spanne, nz = k.z + fz * sw * anteil / spanne;
      if (schiebe) [nx, nz] = schiebe(nx, nz);
      k.x = nx; k.z = nz;
    }
  }

  k.zeit += dt;
  // Auch 52 · 1/60 s kann knapp vor Bild 104 der schweren Axt
  // liegen. Nur den numerischen Rest am Aufnahmefenster beseitigen.
  if (w.holzhacken && k.phase === 'vorlauf' && k.schlag.clip?.startsWith('Auf_Axt_')
      && Math.abs(k.zeit-k.schlag.vorlauf) < 1e-12) k.zeit = k.schlag.vorlauf;
  // 96 · 1/120 s summiert sich knapp unter 0,8 s. Keine zusätzliche
  // Sperre für den Puffer und kein zu spät beginnendes Schutzfenster.
  if (k.phase === 'schritt' || (k.phase === 'rolle' && w.rolle.bremsen)) {
    const r = k.phase === 'schritt' ? w.schritt! : w.rolle;
    if (k.phase === 'schritt' && Math.abs(k.zeit - w.schritt!.folgeAb) < 1e-12) k.zeit = w.schritt!.folgeAb;
    if (Math.abs(k.zeit-r.unverwundbarVon) < 1e-12) k.zeit = r.unverwundbarVon;
    if (Math.abs(k.zeit-r.unverwundbarBis) < 1e-12) k.zeit = r.unverwundbarBis;
    const dauer = phasenDauer(k);
    if (Math.abs(k.zeit-dauer) < 1e-12) k.zeit = dauer;
    if (k.phase === 'schritt' && k.gehwunsch) geheAusSchritt(k);
  }
  for (;;) {
    const dauer = phasenDauer(k);
    if (k.zeit < dauer) break;
    const naechste: Phase | undefined = NAECHSTE[k.phase];
    if (!naechste) break;
    k.zeit -= dauer;
    if (k.phase === 'erholung' && k.folge.length > 0) {
      // Kette (D171): der nächste Schlag ohne Pause, ohne neue Kosten.
      const rest = k.zeit;
      const s = k.folge.shift()!;
      // Linie vor dem Zählen, wie in `beginneSchlag` — sonst schlüge die Kette aus derselben Linie.
      k.schlagLinie = linieFuer(k, s);
      if (k.kampffluss) k.kampffluss.kontakt = undefined;
      k.schlag = s; k.phase = 'vorlauf'; k.zeit = rest; k.schwung++; k.erreicht = new Set();
      continue;
    }
    if (k.phase === 'erholung') k.komboOffen = KOMBO_FENSTER;
    // D174: Ein Mensch wechselt nach dem eigenen Angriff die Deckung.
    if (k.phase === 'erholung' && k.werte.mensch) k.deckung = andereLinie(k.deckung);
    k.phase = naechste;
    if (naechste === 'bereit') { k.zeit = 0; break; }
  }
}

/** Eine Wand kann den Schritt kürzen. Herausschieben aus einem Hindernis gibt keinen Antrieb. */
function kontakttempo(dx: number, dz: number, dt: number, tempo: number): [number, number] {
  const weg = Math.hypot(dx, dz);
  if (!weg) return [0, 0];
  const f = Math.min(1 / dt, tempo / weg);
  return [dx * f, dz * f];
}

/**
 * Das Verhalten des Übungsgegners.
 *
 * Wach unter 11 m, dreht sich zu, rückt auf 90 % seiner Reichweite auf und schlägt, wenn er
 * einigermassen gerade steht. Im Vorlauf dreht er sich nur mit `schlag.nachdrehen` nach — das ist
 * die Lücke, in die eine Seitwärtsrolle fällt.
 */
export function denkeGegner(g: Kaempfer, s: Kaempfer, dt: number, schiebe?: Schieber, darf = true, platz?: number, welt?: Kampfwelt): void {
  if (g.phase === 'gefallen') return;
  if (s.phase === 'gefallen') { raeumeGefallene(g, s, dt, schiebe); return; }
  if (g.aufgegeben !== undefined) { weicheZurueck(g, s, dt, schiebe); return; }
  if (welt?.gurt && abgelenkt(welt.gurt, g)) {
    weicheAus(welt.gurt, g, s, dt, schiebe);
    return;
  }
  if (g.werte.wache) { denkeWache(g, s, dt, schiebe); return; }
  if (welt?.gegnersinn && jagdart(g.werte.gegnerart)) {
    const umweg = schiebe && ((vx: number, vz: number): [number, number] => {
      // D944 liefert den Wunschkurs. Auch um die Ecke muss er erst umlenken.
      const probe = { x: g.x, z: g.z, umweg: g.umweg };
      geheUm(probe, vx * dt, vz * dt, schiebe);
      g.umweg = probe.umweg;
      return kontakttempo(probe.x - g.x, probe.z - g.z, dt, Math.hypot(vx, vz));
    });
    const angriff = jage(g.werte.gegnerart, g, s, welt.gegner, welt.recht ?? null, darf, dt, GEGNER_KI, umweg);
    const j = g.jagd!;
    const x = g.x + j.vx * dt, z = g.z + j.vz * dt;
    const [nx, nz] = schiebe && (j.vx || j.vz) ? schiebe(x, z) : [x, z];
    if (nx !== x || nz !== z) [j.vx, j.vz] = kontakttempo(nx - g.x, nz - g.z, dt, Math.hypot(j.vx, j.vz));
    g.x = nx; g.z = nz;
    if (angriff) setzeSchlagAn(g);
    return;
  }
  const dx = s.x - g.x, dz = s.z - g.z;
  const d = Math.hypot(dx, dz);
  if (d > GEGNER_KI.wachAb) return;
  const ziel = blickAuf(g.x, g.z, s.x, s.z);
  if (g.phase === 'vorlauf') { drehe(g, ziel, g.schlag.nachdrehen, dt); return; }
  if (g.phase !== 'bereit') return;
  drehe(g, ziel, GEGNER_KI.drehrate, dt);
  const halt = g.werte.schlag.reichweite * GEGNER_KI.abstand;
  if (!darf) { warte(g, s, dx, dz, d, halt, dt, schiebe, platz); return; }
  // Mit Spiel von 1 cm: Ohne sie rückte der Gegner im Spiel unendlich weiter um 1e-16 m
  // an und schlug nie zu — der letzte Schritt landet nur bei achsparallelen Zahlen exakt auf
  // `halt`. Das Tor hatte nur achsparallel geprüft; gefunden erst im Bild (D166).
  // D1516: Beim Myzelmolch liegt die Haltelinie innerhalb der festen Körper.
  // Nur bei Kontakt und innerhalb der unveränderten Schlagreichweite darf er schon hier ausholen.
  const amRand = g.werte.kontaktAngriff && g.werte.koerperfest && d - s.werte.radius <= g.werte.schlag.reichweite
    && randAbstand(s, g) <= s.werte.radius + 1e-6;
  if (d - s.werte.radius > halt + 0.01 && !amRand) {
    const schrittweite = Math.min((g.werte.tempo ?? GEGNER_KI.tempo) * dt, d - s.werte.radius - halt);
    geheUm(g, (dx / d) * schrittweite, (dz / d) * schrittweite, schiebe);
  } else if (Math.abs(winkelDiff(g.blick, ziel)) < GEGNER_KI.zielt) {
    setzeSchlagAn(g);
  }
}

/** D791: Eine schwer verwundete Wachlinie kämpft nicht mehr, sie geht nur noch — töten ist dann leicht und hässlich. */
export function istLahm(k: Kaempfer): boolean {
  return !!k.werte.wache && k.leben <= k.werte.wache.lahmAb * k.werte.lebenMax;
}

/**
 * D791: Die Wachlinie. Alles an ihr ist gleichmässig — Kreis, Tempo, Takt: Wer das liest, weiss den Biss voraus.
 * Sie verlässt ihre Linie nie; wer hinaustritt, ist nicht mehr gemeint.
 */
function denkeWache(g: Kaempfer, s: Kaempfer, dt: number, schiebe?: Schieber): void {
  const w = g.werte.wache!;
  const posten = g.posten ??= { x: g.x, z: g.z };
  if (g.phase === 'vorlauf') { drehe(g, blickAuf(g.x, g.z, s.x, s.z), g.schlag.nachdrehen, dt); return; }
  if (g.phase !== 'bereit') return;
  g.gestellt = false;
  if (istLahm(g)) g.hinkt = true;
  if (istLahm(g) || Math.hypot(s.x - posten.x, s.z - posten.z) > w.linie) {
    // Zurück auf den Kreis und ihn abgehen, immer in derselben Richtung.
    const winkel = Math.atan2(g.x - posten.x, g.z - posten.z), weg = (g.hinkt ? w.hinken : w.gang) * dt;
    const aufDemKreis = Math.abs(Math.hypot(g.x - posten.x, g.z - posten.z) - w.kreis) <= 0.3;
    const a = aufDemKreis ? winkel + weg / w.kreis : winkel;
    const zx = posten.x + Math.sin(a) * w.kreis, zz = posten.z + Math.cos(a) * w.kreis;
    const d = Math.hypot(zx - g.x, zz - g.z);
    if (d < 1e-6) return;
    drehe(g, blickAuf(g.x, g.z, zx, zz), GEGNER_KI.drehrate, dt);
    const schritt = Math.min(weg, d);
    geheUm(g, (zx - g.x) / d * schritt, (zz - g.z) / d * schritt, schiebe);
    return;
  }
  const dx = s.x - g.x, dz = s.z - g.z, d = Math.hypot(dx, dz);
  const ziel = blickAuf(g.x, g.z, s.x, s.z);
  drehe(g, ziel, GEGNER_KI.drehrate, dt);
  const halt = g.werte.schlag.reichweite * GEGNER_KI.abstand;
  if (d - s.werte.radius > halt + 0.01) {
    const schritt = Math.min((g.werte.tempo ?? GEGNER_KI.tempo) * dt, d - s.werte.radius - halt);
    geheUm(g, dx / d * schritt, dz / d * schritt, schiebe);
  } else if (g.seitSchlag >= w.takt - 1e-9 && Math.abs(winkelDiff(g.blick, ziel)) < GEGNER_KI.zielt) {
    setzeSchlagAn(g);
  }
}

/**
 * D944: Unter `ab` (Anteil des Schritts) steht ein Gegner vor etwas und geht daran entlang, bis `probe` Meter geradeaus frei
 * sind. Nach `weg` Metern versucht er die andere Seite, dann doppelt so weit.
 */
const UMWEG = { ab: 0.35, frei: 0.6, probe: 0.8, weg: 12 } as const;
/**
 * Ein Schritt in der Ebene, durch Kollision und Gelände geschoben. Ohne Umweg blieb der Wolf vor einem Stein der Mauerkrone
 * drei Sekunden stehen: Er lief stur geradeaus. Ohne Hindernis ist der Schritt derselbe wie immer.
 */
function geheUm(g: Pick<Kaempfer, 'x' | 'z' | 'umweg'>, vx: number, vz: number, schiebe?: Schieber): void {
  if (!schiebe) { g.x += vx; g.z += vz; return; }
  const laenge = Math.hypot(vx, vz); if (laenge < 1e-9) return;
  /** Schritt in Richtung `w` (rad): Ziel und Anteil, der in diese Richtung bleibt. */
  const nach = (w: number): [number, number, number] => {
    const rx = Math.cos(w) * laenge, rz = Math.sin(w) * laenge, [x, z] = schiebe(g.x + rx, g.z + rz);
    return [x, z, ((x - g.x) * rx + (z - g.z) * rz) / (laenge * laenge)];
  };
  /** Von `ab` aus zur Seite drehen, bis es geht: Schritt, neuer Kurs, Zahl der Drehungen zu 30°. */
  const entlang = (ab: number, seite: number) => {
    for (let n = 0; n < 12; n++) { const kurs = ab + seite * n * Math.PI / 6, r = nach(kurs); if (r[2] >= UMWEG.frei) return { r, kurs, n }; }
    return null;
  };
  const geradeaus = Math.atan2(vz, vx);
  let schritt: readonly number[] = nach(geradeaus);
  // Zu Fuss abgegangen: Ein einziger Sprung landete hinter der dünnen Mauer und meldete „frei“.
  const freiVoraus = () => {
    let x = g.x, z = g.z;
    for (let n = 0; n < UMWEG.probe * 10; n++) [x, z] = schiebe(x + vx / laenge / 10, z + vz / laenge / 10);
    return Math.hypot(x - g.x - vx / laenge * UMWEG.probe, z - g.z - vz / laenge * UMWEG.probe) < 0.1;
  };
  if (g.umweg && freiVoraus()) delete g.umweg;
  if (!g.umweg && schritt[2] < UMWEG.ab) {
    const seite = (entlang(geradeaus, -1)?.n ?? 99) < (entlang(geradeaus, 1)?.n ?? 99) ? -1 : 1;
    g.umweg = { seite, rest: UMWEG.weg, weg: UMWEG.weg, kurs: geradeaus + seite * Math.PI / 2 };
  }
  if (g.umweg) {
    // Hand an der Wand: von der Wandseite des letzten Kurses aus suchen, dann geht es auch um Vorsprünge vom Ziel weg.
    const u = g.umweg, e = entlang(u.kurs - u.seite * Math.PI / 2, u.seite);
    if (e) { schritt = e.r; u.kurs = e.kurs; }
    if ((u.rest -= laenge) <= 0) { u.seite = u.seite > 0 ? -1 : 1; u.kurs += Math.PI; u.rest = u.weg *= 2; }
  }
  g.x = schritt[0]; g.z = schritt[1];
}

/**
 * Warten ohne Angriffsrecht: auf den Ring `halt + warteAbstand` und dort seitwärts kreisen.
 *
 * Kreisen statt Stehen, weil ein stehender zweiter Gegner wie ein Fehler aussieht und weil er
 * so die Spielerin nicht zustellt. Die Richtung hängt an der Id — zwei Wartende kreisen nicht
 * zwangsläufig gleich herum, aber jeder bleibt bei seiner.
 */
function warte(g: Kaempfer, s: Kaempfer, dx: number, dz: number, d: number, halt: number,
               dt: number, schiebe?: Schieber, platz?: number): void {
  if (d < 1e-6) return;
  const ring = halt + GEGNER_KI.warteAbstand;
  const rand = d - s.werte.radius;
  const ux = dx / d, uz = dz / d;
  const tempo = g.werte.tempo ?? GEGNER_KI.tempo;
  if (rand > ring + 0.3) {
    const w = Math.min(tempo * dt, rand - ring);
    geheUm(g, ux * w, uz * w, schiebe);
  } else if (rand < ring - 0.3) {
    const w = Math.min(tempo * 0.6 * dt, ring - rand);
    geheUm(g, -ux * w, -uz * w, schiebe);
  } else if (platz !== undefined) {
    // Umzingeln (D172): zum zugewiesenen Platz auf dem Ring, dort stehen bleiben und lauern.
    const jetzt = Math.atan2(-dx, -dz);                     // Richtung Spielerin → Gegner
    const diff = winkelDiff(jetzt, platz);
    if (Math.abs(diff) > 0.08) {
      const seite = Math.sign(diff);
      const w = Math.min(tempo * GEGNER_KI.kreisen * dt, Math.abs(diff) * d) * seite;
      // Tangente in Richtung wachsenden Winkels um die Spielerin.
      geheUm(g, -uz * w, ux * w, schiebe);
    }
  } else {
    const seite = g.id.charCodeAt(g.id.length - 1) % 2 === 0 ? 1 : -1;
    const w = GEGNER_KI.tempo * GEGNER_KI.kreisen * dt * seite;
    geheUm(g, -uz * w, ux * w, schiebe);
  }
}

/**
 * Plätze der Wartenden (D172): Wer nicht angreifen darf, verteilt sich um die Spielerin — bei zwei
 * Wartenden je 110° links und rechts vom Angreifer, bei dreien dazu einer im Rücken. Ein Rudel
 * kreist nicht, es stellt. Ohne Angreifer: um den ersten Wartenden herum.
 */
export function wartePlaetze(w: Kampfwelt): Map<string, number> {
  const s = w.spielerin;
  const winkel = (g: Kaempfer) => Math.atan2(g.x - s.x, g.z - s.z);
  const lebend = w.gegner.filter(imKampf);
  const angreifer = lebend.find(g => g.id === w.recht);
  const wartend = lebend.filter(g => g !== angreifer);
  const plaetze = new Map<string, number>();
  if (wartend.length < 2 && !angreifer) return plaetze;
  const basis = angreifer ? winkel(angreifer) : winkel(wartend[0]);
  const versatz = [110 * GRAD, -110 * GRAD, Math.PI, 55 * GRAD, -55 * GRAD];
  // Jeder nimmt den nächstgelegenen freien Platz — sonst laufen zwei aneinander vorbei.
  const frei = versatz.slice(0, wartend.length).map(v => basis + v);
  for (const g of [...wartend].sort((a, b) => a.id.localeCompare(b.id))) {
    let beste = 0;
    for (let i = 1; i < frei.length; i++) {
      if (Math.abs(winkelDiff(winkel(g), frei[i])) < Math.abs(winkelDiff(winkel(g), frei[beste]))) beste = i;
    }
    plaetze.set(g.id, frei[beste]);   // dieselbe Konvention wie `warte`: atan2(x, z) von der Spielerin aus
    frei.splice(beste, 1);
  }
  return plaetze;
}

/**
 * Wer darf angreifen? Höchstens **ein** Gegner zugleich (D167).
 *
 * Wer gerade ausholt, schlägt oder sich erholt, behält das Recht. Sonst bekommt es der Wache, der
 * am längsten nicht geschlagen hat — so wechseln sich zwei ab, statt dass der nähere ewig dran
 * ist. Ohne diese Regel schlugen im Bild zwei Übungsgegner im selben Takt, und eine stehende
 * Spielerin fiel in 2,5 s; das ist kein Kampf, sondern ein Zufall der Aufstellung.
 */
export function angriffsrecht(w: Kampfwelt): string | null {
  const s = w.spielerin;
  const dran = w.gegner.find(g => g.phase === 'vorlauf' || g.phase === 'aktiv' || g.phase === 'erholung');
  if (dran) return dran.id;
  let beste: Kaempfer | null = null;
  for (const g of w.gegner) {
    if (g.phase !== 'bereit' || g.aufgegeben !== undefined || (w.gurt && abgelenkt(w.gurt, g))) continue;
    const d = Math.hypot(g.x - s.x, g.z - s.z);
    if (d > GEGNER_KI.wachAb) continue;
    if (!beste || g.seitSchlag > beste.seitSchlag + 1e-9
        || (Math.abs(g.seitSchlag - beste.seitSchlag) <= 1e-9 && d < Math.hypot(beste.x - s.x, beste.z - s.z))) {
      beste = g;
    }
  }
  return beste?.id ?? null;
}

/**
 * Zielaufschaltung: das nächste lebende Ziel im Blickkegel und in Reichweite.
 *
 * Nächstes, nicht mittigstes — im Getümmel will man den, der gleich zuschlägt, und das ist der,
 * der am nächsten steht.
 */
export function waehleZiel(von: Kaempfer, kandidaten: readonly Kaempfer[], angreifer: string | null = null): Kaempfer | null {
  // Wer gerade das Angriffsrecht hat, geht vor — auch etwas ausserhalb des Kegels (D168). Im Bild
  // (D167) war der aufgeschaltete Gegner oft der wartende, und der Angreifer stand am Bildrand.
  const a = angreifer ? kandidaten.find(k => k.id === angreifer && k.phase !== 'gefallen') : undefined;
  if (a && Math.hypot(a.x - von.x, a.z - von.z) <= ZIELEN.reichweite
      && Math.abs(winkelDiff(von.blick, blickAuf(von.x, von.z, a.x, a.z))) <= ZIELEN.angreiferWinkel) {
    return a;
  }
  let beste: Kaempfer | null = null, besteD = Infinity;
  for (const k of kandidaten) {
    if (k.phase === 'gefallen') continue;
    const d = Math.hypot(k.x - von.x, k.z - von.z);
    if (d > ZIELEN.reichweite || d >= besteD) continue;
    if (Math.abs(winkelDiff(von.blick, blickAuf(von.x, von.z, k.x, k.z))) > ZIELEN.halbwinkel) continue;
    beste = k; besteD = d;
  }
  if (beste) return beste;
  // D942: Der Wolf läuft im Nahkampf hinter die Figur. „kein Ziel“ war dort die falsche Antwort.
  besteD = ZIELEN.rundum;
  for (const k of kandidaten) {
    const d = Math.hypot(k.x - von.x, k.z - von.z);
    if (k.phase !== 'gefallen' && d <= besteD) { beste = k; besteD = d; }
  }
  return beste;
}

/**
 * Ziel wechseln (D168): der nächste lebende Gegner **seitlich** vom aktuellen, in Reichweite.
 *
 * `richtung` +1 heisst rechts, −1 links — vom Blick der Spielerin aus. Gemessen wird der Winkel
 * gegen die Blickrichtung; gewählt wird der kleinste Schritt über den Winkel des aktuellen Ziels
 * hinaus. Kein Umlauf: Wer ganz rechts ist, bleibt, statt nach links zu springen — ein Sprung
 * über die ganze Szene wäre im Getümmel die falsche Überraschung.
 */
export function wechsleZiel(von: Kaempfer, kandidaten: readonly Kaempfer[], aktuell: string | null,
                            richtung: 1 | -1): Kaempfer | null {
  const rechts = (k: Kaempfer) => -winkelDiff(von.blick, blickAuf(von.x, von.z, k.x, k.z));
  const jetzt = kandidaten.find(k => k.id === aktuell);
  const basis = jetzt ? rechts(jetzt) : 0;
  let beste: Kaempfer | null = null, besterSchritt = Infinity;
  for (const k of kandidaten) {
    if (k.id === aktuell || k.phase === 'gefallen') continue;
    if (Math.hypot(k.x - von.x, k.z - von.z) > ZIELEN.reichweite) continue;
    const schritt = (rechts(k) - basis) * richtung;
    if (schritt > 1e-6 && schritt < besterSchritt) { beste = k; besterSchritt = schritt; }
  }
  return beste ?? jetzt ?? null;
}

export interface Kampfwelt {
  /** D1556 · Nur reguläre Gegner mit Jagdprofil. */
  gegnersinn?: boolean;
  spielerin: Kaempfer;
  gegner: Kaempfer[];
  /** Id des aufgeschalteten Gegners oder `null`. */
  ziel: string | null;
  /** Noch nicht gerechnete Zeit unter einem Teilschritt — siehe `simuliere`. */
  uebrig?: number;
  /** D187: Galerie — die Gegner stehen nur da, denken nicht, greifen nicht an. */
  friedlich?: boolean;
  /**
   * D355: Richtungskampf (ADR-0009) an oder aus; ohne Angabe an wie bisher. Aus heisst: keine Linien,
   * keine Deckung der Menschen, kein Lesen — Block und Parade wie in Stufe 1 (D173).
   */
  richtung?: boolean;
  /** Wer im letzten Teilschritt angreifen durfte — nur zum Ansehen (`kampf.mjs`). */
  recht?: string | null;
  /** Restzeit des Trefferstopps (D171). */
  stopp?: number;
  /** Restzeit der Atempause und ob im letzten Teilschritt jemand angriff (D172). */
  atem?: number;
  warDran?: boolean;
  /**
   * D376: Die Marke — der Schalter für das Reinigen. Ohne sie gibt es die Handlung nicht, und der
   * Kampf rechnet Teilschritt für Teilschritt wie vor D376 (`tests/reinigen.test.ts` prüft das).
   */
  marke?: Marke;
  /**
   * D426: Menschen geben beim ersten Haltungsbruch auf (`gibtAuf`). Ohne Angabe an — so spielt das Spiel; `false`
   * rechnet wie vor D426 (der Kampfbot ohne `aufgabe`, damit ältere Tabellen nachrechenbar bleiben).
   */
  aufgabe?: boolean;
  /** D903: Die Sudflasche. Ohne sie gibt es die Handlung nicht, und der Kampf rechnet wie zuvor. */
  flasche?: Kampfflasche;
  /** D1380: Gerät am Gurt. Ohne es rechnet der Kampf wie vorher. */
  geraet?: Kampfgeraet;
  gurt?: Gurt;
}

// ------------------------------------------------------------------ Trinken (D903)

/**
 * Trinken im Kampf: Ein Druck setzt die Flasche an. Nach `bisSchluck` s ist der Schluck unten und heilt, danach setzt sie
 * noch `absetzen` s ab; das darf eine Rolle abkürzen, das Ansetzen nicht. Wer trinkt, steht und deckt nicht. Ein Treffer
 * vor dem Schluck reißt sie heraus und heilt nichts; mit `verschuettet` ist der Schluck dann auch weg.
 *
 * Werte: `content/trinken.json`, Messreihe `tools/trinksim.ts`.
 */
export const TRINKEN: TrinkenDaten = TrinkenDaten.parse(TRINKEN_ROH);

export interface Kampfflasche {
  schlucke: number;
  /** Heilung je Schluck, Anteil am vollen Leben. */
  staerke: number;
  /** Ist der laufende Schluck schon unten? `null`, wenn sie nicht trinkt. */
  unten: boolean | null;
  /** Was geschah. Die Szene (oder der Bot) liest und leert die Liste und bucht im Spielstand. */
  ereignisse: ('getrunken' | 'gestoert' | 'verschuettet')[];
  /** D907: Kraut in der Flasche. Die ersten `schlucke` Schlucke heilen über `dauerS` um `anteil` nach; `offen` ist der Rest davon. */
  nachheilung?: { anteil: number; dauerS: number; schlucke: number; offen: number };
}
export const neueFlasche = (schlucke: number, staerke: number): Kampfflasche => ({ schlucke, staerke, unten: null, ereignisse: [] });

/** Der Schluck ist unten, sie setzt nur noch ab. */
function setztAb(k: Kaempfer): boolean {
  return k.phase === 'trinken' && k.zeit >= TRINKEN.bisSchluck;
}

export type Trinkantwort = 'begonnen' | 'trinkt-schon' | 'keine-flasche' | 'heil' | 'leer' | 'beschaeftigt';

/** Kurze Meldung für die Kampfanzeige, in der Sprache von `GRIFF_MELDUNG`. */
export const TRINK_MELDUNG: Record<Trinkantwort, string> = {
  begonnen: '', 'trinkt-schon': '', 'keine-flasche': '', heil: 'unverletzt', leer: 'Flasche leer', beschaeftigt: 'erst ausschwingen',
};

/** Die eine Eingabe. Aus dem Stand oder der abbrechbaren Erholung, sonst sagt sie, warum nicht. */
export function setzeTrinkenAn(w: Kampfwelt): Trinkantwort {
  const f = w.flasche, s = w.spielerin;
  if (!f) return 'keine-flasche';
  if (s.phase === 'trinken') return 'trinkt-schon';
  const abbrechbar = s.phase === 'erholung' && s.zeit >= s.schlag.erholung * KOMBO_AB;
  if (s.phase !== 'bereit' && !abbrechbar) return 'beschaeftigt';
  if (s.leben >= s.werte.lebenMax) return 'heil';
  if (f.schlucke < 1) return 'leer';
  s.phase = 'trinken'; s.zeit = 0; s.puffer = null; s.kombo = 0; s.komboOffen = 0;
  f.unten = false;
  return 'begonnen';
}

/** Ein Teilschritt der Flasche, nach den Treffern: Ein Treffer im selben Schritt kommt dem Schluck zuvor. */
function schrittTrinken(s: Kaempfer, f: Kampfflasche, dt: number): void {
  const n = f.nachheilung;
  if (n && n.offen > 0 && s.phase !== 'gefallen') {
    const jetzt = Math.min(n.offen, n.anteil * dt / n.dauerS);
    n.offen -= jetzt;
    s.leben = Math.min(s.werte.lebenMax, s.leben + jetzt * s.werte.lebenMax);
  }
  if (f.unten === null) return;
  if (!f.unten) {
    if (s.phase !== 'trinken') {
      if (TRINKEN.verschuettet) { f.schlucke--; if (n && n.schlucke > 0) n.schlucke--; }
      f.ereignisse.push(TRINKEN.verschuettet ? 'verschuettet' : 'gestoert');
    } else if (s.zeit >= TRINKEN.bisSchluck) {
      f.unten = true; f.schlucke--;
      s.leben = Math.min(s.werte.lebenMax, s.leben + f.staerke * s.werte.lebenMax);
      if (n && n.schlucke > 0) { n.schlucke--; n.offen = n.anteil; }
      f.ereignisse.push('getrunken');
    }
  }
  if (s.phase !== 'trinken') f.unten = null;
}

// ------------------------------------------------------------------ Geräte (D1380)

/**
 * Das Gerät am Gurt (D409–D411, Baukasten §18): Ein Druck ist ein Stoss und kostet Betriebsstoff. Es läuft als Schlag durch
 * dieselben Phasen; deshalb kann ein Treffer es unterbrechen, und die Rolle bricht nur die Erholung ab. Bezahlt wird erst, wenn die Flamme
 * steht. Ist die Füllung leer, tauscht derselbe Druck die Kartusche; wer dabei getroffen wird, hat sie nicht getauscht.
 */
export interface Kampfgeraet {
  geraet: Geraet; aufsatz: Aufsatz;
  /** Einheiten in der eingesetzten Kartusche, volle Kartuschen in der Tasche. */
  fuellung: number; vorrat: number;
  /** Der Schwung, der schon bezahlt ist. */
  bezahlt?: number;
}
export type Geraetantwort = 'begonnen' | 'tauscht' | 'kein-geraet' | 'leer' | 'beschaeftigt' | 'erschoepft';
export const GERAET_MELDUNG: Record<Geraetantwort, string> = { begonnen: '', tauscht: 'Kartusche wechseln', 'kein-geraet': '', leer: 'keine Kartusche', beschaeftigt: '', erschoepft: 'zu erschöpft' };

/** Zweihändig geführt wird der Speer; Klinge und Axt bleiben in der rechten Hand (§18). */
const ZWEIHAND: Partial<Record<WaffenArt, true>> = { speer: true };

/** Die eine Eingabe. Aus dem Stand oder der abbrechbaren Erholung. */
export function setzeGeraetAn(w: Kampfwelt, regenMmH = 0): Geraetantwort {
  const g = w.geraet, s = w.spielerin;
  if (!g || !g.aufsatz.einsatz || (!w.gurt && g.geraet.element !== 'brand')) return 'kein-geraet';
  const abbrechbar = s.phase === 'erholung' && s.zeit >= s.schlag.erholung * KOMBO_AB;
  if (s.phase !== 'bereit' && !abbrechbar) return 'beschaeftigt';
  if (w.gurt) {
    g.vorrat = w.gurt.tasche.anzahl(g.geraet.betriebsstoff.gegenstand);
    if (w.gurt.wahl === 'zaungeraet' && w.gurt.sperre > 1e-9) return 'beschaeftigt';
  }
  const leer = w.gurt?.wahl === 'loescher' ? g.fuellung <= 0 : g.fuellung < g.aufsatz.verbrauch;
  if (leer && g.vorrat < 1) return 'leer';
  const schlag = geraetSchlag(g.geraet, g.aufsatz, WAFFEN.klinge.leicht[0], !!ZWEIHAND[s.waffe ?? 'klinge'], leer, regenMmH);
  if (w.gurt && leer) schlag.name = 'Nachfüllen';
  if (w.gurt?.wahl === 'loescher' && !leer) {
    const l = BETRIEB.loescher;
    schlag.aktiv = Math.min(schlag.aktiv, co2Kg(g) * l.entleerungS / l.fuellungKg);
  }
  if (schlag.kosten > 0 && !reicht(s.ausdauer, schlag.kosten)) return 'erschoepft';
  beginneSchlag(s, schlag);
  s.folge = []; s.puffer = null; s.komboOffen = 0; s.kombo = WAFFEN[s.waffe ?? 'klinge'].leicht.length - 1;   // Danach beginnt die Kette vorn.
  return leer ? 'tauscht' : 'begonnen';
}

function schrittGeraet(s: Kaempfer, g: Kampfgeraet): void {
  if (!s.schlag.geraet || g.bezahlt === s.schwung || (s.phase !== 'aktiv' && s.phase !== 'erholung')) return;
  g.bezahlt = s.schwung;
  if (s.schlag.geraet.wechsel) { g.vorrat--; g.fuellung = g.geraet.betriebsstoff.jeFuellung; } else g.fuellung -= g.aufsatz.verbrauch;
}

/** Nachbrennen eines Getroffenen: Schaden in Pulsen, damit Anzeige und Bild ihn zeigen können. Eine Wachlinie stirbt nicht daran (D793), sie bleibt bei 1. */
function schrittBrand(z: Kaempfer, von: string, dt: number): Treffer[] {
  if (z.phase === 'gefallen') { z.brand = undefined; return []; }
  const schaden = brenne(z.brand!, dt);
  if (z.brand!.rest <= 0) z.brand = undefined;
  if (schaden <= 0) return [];
  z.leben = Math.max(z.werte.wache ? Math.min(1, z.leben) : 0, z.leben - schaden);
  const toedlich = z.leben <= 0;
  if (toedlich) { z.phase = 'gefallen'; z.zeit = 0; z.brand = undefined; }
  return [{ von, auf: z.id, schaden, gebrochen: false, toedlich, ausgewichen: false, brand: 'nach' }];
}

// ------------------------------------------------------------------ Reinigen (D376)

/**
 * Reinigen (Story-Bibel v2 §2, D374/D376): Die Marke heilt statt zu töten.
 *
 * Ein niedergerungenes Tier — betäubt durch Haltungsbruch, Parade, Wurf oder Flutstoss, oder wund
 * und in der Erholung — wird in Reichweite mit **einer** Eingabe gegriffen und kanalisiert. Die Marke
 * hält es `halten` s am Boden; ein schon Betäubtes zusätzlich den Rest seiner Betäubung — das ist
 * der Lohn des Haltungsbruchs. Dann steht das Tier wieder auf und der Kanal löst sich; der
 * Fortschritt bleibt am Tier und verfällt langsam. Eine Reinigung braucht also meist mehrere Griffe,
 * und vor jedem steht ein Angriff, dem man ausweichen muss.
 *
 * Greifbar ist ein Tier erst, wenn es niedergerungen ist: Leben höchstens `schwelle`. Die Dauer trägt
 * seit D389 jeder Gegner selbst (`content/gegner/*.json` `reinigen`: Kanaldauer und Griffdauer, gemessen
 * je Tier); ohne den Block hängt sie an der Grösse: `grunddauer + lebenMax / lebenJeSekunde`. Menschen
 * greift die Marke nicht (D385) — ausser `reinigen.freiwillig`. Währenddessen kann die Spielerin
 * nichts — nicht rollen, nicht blocken — und nimmt `verwundbar`-fachen Schaden. Ein Treffer bricht ab
 * und kostet einen Teil des Fortschritts; wer selbst löst (`loeseReinigen`, dann rollen), behält ihn.
 *
 * Werte: `content/reinigen.json`, Schema `ReinigenDaten`. Herleitung, Varianten und Messreihe:
 * `docs/design/BRACHLAND_Reinigen_v1.md`, nachrechenbar mit `tools/reinigensim.ts`.
 */
export type ReinigenWerte = ReinigenDaten;
export const REINIGEN: ReinigenWerte = ReinigenDaten.parse(REINIGEN_ROH);

export interface MarkenEreignis {
  /** `getroffen`: ein Treffer hat den Kanal gebrochen; `geloest`: die Spielerin hat selbst gelöst. */
  art: 'begonnen' | 'gereinigt' | 'erloest' | 'getroffen' | 'geloest';
  ziel: string;
}

export interface Marke {
  werte: ReinigenWerte;
  /** Ladungen in der Marke; eine gelungene Reinigung verbraucht `werte.ladung`. */
  ladung: number;
  /** Trägt die Spielerin die Reinkultur dieser Region? Ohne sie greift die Marke bei Verhärteten nicht. */
  reinkultur?: boolean;
  /** Wen die Marke gerade bindet. */
  ziel: string | null;
  /** Restzeit des Lösens (`werte.loesen`) — so lange hängt die Spielerin noch am Tier. */
  loest?: number;
  /** Was geschah — die Szene (oder der Bot) liest und leert die Liste. */
  ereignisse: MarkenEreignis[];
}

/** Eine volle Marke: Fassung nach der Zahl der gereinigten oder besiegten Regenten. */
export function neueMarke(regenten = 0, werte: ReinigenWerte = REINIGEN): Marke {
  return { werte, ladung: werte.fassung.start + werte.fassung.jeRegent * regenten, ziel: null, ereignisse: [] };
}

/**
 * Befallen ist ein Tier (Gegner mit Element), das noch im Kampf und noch nicht gereinigt ist. Menschen
 * nie — ausser sie haben den Befall gewählt (D385, `reinigen.freiwillig` in den Gegnerdaten).
 */
export function istBefallen(k: Kaempfer): boolean {
  const reinigbar = k.werte.mensch ? k.werte.reinigen?.freiwillig === true : !!k.werte.elemente?.length;
  return reinigbar && k.zustand !== 'rueckgefuehrt' && k.phase !== 'gefallen';
}

/** Abstand von `a` bis zum Rand der Pille von `z`. */
export function randAbstand(a: Kaempfer, z: Kaempfer): number {
  const h = z.werte.halbLaenge ?? 0;
  const [bx, bz] = vorwaerts(z.blick);
  const t = Math.max(-h, Math.min(h, (a.x - z.x) * bx + (a.z - z.z) * bz));
  return Math.hypot(z.x + bx * t - a.x, z.z + bz * t - a.z) - z.werte.radius;
}

/**
 * Wie lange der Kanal für dieses Tier insgesamt dauert, Sekunden. Seit D389 trägt jeder Gegner seinen
 * eigenen Wert (`reinigen.dauer`); wer keinen hat, wird nach seinem vollen Leben gerechnet, nicht nach
 * dem Rest: Ein Keiler ist mehr Arbeit als ein Fuchs, egal wie wund er ist.
 */
export function reinigungsDauer(werte: ReinigenWerte, z: Kaempfer): number {
  const grund = z.werte.reinigen?.dauer ?? werte.grunddauer + z.werte.lebenMax / werte.lebenJeSekunde;
  return grund * (z.zustand === 'verhaertet' ? werte.verhaertet.dauerFaktor : 1);
}

/** Wie lange ein Griff dieses Tier hält, Sekunden (D389: je Gegner, sonst `halten` aus den Markenwerten). */
export function reinigungsHalten(werte: ReinigenWerte, z: Kaempfer): number {
  return z.werte.reinigen?.halten ?? werte.halten;
}

/**
 * Wie lange die Marke jetzt hält (D896): Steht noch ein anderer im Kampf, höchstens `haltenRudel` — ein
 * längerer Griff passt nicht in die Atempause der Meute, und der Nächste beisst in den Kanal.
 */
function griffdauer(w: Kampfwelt, z: Kaempfer): number {
  const werte = w.marke!.werte, halten = reinigungsHalten(werte, z);
  return nochEiner(w, z) ? Math.min(halten, werte.haltenRudel) : halten;
}
const nochEiner = (w: Kampfwelt, z: Kaempfer): boolean => w.gegner.some(g => g !== z && imKampf(g));

/** Wie viele volle Griffe eine Reinigung dieses Tiers mindestens braucht (ohne Treffer, ohne Verfall, ohne Betäubungsrest). */
export function reinigungsGriffe(werte: ReinigenWerte, z: Kaempfer): number {
  return Math.ceil(reinigungsDauer(werte, z) / reinigungsHalten(werte, z) - 1e-9);
}

/** Was eine Reinigung dieses Ziels an Markenladung kostet. */
export function reinigungsLadung(werte: ReinigenWerte, z: Kaempfer): number {
  return z.zustand === 'verhaertet' ? werte.verhaertet.ladung : werte.ladung;
}

/**
 * Steht das Ziel so, dass die Marke greifen kann? Niedergerungen (Leben ≤ `schwelle`) und betäubt —
 * oder wund (≤ `wundAb`) und offen: in der Erholung nach seinem letzten Schlag, oder lauernd, während
 * die Meute Atem holt (`lauert`, D172 — wer wartet, steht offen; allein lauert keiner).
 */
export function reinigenFenster(werte: ReinigenWerte, z: Kaempfer, lauert = false): boolean {
  if (z.gestellt && z.phase === 'betaeubt') return true; // D791: eine gestellte Wachlinie steht offen, auch unversehrt
  if (z.leben > werte.schwelle * z.werte.lebenMax + 1e-9) return false;
  if (z.phase === 'bereit' && (z.einwirkung?.ruhig || z.einwirkung?.kalt || z.einwirkung?.blind)) return true;
  if (z.phase === 'betaeubt' || (istLahm(z) && z.phase === 'bereit')) return true;
  if (z.leben > werte.wundAb * z.werte.lebenMax + 1e-9) return false;
  return (z.phase === 'erholung' && z.folge.length === 0) || (lauert && z.phase === 'bereit');
}

/** D1590. Die Schlinge sichert genau einen normalen Griff. Alle übrigen
 * Bedingungen (auch Reinkultur, Abstand und Ladung) bleiben bestehen. */
export function schlingeAnlegen(w: Kampfwelt): boolean {
  const gurt = w.gurt;
  if (!gurt || !w.marke) return false;
  const z = w.gegner.filter(k => (!w.ziel || w.ziel === k.id) && !k.werte.mensch && !k.werte.wache &&
    istBefallen(k) && kannReinigen(w, { ...k, phase: 'betaeubt', gestellt: false }))
    .sort((a, b) => randAbstand(w.spielerin, a) - randAbstand(w.spielerin, b))[0];
  if (!z || !gurt.tasche.nimm('netzschlinge')) return false;
  betaeube(z, 0);
  return setzeReinigenAn(w, z.id);
}

/** Holt die Meute gerade Atem (D172)? Dann sind die Wartenden greifbar. */
export function meuteAtmet(w: Kampfwelt): boolean {
  return (w.atem ?? 0) > 1e-9;
}

/** Darf die Spielerin die Marke jetzt auf `z` legen? */
export function kannReinigen(w: Kampfwelt, z: Kaempfer): boolean {
  const m = w.marke, s = w.spielerin;
  if (!m || !istBefallen(z) || z.zustand === 'wirtTot') return false;
  const abbrechbar = s.phase === 'erholung' && s.zeit >= s.schlag.erholung * KOMBO_AB;
  // D791: Aus der Parade direkt in den Griff — der gestellte Wolf wartet nicht, bis der Block gesenkt ist.
  if (s.phase !== 'bereit' && !abbrechbar && !(s.phase === 'block' && z.gestellt)) return false;
  if (z.zustand === 'verhaertet' && !m.reinkultur) return false;
  if (m.ladung < reinigungsLadung(m.werte, z) - 1e-9) return false;
  if (m.werte.ausdauer > 0 && !reicht(s.ausdauer, m.werte.ausdauer)) return false;
  if (randAbstand(s, z) > m.werte.reichweite) return false;
  return reinigenFenster(m.werte, z, meuteAtmet(w));
}

/**
 * Die eine Eingabe: Marke auf das aufgeschaltete Ziel, sonst auf das nächste, das greifbar ist.
 * `true`, wenn der Kanal begann.
 */
export function setzeReinigenAn(w: Kampfwelt, zielId: string | null = w.ziel): boolean {
  const m = w.marke, s = w.spielerin;
  if (!m) return false;
  let z = zielId ? w.gegner.find(g => g.id === zielId && kannReinigen(w, g)) : undefined;
  if (!z) {
    for (const g of w.gegner) if (kannReinigen(w, g) && (!z || randAbstand(s, g) < randAbstand(s, z))) z = g;
  }
  if (!z) return false;
  if (m.werte.ausdauer > 0) s.ausdauer = verbrauche(s.ausdauer, m.werte.ausdauer);
  s.phase = 'reinigen'; s.zeit = 0; s.puffer = null; s.kombo = 0; s.komboOffen = 0;
  s.blick = blickAuf(s.x, s.z, z.x, z.z);
  m.ziel = z.id; m.loest = undefined;
  // Die Marke hält das Tier `halten` s unten — ein schon Betäubtes zusätzlich den Rest seiner Betäubung.
  // D1107: Nur wenn es allein ist. Im Rudel läge der Griff sonst mit 1,5 statt 1,2 s wieder über der Atempause (D896).
  // D791: Bei der Wachlinie zählt nur der Griff selbst — sonst hielte der Haken über den ersten Griff hinaus.
  const rest = z.phase === 'betaeubt' && !z.werte.wache ? Math.max(0, (z.betaeubtFuer ?? z.werte.betaeubt) - z.zeit) : 0;
  z.gestellt = false;
  z.phase = 'betaeubt'; z.zeit = 0; z.folge = []; z.betaeubtFuer = nochEiner(w, z) ? Math.max(rest, griffdauer(w, z)) : rest + griffdauer(w, z);
  m.ereignisse.push({ art: 'begonnen', ziel: z.id });
  return true;
}

/** Das gehaltene Ziel freigeben: Es bleibt höchstens noch `nachhall` s benommen, dann steht es wieder. */
function gibFrei(m: Marke, z: Kaempfer | undefined): void {
  if (z && z.phase === 'betaeubt') {
    z.betaeubtFuer = Math.min(m.werte.nachhall, Math.max(0, (z.betaeubtFuer ?? z.werte.betaeubt) - z.zeit)); z.zeit = 0;
  }
  m.ziel = null;
}

/**
 * Selbst lösen (vor der Rolle): Der Fortschritt bleibt am Tier und verfällt von da an. Die Marke
 * reisst nicht sofort ab — erst nach `loesen` s ist die Spielerin frei. Das ist der Preis des
 * Kanals im Rudel: Wer den Biss kommen sieht, ist gegen die Schnellen trotzdem zu spät.
 */
export function loeseReinigen(w: Kampfwelt): void {
  const m = w.marke;
  if (!m || w.spielerin.phase !== 'reinigen' || m.loest !== undefined) return;
  m.loest = m.werte.loesen;
  if (m.loest <= 0) beendeReinigen(w, m);
}

/** Der Kanal endet ohne Treffer: frei, das Tier kommt hoch, der Fortschritt bleibt. */
function beendeReinigen(w: Kampfwelt, m: Marke): void {
  const s = w.spielerin, id = m.ziel;
  s.phase = 'bereit'; s.zeit = 0;
  m.loest = undefined;
  gibFrei(m, w.gegner.find(g => g.id === id));
  if (id) m.ereignisse.push({ art: 'geloest', ziel: id });
}

/** Ein Teilschritt der Marke — nach den Treffern, damit ein Treffer im selben Schritt den Kanal bricht. */
function schrittReinigen(w: Kampfwelt, m: Marke, dt: number): void {
  const s = w.spielerin;
  for (const g of w.gegner) {
    if (g.id !== m.ziel && (g.reinigung ?? 0) > 0) g.reinigung = Math.max(0, (g.reinigung ?? 0) - m.werte.verfallJeSekunde * dt);
  }
  if (m.ziel === null) return;
  const z = w.gegner.find(g => g.id === m.ziel);
  if (s.phase !== 'reinigen') {
    // Ein Treffer hat sie herausgerissen (Zucken, Betäubung, Sturz): Der Kanal bricht, ein Teil bleibt.
    const id = m.ziel;
    if (z) z.reinigung = (z.reinigung ?? 0) * m.werte.behaltBeiTreffer;
    m.loest = undefined;
    gibFrei(m, z);
    m.ereignisse.push({ art: 'getroffen', ziel: id });
    return;
  }
  // Der Kanal hält nur, solange die Marke das Tier unten hält — steht es wieder, löst er sich von selbst.
  if (!z || z.phase !== 'betaeubt') {
    beendeReinigen(w, m);
    // D791: Aus jedem Griff bäumt sie sich auf. Wer pariert, stellt sie neu; wer nicht, verliert Fortschritt.
    if (z?.werte.wache && z.phase === 'bereit') {
      z.blick = blickAuf(z.x, z.z, s.x, s.z);
      setzeSchlagAn(z, z.werte.wache.aufbaeumen);
    }
    return;
  }
  z.reinigung = (z.reinigung ?? 0) + dt / reinigungsDauer(m.werte, z);
  if (z.reinigung < 1 - 1e-9) {
    if (m.loest !== undefined && (m.loest -= dt) <= 1e-9) beendeReinigen(w, m);
    return;
  }
  m.loest = undefined;
  m.ladung = Math.max(0, m.ladung - reinigungsLadung(m.werte, z));
  z.reinigung = 1; z.zustand = 'rueckgefuehrt'; z.ausgang = z.nurErloesen ? 'erloest' : 'gereinigt';
  z.phase = 'gefallen'; z.zeit = 0; z.folge = []; z.betaeubtFuer = undefined;
  s.phase = 'bereit'; s.zeit = 0;
  m.ziel = null;
  m.ereignisse.push({ art: z.ausgang, ziel: z.id });
}

// ------------------------------------------------------------------ Aufgabe (D426)

/**
 * Aufgabe menschlicher Gegner (D385/D426): Menschen sind nicht reinigbar; ihr Kampf endet mit dem **ersten
 * Haltungsbruch**, den die Spielerin setzt. Dann lässt er die Waffe fallen, hebt die Hände (im Bild noch nicht — der
 * Clip fehlt, Reinigen v1 §6 „Nachmessung D426“) und weicht zurück — er
 * greift nicht mehr an, deckt keine Linie mehr und liest die Spielerin nicht mehr. Bis `frist` s nach dem Bruch kann sie
 * ihn trotzdem töten (Schaden wie immer, er wehrt sich nicht); danach geht er und ist aus dem Kampf: `ausgang`
 * `verschont`. Tiere geben nie auf; ein Mensch mit `mensch.gibtAuf: false` (Anführer) auch nicht.
 *
 * Warum der Bruch und nicht das Leben: Die Haltung ist das, was ein Mensch im Kampf aufrecht hält — wer sie verliert,
 * steht betäubt und weiss, dass der nächste Hieb sitzt. Folge, benannt (A-33 (3)): Die Axt bricht Haltung, der Speer
 * kaum — gegen Menschen ist die Axt die Waffe, gegen Tiere der Speer.
 *
 * Werte: `content/aufgabe.json`, Schema `AufgabeDaten`. Getötet oder verschont liest `kampf/kampfende.ts`.
 */
export const AUFGABE: AufgabeDaten = AufgabeDaten.parse(AUFGABE_ROH);

/** Gibt dieser Gegner beim ersten Haltungsbruch auf? Nur Menschen, und nur ohne `gibtAuf: false`. */
export function gibtAuf(werte: KampfWerte): boolean {
  return !!werte.mensch && werte.mensch.gibtAuf !== false;
}

/** Kämpft er noch — nicht gefallen, nicht aufgegeben? Wer aufgab, steht noch, zählt aber für Meute und Angriffsrecht nicht. */
export function imKampf(k: Kaempfer): boolean {
  return k.phase !== 'gefallen' && k.aufgegeben === undefined;
}

/** Aufgeben: keine Kette, keine Deckung, kein Lesen mehr. Die Betäubung aus dem Bruch läuft weiter. */
export function gibAuf(k: Kaempfer): void {
  k.aufgegeben = 0; k.brand = undefined; k.folge = []; k.deckung = undefined; k.gelesen = []; k.puffer = null;
}

/**
 * D952: Der Kampf ist entschieden. Wer noch dort steht, wo die Gefallene liegt, tritt zurück, sie im Blick, statt in ihr
 * zu stehen. Ohne Einfluss auf den Ausgang: Geschlagen ist sie da schon.
 */
function raeumeGefallene(g: Kaempfer, s: Kaempfer, dt: number, schiebe?: Schieber): void {
  if (g.phase !== 'bereit') return;
  const dx = s.x - g.x, dz = s.z - g.z, d = Math.hypot(dx, dz), [bx, bz] = vorwaerts(g.blick);
  const tief = LIEGEN.halb - randAbstand(s, g);
  if (tief <= 1e-3) return;
  if (d > 1e-6) drehe(g, blickAuf(g.x, g.z, s.x, s.z), GEGNER_KI.drehrate, dt);
  const w = Math.min(LIEGEN.rueckzug * dt, tief), n = d > 1e-6 ? 1 / d : 0;
  geheUm(g, (n ? -dx * n : -bx) * w, (n ? -dz * n : -bz) * w, schiebe);
}
/**
 * `halb`: freier Rand um ihre Mitte, m. Die Liegende reicht 1,1 m weit (gemessen an beiden Gestalten, D957; vorher 0,92 m nur
 * an einer), die Schnauze des Wolfs ragt 0,5 m über seine Trefferpille hinaus, ein Mensch steht mit einem Fuss davor. Mit 1,5 m
 * stand der Sieger im Bild an ihren Füssen; jetzt bleibt ein guter halber Meter Boden dazwischen. `rueckzug`: ruhiger Schritt, m/s.
 */
const LIEGEN = { halb: 2.2, rueckzug: 1.1 };

/** Wer aufgab, weicht zurück, die Spielerin im Blick, bis er `abstand` m von ihrem Rand steht. */
function weicheZurueck(g: Kaempfer, s: Kaempfer, dt: number, schiebe?: Schieber): void {
  if (g.phase !== 'bereit') return;
  const dx = s.x - g.x, dz = s.z - g.z, d = Math.hypot(dx, dz);
  if (d < 1e-6) return;
  drehe(g, blickAuf(g.x, g.z, s.x, s.z), GEGNER_KI.drehrate, dt);
  const rand = d - s.werte.radius;
  if (rand >= AUFGABE.abstand) return;
  const w = Math.min(AUFGABE.rueckzug * dt, AUFGABE.abstand - rand);
  geheUm(g, -dx / d * w, -dz / d * w, schiebe);
}

/** Ein Teilschritt der Aufgabe — nach den Treffern: Uhr der Aufgegebenen, dann gibt auf, wessen Haltung eben brach. */
function schrittAufgabe(w: Kampfwelt, neu: readonly Treffer[], h: number): void {
  for (const g of w.gegner) {
    if (g.aufgegeben === undefined || g.phase === 'gefallen') continue;
    g.aufgegeben += h;
    if (g.aufgegeben >= AUFGABE.frist - 1e-9 && g.phase === 'bereit') { g.phase = 'gefallen'; g.zeit = 0; g.ausgang = 'verschont'; }
  }
  for (const e of neu) {
    if (e.von !== w.spielerin.id || !e.gebrochen || e.toedlich || e.geblockt) continue;
    const g = w.gegner.find(x => x.id === e.auf);
    if (g && g.aufgegeben === undefined && g.phase !== 'gefallen' && gibtAuf(g.werte)) gibAuf(g);
  }
}

/**
 * Die Welt um `dt` weiterrechnen, in **festen** Teilschritten von `SCHRITT`.
 *
 * Was unter einem Teilschritt übrig bleibt, wird in `uebrig` mitgenommen statt als kürzerer
 * Schritt gerechnet. Damit ist das Ergebnis dasselbe, ob die Szene mit 30, 60 oder 144 Bildern
 * läuft — der Test prüft genau das. Mit einem verkürzten Restschritt wäre es das nicht: Die
 * Phasengrenzen fielen je nach Bildrate auf andere Teilschritte.
 *
 * Reihenfolge je Teilschritt: Gegner denken, alle Uhren laufen, dann Treffer — die Spielerin zuerst.
 * Wer im selben Teilschritt trifft wie der Gegner, gewinnt den Tausch; die Spielerin ist schneller
 * und soll das spüren.
 */
export function simuliere(w: Kampfwelt, dt: number, schiebe?: Schieber): Treffer[] {
  const ohne = w.richtung === false;
  for (const k of [w.spielerin, ...w.gegner]) k.ohneLinien = ohne;
  const ereignisse: Treffer[] = [];
  w.uebrig = (w.uebrig ?? 0) + Math.max(0, dt);
  while (w.uebrig >= SCHRITT - 1e-12) {
    const h = SCHRITT;
    w.uebrig -= h;
    // Trefferstopp (D171): Die Welt hält kurz an — der Treffer hat Gewicht, bevor es weitergeht.
    if ((w.stopp ?? 0) > 1e-9) { w.stopp = Math.max(0, (w.stopp ?? 0) - h); continue; }
    if (w.spielerin.kampffluss) pruefeAbsichten(w.spielerin, w.spielerin.kampffluss);
    verarbeitePuffer(w.spielerin);
    const dran = w.gegner.some(g => g.phase === 'vorlauf' || g.phase === 'aktiv' || g.phase === 'erholung');
    if (w.warDran && !dran && w.gegner.filter(imKampf).length > 1) w.atem = GEGNER_KI.atempause;
    w.warDran = dran;
    const atmet = (w.atem ?? 0) > 1e-9;
    if (atmet) w.atem = Math.max(0, (w.atem ?? 0) - h);
    w.recht = angriffsrecht(w);
    const plaetze = w.gegner.length > 2 ? wartePlaetze(w) : undefined;
    for (const g of w.gegner) {
      const darf = !atmet && (w.recht === null || w.recht === g.id);
      const gang = g.einwirkung?.kalt ? h * BETRIEB.loescher.tempoAnteil : h;
      if (!w.friedlich) denkeGegner(g, w.spielerin, gang, schiebe, darf, plaetze?.get(g.id), w);
    }
    const schrittZiel = w.spielerin.phase === 'schritt' && w.ziel ? w.gegner.find(g => g.id === w.ziel) : undefined;
    schrittKaempfer(w.spielerin, h, schiebe, w.gurt?.husten ? 0 : 1);
    if (w.gurt) {
      schrittGurt(w, w.gurt, h, WAFFEN.klinge.leicht[0].haltungsschaden, schiebe);
      for (const g of w.gegner) if (g.einwirkung?.weicht && g.haltung <= 0) {
        betaeube(g); g.haltung = g.werte.haltungMax;
      }
    } else if (w.geraet) schrittGeraet(w.spielerin, w.geraet);
    for (const g of w.gegner) schrittKaempfer(g, h, schiebe);
    for (const g of w.gegner) trenneKoerper(w.spielerin, g, h, schiebe);
    if (schrittZiel) {
      const s = w.spielerin;
      drehe(s, blickAuf(s.x, s.z, schrittZiel.x, schrittZiel.z), ZIELEN.drehrate, h);
    }
    const neu = loeseTreffer(w.spielerin, w.gegner, w.gurt);
    const gurt = w.gurt;
    if (gurt?.impuls?.eigenJ) {
      gurt.rueckschlag = gurt.fach.zaungeraet.aufsatz.dauerSek * gurt.impuls.eigenJ / BETRIEB.zaun.energieJ;
      betaeube(w.spielerin, gurt.rueckschlag);
    }
    const kanal = !!w.marke && w.spielerin.phase === 'reinigen';
    for (const g of w.gegner) {
      const treffer = loeseTreffer(g, [w.spielerin]);
      neu.push(...treffer);
      if (w.gegnersinn && g.jagd) {
        if (treffer[0]?.ausgewichen) g.jagd.ausgewichen = g.schwung;
        if (g.phase === 'erholung' && g.zeit < h) nachBiss(g, w.spielerin.id);
      }
    }
    for (const g of w.gegner) if (g.brand) neu.push(...schrittBrand(g, w.spielerin.id, h));
    // D426: Menschen geben beim ersten Haltungsbruch auf; wer aufgab und nicht getötet wird, geht nach der Frist.
    if (w.aufgabe !== false) schrittAufgabe(w, neu, h);
    if (w.marke) {
      // D376: Wer kanalisiert, steht offen — der Treffer wiegt `verwundbar`-fach.
      if (kanal) for (const e of neu) {
        if (e.auf !== w.spielerin.id || e.schaden <= 0) continue;
        const mehr = e.schaden * (w.marke.werte.verwundbar - 1);
        w.spielerin.leben = Math.max(0, w.spielerin.leben - mehr);
        e.schaden += mehr;
        if (w.spielerin.leben <= 0) { w.spielerin.phase = 'gefallen'; w.spielerin.zeit = 0; e.toedlich = true; }
      }
      schrittReinigen(w, w.marke, h);
    }
    if (w.flasche) schrittTrinken(w.spielerin, w.flasche, h);
    // D427: nach Wucht statt einheitlich 60 ms (D423).
    const stopp = trefferstoppVon(neu);
    if (stopp > 0) w.stopp = stopp;
    ereignisse.push(...neu);
    if (w.ziel && w.gegner.find(g => g.id === w.ziel)?.phase === 'gefallen') w.ziel = null;
  }
  return ereignisse;
}
