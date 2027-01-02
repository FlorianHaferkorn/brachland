/**
 * BRACHLAND — Kampfbot (D171): spielt gegen jeden Gegner mit menschlicher Reaktionszeit und misst,
 * wie schwer der Kampf ist.
 *
 * Das Kampftor (`tests/echtzeit.test.ts`) prüft Fenster und Regeln einzeln. Ob die Summe fair ist —
 * ob ein Mensch, der aufpasst, einen Wolf schlägt und ein unaufmerksamer nicht immer —, sieht man
 * erst im ganzen Kampf. Der Bot spielt ihn aus, ohne Grafik, in denselben Teilschritten wie das Spiel.
 *
 * Der Bot tut, was man einem Anfänger nach zehn Minuten zutraut:
 *   * Er sieht den Gegner ausholen und rollt nach seiner Reaktionszeit (Normalverteilung, Mittel und
 *     Streuung je Profil). Mit --schritt=1 prüft er zuerst, ob ein Schritt zur Seite oder zurück genügt.
 *   * Steht der Gegner in der Erholung oder taumelt, geht er hin und schlägt: leicht in Kette, auf
 *     einen taumelnden Gegner schwer.
 *   * Er verschätzt sich: Mit `patzer` Wahrscheinlichkeit rollt er zu spät oder gar nicht.
 *
 *   node --import tsx tools/kampfbot.ts [kämpfe=200] [optionen] [--rollendauer=Sekunden] [--schritt=1] [--renntempo=m/s]
 */
import { BEWEGUNG, RENNEN } from '../src/spieler/tempo.js';
import { AUSDAUER_MAX, schritt as ausdauerSchritt } from '../src/spieler/ausdauer.js';
import type { Kleidungswerte } from '../src/spiel/kleidung.js';
import { linieFuer, type Linie,  PARADE,
  SPIELERIN, KIMODO_SPIELERIN, KEILER, GRATHORN, WOLF, WACHWOLF, istLahm, FUCHS, GAMS, WEGELAGERER, andereLinie, UEBUNGSGEGNER, SCHRITT, WAFFEN,
  neuerKaempfer, blickAuf, puffere, setzeBlockAn, loeseBlock, ruesteAus, simuliere, frei, naechsterSchlag,
  denkeGegner, schrittKaempfer, trenneKoerper, imBogen, verarbeitePuffer, kannSchreiten, kannRollen, geheAusSchritt, schrittAbbrechbar,
  TRINKEN, neueFlasche, setzeTrinkenAn, neueMarke, istBefallen, kannReinigen, setzeReinigenAn, loeseReinigen, randAbstand, reinigenFenster, REINIGEN, imKampf, AUFGABE, GEGNER_KI,
  type KampfWerte, type Kampfwelt, type Kaempfer, type WaffenArt, type ReinigenWerte, type Kampftechnik,
} from '../src/kampf/echtzeit.js';
import { GEGNERBILD } from '../src/figur/gegnerwerte.js';
import { bisTreffer, mitFolgeAnsage, mitParadeLohn } from '../src/kampf/kampfbild.js';

/**
 * D376: Wie der Bot mit der Marke umgeht. `immer`: jedes Tier reinigen, auch mitten im Rudel —
 * er löst und rollt, wenn er einen Angriff kommen sieht (oder patzt und wird getroffen). `sicher`:
 * töten, solange noch ein anderer steht, und nur den Letzten reinigen. Ohne Angabe: keine Marke,
 * der Bot spielt wie vor D376.
 */
export interface MarkenSpiel { modus: 'immer' | 'sicher'; werte?: ReinigenWerte; zustand?: 'befallen' | 'verhaertet'; reinkultur?: boolean }

/** `parade` (D173): pariert statt zu rollen — hebt den Block kurz vor dem Aktiven; nur der Rammstoss wird gerollt. */
export interface Profil { name: string; reaktion: number; streuung: number; patzer: number; parade?: boolean;
  /**
   * D958: Worauf der Block kommt. Ohne Angabe wie D173 (trifft das Ende des Vorlaufs mit `streuung`). `gelb`: Reaktion auf das
   * Zeichen, das mit dem Paradefenster aufgeht. `ausholen`: Reaktion auf den Beginn des Vorlaufs, sofort gedrückt. `takt`: gelernter
   * Abstand ab dem Ausholen, Ziel ist die Mitte des Fensters.
   */
  reiz?: 'gelb' | 'ausholen' | 'takt';
  /** D958: So lange (s) vor dem Treffer kommt das Zeichen, auf das `gelb` reagiert; ohne Angabe mit dem Fenster (`PARADE`). */
  zeichenVor?: number;
  /** D958: Bild- und Eingabeverzug (s), kommt zu jeder Reaktion dazu; beim `takt` ist er eingelernt. */
  verzug?: number;
  /** D958: Anteil der Angriffe, bei denen er die falsche Linie deckt. */
  falscheLinie?: number;
  /** D958: Den Block bis zum Ende der Kette halten statt nach dem ersten Schlag zu senken. */
  haelt?: boolean;
  /** D1111: Auch den Folgeschlag eines Tiers auf dessen eigenes Zeichen parieren. Lohnt erst, wenn er selbst ausholt (`folgeAnsage`). */
  jedenSchlag?: boolean;
  /** D1111: Er schlägt nach einer Parade erst zurück, wenn er sie bemerkt hat (`reaktion` und `verzug`). Ohne das 0,02 s danach. */
  merktParade?: boolean;
  /** D1111: Weder Rolle noch Block, er schlägt, sobald er in Reichweite ist, und nimmt jeden Treffer hin. */
  stecktEin?: boolean }
export const PROFILE: Profil[] = [
  { name: 'aufmerksam', reaktion: 0.25, streuung: 0.05, patzer: 0.1 },
  { name: 'müde', reaktion: 0.4, streuung: 0.08, patzer: 0.25 },
  { name: 'parierend', reaktion: 0.25, streuung: 0.08, patzer: 0.1, parade: true },
];
/** Aufstellungen: einzeln und zu zweit (wie `?kampf=1` bzw. `?kampf=wolf`). */
export const GEGNER: Record<string, KampfWerte[]> = {
  kapsel: [UEBUNGSGEGNER], keiler: [KEILER], grathorn: [GRATHORN], wolf: [WOLF], fuchs: [FUCHS], gams: [GAMS], wachwolf: [WACHWOLF],
  'keiler+grathorn': [KEILER, GRATHORN], 'wolf+wolf': [WOLF, WOLF], 'wolf+fuchs': [WOLF, FUCHS], 'gams+gams': [GAMS, GAMS], wegelagerer: [WEGELAGERER], 'wegelagerer+wolf': [WEGELAGERER, WOLF], 'wolf+wolf+wolf': [WOLF, WOLF, WOLF],
};

/** Kleiner deterministischer Zufall (mulberry32) — dieselbe Saat, dieselben Kämpfe. */
export function zufall(saat: number) {
  let a = saat >>> 0;
  const r = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const normal = (m: number, s: number) => m + s * Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
  return { r, normal };
}

export interface Ergebnis { sieg: boolean; zeit: number; erlitten: number; treffer: number; paraden: number; blocks: number;
  schritte: number; rollen: number;
  /** D407: Haltungsbrüche, die die Spielerin gesetzt hat (ohne tödliche Treffer). */
  brueche: number;
  /** D407, nur mit `BotOptionen.aufgabe`: Menschen, die beim Haltungsbruch aufgaben (D385, seit D426 die Regel aus `echtzeit.ts`). */
  aufgegeben?: number;
  /** D426, nur mit `aufgabe`: davon gegangen (verschont) — mit `gnadenlos` die, die er in der Frist nicht mehr erwischte. */
  verschont?: number;
  /** D376, nur mit Marke: gereinigte und getötete Tiere, begonnene Kanäle, davon durch Treffer gebrochen bzw. selbst gelöst. */
  /** D903, nur mit Flasche: getrunkene und durch Treffer abgebrochene Schlucke. */
  getrunken?: number; gestoert?: number;
  gereinigt?: number; getoetet?: number; kanaele?: number; gebrochen?: number; geloest?: number }

/** Wer traf die Spielerin, in welcher ihrer Phasen, mit welchem Schlag — für die Diagnose. */
export interface Einschlag { von: string; phase: string; schlag: string; rand: number }

/**
 * D407: Was im Kampf geschah — für das Protokoll einzelner Kämpfe (`tools/kampfprotokoll.ts`). Wer nicht
 * zuhört, zahlt nichts: Ohne `BotOptionen.ereignis` wird kein Ereignis gebaut.
 *   `telegraf`  der Bot sieht einen Angriff beginnen; `rolleUm` ist, wann er rollen will (∞: gepatzt, gar nicht)
 *   `rolle`     die Rolle ist gedrückt
 *   `parade`    ein Schlag ist pariert (`schlag`: welcher)
 *   `hieb`      ein Schlag ist gedrückt (`rand`: Abstand zum Rand des Ziels, `rest`: wie lange es noch offen steht)
 *   `treffer`   die Spielerin trifft (`leben`: Leben des Ziels davor)
 *   `einschlag` die Spielerin wird getroffen (`phase`: ihre Phase davor)
 *   `fenster`   der Gegner stand offen und steht es nicht mehr: wie lange, wie viele Hiebe der Bot hineinsetzte,
 *               wie lange er dabei frei war (`frei`) und wie viel Luft der beste Moment hatte (`spiel` = Rest des
 *               Fensters − Weg − Vorlauf, negativ heisst: der Hieb wäre zu spät gekommen; `reserve`: Ausdauer reichte)
 *   `griff`     die Marke ist aufgelegt (`aus`: in welcher Phase das Tier war, `haelt`: wie lange sie es hält)
 *   `kanal`     der Kanal endete: gereinigt, vom Treffer gebrochen oder selbst gelöst (`reinigung`: Stand danach)
 */
export type BotEreignis = { t: number } & (
  | { art: 'telegraf'; von: string; schlag: string; rolleUm: number; parade: boolean }
  | { art: 'parade'; von: string; schlag: string }
  | { art: 'rolle'; richtung: 'zurück' | 'seitwärts'; rand: number }
  | { art: 'hieb'; schlag: string; schwer: boolean; rand: number; rest: number; zielPhase: string; lauf: boolean }
  | { art: 'treffer'; auf: string; schlag: string; schaden: number; leben: number; lebenMax: number; gebrochen: boolean; toedlich: boolean }
  | { art: 'einschlag'; von: string; schlag: string; schaden: number; phase: string; kette: boolean }
  | { art: 'fenster'; ziel: string; phase: string; dauer: number; hiebe: number; frei: number; spiel: number; reserve: boolean }
  | { art: 'griff'; ziel: string; aus: string; haelt: number; reinigung: number }
  | { art: 'kanal'; ziel: string; ende: 'gereinigt' | 'erloest' | 'getroffen' | 'geloest'; reinigung: number }
);

/**
 * D407: Stellschrauben am Bot — alle aus heisst: der Bot von D171/D376, Kampf für Kampf wie zuvor
 * (`tests/kampfbot.test.ts` hält das fest). Sie sind Spielweisen, keine Spielwerte.
 */
export interface BotOptionen {
  /** Kurzer Ausweichschritt, wenn damit der erkannte Schlag ins Leere geht. Unabhängig vom Vorschritt des Hiebs. */
  schritt?: boolean;
  /** D1338: Dauer in s wählt die zugehörige Spielregel einschließlich Wegverlauf. */
  rollendauer?: number;
  /** D959: Folgeschläge mit eigenem Ausholen (`folgeVorlauf`), wie im Spiel. */
  folgeAnsage?: boolean;
  /** D1247: Nach einer Parade steht der Gegner so lange (s) offen, wie im Spiel mit Zeichen. */
  paradeOffen?: number;
  /** D957: Gegner mit festem Körper (`mitFestenKoerpern`), wie im Spiel. */
  feste?: boolean;
  /**
   * D1111: Gegen einen Betäubten schwer nur, wenn der schwere Schlag noch ankommt, sonst leicht. Der Bot von D171 wollte immer schwer
   * (0,5 s Ausholen) und ließ deshalb jedes Fenster nach einer Parade (0,45 s) ungenutzt.
   */
  passend?: boolean;
  /**
   * D1111: Vorschlag für den Lohn der Parade, nur gerechnet, im Spiel gilt `PARADE_BETAEUBT`. `offen`: so lange (s) steht der Angreifer
   * danach offen. `haltung`: so viel Haltung verliert er dabei; reicht das, bricht sie wie nach einem Treffer.
   */
  nachParade?: { offen?: number; haltung?: number };
  ereignis?: (e: BotEreignis) => void;
  /**
   * Nachsetzen nach der Rolle. Der Bot von D171 geht (4,5 m/s) und schlägt aus dem Stand; passt das nicht
   * mehr in die Erholung des Gegners, bleibt er stehen und wartet auf das nächste Telegraf. `lauf`: Dann
   * rennt er hin (`RENNEN`) und setzt den Laufangriff der Waffe — was das Spiel mit Shift + Schlag tut
   * (`Kampfplatz.tsx`), der Bot aber nie konnte.
   */
  nachsetzen?: 'lauf';
  /** D1339: Ein Vergleichstempo in m/s schaltet das Nachsetzen im Lauf ein. */
  renntempo?: number;
  /**
   * Die Rolle fallen lassen, wenn der Angriff gar nicht mehr kommt: Der eigene Treffer hat den Angreifer
   * betäubt (Haltungsbruch, Wurf) oder gefällt, und das ist länger her als die Reaktionszeit. Der Bot von
   * D171 rollte trotzdem — weg von einem Tier, das offen dalag, für 24 Ausdauer.
   */
  abbruch?: boolean;
  /**
   * Heiler nahe der Schwelle: nie den Schlag führen, der das Tier tötet. Reicht der schwere Schlag über
   * das Leben, nimmt er den leichten; tötet auch der, lässt er es und wartet auf das nächste Fenster.
   */
  sanft?: boolean;
  /**
   * Heiler nutzt die Haltung: Ein wundes Tier schlägt er doch, wenn der Schlag es nicht tötet **und** seine
   * Haltung bricht — dann liegt es betäubt, und der Griff hält den Rest der Betäubung obendrauf.
   */
  haltung?: boolean;
  /**
   * Seine Reichweite richtig einschätzen: Der Bot von D171 rechnet mit 90 % der Reichweite und ohne den
   * Vorschritt des Schlags (`schritt`, Klinge 0,3–0,6 m, D171). `schritt`: Der Vorschritt zählt mit
   * (zu 90 % wie die Reichweite) — wer zehn Minuten spielt, weiss, wie weit der eigene Hieb trägt. Nicht
   * gegen einen Lauernden in der Atempause: Dort trüge der Schritt ihn in den Ring der Meute (gemessen:
   * drei Wölfe mit Klinge 92 → 12 % Siege, wenn der Schritt auch dort zählt).
   */
  reichweite?: 'schritt';
  /**
   * D407 als Messannahme, seit D426 die Regel in `echtzeit.ts` (`Kampfwelt.aufgabe`): Ein Mensch gibt beim ersten
   * Haltungsbruch auf. Der Bot verschont ihn — der Kampf ist für ihn aus, sobald jeder Gegner gefallen ist oder
   * aufgegeben hat (gemessen wird also bis zur Aufgabe, wie in D407). Ohne die Option rechnet die Kampfwelt ohne die
   * Regel (`aufgabe: false`), damit alle Tabellen bis D426 nachrechenbar bleiben. Tiere geben nie auf.
   */
  aufgabe?: boolean;
  /** D906: getragene Kleidung. Auch mit lauter Einsen rechnet die Ausdauer dann wie im Spiel außerhalb des Kampfkerns. */
  kleidung?: Kleidungswerte;
  /** D908: Zuschlag aus Dauersuden. */
  vital?: { leben: number; ausdauer: number };
  /** D914: gelernte Kampftechniken. */
  technik?: Kampftechnik;
  /** D914: Er wechselt die Waffe: diese gegen ein betäubtes Tier, sonst die Waffe vom Anfang. */
  fuerOffene?: WaffenArt;
  /** D426, nur mit `aufgabe`: Der Bot tötet auch den, der aufgab — der Kampf endet erst, wenn alle gefallen sind. */
  gnadenlos?: boolean;
  /** D903: Mit wie viel Leben (Anteil) er beginnt. Ohne Angabe voll. */
  leben?: number;
  /**
   * D903: Er hat eine Sudflasche und trinkt, sobald sein Leben höchstens `ab` ist. `luecke`: nur, wenn der Rest
   * der Erholung (oder Betäubung) und der nächste Vorlauf bei jedem Gegner länger dauern als der Schluck; `sofort`: sobald gerade niemand ausholt.
   */
  flasche?: { schlucke: number; staerke: number; ab: number; wann: 'luecke' | 'sofort' };
}

/** Der Bot von D171/D376 ohne die Zusätze aus D407 — für Vergleiche davor/danach. */
export const BOT_D171: BotOptionen = {};
/**
 * D407: der korrigierte Bot — kennt die Reichweite seines Hiebs samt Vorschritt (Reinigen v1 §6 „Nachmessung
 * D407“). Spielt sonst wie D171. Die Messwerkzeuge aus D407 spielen mit ihm; `kampf()` ohne Optionen bleibt D171.
 */
export const BOT_D407: BotOptionen = { reichweite: 'schritt' };
/** D407: der Heiler — Bot D407, der den tödlichen Schlag an einem befallenen Tier schont und die Haltung nutzt. */
export const HEILER: BotOptionen = { ...BOT_D407, sanft: true, haltung: true };

/**
 * D897: Alle Felder, die ein Kämpfer erst im Kampf bekommt, stehen von Anfang an da. Kommen sie je nach Verlauf in
 * anderer Reihenfolge dazu, hat jeder Kämpfer einen anderen Bauplan, und jeder Zugriff wird langsam (44 → 24 s für
 * 7.560 Kämpfe, gleiche Ergebnisse). Ein fehlendes Feld kostet nur Tempo.
 */
const KAMPFFELDER: Partial<Record<keyof Kaempfer, undefined>> = {
  waffe: undefined, element: undefined, ladung: undefined, entladung: undefined, rennt: undefined, ausdauerFremd: undefined,
  stoss: undefined, linie: undefined, ohneLinien: undefined, schlagLinie: undefined, deckung: undefined, gelesen: undefined,
  schadenFaktor: undefined, betaeubtFuer: undefined, seitWurf: undefined, zustand: undefined, reinigung: undefined,
  posten: undefined, gestellt: undefined, hinkt: undefined, bricht: undefined, ausgang: undefined, aufgegeben: undefined,
  technik: undefined, nachsatz: undefined,
};
const vollstaendig = (k: Kaempfer): Kaempfer => ({ ...KAMPFFELDER, ...k });

function spielregel(dauer?: number): KampfWerte {
  if (dauer === undefined || dauer === SPIELERIN.rolle.dauer) return SPIELERIN;
  if (dauer === KIMODO_SPIELERIN.rolle.dauer) return { ...SPIELERIN, rolle: KIMODO_SPIELERIN.rolle };
  throw new Error(`Rollendauer in s muss ${SPIELERIN.rolle.dauer} oder ${KIMODO_SPIELERIN.rolle.dauer} sein`);
}

/** Nur den erkannten Schlag auf Kopien vorausrechnen. Auch mit Nachdrehen und Vorschritt muss die
 * ganze Kapsel während des aktiven Fensters außerhalb des Bogens bleiben. Schutz allein genügt nicht. */
export function schrittAusBogen(s: Kaempfer, a: Kaempfer, rx: number, rz: number, loesen?: number): boolean {
  if (!s.werte.schritt) return false;
  const probe = { ...s, folge: [...s.folge] };
  const gegner = { ...a, folge: [...a.folge], puffer: null };
  puffere(probe, 'schritt', rx, rz);
  // Im Rudel können Ziel und Angreifer verschieden sein. Seitlich zum Angreifer
  // kann dann im Vorwärtssektor des Blicks liegen und beim Loslassen eine Rolle auslösen.
  if (probe.puffer?.art !== 'schritt') return false;
  let begonnen = false, geprueft = false;
  while (gegner.phase === 'vorlauf' || gegner.phase === 'aktiv') {
    if (!begonnen) begonnen = verarbeitePuffer(probe);
    denkeGegner(gegner, probe, SCHRITT);
    schrittKaempfer(probe, SCHRITT);
    schrittKaempfer(gegner, SCHRITT);
    trenneKoerper(probe, gegner, SCHRITT);
    if (probe.phase === 'reinigen' && loesen !== undefined && (loesen -= SCHRITT) <= 1e-9) {
      probe.phase = 'bereit'; probe.zeit = 0;
    }
    if (gegner.phase === 'aktiv') {
      if (!begonnen || imBogen(gegner, probe)) return false;
      geprueft = true;
    }
  }
  return geprueft;
}

export function kampf(aufstellung: KampfWerte[], waffe: WaffenArt, p: Profil, saat: number,
                      beobachte?: (e: Einschlag) => void, schadenFaktor = 1, element?: 'wasser' | 'stein', markenSpiel?: MarkenSpiel,
                      opt: BotOptionen = {}): Ergebnis {
  if (opt.folgeAnsage) aufstellung = aufstellung.map(mitFolgeAnsage);
  if (opt.paradeOffen) aufstellung = aufstellung.map(g => mitParadeLohn(g, opt.paradeOffen!));
  if (opt.feste) aufstellung = aufstellung.map(g => ({ ...g, koerperfest: true }));
  const z = zufall(saat);
  const werte = spielregel(opt.rollendauer);
  const nachsetzen = opt.nachsetzen === 'lauf' || opt.renntempo !== undefined;
  const renntempo = opt.renntempo ?? RENNEN;
  if (!BEWEGUNG.laufen.rennenProbe.includes(renntempo)) {
    throw new Error(`Renntempo in m/s muss einer der Probewerte sein (${BEWEGUNG.laufen.rennenProbe.join(', ')})`);
  }
  const s = vollstaendig(neuerKaempfer('s', opt.schritt ? { ...werte, schritt: KIMODO_SPIELERIN.schritt } : werte, 0, 0, 0));
  ruesteAus(s, waffe);
  s.schadenFaktor = schadenFaktor;
  if (opt.technik) s.technik = opt.technik;
  if (element) { s.element = element; s.ladung = 0; s.funkeLadezeit = opt.kleidung?.funkeLadezeit; }
  const alle = aufstellung.map((werte, i) => {
    const winkel = (z.r() - 0.5) * 1.2 + (i ? 0.9 : 0);
    const k = vollstaendig(neuerKaempfer(`g${i}`, werte, -Math.sin(winkel) * (8 + 2 * i), -Math.cos(winkel) * (8 + 2 * i), 0));
    k.blick = blickAuf(k.x, k.z, 0, 0);
    return k;
  });
  const w: Kampfwelt = { spielerin: s, gegner: alle, ziel: null, aufgabe: !!opt.aufgabe };
  const kleid = opt.kleidung;
  if (opt.vital) { s.werte = { ...s.werte, lebenMax: s.werte.lebenMax + opt.vital.leben }; s.leben = s.werte.lebenMax; const max = AUSDAUER_MAX + opt.vital.ausdauer; s.ausdauer = { ...s.ausdauer, max, wert: max }; }
  if (kleid) { s.ausdauerFremd = true; for (const g of alle) g.schadenFaktor = (g.schadenFaktor ?? 1) * kleid.schaden; }
  // D426: Wer noch zu bekämpfen ist. Ohne `aufgabe` (oder `gnadenlos`) jeder, der nicht gefallen ist — wie vor D426.
  const kaempft = opt.aufgabe && !opt.gnadenlos ? imKampf : (g: Kaempfer) => g.phase !== 'gefallen';
  if (opt.leben !== undefined) s.leben = opt.leben * s.werte.lebenMax;
  if (opt.flasche) w.flasche = neueFlasche(opt.flasche.schlucke, opt.flasche.staerke);
  let kanaele = 0, gebrochen = 0, geloest = 0, brueche = 0;
  let schritte = 0, rollen = 0;
  if (markenSpiel) {
    // Die Ladung ist hier nicht die Frage (die rechnet die Ökonomie) — genug für jeden im Kampf.
    w.marke = { ...neueMarke(0, markenSpiel.werte ?? REINIGEN), ladung: 99, reinkultur: markenSpiel.reinkultur };
    if (opt.kleidung?.griff) w.marke.werte = { ...w.marke.werte, verwundbar: w.marke.werte.verwundbar + opt.kleidung.griff };
    if (markenSpiel.zustand) for (const g of alle) g.zustand = markenSpiel.zustand;
  }
  /** D1111: Ab wann der, der einsteckt, den Gegner in Reichweite gesehen hat; vorher schlägt er nicht. */
  let nahAb = Infinity, gegenAb = 0;
  const linieVerfehlt = alle.map(() => false);
  let t = 0, rolleUm = Infinity, blockUm = Infinity, paraden = 0, blocks = 0, treffer = 0, kette = false, angreifer = '', zweite = false, seite = 1, verfehlt = false;
  /** D958: Ab wann ein Mensch die Linie des laufenden Schlags erkannt hat; vorher deckt er die alte. */
  const linieVon = alle.map(() => -1), linieAb = alle.map(() => 0);
  /** D958: Die Linie des Folgeschlags, wie das Zeichen sie vorher zeigt. */
  const kommend = alle.map(() => ({ schwung: -1, ab: 0, linie: undefined as Linie | undefined }));
  const gesehen = alle.map(g => g.schwung);
  // D407, nur fürs Protokoll: je Gegner das laufende offene Fenster.
  const fenster = new Map<string, { t0: number; phase: string; hiebe: number; frei: number; spiel: number; reserve: boolean }>();
  const fuehreFenster = (lebend: typeof alle) => {
    for (const g of alle) {
      const offen = lebend.includes(g) && (g.phase === 'erholung' && g.folge.length === 0 || g.phase === 'betaeubt');
      let f = fenster.get(g.id);
      if (!offen) {
        if (f) { opt.ereignis!({ t, art: 'fenster', ziel: g.id, phase: f.phase, dauer: t - f.t0, hiebe: f.hiebe, frei: f.frei, spiel: f.spiel, reserve: f.reserve }); fenster.delete(g.id); }
        continue;
      }
      if (!f) { f = { t0: t, phase: g.phase, hiebe: 0, frei: 0, spiel: -Infinity, reserve: true }; fenster.set(g.id, f); }
      if (!frei(s) && !schrittAbbrechbar(s)) continue;
      f.frei += SCHRITT;
      const n = naechsterSchlag(s, 'leicht').schlag;
      const rand = Math.hypot(g.x - s.x, g.z - s.z) - g.werte.radius - (g.werte.halbLaenge ?? 0) * 0.5;
      const rest = g.phase === 'erholung' ? g.schlag.erholung - g.zeit : (g.betaeubtFuer ?? g.werte.betaeubt) - g.zeit;
      const spiel = rest - Math.max(0, rand - n.reichweite * 0.9) / 4.5 - n.vorlauf;
      if (spiel > f.spiel) { f.spiel = spiel; f.reserve = s.ausdauer.wert - n.kosten >= s.werte.rolle.kosten; }
    }
  };
  // Die Entscheidungen des Bots stehen vor der Schleife (D880): In jedem Teilschritt neu angelegt,
  // kosteten sie messbar Laufzeit, weil tsx jeder benannten Funktion beim Anlegen einen Namen einträgt.
  let lebend = alle;
  const falsch = (l: Linie): Linie => l === 'links' ? 'rechts' : 'links';
  // Wie eine gehaltene Richtung im Spiel. Beim Warten läuft der Schritt aus.
  const gehe = (x: number, z: number) => {
    if (s.phase === 'schritt') geheAusSchritt(s);
    s.x += x; s.z += z;
  };
  // D376: Will er dieses Tier reinigen? `sicher` nur den Letzten.
  const will = (k: Kaempfer) => !!w.marke && istBefallen(k) && (k.zustand !== 'verhaertet' || !!w.marke.reinkultur)
    && (markenSpiel!.modus === 'immer' || lebend.length === 1);
  const toetet = (a: 'schwer' | 'leicht', g: Kaempfer) => naechsterSchlag(s, a).schlag.schaden * (s.schadenFaktor ?? 1) >= g.leben - 1e-9;
  const passtSchwer = (g: Kaempfer, rand: number) => {
    const sw = naechsterSchlag(s, 'schwer').schlag;
    const r = g.phase === 'erholung' ? g.schlag.erholung - g.zeit : g.phase === 'betaeubt' ? (g.betaeubtFuer ?? g.werte.betaeubt) - g.zeit : 0;
    return r > Math.max(0, rand - sw.reichweite * 0.9) / 4.5 + sw.vorlauf;
  };
  const hieb = (lauf: boolean, art: 'schwer' | 'leicht', naechster: Kaempfer['schlag'], g: Kaempfer, rand: number, rest: number) => {
    const neu = s.puffer?.art !== art;      // er hält die Taste, bis der Schlag beginnt — ein Hieb, nicht zwanzig
    puffere(s, art);
    if (opt.ereignis && neu) {
      opt.ereignis({ t, art: 'hieb', schlag: (lauf ? WAFFEN[waffe].lauf : naechster).name ?? '', schwer: art === 'schwer', rand, rest, zielPhase: g.phase, lauf });
      const f = fenster.get(g.id); if (f) f.hiebe++;
    }
  };
  // D903: Kann er jetzt einen Schluck nehmen, ohne in einen Angriff hinein zu trinken, den er schon sieht?
  const luft = (k: Kaempfer) => k.phase === 'betaeubt' ? (k.betaeubtFuer ?? k.werte.betaeubt) - k.zeit
    : k.phase === 'erholung' && k.folge.length === 0 ? k.schlag.erholung - k.zeit : 0;
  const trinkzeit = () => !!opt.flasche && !!w.flasche && w.flasche.schlucke > 0 && (frei(s) || s.phase === 'erholung')
    && s.leben <= opt.flasche.ab * s.werte.lebenMax && !lebend.some(k => k.phase === 'vorlauf' || k.phase === 'aktiv')
    && (opt.flasche.wann === 'sofort' || lebend.every(k => luft(k) + k.werte.schlag.vorlauf > TRINKEN.bisSchluck + 0.1));
  while (t < 120 && s.phase !== 'gefallen' && alle.some(kaempft)) {
    // Wahrnehmen: ein neuer Angriff (erster Schlag, nicht die Kette) → Rolle nach der Reaktionszeit.
    alle.forEach((g, i) => {
      if (p.reiz && g.schwung !== linieVon[i]) { linieVon[i] = g.schwung; linieAb[i] = t + Math.max(0.12, z.normal(p.reaktion, p.streuung)) + (p.verzug ?? 0); }
      const k = kommend[i];
      if (p.reiz && p.zeichenVor && g.folge[0] && g.phase !== 'vorlauf' && k.schwung !== g.schwung + 1 && bisTreffer(g) <= p.zeichenVor) {
        k.schwung = g.schwung + 1; k.linie = linieFuer(g, g.folge[0]); k.ab = t + Math.max(0.12, z.normal(p.reaktion, p.streuung)) + (p.verzug ?? 0);
      }
      if (g.schwung === gesehen[i]) return;
      // D1111: Jeder Schlag kann falsch gelesen werden, nicht nur der erste der Kette.
      if (p.jedenSchlag) linieVerfehlt[i] = !!p.falscheLinie && z.r() < p.falscheLinie;
      if (p.stecktEin) { gesehen[i] = g.schwung; return; }
      // D174: Gegen Menschen pariert der Bot auch den Nachhieb — er kommt aus einer anderen Linie.
      if (g.phase === 'vorlauf' && (g.schlag === g.werte.schlag || g.schlag === g.werte.wache?.aufbaeumen || (p.parade && (g.werte.mensch || p.jedenSchlag)))) {
        const patzt = z.r() < p.patzer;
        if (p.parade && !g.schlag.durch) {
          // Parieren heisst: das Ende des Vorlaufs treffen, nicht nur reagieren. Fehler ± Streuung.
          const v = g.schlag.vorlauf;
          blockUm = t + (!p.reiz ? Math.max(0.12, v - 0.09 + z.normal(0, p.streuung) + (patzt ? 0.2 : 0))
            : p.reiz === 'gelb' ? Math.max(0, v - (p.zeichenVor ?? PARADE)) + Math.max(0.12, z.normal(p.reaktion, p.streuung)) + (p.verzug ?? 0)
            : p.reiz === 'ausholen' ? Math.max(0.12, z.normal(p.reaktion, p.streuung)) + (p.verzug ?? 0)
            : Math.max(0.12, v - PARADE / 2 + z.normal(0, p.streuung)));
          verfehlt = !!p.falscheLinie && z.r() < p.falscheLinie;
          kette = false; angreifer = g.id; gesehen[i] = g.schwung;
          opt.ereignis?.({ t, art: 'telegraf', von: g.id, schlag: g.schlag.name ?? '', rolleUm: blockUm, parade: true });
          return;
        }
        rolleUm = patzt && z.r() < 0.5 ? Infinity : t + Math.max(0.12, z.normal(p.reaktion, p.streuung)) + (patzt ? 0.2 : 0);
        kette = !!g.werte.kette?.length;
        angreifer = g.id;
        opt.ereignis?.({ t, art: 'telegraf', von: g.id, schlag: g.schlag.name ?? '', rolleUm, parade: false });
      }
      gesehen[i] = g.schwung;
    });
    // Ziel: wer gerade angreift, sonst der nächste Lebende.
    lebend = alle.filter(kaempft);
    if (nachsetzen) s.rennt = false;
    if (opt.ereignis) fuehreFenster(lebend);
    const naechster = lebend.reduce((a, b) =>
      Math.hypot(a.x - s.x, a.z - s.z) <= Math.hypot(b.x - s.x, b.z - s.z) ? a : b);
    // In der Atempause (D172) den Nächsten nehmen — wer lauert, steht offen.
    const lauert = (w.atem ?? 0) > 0.2;
    const g = lauert ? naechster : (lebend.find(k => k.id === w.recht) ?? naechster);
    w.ziel = g.id;
    const dx = g.x - s.x, dz = g.z - s.z, d = Math.hypot(dx, dz);
    const rand = d - g.werte.radius - (g.werte.halbLaenge ?? 0) * 0.5;
    const a = alle.find(k => k.id === angreifer) ?? g;
    const ax = a.x - s.x, az = a.z - s.z, ad = Math.hypot(ax, az) || 1;
    // D376: Im Kanal sieht er den Angriff kommen — lösen, dann greift die Rolle unten.
    if (w.marke && s.phase === 'reinigen' && t >= rolleUm) loeseReinigen(w);
    // D407 `abbruch`: Der Angriff, auf den die Rolle wartete, ist geplatzt — und er hat es gesehen.
    if (opt.abbruch && rolleUm < Infinity && a.id === angreifer
        && (a.phase === 'gefallen' || (a.phase === 'betaeubt' && a.zeit >= p.reaktion))) rolleUm = Infinity;
    const kannGehen = frei(s) || schrittAbbrechbar(s);
    if (t >= blockUm) {
      // Linie lesen (D174): Der Bot deckt die Linie, aus der der Mensch kommt.
      const vorab = kommend[alle.indexOf(a)];
      if (vorab.schwung >= a.schwung && vorab.schwung > 0 && vorab.linie && t >= vorab.ab) s.linie = linieVerfehlt[alle.indexOf(a)] ? falsch(vorab.linie) : vorab.linie;
      else if (a.schlagLinie && (!p.reiz || t >= linieAb[alle.indexOf(a)])) s.linie = (p.jedenSchlag ? linieVerfehlt[alle.indexOf(a)] : verfehlt) ? falsch(a.schlagLinie) : a.schlagLinie;
      if (s.phase !== 'block') setzeBlockAn(s);
      // Halten, bis der Schlag vorbei ist (oder pariert — dann steht der Angreifer betäubt).
      if (a.phase !== 'vorlauf' && a.phase !== 'aktiv' && !(p.haelt && a.phase === 'erholung' && a.folge.length > 0)) { loeseBlock(s); blockUm = Infinity; }
    } else if (t >= rolleUm) {
      // Zur Seite aus dem Bogen des **Angreifers** (nicht des Ziels — im Rudel sind das zwei) —
      // dann steht man nach der Rolle nah genug, um in seine Erholung zu schlagen. Gegen eine Kette
      // zweimal (D171: die Doppelrolle schützt vor beiden Bissen). Erste Fassung rollte gerade weg
      // und stand nach dem Nachbiss 5 m entfernt: im Rudel nie ein Treffer, 53 von 60 Kämpfen in
      // die Zeitgrenze.
      seite = -seite;
      const seitX = (-az / ad) * seite, seitZ = (ax / ad) * seite;
      const richtung = opt.schritt && [[seitX, seitZ], [-seitX, -seitZ], [-ax / ad, -az / ad]]
        .find(([rx, rz]) => schrittAusBogen(s, a, rx, rz, w.marke?.loest));
      if (richtung) {
        puffere(s, 'schritt', richtung[0], richtung[1]);
        zweite = false;
      } else if (kette && lebend.length === 1) {
        // Allein gegen eine Kette: gerade zurück, dann ist man aus beiden Bissen und kommt wieder rein.
        puffere(s, 'rolle', -ax / ad, -az / ad);
        zweite = false;
        opt.ereignis?.({ t, art: 'rolle', richtung: 'zurück', rand: ad });
      } else {
        puffere(s, 'rolle', seitX, seitZ);
        zweite = kette;
        opt.ereignis?.({ t, art: 'rolle', richtung: 'seitwärts', rand: ad });
      }
      rolleUm = Infinity;
    } else if (zweite && s.phase === 'rolle' && s.zeit > s.werte.rolle.dauer - 0.1) {
      puffere(s, 'rolle', (-az / ad) * seite, (ax / ad) * seite);
      zweite = false;
    } else if (trinkzeit() && setzeTrinkenAn(w) === 'begonnen') {
      // D903: Die Flasche ist angesetzt, mehr geschieht in diesem Teilschritt nicht.
    } else if (w.marke && (frei(s) || s.phase === 'erholung') && lebend.some(k => will(k) && kannReinigen(w, k))
        && s.ausdauer.wert - w.marke.werte.ausdauer >= s.werte.rolle.kosten
        && !lebend.some(k => k.phase === 'vorlauf' || k.phase === 'aktiv')) {
      // D376: Greifbar und niemand holt gerade aus — die Marke auflegen.
      const k = lebend.filter(k => will(k) && kannReinigen(w, k)).reduce((a, b) => randAbstand(s, a) <= randAbstand(s, b) ? a : b);
      // Kam das Telegraf von eben diesem Tier, ist es erledigt: Es liegt.
      const aus = k.phase;
      if (setzeReinigenAn(w, k.id)) {
        if (angreifer === k.id) rolleUm = Infinity;
        opt.ereignis?.({ t, art: 'griff', ziel: k.id, aus, haelt: k.betaeubtFuer ?? 0, reinigung: k.reinigung ?? 0 });
      }
    } else if (w.marke && will(g) && reinigenFenster(w.marke.werte, g, lauert) && (!frei(s) || randAbstand(s, g) > w.marke.werte.reichweite)) {
      // D376: Offen für die Marke, aber zu weit (oder noch in der eigenen Erholung) — herangehen statt zuschlagen.
      if (kannGehen && randAbstand(s, g) > w.marke.werte.reichweite) {
        s.blick = blickAuf(s.x, s.z, g.x, g.z);
        const v = Math.min(4.5 * SCHRITT, randAbstand(s, g) - w.marke.werte.reichweite + 0.05);
        gehe(dx / d * v, dz / d * v);
      }
    } else if ((opt.aufgabe || p.jedenSchlag || p.stecktEin) && kannGehen && d > GEGNER_KI.wachAb) {
      // D1111: Auch wer pariert oder einsteckt, geht zum Letzten hin; sonst schlief der dritte Wolf 11 m entfernt bis zur Zeitgrenze.
      // D426: Haben die Menschen aufgegeben, kann der letzte Gegner (Wolf im Almsteig) noch schlafend am Rand stehen —
      // der Bot von D171 wartete dort bis zur Zeitgrenze. Hingehen, wie ein Mensch es täte. Nur mit `aufgabe`.
      s.blick = blickAuf(s.x, s.z, g.x, g.z);
      gehe(dx / d * 4.5 * SCHRITT, dz / d * 4.5 * SCHRITT);
    } else if (g.werte.wache && g.posten && g.phase === 'bereit' && kannGehen
        && Math.hypot(s.x - g.posten.x, s.z - g.posten.z) > g.werte.wache.linie - 0.5) {
      // D791: Jenseits der Wachlinie geschieht nichts — wer kämpfen will, geht wieder hinein.
      const px = g.posten.x - s.x, pz = g.posten.z - s.z, pd = Math.hypot(px, pz) || 1;
      s.blick = blickAuf(s.x, s.z, g.posten.x, g.posten.z);
      gehe(px / pd * 4.5 * SCHRITT, pz / pd * 4.5 * SCHRITT);
    } else if (kannGehen || s.phase === 'erholung') {
      if (frei(s)) s.blick = blickAuf(s.x, s.z, g.x, g.z);
      if (opt.fuerOffene) { const soll = g.phase === 'betaeubt' ? opt.fuerOffene : waffe; if (s.waffe !== soll) ruesteAus(s, soll); }
      // D426 `gnadenlos`: Wer aufgab, wehrt sich nicht — er steht offen, bis er geht.
      const ergeben = g.aufgegeben !== undefined && g.phase === 'bereit';
      const offen = g.phase === 'erholung' && g.folge.length === 0 || g.phase === 'betaeubt' || (lauert && g.phase === 'bereit') || ergeben || (istLahm(g) && g.phase === 'bereit') || !!p.stecktEin;
      // D181: Mit einem standfesten Schlag (Axt) greift er auch an, wenn der Gegner gerade ausholt und
      // der eigene Hieb vorher ankommt — der Treffer wirft ihn aus dem Vorlauf.
      const vorher = naechsterSchlag(s, 'leicht').schlag;
      const durch = !!vorher.standfest && !!vorher.wirft && g.phase === 'vorlauf' && g.schlag.vorlauf - g.zeit > vorher.vorlauf + 0.05;
      // Wie lange er noch offen steht — ein Mensch schlägt nur, wenn der Schlag vorher ankommt.
      const rest = !offen ? 0 : p.stecktEin && g.phase !== 'betaeubt' ? 9 : g.phase === 'erholung' ? g.schlag.erholung - g.zeit
        : g.phase === 'betaeubt' ? (g.betaeubtFuer ?? g.werte.betaeubt) - g.zeit : ergeben ? AUFGABE.frist - (g.aufgegeben ?? 0) : istLahm(g) ? 9 : (w.atem ?? 0);
      const restD = durch ? g.schlag.vorlauf - g.zeit : rest;
      // D189: Mit vollem Funken schlägt er schwer, sobald der Schlag ins Fenster passt (Flutstoss).
      // D189: Mit vollem Funken schwer — aber nur, wenn der schwere Schlag ins Fenster passt; sonst leicht
      // weiter (erste Fassung wartete auf ein grosses Fenster und schlug gar nicht mehr: Axt 100 → 27 %).
      const schwerPasst = (s.ladung ?? 0) >= 1 && passtSchwer(g, rand);
      let art: 'schwer' | 'leicht' = (g.phase === 'betaeubt' && !s.nachsatz && (!opt.passend || passtSchwer(g, rand))) || schwerPasst ? 'schwer' : 'leicht'; // D914: nach der Parade leicht nachsetzen
      // D407 `sanft`: Wer reinigen will, führt nicht den Schlag, der tötet — statt schwer leicht, statt
      // mitten in der Kette lieber den ersten (schwächsten) abwarten. Tötet auch der, bleibt nur er.
      let wartet = false;
      if (opt.sanft && will(g)) {
        if (art === 'schwer' && toetet('schwer', g)) art = 'leicht';
        if (toetet('leicht', g) && naechsterSchlag(s, 'leicht').kombo !== 0) wartet = true;
      }
      const naechster = naechsterSchlag(s, art).schlag;
      const reich = (naechster.reichweite + (opt.reichweite === 'schritt' && !(lauert && g.phase === 'bereit') ? naechster.schritt ?? 0 : 0)) * (ergeben ? 0.7 : 0.9); // D426: wer zurückweicht, ist beim Treffen weiter weg
      const weg = Math.max(0, rand - reich) / 4.5;
      // Ausdauer für eine Rolle bleibt übrig — wer sie verschlägt, steht beim nächsten Angriff blank
      // (D172: die Klinge verlor zu zweit, weil der Bot ihre Kette bis zur Neige schlug).
      // D426 `gnadenlos`: Steht nur noch, wer aufgab, braucht er keine Rolle mehr in Reserve.
      const reserve = s.ausdauer.wert - naechster.kosten >= s.werte.rolle.kosten
        || (!!opt.gnadenlos && lebend.every(k => k.aufgegeben !== undefined) && (naechster.kosten <= 0 || s.ausdauer.wert >= naechster.kosten));
      const reicht = reserve && (durch ? restD > naechster.vorlauf : rest > weg + naechster.vorlauf);
      // D174: In die freie Linie schlagen; müde trifft öfter die gedeckte.
      if (g.deckung) s.linie = z.r() < (p.name === 'müde' ? 0.3 : 0.05) ? g.deckung : andereLinie(g.deckung);
      // D376: Wer reinigen will, schlägt ein wundes Tier nicht weiter — er greift es im nächsten Fenster.
      const wund = !!w.marke && will(g) && g.leben <= w.marke.werte.wundAb * g.werte.lebenMax;
      // D407 `haltung`: Ein wundes Tier doch schlagen, wenn der Schlag es nicht tötet und die Haltung bricht —
      // dann liegt es betäubt, und der Griff hält den Rest der Betäubung obendrauf.
      const bricht = wund && !!opt.haltung && g.phase !== 'betaeubt' && !toetet(art, g)
        && g.haltung - naechster.haltungsschaden * (s.schadenFaktor ?? 1) <= 0;
      const schont = wund && !bricht;
      // D407 `nachsetzen: 'lauf'`: Der Hieb aus dem Stand kommt zu spät — rennen und den Laufangriff setzen.
      const lauf = WAFFEN[waffe].lauf;
      // Nur, wenn der Weg das Hindernis ist (`rand > reich`) — nicht als Ersatz für einen schweren Schlag, der nicht passt.
      const laufPasst = nachsetzen && offen && !reicht && rand > reich && !schont && !wartet && kannGehen && s.komboOffen <= 0
        && s.ausdauer.wert - lauf.kosten >= s.werte.rolle.kosten
        && !(opt.sanft && will(g) && lauf.schaden * (s.schadenFaktor ?? 1) >= g.leben - 1e-9)
        && rest > Math.max(0, rand - lauf.reichweite * 0.9) / renntempo + lauf.vorlauf;
      if (p.stecktEin) {
        if (rand > reich + 0.5) nahAb = Infinity; else if (rand <= reich && nahAb === Infinity) nahAb = t + Math.max(0.12, z.normal(p.reaktion, p.streuung)) + (p.verzug ?? 0);
        if (rand <= reich && t < nahAb) wartet = true;
      }
      if (t < gegenAb) wartet = true;
      if (schont || wartet) { /* warten, bis es sich verausgabt hat — dann greift der Zweig oben */ }
      else if ((offen || durch) && reicht && rand <= reich) hieb(false, art, naechster, g, rand, restD);
      else if (!kannGehen) { /* in der Erholung: nicht nachsetzen, sie läuft aus */ }
      // Nachsetzen, wenn er offen steht; sonst stehen und auf das Telegraf warten. (Zurückweichen
      // gab es in der ersten Fassung — der Gegner rückte nach, schlug nie, 90 s Patt.)
      else if (offen && reicht) { const v = 4.5 * SCHRITT; gehe(dx / d * v, dz / d * v); }
      else if (laufPasst) {
        s.rennt = true;
        if (rand <= lauf.reichweite * 0.9) hieb(true, art, naechster, g, rand, restD);
        else { const v = Math.min(renntempo * SCHRITT, rand - lauf.reichweite * 0.9 + 0.02); gehe(dx / d * v, dz / d * v); }
      }
    }
    const phaseVorher = s.phase;
    if (w.marke) {
      for (const e of w.marke.ereignisse) {
        if (e.art === 'begonnen') kanaele++; else if (e.art === 'getroffen') gebrochen++; else if (e.art === 'geloest') geloest++;
        if (e.art !== 'begonnen') opt.ereignis?.({ t, art: 'kanal', ziel: e.ziel, ende: e.art, reinigung: alle.find(k => k.id === e.ziel)?.reinigung ?? 0 });
      }
      w.marke.ereignisse.length = 0;
    }
    const lebenVorher = opt.ereignis ? alle.map(k => k.leben) : null;
    // Nur tatsächlich verbrauchte Eingaben zählen. Ein Treffer kann die neue Phase sofort beenden.
    const ausweichen = s.puffer?.art;
    const bereit = ausweichen === 'schritt' ? kannSchreiten(s) : ausweichen === 'rolle' && kannRollen(s);
    const ereignisse = simuliere(w, SCHRITT);
    if (bereit && !s.puffer) {
      if (ausweichen === 'schritt') schritte++;
      else rollen++;
    }
    for (const e of ereignisse) {
      if (lebenVorher && e.schaden > 0) {
        if (e.von === 's') { const i = alle.findIndex(k => k.id === e.auf);
          opt.ereignis!({ t, art: 'treffer', auf: e.auf, schlag: s.schlag.name ?? '', schaden: e.schaden, leben: lebenVorher[i], lebenMax: alle[i].werte.lebenMax, gebrochen: e.gebrochen, toedlich: e.toedlich });
        } else { const a = alle.find(k => k.id === e.von)!;
          opt.ereignis!({ t, art: 'einschlag', von: e.von, schlag: a.schlag.name ?? '', schaden: e.schaden, phase: phaseVorher, kette: a.schlag !== a.werte.schlag }); }
      }
      if (e.von === 's' && e.schaden > 0) treffer++;
      if (e.von === 's' && e.gebrochen) brueche++;
      if (e.auf === 's' && e.pariert && opt.nachParade) {
        const a = alle.find(k => k.id === e.von)!;
        if (opt.nachParade.offen) a.betaeubtFuer = opt.nachParade.offen;
        if (opt.nachParade.haltung) { a.haltung -= opt.nachParade.haltung; a.seitTreffer = 0; }
        if (a.haltung <= 0) { a.haltung = a.werte.haltungMax; a.betaeubtFuer = Math.max(a.betaeubtFuer ?? 0, a.werte.betaeubt); }
      }
      if (e.auf === 's' && e.pariert && p.merktParade) gegenAb = t + Math.max(0.12, z.normal(p.reaktion, p.streuung)) + (p.verzug ?? 0);
      if (e.auf === 's' && e.pariert) { paraden++; opt.ereignis?.({ t, art: 'parade', von: e.von, schlag: alle.find(k => k.id === e.von)?.schlag.name ?? '' }); }
      else if (e.auf === 's' && e.geblockt) blocks++;
      if (e.auf === 's' && e.schaden > 0 && beobachte) {
        const a = alle.find(k => k.id === e.von)!;
        beobachte({ von: a.werte === aufstellung[0] ? 'erster' : 'zweiter', phase: phaseVorher, schlag: s.schlag.name ?? '',
          rand: Math.hypot(a.x - s.x, a.z - s.z) });
      }
    }
    if (kleid) s.ausdauer = ausdauerSchritt(s.ausdauer, SCHRITT, 0, kleid.erholung);
    t += SCHRITT;
  }
  const raus: Ergebnis = { sieg: !alle.some(kaempft), zeit: t, erlitten: s.werte.lebenMax - s.leben, treffer, paraden, blocks, brueche, schritte, rollen };
  if (opt.aufgabe) {
    raus.aufgegeben = alle.filter(g => g.aufgegeben !== undefined).length;
    raus.verschont = alle.filter(g => g.ausgang === 'verschont').length;
  }
  if (w.flasche) {
    raus.getrunken = w.flasche.ereignisse.filter(e => e === 'getrunken').length;
    raus.gestoert = w.flasche.ereignisse.length - raus.getrunken;
  }
  if (w.marke) {
    for (const e of w.marke.ereignisse) {
      if (e.art === 'begonnen') kanaele++; else if (e.art === 'getroffen') gebrochen++; else if (e.art === 'geloest') geloest++;
      if (e.art !== 'begonnen') opt.ereignis?.({ t, art: 'kanal', ziel: e.ziel, ende: e.art, reinigung: alle.find(k => k.id === e.ziel)?.reinigung ?? 0 });
    }
    raus.gereinigt = alle.filter(g => g.ausgang === 'gereinigt').length;
    raus.getoetet = alle.filter(g => g.phase === 'gefallen' && !g.ausgang).length;
    raus.kanaele = kanaele; raus.gebrochen = gebrochen; raus.geloest = geloest;
  }
  return raus;
}

export interface Zeile { gegner: string; waffe: WaffenArt; profil: string; siege: number; zeit: number; erlitten: number; paraden: number; blocks: number; schritte: number; rollen: number }

export function messe(kaempfe = 200, opt?: BotOptionen): Zeile[] {
  const zeilen: Zeile[] = [];
  for (const [name, werte] of Object.entries(GEGNER)) for (const waffe of Object.keys(WAFFEN) as WaffenArt[]) {
    for (const p of PROFILE) {
      let siege = 0, zeit = 0, erlitten = 0, paraden = 0, blocks = 0, schritte = 0, rollen = 0;
      for (let i = 0; i < kaempfe; i++) {
        const e = kampf(werte, waffe, p, 1000 + i, undefined, 1, undefined, undefined, opt);
        if (e.sieg) { siege++; zeit += e.zeit; }
        erlitten += e.erlitten; paraden += e.paraden; blocks += e.blocks;
        schritte += e.schritte; rollen += e.rollen;
      }
      zeilen.push({ gegner: name, waffe, profil: p.name, siege: siege / kaempfe, zeit: siege ? zeit / siege : NaN, erlitten: erlitten / kaempfe,
        paraden: paraden / kaempfe, blocks: blocks / kaempfe, schritte: schritte / kaempfe, rollen: rollen / kaempfe });
    }
  }
  return zeilen;
}

if (process.argv[1]?.endsWith('kampfbot.ts')) {
  const argumente = process.argv.slice(2);
  const angabe = argumente.find(a => a.startsWith('--rollendauer='));
  const tempo = argumente.find(a => a.startsWith('--renntempo='));
  const renntempo = tempo ? Number(tempo.slice('--renntempo='.length).replace(',', '.')) : undefined;
  const schritt = argumente.includes('--schritt=1');
  const [anzahl, optionen = ''] = argumente.filter(a => a !== angabe && a !== tempo && a !== '--schritt=1' && a !== '--schritt=0');
  const n = Number(anzahl ?? 200);
  const rollendauer = spielregel(angabe ? Number(angabe.split('=')[1].replace(',', '.')) : undefined).rolle.dauer;
  // D1246: Gemessen wird wie im Spiel, mit Folgeansage, festen Körpern und 0,7 s nach der Parade; `parade45` ohne diese, `altbild` ganz ohne (`?zeichen=0&kampfbild=0`).
  // D407: `alt` misst mit dem Bot von D171 (geht nur, kein Laufangriff) — für den Vergleich davor/danach.
  const w = optionen.split(',');
  if (tempo && w.includes('alt')) throw new Error('Der Bot „alt“ rennt nicht.');
  const bild: BotOptionen = w.includes('altbild') ? {} : { folgeAnsage: true, feste: true, ...(w.includes('parade45') ? {} : { paradeOffen: GEGNERBILD.zeichen.paradeOffen }) };
  const opt: BotOptionen = w.includes('alt') ? BOT_D171
    : { ...bild, ...(w.includes('lauf') ? { nachsetzen: 'lauf' as const } : {}), ...(w.includes('abbruch') ? { abbruch: true } : {}),
        ...(w.includes('schritt') ? { reichweite: 'schritt' as const } : {}) };
  const sprint = tempo || opt.nachsetzen ? `, Nachsetzen mit ${renntempo ?? RENNEN} m/s` : '';
  console.log(`Kampfbot — ${n} Kämpfe je Zeile, Start 8 m, Rollendauer ${rollendauer} s${schritt ? ', mit Ausweichschritt' : ''}${sprint}${optionen ? `, Bot: ${optionen}` : ''}`);
  console.log('Gegner           Waffe   Profil       Siege   Zeit bis Sieg   Schaden erlitten   Schritte   Rollen je Kampf');
  for (const z of messe(n, { ...opt, rollendauer, schritt, renntempo })) {
    console.log(`${z.gegner.padEnd(16)} ${z.waffe.padEnd(7)} ${z.profil.padEnd(12)} ${(z.siege * 100).toFixed(0).padStart(4)} %`
      + `   ${Number.isNaN(z.zeit) ? '   –' : z.zeit.toFixed(1).padStart(5) + ' s'}        ${z.erlitten.toFixed(0).padStart(4)}`
      + `            ${z.schritte.toFixed(2).padStart(6)}   ${z.rollen.toFixed(2).padStart(6)}`);
  }
}
