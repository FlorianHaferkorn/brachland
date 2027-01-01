import { STAND_AN } from './bewohner/standhaltung.js';
import { PHYSIK_AKTIV, SONNENSTAND_AN } from './engine/physik.js';
import { beutellast } from './spieler/wegphysik.js';
import { torfstadelWandel } from './spiel/torfstadel-wandel.js';
import { fahlmoosRueckmeldungAmOrt } from './spiel/fahlmoos-rueckmeldung.js';
import type { Platzwechsel } from './spiel/spielplatz.js';
import { fahlmoosHeilhinweis } from './spiel/fahlmoos-heilweg.js';
import { mooruebergang } from './spiel/mooruebergang.js';
import { fahlmoosKapitelweg } from './spiel/fahlmoos-kapitelweg.js';
import { fahlmoosHeimwegVorOrt, fahlmoosNordhangweg } from './spiel/fahlmoos-wegtext.js';
import { fahlmoosAnkunftshinweis } from './spiel/fahlmoos-einstieg.js';
import type { Hauspaket } from './scenes/Hausmodell.js';
import { ORTSPARAMETER } from './spiel/zielort.js';
import { leseGeraet, pixeldichteFuer } from './spiel/qualitaetsvorschlag.js';
import { lazy, Suspense, StrictMode, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { createRoot } from 'react-dom/client';
import * as THREE from 'three';
import { entpackeWelt, type Weltdaten } from './world/osm.js';
import { holeWeltdaten } from './world/weltladen.js';
import type { Fernland } from './world/fernland.js';
import { FERNRING_AN, FLUT_AN, MILBINGERFERN_AN } from './world/echt.js';
import { RegionsSzene, ORT_AB, REGENT_AB, TAGESZEITEN, QUALITAET_STANDARD,
         type Messwerte, type Qualitaet, type Naehe } from './scenes/RegionsSzene.js';
import { WEITE_WEIT } from './scenes/sichtweiten.js';
import { Wetterzeile, Witterung } from './ui/Witterung.js';
import { Spielerwerte } from './ui/Spielerwerte.js';
import './ui/Spielerwerte.css';
import { SchlankeAnzeige } from './ui/SchlankeAnzeige.js';
import { SCHLANK } from './ui/schlankeSicht.js';
import './ui/Weltoberflaeche.css';
import { Untertitel } from './ui/Untertitel.js';
import { taktUmwelt } from './ton/umwelt.js';
import './ui/Spielmenue.css';
import { Kampfanzeige, type KampfStand } from './ui/Kampfanzeige.js';
import { Stockanzeige } from './ui/Stockanzeige.js';
import { FundtextEingabe } from './ui/fundtextEingabe.js';
import { TUERAKTION, AKTIONSBLICK_AN, type NaheAktion } from './spieler/aktionsblick.js';
import { abgeschaltet } from './scenes/abschalter.js';
import { bindeReitprobe, type Stoecke } from './spieler/steuerung.js';
import { AUSDAUER_MAX, neueAusdauer, type Ausdauer } from './spieler/ausdauer.js';
import type { Vorkommen } from './world/vorkommen.js';
import { KREATUREN, REGENTEN, REGENTENKAEMPFE, MOVES, GEGENSTAENDE, BEWOHNER, FRAGMENTE, FUNDTEXTE, ORTE, AUFTRAEGE, STREUNENDE, REGIONEN, WANDERFIGUREN, ENDEN, STUECK,
         REVIERWELT, REVIERREGELN, baueKaempfer, baueRegent, regentOrt, nachMetern, regionsMasse, ausKaempferId } from './data/inhalte.js';
import { NARBE, type Ort } from './data/schema.js';
import { stationstext, stationVon } from './spiel/wanderfiguren.js';
import { MULDE_ANFANG, muldenschritt, stueckausgang, stueckstimme, stuecktiere } from './spiel/stueck.js';
import { benutzeEimer, EIMERWORT } from './spieler/benutzeEimer.js';
import { endenAktiv, endenlage, entscheidungReif } from './spiel/enden.js';
import { Abspann } from './ui/Abspann.js';
import { auftragstiereAus, brueckeAktiv, giltAuftrag, wirdGereinigt } from './spiel/aufnahmebruecke.js';
import { auftragstatenAus, tatenAus } from './spiel/auftragstaten.js';
import { nordhangMolche, fahlmoosMolchhinweis, istZugvorkommen, molchweg, reviereBeiRast } from './spiel/fahlmoos-zuwanderung.js';
import { ladungNachRast, unberuehrtAnteilVon, vermerkeBegegnung, type Begegnung } from './spiel/reviere.js';
import { Ortsfenster } from './ui/Ortsfenster.js';
import './ui/schrift.js';
import { hatEinblick, OBERFLAECHE, ORTSBLICK, verdecktWelt, wirksameRaumart } from './ui/oberflaeche.js';
import { saalgangAn } from './world/saalgang.js';
import { Einblick } from './ui/einblick.js';
import { mitPlatzvorschau, uebernimmSpielzeit } from './ui/Spielbildspeicher.js';
import { vermerkeWeg } from './ui/kartendruck.js';
import { Bemerkung, Gespraech } from './ui/Gespraech.js';
import { benutzeBewohner, mitUhr, schlafe, SPIELUHR_AN, stelleUhr, UHR } from './bewohner/benutzeBewohner.js';
import { BEWOHNER_AN, LAGE } from './bewohner/gang.js';
import { TAG_SEKUNDEN, type Warteziel } from './bewohner/uhr.js';
import { OrtsEingabe, ortsFokus, ortsTastenhinweis } from './ui/ortsEingabe.js';
import { Ankunftsblende } from './ui/Ankunftsblende.js';
import { ANKUNFTSBLENDE } from './scenes/ankunftsblende.js';
import { Ladebild, Ladegrund } from './ui/Ladebild.js';
import { Aufwachdialog } from './ui/Aufwachdialog.js';
import { starteAufwachPad } from './ui/aufwachbedienung.js';
import { planeMeldungsende } from './ui/rastmeldung.js';
import { ReiseEingabe, ortsOderReiseknopf, sichtbaresReiseangebot, type Reiseangebot } from './ui/reiseEingabe.js';
import { Reisedialog } from './ui/Reisedialog.js';
import { RegentenDialog } from './ui/RegentenDialog.js';
import { RegentenPad } from './ui/regentenPad.js';
import { REGENTENAKTIONEN, RegentenEingabe, regentenAktionen, type Regentenaktion, type RegentenAuswahl } from './ui/regentenEingabe.js';
import { bautVorDerTuer, ladeStubeVor, Stube } from './ui/Stube.js';
import { beiGeber, holeAb, nimmAn } from './spiel/auftraege.js';
import { auftragsmarke, beimGeber } from './spiel/auftragspeilung.js';
import { protokollAmRegenten, protokollNachAnsprache } from './spiel/regentenprotokoll.js';
import { fehlende, regentAbgeschlossen, regentLebt, regentenfortschritt, regentenlage, idAnteil, wildZustand } from './spiel/heilung.js';
import { Menue } from './ui/Menue.js';
import { fokussiereSpielfeld, MenueSchalter } from './ui/menueSchalter.js';
import { besteReittier, REITPROBE, type Reitkandidat } from './spiel/reiten.js';
import { gleiterFrei as gleiterOffen, GLEIT_VERHAELTNIS } from './spieler/gleiten.js';
import { BEWEGUNG } from './spieler/tempo.js';
import { koerperFolge } from './spieler/bewegung.js';
import { ausStand, mitVorrat, sturz, VOLL } from './kampf/lebensvorrat.js';
import { reitsitz } from './world/kreaturgestalt.js';
import { erfahrungAusSieg, gutschrift, mutationBei } from './spiel/fortschritt.js';
import { beute } from './spiel/gegenstaende.js';
import { baueKreaturGeometrie, saatAusId } from './world/kreaturgestalt.js';
import { Kampfbildschirm, type KampfEnde } from './ui/BattleScreen.js';
import type { KaempferBild } from './ui/Kampfbuehne.js';
import { kpVorPhase, type Kaempfer, type Team } from './engine/battle.js';
import { HeldEditor } from './ui/HeldEditor.js';
import { FIGURENEDITOR } from './spieler/figurenwahl.js';
import { GALERIE, galerieAuto } from './kampf/Kampfplatz.js';
import { kampfbau, schmiedeUm, type Umbau } from './spiel/waffenbau.js';
import { bezahle, fasseKern, fassungBei, KEINE_STUFEN, waehleAngebot, WASSERFUNKE } from './spiel/schmiede.js';
import { BUENDEL_AN, falle, hebeAuf, naechstesBuendel, vomTraeger } from './spiel/buendel.js';
import { FUNDE_AN, kleiderfunde, nimmFunde } from './spiel/funde.js';
import { fehlendeWaffen, FUNDWAFFEN_AN, nimmWaffen, uebergabe, waffeInDerNaehe } from './spiel/fundwaffen.js';
import { dauerzehrung, freieEinsicht, griffwerte, kampftechnik, kann, lernbar, lerne, TECHNIKEN_AN } from './spiel/techniken.js';
import { benutzeNaehe } from './ui/benutzeNaehe.js';
import { benutzeTechniken } from './ui/benutzeTechniken.js';
import REINIGEN_ROH from '../content/reinigen.json';
import { ruhelohn, tausche, tauscheBei, TAUSCH_AN } from './spiel/tausch.js';
import { getragen, istTragbar, kleiderlast, Kleidernaesse, kleidungswerte, KLEIDUNG_AN, OHNE_KLEIDUNG, ziehe } from './spiel/kleidung.js';
import { koche, sudeBei, vitalwerte } from './spiel/dauersude.js';
import { SAMMELSTELLEN, passtNoch, pfluecke, stellenIn } from './spiel/kraeuter.js';
import { benutzeKraeuter } from './ui/benutzeKraeuter.js';
import { beigabelage, beigabenIn, gibBei, krautwirkung, ausbauBei, baueAus, FLASCHE_AN, flascheninhalt, nimm, trinke } from './spiel/sudflasche.js';
import { Sudflasche } from './ui/Sudflasche.js';
import { ERLOESEN, nurErloesbar } from './spiel/erloesung.js';
import { textfassung } from './spiel/saetze.js';
import { istKleintier, KLEINTIERE, KLEINTIERE_AN, reinigeKleintier, vertreibeKleintier } from './spiel/kleintiere.js';
import { benutzeKleintier } from './ui/benutzeKleintier.js';
import { CONTROLLER, spielstartAdresse } from './spieler/controller.js';
import { usePadHinweise } from './ui/padHinweise.js';
import { bindePadListe } from './ui/padListe.js';
import { padTaste } from './ui/eingabeart.js';
import { aktionenVon, tastenVon } from './spieler/eingabe.js';
import { MARIONETTE, marionettenLage } from './spiel/befall.js';
import { naechsterLiegender, nimmVomLiegenden } from './spiel/liegende.js';
import { LOHN, LOHN_AN, gleiterNachLohn } from './spiel/regentenlohn.js';
import type { Kammersteuerung } from './ui/Wehrkammer.js';
import { huetteOffen, kammerOffen, nimmSchluessel, SCHIEBERHAUS, SCHIEBERHAUS_AN, schluesselLiegt } from './spiel/schieberhaus.js';
import { istVerhaertet, verhaerteteIn, verhaerteterZu } from './spiel/verhaertete.js';
import { GEGNER_ARTEN, wildbegegnungsArt, type GegnerArt } from './kampf/gegnerregister.js';
import { neuerKampfabschluss, type Kampfabschluss, type Kampfmeldung } from './kampf/kampfabschluss.js';
import { folgenDerBegegnung, materialVonGetoeteten, teileBeute, SCHMIEDE_WAEHRUNG } from './spiel/begegnungen.js';
import { markenFassung, markenLadung } from './spiel/marke.js';
import { setzeHeldWahl, STANDARD_HELD } from './spieler/held.js';
import { setzePlatzvorschau, loescheSpielplatz, beobachteSpeicher, reisebeleg, fremderStand, speicherproblem, aktiverPlatz, wechsleSpielplatz, starteLeerenSpielplatz, ladeStand, schreibeBestaetigt, LEERER_STAND, letzteMeldungen,
         type Spielstand, type TeamEintrag } from './spiel/spielstand.js';
import { MELDUNG_KONTEXT, MELDUNG_KONTEXT_ZURUECK, sollSichern } from './spiel/spielphase.js';
import { benutzeBildrate } from './spiel/bildrate.js';
import { lokaleVorkommenVermerke, vorkommenSaatId } from './world/vorkommen-id.js';
import { ergaenzeOentalProben } from './spiel/oental-probenstand.js';
import { baueLernbogen } from './spiel/lernbogen.js';
import { WETTER, type Lehrwege } from './spiel/wetter.js';
import lernwerte from '../content/strecken/weg-nach-brannburg/lernbogen.json';
import { WEG, istErsterLehrfund, lehrankunft, lehrbeginn } from './spiel/lehrstrecke.js';
import { entnimmTauchzeug, TAUCHZEUG_ENTNOMMEN, tauchzeugSpind } from './spiel/tauchzeug-spind.js';
import { oentalWegtext } from './spiel/oental-wegtext.js';
import { inReichweite, wehrhinweis, wehrsieg } from './spiel/wehrsieg.js';
import { neuerGurt } from './kampf/geraeteeinsatz.js';
import { GERAETEPROBE, AKTIVE_REGION, AUSRUESTUNG_AN, WETTER_AN, WAFFENBAU_AN, KAMPFPROBE, adresseFuer, ankunft, inRegion, nachbarAn, type Seite, schalterAn, vorgabeAn, musterhausRunde } from './spiel/region.js';
import { Tauchanzeige } from './ui/Tauchanzeige.js';
import { neueTauchluft, type Tauchlage } from './spieler/tauchen.js';
import { neueRastschreibung, uebernimmRastErholung } from './spiel/rastschreibung.js';

import {
  adresspfad, neueNavigationskennung, abreiseNachSchreibungen, pruefeReise, entwerteReise, seitennavigation,
  aufwachenImVerlauf, vermerkeReise, verlaufFuerAnkunft, verlaufFuerAufwachen, verlaufOhneAufwachen,
} from './spiel/wiederaufnahme.js';

function aufwachpunkt(ort: Ort, bbox: Weltdaten['bbox']): [number, number, number] {
  const [x, z] = nachMetern(ort.ort, bbox);
  const [ax, az] = ort.aufwachen ?? [2, 2];
  return [x + ax, z + az, Math.atan2(ax, az)];
}

if (OBERFLAECHE) setzePlatzvorschau({ lade: uebernimmSpielzeit, schreibe: mitPlatzvorschau });

const schreibeImDokument = neueRastschreibung((stand, opt) =>
  seitennavigation.darfSchreiben() ? schreibeBestaetigt(stand, opt) : Promise.resolve(false));
let letzteSchreibung = Promise.resolve();
const speichereImDokument: typeof schreibeImDokument = (...auftrag) => {
  if (!seitennavigation.darfSchreibauftragAnnehmen()) return Promise.resolve();
  letzteSchreibung = schreibeImDokument(...auftrag);
  return letzteSchreibung;
};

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
/** Woraus Einsicht entsteht (D909). */
const EINSICHTQUELLEN = { auftraege: AUFTRAEGE, regionen: [...REGIONEN.values()] };
const REGENTENTEXTE = REGENTEN.get(REGENT_ID)?.ortstexte;
// Seitlich bleibt die Blickachse auf den Regenten frei.
const REGENTENKARTE = {
  position: 'fixed', right: 'max(16px, env(safe-area-inset-right, 0px))',
  bottom: 'calc(env(safe-area-inset-bottom, 8px) + 76px)', zIndex: 20,
  padding: 14, display: 'flex', flexDirection: 'column', gap: 9,
  width: 'min(265px, 72vw)', maxHeight: 'calc(100dvh - 100px)',
  overflowY: 'auto', textAlign: 'center',
} as const;
/** Was in dieser Region streift, liegt und wohnt. Alles andere steht in fremden Metern. */
const HIESIGE_KREATUREN = STREUNENDE.filter(k => REGION?.kreaturen.includes(k.id));
const HIESIGE_FRAGMENTE = inRegion(FRAGMENTE.values(), AKTIVE_REGION);
const HIESIGE_ORTE = inRegion(ORTE.values(), AKTIVE_REGION);
const HIESIGE_AUFTRAEGE = inRegion(AUFTRAEGE, AKTIVE_REGION);
const HIESIGE_WANDERFIGUREN = inRegion(WANDERFIGUREN, AKTIVE_REGION);
const AUFNAHMEBRUECKE = brueckeAktiv(typeof location === 'undefined' ? '' : location.search);
/** D801: Ort der Entscheidung, Vorgabe aus (`content/enden.json` `aktiv`, zur Probe `?enden=1`). */
const ENDORT: Ort | null = endenAktiv(ENDEN, typeof location === 'undefined' ? '' : location.search) && ENDEN.ort.region === AKTIVE_REGION
  ? { id: ENDEN.ort.id, region: ENDEN.ort.region, art: 'bewohner', name: ENDEN.ort.name, ort: ENDEN.ort.ort, blick: ENDEN.ort.blick, text: ENDEN.ort.still } : null;
/** D1786: Tür der Hütte am Wehr. Kein Ort im Register, sie steht weder auf der Karte noch im Heft. */
const SCHIEBERORT: Ort | null = SCHIEBERHAUS_AN && AKTIVE_REGION === SCHIEBERHAUS.region
  ? { id: SCHIEBERHAUS.id, region: SCHIEBERHAUS.region, art: 'bewohner', name: SCHIEBERHAUS.name, ort: FRAGMENTE.get(SCHIEBERHAUS.fund)!.ort, text: SCHIEBERHAUS.zu.text } : null;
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
const KAMPF_LISTE = (KAMPF_PARAM ?? '').split(',').filter((a): a is GegnerArt => (GEGNER_ARTEN as readonly string[]).includes(a));
// `?kampf=rudel` (D172): drei Wölfe — sie stellen die Spielerin von mehreren Seiten.
const RUDEL = KAMPF_PARAM === 'rudel';
const KAMPFPLATZ = KAMPF_PARAM === '1' || RUDEL || KAMPF_LISTE.length > 0;
const KAMPF_AUFSTELLUNG: readonly GegnerArt[] = RUDEL ? ['wolf', 'wolf', 'wolf']
  // D791: Eine Wachlinie steht allein an ihrem Posten.
  : !KAMPFPROBE && KAMPF_LISTE.length === 1 && KAMPF_LISTE[0] !== 'wachwolf' ? [KAMPF_LISTE[0], KAMPF_LISTE[0]]
  : KAMPF_LISTE.length > 0 ? KAMPF_LISTE.slice(0, 3) : ['keiler', 'grathorn'];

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
/** D1577: Fundstücke der Probe ergänzen die regulären Funde. */
const FUNDLISTE = AUSRUESTUNG_AN ? [...FRAGMENTE.values(), ...kleiderfunde(FRAGMENTE, GEGENSTAENDE.values())]
  : WAFFENBAU_AN && !FUNDE_AN ? [...FRAGMENTE.values()].filter(f => f.fund && GEGENSTAENDE.get(f.fund.gegenstand)?.wirkung.art === 'material')
  : undefined;
/** D906: Kleidung tauscht nur, wer sie auch tragen kann. */
const istOhneWirkung = (g: string) => GEGENSTAENDE.get(g)?.wirkung.art === 'zeug' && !(KLEIDUNG_AN && istTragbar(g, GEGENSTAENDE));
const LERNSTICK: Record<string, string> = {
  links: 'LS ←', rechts: 'LS →', vor: 'LS ↑', zurueck: 'LS ↓',
  drehen_links: 'RS ←', drehen_rechts: 'RS →', linie_unten: 'RS ↓',
};
const MESSADRESSE = ['absetzen', 'kampf', 'stimmung', 'kamera', 'zeit', 'ansicht', 'regent'].some(k => ORTSPARAMETER.has(k));
/** `?waffenstufe=3`: beide Waffen auf dieser Stufe (Messlauf, D178). */
const WAFFENSTUFE_PROBE = (() => { const w = new URLSearchParams(location.search).get('waffenstufe'); return w === null ? undefined : { klinge: Number(w), axt: Number(w), speer: Number(w) }; })();
/** Länge eines Spieltags in Sekunden (D178): 24 Minuten, ein Abend dauert damit gut 5. */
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
/** D1786: lädt erst mit der offenen Tür. */
const ladeWehrkammer = () => import('./ui/Wehrkammer.js');
const Wehrkammer = lazy(ladeWehrkammer);
const Figureneditor = FIGURENEDITOR ? lazy(() => import('./ui/Figureneditor.js')) : HeldEditor;
const HELD_EDITOR = new URLSearchParams(location.search).get('held') === 'editor';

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

interface Umweltniederlage {
  zusatz: string;
  ersatztext: string;
}

/** D898: Verhärtete an festen Plätzen. Ihre Härtlinge bezahlen die dritte Stufe (D1577). */
const VERHAERTETE = (WAFFENBAU_AN || AUSRUESTUNG_AN || schalterAn('verhaertete')) ? verhaerteteIn(AKTIVE_REGION)
  // D1803: Der Gleiter liegt beim Grathorn am Quelltopf, also muss es dort stehen.
  : LOHN_AN ? verhaerteteIn(AKTIVE_REGION).filter(v => v.id === LOHN.gleiter.von) : [];

/** D1802: Rettet die Marke dieses Tier noch, oder erlöst sie es nur? */
const erloesbar = (t: { id: string; kreatur: string; mutation?: number }, befallen: boolean) =>
  nurErloesbar({ id: t.id, mutation: t.mutation ?? 0, ursprung: KREATUREN.get(t.kreatur)?.ursprung }, befallen);

/** D905: Regenten im Echtzeitkampf, ohne Tierteam. Vorgabe seit D1363, `?regenten=0` zeigt den alten Rundenkampf. */
const REGENTEN_ECHTZEIT = vorgabeAn('regenten');
const offeneRegentenaktionen = (...a: Parameters<typeof regentenAktionen>) => regentenAktionen(...a).filter(x => !REGENTEN_ECHTZEIT || x !== 'vorbereiten');

interface Weltkampf {
  id: string;
  aufstellung: readonly GegnerArt[];
  beute: Record<string, number>;
  stufe: number;
  nacht: boolean;
  wild?: Vorkommen;
  marionette?: boolean;
  verhaertet?: { leben: number; schaden: number };
  regent?: string;
  wildtierOrt?: readonly [number, number];
  wildplaetze?: readonly { id: string; x: number; z: number }[];
  abschluss: Kampfabschluss;
}

function App() {
  const pad = usePadHinweise();
  const ausweg = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!CONTROLLER || !ausweg.current) return;
    starteAufwachPad(window);
    return bindePadListe(window, ausweg.current);
  });
  const musterbau = useRef<Hauspaket>(undefined);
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
    // Ohne Parameter würde Number(null) den regulären Neubeginn auf Mitternacht setzen.
    const roh = Number(ORTSPARAMETER.get('zeit') ?? (MESSADRESSE ? '0' : '0.26'));
    return Number.isFinite(roh) && roh >= 0 && roh < 1 ? roh : 0.26;
  });
  /**
   * Tageslauf (D178): Die Zeit läuft von selbst — ein Tag dauert `TAG_SEKUNDEN`. Bei Messadressen
   * steht sie (reproduzierbare Bilder), der Knopf neben dem Regler hält sie an.
   * Weitergezählt wird alle 2 s, nicht je Bild: Die Stimmung ändert sich in 2 s um 0,17 % — das
   * sieht niemand, aber ein Rerender je Bild der ganzen App wäre teuer.
   */
  const lichttag = useRef(0);
  const [tageslauf, setTageslauf] = useState(!MESSADRESSE);
  const [messquelle] = useState(neueMessquelle);
  // `?weite=1|1.6|2` (D247): Sichtweite für den Vergleich am M1 vorwählen, ohne das Messmenü.
  const [qualitaet, setQualitaet] = useState<Qualitaet>(() => {
    const w = Number(new URLSearchParams(location.search).get('weite'));
    // `?pixel=1.78`: Bildpunkte je Bildschirmpunkt, 1 bis 2 (D1364). Ohne Angabe 2, auf dem M1 1,5.
    const p = Number(new URLSearchParams(location.search).get('pixel'));
    const vorgabe = { ...QUALITAET_STANDARD, dpr: pixeldichteFuer(leseGeraet(), QUALITAET_STANDARD.dpr) };
    return { ...vorgabe, ...(w > 0 && { weite: w }), ...(p >= 1 && p <= 2 && { dpr: p }) };
  });
  const [schalterOffen, setSchalterOffen] = useState(false);
  // Läuft immer — auch im Kampf, wenn die Szene steht. Der Vergleich beider Zahlen
  // sagt, ob die Grenze in der Szene liegt oder im Gerät.
  const [diagnose, setDiagnose] = useState(MESSADRESSE || ORTSPARAMETER.get('messung') === '1');
  useEffect(() => {
    const umschalten = (e: KeyboardEvent) => {
      if (e.code !== 'F3' || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
      e.preventDefault();
      if (!e.repeat) setDiagnose(an => !an);
    };
    window.addEventListener('keydown', umschalten);
    return () => window.removeEventListener('keydown', umschalten);
  }, []);
  const seite = benutzeBildrate(diagnose);

  const [stand, setStand] = useState<Spielstand | null>(null);
  const tauchluft = useRef(neueTauchluft());
  const hatTauchzeug = (stand?.beutel[BEWEGUNG.kaelte.anzug] ?? 0) > 0;
  const tauchlage = useRef<Tauchlage>('land');
  const speichereStand = useCallback<typeof schreibeImDokument>((s, opt) =>
    speichereImDokument(mitUhr((s.beutel[BEWEGUNG.kaelte.anzug] ?? 0) > 0
      ? { ...s, tauchluft: tauchluft.current } : s), opt), []);
  const [lehrblick, setLehrblick] = useState<number>();
  const [aufwachziel, setAufwachziel] = useState<{ ort: string; region: string } | null>(null);
  const aufwachFahrt = useRef(false);
  const aufwachSperre = useRef(false);
  const [aufwachFehler, setAufwachFehler] = useState(false);
  const [team, setTeam] = useState<Kaempfer[]>([]);
  const [begegnung, setBegegnung] = useState<{ v: Vorkommen; gegner: Kaempfer } | null>(null);
  const [regentKampf, setRegentKampf] = useState<Kaempfer | null>(null);
  const [regentNah, setRegentNah] = useState(false);
  /** D1514: Ein Angebot für Ort oder Fund. Während eines ausstehenden Commits darf
   * der alte Knopf weder mit der Maus noch über die Aktionstaste auslösen. */
  const [nah, setNah] = useState<NaheAktion>(null);
  const letzteWahl = useRef<{ ziel: NaheAktion; marke?: [number, number, number] }>({ ziel: null });
  const meldeWahl = useCallback((ziel: NaheAktion, marke?: [number, number, number]) => {
    letzteWahl.current = { ziel, marke };
    setNah(ziel);
  }, []);
  const eintreten = typeof nah === 'string' && nah.startsWith(TUERAKTION);
  const ortNah = typeof nah === 'string' ? (eintreten ? nah.slice(TUERAKTION.length) : nah) : null;
  /** Offenes Ortsfenster. Getrennt von `ortNah`: Nähe ist kein Grund, etwas aufzumachen. */
  // `?stube=<ortId>` öffnet das Ortsfenster samt Raum gleich beim Start (D242) — zum Ansehen.
  const [ortOffen, setOrtOffen] = useState<string | null>(() => new URLSearchParams(location.search).get('stube'));
  /** D1782: Solange die Kamera in die Wirtsstube blickt und heranfährt, fehlt das Gesprächsfeld. */
  const [einblick] = useState(() => new Einblick());
  const beginneEinblick = (id: string | null) => !!id && hatEinblick(id) && einblick.beginne(UHR.stand, !!matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [blicktHinein, setBlicktHinein] = useState(() => beginneEinblick(ortOffen));
  const [erstsatz, setErstsatz] = useState<string>();
  const ortknopf = useRef<HTMLButtonElement>(null);
  const ortdialog = useRef<HTMLDivElement>(null);
  /** D1786: Räume unter der Hütte am Wehr. Esc und B gehen dort einen Raum zurück. */
  const kammersteuerung = useRef<Kammersteuerung>(null);
  const aufwachdialog = useRef<HTMLDivElement>(null);
  const protokollknopf = useRef<HTMLButtonElement>(null);
  const eimerknopf = useRef<HTMLButtonElement>(null);
  const kleintierknopf = useRef<HTMLButtonElement>(null);
  const buendelknopf = useRef<HTMLButtonElement>(null);
  const krautknopf = useRef<HTMLButtonElement>(null);
  const regentenwahlknopf = useRef<HTMLButtonElement>(null);
  const regentenRueckkehr = useRef(false);
  const [regententasten] = useState(() => new RegentenEingabe());
  const [regentenPad] = useState(() => new RegentenPad());
  const [regentenwahl, setRegentenwahl] = useState<RegentenAuswahl | null>(null);
  const [regentenwahlBereit, setRegentenwahlBereit] = useState(false);
  const reiseknopf = useRef<HTMLButtonElement>(null);
  const reiseRueckkehr = useRef<Reiseangebot | null>(null);
  const [reisetasten] = useState(() => new ReiseEingabe());
  const [reiseanfrage, setReiseanfrage] = useState<Reiseangebot | null>(null);
  const [reiseBereit, setReiseBereit] = useState(false);
  const hinweisfeld = useRef<HTMLDivElement>(null);
  const [reist, setReist] = useState(false);
  const ortRueckkehr = useRef<string | null>(null);
  const [orttasten] = useState(() => new OrtsEingabe());
  /** D1832: Man geht gerade im langen Saal (Vorgabe, aus mit `?saalgang=0`). */
  const saalgehen = useRef(false);
  const bettknopf = useRef<HTMLButtonElement>(null);
  const [ortfokus] = useState(() => ortsFokus(
    () => Array.from((aufwachdialog.current ?? ortdialog.current)
      ?.querySelectorAll<HTMLElement>('button, a[data-aufwachaktion], summary[data-stubensatz]') ?? []),
    () => document.activeElement,
  ));
  /** D864: Weggehen aus einem Gespräch hält das Gedächtnis fest. */
  const gespraechEnde = useRef(() => {});
  const schliesseOrtsfenster = useCallback(() => {
    gespraechEnde.current();
    orttasten.schliesst();
    einblick.beende(); setBlicktHinein(false);
    setOrtOffen(null);
  }, [orttasten, einblick]);
  const endeEinblick = useCallback(() => setBlicktHinein(false), []);
  const schliesseRegentenwahl = useCallback(() => {
    if (!regententasten.abbrechen()) return;
    regentenPad.schliesse();
    orttasten.schliesst();
    setRegentenwahl(null);
  }, [orttasten, regententasten, regentenPad]);
  // Der Wels liegt in der Rinne einige Meter neben dem Kartenpunkt. Anzeige und Bestätigung brauchen denselben Bezug.
  const wehrlager = useRef<readonly [number, number, number] | null>(null);
  const meldeRegentNah = useCallback((nah: boolean, ort: readonly [number, number, number]) => {
    if (KAMPFPROBE && REGENT_ID === 'flussvater') wehrlager.current = nah ? ort : null;
    if (!nah) schliesseRegentenwahl();
    setRegentNah(nah);
  }, [schliesseRegentenwahl]);
  const brichReiseAb = useCallback(() => {
    if (!reisetasten.abbrechen()) return;
    orttasten.schliesst();
    setReiseanfrage(null);
  }, [orttasten, reisetasten]);
  useEffect(() => {
    const zurueck = (e: PageTransitionEvent) => {
      if (!e.persisted || !reisetasten.aktiv()) return;
      reisetasten.zuruecksetzen();
      orttasten.schliesst();
      setReiseanfrage(null);
      setReist(false);
    };
    window.addEventListener('pageshow', zurueck);
    return () => window.removeEventListener('pageshow', zurueck);
  }, [orttasten, reisetasten]);
  /** Sitzt der Spieler auf? Nicht im Spielstand — beim Laden steht man wieder am Boden. */
  // Die Regenten haben bislang ausschließlich ein Rundenmodell. Ihre Vorbereitung
  // öffnet man am Regentenort. Im Revier gilt der Echtzeitkampf mit der Marke.
  const [regentenvorbereitung, setRegentenvorbereitung] = useState(false);
  const [imSattel, setImSattel] = useState(false);
  /** Menü offen? Nicht im Spielstand — ein Spiel startet nie im Menü. */
  const [menueOffen, setMenueOffen] = useState(false);
  const [menueSchalter] = useState(() => new MenueSchalter());
  const menueFrei = useRef<() => boolean>(() => false);
  const pauseFrei = useRef<() => boolean>(() => false);
  const spielfeld = useRef<HTMLElement>(null);
  const menueKnopf = useRef<HTMLButtonElement>(null);
  const ueberKnopf = useRef(false);
  useLayoutEffect(() => menueSchalter.binde(window, {
    frei: () => pauseFrei.current(),
    setzeOffen: offen => {
      if (offen) ueberKnopf.current = false;
      setMenueOffen(offen);
    },
  }), [menueSchalter]);
  /** Charakter-Editor aus dem Menü heraus geöffnet (D175). */
  const [editorOffen, setEditorOffen] = useState(FIGURENEDITOR && HELD_EDITOR);
  const [fragment, setFragment] = useState<string | null>(null);
  const [fundtasten] = useState(() => new FundtextEingabe());
  const fundWeiter = useRef<HTMLButtonElement>(null);
  const schliesseFundtext = useCallback(() => {
    fundtasten.schliesse();
    setFragment(null);
  }, [fundtasten]);
  useEffect(() => fundtasten.binde(window, schliesseFundtext, () => !aufwachdialog.current), [fundtasten, schliesseFundtext]);
  useEffect(() => {
    const aktionsknopf = () => ortsOderReiseknopf(
      ortknopf.current ?? protokollknopf.current ?? regentenwahlknopf.current ?? eimerknopf.current ?? buendelknopf.current ?? kleintierknopf.current ?? krautknopf.current, reiseknopf.current, document.activeElement);
    const regentenangebot = () => !!regentenwahlknopf.current && aktionsknopf() === regentenwahlknopf.current;
    return orttasten.binde(window, {
      fundAktiv: () => !aufwachdialog.current && fundtasten.istAktiv(),
      kannOeffnen: () => !!aktionsknopf(),
      oeffne: () => aktionsknopf()?.click(),
      ueberspringe: () => { if (kammersteuerung.current?.ueberspringe()) return true; const lief = einblick.beende(); if (lief) endeEinblick(); return lief; },
      schliesse: () => {
        if (aufwachdialog.current) return;
        if (regententasten.aktiv()) schliesseRegentenwahl();
        else if (reisetasten.aktiv()) brichReiseAb();
        else if (!kammersteuerung.current?.zurueck()) schliesseOrtsfenster();
      },
      fokus: ortfokus,
      geht: () => saalgehen.current,
      imRaum: () => bettknopf.current?.click(),
      regentenPad: {
        runter: (code, bereit) => regentenPad.runter(code, bereit, regentenangebot),
        hoch: code => regentenPad.hoch(code),
      },
    });
  }, [orttasten, fundtasten, schliesseOrtsfenster, ortfokus, reisetasten, brichReiseAb,
    regententasten, schliesseRegentenwahl, regentenPad, einblick, endeEinblick]);
  useEffect(() => {
    if (!fragment) {
      fundtasten.verborgen();
      return;
    }
    const vorher = document.activeElement;
    const weiter = fundWeiter.current;
    weiter?.focus({ preventScroll: !CONTROLLER });
    const abbrechen = fundtasten.nachSichtbaremBild(fragment, window);
    return () => {
      abbrechen();
      if (document.activeElement === weiter && vorher instanceof HTMLElement && vorher.isConnected) {
        vorher.focus({ preventScroll: true });
      }
    };
  }, [fragment, fundtasten]);
  const schreibfehler = useSyncExternalStore(beobachteSpeicher, speicherproblem);
  const andererStand = useSyncExternalStore(beobachteSpeicher, fremderStand);
  const [hinweis, setHinweis] = useState<string | null>(null);
  const [quittung, setQuittung] = useState<{ text: string } | null>(null);
  const [rastmeldung, setRastmeldung] = useState<{ ort: string; stand: Spielstand } | null>(null);
  useEffect(() => rastmeldung ? planeMeldungsende(rastmeldung, setRastmeldung, window) : undefined, [rastmeldung]);
  const stadelRasttext = useMemo(() => rastmeldung
    ? torfstadelWandel(rastmeldung.ort, rastmeldung.stand, REVIERWELT, REVIERREGELN)?.rasttext
    : undefined, [rastmeldung]);
  const spielerRef = useRef<THREE.Object3D>(null);
  const spielerort = useCallback(() => spielerRef.current?.position, []);
  const spur = benutzeTechniken(TECHNIKEN_AN || BUENDEL_AN || FUNDWAFFEN_AN, { techniken: TECHNIKEN_AN, buendel: BUENDEL_AN, fundwaffen: FUNDWAFFEN_AN, regent: REGENT_ID, welt: REVIERWELT, regeln: REVIERREGELN, stand: () => standRef.current, ort: spielerort,
    nachWelt: ort => nachMetern(ort, REGION!.bbox), name: g => GEGENSTAENDE.get(g)?.name ?? g, pflanzen: FLASCHE_AN });
  const naehe = useRef<Naehe>({ abstand: Infinity, winkel: 0, kreatur: '' });
  // Ausdauer liegt hier und nicht in der Szene, weil beide sie brauchen: die Szene
  // zum Zehren, der Balken zum Anzeigen. Nicht im Spielstand — sie ist nach jeder
  // Pause wieder voll und wäre gespeichert nur eine Zahl, die immer 100 ist.
  const ausdauer = useRef<Ausdauer>(neueAusdauer());
  const sprintAktiv = useRef(false);
  /** Was gerade unter den Daumen liegt. Nur die Anzeige liest das. */
  const stoecke = useRef<Stoecke>({ links: null, rechts: null });
  /** Stand des Echtzeitkampfs für die Anzeige. Nur mit `?kampf=1` belegt. */
  const kampfStand = useRef<KampfStand | null>(null);
  const weltleben = useRef<{ wert: number; maximum: number } | null>(null);
  /** D780: Lebensvorrat der Spielfigur als Anteil, über Begegnungen und Neuladen hinweg. */
  const lebensvorrat = useRef(VOLL);
  /** Erfahrung je Teamplatz. Parallel zum Team, weil `Kaempfer` sie nicht kennt. */
  const erfahrungRef = useRef<number[]>([]);

  useEffect(() => {
    // Nicht `fetch`: `holeWeltdaten` legt die Datei selbst in die Cache-API und
    // holt sie beim zweiten Mal von dort. Der Service-Worker-Precache trägt die
    // Weltdaten seit D82 nicht mehr — sie gingen sonst beim ersten Besuch
    // zweimal über die Leitung (G-92), und eine Laufzeitregel greift hier nicht,
    // weil diese Zeile läuft, bevor ein Service Worker die Seite kontrolliert.
    if (!REGION) return;
    const laden = holeWeltdaten(`/world/${REGION.id}.json`);
    const bereit = (d: unknown) => setWelt(entpackeWelt((d as { welt: unknown }).welt as never));
    if (!musterhausRunde()) {
      laden.then(bereit).catch(e => setFehler(String(e)));
      return;
    }
    // Erst mit vollständigem Ersatz aufbauen. Kein Umbau unter einer laufenden Figur.
    let beendet = false;
    const haus = import('./scenes/Hausmodell.js').then(m=>m.ladeMusterhaeuser(AKTIVE_REGION, id=>{
      const ort = ORTE.get(id);
      return ort?.region === AKTIVE_REGION ? nachMetern(ort.ort,REGION!.bbox) : undefined;
    }))
      .catch(e=>{ console.warn('Musterhaus nicht geladen',e); return undefined; });
    Promise.all([laden,haus]).then(([d,paket])=>{
      if (beendet) { paket?.entsorge(); return; }
      musterbau.current = paket;
      bereit(d);
    }).catch(e=>setFehler(String(e)));
    return ()=>{ beendet = true; musterbau.current?.entsorge(); };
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
  const randZuletzt = useRef(-Infinity);
  /** Nachbarregion hinter der Kante, an der man gerade steht (ADR-0014) — dann zeigt der Hinweis einen Weg. */
  const [uebergang, setUebergang] = useState<Reiseangebot | null>(null);
  const meldeRand = useCallback((seite: Seite | null) => {
    const jetzt = performance.now();
    const neuAngekommen = jetzt - randZuletzt.current > 2000;
    randZuletzt.current = jetzt;
    if (!neuAngekommen || !REGION) return;
    const nach = nachbarAn(REGION, seite);
    const text = nach
      ? `Hier endet das ${REGION.name}. Dahinter liegt das ${REGIONEN.get(nach)?.name ?? nach}.`
      : `Hier endet das ${REGION.name}. Weiter kommst du nicht.`;
    setUebergang(nach ? { nach, text } : null);
    setHinweis(text);
  }, []);
  const bereinigeAufwachverlauf = useCallback((zuflucht: string) => {
    try {
      const verlauf = verlaufOhneAufwachen(history.state, location, {
        platz: aktiverPlatz(), region: AKTIVE_REGION, zuflucht,
      });
      if (verlauf) history.replaceState(verlauf, '');
    } catch { /* Die Abfahrt ist auch ohne Verlaufseintrag möglich. */ }
  }, []);
  // Die Quelle schließt ihre Schreibaufträge ab. Nur die geladene Zielkarte
  // darf eine bestätigte Reise einlösen, und zwar vor dem ersten Spielbild.
  const geheHinueber = useCallback(async (nach: string, beimAufwachen?: string): Promise<boolean> => {
    const zuflucht = beimAufwachen ? ORTE.get(beimAufwachen) : undefined;
    if (beimAufwachen && (MESSADRESSE || zuflucht?.art !== 'zuflucht' || zuflucht.region !== nach
      || standRef.current?.letzteZuflucht !== beimAufwachen)) return false;
    if (nach === AKTIVE_REGION || !seitennavigation.beginneReise()) return false;
    const platz = aktiverPlatz();
    const suche = adresseFuer(nach, location.search) || '?region=oental';
    const parameter = new URLSearchParams(suche);
    parameter.delete('aufwachen');
    if (beimAufwachen) {
      parameter.set('region', nach);
      parameter.set('aufwachen', beimAufwachen);
    }
    const ziel = { pathname: location.pathname, search: '?' + parameter, hash: location.hash };
    try {
      if (MESSADRESSE) {
        if (seitennavigation.fahreAb()) {
          location.search = ziel.search;
          return true;
        }
      } else {
        const abreise = await abreiseNachSchreibungen(() => letzteSchreibung, speicherproblem, () => {
          if (!seitennavigation.darfSchreiben() || aktiverPlatz() !== platz
          || (!beimAufwachen && (kampfLaeuftRef.current || weltKampfRef.current
            || ausstehendeUmweltniederlage.current))) return false;
          const quellbeleg = reisebeleg();
          if (!quellbeleg) {
            setHinweis('Die Reise braucht einen gesicherten Spielstand. Bitte neu laden.');
            return false;
          }
          let suche: string;
          try {
            suche = vermerkeReise(sessionStorage, ziel, { platz, von: AKTIVE_REGION, nach, quellbeleg }, neueNavigationskennung());
          } catch {
            setHinweis('Die Reise braucht freien Sitzungsspeicher. Du bleibst hier.');
            return false;
          }
          if (!seitennavigation.fahreAb()) return false;
          if (beimAufwachen) bereinigeAufwachverlauf(beimAufwachen);
          location.search = suche;
          return true;
        });
        if (abreise === 'gestartet') return true;
        if (abreise === 'rast') setHinweis('Die letzte Rast ist nicht gesichert. Bitte vor der Reise erneut rasten.');
        if (abreise === 'aktuell') setHinweis('Der letzte Spielstand ist nicht gesichert. Bitte vor der Reise erneut speichern.');
      }
    } catch {
      setHinweis('Die Reise konnte nicht gestartet werden.');
    }
    seitennavigation.brichReiseAb();
    return false;
  }, [bereinigeAufwachverlauf]);

  const [ankunftFehler, setAnkunftFehler] = useState(false);
  const [ankunftOffen, setAnkunftOffen] = useState(() =>
    !MESSADRESSE && new URLSearchParams(location.search).has('reise'));
  const ankunftSchreibt = useRef(false);
  const geladenerPlatz = useRef<ReturnType<typeof aktiverPlatz> | undefined>(undefined);
  const offeneReise = useRef<ReturnType<typeof pruefeReise>>(undefined);
  useEffect(() => {
    if ((!welt && !fehler) || !REGION || !stand || !ankunftOffen || ankunftSchreibt.current) return;
    ankunftSchreibt.current = true;
    const platz = geladenerPlatz.current;
    let reise: ReturnType<typeof pruefeReise>;
    if (platz !== undefined && aktiverPlatz() === platz) {
      try { reise = pruefeReise(sessionStorage, location, { platz, standregion: stand.region, nach: AKTIVE_REGION, quellbeleg: reisebeleg() }); }
      catch { /* Kein Zugriff auf die Reiseabsicht. */ }
    }
    // Auch beim Ausfall der Zielwelt kann die vorhandene Rückkehr die Reise entwerten.
    offeneReise.current = reise;
    if (!reise || platz === undefined || !welt) {
      setAnkunftFehler(true);
      setAnkunftOffen(false);
      return;
    }
    const mitKennung = adresspfad(location);
    const parameter = new URLSearchParams(reise.suche);
    const aufwachen = parameter.get('aufwachen');
    const zuflucht = aufwachen ? ORTE.get(aufwachen) : undefined;
    if (reise.art === 'offen' && aufwachen !== null
      && (zuflucht?.art !== 'zuflucht' || zuflucht.region !== AKTIVE_REGION || stand.letzteZuflucht !== aufwachen)) {
      setAnkunftFehler(true);
      setAnkunftOffen(false);
      return;
    }
    parameter.delete('aufwachen');
    const bereinigt = { pathname: location.pathname, search: parameter.size ? '?' + parameter : '', hash: location.hash };
    const beende = (geschrieben: Spielstand, abgeschlossen: NonNullable<typeof reise>) => {
      if (!seitennavigation.darfSchreiben() || aktiverPlatz() !== platz || adresspfad(location) !== mitKennung) return false;
      standRef.current = geschrieben;
      setStand(geschrieben);
      try {
        const verlauf = verlaufFuerAnkunft(bereinigt, history.state);
        history.replaceState(verlauf ?? history.state, '', adresspfad(bereinigt));
        entwerteReise(sessionStorage, abgeschlossen);
        offeneReise.current = undefined;
      } catch { /* Der geladene oder geschriebene Zielstand bleibt gültig. */ }
      return true;
    };

    if (reise.art === 'angekommen') {
      if (!beende(stand, reise)) setAnkunftFehler(true);
      setAnkunftOffen(false);
      return;
    }

    const { breite, tiefe } = regionsMasse(welt.bbox);
    const punkt = zuflucht ? aufwachpunkt(zuflucht, welt.bbox) : undefined;
    const position: Spielstand['position'] = punkt
      ? [punkt[0], punkt[1]] : ankunft(REGION, stand.region, breite, tiefe);
    const angekommen = { ...stand, region: AKTIVE_REGION, position };
    const absicht = reise;
    let bestaetigt = false;
    void speichereStand(angekommen, {
      beiErfolg: geschrieben => {
        bestaetigt = beende(geschrieben, absicht);
        if (!bestaetigt) return;
        if (punkt && zuflucht) {
          setLehrblick(punkt[2]);
          setHinweis(`Du wachst in ${zuflucht.name} auf.${OBERFLAECHE ? '' : ' Irgendwer hat dich hergebracht.'}`);
          return;
        }
        const einstieg = fahlmoosAnkunftshinweis(stand.region, geschrieben.region, geschrieben.orte);
        if (einstieg) setHinweis(einstieg);
      },
    }).finally(() => {
      if (!bestaetigt) setAnkunftFehler(true);
      setAnkunftOffen(false);
    });
  }, [ankunftOffen, fehler, stand, welt]);
  const verwerfeOffeneReise = (): void | false => {
    try {
      if (offeneReise.current) {
        entwerteReise(sessionStorage, offeneReise.current);
        return;
      }
    } catch { /* Der Verlauf kann auch bei gesperrtem Sitzungsspeicher bereinigt werden. */ }
    const start = spielstartAdresse(location.search);
    try {
      history.replaceState(history.state, '', start);
    } catch {
      // Sind Sitzung und Verlaufsänderung gesperrt, darf der normale Link
      // die noch einlösbare Zieladresse nicht als Zurück-Eintrag zurücklassen.
      try {
        location.replace(start);
        return false;
      } catch { /* Als letzte Möglichkeit bleibt der reguläre Link. */ }
    }
  };

  // Spielstand laden, sonst neu anfangen. Das frühere Regententeam gehört zum Spielstand.
  useEffect(() => {
    let abgebrochen = false;
    const platz = aktiverPlatz();
    // Nur eine bestätigte Reise darf beim Laden die Quellregion mitbringen.
    const kartenregion = MESSADRESSE || ORTSPARAMETER.has('stube') || ankunftOffen ? undefined : AKTIVE_REGION;
    ladeStand(kartenregion).then(geladen => {
      if (abgebrochen) return;
      geladenerPlatz.current = geladen === null ? undefined : platz;
      if (!MESSADRESSE && !ankunftOffen && geladen?.region === AKTIVE_REGION && geladen.letzteZuflucht) {
        const zuflucht = ORTE.get(geladen.letzteZuflucht);
        if (zuflucht?.art === 'zuflucht' && zuflucht.region !== AKTIVE_REGION
          && aufwachenImVerlauf(history.state, location, { platz, region: AKTIVE_REGION, zuflucht: zuflucht.id })) {
          aufwachSperre.current = true;
          setAufwachziel({ ort: zuflucht.id, region: zuflucht.region });
          setAufwachFehler(true);
        }
      }
      // D415: Migriert, Rückfall auf die Rast, Sicherung aufbewahrt, Speicher gesperrt — nie mehr still.
      if (letzteMeldungen.length) setHinweis(letzteMeldungen[0]);
      const beginn = lehrbeginn(AKTIVE_REGION, location, (geladen === null || geladen.held === null) && letzteMeldungen.length === 0);
      const anfang = beginn && REGION ? nachMetern(beginn.ort, REGION.bbox) : null;
      const s = anfang && !geladen
        ? { ...LEERER_STAND, position: anfang }
        : ergaenzeOentalProben(geladen ?? LEERER_STAND);
      setLehrblick(anfang && s.position[0] === anfang[0] && s.position[1] === anfang[1] ? beginn?.blick : undefined);
      tauchluft.current = neueTauchluft(s.tauchluft);
      lebensvorrat.current = ausStand(s.leben);
      if (SPIELUHR_AN && !MESSADRESSE) setTageszeit(stelleUhr(s));
      else if (OBERFLAECHE && MESSADRESSE) UHR.stelle(tageszeitRef.current);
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
  const regentErledigt = !!stand && regentAbgeschlossen(REGENT_ID, stand);
  // Der direkt gereinigte Flussvater lebt. Nach einem Kampfsieg und in der Vorgabe (D1802)
  // hört man am leeren Wehr das Protokoll statt ihn anzusprechen.
  const amWehrGeblieben = REGENT_ID === 'flussvater' && !!stand && regentLebt(REGENT_ID, stand);
  const regent = useMemo(() => {
    if (!welt) return undefined;
    const ort = regentOrt(REGENT_ID, welt.bbox);
    const r = REGENTEN.get(REGENT_ID);
    if (!ort || !r) return undefined;
    // Nach dem Sieg bleibt der Ort (dort werden die Reinkulturen eingesetzt, D240),
    // die Figur nicht — vorher stand der besiegte Wels weiter im Stauwasser.
    if (regentErledigt && !amWehrGeblieben) return { ort, kreatur: r.id, rueckkehr: r.nachHeilung, gestalt: null };
    // Silhouette als Ladebild und Rückfall; das Modell (D241) kommt über `kreatur`.
    return { ort, kreatur: r.id, rueckkehr: r.nachHeilung, gestalt: baueKreaturGeometrie('serpent', r.phasen[0].elemente, 2,
                                                'verwachsener', saatAusId(r.id)) };
  }, [welt, regentErledigt, amWehrGeblieben]);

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
   * Abhängig nur von den Feldern, an denen eine Station hängt — `stand` wechselt bei jedem
   * Speichern, und jede neue Liste baut die Marken der Szene neu.
   */
  // D578. Ein Fund versetzt Wanderfiguren, ändert aber kein Revier.
  const unberuehrtAnteil = useMemo(() => stand && HIESIGE_WANDERFIGUREN.length
    ? unberuehrtAnteilVon(REVIERWELT, stand) : 0,
    [stand?.region, stand?.reviere, stand?.begegnungen, stand?.besiegt, stand?.gereinigt, stand?.gefangen, stand?.erloest]);
  const figurStationen = useMemo(() => (stand ? HIESIGE_WANDERFIGUREN.flatMap(f => {
    // D416: Der Zähler „vertraut“ nur, solange genug Reviere unberührt sind (`misstraut` an seiner Station).
    // D417: `gereinigt` steht seit Migration v4 im Stand (vorher reichte `gefangen` durch, D375).
    const i = stationVon(f, { ...stand, unberuehrtAnteil });
    return i === null ? [] : [{ f, i, text: stationstext(f.stationen[i], stand).text }];
  }) : []), [unberuehrtAnteil, stand?.fragmente, stand?.regenten, stand?.geheilt, stand?.auftraege, stand?.besiegt, stand?.gefangen, stand?.gereinigt, stand?.erloest, stand?.begegnungen]);
  const figurOrte = useMemo<Ort[]>(() => figurStationen.map(({ f, i, text }) => {
    const s = f.stationen[i];
    return { id: `wanderfigur-${f.id}`, region: f.region, art: 'bewohner' as const, name: f.name,
             ort: s.ort, text, figur: f.figur, blick: s.blick, farben: f.farben };
  }), [figurStationen]);
  /** D1108: dieselben Figuren für das Gespräch. */
  const wanderer = useMemo(() => new Map(figurStationen.map(({ f, i }) =>
    [`wanderfigur-${f.id}`, { name: f.name, gespraech: f.gespraech, platz: `station-${i + 1}` }])), [figurStationen]);
  /** Ort oder Wanderfigur zu einer ID aus der Szene. */
  const ortVon = useCallback((id: string | null): Ort | undefined =>
    (id ? ORTE.get(id) ?? figurOrte.find(o => o.id === id) ?? (ENDORT?.id === id ? ENDORT : SCHIEBERORT?.id === id ? SCHIEBERORT : undefined) : undefined), [figurOrte]);

  /**
   * Zufluchten und Bewohner in Weltkoordinaten.
   *
   * Beide sind dasselbe für die Szene: ein Punkt mit einer Marke und einem Radius.
   * Was beim Betreten passiert, entscheidet `main`, nicht die Szene — die kennt
   * weder Heilung noch Aufträge und soll es nicht.
   */
  const ortsmarken = useMemo(
    () => (welt
      ? [...HIESIGE_ORTE, ...figurOrte, ...(ENDORT ? [ENDORT] : [])].map(o => ({ id: o.id, art: o.art, ort: nachMetern(o.ort, welt.bbox), figur: o.figur, blick: o.blick, gang: o.gang, farben: o.farben, abends: o.abends,
        abendweg: o.abendweg?.map(p => nachMetern(p, welt.bbox)) }))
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
  const [weltKampf, setWeltKampf] = useState<Weltkampf | null>(null);
  const weltKampfRef = useRef<Weltkampf | null>(null);
  const ausstehendeUmweltniederlage = useRef<Umweltniederlage | null>(null);
  const [umweltniederlage, setUmweltniederlage] = useState<Umweltniederlage | null>(null);
  const starteWeltkampf = useCallback((daten: Omit<Weltkampf, 'abschluss'>) => {
    // Der Kampf übernimmt seine Markenladung beim Start. Eine laufende Rast
    // muss vorher entschieden sein, damit sein späterer Bericht sie erhält.
    if (rastSchreibt.current || weltKampfRef.current || ausstehendeUmweltniederlage.current || aufwachSperre.current) return false;
    const kampf = { ...daten, abschluss: neuerKampfabschluss() };
    kampfStand.current = null;
    weltKampfRef.current = kampf;
    setWeltKampf(kampf);
    return true;
  }, []);
  const heldEditorSichtbar = stand && (editorOffen || (!stand.held && !MESSADRESSE) || (!FIGURENEDITOR && HELD_EDITOR));
  async function mitGesicherterQuelle(aktion: () => Promise<Platzwechsel>): Promise<Platzwechsel> {
    const quelle = standRef.current;
    if (!quelle || aufwachSperre.current || ausstehendeUmweltniederlage.current || ankunftOffen || ankunftFehler
      || !seitennavigation.darfPositionSichern(quelle.region, AKTIVE_REGION)) {
      return { ok: false, grund: 'Der aktuelle Ort ist noch nicht bestätigt.' };
    }
    if (fremderStand()) return { ok: false, grund: 'Der Spielstand wurde in einem anderen Tab geändert. Bitte neu laden.' };
    if (speicherproblem() === 'rast') return { ok: false, grund: 'Bitte erst die Rast erneut sichern.' };
    await speichereStand(standMit(quelle, {}, teamRef.current), { nurPosition: true });
    if (speicherproblem() || !seitennavigation.darfPositionSichern(quelle.region, AKTIVE_REGION)) {
      return { ok: false, grund: 'Die letzte Position konnte nicht gesichert werden.' };
    }
    return aktion();
  }

  // A-29. Auch ein weiter ausgelenkter Stick darf die Figur im offenen Menü nicht bewegen.
  // Nur die Spielwelt anhalten. Bedienung, Schreibbestätigung und Wiederaufnahme bleiben aktiv.
  const menuepause = menueOffen || !!heldEditorSichtbar || !!fragment || !!ortVon(ortOffen)
    || !!reiseanfrage || !!regentenwahl || reist || !!aufwachziel;
  useEffect(() => {
    if (!tageslauf || menuepause) return;
    if (SPIELUHR_AN) UHR.schritt(0, performance.now());
    const id = setInterval(() => {
      if (SONNENSTAND_AN && !SPIELUHR_AN && tageszeitRef.current + 2 / TAG_SEKUNDEN >= 1) lichttag.current++;
      if (!SPIELUHR_AN) { setTageszeit(t => (t + 2 / TAG_SEKUNDEN) % 1); return; }
      // D864: Dieselbe Uhr für Licht und Bewohner, gespeichert im Stand.
      UHR.schritt(2, performance.now());
      setTageszeit(UHR.tageszeit);
    }, 2000);
    return () => { clearInterval(id); UHR.halte(); };
  }, [tageslauf, menuepause]);
  useEffect(() => {
    if (menuepause || KAMPFPLATZ || (MESSADRESSE && !LAGER_PROBE) || !stand || begegnung || regentKampf || regentenvorbereitung) return;
    const id = setInterval(() => {
      const p = spielerRef.current?.position;
      if (!p || rastSchreibt.current || menueSchalter.aktiv() || weltKampfRef.current
        || ausstehendeUmweltniederlage.current || aufwachSperre.current) return;
      for (const l of lager) {
        const d = Math.hypot(p.x - l.x, p.z - l.z);
        // Nach einer Niederlage erst wieder, wenn man weg war (40 m) — sonst ginge es endlos weiter.
        if (lagerRuhe.current.has(l.id)) { if (d > 40) lagerRuhe.current.delete(l.id); continue; }
        if (!lagerOffen(stand, l.id) || d > 22) continue;
        // D179: Nachts sind sie stärker (mehr Leben, härtere Schläge) — und tragen doppelte Beute.
        const nacht = istNacht(tageszeitRef.current);
        starteWeltkampf({ id: l.id, aufstellung: l.aufstellung, beute: l.beute, stufe: l.stufe + (nacht ? 4 : 0), nacht });
        setHinweis(nacht ? `${l.meldung} Im Dunkeln sind sie mutiger.` : l.meldung);
        break;
      }
    }, 500);
    return () => clearInterval(id);
  }, [menuepause, lager, stand, weltKampf, begegnung, regentKampf, regentenvorbereitung, starteWeltkampf, menueSchalter]);
  const lagerRuhe = useRef(new Set<string>());
  const standRef = useRef(stand); standRef.current = stand;
  const weltRef = useRef(welt); weltRef.current = welt;
  /** Versetzen des Spielers (D179) — `Spieler` liest und leert es. */
  const spielerSprung = useRef<[number, number, number?] | null>(null);
  const tageszeitRef = useRef(tageszeit); tageszeitRef.current = tageszeit;
  const waehleTageszeit = (zeit: number) => {
    if (OBERFLAECHE) UHR.stelle(Math.floor(UHR.stand) + zeit);
    setTageszeit(zeit);
  };
  const teamRef = useRef(team); teamRef.current = team;
  const sichereRef = useRef<((a: Partial<Spielstand>, t: Kaempfer[], rast?: boolean) => void) | null>(null);
  /** Läuft irgendein Kampf? Für das Sichern beim Verbergen (D415: nie im Kampf, Doc §7.1). */
  const kampfLaeuftRef = useRef(false);
  const sichereStillRef = useRef<(() => void) | null>(null);
  kampfLaeuftRef.current = begegnung !== null || regentKampf !== null || weltKampf !== null;

  // D415: Sichern bei `visibilitychange → hidden` und `pagehide` (letzte Gelegenheit vor dem Schliessen)
  // und alle 60 s die Position — nie im Kampf, nie bei Messadressen (die setzen die Figur von Hand ab).
  // Die echte Pause beim Verbergen ist entschieden (A-29 (1)), aber nicht verdrahtet: Ohne
  // Pausenbildschirm mit „Fortsetzen“ stünde das Spiel danach still (`spiel/spielphase.ts`). Die
  // Bildschleife hält der Browser in einem verborgenen Tab ohnehin an.
  useEffect(() => {
    // D578. Nur der isolierte Messbrowser darf am Zielort den echten
    // Minutentakt einschalten. Eine normale Messadresse bleibt unverändert.
    const zeitprobe = MESSADRESSE && ORTSPARAMETER.get('ziel') === 'stauwehr'
      && (window as Window & { __wehrZeitprobe?: boolean }).__wehrZeitprobe === true;
    if (MESSADRESSE && !zeitprobe) return;
    if (zeitprobe) performance.mark('brachland-minutenstart');
    const jetztSichern = (anlass: 'verborgen' | 'pagehide' | 'zeit') => {
      if (!standRef.current || !sollSichern(anlass, kampfLaeuftRef.current)) return;
      if (zeitprobe && anlass === 'zeit') performance.mark('brachland-minutensicherung');
      sichereStillRef.current?.();
    };
    const sicht = () => { if (document.visibilityState === 'hidden') jetztSichern('verborgen'); };
    const weg = () => jetztSichern('pagehide');
    const takt = setInterval(() => jetztSichern('zeit'), 60_000);
    if (zeitprobe) return () => clearInterval(takt);
    // D826: Beim Neuladen reicht `pagehide` nicht — das Schreiben ist asynchron und die Seite dann weg. Wer
    // stehen bleibt, dessen Ort wird deshalb gleich gesichert.
    let vorhin = { x: NaN, z: NaN }, gesichert = vorhin;
    const halt = setInterval(() => {
      const p = spielerRef.current?.position;
      if (!p) return;
      if (OBERFLAECHE && weltRef.current && standRef.current && !menueSchalter.aktiv()) vermerkeWeg(weltRef.current, p);
      const steht = Math.hypot(p.x - vorhin.x, p.z - vorhin.z) < .2;
      vorhin = { x: p.x, z: p.z };
      if (Number.isNaN(gesichert.x)) gesichert = vorhin;
      else if (steht && Math.hypot(p.x - gesichert.x, p.z - gesichert.z) > 2) { gesichert = vorhin; jetztSichern('zeit'); }
    }, 1000);
    document.addEventListener('visibilitychange', sicht);
    window.addEventListener('pagehide', weg);
    return () => { clearInterval(takt); clearInterval(halt); document.removeEventListener('visibilitychange', sicht); window.removeEventListener('pagehide', weg); };
  }, []);
  // D415: Verlorener WebGL-Kontext wird gemeldet statt still zu sterben. three.js ruft selbst
  // `preventDefault()` und baut nach `webglcontextrestored` wieder auf; hier nur die Meldung. Die
  // Ereignisse steigen nicht auf — die Erfassungsphase am `window` sieht sie trotzdem.
  useEffect(() => {
    const verloren = () => setHinweis(MELDUNG_KONTEXT);
    const zurueck = () => setHinweis(MELDUNG_KONTEXT_ZURUECK);
    window.addEventListener('webglcontextlost', verloren, true);
    window.addEventListener('webglcontextrestored', zurueck, true);
    return () => { window.removeEventListener('webglcontextlost', verloren, true); window.removeEventListener('webglcontextrestored', zurueck, true); };
  }, []);
  /**
   * D179: Aufwachen in der letzten Zuflucht — mit vollem Leben, ohne Beute. Seit D412 auch nach
   * einem tödlichen Sturz oder wenn die Kälte im tiefen Wasser das Leben aufgebraucht hat; gibt
   * zurück, ob es eine Zuflucht gab.
   */
  /** D911: Was beim Tod liegen bleibt, bevor die Figur in der Zuflucht steht. Gibt den Satz dazu zurück. */
  const liegenRef = useRef<(() => string) | null>(null);
  const wacheAuf = useCallback((zusatz = '') => {
    const zid = standRef.current?.letzteZuflucht ?? ZUFLUCHT_PROBE;
    const z = zid ? ORTE.get(zid) : undefined;
    const wd = weltRef.current;
    // D1365: Ohne Zuflucht bleibt die Figur, wo sie ist. Wie beim Laden (`ausStand`) heisst leer dann voll, sonst stünde sie mit 0 Leben da.
    if (z?.art !== 'zuflucht' || !wd) { lebensvorrat.current = ausStand(lebensvorrat.current); return false; }
    if (z.region !== AKTIVE_REGION) {
      if (MESSADRESSE || standRef.current?.region !== AKTIVE_REGION) return false;
      if (aufwachSperre.current) return true;
      aufwachSperre.current = true;
      liegenRef.current?.();
      try {
        const verlauf = verlaufFuerAufwachen(history.state, location, {
          platz: aktiverPlatz(), region: AKTIVE_REGION, zuflucht: z.id,
        });
        history.replaceState(verlauf, '');
      } catch { /* Im aktuellen Dokument bleibt die Aufwachsperre trotzdem erhalten. */ }
      setAufwachziel({ ort: z.id, region: z.region });
      return true;
    }
    const punkt = aufwachpunkt(z, wd.bbox);
    const wartenderSprung = spielerSprung.current;
    // Eine zweite Niederlagemeldung vor dem nächsten Spieler-Frame nutzt denselben Sprung.
    if (wartenderSprung && punkt.every((wert, i) => wert === wartenderSprung[i])) return true;
    const liegt = liegenRef.current?.() ?? '';
    spielerSprung.current = punkt;
    lebensvorrat.current = VOLL;
    if (!MESSADRESSE) sichereRef.current?.({}, teamRef.current);
    setHinweis(`${zusatz}Du wachst in ${z.name} auf.${OBERFLAECHE ? '' : ' Irgendwer hat dich hergebracht.'}${liegt}`);
    return true;
  }, []);
  useEffect(() => {
    if (!aufwachziel || aufwachFehler || aufwachFahrt.current) return;
    aufwachFahrt.current = true;
    void geheHinueber(aufwachziel.region, aufwachziel.ort).then(begonnen => {
      if (begonnen) return;
      aufwachFahrt.current = false;
      setAufwachFehler(true);
    });
  }, [aufwachziel, aufwachFehler, geheHinueber]);
  const sichereUmweltniederlage = useCallback((auftrag: Umweltniederlage | null, bestaetigt: Spielstand | null) => {
    if (!auftrag || !bestaetigt || ausstehendeUmweltniederlage.current !== auftrag) return;
    ausstehendeUmweltniederlage.current = null;
    // Dieser Stand enthält auch Fortschritt aus anderen gleichzeitig verarbeiteten Aktualisierungen.
    // Die Aufwachfahrt wartet auf diesen Auftrag in derselben Schreibkette.
    void speichereStand(bestaetigt);
    if (!wacheAuf(auftrag.zusatz)) setHinweis(auftrag.ersatztext);
    setUmweltniederlage(null);
  }, [wacheAuf]);
  useLayoutEffect(() => sichereUmweltniederlage(umweltniederlage, stand), [sichereUmweltniederlage, stand, umweltniederlage]);

  const kampfVorbei = useCallback((alt: Weltkampf, meldung: Kampfmeldung, zusatz = '') => {
    if (weltKampfRef.current !== alt) return;
    if (meldung.art === 'rueckzug' && (!alt.wild || alt.aufstellung.length !== 1)) return;
    const ende = alt.abschluss.uebernimm(meldung);
    if (!ende) return;
    const { sieg, bericht } = ende;
    weltKampfRef.current = null;
    setWeltKampf(null);
    // D417: Wer getötet und wer gereinigt ist, gilt auch nach einer Niederlage — und die Ladung der
    // Marke ist verbraucht. Jedes Ende geht als Begegnung an die Reviere (D416, `meldeBegegnungRef`, unten).
    const st0 = standRef.current;
    const rahmen = { begegnung: alt.id, region: AKTIVE_REGION, zeit: Date.now(), vorkommen: alt.wild?.id, plaetze: alt.wildplaetze };
    const folgen = st0 && bericht ? folgenDerBegegnung(st0, bericht, rahmen) : null;
    // D882: Was die Getöteten hinterlassen. Nur beim Sieg, wie jede Beute.
    const material = sieg && folgen ? materialVonGetoeteten(folgen.ereignisse) : {};
    const funde = (was: Record<string, number>) => Object.entries(was).map(([g, n]) => `${GEGENSTAENDE.get(g)?.name ?? g} ×${n}`).join(', ');
    const sichereFolgen = () => {
      if (!folgen || !st0) return;
      const { gereinigt, besiegt, marke, erloest, liegende, buendel } = folgen.stand;
      const gesehen = alt.wild ? [...new Set([...st0.gesehen, alt.wild.kreatur])] : st0.gesehen;
      const beutel = { ...folgen.stand.beutel };
      for (const [g, n] of Object.entries(material)) beutel[g] = (beutel[g] ?? 0) + n;
      sichereRef.current?.({ gereinigt, besiegt, marke, gesehen, beutel, ...(erloest && { erloest }), ...(liegende !== st0.liegende && { liegende, buendel }),
        ...(alt.marionette ? { marionette: folgen.stand.marionette } : {}) }, teamRef.current);
      for (const e of folgen.ereignisse) meldeBegegnungRef.current(e);
    };
    const nachNiederlage = (aufwachtext: string, ersatztext: string) => {
      if (meldung.art === 'umwelt' && bericht && folgen) {
        const auftrag = { zusatz: aufwachtext, ersatztext };
        ausstehendeUmweltniederlage.current = auftrag;
        setStand(aktuell => {
          if (!aktuell) return aktuell;
          const aus = folgenDerBegegnung(aktuell, bericht, rahmen);
          const gesehen = alt.wild ? [...new Set([...aktuell.gesehen, alt.wild.kreatur])] : aktuell.gesehen;
          // Reiner Updater. Der Layout-Effekt sichert den tatsächlich übernommenen Stand.
          return aus.ereignisse.reduce(vermerkeBegegnung, { ...aus.stand, gesehen });
        });
        setUmweltniederlage(auftrag);
      } else {
        sichereFolgen();
        if (!wacheAuf(aufwachtext)) setHinweis(ersatztext);
      }
    };
    if (alt.wild) {
      if (meldung.art === 'rueckzug') {
        sichereFolgen();
        setHinweis('Du hast den Kampf verlassen.');
        return;
      }
      if (!sieg) nachNiederlage(zusatz, zusatz || 'Du hast dich zurückgezogen.');
      else {
        sichereFolgen();
        // Der Wolf des Stücks bleibt nicht im Revier, er geht mit (D798). Die kurze Meldung verschwindet von selbst.
        if (folgen?.gereinigt && alt.id === STUECK?.wolf.id) setQuittung({ text: 'Der Wolf ist gereinigt.' });
        else setHinweis(alt.marionette ? 'Das Geflecht ist erloschen.' : folgen?.gereinigt ? ['Das Tier ist gereinigt und bleibt im Revier.', folgen.hinweis].filter(Boolean).join(' ')
          : [folgen?.hinweis, funde(material) && `Du nimmst: ${funde(material)}.`].filter(Boolean).join(' ') || null);
      }
      return;
    }
    const reinText = (folgen?.gereinigt ? ` ${folgen.gereinigt === 1 ? 'Ein Tier ist' : `${folgen.gereinigt} Tiere sind`} gereinigt.` : '')
      // D426: wer aufgab und ging
      + (folgen?.verschont ? ` ${folgen.verschont === 1 ? 'Einer hat aufgegeben und ist gegangen' : `${folgen.verschont} haben aufgegeben und sind gegangen`}.` : '');
    if (!sieg) {
      lagerRuhe.current.add(alt.id);
      // D179: Niederlage heisst Aufwachen in der letzten Zuflucht — mit vollem Leben, ohne Beute.
      nachNiederlage(`${zusatz}${reinText.trim() ? `${reinText.trim()} ` : ''}`, `${zusatz}${alt.regent ? 'Zurückgeschlagen.' : 'Zurückgeschlagen — sie warten noch.'}${reinText}`);
      return;
    }
    const st = folgen?.stand ?? st0;
    if (!st || !lagerOffen(st, alt.id)) return;
    const beutel = { ...st.beutel };
    const mal = alt.nacht ? 2 : 1;
    // D379: Material nur von Getöteten — was ein Gereinigter getragen hätte, bleibt bei ihm (`teileBeute`).
    const doppelt = Object.fromEntries(Object.entries(alt.beute).map(([g, n]) => [g, n * mal]));
    const istMaterial = (g: string) => SCHMIEDE_WAEHRUNG.has(g) || GEGENSTAENDE.get(g)?.wirkung.art === 'material';
    const erbeutet: Record<string, number> = { ...(bericht ? teileBeute(doppelt, bericht, istMaterial) : doppelt) };
    for (const [g, n] of Object.entries(material)) erbeutet[g] = (erbeutet[g] ?? 0) + n;
    for (const [g, n] of Object.entries(erbeutet)) beutel[g] = (beutel[g] ?? 0) + n;
    sichereRef.current?.({ lagerSieg: { ...(st.lagerSieg ?? {}), [alt.id]: Date.now() }, beutel,
      gereinigt: st.gereinigt, besiegt: st.besiegt, marke: st.marke }, teamRef.current);
    const liste = funde(erbeutet);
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
  const koerperFolgeMelden = useCallback((art: 'sturz' | 'kaelte', leben: number, szenenkampf: Weltkampf | null) => {
    const grund = art === 'sturz' ? 'Der Sturz war zu tief.' : 'Das Wasser hat dich ausgekühlt.';
    const kampf = weltKampfRef.current;
    if (szenenkampf && (szenenkampf.abschluss.durchUmweltBeendet() || (kampf && kampf !== szenenkampf))) return;
    // D780: Der Sturz zieht vom Vorrat ab; `leben` ist bei ihm, was ein voller Körper davon übrig hätte.
    if (art === 'sturz' && !KAMPFPLATZ) lebensvorrat.current = sturz(lebensvorrat.current, 1 - leben);
    const rest = art === 'sturz' && !KAMPFPLATZ ? lebensvorrat.current : leben;
    const folge = koerperFolge(rest, kampf ? 'welt' : KAMPFPLATZ ? 'platz' : null);
    if (folge === 'niederlage' && kampf) kampfVorbei(kampf, { art: 'umwelt' }, `${grund} `);
    else if (folge === 'aufwachen') { if (!wacheAuf(`${grund} `)) setHinweis(grund); }
    else if (rest <= 0) setHinweis(grund);
    else if (art === 'sturz') setHinweis(rest < 0.5 ? 'Hart aufgekommen. Das hat geschadet.' : 'Hart aufgekommen.');
    else setHinweis('Die Kälte zieht in die Glieder. Raus aus dem tiefen Wasser.');
  }, [wacheAuf, kampfVorbei]);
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

  const gelesen = useMemo(() => new Set(stand?.fragmente ?? []), [stand?.fragmente]);

  const fadenwirt = marionettenLage(stand, AKTIVE_REGION);
  // D904: Ein verscheuchtes Tier zählt sofort, läuft aber noch ein Stück, bevor es aus der Welt verschwindet.
  const [flieht, setFlieht] = useState<ReadonlySet<string>>(new Set());
  const verbraucht = useMemo(
    () => lokaleVorkommenVermerke([
      ...(fadenwirt === 'erloschen' ? [MARIONETTE.id] : []),
      ...(stand?.gefangen ?? []), ...(stand?.besiegt ?? []), ...(stand?.erloest ?? []), ...(stand?.vertrieben ?? []).filter(id => !flieht.has(id)),
      ...(weltKampf?.wildplaetze?.map(t => t.id) ?? (weltKampf?.wild ? [weltKampf.wild.id] : [])),
    ], AKTIVE_REGION),
    [stand?.gefangen, stand?.besiegt, stand?.erloest, stand?.vertrieben, flieht, weltKampf?.wild, weltKampf?.wildplaetze, fadenwirt],
  );

  const liegende = useMemo(() => (stand?.liegende ?? []).filter(l => l.region === AKTIVE_REGION), [stand?.liegende]);

  /** Stand mit Änderung, aktueller Position und dem Team in Speicherform. */
  const standMit = useCallback((alt: Spielstand, aenderung: Partial<Spielstand>, teamJetzt: Kaempfer[]): Spielstand => {
      const p = spielerRef.current?.position;
      const sprung = spielerSprung.current;
      return mitVorrat({
        ...alt,
        ...aenderung,
        position: sprung ? [sprung[0], sprung[1]] : p ? [p.x, p.z] : alt.position,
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
      } satisfies Spielstand, KAMPFPLATZ ? alt.leben : lebensvorrat.current);
  }, []);
  /** Ein Fundstück lesen: einmalig, sofort gespeichert, sichtbar bis zum Wegtippen. */
  const findeFragment = useCallback((id: string) => {
    // D941: Mitten im Kampf hielt der Text das Spiel an. Die Fundstelle meldet sich weiter, gelesen wird danach.
    if (menueSchalter.aktiv() || orttasten.aktiv() || kampfLaeuftRef.current || weltKampfRef.current) return;
    setStand(alt => {
      if (!alt || alt.fragmente.includes(id)) return alt;
      const neu = standMit(alt, { fragmente: [...alt.fragmente, id] }, teamRef.current);
      void speichereStand(neu);
      return neu;
    });
    fundtasten.oeffne(id);
    setFragment(id);
  }, [fundtasten, orttasten, menueSchalter, standMit]);

  /** `rast` (D415, A-29 (7)): auch die Fassung der letzten Rast schreiben, auf die das Laden zurückfällt. */
  const sichere = useCallback((aenderung: Partial<Spielstand>, teamJetzt?: Kaempfer[], rast = false) => {
    setStand(alt => {
      if (!alt) return alt;
      const neu = standMit(alt, aenderung, teamJetzt ?? teamRef.current);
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
    if (!ausstehendeUmweltniederlage.current && !aufwachSperre.current && !ankunftOffen && !ankunftFehler && alt
      && seitennavigation.darfPositionSichern(alt.region, AKTIVE_REGION, MESSADRESSE)) {
      void speichereStand(standMit(alt, {}, teamRef.current), { nurPosition: true });
    }
  };

  const mengentext = (was: Record<string, number>) => Object.entries(was).map(([g, n]) => `${GEGENSTAENDE.get(g)?.name ?? g} ×${n}`).join(', ');
  liegenRef.current = BUENDEL_AN && !MESSADRESSE ? () => {
    const p = spielerRef.current?.position;
    if (!p) return '';
    const ort = { region: AKTIVE_REGION, x: p.x, z: p.z }, jetzt = Date.now();
    const vorher = standRef.current?.buendel, neues = standRef.current && falle(standRef.current, ort, GEGENSTAENDE.values(), jetzt).buendel;
    setStand(alt => {
      const neu = alt && falle(alt, ort, GEGENSTAENDE.values(), jetzt);
      if (neu && neu !== alt) void speichereStand(neu);
      return neu;
    });
    return neues && neues.length > (vorher?.length ?? 0) ? ` Wo du gefallen bist, liegt noch: ${mengentext(neues.at(-1)!.inhalt)}.` : '';
  } : null;
  const hebeBuendelAuf = useCallback(() => {
    const s = standRef.current, p = spielerRef.current?.position;
    if (!s || !p || rastSchreibt.current || !menueFrei.current()) return;
    const fund = hebeAuf(s, { region: AKTIVE_REGION, x: p.x, z: p.z }, GEGENSTAENDE.values());
    if (fund) sichere(fund.stand, teamRef.current);
    setQuittung({ text: fund ? `Dein Bündel: ${mengentext(fund.genommen)}` : 'Der Beutel ist voll.' });
  }, [sichere]);
  const nimmVomTier = () => {
    const s = standRef.current, p = spielerRef.current?.position;
    if (!s || !p || rastSchreibt.current || !menueFrei.current()) return;
    const fund = nimmVomLiegenden(s, { region: AKTIVE_REGION, x: p.x, z: p.z }, GEGENSTAENDE.values());
    if (fund) sichere(fund.stand, teamRef.current);
    setQuittung({ text: fund ? `Mitgenommen: ${mengentext(fund.genommen)}` : 'Der Beutel ist voll.' });
  };
  const nimmFundwaffe = () => {
    const s = standRef.current, p = spielerRef.current?.position;
    if (!s || !p || !welt || rastSchreibt.current || !menueFrei.current()) return;
    const f = waffeInDerNaehe(s, AKTIVE_REGION, p, q => nachMetern(q, welt.bbox));
    if (!f) return;
    sichere({ beutel: nimmWaffen(s, [f]) }, teamRef.current);
    setQuittung({ text: `Mitgenommen: ${GEGENSTAENDE.get(f.gegenstand)?.name ?? f.gegenstand}` });
  };
  // D912: Lohn des Försters, und was in einem alten Stand schon geschärft ist.
  useEffect(() => {
    const s = FUNDWAFFEN_AN && !MESSADRESSE ? standRef.current : null, neu = s ? uebergabe(s) : [];
    if (!s || !neu.length) return;
    const beutel = nimmWaffen(s, neu);
    // Gleich nachziehen: Ein Fund (D915) im selben Durchlauf schriebe sonst den alten Beutel zurück.
    standRef.current = { ...s, beutel };
    sichere({ beutel }, teamRef.current);
    const dazu = neu.map(f => GEGENSTAENDE.get(f.gegenstand)?.name ?? f.gegenstand).join(', ');
    setQuittung(alt => ({ text: alt ? `${alt.text} · ${dazu}` : `Dazu: ${dazu}` }));
  }, [stand?.auftraege, stand?.waffenStufen, sichere]);
  // D917: Langer Atem. Auch nach einem Kampf neu setzen, dort ersetzt ein gebrochener Block den Zustand.
  const zehrung = TECHNIKEN_AN && stand ? dauerzehrung(stand) : 1;
  useEffect(() => { ausdauer.current = { ...ausdauer.current, dauerzehrung: zehrung }; }, [zehrung, weltKampf]);
  // D915: Was bei der Stelle liegt, kommt in den Beutel, sobald der Text weggelegt ist.
  useEffect(() => {
    const s = (FUNDE_AN || WAFFENBAU_AN) && !MESSADRESSE && !fragment ? standRef.current : null, fund = s && nimmFunde(s, FUNDLISTE ?? FRAGMENTE.values(), GEGENSTAENDE);
    if (!fund) return;
    standRef.current = { ...s!, ...fund.stand };
    sichere(fund.stand, teamRef.current);
    if (Object.keys(fund.genommen).length) setQuittung(alt => ({ text: `${alt ? `${alt.text} · ` : ''}Mitgenommen: ${mengentext(fund.genommen)}` }));
  }, [fragment, stand?.fragmente, stand?.beutel, sichere]);
  // D1786: Schlüssel Nummer 3, beim Fund am Stauwehr. Auch ohne `?funde=1`.
  const nimmSchieberschluessel = useCallback(() => {
    const s = standRef.current, fund = s && nimmSchluessel(s, GEGENSTAENDE);
    if (!fund) return;
    standRef.current = { ...s!, ...fund.stand };
    sichere(fund.stand, teamRef.current);
    if (Object.keys(fund.genommen).length) setQuittung(alt => ({ text: `${alt ? `${alt.text} · ` : ''}Mitgenommen: ${mengentext(fund.genommen)}` }));
  }, [sichere]);
  // Der Träger ist getötet oder gereinigt: Die Meldung an die Reviere sagt, wo.
  const begegnungen = stand?.begegnungen, draussen = stand?.buendel;
  useEffect(() => {
    const fund = BUENDEL_AN && !MESSADRESSE && standRef.current ? vomTraeger(standRef.current, GEGENSTAENDE.values()) : null;
    if (!fund) return;
    sichere(fund.stand, teamRef.current);
    setQuittung({ text: `Es trug dein Bündel: ${mengentext(fund.genommen) || 'kein Platz, es liegt am Boden'}` });
  }, [begegnungen, draussen, sichere]);

  const umbau = useCallback((auftrag: Umbau) => {
    const st = standRef.current;
    if (!WAFFENBAU_AN || !st || !ortVon(ortOffen)?.schmied || rastSchreibt.current
      || !seitennavigation.darfSchreibauftragAnnehmen()) return;
    const fehlt = FUNDWAFFEN_AN && !MESSADRESSE ? fehlendeWaffen(st) : [];
    const neu = schmiedeUm(st.waffenStufen, st.beutel, auftrag.waffe, auftrag.danach, fehlt);
    if (!neu) return;
    standRef.current = { ...st, ...neu };
    sichere(neu, teamRef.current);
  }, [ortOffen, ortVon, sichere]);
  /** Schmiede (D177): Beute aus dem Beutel gegen die nächste Waffenstufe. */
  const schmiede = useCallback((waffe: 'klinge' | 'axt' | 'speer') => {
    const st = standRef.current;
    if (!st || (AUSRUESTUNG_AN && (rastSchreibt.current || fehlendeWaffen(st).includes(waffe)))) return;
    const stufen = st.waffenStufen ?? KEINE_STUFEN;
    const a = waehleAngebot(waffe, stufen[waffe] ?? 0, st.beutel);
    if (!a) return;
    const neu = { beutel: bezahle(a, st.beutel), waffenStufen: { ...stufen, [waffe]: a.stufe } };
    if (AUSRUESTUNG_AN) standRef.current = { ...st, ...neu };
    sichere(neu, teamRef.current);
    setHinweis(`${a.name} — sie trifft jetzt härter.`);
  }, [sichere]);
  /** Tausch bei den Bewohnern (D899, `?tausch=1`). */
  const beiTausch = useCallback((id: string) => {
    if (AUSRUESTUNG_AN && rastSchreibt.current) return;
    const s = standRef.current;
    if (!s) return;
    const neu = (AUSRUESTUNG_AN ? fasseKern(id, s) : null)
      ?? (TECHNIKEN_AN ? lerne(id, s, EINSICHTQUELLEN) : null)
      ?? (TAUSCH_AN ? tausche(id, s, istOhneWirkung) : null)
      ?? (FLASCHE_AN ? baueAus(id, s) ?? koche(id, s) : null);
    if (!neu) return;
    if (AUSRUESTUNG_AN) standRef.current = { ...s, ...neu };
    sichere(neu, teamRef.current);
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
    // Eine Tür ist kein besuchter Ort: nichts im Stand vermerken.
    if (id === SCHIEBERORT?.id) { setErstsatz(undefined); setBlicktHinein(false); setOrtOffen(id); return; }
    const bisher = standRef.current;
    setErstsatz(bisher && !MESSADRESSE && !STUECK ? lehrankunft(AKTIVE_REGION, id, bisher.orte) : undefined);
    setBlicktHinein(beginneEinblick(id));
    setOrtOffen(id);
    setStand(alt => {
      if (!alt) return alt;
      // D392: Bei einer Wanderfigur zusätzlich die Station vermerken (`wanderfigur-<id>:<n>`) — das Heft
      // (`spiel/notizbuch.ts`) hält fest, was sie **dort** gesagt hat, auch wenn sie längst weitergezogen ist.
      const figur = HIESIGE_WANDERFIGUREN.find(f => `wanderfigur-${f.id}` === id);
      const station = figur ? stationVon(figur, { ...alt, unberuehrtAnteil: unberuehrtAnteilVon(REVIERWELT, alt) }) : null;
      const dazu = [id, ...(station === null ? [] : [`${id}:${station}${stationstext(figur!.stationen[station], alt).danach ? 'n' : ''}`])].filter(x => !alt.orte.includes(x));
      // Auch bei einer Rückkehr kann der letzte gesicherte Ort weit zurückliegen.
      const neu = standMit(alt, dazu.length ? { orte: [...alt.orte, ...dazu] } : {}, teamRef.current);
      // Eine bekannte Tür am unveränderten Stand löst vor einer Rast keinen
      // eigenen Schreibvorgang aus. Auch der Zeitstempel gehört zur Fassung.
      if (!dazu.length && neu.region === alt.region
        && neu.position[0] === alt.position[0] && neu.position[1] === alt.position[1]) return alt;
      void speichereStand(neu, dazu.length ? undefined : { nurPosition: true });
      return neu;
    });
  }, [standMit]);

  const verbrauche = useCallback((id: string) => {
    setStand(alt => {
      if (!alt) return alt;
      const beutel = { ...alt.beutel, [id]: Math.max(0, (alt.beutel[id] ?? 0) - 1) };
      // Den Beutel und die KP nach dem Gegenzug in derselben Fassung sichern.
      const neu = standMit(alt, { beutel }, teamRef.current);
      void speichereStand(neu);
      return neu;
    });
  }, [standMit]);

  const regionGeheilt = !!stand?.geheilt?.includes(REGENT_ID);
  const gereinigte = useMemo(() => lokaleVorkommenVermerke(stand?.gereinigt ?? [], AKTIVE_REGION), [stand?.gereinigt]);
  const revierstand = stand?.reviere;
  // D809: Was sich nach der Entscheidung ändert, geschieht außer Sicht.
  const [mulde, setMulde] = useState(MULDE_ANFANG);
  /** D798: Der gereinigte Wolf geht gerade nach; bis er da ist, wechselt das Stück seinen Platz nicht. */
  const wolfFolgt = useRef(false), muldeGeprueft = useRef(false);
  useEffect(() => {
    if (!STUECK || !welt || !stand || (mulde.verlassen && mulde.wolfDa)) return;
    const stueck = STUECK, [mx, mz] = nachMetern(stueck.wolf.mulde.ort, welt.bbox);
    const schritt = (geladen: boolean) => {
      const s = standRef.current, p = spielerRef.current?.position, [x, z] = geladen || !p ? s?.position ?? [NaN, NaN] : [p.x, p.z];
      if (s) setMulde(m => muldenschritt(stueck, s, m, Math.hypot(x - mx, z - mz), { folgt: wolfFolgt.current, geladen }));
    };
    // D871: Ein Stand, der fern der Mulde geladen wird, gilt sofort. Sonst stellten sich die Leute vor seinen Augen um.
    if (!muldeGeprueft.current) { muldeGeprueft.current = true; schritt(true); }
    const takt = setInterval(schritt, 1000, false);
    return () => clearInterval(takt);
  }, [welt, !stand, mulde]);
  const lernbogen = useMemo(() => welt ? baueLernbogen(AKTIVE_REGION, ort => nachMetern(ort, welt.bbox)) : undefined, [welt]);
  const einzeltiere = useMemo(() => {
    if (!welt || !stand) return undefined;
    const tiere = [...(STUECK?.region === AKTIVE_REGION ? stuecktiere(STUECK, stand, mulde) : []),
      ...VERHAERTETE.map(({ id, kreatur, stufe, ort, blick }) => ({ id, kreatur, stufe, ort, blick }))];
    if (!tiere.length) return lernbogen?.tiere;
    const gesetzt = tiere.map(({ ort, blick, ...tier }) => {
      const [x, z] = nachMetern(ort, welt.bbox);
      return { ...tier, x, z, drehung: blick * Math.PI / 180 };
    });
    return lernbogen ? [...gesetzt, ...lernbogen.tiere] : gesetzt;
  }, [welt, stand?.gereinigt, stand?.besiegt, mulde, lernbogen]);
  const begleiter = useMemo(() => {
    if (!STUECK || !welt || !stand || mulde.wolfDa || STUECK.region !== AKTIVE_REGION || stueckausgang(STUECK, stand) !== 'gereinigt'
      || stand.auftraege?.[STUECK.auftrag.id] === 'abgeholt') return undefined;
    const { id, bach, anweg } = STUECK.wolf, magd = BEWOHNER.get(STUECK.uebergabe.wer)?.plaetze[STUECK.uebergabe.platz]?.ort;
    const ende = stand.begegnungen?.filter(b => b.gegnerId === id && b.art === 'gereinigt').at(-1);
    const platz = nachMetern(bach.ort, welt.bbox);
    return { id, ab: ende && [ende.x, ende.z] as const, ziel: magd ? nachMetern([magd[0], magd[1]], welt.bbox) : platz, platz, anweg: anweg.map(p => nachMetern(p, welt.bbox)),
      blick: bach.blick * Math.PI / 180, ruht: !!weltKampf, folgt: wolfFolgt, onDa: () => { wolfFolgt.current = false; setMulde(m => ({ ...m, wolfDa: true })); } };
  }, [welt, stand?.gereinigt, stand?.begegnungen, stand?.auftraege, mulde.wolfDa, weltKampf]);
  // D898: Einen Verhärteten erreicht die Heilung der Region nicht.
  const istBefallen = useCallback((id: string) => !gereinigte.has(id) && (istVerhaertet(id) || !regionGeheilt
    && (lernbogen?.nachId.has(id) || id === STUECK?.wolf.id || !!STUECK?.nachTod.some(t => t.id === id) || istZugvorkommen(id, AKTIVE_REGION, revierstand)
      || wildZustand(vorkommenSaatId(id), REGENTEN.get(REGENT_ID)?.befall ?? 0, regionGeheilt) === 'befallen')),
    [gereinigte, regionGeheilt, revierstand, lernbogen]);

  // Den früheren Starter erst erzeugen, wenn der noch nicht umgestellte Regentenpfad ihn braucht.
  const regentenTeam = useCallback(() => {
    if (team.length) return;
    const start = [baueKaempfer(START_KREATUR, 3, 'rein')];
    erfahrungRef.current = [0];
    setTeam(start);
    sichere({}, start);
  }, [team, sichere]);

  const auftragstiere = useMemo(() => auftragstiereAus(HIESIGE_AUFTRAEGE, stand?.auftraege ?? {}, AUFNAHMEBRUECKE), [stand?.auftraege]);
  // D912: Als Text gemerkt, damit nicht jeder neue Beutel die Figur neu aufsetzt.
  const fehltText = FUNDWAFFEN_AN && !MESSADRESSE && stand ? fehlendeWaffen(stand).join() : '';
  const fehlt = useMemo(() => fehltText.split(',').filter(Boolean), [fehltText]);
  const kampfWaffenStufen = useMemo(() => {
    if (WAFFENSTUFE_PROBE) return WAFFENBAU_AN ? kampfbau(WAFFENSTUFE_PROBE) : WAFFENSTUFE_PROBE;
    const stufen = stand?.waffenStufen;
    return stufen && {
      ...(WAFFENBAU_AN ? kampfbau(stufen) : stufen),
      funke: AUSRUESTUNG_AN ? stufen.funke : undefined, ...(fehlt.length ? { fehlt } : {}),
    };
  }, [stand?.waffenStufen, fehlt]);
  const nordhang = useMemo(() => nordhangMolche(stand), [stand]);
  const beginneKampf = useCallback((v: Vorkommen, x: number, z: number) => {
    if (menueSchalter.aktiv() || kampfLaeuftRef.current || weltKampfRef.current || ausstehendeUmweltniederlage.current
      || rastSchreibt.current || aufwachSperre.current || KAMPFPLATZ || gereinigte.has(v.id)) return false;
    if (lernbogen?.nachId.has(v.id)) {
      const gruppe = lernbogen.kampf(v.id, istBefallen, verbraucht);
      return !!gruppe && starteWeltkampf({ id: v.id, wild: v, wildtierOrt: [x, z], wildplaetze: gruppe.plaetze,
        aufstellung: gruppe.aufstellung, beute: {}, stufe: v.stufe, nacht: false });
    }
    if (fadenwirt === 'aktiv' && v.id === MARIONETTE.id) {
      // Auch bei der Wehrvorbereitung kein Fang und kein Wechsel in den alten Rundenkampf.
      return starteWeltkampf({ id: v.id, wild: v, wildtierOrt: [x, z], aufstellung: ['fuchs'],
        beute: {}, stufe: v.stufe, nacht: false, marionette: true });
    }
    const hart = verhaerteterZu(v.id);
    if (hart) {
      return starteWeltkampf({ id: v.id, wild: v, wildtierOrt: [x, z], aufstellung: [hart.gegnerart], beute: {}, stufe: v.stufe, nacht: false, verhaertet: hart });
    }
    const befallen = istBefallen(v.id);
    const art = v.id === STUECK?.wolf.id ? STUECK.wolf.gegnerart : befallen && nordhang?.has(v.id) ? 'myzelmolch'
      : wildbegegnungsArt(v.kreatur, AKTIVE_REGION, befallen, regentenvorbereitung, giltAuftrag(auftragstiere, v.kreatur, befallen));
    if (art === 'runde') {
      regentenTeam();
      setBegegnung({ v, gegner: baueKaempfer(v.kreatur, v.stufe, befallen ? 'befallen' : 'rein') });
      return true;
    }
    if (art) {
      return starteWeltkampf({ id: v.id, wild: v, wildtierOrt: [x, z], aufstellung: [art], beute: {}, stufe: v.stufe, nacht: false });
    }
    return false;
  }, [lernbogen, verbraucht, fadenwirt, istBefallen, gereinigte, nordhang, regentenvorbereitung, auftragstiere, regentenTeam, starteWeltkampf, menueSchalter]);

  /**
   * Was ein Sieg einbringt: Erfahrung für den Kämpfer, der im Feld stand, und mit
   * Glück ein Gegenstand.
   *
   * Erfahrung bekommt **nur der aktive Kämpfer**. Sie auf das ganze Team zu verteilen
   * nimmt dem Wechseln seinen Preis — und der Preis ist die einzige Spannung, die
   * das Wechselsystem hat.
   */
  const belohne = useCallback((v: Vorkommen, i: number): string[] => {
    if (!stand) return [];
    const meldungen: string[] = [];
    let teamDanach = team;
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
    // D882: Bis dahin zählte nur die Länge der ID, alle Tiere mit gleich langer ID trugen dasselbe.
    let zug = 0;
    const wurf = () => idAnteil(`beute:${vorkommenSaatId(v.id)}:${zug++}`);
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

  const beendeKampf = useCallback((ende: KampfEnde, feldplatz: number) => {
    const v = begegnung?.v;
    const gegner = begegnung?.gegner;
    setBegegnung(null);
    if (!v || !gegner || !stand) return;

    if (ende === 'gefangen' && wirdGereinigt(auftragstiere, v.kreatur, istBefallen(v.id))) {
      // D881: Der Auftrag will das Tier rein und am Leben, nicht im Team.
      setHinweis(`${KREATUREN.get(v.kreatur)?.linie ?? v.kreatur} gereinigt.`);
      sichere({ gereinigt: [...stand.gereinigt, v.id], gesehen: [...new Set([...stand.gesehen, v.kreatur])] }, team);
      return;
    }

    if (ende === 'gefangen') {
      if (team.length >= TEAM_MAX) {
        setHinweis('Team ist voll — die Kreatur bleibt frei.');
        sichere({ gesehen: [...new Set([...stand.gesehen, v.kreatur])] }, team);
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
      setHinweis('Das Team ist erschöpft. Du hast dich zurückgezogen.');
      sichere({}, geheilt);
      return;
    }

    if (ende === 'sieg') {
      const meldungen = belohne(v, feldplatz);
      setHinweis(meldungen.length ? meldungen.join(' · ') : null);
      return;
    }
    sichere({ gesehen: [...new Set([...stand.gesehen, v.kreatur])] }, team);
  }, [begegnung, stand, team, sichere, belohne, auftragstiere, istBefallen]);

  /**
   * Rasten: Team auf volle KP.
   *
   * Der Grund steht in G-35 — ohne Heilung außerhalb des Kampfes war die
   * **Niederlage** der zuverlässigste Weg zu vollen KP, weil sie vollständig
   * heilt. Gegenstände haben das entschärft; wer keinen Sud mehr hat, stand aber
   * weiterhin vor derselben Wahl. Der Preis der Zuflucht ist der Weg dorthin, und
   * das ist der richtige Preis: eine Entscheidung über die Route, keine Ressource.
   *
   * Das Warten in der Zuflucht geht durch dieselbe Schreibung und zählt genau eine Rast.
   */
  const rastSchreibt = useRef(false);
  const raste = useCallback((wartenBis?: Warteziel) => {
    const stand = standRef.current;
    const ort = ortOffen ? ORTE.get(ortOffen) : undefined;
    if (!stand || !ort || ort.art !== 'zuflucht' || ort.region !== AKTIVE_REGION || rastSchreibt.current) return;
    rastSchreibt.current = true;
    const wartebeginn = wartenBis ? UHR.stand : undefined;
    const vorher = standMit(stand, {}, teamRef.current);
    const voll = teamRef.current.map(k => ({ ...k, kp: k.maxKp }));
    // D1849: Vor dem Wechsel nach draußen abblenden. Die Ankunftsblende hält auch die Weltfigur an.
    if (saalgehen.current) ANKUNFTSBLENDE.schliesse(performance.now());
    schliesseOrtsfenster();
    // D417: Die Marke füllt sich an der Zuflucht. Team, Marke und Aufwachort
    // gehen bis zur Bestätigung ausschließlich in die Paar-Schreibung.
    const marke = { ladung: ladungNachRast({ ladung: markenLadung(stand), fassung: markenFassung(stand), zuflucht: true, ruhig: false }, REVIERREGELN) };
    const erholung = { marke, letzteZuflucht: ort.id, team: standMit(stand, {}, voll).team, leben: VOLL };
    void speichereStand(vorher, {
      rast: true,
      wartenBis,
      erholung,
      fuelltTauchluft: (vorher.beutel[BEWEGUNG.kaelte.anzug] ?? 0) > 0,
      berechneReviere: bereit => reviereBeiRast(REVIERWELT, REVIERREGELN, bereit, REGENT_ID),
      schliesstTalwandelAb: !MESSADRESSE && !ORTSPARAMETER.has('stube'),
      beiErfolg: (geschrieben) => {
        if (!seitennavigation.darfSchreiben()) return;
        if (geschrieben.tauchluft && geschrieben.tauchluft.fuellung > tauchluft.current.fuellung) {
          tauchluft.current = geschrieben.tauchluft;
        }
        const bestaetigt = {
          reviere: geschrieben.reviere,
          ...(geschrieben.tauchluft ? { tauchluft: tauchluft.current } : {}),
          ...(geschrieben.talwandel === true ? { talwandel: true as const } : {}),
        };
        lebensvorrat.current = VOLL;
        if (standRef.current) {
          const jetzt = standMit(standRef.current, {}, teamRef.current);
          const erholt = uebernimmRastErholung(jetzt, vorher, geschrieben, !!wartenBis);
          const mannschaft = teamRef.current.map((k, i) => ({ ...k, kp: erholt.team[i].kp }));
          teamRef.current = mannschaft;
          setTeam(mannschaft);
          standRef.current = { ...erholt, ...bestaetigt };
        }
        setStand(alt => alt && { ...uebernimmRastErholung(alt, vorher, geschrieben, !!wartenBis), ...bestaetigt });
        if (wartenBis) setTageszeit(stelleUhr(geschrieben, wartebeginn));
        else if (BEWOHNER_AN || WETTER_AN) setTageszeit(schlafe());
        setRastmeldung({ ort: ort.id, stand: geschrieben });
      },
    }).finally(() => { rastSchreibt.current = false; });
  }, [standMit, ortOffen, schliesseOrtsfenster]);

  /** Was der Spieler getan hat — die einzige Quelle für den Auftragsfortschritt. */
  const taten = useMemo(() => tatenAus(AKTIVE_REGION, stand ?? {}), [stand]);
  const auftragstaten = useMemo(() => auftragstatenAus(AKTIVE_REGION, stand ?? {}, AUFNAHMEBRUECKE), [stand]);
  const bewohnerAbends = tageszeit >= 0.74 || tageszeit < 0.2;

  /** Die Karte folgt derselben Auftragslage wie das Ortsfenster. */
  const auftragsziel = useMemo(() => {
    if (!stand || !welt) return undefined;
    const ziel = auftragsmarke(HIESIGE_AUFTRAEGE, stand.auftraege, auftragstaten, AKTIVE_REGION, {
      geber: ortVon,
      fund: id => FRAGMENTE.get(id),
      regent: id => REGENTEN.get(id),
      abends: bewohnerAbends,
    });
    if (!ziel) return undefined;
    const [x, z] = nachMetern(ziel.ort, welt.bbox);
    return { x, z, name: ziel.name, geber: ziel.art === 'abholen' ? AUFTRAEGE.find(a => a.id === ziel.auftrag)?.geber : undefined };
  }, [stand, welt, auftragstaten, ortVon, bewohnerAbends]);

  /**
   * Gleiter frei? Abgeleitet aus dem Weltzustand, nicht gespeichert (D56).
   *
   * Das Traversal-Dokument setzt Gleiten auf „Kapitel 2". Im Spielverlauf ist das
   * derselbe Moment: Kapitel 1 endet mit dem Flussvater. Ein eigenes Feld
   * `gleiterFrei` im Spielstand wäre eine zweite Wahrheit über denselben
   * Sachverhalt — und die driftet, sobald irgendwo ein Haken fehlt.
   */
  const gleiterFrei = useMemo(() => LOHN_AN ? gleiterNachLohn(taten.regenten, stand ?? {}) : gleiterOffen(taten.regenten), [taten.regenten, stand]);
  const [gleitet, setGleitet] = useState(false);

  const nimmAuftrag = useCallback((id: string) => {
    const neu = standRef.current && nimmAn(standRef.current, id);
    if (!neu) return;
    sichere(neu);
    setHinweis(null);
    setQuittung({ text: `Auftrag angenommen: ${AUFTRAEGE.find(a => a.id === id)?.titel ?? id}` });
  }, [sichere]);

  /** Belohnung abholen. Erst hier ist ein Auftrag zu Ende — nicht beim letzten Schlag. */
  const holeAuftrag = useCallback((id: string) => {
    const a = AUFTRAEGE.find(x => x.id === id), neu = a && standRef.current && holeAb(standRef.current, a);
    if (!a || !neu) return;
    const teile = Object.entries(a.belohnung).map(([gid, n]) => `${n}× ${GEGENSTAENDE.get(gid)?.name ?? gid}`);
    sichere(neu);
    setHinweis(null);
    setQuittung({ text: teile.length ? `${a.titel} erledigt · ${teile.join(', ')}` : `${a.titel} erledigt` });
  }, [sichere]);

  /** Bewohner mit Tageslauf und Gespräch (D864, `?bewohner=1`). Alles Weitere in `src/bewohner/`. */
  const meter = useMemo(() => (welt ? (ll: readonly [number, number]) => nachMetern([ll[0], ll[1]], welt.bbox) : undefined), [welt]);
  const bewohner = benutzeBewohner({ mulde, wanderer, imKampf: begegnung !== null || regentKampf !== null || !!weltKampf, stand, standRef, taten: auftragstaten, region: AKTIVE_REGION, meter, spieler: spielerRef,
    still: menuepause || begegnung !== null || regentKampf !== null || !!weltKampf || KAMPFPLATZ, sichere, nimmAuftrag, holeAuftrag, onEnde: schliesseOrtsfenster });
  gespraechEnde.current = bewohner.schliesse;
  /** Alle zehn Sekunden neu: Der Geber geht im Schritt, die Marke muss nicht zittern. */
  const zehntel = Math.floor(tageszeit * 144);
  const auftragsort = useMemo(() => auftragsziel && beimGeber(auftragsziel, bewohner.gaenge, performance.now()),
    [auftragsziel, bewohner.gaenge, zehntel]);
  const eimer = benutzeEimer({ eimer: stand?.eimer, fragmente: stand?.fragmente, auftrag: STUECK ? stand?.auftraege[STUECK.auftrag.id] : undefined,
    meter, hiesig: STUECK?.region === AKTIVE_REGION, sichere, hinweis: text => setQuittung({ text }) });
  const marken = useMemo(() => (bewohner.gaenge.size ? ortsmarken.map(o => ({ ...o, tag: bewohner.gaenge.get(o.id) })) : ortsmarken),
    [ortsmarken, bewohner.gaenge]);

  // Erneute Prüfung beim Auslösen. Ein alter Knopf darf außerhalb der
  // Reichweite weder einen Fund liefern noch Kulturen verbrauchen.
  const beimRegenten = (auswahl: RegentenAuswahl | null = null) => {
    const p = spielerRef.current?.position;
    const eingabeFrei = auswahl ? auswahl.regent === REGENT_ID && orttasten.bereit() : !orttasten.aktiv();
    return !!p && !!regent && regentNah && eingabeFrei && !fundtasten.istAktiv()
      && !kampfLaeuftRef.current && inReichweite(p, regent.ort, wehrlager.current, REGENT_AB);
  };
  const oeffneRegentenwahl = () => {
    if (!beimRegenten()) return;
    const auswahl = regententasten.oeffne(REGENT_ID, () => orttasten.beginne());
    if (!auswahl) return;
    regentenPad.oeffne();
    regentenRueckkehr.current = true;
    setRegentenwahlBereit(false);
    setRegentenwahl(auswahl);
  };
  const waehleRegentenaktion = (aktion: Regentenaktion, auswahl: RegentenAuswahl | null = null) => {
    const r = REGENTEN.get(REGENT_ID);
    const aktuell = standRef.current;
    if (!aktuell || !r || !regentenAktionen(r, aktuell, regentenvorbereitung).includes(aktion)) return;
    const heilung = aktion === 'reinigen' || aktion === 'umschreiben';
    const neu = heilung ? regentenfortschritt(r, aktuell, aktion) : null;
    if ((heilung && !neu) || !regententasten.ausloesen(auswahl, beimRegenten(auswahl))) return;
    if (auswahl) {
      regentenPad.schliesse();
      orttasten.schliesst();
      setRegentenwahl(null);
    }
    if (neu) {
      setRegentenvorbereitung(false);
      sichere(neu);
      setHinweis(r.ortstexte.heilung);
    } else if (aktion === 'stellen') {
      regentenTeam();
      setRegentenvorbereitung(false);
      const gegner = baueRegent(REGENT_ID);
      if (REGENT_PHASE > 0) gegner.kp = kpVorPhase(gegner, REGENT_PHASE);
      setRegentKampf(gegner);
    } else if (aktion === 'vorbereiten') {
      regentenTeam();
      setRegentenvorbereitung(true);
    } else if (aktion === 'vorbereitung-beenden') {
      setRegentenvorbereitung(false);
    }
  };
  useLayoutEffect(() => regententasten.nachCommit(), [regententasten, stand, regentKampf, regentenvorbereitung]);

  const beendeRegent = useCallback((ende: KampfEnde) => {
    setRegentKampf(null);
    if (!stand) return;
    if (ende === 'sieg') {
      const r = REGENTEN.get(REGENT_ID);
      const neu = r && regentenfortschritt(r, stand, 'sieg');
      if (r && neu) {
        setHinweis(r.ortstexte.sieg);
        sichere(neu, team);
      }
      return;
    }
    if (ende === 'niederlage') {
      const geheilt = team.map(k => { k.kp = k.maxKp; return k; });
      setTeam([...geheilt]);
      if (REGENTENTEXTE) setHinweis(REGENTENTEXTE.rueckzug);
      sichere({}, geheilt);
      return;
    }
    sichere({}, team);
  }, [stand, team, sichere]);

  /** D905: „Stellen“ beginnt den Echtzeitkampf. Alles andere läuft über `waehleRegentenaktion`. */
  const amRegenten = (aktion: Regentenaktion, auswahl: RegentenAuswahl | null = null) => {
    const r = REGENTEN.get(REGENT_ID), st = standRef.current;
    if (!REGENTEN_ECHTZEIT || aktion !== 'stellen') { waehleRegentenaktion(aktion, auswahl); return; }
    if (!r || !st || !regentenAktionen(r, st, false).includes(aktion) || !regententasten.ausloesen(auswahl, beimRegenten(auswahl))) return;
    if (auswahl) { regentenPad.schliesse(); orttasten.schliesst(); setRegentenwahl(null); }
    if (!starteWeltkampf({ id: `regent:${REGENT_ID}`, regent: REGENT_ID, aufstellung: ['kapsel'], beute: {}, stufe: 1, nacht: false })) regententasten.nachCommit();
  };
  // Nach einem Rückzug ändert sich der Spielstand nicht. Ohne diese Freigabe ließe er sich kein zweites Mal stellen.
  useLayoutEffect(() => regententasten.nachCommit(), [regententasten, weltKampf]);
  /** D905: Sieg und Rückzug am Regenten. Die Niederlage läuft wie bei jedem Kampf über `kampfVorbei` (Aufwachen in der Zuflucht). */
  const regentenkampfVorbei = (alt: Weltkampf, meldung: Kampfmeldung) => {
    const r = REGENTEN.get(alt.regent ?? '');
    if (!r || weltKampfRef.current !== alt) return;
    if (meldung.art !== 'rueckzug' && !(meldung.art === 'regulaer' && meldung.sieg)) { kampfVorbei(alt, meldung); return; }
    if (!alt.abschluss.uebernimm(meldung)) return;
    weltKampfRef.current = null;
    setWeltKampf(null);
    const st = standRef.current;
    const neu = !st || meldung.art === 'rueckzug' ? null
      : KAMPFPROBE && r.id === 'flussvater' ? wehrsieg(r, st, meldung) : regentenfortschritt(r, st, 'sieg');
    setHinweis(neu ? r.ortstexte.sieg : r.ortstexte.rueckzug);
    if (neu) sichere(neu);
  };
  const regentenkampf = useMemo(() => {
    const daten = REGENTEN.get(weltKampf?.regent ?? ''), kampf = REGENTENKAEMPFE.get(weltKampf?.regent ?? '');
    return daten && kampf ? { daten, kampf, phase: REGENT_PHASE < daten.phasen.length ? REGENT_PHASE : 0, name: (id: string) => MOVES.get(id)?.name ?? id } : undefined;
  }, [weltKampf?.regent]);

  const molchkampfhilfe = useMemo(() =>
    !MESSADRESSE && stand && weltKampf?.wild && weltKampf.aufstellung[0] === 'myzelmolch'
      ? fahlmoosMolchhinweis(stand, weltKampf.wild.id) : undefined, [stand, weltKampf]);
  const imKampf = begegnung !== null || regentKampf !== null;

  const lehrwege = useMemo<Lehrwege>(() => {
    if (!WETTER_AN || !welt || AKTIVE_REGION !== WEG.region) return [];
    const weg = WEG.stationen.map(s => nachMetern(s.ort, welt.bbox));
    const weiher = lernwerte.weiher;
    const abzweig = WEG.stationen.findIndex(s => s.id === weiher.station);
    return lernbogen && abzweig >= 0 ? [weg, [weg[abzweig], ...weiher.zugang, weiher.ufer, weiher.wende]] : [weg];
  }, [welt, lernbogen]);
  const fest = !!(regentKampf || weltKampf?.regent || (weltKampf && lernbogen?.nachId.has(weltKampf.id)));
  const lehrzeit = WETTER_AN && (!!lernbogen || !stand?.orte.includes(WEG.ankunft.bewohner));
  const wettertag = WETTER_AN ? Math.floor(UHR.stand) : 0;
  useLayoutEffect(() => {
    if (WETTER_AN && welt) WETTER.stelle(wettertag + tageszeit, welt.hoeheMin, lehrzeit ? lehrwege : [], fest);
  }, [wettertag, tageszeit, welt, lehrzeit, lehrwege, fest]);

  // D822: Tastatur und Pad haben keinen Klick auf die Meldung. Wer das Feldbuch öffnet, hat sie gesehen.
  useEffect(() => { if (menueOffen) setHinweis(null); }, [menueOffen]);

  // D821: Umgebungston und Schritte hängen an keinem Bildtakt.
  const tonStill = useRef(false); tonStill.current = menuepause || imKampf;
  useEffect(() => {
    if (!welt) return;
    const raster = { biome: welt.biome, ...regionsMasse(welt.bbox) };
    let letzte = performance.now();
    const takt = window.setInterval(() => {
      const jetzt = performance.now(), dtS = (jetzt - letzte) / 1000;
      letzte = jetzt;
      taktUmwelt({ raster, position: spielerRef.current?.position, tageszeit: tageszeitRef.current, still: tonStill.current, dtS, region: AKTIVE_REGION });
    }, 60);
    return () => window.clearInterval(takt);
  }, [welt]);
  // Erst außerhalb des Ortsfensters kann die Bestätigung gelesen werden.
  // Reiseknöpfe und Speicherwarnungen haben eigene Zustände und keine Frist.
  const kurzeMeldung = menuepause || imKampf || hinweis || rastmeldung ? null : quittung;
  useEffect(() => kurzeMeldung ? planeMeldungsende(kurzeMeldung, setQuittung, window) : undefined, [kurzeMeldung]);
  useEffect(() => { if (hinweis || rastmeldung) setQuittung(null); }, [hinweis, rastmeldung]);
  // D899: Die Rast entscheidet auch hier. Beim Laden läuft es ebenso, damit ein Abbruch nach der Rast nichts kostet.
  const rasten = stand?.reviere.rasten;
  useEffect(() => {
    const lohn = TAUSCH_AN && !MESSADRESSE && standRef.current ? ruhelohn(REVIERWELT, REVIERREGELN, standRef.current) : null;
    if (!lohn) return;
    sichere(lohn.stand, teamRef.current);
    setQuittung({ text: `${lohn.reviere.length === 1 ? 'Ein Revier ist' : `${lohn.reviere.length} Reviere sind`} zur Ruhe gekommen · ${
      Object.entries(lohn.gibt).map(([g, n]) => `${n}× ${GEGENSTAENDE.get(g)?.name ?? g}`).join(', ')}` });
  }, [rasten, sichere]);
  // D900: Trinken in der freien Welt, mit festem Boden unter den Füßen. Im Kampf gilt die Regel aus `kampf/echtzeit.ts` (D903).
  const trinkeRef = useRef(() => {});
  /** D907: Der Schluck stößt die Wirkung des Krauts an. */
  const trinkeKraut = useRef<(kraut?: readonly string[]) => void>(() => {});
  trinkeRef.current = () => {
    const s = standRef.current;
    if (!FLASCHE_AN || !s || !menueFrei.current() || menueSchalter.aktiv() || rastSchreibt.current || gleitet || tauchlage.current !== 'land') return;
    const schluck = trinke(s, lebensvorrat.current);
    if (schluck.art !== 'getrunken') {
      setQuittung({ text: schluck.art === 'heil' ? 'Du bist unverletzt.' : 'Die Sudflasche ist leer. Bei der nächsten Rast wird sie voll.' });
      return;
    }
    lebensvorrat.current = schluck.leben;
    trinkeKraut.current(schluck.kraut);
    // Gleich nachziehen: Ein zweiter Druck vor dem nächsten Bild zählt sonst denselben Schluck noch einmal.
    standRef.current = { ...s, ...schluck.stand };
    sichere(schluck.stand, teamRef.current);
  };
  // D903: Im Kampf entscheidet die Regel in `kampf/echtzeit.ts`, hier wird der verbrauchte Schluck nur gebucht. Das Leben
  // schreibt der Kampf selbst in den Vorrat, deshalb zählt vom Ergebnis nur der Stand.
  const bucheSchluck = () => {
    const s = standRef.current, schluck = s && trinke(s, 0);
    if (!s || schluck?.art !== 'getrunken') return;
    trinkeKraut.current(schluck.kraut);
    standRef.current = { ...s, ...schluck.stand };
    sichere(schluck.stand, teamRef.current);
  };
  // Die Probe liefert je eine eingesetzte Füllung. Nachschub, Köder und
  // Schlingen stammen in der Welt aus dem echten Beutel, in der Übung nie.
  const gurt = useMemo(() => !GERAETEPROBE ? undefined : neuerGurt(KAMPFPLATZ ? undefined : {
    anzahl: id => standRef.current?.beutel[id] ?? 0,
    nimm: id => {
      const s = standRef.current;
      if (!s || rastSchreibt.current || !sichereRef.current || !(s.beutel[id] > 0)) return false;
      const beutel = { ...s.beutel, [id]: s.beutel[id] - 1 };
      standRef.current = { ...s, beutel };
      sichereRef.current({ beutel }, teamRef.current);
      return true;
    },
  }), []);
  const flaschenkraut = stand ? krautwirkung(beigabenIn(stand)) : null;
  const imFlaschenkampf = FLASCHE_AN && stand && weltKampf ? flascheninhalt(stand) : undefined;
  const kampfFlasche = imFlaschenkampf && {
    schlucke: imFlaschenkampf.schlucke + imFlaschenkampf.lose, staerke: imFlaschenkampf.staerke, onSchluck: bucheSchluck,
    ...(flaschenkraut?.nachheilung ? { nachheilung: { anteil: flaschenkraut.nachheilung, dauerS: flaschenkraut.nachheilungS, schlucke: imFlaschenkampf.schlucke } } : {}),
  };
  const zieheAn = (id: string) => {
    const s = standRef.current, neu = s && ziehe(id, s, GEGENSTAENDE);
    if (!s || !neu || rastSchreibt.current) return;
    standRef.current = { ...s, ...neu };
    sichere(neu, teamRef.current);
  };
  const nimmHeilmittel = (id: string) => {
    const s = standRef.current, w = GEGENSTAENDE.get(id)?.wirkung;
    if (!s || w?.art !== 'heilung' || rastSchreibt.current) return;
    const griff = nimm(id, w.anteil, s, lebensvorrat.current);
    if (griff.art !== 'getrunken') return;
    lebensvorrat.current = griff.leben;
    standRef.current = { ...s, ...griff.stand };
    sichere(griff.stand, teamRef.current);
  };
  useEffect(() => {
    if (!FLASCHE_AN) return;
    const taste = (e: KeyboardEvent) => {
      if (!e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && aktionenVon(e.code).includes('trinken')) trinkeRef.current();
    };
    window.addEventListener('keydown', taste);
    return () => window.removeEventListener('keydown', taste);
  }, []);
  useEffect(() => {
    if (!CONTROLLER || !REITPROBE || !reittierKandidat) return;
    return bindeReitprobe(window,
      () => menueFrei.current() && !menueSchalter.aktiv() && !gleitet && tauchlage.current === 'land',
      () => setImSattel(v => !v));
  }, [reittierKandidat, menueSchalter, gleitet]);
  const ortHudFrei = !aufwachziel && !imKampf && !weltKampf && !KAMPFPLATZ && !menueOffen && !heldEditorSichtbar && !fragment;
  const innenOrt = ortHudFrei ? ortVon(ortOffen) : undefined;
  const spindImSpiel = !MESSADRESSE && !ORTSPARAMETER.has('stube');
  const spind = spindImSpiel && stand ? tauchzeugSpind(innenOrt?.id, stand) : undefined;
  const oeffneSpind = () => {
    const aktuell = standRef.current;
    const position = spielerRef.current?.position;
    if (!aktuell || !innenOrt || !welt || !position || ortNah !== innenOrt.id || !spindImSpiel
      || !orttasten.bereit() || rastSchreibt.current || !seitennavigation.darfSchreibauftragAnnehmen()) return;
    // Mit Aktionsblick liegt die Rastmarke am Eingang, die Kartenkoordinate oft im Gebäude.
    const { ziel, marke } = letzteWahl.current;
    if (AKTIONSBLICK_AN && (ziel !== innenOrt.id || !marke)) return;
    const [x, z] = marke ? [marke[0], marke[2]] : nachMetern(innenOrt.ort, welt.bbox);
    if (Math.hypot(position.x - x, position.z - z) >= ORT_AB) return;
    const entnommen = entnimmTauchzeug(innenOrt.id, aktuell);
    if (entnommen === aktuell) return;
    const neu = standMit(entnommen, {}, teamRef.current);
    standRef.current = neu;
    setStand(neu);
    void speichereStand(neu);
    setHinweis(null);
    setQuittung({ text: TAUCHZEUG_ENTNOMMEN });
  };
  const ortAngebot = ortHudFrei && !ortOffen
    ? nah && typeof nah !== 'string' && !gelesen.has(nah.id) ? { art: 'fund' as const, id: nah.id } : ortVon(ortNah)
    : undefined;
  // D1786: Vor der offenen Hüttentür entsteht der erste Raum schon nebenher.
  const vorWehrtuer = ortAngebot === SCHIEBERORT && !!ortAngebot && !!stand && huetteOffen(stand);
  useEffect(() => { if (!vorWehrtuer) return; const ab = new AbortController(); void ladeWehrkammer().then(m => { if (!ab.signal.aborted) m.bereiteVor(ab.signal); }); return () => ab.abort(); }, [vorWehrtuer]);
  const vorladeOrt = ortAngebot?.art === 'fund' ? undefined : ortAngebot;
  useEffect(() => { if (vorladeOrt) ladeStubeVor(vorladeOrt); }, [vorladeOrt]);
  // Ein eingerichteter Raum entsteht verborgen, sobald sein Knopf steht, und bleibt, bis man weggeht. So wartet beim Eintreten niemand.
  const [vorbau, setVorbau] = useState<string | null>(null);
  useEffect(() => {
    if (vorladeOrt?.innen && bautVorDerTuer(vorladeOrt.id)) setVorbau(vorladeOrt.id);
    else if (vorbau && (ortOffen ?? ortNah) !== vorbau) setVorbau(null);
  }, [vorladeOrt, vorbau, ortOffen, ortNah]);
  // D901: Vögel und Kleintiere nehmen die Marke ohne Kampf an. D904: Will ein Auftrag sie los sein, genügt Losrennen.
  const kleintier = benutzeKleintier(KLEINTIERE_AN, {
    spieler: spielerRef,
    frei: () => menueFrei.current() && !menueSchalter.aktiv() && !rastSchreibt.current,
    ladung: () => (standRef.current ? markenLadung(standRef.current) : 0),
    fertig: tier => {
      const erloest = erloesbar(tier, true);
      const neu = standRef.current && reinigeKleintier(standRef.current, tier, AKTIVE_REGION, Date.now(), erloest);
      if (!neu) return;
      sichere(neu.stand, teamRef.current);
      for (const e of neu.ereignisse) meldeBegegnungRef.current(e);
      setQuittung({ text: `${KREATUREN.get(tier.kreatur)?.stufen[0].name ?? tier.kreatur} ${erloest ? ERLOESEN.texte.kleintier : 'gereinigt'} · Marke ${neu.stand.marke.ladung} von ${markenFassung({ ...standRef.current!, ...neu.stand })}` });
    },
    vertrieben: tier => {
      const neu = standRef.current && vertreibeKleintier(standRef.current, tier);
      if (!neu) return;
      setFlieht(f => new Set([...f, tier.id]));
      window.setTimeout(() => setFlieht(f => new Set([...f].filter(id => id !== tier.id))), KLEINTIERE.flucht.dauerS * 1000);
      sichere(neu, teamRef.current);
      setQuittung({ text: `${KREATUREN.get(tier.kreatur)?.stufen[0].name ?? tier.kreatur} vertrieben` });
    },
  });
  const { melde: meldeKleintier } = kleintier;
  const begegne = useCallback((v: Vorkommen, x: number, z: number) => {
    if (flieht.has(v.id)) return false;
    const jagd = auftragstiere.jagd.has(v.kreatur), gesund = !istBefallen(v.id);
    if (regentenvorbereitung || nordhang?.has(v.id) || (jagd ? !KLEINTIERE_AN || gereinigte.has(v.id) : gesund) || !istKleintier(v.kreatur, AKTIVE_REGION)) {
      return beginneKampf(v, x, z);
    }
    meldeKleintier(v.id, v.kreatur, x, z, { jagd, gesund, mutation: v.mutation });
    return false;
  }, [regentenvorbereitung, nordhang, auftragstiere, istBefallen, gereinigte, flieht, beginneKampf, meldeKleintier]);
  const inGriffweite = benutzeNaehe<'buendel' | 'waffe' | 'liegend'>((BUENDEL_AN || FUNDWAFFEN_AN || !!stand?.liegende?.length) && !MESSADRESSE, () => {
    const s = standRef.current, o = spielerort();
    if (!s || !o) return null;
    if (naechsterLiegender(s, { region: AKTIVE_REGION, x: o.x, z: o.z })) return 'liegend';
    if (FUNDWAFFEN_AN && welt && waffeInDerNaehe(s, AKTIVE_REGION, o, q => nachMetern(q, welt.bbox))) return 'waffe';
    return BUENDEL_AN && naechstesBuendel(s, { region: AKTIVE_REGION, x: o.x, z: o.z }) ? 'buendel' : null;
  });
  // Wer neben einem Fundstück liegt, geht vor. Sonst käme man an den Gleiter am Quelltopf nicht heran.
  const liegendAngebot = inGriffweite === 'liegend' && !!stand?.liegende?.length;
  const buendelangebot = !!inGriffweite && ortHudFrei && !ortOffen && (!ortAngebot || liegendAngebot) && !regentNah && !eimer.angebot && (inGriffweite !== 'liegend' || liegendAngebot);
  // D907: Kräuter. Die Wirkung hängt am Schluck, nicht am Spielstand: Nach dem Laden ist sie verflogen.
  const pflueckstellen = useMemo(() => FLASCHE_AN && welt ? stellenIn(AKTIVE_REGION, o => nachMetern(o, welt.bbox)) : [], [welt]);
  const kraeuter = benutzeKraeuter(FLASCHE_AN, {
    stellen: pflueckstellen, ort: () => spielerRef.current?.position, stand: () => standRef.current, laeuft: () => !menuepause && !rastSchreibt.current,
    imKampf: () => kampfLaeuftRef.current, heile: anteil => { lebensvorrat.current = Math.min(VOLL, lebensvorrat.current + anteil); },
  });
  trinkeKraut.current = kraeuter.trinke;
  const krautstelle = kraeuter.nah && !buendelangebot && ortHudFrei && tauchlage.current === 'land' && !gleitet && !ortOffen && !ortAngebot && !regentNah && !eimer.angebot
    && kleintier.anzeige.lage === 'fern' ? kraeuter.nah : null;
  const krautpasst = !!krautstelle && !!stand && passtNoch(krautstelle.gegenstand, stand, GEGENSTAENDE) > 0;
  const pflueckeHier = () => {
    const s = standRef.current, ernte = s && krautstelle && !rastSchreibt.current && menueFrei.current() ? pfluecke(krautstelle, s, GEGENSTAENDE) : null;
    if (!s || !krautstelle || !ernte) return;
    standRef.current = { ...s, ...ernte.stand };
    sichere(ernte.stand, teamRef.current);
    setQuittung({ text: `${ernte.menge}× ${GEGENSTAENDE.get(krautstelle.gegenstand)?.name}. ${krautstelle.einmalig ? 'Hier wächst keine mehr nach.' : `In ${SAMMELSTELLEN.nachRasten} Rasten wächst hier wieder etwas.`}` });
  };
  const gibKraut = (id: string) => {
    const s = standRef.current, neu = s && !rastSchreibt.current ? gibBei(id, s) : null;
    if (!s || !neu) return;
    standRef.current = { ...s, ...neu };
    sichere(neu, teamRef.current);
  };
  // Die Welt führt das Wasser je Stück, das geöffnete Feldbuch liest den ruhenden Stand.
  const kleidernaesse = useMemo(() => AUSRUESTUNG_AN || WETTER_AN ? new Kleidernaesse() : undefined, []);
  const getrageneWerte = KLEIDUNG_AN && stand ? kleidungswerte(stand, GEGENSTAENDE) : undefined, kraut = kraeuter.wirkt;
  const vital = FLASCHE_AN && stand?.gebraut ? vitalwerte(stand) : undefined, mehrLeben = vital?.leben ?? 0, mehrAusdauer = vital?.ausdauer ?? 0;
  useEffect(() => { ausdauer.current = { ...ausdauer.current, max: AUSDAUER_MAX + mehrAusdauer }; }, [mehrAusdauer]);
  const markenwerte = useMemo(() => TECHNIKEN_AN && stand ? griffwerte(stand) : undefined, [stand?.gelernt]);
  const technik = useMemo(() => TECHNIKEN_AN && stand ? kampftechnik(stand) : undefined, [stand?.gelernt]);
  const kampfwerte = useMemo(() => {
    const k = getrageneWerte ?? (kraut || mehrLeben || markenwerte || technik ? OHNE_KLEIDUNG : undefined);
    return k && { ...k, erholung: k.erholung * (kraut?.erholung ?? 1), griff: k.griff + (kraut?.griff ?? 0), leben: mehrLeben, marke: markenwerte, technik };
  }, [technik, markenwerte, mehrLeben, getrageneWerte?.schaden, getrageneWerte?.erholung, getrageneWerte?.griff, getrageneWerte?.stoff, kraut]);
  const kleintierangebot = !buendelangebot && kleintier.anzeige.lage !== 'fern' && ortHudFrei && !ortOffen && !ortAngebot && !regentNah && !eimer.angebot;
  const reiseangebot = sichtbaresReiseangebot(uebergang, hinweis,
    !ortHudFrei || !!ortOffen || !!ortAngebot || regentNah || regentenvorbereitung || (diagnose && schalterOffen));
  const reisedialog = reiseanfrage && (reist || reiseanfrage === reiseangebot) ? reiseanfrage : null;
  const regentAktiv = regentNah && ortHudFrei && !ortOffen && !reisedialog;
  const regentDaten = REGENTEN.get(REGENT_ID);
  const regentenoptionen = regentDaten && stand ? offeneRegentenaktionen(regentDaten, stand, regentenvorbereitung) : [];
  const regentendialog = regentAktiv && regentenoptionen.length && regentenwahl?.regent === REGENT_ID
    ? regentenwahl : null;
  const dialogId = REGION && welt && stand && !fehler
    ? innenOrt?.id ?? (reisedialog ? `reise:${reisedialog.nach}`
      : regentendialog ? `regent:${regentendialog.regent}` : undefined)
    : undefined;
  const aufwachAnkunftFehler = ankunftFehler && new URLSearchParams(location.search).has('aufwachen');
  const aufwachdialogSichtbar = aufwachAnkunftFehler || (!ankunftFehler && !!aufwachziel && aufwachFehler);
  const menueMoeglich = !!(REGION && welt && stand && !fehler && !ankunftOffen && !ankunftFehler
    && !aufwachziel && !reist && !heldEditorSichtbar && !fragment && !ortVon(ortOffen)
    && !reiseanfrage && !regentenwahl && !imKampf);
  const menueGrundFrei = menueMoeglich && !KAMPFPLATZ;
  const pauseMoeglich = menueGrundFrei || (CONTROLLER && menueMoeglich && KAMPFPLATZ);
  const menueWeltFrei = menueGrundFrei && !weltKampf;
  // D1282: Im Echtzeitkampf gibt das Menü nur Pause und Einstellungen (`pauseFrei`). Alles Übrige bleibt an `menueWeltFrei`.
  useLayoutEffect(() => {
    menueFrei.current = () => menueWeltFrei && !fundtasten.istAktiv() && !orttasten.aktiv()
      && !reisetasten.aktiv() && !regententasten.aktiv() && !aufwachdialog.current
      && !kampfLaeuftRef.current && !weltKampfRef.current
      && !ausstehendeUmweltniederlage.current && !aufwachSperre.current;
    pauseFrei.current = () => pauseMoeglich && !fundtasten.istAktiv() && !orttasten.aktiv()
      && !reisetasten.aktiv() && !regententasten.aktiv() && !aufwachdialog.current
      && !ausstehendeUmweltniederlage.current && !aufwachSperre.current;
    if (menueOffen && !pauseMoeglich) setMenueOffen(false);
  });
  useLayoutEffect(() => {
    if (menueSchalter.nachCommit(menueOffen) && pauseFrei.current()) {
      // Nach Klick zurück zum Auslöser, nach Tastenkürzel frei im Spielfeld weitergehen.
      fokussiereSpielfeld(document, ueberKnopf.current ? menueKnopf.current : spielfeld.current);
    }
  }, [menueOffen, menueSchalter]);
  useLayoutEffect(() => {
    if (reiseanfrage && !reisedialog && reisetasten.abbrechen()) setReiseanfrage(null);
    if (regentenwahl && !regentendialog) schliesseRegentenwahl();
    // Aufwachen und Rundenkampf sind auch vor dem ersten Eingabebild der 3D-Szene erreichbar.
    if (aufwachdialogSichtbar || imKampf) starteAufwachPad(window);
    if (aufwachdialogSichtbar) {
      ortfokus.anfang();
      return orttasten.sichtbar(window);
    }
    // Bis die Kamera am Tresen steht, bleibt die Eingabe gesperrt. Danach läuft diese Stelle noch einmal und gibt sie frei.
    if (dialogId && blicktHinein) { orttasten.beginne(); return; }
    if (dialogId) {
      ortfokus.anfang();
      return orttasten.sichtbar(window, reisedialog ? () => setReiseBereit(true)
        : regentendialog ? () => {
          regentenPad.sichtbar();
          setRegentenwahlBereit(true);
        } : undefined);
    }
    orttasten.verborgen();
    if (ortRueckkehr.current && ortknopf.current?.dataset.ort === ortRueckkehr.current && !fundtasten.istAktiv()) {
      ortknopf.current.focus({ preventScroll: true });
    }
    ortRueckkehr.current = null;
    if (reiseRueckkehr.current && reiseRueckkehr.current === reiseangebot && !fundtasten.istAktiv()) {
      reiseknopf.current?.focus({ preventScroll: true });
    }
    if (reiseRueckkehr.current && !reiseangebot && !fundtasten.istAktiv() && !regentAktiv) {
      hinweisfeld.current?.focus({ preventScroll: true });
    }
    reiseRueckkehr.current = null;
    if (regentenRueckkehr.current && !fundtasten.istAktiv()) {
      (regentenwahlknopf.current ?? protokollknopf.current)?.focus({ preventScroll: true });
    }
    regentenRueckkehr.current = false;
  }, [dialogId, ortfokus, orttasten, fundtasten, reiseanfrage, reisedialog, reiseangebot, reisetasten,
    regentenwahl, regentendialog, regentAktiv, schliesseRegentenwahl, regentenPad, aufwachdialogSichtbar, imKampf, blicktHinein]);

  if (!REGION) return <Hinweis text={`Eine Region „${AKTIVE_REGION}“ gibt es nicht — bekannt: ${[...REGIONEN.keys()].join(', ')}.`} />;
  if (!MESSADRESSE && !ORTSPARAMETER.has('stube') && !ankunftOffen && !ankunftFehler
    && stand && stand.region !== AKTIVE_REGION && andererStand) {
    return <div ref={ausweg} className={OBERFLAECHE ? 'of-fehler' : undefined} role="alert" style={{ background: '#101915', color: '#d3e2d9', padding: 32 }}>
      <p>Der letzte gesicherte Ort liegt in einem anderen Gebiet.</p>
      <a style={{ color: '#61e2b1' }} href={spielstartAdresse()}>Am gespeicherten Ort fortsetzen</a>
    </div>;
  }
  if (fehler && !ankunftOffen && !ankunftFehler) return <div ref={ausweg} className={OBERFLAECHE ? 'of-fehler' : undefined} role="alert"
    style={{ background: '#101915', color: '#d3e2d9', padding: 32 }}>
    <p>{REGION.name} konnte nicht geladen werden. Prüf die Verbindung und versuch es noch einmal.</p>
    <button type="button" onClick={() => location.reload()} style={{
      border: '1px solid #61e2b1', background: '#152720', color: '#dcf4e7', padding: '10px 16px', cursor: 'pointer',
    }}>Erneut laden</button>
    {MESSADRESSE && <p>{`Weltdaten fehlen: ${fehler} — erst "npm run world ${REGION.id} 384" ausführen.`}</p>}
  </div>;
  const schreibwarnung = andererStand
    ? 'Spielstand in einem anderen Tab geändert. Hier wird nicht mehr gespeichert. Bitte neu laden.'
    : schreibfehler === 'rast'
      ? 'Rast nicht gespeichert. Bitte erneut rasten.'
      : schreibfehler ? 'Fortschritt nicht gespeichert. Speicherplatz prüfen und erneut sichern.' : undefined;
  if (aufwachAnkunftFehler) return <Aufwachdialog
    ref={aufwachdialog}
    meldung="Die Ankunft konnte nicht bestätigt werden. Der letzte gesicherte Ort bleibt erhalten."
    warnung={schreibwarnung}
    onErneut={() => location.reload()}
    vorFortsetzen={verwerfeOffeneReise}
  />;
  if (ankunftFehler) return <div ref={ausweg} className={OBERFLAECHE ? 'of-fehler' : undefined} role="alert" style={{ background: '#101915', color: '#d3e2d9', padding: 32 }}>
    <p>Die Ankunft konnte nicht bestätigt werden. Der letzte gesicherte Ort bleibt erhalten.</p>
    <a style={{ color: '#61e2b1' }} onClick={e => {
      if (verwerfeOffeneReise() === false) e.preventDefault();
    }} href={spielstartAdresse()}>Am letzten gesicherten Ort fortsetzen</a>
  </div>;
  if (aufwachziel && aufwachFehler) return <Aufwachdialog
    ref={aufwachdialog}
    meldung={hinweis ?? 'Das Aufwachen konnte nicht bestätigt werden.'}
    warnung={schreibwarnung}
    onErneut={() => {
      // Bei einem Schreibabbruch den Fortschritt aus der Begegnung erneut einreihen.
      // Die Fahrt wartet auf die Bestätigung. Sie darf keine neue Rast anlegen.
      if (speicherproblem() === 'aktuell') {
        if (!stand || stand.region !== AKTIVE_REGION || geladenerPlatz.current !== aktiverPlatz()) return false;
        void speichereStand(stand);
      }
      setAufwachFehler(false);
    }}
    vorFortsetzen={() => bereinigeAufwachverlauf(aufwachziel.ort)}
  />;
  if (!welt || !stand || ankunftOffen) return OBERFLAECHE
    ? <Ladegrund region={REGION.name} text={ankunftOffen ? 'Ankunft wird vorbereitet' : 'Gelände wird geladen'} />
    : <Hinweis text={`${REGION.name} wird geladen …`} />;

  const kannReinigen = regentenoptionen.includes('reinigen');
  const fundtext = fragment ? FUNDTEXTE.get(fragment) : undefined;
  // Raum hinter dem Ortsfenster (D242): Solange er offen ist, steht die Welt.
  const drinnen = !!innenOrt?.innen;
  const zeigtRaum = drinnen && (!bewohner.offen || !!BEWOHNER.get(bewohner.offen.id)?.drinnen);
  const stubenbild = zeigtRaum && verdecktWelt(innenOrt?.id);
  // D1832, D1849: Im begehbaren Saal geht man zum freien Bett.
  saalgehen.current = zeigtRaum && !!innenOrt && saalgangAn(location.search) && wirksameRaumart(innenOrt) === 'saal-lang';
  const stubenort = zeigtRaum ? innenOrt : ortVon(vorbau);
  // Schon vor der Tür derselbe Spind wie drinnen, sonst baute das Eintreten den Raum neu.
  const stubenspind = spindImSpiel && stand ? tauchzeugSpind(stubenort?.id, stand) : undefined;
  // D1748: Bei einer Person im Freien läuft das Bild weiter wie im Gespräch, sonst könnte sich der Blick nicht drehen.
  const blickort = ORTSBLICK && innenOrt !== SCHIEBERORT && innenOrt?.art === 'bewohner' && !bewohner.offen && !zeigtRaum ? innenOrt.id : null;
  const kalendertag = SONNENSTAND_AN ? (SPIELUHR_AN ? Math.floor(UHR.stand) : lichttag.current) : 0;
  const kampfTeam: Team = { kaempfer: team, aktiv: Math.max(0, team.findIndex(k => k.kp > 0)) };

  return (
    <main ref={spielfeld} aria-label="Spielfeld" tabIndex={-1} style={{ height: '100%', outlineOffset: -2 }}>
      {schreibwarnung && (
        <div role="alert" className={OBERFLAECHE ? 'of-warnung' : undefined} style={{
          position: 'fixed', top: 'calc(env(safe-area-inset-top, 0px) + 75px)',
          left: '50%', transform: 'translateX(-50%)', width: 'max-content', maxWidth: '85vw',
          zIndex: 110, background: '#231b17f5', borderLeft: '3px solid #e6ad70',
          color: '#fff3e1', padding: '9px 14px', fontSize: 14, pointerEvents: 'none',
        }}>
          {schreibwarnung}
        </div>
      )}
      <RegionsSzene musterbau={musterbau.current}
        kalendertag={kalendertag}
        kleidernaesse={kleidernaesse}
        lastKg={PHYSIK_AKTIV ? beutellast(stand.beutel, GEGENSTAENDE)
          : AUSRUESTUNG_AN || WETTER_AN ? kleiderlast(stand.beutel, GEGENSTAENDE) : 0}
        talwandelBestaetigt={stand.talwandel === true}
        welt={welt} tageszeit={tageszeit} onMessung={diagnose ? messquelle.melde : undefined}
        kampfstellen={lager} lagerstellen={lagerstellenOffen}
        qualitaet={qualitaet}
        spielerRef={spielerRef}
        kreaturen={HIESIGE_KREATUREN}
        zuwanderer={stand.reviere.zuwanderer}
        einzeltiere={einzeltiere}
        eimer={eimer.anschluss} begleiter={begleiter}
        verbraucht={verbraucht} flieht={flieht} liegende={liegende}
        befallen={istBefallen}
        leiserTritt={TECHNIKEN_AN && !!stand && kann('leiser-tritt', stand)}
        fadenwirt={fadenwirt === 'aktiv' ? MARIONETTE.id : undefined}
        marionettenkampf={weltKampf?.marionette}
        kampfVerhaertet={weltKampf?.verhaertet}
        kampfErloesen={!!weltKampf?.wild && erloesbar(weltKampf.wild, istBefallen(weltKampf.wild.id))}
        onBegegnung={KLEINTIERE_AN ? begegne : beginneKampf}
        naehe={naehe}
        regent={regent}
        geheilt={!!stand?.geheilt?.includes(REGENT_ID)}
        onRegentNah={meldeRegentNah}
        gleiterFrei={gleiterFrei}
        onGleiten={setGleitet}
        anzug={hatTauchzeug}
        tauchluft={tauchluft} tauchlage={tauchlage}
        onKoerper={(art, leben) => koerperFolgeMelden(art, leben, weltKampf)}
        fundstellen={fundstellen}
        schluesselLiegt={!MESSADRESSE && !!stand && schluesselLiegt(stand)} onSchluessel={nimmSchieberschluessel}
        gelesen={gelesen}
        onFund={findeFragment}
        orte={marken}
        onOrtNah={AKTIONSBLICK_AN ? meldeWahl : setNah}
        startPosition={ABSETZEN?.ort ?? (stand.region === AKTIVE_REGION ? stand.position
          : ankunft(REGION, stand.region, regionsMasse(welt.bbox).breite, regionsMasse(welt.bbox).tiefe))}
        startBlick={ABSETZEN?.blick ?? lehrblick}
        ausdauer={ausdauer} sprintAktiv={sprintAktiv}
        reittier={reittier}
        angehalten={stubenbild || imKampf || (menuepause && !bewohner.offen && blickort === null)}
        stubenbild={stubenbild}
        fernland={fernland}
        meldeRand={meldeRand}
        stoecke={stoecke}
        kampfplatz={KAMPFPLATZ || !!weltKampf}
        kampfAufstellung={weltKampf?.aufstellung ?? KAMPF_AUFSTELLUNG}
        wildtierOrt={weltKampf?.wildtierOrt} wildplaetze={weltKampf?.wildplaetze}
        lernbogen={!KAMPFPLATZ && (!weltKampf || weltKampf.id === lernbogen?.fuchs.id) ? lernbogen : undefined}
        kampfStand={kampfStand} weltleben={weltleben} lebensvorrat={KAMPFPLATZ ? undefined : lebensvorrat}
        kampfAbschluss={weltKampf?.abschluss}
        regentenkampf={regentenkampf}
        kampfEnde={weltKampf ? (sieg, bericht) => (weltKampf.regent ? regentenkampfVorbei : kampfVorbei)(weltKampf, { art: 'regulaer', sieg, bericht }) : undefined}
        kampfRueckzug={weltKampf?.regent ? meldung => regentenkampfVorbei(weltKampf, meldung) : weltKampf?.wild && weltKampf.aufstellung.length === 1
          ? meldung => kampfVorbei(weltKampf, meldung) : undefined}
        kampfMarke={kampfMarke}
        gurt={gurt} kampfFlasche={kampfFlasche}
        kleidung={kampfwerte}
        kampfNacht={weltKampf?.nacht}
        kampfRichtung={stand.richtungskampf !== false}
        spielerSprung={spielerSprung}
        waffenStufen={kampfWaffenStufen}
      />
      <Ankunftsblende />
      <Ladebild region={REGION.name} />
      {!imKampf && !menueOffen && <Stockanzeige stoecke={stoecke} />}

      {seite && (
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
            reinigt={!regentKampf && wirdGereinigt(auftragstiere, begegnung!.v.kreatur, istBefallen(begegnung!.v.id))}
            nurErloesen={!regentKampf && erloesbar(begegnung!.v, istBefallen(begegnung!.v.id))}
            fangbar={regentenvorbereitung && !regentKampf && team.length < TEAM_MAX && (KREATUREN.get(begegnung!.v.kreatur)?.fangbar ?? false)}
            bild={bild}
            beutel={stand.beutel}
            onVerbraucht={verbrauche}
            narbeFuer={narbeFuer}
            seed={regentKampf ? 33 : vorkommenSaatId(begegnung!.v.id).length * 7919 + begegnung!.v.stufe}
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
          {diagnose && <div data-zeitregler={OBERFLAECHE || undefined} style={{
            position: 'fixed', top: 'env(safe-area-inset-top, 8px)', left: 60,
            display: 'flex', flexDirection: 'column', gap: 4, zIndex: 10,
            background: '#0d1210aa', border: '1px solid #2a3632',
            borderRadius: 10, padding: '6px 9px', width: 168,
          }}>
            <div style={{ display: 'flex', gap: 5, alignItems: 'center' }}>
              <button aria-label={tageslauf ? 'Zeit anhalten' : 'Zeit laufen lassen'} onClick={() => setTageslauf(l => !l)} style={{
                width: 22, height: 20, borderRadius: 5, border: '1px solid #2a3632', background: 'transparent',
                color: tageslauf ? '#3fd9a0' : '#7d8b85', fontSize: 10, padding: 0,
              }}>{tageslauf ? '❚❚' : '▶'}</button>
              <input type="range" aria-label="Tageszeit" min={0} max={0.999} step={0.002} value={tageszeit}
                onChange={e => waehleTageszeit(Number(e.target.value))}
                style={{ flex: 1, minWidth: 0, accentColor: '#3fd9a0', height: 18 }} />
            </div>
            <div style={{ display: 'flex', gap: 3, justifyContent: 'space-between' }}>
              {TAGESZEITEN.map(k => (
                <button key={k.name} onClick={() => waehleTageszeit(k.zeit)} style={{
                  flex: 1, minHeight: 24, padding: '2px 2px', borderRadius: 6, fontSize: 9,
                  background: Math.abs(tageszeit - k.zeit) < 0.02 ? '#1f2b27' : 'transparent',
                  border: '1px solid #2a3632',
                  color: Math.abs(tageszeit - k.zeit) < 0.02 ? '#3fd9a0' : '#7d8b85',
                  overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                }}>{k.name.slice(0, 5)}</button>
              ))}
            </div>
          </div>}

          {WETTER_AN && !menuepause && !gleitet && !rastmeldung && !weltKampf && !KAMPFPLATZ && <Wetterzeile messung={diagnose} />}
          <Witterung naehe={naehe} spur={TECHNIKEN_AN || BUENDEL_AN || FUNDWAFFEN_AN ? spur : undefined} ort={spielerort} />
          <Untertitel />
          {!menuepause && SCHLANK && <SchlankeAnzeige weltleben={weltleben} ausdauer={ausdauer} kampf={KAMPFPLATZ || weltKampf ? kampfStand : undefined}
            lernhilfe={lernbogen && !KAMPFPLATZ ? {
              reserve: lernbogen.reserve,
              zeichen: () => {
                const p = spielerort(), lage = p && lernbogen.probe(p, weltKampf?.id);
                if (!lage || kleintierangebot) return;
                if (lage === 'hof' && (verbraucht.has(lernbogen.fuchs.id) || !istBefallen(lernbogen.fuchs.id))) return;
                const taste = (a: string) => {
                  if (pad) return LERNSTICK[a] ?? padTaste(a);
                  return tastenVon(a)[0]?.replace(/^Key/, '').replace('ArrowDown', '↓') ?? '';
                };
                return lernbogen.zeichen(lage, taste, stand.richtungskampf !== false && ORTSPARAMETER.get('richtung') !== '0');
              },
            } : undefined}>
            {FLASCHE_AN && !KAMPFPLATZ && <Sudflasche inhalt={flascheninhalt(stand)} taste={menueWeltFrei || weltKampf ? tastenVon('trinken')[0]?.replace(/^Key/, '') : undefined}
              onTrinken={menueWeltFrei ? () => trinkeRef.current() : undefined} />}
          </SchlankeAnzeige>}
          {!menuepause && !SCHLANK && <Spielerwerte weltleben={weltleben} ausdauer={ausdauer} sprintAktiv={sprintAktiv}
            kampf={KAMPFPLATZ || weltKampf ? kampfStand : undefined}
            beutel={menueWeltFrei ? stand.beutel : undefined} gegenstaende={GEGENSTAENDE}>
            {FLASCHE_AN && !KAMPFPLATZ && <Sudflasche inhalt={flascheninhalt(stand)} taste={menueWeltFrei || weltKampf ? tastenVon('trinken')[0]?.replace(/^Key/, '') : undefined}
              onTrinken={menueWeltFrei ? () => trinkeRef.current() : undefined} />}
          </Spielerwerte>}
          {hatTauchzeug && ortHudFrei && !menuepause && (
            <Tauchanzeige luft={tauchluft} lage={tauchlage} rast={ortAngebot?.art === 'zuflucht'} />
          )}
          {(KAMPFPLATZ || weltKampf) && <Kampfanzeige stand={kampfStand} eigenesLeben={false} greift={!weltKampf?.regent} wundAb={TECHNIKEN_AN && kann('wundblick', stand) ? REINIGEN_ROH.wundAb : undefined} />}

          {/* Gleitflug. Nur sichtbar, solange er läuft — eine Anzeige, die immer
              da ist, erklärt nichts über einen Zustand, den man ohnehin spürt.
              Das Verhältnis steht dabei, weil es die einzige Zahl ist, aus der
              sich abschätzen lässt, ob der nächste Grat noch zu erreichen ist. */}
          {gleitet && (
            <div className="brach-tafel brach-meldung" style={{ top: 12, pointerEvents: 'none' }}>
              Gleitflug · {GLEIT_VERHAELTNIS}:1 · {pad ? 'A einklappen' : 'tippen zum Einklappen'}
            </div>
          )}

          {/* Bestehende Reitprobe für alte Spielstände. */}
          {REITPROBE && reittierKandidat && (
            <button className={imSattel ? 'brach-knopf haupt' : 'brach-knopf'} onClick={() => setImSattel(v => !v)} style={{
              position: 'fixed', right: 8, bottom: 'calc(env(safe-area-inset-bottom, 8px) + 34px)', zIndex: 12,
            }}>
              {pad && '↓ '}{imSattel ? 'absitzen' : `${reittierKandidat.name} reiten`}
            </button>
          )}

          {/* Ein Fundstück. Keine Karte, kein Log-Eintrag, kein Haken — man liest es
              und geht weiter. Die Leseliste steht im Beutel, falls jemand zurückwill. */}
          {/* Auch die erste Fundstelle braucht die Schrift beim ersten Schritt
              in Reichweite. Vorab nur Satzzeichen setzen, keinen Fund vorwegnehmen. */}
            <div inert={!fundtext} className={OBERFLAECHE ? 'brach-schleier' : undefined} onClick={schliesseFundtext} style={{
              visibility: fundtext ? 'visible' : 'hidden',
              position: 'fixed', inset: 0, zIndex: 30, display: 'grid', placeItems: 'center',
              background: OBERFLAECHE ? undefined : '#090e0bb3', padding: 'clamp(10px, 3vw, 24px)',
            }}>
              <div role="dialog" aria-labelledby="fundtext-titel" aria-describedby="fundtext-inhalt" className={OBERFLAECHE ? 'of-frage' : 'brach-tafel'} style={{
                maxWidth: 440, maxHeight: '100%', overflowY: 'auto', padding: '18px 20px',
              }}>
                <div id="fundtext-titel" className="brach-titel" style={{ marginBottom: 10 }}>
                  {fundtext?.titel ?? '…'}
                </div>
                <div id="fundtext-inhalt" style={{ font: '1rem/1.6 Georgia, serif' }}>
                  {fundtext?.text ?? '…'}
                </div>
                {istErsterLehrfund(fragment) && <p style={{ color: 'var(--brach-matt)', fontSize: '0.875rem', margin: '12px 0 0' }}>
                  Nach dem Lesen findest du Kampf, Sprint und Kamera im Feldbuch unter „Steuerung“.
                </p>}
                <div className="brach-matt" style={{ fontSize: 12, marginTop: 14, textAlign: 'right' }}>
                  {fundtext && `${gelesen.size} von ${FUNDTEXTE.size} Fundstücken · ${pad ? 'A weiter · LT / RT blättern' : 'Eingabe / Esc / Pad A'}`}{' '}
                  <button ref={fundWeiter} type="button" className="brach-knopf haupt" style={{ marginLeft: 8 }}>{OBERFLAECHE ? 'Schließen' : 'Weiter'}</button>
                </div>
              </div>
            </div>
          {/* Menüknopf. Oben links, gross (44 px) und mit Abstand zum Rand: Die
              linke Bildhälfte ist der virtuelle Stick (`steuerung.ts`), und ein
              Knopf, den man beim Loslaufen trifft, wäre schlimmer als keiner.
              Oben wischt der Daumen nicht. */}
          {!menueOffen && (
            <button ref={menueKnopf} disabled={!pauseMoeglich} type="button"
              aria-label="Menü" aria-keyshortcuts="Escape" onKeyDown={e => {
                // Gehaltenes Enter vom Schließen darf den wieder fokussierten Knopf nicht betätigen.
                if (e.repeat && e.key === 'Enter') e.preventDefault();
              }} onClick={() => {
              if (!pauseFrei.current()) return;
              ueberKnopf.current = true;
              menueSchalter.anfordern(true, setMenueOffen);
            }} className="brach-knopf" style={{
              position: 'fixed', top: 'calc(env(safe-area-inset-top, 8px) + 4px)', left: 8,
              zIndex: 20, width: 44, height: 44, padding: 0,
              display: 'grid', placeItems: 'center', gap: 0,
            }}>
              <span style={{ display: 'block', lineHeight: 0 }}>
                {[0, 1, 2].map(i => (
                  <span key={i} style={{
                    display: 'block', width: 17, height: 2, borderRadius: 1,
                    background: 'currentColor', marginTop: i ? 4 : 0,
                  }} />
                ))}
              </span>
            </button>
          )}

          {GALERIE && <GalerieLeiste pausiert={menueOffen} />}
          {stand && heldEditorSichtbar && (
            <Suspense fallback={null}><Figureneditor start={stand.held}
              onAbbruch={stand.held ? () => setEditorOffen(false) : undefined} onFertig={w => {
              setzeHeldWahl(w);
              setEditorOffen(false);
              setStand(alt => { if (!alt) return alt; const neu = { ...alt, held: w }; void speichereStand(neu); return neu; });
            }} onGalerie={w => {
              // D187: Wahl sichern, dann in die Galerie (Übungsplatz, friedlich, führt sich selbst vor).
              setzeHeldWahl(w);
              void speichereStand({ ...stand, held: w }).then(() => {
                const schalter = spielstartAdresse().slice(2);
                location.search = '?kampf=wegelagerer&galerie=1&zoom=0.55&zeit=0.42' + (schalter ? '&' + schalter : '');
              });
            }} /></Suspense>
          )}

          {menueOffen && pauseMoeglich && (
            <Menue
              schalterImSpiel
              nurPause={!!weltKampf || KAMPFPLATZ}
              spielstandAktionen={OBERFLAECHE && !MESSADRESSE && !ORTSPARAMETER.has('stube') ? {
                loeschen: async (platz, beleg) => {
                  await letzteSchreibung;
                  return loescheSpielplatz(platz, beleg);
                },
              } : undefined}
              onPlatzFortsetzen={MESSADRESSE || ORTSPARAMETER.has('stube') ? undefined : platz =>
                mitGesicherterQuelle(() => wechsleSpielplatz(platz, () => letzteSchreibung, id => REGIONEN.has(id)))}
              onLeerenPlatzStarten={MESSADRESSE || ORTSPARAMETER.has('stube') ? undefined : platz =>
                mitGesicherterQuelle(async () => {
                  const region = REGIONEN.get(LEERER_STAND.region);
                  const lehrstart = region && lehrbeginn(region.id, { pathname: '/', search: '', hash: '' }, true);
                  if (!region || !lehrstart) return { ok: false, grund: 'Der Startort im Œntal fehlt.' };
                  return starteLeerenSpielplatz(platz, nachMetern(lehrstart.ort, region.bbox), () => letzteSchreibung);
                })}
              onFigur={() => { setMenueOffen(false); setEditorOffen(true); }}
              richtung={stand.richtungskampf !== false}
              onRichtung={an => { const neu = { ...stand, richtungskampf: an }; setStand(neu); void speichereStand(neu); }}
              welt={welt}
              region={MESSADRESSE ? undefined : AKTIVE_REGION}
              wegtext={fahlmoosNordhangweg(MESSADRESSE ? undefined : AKTIVE_REGION, stand, REVIERWELT, [
                spielerRef.current?.position.x ?? stand.position[0], spielerRef.current?.position.z ?? stand.position[1],
              ]) ?? oentalWegtext(MESSADRESSE ? undefined : AKTIVE_REGION, stand)
                ?? mooruebergang(MESSADRESSE ? undefined : AKTIVE_REGION, stand,
                  (spielerRef.current?.position.z ?? stand.position[1]) + regionsMasse(welt.bbox).tiefe / 2)
                ?? fahlmoosHeimwegVorOrt(MESSADRESSE ? undefined : AKTIVE_REGION, stand, ortNah,
                  spielerRef.current?.position.z ?? stand.position[1])
                ?? fahlmoosKapitelweg(MESSADRESSE ? undefined : AKTIVE_REGION, stand,
                  () => molchweg(REVIERWELT, REVIERREGELN, stand))}
              beutel={stand.beutel}
              kraut={FLASCHE_AN ? { lage: id => krautwirkung(id) ? beigabelage(id, stand) : null, wirkung: id => krautwirkung(id)?.text, gib: gibKraut } : undefined}
              kleidung={KLEIDUNG_AN ? { naesse: kleidernaesse, getragen: getragen(stand, GEGENSTAENDE), tragbar: id => istTragbar(id, GEGENSTAENDE), ziehe: zieheAn } : undefined}
              heilmittel={FLASCHE_AN && !gleitet && tauchlage.current === 'land' ? { leben: lebensvorrat.current, nimm: nimmHeilmittel } : undefined}
              fragmente={stand.fragmente}
              auftraege={OBERFLAECHE ? stand.auftraege : undefined}
              besuchteOrte={stand.orte}
              spieler={[spielerRef.current?.position.x ?? 0, spielerRef.current?.position.z ?? 0]}
              ziel={auftragsort}
              onSchliessen={() => menueSchalter.anfordern(false, setMenueOffen)}
            />
          )}

          {eimer.angebot && ortHudFrei && !ortOffen && !ortAngebot && !regentNah && (
            <button ref={eimerknopf} type="button" onClick={() => { if (eimer.angebot && !fundtasten.istAktiv()) eimer.tu(eimer.angebot); }}
              className={eimer.angebot === 'abstellen' ? 'brach-knopf' : 'brach-knopf haupt'} style={{
                position: 'fixed', left: '50%', transform: 'translateX(-50%)',
                bottom: 'calc(env(safe-area-inset-bottom, 8px) + 76px)', zIndex: 20,
              }}>
              {EIMERWORT[eimer.angebot]}
              <span aria-hidden="true" className="brach-taste"> · {pad ? padTaste('interagieren') : ortsTastenhinweis()}</span>
            </button>
          )}
          {buendelangebot && (
            <button ref={buendelknopf} type="button" onClick={inGriffweite === 'waffe' ? nimmFundwaffe : inGriffweite === 'liegend' ? nimmVomTier : hebeBuendelAuf} className="brach-knopf haupt" style={{
              position: 'fixed', left: '50%', transform: 'translateX(-50%)',
              bottom: 'calc(env(safe-area-inset-bottom, 8px) + 76px)', zIndex: 20,
            }}>{inGriffweite === 'buendel' ? 'Bündel aufheben' : 'Mitnehmen'}<span aria-hidden="true" className="brach-taste"> · {pad ? padTaste('interagieren') : ortsTastenhinweis()}</span></button>
          )}
          {krautstelle && (
            <button ref={krautknopf} type="button" disabled={!krautpasst} onClick={pflueckeHier}
              className="brach-knopf haupt" style={{
                position: 'fixed', left: '50%', transform: 'translateX(-50%)',
                bottom: 'calc(env(safe-area-inset-bottom, 8px) + 76px)', zIndex: 20,
              }}>
              {GEGENSTAENDE.get(krautstelle.gegenstand)?.name} {krautpasst
                ? <>pflücken<span aria-hidden="true" className="brach-taste"> · {pad ? padTaste('interagieren') : ortsTastenhinweis()}</span></> : '· Beutel voll'}
            </button>
          )}
          {kleintierangebot && (
            <button ref={kleintierknopf} type="button" disabled={kleintier.anzeige.lage !== 'bereit'} onClick={kleintier.greife}
              className="brach-knopf haupt" style={{
                position: 'fixed', left: '50%', transform: 'translateX(-50%)',
                bottom: 'calc(env(safe-area-inset-bottom, 8px) + 76px)', zIndex: 20,
              }}>
              {kleintier.anzeige.lage === 'bereit' ? <>Marke auflegen<span aria-hidden="true" className="brach-taste"> · {pad ? padTaste('interagieren') : ortsTastenhinweis()}</span></>
                : kleintier.anzeige.lage === 'haelt' ? 'Stillhalten'
                  : kleintier.anzeige.lage === 'jagbar' ? 'Losrennen verscheucht es'
                  : kleintier.anzeige.lage === 'leer' ? 'Die Marke ist leer' : 'Aufgeschreckt. Kurz warten'}
            </button>
          )}
          {/* Ort in Reichweite. Ein Knopf, kein Automatismus — siehe `Orte` in der Szene. */}
          {ortAngebot && !(buendelangebot && liegendAngebot) && (
            <button ref={ortknopf} data-ort={ortAngebot.id} type="button" onClick={() => {
              if (fundtasten.istAktiv() || kampfLaeuftRef.current || (AKTIONSBLICK_AN && nah !== letzteWahl.current.ziel)) return;
              if (ortAngebot.art === 'fund') { findeFragment(ortAngebot.id); return; }
              if (!orttasten.beginne()) return;
              ortRueckkehr.current = ortAngebot.id;
              oeffneOrt(ortAngebot.id);
              if (!eintreten && ortAngebot !== SCHIEBERORT) bewohner.sprichAn(ortAngebot.id);
            }} className="brach-knopf haupt" style={{
              position: 'fixed', left: '50%', transform: 'translateX(-50%)',
              bottom: 'calc(env(safe-area-inset-bottom, 8px) + 76px)', zIndex: 20,
            }}>
              {AKTIONSBLICK_AN && ortAngebot.art === 'bewohner' && ortAngebot.name + ' · '}
              {ortAngebot === SCHIEBERORT ? (huetteOffen(stand) ? SCHIEBERHAUS.huette : SCHIEBERHAUS.zu).knopf : eintreten || (saalgangAn(location.search) && wirksameRaumart(ortAngebot) === 'saal-lang') ? 'Eintreten' : ortAngebot.art === 'fund' ? 'Lesen' : ortAngebot.art === 'zuflucht' ? 'Rasten' : 'Ansprechen'}
              <span aria-hidden="true" className="brach-taste"> · {pad ? padTaste('interagieren') : ortsTastenhinweis()}</span>
            </button>
          )}

          {bewohner.offen && innenOrt && !blicktHinein && <Gespraech ref={ortdialog} gespraech={bewohner.offen}
            onAntwort={bewohner.waehle} onSchliessen={schliesseOrtsfenster} />}
          {!bewohner.offen && !menuepause && bewohner.satz && <Bemerkung {...bewohner.satz} />}
          {stubenort && <Stube key={stubenort.id} gezeigt={zeigtRaum} ort={stubenort} standhaltung={STAND_AN ? BEWOHNER.get(stubenort.id)?.standhaltung : undefined} tageszeit={tageszeit} kalendertag={kalendertag}
            bettrast={saalgehen.current ? { knopf: bettknopf, taste: pad ? padTaste('interagieren') : ortsTastenhinweis(), raste } : undefined}
            geheilt={regionGeheilt} spindOffen={stubenspind?.offen} einblick={hatEinblick(stubenort.id) ? einblick : undefined} nah={endeEinblick} />}
          {blickort !== null && <Ortsblick id={blickort} />}
          {ortOffen && innenOrt && innenOrt === ENDORT && <Abspann ref={ortdialog} ort={ENDEN.ort}
            reif={entscheidungReif(ENDEN, stand)} lagen={endenlage(ENDEN, stand, region => unberuehrtAnteilVon(REVIERWELT, { ...stand, region }))}
            onSchliessen={schliesseOrtsfenster} />}
          {ortOffen && innenOrt && innenOrt === SCHIEBERORT && <Suspense fallback={null}><Wehrkammer ref={ortdialog} steuerung={kammersteuerung} huette={huetteOffen(stand)} kammer={kammerOffen(stand)} tageszeit={tageszeit} kalendertag={kalendertag} geheilt={regionGeheilt} onSchliessen={schliesseOrtsfenster} /></Suspense>}
          {ortOffen && innenOrt && innenOrt !== ENDORT && innenOrt !== SCHIEBERORT && !bewohner.offen && !blicktHinein && !saalgehen.current && (
            <Ortsfenster
              ref={ortdialog}
              ort={innenOrt}
              erstsatz={(STUECK && stueckstimme(STUECK, stand, innenOrt.id, UHR.stand)) ?? torfstadelWandel(innenOrt.id, stand, REVIERWELT, REVIERREGELN)?.ortstext
                ?? fahlmoosRueckmeldungAmOrt(innenOrt.id, stand) ?? fahlmoosHeilhinweis(innenOrt.id, stand) ?? (AUSRUESTUNG_AN && innenOrt.id === WASSERFUNKE.bei ? WASSERFUNKE.erstsatz : erstsatz)}
              innen={drinnen}
              auftraege={beiGeber(AUFTRAEGE, ortOffen, stand.auftraege, auftragstaten)}
              onRasten={raste}
              spind={spind}
              onSpindOeffnen={oeffneSpind}
              onAnnehmen={nimmAuftrag}
              onAbholen={holeAuftrag}
              beutel={TECHNIKEN_AN ? { ...stand.beutel, einsicht: freieEinsicht(stand, EINSICHTQUELLEN) } : stand.beutel}
              waffenStufen={stand.waffenStufen ?? KEINE_STUFEN} fehlt={fehlt}
              onSchmiede={WAFFENBAU_AN ? undefined : schmiede} onUmbau={WAFFENBAU_AN ? umbau : undefined}
              tausche={[
                ...(AUSRUESTUNG_AN ? fassungBei(innenOrt.id, stand) : []),
                ...(TECHNIKEN_AN && innenOrt.art === 'zuflucht' ? lernbar(stand, EINSICHTQUELLEN) : []),
                ...(TAUSCH_AN ? tauscheBei(innenOrt.id, stand, istOhneWirkung) : []),
                ...(FLASCHE_AN ? [...ausbauBei(innenOrt.id, stand), ...sudeBei(innenOrt.id, stand)] : []),
              ]}
              onTausch={beiTausch}
              abends={bewohnerAbends}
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
              onSchliessen={schliesseOrtsfenster}
            />
          )}

          {/* Der Bosskampf startet nicht von selbst. Wer im Vorbeigehen in einen
              Regenten läuft, erlebt keinen Höhepunkt, sondern einen Unfall. */}
          {/* Der Regentenort bleibt auch nach dem Abschluss ansprechbar. */}
          {regentAktiv && !regentendialog && regentErledigt && regentDaten && (() => {
            const r = regentDaten;
            const heil = { regenten: stand.regenten, geheilt: stand.geheilt ?? [], beutel: stand.beutel };
            const lage = regentenlage(r, stand);
            const protokoll = protokollAmRegenten(stand, r);
            const heilweg = fahlmoosHeilhinweis(r.id, stand);
            const fehlt = fehlende(r, heil).map(id => GEGENSTAENDE.get(id)?.name ?? id);
            return (
              <div className="brach-tafel" style={REGENTENKARTE}>
                <div className="brach-titel">
                  {lage === 'geheilt' ? r.ortstexte.geheilt : r.ortstexte.protokoll}
                </div>
                <div className="brach-matt">
                  {lage === 'geheilt' ? r.ortstexte.rueckkehr
                    : lage === 'bereit' ? textfassung('Alle drei Reinkulturen sind dabei.')
                    : `Es fehlt noch: ${fehlt.join(', ')}.`}
                  {heilweg && ' ' + heilweg}
                  {KAMPFPROBE && r.id === 'flussvater' && <p>{wehrhinweis(stand, HIESIGE_AUFTRAEGE, auftragstaten, FLUT_AN)}</p>}
                </div>
                {lage === 'bereit' && (
                  <button className="brach-knopf haupt" onClick={() => amRegenten('umschreiben')}>{REGENTENAKTIONEN.umschreiben.text}</button>
                )}
                {lage === 'bereit' && (
                  <button type="button" ref={regentenwahlknopf} onClick={oeffneRegentenwahl} className="brach-knopf">
                    Aktion wählen<span aria-hidden="true"> · {pad ? padTaste('interagieren') : ortsTastenhinweis()}</span>
                  </button>
                )}
                {!MESSADRESSE && protokoll !== 'verschlossen' && (
                  <button type="button" ref={protokollknopf} onClick={() => {
                    const aktuell = standRef.current;
                    const id = aktuell && protokollNachAnsprache(aktuell, r, beimRegenten());
                    if (id) findeFragment(id);
                  }} className="brach-knopf">
                    {protokoll === 'gelesen' ? 'Protokoll erneut lesen'
                      : amWehrGeblieben ? 'Flussvater ansprechen' : 'Protokoll am Wehr lesen'}
                    <span aria-hidden="true"> · {pad ? padTaste('interagieren') : ortsTastenhinweis()}</span>
                  </button>
                )}
              </div>
            );
          })()}

          {/* D572: Schrift und Flex-Layout schon beim Laden aufbauen. Beim Eintritt
              in die Reichweite nur einblenden. Außerhalb bleibt auch der Fokus gesperrt. */}
          {regent && !regentErledigt && (
            <div inert={!regentAktiv || !!regentendialog}
              className="brach-tafel" style={{ ...REGENTENKARTE, visibility: regentAktiv && !regentendialog ? 'visible' : 'hidden' }}>
              <div className="brach-titel gefahr">
                {REGENTEN.get(REGENT_ID)?.name}
              </div>
              <div className="brach-matt">
                {REGENTENTEXTE?.begegnung}
              </div>
              <button className="brach-knopf gefahr" onClick={() => amRegenten('stellen')}>{REGENTENAKTIONEN.stellen.text}</button>
              {kannReinigen && (
                <button type="button" className="brach-knopf haupt" onClick={() => amRegenten('reinigen')}>
                  {REGENTENAKTIONEN.reinigen.text}
                  <small>{REGENTENAKTIONEN.reinigen.zusatz}</small>
                </button>
              )}
              {!regentenvorbereitung && !REGENTEN_ECHTZEIT && <button className="brach-knopf"
                onClick={() => amRegenten('vorbereiten')}>Regentenkampf vorbereiten</button>}
              <button type="button" ref={regentAktiv && !regentendialog ? regentenwahlknopf : undefined}
                onClick={oeffneRegentenwahl} className="brach-knopf">
                Aktion wählen<span aria-hidden="true"> · {pad ? padTaste('interagieren') : ortsTastenhinweis()}</span>
              </button>
            </div>
          )}

          {regentendialog && regentDaten && (
            <RegentenDialog
              ref={ortdialog}
              name={regentDaten.name}
              aktionen={regentenoptionen}
              bereit={regentenwahlBereit}
              onAktion={aktion => amRegenten(aktion, regentendialog)}
              onAbbrechen={schliesseRegentenwahl}
            />
          )}

          {regentenvorbereitung && !regentendialog && <button onClick={() => setRegentenvorbereitung(false)}
            className="brach-knopf" style={{position: 'fixed', left: 8, bottom: 146, zIndex: 21}}>Regentenvorbereitung beenden</button>}
          {rastmeldung && !andererStand && !schreibfehler && !reist && !aufwachziel && (
            <div role="status" className="brach-tafel brach-meldung" style={{
              top: 'calc(env(safe-area-inset-top, 0px) + 10px)', pointerEvents: 'none',
            }}><span>Ausgeruht.</span>{stadelRasttext && <span> {stadelRasttext}</span>}</div>
          )}

          {(molchkampfhilfe || hinweis || kurzeMeldung) && (
            <div ref={hinweisfeld} tabIndex={-1} role="status"
              onClick={molchkampfhilfe ? undefined : () => hinweis ? setHinweis(null) : setQuittung(null)} className="brach-tafel brach-meldung" style={{
              top: molchkampfhilfe
                ? 'calc(env(safe-area-inset-top, 8px) + 120px)' : 'calc(env(safe-area-inset-top, 8px) + 56px)',
              pointerEvents: molchkampfhilfe ? 'none' : undefined,
            }}>{molchkampfhilfe ?? hinweis ?? kurzeMeldung?.text}
              {!molchkampfhilfe && reiseangebot && !reiseanfrage && (
                <button ref={reiseknopf} type="button" onClick={e => {
                  e.stopPropagation();
                  if (fundtasten.istAktiv() || kampfLaeuftRef.current
                      || !reisetasten.oeffne(reiseangebot, () => orttasten.beginne())) return;
                  reiseRueckkehr.current = reiseangebot;
                  setReiseBereit(false);
                  setReiseanfrage(reiseangebot);
                }} className="brach-knopf haupt" style={{ display: 'block', margin: '6px auto 0' }}>
                  {OBERFLAECHE ? 'Reisen ins' : 'Hinüber ins'} {REGIONEN.get(reiseangebot.nach)?.name ?? reiseangebot.nach}
                  <span aria-hidden="true" className="brach-taste"> · {pad ? padTaste('interagieren') : ortsTastenhinweis()}</span>
                </button>
              )}
            </div>
          )}

          {reisedialog && (
            <Reisedialog
              ref={ortdialog}
              ziel={REGIONEN.get(reisedialog.nach)?.name ?? reisedialog.nach}
              bereit={reiseBereit}
              reist={reist}
              onAbbrechen={brichReiseAb}
              onReisen={() => {
                if (fundtasten.istAktiv() || kampfLaeuftRef.current) return;
                reisetasten.bestaetige(reisedialog, orttasten.bereit(), nach => {
                  orttasten.schliesst();
                  setReist(true);
                  void geheHinueber(nach).then(begonnen => {
                    if (begonnen) return;
                    orttasten.schliesst();
                    reisetasten.zuruecksetzen();
                    setReiseanfrage(null);
                    setReist(false);
                  });
                });
              }}
            />
          )}

          {diagnose && <Messanzeige quelle={messquelle} umschalten={() => setSchalterOffen(o => !o)} />}

          {/* Qualitätsschalter liegen jetzt hinter der Messanzeige: Sie sind ein
              Diagnosewerkzeug, kein Teil des Spiels — siehe Ledger G-20. */}
          {diagnose && schalterOffen && (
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

          <div className={OBERFLAECHE ? 'of-spur' : undefined} style={{
            position: 'fixed', bottom: 'calc(env(safe-area-inset-bottom, 8px) + 8px)', left: 0, right: 0,
            textAlign: 'center', pointerEvents: 'none', zIndex: 10,
            color: '#5c6b64', fontSize: 11, letterSpacing: 0.2,
          }}>
            {pad ? null : matchMedia('(pointer: coarse)').matches
              ? 'links halten = gehen · rechts halten = umsehen · rechts tippen = springen · dem Pfeil folgen'
              : diagnose ? 'F3 · Messwerte ausblenden' : null}
          </div>
        </>
      )}
    </main>
  );
}

const Hinweis = ({ text }: { text: string }) => (
  <div className={OBERFLAECHE ? 'of-fehler' : undefined} style={{ display: 'grid', placeItems: 'center', height: '100%', padding: 24,
                textAlign: 'center', color: '#7d8b85', fontSize: 14 }}>{text}</div>
);

if (CONTROLLER) document.documentElement.dataset.controller = '';
createRoot(document.getElementById('app')!).render(<StrictMode><App /></StrictMode>);

/**
 * D188: Leiste der Galerie — Waffe wählen, Ansicht schalten, Vorführung an/aus, zurück ins Spiel.
 * Die Knöpfe drücken dieselben Tasten wie die Tastatur (ein Weg, keine Sonderlogik im Kampf).
 */
/** D1748: Sagt der Szene, zu wem sie schauen soll, solange sein Ortsfenster offen ist. */
function Ortsblick({ id }: { id: string }) {
  useLayoutEffect(() => {
    LAGE.ortsfenster = { id, wo: null };
    return () => { LAGE.ortsfenster = null; };
  }, [id]);
  return null;
}

function GalerieLeiste({ pausiert }: { pausiert: boolean }) {
  const leiste = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!CONTROLLER || pausiert || !leiste.current) return;
    return bindePadListe(window, leiste.current);
  }, [pausiert]);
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
    <div ref={leiste} className={OBERFLAECHE ? 'of-galerie' : undefined} role={CONTROLLER ? 'dialog' : undefined} aria-label={CONTROLLER ? 'Galerie' : undefined}
      style={{ position: 'fixed', right: 12, top: 70, zIndex: 30, display: 'flex', flexDirection: 'column', gap: 6 }}>
      <div style={{ color: '#e8e2d2', font: '600 13px system-ui', textShadow: '0 1px 2px #000' }}>Galerie</div>
      {([['Digit1', 'Klinge'], ['Digit2', 'Axt'], ['Digit3', 'Speer']] as const).map(([c, t]) => (
        <button key={c} style={k()} onClick={() => { galerieAuto.an = false; setAuto(false); taste(c); }}>{t}</button>))}
      <button style={k()} onClick={() => taste('KeyJ')}>Leichter Schlag</button>
      <button style={k()} onClick={() => taste('KeyI')}>Schwerer Schlag</button>
      <button style={k()} onClick={() => taste('KeyC')}>Ansicht wechseln</button>
      <button aria-pressed={OBERFLAECHE ? auto : undefined} style={k(auto)} onClick={() => { galerieAuto.an = !galerieAuto.an; setAuto(galerieAuto.an); }}>
        Vorführung {auto ? 'an' : 'aus'}</button>
      <button style={k()} data-zurueck={CONTROLLER ? '' : undefined} onClick={() => { location.search = spielstartAdresse().slice(1); }}>Zurück ins Spiel</button>
    </div>
  );
}
