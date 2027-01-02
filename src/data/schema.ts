/**
 * BRACHLAND — Inhaltsschemas
 *
 * Diese Datei ist der Drift-Schutz des Projekts: Jeder Spielinhalt muss hier
 * hindurch. Neue Inhalte passen ins Schema, oder das Schema wird bewusst
 * geändert — unbemerktes Abdriften ist damit ausgeschlossen.
 */
import { z } from 'zod';
import BEWEGUNG_ROH from '../../content/bewegung.json';
import FIGUREN_REGISTER from '../../public/figuren/register.json';

/** D1847. Bachgeröll und Auslauf der zwei mittleren Strahlen, Maße in m und Grad. */
const kornmass = z.tuple([z.number().positive(),z.number().positive()]).refine(([a,b]) => a < b);
const kiesbank = z.tuple([z.number(),z.number(),z.number(),z.number()]).refine(([x,z,a,b]) => x < a && z < b);
export const Wehrgeschiebe = z.object({
  relief: z.string().regex(/^[0-9a-f]{8192}$/),
  formen: z.array(z.string().regex(/^\d{2}$/)).length(6),
  birken: z.array(z.tuple([z.number(),z.number(),z.number().positive(),z.number()])).length(3),
  rundsteine: z.object({ zahl: z.number().int().min(1200).max(2000), breite:kornmass, grob:kornmass, grobzahl:z.number().int().positive(),
    fern:z.number().positive(), saat:z.number().int(), ufer:z.array(kiesbank).min(1) }),
  fern: z.number().positive(), scangroesse: kornmass, nachbarn: z.number().int().positive(),
  farn: z.array(z.tuple([z.number(),z.number(),z.number().min(.5).max(1.4)])),
  zahl: z.number().int().positive(), von: z.number().positive(), bis: z.number().positive(),
  potenz: z.number().gt(1), mulden: z.array(z.tuple([z.number(), z.number()])).length(2),
  boeschung: z.number().positive().max(25),
  mittel: kornmass, gruppe: kornmass, jeBlock: z.number().int().positive(), mittlere: z.number().int().positive(),
  baenke: z.array(kiesbank).min(1),
  sohle: z.object({ rand: kiesbank, nord: z.number(), anschluss: z.number(), film: kornmass }),
  kraut: z.array(z.tuple([z.number(),z.number(),z.number().min(.50).max(1.4)])),
  brombeeren: z.array(z.tuple([z.number(),z.number(),z.number().positive(),z.number()])),
  pestwurz: z.array(z.tuple([z.number(),z.number(),z.number().positive()])),
}).refine(p => p.bis > p.von);

/** Nur die abweichenden Stellen stehen neben dem Bestand. Objekte ergänzen,
 * Listen ersetzen, nummerierte Einträge ändern einzelne Stationen oder Zeilen.
 * Die fertige Fassung läuft durch dasselbe Schema wie die Vorgabe. */
export function questfassung(roh: unknown, an: boolean): unknown {
  if (!roh || typeof roh !== 'object' || !('questsprache' in roh)) return roh;
  const { questsprache, ...basis } = roh;
  return an ? ergaenzeText(basis, questsprache) : basis;
}

function ergaenzeText(basis: unknown, neu: unknown): unknown {
  if (!neu || typeof neu !== 'object' || Array.isArray(neu)) return neu;
  if (Array.isArray(basis)) {
    const liste = basis.slice();
    for (const [nr, wert] of Object.entries(neu)) {
      if (!/^\d+$/.test(nr) || +nr >= liste.length) throw Error('Fehlende Textstelle ' + nr);
      liste[+nr] = ergaenzeText(liste[+nr], wert);
    }
    return liste;
  }
  const alt: Record<string, unknown> = basis && typeof basis === 'object' ? { ...basis } : {};
  return { ...alt, ...Object.fromEntries(Object.entries(neu).map(([k, v]) => [k, ergaenzeText(alt[k], v)])) };
}

/** Auch Werkzeuge, die direkt JSON lesen, sehen ohne Schalter nur den Bestand. */
const grundfassung = (roh: unknown) => questfassung(roh, false);

// ---------------------------------------------------------------- Elemente

export const ELEMENTE = [
  'holz', 'stein', 'alt-tech', 'sporen', 'wasser', 'brand', 'frost', 'faeulnis',
] as const;
export const Element = z.enum(ELEMENTE);
export type Element = z.infer<typeof Element>;

/**
 * Effektivitätsmatrix als Zirkulant: Element i schlägt i+1 und i+2.
 * Nicht von Hand gepflegt, sondern erzeugt — dadurch strukturell garantiert
 * ausgewogen (jedes Element 2 Stärken, 2 Schwächen, 3 neutral).
 */
export function effektivitaet(angreifer: Element, verteidiger: Element): number {
  const n = ELEMENTE.length;
  const a = ELEMENTE.indexOf(angreifer);
  const d = ELEMENTE.indexOf(verteidiger);
  const schlaegt = (x: number, y: number) => (y - x + n) % n === 1 || (y - x + n) % n === 2;
  if (schlaegt(a, d)) return 2.0;
  if (schlaegt(d, a)) return 0.5;
  return 1.0;
}

/** Verteidigung multipliziert beide Typen: 2×2=4, 2×0.5=1, 0.5×0.5=0.25 */
export function schadensfaktor(angriff: Element, verteidigerTypen: Element[]): number {
  return verteidigerTypen.reduce((f, t) => f * effektivitaet(angriff, t), 1);
}

// ------------------------------------------------------------------- Moves

export const PowerBand = z.enum(['leicht', 'normal', 'schwer', 'utility']);

/** Kosten und Power je Band — zentral, damit Balancing an einer Stelle passiert. */
export const BAND = {
  leicht:  { power: 0.7, fokus: 1 },
  normal:  { power: 1.0, fokus: 2 },
  schwer:  { power: 1.5, fokus: 3 },
  utility: { power: 0.0, fokus: 2 },
} as const;

export const MoveEffekt = z.discriminatedUnion('art', [
  z.object({ art: z.literal('statuswert'), wert: z.enum(['ang','ver','ini']),
             stufen: z.number().int().min(-3).max(3), ziel: z.enum(['selbst','gegner']) }),
  // `proRunde` ist ein Anteil der maximalen KP (`battle.ts`), keine Punktzahl. Ohne Grenze standen
  // 5 und 6 im Bestand — 500 % pro Runde, ein Sofort-K.o. auch gegen den Regenten (D246).
  z.object({ art: z.literal('schaden_ueber_zeit'), proRunde: z.number().gt(0).max(0.25), runden: z.number().int() }),
  z.object({ art: z.literal('befall'), chance: z.number().min(0).max(1) }),
  z.object({ art: z.literal('wechselsperre'), runden: z.number().int() }),
  z.object({ art: z.literal('heilung'), anteil: z.number().min(0).max(1) }),
  z.object({ art: z.literal('reinigung') }),
  z.object({ art: z.literal('mehrfachtreffer'), treffer: z.number().int().min(2).max(5) }),
  /**
   * Genauigkeit — die echte Umsetzung, nicht mehr der Ersatz über `ang`.
   *
   * Ledger G-24: `blendlinse` („Der Gegner trifft schlechter") war als
   * `statuswert ang -2` umgesetzt, weil die Engine keinen Trefferwurf hatte.
   * Das ist nicht dasselbe: Weniger Angriff heißt gleichmäßig weniger Schaden,
   * weniger Genauigkeit heißt **gelegentlich gar keiner**. Der Unterschied ist
   * genau das, was eine Blendung ausmacht.
   */
  z.object({ art: z.literal('genauigkeit'), stufen: z.number().int().min(-3).max(3),
             ziel: z.enum(['selbst','gegner']) }),
]);
export type MoveEffekt = z.infer<typeof MoveEffekt>;

export const Move = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  name: z.string(),
  element: Element,
  band: PowerBand,
  effekte: z.array(MoveEffekt).default([]),
  beschreibung: z.string().max(200),
});
export type Move = z.infer<typeof Move>;

// --------------------------------------------------------------- Kreaturen

export const Ursprung = z.enum(['wildling', 'zuchtlinie', 'verwachsener']);
export type Ursprung = z.infer<typeof Ursprung>;

/**
 * Die vier Zustände der Creature Design Bible v1.1.
 *
 * `rueckgefuehrt` war bis hierher nicht im Enum — das Blatt kennt vier Zustände,
 * der Code kannte drei. Der vierte ist der einzige, der etwas **behält**: Eine
 * zurückgeführte Kreatur ist gereinigt (keine Zehrung, kein Befall-Bonus) und
 * trägt dafür eine **Narbe**, die dauerhaft wirkt.
 *
 * Reihenfolge ist der Verlauf: rein → befallen → verhärtet ist die Sackgasse,
 * rein → befallen → rückgeführt der Weg zurück.
 */
export const Zustand = z.enum(['rein', 'befallen', 'verhaertet', 'rueckgefuehrt']);

/**
 * Was eine Narbe tut — eine Wirkung je Herkunft.
 *
 * Das Blatt nennt „+15 % Krit-Chance", „+20 % Resistenz", „+30 % Verteidigung".
 * Beim Nachrechnen fiel auf, dass Resistenz und Verteidigung auf denselben
 * Engine-Wert (`ver`) gelaufen wären — drei Narben, mechanisch zwei Effekte.
 * Deshalb sind sie hier **verschieden definiert**:
 *
 * - `krit`       hebt die Volltrefferchance (Wildlinge: das Tier lernt zielen)
 * - `resistenz`  stumpft den **Elementnachteil** ab, nicht die Verteidigung
 *                (Zuchtlinien: das Protokoll kompensiert die Schwäche)
 * - `panzer`     hebt `ver` (Verwachsene: Infrastruktur als Rüstung)
 *
 * Damit sind es drei Effekte, die sich im Kampf unterschiedlich anfühlen — und
 * die Zahlen des Blattes bleiben, wie sie dort stehen.
 */
export const NarbenArt = z.enum(['krit', 'resistenz', 'panzer']);
export type NarbenArt = z.infer<typeof NarbenArt>;

export const NARBE: Record<z.infer<typeof Ursprung>, { art: NarbenArt; wert: number }> = {
  wildling:     { art: 'krit',      wert: 0.15 },
  zuchtlinie:   { art: 'resistenz', wert: 0.20 },
  verwachsener: { art: 'panzer',    wert: 0.30 },
};

export const Werte = z.object({
  kp:  z.number().int().min(1).max(400),
  ang: z.number().int().min(1).max(200),
  ver: z.number().int().min(1).max(200),
  ini: z.number().int().min(1).max(200),
});

export const Stufe = z.object({
  name: z.string(),
  werte: Werte,
  /** Signaturmove dieser Stufe. Stufe 1 hat keinen (dort greifen die Grundmoves). */
  signaturMove: z.string().optional(),
});

/** Spawn wird direkt aus OSM-Tags abgeleitet — die Pipeline setzt das automatisch. */
export const Spawn = z.object({
  osmTag: z.string().regex(/^[a-z_]+=[a-z_]+$/).optional(),
  minHoehe: z.number().optional(),
  maxHoehe: z.number().optional(),
  nurNachts: z.boolean().default(false),
  wetter: z.enum(['beliebig','frost','nebel','regen']).default('beliebig'),
  haeufigkeit: z.enum(['haeufig','gelegentlich','selten','fest']),
  /** Feste Positionen für Verwachsene und Uniques. */
  position: z.tuple([z.number(), z.number()]).optional(),
});

export const Kreatur = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  linie: z.string(),
  basis: z.string().describe('reales Tier'),
  merkmal: z.string().describe('genau EIN Biotech-Merkmal — Designregel'),
  elemente: z.array(Element).min(1).max(2),
  ursprung: Ursprung,
  basisRig: z.string().describe('Archetyp-Rig, z.B. quadruped'),
  /**
   * Widerristhöhe des Modells in Metern, wenn die Rig-Höhe nicht passt (D125).
   * Die Kette normt auf `RIG_HOEHE[basisRig]`; ein Biber mit `quadruped`
   * käme so auf 2,96 m Länge, ein Salamander mit `quadruped_small` auf 2,48 m —
   * lange, flache Tiere werden durch eine Rig-Höhe gross. Ohne Angabe gilt das Rig.
   */
  widerrist: z.number().min(0.1).max(2.5).optional(),
  zielTris: z.number().int().min(1000).max(10000).default(4000),
  spawn: Spawn,
  grundMoves: z.array(z.string()).length(2),
  stufen: z.array(Stufe).min(1).max(3),
  fangbar: z.boolean().default(true),
  beschreibung: z.string().max(400),
})
.refine(k => k.ursprung !== 'verwachsener' || k.elemente.length === 2,
  { message: 'Verwachsene sind immer doppeltypig (Tier + Infrastruktur)' })
.refine(k => k.ursprung !== 'verwachsener' || k.stufen.length === 1,
  { message: 'Verwachsene haben genau eine Stufe' })
.refine(k => k.ursprung !== 'verwachsener' || !k.fangbar,
  { message: 'Verwachsene sind nicht fangbar — nur besiegen oder heilen' })
.refine(k => k.stufen.slice(1).every(s => s.signaturMove),
  { message: 'Jede Stufe ab 2 braucht einen Signaturmove' })
.refine(k => {
    // Werte müssen je Stufe steigen
    for (let i = 1; i < k.stufen.length; i++) {
      const a = k.stufen[i-1].werte, b = k.stufen[i].werte;
      if (b.kp <= a.kp || b.ang <= a.ang) return false;
    }
    return true;
  }, { message: 'Werte müssen mit jeder Stufe steigen' });
export type Kreatur = z.infer<typeof Kreatur>;

// ------------------------------------------------------------- Fragmente

/**
 * Ein Fundstück in der Welt.
 *
 * Die Story-Bibel legt „Fragmente statt Cutscenes" fest: Die Geschichte liegt an
 * Orten, nicht in Dialogen. Deshalb hat ein Fragment eine Position und keinen
 * Sprecher — wer es findet, liest es; wer nicht sucht, geht daran vorbei.
 *
 * 400 Zeichen sind die Obergrenze und sie sind gemeint. Der Ton verträgt keine
 * Textwand, und ein Fundstück, das man im Stehen nicht zu Ende liest, ist keins.
 */
export const Fragment = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  region: z.string(),
  /** Fundort in der Welt (lat, lon). */
  ort: z.tuple([z.number(), z.number()]),
  /** Bei einem modellierten Fundstück ersetzt das Bauteil den Steinsetzer. Abstand in Spielmetern. */
  leseabstandAmBauwerk: z.number().positive().optional(),
  titel: z.string().max(60),
  text: z.string().max(400),
  /**
   * Woran es liegt — nur zur Einordnung beim Anlegen.
   *
   * `weiher` kam dazu, als der erste Fund **unter Wasser** lag. Er ist die einzige
   * Fundstelle, die eine Fähigkeit voraussetzt: Der Marker steht auf der Sohle des
   * größten Weihers (62 × 71 m, 2,40 m tief), rund 30 m vom Ufer. Der Auslöser
   * misst waagerecht 9 m — von jedem Ufer aus ist das unerreichbar, ohne zu
   * schwimmen. Damit hat Schwimmen zum ersten Mal einen Grund, der nicht
   * „ein Bach liegt im Weg" heißt.
   */
  fundstelle: z.enum(['ruine', 'bunker', 'steinbruch', 'grat', 'bach', 'hof', 'weiher']),
  /** D915: Was dort liegt und mitgenommen wird (`src/spiel/funde.ts`). */
  fund: z.object({ gegenstand: z.string().regex(/^[a-z0-9-]+$/), menge: z.number().int().min(1).max(4) }).strict().optional(),
});
export type Fragment = z.infer<typeof Fragment>;

/** D1620. Kurze Absätze auf der leeren Heftseite. Die Schrift kennt nur die eigenen Zeichen. */
const heftAbsatz = z.string().trim().min(1).regex(/^[a-zäöüß0-9 .,!?-]+$/i);
export const Heftnotizen = z.object({
  wetter: heftAbsatz,
  weg: heftAbsatz,
  pegel: heftAbsatz,
}).strict();

// ----------------------------------------------------------------- Orte

/**
 * Ein fester Ort in der Welt, an dem etwas passiert.
 *
 * Zwei Arten, ein Schema — weil beide dasselbe brauchen: eine Position, eine
 * sichtbare Marke, einen Auslöseradius und einen Knopf.
 *
 * `zuflucht` heilt das Team. Der Grund steht in G-35: Ohne Heilung außerhalb des
 * Kampfes war die **Niederlage** der zuverlässigste Weg zu vollen KP, weil sie
 * vollständig heilt. Gegenstände haben das entschärft, aber nicht behoben — wer
 * keinen Sud mehr hat, hat weiterhin nur die eine Wahl. Eine Zuflucht kostet
 * dafür den Weg dorthin, und das ist der Preis, den ein Rastplatz haben soll.
 *
 * `bewohner` gibt Aufträge. Kein Dialogbaum, keine Zeilen zum Durchklicken: Wer
 * anspricht, sieht, was offen ist und was fertig ist.
 *
 * Die Positionen stammen aus den OSM-Gebäuden der Region — freistehende Höfe,
 * Hütten und Kapellen. Die Welt liefert sie umsonst; sie mussten nur belegt werden.
 */
/**
 * D291 Fassaden-Steckbrief (Bauwelt D287): die echte Fassade eines story-relevanten Gebäudes nach Flos Foto. Die
 * Silhouette kommt aus LoD2 (D290), der Steckbrief ergänzt, was kein offener Datensatz hat: Fensterachsen, Laube,
 * Farben, Malerei. Zuordnung zum Gebäude über `ort` (liegt im Grundriss). Ohne Steckbrief setzt der Generator die
 * Fassade nach Bautyp.
 */
const Hex = z.string().regex(/^#[0-9a-f]{6}$/i);
/**
 * D352: Referenzmaße der Welt. Jede Zeile nennt eine reale Spanne mit Quelle; `tools/massstab.ts`
 * misst die gebaute Geometrie dagegen (`messung`). `belegt: false` heisst: Spanne ohne geprüfte
 * Quelle, das Tor warnt dann nur.
 */
export const MassReferenz = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  was: z.string().min(3),
  min: z.number().positive(),
  max: z.number().positive(),
  ziel: z.number().positive(),
  quelle: z.string().min(3),
  url: z.union([z.string().url(), z.literal('')]),
  /** `streu`: Eingabe für `tools/streukarten.py` (D361), im Tor nur aufgelistet. `boden` (D366): Bodenpflanzen-Karten
   *  (`tools/bodenkarten.py`), das Tor misst die aufgestellten Pflanzenhöhen aus `src/world/bodenpflanzen.ts`.
   *  `stamm` (D364): BHD aus `baeume.json`; `rinde` (D364): Kachelmass der Rinden-Scans (`RINDE_KACHEL`) gegen die Scangrösse. */
  messung: z.enum(['hausbewuchs', 'figur', 'bordstein', 'baum', 'streu', 'boden', 'stamm', 'rinde']),
  belegt: z.boolean(),
}).refine(r => r.min <= r.ziel && r.ziel <= r.max, 'ziel liegt nicht zwischen min und max');
export const Massstab = z.object({ referenzen: z.array(MassReferenz).min(1) });
export type MassReferenz = z.infer<typeof MassReferenz>;

/** D1721. Spielanteil des Hausblatts. Zuschnitt und Auflager prüft zusätzlich hausbau/pruefung.py. */
const hausMeter = z.number().positive().finite();
const wuchshoeheM = z.tuple([hausMeter, hausMeter]).refine(([von,bis]) => von < bis, 'Höhenbereich muss aufsteigen');
const hausTon = z.tuple([hausMeter,hausMeter,hausMeter]);
const anteilHaus = z.number().min(0).max(1);
const Hausform = z.object({
  rinne: z.object({ x:z.number().finite() }),
  oberflaechen: z.object({
    quelle:z.string().min(3), kalk:hausTon, bruch:hausTon, grau:hausTon, braun:hausTon,
    gruen:hausTon, frisch:hausTon, daube:hausTon,
    saettigung:z.object({bruch:anteilHaus,braun:anteilHaus,kalk:anteilHaus}).strict(),
    verteilung:z.object({
      sockelM:hausMeter,eckeM:hausMeter,rohrM:hausMeter,bankM:hausMeter,feldM:hausMeter,
      versatzM:z.tuple([hausMeter,hausMeter]),nord:anteilHaus,grund:anteilHaus,
      hebung:hausMeter,uebergang:hausMeter.max(1),reliefM:hausMeter,
    }).strict(),
  }).strict(),
  quelle: z.string().min(3), saat: z.number().int(), laenge: hausMeter, breite: hausMeter,
  geschoss: hausMeter, traufe: hausMeter, ueberstand: hausMeter, neigung: hausMeter.lt(90),
  putz: z.object({
    oberputz: hausMeter.min(.003).max(.008), unterputz: hausMeter.min(.015).max(.030),
    welle: hausMeter.min(.01).max(.03), raster: hausMeter, quelle: z.string().min(3),
    bruchrasterM: hausMeter.min(.02).max(.04), fugeM: hausMeter.min(.010).max(.025),
    schaeden: z.array(z.object({
      seite: z.enum(['sued','west','nord','ost']), ortM: z.tuple([z.number().nonnegative(),hausMeter]),
      massM: z.tuple([hausMeter,hausMeter]), staerke: hausMeter.max(1), ursache: z.string().min(3),
    }).strict()),
  }).strict(),
  stein: z.object({ tiefe: hausMeter, hoehe: hausMeter }),
  raster: z.array(hausMeter).nonempty(),
  tuer: z.object({ x: hausMeter, breite: hausMeter, tritt: hausMeter, schwelle: hausMeter }),
  fenster: z.object({ breite: hausMeter, hoehe: hausMeter, oben: hausMeter, bruestung: hausMeter,
    ruecksprung: hausMeter, tiefe: hausMeter }),
  dach: z.object({ pfette: hausMeter }),
  mauer: hausMeter, holz: z.object({ block: hausMeter }),
  laube: z.object({ tiefe: hausMeter, balken: hausMeter, feld: hausMeter, diele: hausMeter, bruestung: hausMeter }),
  vorplatz: z.object({ efeu: z.object({ wurzeln: z.array(hausMeter).nonempty(), trieb: hausMeter, blatt: hausMeter }) }),
  spiel: z.object({
    runde: z.literal(2).optional(),
    laubenholz: z.object({
      fugeM: hausMeter, stichM: hausMeter, fehlstellen: z.array(z.number().int().nonnegative()),
    }).strict(),
    hang: z.object({ gefaelle: hausMeter.max(1), wegGrenze: hausMeter.max(1) }).strict(),
    name: z.string().regex(/^[a-z0-9][a-z0-9-]*$/), region: z.string().min(1),
    gebaeude: z.number().int().nonnegative(), ort: z.string().min(1), quelle: z.string().min(3),
    fundamentM: hausMeter, auslaufM: hausMeter,
    stufenM: z.tuple([hausMeter, hausMeter, hausMeter, hausMeter])
      .refine(a => a.every((t,i) => !i || t > a[i-1]), 'Übergänge müssen aufsteigen'),
    umfeld: z.object({
      radiusM: hausMeter, pfadM: hausMeter, horste: z.number().int().positive(),
      stauden: z.number().int().nonnegative(), wein: z.array(hausMeter),
      wuchshoeheM: z.object({ aussen: wuchshoeheM, sockel: wuchshoeheM, staude: wuchshoeheM, farn: wuchshoeheM }).strict(),
    }).strict(),
    saum: z.object({ gras: z.number().int().nonnegative(), farn: z.number().int().nonnegative(),
      breiteM: hausMeter, abstandM: hausMeter }).strict(),
  }).strict(),
});
export { Reihengarten } from './reihengarten.js';
const pflanzfeld = z.tuple([z.number(),z.number(),z.number(),z.number()]).refine(([a,b,c,d])=>a<b && c<d);
export const Hausvorlage = z.object({
  rand:z.object({moder:hausTon,wurzel:hausTon,stein:hausTon,wiese:hausTon,gruen:hausTon,weiss:hausTon,
    rauheitHolzStein:anteilHaus,rauheitFarn:anteilHaus,steinM:hausMeter}).strict(),
  /** `lichtung`: Hier steht in der Blender-Szene kein Baum. Fremde Kronen verschatten sonst die Fassade. */
  grenzen:z.object({wald:pflanzfeld,lichtung:pflanzfeld.optional(),gruen:pflanzfeld,wiese:pflanzfeld}).strict(),
  efeu:z.object({farbe:hausTon,rauheit:anteilHaus,durchlicht:anteilHaus,karte:z.string().regex(/^[a-z0-9-]+$/)}).strict(),
}).strict();
/** D1765. Umfeld eines Hauses, dessen Efeu und Vorplatz aus dem Hausblatt kommen. `wiese` ersetzt den Grasteppich
 * im Feld (links, rechts, hinten, vorn in Hausmetern) durch Halme aus dem Seed und den Boden der Blender-Szene. */
const Hauswiese = z.object({
  feldM:z.tuple([z.number(),z.number(),z.number(),z.number()]).refine(([l,r,h,v])=>l<r && h<v),
  /** Auf dieser Breite löst sich der alte Grasteppich am Feldrand auf. */
  randM:hausMeter,
  saat:z.number().int(), halme:z.number().int().positive(), ton:hausTon,
  /** Kleinster und größter Wuchs je Fleck gegenüber der Blender-Szene. Dort ist der Hof eben und wird flach gesehen, im Spiel
   * fällt der Hang ab und man blickt von oben zwischen die Halme. */
  wuchs:z.tuple([z.number().positive(),z.number().positive()]).refine(([a,b])=>a<=b),
  /** Lage der Blender-Fahrspur (v + Neigung mal u) und halbe Breite. Im Spiel liegt der echte Weg woanders, hier wächst Wiese. */
  spur:z.object({v:z.number(),neigung:z.number(),breiteM:hausMeter}).strict().optional(),
  /** Von der Hauswand bis zur Mitte des Wegs, dort endet der Trampelpfad. */
  pfadEndeM:hausMeter,
  /** Kiesstreifen unter der Traufe. */
  kiesM:hausMeter,
  /** Mittlere Bodenfarben, Scan mal Ton, linear. `unterGras`: Anteil von Himmel und Sonne, der durch die Halme bis zum Boden kommt. */
  boden:z.object({gras:hausTon,laub:hausTon,kies:hausTon,
    /** Festgetretene, feuchte Erde des Trampelpfads und seine Muldentiefe. Die Mulde ist nur Licht, die Laufhöhe bleibt. */
    erde:hausTon,muldeM:hausMeter,
    unterGras:z.tuple([z.number().min(0).max(1),z.number().min(0).max(1)])}).strict(),
}).strict();
export type Hauswiese = z.infer<typeof Hauswiese>;
export const Hausrand = Hausvorlage.omit({efeu:true}).extend({
  grenzen:Hausvorlage.shape.grenzen.omit({wiese:true}).strict(), wiese:Hauswiese.optional(),
  /** D1784: Fernstufe eines Vorlagenhauses, ein Netz mit den mittleren Farben statt aller Bauteile. */
  ferne:z.object({quelle:z.string().min(3),abM:z.number().min(200),wand:hausTon,holz:hausTon,dach:hausTon,stein:hausTon,glas:hausTon}).strict().optional(),
}).strict();
export type Hausrand = z.infer<typeof Hausrand>;
export type Hausvorlage = z.infer<typeof Hausvorlage>;
export const Vorlagerand = z.object({
  orte:z.record(z.string(),z.array(z.tuple([z.number(),z.number(),z.number(),z.number(),hausMeter]))),
  platten:z.array(z.array(z.tuple([z.number(),z.number(),z.number()])).length(64)).refine(p=>p.length===12 || !p.length,'Zwölf Trittplatten oder keine'),
  horste:z.array(z.tuple([z.number(),z.number(),z.number()])).refine(h=>h.length===13 || !h.length,'Dreizehn Horste oder keine'),
  /** D1730: Himmelsöffnung im Bestand auf einem Raster in Hausmetern, Reihenfolge Höhe, v, u. */
  himmel:z.object({quelle:z.string().min(3),von:z.tuple([z.number(),z.number()]),schrittM:hausMeter,
    spalten:z.number().int().min(2),zeilen:z.number().int().min(2),
    hoehenM:z.array(hausMeter).min(2).refine(a=>a.every((h,i)=>!i||h>a[i-1])),
    prozent:z.array(z.number().int().min(0).max(100))}).strict()
    .refine(h=>h.prozent.length===h.spalten*h.zeilen*h.hoehenM.length,'Himmelsraster unvollständig'),
}).strict();
const bruchpunkte = z.array(z.tuple([hausMeter,hausMeter])).min(3);
export const Reihenlicht = z.object({
  quelle:z.string().min(3), ruecksprungM:hausMeter.min(.14),
  kalk:z.tuple([z.literal(.35),z.literal(.55)]),
  holz:z.tuple([z.literal(.08),z.literal(.20)]),
  bruchPx:z.object({
    quelle:z.string().min(1), rahmen:z.tuple([hausMeter,hausMeter,hausMeter,hausMeter])
      .refine(([l,r,u,o])=>l<r && o<u), aussen:bruchpunkte, kern:bruchpunkte,
  }).strict(),
  kalkMittel:hausTon, scanMittel:hausTon,
  efeu:z.tuple([z.literal(.05),z.literal(.12)]),
  blattM:z.tuple([z.literal(.05),z.literal(.09)]),
  kartenM:z.array(z.tuple([hausMeter,hausMeter,z.number().int().min(0).max(3)])).nonempty(),
  ecktriebM:z.array(z.tuple([hausMeter,hausMeter])).min(2),
  alt:hausTon, jung:hausTon,
}).strict().refine(b=>{
  const y=([r,g,bl]:number[])=>.2126*r+.7152*g+.0722*bl;
  return b.efeu[0]<=y(b.alt) && y(b.alt)<y(b.jung) && y(b.jung)<=b.efeu[1];
},'Blattalbedo außerhalb der Vorgabe').refine(b=>{
  const [r,g,bl]=b.kalkMittel, y=.2126*r+.7152*g+.0722*bl;
  return b.kalk[0]<=y && y<=b.kalk[1];
},'Kalkmittel außerhalb der Vorgabe');
export type Reihenlicht = z.infer<typeof Reihenlicht>;
export const Reihenblatt = Hausform.extend({
  tuer:Hausform.shape.tuer.extend({hoehe:hausMeter}),
  raum:z.object({tiefeM:hausMeter}),
  reihenbau:z.literal(true).optional(), reihenlicht:Reihenlicht.optional(),
  laube:Hausform.shape.laube.extend({tiefe:z.literal(0)}),
  spiel:Hausform.shape.spiel.extend({hang:Hausform.shape.spiel.shape.hang.extend({gefaelle:z.literal(0)})}),
}).refine(b=>!b.reihenbau || (b.reihenlicht?.ruecksprungM===b.fenster.ruecksprung &&
  b.fenster.ruecksprung-b.putz.welle>=.14),'Laibung zu flach').refine(b=>b.raster.includes(b.tuer.x) && b.raster.every(x=>x<b.laenge));
export type Reihenblatt = z.infer<typeof Reihenblatt>;
export const Hausblatt = Hausform.refine(b => b.putz.schaeden.every(({seite,ortM:[x,z]}) =>
  x <= (seite==='sued'||seite==='nord' ? b.laenge : b.breite-2*b.mauer) && z<=b.geschoss),
  'Schadensmitte außerhalb der Wand').refine(b => b.raster.includes(b.tuer.x) && b.raster.every(x => x < b.laenge), 'Tür oder Fenster außerhalb der Wandachsen');
export type Hausblatt = z.infer<typeof Hausblatt>;

/** D1720/D1721. Reine Blender-Zuschnitte ohne Spielort, niemals Ersatz für ein Hausblatt. */
const hausIndex = z.number().int().nonnegative();
const hausAchsen = z.array(hausMeter).min(1).refine(xs => xs.every((x,i) => !i || x > xs[i-1]));
const glasAchsen = z.array(hausIndex).refine(xs => new Set(xs).size === xs.length);
const glasGeschosse = z.tuple([glasAchsen,glasAchsen]);
const hausPunkt = z.tuple([z.number().finite(),z.number().finite(),z.number().finite()]);
const hausBlick = z.tuple([hausPunkt,hausPunkt,hausMeter]).refine(([ort,ziel]) =>
  ort.some((x,i) => x !== ziel[i]), 'Kamera steht im Ziel');
const ranken = z.array(z.array(z.tuple([hausMeter,z.number().finite().nonnegative()])).min(2)).min(1);
const besatz = z.array(z.string().regex(/^[-srbk]+$/)).min(1);
const efeugruppen = z.object({
  triebeM: besatz, rohrM: besatz,
  kreuzungenM: z.array(z.tuple([hausMeter,hausMeter,hausMeter])),
  faecherM: z.array(hausPunkt).min(1),
}).strict();
const putzfeld = z.object({
  rahmenM: z.tuple([hausMeter,hausMeter,hausMeter,hausMeter]).refine(([l,r,u,o]) => l < r && u < o),
  kontur: z.array(z.tuple([anteilHaus,anteilHaus])).length(16),
}).strict();
const laubpunkt = z.tuple([z.number().int().min(233).max(374), z.number().int().min(133).max(293)]);
export const Laubgruppen1018 = z.object({
  quelle: z.string().min(3),
  gruppenPx: z.array(z.tuple([laubpunkt,laubpunkt])).nonempty(),
}).strict();

export const Laubinseln1018 = z.object({
  quelle: z.string().min(3),
  randPx: z.array(laubpunkt).min(3),
  lueckePx: z.array(laubpunkt).min(3),
}).strict();

export const Reihenende = z.object({
  quelle: z.string().min(3), gebaeude: hausIndex, nachbar: hausIndex, teilesatz: z.literal('foersterhaus.json'),
  achsen: z.object({ eingang: hausAchsen, obenEingang: hausAchsen, giebel: hausAchsen, rueckseite: hausAchsen }).strict(),
  raum: z.object({ quelle:z.string().min(3), tiefeM:hausMeter, durchgangM:hausMeter,
    staerkeM:hausMeter, winkelGrad:z.number().min(5).max(85) }).strict(),
  dachbruch: z.object({ quelle:z.string().min(3), fallrohrM:hausMeter,
    reihen:z.array(z.string().regex(/^[.mxh]{19}$/)).length(16) }).strict(),
  /** Steildach nach dem Zielbild (`tools/hausbau/reihendach.py`), ersetzt das flache Dach in der Szene. */
  steildach: z.object({ quelle:z.string().min(3), neigungGrad:z.number().min(20).max(50), traufeM:hausMeter, giebelM:hausMeter, brandwandM:hausMeter,
    kamin:z.object({ ort:z.tuple([z.number(),z.number()]), breite:hausMeter, ueberFirst:hausMeter.min(.4) }).strict(),
    module:z.object({ mass:z.tuple([hausMeter,hausMeter]), abstand:hausMeter, felder:z.array(z.tuple([z.number(),z.number(),z.number().min(-10).max(10)])) }).strict(),
    ranken:z.array(z.tuple([z.number(),z.number(),z.number(),hausMeter])), firstLuecken:z.array(z.number().int().nonnegative()),
    reihen:z.array(z.string().regex(/^[.mxh]{22}$/)).length(20) }).strict().optional(),
  verglasung: z.object({ quelle: z.string().min(3), sued: glasGeschosse, ost: glasGeschosse, nord: glasGeschosse,
    aufhellung: hausMeter }).strict(),
  saum: z.object({ quelle: z.string().min(3), horste: z.array(hausPunkt).min(2),
    staengel: z.array(z.tuple([hausMeter,z.number().finite(),z.number().finite()])).length(4) }).strict(),
  efeu: z.object({ quelle: z.string().min(3),
    triebeM: ranken, rohrM: ranken, ueberhangM: z.array(hausPunkt).min(1),
    gruppen: efeugruppen.optional(),
    aussenlaub: z.object({
      laengeM: z.number().min(.04).max(.12), breiteM: z.number().min(.04).max(.07),
      polsterM: z.array(z.tuple([hausMeter,hausMeter])).min(1).optional(),
      wechselM: z.array(z.tuple([hausMeter,hausMeter,hausMeter,hausMeter])).min(1).optional(),
      zweigeM: z.array(z.tuple([hausMeter,hausMeter,hausMeter,hausMeter,hausMeter.max(.30)])).min(1),
    }).strict().optional(),
  }).strict().refine(v => (['triebeM','rohrM'] as const).every(art => {
    const reihen = v.gruppen?.[art];
    return !reihen || (reihen.length === v[art].length &&
      reihen.every((reihe,i) => reihe.length === v[art][i].length-1));
  }), 'Ein Blattbesatz pro Triebabschnitt erforderlich'),
  giebelbruch: putzfeld.extend({ quelle:z.string().min(3) }),
  bruch: putzfeld.extend({
    abplatzungenM: z.array(hausTon).min(1),
  }).strict(),
  kameras: z.object({ ganz: hausBlick, nah: hausBlick }).strict(),
}).strict().refine(b => b.gebaeude !== b.nachbar, 'Brandwand braucht ein Nachbarhaus')
  .refine(({achsen:a,verglasung:v}) => a.eingang.length >= 2 && !v.sued[0].includes(1)
    && v.sued[0].every(i => i < a.eingang.length) && v.sued[1].every(i => i < a.obenEingang.length)
    && v.ost.every(xs => xs.every(i => i < a.giebel.length))
    && v.nord.every(xs => xs.every(i => i < a.rueckseite.length)), 'Glasachse liegt auf der Tür oder fehlt');
export type Reihenende = z.infer<typeof Reihenende>;


/**
 * D360: Hof-Baukasten für den Inntaler Einfirsthof (`content/hofbaukasten.json`, gelesen von
 * `tools/hofbaukasten.py`). Jede Zahl trägt ihre Quelle; was die Bauwelt-Notiz nicht nennt, ist
 * `annahme: true`. Die Schlüssel sind fest, weil das Blender-Werkzeug sie ohne Rückfall liest.
 */
export const HOF_MASSE = [
  'wohnteilbreite', 'gesamtlaenge', 'wohnteilanteil', 'geschosse', 'geschosshoehe_eg', 'geschosshoehe_og',
  'kniestock', 'sockelhoehe', 'mauerstaerke_eg', 'dachneigung', 'ueberstand_traufe', 'ueberstand_giebel',
  'dachdicke', 'laubentiefe', 'bruestungshoehe', 'hochlaube_anteil', 'balken_hoehe', 'balken_staerke',
  'vorkopf', 'brettbreite', 'brettstaerke', 'fenster_breite', 'fenster_hoehe', 'fenster_bruestung',
  'fensterachse', 'tuer_breite', 'tuer_hoehe', 'tennentor_breite', 'tennentor_hoehe', 'pfette_querschnitt',
  'sparrenabstand', 'sparren_hoehe',
] as const;
export const HOF_FARBEN = [
  'putz', 'stein', 'holz_sonne', 'holz_grau', 'ziegel_rot', 'ziegel_anthrazit', 'schindel', 'blech', 'rost', 'laeden',
] as const;
export const HOF_VERFALL = [
  'laeden_fehlen', 'laeden_schief', 'laubenbretter_fehlen', 'laube_abgestuerzt', 'dach_fehlstelle', 'dach_flicken',
  'fenster_verbrettert', 'fenster_licht', 'vergrauung', 'moos',
] as const;
const Herkunft = { quelle: z.string().min(3), annahme: z.boolean() };
export const HofMass = z.object({
  was: z.string().min(3),
  einheit: z.enum(['m', 'grad', 'anteil', 'anzahl']),
  min: z.number().nonnegative(),
  max: z.number().nonnegative(),
  ziel: z.number().nonnegative(),
  ...Herkunft,
}).strict().refine(m => m.min <= m.ziel && m.ziel <= m.max, 'ziel liegt nicht zwischen min und max');
const HofWert = z.object({ wert: z.number().nonnegative(), ...Herkunft }).strict();
export const Hofbaukasten = z.object({
  typ: z.literal('einfirsthof'),
  hinweis: z.string(),
  masse: z.object(Object.fromEntries(HOF_MASSE.map(k => [k, HofMass])) as Record<(typeof HOF_MASSE)[number], typeof HofMass>).strict(),
  farben: z.object(Object.fromEntries(HOF_FARBEN.map(k => [k, z.object({ hex: Hex, ...Herkunft }).strict()])) as
    Record<(typeof HOF_FARBEN)[number], z.ZodObject<{ hex: typeof Hex; quelle: z.ZodString; annahme: z.ZodBoolean }, 'strict'>>).strict(),
  verfall: z.array(z.object({
    stufe: z.number().int().min(0).max(3),
    bild: z.string().min(3),
    ...Object.fromEntries(HOF_VERFALL.map(k => [k, HofWert])) as Record<(typeof HOF_VERFALL)[number], typeof HofWert>,
  }).strict()).length(4)
    .refine(v => v.every((s, i) => s.stufe === i), 'verfall muss die Stufen 0, 1, 2, 3 in dieser Reihenfolge enthalten'),
}).strict();
export type Hofbaukasten = z.infer<typeof Hofbaukasten>;

/**
 * D363: Gebäude, die das Spiel durch ein Modell aus dem Hof-Baukasten (`tools/hofbaukasten.py`, D360) ersetzt.
 * `gebaeude` ist der Index in `welt.gebaeude` der Region; das Modell liegt unter `public/bauten/<modell>.glb`.
 */
export const Hofbau = z.object({
  region: z.string(),
  gebaeude: z.number().int().nonnegative(),
  /** Erste OSM-Ecke des Grundrisses (lat, lon): erkennt das Haus auch ohne Regionsnamen. */
  osmEcke: z.tuple([z.number(), z.number()]),
  modell: z.string().regex(/^[a-z0-9-]+$/),
  firstrichtungGrad: z.number().min(-180).max(180).optional(),
  querSpiegeln: z.boolean().optional(),
  // Gestaltete Bäume aus der Ortsvorlage, in lokalen Blender-Metern.
  zielbaeume: z.array(z.object({
    ort: z.tuple([z.number(), z.number()]), hoehe: z.number().positive(), drehung: z.number().optional(),
    wuchs: z.enum(['gebuesch', 'jungfichte']).optional(),
  })).optional(),
  trittwege: z.array(z.array(z.tuple([z.number(), z.number()])).min(2)).optional(),
  efeuecke: z.object({
    halbeBreite: z.number().positive(), laubentiefe: z.number().positive(), laubenboden: z.number().positive(),
    bruestung: z.number().positive(), traufe: z.number().positive(),
  }).optional(),
  saat: z.number().int(),
  stufe: z.number().int().min(0).max(3),
  grund: z.string().min(10),
});
export const Hofbauten = z.object({ hofbauten: z.array(Hofbau) });
export type Hofbau = z.infer<typeof Hofbau>;

/** D1621. Längen in m, Anteile im geschlossenen Einheitsintervall. */
const anteilDorf = z.number().min(0).max(1);
const massDorf = z.number().positive();
const spanneDorf = z.tuple([massDorf, massDorf]).refine(([a,b]) => a <= b);
const epocheDorf = z.object({
  putz: Hex, rahmen: Hex, pfanne: Hex, fenster: massDorf.max(2), sockel: massDorf.max(.9),
  balkon: anteilDorf, solar: anteilDorf, schuessel: anteilDorf,
}).strict();
const fotoname = z.string().regex(/^[a-z0-9_]+$/);
const dorfBlende = z.tuple([massDorf.int().min(5), massDorf.int().max(82)]).refine(([a,b]) => a < b);
export const Dorfheute = z.object({
  tempo: z.object({ quelle: z.string().min(1), feinteileM: dorfBlende, ranklaubM: dorfBlende }).strict(),
  muster: z.object({
    haus: z.literal(1684), block: z.literal(1709), wrack: z.tuple([z.number(),z.number()]),
    pfuetze: z.tuple([z.number(),z.number()]), strassen: z.tuple([z.number().int(),z.number().int()]),
    birke: z.tuple([z.number(),z.number()]),
    kombiLaengeM: z.literal(4.5),
    altputz: z.object({ haeuser: z.array(z.number().int().nonnegative()).nonempty(), ton: Hex }).strict(),
    torwand: z.object({
      kante: z.literal(2), torBreiteM: massDorf.max(3.1), torHoeheM: massDorf.max(3),
      absenkungM: massDorf.max(.10), durchlassM: massDorf.max(1.7), lamellen: z.union([z.literal(4),z.literal(5)]),
      fensterBreiteM: massDorf.max(1.4), fensterHoeheM: massDorf.max(1.8), bankM: massDorf,
      fensterAchseM: massDorf, brettAchseM: massDorf, brettBreiteM: massDorf.max(1.4), brettHoeheM: massDorf.max(1.8), anschlagM: massDorf.max(.15), ueberstandM: massDorf.min(.08).max(.12),
      fassDurchmesserM: z.literal(.58), fassHoeheM: z.literal(.88), werkbankM: z.literal(.88),
    }).strict(),
    putzaufbau: z.object({
      oberM: massDorf.max(.01), unterM: massDorf.max(.02), anstrichM: massDorf.max(.001),
      hubM: spanneDorf, rissM: spanneDorf, ziegelRasterM: z.tuple([massDorf,massDorf]),
      fugeM: massDorf.max(.02), restanteil: anteilDorf,
    }).strict().refine(p=>p.hubM[0]>=.003 && p.hubM[1]<=.015 && p.rissM[0]>=.001 && p.rissM[1]<=.008
      && p.anstrichM<p.oberM && p.ziegelRasterM.every(m=>m>p.fugeM)),
    himmelsanteil: massDorf.max(2),
    detailM: z.tuple([massDorf.min(9).max(15),massDorf.min(16).max(25)]),
    beetM: z.tuple([massDorf.min(2.4).max(2.7),massDorf.min(1).max(1.2)]),
    blocksaum: z.object({
      mitte: z.tuple([z.number(),z.number()]), radienM: z.tuple([massDorf.max(35),massDorf.max(20)]),
      winkelGrad: z.number().min(-180).max(180), horstabstandM: massDorf.min(.45),
      nesselBisM: massDorf.max(6), halmM: spanneDorf,
    }).strict(),
    strassenRadiusM: massDorf.max(30), nahM: massDorf.min(25), saat: z.number().int(),
    wiese: z.object({
      mitte: z.tuple([z.number(),z.number()]), radienM: z.tuple([massDorf,massDorf]),
      halmM: z.tuple([massDorf,massDorf]).refine(([ab,bis])=>ab<bis),
      kurzhalmM: spanneDorf.refine(([ab,bis]) => ab >= .06 && bis <= .24),
      wuchsweitenM: z.tuple([massDorf,massDorf,massDorf]).refine(([a,b,c])=>.5<=a && a<b && b<c && c<=3),
      blattbreiteM: massDorf.min(.003).max(.01),
      kleeblueteM: spanneDorf.refine(([ab,bis]) => ab >= .01 && bis <= .02),
      rasen: z.object({
        rasterM: massDorf.min(.35).max(.42),
        halme: z.tuple([z.number().int().min(50).max(140),z.number().int().min(15).max(48),z.number().int().min(3).max(14)]),
        breite: z.tuple([z.literal(1),massDorf,massDorf]).refine(([a,b,c])=>a<b && b<c),
        wechselM: z.tuple([spanneDorf,spanneDorf,spanneDorf]).refine(([a,b,c])=>a[0]<a[1] && a[1]<=b[0] && b[0]<b[1] && b[1]<=c[0] && c[0]<c[1] && c[1]<=40),
        wechselTempoM: z.tuple([spanneDorf,spanneDorf,spanneDorf]).refine(([a,b,c])=>
          a[0]>=6 && a[0]<a[1] && a[1]<=b[0] && b[0]<b[1] && b[1]+.5<=c[0] && c[0]<c[1] && c[1]<=40),
        rosettenJeM2: massDorf.max(.5),
      }).strict(),
      scan: z.object({
        mass: z.tuple([z.literal(.7),z.literal(1.3)]),
        horstM: spanneDorf, krautM: spanneDorf,
        wechselM: spanneDorf, auslaufM: spanneDorf,
      }).strict().refine(s => s.wechselM[0] < s.wechselM[1] && s.wechselM[1] <= s.auslaufM[0] && s.auslaufM[0] < s.auslaufM[1] && s.auslaufM[1]<=14),
      doldeM: spanneDorf.refine(([ab,bis]) => ab >= .06 && bis <= .10),
      anteile: z.tuple([anteilDorf,anteilDorf,anteilDorf]).refine(([g,k,h])=>Math.abs(g+k+h-1)<1e-6),
      narbenrasterM: massDorf.min(.20), saumbreiteM: massDorf.min(1).max(2),
      torweg: z.array(z.tuple([z.number(),z.number()])).min(2),
    }).strict(),
    leuchte: z.object({ hoeheM: massDorf.min(1.25).max(2.45), staerkeCd: massDorf, reichweiteM: massDorf }).strict(),
    verdeckung: z.object({ putz: anteilDorf, unterputz: anteilDorf, beton: anteilDorf,
      pfanne: anteilDorf, blech: anteilDorf, tor: anteilDorf }).strict(),
    fotos: z.object({ putz: fotoname, unterputz: fotoname, beton: fotoname,
      pfanne: fotoname, blech: fotoname, tor: fotoname }).strict(),
  }).strict(),
  quelle: z.string().min(1),
  strasse: z.object({ radiusM: massDorf, fahrspurAnteil: anteilDorf, fugenbreiteM: massDorf }).strict(),
  typwahl: z.object({
    hof: anteilDorf, hofNeigungGrad: massDorf.max(90), blockAbM: massDorf, flachSiebziger: anteilDorf,
    blockSiebziger: anteilDorf, steilAbGrad: massDorf.max(90), steilUnterM2: massDorf, steilNachkrieg: anteilDorf,
    nachkriegBis: anteilDorf, siebzigerBis: anteilDorf,
  }).strict().refine(w => w.nachkriegBis < w.siebzigerBis && w.hofNeigungGrad < w.steilAbGrad),
  dachfein: z.object({
    quelle: z.string().min(1), haeuser: z.array(z.number().int().nonnegative()).nonempty(),
    spalten: z.number().int().positive(), reihen: z.number().int().positive(),
    profilM: z.array(z.tuple([anteilDorf,massDorf])).length(5),
    naseM: massDorf, versatzM: massDorf, ton: z.array(Hex).length(5), moos: Hex,
    streulicht: z.tuple([massDorf,massDorf,massDorf]),
    streuung: anteilDorf, auslaufM: spanneDorf.refine(([nah,fern])=>nah<fern),
    altton: Hex, bewuchs: z.array(z.string().regex(/^[.+#]{32}$/)).length(10),
    wirtskamin: z.tuple([z.number(),z.number(),massDorf,massDorf]),
    moosrand: Hex, mooslicht: z.tuple([massDorf,massDorf,massDorf]),
    randlicht: z.tuple([massDorf,massDorf,massDorf]),
  }).strict(),
  pfanne: z.object({ breiteM: massDorf.min(.2), schrittM: massDorf.min(.25), uebergriffM: massDorf.max(.10) }).strict(),
  materiallager: z.object({ zugangAbM: massDorf, einzugM: massDorf, abstandM: massDorf }).strict(),
  wohnblock: z.object({ flaecheAbM2: massDorf, abstandAbM: massDorf, wandAbM: massDorf }).strict(),
  wohnhaus: z.object({
    fensterBreiteM: massDorf.max(1.5), fensterHoeheM: massDorf.max(1.6), bankM: massDorf.min(.85).max(.95),
    tuerBreiteM: massDorf.min(.95).max(1.1), tuerHoeheM: massDorf.min(2).max(2.2), laibungM: massDorf.min(.15).max(.20),
  }).strict(),
  kalk: z.object({ warmgrau: Hex, sand: Hex, stark: anteilDorf.max(.25),
    stellen: z.tuple([massDorf.int(),massDorf.int(),massDorf.int()]),
    hochpassM: massDorf.max(.35), kalkgrund: z.number().min(.95).max(1.05), flickenM: z.tuple([massDorf,massDorf]),
    regenM: spanneDorf, spritzM: spanneDorf,
  }).strict(),
  werkstatt: z.object({ breiteAbM: massDorf, tiefeAbM: massDorf, laibungM: massDorf.min(.20).max(.30) }).strict(),
  brennholz: anteilDorf,
  randAbM: massDorf, aufgabeAmRand: anteilDorf, verlassen: anteilDorf, dachbruch: anteilDorf,
  scheibenverlust: z.tuple([z.literal(0), anteilDorf, anteilDorf]), bretter: anteilDorf, flicken: anteilDorf,
  epochen: z.object({ hof: epocheDorf, nachkrieg: epocheDorf, siebziger: epocheDorf, neu: epocheDorf }).strict(),
  wuchs: z.object({ feuchteMin: anteilDorf, weinblatt: spanneDorf, balkonHoehe: spanneDorf, dachHoehe: spanneDorf,
    giebelefeu: z.object({
      haus: z.literal(506), stammM: massDorf.max(.04), haftwurzelM: massDorf.max(.009),
      bodenEinstandM: massDorf.max(.05), bueschelabstandM: spanneDorf.refine(([a])=>a>=.10),
      hangM: spanneDorf.refine(([a,b])=>a>=.10 && b<=.40),
      zungeM: spanneDorf.refine(([a,b])=>a>=.05 && b<=.40), lichtsucheM: massDorf,
      tief: anteilDorf, blattton: z.array(massDorf.max(3)).length(3),
      laub: z.array(z.string().regex(/^#[0-9a-f]{6}$/i)).length(3), sockelzoneM: massDorf,
      sockelBreiteM: spanneDorf.refine(([a,b])=>a>=1.5 && b<=2.5),
      polsterM: spanneDorf.refine(([a,b])=>a>=.025 && b<=.05),
      triebM: spanneDorf.refine(([a,b])=>a>.05 && b<=.1),
      kartenkanteM: spanneDorf.refine(([a,b])=>a>=.6 && b<=1.1),
      reihenabstandM: massDorf.min(.32).max(.45), ferneM: massDorf.int().min(25).max(52),
    }).strict(),
  }).strict(),
  zubehoer: z.object({ modulBreite: massDorf, modulLaenge: massDorf, spiegel: massDorf, fassHoehe: massDorf,
    fassDurchmesser: massDorf, beetBreite: massDorf, beetTiefe: massDorf }).strict(),
}).strict().refine(d => d.randAbM < d.strasse.radiusM);

export const Fassade = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  region: z.string(),
  name: z.string().max(60),
  /** Punkt im Grundriss (lat, lon). */
  ort: z.tuple([z.number(), z.number()]),
  /** Eigenes Foto: Pfad unter `assets/fotos/` (nicht ausgeliefert), Aufnahmedatum, Urheber. */
  quelle: z.object({ foto: z.string(), datum: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), urheber: z.string() }),
  /** Fensterachsen je Geschoss an der Traufseite bzw. am Giebel (Strassenseite zuerst). */
  fensterachsen: z.object({ traufe: z.number().int().min(0).max(14), giebel: z.number().int().min(0).max(8) }),
  laube: z.enum(['keine', 'traufseite', 'giebel', 'umlaufend']),
  hochlaube: z.boolean(),
  /** Farben in sRGB: Putz des Erdgeschosses, Holz von Obergeschoss/Giebel, Fensterläden (null = keine Läden). */
  putz: Hex,
  holz: Hex,
  laeden: Hex.nullable(),
  /** Wandmalerei oder Inschrift, kurz beschrieben (null = keine). */
  malerei: z.string().max(200).nullable(),
  /** Verfallsstufe erzwingen (0 bewohnt … 3 Ruine); ohne Angabe nach Lage (D289). */
  stufe: z.number().int().min(0).max(3).optional(),
  besonderheiten: z.string().max(240).optional(),
});
export type Fassade = z.infer<typeof Fassade>;

export const Ort = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  region: z.string(),
  art: z.enum(['zuflucht', 'bewohner']),
  name: z.string().max(40),
  /** Position in der Welt (lat, lon). */
  ort: z.tuple([z.number(), z.number()]),
  /** Ein Satz, der beim Ansprechen oben steht. Kein Dialog, eine Feststellung. */
  text: z.string().max(240),
  /**
   * Figur aus der Menschenkette (`public/figuren/<figur>.glb`, D143) — nur für
   * `bewohner`. Ohne Angabe steht die karge Silhouette wie bisher. Die Liste
   * kommt aus dem Register der Kette, nicht von Hand (G-129): Was `menschbau.py`
   * baut, darf ein Ort tragen — und nichts anderes.
   */
  figur: z.string().refine(f => (FIGUREN_REGISTER.figuren as string[]).includes(f),
    f => ({ message: `Figur „${f}“ steht nicht in public/figuren/register.json` })).optional(),
  /**
   * Aufwachpunkt einer Zuflucht (D182): Versatz in Metern zu `ort`, x nach Ost, z nach Süd.
   * Dort steht man nach einer Niederlage. `ort` liegt meist im Grundriss — `tools/validate.ts`
   * prüft, dass der Punkt draussen liegt und 2 m Abstand zu jeder Wand hält.
   */
  aufwachen: z.tuple([z.number(), z.number()]).optional(),
  /** Blickrichtung in Grad, 0 = Nord, positiv nach links wie `?absetzen=`. */
  blick: z.number().optional(),
  /**
   * Wegstück in Metern entlang `blick` (D146): der Bewohner geht vom Haus zur
   * Strasse und zurück, mit Pausen. Ohne Angabe steht er.
   */
  gang: z.number().min(0).max(20).optional(),
  /**
   * Laufzeitfarben je Slot (D146) — dieselbe Datei, andere Haar-, Jacken-,
   * Hosenfarbe. Die Slots stehen in `COLOR_0.a` der Figur (`tools/menschbau.py`).
   * sRGB-Hex wie die Palette; das Tor prüft die Leuchtdichte gegen das Kreaturband.
   */
  farben: z.record(
    z.enum(['haut', 'haar', 'oberteil', 'hose', 'stiefel', 'kopf', 'riemen', 'hemd']),
    z.string().regex(/^#[0-9a-fA-F]{6}$/),
  ).optional(),
  /**
   * Schmiede (D177): Das Fenster zeigt die Angebote aus `spiel/schmiede.ts` — Beute gegen eine
   * schärfere Waffe. Kein Handelssystem mit Preisen, eine Werkbank.
   */
  schmied: z.boolean().optional(),
  /**
   * Raum hinter dem Ortsfenster (D242): Art des Innenraums, gebaut von `world/stube.ts`. Ohne
   * Angabe kein Raum — etwa wo der Bewohner vor dem Tor sitzt.
   */
  innen: z.enum(['stube', 'wirtsstube', 'stadel', 'schuppen', 'werkstatt']).optional(),
  /** D1849: Angebot direkt am freien Bett in einer begehbaren Zuflucht. */
  betthinweis: z.string().min(1).optional(),
  /**
   * Haus, in dem der Raum liegt (D1801): Index in `welt.gebaeude` der Region. Nur eine Zuordnung für Maße
   * und Lage, das Haus draußen ändert sich davon nicht. `validate` prüft, dass es am Ort steht.
   */
  gebaeude: z.number().int().nonnegative().optional(),
  /** Was der Bewohner abends im Wirtshaus sagt (D178). Ohne Angabe gilt `text`. */
  textAbend: z.string().max(240).optional(),
  /**
   * Tagesroutine (D177, als Datum seit D375): ID des Orts, zu dem der Bewohner abends geht. Bis D375
   * hing das am Namen (`dorf-…` ging zu `dorf-wirt`); seit die Enklave über die Terrasse verteilt ist,
   * gehen nur die, die nah genug wohnen. `validate` prüft Ziel, Region und Weglänge.
   */
  abends: z.string().optional(),
  /** Zwischenpunkte zum Abendziel (Breite, Länge), auch auf dem Rückweg. */
  abendweg: z.array(z.tuple([z.number(), z.number()])).optional(),
});
export type Ort = z.infer<typeof Ort>;

// ------------------------------------------------------------- Aufträge

/**
 * Was ein Auftrag verlangt.
 *
 * Alle Bedingungen sind aus dem **Spielstand allein** prüfbar — besiegte und
 * gereinigte Vorkommen, gelesene Fragmente, besiegte Regenten stehen dort ohnehin.
 * Das ist Absicht: Ein Auftragssystem, das eigene Zähler mitschreibt, hat ab dem
 * ersten Tag zwei Wahrheiten über denselben Sachverhalt, und die driften.
 */
export const Auftragsziel = z.discriminatedUnion('art', [
  z.object({ art: z.literal('besiege'), kreatur: z.string(), anzahl: z.number().int().min(1).max(20) }),
  /**
   * Befallene über die Marke reinigen (Story-Bibel v2 §2, D375) — ersetzt `fange`: Fangen, Team und
   * Besitz gibt es in der Erzählung nicht mehr. Gezählt wird `Taten.gereinigt`.
   */
  z.object({ art: z.literal('reinige'), kreatur: z.string(), anzahl: z.number().int().min(1).max(6) }),
  z.object({ art: z.literal('finde'),   fragment: z.string() }),
  z.object({ art: z.literal('regent'),  regent: z.string() }),
  /** Region geheilt: Regent besiegt **und** seine Reinkultur-Komponenten eingesetzt (D240). */
  z.object({ art: z.literal('heile'),   regent: z.string() }),
]);
export type Auftragsziel = z.infer<typeof Auftragsziel>;

/**
 * Kategorien einer Belohnung — der Vertrag zwischen Quest-Entwurf (D392) und Gegenständen (D393). Der
 * Auftrag sagt nur Art und Stufe; welcher Gegenstand das ist, entscheidet die Gegenstandsliste.
 */
export const LOHNKATEGORIEN = [
  'aufwertung-1', 'aufwertung-2', 'aufwertung-3', 'aufwertung-4',
  'verbrauch', 'werkzeug', 'waffe', 'ruestung', 'marke', 'wissen', 'zugang',
  // D400: Fortschritt der Spielfigur — Bruchstück für einen Dauersud (Leben, Ausdauer) und Einsicht (Techniken).
  'vital', 'erfahrung',
] as const;
export const Lohnkategorie = z.enum(LOHNKATEGORIEN);
export type Lohnkategorie = z.infer<typeof Lohnkategorie>;

export const Auftrag = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  region: z.string(),
  /** ID eines `Ort` mit `art: 'bewohner'`. */
  geber: z.string(),
  titel: z.string().max(60),
  /** Der Auftrag in seinen Worten. Höchstens vier Sätze. */
  text: z.string().max(320),
  ziel: Auftragsziel,
  /** D866: das Ziel in den Worten des Gebers, statt der allgemeinen Zeile aus `zielText`. */
  zielsatz: z.object({ offen: z.string().max(60), erfuellt: z.string().max(60) }).strict().optional(),
  /** Was es dafür gibt: Gegenstands-IDs mit Anzahl. */
  belohnung: z.record(z.string(), z.number().int().min(1).max(9)),
  /** Vorher zu erledigender Auftrag. Leer heißt: von Anfang an offen. */
  vorher: z.string().optional(),
  /**
   * Belohnungsvertrag (D392, `docs/design/BRACHLAND_Quests_v1.md` §8): was dieser Auftrag der Art nach geben
   * soll. **Solange das Feld gesetzt ist, ist `belohnung` ein Platzhalter** aus vorhandenen Gegenständen —
   * die echten Gegenstände setzt D393 und nimmt das Feld dann heraus.
   */
  lohn: z.array(Lohnkategorie).min(1).max(3).optional(),
});
export type Auftrag = z.infer<typeof Auftrag>;

// ------------------------------------------------------- Wanderfiguren

/**
 * Wann eine Wanderfigur eine Station erreicht oder verlässt — dieselbe geschlossene Liste von Prüfungen gegen den
 * Spielstand wie bei den Aufträgen, kein Skript. `auftrag` heisst: Belohnung abgeholt.
 */
export const Stationsbedingung = z.discriminatedUnion('art', [
  z.object({ art: z.literal('finde'),   fragment: z.string() }),
  z.object({ art: z.literal('regent'),  regent: z.string() }),
  z.object({ art: z.literal('heile'),   regent: z.string() }),
  // Der Bericht aus dem Nachbargebiet sagt nichts über den örtlichen Wasserstand aus.
  z.object({ art: z.literal('nachbarGeheilt'), region: z.string().min(1), regent: z.string().min(1) }).strict(),
  z.object({ art: z.literal('auftrag'), auftrag: z.string() }),
  /**
   * Der Zähler der Mönche (D385, D392): wahr, sobald der Brachgänger so oft eingegriffen hat — getötet **oder**
   * gereinigt, beides zählt. Wie alle Bedingungen hier nur in eine Richtung: einmal wahr, immer wahr.
   * `gewichte` (D404/D405): wie schwer ein Eingriff wiegt. Ohne Angabe zählt beides voll (wie vor D405).
   */
  z.object({ art: z.literal('eingriffe'), anzahl: z.number().int().min(1).max(500),
    gewichte: z.object({ getoetet: z.number().min(0).max(2), gereinigt: z.number().min(0).max(2) }).optional() }),
  /**
   * D406/D416: Der Zähler **vertraut** nicht mehr — wahr, sobald der gewichtete Stand über `anzahl` liegt (nicht mehr
   * *geduldet*) **oder** weniger als `unberuehrtMindestens` der Reviere der Region unberührt sind. Beides wächst nur in
   * eine Richtung (Eingriffe kommen dazu, berührte Reviere werden nie wieder unberührt), also gilt die Regel oben.
   * Ohne Revierangabe im Weltstand zählt nur die erste Hälfte (wie `eingriffe`, aber mit „über“ statt „ab“: D406
   * sagt geduldet = ≤ 40).
   */
  z.object({ art: z.literal('misstraut'), anzahl: z.number().int().min(1).max(500),
    gewichte: z.object({ getoetet: z.number().min(0).max(2), gereinigt: z.number().min(0).max(2) }).optional(),
    unberuehrtMindestens: z.number().min(0).max(1) }),
]);
export type Stationsbedingung = z.infer<typeof Stationsbedingung>;

/**
 * Eine Figur mit eigenem Weg (Story-Bibel v2 §5, D375): je Fraktion eine je Region, drei bis fünf Stationen. Sie
 * steht an der ersten Station, deren `bis` noch nicht eingetreten ist, und nur, wenn deren `ab` gilt — wer zu spät
 * kommt, trifft sie dort nicht mehr. Ein Text je Station, wie bei jedem Ort; `gespraech` dazu seit D1108.
 *
 * Kein `Ort`, damit sie weder den Bewohnt-Radius der Häuser (D289) verschiebt noch einen Auftrag braucht.
 */
export const Wanderfigur = z.preprocess(grundfassung, z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  region: z.string(),
  fraktion: z.enum(['enklave', 'moenche', 'erbe']),
  name: z.string().max(40),
  figur: z.string().refine(f => (FIGUREN_REGISTER.figuren as string[]).includes(f),
    f => ({ message: `Figur „${f}“ steht nicht in public/figuren/register.json` })).optional(),
  farben: z.record(
    z.enum(['haut', 'haar', 'oberteil', 'hose', 'stiefel', 'kopf', 'riemen', 'hemd']),
    z.string().regex(/^#[0-9a-fA-F]{6}$/),
  ).optional(),
  /** D1108: Gespräch aus `content/gespraeche/`, nur mit `?bewohner=1`. Seine Einstiege fragen mit `platz` nach `station-1` … */
  gespraech: z.string().optional(),
  stationen: z.array(z.object({
    /** Wo das ist, in zwei, drei Worten — für Notiz und Prüfausgabe, nicht für eine Kartenmarke. */
    wo: z.string().max(40),
    /** Erst nach der Rast ist der Standort trocken. */
    nachTalwandel: z.literal(true).optional(),
    ort: z.tuple([z.number(), z.number()]),
    /** Wie bei Fundstücken bis 400 Zeichen (D918): eine Szene mit wörtlicher Rede braucht mehr als einen Satz. */
    text: z.string().max(400),
    /** D1110: Was sie dort sagt, sobald `wenn` gilt. Ein Sieg über den Regenten versetzt sie erst mit dem Fundstück am Wehr. */
    danach: z.object({ wenn: Stationsbedingung, text: z.string().max(400) }).strict().optional(),
    blick: z.number().optional(),
    /** Erst ab hier steht die Figur an dieser Station; vorher ist sie nirgends. */
    ab: Stationsbedingung.optional(),
    /** Tritt das ein, zieht sie weiter. Nur die letzte Station darf ohne sein. */
    bis: Stationsbedingung.optional(),
  }).strict()).min(3).max(5),
}).strict().refine(f => f.stationen.slice(0, -1).every(s => s.bis),
  'Jede Station ausser der letzten braucht `bis` — sonst zieht die Figur nie weiter.'));
export type Wanderfigur = z.infer<typeof Wanderfigur>;

// ------------------------------------------------------------- Das Stück

const Bruchteil = z.number().min(0).max(1);
/** D867: der volle Eimer. Regeln in `src/spiel/eimer.ts`. Füllstände als Anteil 0…1 des Eimers, Tempo in m/s. */
export const Eimer = z.object({
  liter: z.number().positive(),
  /** Wo geschöpft wird. */
  becken: z.tuple([z.number(), z.number()]),
  /** So voll macht man ihn (die Magd sagt: drei Viertel). */
  fuellung: z.number().gt(0).max(1),
  /** Darunter lohnt das Abgeben nicht. */
  genug: z.number().gt(0).max(1),
  reichweite: z.number().positive(),
  schwappen: z.object({ ruhigBis: z.number().positive(), rennen: z.number().positive(),
    restBeimRennen: z.number().min(0).max(1), jeSekunde: z.number().positive() }).strict().refine(w => w.rennen > w.ruhigBis, 'rennen liegt über ruhigBis'),
  /** Anteil, der bei einem Ruck auf einmal verloren geht. */
  ruck: z.object({ sprung: Bruchteil, treffer: Bruchteil, sturz: Bruchteil }).strict(),
  /** Wer davon trinkt, ab welchem Füllstand es für ihn reicht und nach wie vielen Tagen er getrunken hat. */
  trinken: z.array(z.object({ wer: z.string(), abFuellung: Bruchteil, nachTagen: z.number().int().min(0) }).strict()).min(1),
}).strict();
/** D867: Eimer im Spielstand. `ort` in Metern der Region, nur solange er steht; `tag` in Spieltagen, sobald er weg ist. */
export const Eimerstand = z.object({
  wo: z.enum(['hand', 'steht', 'abgegeben', 'ausgeschuettet']),
  fuellung: Bruchteil,
  ort: z.tuple([z.number().finite(), z.number().finite()]).optional(),
  tag: z.number().finite().min(0).optional(),
}).strict().refine(e => (e.wo !== 'steht' || !!e.ort) && (e.wo === 'hand' || e.wo === 'steht' || e.tag !== undefined), 'Ort oder Tag fehlt');
export type Eimerstand = z.infer<typeof Eimerstand>;

const Satz = z.string().min(1).max(240);
/** D867: Jemand geht ein Stück mit. Regeln in `src/bewohner/geleit.ts`; Strecken in Metern, Zeiten in Sekunden. */
export const Geleit = z.object({
  wer: z.string(),
  weg: z.array(z.tuple([z.number(), z.number()])).min(2),
  ab: z.number().positive(), vor: z.number().min(0), hoerweite: z.number().positive(), kehrtUm: z.number().positive(),
  tempo: z.number().positive(), tempoHeim: z.number().positive(), pause: z.number().positive(),
  /** Fehlt, wenn schon im Gespräch alles gesagt ist. */
  anfang: Satz.optional(), saetze: z.array(z.object({ beiMeter: z.number().min(0), sagt: Satz }).strict()),
  abschied: Satz, ruf: Satz, abbruch: Satz,
  /** Erst nach diesem Merker im eigenen Gedächtnis (D870). Ohne ihn: sobald der Auftrag des Stücks angenommen und nichts entschieden ist. */
  nachMerker: z.string().optional(),
  /** Bis zu diesem Wegmeter bleibt der Vorausgehende auf der Spur, etwa über einen Steg. */
  einspurigBis: z.number().nonnegative().optional(),
  /**
   * Auf gleicher Höhe neben dem Spieler statt voraus (D870), `abstand` Meter seitlich. Nach `beiMeter` hält sie sich auf
   * der Seite, die von `meidet` abgewandt ist; davor auf der ihm zugewandten.
   */
  neben: z.object({ abstand: z.number().min(.8).max(2), meidet: z.string(), beiMeter: z.number().min(0) }).strict().optional(),
}).strict().refine(g => g.hoerweite < g.kehrtUm, 'kehrtUm liegt über hoerweite');
export type Geleit = z.infer<typeof Geleit>;

const Stueckplatz = z.object({ ort: z.tuple([z.number(), z.number()]), blick: z.number() }).strict();
/** D809: ein geschlossener Bogen hinter `?stueck=1`. Regeln in `src/spiel/stueck.ts`. */
export const Stueck = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  region: z.string(),
  stand: z.string(),
  auftrag: Auftrag,
  fragmente: z.array(Fragment).min(1),
  wolf: z.object({
    id: z.string(), kreatur: z.string(), stufe: z.number().int().min(1).max(40),
    /** Kampfwerte aus `content/gegner`. */
    gegnerart: z.enum(['wolf', 'wachwolf']),
    mulde: Stueckplatz, bach: Stueckplatz,
    /** D873: sein letztes Stück bis `bach`, der fernste Punkt zuerst: um die Leute herum, nicht durch den Bach. */
    anweg: z.array(z.tuple([z.number(), z.number()])).min(1),
    /** Meter bis zur Mulde, ab denen der Spieler sie verlassen hat: Die Leute am Bach stellen sich um. */
    folgtAb: z.number().positive(),
    /** D868: Näher als `unter` Meter, und er weicht vor denen, die `weichtVor` nennt. Alle anderen lässt er auf `vertraut` heran. */
    weicht: z.object({ unter: z.number().positive(), vertraut: z.number().positive() }).strict()
      .refine(w => w.vertraut < w.unter, 'vertraut liegt unter unter'),
  }).strict(),
  /**
   * D868: In diesem Knoten geht `wer` ein paar Schritte auf den Spieler zu. Sie ist es, die sich dem Wolf nähert.
   * `seitlich`: um so viele Grad darf sie dabei höchstens zum Wolf hin abweichen.
   */
  uebergabe: z.object({
    wer: z.string(),
    /** Hier wartet sie von der Reinigung bis zum Gespräch, auf derselben Bachseite wie der Wolf. */
    platz: z.string(), knoten: z.string(), schritte: z.number().int().min(1).max(4),
    weite: z.number().min(.4).max(.9), tempo: z.number().min(.5).max(1.5), seitlich: z.number().min(0).max(60),
  }).strict(),
  /**
   * Wer für das Stück woanders steht als im Dorf. `platz` ist ein Platz aus `content/bewohner/<id>.json`, die einzige
   * Quelle für Orte (D866). `text`: was er dort vor der Entscheidung sagt; wer ein Gespräch hat, braucht keinen.
   */
  plaetze: z.record(z.string(), z.object({ platz: z.string(), text: z.string().max(400).optional(),
    /** Meter beim Herantreten in Blickrichtung. Am Ufer bleibt der Schritt kurz. */
    tritt: z.number().nonnegative(),
    /** D868: Platz am Tag, an dem der Gereinigte nachgekommen ist. Von dort tritt er bis auf `vertraut` an den Wolf heran. */
    beimWolf: z.string().optional(),
    /** D878: Ab `ab` geht er zu diesem Platz und ist dort im Haus, ab `bis` kommt er zurück. Anteile des Tages. */
    abend: z.object({ platz: z.string(), ab: z.number().min(.5).max(1), bis: z.number().min(0).max(.5) }).strict().optional() }).strict()),
  eimer: Eimer.optional(),
  geleit: Geleit.optional(),
  /** Was herunterkommt, wenn der Wolf tot ist. */
  nachTod: z.array(Stueckplatz.extend({ id: z.string(), kreatur: z.string(), stufe: z.number().int().min(1).max(40) })),
  /** Ort-ID → Satz nach der Rückkehr. */
  rueckkehr: z.record(z.string(), z.object({
    getoetet: z.string().max(400), gereinigt: z.string().max(400), umgangen: z.string().max(400).optional(),
    /** `getoetet` erst an einem späteren Tag als dieser Merker, damit nicht zwei am selben Abend dasselbe sagen. */
    getoetetErstNach: z.object({ bei: z.string(), merker: z.string() }).strict().optional(),
  }).strict()),
}).strict();
export type Stueck = z.infer<typeof Stueck>;

// ---------------------------------------------------- Bewohner und Gespräche

/**
 * Was ein Bewohner gerade tut (D862). Die Szene ordnet jeder Tätigkeit einen Clip und die Last in den Händen zu.
 * `drinnen` heisst: nicht zu sehen, aber an der Tür noch anzusprechen.
 */
export const TAETIGKEITEN = ['stehen', 'schoepfen', 'waschen', 'abstellen', 'schmecken', 'schauen', 'sitzen', 'gehen', 'drinnen'] as const;
export const Taetigkeit = z.enum(TAETIGKEITEN);
export type Taetigkeit = z.infer<typeof Taetigkeit>;

/**
 * Bedingung an Welt, Gedächtnis und Augenblick (D862). Eine geschlossene Liste wie bei Aufträgen und Stationen, kein
 * Skript. Listen von Bedingungen gelten gemeinsam (und). Ausgewertet in `src/bewohner/bedingungen.ts`.
 */
const Einzelbedingung = z.discriminatedUnion('art', [
  z.object({ art: z.literal('finde'),  fragment: z.string() }).strict(),
  z.object({ art: z.literal('regent'), regent: z.string() }).strict(),
  z.object({ art: z.literal('heile'),  regent: z.string(), direkt: z.literal(true).optional() }).strict(),
  z.object({ art: z.literal('auftrag'), auftrag: z.string(),
    lage: z.enum(['gesperrt', 'offen', 'angenommen', 'erfuellt', 'abgeholt']) }).strict(),
  /**
   * Etwas, das im Gespräch gesagt oder getan wurde. `vorHeute`: an einem früheren Tag, also frühestens am nächsten
   * Morgen. `bei`: im Gedächtnis eines anderen Bewohners — so spricht sich etwas herum.
   */
  z.object({ art: z.literal('merker'), merker: z.string(), vorHeute: z.literal(true).optional(),
    bei: z.string().optional() }).strict(),
  /** Zahl der geführten Gespräche vor diesem. */
  z.object({ art: z.literal('gespraeche'), min: z.number().int().min(0).optional(), max: z.number().int().min(0).optional() }).strict(),
  /** Spieltage seit dem letzten Gespräch. Vor dem ersten Gespräch nie wahr. */
  z.object({ art: z.literal('pause'), minTage: z.number().min(0) }).strict(),
  /** Tageszeit 0…1 zyklisch, `von` einschließlich, `bis` ausschließlich. */
  /** D1106: Ist das Ziel dieses Auftrags schon erreicht, auch wenn noch niemand darum gebeten hat? Gerechnet wie der Auftrag selbst. */
  z.object({ art: z.literal('erreicht'), auftrag: z.string() }).strict(),
  z.object({ art: z.literal('tageszeit'), von: z.number().min(0).max(1), bis: z.number().min(0).max(1) }).strict(),
  z.object({ art: z.literal('taetigkeit'), eine: z.array(Taetigkeit).min(1) }).strict(),
  z.object({ art: z.literal('platz'), platz: z.string() }).strict(),
  /** Hält der Brachgänger eine gezogene Waffe? */
  z.object({ art: z.literal('waffe') }).strict(),
  /** Hat er in den letzten Minuten echter Zeit getötet? Dann sieht und riecht man es. */
  z.object({ art: z.literal('blut'), minuten: z.number().positive().max(60) }).strict(),
  z.object({ art: z.literal('taten'), was: z.enum(['getoetet', 'gereinigt', 'mensch']),
    seit: z.enum(['immer', 'gespraech']), min: z.number().int().min(0).optional(), max: z.number().int().min(0).optional() }).strict(),
  /**
   * Wie die benannte Begegnung ausging. `begegnung` ist ein Name aus `Gespraech.bezuege`, nicht die ID selbst.
   * Gezählt wird nur dieses eine Tier. `gesehen`: begegnet und wieder gegangen.
   */
  z.object({ art: z.literal('ausgang'), begegnung: z.string(),
    was: z.enum(['getoetet', 'gereinigt', 'gesehen', 'keiner']) }).strict(),
  /** D1110: Hat man das Wegelager (`WEGELAGER` in `main.tsx`) schon einmal geschlagen? Wer später dort sitzt, ist jemand anderes. */
  z.object({ art: z.literal('lager'), lager: z.string() }).strict(),
  /** D872: Der gereinigte Wolf des Stücks geht noch nach und ist nicht an seinem Platz. */
  z.object({ art: z.literal('wolfUnterwegs') }).strict(),
  /** Der volle Eimer aus der Mulde (D867). `leer`: noch da, aber zu wenig drin. */
  z.object({ art: z.literal('wasser'), lage: z.enum(['keins', 'voll', 'leer', 'abgegeben', 'ausgeschuettet']) }).strict(),
  /** Hat dieser Bewohner inzwischen vom Wasser der Mulde getrunken? */
  z.object({ art: z.literal('getrunken'), wer: z.string() }).strict(),
  /** Anteil der gereinigten an allen Tieren (D385: darauf schaut die Enklave). Unter `abTaten` Tieren nie wahr. */
  z.object({ art: z.literal('anteilGereinigt'), min: z.number().min(0).max(1).optional(),
    max: z.number().min(0).max(1).optional(), abTaten: z.number().int().min(1) }).strict(),
]);
export const Bewohnerbedingung = z.union([Einzelbedingung,
  z.object({ art: z.literal('nicht'), b: Einzelbedingung }).strict()]);
export type Bewohnerbedingung = z.infer<typeof Bewohnerbedingung>;
const Wenn = z.array(Bewohnerbedingung).min(1).optional();

export const Gespraechsfolge = z.discriminatedUnion('art', [
  z.object({ art: z.literal('merke'), merker: z.string() }).strict(),
  z.object({ art: z.literal('auftrag'), auftrag: z.string(), /** `beenden`: erledigt, aber ohne Lohn. */
    tat: z.enum(['annehmen', 'abschliessen', 'beenden']) }).strict(),
  z.object({ art: z.literal('wasser'), tat: z.enum(['abgeben', 'ausschuetten']) }).strict(),
  z.object({ art: z.literal('gib'), gegenstand: z.string(), anzahl: z.number().int().min(1).max(5) }).strict(),
]);
export type Gespraechsfolge = z.infer<typeof Gespraechsfolge>;

/** Eine Replik: was dabei zu sehen ist, was gesagt wird, oder beides. */
export const Replik = z.object({ tut: z.string().max(200).optional(), sagt: z.string().max(240).optional() }).strict()
  .refine(r => r.tut || r.sagt, 'Eine Replik sagt oder tut etwas.');
export type Replik = z.infer<typeof Replik>;
/** Höchstens sechs Repliken am Stück (ADR-0022 Punkt 1). Gehört gilt eine Fassung nach ihrem Wortlaut. */
export const Fassung = z.object({ wenn: Wenn, zeilen: z.array(Replik).min(1).max(6) }).strict();
export type Fassung = z.infer<typeof Fassung>;

export const ENDE = 'ende';
export const Gespraechsantwort = z.object({
  /** Worte des Brachgängers; in eckigen Klammern steht, was er tut. */
  text: z.string().min(1).max(110),
  wenn: Wenn,
  nach: z.string(),
  folgen: z.array(Gespraechsfolge).optional(),
}).strict();
export type Gespraechsantwort = z.infer<typeof Gespraechsantwort>;

export const Gespraechsknoten = z.object({
  fassungen: z.array(Fassung).min(1),
  folgen: z.array(Gespraechsfolge).optional(),
  antworten: z.array(Gespraechsantwort).default([]),
  /** Zusätzlich die Antworten dieser gemeinsamen Liste, etwa die üblichen Fragen. */
  liste: z.string().optional(),
  /** Nur Gesten: darf sich wiederholen. */
  still: z.literal(true).optional(),
}).strict().refine(k => !k.still || k.fassungen.every(f => f.zeilen.every(r => !r.sagt)), 'Ein stiller Knoten spricht nicht.');
export type Gespraechsknoten = z.infer<typeof Gespraechsknoten>;

const Bezug = z.record(z.string(), z.string().nullable()).default({});

/** Gespräch eines Bewohners als Graph (ADR-0022, D862). Regeln in `src/bewohner/gespraech.ts`. */
export const Gespraech = z.preprocess(grundfassung, z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  stand: z.string().describe('Herkunft der Figur und Fassung des Texts'),
  /**
   * Fremde IDs unter eigenem Namen. Bedingungen und Folgen nennen nur den Namen; ändert sich ein Auftrag oder eine
   * Begegnung, ändert sich allein diese Stelle. `null`: noch nicht geliefert — jede Bedingung darauf ist unwahr.
   */
  bezuege: z.object({ auftraege: Bezug, begegnungen: Bezug, fragmente: Bezug }).strict()
    .default({ auftraege: {}, begegnungen: {}, fragmente: {} }),
  /** Was sich der Bewohner merken kann, je mit Erklärung. Unbekannte Merker sind ein Fehler. */
  merker: z.record(z.string().regex(/^[a-z0-9-]+$/), z.string()),
  /** Der erste passende Einstieg gilt. Der letzte muss immer passen. */
  einstiege: z.array(z.object({ wenn: Wenn, knoten: z.string(), einmal: z.literal(true).optional() }).strict()).min(1),
  listen: z.record(z.string(), z.array(Gespraechsantwort).min(1)).default({}),
  knoten: z.record(z.string().regex(/^[a-z0-9-]+$/), Gespraechsknoten),
}).strict());
export type Gespraech = z.infer<typeof Gespraech>;

const Anteil = z.number().min(0).lt(1);
export const Standhaltung = z.enum(['tresen', 'strickjacke', 'guertel', 'schuerze', 'werkbank', 'locker']);
export type Standhaltung = z.infer<typeof Standhaltung>;

/** D1711 · Nullbasierte, beidseitig geschlossene Ausschnitte bei 30 Hz. */
const Schnitt = z.tuple([z.number().int().nonnegative(), z.number().int().positive()])
  .refine(([von, bis]) => von < bis, 'Leerer Ausschnitt');
export const LebendigDaten = z.object({
  herkunft: z.string().min(1),
  licht: z.object({ fensterCd: z.number().positive(), halbwinkelRad: z.number().positive().lt(Math.PI / 2),
    rueckwurf: z.number().min(0).max(1), wandfarbe: z.string().regex(/^#[0-9a-f]{6}$/) }).strict(),
  platzradius: z.literal(.35),
  ruheMin: z.literal(5),
  schrittMin: z.literal(.9),
  werktakt: z.number().int().positive(),
  zuhoeren: z.number().positive(),
  werkstueck: z.object({ breite: z.number().positive(), tiefe: z.number().positive(), hoehe: z.number().positive() }).strict(),
  werkzeug: z.object({ '62_03': z.literal('feile'), '62_05': z.literal('schraubendreher'),
    '62_07': z.literal('hammer'), '62_11': z.literal('saege') }).strict(),
  mindestens: z.literal(5),
  sperrzeit: z.literal(90),
  naht: z.number().min(1).max(1.4),
  blickdauer: z.literal(.6),
  rumpfdauer: z.literal(1),
  spielraumGrad: z.number().min(0).max(180),
  warten: z.array(z.string().regex(/^(40_10e|(ArmsFolded|ArmsBySide)_ID[gh]|ArmsFolded_IDi)$/)),
  bewohner: z.record(z.string().regex(/^dorf-[a-z]+$/), z.object({
    tempo: z.number().min(.75).max(.95),
    frei: z.array(z.string().regex(/^(ArmsFolded|ArmsBySide|HandsInPockets)_ID[bcgh]?$/)),
    tisch: z.array(z.enum(['22_18', '62_03', '62_05', '62_07', '62_11'])),
    /** Haltungen aus `warten`, die an dieser Figur nicht passen (D1739). */
    ohne: z.array(z.string()).optional(),
    /** Verschränkte Arme: Beugung der linken Hand in Grad, bis sie am Ärmel dieser Figur aufliegt (D1739). */
    handanlage: z.object({ /** D1820: Am Tresen liegen statt verschränkter Arme beide Hände auf der Platte. */ tresen: z.literal(true).optional(),
      /** D1844: Haltung am Tresen, an den Bildpunkten eines Zielbilds angepasst (`tools/mess/haltungsbild.ts`): Becken in m, Drehungen gegen die Bindung, Fußstellung. Gilt nur bei dieser Plattenhöhe. */
      vorbild: z.object({ platte: z.number(), /** Hände in dieser Haltung verkleinert, Kamerahilfe wie im Zielbild. 1 = Maß der Figur. */ handmass: z.number().min(.8).max(1).optional(), becken: z.array(z.number()).length(3), fuesse: z.object({ ort: z.array(z.number()).length(2), grad: z.number().min(-90).max(90) }).strict(), dreh: z.record(z.string(), z.array(z.number().min(-1).max(1)).length(4)) }).strict().optional(), arm: z.object({ upperarm: z.array(z.number().min(-15).max(15)).length(3), lowerarm: z.array(z.number().min(-15).max(15)).length(3), hand: z.array(z.number().min(-15).max(15)).length(3) }).strict().optional(), hand: z.number().min(-12).max(12), index: z.number().min(0).max(35), middle: z.number().min(0).max(35),
      ring: z.number().min(0).max(35), pinky: z.number().min(0).max(35), thumb: z.number().min(0).max(35) }).strict().optional(),
  }).strict()),
  werkbankGrad: z.record(z.string().regex(/^62_(0[357]|11)$/), z.number().min(-180).max(180)),
  schnitte: z.record(z.string(), z.array(Schnitt).min(1)),
}).strict().superRefine(({ mindestens, warten, bewohner, schnitte }, ctx) => {
  for (const [id, figur] of Object.entries(bewohner)) {
    const frei = [...figur.frei, ...warten.filter(n => !figur.ohne?.includes(n))], alle = [...frei, ...figur.tisch];
    if (frei.length < mindestens || new Set(alle).size !== alle.length || alle.some(name => !schnitte[name]))
      ctx.addIssue({ code: 'custom', path: ['bewohner', id], message: 'Mindestens fünf freie Abschnitte, jeder eindeutig und mit Schnitt' });
  }
});
export type LebendigDaten = z.infer<typeof LebendigDaten>;

export const Bewohner = z.object({
  standhaltung: Standhaltung.optional(),
  id: z.string().regex(/^[a-z0-9-]+$/),
  /** Der `Ort` mit `art: bewohner`, dessen Gestalt, Name und Aufträge er trägt. */
  ort: z.string(),
  /** Ohne Gespräch und Tageslauf bleibt der Bewohner, wie er war, und lässt nur Bemerkungen fallen. */
  gespraech: z.string().optional(),
  /** D919: Passt kein Einstieg außer dem letzten, öffnet das Ortsfenster mit Aufträgen und Tausch. Im Stück immer. */
  fenster: z.boolean().optional(),
  /** D919: Das Gespräch findet in seiner Stube statt (`Ort.innen`), nicht vor der Tür. */
  drinnen: z.boolean().optional(),
  stand: z.string().describe('Herkunft der Figur und Annahmen'),
  /** Schritttempo in m/s mit leeren und mit vollen Händen. */
  tempo: z.object({ leer: z.number().min(.5).max(1.8), beladen: z.number().min(.5).max(1.5) }).strict().default({ leer: 1.2, beladen: .9 }),
  plaetze: z.record(z.string().regex(/^[a-z0-9-]+$/), z.object({
    wo: z.string().max(60), ort: z.tuple([z.number(), z.number()]),
    /** Grad wie `Ort.blick`: 0 = Nord, positiv nach links. */
    blick: z.number(),
  }).strict()).default({}),
  /** Fußwege zwischen zwei Plätzen, in beide Richtungen gangbar. `punkte` sind nur die Knicke dazwischen. */
  wege: z.array(z.object({ von: z.string(), nach: z.string(),
    punkte: z.array(z.tuple([z.number(), z.number()])) }).strict()).default([]),
  /** Der erste passende Ablauf gilt für den ganzen Tag, entschieden um Mitternacht. Der letzte trägt keine Bedingung. */
  ablaeufe: z.array(z.object({
    id: z.string(), wenn: Wenn,
    bloecke: z.array(z.object({
      ab: Anteil,
      /** Eine Station bleibt bis zum nächsten Block, mehrere laufen im Kreis. `dauer` in Sekunden. */
      stationen: z.array(z.object({ platz: z.string(), tut: Taetigkeit, dauer: z.number().positive().max(600).optional(),
        /** Was sie danach in den Händen trägt. */
        last: z.enum(['keine', 'leer', 'voll']).default('keine') }).strict()).min(1),
    }).strict()).min(1),
  }).strict()).default([]),
  /** D870: Er geht ein Stück mit dem Spieler. */
  geleit: Geleit.optional(),
  /** Im Vorbeigehen, ohne Gespräch. */
  bemerkungen: z.array(Fassung).default([]),
}).strict();
export type Bewohner = z.infer<typeof Bewohner>;

/** Gedächtnis im Spielstand (D863). Zeiten in Spieltagen seit Beginn der Uhr. */
export const Bewohnergedaechtnis = z.object({
  gespraeche: z.number().int().min(0),
  zuletzt: z.number().finite().optional(),
  merker: z.record(z.string(), z.number().finite()),
  /** Prüfzahl des Wortlauts → wann zuletzt gehört. */
  gehoert: z.record(z.string(), z.number().finite()),
  /** Taten beim letzten Gespräch, damit „seither“ zählbar ist. */
  taten: z.object({ getoetet: z.number().int().min(0), gereinigt: z.number().int().min(0), mensch: z.number().int().min(0) }),
}).passthrough();
export type Bewohnergedaechtnis = z.infer<typeof Bewohnergedaechtnis>;
export const Bewohnerstand = z.object({
  /** Spielzeit in Tagen; der Bruchteil ist die Tageszeit. */
  uhr: z.number().finite().min(0),
  je: z.record(z.string(), Bewohnergedaechtnis),
}).passthrough();
export type Bewohnerstand = z.infer<typeof Bewohnerstand>;

// -------------------------------------------------------------- Enden

/**
 * Die drei Enden (Story-Bibel v2 §5, D801). Ein Ende steht offen, wenn genug **Fäden** seiner Fraktion halten: je
 * Region höchstens einer. Ein Faden hält, wenn irgendeiner seiner Wege gilt (`alle` erfüllt, nichts aus `nicht`).
 * Dieselben Bedingungen wie bei den Wanderfiguren, also aus dem Spielstand ableitbar und nirgends mitgezählt.
 */
export const Endenweg = z.object({
  alle: z.array(Stationsbedingung).min(1).max(4),
  nicht: z.array(Stationsbedingung).max(4).optional(),
}).strict();

const Endenort = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/), region: z.string(), name: z.string().max(40),
  ort: z.tuple([z.number(), z.number()]), blick: z.number().optional(),
  still: z.string().max(320), offen: z.string().max(320),
}).strict();

export const Enden = z.preprocess(grundfassung, z.object({
  stand: z.string(),
  /** Vorgabe aus, bis A-59 entschieden ist. `?enden=1` öffnet das Finale zur Probe. */
  aktiv: z.boolean(),
  /** Anteil der Regionen, in denen der Faden halten muss (Entwurf A-27.5: drei von fünf). */
  mindestAnteil: z.number().gt(0).max(1),
  ort: Endenort,
  /** Erst wenn alles davon gilt, wird entschieden. */
  voraussetzung: z.array(Stationsbedingung).min(1),
  enden: z.array(z.object({
    id: z.enum(['zurueckdrehen', 'uebernehmen', 'vollenden']),
    name: z.string().max(40),
    fraktion: z.enum(['enklave', 'moenche', 'erbe']),
    knopf: z.string().max(60),
    /** Was statt des Knopfs steht, solange zu wenige Fäden halten. Nennt keine Zahl. */
    verschlossen: z.string().max(120),
    faeden: z.array(z.object({ region: z.string(), wege: z.array(Endenweg).min(1).max(4) }).strict()).min(1),
    /** Bildfolge nach der Entscheidung, ein Absatz je Bild. */
    bilder: z.array(z.string().max(300)).min(3).max(6),
  }).strict()).length(3),
  /**
   * Umzug der Entscheidung ins Aschefeld (ADR-0023), wirksam mit `?aschefeld=1`: neuer Ort, dazu eine Voraussetzung und
   * je Ende ein dritter Faden. Namen, Knöpfe und Bilder bleiben, was sie sind.
   */
  aschefeld: z.object({
    ort: Endenort,
    voraussetzung: z.array(Stationsbedingung).min(1),
    faeden: z.object({
      zurueckdrehen: z.array(Endenweg).min(1).max(4),
      uebernehmen: z.array(Endenweg).min(1).max(4),
      vollenden: z.array(Endenweg).min(1).max(4),
    }).strict(),
  }).strict().optional(),
}).strict());
export type Enden = z.infer<typeof Enden>;
export type Ende = Enden['enden'][number];

// ------------------------------------------------------------- Strecken

/**
 * Was eine Station einer Lehrstrecke lehrt (D390). Geschlossene Liste: Es sind die Handlungen, die der
 * Echtzeitkampf (ADR-0007/0009), die Marke (D376) und die Rast kennen — `validate` verlangt, dass eine
 * Strecke jede mindestens einmal trägt.
 */
export const LEKTIONEN = [
  'bewegen', 'kamera', 'leichter-angriff', 'ausdauer', 'rolle', 'block', 'parade', 'lock-on', 'haltung',
  'reinigen', 'rast',
] as const;
export const Lektion = z.enum(LEKTIONEN);
export type Lektion = z.infer<typeof Lektion>;

/**
 * Ein Weg zwischen dieser und der nächsten Station (Story-Bibel v2 §3, D374): der beschwerliche ohne
 * Werkzeug, oder die Abkürzung mit einem. `werkzeug` nur beim Werkzeugweg.
 */
const StreckenWeg = z.object({
  art: z.enum(['beschwerlich', 'werkzeug']),
  werkzeug: z.enum(['klettern', 'schwimmen', 'gleiten', 'reiten']).optional(),
  text: z.string().max(240),
}).strict().refine(w => (w.art === 'werkzeug') === (w.werkzeug !== undefined),
  'Ein Werkzeugweg nennt sein Werkzeug, ein beschwerlicher Weg keins');

const StreckenStation = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  name: z.string().max(40),
  /** Wo die Station liegt (lat, lon) — dort stehen ihre Gegner. */
  ort: z.tuple([z.number(), z.number()]),
  lehrt: z.array(Lektion).min(1).max(3),
  /** Wer hier steht: ID aus `content/gegner/` und Zahl. Leer heisst: kein Kampf. */
  gegner: z.array(z.object({ art: z.string(), anzahl: z.number().int().min(1).max(3) }).strict()).max(3).default([]),
  /** Was man hier sieht — ein Bild, kein Text im Spiel. Vorgabe für Szene und Set-Piece. */
  bild: z.string().max(240).optional(),
  /** Fundstück der Station (`content/fragmente/`). */
  fragment: z.string().optional(),
  /** Zuflucht der Station (`content/orte/`, `art: zuflucht`). */
  zuflucht: z.string().optional(),
  /** Wege von hier zur nächsten Station; ohne Angabe gibt es nur den einen. */
  wege: z.array(StreckenWeg).max(3).optional(),
}).strict().refine(s => s.bild !== undefined || s.fragment !== undefined,
  'Jede Station erzählt etwas: ein Bild oder ein Fundstück');

/**
 * Eine Lehrstrecke (D381, D390): der Weg vom Spielbeginn zur Enklave, als Folge von Stationen. Jede lehrt eine
 * Handlung an einem Gegner, ohne Texttafel — die Welt lehrt (Story-Bibel v2 §6 Schritt 0).
 *
 * `spiel/lehrstrecke.ts` liest für den regulären Neubeginn den Start und für den ersten Besuch den
 * Ankunftssatz. Die Gegneraufstellungen und Bildvorgaben beschreiben die weitere Umsetzung.
 * `tools/validate.ts` prüft Lage, Verweise und dass
 * jede Lektion vorkommt; `tools/streckensim.ts` spielt die Aufstellungen mit dem Kampfbot durch.
 */
export const Strecke = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  region: z.string(),
  name: z.string().max(40),
  /** Spielbeginn: Ort (lat, lon) und Blick in Grad wie `?absetzen=` (0 = Nord, positiv nach links). */
  start: z.object({ ort: z.tuple([z.number(), z.number()]), blick: z.number() }).strict(),
  stationen: z.array(StreckenStation).min(5).max(8),
  /**
   * Ankunft: der Bewohner, den man als Ersten trifft, sein Satz beim ersten Mal (statt `Ort.text`) und die
   * Zuflucht, in der die Strecke endet.
   */
  ankunft: z.object({ bewohner: z.string(), text: z.string().max(240), zuflucht: z.string() }).strict(),
}).strict()
  .refine(s => s.stationen[0].gegner.length === 0, 'Die erste Station ist kampffrei — dort lernt man gehen')
  .refine(s => new Set(s.stationen.map(x => x.id)).size === s.stationen.length, 'Stations-IDs sind eindeutig');
export type Strecke = z.infer<typeof Strecke>;

/** D1544: Ergänzungen zum Weg, keine zweite Liste der Kampfgegner. Abstände in Metern. */
const Voruebung = z.object({ station: z.string().min(1), voruebungen: z.array(Lektion).nonempty() }).strict();
const WegpunktM = z.tuple([z.number(), z.number()]);
const Uebungswort = z.string().regex(/^[A-Za-zÄÖÜäöüß]+$/);
export const LernbogenDaten = z.object({
  talweg: Voruebung,
  hof: Voruebung,
  // Weltmeter X/Z im Œntal, wie beim Absetzen. Schwimmen ist keine Pflichtlektion der Grundstrecke.
  weiher: z.object({
    station: z.string().min(1), zugang: z.array(WegpunktM).nonempty(), ufer: WegpunktM, wende: WegpunktM,
    zielradiusM: z.number().positive(), wegbreiteM: z.number().positive(),
    drehenAbGrad: z.number().positive().lt(90), geradeAbGrad: z.number().positive(),
  }).strict().refine(w => w.geradeAbGrad < w.drehenAbGrad, 'Beim Drehen braucht der Hinweis zwei getrennte Grenzen'),
  woerter: z.object({
    hieb: Uebungswort, rolle: Uebungswort, block: Uebungswort, naehern: Uebungswort,
    weiher: Uebungswort, drehen: Uebungswort, waten: Uebungswort, schwimmen: Uebungswort, ausstieg: Uebungswort,
  }).strict(),
  ohneAuftrag: z.array(z.string().min(1)),
  kleintier: z.object({ kreatur: z.string().min(1), vorlaufM: z.number().positive() }).strict(),
  stufe: z.number().int().min(1).max(40),
  rudelabstandM: z.number().positive(),
  uebungsradiusM: z.number().positive(),
}).strict();

// ------------------------------------------------------------ Gegenstände

/** D1576–D1580. Faktoren gegenüber dem Grundzeug, Wasser als zusätzliche Masse. */
export const Stoff = z.object({
  fundort: z.string().regex(/^[a-z0-9-]+$/).optional(),
  schritt: z.number().positive().max(1),
  rascheln: z.number().positive().max(3),
  geruch: z.number().positive().max(3),
  kaelte: z.number().positive().max(2),
  wasserKg: z.number().positive().max(5),
  saugenS: z.number().positive(),
  trocknenS: z.number().positive(),
  quelle: z.string().min(1),
}).strict();
export type Stoff = z.infer<typeof Stoff>;

/**
 * Was ein Gegenstand tut.
 *
 * Bewusst wenige Arten. Ein Beutel voller Varianten derselben Wirkung ist keine
 * Entscheidung, sondern Verwaltung — und die Regel des Projekts lautet, dass
 * Inhalt aus Entscheidungen besteht.
 */
export const GegenstandWirkung = z.discriminatedUnion('art', [
  /** Heilt einen Anteil der maximalen KP. */
  z.object({ art: z.literal('heilung'), anteil: z.number().min(0.05).max(1) }),
  /** Bringt einen ausgefallenen Kämpfer zurück, mit diesem Anteil KP. */
  z.object({ art: z.literal('wiederbelebung'), anteil: z.number().min(0.1).max(1) }),
  /** Entfernt Befall und Statusveränderungen. */
  z.object({ art: z.literal('reinigung') }),
  /** Erhöht die Fangchance um diesen absoluten Betrag. */
  z.object({ art: z.literal('fanghilfe'), bonus: z.number().min(0.05).max(0.6) }),
  /** Füllt Fokus auf. */
  z.object({ art: z.literal('fokus'), punkte: z.number().int().min(1).max(8) }),
  /**
   * Reinkultur-Komponente eines Regenten (D240): wirkt auf keinen Kämpfer, sondern wird am
   * Regentenort eingesetzt, wenn er besiegt ist (`spiel/heilung.ts`).
   */
  z.object({ art: z.literal('komponente') }),
  // ---- D393: Gegenstände, die nicht auf einen Kämpfer wirken (Gegenstände-und-Aufwertung v1) ----
  /** Aufwertungsmaterial der Schmiede, Stufe 1–4 (Vertrag `aufwertung-1..4`). */
  z.object({ art: z.literal('material'), stufe: z.number().int().min(1).max(4) }),
  /** Werkzeug der Fortbewegung (Traversal v2 §4, D391): hebt eine Grenze auf, sperrt nichts. */
  z.object({ art: z.literal('werkzeug'), faehigkeit: z.enum(['tauchen', 'klettern', 'gleiten', 'reiten']) }),
  /** Stärkt die Marke ausserhalb des Reinigens: so viel Läuterung beim Einsetzen an der Rast. */
  z.object({ art: z.literal('marke'), laeuterung: z.number().int().min(1).max(15) }),
  /** Zutat, die ein Bewohner verarbeitet: `flasche` (Schlucke/Stärke des Suds) oder `reinkultur`. */
  z.object({ art: z.literal('zutat'), fuer: z.enum(['flasche', 'reinkultur',
    // D400: `dauersud` = Bruchstück oder Bossteil eines dauerhaften Suds, `beigabe` = Kraut für die Flasche bis zur nächsten Rast.
    'dauersud', 'beigabe',
    // D410: Betriebsstoff eines Geräts (Gas, Kohlensäure, Batterie, Kalk).
    'geraet']) }),
  /** D400: Einsicht — Erfahrung aus Aufträgen, Linien und Orten, nie aus Kämpfen. Wird für Techniken ausgegeben. */
  z.object({ art: z.literal('erfahrung'), punkte: z.number().int().min(1).max(3) }),
  /** Kleidung, **ein** Platz. Seitwärts statt aufwärts: jedes Stück hat einen Preis. Werte sind Entwurf. */
  z.object({ art: z.literal('zeug'), werte: z.record(z.string(), z.number().gt(-1)), stoff: Stoff.optional() }),
  /** Fundwaffe: schaltet eine Waffe aus `content/waffen/` frei, ändert keinen Kampfwert. */
  z.object({ art: z.literal('waffe'), waffe: z.enum(['klinge', 'axt', 'speer']) }),
  /** Wissen mit Nutzen: Rezept, Karte, Schrift. `schaltet` nennt, was es öffnet (Tausch, Anzeige). */
  z.object({ art: z.literal('wissen'), form: z.enum(['rezept', 'karte', 'schrift']), schaltet: z.string().max(60) }),
  /** Schlüsselgegenstand: öffnet einen Ort oder eine Art von Verschluss. */
  z.object({ art: z.literal('zugang'), oeffnet: z.string().max(60) }),
]);

export const Gegenstand = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  name: z.string(),
  wirkung: GegenstandWirkung,
  nurAusruestung: z.literal(true).optional(),
  /** Im Kampf benutzbar? Manches wirkt nur draußen. */
  imKampf: z.boolean().default(true),
  /** Wie häufig er als Beute nach einem Sieg anfällt, 0…1. */
  beuteChance: z.number().min(0).max(1).default(0),
  beschreibung: z.string().max(200),
  kurzbeschreibung: z.string().min(1).max(100).optional(),
  /** D393: Es gibt ihn je Spielstand genau einmal (Werkzeug, Zeug, Wissen, Zugang, Fundwaffe). */
  einmalig: z.boolean().default(false),
  /** D393: Bleibt beim Tod als Bündel am Ort liegen (`spiel/oekonomie.ts` `todesverlust`). */
  liegtBeiTod: z.boolean().default(false),
  /** D393: Höchstens so viele im Beutel; ohne Angabe unbegrenzt. */
  traglast: z.number().int().min(1).max(99).optional(),
  /** D398: Gewicht eines Stücks in Kilogramm — Herleitung in Gegenstände-und-Aufwertung v1 §11. */
  gewicht: z.number().min(0).max(30).optional(),
}).refine(g => g.wirkung.art !== 'zeug' || !g.wirkung.stoff || (g.gewicht ?? 0) > 0,
  'Tragbarer Stoff braucht eine Trockenmasse')
  .refine(g => !(g.einmalig && g.liegtBeiTod), 'Einmaliges geht beim Tod nicht verloren')
  .refine(g => !['werkzeug', 'zeug', 'waffe', 'wissen', 'zugang'].includes(g.wirkung.art) || g.einmalig,
    'Werkzeug, Zeug, Fundwaffe, Wissen und Zugang sind einmalig')
  .refine(g => ['heilung', 'wiederbelebung', 'reinigung', 'fanghilfe', 'fokus'].includes(g.wirkung.art) || !g.imKampf,
    'nur Verbrauchsgüter sind im Kampf benutzbar');
export type Gegenstand = z.infer<typeof Gegenstand>;

// ------------------------------------------------- Belohnungen und Ökonomie (D393)

/**
 * Vertrag mit den Aufträgen (D392): Story und Quests vergeben Belohnungen als **Kategorie**,
 * `content/belohnungen.json` löst sie in Gegenstand und Menge auf (`spiel/belohnung.ts`).
 */
// Eine Liste, zwei Namen: der Auftrag (`lohn`, D392) und die Auflösung (D393) teilen sich LOHNKATEGORIEN.
export const BELOHNUNGS_KATEGORIEN = LOHNKATEGORIEN;
export type BelohnungsKategorie = Lohnkategorie;

/** Die Sprossen der Belohnungsleiter, klein nach gross. */
export const BELOHNUNGS_RAENGE = ['entdeckung', 'verborgener-ort', 'nebenaufgabe', 'figurenlinie',
  'optionaler-boss', 'regent'] as const;
export type BelohnungsRang = typeof BELOHNUNGS_RAENGE[number];

const Kennung = z.string().regex(/^[a-z0-9-]+$/);
const MengeJeRang = z.record(z.enum(BELOHNUNGS_RAENGE), z.number().int().min(0).max(12));

/** D907: Wo Kräuter wachsen. Die Stellen rechnet `tools/sammelstellen.ts` aus dem Gelände. */
export const Sammelstellen = z.object({
  /** Stellen je Kraut und Region, die das Werkzeug sucht, und ihr Mindestabstand. */
  jeRegion: z.number().int().min(1).max(20), abstandM: z.number().min(20),
  reichweiteM: z.number().min(1).max(5),
  /** Stück je Ernte; danach steht dort `nachRasten` Rasten lang nichts. */
  menge: z.number().int().min(1).max(10), nachRasten: z.number().int().min(1).max(20),
  /** D908: Stellen je Zutat für Dauersude; dort wächst ein Stück, einmal. */
  bruchstuecke: z.number().int().min(1).max(12),
  stellen: z.array(z.object({ id: Kennung, region: Kennung, gegenstand: Kennung, ort: z.tuple([z.number(), z.number()]), einmalig: z.literal(true).optional() })),
}).refine(d => new Set(d.stellen.map(s => s.id)).size === d.stellen.length, 'doppelte ID');
export type Sammelstellen = z.infer<typeof Sammelstellen>;

export const Belohnungen = z.object({
  /** Mengenware: ein Gegenstand, die Menge hängt an der Sprosse (0 = auf dieser Sprosse nicht vergeben). */
  mengen: z.record(z.enum(BELOHNUNGS_KATEGORIEN), z.array(z.object({
    gegenstand: Kennung,
    menge: MengeJeRang,
  })).min(1)),
  /** Unikate: je Region ein Vorrat, aus dem jedes Stück höchstens einmal vergeben wird. */
  unikate: z.record(z.enum(BELOHNUNGS_KATEGORIEN), z.record(Kennung, z.array(Kennung).min(1))),
  /** Was eine Sprosse bringt — Lesetabelle für Menschen und Prüfgrundlage für `validate`. */
  leiter: z.array(z.object({
    rang: z.enum(BELOHNUNGS_RAENGE),
    was: z.string().max(120),
    wiederholbar: z.boolean(),
    /** Mindestens ein Unikat? Dann gibt es dort nie nur Mengenware. */
    unikat: z.boolean(),
    kategorien: z.array(z.enum(BELOHNUNGS_KATEGORIEN)).min(1),
    regel: z.string().max(260),
  })).length(BELOHNUNGS_RAENGE.length),
}).refine(b => BELOHNUNGS_KATEGORIEN.every(k => (k in b.mengen) !== (k in b.unikate)),
  'jede Kategorie steht genau einmal: unter `mengen` oder unter `unikate`');
export type Belohnungen = z.infer<typeof Belohnungen>;

const Preis = z.record(Kennung, z.number().int().min(1).max(40));

/**
 * Die Aufwertungs-Ökonomie als Daten (D393, `docs/design/BRACHLAND_Gegenstaende-und-Aufwertung_v1.md`).
 * **Entwurf:** Das Spiel liest sie noch nicht; die Schmiede rechnet weiter nach D177
 * (`spiel/schmiede.ts`). `tools/oekonomiesim.ts` rechnet die Überschlagsrechnung daraus.
 */
export const Oekonomie = z.object({
  /** Setzung für die Zuflucht: volle Stunden des 24-Stunden-Spieltags. */
  wartestunde: z.object({
    morgen: z.number().int().min(0).lt(12),
    abend: z.number().int().min(12).lt(24),
  }).strict(),
  /** Achse Stahl: Kosten je Waffenstufe. Wirkung je Stufe bleibt `schmiede.ts` (`JE_STUFE`). */
  schmiede: z.array(z.object({ stufe: z.number().int().min(1).max(4), preis: Preis, vorschlag: z.boolean().default(false) })).min(3),
  /** Was ein Getöteter hinterlässt (D379: Material nur von Getöteten). */
  beute: z.object({
    tier: z.object({ gegenstand: Kennung, chance: z.number().min(0).max(1) }),
    mensch: z.object({ gegenstand: Kennung, menge: z.number().int().min(0).max(3) }),
    verhaerteter: z.object({ gegenstand: Kennung, menge: z.number().int().min(1).max(3) }),
    regent: z.object({ gegenstand: Kennung, menge: z.number().int().min(1).max(3) }),
  }),
  /** Achse Marke: Läuterung je Gereinigtem und die Stufen (Reinigen v1 §4, A5). */
  marke: z.object({
    laeuterung: z.object({ tier: z.number().int().min(1), verhaerteter: z.number().int().min(1), regent: z.number().int().min(1) }),
    schwellen: z.array(z.number().int().positive()).min(1).max(6)
      .refine(a => a.every((x, i) => i === 0 || x > a[i - 1]), 'Schwellen steigen'),
    fassungJeStufe: z.number().int().min(1).max(2),
    /** Ein Revier gilt als ruhig, wenn dieser Anteil der Eingriffe Reinigungen sind (A6) … */
    ruhigAb: z.number().gt(0).max(1),
    /** … und mindestens dieser Anteil der Tiere des Reviers gereinigt ist (D393: sonst unerreichbar oder geschenkt). */
    ruhigMindestens: z.number().gt(0).max(1),
    /** Rast im ruhigen Revier (ohne Zuflucht): füllt diesen Anteil der Fassung. */
    ruhigeRast: z.number().gt(0).max(1),
    /** Was ein ruhiges Revier einmalig hergibt. */
    ruhigesRevier: Preis,
  }),
  /** Die Sudflasche: füllt sich an der Rast, wächst über Zutaten. */
  flasche: z.object({
    /** Ort-ID des Bewohners, der sie ausbaut. */
    bei: Kennung,
    schlucke: z.object({ start: z.number().int().min(1), max: z.number().int().min(1), preis: Preis }),
    staerke: z.object({ start: z.number().gt(0).max(1), jeStufe: z.number().gt(0).max(0.3), stufen: z.number().int().min(1).max(4), preis: Preis }),
  }).refine(f => f.schlucke.max >= f.schlucke.start, 'max ≥ start'),
  /** Rezepte und Tausch in der Enklave: wer macht was woraus. */
  tausch: z.array(z.object({
    bei: Kennung.describe('Ort-ID eines Bewohners'),
    gibt: Preis, nimmt: Preis,
    /** Wissensgegenstand, der den Tausch erst öffnet. */
    braucht: Kennung.optional(),
    /** D902: Auftrag, der ihn ebenso öffnet, sobald er abgeholt ist. Nur zusammen mit `braucht`. */
    nach: Kennung.optional(),
    jeRast: z.boolean().default(false).describe('höchstens einmal je Rast in der Enklave'),
    /** D913: Ein einmaliges Stück. Wer es hat, bekommt es nicht noch einmal angeboten. */
    einmal: z.boolean().default(false),
  })),
  /**
   * D400 — Brauen: dauerhafte Sude heben einen Vitalwert, Beigaben färben die Flasche bis zur nächsten Rast.
   * Alle Wirkwerte sind Entwurf und berühren Kampfwerte; sie gelten erst nach Messung (Kampfbot).
   */
  brauen: z.object({
    /** D908: Wer die Dauersude kocht. */
    bei: Kennung,
    /** Was ein Boss hinterlässt — je nach Ausgang ein anderes Stück. */
    bossteil: z.object({ getoetet: Kennung, gereinigt: Kennung }),
    dauersude: z.array(z.object({
      id: Kennung, name: z.string().max(40),
      wert: z.enum(['leben', 'ausdauer']),
      plus: z.number().int().min(1).max(20),
      /** Höchstens so viele im ganzen Spiel. */
      hoechstens: z.number().int().min(1).max(20),
      preis: Preis,
      /** Welche Bossteile taugen. */
      bossteile: z.array(Kennung).min(1),
    })).min(1),
    beigaben: z.array(z.object({
      gegenstand: Kennung,
      wirkung: z.string().max(120),
      werte: z.record(z.string(), z.number()),
      dauerSek: z.number().int().min(10).max(900),
    })),
    /** So lange heilt ein Schluck mit `nachheilung` nach. */
    nachheilungSek: z.number().int().min(1).max(60),
    /** Plätze für Beigaben in der Flasche (eine Technik kann einen zweiten öffnen). */
    beigabePlaetze: z.number().int().min(1).max(2),
  }),
  wasserfunke: z.object({ bei: Kennung, nach: Kennung, preis: Preis, name: z.string().min(1), erstsatz: z.string().min(1) }),
  /** D912: Wo Axt und Speer herkommen (`src/spiel/fundwaffen.ts`): liegen an einem Ort oder sind Lohn eines Auftrags. */
  fundwaffen: z.object({ aufhebenM: z.number().min(1).max(10), waffen: z.array(z.object({ waffe: z.enum(['axt', 'speer']), gegenstand: Kennung,
    region: Kennung.optional(), ort: z.tuple([z.number(), z.number()]).optional(), auftrag: Kennung.optional() })
    .refine(f => !!(f.region && f.ort) !== !!f.auftrag, 'entweder Ort oder Auftrag')).length(2) }),
  /** D911: Bündel beim Tod (`src/spiel/buendel.ts`): Griffweite, Umkreis des Trägers, wann es wieder am Boden liegt. */
  tod: z.object({ aufhebenM: z.number().min(1).max(10), traegerM: z.number().min(50).max(600), liegtWiederNachRasten: z.number().int().min(1).max(10) }),
  /**
   * D400 — Erfahrung: Einsicht aus Figurenlinien, seit D909 auch je verborgenem Ort, je Auftrag, der auf einen anderen
   * folgt, und je Regent (`src/spiel/techniken.ts`). Nie aus Kämpfen gegen gewöhnliche Tiere.
   */
  erfahrung: z.object({ jeOrt: z.number().int().min(0).max(4), jeFolgeauftrag: z.number().int().min(0).max(4), jeRegent: z.number().int().min(0).max(4), jeLinie: z.number().int().min(1).max(4), linien: z.number().int().min(1).max(5) }),
  /** D400 — Folgen des Tötens, die über die Beute hinausgehen. */
  toeten: z.object({
    /** Ab diesem Anteil getöteter Tiere gilt ein Revier als leer. */
    leerAb: z.number().gt(0).max(1),
    /** Verhärtung: so viele neue Verhärtete je leergetötetem Revier wandern nach (Vorschlag). */
    verhaertungJeLeeremRevier: z.number().min(0).max(1),
  }),
  /**
   * D416 — Regeln, die an den Revieren hängen (`src/spiel/reviere.ts`). Die Schwellen für ruhig/leer stehen weiter
   * in `marke` und `toeten`; hier nur, was die Reviere zusätzlich brauchen.
   */
  reviere: z.object({
    /**
     * Wogegen „≥ `ruhigMindestens` der Tiere des Reviers“ und „leer ab `leerAb`“ gemessen werden: `bestand` = die
     * erwarteten Tiere des Reviers aus dem Vorkommen (`content/reviere/`), `begegnet` = die Tiere, denen man dort
     * begegnet ist (getötet + gereinigt + umgangen; so rechnete D393). Arbeitswert, Frage an Flo (A-38).
     */
    bezug: z.enum(['bestand', 'begegnet']),
    /**
     * Bei `begegnet`: Der Nenner ist mindestens dieser Anteil des Bestands. Ohne Boden machte ein einziger Griff ein
     * Revier ruhig und ein einziger Tod es leer (D393 hat genau das verworfen) — mit 0,25 braucht ein Revier mit 93
     * Tieren 6 Reinigungen für ruhig und 14 Getötete für leer.
     */
    mindestBestand: z.number().min(0).max(1).default(0),
    /**
     * D1804: Ab wann in einer Region nichts mehr nachwandert, weder Tiere noch Verhärtete. `sieg` = Regent besiegt,
     * `heilung` = Region geheilt (A-28 (5)). `sieg` gilt nur mit `?befallsende=1`. Kranke Tiere, die schon da sind, bleiben.
     */
    neuerBefallBis: z.enum(['sieg', 'heilung']).default('heilung'),
    /** D393/D399: Nachwachsen aus Nachbarrevieren, solange die Region nicht geheilt ist. Nie im selben Revier. */
    nachwachsen: z.object({
      /** So viele Rasten, nachdem im Revier getötet wurde, bis die ersten Tiere aus der Nachbarschaft kommen. */
      abRasten: z.number().int().min(1).max(20),
      /** Höchstens dieser Anteil der Getöteten kommt wieder („bis zur Hälfte“) — und nie mehr als dieser Anteil des Bestands. */
      anteil: z.number().gt(0).max(1),
      /** So viele Tiere je Rast und Revier, wenn eines nachwachsen darf. */
      jeRast: z.number().int().min(1).max(20),
    }),
  }).optional(),
  /** D403 — Baukasten: was ein Umbau (anderer Kopf und anderer Schaft) im Mittel kostet. Vorschlag. */
  baukasten: z.object({ umbau: Preis }).optional(),
  /** Überschlagsrechnung je Region: Umfang (Annahmen) und was einmalig in der Welt liegt. */
  regionen: z.record(Kennung, z.object({
    annahmen: z.object({
      begegnungen: z.number().int().positive(), tiere: z.number().int().positive(),
      rasten: z.number().int().positive(), verhaertete: z.number().int().nonnegative(),
      menschen: z.number().int().nonnegative(), reviere: z.number().int().positive(),
    }),
    einmalig: Preis,
  })),
});
export type Oekonomie = z.infer<typeof Oekonomie>;

// ------------------------------------------------------- Kartenzeichnungen (D916)

/** Was ein gefundenes Blatt in die Karte im Feldbuch einträgt (`content/kartenzeichnungen.json`). */
export const Kartenzeichnung = z.object({
  gegenstand: Kennung, region: Kennung, legende: z.string().min(1).max(40),
  kreuz: z.tuple([z.number(), z.number()]).optional(),
  linie: z.array(z.tuple([z.number(), z.number()])).min(2),
}).strict();
export type Kartenzeichnung = z.infer<typeof Kartenzeichnung>;

// ------------------------------------------------------- Reviere (D416)

/**
 * Ein Revier (D416): ein Stück Region, an dem ruhig/leer, das Aufladen der Marke an der Rast, die Stufe „vertraut“ des
 * Zählers, die Verhärtung und das Nachwachsen hängen. Die Fläche steht als Zellen im Revierraster der Karte
 * (`Revierkarte.raster`, ein Zeichen je Zelle). Erzeugt von `tools/reviere.ts`: Kerne von Hand, Grenzen gerechnet
 * (Weg mit Steigung nach Naismith, Wasser unter der Flutlinie langsamer). `tiere`, `flaecheKm2`, `hoehe`, `unterFlut`,
 * `zufluchten`, `verborgeneOrte`, `nachbarn` sind abgeleitet und werden von `validate` gegen das Raster geprüft.
 */
export const Revier = z.object({
  id: Kennung.describe('regionsweit eindeutig, mit Regionsvorsilbe (ADR-0020: Nachbarschaft darf über die Regionsgrenze gehen)'),
  zeichen: z.string().regex(/^[A-Za-z]$/).describe('Zeichen im Revierraster'),
  name: z.string().min(1).max(40),
  kern: z.tuple([z.number(), z.number()]).describe('Kern der Rechnung, Meter der Region (x Ost, z Süd)'),
  begruendung: z.string().min(1).max(400).describe('warum hier ein Revier: Tal, Hangstufe, Weg, Flutlinie'),
  zufluchten: z.array(Kennung).describe('Zufluchten (Orte mit `art: zuflucht`) in der Fläche'),
  verborgeneOrte: z.array(Kennung),
  flaecheKm2: z.number().positive(),
  unterFlut: z.number().min(0).max(1).describe('Anteil der Fläche unter der 499-m-Linie, im Œntal der trockene Talboden (D1772)'),
  hoehe: z.tuple([z.number(), z.number()]).describe('kleinste und grösste Zellhöhe, m ü. NN'),
  tiere: z.record(Kennung, z.number().int().min(0)).describe('erwartete Tiere je Kreatur aus `verteileKreaturen` (Seed 7)'),
  nachbarn: z.array(Kennung).min(1).describe('Reviere mit gemeinsamer Kante; später auch über die Regionsgrenze (ADR-0020)'),
}).strict();
export type Revier = z.infer<typeof Revier>;

export const Revierkarte = z.object({
  region: Kennung,
  erzeugt: z.string().min(1),
  raster: z.object({
    spalten: z.number().int().min(4).max(256),
    zeilen: z.number().int().min(4).max(256),
    /** Auflösung des Weltrasters, in dessen Zellen die Vorkommen-IDs (`kreatur:i:j`) stehen. */
    vorkommenRaster: z.number().int().min(2),
    /** Zeile für Zeile von Nord nach Süd, Zeichen von West nach Ost. */
    karte: z.array(z.string()),
  }).strict(),
  reviere: z.array(Revier).min(1),
}).strict().superRefine((k, ctx) => {
  if (k.raster.karte.length !== k.raster.zeilen) ctx.addIssue({ code: 'custom', path: ['raster', 'karte'], message: `${k.raster.karte.length} Zeilen statt ${k.raster.zeilen}` });
  k.raster.karte.forEach((z, i) => { if (z.length !== k.raster.spalten) ctx.addIssue({ code: 'custom', path: ['raster', 'karte', i], message: `${z.length} Zeichen statt ${k.raster.spalten}` }); });
  const zeichen = new Set<string>(), ids = new Set<string>();
  k.reviere.forEach((r, i) => {
    if (zeichen.has(r.zeichen)) ctx.addIssue({ code: 'custom', path: ['reviere', i, 'zeichen'], message: `Zeichen '${r.zeichen}' doppelt` });
    if (ids.has(r.id)) ctx.addIssue({ code: 'custom', path: ['reviere', i, 'id'], message: `Revier '${r.id}' doppelt` });
    zeichen.add(r.zeichen); ids.add(r.id);
  });
});
export type Revierkarte = z.infer<typeof Revierkarte>;

// ------------------------------------------------------- Waffen-Baukasten (D403, Entwurf)

/**
 * Ein Teil des Baukastens. Masse und Abmessung sind echte Grössen (kg, m) — daraus rechnet
 * `src/kampf/baukasten.ts` Trägheit, Schlagzeit, Wucht. `kraft`, `wendig`, `schneide`, `wucht` sind
 * **nicht** abgeleitet, sondern gesetzt (Zweihandgriff, Gegengewicht, Schneidenform); jedes Teil, das
 * einen davon ändert, sagt in `text`, warum.
 */
export const Waffenteil = z.object({
  id: Kennung,
  name: z.string().max(40),
  masse: z.number().positive().max(5).describe('Kilogramm'),
  laenge: z.number().positive().max(3).describe('Meter; Kopf: von der Schaftspitze bis zur Spitze/Schneide'),
  schwerpunkt: z.number().min(-0.2).max(1).default(0).describe('nur Kopf: Schwerpunkt vor der Schaftspitze, Meter'),
  kraft: z.number().min(0.8).max(1.3).default(1),
  wendig: z.number().min(0.8).max(1.3).default(1),
  schneide: z.number().min(0.7).max(1.3).default(1),
  wucht: z.number().min(0.7).max(1.3).default(1),
  /**
   * D407: Ausgleichsfaktor auf Schaden und Haltungsschaden — **Spielausgleich, keine Physik** (D404: Bestformen auf
   * ±5 % der Referenz-Kampfdauer). Gerechnet wie Schneide: Kopf × Schaft gegen die Referenzteile, die 1 tragen.
   */
  ausgleich: z.number().min(0.7).max(1.4).default(1),
  /** Was das Teil kostet (Gegenstand → Anzahl). */
  preis: z.record(Kennung, z.number().int().min(1).max(40)),
  /** Woher Masse und Länge stammen — Quelle oder „Überschlag“. */
  anker: z.string().max(280),
  text: z.string().max(200),
  /** Braucht eine eigene Pose oder einen eigenen Clip (z. B. zweite Hand am Griff). */
  brauchtPose: z.boolean().default(false),
  stumpf: z.boolean().optional(),
}).strict();
export type Waffenteil = z.infer<typeof Waffenteil>;

const Waffenfamilie = z.object({
  bewegung: z.enum(['schwung', 'stoss']),
  /** Anteil des Schafts vor der Griffhand (Klinge 0: der Griff *ist* die Hand; Axt 0,85; Speer 0,67). */
  vorHand: z.number().min(0).max(1),
  kopf: z.array(Waffenteil).min(2).max(5),
  schaft: z.array(Waffenteil).min(2).max(4),
  /** Der Bau, der die heutige Waffe ergibt. */
  referenz: z.object({ kopf: Kennung, schaft: Kennung }),
}).refine(f => f.kopf.some(t => t.id === f.referenz.kopf) && f.schaft.some(t => t.id === f.referenz.schaft), 'Referenzteile gibt es')
  // D407: Der Ausgleich ist gegen die Referenz gerechnet — die Referenzteile tragen keinen, sonst wäre die heutige Waffe verschoben.
  .refine(f => f.kopf.every(t => t.id !== f.referenz.kopf || t.ausgleich === 1) && f.schaft.every(t => t.id !== f.referenz.schaft || t.ausgleich === 1),
    'Referenzteile tragen den Ausgleich 1');

const Einsatz = z.object({
  name: z.string().min(1), zusatzKg: z.number().nonnegative(), breiteUm: z.number().positive(),
}).strict();

const Schmiedestufe = z.number().int().min(0).max(3);
const Werkstueck = z.object({
  kopf: Kennung, schaft: Kennung, bezahlt: Schmiedestufe, aktiv: Schmiedestufe,
}).strict().refine(w => w.aktiv <= w.bezahlt);
export type Werkstueck = z.infer<typeof Werkstueck>;
export const Werkstattstand = z.object({ klinge: Werkstueck, axt: Werkstueck, speer: Werkstueck }).partial().strict();
export type Werkstattstand = z.infer<typeof Werkstattstand>;

export const Waffenbaukasten = z.object({
  werkstatt: z.object({
    herkunft: z.string().min(1), erstsatz: z.string().min(1),
    fundhinweis: z.object({
      chitinspan: z.string().min(1), federstahl: z.string().min(1), haertling: z.string().min(1),
    }).strict(),
    einsatzrat: z.object({
      leichter: z.string().min(1), schneide: z.string().min(1), spitze: z.string().min(1), hammer: z.string().min(1),
    }).strict(),
    stufen: z.tuple([Einsatz, Einsatz, Einsatz, Einsatz]).refine(a => a[0].zusatzKg === 0 &&
      a.every((t, i) => !i || t.zusatzKg > a[i - 1].zusatzKg && t.breiteUm < a[i - 1].breiteUm)),
  }).strict(),
  physik: z.object({
    armTraegheit: z.number().positive().describe('kg·m², Arm um die Schulter'),
    armMasse: z.number().positive().describe('kg, was beim Stoss mitbewegt wird'),
    anteilEnergie: z.number().min(0).max(1).describe('Anteil der Schlagenergie an den Ausdauerkosten; der Rest ist Tragen'),
  }),
  familien: z.object({ klinge: Waffenfamilie, axt: Waffenfamilie, speer: Waffenfamilie }),
  /** Materialgüte: ersetzt die Waffenstufen (D177/D393). `guete` = Faktor auf Schaden und Haltungsschaden. */
  material: z.array(z.object({
    id: Kennung, name: z.string().max(40), stufe: z.number().int().min(0).max(4),
    guete: z.number().min(1).max(1.6), preis: z.record(Kennung, z.number().int().min(1).max(40)), text: z.string().max(200),
  })).min(2).refine(a => a.filter(m => m.guete === 1).length === 1, 'genau ein Material der Güte 1 (der heutige Stahl)'),
  /** Härtung: verschiebt zwischen Schneide und Wucht, ohne Summe zu heben. */
  haertung: z.array(z.object({
    id: Kennung, name: z.string().max(40), schneide: z.number().min(0.9).max(1.1), wucht: z.number().min(0.9).max(1.1), text: z.string().max(200),
  })).min(1).refine(a => a.filter(h => h.schneide === 1 && h.wucht === 1).length === 1, 'genau eine neutrale Härtung'),
  /** Zeug nach demselben Aufbau: Grundstück × Material × Futter. Nur Entwurf, keine Ableitung. */
  zeug: z.object({
    grundstuecke: z.array(z.object({ id: Kennung, gegenstand: Kennung, masse: z.number().positive().max(10), vorteil: z.string().max(120), nachteil: z.string().max(120) })).min(1),
    materialien: z.array(z.object({ id: Kennung, name: z.string().max(40), masseFaktor: z.number().min(0.5).max(2), vorteil: z.string().max(120), nachteil: z.string().max(120) })).min(1),
    futter: z.array(z.object({ id: Kennung, name: z.string().max(40), masse: z.number().min(0).max(3), vorteil: z.string().max(120), nachteil: z.string().max(120) })).min(1),
  }),
  /** Stufe 1, Gestalten: rein kosmetisch, ändert keinen Wert. */
  gestalten: z.array(z.object({ id: Kennung, name: z.string().max(40), ort: z.enum(['griff', 'schaft', 'kopf', 'zeug']), preis: z.record(Kennung, z.number().int().min(1).max(9)).optional(), text: z.string().max(160) })).min(1),
}).strict();
export type Waffenbaukasten = z.infer<typeof Waffenbaukasten>;

// ------------------------------------------------------- Waffenfamilien und Wirken (D405, Entwurf)

/**
 * Plan der Waffenfamilien (D404/D405). Spielbare Waffen stehen in `content/waffen/`.
 * Die Probe liefert nur die Körper für einen Vergleich mit einem vorhandenen Schlag.
 */
export const Waffenfamilienplan = z.object({
  familien: z.array(z.object({
    id: Kennung, name: z.string().max(40),
    status: z.enum(['bestand', 'entwurf', 'zurueckgestellt']),
    kapitel: z.number().int().min(1).max(5).optional(),
    art: z.enum(['nah', 'fern']),
    gefuehl: z.string().max(160),
    trennt: z.string().max(260),
    reinigen: z.string().max(200),
    /** Echtes Gewicht und Länge als Anker (D398) — mit Quelle oder „Überschlag“. */
    anker: z.object({ masse: z.string().max(40), laenge: z.string().max(40), quelle: z.string().max(260) }),
    /** Abweichung von der realen Vorlage, falls das Werkzeug real eine schlechte Waffe ist. */
    abweichung: z.string().max(260).optional(),
    clips: z.object({ vorhanden: z.array(z.string()), fehlen: z.array(z.string()) }),
    messung: z.string().max(200),
    erwerb: z.string().max(200),
    aufwand: z.enum(['S', 'M', 'L']),
    /** Baukasten-Familie, deren Formel und Teile sie teilt (`content/waffenteile.json`), falls es eine gibt. */
    baukasten: z.enum(['klinge', 'axt', 'speer']).optional(),
    probe: z.object({ kopf: Waffenteil, schaft: Waffenteil }).strict().optional(),
  }).strict().refine(f => !f.probe || (f.status === 'entwurf' && f.art === 'nah' && f.baukasten
    && f.clips.fehlen.length > 0 && f.probe.kopf.brauchtPose),
    'Probekörper gehören zu gesperrten Nahkampfentwürfen mit fehlender Bewegung')).min(3),
  /** Fernkampf als Entwurf: alle Zahlen ungeprüft, real verankert, Abweichung benannt (ADR-0019 Proposed). */
  fernkampf: z.object({
    waffen: z.array(z.object({
      id: Kennung, name: z.string().max(40),
      spannen: z.number().positive().describe('Sekunden bis schussbereit'),
      spannenReal: z.string().max(120),
      haltenJeSek: z.number().nonnegative().describe('Ausdauer je Sekunde im gespannten Zustand'),
      kosten: z.number().nonnegative().describe('Ausdauer je Schuss'),
      tempo: z.number().positive().describe('m/s Abgang'),
      schaden: z.number().positive(), haltungsschaden: z.number().nonnegative(),
      inBewegung: z.boolean(),
    }).strict()).min(1),
    geschosse: z.array(z.object({
      id: Kennung, name: z.string().max(40), fuer: z.array(Kennung).min(1),
      masse: z.number().positive().describe('Gramm'),
      schaden: z.number().min(0).max(2).describe('Faktor auf den Schaden der Waffe'),
      haltung: z.number().min(0).max(3).describe('Faktor auf den Haltungsschaden der Waffe'),
      traglast: z.number().int().min(1).max(40),
      wiederfinden: z.number().min(0).max(1),
      preis: z.record(Kennung, z.number().int().min(1).max(9)), ergibt: z.number().int().min(1).max(12),
      text: z.string().max(200),
    }).strict()).min(1),
    regeln: z.array(z.string().max(260)).min(3),
  }),
}).strict();
export type Waffenfamilienplan = z.infer<typeof Waffenfamilienplan>;

// ------------------------------------------------------- Gewicht spürbar machen (D420, nur Darstellung)

/**
 * D420: Kennzahlen, mit denen `src/kampf/gewicht.ts` aus Masse, Trägheit und Treffer-Impuls einer Waffe die
 * **Darstellung** ableitet — Trefferstopp, Kameraimpuls, Reaktion des Getroffenen, Ton, Nachschwung im Clip.
 * **Kein Kampfwert:** Fenster, Schaden, Haltungsschaden, Kosten, Rückstoss der Regel bleiben in
 * `content/waffen/` (D419). Jeder Block nennt `real` (mit „nicht belegt“, wo die Quelle fehlt), `warum` und
 * `quelle` (D398). Zeiten in Sekunden, Strecken in Metern, Massen in kg, Impulse in N·s.
 */
const GewichtBenannt = {
  real: z.string().min(1),
  warum: z.string().min(1),
  quelle: z.string().min(1),
};
const GewichtWaffe = z.union([
  /** Familie des Baukastens: Masse und Trägheit aus ihrem Referenzbau (`content/waffenteile.json`). */
  z.object({ baukasten: z.enum(['klinge', 'axt', 'speer']), zweihand: z.boolean() }).strict(),
  /** Ohne Baukastenteile: Werte aus dem Modell (`tools/waffenmodelle.py`, D414). */
  z.object({
    masse: z.number().positive().max(10),
    traegheit: z.number().positive().max(5).describe('kg·m² um die Griffhand'),
    kopfAbstand: z.number().positive().max(2).describe('Schwerpunkt des Blatts vor der Hand, m — Hebel des Impulses'),
    spitze: z.number().positive().max(3).describe('Spitze vor der Hand, m'),
    bewegung: z.enum(['schwung', 'stoss']),
    zweihand: z.boolean(),
    quelle: z.string().min(1),
  }).strict(),
]);
export const Gewicht = z.object({
  stand: z.string(),
  /** Wie der Arm die Waffe beschleunigt — die Baukasten-Formel (§3.2) in absoluten Einheiten. */
  physik: z.object({
    leistung: z.number().positive().max(3000).describe('W, einhändig'),
    zweihand: z.number().min(1).max(2).describe('Faktor auf die Leistung mit zwei Händen'),
    bogenGrad: z.number().positive().max(360).describe('Schwungwinkel bis zum Treffer'),
    stossWeg: z.number().positive().max(2).describe('m, Weg der Hände im Stoss'),
    bremsmoment: z.number().positive().max(500).describe('N·m, mit dem eine Hand die Waffe nach dem Treffer abfängt'),
    unterarm: z.number().positive().max(1).describe('m, Hebel, über den das Bremsmoment einen Stoss als Kraft abfängt'),
    ...GewichtBenannt,
  }).strict(),
  /** Je Waffenfamilie (`content/waffenfamilien.json`) der Körper der Waffe. */
  waffen: z.record(Kennung, GewichtWaffe),
  /** Masse der Getroffenen in kg (für die Reaktion: Δv = Impuls / Masse); `standard` für alles Ungenannte. */
  ziele: z.object({ standard: z.number().positive().max(2000), je: z.record(Kennung, z.number().positive().max(2000)), ...GewichtBenannt }).strict(),
  trefferstopp: z.object({
    min: z.number().min(0).max(0.2), max: z.number().min(0).max(0.2),
    impulsVon: z.number().nonnegative(), impulsBis: z.number().positive(),
    gebrochen: z.number().min(0).max(0.1).describe('s dazu, wenn die Haltung bricht'),
    toedlich: z.number().min(0).max(0.1).describe('s dazu beim tödlichen Treffer'),
    geblockt: z.number().min(0).max(1).describe('Faktor, wenn ein Block den Schlag fängt'),
    ...GewichtBenannt,
  }).strict().refine(t => t.min <= t.max, 'trefferstopp.min über max').refine(t => t.impulsVon < t.impulsBis, 'impulsVon nicht unter impulsBis'),
  kamera: z.object({
    gesetzt: z.object({ grund: z.number().nonnegative().max(0.2), jeImpuls: z.number().nonnegative().max(0.05), max: z.number().positive().max(0.3) }).strict(),
    erlitten: z.object({ grund: z.number().nonnegative().max(0.2), jeSchaden: z.number().nonnegative().max(0.05), max: z.number().positive().max(0.3) }).strict(),
    abklingen: z.object({ grund: z.number().positive().max(0.5), jeImpuls: z.number().nonnegative().max(0.05), max: z.number().positive().max(1) }).strict(),
    /** Anteil des Ausschlags in Schlagrichtung; der Rest ist Zittern wie bisher (D171). */
    richtung: z.number().min(0).max(1),
    ...GewichtBenannt,
  }).strict(),
  reaktion: z.object({
    neigungJeMps: z.number().nonnegative().max(200), neigungMax: z.number().nonnegative().max(60),
    versatzMax: z.number().nonnegative().max(0.5), dauer: z.number().positive().max(1),
    taumelGrund: z.number().nonnegative().max(45), taumelJeMps: z.number().nonnegative().max(200), taumelMax: z.number().nonnegative().max(60),
    ...GewichtBenannt,
  }).strict(),
  ton: z.object({
    referenz: Kennung.describe('Waffe mit Tonhöhe 1 und Pegel aus dem Grundwert'),
    schwungGrund: z.number().min(0).max(1), schwungJeMps: z.number().min(0).max(0.2),
    trefferGrund: z.number().min(0).max(1), trefferJeOktave: z.number().min(0).max(0.5),
    ...GewichtBenannt,
  }).strict(),
  /** Nachschwung und Erholung im Clip (Prüfung `tests/waffenclips.test.ts`): wie lange der Körper der Masse folgt. */
  clips: z.object({
    haltGrund: z.number().min(0).max(1), haltJeKg: z.number().min(0).max(1), haltMax: z.number().min(0).max(1),
    ...GewichtBenannt,
  }).strict(),
}).strict();
export type Gewicht = z.infer<typeof Gewicht>;

// ------------------------------------------------------- Clipmarken (D456, nur Darstellung)

/**
 * D456: Marken in den Clips der Spielfigur für Übergänge und Ketten (`content/clipmarken.json`) — gelesen von der
 * Laufzeit (D457) und von `tests/clipguete.test.ts`. **Kein Kampfwert:** Scheitel und Durchzug stehen hier nur noch
 * einmal neben `hieb` in `content/waffen/` (der Test hält beide gleich). Alle Zahlen sind **Bildnummern** bei
 * `bildrate` Bildern je Sekunde, gezählt wie die Schlüsselbilder in `tools/waffenclips.py` (Bild 1 = erstes Bild,
 * Clipzeit = Bild / `bildrate`).
 */
const Clipname = z.string().regex(/^[A-Z][A-Za-z0-9]*(_[A-Za-z0-9]+)+$/);
const Bild = z.number().int().min(1).max(400);
export const Clipmarke = z.object({
  /** Schlüssel aus `hut`, oder `koerper` für Clips ohne Waffenbezug. */
  waffe: z.string().regex(/^[a-z0-9-]+$/),
  art: z.enum(['hut', 'hieb', 'stoss', 'block', 'geraet', 'koerper']),
  /** `hut`: Bild 1 ist genau die Hut (Pose und Fusslage). `anlauf`: beginnt in einer Anlaufpose. `frei`: eigener Anfang. */
  beginn: z.enum(['hut', 'anlauf', 'frei']),
  /** `hut`: letztes Bild ist die Hut. `gehalten`: letztes Bild wird gehalten. `schleife`: Schleife. `liegt`: endet am Boden. */
  ende: z.enum(['hut', 'gehalten', 'schleife', 'liegt']),
  /** Letztes Bild des Clips. */
  bilder: Bild,
  /**
   * D460: eigene Bildrate eines gerechneten Clips (Gang, Lauf, Rolle …). Ein Clip mit diesem Feld beginnt bei 0 s:
   * Bild b liegt bei (b − 1) / bildrate — Schleifen ohne gehaltenes erstes Bild, schnelle Zyklen mit 48 Bildern/s.
   */
  bildrate: z.number().int().positive().max(120).optional(),
  /** Bild im Ausholen, ab dem ein geketteter Schlag beginnen darf (aus der Kettenpose des vorigen, ohne Hut). */
  einstieg: Bild.optional(),
  scheitel: Bild.optional(),
  durchzug: Bild.optional(),
  /** D782: Bild, in dem die Waffe beim Gegner ankommt (Bruchteile erlaubt). */
  kontakt: z.number().min(1).max(400).optional(),
  /** Kettenpose: erstes Schlüsselbild nach dem Durchzug — frühester Absprung in den nächsten Schlag. */
  kette: Bild.optional(),
  /** Letztes Schlüsselbild vor der Rückkehr in die Hut — bis hierher folgt der Körper der Masse. */
  halt: Bild.optional(),
  /** Welcher Fuss in der Kettenpose vorn steht. */
  vorn: z.enum(['links', 'rechts', 'gleich']).optional(),
}).strict().superRefine((m, ctx) => {
  const schlag = m.art === 'hieb' || m.art === 'stoss';
  for (const f of ['einstieg', 'scheitel', 'durchzug', 'kette', 'halt', 'vorn'] as const) {
    if (schlag && m[f] === undefined) ctx.addIssue({ code: 'custom', message: `${m.art} braucht ${f}`, path: [f] });
    if (!schlag && m[f] !== undefined) ctx.addIssue({ code: 'custom', message: `${f} nur bei hieb und stoss`, path: [f] });
  }
  if (m.kontakt !== undefined && !(schlag && m.kontakt >= m.scheitel! && m.kontakt <= m.durchzug!))
    ctx.addIssue({ code: 'custom', message: 'kontakt liegt zwischen scheitel und durchzug eines Schlags', path: ['kontakt'] });
  if (m.art === 'hut' && (m.beginn !== 'hut' || m.ende !== 'schleife')) ctx.addIssue({ code: 'custom', message: 'eine Hut beginnt als hut und endet als schleife' });
});
export const Clipmarken = z.object({
  stand: z.string().min(1),
  lies: z.string().min(1).describe('das Format in Worten — für Menschen und für die Laufzeit-Sitzung'),
  bildrate: z.number().int().positive(),
  /** Die eine Grundhaltung je Waffe (Schleifenclip). */
  hut: z.record(z.string().regex(/^[a-z0-9-]+$/), Clipname),
  clips: z.record(Clipname, Clipmarke),
}).strict().superRefine((d, ctx) => {
  for (const [w, h] of Object.entries(d.hut)) {
    if (d.clips[h]?.art !== 'hut') ctx.addIssue({ code: 'custom', message: `Hut ${h} von ${w} fehlt in clips oder ist keine hut`, path: ['hut', w] });
  }
  for (const [n, c] of Object.entries(d.clips)) {
    if (c.waffe !== 'koerper' && !d.hut[c.waffe]) ctx.addIssue({ code: 'custom', message: `Waffe ${c.waffe} hat keine Hut`, path: ['clips', n, 'waffe'] });
  }
});
export type Clipmarken = z.infer<typeof Clipmarken>;

/** D1335: Feder einer getragenen Last; Winkelgrenzen quer zum Körper und in ihn hinein, Hub im Riemen in m. */
const Traglastwerte = z.object({
  hz: z.number().positive().max(12), daempfung: z.number().positive().max(2), querGrad: z.number().positive().max(20), tiefGrad: z.number().positive().max(20),
  hubHz: z.number().positive().max(12), hubDaempfung: z.number().positive().max(2), hubMax: z.number().min(0).max(.05),
}).strict();

// D1463. DVA GARP 3.5.1 und sncc.ca jeweils aus Suchergebnis, Seite
// nicht selbst gelesen. Übrige Grenzen laut anatomie.json, jeweils
// Setzung, Auftrag kimodo23, ohne Beleg. Handwechsel aus kimodo24.
const quelleAnatomie=z.string().trim().min(1);
const umfang=(max=180)=>z.number().positive().max(max);
const segment={tempo:z.number().positive(),quelle:quelleAnatomie};
const wirbelgrenzen=z.object({...segment,beugen:umfang(),strecken:umfang(),drehen:umfang(),neigen:umfang()}).strict();
const fingerglied=z.object({...segment,grund:umfang(),mitte:umfang(),ende:umfang(),spreizen:umfang()}).strict();
const ruhedrehung=z.tuple([z.number(),z.number(),z.number(),z.number()])
  .refine(q=>Math.abs(Math.hypot(...q)-1)<1e-6,'Einheitsquaternion erforderlich');
const armBereich=z.tuple([umfang(150),umfang(150)]).refine(([von,bis])=>von<bis);
export const Anatomie=z.object({
  einheit:quelleAnatomie,beleg:quelleAnatomie,tempoquelle:quelleAnatomie,
  arbeit:z.number().positive().max(.6),dauer:z.number().positive().max(.5),scharnier:umfang(8),
  kopf:z.object({hilfe:umfang(15),quelle:quelleAnatomie,heben:umfang(45),senken:umfang(45),neigen:umfang(45),drehen:umfang(70),tempo:umfang(350)}).strict(),
  ausweichen:z.object({drehen:umfang(25)}).strict(),
  neutral:z.object({pelvis:ruhedrehung,spine_01:ruhedrehung,spine_02:ruhedrehung,spine_03:ruhedrehung,
    neck_01:ruhedrehung,Head:ruhedrehung}).strict(),
  mitbewegung:z.object({
    schulterAb:z.literal(60),schulterAnteil:z.literal(1/3),
    rumpf:z.tuple([z.literal('spine_01'),z.literal('spine_02'),z.literal('spine_03')]),
    blick:z.tuple([z.literal('spine_03'),z.literal('neck_01'),z.literal('Head')]),
    unterarm:z.tuple([z.literal('unterarm_mitte'),z.literal('unterarm_ende')]),quelle:quelleAnatomie,
  }).strict(),
  schulter:z.object({...segment,heben:umfang(),zurueck:umfang(50)}).strict(),
  ellbogen:z.object({...segment,beugen:umfang(150),achse:umfang(90)}).strict(),
  unterarm:z.object({...segment,ein:umfang(80),aus:umfang(80)}).strict(),
  tragen:z.object({klinge:umfang(90),axt:umfang(90),kopf:z.number().positive(),faust:z.number().positive(),schraeg:umfang(25),quelle:quelleAnatomie}).strict(),
  waffenarm:z.object({
    gang:armBereich,trab:armBereich,lauf:armBereich,sprint:armBereich,
    axt:z.number().min(.6).max(.8),klingeAb:umfang(35),klingeMin:umfang(60),axtMin:z.literal(25),axtMax:z.literal(65),
    neutral:umfang(15),blatt:umfang(55),stiel:umfang(20),
    versatz:z.object({klinge:z.tuple([z.number(),z.number()]),axt:z.tuple([z.number(),z.number()]),speer:z.tuple([z.number(),z.number()])}).strict(),
    radius:z.object({klinge:z.number().positive(),axt:z.number().positive(),speer:z.number().positive()}).strict(),
    eindringen:z.number().positive().max(.001),gehen:armBereich,nachlauf:z.number().min(0).max(.04),ausschlag:z.number().min(.8).max(.9),oberarm:z.number().min(.8).max(.9),speer:z.number().min(.5).max(.7),abGrad:umfang(20),zugabe:umfang(15),handwegLinks:z.number().min(.5).max(1.35),handweg:z.number().min(.5).max(1.478405546),schritt:z.number().min(.4),pendeln:umfang(15),seitentempo:umfang(200),
    umkehr:z.object({anteil:z.number().min(0).max(1),potenz:z.number().min(1).max(8)}).strict(),
    sprintAusschlag:z.object({klinge:z.number().min(.8).max(1.25),axt:z.number().min(.8).max(1.25),speer:z.number().min(.5).max(.7)}).strict(),quelle:quelleAnatomie,
  }).strict(),
  armfreiheit:z.object({radius:z.literal(.045),hub:z.literal(.10),schwenkLinks:umfang(900),schwenkRechts:umfang(600),speertiefe:z.literal(.20),handanteil:z.literal(1.2),vorlauf:z.literal(2),quelle:quelleAnatomie}).strict(),
  handwechsel:z.object({schlag:umfang(900),sonst:umfang(300),quelle:quelleAnatomie}).strict(),
  hand:z.object({...segment,beugen:umfang(70),strecken:umfang(60),daumen:umfang(20),kleinfinger:umfang(30)}).strict(),
  huefte:z.object({...segment,beugen:umfang(120),strecken:umfang(25),ab:umfang(45),an:umfang(30)}).strict(),
  knie:z.object({...segment,beugen:umfang(150)}).strict(),
  fuss:z.object({...segment,hoch:umfang(20),runter:umfang(45)}).strict(),
  ballen:z.object({...segment,heben:umfang(45)}).strict(),
  wirbel:wirbelgrenzen,hals:wirbelgrenzen,
  finger:fingerglied.extend({
    halbfaust:z.number().min(35).max(55),daumenLauf:umfang(90),
    sprint:z.array(umfang(90)).length(4),sprintquelle:quelleAnatomie,
    handhoehe:z.tuple([z.number().min(0),z.number().max(1)]).refine(([a,b])=>a<b),
    ringGriff:umfang(),anlegen:z.array(z.number().min(-30).max(30)).length(4),
    daumenAuf:umfang(90),laufquelle:quelleAnatomie,
  }),daumen:fingerglied,
}).strict();

/**
 * D457: Laufzeit der Bewegung (`content/figurlaufzeit.json`, gelesen von `src/figur/werte.ts`) — **nur Darstellung**:
 * Dauern der Übergänge je Art (Inertialisierung), Kopplung des Gangs ans Tempo, Fuss am Boden, Neigen, Drehkette,
 * Blick, Atem, Antwort auf erlittene Treffer. Kein Wert hier ändert eine Kampfregel oder ein Tempo.
 */
const sek = (max: number) => z.number().min(0).max(max);
const grad = (max: number) => z.number().min(0).max(max);
const Sprungaufnahme = z.object({
  clip: z.string().min(1), ab: sek(4), auf: sek(4), rate: z.number().min(.8).max(1.2),
  druck: sek(.2), aus: sek(.5),
}).strict().refine(s => {
  const flug = (s.auf-s.ab)/s.rate;
  return flug >= .45 && flug <= .55 && s.druck+flug < 2*3.2/9.81;
}, 'Sichtbarer Flug 0,45 bis 0,55 s innerhalb der Kimodo-Wurfbahn');
// 60-Hz-Schnitt einschließlich der 0,2 s Auslauf nach der Kampfphase.
const rollenbilder = BEWEGUNG_ROH.ausweichen.kimodo * 60;
const Tragevektor = z.tuple([z.number(),z.number(),z.number()]);
const Rueckenlage = z.object({ mitte:Tragevektor, dir:Tragevektor.refine((v)=>v[1]>0) }).strict();
const gelenkform = z.object({ zuwachs: z.number().min(0).max(.3) }).strict();
const scharnier = gelenkform.extend({ zone: z.number().positive().max(.25), spitze: z.number().min(0).max(.02) });
const raumvektor = z.tuple([z.number(), z.number(), z.number()]);
const handachsen = z.object({
  ort: raumvektor, richtung: raumvektor, innen: raumvektor, finger: z.number().min(0).max(1.5),
}).strict();
function handebene({ richtung: [x, y, z], innen: [a, b, c] }: z.infer<typeof handachsen>) {
  return Math.hypot(y * c - z * b, z * a - x * c, x * b - y * a) > .001;
}
const handlage = handachsen.refine(handebene, 'Handachsen bestimmen keine Ebene');
const stuetzarm = z.object({ schulterVor: grad(35), senken: grad(10), pol: z.number().positive().max(3) }).strict();
const abmessung = z.number().positive().max(3);
const Armweite = z.object({ oberGrad: grad(35), unterGrad: z.number().min(-35).max(35), handEinGrad: grad(35), auswaertsGrad: grad(35) }).strict();

/** D1840. Ein Stoff pro Bahn. Die Richtungswerte gelten für eine quadratische Masche. */
export const Stoffwert = z.object({
  masse: z.number().positive().describe('Flächenmasse trocken in kg/m²'),
  biegelaenge: z.number().positive().describe('Kragverfahren nach DIN 53362, m'),
  laengs: z.number().positive().describe('Kette, N/m'),
  quer: z.number().positive().describe('Schuss, N/m'),
  schraeg: z.number().positive().describe('Diagonale, N/m'),
  daempfung: z.number().nonnegative().describe('Dämpfungsrate in 1/s'),
  reibungStoff: z.number().nonnegative(),
  reibungLeder: z.number().nonnegative(),
  dicke: z.number().positive().describe('Wirksame Kontaktdicke in m'),
}).strict();
export type Stoffwert = z.infer<typeof Stoffwert>;

const Saumkette = z.object({
  zahl: z.number().int().positive(), ansatz: z.number().positive(), saum: z.number().positive(), weg: z.number().positive(),
}).strict();
export const StoffgangDaten = z.object({
  radienM: z.object({ schenkel: z.number().positive(), oberarm: z.number().positive(), becken: z.number().positive(), rumpf: z.number().positive() }),
  kontakt: z.string().min(1),
  herkunft: z.string().min(1),
  kettenQuelle: z.string().min(1),
  ruecklaufS: z.object({ jacke:z.number().positive(), hemd:z.number().positive(), tuch:z.number().positive() }).strict(),
  festM: z.number().min(.08),
  hemdMehr: z.number().min(0).max(1),
  ketten: z.object({
    huefte: Saumkette.extend({ zahl: z.number().int().min(10).max(12) }),
    tuch: Saumkette.extend({ zahl: z.literal(8) }),
    kapuze: Saumkette.extend({ zahl: z.literal(1) }),
  }).strict().refine(k=>Object.values(k).every(v=>v.ansatz-v.saum>v.weg)),
  tascheKg: z.number().positive(),
  widerstand: z.number().positive().describe('Widerstandsbeiwert der angeströmten Fläche'),
  nassZuschlag: z.number().min(0).max(.4),
  naeheM: z.number().positive().max(15),
  stoffe: z.object({
    feldjacke: Stoffwert, schultertuch: Stoffwert, kapuze: Stoffwert,
    leinenhemd: Stoffwert, hose: Stoffwert, strick: Stoffwert,
  }).strict(),
}).strict();
export type StoffgangDaten = z.infer<typeof StoffgangDaten>;

export const Figurlaufzeit = z.object({
  stoffschatten: z.object({
    herkunft: z.string().min(1),
    ton: z.tuple([z.number().positive(), z.number().positive(), z.number().positive()]),
    sonnenanteil: z.number().positive().describe('Verhältnis der direkten diffusen zur indirekten Leuchtdichte, ab dem die Korrektur ausläuft'),
  }).strict(),
  stoffgang: StoffgangDaten,
  standbewegung: z.object({
    herkunft: z.string().min(1), wechsel: z.number().min(8).max(20), weg: z.number().positive().max(.04),
    kippen: grad(2), atem: grad(2), blick: grad(25), vorlage: grad(20), wischen: z.number().min(0).max(.08),
    griffe: z.object({ tresen: handlage, strickjacke: handlage, guertel: handlage, schuerze: handlage,
      werkbank: handlage, feile: handlage, vorWeste: handlage }).strict(),
    platte: z.object({ hoehe: abmessung, mitte: abmessung, tiefe: abmessung, breite: abmessung }).strict(),
    feile: z.object({ x: abmessung, z: abmessung, heft: abmessung, breite: abmessung, hoehe: abmessung,
      rundung: abmessung, blatt: abmessung, blattbreite: abmessung, dicke: abmessung }).strict(),
    stuetze: z.object({ l: stuetzarm, r: stuetzarm }).strict(),
    standbein: z.number().min(0).max(.04), armoeffnung: grad(5), ruhefinger: z.number().min(.5).max(1.2),
  }).strict(),
  gelenke: z.object({
    herkunft: z.string().min(1), nah: z.number().positive().max(30), ausblenden: z.number().positive(),
    pruefGrad: z.number().positive().max(150), flaechenreserve: z.number().positive().max(.5),
    ellbogen: scharnier, knie: scharnier.extend({ verjuengung: z.number().min(0).max(.3), rundung: z.number().positive() })
      .refine(k => k.rundung <= k.zone, 'Rundung reicht über die Kniezone hinaus'),
    schulter: gelenkform, huefte: gelenkform, hand: gelenkform,
  }).strict().refine(g => g.ausblenden <= g.nah, 'Ausblendstrecke länger als Nahbereich'),
  stand: z.string(),
  /** Sekunden, über die der Versatz zur neuen Pose abklingt, je Übergangsart. */
  uebergang: z.object({
    /** D1333, nur `?kampfschritte=1`: Beine beim Hieb aus dem Lauf, ein kurzer Schritt statt eines Rucks. */
    laufHiebBeine: sek(0.4),
    standard: sek(0.5), gang: sek(0.5), hutHieb: sek(0.3), kette: sek(0.3), hiebHut: sek(0.5), abbruch: sek(0.3),
    rolle: sek(0.3), rolleEnde: sek(0.5), treffer: sek(0.3), trefferEnde: sek(0.5), block: sek(0.3), fall: sek(0.5),
    luft: sek(0.3),
  }).strict(),
  kimodo: z.object({
    ausweichschritt: z.object({
      folgeHub: z.number().positive(), folgeWinkel: z.number().positive(),
      bindung: z.object({
        drehzeit: z.number().positive(),
        rumpf: z.object({ seite: sek(.45), schraeg: sek(.45), zurueck: sek(.45) }).strict(),
        vorgriff: z.number().min(0).max(1),
        neigung: z.object({
          seite: z.number().int().positive(), schraeg: z.number().int().positive(), radius: z.number().int().positive(),
        }).strict(),
        schlussfaktor: z.number().min(1), hebel: z.number().positive().max(1),
        flug: z.object({
          seite: z.array(z.number().nonnegative()).length(13),
          schraeg: z.array(z.number().nonnegative()).length(19),
        }).strict(),
      }).strict(),
      nachlauf: z.object({
        flug: z.number().positive(), ruhe: z.number().positive(), zuwachs: z.number().nonnegative(), ende: sek(.45),
      }).strict(),
      schliessen: z.object({
        seite: z.object({ weg: z.number().positive(), hub: z.array(z.number().nonnegative()).length(13) }).strict(),
        schraeg: z.object({ weg: z.number().positive(), hub: z.array(z.number().nonnegative()).length(13) }).strict(),
        zurueck: z.object({ weg: z.number().positive(), hub: z.array(z.number().nonnegative()).length(13) }).strict(),
      }).strict(),
      schaft: z.object({
        klinge: z.tuple([z.number().negative(),z.number().positive()]),
        axt: z.tuple([z.number().negative(),z.number().positive()]),
        speer: z.tuple([z.number().negative(),z.number().positive()]),
      }).strict(),
      rumpf: z.number().positive(),
      welt: z.object({
        tempo: z.number().positive(), beschleunigung: z.number().positive(),
        hub: z.number().positive(), glied: z.number().positive(),
      }).strict(),
      ein: z.number().min(.06).max(.1), seitGrad: grad(45), anschluss: sek(.45), aus: z.number().min(.3).max(.45), spiel: z.number().positive(),
      seite: z.tuple([z.number(),z.number(),z.number()]),
      schraeg: z.tuple([z.number(),z.number(),z.number()]),
      zurueck: z.tuple([z.number(),z.number(),z.number()]), warum: z.string().min(1),
    }).strict(),
    scheide: z.object({
      leder: z.number().min(.003).max(.004), spiel: z.number().min(.001).max(.002),
      riemen: z.number().min(.01).max(.014), stich: z.number().min(.009).max(.013), warum: z.string().min(1),
    }).strict(),
    tragen: z.object({
      tasche: z.object({ mitte: Tragevektor, drehGrad: z.number().min(-180).max(180),
        neigung: grad(45), jacke: z.number().int().nonnegative(),
        woelbung:z.object({ breite:z.number().positive(), tiefe:z.number().positive() }).strict() }).strict(),
      klinge: z.object({
        mitte: z.tuple([z.number().negative(), z.number().positive(), z.number().positive()]),
        dir: z.tuple([z.number(), z.number().negative(), z.number().positive()]),
        auf: z.number().positive().max(.3), drehGrad: grad(180), spielGrad: grad(9),
        drehfeder: z.number().positive(), hubfeder: z.number().positive(),
        knoechelAb: z.number().positive().max(.8), knoechelVoll: z.number().positive(), knoechelHinten: z.number().positive().max(.3), auslenkungGrad: grad(25),
        leerGrad: grad(8), leerBogenGrad: grad(15), leerHinten:z.number().positive(), leerQuelle: z.string().min(1),
        hubMax: z.number().positive(), knauf: z.number().positive(), radius: z.number().positive(),
        spiel: z.number().positive(), kippen: z.number().positive(), zug: z.number().positive(),
        stau: z.object({ bein: z.tuple([z.number(),z.number()]), knauf: z.tuple([z.number(),z.number()]),
          hub: z.number().positive(), kippen: z.number().positive() }).strict(),
        saum: z.object({ knauf: z.tuple([z.number(),z.number()]), hub: z.number().positive(), druck: z.number().positive().max(1) }).strict(),
        zugAb: z.number().positive(), zugVoll: z.number().positive(), freiAb: z.number().positive(), freiVoll: z.number().positive(),
      }).strict().refine(k=>k.knoechelVoll<k.knoechelAb && k.zugVoll<k.zugAb && k.freiAb<k.freiVoll),
      axt: Rueckenlage, speer: Rueckenlage,
      brenner: z.object({
        griff: Tragevektor, rohr: Tragevektor.refine(v=>v[0]>0 && v[1]<0),
        drehGrad: z.number().min(-180).max(180), bogen: z.number().positive().max(.4),
      }).strict(),
      warum: z.string().min(1),
    }).strict(),
    jacke: z.object({ mehrweite: z.number().positive().max(.07), rumpf: z.number().positive().max(.021), aermel: z.number().positive().max(.013), seitlich: z.number().positive().max(.06), medianGrad: grad(6), drehGrad: grad(15),
      luft: z.object({ lauf: z.tuple([z.number().min(0).max(10), z.number().min(0).max(10)]), sprint: z.tuple([z.number().min(0).max(12), z.number().min(0).max(12)]), max: grad(16), halten: sek(3), loesen: z.number().positive().max(30), feder: z.number().positive().max(40), warum: z.string().min(1) }).strict(),
      warum: z.string().min(1) }).strict(),
    gelenke: z.object({
      ebene: grad(12), spitze: grad(15), seite: grad(12), senken: grad(50), heben: grad(25), ballen: grad(45),
      elle: grad(150), drall: grad(80), schritt: grad(8), warum: z.string().min(1),
    }).strict(),
    sprung: z.object({
      langsamBis: z.number().positive().max(3), senken: z.number().positive().max(3.6), ein: sek(.2), fall: sek(.5),
      stand: Sprungaufnahme, langsam: Sprungaufnahme, lauf: Sprungaufnahme, warum: z.string().min(1),
    }).strict(),
    bereit: z.object({
      versatz: z.number().positive().max(.2), senken: z.number().positive().max(.08),
      seit: z.number().positive().max(.45), vor: z.number().positive().max(.3), tief: z.number().positive().max(.55),
      neigung: z.object({ klinge: grad(65), axt: grad(70), speer: grad(15) }).strict(),
      halbwert: sek(.1), weg: z.number().positive().max(1), wechsel: sek(.3),
      /** Längste Blende von Körper, Armen und Axt in den Hieb, höchstens so lang wie dessen Vorlauf. */
      wechselAxt: z.number().min(.15).max(.6),
      nachsatz: z.object({ weite: z.number().min(.05).max(.18), ab: z.number().nonnegative(), dauer: z.number().positive(), hub: z.number().positive().max(.08) }).strict(), auslauf: z.number().min(.25).max(.4), weichGrad: z.number().min(0).max(5), grenze: z.number().positive().max(7.2), warum: z.string().min(1),
    }).strict(),
    antritt: z.object({
      aufschub: sek(.03), hubBeschleunigung: z.number().positive().max(150),
      anschluss: z.object({
        nachlauf: z.number().int().min(0).max(21), nachlaufSprint: z.number().int().min(0).max(21),
        aufsatzSprint: z.number().min(0).max(10),
        vorlaufLauf: z.number().min(-10).max(10), vorlaufSprint: z.number().min(-10).max(10), vorlaufGrob: z.number().min(0).max(1),
      }).strict(),
      ausklangAbsprung: z.number().positive().max(.1),
      drehreserve: z.number().min(0).max(.05), sprintreserve: z.number().min(0).max(.05),
      druck: z.tuple([z.number().positive().max(1.25), z.number().positive().max(1.25)]),
      versatz: z.number().min(0).max(4),
      vorlauf: z.number().min(0).max(10), stand: z.number().min(0).max(12), beschleunigung: z.number().positive(), weganteil: z.literal(1), vorgriff: z.number().min(-.1).max(.1),
      rateMin: z.number().min(.75).max(1), rateMax: z.number().min(1).max(1.2),
      kniereserve: z.number().positive().max(.1), drehBeschleunigung: z.number().positive(),
      abbruch: sek(.5),
      hubTempo: z.number().positive().max(1.5), warum: z.string().min(1),
    }).strict(),
    rolle: z.object({
      einstieg: z.number().positive().max(.4),
      zeiten: z.array(z.tuple([z.number().min(0).max(rollenbilder+12),z.number().min(0).max(160)])).min(2)
        .refine(a => a[0][0] === 0 && a.at(-1)![0] === rollenbilder+12 && a.every(([t,b],i) =>
          !i || t > a[i-1][0] && b > a[i-1][1] && (b-a[i-1][1]) <= 2.2*(t-a[i-1][0])+1e-9),
        'Rollzeit bis zum Ende des Auslaufs, Aufnahme höchstens 2,2-fach'),
      wegMax: z.number().min(.116).max(.12), vorlast: z.number().min(0).max(.04),
      auftritt: z.number().min(1).max(rollenbilder), bindung: z.number().positive().max(6),
      vorgriff: z.number().positive().max(.8), tiefe: z.number().positive().max(.6),
      aufstieg: z.number().positive().max(3), bogen: z.number().positive().max(.2), loesen: z.number().int().min(1).max(12),
      stange: z.number().positive().max(.25), hammer: z.number().positive().max(.15),
      seite: z.number().positive().max(.12), schulter: sek(.65),
      eng: z.number().min(0).max(.2), schraegGrad: grad(75), neigungGrad: grad(25),
      hubMax: z.number().positive().max(.06), anlegen: sek(.2), warum: z.string().min(1),
    }).strict(),
    stand: z.object({
      breite: z.number().min(.2).max(.32), ausGrad: grad(20), versatz: z.number().min(.02).max(.055),
      senken: z.number().positive().max(.04), kippenGrad: grad(5), schulterGrad: grad(18), abGrad: grad(15),
      armGrad: z.number().min(-15).max(10), elleGrad: z.number().min(15).max(25), ferseGrad: grad(12),
      warten: z.tuple([z.number().min(8),z.number().max(15)]).refine(([a,b])=>a<=b),
      wechsel: z.tuple([z.number().min(1),z.number().max(1.5)]).refine(([a,b])=>a<=b),
      schwanken: z.number().min(0).max(.004),
      schwankzeit: z.tuple([z.number().min(1),z.number().max(6)]).refine(([a,b])=>a<=b),
      atemGrad: grad(4), erholung: z.number().min(5).max(8), warum: z.string().min(1),
    }).strict(),
    sprint: z.object({
      weganteil: z.number().positive().lt(1), mitte: sek(1), tempo: z.number().positive().max(10), taktMax: z.number().positive().max(235),
      aufsatzGrad: z.number().positive().max(45),
      gegenseite: z.number().min(0).max(.5), armAbGrad: z.number().positive().max(22),
      stuetze: sek(.3), loesen: sek(.2), vor: z.number().min(-.05).max(.1), hoch: z.number().min(0).max(.03),
      ballenVor: z.number().min(-.05).max(.1), spur: z.number().min(0).max(.12),
      binden: z.number().positive().max(1), knieAnteil: z.number().min(0).max(1), frei: sek(.3), vorlageGrad: z.number().min(0).max(15),
      glaettung: z.object({
        arme: z.number().int().positive(), ellen: z.number().int().positive(),
        rollen: z.number().int().positive(), nicken: z.number().int().positive(), hebel: z.number().positive(), waffenarm: z.number().min(0).max(1),
        schuh: z.tuple([z.number().min(0).max(1), z.number().min(0).max(1)]),
      }).strict(),
      beine: z.object({ ruck: z.number().positive(), beschleunigung: z.number().positive(), gegenseite: z.number().min(0).max(.5), knoechel: z.number().positive(), knie: z.number().positive(), schenkel: z.number().positive(), warum: z.string().min(1) }).strict(),
      schwung: z.object({
        abstand: z.tuple([z.number().positive(),z.number().positive()]),
        loesen: sek(.1), halt: sek(.1), angleichen: sek(.1),
      }).strict(),
      beschleunigen: z.object({
        frei: sek(1), ausklang: sek(.5), loesen: sek(.1), vorgriff: z.number().positive(),
      }).strict(),
      bremsen: z.object({
        aufsatz: z.tuple([sek(.25),sek(.25)]), einzug: sek(.2), loesen: z.tuple([sek(.1),sek(.1)]),
        knie: z.tuple([z.number().min(0).max(1),z.number().min(0).max(1)]),
        hub: z.number().positive().max(1), warten: z.number().positive(), beschleunigung: z.number().positive().max(1),
      }).strict(),
      warum: z.string().min(1),
    }).strict(),
    kopf: z.object({ hals: z.number().min(0).max(1), vorGrad: z.number().min(-30).max(40), halbwert: sek(0.5),
      warum: z.string().min(1) }).strict(),
    lauf: z.object({
      haltung: z.object({
        vorGrad: z.number().min(0).max(10), schulterGrad: z.number().min(0).max(30),
        tiefGrad: z.tuple([z.number().min(0).max(15), z.number().min(0).max(15)]),
        blickGrad: z.tuple([z.number().min(-15).max(15), z.number().min(-15).max(25)]), spiegeln: z.tuple([z.number().min(0).max(1), z.number().min(0).max(1)]), hand: z.number().min(0).max(1),
        seed: z.number().int(), schritt: z.number().min(0).lt(.04),
        periode: z.object({schritt: z.number().min(2)}).strict(),
        anlauf: z.number().positive().max(2), auslauf: z.number().positive().max(2),
        // Halbe Breite des Mittels über den Armschwung in der Wende, in Doppelschritten.
        wende: z.number().min(0).max(.15),
        warum: z.string().min(1),
      }).strict(),
      vorlage: z.object({
        schulterbreite: z.number().positive(), oberarm: z.tuple([z.number().positive(), z.number().positive()]),
        warum: z.string().min(1),
      }).strict(),
      mitten: z.tuple([z.number(), z.number(), z.number(), z.number()]), mitteKim: z.number().min(0).max(24),
      stand: z.number().min(.15).max(.19), sohle: z.number().min(0).max(.05),
      // Höhe der Sohle in m, ab der der Fuß den Boden loslässt.
      abheben: z.number().min(0).max(.02),
      // Erster Aufsatz nach der Wende: Höhe des freien Ballens in m und
      // Sinktempo in m/s.
      aufsatz: z.object({ hoch: z.number().min(0).max(.03), tempo: z.number().positive().max(1) }).strict(),
      ab: z.number().min(.8).max(1), hang: z.number().positive().max(.5),
      grenzeGrad: z.number().positive().max(6), ruhe: z.number().positive().max(.5),
      nachgeben: z.number().positive().max(.05), warum: z.string().min(1),
    }).strict(),
    schrittFaktor: z.number().min(1).max(1.4),
    wendeGrad: z.number().min(90).max(180),
    // Dauer in s, in der die Wende aus dem Stillstand anläuft.
    kehranlauf: z.number().positive().max(.3),
    vorschau: z.number().positive().max(.5), beckenHalbwert: z.number().positive().max(.5),
    beckenTempo: z.number().positive().max(.75), beckenBeschleunigung: z.number().positive().max(30),
    winkelTempo: z.number().positive().max(4*Math.PI), winkelBeschleunigung: z.number().positive().max(150),
    kniereserve: z.number().positive().max(.1),
    abrollenMax: z.number().positive().max(Math.PI/2),
    beckenWarum: z.string().min(1),
    wendefreiheit: z.number().positive().max(.1),
    wendeBallen: z.array(z.tuple([z.number().int().nonnegative(), z.number().int().nonnegative(),
      z.union([z.literal(2), z.literal(8)])]).refine(([von, bis]) => von <= bis)),
    halbwert: sek(0.5),
    kippVor: z.number().min(0).max(1), kippZurueck: z.number().min(0).max(1),
    segmente: z.array(z.tuple([z.string(), z.string(), z.number().positive()])).refine(
      teile => Math.abs(1 - teile.reduce((m, [a, , f]) => m + f * (a.endsWith('_') ? 2 : 1), 0)) < 1e-6,
      'Massenanteile müssen zusammen eins ergeben'),
    warum: z.string().min(1),
  }).strict(),
  gang: z.object({
    gehen: z.number().positive().max(4).describe('m/s des Geh-Clips bei Rate 1, Rückfall, wenn die Messung am Clip nichts ergibt'),
    rennen: z.number().positive().max(12).describe('m/s des Lauf-Clips bei Rate 1, Rückfall'),
    rateMin: z.number().positive().max(1), rateMax: z.number().min(1).max(3),
    weiteMin: z.number().positive().max(1).describe('kleinste Schrittweite gegen den Clip'),
    weiteMax: z.number().min(1).max(2).describe('grösste Schrittweite gegen den Clip — darüber reicht das Bein nicht'),
    standHoehe: z.number().positive().max(0.2).describe('m über dem tiefsten Punkt der Fussbahn, bis zu denen ein Fuss als stehend gilt'),
    /** D461: Gangarten der Spielfigur, aufsteigend — je zwei Nachbarn werden nach Tempo gemischt (`gangStufen`). */
    stufen: z.array(z.object({
      clip: z.string().min(1),
      tempo: z.number().positive().max(12).describe('m/s bei Rate 1, Rückfall, wenn die Messung am Clip nichts ergibt'),
    }).strict()).min(2).max(4).refine(s => s.every((x, i) => i === 0 || x.tempo > s[i - 1].tempo), 'Gangarten aufsteigend nach Tempo'),
    /** D1331: dieselben Gangarten aus echten Aufnahmen (Vorgabe seit D1334). Ein Clip trägt mehrere, verschiedene Doppelschritte. */
    aufnahmen: z.array(z.object({
      clip: z.string().min(1),
      tempo: z.number().positive().max(12).describe('m/s bei Rate 1, Rückfall, wenn die Messung am Clip nichts ergibt'),
      zyklen: z.number().int().min(1).max(8).describe('Doppelschritte im Clip'),
    }).strict()).min(2).max(4).refine(s => s.every((x, i) => i === 0 || x.tempo > s[i - 1].tempo), 'Gangarten aufsteigend nach Tempo'),
    /** D461: Sohle der Hauptfigur im Rahmen Knöchel → Ballen (vor) und senkrecht dazu (hoch), für die Messung am Aufstandspunkt. */
    sohle: z.object({
      ferseVor: z.number().min(-0.2).max(0.2), ferseHoch: z.number().min(-0.2).max(0),
      ballenVor: z.number().min(-0.2).max(0.2), ballenHoch: z.number().min(-0.2).max(0),
      toleranz: z.number().positive().max(0.03).describe('m über dem tiefsten Punkt, bis zu denen ein Aufstandspunkt als aufliegend gilt'),
    }).strict(),
    wechselAb: z.number().positive().max(1).describe('D461: springt die Mischung der Gangarten in einem Bild um mehr als diesen Anteil (das Tempo der Regel springt), klingt der Wechsel als Übergang ab'),
    warum: z.string().min(1),
  }).strict().refine(g => g.gehen < g.rennen, 'gehen muss langsamer sein als rennen'),
  fuss: z.object({
    standHoehe: z.number().positive().max(0.2), haltMax: z.number().positive().max(0.3),
    loesen: z.number().positive().max(0.5), neigungMaxGrad: grad(45),
    /** D1332: Füsse und Becken am Hang (`FeinEingabe.hang`); Halbwertszeiten in s, `traegtBis` in m über dem Boden. */
    hang: z.object({ fuss: z.number().positive().max(.2), traegtBis: z.number().positive().max(.5), becken: z.number().positive().max(.3), koerper: z.number().positive().max(.3), federMax: z.number().positive().max(.35), warum: z.string().min(1) }).strict(),
  }).strict(),
  /** D1335, nur `?lebendig=1`: Was Masse hat, folgt dem Körper verzögert (`src/figur/nachschwung.ts`). */
  nachschwung: z.object({
    ruecken: Traglastwerte, guertel: Traglastwerte,
    hand: z.object({ hz: z.number().positive().max(12), daempfung: z.number().positive().max(2), maxGrad: grad(40), finger: z.number().min(0).max(1) }).strict(),
    neigung: z.object({ schub: z.number().min(0).max(1), vorGrad: grad(30), zurueckGrad: grad(20), imLaufGrad: z.number().min(0).max(20), halbwert: sek(.5), ausklang: sek(.5), hang: z.number().min(0).max(.5), kopf: z.number().min(0).max(1), bremsTief: z.number().min(0).max(.12) }).strict(),
    laufhaltung: z.object({ vorGrad: grad(25), imSprint: z.number().min(0).max(1), ab: z.number().positive().max(9), voll: z.number().positive().max(9), kopf: z.number().min(0).max(1) }).strict(),
    schritt: z.object({ streuung: z.number().min(0).max(.1), streuungUneben: z.number().min(0).max(.2), unebenAb: z.number().positive().max(.5), bergauf: z.number().min(0).max(1), min: z.number().min(.6).max(1), halbwert: sek(.5) }).strict(),
    brachgaengerin: z.object({ Idle: Armweite, Auf_Stand: Armweite, quelle: z.string().min(1) }).strict(),
    arme: z.object({ immer: z.number().min(0).max(1), antritt: z.number().min(0).max(1), schulterVorGrad: grad(30), abspreizGrad: grad(35), einwaertsGrad: grad(45), daumenGrad: grad(80), vorGrad: grad(30), unterarm: z.number().min(0).max(1), stand: z.number().min(0).max(1), imSprint: z.number().min(0).max(1), halbwert: sek(.5), auspendeln: sek(1.5) }).strict(),
    warum: z.string().min(1),
  }).strict(),
  neigen: z.object({
    kurve: z.number().min(0).max(1).describe('Anteil der physikalischen Kurvenlage atan(v·ω/g)'),
    kurveMaxGrad: grad(30),
    schub: z.number().min(0).max(1).describe('Anteil von atan(a/g) beim Anlaufen und Abstoppen'),
    schubMaxGrad: grad(20), halbwert: sek(1),
  }).strict(),
  drehen: z.object({ kopf: sek(0.5), schulter: sek(0.5), huefte: sek(0.5), maxGrad: grad(80) }).strict()
    .refine(d => d.kopf <= d.schulter && d.schulter <= d.huefte, 'Kopf führt, dann Schultern, dann Hüfte'),
  blick: z.object({
    gierMaxGrad: grad(90), nickMaxGrad: grad(60), aufgebenGrad: grad(180), halbwert: sek(1),
    kopf: z.number().min(0).max(1), hals: z.number().min(0).max(1), brust: z.number().min(0).max(1),
  }).strict().refine(b => Math.abs(b.kopf + b.hals + b.brust - 1) < 1e-6, 'Anteile Kopf + Hals + Brust = 1')
    .refine(b => b.aufgebenGrad >= b.gierMaxGrad, 'aufgeben erst jenseits der Grenze'),
  atem: z.object({
    ruheHz: z.number().positive().max(1), lastHz: z.number().positive().max(2), hubGrad: grad(5),
    anstieg: z.number().positive().max(60), erholung: z.number().positive().max(60),
  }).strict(),
  treffer: z.object({
    gradJeSchaden: z.number().min(0).max(2), maxGrad: grad(40),
    frequenz: z.number().positive().max(10), daempfung: z.number().positive().max(0.99),
  }).strict(),
  /** D458: Landung der Spielfigur als Bild (`src/figur/landung.ts`) — die Grenze weich/hart ist `fall.schadlosBis` (D412). */
  landung: z.object({
    merklichAb: z.number().positive().max(3).describe('m gleichwertige Fallhöhe, ab der ein Landeclip spielt'),
    gehtAb: z.number().positive().max(1).describe('Anteil des Clips, nach dem er in Bewegung dem Gang weicht'),
    clipWeich: z.string().min(1), clipHart: z.string().min(1), clipRolle: z.string().min(1),
    uebergang: sek(0.5),
    rolleAb: z.number().min(0).max(1).describe('D461: Clipsekunde, bei der die Lande-Rolle in `clipRolle` einsteigt (D460: Bild 5 = 4/24 s)'),
    warum: z.string().min(1),
  }).strict(),
  /** D461: Sprung der Spielfigur als Bild (`src/figur/sprung.ts`) — Absprungtempo und Höhe sind `content/bewegung.json`. */
  sprung: z.object({
    clipAb: z.string().min(1), clipFlug: z.string().min(1),
    fallAb: sek(1).describe('s in der Luft ohne Absprung, bevor die Flughaltung kommt'),
    warum: z.string().min(1),
  }).strict(),
  /** D1333: Beine in Laufrichtung, Schultern und Blick beim Ziel (`schrittRichtung`). */
  schrittrichtung: z.object({
    huefteMaxGrad: z.number().min(20).max(80), rueckAbGrad: z.number().min(91).max(150), spielGrad: z.number().min(0).max(14),
    rumpfAnteil: z.number().min(0).max(1), halbwert: z.number().positive().max(.4), warum: z.string().min(1),
  }).strict(),
  /** D461: Wenden im freien Stand (`src/figur/wende.ts`) — nur wohin der Körper zeigt; der Blick bleibt die Regel. */
  wenden: z.object({
    an: z.boolean(),
    abGrad: z.number().min(20).max(89).describe('Blick − Hüfte, ab dem die Figur um 90° umtritt'),
    kehrtAbGrad: z.number().min(91).max(179).describe('ab dem sie kehrtmacht (180°)'),
    rumpfAnteil: z.number().min(0).max(1).describe('Anteil des Winkels in der Wirbelsäule, der Rest im Hals'),
    versatzHalbwert: sek(1).describe('so schnell klingt der Versatz um die Standmitte ab, wenn die Figur losgeht'),
    clips: z.object({
      wendenLinks: z.string().min(1), wendenRechts: z.string().min(1), kehrtLinks: z.string().min(1), kehrtRechts: z.string().min(1),
    }).strict(),
    stand: z.string().min(1).describe('Clip des Stands, an dem die Standmitte gelesen wird'),
    warum: z.string().min(1),
  }).strict().refine(w => w.abGrad < 90 && w.kehrtAbGrad > w.abGrad, 'Wenden vor Kehrt'),
}).strict();
export type Figurlaufzeit = z.infer<typeof Figurlaufzeit>;

/**
 * D458: Körpersprache der Tiere und Gegner über den Clips (`content/figurgegner.json`) — Vierbeiner am Hang,
 * Ansage des Angriffs je Gegner, Taumeln, Schütteln, Abgang, Sturz. **Nur Darstellung**: Jede Zeit, zu der etwas
 * trifft oder endet, steht in `content/gegner/*.json` und wird hier nur gelesen (`src/figur/ansage.ts`).
 */
const Ansageprofil = z.object({
  lies: z.string(),
  zurueck: z.number().min(0).max(0.6).describe('m, Gewicht nach hinten'),
  hoch: z.number().min(-0.3).max(0.3).describe('m, + hebt, − duckt'),
  nickGrad: z.number().min(-30).max(30).describe('Rumpf, + vorn hoch'),
  kopfGrad: z.number().min(-30).max(40).describe('+ Kopf senkt sich'),
  scharrHz: z.number().min(0).max(8), scharrHub: z.number().min(0).max(0.1),
  zitterHz: z.number().min(0).max(10), zitterGrad: grad(5),
  seiteKopfGrad: grad(40), seiteRumpfGrad: grad(30), seiteRollGrad: grad(15), linieKopfGrad: grad(20),
  anstieg: z.number().min(0.2).max(1).describe('Anteil des Vorlaufs, nach dem die Pose steht'),
  ketteAnteil: z.number().min(0).max(1).describe('Stärke beim Folgeschlag einer Kette'),
}).strict();
const schrittKlingenprobe = z.object({
  start: z.array(z.number()).length(2), ende: z.array(z.number()).length(2),
  weg: z.array(z.number().min(0).max(1)).min(2).refine(a => a[0] === 0 && a.at(-1) === 1 && a.every((x, i) => !i || x >= a[i - 1])),
  hub: z.array(z.number().nonnegative()).min(2).refine(a => a[0] === 0 && a.at(-1) === 0),
}).strict();
export const Figurgegner = z.object({
  klingenprobe: z.object({
    quelle: z.string().min(1), warum: z.string().min(1),
    quer: z.array(z.number()).min(4).refine(a => a[0] === 0 && a.at(-1) === 0),
    kontakt: z.number().int().positive(), durchzug: z.number().int().positive(),
    links: schrittKlingenprobe, rechts: schrittKlingenprobe,
  }).strict().refine(p => p.kontakt < p.durchzug && p.durchzug < p.quer.length - 1),
  stand: z.string(), lies: z.string(),
  vierbeiner: z.object({
    drehen: z.object({ kopf: sek(0.5), schulter: sek(0.5), huefte: sek(0.5), maxGrad: grad(80) }).strict()
      .refine(d => d.kopf <= d.schulter && d.schulter <= d.huefte, 'Kopf führt, dann Schulter, dann Becken'),
    nickMaxGrad: grad(45), rollAnteil: z.number().min(0).max(1), rollMaxGrad: grad(20),
    hubMax: z.number().positive().max(1), streckReserve: z.number().min(0).max(0.3), kopfAusgleich: z.number().min(0).max(1),
    gang: z.object({
      gehen: z.number().positive().max(4), galopp: z.number().positive().max(15),
      rateMin: z.number().positive().max(1), rateMax: z.number().min(1).max(3),
      hysterese: z.number().min(0).max(0.4), standHoehe: z.number().positive().max(0.2),
    }).strict().refine(g => g.gehen < g.galopp, 'Schritt muss langsamer sein als Galopp'),
    real: z.string().min(1), warum: z.string().min(1), quelle: z.string().min(1),
  }).strict(),
  uebergang: z.object({
    standard: sek(0.5), gang: sek(0.5), angriff: sek(0.3), treffer: sek(0.3), tod: sek(0.5), aufgabe: sek(0.6), abgang: sek(0.6), deckung: sek(0.3),
  }).strict(),
  ansage: z.object({ real: z.string().min(1), warum: z.string().min(1), profile: z.record(Kennung, Ansageprofil) }).strict(),
  taumel: z.object({
    hzBei1m: z.number().positive().max(4), grundGrad: grad(40), rest: z.number().min(0).max(1), nickAnteil: z.number().min(0).max(1),
    hebel: z.number().min(0).max(1), sinken: z.number().min(0).max(0.3), kopfGrad: grad(40), kopfAnteil: z.number().min(0).max(1),
    kopfVerzug: z.number().min(0).max(3.2),
    real: z.string().min(1), warum: z.string().min(1), quelle: z.string().min(1),
  }).strict(),
  schuetteln: z.object({
    beginn: sek(1), dauer: z.number().positive().max(2), hzBei30kg: z.number().positive().max(10), exponent: z.number().min(-1).max(0),
    kopfGrad: grad(40), rumpfGrad: grad(30), welle: z.number().min(0).max(3.2),
    real: z.string().min(1), warum: z.string().min(1), quelle: z.string().min(1),
  }).strict(),
  abgang: z.object({ wendeGradJeS: z.number().positive().max(720), aufgabeHalten: sek(5), warum: z.string().min(1) }).strict(),
  sturz: z.object({ dauer: z.number().positive().max(2), prall: z.number().min(0).max(0.3), nach: z.number().positive().max(1), warum: z.string().min(1) }).strict(),
  /** D958: gleicher Abstand vom Zeichen zum Treffer bei jedem Angriff (nicht mit `?zeichen=0`). */
  zeichen: z.object({ vor: z.number().min(0.2).max(0.6), dauer: sek(0.3), vorher: z.number().min(0).max(0.8), tierMal: z.number().min(1).max(2.5), seite: z.object({ versatz: z.number().min(0).max(0.3), rumpfMal: z.number().min(1).max(5) }).strict(), paradeOffen: z.number().min(0.45).max(1.5), warum: z.string().min(1) }).strict(),
  /** D957: Ansage ohne Farbfläche (nicht mit `?kampfbild=0`). */
  kampfbild: z.object({ spannen: z.number().min(0.2).max(0.9), reflex: z.number().min(0).max(4), reflexDauer: sek(0.5), huefteGrad: grad(80), huefteZeit: sek(1),
    rumpfMal: z.number().min(1).max(3), standTief: z.number().min(0).max(0.2), holtTief: z.number().min(0).max(0.25), tiefZeit: sek(1), warum: z.string().min(1) }).strict(),
}).strict();
export type Figurgegner = z.infer<typeof Figurgegner>;

/**
 * D427: Kampfton (D423: freie Aufnahmen, CC0, ADR-0013) — welche Dateien unter `public/ton/kampf/` zu welchem
 * Ereignis gehören, wie laut ein Band im Grund ist und wie weit Tonhöhe und Pegel je Anschlag streuen (gegen
 * Wiederholung). Tonhöhe und Pegel **nach Masse** kommen nicht von hier, sondern aus `content/gewicht.json`
 * `ton` über `toene()` in `src/kampf/gewicht.ts`. Gelesen von `src/ton/kampfton.ts`; `npm run validate` prüft,
 * dass jede Datei liegt und in `assets/HERKUNFT.md` steht.
 */
export const KAMPFTON_BAENDER = ['schwung-leicht', 'schwung-schwer', 'treffer-fell', 'treffer-rinde', 'treffer-stoff',
  'treffer-metall', 'block', 'parade', 'rolle', 'schritt', 'griff'] as const;
export const KAMPFTON_OBERFLAECHEN = ['fell', 'rinde', 'stoff', 'metall'] as const;
const Klangband = z.object({
  dateien: z.array(z.string().regex(/^[a-z0-9-]+\.ogg$/)).min(1),
  pegel: z.number().min(0).max(1).describe('Grundpegel des Bands, 0…1 vor Masse und Bus'),
  streuPegel: z.number().min(0).max(0.5).describe('± Anteil zufällig je Anschlag'),
  streuHalbton: z.number().min(0).max(4).describe('± Halbtöne zufällig je Anschlag'),
}).strict();
export const TRITTARTEN = ['wiese', 'wald', 'kies', 'stein', 'holz', 'schlamm', 'wasser'] as const;
export type Trittart = typeof TRITTARTEN[number];
const Trittband = Klangband.extend({
  dateien: Klangband.shape.dateien.min(2).refine(a => new Set(a).size === a.length),
  leise: z.number().positive().max(1),
  laut: z.number().min(1),
});
export const Kampfton = z.object({
  stand: z.string(),
  ordner: z.string().regex(/^[a-z0-9/-]+$/).describe('unter public/, ohne Schrägstrich vorn und hinten'),
  baender: z.object(Object.fromEntries(KAMPFTON_BAENDER.map(k => [k, Klangband])) as
    Record<typeof KAMPFTON_BAENDER[number], typeof Klangband>).strict(),
  trittquelle: z.string().min(1),
  untergrund: z.object(Object.fromEntries(TRITTARTEN.map(k => [k, Trittband])) as Record<Trittart, typeof Trittband>).strict(),
  /** Was ein Treffer der Spielerin am Getroffenen trifft — Bauplan des Gegners (`content/gegner/<id>.json`). */
  oberflaechen: z.object({
    standard: z.enum(KAMPFTON_OBERFLAECHEN),
    je: z.record(Kennung, z.enum(KAMPFTON_OBERFLAECHEN)),
    /** Die Spielerin selbst (erlittene Treffer). */
    spielerin: z.enum(KAMPFTON_OBERFLAECHEN),
    /** In die gedeckte Linie eines Menschen geschlagen: Waffe auf Waffe. */
    gedeckt: z.enum(KAMPFTON_OBERFLAECHEN),
  }).strict(),
  /** Erlittene Treffer: Pegel nach Schaden (der Gegner trägt keine Waffenmasse in den Daten). */
  erlitten: z.object({ grund: z.number().min(0).max(1), jeSchaden: z.number().min(0).max(0.05) }).strict(),
  /** Abspielrate höchstens so weit von 1 — weiter verstimmt klingt eine Aufnahme nach Band statt nach Masse. */
  rate: z.object({ min: z.number().positive().max(1), max: z.number().min(1).max(4) }).strict(),
  /** Nach dem Beginn der Rolle der Fussaufsatz, als Anteil der Rollendauer. */
  schrittNachRolle: z.number().min(0).max(1),
  /** D957: Ausholen eines Gegners gegen den Schwung derselben Waffe; `halbAb`: Abstand (m), in dem der Pegel halb so gross ist. */
  ausholen: z.object({ pegel: z.number().min(0).max(1), tonhoehe: z.number().min(0.6).max(1), halbAb: z.number().positive().max(30) }).strict(),
  real: z.string().min(1),
  warum: z.string().min(1),
  quelle: z.string().min(1),
}).strict().refine(k => k.rate.min <= k.rate.max, 'rate.min über rate.max');
export type Kampfton = z.infer<typeof Kampfton>;

/**
 * Wirken der Marke (D405, Entwurf): keine Zauber, sondern Funktionen der Armklammer. Jedes Wirken kostet
 * Ladungen — dieselben, die das Reinigen braucht. Freigeschaltet über Markenstufe und Einsicht.
 */
export const Wirken = z.array(z.object({
  id: Kennung, name: z.string().max(40),
  ladungen: z.number().int().min(1).max(4),
  markenStufe: z.number().int().min(0).max(6),
  einsicht: z.number().int().min(1).max(3),
  wirkung: z.string().max(200),
  /** Wie das Werk es genannt hätte — die Erklärung aus der Technik der Welt. */
  werk: z.string().max(160),
  beruehrt: z.enum(['anzeige', 'welt', 'traversal', 'oekonomie', 'kampfwert']),
  messung: z.string().max(160).optional(),
  /**
   * D409/D410: Die Marke zaubert nicht. `gilt` = bleibt als Funktion der Klammer (Sensor, Rückruf);
   * `ersetzt` = entfällt als Wirken, `ersetztDurch` nennt das Gerät oder sagt „entfällt“.
   */
  status: z.enum(['gilt', 'ersetzt']).default('gilt'),
  ersetztDurch: z.string().max(120).optional(),
}).strict().refine(w => ['anzeige', 'welt'].includes(w.beruehrt) || !!w.messung, 'wer einen geprüften Wert berührt, nennt die Messung')
  .refine(w => (w.status === 'ersetzt') === !!w.ersetztDurch, 'ersetzt ⇔ ersetztDurch')
  .refine(w => w.status === 'ersetzt' || ['anzeige', 'welt'].includes(w.beruehrt), 'ein geltendes Wirken berührt keinen Kampfwert (D409: keine Magie)'))
  .min(1).refine(a => new Set(a.map(w => w.id)).size === a.length, 'Wirken-IDs sind eindeutig');
export type Wirken = z.infer<typeof Wirken>;

// ------------------------------------------------------- Geräte mit Elementangriffen (D410, Entwurf)

const positivSI = z.number().finite().positive();
const anteilSI = positivSI.max(1);
export const Geraetewerte = z.object({
  herkunft: z.string().min(60),
  rauch: z.object({
    hoeheM: positivSI, vorM: positivSI, auslassMs: positivSI, mitnahmeS: positivSI,
    dichteDefizit: anteilSI, sigmaM: positivSI, diffusionM2s: positivSI,
    masseMg: positivSI, schwelleMgM3: positivSI, atemAnteil: anteilSI, hustenS: positivSI,
    balgHz: positivSI, ausweichenMs: positivSI,
  }).strict(),
  loescher: z.object({ fuellungKg: positivSI, entleerungS: positivSI, tempoAnteil: anteilSI, strahlMs: positivSI }).strict(),
  schwaden: z.object({
    scherungProM: positivSI, rauchM2kg: positivSI, nebelM2kg: positivSI,
    sinkanteil: anteilSI, sinkzeitS: positivSI, bremszeitS: positivSI,
    nebelS: positivSI, dueseM: positivSI, bodenSaumM: positivSI,
  }).strict(),
  zaun: z.object({ spannungV: positivSI.min(5000).max(10000), energieJ: positivSI.max(5), periodeS: positivSI.min(1),
    nassAnteil: anteilSI, regenVollMmH: positivSI }).strict(),
  koeder: z.object({ wurfMs: positivSI, aufwaertsMs: positivSI, hoeheM: positivSI, lockradiusM: positivSI,
    dauerS: positivSI, abstandM: positivSI, gangMs: positivSI, beschleunigungMs2: positivSI }).strict(),
  uebung: z.object({ zunder: z.number().int().nonnegative(), kohlensaeure: z.number().int().nonnegative(),
    zaunbatterie: z.number().int().nonnegative(), koeder: z.number().int().nonnegative(), netzschlinge: z.number().int().nonnegative() }).strict(),
}).strict();
export type Geraetewerte = z.infer<typeof Geraetewerte>;

/**
 * Geräte (D409/D410): Technik der Welt, die ein Element aus `ELEMENTE` trägt. Das Gerät in der Hand bestimmt,
 * was man ausführen kann; die **Aufsätze** sind das Austauschbare. Alle Wirkwerte sind Entwurf und ungemessen;
 * `schaden` und `haltung` zählen in Einheiten des leichten Klingenhiebs, bevor der Elementkreis greift.
 */
export const Geraete = z.array(z.object({
  id: Kennung, name: z.string().max(40),
  element: Element,
  status: z.enum(['kapitel-1', 'kapitel-2', 'geparkt']),
  /** Was das Ding real ist und wie es real wirkt (D398). */
  real: z.string().max(320),
  /** Wo das Spiel von der Wirklichkeit abweicht — benannt, nie still. */
  abweichung: z.string().max(260),
  betriebsstoff: z.object({
    gegenstand: Kennung,
    jeFuellung: z.number().int().min(1).max(20).describe('Einheiten je voller Füllung'),
    nachschub: z.enum(['altbestand', 'nachwachsend']),
    real: z.string().max(200),
  }),
  risiko: z.string().max(260),
  erwerb: z.string().max(200),
  masse: z.number().positive().max(15).describe('Kilogramm, betriebsbereit'),
  /** D1380: Kartusche tauschen (Sekunden) und Faktor auf den Vorlauf, wenn erst eine zweihändige Waffe weg muss (§18). */
  handhabung: z.object({ wechselSek: z.number().min(0.5).max(6), zweihandVorlauf: z.number().min(1).max(4) }).strict().optional(),
  aufsaetze: z.array(z.object({
    id: Kennung, name: z.string().max(40),
    form: z.enum(['kegel', 'stoss', 'flaeche', 'beruehrung', 'linie']),
    /** Meter. Geräte sind Nahbereich: Fernkampf ist bis nach Kapitel 1 zurückgestellt (D406). */
    reichweite: z.number().positive().max(4),
    schaden: z.number().min(0).max(3),
    haltung: z.number().min(0).max(3),
    zustand: z.enum(['brennt', 'verlangsamt', 'zuckt', 'ruhig', 'geblendet']).optional(),
    dauerSek: z.number().min(0).max(20),
    verbrauch: z.number().int().min(1).max(10),
    wirkung: z.string().max(200),
    /** D1380: Zeiten und Kegel für den Kampf, Sekunden und Grad. Fehlt der Block, ist der Aufsatz noch nicht gebaut. `nachbrand`: Anteil des Schadens, der erst über `dauerSek` anfällt. */
    einsatz: z.object({ vorlauf: z.number().min(0.1).max(2), stoss: z.number().min(0.1).max(3), erholung: z.number().min(0.1).max(2),
      halbwinkelGrad: z.number().min(3).max(60), ausdauer: z.number().min(0).max(60), nachbrand: z.number().min(0).max(1) }).strict().optional(),
  }).strict().refine(a => !!a.zustand === a.dauerSek > 0, 'Zustand ⇔ Dauer')).min(2).max(3),
  clips: z.object({ vorhanden: z.array(z.string()), fehlen: z.array(z.string()) }),
  messung: z.string().max(200),
}).strict()).min(5).max(7)
  .refine(a => new Set(a.map(g => g.id)).size === a.length, 'Geräte-IDs sind eindeutig')
  .refine(a => new Set(a.map(g => g.element)).size === a.length, 'je Element höchstens ein Gerät');
export type Geraete = z.infer<typeof Geraete>;

/**
 * Techniken (D400): was der Brachgänger **gelernt** hat. Bezahlt mit Einsicht, an der Rast. Keine Technik
 * schaltet ein Grundverb frei (ADR-0007: Ausdauer, Rolle, Parade, Lock-On, Haltung sind ab Start da).
 * `beruehrt` sagt, was die Technik anfasst — und damit, was vor dem Bau gemessen werden muss.
 */
export const Technik = z.object({
  id: Kennung,
  name: z.string().max(40),
  zweig: z.enum(['kampf', 'reinigen', 'bewegung']),
  kosten: z.number().int().min(1).max(3),
  wirkung: z.string().max(200),
  /** `anzeige`/`welt`: kein geprüfter Wert berührt. `traversal`/`oekonomie`/`kampfwert`: erst messen. */
  beruehrt: z.enum(['anzeige', 'welt', 'traversal', 'oekonomie', 'kampfwert']),
  /** Womit gemessen wird, bevor die Technik gilt. Pflicht, wenn ein geprüfter Wert berührt ist. */
  messung: z.string().max(160).optional(),
  /** Der berührte Wert, falls es ihn schon gibt (Datei und Feld). */
  wert: z.string().max(120).optional(),
  /** D910: Werte aus `content/reinigen.json`, die mit dieser Technik gelten. */
  reinigen: z.object({ behaltBeiTreffer: z.number().min(0).max(1), verfallJeSekunde: z.number().min(0) }).partial().strict().optional(),
  /** D914: Was sich im Kampf ändert (`kampf/echtzeit.ts`, `Kampftechnik`). */
  kampf: z.object({ haltungNachParade: z.number().min(1).max(3), nachParadeS: z.number().min(0.5).max(5), wechselInErholung: z.boolean() }).partial().strict().optional(),
  /** D914: So viele Kräuter trägt die Flasche (`brauen.beigabePlaetze` ohne Technik). */
  beigabePlaetze: z.number().int().min(2).max(2).optional(),
  /** D917: Anteil der laufenden Zehrung beim Klettern, Schwimmen und Waten (`spieler/ausdauer.ts`). */
  dauerzehrung: z.number().min(0.5).max(1).optional(),
  vorher: Kennung.optional(),
}).refine(t => ['anzeige', 'welt'].includes(t.beruehrt) || !!t.messung, 'wer einen geprüften Wert berührt, nennt die Messung');
export const Techniken = z.array(Technik).min(1)
  .refine(a => new Set(a.map(t => t.id)).size === a.length, 'Technik-IDs sind eindeutig')
  .refine(a => a.every(t => !t.vorher || a.some(x => x.id === t.vorher)), '`vorher` zeigt auf eine Technik');
export type Technik = z.infer<typeof Technik>;

// ----------------------------------------------------------------- Regenten

/**
 * Regenten sprengen das Kreaturenband bewusst: Der Flussvater hat 480 KP gegen
 * ein Kreaturenmaximum von 400. Ein Bosskampf gegen ein Team von sechs muss
 * laenger tragen — deshalb ein eigenes Band statt einer aufgeweichten Obergrenze
 * fuer alle. ANG/VER/INI bleiben im Kreaturenband, sonst kippt die Balance.
 */
export const RegentWerte = Werte.extend({
  kp: z.number().int().min(200).max(800),
});

export const Regent = z.object({
  id: z.string(),
  name: z.string(),
  region: z.string(),
  /** Begegnung und Heilung gehören zum jeweiligen Ort, auch bei einer frühen Rückreise. */
  ortstexte: z.object({
    begegnung: z.string().trim().min(1),
    rueckzug: z.string().trim().min(1),
    sieg: z.string().trim().min(1),
    protokoll: z.string().trim().min(1),
    heilung: z.string().trim().min(1),
    geheilt: z.string().trim().min(1),
    rueckkehr: z.string().trim().min(1),
  }).strict(),
  basis: z.string(),
  merkmal: z.string(),
  /** Phasen: Element wechselt bei KP-Schwellen. Zweites Element NUR in der Schlussphase. */
  phasen: z.array(z.object({
    elemente: z.array(Element).min(1).max(2),
    /** **Ab** diesem KP-Anteil abwärts gilt die Phase — erste 1,0, dann fallend (D244, `phaseBei`). */
    abKpAnteil: z.number().min(0).max(1),
    verhalten: z.string(),
  })).min(2).max(4)
    // D245: Die Lesart stand nur im Namen, und die Engine las sie anders (D244). Jetzt prüft sie
    // `validate`, bevor ein zweiter Regent dazukommt.
    .refine(ph => ph[0].abKpAnteil === 1, 'Phasen: Die erste Phase gilt ab vollen KP (abKpAnteil 1)')
    .refine(ph => ph.every((p, i) => i === 0 || p.abKpAnteil < ph[i - 1].abKpAnteil),
      'Phasen: abKpAnteil muss streng fallen — sonst wird eine Phase übersprungen')
    .refine(ph => ph.slice(0, -1).every(p => p.elemente.length === 1),
      'Phasen: Zweites Element nur in der Schlussphase'),
  werte: RegentWerte,
  moves: z.array(z.string()).min(4).max(6),
  /** Reinkultur-Komponenten, die zur Heilung gebraucht werden. */
  reinkulturen: z.array(z.string()).length(3),
  /**
   * Anteil befallener Wildlinge in seiner Region, solange er nicht geheilt ist (D241). Nach der
   * Heilung sind alle rein — der Wandel, den man in jeder Begegnung merkt.
   */
  befall: z.number().min(0).max(1).default(0),
  /** Arten, die nach der Heilung an seinen Ort zurückkehren (D241): neue, reine Vorkommen. */
  nachHeilung: z.array(z.object({ kreatur: z.string(), anzahl: z.number().int().min(1).max(8) })).default([]),
  /**
   * Fester Ort in der Welt (lat, lon).
   *
   * Regenten wandern nicht. Sie sind der Grund, warum eine Region eine Region ist —
   * und man soll sie suchen können, statt ihnen zufällig zu begegnen.
   */
  ort: z.tuple([z.number(), z.number()]),
})
.refine(r => r.phasen.slice(0, -1).every(p => p.elemente.length === 1),
  { message: 'Zweites Element nur in der Schlussphase erlaubt' });
export type Regent = z.infer<typeof Regent>;

// ------------------------------------------------------------------ Region

export const Konzentrat = z.object({
  element: Element,
  name: z.string(),
  weg: z.enum(['erkundung','gating','verzicht','crafting','heilung','quest','weltzustand','fraktion']),
  beschreibung: z.string(),
});

const Hausnutzung = z.object({
  ort: z.tuple([z.number(), z.number()]).describe('Punkt im Gebäudegrundriss'),
  strasse: z.tuple([z.number(), z.number()]).describe('Zugewandter Punkt auf dem Wohnweg'),
  zustand: z.enum(['ruine', 'verwachsen', 'instandgesetzt']),
  fassadenbaukasten: z.boolean().optional(),
});
export type Hausnutzung = z.infer<typeof Hausnutzung>;

const Strassenobjekt = z.object({
  osmKnoten: z.number().int().positive(),
  osmWeg: z.number().int().positive(),
  ort: z.tuple([z.number(), z.number()]),
  verfall: z.number().min(0).max(1),
});
const Strassengeschichte = Strassenobjekt.pick({ ort: true, verfall: true }).extend({
  richtung: z.number().min(0).lt(360),
});
const Stationsbereich = z.object({
  von: z.number().nonnegative(), bis: z.number().positive(), seite: z.union([z.literal(-1), z.literal(1)]),
});
const Strassenalterung = z.object({
  /** Historische Arbeitsmarkierungen der Spielwelt, quer ab gemessener Fahrbahnmitte. */
  farbreste: z.array(z.object({
    von: z.number().nonnegative(), bis: z.number().positive(), quer: z.number(),
    breite: z.number().min(.05).max(.25),
  }).refine(s => s.bis > s.von)).max(12),
  ausbrueche: z.array(z.object({
    station: z.number().nonnegative(), quer: z.number(),
    laenge: z.number().min(.12).max(2.6), breite: z.number().min(.12).max(1.7),
  })).max(12),
  ablaeufe: z.array(z.object({
    station: z.number().nonnegative(), seite: z.union([z.literal(-1), z.literal(1)]),
  })).max(6),
  schachtdeckel: z.object({
    station: z.number().nonnegative(), quer: z.number(), durchmesser: z.number().min(.3).max(1),
  }).optional(),
});
export type Strassenalterung = z.infer<typeof Strassenalterung>;
const WohnwegQuerschnitt = z.object({
  /** Längsmeter ab dem ersten OSM-Punkt, dann beide Asphaltkanten quer nach (-dz, dx). */
  stationen: z.array(z.tuple([z.number().nonnegative(), z.number(), z.number()])).min(2)
    .refine(s => s.every(([meter, minus, plus], i) => plus > minus && (!i || meter > s[i - 1][0])),
      'Querschnitte nach Station ordnen und Kanten aufsteigend angeben.'),
  gehwege: z.array(Stationsbereich.extend({ breite: z.number().positive() })).default([]),
  zufahrten: z.array(Stationsbereich.extend({
    tiefe: z.number().positive(),
    schotterspuren: z.object({
      /** Abstand der beiden Spurmitten in Metern quer zur Einfahrt. */
      spurabstand: z.number().positive(),
      saumdichte: z.number().min(0).max(1),
    }).optional(),
  }).refine(z => !z.schotterspuren || z.schotterspuren.spurabstand + .55 <= z.bis - z.von,
    'Die beiden Fahrspuren brauchen Abstand zum Rand der Zufahrt.')).default([]),
  verwitterung: z.object({
    staerke: z.number().min(0).max(1),
    saum: z.object({ von: z.number().nonnegative(), bis: z.number().positive() }),
  }).optional(),
  alterung: Strassenalterung.optional(),
}).refine(p => p.stationen.length >= 2 && [...p.gehwege, ...p.zufahrten, ...(p.verwitterung ? [p.verwitterung.saum] : []),
  ...(p.alterung?.farbreste ?? []),
  ...(p.alterung?.ausbrueche ?? []).map(s => ({ von: s.station - s.laenge / 2, bis: s.station + s.laenge / 2 })),
  ...(p.alterung?.ablaeufe ?? []).map(s => ({ von: s.station - .3, bis: s.station + .3 })),
  ...(p.alterung?.schachtdeckel ? [{ von: p.alterung.schachtdeckel.station - p.alterung.schachtdeckel.durchmesser/2,
    bis: p.alterung.schachtdeckel.station + p.alterung.schachtdeckel.durchmesser/2 }] : [])].every(a =>
  a.von < a.bis && a.von >= p.stationen[0][0] && a.bis <= p.stationen.at(-1)![0]),
  'Gehwege, Zufahrten, bewachsene Säume und Alterung müssen innerhalb der gemessenen Stationen liegen.');
export type WohnwegQuerschnitt = z.infer<typeof WohnwegQuerschnitt>;

const Strassenkulisse = z.object({
  wege: z.array(z.object({
    osmWeg: z.number().int().positive(),
    verfall: z.number().min(0).max(1),
    wohnwegrand: z.boolean().optional(),
    bodensaum: z.boolean().optional(),
    querschnitt: WohnwegQuerschnitt.optional(),
    profil: z.object({
      breite: z.number().positive().optional(),
      /** Versatz der Fahrbahnmitte quer zur OSM-Achse in Weltmetern. */
      versatz: z.number().optional(),
      /** Stationen in Metern ab dem ersten OSM-Stützpunkt dieses Weges. */
      markierungen: z.array(z.object({
        von: z.number().nonnegative(),
        bis: z.number().positive(),
        breite: z.number().positive(),
        quer: z.number().optional().describe('Abstand von der Fahrbahnmitte in Weltmetern'),
        querEnde: z.number().optional().describe('Querabstand am Ende eines versetzten Streifens'),
      }).refine(linie => linie.bis > linie.von, 'Markierung endet vor ihrem Anfang.')).optional(),
    }).optional(),
  })),
  objekte: z.array(z.discriminatedUnion('art', [
    Strassenobjekt.extend({ art: z.literal('laterne') }),
    Strassenobjekt.extend({
      art: z.literal('ortstafel'),
      text: z.string().min(1),
      /** Frontnormalenwinkel der Tafel, Nord = 0°. */
      richtung: z.number().min(0).lt(360),
      /** OSM liegt auf der Straßenachse. Auf den rechten Rand der Anfahrt setzen. */
      achsenpunkt: z.boolean(),
    }),
  ])),
  /** Ausstattungsorte für BRACHLAND ohne behaupteten Nachweis des heutigen Objekts. */
  geschichte: z.array(z.discriminatedUnion('art', [
    Strassengeschichte.extend({ art: z.literal('laterne') }),
    Strassengeschichte.extend({ art: z.literal('strassenname'), text: z.string().min(1) }),
    Strassengeschichte.extend({ art: z.literal('kleinwagen') }),
    Strassengeschichte.extend({ art: z.literal('reifen') }),
    Strassengeschichte.extend({ art: z.literal('spielroller') }),
  ])).optional(),
});
export type Strassenkulisse = z.infer<typeof Strassenkulisse>;

const Strassenpunkt = z.object({
  quelle: z.enum(['knoten', 'weg']),
  osmId: z.number().int().positive(),
  ort: z.tuple([z.number(), z.number()]),
  richtung: z.number().min(0).lt(360).optional(),
});
/** OSM-Knoten, geographische Breite und Länge je Spielregion. */
export const Haltestellen = z.record(z.string(), z.array(z.tuple([
  z.number().int().positive(), z.number().min(-90).max(90), z.number().min(-180).max(180),
])));

export const Strassenpunkte = z.record(z.string(), z.array(z.discriminatedUnion('art', [
  Strassenpunkt.extend({ art: z.literal('laterne') }),
  Strassenpunkt.extend({ art: z.literal('ortstafel'), text: z.string().min(1) }),
  Strassenpunkt.extend({ art: z.literal('strassenname'), text: z.string().min(1) }),
  Strassenpunkt.extend({ art: z.literal('tempo'), tempo: z.number().int().min(10).max(130) }),
])));

export const Nahhoehen = z.object({
  /** Nordwestlicher Stützpunkt im Meter-Koordinatensystem der Region. */
  ursprung: z.tuple([z.number(), z.number()]),
  breite: z.number().int().min(2),
  tiefe: z.number().int().min(2),
  schritt: z.number().positive(),
  auslauf: z.number().positive(),
  datum: z.number(),
  /** Nord nach Süd, je Rasterzeile vorzeichenbehaftete Zentimeter relativ zum Datum, little endian. */
  zeilen: z.array(z.string().regex(/^[A-Za-z0-9+/]+={0,2}$/)),
  quelle: z.string().min(1),
}).refine(r => r.zeilen.length === r.tiefe && r.zeilen.every(zeile => {
  const padding = zeile.endsWith('==') ? 2 : zeile.endsWith('=') ? 1 : 0;
  return zeile.length % 4 === 0 && zeile.length * 3 / 4 - padding === r.breite * 2;
}), 'Das Höhenraster braucht je Stützpunkt zwei Bytes.');
export type Nahhoehen = z.infer<typeof Nahhoehen>;

const Wendetempo = z.object({ ruhig: z.number().positive().max(2).describe('rad/s beim Äsen'), schreck: z.number().positive().max(8).describe('rad/s beim Aufmerken und auf der Flucht') }).strict();
/** D1450: Maße und Lasten für sichtbare Abdrücke, ohne Einfluss auf Bewegung oder Kampf. */
const Spurmass = z.object({
  form: z.enum(['schuh', 'pfote', 'schale', 'faecher', 'zehen']),
  kg: z.number().positive(), langM: z.number().positive(), beine: z.union([z.literal(2), z.literal(4)]),
}).strict();
export const Fussspuren = z.object({
  grenze: z.number().int().positive().max(1024), umkreisM: z.number().positive().max(3.5),
  uferAb: z.number().positive().max(1), moorfeuchte: z.number().positive().max(1),
  wattiefeM: z.number().nonnegative(), hangMax: z.number().positive(),
  trockenS: z.number().positive(), nassS: z.number().positive(),
  // D1550: Einsinktiefe in m bei Bezugsdruck in Pa und voller Sättigung.
  boden: z.object({
    bezugPa: z.number().positive(), torfM: z.number().positive(), erdeM: z.number().positive(),
    schlammM: z.number().positive(), trockenAnteil: z.number().positive().lt(1),
    grenzeM: z.number().positive().max(.04),
  }).strict(),
  schritt: z.object({
    hubM: z.number().positive(), spaltM: z.number().positive(), abstandZyklen: z.number().positive().lt(.5),
    entlastet: z.number().positive().max(1), traegt: z.number().positive().max(1),
  }).strict().refine(s => s.entlastet < s.traegt && s.spaltM < s.hubM, 'Schwung und Auflage trennen'),
  relief: z.object({
    saat: z.number().int(),
    wulstBreiteM: z.number().positive(), wulstAnteil: z.number().positive().max(1), profilabstandM: z.number().positive(),
    wandTrockenM: z.number().positive(), wandNassM: z.number().positive(),
    verdeckung: z.number().nonnegative().lt(1), feuchteanteil: z.number().nonnegative().lt(1),
    rauheitNass: z.number().positive().max(1),
  }).strict().refine(r => r.wandNassM <= r.wandTrockenM && r.wandTrockenM < r.profilabstandM / 2,
    'Die feuchte Wand steht steiler und lässt Platz für die Stollen'),
  pfote: z.array(z.tuple([z.number(), z.number(), z.number().positive(), z.number().positive()])).min(1),
  arten: z.record(Kennung, Spurmass),
}).strict().refine(w => w.nassS < w.trockenS, 'Nasse Tritte laufen schneller zu')
  .refine(w => w.arten.spieler?.form === 'schuh', 'Der Schuh ist das Bezugsmaß')
  .refine(w => w.arten['k7-wolf']?.form === 'pfote', 'Die Pfote ist am K7-Wolf normiert');
export type Fussspuren = z.infer<typeof Fussspuren>;

/** D1057: Wie schnell frei laufende Tiere wenden (`content/tiergang.json`, Regel in `src/world/tierkurs.ts`). */
export const Tiergang = z.object({
  wolfSchritt: z.object({
    stand: z.number().positive().max(1),
    start: z.record(z.string(), z.number().min(0).lt(1)).refine(s => ['FFL', 'FFBL', 'FFR', 'FFBR'].every(n => n in s)),
  }).strict().describe('Nur K7 Walk aus wolfbau.mjs, Kontaktzeiten in Umlaufanteilen'),
  groessen: z.object({ klein: Wendetempo, mittel: Wendetempo, gross: Wendetempo }).strict()
    .refine(g => g.klein.schreck >= g.mittel.schreck && g.mittel.schreck >= g.gross.schreck, 'grosse Tiere wenden nicht schneller als kleine'),
  arten: z.record(Kennung, z.enum(['klein', 'mittel', 'gross'])),
  imWasser: z.array(Kennung).describe('diese Arten gehen auch durch Wasser'),
  bogen: z.object({ wasserM: z.number().positive().describe('tiefer geht keins hinein'), steigung: z.number().positive().describe('Höhe je Meter Weg'), voraus: z.number().positive().describe('Meter hinter der Drehung') }).strict(),
}).strict();

/** D1815: Wie weit sich ein Tier in die Kurve biegt (`content/tierbiegung.json`, Regel in `src/world/tierbogen.ts`). Winkel in Grad je Seite. */
export const Tierbiegung = z.object({
  grundlage: z.string().min(1),
  arten: z.record(z.string().min(1).describe('Name der Gelenkart'), z.object({
    rumpf: z.number().positive().max(120), hals: z.number().positive().max(90), schwanz: z.number().positive().max(120),
    lang: z.number().positive().describe('Meter vom Becken bis zur Brust bei Skala 1'),
    voraus: z.number().min(0).max(1).describe('Sekunden, die der Kopf der Brust vorausschaut'),
    schwung: z.object({ hz: z.number().positive(), daempfung: z.number().positive().max(2) }).strict(),
  }).strict()),
}).strict();

/** D901: Kleintiere, die die Marke ohne Kampf annehmen (`content/kleintiere.json`). */
export const Kleintiere = z.object({
  arten: z.array(Kennung).min(1).describe('Kreatur-IDs'),
  schrecktempo: z.number().positive().describe('m/s; wer schneller herankommt, schreckt das Tier auf'),
  beruhigungS: z.number().positive(),
  dauerS: z.number().positive().describe('so lange hält die Marke'),
  flucht: z.object({ tempo: z.number().positive().describe('m/s'), dauerS: z.number().positive() }).strict().describe('D904: so läuft ein verscheuchtes Tier davon'),
}).strict();

/**
 * Nur noch erlösen (D1774, D1802), Regeln in `src/spiel/erloesung.ts`, Vorgabe seit 01.01.2027.
 * `zaehltAls` ist der eine Umstellpunkt: `eigen` zählt weder als geheilt noch als getötet, `gereinigt` wie geheilt,
 * `getoetet` wie getötet. Läuterung und Mönche hängen nicht daran, sie haben eigene Felder.
 */
export const Erloesen = z.object({
  liegegras: z.object({
    auflageM: z.tuple([z.number().positive(), z.number().max(.08)]).refine(([a, b]) => a <= b),
    randM: z.tuple([z.number().positive(), z.number().positive()]).refine(([a, b]) => a <= b),
    aufrichtenS: z.number().positive(),
  }).strict(),
  abBefallstufe: z.number().int().min(2).max(3).describe('Creature-Bible §2: Stufe I bis III; ab hier rettet die Marke ein befallenes Tier nicht mehr'),
  ausgenommen: z.array(Ursprung).describe('Bei Zuchtlinien sind die Stufen Baustände, kein Befall'),
  zaehltAls: z.enum(['eigen', 'gereinigt', 'getoetet']),
  zaehltFuerBesiege: z.boolean().describe('Aufträge, die ein Tier nur los sein wollen, zählen Erlöste mit (wie D904)'),
  /**
   * An welchen Erlösten die Marke wächst, mit den Werten des Reinigens (`oekonomie.json` `marke.laeuterung`). Die Klammer
   * nimmt den Pilz auf, ob das Tier überlebt oder nicht. Leer: an keinem. `regent` fehlt, weil ein gereinigter Regent im
   * Spiel nie Läuterung gab: Sonst brächte Erlösen dort mehr als Heilen, auch dem, der sonst alles tötet.
   */
  zaehltFuerLaeuterung: z.array(z.enum(['tier', 'verhaerteter', 'regent'])),
  /**
   * Mit welchem Gewicht der Zähler der Mönche einen Erlösten zählt. Er zählt, wie oft jemand eingreift (D392), nicht, wie
   * es ausgeht. Ein Revier, in dem erlöst wurde, gilt ihm nicht mehr als unberührt. `nicht`: kein Eingriff.
   */
  zaehltFuerMoenche: z.enum(['gereinigt', 'getoetet', 'nicht']),
  bossteil: Kennung.describe('Was ein erlöster Verhärteter für die Dauersude hinterlässt, ein Wert aus oekonomie.json brauen.bossteil'),
  texte: z.object({
    kampf: z.string().min(1).describe('Meldung im Kampf'),
    nachKampf: z.string().min(1).describe('Hinweis nach dem Kampf'),
    kleintier: z.string().min(1).describe('steht nach dem Namen des Kleintiers'),
  }).strict(),
}).strict();
export type Erloesen = z.infer<typeof Erloesen>;

/** D1803: Wer den Gleiter trägt und welche Freigabe ein Regent gibt. Regeln in `src/spiel/regentenlohn.ts`. */
export const Regentenlohn = z.object({
  gleiter: z.object({
    gegenstand: Kennung,
    von: z.string().regex(/^verhaertet:[a-z0-9-]+$/).describe('Kennung des Verhärteten im Spielstand'),
    hinweis: z.string().min(1).describe('Meldung beim Fund'),
  }).strict(),
  freigaben: z.array(z.object({ id: z.enum(['wasser', 'waerme', 'strom']), regent: Kennung }).strict()),
}).strict();
export type Regentenlohn = z.infer<typeof Regentenlohn>;

/** D1802: Sätze, die mit der Erlösen-Regel erscheinen (Vorgabe). `datei` ab dem Repo-Ordner (`content/…` oder `src/…`). */
export const Satzliste = z.array(z.object({
  datei: z.string().regex(/^(content\/.+\.json|src\/.+\.tsx?)$/),
  alt: z.string().min(1), neu: z.string().min(1),
}).strict());
export type Satzliste = z.infer<typeof Satzliste>;

/**
 * Ein verborgener Ort (Story-Bibel v2 §3, D375): kein Auftrag nennt ihn, kein Bewohner erwähnt ihn. Man findet ihn
 * über Gelände, Licht oder ein Fundstück. **Nur Datum** — das Spiel setzt den Verhärteten noch nicht; das Fundstück
 * (`fragment`) liegt wie jedes andere in der Welt.
 */
/** Verhärtete an festen Plätzen (D898), Regeln in `src/spiel/verhaertete.ts`. */
export const Verhaerteter = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  region: z.string(),
  kreatur: z.string(),
  /** Kampfwerte im Echtzeitkampf. Kreaturen ohne Gegnerart können hier nicht stehen. */
  gegnerart: z.enum(['keiler', 'grathorn', 'wolf', 'fuchs', 'gams']),
  stufe: z.number().int().min(1).max(40),
  ort: z.tuple([z.number(), z.number()]),
  blick: z.number(),
  /** Verborgener Ort der Region oder `uferweg` (D380). */
  platz: z.string(),
  /** Faktoren auf Leben, Haltung und Schaden seiner Art. */
  leben: z.number().min(1).max(4),
  schaden: z.number().min(1).max(2),
}).strict();
export type Verhaerteter = z.infer<typeof Verhaerteter>;
export const Verhaertete = z.array(Verhaerteter)
  .refine(a => new Set(a.map(v => v.id)).size === a.length, 'IDs der Verhärteten sind eindeutig');

const VerborgenerOrt = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  name: z.string().max(40),
  ort: z.tuple([z.number(), z.number()]),
  /** Kreatur, die hier im Endstadium sitzt (nur mit Reinkulturen zu reinigen). */
  verhaerteter: z.string(),
  /** Woran man den Ort findet. */
  spur: z.enum(['gelaende', 'licht', 'fundstueck']),
  /** Fundstück am Ort. `validate` lehnt ab, wenn ein Auftrag darauf zeigt. */
  fragment: z.string().optional(),
}).strict();

export const Region = z.object({
  id: z.string(),
  name: z.string(),
  realeGrundlage: z.string().describe('reale Region, aus der die OSM-Daten stammen'),
  bbox: z.tuple([z.number(), z.number(), z.number(), z.number()]),
  regent: z.string(),
  kreaturen: z.array(z.string()),
  konzentrate: z.array(Konzentrat).max(2),
  /** Seit Traversal v2 (D388) kein Schlüssel mehr: Das Werkzeug kürzt Wege ab, gesperrt ist nichts. Von keinem Code gelesen. */
  traversal: z.string().describe('Werkzeug, dessen Werkzeugwege diese Region einführt (Traversal v2: kürzt ab, sperrt nichts)'),
  zielSpielzeit: z.number().describe('Stunden'),
  hausnutzung: z.array(Hausnutzung).optional(),
  strassenkulisse: z.array(Strassenkulisse).optional(),
  nahhoehen: Nahhoehen.optional(),
  /**
   * Flutlinie in m ü. NN (ADR-0017, Story-Bibel v2 §4, D375): Was darunter liegt, steht unter Wasser, solange der
   * Regent staut. **Nur Datum** — Darstellung und Verfallsregel hängen noch nicht daran. `validate` prüft, dass
   * kein Bewohner und keine Zuflucht darunter liegt.
   */
  /** Stauziel am Regentenort. Seit D1772 kein Wasserstand für die ganze Region. */
  flutlinie: z.number().optional(),
  /** Die Enklave der Region (D375): Name und Bezugspunkt, gegen den `validate` die Abstände der Reinkultur-Orte misst. */
  enklave: z.object({ name: z.string().max(40), ort: z.tuple([z.number(), z.number()]) }).strict().optional(),
  verborgeneOrte: z.array(VerborgenerOrt).optional(),
  /**
   * Übergänge an der Regionsgrenze (ADR-0014): Jede Region ist eine eigene Karte. Wer an der
   * genannten Kante steht, kann hinüber; die Karte der Nachbarregion wird dann geladen.
   * `validate` prüft, dass die Nachbarin existiert und den Weg zurück kennt.
   */
  nachbarn: z.array(z.object({
    region: z.string(),
    seite: z.enum(['nord', 'sued', 'ost', 'west']),
    /** Übergang nur mit `?<schalter>=1` offen (D885), solange die Nachbarregion nicht freigegeben ist. Zurück geht es immer. */
    schalter: z.string().regex(/^[a-z]+$/).optional(),
  })).default([]),
});
export type Region = z.infer<typeof Region>;

// --------------------------------------------------------------- Biom-Moves

export const BiomMove = z.object({
  osmTag: z.string(),
  move: z.string(),
  /** Feste Schwelle statt Zufall — Nachvollziehbarkeit geht vor. */
  kaempfeNoetig: z.number().int().default(8),
});

export const SCHEMA_VERSION = 1;

// --------------------------------------------------------------- Waffen (Echtzeitkampf)

/**
 * Das Waffenwerk (ADR-0008) als Daten statt als Konstante im Code. Ein Schlag trägt seine drei
 * Phasen (Vorlauf, Aktiv, Erholung), den Bogen und die Wirkung; `src/kampf/echtzeit.ts` liest die
 * Dateien aus `content/waffen/` und rechnet Grad in Radiant und Bilder in Clipsekunden um.
 */
export const KampfLinie = z.enum(['oben', 'unten', 'links', 'rechts']);

/**
 * Kern eines Schlags — gemeinsam für Waffen und Gegner (D194). Die Waffe verlangt zusätzlich Name,
 * Linie, Clip und Hieb; ein Gegner trägt sie nur, wo er sie braucht.
 */
const SchlagKern = z.object({
  name: z.string().optional(),
  linie: KampfLinie.optional(),
  vorlauf: z.number().positive().describe('Sekunden'),
  aktiv: z.number().positive().describe('Sekunden'),
  erholung: z.number().positive().describe('Sekunden'),
  reichweite: z.number().positive().max(6).describe('Meter, Mitte Angreifer bis Rand Ziel'),
  halbwinkelGrad: z.number().gt(0).max(180).describe('halber Öffnungswinkel des Bogens'),
  schaden: z.number().nonnegative(),
  haltungsschaden: z.number().nonnegative(),
  kosten: z.number().nonnegative().describe('Ausdauer beim Ansetzen'),
  nachdrehen: z.number().nonnegative().describe('rad/s im Vorlauf'),
  clip: z.string().optional(),
  hieb: z.object({
    scheitel: z.number().int().nonnegative(),
    durchzug: z.number().int().positive(),
  }).refine(h => h.durchzug > h.scheitel, 'Durchzug muss nach dem Scheitel liegen')
    .describe('Bilder bei 24 fps im Clip').optional(),
  schritt: z.number().nonnegative().optional().describe('Vorschritt in Metern'),
  rueckstoss: z.number().nonnegative().optional(),
  standfest: z.boolean().optional(),
  wirft: z.number().positive().optional().describe('Sekunden betäubt'),
  durch: z.boolean().optional(),
});
export type SchlagDaten = z.infer<typeof SchlagKern>;

export const GegnerSchlag = SchlagKern.strict();

export const WaffenSchlag = SchlagKern.extend({
  name: z.string(),
  linie: KampfLinie,
  clip: z.string(),
  hieb: SchlagKern.shape.hieb.unwrap(),
  schritt: z.number().nonnegative().describe('Vorschritt in Metern'),
}).strict();
export type WaffenSchlag = z.infer<typeof WaffenSchlag>;

// D1463 · Bild 0 folgt auf die T-Pose. Die drei Dauern zählen Intervalle bei 120 Hz.
const Holzschlag = z.object({
  clip: z.string().min(1),
  ordner: z.enum(['cmu-schwung', 'kimodo']),
  quelle: z.enum(['124_07', 'axt5']),
  spiegeln: z.boolean().optional().describe('Führende Hand der Aufnahme ist links, die Figur führt rechts'),
  tempo: z.union([z.literal(1), z.literal(2)]).optional().describe('Quellbilder je Schlüssel'),
  start: z.number().int().nonnegative().optional(),
  zeit: z.array(z.array(z.tuple([z.number().int().nonnegative(), z.number().nonnegative()])).min(2)).min(1).max(2).optional()
    .describe('Kimodo: Paare aus Schlüssel (120/s) und Quellbild (30/s); der zweite Abschnitt blendet im gemeinsamen Bereich über'),
  unten: z.array(z.tuple([z.number().int().nonnegative(), z.number().nonnegative()])).min(2).optional()
    .describe('Kimodo: eigene Zeitkurve für Becken und Beine, damit der Schritt vor dem Schlag aufsetzt'),
  oben: z.object({
    ordner: z.literal('cmu-klinge-alltag'),
    quelle: z.literal('02_07'),
    spiegeln: z.boolean(),
    zeit: z.array(z.tuple([z.number().int().nonnegative(), z.number().nonnegative()])).min(2),
    blick: z.tuple([z.number().int(), z.number().int()]),
  }).strict().optional()
    .describe('Zweite Aufnahme (120/s) für Becken, Rumpf und Arme; `zeit` wie oben, `blick` sind die Quellbilder, deren Schulterachse quer zur Schlagrichtung liegt'),
  wurzel: z.tuple([z.number(), z.number()]).optional().describe('Kimodo: Ort der Figur im Boden der Aufnahme bei Schlüssel null, Meter'),
  stiel: z.object({ ab: z.number().int().nonnegative(), grad: z.number() }).strict().optional()
    .describe('Durchschlag: ab diesem Schlüssel knicken die Handgelenke bis zu diesem Stielwinkel über der Waagrechten, soweit die Gelenkgrenzen reichen'),
  vorlauf: z.number().int().positive(),
  aktiv: z.number().int().positive(),
  erholung: z.number().int().positive(),
  schritt: z.number().min(0).max(.5).describe('Meter Vorschritt der Aufnahme, 0 bei stehenden Füßen'),
  schrittAb: z.number().min(0).max(1).optional().describe('Beginn des Vorschritts als Anteil des Vorlaufs, ohne Angabe 2/3'),
  /** Clipschlüssel (120 Hz) vom Abheben bis zum Aufsetzen links und rechts: Der Fuß streift beim Schritt nicht über den Boden. */
  hebt: z.tuple([z.tuple([z.number().int().nonnegative(), z.number().int().positive()]).nullable(), z.tuple([z.number().int().nonnegative(), z.number().int().positive()]).nullable()]).optional(),
  /** Clipschlüssel (120 Hz) von und bis, in denen der Ballen links und rechts liegen bleibt, wo er steht. */
  steht: z.tuple([z.tuple([z.number().int().nonnegative(), z.number().int().positive()]).nullable(), z.tuple([z.number().int().nonnegative(), z.number().int().positive()]).nullable()]).optional(),
  fest: z.tuple([z.tuple([z.number(), z.number()]).nullable(), z.tuple([z.number(), z.number()]).nullable()]).optional()
    .describe('Ballen links und rechts, x und z zur Figur bei Schlüssel null, Meter: Dort steht der Fuß schon, wenn der Schlag beginnt; null folgt der Aufnahme'),
  quer: z.tuple([z.number(), z.number(), z.number()]).describe('Normale der Schlagebene im Rahmen der Figur, +X rechts'),
}).strict().refine((h) => h.zeit ? h.wurzel && h.start === undefined : h.start !== undefined && h.tempo, 'Entweder start und tempo oder zeit und wurzel');

export const WaffenDaten = z.object({
  id: z.enum(['klinge', 'axt', 'speer']),
  name: z.string(),
  /** Kampfhaltung im Stand (Clip). */
  haltung: z.string(),
  kimodo: z.object({
    leicht: z.array(Holzschlag).length(2),
    schwer: Holzschlag,
  }).strict().optional(),
  /** Leichte Kette; der erste ist der Grundschlag. */
  leicht: z.array(WaffenSchlag).min(1),
  schwer: WaffenSchlag,
  lauf: WaffenSchlag,
}).strict();
export type WaffenDaten = z.infer<typeof WaffenDaten>;

/**
 * Reinigungswerte je Gegner (D389) — abgeleitet aus Angriffsmuster, Tempo und Gefährlichkeit, gemessen
 * mit `tools/reinigensim.ts` (Tabelle in `docs/design/BRACHLAND_Reinigen_v1.md` §6). Die Griffzahl
 * folgt aus beiden Werten: `ceil(dauer / halten)`; `npm run validate` hält sie im Band `griffe` aus
 * `content/reinigen.json`.
 */
export const GegnerReinigen = z.object({
  dauer: z.number().positive().describe('Sekunden Kanal bis gereinigt, über alle Griffe'),
  halten: z.number().positive().optional().describe('Sekunden, die ein Griff dieses Tier hält; ohne Angabe `halten` aus reinigen.json'),
  freiwillig: z.literal(true).optional().describe('Mensch, der den Befall gewählt hat (D385) — nur dann greift die Marke bei einem Menschen'),
}).strict();
export type GegnerReinigen = z.infer<typeof GegnerReinigen>;

/**
 * Gegner des Echtzeitkampfs (D194) — Tiere und Menschen, `content/gegner/`. Ohne Rolle: Gegner
 * weichen nicht aus, `echtzeit.ts` setzt eine leere. Elemente nur bei Tieren; `npm run validate`
 * prüft sie gegen die Kreatur gleichen Elements nicht, das tut `tests/echtzeit.test.ts` (D189).
 */
export const GegnerDaten = z.object({
  id: z.string(),
  elemente: z.array(Element).min(1).max(2).optional(),
  schlag: GegnerSchlag,
  kette: z.array(GegnerSchlag).optional(),
  folgeVorlauf: z.number().min(0.385).max(1).optional().describe('D959: Mindestvorlauf (s) der Folgeschläge, nicht mit ?zeichen=0; lang genug für ein eigenes Zeichen'),
  tempo: z.number().positive().optional().describe('m/s; ohne Angabe GEGNER_KI.tempo'),
  linien: z.array(KampfLinie).min(1).optional(),
  lebenMax: z.number().positive(),
  haltungMax: z.number().positive(),
  haltungErholung: z.number().nonnegative(),
  haltungRuhe: z.number().nonnegative(),
  betaeubt: z.number().nonnegative(),
  radius: z.number().positive(),
  hoehe: z.number().positive(),
  halbLaenge: z.number().nonnegative().optional(),
  /** Spielfigur und Gegner stehen aneinander an, statt ineinanderzulaufen (D794); ändert Abstände, je Gegner messen. */
  koerperfest: z.boolean().optional(),
  zucken: z.number().nonnegative().optional(),
  mensch: z.object({
    linienFolge: z.array(KampfLinie).min(1), deckung: KampfLinie,
    /**
     * D426: Gibt er beim ersten Haltungsbruch auf (Waffe fallen lassen, Hände heben, zurückweichen — `echtzeit.ts`
     * `gibtAuf`)? Ohne Angabe ja. `false` für die, die nicht aufgeben (Anführer). Das Feld steht im Block `mensch`,
     * damit kein Tier es tragen kann: Tiere geben nie auf.
     */
    gibtAuf: z.boolean().optional(),
    /** D1324: sein eigenes Stück aus `public/figuren/kampf/fein/<modell>-0.glb` und woher er es hat. Nur Bild, kein Kampfwert. */
    waffe: z.object({ modell: z.enum(['gatterblatt', 'einsatzaxt', 'jagdspiess']), herkunft: z.string().min(1) }).strict().optional(),
  }).strict().optional(),
  /**
   * D389: Reinigungswerte dieses Gegners — nur, wer reinigbar ist. Tiere (mit `elemente`) sind es;
   * Menschen nicht (D385), ausser `freiwillig`: wer den Befall gewählt hat (Grüne Mönche im Endstadium).
   * Ohne den Block gilt die Grössenformel aus `content/reinigen.json` (Regenten, Testgegner).
   */
  reinigen: GegnerReinigen.optional(),
  /**
   * D791: Wachlinie (nur Tiere). Es jagt nicht, es hält eine Grenze: Ausserhalb von `linie` m um seinen Posten geht
   * es im Kreis (`kreis` m, `gang` m/s); wer sie überschreitet, wird angegriffen — im festen Takt (`takt` s von
   * Ansage zu Ansage). Eine Parade bricht den Takt: Es hakt `haken` s, und die Marke greift auch ohne Wunden.
   */
  wache: z.object({
    linie: z.number().positive(), kreis: z.number().positive(), gang: z.number().positive(),
    takt: z.number().positive(), haken: z.number().positive(),
    /** Tempo (m/s), wenn es schwer verwundet weitergeht. */
    hinken: z.number().positive(),
    /** Dauer (s) des Zusammenbruchs, wenn es schwer verwundet ist — so lang wie der Clip. */
    zusammenbruch: z.number().positive(),
    /** So lange (s) muss es ungeschlagen geblieben sein, bevor ein Hieb es töten kann. */
    ablassen: z.number().positive(),
    /** Ab diesem Lebensanteil greift es nicht mehr an und geht nur noch seinen Kreis. */
    lahmAb: z.number().min(0).max(1),
    /** Womit es sich aus jedem Griff der Marke reisst — dieselbe Ansage jedes Mal. */
    aufbaeumen: GegnerSchlag,
    /** Ab diesem Abstand vom Posten gilt die Spielerin als abgezogen — Luft hinter der Linie für Rollen. */
    ab: z.number().positive(),
  }).strict().refine(w => w.kreis < w.linie && w.linie <= w.ab, 'Kreis innerhalb der Linie, Rückzug dahinter').optional(),
}).strict().refine(g => !g.wache || !!g.elemente?.length, 'eine Wachlinie ist ein Tier').refine(g => !(g.mensch && g.linien), 'Menschen schlagen nach linienFolge, nicht nach linien')
  .refine(g => !g.reinigen || (g.mensch ? g.reinigen.freiwillig === true : !!g.elemente?.length),
    'reinigen nur bei Tieren (mit elemente) oder freiwillig befallenen Menschen (D385)')
  .refine(g => !g.reinigen?.freiwillig || !!g.mensch, 'freiwillig befallen sind nur Menschen (D385)');
export type GegnerDaten = z.infer<typeof GegnerDaten>;

/** D1556 · Freies Manövrieren, getrennt von Schlag und Körperwerten. */
const Jagdweise = z.object({
  kraftN: z.number().positive(), abstandM: z.number().positive(),
  quer: z.number().positive().max(1), lauernS: z.number().positive(), scheuS: z.number().positive(),
}).strict();
const Beisser = Jagdweise.extend({ absetzenS: z.number().positive() });
export const GegnersinnDaten = z.object({
  herkunft: z.string().min(1), reibung: z.number().positive(), rueckwaerts: z.number().positive().max(1),
  leichteWunde: z.number().positive().max(1), flankeGrad: z.number().positive().max(180), wundAb: z.number().positive().max(1),
  reaktionS: z.number().positive(), lueckeS: z.number().positive(), rudelLuftM: z.number().positive(),
  warteAnteil: z.number().nonnegative().max(0.2),
  arten: z.object({
    wolf: Beisser.extend({ bissAbstandM: z.number().positive() }), fuchs: Beisser, myzelmolch: Beisser,
    keiler: Jagdweise, grathorn: Jagdweise, gams: Jagdweise,
    wegelagerer: Jagdweise, speermann: Jagdweise, axtmann: Jagdweise,
  }).strict(),
}).strict();
export type GegnersinnDaten = z.infer<typeof GegnersinnDaten>;

/** D1594 · Gleitreibung und Richtung beim Waffenkontakt. */
export const KampfflussDaten = z.object({
  herkunft: z.string().min(1),
  reibung: z.number().positive().max(1),
  seitlichGrad: z.number().positive().lt(90),
  abwaertsGrad: z.number().positive().lt(90),
  gegnerwaffen: z.record(Kennung, z.enum(['klinge', 'axt', 'speer'])),
}).strict();

/** D1515 · Ausschließlich für die renderfreie Kampfprobe. Zeiten in s, Längen in m. */
const Spielweise = z.object({
  reaktion: z.number().positive(), streuung: z.number().nonnegative(),
  fehler: z.number().min(0).max(1), reserve: z.number().nonnegative(),
});
export const KampfprobeDaten = z.object({
  herkunft: z.string().min(1),
  profile: z.tuple([
    Spielweise.extend({ name: z.literal('mittelmäßig') }),
    Spielweise.extend({ name: z.literal('gut') }),
    Spielweise.extend({ name: z.literal('sehr gut') }),
  ]),
  gegenproben: z.array(z.object({
    gegner: z.string().min(1), waffe: WaffenDaten.shape.id,
    profil: z.enum(['mittelmäßig', 'gut', 'sehr gut']), reserve: Spielweise.shape.reserve,
  }).strict()).min(1),
  saat: z.number().int().nonnegative(), laeufe: z.number().int().positive(),
  reichweitenanteil: z.number().positive().max(1), zugabe: z.number().nonnegative(),
  mindestens: z.number().positive(), start: z.number().positive(), regentenstart: z.number().positive(),
  bachHalbbreite: z.number().positive(), grenze: z.number().positive(), regentengrenze: z.number().positive(),
}).strict().refine(d => d.saat + d.laeufe <= 2 ** 32, 'Saatbereich überschreitet 32 Bit');
export type KampfprobeDaten = z.infer<typeof KampfprobeDaten>;

/** D903: Trinken im Kampf (`content/trinken.json`). Zeiten in Sekunden. */
export const TrinkenDaten = z.object({
  /** Vom Ansetzen bis der Schluck unten ist. Bis dahin bricht ein Treffer ab. */
  bisSchluck: z.number().gt(0).max(4),
  /** Danach, durch eine Rolle abkürzbar. */
  absetzen: z.number().min(0).max(2),
  /** Kostet ein abgebrochener Schluck trotzdem? */
  verschuettet: z.boolean(),
});
export type TrinkenDaten = z.infer<typeof TrinkenDaten>;

/**
 * D905: Ein Regent im Echtzeitkampf (`content/regentenkampf/`, Regeln in `src/spiel/regentenkampf.ts`). Name, Ort, Elemente und
 * Phasenschwellen bleiben in `content/regenten/`; hier stehen Körper, Schläge und Takt. Reichweiten zählen ab Körpermitte.
 */
const Regentenhieb = SchlagKern.omit({ kosten: true, reichweite: true, name: true, linie: true, hieb: true })
  .extend({ reichweite: z.number().positive().max(15).describe('Meter ab Körpermitte') });
export const Regentenkampf = z.object({
  id: Kennung,
  koerper: z.object({ radius: z.number().positive(), halbLaenge: z.number().nonnegative(), hoehe: z.number().positive() }).strict(),
  fest: z.boolean().describe('liegt fest und wendet nicht'),
  tempo: z.number().positive().max(6).optional().describe('m/s, nur wer nicht festliegt'),
  leine: z.number().positive().optional().describe('Meter um seinen Ort, weiter geht er nicht'),
  drehrate: z.number().positive().max(4).optional().describe('rad/s, nur wer nicht festliegt'),
  leben: z.number().positive(),
  haltung: z.number().positive(), haltungErholung: z.number().nonnegative(), haltungRuhe: z.number().nonnegative(),
  betaeubt: z.number().positive().describe('Sekunden nach einem Haltungsbruch'),
  umschalten: z.number().positive().describe('Sekunden, die er beim Phasenwechsel offen steht'),
  wach: z.number().positive().describe('Meter, ab denen er angreift'),
  pausen: z.array(z.number().positive()).min(2).max(4).describe('Sekunden zwischen zwei Angriffen, je Phase'),
  schlaege: z.array(Regentenhieb.extend({
    move: Kennung.describe('aus content/moves, steht auch bei den moves des Regenten'),
    winkel: z.tuple([z.number().min(0), z.number().max(180)]).describe('wo die Figur stehen muss, Grad zur Körperachse, 0 = vor dem Kopf'),
    phasen: z.tuple([z.number().int().min(1), z.number().int().max(4)]).describe('von, bis'),
    abstand: z.number().nonnegative().optional().describe('erst ab so vielen Metern bis zum Körper'),
    nurImWasser: z.literal(true).optional().describe('trifft nur, wer im Wasser steht'),
    kette: z.array(Regentenhieb.strict()).optional(),
  }).strict()).min(3).max(6),
  /** D1313, D1318: Fassung für ein grösseres Modell desselben Regenten. Körper, Reichweiten und Takt folgen dem Mass, Schaden und Pausen gleichen den längeren Takt aus. */
  gross: z.object({
    vor: z.number().describe('Meter, um die die Körpermitte im Kampf vor dem Ursprung des Modells liegt'),
    koerper: z.object({ radius: z.number().positive(), halbLaenge: z.number().nonnegative(), hoehe: z.number().positive() }).strict(),
    reichweiten: z.record(Kennung, z.number().positive().max(15)),
    takt: z.number().min(1).max(2).describe('Faktor auf jede Dauer: Ansage, Trefferfenster, Ausklang, Betäubung, Umschalten. Wurzel des Massstabs, dann fallen die Arme wie unter Schwerkraft'),
    schaden: z.number().min(.5).max(2).describe('Faktor auf den Schaden je Treffer'),
    pausen: z.array(z.number().positive()).min(2).max(4).describe('Sekunden zwischen zwei Angriffen, je Phase'),
  }).strict().optional(),
}).strict().refine(r => !r.gross || r.schlaege.every(s => r.gross!.reichweiten[s.move]) && Object.keys(r.gross.reichweiten).length === r.schlaege.length, 'gross nennt für jeden Schlag eine Reichweite')
  .refine(r => [r.tempo, r.leine, r.drehrate].every(w => (w === undefined) === r.fest), 'entweder fest oder mit tempo, leine und drehrate')
  .refine(r => r.pausen.every((_, i) => r.schlaege.filter(s => s.phasen[0] <= i + 1 && s.phasen[1] >= i + 1).length >= 2), 'je Phase mindestens zwei Schläge');
export type Regentenkampf = z.infer<typeof Regentenkampf>;

/**
 * D426: Aufgabe menschlicher Gegner beim ersten Haltungsbruch (`content/aufgabe.json`, gelesen von
 * `src/kampf/echtzeit.ts`). Wer aufgibt, greift nicht mehr an und weicht zurück; die Spielerin kann ihn bis zum Ende
 * der Frist noch töten, danach geht er (verschont). Ob ein Mensch aufgibt, steht am Gegner (`mensch.gibtAuf`).
 */
export const AufgabeDaten = z.object({
  rueckzug: z.number().positive().max(2).describe('m/s, mit denen er rückwärts von der Spielerin weg geht'),
  abstand: z.number().positive().max(15).describe('Meter bis zum Rand der Spielerin, bis zu denen er zurückweicht'),
  frist: z.number().positive().max(15).describe('Sekunden ab dem Haltungsbruch, bis er den Kampf verlässt (verschont)'),
  warum: z.string().optional(),
}).strict();
export type AufgabeDaten = z.infer<typeof AufgabeDaten>;

// --------------------------------------------------------------- Reinigen (Marke, D376)

/**
 * Reinigen als Kampfhandlung (Story-Bibel v2 §2, D374/D376): Die Marke bindet einen niedergerungenen
 * Befallenen und reinigt ihn, statt ihn zu töten. Werte in `content/reinigen.json`, Regeln in
 * `src/kampf/echtzeit.ts` (`setzeReinigenAn`, `schrittReinigen`), Herleitung und Messreihe in
 * `docs/design/BRACHLAND_Reinigen_v1.md`. Zeiten in Sekunden, Strecken in Metern.
 */
export const ReinigenDaten = z.object({
  reichweite: z.number().positive().max(4).describe('Meter, Mitte Spielerin bis Rand Ziel'),
  grunddauer: z.number().nonnegative().describe('Sekunden, die jede Reinigung mindestens kanalisiert'),
  lebenJeSekunde: z.number().positive().describe('so viel vom vollen Leben des Ziels arbeitet die Marke je Sekunde ab'),
  schwelle: z.number().gt(0).max(1).describe('Lebensanteil, über dem die Marke nicht greift (1 = keine Schwelle)'),
  wundAb: z.number().min(0).max(1).describe('Lebensanteil, ab dem das Ziel auch in der Erholung greifbar ist'),
  halten: z.number().nonnegative().describe('Sekunden, die die Marke ein gegriffenes Ziel am Boden hält (Betäubte zusätzlich den Rest ihrer Betäubung)'),
  haltenRudel: z.number().positive().describe('D896: höchstens so lange, solange noch ein anderer Gegner kämpft — der Griff muss in die Atempause der Meute passen'),
  loesen: z.number().nonnegative().describe('Sekunden vom Entschluss zu lösen bis die Spielerin frei ist'),
  nachhall: z.number().nonnegative().describe('Sekunden, die ein gehaltenes Ziel nach einem Abbruch höchstens noch benommen bleibt'),
  behaltBeiTreffer: z.number().min(0).max(1).describe('Anteil des Fortschritts, der einen Treffer übersteht'),
  verfallJeSekunde: z.number().nonnegative().describe('Fortschritt (0…1), der je Sekunde ohne Kanal verfällt'),
  verwundbar: z.number().min(1).max(3).describe('Schadensfaktor auf die kanalisierende Spielerin'),
  ausdauer: z.number().nonnegative().describe('Ausdauer beim Ansetzen'),
  ladung: z.number().nonnegative().describe('Markenladung je gelungener Reinigung'),
  verhaertet: z.object({
    dauerFaktor: z.number().min(1),
    ladung: z.number().nonnegative(),
  }).strict().describe('Verhärtete: nur mit Reinkultur, länger und teurer'),
  fassung: z.object({
    start: z.number().int().positive(),
    jeRegent: z.number().int().nonnegative(),
  }).strict().describe('Fassungsvermögen der Marke in Ladungen; füllt sich bei der Rast'),
  griffe: z.object({
    min: z.number().int().positive(),
    max: z.number().int().positive(),
  }).strict().refine(g => g.max >= g.min, 'max unter min')
    .describe('D379/D389: Band der Griffzahl je Gegner (`ceil(dauer / halten)`); `npm run validate` prüft jeden Gegner dagegen'),
}).strict();
export type ReinigenDaten = z.infer<typeof ReinigenDaten>;

// --------------------------------------------------------------- Einstellungen (D394)

/**
 * Einstellungen als Daten (D394, `docs/design/BRACHLAND_Menue-und-Einstellungen_v1.md` §6/§8): Jede
 * Einstellung ist ein Eintrag in `content/einstellungen.json`, kein Feld im Code. Der Store (noch nicht
 * gebaut) liest Standard und Wertebereich von hier, die Oberfläche baut ihre Zeilen daraus, und die
 * URL-Schalter aus `src/world/echt.ts` bleiben als Entwickler-Übersteuerung darüber liegen (`url`).
 *
 * `prioritaet`: M = muss vor dem ersten Fremdtest, S = soll vor Veröffentlichung, K = kann.
 * `wirkt`: `geraet` gilt für diesen Rechner (Grafik, Anzeige, Ton, Belegung), `spieler` für die Person
 * (Hilfen, Zugänglichkeit) — beim Export wandern nur `spieler`-Werte mit dem Spielstand mit.
 */
export const EINSTELLUNGS_GRUPPEN = ['grafik', 'anzeige', 'ton', 'steuerung', 'spiel', 'zugaenglichkeit', 'daten'] as const;
export const QUALITAETSSTUFEN = ['niedrig', 'mittel', 'hoch', 'ultra'] as const;

const einstellungsKopf = {
  id: z.string().regex(/^[a-z0-9-]+$/),
  gruppe: z.enum(EINSTELLUNGS_GRUPPEN),
  name: z.string().min(1).describe('Anzeigename, deutsch (Lokalisierung: Doc §8.3)'),
  hilfe: z.string().min(1).describe('ein Satz, was die Einstellung tut und was sie kostet'),
  prioritaet: z.enum(['M', 'S', 'K']),
  wirkt: z.enum(['geraet', 'spieler']),
  url: z.string().regex(/^[a-z0-9]+$/).optional().describe('heutiger URL-Schalter (ohne Fragezeichen), der denselben Wert übersteuert'),
  /**
   * D415: Wie der URL-Text in einen Wert dieser Einstellung übersetzt wird (`?weite=1.6` → `weit`). Ohne
   * Angabe gilt: Schalter `1`/`0`, Auswahl die Wert-id, Regler die Zahl — jeweils nur, wenn gültig.
   */
  urlWerte: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).optional(),
  neustart: z.boolean().optional().describe('wirkt erst nach Neuladen der Seite'),
};

export const Einstellung = z.discriminatedUnion('art', [
  z.object({
    ...einstellungsKopf,
    art: z.literal('schalter'),
    standard: z.boolean(),
    stufen: z.record(z.enum(QUALITAETSSTUFEN), z.boolean()).optional(),
  }).strict(),
  z.object({
    ...einstellungsKopf,
    art: z.literal('auswahl'),
    werte: z.array(z.object({ id: z.string().regex(/^[a-z0-9-]+$/), name: z.string().min(1) }).strict()).min(2),
    standard: z.string(),
    stufen: z.record(z.enum(QUALITAETSSTUFEN), z.string()).optional(),
  }).strict(),
  z.object({
    ...einstellungsKopf,
    art: z.literal('regler'),
    min: z.number(),
    max: z.number(),
    schritt: z.number().positive(),
    standard: z.number(),
    einheit: z.string().optional(),
    stufen: z.record(z.enum(QUALITAETSSTUFEN), z.number()).optional(),
  }).strict(),
]);
export type Einstellung = z.infer<typeof Einstellung>;

/** Liegt ein Wert im Bereich der Einstellung? Auch der Store prüft damit geladene und importierte Werte. */
export function einstellungsWertGueltig(e: Einstellung, wert: unknown): boolean {
  if (e.art === 'schalter') return typeof wert === 'boolean';
  if (e.art === 'auswahl') return typeof wert === 'string' && e.werte.some(w => w.id === wert);
  if (typeof wert !== 'number' || !Number.isFinite(wert) || wert < e.min - 1e-9 || wert > e.max + 1e-9) return false;
  const schritte = (wert - e.min) / e.schritt;
  return Math.abs(schritte - Math.round(schritte)) < 1e-6;
}

/**
 * D415: Vorschlag der Qualitätsstufe aus Geräte-Kennwerten (`src/spiel/qualitaetsvorschlag.ts`). Die
 * Regeln sind **Arbeitswerte ohne Messlauf** (Doc §6.1) — sie wählen eine Startstufe, die Bildzeit beim
 * Vorwärmen korrigiert sie. Erste passende Regel gewinnt.
 */
export const QualitaetsAutomatik = z.object({
  regeln: z.array(z.object({
    muster: z.string().min(1).describe('regulärer Ausdruck, ohne Gross-/Kleinschreibung, gegen den Renderer-Namen'),
    stufe: z.enum(QUALITAETSSTUFEN),
    warum: z.string().min(1),
  }).strict()),
  pixeldichte: z.array(z.object({
    muster: z.string().min(1).describe('regulärer Ausdruck wie bei den Stufenregeln'),
    hoechstens: z.number().min(1).max(2).describe('Bildpunkte je Bildschirmpunkt, Obergrenze'),
    warum: z.string().min(1),
  }).strict()).optional().describe('Obergrenze der Bildpunkte für einzelne Grafikchips; ohne Treffer gilt die volle Dichte'),
  ohneTreffer: z.enum(QUALITAETSSTUFEN).describe('Stufe, wenn keine Regel greift oder der Name fehlt'),
  mobilHoechstens: z.enum(QUALITAETSSTUFEN).describe('Handy/Tablet (grober Zeiger) nie darüber — ADR-0006: das Handy ist eine spätere eigene Stufe'),
  wenigKerneHoechstens: z.object({ kerne: z.number().int().positive(), stufe: z.enum(QUALITAETSSTUFEN) }).strict(),
  ultraBrauchtWebgpu: z.boolean().describe('Ultra nur, wenn der WebGPU-Pfad das Spiel trägt (Doc §6.1, ADR-0015)'),
  zielBildzeitMs: z.record(z.enum(QUALITAETSSTUFEN), z.number().positive()),
  runterAbAnteil: z.number().positive().describe('p95 über Ziel × Anteil → eine Stufe runter'),
  hochUnterAnteil: z.number().positive().describe('p95 unter Ziel × Anteil → eine Stufe hoch'),
}).strict();
export type QualitaetsAutomatik = z.infer<typeof QualitaetsAutomatik>;

export const Einstellungen = z.object({
  version: z.number().int().positive().describe('Version des Einstellungssatzes; steigt, wenn eine id entfällt oder ihre Bedeutung wechselt'),
  einstellungen: z.array(Einstellung).min(1),
  automatik: QualitaetsAutomatik.optional(),
}).strict().superRefine((d, ctx) => {
  const gesehen = new Set<string>();
  d.einstellungen.forEach((e, i) => {
    if (gesehen.has(e.id)) ctx.addIssue({ code: 'custom', path: ['einstellungen', i, 'id'], message: `id '${e.id}' doppelt` });
    gesehen.add(e.id);
    if (e.art === 'regler' && e.max <= e.min) ctx.addIssue({ code: 'custom', path: ['einstellungen', i, 'max'], message: 'max nicht über min' });
    if (e.art === 'auswahl' && new Set(e.werte.map(w => w.id)).size !== e.werte.length) {
      ctx.addIssue({ code: 'custom', path: ['einstellungen', i, 'werte'], message: 'Wert-id doppelt' });
    }
    if (!einstellungsWertGueltig(e, e.standard)) {
      ctx.addIssue({ code: 'custom', path: ['einstellungen', i, 'standard'], message: 'Standard liegt nicht im Wertebereich' });
    }
    for (const [stufe, wert] of Object.entries(e.stufen ?? {})) {
      if (!einstellungsWertGueltig(e, wert)) {
        ctx.addIssue({ code: 'custom', path: ['einstellungen', i, 'stufen', stufe], message: 'Stufenwert liegt nicht im Wertebereich' });
      }
    }
    // Nur Grafik hängt an Qualitätsstufen — sonst würde „Hoch“ still die Lautstärke ändern.
    if (e.stufen && e.gruppe !== 'grafik') {
      ctx.addIssue({ code: 'custom', path: ['einstellungen', i, 'stufen'], message: 'Stufenwerte nur in der Gruppe grafik' });
    }
  });
});
export type Einstellungen = z.infer<typeof Einstellungen>;

// ------------------------------------------------------- Belegung (D415)

/**
 * Eingabe als Aktionen (D415, Doc §6.4.1/§8.4): Der Code fragt Aktionen, nie Tasten. Tasten stehen als
 * `KeyboardEvent.code` (Lage, nicht Beschriftung), Maustasten als `Maus0`–`Maus2`, Gamepad-Knöpfe als
 * `Pad:<Name>` nach der Standardzuordnung der Gamepad API.
 *
 * **Kontext** sagt, in welchem Spielzustand eine Aktion gilt. Zwei Aktionen auf derselben Taste sind nur
 * dann eine Kollision, wenn sich ihre Kontexte überschneiden: `frei` (kein Ziel aufgeschaltet) und `ziel`
 * (Ziel aufgeschaltet) schliessen sich aus — so teilen sich Drehen und Zielwechsel Q/E, wie seit D168.
 */
export const EINGABE_KONTEXTE = ['immer', 'welt', 'kampf', 'frei', 'ziel'] as const;
export const Belegung = z.object({
  version: z.number().int().positive(),
  aktionen: z.array(z.object({
    id: z.string().regex(/^[a-z_]+$/),
    name: z.string().min(1),
    kontext: z.enum(EINGABE_KONTEXTE),
    tasten: z.array(z.string().min(1)).max(4).describe('Tastatur und Maus, Standardbelegung'),
    pad: z.array(z.string().regex(/^Pad:/)).max(2).describe('Gamepad-Grundbelegung, fest (A-29 (5))'),
    controller: z.array(z.string().regex(/^Pad:/)).max(2).optional().describe('Zusätzliche Knöpfe nur bei controller=1'),
    fest: z.boolean().optional().describe('nicht frei belegbar (Esc löst im Browser ohnehin den Zeiger)'),
    verdrahtet: z.boolean().describe('liest der Code die Aktion schon? Sonst nur vorgesehen'),
  }).strict()).min(1),
  geteilt: z.array(z.object({
    aktionen: z.tuple([z.string(), z.string()]),
    taste: z.string().min(1),
    warum: z.string().min(1),
  }).strict()).describe('bewusst geduldete Überschneidungen im Bestand, mit Begründung'),
  sperre: z.array(z.string().min(1)).describe('Tasten, die der Browser für sich behält'),
  doppel: z.array(z.object({
    knopf: z.string().regex(/^Pad:/),
    tippen: z.string().min(1),
    halten: z.string().min(1),
    schwelleS: z.number().positive(),
  }).strict()).describe('ein Knopf, zwei Aktionen nach Druckdauer (Gattung: B tippen = Rolle, halten = Rennen)'),
}).strict().superRefine((d, ctx) => {
  const ids = new Set<string>();
  d.aktionen.forEach((a, i) => {
    if (ids.has(a.id)) ctx.addIssue({ code: 'custom', path: ['aktionen', i, 'id'], message: `Aktion '${a.id}' doppelt` });
    ids.add(a.id);
    for (const t of a.tasten) if (d.sperre.includes(t)) ctx.addIssue({ code: 'custom', path: ['aktionen', i, 'tasten'], message: `${t} ist gesperrt` });
  });
  d.geteilt.forEach((g, i) => g.aktionen.forEach(a => {
    if (!ids.has(a)) ctx.addIssue({ code: 'custom', path: ['geteilt', i], message: `unbekannte Aktion '${a}'` });
  }));
});
export type Belegung = z.infer<typeof Belegung>;

// ------------------------------------------------------- Spielstand (D415)

/**
 * Laufzeit-Schema des Spielstands (D415, Doc §7.2): Laden und Import prüfen dagegen. **Bewusst
 * nachsichtig** — es prüft die Form der Felder, die das Spiel liest, und lässt unbekannte Felder durch
 * (`passthrough`). Ein zu strenges Schema wäre selbst ein Datenverlust: Was es ablehnt, lädt nicht.
 * Fehlende Felder ergänzt `ergaenzeStand` vorher aus `LEERER_STAND` (der Weg „ohne Versionssprung“).
 */
const kennung = z.string().min(1);
// D1601–D1608. Dimensionslose Ausschläge, Größe in cm. Die Originaliris bleibt ungefärbt.
const ausschlag = z.number().min(-1).max(1);
const anteilForm = z.number().min(0).max(1);
const figurfarbe = z.string().regex(/^#[0-9a-f]{6}$/i);
const originalOderFarbe = z.union([z.literal(''), figurfarbe]);
const Kopfform = z.object({
  breite: ausschlag, kiefer: ausschlag, nase: ausschlag, augenabstand: ausschlag, brauen: ausschlag, alter: anteilForm,
});
export const Figurenform = Kopfform.extend({
  narben: anteilForm, sommersprossen: anteilForm, augenfarbe: originalOderFarbe,
  groesse: z.number().int().positive(), statur: ausschlag,
});
const formmass = z.number().positive();
export const FigurenwahlDaten = z.object({
  quelle: z.string().min(1),
  groesse: z.object({ w: formmass, m: formmass, min: formmass, max: formmass })
    .refine(g => g.min <= Math.min(g.w, g.m) && Math.max(g.w, g.m) <= g.max),
  staturAnteil: anteilForm,
  rumpfMeter: z.object({ schenkel: formmass, huefte: formmass, brust: formmass, hals: formmass,
    schulter: formmass, arm: formmass }).refine(r => r.schenkel < r.huefte && r.huefte < r.brust && r.brust < r.hals && r.schulter < r.arm),
  formMillimeter: z.object({ breite: formmass, kiefer: formmass, nase: formmass,
    augenabstand: formmass, brauen: formmass, alter: formmass }),
  koepfe: z.array(Kopfform).min(6),
  augen: z.record(z.string(), originalOderFarbe), haar: z.record(z.string(), figurfarbe),
  haut: z.array(anteilForm).nonempty(), stoff: z.record(z.string(), originalOderFarbe),
});

// Grenze aus dem Oberflächenauftrag. Sogar mit Base64 und Vorspann höchstens 40 kB (ASCII).
export const VorschauWebp = z.string().max(40_000).regex(/^data:image\/webp;base64,UklGR[A-Za-z0-9+/]{6}XRUJQ[A-Za-z0-9+/]+={0,2}$/);
export const SpielzeitMs = z.number().int().nonnegative().safe();

export const SpielstandDaten = z.object({
  spielzeitMs: SpielzeitMs.optional(),
  vorschau: VorschauWebp.optional(),
  version: z.number().int().positive(),
  team: z.array(z.object({
    kreatur: kennung,
    stufe: z.number().int().min(1),
    erfahrung: z.number().finite(),
    kp: z.number().finite(),
    zustand: z.enum(['rein', 'befallen', 'verhaertet', 'rueckgefuehrt']).optional(),
  }).passthrough()),
  gefangen: z.array(kennung),
  besiegt: z.array(kennung),
  marionette: z.enum(['aktiv', 'erloschen']).optional(),
  /** D417 (Migration v3): gereinigte Tiere, Format wie `besiegt`. */
  gereinigt: z.array(kennung),
  /** D417: nur die Ladungen jetzt; Fassung, Läuterung, Stufe sind abgeleitet (`src/spiel/marke.ts`). */
  marke: z.object({ ladung: z.number().finite().min(0) }).passthrough(),
  tauchluft: z.object({ liter: z.number().finite().min(0), fuellung: z.number().int().min(0) }).optional(),
  position: z.tuple([z.number().finite(), z.number().finite()]),
  region: kennung,
  gesehen: z.array(kennung),
  beutel: z.record(z.string(), z.number().finite()),
  fragmente: z.array(kennung),
  orte: z.array(kennung),
  regenten: z.array(kennung),
  geheilt: z.array(kennung),
  talwandel: z.boolean().optional(),
  auftraege: z.record(z.string(), z.enum(['angenommen', 'abgeholt'])),
  /** D863: Uhr und Gedächtnis der Bewohner. Fehlt in Ständen ohne `?bewohner=1`. Beschädigt gilt es als leer (`ergaenzeStand`). */
  bewohner: Bewohnerstand.optional(),
  eimer: Eimerstand.optional(),
  richtungskampf: z.boolean(),
  held: z.object({ name: z.string(), form: Figurenform.optional().catch(undefined) }).passthrough().nullable(),
  waffenStufen: z.object({ klinge: z.number(), axt: z.number(), werkstatt: Werkstattstand.optional() }).passthrough(),
  lagerSieg: z.record(z.string(), z.number().finite()),
  /** D899: Tausch je Rast und bezahlte Reviere (`src/spiel/tausch.ts`). */
  getauscht: z.record(z.string(), z.number().int().min(0)).optional(),
  ruhelohn: z.array(kennung).optional(),
  /** D904: für einen Auftrag verscheuchte Kleintiere, Format wie `besiegt` (`src/spiel/kleintiere.ts`). */
  vertrieben: z.array(kennung).optional(),
  /** D1802: erlöste Tiere und Regenten (`src/spiel/erloesung.ts`), Format wie `besiegt`. */
  erloest: z.array(kennung).optional(),
  /** D1803: Regenten ohne Gleiter (`src/spiel/regentenlohn.ts`). */
  ohneGleiter: z.array(kennung).optional(),
  /** D900: Sudflasche (`src/spiel/sudflasche.ts`). */
  flasche: z.object({
    rast: z.number().int().min(0), getrunken: z.number().int().min(0),
    schlucke: z.number().int().min(0), staerke: z.number().int().min(0),
    /** D907: Kraut in der Flasche, gilt bis zur nächsten Rast. */
    beigabe: z.object({ gegenstand: kennung, rast: z.number().int().min(0), /** D914: das zweite Kraut. */ dazu: kennung.optional() }).optional(),
  }).optional(),
  /** D907: gepflückte Sammelstellen mit der Zahl der Rasten in diesem Augenblick (`src/spiel/kraeuter.ts`). */
  gepflueckt: z.record(z.string(), z.number().int().min(0)).optional(),
  /** D915: Fundstücke, deren Fund schon im Beutel war (`src/spiel/funde.ts`). */
  funde: z.array(kennung).optional(),
  /** D911: Bündel, die nach einem Tod draußen sind (`src/spiel/buendel.ts`). */
  buendel: z.array(z.object({ region: kennung, x: z.number().finite(), z: z.number().finite(), inhalt: z.record(kennung, z.number().int().positive()),
    getragen: z.object({ seit: z.number().finite(), rast: z.number().int().nonnegative() }).optional() })).optional(),
  /** D909: gelernte Techniken (`src/spiel/techniken.ts`). */
  gelernt: z.array(kennung).optional(),
  /** D908: gekochte Dauersude, jeder mit dem Gegner, dessen Teil darin ist (`src/spiel/dauersude.ts`). */
  gebraut: z.array(z.object({ sud: kennung, von: kennung })).optional(),
  /** D906: getragenes Kleidungsstück (`src/spiel/kleidung.ts`). */
  kleidung: kennung.optional(),
  letzteZuflucht: z.string().optional(),
  /** D416 (v3): gemeldete Begegnungen mit Lage; das Revier folgt aus der Lage. */
  begegnungen: z.array(z.object({
    art: z.enum(['getoetet', 'gereinigt', 'umgangen', 'verschont']),
    gegnerId: kennung, region: kennung,
    x: z.number().finite(), z: z.number().finite(), zeit: z.number().finite(),
    /** D426: Mensch statt Tier — zählt in keinem Revier, getötet beim Zähler der Mönche voll. */
    mensch: z.literal(true).optional(),
  }).passthrough()),
  /** D416 (v3): was Rasten an den Revieren entschieden haben. */
  reviere: z.object({
    rasten: z.number().int().min(0),
    leerFolge: z.array(kennung),
    je: z.record(z.string(), z.object({
      verhaertet: z.number().int().min(0).optional(),
      zugewandert: z.number().int().min(0).optional(),
      wartet: z.number().int().min(0).optional(),
    }).passthrough()),
    zuwanderer: z.array(z.object({
      id: kennung, kreatur: kennung, region: kennung, revier: kennung,
      quelle: kennung, quellRegion: kennung, quellId: kennung,
      x: z.number().finite(), z: z.number().finite(),
      stufe: z.number().int().positive(), drehung: z.number().finite(),
    })).optional(),
  }).passthrough(),
}).passthrough();

/** Die Hülle um den Stand (D415): trägt, was eine Platzliste zeigt, ohne `spiel` zu lesen. */
export const SpielstandHuelle = z.object({
  format: z.literal('brachland-spielstand'),
  version: z.number().int().positive(),
  geschrieben: z.string().min(1).describe('ISO-Zeit des Schreibens'),
  spiel: z.unknown(),
  pruefsumme: z.string().regex(/^[0-9a-f]{8}$/).optional().describe('FNV-1a über `spiel` (stabil sortiert), nur im Export'),
  einstellungen: z.record(z.string(), z.unknown()).optional().describe('nur Export: persönliche Einstellungen (`wirkt: spieler`)'),
}).passthrough();

// ------------------------------------------------------- Bewegung (D412)

/**
 * Bewegungswerte der Figur (D412, Entscheidungen D411 auf die Physik-Prüfung, `content/bewegung.json`).
 * Jeder Block nennt, was real gilt, warum das Spiel abweicht und wo es steht — „benannt und begründet, nie
 * still“ (D398). Gelesen von `src/spieler/tempo.ts`, `ausdauer.ts`, `gleiten.ts`, `bewegung.ts` und
 * `src/spiel/reiten.ts`; `tauchen` und `tragtier` sind Entwurf — `tauchen` liest kein Code, vom Tragtier liest
 * `reiten.ts` seit D413 Masse und Traglast (`traegt`), das Tier selbst gibt es nicht. Zeiten in Sekunden,
 * Strecken in Metern, Tempi in m/s.
 */
const Benannt = {
  real: z.string().min(1).describe('was in der Wirklichkeit gilt, mit „nicht belegt“, wo die Quelle fehlt'),
  warum: z.string().min(1).describe('warum das Spiel davon abweicht'),
  quelle: z.string().min(1),
};
const Tempo = z.number().positive().max(60);
const Schrittbahn = z.object({
  dauer: z.number().positive(), strecke: z.number().positive(),
  beckentempo: z.array(z.number().nonnegative()).min(3)
    .refine(v => v[0] === 0 && v.at(-1) === 0 && v.some(x => x > 0), 'Der Schritt führt aus der Ruhe wieder in die Ruhe'),
}).strict();
export const Bewegung = z.object({
  ausweichen: z.object({
    standard: z.number().positive(), kimodo: z.number().positive(), bremsen: z.number().positive(), ...Benannt,
    gemeinsam: z.object({
      unverwundbarVon: z.number().nonnegative(), unverwundbarBis: z.number().positive(),
      strecke: z.number().positive(), kosten: z.number().positive(),
    }).strict(),
  }).strict().refine(r => r.gemeinsam.unverwundbarVon < r.gemeinsam.unverwundbarBis &&
    r.standard > r.gemeinsam.unverwundbarBis && r.kimodo > r.standard && r.bremsen*r.kimodo**2 < 2*r.gemeinsam.strecke,
    'Schutzfenster innerhalb der Rolle, längere Kimodo-Rolle ohne Richtungsumkehr'),
  schritt: z.object({
    kosten: z.number().positive(),
    unverwundbarVon: z.number().nonnegative(), unverwundbarBis: z.number().positive(),
    folgeAb: z.number().positive(), halteschwelle: z.number().positive(), haltBis: z.number().positive().max(1.2), ...Benannt,
    bremsen: z.number().positive().max(6),
    bahnen: z.object({ seite: Schrittbahn, schraeg: Schrittbahn, zurueck: Schrittbahn }).strict(),
  }).strict().refine(s => s.unverwundbarVon < s.unverwundbarBis && s.unverwundbarBis <= s.folgeAb
    && Object.values(s.bahnen).every(b => s.folgeAb < b.dauer),
    'Im Ausweichschritt endet der Schutz vor der Folgeaktion'),
  sprung: z.object({ standard: Tempo, kimodo: Tempo, vorlaufStand: z.number().min(0).max(.1), standBis: Tempo, ...Benannt }).strict()
    .refine(s => s.kimodo < s.standard, 'Die Kimodo-Probe senkt den Absprung'),
  stand: z.string(),
  laufen: z.object({
    gehen: Tempo,
    rennen: z.object({ standard: Tempo, kimodo: Tempo }).strict()
      .refine(r => r.kimodo < r.standard, 'Die Kimodo-Probe senkt das Renntempo'),
    sprintAntritt: Tempo,
    sprintBremsen: Tempo,
    /** D1331: Antritt und Auslaufen des Laufschritts, m/s², Vorgabe, `?aufnahmen=0` schaltet ab. */
    laufAntritt: Tempo, laufBremsen: Tempo,
    /** D1331: grösste Drehung des Körpers in die Laufrichtung, Grad/s. */
    laufDrehen: z.number().min(120).max(720), laufWarum: z.string().min(1),
    /** D1339: Beträge in m/s² und dimensionslose Haftbeiwerte im freien Lauf. */
    kimodo: z.object({
      antritt: Tempo, bremsen: Tempo,
      muTrocken: z.number().positive(), muNass: z.number().positive(), muLose: z.number().positive(),
      loseBiome: z.array(z.string().min(1)), quelle: z.string().min(1),
    }).strict().refine(k => Math.max(k.muNass, k.muLose) < k.muTrocken, 'Auf nassem oder losem Boden sinkt die Haftung'),
    /** Werte, die `?renntempo=` am M1 zulässt; der Standard muss darunter sein. */
    rennenProbe: z.array(Tempo).min(1),
    ...Benannt,
  }).strict().refine(l => Object.values(l.rennen).every(v => l.rennenProbe.includes(v)),
    'rennenProbe muss beide Renntempi enthalten')
    .refine(l => l.rennenProbe.every(r => r > l.gehen), 'ein Probewert liegt nicht über dem Laufschritt'),
  /** D1832: Gehen in begehbaren Räumen. */
  innen: z.object({ gehen: Tempo, ...Benannt }).strict(),
  schleichen: z.object({
    tempo: Tempo, duckenS: z.number().positive(), hoehe: z.number().positive(),
    beckenTiefer: z.number().positive(), vorGrad: z.number().positive().lt(90),
    halmAbstand: z.number().positive(), aufmerken: z.number().positive(), sichtGedeckt: z.number().positive(),
    leiserTritt: z.number().positive().lt(1), geruch: z.number().positive(), windanteil: z.number().positive().lt(1),
    rascheln: z.number().positive(), hinsehenS: z.number().positive(), losgehenGrad: z.number().positive().max(90),
    spurS: z.number().positive(),
    nachsehenTempo: Tempo, suchradius: z.number().positive(), ...Benannt,
  }).strict().refine(s => s.sichtGedeckt < s.aufmerken && s.geruch * (1 + s.windanteil) < s.aufmerken
    && s.hinsehenS < s.spurS, 'Deckung muss helfen und die Spur das Hinsehen überdauern'),
  /** D942: Wie schnell die Figur ein aufgeschaltetes Ziel höchstens umrundet; darunter gilt `mindest` in m/s. */
  umkreisen: z.object({ gradJeSekunde: z.number().positive().max(360), mindest: Tempo, ...Benannt }).strict(),
  reiten: z.object({ gehen: Tempo, rennen: Tempo, ...Benannt }).strict()
    .refine(r => r.rennen > r.gehen, 'Reiten im Galopp muss schneller sein als im Schritt'),
  klettern: z.object({
    tempo: Tempo,
    reichweite: z.number().positive().describe('Meter Wand aus voller Ausdauer'),
    ...Benannt,
  }).strict(),
  fall: z.object({
    schadlosBis: z.number().positive(),
    toedlichAb: z.number().positive(),
    rolle: z.number().min(0).max(1).describe('Faktor auf den Schaden bei einer Rolle in der Landung'),
    rolleFenster: z.number().positive().max(1).describe('Sekunden vor dem Aufsetzen, in denen die Rolltaste als Rolle zählt (D413)'),
    endgeschwindigkeit: Tempo,
    ...Benannt,
  }).strict().refine(f => f.schadlosBis < f.toedlichAb, 'schadlosBis muss unter toedlichAb liegen'),
  kaelte: z.object({
    sinktNach: z.number().positive(),
    leerNach: z.number().positive(),
    anzug: z.string().regex(/^[a-z0-9-]+$/).describe('Gegenstand, der die Kälteuhr anhält'),
    ...Benannt,
  }).strict().refine(k => k.sinktNach < k.leerNach, 'sinktNach muss vor leerNach liegen'),
  tauchen: z.object({
    status: z.literal('entwurf'),
    tempo: Tempo,
    flascheLiter: z.number().positive(),
    fuelldruckBar: z.number().positive(),
    reserveBar: z.number().nonnegative(),
    verbrauchArbeit: z.number().positive().describe('l/min an der Oberfläche bei Arbeit'),
    zeitfaktor: z.number().positive(),
    ...Benannt,
  }).strict().refine(t => t.reserveBar < t.fuelldruckBar, 'Reserve über dem Fülldruck'),
  gleiter: z.object({ verhaeltnis: z.number().positive(), sinken: Tempo, ...Benannt }).strict(),
  tragtier: z.object({
    status: z.literal('entwurf'),
    id: z.string().regex(/^[a-z0-9-]+$/),
    name: z.string(),
    arten: z.array(z.string()).min(1),
    zustand: Zustand,
    masse: z.object({ min: z.number().positive(), max: z.number().positive(), belegt: z.boolean(), notiz: z.string().optional() }).strict(),
    traglastAnteil: z.number().positive().max(0.3),
    reiterLast: z.number().positive(),
    auftrag: z.string().regex(/^[a-z0-9-]+$/),
    /** Kein Gegner: Das Tier wird gereinigt, nicht bekämpft. Kampfwerte erst, wenn es je als Gegner dient. */
    kampfwerte: z.null(),
    text: z.string().max(400),
    real: z.string().min(1),
    quelle: z.string().min(1),
  }).strict()
    .refine(t => t.masse.min <= t.masse.max, 'masse.min über masse.max')
    // Physik (D398): Das leichteste Tier dieser Art muss den Reiter beim Traglastanteil tragen.
    .refine(t => t.masse.min * t.traglastAnteil >= t.reiterLast - 1e-9, 'das leichteste Tier trägt den Reiter nicht'),
}).strict().refine(b => Object.values(b.schritt.bahnen).every(s => s.strecke < b.ausweichen.gemeinsam.strecke)
  && b.schritt.kosten < b.ausweichen.gemeinsam.kosten,
  'Der Ausweichschritt führt weniger weit als die Rolle und kostet weniger Ausdauer')
  .refine(b => b.schleichen.tempo < b.laufen.gehen, 'Geducktes Gehen muss langsamer sein als der Laufschritt');
export type Bewegung = z.infer<typeof Bewegung>;

export const HauszugangDaten = z.object({
  breite: z.number().positive(),
  vorfeld: z.number().positive(),
  absturz: z.number().positive(),
  hangGrad: z.number().positive().lt(90),
  einbindung: z.number().positive(),
  quelle: z.string().min(1),
}).strict();

/** D1859: Hausfuß, Eingang und Standrohr wie gebaut. */
const anteilFuss = z.number().min(0).max(1), jeZustand = z.tuple([anteilFuss, anteilFuss, anteilFuss]), spanneFuss = z.tuple([z.number().positive(), z.number().positive()]).refine(([a, b]) => a < b);
const jeBauzeit = <T extends z.ZodTypeAny>(art: T) => z.object({ hof: art, nachkrieg: art, siebziger: art, neu: art }).strict();
const summeEins = (o: Record<string, number | undefined>) => Object.values(o).reduce<number>((a, b) => a + (b ?? 0), 0) <= 1 + 1e-9;
export const HausfussDaten = z.object({
  quelle: z.string().min(1),
  /** Gebäudenummern im Œntal, die Flo freigegeben hat oder die gerade in Arbeit sind. */
  ausgenommen: z.array(z.number().int().nonnegative()),
  streifen: z.object({
    breiteM: z.number().min(.3).max(.5), feldM: z.number().min(.3).max(1), hubM: z.number().positive().max(.05), maxGefaelle: z.number().positive().max(.6),
    randstein: z.object({ laengeM: z.number().positive().max(1), breiteM: z.number().min(.04).max(.1), hoeheM: z.number().min(.15).max(.3), ueberM: z.number().positive().max(.08) }).strict(),
    platteM: z.number().min(.3).max(.5),
    anteil: jeBauzeit(z.object({ kies: anteilFuss.optional(), platten: anteilFuss.optional(), pflaster: anteilFuss.optional() }).strict().refine(summeEins)),
    luecke: jeZustand, gekippt: jeZustand, erde: jeZustand,
  }).strict(),
  steine: z.object({ kiesM: spanneFuss, jeM2: z.number().int().positive().max(400), sichtM: spanneFuss, pflasterM: spanneFuss, pflasterSichtM: spanneFuss }).strict(),
  sichtM: spanneFuss,
  stufe: z.object({ ueberM: z.number().positive().max(.3), tiefeM: z.number().min(.27).max(.9), plattenM: z.number().positive().max(.1), vorM: z.number().positive().max(.05), faseM: z.number().positive().max(.03), abM: z.number().positive().max(.15) }).strict(),
  gelaender: z.object({ abM: z.number().positive().max(.5), hoeheM: z.number().min(.9).max(1.2) }).strict(),
  vordach: z.object({ tiefeM: z.number().min(.6).max(1.2), seiteM: z.number().positive().max(.5), anteil: jeBauzeit(z.object({ holz: anteilFuss.optional(), beton: anteilFuss.optional(), stahl: anteilFuss.optional() }).strict().refine(summeEins)) }).strict(),
  sockel: z.object({ vorM: z.number().positive().max(.05), profilM: z.number().positive().max(.05) }).strict(),
  standrohr: z.object({ hoeheM: z.number().min(.5).max(2), radiusM: z.number().min(.05).max(.08), abgerissen: jeZustand }).strict(),
}).strict();

/** D1506: Die abgetastete Kugelhülle muss ins vorhandene Wandraster passen (0,35 m). */
export const KamerafahrtDaten = z.object({
  radius: z.number().positive().max(0.31),
  einzug: z.number().positive(),
  rueckkehr: z.number().positive(),
  haltezeit: z.number().nonnegative(),
  vorsprung: z.number().nonnegative(),
  tempo: z.number().positive(),
  schwenk: z.number().positive().lt(Math.PI / 2),
  weitwinkel: z.number().min(55).lt(180),
  quelle: z.string().min(1),
}).strict().refine(k => k.einzug > k.rueckkehr, 'Einzug muss schneller als Rückkehr sein');

/** D1514: Die Auswahl bleibt vor der Figur oder Kamera, auch beim Halten eines Angebots. */
export const AktionsblickDaten = z.object({
  halbwinkelGrad: z.number().positive().lt(90),
  wechselGrad: z.number().nonnegative(),
  augenhoehe: z.number().positive(),
  zielhoehe: z.number().positive(),
  tuerhoehe: z.number().positive(),
  bodenfund: z.number().positive(),
  probenradius: z.number().min(0.005).max(0.03),
  kopfhoehe: z.number().positive(),
  brusthoehe: z.number().positive(),
  immerAb: z.number().positive(),
  nachsichtS: z.number().positive(),
  quelle: z.string().min(1),
}).strict().refine(b => b.wechselGrad < b.halbwinkelGrad, 'Der Blickwechsel muss im Blickfeld möglich bleiben');

/** SI-Werte der Physikprobe. Höhen in m, Zeit in s, Winkel des Standorts in Grad. */
// D1636. Kartenzüge in Fließrichtung. Stufen je [Station m, Gewicht, Breite m, Schrägversatz m, Knick m, Felsposition in Achteln der Breite ab Mitte].
export const Wildbachplan = z.object({
  region: z.literal('oental'), linien: z.array(z.number().int().nonnegative()).length(4),
  saat: z.number().int(), abfluss: positivSI, beckengefaelle: positivSI.max(.1), beckenbreite: positivSI,
  stufen: z.array(z.tuple([positivSI, positivSI, positivSI, z.number().finite(), z.number().finite(), z.number().int().min(-2).max(2)]))
    .nonempty().refine(a => a.every(([s], i) => !i || s > a[i - 1][0]), 'Stufen müssen talwärts folgen'),
  furt: z.tuple([positivSI, positivSI]).refine(([a,b]) => a < b),
  querstamm: positivSI, schraege: positivSI, radius: positivSI, schaumSekunden: positivSI,
  walzeMeter: positivSI.max(2), extinktion: positivSI, spritzhoehe: positivSI.max(.3),
  rauschsteine: z.array(z.tuple([z.number().int().nonnegative(), positivSI, z.number().min(-.8).max(.8), positivSI])),
  kiessaum: positivSI, hochgrasAb: positivSI, hanggrasAb: positivSI.max(4), banksteigung: positivSI.max(.38),
  krautJeMeter: positivSI, wurzelJeMeter: positivSI,
  kiesJeMeter: positivSI, farnJeMeter: positivSI, totholz: z.array(z.number().int().nonnegative()),
  gischtJeFall: z.number().int().positive(), nah: positivSI, tonBezug: positivSI,
  fein: z.object({
    absorptionProM: z.tuple([positivSI, positivSI, positivSI]).refine(([r,g,b]) => r > g && g > b,
      'Im klaren Wildbach wird Rot stärker als Grün und Grün stärker als Blau absorbiert'),
    streuungProM: positivSI, schluffProM: positivSI, gebietKm2: positivSI, speicherMmH: positivSI,
    hubMaxM: positivSI.max(.08), welleM: positivSI, welleMaxM: positivSI,
    filmM: positivSI.max(.08), nachlaufM: positivSI.min(1).max(2),
    aufprallM: z.tuple([positivSI.min(.20), positivSI.max(.60)]).refine(([a,b]) => a < b),
    gischtMm: z.tuple([positivSI, positivSI]).refine(([a,b]) => a < b),
    spannungNProM: positivSI,
    // Wellenlänge und Höhe (Tal bis Kamm) in m, Winkel zur Strömung in Grad.
    wellen: z.array(z.tuple([positivSI.min(.05).max(.40), positivSI, z.number().min(-90).max(90)]))
      .length(3).refine(w => w.reduce((s,[,h]) => s+h,0) < .02),
    seggenJeMeter: positivSI,
    ton: z.object({ fallHz: positivSI, laufHz: positivSI, bezugMeter: positivSI, gleitSekunden: positivSI })
      .strict().refine(t => t.fallHz < t.laufHz),
  }).strict().refine(f => f.welleM <= f.welleMaxM),
}).strict().refine(b => b.totholz.every(i => i < b.stufen.length), 'Totholz braucht eine Stufe')
  .refine(b => b.rauschsteine.every(([i]) => i < b.stufen.length)
    && new Set(b.rauschsteine.map(([i]) => i)).size === b.rauschsteine.length, 'Höchstens ein Rauschstein je Kolk')
  .refine(b => b.kiessaum < b.hochgrasAb && b.hochgrasAb <= b.hanggrasAb && b.hanggrasAb > .85,
    'Das Hochgras beginnt außerhalb des Kiessaums, an der Hangbank weiter oben');
export type Wildbachplan = z.infer<typeof Wildbachplan>;

export const Physik = z.object({
  schwerkraft: positivSI, luftdichte: positivSI, wasserdichte: positivSI, schalltempo: positivSI,
  startdatum: z.string().date(), breitengrad: z.number().min(-90).max(90),
  licht: z.object({
    nacht: z.number().min(-90), daemmerung: z.number().negative(), morgen: positivSI,
    tag: positivSI, mittag: positivSI.max(90), saum: positivSI.max(90),
  }).strict().refine(l => l.nacht < l.daemmerung && l.morgen < l.tag && l.tag < l.mittag, 'Lichtstufen nach Sonnenhöhe ordnen'),
  mittagshimmel: z.object({
    randStunden: positivSI, blendeStunden: positivSI, quelle: z.string().min(1),
    klarluft: z.object({
      rayleigh: positivSI, aerosol: positivSI, angstroem: positivSI, albedo: positivSI.max(1), g: Anteil,
      aerosolHoehe: positivSI, ozon: positivSI, bodenAlbedo: positivSI.max(1), dunstTiefe: positivSI,
    }).strict(),
  }).strict().refine(h => h.randStunden + h.blendeStunden <= 6, 'Blende muss vor Sonnenmittag enden'),
  holzdichte: positivSI, holzCw: positivSI, gerinnerauheit: positivSI, flutOst: positivSI, flutNord: positivSI,
  wind: z.object({
    x: z.number().finite(), z: z.number().finite(), tempo: z.number().finite().nonnegative(),
    boe: z.number().min(0).max(1), wellenlaenge: positivSI, bezugsdruck: positivSI, haarspitze: positivSI,
    wolkenfaktor: positivSI, moorfaktor: positivSI,
  }).strict().refine(w => Math.hypot(w.x, w.z) > 0, 'Windrichtung fehlt'),
  laterne: z.object({ masse: positivSI, widerstandsflaeche: positivSI, daempfung: positivSI }).strict(),
  weg: z.object({ stufenhoehe: positivSI, ebeneArbeit: positivSI, eimermasse: positivSI, stromflaeche: positivSI, bodenreibung: positivSI }).strict(),
  quelle: z.string().min(1),
}).strict().refine(p => p.holzdichte < p.wasserdichte, 'Treibholz muss schwimmen');
export type Physik = z.infer<typeof Physik>;

/** D1596–D1600. Zeit in Kalenderstunden, Böen in Spielsekunden. */
const wetterAnteil = z.number().min(0).max(1);
const wetterProfil = z.object({
  gewicht: positivSI, regenMmH: z.number().nonnegative().finite(), windMs: positivSI,
  ausGrad: z.number().min(0).lt(360), boe: Anteil, feuchte: wetterAnteil, gradC: z.number().finite(),
}).strict();
export const Wetterdaten = z.object({
  saat: z.number().int(), startAbschnitt: z.number().int(), abschnittH: positivSI, wechselH: positivSI,
  bezugM: z.number().finite(), abnahmeKProKm: positivSI, tageshubK: positivSI,
  maximumUhr: z.number().min(0).lt(24), streuungGrad: positivSI.max(90), boeS: positivSI,
  lagen: z.object({
    trocken: wetterProfil, bedeckt: wetterProfil, nieselregen: wetterProfil, landregen: wetterProfil,
    gewitter: wetterProfil, nebel: wetterProfil, foehn: wetterProfil,
  }).strict(),
  wasser: z.object({
    bodenH: positivSI, filmMm: positivSI, abfluss: positivSI.lt(1), laufzeitH: positivSI,
    bachH: positivSI, pegelMJeMm: positivSI,
  }).strict(),
  tritt: z.object({
    trocken: positivSI, nass: positivSI, schlamm: positivSI,
    tempoNass: positivSI.max(1), tempoSchlamm: positivSI.max(1), matschAb: Anteil,
  }).strict().refine(t => t.trocken > t.nass && t.nass > t.schlamm && t.tempoNass > t.tempoSchlamm),
  schleichen: z.object({ geruchVerlust: Anteil, hoerenVerlust: Anteil, vollwindMs: positivSI }).strict(),
  stoff: z.object({
    flaecheM2: positivSI, bezugKg: positivSI, grundKg: positivSI, grundTrockenS: positivSI, kuehlC: z.number().finite(), spanneK: positivSI, verlust: Anteil,
  }).strict(),
  elemente: z.object({
    regenVollMmH: positivSI, brandVerlust: Anteil, zunderVerlust: Anteil, stromBonus: Anteil,
    stromBodenM: positivSI, stromZuege: z.array(z.string().min(1)).min(1), pollenSinkenMs: positivSI,
  }).strict(),
  schutz: z.object({
    abMmH: positivSI, lehrwegM: positivSI, stammAbstandM: positivSI, dach: z.record(z.string(), z.string().min(1)),
  }).strict(),
  quelle: z.string().min(1),
}).strict().refine(w => w.wechselH <= w.abschnittH, 'Wechsel länger als Wetterabschnitt')
  .refine(w => Object.values(w.lagen).reduce((s, l) => s + l.gewicht, 0) === 100, 'Gewichte in Prozent');
export type Wetterdaten = z.infer<typeof Wetterdaten>;

/** D1767. Körpergröße je Bau der Spielfiguren in m. `roh`: gemessene Höhe des Baus vor dem Maßnehmen. */
export const Koerpergroessen = z.object({
  herkunft: z.string().min(1),
  groessen: z.record(z.string(), z.object({ groesse: positivSI.min(1.4).max(2.05), roh: positivSI.min(1.4).max(2.05) }).strict()),
}).strict();
export type Koerpergroessen = z.infer<typeof Koerpergroessen>;

// D1666. Anteile sind relative Änderungen, auch auf bereits glatten Flächen.
const regenstoff = z.object({ poren: Anteil, film: Anteil, trockenH: positivSI }).strict();
export const Regenbilddaten = z.object({
  stoffe: z.object({
    erde: regenstoff, weg: regenstoff, strasse: regenstoff, fels: regenstoff, rinde: regenstoff,
    putz: regenstoff, holz: regenstoff, dach: regenstoff, metall: regenstoff, glas: regenstoff, blatt: regenstoff,
  }).strict(),
  rest: Anteil, kronenschutz: wetterAnteil, dachschutz: wetterAnteil,
  blattSenkungM: positivSI, halmNeigungRad: positivSI.lt(Math.PI / 2), perlenBisM: positivSI,
  aufhellung: z.object({ wiese: positivSI, boden: positivSI, weg: positivSI, wand: positivSI }).strict(),
  grashimmel: z.object({ rotZuGruen: positivSI, blauZuGruen: positivSI }).strict(),
  fassade: z.object({ spruehnebel: wetterAnteil, laufbreiteM: positivSI, laufhoeheM: positivSI }).strict(),
  asphalt: z.object({ einzugsverhaeltnis: positivSI, auslaufM: positivSI, bruchrauheit: Anteil,
    neigungAb: positivSI, neigungVoll: positivSI,
  }).strict().refine(a => a.neigungAb < a.neigungVoll, 'Steigung der Bruchflanke in m/m'),
  mulde: z.object({ abNaesse: Anteil, tiefeM: positivSI, saumM: positivSI, ringTempoMs: positivSI,
    einzugM2: positivSI, laufbreiteM: positivSI, mindestGefaelle: positivSI, brechzahl: positivSI.gt(1),
    kieshoeheM: positivSI, himmelsanteil: wetterAnteil, streulicht: wetterAnteil,
    ringSteigung: positivSI, kroneS: positivSI, kronenglanz: wetterAnteil,
  }).strict(),
  fall: z.object({
    schichten: z.array(z.object({ bisM: positivSI, anzahl: positivSI.int() }).strict()).min(3).max(4)
      .refine(s => s.every((v, i) => !i || v.bisM > s[i-1].bisM), 'Schichten von nah nach fern'),
    reduziert: Anteil, belichtungS: positivSI, spritzerMs: positivSI,
    strichBelichtungS: positivSI, streukreisM: positivSI, strichDeckkraft: Anteil,
    strichDichte: wetterAnteil, fernBuendelM: positivSI,
    aufprallProS: positivSI.int(), traufenAbstandM: positivSI,
    tropfen: z.array(z.object({ durchmesserMm: positivSI, cw: positivSI }).strict()).min(1),
  }).strict(),
  quelle: z.string().min(1),
}).strict();
export type Regenbilddaten = z.infer<typeof Regenbilddaten>;

// D1722–D1724 · Maße im Weltmaßstab, relative Anteile einschließlich der Grenzen.
const wildMeter = z.number().finite().positive();
const wildAnteil = z.number().min(0).max(1);
const wildSpanne = (wert: typeof wildMeter) => z.tuple([wert, wert]).refine(([a,b]) => a < b);
const wildBaum = z.enum(['birke','weide','esche','ahorn','erle','obst','walnuss','fichte']);
const wildBoden = z.enum(['thuja','hainbuche','flieder','rose','brombeere','holunder','waldrebe','farn','schilf','pestwurz','goldrute','gras']);
const wildBestand = z.object({
  baeume: z.array(wildBaum), boden: z.array(wildBoden).min(1), alter: wildSpanne(wildAnteil),
  staemme: z.number().nonnegative(), horste: wildMeter,
}).strict().refine(b => (b.staemme > 0) === (b.baeume.length > 0));
const wildPunkt = z.tuple([z.number().finite(),z.number().finite()]);
const wildAuflage = z.tuple([wildPunkt,wildPunkt,wildPunkt]);
const wildMass = z.tuple([wildMeter,wildMeter]);
const wildFarbe = z.tuple([wildAnteil,wildAnteil,wildAnteil]);
export const Wildboden = z.object({
  konkurrenz:z.array(z.number().int().nonnegative()),
  nx:z.number().int().positive(), nz:z.number().int().positive(), rasterM:wildMeter,
  saat:z.number().int(), folge:z.string().regex(/^[A-Za-z0-9+/]+={0,2}$/),
}).strict().refine(b=>b.folge.length*3/4-(b.folge.endsWith('==')?2:b.folge.endsWith('=')?1:0)===Math.ceil(b.nx*b.nz/2));
export type Wildboden=z.infer<typeof Wildboden>;

export const Wildwuchsplan = z.object({
  haussaum:z.object({
    quelle:z.string().min(1),ecken:z.tuple([wildPunkt,wildPunkt,wildPunkt,wildPunkt]),zufahrt:wildMeter.int(),
    schnittM:z.object({strauch1:wildMeter,strauch4:wildMeter,nessel:wildMeter,farn:wildMeter}).strict(),
    wandPx:wildSpanne(wildMeter),wiesePx:z.tuple([wildMeter,wildMeter,wildMeter]),
    sockelPx:z.array(z.tuple([wildMeter,z.number().int().nonnegative()])),
    wand:z.object({strauch1:z.array(wildMeter),strauch4:z.array(wildMeter),nessel:z.array(wildMeter),farn:z.array(wildMeter)}).strict(),
    wiese:z.object({strauch1:z.array(wildMass),strauch4:z.array(wildMass),nessel:z.array(wildMass),farn:z.array(wildMass)}).strict(),
    horste:z.array(z.tuple([z.string().min(1),wildMeter,z.tuple([wildMeter,wildMeter,wildMeter,wildMeter])])),
    gruppenPx:z.array(z.tuple([wildMeter,wildMeter,z.number().int().nonnegative()])),
  }).strict().refine(s=>s.wiesePx[1]<s.wiesePx[2] &&
    s.sockelPx.every(([x,i])=>i<s.horste.length && x>=s.wandPx[0] && x<=s.wandPx[1]) &&
    s.gruppenPx.every(([x,y,i])=>
    i<s.horste.length && x<=s.wiesePx[0] && y>=s.wiesePx[1] && y<=s.wiesePx[2])),
  blatt3:z.object({quelle:z.string().min(1), jungM:wildSpanne(wildMeter), referenzPx:wildMass, zielM:wildMeter,
    strauchM:wildSpanne(wildMeter), nesselM:wildSpanne(wildMeter)}).strict()
    .refine(b => b.strauchM[0]/.8 <= b.strauchM[1]/1.25 && b.nesselM[0]/.8 <= b.nesselM[1]/1.25
      && b.zielM*.8 >= b.jungM[0] && b.zielM*1.25 <= b.jungM[1]),
  farbe3: z.object({
    quelle:z.string().min(1), kork:wildFarbe, grau:wildFarbe, borke:wildFarbe,
    borkeM:wildSpanne(wildMeter), altlaub:wildFarbe, streuTiefe:wildAnteil,
    streuRandM:wildMeter.max(.5), saumBreiteM:wildMeter, verwehungM:wildMeter,
  }).strict().refine(f=>f.saumBreiteM<f.streuRandM),
  scan: z.object({strauch1:wildMass, strauch4:wildMass, nessel:wildMass, keimling:wildMass,
    farn:wildMass, tanne:wildMass, aeste:wildMass, stamm:wildMass}).strict(),
  auflage: z.object({stamm:wildAuflage, aeste:wildAuflage}).strict(),
  brachensaum: z.object({restfugeM:wildMeter, randM:wildMeter, wandM:wildMeter, laub:wildAnteil, moos:wildAnteil}).strict(),
  wand:z.object({quelle:z.string().min(1),traufM:wildMeter,bankM:wildMeter,sockelM:wildMeter.max(.6),breiteM:wildMeter,algen:wildFarbe,moos:wildFarbe}).strict(),
  efeu4:z.object({quelle:z.string().min(1),alt:wildAnteil,jung:wildAnteil,fussM:wildSpanne(wildMeter),
    randM:wildMeter,gruenanteil:wildAnteil,rauheit:wildAnteil,helligkeit:wildSpanne(wildMeter),tonstreuung:wildAnteil,
    rot:wildSpanne(wildAnteil),blau:wildAnteil,dichtM:wildMeter,stockM:wildMeter,
    schrittM:wildMeter,dachAnteil:wildAnteil,durchlicht:wildAnteil,neigungGrad:wildSpanne(wildMeter.lt(90))})
    .strict().refine(e=>e.alt+e.jung<=1 && e.dichtM<e.schrittM && e.rot[0]-e.tonstreuung>e.blau && e.rot[1]+e.tonstreuung<1),
  streu4:z.object({quelle:z.string().min(1),braun:wildFarbe,ocker:wildFarbe,rauheit:wildAnteil,uebergangM:wildMeter}).strict(),
  ort4:z.object({quelle:z.string().min(1),haselM:wildSpanne(wildMeter.min(2).max(3.0625)),haselVorlageM:z.literal(2.45),haselRadius:wildMeter.min(.965),
    holunderM:wildSpanne(wildMeter.min(2.56).max(4)),holunderVorlageM:z.literal(3.2),holunderRadius:wildMeter.min(.52),
    faulbaumM:wildSpanne(wildMeter.min(3.44).max(5.375)),faulbaumVorlageM:z.literal(4.3),faulbaumRadius:wildMeter.min(.3),schattenlaub:z.tuple([z.number().min(0).max(2),z.number().min(0).max(2),z.number().min(0).max(2)]),
    brombeereM:wildSpanne(wildMeter.min(.96).max(1.5)),brombeereVorlageM:z.literal(1.2),brombeereRadius:wildMeter.min(.71),
    wandM:wildSpanne(wildMeter),zufahrtSchrittM:wildMeter,heckenschrittM:wildMeter,stauden:wildMeter.int().max(8),
    sockelM:wildSpanne(wildMeter),nesseln:wildMeter.int().max(10),farnLicht:wildAnteil,farnAnteil:wildAnteil,wieseM:wildSpanne(wildMeter),inselM:wildMeter,
    altgrasJeHa:wildMeter.int(),altgrasFernM:wildMeter,altgrasRadiusM:wildMeter,altgrasLicht:wildAnteil,
    stroh:wildAnteil,lager:wildAnteil,staudenAnteil:wildAnteil,rutenMittelM:wildMeter,
    horstM:wildSpanne(wildMeter),gruppenanteil:wildAnteil,scanNahM:wildMeter,rutenFernM:wildMeter,saumSchrittM:wildMeter,triebe:wildMeter.int().max(12),
    arten:z.array(wildBaum).nonempty(),lichtGrad:wildMeter.max(10),kopfM:wildMeter,jung:wildAnteil,
    duerr:wildAnteil,duerrM:wildSpanne(wildMeter.min(6).max(9)),bruch:wildAnteil}).strict(),
  saum3: z.object({hofM:wildMeter, wegrandM:wildMeter, unterwuchs:wildAnteil,
    quelle:z.string().min(1), brombeereM:wildMeter, buchenMass:wildMeter.min(.8).max(1.25),
    fugenproben:wildMeter.int().max(12), halmM:wildMeter}).strict(),
  dickicht: z.object({wandAnteil:wildAnteil, versatzM:wildSpanne(wildMeter),
    begleiter:wildMeter.int(), astAnteil:wildAnteil, nesselM:wildSpanne(wildMeter.min(.8).max(1.5)),
    wurfLaub:wildAnteil, streurandM:wildMeter, tannenAnteil:wildAnteil}).strict(),
  quelle: z.string().min(1), saat: z.number().int(),
  saumM: wildMeter, pflegeM: wildMeter, waldM: wildMeter,
  jungM: wildSpanne(wildMeter), hochM: wildSpanne(wildMeter), obstM: wildSpanne(wildMeter),
  obstJeHa: wildMeter, rieseM: wildSpanne(wildMeter), dachM: wildSpanne(wildMeter),
  rasterM: wildMeter, bestandM: wildMeter.min(30).max(120), gruppeM: wildMeter.min(30).max(120),
  lichtung: z.number().min(.15).max(.25), lichtgrenze: wildAnteil, durchlass: wildAnteil, kronenrandM: wildMeter,
  kronenbreite: z.record(wildBaum,wildMeter).refine(m => wildBaum.options.every(k => m[k])),
  laubRadius: wildAnteil, nadelRadius: wildAnteil, stammRadius: wildAnteil, stammabstandM: wildMeter,
  hangGrad: wildMeter.lt(90), hochlageM: wildMeter, senkeM: wildMeter, uferM: wildMeter, wasserM: wildMeter,
  lichtfenster: z.object({ anteil: wildAnteil, tiefeM: wildMeter, abHoeheM: wildMeter }).strict(),
  bewuchs: z.object({ waldrand: wildAnteil, forst: wildAnteil, flur: wildAnteil, aue: wildAnteil,
    kraut: wildAnteil, jung: wildAnteil, saum: wildAnteil, heckenlaenge: wildMeter.int(), heckenschrittM: wildMeter,
    heckenradius: wildAnteil, strauchradius: wildAnteil, verbiss: wildAnteil, wechselDichte: wildAnteil, wechselHoehe: wildAnteil }).strict(),
  freiraum: z.object({ hauptwegM: wildMeter.min(2.5), wechselM: wildMeter.min(.8).max(1.2),
    wandM: wildMeter, kampfM: wildMeter, begegnungM: wildMeter, lagerM: wildMeter, ortM: wildMeter, fundM: wildMeter }).strict(),
  hausspur: z.object({ quelle: z.string().min(1), punkt: z.tuple([z.number(), z.number()]), umkreisM: wildMeter }).strict(),
  sichtM: z.object({ baumNah: wildMeter, baumMittel: wildMeter, baumFern: wildMeter,
    strauchFern: wildMeter, kraut: wildMeter, holz: wildMeter }).strict()
    .refine(s => s.baumNah < s.baumMittel && s.baumMittel < s.baumFern),
  ereignisse: z.object({ rasterM: wildMeter, wurfbreiteM: wildMeter, wurflaengeM: wildMeter,
    wurf: wildAnteil, riese: wildAnteil, gruppe: wildAnteil, holzM: wildSpanne(wildMeter),
    radiusM: wildSpanne(wildMeter), auflageM: wildMeter }).strict().refine(e => e.wurf + e.riese + e.gruppe <= 1),
  gesellschaften: z.object({ schotter: wildBestand, hang: wildBestand, aue: wildBestand, garten: wildBestand,
    schutt: wildBestand, anflug: wildBestand, lichtung: wildBestand }).strict(),
  unterwuchsM: z.record(wildBoden, wildSpanne(wildMeter)).refine(m => wildBoden.options.every(k => m[k])),
}).strict().refine(p => p.saumM < p.pflegeM && p.pflegeM < p.waldM && p.jungM[1] === p.hochM[0]
  && p.durchlass < p.lichtgrenze && p.gesellschaften.lichtung.staemme === 0);
export type Wildwuchsplan = z.infer<typeof Wildwuchsplan>;

/** D1771: Jeder Gegenstand hat ein Stammstück, Orte und Figuren rufen es als Variante auf. */
const bauort=z.string().regex(/^(src|tools)\/[^#]+#\w+$|^public\/.+\.glb$/);
export const Stammstuecke=z.object({stuecke:z.array(z.object({
  id:z.string().min(1),
  /** Weitere Namen desselben Gegenstands. Unter ihnen darf nichts neu gebaut werden. */
  auch:z.array(z.string()),
  stamm:bauort,
  /** Was eine Variante ändern darf. */
  varianten:z.array(z.string()).min(1),
  /** Weitere vorhandene Bauten mit dem Grund, warum es sie noch gibt. */
  alt:z.array(z.object({wo:bauort,grund:z.string().min(20)}).strict()),
  /** Funktionen, die nur so heißen und etwas anderes tun. */
  fremd:z.array(bauort),
}).strict())}).strict();

/** D1809: Wie oft eine Figur dem Blick ausweicht und wie träge ihr Lid ist. */
const Blickart = z.object({ weicht: z.number().min(0).max(1), alter: z.number().min(5).max(100) }).strict();
export const BlickDaten = z.object({ figuren: z.record(z.string().regex(/^[a-z]+-[a-z]+$/), Blickart), sonst: Blickart, quelle: z.string().min(1) }).strict();
