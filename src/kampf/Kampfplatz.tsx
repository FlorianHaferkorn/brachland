/**
 * BRACHLAND — Übungsplatz: der Echtzeitkampf in der Welt (ADR-0007, Stufe 1 und 2)
 *
 * `?kampf=1` stellt zwei Wurzelkeiler vor die Spielerin (Stufe 2, D169), `?kampf=kapsel` die
 * Kapseln aus Stufe 1. Sonst ändert sich nichts: Das Rundensystem
 * läuft daneben weiter, die Kreaturen lösen weiter ihre Begegnungen aus (ADR-0007 §4 — Fassade
 * zuerst, Schnitt zuletzt).
 *
 * Die Regeln stehen in `kampf/echtzeit.ts` und sind dort getestet. Diese Datei tut drei Dinge:
 * Tasten in Absichten übersetzen, die Kampfwelt mit der Figur abgleichen, und zeichnen, was die
 * Regeln entschieden haben — **ohne ein einziges neues Asset**. Der Gegner ist eine Kapsel mit
 * Nase, sein Telegraf ein Bogen am Boden, der Schlag der Spielerin ein Fächer vor ihr. Das ist
 * Platzhalter mit Absicht: Stufe 1 soll zeigen, ob sich der Kampf richtig anfühlt, bevor ein Rig
 * gebaut wird, an dem sich das nicht mehr ändern lässt.
 *
 * ## Tasten
 *
 * U oder rechte Maustaste halten: Block/Parade (D173/D174) · J leicht (Kette je Waffe; im Lauf mit Shift der Laufangriff) · I schwer · K Rolle (Richtung aus
 * WASD, ohne Taste rückwärts; im Griff erst lösen, D417) · L Ziel auf/ab · F Reinigen (Markengriff, D417 —
 * `kampf/markengriff.ts`; Regeln unverändert in `echtzeit.ts`). Alle drei werden **gepuffert** (D171): Wer im
 * Schwung schon den nächsten drückt, wird bedient, sobald es geht. Die Maus bleibt
 * beim Blick: Ziehen dreht die Kamera, und ein Klick, der vielleicht ein Ziehen werden sollte, darf
 * keinen Schlag auslösen. Touch folgt mit Stufe 2 (ADR-0006: das Handy ist nachrangig).
 *
 * ## Ausdauer
 *
 * Eine Kasse für Klettern, Springen und Kampf — der Ref aus `main.tsx`. Der Kampf **verbraucht**
 * daraus, erholen lässt ihn nur `Spieler` (`ausdauerFremd`). Würde die Kampfsimulation ihre Erholung
 * zurückschreiben, erholte sich die Ausdauer doppelt so schnell, sobald ein Gegner in der Nähe steht.
 */
import { GELENKE_AN } from '../figur/gelenke.js';
import { bereiteGelenke, stelleGelenke } from '../spieler/gelenkbindung.js';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { SPIELPAUSE, useSpielbild } from '../scenes/spielbild.js';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { KIMODO } from '../spieler/aufnahmen.js';
import { bodenzeichenNetz, legeBodenzeichen } from './bodenzeichen.js';
import {
  SPIELERIN, KIMODO_SPIELERIN, neuerKaempfer, UEBUNGSGEGNER, WEGELAGERER, AXTMANN, SPEERMANN, linieFuer, PARADE, ZIELEN, vorwaerts, type Linie, type Schlag,
  aktiviereKampffluss, merkeWechsel, puffere, kannSchreiten, setzeBlockAn, loeseBlock, naechsterSchlag, simuliere, drehe, blickAuf, frei,
  WAFFEN, gefuehrteWaffe, ruesteAus, type Waffe, type WaffenArt, istSchwer, KOMBO_AB,
  type Kampfwelt, type Kaempfer, type Treffer, neueMarke, neueFlasche, setzeTrinkenAn, TRINK_MELDUNG, schlingeAnlegen, setzeGeraetAn, GERAET_MELDUNG, type Kampfgeraet,
} from './echtzeit.js';
import { kameraErlitten, reaktion, reaktionsVerlauf, schlagWucht, trefferBild, wegVomAngreifer, zielMasse, type Kamerastoss } from './gewicht.js';
import { spielerschritte } from '../ton/umwelt.js';
import { KAMPFTON, ladeKampfton, spieleKampfton } from '../ton/kampfton.js';
import { neuerStueckKampf, taktStueckKlang } from '../ton/stueckton.js';
import { drueckeReinigen, rolleImGriff, reinigenLage, GRIFF_MELDUNG } from './markengriff.js';
import { geflechtGeloest, gehtAb, kampfbericht, KREATUR_DER_ART, type Kampfbericht } from './kampfende.js';
import type { Kampfabschluss, Kampfmeldung } from './kampfabschluss.js';
import { neuerWildrueckzug } from './wildrueckzug.js';
import { WACHCLIP, fuehreSatz, IM_FELL, neuerSatz, wachBild, zuckStaerke, ZUCKEN, type Satz, type Wachbild } from './wachclip.js';
import { useMarionette } from '../scenes/Marionette.js';
import { useGelenktier } from '../scenes/Gelenktier.js';
import { LIEGEGRAS } from '../world/grasfluss.js';
import { LIEGEGRAS_AN, type Liegestelle } from '../spiel/liegende.js';
import { bodenNormale } from '../figur/fussboden.js';
import { MOLCH, molchTat } from '../world/molch-bewegung.js';
import { baueStufen, teileSkelett, TIERFEIN, type Gelenkart } from '../world/gelenktier.js';
import { ziehHaare, ziehHaareSanft } from '../world/haarzug.js';
import { WOLF_IM_SPIEL, WOLFWILD } from '../world/wolf-bewegung.js';
import { KEILER_FEIN } from '../world/keiler-bewegung.js';
import { MARIONETTE } from '../spiel/befall.js';
import type { Regent, Regentenkampf, Verhaerteter } from '../data/schema.js';
import { REGENT_WASSER, amKoerper, baueRegentenkampf, regentenbild, simuliereRegent, type Regentenbild, type Regentenlauf } from '../spiel/regentenkampf.js';
import { legeAn, neuerGurt, waehleGeraet, wirfKoeder, type Gurt } from './geraeteeinsatz.js';
import { Geraetebild } from './Geraetebild.js';
import { kameraVersperrt } from './sichtlinie.js';
import { schalterAn, GERAETEPROBE, AUSRUESTUNG_AN, WAFFENBAU_AN, GEGNERSINN, KAMPFPROBE, KAMPFFLUSS } from '../spiel/region.js';
import { ERLOESEN } from '../spiel/erloesung.js';
import { verhaerte } from '../spiel/verhaertete.js';
import type { Kleidungswerte } from '../spiel/kleidung.js';
import type { Lernbogen } from '../spiel/lernbogen.js';
import { baueKampfwelt, GEGNER_WERTE, type GegnerArt } from './gegnerregister.js';
import { WETTER } from '../spiel/wetter.js';
import { PALETTE } from '../world/palette.js';
import { reicht, type Ausdauer } from '../spieler/ausdauer.js';
import { KAMERAFREI_AN } from '../spieler/kamerafrei.js';
import type { Kollisionsfeld } from '../spieler/kollision.js';
import type { HoehenFeld } from '../world/lod.js';
import { aufSteg } from '../world/bachsteg.js';
import { trittflaeche } from '../world/trittflaeche.js';
import { bauchhoehe, type Tiefgang } from '../world/wehrlager.js';
import type { KampfStand } from '../ui/Kampfanzeige.js';
import { kreaturGeometrie, baueAnbau, saatAusId, wolfFell } from '../world/kreaturgestalt.js';
import { clone as klonSkelett } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { baueWindMaterial } from '../world/windmaterial.js';
import { haengeAnHand, baueSpeer, gleiteAmStiel } from './waffenhand.js';
import { GREIFT, GRIFF_AN, baueGriff, griffgestalt } from './griff.js';
import { KOERPER_AN, MIT_MASS } from '../spieler/koerpermass.js';
import { WAFFENFEIN, bereiteFein, fasseAn, feinePfad } from './waffenfein.js';
import { kameraZustand, kampfUhr, ZEITLUPE } from './kamerazustand.js';
import { baueSpritzer, SPRITZER_FARBE } from './spritzer.js';
import { GERAETE_AN } from './flammenlicht.js';
import { GERAETEBILD, geraeteRuhe } from './abflammgeraet.js';
import GERAETE_ROH from '../../content/geraete.json';
import { Geraete } from '../data/schema.js';
import { schadenFaktor } from '../spiel/schmiede.js';
import { baueKleiderfall } from '../spieler/kleiderfall.js';
import { nutzeVideoclips } from '../spieler/nutzeVideoclips.js';
import { LEBENSBALKEN, REGENTENHINWEIS, regentenzeile } from '../ui/balkenlauf.js';
import { deckungsart, VIDEOCLIPS, VIDEO_HELD, VIDEO_WOLF, type Deckungsart } from '../spieler/videoclips.js';
import { gestaltPfad, HELD_CLIPS, legeGestaltAn, type HeldWahl } from '../spieler/held.js';
import { kampfdruck, neueKampfabsicht, zielEingabe } from './kampfeingabe.js';
import { CONTROLLER } from '../spieler/controller.js';
import { aktionenVon, aktiv, tastenVon, umgeschaltet, type Haltemodus } from '../spieler/eingabe.js';
import { gleicheAb, merke, type Abgleich } from './lebensvorrat.js';
import { freieWaffenwahl, kampfEntschieden, neuerKampfdruck, naechsteWaffe, rollrichtung, unterbrichFreieAktion } from './freieaktionen.js';
import { ausweichtaste, type Ausweichdruck, type Ausweichen, type Ausweichwechsel, type Rollenzustand } from './rollenvorrang.js';
import { bindePadAusweichen, padAchsen, verwerfePadTipp } from '../spieler/gamepad.js';
import { einstellungen } from '../spiel/einstellungen.js';
import { Koerperfein, PosenTraegheit, elternkarte, fussKnoten, messeGang, sammleKnochen, teileClip, type FeinEingabe } from '../figur/laufzeit.js';
import { baueSohlenkontakt } from '../spieler/sohlenkontakt.js';
import { baueKlingenprobe } from '../figur/klingenprobe.js';
import { figurfeinAn } from '../figur/schalter.js';
import { nachfahren, RIG_MENSCH } from '../figur/ebenen.js';
import { hangLage, RIG_VIERBEINER, tierGang } from '../figur/vierbeiner.js';
import { findeLiegende, legeAufBoden, legeTierAnHang, type Liegende } from '../figur/niederlage.js';
import { ansagePose, leereZusatz, neuerZusatz, schuettelPose, seitenZeichen, sturzVerlauf, taumelPose, wendeSchritt, type Zusatz } from '../figur/ansage.js';
import { ansageProfil, GEGNERBILD } from '../figur/gegnerwerte.js';
import { hiebClipzeit, satzZeit, spannZeiten, type Hiebmarken } from '../figur/kette.js';
import { ausholWelle, bisTreffer, ERGEBEN, gangHuefte, KAMPFBILD, klingenreflex, mitFestenKoerpern, mitFolgeAnsage, mitParadeLohn, REGENTENZEICHEN, SCHLAGFLAECHE, TREFFERHELL, ZEICHEN, zeichenSpannung } from './kampfbild.js';
import { leseClipmarken } from '../figur/clipmarken.js';
import type { Gang } from '../figur/fortbewegung.js';
import { FIGUR, GRAD } from '../figur/werte.js';
import CLIPMARKEN_ROH from '../../content/clipmarken.json';

/**
 * D415: Pfeile, die im Kampf die Linie wählen (Bestand D174), zählen nicht als Richtung für Rolle und
 * Laufangriff — vor D415 las der Kampf dafür nur W/A/S/D. So bleibt das Gefühl gleich.
 */
const LINIEN_TASTEN = () => new Set(['linie_oben', 'linie_unten', 'linie_links', 'linie_rechts'].flatMap(tastenVon));
/** Aussehen des Wegelagerers (D175). */
export const WEGELAGERER_WAHL: HeldWahl = {
  name: 'Wegelagerer', geschlecht: 'm', koerper: 'm', kleid: 'bauer', haar: 'Buzzed', bart: true,
  haut: 0.55, haarfarbe: '#2a1d15',
  // D187: Bauernkleidung, rostrot getönt — als Waldläufer trug er dasselbe wie die Spielerin und war im
  // Getümmel nicht von ihr zu unterscheiden (im Bild gefunden, D186; die Tönung allein reichte nicht).
  kleidfarbe: '#a8452a',
};
/** D184: Speerfrau und Axtmann — andere Gestalt, damit die Waffe schon von Weitem zu lesen ist. */
export const SPEERMANN_WAHL: HeldWahl = {
  name: 'Speerfrau', geschlecht: 'w', koerper: 'w', kleid: 'bauer', haar: 'Buns', bart: false,
  haut: 0.3, haarfarbe: '#6b4a2a', kleidfarbe: '#4a6a8f',
};
export const AXTMANN_WAHL: HeldWahl = {
  name: 'Axtmann', geschlecht: 'm', koerper: 'm', kleid: 'bauer', haar: 'Kahl', bart: true,
  haut: 0.7, haarfarbe: '#1a1410',
};

/**
 * Wer auf dem Platz steht (D169). `keiler` ist Stufe 2: der Wurzelkeiler aus der Welt, mit
 * seinem Modell und dem Gang aus dem Shader (D138); `kapsel` der Platzhalter aus Stufe 1,
 * bleibt als Vergleich (`?kampf=kapsel`).
 */
export { GEGNER_ARTEN, type GegnerArt } from './gegnerregister.js';
/** Modell je Art (D170). Die Kapsel hat keins. */
// D417: dieselbe Zuordnung zählt die Aufträge nach Kreatur (`kampf/kampfende.ts`).
const MODELL: Partial<Record<GegnerArt, string>> = KREATUR_DER_ART;

/**
 * Tiere mit Rig (D172, `tools/kampftierbau.py`): dasselbe Modell wie in der Welt, an das Skelett
 * seiner Quelle gebunden, mit deren Clips. Scheitel und Durchzug des Angriffs in Clipsekunden —
 * gemessen am Weg des Kopfknochens (`.cache/tierclip.py`): Der Wolf holt bis Bild 6 aus und ist bei
 * Bild 10 vorn, der Hirsch senkt den Kopf ab Bild 2 und stösst bis Bild 6.
 */
interface RigCfg {
  datei: string; angriff: string; scheitel: number; durchzug: number;
  /** Haltung im Stand (D184); ohne Angabe die der Klinge. */
  stand?: string;
  /** Mensch (D174): Clip je Linie, Scheitel/Durchzug in Clipsekunden, wie bei der Spielerin. */
  linien?: Record<Linie, { clip: string; scheitel: number; durchzug: number; weit?: string }>;
  /** D458: Deckung der Waffe — kurz gehoben, wenn ein Hieb der Spielerin in die gedeckte Linie geht (nur Bild). */
  deckung?: string;
}
/**
 * D458 (A-51 (1)): Scheitel und Durchzug eines Clips der Spielfigur aus den Clipmarken von D456
 * (`content/clipmarken.json`, Bildnummern) in Clipsekunden; die Zahlen dahinter gelten, falls die Marke fehlt.
 * **Nur Clipzuordnung** — Vorlauf, Aktiv und Erholung des Gegners stehen in `content/gegner/*.json`.
 */
const MARKEN_ROH = CLIPMARKEN_ROH as { bildrate: number; clips: Record<string, { scheitel?: number; durchzug?: number } | undefined> };
const hiebAus = (clip: string, scheitel: number, durchzug: number) => {
  const m = MARKEN_ROH.clips[clip], r = MARKEN_ROH.bildrate || 24;
  return { clip, scheitel: (m?.scheitel ?? scheitel) / r, durchzug: (m?.durchzug ?? durchzug) / r };
};
/** D957: Waffenfamilie eines Gegners für den Ton. */
const GEGNERWAFFE: Partial<Record<GegnerArt, WaffenArt>> = { wegelagerer: 'klinge', speermann: 'speer', axtmann: 'axt' };
const KLINGENPROBE = schalterAn('klingenprobe');
/** D458: Kettenmarken (Einstieg, Kettenpose) wie bei der Spielfigur (`figur/kette.ts`). */
const KETTENMARKEN = leseClipmarken(CLIPMARKEN_ROH);
const RIG: Partial<Record<GegnerArt, RigCfg>> = {
  // D174: der Wegelagerer. D458 (A-51 (1)): die eigenen Klingenclips von D456 statt der UAL2-Clips `Klinge_U_*` —
  // sie beginnen und enden in der Hut `Klinge_Stand`, in der er steht. **Seite:** `rechts` ist die Seite, die die
  // Spielerin rechts im Bild sieht, also die Linke des Angreifers — `Klinge_Hieb_B` holt nach links aus (`hand_r`
  // am Scheitel 22 cm links des Beckens, gemessen), `Klinge_Hieb_A` nach rechts. So lag es auch mit `Klinge_U_A/B`.
  wegelagerer: { datei: 'wanderer', ...hiebAus('Klinge_Hieb_A', 6, 9), angriff: 'Klinge_Hieb_A', deckung: 'Klinge_Block', linien: {
    rechts: { ...hiebAus('Klinge_Hieb_B', 6, 9), weit: 'Gegner_Hieb_B' },
    links: { ...hiebAus('Klinge_Hieb_A', 6, 9), weit: 'Gegner_Hieb_A' },
    oben: hiebAus('Klinge_Schwer', 14, 18),
    unten: hiebAus('Klinge_Stich', 9, 13),
  } },
  // D184: Speerfrau und Axtmann mit den Clips ihrer Waffe (gleiches Skelett wie die Hauptfigur).
  speermann: { datei: 'wanderer', angriff: 'Speer_Stoss', scheitel: 9 / 24, durchzug: 13 / 24, stand: 'Speer_Stand', deckung: 'Speer_Block', linien: {
    rechts: { clip: 'Speer_Stoss', scheitel: 9 / 24, durchzug: 13 / 24 },
    links: { clip: 'Speer_Stoss', scheitel: 9 / 24, durchzug: 13 / 24 },
    oben: { clip: 'Speer_Weit', scheitel: 14 / 24, durchzug: 18 / 24 },
    unten: { clip: 'Speer_Stoss', scheitel: 9 / 24, durchzug: 13 / 24 },
  } },
  axtmann: { datei: 'wanderer', angriff: 'Axt_Schwer', scheitel: 20 / 24, durchzug: 25 / 24, stand: 'Axt_Stand', deckung: 'Axt_Block', linien: {
    rechts: { clip: 'Axt_Quer', scheitel: 10 / 24, durchzug: 15 / 24 },
    links: { clip: 'Axt_Quer', scheitel: 10 / 24, durchzug: 15 / 24 },
    oben: { clip: 'Axt_Schwer', scheitel: 20 / 24, durchzug: 25 / 24 },
    unten: { clip: 'Axt_Lauf', scheitel: 7 / 24, durchzug: 11 / 24 },
  } },
  wolf: { datei: 'k7-wolf', angriff: 'Attack', scheitel: 6 / 24, durchzug: 10 / 24 },
  // D1369: Skelett nur mit `?tierfein=1`. Für den Hauerstoss fehlt eine Aufnahme: Er steht im Clip still, Ansage und Stoss bleiben die von D169/D458.
  keiler: { datei: 'wurzelkeiler', angriff: 'Idle', scheitel: 0, durchzug: 0 },
  grathorn: { datei: 'grathorn', angriff: 'Attack_Headbutt', scheitel: 2 / 24, durchzug: 6 / 24 },
  // D173: Fuchs zieht den Kopf bis Bild 4 zurück und ist bei 8 vorn; das Reh stösst von 1 bis 4.
  fuchs: { datei: 'spuerfuchs', angriff: 'Attack', scheitel: 4 / 24, durchzug: 8 / 24 },
  gams: { datei: 'nebelgams', angriff: 'Attack_Headbutt', scheitel: 1 / 24, durchzug: 4 / 24 },
};
/** Feine Tiere mit Nah- und Fernstufe (`?tierfein=1`), nach dem Namen ihrer Kreatur. */
const STUFENTIERE: Readonly<Record<string, Gelenkart>> = { 'k7-wolf': WOLF_IM_SPIEL, wurzelkeiler: KEILER_FEIN };
interface RigVorlage {
  scene: THREE.Object3D; clips: THREE.AnimationClip[];
  /** Mensch (D174): eigenes Material behalten, diese Waffe an die Hand. */
  waffe?: THREE.Object3D;
  /** Aussehen der Gestalt (D175). */
  wahl?: HeldWahl;
}
interface Rig {
  /** D764: Netz des Befalls; ein gereinigtes Tier trägt es nicht mehr. */
  befall?: THREE.Object3D;
  /** D853: Nah- oder Fernstufe nach Abstand zur Kamera, nur mit `tierfein`. Ersetzt `befall`. */
  stufe?: ReturnType<typeof baueStufen>;
  stoff?: ReturnType<typeof baueKleiderfall>;
  mixer: THREE.AnimationMixer;
  aktion(name: string): THREE.AnimationAction | null;
  aktiv: THREE.AnimationAction | null;
  /** Zuletzt gesehener Schwung — ein neuer startet den Angriff von vorn. */
  schwung: number;
  treffer: number;
  /** D429: Die Fällaxt gleitet durch die rechte Hand, die linke hält das Stielende — nach jedem Mixer-Schritt. */
  gleite?: () => void;
  /** D1327: gibt vor dem Mixer die Bewegung des Clips an Fingern und linkem Arm zurück. */
  loese?: () => void;
  /** D951: Auflagepunkte des Menschen, wenn er tot am Boden liegt. */
  liegende?: Liegende;
  /** D457: Inertialisierung der Clipwechsel (menschliche Gegner), beim ersten Bild angelegt. */
  traegheit?: PosenTraegheit;
  /** D458: die Waffe an der Hand und ihre Lage dort — wer aufgibt (D426), lässt sie fallen; die neue Runde hängt sie zurück. */
  waffe?: { obj: THREE.Object3D; heim: THREE.Object3D; pos: THREE.Vector3; quat: THREE.Quaternion; skal: THREE.Vector3; liegt: boolean; /** D957: eigener Stahl für den Lichtreflex. */ stahl: THREE.MeshStandardMaterial[] };
}

/**
 * D458: Laufzeit der Bewegung je Gegner mit Skelett (`src/figur/`, Schalter `figurfein`): Übergänge mit
 * Inertialisierung, Körper über den Clips (Drehkette, Blick, Atem, Trefferfeder, Füsse am Boden; Tiere mit
 * Rumpflage je Beinpaar), Gang nach dem **gemessenen** Tempo der Clips. Beim Bau angelegt, im Bild ohne neue Objekte.
 */
interface PuppeFein {
  sohle?: ReturnType<typeof baueSohlenkontakt>;
  klingenprobe?: ReturnType<typeof baueKlingenprobe>;
  koerper: Koerperfein; traegheit: PosenTraegheit; eingabe: FeinEingabe;
  /** Schritt und Galopp (Mensch: Gehen und Laufen): Tempo am Clip gemessen, Dauer des Zyklus. */
  schritt: Gang; galopp: Gang | null; imGalopp: boolean; gleiten: number;
  aktiv: Set<THREE.AnimationAction>; schluessel: string; an: boolean;
  /** Mensch: Ober- und Unterkörper eines Clips als eigene Aktionen (Ebenen, D457). */
  teil(name: string, halten?: boolean): { ober: THREE.AnimationAction; unter: THREE.AnimationAction } | null;
  /** Die Aufgabe-Haltung steht schon — ein Wechsel Stehen ↔ Zurückweichen hebt die Hände nicht neu. */
  aufgabeSteht: boolean;
  marke: Hiebmarken;
  /** D957: Hüfte in Laufrichtung (geglättet, Radiant) und ob die Beine rückwärts laufen. */
  huefte: number; rueck: boolean; tief: number;
}

/** D458: Kosten der Gegner-Laufzeit je Bild — `window.__gegnerfein` in der Konsole (Mittel über 120 Bilder). */
const gegnerMessung = { ms: 0, bilder: 0, msMittel: 0, gegner: 0, zaehler: 0, gleiten: [] as number[], gang: [] as string[] };
if (typeof window !== 'undefined') (window as unknown as { __gegnerfein?: typeof gegnerMessung }).__gegnerfein = gegnerMessung;

function baueFein(obj: THREE.Object3D, rig: Rig, clips: readonly THREE.AnimationClip[], mensch: boolean): PuppeFein | undefined {
  const plan = mensch ? RIG_MENSCH : RIG_VIERBEINER, vw = GEGNERBILD.vierbeiner;
  // In der Ruhelage, vor jedem Mixer-Schritt: Tierläufe bekommen hier ihre Sohlenpunkte.
  const fuesse = fussKnoten(obj, plan);
  const finde = (n: string) => clips.find(c => c.name === n);
  const gehClip = finde('Walk'), schnellClip = finde(mensch ? 'Run' : 'Gallop');
  if (!gehClip || fuesse.some(f => !f)) return undefined;
  const ff = fuesse as THREE.Object3D[], standH = mensch ? FIGUR.gang.standHoehe : vw.gang.standHoehe;
  const mg = messeGang(obj, gehClip, ff, standH), ms = schnellClip ? messeGang(obj, schnellClip, ff, standH) : null;
  const schritt: Gang = { tempo: mg.tempo ?? (mensch ? FIGUR.gang.gehen : vw.gang.gehen), dauer: gehClip.duration };
  const galopp: Gang | null = schnellClip
    ? { tempo: Math.max(ms?.tempo ?? (mensch ? FIGUR.gang.rennen : vw.gang.galopp), schritt.tempo + 0.5), dauer: schnellClip.duration } : null;
  const koerper = mensch ? new Koerperfein(obj, plan, mg.tief) : new Koerperfein(obj, plan, ff.map(() => 0), { drehen: vw.drehen, vier: vw, pfoten: true });
  const ober = mensch ? nachfahren(elternkarte(obj), plan.oberAb) : null;
  const teile = new Map<string, { ober: THREE.AnimationAction; unter: THREE.AnimationAction } | null>();
  return {
    koerper, traegheit: new PosenTraegheit(sammleKnochen(obj)), schritt, galopp, imGalopp: false, gleiten: 0,
    eingabe: { gier: 0, tempo: 0, rennen: 4, straff: 0, fokus: null, steht: true, hoeheAn: undefined, fuesse: true, halten: true, staerke: 1, weite: 1 },
    aktiv: new Set(), schluessel: '', an: false, aufgabeSteht: false,
    marke: { scheitel: 0, durchzug: 0, dauer: 0 }, huefte: 0, rueck: false, tief: 0,
    teil(name, halten = false) {
      if (!ober) return null;
      if (!teile.has(name)) {
        const c = finde(name);
        if (!c) teile.set(name, null);
        else {
          const t = teileClip(c, ober);
          const a = { ober: rig.mixer.clipAction(t.ober), unter: rig.mixer.clipAction(t.unter) };
          if (halten) for (const x of [a.ober, a.unter]) { x.setLoop(THREE.LoopOnce, 1); x.clampWhenFinished = true; }
          teile.set(name, a);
        }
      }
      return teile.get(name)!;
    },
  };
}

/** Ein Körper aus der Welt: Geometrie plus ein Material je Tier (der Gang ist ein Uniform). */
interface Leib {
  geometrie: THREE.BufferGeometry;
  /** Derselbe Körper ohne Anbau. Nur an ihm stimmen die Ankerpunkte. */
  koerper: THREE.BufferGeometry;
  baue(): { material: THREE.MeshStandardMaterial; setzeZeit(t: number): void; setzeGang(g: number): void };
}

/**
 * Was Figur und Kamera vom Kampf wissen müssen (D167). `Kampfplatz` schreibt es je Bild, die
 * Spielerfigur wählt daraus den Clip, die Kamera den Blick. Als Ref, wie `ausdauer`.
 */
export interface KampfFigur {
  /** Gezogene Waffe im freien Gang. Die Laufpose bleibt dabei zuständig. */
  freiBereit?: boolean;
  /** Die Rolle lässt eine weggesteckte Waffe am Körper. */
  waffeVerstaut?: boolean;
  phase: Kaempfer['phase'];
  /** D188: Kernfunke und Ladung 0…1 (Anzeige, Leuchten der Waffe). */
  element?: 'wasser' | 'stein';
  ladung?: number;
  /** Zählt Schläge und Rollen — ein neuer Wert heisst: Clip von vorn, auch mitten im alten. */
  schwung: number;
  rollen: number;
  /** Zählt erlittene Treffer (nicht ausgewichene). */
  getroffen: number;
  /** Gesamtdauer von Schlag und Rolle in Sekunden — daran wird der Clip gestreckt. */
  schlagDauer: number;
  rolleDauer: number;
  /** Wahl beim Loslassen bleibt auch beim Nachführen des Blicks fest. */
  ausweichschritt?: { sektor:number; blick:number };
  /** D953: Parade nach dem Angriff und der gewählten Linie, nicht mit `?videoclips=0`. */
  deckungsart?: Deckungsart;
  /** Bewegungsrichtung von Rolle oder Schritt, null für eine Rolle auf der Stelle. */
  rolleBlick: number | null;
  /** Wie viele Gegner noch stehen (D796: Zweikampfkamera nur gegen einen). */
  gegner?: number;
  /** Das aufgeschaltete Ziel (Brusthöhe), oder null. Die Kamera rahmt danach. */
  fokus: { x: number; y: number; z: number; fuss?: number; kopf?: number } | null;
  /** Sekunden in der aktuellen Phase und die Phasen des laufenden Schlags — die Figur legt den Clip darauf (D168). */
  zeit: number;
  vorlauf: number; aktiv: number; erholung: number;
  waffe: WaffenArt;
  /** Clip des laufenden Schlags und wo darin Scheitel und Durchzug liegen, Clipsekunden (D171). */
  clip: string;
  hieb: { scheitel: number; durchzug: number } | null;
  /** Kampfhaltung im Stand (Clip der Waffe). */
  haltung: string;
  /** Zählt Treffer, die die Spielerin gesetzt hat — die Kamera ruckt mit (D171). */
  gesetzt: number;
  /**
   * D427: Kamerastoss der Treffer dieses Bilds nach Wucht (`gewicht.ts` `trefferBild().kamera`) bzw. nach
   * Schaden (`kameraErlitten`) — der stärkste im Bild; die Kamera nimmt ihn, wenn `gesetzt`/`getroffen` steigt.
   */
  stossGesetzt: Kamerastoss | null;
  stossErlitten: Kamerastoss | null;
  /**
   * D457: der schwerste erlittene Treffer dieses Bilds — wo der Angreifer stand und wie viel Schaden er machte.
   * Die Figur kippt danach vom Angreifer weg (`figur/trefferantwort.ts`); gelesen, wenn `getroffen` steigt.
   */
  trefferVon: { x: number; z: number; schaden: number } | null;
}

/** Nach so vielen Sekunden steht der Übungsplatz wieder — nach einem Sieg wie nach einer Niederlage. */
const NEUSTART = 3.5;

const FARBE = {
  koerper: new THREE.Color('#5d5145'),
  telegraf: new THREE.Color('#e0762c'),
  /** Undurchdringlich (ADR-0009 Stufe 3, D175): Blocken hilft nicht — tiefrot statt orange. */
  durch: new THREE.Color('#c01818'),
  taumeln: new THREE.Color('#6d8fb0'),
  treffer: new THREE.Color('#f2ece0'),
  faecher: new THREE.Color('#d9d2c2'),
};

/**
 * Der Fächer eines bestimmten Schlags (D171): Stich schmal und lang, Querhieb breit. Bis zum Kapselrand eines Menschen
 * gezeichnet, wie das Tor misst; seit D943 folgt er dem Gelände.
 */
function legeFaecher(netz: THREE.BufferGeometry, s: Schlag, ort: { x: number; y: number; z: number }, blick: number, hoeheAn: (x: number, z: number) => number): void {
  legeBodenzeichen(netz, 0, s.reichweite + SPIELERIN.radius, -s.halbwinkel, s.halbwinkel, ort, blick, hoeheAn);
}
const faecherNetz = () => bodenzeichenNetz(6, 28);
/** D417: Ein Gereinigter steht erst still, dann geht er im Schritt davon (Reinigen v1 §2: „aus dem Kampf“). */
const ABGANG = { warten: 0.9, tempo: 1.1, weit: 14 };

/** Was je Gegner gezeichnet wird. */
interface Puppe {
  mulde?: { id: string; stelle: Liegestelle };
  gruppe: THREE.Group;
  /** Der Körper unter `gruppe`: Ausfall, Neigen und Taumeln bewegen nur ihn, Bogen und Kranz bleiben stehen. */
  leib: THREE.Group;
  koerper: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  bogen: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  /** Drei Rauten über dem Kopf, solange er taumelt — lesbar auch bei Tag, wo Blau untergeht (D169). */
  kranz: THREE.Group;
  /** Wann zuletzt getroffen — für das Aufblitzen. */
  blitz: number;
  /** D1381: Dieser Treffer war Feuer; das Licht kommt dann von der Flamme, nicht aus dem Körper. */
  feuer?: number;
  /** D1381: Rumpfknochen, an denen es nachbrennt, und ihre Orte in der Welt; einmal gesucht, sobald er brennt. */
  brandstellen?: { knochen: THREE.Object3D[]; orte: THREE.Vector3[] };
  /** Von welcher Seite der letzte Treffer kam (D173) — wählt `Idle_HitReact_Left`/`_Right`. */
  seite: 'Left' | 'Right';
  /** D940: Wohin ein Treffer den Kopf reisst: +1 nach seiner Linken, −1 nach seiner Rechten. */
  zuckSeite?: number;
  art: GegnerArt;
  /** D795: Clip der Wachlinie in diesem Bild (`wachclip.ts`), `null` = wie jedes Tier; `gehalten`: im Griff der Marke. */
  wach?: Wachbild | null;
  gehalten?: boolean;
  satz: Satz;
  rig?: Rig;
  gang?: (g: number) => void;
  zeit?: (t: number) => void;
  vorher: { x: number; z: number };
  /** D417: wie weit ein Gereinigter schon ruhig abgegangen ist, Meter. */
  abgang: number;
  /**
   * D427: Antwort des Leibs auf den letzten Treffer (`gewicht.ts` `reaktion`, Δv = Impuls / Masse) — Neigung
   * und Versatz vom Angreifer weg, Taumeln nach Haltungsbruch. Nur die Zeichnung; die Kapsel bewegt der
   * Rückstoss der Regel.
   */
  reaktion?: { neigung: number; versatz: number; dauer: number; taumel: number; seit: number; vonX: number; vonZ: number; einschlag?: Treffer['einschlag'] };
  /** D458: Laufzeit der Bewegung (nur mit Skelett) und die Körpersprache dieses Bilds (`figur/ansage.ts`). */
  fein?: PuppeFein;
  zusatz: Zusatz;
  ansage: Zusatz & { spannung: number };
  /** D458: starrer Leib am Hang (Keiler ohne Skelett): geglättete Lage. */
  hang: { nick: number; roll: number; hub: number };
  /** D458: Abgang — Blickrichtung beim Abwenden (null = noch nicht begonnen) und der Weg, den er dabei geht. */
  wende: number | null;
  weg: { x: number; z: number; v: number };
  /** D458: wann zuletzt ein Hieb in seine Deckung ging; welche Reaktion schon in der Feder steckt. */
  gedeckt: number;
  stossSeit: number;
  fokus: { x: number; y: number; z: number };
}

/** Bauplan des Gegners (`content/gegner/<id>.json`) zur Art des Platzes — Masse und Oberfläche hängen daran. */
const bauplan = (art: GegnerArt): string => (art === 'kapsel' ? 'uebungsgegner' : art);

type PlatzProps = {
  ziel: React.RefObject<THREE.Object3D | null>;
  gier: React.RefObject<number>;
  feld: HoehenFeld;
  kollision: Kollisionsfeld;
  ausdauer: React.RefObject<Ausdauer>;
  /** `Spieler` liest ihn: Solange die Spielerin schlägt, rollt oder taumelt, gehen die Tasten ins Leere. */
  gesperrt: React.RefObject<boolean>;
  /** Gemeinsame Wahl zwischen freier Welt und Begegnung. */
  waffenwahl?: React.RefObject<WaffenArt | undefined>;
  /** D797: Wer etwas in die Hand nimmt, setzt ihn; im freien Gang steckt die Figur dann die Waffe weg. */
  waffeWeg?: React.RefObject<boolean>;
  /** Tatsächlicher Spielerzustand für das HUD im freien Modus. */
  weltleben?: React.RefObject<{ wert: number; maximum: number } | null>;
  /** D780: Lebensvorrat der Spielfigur über Begegnungen hinweg. Ohne Angabe (Übungsplatz) beginnt jede Runde voll. */
  lebensvorrat?: React.RefObject<number>;
  /** Landung und Bodenrolle teilen denselben Rollendruck. */
  rollenzustand?: React.RefObject<Rollenzustand>;
  /** Für die Anzeige im DOM. */
  stand?: React.RefObject<KampfStand | null>;
  /** Für Spielerfigur und Kamera. */
  figur?: React.RefObject<KampfFigur | null>;
  /** Ist ein Ziel aufgeschaltet? Dann dreht `Spieler` nicht selbst — Q/E wechseln das Ziel (D168). */
  zielt?: React.RefObject<boolean>;
  /** Wer auf dem Platz steht, zwei oder drei Plätze (D169–D172). Vorgabe: ein Keiler, ein Grathorn. */
  aufstellung?: readonly GegnerArt[];
  /** Aktuelle Position des einzelnen freilaufenden Tieres beim Übergang in den Kampf. */
  wildtierOrt?: readonly [number, number];
  wildplaetze?: readonly { id: string; x: number; z: number }[];
  lernbogen?: Lernbogen;
  marionette?: boolean;
  /** D898: Der erste Gegner ist ein Verhärteter mit diesen Faktoren. */
  verhaertet?: Pick<Verhaerteter, 'leben' | 'schaden'>;
  /** D1802: Der gelungene Griff erlöst, statt zu reinigen (`spiel/erloesung.ts`). */
  nurErloesen?: boolean;
  /** D905: Kampf gegen einen Regenten. Die Aufstellung ist dann ein leerer Platz (`kapsel`), seinen Leib zeichnet `Regentenort`. */
  regent?: Regentengegner;
  /** D906: getragene Kleidung. Die Erholung der Ausdauer rechnet `Spieler`. */
  kleidung?: Readonly<Kleidungswerte>;
  /**
   * Begegnung in der Welt (D175): kein Übungsplatz — es beginnt sofort (ohne erste Taste) und endet
   * einmal. Statt neu aufzustellen, meldet der Platz den Ausgang — seit D417 mit Bericht je Gegner
   * (getötet / gereinigt, Markenladung am Ende, `kampf/kampfende.ts`).
   */
  onEnde?: (sieg: boolean, bericht: Kampfbericht) => void;
  abschluss?: Kampfabschluss;
  rueckzugSichtweite?: number;
  onRueckzug?: (meldung: Extract<Kampfmeldung, { art: 'rueckzug' }>) => void;
  /**
   * D417: die Marke aus dem Spielstand — Ladungen jetzt, Fassung, Reinkultur dabei. Ohne Angabe (Übungsplatz)
   * eine volle Marke, die jede Runde neu voll ist.
   */
  marke?: { ladung: number; fassung: number; reinkultur?: boolean };
  /** D903: die Sudflasche aus dem Spielstand. `onSchluck` bucht einen verbrauchten Schluck. Ohne Angabe trinkt niemand. */
  gurt?: Gurt;
  flasche?: { schlucke: number; staerke: number; onSchluck: () => void;
    /** D907: `kampf/echtzeit.ts` `Kampfflasche.nachheilung`. */ nachheilung?: { anteil: number; dauerS: number; schlucke: number } };
  /** Stufen aus der Schmiede (D177). */
  waffenStufen?: { gebaut?: Record<WaffenArt, Waffe>; klinge: number; axt: number; speer?: number; funke?: 'wasser' | 'stein'; /** D912: noch nicht gefunden. */ fehlt?: readonly string[] };
  /** Nachts stärker (D179, `naechtlich`). */
  nacht?: boolean;
  /** D355: Richtungskampf an (Vorgabe) oder aus. `?richtung=0` schaltet ihn für Messläufe ab. */
  richtung?: boolean;
};

/** D355: Adressschalter für Messläufe und Kampfbot-Ansicht; die Einstellung im Menü gilt sonst. */
const RICHTUNG_ADRESSE: boolean | undefined = typeof location === 'undefined' ? undefined
  : new URLSearchParams(location.search).get('richtung') === '0' ? false : undefined;

const VORGABE: readonly GegnerArt[] = ['keiler', 'grathorn'];
const KEINE_GEGNER: readonly GegnerArt[] = [];
const KEINE_LEIBER = {};
type FreieEingabe = () => { vor: number; seit: number; rennen: boolean } | null;

/** Gleiche Spieleraktionen ohne Aufstellung, Ziel, Marke oder Abschluss. */
export function FreieSpieleraktionen(props: Pick<PlatzProps,
  'gurt' | 'lernbogen' | 'ziel' | 'gier' | 'feld' | 'kollision' | 'ausdauer' | 'gesperrt' | 'figur' | 'richtung' | 'waffenStufen' | 'waffenwahl' | 'waffeWeg' | 'weltleben' | 'rollenzustand' | 'lebensvorrat'>
  & { freieEingabe: FreieEingabe }) {
  return <KampfplatzKern {...props} aufstellung={KEINE_GEGNER} leiber={KEINE_LEIBER} rigs={KEINE_RIGS} />;
}

/** Der Platz. Mit Tieren lädt er die Modelle — deshalb unter `Suspense` einhängen. */
export function Kampfplatz(props: PlatzProps) {
  const auf = props.aufstellung ?? VORGABE;
  if (auf.includes('myzelmolch')) return <KampfplatzMitMolch {...props} aufstellung={auf} />;
  return auf.some(a => MODELL[a] || RIG[a]) ? <KampfplatzMitModellen {...props} aufstellung={auf} />
    : <KampfplatzKern {...props} aufstellung={auf} leiber={{}} rigs={{}} />;
}

export function leibAus(scene: THREE.Object3D, kreatur: string): Leib | null {
  const geometrie = kreaturGeometrie(scene, kreatur, 1), koerper = kreaturGeometrie(scene, kreatur, 1, false);
  if (!geometrie || !koerper) return null;
  return {
    geometrie, koerper,
    baue: () => {
      const w = baueWindMaterial({
        fell: kreatur === 'k7-wolf', amplitude: 0, randFarbe: new THREE.Color('#8a9a9c'), randStaerke: 0.2, randSchaerfe: 1.6, atmen: true,
      });
      return { material: w.material as THREE.MeshStandardMaterial, setzeZeit: w.setzeZeit, setzeGang: w.setzeGang };
    },
  };
}

const KEINE_RIGS: Readonly<Partial<Record<GegnerArt, RigVorlage>>> = {};

function KampfplatzMitMolch(props: PlatzProps & { aufstellung: readonly GegnerArt[] }) {
  const { scene } = useGLTF('/creatures/myzelmolch.glb');
  const molch = useMemo(() => leibAus(scene, 'myzelmolch'), [scene]);
  const leiber = useMemo(() => ({ myzelmolch: molch }), [molch]);
  return props.aufstellung.some(a => a !== 'myzelmolch' && (MODELL[a] || RIG[a]))
    ? <KampfplatzMitModellen {...props} molch={molch} />
    : <KampfplatzKern {...props} leiber={leiber} rigs={KEINE_RIGS} />;
}

/** D1324: Jeder trägt sein eigenes Stück (`mensch.waffe` in `content/gegner/`); mit `?waffenfein=0` die gemeinsame Datei, die ohnehin geladen ist. */
/** Knoten der Gegnerwaffe → Griff in `griffe.json`. */
const GEGNERGRIFF: Record<string, string> = { Klinge: 'gatterblatt', Axt: 'einsatzaxt', Speer: 'jagdspiess' };
export const GEGNERWAFFEN = WAFFENFEIN ? ([[WEGELAGERER, 'klinge'], [AXTMANN, 'axt'], [SPEERMANN, 'speer']] as const).map(([g, sonst]) => feinePfad(g.mensch?.waffe?.modell ?? sonst, 0)) : ['/figuren/kampf/waffen.glb'];

/** Die vorhandenen Rig-Modelle und ihre Rückfälle laden gemeinsam. */
function KampfplatzMitModellen({ molch, ...props }: PlatzProps & { molch?: Leib | null }) {
  const keiler = useGLTF('/creatures/wurzelkeiler.glb').scene;
  const grathorn = useGLTF('/creatures/grathorn.glb').scene;
  const wolf = useGLTF('/creatures/k7-wolf.glb').scene;
  // Die Kampfvarianten mit Rig (D172). Die statischen bleiben geladen: Sie tragen den Anbau.
  const wolfRig = useGLTF(WOLF_IM_SPIEL.datei), haare = ziehHaareSanft(wolfRig.scene);
  if (haare) throw haare; // D859: wie beim Laden warten (Suspense), bis die Haarkarten stehen
  const grathornRig = useGLTF('/creatures/kampf/grathorn.glb');
  const keilerRig = TIERFEIN ? useGLTF(KEILER_FEIN.datei) : null;   // Der Schalter steht beim Laden fest, die Reihenfolge der Hooks bleibt gleich.
  const borsten = keilerRig && ziehHaareSanft(keilerRig.scene); if (borsten) throw borsten;
  const fuchs = useGLTF('/creatures/spuerfuchs.glb').scene, gams = useGLTF('/creatures/nebelgams.glb').scene;
  const fuchsRig = useGLTF('/creatures/kampf/spuerfuchs.glb'), gamsRig = useGLTF('/creatures/kampf/nebelgams.glb');
  // D174: der Wegelagerer; seit D175 eine Gestalt aus `heldbau.py` (Waldläufer, Bart) mit den
  // Clips der Hauptfigur — gleiches Skelett, keine Übertragung zur Laufzeit.
  const wanderer = useGLTF(gestaltPfad(WEGELAGERER_WAHL));
  const bauerW = useGLTF(gestaltPfad(SPEERMANN_WAHL)), bauerM = useGLTF(gestaltPfad(AXTMANN_WAHL));
  const speer = useMemo(() => baueSpeer(), []);
  const waffenClips = nutzeVideoclips(useGLTF(HELD_CLIPS).animations, VIDEO_HELD), wolfClips = nutzeVideoclips(wolfRig.animations, VIDEO_WOLF);
  const waffenModelle = useGLTF('/figuren/kampf/waffen.glb');
  // D1324: ungepflegt, also immer Stufe 0; die Knoten heissen wie die Waffenart.
  const feineWaffen = useGLTF(GEGNERWAFFEN);
  const [klinge, axt, spiess] = useMemo(() => ['Klinge', 'Axt', 'Speer'].map((n, i) =>
    (WAFFENFEIN ? bereiteFein(feineWaffen[i].scene) : waffenModelle.scene).getObjectByName(n)), [feineWaffen, waffenModelle]);
  const leiber = useMemo<Partial<Record<GegnerArt, Leib | null>>>(() => ({
    keiler: leibAus(keiler, 'wurzelkeiler'), grathorn: leibAus(grathorn, 'grathorn'), wolf: leibAus(wolf, 'k7-wolf'),
    fuchs: leibAus(fuchs, 'spuerfuchs'), gams: leibAus(gams, 'nebelgams'), myzelmolch: molch,
  }), [keiler, grathorn, wolf, fuchs, gams, molch]);
  const rigs = useMemo<Partial<Record<GegnerArt, RigVorlage>>>(() => (RIG_AUS ? {} : {
    wolf: { scene: wolfRig.scene, clips: TIERFEIN ? wolfClips : wolfRig.animations },
    ...(keilerRig && { keiler: { scene: keilerRig.scene, clips: keilerRig.animations } }),
    grathorn: { scene: grathornRig.scene, clips: grathornRig.animations },
    fuchs: { scene: fuchsRig.scene, clips: fuchsRig.animations },
    gams: { scene: gamsRig.scene, clips: gamsRig.animations },
    wegelagerer: { scene: wanderer.scene, clips: waffenClips,
                   waffe: klinge ?? undefined, wahl: WEGELAGERER_WAHL },
    // D421/D417: Die Speerfrau trägt den Speer aus `waffen.glb` (Saufeder) wie die Spielerin, seit D1324 ihren Jagdspiess; `baueSpeer` bleibt Rückfall.
    speermann: { scene: bauerW.scene, clips: waffenClips, waffe: spiess ?? speer, wahl: SPEERMANN_WAHL },
    axtmann: { scene: bauerM.scene, clips: waffenClips,
               waffe: axt ?? undefined, wahl: AXTMANN_WAHL },
  }), [wolfRig, wolfClips, keilerRig, grathornRig, fuchsRig, gamsRig, wanderer, bauerW, bauerM, speer, waffenClips, klinge, axt, spiess]);
  return <KampfplatzKern {...props} leiber={leiber} rigs={rigs} />;
}

/**
 * D187: Galerie (`?galerie=1`, aus dem Figureneditor): Übungsplatz, auf dem die Gegner nur stehen und
 * nicht fallen. Die Figur führt sich selbst vor — je Waffe Kette, schwerer Schlag, Block, dann die
 * vier Kameras (C). Jede Taste des Spielers funktioniert weiter; die Vorführung läuft nebenher.
 */
/** D188: Vorführung an/aus — die Galerie-Leiste schaltet sie. */
export const galerieAuto = { an: true };
export const GALERIE = typeof location !== 'undefined' && new URLSearchParams(location.search).has('galerie');
const GALERIE_ABLAUF: [string, number, number?][] = [
  // [Taste, Wartezeit danach in ms, gehalten in ms]
  ['KeyX', 1000], ['KeyL', 800],
  ...(['Digit1', 'Digit2', 'Digit3'] as const).flatMap(d => [
    [d, 1300], ['KeyJ', 1300], ['KeyJ', 1500], ['KeyI', 2300], ['KeyU', 600, 900],
    ['KeyC', 2400], ['KeyC', 2200], ['KeyC', 2800], ['KeyC', 900],
  ] as [string, number, number?][]),
];

/** D188: `?funke=wasser` — mit Kernfunke in den Kampf (Prüfung). */
const FUNKE_PROBE: 'wasser' | 'stein' | undefined = (() => { const f = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('funke') : null; return f === 'wasser' || f === 'stein' ? f : undefined; })();

const WAFFE_START: WaffenArt = (() => {
  const w = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('waffe') : null;
  return w === 'axt' || w === 'speer' ? w : 'klinge';
})();

/**
 * D417: `?reinigprobe=1` — Messadresse für das Bildpaar (Übungsplatz): Der erste Gegner steht niedergerungen
 * (30 % Leben) und betäubt schräg vor der Figur (1,3 m), der Platz ist friedlich. Ein Druck auf F greift.
 */
const REINIG_PROBE = typeof location !== 'undefined' && new URLSearchParams(location.search).has('reinigprobe');

/**
 * D458: `?posenprobe=1` — Messadresse für Bildpaare der Körpersprache (Übungsplatz). Der Platz rechnet nicht; die
 * Gegner stehen **im Profil** vor der Figur, der erste an der steilsten Stelle in der Nähe (Hang), und zeigen die
 * Phase, die `window.__posenprobe = { phase, anteil, linie? }` nennt (`anteil` 0…1 der Phasendauer aus ihren Daten).
 * So lässt sich eine Ansage Bild für Bild festhalten — auch unter SwiftShader, wo kein Bild pünktlich kommt.
 */
const POSEN_PROBE = typeof location !== 'undefined' && new URLSearchParams(location.search).has('posenprobe');
interface Posenprobe { phase?: Kaempfer['phase']; anteil?: number; linie?: Linie; ausgang?: 'gereinigt' | 'verschont'; /** D1248: Der erste Gegner steht so weit (m) vor der Figur und sieht sie an, wie im Kampf. */ gegenueber?: number }

/** Steilste Stelle links im Blickfeld (3,5–6 m voraus, 0,5–3 m links): Ort und Steigung quer zum Blick (m je m, + = nach rechts hoch). */
function steilsteStelle(feld: HoehenFeld, x: number, z: number, blick: number): { x: number; z: number; quer: number } {
  const [fx, fz] = vorwaerts(blick), rx = -fz, rz = fx;
  let beste = { x: x + fx * 5, z: z + fz * 5, quer: 0 };
  for (let d = 3.5; d <= 6; d += 0.5) for (let q = -3; q <= -0.5; q += 0.5) {
    const px = x + fx * d + rx * q, pz = z + fz * d + rz * q;
    const quer = (trittflaeche(feld).hoehe(px + rx * 0.6, pz + rz * 0.6) - trittflaeche(feld).hoehe(px - rx * 0.6, pz - rz * 0.6)) / 1.2;
    if (Math.abs(quer) > Math.abs(beste.quer)) beste = { x: px, z: pz, quer };
  }
  return beste;
}

/** `?rig=0`: Tiere wie bis D171 als bewegte Körper — zum Vergleich. */
const RIG_AUS = typeof location !== 'undefined' && new URLSearchParams(location.search).get('rig') === '0';

/** Mischer und Clips eines Tiers; Aktionen entstehen beim ersten Abruf. */
function rigFuer(obj: THREE.Object3D, clips: readonly THREE.AnimationClip[]): Rig {
  const mixer = new THREE.AnimationMixer(obj);
  const cache = new Map<string, THREE.AnimationAction | null>();
  return {
    mixer, aktiv: null, schwung: -1, treffer: -1,
    aktion(name) {
      if (!cache.has(name)) {
        const c = clips.find(x => x.name === name);
        cache.set(name, c ? mixer.clipAction(c) : null);
      }
      return cache.get(name)!;
    },
  };
}

/** D1241 · Meshopt steckt die Entquantisierung jedes Netzes in die inversen
 * Bindematrizen. Vor menschlicheMasse gehört sie in die Netzbindung. So liest
 * der Umbau die echten Gelenke des noch unbespielten Klons in Metern.
 * Die Geometrieänderungen (Maße, Unterarm) bleiben im Cache der Probe. */
const gegnerNetze = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>();
function bindeGegnermass(obj: THREE.Object3D): void {
  obj.updateMatrixWorld(true);
  let gemeinsam: THREE.Skeleton | undefined;
  obj.traverse(m => {
    if (!(m instanceof THREE.SkinnedMesh)) return;
    const { bones, boneInverses } = m.skeleton;
    gemeinsam ??= new THREE.Skeleton(bones);
    // Gleiche Knochenreihenfolge in allen Netzen von m-bauer und w-bauer.
    // Inverse neu × (Knochenwelt × Inverse alt) × Bindung = Inverse alt × Bindung.
    const bindung = bones[0].matrixWorld.clone().multiply(boneInverses[0]).multiply(m.bindMatrix);
    m.bind(gemeinsam, bindung);
    let netz = gegnerNetze.get(m.geometry);
    if (!netz) gegnerNetze.set(m.geometry, netz = m.geometry.clone());
    m.geometry = netz;
  });
}

/**
 * Der Knochen, dem die Haut unter dem Anbau folgt: Jede Ecke des Anbaus fragt die nächste Hautecke nach ihrer Bindung.
 * Der Abstand zur Mitte des Anbaus taugt dafür nicht. Das Gehörn wächst aus dem Widerrist, seine Mitte liegt aber näher am Kopf.
 */
function tragenderKnochen(haut: THREE.SkinnedMesh, anbau: THREE.BufferGeometry, lage: THREE.Matrix4): THREE.Bone | null {
  const { position, skinIndex, skinWeight } = haut.geometry.attributes, ecken = anbau.getAttribute('position');
  const punkte = Array.from({ length: position.count }, (_, i) => haut.getVertexPosition(i, new THREE.Vector3()).applyMatrix4(haut.matrixWorld));
  const last = new Float64Array(haut.skeleton.bones.length), p = new THREE.Vector3();
  let naechste = Infinity;
  const treffer: [number, number][] = [];
  for (let i = 0; i < ecken.count; i++) {
    p.fromBufferAttribute(ecken, i).applyMatrix4(lage);
    let beste = 0, d = Infinity;
    for (let k = 0; k < punkte.length; k++) { const e = punkte[k].distanceToSquared(p); if (e < d) { d = e; beste = k; } }
    treffer.push([Math.sqrt(d), beste]); naechste = Math.min(naechste, Math.sqrt(d));
  }
  // Nur der Ansatz zählt, nicht die Spitze.
  for (const [d, k] of treffer) if (d < naechste + 0.05) for (let j = 0; j < 4; j++) last[skinIndex.getComponent(k, j)] += skinWeight.getComponent(k, j);
  return haut.skeleton.bones[last.indexOf(Math.max(...last))] ?? null;
}

/** Ein Tier mit Rig bauen: Skelett geklont, Material je Tier, Anbau am Knochen, der seinen Ansatz trägt. `statisch` ist der Körper ohne Anbau. */
function baueRigLeib(v: RigVorlage, kreatur: string, statisch: THREE.BufferGeometry | undefined, mitMass: boolean) {
  const obj = klonSkelett(v.scene);
  if (v.waffe) {
    // Mensch (D174): Farben der Figur (Vertexfarben) behalten — ein Material je Puppe fürs Aufblitzen.
    // D175: Texturierte Gestalt — jedes Netz behält sein Material (`legeGestaltAn` klont sie); fürs
    // Aufblitzen nimmt die Puppe das Material des grössten Netzes (Kleidung).
    if (mitMass && v.wahl) bindeGegnermass(obj);
    if (v.wahl) legeGestaltAn(obj, v.wahl);
    let material: THREE.MeshStandardMaterial | null = null, koerper: THREE.SkinnedMesh | null = null, groesse = 0;
    obj.traverse(o => {
      const m = o as THREE.SkinnedMesh;
      if (!m.isSkinnedMesh || !m.visible) return;
      if (!v.wahl) { material ??= (m.material as THREE.MeshStandardMaterial).clone(); m.material = material; }
      m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false;
      const n = m.geometry.attributes.position.count;
      if (n > groesse) { groesse = n; koerper = m; if (v.wahl) material = (Array.isArray(m.material) ? m.material[0] : m.material) as THREE.MeshStandardMaterial; }
    });
    // D1326: Das Aufhellen beim Treffer folgt dem Stoff, statt ihn weiss zuzudecken.
    const stoff = material as THREE.MeshStandardMaterial | null;
    if (KAMPFBILD && stoff?.map) { stoff.emissiveMap = stoff.map; stoff.needsUpdate = true; }
    // D429: in eine eigene Gruppe — der Knoten aus `waffen.glb` trägt die Lage der Quantisierung (Verschiebung und
    // Massstab, z. B. Axt ×0,50); `haengeAnHand` überschrieb sie seit D421 mit der Lage an der Hand (Waffe in falscher
    // Grösse und versetzt). Die Gruppe nimmt die Lage an der Hand, das Modell behält seine.
    const waffe = new THREE.Group();
    waffe.add(v.waffe.clone());
    waffe.userData.griff_links = (v.waffe.userData as { griff_links?: number }).griff_links;
    haengeAnHand(obj, waffe);
    // D1327: gerechneter Griff; ohne ihn die Waffe wie seit D1320 in die Faust der Clips
    const griff = GRIFF_AN && v.wahl ? baueGriff(obj, waffe, GEGNERGRIFF[v.waffe.name] ?? '', griffgestalt(gestaltPfad(v.wahl)) + (KOERPER_AN ? MIT_MASS : '')) : null;
    if (WAFFENFEIN && !griff) fasseAn(waffe);
    const mixer = new THREE.AnimationMixer(obj);
    const cache = new Map<string, THREE.AnimationAction | null>();
    const rig: Rig = { mixer, aktiv: null, schwung: -1, treffer: -1, aktion(name) {
      if (!cache.has(name)) { const c = v.clips.find(x => x.name === name); cache.set(name, c ? mixer.clipAction(c) : null); }
      return cache.get(name)!;
    } };
    if (v.wahl) rig.stoff = baueKleiderfall(obj);
    if (GELENKE_AN && v.wahl) bereiteGelenke(obj);
    rig.liegende = findeLiegende(obj) ?? undefined;
    // D429: Der Axtmann führt die Fällaxt wie die Spielerin — linke Hand am Stielende (`griff_links` aus dem Modell).
    const griffLinks = (waffe.userData as { griff_links?: number }).griff_links;
    const handR = obj.getObjectByName('hand_r'), handL = obj.getObjectByName('hand_l');
    if (typeof griffLinks === 'number' && handR && handL && waffe.parent === handR) {
      rig.gleite = () => { gleiteAmStiel(waffe, handR, handL, griffLinks, griff ? GREIFT : undefined); };
    }
    if (griff) { const gleite = rig.gleite; rig.loese = griff.loese; rig.gleite = () => { griff.loese(); gleite?.(); griff.schritt(); }; }
    if (waffe.parent) rig.waffe = { obj: waffe, heim: waffe.parent, pos: waffe.position.clone(), quat: waffe.quaternion.clone(), skal: waffe.scale.clone(), liegt: false, stahl: KAMPFBILD ? eigenerStahl(waffe) : [] };
    return { obj, koerper: koerper as THREE.SkinnedMesh | null, material: material!, rig, setzeZeit: (_t: number) => {} };
  }
  // D764: Ein Modell mit eigenem Fell und Befall behält Netze und Material; nur das Fell blitzt bei Treffern auf.
  const fell = obj.getObjectByName('Fell') as THREE.SkinnedMesh | undefined;
  if (fell?.isSkinnedMesh) {
    ziehHaare(obj); teileSkelett(obj);
    const material = (fell.material as THREE.MeshStandardMaterial).clone();
    obj.traverse(o => {
      if (!(o as THREE.SkinnedMesh).isSkinnedMesh) return;
      // Fellkarten werfen keinen Schatten, wie in `gelenktier.ts`: Den Umriss trägt der Körper darunter.
      o.castShadow = o.name !== 'Haare'; o.receiveShadow = true; o.frustumCulled = false;
      if (o.name.endsWith('_fern')) o.visible = false;
    });
    fell.material = material;
    // D849: Haarkarten und Krallen liegen über dem Fell. Sie teilen seine Leuchtfarbe, sonst zeigt sich die Ansage nur in den Lücken.
    if (obj.getObjectByName('Haare')) for (const n of ['Haare', 'Glanz', 'Fell_fern']) {
      const o = obj.getObjectByName(n) as THREE.SkinnedMesh | undefined;
      if (o?.isSkinnedMesh) { const m = (o.material as THREE.MeshStandardMaterial).clone(); m.emissive = material.emissive; o.material = m; }
    }
    const rig = rigFuer(obj, v.clips);
    rig.befall = obj.getObjectByName('Befall');
    if (TIERFEIN && STUFENTIERE[kreatur]) {
      rig.stufe = baueStufen(STUFENTIERE[kreatur], obj);
      // D940: Das Leuchten folgt der Fellzeichnung statt als glatte Fläche darüberzuliegen.
      for (const n of ['Fell', 'Haare', 'Fell_fern']) {
        const f = (obj.getObjectByName(n) as THREE.SkinnedMesh | undefined)?.material as THREE.MeshStandardMaterial | undefined;
        if (f?.map) { f.emissiveMap = f.map; f.needsUpdate = true; }
      }
    }
    return { obj, koerper: fell as THREE.SkinnedMesh | null, material, rig, setzeZeit: (_t: number) => {} };
  }
  const w = baueWindMaterial({ fell: kreatur === 'k7-wolf', amplitude: 0, randFarbe: new THREE.Color('#8a9a9c'), randStaerke: 0.2, randSchaerfe: 1.6 });
  const material = w.material as THREE.MeshStandardMaterial;
  let koerper: THREE.SkinnedMesh | null = null;
  obj.traverse(o => {
    if ((o as THREE.SkinnedMesh).isSkinnedMesh) {
      const m = o as THREE.SkinnedMesh;
      if (kreatur === 'k7-wolf') m.geometry = wolfFell(m.geometry);
      m.material = material; m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false;
      koerper ??= m;
    }
  });
  // Anbau (Rückenmodul, Gehörn …): dieselbe Geometrie wie in der Welt, in der Ruhelage angehängt, bevor der Mixer läuft.
  const anbau = statisch ? baueAnbau(kreatur, statisch, 1, saatAusId(kreatur)) : null;
  if (anbau && koerper) {
    if (!material.flatShading) anbau.computeVertexNormals();
    obj.updateMatrixWorld(true);
    const knochen = tragenderKnochen(koerper, anbau, obj.matrixWorld);
    if (knochen) {
      const m = new THREE.Mesh(anbau, material);
      m.name = 'Anbau'; m.castShadow = true;
      m.applyMatrix4(knochen.matrixWorld.clone().invert().multiply(obj.matrixWorld));
      knochen.add(m);
    }
  }
  const rig = rigFuer(obj, v.clips);
  return { obj, koerper: koerper as THREE.SkinnedMesh | null, material, rig, setzeZeit: w.setzeZeit };
}

/** Kampfart zu einer Kreatur der Welt. Kleintiere haben keine. */
export const kampfartVon = (kreatur: string): GegnerArt | undefined => (Object.keys(MODELL) as GegnerArt[]).find(a => MODELL[a] === kreatur);
/** Datei mit dem Skelett, das der Kampf für diese Art zeigt. */
export const kampfdatei = (art: GegnerArt): string | null => (RIG_AUS || !RIG[art] ? null
  : art === 'wolf' ? WOLF_IM_SPIEL.datei : art === 'keiler' ? (TIERFEIN ? KEILER_FEIN.datei : null) : `/creatures/kampf/${RIG[art]!.datei}.glb`);

/** D1848. Kampf und Spielstand verwenden verschiedene IDs, aber denselben
 * Auflageort. Die seitliche Verlagerung beim Fallen steckt in der Haut,
 * nicht in der aufrechten Kampfkapsel. Keine zusätzliche Pose berechnen. */
function grasauflage(pu: Puppe, g: Kaempfer, hoehe: (x: number, z: number) => number, druck: number) {
  const { blick } = g, s = Math.sin(blick), c = Math.cos(blick);
  let x = g.x, z = g.z, halbBreite = g.werte.radius, halbLaenge = halbBreite + (g.werte.halbLaenge ?? 0);
  // Der Molch hat eine eigene Zeichnung außerhalb der Puppe. Seine Hülle
  // kommt aus content/gegner/myzelmolch.json (Achsenstück plus Endkappe).
  if (pu.art !== 'myzelmolch') {
    const haut = pu.koerper, punkt = new THREE.Vector3();
    pu.gruppe.updateWorldMatrix(true, true);
    let vorn = Infinity, hinten = -Infinity, links = Infinity, rechts = -Infinity;
    for (let i = 0, n = haut.geometry.getAttribute('position').count; i < n; i++) {
      haut.getVertexPosition(i, punkt).applyMatrix4(haut.matrixWorld);
      const dx = punkt.x - g.x, dz = punkt.z - g.z, lang = s * dx + c * dz, quer = c * dx - s * dz;
      vorn = Math.min(vorn, lang); hinten = Math.max(hinten, lang);
      links = Math.min(links, quer); rechts = Math.max(rechts, quer);
    }
    halbLaenge = (hinten - vorn) / 2; halbBreite = (rechts - links) / 2;
    x += (vorn + hinten) / 2 * s + (links + rechts) / 2 * c;
    z += (vorn + hinten) / 2 * c - (links + rechts) / 2 * s;
  }
  const [nx, ny, nz] = bodenNormale(hoehe, x, z, .8); // wie legeTierAnHang
  return { id: `${g.x}/${g.z}`, stelle: { x, z, blick, halbLaenge, halbBreite, hangX: -nx / ny, hangZ: -nz / ny, druck } };
}

function sturzanteil(pu: Puppe) {
  const tod = pu.rig?.aktion('Death');
  return tod ? Math.min(1, tod.time / tod.getClip().duration) : Math.min(1, Math.abs(pu.leib.rotation.z) / (Math.PI / 2));
}

/** Ein erlöstes Tier im letzten Bild seines Kampfs, für `Liegende.tsx`. Ohne Kampfart liegt das Weltmodell auf der Seite. */
export function baueLiegenden(t: { id: string; kreatur: string; x: number; z: number; blick: number }, statisch: THREE.Object3D, rig: RigVorlage | null, feld: HoehenFeld) {
  const art = kampfartVon(t.kreatur) ?? 'keiler', leib = leibAus(statisch, t.kreatur);
  if (!leib) return null;
  const pu = baueKampfzeichnung([art], { [art]: leib }, rig ? { [art]: rig } : {}, false).puppen[0];
  const g = neuerKaempfer(t.id, GEGNER_WERTE[art], t.x, t.z, t.blick), hoehe = trittflaeche(feld).hoehe;
  g.phase = 'gefallen'; g.ausgang = 'erloest'; g.leben = 0;
  const kamera = new THREE.Vector3(t.x, hoehe(t.x, t.z), t.z), wer = neuerKaempfer('niemand', SPIELERIN, t.x, t.z - 5);
  for (let i = 1; i <= 40; i++) { g.zeit = i / 10; zeichnePuppe(pu, g, feld, hoehe, i * 100, 0.1, wer, kamera); }
  return {
    gruppe: pu.gruppe, kaempfer: g, mulde: LIEGEGRAS_AN ? grasauflage(pu, g, hoehe, 1) : null,
    abstand: (k: THREE.Vector3) => pu.rig?.stufe?.(k.distanceTo(pu.gruppe.position), false, false),
    loese: () => pu.gruppe.traverse(o => { const m = o as THREE.SkinnedMesh; if (m.isSkinnedMesh) m.skeleton.dispose(); if (m === pu.koerper as THREE.Object3D) pu.koerper.material.dispose(); }),
  };
}

const REGENTENTAKT = typeof location !== 'undefined' && new URLSearchParams(location.search).get('regententakt') === '1';

/** D905. `phase` (1, 2) beginnt kurz vor dieser Schwelle, zum Ansehen. */
export interface Regentengegner { daten: Regent; kampf: Regentenkampf; ort: { x: number; z: number; achse: number }; phase?: number; /** D1313: Tiefgang des Modells im Wasser, sonst der des kleinen. */ tiefgang?: Tiefgang; name: (move: string) => string; bild: React.RefObject<Regentenbild | null> }
/** So weit (m, über `wach` hinaus) und so lange (s) entfernt gilt der Kampf als verlassen. */
const REGENT_RUECKZUG = { weit: 8, dauer: 1.5 };

const fuelle = (f: { schlucke: number; staerke: number; nachheilung?: { anteil: number; dauerS: number; schlucke: number } }) =>
  ({ ...neueFlasche(f.schlucke, f.staerke), ...(f.nachheilung ? { nachheilung: { ...f.nachheilung, offen: 0 } } : {}) });

/** Aufbau für Spiel und Skelettprüfung, vor dem ersten Bild. */
export function baueKampfzeichnung(aufstellung: readonly GegnerArt[], leiber: Partial<Record<GegnerArt, Leib | null>>,
  rigs: Partial<Record<GegnerArt, RigVorlage>>, istRegent: boolean) {
  const mitMass = !istRegent && schalterAn('gegnermass');
  const wurzel = new THREE.Group();
  wurzel.name = 'kampfplatz';
  const puppen: Puppe[] = [];
  const koerperGeo = new THREE.CapsuleGeometry(UEBUNGSGEGNER.radius, UEBUNGSGEGNER.hoehe - 2 * UEBUNGSGEGNER.radius, 4, 12);
  koerperGeo.translate(0, UEBUNGSGEGNER.hoehe / 2, 0);
  const naseGeo = new THREE.BoxGeometry(0.22, 0.12, 0.3);
  naseGeo.translate(0, UEBUNGSGEGNER.hoehe * 0.8, -UEBUNGSGEGNER.radius - 0.08);
  // 0,1 m: kleiner gingen sie neben der Zielmarke unter (im Bild geprüft, D169).
  const rauteGeo = new THREE.OctahedronGeometry(0.1, 0);
  for (let i = 0; i < Math.min(3, aufstellung.length); i++) {
    // D791: Die Wachlinie hat eigene Regeln, aber denselben Leib wie der Wolf.
    const gewaehlt = aufstellung[i] ?? 'kapsel', art: GegnerArt = gewaehlt === 'wachwolf' ? 'wolf' : gewaehlt;
    const werte = GEGNER_WERTE[gewaehlt];
    const leib = leiber[art] ?? null;
    const vorlage = rigs[art];
    const gruppe = new THREE.Group();
    const leibGruppe = new THREE.Group();
    let koerper: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
    let gang: ((g: number) => void) | undefined, zeit: ((t: number) => void) | undefined;
    let rig: Rig | undefined, fein: PuppeFein | undefined;
    const mass = mitMass && KOERPER_AN && !!GEGNERWAFFE[art];
    const rl = vorlage && RIG[art] ? baueRigLeib(vorlage, RIG[art]!.datei, leib?.koerper, mass) : null;
    if (rl && rl.koerper) {
      koerper = rl.koerper as unknown as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
      leibGruppe.add(rl.obj);
      rig = rl.rig; zeit = rl.setzeZeit;
      fein = baueFein(rl.obj, rl.rig, vorlage!.clips, !!RIG[art]!.linien);
      if (mass && fein) fein.sohle = baueSohlenkontakt(leibGruppe);
      // Nur Platz eins. Ein zweiter Wegelagerer daneben bleibt beim Original.
      if (KLINGENPROBE && i === 0 && art === 'wegelagerer' && fein) fein.klingenprobe = baueKlingenprobe(rl.obj);
    } else if (leib) {
      const m = leib.baue();
      koerper = new THREE.Mesh(leib.geometrie, m.material);
      gang = m.setzeGang; zeit = m.setzeZeit;
    } else {
      koerper = new THREE.Mesh(koerperGeo, new THREE.MeshStandardMaterial({
        color: FARBE.koerper, roughness: 0.85, emissive: new THREE.Color(0, 0, 0),
      }));
      const nase = new THREE.Mesh(naseGeo, koerper.material);
      nase.castShadow = true;
      leibGruppe.add(nase);
    }
    koerper.castShadow = true; koerper.receiveShadow = true;
    if (!rig) leibGruppe.add(koerper);
    const bogen = new THREE.Mesh(faecherNetz(), new THREE.MeshBasicMaterial({
      color: FARBE.telegraf, transparent: true, opacity: 0, depthWrite: false,
    }));
    bogen.renderOrder = 2; bogen.frustumCulled = false;
    const kranz = new THREE.Group();
    const rauteMat = new THREE.MeshBasicMaterial({ color: '#f3f0e6' });
    for (let k = 0; k < 3; k++) {
      const r = new THREE.Mesh(rauteGeo, rauteMat);
      const a = (k / 3) * Math.PI * 2;
      r.position.set(Math.cos(a) * 0.38, 0, Math.sin(a) * 0.38);
      kranz.add(r);
    }
    kranz.position.y = werte.hoehe + 0.3;
    kranz.visible = false;
    gruppe.add(leibGruppe, bogen, kranz);
    wurzel.add(gruppe);
    puppen.push({ gruppe, leib: leibGruppe, koerper, bogen, kranz, blitz: -1, seite: 'Right', art, satz: neuerSatz(), rig, gang, zeit, vorher: { x: NaN, z: NaN }, abgang: 0,
      fein, zusatz: neuerZusatz(), ansage: { ...neuerZusatz(), spannung: 0 }, hang: { nick: 0, roll: 0, hub: 0 }, wende: null, weg: { x: 0, z: 0, v: 0 },
      gedeckt: -1e9, stossSeit: -1, fokus: { x: 0, y: 0, z: 0 } });
  }
  // Der Fächer der Spielerin: sichtbar im Vorlauf blass, im Aktiven hell.
  const schwung = new THREE.Mesh(
    faecherNetz(),
    new THREE.MeshBasicMaterial({ color: FARBE.faecher, transparent: true, opacity: 0, depthWrite: false }),
  );
  schwung.renderOrder = 2; schwung.frustumCulled = false;
  wurzel.add(schwung);
  // Die Zielmarke über dem aufgeschalteten Gegner.
  const marke = new THREE.Mesh(new THREE.OctahedronGeometry(0.13, 0),
    new THREE.MeshBasicMaterial({ color: '#cfe9f2' }));
  marke.visible = false;
  wurzel.add(marke);
  // D417: Das Zeichen der Marke am Boden um das greifbare Tier — ein dünner Ring in der einen
  // Signalfarbe (`PALETTE.befall.signal`, dieselbe wie die Zielmarke), nicht am Tier selbst. Darin ein
  // Bogen für den Fortschritt der Reinigung (je 1/48 einmal gebaut, nicht je Bild).
  const signal = PALETTE.befall.signal;
  const ring = new THREE.Mesh(bodenzeichenNetz(1, 56), new THREE.MeshBasicMaterial({ color: signal, transparent: true, opacity: 0, depthWrite: false }));
  ring.renderOrder = 2; ring.visible = false; ring.frustumCulled = false;
  const bogen = new THREE.Mesh(bodenzeichenNetz(1, 48), new THREE.MeshBasicMaterial({ color: signal, transparent: true, opacity: 0.7, depthWrite: false }));
  bogen.renderOrder = 3; bogen.visible = false; bogen.frustumCulled = false;
  wurzel.add(ring, bogen);
  // D190: Elementwirkung sichtbar (Tropfen / Staub, Ring am Boden).
  const spritzer = baueSpritzer();
  wurzel.add(spritzer.gruppe);
  return { wurzel, puppen, schwung, marke, spritzer, ring, bogen };
}

function KampfplatzKern({ ziel, gier, feld, kollision, ausdauer, gesperrt, stand, figur, zielt, aufstellung = VORGABE, wildtierOrt, wildplaetze, lernbogen, marionette, verhaertet, nurErloesen, regent, kleidung, leiber, rigs, onEnde, abschluss,
  rueckzugSichtweite, onRueckzug, waffenStufen, nacht, richtung, marke, flasche, gurt, waffenwahl, waffeWeg, freieEingabe, weltleben, rollenzustand, lebensvorrat }:
  PlatzProps & { leiber: Partial<Record<GegnerArt, Leib | null>>; rigs: Partial<Record<GegnerArt, RigVorlage>>; freieEingabe?: FreieEingabe }) {
  const freiInWelt = freieEingabe !== undefined;
  const aktiveFreieEingabe = useRef(freieEingabe);
  useLayoutEffect(() => { aktiveFreieEingabe.current = freieEingabe; }, [freieEingabe]);
  const gezogen = useRef(false);
  const aufKey = aufstellung.join(',');
  const welt = useRef<Kampfwelt | null>(null);
  const wildrueckzug = useMemo(() => wildtierOrt && rueckzugSichtweite !== undefined
    ? neuerWildrueckzug(wildtierOrt, rueckzugSichtweite) : undefined, [wildtierOrt, rueckzugSichtweite]);
  useLayoutEffect(() => abschluss?.bindeLeser(() => {
    const aktuell = welt.current;
    return aktuell ? kampfbericht(aktuell, aufstellung) : undefined;
  }), [abschluss, aufstellung]);
  const lebensanzeige = useRef({ wert: 0, maximum: 0 });
  const vorratAbgleich = useRef<Abgleich>({ zuletzt: null });
  useLayoutEffect(() => () => { if (weltleben) weltleben.current = null; }, [weltleben]);
  const zaehler = useRef({ rollen: 0, getroffen: 0, gesetzt: 0, phase: 'bereit' as Kaempfer['phase'] });
  useLayoutEffect(() => () => {
    if (figur) figur.current = null;
    if (stand) stand.current = null;
  }, [figur, stand]);
  /** D427: zuletzt vertonter Schwung und Phase der Spielerin (Rolle beginnt, Schwung wird aktiv). */
  const gegnerton = useRef<{ zeichen: number; hieb: number }[]>([]);
  const tonZustand = useRef({ schwung: -1, phase: 'bereit' as Kaempfer['phase'] });
  useEffect(() => { ladeKampfton(); neuerStueckKampf(); }, []);
  const ende = useRef<number | null>(null);
  /** D458: Standorte der Posenprobe (`?posenprobe=1`). */
  const probe = useRef<{ x: number; z: number; blick: number }[] | null>(null);
  const absicht = useRef({ ...neueKampfabsicht(), ausweichen: null as Ausweichen | null, druckblick: undefined as number | undefined });
  /** D417: Fassung für die Anzeige (abgeleitet im Spielstand, `spiel/marke.ts`). */
  const fassung = marke?.fassung ?? neueMarke().ladung;
  /** D906/D907: was Kleidung und Kraut gerade zur Verwundbarkeit im Griff beitragen. Ein Schluck mitten im Kampf ändert es. */
  const griffDrin = useRef(0);
  /** Marke und Sudflasche (D903) einer neuen Welt: aus dem Stand (Begegnung) oder voll (Übungsplatz, jede Runde). */
  const setzeMarke = (w: Kampfwelt) => {
    w.marke = neueMarke();
    if (kleidung?.marke) w.marke.werte = { ...w.marke.werte, ...kleidung.marke }; // D910: gelernte Techniken
    griffDrin.current = 0;
    w.marke.ladung = marke ? marke.ladung : fassung;
    w.marke.reinkultur = marke?.reinkultur;
    if (flasche) w.flasche = fuelle(flasche);
  };
  const regentenlauf = useRef<Regentenlauf | null>(null);
  const regentFern = useRef(0);
  /** Die Marke greift bei ihm nicht: Er wird am Ort mit den Reinkulturen gereinigt (`spiel/heilung.ts`). */
  const stelleRegent = (r: Regentengegner, x: number, z: number, blick: number): Kampfwelt => {
    const k = baueRegentenkampf(r.kampf, r.daten, r.ort, { x, z, blick }, (Date.now() % 1e6) + 1, r.name);
    if (r.phase) k.welt.gegner[0].leben = r.daten.phasen[r.phase].abKpAnteil * r.kampf.leben + 1;
    if (r.phase === 2) { k.lauf.phase = 1; k.welt.gegner[0].werte = { ...k.welt.gegner[0].werte, elemente: k.lauf.elemente[1] }; }
    if (flasche) k.welt.flasche = fuelle(flasche);
    if (REGENTENTAKT) k.lauf.bildtakt = { schritte: 0 };
    regentenlauf.current = k.lauf;
    return k.welt;
  };
  /**
   * Der Übungsplatz wartet auf die erste Eingabe (D168). Vorher lief er schon während des Ladens,
   * und man stand mit halbem Leben auf — die Gegner stehen jetzt da, aber still.
   */
  // Eine Begegnung in der Welt wartet nicht auf die erste Taste (D175).
  const los = useRef(freiInWelt || !!onEnde);
  const gemeldet = useRef(false);
  /** Die gewählte Waffe überlebt die neue Runde. */
  // D184: Messadresse `?waffe=axt|speer` — mit dieser Waffe in den Kampf (Bildprüfung).
  const startwaffe = waffenwahl?.current ?? WAFFE_START;
  const waffeWahl = useRef<WaffenArt>((AUSRUESTUNG_AN || WAFFENBAU_AN) && waffenStufen?.fehlt?.includes(startwaffe) ? 'klinge' : startwaffe);
  useLayoutEffect(() => () => { if (zielt) zielt.current = false; }, [zielt]);
  // D413: Endet der Kampf von aussen (tödlicher Sturz, Kälte) mitten in Schlag oder Rolle, darf die
  // Sperre nicht stehen bleiben — sonst wacht die Figur in der Zuflucht auf und kann nicht laufen.
  useLayoutEffect(() => {
    verwerfePadTipp('Pad:B:tippen');
    return () => {
      gesperrt.current = false;
      umgeschaltet.blocken = false;
      verwerfePadTipp('Pad:B:tippen');
      const rollen = rollenzustand?.current;
      if (rollen) rollen.verbrauche(rollen.druck());
    };
  }, [gesperrt, rollenzustand]);
  const tasten = useRef(new Set<string>());
  const eingabeVerwerfen = useRef(false);
  const rollendruck = useRef(-Infinity);
  const gehalten = useRef<Ausweichdruck>(null);
  useLayoutEffect(() => {
    const rollen = rollenzustand?.current;
    if (!KIMODO || !rollen) return;
    // Spieler läuft vor dem Kampf. Bis dieser den kurzen Druck verarbeitet
    // hat, darf auch beim Loslassen kein einzelnes Gangbild dazwischenkommen.
    rollen.warteblick = () => gehalten.current?.blick ?? (absicht.current.ausweichen === 'schritt' ? absicht.current.druckblick : undefined);
    return () => { rollen.warteblick = undefined; };
  }, [rollenzustand]);
  const ausweichen = (wechsel: Ausweichwechsel) => {
    const n = ausweichtaste(gehalten.current, wechsel, performance.now(),
      KIMODO ? KIMODO_SPIELERIN.schritt!.halteschwelle : undefined, gier.current);
    gehalten.current = n.druck;
    if (n.aktion) {
      absicht.current.ausweichen = n.aktion;
      absicht.current.druckblick = n.blick;
    }
  };
  const meldung = useRef({ text: '', seit: 0 });
  /** Ist ein Ziel aufgeschaltet? Die Maus wählt dann die Linie (D175). */
  const aufgeschaltet = useRef(false);

  // D187: Galerie-Vorführung — dieselben Tasten, die ein Mensch drückt (synthetische Ereignisse).
  useEffect(() => {
    if (!GALERIE || freiInWelt) return;
    let lebt = true;
    const warte = (ms: number) => new Promise(r => setTimeout(r, ms));
    const druecke = (code: string, dauer = 70) => {
      window.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true }));
      setTimeout(() => window.dispatchEvent(new KeyboardEvent('keyup', { code, bubbles: true })), dauer);
    };
    void (async () => {
      await warte(2500);
      for (let runde = 0; lebt; runde++) {
        for (const [taste, pause, halten] of GALERIE_ABLAUF) {
          if (!lebt) return;
          while (lebt && !galerieAuto.an) await warte(300);
          if (runde > 0 && taste === 'KeyX') continue;
          druecke(taste, halten);
          await warte((halten ?? 0) + pause);
        }
      }
    })();
    return () => { lebt = false; };
  }, [freiInWelt]);
  useEffect(() => () => geraeteRuhe(), []);
  useEffect(() => {
    // D415: Aktionen statt fester Tasten (`spieler/eingabe.ts`); die Standardbelegung ist die bisherige
    // (J/I/K/L/U, Pfeile, Q/E, 1/2/3, Tab, rechte Maustaste). Gamepad-Knöpfe kommen als `Pad:…`-Codes.
    // Zielwechsel liegt auf Q/E wie Drehen — der Wechsel wirkt nur mit Ziel, das Drehen nur ohne.
    const druck = (code: string, ev?: Event) => {
      los.current = true;
      const a = absicht.current;
      if (kampfdruck(a, code, freiInWelt, GERAETEPROBE || GERAETE_AN, KAMPFFLUSS)) ev?.preventDefault();
      // D1462: Mit Kimodo entscheidet erst die Haltedauer zwischen Schritt und Rolle.
      if (a.rolle) { a.rolle = false; ausweichen({ art: 'druck', code }); }
    };
    // D1282: Was in der Pause gedrückt oder gezogen wird, gehört dem Menü und schlägt nicht danach zu.
    const freiErlaubt = () => !SPIELPAUSE.an && document.hasFocus() && (!freiInWelt || !!aktiveFreieEingabe.current?.());
    const weltTasteHatVorrang = (code: string) => freiInWelt && aktionenVon(code)
      .some(a => a === 'interagieren' || a === 'menue' || a === 'springen');
    const runter = (ev: KeyboardEvent) => {
      if (!freiErlaubt() || weltTasteHatVorrang(ev.code) || (freiInWelt && ev.code === 'Tab')) return;
      if (freiInWelt && ev.target instanceof HTMLElement
          && ev.target.closest('button, a, input, select, textarea, [contenteditable=true]')) return;
      if (ev.target instanceof HTMLInputElement && !ev.repeat) return;
      if (!neuerKampfdruck(tasten.current, ev.code, ev.repeat)) return;
      druck(ev.code, ev);
    };
    const beruehrt = (ev: PointerEvent) => {
      los.current = true;
      // D174: rechte Maustaste halten = Block, wie U (ADR-0009, offene Frage 1: beides). Seit D415 als
      // Code `Maus<n>` in der Belegung — nur echte Mäuse, ein Finger ist keine Maustaste.
      if (ev.pointerType !== 'mouse' || !freiErlaubt()) return;
      if (freiInWelt && !(ev.target instanceof HTMLCanvasElement)) return;
      const code = `Maus${ev.button}`;
      if (weltTasteHatVorrang(code)) return;
      if (neuerKampfdruck(tasten.current, code)) druck(code);
    };
    const loesePad = KIMODO ? bindePadAusweichen(() => !SPIELPAUSE.an && document.hasFocus()) : undefined;
    const loslassen = (code: string) => {
      tasten.current.delete(code);
      if (gehalten.current?.code === code) ausweichen(freiErlaubt() ? { art: 'los', code } : { art: 'abbruch' });
    };
    const losgelassen = (ev: PointerEvent) => { if (ev.pointerType === 'mouse') loslassen(`Maus${ev.button}`); };
    // D175 (ADR-0009, Frage 1): Mit aufgeschaltetem Ziel wählt die Maus die Linie — ein Zug von
    // 40 px in eine Richtung, die stärkere Achse gewinnt. Die Kamera rahmt dann ohnehin das Ziel.
    const zug = { x: 0, y: 0 };
    const bewegt = (ev: PointerEvent) => {
      if (ev.pointerType !== 'mouse' || !aufgeschaltet.current || SPIELPAUSE.an) { zug.x = zug.y = 0; return; }
      zug.x += ev.movementX; zug.y += ev.movementY;
      if (Math.hypot(zug.x, zug.y) < 40) return;
      absicht.current.linie = Math.abs(zug.x) > Math.abs(zug.y) ? (zug.x > 0 ? 'rechts' : 'links') : (zug.y > 0 ? 'unten' : 'oben');
      zug.x = zug.y = 0;
    };
    window.addEventListener('pointermove', bewegt);
    const keinMenue = (ev: MouseEvent) => {
      if (!freiInWelt || (freiErlaubt() && ev.target instanceof HTMLCanvasElement
          && !weltTasteHatVorrang('Maus2') && aktionenVon('Maus2').includes('block'))) ev.preventDefault();
    };
    const hoch = (ev: KeyboardEvent) => loslassen(ev.code);
    const weg = () => {
      if (gehalten.current) ausweichen({ art: 'abbruch' });
      tasten.current.clear();
      umgeschaltet.blocken = false;
      eingabeVerwerfen.current = true;
      verwerfePadTipp('Pad:B:tippen');
      const rollen = rollenzustand?.current;
      if (rollen) rollen.verbrauche(rollen.druck());
    };
    const beiFokus = () => verwerfePadTipp('Pad:B:tippen');
    // Das künstliche Keyup beim Trennen ist kein kurzer Druck.
    const padVerloren = () => {
      if (!gehalten.current?.code.startsWith('Pad:')) return;
      ausweichen({ art: 'abbruch' });
      const rollen = rollenzustand?.current;
      if (rollen) rollen.verbrauche(rollen.druck());
    };
    const mausAbbruch = (ev: PointerEvent) => {
      if (ev.pointerType === 'mouse') {
        if (gehalten.current?.code.startsWith('Maus')) gehalten.current = null;
        for (const code of tasten.current) if (code.startsWith('Maus')) tasten.current.delete(code);
      }
    };
    window.addEventListener('keydown', runter);
    window.addEventListener('keyup', hoch);
    window.addEventListener('blur', weg);
    if (CONTROLLER) window.addEventListener('padverlust', weg);
    window.addEventListener('focus', beiFokus);
    if (KIMODO) window.addEventListener('gamepaddisconnected', padVerloren);
    window.addEventListener('pointerdown', beruehrt);
    window.addEventListener('pointerup', losgelassen);
    window.addEventListener('pointercancel', mausAbbruch);
    window.addEventListener('contextmenu', keinMenue);
    return () => {
      loesePad?.();
      window.removeEventListener('pointerup', losgelassen);
      window.removeEventListener('pointercancel', mausAbbruch);
      window.removeEventListener('pointermove', bewegt);
      window.removeEventListener('contextmenu', keinMenue);
      window.removeEventListener('pointerdown', beruehrt);
      window.removeEventListener('keydown', runter);
      window.removeEventListener('keyup', hoch);
      window.removeEventListener('blur', weg);
      if (CONTROLLER) window.removeEventListener('padverlust', weg);
      window.removeEventListener('focus', beiFokus);
      if (KIMODO) window.removeEventListener('gamepaddisconnected', padVerloren);
    };
  }, [freiInWelt, rollenzustand]);

  // `aufKey` statt `aufstellung`: Ein neues Feld mit demselben Inhalt soll den Platz nicht neu bauen.
  const istRegent = !!regent;
  const zeichnung = useMemo(() => freiInWelt ? null : baueKampfzeichnung(aufstellung, leiber, rigs, istRegent),
    [leiber, rigs, aufKey, freiInWelt, istRegent]);

  useEffect(() => () => {
    zeichnung?.puppen.forEach(pu => {
      if (pu.mulde) LIEGEGRAS.gibFrei(pu.mulde.id, pu.mulde.stelle);
    });
    // Die Geometrie des Keilers gehört dem Modell-Cache (useGLTF), nicht dem Platz.
    zeichnung?.wurzel.traverse(o => {
      if (o instanceof THREE.Mesh) {
        const geteilt = Object.values(leiber).some(l => l?.geometrie === o.geometry) || (o as THREE.SkinnedMesh).isSkinnedMesh;
        if (!geteilt) o.geometry.dispose();
        (o.material as THREE.Material).dispose();
      }
    });
  }, [zeichnung, leiber]);

  /** D458: Geländehöhe als eine Funktion je Platz — die Laufzeit der Gegner fragt sie je Fuss. */
  const hoeheAn = trittflaeche(feld).hoehe;

  const wirt = useMarionette(!!marionette, hoeheAn);
  // D763: Der Molch steht im Kampf einzeln (`gegnerregister.ts`); weitere behielten den starren Leib.
  const molchPlatz = aufstellung.indexOf('myzelmolch');
  const molch = useGelenktier(MOLCH, molchPlatz >= 0, hoeheAn);
  const lauf = useRef({ x: 0, y: 0, z: 0, kurs: 0, gang: 1, tempo: 1 });
  // D1096: Spielzeit. Heute öffnet im Weltkampf kein Fenster; käme eines dazu, stünde der Kampf dahinter.
  useSpielbild((r3f, rohDt) => {
    const p = ziel.current?.position;
    if (!p) return;
    const bewegung = freieEingabe?.();
    if (eingabeVerwerfen.current || (freiInWelt && !bewegung)) {
      eingabeVerwerfen.current = false;
      tasten.current.clear();
      umgeschaltet.blocken = false;
      const a = absicht.current;
      gehalten.current = null; a.ausweichen = null;
      a.schlag = a.danach = null; a.blockTipp = false; a.rolle = false; a.waffe = null; a.linie = null;
      a.zielen = false; a.wechsel = 0; a.reinigen = false; a.geraet = false; a.gurt = null;
      if (CONTROLLER) a.trinken = false;
      const bisher = welt.current;
      if (bisher?.spielerin.kampffluss) bisher.spielerin.kampffluss = {};
      if (freiInWelt) {
        if (bisher) unterbrichFreieAktion(bisher);
        gesperrt.current = false;
        if (figur) figur.current = null;
        return;
      }
      if (bisher) bisher.spielerin.puffer = null;
    }
    const dt = Math.min(rohDt, 0.1) * ZEITLUPE;
    const jetzt = kampfUhr(dt);
    const stelleGegner = () => {
      const w = baueKampfwelt(p.x, p.z, gier.current, aufstellung, nacht, wildtierOrt, marionette, wildplaetze);
      if (GEGNERSINN) w.gegnersinn = true;
      if (ZEICHEN) for (const g of w.gegner) g.werte = mitParadeLohn(mitFolgeAnsage(g.werte), GEGNERBILD.zeichen.paradeOffen);
      if (KAMPFPROBE) for (const g of w.gegner) g.werte = { ...g.werte, kontaktAngriff: true };
      return KAMPFBILD ? mitFestenKoerpern(w) : w;
    };
    if (!welt.current) {
      welt.current = regent ? stelleRegent(regent, p.x, p.z, gier.current) : stelleGegner();
      if (verhaertet) verhaerte(welt.current, verhaertet);
      if (KIMODO) welt.current.spielerin.werte = KIMODO_SPIELERIN;
      if (nurErloesen) for (const g of welt.current.gegner) g.nurErloesen = true;
      if (KAMPFFLUSS) aktiviereKampffluss(welt.current);
      welt.current.spielerin.ausdauerFremd = true;
      welt.current.richtung = RICHTUNG_ADRESSE ?? richtung;
      // D417: Die Marke ist im echten Kampf an — ohne Druck auf F rechnet der Kampf wie vorher
      // (`tests/reinigen.test.ts`: eine unbenutzte Marke ändert keinen Teilschritt).
      if (!freiInWelt && !regent) setzeMarke(welt.current);
      if (kleidung?.leben && !freiInWelt) {
        const sp = welt.current.spielerin; // D908: Dauersude
        sp.werte = { ...sp.werte, lebenMax: sp.werte.lebenMax + kleidung.leben };
        sp.leben = sp.werte.lebenMax;
      }
      if (kleidung && !freiInWelt) for (const g of welt.current.gegner) g.schadenFaktor = (g.schadenFaktor ?? 1) * kleidung.schaden;
      if (marionette) meldung.current = { text: MARIONETTE.text, seit: jetzt };
      if (!regent) welt.current.friedlich = GALERIE;
      if (GALERIE && !freiInWelt) {
        // Die Gegner nah heran (2,4 m vor die Figur — in Reichweite jedes Schlags, D190, nebeneinander), damit Gegneransicht und Treffer zu sehen sind.
        const sp = welt.current.spielerin, [fx, fz] = vorwaerts(sp.blick);
        welt.current.gegner.forEach((g, i) => {
          const q = (i - (welt.current!.gegner.length - 1) / 2) * 1.3;
          g.x = sp.x + fx * 2.4 - fz * q; g.z = sp.z + fz * 2.4 + fx * q;
          g.blick = blickAuf(g.x, g.z, sp.x, sp.z);
        });
      }
      // D427: auch die Klinge ausrüsten (wie beim Neustart) — sonst trägt `waffe` nichts, und der Trefferstopp
      // der Klinge bliebe bei den 60 ms der Gegner.
      if (waffenStufen?.gebaut) welt.current.spielerin.werkstatt = waffenStufen.gebaut;
      ruesteAus(welt.current.spielerin, waffeWahl.current);
      if (REINIG_PROBE && !onEnde && welt.current.gegner[0]) {
        const sp = welt.current.spielerin, g = welt.current.gegner[0], [fx, fz] = vorwaerts(sp.blick);
        welt.current.friedlich = true; los.current = true;
        // 1,0 m vor und 0,9 m rechts der Figur — gerade vor ihr verdeckte die Figur das Tier im Bild.
        g.x = sp.x + fx * 1.0 - fz * 0.9; g.z = sp.z + fz * 1.0 + fx * 0.9; g.blick = blickAuf(g.x, g.z, sp.x, sp.z);
        g.leben = g.werte.lebenMax * 0.3; g.phase = 'betaeubt'; g.zeit = 0; g.betaeubtFuer = 600;
      }
    }
    // Bis zur ersten Eingabe steht der Platz still — die Gegner folgen dem Absetzpunkt nicht,
    // sie stehen dort, wo sie zuerst hingestellt wurden.
    const w = welt.current;
    const s = w.spielerin;
    // Der freie Kampfplatz kann während eines Besuchs der Schmiedin bestehen bleiben.
    if (waffenStufen?.gebaut && s.werkstatt !== waffenStufen.gebaut && s.phase === 'bereit') {
      s.werkstatt = waffenStufen.gebaut;
      ruesteAus(s, s.waffe ?? 'klinge');
    }
    if (lebensvorrat) gleicheAb(vorratAbgleich.current, lebensvorrat.current, s);
    if (weltleben) {
      const anzeige = lebensanzeige.current;
      anzeige.wert = s.leben; anzeige.maximum = s.werte.lebenMax;
      weltleben.current = anzeige;
    }
    if (POSEN_PROBE && !onEnde && !freiInWelt) {
      // D458: Messadresse — nichts rechnet, die Gegner zeigen die genannte Phase im Profil.
      const pr = (window as unknown as { __posenprobe?: Posenprobe }).__posenprobe ?? {};
      los.current = false; w.friedlich = true;
      if (!probe.current) {
        const ort = steilsteStelle(feld, p.x, p.z, gier.current), [fx, fz] = vorwaerts(gier.current);
        // Bergauf schauen: quer zum Blick der Figur, nach der Seite, die höher liegt.
        const hoch = gier.current + (ort.quer >= 0 ? -Math.PI / 2 : Math.PI / 2);
        probe.current = w.gegner.map((_, i) => (i === 0 ? { x: ort.x, z: ort.z, blick: hoch }
          : { x: p.x + fx * 3 - fz * (i === 1 ? 1.7 : 3.4), z: p.z + fz * 3 + fx * (i === 1 ? 1.7 : 3.4), blick: gier.current + Math.PI / 2 }));
        (window as unknown as { __posenort?: unknown }).__posenort = { hang: ort, gradQuer: Math.atan(ort.quer) * 180 / Math.PI };
      }
      w.gegner.forEach((g, i) => {
        const o = probe.current![i];
        g.x = o.x; g.z = o.z; g.blick = o.blick;
        if (i === 0 && pr.gegenueber) { const [fx, fz] = vorwaerts(gier.current); g.x = p.x + fx * pr.gegenueber; g.z = p.z + fz * pr.gegenueber; g.blick = gier.current + Math.PI; }
        const phase = pr.phase ?? 'bereit', sch = g.werte.schlag;
        const dauer = phase === 'vorlauf' ? sch.vorlauf : phase === 'aktiv' ? sch.aktiv : phase === 'erholung' ? sch.erholung
          : phase === 'betaeubt' ? g.werte.betaeubt : 1;
        if (g.phase !== phase) { g.phase = phase; if (phase === 'vorlauf') g.schwung++; }
        g.schlag = sch; g.folge = [];
        g.zeit = dauer * Math.max(0, pr.anteil ?? 0);
        g.schlagLinie = pr.linie ?? g.werte.linien?.[0] ?? g.werte.mensch?.linienFolge[0];
        g.ausgang = phase === 'gefallen' ? pr.ausgang : undefined;
        if (phase === 'gefallen' && pr.ausgang) g.zeit = pr.anteil ?? 0;
        g.leben = g.werte.lebenMax;
      });
    }

    // ---- Abgleich: die Figur bewegt `Spieler`, der Kampf übernimmt nur, was er selbst tut.
    s.x = p.x; s.z = p.z; s.y = p.y;
    s.blick = gier.current;
    s.ausdauer = ausdauer.current;

    const melde = (text: string) => { meldung.current = { text, seit: jetzt }; };

    // ---- Absichten
    const a = absicht.current;
    if ((a.zielen || a.wechsel !== 0) && zielEingabe(w, a)) melde('kein Ziel');
    if (a.waffe) {
      const bisher = s.waffe ?? 'klinge';
      const wahl = a.waffe;
      a.waffe = null;
      if (freiInWelt && frei(s)) {
        if (s.kampffluss) s.kampffluss.wechsel = undefined;
        const neu = freieWaffenwahl(bisher, gezogen.current, wahl, waffenStufen?.fehlt);
        if (neu.waffe === bisher || ruesteAus(s, neu.waffe)) {
          gezogen.current = neu.gezogen;
          waffeWahl.current = neu.waffe;
          if (waffenwahl) waffenwahl.current = neu.waffe;
        }
      } else if (s.kampffluss) {
        const art = wahl === 'tausch' ? naechsteWaffe(s.kampffluss.wechsel?.art ?? bisher, waffenStufen?.fehlt) : wahl;
        if (!waffenStufen?.fehlt?.includes(art)) {
          merkeWechsel(s, art, s.werkstatt ? 1 : schadenFaktor(waffenStufen?.[art] ?? 0));
        }
      } else if (!freiInWelt) {
        const art = wahl === 'tausch' ? naechsteWaffe(bisher, waffenStufen?.fehlt) : wahl;
        if (art !== bisher && !waffenStufen?.fehlt?.includes(art)) {
          if (ruesteAus(s, art)) {
            waffeWahl.current = art;
            if (waffenwahl) waffenwahl.current = art;
            melde(WAFFEN[art].name);
          } else melde('erst ausschwingen');
        }
      }
    }
    if (zielt) zielt.current = w.ziel !== null;
    aufgeschaltet.current = w.ziel !== null;
    const t = tasten.current;
    const ohneLinie = LINIEN_TASTEN();
    const r = (aktion: string) => (aktiv(aktion, t, ohneLinie) ? 1 : 0);
    const pad = padAchsen();
    const stock = pad.verbunden && (pad.lx !== 0 || pad.ly !== 0);
    const vor = bewegung?.vor ?? (stock ? -pad.ly : r('vor') - r('zurueck'));
    const seit = bewegung?.seit ?? (stock ? pad.lx : r('rechts') - r('links'));
    // Rennen wie in `steuerung.ts`: Rennen und eine Richtung. Dann wird J zum Laufangriff.
    const rennt = einstellungen().wert('rennen-modus') as Haltemodus === 'umschalten' ? umgeschaltet.rennen : aktiv('rennen', t);
    s.rennt = (bewegung?.rennen ?? rennt) && (vor !== 0 || seit !== 0);
    if (KIMODO) s.gehwunsch = vor !== 0 || seit !== 0;
    // Gepuffert (D171): ausgeführt im nächsten Teilschritt, in dem es geht — auch aus der Erholung.
    if (a.linie) { s.linie = a.linie; a.linie = null; }
    s.technik = kleidung?.technik; // D914
    s.schadenFaktor = s.werkstatt ? 1 : schadenFaktor(waffenStufen?.[s.waffe ?? 'klinge'] ?? 0);
    s.element = waffenStufen?.funke ?? FUNKE_PROBE;
    if (s.element) s.funkeLadezeit = kleidung?.funkeLadezeit;
    if (a.schlag) {
      puffere(s, a.schlag);
      if (a.danach) puffere(s, a.danach);
      a.schlag = a.danach = null;
    }
    // Block (ADR-0009 Stufe 1, D173): U halten. Heben im ersten Moment vor dem Treffer pariert.
    const blockt = einstellungen().wert('blocken-modus') === 'umschalten' ? umgeschaltet.blocken : aktiv('block', t);
    if (s.kampffluss) {
      s.kampffluss.block = blockt;
      if (a.blockTipp) { s.kampffluss.blockTipp = true; a.blockTipp = false; }
    } else if (blockt) { if (s.phase !== 'block') setzeBlockAn(s); } else loeseBlock(s);
    const rollen = rollenzustand?.current;
    if (rollen?.landung) {
      gehalten.current = null;
      a.ausweichen = null;
      if (s.puffer?.art === 'rolle' || s.puffer?.art === 'schritt') s.puffer = null;
    } else if (gehalten.current) ausweichen({ art: 'bild' });
    if (a.ausweichen) {
      rollendruck.current = rollen?.druck() ?? -Infinity;
      const [rx, rz] = rollrichtung(a.druckblick ?? s.blick, vor, seit);
      // D417: Im Griff erst lösen, danach aus dem Puffer ausweichen.
      rolleImGriff(w, rx, rz, a.ausweichen, a.druckblick);
      a.ausweichen = null;
    }
    if (gurt) {
      if (!w.gurt) {
        legeAn(w, gurt);
        gurt.boden = hoeheAn;
        gurt.versperrt = kameraVersperrt(kollision, hoeheAn);
      }
      gurt.wetter = regent ? undefined : WETTER.aktuell;
      gurt.imWasser = feld.wasserTiefe(s.x, s.z) > 0 && !aufSteg(feld, s.x, s.z);
      if (a.gurt === 'koeder') {
        melde(wirfKoeder(gurt, s) ? 'Köder geworfen' : gurt.koeder ? 'Köder liegt schon' : 'Köder fehlt oder Hand belegt');
      } else if (a.gurt === 'netzschlinge') {
        if (schlingeAnlegen(w)) { gier.current = s.blick; melde('Schlinge hält · Griff'); }
        else melde(gurt.tasche.anzahl('netzschlinge') ? 'Erst niederringen und herantreten' : 'Keine Netzschlinge');
      } else if (a.gurt && !waehleGeraet(w, a.gurt)) melde('Erst ausschwingen');
      a.gurt = null;
      if (s.einwirkung?.blind) w.ziel = null;
    }
    // D417: Reinigen — greift, wenn die Regeln es erlauben, sonst sagt die Meldung warum.
    if (a.reinigen) {
      a.reinigen = false;
      const antwort = drueckeReinigen(w);
      if (antwort === 'begonnen') { gier.current = s.blick; spieleKampfton({ art: 'griff' }); } // der Griff dreht sie zum Tier
      if (GRIFF_MELDUNG[antwort]) melde(GRIFF_MELDUNG[antwort]);
    }

    const griffNeu = kleidung?.griff ?? 0;
    if (w.marke && griffDrin.current !== griffNeu) {
      w.marke.werte = { ...w.marke.werte, verwundbar: w.marke.werte.verwundbar + griffNeu - griffDrin.current };
      griffDrin.current = griffNeu;
    }
    if (a.trinken) {
      a.trinken = false;
      const antwort = TRINK_MELDUNG[setzeTrinkenAn(w)];
      if (antwort) melde(antwort);
    }

    // D1380: das Gerät am Gurt. In der Welt bleibt der Füllstand von Kampf zu Kampf, der Übungsplatz beginnt voll.
    if (GERAETE_AN && !w.geraet) { w.geraet = !freiInWelt && !onEnde ? vollesGeraet() : (GURT ??= vollesGeraet()); w.geraet.bezahlt = undefined; }
    if (a.geraet) {
      a.geraet = false;
      const regen = regent ? 0 : WETTER.aktuell?.regenMmH ?? 0;
      const art = setzeGeraetAn(w, regen);
      const antwort = gurt && art === 'leer' ? 'Kein Nachschub' : gurt && art === 'tauscht' ? 'Nachfüllen' : GERAET_MELDUNG[art];
      if (antwort) melde(antwort);
    }
    const gasVorher = w.geraet?.fuellung;

    // ---- Zielaufschaltung zieht den Blick
    const zielK = w.ziel ? w.gegner.find(g => g.id === w.ziel) : undefined;
    if (zielK) {
      const merk = s.blick;
      // Beim Schritt führt die Regel den Blick in festen Teilschritten nach.
      if (!rollen?.wartetImStand && s.phase !== 'schritt' && !(s.puffer?.art === 'schritt' && kannSchreiten(s))) drehe(s, blickAuf(s.x, s.z, zielK.x, zielK.z), ZIELEN.drehrate, dt);
      gier.current += s.blick - merk;
      if (Math.hypot(zielK.x - s.x, zielK.z - s.z) > ZIELEN.reichweite * 1.3) w.ziel = null;
    }

    // ---- Rechnen
    const halbB = feld.breiteMeter / 2 - 1.5, halbT = feld.tiefeMeter / 2 - 1.5;
    const schiebe = (x: number, z: number): [number, number] => {
      const [kx, kz] = kollision.schiebeRaus(x, z);
      return [Math.max(-halbB, Math.min(halbB, kx)), Math.max(-halbT, Math.min(halbT, kz))];
    };
    zeichnung?.spritzer.schritt(dt);
    const warRolle = s.phase === 'rolle';
    const schrittZeit = s.phase === 'schritt' ? s.zeit : Infinity;
    const rl = regent && regentenlauf.current;
    let ereignisse: Treffer[] = [];
    if (los.current && rl) {
      const schritt = simuliereRegent(w, rl, dt, { schiebe, imWasser: (x, z) => feld.wasserTiefe(x, z) > REGENT_WASSER });
      ereignisse = schritt.treffer;
      for (const e of schritt.ereignisse) {
        if (e.art === 'phase') melde(`${regent.daten.name} ${regent.daten.phasen[e.phase].verhalten}`);
        else if (rl.laufend?.daten.nurImWasser) melde(`${regent.name(e.move)}: raus aus dem Wasser`);
      }
    } else if (los.current) {
      if (lernbogen && wildplaetze?.[0]?.id === lernbogen.fuchs.id) w.friedlich = GALERIE || lernbogen.wartet(w);
      ereignisse = simuliere(w, dt, schiebe);
    }
    if (KIMODO && zielK) gier.current = s.blick;
    if (s.kampffluss && s.waffe && s.waffe !== waffeWahl.current) {
      waffeWahl.current = s.waffe;
      if (waffenwahl) waffenwahl.current = s.waffe;
      if (freiInWelt) gezogen.current = true;
      else melde(WAFFEN[s.waffe].name);
    }
    lernbogen?.beobachte(w, ereignisse);
    // Zwei Schritte können direkt aufeinanderfolgen, ohne Phasenwechsel.
    const schrittBegonnen = s.phase === 'schritt' && s.zeit < schrittZeit;
    if ((!warRolle && s.phase === 'rolle') || schrittBegonnen) {
      rollen?.verbrauche(rollendruck.current);
    }
    // Was die Schläge und Rollen gekostet haben, geht in die gemeinsame Kasse. Nur das — erholen
    // lässt sie `Spieler` (`ausdauerFremd`).
    ausdauer.current = s.ausdauer;
    if (lebensvorrat) lebensvorrat.current = merke(vorratAbgleich.current, s);
    // Eine Eingabe, die im Stand nicht ausgeführt wurde, scheitert an der Ausdauer.
    if (s.puffer && s.phase === 'bereit' && !s.kampffluss?.wechsel) {
      const kosten = s.puffer.art === 'rolle' ? s.werte.rolle.kosten
        : s.puffer.art === 'schritt' ? s.werte.schritt!.kosten : naechsterSchlag(s, s.puffer.art).schlag.kosten;
      if (!reicht(s.ausdauer, kosten)) { melde('zu erschöpft'); if (!s.kampffluss) s.puffer = null; }
    }
    if (!gurt && w.geraet && w.geraet.fuellung !== gasVorher) {
      const g = w.geraet;
      const kurz = (s.schlag.geraet?.dauer ?? g.aufsatz.dauerSek) < g.aufsatz.dauerSek && !s.schlag.geraet?.wechsel;
      melde(`Gas ${g.fuellung} von ${g.geraet.betriebsstoff.jeFuellung}${g.fuellung ? '' : `, noch ${g.vorrat} Kartuschen`}`
        + (kurz ? ' · Kürzerer Nachbrand im Regen' : ''));
    }
    if (freiInWelt && !s.schlag.geraet && (s.phase === 'vorlauf' || s.phase === 'aktiv' || s.phase === 'block')) gezogen.current = true;
    const ausweichschritt = s.phase === 'schritt' ? {
      sektor: s.schrittSektor!, blick: s.schrittBlick!,
    } : undefined;
    p.x = s.x; p.z = s.z;
    gesperrt.current = !frei(s) || s.phase === 'gefallen';
    // D417: Was die Marke getan hat — lesen und leeren (die Liste gehört der Szene, `echtzeit.ts`).
    if (w.marke) {
      for (const e of w.marke.ereignisse) {
        if (e.art === 'gereinigt') melde('gereinigt — es geht ruhig ab');
        else if (e.art === 'erloest') melde(ERLOESEN.texte.kampf);
        else if (e.art === 'getroffen') melde('Griff gebrochen');
      }
      w.marke.ereignisse.length = 0;
    }

    if (w.flasche) {
      for (const e of w.flasche.ereignisse) {
        if (e !== 'getrunken') melde(e === 'verschuettet' ? 'verschüttet' : 'nicht getrunken');
        if (e !== 'gestoert') flasche?.onSchluck();
      }
      w.flasche.ereignisse.length = 0;
    }

    // D427: Kamerastoss und Ton nach Wucht (`gewicht.ts`); der stärkste Stoss im Bild zählt.
    let stossGesetzt: Kamerastoss | null = null, stossErlitten: Kamerastoss | null = null;
    let trefferVon: KampfFigur['trefferVon'] = null;
    const staerker = (a: Kamerastoss | null, b: Kamerastoss) => (!a || b.staerke > a.staerke ? b : a);
    const eigeneWaffe = s.waffe ?? 'klinge';
    if (zeichnung) for (const e of ereignisse) {
      if (e.auf === 'spielerin') {
        if (!e.ausgewichen && e.schaden > 0) {
          zaehler.current.getroffen++;
          stossErlitten = staerker(stossErlitten, kameraErlitten(e.schaden));
          const von = w.gegner.find(g => g.id === e.von);
          if (von && (!trefferVon || e.schaden > trefferVon.schaden)) trefferVon = e.einschlag
            ? { x: s.x - e.einschlag.x, z: s.z - e.einschlag.z, schaden: e.schaden }
            : { x: von.x, z: von.z, schaden: e.schaden };
          spieleKampfton({ art: 'erlitten', schaden: e.schaden });
        }
        if (e.pariert) spieleKampfton({ art: 'parade', waffe: eigeneWaffe });
        else if (e.geblockt && !e.ausgewichen) spieleKampfton({ art: 'block', waffe: eigeneWaffe });
        if (e.ausgewichen) melde('ausgewichen');
        else if (e.pariert) melde('pariert');
        else if (e.falscheLinie) melde('falsche Linie');
        else if (e.geblockt) melde(e.gebrochen ? 'Block gebrochen' : 'geblockt');
        else if (e.toedlich) melde('gefallen');
        else if (e.gebrochen) melde('Haltung gebrochen');
      } else {
        const i = w.gegner.findIndex(g => g.id === e.auf);
        if (e.geraet) {
          if (i >= 0 && !e.ausgewichen) zeichnung.puppen[i].blitz = jetzt;
          melde(e.ausgewichen ? 'Ausgewichen' : e.geraet === 'loescher' ? 'Kälte' : 'Zaunimpuls');
          continue;
        }
        if (e.brand) {
          // D1380: Flamme und Nachbrennen haben eigenes Bild und eigenen Ton; kein Stahl, kein Kamerastoss.
          const g = w.gegner[i];
          if (e.brand === 'flamme' && g) { const dx = s.x - g.x, dz = s.z - g.z, d = Math.hypot(dx, dz) || 1; GERAETEBILD.treffer = new THREE.Vector3(g.x + dx / d * g.werte.radius, g.y + g.werte.hoehe * 0.6, g.z + dz / d * g.werte.radius); }
          if (i >= 0 && e.brand === 'flamme') zeichnung.puppen[i].blitz = zeichnung.puppen[i].feuer = jetzt;
          if (e.toedlich) melde('besiegt'); else if (e.gebrochen) melde('er taumelt'); else if (e.wirkung) melde(e.wirkung === 'stark' ? 'Feuer, sehr wirksam' : 'Feuer, kaum wirksam');
          continue;
        }
        if (e.element) {
          const name = e.element === 'stein' ? 'Bruchschlag' : 'Flutstoss';
          melde(e.wirkung === 'stark' ? `${name} — sehr wirksam` : e.wirkung === 'schwach' ? `${name} — kaum wirksam` : name);
          const g = w.gegner.find(x => x.id === e.auf);
          if (g) {
            const dx = g.x - s.x, dz = g.z - s.z, d = Math.hypot(dx, dz) || 1;
            zeichnung.spritzer.ausloesen(g.x, g.y + 1.0, g.z, dx / d, dz / d, SPRITZER_FARBE[e.element]);
          }
        }
        if (i >= 0 && !e.ausgewichen) {
          const pu = zeichnung.puppen[i];
          pu.blitz = jetzt;
          // Seite des Angreifers im Blick des Getroffenen: rechts ist (−vz, vx) zur Vorwärtsrichtung.
          const g = w.gegner[i], [fx, fz] = vorwaerts(g.blick);
          const seite = e.einschlag ? e.einschlag.x * fz - e.einschlag.z * fx : (s.x - g.x) * -fz + (s.z - g.z) * fx;
          pu.seite = seite > 0 ? 'Right' : 'Left';
          // D940: weg von der Seite, auf der die Klinge ankommt; ein Hieb von oben oder unten weg von der Spielerin.
          pu.zuckSeite = -seitenZeichen(e.einschlag?.linie ?? e.linie) || (pu.seite === 'Right' ? 1 : -1);
          if (e.von === 'spielerin' && (e.schaden > 0 || e.geblockt)) {
            // D427: Bild des Treffers nach Wucht — Reaktion des Leibs, Kamerastoss, Ton.
            const ziel = bauplan(pu.art);
            const bild = trefferBild({ waffe: e.waffe ?? eigeneWaffe, wucht: e.wucht, ziel, linie: e.einschlag?.linie ?? e.linie,
              gebrochen: e.gebrochen, toedlich: e.toedlich, geblockt: e.geblockt });
            const antwort = e.einschlag ? reaktion(e.einschlag.impuls, g.werte.gegnerart ?? ziel, e.gebrochen) : bild.reaktion;
            pu.reaktion = { ...antwort, seit: jetzt, vonX: s.x, vonZ: s.z, einschlag: e.einschlag };
            if (e.schaden > 0) {
              stossGesetzt = staerker(stossGesetzt, bild.kamera);
              spieleKampfton({ art: 'treffer', waffe: e.waffe ?? eigeneWaffe, wucht: e.wucht, ziel });
            } else spieleKampfton({ art: e.gedeckt ? 'gedeckt' : 'block', waffe: eigeneWaffe, wucht: e.wucht });
          }
        }
        if (e.von === 'spielerin' && e.schaden > 0) zaehler.current.gesetzt++;
        if (e.von === 'spielerin' && e.gedeckt) { melde('gedeckt'); if (i >= 0) zeichnung.puppen[i].gedeckt = jetzt; }
        if (e.toedlich) melde('besiegt');
        else if (e.gebrochen) melde('er taumelt');
      }
    }

    // D427: Schwung hörbar, sobald er aktiv wird; Rolle mit Fussaufsatz gegen Ende.
    const tz = tonZustand.current;
    if (s.phase === 'aktiv' && s.schwung !== tz.schwung && !s.schlag.geraet) {
      tz.schwung = s.schwung;
      spieleKampfton({ art: 'schwung', waffe: eigeneWaffe, schwer: istSchwer(s.schlag),
        wucht: schlagWucht(s.schlag, WAFFEN[eigeneWaffe].leicht[0]) });
    }
    if (s.phase === 'rolle' && tz.phase !== 'rolle') {
      spieleKampfton({ art: 'rolle' });
      if (!spielerschritte.mitSohle()) spieleKampfton({ art: 'schritt' }, s.werte.rolle.dauer * KAMPFTON.schrittNachRolle);
    }
    if (ausweichschritt) {
      const w = FIGUR.kimodo.ausweichschritt, d = Math.abs(ausweichschritt.sektor);
      const auf = (d === 1 ? w.schraeg[0] : d === 2 ? w.seite[0] : w.zurueck[1]) / 60;
      if ((schrittBegonnen || schrittZeit + 1e-9 < auf) && s.zeit + 1e-9 >= auf) spieleKampfton({ art: 'schritt' });
    }
    tz.phase = s.phase;
    // D957: Ausholen und Schwung bewaffneter Gegner sind zu hören; der Wolf hat seine eigene Stimme.
    if (KAMPFBILD) for (const [i, g] of w.gegner.entries()) {
      const waffe = GEGNERWAFFE[aufstellung[i]!], war = gegnerton.current[i] ??= { zeichen: -1, hieb: -1 };
      if (!waffe) continue;
      if (g.phase === 'bereit') war.zeichen = war.hieb = -1;
      // D958: Das Ausholen klingt mit dem Zeichen, auch vor dem Folgeschlag; gezählt wird der Schlag, der kommt.
      const kommt = bisTreffer(g) <= GEGNERBILD.zeichen.vor ? g.schwung + (g.phase === 'vorlauf' ? 0 : 1) : -1;
      const abstand = Math.hypot(g.x - s.x, g.z - s.z);
      if (kommt >= 0 && kommt !== war.zeichen) { war.zeichen = kommt; spieleKampfton({ art: 'ausholen', waffe, durch: !!(g.phase === 'vorlauf' ? g.schlag : g.folge[0])?.durch, abstand }); }
      if (g.phase === 'aktiv' && war.hieb !== g.schwung) { war.hieb = g.schwung; spieleKampfton({ art: 'schwung', waffe, schwer: !!g.schlag.durch, abstand }); }
    }
    // D824: Ton zum Wolf (Heulen, Ansage, Griff, Ausgang).
    if (zeichnung) taktStueckKlang(w.gegner.flatMap((g, i) => (zeichnung.puppen[i]?.art !== 'wolf' ? [] : [{ id: g.id, phase: g.phase,
      leben: g.leben, lebenMax: g.werte.lebenMax, reinigung: g.reinigung ?? 0, ausgang: g.ausgang,
      abstand: Math.hypot(g.x - s.x, g.z - s.z), griff: s.phase === 'reinigen' && w.marke?.ziel === g.id }])));

    // ---- Übungsplatz neu aufstellen
    // D187: In der Galerie fällt niemand — Leben zurück, bevor das Ende zählt.
    if (GALERIE && !freiInWelt) { s.leben = s.werte.lebenMax; for (const g of w.gegner) g.leben = g.werte.lebenMax; }
    const vorbei = kampfEntschieden(w);
    if (vorbei && ende.current === null) ende.current = jetzt;
    if (!vorbei && ende.current === null && onRueckzug && abschluss && wildrueckzug?.beobachte(w, rohDt)) {
      abschluss.meldeRueckzug(
        () => welt.current === w && ende.current === null && wildrueckzug.bestaetigt(w),
        onRueckzug,
      );
    }
    if (rl && onRueckzug && abschluss && ende.current === null) {
      const weit = amKoerper(rl, w.gegner[0], s.x, s.z).rand > rl.daten.wach + REGENT_RUECKZUG.weit;
      regentFern.current = weit && frei(s) ? regentFern.current + rohDt : 0;
      if (regentFern.current > REGENT_RUECKZUG.dauer) abschluss.meldeRueckzug(() => welt.current === w && ende.current === null, onRueckzug);
    }
    if (onEnde && ende.current !== null && jetzt - ende.current > 1500 && !gemeldet.current) {
      gemeldet.current = true;
      onEnde(s.phase !== 'gefallen', kampfbericht(w, aufstellung));
    }
    if (!onEnde && ende.current !== null && jetzt - ende.current > NEUSTART * 1000) {
      welt.current = stelleGegner();
      if (verhaertet) verhaerte(welt.current, verhaertet);
      if (KIMODO) welt.current.spielerin.werte = KIMODO_SPIELERIN;
      if (nurErloesen) for (const g of welt.current.gegner) g.nurErloesen = true;
      if (KAMPFFLUSS) aktiviereKampffluss(welt.current);
      welt.current.spielerin.ausdauerFremd = true;
      welt.current.richtung = RICHTUNG_ADRESSE ?? richtung;
      setzeMarke(welt.current);
      if (waffenStufen?.gebaut) welt.current.spielerin.werkstatt = waffenStufen.gebaut;
      ruesteAus(welt.current.spielerin, waffeWahl.current);
      ende.current = null;
      if (gurt) Object.assign(gurt, neuerGurt(), { koeder: undefined });
      melde('neue Runde');
    }

    // ---- Zeichnen
    const zk = w.ziel ? w.gegner.find(g => g.id === w.ziel) : undefined;
    const lage = zeichnung ? reinigenLage(w) : undefined;
    if (zeichnung) {
      const t0 = performance.now();
      w.gegner.forEach((g, i) => {
        zeichnung.puppen[i].gehalten = w.marke?.ziel === g.id;
        // D905: Der Regent schlägt zur Seite, ohne sich zu drehen. Der Bogen am Boden zeigt, wohin.
        const achse = g.blick;
        if (rl && (g.phase === 'vorlauf' || g.phase === 'aktiv')) g.blick = rl.ziel;
        zeichnePuppe(zeichnung.puppen[i], g, feld, hoeheAn, jetzt, dt, s, r3f.camera.position);
        const pu = zeichnung.puppen[i];
        if (LIEGEGRAS_AN && !rl && g.phase === 'gefallen' && g.ausgang === 'erloest' && pu.mulde?.stelle.druck !== 1) {
          const druck = pu.art === 'myzelmolch' ? molchTat(g, pu.seite)[1] : sturzanteil(pu);
          pu.mulde = grasauflage(pu, g, hoeheAn, druck);
          LIEGEGRAS.belege(pu.mulde.id, pu.mulde.stelle);
        }
        if (!rl) return;
        // D1028: Der Regent im Wasser hängt am Spiegel; getroffen wird er dort, wo man ihn sieht.
        if (rl.daten.fest) g.y = bauchhoehe(g.y, feld.wasserTiefe(g.x, g.z), regent.tiefgang);
        zeichnung.puppen[i].leib.visible = false;
        g.blick = achse;
        // D1244: Mit dem Zeichen geht ein Ruck durch den Leib, bei jedem Schlag gleich lange vor dem Treffer.
        regent.bild.current = regentenbild(rl, g, REGENTENZEICHEN && g.phase === 'vorlauf'
          ? zeichenSpannung(g.zeit, g.schlag.vorlauf, GEGNERBILD.zeichen) : undefined);
      });
      if (wirt && w.gegner[0]?.zustand === 'wirtTot') {
        const g = w.gegner[0], pu = zeichnung.puppen[0], l = lauf.current;
        pu.leib.visible = false;
        l.x = g.x; l.y = g.y; l.z = g.z; l.kurs = g.blick;
        const oeffnung = g.phase === 'vorlauf' ? Math.min(1, g.zeit / g.schlag.vorlauf)
          : g.phase === 'aktiv' ? Math.max(0, 1 - g.zeit / g.schlag.aktiv) : 0;
        wirt.zeichne(l, dt, true, oeffnung);
        // Schlagvorlauf und Taumeln behalten die bereits berechnete Bewegung des Kampfkörpers.
        wirt.objekt.translateZ(pu.leib.position.z);
        wirt.objekt.position.y += pu.leib.position.y;
        wirt.objekt.rotation.set(pu.leib.rotation.x, g.blick, pu.leib.rotation.z, 'YXZ');
      }
      const mg = molch ? w.gegner[molchPlatz] : undefined;
      if (molch && mg) {
        const pu = zeichnung.puppen[molchPlatz], ort = pu.gruppe.position, l = lauf.current;
        pu.leib.visible = false;
        l.x = ort.x; l.y = ort.y; l.z = ort.z; l.kurs = pu.gruppe.rotation.y;
        const [tat, zeit] = molchTat(mg, pu.seite);
        molch.zeichne(l, dt, tat, zeit);
        molch.setzeBefall(!geflechtGeloest(mg));
      }
      // D458: Kosten der Gegner je Bild (Zeichnen, Clips, Laufzeit der Bewegung) — `window.__gegnerfein`.
      const gm = gegnerMessung;
      gm.ms += performance.now() - t0; gm.bilder++; gm.zaehler++; gm.gegner = w.gegner.length;
      if (gm.bilder >= 120) {
        gm.msMittel = gm.ms / gm.bilder; gm.ms = 0; gm.bilder = 0;
        gm.gleiten = zeichnung.puppen.map(pu => pu.fein?.gleiten ?? 0);
        gm.gang = zeichnung.puppen.map(pu => (pu.fein ? `${pu.art}: Schritt ${pu.fein.schritt.tempo.toFixed(2)} m/s${pu.fein.galopp ? `, schnell ${pu.fein.galopp.tempo.toFixed(2)} m/s` : ''}` : `${pu.art}: ohne Skelett`));
      }
      const sw = zeichnung.schwung;
      sw.position.set(s.x, trittflaeche(feld).hoehe(s.x, s.z), s.z);
      sw.rotation.y = s.blick;
      sw.material.opacity = kameraZustand.vorn || GALERIE || (KAMPFBILD && !einstellungen().wert(SCHLAGFLAECHE)) ? 0 : s.phase === 'aktiv' ? 0.3 : s.phase === 'vorlauf' ? 0.12 : 0;
      sw.visible = sw.material.opacity > 0;
      if (sw.visible) legeFaecher(sw.geometry, s.schlag, sw.position, s.blick, hoeheAn);
      const mk = zeichnung.marke;
      // D189: In Vorder-/Seiten-/Gegneransicht und in der Galerie stünde die Marke gross vor der Kamera.
      mk.visible = !!zk && !kameraZustand.vorn && !GALERIE;
      if (zk) {
        mk.position.set(zk.x, zk.y + zk.werte.hoehe + 0.45, zk.z);
        mk.rotation.y += dt * 2.5;
      }
      // D417: Zeichen der Marke. Ruhig: schwach, solange nur niedergerungen und nah; deutlicher, wenn ein
      // Druck jetzt greift; im Griff voll, mit dem Bogen des Fortschritts.
      const rk = lage?.kandidat ? w.gegner.find(g => g.id === lage.kandidat) : undefined;
      const { ring, bogen: fort } = zeichnung;
      const zeigen = !!rk && !!lage && lage.stufe !== 'aus' && s.phase !== 'gefallen' && !kameraZustand.vorn && !GALERIE;
      ring.visible = zeigen; fort.visible = zeigen && (lage?.fortschritt ?? 0) > 0.005;
      if (zeigen && rk && lage) {
        const r = rk.werte.radius + 0.35 + (rk.werte.halbLaenge ?? 0) * 0.6;
        ring.position.set(rk.x, trittflaeche(feld).hoehe(rk.x, rk.z), rk.z); fort.position.copy(ring.position);
        legeBodenzeichen(ring.geometry, r * 0.93, r, -Math.PI, Math.PI, ring.position, 0, hoeheAn, 0.07);
        ring.material.opacity = lage.stufe === 'kanal' ? 0.5 : lage.stufe === 'greifbar' ? 0.34 + 0.1 * Math.sin(jetzt / 320) : 0.14;
        // D417: Der Fortschritt beginnt vorn (−Z) und läuft von oben gesehen im Uhrzeigersinn.
        if (fort.visible) legeBodenzeichen(fort.geometry, r * 0.86 * 0.88, r * 0.86, -Math.min(1, lage.fortschritt ?? 0) * Math.PI * 2, 0, ring.position, 0, hoeheAn, 0.075);
      }
    }

    if (GERAETE_AN) {
      const G = GERAETEBILD, sl = s.schlag, dran = !!sl.geraet && (s.phase === 'vorlauf' || s.phase === 'aktiv' || s.phase === 'erholung');
      G.stand = !dran ? 'gurt' : sl.geraet!.wechsel ? 'tausch' : s.phase === 'vorlauf' ? 'vorlauf' : s.phase === 'aktiv' ? 'stoss' : 'nach';
      G.dauer = sl.geraet?.wechsel ? sl.vorlauf : s.phase === 'vorlauf' ? sl.vorlauf : s.phase === 'aktiv' ? sl.aktiv : sl.erholung;
      G.anteil = sl.geraet?.wechsel && s.phase === 'erholung' ? 1 : Math.min(1, s.zeit / Math.max(0.01, G.dauer)); G.blick = s.blick; G.boden = s.y;
      G.ziel = null; G.brennt.length = 0;
      let nah = 3.2;
      for (const [i, g] of w.gegner.entries()) {
        if (g.brand) G.brennt.push({ stellen: zeichnung?.puppen[i] && brandstellen(zeichnung.puppen[i]), x: g.x, y: g.y, z: g.z, hoehe: g.werte.hoehe, radius: g.werte.radius, halbLaenge: g.werte.halbLaenge ?? 0, blick: g.blick, staerke: Math.min(1, g.brand.rest / 1.5) });
        const d = Math.hypot(g.x - s.x, g.z - s.z), [fx, fz] = vorwaerts(s.blick);
        if (dran && g.phase !== 'gefallen' && d < nah && ((g.x - s.x) * fx + (g.z - s.z) * fz) / (d || 1) > 0.88) { nah = d; G.ziel = { x: g.x, y: g.y + g.werte.hoehe * 0.6, z: g.z, radius: g.werte.radius }; }
      }
    }
    if (waffeWeg?.current && freiInWelt && frei(s)) { gezogen.current = false; waffeWeg.current = false; }
    if (figur && freiInWelt && frei(s) && !gezogen.current) figur.current = null;
    else if (figur) {
      const z = zaehler.current;
      if (s.phase === 'rolle' && z.phase !== 'rolle') z.rollen++;
      z.phase = s.phase;
      const sw = s.werte, sl = s.schlag, waffe = gefuehrteWaffe(s);
      figur.current = {
        freiBereit: freiInWelt && frei(s),
        // D1380: Der Speer braucht beide Hände und muss für das Gerät weg.
        waffeVerstaut: (freiInWelt && !gezogen.current) || (!!s.schlag.geraet && s.waffe === 'speer' && (s.phase === 'vorlauf' || s.phase === 'aktiv' || s.phase === 'erholung')),
        phase: s.phase, schwung: s.schwung, rollen: z.rollen, getroffen: z.getroffen,
        element: s.element, ladung: s.ladung ?? 0,
        schlagDauer: sl.vorlauf + sl.aktiv + sl.erholung,
        rolleDauer: sw.rolle.dauer,
        deckungsart: VIDEOCLIPS && s.phase === 'block' ? deckungsart(s, w.gegner, figur.current?.phase === 'block' ? figur.current.deckungsart : undefined) : undefined,
        rolleBlick: s.rolleX !== 0 || s.rolleZ !== 0 ? Math.atan2(-s.rolleX, -s.rolleZ) : null,
        gegner: w.gegner.reduce((n, g) => n + (g.phase === 'gefallen' ? 0 : 1), 0),
        // Gefallen gibt es nichts mehr zu rahmen — die Kamera geht zurück hinter die Figur.
        fokus: zk && s.phase !== 'gefallen' ? KAMERAFREI_AN
          ? { x: zk.x, y: zk.y + zk.werte.hoehe * 0.7, z: zk.z, fuss: zk.y, kopf: zk.y + zk.werte.hoehe }
          : { x: zk.x, y: zk.y + zk.werte.hoehe * 0.7, z: zk.z } : null,
        zeit: s.zeit,
        vorlauf: sl.vorlauf, aktiv: sl.aktiv, erholung: sl.erholung,
        waffe: s.waffe ?? 'klinge',
        clip: sl.clip ?? 'Sword_Slash', hieb: sl.hieb ?? null, haltung: waffe.haltung, gesetzt: z.gesetzt,
        stossGesetzt, stossErlitten, trefferVon,
      };
      if (ausweichschritt) figur.current.ausweichschritt = ausweichschritt;
    }

    if (stand) {
      stand.current = {
        leben: s.leben, lebenMax: s.werte.lebenMax, phase: s.phase,
        ziel: zk ? {
          leben: zk.leben, lebenMax: zk.werte.lebenMax,
          haltung: zk.haltung, haltungMax: zk.werte.haltungMax, phase: zk.phase, mensch: !!zk.werte.mensch,
        } : null,
        gegnerbalken: LEBENSBALKEN && !GALERIE ? w.gegner.map(g => {
          balkenOrt.set(g.x, g.y + g.werte.hoehe + 0.7, g.z).project(r3f.camera);
          return {
            id: g.id, ort: balkenOrt.z < 1 ? { x: (balkenOrt.x + 1) / 2, y: (1 - balkenOrt.y) / 2 } : null, ziel: g.id === zk?.id, gefallen: g.phase === 'gefallen',
            leben: Math.max(0, g.leben / g.werte.lebenMax), haltung: Math.max(0, g.haltung / g.werte.haltungMax), betaeubt: g.phase === 'betaeubt',
            wund: !g.werte.mensch && !regent && !!w.marke,
            name: REGENTENHINWEIS && rl && regent && s.phase !== 'gefallen' ? regentenzeile(regent.daten, rl, g) : regent?.daten.name,
          };
        }) : undefined,
        gegnerUebrig: w.gegner.filter(g => g.phase !== 'gefallen').length,
        gegnerGesamt: w.gegner.length,
        protokoll: w.gegner.map(g => `${g.id === w.recht ? '*' : ''}${g.phase}`
          + `${g.phase === 'vorlauf' || g.phase === 'aktiv' ? `:${g.schlag.name ?? ''}` : ''}`
          + `@${Math.hypot(g.x - s.x, g.z - s.z).toFixed(1)}`).join(' '),
        meldung: los.current ? (s.kampffluss?.konter && meldung.current.text === 'pariert'
          ? 'pariert · Konter frei' : meldung.current.text) : CONTROLLER ? 'Zum Üben angreifen' : 'eine Taste — die Übung beginnt',
        meldungSeit: los.current ? meldung.current.seit : 0,
        waffe: WAFFEN[s.waffe ?? 'klinge'].name, ladung: s.element ? s.ladung ?? 0 : null,
        marke: lage ? { ladung: lage.ladung, fassung: Math.max(fassung, Math.ceil(lage.ladung)), stufe: lage.stufe, fortschritt: lage.fortschritt } : null,
        ruhig: !los.current,
        getroffen: zaehler.current.getroffen,
        schlag: s.phase === 'vorlauf' || s.phase === 'aktiv' || s.phase === 'erholung' ? s.schlag.name ?? '' : '',
        linien: welt.current?.richtung !== false && (zk?.werte.mensch || zk?.werte.linien) ? {
          eigen: s.linie, deckung: zk.deckung,
          kommt: ZEICHEN && zk.folge[0] && zk.phase !== 'vorlauf' && bisTreffer(zk) <= GEGNERBILD.zeichen.vor ? linieFuer(zk, zk.folge[0])
            : zk.phase === 'vorlauf' || zk.phase === 'aktiv' ? zk.schlagLinie : undefined,
          parade: ZEICHEN ? bisTreffer(zk) <= GEGNERBILD.zeichen.vor : zk.phase === 'vorlauf' && zk.schlag.vorlauf - zk.zeit <= PARADE,
        } : null,
      };
    }
  // Nach der Spielfigur (−1), vor Regentenort und Flussvater (0), auch bei späterem Kampfbeginn.
  }, regent && REGENTENTAKT ? -0.05 : 0);

  if (!zeichnung && !gurt) return null;
  return <>
    {gurt && <Geraetebild welt={welt} />}
    {zeichnung && <primitive object={zeichnung.wurzel} />}
    {wirt && <primitive object={wirt.objekt} dispose={null} />}
    {molch && <primitive object={molch.objekt} dispose={null} />}
  </>;
}

/**
 * D458: Wie lange einer nach dem Ende seines Kampfs noch steht, bevor er abgeht (nur Bild). Tiere 0,9 s (D417) —
 * in der Zeit schütteln sie sich; ein Mensch, der verschont wurde, hält mit der feinen Bewegung erst noch die Hände
 * oben (`abgang.aufgabeHalten`).
 */
function abgangWarten(pu: Puppe, g: Kaempfer, fein: boolean): number {
  // D795: Die gereinigte Wachlinie schüttelt sich erst zu Ende.
  if (g.ausgang === 'gereinigt' && g.werte.wache && pu.rig?.aktion('Schuetteln')) return WACHCLIP.Schuetteln.ende;
  return ABGANG.warten + (fein && pu.fein && g.ausgang === 'verschont' && RIG[pu.art]?.linien ? GEGNERBILD.abgang.aufgabeHalten : 0);
}

const balkenOrt = new THREE.Vector3();

/** D1381: Wo der Körper jetzt wirklich ist. Ohne Knochen (einfache Tiere) `undefined`, dann gilt die Kapsel. */
function brandstellen(pu: Puppe): THREE.Vector3[] | undefined {
  if (!pu.brandstellen) {
    const knochen: THREE.Object3D[] = []; pu.leib.traverse(o => { if ((o as THREE.Bone).isBone && /^(Torso\d?|Neck1|(Back|Front)Shoulder[._]?[LR]|spine_0[1-3]|clavicle_[lr]|upperarm_[lr]|thigh_[lr])$/.test(o.name)) knochen.push(o); });
    pu.brandstellen = { knochen, orte: knochen.map(() => new THREE.Vector3()) };
  }
  const { knochen, orte } = pu.brandstellen;
  knochen.forEach((k, i) => k.getWorldPosition(orte[i])); return orte.length ? orte : undefined;
}

/** D1380: Abflammgerät mit Breitbrenner, eine Kartusche drin, der Rest der Traglast in der Tasche. */
let GURT: Kampfgeraet | null = null;
function vollesGeraet(): Kampfgeraet {
  const geraet = Geraete.parse(GERAETE_ROH).find(g => g.id === 'abflammgeraet')!, stoff = geraet.betriebsstoff;
  return { geraet, aufsatz: geraet.aufsaetze.find(x => x.id === 'breitbrenner')!, fuellung: stoff.jeFuellung, vorrat: 2 };
}

/** D957: Wer aufgibt, hält die Hände auch auf dem Knie oben; `Koerper_Aufgabe` allein breitet die Arme aus. */
const haendeHoch = (F: PuppeFein): THREE.AnimationAction | null => (KAMPFBILD && F.teil(ERGEBEN, true)?.ober) || null;

/** D957: Der Stahl einer Waffe als eigenes Material, damit nur ihre Klinge aufblitzt und nicht jede gleiche im Bild. */
function eigenerStahl(waffe: THREE.Object3D): THREE.MeshStandardMaterial[] {
  const stahl: THREE.MeshStandardMaterial[] = [];
  waffe.traverse(o => {
    const n = o as THREE.Mesh, alt = n.material as THREE.MeshStandardMaterial | undefined;
    if (!n.isMesh || !alt || Array.isArray(alt) || !/^(Steel|Schneide|Blank|Geblaeut)$/.test(alt.name)) return;
    const m = alt.clone(); n.material = m; stahl.push(m);
  });
  return stahl;
}
/** D957: Der Stahl blitzt auf, sobald die Waffe oben steht; was kein Block hält, blitzt ein zweites Mal. Neutrales Weiss, die Signalfarbe bleibt beim Befall. */
function zeigeReflex(pu: Puppe, g: Kaempfer, s: Schlag): void {
  const stahl = pu.rig?.waffe?.stahl;
  if (!stahl?.length) return;
  const w = GEGNERBILD.kampfbild, c = (g.schlagLinie && RIG[pu.art]?.linien?.[g.schlagLinie]) || null;
  let k = 0;
  // D958: Er blitzt mit dem Zeichen, bei jedem Schlag gleich lange vor dem Treffer, auch vor dem Folgeschlag.
  const seit = c ? GEGNERBILD.zeichen.vor - bisTreffer(g) : -1;
  if (seit >= 0) k = Math.max(klingenreflex(seit, 0, w.reflexDauer), (g.phase === 'vorlauf' ? s : g.folge[0])?.durch ? klingenreflex(seit, w.reflexDauer, w.reflexDauer) : 0);
  for (const m of stahl) m.emissive.copy(FARBE.treffer).multiplyScalar(w.reflex * k);
}

export function zeichnePuppe(pu: Puppe, g: Kaempfer, feld: HoehenFeld, hoeheAn: (x: number, z: number) => number, jetzt: number, dt: number, sp: Kaempfer, kamera: THREE.Vector3): void {
  g.y = trittflaeche(feld).hoehe(g.x, g.z);
  pu.gruppe.position.set(g.x, g.y, g.z);
  pu.gruppe.rotation.y = g.blick;
  const m = pu.koerper.material;
  const s = g.schlag;
  m.emissive.setRGB(0, 0, 0);
  pu.bogen.material.opacity = 0;
  const l = pu.leib;
  l.position.set(0, 0, 0); l.rotation.set(0, 0, 0);
  pu.gruppe.visible = true;
  pu.kranz.visible = false;
  if (!gehtAb(g)) { pu.abgang = 0; pu.wende = null; pu.weg.x = pu.weg.z = pu.weg.v = 0; } // neue Runde auf dem Übungsplatz
  const uhr = jetzt / 1000;
  pu.zeit?.(uhr);
  const wegX = g.x - pu.vorher.x, wegZ = g.z - pu.vorher.z;
  // Gang aus der tatsächlichen Bewegung — der Shader-Gang (D138) läuft, solange er läuft.
  const v = Number.isNaN(pu.vorher.x) || dt <= 0 ? 0 : Math.hypot(g.x - pu.vorher.x, g.z - pu.vorher.z) / dt;
  pu.vorher.x = g.x; pu.vorher.z = g.z;
  pu.gang?.(g.phase === 'bereit' ? Math.min(1, v / 1.6) : 0);
  const keiler = pu.art === 'keiler';
  const horn = pu.art === 'grathorn';
  const wolf = pu.art === 'wolf';
  const tier = keiler || horn || wolf;
  /** Der zweite Biss einer Kette: kürzer, flacher, aus der Bewegung (D171). */
  const folgebiss = wolf && g.folge.length === 0 && s !== g.werte.schlag;
  /** D959: Holt der Folgebiss selbst aus, sieht er aus wie der erste: zurück aus dem Satz, ducken, springen. */
  const eigeneAnsage = folgebiss && s.vorlauf >= GEGNERBILD.zeichen.vor, nachbiss = folgebiss && !eigeneAnsage;
  // ---- D458: Körpersprache über den Clips (`figur/ansage.ts`), hinter dem Schalter `figurfein`. Die Regel bleibt
  // die Wahrheit: gelesen werden `phase`, `zeit` und der Schlag — kein Zeitpunkt ändert sich. Tiere mit Skelett
  // bewegen den **Rumpf über stehenden Läufen** (`zusatz` → `Koerperfein`), Menschen Wirbelsäule und Kopf, ein
  // starrer Leib (Keiler ohne Skelett, Kapsel) sich als Ganzes wie bisher.
  const fein = figurfeinAn();
  const mitRig = fein && !!pu.fein, vierRig = mitRig && !RIG[pu.art]?.linien, menschRig = mitRig && !vierRig;
  const zu = leereZusatz(pu.zusatz);
  const profil = fein ? ansageProfil(bauplan(pu.art)) : null;
  const staerke = (profil && s !== g.werte.schlag && !eigeneAnsage ? profil.ketteAnteil : 1) * (ZEICHEN && vierRig ? GEGNERBILD.zeichen.tierMal : 1);

  // Bogen und Glühen zeigen die Regel; der Körper darunter läuft bei Tieren auf der Zeichenzeit `kp` (D787).
  // D957: Im Kampfbild sagt das der Körper; Fläche und Glühen bleiben aus.
  const stumm = KAMPFBILD && mitRig;
  if (stumm) zeigeReflex(pu, g, s);
  if (g.phase === 'vorlauf') {
    // Das Telegraf: Der Bogen am Boden füllt sich, der Körper glüht auf. Beides wächst mit dem
    // Vorlauf — wer das Aufglühen sieht, weiss, wie viel Zeit bleibt.
    const t = Math.min(1, g.zeit / s.vorlauf);
    const farbe = s.durch ? FARBE.durch : FARBE.telegraf;
    pu.bogen.material.color.copy(farbe);
    // Undurchdringlich blinkt der Bogen — man soll es aus dem Augenwinkel sehen, nicht erst lesen.
    pu.bogen.material.opacity = (0.08 + 0.32 * t) * (s.durch ? 0.7 + 0.3 * Math.sin(g.zeit * 30) : 1);
    if (!stumm) m.emissive.copy(farbe).multiplyScalar(0.15 + 0.6 * t * t);
  } else if (g.phase === 'aktiv') {
    pu.bogen.material.opacity = 0.65;
    if (!stumm) m.emissive.copy(s.durch ? FARBE.durch : FARBE.telegraf).multiplyScalar(1.0);
  }
  if (stumm && !einstellungen().wert(SCHLAGFLAECHE)) pu.bogen.material.opacity = 0;
  pu.bogen.visible = pu.bogen.material.opacity > 0;
  // D1028: Im tiefen Becken läge die Warnung auf dem Grund. Dort schwimmt sie auf dem Spiegel.
  if (pu.bogen.visible) legeFaecher(pu.bogen.geometry, s, g, g.blick, feld.staubecken ? (x, z) => hoeheAn(x, z) + feld.wasserTiefe(x, z) : hoeheAn);
  const kp = RIG[pu.art]?.linien ? g : satzZeit(g.phase, g.zeit, s);
  if (kp.phase === 'vorlauf') {
    const t = Math.min(1, kp.zeit / s.vorlauf);
    if (eigeneAnsage) l.position.z = -0.35 * Math.max(0, 1 - g.zeit / (s.vorlauf * 0.5)) ** 2; // Aus dem ersten Satz zurück auf die Läufe.
    if (profil && !nachbiss) {
      // D458: Die Ansage steht früh und hält (gespannter Bogen), statt gleichmässig zu wachsen; die Seite der Linie
      // zeigt sie an Kopf und Schultern. Endwerte je Gegner in `content/figurgegner.json`.
      const a = ansagePose(profil, 'vorlauf', kp.zeit, s, g.schlagLinie, staerke, pu.ansage, ZEICHEN ? zeichenSpannung(g.zeit, s.vorlauf, GEGNERBILD.zeichen) : undefined, ZEICHEN && vierRig ? GEGNERBILD.zeichen.seite : undefined);
      if (vierRig) { zu.rumpfX = a.rumpfX; zu.rumpfZ = a.rumpfZ; zu.rumpfY = a.rumpfY; zu.rumpfNick = a.rumpfNick; zu.rumpfRoll = a.rumpfRoll; zu.rumpfGier = a.rumpfGier; }
      else if (menschRig) { zu.rumpfNick = a.rumpfNick; zu.rumpfRoll = a.rumpfRoll; zu.rumpfGier = a.rumpfGier; }
      else { l.position.z = a.rumpfZ; l.position.y = a.rumpfY; l.rotation.x = a.rumpfNick; l.rotation.z = a.rumpfRoll; }
      zu.kopfNick = a.kopfNick; zu.kopfGier = a.kopfGier; zu.kopfRoll = a.kopfRoll;
    } else if (keiler) {
      // Kopf runter, Gewicht nach hinten, scharren: der Körper sagt es, bevor die Farbe es sagt.
      l.position.z = 0.3 * t;
      l.rotation.x = -0.16 * t;
      l.position.y = Math.abs(Math.sin(kp.zeit * 16)) * 0.035 * t;
    } else if (horn) {
      // Der Grathorn steigt: Vorderteil hoch, Kopf zurück — das Gegenteil des Keilers. Wer beide
      // kennt, liest am Kopf, wer gleich kommt (D170).
      l.rotation.x = 0.32 * t;
      l.position.y = 0.12 * t;
      l.position.z = 0.25 * t;
    } else if (wolf) {
      // Der Wolf duckt sich: tief, Gewicht auf den Hinterläufen, Kopf vor. Beim Nachbiss kein
      // Ducken — er kommt aus dem ersten Satz heraus, nur der Kopf zieht zurück.
      if (nachbiss) { l.position.z = -0.35 + 0.1 * t; l.rotation.x = 0.06 * t; }
      else {
        l.position.y = -0.1 * t;
        l.position.z = 0.22 * t;
        l.rotation.x = -0.1 * t;
        l.rotation.z = Math.sin(kp.zeit * 22) * 0.02 * t;
      }
    }
    if (profil && nachbiss && mitRig) {
      // Der Nachbiss kommt aus dem Satz (Leib wie D171); nur der Kopf zeigt ihn an, kleiner.
      const a = ansagePose(profil, 'vorlauf', kp.zeit, s, g.schlagLinie, profil.ketteAnteil, pu.ansage);
      zu.kopfNick = a.kopfNick; zu.kopfGier = a.kopfGier; zu.kopfRoll = a.kopfRoll;
    }
  } else if (kp.phase === 'aktiv') {
    if (keiler) {
      // Der Stoss: nach vorn werfen, Kopf hoch — die Hauer von unten nach oben.
      const u = Math.min(1, kp.zeit / s.aktiv);
      l.position.z = 0.3 - 1.2 * u;
      l.rotation.x = -0.16 + 0.3 * u;
    } else if (horn) {
      // Herunterkrachen: aus dem Steigen schräg nach vorn unten, Gehörn voran.
      const u = Math.min(1, kp.zeit / s.aktiv);
      l.rotation.x = 0.32 - 0.62 * u;
      l.position.y = 0.12 * (1 - u);
      l.position.z = 0.25 - 0.95 * u;
    } else if (wolf) {
      // Der Satz: flach nach vorn, Kopf hoch zum Zuschnappen. Der Nachbiss springt weiter.
      const u = Math.min(1, kp.zeit / s.aktiv);
      const von = nachbiss ? -0.25 : 0.22;
      l.position.z = von - (nachbiss ? 0.6 : 0.8) * u;
      l.position.y = (nachbiss ? 0.1 : 0.14) * Math.sin(u * Math.PI);
      l.rotation.x = (nachbiss ? 0.06 : -0.1) + 0.22 * u;
    }
    if (profil && !nachbiss) {
      // D458: Die Spannung entlädt sich im Aktiv. Tier mit Skelett: Was vom Zurücklehnen übrig ist, trägt weiter der
      // Rumpf über den Läufen; der Leib (mit den Läufen) macht nur den Satz selbst — Rumpf + Leib ergeben zusammen
      // den Weg von D169–D171, und die Läufe springen beim Wechsel Vorlauf → Aktiv nicht.
      const a = ansagePose(profil, 'aktiv', kp.zeit, s, g.schlagLinie, staerke, pu.ansage, undefined, ZEICHEN && vierRig ? GEGNERBILD.zeichen.seite : undefined);
      if (vierRig) {
        zu.rumpfX = a.rumpfX; zu.rumpfZ = a.rumpfZ; zu.rumpfY = a.rumpfY; zu.rumpfNick = a.rumpfNick; zu.rumpfRoll = a.rumpfRoll; zu.rumpfGier = a.rumpfGier;
        if (tier) { l.position.z -= a.rumpfZ; l.position.y -= a.rumpfY; l.rotation.x -= a.rumpfNick; }
      } else if (menschRig) { zu.rumpfNick = a.rumpfNick; zu.rumpfRoll = a.rumpfRoll; zu.rumpfGier = a.rumpfGier; }
      else if (!tier) { l.position.z = a.rumpfZ; l.position.y = a.rumpfY; l.rotation.x = a.rumpfNick; }
      if (mitRig) { zu.kopfNick = a.kopfNick; zu.kopfGier = a.kopfGier; zu.kopfRoll = a.kopfRoll; }
    }
  } else if (g.phase === 'erholung' && tier) {
    const u = Math.min(1, g.zeit / s.erholung);
    const r = 1 - (1 - u) * (1 - u);
    // Der Wolf zwischen den Bissen: bleibt vorn, der Kopf kommt zurück — kein Zurückweichen.
    const zurueck = wolf ? (g.folge.length > 0 ? -0.58 : nachbiss ? -0.85 : -0.6) : keiler ? -0.9 : -0.7;
    l.position.z = wolf && g.folge.length > 0 ? zurueck + 0.23 * r : zurueck * (1 - r);
    l.rotation.x = (keiler ? 0.14 : wolf ? 0.12 : -0.3) * (1 - r);
  } else if (g.phase === 'betaeubt') {
    // Taumeln (D169): Blau allein ging bei Tag unter. Jetzt schwankt der Körper sichtbar, und drei
    // Rauten kreisen über dem Kopf — das liest man auf jedem Untergrund und in jeder Stimmung.
    const t = g.zeit;
    // D957: Im Kampfbild sagen es Taumeln und die drei Rauten, kein leuchtendes Hemd.
    if (!stumm) m.emissive.copy(FARBE.taumeln).multiplyScalar(0.35);
    // D427: Nach einem Haltungsbruch schwingt das Taumeln mit der Wucht des brechenden Schlags aus
    // (`gewicht.ts` `reaktion().taumel`, Grad); ohne solchen Schlag (Parade, Wurf) 0,22 rad wie D169.
    const mitWucht = !!pu.reaktion && pu.reaktion.taumel > 0 && pu.reaktion.seit >= jetzt - t * 1000 - 300;
    if (fein) {
      // D458: Taumeln mit Gewicht — Pendel nach Körperhöhe, der Schwerpunkt wandert, der Kopf hängt und kommt nach.
      const tw = GEGNERBILD.taumel;
      const T = taumelPose(t, g.betaeubtFuer ?? g.werte.betaeubt, (mitWucht ? pu.reaktion!.taumel : tw.grundGrad) * GRAD, g.werte.hoehe, tw);
      if (vierRig) {
        zu.rumpfRoll = T.roll; zu.rumpfX = -T.seit; zu.rumpfY = T.sinken; zu.rumpfNick = T.nick * 0.5;
      } else if (menschRig) {
        // Halb aus den Füssen (der ganze Körper schwankt), halb aus der Wirbelsäule (der Oberkörper knickt nach).
        l.rotation.z = T.roll * 0.5; l.rotation.x = 0.1 + T.nick * 0.5;
        zu.rumpfRoll = T.roll * 0.5; zu.rumpfNick = 0.08 + T.nick * 0.5;
      } else {
        l.rotation.z = T.roll; l.rotation.x = (tier ? 0.1 : 0.18) + T.nick;
        l.position.y = (tier ? -0.06 : 0) + T.sinken; l.position.x = -T.seit * 0.5;
      }
      zu.kopfNick = T.kopfNick; zu.kopfRoll = T.kopfRoll;
    } else {
      const abkling = Math.max(0.35, 1 - t / Math.max(0.01, g.werte.betaeubt));
      const taumel = mitWucht ? pu.reaktion!.taumel * Math.PI / 180 : 0.22;
      l.rotation.z = Math.sin(t * 9) * taumel * abkling;
      l.rotation.x = tier ? 0.1 : 0.18;
      l.position.y = tier ? -0.06 : 0;
    }
    pu.kranz.visible = true;
    pu.kranz.rotation.y = uhr * 4;
    pu.kranz.position.y = g.werte.hoehe + 0.3 + Math.sin(uhr * 6) * 0.04;
  } else if (g.phase === 'gefallen' && gehtAb(g)) { // D426: verschont geht ab wie gereinigt
    // D417: gereinigt — kein Sturz. Es steht kurz, wendet sich ab und geht im Schritt davon. Nur die
    // Zeichnung bewegt sich; in der Kampfwelt bleibt es, wo es war (aus dem Kampf, `ausgang`).
    const warten = abgangWarten(pu, g, fein);
    if (fein) {
      // D458: Abwenden als Drehung, und es geht, wohin es schaut (anfangs im Bogen) — vorher sprang die Richtung
      // um 180° und es ging rückwärts los. Das gereinigte Tier schüttelt sich, solange es steht.
      if (pu.wende === null) pu.wende = g.blick;
      pu.weg.v = 0;
      if (g.zeit > warten && pu.abgang < ABGANG.weit) {
        const soll = g.blick + Math.PI;
        pu.wende = wendeSchritt(pu.wende, soll, GEGNERBILD.abgang.wendeGradJeS * GRAD, dt);
        const rest = Math.atan2(Math.sin(soll - pu.wende), Math.cos(soll - pu.wende));
        const schritt = ABGANG.tempo * dt * Math.max(0, Math.cos(rest));
        const [wx, wz] = vorwaerts(pu.wende);
        pu.weg.x += wx * schritt; pu.weg.z += wz * schritt; pu.abgang += schritt;
        pu.weg.v = dt > 0 ? schritt / dt : 0;
      }
      const px = g.x + pu.weg.x, pz = g.z + pu.weg.z;
      pu.gruppe.position.set(px, trittflaeche(feld).hoehe(px, pz), pz);
      pu.gruppe.rotation.y = pu.wende;
      if (g.ausgang === 'gereinigt') {
        const sch = schuettelPose(g.zeit, zielMasse(bauplan(pu.art)), GEGNERBILD.schuetteln);
        if (vierRig) { zu.kopfRoll = sch.kopfRoll; zu.rumpfRoll = sch.rumpfRoll; }
        else if (!menschRig) l.rotation.z = sch.rumpfRoll;
      }
      pu.gang?.(Math.min(1, pu.weg.v / 1.6));
    } else {
      if (g.zeit > warten) pu.abgang = Math.min(ABGANG.weit, pu.abgang + ABGANG.tempo * dt);
      const [fx, fz] = vorwaerts(g.blick);
      pu.gruppe.position.set(g.x - fx * pu.abgang, trittflaeche(feld).hoehe(g.x - fx * pu.abgang, g.z - fz * pu.abgang), g.z - fz * pu.abgang);
      if (g.zeit > warten) pu.gruppe.rotation.y = g.blick + Math.PI;
      pu.gang?.(g.zeit > warten && pu.abgang < ABGANG.weit ? 0.7 : 0);
    }
  } else if (g.phase === 'gefallen') {
    // D458: Tiere mit Skelett legt ihr `Death`-Clip selbst auf die Seite (gemessen: Rumpf-Querachse am Clipende
    // senkrecht) — das starre Kippen obendrauf drehte sie auf den Rücken. Mit der feinen Bewegung entfällt es dort;
    // der starre Leib (Keiler, Kapsel) kippt beschleunigt statt gleichmässig und federt einmal nach (`sturzVerlauf`).
    // D951: Der Mensch kippt nicht mehr mit — sein `Death` legt ihn schon waagerecht, das Kippen obendrauf steckte ihn
    // kopfüber in die Erde. Ihn legt unten `legeAufBoden` auf das Gelände.
    // D1369: Ohne eigenen `Death` (Wurzelkeiler) kippt der Leib auch mit Skelett wie bisher.
    if (!(vierRig && pu.rig?.aktion('Death')) && !pu.rig?.liegende) {
      const st = GEGNERBILD.sturz;
      const t = fein ? sturzVerlauf(g.zeit, st.dauer, st.prall, st.nach) : Math.min(1, g.zeit / 0.6);
      if (tier) {
        l.rotation.z = t * Math.PI / 2;
        l.position.y = -t * 0.1;
        l.position.x = t * 0.35;
      } else {
        l.rotation.x = t * Math.PI / 2;
        l.position.y = -t * 0.35;
      }
    }
  }
  // D795: Eigener Clip der Wachlinie — er trägt Ausholen, Haken und Sturz selbst; die Zusatzposen darüber entfallen.
  // Vom Leib bleibt nur der Satz, so weit, dass das Maul die Spielerin im Augenblick des Schadens erreicht.
  const rudel = WOLFWILD && g.werte.gegnerart === 'wolf' && !g.werte.wache;
  const wach = pu.wach = pu.rig ? wachBild(g, g.phase === 'gefallen' ? pu.weg.v : v, !!pu.gehalten, n => !!pu.rig!.aktion(n), rudel) : null;
  if (wach) {
    // Der Clip trägt das Ducken. Seitliches Gewicht und die Ansage links/rechts bleiben dem Rudel erhalten.
    if (rudel) zu.rumpfZ = zu.rumpfY = zu.rumpfNick = zu.kopfNick = 0;
    else leereZusatz(zu);
    l.position.set(0, 0, -fuehreSatz(pu.satz, g, Math.hypot(sp.x - g.x, sp.z - g.z), sp.werte.radius, dt)); l.rotation.set(0, 0, 0);
  } else if (rudel) {
    // Auch nach abgebrochenem Biss beginnt der nächste Satz am neuen Standort.
    pu.satz.weite = pu.satz.von = pu.satz.ziel = 0;
  }
  const zuck = wach ? zuckStaerke(g) : 0;
  if (zuck > 0) {
    const zs = pu.zuckSeite ?? 1;
    zu.kopfGier += zs * ZUCKEN.gier * GRAD * zuck; zu.kopfNick += ZUCKEN.nick * GRAD * zuck; zu.kopfRoll += zs * ZUCKEN.roll * GRAD * zuck;
    zu.rumpfGier += zs * ZUCKEN.leib * GRAD * zuck; zu.rumpfX -= zs * ZUCKEN.weg * zuck;
  }
  // D427: Antwort des Leibs auf den Treffer nach Impuls (Δv = J / m): kippt und gibt vom Angreifer weg nach,
  // schnell (ein Viertel der Dauer) und klingt aus. Auf die Pose der Phase addiert, im Raum der Gruppe.
  const re = pu.reaktion;
  if (re && g.phase !== 'gefallen') {
    const k = reaktionsVerlauf((jetzt - re.seit) / 1000 / re.dauer);
    const [lx, lz] = wegVomAngreifer(re.einschlag?.x ?? g.x - re.vonX, re.einschlag?.z ?? g.z - re.vonZ, g.blick);
    if (mitRig) {
      // D458: über die Laufzeit geführt — die Kippung ist ein Stoss in die Feder (einmal je Treffer; sie schwingt
      // aus, statt nach 0,22 s abzubrechen) und geht beim Menschen in die Wirbelsäule, beim Tier in den Rumpf über
      // stehenden Läufen. Der Versatz bleibt der von D427.
      if (re.seit !== pu.stossSeit) { pu.stossSeit = re.seit; pu.fein!.koerper.stossGrad(lx, lz, re.neigung); }
      if (k > 0) {
        if (vierRig) { zu.rumpfX += lx * re.versatz * k; zu.rumpfZ += lz * re.versatz * k; }
        else { l.position.x += lx * re.versatz * k; l.position.z += lz * re.versatz * k; }
      }
    } else if (k > 0) {
      const a = re.neigung * Math.PI / 180 * k;
      l.position.x += lx * re.versatz * k; l.position.z += lz * re.versatz * k;
      // Drehung um x hebt die Spitze nach +z, um z nach −x (kleine Winkel, Euler-Reihenfolge egal).
      l.rotation.x += a * lz; l.rotation.z -= a * lx;
    }
  }
  // D458: Der starre Leib (Wurzelkeiler — Gang im Shader, kein Skelett) liegt auf dem Hang: Bug und Heck auf ihrer
  // Höhe statt waagerecht auf der Höhe der Mitte (vorn in der Erde, hinten in der Luft). Benannt: Seine Läufe
  // stehen damit senkrecht zum Hang, nicht lotrecht — das kann nur ein Skelett.
  if (fein && !pu.rig && pu.gang) {
    const h = hangLage(hoeheAn, pu.gruppe.position.x, pu.gruppe.position.z, pu.gruppe.rotation.y,
      g.werte.halbLaenge ?? g.werte.radius, g.werte.radius, GEGNERBILD.vierbeiner, HANG);
    const glatt = Math.min(1, dt * 12), ha = pu.hang;
    ha.nick += (h.nick - ha.nick) * glatt; ha.roll += (h.roll - ha.roll) * glatt; ha.hub += (h.hub - ha.hub) * glatt;
    if (!(g.phase === 'gefallen' && !gehtAb(g))) { l.rotation.x += ha.nick; l.rotation.z += ha.roll; }
    l.position.y += ha.hub;
  }
  // Aufblitzen beim Treffer — 120 ms, über allem anderen.
  if (pu.rig?.stufe) m.emissive.multiplyScalar(IM_FELL.glut);
  if (jetzt - pu.blitz < 120 && pu.feuer !== pu.blitz) m.emissive.copy(FARBE.treffer).multiplyScalar(pu.rig?.stufe ? IM_FELL.blitz : KAMPFBILD && pu.rig?.waffe ? (m.emissiveMap ? TREFFERHELL.stoff : TREFFERHELL.glatt) : 0.9);
  if (pu.rig) {
    if (mitRig) spieleRigFein(pu, g, v, wegX, wegZ, jetzt, dt, hoeheAn, sp);
    else {
      if (pu.fein?.an) {
        // Schalter gerade umgelegt: Aktionen der feinen Laufzeit anhalten, Rumpf gerade stellen, Waffe zurück an die Hand.
        const F = pu.fein;
        F.an = false; pu.rig.mixer.stopAllAction(); F.aktiv.clear(); F.schluessel = ''; F.traegheit.ruhe(); F.koerper.ruhe();
        pu.rig.aktiv = null; haengeWaffeZurueck(pu.rig);
      }
      spieleRig(pu, g, v, jetzt, dt);
    }
    if (pu.rig.liegende && hoeheAn && g.phase === 'gefallen' && !gehtAb(g)) legeAufBoden(pu.rig.liegende, l, hoeheAn);
    // Während Ansage, Schlag und Zusammenbruch (auch unter dem Griff) bleibt die Stufe, wie sie ist.
    if (pu.rig.stufe) pu.rig.stufe(kamera.distanceTo(pu.gruppe.position), g.phase === 'vorlauf' || g.phase === 'aktiv' || g.phase === 'betaeubt', !geflechtGeloest(g));
    else if (pu.rig.befall) pu.rig.befall.visible = !geflechtGeloest(g);
    pu.rig.stoff?.schritt(dt, pu.gruppe.position, pu.gruppe.rotation.y + pu.leib.rotation.y);
    if (GELENKE_AN && pu.rig.waffe) stelleGelenke(pu.rig.mixer.getRoot() as THREE.Object3D, kamera);
  }
  // D1802: Nur Erlöste neigen sich mit dem Hang, denn nur sie bleiben liegen. Alle anderen fallen wie bisher.
  // Im tiefen Wasser treiben sie, statt am Grund zu verschwinden.
  if (MODELL[pu.art] && hoeheAn && g.phase === 'gefallen' && g.ausgang === 'erloest') {
    const knochen = (pu.koerper as unknown as THREE.SkinnedMesh).skeleton?.bones;
    legeTierAnHang(knochen ?? pu.koerper, l, (x, z) => Math.max(hoeheAn(x, z), feld.hoehe(x, z) + feld.wasserTiefe(x, z) - TREIBT_TIEF), sturzanteil(pu));
  }
}
const HANG = { hub: 0, nick: 0, roll: 0 };
/** So tief unter dem Wasserspiegel liegt die Auflage eines treibenden Tiers (m). Echte Kadaver ragen weniger heraus; hier ist es gut ein Drittel, damit man findet, was es trägt. */
const TREIBT_TIEF = 0.1;

/** D795: Der eigene Clip der Wachlinie — ausser sie zuckt im Stehen oder Gehen unter einem Treffer. */
const wachJetzt = (pu: Puppe, g: Kaempfer, jetzt: number): Wachbild | null => (g.phase === 'bereit' && jetzt - pu.blitz < 450 ? null : pu.wach ?? null);

/**
 * Clip nach Phase (D172), wie bei der Spielerin: Der Angriff wird nicht abgespielt, sondern seine
 * Zeit je Bild gesetzt — Vorlauf auf 0…Scheitel, Aktiv auf Scheitel…Durchzug, Erholung auf den Rest.
 * Die Regel ist die Wahrheit, der Clip folgt ihr. Der Nachbiss (Kette) beginnt halb im Ausholen:
 * Er hat nur 0,1 s Vorlauf und kommt aus der Bewegung.
 */
function spieleRig(pu: Puppe, g: Kaempfer, v: number, jetzt: number, dt: number): void {
  const r = pu.rig!, cfg = RIG[pu.art]!;
  const s = g.schlag;
  let ziel: THREE.AnimationAction | null = null, blende = 0.2, neu = false, zeit: number | null = null;
  const wach = wachJetzt(pu, g, jetzt);
  if (wach) {
    ziel = r.aktion(wach.clip)!; zeit = wach.zeit; blende = wach.schleife ? 0.2 : 0.1;
    ziel.setLoop(wach.schleife ? THREE.LoopRepeat : THREE.LoopOnce, wach.schleife ? Infinity : 1); ziel.clampWhenFinished = !wach.schleife;
    ziel.timeScale = wach.rate;
    if (g.schwung !== r.schwung) { r.schwung = g.schwung; neu = true; }
  } else if (g.phase === 'gefallen' && gehtAb(g)) {
    // D417: kein eigener Clip — stehen, dann der Gang der Welt (Walk), wie ein Tier, das nichts mehr will.
    const geht = g.zeit > ABGANG.warten && pu.abgang < ABGANG.weit;
    ziel = geht ? r.aktion('Walk') ?? r.aktion('Idle') : r.aktion('Idle');
    if (ziel && geht && ziel === r.aktion('Walk')) ziel.timeScale = ABGANG.tempo / 1.1;
  } else if (g.phase === 'gefallen') {
    ziel = r.aktion('Death') ?? r.aktion('Kampf_Taumeln'); blende = 0.12;
    if (ziel) { ziel.setLoop(THREE.LoopOnce, 1); ziel.clampWhenFinished = true; }
  } else if (g.phase === 'vorlauf' || g.phase === 'aktiv' || g.phase === 'erholung') {
    // Mensch (D174): der Clip der Linie, aus der er schlägt.
    const c = (g.schlagLinie && cfg.linien?.[g.schlagLinie]) || { clip: cfg.angriff, scheitel: cfg.scheitel, durchzug: cfg.durchzug };
    ziel = r.aktion(c.clip); blende = 0.1;
    if (ziel) {
      ziel.setLoop(THREE.LoopOnce, 1); ziel.clampWhenFinished = true;
      const d = ziel.getClip().duration;
      const start = s !== g.werte.schlag && !cfg.linien ? c.scheitel * 0.5 : 0;
      const kp = cfg.linien ? g : satzZeit(g.phase, g.zeit, s); // D787
      const u = kp.phase === 'vorlauf' ? start + (c.scheitel - start) * Math.min(1, kp.zeit / s.vorlauf)
        : kp.phase === 'aktiv' ? c.scheitel + (c.durchzug - c.scheitel) * Math.min(1, kp.zeit / s.aktiv)
        : c.durchzug + (d - c.durchzug) * Math.min(1, g.zeit / s.erholung);
      zeit = Math.min(u, d * 0.999);
      if (g.schwung !== r.schwung) { r.schwung = g.schwung; neu = true; }
    }
  } else if (g.phase === 'betaeubt') {
    ziel = r.aktion(`Idle_HitReact_${pu.seite}`) ?? r.aktion('Kampf_Taumeln');
    if (ziel) ziel.timeScale = 0.55;
  } else if (jetzt - pu.blitz < 450) {
    ziel = r.aktion(`Idle_HitReact_${pu.seite}`) ?? r.aktion('Kampf_Rueckstoss'); blende = 0.08;
    if (ziel && pu.blitz !== r.treffer) { r.treffer = pu.blitz; neu = true; ziel.setLoop(THREE.LoopOnce, 1); }
  } else {
    const stand = cfg.linien ? r.aktion(cfg.stand ?? 'Klinge_Stand') ?? r.aktion('Idle') : r.aktion('Idle');
    ziel = v < 0.15 ? stand : v < 2.6 ? r.aktion('Walk') : r.aktion('Gallop') ?? r.aktion('Walk');
    if (ziel && ziel === r.aktion('Walk')) ziel.timeScale = Math.max(0.6, Math.min(2, v / 1.1));
    if (ziel && ziel === r.aktion('Gallop')) ziel.timeScale = Math.max(0.7, Math.min(1.6, v / 4));
  }
  if (!ziel) return;
  // D457: Menschen wechseln hart und der Versatz klingt ab (Inertialisierung, `figur/inertial.ts`) statt zwei Clips
  // zu mitteln — dieselbe Laufzeit wie die Spielfigur. Tiere bleiben bei der Kreuzblende, bis D458 sie umstellt.
  const fein = !!cfg.linien && figurfeinAn();
  if (fein) r.traegheit ??= new PosenTraegheit(sammleKnochen(r.mixer.getRoot() as THREE.Object3D));
  else if (r.traegheit) r.traegheit = undefined;
  if (ziel !== r.aktiv || neu) {
    if (fein) {
      r.traegheit!.wechsel(Math.max(0.1, Math.min(0.3, blende * 1.25)));
      if (r.aktiv && r.aktiv !== ziel) r.aktiv.stop();
      ziel.reset().setEffectiveWeight(1).play();
    } else {
      ziel.reset().setEffectiveWeight(1).play();
      if (r.aktiv && r.aktiv !== ziel) r.aktiv.crossFadeTo(ziel, blende, false);
    }
    r.aktiv = ziel;
  }
  if (zeit !== null) { ziel.timeScale = 0; ziel.time = zeit; }
  r.loese?.();
  r.mixer.update(Math.min(dt, 0.1));
  if (fein) { r.traegheit!.nachMixer(Math.min(dt, 0.1)); r.traegheit!.ende(); }
  r.gleite?.();
}

const _wv = new THREE.Vector3();
/** D458: Menschen gehen mit den Grenzen der Spielfigur (`figurlaufzeit.json` `gang`) und der Hysterese der Tiere. */
const GANG_MENSCH = { rateMin: FIGUR.gang.rateMin, rateMax: FIGUR.gang.rateMax, hysterese: GEGNERBILD.vierbeiner.gang.hysterese };

/** D458: Wer aufgibt (D426), lässt die Waffe fallen — sie liegt dort am Boden, wo die Hand war. Nur Bild. */
function legeWaffeAb(pu: Puppe, hoeheAn: (x: number, z: number) => number): void {
  const w = pu.rig?.waffe, platz = pu.gruppe.parent;
  if (!w || w.liegt || !platz) return;
  platz.attach(w.obj);
  w.obj.getWorldPosition(_wv);
  // Flach hingelegt, die Richtung behält sie; knapp über dem Boden, damit sie nicht in der Fläche flimmert.
  w.obj.rotation.set(Math.PI / 2, 0, pu.gruppe.rotation.y);
  w.obj.position.y += hoeheAn(_wv.x, _wv.z) + 0.04 - _wv.y;
  w.liegt = true;
}

/** D458: Die Waffe zurück an die Hand (neue Runde auf dem Übungsplatz, Schalter aus). */
function haengeWaffeZurueck(rig: Rig): void {
  const w = rig.waffe;
  if (!w || !w.liegt) return;
  w.heim.add(w.obj);
  w.obj.position.copy(w.pos); w.obj.quaternion.copy(w.quat); w.obj.scale.copy(w.skal);
  w.liegt = false;
}

/**
 * D458: Clip nach Phase wie `spieleRig`, aber über die Laufzeit der Bewegung (`src/figur/`, Schalter `figurfein`):
 *
 * - **Übergänge** hart + abklingender Versatz (Inertialisierung, D457) statt Kreuzblende — jetzt auch für Tiere;
 * - **Gang ans Tempo:** Schritt/Galopp (Mensch: Gehen/Laufen) nach dem am Clip **gemessenen** Tempo
 *   (`tierGang`); vorher liefen alle Tiere mit `v / 1,1` und `v / 4`, gleich welches Tier;
 * - **Menschen** gehen kampfbereit mit den Beinen des Gangs und dem Oberkörper in der Hut ihrer Waffe (Ebenen);
 *   ihr Hieb folgt den Clipmarken von D456 (Folgeschlag steigt am Einstieg ein, die Erholung davor endet in der
 *   Kettenpose); in die gedeckte Linie geschlagen heben sie kurz die Deckung; getroffen spielen sie `HitRecieve`
 *   statt `Kampf_Rueckstoss` (der wirft die Figur zu Boden — gemessen: Becken nach 0,3 s auf 21 cm);
 * - **Aufgabe (D426):** `Koerper_Aufgabe` — im Zurückweichen nur der Oberkörper (Hände gehoben) über rückwärts
 *   gehenden Beinen, im Stand der ganze Clip (aufs Knie); die Waffe liegt am Boden. Verschont: aufstehen, abwenden, gehen;
 * - **Körper über den Clips** (`Koerperfein`): Drehkette Kopf → Schulter → Becken, Blick zur Spielfigur, Atem,
 *   Trefferfeder, Füsse am Boden — Tiere mit Rumpflage je Beinpaar — und der Zusatz dieses Bilds (Ansage, Taumeln,
 *   Schütteln) aus `zeichnePuppe`.
 *
 * Die Zeit im Angriffsclip setzt weiter die Regel (Vorlauf → Scheitel, Aktiv → Durchzug, Erholung → Rest).
 */
function spieleRigFein(pu: Puppe, g: Kaempfer, v: number, wegX: number, wegZ: number, jetzt: number, dt: number, hoeheAn: (x: number, z: number) => number, sp: Kaempfer): void {
  const r = pu.rig!, cfg = RIG[pu.art]!, F = pu.fein!, s = g.schlag, mensch = !!cfg.linien, ub = GEGNERBILD.uebergang;
  const dtK = Math.min(dt, 0.1);
  if (!F.an) {
    // Erstes Bild oder Schalter gerade eingeschaltet: was der alte Weg spielte, anhalten.
    F.an = true; r.mixer.stopAllAction(); r.aktiv = null; r.traegheit = undefined;
    F.aktiv.clear(); F.schluessel = ''; F.traegheit.ruhe(); F.koerper.ruhe();
  }
  let unten: THREE.AnimationAction | null = null, oben: THREE.AnimationAction | null = null;
  let dauer = ub.standard, neu = false, zeit: number | null = null, rate = 1, schluessel = '';
  let huefteZiel = 0;
  let straff = 0, steht = false, halten = true, fuesse = true, tempo = v, blick = true, gier = g.blick;
  const einmal = (a: THREE.AnimationAction | null, haelt = true) => { if (a) { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = haelt; } return a; };
  const schleife = (a: THREE.AnimationAction | null) => { if (a) { a.setLoop(THREE.LoopRepeat, Infinity); a.clampWhenFinished = false; } return a; };
  const standClip = mensch ? cfg.stand ?? 'Klinge_Stand' : 'Lauern';   // Tiere ohne diesen Clip stehen in `Idle`
  const aufgegeben = g.aufgegeben !== undefined && mensch;
  // Gang: Gangart und Rate aus dem gemessenen Tempo der Clips.
  const gehe = (tempoJetzt: number, rueckwaerts = false): THREE.AnimationAction | null => {
    const gw = GEGNERBILD.vierbeiner.gang;
    const tg = tierGang(tempoJetzt, F.schritt, rueckwaerts ? null : F.galopp, F.imGalopp, mensch ? GANG_MENSCH : gw);
    F.imGalopp = tg.galopp; F.gleiten = tg.gleiten;
    rate = rueckwaerts ? -tg.rate : tg.rate;
    halten = Math.abs(tg.gleiten) < 0.05;
    const name = tg.galopp ? (mensch ? 'Run' : 'Gallop') : 'Walk';
    schluessel = `gang:${name}`;
    return schleife(mensch ? F.teil(name)?.unter ?? r.aktion(name) : r.aktion(name));
  };

  const rueckzug = !mensch && g.phase === 'erholung' && !g.folge.length && g.jagd && v >= 0.15
      && g.jagd.vx * Math.sin(g.blick) + g.jagd.vz * Math.cos(g.blick) > 0;
  // Der Leib federt noch vom Satz zurück, die Läufe treten bereits rückwärts.
  const wach = rueckzug && !g.werte.wache ? null : wachJetzt(pu, g, jetzt);
  if (wach) {
    unten = wach.schleife ? schleife(r.aktion(wach.clip)) : einmal(r.aktion(wach.clip));
    zeit = wach.zeit; rate = wach.rate; schluessel = `wach:${wach.clip}`; F.gleiten = 0;
    const schlag = g.phase === 'vorlauf' || g.phase === 'aktiv' || g.phase === 'erholung', liegt = wach.clip === 'Zusammenbruch';
    dauer = schlag ? ub.angriff : wach.schleife ? ub.gang : ub.treffer;
    // Im Haken und im Zusammenbruch sieht er niemanden an; im Hinken auch nicht — er geht nur noch seine Runde.
    blick = schlag || (g.phase === 'bereit' && !g.hinkt);
    straff = g.phase === 'vorlauf' ? 0.5 : schlag || liegt ? 1 : 0;
    halten = wach.schleife || g.phase === 'vorlauf'; fuesse = !liegt; steht = g.phase === 'bereit' && v < 0.15;
    if (g.phase === 'gefallen') { gier = pu.wende ?? g.blick; tempo = pu.weg.v; steht = true; }
    if (g.schwung !== r.schwung) { r.schwung = g.schwung; neu = true; }
  } else if (g.phase === 'gefallen' && gehtAb(g)) {
    // Abgang (D417/D426): stehen (das Tier schüttelt sich, der Mensch hält die Hände oben), abwenden, gehen.
    const geht = pu.weg.v > 0.05;
    gier = pu.wende ?? g.blick; blick = false; tempo = pu.weg.v;
    if (geht) { unten = schleife(r.aktion('Walk')); rate = Math.max(0.3, pu.weg.v / F.schritt.tempo); schluessel = 'abgang'; dauer = ub.abgang; F.gleiten = 0; }
    else if (mensch && g.ausgang === 'verschont' && g.zeit <= abgangWarten(pu, g, true)) {
      unten = einmal(r.aktion('Koerper_Aufgabe')) ?? r.aktion('Idle'); oben = haendeHoch(F); schluessel = 'aufgabe'; dauer = ub.aufgabe;
    } else { unten = schleife(r.aktion('Idle')); schluessel = 'ruhe'; dauer = ub.abgang; steht = true; }
  } else if (g.phase === 'gefallen') {
    unten = einmal(r.aktion('Death') ?? r.aktion('Kampf_Taumeln') ?? r.aktion('Idle')); schluessel = 'tod'; dauer = ub.tod;
    fuesse = false; halten = false; straff = 1; blick = false;
  } else if (rueckzug) {
    // Nach einem Fehlbiss oder einer Wunde treten die Tiere schon in der Erholung zurück.
    unten = gehe(v, true); dauer = ub.gang;
  } else if (g.phase === 'vorlauf' || g.phase === 'aktiv' || g.phase === 'erholung') {
    // Mensch (D174): der Clip der Linie, aus der er schlägt.
    const c = (g.schlagLinie && cfg.linien?.[g.schlagLinie]) || { clip: cfg.angriff, scheitel: cfg.scheitel, durchzug: cfg.durchzug };
    // D1241: Aus der Spielkamera liest man die weite Fassung am Umriss (Ellbogen aussen, Gewicht hinten, Schritt in den Schlag).
    const weit = KAMPFBILD && 'weit' in c && c.weit ? r.aktion(c.weit) : null;
    unten = einmal(weit ?? r.aktion(c.clip)); schluessel = `hieb:${weit ? 'weit:' : ''}${c.clip}`; dauer = ub.angriff;
    if (unten) {
      const d = unten.getClip().duration, folge = s !== g.werte.schlag;
      if (mensch) {
        // Wie die Spielfigur (`figur/kette.ts`): Folgeschlag steigt am Einstieg ein; steht noch einer aus, endet die
        // Erholung in der Kettenpose (die Kette eines Gegners beginnt erst nach der ganzen Erholung — Regel).
        const km = KETTENMARKEN.get(c.clip), m = F.marke;
        m.scheitel = c.scheitel; m.durchzug = c.durchzug; m.dauer = d; m.einstieg = km?.einstieg; m.kettenpose = km?.kettenpose; m.kontakt = km?.kontakt;
        zeit = hiebClipzeit(g.phase, g.zeit, s, m, folge, g.folge.length > 0 ? 0.999 : KOMBO_AB, KAMPFBILD ? GEGNERBILD.kampfbild.spannen : 0);
      } else {
        const start = folge ? c.scheitel * 0.5 : 0;
        const kp = satzZeit(g.phase, g.zeit, s); // D787: hier stehen nur Tiere
        const u = kp.phase === 'vorlauf' ? start + (c.scheitel - start) * Math.min(1, kp.zeit / s.vorlauf)
          : kp.phase === 'aktiv' ? c.scheitel + (c.durchzug - c.scheitel) * Math.min(1, kp.zeit / s.aktiv)
          : c.durchzug + (d - c.durchzug) * Math.min(1, g.zeit / s.erholung);
        zeit = Math.min(u, d * 0.999);
      }
      if (g.schwung !== r.schwung) { r.schwung = g.schwung; neu = true; }
    }
    // Im Vorlauf dreht die Regel noch nach (`nachdrehen`) — der Körper folgt halb straff; im Schlag zeigt er genau hin.
    straff = g.phase === 'vorlauf' ? 0.5 : 1; halten = g.phase === 'vorlauf';
  } else if (g.phase === 'betaeubt') {
    unten = schleife(r.aktion(`Idle_HitReact_${pu.seite}`) ?? r.aktion('Kampf_Taumeln') ?? r.aktion('Idle')); rate = 0.55;
    schluessel = 'taumel'; dauer = ub.treffer; halten = false; blick = false;
  } else if (aufgegeben) {
    // D426: Er weicht zurück, die Spielerin im Blick (Regel) — Hände oben; steht er, geht er aufs Knie.
    legeWaffeAb(pu, hoeheAn);
    const auf = (KAMPFBILD && F.teil(ERGEBEN, true)) || F.teil('Koerper_Aufgabe', true);
    if (v >= 0.15 && auf) { unten = gehe(v, true); oben = auf.ober; schluessel = 'aufgabe+gang'; }
    else { unten = einmal(r.aktion('Koerper_Aufgabe')) ?? r.aktion('Idle'); oben = haendeHoch(F); schluessel = 'aufgabe'; steht = true; }
    dauer = ub.aufgabe;
  } else if (jetzt - pu.blitz < 450) {
    unten = einmal(r.aktion(`Idle_HitReact_${pu.seite}`) ?? r.aktion('HitRecieve') ?? r.aktion('Kampf_Rueckstoss') ?? r.aktion('Idle'), false);
    schluessel = 'treffer'; dauer = ub.treffer; halten = false;
    if (pu.blitz !== r.treffer) { r.treffer = pu.blitz; neu = true; }
  } else if (mensch && cfg.deckung && jetzt - pu.gedeckt < 380 && r.aktion(cfg.deckung)) {
    unten = einmal(r.aktion(cfg.deckung)); rate = 2; schluessel = 'deckung'; dauer = ub.deckung;
  } else if (v < 0.15) {
    unten = schleife(r.aktion(standClip) ?? r.aktion('Idle')); schluessel = 'stand'; steht = true; F.gleiten = 0;
  } else {
    const h = KAMPFBILD && mensch ? gangHuefte(g.blick, wegX, wegZ, GEGNERBILD.kampfbild.huefteGrad, F.rueck) : null;
    if (h) { F.rueck = h.rueck; huefteZiel = h.versatz; }
    const weicht = !mensch && g.jagd && wegX * Math.sin(g.blick) + wegZ * Math.cos(g.blick) > 0;
    unten = gehe(v, h?.rueck ?? weicht);
    // Kampfbereit im Gehen: Beine aus dem Gang, Oberkörper in der Hut der Waffe (Ebenen, D457).
    if (mensch) { oben = schleife(F.teil(standClip)?.ober ?? null); if (oben) schluessel += '+hut'; }
    dauer = ub.gang;
  }
  if (!aufgegeben && g.phase !== 'gefallen') haengeWaffeZurueck(r);
  if (!aufgegeben && !(g.phase === 'gefallen' && g.ausgang === 'verschont')) F.aufgabeSteht = false;
  if (!unten) return;

  if (schluessel !== F.schluessel || neu) {
    F.traegheit.wechsel(dauer);
    for (const a of F.aktiv) if (a !== unten && a !== oben) { a.stop(); F.aktiv.delete(a); }
    for (const a of [unten, oben]) {
      if (!a || (F.aktiv.has(a) && !neu)) continue;
      a.reset().setEffectiveWeight(1).play(); F.aktiv.add(a);
      // Die Hände sind schon oben: Stehen ↔ Zurückweichen hebt sie nicht neu.
      if (schluessel.startsWith('aufgabe') && F.aufgabeSteht && a.getClip().name.startsWith('Koerper_')) a.time = KAMPFBILD && F.schluessel === 'aufgabe+gang' ? 4 / 24 : a.getClip().duration * 0.999; // D957: aus dem Zurückweichen aufs Knie sinken
    }
    if (schluessel.startsWith('aufgabe')) F.aufgabeSteht = true;
    F.schluessel = schluessel;
  }
  unten.timeScale = rate;
  if (oben) oben.timeScale = 1;
  if (zeit !== null) { unten.timeScale = 0; unten.time = zeit; }
  r.aktiv = unten;
  r.loese?.();
  r.mixer.update(dtK);
  F.traegheit.nachMixer(dtK);
  if (F.sohle && schluessel === 'stand') F.sohle.liesSchritt();

  // ---- Körper über den Clips
  const e = F.eingabe;
  // D957: Die Hüfte geht mit, die Schultern drehen sie zurück: Der Oberkörper bleibt beim Gegenüber.
  F.huefte += (huefteZiel - F.huefte) * Math.min(1, dtK / GEGNERBILD.kampfbild.huefteZeit);
  if (KAMPFBILD && mensch) {
    const kb = GEGNERBILD.kampfbild, holt = g.phase === 'vorlauf' || g.phase === 'aktiv';
    if (holt && cfg.linien) {
      const c = (g.schlagLinie && cfg.linien[g.schlagLinie]) || cfg, { steht: st, los } = spannZeiten(s.vorlauf, c.scheitel, KETTENMARKEN.get('clip' in c ? c.clip : cfg.angriff)?.kontakt ?? c.scheitel, kb.spannen);
      const p = ansageProfil(bauplan(pu.art)), seite = seitenZeichen(g.schlagLinie);
      if (p) pu.zusatz.rumpfGier = seite * p.seiteRumpfGrad * kb.rumpfMal * GRAD * ausholWelle(g.phase, g.zeit, s, st, los);
    }
    const ziel = holt ? kb.holtTief : !aufgegeben && (schluessel === 'stand' || schluessel.endsWith('+hut') || g.phase === 'erholung') ? kb.standTief : 0;
    F.tief += (ziel - F.tief) * Math.min(1, dtK / kb.tiefZeit); e.tiefer = F.tief;
    gier += F.huefte; pu.zusatz.rumpfGier -= F.huefte;
  }
  e.gier = gier; e.tempo = tempo; e.rennen = g.werte.tempo ?? 4; e.straff = straff; e.steht = steht;
  e.hoeheAn = hoeheAn; e.fuesse = fuesse; e.halten = halten; e.weite = 1; e.zusatz = pu.zusatz;
  // Blick zur Spielfigur (Brusthöhe), solange er kämpft oder aufgibt; im Taumeln, im Tod und im Abgang nicht.
  if (blick && sp.phase !== 'gefallen') { pu.fokus.x = sp.x; pu.fokus.y = sp.y + sp.werte.hoehe * 0.8; pu.fokus.z = sp.z; e.fokus = pu.fokus; }
  else e.fokus = null;
  const lage = F.koerper.schritt(dtK, e);
  // Drehkette: Die Gruppe (mit Bogen und Kranz) zeigt, wohin die Regel zeigt; der Leib folgt mit der Hüfte nach.
  const l = pu.leib;
  l.rotation.y = lage.huefte - pu.gruppe.rotation.y;
  l.rotation.x += lage.nicken; l.rotation.z += lage.rollen;
  F.koerper.knochen(dtK, e);
  F.klingenprobe?.(g, unten.getClip().name, hoeheAn);
  // In der Hut tragen beide Stiefel. Beim Hieb nur den Leib am Standbein
  // ausrichten, damit der Hub des freien Fußes erhalten bleibt. Die Leibgruppe
  // beginnt in zeichnePuppe jedes Bild wieder bei null.
  if (F.sohle) {
    if (schluessel === 'stand') F.sohle.setze(hoeheAn);
    else if (schluessel.startsWith('hieb:')) l.position.y -= F.sohle.bodenabstand(hoeheAn);
  }
  F.traegheit.ende();
  if (!r.waffe?.liegt) r.gleite?.();
}
