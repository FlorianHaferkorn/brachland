import { ORTSPARAMETER } from './spiel/zielort.js';
import { StrictMode, useCallback, useEffect, useMemo, useReducer, useRef, useState, useSyncExternalStore } from 'react';
import { createRoot } from 'react-dom/client';
import * as THREE from 'three';
import { entpackeWelt, type Weltdaten } from './world/osm.js';
import { holeWeltdaten } from './world/weltladen.js';
import type { Fernland } from './world/fernland.js';
import { FERNRING_AN, MILBINGERFERN_AN } from './world/echt.js';
import { RegionsSzene, TAGESZEITEN, QUALITAET_STANDARD,
         type Messwerte, type Qualitaet, type Naehe } from './scenes/RegionsSzene.js';
import { WEITE_WEIT } from './scenes/sichtweiten.js';
import { Witterung } from './ui/Witterung.js';
import { Ausdaueranzeige } from './ui/Ausdaueranzeige.js';
import { Kampfanzeige, type KampfStand } from './ui/Kampfanzeige.js';
import { Stockanzeige } from './ui/Stockanzeige.js';
import { abgeschaltet } from './scenes/abschalter.js';
import type { Stoecke } from './spieler/steuerung.js';
import { neueAusdauer, type Ausdauer } from './spieler/ausdauer.js';
import type { Vorkommen } from './world/vorkommen.js';
import { KREATUREN, REGENTEN, GEGENSTAENDE, FRAGMENTE, ORTE, AUFTRAEGE, STREUNENDE, REGIONEN, WANDERFIGUREN,
         REVIERWELT, REVIERREGELN, FIGURENLINIEN, baueKaempfer, baueRegent, regentOrt, nachMetern, regionsMasse, ausKaempferId } from './data/inhalte.js';
import { NARBE, type Ort } from './data/schema.js';
import { stationVon } from './spiel/wanderfiguren.js';
import { ladungNachRast, unberuehrtAnteilVon, vermerkeBegegnung, werteRastAus, type Begegnung } from './spiel/reviere.js';
import { Ortsfenster } from './ui/Ortsfenster.js';
import { Stube } from './ui/Stube.js';
import { beiGeber, type Taten } from './spiel/auftraege.js';
import { entscheideLinien, gesperrteAuftraege } from './spiel/figurenlinien.js';
import { HEFT_PROBE, heftProbe } from './spiel/heftprobe.js';
import { fehlende, heile, heillage, wildZustand } from './spiel/heilung.js';
import { Menue } from './ui/Menue.js';
import { besteReittier, REITPROBE, type Reitkandidat } from './spiel/reiten.js';
import { gleiterFrei as gleiterOffen, GLEIT_VERHAELTNIS } from './spieler/gleiten.js';
import { BEWEGUNG } from './spieler/tempo.js';
import { koerperFolge } from './spieler/bewegung.js';
import { reitsitz } from './world/kreaturgestalt.js';
import { erfahrungAusSieg, gutschrift, mutationBei } from './spiel/fortschritt.js';
import { beute } from './spiel/gegenstaende.js';
import { baueKreaturGeometrie, saatAusId } from './world/kreaturgestalt.js';
import { Kampfbildschirm, type KampfEnde } from './ui/BattleScreen.js';
import type { KaempferBild } from './ui/Kampfbuehne.js';
import { kpVorPhase, type Kaempfer, type Team } from './engine/battle.js';
import { HeldEditor } from './ui/HeldEditor.js';
import { GALERIE, galerieAuto } from './kampf/Kampfplatz.js';
import { angebot, bezahlbar, bezahle, KEINE_STUFEN } from './spiel/schmiede.js';
import type { GegnerArt } from './kampf/Kampfplatz.js';
import { KREATUR_DER_ART, type Kampfbericht } from './kampf/kampfende.js';
import { folgenDerBegegnung, teileBeute, SCHMIEDE_WAEHRUNG } from './spiel/begegnungen.js';
import { markenFassung, markenLadung } from './spiel/marke.js';
import { setzeHeldWahl, STANDARD_HELD } from './spieler/held.js';
import { ladeStand, speichereStand, LEERER_STAND, letzteMeldungen,
         type Spielstand, type TeamEintrag } from './spiel/spielstand.js';
import { MELDUNG_KONTEXT, MELDUNG_KONTEXT_ZURUECK, START as PHASE_START, naechste as naechstePhase, pausenTaste,
  pausenbildschirmOffen, fortsetzbar, simulationLaeuft, sollSichern, tageszeitName, tageszeitWeiter } from './spiel/spielphase.js';
import { Menuewelt } from './ui/Menuewelt.js';
import { Titel, Schluss } from './ui/Titel.js';
import { titelBeimStart, TITEL_MERKER } from './spiel/spielphase.js';
import { benutzeAnzeigen, type Anzeigen } from './spiel/anzeigen.js';
import { einstellungen } from './spiel/einstellungen.js';
import { aktionenVon } from './spieler/eingabe.js';
import { benutzeBildrate } from './spiel/bildrate.js';
import { AKTIVE_REGION, adresseFuer, ankunft, inRegion, nachbarAn, type Seite } from './spiel/region.js';

/**
 * Startkreatur.
 *
 * Das Grathorn ist das Wappentier der Region und die einzige Linie mit drei Stufen,
 * die von Anfang an im Œntal steht — es ist damit die Kreatur, an der ein Spieler
 * das Aufstufen zuerst sieht. Sobald es eine Anfangsszene gibt, wird das eine
 * Entscheidung des Spielers; bis dahin ist es gesetzt.
 */
const START_KREATUR = 'grathorn';
const TEAM_MAX = 6;
/**
 * Geladene Region (ADR-0014): eine Karte je Region, gewählt über `?region=`, ohne Angabe das Œntal.
 * Eine unbekannte Id lädt nichts — `App` meldet sie, statt still das Œntal zu zeigen.
 */
const REGION = REGIONEN.get(AKTIVE_REGION);
const REGENT_ID = REGION?.regent ?? '';
/** Was in dieser Region streift, liegt und wohnt. Alles andere steht in fremden Metern. */
const HIESIGE_KREATUREN = STREUNENDE.filter(k => REGION?.kreaturen.includes(k.id));
const HIESIGE_FRAGMENTE = inRegion(FRAGMENTE.values(), AKTIVE_REGION);
const HIESIGE_ORTE = inRegion(ORTE.values(), AKTIVE_REGION);
const HIESIGE_AUFTRAEGE = inRegion(AUFTRAEGE, AKTIVE_REGION);
const HIESIGE_WANDERFIGUREN = inRegion(WANDERFIGUREN, AKTIVE_REGION);
const HIESIGE_LINIEN = inRegion(FIGURENLINIEN, AKTIVE_REGION);
/**
 * Kampf Stufe 1 (ADR-0007): `?kampf=1` stellt zwei Übungsgegner vor den
 * Startpunkt. Hinter einem Schalter, bis Fassade und Gegnerbestand stehen.
 */
const KAMPF_PARAM = new URLSearchParams(location.search).get('kampf');
/**
 * Stufe 2 (D169–D171): `?kampf=1` stellt einen Keiler und einen Grathorn auf — zwei Baupläne,
 * zwei Telegrafe. `?kampf=keiler|grathorn|wolf|kapsel` stellt zwei derselben Art auf,
 * `?kampf=wolf,keiler` zwei verschiedene.
 */
const KAMPF_ARTEN = ['keiler', 'grathorn', 'wolf', 'fuchs', 'gams', 'wegelagerer', 'speermann', 'axtmann', 'kapsel'] as const;
type KampfArt = typeof KAMPF_ARTEN[number];
const KAMPF_LISTE = (KAMPF_PARAM ?? '').split(',').filter((a): a is KampfArt => (KAMPF_ARTEN as readonly string[]).includes(a));
// `?kampf=rudel` (D172): drei Wölfe — sie stellen die Spielerin von mehreren Seiten.
const RUDEL = KAMPF_PARAM === 'rudel';
const KAMPFPLATZ = KAMPF_PARAM === '1' || RUDEL || KAMPF_LISTE.length > 0;
const KAMPF_AUFSTELLUNG: readonly KampfArt[] = RUDEL ? ['wolf', 'wolf', 'wolf']
  : KAMPF_LISTE.length === 1 ? [KAMPF_LISTE[0], KAMPF_LISTE[0]]
  : KAMPF_LISTE.length > 1 ? KAMPF_LISTE.slice(0, 3) : ['keiler', 'grathorn'];

/**
 * Absetzpunkt aus der Adresse: `?absetzen=x,z` in Weltmetern.
 *
 * Kein Cheat, sondern ein **Messwerkzeug**. Die Region ist 4 km breit, und in
 * SwiftShader läuft die Szene mit 2–5 Bildern je Sekunde: 23 s Rennen im
 * Messlauf ergaben 250 m. Alles, was nicht in der Startumgebung liegt — der
 * Kartenrand, die Siedlung, der Regentenort —, war damit nicht anschaubar, und
 * das ist die Ursache dafür, dass Fehler an diesen Stellen erst im Bild auf dem
 * Gerät auffielen. Drei Zeilen hier ersetzen jede Sonderbaustelle daneben.
 *
 * Ungültige Eingaben ergeben `null`, also den normalen Spielstand.
 */
const ABSETZEN: { ort: [number, number]; blick: number } | null = (() => {
  const roh = ORTSPARAMETER.get('absetzen');
  if (!roh) return null;
  const [x, z, grad] = roh.split(',').map(Number);
  if (!Number.isFinite(x) || !Number.isFinite(z)) return null;
  return { ort: [x, z], blick: Number.isFinite(grad) ? (grad * Math.PI) / 180 : 0 };
})();

/** Mutation eines wilden Vorkommens — folgt aus seiner Stufe und der Länge der Linie. */
function mutationVon(v: Vorkommen): number {
  const k = KREATUREN.get(v.kreatur);
  return k ? mutationBei(v.stufe, k.stufen.length) : 0;
}

/**
 * Adressen der Messwerkzeuge (Bildtor, Kampfblick …): dort startet das Spiel ohne Editor mit der
 * Vorgabefigur. `?held=editor` erzwingt den Editor (D175).
 */
/**
 * `?regent=1|2` (D245): Der Regent steht beim Stellen kurz vor dieser Phase — der erste Treffer
 * zeigt den Wechsel. Messwerkzeug wie `absetzen`; ohne Angabe beginnt er mit vollen KP.
 */
const REGENT_PHASE = Number(new URLSearchParams(location.search).get('regent')) || 0;
const MESSADRESSE = ['absetzen', 'kampf', 'stimmung', 'kamera', 'zeit', 'ansicht', 'regent'].some(k => ORTSPARAMETER.has(k));
/** `?waffenstufe=3`: beide Waffen auf dieser Stufe (Messlauf, D178). */
const WAFFENSTUFE_PROBE = (() => { const w = new URLSearchParams(location.search).get('waffenstufe'); return w === null ? undefined : { klinge: Number(w), axt: Number(w), speer: Number(w) }; })();
/** Länge eines Spieltags in Sekunden (D178): 24 Minuten, ein Abend dauert damit gut 5. */
const TAG_SEKUNDEN = 24 * 60;
/**
 * Ist am Lager jemand? Bis D177 stand ein Sieg in `besiegt` und galt für immer; seit D178 zählt die
 * Zeit in `lagerSieg`. Ein alter Eintrag in `besiegt` ohne Zeit gilt als lange her.
 */
/** Nacht im Sinn der Wegelager (D179): nach dem Abendrot bis zur Dämmerung. */
function istNacht(t: number): boolean { return t >= 0.86 || t < 0.2; }
function lagerOffen(st: Spielstand, id: string): boolean {
  const t = st.lagerSieg?.[id];
  return t === undefined || Date.now() - t > LAGER_RUHE_MS;
}
/** `?lager=1`: Wegelager auch bei Messadressen (Probe, D175). */
const LAGER_PROBE = new URLSearchParams(location.search).has('lager');
/** D181: Messadresse `?zuflucht=<ort>` — gilt als letzte Zuflucht, damit das Aufwachen prüfbar ist. */
const ZUFLUCHT_PROBE = LAGER_PROBE ? new URLSearchParams(location.search).get('zuflucht') : null;
const HELD_EDITOR = new URLSearchParams(location.search).get('held') === 'editor';
/**
 * `?pause=<s>` (D571): öffnet den Pausenbildschirm `s` Sekunden nach dem Laden (`?pause=1` eine Sekunde) —
 * zum Ansehen am M1 ohne Esc. Die Verzögerung ist nötig: Öffnet die Pause, bevor die Welt ein Bild
 * gezeichnet hat, steht dahinter ein schwarzes Bild (die Bildschleife steht ja). Messadressen pausieren
 * sonst nie von selbst (Tab, Fokus), siehe `App`.
 */
const PAUSE_PROBE = (() => { const s = Number(new URLSearchParams(location.search).get('pause')); return Number.isFinite(s) && s > 0 ? s : 0; })();

/** Wegelager in der Welt (D175): an einem Ort festgemacht, Versatz in Metern (x, z). */
/** Nach so langer Spielzeit (echte Minuten) sitzt am geschlagenen Lager wieder jemand (D178). */
const LAGER_RUHE_MS = 40 * 60 * 1000;
const WEGELAGER: {
  id: string; name: string; bei: string; versatz: [number, number]; aufstellung: readonly GegnerArt[]; meldung: string;
  /** Beute beim Sieg (D176): Gegenstand → Anzahl, landet im Beutel. */
  beute: Record<string, number>;
  /** Stärke des Lagers für die Erfahrung (D177), wie die Stufe eines Wildvorkommens. */
  stufe: number;
}[] = [
  { id: 'lager-bruchweg', name: 'Klinge am Bruchweg', bei: 'steinbruch-wart', versatz: [55, 40], aufstellung: ['wegelagerer', 'wolf'],
    meldung: 'Ein Mann mit Klinge tritt auf den Weg. Sein Hund knurrt.', beute: { kraeutersud: 1, harzverband: 1 }, stufe: 8 },
  { id: 'lager-hofgraben', name: 'Die Frau hinter der Hecke', bei: 'hof-tremmel', versatz: [-60, 35], aufstellung: ['speermann', 'fuchs'],
    meldung: 'Hinter der Hecke steht eine mit einem Speer. Sie hat auf jemanden wie dich gewartet.', beute: { koeder: 2, netzschlinge: 1 }, stufe: 10 },
  { id: 'lager-almsteig', name: 'Zwei am Almsteig', bei: 'almhuette', versatz: [45, -50], aufstellung: ['wegelagerer', 'axtmann', 'wolf'],
    meldung: 'Eine Klinge, eine Axt am Steig, und ein Wolf dazwischen. Das ist kein Zufall.', beute: { kraeutersud: 2, herzfunke: 1 }, stufe: 16 },
];

/** Nur die Anzeige abgleichen, wenn der Renderer neue Zählwerte meldet. */
function neueMessquelle() {
  let letzter: Messwerte | null = null;
  const hoerer = new Set<() => void>();
  return {
    lies: () => letzter,
    melde: (m: Messwerte) => { letzter = m; for (const h of hoerer) h(); },
    abonniere: (h: () => void) => { hoerer.add(h); return () => { hoerer.delete(h); }; },
  };
}

function Messanzeige({ quelle, umschalten }: { quelle: ReturnType<typeof neueMessquelle>; umschalten: () => void }) {
  const messung = useSyncExternalStore(quelle.abonniere, quelle.lies);
  if (!messung) return null;
  return <div onClick={umschalten} style={{
    position: 'fixed', top: 'env(safe-area-inset-top, 8px)', right: 8, zIndex: 10,
    fontFamily: 'ui-monospace, monospace', fontSize: 11, lineHeight: 1.5,
    color: messung.bps < 30 ? '#d98b6b' : '#5c8f76', textAlign: 'right',
    background: '#0d121099', padding: '4px 7px', borderRadius: 6,
  }}>
    {messung.bps.toFixed(0)} B/s<br />
    {Math.round(messung.dreiecke).toLocaleString('de')} Dreiecke<br />
    {messung.aufrufe} Aufrufe<br />
    {messung.objekte.toLocaleString('de')} Objekte<br />
    {messung.ladezeit === null ? 'lädt …' : `Ladezeit ${messung.ladezeit.toFixed(1)} s`}
    {/* Was fehlt, muss im Bildschirmfoto stehen: Safari zeigt nur den
        Hostnamen, nicht die Abfrage — eine Messung ohne die Angabe,
        was abgeschaltet war, ist keine Messung. */}
    {abgeschaltet().length > 0 && (
      <><br /><span style={{ color: '#d98b6b' }}>ohne {abgeschaltet().join(' ')}</span></>
    )}
  </div>;
}

function App() {
  const [welt, setWelt] = useState<Weltdaten | null>(null);
  /** Kulisse jenseits der Region. `null` heisst „nicht da" und ist kein Fehler. */
  const [fernland, setFernland] = useState<Fernland | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);
  /**
   * Tageszeit, per Adresse setzbar: `?zeit=0.52`.
   *
   * Dieselbe Begründung wie beim Absetzpunkt (D86) und beim Abschalter: Wer
   * vier Stimmungen nebeneinander beurteilen will, braucht sie reproduzierbar
   * und in derselben Sekunde — ein Regler, den man von Hand schiebt, gibt vier
   * Bilder aus vier verschiedenen Zuständen. Ungültige Werte fallen still auf
   * den Standard zurück; ein Tippfehler soll die Szene nicht anhalten.
   */
  const [tageszeit, setTageszeit] = useState(() => {
    const roh = Number(ORTSPARAMETER.get('zeit'));
    return Number.isFinite(roh) && roh >= 0 && roh < 1 ? roh : 0.26;
  });
  /**
   * Tageslauf (D178): Die Zeit läuft von selbst — ein Tag dauert `TAG_SEKUNDEN`. Bei Messadressen
   * steht sie (reproduzierbare Bilder), der Knopf neben dem Regler hält sie an.
   * Weitergezählt wird alle 2 s, nicht je Bild: Die Stimmung ändert sich in 2 s um 0,17 % — das
   * sieht niemand, aber ein Rerender je Bild der ganzen App wäre teuer.
   */
  const [tageslauf, setTageslauf] = useState(!MESSADRESSE);
  /**
   * Spielphase (D571, `spiel/spielphase.ts`): **eine** Stelle entscheidet, ob die Welt läuft. Pause
   * (Esc/Start, Tab, Fokus, Gamepad, Kontext) und jedes Menü halten sie an — echte Pause, A-29 (1).
   */
  const [phase, meldePhase] = useReducer(naechstePhase, PHASE_START);
  const weltLaeuft = simulationLaeuft(phase);
  /** D573: jede Anzeige im Spiel einzeln abschaltbar (System → Anzeigen, `spiel/anzeigen.ts`). */
  const anzeigenEingestellt = benutzeAnzeigen();
  /** D573: Welt hinter dem Menü weiter zeichnen (Menükamera, Spielzeit steht) — Rückfall `?menuewelt=0`. */
  const menuewelt = useSyncExternalStore(
    fn => einstellungen().abonniere('menuewelt', fn), () => einstellungen().wert('menuewelt') !== false);
  const weltLaeuftRef = useRef(weltLaeuft); weltLaeuftRef.current = weltLaeuft;
  useEffect(() => {
    if (!tageslauf) return;
    // D571: In Pause und Menü zählt der Tag nicht weiter (`tageszeitWeiter`).
    const id = setInterval(() => setTageszeit(t => tageszeitWeiter(t, 2, TAG_SEKUNDEN, weltLaeuftRef.current)), 2000);
    return () => clearInterval(id);
  }, [tageslauf]);
  const [messquelle] = useState(neueMessquelle);
  // `?weite=1|1.6|2` (D247): Sichtweite für den Vergleich am M1 vorwählen, ohne das Messmenü.
  const [qualitaet, setQualitaet] = useState<Qualitaet>(() => {
    const w = Number(new URLSearchParams(location.search).get('weite'));
    return w > 0 ? { ...QUALITAET_STANDARD, weite: w } : QUALITAET_STANDARD;
  });
  const [schalterOffen, setSchalterOffen] = useState(false);
  // Läuft immer — auch im Kampf, wenn die Szene steht. Der Vergleich beider Zahlen
  // sagt, ob die Grenze in der Szene liegt oder im Gerät.
  const seite = benutzeBildrate();

  const [stand, setStand] = useState<Spielstand | null>(null);
  const [team, setTeam] = useState<Kaempfer[]>([]);
  const [begegnung, setBegegnung] = useState<{ v: Vorkommen; gegner: Kaempfer } | null>(null);
  const [regentKampf, setRegentKampf] = useState<Kaempfer | null>(null);
  const [regentNah, setRegentNah] = useState(false);
  /** ID des Ortes, an dem man gerade steht — Zuflucht oder Bewohner. */
  const [ortNah, setOrtNah] = useState<string | null>(null);
  /** Offenes Ortsfenster. Getrennt von `ortNah`: Nähe ist kein Grund, etwas aufzumachen. */
  // `?stube=<ortId>` öffnet das Ortsfenster samt Raum gleich beim Start (D242) — zum Ansehen.
  const [ortOffen, setOrtOffen] = useState<string | null>(() => new URLSearchParams(location.search).get('stube'));
  /** Sitzt der Spieler auf? Nicht im Spielstand — beim Laden steht man wieder am Boden. */
  // Die Regenten haben bislang ausschließlich ein Rundenmodell. Ihre Vorbereitung
  // öffnet man am Regentenort. Im Revier gilt der Echtzeitkampf mit der Marke.
  const [regentenvorbereitung, setRegentenvorbereitung] = useState(false);
  const [imSattel, setImSattel] = useState(false);
  /** Menü offen? Nicht im Spielstand — ein Spiel startet nie im Menü. */
  // D572: `?heft=probe` öffnet das Menü gleich (Bildprüfung des Hefts, Beispieleinträge aus `spiel/heftprobe.ts`).
  const [menueOffen, setMenueOffen] = useState(HEFT_PROBE);
  /** D592 (A-62 (6)): Titel nach „Zum Titel“ (Merker) oder `?titel=1`; Schlussbild nach „Beenden“. */
  const [titelOffen, setTitelOffen] = useState(() => titelBeimStart(location.search, (() => { try { return sessionStorage; } catch { return null; } })()));
  const [schluss, setSchluss] = useState<null | { gesichert: boolean }>(null);
  /** Charakter-Editor aus dem Menü heraus geöffnet (D175). */
  const [editorOffen, setEditorOffen] = useState(false);
  const [fragment, setFragment] = useState<string | null>(null);
  const [hinweis, setHinweis] = useState<string | null>(null);
  const spielerRef = useRef<THREE.Object3D>(null);
  const naehe = useRef<Naehe>({ abstand: Infinity, winkel: 0, kreatur: '' });
  // Ausdauer liegt hier und nicht in der Szene, weil beide sie brauchen: die Szene
  // zum Zehren, der Balken zum Anzeigen. Nicht im Spielstand — sie ist nach jeder
  // Pause wieder voll und wäre gespeichert nur eine Zahl, die immer 100 ist.
  const ausdauer = useRef<Ausdauer>(neueAusdauer());
  /** Was gerade unter den Daumen liegt. Nur die Anzeige liest das. */
  const stoecke = useRef<Stoecke>({ links: null, rechts: null });
  /** Stand des Echtzeitkampfs für die Anzeige. Nur mit `?kampf=1` belegt. */
  const kampfStand = useRef<KampfStand | null>(null);
  /** Erfahrung je Teamplatz. Parallel zum Team, weil `Kaempfer` sie nicht kennt. */
  const erfahrungRef = useRef<number[]>([]);

  useEffect(() => {
    // Nicht `fetch`: `holeWeltdaten` legt die Datei selbst in die Cache-API und
    // holt sie beim zweiten Mal von dort. Der Service-Worker-Precache trägt die
    // Weltdaten seit D82 nicht mehr — sie gingen sonst beim ersten Besuch
    // zweimal über die Leitung (G-92), und eine Laufzeitregel greift hier nicht,
    // weil diese Zeile läuft, bevor ein Service Worker die Seite kontrolliert.
    if (!REGION) return;
    holeWeltdaten(`/world/${REGION.id}.json`)
      .then(d => setWelt(entpackeWelt((d as { welt: unknown }).welt as never)))
      .catch(e => setFehler(String(e)));
  }, []);

  // Die Kulisse jenseits der Region. Eigener Ladevorgang und **ohne** `catch` in
  // den Fehlerzustand: 39 KB Bergrelief sind schön, aber kein Spielinhalt. Fehlt
  // die Datei, sieht der Rand aus wie vor D85, statt dass das Spiel nicht startet.
  useEffect(() => {
    if (!REGION) return;
    const grund = holeWeltdaten(`/world/${REGION.id}-fern.json`) as Promise<Fernland>;
    // D351: Ring je Region, wo es eine Datei gibt; sonst D345-Südausschnitt im Œntal.
    const detailDatei = FERNRING_AN ? `/world/${REGION.id}-fern-ring.json`
      : MILBINGERFERN_AN && REGION.id === 'oental' ? '/world/oental-fern-sued.json' : null;
    const sued = detailDatei
      ? (holeWeltdaten(detailDatei) as Promise<Fernland>).catch(() => undefined)
      : undefined;
    Promise.all([grund, sued])
      .then(([daten, detail]) => setFernland(detail ? { ...daten, detail } : daten))
      .catch(() => setFernland(null));
  }, []);

  /**
   * Rückmeldung an der Regionsgrenze.
   *
   * Der Aufruf kommt aus der Bildschleife, also bis zu 60-mal je Sekunde, solange
   * man gegen die Kante drückt. Ein `setHinweis` je Bild wäre ein Rerender je Bild.
   * Entprellt wird nicht über ein festes Intervall, sondern über die **Lücke**:
   * Liegt der letzte Anstoss mehr als zwei Sekunden zurück, ist man zwischendurch
   * weggewesen — nur das ist eine neue Ankunft am Rand und nur das meldet.
   */
  const randZuletzt = useRef(0);
  /** Nachbarregion hinter der Kante, an der man gerade steht (ADR-0014) — dann zeigt der Hinweis einen Weg. */
  const [uebergang, setUebergang] = useState<{ nach: string; text: string } | null>(null);
  const meldeRand = useCallback((seite: Seite | null) => {
    const jetzt = performance.now();
    const neuAngekommen = jetzt - randZuletzt.current > 2000;
    randZuletzt.current = jetzt;
    if (!neuAngekommen || !REGION) return;
    const nach = nachbarAn(REGION, seite);
    const text = nach
      ? `Hier endet das ${REGION.name}. Dahinter liegt das ${REGIONEN.get(nach)?.name ?? nach}.`
      : `Hier endet das ${REGION.name}. Weiter kommt ihr nicht.`;
    setUebergang(nach ? { nach, text } : null);
    setHinweis(text);
  }, []);
  /**
   * Hinüber in die Nachbarregion: neu laden mit `?region=`. Der Spielstand ist schon gesichert — jede
   * Änderung geht sofort in `speichereStand` —, und eine Region ist eine Karte, kein Streaming (ADR-0014).
   */
  const geheHinueber = useCallback((nach: string) => {
    location.search = adresseFuer(nach, location.search);
  }, []);

  // Spielstand laden, sonst neu anfangen. Das frühere Regententeam gehört zum Spielstand.
  useEffect(() => {
    let abgebrochen = false;
    ladeStand().then(geladen => {
      if (abgebrochen) return;
      // D415: Migriert, Rückfall auf die Rast, Sicherung aufbewahrt, Speicher gesperrt — nie mehr still.
      if (letzteMeldungen.length) setHinweis(letzteMeldungen[0]);
      const s = geladen ?? LEERER_STAND;
      setStand(s);
      // D175: Figur aus dem Stand; bei Messadressen die Vorgabe, damit kein Editor den Lauf anhält.
      if (s.held) setzeHeldWahl(s.held);
      else if (MESSADRESSE) setzeHeldWahl(STANDARD_HELD);
      erfahrungRef.current = s.team.map(e => e.erfahrung ?? 0);
      setTeam(s.team.map(e => {
        const k = baueKaempfer(e.kreatur, e.stufe, e.zustand ?? 'rein');
        if (Number.isFinite(e.kp)) k.kp = Math.max(0, Math.min(e.kp, k.maxKp));
        return k;
      }));
    });
    return () => { abgebrochen = true; };
  }, []);

  /**
   * Aussehen je Kämpfer-ID für die Kampfbühne.
   *
   * Die Kämpfer-ID der Engine ist `<kreatur>-s<stufe>` (siehe `baueKaempfer`). Aus
   * ihr lässt sich die Kreatur zurückgewinnen — die Engine selbst kennt weder
   * Bauform noch Element-Optik und soll es auch nicht.
   */
  /**
   * Narbe je Kämpfer-ID.
   *
   * Sie hängt an der **Herkunft** (`NARBE` im Schema), und die kennt nur der Inhalt.
   * Die Engine bekommt sie als Funktion herein, damit sie weiter nichts über
   * Kreaturdaten wissen muss.
   */
  const narbeFuer = useCallback((kaempferId: string) => {
    const a = ausKaempferId(kaempferId);
    const k = KREATUREN.get(a.kreatur);
    return k ? NARBE[k.ursprung] : undefined;
  }, []);

  const bild = useCallback((kaempferId: string): KaempferBild | null => {
    const a = ausKaempferId(kaempferId);
    const k = KREATUREN.get(a.kreatur);
    if (k) return { basisRig: k.basisRig, elemente: [...k.elemente], stufe: a.mutation,
                    ursprung: k.ursprung, kreaturId: k.id };
    const r = REGENTEN.get(a.kreatur);
    // Der Regent trägt seine Phasenelemente — im Kampfbild wechselt damit die Farbe,
    // wenn er die Phase wechselt. Das ist die einzige Warnung, die der Spieler bekommt.
    // Herkunft `verwachsener`: Ein Regent ist ortsgebunden und massiv, das ist genau
    // die Bauweise, die das Blatt für Verwachsene beschreibt.
    return r ? { basisRig: 'serpent', elemente: [...r.phasen[0].elemente], stufe: 2,
                 ursprung: 'verwachsener' as const, kreaturId: r.id } : null;
  }, []);

  /**
   * Der Regent steht an einem festen Ort. Umrechnung von lat/lon in Meter braucht
   * die Ausdehnung der Region — die kommt aus derselben Formel wie das Terrain.
   */
  const regentBesiegt = !!stand?.besiegt.includes(`regent:${REGENT_ID}`);
  const regent = useMemo(() => {
    if (!welt) return undefined;
    const ort = regentOrt(REGENT_ID, welt.bbox);
    const r = REGENTEN.get(REGENT_ID);
    if (!ort || !r) return undefined;
    // Nach dem Sieg bleibt der Ort (dort werden die Reinkulturen eingesetzt, D240),
    // die Figur nicht — vorher stand der besiegte Wels weiter im Stauwasser.
    if (regentBesiegt) return { ort, kreatur: r.id, rueckkehr: r.nachHeilung, gestalt: null };
    // Silhouette als Ladebild und Rückfall; das Modell (D241) kommt über `kreatur`.
    return { ort, kreatur: r.id, rueckkehr: r.nachHeilung, gestalt: baueKreaturGeometrie('serpent', r.phasen[0].elemente, 2,
                                                'verwachsener', saatAusId(r.id)) };
  }, [welt, regentBesiegt]);

  /**
   * Fundstellen in Weltkoordinaten. Dieselbe Umrechnung wie beim Regenten — sie
   * hängt an der Ausdehnung der Region, nicht am Inhalt.
   */
  const fundstellen = useMemo(
    () => (welt ? HIESIGE_FRAGMENTE.map(f => ({ id: f.id, ort: nachMetern(f.ort, welt.bbox), leseabstandAmBauwerk: f.leseabstandAmBauwerk })) : []),
    [welt],
  );

  /**
   * Wanderfiguren (D375, Story-Bibel v2 §5): Jede steht an der Station, die der Spielstand ergibt
   * (`spiel/wanderfiguren.ts`), und wird dort wie ein Bewohner gezeigt und angesprochen — ein Satz,
   * kein Auftrag. Mehr tut das Spiel mit ihnen noch nicht. Bewusst keine `ORTE`: Sie verschieben
   * weder den Bewohnt-Radius der Häuser (D289) noch erscheinen sie auf der Karte.
   *
   * Abhängig nur von den vier Feldern, an denen eine Station hängt — `stand` wechselt bei jedem
   * Speichern, und jede neue Liste baut die Marken der Szene neu.
   */
  const figurOrte = useMemo<Ort[]>(() => (stand ? HIESIGE_WANDERFIGUREN.flatMap(f => {
    // D416: Der Zähler „vertraut“ nur, solange genug Reviere unberührt sind (`misstraut` an seiner Station).
    // D417: `gereinigt` steht seit Migration v4 im Stand (vorher reichte `gefangen` durch, D375).
    const i = stationVon(f, { ...stand, unberuehrtAnteil: unberuehrtAnteilVon(REVIERWELT, stand) });
    if (i === null) return [];
    const s = f.stationen[i];
    return [{ id: `wanderfigur-${f.id}`, region: f.region, art: 'bewohner' as const, name: f.name,
              ort: s.ort, text: s.text, figur: f.figur, blick: s.blick, farben: f.farben }];
  }) : []), [stand?.fragmente, stand?.regenten, stand?.geheilt, stand?.auftraege, stand?.besiegt, stand?.gefangen, stand?.gereinigt, stand?.begegnungen]);
  /** Ort oder Wanderfigur zu einer ID aus der Szene. */
  const ortVon = (id: string | null): Ort | undefined =>
    (id ? ORTE.get(id) ?? figurOrte.find(o => o.id === id) : undefined);

  /**
   * Zufluchten und Bewohner in Weltkoordinaten.
   *
   * Beide sind dasselbe für die Szene: ein Punkt mit einer Marke und einem Radius.
   * Was beim Betreten passiert, entscheidet `main`, nicht die Szene — die kennt
   * weder Heilung noch Aufträge und soll es nicht.
   */
  const ortsmarken = useMemo(
    () => (welt
      ? [...HIESIGE_ORTE, ...figurOrte].map(o => ({ id: o.id, art: o.art, ort: nachMetern(o.ort, welt.bbox), figur: o.figur, blick: o.blick, gang: o.gang, farben: o.farben, abends: o.abends }))
      : []),
    [welt, figurOrte],
  );

  /**
   * Wegelager (D175): Echtzeitkämpfe in der Welt, nicht nur auf dem Übungsplatz. Wer näher als
   * 22 m kommt, wird gestellt; ein Sieg steht im Stand (`besiegt`), das Lager bleibt dann leer.
   * Eine Niederlage kostet nichts ausser dem Weg zurück — der Echtzeitkampf hat noch keine Folgen.
   */
  const lager = useMemo(() => (welt ? WEGELAGER.flatMap(l => {
    const o = ORTE.get(l.bei);
    if (!o || o.region !== AKTIVE_REGION) return [];
    const [x, z] = nachMetern(o.ort, welt.bbox);
    return [{ ...l, x: x + l.versatz[0], z: z + l.versatz[1] }];
  }) : []), [welt]);
  const lagerstellenOffen = useMemo(() => (stand ? lager.filter(l => lagerOffen(stand, l.id)) : []), [lager, stand]);
  const [weltKampf, setWeltKampf] = useState<{ id: string; aufstellung: readonly GegnerArt[]; beute: Record<string, number>; stufe: number; nacht: boolean; wild?: Vorkommen; wildtierOrt?: readonly [number, number] } | null>(null);
  useEffect(() => {
    if (KAMPFPLATZ || (MESSADRESSE && !LAGER_PROBE) || !stand || begegnung || regentKampf || regentenvorbereitung) return;
    const id = setInterval(() => {
      const p = spielerRef.current?.position;
      if (!p || weltKampf || !weltLaeuftRef.current) return;
      for (const l of lager) {
        const d = Math.hypot(p.x - l.x, p.z - l.z);
        // Nach einer Niederlage erst wieder, wenn man weg war (40 m) — sonst ginge es endlos weiter.
        if (lagerRuhe.current.has(l.id)) { if (d > 40) lagerRuhe.current.delete(l.id); continue; }
        if (!lagerOffen(stand, l.id) || d > 22) continue;
        // D179: Nachts sind sie stärker (mehr Leben, härtere Schläge) — und tragen doppelte Beute.
        const nacht = istNacht(tageszeitRef.current);
        setWeltKampf({ id: l.id, aufstellung: l.aufstellung, beute: l.beute, stufe: l.stufe + (nacht ? 4 : 0), nacht });
        setHinweis(nacht ? `${l.meldung} Im Dunkeln sind sie mutiger.` : l.meldung);
        break;
      }
    }, 500);
    return () => clearInterval(id);
  }, [lager, stand, weltKampf, begegnung, regentKampf, regentenvorbereitung]);
  const lagerRuhe = useRef(new Set<string>());
  const standRef = useRef(stand); standRef.current = stand;
  const weltRef = useRef(welt); weltRef.current = welt;
  /** Versetzen des Spielers (D179) — `Spieler` liest und leert es. */
  const spielerSprung = useRef<[number, number, number?] | null>(null);
  const tageszeitRef = useRef(tageszeit); tageszeitRef.current = tageszeit;
  const teamRef = useRef(team); teamRef.current = team;
  const sichereRef = useRef<((a: Partial<Spielstand>, t: Kaempfer[], rast?: boolean) => void) | null>(null);
  const weltKampfRef = useRef(weltKampf);
  weltKampfRef.current = weltKampf;
  /** Läuft irgendein Kampf? Für das Sichern beim Verbergen (D415: nie im Kampf, Doc §7.1). */
  const kampfLaeuftRef = useRef(false);
  const sichereStillRef = useRef<(() => void) | null>(null);
  kampfLaeuftRef.current = begegnung !== null || regentKampf !== null || weltKampf !== null;

  // D415: Sichern bei `visibilitychange → hidden` und `pagehide` (letzte Gelegenheit vor dem Schliessen)
  // und alle 60 s die Position — nie im Kampf, nie bei Messadressen (die setzen die Figur von Hand ab).
  // Die Pause beim Verbergen steht seit D571 im Effekt darunter.
  useEffect(() => {
    if (MESSADRESSE) return;
    const jetztSichern = (anlass: 'verborgen' | 'pagehide' | 'zeit') => {
      if (!standRef.current || !sollSichern(anlass, kampfLaeuftRef.current)) return;
      sichereStillRef.current?.();
    };
    const sicht = () => { if (document.visibilityState === 'hidden') jetztSichern('verborgen'); };
    const weg = () => jetztSichern('pagehide');
    const takt = setInterval(() => jetztSichern('zeit'), 60_000);
    document.addEventListener('visibilitychange', sicht);
    window.addEventListener('pagehide', weg);
    return () => { clearInterval(takt); document.removeEventListener('visibilitychange', sicht); window.removeEventListener('pagehide', weg); };
  }, []);
  // D571: Automatische Pause (Doc §3.1, §8.6) — Tab verborgen, Fenster ohne Fokus, Gamepad getrennt. Wer
  // zurückkommt, findet die Pause vor und setzt selbst fort. Nicht bei Messadressen und in der Galerie:
  // Die laufen unbeaufsichtigt, ein Fokuswechsel am Messrechner darf sie nicht anhalten.
  useEffect(() => {
    if (MESSADRESSE || GALERIE) return;
    const sicht = () => meldePhase({ art: document.visibilityState === 'hidden' ? 'verborgen' : 'sichtbar' });
    const fokus = () => meldePhase({ art: 'pause' });
    const pad = () => { if (![...(navigator.getGamepads?.() ?? [])].some(p => p?.connected)) meldePhase({ art: 'gamepadGetrennt' }); };
    document.addEventListener('visibilitychange', sicht);
    window.addEventListener('blur', fokus);
    window.addEventListener('gamepaddisconnected', pad);
    return () => {
      document.removeEventListener('visibilitychange', sicht);
      window.removeEventListener('blur', fokus);
      window.removeEventListener('gamepaddisconnected', pad);
    };
  }, []);
  // D415: Verlorener WebGL-Kontext wird gemeldet statt still zu sterben. three.js ruft selbst
  // `preventDefault()` und baut nach `webglcontextrestored` wieder auf; hier nur die Meldung. Die
  // Ereignisse steigen nicht auf — die Erfassungsphase am `window` sieht sie trotzdem.
  useEffect(() => {
    // D571: zugleich Pause, die sich nicht wegklicken lässt, bis das Bild zurück ist.
    const verloren = () => { setHinweis(MELDUNG_KONTEXT); meldePhase({ art: 'kontextVerloren' }); };
    const zurueck = () => { setHinweis(MELDUNG_KONTEXT_ZURUECK); meldePhase({ art: 'kontextZurueck' }); };
    window.addEventListener('webglcontextlost', verloren, true);
    window.addEventListener('webglcontextrestored', zurueck, true);
    return () => { window.removeEventListener('webglcontextlost', verloren, true); window.removeEventListener('webglcontextrestored', zurueck, true); };
  }, []);
  // D571: Phase nachführen. Geladen, sobald Welt und Stand da sind; ein offenes Menü (Buch, Ortsfenster,
  // Figur) ist Phase `menue` und hält die Welt an wie die Pause (A-29 (1)), zeigt aber seine eigene Oberfläche.
  const geladen = !!welt && !!stand;
  const heldEditorOffen = !!stand && (editorOffen || (!stand.held && !MESSADRESSE) || HELD_EDITOR);
  const einMenueOffen = menueOffen || !!ortOffen || heldEditorOffen || titelOffen;
  /** D573: Das Menü steht offen, wenn es geöffnet wurde oder die Pause läuft (Pause = Reiter System). */
  const menueSichtbar = menueOffen || pausenbildschirmOffen(phase);
  // Unter dem offenen Menü steht keine Anzeige im Bild — die Welt dahinter soll Welt sein, nicht HUD.
  /** D592: Auch über dem Titel kein HUD. */
  const ohneHud = menueSichtbar || titelOffen;
  const anzeigen = ohneHud ? KEINE_ANZEIGEN : anzeigenEingestellt;
  useEffect(() => {
    if (!geladen) return;
    meldePhase({ art: 'geladen' });
    if (!PAUSE_PROBE) return;
    const id = setTimeout(() => meldePhase({ art: 'pause' }), PAUSE_PROBE * 1000);
    return () => clearTimeout(id);
  }, [geladen]);
  useEffect(() => { meldePhase({ art: 'menue', offen: einMenueOffen }); }, [einMenueOffen, geladen]);
  // D571: Esc / Gamepad Start (Aktion `menue`, `content/belegung.json`) öffnet die Pause. Ist ein Menü
  // offen, schliesst Esc dieses (das Buch tut es selbst, das Ortsfenster hier); im offenen Pausenbildschirm
  // fängt der die Taste ab, bevor sie hier ankommt.
  const phaseRef = useRef(phase); phaseRef.current = phase;
  const ortOffenRef = useRef(ortOffen); ortOffenRef.current = ortOffen;
  useEffect(() => {
    const taste = (e: KeyboardEvent) => {
      if (e.repeat || pausenTaste(e.code, e.key, aktionenVon(e.code)) !== 'umschalten') return;
      if (phaseRef.current.phase === 'spielt') { meldePhase({ art: 'pause' }); e.preventDefault(); }
      else if (phaseRef.current.phase === 'menue' && ortOffenRef.current) setOrtOffen(null);
    };
    window.addEventListener('keydown', taste);
    return () => window.removeEventListener('keydown', taste);
  }, []);
  /**
   * D179: Aufwachen in der letzten Zuflucht — mit vollem Leben, ohne Beute. Seit D412 auch nach
   * einem tödlichen Sturz oder wenn die Kälte im tiefen Wasser das Leben aufgebraucht hat; gibt
   * zurück, ob es eine Zuflucht gab.
   */
  const wacheAuf = useCallback((zusatz = '') => {
    const zid = standRef.current?.letzteZuflucht ?? ZUFLUCHT_PROBE;
    const z = zid ? ORTE.get(zid) : undefined;
    const wd = weltRef.current;
    if (!z || !wd) return false;
    const [x, zz] = nachMetern(z.ort, wd.bbox);
    const [ax, az] = z.aufwachen ?? [2, 2];
    // D183: Blick zur Hütte — wer aufwacht, sieht zuerst, wo er ist (0 = −Z, positiv nach links).
    spielerSprung.current = [x + ax, zz + az, Math.atan2(ax, az)];
    setHinweis(`${zusatz}Du wachst in ${z.name} auf. Irgendwer hat dich hergebracht.`);
    return true;
  }, []);
  const kampfVorbei = useCallback((sieg: boolean, zusatz = '', bericht?: Kampfbericht) => {
    // Aus einer Ref gelesen, nicht im Updater: StrictMode ruft Updater doppelt — Beute und
    // `besiegt` kämen sonst zweimal in den Stand.
    const alt = weltKampfRef.current;
    // D413: Ref sofort leeren — ein zweiter Ruf vor dem nächsten Rendern (Sturz und Kampfende im
    // selben Augenblick) findet dann keinen Kampf mehr und tut nichts.
    weltKampfRef.current = null;
    setWeltKampf(null);
    if (!alt) return;
    // D417: Wer getötet und wer gereinigt ist, gilt auch nach einer Niederlage — und die Ladung der
    // Marke ist verbraucht. Jedes Ende geht als Begegnung an die Reviere (D416, `meldeBegegnungRef`, unten).
    const st0 = standRef.current;
    const folgen = st0 && bericht ? folgenDerBegegnung(st0, bericht, {
      begegnung: alt.id, region: AKTIVE_REGION, zeit: Date.now(), vorkommen: alt.wild?.id,
    }) : null;
    if (alt.wild) {
      if (folgen && st0) {
        sichereRef.current?.({ gereinigt: folgen.stand.gereinigt, besiegt: folgen.stand.besiegt, marke: folgen.stand.marke,
          gesehen: [...new Set([...st0.gesehen, alt.wild.kreatur])] }, teamRef.current);
        for (const e of folgen.ereignisse) meldeBegegnungRef.current(e);
      }
      if (!sieg) { if (!wacheAuf(zusatz)) setHinweis(zusatz || 'Du hast dich zurückgezogen.'); }
      else setHinweis(folgen?.gereinigt ? 'Das Tier ist gereinigt und bleibt im Revier.' : null);
      return;
    }
    const reinText = (folgen?.gereinigt ? ` ${folgen.gereinigt === 1 ? 'Ein Tier ist' : `${folgen.gereinigt} Tiere sind`} gereinigt.` : '')
      // D426: wer aufgab und ging
      + (folgen?.verschont ? ` ${folgen.verschont === 1 ? 'Einer hat aufgegeben und ist gegangen' : `${folgen.verschont} haben aufgegeben und sind gegangen`}.` : '');
    if (!sieg) {
      lagerRuhe.current.add(alt.id);
      if (folgen) {
        sichereRef.current?.({ gereinigt: folgen.stand.gereinigt, besiegt: folgen.stand.besiegt, marke: folgen.stand.marke }, teamRef.current);
        for (const e of folgen.ereignisse) meldeBegegnungRef.current(e);
      }
      // D179: Niederlage heisst Aufwachen in der letzten Zuflucht — mit vollem Leben, ohne Beute.
      if (!wacheAuf(`${zusatz}${reinText.trim() ? `${reinText.trim()} ` : ''}`)) setHinweis(`${zusatz}Zurückgeschlagen — sie warten noch.${reinText}`);
      return;
    }
    const st = folgen?.stand ?? st0;
    if (!st || !lagerOffen(st, alt.id)) return;
    const beutel = { ...st.beutel };
    const mal = alt.nacht ? 2 : 1;
    // D379: Material nur von Getöteten — was ein Gereinigter getragen hätte, bleibt bei ihm (`teileBeute`).
    const doppelt = Object.fromEntries(Object.entries(alt.beute).map(([g, n]) => [g, n * mal]));
    const istMaterial = (g: string) => SCHMIEDE_WAEHRUNG.has(g) || GEGENSTAENDE.get(g)?.wirkung.art === 'material';
    const erbeutet = bericht ? teileBeute(doppelt, bericht, istMaterial) : doppelt;
    for (const [g, n] of Object.entries(erbeutet)) beutel[g] = (beutel[g] ?? 0) + n;
    sichereRef.current?.({ lagerSieg: { ...(st.lagerSieg ?? {}), [alt.id]: Date.now() }, beutel,
      gereinigt: st.gereinigt, besiegt: st.besiegt, marke: st.marke }, teamRef.current);
    const liste = Object.entries(erbeutet).map(([g, n]) => `${GEGENSTAENDE.get(g)?.name ?? g} ×${n}`).join(', ');
    // D416 → D417: je Gegner eine Begegnung an die Reviere — nach dem Sichern, damit die Updater aufeinander aufbauen.
    for (const e of folgen?.ereignisse ?? []) meldeBegegnungRef.current(e);
    setHinweis(`Das Lager ist still.${reinText} ${liste ? `Du nimmst: ${liste}.` : 'Es bleibt nichts zu nehmen.'}`);
  }, [wacheAuf]);
  /**
   * D412: Folgen für den Körper aus der Bewegung (`spieler/bewegung.ts`) — Sturz und Kälte. Leben
   * gibt es ausserhalb des Kampfs noch nicht; deshalb hat nur „aufgebraucht“ eine Folge, alles
   * darunter ist ein Hinweis. D413: In einem laufenden Kampf in der Welt endet er als Niederlage
   * über `kampfVorbei` (die Figur springt nicht mitten aus dem Kampf in die Zuflucht); auf dem
   * Übungsplatz bleibt es beim Hinweis. Entschieden von `koerperFolge` in `spieler/bewegung.ts`.
   * Arbeitswerte, nicht am M1 gespielt.
   */
  const koerperFolgeMelden = useCallback((art: 'sturz' | 'kaelte', leben: number) => {
    const grund = art === 'sturz' ? 'Der Sturz war zu tief.' : 'Das Wasser hat dich ausgekühlt.';
    const folge = koerperFolge(leben, weltKampfRef.current ? 'welt' : KAMPFPLATZ ? 'platz' : null);
    if (folge === 'niederlage') kampfVorbei(false, `${grund} `);
    else if (folge === 'aufwachen') { if (!wacheAuf(`${grund} `)) setHinweis(grund); }
    else if (leben <= 0) setHinweis(grund);
    else if (art === 'sturz') setHinweis(leben < 0.5 ? 'Hart aufgekommen. Das hat geschadet.' : 'Hart aufgekommen.');
    else setHinweis('Die Kälte zieht in die Glieder. Raus aus dem tiefen Wasser.');
  }, [wacheAuf, kampfVorbei]);
  /** D417: Kampfende aus der Szene — mit Bericht je Gegner (getötet / gereinigt, Markenladung). */
  const kampfEndeMelden = useCallback((sieg: boolean, bericht: Kampfbericht) => kampfVorbei(sieg, '', bericht), [kampfVorbei]);
  /** D417: die Marke für den Kampf in der Welt; abgeleitet, nicht gespeichert (`spiel/marke.ts`). */
  const kampfMarke = useMemo(() => (stand && weltKampf ? {
    ladung: markenLadung(stand), fassung: markenFassung(stand), reinkultur: (stand.beutel.reinkultur ?? 0) > 0,
  } : undefined), [stand, weltKampf]);

  /**
   * Das Team als Reitkandidaten — Bauform und Mutation je Platz.
   *
   * `Kaempfer` kennt beides nicht: Er weiß seine ID und seine Werte. Bauform und
   * Mutation stehen im Inhalt bzw. lassen sich aus der ID zurückrechnen.
   */
  const kandidaten = useMemo<Reitkandidat[]>(() => team.map((k, platz) => {
    const a = ausKaempferId(k.id);
    return {
      platz, kreatur: a.kreatur, name: k.name,
      basisRig: KREATUREN.get(a.kreatur)?.basisRig ?? '',
      mutation: a.mutation,
    };
  }), [team]);

  const reittierKandidat = useMemo(() => besteReittier(kandidaten), [kandidaten]);

  /**
   * Silhouette und Widerristhöhe des Reittiers.
   *
   * Die Höhe kommt aus `RIG_HOEHE` mal derselben Mutationsskalierung, die auch die
   * Kreaturen in der Welt benutzen — sonst sitzt der Reiter in der Luft oder im Tier.
   */
  const reittier = useMemo(() => {
    if (!imSattel || !reittierKandidat) return null;
    const skala = 1 + reittierKandidat.mutation * 0.2;
    const k = KREATUREN.get(reittierKandidat.kreatur);
    if (!k) return null;
    const geo = baueKreaturGeometrie(k.basisRig, k.elemente, reittierKandidat.mutation, k.ursprung, saatAusId(k.id));
    geo.scale(skala, skala, skala);
    // Sitz aus der Geometrie lesen, nicht aus einer Konstanten: `RIG_HOEHE`
    // stand auf 1, die Silhouette ist bei Mutation 2 gemessen 2,28 m hoch und
    // liegt waagerecht versetzt. Der Reiter stand damit neben seinem Tier.
    const sitz = reitsitz(geo);
    geo.translate(sitz.versatzX, 0, sitz.versatzZ);
    // Art und Stufe dazu (D145): Die Szene laedt damit das Modell; Silhouette
    // und Sitzhoehe bleiben der Rueckfall fuer Arten ohne Datei.
    return { geometrie: geo, hoehe: sitz.hoehe, kreatur: reittierKandidat.kreatur, mutation: reittierKandidat.mutation };
  }, [imSattel, reittierKandidat]);

  // Wer sein Reittier verliert (Tausch, Niederlage), sitzt nicht weiter auf nichts.
  useEffect(() => { if (!reittierKandidat) setImSattel(false); }, [reittierKandidat]);

  const gelesen = useMemo(() => new Set(stand?.fragmente ?? []), [stand]);

  /** Ein Fundstück lesen: einmalig, sofort gespeichert, sichtbar bis zum Wegtippen. */
  const findeFragment = useCallback((id: string) => {
    setStand(alt => {
      if (!alt || alt.fragmente.includes(id)) return alt;
      const neu = { ...alt, fragmente: [...alt.fragmente, id] };
      void speichereStand(neu);
      return neu;
    });
    setFragment(id);
  }, []);

  const verbraucht = useMemo(
    () => new Set([...(stand?.gefangen ?? []), ...(stand?.besiegt ?? []), ...(weltKampf?.wild ? [weltKampf.wild.id] : [])]),
    [stand?.gefangen, stand?.besiegt, weltKampf?.wild],
  );

  /** Stand mit Änderung, aktueller Position und dem Team in Speicherform. */
  const standMit = useCallback((alt: Spielstand, aenderung: Partial<Spielstand>, teamJetzt: Kaempfer[]): Spielstand => {
      const p = spielerRef.current?.position;
      return {
        ...alt,
        ...aenderung,
        position: p ? [p.x, p.z] : alt.position,
        region: AKTIVE_REGION,
        team: teamJetzt.map<TeamEintrag>((k, i) => {
          const a = ausKaempferId(k.id);
          return {
            kreatur: a.kreatur,
            stufe: a.stufe,
            // Erfahrung liegt neben dem Kämpfer, nicht in ihm: Die Engine kennt
            // keinen Fortschritt und soll ihn auch nicht kennen.
            erfahrung: erfahrungRef.current[i] ?? 0,
            kp: Math.max(0, k.kp),
            zustand: k.zustand,
          };
        }),
      };
  }, []);
  /** `rast` (D415, A-29 (7)): auch die Fassung der letzten Rast schreiben, auf die das Laden zurückfällt. */
  const sichere = useCallback((aenderung: Partial<Spielstand>, teamJetzt: Kaempfer[], rast = false) => {
    setStand(alt => {
      if (!alt) return alt;
      const neu = standMit(alt, aenderung, teamJetzt);
      void speichereStand(neu, { rast });
      return neu;
    });
  }, [standMit]);
  sichereRef.current = sichere;
  /**
   * D416 → D417, **Haken für den Kampf:** je Tier am Ende einer Begegnung `meldeBegegnungRef.current({ art: 'getoetet' |
   * 'gereinigt' | 'umgangen', gegnerId, region, x, z, zeit })` rufen. Schreibt die Meldung in `stand.begegnungen`
   * (`spiel/reviere.ts` `vermerkeBegegnung`); das Revier folgt aus der Lage. Dieselbe Meldung zweimal zählt einmal —
   * der Updater darf unter StrictMode doppelt laufen. Seit D417 ruft `kampfVorbei` es je Gegner (`spiel/begegnungen.ts`
   * `folgenDerBegegnung`, gleiche ID wie in `gereinigt`/`besiegt`).
   */
  const meldeBegegnungRef = useRef<(e: Begegnung) => void>(() => {});
  meldeBegegnungRef.current = (e: Begegnung) => setStand(alt => {
    if (!alt) return alt;
    const neu = vermerkeBegegnung(alt, e);
    if (neu !== alt) void speichereStand(neu);
    return neu;
  });
  /**
   * D415: Nur schreiben, ohne React-Zustand — für das Sichern beim Verbergen und alle 60 s. Über
   * `setStand` liefe jedes Mal die ganze Szene mit neuen Props durch (`verbraucht`, Aufträge …); die
   * Position steht ohnehin bei jeder nächsten Tat neu im Stand.
   */
  sichereStillRef.current = () => {
    const alt = standRef.current;
    if (alt) void speichereStand(standMit(alt, {}, teamRef.current));
  };

  /** Schmiede (D177): Beute aus dem Beutel gegen die nächste Waffenstufe. */
  const schmiede = useCallback((waffe: 'klinge' | 'axt' | 'speer') => {
    const st = standRef.current;
    if (!st) return;
    const stufen = st.waffenStufen ?? KEINE_STUFEN;
    const a = angebot(waffe, stufen[waffe]);
    if (!a || !bezahlbar(a, st.beutel)) return;
    sichere({ beutel: bezahle(a, st.beutel), waffenStufen: { ...stufen, [waffe]: a.stufe } }, teamRef.current);
    setHinweis(`${a.name} — sie trifft jetzt härter.`);
  }, [sichere]);
  /**
   * Ort aufmachen — und ihn dabei als besucht vermerken.
   *
   * Die Karte zeichnet nur besuchte Orte ein (`spielstand.orte`). Der Vermerk
   * hängt am **Aufmachen** und nicht an der Nähe: Vorbeilaufen ist kein Besuch,
   * und eine Karte, die sich beim Durchqueren von selbst füllt, nimmt dem Finden
   * seinen Wert.
   */
  const oeffneOrt = useCallback((id: string) => {
    setOrtOffen(id);
    setStand(alt => {
      if (!alt) return alt;
      // D392: Bei einer Wanderfigur zusätzlich die Station vermerken (`wanderfigur-<id>:<n>`) — das Heft
      // (`spiel/notizbuch.ts`) hält fest, was sie **dort** gesagt hat, auch wenn sie längst weitergezogen ist.
      const figur = HIESIGE_WANDERFIGUREN.find(f => `wanderfigur-${f.id}` === id);
      const station = figur ? stationVon(figur, { ...alt, unberuehrtAnteil: unberuehrtAnteilVon(REVIERWELT, alt) }) : null;
      const dazu = [id, ...(station === null ? [] : [`${id}:${station}`])].filter(x => !alt.orte.includes(x));
      if (dazu.length === 0) return alt;
      const neu = { ...alt, orte: [...alt.orte, ...dazu] };
      void speichereStand(neu);
      return neu;
    });
  }, []);

  /**
   * Verfolgtes Auftragsziel für die Karte und die Peilung.
   *
   * Genommen wird der **erste angenommene** Auftrag mit einem Ziel, das einen Ort
   * in der Welt hat — heute sind das `finde` (Fundstück) und `regent`. `besiege`
   * und `reinige` bekommen keine Marke: Kreaturen stehen nicht still, und eine
   * Marke, die ins Leere zeigt, ist schlimmer als keine.
   */
  const auftragsziel = useMemo(() => {
    if (!stand || !welt) return undefined;
    for (const a of HIESIGE_AUFTRAEGE) {
      if (stand.auftraege[a.id] !== 'angenommen') continue;
      if (a.ziel.art === 'finde') {
        const f = FRAGMENTE.get(a.ziel.fragment);
        if (!f) continue;
        const [x, z] = nachMetern(f.ort, welt.bbox);
        return { x, z, name: a.titel };
      }
      if (a.ziel.art === 'regent') {
        const o = regentOrt(a.ziel.regent, welt.bbox);
        if (!o) continue;
        return { x: o[0], z: o[1], name: a.titel };
      }
    }
    return undefined;
  }, [stand, welt]);

  const verbrauche = useCallback((id: string) => {
    setStand(alt => {
      if (!alt) return alt;
      const beutel = { ...alt.beutel, [id]: Math.max(0, (alt.beutel[id] ?? 0) - 1) };
      const neu = { ...alt, beutel };
      void speichereStand(neu);
      return neu;
    });
  }, []);

  const regionGeheilt = !!stand?.geheilt?.includes(REGENT_ID);
  const gereinigte = useMemo(() => new Set(stand?.gereinigt), [stand?.gereinigt]);
  const istBefallen = useCallback((id: string) => !gereinigte.has(id)
    && wildZustand(id, REGENTEN.get(REGENT_ID)?.befall ?? 0, regionGeheilt) === 'befallen', [gereinigte, regionGeheilt]);

  // Den früheren Starter erst erzeugen, wenn der noch nicht umgestellte Regentenpfad ihn braucht.
  const regentenTeam = useCallback(() => {
    if (team.length) return;
    const start = [baueKaempfer(START_KREATUR, 3, 'rein')];
    erfahrungRef.current = [0];
    setTeam(start);
    sichere({}, start);
  }, [team, sichere]);

  const auftragstiere = useMemo(() => new Set(HIESIGE_AUFTRAEGE.flatMap(a =>
    stand?.auftraege[a.id] === 'angenommen' && a.ziel.art === 'besiege' ? [a.ziel.kreatur] : [])), [stand?.auftraege]);
  const kampfWaffenStufen = useMemo(() => WAFFENSTUFE_PROBE ?? (stand?.waffenStufen && {
    ...stand.waffenStufen, funke: undefined,
  }), [stand?.waffenStufen]);
  const beginneKampf = useCallback((v: Vorkommen, x: number, z: number) => {
    if (kampfLaeuftRef.current || KAMPFPLATZ || gereinigte.has(v.id)) return false;
    const befallen = istBefallen(v.id);
    const art = KAMPF_ARTEN.find(a => KREATUR_DER_ART[a] === v.kreatur);
    // Bestehende Jagdaufträge müssen auch für Arten ohne Echtzeit-Kampfprofil abschließbar sein.
    if (regentenvorbereitung || (!art && auftragstiere.has(v.kreatur))) {
      regentenTeam();
      setBegegnung({ v, gegner: baueKaempfer(v.kreatur, v.stufe, befallen ? 'befallen' : 'rein') });
      return true;
    }
    if (art && befallen) {
      setWeltKampf({ id: v.id, wild: v, wildtierOrt: [x, z], aufstellung: [art], beute: {}, stufe: v.stufe, nacht: false });
      return true;
    }
    return false;
  }, [istBefallen, gereinigte, regentenvorbereitung, auftragstiere, regentenTeam]);

  const beendeKampf = useCallback((ende: KampfEnde) => {
    const v = begegnung?.v;
    const gegner = begegnung?.gegner;
    setBegegnung(null);
    if (!v || !gegner || !stand) return;

    if (ende === 'gefangen') {
      if (team.length >= TEAM_MAX) {
        setHinweis('Team ist voll — die Kreatur bleibt frei.');
        sichere({ besiegt: [...stand.besiegt, v.id] }, team);
        return;
      }
      // Der Gefangene behält, was der Kampf aus ihm gemacht hat (G-138): befallen bleibt befallen,
      // eine Reinigung im Kampf macht ihn zum Zurückgeführten mit Narbe.
      const neuesTeam = [...team, baueKaempfer(v.kreatur, v.stufe, gegner.zustand)];
      erfahrungRef.current[neuesTeam.length - 1] = 0;
      setTeam(neuesTeam);
      setHinweis(`${KREATUREN.get(v.kreatur)?.linie ?? v.kreatur} aufgenommen.`);
      sichere({ gefangen: [...stand.gefangen, v.id], gesehen: [...new Set([...stand.gesehen, v.kreatur])] }, neuesTeam);
      return;
    }

    if (ende === 'niederlage') {
      // Kein Verlust von Fortschritt, aber das Team muss zurück auf die Beine —
      // sonst steht man mit 0 KP in der Welt und jede Begegnung endet sofort.
      const geheilt = team.map(k => { k.kp = k.maxKp; return k; });
      setTeam([...geheilt]);
      setHinweis('Das Team ist erschöpft. Ihr habt euch zurückgezogen.');
      sichere({}, geheilt);
      return;
    }

    if (ende === 'sieg') {
      const meldungen = belohne(v);
      setHinweis(meldungen.length ? meldungen.join(' · ') : null);
      return;
    }
    sichere({ gesehen: [...new Set([...stand.gesehen, v.kreatur])] }, team);
  }, [begegnung, stand, team, sichere]);

  /**
   * Was ein Sieg einbringt: Erfahrung für den Kämpfer, der im Feld stand, und mit
   * Glück ein Gegenstand.
   *
   * Erfahrung bekommt **nur der aktive Kämpfer**. Sie auf das ganze Team zu verteilen
   * nimmt dem Wechseln seinen Preis — und der Preis ist die einzige Spannung, die
   * das Wechselsystem hat.
   */
  const belohne = useCallback((v: Vorkommen): string[] => {
    if (!stand) return [];
    const meldungen: string[] = [];
    let teamDanach = team;
    const i = Math.max(0, team.findIndex(k => k.kp > 0));
    const k = team[i];
    if (k) {
      const a = ausKaempferId(k.id);
      const gewinn = erfahrungAusSieg(v.stufe, mutationVon(v));
      const kr = KREATUREN.get(a.kreatur);
      const auf = gutschrift(a.stufe, erfahrungRef.current[i] ?? 0, gewinn, kr?.stufen.length ?? 1);
      erfahrungRef.current[i] = auf.erfahrung;
      if (auf.gestiegen > 0) {
        // Neu bauen statt Werte nachziehen: Bei einer Mutation ändern sich Name,
        // Moveset und Gestalt mit — das ist kein Zahlenupdate, das ist ein anderes Wesen.
        const anteil = k.maxKp > 0 ? k.kp / k.maxKp : 1;
        const neu = baueKaempfer(a.kreatur, auf.stufe, k.zustand);
        neu.kp = Math.max(1, Math.round(neu.maxKp * anteil));
        teamDanach = [...team]; teamDanach[i] = neu; setTeam(teamDanach);
        meldungen.push(auf.mutiert
          ? `${k.name} wird zu ${neu.name}`
          : `${neu.name} erreicht Stufe ${auf.stufe}`);
      }
    }
    // Beute. Der Wurf haengt an der Vorkommens-ID, ist also je Kreatur fest —
    // Neuladen und noch einmal kaempfen bringt nicht denselben Fund zweimal.
    let saat = v.id.length * 2654435761;
    const wurf = () => { saat = (saat * 1103515245 + 12345) & 0x7fffffff; return saat / 0x7fffffff; };
    const g = beute([...GEGENSTAENDE.values()], wurf);
    const beutelNeu = { ...stand.beutel };
    if (g) { beutelNeu[g.id] = (beutelNeu[g.id] ?? 0) + 1; meldungen.push(`${g.name} gefunden`); }

    sichere({
      besiegt: [...stand.besiegt, v.id],
      gesehen: [...new Set([...stand.gesehen, v.kreatur])],
      beutel: beutelNeu,
    }, teamDanach);
    return meldungen;
  }, [stand, team, sichere]);

  /**
   * Rasten: Team auf volle KP.
   *
   * Der Grund steht in G-35 — ohne Heilung außerhalb des Kampfes war die
   * **Niederlage** der zuverlässigste Weg zu vollen KP, weil sie vollständig
   * heilt. Gegenstände haben das entschärft; wer keinen Sud mehr hat, stand aber
   * weiterhin vor derselben Wahl. Der Preis der Zuflucht ist der Weg dorthin, und
   * das ist der richtige Preis: eine Entscheidung über die Route, keine Ressource.
   *
   * Kein Vorrat, kein Kochen, kein Zeitverbrauch. Was hier fehlt, fehlt bewusst.
   */
  const raste = useCallback(() => {
    if (!stand) return;
    const voll = team.map(k => { k.kp = k.maxKp; return k; });
    setTeam([...voll]);
    setHinweis('Ausgeruht.');
    // D179: Hier wacht man auf, wenn ein Wegelager einen schlägt.
    const hier = ortOffen;
    setOrtOffen(null);
    // D416: Die Rast wertet die Reviere aus (leergetötet, Verhärtung, Nachwachsen) und hält das Ergebnis im Stand.
    // In der Welt setzt es noch niemand um — `verteileKreaturen` hat keinen Haken für Zuwanderer und Verhärtete.
    const rast = werteRastAus(REVIERWELT, stand, REVIERREGELN, { geheilt: !!stand.geheilt?.includes(REGENT_ID) });
    // D417 (Reinigen v1 §4 A3, D379): Die Rast in der Zuflucht füllt die Marke auf ihre Fassung (`ladungNachRast`, D416).
    const marke = { ladung: ladungNachRast({ ladung: markenLadung(stand), fassung: markenFassung(stand), zuflucht: true, ruhig: false }, REVIERREGELN) };
    sichere({ reviere: rast.reviere, marke, ...(hier ? { letzteZuflucht: hier } : {}) }, voll, true);
  }, [stand, team, sichere, ortOffen]);

  /** Was der Spieler getan hat — die einzige Quelle für den Auftragsfortschritt. */
  const taten = useMemo<Taten>(() => ({
    besiegt: stand?.besiegt ?? [],
    gefangen: stand?.gefangen ?? [],
    // D417: echte Reinigungen aus dem Echtzeitkampf. Migration v3 hat die alten `gefangen` übernommen
    // (bis D417 zählte das Aufnehmen, D375) — neues Aufnehmen im Rundenkampf zählt nicht mehr (A-39).
    gereinigt: stand?.gereinigt ?? [],
    fragmente: stand?.fragmente ?? [],
    regenten: stand?.regenten ?? [],
    geheilt: stand?.geheilt ?? [],
  }), [stand]);

  /**
   * D572: Figurenlinien. Ein Zweig, der hält (`endgueltig`, `zerstoert`), wird im Augenblick festgehalten, in dem er
   * gilt — sonst wäre später nicht mehr zu lesen, was zuerst geschah (`spiel/figurenlinien.ts`). Unter `?heft=probe`
   * wird nichts geschrieben.
   */
  useEffect(() => {
    if (!stand || HEFT_PROBE) return;
    const bisher = stand.linien ?? {};
    if (entscheideLinien(HIESIGE_LINIEN, { ...stand, unberuehrtAnteil: unberuehrtAnteilVon(REVIERWELT, stand) }, bisher) === bisher) return;
    setStand(alt => {
      if (!alt) return alt;
      const vorher = alt.linien ?? {};
      const neu = entscheideLinien(HIESIGE_LINIEN, { ...alt, unberuehrtAnteil: unberuehrtAnteilVon(REVIERWELT, alt) }, vorher);
      if (neu === vorher) return alt;
      const st = { ...alt, linien: { ...neu } };
      void speichereStand(st);
      return st;
    });
  }, [stand]);
  /** D572: Im Heft aufgeschlagene Notizen merken — nur für den Punkt an Neuem. Unter `?heft=probe` nicht gespeichert. */
  const merkeHeftGesehen = useCallback((neu: string[]) => setStand(alt => {
    if (!alt) return alt;
    const bisher = alt.heftGesehen ?? [];
    const dazu = neu.filter(k => !bisher.includes(k));
    if (!dazu.length) return alt;
    const st = { ...alt, heftGesehen: [...bisher, ...dazu] };
    void speichereStand(st);
    return st;
  }), []);
  /** D572: Aufträge, die nach einem festgehaltenen Zweig niemand mehr anbietet; schon angenommene bleiben. */
  const angeboten = useMemo(() => {
    const zu = gesperrteAuftraege(HIESIGE_LINIEN, stand?.linien ?? {});
    return zu.size === 0 ? AUFTRAEGE : AUFTRAEGE.filter(a => !zu.has(a.id) || stand?.auftraege[a.id] !== undefined);
  }, [stand?.linien, stand?.auftraege]);

  /**
   * Gleiter frei? Abgeleitet aus dem Weltzustand, nicht gespeichert (D56).
   *
   * Das Traversal-Dokument setzt Gleiten auf „Kapitel 2". Im Spielverlauf ist das
   * derselbe Moment: Kapitel 1 endet mit dem Flussvater. Ein eigenes Feld
   * `gleiterFrei` im Spielstand wäre eine zweite Wahrheit über denselben
   * Sachverhalt — und die driftet, sobald irgendwo ein Haken fehlt.
   */
  const gleiterFrei = useMemo(() => gleiterOffen(taten.regenten), [taten.regenten]);
  const [gleitet, setGleitet] = useState(false);

  const nimmAuftrag = useCallback((id: string) => {
    if (!stand) return;
    sichere({ auftraege: { ...stand.auftraege, [id]: 'angenommen' } }, team);
    setHinweis(`Auftrag angenommen: ${AUFTRAEGE.find(a => a.id === id)?.titel ?? id}`);
  }, [stand, team, sichere]);

  /** Belohnung abholen. Erst hier ist ein Auftrag zu Ende — nicht beim letzten Schlag. */
  const holeAuftrag = useCallback((id: string) => {
    if (!stand) return;
    const a = AUFTRAEGE.find(x => x.id === id);
    if (!a) return;
    const beutelNeu = { ...stand.beutel };
    const teile: string[] = [];
    for (const [gid, n] of Object.entries(a.belohnung)) {
      beutelNeu[gid] = (beutelNeu[gid] ?? 0) + n;
      teile.push(`${n}× ${GEGENSTAENDE.get(gid)?.name ?? gid}`);
    }
    sichere({ auftraege: { ...stand.auftraege, [id]: 'abgeholt' }, beutel: beutelNeu }, team);
    setHinweis(`${a.titel} erledigt · ${teile.join(', ')}`);
  }, [stand, team, sichere]);

  /**
   * Reinkulturen am Regentenort einsetzen (D240): der zweite Schritt der Heilung.
   * Die Regel steht in `spiel/heilung.ts`; hier nur Spielstand und Meldung.
   */
  const setzeReinkulturenEin = useCallback(() => {
    const r = REGENTEN.get(REGENT_ID);
    if (!stand || !r) return;
    const neu = heile(r, { regenten: stand.regenten, geheilt: stand.geheilt ?? [], beutel: stand.beutel });
    if (!neu) return;
    sichere(neu, team);
    setHinweis('Das Protokoll ist umgeschrieben. Der Dunst über dem Stau reisst auf — das Tal atmet.');
  }, [stand, team, sichere]);

  const beendeRegent = useCallback((ende: KampfEnde) => {
    setRegentKampf(null);
    if (!stand) return;
    if (ende === 'sieg') {
      setHinweis('Der Flussvater ist besiegt. Sein Protokoll liegt offen — mit den drei Reinkulturen lässt es sich umschreiben.');
      // Zweimal notiert, und das mit Absicht: `besiegt` steuert, ob der Regent
      // noch in der Welt steht, `regenten` ist der Weltzustand, den Aufträge
      // abfragen. Ein Regent ist kein Vorkommen — er passt nicht in dieselbe Liste.
      sichere({
        besiegt: [...stand.besiegt, `regent:${REGENT_ID}`],
        regenten: [...new Set([...stand.regenten, REGENT_ID])],
      }, team);
      return;
    }
    if (ende === 'niederlage') {
      const geheilt = team.map(k => { k.kp = k.maxKp; return k; });
      setTeam([...geheilt]);
      setHinweis('Zu früh. Ihr habt euch aus dem Stauwasser zurückgezogen.');
      sichere({}, geheilt);
      return;
    }
    sichere({}, team);
  }, [stand, team, sichere]);

  if (!REGION) return <Hinweis text={`Eine Region „${AKTIVE_REGION}“ gibt es nicht — bekannt: ${[...REGIONEN.keys()].join(', ')}.`} />;
  if (fehler) return <Hinweis text={`Weltdaten fehlen: ${fehler} — erst "npm run world ${REGION.id} 384" ausführen.`} />;
  if (!welt || !stand) return <Hinweis text={`${REGION.name} wird geladen …`} />;

  const imKampf = begegnung !== null || regentKampf !== null;
  // Raum hinter dem Ortsfenster (D242): Solange er offen ist, steht die Welt.
  const innenOrt = ortVon(ortOffen);
  const drinnen = !!innenOrt?.innen;
  const kampfTeam: Team = { kaempfer: team, aktiv: Math.max(0, team.findIndex(k => k.kp > 0)) };

  return (
    <>
      <RegionsSzene
        welt={welt} tageszeit={tageszeit} onMessung={messquelle.melde}
        lagerstellen={lagerstellenOffen}
        qualitaet={qualitaet}
        spielerRef={spielerRef}
        kreaturen={HIESIGE_KREATUREN}
        verbraucht={verbraucht}
        befallen={istBefallen}
        onBegegnung={beginneKampf}
        naehe={naehe}
        regent={regent}
        geheilt={!!stand?.geheilt?.includes(REGENT_ID)}
        onRegentNah={setRegentNah}
        gleiterFrei={gleiterFrei}
        onGleiten={setGleitet}
        anzug={(stand.beutel[BEWEGUNG.kaelte.anzug] ?? 0) > 0}
        onKoerper={koerperFolgeMelden}
        fundstellen={fundstellen}
        gelesen={gelesen}
        onFund={findeFragment}
        orte={ortsmarken}
        onOrtNah={setOrtNah}
        startPosition={ABSETZEN?.ort ?? (stand.region === AKTIVE_REGION ? stand.position
          : ankunft(REGION, stand.region, regionsMasse(welt.bbox).breite, regionsMasse(welt.bbox).tiefe))}
        startBlick={ABSETZEN?.blick}
        ausdauer={ausdauer}
        reittier={reittier}
        // D571: auch in Pause und Menü — die Bildschleife steht. D573: Hinter dem Menü schiebt `Menuewelt` sie von
        // Hand weiter (Kamera an die Figur, Spielzeit steht), sonst bleibt das letzte Bild.
        angehalten={imKampf || drinnen || !weltLaeuft}
        kinder={<Menuewelt aktiv={ohneHud && menuewelt && !imKampf && !drinnen && !heldEditorOffen && !ortOffen} spieler={spielerRef} />}
        fernland={fernland}
        meldeRand={meldeRand}
        stoecke={stoecke}
        kampfplatz={KAMPFPLATZ || !!weltKampf}
        kampfAufstellung={weltKampf?.aufstellung ?? KAMPF_AUFSTELLUNG}
        wildtierOrt={weltKampf?.wildtierOrt}
        kampfStand={kampfStand}
        kampfEnde={weltKampf ? kampfEndeMelden : undefined}
        kampfMarke={kampfMarke}
        kampfNacht={weltKampf?.nacht}
        kampfRichtung={stand.richtungskampf !== false}
        spielerSprung={spielerSprung}
        waffenStufen={kampfWaffenStufen}
      />
      {!imKampf && !ohneHud && anzeigen.daumen && <Stockanzeige stoecke={stoecke} />}

      {seite && anzeigen.bildrate && (
        <div style={{
          position: 'fixed', left: '50%', transform: 'translateX(-50%)',
          // Im Kampf ganz oben ueber der Gegnerkarte statt unten: Unten liegen die
          // Knoepfe, und die Anzeige lag genau auf „Fangen" und „Beutel".
          ...(imKampf
            ? { top: 0 }
            : { top: 'env(safe-area-inset-top, 8px)' }),
          zIndex: 50, pointerEvents: 'none',
          fontFamily: 'ui-monospace, monospace', fontSize: 11, lineHeight: 1.4,
          color: seite.mittel > 20 ? '#d98b6b' : '#5c8f76', textAlign: 'center',
          background: '#0d1210cc', padding: '3px 8px', borderRadius: 6,
        }}>
          Seite {seite.bps.toFixed(0)} B/s · {seite.mittel.toFixed(1)} ms
          {' · p95 '}{seite.p95.toFixed(1)} ms{imKampf ? ' · Szene steht' : ''}
        </div>
      )}

      {imKampf && (begegnung || regentKampf) && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 40, overflow: 'auto' }}>
          <Kampfbildschirm
            team={kampfTeam}
            gegner={regentKampf ?? begegnung!.gegner}
            fangbar={regentenvorbereitung && !regentKampf && (KREATUREN.get(begegnung!.v.kreatur)?.fangbar ?? false)}
            bild={bild}
            beutel={stand.beutel}
            onVerbraucht={verbrauche}
            narbeFuer={narbeFuer}
            seed={regentKampf ? 33 : begegnung!.v.id.length * 7919 + begegnung!.v.stufe}
            onEnde={regentKampf ? beendeRegent : beendeKampf}
          />
        </div>
      )}

      {!imKampf && (
        <>
          {/* Tageszeit als Regler statt als drei Knöpfe. Die interessanten Zustände
              liegen zwischen den Schlüsselbildern, nicht auf ihnen. Die Marken
              darunter springen zu den Schlüsseln — zum Wiederfinden, nicht als
              einzige Auswahl. */}
          {anzeigen.tageszeit && <div style={{
            position: 'fixed', top: 'env(safe-area-inset-top, 8px)', left: 8,
            display: 'flex', flexDirection: 'column', gap: 4, zIndex: 10,
            background: '#0d1210aa', border: '1px solid #2a3632',
            borderRadius: 10, padding: '6px 9px', width: 168,
          }}>
            <div style={{ display: 'flex', gap: 5, alignItems: 'center' }}>
              <button aria-label={tageslauf ? 'Zeit anhalten' : 'Zeit laufen lassen'} onClick={() => setTageslauf(l => !l)} style={{
                width: 22, height: 20, borderRadius: 5, border: '1px solid #2a3632', background: 'transparent',
                color: tageslauf ? '#3fd9a0' : '#7d8b85', fontSize: 10, padding: 0,
              }}>{tageslauf ? '❚❚' : '▶'}</button>
              <input type="range" min={0} max={0.999} step={0.002} value={tageszeit}
                onChange={e => setTageszeit(Number(e.target.value))}
                style={{ flex: 1, accentColor: '#3fd9a0', height: 18 }} />
            </div>
            <div style={{ display: 'flex', gap: 3, justifyContent: 'space-between' }}>
              {TAGESZEITEN.map(k => (
                <button key={k.name} onClick={() => setTageszeit(k.zeit)} style={{
                  flex: 1, minHeight: 24, padding: '2px 2px', borderRadius: 6, fontSize: 9,
                  background: Math.abs(tageszeit - k.zeit) < 0.02 ? '#1f2b27' : 'transparent',
                  border: '1px solid #2a3632',
                  color: Math.abs(tageszeit - k.zeit) < 0.02 ? '#3fd9a0' : '#7d8b85',
                  overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                }}>{k.name.slice(0, 5)}</button>
              ))}
            </div>
          </div>}

          {anzeigen.witterung && <Witterung naehe={naehe} />}
          {anzeigen.ausdauer && <Ausdaueranzeige ausdauer={ausdauer} />}
          {(KAMPFPLATZ || weltKampf) && !ohneHud && <Kampfanzeige stand={kampfStand} />}

          {/* Gleitflug. Nur sichtbar, solange er läuft — eine Anzeige, die immer
              da ist, erklärt nichts über einen Zustand, den man ohnehin spürt.
              Das Verhältnis steht dabei, weil es die einzige Zahl ist, aus der
              sich abschätzen lässt, ob der nächste Grat noch zu erreichen ist. */}
          {gleitet && anzeigen.gleitflug && (
            <div style={{
              position: 'absolute', top: 12, left: '50%', transform: 'translateX(-50%)',
              background: '#131c19cc', border: '1px solid #3fd9a0', borderRadius: 4,
              color: '#3fd9a0', padding: '4px 12px', font: '12px/1.3 system-ui, sans-serif',
              letterSpacing: '.06em', pointerEvents: 'none',
            }}>
              GLEITFLUG · {GLEIT_VERHAELTNIS}:1 · tippen zum Einklappen
            </div>
          )}

          {/* Bestehende Reitprobe für alte Spielstände. */}
          {REITPROBE && reittierKandidat && (
            <button onClick={() => setImSattel(v => !v)} style={{
              position: 'fixed', right: 8, bottom: 'calc(env(safe-area-inset-bottom, 8px) + 34px)',
              zIndex: 12, minHeight: 34, padding: '0 12px', borderRadius: 8, fontSize: 11,
              background: '#131c19cc', border: `1px solid ${imSattel ? '#3fd9a0' : '#2a3632'}`,
              color: imSattel ? '#3fd9a0' : '#9fb0a8',
            }}>
              {imSattel ? 'absitzen' : `${reittierKandidat.name} reiten`}
            </button>
          )}

          {/* Ein Fundstück. Keine Karte, kein Log-Eintrag, kein Haken — man liest es
              und geht weiter. Die Leseliste steht im Beutel, falls jemand zurückwill. */}
          {fragment && FRAGMENTE.get(fragment) && (
            <div onClick={() => setFragment(null)} style={{
              position: 'fixed', inset: 0, zIndex: 30, display: 'grid', placeItems: 'center',
              background: '#0a0f0dcc', padding: 24,
            }}>
              <div style={{
                maxWidth: 420, background: '#131c19', border: '1px solid #2a3632',
                borderRadius: 12, padding: '18px 20px',
              }}>
                <div style={{ color: '#9db0a6', fontSize: 15, fontWeight: 600, marginBottom: 10 }}>
                  {FRAGMENTE.get(fragment)!.titel}
                </div>
                <div style={{ color: '#8b9a93', fontSize: 14, lineHeight: 1.6 }}>
                  {FRAGMENTE.get(fragment)!.text}
                </div>
                <div style={{ color: '#5c6b64', fontSize: 11, marginTop: 14, textAlign: 'right' }}>
                  {gelesen.size} von {FRAGMENTE.size} Fundstücken · tippen zum Weitergehen
                </div>
              </div>
            </div>
          )}

          {/* Menüknopf. Oben links, gross (44 px) und mit Abstand zum Rand: Die
              linke Bildhälfte ist der virtuelle Stick (`steuerung.ts`), und ein
              Knopf, den man beim Loslaufen trifft, wäre schlimmer als keiner.
              Oben wischt der Daumen nicht. */}
          {!ohneHud && (
            <button onClick={() => setMenueOffen(true)} aria-label="Menü" style={{
              position: 'fixed', top: 'calc(env(safe-area-inset-top, 8px) + 4px)', left: 8,
              zIndex: 20, width: 44, height: 44, borderRadius: 10,
              display: 'grid', placeItems: 'center', gap: 0,
              background: '#131c19cc', border: '1px solid #2a3632', color: '#9fb0a8',
            }}>
              <span style={{ display: 'block', lineHeight: 0 }}>
                {[0, 1, 2].map(i => (
                  <span key={i} style={{
                    display: 'block', width: 17, height: 2, borderRadius: 1,
                    background: '#9fb0a8', marginTop: i ? 4 : 0,
                  }} />
                ))}
              </span>
            </button>
          )}

          {GALERIE && <GalerieLeiste />}
          {stand && (editorOffen || (!stand.held && !MESSADRESSE) || HELD_EDITOR) && (
            <HeldEditor start={stand.held} onFertig={w => {
              setzeHeldWahl(w);
              setEditorOffen(false);
              setStand(alt => { if (!alt) return alt; const neu = { ...alt, held: w }; void speichereStand(neu); return neu; });
            }} onGalerie={w => {
              // D187: Wahl sichern, dann in die Galerie (Übungsplatz, friedlich, führt sich selbst vor).
              setzeHeldWahl(w);
              void speichereStand({ ...stand, held: w }).then(() => { location.search = '?kampf=wegelagerer&galerie=1&zoom=0.55&zeit=0.42'; });
            }} />
          )}

          {/* Ort in Reichweite. Ein Knopf, kein Automatismus — siehe `Orte` in der Szene. */}
          {ortNah && !ortOffen && !ohneHud && ortVon(ortNah) && (
            <button onClick={() => oeffneOrt(ortNah)} style={{
              position: 'fixed', left: '50%', transform: 'translateX(-50%)',
              bottom: 'calc(env(safe-area-inset-bottom, 8px) + 76px)', zIndex: 20,
              minHeight: 40, padding: '0 18px', borderRadius: 9, fontSize: 13,
              background: '#131c19ee', border: '1px solid #3fd9a0', color: '#3fd9a0',
            }}>
              {ortVon(ortNah)!.art === 'zuflucht' ? 'Rasten' : 'Ansprechen'}
            </button>
          )}

          {innenOrt?.innen && <Stube ort={innenOrt} tageszeit={tageszeit} />}
          {ortOffen && ortVon(ortOffen) && (
            <Ortsfenster
              ort={ortVon(ortOffen)!}
              innen={drinnen}
              auftraege={beiGeber(angeboten, ortOffen, stand.auftraege, taten)}
              onRasten={raste}
              onAnnehmen={nimmAuftrag}
              onAbholen={holeAuftrag}
              beutel={stand.beutel}
              waffenStufen={stand.waffenStufen ?? KEINE_STUFEN}
              onSchmiede={schmiede}
              abends={tageszeit >= 0.74 || tageszeit < 0.2}
              kopfgeld={ortOffen === 'dorf-wirt' ? lager.map(l => {
                const p = spielerRef.current?.position;
                const d = p ? Math.hypot(l.x - p.x, l.z - p.z) : 0;
                const himmel = p ? ['Norden', 'Nordosten', 'Osten', 'Südosten', 'Süden', 'Südwesten', 'Westen', 'Nordwesten'][
                  Math.round(((Math.atan2(l.x - p.x, -(l.z - p.z)) * 180 / Math.PI + 360) % 360) / 45) % 8] : '';
                const offen = lagerOffen(stand, l.id);
                return {
                  name: l.name,
                  stand: offen ? `gemeldet · ${Math.round(d / 50) * 50} m ${himmel}` : 'ruhig — für den Moment',
                  beute: Object.entries(l.beute).map(([g, n]) => `${GEGENSTAENDE.get(g)?.name ?? g} ×${n}`).join(', '),
                };
              }) : undefined}
              onSchliessen={() => setOrtOffen(null)}
            />
          )}

          {/* Der Bosskampf startet nicht von selbst. Wer im Vorbeigehen in einen
              Regenten läuft, erlebt keinen Höhepunkt, sondern einen Unfall. */}
          {/* Nach dem Sieg (D240): Reinkulturen einsetzen. Der Ort bleibt, die Figur ist weg. */}
          {regentNah && stand.besiegt.includes(`regent:${REGENT_ID}`) && REGENTEN.get(REGENT_ID) && (() => {
            const r = REGENTEN.get(REGENT_ID)!;
            const heil = { regenten: stand.regenten, geheilt: stand.geheilt ?? [], beutel: stand.beutel };
            const lage = heillage(r, heil);
            const fehlt = fehlende(r, heil).map(id => GEGENSTAENDE.get(id)?.name ?? id);
            return (
              <div style={{
                position: 'fixed', left: '50%', transform: 'translateX(-50%)',
                bottom: 'calc(env(safe-area-inset-bottom, 8px) + 76px)', zIndex: 20,
                background: '#131c19ee', border: '1px solid #2a3632', borderRadius: 10,
                padding: '10px 14px', display: 'flex', flexDirection: 'column',
                alignItems: 'center', gap: 8, maxWidth: '86vw',
              }}>
                <div style={{ color: '#3fd9a0', fontSize: 13, fontWeight: 600 }}>
                  {lage === 'geheilt' ? 'Das Tal ist geheilt' : 'Das Protokoll des Flussvaters'}
                </div>
                <div style={{ color: '#7d8b85', fontSize: 11, textAlign: 'center' }}>
                  {lage === 'geheilt' ? 'Das Wasser läuft wieder. Hier ist nichts mehr zu tun.'
                    : lage === 'bereit' ? 'Alle drei Reinkulturen sind dabei.'
                    : `Es fehlt noch: ${fehlt.join(', ')}.`}
                </div>
                {lage === 'bereit' && (
                  <button onClick={setzeReinkulturenEin} style={{
                    minHeight: 40, padding: '0 20px', borderRadius: 9, fontSize: 13,
                    background: 'transparent', border: '1px solid #3fd9a0', color: '#3fd9a0',
                  }}>Reinkulturen einsetzen</button>
                )}
              </div>
            );
          })()}

          {regentNah && !stand.besiegt.includes(`regent:${REGENT_ID}`) && (
            <div style={{
              position: 'fixed', left: '50%', transform: 'translateX(-50%)',
              bottom: 'calc(env(safe-area-inset-bottom, 8px) + 76px)', zIndex: 20,
              background: '#131c19ee', border: '1px solid #2a3632', borderRadius: 10,
              padding: '10px 14px', display: 'flex', flexDirection: 'column',
              alignItems: 'center', gap: 8, maxWidth: '86vw',
            }}>
              <div style={{ color: '#c4553f', fontSize: 13, fontWeight: 600 }}>
                {REGENTEN.get(REGENT_ID)?.name}
              </div>
              <div style={{ color: '#7d8b85', fontSize: 11, textAlign: 'center' }}>
                Das Wasser steht. Er wartet nicht, aber er kommt auch nicht.
              </div>
              <button onClick={() => {
                regentenTeam();
                setRegentenvorbereitung(false);
                const r = baueRegent(REGENT_ID);
                if (REGENT_PHASE > 0) r.kp = kpVorPhase(r, REGENT_PHASE);
                setRegentKampf(r);
              }} style={{
                minHeight: 40, padding: '0 20px', borderRadius: 9, fontSize: 13,
                background: 'transparent', border: '1px solid #c4553f', color: '#c4553f',
              }}>Stellen</button>
              {!regentenvorbereitung && <button onClick={() => {
                regentenTeam();
                setRegentenvorbereitung(true);
              }}>Regentenkampf vorbereiten</button>}
            </div>
          )}

          {regentenvorbereitung && <button onClick={() => setRegentenvorbereitung(false)}
            style={{position: 'fixed', left: 8, bottom: 72, zIndex: 21}}>Regentenvorbereitung beenden</button>}
          <div style={{
            position: 'fixed', left: 8, bottom: 'calc(env(safe-area-inset-bottom, 8px) + 34px)',
            display: 'flex', flexDirection: 'column', gap: 3, zIndex: 10, pointerEvents: 'none',
          }}>
            {/* Beutel draussen: Was drin ist, und ob es sich lohnt stehenzubleiben. */}
            {anzeigen.beutel && Object.entries(stand.beutel).filter(([, n]) => n > 0).length > 0 && (
              <div style={{
                fontFamily: 'ui-monospace, monospace', fontSize: 10, color: '#6f8079',
                background: '#0d121099', padding: '2px 6px', borderRadius: 5, marginTop: 2,
              }}>
                {Object.entries(stand.beutel).filter(([, n]) => n > 0)
                  .map(([id, n]) => `${GEGENSTAENDE.get(id)?.name ?? id} ×${n}`).join(' · ')}
              </div>
            )}
          </div>

          {hinweis && !ohneHud && (anzeigen.hinweise || uebergang?.text === hinweis) && (
            <div onClick={() => setHinweis(null)} style={{
              position: 'fixed', top: 'calc(env(safe-area-inset-top, 8px) + 44px)',
              left: '50%', transform: 'translateX(-50%)', zIndex: 20,
              background: '#131c19ee', border: '1px solid #2a3632', borderRadius: 8,
              padding: '7px 12px', color: '#3fd9a0', fontSize: 12, maxWidth: '80vw',
            }}>{hinweis}
              {uebergang?.text === hinweis && (
                <button onClick={e => { e.stopPropagation(); geheHinueber(uebergang.nach); }} style={{
                  display: 'block', margin: '6px auto 0', background: '#1d2a26', color: '#3fd9a0',
                  border: '1px solid #3fd9a0', borderRadius: 6, padding: '4px 10px', fontSize: 12,
                }}>Hinüber ins {REGIONEN.get(uebergang.nach)?.name ?? uebergang.nach}</button>
              )}
            </div>
          )}

          {anzeigen.messung && <Messanzeige quelle={messquelle} umschalten={() => setSchalterOffen(o => !o)} />}

          {/* Qualitätsschalter liegen jetzt hinter der Messanzeige: Sie sind ein
              Diagnosewerkzeug, kein Teil des Spiels — siehe Ledger G-20. */}
          {schalterOffen && (
            <div style={{
              position: 'fixed', bottom: 'calc(env(safe-area-inset-bottom, 8px) + 30px)',
              left: 0, right: 0, display: 'flex', gap: 6, justifyContent: 'center',
              flexWrap: 'wrap', zIndex: 10,
            }}>
              {([
                ['Pixel 1x', () => setQualitaet(q => ({ ...q, dpr: 1 })), qualitaet.dpr === 1],
                ['1,5x', () => setQualitaet(q => ({ ...q, dpr: 1.5 })), qualitaet.dpr === 1.5],
                ['2x', () => setQualitaet(q => ({ ...q, dpr: 2 })), qualitaet.dpr === 2],
                ['Schatten', () => setQualitaet(q => ({ ...q, schatten: !q.schatten })), qualitaet.schatten],
                ['Gras aus', () => setQualitaet(q => ({ ...q, gras: q.gras === 0 ? 1 : 0 })), qualitaet.gras === 0],
                ['Weit', () => setQualitaet(q => ({ ...q, weite: q.weite > 1 ? 1 : WEITE_WEIT })), qualitaet.weite > 1],
              ] as [string, () => void, boolean][]).map(([text, klick, an]) => (
                <button key={text} onClick={klick} style={{
                  minHeight: 30, padding: '3px 9px', borderRadius: 7, fontSize: 11,
                  background: an ? '#1f2b27' : 'transparent',
                  border: '1px solid #2a3632', color: an ? '#3fd9a0' : '#7d8b85',
                }}>{text}</button>
              ))}
            </div>
          )}

          {anzeigen.tastenhilfe && <div style={{
            position: 'fixed', bottom: 'calc(env(safe-area-inset-bottom, 8px) + 8px)', left: 0, right: 0,
            textAlign: 'center', pointerEvents: 'none', zIndex: 10,
            color: '#5c6b64', fontSize: 11, letterSpacing: 0.2,
          }}>
            links halten = gehen · rechts halten = umsehen · rechts tippen = springen · dem Pfeil folgen
          </div>}
        </>
      )}

      {/* D573: ein Menü (Heft · Karte · Beutel · System) — Esc/Start öffnet es auf System (die Pause aus D571),
          der Menüknopf auf der Karte. Über allem, auch über dem Kampf. Neu aufgebaut, wenn aus dem offenen Menü
          eine Pause wird (z. B. Kontextverlust im Menü), damit es nicht in der Schliess-Blende hängen bleibt. */}
      {menueSichtbar && (
        <Menue
          key={menueOffen ? 'menue' : 'pause'}
          start={menueOffen ? (HEFT_PROBE ? 'heft' : 'karte') : 'system'}
          zustand={phase}
          kann={phase.phase !== 'pausiert' || fortsetzbar(phase)}
          ort={[REGION.name, ortNah ? ortVon(ortNah)?.name : undefined].filter(Boolean).join(' · ')}
          region={REGION.name}
          tageszeit={tageszeitName(tageszeit, TAGESZEITEN)}
          imKampf={imKampf || !!weltKampf}
          onFigur={imKampf ? undefined : () => { setMenueOffen(false); if (phase.phase === 'pausiert') meldePhase({ art: 'fortsetzen' }); setEditorOffen(true); }}
          richtung={stand.richtungskampf !== false}
          onRichtung={an => { const neu = { ...stand, richtungskampf: an }; setStand(neu); void speichereStand(neu); }}
          welt={welt}
          beutel={stand.beutel}
          fragmente={HEFT_PROBE ? heftProbe.fragmente : stand.fragmente}
          besuchteOrte={HEFT_PROBE ? heftProbe.orte : stand.orte}
          auftraege={HEFT_PROBE ? heftProbe.auftraege : stand.auftraege}
          linien={HEFT_PROBE ? heftProbe.linien : stand.linien}
          heftGesehen={HEFT_PROBE ? undefined : stand.heftGesehen}
          onHeftGesehen={HEFT_PROBE ? undefined : merkeHeftGesehen}
          spieler={[spielerRef.current?.position.x ?? 0, spielerRef.current?.position.z ?? 0]}
          ziel={auftragsziel}
          onSchliessen={() => { setMenueOffen(false); if (phase.phase === 'pausiert') meldePhase({ art: 'fortsetzen' }); }}
          onZumTitel={() => {
            // Nie im Kampf, nie bei Messadressen (die setzen die Figur von Hand ab, D415).
            if (!kampfLaeuftRef.current && !MESSADRESSE) sichereStillRef.current?.();
            try { sessionStorage.setItem(TITEL_MERKER, '1'); } catch { /* ohne Speicher: neu laden ohne Titel */ }
            // Kurz warten, damit das Schreiben des Stands (IndexedDB) vor dem Neuladen fertig ist.
            setTimeout(() => location.reload(), 300);
          }}
          onBeenden={() => { const g = !kampfLaeuftRef.current && !MESSADRESSE; if (g) sichereStillRef.current?.(); setSchluss({ gesichert: g }); }}
        />
      )}
      {titelOffen && (
        <Titel ort={[REGION.name, ortNah ? ortVon(ortNah)?.name : undefined].filter(Boolean).join(' · ')}
          stand={tageszeitName(tageszeit, TAGESZEITEN)} laedt={!geladen} onFortsetzen={() => setTitelOffen(false)} />
      )}
      {schluss && <Schluss gesichert={schluss.gesichert} onWeiter={() => setSchluss(null)} />}
    </>
  );
}

/** D573: alle Anzeigen aus, solange das Menü offen ist. */
const KEINE_ANZEIGEN: Anzeigen = { ausdauer: false, witterung: false, hinweise: false, beutel: false, gleitflug: false,
  daumen: false, tageszeit: false, bildrate: false, messung: false, tastenhilfe: false };

const Hinweis = ({ text }: { text: string }) => (
  <div style={{ display: 'grid', placeItems: 'center', height: '100%', padding: 24,
                textAlign: 'center', color: '#7d8b85', fontSize: 14 }}>{text}</div>
);

createRoot(document.getElementById('app')!).render(<StrictMode><App /></StrictMode>);

/**
 * D188: Leiste der Galerie — Waffe wählen, Ansicht schalten, Vorführung an/aus, zurück ins Spiel.
 * Die Knöpfe drücken dieselben Tasten wie die Tastatur (ein Weg, keine Sonderlogik im Kampf).
 */
function GalerieLeiste() {
  const [auto, setAuto] = useState(galerieAuto.an);
  const taste = (code: string) => {
    window.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true }));
    setTimeout(() => window.dispatchEvent(new KeyboardEvent('keyup', { code, bubbles: true })), 70);
  };
  const k = (aktiv = false): React.CSSProperties => ({
    minHeight: 40, padding: '6px 12px', borderRadius: 8, font: '500 13px system-ui', cursor: 'pointer',
    background: aktiv ? '#5a4a2c' : 'rgba(20,24,22,0.8)', color: '#e8e2d2', border: '1px solid #6d6552',
  });
  return (
    <div style={{ position: 'fixed', right: 12, top: 70, zIndex: 30, display: 'flex', flexDirection: 'column', gap: 6 }}>
      <div style={{ color: '#e8e2d2', font: '600 13px system-ui', textShadow: '0 1px 2px #000' }}>Galerie</div>
      {([['Digit1', 'Klinge'], ['Digit2', 'Axt'], ['Digit3', 'Speer']] as const).map(([c, t]) => (
        <button key={c} style={k()} onClick={() => { galerieAuto.an = false; setAuto(false); taste(c); }}>{t}</button>))}
      <button style={k()} onClick={() => taste('KeyJ')}>Leichter Schlag</button>
      <button style={k()} onClick={() => taste('KeyI')}>Schwerer Schlag</button>
      <button style={k()} onClick={() => taste('KeyC')}>Ansicht wechseln</button>
      <button style={k(auto)} onClick={() => { galerieAuto.an = !galerieAuto.an; setAuto(galerieAuto.an); }}>
        Vorführung {auto ? 'an' : 'aus'}</button>
      <button style={k()} onClick={() => { location.search = ''; }}>Zurück ins Spiel</button>
    </div>
  );
}
