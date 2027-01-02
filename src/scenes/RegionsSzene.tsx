import type { Hausbestand, Hauspaket } from './Hausmodell.js';
import { PHYSIK_AKTIV, LICHTABFALL_AN } from '../engine/physik.js';
import { windtempo } from '../engine/windphysik.js';
import { nebenDerDecke } from '../world/hofkraut.js';
import { WINDZEIT } from '../world/windfeld.js';
import { bodenFolgt, driftSchritt, eimerlast, fallSchritt, gleitbahn, hangtempo, lenkeMitLast } from '../spieler/wegphysik.js';
import { Marionette } from './Marionette.js';
import { LEBENDIG_AN, auswahl, hoertZu } from '../bewohner/lebendig.js';
import type { Bewohneraufnahme } from '../spieler/bewohneraufnahme.js';
import { STAND_AN } from '../bewohner/standhaltung.js';
import { standClips } from '../spieler/standclips.js';
import { GELENKE_AN } from '../figur/gelenke.js';
import { bereiteGelenke, stelleGelenke } from '../spieler/gelenkbindung.js';
import { mitFreigabe } from '../world/bildspeicher.js';
import { ORTSFREIGABE_AN, Ortsfreigabe } from '../world/ortsfreigabe.js';
import { baueBrutgelege } from '../world/brutgelege.js';
import { bauePegellatte } from '../world/pegellatte.js';
import { ORTSPARAMETER, ZIELORT } from '../spiel/zielort.js';
import { laubumriss } from '../world/laubstreu.js';
/**
 * BRACHLAND — Regionsszene
 *
 * Setzt die Art Direction um: Dämmerung, Nebel als Werkzeug, Silhouetten,
 * eine Signalfarbe für Befall. Alles Geometrie aus src/world, keine Texturen.
 *
 * Props laufen als InstancedMesh — 40.000 Bäume als Einzelobjekte würden jedes
 * Handy erledigen, als Instanzen sind es eine Handvoll Draw Calls.
 */
import { use, lazy, useContext, Suspense, memo, useDeferredValue, useMemo, useRef, useEffect, useLayoutEffect, useState, useCallback } from 'react';
import { addEffect, Canvas, useFrame, useStore, useThree } from '@react-three/fiber';
import { OBERFLAECHE, ORTSBLICK } from '../ui/oberflaeche.js';
import { Spielbildspeicher } from '../ui/Spielbildspeicher.js';
import { Aufbauablauf, SPIELPAUSE, useBildablauf, useSpielbild } from './spielbild.js';
import { stelleUhrBeimAnhalten } from '../spieler/pausenuhr.js';
import * as THREE from 'three';
import type { Weltdaten } from '../world/osm.js';
import { fahrbahnbreite, imPolygon } from '../world/osm.js';
import { baueTerrain, baueGebaeude, GROESSE, MASSSTAB, type TerrainErgebnis } from '../world/terrain.js';
import { bachfilter } from '../world/bachlicht.js';
import { BACHFEIN } from '../spiel/bachfein.js';
import { mitWildbach } from '../world/wildbach.js';
import { HAUSFUSS_AN, WILDBACH_AN } from '../world/echt.js';
import { Wildbach } from './Wildbach.js';
import { WASSER_UEBER_GRUND, zerlegeBaender, baueWegKachel, baueWasserKachel, baueBeckentiefe, baueBeckendeckel, baueFallKachel, senkePegel, type Pegelsenke,
         baueGartenKachel, type Bandsatz } from '../world/baender.js';
import { mitRegionslicht } from '../world/regionslicht.js';
import { uferlicht } from '../world/uferlicht.js';
import { LICHTUNG_AN, lichteBaeume, stammfuss } from '../world/lichtung.js';
import { baueSpuren, Spurkontext, Spurzeichnung } from './Fussspuren.js';
import { spielerschritte } from '../ton/umwelt.js';
import { spieleTritt } from '../ton/kampfton.js';
import { fusslagen, modelltritte, UNTERGRUND_AN } from '../spiel/fussspuren.js';
import { Bachsteg, Stuecksachen, STUECKSACHEN } from './Stuecksachen.js';
import { Schieberschluessel } from './Schieberschluessel.js';
import { SCHIEBERHAUS, SCHIEBERHAUS_AN } from '../spiel/schieberhaus.js';
import { aufSteg, stegAmUnterstand } from '../world/bachsteg.js';
import { mitBachplatz, type Bachplatz as Bachplatzbett } from '../world/bachplatz.js';
import { ZAUNKREISE } from '../world/bachplatzbau.js';
import { offenerFund, type Fundstelle } from '../spiel/fundstelle.js';
import { TUERAKTION, AKTIONSBLICK_AN, ansprechbar, SICHTKNOPF_AN, freieMarke, neueNachsicht, waehleAktion, type NaheAktion } from '../spieler/aktionsblick.js';
import { stueckAktiv } from '../spiel/stueck.js';
import { Bachplatz } from './Bachplatz.js';
import { KRONENZEIT, kronenzweig } from '../world/kronenzweig.js';
import { stelleRuecklicht, useOrtlicht } from '../world/ortlicht.js';
import { mitWeidensicht } from '../world/weidensicht.js';
import { Hausfuss } from './Hausfuss.js';
import { Kameradach } from '../spieler/kameradach.js';
import { KAMERAFREI_AN, Kamerafahrt, nahgrenze } from '../spieler/kamerafrei.js';
import { mitKameralaub, setzeKameralaub } from '../world/kameralaub.js';
import { gibKampfsicht, mitKampfsicht, KAMPFSICHT, KAMPFSICHT_AN, kampfsicht } from '../world/kampfsicht.js';
import { betteWehrblockEin } from '../world/wehrblock.js';
import { useGLTF } from '@react-three/drei';
import { baueBewohnerzeichen, BEWOHNERZEICHEN_ANKER, BEWOHNERZEICHEN_MASS } from '../ui/bewohnerzeichen.js';
import { MIT_MODELL, reitsitz, kreaturGeometrie, baueBrutmutterSilhouette, werksauflage }
  from '../world/kreaturgestalt.js';
import { Stapelgrenze } from './Stapelgrenze.js';
import { liesStapel } from '../world/bildstapel.js';
import { Kontur, erwarteStartgruen, meldeGruenVorlauf, konturAn, aoStaerke, aoReichweite } from './Kontur.js';
import { bauePfuetzenprobe, WasserUmgebung, WasserSzeneProbe, useWasserUmgebung } from './WasserUmgebung.js';
import { EzBaumProbe, meldeEzGruppenwechsel, uebernimmtEzVariante } from './EzBaumProbe.js';
import { Rahmenkronen } from './Rahmenkronen.js';
import { STIMMUNG, HEMI_BODEN, heileStimmung, type Stimmung } from '../world/stimmung.js';
export { STIMMUNG, HEMI_BODEN, HEMI_BODEN_TAG, type Stimmung, type StimmungsName } from '../world/stimmung.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { baueHoehenfeld, baueKachelraster, lodFuerAbstand, baueKachelGeometrie,
         hoeheAufFlaeche, spiegelAufFlaeche, aufsatzboden, type HoehenFeld, type Kachel } from '../world/lod.js';
import { benutzeSteuerung, type Stoecke } from '../spieler/steuerung.js';
import { abendgang, abendwegNachWarten, aufStrecke, zumWirt, type Strecke } from '../bewohner/tageslauf.js';
import { BEWOHNER_AN, LAGE, type Gang as Bewohnergang } from '../bewohner/gang.js';
import { Gespraechsbild } from './Gespraechsbild.js';
import { Gespraechskamera, GESPRAECHSNAH_AN } from './Gespraechskamera.js';
import { blickImGespraech, neuerOrtsblick, useTagesgang } from './tagesfigur.js';
import { neigeBlick, neuerBlick, type Blickneigung, NEIGUNG_MAX } from '../spieler/blickneigung.js';
import { aktionenVon } from '../spieler/eingabe.js';
import { peilung } from '../spieler/peilung.js';
import { baueKleinzeugGeometrie, baueWaldzweig, streueKleinzeug, KLEIN_MAX, STREU_NACHZIEHEN, STREU_RADIUS as KLEIN_STREU_RADIUS } from '../world/streuung.js';
import { grasflaeche, LIEGEGRAS } from '../world/grasfluss.js';
import { baueGrasspitzen, vorbereiteGrasspitzen } from '../world/grasspitzen.js';
import { grasMitte, grasZeit, baueBodenMaterial, beruehrtBodenloch, BODENLOCH_MOEGLICH, uferstein, felskorn, mauerton, ruhigerSchatten, wandachse, setzeBodenHimmel, BODEN_LOCH, LAUBERDE_SCAN, zielbodenfein } from '../world/bodenmaterial.js';
import { baueWiesenbereich, baueWiesenHauskontakt, type Wiesenbereich } from '../world/wiesenbereich.js';
import { MILBINGER_TAGESLICHT, MILBINGER_WOLKENLICHT, MODELLHOF_LICHT, SIEDLUNG_LICHT, SIEDLUNG_RAHMEN, foersterTageslicht, FOERSTER_RAHMEN, FOERSTER_WIESE, ORTSWIESE, mitTallicht, mitTalOrtslicht, milbingerLichtanteil } from '../world/milbingerlicht.js';
import { SCHATTENBLICK_AN, BODEN_ENDE, ZEICHENFOLGE, BERGWIESE_AN, GRASFERN_AN, GROSSER_WELS, WELSFEIN, WEHRZIEL_AN, FLUTKAMPF_AN, WELSLANG_AN, BODENVERBUND_AN, BOESCHUNG_AN, GELAENDEBILD_AN, ORTSHAUS_AN, WEHRUFER_AN, WELTPROGRAMME_AN } from '../world/echt.js';
import { abflussGrasmaske, abflussRelief, abflussUhr, baueRohrkolk } from '../world/hausabfluss.js';
import { baueFeldwegrelief } from '../world/feldwegrelief.js';
import { hochrunstTrittboden, istHochrunst } from '../world/hochrunst.js';
import { mitTorfhuettenGrundrissen } from '../world/torfhuette.js';
import { baueMilbingerBeete, baueMilbingerSandkasten, istMilbingerRegion } from '../world/milbingersubstanz.js';
import { ersetzteGebaeude, hofbauLagen, ladeHofbauten, mitHofterrassen, type HofbauLage } from '../world/hofbau.js';
import { AKTIVE_REGION, musterhausRunde } from '../spiel/region.js';
import { BEWOHNER, ORTE, FASSADEN, FRAGMENTE, REGENTEN, REGIONEN, nachMetern } from '../data/inhalte.js';
import { baueAbsetzbecken, beckenBodenBereit, beckenNahkacheln, leseBeckenmessung, leseBeckenSpielmodus,
         waehleBeckenstufen, naheAmBecken, beckenNachRast, istRegulaeresBecken, beckenPropHoehe,
         type BeckenRahmen, type Beckenstufe } from '../world/absetzbecken.js';
import { baueBaum, begrenzeBaumgruppe, verdichteBaumkrone, weltKronenform } from '../world/baum.js';
import { baueHimmel, setzeHimmel, HIMMEL_PHYSIK_AN } from '../world/himmel.js';
import { koppleStimmung } from '../world/atmosphaere.js';
import { haengeMipVersatzEin } from '../world/hochskalierung.js';
import { haengeDeckungEin } from '../world/kantenglaettung.js';
import { haengeFigurschattenEin } from '../world/figurschatten.js';
import { baueZwischenland } from '../world/zwischenland.js';
import { baueFernland, baueFernlandMaterial, stelleReliefLicht, type Fernland } from '../world/fernland.js';
import { baumRaster, kronenlicht, wegstreuStandort, streuBaeume, streuMatrizen, streuMatrizenSchritte, type BaumRaster, type StreuCache } from '../world/streukarten.js';
import { Blocksaum, Hofkraut } from './Hofkraut.js';
import { rasenzugaenge } from '../world/dorfrasen.js';
import { DORFWIESE_AN } from '../world/dorfwiese.js';
import { baueDorfrand } from '../world/strassenbewuchs.js';
import { Bergwiese } from './Bergwiese.js';
import { Wirtshof } from './Wirtshof.js';
import { Hofzufahrt } from './Hofzufahrt.js';
import { aufDecke, einfahrtwuchs, PUTZHAUS, putzhausmass } from '../world/hofzufahrt.js';
import { laternenort, Torfstadel } from './Torfstadel.js';
import { abendnaehe, abendstunde, istMoorgehoelz, mitMoorgehoelz, STADEL, torfrelief, torfsperre, TORWAND } from '../world/torfstadel.js';
import { MOORABEND } from '../world/moorabend.js';
import { baueMoornebel, MOORSTAND } from '../world/moornebel.js';
import { AUFNAHME, nimmHausAuf, nimmOeffnungen } from '../world/hausaufnahme.js';
import { WIRTSHAUS, hofwuchs } from '../world/wirtshof.js';
import { gesperrt as bauplatzGesperrt } from '../world/bauwerke.js';
import { SAUM_MAX } from '../world/brachensaum.js';
import { FLACH, saumkarten, saumGeometrie, saumMaterial, pflanzenfeld, BODEN_NAH, bodenMaterial, bodenMatrizen, bodenVorlauf, ausVorrat, pflanzensperre, type BodenVorrat, buschGeometrie, flachGeometrie, type BodenMatrizen, type BodenpflanzenCache } from '../world/bodenpflanzen.js';
import { efeuvorrat, efeuKartenMaterial, efeuKartenTiefe, kachelGeometrie, kartenMaterial, kartenMatrizen, setzeEfeuSammler, type EfeuKarte, type Efeusatz } from '../world/efeukarten.js';
import { baueWindMaterial, rindenLadekarten, windAusHoehe, setzeHimmelStaerke, type RollenSlot, type RindenArt } from '../world/windmaterial.js';
import { BAUM_UEBERBLEND, UEBERBLEND_BAND, impostorGeometrie, impostorMaterial } from '../world/impostor.js';
import { PALETTE } from '../world/palette.js';
import { HOFDUNST } from '../world/volumennebel.js';
import type { NebelKasten } from './Kontur.js';
import { anWeidenplatz, BAUWERKE, BAUWERK_LADE_RADIUS, bauwerkPfad, WEIDENPLATZ, sichtbareBauwerke, szenenKoerper, type Bauwerk } from '../world/bauwerke.js';
import { randSeite, type Seite } from '../spiel/region.js';
import { haengeAgxLookEin, LOOK_MILDE } from './tonwert.js';
import { wehrSonnenkarte, begrenzeSonnenwerfer, dreheSchattenmuster, kuerzeSonnenlicht, legePcfKarteAn } from './sonnenschatten.js';
import { haengeNebelEin } from './nebel.js';
import { baueRoehricht } from '../world/roehricht.js';
import { baueWehrsaum } from '../world/wehrsaum.js';
import { baueSteinsaum } from '../world/lesesteine.js';
import { baueUferholz, inWehrmauer } from '../world/uferholz.js';
import { holzkontakt, treibholz, treibholzSperren, treibschritt, weidentreibgut, type Treibstamm } from '../world/treibholz.js';
import { wehrhaufen, wehrnass } from '../world/wehrhaufen.js';
import { FLUTPEGEL } from '../world/flutpegel.js';
import { durchlassstrom } from '../world/durchlass.js';
import { Flutgang, Flutholz } from './Flutholz.js';
import { Flutkampf } from './Flutkampf.js';
import { lampenorte } from '../world/flutkampf.js';
import { Stegbruch } from './Stegbruch.js';
import { baueSteg } from '../world/stegbruch.js';
import { baueWehr } from '../world/wehrbau.js';
import { wilderEfeu } from '../world/wildefeu.js';
import { baueWehrziel, wehrEfeu } from '../world/wehrziel.js';
import { hangfest, ohneSchub, soganteil, sturzschub, zieheWasser } from '../world/wehrsturz.js';
import { LAUF } from '../world/durchfluss.js';
import { Wehrsturz } from './Wehrsturz.js';
import { STIMMUNGSORT, setzeWehrsonne, setzeWehrstimmung, WEHRSTIMMUNG } from '../world/wehrstimmung.js';
import { baueWehrlicht } from '../world/wehrlicht.js';
import { sonnenbahn } from '../world/sonnenlauf.js';
import { kiesanteil, schlammabstand, wehrbestand } from '../world/wehrumgebung.js';
import { Wehrbild } from './Wehrbau.js';
import { Wehrhuettenbild } from './Wehrhuette.js';
import { baueWehrhuette, huettenplatz, raeumeHuette } from '../world/wehrhuette.js';
import { meldungen, wehrtexte } from '../world/wehrschilder.js';
import { Welslang } from './Welslang.js';
import { leibsperren, WELSFELD, welslager } from '../world/welslang.js';
import { rueckentafel, type Ruecktafel } from '../world/welsruecken.js';
import { baueMoorgrabensaum } from '../world/moorgraben.js';
import { lageDerKlause, baueKammer, type Klause } from '../world/biberklause.js';
import { felsoberflaeche, entsorgeFelsoberflaeche } from '../world/felsoberflaeche.js';
import { findeKlippen, baueKlippenGeometrie, KLIPPEN_VARIANTEN, type Klippe } from '../world/klippen.js';
import { setzeFenstersammler, type Fensterplatz } from '../world/hausausbau.js';
import { Musterhalle } from './Musterhalle.js';
import dorfheute from '../../content/dorfheute.json';
import { hofbirke } from '../world/dorfwuchs.js';
import { Dorfteile } from './Dorfteile.js';
import { blendeFerne } from './Dorfpfannen.js';
import { DACHFEIN_AN, DORFHEUTE_AN, DORF_NACHLAUF, DORF_SICHT, DORF_STUFEN, mitDorfumrissen } from '../world/dorfheute.js';
import { merkeTraufen } from '../world/winkeldach.js';
import type { Dorfgruppe } from '../world/dorfteil.js';
import { Hausnahschicht } from './Hausnahschicht.js';
import { baueHausMaterial } from '../world/hausmaterial.js';
import { baueDeckelMaterial, flutfallMaterial, baueWasserMaterial, baueWegMaterial, type WasserReflexProbe } from '../world/bandmaterial.js';
import { baueStrassenkulissen } from '../world/strassenkulisse.js';
import { restHindernisse, verteileSiedlungsreste, type Siedlungsrest } from '../world/siedlungsreste.js';
import { baueRestkacheln } from '../world/restmodelle.js';
import { baueMobiliarVorlauf, baueWeltStrassenmobiliar, MOBILIAR_SICHTWEITE } from '../world/weltmobiliar.js';
import { baueStrassenwuchsfeld, liesStrassenprobe, type Strassenwuchsfeld } from '../world/strassenwuchs.js';
import { strassenpflege } from '../world/strassenbrache.js';
import { BODEN_AN, EFEUKARTEN_AN, HOFBAU_AN, STREU_AN, FERNHALB_AN, LOD2_AN, MILBINGERBODEN_AN, MILBINGERKLAR_AN, MILBINGERLICHT_AN, MILBINGERMASSE_AN, SIEDLUNGSLICHT_AN, SIEDLUNGSRAHMEN_AN, FOERSTERVORLAGE_AN, MILBINGERSUBSTANZ_AN, STRASSENVERFALL_AN, WOHNWEGQUERSCHNITT_AN } from '../world/echt.js';
import { baueQuerschnittGrasmaske, querschnittFreihaltung, type QuerschnittGrasmaske } from '../world/strassenquerschnitt.js';
import type { Strassenkulisse } from '../data/schema.js';
import { HUEFTE } from '../spieler/figur.js';
import { lagerTon } from '../ton/lagerton.js';
import { kameraZustand, ZEITLUPE } from '../kampf/kamerazustand.js';
import { KAMPFBILD } from '../kampf/kampfbild.js';
import { armMitSicht, klareSicht, neueSchulterlage, schulterSchritt, schulterZug, SCHULTERWAHL, freieLaenge, hangHebung, kuerzungSchritt, sichtFrei, ZIEL_RAND, gierNachlauf, KAMERA_NACHZUG, kameraVersperrt, schulterSeite, SCHULTER_BREIT, SCHULTER_KLAR, SCHULTER_FREI, SCHULTER_NAH, ZWEIKAMPF, zweikampfAnteil, blickMitFuessen } from '../kampf/sichtlinie.js';
import { klingeAb, neuerStoss, stosse, stossVersatz } from '../kampf/kamerastoss.js';
import { einstellungen } from '../spiel/einstellungen.js';
import { baueKollision, SPIELER_RADIUS, type Kollisionsfeld } from '../spieler/kollision.js';
import { Wildwuchs, type Wald } from './Wildwuchs.js';
import { WILDWUCHS_AN } from '../world/wildwuchs.js';
import { wildstart } from '../world/wildstand.js';
import { Wildboden } from '../data/schema.js';
import { duerrstaender, wildlaub } from './wildlader.js';
import { wildstreuMaterial } from '../world/wildfarbe.js';
import { ordne, schreibeKarten, schreibePflanzen, wildbild } from './wildpuffer.js';
import { propsWieSzene } from '../world/szenenprops.js';
import { BLENDER_BAEUME, chunkeProps, propGeometrie, attrappeGeometrie, propPfad, propTon,
         VARIANTEN, type PropArt, type PropChunk, type PropInstanz, blenderBaum, hausTest, wegTest } from '../world/props.js';
import { baueLaubkarten, kuerzeWeidenaeste, weidenholz, weidenholzteil, WEIDENRUTEN_AN, schrumpfeHuelle, kartenArtFuer, LAUBKARTEN_AN, waldtriebTextur, type KartenArt } from '../world/laubkarten.js';
import { richteHofPropEin } from '../world/hofmaterial.js';
import { indexiereHausGeometrie, trenneFeinteile } from '../world/hausindex.js';
import { FEINTEILE, FesteNetzgruppe, nutzeHausbereiche, nutzeKachelbereiche, aktualisiereKachelpuffer, begrenzeStarresNetz, bereiteKachelpuffer, fuegeKachelnGestaffelt, geometrienAusKachelpuffern, sammleKachel, verlangeKachelgeometrie } from '../world/kachelgruppen.js';
import { Hangprofil, begrenzeBauwerk, begrenzeStraeucher } from '../world/hangsicht.js';
import { ladeStauwehrSchatten, nutzeStauwehrSchatten, passendeStauwehrfelder, teileStauwehrnetz } from '../world/stauwehrfelder.js';
import type { Kachelpuffer, Kachelsammlung } from '../world/kachelgruppen.js';
import { baueKachelupload } from '../world/kachelupload.js';
import { bestimmeHof, waehleHof, HOF_UNIFORM } from '../world/hofplatz.js';
import { bestimmeHofhaeuser } from '../world/hofhaeuser.js';
import { teileHofBaeume, teileMilbingerBaeume, istHofBusch } from '../world/hofgruenwahl.js';
import { STRAUCH_BEGINN, latsche, strauchHoehe } from '../world/straucharten.js';
import { landschaftsStrauchGeometrie, hofStrauchGeometrie, hofStrauchMaterial, setzeHofStrauchZeit } from '../world/hofstrauch.js';
import { baueMargeriten } from '../world/margeriten.js';
import { MITTAGSHIMMEL_AN } from '../world/echt.js';
import { mitMittagshimmel } from '../world/mittagshimmel.js';
import { tageslicht } from '../world/tageslicht.js';
import { baueFeldblumenmaterial, feldblumeGeometrie } from '../world/feldblumen.js';
import { FELDBLUMEN_AN, RUECKSTRAHL_AN, HAUSAUSBAU_AN, HANGWIESE_AN, KRONENLICHT_AN, WEIDENKARTEN_AN, WEGBRACHE_AN, KOLLAPS_AN, WELTLOOK_AN, WELTVERFALL_AN, WELTMOBILIAR_AN, WELTKACHELN_AN, WELTERDWEGE_AN, FELS_BILDTAKT_AN, ORTS_BILDTAKT_AN, TEILSICHT_AN, LOOK_FELS_AN, LOOK_FELS_DICHTE, LOOK_FELS_PROPWEITE, SCAN_BAEUME_AN, SCAN_BUESCHEL_AN, KRONENDICHT_AN, MULDENSTOFF_AN, UFERLICHT_AN, VOLUMENNEBEL_AN } from '../world/echt.js';
import { MILBINGERHOF_AN, TORFNEBEL_AN, TORFSTADEL_AN, WIRTSHOF_AN, HOF_AN, HOFKRAUT_AN, HOF_BILDFLUSS_AN, HOF_BILDRUHE_AN, HOF_BILDSPITZEN_AN, HOF_BILDTAKT_AN, HOF_GRUEN_AN, HOF_KACHELNACHLAUF_AN, HOF_STRAUCH_WEIT, REFERENZHAUS_AN, HOF_HAEUSER_AN, HAUS_KOMPAKT_AN, HOF_LICHT_AN, HOF_ZIELTREUE_AN, WESTVERFALL_AN } from '../world/echt.js';
import { ECHT, STAMM_AN, WASSERREFLEX_AN, SCHATTEN_AUFLOESUNG, HDRI_AN, HDRI_STAERKE, UMLICHT_AN, UMLICHT_STAERKE } from '../world/echt.js';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import { baueWurzelsohle } from '../world/halmsohle.js';
import { passeBaumfussAn, setzeStammfuss, WURZELFEIN_AN } from '../world/stammfuss.js';
import { baueGrasteppich, mitMoorhuettenboden, NAH_HALB, NAH_ZELLE, NAH_HALB_ECHT, NAH_ZELLE_ECHT, NAH_ZELLE_FEIN, TEPPICH_HALB, TEPPICH_ZELLE_FEIN, FERN_ZELLE, TEPPICH_FRIST_MS } from '../world/grasteppich.js';
import { istLoserFeldweg } from '../world/feldwegrelief.js';
import { GRAS_ECHT, GRAS_FEIN, WEIHER_AN, GEWAESSER_ECHT } from '../world/echt.js';
import { meldeSpiegelflaeche, Spiegelbild } from '../world/spiegelbild.js';
import { Felsmuldenbecken } from '../world/felsmuldenbecken.js';
import { baueWeiher } from '../world/weiher.js';
import { istAus } from './abschalter.js';
import { ausweichhalt, restlicherRollendruck, type Rollenzustand } from '../kampf/rollenvorrang.js';
import type { WaffenArt } from '../kampf/echtzeit.js';
import type { Lernbogen } from '../spiel/lernbogen.js';
import { haengtAmKoerper } from '../kampf/freieaktionen.js';
import { Liegende } from '../kampf/Liegende.js';
import { LIEGEGRAS_AN, type Liegender } from '../spiel/liegende.js';
import { FreieSpieleraktionen, Kampfplatz, type KampfFigur, type GegnerArt, type Regentengegner } from '../kampf/Kampfplatz.js';
import { grosseFassung, REGENTENHUB, REGENTENZUG, type Regentenbild } from '../spiel/regentenkampf.js';
import type { Kampfbericht } from '../kampf/kampfende.js';
import type { Kampfabschluss, Kampfmeldung } from '../kampf/kampfabschluss.js';
import { bindeSpeertragepose, SPEERTRAGE } from '../kampf/speertragepose.js';
import { WAFFE_AN_HAND, legeAnHeldHand, baueSpeer, gleiteAmStiel, AXT_URSPRUNG_VOR_D429, merkeHalter, haengeWiederAn } from '../kampf/waffenhand.js';
import { legeFein, WAFFENFEIN } from '../kampf/waffenfein.js';
import { GREIFT, GRIFF_AN, baueGriff, griffgestalt, type Griff } from '../kampf/griff.js';
import { GERAETE_AN } from '../kampf/flammenlicht.js';
import { baueGeraetfuehrung, GERAETEBILD, type Geraetfuehrung } from '../kampf/abflammgeraet.js';
import { Waffenlicht } from '../kampf/Waffenlicht.js';
import { baueKleiderfall, naherKleiderfall, STOFFGANG } from '../spieler/kleiderfall.js';
import { baueWirtSchuerze } from '../spieler/wirt-schuerze.js';
import { BILDZEIT_AN, meldePflanzenblick, sichteGehoelz } from '../world/pflanzensicht.js';
import { LAUBTIEFE_AN, richteLaubtiefeEin } from '../world/laubtiefe.js';
import { buendleFelder, FELDSICHT_AN, INSTANZSICHT_AN, PFLANZENBUND_AN, pruefeFeld, sichteInstanzen } from '../world/instanzsicht.js';
import { begrenzeFigur, FIGURGRENZE_AN, MENSCH_WEITE, type Figurgrenze } from '../world/figurgrenze.js';
import { KLEINTIERE } from '../spiel/kleintiere.js';
import { neuerZusatz } from '../figur/ansage.js';
import { duckanteil, folgeSpur, Grasbestand, SCHLEICHEN_AN, wahrnehmung, wolfsreiz, type Wolfsspur } from '../spiel/schleichen.js';
import { folgeKoeder, type Gurt } from '../kampf/geraeteeinsatz.js';
import { tiertrittFrei, bogenFrei, fluchtanteil, kursNach, rest } from '../world/tierkurs.js';
import { Baumdeckung } from '../spiel/wetterschutz.js';
import { WETTER } from '../spiel/wetter.js';
import { WETTERWERTE, erholungImFreien, trittBeiNaesse } from '../engine/wetter.js';
import { WETTER_AN, REGENBILD_AN } from '../spiel/region.js';
import { baueRegenlicht, REGENDECKE } from '../world/regenlicht.js';
import { mitRegenfilm, setzeRegenmaterial, PFUETZENPROBE, SPIEGELMATERIAL } from '../world/regenmaterial.js';
import { Regenschutz } from '../world/regenschutz.js';
import { Regenfall } from './Regenfall.js';
import { tierwasser, type Spiegel } from '../world/tierwasser.js';
import { ProgrammwacheAmBild } from './Programmwache.js';
import { glPruefung } from '../world/shaderpruefung.js';
import { PROGRAMMWACHE_AN, programmwache } from '../world/programmwache.js';
import { GELENKARTEN, Gelenktier, Tiervorlauf, tiervorlauf } from './Gelenktier.js';
import { baueTragehaltung } from '../spieler/tragehaltung.js';
import { Eimertraeger, freieHaende, type Handlage } from './Eimertraeger.js';
import { begleitschritt, neuerBegleiter, type Begleiter, type Begleitphase } from '../spieler/begleiter.js';
import type { Eimeranschluss } from '../spieler/benutzeEimer.js';
import { Flussvater, type Wehrlage } from './Flussvater.js';
import { TIEFGANG, WELSGROESSE, wehrhoehe, wehrlager } from '../world/wehrlager.js';
import { baueLidschlag } from '../spieler/lidschlag.js';
import { WALK_MS, bewohnerClips, TATCLIPS, TRAGEND } from '../spieler/bewohnerclips.js';
import { useNahfigur } from './nahfigur.js';
import { STEIGUNG_MAX, TAST_WEITE, wandVoraus } from '../spieler/klettern.js';
import { nutzeVideoclips } from '../spieler/nutzeVideoclips.js';
import { Kimodoschritt } from '../figur/kimodo.js';
import { Ausweichaufnahme, schrittgier } from '../spieler/kimodoausweichen.js';
import { kimodorolle, rollwechsel, rollhang, rollauslauf, rollantritt, rollwaffen } from '../spieler/kimodorolle.js';
import { Kimodosprung } from '../spieler/kimodosprung.js';
import { baueScheide } from '../spieler/kimodoscheide.js';
import { Kimodoanatomie } from '../spieler/kimodoanatomie.js';
import { Kimodowaffe, Kimodowechsel, axtblende, kimodoDauer, klingeAmGurt, rueckengurt, tascheAmGurt } from '../spieler/kimodowaffe.js';
import { Kimodostand } from '../spieler/kimodostand.js';
import { kimodoLose } from '../spieler/kimodokraft.js';
import { ARMKNOCHEN, AUFNAHMEN, KIMODO, KAMPFSCHRITTE, LEBENDIG, ersterZyklus, nutzeAufnahmen, STANDCLIP } from '../spieler/aufnahmen.js';
import { DECKUNGSCLIP, VIDEO_HELD, VIDEOCLIPS } from '../spieler/videoclips.js';
import { haltungFuer, KOERPER_AN, MIT_MASS } from '../spieler/koerpermass.js';
import { FIGURENEDITOR } from '../spieler/figurenwahl.js';
import { useHeldWahl, gestaltPfad, HELD_CLIPS, HELD_KNOCHEN, legeGestaltAn, bereiteSkelett, nutzeSchattenhuelle, begrenzeBewohner, bewohnerNahPfad, bewohnerPfad, bewohnerWahl } from '../spieler/held.js';
import { bindeSchwimmclip, neueSchwimmhaltung, richteSchwimmhaltung, SCHWIMMCLIP, schwimmhaltung, schwimmHub, trockeneWasserbewegung,
         type Wasserbewegung } from '../spieler/schwimmpose.js';
import { baueSohlenkontakt } from '../spieler/sohlenkontakt.js';
import { trittflaeche, trittnetz, type Wasserprobe } from '../world/trittflaeche.js';
import { baueNahwasser, type Wehrwasser } from '../world/wehrwasser.js';
import { loeseFuesse, setzeFuesse, neuerFussZustand, type FussZustand } from '../spieler/fussik.js';
import { findeLiegende, legeAufBoden } from '../figur/niederlage.js';
import { PosenTraegheit, Koerperfein, Klingenarm, sammleKnochen, elternkarte, teileClip, messeGang, type FeinEingabe } from '../figur/laufzeit.js';
import { nachfahren, RIG_MENSCH } from '../figur/ebenen.js';
import { gangStufen, neueSchrittrichtung, schrittRichtung, type Gang } from '../figur/fortbewegung.js';
import { hiebClipzeit, schlagebene, schreitet, standfuesse, trefferClipName, uebergangsDauer, type Bewegungsart, type Hiebmarken } from '../figur/kette.js';
import { leseClipmarken } from '../figur/clipmarken.js';
import { FIGUR } from '../figur/werte.js';
import { Handschwung, neueSchrittwahl, schrittWahl, Traglast } from '../figur/nachschwung.js';
import { figurfeinAn } from '../figur/schalter.js';
import { landeClip, landungLaeuft, meldeLandung, neueLandung, type Landeart, type Landung } from '../figur/landung.js';
import { kimodoAbdruck, luftBild, luftClip, meldeLuft, neueLuft, type Luft } from '../figur/sprung.js';
import { neueWende, standVersatz, wendeSchritt } from '../figur/wende.js';
import { wegVomAngreifer } from '../kampf/gewicht.js';
import { KOMBO_AB } from '../kampf/echtzeit.js';
/**
 * D457: Clipmarken von D456 (`content/clipmarken.json`) — Kettenpose und Einstieg je Clip. Die Datei darf fehlen:
 * Dann ist die Karte leer und die Laufzeit kettet über Clipanfang und Clipende (`figur/kette.ts`).
 */
const CLIPMARKEN = leseClipmarken(Object.values(import.meta.glob('../../content/clipmarken.json', { eager: true, import: 'default' }))[0]);
const _feinV = new THREE.Vector3();
/** `?fuesse=0` schaltet die Fussanpassung ab (D214). */
/** Bis zu diesem Abstand bekommen Bewohner die Fussanpassung (D217). */
const BEWOHNER_FUSS_AB = 14;
const FUESSE_AN = typeof location === 'undefined' || new URLSearchParams(location.search).get('fuesse') !== '0';
import { clone as klonSkelett } from 'three/examples/jsm/utils/SkeletonUtils.js';
/** `?figur=alt`: die alte Wanderin statt der Figur aus dem Editor (Vergleich, D175). */
const ALTE_FIGUR = new URLSearchParams(location.search).get('figur') === 'alt';
const _meldeV = new THREE.Vector3();
const _blickV = new THREE.Vector3();
/** `?eile=20`: Tagesroutine im Zeitraffer (Messlauf, D177). */
const EILE = Number(new URLSearchParams(location.search).get('eile') ?? 1) || 1;
/** `?bewohner=alt`: die Bewohner wie bis D175 (D176). */
const BEWOHNER_ALT = new URLSearchParams(location.search).get('bewohner') === 'alt';
/**
 * Bewohner → Gestalt der neuen Figuren (D176). Die alten Figurnamen stehen in den Inhalten; die
 * Zuordnung folgt ihrer Rolle (Arbeit → Landvolk, draussen → Waldläufer). Frisur und Haar aus der
 * Blickrichtung als Saat, Haarfarbe aus `farben.haar`, wenn der Inhalt eine setzt.
 */
const KEINE_CLIPS: THREE.AnimationClip[] = [];
import type { KampfStand } from '../ui/Kampfanzeige.js';
import { HOF_FICHTENVORLAUF_AN, ORTSVORLAUF_AN, PROGRAMMVORLAUF_AN, WEHR_RINDENVORLAUF_AN, WELTMATERIAL_VORLAUF_AN, LADEBILD_AN, bauteile, gelaendeGeladen, landschaftSteht, meldeAufbau, meldeFertig, ladezeit } from './ladezeit.js';
import { ANKUNFTSBLENDE, ANKUNFTSBLENDE_AN, BLENDE_FRIST_MS } from './ankunftsblende.js';
import { TERRAIN_SICHT, NEUAUFBAU_AB, WEITE_WEIT, ATTRAPPE_AB, PROP_NEUBEWERTUNG, SCHATTENHUELLEN_EBENE } from './sichtweiten.js';
import { wehrBaumgruppen, buendleFernProps, gleicheInstanzen, propListenNeu, propPufferKapazitaet, waehleProps, type Findlingsbild, type PropAnkerCache, type PropStufe } from './propauswahl.js';
import { regionaleVorkommen, vorkommenSaatId } from '../world/vorkommen-id.js';
import { berichtigeHeimatplaetze } from '../world/heimatplatz.js';
import { einzelvorkommen, type Einzeltier, verteileKreaturen, rueckkehrVorkommen, type Vorkommen, type KreaturSpawn } from '../world/vorkommen.js';
import { mitZuwanderndenVorkommen, type ZuwanderndesVorkommen } from '../world/zuwandernde-vorkommen.js';
import type { Kleidernaesse, Kleidungswerte } from '../spiel/kleidung.js';
import { neueAusdauer, anteil as ausdauerAnteil, reicht, verbrauche, schritt as ausdauerSchritt,
         KLETTERN_JE_SEK, SPRUNG_KOSTEN, type Ausdauer as Ausdauerzustand } from '../spieler/ausdauer.js';
import { REITEN_GEHEN, REITEN_RENNEN, REIT_MAX_GRAD } from '../spiel/reiten.js';
import { lenkeSprint, istBodensprint, bremseUmkreisen, WATEN_AB, WATEN_TEMPO, WATEN_JE_SEK, SCHWIMMEN_AB, SCHWIMMEN_TEMPO, SCHWIMMEN_JE_SEK, GEHEN, RENNEN, SCHWERKRAFT, ABSPRUNG, sprungweg, KLETTERN_TEMPO, BEWEGUNG } from '../spieler/tempo.js';
import { begrenzeFall, bodenkontakt, fallhoeheAus, fallschaden, gerolltBeiLandung, kaelteLeben, kaelteSchritt, neueKaelte } from '../spieler/bewegung.js';
import { GLEIT_TEMPO, bremse, gleitSchritt, neuerFall, type Fall } from '../spieler/gleiten.js';
import { neuerTauchgang, schwimmtempo, tauchgangSchritt, tauchlot, tauchschrittGrenze, tauchstartSchritt, type Tauchlage, type Tauchluft } from '../spieler/tauchen.js';

/** D883: Nur die Himmelsprobe braucht die Takram-Bibliothek, also lädt auch nur sie sie. */
const TakramProbe = lazy(() => import('./TakramProbe.js').then(m => ({ default: m.TakramProbe })));


/**
 * `?belichtung=3.2` überschreibt die Belichtung der laufenden Stimmung.
 *
 * Nur für Messläufe, dieselbe Begründung wie `?absetzen=` (D86), `?aus=` und
 * `?zeit=` (D101): Eine Belichtungsreihe über vier Orte braucht sechzehn
 * reproduzierbare Bilder, und ein Regler von Hand liefert sechzehn Zustände,
 * die niemand nachstellen kann. Ungültige Werte fallen still auf die Stimmung
 * zurück.
 */
const BELICHTUNG_MESSLAUF: number | null = (() => {
  if (typeof location === 'undefined') return null;
  const roh = Number(new URLSearchParams(location.search).get('belichtung'));
  return Number.isFinite(roh) && roh > 0 && roh <= 20 ? roh : null;
})();

/**
 * `?umgebung=4` überschreibt die Stärke des Fülllichts (`hemisphereLight`).
 *
 * Messparameter wie `?belichtung=` (D159): Die sonnenabgewandte Mauerfläche lebt allein vom
 * Fülllicht — im Render füllt sie der Himmelsverlauf, in der Engine ein Hemisphärenlicht, das
 * eine senkrechte Fläche mit dem Mittel aus Himmel und Boden beleuchtet. D154 hatte den Wert
 * für `zielbild` von 4,0 auf 2,0 halbiert, weil der Hof ohne Verdeckung zu hell war; seit die
 * Verdeckung gebacken **und** als SSAO da ist, ist das eine Notlösung ohne Not.
 */
const UMGEBUNG_MESSLAUF: number | null = (() => {
  if (typeof location === 'undefined') return null;
  // Erst auf `null` pruefen, dann rechnen: `Number(null)` ist 0, und 0 ist hier ein gueltiger Wert
  // (Fuelllicht aus). Dieselbe Falle wie bei `?schatten=` unten — hier im ersten Lauf hineingetappt:
  // jede Szene ohne Parameter stand ohne Fuelllicht da, Schatten #000000, Grashang 0,134 -> 0,064.
  const text = ORTSPARAMETER.get('umgebung');
  if (text === null) return null;
  const roh = Number(text);
  return Number.isFinite(roh) && roh >= 0 && roh <= 20 ? roh : null;
})();

/** `?sonne=3.2` überschreibt die Sonnenstärke (D172, Messparameter) — für das Verhältnis Sonne zu Fülllicht. */
const SONNE_MESSLAUF: number | null = (() => {
  if (typeof location === 'undefined') return null;
  const text = ORTSPARAMETER.get('sonne');
  if (text === null) return null;
  const roh = Number(text);
  return Number.isFinite(roh) && roh >= 0 && roh <= 20 ? roh : null;
})();

/**
 * `?kurve=agxlook|agx|aces|neutral|linear` wechselt die Tonwertkurve — **Messparameter** (D161).
 *
 * Der Blender-Render legt den Look über `view_transform = 'AgX'` mit dem Look „Medium High Contrast"
 * fest (`tools/szenenbau.py`), die Engine rechnete seit jeher mit `ACESFilmic`. Das sind zwei
 * verschiedene Kurven: AgX rollt Lichter flacher ab und entsättigt sie, ACES verdichtet und sättigt.
 * Dieselbe Szene mit demselben Licht kann damit nicht dasselbe Bild ergeben — der Vergleich
 * Spiel gegen Render misst bis hierher **auch** den Unterschied der beiden Kurven.
 *
 * **Seit D164 ist `agxlook` die Vorgabe**, ACES nur noch per `?kurve=aces` für den Rückvergleich.
 * Die Entscheidung stand auf zwei Messungen an der Bogenkamera der Felsmulde (16:9, `zielbild`),
 * gegen den Render aus D162:
 *
 * ```
 *                  Median   Drittel o/m/u        dunkel   sat
 *   Render          0,018   0,222/0,123/0,046    53,1 %   0,39
 *   ACES  (vorher)  0,090   0,280/0,192/0,111    15,1 %   0,33
 *   AgX+Look        0,070   0,219/0,155/0,086    20,9 %   0,37
 * ```
 *
 * Jeder Wert geht in dieselbe Richtung, und das **obere Drittel trifft**: 0,219 gegen 0,222, wo
 * ACES mit 0,280 um ein Viertel danebenlag. Am Stauwehr dasselbe Bild — obere Leuchtdichte 0,219
 * → 0,174 bei einem Render von 0,174, Gesamtsättigung 0,43 → 0,48 bei 0,47.
 *
 * Die `belichtung`-Werte der Stimmungen sind weiter gegen ACES gesetzt und **nicht** nachgezogen:
 * AgX macht das Bild durchgehend dunkler, und das ist die Richtung zum Render. Wer sie nachzieht,
 * muss es messen, nicht schätzen.
 */
const KURVE_MESSLAUF: THREE.ToneMapping | null = (() => {
  if (typeof location === 'undefined') return null;
  const name = new URLSearchParams(location.search).get('kurve');
  if (name === null) return null;
  const tabelle: Record<string, THREE.ToneMapping> = {
    agx: THREE.AgXToneMapping, aces: THREE.ACESFilmicToneMapping,
    neutral: THREE.NeutralToneMapping, linear: THREE.LinearToneMapping,
    // `agxlook` ist AgX **plus** dem gemessenen Look des Renders (`tonwert.ts`).
    agxlook: THREE.CustomToneMapping,
  };
  return tabelle[name.toLowerCase()] ?? null;
})();

/**
 * Der Look-Baustein wird **immer** eingehängt, nicht nur wenn die Adresse ihn anfordert.
 *
 * `haengeAgxLookEin()` ersetzt einen Shader-Baustein von three.js. Das muss geschehen, **bevor das
 * erste Material übersetzt wird** — bis D161 stand der Aufruf deshalb im Auswerten der Adresse, wo
 * er als Nebenwirkung eines Tabelleneintrags mitlief. Als Vorgabe geht das nicht mehr: Ohne
 * `?kurve=` würde die Tabelle nie ausgewertet und der Baustein nie ersetzt, das Bild liefe auf
 * `CustomToneMapping` ohne Kurve — also stockdunkel.
 */
haengeAgxLookEin(typeof location !== 'undefined'
  && ['hofziel','hofdachbruch'].includes(ORTSPARAMETER.get('stimmung') ?? ''), HOF_ZIELTREUE_AN);
// D204: Nebel mit Auslauf und Höhendunst — wie der Look vor dem ersten Material einhängen.
haengeNebelEin();
haengeMipVersatzEin();
haengeDeckungEin();
/** Sonnenschatten nur dort rechnen, wo er ein sichtbares Bild erreicht (Werfer, Kartenfenster, abgewandte Flächen).
 * D729: auch im normalen Spiel, bis dahin nur in den Ortsbildern. `?schattentakt=0` zeigt den alten Weg. */
const PCF_SPAR_AN = (ORTS_BILDTAKT_AN || ECHT || WELTLOOK_AN) && ORTSPARAMETER.get('schattentakt') !== '0';
if (PCF_SPAR_AN) kuerzeSonnenlicht();
if (BILDZEIT_AN && PCF_SPAR_AN) {
  const teile = THREE.ShaderChunk;
  teile.shadowmap_pars_fragment = dreheSchattenmuster(teile.shadowmap_pars_fragment);
}

/** Kurve ohne Adresse: der Look des Renders (D164). */
const KURVE_VORGABE: THREE.ToneMapping = THREE.CustomToneMapping;

/**
 * Schattenkarte (D172, Messparameter): `?schattenkarte=4096,120` setzt Auflösung und halbe Kantenlänge
 * in Metern. Vorgabe 2048 über ±250 m = 24 cm je Texel — ein Blattloch der Kronen ist kleiner, die
 * Sprenkel des Renders verschwimmen darin.
 */
const SCHATTENKARTE = (() => {
  const roh = typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('schattenkarte');
  const [a, h] = (roh ?? '').split(',').map(Number);
  return { aufloesung: Number.isFinite(a) && a >= 512 ? a : SCHATTEN_AUFLOESUNG, halb: Number.isFinite(h) && h >= 20 ? h : 250 };
})();

/** Tiefenversatz der Schattenkarte in Metern entlang des Lichts. Er hält den Boden frei von Selbstschatten, lässt aber auch den Schatten
 * weg, den ein Bein direkt über der Sohle wirft. Messparameter `?schattenversatz=0.1`; Vorgabe unverändert -0,0008 von 700 m. */
const SCHATTENVERSATZ = (() => {
  const n = Number(ORTSPARAMETER.get('schattenversatz') ?? NaN);
  return n >= 0 && n <= 2 ? n : .56;
})();
/** Ende des Schattenraums der Sonne; die Nahebene liegt bei 0,5 m (Vorgabe von three). */
const SCHATTENFERNE = 700;
haengeFigurschattenEin(SCHATTENFERNE - .5, SCHATTENVERSATZ);

/** `?schattenart=basic|percentage|soft|variance` — Messparameter für den Schattenfilter (D464); Vorgabe `percentage`. */
const SCHATTENART: 'basic' | 'percentage' | 'soft' | 'variance' = (() => {
  const roh = typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('schattenart');
  return roh === 'basic' || roh === 'soft' || roh === 'variance' ? roh : 'percentage';
})();

/**
 * `?schatten=0.6` überschreibt die Schattenstärke der Sonne (`shadow.intensity`,
 * 1 = voller Schlagschatten, 0 = keiner). Messparameter für G-127: Das Dorf
 * liegt im Kammschatten, und die Frage ist, wie viel Schatten die Szene
 * verträgt, bevor der Talboden blind wird.
 */
const SCHATTEN_MESSLAUF: number | null = (() => {
  if (typeof location === 'undefined') return null;
  const text = ORTSPARAMETER.get('schatten');
  // `Number(null)` ist 0 — und 0 ist hier ein gültiger Wert. Ohne diese Zeile
  // stand jede Szene ohne Parameter ohne Schatten da (gemessen: Dorf 0,248
  // statt 0,140, bevor es auffiel).
  if (text === null) return null;
  const roh = Number(text);
  return Number.isFinite(roh) && roh >= 0 && roh <= 1 ? roh : null;
})();

/**
 * `?normalmap=0|0.5|1` skaliert `normalScale` der gebackenen Bauwerksmaterialien — Messparameter (D166).
 *
 * Gebaut für eine Frage aus D164: Die sonnenabgewandte Mauer der Felsmulde hat im Spiel ein p99 von
 * 0,35, im Render 0,025 — ein Saum heller Steinkanten, den es dort nicht gibt. Zwei Verdächtige: die
 * gebackene Tangentenraum-Normalmap (bei streifendem Licht hebt sie Facetten an, die im Render echte
 * Geometrie mit echtem Schatten sind) und das Silhouettenlicht aus `windmaterial.ts` (`?saum=`), das
 * `Bauwerkteil` mit 0,6 auf jede Mauerfläche legt. Mit beiden Schaltern lassen sie sich trennen.
 */
const NORMAL_MESSLAUF: number | null = (() => {
  if (typeof location === 'undefined') return null;
  const text = new URLSearchParams(location.search).get('normalmap');
  if (text === null) return null;
  const roh = Number(text);
  return Number.isFinite(roh) && roh >= 0 && roh <= 2 ? roh : null;
})();

/**
 * `?hemiboden=3a463c` setzt die Bodenfarbe des Hemisphärenlichts — Messparameter (D166).
 *
 * `HEMI_BODEN` wurde (G-7, D114) von `#121a16` auf `#3a463c` angehoben, weil unter **ACES** alles
 * unterhalb einer linearen Strahldichte von rund 0,0035 auf exakt 0 klemmte. Seit D164 läuft die
 * Engine auf AgX, das erst bei 2^−12,5 ≈ 0,00018 abschneidet — zwanzigmal tiefer. Ob der Wert noch
 * gebraucht wird, sagt dieser Regler, nicht die Rechnung.
 */
const HEMIBODEN_MESSLAUF: string | null = (() => {
  if (typeof location === 'undefined') return null;
  const text = new URLSearchParams(location.search).get('hemiboden');
  return text !== null && /^[0-9a-f]{6}$/i.test(text) ? `#${text}` : null;
})();

/**
 * `?mikro=` setzt die Stärke des Mikroreliefs (Vorgabe 1,1) — Messparameter (D162).
 *
 * Gebaut, um eine Ursache auszuschliessen, nicht um am Gelände zu drehen: Das
 * Karo auf den Hängen liess sich weder dem Gras noch der AO noch dem Flat Shading
 * noch den Biomfarben zuordnen (alle vier einzeln abgeschaltet, Bild unverändert).
 * Übrig bleibt die Form selbst — `mikrorelief` ist Wertrauschen auf einem
 * **quadratischen Gitter**, und Wertrauschen hat an seinen Gitterpunkten
 * verschwindende Steigung. Mit `?mikro=0` steht das Gelände ohne dieses Rauschen
 * da; bleibt das Karo, liegt es nicht daran.
 */
const MIKRO_MESSLAUF: number | null = (() => {
  if (typeof location === 'undefined') return null;
  // Erst auf `null` prüfen, dann rechnen — `Number(null)` ist 0, und 0 ist hier
  // ein gültiger Wert. Dieselbe Falle wie bei `?schatten=` und `?umgebung=`.
  const text = new URLSearchParams(location.search).get('mikro');
  if (text === null) return null;
  const roh = Number(text);
  return Number.isFinite(roh) && roh >= 0 && roh <= 4 ? roh : null;
})();

/**
 * `?spiegel=1` stellt die Kamera **vor** die Figur statt hinter sie (D142).
 *
 * Nur für Messläufe, dieselbe Begründung wie `?absetzen=`: Die Spielerfigur wurde
 * seit D126 nie von vorn gesehen — Gesicht, Halstuch, Kapuzenrand sind gebaut,
 * aber ungeprüft, weil die Kamera im Spiel immer hinter ihr steht. Die Figur
 * dreht sich nicht; die Kamera wandert um 180° auf der Kugel.
 *
 * Seit D145 auch als Winkel: `?spiegel=90` stellt die Kamera **seitlich** — die
 * Sitzpose im Sattel (Knie, Hüfte) ist von vorn und hinten nicht zu beurteilen.
 * `1` bleibt 180° (Messskripte).
 */
const SPIEGEL_GRAD: number = (() => {
  if (typeof location === 'undefined') return 0;
  const roh = new URLSearchParams(location.search).get('spiegel');
  if (roh === null) return 0;
  if (roh === '1') return 180;
  const n = Number(roh);
  return Number.isFinite(n) ? n : 0;
})();


/**
 * `?stimmung=goldnebel` setzt eine Stimmung **ausserhalb** des Tageslaufs (D152).
 *
 * Messparameter wie `?zeit=`: Eine Probe-Stimmung soll an denselben Adressen wie
 * die vier Schluesselbilder gemessen werden koennen, ohne dass sie im Tageslauf
 * liegt und damit die Art Direction still verschiebt. Unbekannte Namen fallen
 * auf den Tageslauf zurueck.
 */
/** `?geheilt=1` zeigt die Region im Zustand nach der Heilung (D240) — zum Ansehen ohne Spielstand. */
const GEHEILT_ANSICHT = typeof location !== 'undefined'
  && new URLSearchParams(location.search).get('geheilt') === '1';

const STIMMUNG_MESSLAUF: Stimmung | null = (() => {
  if (typeof location === 'undefined') return null;
  if (HOF_ZIELTREUE_AN) return STIMMUNG.hofbild;
  const name = ORTSPARAMETER.get('stimmung');
  return name !== null && Object.prototype.hasOwnProperty.call(STIMMUNG, name) ? STIMMUNG[name] : null;
})();

function mischeFarbe(a: string, b: string, t: number): string {
  return '#' + new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString();
}

export function stimmungBei(zeit: number, tag = 0): Stimmung {
  return tageslicht(zeit, tag, mischeFarbe);
}

export { TAGESZEITEN } from '../world/tageslicht.js';


/**
 * Terrain als LOD-Kacheln statt eines groben Rasters.
 *
 * Das alte 96×96-Raster über 4 km ergibt 41,8 m je Vertex — direkt vor dem Spieler
 * ist der Boden dann eine einzige Fläche ohne jede Kante. Hier wird je Kachel nach
 * Abstand aufgelöst: 2 m nah, 32 m fern.
 *
 * Zwei Dinge, die den Ausschlag geben:
 * - Kacheln derselben Stufe werden zu einer Geometrie zusammengefasst. Einzeln wären
 *   es ~180 Draw Calls; so sind es fünf.
 * - Gebaute Kacheln bleiben im Cache. Ein Neuaufbau pro Bild wäre unbezahlbar, und
 *   ohne Bewegung ändert sich die Zuordnung ohnehin nicht.
 */
const KACHELPUFFER_AN = (WELTKACHELN_AN || HOF_AN || FELS_BILDTAKT_AN) && typeof location !== 'undefined'
  && ORTSPARAMETER.get('kachelpuffer') !== '0';
const KACHELNACHLAUF_AN = KACHELPUFFER_AN && (HOF_KACHELNACHLAUF_AN || FELS_BILDTAKT_AN || WELTKACHELN_AN);
const BODEN_TEILKACHELN_AN = ORTSPARAMETER.get('bodenkacheln') === '1';
/** D738: Der Boden hat das teuerste Programm und lag bisher unter Gras und Laub schon fertig gerechnet. `?bodenspaet=1` zeichnet ihn
 * nach allem Undurchsichtigen, `2` legt vorher nur seine Tiefe an, damit auch Pflanzen hinter einer Kuppe wegfallen. */
const BODEN_SPAET = ORTSPARAMETER.get('bodenspaet');
/** D1062: höchstens so viele Bilder vor der Grafikkarte warten lassen, 0 = keine Grenze. */
const BILDSTAPEL = liesStapel(ORTSPARAMETER.get('stapel'));
// D738 bleibt separat vergleichbar. D1480 ordnet auch den Straßensaum ein (strassenkulisse.ts).
const BODEN_RANG = BODEN_SPAET === '1' || BODEN_SPAET === '2' ? 500 : BODEN_ENDE;
// Am Wehr umschloss ein einziges Haus- und Gartenbündel den ganzen Sichtkreis.
// Die Teilung betrifft nur das Zeichnen. Auswahl, Bauhöhe und LOD bleiben gleich.
const WEHR_ZELLEN = WEHRUFER_AN && ORTSPARAMETER.get('wehrzellen') !== '0';
const HANGSICHT = WEHRUFER_AN && ORTSPARAMETER.get('hangsicht') !== '0';
const WEHR_INDEX = WEHRUFER_AN && ORTSPARAMETER.get('wehrindex') !== '0';
const HAUS_PUFFER = KACHELPUFFER_AN || WEHR_ZELLEN;
// Setzung D1700. Im Gang früher an die Bildausgabe zurückgeben.
const KACHEL_FRIST_MS = DORF_NACHLAUF ? 1 : 3;
function nutzeFeinbereiche(netz: THREE.Mesh | null) {
  nutzeKachelbereiche(netz, dorfheute.tempo.feinteileM[1]);
}

type Sichtkachel = { kachel: Kachel; lod: number };
type Kachelbau = Generator<void, () => void>;
type KachelVorladen = (geometrie: THREE.BufferGeometry) => boolean;
type BereiteKacheln = (auswahl: readonly Sichtkachel[], gestaffelt: boolean, anker: THREE.Vector3,
  vorladen?: KachelVorladen) => Kachelbau;
type Kachelnachlauf = {
  bodenFertig: boolean;
  baenderFertig: boolean;
  pegelNeu: boolean;
  baender?: BereiteKacheln;
};

function kachelauswahl(kacheln: Kachel[], p: THREE.Vector3, beckenLod0?: ReadonlySet<Kachel>): Sichtkachel[] {
  const distanz = (k: Kachel) => Math.hypot(k.mitte[0] - p.x, k.mitte[1] - p.z);
  const quelle = KACHELNACHLAUF_AN ? kacheln : [...kacheln].sort((a, b) => distanz(a) - distanz(b));
  const auswahl = [];
  for (const kachel of quelle) {
    const abstand = distanz(kachel);
    const d = Math.max(0, abstand - kachel.radius);
    if (d <= TERRAIN_SICHT) auswahl.push({ kachel, lod: lodFuerAbstand(d), abstand });
  }
  if (beckenLod0) for (const sichtbar of auswahl) {
    if (beckenLod0.has(sichtbar.kachel)) sichtbar.lod = 0;
  }
  if (KACHELNACHLAUF_AN) auswahl.sort((a, b) => a.abstand - b.abstand);
  return auswahl;
}

function fülleKachelbau(arbeit: Kachelbau, frist: number, vorgeladen?: readonly THREE.BufferGeometry[]): (() => void) | undefined {
  const vorher = vorgeladen?.length;
  do {
    const schritt = arbeit.next();
    if (schritt.done) return schritt.value;
  } while (vorgeladen?.length === vorher && performance.now() < frist);
}

function entsorgeErsetzteKacheln(vorher: readonly THREE.BufferGeometry[], nachher: readonly THREE.BufferGeometry[]): void {
  const erhalten = new Set(nachher);
  for (const g of vorher) if (!erhalten.has(g)) g.dispose();
}

function Bachfilter({ band }: { band: THREE.BufferGeometry }) {
  const netz = useMemo(() => bachfilter(band), [band]);
  useEffect(() => () => { netz?.geometry.dispose(); netz?.material.dispose(); }, [netz]);
  return netz ? <primitive object={netz} /> : null;
}

function FesteNetze({ children, trocken = false }: { children: React.ReactNode; trocken?: boolean }) {
  const gruppe = useMemo(() => {
    const g = new FesteNetzgruppe();
    g.userData.ohneSpiegelEmpfang = trocken;
    return g;
  }, [trocken]);
  return <primitive object={gruppe}>{children}</primitive>;
}

function LodTerrain({ zwischen, feld, kacheln, ziel, nachlauf, wiesenbereich, abfluss, moor, beckenLod0, becken, beckenMaterial, beckenLive }: {
  zwischen?: ReturnType<typeof baueZwischenland>;
  beckenLive?: boolean;
  beckenLod0?: ReadonlySet<Kachel>;
  becken?: Beckenstufe;
  beckenMaterial?: THREE.Material;
  abfluss: boolean;
  moor: boolean;
  feld: HoehenFeld; kacheln: Kachel[]; ziel: React.RefObject<THREE.Object3D | null>;
  nachlauf: Kachelnachlauf;
  wiesenbereich?: Wiesenbereich;
}) {
  const cache = useRef(new Map<string, THREE.BufferGeometry>());
  const letzte = useRef(new THREE.Vector3(NaN, NaN, NaN));
  const puffer = useRef<Kachelpuffer>(new Map());
  const [stufen, setStufen] = useState<THREE.BufferGeometry[]>([]);
  const nahJeAusgabe = useMemo(() => new WeakMap<THREE.BufferGeometry[], Kachel[]>(), []);
  // D1535. Streifen erst zusammen mit ihrer tatsächlichen Unterlage zeigen.
  const spitzenJeAusgabe = useMemo(() => feld.wiesenNutzung && !istAus('ferngras') && !istAus('gras')
    ? new WeakMap<THREE.BufferGeometry[], THREE.BufferGeometry[]>() : null, [feld]);
  const gesperrt = useMemo(() => (x: number, z: number) => !grasflaeche(feld.biom(x, z))
    || feld.wasserTiefe(x, z) > .02 || (feld.wiesenNutzung?.(x, z) ?? -1) < 0, [feld]);
  const spitzen = useMemo(() => {
    const teile = spitzenJeAusgabe?.get(stufen);
    return teile && baueGrasspitzen(teile, gesperrt);
  }, [stufen, spitzenJeAusgabe, gesperrt]);
  useEffect(() => spitzen?.entsorge, [spitzen]);
  // Erst beim gemeinsamen Commit umschalten, nie bei einer abgebrochenen Vorladung.
  useLayoutEffect(() => zwischen?.uebernehme(nahJeAusgabe.get(stufen) ?? []), [zwischen, nahJeAusgabe, stufen]);
  const angezeigt = useRef(stufen);
  const szene = useThree(s => s.scene);
  const profile = useMemo(() => new WeakMap<THREE.BufferGeometry[], Hangprofil>(), []);
  // Das losgelöste Wassernetz erst zeigen, wenn das zugehörige Bodennetz im selben Commit steht.
  const beckenFreigaben = useMemo(() => beckenLod0 ? new WeakSet<THREE.BufferGeometry[]>() : undefined, [beckenLod0]);
  const beckenTeileJeAusgabe = useMemo(() => beckenLive ? new WeakMap<THREE.BufferGeometry[], Kachel[]>() : undefined, [beckenLive]);
  useLayoutEffect(() => profile.get(stufen)?.anmelden(szene), [profile, szene, stufen]);
  const lauf = useRef<{ anker: THREE.Vector3; arbeit: Kachelbau; vorgeladen: THREE.BufferGeometry[] } | null>(null);
  const gl = useThree(s => s.gl);
  const upload = useRef<ReturnType<typeof baueKachelupload> | null>(null);
  useEffect(() => {
    if (!KACHELNACHLAUF_AN) return;
    const vorbereitung = baueKachelupload(gl);
    upload.current = vorbereitung;
    return () => {
      for (const g of lauf.current?.vorgeladen ?? []) g.dispose();
      lauf.current = null;
      upload.current = null;
      vorbereitung.dispose();
    };
  }, [gl, nachlauf]);
  useEffect(() => {
    if (!KACHELNACHLAUF_AN) return;
    entsorgeErsetzteKacheln(angezeigt.current, stufen);
    angezeigt.current = stufen;
  }, [stufen]);

  const kamera = useThree(z => z.camera);
  const [lochOffen, setzeLochOffen] = useState(true);
  // D722: Blöcke am gebackenen Zielboden brauchen das ausgeschnittene Programm, alle übrigen das schnelle.
  const spurwerte = useContext(Spurkontext)?.uniformen;
  const [material, lochmaterial] = useMemo(() => [false, true].map(loch => {
    const m = baueBodenMaterial(wiesenbereich, feld.trittweg, abfluss, moor,
      !!feld.feldwegrelief, !!feld.bachbett, loch, spurwerte);
    feld.hausboden?.(m);
    return mitRegenfilm(mitRegionslicht(m), 'erde');
  }), [spurwerte, wiesenbereich, feld.trittweg, abfluss, moor, feld.feldwegrelief, feld.bachbett, feld.hausboden]);
  useEffect(() => () => { material.dispose(); lochmaterial.dispose(); }, [material, lochmaterial]);
  // Dasselbe Programm wie der Boden, nur ohne Farbe: Beide Durchgänge treffen dadurch bitgleiche Tiefen.
  const tiefenmaterial = useMemo(() => {
    if (BODEN_SPAET !== '2') return null;
    const m = mitRegionslicht(baueBodenMaterial(wiesenbereich, feld.trittweg, abfluss, moor, !!feld.feldwegrelief, !!feld.bachbett, false));
    m.colorWrite = false;
    return m;
  }, [wiesenbereich, feld.trittweg, abfluss, moor, feld.feldwegrelief, feld.bachbett]);
  useEffect(() => () => tiefenmaterial?.dispose(), [tiefenmaterial]);

  const baue: BereiteKacheln = function* (auswahl, gestaffelt, anker, vorladen) {
    // Höchstens so viele Kacheln je Bild neu bauen. Alle 226 auf einmal kosten
    // gemessen 68 ms — ein sichtbarer Ruckler alle 32 m. Fehlende Kacheln werden im
    // nächsten Bild nachgezogen; bis dahin fehlt am Rand ein Stück, das im Nebel liegt.
    let budget = 12;
    const nah: Kachel[] = [];
    const spitzenteile: THREE.BufferGeometry[] | null = spitzenJeAusgabe ? [] : null;
    const hang = HANGSICHT ? new Hangprofil(BODEN_LOCH.value) : undefined;
    const jeStufe = new Map<number, THREE.BufferGeometry[]>();
    const kachelgruppen: Kachelsammlung = new Map();
    const beckenTeile: Kachel[] | undefined = beckenLive ? [] : undefined;
    // D289: nächste Kacheln zuerst (siehe Bänder) — sonst fehlt bei wenigen Bildern je Sekunde der Boden am Spieler.
    for (const { kachel: k, lod } of auswahl) {
      // Im Spielversuch bleiben diese Böden als eigene lokale Netze außerhalb des Weltpuffers.
      if (beckenTeile && beckenLod0?.has(k)) { beckenTeile.push(k); nah.push(k); continue; }
      const schluessel = `${k.ix}:${k.iz}:${lod}`;
      let g = cache.current.get(schluessel);
      if (!g) {
        if (!gestaffelt && budget-- <= 0) continue;
        g = baueKachelGeometrie(feld, k, lod, undefined, HOF_BILDFLUSS_AN || FELS_BILDTAKT_AN || WEHR_INDEX, BOESCHUNG_AN);
        cache.current.set(schluessel, g);
        if (spitzenteile) vorbereiteGrasspitzen(g, gesperrt);
        if (gestaffelt) yield;
      }
      spitzenteile?.push(g);
      nah.push(k);
      if (hang && lod===0) hang.ergaenze(g,k.mitte[0]-32,k.mitte[1]-32);
      if (KACHELPUFFER_AN || BODEN_TEILKACHELN_AN) sammleKachel(kachelgruppen, k, g, String(lod));
      else {
        const liste = jeStufe.get(lod);
        if (liste) liste.push(g); else jeStufe.set(lod, [g]);
      }
    }

    // Budget nicht ausgeschöpft: alle Kacheln in Sicht stehen — Ladezeit (D146).
    if (budget >= 0) { meldeFertig('terrain'); nachlauf.bodenFertig = true; }
    const beckenVollstaendig = beckenLod0 && beckenBodenBereit(beckenLod0, auswahl,
      kachel => beckenTeile?.includes(kachel) || cache.current.has(`${kachel.ix}:${kachel.iz}:0`));

    if (KACHELPUFFER_AN || BODEN_TEILKACHELN_AN) {
      const sichtgrenzen = TEILSICHT_AN || BODEN_TEILKACHELN_AN;
      const neu = gestaffelt ? yield* bereiteKachelpuffer(puffer.current, kachelgruppen, vorladen, HOF_BILDSPITZEN_AN || FELS_BILDTAKT_AN, sichtgrenzen)
        : aktualisiereKachelpuffer(puffer.current, kachelgruppen, sichtgrenzen);
      const geometrien = geometrienAusKachelpuffern(neu);
      nahJeAusgabe.set(geometrien, nah);
      if (spitzenteile) spitzenJeAusgabe?.set(geometrien, spitzenteile);
      if (hang) profile.set(geometrien,hang);
      if (beckenVollstaendig) beckenFreigaben?.add(geometrien);
      if (beckenTeile) beckenTeileJeAusgabe?.set(geometrien, beckenTeile);
      return () => {
        letzte.current.copy(anker);
        if (budget < 0) letzte.current.set(NaN, NaN, NaN);
        puffer.current = neu;
        if (KACHELNACHLAUF_AN) setStufen(geometrien);
        else setStufen(vorher => {
          entsorgeErsetzteKacheln(vorher, geometrien);
          return geometrien;
        });
      };
    }
    const zusammengefasst: THREE.BufferGeometry[] = [];
    for (const gs of jeStufe.values()) {
      const m = mergeGeometries(gs, false);
      if (m) zusammengefasst.push(m);
    }
    nahJeAusgabe.set(zusammengefasst, nah);
    if (spitzenteile) spitzenJeAusgabe?.set(zusammengefasst, spitzenteile);
    if (beckenVollstaendig) beckenFreigaben?.add(zusammengefasst);
    if (beckenTeile) beckenTeileJeAusgabe?.set(zusammengefasst, beckenTeile);
    return () => {
      letzte.current.copy(anker);
      if (budget < 0) letzte.current.set(NaN, NaN, NaN);
      if (hang) profile.set(zusammengefasst,hang);
      setStufen(vorher => { vorher.forEach(g => g.dispose()); return zusammengefasst; });
    };
  };

  useEffect(() => () => meldeAufbau('boden', false), []);
  useFrame(({ clock }) => {
    if (GRASFERN_AN) {
      grasZeit.value = clock.elapsedTime;
      if (spitzen) spitzen.bildhoehe.value = gl.domElement.height;
    }
    if (abfluss) abflussUhr.value = clock.elapsedTime;
    const p = ziel.current?.position;
    if (!p) return;
    if (GRASFERN_AN) grasMitte.value.set(p.x, p.z);
    const nah = sichtbareBauwerke(p.x, p.z)
      .sort((a, b) => Math.hypot(a.ursprung.x - p.x, a.ursprung.z - p.z) - Math.hypot(b.ursprung.x - p.x, b.ursprung.z - p.z))[0];
    setzeBodenHimmel(nah?.name ?? null);
    meldeAufbau('boden', !(letzte.current.distanceTo(p) < NEUAUFBAU_AB) || (KACHELNACHLAUF_AN && (!!lauf.current || nachlauf.pegelNeu)));
    if (ANKUNFTSBLENDE.zu) ANKUNFTSBLENDE.meldeTeil('boden', letzte.current.distanceTo(p) < NEUAUFBAU_AB);
    const baender = nachlauf.baender;
    if (KACHELNACHLAUF_AN && nachlauf.bodenFertig && nachlauf.baenderFertig && baender) {
      // Boden und Aufsätze bleiben bis zur gemeinsamen Freigabe auf ihrer alten Höhe.
      // Ein Sprung oder geänderter Pegel ersetzt einen noch nicht freigegebenen Auftrag.
      if (lauf.current && (nachlauf.pegelNeu || p.distanceTo(lauf.current.anker) >= NEUAUFBAU_AB)) {
        for (const g of lauf.current.vorgeladen) g.dispose();
        lauf.current = null;
      }
      const frist = performance.now() + (ANKUNFTSBLENDE.zu ? BLENDE_FRIST_MS : KACHEL_FRIST_MS);
      if (!lauf.current) {
        if (!nachlauf.pegelNeu && letzte.current.distanceTo(p) < NEUAUFBAU_AB) return;
        nachlauf.pegelNeu = false;
        const anker = p.clone();
        const auswahl = kachelauswahl(kacheln, anker, beckenLod0);
        const vorgeladen: THREE.BufferGeometry[] = [];
        const vorladen: KachelVorladen = g => {
          // Hinter der Blende stört kein Ruckler: Dann lädt die Bildausgabe die Puffer in einem Zug.
          if (ANKUNFTSBLENDE.zu || !upload.current?.ladeGrossenPuffer(g)) return false;
          vorgeladen.push(g);
          return true;
        };
        const arbeit = (function* (): Kachelbau {
          const bodenFreigeben = yield* baue(auswahl, true, anker, vorladen);
          const baenderFreigeben = yield* baender(auswahl, true, anker, vorladen);
          return () => { bodenFreigeben(); baenderFreigeben(); };
        })();
        lauf.current = { anker, arbeit, vorgeladen };
      }
      if (upload.current && !upload.current.bereit()) return;
      const freigeben = fülleKachelbau(lauf.current.arbeit, frist, lauf.current.vorgeladen);
      if (freigeben) { lauf.current = null; freigeben(); }
      return;
    }
    if (letzte.current.distanceTo(p) < NEUAUFBAU_AB) return;
    fülleKachelbau(baue(kachelauswahl(kacheln, p, beckenLod0), false, p), Infinity)?.();
  });

  return <>
    {spitzen && <primitive object={spitzen.mesh} />}
    <FesteNetze trocken>{stufen.map((g, i) => (
      <mesh ref={TEILSICHT_AN || BODEN_TEILKACHELN_AN ? nutzeKachelbereiche : undefined} key={i} geometry={g} material={beruehrtBodenloch(g) ? lochmaterial : material} renderOrder={BODEN_RANG} receiveShadow castShadow />
    ))}{becken && beckenTeileJeAusgabe?.get(stufen)?.map(k =>
      <Beckenboden key={`${k.ix}:${k.iz}`} kachel={k} feld={becken.feld} material={lochmaterial} />
    )}</FesteNetze>
    {tiefenmaterial && stufen.map((g, i) => !beruehrtBodenloch(g) &&
      <mesh key={`tiefe${i}`} name="Boden-Tiefe" geometry={g} material={tiefenmaterial} renderOrder={-10} receiveShadow raycast={() => null} />)}
    {/* D724: Das ausgeschnittene Programm beim Laden übersetzen, nicht erst auf dem Weg zur Felsmulde. */}
    {WELTPROGRAMME_AN && BODENLOCH_MOEGLICH && lochOffen && stufen[0] && <mesh name="Bodenloch-Materialvorlauf" renderOrder={BODEN_ENDE} geometry={stufen[0]} material={lochmaterial}
      frustumCulled={false} receiveShadow onAfterRender={(_gl, szene, blick) => {
        if (blick === kamera && !szene.overrideMaterial) queueMicrotask(() => setzeLochOffen(false));
      }} />}
    {becken && beckenMaterial && beckenFreigaben?.has(stufen) &&
      <Beckenwasser stufe={becken} material={beckenMaterial} />}
  </>;
}

function Beckenboden({ kachel, feld, material }: { kachel: Kachel; feld: HoehenFeld; material: THREE.Material }) {
  const netz = useMemo(() => baueKachelGeometrie(feld, kachel, 0, undefined, true, BOESCHUNG_AN), [feld, kachel]);
  useEffect(() => () => netz.dispose(), [netz]);
  return <mesh geometry={netz} material={material} renderOrder={BODEN_RANG} receiveShadow castShadow />;
}

function Regenbild({ schutz, feld, kronen }: {
  schutz: Regenschutz; feld: HoehenFeld; kronen: ReturnType<typeof baumRaster> | null;
}) {
  useEffect(() => () => schutz.dispose(), [schutz]);
  const nass = useRef(false);
  const spiegel = useRef<ReturnType<typeof bauePfuetzenprobe> | null>(null);
  const grund = useCallback((x: number, z: number) => hoeheAufFlaeche(feld, x, z), [feld]);
  useEffect(() => () => { spiegel.current?.dispose(); spiegel.current = null; }, [feld]);
  useSpielbild((_, dt) => {
    nass.current = setzeRegenmaterial(WETTER.aktuell, schutz, dt);
  }, -0.2);
  // Auch bei stehender Spielzeit kommen noch Dächer hinzu und die Muldenkarte baut zeilenweise weiter.
  useFrame(({ camera, gl, scene, clock }) => {
    if (!nass.current) {
      if (spiegel.current) { spiegel.current.dispose(); spiegel.current = null; }
      return;
    }
    const { x, z } = camera.position;
    schutz.aktualisiere(x, z, kronen);
    schutz.sammleMulden(feld, x, z);
    spiegel.current ??= bauePfuetzenprobe(PFUETZENPROBE, SPIEGELMATERIAL);
    spiegel.current.schritt(gl, scene, clock.elapsedTime, camera.position, grund);
  }, -0.1);
  return <Regenfall schutz={schutz} feld={feld} />;
}

/** Die Dachmaße sind je Region in derselben Reihenfolge wie ihre kartierten Gebäude. */
type LaenderDachmasse = readonly (NonNullable<Weltdaten['gebaeude'][number]['lod2']> | null)[];
// Kartendaten nur mit dem Schalter und nur für die gewählte Region anfordern.
const wildboeden=import.meta.glob('../../content/wildboden-*.json',{import:'default'});
const standorte=new Map<string,Promise<Wildboden>>();
function standortkarte(id:string) {
  let karte=standorte.get(id);
  if(!karte) {
    karte=wildboeden['../../content/wildboden-'+id+'.json']().then(d=>Wildboden.parse(d));
    standorte.set(id,karte);
  }
  return karte;
}

const LOD2_DATEN = import.meta.glob<LaenderDachmasse>('../../public/world/*-lod2.json', { eager: true, import: 'default' });

// Die Probe braucht die hohen Pflanzen auch ohne den übrigen Bergwiesen-Look.
const HOHE_WIESE = BERGWIESE_AN || (SCHLEICHEN_AN && ORTSPARAMETER.get('bergwiese') !== '0');
const Terrain = memo(function Terrain({ wild, hausbestand, kameradach, gras, zwischen, region, klause, welt, terrain, feld, kacheln, ziel, props, dichte, weite, rand, fenster, senke, strassen, strassenmaske, strassenwuchs, bewohnt, wiesenbereich, moor, lod2, becken, beckenLod0, beckenLive, beckenBewuchs, wehrwasser }: {
  wild?: Wald;
  hausbestand?: Hausbestand;
  kameradach?: Kameradach;
  gras?: Grasbestand;
  zwischen?: ReturnType<typeof baueZwischenland>;
  wehrwasser?: Wehrwasser;
  beckenLive?: boolean;
  beckenBewuchs?: Beckenstufe;
  becken?: Beckenstufe;
  beckenLod0?: ReadonlySet<Kachel>;
  strassenwuchs?: Strassenwuchsfeld;
  bewohnt: readonly [number, number][];
  region?: string;
  klause?: Klause;
  lod2?: LaenderDachmasse;
  welt: Weltdaten; terrain: TerrainErgebnis; feld: HoehenFeld;
  moor: boolean;
  strassen?: readonly Strassenkulisse[];
  strassenmaske?: QuerschnittGrasmaske;
  wiesenbereich?: Wiesenbereich;
  /** Gesunkener Pegel am Regentenort nach der Heilung (D241). */
  senke?: Pegelsenke | null;
  kacheln: Kachel[]; ziel: React.RefObject<THREE.Object3D | null>;
  props: PropInstanz[]; dichte: number;
  /** Sichtweitenfaktor (D247, `Qualitaet.weite`). */
  weite: number;
  /** Silhouettenlicht — Farbe und Stärke kommen aus der Stimmung. */
  rand: { farbe: string; staerke: number };
  /** Fensterglut 0…1 aus der Stimmung (D134). */
  fenster: number;
}) {
  /**
   * Wege, Gewässer und Gebäude setzen auf dem Gelände auf — sie brauchen dieselbe
   * Höhenfunktion, die den sichtbaren Boden zeichnet, und dazu die Auskunft, wie
   * weit dieser Boden in der Ferne unter ihnen wegfallen kann.
   *
   * Beides liefert `aufsatzboden()`. Das handgebaute `{...terrain, hoeheAn: …}`,
   * das hier stand, war korrekt — aber es war eine zweite Quelle neben der, die
   * die Werkzeuge benutzten, und genau daran ist die erste Messung gescheitert
   * (G-73).
   */
  const aufBoden = useMemo(() => aufsatzboden(feld), [feld]);
  const regenschutz = useMemo(() => REGENBILD_AN ? new Regenschutz() : undefined, [feld]);
  const kronen = useMemo(() => wild?.raster ?? (STREU_AN || BODEN_AN || (REGENBILD_AN && !istAus('baeume'))
    ? baumRaster(streuBaeume(TORFSTADEL_AN && moor ? props.filter(p => !istMoorgehoelz(p)) : props)) : null), [props, moor, wild]);
  const hofBaeume = useMemo(() => {
    const globalEz = typeof location !== 'undefined' && new URLSearchParams(location.search).get('ezbaum') === '1';
    const rahmen = MILBINGERLICHT_AN && !globalEz ? wiesenbereich?.rahmen : undefined;
    const milbinger = rahmen ? teileMilbingerBaeume(props, [rahmen.x, rahmen.y, rahmen.z, rahmen.w])
      : { rest: props, lokaleBaeume: [] };
    const hof = HOF_GRUEN_AN && !globalEz
      ? teileHofBaeume(milbinger.rest, HOF_UNIFORM.bereit.value ? [HOF_UNIFORM.mitte.value.x, HOF_UNIFORM.mitte.value.y] : null)
      : { rest: milbinger.rest, lokaleBaeume: [] };
    return { ...hof, milbingerBaeume: milbinger.lokaleBaeume };
  }, [props, wiesenbereich]);
  /* Wand, Holz, Fenster, Sockel, Gesims, Tür und Garten stecken als Vertexfarben
     in der Geometrie. D1700 blendet die Feinteile gesondert aus. */
  const abfluss = ORTSHAUS_AN && istMilbingerRegion(welt);
  const [hausMaterial, feinMaterial] = useMemo(() => {
    const haus = mitRegionslicht(baueHausMaterial(wiesenbereich, abfluss, moor));
    if (!DORF_STUFEN || !HAUS_PUFFER || moor) return [mitRegenfilm(haus,'haus'), undefined] as const;
    // Dieselben Texturen und Uniforms für Kalk, Nachtlicht und Wetter.
    // Nur Feinteile brauchen den zusätzlichen Deckungstest.
    const fein = haus.clone();
    fein.onBeforeCompile = haus.onBeforeCompile;
    fein.customProgramCacheKey = haus.customProgramCacheKey;
    const [von,bis] = dorfheute.tempo.feinteileM;
    blendeFerne(fein,von,bis);
    return [mitRegenfilm(haus,'haus'), mitRegenfilm(fein,'haus')] as const;
  }, [wiesenbereich, abfluss, moor]);
  useEffect(() => () => { feinMaterial?.dispose(); hausMaterial.dispose(); }, [hausMaterial,feinMaterial]);
  useEffect(() => { (hausMaterial.userData.glut as { value: number }).value = fenster; }, [hausMaterial, fenster]);
  const wasserProbe = useMemo<WasserReflexProbe | null>(() => {
    if (typeof location === 'undefined') return null;
    const parameter = new URLSearchParams(location.search), region = parameter.get('region');
    if (!WASSERREFLEX_AN || (region && region !== 'oental')) return null;
    return { karte: { value: null }, mitte: { value: new THREE.Vector3() }, bereit: { value: 0 } };
  }, []);
  const wasserMaterial = useMemo(() => baueWasserMaterial(false,
    typeof location !== 'undefined' && new URLSearchParams(location.search).get('wasser') === 'physikalisch',
    'band', wasserProbe, BAUWERKE.some(b => b.name === 'stauwehr')), [wasserProbe]);
  useWasserUmgebung(wasserMaterial);
  const fallMaterial = useMemo(() => baueWasserMaterial(true, false, 'band', null,
    BAUWERKE.some(b => b.name === 'stauwehr')), []);
  useWasserUmgebung(fallMaterial, fallMaterial.userData.spiegelEmpfang === true);
  const randbewuchs = useMemo(() => strassenwuchs && ((x: number, z: number) =>
    (strassenwuchs.probe(x, z)?.gras ?? 0) > 0), [strassenwuchs]);
  useEffect(() => {
    if (!region && WELTMATERIAL_VORLAUF_AN && WELTMOBILIAR_AN) meldeFertig('weltmobiliar');
  }, [region]);
  const talflur = region === 'oental' && ORTSPARAMETER.get('weltlook') !== '0'
    && ORTSPARAMETER.get('oentalnatur') !== '0';
  const grasfeld = useMemo<Strassenwuchsfeld | undefined>(() => {
    if (strassenwuchs || !talflur) return strassenwuchs;
    const pflege = strassenpflege(bewohnt);
    return { probe: () => undefined, aufgabeFuer: (_weg, x, z) => 1 - pflege(x, z) };
  }, [strassenwuchs, talflur, bewohnt]);
  const aufWeg = useMemo(() => {
    const ausgebaut = new Set(strassen?.flatMap(s => s.wege.map(w => w.osmWeg)));
    const feldweg = feld.feldwegrelief
      ? (w: Weltdaten['wege'][number]) => istLoserFeldweg(w, ausgebaut)
      : undefined;
    const weg = wegTest(welt, feld, undefined, undefined, randbewuchs, HANGWIESE_AN || moor || talflur, undefined, feldweg);
    // D1788: Auf dem Kiesbett unter dem Wehr wächst keine Wiese. Dieselbe Sperre gilt für Halme, Kraut und Rispen.
    const kies = WEHRZIEL_AN ? feld.staubecken?.plan.wehr?.ziel?.umgebung : undefined;
    // Am Südufer ist die Strassendecke ausgewaschen. Gesperrt bleibt dort nur der getretene Weg, daneben wächst Gras.
    if (kies) return Object.assign((x: number, z: number) => { const d = schlammabstand(kies, x, z); return (d < 3.4 ? d < kies.schlammweg.breit : weg(x, z)) || kiesanteil(kies, x, z) > .5; }, { zurWegkante: weg.zurWegkante, zumFeldrain: weg.zumFeldrain });
    return moor ? mitMoorhuettenboden(weg, welt, feld) : weg;
  }, [welt, feld, randbewuchs, moor, talflur, strassen]);
  const bodenSperre = useMemo(() => {
    const frei = pflanzensperre(aufWeg, feld.trittweg?.deckung);
    if (MILBINGERHOF_AN) return (x: number, z: number) => aufDecke(x, z) ? 1 : frei(x, z);
    return TORFSTADEL_AN && moor ? (x: number, z: number) => Math.max(frei(x, z), torfsperre(x, z)) : frei;
  }, [aufWeg, feld, moor]);
  const bodenfeld = useMemo(() => {
    if (!GRASFERN_AN || moor) return feld;
    const wiesenNutzung = (x: number, z: number) =>
      aufWeg(x, z) || bauplatzGesperrt(x, z, 'streu') || hofwuchs(x, z) || einfahrtwuchs(x, z)
      || (feld.hausplanum?.wandabstand(x, z) ?? Infinity) < 1 ? -1 : grasfeld?.aufgabeFuer(undefined, x, z) ?? 1;
    return { ...feld, wiesenNutzung, wiesenTal: talflur };
  }, [feld, moor, grasfeld, aufWeg, talflur]);
  const streuStandort = useMemo(() => {
    if ((!moor && !talflur) || !aufWeg.zurWegkante) return undefined;
    return wegstreuStandort(aufWeg.zurWegkante, feld.wasserTiefe, talflur ? wiesenbereich?.rahmen : undefined);
  }, [moor, talflur, aufWeg, feld, wiesenbereich]);
  const talwege = talflur && ORTSPARAMETER.get('erdwege') !== '0';
  const wegMaterial = useMemo(() => mitRegenfilm(baueWegMaterial(moor, talwege, !!feld.feldwegrelief,
    DORFHEUTE_AN && region === 'oental'), 'weg'), [moor, talwege, feld.feldwegrelief, region]);
  useEffect(() => () => wegMaterial.dispose(), [wegMaterial]);
  const wind = useMemo(() => baueWindMaterial({
    amplitude: 0.55, randFarbe: new THREE.Color(rand.farbe), randStaerke: rand.staerke,
  }), []);
  /**
   * Farn (D212): eigener Wind ohne Saum. Mit Normalen nach oben ist `1 - |N·V|` kein Rand, sondern
   * nur der Blickwinkel — auf dem dunklen Farn lag der Saum als grauer Schleier über der ganzen
   * Pflanze (Render 08.10.2026). Dafür Durchlass: Wedel leuchten im Gegenlicht.
   *
   * D229: Seit den Scan-Farnen texturiert — `farn-farbe.webp` ist Modulation (Mittel 0,5) mit Alpha,
   * der Farbton kommt als `color` aus der Palette (×2 hebt das Mittel 0,5 auf 1), keine Vertexfarben.
   */
  const farnWind = useMemo(() => baueWindMaterial({
    amplitude: 0.2, randFarbe: new THREE.Color(0, 0, 0), randStaerke: 0, durchlass: 0.35,
  }, scanBasis('farn', 'farn', true)), []);

  /**
   * Blender-Baeume (D155): derselbe Wind, aber glatt schattiert (die Blattmassen tragen Normalen),
   * Loecher im Laub (`COLOR_0.a` = Laubmaske) und Durchlass fuer das Gegenlicht — dasselbe Rezept
   * wie die Bauwerke, nur als Instanz. Der Saum bleibt schwach: Klumpen mit Loechern sind lauter Kanten.
   */
  // D364: Rinde je Art (Scan-Albedo, Normale, Rauheit, Moos) — Buche und Fichte darum immer zwei Materialien.
  // D367: `ueberblend` gibt die Mittelstufe im Band vor der Impostor-Grenze nach einem Raster ab.
  const wurzelsohle = useMemo(() => WURZELFEIN_AN ? baueWurzelsohle(feld, wild ? null : kronen) : undefined, [feld, wild, kronen]);
  useEffect(() => () => wurzelsohle?.karte.dispose(), [wurzelsohle]);
  const baumWerte = (triebkarte: THREE.Texture, rinde: RindenArt) => ({
    wurzelsohle,
    wildbirke: WILDWUCHS_AN && rinde === 'buche',
    amplitude: 0.55, randFarbe: new THREE.Color(rand.farbe), randStaerke: rand.staerke * 0.2,
    // Schaerfe 3 -> 10 (D160): Auf Blattmassen aus kleinen Kugeln ist `1 - |N·V|` fast ueberall hoch,
    // der Saum lag deshalb als heller Flaum ueber der ganzen Krone statt als Kante — gemessen am
    // Stauwehr 30 % der Bildhelligkeit (Median 0,100 -> 0,069 ohne Saum). Kreaturen und Figur behalten
    // ihre weichen 1,6: dort ist die Flaeche gross und die Silhouette wirklich ein Rand.
    randSchaerfe: 10,
    loecher: 0.42, loecherSkala: 9, durchlass: 0.45, rinde, triebkarte, ueberblend: BAUM_UEBERBLEND,
  });
  const baumBasis = () => new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: false, roughness: 0.95, metalness: 0, side: THREE.DoubleSide });
  // D283 (`?laub=2`): Buchen bekommen den Laub-, Fichten den Nadel-Büschelatlas — darum zwei Materialien.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const baumWind = useMemo(() => baueWindMaterial(baumWerte(waldtriebTextur('buche'), 'buche'), baumBasis()), [wurzelsohle]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const baumWindNadel = useMemo(() => baueWindMaterial(baumWerte(waldtriebTextur('fichte'), 'fichte'), baumBasis()), [wurzelsohle]);
  // Unterste Bildzeile im CC0-Büschelatlas: die vier echten Tannentriebe.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const baumWindTanne = useMemo(() => baueWindMaterial(baumWerte(waldtriebTextur('weisstanne'), 'fichte'), baumBasis()), [wurzelsohle]);
  useEffect(() => {
    wind.setzeRand(new THREE.Color(rand.farbe), rand.staerke);
    baumWind.setzeRand(new THREE.Color(rand.farbe), rand.staerke * 0.2);
    baumWindTanne.setzeRand(new THREE.Color(rand.farbe), rand.staerke * 0.2);
    baumWindNadel.setzeRand(new THREE.Color(rand.farbe), rand.staerke * 0.2);
  }, [wind, baumWind, baumWindNadel, baumWindTanne, rand]);
  // D943: Auch Streubäume, Sträucher und Farn geben im Kampf die Sicht frei; Schatten und Fernbilder bleiben.
  useMemo(() => {
    if (KAMPFSICHT_AN) for (const m of [wind, farnWind, baumWind, baumWindNadel, baumWindTanne]) mitKampfsicht(m.material);
    if (KAMERAFREI_AN) { mitKameralaub(wind.material, 'wind'); mitKameralaub(farnWind.material); }
    if (REGENBILD_AN) {
      for (const baum of [baumWind, baumWindNadel, baumWindTanne]) {
        mitRegenfilm(baum.material, 'baum');
        if (baum.tiefe) mitRegenfilm(baum.tiefe, 'baum');
      }
      mitRegenfilm(farnWind.material, 'blatt');
    }
  },
    [wind, farnWind, baumWind, baumWindNadel, baumWindTanne]);

  // Die Strömung braucht eine Uhr. Ein Uniform je Bild ist der billigste Weg — die
  // Alternative wäre, die Geometrie zu bewegen, und das wären 200.000 Vertices.
  /**
   * Klippen einmal je Welt suchen. Der Durchlauf tastet das Höhenfeld in 14-m-Schritten
   * ab — bei 4 km Kantenlänge rund 81.000 Prüfungen, einmalig beim Start.
   */
  const klippen = useMemo(() => {
    const alle = findeKlippen(feld, (x, z) => hoeheAufFlaeche(feld, x, z));
    return klause ? alle.filter(k => !klause.freihalten(k.position[0], k.position[2], k.breite*.43)) : alle;
  }, [feld, klause]);

  const uhr = useRef(0);
  useSpielbild(({ camera }, dt) => {
    wurzelsohle?.nachziehen(camera.position.x, camera.position.z);
    uhr.current += dt;
    for (const m of [wasserMaterial, fallMaterial]) {
      const z = m.userData.zeit as { value: number } | undefined;
      if (z) z.value += dt;
    }
    if (PHYSIK_AKTIV) WINDZEIT.value = uhr.current;
    wind.setzeZeit(uhr.current);
    farnWind.setzeZeit(uhr.current);
    BLUMEN_WIND?.setzeZeit(uhr.current);
    setzeHofStrauchZeit(uhr.current);
    baumWind.setzeZeit(uhr.current);
    baumWindNadel.setzeZeit(uhr.current);
    baumWindTanne.setzeZeit(uhr.current);
  });
  /** D747: Kraut nur dort, wo der Grasteppich die Hofbrache kennt. */
  const pflanzort = useMemo(() => (HOFKRAUT_AN || HOHE_WIESE) && grasfeld && dichte > 0 && !istAus('gras') ? {
    hoehe: aufBoden.hoeheAn, biom: feld.biom, aufgabe: (x: number, z: number) => grasfeld.aufgabeFuer(undefined, x, z),
    wandabstand: (x: number, z: number) => feld.hausplanum?.wandabstand(x, z) ?? Infinity,
    belegt: (x: number, z: number) => aufWeg(x, z) || feld.wasserTiefe(x, z) > .02
      || !!feld.wildbach?.hochgrasGesperrt(x, z) || !!feld.haussaum?.(x, z) || bauplatzGesperrt(x, z, 'streu')
      // D1834: Im Wirtshof wächst nur der kurze Hofwuchs, keine Bergwiese.
      || !!hofwuchs(x, z),
  } : null, [grasfeld, dichte, aufBoden, feld, aufWeg]);
  // Die Haustüren hält auch das Hofkraut frei, in jeder Region; der Dorfrasen steht nur im Œntal.
  const zugaenge = useMemo(() => DORFWIESE_AN || HOFKRAUT_AN || wiesenbereich?.tuersperre ? rasenzugaenge(wiesenbereich?.tuersperre) : undefined, [feld, wiesenbereich?.tuersperre]);
  const rasenort = useMemo(() => DORFWIESE_AN && zugaenge && pflanzort && aufWeg.zurWegkante ? {
    ...pflanzort, hoehe: (x:number,z:number) => hoeheAufFlaeche(feld,x,z), zugaenge,
    wegkante: aufWeg.zurWegkante, tritt: feld.trittweg?.deckung,
    sonderhof: (x:number,z:number) => !!hofwuchs(x,z) || !!einfahrtwuchs(x,z) || aufDecke(x,z)
      // Gehwege und befestigte Zufahrten liegen neben der Wegkante. Dort wächst nur, was in den Fugen steht.
      || !!strassenmaske?.enthaelt(x,z),
  } : undefined, [pflanzort, zugaenge, feld, aufWeg, strassenmaske]);
  // D1857: `aufWeg` lässt Gras in die Fugen aufgegebener Straßen. Ein Krauthorst ist bis 1,2 m breit und braucht Boden neben der Decke.
  const krautort = useMemo(() => HOFKRAUT_AN && pflanzort ? nebenDerDecke(pflanzort, bodenSperre) : null, [pflanzort, bodenSperre]);
  const wiesenort = HOHE_WIESE && !moor ? pflanzort : null;
  /**
   * Bänder einmal zerlegen, dann je Kachel bauen.
   *
   * Die Zerlegung kostet einen Durchlauf über 42.000 Wegteile und 9.000 Bachteile
   * und passiert genau einmal je Welt. Was danach je Kachel gebaut wird, ist ein
   * Bruchteil davon — und es fällt weg, sobald die Kachel außer Sicht gerät.
   */
  const satz = useMemo(() => {
    const zustand = strassen && new Map(strassen.flatMap(s => s.wege.map(w => [w.osmWeg, w] as const)));
    return zerlegeBaender(welt, feld, zustand, WELTLOOK_AN ? bewohnt : undefined, moor, talwege, hausbestand?.koerper);
  }, [welt, feld, strassen, bewohnt, moor, talwege, hausbestand]);
  const nachlauf = useMemo<Kachelnachlauf>(() => ({ bodenFertig: false, baenderFertig: false, pegelNeu: false }), [feld, satz]);
  const reflexMitte = useMemo(() => {
    if (!wasserProbe) return null;
    // Naechster wirklicher liegender Bachabschnitt zur registrierten Wehrmitte;
    // hoehe folgt dem real erzeugten Wasserspiegel, nicht dem Bauwerksursprung.
    let beste = 100 * 100, x = 0, z = 0, gefunden = false;
    for (const teile of satz.baeche.values()) for (const b of teile) {
      const dx = b.bx - b.ax, dz = b.bz - b.az, laengeQ = dx * dx + dz * dz;
      const t = laengeQ ? THREE.MathUtils.clamp(((1110 - b.ax) * dx + (871 - b.az) * dz) / laengeQ, 0, 1) : 0;
      const px = b.ax + t * dx, pz = b.az + t * dz;
      const abstandQ = (px - 1110) ** 2 + (pz - 871) ** 2;
      if (abstandQ < beste) { beste = abstandQ; x = px; z = pz; gefunden = true; }
    }
    return gefunden ? new THREE.Vector3(x, spiegelAufFlaeche(feld, x, z) + 0.06, z) : null;
  }, [feld, satz, wasserProbe]);

  return (
    <group>
      {wasserProbe && reflexMitte && <WasserSzeneProbe probe={wasserProbe} mitte={reflexMitte} ziel={ziel} />}
      {WEHR_RINDENVORLAUF_AN && <WehrMaterialvorlauf farn={farnWind.material} />}
      {WEHR_RINDENVORLAUF_AN && WEHR_WURZEL >= 0 &&
        <Suspense fallback={null}><WehrWurzelVorlauf /></Suspense>}
      {(ORTSVORLAUF_AN || WELTMATERIAL_VORLAUF_AN) && <HolztexturVorlauf props={props} ziel={ziel} />}
      {HOF_FICHTENVORLAUF_AN && <Suspense fallback={null}><HofFichtenVorlauf material={baumWindNadel.material} /></Suspense>}
      {WELTPROGRAMME_AN && <WeltProgrammVorlauf wind={wind.material} farnWind={farnWind.material} baumWind={baumWind.material}
        baumTiefe={baumWind.tiefe} baumWindNadel={baumWindNadel.material} baumTiefeNadel={baumWindNadel.tiefe} />}
      <LodTerrain zwischen={zwischen} abfluss={abfluss} moor={moor} feld={bodenfeld} kacheln={kacheln} ziel={ziel} nachlauf={nachlauf}
                  wiesenbereich={wiesenbereich} beckenLod0={beckenLod0} becken={becken} beckenMaterial={wasserMaterial} beckenLive={beckenLive} />
      {wild && <Wildwuchs wald={wild} uhr={uhr} baum={(c,stufe,schatten,duerr)=>{
        const id=c.art+':'+c.variante+':'+stufe+(duerr?':duerr':'');
        if(stufe==='fern') return <PropFernMesh key={id} art={c.art} variante={c.variante}
          instanzen={c.instanzen} zellCulling={false} />;
        const material=c.art==='laubbaum'?baumWind:c.variante>=5?baumWindTanne:baumWindNadel;
        return <PropChunkMesh key={id} chunk={c} stufe={stufe} duerr={duerr} ohneSchatten={!schatten}
          wind={wind.material} farnWind={farnWind.material} baumWind={material.material} baumTiefe={material.tiefe} />;
      }} />}
      {kronen?.brache && (BODEN_AN || STREU_AN) && <Brachenschicht ziel={ziel} baeume={kronen} feld={feld} />}
      {STREU_AN && kronen && <StreuSchicht hoeheAn={aufBoden.hoeheAn} biomAn={terrain.biomAn} ziel={ziel} baeume={kronen} standort={streuStandort} />}
      {BODEN_AN && kronen && <BodenSchicht gesperrt={bodenSperre} hoeheAn={aufBoden.hoeheAn} biomAn={terrain.biomAn} ziel={ziel} baeume={kronen} />}

      {krautort && <Suspense fallback={null}><Hofkraut ort={krautort} ziel={ziel} zugaenge={zugaenge} /></Suspense>}
      {DORFHEUTE_AN && region === 'oental' && strassenwuchs &&
        <Dorfrand feld={feld} satz={satz} wuchs={strassenwuchs} />}
      {DORFWIESE_AN && wiesenort && aufWeg.zurWegkante && <Suspense fallback={null}><Blocksaum ort={wiesenort} wegkante={aufWeg.zurWegkante} /></Suspense>}
      {wiesenort && <Bergwiese rasenort={rasenort} gras={gras} ort={wiesenort} ziel={ziel} />}
      {regenschutz && <Regenbild schutz={regenschutz} feld={feld} kronen={istAus('baeume') ? null : kronen} />}
      {hausbestand?.haeuser.map(haus => <hausbestand.Schicht key={haus.lage.b.spiel.name} haus={haus}
        feld={feld} regenschutz={regenschutz} kameradach={kameradach} fenster={fenster} />)}
      <LodBaender kronen={DACHFEIN_AN && !istAus('baeume') ? kronen : undefined} zugaenge={zugaenge} regenschutz={regenschutz} kameradach={kameradach} gras={gras} welt={welt} feld={feld} satz={satz} kacheln={kacheln} ziel={ziel} nachlauf={nachlauf} beckenLod0={beckenLod0}
                  boden={aufBoden} wehrwasser={wehrwasser}
                  wegMaterial={wegMaterial} wasserMaterial={wasserMaterial}
                  fallMaterial={fallMaterial} hausMaterial={hausMaterial} feinMaterial={feinMaterial} senke={senke ?? null} moor={moor} lod2={lod2} bewohnt={bewohnt}
                  strassenwuchs={strassenwuchs} />
      {strassen && <Strassenkulissen welt={welt} feld={feld} abschnitte={strassen} strassenwuchs={strassenwuchs} />}
      {region && WELTMOBILIAR_AN && <WeltStrassenmobiliar region={region} welt={welt} feld={feld} bewohnt={bewohnt} abschnitte={strassen} />}

      {(moor || feld.bachbett) && WELTLOOK_AN && strassenwuchs && !istAus('gras') && <Moorgrabensaum moor={moor} feld={feld} baeche={satz.baeche} ziel={ziel} wuchs={strassenwuchs} />}
      {(WELTLOOK_AN || feld.wehrbett) && !istAus('fels') && <Steinsaum props={props} feld={feld} baeche={satz.baeche} ziel={ziel} />}
      {(feld.bachbett || feld.wehrbett) && ORTSPARAMETER.get('uferholz') !== '0' && <Uferholz feld={feld} baeche={satz.baeche} />}
      {feld.wehrbett && !istAus('gras') && <Wehrsaum feld={feld} baeche={satz.baeche} />}
      {klause && <Felskammer lage={klause} feld={feld} />}
      {!istAus('fels') && klippen.length > 0 && (
        <Klippen klippen={klippen} ziel={ziel} material={wind.material} />)}

      {[{ props: hofBaeume.rest, hofBaum: false, milbingerBaum: false }, { props: hofBaeume.lokaleBaeume, hofBaum: true, milbingerBaum: false },
        { props: hofBaeume.milbingerBaeume, hofBaum: true, milbingerBaum: true }]
        .filter(g => g.props.length > 0).map(g => <Props key={g.milbingerBaum ? 'milbinger' : String(g.hofBaum)}
          props={g.props} hofBaum={g.hofBaum} milbingerBaum={g.milbingerBaum}
          wind={wind.material} farnWind={farnWind.material}
          baumWind={baumWind.material} baumTiefe={baumWind.tiefe} baumWindNadel={baumWindNadel.material}
          baumTiefeNadel={baumWindNadel.tiefe} baumWindTanne={baumWindTanne} weite={LOOK_FELS_AN ? Math.min(weite, LOOK_FELS_PROPWEITE) : weite} />)}
      <Streuschicht feld={beckenBewuchs?.feld ?? feld} beckenWechsel={beckenBewuchs} ziel={ziel} dichte={dichte} />
      {!istAus('teppich') && <Grasteppich welt={welt} feld={beckenBewuchs?.feld ?? feld}
        beckenWechsel={beckenBewuchs} ziel={ziel} dichte={dichte} weite={weite}
        strassenmaske={strassenmaske} wiesenbereich={wiesenbereich} moor={moor} strassenwuchs={grasfeld} talflur={talflur} aufWeg={aufWeg} randbewuchs={randbewuchs} kronen={kronen} />}
      {GEWAESSER_ECHT && <Spiegelung feld={feld} />}
    </group>
  );
});

function Strassenkulissen({ welt, feld, abschnitte, strassenwuchs }: {
  strassenwuchs?: Strassenwuchsfeld;
  welt: Weltdaten; feld: HoehenFeld; abschnitte: readonly Strassenkulisse[];
}) {
  const kulissen = useMemo(() => baueStrassenkulissen(welt, feld, abschnitte, strassenwuchs), [welt, feld, abschnitte, strassenwuchs]);
  useLayoutEffect(() => {
    const oberseiten = kulissen.flatMap(k => k.gruppe.children.flatMap(o =>
      o instanceof THREE.Mesh && o.name === 'Vermessener Straßenkörper' ? [o.geometry] : []));
    return trittflaeche(feld).anmelden(oberseiten, true, UNTERGRUND_AN ? () => 'stein' : undefined);
  }, [kulissen, feld]);
  useEffect(() => () => { for (const s of kulissen) s.entsorge(); }, [kulissen]);
  useFrame(({ camera }) => {
    const { x, z } = camera.position;
    for (const { gruppe, grenzen } of kulissen) {
      const dx = Math.max(0, grenzen.min.x - x, x - grenzen.max.x);
      const dz = Math.max(0, grenzen.min.z - z, z - grenzen.max.z);
      gruppe.visible = dx * dx + dz * dz < 240 * 240;
    }
  });
  return <>{kulissen.map(({ gruppe }) => <primitive key={gruppe.uuid} object={gruppe} />)}</>;
}

const Siedlungsreste = memo(function Siedlungsreste({ orte }: { orte: readonly Siedlungsrest[] }) {
  const netze = useMemo(() => baueRestkacheln(orte), [orte]);
  useEffect(() => () => netze.freigeben(), [netze]);
  useFrame(({ camera }) => {
    for (const { x, z, gruppe } of netze.kacheln) {
      const dx = Math.max(0, x - camera.position.x, camera.position.x - x - 160);
      const dz = Math.max(0, z - camera.position.z, camera.position.z - z - 160);
      gruppe.visible = dx * dx + dz * dz < MOBILIAR_SICHTWEITE ** 2;
    }
  });
  return <FesteNetze>{netze.kacheln.map(({ gruppe }) => <primitive key={gruppe.uuid} object={gruppe} />)}</FesteNetze>;
});

function Dorfrand({feld, satz, wuchs}: {feld: HoehenFeld; satz: Bandsatz; wuchs: Strassenwuchsfeld}) {
  const rand = useMemo(() => baueDorfrand(feld, satz, wuchs), [feld, satz, wuchs]);
  useEffect(() => () => rand.entsorge(), [rand]);
  useFrame(({camera}) => { rand.gruppe.visible = rand.sichtbar(camera.position.x, camera.position.z); });
  return <primitive object={rand.gruppe} />;
}

function WeltStrassenmobiliar({ region, welt, feld, bewohnt, abschnitte }: {
  region: string; welt: Weltdaten; feld: HoehenFeld; bewohnt: readonly [number, number][];
  abschnitte?: readonly Strassenkulisse[];
}) {
  const kacheln = useMemo(() => baueWeltStrassenmobiliar(region, welt, feld, bewohnt, abschnitte), [region, welt, feld, bewohnt, abschnitte]);
  const vorlauf = useMemo(() => WELTMATERIAL_VORLAUF_AN ? baueMobiliarVorlauf(kacheln) : null, [kacheln]);
  useEffect(() => () => vorlauf?.freigeben(), [vorlauf]);
  useEffect(() => () => { for (const kachel of kacheln) kachel.freigeben(); }, [kacheln]);
  useFrame(({ camera, gl }) => {
    if (vorlauf && gelaendeGeladen() && vorlauf.schritt(gl, camera)) meldeFertig('weltmobiliar');
    for (const { x, z, groesse, gruppe } of kacheln) {
      const dx = Math.max(0, x - camera.position.x, camera.position.x - x - groesse);
      const dz = Math.max(0, z - camera.position.z, camera.position.z - z - groesse);
      gruppe.visible = dx * dx + dz * dz < MOBILIAR_SICHTWEITE ** 2;
    }
  });
  return <FesteNetze>{vorlauf && <primitive object={vorlauf.gruppe} />}{kacheln.map(({ gruppe }) => <primitive key={gruppe.uuid} object={gruppe} />)}</FesteNetze>;
}

/**
 * Wege, Bäche, Wasserfälle, Häuser und Gärten je Kachel — dasselbe Verfahren wie
 * beim Gelände.
 *
 * Der Grund, warum das hier steht und nicht in einem `useMemo`: Ein Band muss auf
 * **derselben** LOD-Stufe gebaut werden wie die Kachel, auf der es liegt, und die
 * hängt an der Kameraentfernung. Ein einmal gebautes Band für die ganze Region
 * kann das nicht — es hing gemessen auf der gröbsten Stufe zu 26 % über einem
 * halben Meter in der Luft (G-70).
 *
 * Cache und Budget sind von `LodTerrain` übernommen, samt Begründung: Alle Kacheln
 * auf einmal neu zu bauen kostet einen sichtbaren Ruckler, fehlende werden im
 * nächsten Bild nachgezogen.
 */
function LodBaender({ kronen, zugaenge, regenschutz, kameradach, gras, welt, feld, satz, kacheln, ziel, boden,
                     wegMaterial, wasserMaterial, fallMaterial, hausMaterial, feinMaterial, senke, nachlauf, moor, lod2, bewohnt, strassenwuchs, beckenLod0, wehrwasser }: {
  kronen?: BaumRaster | null;
  zugaenge?: ReturnType<typeof rasenzugaenge>;
  regenschutz?: Regenschutz;
  kameradach?: Kameradach;
  gras?: Grasbestand;
  wehrwasser?: Wehrwasser;
  beckenLod0?: ReadonlySet<Kachel>;
  bewohnt: readonly [number, number][];
  strassenwuchs?: Strassenwuchsfeld;
  lod2?: LaenderDachmasse;
  senke: Pegelsenke | null;
  moor: boolean;
  welt: Weltdaten; feld: HoehenFeld; satz: Bandsatz; kacheln: Kachel[];
  ziel: React.RefObject<THREE.Object3D | null>;
  boden: ReturnType<typeof aufsatzboden>;
  wegMaterial: THREE.Material; wasserMaterial: THREE.Material;
  fallMaterial: THREE.Material; hausMaterial: THREE.Material; feinMaterial?: THREE.Material;
  nachlauf: Kachelnachlauf;
}) {
  const cache = useRef(new Map<string, THREE.BufferGeometry | null>());
  const letzte = useRef(new THREE.Vector3(NaN, NaN, NaN));
  const hausPuffer = useRef<Kachelpuffer>(new Map());
  const haussicht = BILDZEIT_AN || TEILSICHT_AN || (DORF_SICHT && !moor);
  const sichtgrenzen = haussicht || !!feinMaterial;
  /** D358: Efeukarten je Hauskachel; `stand` zählt Änderungen, die Schicht baut danach neu. */
  const dorfteile = useRef({ je: new Map<string, Dorfgruppe[]>(), stand: 0 }), hausstufen = useRef(new Map<string, () => void>());
  useEffect(() => { const m = hausstufen.current; return () => { for (const ab of m.values()) ab(); m.clear(); }; }, []);
  const fensterplaetze = useRef({ je: new Map<string, Fensterplatz[]>(), stand: 0 });
  const efeuKarten = useRef({ je: new Map<string, EfeuKarte[]>(), stand: 0 });
  // D1847. Die Wand in denselben Vorrat wie alle übrigen Häuser aufnehmen.
  useEffect(()=>{
    if (!WEHRZIEL_AN || !EFEUKARTEN_AN) return;
    const wand=wehrEfeu(feld);
    if (!wand) return;
    const quelle=efeuKarten.current, karten:Efeusatz=[];
    if (WILDWUCHS_AN) karten.waende=[wand];
    else wilderEfeu(wand,k=>karten.push(k));
    quelle.je.set('wehr',karten);
    quelle.stand++;
    return ()=>{ quelle.je.delete('wehr'); quelle.stand++; };
  },[feld]);
  const bandPuffer = useRef(new Map<string, { quellen: THREE.BufferGeometry[]; geometrien: THREE.BufferGeometry[] }>());
  const [teile, setTeile] = useState<{ weg: THREE.BufferGeometry[];
                                       wasser: THREE.BufferGeometry[];
                                       fall: THREE.BufferGeometry[];
                                       haus: THREE.BufferGeometry[] }>(
    { weg: [], wasser: [], fall: [], haus: [] });
  const angezeigt = useRef(teile);
  const wehrwasserAusgaben = useMemo(() => wehrwasser
    ? new WeakMap<object, {
      baender: ReadonlyMap<string, THREE.BufferGeometry | null>;
      faelle: ReadonlyMap<string, THREE.BufferGeometry | null>;
    }>() : undefined, [wehrwasser]);
  useEffect(() => {
    if (!KACHELNACHLAUF_AN) return;
    entsorgeErsetzteKacheln(Object.values(angezeigt.current).flat(), Object.values(teile).flat());
    angezeigt.current = teile;
  }, [teile]);

  /**
   * Häuser einer Kachel. Sie hängen nicht an der LOD-Stufe — ein Haus ist ein
   * Körper, kein Aufsatz — aber sie fallen mit der Entfernung weg, und genau
   * darum geht es: 214.000 Dreiecke lagen vorher in einem Mesh, das gezeichnet
   * wurde, sobald ein Zipfel der Region im Bild war.
   */
  const fassaden = useMemo(() => [...FASSADEN.values()].filter(f => f.region === 'oental'), []);
  const hausnutzung = useMemo(() => WESTVERFALL_AN
    ? [...REGIONEN.values()].find(r => r.bbox.every((wert, i) => wert === welt.bbox[i]))?.hausnutzung
    : undefined, [welt]);
  const hofHaeuser = useMemo(() => HOF_HAEUSER_AN
    ? bestimmeHofhaeuser(welt, boden, bestimmeHof(welt, boden)) : null, [welt, boden]);
  const hofbauRegion = useMemo(() => HOFBAU_AN
    ? [...REGIONEN.values()].find(r => r.bbox.every((wert, i) => wert === welt.bbox[i]))?.id : undefined, [welt]);
  const hofbauErsetzt = useMemo(() => hofbauRegion ? ersetzteGebaeude(hofbauRegion) : new Set<number>(), [hofbauRegion]);
  // D1410: Das Dorfwirtshaus kommt aus dem Altbau-Baukasten; der Generator liefert dafür nur das Aufmaß.
  const dorfwirt = useMemo(() => WIRTSHOF_AN && AKTIVE_REGION === 'oental' ? welt.gebaeude.findIndex(g => imPolygon([WIRTSHAUS.x, WIRTSHAUS.z],
    g.punkte.map(p => nachMetern(p, welt.bbox)))) : -1, [welt]);
  const gezeichnet = useCallback((x: number, z: number) => hoeheAufFlaeche(feld, x, z), [feld]);
  // D1430: Der Torfstadel ebenso; je Region gibt es höchstens eines von beiden.
  const stadel = useMemo(() => TORFSTADEL_AN && moor ? welt.gebaeude.findIndex(g => imPolygon([STADEL.x, STADEL.z],
    g.punkte.map(p => nachMetern(p, welt.bbox)))) : -1, [welt, moor]);
  const wirtshaus = Math.max(dorfwirt, stadel);
  const wirtshausmass = useMemo(() => {
    if (wirtshaus < 0) return null;
    const g = welt.gebaeude[wirtshaus];
    return nimmHausAuf(() => {
      const netz = baueGebaeude(welt, boden, [lod2 ? { ...g, lod2: lod2[wirtshaus] } : g], bewohnt, undefined, moor);
      if (regenschutz && !istAus('haeuser')) regenschutz.erfasse(netz, 'wirtshaus');
      return netz;
    });
  }, [wirtshaus, welt, boden, bewohnt, moor, lod2, regenschutz]);
  // D1420: Das Putzhaus an der Hofzufahrt; seine Dachform steht in `hofzufahrt.ts`.
  const putzhaus = useMemo(() => MILBINGERHOF_AN && AKTIVE_REGION === 'oental' ? welt.gebaeude.findIndex(g => imPolygon([PUTZHAUS.x, PUTZHAUS.z],
    g.punkte.map(p => nachMetern(p, welt.bbox)))) : -1, [welt]);
  const putzmass = useMemo(() => {
    if (putzhaus < 0) return null;
    const g = welt.gebaeude[putzhaus], o = nimmOeffnungen(() => baueGebaeude(welt, boden, [lod2 ? { ...g, lod2: lod2[putzhaus] } : g], bewohnt, undefined, moor));
    return o.tuer ? putzhausmass(o, o.tuer.unten) : null;
  }, [putzhaus, welt, boden, bewohnt, moor, lod2]);
  // D1635. Grundriss und Wege bleiben am Ort. Den Durchlass unter
  // dem Rolltor berücksichtigt auch das Kollisionsfeld.
  const muster = useMemo(() => {
    if (!DORFHEUTE_AN || AKTIVE_REGION !== 'oental' || istAus('haeuser')) return null;
    const i = dorfheute.muster.haus, g = welt.gebaeude[i];
    if (!g || g.art !== 'garage') return null;
    const vorher = AUFNAHME.laeuft;
    const aufmass: NonNullable<typeof AUFNAHME.laeuft> = { fenster: [] };
    AUFNAHME.laeuft = aufmass;
    try {
      const fern = baueGebaeude(welt, boden, [lod2 ? { ...g, lod2: lod2[i] } : g], bewohnt);
      const tor = aufmass.tuer;
      if (fern && tor && tor.breite === dorfheute.muster.torwand.torBreiteM && aufmass.fenster.length === 10) return { fern, tor };
      fern?.dispose();
      return null;
    } finally { AUFNAHME.laeuft = vorher; }
  }, [welt, boden, lod2, bewohnt]);
  useEffect(() => {
    if (!muster) return;
    const quelle = dorfteile.current;
    quelle.je.set('hofbirke', [hofbirke(gezeichnet)]);
    quelle.stand++;
    return () => { quelle.je.delete('hofbirke'); quelle.stand++; };
  }, [muster, gezeichnet]);
  const imGebaeude = useMemo(() => DORFHEUTE_AN ? hausTest(welt,boden) : undefined,[welt,boden]);
  const hausKachel = useMemo(() => (
    _feld: HoehenFeld, s: Bandsatz, k: Kachel, _lod: number,
  ) => {
    if (istAus('haeuser')) return null;
    const alle = s.gebaeude.get(`${k.ix}:${k.iz}`);
    // D363: Gebäude mit Hof-Baukasten-Modell baut das Spiel nicht selbst.
    const indizes = hofbauErsetzt.size || wirtshausmass || putzmass || muster ? alle?.filter(i => !(muster && i === dorfheute.muster.haus) && !hofbauErsetzt.has(i) && !(putzmass && i === putzhaus) && !(wirtshausmass && i === wirtshaus)) : alle;
    if (!indizes?.length) return null;
    // D290: LoD2-Silhouette je Gebäude (gleiche Reihenfolge wie `welt.gebaeude`; nur für die Region, zu der die Datei passt).
    const karten: Efeusatz = [];
    if (WILDWUCHS_AN) karten.waende = [];
    if (EFEUKARTEN_AN) setzeEfeuSammler(kk => { karten.push(kk); }, karten.waende);
    const fenster: Fensterplatz[] = [];
    if (HAUSAUSBAU_AN) setzeFenstersammler(f => { fenster.push(f); });
    const gruppen: Dorfgruppe[] | undefined = DORFHEUTE_AN ? [] : undefined;
    const tritte: number[] = [];
    const geb = baueGebaeude(welt, boden, indizes.map(i => {
      const g = welt.gebaeude[i];
      // D291: Fassaden-Steckbrief, dessen Punkt im Grundriss liegt.
      const fassade = fassaden.find(f => imPolygon(f.ort, g.punkte)) ?? null;
      const nutzung = hausnutzung?.find(n => imPolygon(n.ort, g.punkte));
      return lod2 || fassade || nutzung ? { ...g, lod2: lod2 ? lod2[i] : g.lod2, fassade, hausnutzung: nutzung } : g;
    }), bewohnt, hofHaeuser ?? (REFERENZHAUS_AN && HOF_UNIFORM.bereit.value ? {
      mitte: HOF_UNIFORM.mitte.value.toArray(),
      vorne: [-HOF_UNIFORM.achse.value.y, HOF_UNIFORM.achse.value.x],
    } : undefined), moor, undefined, gruppen && { gruppen, lichtAmDach: kronen ? (x,z) => kronenlicht(kronen,x,z) : undefined, blockputz: true, eingang: zugaenge?.eingang,
      streifen: zugaenge?.streifen, tritt: ([a,b,c,d]) => { tritte.push(...a,...b,...c,...a,...c,...d); },
      amWeg: (x,z) => !!imGebaeude?.(x,z) || (strassenwuchs?.probe(x,z,true)?.rand ?? Infinity) < .75 });
    if (gruppen) {
      dorfteile.current.je.set(`${k.ix}:${k.iz}`, gruppen);
      dorfteile.current.stand++;
    }
    // D1859: Auf Stufe und Podest steht die Figur, statt hindurchzugehen.
    hausstufen.current.get(`${k.ix}:${k.iz}`)?.();
    if (tritte.length) hausstufen.current.set(`${k.ix}:${k.iz}`, trittflaeche(_feld).anmelden([new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(tritte, 3))], true, UNTERGRUND_AN ? () => 'stein' : undefined));
    if (HAUSAUSBAU_AN) {
      setzeFenstersammler(null);
      fensterplaetze.current.je.set(`${k.ix}:${k.iz}`, fenster);
      fensterplaetze.current.stand++;
    }
    if (EFEUKARTEN_AN) {
      setzeEfeuSammler(null);
      const feld = `${k.ix}:${k.iz}`;
      if (karten.length || karten.waende?.length) {
        efeuKarten.current.je.set(feld, karten);
        efeuKarten.current.stand++;
      } else if (efeuKarten.current.je.delete(feld)) efeuKarten.current.stand++;
    }
    if (geb) geb.name = `Haus ${indizes.join(',')} (Kachel ${k.ix}:${k.iz})`;
    kameradach?.erfasse(geb, k.ix, k.iz);
    regenschutz?.erfasse(geb, `${k.ix}:${k.iz}`);
    return geb;
  }, [kronen, kameradach, regenschutz, zugaenge, welt, boden, bewohnt, imGebaeude, strassenwuchs, fassaden, hausnutzung, hofHaeuser, hofbauErsetzt, wirtshaus, wirtshausmass, putzhaus, putzmass, muster, moor, lod2]);

  /** Wasser mit gesunkenem Pegel (D241); der Zustand steht im Cache-Schlüssel. */
  const wasserKachel = useMemo(() => (
    f: HoehenFeld, s: Bandsatz, k: Kachel, lod: number,
  ) => {
    const g = baueWasserKachel(f, s, k, lod);
    return g && senke ? senkePegel(g, senke) : g;
  }, [senke]);
  const erdpfadeAmBoden = moor || !!satz.pfadsaum || WELTERDWEGE_AN;
  const wegKachel = useMemo(() => (f: HoehenFeld, s: Bandsatz, k: Kachel, lod: number) =>
    baueWegKachel(f, s, k, lod, erdpfadeAmBoden, strassenwuchs?.aufgabeFuer), [erdpfadeAmBoden, strassenwuchs]);
  const pegel = senke ? `:${senke.x}:${senke.z}` : '';
  // Pegel gewechselt (Heilung): sofort neu sammeln, nicht erst nach dem nächsten Schritt.
  useEffect(() => {
    letzte.current.set(NaN, NaN, NaN);
    if (nachlauf.baenderFertig) nachlauf.pegelNeu = true;
  }, [pegel, nachlauf]);

  const baue: BereiteKacheln = function* (auswahl, gestaffelt, anker, vorladen) {
    let budget = 12;
    const hausGruppen: Kachelsammlung = new Map();
    const sammeln = { weg: [] as THREE.BufferGeometry[],
                      wasser: [] as THREE.BufferGeometry[],
                      fall: [] as THREE.BufferGeometry[],
                      haus: [] as THREE.BufferGeometry[] };
    // D289: nächste Kacheln zuerst. In Rasterreihenfolge kamen die Kacheln am Spieler bei wenigen Bildern je Sekunde
    // als letzte an die Reihe (Budget 12 je Bild) — Häuser und Wege vor der Nase fehlten minutenlang, ferne standen.
    const arten = [
      ['weg', wegKachel], ['wasser', wasserKachel], ['fall', baueFallKachel],
      ['haus', hausKachel], ['garten', baueGartenKachel],
    ] as const;
    const ohneWasser = istAus('wasser'), ohneWege = istAus('wege');
    const wehrkacheln = wehrwasserAusgaben && !ohneWasser ? {
      baender: new Map<string, THREE.BufferGeometry | null>(),
      faelle: new Map<string, THREE.BufferGeometry | null>(),
    } : undefined;
    for (const { kachel: k, lod } of auswahl) {
      const id = `${k.ix}:${k.iz}`;
      for (const [art, bauen] of arten) {
        if (art === 'wasser' && ohneWasser) continue;
        if (art === 'weg' && ohneWege) continue;
        const wehrquelle = lod !== 0 ? undefined : art === 'wasser' ? wehrkacheln?.baender
          : art === 'fall' ? wehrkacheln?.faelle : undefined;
        const stufe = KACHELPUFFER_AN && art === 'haus' ? 0 : lod;
        const schluessel = `${art}:${id}:${stufe}${art === 'wasser' ? pegel : ''}`;
        let g = cache.current.get(schluessel);
        if (g === undefined) {
          // `null` heißt „hier liegt nichts" und wird genauso gemerkt wie eine
          // Geometrie — sonst probiert jede Neubewertung die leeren Kacheln erneut,
          // und das sind die meisten.
          if (gestaffelt || WELTLOOK_AN) {
            const hatQuelle = art === 'weg' ? satz.wege.has(id) || (erdpfadeAmBoden && satz.erdpfadeUeberhang?.has(id))
              : art === 'wasser' ? satz.baeche.has(id) || satz.teiche.has(id)
              : art === 'fall' ? satz.faelle.has(id)
              : art === 'haus' ? satz.gebaeude.has(id) : satz.gaerten.has(id);
            if (!hatQuelle) {
              wehrquelle?.set(id, null);
              continue;
            }
          }
          if (!gestaffelt && budget-- <= 0) continue;
          g = bauen(feld, satz, k, lod);
          if (art === 'garten' && lod === 0) regenschutz?.erfasseZaun(g, id);
          if (g && art === 'garten') g.name = `Garten (Kachel ${id})`;
          // Generator, Trennung und Indizierung können je eine Frist ausschöpfen.
          if (DORF_NACHLAUF && gestaffelt && g && art === 'haus') yield;
          if (g && art === 'haus' && (HAUSAUSBAU_AN || DORFHEUTE_AN) && HAUS_PUFFER) {
            const roh = g, { koerper, fein } = trenneFeinteile(roh);
            g = koerper;
            if (fein) {
              roh.dispose();
              if (DORF_NACHLAUF && gestaffelt) yield;
              g.userData.fein = HAUS_KOMPAKT_AN || WEHR_ZELLEN ? indexiereHausGeometrie(fein) : fein;
              if (feinMaterial) g.userData.fein.computeBoundingBox();
              if (DORF_NACHLAUF && gestaffelt) yield;
            }
          }
          // Vor dem Cache, auch für Gärten: mergeGeometries verlangt einheitliche Indizes.
          // Normalen sind bereits fertig; nur vollständig identische Eckattribute teilen Speicher.
          if (g && (HAUS_KOMPAKT_AN || WEHR_ZELLEN) && (art === 'haus' || art === 'garten')) {
            const roh=g;g=indexiereHausGeometrie(roh);if(g!==roh)roh.dispose();
          }
          cache.current.set(schluessel, g);
          if (gestaffelt && g) yield;
        }
        wehrquelle?.set(id, g);
        // Gärten teilen sich das Material mit den Häusern: beides Vertexfarbe,
        // beides undurchsichtig, beides derselbe Draw Call je Kachelgruppe.
        if (!g) continue;
        // Gartenhöhen wechseln mit dem Gelände-LOD. Feste Häuser behalten ihren
        // GPU-Puffer auch dann, wenn nur die Zaun- und Beetgeometrie ersetzt wird.
        if (HAUS_PUFFER && (art === 'haus' || art === 'garten')) {
          sammleKachel(hausGruppen, k, g, HOF_BILDFLUSS_AN || FELS_BILDTAKT_AN ? art : 'haus', (WEHR_ZELLEN || TEILSICHT_AN) ? 2 : 4);
          // D759: Ab 220 m ist eine Fasche schmaler als ein Bildpunkt.
          const fein = g.userData.fein as THREE.BufferGeometry | undefined;
          // Zwei Nachlaufstrecken plus 12 m Kameravorrat (Setzung). Erst
          // nach vollständiger Abblendung den Quellpuffer auslassen.
          if (fein && (feinMaterial
            ? fein.boundingBox!.distanceToPoint(anker) <= dorfheute.tempo.feinteileM[1] + 2*NEUAUFBAU_AB + 12
            : lod <= 1)) sammleKachel(hausGruppen, k, fein, FEINTEILE, 2);
        }
        else sammeln[art === 'garten' ? 'haus' : art].push(g);
      }
    }

    if (budget >= 0) { meldeFertig('baender'); nachlauf.baenderFertig = true; }

    const fassen = (gs: THREE.BufferGeometry[]) =>
      gs.length ? [mergeGeometries(gs, false)].filter(Boolean) as THREE.BufferGeometry[] : [];
    const hausNeu = !HAUS_PUFFER ? hausPuffer.current
      : gestaffelt ? yield* bereiteKachelpuffer(hausPuffer.current, hausGruppen, vorladen, HOF_BILDSPITZEN_AN || FELS_BILDTAKT_AN || DORF_NACHLAUF, sichtgrenzen)
      : aktualisiereKachelpuffer(hausPuffer.current, hausGruppen, sichtgrenzen);
    const haus = HAUS_PUFFER ? geometrienAusKachelpuffern(hausNeu) : sammeln.haus.length
      ? [verlangeKachelgeometrie(mergeGeometries(sammeln.haus, false), sammeln.haus, 'Haus und Garten')] : [];
    const baenderNeu = new Map<string, { quellen: THREE.BufferGeometry[]; geometrien: THREE.BufferGeometry[] }>();
    const neu = { weg: [] as THREE.BufferGeometry[], wasser: [] as THREE.BufferGeometry[],
                  fall: [] as THREE.BufferGeometry[], haus };
    for (const art of ['weg', 'wasser', 'fall'] as const) {
      const quellen = sammeln[art];
      const alt = bandPuffer.current.get(art);
      // Die Reihenfolge gehört zum Puffer: Transparente Bänder behalten die bisherige Dreieckfolge.
      const gleich = KACHELNACHLAUF_AN && alt && alt.quellen.length === quellen.length
        && quellen.every((g, i) => g === alt.quellen[i]);
      let geometrien: THREE.BufferGeometry[];
      if (gleich) geometrien = alt.geometrien;
      else if (gestaffelt && quellen.length) {
        const band = yield* fuegeKachelnGestaffelt(quellen);
        geometrien = band ? [band] : [];
      } else geometrien = fassen(quellen);
      neu[art] = geometrien;
      baenderNeu.set(art, { quellen, geometrien });
      if (gestaffelt && !gleich && geometrien.length) {
        yield;
        if (vorladen?.(geometrien[0])) yield;
      }
    }
    return () => {
      letzte.current.copy(anker);
      if (budget < 0) letzte.current.set(NaN, NaN, NaN);
      hausPuffer.current = hausNeu;
      bandPuffer.current = baenderNeu;
      if (wehrkacheln) wehrwasserAusgaben?.set(neu, wehrkacheln);
      if (KACHELNACHLAUF_AN) setTeile(neu);
      else setTeile(vorher => {
        entsorgeErsetzteKacheln(Object.values(vorher).flat(), Object.values(neu).flat());
        return neu;
      });
    };
  };
  useEffect(() => {
    if (!KACHELNACHLAUF_AN) return;
    nachlauf.baender = baue;
    return () => { if (nachlauf.baender === baue) nachlauf.baender = undefined; };
  }, [nachlauf, baue]);

  useEffect(() => () => meldeAufbau('baender', false), []);
  useFrame(() => {
    const p = ziel.current?.position;
    if (p) meldeAufbau('baender', !(letzte.current.distanceTo(p) < NEUAUFBAU_AB));
    if (p && ANKUNFTSBLENDE.zu) ANKUNFTSBLENDE.meldeTeil('baender', letzte.current.distanceTo(p) < NEUAUFBAU_AB);
    if (KACHELNACHLAUF_AN && nachlauf.bodenFertig && nachlauf.baenderFertig && nachlauf.baender) return;
    if (!p || letzte.current.distanceTo(p) < NEUAUFBAU_AB) return;
    fülleKachelbau(baue(kachelauswahl(kacheln, p, beckenLod0), false, p), Infinity)?.();
  });

  // Die unveränderten Quellkacheln teilen ihre Dreiecke mit dem zusammengefassten Zeichenpuffer.
  // Dadurch bleibt ihr räumlicher Index beim Nachladen benachbarter Wege erhalten.
  useLayoutEffect(() => {
    const wege = bandPuffer.current.get('weg')?.quellen;
    if (strassenstand) strassenstand.set(feld, wege);
    return trittflaeche(feld).anmelden(wege ?? []);
  }, [feld, teile]);
  useLayoutEffect(() => {
    const stand = wehrwasserAusgaben?.get(teile);
    wehrwasser?.zeige(stand?.baender, stand?.faelle);
  }, [teile, wehrwasser, wehrwasserAusgaben]);
  useLayoutEffect(() => () => wehrwasser?.zeige(undefined), [wehrwasser]);
  return <><FesteNetze>
    {teile.weg.map((g, i) => <mesh key={`w${i}`} geometry={g} material={wegMaterial} receiveShadow />)}
    {wasserMaterial.userData.bachlicht && teile.wasser.map((g, i) => <Bachfilter key={i} band={g} />)}
    {teile.wasser.map((g, i) => <mesh key={`b${i}`} geometry={g} material={wasserMaterial} />)}
    {teile.fall.map((g, i) => <mesh key={`f${i}`} geometry={g} material={fallMaterial} />)}
    {teile.haus.map((g, i) => {
      // Bei geänderter Kachelreihenfolge darf der Rohbau im Gegenlauf
      // ohne Teilsicht keinen Entfernungsfilter der Feinteile erben.
      const fein = g.userData.ohneSchatten ? feinMaterial : undefined;
      return <mesh ref={fein ? nutzeFeinbereiche : BILDZEIT_AN ? nutzeHausbereiche : haussicht ? nutzeKachelbereiche : undefined}
        key={fein ? `fein${i}` : `h${i}`} geometry={g} material={fein || hausMaterial}
        renderOrder={ZEICHENFOLGE.haus} castShadow={!g.userData.ohneSchatten} receiveShadow />;
    })}
    {DORFHEUTE_AN && HAUSFUSS_AN && <Hausfuss quelle={dorfteile} licht={mitRegionslicht} />}
    {DORFHEUTE_AN && <Dorfteile hausMaterial={hausMaterial} quelle={dorfteile} licht={mitRegionslicht} />}
    {HAUSAUSBAU_AN && <Hausnahschicht quelle={fensterplaetze} licht={mitRegionslicht} />}
    {EFEUKARTEN_AN && <EfeuKartenSchicht quelle={efeuKarten} />}
  </FesteNetze>
    {muster && <Musterhalle mass={muster} hoehe={gezeichnet} material={hausMaterial} />}
    {wirtshausmass && !istAus('haeuser') && <Suspense fallback={null}>{stadel < 0 ? <Wirtshof mass={wirtshausmass} hoehe={boden.hoeheAn} />
    : <Torfstadel gras={gras} mass={wirtshausmass} hoehe={gezeichnet} />}</Suspense>}
    {putzmass && !istAus('haeuser') && <Hofzufahrt mass={putzmass} hoehe={gezeichnet} />}</>;
}

/** D363: Höfe aus dem Hof-Baukasten (`content/hofbauten.json`) an ihren Grundrissen. */
function HofbauSchicht({ lagen }: { lagen: readonly HofbauLage[] }) {
  const uhr = useThree(s => s.clock);
  const gruppe = useRef<THREE.Group>(null);
  useEffect(() => {
    if (!gruppe.current) return;
    return ladeHofbauten(lagen, gruppe.current, () => uhr.elapsedTime);
  }, [lagen, uhr]);
  return <group ref={gruppe} />;
}

/** Eine Atlasgruppe behält ihren Instanzpuffer beim Nachziehen des Suchkreises.
 * Nur Wachstum über die reservierte Kapazität erfordert ein größeres Mesh. */
type KartenProps = {
  geometrie: THREE.BufferGeometry; material: THREE.MeshStandardMaterial; matrizen: readonly THREE.Matrix4[];
  schattentiefe?: THREE.MeshDepthMaterial;
};
function Wildkarten({ geometrie, material, matrizen, schattentiefe }: KartenProps) {
  const ref=useRef<THREE.InstancedMesh>(null);
  const stand=useMemo(()=>({
    netz:null as THREE.InstancedMesh|null, arbeit:null as ReturnType<typeof schreibeKarten>|null,
    fertig:[] as readonly THREE.Matrix4[], ziel:null as readonly THREE.Matrix4[]|null, platz:1,
  }),[geometrie,material]);
  const platz=Math.max(stand.platz,2**Math.ceil(Math.log2(Math.max(1,matrizen.length))));
  useLayoutEffect(()=>{
    const netz=ref.current!;
    if(netz===stand.netz) return;
    stand.netz=netz;
    stand.platz=platz;
    netz.count=0;
    netz.visible=false;
    // Nur Sortierpunkt. Die Karten haben kein Frustum-Culling und damit
    // keinen Anlass, beim Nachziehen alle Ecken einzeln zu vermessen.
    netz.boundingSphere=new THREE.Sphere(new THREE.Vector3(),Infinity);
    netz.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    netz.instanceMatrix.onUpload(()=>netz.instanceMatrix.clearUpdateRanges());
    stand.fertig=[];
    stand.arbeit=null;
    stand.ziel=null;
  },[stand,platz]);
  useFrame(()=>{
    if(!stand.arbeit) {
      if(stand.ziel===matrizen || !stand.netz) return;
      stand.ziel=matrizen;
      stand.arbeit=schreibeKarten(stand.netz,stand.fertig,matrizen);
    }
    const ende=wildbild.schritt(stand.arbeit,.25);
    if(ende) { stand.fertig=ende.value; stand.arbeit=null; }
  });
  return <instancedMesh ref={ref} args={[geometrie,material,platz]} receiveShadow
    castShadow={!!schattentiefe} customDepthMaterial={schattentiefe} frustumCulled={false} />;
}

const KartenGruppe=WILDWUCHS_AN ? Wildkarten : Bestandskarten;
function Bestandskarten({ geometrie, material, matrizen, schattentiefe }: KartenProps) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const bisher = useRef(1);
  const kapazitaet = Math.max(bisher.current, 2 ** Math.ceil(Math.log2(Math.max(1, matrizen.length))));
  useLayoutEffect(() => {
    const m = mesh.current;
    if (!m) return;
    bisher.current = kapazitaet;
    m.count = matrizen.length;
    // Three nutzt die Kugel auch bei abgeschaltetem Frustum-Culling zum Sortieren.
    m.boundingSphere = null;
    m.boundingBox = null;
    if (m.count === 0) return;
    const puffer = m.instanceMatrix;
    puffer.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < m.count; i++) m.setMatrixAt(i, matrizen[i]);
    puffer.clearUpdateRanges();
    puffer.addUpdateRange(0, m.count * 16);
    puffer.needsUpdate = true;
  }, [geometrie, material, matrizen, kapazitaet]);
  return <instancedMesh ref={mesh} args={[geometrie, material, kapazitaet]}
    receiveShadow castShadow={!!schattentiefe} customDepthMaterial={schattentiefe} frustumCulled={false} visible={matrizen.length > 0} />;
}

/** D361: Bodenstreu-Karten im Umkreis von 45 m; neu gelegt, wenn die Figur 15 m gewandert ist. */
const STREU_RADIUS = 45, STREU_NEU_AB = 15;
const WEHR_BODENPUFFER = WEHRUFER_AN && ORTSPARAMETER.get('wehrbodenpuffer') !== '0';
const BODENZELLEN_MERKEN = WELTKACHELN_AN || ORTS_BILDTAKT_AN;
let streuMaterial: THREE.MeshStandardMaterial | null = null;

// D636. Drei Bodenschichten teilen sich einen Texturtransfer pro Ladebild.
// Die erste sichtbare Pflanze kann erst nach etlichen Metern auftauchen.
const kartenLadebild = new WeakMap<THREE.WebGLRenderer, number>();

function KartenVorlauf({ material, geometrie, teil }: {
  material: THREE.MeshStandardMaterial; geometrie: THREE.BufferGeometry;
  teil: 'weltstreu' | 'bodenflach' | 'bodenbusch';
}) {
  const netz = useRef<THREE.InstancedMesh>(null);
  const kamera = useThree(s => s.camera);
  const offen = useMemo(() => new Set([material.map, material.normalMap]), [material]);
  const fertig = useRef(false);
  useFrame(({ gl }) => {
    if (fertig.current || !netz.current || kartenLadebild.get(gl) === SPIELPAUSE.bild) return;
    for (const karte of offen) {
      if (!karte || karte.userData.ladenFehlgeschlagen) { offen.delete(karte); continue; }
      if (!(karte.image instanceof HTMLImageElement) || !karte.image.naturalWidth) continue;
      gl.initTexture(karte);
      kartenLadebild.set(gl, SPIELPAUSE.bild);
      offen.delete(karte);
      return; // Farbatlas und Normalkarte auf getrennte Ladebilder verteilen.
    }
    netz.current.visible = offen.size === 0;
  });
  return <instancedMesh ref={netz} name={teil === 'weltstreu' ? 'Bodenstreu-Materialvorlauf' : teil + '-Materialvorlauf'}
    args={[geometrie, material, 1]} count={0} visible={false} frustumCulled={false} receiveShadow
    onAfterRender={(_gl, szene, blick) => {
      // Das Instanzprogramm des Hauptpasses einmal mit den echten Karten binden.
      if (blick !== kamera || szene.overrideMaterial || !netz.current) return;
      netz.current.visible = false;
      fertig.current = true;
      meldeFertig(teil);
    }} />;
}

function StreuSchicht({ hoeheAn, biomAn, ziel, baeume, standort }: {
  standort?: (x: number, z: number) => boolean;
  hoeheAn: (x: number, z: number) => number; biomAn: TerrainErgebnis['biomAn'];
  ziel: React.RefObject<THREE.Object3D | null>; baeume: BaumRaster;
}) {
  const fenster = useMemo(() => ({
    cache: BODENZELLEN_MERKEN ? {} as StreuCache : undefined,
    mitte: null as THREE.Vector2 | null,
    arbeit: null as ReturnType<typeof streuMatrizenSchritte> | null,
    geprueft: -Infinity,
  }), [baeume, biomAn, hoeheAn, standort]);
  const [matrizen, setMatrizen] = useState<THREE.Matrix4[][]>([[], [], [], []]);
  const geometrien = useMemo(() => [0, 1, 2, 3].map(kachelGeometrie), []);
  useEffect(() => () => geometrien.forEach(g => g.dispose()), [geometrien]);
  if (!streuMaterial) {
    streuMaterial = WILDWUCHS_AN ? wildstreuMaterial() : kartenMaterial('streu', 0.55, true);
    // D362: weicher Rand statt Ausstanzkante — mit MSAA wird die Deckung über die Abtastpunkte verteilt.
    streuMaterial.alphaToCoverage = true;
  }
  useFrame(() => {
    const p = ziel.current?.position, jetzt = performance.now();
    if (!p) return;
    if (!fenster.arbeit && jetzt - fenster.geprueft < 500) return;
    const abstand = fenster.mitte ? Math.hypot(p.x - fenster.mitte.x, p.z - fenster.mitte.y) : Infinity;
    if(baeume.brache) {
      if(!baeume.saatBereit) return;
      if(!fenster.arbeit) {
        fenster.geprueft=jetzt;
        if(abstand<STREU_NEU_AB) return;
        fenster.mitte=new THREE.Vector2(p.x,p.z);
        fenster.arbeit=streuMatrizenSchritte(p.x,p.z,STREU_RADIUS,hoeheAn,biomAn,baeume,fenster.cache,standort);
      }
      const ende=wildbild.schritt(fenster.arbeit,.28);
      if(ende) { fenster.arbeit=null; setMatrizen(ende.value); }
      return;
    }
    if (!fenster.mitte || abstand > 2 * STREU_RADIUS) {
      // Beim Einstieg und nach dem Versetzen muss der neue Boden sofort vollständig stehen.
      fenster.arbeit = null;
      fenster.geprueft = jetzt;
      fenster.mitte = new THREE.Vector2(p.x, p.z);
      setMatrizen(streuMatrizen(p.x, p.z, STREU_RADIUS, hoeheAn, biomAn, baeume, fenster.cache, standort));
      return;
    }
    if (!fenster.arbeit) {
      fenster.geprueft = jetzt;
      if (abstand < STREU_NEU_AB) return;
      fenster.mitte.set(p.x, p.z);
      fenster.arbeit = streuMatrizenSchritte(p.x, p.z, STREU_RADIUS, hoeheAn, biomAn, baeume, fenster.cache, standort);
    }
    // Der bisherige Ring bleibt sichtbar, bis alle vier Streuarten zusammen wechseln.
    do {
      const schritt = fenster.arbeit.next();
      if (schritt.done) {
        fenster.arbeit = null;
        setMatrizen(schritt.value);
        break;
      }
    } while (performance.now() - jetzt < 1.25);
  });
  return <>
    {WELTMATERIAL_VORLAUF_AN && <KartenVorlauf teil="weltstreu" material={streuMaterial} geometrie={geometrien[0]} />}
    {matrizen.map((liste, i) => (
      <KartenGruppe key={i} geometrie={geometrien[i]} material={streuMaterial!} matrizen={liste} />
    ))}
  </>;
}

/**
 * D366: Bodenpflanzen-Karten (Sauerklee, Waldmeister, Moos, Kräuter liegend; Brombeere, Jungwuchs stehend) im
 * Nahbereich. Gebaut bis `BODEN_NAH` + 8 m, neu gelegt nach 8 m Weg — die Ausblendung im Shader (ab 75 % von
 * `BODEN_NAH`) liegt damit immer innerhalb des gebauten Kreises.
 */
let bodenFlachMaterial: THREE.MeshStandardMaterial | null = null;
let bodenBuschMaterial: THREE.MeshStandardMaterial | null = null;

function BodenSchicht({ hoeheAn, biomAn, ziel, baeume, gesperrt }: {
  gesperrt: (x: number, z: number) => number;
  hoeheAn: (x: number, z: number) => number; biomAn: TerrainErgebnis['biomAn'];
  ziel: React.RefObject<THREE.Object3D | null>; baeume: BaumRaster;
}) {
  const zellcache = useMemo(() => BODENZELLEN_MERKEN || WEHR_BODENPUFFER ? new Map() as BodenpflanzenCache : undefined,
    [baeume, biomAn, hoeheAn, gesperrt]);
  const [matrizen, setMatrizen] = useState<BodenMatrizen>({ flach: [[], [], [], []], busch: [[], [], [], []] });
  const fenster = useMemo(() => ({mitte: new THREE.Vector2(Infinity, Infinity), zuletzt: -Infinity,
    aussaat: null as ReturnType<typeof pflanzenfeld>|null,
    vorrat: undefined as BodenVorrat | undefined, vorlauf: null as ReturnType<typeof bodenVorlauf> | null}), [zellcache]);
  const geometrien = useMemo(() => ({ flach: [0, 1, 2, 3].map(flachGeometrie), busch: [0, 1, 2, 3].map(buschGeometrie) }), []);
  useEffect(() => () => [...geometrien.flach, ...geometrien.busch].forEach(g => g.dispose()), [geometrien]);
  bodenFlachMaterial ??= bodenMaterial('bodenflach');
  bodenBuschMaterial ??= bodenMaterial('bodenbusch');
  if (WILDWUCHS_AN) mitKameralaub(bodenBuschMaterial);
  useFrame(() => {
    const p = ziel.current?.position, jetzt = performance.now();
    if (!p) return;
    if(baeume.brache) {
      if(!baeume.saatBereit) return;
      if(!fenster.aussaat) {
        if(jetzt-fenster.zuletzt<500) return;
        fenster.zuletzt=jetzt;
        if(Math.hypot(fenster.mitte.x-p.x,fenster.mitte.y-p.z)<8) return;
        fenster.mitte.set(p.x,p.z);
        fenster.aussaat=pflanzenfeld(p.x,p.z,BODEN_NAH+8,hoeheAn,biomAn,baeume,zellcache,gesperrt);
      }
      const ende=wildbild.schritt(fenster.aussaat,.25);
      if(ende) { fenster.aussaat=null; setMatrizen(ende.value); }
      return;
    }
    if (jetzt - fenster.zuletzt >= 500) {
      fenster.zuletzt = jetzt;
      if (Math.hypot(fenster.mitte.x - p.x, fenster.mitte.y - p.z) >= 8) {
        fenster.mitte.set(p.x, p.z);
        setMatrizen(ausVorrat(fenster.vorrat, p.x, p.z, BODEN_NAH + 8)
          ?? bodenMatrizen(p.x, p.z, BODEN_NAH + 8, hoeheAn, biomAn, baeume, zellcache, gesperrt));
        // Acht Meter bis zum Nachziehen plus vier Meter für das Prüfintervall.
        // Auch beim Versetzen wird der sichtbare Kreis stets vollständig erzeugt.
        if (WEHR_BODENPUFFER && zellcache) fenster.vorlauf = bodenVorlauf(p.x, p.z, BODEN_NAH + 20,
          hoeheAn, biomAn, baeume, zellcache, gesperrt);
        return;
      }
    }
    while (fenster.vorlauf && performance.now() - jetzt < .6) {
      const schritt = fenster.vorlauf.next();
      if (schritt.done) {
        fenster.vorrat = schritt.value;
        fenster.vorlauf = null;
      }
    }
  });
  const schicht = (art: 'flach' | 'busch', material: THREE.MeshStandardMaterial) => matrizen[art].map((liste, i) => (
    <KartenGruppe key={art + i} geometrie={geometrien[art][i]} material={material} matrizen={liste} />
  ));
  return <>
    {WELTMATERIAL_VORLAUF_AN && <>
      <KartenVorlauf teil="bodenflach" material={bodenFlachMaterial} geometrie={geometrien.flach[0]} />
      <KartenVorlauf teil="bodenbusch" material={bodenBuschMaterial} geometrie={geometrien.busch[0]} />
    </>}
    {schicht('flach', bodenFlachMaterial)}{schicht('busch', bodenBuschMaterial)}
  </>;
}

// Neue Straßenkacheln ändern die Trittfläche auch bei stillstehender Figur.
const strassenstand = WILDWUCHS_AN ? new WeakMap<HoehenFeld, THREE.BufferGeometry[]|undefined>() : null;

function Brachenschicht({ ziel, baeume, feld }: {
  ziel: React.RefObject<THREE.Object3D | null>; baeume: BaumRaster; feld: HoehenFeld;
}) {
  const feldstand = useMemo(() => ({
    lege: saumkarten(baeume), arbeit: null as ReturnType<ReturnType<typeof saumkarten>>|null,
    mitte: new THREE.Vector2(Infinity,Infinity), wege: undefined as THREE.BufferGeometry[]|undefined, zuletzt:-Infinity,
  }), [baeume]);
  const [lagen,setLagen] = useState<{laub:THREE.Matrix4[]; moos:THREE.Matrix4[]; keimling:THREE.Matrix4[]}>();
  const g = useMemo(() => [kachelGeometrie(0), flachGeometrie(FLACH.moos), saumGeometrie()], []);
  const keim = useMemo(saumMaterial,[]);
  useEffect(()=>()=>keim.dispose(),[keim]);
  useEffect(() => () => g.forEach(geo => geo.dispose()), [g]);
  useFrame(() => {
    const p = ziel.current?.position, jetzt = performance.now(), f = feldstand;
    if (!p || !baeume.saatBereit) return;
    if (!f.arbeit) {
      if (jetzt-f.zuletzt < 500) return;
      f.zuletzt = jetzt;
      const wege = strassenstand?.get(feld);
      if (wege === f.wege && Math.hypot(p.x-f.mitte.x,p.z-f.mitte.y)<8) return;
      f.mitte.set(p.x,p.z);
      f.wege = wege;
      f.arbeit = f.lege(p.x,p.z,BODEN_NAH+8);
    }
    const ende=wildbild.schritt(f.arbeit,.28);
    if(ende) {
      f.arbeit=null;
      if(f.wege===strassenstand?.get(feld)) setLagen(ende.value);
    }
  });
  // Die Schichten des Bestands teilen ihre geladenen Karten und Materialien.
  return lagen ? <>
    {STREU_AN && streuMaterial && <KartenGruppe material={streuMaterial} geometrie={g[0]} matrizen={lagen.laub} />}
    {BODEN_AN && bodenFlachMaterial && <KartenGruppe material={bodenFlachMaterial} geometrie={g[1]} matrizen={lagen.moos} />}
    {BODEN_AN && <KartenGruppe material={keim} geometrie={g[2]} matrizen={lagen.keimling} />}
  </> : null;
}

/**
 * D358: Efeukarten aller gebauten Hauskacheln als vier InstancedMesh (eine je Atlas-Kachel). Neu gebaut wird nur,
 * wenn eine Hauskachel Karten gemeldet hat — geprüft alle 0,5 s (nach Zeit, nicht nach Bildern: bei niedriger
 * Bildrate kam eine Bildzählung zu spät).
 */
function EfeuKartenSchicht({ quelle }: { quelle: React.RefObject<{ je: Map<string, EfeuKarte[]>; stand: number }> }) {
  const [matrizen, setMatrizen] = useState<THREE.Matrix4[][]>([[], [], [], []]);
  const gesehen = useRef(-1), zuletzt = useRef(0);
  const jeKachel = useMemo(() => new WeakMap<EfeuKarte[], THREE.Matrix4[][]>(), []);
  const triebe = useMemo(() => WILDWUCHS_AN ? {
    waehle:efeuvorrat(SAUM_MAX.efeu), arbeit:null as ReturnType<ReturnType<typeof efeuvorrat>>|null,
    mitte:new THREE.Vector2(Infinity,Infinity),
  } : null, []);
  const geometrien = useMemo(() => [0, 1, 2, 3].map(kachelGeometrie), []);
  useEffect(() => () => geometrien.forEach(g => g.dispose()), [geometrien]);
  useFrame(({camera}) => {
    const jetzt = performance.now(), p = camera.position;
    if(triebe?.arbeit) {
      const teil=wildbild.schritt(triebe.arbeit,.3);
      if(teil) { triebe.arbeit=null; setMatrizen(teil.value); }
      return;
    }
    if (jetzt - zuletzt.current < 500 || !quelle.current || (quelle.current.stand === gesehen.current &&
      (!triebe || Math.hypot(p.x-triebe.mitte.x,p.z-triebe.mitte.y)<12))) return;
    zuletzt.current = jetzt;
    gesehen.current = quelle.current.stand;
    if(triebe) {
      triebe.mitte.set(p.x,p.z);
      triebe.arbeit=triebe.waehle(quelle.current.je,p.x,p.z);
      return;
    }
    const atlas: THREE.Matrix4[][] = [[], [], [], []];
    for (const karten of quelle.current.je.values()) {
      let lagen = jeKachel.get(karten);
      if (!lagen) {
        lagen = kartenMatrizen(karten);
        jeKachel.set(karten, lagen);
      }
      for (let i = 0; i < atlas.length; i++) for (const lage of lagen[i]) atlas[i].push(lage);
    }
    setMatrizen(atlas);
  });
  const efeu = efeuKartenMaterial();
  if (WILDWUCHS_AN) mitKameralaub(efeu);
  return <>{matrizen.map((liste, i) => <KartenGruppe key={i} geometrie={geometrien[i]}
    material={efeu} schattentiefe={efeuKartenTiefe()} matrizen={liste} />)}</>;
}

/**
 * Verwaltet die Prop-Chunks.
 *
 * Der Kern: Von 16.663 Chunks sind je Standort rund 400 sichtbar. Früher war **jeder**
 * Chunk eine montierte Komponente mit eigenem `useFrame` — 16.663 Callbacks je Bild
 * plus ebenso viele Objekte, die three.js jedes Bild durchläuft. Das war der Grund,
 * warum die Bildrate auch mit allen Grafikschaltern auf Minimum nicht stieg: Die Last
 * lag in JavaScript, nicht auf der GPU.
 *
 * Jetzt hält eine einzige Schleife die Liste, und montiert werden nur die sichtbaren.
 * Neu bestimmt wird erst, wenn sich der Spieler PROP_NEUBEWERTUNG Meter bewegt hat.
 */
type FernGruppe = { art: PropArt; variante: number; instanzen: PropInstanz[]; zelle?: string; hofStrauch?: boolean; hofSchatten?: boolean };

const FINDLING_LOD_PROBE = ZIELORT?.id === 'stauwehr' && ORTSPARAMETER.get('findlinglod') === '1';
type FindlingVereinfacher = typeof import('meshoptimizer/simplifier').MeshoptSimplifier;
let findlingVereinfacher: FindlingVereinfacher | undefined;
const findlingNetze = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>();

function findlingMittel(quelle: THREE.BufferGeometry): THREE.BufferGeometry {
  const vorhanden = findlingNetze.get(quelle);
  if (vorhanden) return vorhanden;
  const index = quelle.getIndex();
  const position = quelle.getAttribute('position');
  const normal = quelle.getAttribute('normal'), uv = quelle.getAttribute('uv');
  if (!findlingVereinfacher || !index || !normal || !uv || !(position?.array instanceof Float32Array)) return quelle;
  // GLTF kann Position, Normalen und UV im selben Puffer liefern.
  const koordinaten = new Float32Array(position.count * 3);
  const attribute = new Float32Array(position.count * 5);
  for (let i = 0; i < position.count; i++) {
    koordinaten.set([position.getX(i), position.getY(i), position.getZ(i)], i * 3);
    attribute.set([normal.getX(i), normal.getY(i), normal.getZ(i), uv.getX(i), uv.getY(i)], i * 5);
  }
  const ziel = Math.max(3, Math.floor(index.count / 9) * 3);
  const [indizes] = findlingVereinfacher.simplifyWithAttributes(
    Uint32Array.from(index.array), koordinaten, 3, attribute, 5, [.5, .5, .5, 1, 1],
    null, ziel, .03,
  );
  const ergebnis = index.count === indizes.length ? quelle : quelle.clone().setIndex(new THREE.BufferAttribute(indizes, 1));
  findlingNetze.set(quelle, ergebnis);
  return ergebnis;
}

/** EZ-Test: Fernbaeume raeumlich gruppieren, damit Frustum-Culling sie nicht alle zeichnet. */
function zellteileFern(gruppen: FernGruppe[], baeume: boolean): FernGruppe[] {
  const ergebnis: FernGruppe[] = [];
  for (const gruppe of gruppen) {
    const gebuesch = WEHR_ZELLEN && gruppe.art === 'busch';
    if (!gebuesch && !(baeume && (gruppe.art === 'nadelbaum' || gruppe.art === 'laubbaum'))) { ergebnis.push(gruppe); continue; }
    const breite = gebuesch ? 192 : 256;
    const zellen = new Map<string, PropInstanz[]>();
    for (const instanz of gruppe.instanzen) {
      const id = `${Math.floor(instanz.position[0] / breite)}:${Math.floor(instanz.position[2] / breite)}`;
      const liste = zellen.get(id);
      if (liste) liste.push(instanz); else zellen.set(id, [instanz]);
    }
    for (const [zelle, instanzen] of zellen) ergebnis.push({ ...gruppe, zelle, instanzen });
  }
  return ergebnis;
}

/** Neue Kacheln am Fernanker verschieben sonst alle dahinter stehenden
 * Bäume. Der bisherige Satz bleibt bis zum gemeinsamen Wechsel gezeichnet. */
function* ordneFern(alt:FernGruppe[], neu:FernGruppe[]) {
  const id=(g:FernGruppe)=>g.art+':'+g.variante+':'+(g.zelle??'');
  const vorher=new Map(alt.map(g=>[id(g),g]));
  for(const g of neu) {
    if(g.art!=='laubbaum' && g.art!=='nadelbaum') continue;
    const a=vorher.get(id(g));
    if(a) {
      g.instanzen=yield* ordne(a.instanzen,g.instanzen);
      if(gleicheInstanzen(a.instanzen,g.instanzen)) g.instanzen=a.instanzen;
    }
  }
  return neu;
}

function Props({ props, hofBaum = false, milbingerBaum = false, wind, farnWind, baumWind, baumTiefe, baumWindNadel, baumTiefeNadel, baumWindTanne, weite }: { props: PropInstanz[]; hofBaum?: boolean; milbingerBaum?: boolean; wind: THREE.MeshStandardMaterial; farnWind: THREE.MeshStandardMaterial; baumWind: THREE.MeshStandardMaterial; baumTiefe?: THREE.MeshDepthMaterial; baumWindNadel: THREE.MeshStandardMaterial; baumTiefeNadel?: THREE.MeshDepthMaterial; baumWindTanne: ReturnType<typeof baueWindMaterial>; weite: number }) {
  const chunks = useMemo(() => chunkeProps(props), [props]);
  const [sichtbar, setSichtbar] = useState<{ c: PropChunk; stufe: PropStufe; id: string; ohneSchatten: boolean }[]>([]);
  const [fern, setFern] = useState<FernGruppe[]>([]);
  const wechsel = useRef<{arbeit:ReturnType<typeof ordneFern>; nah:()=>void}|null>(null);
  /** D367: Mittelstufen-Bäume im Übergabeband — stehen zusätzlich als Impostor (komplementäres Raster). */
  const [band, setBand] = useState<FernGruppe[]>([]);
  useEffect(() => { BAUM_UEBERBLEND.value.set(ATTRAPPE_AB * weite, UEBERBLEND_BAND); }, [weite]);
  // Messbarer Standard der EZ-Probe; ?ezcluster=0 erhaelt den A/B-Rueckweg.
  const ezZellen = typeof location !== 'undefined' && (new URLSearchParams(location.search).get('ezbaum') === '1' || (HOF_GRUEN_AN && hofBaum)) && new URLSearchParams(location.search).get('ezcluster') !== '0';
  const letzte = useRef(new THREE.Vector3(NaN, NaN, NaN));
  const letzteFern = useRef(new THREE.Vector3(NaN, NaN, NaN));
  /** Kacheln, die im vorigen Durchlauf Attrappen waren — siehe `waehleProps` (D164). */
  const vorigeAttrappen = useRef<ReadonlySet<string> | undefined>(undefined);
  const propAnkerSpar = ORTSPARAMETER.get('propankerspar') !== '0';
  const fernNachAnker = HOF_KACHELNACHLAUF_AN || propAnkerSpar;
  const propAnker = useRef<PropAnkerCache>({ fernschluesselBeiBedarf: fernNachAnker || FELS_BILDTAKT_AN });
  const findlingsbild = useRef<Findlingsbild | undefined>(undefined);
  useEffect(() => {
    if (!FINDLING_LOD_PROBE) return;
    let aktiv = true;
    void import('meshoptimizer/simplifier').then(async ({ MeshoptSimplifier }) => {
      await MeshoptSimplifier.ready;
      if (!aktiv || !MeshoptSimplifier.supported) return;
      findlingVereinfacher = MeshoptSimplifier;
      findlingsbild.current = { pixelProMeter: 0, mittel: new WeakMap() };
      letzte.current.set(NaN, NaN, NaN);
    }).catch(() => { /* Bestehende Findlingsnetze verwenden, wenn das WASM-Modul nicht lädt. */ });
    return () => { aktiv = false; };
  }, []);
  // Neue Sichtweite (D247): beide Listen sofort neu, statt auf die nächsten 8/60 m Lauf zu warten.
  useEffect(() => { wechsel.current=null; letzte.current.set(NaN, NaN, NaN); letzteFern.current.set(NaN, NaN, NaN); }, [weite]);

  useFrame(({ camera, size, viewport }) => {
    const p = camera.position;
    if (wechsel.current) {
      const ende=wildbild.schritt(wechsel.current.arbeit,.45);
      if(ende) {
        wechsel.current.nah();
        setFern(ende.value);
        wechsel.current=null;
      }
      return;
    }
    const steinBild = camera instanceof THREE.PerspectiveCamera
      ? findlingsbild.current : undefined;
    if (steinBild) {
      const mass = Math.round(size.height * viewport.dpr * camera.projectionMatrix.elements[5] / 2);
      if (mass > 0 && Number.isFinite(mass) && mass !== steinBild.pixelProMeter) {
        steinBild.pixelProMeter = mass;
        letzte.current.set(NaN, NaN, NaN);
      }
    }
    /**
     * `!(abstand < schwelle)` und **nicht** `abstand >= schwelle`.
     *
     * Beide Refs starten als `(NaN, NaN, NaN)`, damit der erste Durchlauf immer
     * baut. `NaN >= 8` ist aber `false`, `NaN < 8` ebenfalls — die beiden Formen
     * sind für NaN nicht gleichwertig. Mit `>=` blieb die Szene am 26.08.2026
     * still ohne jeden Prop stehen: kein Fehler, keine Ausnahme, nur 19 statt
     * 194 Draw Calls. Die alte Fassung schrieb `if (abstand < schwelle) return`
     * und war deshalb richtig, ohne dass es jemandem auffiel.
     */
    const { nah: nahNeu, fern: fernNeu } = propListenNeu(
      letzte.current.distanceTo(p), letzteFern.current.distanceTo(p));
    if (!nahNeu && !fernNeu) return;

    // Der Anker ist der Punkt, an dem das Bündel zuletzt gebaut wurde. Warum die
    // Zugehörigkeit daran hängt und nicht an der Kamera, steht in `propauswahl.ts`.
    if (fernNeu || Number.isNaN(letzteFern.current.x)) letzteFern.current.copy(p);
    const anker: [number, number] = [letzteFern.current.x, letzteFern.current.z];
    // `vorigeAttrappen` sind die Kacheln, die beim **letzten** Durchlauf Attrappen waren.
    // Sie zwingen die Kette über die Mittelstufe, statt vom Kegel aufs volle Modell zu
    // springen — gemessen 6 solcher Sprünge in 24 s Lauf (D164, `propauswahl.ts`).
    const auswahl = waehleProps(chunks, [p.x, p.z], anker, fernNeu,
      fernNachAnker ? undefined : vorigeAttrappen.current, weite,
      HOF_BILDRUHE_AN || FELS_BILDTAKT_AN || steinBild || propAnkerSpar ? propAnker.current : undefined, steinBild);
    const { buendel } = auswahl;
    const nah = WEHRZIEL_AN ? wehrBaumgruppen(auswahl.nah,p.x,p.z,STIMMUNGSORT.x,STIMMUNGSORT.z) : auswahl.nah;
    if (!fernNachAnker) vorigeAttrappen.current = auswahl.buendelKacheln;

    // Ein neuer Fernanker verschiebt auch die Grenze zwischen Chunk und Bündel.
    // Deshalb beide Listen gemeinsam ersetzen, selbst wenn die letzte 8-m-
    // Nahbewertung erst ein Bild zuvor lief; sonst steht ein Randchunk kurz doppelt.
    if (nahNeu || fernNeu) {
      letzte.current.copy(p);
      // Band: alle Bäume der Mittelstufe, die bis zur nächsten Neubewertung ins Band laufen können.
      const bandAb = ATTRAPPE_AB * weite - UEBERBLEND_BAND - PROP_NEUBEWERTUNG;
      const jeVariante = new Map<string, FernGruppe>();
      for (const { c, stufe } of nah) {
        if (stufe !== 'mittel' || (c.art !== 'laubbaum' && c.art !== 'nadelbaum')) continue;
        for (const q of c.instanzen) {
          if (Math.hypot(q.position[0] - p.x, q.position[2] - p.z) < bandAb) continue;
          const k = `${c.art}:${c.variante}`;
          let g = jeVariante.get(k);
          if (!g) jeVariante.set(k, g = { art: c.art, variante: c.variante, instanzen: [] });
          g.instanzen.push(q);
        }
      }
      const naechsteKacheln = nah.map(({ c, stufe }) => ({
        // Die Stufe gehört in den Schlüssel: Seit die Mittelstufe ihre Varianten
        // zusammenlegt (D100), tragen alle zusammengelegten Chunks `variante 0`,
        // und ohne die Stufe könnte ein Nahchunk derselben Kachel mit Variante 0
        // denselben Schlüssel bekommen.
        c, stufe, id: `${c.art}:${c.variante}:${stufe}:${c.mitte[0]}:${c.mitte[1]}${WEHRZIEL_AN && c.instanzen[0]?.wild ? ":wild" : ""}`,
        // D464 (`?lookfels=1`): Mittelstufe jenseits von 110 m wirft keinen Schatten — an der Zielbild-Felsmulde waren das
        // 0,58 Mio. Dreiecke im Schattenpass für Schatten hinter Mauern und Kronen. Hysterese über die 8-m-Neubewertung.
        ohneSchatten: LOOK_FELS_AN && stufe !== 'nah' && Math.hypot(c.mitte[0] - p.x, c.mitte[1] - p.z) > ATTRAPPE_AB,
      }));
      const uebernehmeNah = () => {
        setBand(alt => [...jeVariante.values()].map(neu => {
          const vorher = alt.find(g => g.art === neu.art && g.variante === neu.variante);
          return vorher && gleicheInstanzen(vorher.instanzen, neu.instanzen) ? vorher : neu;
        }));
        setSichtbar(naechsteKacheln);
      };
      if (WILDWUCHS_AN && fernNeu && fern.length) {
        const gruppen=buendleFernProps(buendel);
        wechsel.current={arbeit:ordneFern(fern,ezZellen || WEHR_ZELLEN ? zellteileFern(gruppen,ezZellen) : gruppen),nah:uebernehmeNah};
        return;
      }
      uebernehmeNah();
    }
    if (fernNeu) {
      const gruppen = buendleFernProps(buendel);
      if (!ezZellen && !WEHR_ZELLEN) setFern(gruppen);
      else setFern(alt => {
        const vorher = new Map(alt.map(g => [`${g.art}:${g.variante}:${g.zelle ?? ''}:${!!g.hofStrauch}:${!!g.hofSchatten}`, g]));
        return zellteileFern(gruppen,ezZellen).map(g => {
          const v = vorher.get(`${g.art}:${g.variante}:${g.zelle ?? ''}:${!!g.hofStrauch}:${!!g.hofSchatten}`);
          return v && gleicheInstanzen(v.instanzen, g.instanzen) ? v : g;
        });
      });
    }
  });

  // Nah-, Mittel- und Fernstufe teilen dieselben Bäume unter sich auf. Erst wenn
  // alle angeforderten Baumdateien bereit sind, darf der alte Bestand weichen.
  const bestand = useDeferredValue(useMemo(() => ({ sichtbar, fern, band }), [sichtbar, fern, band]));
  return (
    <FesteNetze trocken>
      <Suspense fallback={null}>
        {bestand.sichtbar.map(({ c, stufe, id, ohneSchatten }) => {
          if (WEHRZIEL_AN && stufe==='fern' && (c.art==='laubbaum' || c.art==='nadelbaum'))
            return <PropFernMesh key={id} art={c.art} variante={c.variante} instanzen={c.instanzen}
              zellCulling hofBaum={hofBaum} milbingerBaum={milbingerBaum}/>;
          const tanne = c.variante === 5 || c.variante === 6;
          const nadel = c.art === 'nadelbaum';
          const netz = <PropChunkMesh key={id} chunk={c} stufe={stufe} ohneSchatten={ohneSchatten}
            hofBaum={hofBaum} milbingerBaum={milbingerBaum} wind={wind} farnWind={farnWind}
            baumWind={nadel ? (tanne ? baumWindTanne.material : baumWindNadel) : baumWind}
            baumTiefe={nadel ? (tanne ? baumWindTanne.tiefe : baumTiefeNadel) : baumTiefe}
            findlingReduziert={c.art === 'findling' && stufe === 'mittel' && FINDLING_LOD_PROBE && !!findlingVereinfacher} />;
          // Beim ersten Aufbau gibt es noch keinen früheren Satz, den React halten kann.
          // Nur die ausstehende Bestandskachel mit ihrem eigenen Fernmodell überbrücken.
          if (WILDWUCHS_AN && (nadel || c.art === 'laubbaum')) return <Suspense key={id}
            fallback={<PropFernMesh art={c.art} variante={c.variante} instanzen={c.instanzen}
              zellCulling={false} hofBaum={hofBaum} milbingerBaum={milbingerBaum} />}>{netz}</Suspense>;
          return nadel || c.art === 'laubbaum' ? netz : <Suspense key={id} fallback={null}>{netz}</Suspense>;
        })}
        {bestand.fern.map(({ art, variante, instanzen, zelle, hofStrauch, hofSchatten }) => {
          const id = `${art}:${variante}:${zelle ?? ''}:${hofStrauch ? 'hof' : ''}:${hofSchatten ? 'schatten' : ''}`;
          const netz = <PropFernMesh key={id} art={art} variante={variante} hofBaum={hofBaum} milbingerBaum={milbingerBaum}
            hofStrauch={hofStrauch} hofSchatten={hofSchatten} instanzen={instanzen} zellCulling={zelle !== undefined} />;
          return art === 'nadelbaum' || art === 'laubbaum' ? netz : <Suspense key={id} fallback={null}>{netz}</Suspense>;
        })}
        {bestand.band.map(({ art, variante, instanzen }) =>
          <PropFernMesh key={`band:${art}:${variante}`} art={art} variante={variante} hofBaum={hofBaum}
            milbingerBaum={milbingerBaum} instanzen={instanzen} zellCulling={false} band />)}
      </Suspense>
    </FesteNetze>
  );
}

/** Ab so vielen Pflanzen im Bündel spart das Kürzen mehr, als die Prüfung kostet. */
const INSTANZSICHT_AB = 24;

/**
 * Alle Attrappen **einer Art** in einem einzigen Aufruf.
 *
 * ## Warum
 *
 * Am 26.08.2026 auf dem iPhone gemessen, gleicher Ort, gleicher Bau, nur die
 * Bäume unterschiedlich: 175 Draw Calls kosten **2 ms**, die 50.000 Dreiecke im
 * selben Bild kosten fast nichts — 11 µs je Aufruf gegen 40 ns je Dreieck, und
 * die 40 ns sind für einen Kachel-Renderer um Größenordnungen zu viel (G-111).
 * Der Engpass sind also die Aufrufe, und die kommen aus der Zerlegung in
 * 70-m-Kacheln: Bei 420 m Sichtweite für Bäume liegen rund 900 Attrappen-Chunks
 * in Reichweite, jeder ein eigenes `InstancedMesh`.
 *
 * Attrappen aller Chunks einer Art teilen sich **Geometrie und Material** — die
 * Trennung nach Kachel und Variante bringt dort nichts als Aufrufe. Gebündelt
 * sind es sechs statt neunhundert.
 *
 * ## Was es kostet
 *
 * Das Frustum-Culling je Kachel entfällt: Gezeichnet wird der ganze Ring, nicht
 * nur der Ausschnitt im Blickfeld. Gemessen über vier Standorte sind das 32.000
 * bis 89.000 Dreiecke statt rund einem Drittel davon — nach der Messung oben der
 * gute Tausch.
 *
 * Zweiter Preis: Beim Neubündeln müssen 3.000 bis 7.500 Matrizen geschrieben
 * werden. Deshalb hat die Attrappenstufe ihre **eigene** Neubewertungsschwelle
 * (`FERN_NEUBEWERTUNG`), deutlich gröber als die 8 m der Nahstufe: Ein Primitiv
 * jenseits von 110 m ändert sein Aussehen über 60 m Bewegung nicht.
 *
 * Die Kapazität wächst nur nach oben. Ein `args`-Wechsel baut das
 * `InstancedMesh` neu auf, und das ist genau der Fall, den `PropChunkMesh` im
 * Kommentar als teuer beschreibt.
 */
const PropFernMesh = memo(function PropFernMesh({ art, variante, instanzen, zellCulling, hofBaum = false, milbingerBaum = false, hofStrauch = false, hofSchatten = false, band = false }: { art: PropArt; variante: number; instanzen: PropInstanz[]; zellCulling: boolean; hofBaum?: boolean; milbingerBaum?: boolean; hofStrauch?: boolean; hofSchatten?: boolean; band?: boolean }) {
  // D367: Die Fernstufe der Blender-Bäume ist ein Impostor desselben Nahbaums (acht gebackene Ansichten, zwei
  // Dreiecke je Baum) statt der dezimierten Krone; ohne Registereintrag bleibt die Attrappe.
  const eigen = art === 'nadelbaum' ? 'fichte' : art === 'laubbaum' ? 'buche' : null;
  const blender = eigen ? blenderBaum(eigen, variante, 'fern') : null;
  const rahmen = blender?.impostor ?? null;
  const wild = !!instanzen[0]?.wild;
  const form = useMemo(() => !wild && (WELTVERFALL_AN || WEHRUFER_AN) && blender ? weltKronenform(blender.art, blender.hoehe, blender.variante) : undefined, [blender,wild]);
  const geo = useMemo(() => {
    if (hofStrauch) return hofStrauchGeometrie(variante, VARIANTEN.busch[variante]?.hoehe ?? 1.2);
    if (art === 'busch') return landschaftsStrauchGeometrie(variante, 'fern');
    if (!rahmen) return attrappeGeometrie(art, variante);
    return impostorGeometrie(rahmen, form);
  }, [art, rahmen, form, hofStrauch, variante]);
  useEffect(() => () => { if (rahmen) geo.dispose(); }, [geo, rahmen]);
  const impMaterial = useMemo(() => blender && rahmen ? mitRegenfilm(impostorMaterial(blender.datei, rahmen, BAUM_UEBERBLEND, form,
    WILDWUCHS_AN && blender.art === 'buche' && (blender.variante === 5 || blender.variante === 6), WILDWUCHS_AN && wild), 'laubkarte') : null, [blender, rahmen, form, wild]);
  const strauchMaterial = useMemo(() => art === 'busch' ? mitRegenfilm(hofStrauchMaterial(variante), 'laubkarte') : null, [art, variante]);
  const ref = useRef<THREE.InstancedMesh>(null);
  const [vorrat, setKapazitaet] = useState(() => Math.ceil(instanzen.length * 1.4) + 64);
  const kapazitaet=wild ? Math.max(vorrat,instanzen.length) : vorrat;
  const belegung = useRef<{ mesh: THREE.InstancedMesh; liste: PropInstanz[]; leichterStrauch: boolean } | null>(null);
  const setzeMesh = useCallback((mesh: THREE.InstancedMesh | null) => {
    if (blender && !wild) meldeEzGruppenwechsel();
    ref.current = mesh;
    if (mesh && !mesh.instanceColor) {
      mesh.count = 0;
      // Auch bei count=0 wählt three.js ein Shaderprogramm. Ein leeres Bündel
      // würde dabei die Variante ohne Instanzfarben erstmals kompilieren.
      if (HOF_BILDFLUSS_AN) mesh.visible = false;
    }
    if (mesh) { mesh.userData.hofGruen = hofBaum; mesh.userData.milbingerBaum = milbingerBaum; mesh.userData.hofStrauch = hofStrauch; mesh.userData.strauchVariante = variante; }
    if (mesh && blender && !wild && uebernimmtEzVariante(variante, hofBaum)) mesh.visible = false;
  }, [blender, hofBaum, milbingerBaum, hofStrauch, variante, wild]);

  const strauchsicht = BILDZEIT_AN && art === 'busch' && !latsche(variante) && !hofStrauch && !(HANGSICHT && zellCulling);
  const belegeFern = WILDWUCHS_AN || BILDZEIT_AN ? useLayoutEffect : useEffect;
  belegeFern(() => {
    if (instanzen.length > kapazitaet) {
      setKapazitaet(Math.ceil(instanzen.length * 1.4) + 64);
      return;
    }
    const m = ref.current;
    if (!m) return;
    const ezErsetzt = blender && !wild && uebernimmtEzVariante(variante, hofBaum);
    const anfang = !m.instanceColor;
    if (ezErsetzt) m.visible = false;
    const hilfe = new THREE.Object3D();
    const ton = new THREE.Color();
    const leichterStrauch = art === 'busch' && !hofStrauch;
    const alt = belegung.current;
    const vergleich = alt?.mesh === m && alt.leichterStrauch === leichterStrauch ? alt.liste : null;
    let hatAenderung = false;
    const eintragen = (p:PropInstanz,i:number) => {
      if (!wild && vergleich?.[i] === p) return;
      hatAenderung = true;
      hilfe.position.set(...p.position);
      hilfe.rotation.set(-(p.bodenwinkel?.[1] ?? 0), p.drehung, p.bodenwinkel?.[0] ?? 0, 'YXZ');
      setzePropMass(hilfe.scale, p, leichterStrauch);
      hilfe.updateMatrix();
      m.setMatrixAt(i, hilfe.matrix);
      const [r, g, b] = propTon(p.art, p.variante, p.drehung);
      m.setColorAt(i, ton.setRGB(r, g, b));
    };
    const teilbereiche = WILDWUCHS_AN && !!blender;
    if(teilbereiche) schreibePflanzen(m,instanzen,eintragen);
    else instanzen.forEach(eintragen);
    m.count = instanzen.length;
    belegung.current = { mesh: m, liste: instanzen, leichterStrauch };
    if (!teilbereiche && hatAenderung) {
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
    if (rahmen) {
      // D367: 1 = Instanz im Übergabeband (zeichnet nur das Gegenraster zur Mittelstufe)
      let a = geo.getAttribute('aUeberblend') as THREE.InstancedBufferAttribute | undefined;
      if (!a || a.count < kapazitaet) {
        a = new THREE.InstancedBufferAttribute(new Float32Array(kapazitaet).fill(band ? 1 : 0), 1);
        geo.setAttribute('aUeberblend', a);
      } else if (a.getX(0) !== Number(band)) {
        (a.array as Float32Array).fill(band ? 1 : 0);
        a.needsUpdate = true;
      }
    }
    if (zellCulling || hofStrauch) m.computeBoundingSphere();
    if (HANGSICHT && zellCulling && leichterStrauch) begrenzeStraeucher(m);
    if (HOF_BILDFLUSS_AN && anfang && m.count > 0 && !ezErsetzt) m.visible = true;
    // Ein Fernbaum hat nur zwei Dreiecke, dort lohnt das Umpacken nicht.
    if (!strauchsicht && INSTANZSICHT_AN && !blender && !(HANGSICHT && zellCulling) && m.count >= INSTANZSICHT_AB) return sichteInstanzen(m);
  }, [instanzen, kapazitaet, zellCulling, hofBaum, hofStrauch, rahmen, geo, band, art, wild, strauchsicht]);
  belegeFern(() => {
    if (strauchsicht && ref.current?.instanceColor) return sichteGehoelz(ref.current);
  }, [strauchsicht, kapazitaet, geo]);

  return (
    <instancedMesh
      ref={setzeMesh} args={[undefined, undefined, kapazitaet]} matrixAutoUpdate={false}
      name={blender ? `${wild ? "Wildwuchs" : "baum"}:${art}:${variante}:fern${band ? ':band' : ''}` : `prop:${art}:fern${hofStrauch ? `:hof:${variante}` : ''}`}
      geometry={geo} material={impMaterial ?? strauchMaterial ?? FERN_MATERIAL}
      receiveShadow={hofStrauch && hofSchatten}
      // Der Bündel umspannt den ganzen Sichtring; ein Frustum-Test daran wäre
      // immer wahr und damit verlorene Zeit.
      frustumCulled={zellCulling || hofStrauch}
    />
  );
});

/**
 * Lädt das Modell der Variante und normiert es auf die reale Zielhöhe.
 * useGLTF cached pro Pfad — 23 Dateien werden einmal geladen, egal wie viele Chunks.
 */
/**
 * Ein Material für alle Props, die kein Laub sind.
 *
 * Seit `npm run props:bau` tragen die Modelle ihre Farbe als Vertexattribut. Vorher
 * kam sie aus dem GLB-Material — und das war Kenneys Palette: Gras `#73eddd` Minze,
 * Rinde `#f2be9e` Pfirsich. Dieselben Modelle in der Ferne benutzten `PROP_FARBE`
 * (Grau, Oliv). Ein Findling wechselte beim Näherkommen die Farbe (G-76).
 */
/**
 * Basis der Scan-Props (D229/D230): Karte und Normale aus `public/material/<textur>-…`. Die Karte ist
 * Modulation (Mittel 0,5) — `color` ist der Palettenton der Art ×2. Mit `alpha` als Ausschnitt und
 * beidseitig (Blattkarten). `?detail=0` lässt die Karten weg — Palettenfläche (Vergleichsschalter).
 */
function scanBasis(textur: string, art: PropArt, alpha: boolean): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({
    color: new THREE.Color(PALETTE.attrappe[art as keyof typeof PALETTE.attrappe]).multiplyScalar(2), roughness: 1, metalness: 0,
    side: alpha ? THREE.DoubleSide : THREE.FrontSide, alphaTest: alpha ? 0.5 : 0, flatShading: false,
  });
  if (GELAENDEBILD_AN && art === 'findling') m.color.multiply(new THREE.Color(1.08, 1.02, .87));
  if (typeof location !== 'undefined' && new URLSearchParams(location.search).get('detail') === '0') {
    m.color.multiplyScalar(0.5);
    return m;
  }
  const lader = new THREE.TextureLoader();
  const karte = (datei: string) => {
    const t = lader.load(`/material/${datei}.webp`, undefined, undefined, () => { t.userData.ladenFehlgeschlagen = true; });
    t.colorSpace = THREE.NoColorSpace; t.anisotropy = 8; t.flipY = false;
    return t;
  };
  m.map = karte(`${textur}-farbe`);
  m.normalMap = karte(`${textur}-normal`);
  if (HOF_AN && ['fels-moos-1', 'fels-moos-2', 'farn'].includes(textur)) richteHofPropEin(m, textur);
  return m;
}

/** Ein Felsen am identischen Platz: existierender Scan oder TripoSR-Ergebnis (D250). */
function FelsVergleich({ art, position }: { art: 'scan' | 'ki'; position: [number, number, number] }) {
  const { scene } = useGLTF(art === 'ki' ? '/vergleich/triposr-fels-d250.glb' : '/props/findling_scan_e.glb');
  const material = useMemo(() => art === 'ki'
    ? new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 })
    : scanBasis('fels-moos-1', 'findling', false), [art]);
  useEffect(() => () => { material.map?.dispose(); material.normalMap?.dispose(); material.dispose(); }, [material]);
  const objekt = useMemo(() => {
    const kopie = scene.clone(true);
    kopie.traverse(o => {
      if (!(o instanceof THREE.Mesh)) return;
      o.geometry = o.geometry.clone();
      if (!o.geometry.getAttribute('normal')) o.geometry.computeVertexNormals();
      o.material = material; o.castShadow = true; o.receiveShadow = true;
    });
    const box = new THREE.Box3().setFromObject(kopie);
    const mitte = box.getCenter(new THREE.Vector3());
    const faktor = 1.7 / Math.max(0.001, box.max.y - box.min.y);
    kopie.scale.setScalar(faktor);
    kopie.position.set(-mitte.x * faktor, -box.min.y * faktor, -mitte.z * faktor);
    return kopie;
  }, [scene, material]);
  useEffect(() => () => { objekt.traverse(o => { if (o instanceof THREE.Mesh) o.geometry.dispose(); }); }, [objekt]);
  return <group position={position}><primitive object={objekt} /></group>;
}

/** Statische Scan-Props (Fels, Holz): ein Material je Textursatz, geteilt über alle Chunks. */
const SCAN_STATISCH = new Map<string, THREE.MeshStandardMaterial>();
function statischesScanMaterial(textur: string, art: PropArt): THREE.MeshStandardMaterial {
  let m = SCAN_STATISCH.get(textur);
  if (!m) { m = mitRegenfilm(scanBasis(textur, art, false), art === 'findling' ? 'fels' : 'holz'); SCAN_STATISCH.set(textur, m); }
  return m;
}

/** Scan-Karten der Holzvarianten im ersten Umkreis vor dem ersten Sichtkontakt
 * hochladen. Pro Ladebild höchstens eine fertige Karte, nur solange die Figur steht. */
function HolztexturVorlauf({ props, ziel }: { props: PropInstanz[]; ziel: React.RefObject<THREE.Object3D | null> }) {
  const stand = useMemo(() => ({ start: null as THREE.Vector3 | null, offen: new Set<THREE.Texture>(), frist: 0, fertig: false }), [props]);
  useFrame(({ gl }) => {
    const position = ziel.current?.position;
    if (stand.fertig || !position) return;
    if (!stand.start) {
      stand.start = position.clone();
      stand.frist = performance.now() + 8000;
      const varianten = new Set<number>();
      const rinden = new Set<RindenArt>();
      for (const p of props) {
        if ((p.position[0] - position.x) ** 2 + (p.position[2] - position.z) ** 2 > 160 ** 2) continue;
        if (p.art === 'totholz') varianten.add(p.variante);
        if (p.art === 'nadelbaum') rinden.add('fichte');
        if (p.art === 'laubbaum') rinden.add('buche');
      }
      for (const art of rinden) for (const karte of rindenLadekarten(art)) stand.offen.add(karte);
      for (const i of varianten) {
        const name = VARIANTEN.totholz[i]?.textur;
        if (!name) continue;
        const m = statischesScanMaterial(name, 'totholz');
        if (m.map) stand.offen.add(m.map);
        if (m.normalMap) stand.offen.add(m.normalMap);
      }
    }
    if (performance.now() >= stand.frist || Math.hypot(position.x - stand.start.x, position.z - stand.start.z) > 0.5) stand.offen.clear();
    for (const karte of stand.offen) {
      if (karte.userData.ladenFehlgeschlagen) { stand.offen.delete(karte); continue; }
      if (!(karte.image instanceof HTMLImageElement) || !karte.image.naturalWidth) continue;
      gl.initTexture(karte);
      stand.offen.delete(karte);
      break;
    }
    stand.fertig = stand.offen.size === 0;
    if (stand.fertig && WELTMATERIAL_VORLAUF_AN) meldeFertig('weltholz');
  });
  return null;
}

// D573. Das GLB ist bereits im Ladecache. Beim ersten Nahwechsel am Wehr
// fehlten noch die transformierte Geometrie und beide Karten der Einzelwurzel.
const WEHR_WURZEL = ORTSPARAMETER.get('scanvorlauf') === '0' ? -1
  : VARIANTEN.totholz.findIndex(v => v.textur === 'wurzel-einzel');

function WehrWurzelVorlauf() {
  const { normalisiert } = useNormiertesPropMesh('totholz', WEHR_WURZEL);
  useEffect(() => { normalisiert(); }, [normalisiert]);
  return null;
}

/** Die Wende am Stauwehr zeigt erstmals Farn und Ast-Scans direkt neben den Rindenmaterialien. */
function WehrMaterialvorlauf({ farn }: { farn: THREE.MeshStandardMaterial }) {
  const stand = useRef<{ offen: THREE.Texture[]; frist: number } | null>(null);
  useFrame(({ gl }) => {
    if (stand.current === null) {
      const offen = new Set([...rindenLadekarten('buche'), ...rindenLadekarten('fichte')]);
      if (ORTSPARAMETER.get('scanvorlauf') !== '0') {
        // Dieselben Texturobjekte wie beim Zeichnen der Props in allen Detailstufen.
        const materialien = [farn, statischesScanMaterial('ast', 'totholz')];
        const wurzel = VARIANTEN.totholz[WEHR_WURZEL]?.textur;
        if (wurzel) materialien.push(statischesScanMaterial(wurzel, 'totholz'));
        for (const material of materialien) {
          if (material.map) offen.add(material.map);
          if (material.normalMap) offen.add(material.normalMap);
        }
      }
      stand.current = { offen: [...offen], frist: performance.now() + 8000 };
    }
    const { offen, frist } = stand.current;
    if (offen.length && performance.now() < frist) {
      const i = offen.findIndex(karte => karte.userData.ladenFehlgeschlagen ||
        (karte.image instanceof HTMLImageElement && karte.image.naturalWidth > 0));
      if (i < 0) return;
      const [karte] = offen.splice(i, 1);
      if (!karte.userData.ladenFehlgeschlagen) gl.initTexture(karte);
    }
    if (!offen.length || performance.now() >= frist) meldeFertig('wehrrinde');
  });
  return null;
}

const PROP_MATERIAL = new THREE.MeshStandardMaterial({
  vertexColors: true, flatShading: true, roughness: 1, metalness: 0,
});
/** D1085: ein Material für alle Feldblumen. */
const BLUMEN_WIND = FELDBLUMEN_AN ? baueFeldblumenmaterial() : null;
const lichtrichtung = new THREE.Vector3();
const FERN_MATERIAL = new THREE.MeshStandardMaterial({
  vertexColors: true, flatShading: true, roughness: 1, metalness: 0,
});
// Jede geladene GLTF-Szene hat genau eine feste Knotenmatrix. Alle Chunks eines
// Scan-Props lesen dieselben Vertexdaten; nur ihre Instanzmatrizen unterscheiden sich.
const normalisierteProps = new WeakMap<THREE.Object3D, THREE.BufferGeometry>();
const naturProps = new WeakMap<THREE.Object3D, THREE.BufferGeometry>();
function useNormiertesPropMesh(art: PropArt, variante: number, stufe: PropStufe = 'nah', wild = false) {
  const liste = VARIANTEN[art];
  // Auch der prozedurale Fallback braucht einen unbedingten Lade-Hook.
  const eigen = art === 'nadelbaum' ? 'fichte' : art === 'laubbaum' ? 'buche' : null;
  // Blender-Baum (D155), wenn das Register einen hat — sonst der prozedurale (D40)
  // D367: Die Fernstufe ist ein Impostor ohne Netz; ein Chunk in Fernstufe zeigt die Mittelstufe.
  const blender = eigen ? blenderBaum(eigen, variante, stufe === 'fern' ? 'mittel' : stufe) : null;
  const pfad = propPfad(blender ? blender.datei : ((liste[variante] ?? liste[0])?.datei ?? VARIANTEN.farn[0].datei));
  const { scene } = useGLTF(pfad);
  const normalisiert = useMemo(() => {
    let geo: THREE.BufferGeometry | null = null;
    return () => {
      if (geo) return geo;
      if (eigen && !blender) return geo = baueBaum(eigen, variante, stufe === 'nah' ? 'voll' : 'mittel');
      const speicher = wild ? naturProps : normalisierteProps;
      const vorhanden = speicher.get(scene);
      if (vorhanden) return geo = vorhanden;
      // Der Blender-Ursprung kann am Kronenzentrum liegen. Beim Herausloesen
      // muss die Knotenmatrix mit: sonst versinkt etwa Fichte 0 um 10,25 m.
      scene.updateMatrixWorld(true);
      const mesh = scene.getObjectByProperty('isMesh', true) as THREE.Mesh | undefined;
      if (!mesh) return geo = propGeometrie(art);
      geo = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld);
      if (!wild && (WELTVERFALL_AN || WEHRUFER_AN) && eigen && blender) verdichteBaumkrone(geo, weltKronenform(eigen, blender.hoehe, blender.variante));
      // Scan-Props und Blender-Bäume bringen ihr Windgewicht als `_WIND` mit.
      const w = geo.getAttribute('_wind');
      if (w) geo.setAttribute('aWind', w);
      else if (eigen) windAusHoehe(geo, geo.boundingBox?.max.y ?? 20);
      if (WURZELFEIN_AN && eigen && blender) {
        if (!wild) passeBaumfussAn(geo, true);
        else geo.setAttribute('aWurzel', new THREE.BufferAttribute(new Float32Array(geo.getAttribute('position').count), 1));
      }
      speicher.set(scene, geo);
      // Die Höhe steht in VARIANTEN und ist bereits in die Datei eingerechnet.
      return geo;
    };
  }, [scene, art, eigen, blender, variante, stufe, wild]);
  return { normalisiert, blender: !!(eigen && blender) };
}

const LEER: ReadonlySet<string> = new Set();
const LEERES_PROP_NETZ = new THREE.BufferGeometry();

/** Die Wende am Hof bringt erstmals den Blender-Mittelbaum mit RGBA-Laubmaske
 * und Instanzfarbe in den Hauptpass. Keine Instanz zeichnet dabei Bildpunkte. */
function HofFichtenVorlauf({ material }: { material: THREE.MeshStandardMaterial }) {
  const { normalisiert } = useNormiertesPropMesh('nadelbaum', 2, 'mittel');
  const kamera = useThree(s => s.camera);
  const netz = useRef<THREE.InstancedMesh>(null);
  const fertig = useRef(false);
  useLayoutEffect(() => {
    netz.current?.setColorAt(0, new THREE.Color(1, 1, 1));
  }, [normalisiert, material]);
  useFrame(() => {
    if (!fertig.current && netz.current) netz.current.visible = gelaendeGeladen();
  });
  return <instancedMesh ref={netz} name="Hof-Fichte-Mittel-Vorlauf"
    args={[normalisiert(), material, 1]} count={0} visible={false} frustumCulled={false} receiveShadow
    onAfterRender={(_gl, szene, blick) => {
      if (blick !== kamera || szene.overrideMaterial || !netz.current) return;
      netz.current.visible = false;
      fertig.current = true;
      meldeFertig('hoffichte');
    }} />;
}

/**
 * D724. Jedes Programm, das beim Gehen zum ersten Mal ins Bild kam, hielt das Spiel 0,2 bis 0,5 s an. Beim Laden laufen
 * deshalb zwei Runden, solange die Szene aufgebaut wird:
 * 1. Bäume der Mittelstufe, Farn, Totholz und Kreaturen gibt es am Start oft noch nicht. Je Art geht eine
 *    millimetergroße Instanz durch denselben Zeichenweg, mitten im Bild und mit Schattenwurf.
 * 2. Was schon in der Szene steht, aber neben oder hinter der Kamera, wird einmal ohne Sichtprüfung gezeichnet.
 *    Ausgeblendete Instanznetze laufen dabei mit null Instanzen.
 */
const VORLAUF_ARTEN = [['laubbaum', 1], ['nadelbaum', 0], ['farn', 0], ['totholz', 0]] as const;
const VORLAUF_JE_BILD = 12, VORLAUF_RUHE_MS = 500, VORLAUF_FRIST_MS = 15000;
/**
 * D1067: Beim ersten Start nach einer neuen Fassung übersetzt der Treiber alles neu, dann reichten 15 s nicht und der Rest kam
 * als Ruckler unterwegs. Die Frist zählt deshalb ab dem letzten Fortschritt, insgesamt höchstens so lange.
 */
const VORLAUF_HOECHSTENS_MS = 120000;
/** D1806: Steht alles außer den Programmen, wartet das Ladebild mit `?programmwache=1` nur noch so lange. Der Rest kommt nebenher, die Wache blendet ihn bis dahin aus. */
const VORLAUF_NACHLAUF_MS = 10000;
/**
 * D733. Die Dateien der Bauwerke kamen oft erst nach dem Vorlauf an und standen dann beim ersten Blick 0,15 bis 0,4 s. Der
 * Vorlauf wartet deshalb, bis alle Teile im Umkreis des Starts stehen (längstens VORLAUF_FRIST_MS). `?bauvorlauf=0` = alt.
 */
const BAUVORLAUF_AN = WELTPROGRAMME_AN && !istAus('bauwerke') && BAUWERKE.length > 0 && ORTSPARAMETER.get('bauvorlauf') !== '0';
bauteile.erwartet = BAUVORLAUF_AN ? Infinity : 0;
function BauteilDa() {
  useEffect(() => { bauteile.da++; }, []);
  return null;
}
function WeltProgrammVorlauf({ wind, farnWind, baumWind, baumTiefe, baumWindNadel, baumTiefeNadel }: {
  wind: THREE.MeshStandardMaterial; farnWind: THREE.MeshStandardMaterial; baumWind: THREE.MeshStandardMaterial;
  baumTiefe?: THREE.MeshDepthMaterial; baumWindNadel: THREE.MeshStandardMaterial; baumTiefeNadel?: THREE.MeshDepthMaterial;
}) {
  const kamera = useThree(s => s.camera), szene = useThree(s => s.scene);
  const [chunks, setChunks] = useState<PropChunk[] | null>(null);
  const gruppe = useRef<THREE.Group>(null);
  const stand = useRef({ frist: 0, ende: 0, ruhig: false, fortschritt: 0, neu: 0, bilder: 0, fertig: false, gesehen: new Set<string>(), zurueck: [] as (() => void)[] });
  // Dasselbe Programm wie die Kreaturen: Windmaterial, Eckpunktfarben, keine Instanzen.
  const dreieck = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, .001, 0, 0, 0, .001, 0], 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(9).fill(1), 3));
    return g;
  }, []);
  useEffect(() => () => dreieck.dispose(), [dreieck]);
  // Nach allen Sichtbarkeitsregeln des Bildes und vor `Kontur` (Priorität 1); dahinter gilt wieder der alte Stand.
  useFrame(() => {
    const s = stand.current, jetzt = performance.now();
    if (s.fertig || !gelaendeGeladen()) return;
    if (!chunks) {
      const ort = kamera.getWorldDirection(new THREE.Vector3()).multiplyScalar(12).add(kamera.position);
      s.frist = jetzt + VORLAUF_FRIST_MS; s.ende = jetzt + VORLAUF_HOECHSTENS_MS; s.neu = jetzt;
      setChunks(VORLAUF_ARTEN.map(([art, variante]) => ({ art, variante, mitte: [ort.x, ort.z], radius: 1, sichtweite: 100,
        instanzen: [{ art, variante, position: ort.toArray(), drehung: 0, skalierung: .001 }] })));
      return;
    }
    let anzahl = 0;
    // Kommt die Himmelsspiegelung des Wassers später dazu, ist es ein neues Programm.
    const kennung = (m: THREE.Material) => m.uuid + ((m as THREE.MeshStandardMaterial).envMap ? 'u' : '-');
    const pruefe = (o: THREE.Object3D) => {
      if (anzahl >= VORLAUF_JE_BILD) return;
      const instanzen = o instanceof THREE.InstancedMesh;
      if (o instanceof THREE.Mesh && (o.visible || instanzen) && o.layers.test(kamera.layers)) {
        const a = (o.geometry as THREE.BufferGeometry).attributes;
        const art = [instanzen && !!o.instanceColor, instanzen, o.receiveShadow, o.castShadow, a.color?.itemSize, !!a.uv, !!a.uv1, !!a.tangent].join();
        const offen = ([] as THREE.Material[]).concat(o.material).filter(m => m && !s.gesehen.has(kennung(m) + art));
        if (offen.length) {
          for (const m of offen) s.gesehen.add(kennung(m) + art);
          const { visible, frustumCulled } = o, zahl = instanzen ? o.count : 0;
          if (!visible || frustumCulled) {
            anzahl++;
            o.frustumCulled = false; o.visible = true;
            if (instanzen && !visible) o.count = 0;
            s.zurueck.push(() => { o.frustumCulled = frustumCulled; o.visible = visible; if (instanzen) o.count = zahl; });
          }
        }
      }
      if (o.visible) for (const kind of o.children) pruefe(kind);
    };
    pruefe(szene);
    if (anzahl) s.neu = jetzt;
    const fortschritt = programmwache.fortschritt + bauteile.da;
    if ((PROGRAMMWACHE_AN || programmwache.bedienbar) && fortschritt !== s.fortschritt) { s.fortschritt = fortschritt; s.frist = Math.min(s.ende, jetzt + VORLAUF_FRIST_MS); }
    // Die Suspense-Grenze liefert die Netze erst, wenn alle Dateien da sind; vier Bilder decken Haupt- und Schattenpass.
    if (gruppe.current && gruppe.current.children.length > VORLAUF_ARTEN.length) s.bilder++;
    const baut = s.bilder < 4 || bauteile.da < bauteile.erwartet || tiervorlauf.offen > 0 || jetzt - s.neu < VORLAUF_RUHE_MS;
    if (PROGRAMMWACHE_AN && !baut && !s.ruhig) { s.ruhig = true; s.ende = Math.min(s.ende, jetzt + VORLAUF_NACHLAUF_MS); s.frist = Math.min(s.frist, s.ende); }
    if ((baut || programmwache.wartend > 0) && jetzt < s.frist) return;
    s.fertig = true;
    setChunks([]);
    meldeFertig('weltprogramme');
  }, .9);
  useFrame(() => { for (const f of stand.current.zurueck.splice(0)) f(); }, 1.1);
  if (!chunks?.length) return null;
  return <Suspense fallback={null}><group ref={gruppe} name="Welt-Programmvorlauf">
    {chunks.map(c => <PropChunkMesh key={c.art} chunk={c} stufe="mittel" wind={wind} farnWind={farnWind}
      baumWind={c.art === 'nadelbaum' ? baumWindNadel : baumWind} baumTiefe={c.art === 'nadelbaum' ? baumTiefeNadel : baumTiefe} />)}
    <mesh geometry={dreieck} material={wind} position={chunks[0].instanzen[0].position} castShadow receiveShadow />
  </group></Suspense>;
}

/** Das Fernbündel mischt Varianten. Die Meterhöhe folgt der jeweiligen Instanz. */
function setzePropMass(skala: THREE.Vector3, p: PropInstanz, leichterStrauch: boolean): void {
  if (leichterStrauch && p.variante >= STRAUCH_BEGINN) {
    const h = p.skalierung * strauchHoehe(p.variante);
    const breite = .92 + .16 * Math.abs(Math.sin(p.drehung * 7.1));
    skala.set(h * breite, h, h / breite);
    return;
  }
  const h = leichterStrauch ? p.skalierung * VARIANTEN.busch[p.variante].hoehe : p.skalierung;
  skala.setScalar(h);
  if (p.wild || !(WELTVERFALL_AN || WEHRUFER_AN)) return;
  if (p.art === 'laubbaum' || p.art === 'nadelbaum') {
    // Standortfester Habitus: breit ausladende Einzelbäume und schlanke Lichtsucher.
    const breite = .74 + .67 * Math.abs(Math.sin(p.position[0] * 1.61 + p.position[2] * 2.11));
    skala.set(h * breite, h, h * breite);
  } else if (leichterStrauch) {
    // Unterschiedliche Gestalt auch im artweise gebündelten Fernnetz.
    const typ = p.variante / Math.max(1, VARIANTEN.busch.length - 1);
    skala.set(h * (1.51 - .48 * typ), h, h * (.71 + .42 * typ));
  }
}

type PropChunkEigenschaften = {
  duerr?: boolean;
  chunk: PropChunk; stufe: PropStufe; ohneSchatten?: boolean; hofBaum?: boolean; milbingerBaum?: boolean; wind: THREE.MeshStandardMaterial;
  findlingReduziert?: boolean;
  farnWind: THREE.MeshStandardMaterial;
  baumWind: THREE.MeshStandardMaterial; baumTiefe?: THREE.MeshDepthMaterial;
};

// Ein neuer Sichtkreis ändert nur die Kacheln an seinem Rand.
const PropChunkMesh = memo(function PropChunkMesh(e: PropChunkEigenschaften) {
  return e.chunk.art === 'busch' ? <PropChunkDarstellung {...e} /> : <GeladenesPropChunkMesh {...e} />;
});

function GeladenesPropChunkMesh(e: PropChunkEigenschaften) {
  const modell = useNormiertesPropMesh(e.chunk.art, e.chunk.variante, e.stufe, e.chunk.instanzen[0]?.wild);
  return <PropChunkDarstellung {...e} {...modell} />;
}

function PropChunkDarstellung({ chunk, stufe, duerr, ohneSchatten = false, hofBaum = false, milbingerBaum = false, wind, farnWind, baumWind, baumTiefe,
  normalisiert, blender = false, findlingReduziert = false }: PropChunkEigenschaften & { normalisiert?: () => THREE.BufferGeometry; blender?: boolean }) {
  const fern = stufe === 'fern';
  const wild = !!chunk.instanzen[0]?.wild;
  const ezOriginal = HOF_BILDSPITZEN_AN && !wild && blender && uebernimmtEzVariante(chunk.variante, hofBaum) ? normalisiert : undefined;
  const hofStrauch = HOF_GRUEN_AN && chunk.art === 'busch' && chunk.variante < STRAUCH_BEGINN && istHofBusch(chunk.mitte, chunk.radius);
  const strauchBleibt = HOF_STRAUCH_WEIT && hofStrauch;
  const leichterStrauch = chunk.art === 'busch' && !(hofStrauch && (!fern || strauchBleibt));
  const strauchGeo = useMemo(() => leichterStrauch ? landschaftsStrauchGeometrie(chunk.variante, stufe) : hofStrauch
    ? hofStrauchGeometrie(chunk.variante, VARIANTEN.busch[chunk.variante]?.hoehe ?? 1.2) : null, [leichterStrauch, hofStrauch, chunk.variante, stufe]);
  const strauchMaterial = useMemo(() => chunk.art === 'busch' ? mitRegenfilm(hofStrauchMaterial(chunk.variante), 'laubkarte') : null, [chunk.art, chunk.variante]);
  const feldblume = BLUMEN_WIND && chunk.art === 'blume' ? BLUMEN_WIND.material : null;
  const attrappe = fern && !blender && !strauchGeo && !feldblume;
  const fernGeo = useMemo(() => attrappe ? attrappeGeometrie(chunk.art, chunk.variante) : null, [attrappe, chunk.art, chunk.variante]);
  const grundnetz = feldblume ? feldblumeGeometrie(chunk.variante, !fern) : strauchGeo ?? fernGeo ?? (ezOriginal ? LEERES_PROP_NETZ : normalisiert!());
  const netz = duerr ? duerrstaender(grundnetz) : wild && blender && chunk.art==='laubbaum' ? wildlaub(grundnetz,chunk.variante)
    : findlingReduziert ? findlingMittel(grundnetz) : grundnetz;
  // Nur was sich biegen kann, bekommt das Windmaterial. Findlinge und Totholz
  // schwingen nicht, und ein wackelnder Findling zerstört mehr Glaubwürdigkeit,
  // als bewegtes Laub aufbaut.
  const biegsam = chunk.art === 'nadelbaum' || chunk.art === 'laubbaum' || chunk.art === 'busch';
  /** D230: Scan-Props tragen ihren Textursatz in `VARIANTEN`. */
  const textur = VARIANTEN[chunk.art][chunk.variante]?.textur;
  const ref = useRef<THREE.InstancedMesh>(null);
  // Aufgeteilte Baumkacheln wechseln an der Stufengrenze einzelne Instanzen.
  // Solange die Reserve reicht, bleiben Original und zugeordnetes EZ-Paar dieselben Objekte.
  const bisher = useRef(0);
  const kapazitaet = propPufferKapazitaet(bisher.current, chunk.instanzen.length);
  const setzeMesh = useCallback((mesh: THREE.InstancedMesh | null) => {
    if (blender && !wild) meldeEzGruppenwechsel();
    ref.current = mesh;
    if (mesh && !mesh.instanceColor) {
      mesh.count = 0;
      if (HOF_BILDFLUSS_AN) mesh.visible = false;
    }
    if (mesh) {
      mesh.userData.hofGruen = hofBaum; mesh.userData.milbingerBaum = milbingerBaum; mesh.userData.hofStrauch = hofStrauch; mesh.userData.strauchVariante = chunk.variante;
      mesh.userData.ezOriginalGeometrie = ezOriginal;
    }
    if (mesh && blender && !wild && uebernimmtEzVariante(chunk.variante, hofBaum)) mesh.visible = false;
  }, [blender, ezOriginal, hofBaum, milbingerBaum, hofStrauch, chunk.variante, wild]);

  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    bisher.current = kapazitaet;
    const ezErsetzt = blender && !wild && uebernimmtEzVariante(chunk.variante, hofBaum);
    const anfang = !mesh.instanceColor;
    if (ezErsetzt) mesh.visible = false;
    const m = new THREE.Object3D();
    const ton = new THREE.Color();
    const eintragen = (p:PropInstanz,i:number) => {
      m.position.set(...p.position);
      m.rotation.set(-(p.bodenwinkel?.[1] ?? 0), p.drehung, p.bodenwinkel?.[0] ?? 0, 'YXZ');
      setzePropMass(m.scale, p, leichterStrauch);
      m.updateMatrix();
      mesh.setMatrixAt(i, m.matrix);
      // Farbe je Instanz (D79). `setRGB` ohne Farbraum schreibt direkt in den
      // Arbeitsraum — die Werte sind Faktoren um 1,0, keine Farben, und dürfen
      // deshalb nicht durch die sRGB-Umrechnung.
      const [r, g, b] = propTon(p.art, p.variante, p.drehung);
      mesh.setColorAt(i, ton.setRGB(r, g, b));
    };
    const teilbereiche = WILDWUCHS_AN && blender;
    if(teilbereiche) schreibePflanzen(mesh,chunk.instanzen,eintragen);
    else chunk.instanzen.forEach(eintragen);
    mesh.count = chunk.instanzen.length;
    if(!teilbereiche) for (const puffer of [mesh.instanceMatrix, mesh.instanceColor]) {
      if (!puffer || !mesh.count) continue;
      if (anfang) puffer.setUsage(THREE.DynamicDrawUsage);
      puffer.clearUpdateRanges();
      puffer.addUpdateRange(0, mesh.count * puffer.itemSize);
      puffer.needsUpdate = true;
    }
    if (!HOF_BILDSPITZEN_AN) mesh.computeBoundingSphere();
    if (HOF_BILDFLUSS_AN && anfang && mesh.count > 0 && !ezErsetzt) mesh.visible = true;
    if ((BILDZEIT_AN || WEHRZIEL_AN) && blender && !ezOriginal) return;
    if (blender && !ezOriginal && mesh.count > 0) return begrenzeBaumgruppe(mesh, BAUM_UEBERBLEND.value);
    // D736: Farn, Strauch und Totholz werfen keinen Schatten, ihr Puffer gehört der Kamera allein.
    if (INSTANZSICHT_AN && !blender && !mesh.castShadow && mesh.count >= INSTANZSICHT_AB) return sichteInstanzen(mesh);
  }, [chunk, hofBaum, leichterStrauch, kapazitaet, blender, ezOriginal, netz, wild]);

  // Instanzwechsel im selben Puffer lassen beide Zeichenlisten bestehen.
  useLayoutEffect(() => {
    if ((BILDZEIT_AN || WEHRZIEL_AN) && blender && !ezOriginal && ref.current?.instanceColor)
      return sichteGehoelz(ref.current, BAUM_UEBERBLEND.value);
  }, [blender, ezOriginal, kapazitaet, netz, ohneSchatten, baumWind, baumTiefe, fern]);

  // Der Umriss ändert sich beim Wechsel auf die Attrappe; ohne Neuberechnung
  // schneidet das Frustum-Culling falsch.
  useEffect(() => {
    if (!HOF_BILDSPITZEN_AN) ref.current?.computeBoundingSphere();
  }, [fern]);
  useEffect(() => {
    if (HOF_BILDSPITZEN_AN && !ezOriginal) ref.current?.computeBoundingSphere();
  }, [chunk, ezOriginal, netz]);

  // Kein useFrame mehr in dieser Komponente. Sichtbarkeit und Attrappen-Entscheidung
  // trifft die Verwaltung — bei 16.663 Chunks wären 16.663 Callbacks je Bild der
  // teuerste Posten der ganzen Szene, unabhängig von jeder Grafikeinstellung.
  //
  // Wichtig: Geometrie und Material laufen als Attribute, nicht über `args`. Eine
  // Änderung an `args` lässt R3F das InstancedMesh neu bauen — die Instanzmatrizen
  // wären weg und der Chunk stünde beim Attrappenwechsel als Klumpen im Nullpunkt.
  const grossesTeil = chunk.art === 'nadelbaum' || chunk.art === 'laubbaum' || chunk.art === 'findling';

  return (
    <instancedMesh
      ref={setzeMesh} args={[undefined, undefined, kapazitaet]} matrixAutoUpdate={false}
      name={blender ? `${wild ? "Wildwuchs" : "baum"}:${chunk.art}:${chunk.variante}:${stufe}` : `prop:${chunk.art}:${stufe}`}
      geometry={netz}
      material={blender ? baumWind : feldblume ? feldblume : strauchMaterial ? strauchMaterial : fern ? FERN_MATERIAL : chunk.art === 'farn' ? farnWind
        : textur ? statischesScanMaterial(textur, chunk.art)
        : (biegsam ? wind : PROP_MATERIAL)}
      customDepthMaterial={blender && !fern ? baumTiefe : undefined}
      castShadow={grossesTeil && !fern && !ohneSchatten} receiveShadow={(!fern || strauchBleibt) && (grossesTeil || (chunk.art === 'busch' && chunk.variante >= STRAUCH_BEGINN) || (HOF_AN && HOF_UNIFORM.bereit.value > 0 && Math.hypot(chunk.mitte[0] - HOF_UNIFORM.mitte.value.x, chunk.mitte[1] - HOF_UNIFORM.mitte.value.y) < 60))}
    />
  );
}

/**
 * Kreaturen in der Welt.
 *
 * Gezeichnet wird nur der Nahbereich: Von rund tausend Vorkommen in der Region sind
 * je Standort ein paar Dutzend in Reichweite. Die Auswahl läuft — wie bei den Props —
 * in **einer** Schleife und wird erst nach einigen Metern Bewegung neu bestimmt.
 *
 * Die Begegnung dagegen wird jedes Bild geprüft: Sie hängt an wenigen Objekten, und
 * eine verzögerte Prüfung hieße, durch eine Kreatur hindurchzulaufen.
 */
const KREATUR_SICHT = 140;
const KREATUR_NEUBEWERTUNG = 12;
/** Ab diesem Abstand beginnt der Kampf. Etwa zwei Schritte — nah genug, dass es
 *  gewollt wirkt, weit genug, dass man nicht in der Kreatur steht. */
export const BEGEGNUNG_AB = 4.5;

/**
 * Was die Witterungsanzeige braucht.
 *
 * Der Anlass ist eine Messung, kein Gefühl: Im Schnitt stehen 3,7 Kreaturen in
 * Sichtweite und die nächste ist 62 m weg. Eine 0,9 m hohe Silhouette ist auf 62 m
 * bei 55° Sichtfeld aber nur **zwölf Pixel** hoch — im Dämmerlicht und im Nebel
 * findet die niemand durch Hinsehen. Das Problem ist nicht die Dichte, sondern die
 * Auflösung des menschlichen Auges gegen einen 4 km breiten Hang.
 */
export interface Naehe {
  /** Meter zur nächsten Kreatur, Infinity wenn keine in Reichweite. */
  abstand: number;
  /** Richtung relativ zum Blick in Radiant. 0 = geradeaus, positiv = rechts. */
  winkel: number;
  kreatur: string;
  /** D909: Blickrichtung für den Pfeil zur Pflanze (`ui/Witterung.tsx`). */
  gier?: number;
}
/** So weit muss man sich nach einer Begegnung entfernen, bevor die nächste zählt. */
const SPERRE_BIS = 14;

/**
 * Bewegung einer Kreatur im Raum (D138): ein langsamer Zufallsgang um den
 * Spawn, mit Stehen dazwischen. Der Zustand lebt ausserhalb von React — er
 * aendert sich jedes Bild, und ein Re-Render je Bild fuer 40 Tiere ist genau
 * das, was `nah` als State vermeiden soll.
 */
interface Lauf {
  locktempo?: number;
  spur?: Wolfsspur;
  deckung?: { x: number; z: number } | null;
  schutzTempo?: number;
  x: number; y: number; z: number;
  /** Blickrichtung um die Hochachse; das Modell schaut nach −Z. */
  kurs: number;
  /** D1057: wohin es sich beim Gehen dreht. `amOrt`: Der Bogen dorthin ist versperrt, es dreht erst auf der Stelle. */
  zielkurs: number; amOrt: boolean;
  /** 1 = geht, 0 = steht; `gang` blendet weich dazwischen. */
  tempo: number;
  gang: number;
  /** Zeitpunkt (Uhr der Szene), an dem der aktuelle Zustand endet. */
  bis: number;
  /** Ausgangspunkt des üblichen Rundgangs und der Suche. */
  x0: number; z0: number;
}
/** Umkreis um den Spawn, in dem ein Tier umhergeht. */
const LAUF_RADIUS = 10;
/** Schrittgeschwindigkeit in m/s — ein Tier, das aest, nicht eines, das flieht. */
const LAUF_TEMPO = 0.5;
/** Naeher als das steht das Tier still und sieht her: Es hat den Spieler bemerkt. */
const LAUF_AUFMERKEN = BEWEGUNG.schleichen.aufmerken;
/** Arten, die an ihrem Ort bleiben — der Biber im Bach. */
const BLEIBT_STEHEN = new Set(['kiemenbiber']);
/** Deterministischer Wuerfel je Kreatur, damit Laeufe reproduzierbar sind. */
function laufWuerfel(id: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return () => { h = Math.imul(h ^ (h >>> 15), 2246822519); h = Math.imul(h ^ (h >>> 13), 3266489917); return ((h ^= h >>> 16) >>> 0) / 4294967296; };
}

/** D798: der gereinigte Wolf des Stücks geht nach. Orte in Metern; `ab`: wo der Kampf endete. */
export interface Begleitauftrag {
  id: string; ab?: readonly [number, number];
  ziel: readonly [number, number]; platz: readonly [number, number]; blick: number; anweg: readonly (readonly [number, number])[];
  ruht: boolean;
  /** Wahr, solange er unterwegs ist: Das Stück setzt ihn dann nicht um. */
  folgt: React.RefObject<boolean>;
  onDa: () => void;
}
const _sicht = new THREE.Vector3();

function Kreaturen({ gurt, wetter, baeume, kleidung, gras, schritt: laufschritt, leiserTritt, vorkommen, fadenwirt, befallen, ziel, gier, naehe, onBegegnung, verbraucht, flieht, rand, hoeheAn, tiefeAn, wasser, kollision, begleiter }: {
  gurt?: Gurt;
  wetter?: typeof WETTER;
  baeume?: PropInstanz[];
  gras?: Grasbestand;
  schritt: React.RefObject<Laufschritt>;
  kleidung?: Readonly<Kleidungswerte>;
  leiserTritt?: boolean;
  begleiter?: Begleitauftrag;
  /** D1310: Höhe des gezeichneten Wassers, an Land `undefined`. */
  wasser: Spiegel;
  vorkommen: Vorkommen[];
  ziel: React.RefObject<THREE.Object3D | null>;
  gier: React.RefObject<number>;
  /** Hoehe der gezeichneten Flaeche — ein gehendes Tier bleibt auf dem Boden (D138). */
  hoeheAn: (x: number, z: number) => number;
  /** D1057: Wassertiefe in Metern, 0 an Land. */
  tiefeAn: (x: number, z: number) => number;
  /** Dasselbe Feld wie fuer Spieler und Kamera: Staemme und Grundrisse (D141). */
  kollision: Kollisionsfeld;
  /** Wird jedes Bild beschrieben: nächste Kreatur, Abstand und Richtung relativ zum Blick. */
  naehe?: React.RefObject<Naehe>;
  fadenwirt?: string;
  befallen?: (id: string) => boolean;
  onBegegnung?: (v: Vorkommen, x: number, z: number) => boolean;
  /** Bereits gefangen oder besiegt — steht nicht mehr in der Welt. */
  verbraucht?: ReadonlySet<string>;
  /** D904: verscheuchte Tiere, sie rennen vom Spieler weg, bis sie aus der Welt genommen werden. */
  flieht?: ReadonlySet<string>;
  rand: { farbe: string; staerke: number };
}) {
  const uebrig = useMemo(
    () => vorkommen.filter(v => MIT_MODELL.has(v.kreatur) && !verbraucht?.has(v.id)),
    [vorkommen, verbraucht],
  );
  const [nah, setNah] = useState<Vorkommen[]>([]);
  const auswahl = useRef(nah);
  // Eine bestätigte Entnahme gilt sofort, auch wenn die vorige Nahwahl noch im State steht.
  // Verglichen wird die Kennung (D857): Bekommt ein Tier nur einen neuen Platz, bleibt es im Bild und wird nicht neu gebaut.
  const bestandAktuell = useMemo(() => new Map(uebrig.map(v => [v.id, v])), [uebrig]);
  const nahAktuell = useMemo(() => nah.flatMap(v => bestandAktuell.get(v.id) ?? []), [nah, bestandAktuell]);
  const letzte = useRef(new THREE.Vector3(NaN, NaN, NaN));
  useEffect(() => { letzte.current.set(NaN, NaN, NaN); }, [uebrig, begleiter?.id]);
  // Sperre nach einer Begegnung: Nach einem Rückzug steht der Spieler noch neben der
  // Kreatur. Ohne Abstandssperre startet der Kampf im nächsten Bild erneut.
  const sperre = useRef<THREE.Vector3 | null>(null);
  const naechste = useRef<{ id: string; x: number; z: number; kreatur: string } | null>(null);
  const laeufe = useRef(new Map<string, Lauf>());
  const deckung = useMemo(() => baeume && new Baumdeckung(baeume, LAUF_RADIUS, WETTERWERTE.schutz.stammAbstandM), [baeume]);
  const wuerfel = useRef(new Map<string, () => number>());
  const begleitlauf = useRef<{ id: string; b: Begleiter; phase: Begleitphase } | null>(null);
  const umfeld = useMemo(() => ({ hoeheAn, tiefeAn, schiebeRaus: (x: number, z: number) => kollision.schiebeRaus(x, z) }), [hoeheAn, tiefeAn, kollision]);
  const laufVon = (v: Vorkommen): Lauf => {
    let l = laeufe.current.get(v.id);
    // D798, D868: Bekommt dasselbe Tier einen anderen Platz, beginnt es dort — nicht, solange es selbst dorthin geht.
    if (!l || (v.id !== begleiter?.id && (l.x0 !== v.position[0] || l.z0 !== v.position[2]))) {
      l = { x: v.position[0], y: v.position[1], z: v.position[2], kurs: v.drehung, zielkurs: v.drehung, amOrt: false,
            tempo: 0, gang: 0, bis: 0, x0: v.position[0], z0: v.position[2] };
      laeufe.current.set(v.id, l);
      wuerfel.current.set(v.id, laufWuerfel(vorkommenSaatId(v.id)));
    }
    return l;
  };

  useSpielbild((state, dt) => {
    const p = ziel.current?.position;
    if (!p) return;

    /**
     * Gang (D138): Jedes nahe Tier mit Modell wechselt zwischen Gehen (2–6 s) und
     * Stehen (3–9 s), Ziel ist ein Punkt im `LAUF_RADIUS` um den Spawn. Sieht es
     * den Spieler naeher als `LAUF_AUFMERKEN`, bleibt es stehen und dreht sich
     * ihm zu — das ist die Begegnung, die man sucht, nicht ein Tier, das einem
     * in den Ruecken laeuft. Hoehe jedes Bild vom Boden; kein Kollisionstest
     * gegen Baeume (offen).
     */
    const t = state.clock.elapsedTime;
    const schritt = Math.min(dt, 0.1);
    const reiz = gras && wahrnehmung(gras.hoeheBei(p), laufschritt.current.ducken === 1,
      laufschritt.current.tempo, !!leiserTritt, kleidung, wetter?.aktuell);
    for (const v of nahAktuell) {
      const l = laufVon(v);
      if (deckung && !wetter?.aktuell?.schutzSuchen && l.deckung !== undefined) {
        if (l.deckung) { l.amOrt = false; l.bis = t; }
        l.deckung = undefined; l.schutzTempo = 0;
      }
      const w = wuerfel.current.get(v.id)!;
      if (begleiter && v.id === begleiter.id) {
        let f = begleitlauf.current;
        if (f?.id !== v.id) {
          if (begleiter.ab) [l.x, l.z] = begleiter.ab;
          f = begleitlauf.current = { id: v.id, b: neuerBegleiter(l.x, l.z, l.kurs), phase: 'folgt' };
        }
        const imBild = (x: number, z: number) => {
          _sicht.set(x, hoeheAn(x, z) + 0.6, z).project(state.camera);
          return _sicht.z < 1 && Math.abs(_sicht.x) < 1.1 && Math.abs(_sicht.y) < 1.1;
        };
        const vor = f.phase;
        f.phase = begleitschritt(f.b, vor, { spieler: [p.x, p.z], ziel: begleiter.ziel, platz: begleiter.platz, blick: begleiter.blick,
          eng: (x, z) => { const [a, b] = kollision.schiebeRaus(x, z, hoeheAn(x, z)); return Math.hypot(a - x, b - z); },   // D1044
          ruht: begleiter.ruht, anweg: begleiter.anweg, sieht: imBild, leute: () => [...LAGE.figuren.values()].map(o => [o.x, o.z] as const) }, schritt);
        l.kurs = f.b.blick;   // D856: Der Begleiter dreht schon mit eigener Grenze.
        l.x = f.b.x; l.z = f.b.z; l.y = hoeheAn(l.x, l.z); l.tempo = f.b.tempo > 0 ? 1 : 0;
        LAGE.begleiter.set(v.id, l);
        l.gang += (l.tempo - l.gang) * Math.min(1, schritt * 3);
        begleiter.folgt.current = f.phase !== 'steht';
        if (f.phase === 'steht') LAGE.tiere.delete(v.id); else LAGE.tiere.set(v.id, l);
        if (f.phase === 'steht' && vor !== 'steht') { l.x0 = l.x; l.z0 = l.z; begleiter.onDa(); }
        continue;
      }
      const dSpieler = Math.hypot(p.x - l.x, p.z - l.z);
      if (flieht?.has(v.id)) {
        // D1057: erst wenden, dann rennen; sonst liefe es im ersten Augenblick auf den Spieler zu.
        const weg = Math.atan2(p.x - l.x, p.z - l.z);
        l.kurs = l.zielkurs = kursNach(v.kreatur, 'flucht', l.kurs, weg, schritt, 1, KLEINTIERE.flucht.tempo * fluchtanteil(l.kurs, weg)); l.amOrt = false;
        const weit = KLEINTIERE.flucht.tempo * fluchtanteil(l.kurs, weg) * schritt;
        [l.x, l.z] = kollision.schiebeRaus(l.x - Math.sin(l.kurs) * weit, l.z - Math.cos(l.kurs) * weit);
        l.y = hoeheAn(l.x, l.z); l.tempo = 1; l.gang += (1 - l.gang) * Math.min(1, schritt * 8);
        continue;
      }
      if (gurt && !v.ruht && !BLEIBT_STEHEN.has(v.kreatur) &&
          folgeKoeder(gurt, l, schritt, (ziel, tempo) => kursNach(v.kreatur, 'merkt', l.kurs, ziel, schritt, 1, tempo),
            (x, z, tempo) => tiertrittFrei(umfeld, x, z, false, hoeheAn(x, z) - l.y, tempo, schritt))) {
        l.y = hoeheAn(l.x, l.z); l.tempo = (l.locktempo ?? 0) / LAUF_TEMPO;
        l.gang += (Math.min(1, l.tempo) - l.gang) * Math.min(1, schritt * 3);
        l.amOrt = false; l.bis = t;
        continue;
      }
      if (reiz && v.kreatur === 'k7-wolf' && !v.ruht) {
        const art = folgeSpur(l, p, wolfsreiz(reiz, l, p), schritt, umfeld);
        if (art !== 'ruhig') {
          l.amOrt = false; l.tempo = art === 'sucht' ? 1 : 0; l.bis = t;
          l.y = hoeheAn(l.x, l.z);
          l.gang += (l.tempo - l.gang) * Math.min(1, schritt * 3);
          continue;
        }
      }
      const steht = BLEIBT_STEHEN.has(v.kreatur) || v.ruht;
      const merkt = dSpieler < (reiz?.sicht ?? LAUF_AUFMERKEN);
      const schutz = deckung && wetter?.aktuell?.schutzSuchen && !steht && !merkt &&
        deckung.schritt(l, v.kreatur, LAUF_TEMPO, schritt, umfeld, t >= l.bis);
      if (steht) { l.tempo = 0; }
      else if (merkt) {
        l.tempo = 0; l.amOrt = false;
        l.kurs = kursNach(v.kreatur, 'merkt', l.kurs, Math.atan2(-(p.x - l.x), -(p.z - l.z)), schritt);
        l.bis = t + 2;
      } else if (schutz) {
        l.amOrt = schutz === 'wendet'; l.tempo = (l.schutzTempo ?? 0) / LAUF_TEMPO; l.bis = t;
      } else if (l.amOrt) {
        l.kurs = kursNach(v.kreatur, 'ruhig', l.kurs, l.zielkurs, schritt, l.gang * 2);
        if (Math.abs(rest(l.kurs, l.zielkurs)) < .05) { l.amOrt = false; l.tempo = 1; l.bis = t + 2 + w() * 4; }
      } else if (t >= l.bis) {
        if (l.tempo > 0) { l.tempo = 0; l.bis = t + 3 + w() * 6; }
        else {
          const weit = Math.hypot(l.x - l.x0, l.z - l.z0);
          const winkel = w() * Math.PI * 2, r = w() * LAUF_RADIUS;
          const zx = weit > LAUF_RADIUS ? l.x0 : l.x0 + Math.cos(winkel) * r;
          const zz = weit > LAUF_RADIUS ? l.z0 : l.z0 + Math.sin(winkel) * r;
          l.zielkurs = Math.atan2(-(zx - l.x), -(zz - l.z));
          l.amOrt = !bogenFrei(v.kreatur, l.x, l.z, l.kurs, l.zielkurs, LAUF_TEMPO, umfeld);
          if (!l.amOrt) { l.tempo = 1; l.bis = t + 2 + w() * 4; }
        }
      }
      if (l.tempo > 0 && !schutz) {
        l.kurs = kursNach(v.kreatur, 'ruhig', l.kurs, l.zielkurs, schritt, l.gang);
        l.x += -Math.sin(l.kurs) * LAUF_TEMPO * schritt;
        l.z += -Math.cos(l.kurs) * LAUF_TEMPO * schritt;
        // Kollision (D141): dasselbe Rasterfeld wie Spieler und Kamera. Wer an
        // einen Stamm oder eine Hauswand stoesst, wird herausgeschoben, bleibt
        // stehen und sucht sich beim naechsten Aufbruch ein anderes Ziel.
        const [kx, kz] = kollision.schiebeRaus(l.x, l.z);
        if (kx !== l.x || kz !== l.z) { l.x = kx; l.z = kz; l.tempo = 0; l.bis = t + 2 + w() * 3; }
      }
      l.y = hoeheAn(l.x, l.z);   // D1042: auch im Stand; der gezeichnete Boden kommt erst mit seinem Bauwerk.
      l.gang += ((l.amOrt ? .5 : l.tempo) - l.gang) * Math.min(1, schritt * 3);
    }

    // Bewusst als Ausschluss formuliert, nicht als Einschluss: Beim ersten Bild ist
    // `letzte` NaN, und `NaN >= x` ist false — die Liste waere nie gefuellt worden.
    // `NaN < x` ist ebenfalls false, hier fuehrt das zum richtigen Ergebnis.
    if (!(letzte.current.distanceTo(p) < KREATUR_NEUBEWERTUNG)) {
      letzte.current.copy(p);
      const neu = uebrig.filter(v => v.id === begleiter?.id ||
        Math.hypot(v.position[0] - p.x, v.position[2] - p.z) <= KREATUR_SICHT);
      // Auch bei unverändertem Modellbestand die nächste Kreatur neu bestimmen.
      if (neu.length !== auswahl.current.length || neu.some((v, i) => v !== auswahl.current[i])) {
        auswahl.current = neu;
        setNah(neu);
      }

      // Nächste Kreatur über die GANZE Liste, nicht nur über die sichtbaren: Die
      // Witterung soll auch dorthin zeigen, wo noch nichts gezeichnet wird — sonst
      // hilft sie genau dann nicht, wenn man sie braucht. 1.000 Abstände alle 12 m
      // sind billiger als 40 Abstände je Bild.
      let beste = Infinity, bx = 0, bz = 0, art = '', id = '';
      for (const v of uebrig) {
        // Laufposition, wo es eine gibt (D141): Die Witterung zeigt auf das Tier,
        // nicht auf die Stelle, an der es vor einer Minute stand.
        const l = laeufe.current.get(v.id);
        const vx = l ? l.x : v.position[0], vz = l ? l.z : v.position[2];
        const d = Math.hypot(vx - p.x, vz - p.z);
        if (d >= beste) continue;
        beste = d; bx = vx; bz = vz; art = v.kreatur; id = v.id;
      }
      naechste.current = beste < Infinity ? { id, x: bx, z: bz, kreatur: art } : null;
    }

    // Abstand und Richtung dagegen jedes Bild: Der Pfeil muss sich beim Drehen
    // mitdrehen, sonst zeigt er nach dem ersten Blickwechsel ins Leere.
    if (naehe?.current) {
      const n = naehe.current;
      n.gier = gier.current;
      const z = naechste.current;
      if (!z) { n.abstand = Infinity; n.winkel = 0; n.kreatur = ''; }
      else {
        const l = laeufe.current.get(z.id);
        const zx = l ? l.x : z.x, zz = l ? l.z : z.z;
        n.abstand = Math.hypot(zx - p.x, zz - p.z);
        n.kreatur = z.kreatur;
        n.winkel = peilung(p.x, p.z, zx, zz, gier.current);
      }
    }

    if (!onBegegnung || SPIELPAUSE.an) return;
    if (sperre.current) {
      if (sperre.current.distanceTo(p) < SPERRE_BIS) return;
      sperre.current = null;
    }
    for (const v of nahAktuell) {
      const l = laeufe.current.get(v.id);
      const d = l ? Math.hypot(l.x - p.x, l.z - p.z) : Math.hypot(v.position[0] - p.x, v.position[2] - p.z);
      if (d > BEGEGNUNG_AB) continue;
      // Auch nach dem letzten Schritt neu prüfen. Rascheln allein löst nie eine Begegnung aus.
      if (reiz && l && (v.kreatur === 'k7-wolf' ? wolfsreiz(reiz, l, p) !== 'entdeckt' : d > reiz.sicht)) continue;
      if (!onBegegnung(v, l?.x ?? v.position[0], l?.z ?? v.position[2])) continue;
      sperre.current = p.clone();
      break;
    }
  });

  return (
    <>
      {nahAktuell.map(v => {
        const krank = befallen?.(v.id) ?? true;
        const skala = krank ? 1 + v.mutation * 0.2 : 1;
        const lauf = laufVon(v);
        const bestand = <Suspense key={v.id} fallback={null}>
          <KreaturModell kreatur={v.kreatur} rand={rand} lauf={lauf} position={v.position}
            drehung={v.drehung} mutation={v.mutation} befallen={krank} skalierung={skala} />
        </Suspense>;
        const art = GELENKARTEN[v.kreatur];
        // D868: Der Gereinigte am Bach weicht vor der Magd. Es bleibt beim Ankommen dasselbe Tier (D857); den Versatz löst `Gelenktier` mit dem Lauf.
        const scheu = v.ruht ? LAGE.scheu.get(v.id) : undefined;
        if (art) return <Gelenktier key={v.id} kreatur={v.kreatur} art={art} lauf={lauf} hoeheAn={hoeheAn} befallen={krank} skalierung={skala}
          blick={gras && v.kreatur === 'k7-wolf' && !v.ruht && v.id !== begleiter?.id ? () => lauf.spur ?? null : undefined}
          weichtVor={scheu?.wen} weichtUnter={scheu?.unter} steht={v.ruht ? () => art.sitz?.clip ?? null : undefined} wasser={wasser}>{bestand}</Gelenktier>;
        return v.id === fadenwirt ? <Marionette key={v.id} lauf={lauf} hoeheAn={hoeheAn}>{bestand}</Marionette> : bestand;
      })}
    </>
  );
}

/**
 * Eine Kreatur, für die ein Modell vorliegt.
 *
 * Geometrie statt Silhouette, aber **dasselbe Material** wie alle anderen: Der
 * Silhouettenrand (`randStaerke`) ist das, was eine Kreatur vom Hang abhebt, und
 * ein Modell braucht ihn genauso. Die Vertexfarbe kommt aus der Datei; das
 * Material liest sie über `vertexColors`.
 *
 * Die Datei ist auf Widerristhöhe und Ursprung zwischen den Füßen genormt
 * (`tools/kreaturbau.py`) — hier bleibt deshalb nur die Mutationsskalierung.
 */
function KreaturModell({ kreatur, rand, lauf, position, drehung, mutation, skalierung, befallen }: {
  kreatur: string;
  rand: { farbe: string; staerke: number };
  /** Laufzustand (D138), jedes Bild von `Kreaturen` fortgeschrieben. */
  lauf: Lauf;
  position: [number, number, number];
  drehung: number;
  mutation: number;
  skalierung: number;
  befallen: boolean;
}) {
  const { scene } = useGLTF(`/creatures/${kreatur}.glb`);
  /**
   * Grundkörper und Anbau werden **zusammengelegt**, nicht nebeneinander
   * gezeichnet.
   *
   * Ein zweites Mesh je Kreatur wäre ein zweiter Draw Call, und Draw Calls sind
   * auf dem Zielgerät die teure Größe (11 µs je Aufruf, G-111) — Dreiecke fast
   * gratis. Zusammengelegt bleibt es bei einem Aufruf je Tier, und der Cache
   * greift über (Art, Mutationsstufe): fünf Modelle mal drei Stufen sind
   * höchstens fünfzehn Geometrien für die ganze Welt.
   */
  const geo = useMemo(() => kreaturGeometrie(scene, kreatur, mutation, befallen), [scene, kreatur, mutation, befallen]);
  const spuren = useContext(Spurkontext);
  const spur = useMemo(() => {
    const tritt = spuren?.fuer(kreatur);
    if (!tritt || !spuren || !geo || GELENKARTEN[kreatur]) return;
    const fuesse = fusslagen(geo.getAttribute('position'), spuren.arten[kreatur].beine);
    return { takt: { value: 0 }, melde: modelltritte(fuesse, tritt) };
  }, [geo, kreatur, spuren]);
  /**
   * Ein Material **je Tier**, nicht eines fuer alle (D138): Die Gangstaerke ist
   * ein Uniform, und ein Uniform gilt je Material. Das Programm bleibt eines —
   * derselbe `customProgramCacheKey` —, nur der Uniform-Satz ist je Tier.
   * Atmen, Kopfwenden und Gang sitzen im selben Shader (`windmaterial.ts`).
   */
  const { material, setzeRand, setzeZeit, setzeGang } = useMemo(() => baueWindMaterial({
    amplitude: 0, randFarbe: new THREE.Color(rand.farbe), randStaerke: rand.staerke * 1.4,
    randSchaerfe: 1.6, atmen: true,
    fell: kreatur === 'k7-wolf', trittTakt: spur?.takt,
  }), [kreatur, spur]);
  useEffect(() => { setzeRand(new THREE.Color(rand.farbe), rand.staerke * 1.4); }, [setzeRand, rand]);
  useEffect(() => () => { material.dispose(); }, [material]);
  const mesh = useRef<THREE.Mesh>(null);
  useSpielbild((state) => {
    setzeZeit(state.clock.elapsedTime);
    setzeGang(lauf.gang);
    const m = mesh.current;
    if (!m) return;
    m.position.set(lauf.x, lauf.y, lauf.z);
    m.rotation.y = lauf.kurs;
    if (spur) {
      // Der Ortswert im Shader springt beim Laufen. Eine feste Startphase hält die Beine im Takt.
      spur.takt.value = state.clock.elapsedTime * 7.5 + position[0] + position[2];
      spur.melde(lauf, spur.takt.value, skalierung);
    }
  });
  if (!geo) return null;
  return (
    <mesh ref={mesh} geometry={geo} material={material} position={position}
          rotation={[0, drehung, 0]} scale={skalierung} castShadow receiveShadow />
  );
}

/**
 * Fundstellen in der Welt.
 *
 * Ein Fragment ist kein Gegenstand, den man aufhebt — es ist ein Ort, an dem etwas
 * steht. Gezeichnet wird deshalb kein Symbol, sondern ein schmaler Steinsetzer mit
 * einem Signalpunkt darauf: aus der Entfernung erkennbar, aus der Nähe unauffällig.
 *
 * Gelesene Fundstellen bleiben stehen, verlieren aber den Punkt. Die Welt vergisst
 * nicht, dass man da war — sie hört nur auf, danach zu rufen.
 */
function Fundstellen({ orte, ziel, gelesen, onFund }: {
  orte: { id: string; position: [number, number, number]; leseabstandAmBauwerk?: number }[];
  ziel: React.RefObject<THREE.Object3D | null>;
  gelesen: ReadonlySet<string>;
  onFund?: (id: string) => void;
}) {
  const stein = useMemo(() => {
    const g = new THREE.CylinderGeometry(0.16, 0.26, 1.5, 5);
    g.translate(0, 0.75, 0);
    return g;
  }, []);
  const punkt = useMemo(() => new THREE.OctahedronGeometry(0.11, 0), []);
  const steinMat = useMemo(() => new THREE.MeshStandardMaterial({
    color: '#7a7c78', roughness: 0.95, flatShading: true,
  }), []);
  const punktMat = useMemo(() => new THREE.MeshBasicMaterial({ color: '#cfe9f2' }), []);

  const [nah, setNah] = useState<typeof orte>([]);
  const auswahl = useRef(nah);
  const letzte = useRef(new THREE.Vector3(NaN, NaN, NaN));

  useSpielbild(() => {
    const p = ziel.current?.position;
    if (!p) return;
    if (!(letzte.current.distanceTo(p) < 25)) {
      letzte.current.copy(p);
      // Nach 25 m ist am Wehr meist noch dieselbe Fundstelle in Reichweite.
      // Auch bei ausstehendem React-Commit mit der zuletzt angeforderten Liste vergleichen.
      const neu = orte.filter(o => Math.hypot(o.position[0] - p.x, o.position[2] - p.z) < 260);
      if (neu.length !== auswahl.current.length || neu.some((o, i) => o !== auswahl.current[i])) {
        auswahl.current = neu;
        setNah(neu);
      }
    }
    const fund = onFund && offenerFund(nah, gelesen, p.x, p.z, landschaftSteht() && !ANKUNFTSBLENDE.zu);
    if (fund) onFund(fund.id);
  });

  return (
    <>
      {nah.map(o => o.leseabstandAmBauwerk !== undefined || STUECKSACHEN.has(o.id) ? null : (
        <group key={o.id} position={o.position}>
          <mesh geometry={stein} material={steinMat} castShadow receiveShadow />
          {!gelesen.has(o.id) && (
            <mesh geometry={punkt} material={punktMat} position={[0, 1.62, 0]} />
          )}
        </group>
      ))}
    </>
  );
}

/**
 * Zufluchten und Bewohner.
 *
 * Anders als eine Fundstelle löst ein Ort **nicht von selbst** aus: Es gibt ein
 * Zeichen, wenn man nah genug ist, und der Knopf liegt in der Oberfläche. Der
 * Unterschied ist beabsichtigt. Ein Fundstück will gefunden werden; ein Rastplatz,
 * der einen im Vorbeigehen heilt, nimmt der Entscheidung ihren Wert — und ein NPC,
 * der ungefragt anspricht, ist die unangenehmste Sorte NPC.
 *
 * Die Marke ist bewusst karg: ein Pfahl mit Querbalken für die Zuflucht, eine
 * stehende Silhouette für den Bewohner. Signalpunkt und Sprechtafel halten
 * Zufluchten und Bewohner zwischen den Gebäuden auffindbar.
 */
export const ORT_AB = 7;

/** Näher als das winkt ein Bewohner — einmal, dann steht er wieder. */
const WINK_AB = 8;
/** Gehtempo eines Bewohners in m/s und die Abspielrate des Walk-Clips dafür. */
const MENSCH_TEMPO = 1.0, MENSCH_WALK_RATE = 0.7;
/** Pausen an den Enden des Wegstücks: gleichverteilt zwischen den beiden. */
const MENSCH_PAUSE: [number, number] = [6, 14];

/**
 * Ein Bewohner mit Figur aus der Menschenkette (D143): SkinnedMesh, Idle im
 * Stand, ein Winken, wenn der Spieler in `WINK_AB` kommt — einmal je
 * Annäherung, nicht bei jedem Bild.
 *
 * Seit D146 mit **Leben im Stand**: Idle und Idle_Neutral wechseln sich ab, und
 * wer ein `gang` hat, geht das Wegstück entlang `blick` (vom Haus zur Strasse)
 * und zurück, mit Pausen an beiden Enden, auf der Bodenhöhe des Geländes. Das
 * Winken unterbricht den Gang; danach geht es weiter. Und **Laufzeitfarben**
 * (`farben`, Slots in `COLOR_0.a`) — dieselbe Datei, andere Haar-, Jacken-,
 * Hosenfarbe aus dem Inhalt.
 *
 * Dasselbe Wind-/Randmaterial wie Kreaturen und Spielerin, ein Material je
 * Figur (eigene Uniforms), ein Draw Call.
 */
function Mensch({ ortId, figur, blick, gang = 0, farben, ziel, hoeheAn, marke, ausflug, unterwegs = false, melde, tag }: {
  ortId: string;
  figur: string; blick: number;
  /** D864: eigener Tagesablauf statt Wegstück und Abendgang. */
  tag?: Bewohnergang;
  /** Meldet die Weltlage der Figur (D178) — für das Ansprechen. */
  melde?: (x: number, z: number) => void;
  /** Tagesroutine (D177): Fußweg zum Wirt, solange `unterwegs`. */
  ausflug?: Strecke;
  unterwegs?: boolean;
  /** Die Sprechtafel wandert mit der Figur und bleibt zur Kamera gewandt. */
  marke: THREE.SpriteMaterial;
  /** Länge des Wegstücks entlang `blick` in Metern; 0 = steht. */
  gang?: number;
  farben?: Partial<Record<RollenSlot, string>>;
  ziel: React.RefObject<THREE.Object3D | null>;
  hoeheAn: (x: number, z: number) => number;
}) {
  // D176: Bewohner als leichte Gestalten der neuen Figuren (`*-leicht.glb`), geklont — mehrere
  // Bewohner teilen eine Datei. `?bewohner=alt` zeigt die alten Figuren.
  const hg = BEWOHNER_ALT ? null : bewohnerWahl(figur, blick, farben, ortId);
  const g1 = useGLTF(hg ? bewohnerPfad(hg) : `/figuren/${figur}.glb`);
  const g2 = useGLTF(hg ? HELD_CLIPS : `/figuren/${figur}.glb`);
  const scene = useMemo(() => (hg ? bereiteSkelett(klonSkelett(g1.scene), hg.koerper) : g1.scene), [g1.scene, !!hg]);
  const bewegt = LEBENDIG_AN && !!hg && auswahl(ortId, false).length > 0;
  const standhaltung = !bewegt && STAND_AN && hg ? BEWOHNER.get(ortId)?.standhaltung : undefined;
  const animations = useMemo(() => {
    if (!hg) return g1.animations;
    const bank = bewohnerClips(haltungFuer(g2.animations, scene, hg.koerper), g1.animations);
    return standhaltung ? standClips(bank, scene, hg.koerper, standhaltung) : bank;
  }, [g1.animations, g2.animations, !!hg, standhaltung, scene]);
  const { material, setzeRollen } = useMemo(() => baueWindMaterial({
    amplitude: 0, randFarbe: new THREE.Color(0), randStaerke: 0,
  }), []);
  useEffect(() => { setzeRollen(farben ?? null); }, [setzeRollen, farben]);
  const stoff = useRef<ReturnType<typeof baueKleiderfall>>(null);
  const schuerze = useRef<ReturnType<typeof baueWirtSchuerze>>(null);
  const grenze = useRef<Figurgrenze>(null);
  const schuerzenBlick = useMemo(() => {
    if (ortId !== 'dorf-wirt') return null;
    const sicht = new THREE.Frustum(), matrix = new THREE.Matrix4(), huelle = new THREE.Sphere(undefined, 2);
    return { sichtbar(kamera: THREE.Camera, ort: THREE.Vector3) {
      huelle.center.copy(ort);
      sicht.setFromProjectionMatrix(matrix.multiplyMatrices(kamera.projectionMatrix, kamera.matrixWorldInverse));
      return sicht.intersectsSphere(huelle);
    } };
  }, [ortId]);
  useEffect(() => {
    if (hg) {
      legeGestaltAn(scene, hg);
      stoff.current = naherKleiderfall(scene, ziel);
      if (GELENKE_AN || standhaltung || (LEBENDIG_AN && ortId === 'dorf-bursche')) bereiteGelenke(scene, standhaltung);
      if (ortId === 'dorf-wirt') schuerze.current = baueWirtSchuerze(scene);
      const loeseGrenze = TEILSICHT_AN || (WEHRUFER_AN && ORTSPARAMETER.get('wehrfiguren') !== '0')
        ? begrenzeBewohner(scene) : undefined;
      grenze.current = FIGURGRENZE_AN && !loeseGrenze ? begrenzeFigur(scene, new THREE.Vector3(0, 1, 0), 2.4) : null;
      return () => {
        grenze.current?.loese(); grenze.current = null;
        schuerze.current?.loese();
        schuerze.current = null;
        loeseGrenze?.();
        stoff.current?.loese();
        stoff.current = null;
      };
    }
    scene.traverse(o => {
      const m = o as THREE.Mesh;
      if (m.isMesh) { m.material = material; m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; }
    });
  }, [scene, material, ortId, standhaltung]);
  const mixer = useMemo(() => new THREE.AnimationMixer(scene), [scene]);
  const clips = useMemo(() => {
    const finde = (n: string) => animations.find(c => c.name === n) ?? animations[0];
    // Neue Figuren: Arme verschränkt statt Idle_Neutral, ein Nicken statt Winken (UAL2).
    const idle = mixer.clipAction(finde('Idle')), ruhig = standhaltung ? idle : mixer.clipAction(finde(hg ? 'Idle_Ruhig' : 'Idle_Neutral'));
    const wink = mixer.clipAction(finde(hg ? 'Gruss' : 'Wave')), walk = mixer.clipAction(finde('Walk')), lauf = mixer.clipAction(finde('Run'));
    wink.setLoop(THREE.LoopOnce, 1); wink.clampWhenFinished = false;
    walk.timeScale = bewegt ? MENSCH_TEMPO / WALK_MS : MENSCH_WALK_RATE;
    // D921: Schöpfen, Waschen, Kosten und das Tragen, wenn das Modell die Clips mitbringt.
    const eigen = (n: string) => { const c = animations.find(a => a.name === n); return c && mixer.clipAction(c); };
    const taten = Object.fromEntries(Object.entries(TATCLIPS).map(([tat, w]) => { const a = eigen(w.clip); a?.setLoop(THREE.LoopRepeat, w.mal); if (a) { a.clampWhenFinished = true; a.timeScale = w.tempo; } return [tat, a]; }));
    return { idle, ruhig, wink, walk, lauf, taten, walkEimer: eigen('Walk' + TRAGEND), idleEimer: eigen('Idle' + TRAGEND), aktiv: idle as THREE.AnimationAction };
  }, [mixer, animations]);
  const aufnahme = useRef<Bewohneraufnahme>(null);
  useEffect(() => {
    if (!bewegt) return;
    let aktiv = true;
    void import('../spieler/bewohneraufnahme.js').then(async m => {
      const daten = await m.ladeAufnahmen();
      if (aktiv) aufnahme.current = m.baueAufnahme(daten, scene, animations, ortId, false);
    }).catch(e => console.warn('Bewohner bleibt bei der Clipbank', e));
    return () => { aktiv = false; aufnahme.current?.loese(); aufnahme.current = null; };
  }, [bewegt, scene, animations, ortId]);
  // G-137: Idle im Effekt starten, nicht im useMemo — siehe `SpielerFigur`.
  useEffect(() => {
    // D1202: Das erste Bild kann vor diesem Effekt laufen. Sein Clip bliebe sonst mit vollem Gewicht unter allen späteren liegen.
    mixer.stopAllAction();
    clips.idle.reset().play(); clips.aktiv = clips.idle;
    return () => { mixer.stopAllAction(); };
  }, [mixer, clips]);
  /** Weich zu einem Clip wechseln (G-133: einblenden mit Gewicht 1, nicht 0). */
  const wechsle = (ziel: THREE.AnimationAction, dauer: number) => {
    if (ziel === clips.aktiv) return;
    ziel.reset().setEffectiveWeight(1).play();
    clips.aktiv.crossFadeTo(ziel, dauer, false);
    clips.aktiv = ziel;
  };
  const gruppe = useRef<THREE.Group>(null);
  // D920: Die feine Fassung lädt erst in der Nähe und sitzt auf demselben Skelett.
  const nahfigur = useNahfigur(bewohnerNahPfad(hg), hg, scene, gruppe, SCHATTENHUELLEN_EBENE, standhaltung, ortId);
  const gewinkt = useRef(false);
  /**
   * Zustand des Wegstücks: `t` ist die Lage auf dem Stück (0 = am Haus, `gang`
   * = an der Strasse), `richtung` +1 hin, −1 zurück, `pause` die Restzeit im
   * Stand. Beginnt am Haus mit einer Pause, damit nicht alle Bewohner der
   * Region im selben Takt losgehen (Saat aus der Blickrichtung).
   */
  const weg = useRef({ t: 0, richtung: 1, pause: 4 + ((blick * 7919) % 100) / 100 * 8, winkt: false, ruhig: false });
  const wurzelY = useRef<number | null>(null);
  const ausflugRef = useRef({ t: 0 });
  const letzteWartezeit = useRef<typeof LAGE.wartezeit>(null);
  useLayoutEffect(() => {
    const zeit = LAGE.wartezeit, g = gruppe.current;
    if (!zeit || zeit === letzteWartezeit.current || tag || !ausflug || !g?.parent) return;
    letzteWartezeit.current = zeit;
    const meter = abendwegNachWarten(zeit, ausflugRef.current.t - weg.current.t,
      ausflug.meter.at(-1)!, MENSCH_TEMPO * EILE);
    weg.current.t = Math.max(0, -meter);
    ausflugRef.current.t = Math.max(0, meter);
    const heim = g.parent.getWorldPosition(new THREE.Vector3());
    const p = aufStrecke(ausflug, ausflugRef.current.t);
    g.position.set(p.x - heim.x, hoeheAn(p.x, p.z) - heim.y, p.z - heim.z);
    g.rotation.y = meter > 0 ? p.drehung : THREE.MathUtils.degToRad(blick);
  }, [LAGE.wartezeit]);
  const tagesgang = useTagesgang(tag, ortId, scene, gruppe, clips, wechsle, hoeheAn, ziel, bewegt);
  // D217: Füsse auf den Boden auch für Bewohner — nur in der Nähe (Kosten je Figur und Bild).
  const fuss = useRef<FussZustand>(neuerFussZustand());
  const sohle = useMemo(() => hg && baueSohlenkontakt(scene), [scene, !!hg]);
  const fussBeine = useMemo(() => {
    if (!hg) return null;
    const h = (n: keyof typeof HELD_KNOCHEN) => scene.getObjectByName(HELD_KNOCHEN[n]) ?? null;
    return { ol: h('ol'), ul: h('ul'), fl: h('fl'), or: h('or'), ur: h('ur'), fr: h('fr') };
  }, [scene, !!hg]);
  useSpielbild(({ camera: kamera, size, viewport }, dt) => {
    const g = gruppe.current, p = ziel.current?.position;
    const w = weg.current;
    if (g && tagesgang) tagesgang(g, dt);
    else if (g && p) {
      const wp = g.getWorldPosition(new THREE.Vector3());
      const d = Math.hypot(p.x - wp.x, p.z - wp.z);
      const zuhoeren = bewegt && (LAGE.gespraech === ortId || hoertZu(d));
      if (zuhoeren && clips.aktiv === clips.walk) wechsle(clips.idle, .35);
      if (!bewegt && d < WINK_AB && !gewinkt.current) {
        gewinkt.current = true; w.winkt = true;
        clips.wink.reset().play();
        clips.aktiv.crossFadeTo(clips.wink, 0.2, false);
        clips.aktiv = clips.wink;
        // Nach dem Winken zurueck ins Stehen — der Mixer meldet das Ende.
        const zurueck = () => {
          w.winkt = false; w.pause = Math.max(w.pause, 3);
          clips.aktiv = clips.idle; clips.wink.crossFadeTo(clips.idle.reset().play(), 0.3, false);
          mixer.removeEventListener('finished', zurueck);
        };
        mixer.addEventListener('finished', zurueck);
      }
      if (d > WINK_AB * 2) gewinkt.current = false;

      // Tagesroutine (D177): zurückgelegte Meter auf dem Weg zum Wirt.
      const aus = ausflugRef.current;
      // Auch ohne eigenen Fahrplan führen die vorhandenen Fußwege zum Wirt oder zurück zum Haus.
      const regen = WETTER.aktuell?.schutzSuchen;
      const zumHaus = unterwegs || regen;
      const umkehren = (ausflug && zumHaus) || regen;
      if (!zuhoeren && ausflug && g.parent) {
        const heim = g.parent.getWorldPosition(new THREE.Vector3());
        const weite = ausflug.meter.at(-1)!;
        const soll = zumHaus ? weite : 0;
        if (aus.t !== soll && w.t === 0) {
          const alt = aus.t;
          aus.t += Math.sign(soll - aus.t) * Math.min(Math.abs(soll - aus.t), MENSCH_TEMPO * EILE * dt);
          if (!w.winkt && clips.aktiv !== clips.walk) wechsle(clips.walk, 0.3);
          if (wurzelY.current === null) wurzelY.current = heim.y;
          const p = aufStrecke(ausflug, aus.t);
          g.position.set(p.x - heim.x, hoeheAn(p.x, p.z) - wurzelY.current, p.z - heim.z);
          g.rotation.y = p.drehung + (aus.t < alt ? Math.PI : 0);
          if (aus.t === soll && !w.winkt) {
            wechsle(clips.idle, 0.4);
            if (soll === 0) g.rotation.y = THREE.MathUtils.degToRad(blick);
          }
        } else if (aus.t === weite && !w.winkt) {
          // Dort angekommen: zum Wirt gedreht, ruhig stehen.
          if (clips.aktiv === clips.walk) wechsle(clips.ruhig, 0.4);
        }
      }
      // Wegstück: stehen (Pause) → gehen → stehen, das Winken hält an.
      // Vor dem Aufbruch vom kurzen Gang zurück zum Start, sonst springt die Figur quer zum Abendweg.
      if (!zuhoeren && umkehren && w.t > 0 && !w.winkt) {
        w.richtung = -1; w.pause = 0;
        if (clips.aktiv !== clips.walk) wechsle(clips.walk, 0.3);
      }
      if (!zuhoeren && !w.winkt && aus.t === 0 && !(umkehren && w.t === 0)) {
        if (w.pause > 0) {
          w.pause -= dt;
          if (w.pause <= 0 && gang > 0) wechsle(clips.walk, 0.3);
          else if (w.pause > 0 && clips.aktiv === clips.walk) wechsle(clips.idle, 0.3);
        } else if (gang > 0) {
          if (bewegt && clips.aktiv !== clips.walk) wechsle(clips.walk, .35);
          w.t += w.richtung * MENSCH_TEMPO * dt;
          if (w.t >= gang || w.t <= 0) {
            w.t = Math.max(0, Math.min(gang, w.t));
            w.richtung = -w.richtung;
            w.pause = MENSCH_PAUSE[0] + Math.random() * (MENSCH_PAUSE[1] - MENSCH_PAUSE[0]);
            // Im Stand abwechselnd Idle und Idle_Neutral — zwei Haltungen statt einer.
            w.ruhig = !w.ruhig;
            wechsle(w.ruhig ? clips.ruhig : clips.idle, 0.4);
          }
        }
      }
      if (!zuhoeren && gang > 0 && aus.t === 0) {
        // Lage entlang `blick` (0° = Nord = −Z, positiv nach links), Bodenhöhe aus dem Gelände.
        const b = THREE.MathUtils.degToRad(blick);
        const dx = -Math.sin(b) * w.t, dz = -Math.cos(b) * w.t;
        const eltern = g.parent!;
        const ep = eltern.getWorldPosition(new THREE.Vector3());
        if (wurzelY.current === null) wurzelY.current = ep.y;
        g.position.set(dx, hoeheAn(ep.x + dx, ep.z + dz) - wurzelY.current, dz);
        // Blick in Gehrichtung; im Stand zur Strasse (hin) bzw. zum Haus (zurück).
        g.rotation.y = b + (w.richtung < 0 && clips.aktiv === clips.walk ? Math.PI : 0);
      }
    }
    if (g && grenze.current) {
      // Beim Laden bleibt sie an, sonst fehlten ihre Programme beim ersten Wiedersehen. `tagesgang` setzt `visible` selbst.
      const ruht = ladezeit() !== null && g.getWorldPosition(_meldeV).distanceTo(kamera.position) > MENSCH_WEITE;
      grenze.current.ruhe(ruht);
      if (!tagesgang) g.visible = !ruht; else if (ruht) g.visible = false;
      if (ruht) { if (melde && !tag) melde(_meldeV.x, _meldeV.z); return; }
    }
    if (fussBeine) loeseFuesse(fussBeine, fuss.current);
    if (bewegt) aufnahme.current?.loese();
    mixer.update(Math.min(dt, 0.1));
    if (bewegt && p) aufnahme.current?.schritt(dt, clips.aktiv === clips.idle || clips.aktiv === clips.ruhig, p);
    if (fussBeine && FUESSE_AN && g && p) {
      const wp = g.getWorldPosition(_meldeV);
      const nah = Math.hypot(p.x - wp.x, p.z - wp.z) < BEWOHNER_FUSS_AB;
      if (nah || fuss.current.an > 0) {
        if (nah) sohle?.liesSchritt();
        setzeFuesse(fussBeine, scene, hoeheAn, fuss.current, dt, nah);
        if (nah) sohle?.setze(hoeheAn);
      }
    }
    if (g) stoff.current?.schritt(dt, g.position, g.rotation.y, STOFFGANG ? WETTER.aktuell : undefined);
    if ((GELENKE_AN || standhaltung || (LEBENDIG_AN && ortId === 'dorf-bursche')) && hg) stelleGelenke(scene, kamera.position);
    if (nahfigur && g) nahfigur.schritt(dt, g.getWorldPosition(_meldeV).distanceTo(kamera.position), LAGE.gespraech === ortId, GESPRAECHSNAH_AN && LAGE.gespraech === ortId ? LAGE.satz : null, p ? _blickV.set(p.x, p.y + 1.65, p.z) : undefined);
    if (schuerze.current && g) {
      // Nahbereich einschließlich Schatten. In der Ferne nur bei Sicht auf den Wirt.
      g.getWorldPosition(_meldeV);
      const abstand2 = _meldeV.distanceToSquared(kamera.position);
      // Bei weniger als einem Pixel Stoffhöhe bleibt die letzte Faltung am Körper.
      const pixelGrenze = .334 * size.height * viewport.dpr * kamera.projectionMatrix.elements[5] / 2;
      if (abstand2 < 120 ** 2 || (abstand2 <= pixelGrenze ** 2 && schuerzenBlick?.sichtbar(kamera, _meldeV))) {
        schuerze.current.passeAn();
      }
    }
    if (melde && g && !tag) { const wp = g.getWorldPosition(_meldeV); melde(wp.x, wp.z); }
  });
  return (
    <group ref={gruppe} rotation={[0, THREE.MathUtils.degToRad(blick), 0]}>
      <primitive object={scene} />
      <sprite material={marke} position={BEWOHNERZEICHEN_ANKER} scale={BEWOHNERZEICHEN_MASS} dispose={null} />
    </group>
  );
}

export type OrtsArt = 'zuflucht' | 'bewohner';
export interface Ortsmarke {
  /** D1786: eigene Reichweite in m und kein Zeichen in der Welt, für eine Tür, die am Bauwerk selbst zu sehen ist. */
  ab?: number; stumm?: boolean;
  tuer?: [number, number, number];
  id: string; art: OrtsArt; position: [number, number, number];
  /** D864: Bewohner mit eigenem Tagesablauf. */
  tag?: Bewohnergang;
  /** Figur aus der Menschenkette (D143) — Bewohner mit Modell statt Silhouette. */
  figur?: string;
  /** Blickrichtung in Grad wie `?absetzen=`. */
  blick?: number;
  /** Wegstück entlang `blick` in Metern (D146). */
  gang?: number;
  /** Laufzeitfarben je Slot (D146). */
  farben?: Partial<Record<RollenSlot, string>>;
  /** Tagesroutine (D177/D375): ID des Orts, zu dem der Bewohner abends geht. */
  abends?: string;
  abendweg?: [number, number][];
}

/**
 * D285 (`?umlicht=1`): Umgebungslicht aus dem eigenen Himmel. Eine Kopie der Himmelskugel und eine Bodenscheibe
 * im Hemisphären-Bodenton (Gegenlicht vom Gelände statt Himmel von unten) werden einmal je Stimmung in eine
 * PMREM-Karte gerendert und als `scene.environment` gesetzt. Die Hemisphäre bleibt mit 35 % für die eigenen
 * Shader, die keine Umgebungskarte lesen.
 */
function HimmelLicht({ s }: { s: Stimmung }) {
  const { gl, scene } = useThree();
  useEffect(() => {
    const werte = {
      zenit: s.zenit, horizont: s.horizont, dunst: s.nebel, sonne: s.sonne,
      sonnenstand: s.sonnenstand, kalender: s.kalender, scheibe: s.scheibe, hof: s.hof, wolken: s.wolken, klarverlauf: s.klarverlauf, mittagslicht: s.mittagslicht,
      atmosphaere: s.atmosphaere,
    };
    const himmel = baueHimmel(werte);
    setzeHimmel(himmel, werte);
    const boden = new THREE.Mesh(new THREE.CircleGeometry(400, 32).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(HEMIBODEN_MESSLAUF ?? s.hemiBoden ?? HEMI_BODEN).multiplyScalar(0.6), fog: false }));
    boden.position.y = -2;
    const fang = new THREE.Scene();
    fang.add(himmel, boden);
    const pmrem = new THREE.PMREMGenerator(gl);
    const karte = pmrem.fromScene(fang, 0.02, 0.1, 2000).texture;
    scene.environment = karte;
    scene.environmentIntensity = UMLICHT_STAERKE;
    console.info('[umlicht] Himmel als Umgebungslicht, Stärke', UMLICHT_STAERKE);
    return () => {
      if (scene.environment === karte) scene.environment = null;
      karte.dispose(); pmrem.dispose();
      himmel.geometry.dispose(); (himmel.material as THREE.Material).dispose();
      boden.geometry.dispose(); (boden.material as THREE.Material).dispose();
    };
  }, [gl, scene, s]);
  return null;
}

/**
 * Weg B (D265, `?hdri=1`): Himmelsfoto als Umgebungslicht. PMREM gefiltert, als `scene.environment`
 * für jedes Standardmaterial; die Hemisphäre bleibt mit einem Viertel als Grundlicht für die
 * eigenen Shader, die keine Umgebungskarte lesen. Sonne und Schatten bleiben, wie sie sind.
 */
function HdriLicht() {
  const { gl, scene } = useThree();
  useEffect(() => {
    let weg = false;
    const pmrem = new THREE.PMREMGenerator(gl);
    let karte: THREE.Texture | null = null;
    new HDRLoader().load('/himmel/alps_field_1k.hdr', (t) => {
      if (weg) { t.dispose(); return; }
      karte = pmrem.fromEquirectangular(t).texture;
      t.dispose();
      scene.environment = karte;
      scene.environmentIntensity = HDRI_STAERKE;
      console.info('[hdri] alps_field aktiv, Stärke', HDRI_STAERKE);
    });
    return () => { weg = true; if (scene.environment === karte) scene.environment = null; karte?.dispose(); pmrem.dispose(); };
  }, [gl, scene]);
  return null;
}

/**
 * Bauwerke aus der Blender-Szene (ADR-0006, Stufe 2).
 *
 * `tools/szenenexport.py` backt die prozeduralen Materialien und schreibt je Bauwerk bis zu
 * drei Dateien: `bauten` (Stein und Holz mit Grundfarbe, Rauheit, Normale als Bild), `gruen`
 * (Blattmassen mit Vertexfarbe; die Loecher rechnet der Shader mit demselben Rauschen wie
 * Blender) und `wasser`. Die Gruppe steht am Ursprung der Szene auf der Gelaendehoehe **vor**
 * der Terrasse (`h0`), weil der Export alle Hoehen darauf bezogen hat; die Terrasse selbst
 * kennt das Hoehenfeld ueber das Register (`bauwerke.ts`).
 *
 * Silhouettenlicht wie alles andere; Wind nicht (die Dateien sind keine Instanzen, und das
 * Windattribut fehlt). Jede Datei hat ihre eigene Suspense-Grenze (G-134).
 */
const BAUWERK_NEUBEWERTUNG = 100;
const FERNHANG_AN = typeof location === 'undefined' || new URLSearchParams(location.search).get('fernhang') !== '0';

const Bauwerke = memo(function Bauwerke({ rand, ziel, feld, tageszeit }: {
  tageszeit: number;
  rand: { farbe: string; staerke: number };
  feld: HoehenFeld;
  ziel: React.RefObject<THREE.Object3D | null>;
}) {
  const hoeheAn = feld.hoehe;
  const szene = useThree(zustand => zustand.scene);
  const [sichtbar, setzeSichtbar] = useState<Bauwerk[]>([]);
  const freigabe = useMemo(() => ORTSFREIGABE_AN ? new Ortsfreigabe<Bauwerk>(szene, BAUWERK_LADE_RADIUS, setzeSichtbar) : null, [szene]);
  const letzte = useRef(new THREE.Vector2(NaN, NaN));
  useFrame(() => {
    const p = ziel.current?.position;
    if (!p || Math.hypot(letzte.current.x - p.x, letzte.current.y - p.z) < BAUWERK_NEUBEWERTUNG) return;
    letzte.current.set(p.x, p.z);
    const nah = sichtbareBauwerke(p.x, p.z);
    if (PROGRAMMVORLAUF_AN) erwarteStartgruen(szene, nah.filter(b => b.dateien.includes('gruen')).map(b => b.name));
    if (bauteile.erwartet === Infinity) bauteile.erwartet = nah.reduce((n, b) => n + b.dateien.length, 0);
    if (freigabe) freigabe.wechsle(nah, p.x, p.z); else setzeSichtbar(nah);
  });
  return (
    <>
      {sichtbar.map(b => (
        <group key={b.name} userData={{ bauwerk: b.name }} position={[b.ursprung.x, bauwerkHoehe(b, hoeheAn), b.ursprung.z]}>
          {WEIHER_AN && b.dateien.includes('bauten') && (
            <Suspense fallback={null}><BauwerkWeiher bauwerk={b} hoeheAn={hoeheAn} /></Suspense>
          )}
          {b.dateien.map(teil => (
            <Suspense key={teil} fallback={null}>
              {teil === 'wasser'
                ? (istAus('becken') ? null : <BauwerkWasser bauwerk={b} tageszeit={tageszeit} />)
                : teil === 'bergruecken' || teil === 'fernhang' ? (STIMMUNG_MESSLAUF === STIMMUNG.zielbildfels
                  && teil === (FERNHANG_AN && b.dateien.includes('fernhang') ? 'fernhang' : 'bergruecken')
                  && <BauwerkFernruecken bauwerk={b} teil={teil} />)
                : teil === 'boden' ? <BauwerkBoden bauwerk={b} feld={feld} />
                : teil === 'efeu' ? null /* Einzelhäuser laden ihre Instanzen mit den Hüllen in Hausmodell. */
                : teil === 'schatten' ? <BauwerkSchatten bauwerk={b} />
                : teil === 'bueschel' || teil === 'baeume' || teil === 'zweige' ? (SCAN_BAEUME_AN && !istAus('kronen') && teil === (KRONENDICHT_AN && b.dateien.includes('zweige') ? 'zweige' : SCAN_BUESCHEL_AN && b.dateien.includes('bueschel') ? 'bueschel' : 'baeume') && <BauwerkBaeume bauwerk={b} teil={teil} hoehe={bauwerkHoehe(b, hoeheAn)} />)
                : teil === 'pflanzen' ? (istAus('pflanzen') ? null : <BauwerkPflanzen bauwerk={b} hoehe={bauwerkHoehe(b, hoeheAn)} />)
                : <Bauwerkteil bauwerk={b} teil={teil} rand={rand} feld={feld} ziel={ziel} />}
              <BauteilDa />
            </Suspense>
          ))}
        </group>
      ))}
    </>
  );
});

/**
 * Höhe der Bauwerksgruppe. Szenenbau: `h0` aus dem Terrainexport. Zielbild-Szene (D448): so, dass die Terrasse des
 * Renders (`boden.zt`) auf der Terrasse des Spiels liegt — beide Gelände kommen aus verschiedenen Exporten, und eine
 * Mauer, die 20 cm schwebt oder versinkt, ist im Spiel sofort zu sehen.
 */
function bauwerkHoehe(b: Bauwerk, hoeheAn: (x: number, z: number) => number): number {
  if (!b.boden) return b.h0;
  return hoeheAn(b.ursprung.x + b.boden.mitte.x, b.ursprung.z - b.boden.mitte.y) - b.boden.zt;
}

/** Die vier komponierten Horizonte des Blender-Bilds stehen in ihren Szenenmetern.
 * Außerhalb des Hofs blenden sie vor Erreichen der Kulissen in das echte Fernland über. */
function BauwerkFernruecken({ bauwerk, teil }: { bauwerk: Bauwerk; teil: 'bergruecken' | 'fernhang' }) {
  const { scene } = useGLTF(bauwerkPfad(bauwerk, teil));
  const material = useMemo(() => new THREE.MeshBasicMaterial({
    vertexColors: true, toneMapped: false, fog: false, transparent: true,
    // Der Szenenabgleich und ACES wirken im Schlussbild auch auf die gebackenen Farbtöne.
    color: new THREE.Color(.70, .61, .53),
  }), []);
  const objekt = useMemo(() => {
    const klon = scene.clone(true);
    klon.traverse(o => {
      if (!(o instanceof THREE.Mesh)) return;
      material.map = (o.material as THREE.MeshStandardMaterial).map ?? null;
      if (teil === 'fernhang' && material.map) {
        // DOP20 im Atlas des vordersten Kamms. Dunkle Waldgruppen heben
        // sich über die Wiesen. Die drei weißen Fernstreifen bleiben unverformt.
        material.onBeforeCompile = shader => {
          shader.vertexShader = 'uniform sampler2D uHang; varying float vHangTiefe; varying vec2 vHangOrt;\n' + shader.vertexShader
            .replace('#include <begin_vertex>', `#include <begin_vertex>
              float wald = 1. - smoothstep(.042, .12, textureLod(uHang, vMapUv, 1.).g);
              transformed.y += wald * (7.5 + 2.5 * sin(position.z * .83 + position.x * .27));
              vHangTiefe = length(position.xz); vHangOrt = position.xz;
            `);
          shader.uniforms.uHang = { value: material.map };
          shader.fragmentShader = 'varying float vHangTiefe; varying vec2 vHangOrt;\n' + shader.fragmentShader
            .replace('#include <color_fragment>', `#include <color_fragment>
              float tal = smoothstep(115., 900., vHangTiefe);
              diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.19, .20, .195), .34 * tal);
              ${MULDENSTOFF_AN ? `// D755: Wie im Zielbild wird das Tal nach unten dunkler und wärmer, darüber hellt der Dunst auf. Wolkenlücken legen weiche Lichtflecken darauf.
              float fernhell = dot(diffuseColor.rgb, vec3(.3, .59, .11)), ferne = smoothstep(150., 1100., vHangTiefe);
              float luecke = .5 + .5 * sin(vHangOrt.x * .017 + 1.3 * sin(vHangOrt.y * .011)) * sin(vHangOrt.y * .023 + 1.1);
              diffuseColor.rgb = mix(fernhell, .165, .35) * mix(vec3(.80, .58, .22) * mix(.72, 1.25, luecke), vec3(.92, .78, .54), ferne);` : ''}
            `);
        };
        material.customProgramCacheKey = () => 'fernhang-dop-755';
      }
      o.material = material;
    });
    return klon;
  }, [scene, material, teil]);
  useFrame(({ camera }) => {
    const abstand = Math.hypot(camera.position.x - bauwerk.ursprung.x, camera.position.z - bauwerk.ursprung.z);
    material.opacity = 1 - THREE.MathUtils.smoothstep(abstand, 55, 125);
    objekt.visible = material.opacity > 0;
  });
  useEffect(() => () => material.dispose(), [material]);
  return <primitive object={objekt} />;
}

/**
 * Boden aus dem Zielbild (D448, `tools/bodenexport.py`): Scan-Mischmaterial des Renders als Farbe, Normale und
 * Rauheit gebacken, auf einem 25-cm-Raster. Darunter schneidet `BODEN_LOCH` den Spielboden aus; die äusseren 6 m
 * blenden mit Rauschtransparenz (alphaHash, keine Sortierung) über dem Spielboden aus, 2 cm darüber.
 */
function BauwerkBoden({ bauwerk, feld }: { bauwerk: Bauwerk; feld: HoehenFeld }) {
  const { scene } = useGLTF(bauwerkPfad(bauwerk, 'boden'));
  const ortlicht = useOrtlicht(bauwerk, bauwerkHoehe(bauwerk, feld.hoehe));
  const b = bauwerk.boden!;
  const rand = Math.min(b.radius, (bauwerk.name === ZIELORT?.laufzeit.modellgruppe ? ZIELORT.laufzeit.bodenrand : undefined) ?? 6);
  const { objekt, geometrien, materialien } = useMemo(() => {
    const klon = scene.clone(true);
    const geometrien: THREE.BufferGeometry[] = [];
    const materialien: THREE.Material[] = [];
    klon.updateMatrixWorld(true);
    klon.traverse(o => {
      if (!(o instanceof THREE.Mesh)) return;
      if (BODENVERBUND_AN) {
        const geometrie = passeBodenSaumAn(o, bauwerk, feld, b.radius - rand);
        o.geometry = geometrie;
        geometrien.push(geometrie);
      }
      o.receiveShadow = true; o.castShadow = false;
      const m = (o.material as THREE.MeshStandardMaterial).clone();
      materialien.push(m);
      m.alphaHash = true; m.metalness = 0;
      if (bauwerk.name === 'felsmulde' && STIMMUNG_MESSLAUF === STIMMUNG.zielbildfels) {
        // Im Scan-Boden sind grüne Halme und Moos gelbbraun unter dem tiefen warmen Sonnenlicht.
        m.color.multiply(new THREE.Color(.91, 1.08, .96));
      }
      const innen = 1 - rand / b.radius;
      m.onBeforeCompile = sh => {
        sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>',
          `#include <map_fragment>
  vec2 randOrt = (vMapUv * 2.0 - 1.0) * ${b.radius.toFixed(4)};
  float randLage = clamp((length(randOrt) / ${b.radius.toFixed(4)} - ${innen.toFixed(4)}) /
    max(1.0 - ${innen.toFixed(4)}, 0.0001), 0.0, 1.0);
  // Das Loch unter dem deckenden Kern bleibt abgedeckt. Die Modulation
  // verschwindet an beiden Grenzen und zeichnet sich nur im Übergang ab.
  float quer = dot(randOrt, vec2(-0.29, 0.51));
  float vm = dot(randOrt, vec2(0.43, 0.31));
  float saum = 0.62 * sin(vm + 0.8 * sin(quer)) + 0.38 * sin(quer * 1.7);
  ${BODENVERBUND_AN ? `
  // Moosfahnen und Streu aus dem Backbild laufen unterschiedlich weit
  // über. Der deckende Kern und der transparente Außenrand behalten ihre Deckung.
  float wachstum = clamp((diffuseColor.g - diffuseColor.r) * 8.0, -.42, .42);
  saum = clamp(saum * .71 - wachstum + .15 * sin(vm * 3.1 - quer), -1.0, 1.0);
  ` : ''}
  randLage += saum * ${BODENVERBUND_AN ? '2.25' : '1.25'} * randLage * (1.0 - randLage);
  diffuseColor.a *= 1.0 - smoothstep(0.0, 1.0, clamp(randLage, 0.0, 1.0));`);
      };
      m.customProgramCacheKey = () => `brachland-zielboden-rand-${b.radius}-${rand}`;
      zielbodenfein(m);
      if (UFERLICHT_AN && bauwerk.name === 'felsmulde') uferlicht(m);
      ortlicht?.(m);
      o.material = m;
    });
    klon.position.y = 0.02;
    return { objekt: klon, geometrien, materialien };
  }, [scene, b.radius, rand, bauwerk, feld, ortlicht]);
  // D943: Der gezeichnete Boden liegt bis 20 cm über dem Gelände. Füsse, Wolf und Warnzeichen stehen auf ihm, nicht darin.
  useLayoutEffect(() => {
    const flaechen: THREE.BufferGeometry[] = [];
    objekt.updateWorldMatrix(true, true);
    objekt.traverse(o => { if (o instanceof THREE.Mesh) flaechen.push(trittnetz(o.geometry, o.matrixWorld)); });
    return trittflaeche(feld).anmelden(flaechen, true);
  }, [objekt, feld]);
  useEffect(() => () => {
    for (const geometrie of geometrien) geometrie.dispose();
    for (const material of materialien) material.dispose();
  }, [geometrien, materialien]);
  useEffect(() => {
    // Loch: so weit, wie der Boden deckend ist (Rand 6 m bleibt über dem Spielboden)
    BODEN_LOCH.value.set(bauwerk.ursprung.x + b.mitte.x, bauwerk.ursprung.z - b.mitte.y, b.radius - rand, 0);
    return () => { BODEN_LOCH.value.set(0, 0, 0, 0); };
  }, [bauwerk, b, rand]);
  return <primitive object={objekt} />;
}

/** Bringt den transparenten Saum auf dieselbe Dreiecksfläche wie den Spielboden.
 * Im deckenden Inneren bleibt das Gelände aus dem Render samt seinen Anschlüssen. */
function passeBodenSaumAn(netz: THREE.Mesh, bauwerk: Bauwerk, feld: HoehenFeld, innen: number): THREE.BufferGeometry {
  const b = bauwerk.boden!;
  const geo = netz.geometry.clone();
  const quelle = geo.getAttribute('position');
  const altNormale = geo.getAttribute('normal');
  const position = new THREE.Float32BufferAttribute(new Float32Array(quelle.count * 3), 3);
  const gewichte = new Float32Array(quelle.count);
  const hoehe = bauwerkHoehe(bauwerk, feld.hoehe);
  const zurueck = netz.matrixWorld.clone().invert();
  const punkt = new THREE.Vector3();
  for (let i = 0; i < quelle.count; i++) {
    punkt.fromBufferAttribute(quelle, i).applyMatrix4(netz.matrixWorld);
    const abstand = Math.hypot(punkt.x - b.mitte.x, punkt.z + b.mitte.y);
    const gewicht = THREE.MathUtils.smoothstep(abstand, Math.max(0, innen - 3), innen);
    gewichte[i] = gewicht;
    if (gewicht > 0) {
      const spielhoehe = hoeheAufFlaeche(feld, punkt.x + bauwerk.ursprung.x, punkt.z + bauwerk.ursprung.z) - hoehe;
      punkt.y = THREE.MathUtils.lerp(punkt.y, spielhoehe, gewicht);
    }
    punkt.applyMatrix4(zurueck);
    position.setXYZ(i, punkt.x, punkt.y, punkt.z);
  }
  geo.setAttribute('position', position);
  geo.deleteAttribute('normal');
  geo.computeVertexNormals();
  if (altNormale) {
    const norm = geo.getAttribute('normal'), neu = new THREE.Vector3();
    for (let i = 0; i < norm.count; i++) {
      if (gewichte[i] >= 1) continue;
      punkt.fromBufferAttribute(altNormale, i);
      neu.fromBufferAttribute(norm, i);
      punkt.lerp(neu, gewichte[i]).normalize();
      norm.setXYZ(i, punkt.x, punkt.y, punkt.z);
    }
  }
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

/** Scan-Büschel fassen viele unterschiedlich geneigte Blätter auf einer Fläche zusammen.
 * Gegen- und Streulicht kommen aus derselben Sonne wie die übrige Szene. Der Schattendurchlass
 * wird je Büschel im Atlas gewählt und bleibt so bei Kamerabewegung ortsfest. */
function scanBlattlicht(material: THREE.MeshStandardMaterial) {
  material.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
        normal = normalize(vNormal);`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        #if NUM_DIR_LIGHTS > 0
          vec3 sonne = directionalLights[0].direction;
          float ruecklicht = max(-dot(normal, sonne), 0.0);
          float streiflicht = 1.0 - abs(dot(normal, sonne));
          vec2 kachel = floor(vMapUv * 16.0);
          float streuung = 0.62 + 0.26 * fract(dot(kachel, vec2(0.361, 0.723)));
          float durchlass = streuung * (0.11 + 0.28 * ruecklicht + 0.17 * streiflicht);
          // D744: Nach der Lichtschleife trägt directLight die Sonne samt Schatten. Ohne ihn leuchtete auch das Kroneninnere.
          reflectedLight.directDiffuse += diffuseColor.rgb * ${KRONENLICHT_AN ? '(NUM_DIR_LIGHTS == 1 ? directLight.color : directionalLights[0].color)' : 'directionalLights[0].color'} * durchlass;
        #endif`);
  };
  material.customProgramCacheKey = () => 'fels-scan-bueschel-licht-744';
  const tiefe = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: material.map });
  tiefe.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <alphatest_fragment>', `
      #include <alphatest_fragment>
      vec2 gruppe = floor(vMapUv * 16.0);
      if (fract(0.7548777 * gruppe.x + 0.5698403 * gruppe.y) > 0.46) discard;`);
  };
  tiefe.customProgramCacheKey = () => 'fels-scan-bueschel-schatten';
  return tiefe;
}

/** Die Scan-Stämme und -Kronen teilen Netze und Texturen über alle Lagen des Zielbilds. */
function BauwerkBaeume({ bauwerk, teil, hoehe }: { bauwerk: Bauwerk; teil: 'bueschel' | 'baeume' | 'zweige'; hoehe: number }) {
  const ortlicht = useOrtlicht(bauwerk, hoehe);
  const { scene } = useGLTF(bauwerkPfad(bauwerk, teil));
  const bueschel = teil !== 'baeume';
  useFrame(({ clock }) => { if (teil === 'zweige') KRONENZEIT.value = clock.elapsedTime; });
  const { objekt, tiefen, kopien } = useMemo(() => {
    const kopien = new Map<THREE.MeshStandardMaterial, THREE.MeshStandardMaterial>();
    const kopie = (m: THREE.MeshStandardMaterial) => {
      if (!kopien.has(m)) kopien.set(m, m.clone());
      return kopien.get(m)!;
    };
    const klon = scene.clone(true);
    const tiefen = new Map<THREE.Material, THREE.MeshDepthMaterial>();
    if (LICHTUNG_AN && bauwerk.name === 'felsmulde') {
      const netze: THREE.InstancedMesh[] = [];
      klon.traverse(o => { if (o instanceof THREE.InstancedMesh) netze.push(o); });
      const fuesse = new Map<THREE.Object3D | null, THREE.Vector3>();
      for (const n of netze) if (!Array.isArray(n.material) && /^island_tree_\d+-Holz$/.test(n.material.name)) fuesse.set(n.parent, stammfuss(n.geometry));
      for (const n of netze) { const f = fuesse.get(n.parent); if (f) lichteBaeume(n, f, bauwerk.ursprung); }
    }
    klon.traverse(o => {
      if (!(o instanceof THREE.Mesh)) return;
      o.castShadow = true;
      o.receiveShadow = true;
      if (o instanceof THREE.InstancedMesh) o.computeBoundingSphere();
      o.material = Array.isArray(o.material) ? o.material.map(kopie) : kopie(o.material);
      for (const m of (Array.isArray(o.material) ? o.material : [o.material]) as THREE.MeshStandardMaterial[]) {
        if (m.transparent || m.alphaTest > 0 || /leaves/i.test(m.name)) {
          m.transparent = false;
          m.alphaTest = Math.max(m.alphaTest, 0.5);
          m.depthWrite = true;
          m.side = THREE.DoubleSide;
          if (bueschel) {
            const tiefe = tiefen.get(m) ?? (teil === 'zweige' ? kronenzweig(m) : scanBlattlicht(m));
            tiefen.set(m, tiefe);
            o.customDepthMaterial = tiefe;
          }
        }
      }
    });
    for (const m of kopien.values()) ortlicht?.(m, m.alphaTest > 0 ? 'krone' : 'fest');
    if (KAMERAFREI_AN) for (const m of kopien.values()) if (m.alphaTest > 0) mitKameralaub(m);
    gibKampfsicht(klon);
    return { objekt: klon, tiefen, kopien };
  }, [scene, teil, bueschel, ortlicht, bauwerk]);
  useEffect(() => () => {
    for (const tiefe of tiefen.values()) tiefe.dispose();
    for (const m of kopien.values()) m.dispose();
  }, [tiefen, kopien]);
  return <primitive object={objekt} />;
}

/**
 * Schattenhülle (D464, `tools/schattenhuelle.mjs`): grobe Kopie der grossen Körper, die an ihrer Stelle den Schatten
 * wirft. Die eigene Ebene hält die Hülle aus Hauptbild, Tiefenpass und Spiegelung heraus.
 */
function BauwerkSchatten({ bauwerk }: { bauwerk: Bauwerk }) {
  const { scene } = useGLTF(bauwerkPfad(bauwerk, 'schatten'));
  const objekt = useMemo(() => {
    const klon = scene.clone(true);
    klon.traverse(o => {
      if (!(o instanceof THREE.Mesh)) return;
      o.layers.set(SCHATTENHUELLEN_EBENE);
      o.castShadow = true; o.receiveShadow = false;
    });
    return klon;
  }, [scene]);
  return <primitive object={objekt} />;
}

/**
 * Pflanzen des Zielbilds (D448, `tools/pflanzenexport.py`): Poly-Haven-Scans (Gras, Kraut, Farn, Nessel, Efeu …) mit
 * ihren Lagen als GPU-Instanzen (`EXT_mesh_gpu_instancing` → `InstancedMesh`). Blätter mit Alphatest und beidseitig,
 * Schatten werfend; ein Klon je Szene, Materialien geteilt.
 */
function BauwerkPflanzen({ bauwerk, hoehe }: { bauwerk: Bauwerk; hoehe: number }) {
  const ortlicht = useOrtlicht(bauwerk, hoehe);
  const { scene } = useGLTF(bauwerkPfad(bauwerk, 'pflanzen'));
  const camera = useThree(st => st.camera);
  const { objekt, felder, nachAbstand, buende, kopien } = useMemo(() => {
    const gruppe = new THREE.Group();
    const kopien = new Map<THREE.MeshStandardMaterial, THREE.MeshStandardMaterial>();
    function blatt(basis: THREE.MeshStandardMaterial) {
      const vorhanden = kopien.get(basis);
      if (vorhanden) return vorhanden;
      const m = basis.clone();
      m.side = THREE.DoubleSide;
      if (m.transparent || m.alphaTest > 0 || m.map) { m.transparent = false; m.alphaTest = Math.max(m.alphaTest, 0.5); m.depthWrite = true; }
      if (basis.name === 'Laubstreu') laubumriss(m);
      // D755: Zwischen dichtem Efeulaub kommt wenig Himmelslicht an, im Schatten steht er deshalb fast schwarz. In der Sonne
      // bleibt er grün. Gemessen am Zielbild im Schatten 28/24/16.
      if (MULDENSTOFF_AN && bauwerk.name === 'felsmulde' && basis.name.startsWith('Efeu')) {
        m.color.multiply(new THREE.Color(.92, .80, .84));
        m.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <aomap_fragment>', '#include <aomap_fragment>\n  reflectedLight.indirectDiffuse *= vec3(' + (RUECKSTRAHL_AN ? '1.44, 1.56, 1.12' : '.52, .43, .80') + ');'); };
        m.customProgramCacheKey = () => 'efeu-755';
      }
      if (basis.name.startsWith('Efeu')) {
        // D1087: Der Tiefenversatz der Sonne (0,56 m) ist größer als der Abstand des Laubs zur Mauer: Sonne von hinten schien durch
        // die Mauer und stand als helle Punkte im Efeu. Er wirft selbst keinen Schatten, darum genügen hier 6 cm.
        const davor = m.onBeforeCompile, schl = m.customProgramCacheKey;
        m.onBeforeCompile = (sh, gl) => {
          davor.call(m, sh, gl);
          sh.vertexShader = sh.vertexShader.replace('#include <shadowmap_vertex>', `#include <shadowmap_vertex>
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
  vDirectionalShadowCoord[ 0 ].z += ${(Math.max(0, SCHATTENVERSATZ - .06) / SCHATTENFERNE).toFixed(8)} * vDirectionalShadowCoord[ 0 ].w;
#endif`);
        };
        m.customProgramCacheKey = () => schl.call(m) + '-wandschatten';
      }
      ortlicht?.(m, basis.name.startsWith('Efeu') ? 'blatt' : 'halm');
      kopien.set(basis, m);
      return m;
    }
    const felder: { mesh: THREE.InstancedMesh; mitte: THREE.Vector3; kugeln: THREE.Sphere[]; anzahl: number; basis: Float32Array; orte: Float64Array; reihenfolge: Uint32Array; belegung: Uint32Array; abstand2: Float64Array; sortiert: boolean; entfernung: number; rang: number }[] = [];
    // D1851: je Pflanze ein Netz statt eines je Feld; die Felder rechnen weiter Ausdünnung und Folge.
    const buendeln = PFLANZENBUND_AN && bauwerk.name === 'felsmulde', buende: { netz: THREE.InstancedMesh; felder: Set<THREE.InstancedMesh>; start: Map<THREE.InstancedMesh, number>; nummern: Uint32Array; folge: (n: Uint32Array, zahl: number) => void }[] = [];
    scene.updateMatrixWorld(true);
    const m4 = new THREE.Matrix4(), p = new THREE.Vector3();
    scene.traverse(o => {
      if (!(o instanceof THREE.Mesh)) return;
      const material = Array.isArray(o.material) ? o.material.map(blatt) : blatt(o.material);
      if (!(o instanceof THREE.InstancedMesh)) {   // Efeu und Laubstreu: ein Netz, keine Lagen
        const k = o.clone(); k.material = material; k.matrixAutoUpdate = false; k.matrix.copy(o.matrixWorld); k.castShadow = false; k.receiveShadow = true; gruppe.add(k); return;
      }
      // D450: Lagen in 12-m-Felder teilen — ein InstancedMesh über 60 m wird nie verworfen, Felder ausserhalb des Bildes schon
      const je = new Map<string, number[]>();
      for (let i = 0; i < o.count; i++) {
        o.getMatrixAt(i, m4); p.setFromMatrixPosition(m4.premultiply(o.matrixWorld));
        const schl = `${Math.floor(p.x / FELD_PFLANZEN)},${Math.floor(p.z / FELD_PFLANZEN)}`;
        (je.get(schl) ?? je.set(schl, []).get(schl)!).push(i);
      }
      const ab = felder.length;
      for (const idx of je.values()) {
        // gemischt, damit eine gekürzte Anzahl (Ferne) gleichmässig ausdünnt statt eine Ecke zu leeren
        for (let k = idx.length - 1; k > 0; k--) { const j = (k * 7919 + 13) % (k + 1); [idx[k], idx[j]] = [idx[j], idx[k]]; }
        const feld = new THREE.InstancedMesh(o.geometry, material, idx.length);
        // Die GPU-Matrizen sind Float32. Nur die drei Koordinaten für die
        // bisherige Sortierung brauchen die volle Genauigkeit der Weltmatrix.
        const orte = new Float64Array(idx.length * 3);
        idx.forEach((i, k) => {
          o.getMatrixAt(i, m4);
          m4.premultiply(o.matrixWorld);
          p.setFromMatrixPosition(m4).toArray(orte, 3 * k);
          feld.setMatrixAt(k, m4);
        });
        const basis = new Float32Array(feld.instanceMatrix.array);
        const reihenfolge = Uint32Array.from(idx, (_, i) => i);
        feld.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        feld.computeBoundingSphere(); feld.castShadow = false; feld.receiveShadow = true;   // kleine Pflanzen werfen keinen Schatten (Schattenpass ×2)
        const kugeln = [feld.boundingSphere!];
        if (FELS_BILDTAKT_AN) {
          // Die gekürzten Stufen zeichnen jeweils den Anfang der gemischten Basisfolge.
          for (const teiler of [3, 8]) {
            feld.count = Math.ceil(idx.length / teiler);
            feld.boundingSphere = new THREE.Sphere();
            feld.computeBoundingSphere();
            kugeln.push(feld.boundingSphere);
          }
          feld.count = idx.length;
          feld.boundingSphere = kugeln[0]!;
        }
        if (FELDSICHT_AN && !buendeln) pruefeFeld(feld);
        if (!buendeln) gruppe.add(feld);
        felder.push({ mesh: feld, kugeln, mitte: feld.boundingSphere!.center.clone(), anzahl: idx.length, basis, orte, reihenfolge, belegung: reihenfolge.slice(), abstand2: new Float64Array(idx.length), sortiert: false, entfernung: 0, rang: felder.length });
      }
      if (buendeln && o.count) {
        const meine = felder.slice(ab), netz = new THREE.InstancedMesh(o.geometry, material, o.count), basis = new Float32Array(o.count * 16), start = new Map<THREE.InstancedMesh, number>();
        let n = 0; for (const f of meine) { start.set(f.mesh, n); basis.set(f.basis, n * 16); n += f.anzahl; }
        netz.instanceMatrix.array.set(basis); netz.instanceMatrix.setUsage(THREE.DynamicDrawUsage); netz.computeBoundingSphere();
        netz.name = 'Pflanzenbund'; netz.castShadow = false; netz.receiveShadow = true; gruppe.add(netz);
        buende.push({ netz, felder: new Set(meine.map(f => f.mesh)), start, nummern: new Uint32Array(o.count), folge: buendleFelder(netz, basis).folge });
      }
    });
    if (MULDENSTOFF_AN && bauwerk.name === 'felsmulde') {
      const boden: THREE.Vector3[] = [];
      for (const { mesh } of felder) for (let i = 0; i < mesh.count; i++) { mesh.getMatrixAt(i, m4); boden.push(new THREE.Vector3().setFromMatrixPosition(m4)); }
      const m = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: .8 });
      const blueten = baueMargeriten(boden, bauwerk.ursprung, m);
      kopien.set(m, m); gruppe.add(blueten);
    }
    if (KAMERAFREI_AN) for (const m of kopien.values()) mitKameralaub(m);
    gibKampfsicht(gruppe, m => !m.name.startsWith('Efeu'));
    return { objekt: gruppe, felder, nachAbstand: [...felder], buende, kopien };
  }, [scene, ortlicht]);
  useEffect(() => () => { for (const b of buende) b.netz.dispose(); }, [buende]);
  useEffect(() => () => { for (const m of kopien.values()) m.dispose(); }, [kopien]);
  // Ferne: ab 18 m auf ein Drittel ausgedünnt, ab 35 m ein Achtel — Halme sind dort kleiner als ein Pixel
  const letzte = useRef(new THREE.Vector3(Infinity, 0, 0));
  const welt = useRef(new THREE.Vector3());
  const ort = useRef(new THREE.Vector3());
  const matrix = useRef(new THREE.Matrix4());
  const invers = useRef(new THREE.Matrix4());
  useFrame(() => {
    if (letzte.current.distanceToSquared(camera.position) < 1) return;
    letzte.current.copy(camera.position);
    // D464: Pflanzenfelder ab Rang 1 von nah nach fern, in den vollen Nahfeldern
    // auch die Lagen von vorn nach hinten. Seit D1480 folgt der Boden erst danach.
    // Beim ersten Bild ist die Ortsgruppe noch nicht durch den Renderer aktualisiert.
    // Sonst bleiben selbst nahe Uferpflanzen bis zur ersten Bewegung in der Fernstufe.
    objekt.updateWorldMatrix(true, false);
    const lokal = welt.current.copy(camera.position).applyMatrix4(invers.current.copy(objekt.matrixWorld).invert());
    for (const f of felder) {
      const d = f.mitte.distanceTo(lokal);
      const voll = d < 18;
      f.mesh.count = voll ? f.anzahl : d < 35 ? Math.ceil(f.anzahl / 3) : Math.ceil(f.anzahl / 8);
      if (FELS_BILDTAKT_AN) f.mesh.boundingSphere = f.kugeln[voll ? 0 : d < 35 ? 1 : 2]!;
      f.entfernung = d;
      if (!voll && !f.sortiert) continue;
      if (voll) {
        for (let i = 0; i < f.anzahl; i++) f.abstand2[i] = ort.current.fromArray(f.orte, i * 3).distanceToSquared(lokal);
        f.reihenfolge.sort((x, y) => f.abstand2[x] - f.abstand2[y] || x - y);
      }
      let erster = f.anzahl, letzter = -1;
      for (let i = 0; i < f.anzahl; i++) {
        const quelle = voll ? f.reihenfolge[i] : i;
        if (f.belegung[i] === quelle) continue;
        f.belegung[i] = quelle;
        f.mesh.setMatrixAt(i, matrix.current.fromArray(f.basis, quelle * 16));
        erster = Math.min(erster, i);
        letzter = i;
      }
      f.sortiert = voll;
      if (letzter >= 0) {
        const puffer = f.mesh.instanceMatrix;
        // Außerhalb des Sichtfelds kann eine frühere Änderung noch ausstehen.
        const offen = puffer.updateRanges[0];
        const ab = Math.min(erster * 16, offen?.start ?? Infinity);
        const bis = Math.max((letzter + 1) * 16, offen ? offen.start + offen.count : 0);
        puffer.clearUpdateRanges();
        puffer.addUpdateRange(ab, bis - ab);
        puffer.needsUpdate = true;
      }
    }
    nachAbstand.sort((a, b) => a.entfernung - b.entfernung || a.rang - b.rang)
      .forEach((f, i) => { f.mesh.renderOrder = 1 + i * 1e-4; });
    for (const b of buende) {
      let n = 0, rang = Infinity;
      for (const f of nachAbstand) if (b.felder.has(f.mesh)) {
        const start = b.start.get(f.mesh)!; rang = Math.min(rang, f.mesh.renderOrder);
        for (let i = 0; i < f.mesh.count; i++) b.nummern[n++] = start + f.belegung[i];
      }
      b.netz.renderOrder = rang; b.folge(b.nummern, n);
    }
  }, .75);
  return <primitive object={objekt} />;
}
/** Kantenlänge der Pflanzenfelder in Metern (D450). */
const FELD_PFLANZEN = 12;

/**
 * Stauweiher (D268, `world/weiher.ts`): nur für Bauwerke mit einem Objekt `Wehr`. Teilt sich die
 * geladene `bauten`-Datei mit `Bauwerkteil` (drei cached je Pfad) und verändert sie nicht.
 */
function BauwerkWeiher({ bauwerk, hoeheAn }: { bauwerk: Bauwerk; hoeheAn: (x: number, z: number) => number }) {
  const { scene } = useGLTF(bauwerkPfad(bauwerk, 'bauten'));
  const material = useMemo(() => baueWasserMaterial(false, false, 'weiher'), []);
  useWasserUmgebung(material);
  const weiher = useMemo(() => {
    scene.updateMatrixWorld(true);
    const wehr = scene.getObjectByName('Wehr');
    if (!wehr) return null;
    const box = new THREE.Box3().setFromObject(wehr);
    const { x: ox, z: oz } = bauwerk.ursprung;
    // Gruppenraum: Welt minus Ursprung und `h0` (die Gruppe steht dort, siehe `Bauwerke`).
    const w = baueWeiher(box, (x, z) => hoeheAn(x + ox, z + oz) - bauwerk.h0);
    if (w) console.info(`[weiher] ${bauwerk.name}: Spiegel ${(w.spiegel + bauwerk.h0).toFixed(2)} m, ${w.zellen} Zellen`);
    return w;
  }, [scene, bauwerk, hoeheAn]);
  useEffect(() => () => { weiher?.geometrie.dispose(); material.dispose(); }, [weiher, material]);
  // D280: Spiegelebene anmelden (Welt: Gruppenraum + Ursprung + h0).
  useEffect(() => {
    if (!weiher || !GEWAESSER_ECHT) return;
    weiher.geometrie.computeBoundingSphere();
    const k = weiher.geometrie.boundingSphere!;
    return meldeSpiegelflaeche({ x: k.center.x + bauwerk.ursprung.x, z: k.center.z + bauwerk.ursprung.z,
      hoehe: weiher.spiegel + bauwerk.h0, radius: k.radius });
  }, [weiher, bauwerk]);
  return weiher ? <mesh geometry={weiher.geometrie} material={material} renderOrder={1} /> : null;
}

function Bauwerkteil({ bauwerk, teil, rand, feld, ziel }: {
  ziel: React.RefObject<THREE.Object3D | null>;
  bauwerk: Bauwerk; teil: 'bauten' | 'gruen'; rand: { farbe: string; staerke: number };
  feld: HoehenFeld;
}) {
  const hoeheAn = feld.hoehe;
  const { scene, parser } = useGLTF(bauwerkPfad(bauwerk, teil));
  /** D1817: Die Ruten der Wehrweiden setzen am Astholz an, das in der anderen Datei liegt. Sonst dieselbe Datei, damit der Hook immer läuft. */
  const holzszene = useGLTF(bauwerkPfad(bauwerk, weidenholzteil(bauwerk.name, teil))).scene;
  const hauptkamera = useThree(zustand => zustand.camera);
  const spielszene = useThree(zustand => zustand.scene);
  const ortlicht = useOrtlicht(bauwerk, bauwerkHoehe(bauwerk, hoeheAn));
  const { objekt, materialien, karten, kerne, rohr } = useMemo(() => {
    // Randlicht initialisiert die Materialien nur. Spätere Änderungen gehen
    // über setzeRand an die Uniforms, damit Klon und Netzaufteilung bleiben.
    const klon = scene.clone(true);
    const kerne: (THREE.Material | THREE.BufferGeometry)[] = [];
    const huellen: { o: THREE.Mesh; art: KartenArt; w: ReturnType<typeof baueWindMaterial> }[] = [];
    /**
     * Jedes Material mit **seinem** Saumanteil (D166).
     *
     * Bis hierher lag nur das Material in der Liste, und der Effekt unten rief `setzeRand` mit dem
     * vollen `rand.staerke` für alle — gleich nach dem Einhängen, denn ein `useEffect` läuft auch
     * beim ersten Mal. `setzeRand` setzt die Stärke absolut. Die Anteile, die hier beim Bau
     * vergeben wurden (Stein 0,6, Laub 0,15 „gegen weisse Wolken"), lebten also genau ein Bild
     * lang; gezeichnet wurde überall der volle Saum.
     */
    const materialien: { w: ReturnType<typeof baueWindMaterial>; anteil: number }[] = [];
    // Vertikalschnitt (`?stamm=1`, D262): Weltlage jedes Netzes für Rindenmass und Stammfuss.
    if (bauwerk.name === 'stauwehr' && WEIDENPLATZ) for (const art of ['Krone', 'Holz']) {
      const o = klon.getObjectByName(WEIDENPLATZ.name + '_' + art), u = bauwerk.ursprung;
      if (!o) continue;
      const [x, z] = anWeidenplatz(o.position.x + u.x, o.position.z + u.z);
      o.position.set(x - u.x, o.position.y + WEIDENPLATZ.hoch, z - u.z);
      o.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), WEIDENPLATZ.dreh * Math.PI / 180));
    }
    klon.updateMatrixWorld(true);
    const skalaVon = (o: THREE.Object3D) => { const v = new THREE.Vector3(); o.getWorldScale(v); return Math.cbrt(Math.abs(v.x * v.y * v.z)) || 1; };
    const alt = feld.wehrbett && bauwerk.name==='stauwehr' && teil==='gruen'
      && ORTSPARAMETER.get('roehricht')!=='0' ? klon.getObjectByName('Schilf') : undefined;
    const rohr = alt instanceof THREE.Mesh ? baueRoehricht(alt,bauwerk,feld) : undefined;
    if (rohr) alt?.removeFromParent();
    let fussEcken = 0;
    klon.traverse(o => {
      if (!(o instanceof THREE.Mesh)) return;
      if (feld.wehrbett && teil === 'bauten' && o.name === 'Wasserbloecke' && ORTSPARAMETER.get('uferblock') !== '0') {
        const kopie = betteWehrblockEin(o, bauwerk, aufsatzboden(feld));
        if (kopie) { o.geometry = kopie; kerne.push(kopie); }
      }
      if (WEIDENRUTEN_AN && WEIDENKARTEN_AN && bauwerk.name === 'stauwehr' && /^Weide\d_Holz$/.test(o.name)) { o.geometry = kuerzeWeidenaeste(o.geometry); kerne.push(o.geometry); }
      if (HANGSICHT && bauwerk.name==='stauwehr' && (teil==='bauten' || /^Weide\d+_Holz$/.test(o.name))
        && !(o instanceof THREE.InstancedMesh) && !(o instanceof THREE.SkinnedMesh)) begrenzeBauwerk(o);
      // D450: In der Zielbild-Szene werfen nur grosse Körper Schatten — Streu, Kiesel, Moos und Schutt sind 2 Mio. Dreiecke
      // im Schattenpass und werfen Schatten unter einem Pixel der Schattenkarte (24 cm je Texel)
      // D464: Bringt das Bauwerk eine Schattenhülle mit (`-schatten.glb`, 78 000 statt 981 000 Dreiecke), wirft nur sie.
      o.castShadow = !bauwerk.dateien.includes('schatten') && (bauwerk.ordner !== 'bauten-ziel' || /^(Mauer[ABC]|Stuetzmauer|Fels|Hof|Becken|Stein|Versturz|Wurzel|Stubben|Balken)(?!.*_Schutt)/.test(o.name)); o.receiveShadow = true;
      // Ein vereinigtes Netz kann mit einem Material-Array kommen (erster Stauwehr-Export: 105 Kronen,
      // 105 Materialien). Alle Teile tragen dieselbe Vertexfarbe — das erste Material reicht als Basis,
      // und ein einzelnes Material zeichnet das ganze Netz. Vorher war die Basis das Array selbst: weiss.
      const basis = (Array.isArray(o.material) ? o.material[0] : o.material) as THREE.MeshStandardMaterial;
      // Loecher nur im Blattwerk — Waldstaemme kommen mit Vertexfarbe in derselben Datei
      const laub = teil === 'gruen' && /Krone|Nadeln|Farn|Efeu|Laub/.test(o.name);
      /**
       * Saumanteil: Laub 0,15, **Stein und Holz 0** (D166).
       *
       * Laub: Klumpen mit Löchern bestehen aus lauter Kanten, bei voller Stärke lasen sie als weisse
       * Wolken (gemessen am ersten Durchstich).
       *
       * Stein: Dasselbe gilt für eine Bruchsteinmauer, nur war es dort nicht aufgefallen. Jeder Stein
       * ist eine Silhouette, also bekam jeder Stein einen hellen Rand. An der sonnenabgewandten Mauer
       * der Felsmulde war das der Befund aus D164 — p99 0,35 gegen 0,025 im Render, 5 % der Pixel über
       * 0,15, im Render keiner. Getrennt gemessen mit `?saum=0` und `?normalmap=0`: Die Normalmap
       * ändert nichts (p99 0,276 → 0,278), der Saum alles (0,276 → 0,097, über 0,15: 3,8 → 0 %).
       * Der Render hat an Mauern keinen Saum; die Engine jetzt auch nicht.
       */
      const anteil = laub ? 0.15 : 0;
      // Himmelsanteil (D170, `tools/himmel.ts`): nur, wo die Datei ihn mitbringt.
      const himmel = !!(o.geometry as THREE.BufferGeometry).getAttribute('_himmel');
      // Holz der Szene: vereinigte Waldstämme (`WaldHolz`, nur Vertexfarbe) und Weidenstämme.
      const holz = STAMM_AN && /Holz/.test(o.name);
      let fuss = false;
      if (holz) {
        const g = o.geometry as THREE.BufferGeometry;
        if (!g.getAttribute('_fuss')) fussEcken += setzeStammfuss(g, o.matrixWorld, { x: bauwerk.ursprung.x, y: bauwerk.h0, z: bauwerk.ursprung.z }, hoeheAn);
        fuss = true;
      }
      // Rinden-Scan nur, wo keine gebackene Textur liegt (die Weiden bringen ihre eigene mit).
      const rinde = holz && !basis.map ? { rinde: 'ganz' as const, rindeMeter: skalaVon(o) } : {};
      // Gebackene, starre Einzelnetze ohne Zusatzattribute verwenden das glTF-Material direkt.
      // Hier sind Wind, Rollen, Durchlass und Saum null; die Instanz-Farbvariation ist exakt eins.
      if (bauwerk.ordner === 'bauten-ziel' && teil === 'bauten' && !holz && !himmel
        && !(o instanceof THREE.InstancedMesh) && basis instanceof THREE.MeshStandardMaterial && !laub) {
        o.material = basis;
        const ufer = bauwerk.name === 'felsmulde' && /^(Becken|Stein)$/.test(o.name);
        const stoff = MULDENSTOFF_AN && bauwerk.name === 'felsmulde' && !ufer;
        const nass = UFERLICHT_AN && bauwerk.name === 'felsmulde' && /^(Becken|Stein|Kiesel|Hof)$/.test(o.name);
        if (ufer || stoff || nass || ortlicht || (NORMAL_MESSLAUF !== null && basis.normalMap)) {
          const probe = basis.clone();
          if (NORMAL_MESSLAUF !== null && basis.normalMap) probe.normalScale.setScalar(NORMAL_MESSLAUF);
          if (ufer) uferstein(probe);
          else if (stoff) {
            if (/^(Mauer|Stuetzmauer)/.test(o.name)) { probe.color.setScalar(1.4); mauerton(probe, wandachse(o.geometry as THREE.BufferGeometry, o.matrixWorld)); }
            else if (/moos|Moos/.test(o.name)) probe.color.setRGB(2.4, 2.0, 1.7);
            else if (/^Fels/.test(o.name)) felskorn(probe, /^Fels0$/.test(o.name));
          }
          if (nass) uferlicht(probe);
          if (MULDENSTOFF_AN && bauwerk.name === 'felsmulde') ruhigerSchatten(probe);
          ortlicht?.(probe);
          kerne.push(probe);
          o.material = probe;
        }
        return;
      }
      const wehrweide = bauwerk.name === 'stauwehr' && teil === 'gruen' && /^Weide[1-5]_Krone$/.test(o.name)
        && !WEIDENKARTEN_AN && !KAMERA_MESSLAUF && ORTSPARAMETER.get('weidensicht') !== '0';
      const w = baueWindMaterial(laub
        ? { nahlaub: !wehrweide, amplitude: 0, randFarbe: new THREE.Color(rand.farbe), randStaerke: rand.staerke * anteil, randSchaerfe: 10, loecher: 0.42, loecherSkala: 9, durchlass: 0.55, himmel }
        : { amplitude: 0, randFarbe: new THREE.Color(rand.farbe), randStaerke: rand.staerke * anteil, himmel, fuss, ...rinde }, basis);
      if (WEHRUFER_AN && bauwerk.name === 'stauwehr' && o.name === 'Schilf') {
        w.material.color.multiply(new THREE.Color(0.52, 0.57, 0.44));
        w.material.side = THREE.DoubleSide;
      }
      if (laub) { w.material.side = THREE.DoubleSide; if (w.tiefe) o.customDepthMaterial = w.tiefe; }
      if (NORMAL_MESSLAUF !== null && w.material.normalMap) w.material.normalScale.setScalar(NORMAL_MESSLAUF);
      if (teil === 'bauten' && bauwerk.name === 'stauwehr') mitRegionslicht(w.material, himmel ? .55 : 1);
      else if (teil === 'bauten') ortlicht?.(w.material);
      if (KAMERAFREI_AN && o.name === 'Schilf') mitKameralaub(w.material);
      if (wehrweide) mitWeidensicht(w.material, hauptkamera, ziel);
      o.material = w.material; materialien.push({ w, anteil });
      if (WEIDENKARTEN_AN && teil === 'gruen') {
        const art = kartenArtFuer(o.name);
        if (art && (LAUBKARTEN_AN || art === 'weide')) huellen.push({ o, art, w });
      }
    });
    // Vertikalschnitt (`?laubkarten=1`): Kronen bekommen Foto-Blattkarten, der Klumpen wird zum
    // dunklen Kern 40 cm innen. Nach dem Durchlauf, damit `traverse` die neuen Kinder nicht besucht.
    const karten: ReturnType<typeof baueLaubkarten>[] = [];
    if (fussEcken) console.info(`[stamm] ${bauwerk.name}/${teil}: ${fussEcken} Ecken an Stammfüssen`);
    huellen.forEach(({ o, art, w }, i) => {
      const skala = skalaVon(o);
      const k = baueLaubkarten(o.geometry as THREE.BufferGeometry, art, i + 1, 1, skala, undefined, (() => {
        const holz = WEIDENRUTEN_AN && art === 'weide' ? holzszene.getObjectByName(o.name.replace('_Krone', '_Holz')) : undefined, krone = scene.getObjectByName(o.name);
        return holz instanceof THREE.Mesh && krone ? weidenholz(holz, krone, skala) : undefined;
      })());
      o.geometry = schrumpfeHuelle(o.geometry as THREE.BufferGeometry, 0.4, skala);
      /**
       * D266: Der Kern bekommt ein eigenes, mattes Material. Mit dem Laubmaterial behielt er Saum,
       * Durchlicht und Löcher — im Gegenlicht leuchtete er durch die Kartenlücken als graue Fläche
       * (Weide vorn links, Stauwehr 12.11.2026).
       */
      const basis = w.material;
      // Weide ohne Kern: Sie ist von Natur aus durchsichtig, und durch die lockeren Hängekarten sah
      // man auf die flachen, sonnenbeschienenen Facetten des Kerns (graue Flecken, Weide5 8 m vor der
      // Bildtor-Kamera). `visible: false` am Material blendet nur den Kern aus, die Karten (Kinder) bleiben.
      const kern = new THREE.MeshStandardMaterial({
        vertexColors: basis.vertexColors, color: basis.color.clone().multiplyScalar(0.25),
        roughness: 1, metalness: 0, side: THREE.FrontSide, visible: art !== 'weide',
      });
      o.material = kern;
      o.customDepthMaterial = undefined;
      kerne.push(kern);
      // Die Kamera sieht die Figur auch durch den Vorhang (D660).
      if (art === 'weide' && !LAUBKARTEN_AN && !KAMERA_MESSLAUF && bauwerk.name === 'stauwehr' && ORTSPARAMETER.get('weidensicht') !== '0')
      {
        const vorhang = new Set<THREE.MeshStandardMaterial>();
        k.mesh.traverse(m => { if (m instanceof THREE.Mesh && m.material instanceof THREE.MeshStandardMaterial) vorhang.add(m.material); });
        vorhang.forEach(m => mitWeidensicht(m, hauptkamera, ziel));
      }
      o.add(k.mesh); karten.push(k);
    });
    if (karten.length) console.info(`[laubkarten] ${bauwerk.name}: ${karten.length} Hüllen, ${karten.reduce((s, k) => s + k.anzahl, 0)} Karten auf ${Math.round(karten.reduce((s, k) => s + k.flaeche, 0))} m² (${karten.map(k => `${k.mesh.name.split(':')[1]} ${k.anzahl}/${Math.round(k.flaeche)}`).join(', ')})`);
    if (teil === 'gruen' && bauwerk.name === 'stauwehr') klon.traverse(o => {
      if (o instanceof THREE.Mesh && !(o instanceof THREE.InstancedMesh) && o.name === 'Schilf') {
        begrenzeStarresNetz(o);
      }
    });
    gibKampfsicht(klon);
    return { objekt: klon, materialien, karten, kerne, rohr };
  }, [scene, holzszene, bauwerk, teil, ortlicht, feld, hauptkamera, ziel]);
  useEffect(() => {
    if (teil !== 'gruen' || bauwerk.name !== 'stauwehr') return;
    let aktiv = true;
    const abbauen: (() => void)[] = [];
    void passendeStauwehrfelder(parser).then(passend => {
      if (!aktiv || !passend) return;
      const buendeln = WEHRUFER_AN && ORTSPARAMETER.get('waldbloecke') !== '0';
      const schilf = objekt.getObjectByName('Schilf');
      const loeseSchilf = schilf instanceof THREE.Mesh ? teileStauwehrnetz(schilf, 0, buendeln) : undefined;
      if (loeseSchilf) abbauen.push(loeseSchilf);
      if (PCF_SPAR_AN && SCHATTENART === 'percentage') void ladeStauwehrSchatten().then(indizes => {
        if (!aktiv || !indizes) return;
        for (const [name, index] of indizes) {
          const netz = objekt.getObjectByName(name);
          if (!(netz instanceof THREE.Mesh)) continue;
          const loese = nutzeStauwehrSchatten(netz, index, SCHATTENHUELLEN_EBENE, buendeln);
          if (loese) abbauen.unshift(loese);
        }
      });
    });
    return () => { aktiv = false; for (const loese of abbauen) loese(); };
  }, [bauwerk.name, objekt, parser, teil]);
  useEffect(() => {
    if (PROGRAMMVORLAUF_AN && teil === 'gruen') meldeGruenVorlauf(spielszene, bauwerk.name, objekt);
  }, [spielszene, bauwerk.name, objekt, teil]);
  useLayoutEffect(() => {
    const farbe = new THREE.Color(rand.farbe);
    materialien.forEach(({ w, anteil }) => w.setzeRand(farbe, rand.staerke * anteil));
  }, [materialien, rand.farbe, rand.staerke]);
  useEffect(() => () => {
    materialien.forEach(({ w }) => { w.material.dispose(); w.tiefe?.dispose(); });
    karten.forEach(k => k.dispose());
    kerne.forEach(m => m.dispose());
  }, [materialien, karten, kerne]);
  useFrame(({clock})=>{ if (rohr) rohr.zeit.value = clock.elapsedTime; });
  useEffect(()=>()=>rohr?.entsorge(),[rohr]);
  return <><primitive object={objekt} />{rohr && <primitive object={rohr.gruppe} />}</>;
}

/** Exportierte Becken benutzen dieselbe Wasserphysik und denselben Himmel wie Flussbaender. */
function BauwerkWasser({ bauwerk, tageszeit }: { bauwerk: Bauwerk; tageszeit: number }) {
  const { scene } = useGLTF(bauwerkPfad(bauwerk, 'wasser'));
  const physikalisch = ORTSPARAMETER.get('wasser') === 'physikalisch';
  const felsbecken = GEWAESSER_ECHT && !physikalisch && bauwerk.name === 'felsmulde'
    && bauwerk.ordner === 'bauten-ziel' && ORTSPARAMETER.get('felsbeckenspiegel') !== '0';
  const { material, becken } = useMemo(() => {
    const material = baueWasserMaterial(false, physikalisch, 'becken');
    return { material, becken: felsbecken ? new Felsmuldenbecken(material) : null };
  }, [physikalisch, felsbecken]);
  useWasserUmgebung(material);
  useEffect(() => () => {
    material.dispose();
    becken?.dispose();
  }, [material, becken]);
  useSpielbild((_, dt) => {
    const zeit = material.userData.zeit as { value: number } | undefined;
    if (zeit) zeit.value += dt;
  });
  const objekt = useMemo(() => {
    const klon = scene.clone(true);
    klon.traverse(o => {
      if (!(o instanceof THREE.Mesh)) return;
      o.castShadow = false; o.receiveShadow = true; o.material = material;
    });
    return klon;
  }, [scene, material]);
  return <><primitive object={objekt} />
    {becken && <Beckenspiegel becken={becken} objekt={objekt} tageszeit={tageszeit} />}
  </>;
}

function Beckenspiegel({ becken, objekt, tageszeit }: {
  becken: Felsmuldenbecken; objekt: THREE.Object3D; tageszeit: number;
}) {
  useLayoutEffect(() => becken.vermesse(objekt), [becken, objekt]);
  useFrame(({ gl, scene, camera }) => becken.aktualisiere(gl, scene, camera, tageszeit), 0.6);
  return null;
}

function Orte({ orte, ziel, onNah, hoeheAn, tageszeit = 0.39, kampf, blick, sicht }: {
  /** D1749: Der Knopf erscheint nur bei freier Sicht auf die Person. */
  sicht?: { kollision: Kollisionsfeld; schritt: React.RefObject<Laufschritt> };
  blick?: {
    kollision: Kollisionsfeld;
    gier: React.RefObject<number>;
    schritt: React.RefObject<Laufschritt>;
    reitet: boolean;
    funde: readonly Fundstelle[];
    gelesen: ReadonlySet<string>;
  };
  /** D864: für die Frage, ob eine Waffe gezogen ist. */
  kampf?: React.RefObject<KampfFigur | null>;
  orte: Ortsmarke[];
  /** Für die Tagesroutine der Dorfbewohner (D177). */
  tageszeit?: number;
  ziel: React.RefObject<THREE.Object3D | null>;
  /** D1514: Mit Aktionsblick teilen sich Orte und Fundstellen einen Knopf. */
  onNah?: (ziel: NaheAktion, marke?: [number, number, number]) => void;
  hoeheAn: (x: number, z: number) => number;
}) {
  const pfahl = useMemo(() => {
    const g = new THREE.BoxGeometry(0.14, 2.2, 0.14);
    g.translate(0, 1.1, 0);
    return g;
  }, []);
  const balken = useMemo(() => {
    const g = new THREE.BoxGeometry(1.3, 0.13, 0.13);
    g.translate(0, 1.95, 0);
    return g;
  }, []);
  const figur = useMemo(() => {
    const g = new THREE.CapsuleGeometry(0.28, 1.1, 3, 6);
    g.translate(0, 0.95, 0);
    return g;
  }, []);
  const punkt = useMemo(() => new THREE.OctahedronGeometry(0.13, 0), []);
  const holz = useMemo(() => new THREE.MeshStandardMaterial({
    color: '#6b5a44', roughness: 0.95, flatShading: true,
  }), []);
  const tuch = useMemo(() => new THREE.MeshStandardMaterial({
    color: '#7a7f6c', roughness: 1, flatShading: true,
  }), []);
  const punktMat = useMemo(() => new THREE.MeshBasicMaterial({ color: '#cfe9f2' }), []);
  const bewohnerzeichen = useMemo(() => baueBewohnerzeichen(), []);
  useEffect(() => () => bewohnerzeichen.entsorge(), [bewohnerzeichen]);

  const gemeldet = useRef<NaheAktion>(null);
  /** Wo die Bewohner gerade stehen (D178) — Ansprechen folgt der Figur, auch ins Wirtshaus. */
  const lage = useRef(new Map<string, [number, number]>());
  // D177, Tagesroutine: Abends (Abendrot bis vor der Dämmerung) gehen Bewohner ins Wirtshaus und
  // stehen im Halbkreis vor dem Tresen; morgens gehen sie zurück. Wer geht und wohin, steht seit
  // D375 im Ort (`abends`), seit D1494 mit dem Fußweg um die Häuser.
  const abends = abendgang(tageszeit);
  const abendZiel = (o: Ortsmarke): Strecke | undefined => {
    const wirt = o.abends ? orte.find(z => z.id === o.abends) : undefined;
    if (!wirt) return undefined;
    const gaeste = orte.filter(g => g.abends === wirt.id && g.figur);
    const i = gaeste.indexOf(o);
    if (i < 0) return undefined;
    return zumWirt([o.position[0], o.position[2]], o.abendweg ?? [],
      [wirt.position[0], wirt.position[2]], wirt.blick ?? 0, i, gaeste.length);
  };

  const nachsicht = useMemo(neueNachsicht, []);
  useSpielbild(({ camera }, dt) => {
    const p = ziel.current?.position;
    if (BEWOHNER_AN) LAGE.waffe = !!kampf?.current && !kampf.current.waffeVerstaut;
    if (LAGE.ortsfenster) {
      const id = LAGE.ortsfenster.id, o = orte.find(x => x.id === id), gang = lage.current.get(id);
      LAGE.ortsfenster.wo = LAGE.figuren.get(id) ?? (gang ? { x: gang[0], z: gang[1] } : o ? { x: o.position[0], z: o.position[2] } : null);
    }
    if (!p || !onNah) return;
    if (blick) {
      // Die dritte Spalte zeigt entgegen der Blickrichtung der Kamera.
      const m = camera.matrixWorld.elements;
      const k = kampf?.current;
      const lauf = blick.schritt.current;
      const figurblick = k?.phase === 'rolle' && k.rolleBlick !== null ? k.rolleBlick
        : blick.gier.current + (blick.reitet || k && !k.freiBereit ? 0 : lauf.laufwinkel);
      const wahl = landschaftSteht() && !ANKUNFTSBLENDE.zu ? waehleAktion({
        spieler: p, augenTiefer: (lauf.ducken ?? 0) * BEWEGUNG.schleichen.beckenTiefer,
        kamera: camera.position, figurblick, kamerablick: Math.atan2(m[8], m[10]),
        kollision: blick.kollision, boden: hoeheAn, orte, ortAb: ORT_AB,
        figuren: LAGE.figuren, unterwegs: lage.current,
        funde: blick.funde, bodensachen: STUECKSACHEN, gelesen: blick.gelesen,
      }, gemeldet.current) : null;
      if (wahl !== gemeldet.current) {
        gemeldet.current = wahl;
        onNah(wahl, typeof wahl === 'string' ? orte.find(o => o.id === wahl)?.position : undefined);
      }
      return;
    }
    let naechster: string | null = null, beste = ORT_AB;
    const auge = sicht && { x: p.x, y: p.y, z: p.z, tiefer: (sicht.schritt.current.ducken ?? 0) * BEWEGUNG.schleichen.beckenTiefer };
    for (const o of orte) {
      const f = o.tag && LAGE.figuren.get(o.id);
      if (o.tuer) {
        const d = Math.hypot(o.tuer[0]-p.x,o.tuer[2]-p.z);
        if (d < beste) { beste = d; naechster = TUERAKTION+o.id; }
      }
      if (f && f.zu) continue;
      const [ox, oz] = f ? [f.x, f.z] : lage.current.get(o.id) ?? [o.position[0], o.position[2]];
      const d = Math.hypot(ox - p.x, oz - p.z);
      if (d < Math.min(beste, o.ab ?? ORT_AB) && (!sicht || !auge || o.art !== 'bewohner' 
        || nachsicht(o.id, ansprechbar({ kollision: sicht.kollision, boden: hoeheAn }, auge, { x: ox, z: oz }), gemeldet.current, dt))) { beste = d; naechster = o.id; }
    }
    // Nur bei Wechsel melden: sonst ein setState je Bild, solange man dasteht.
    if (naechster !== gemeldet.current) { gemeldet.current = naechster; onNah(naechster); }
  });

  return (
    <>
      {orte.map(o => o.stumm ? null : (
        <group key={o.id} position={o.position}>
          {o.art === 'zuflucht' ? (
            <>
              <mesh geometry={pfahl} material={holz} castShadow receiveShadow />
              <mesh geometry={balken} material={holz} castShadow />
            </>
          ) : o.figur && !istAus('menschen') ? (
            <Suspense fallback={null}>
              <Mensch ortId={o.id} tag={o.tag} figur={o.figur} blick={o.blick ?? 0} gang={o.gang} farben={o.farben}
                      ziel={ziel} hoeheAn={hoeheAn} marke={bewohnerzeichen.material}
                      ausflug={abendZiel(o)} unterwegs={abends}
                      melde={(x, z) => { lage.current.set(o.id, [x, z]); if (BEWOHNER_AN) LAGE.figuren.set(o.id, { x, z, tut: 'stehen' }); }} />
            </Suspense>
          ) : (
            <mesh geometry={figur} material={tuch} castShadow receiveShadow />
          )}
          {/* Die Sprechtafel eines gehenden Bewohners haengt an der Figur (in `Mensch`). */}
          {!(o.figur && !istAus('menschen')) && (o.art === 'zuflucht' ? (
            <mesh geometry={punkt} position={[0, 2.35, 0]} material={punktMat} />
          ) : (
            <sprite material={bewohnerzeichen.material} position={BEWOHNERZEICHEN_ANKER}
                    scale={BEWOHNERZEICHEN_MASS} dispose={null} />
          ))}
        </group>
      ))}
    </>
  );
}

/**
 * Klippen als Instanzen.
 *
 * Eine Instanz je Wand, ein Draw Call je Variante. Gezeichnet wird nur, was in
 * Reichweite ist — Fels steht auf Entfernung ohnehin als Silhouette, und die
 * liefert schon das Terrain.
 */
const KLIPPEN_SICHT = 320;

function Moorgrabensaum({ feld, ziel, baeche, wuchs, moor }: {
  moor: boolean;
  feld: HoehenFeld; ziel: React.RefObject<THREE.Object3D | null>; baeche: Bandsatz['baeche']; wuchs: Strassenwuchsfeld;
}) {
  const saum = useMemo(() => baueMoorgrabensaum(baeche, feld,
    (x,z) => (wuchs.probe(x,z)?.rand ?? Infinity) > .67 && !feld.wildbach?.hochgrasGesperrt(x,z), moor), [baeche, feld, wuchs, moor]);
  useEffect(() => () => saum.entsorge(), [saum]);
  useFrame(() => { const p = ziel.current?.position; if (p) saum.aktualisiere(p.x,p.z); });
  return <primitive object={saum.gruppe} />;
}

function Wehrsaum({feld,baeche}: { feld: HoehenFeld; baeche: Bandsatz['baeche'] }) {
  const kamera = useThree(s => s.camera);
  const saum = useMemo(()=>baueWehrsaum(feld,baeche,undefined,
    blick => blick === kamera && ladezeit() !== null),[feld,baeche,kamera]);
  useEffect(()=>()=>saum.entsorge(),[saum]);
  useFrame(({clock,camera})=>{
    saum.zeit.value = clock.elapsedTime;
    saum.aktualisiere(camera.position.x,camera.position.z);
  },.75);
  return <primitive object={saum.gruppe} />;
}

/** D1367: Die Totholz-Scans des Waldes als Treibholz der Flut. */
const FLUTHOLZ_FORM = (['bruchstamm', 'moderholz', 'wurzelstock', 'ast'] as const).map(t => VARIANTEN.totholz.findIndex(v => v.textur === t));
/** Treibholz liegt in der Sonne und bleicht; im Waldton des Totholzes stand es schwarz auf dem Wasser. */
const FLUTHOLZ_STOFF = new Map<string, THREE.MeshStandardMaterial>();
const flutholzStoff = (textur: string) => { let m = FLUTHOLZ_STOFF.get(textur); if (!m) { m = scanBasis(textur, 'totholz', false); m.color.multiply(new THREE.Color(2.1, 1.95, 1.75)); FLUTHOLZ_STOFF.set(textur, m); } return m; };
function FlutholzScans({ feld, holz }: { feld: HoehenFeld; holz: readonly Treibstamm[] }) {
  const bruch = useNormiertesPropMesh('totholz', FLUTHOLZ_FORM[0]).normalisiert, moder = useNormiertesPropMesh('totholz', FLUTHOLZ_FORM[1]).normalisiert, wurzel = useNormiertesPropMesh('totholz', FLUTHOLZ_FORM[2]).normalisiert, ast = useNormiertesPropMesh('totholz', FLUTHOLZ_FORM[3]).normalisiert;
  const stab = useMemo(() => new THREE.CylinderGeometry(.6, 1, 1, 5), []);
  useEffect(() => () => stab.dispose(), [stab]);
  const formen = useMemo(() => ({
    bruch: { geometrie: bruch(), material: flutholzStoff('bruchstamm') }, moder: { geometrie: moder(), material: flutholzStoff('moderholz') },
    wurzel: { geometrie: wurzel(), material: flutholzStoff('wurzelstock') }, ast: { geometrie: ast(), material: flutholzStoff('ast') }, stab: { geometrie: stab, material: flutholzStoff('ast') },
  }), [bruch, moder, wurzel, ast, stab]);
  return <Flutholz feld={feld} holz={holz} formen={formen} />;
}

function Uferholz({feld,baeche}: { feld: HoehenFeld; baeche: Bandsatz['baeche'] }) {
  const holz = useMemo(()=>baueUferholz(feld,baeche,WEHRZIEL_AN ? huettenplatz(feld) : undefined,WEHRZIEL_AN ? inWehrmauer(feld) : undefined),[feld,baeche]);
  useEffect(()=>()=>holz.entsorge(),[holz]);
  useFrame(({camera})=>holz.aktualisiere(camera.position.x,camera.position.z),.75);
  return <primitive object={holz.netz} />;
}

function Steinsaum({ props,feld,ziel,baeche }: {
  props: readonly PropInstanz[]; feld: HoehenFeld; ziel: React.RefObject<THREE.Object3D | null>; baeche: Bandsatz['baeche'];
}) {
  const material = useMemo(() => felsoberflaeche('lesestein'), []);
  const saum = useMemo(() => baueSteinsaum(props,feld,material,baeche), [props,feld,material,baeche]);
  useEffect(() => () => saum.entsorge(), [saum]);
  useEffect(() => () => entsorgeFelsoberflaeche(material), [material]);
  useFrame(({camera,gl}) => { const p=ziel.current?.position; if (p) saum.aktualisiere(p.x,p.z,camera,gl.domElement.height); },.75);
  return <primitive object={saum.gruppe} />;
}

function Felskammer({ lage, feld }: { lage: Klause; feld: HoehenFeld }) {
  const geo = useMemo(() => baueKammer(lage, feld), [lage, feld]);
  const material = useMemo(() => felsoberflaeche('nagelfluh'), []);
  useEffect(() => () => geo.dispose(), [geo]);
  useEffect(() => () => entsorgeFelsoberflaeche(material), [material]);
  return <mesh name="Biberklause" dispose={null} geometry={geo} material={material}
    position={[lage.x, lage.y, lage.z]} rotation-y={lage.richtung} castShadow receiveShadow />;
}

function Klippen({ klippen, ziel, material }: {
  klippen: Klippe[];
  ziel: React.RefObject<THREE.Object3D | null>;
  material: THREE.MeshStandardMaterial;
}) {
  const haut = useMemo(() => WELTLOOK_AN ? felsoberflaeche('felsband') : null, []);
  useEffect(() => () => { if (haut) entsorgeFelsoberflaeche(haut); }, [haut]);
  const geometrien = useMemo(
    () => Array.from({ length: KLIPPEN_VARIANTEN }, (_, v) => baueKlippenGeometrie(v)), []);
  const gruppen = useMemo(
    () => geometrien.map((_, v) => klippen.filter(k => k.variante === v)),
    [klippen, geometrien],
  );
  // Null Instanzen laden Haupt- und Tiefenprogramm ohne Bildpunkte. Sonst
  // blockiert der erste Klippenschatten nach 40 m den Gang durch Milbinger.
  const felsVorlauf = useRef<THREE.InstancedMesh | null>(null);
  const felsFrist = useRef<number | null>(null);
  const kamera = useThree(s => s.camera);
  const refs = useRef<(THREE.InstancedMesh | null)[]>([]);
  const letzte = useRef(new THREE.Vector3(NaN, NaN, NaN));

  useFrame(() => {
    const p = ziel.current?.position;
    if (!p) return;
    if (letzte.current.distanceTo(p) < 40) return;
    letzte.current.copy(p);

    const matrix = new THREE.Matrix4(), normal = new THREE.Vector3();
    const quer = new THREE.Vector3(), tief = new THREE.Vector3(), mass = new THREE.Vector3();
    gruppen.forEach((liste, v) => {
      const m = refs.current[v];
      if (!m) return;
      let n = 0;
      for (const k of liste) {
        if (Math.hypot(k.position[0] - p.x, k.position[2] - p.z) > KLIPPEN_SICHT) continue;
        normal.fromArray(k.bodennormale);
        quer.set(Math.cos(k.drehung), 0, -Math.sin(k.drehung)).projectOnPlane(normal).normalize();
        tief.crossVectors(quer, normal);
        matrix.makeBasis(quer, normal, tief).scale(mass.set(k.breite, k.hoehe, k.breite * 0.6));
        matrix.setPosition(...k.position);
        m.setMatrixAt(n++, matrix);
        if (n >= liste.length) break;
      }
      m.count = n;
      // Außerhalb der Reichweite bleiben manche Varianten leer. Kein erster
      // Shader-Einsatz beim Schwenk auf ein leeres Instanz-Mesh.
      if (HOF_BILDFLUSS_AN) m.visible = n > 0;
      m.instanceMatrix.needsUpdate = true;
      m.computeBoundingSphere();
    });
  });

  return (
    <>
      {(WELTMATERIAL_VORLAUF_AN || ORTSVORLAUF_AN) && <instancedMesh ref={felsVorlauf} name="Klippen-Materialvorlauf"
        args={[geometrien[0], haut ?? material, 1]} count={0} frustumCulled={false} castShadow receiveShadow
        onAfterRender={(_gl, szene, blick) => {
          const netz = felsVorlauf.current;
          if (!netz || !gelaendeGeladen() || blick !== kamera || szene.overrideMaterial) return;
          // Auch die untexturierte Variante erst nach dem Hauptpass abmelden.
          if (!haut) { netz.visible = false; return; }
          const jetzt = performance.now();
          felsFrist.current ??= jetzt + 8000;
          if ((haut.map?.image && haut.normalMap?.image) || jetzt >= felsFrist.current) netz.visible = false;
        }} />}
      {gruppen.map((liste, v) => liste.length > 0 && (
        <instancedMesh key={v}
          ref={(el: THREE.InstancedMesh | null) => { refs.current[v] = el; }}
          args={[geometrien[v], haut ?? material, liste.length]}
          castShadow receiveShadow />
      ))}
    </>
  );
}

/**
 * Der Regent an seinem festen Ort.
 *
 * Bewusst anders gebaut als eine Begegnung mit einem Wildling. Ein Regent ist kein
 * Zufall, dem man in den Weg läuft — er ist ein Ort, den man findet. Deshalb:
 * immer sichtbar (kein Entfernungs-Culling, es ist genau **ein** Objekt), doppelt so
 * groß wie jede Kreatur, und der Kampf beginnt nicht von selbst. Ein Bosskampf, der
 * einen im Vorbeigehen erwischt, ist ein Unfall, kein Höhepunkt.
 */
const REGENT_HOEHE = 4.2;
const WERKSBODEN = ORTSPARAMETER.get('werksboden') === '1';
/**
 * Das Modell (D241) ist 1,6 Einheiten lang statt der 1,2 der Silhouette: 3,8 ergibt gut sechs
 * Meter Wels, zwei Meter hoch — doppelt so groß wie jede Kreatur, wie oben verlangt.
 */
const REGENT_MODELL_MASS = 3.8;
/** Die Welsdarstellung liegt über dem Bett, die Brutmutter direkt auf dem Gelände. */
const REGENT_WASSERHOEHE = 1.1;
/**
 * Pegel nach der Heilung (D241): 0,35 m tiefer im Umkreis von 45 m. Der Bach ist in der Mitte
 * 0,85 m tief — mehr als die Hälfte, und er läge streckenweise trocken; das wäre ein anderer Ort.
 */
const HEIL_PEGEL = { radius: 45, tiefe: 0.35 };
/** Ab hier wird gefragt, ob man ihn stellen will. */
export const REGENT_AB = 18;
/**
 * Auftauchen des Regenten (D243), vorläufig — zu beurteilen am M1 in Bewegung, nicht am Standbild.
 * Dafür `?auftauchen=tiefe,blick,schraeg` (z. B. `?auftauchen=1.6,80,0.6`): überschreibt die drei
 * Werte für diesen Lauf, damit man sie am Zielgerät stellen kann, ohne neu zu bauen (D244).
 */
const AUFTAUCHEN_MESSLAUF: [number, number, number] | null = (() => {
  if (typeof location === 'undefined') return null;
  const roh = new URLSearchParams(location.search).get('auftauchen')?.split(',').map(Number);
  if (!roh || roh.length !== 3 || roh.some(n => !Number.isFinite(n))) return null;
  const [tiefe, blick, schraeg] = roh;
  return tiefe >= 0 && tiefe <= 5 && blick > REGENT_AB && blick <= 200 && Math.abs(schraeg) <= Math.PI
    ? [tiefe, blick, schraeg] : null;
})();
/** So tief liegt er von weitem — beim Wels bleiben Rücken und Rohre über Wasser. */
const REGENT_TAUCHTIEFE = AUFTAUCHEN_MESSLAUF?.[0] ?? 1.2;
/** Ab hier taucht der Regent auf und wendet sich dem Spieler zu. */
const REGENT_BLICK = AUFTAUCHEN_MESSLAUF?.[1] ?? 60;
/** Dreiviertel statt frontal: Frontal zeigt ein Wels nur Maul und Barteln. */
const REGENT_SCHRAEG = AUFTAUCHEN_MESSLAUF?.[2] ?? 0.85;

/** Der Regent als Modell (D241), sobald `public/creatures/<id>.glb` im Register steht. */
function RegentModell({ kreatur, material }: { kreatur: string; material: THREE.Material }) {
  const { scene } = useGLTF(`/creatures/${kreatur}.glb`);
  const geo = useMemo(() => kreaturGeometrie(scene, kreatur, 2), [scene, kreatur]);
  return geo ? <mesh geometry={geo} material={material} scale={REGENT_MODELL_MASS} castShadow receiveShadow /> : null;
}

function Regentenort({ ort, lang, tafel, freigeben, gerastet, lager, taucht = 0, faellt, vor = 0, groesse = 1, kreatur, gestalt, geheilt, ziel, onNah, kampf, hoeheAn }: {
  /** D905: Lage im Echtzeitkampf. Ohne Kampf leer. */
  kampf?: React.RefObject<Regentenbild | null>;
  ort: [number, number, number];
  /** D1781: Ursprung des langen Flussvaters im Wehr. Er liegt fest und bleibt auch tot dort. */
  lang?: [number, number, number] | null;
  /** D1789: Öffnet die Sperren des langen Leibs, sobald er zerfallen ist. */
  freigeben?: () => void;
  /** D1812: Schütztafel, an der der Rücken des langen Flussvaters liegt. */
  tafel?: Ruecktafel | null;
  /** D1812: Seit dem Sieg wurde gerastet. */
  gerastet?: boolean;
  /** D843: feste Drehung längs im Bach; ohne sie taucht er und wendet sich ganz zum Spieler (D243). */
  lager?: number;
  /** D1028: So weit liegt er von weitem tiefer, wenn das Wasser unter ihm reicht. */
  taucht?: number;
  /** D1367: So viel tiefer liegt er, während die Flut ausläuft. */
  faellt?: () => number;
  /** D1313: So weit liegt die Körpermitte des Kampfs vor dem Ursprung des Modells. */
  vor?: number;
  /** D1313: Massstab der feinen Fassung. */
  groesse?: number;
  kreatur: string;
  /** Silhouette; `null` heisst: besiegt, der Ort bleibt leer (D240). */
  gestalt: THREE.BufferGeometry | null;
  geheilt: boolean;
  ziel: React.RefObject<THREE.Object3D | null>;
  onNah?: (nah: boolean, ort: readonly [number, number, number]) => void;
  hoeheAn?: (x: number, z: number) => number;
}) {
  const bodenliegend = WELTLOOK_AN && kreatur === 'brutmutter', /** D1311: Die feine Fassung bewegt sich selbst zu ihren Schlägen. */ bewegt = WELSFEIN && kreatur === 'flussvater';
  const silhouette = useMemo(() => bodenliegend && gestalt ? baueBrutmutterSilhouette() : null, [bodenliegend, gestalt]);
  const auflage = useMemo(() => WERKSBODEN && kreatur === 'werksleib' && gestalt && !MIT_MODELL.has(kreatur)
    ? werksauflage(gestalt, REGENT_HOEHE) : null, [kreatur, gestalt]);
  useEffect(() => () => silhouette?.dispose(), [silhouette]);
  const darstellung: [number, number, number] = bodenliegend || auflage
    ? [ort[0], ort[1] - REGENT_WASSERHOEHE, ort[2]] : ort;
  const material = useMemo(() => new THREE.MeshStandardMaterial({
    vertexColors: true, flatShading: !bodenliegend, roughness: 0.75, metalness: 0.1,
    emissive: new THREE.Color('#1d3a34'), emissiveIntensity: bodenliegend ? 0.05 : 0.45,
  }), [bodenliegend]);
  useEffect(() => () => material.dispose(), [material]);
  const gruppe = useRef<THREE.Group>(null);
  const war = useRef(false);
  const uhr = useRef(0);

  const tauchen = useRef(1);
  const hub = useRef<number | null>(null);
  const wehrlage = useRef<Wehrlage>('fern');
  const blick = useRef<number | null>(null);

  useSpielbild((_, dt) => {
    uhr.current += dt;
    const p = ziel.current?.position;
    const abstand = p ? Math.hypot(ort[0] - p.x, ort[2] - p.z) : Infinity;
    if (gruppe.current) {
      // Auftauchen (D243): Von weitem liegt er tief, nur Rücken und Rohre über dem Wasser — man
      // sieht etwas Grosses, nicht was. Erst beim Herankommen hebt er sich. Gedämpft, damit ein
      // Schritt vor und zurück kein Wippen erzeugt.
      const soll = 1 - Math.min(1, Math.max(0, (abstand - REGENT_AB) / (REGENT_BLICK - REGENT_AB)));
      tauchen.current += (soll - tauchen.current) * Math.min(1, dt * 0.6);
      // D843: Die feine Fassung des Welses liegt auf dem Bett, abgetaucht steckte sie im Kies.
      gruppe.current.position.y = bodenliegend || auflage || lager !== undefined ? darstellung[1] - (geheilt ? 0 : (1 - tauchen.current) * taucht) + (faellt?.() ?? 0)
        : ort[1] - (1 - tauchen.current) * REGENT_TAUCHTIEFE + Math.sin(uhr.current * 0.5) * 0.22;
      // Zuwenden: Innerhalb der Blickweite dreht er den Kopf (−Z) zum Spieler, aber schräg —
      // drei Viertel, damit die Flanke mit den Rohren im Bild bleibt. Schwer und langsam.
      if (p && abstand < REGENT_BLICK) {
        const richtung = Math.atan2(-(p.x - ort[0]), -(p.z - ort[2])) + REGENT_SCHRAEG;
        blick.current ??= gruppe.current.rotation.y;
        let d = richtung - blick.current;
        d = Math.atan2(Math.sin(d), Math.cos(d));
        blick.current += d * Math.min(1, dt * 0.35);
      }
      const kurs = gruppe.current.rotation.y;
      // Im Bach ist kein Platz zum Wenden, und ein Fisch hat keinen Hals: Er lehnt sich nur in die Richtung.
      const zu = lager === undefined || blick.current === null ? 0 : Math.atan2(Math.sin(blick.current - lager), Math.cos(blick.current - lager));
      gruppe.current.rotation.y = lager === undefined ? (blick.current ?? 0) + Math.sin(uhr.current * 0.22) * 0.12
        : lager + Math.max(-.12, Math.min(.12, zu)) + Math.sin(uhr.current * .22) * .02;
      const k = kampf?.current;
      let werkHub = 0;
      if (k) {
        // D905: Platzhalter, bis es Bewegungen gibt. Er hebt sich beim Ausholen, lehnt sich ins Ziel und sackt offen weg.
        const g = gruppe.current, schritt = k.dt ?? dt;
        const zug = (soll: number, ist: number) => ist + (soll - ist) * Math.min(1, schritt * REGENTENZUG);
        const neigt = Math.atan2(Math.sin(k.ziel - k.achse), Math.cos(k.ziel - k.achse));
        const holtAus = !bewegt && (k.phase === 'vorlauf' || k.phase === 'aktiv'), offen = !bewegt && (k.phase === 'betaeubt' || k.phase === 'gefallen');
        g.position.x = k.x + Math.sin(k.achse) * vor; g.position.z = k.z + Math.cos(k.achse) * vor;
        const grund = darstellung[1] + (hoeheAn && !lager ? hoeheAn(k.x, k.z) - hoeheAn(ort[0], ort[2]) : 0);
        g.position.y = k.hub !== undefined ? grund + k.hub
          : zug(grund + (holtAus ? REGENTENHUB * k.anteil : offen ? -.3 : 0), hub.current ?? g.position.y);
        hub.current = g.position.y;
        if (auflage) werkHub = Math.max(0, g.position.y - grund);
        g.rotation.y = bewegt ? kurs + (k.achse - kurs) * Math.min(1, schritt * 2) : k.achse + (holtAus ? Math.max(-.14, Math.min(.14, neigt)) * k.anteil : 0);
        g.rotation.z = zug(offen ? .14 : 0, g.rotation.z);
      } else { hub.current = null; gruppe.current.rotation.z = 0; }
      // Erst nach der Drehung aufsetzen. Die Geländekorrektur darf nicht zurück in den Hub laufen.
      if (auflage && hoeheAn) {
        const g = gruppe.current;
        g.position.y = auflage(g.position.x, g.position.z, g.quaternion, hoeheAn) + werkHub;
      }
    }
    if (!p || !onNah) return;
    const nah = abstand <= REGENT_AB;
    wehrlage.current = geheilt ? 'geheilt' : nah ? 'nah' : 'fern';
    if (nah !== war.current) { war.current = nah; onNah(nah, ort); }
  });

  return (<>
    {lang && <Suspense fallback={null}><Welslang ort={lang} tafel={tafel} lage={wehrlage} kampf={kampf} tot={geheilt || !gestalt} ziel={ziel} hoeheAn={hoeheAn} freigeben={freigeben} gerastet={gerastet} /></Suspense>}
    <group ref={gruppe} position={darstellung}>
      {!lang && gestalt && (MIT_MODELL.has(kreatur)
        ? (
          <Suspense fallback={<mesh geometry={silhouette ?? gestalt} material={material} scale={REGENT_HOEHE} />}>
            {kreatur === 'flussvater' ? <Flussvater lage={wehrlage} kampf={kampf} groesse={groesse} /> : <RegentModell kreatur={kreatur} material={material} />}
          </Suspense>
        )
        : <mesh geometry={silhouette ?? gestalt} material={material} scale={REGENT_HOEHE} castShadow receiveShadow />)}
    </group>
  </>);
}

/** D1784: Tagesstimmung der Stunde, in der das Försterhaus abgenommen wurde. */
const foersterbezug = () => {
  const licht = mitTallicht(stimmungBei(.46));
  return MITTAGSHIMMEL_AN ? mitMittagshimmel(licht, .46) : licht;
};
const TAL_ORTSLICHT = {
  bedeckt: mitTalOrtslicht(MILBINGER_WOLKENLICHT), klar: mitTalOrtslicht(MILBINGER_TAGESLICHT),
  hof: mitTalOrtslicht(MODELLHOF_LICHT),
};

function Beleuchtung({ s, ziel, wiesenbereich, hofgiebel, fernMaterial, geheilt, tallicht, moorzeit, tageszeit }: {
  tageszeit: number;
  /** D1430: Tageszeit, wenn der Torfstadel sein eigenes Dämmerlicht hat. */
  moorzeit?: number;
  s: Stimmung; ziel: React.RefObject<THREE.Object3D | null>; wiesenbereich?: Wiesenbereich;
  hofgiebel?: HofbauLage; fernMaterial: THREE.ShaderMaterial; geheilt: boolean; tallicht: boolean;
}) {
  const { scene, gl, camera: spielkamera } = useThree();
  const sonne = useRef<THREE.DirectionalLight>(null);
  useLayoutEffect(() => {
    if ((BILDZEIT_AN || WEHRZIEL_AN) && sonne.current) return meldePflanzenblick(spielkamera, sonne.current);
  }, [spielkamera]);
  useEffect(() => {
    // Die optionale Wasseraufnahme verwendet die Sonnenkarte für sechs weitere Blickrichtungen.
    if (PCF_SPAR_AN && !WASSERREFLEX_AN && SCHATTENART === 'percentage' && sonne.current)
      return begrenzeSonnenwerfer(sonne.current, gl);
  }, []);
  const halbkugel = useRef<THREE.HemisphereLight>(null);
  const ortslicht = MILBINGERLICHT_AN && wiesenbereich;
  const wolkendecke = !geheilt && !MILBINGERKLAR_AN;
  const strassenlicht = tallicht ? (wolkendecke ? TAL_ORTSLICHT.bedeckt : TAL_ORTSLICHT.klar)
    : (wolkendecke ? MILBINGER_WOLKENLICHT : MILBINGER_TAGESLICHT);
  const hoflicht = tallicht ? TAL_ORTSLICHT.hof : MODELLHOF_LICHT;
  const siedlungslicht = useMemo(() => AKTIVE_REGION === 'oental' && musterhausRunde() && SIEDLUNGSLICHT_AN
    ? { ...SIEDLUNG_LICHT, sonnenstand: new THREE.Vector3(...s.sonnenstand) } : undefined, [s.sonnenstand]);
  const bezug = useMemo(() => siedlungslicht && FOERSTERVORLAGE_AN ? foersterbezug() : undefined, [!siedlungslicht]);
  const foersterlicht = useMemo(() => siedlungslicht && bezug
    ? { ...foersterTageslicht(s, bezug), sonnenstand: siedlungslicht.sonnenstand } : undefined, [siedlungslicht, bezug, s]);
  const ortsfoto = !s.kalender && (ortslicht || hofgiebel) ? (wolkendecke ? 'bedeckt' : 'klar') : undefined;
  const bodenfarbe = HEMIBODEN_MESSLAUF ?? s.hemiBoden ?? HEMI_BODEN;
  const fuelllicht = (UMGEBUNG_MESSLAUF ?? s.umgebungStaerke) * (HDRI_AN ? .25 : UMLICHT_AN ? .35 : 1);
  const direktlicht = SONNE_MESSLAUF ?? s.sonneStaerke;
  const umfeldlicht = HDRI_AN ? HDRI_STAERKE : UMLICHT_STAERKE;
  const schatten = SCHATTEN_MESSLAUF ?? s.schatten ?? 1;
  const belichtung = BELICHTUNG_MESSLAUF ?? s.belichtung;
  const lichtbasis = useMemo(() => ortslicht || hofgiebel || siedlungslicht || moorzeit !== undefined ? {
    sonne: new THREE.Color(s.sonne), himmel: new THREE.Color(s.umgebung),
    erde: new THREE.Color(bodenfarbe), nebel: new THREE.Color(s.nebel),
    horizont: new THREE.Color(s.horizont), zenit: new THREE.Color(s.zenit),
  } : null, [ortslicht, hofgiebel, siedlungslicht, s, bodenfarbe, moorzeit]);
  const [takramBereit, setzeTakramBereit] = useState(false);
  const takramAn = typeof location !== 'undefined' && new URLSearchParams(location.search).get('takram') === '1';

  /**
   * Nebel und Himmel gehören zusammen.
   *
   * Der Dunst am Horizont trägt dieselbe Farbe wie der Nebel — nur dann geht fernes
   * Gelände in den Himmel über, statt als Silhouette davor zu kleben. Deshalb steht
   * `dunst` hier nicht als eigener Wert in der Stimmung, sondern kommt aus `nebel`.
   * Vor dem ersten Bild gesetzt: Sonst übersetzt die Programmwache alles einmal ohne Nebel und danach noch einmal mit (D1806).
   */
  useLayoutEffect(() => {
    scene.fog = new THREE.Fog(s.nebel, s.nebelNah, s.nebelFern);
    scene.background = null;
    return () => { scene.fog = null; };
  }, [scene, s]);

  const himmel = useMemo(() => baueHimmel({
    zenit: s.zenit, horizont: s.horizont, dunst: s.nebel, sonne: s.sonne,
    sonnenstand: s.sonnenstand, kalender: s.kalender, scheibe: s.scheibe, hof: s.hof, wolken: s.wolken, klarverlauf: s.klarverlauf, mittagslicht: s.mittagslicht,
    atmosphaere: s.atmosphaere,
  }, ortsfoto), [s, ortsfoto]);
  const regenlicht = useMemo(() => REGENBILD_AN ? { setze: baueRegenlicht(), zuletzt: 0 } : null, []);
  const wehrlicht = useMemo(() => WEHRZIEL_AN ? baueWehrlicht() : null, []);
  useEffect(() => () => wehrlicht?.loese(), [wehrlicht]);
  useLayoutEffect(() => {
    SPIEGELMATERIAL.add(himmel.material as THREE.Material);
  }, [himmel]);
  useEffect(() => {
    setzeHimmel(himmel, {
      zenit: s.zenit, horizont: s.horizont, dunst: s.nebel, sonne: s.sonne,
      sonnenstand: s.sonnenstand, kalender: s.kalender, scheibe: s.scheibe, hof: s.hof, wolken: s.wolken, klarverlauf: s.klarverlauf, mittagslicht: s.mittagslicht,
    });
  }, [himmel, s]);

  /**
   * Belichtung je Stimmung.
   *
   * Die Lichtwerte selbst bleiben unangetastet — sie sind Art Direction. Was fehlte,
   * war der Regler danach: `daemmerung` war auf einem Laptop-Display praktisch
   * schwarz, während dasselbe Bild auf dem Handy lesbar aussah. Tone Mapping mit
   * eigener Belichtung trennt „wie hell ist die Szene gemeint" von „wie hell kommt
   * sie auf diesem Bildschirm an".
   *
   * Die Werte sind gegen ein MacBook-Display gesetzt und ausdrücklich vorläufig.
   */
  useEffect(() => {
    gl.toneMapping = KURVE_MESSLAUF ?? KURVE_VORGABE;
    gl.toneMappingExposure = belichtung;
  }, [gl, belichtung]);
  // Himmelsanteil im Fülllicht je Stimmung (D170) — ein Uniform für alle Set-Pieces.
  useEffect(() => { setzeHimmelStaerke(s.himmelAnteil ?? 0.7); }, [s.himmelAnteil]);

  /**
   * Die Sonne wandert mit dem Spieler.
   *
   * `sonnenstand` ist ein fester Weltpunkt auf Höhe ~55 m. Das Œntal liegt aber
   * zwischen 0 und 775 m über dem Bezugspunkt — der Spieler startet auf 199 m.
   * Eine ortsfeste Lichtquelle hätte ihre Schattenkamera damit unter dem Gelände,
   * und die Schattenberechnung liefert grobe Rechtecke statt Schatten. Als Versatz
   * relativ zum Spieler bleibt die Sonnenrichtung erhalten, die Schattenkamera
   * bleibt aber immer über der Szene.
   */
  useFrame(({ camera, clock }) => {
    // Die Himmelskugel wandert mit der Kamera. Der Shader zwingt sie ohnehin auf die
    // ferne Ebene; sie muss die Kamera nur umschliessen, damit sie das Bild fuellt.
    himmel.position.copy(camera.position);

    const p = ziel.current?.position;
    const l = sonne.current;
    if (PCF_SPAR_AN && l && !l.shadow.map) {
      legePcfKarteAn(l, gl);
      // Auch bei geschlossener Wolkendecke die gerade angelegte Karte einmal befüllen.
      if (wehrlicht) l.shadow.needsUpdate = true;
    }
    if (!p || !l) return;
    wehrlicht?.loese();
    const amHof = hofgiebel ? (1 - THREE.MathUtils.smoothstep(
      Math.hypot(p.x - hofgiebel.ort[0], p.z - hofgiebel.ort[2]), 55, 135))
      * THREE.MathUtils.smoothstep(s.sonneStaerke, .85, 1.8) : 0;
    const amMoor = moorzeit === undefined ? 0 : abendstunde(moorzeit) * abendnaehe(p.x, p.z);
    const amFoerster = foersterlicht ? milbingerLichtanteil(FOERSTER_RAHMEN, p.x, p.z, Infinity) : 0;
    const anSiedlung = amFoerster || (siedlungslicht && SIEDLUNGSRAHMEN_AN ? milbingerLichtanteil(SIEDLUNG_RAHMEN, p.x, p.z, s.sonneStaerke) : 0);
    const ort = s.kalender ? 0 : amMoor || amHof || anSiedlung || (ortslicht ? milbingerLichtanteil(ortslicht.rahmen, p.x, p.z, s.sonneStaerke) : 0);
    LOOK_MILDE.value = amMoor || amHof ? 0 : anSiedlung;
    if (foersterlicht) ORTSWIESE.value.set(1, 1, 1).lerp(FOERSTER_WIESE, amMoor || amHof ? 0 : amFoerster);
    const tageslicht = amMoor ? MOORABEND : amHof ? hoflicht : amFoerster && foersterlicht ? foersterlicht : anSiedlung && siedlungslicht ? siedlungslicht : strassenlicht;
    const misch = THREE.MathUtils.lerp;
    l.position.set(p.x + misch(s.sonnenstand[0], tageslicht.sonnenstand.x, ort),
      p.y + misch(s.sonnenstand[1], tageslicht.sonnenstand.y, ort), p.z + misch(s.sonnenstand[2], tageslicht.sonnenstand.z, ort));
    l.target.position.copy(p);
    l.target.updateMatrixWorld();
    if (RUECKSTRAHL_AN) stelleRuecklicht(lichtrichtung.subVectors(l.position, p).normalize());
    if (HOF_LICHT_AN) {
      const mitte = HOF_UNIFORM.mitte.value;
      const hofAnteil = HOF_UNIFORM.bereit.value
        * (1 - THREE.MathUtils.smoothstep(Math.hypot(p.x - mitte.x, p.z - mitte.y), 44, 65));
      l.shadow.radius = misch(1 + 1.9 * hofAnteil, wolkendecke ? 2.7 : 1.75, ort);
    }
    if (lichtbasis && !s.kalender) {
      // Licht, Horizont und Nebel folgen demselben ortsfesten Übergang. Keine
      // Lichtquellen oder Renderpässe wechseln beim Überschreiten einer Kachel.
      const h = halbkugel.current;
      if (h) {
        h.color.lerpColors(lichtbasis.himmel, tageslicht.himmel, ort);
        h.groundColor.lerpColors(lichtbasis.erde, tageslicht.erde, ort);
        h.intensity = misch(fuelllicht, tageslicht.hemisphaere, ort);
      }
      l.color.lerpColors(lichtbasis.sonne, tageslicht.sonne, ort);
      l.intensity = misch(direktlicht, tageslicht.direkt, ort);
      l.shadow.intensity = misch(schatten, tageslicht.schatten, ort);
      l.shadow.normalBias = .035 * ort;
      // Dachüberstand und Vordach der Siedlung liegen näher an der Wand als der allgemeine Versatz.
      l.shadow.bias = -misch(SCHATTENVERSATZ, Math.min(SCHATTENVERSATZ, .15), anSiedlung) / SCHATTENFERNE;
      const zoom = misch(1, 1.56, ort);
      if (l.shadow.camera.zoom !== zoom) {
        l.shadow.camera.zoom = zoom;
        l.shadow.camera.updateProjectionMatrix();
      }
      gl.toneMappingExposure = misch(belichtung, tageslicht.belichtung, ort);
      if (HDRI_AN || UMLICHT_AN) scene.environmentIntensity = misch(umfeldlicht, tageslicht.umfeld, ort);
      if (scene.fog instanceof THREE.Fog) {
        scene.fog.color.lerpColors(lichtbasis.nebel, tageslicht.dunst, ort);
        scene.fog.near = misch(s.nebelNah, tageslicht.nebelNah, ort);
        scene.fog.far = misch(s.nebelFern, tageslicht.nebelFern, ort);
      }
      const u = (himmel.material as THREE.ShaderMaterial).uniforms;
      if (s.mittagslicht) u.uMittag.value = s.mittagslicht.anteil * (1 - ort);
      const richtung: THREE.Vector3 = u.sonnenrichtung.value;
      richtung.copy(l.position).sub(p).normalize();
      u.sonnenfarbe.value.copy(l.color);
      u.zenit.value.lerpColors(lichtbasis.zenit, tageslicht.himmel, ort);
      u.horizont.value.lerpColors(lichtbasis.horizont, tageslicht.dunst, ort);
      u.dunst.value.lerpColors(lichtbasis.nebel, tageslicht.dunst, ort);
      const versatz: THREE.Vector3 | undefined = fernMaterial.uniforms.uDunstversatz?.value;
      versatz?.set(tageslicht.dunst.r - lichtbasis.horizont.r, tageslicht.dunst.g - lichtbasis.horizont.g,
        tageslicht.dunst.b - lichtbasis.horizont.b).multiplyScalar(ort);
      const fern = fernMaterial.uniforms;
      if (fern.uFernDunst) {
        fern.uFernDunst.value.copy(u.horizont.value);
        fern.uFernSonne.value.copy(richtung);
        fern.uFernDirekt.value.copy(l.color).multiplyScalar(l.intensity / Math.PI);
        if (h) fern.uFernUmfeld.value.copy(h.color).multiplyScalar(h.intensity / Math.PI);
      }
      himmel.userData.ortsfotoAnteil = amHof ? .78 * amHof : ort;
    }
    if (regenlicht) {
      // Das Ortslicht wird in jedem Bild neu gesetzt. Die Bilduhr steht in der Pause (D1096).
      const dt = clock.elapsedTime - regenlicht.zuletzt;
      regenlicht.zuletzt = clock.elapsedTime;
      regenlicht.setze(dt, himmel, fernMaterial, l, halbkugel.current, scene.fog, !!lichtbasis && !s.kalender, s, direktlicht);
      if (wehrlicht) {
        setzeWehrstimmung(camera.position.x, camera.position.z, REGENDECKE.value);
        wehrSonnenkarte(l,WEHRSTIMMUNG[0]!,SCHATTENBLICK_AN);
        const bahn = sonnenbahn(tageszeit);
        setzeWehrsonne(bahn, wehrlicht.setze(WEHRSTIMMUNG[0]!, bahn.hoehe, halbkugel.current, scene.fog, fernMaterial.uniforms));
      }
    }
  });

  return (
    <>
      {/* Der Himmel folgt der Kamera auf z = w und schreibt keine Tiefe.
          Bei spätem Rang können verdeckte Wolken am Tiefentest scheitern. */}
      {!takramBereit && <primitive object={himmel} renderOrder={ZEICHENFOLGE.himmel} />}
      {takramAn && <Suspense fallback={null}><TakramProbe sonnenstand={s.sonnenstand} meldeBereit={setzeTakramBereit} /></Suspense>}
      <hemisphereLight ref={halbkugel} args={[s.umgebung, bodenfarbe, fuelllicht]} />
      {HDRI_AN && <HdriLicht />}
      {UMLICHT_AN && <HimmelLicht s={s} />}
      <directionalLight
        ref={sonne}
        position={s.sonnenstand as unknown as [number, number, number]}
        color={s.sonne} intensity={direktlicht}
        castShadow shadow-mapSize={[SCHATTENKARTE.aufloesung, SCHATTENKARTE.aufloesung]}
        shadow-camera-left={-SCHATTENKARTE.halb} shadow-camera-right={SCHATTENKARTE.halb}
        shadow-camera-top={SCHATTENKARTE.halb} shadow-camera-bottom={-SCHATTENKARTE.halb}
        shadow-camera-layers-mask={1 | (1 << SCHATTENHUELLEN_EBENE)}
        shadow-camera-far={SCHATTENFERNE} shadow-bias={-SCHATTENVERSATZ / SCHATTENFERNE}
        shadow-intensity={schatten}
      />
    </>
  );
}

function BeckenRastwechsel({ ziel, rahmen, trocken, bestaetigt, onTrocken, weite, rechteckig }: {
  ziel: React.RefObject<THREE.Object3D | null>; rahmen: BeckenRahmen; trocken: boolean;
  bestaetigt: boolean; onTrocken: (trocken: boolean) => void; weite: number; rechteckig: boolean;
}) {
  const fernring = Math.round(TEPPICH_HALB * 1.5 * weite);
  const halberTeppich = weite > 1 && !istAus('ferngras') ? fernring : TEPPICH_HALB;
  const puffer = rechteckig
    ? Math.max(KLEIN_STREU_RADIUS, istAus('teppich') ? 0 : halberTeppich) + 8
    : Math.max(TEPPICH_HALB, fernring) + 8;
  const pruefe = useCallback(() => {
    const p = ziel.current?.position;
    if (p && beckenNachRast(trocken, bestaetigt, naheAmBecken(rahmen, p.x, p.z, puffer, rechteckig))) onTrocken(true);
  }, [ziel, rahmen, trocken, bestaetigt, onTrocken, puffer, rechteckig]);
  useLayoutEffect(pruefe, [pruefe]);
  useFrame(pruefe, -1);
  return null;
}

/** Der vorhandene Teich wurde aus feld.teiche entfernt. Dies ist seine einzige Zeichen- und Spiegelebene. */
function Beckenwasser({ stufe, material }: { stufe: Beckenstufe; material: THREE.Material }) {
  const netz = useMemo(() => stufe.wasserGeometrie(), [stufe]);
  useEffect(() => () => netz.dispose(), [netz]);
  useLayoutEffect(() => {
    netz.computeBoundingBox();
    const box = netz.boundingBox;
    if (!box || box.isEmpty()) return;
    const { min, max } = box;
    return meldeSpiegelflaeche({
      x: (min.x + max.x) / 2,
      z: (min.z + max.z) / 2,
      hoehe: stufe.pegel,
      radius: Math.hypot(max.x - min.x, max.z - min.z) / 2,
    });
  }, [netz, stufe.pegel]);
  return <mesh name="Absetzbecken" geometry={netz} material={material} />;
}

/**
 * Spiegelbild auf stillem Wasser (D280, `world/spiegelbild.ts`): meldet die Teiche des Höhenfelds als
 * Spiegelebenen an und rechnet je Bild das Spiegelbild des nächsten — vor dem Hauptbild (Priorität 0,5,
 * `Kontur` zeichnet mit 1).
 */
function Spiegelung({ feld }: { feld: HoehenFeld }) {
  const { gl, scene, camera } = useThree();
  const spiegel = useMemo(() => new Spiegelbild(WEHRUFER_AN,
    ORTSPARAMETER.get('spiegelfelder') !== '0',
    (ORTSPARAMETER.get('spiegelausschnitt') ?? (WELTLOOK_AN || WEHRUFER_AN ? '1' : '0')) === '1'), []);
  useEffect(() => () => spiegel.dispose(), [spiegel]);
  useEffect(() => {
    const ab = feld.teiche.map((t) => {
      let x = 0, z = 0, hoehe = Infinity;
      // Dieselbe Höhe wie die gezeichnete Teichfläche (`baender.ts`: tiefster Uferpunkt auf dem Netz).
      for (const [px, pz] of t.punkte) { x += px; z += pz; }
      hoehe = t.spiegel ?? Math.min(...t.punkte.map(([px,pz]) => spiegelAufFlaeche(feld,px,pz)));
      x /= t.punkte.length; z /= t.punkte.length;
      const radius = Math.max(...t.punkte.map(([px, pz]) => Math.hypot(px - x, pz - z)));
      return meldeSpiegelflaeche({ x, z, hoehe, radius });
    });
    return () => ab.forEach((f) => f());
  }, [feld]);
  useFrame(() => spiegel.aktualisiere(gl, scene, camera as THREE.PerspectiveCamera), 0.5);
  return null;
}

function Grasteppich({ welt, feld, ziel, dichte, weite, strassenmaske, wiesenbereich, moor, strassenwuchs, aufWeg, randbewuchs, talflur, beckenWechsel, kronen }: {
  kronen?: BaumRaster | null;
  beckenWechsel?: Beckenstufe;
  talflur: boolean;
  aufWeg: ReturnType<typeof wegTest>; randbewuchs?: (x: number, z: number) => boolean;
  welt: Weltdaten; feld: HoehenFeld; ziel: React.RefObject<THREE.Object3D | null>; dichte: number; weite: number;
  moor: boolean;
  strassenmaske?: QuerschnittGrasmaske;
  wiesenbereich?: Wiesenbereich;
  strassenwuchs?: Strassenwuchsfeld;
}) {
  // D567. Three fragt sonst beim ersten Teilupload des wandernden Rasters
  // synchron den Treiber ab. WebGL-Standardwerte vorab im State halten.
  const renderer = useThree(s => s.gl);
  useLayoutEffect(() => {
    const gl = renderer.getContext() as WebGL2RenderingContext;
    renderer.state.pixelStorei(gl.UNPACK_ROW_LENGTH, 0);
    renderer.state.pixelStorei(gl.UNPACK_SKIP_PIXELS, 0);
    renderer.state.pixelStorei(gl.UNPACK_SKIP_ROWS, 0);
  }, [renderer]);
  const lokal = GRAS_FEIN ? undefined : wiesenbereich;
  const fotoWeg = useMemo(() => lokal?.kontakt
    ? wegTest(welt, feld, undefined, lokal.kontakt.freigabe, randbewuchs) : aufWeg, [welt, feld, lokal, aufWeg, randbewuchs]);
  const teppich = useMemo(() => baueGrasteppich(feld, aufWeg, dichte, undefined, undefined, 0, 1, strassenmaske, lokal, false, moor, strassenwuchs, talflur, kronen),
    [feld, aufWeg, dichte, strassenmaske, lokal, moor, strassenwuchs, talflur, kronen]);
  // D235: dichte Wiese im Nahfeld, nur auf voller Qualität; `?aus=nahgras` schaltet sie ab.
  const nah = useMemo(() => (dichte >= 1 && !istAus('nahgras')
    ? (GRAS_FEIN ? baueGrasteppich(feld, aufWeg, dichte, NAH_HALB_ECHT, NAH_ZELLE_FEIN, 0, 1, strassenmaske, undefined, false, moor, strassenwuchs, talflur, kronen)
      : GRAS_ECHT ? baueGrasteppich(feld, aufWeg, dichte, NAH_HALB_ECHT, NAH_ZELLE_ECHT, 0, 1, strassenmaske, lokal, false, moor, strassenwuchs, talflur, kronen)
      : baueGrasteppich(feld, aufWeg, dichte, NAH_HALB, NAH_ZELLE, 0, 1, strassenmaske, lokal, false, moor, strassenwuchs, talflur, kronen)) : null),
    [feld, aufWeg, dichte, strassenmaske, lokal, moor, strassenwuchs, talflur, kronen]);
  // D247: Fernring hinter dem Teppich, nur bei Sichtweite „weit“; `?aus=ferngras` schaltet ab.
  const fern = useMemo(() => (weite > 1 && dichte > 0 && !istAus('ferngras')
    ? baueGrasteppich(feld, aufWeg, dichte, Math.round(TEPPICH_HALB * 1.5 * weite), FERN_ZELLE, TEPPICH_HALB, 3, strassenmaske, undefined, false, moor, strassenwuchs, talflur, kronen)
    : null), [feld, aufWeg, dichte, weite, strassenmaske, moor, strassenwuchs, talflur, kronen]);
  const fotoWiese = useMemo(() => lokal && dichte > 0
    ? baueGrasteppich(feld, fotoWeg, dichte, TEPPICH_HALB, TEPPICH_ZELLE_FEIN, 0, 1, strassenmaske, lokal, true, false, strassenwuchs, false, WILDWUCHS_AN ? kronen : undefined)
    : null, [feld, fotoWeg, dichte, strassenmaske, lokal, strassenwuchs, kronen]);
  useEffect(() => () => { teppich.dispose(); nah?.dispose(); fern?.dispose(); fotoWiese?.dispose(); },
    [teppich, nah, fern, fotoWiese]);
  useEffect(() => {
    for (const ring of [teppich, nah, fern, fotoWiese]) {
      const vorlauf = ring?.vorlauf;
      if (vorlauf) vorlauf.onAfterRender = () => {
      // Licht, Nebel und Tonwertkurve können während des Aufbaus wechseln.
        if (ladezeit() !== null) vorlauf.visible = false;
      };
    }
  }, [teppich, nah, fern, fotoWiese]);
  const erstesBild = useRef(true);
  useEffect(() => { erstesBild.current = true; }, [teppich, nah, fern, fotoWiese]);
  useLayoutEffect(() => { if (beckenWechsel) erstesBild.current = true; }, [beckenWechsel]);
  useFrame(({ clock }) => {
    teppich.setzeZeit(clock.elapsedTime);
    nah?.setzeZeit(clock.elapsedTime);
    fern?.setzeZeit(clock.elapsedTime);
    fotoWiese?.setzeZeit(clock.elapsedTime);
    const p = ziel.current?.position;
    // G-141: Alle drei Ringe teilen sich je Bild eine Frist für das Nachziehen, statt ~55 + ~30 ms
    // in einem Bild (D247). Das allererste Füllen läuft ohne Frist, sonst fehlt der Rasen anfangs.
    if (p) {
      const frist = erstesBild.current ? Infinity : performance.now() + TEPPICH_FRIST_MS;
      erstesBild.current = false;
      teppich.ziehNach(p.x, p.z, frist); nah?.ziehNach(p.x, p.z, frist); fern?.ziehNach(p.x, p.z, frist);
      if (fotoWiese && lokal) {
        const r = lokal.rahmen;
        fotoWiese.mesh.visible = p.x > r.x - TEPPICH_HALB && p.x < r.z + TEPPICH_HALB
          && p.z > r.y - TEPPICH_HALB && p.z < r.w + TEPPICH_HALB;
        if (fotoWiese.mesh.visible) fotoWiese.ziehNach(p.x, p.z, frist);
      }
    }
  });
  return <>{<primitive object={teppich.mesh} />}{nah && <primitive object={nah.mesh} />}{fern && <primitive object={fern.mesh} />}
    {fotoWiese && <primitive object={fotoWiese.mesh} />}
    {[teppich, nah, fern, fotoWiese].map(r => r?.vorlauf && <primitive key={r.vorlauf.uuid} object={r.vorlauf} />)}</>;
}

/**
 * Steine und Äste im Nahbereich.
 *
 * Wird beim Gehen nachgezogen statt einmalig verteilt: 30.000 Props über 16 km²
 * lassen den Boden direkt vor dem Spieler leer, und genau dort schaut man hin.
 * D366: Die Grasbüschel dieser Schicht sind entfernt (siehe `streuung.ts`).
 */
function Streuschicht({ feld, ziel, dichte, beckenWechsel }: {
  beckenWechsel?: Beckenstufe;
  feld: HoehenFeld; ziel: React.RefObject<THREE.Object3D | null>; dichte: number;
}) {
  const waldholz = useRef<THREE.InstancedMesh>(null);
  const zweig = useMemo(() => WELTVERFALL_AN ? baueWaldzweig() : null, []);
  const kleinGeo = useMemo(() => baueKleinzeugGeometrie(), []);
  // Steine und Äste bewegen sich nicht — eigenes Material ohne Wind.
  const kleinMaterial = useMemo(() => new THREE.MeshStandardMaterial({
    vertexColors: true, flatShading: !GELAENDEBILD_AN, roughness: 1, metalness: 0,
  }), []);

  // Kein Schattenwurf: Ein Shadow-Texel ist bei ±250 m Schattenkamera und 2048² rund 24 cm, Steine und Äste sind kleiner.
  // D1097: Schatten empfangen sie. Ohne ihn leuchteten sie unter Bäumen und an Hauswänden, als träfe sie volle Sonne.
  // Selbst beschatten können sie sich nicht, weil sie keinen Schatten werfen.
  const kleinMesh = useRef<THREE.InstancedMesh>(null);
  const letzte = useRef(new THREE.Vector3(NaN, NaN, NaN));

  // Dichteänderung erzwingt ein Nachziehen beim nächsten Bild.
  useEffect(() => { letzte.current.set(NaN, NaN, NaN); }, [dichte]);
  useLayoutEffect(() => { if (beckenWechsel) letzte.current.set(NaN, NaN, NaN); }, [beckenWechsel]);

  useFrame(() => {
    const p = ziel.current?.position;
    if (!p) return;
    if (letzte.current.distanceTo(p) < STREU_NACHZIEHEN) return;
    letzte.current.copy(p);

    const k = kleinMesh.current;
    if (k) {
      k.count = streueKleinzeug(feld, p.x, p.z, k, dichte, waldholz.current ?? undefined);
      k.instanceMatrix.needsUpdate = true;
      if (k.instanceColor) k.instanceColor.needsUpdate = true;
      k.computeBoundingSphere();
    }
  });

  return (<>
    {zweig && <instancedMesh ref={waldholz} args={[zweig, kleinMaterial, KLEIN_MAX]} count={0} frustumCulled={!WELTPROGRAMME_AN} receiveShadow castShadow={false} />}
    <instancedMesh
      ref={kleinMesh} args={[kleinGeo, kleinMaterial, KLEIN_MAX]}
      frustumCulled={false} receiveShadow castShadow={false}
    />
  </>);
}

/**
 * Tempo, Schwerkraft und Sprung stehen in `src/spieler/tempo.ts`.
 *
 * Sie standen hier — und dieselben Zahlen gleichzeitig in `tools/masstab.ts` (1,4
 * und 5,0) und im Ledger D18 (3,0 und 7,0). Drei Orte, drei Werte; `npm run
 * masstab` beschrieb dadurch einen Fußgänger, den es im Spiel nicht gibt. Ein
 * reines Modul können die Werkzeuge importieren, eine `.tsx` mit React nicht.
 *
 * 4,2 und 8,5 m/s (bis D412 11,0; seither `content/bewegung.json`) sind schneller als
 * der Mensch: eine bewusste Abweichung vom 1:1-Maßstab an genau einer Stelle (Ledger
 * G-27, D18). 9,81 m/s² und 5,4 m/s
 * Absprung ergeben knapp 1,5 m Sprunghöhe und 1,1 s in der Luft — genug für
 * Geländestufen, zu wenig für Felswände. Genau so gemeint.
 */

/** Eine halbe Schrittlänge in Metern — bestimmt die Frequenz der Laufanimation. */
const SCHRITTLAENGE = 0.9;

/**
 * Klettern.
 *
 * Erkannt wird nicht an den Klippenplatten, sondern am **Höhenfeld**: Wer nach
 * vorne drückt und dort eine Stufe über Brusthöhe vorfindet, greift. Das ist der
 * robustere Weg, weil die Platten aus genau demselben Steilheitskriterium erzeugt
 * werden — die Wand ist immer da, wo das Feld steil ist, und das Feld kennt jeder
 * Frame ohnehin. Eine Prüfung gegen 4.031 Plattengeometrien je Bild wäre teurer
 * und würde an den Rändern danebengreifen.
 *
 * Was das Klettern begrenzt, ist die Ausdauer (`src/spieler/ausdauer.ts`), nicht
 * eine Regel darüber, wo geklettert werden darf. Deshalb gibt es keine
 * ausgewiesenen Kletterstellen: Jede Wand geht, solange der Vorrat reicht.
 *
 * Das Klettertempo (`KLETTERN_TEMPO`) stand hier bis D412 als 2,2 m/s; seither 1,0 m/s
 * aus `content/bewegung.json`, gelesen über `spieler/tempo.ts`.
 */
/** Vortrieb in die Wand beim Klettern. Trägt am Ende über die Kante. */
const KLETTERN_VOR = 0.55;
/**
 * Steiler als das geht zu Fuß nicht mehr.
 *
 * **Das ist der Teil, ohne den Klettern folgenlos wäre.** Bis hierher gab es keine
 * Steigungsgrenze: Die Figur setzte ihre Höhe jedes Bild auf den Boden, also lief
 * sie jede Felswand senkrecht hoch — schneller als jede Kletteranimation es je
 * könnte. Eine Kletterfähigkeit einzubauen, ohne das zu ändern, hätte eine Taste
 * für etwas ergänzt, das man ohnehin schon konnte.
 *
 * Die Grenze selbst (`STEIGUNG_MAX`) steht seit D954 in `spieler/klettern.ts` und ist
 * gleich `KLIPPE_AB_GRAD`: Wo eine Felsplatte steht, muss geklettert werden — und nur da.
 */
const REIT_STEIGUNG_MAX = Math.tan(REIT_MAX_GRAD * Math.PI / 180);

/**
 * Schwimmen — **Korrektur einer falschen Messung.**
 *
 * Die erste Fassung dieser Datei hielt fest, Schwimmen habe im Œntal keinen Ort.
 * Das war falsch, und der Fehler steckte nicht im Schluss, sondern in den Daten:
 * Gemessen wurden nur `welt.linien` (Bäche). Die elf `natural=water`-Flächen der
 * Region standen in `welt.flaechen` und wurden übersehen — der größte Weiher misst
 * 62 × 71 m. Darin schwimmt man.
 *
 * Ab Brusttiefe verliert man den Boden. Der Kopf bleibt knapp unter dem Spiegel,
 * die Schwerkraft ist ausgesetzt, und die Ausdauer läuft — wer sie aufbraucht,
 * treibt langsamer, ertrinkt aber nicht. Ertrinken bestraft Erkundung.
 */
/** Wie tief der Kopf unter dem Wasserspiegel liegt. */
const SCHWIMM_TIEFGANG = 1.15;

/**
 * Weite Ebene der Kamera. War 1500 — das reichte für die Region und für nichts sonst.
 *
 * Die Zahl ist **gemessen, nicht geschätzt**: Die entfernteste Ecke der
 * Fernlandgeometrie liegt 8.460 m von der Regionsmitte (`.cache/fernzaehl.ts`),
 * und der Spieler kann sich davon noch einmal bis zu 2.800 m entfernen — also
 * 11,3 km im schlechtesten Fall. Mein erster Wert war 9.000 und hätte die
 * Diagonale abgeschnitten; ein abgeschnittener Bergzug ist genau der Fehler,
 * den diese Kulisse beheben soll.
 *
 * Der Preis ist Tiefenpufferauflösung: `far/near` steigt von 7.500 auf 60.000.
 * Der Verlust trifft die Ferne, und dort steht ein einziges, überschneidungs-
 * freies Blatt Geometrie. Wenn hier je Z-Fighting auftaucht, ist `near` der
 * Hebel, nicht `far`.
 */
const KAMERA_FERN = 12000;

export { NEIGUNG_START } from '../spieler/blickneigung.js';

type FreieKampfBewegung = { vor: number; seit: number; rennen: boolean; boden: boolean };

type Laufschritt = {
  ducken?: number;
  wasser: Wasserbewegung;
  phase: number;
  tempo: number;
  laufwinkel: number;
  bremst: boolean;
  kurve: boolean;
  sprintbahn?: boolean;
  ausdauerAnteil?: number;
  kimodo?: Kimodoschritt;
  /** Freier Wurf seit Tastendruck, unabhängig vom Luftclip (auch im Sattel). */
  wurf?: boolean;
  /** D1331: Bremsung dieses Auslaufens, m/s². */
  bremse?: number;
  /** D1333: Richtung des Wegs in der Welt (rad, 0 = −Z), gilt nur in Bewegung. */
  bahn?: number;
  /** D797: Was gerade eine freie Hand braucht; Sprünge und Stürze gezählt. */
  haende: Handlage;
};

/** D1821: Tempo des Wassers am Ort der Figur, je Bild überschrieben. */
const SOG: [number, number] = [0, 0];

/** Dasselbe Lot für Bewegung und Sohlen. */
function nahwasserAn(feld: HoehenFeld, wehrwasser?: Wehrwasser, beckenStufe?: Beckenstufe, beckenRahmen?: BeckenRahmen) {
  return (x: number, z: number, boden: number, probe?: Wasserprobe) => {
    // Im gesamten Sonderbecken gilt die eigene Stufe. Fehlt im Nahwasser
    // dagegen noch eine Quellkachel, bleibt ihr Zustand unbekannt.
    if (!wehrwasser || (beckenStufe && beckenRahmen && x >= beckenRahmen[0] && z >= beckenRahmen[1]
      && x <= beckenRahmen[2] && z <= beckenRahmen[3])) return null;
    const lot = wehrwasser.messe(x, z, boden, probe), tiefer = feld.staubecken?.gefallen(x, z) ?? 0;
    // D1367: Das Lot misst die gebaute Fläche; gezeichnet liegt sie nach dem Sieg tiefer.
    return lot && tiefer > 0 ? { ...lot, pegelY: lot.pegelY === undefined ? undefined : lot.pegelY - tiefer, watTiefe: Math.max(0, lot.watTiefe - tiefer) } : lot;
  };
}

/** Bewegt die Spielfigur auf der Trittfläche und begrenzt den Schritt an Hindernissen. */
function Spieler({ gurt, lernbogen, lastKg, naesse, stoff, eimer, erholung = 1, feld, treiber, ziel, gier, neigung, schritt, kollision, ausdauer, sprintAktiv, reitet,
                   gleiterFrei, onGleiten, meldeRand, stoecke, kampfSperre, kampfZielt, kampfFigur, imKampf, freieKampfBewegung, rollenzustand, sprung, anzug, tauchluft, tauchlage, onKoerper, landung, luft, beckenStufe, beckenRahmen, wehrwasser, durchlass = null }: {
  /** D1821: Mitte des mittleren Durchlasses am Wehr; dort reisst der Abfluss mit. */
  durchlass?: readonly [number, number, number] | null;
  gurt?: Gurt;
  lernbogen?: Lernbogen;
  lastKg: number;
  naesse?: Kleidernaesse;
  stoff?: Kleidungswerte['stoff'];
  eimer?: Eimeranschluss;
  /** D906: Faktor der Kleidung auf die Erholung der Ausdauer. */
  erholung?: number;
  wehrwasser?: Wehrwasser;
  treiber?: readonly Treibstamm[];
  beckenRahmen?: BeckenRahmen;
  beckenStufe?: Beckenstufe;
  /** D458: Landezustand für die Figur (`figur/landung.ts`) — nur Bild, die Regel des Fallschadens bleibt D412. */
  landung?: React.RefObject<Landung>;
  /** D461: Luftzustand für die Figur (`figur/sprung.ts`) — nur Bild; Absprung und Schwerkraft bleiben, wie sie sind. */
  luft?: React.RefObject<Luft>;
  feld: HoehenFeld;
  /** Versetzen (D179): Liegt hier ein Punkt, steht die Figur im nächsten Bild dort, auf dem Boden. */
  /** Versetzen (D179), optional mit Blick (D183: Aufwachen schaut zur Zuflucht). */
  sprung?: React.RefObject<[number, number, number?] | null>;
  ziel: React.RefObject<THREE.Object3D | null>;
  gier: React.RefObject<number>;
  neigung: React.RefObject<Blickneigung>;
  /** Laufphase in Radiant und aktuelles Tempo — die Figur hängt daran. */
  schritt: React.RefObject<Laufschritt>;
  kollision: Kollisionsfeld;
  /** Ausdauerzustand. Der Balken liest ihn, deshalb liegt er außerhalb. */
  ausdauer: React.RefObject<Ausdauerzustand>;
  sprintAktiv?: React.RefObject<boolean>;
  /** Sitzt der Spieler auf? Als Ref, damit ein Umschalten kein Neuaufsetzen auslöst. */
  reitet: React.RefObject<boolean>;
  /** Ist der Gleiter frei? Abgeleitet aus dem Weltzustand, siehe `spieler/gleiten.ts`. */
  gleiterFrei?: React.RefObject<boolean>;
  /** Meldet, ob gerade geglitten wird — für die Anzeige. Nur bei Änderung. */
  onGleiten?: (gleitet: boolean) => void;
  /** D412: Trägt die Figur einen Anzug (Tauchzeug)? Dann läuft die Kälteuhr nicht. */
  anzug?: React.RefObject<boolean>;
  tauchluft?: React.RefObject<Tauchluft>;
  tauchlage?: React.RefObject<Tauchlage>;
  /**
   * D412: Sturz und Kälte (`spieler/bewegung.ts`). `leben` ist, was davon übrig bleibt (0 … 1).
   * Sturz bei jedem Aufprall mit Schaden, Kälte nur beim Übergang „sinkt“ und „aufgebraucht“.
   */
  onKoerper?: (art: 'sturz' | 'kaelte', leben: number) => void;
  /** Wird in jedem Bild gerufen, in dem an der Regionsgrenze geklemmt wird. */
  meldeRand?: (seite: Seite | null) => void;
  /** Zustand der beiden Daumenknüppel — die Anzeige liegt im DOM und liest ihn. */
  stoecke?: React.RefObject<Stoecke>;
  /** Hält die Laufeingabe an, solange der Kampf die Figur führt (Schlag, Rolle). */
  kampfSperre?: React.RefObject<boolean>;
  /** Ein Ziel ist aufgeschaltet: Der Blick gehört dem Ziel, Q/E und Ziehen drehen nicht (D168). */
  kampfZielt?: React.RefObject<boolean>;
  /** D942: Wo das aufgeschaltete Ziel steht. */
  kampfFigur?: React.RefObject<KampfFigur | null>;
  imKampf: boolean;
  freieKampfBewegung: React.RefObject<FreieKampfBewegung>;
  rollenzustand: React.RefObject<Rollenzustand>;
}) {
  const { gl } = useThree();
  const eingabe = benutzeSteuerung(gl.domElement, stoecke);
  useLayoutEffect(() => {
    const rollen = rollenzustand.current;
    rollen.druck = () => eingabe.current.rolleUm;
    rollen.verbrauche = zeit => {
      eingabe.current.rolleUm = restlicherRollendruck(eingabe.current.rolleUm, zeit);
    };
  }, [eingabe, rollenzustand]);
  /** Senkrechte Geschwindigkeit in m/s. Positiv heißt aufwärts. */
  const steigen = useRef(0);
  const drift = useRef({ x: 0, z: 0 });
  const sog = useRef({ x: 0, z: 0 });
  const natur = PHYSIK_AKTIV && !imKampf;
  /** Klettert der Spieler gerade? Nur für die Anzeige und die Zehrung. */
  const klettert = useRef(false);
  const sprint = useRef({ x: 0, z: 0, aktiv: false });
  /** Laufender Fall: Scheitel und ob der Gleiter von Hand eingeklappt wurde. */
  const fall = useRef<Fall>(neuerFall(0));
  /** Letzter gemeldeter Gleitzustand — damit nur Änderungen nach oben gehen. */
  const gleitetVor = useRef(false);
  /** D412: Kälteuhr im tiefen Wasser und die zuletzt gemeldete Stufe (0 warm, 1 sinkt, 2 leer). */
  const kaelte = useRef(neueKaelte());
  const kaelteStufe = useRef(0);
  const tauchgang = useRef(neuerTauchgang(tauchluft?.current));
  const ortsblick = useRef(neuerOrtsblick());
  const erstmalsImWasser = useRef(true);

  const nahwasser = nahwasserAn(feld, wehrwasser, beckenStufe, beckenRahmen);

  function lotAn(x: number, z: number, sohle: number, tiefe: number, pegelY?: number) {
    if (tiefe < SCHWIMMEN_AB) return null;
    // Maßgeblich ist der vorhandene gezeichnete Pegel. Das nominelle Flussbett
    // reicht dafür nicht: Dort können Netz und Wassertiefe auseinanderliegen.
    const spiegel = pegelY ?? beckenStufe?.spiegelAn(x, z)
      ?? feld.teiche.find(t => imPolygon([x, z], t.punkte))?.spiegel;
    return spiegel === undefined ? null : tauchlot(sohle, spiegel, tiefe, SCHWIMMEN_AB, SCHWIMM_TIEFGANG);
  }

  useSpielbild((_, rohDt) => {
    if (treiber) treibschritt(treiber, Math.min(rohDt, .1), FLUTPEGEL[1]);
    if (sprintAktiv) sprintAktiv.current = false;
    const p = ziel.current?.position;
    if (!p) return;
    if (LIEGEGRAS_AN) LIEGEGRAS.schritt(p.x, p.z, rohDt);
    if (sprung?.current) {
      if (ANKUNFTSBLENDE_AN) ANKUNFTSBLENDE.schliesse(performance.now());
      const [sx, sz, sb] = sprung.current;
      sprung.current = null;
      schritt.current.laufwinkel = 0;
      schritt.current.bremst = false;
      schritt.current.kurve = false;
      schritt.current.wasser.versetzung++;
      if (KIMODO) schritt.current.kimodo!.rollenschritt(sprint.current, p, 0, false, VIDEOCLIPS);
      sprint.current.aktiv = false; sprint.current.x = 0; sprint.current.z = 0;
      if (sb !== undefined) gier.current = sb;
      p.set(sx, trittflaeche(feld).hoehe(sx, sz), sz);
      steigen.current = 0; fall.current = neuerFall(p.y);
      if (KIMODO) {
        schritt.current.wurf = false;
        if (luft?.current) luft.current.einfedern = undefined;
      }
      drift.current.x = drift.current.z = 0; sog.current.x = sog.current.z = 0;
      kaelte.current = neueKaelte(); kaelteStufe.current = 0;
      tauchgang.current = neuerTauchgang(tauchluft?.current ?? tauchgang.current.luft);
      erstmalsImWasser.current = true;
    }
    // Nach einem Tab-Wechsel kommt ein riesiges dt — sonst teleportiert man.
    const dt = Math.min(rohDt, 0.1);
    // Im Kampf gehört die Figur während Schlag und Rolle dem Kampf (ADR-0007):
    // keine Laufeingabe, kein Sprung. Eine Kopie statt die Eingabe zu
    // überschreiben — `vor`/`seit` werden nur bei Tastenereignissen neu
    // berechnet, ein genulltes Feld bliebe nach der Rolle stehen.
    const e0 = eingabe.current;
    const kampfbewegung = freieKampfBewegung.current;
    const rollen = rollenzustand.current;
    rollen.landung = false;
    kampfbewegung.boden = false;
    kampfbewegung.vor = e0.vor;
    kampfbewegung.seit = e0.seit;
    kampfbewegung.rennen = e0.rennen;
    // D864: Im Gespräch läuft das Bild weiter, die Spielfigur steht.
    const sperre = (kampfSperre?.current ?? false) || LAGE.gespraech !== null || LAGE.ortsfenster !== null || ANKUNFTSBLENDE.zu || (LADEBILD_AN && ladezeit() === null);
    const zielt = kampfZielt?.current ?? false;
    // Der Kampf hat oben die echten Achsen erhalten. Im Stand gelten sie
    // bis zur Entscheidung über K nur für die Richtung des Ausweichens.
    if (KIMODO) rollen.wartetImStand = ausweichhalt(schritt.current.tempo, rollen.warteblick?.());
    const e = sperre || rollen.wartetImStand ? { ...e0, vor: 0, seit: 0, springen: !sperre && e0.springen, rennen: false } : e0;
    if (e !== e0) e0.springen = false;
    if (!zielt && !rollen.wartetImStand && kampfFigur?.current?.phase !== 'schritt') gier.current += e0.drehRate * dt + e0.drehDelta;
    if (LAGE.gespraech !== null && ziel.current) gier.current = blickImGespraech(gier.current, ziel.current.position, dt);
    if (ORTSBLICK && ziel.current) gier.current = ortsblick.current(gier.current, ziel.current.position, dt,
      zielt || e0.drehRate !== 0 || e0.drehDelta !== 0 || e0.vor !== 0 || e0.seit !== 0);
    neigeBlick(neigung.current, e0, dt, !zielt && (e.vor !== 0 || e.seit !== 0));
    e0.drehDelta = 0;

    const g = gier.current;
    // Blickrichtung ist -Z, um `gier` um die Y-Achse gedreht.
    const blickX = -Math.sin(g), blickZ = -Math.cos(g);

    // Zustand VOR der Bewegung. Die Steigungsprüfung braucht den Ausgangsboden,
    // und ob man springen darf, entscheidet sich am Standort, nicht am Ziel.
    const bodenAlt = trittflaeche(feld).hoehe(p.x, p.z);
    const amBoden = bodenkontakt(p.y, bodenAlt, steigen.current);

    // Bewegungsrichtung in der Ebene, normiert. Getastet wird dorthin, wohin man
    // geht — beim Seitwärtsgehen an einer Wand entlang ist das nicht der Blick.
    const wasserfeld = beckenStufe?.feld ?? feld;
    // D1707. Ortswetter vor dem ersten Lot festlegen, damit beide Lote
    // und das nachfolgende Bild auch beim Wetterwechsel zusammenpassen.
    const bachwetter = BACHFEIN.pegel && WETTER_AN
      ? WETTER.amOrt(p.x, p.z, p.y * MASSSTAB.stauchung / MASSSTAB.ueberhoehung) : undefined;
    const wasserAmStart = nahwasser(p.x, p.z, bodenAlt);
    const sw = schritt.current;
    const imTauchgang = tauchgang.current.modus !== 'oberflaeche';
    if (wasserAmStart === undefined && imTauchgang) {
      // Der Spieler bleibt am letzten belegten Ort, bis dessen Lot wieder vorliegt.
      sw.tempo = 0;
      return;
    }
    const tiefe = wasserAmStart?.watTiefe ?? (aufSteg(feld, p.x, p.z) ? 0 : wasserfeld.wasserTiefe(p.x, p.z));
    const lauf = sprint.current;
    let rohX = blickX * e.vor + Math.cos(g) * e.seit;
    let rohZ = blickZ * e.vor - Math.sin(g) * e.seit;
    let laenge = Math.hypot(rohX, rohZ);
    // Unter dem Rolltor erst wieder aufrichten, wenn die Schultern frei sind.
    const unterTor = DORFHEUTE_AN && SCHLEICHEN_AN && sw.ducken===1 &&
      (kollision.sturzHoehe?.(p.x,p.z) ?? Infinity) < GROESSE.spieler;
    if (unterTor) e.springen=false;
    const freierSprint = !imKampf && !reitet.current && amBoden && tiefe < WATEN_AB
      && !klettert.current && !e.springen && !sperre && !zielt;
    if (KIMODO) {
      const aktion = kampfFigur?.current;
      const rollzeit = !imKampf && aktion?.phase === 'rolle' && aktion.rolleBlick !== null && (e0.vor || e0.seit)
        ? Math.min(dt * ZEITLUPE, aktion.rolleDauer - aktion.zeit) : 0;
      // Roll in held-clips-video setzt links vor, der ältere Clip rechts.
      if (sw.kimodo!.rollenschritt(lauf, p, rollzeit, freierSprint && laenge > 0, VIDEOCLIPS)) {
        sw.laufwinkel = Math.atan2(-lauf.x, -lauf.z) - g;
      }
    }
    // Nur an Land. Gebundenes Wasser wiegt auch im abgelegten Stück mit.
    const wetter = BACHFEIN.pegel ? bachwetter : WETTER_AN ? WETTER.amOrt(p.x, p.z, p.y * MASSSTAB.stauchung / MASSSTAB.ueberhoehung) : undefined;
    const tritt = wetter && freierSprint ? trittBeiNaesse(wetter.bodennaesse, feld.biom(p.x, p.z)) : undefined;
    const gepaeck = naesse ? lastKg + naesse.kg : lastKg;
    const schrittweite = (stoff?.schritt ?? 1) * (tritt?.tempo ?? 1);
    const ducken = unterTor || SCHLEICHEN_AN && freierSprint && !!e.ducken;
    const auslaufen = lauf.aktiv && laenge === 0;
    sw.kurve = false;
    // D1331: Auch der Laufschritt läuft an und aus, und der Körper dreht in die Laufrichtung.
    const laufbahn = AUFNAHMEN || !!tritt;
    const trab = laufbahn && !e.rennen && lauf.x ** 2 + lauf.z ** 2 <= (GEHEN + .02) ** 2;
    sw.sprintbahn = freierSprint && (((laufbahn || e.rennen || ducken) && laenge > 0) || auslaufen);
    sw.bremst = freierSprint && auslaufen;
    // Beim Auslaufen gilt eine Bremsung bis zum Stand, sonst passt der Bremsschritt nicht zum Weg.
    if (!auslaufen) sw.bremse = trab ? BEWEGUNG.laufen.laufBremsen : BEWEGUNG.laufen.sprintBremsen;
    if (sw.sprintbahn) {
      // Beschleunigung in der Weltebene begrenzen: Vortrieb abbauen und quer
      // aufbauen, bevor die nächste Stützphase das volle Sprinttempo trägt.
      const faktor = (ducken ? BEWEGUNG.schleichen.tempo : laufbahn && !e.rennen ? GEHEN : RENNEN) / Math.max(1, laenge);
      const vx = rohX * faktor, vz = rohZ * faktor;
      // Auch eine gerade Kehrtwende braucht den Standfuß. Ihre Querkomponente ist null.
      sw.kurve = lauf.aktiv && (Math.abs(lauf.x * vz - lauf.z * vx) > .001 || lauf.x * vx + lauf.z * vz < 0);
      if (KIMODO) {
        const steg = aufSteg(feld, p.x, p.z);
        sw.kimodo!.lenke(lauf, vx, vz, dt, tiefe > 0 || (!steg && feld.nass(p.x, p.z) > 0),
          !steg && kimodoLose(feld, p.x, p.z));
      } else if (naesse) {
        const grenze = auslaufen ? sw.bremse ?? BEWEGUNG.laufen.sprintBremsen : trab ? BEWEGUNG.laufen.laufAntritt : BEWEGUNG.laufen.sprintAntritt;
        lenkeMitLast(lauf, vx, vz, dt, auslaufen, tritt ? Math.min(grenze, tritt.grenze) : grenze, gepaeck, schrittweite);
      } else lenkeSprint(lauf, vx, vz, dt, auslaufen, auslaufen ? sw.bremse : trab ? BEWEGUNG.laufen.laufAntritt : undefined);
      lauf.aktiv = Math.hypot(lauf.x, lauf.z) > .001;
      rohX = lauf.x / RENNEN; rohZ = lauf.z / RENNEN;
      laenge = Math.hypot(rohX, rohZ);
      // D1462: Solange K offen ist, folgt der Körper auch dem Rest des Antritts nicht mehr.
      if (lauf.aktiv && !rollen.wartetImStand) {
        const winkel = Math.atan2(-lauf.x, -lauf.z) - g;
        if (laufbahn) { // D1331: begrenzte Drehung, sonst reisst es den Körper beim Loslaufen in einem Bild herum.
          const rest = Math.atan2(Math.sin(winkel - sw.laufwinkel), Math.cos(winkel - sw.laufwinkel)), weit = BEWEGUNG.laufen.laufDrehen * Math.PI / 180 * dt;
          const neu = sw.laufwinkel + Math.max(-weit, Math.min(weit, rest));
          sw.laufwinkel = Math.atan2(Math.sin(neu), Math.cos(neu));
        } else sw.laufwinkel = Math.atan2(Math.sin(winkel), Math.cos(winkel));
      }
    } else {
      lauf.aktiv = false;
      if (!freierSprint) sw.laufwinkel = 0;
      else if (laenge > 0) sw.laufwinkel *= Math.exp(-dt / FIGUR.drehen.huefte);
    }
    const richtX = laenge > 0 ? rohX / laenge : blickX;
    const richtZ = laenge > 0 ? rohZ / laenge : blickZ;

    // ---- Was liegt voraus? -------------------------------------------------
    const vorausBoden = trittflaeche(feld).hoehe(p.x + richtX * TAST_WEITE, p.z + richtZ * TAST_WEITE);
    const steigung = (vorausBoden - bodenAlt) / TAST_WEITE;
    if (KIMODO && sw.kimodo) {
      sw.kimodo.steigung = steigung;
      sw.kimodo.quersteigung = (trittflaeche(feld).hoehe(p.x - richtZ * TAST_WEITE, p.z + richtX * TAST_WEITE) - bodenAlt) / TAST_WEITE;
    }
    const stufe = vorausBoden - p.y;

    // Wasser am Standort. Ein Reittier ist hoch genug, dass ein 85-cm-Bach es
    // nicht bremst — im Sattel bleibt ein Bach ein Bach. Tiefes Wasser wirft
    // allerdings auch den Reiter ab: Ein Steinbock schwimmt nicht mit Last.
    // Über dem Wasserspiegel noch im freien Fall, auch über einem tiefen Lot.
    const schwimmt = tiefe >= SCHWIMMEN_AB && (!natur || p.y <= (wasserAmStart?.pegelY
      ?? beckenStufe?.spiegelAn(p.x, p.z) ?? bodenAlt + tiefe));
    const ausgeruestet = !!anzug?.current && !reitet.current;
    const mitTauchzeug = ausgeruestet && !imKampf;
    const watet = !schwimmt && !reitet.current && tiefe >= WATEN_AB && (!natur || tiefe < SCHWIMMEN_AB);

    const grenze = reitet.current ? REIT_STEIGUNG_MAX : STEIGUNG_MAX;

    // Klettern: nach vorne drücken, eine Wand vor sich (`spieler/klettern.ts`), Ausdauer übrig.
    //
    // D1636: Im flachen Wildbach ist der Grund fest. Ein Block am Ausstieg
    // darf das Vorwärtsklettern mit freien Händen nicht sperren.
    const bachtritt = watet && feld.wildbach?.profil(p.x,p.z);
    klettert.current = !reitet.current && (!watet || !!bachtritt) && !schwimmt
      && laenge > 0.3 && e.vor > 0.3
      && wandVoraus(klettert.current, steigung, stufe) && reicht(ausdauer.current);

    // ---- Gleiten -----------------------------------------------------------
    // Muss VOR der waagerechten Bewegung stehen: Am Gleiter gilt ein eigenes
    // Vorwärtstempo, und der Sprungwunsch dieses Bildes faltet ihn zusammen,
    // statt einen Sprung auszulösen (in der Luft springt ohnehin niemand).
    const g0 = gleitSchritt(fall.current, {
      y: p.y,
      steigen: steigen.current,
      amBoden,
      // Am Fels, im Wasser und im Sattel geht kein Gleiter auf. Beim Klettern
      // hängt man an der Wand; wer aus dem Sattel fällt, fällt.
      gesperrt: klettert.current || schwimmt || watet || reitet.current,
      frei: gleiterFrei?.current ?? false,
      falten: !amBoden && e.springen,
    });
    fall.current = g0.fall;
    const gleitet = g0.gleitet;
    if (gleitet) e.springen = false;   // in der Luft ist die Taste das Falten
    if (gleitet !== gleitetVor.current) { gleitetVor.current = gleitet; onGleiten?.(gleitet); }

    const tempo = klettert.current ? KLETTERN_VOR
      // Erschöpft treibt man nur noch, statt zu schwimmen — spürbar langsamer,
      // aber nie null. Wer im Teich stehenbleibt, kommt sonst nie wieder heraus.
      : schwimmt ? schwimmtempo(mitTauchzeug, SCHWIMMEN_TEMPO, reicht(ausdauer.current))
      : watet ? WATEN_TEMPO
      // Am Gleiter zieht die Luft: Man fliegt in Blickrichtung, auch ohne zu
      // drücken. Steuern heißt hier drehen, nicht schieben.
      : gleitet ? GLEIT_TEMPO
      : reitet.current ? (e.rennen ? REITEN_RENNEN : REITEN_GEHEN)
      : e.rennen || auslaufen || ((laufbahn || ducken) && sw.sprintbahn) ? RENNEN : GEHEN;
    // Am Gleiter trägt es einen auch ohne Eingabe nach vorn — ein Gleiter, der
    // stehenbleibt, wenn man den Finger hebt, ist ein Fallschirm. Gesteuert wird
    // über den Blick; deshalb die Blickrichtung als Rückfall, nicht null.
    const [fahrX, fahrZ] = gleitet && laenge < 0.05
      ? [blickX, blickZ]
      : [rohX / Math.max(1, laenge), rohZ / Math.max(1, laenge)];
    let dx = fahrX * tempo * dt, dz = fahrZ * tempo * dt;
    let schirm: ReturnType<typeof gleitbahn> | undefined;
    if (natur) {
      if ((schwimmt || imTauchgang) && wasserAmStart?.strom && !sperre) {
        driftSchritt(drift.current, wasserAmStart.strom, dt);
        dx += drift.current.x * dt;
        dz += drift.current.z * dt;
      } else drift.current.x = drift.current.z = 0;

      if (gleitet) {
        schirm = gleitbahn(lauf, steigen.current, fahrX, fahrZ, wetter ?? windtempo(p.x, p.z, WINDZEIT.value), dt);
        dx = schirm.dx;
        dz = schirm.dz;
      } else if (!amBoden && !klettert.current && !schwimmt && !imTauchgang && !watet) {
        // Ohne Bodenkraft den waagerechten Impuls mitnehmen.
        dx = lauf.x * dt;
        dz = lauf.z * dt;
      } else if (amBoden && !klettert.current && !schwimmt && !watet && !auslaufen && laenge > 0) {
        const hand = eimer?.lauf.current;
        const zusatz = eimer && hand?.wo === 'hand' ? eimerlast(eimer.regeln.liter * hand.fuellung) : 0;
        const eben = reitet.current ? tempo : ducken ? BEWEGUNG.schleichen.tempo : e.rennen ? RENNEN : GEHEN;
        const maximum = hangtempo(eben, Math.max(-grenze, steigung), gepaeck + zusatz, reitet.current) * (reitet.current ? 1 : schrittweite);
        const anteil = Math.min(1, maximum * dt / (Math.hypot(dx, dz) || 1));
        dx *= anteil;
        dz *= anteil;
      }
    } else if (naesse && !imKampf && amBoden && !sw.sprintbahn && !klettert.current && !schwimmt && !watet && !gleitet) {
      // Der Sprint hat die Last schon im Zieltempo. Ohne Physikprobe nur die ebene Wegarbeit.
      const anteil = hangtempo(reitet.current ? 1 : schrittweite, 0, gepaeck, reitet.current);
      dx *= anteil;
      dz *= anteil;
    }
    const zielOrt = zielt && amBoden ? kampfFigur?.current?.fokus : null;
    if (zielOrt) [dx, dz] = bremseUmkreisen(dx, dz, zielOrt.x - p.x, zielOrt.z - p.z, dt);

    // Zu steil heißt: der Schritt findet nicht statt. Nur bergauf und nur mit
    // Bodenkontakt — in der Luft steuert man frei, und bergab rutscht man eben.
    const zuSteil = amBoden && !klettert.current && steigung > grenze;

    // D1821: Im Durchlass reisst der Abfluss die Figur mit, bis das Wasser sie stehen lässt. Gegen ihn kommt sie nur watend oder schwimmend an.
    let sogX = 0, sogZ = 0, schubX = 0, schubZ = 0, eigenX = 0, eigenZ = 0;
    if (WEHRZIEL_AN) {
      // D1788: Sog und Sturzbach sind ein Wasser. Am Ende des Durchlasses gehen sie weich ineinander über, der Schwung bleibt.
      const ab = durchlass ? p.x - durchlass[0] : 0, frei = !sperre && !imKampf;
      const g = durchlass && frei && durchlassstrom(Math.min(ab, LAUF.bis), p.y - durchlass[1], p.z - durchlass[2], tiefe, SOG) ? soganteil(ab, LAUF.bis) : 0;
      const schub = FLUTPEGEL[1] > 0 ? sturzschub(p.x, p.z, p.y) : null;
      if (!frei || (!g && (schwimmt || imTauchgang))) {
        sog.current.x = sog.current.z = 0;
        if (schub) { eigenX = dx / dt; eigenZ = dz / dt; schubX = schub[0]; schubZ = schub[1]; dx += schub[0] * dt; dz += schub[1] * dt; }
      } else {
        zieheWasser(sog.current, g, SOG, schub, dt, amBoden && !klettert.current && !schwimmt && tiefe < .05);
        if (amBoden && !klettert.current && !schwimmt) hangfest(sog.current, trittflaeche(feld).hoehe, p.x, p.z, TAST_WEITE, grenze);
        sogX = sog.current.x * dt; sogZ = sog.current.z * dt;
        // Die Watbremse des Durchlasses läuft mit demselben Anteil aus.
        const eigen = Math.hypot(dx, dz), hoechstens = (tempo + ((schwimmt ? SCHWIMMEN_TEMPO : WATEN_TEMPO) - tempo) * g) * dt;
        if (g && eigen > hoechstens) { dx *= hoechstens / eigen; dz *= hoechstens / eigen; }
        eigenX = dx / dt; eigenZ = dz / dt; schubX = sog.current.x; schubZ = sog.current.z;
      }
    } else if (durchlass && !sperre && !imKampf && durchlassstrom(p.x - durchlass[0], p.y - durchlass[1], p.z - durchlass[2], tiefe, SOG)) {
      driftSchritt(sog.current, SOG, dt); sogX = sog.current.x * dt; sogZ = sog.current.z * dt;
      const eigen = Math.hypot(dx, dz), hoechstens = (schwimmt ? SCHWIMMEN_TEMPO : WATEN_TEMPO) * dt; if (eigen > hoechstens) { dx *= hoechstens / eigen; dz *= hoechstens / eigen; }
      eigenX = dx / dt; eigenZ = dz / dt; schubX = sogX / dt; schubZ = sogZ / dt;
    } else sog.current.x = sog.current.z = 0;

    const startX = p.x, startZ = p.z;
    let tauchgrenze: ReturnType<typeof tauchschrittGrenze> = null;
    // Ein treibender Stamm erreicht auch eine reglos schwimmende Figur.
    const holz = natur && schwimmt ? treiber : undefined;
    if (((dx !== 0 || dz !== 0) && !zuSteil) || holz || sogX || sogZ) {
      /**
       * Der Regionsrand.
       *
       * Bis 20.08.2026 stand hier eine unsichtbare Wand **8 m vor** der
       * Geländekante, ohne jede Rückmeldung: Die Figur blieb mitten auf offener
       * Wiese stehen, die Laufanimation lief weiter, und dahinter war leerer
       * Dunst (G-101). Zwei Dinge sind jetzt anders.
       *
       * **Das Fernland** zeichnet echtes Gelände bis 6 km hinaus (D85). Damit
       * liest sich das Anhalten nicht mehr als „die Welt hört auf", sondern als
       * „weiter geht es nicht" — dasselbe, was eine Bergflanke im echten Inntal
       * auch tut.
       *
       * **Der Rand liegt jetzt an der Kante**, nicht 8 m davor. Die 8 m stammten
       * aus der Zeit, als das Gelände dort im Nichts endete und man nicht
       * hinuntersehen sollte. `RAND` von 1,5 m bleibt, damit die Figur nicht
       * halb über der Schürze steht.
       *
       * Gemeldet wird es einmal, nicht dauernd: `amRand` wird gesetzt, sobald
       * die Klemmung wirklich greift, und die Szene reicht es nach oben. Eine
       * Meldung bei jedem Bild wäre schlimmer als keine.
       */
      const RAND = 1.5;
      const halbB = feld.breiteMeter / 2 - RAND;
      const halbT = feld.tiefeMeter / 2 - RAND;
      let [kx, kz] = kollision.schiebeRaus(p.x + (zuSteil ? 0 : dx) + sogX, p.z + (zuSteil ? 0 : dz) + sogZ, p.y, ducken && sw.ducken===1);
      if (holz) [kx, kz] = holzkontakt(holz, kx, kz, p.y, p.y + GROESSE.spieler, SPIELER_RADIUS,
        BEWEGUNG.tragtier.reiterLast + lastKg, drift.current, FLUTPEGEL[1] > 0 ? feld : undefined);
      const gx = Math.max(-halbB, Math.min(halbB, kx));
      const gz = Math.max(-halbT, Math.min(halbT, kz));
      // Welche Kante, sagt der Übergang zur Nachbarregion (ADR-0014).
      if (gx !== kx || gz !== kz) meldeRand?.(randSeite(kx, kz, halbB, halbT));
      if (imTauchgang) {
        const sohle = trittflaeche(feld).hoehe(gx, gz);
        const voraus = nahwasser(gx, gz, sohle);
        const tiefeVoraus = voraus?.watTiefe ?? wasserfeld.wasserTiefe(gx, gz);
        const lotVoraus = voraus === undefined ? undefined : lotAn(gx, gz, sohle, tiefeVoraus, voraus?.pegelY);
        tauchgrenze = tauchschrittGrenze(lotVoraus, p.y);
      }
      if (!tauchgrenze) { p.x = gx; p.z = gz; }
    }
    // Der Boden unter dem Spieler. Auf der GEZEICHNETEN Fläche, nicht auf der
    // stetigen Funktion — sonst schwebt die Figur auf Kuppen sichtbar darüber.
    const boden = trittflaeche(feld).hoehe(p.x, p.z);

    // D461: für das Bild der Figur — ist sie in diesem Bild abgesprungen, hängt sie danach in der Luft?
    let abgesprungen = false, inLuft = false;
    if (KIMODO && reitet.current && luft?.current) luft.current.einfedern = undefined;
    if (e.springen || (KIMODO && luft?.current.einfedern !== undefined)) {
      const druck = e.springen;
      e.springen = false;
      // Kein Sprung im Wasser. Das ist die eigentliche Wirkung des Watens: Ein
      // Bach wird zum Hindernis, weil man nicht mittendrin abspringen kann.
      const erlaubt = amBoden && !watet && !(mitTauchzeug && schwimmt) && reicht(ausdauer.current, SPRUNG_KOSTEN);
      if (KIMODO && luft?.current && !reitet.current
        ? kimodoAbdruck(luft.current, dt, druck, erlaubt && !sperre && !klettert.current, sw.tempo)
        : druck && erlaubt) {
        abgesprungen = true;
        sw.haende.spruenge++;
        steigen.current = ABSPRUNG;
        if (KIMODO) sw.wurf = true;
        ausdauer.current = verbrauche(ausdauer.current, SPRUNG_KOSTEN);
      }
    }

    // Auftrieb: Im tiefen Wasser hängt die Figur am Spiegel statt an der Sohle.
    // Der Spiegel ist Sohle + Tiefe (das Bett ist ja aus dem Gelände geschnitten),
    // und der Tiefgang zieht sie so weit hinunter, dass nur Kopf und Schultern
    // herausschauen. Weich nachgeführt, sonst schnellt sie am Ufer hoch.
    const wehrlot = nahwasser(p.x, p.z, boden);
    const tiefeHier = wehrlot?.watTiefe ?? (aufSteg(feld, p.x, p.z) ? 0 : wasserfeld.wasserTiefe(p.x, p.z));
    const gemessen = wehrlot === undefined ? undefined
      : mitTauchzeug || imTauchgang ? lotAn(p.x, p.z, boden, tiefeHier, wehrlot?.pegelY) : null;
    const spiegel = gemessen ? gemessen.schwimmY + SCHWIMM_TIEFGANG
      : wehrlot?.pegelY ?? beckenStufe?.spiegelAn(p.x, p.z) ?? (boden + tiefeHier);
    // Der Spielstand enthält nur X/Z. Solange die Figur dort bleibt, darf
    // auch das erste später veröffentlichte Lot den Einstieg auf Schwimmhöhe setzen.
    if (erstmalsImWasser.current) {
      const start = tauchstartSchritt(p.x !== startX || p.z !== startZ, p.y, gemessen);
      erstmalsImWasser.current = start.stehtAn;
      p.y = start.y;
    }
    const lot = gemessen === undefined || p.y <= spiegel ? gemessen : null;
    const luftVor = tauchluft?.current ?? tauchgang.current.luft;
    if (tauchgang.current.luft !== luftVor) tauchgang.current.luft = luftVor;
    const t = tauchgangSchritt(tauchgang.current, p.y, dt, lot,
      e.renntaste && mitTauchzeug && !sperre && tauchgrenze !== 'ufer');
    tauchgang.current = t.gang;
    if (tauchlage) tauchlage.current = !lot ? 'land'
      : t.gang.modus === 'oberflaeche' && e.renntaste && !t.gang.bereit ? 'loslassen' : t.gang.modus;
    if (tauchluft && t.gang.luft !== luftVor) tauchluft.current = t.gang.luft;

    if (lot) {
      steigen.current = 0;
      p.y = t.y;
    } else if (schwimmt) {
      steigen.current = 0;
      const ziel = spiegel - SCHWIMM_TIEFGANG;
      p.y += (ziel - p.y) * Math.min(1, dt * 6);
    } else if (klettert.current) {
      // Am Fels zieht die Schwerkraft nicht. Der Aufstieg endet, wenn die Ausdauer
      // leer ist — dann fällt man, und zwar aus der erreichten Höhe.
      steigen.current = 0;
      p.y += KLETTERN_TEMPO * dt;
    } else if (amBoden && steigen.current <= 0 && (!natur ||
      bodenFolgt(bodenAlt - boden, Math.hypot(p.x - startX, p.z - startZ), grenze))) {
      // Am Boden der Kontur folgen, statt bei jedem Absatz kurz zu fallen.
      p.y = boden;
      steigen.current = 0;
    } else {
      const vorher = steigen.current;
      if (schirm) {
        steigen.current = schirm.steigen;
        p.y += schirm.hub;
      } else if (natur) {
        const naechster = fallSchritt(p.y, steigen.current, dt, boden);
        steigen.current = naechster.steigen;
        p.y = naechster.y;
      } else {
        steigen.current = begrenzeFall(steigen.current - SCHWERKRAFT * dt);
        if (gleitet) steigen.current = bremse(steigen.current);
        p.y += KIMODO && sw.wurf && !gleitet
          ? sprungweg(vorher, steigen.current, dt) : steigen.current * dt;
      }
      if (natur && tiefeHier >= SCHWIMMEN_AB && p.y <= spiegel) {
        // Auch bei einem langen Schritt nicht durch den Wasserkörper bis zum Grund fallen.
        p.y = Math.max(p.y, spiegel - SCHWIMM_TIEFGANG);
        steigen.current = 0;
      } else if (p.y <= boden) {
        // D412: Fallschaden am Aufprall, nicht an der Höhe — der Gleiter landet mit 4 m/s
        // schadlos. D413: Rolltaste K kurz vor dem Aufsetzen halbiert ihn (ohne Clip).
        const gerollt = gerolltBeiLandung(e0.rolleUm, performance.now());
        if (gerollt) {
          rollen.landung = true;
          rollen.verbrauche(e0.rolleUm);
        }
        const schaden = fallschaden(-steigen.current, gerollt);
        if (schaden > 0) { sw.haende.stuerze++; onKoerper?.('sturz', 1 - schaden); }
        // D458: Landezustand aus demselben Aufprall — weich unter der schadlosen Höhe, hart darüber, Rolle mit der
        // Rolltaste (D413). Die Figur liest ihn (`SpielerFigur`); ins Wasser landet niemand hart.
        if (landung?.current && !watet) meldeLandung(landung.current, fallhoeheAus(-steigen.current), BEWEGUNG.fall.schadlosBis, gerollt, FIGUR.landung);
        p.y = boden; steigen.current = 0;
      } else inLuft = !gleitet && !reitet.current;
    }
    // D461: Luftzustand an die Figur (Sprung-Clips). Am Gleiter, im Wasser, am Fels und im Sattel ist sie nicht „in der Luft“.
    if (KIMODO && (gleitet || !inLuft && !steigen.current)) sw.wurf = false;
    if (luft?.current) meldeLuft(luft.current, inLuft, abgesprungen, dt);
    // Nie unter das Gelände: Beim Klettern über eine Kante liegt der Boden am
    // neuen Standort sonst über der Figur. Beim Schwimmen gilt das nicht — dort
    // IST die Figur über der Sohle, nur eben im Wasser.
    if (!schwimmt && !lot && p.y < boden) p.y = boden;

    // D412: Kälteuhr. Läuft nur im tiefen Wasser (ab Schwimmtiefe), steht am Ufer wieder
    // auf null, hält mit Anzug an. Gemeldet wird nur der Übergang, nicht jedes Bild.
    naesse?.schritt(stoff, schwimmt, dt, wetter?.regenMmH);
    kaelte.current = kaelteSchritt(kaelte.current, dt, schwimmt, anzug?.current ?? false, stoff?.kaelte);
    const warm = kaelteLeben(kaelte.current);
    const stufeK = warm <= 0 ? 2 : warm < 1 ? 1 : 0;
    if (stufeK !== kaelteStufe.current) {
      kaelteStufe.current = stufeK;
      if (stufeK > 0) onKoerper?.('kaelte', warm);
      // Wer ausgekühlt aufwacht, fängt warm an — das Versetzen setzt die Uhr ohnehin zurück.
      if (stufeK === 2) kaelte.current = neueKaelte();
    }

    // Waten zehrt nur, wenn man sich auch bewegt: Im Bach zu stehen ist keine
    // Anstrengung, gegen die Strömung zu gehen schon. Schwimmen zehrt immer —
    // sich über Wasser zu halten ist Arbeit, auch ohne vorwärtszukommen.
    ausdauer.current = ausdauerSchritt(ausdauer.current, dt,
      klettert.current ? KLETTERN_JE_SEK
      : schwimmt ? (mitTauchzeug ? 0 : SCHWIMMEN_JE_SEK)
      : watet && laenge > 0.1 ? WATEN_JE_SEK
      : 0, gurt?.husten ? 0 : wetter && !imKampf && !schwimmt
        ? erholung * erholungImFreien(wetter, stoff ? naesse?.wasserKg(stoff) : naesse?.grundKg, stoff?.kaelte)
        : erholung);

    // Schrittfrequenz aus der tatsächlichen Geschwindigkeit: Wer rennt, macht
    // schnellere Schritte, nicht dieselben Schritte schneller hintereinander.
    const strecke = klettert.current ? 0 : Math.hypot(p.x - startX, p.z - startZ);
    if (dt > 0) {
      // Bei freiem Flug das Endtempo mitnehmen. Der Weg pro Bild ist nur das Mittel.
      // Was Wasser geschoben hat, ist kein eigener Schwung.
      lauf.x = schirm && p.x === startX + dx ? schirm.vx : ohneSchub((p.x - startX) / dt, schubX, eigenX);
      lauf.z = schirm && p.z === startZ + dz ? schirm.vz : ohneSchub((p.z - startZ) / dt, schubZ, eigenZ);
    }
    if (KIMODO) sw.ausdauerAnteil = ausdauerAnteil(ausdauer.current);
    sw.tempo = dt > 0 ? strecke / dt : 0;
    if (strecke > 1e-4) sw.bahn = Math.atan2(startX - p.x, startZ - p.z);
    sw.wasser.tiefe = tiefeHier;
    sw.wasser.linie = spiegel - p.y;
    sw.wasser.untergetaucht = t.gang.modus !== 'oberflaeche';
    sw.wasser.schwimmt = schwimmt;
    lernbogen?.wasserprobe(p, g, imKampf || reitet.current || gleitet || imTauchgang ? undefined
      : schwimmt ? 'schwimmen' : watet ? 'waten' : amBoden && tiefe === 0 ? 'land' : 'uebergang');
    sw.haende.tat = klettert.current ? 'klettern' : schwimmt ? 'schwimmen' : gleitet ? 'gleiten' : reitet.current ? 'reiten' : null;
    kampfbewegung.boden = !inLuft && !abgesprungen && !schwimmt && !sw.wasser.untergetaucht
      && !klettert.current && !gleitet && !reitet.current && bodenkontakt(p.y, boden, steigen.current);
    if (SCHLEICHEN_AN) {
      sw.ducken = kampfbewegung.boden && tiefeHier < WATEN_AB && !imKampf && !sperre
        ? duckanteil(sw.ducken ?? 0, ducken, dt) : 0;
    }
    if (sprintAktiv) sprintAktiv.current = istBodensprint(
      freierSprint && lauf.aktiv && !auslaufen && (!laufbahn || e.rennen), kampfbewegung.boden && tiefeHier < WATEN_AB, sw.tempo,
    );
    // Treiben braucht keinen Armzug. Gegen die Strömung kann der Körper über Grund stillstehen.
    if (PHYSIK_AKTIV) sw.wasser.eigeneFahrt = natur && schwimmt ? Math.hypot(fahrX, fahrZ) * tempo : undefined;
    if (sw.wasser.eigeneFahrt !== undefined) {
      if (sw.wasser.eigeneFahrt > 0.06) sw.wasser.richtung = Math.atan2(-fahrX, -fahrZ);
    } else if (sw.tempo > 0.06) sw.wasser.richtung = Math.atan2(startX - p.x, startZ - p.z);
    // Die Phase folgt der zurückgelegten STRECKE, nicht der Zeit. Nur so bleibt der
    // Fuß am Boden statt zu rutschen, egal bei welcher Bildrate.
    sw.phase += (strecke / SCHRITTLAENGE) * Math.PI;
  }, -1); // Erst die neue Weltposition, anschließend die Fußsetzung für genau dieses Bild.

  return null;
}

/**
 * Sitzpose im Sattel (D145, neu in D147): **Zielrichtungen** je Knochen statt
 * Winkel um lokale Achsen.
 *
 * Der erste Bau drehte um die lokale X-Achse jedes Knochens (`quaternion.multiply`)
 * — und die Achsen des Quaternius-Rigs haben je Knochen einen anderen Roll: Der
 * Unterschenkel bog nicht nach hinten, sondern schräg durch den Bauch des Tiers
 * und kam als dünner schwarzer Stab unter ihm wieder heraus (Bild
 * `.cache/bilder/beine_45.png`). Jetzt bekommt jeder Knochen eine Richtung im
 * Raum der Figur (nach −Z schaut sie), gemessen wird die tatsächliche Richtung
 * des Knochens (+Y im Knochenraum, wie Blender exportiert) nach dem Mixer, und
 * die Drehung dazwischen wird in den Elternraum zurückgerechnet. Roll bleibt
 * von der Animation. Kein eigener Clip — das Paket hat keinen, das Tier trägt
 * die Bewegung (D93).
 */
/** Lage des Sitzes auf dem Tier: Anteil der Koerperlaenge von der Nase aus (D146). */
const SITZ_LAGE = 0.6;
/**
 * Zielrichtungen im Figurraum (x nach rechts der Figur, y hoch, −z nach vorn),
 * je Seite gespiegelt — nach der Reitlehre (D148), nicht nach Gefühl:
 * Ohr, Schulter, Hüfte und **Ferse auf einer Senkrechten**; Oberschenkel lang
 * und flach am Tier (≈ 50° unter der Waagerechten), Unterschenkel dahinter
 * zurück, damit die Ferse unter der Hüfte steht (Kniewinkel ≈ 105°, Sitz 100–120°,
 * Springen 90°); **Fersen tief, Zehen hoch**, Fussspitzen nach vorn, höchstens
 * 15° nach aussen; Oberarme hängen senkrecht mit dem Ellbogen knapp vor dem
 * Körper, Unterarme bilden die Gerade zum Maul, Hände knapp über dem Widerrist;
 * Oberkörper aufrecht (Springen 30° vor). Mit Oberschenkel 0,47 m und
 * Unterschenkel 0,53 m der Wanderin: 0,47·cos 50° = 0,53·sin 35° — die Ferse
 * steht unter der Hüfte.
 */
const SITZ_RICHTUNG = {
  oberschenkel: new THREE.Vector3(0.20, -0.766, -0.643), // 50° unter der Waagerechten, 11° gespreizt
  unterschenkel: new THREE.Vector3(0.03, -0.82, 0.57),   // 35° zurück: Ferse unter der Hüfte
  fuss: new THREE.Vector3(0.25, 0.17, -0.95),            // Ferse tief, Zehen 10° hoch, 15° aussen
  oberarm: new THREE.Vector3(0.0, -0.96, -0.26),         // hängt, Ellbogen knapp vor dem Körper
  unterarm: new THREE.Vector3(-0.15, -0.30, -0.94),      // zur Hand über dem Widerrist
};
type SitzKnochen = Record<'ol' | 'or' | 'ul' | 'ur' | 'fl' | 'fr' | 'al' | 'ar' | 'el' | 'er', THREE.Object3D | null>;
const _q = new THREE.Quaternion(), _qe = new THREE.Quaternion(), _qi = new THREE.Quaternion(), _qs = new THREE.Quaternion();
const _v = new THREE.Vector3(), _z = new THREE.Vector3(), _hoch = new THREE.Vector3(0, 1, 0);
const _ident = new THREE.Quaternion();
/**
 * Richtet einen Knochen auf `ziel` (im Raum von `figur`) aus, um `anteil` interpoliert.
 * Erwartet aktuelle Weltmatrizen (der Aufrufer ruft `updateMatrixWorld`).
 */
function richte(k: THREE.Object3D | null, figur: THREE.Object3D, ziel: THREE.Vector3, spiegel: boolean, anteil: number) {
  if (!k || !k.parent) return;
  _z.set(spiegel ? -ziel.x : ziel.x, ziel.y, ziel.z).normalize();
  _z.applyQuaternion(figur.getWorldQuaternion(_q));           // Ziel in Weltrichtung
  k.getWorldQuaternion(_q);
  _v.copy(_hoch).applyQuaternion(_q);                          // Knochenrichtung heute
  _qs.setFromUnitVectors(_v, _z);                              // Welt-Drehung dahin
  _ident.identity(); _qs.slerpQuaternions(_ident, _qs, anteil);
  k.parent.getWorldQuaternion(_qe); _qi.copy(_qe).invert();
  // lokal' = P⁻¹ · r · P · lokal
  k.quaternion.premultiply(_qe).premultiply(_qs).premultiply(_qi);
  k.updateMatrixWorld(true);
}
/** Hueftgelenk-Abstand von der Mitte und Oberschenkellaenge der Wanderin (aus dem Rig gelesen). */
const HUEFTE_HALB = 0.11, OBERSCHENKEL = 0.47;
/** Schritt unter dem Hueftgelenk (Wanderin: 1,02 − 0,80 m). */
const SCHRITT_UNTER_HUEFTE = 0.22;
const _ober = new THREE.Vector3();
/**
 * @param breite halbe Rumpfbreite des Tiers am Sitz — die Knie muessen aussen
 *   daran vorbei (D149: die Beine verschwanden im Tier, weil 11° Spreizung fuer
 *   jedes Tier galten). Die Spreizung folgt daraus: Knie bei `breite` + 7 cm.
 */
function sitzpose(b: SitzKnochen, figur: THREE.Object3D, anteil: number, breite: number) {
  figur.updateMatrixWorld(true);
  const R = SITZ_RICHTUNG;
  // Oberschenkel: Neigung aus der Reitlehre, Spreizung aus der Breite des Tiers.
  const sx = Math.min(0.7, Math.max(0.15, (breite + 0.07 - HUEFTE_HALB) / OBERSCHENKEL));
  const k = Math.sqrt(1 - sx * sx) / Math.hypot(R.oberschenkel.y, R.oberschenkel.z);
  _ober.set(sx, R.oberschenkel.y * k, R.oberschenkel.z * k);
  // Richtungen gelten fuer die rechte Seite (+X ist rechts, wenn man nach −Z schaut); links gespiegelt.
  richte(b.or, figur, _ober, false, anteil); richte(b.ol, figur, _ober, true, anteil);
  richte(b.ur, figur, R.unterschenkel, false, anteil); richte(b.ul, figur, R.unterschenkel, true, anteil);
  richte(b.fr, figur, R.fuss, false, anteil); richte(b.fl, figur, R.fuss, true, anteil);
  richte(b.ar, figur, R.oberarm, false, anteil); richte(b.al, figur, R.oberarm, true, anteil);
  richte(b.er, figur, R.unterarm, false, anteil); richte(b.el, figur, R.unterarm, true, anteil);
}

/**
 * Was die Szene ueber das Reittier wissen muss (D93, D145).
 *
 * `geometrie`/`hoehe` sind die Silhouette und ihre Sitzhoehe — der Rueckfall fuer
 * Arten ohne Modell. Mit `kreatur` und `mutation` laedt `ReittierModell` dieselbe
 * Datei wie die Welt und liest die Sitzhoehe aus dem Modell.
 */
export interface Reittier {
  geometrie: THREE.BufferGeometry;
  hoehe: number;
  kreatur: string;
  mutation: number;
}

/**
 * Das Reittier als Modell (D145): dieselbe Datei und derselbe Shader wie
 * `KreaturModell` in der Welt. Atmen und Gang laufen im Shader, der Gang mit dem
 * Tempo des Spielers. Bis D144 ritt man auf der Silhouette aus `kreaturgestalt.ts`
 * — die Tiere in der Welt hatten seit D124 Modelle, das Reittier nicht.
 */
function ReittierModell({ kreatur, mutation, rand, schritt, sitzHoehe }: {
  kreatur: string;
  mutation: number;
  rand: { farbe: string; staerke: number };
  schritt: React.RefObject<Laufschritt>;
  sitzHoehe: React.MutableRefObject<{ hoehe: number; breite: number } | null>;
}) {
  const { scene } = useGLTF(`/creatures/${kreatur}.glb`);
  const geo = useMemo(() => kreaturGeometrie(scene, kreatur, mutation), [scene, kreatur, mutation]);
  const skala = 1 + mutation * 0.2;
  // Sitzhoehe aus dem **Koerper ohne Anbau** (`reitsitz`: hoechster Punkt des
  // mittleren Fuenftels), mal Mutationsskalierung. Mit Anbau gemessen sass die
  // Reiterin 0,5 m ueber dem Ruecken — das Gehoern des Grathorns waechst aus dem
  // Widerrist und war der hoechste Punkt.
  //
  // Und **hinter dem Widerrist**, nicht darauf: Der Sitz liegt bei 60 % der
  // Koerperlaenge von der Nase (Nase nach −Z), das Tier wird um diesen Betrag
  // nach vorn geschoben, damit der Reiter am Ursprung sitzt. Auf dem Widerrist
  // sass sie beim Grathorn der Stufe 3 **im Gehoern** — das waechst genau dort.
  const sitz = useMemo(() => {
    let koerper: THREE.BufferGeometry | null = null;
    scene.traverse(o => { if (!koerper && (o as THREE.Mesh).isMesh) koerper = (o as THREE.Mesh).geometry; });
    if (!koerper) return { hoehe: 1, z: 0, breite: 0.2 };
    const g = koerper as THREE.BufferGeometry;
    g.computeBoundingBox();
    const bb = g.boundingBox!;
    const laenge = bb.max.z - bb.min.z, breite = bb.max.x - bb.min.x, mx = (bb.min.x + bb.max.x) / 2;
    const z = bb.min.z + laenge * SITZ_LAGE;
    const pos = g.getAttribute('position');
    let hoehe = 0, halb = 0;
    for (let i = 0; i < pos.count; i++) {
      if (Math.abs(pos.getZ(i) - z) > laenge * 0.12) continue;
      // Halbe Breite des Rumpfs am Sitz (D149): so weit muessen die Knie auseinander.
      halb = Math.max(halb, Math.abs(pos.getX(i) - mx));
      if (Math.abs(pos.getX(i) - mx) > breite * 0.2 || Math.abs(pos.getZ(i) - z) > laenge * 0.08) continue;
      hoehe = Math.max(hoehe, pos.getY(i));
    }
    return { hoehe: hoehe > 0 ? hoehe : reitsitz(g).hoehe, z, breite: halb };
  }, [scene]);
  useEffect(() => {
    sitzHoehe.current = { hoehe: sitz.hoehe * skala, breite: sitz.breite * skala };
    return () => { sitzHoehe.current = null; };
  }, [sitz, skala, sitzHoehe]);
  const { material, setzeRand, setzeZeit, setzeGang } = useMemo(() => baueWindMaterial({
    amplitude: 0, randFarbe: new THREE.Color(rand.farbe), randStaerke: rand.staerke * 1.4,
    randSchaerfe: 1.6, atmen: true,
    fell: kreatur === 'k7-wolf',
  }), [kreatur]);
  useEffect(() => { setzeRand(new THREE.Color(rand.farbe), rand.staerke * 1.4); }, [setzeRand, rand]);
  useEffect(() => () => { material.dispose(); }, [material]);
  useSpielbild((state) => {
    setzeZeit(state.clock.elapsedTime);
    setzeGang(Math.min(1, schritt.current.tempo / RENNEN));
  });
  if (!geo) return null;
  return <mesh geometry={geo} material={material} scale={skala} position={[0, 0, -sitz.z * skala]} castShadow receiveShadow />;
}

/**
 * Wo `Sword_Slash` ausholt und durchzieht, als Anteil der Cliplänge (1,29 s) — gemessen an der
 * Winkelgeschwindigkeit von Oberarm, Unterarm, Handgelenk, Rumpf (`.cache/hiebzeit.mjs`, D168):
 * erster Buckel bis 0,23 (Ausholen), Ruhe am Scheitel 0,23–0,29, Durchzug 0,29–0,52 mit Spitze bei
 * 0,37, dann Auslaufen. Die drei Phasen der Regel werden **einzeln** auf diese Abschnitte gelegt —
 * die Axt holt dadurch sichtbar lange aus und zieht schnell durch, die Klinge ist durchweg schnell.
 */
const HIEB = { scheitel: 0.29, durchzug: 0.52 };
/**
 * Der Axthieb (D169, `tools/axthieb.py`) als Zeiten in Sekunden: Scheitel Bild 12, Durchzug bis
 * Bild 16, bei 24 Bildern je Sekunde — Clipzeit ist Bild/24 (gemessen: Bild 34 endet bei 1,417 s).
 * Als Zeit statt Anteil; der Anteil wird zur Laufzeit aus der echten Länge gerechnet.
 */
const HIEB_AXT_S = { scheitel: 12 / 24, durchzug: 16 / 24 };

/**
 * Die Waffenclips (D171, `tools/waffenclips.py`) liegen in einer eigenen Datei ohne Netz: nur die
 * Knochen und ihre Animationen. Die Wanderin trüge sie über ihr Budget (250 KB), und gebraucht
 * werden sie nur im Kampf. Gebunden wird über die Knotennamen — dieselben in beiden Dateien.
 *
 * Geladen ohne Suspense: Fehlt die Datei, spielt die Figur weiter `Sword_Slash`/`Axe_Overhead`.
 */
const WAFFENCLIPS = '/figuren/kampf/wanderin-waffen.glb';
const WAFFENMODELLE = '/figuren/kampf/waffen.glb';
function useWaffenClips(): THREE.AnimationClip[] {
  const [clips, setzeClips] = useState<THREE.AnimationClip[]>([]);
  useEffect(() => {
    let lebt = true;
    new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(WAFFENCLIPS)
      .then(g => { if (lebt) setzeClips(g.animations); })
      .catch(() => { /* ohne Datei: Rückfall auf die zwei Hiebe der Figur */ });
    return () => { lebt = false; };
  }, []);
  return clips;
}

/**
 * Waffen als Geometrie an der rechten Hand (ADR-0008). Kein Asset: ein paar Kästen und Zylinder,
 * in Metern, Klinge entlang −Y wie das Schwert im Quaternius-Paket. Lage aus derselben Datei:
 * `Sword` hängt an `Middle1.R` (0, 0,00091, −0,00025) mit −90° um Z, `Middle1.R` an `Wrist.R`
 * (0, 0,00027, 0). Die Finger sind in der Wanderin entfernt, also direkt an `Wrist.R`.
 */
// D174: `WAFFE_AN_HAND` liegt in `src/kampf/waffenhand.ts` — der Wegelagerer trägt dieselbe Klinge.

/**
 * D184: Waffen am Körper tragen. Kopien der Kastenmodelle, in der Ruhepose im Raum der Figur gelegt
 * (Meter; Blick −Z, rechts = +X, Rücken = +Z) und dann mit `attach` an den Knochen gehängt — `attach`
 * behält die Weltlage, der Knochen trägt sie danach mit. Speer und Axt über Kreuz am oberen Rücken
 * (`spine_03`), die Klinge schräg an der linken Hüfte (`pelvis`). Die Waffenachse zeigt in der Gruppe
 * nach −Y; `dir` ist, wohin sie am Körper zeigen soll, `mitte` der Punkt auf der Achse, der dort sitzt.
 */
function trageAmKoerper(scene: THREE.Object3D, w: Record<'klinge' | 'axt' | 'speer', THREE.Group>, held: boolean) {
  const aus: Partial<Record<'klinge' | 'axt' | 'speer', THREE.Object3D>> = {};
  const lagen = {
    speer: { knochen: ['spine_03', 'Chest'], ...(held ? SPEERTRAGE
      : { dir: [-0.36, 0.93, 0], mitte: [0.0, 1.28, 0.16], auf: 0.55 } as const) },
    // D923: Dicke Kleidung (Kapuze) bringt ihren Abstand im Modell mit, sonst steckt der Stiel im Stoff.
    axt: { knochen: ['spine_03', 'Chest'], dir: [0.42, 0.9, 0], mitte: [0.0, 1.22, (scene.userData.axtTiefe as number | undefined) ?? 0.2], auf: 0.36 },
    klinge: { knochen: ['pelvis', 'Hips'], dir: [0.1, -0.94, 0.32], mitte: [-0.2, 0.86, 0.06], auf: 0.25 },
  } as const;
  scene.updateMatrixWorld(true);
  const wurzel = new THREE.Matrix4().copy(scene.matrixWorld);
  for (const art of ['speer', 'axt', 'klinge'] as const) {
    const l = lagen[art];
    const knochen = l.knochen.map(n => scene.getObjectByName(n)).find(Boolean);
    if (!knochen) continue;
    // Reste einer früheren Figur an derselben (geteilten) Szene abnehmen — sonst hängen zwei Sätze.
    const alt: THREE.Object3D[] = [];
    scene.traverse(o => { if (o.name === `Koerper_${art}`) alt.push(o); });
    for (const o of alt) o.removeFromParent();
    const kopie = new THREE.Group();
    kopie.name = `Koerper_${art}`;
    for (const c of w[art].children) kopie.add(c.clone());
    const dir = new THREE.Vector3(...l.dir).normalize();
    kopie.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir);
    kopie.position.set(l.mitte[0], l.mitte[1], l.mitte[2]).addScaledVector(dir, -l.auf);
    // In den Weltraum der Figurwurzel, dann an den Knochen — Lage bleibt.
    kopie.applyMatrix4(wurzel);
    scene.parent ? scene.parent.add(kopie) : scene.add(kopie);
    knochen.attach(kopie);
    aus[art] = kopie;
  }
  return aus;
}

/** D188: `?pose=Clip,Anteil,Waffe` friert die Figur in einem Clip ein (Bildprüfung von Griff und Klinge). */
const POSE_PROBE: [string, number, 'klinge' | 'axt' | 'speer'] | null = (() => {
  if (typeof location === 'undefined') return null;
  const r = new URLSearchParams(location.search).get('pose');
  if (!r) return null;
  const [c, t, w] = r.split(',');
  return [c, Math.min(0.999, Math.max(0, Number(t) || 0)), (w === 'axt' || w === 'speer' ? w : 'klinge')];
})();

/** Block-Clip je Waffe (D173/D174/D184). */
// D458 (A-51 (1)): Die Deckung der Klinge ist `Klinge_Block` (D456, beginnt in der Hut) — der UAL2-Clip
// `Klinge_U_Block` wird nicht mehr gebraucht; `BLOCKCLIP_HUT` aus D457 ist damit überflüssig.
const BLOCKCLIP = { klinge: 'Klinge_Block', axt: 'Axt_Block', speer: 'Speer_Block' } as const;
/** D456/D457: Der Markengriff (D417) hat einen eigenen Clip; fehlt er, steht die Figur wie bisher in der Deckung. */
const GRIFFCLIP = 'Koerper_Griff';

function baueWaffen(): Record<'klinge' | 'axt' | 'speer', THREE.Group> {
  const metall = new THREE.MeshStandardMaterial({ color: '#77736b', roughness: 0.45, metalness: 0.6 });
  const holz = new THREE.MeshStandardMaterial({ color: '#5a4431', roughness: 0.8 });
  const teil = (geo: THREE.BufferGeometry, mat: THREE.Material, y: number, x = 0) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, 0); m.castShadow = true; m.receiveShadow = true; return m;
  };
  const klinge = new THREE.Group();
  klinge.add(teil(new THREE.CylinderGeometry(0.018, 0.02, 0.2, 8), holz, 0));
  klinge.add(teil(new THREE.BoxGeometry(0.17, 0.03, 0.045), metall, -0.11));
  klinge.add(teil(new THREE.BoxGeometry(0.045, 0.6, 0.012), metall, -0.42));
  // Die Axt: langer Stiel, der Kopf am Ende, Schneide quer zum Stiel. Die Schneide liegt auf −X der
  // Gruppe, das ist +Y des Handgelenks — dieselbe Richtung wie die Finger (D171). Bis D170 lag sie
  // auf +X und schlug mit dem Rücken zu; gesehen erst, als `waffenclips.py` die Schneide in
  // Bewegungsrichtung legte.
  const axt = new THREE.Group();
  axt.add(teil(new THREE.CylinderGeometry(0.02, 0.024, 0.95, 8), holz, -0.36));
  axt.add(teil(new THREE.BoxGeometry(0.2, 0.12, 0.045), metall, -0.76, -0.05));
  axt.add(teil(new THREE.BoxGeometry(0.03, 0.2, 0.05), metall, -0.76, -0.16));
  // D183: Der Speer — Eschenschaft 2 m, die Hand sitzt im hinteren Drittel, Spitze auf −Y wie die Klinge.
  const speer = baueSpeer();
  for (const g of [klinge, axt, speer]) {
    g.position.copy(WAFFE_AN_HAND.position);
    g.quaternion.copy(WAFFE_AN_HAND.drehung);
    g.scale.setScalar(WAFFE_AN_HAND.massstab);
    g.visible = false;
  }
  return { klinge, axt, speer };
}

/**
 * Die Spielerfigur — seit D143 ein **SkinnedMesh** aus der Menschenkette
 * (`tools/menschbau.py`, Quaternius CC0), nicht mehr die geloftete Figur aus
 * Teilen (D139, `figur.ts` bleibt als Rueckfall und fuer die Masse HUEFTE/SCHULTER).
 *
 * Ein Tier atmet und geht im Shader; ein Mensch braucht Huefte, Knie und
 * Ellbogen, und die liefert das Rig des Pakets billiger als jede Formel: ein
 * Draw Call, 24 Knochen, acht Clips (Idle, Walk, Run; seit D167 dazu Sword_Slash, seit D169 Axe_Overhead,
 * Roll, HitRecieve, Death für den Kampf, gestreckt auf die Dauer der Regel). Der
 * `AnimationMixer` blendet nach Tempo: steht → Idle, geht → Walk, rennt → Run;
 * die Abspielgeschwindigkeit folgt dem Tempo, damit die Fuesse nicht rutschen.
 * Das Material ist dasselbe Wind-/Randmaterial wie bei den Kreaturen —
 * three.js setzt USE_SKINNING selbst, die Injektionen laufen vor dem Skinning.
 *
 * Reiten (D93, D145): Im Sattel spielt die Figur Idle, wird um den Widerrist
 * angehoben und bekommt die Sitzpose ueber drei Winkel je Bein (`sitzpose`).
 */
function SpielerFigur({ gier, schritt, rand, reittier, kampf, waffenStufen, waffenwahl, hoeheAn, landung, luft, naesse, getragen }: {
  naesse?: Kleidernaesse;
  getragen?: Kleidungswerte['stoff'];
  /** D1543: gewählte Waffe, auch vor dem ersten Kampfzustand. */
  waffenwahl?: React.RefObject<WaffenArt | undefined>;
  rand: { farbe: string; staerke: number };
  gier: React.RefObject<number>;
  /** D461: Luftzustand aus der Bewegung (`Spieler` schreibt ihn je Bild) — Absprung, Flughaltung. */
  luft?: React.RefObject<Luft>;
  /** D458: Landezustand aus der Bewegung (`Spieler` schreibt ihn beim Aufsetzen). */
  landung?: React.RefObject<Landung>;
  /** Geländehöhe für die Füsse (D214). Ohne sie bleiben die Füsse, wo der Clip sie hinsetzt. */
  hoeheAn?: (x: number, z: number) => number;
  /** Schmiedestufen (D178): Stufe 1–2 heller geschliffen, Stufe 3 ein anderes Modell. */
  waffenStufen?: { klinge: number; axt: number; speer?: number; funke?: 'wasser' | 'stein'; fehlt?: readonly string[] };
  /** Kampfzustand (D167): Schlag, Rolle, Treffer, Fall als Clip. Ohne Kampf null. */
  kampf?: React.RefObject<KampfFigur | null>;
  schritt: React.RefObject<Laufschritt>;
  /**
   * Silhouette und Widerristhöhe des Reittiers, oder null.
   *
   * Der Reiter wird um die Widerristhöhe angehoben; was sich bewegt, ist das
   * Tier, mit derselben Schrittphase wie bisher.
   */
  reittier?: Reittier | null;
}) {
  // D175: die Hauptfigur aus dem Charakter-Editor (Universal Base Characters, `tools/heldbau.py`).
  // `?figur=alt` zeigt die alte Wanderin zum Vergleich.
  const wahl = useHeldWahl();
  const held = !!wahl && !ALTE_FIGUR;
  const { scene: vorlage, animations: eigeneClips } = useGLTF(held ? gestaltPfad(wahl!) : '/figuren/wanderin.glb');
  const scene = useMemo(() => held ? bereiteSkelett(GELENKE_AN || FIGURENEDITOR ? klonSkelett(vorlage) : vorlage, wahl!.koerper) : vorlage, [held, vorlage, wahl?.koerper]);
  const heldBank = nutzeVideoclips(useGLTF(held ? HELD_CLIPS : '/figuren/wanderin.glb').animations, VIDEO_HELD);
  const heldHaltung = useMemo(() => held ? haltungFuer(heldBank, scene, wahl!.koerper) : heldBank, [held, heldBank, scene, wahl?.koerper]); // D1400
  const heldClips = nutzeAufnahmen(heldHaltung); // D1331: nach der Haltung, die Aufnahmen bringen ihre eigene mit
  const animations = useMemo(() => {
    if (!held) return eigeneClips;
    if (!KIMODO) return heldClips;
    // Die Landerolle D458 bleibt in der Videobank.
    const quelle = heldClips.find(c => c.name === 'Kim_Rolle')!;
    const rolle = kimodorolle(scene, quelle);
    return heldClips.map(c => c.name === 'Roll' ? new THREE.AnimationClip(c.name, rolle.duration, rolle.tracks) : c);
  }, [held, heldClips, eigeneClips, scene]);
  const trage = useMemo(() => (held ? baueTragehaltung(scene, heldClips, 'l') : null), [held, scene, heldClips]);
  const alteWaffenClips = useWaffenClips();
  const waffenClips = held ? KEINE_CLIPS : alteWaffenClips;
  /** Sitzhoehe aus dem Modell (`ReittierModell` schreibt sie), sonst aus der Silhouette. */
  const sitzHoehe = useRef<{ hoehe: number; breite: number } | null>(null);
  const mitModell = !!reittier && MIT_MODELL.has(reittier.kreatur);
  const { material } = useMemo(() => baueWindMaterial({
    amplitude: 0, randFarbe: new THREE.Color(0), randStaerke: 0,
  }), []);
  // Material tauschen und Schatten setzen — einmal je Szene. Die neue Figur behält ihre Texturen
  // und bekommt die Wahl aus dem Editor (Frisur, Haut, Haar).
  const fuss = useRef<FussZustand>(neuerFussZustand());
  const rollte = useRef(false);
  const stoff = useRef<ReturnType<typeof baueKleiderfall>>(null);
  const lid = useRef<ReturnType<typeof baueLidschlag>>(null);
  useEffect(() => {
    if (!held) return;
    const loeseTasche = KIMODO ? tascheAmGurt(scene) : undefined;
    if (!STOFFGANG) stoff.current = baueKleiderfall(scene);
    lid.current = baueLidschlag(scene);
    return () => { if (!STOFFGANG) { stoff.current?.loese(); stoff.current = null; } loeseTasche?.(); lid.current = null; };
  }, [scene, held]);
  useEffect(() => {
    if (held) {
      legeGestaltAn(scene, wahl!, wahl!.kleid === 'waldlaeufer' ? 'oberflaeche' : MILBINGERLICHT_AN);
      // Nach dem Lagenmaterial, vor dem Palettenwechsel, damit auch
      // Figuren ohne Steuernetz ihren bisherigen Saum behalten.
      const fall = STOFFGANG ? baueKleiderfall(scene) : null;
      if (STOFFGANG) stoff.current = fall;
      if (GELENKE_AN) bereiteGelenke(scene);
      nutzeSchattenhuelle(scene, SCHATTENHUELLEN_EBENE);
      if (fall) return () => { fall.loese(); stoff.current = null; };
      return;
    }
    scene.traverse(o => {
      const m = o as THREE.Mesh;
      if (m.isMesh) { m.material = material; m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; }
    });
  }, [scene, material, held, wahl]);
  const mixer = useMemo(() => new THREE.AnimationMixer(scene), [scene]);
  const clips = useMemo(() => {
    const finde = (n: string) => animations.find(c => c.name === n) ?? animations[0];
    const clip = (n: string) => mixer.clipAction(finde(n));
    const idle = clip(held ? STANDCLIP : 'Idle'), walk = clip('Walk'), run = clip('Run');
    // Kampfclips (D167) — einmal gespielt. Fehlen sie in der Datei, fällt `finde` auf den ersten
    // Clip zurück; dann steht die Figur im Kampf eben still statt in T-Pose.
    const einmal = (n: string, halten = false) => {
      const a = clip(n);
      a.setLoop(THREE.LoopOnce, 1);
      a.clampWhenFinished = halten;
      return a;
    };
    const schlag = einmal('Sword_Slash'), rolle = einmal('Roll');
    // Fehlt der Axthieb in der Datei (alter Stand), schlägt die Axt mit dem Schwerthieb.
    const axt = animations.some(c => c.name === 'Axe_Overhead') ? einmal('Axe_Overhead') : schlag;
    const treffer = einmal('HitRecieve'), tod = einmal('Death', true);
    // Nur Idle laeuft; Walk und Run werden beim Wechsel eingeblendet.
    // **Nicht** mit `setEffectiveWeight(0)` vorhalten (G-133): Das Gewicht ist
    // der Faktor, mit dem `fadeIn` multipliziert — 0 mal Einblendung bleibt 0,
    // und die Figur lief bis D145 als T-Pose, weil Idle ausblendete und nichts
    // einblendete. Gesehen wurde das erst, als der Gang im Lauf gemessen wurde.
    // Gestartet wird Idle im Effekt unten, nicht hier (G-137).
    return { idle, walk, run, schlag, axt, rolle, treffer, tod, aktiv: idle as THREE.AnimationAction };
  }, [mixer, animations, held]);
  const liegende = useMemo(() => (held ? findeLiegende(scene) : null), [held, scene]);
  /**
   * D457: Laufzeit der Bewegung (`src/figur/`) — Inertialisierung der Wechsel, Gang ans Tempo gekoppelt, Ebenen,
   * Körper über den Clips. Nur für die Gestalten mit dem Skelett `RIG_MENSCH`; die alte Wanderin (`?figur=alt`)
   * und alles mit `figurfein` aus läuft den Weg von vor D457 weiter unten unverändert.
   */
  const lz = useMemo(() => {
    if (!held) return null;
    const fuesse = RIG_MENSCH.beine.map(b => scene.getObjectByName(b.fuss)).filter((o): o is THREE.Object3D => !!o);
    if (fuesse.length !== RIG_MENSCH.beine.length) return null;
    // D461: Gangarten der Spielfigur aus den Daten (`gang.stufen`: Gang, Laufschritt, Sprint — die Clips von D460). Fehlt
    // einer in der Datei, gilt das Paar `Walk`/`Run` von D457. `Walk` bleibt, wie es ist: Gegner und Bewohner spielen ihn.
    const g = FIGUR.gang;
    // D1331: Die Gangarten aus echten Aufnahmen; ein Clip trägt mehrere, verschiedene Doppelschritte (`zyklen`).
    const auf = AUFNAHMEN && g.aufnahmen.every(s => animations.some(c => c.name === s.clip));
    const arten = auf ? g.aufnahmen : g.stufen, zyklen = arten.map((_, i) => (auf ? g.aufnahmen[i].zyklen : 1));
    const neueClips = arten.map(s => animations.find(c => c.name === s.clip));
    const mitStufen = neueClips.every(c => !!c);
    const gangClips = (mitStufen ? neueClips : ['Walk', 'Run'].map(n => animations.find(c => c.name === n))) as (THREE.AnimationClip | undefined)[];
    if (gangClips.some(c => !c)) return null;
    // Wie schnell jeder Gangclip wirklich über den Boden kommt: am Clip gemessen, nicht geschätzt — die Clips von D460
    // am **Aufstandspunkt** (Fersenkante/Ballen; sie rollen ab, der Knöchel läuft dem Boden voraus), 64 Proben, weil
    // der Sprint nur 0,10 s am Boden steht.
    const ballen = RIG_MENSCH.beine.map(b => (b.ballen ? scene.getObjectByName(b.ballen) : null)).filter((o): o is THREE.Object3D => !!o);
    const sohle = mitStufen && ballen.length === fuesse.length ? { ballen, mass: g.sohle } : undefined;
    // Bei mehreren Doppelschritten zählt der erste: Die Kontaktmitte gilt für einen Zyklus.
    const mess = gangClips.map((c, i) => messeGang(scene, ersterZyklus(c!, zyklen[i] ?? 1), fuesse, g.standHoehe, sohle ? 64 : 32, sohle));
    const rueckfall = mitStufen ? arten.map(s => s.tempo) : [g.gehen, g.rennen];
    const ober = nachfahren(elternkarte(scene), RIG_MENSCH.oberAb);
    const teile = new Map<string, { ober: THREE.AnimationAction; unter: THREE.AnimationAction } | null>();
    /** Ober- und Unterkörper eines Clips als eigene Aktionen (Ebenen). `halten`: einmal spielen und stehen bleiben. */
    const teil = (name: string, halten = false) => {
      if (!teile.has(name)) {
        const c = animations.find(x => x.name === name);
        if (!c) teile.set(name, null);
        else {
          const t = teileClip(c, ober);
          const a = { ober: mixer.clipAction(t.ober), unter: mixer.clipAction(t.unter) };
          if (halten) for (const x of [a.ober, a.unter]) { x.setLoop(THREE.LoopOnce, 1); x.clampWhenFinished = true; }
          teile.set(name, a);
        }
      }
      return teile.get(name)!;
    };
    // Aufsteigend nach Tempo (`gangStufen` verlangt es): eine Messung, die das umkehrte, wird auf Abstand gehalten.
    const gaenge: Gang[] = [];
    gangClips.forEach((c, i) => {
      const v = mess[i].tempo ?? rueckfall[i];
      gaenge.push({ tempo: i ? Math.max(v, gaenge[i - 1].tempo + 0.5) : v, dauer: c!.duration / (zyklen[i] ?? 1) });
    });
    // Alle Gangarten im selben Schritt: Versatz der Kontaktmitten des ersten Fusses gegen die langsamste (die Clips
    // beginnen nicht an derselben Stelle des Schritts).
    const m0 = mess[0].standMitte;
    const stufen = gangClips.map((c, i) => {
      const t = teil(c!.name)!, mi = mess[i].standMitte;
      return { unter: t.unter, ober: t.ober, dauer: c!.duration / (zyklen[i] ?? 1), zyklen: zyklen[i] ?? 1, versatz: m0 !== null && mi !== null ? (mi - m0 + 1) % 1 : 0 };
    });
    const eingabe: FeinEingabe = { gier: 0, tempo: 0, rennen: RENNEN, straff: 0, fokus: null, steht: true, hoeheAn: undefined, fuesse: true, halten: true, staerke: 1, weite: 1 };
    if (held && gestaltPfad(wahl!).includes('/gangkleid/')) eingabe.armweite = FIGUR.nachschwung.brachgaengerin[STANDCLIP];
    // `gehen`/`rennen`/`versatz` bleiben für die Konsole von D457 stehen: langsamste und schnellste Gangart, Versatz der zweiten.
    const messung = {
      bilder: 0, ms: 0, msMittel: 0, gehen: gaenge[0].tempo, rennen: gaenge[gaenge.length - 1].tempo, versatz: stufen[1].versatz,
      gemessen: mess.every(m => m.tempo !== null), rate: 0, weite: 1, gleiten: 0,
      // D461: je Gangart Clip, gemessenes Tempo (m/s bei Rate 1), ob am Aufstandspunkt gemessen, die Knöchelmessung daneben;
      // im Bild: Stufe, Anteil der nächsten, Abspielrate gegen den Clip (1 = wie gebaut).
      clips: gangClips.map(c => c!.name), tempi: gaenge.map(x => x.tempo), amAufstand: mess.map(m => m.amAufstand),
      knoechel: mess.map(m => m.tempoKnoechel), stufe: 0, anteil: 0, clipRate: 1, wenden: 0,
    };
    if (typeof window !== 'undefined') (window as unknown as { __figurfein?: typeof messung }).__figurfein = messung;
    // D461, Wenden im Stand: Mitte des Stands im Raum der Figurgruppe (dort drehen die Wendeclips), am Standclip gelesen.
    const mitte: [number, number] = [0, 0];
    const fein = new Koerperfein(scene, RIG_MENSCH, mess[0].tief);
    const standClip = animations.find(c => c.name === FIGUR.wenden.stand);
    if (standClip) {
      const mx = new THREE.AnimationMixer(scene), a = mx.clipAction(standClip), v = new THREE.Vector3();
      a.play(); mx.update(0);
      scene.updateMatrixWorld(true);
      const eltern = scene.parent;
      for (const f of fuesse) {
        f.getWorldPosition(v);
        if (eltern) eltern.worldToLocal(v); else v.applyMatrix4(scene.matrixWorld.clone().invert()).applyMatrix4(scene.matrix);
        mitte[0] += v.x / fuesse.length; mitte[1] += v.z / fuesse.length;
      }
      // Die Hüftlinie des Stands ist der Nullpunkt, gegen den der Winkel eines Wendeclips gelesen wird.
      fein.eicheHuefte();
      mx.stopAllAction(); mx.uncacheRoot(scene);
    }
    const wendeClips = FIGUR.wenden.clips;
    const wd = (n: string) => animations.find(c => c.name === n)?.duration ?? 0;
    const wendeDauern = { wenden: Math.min(wd(wendeClips.wendenLinks), wd(wendeClips.wendenRechts)), kehrt: Math.min(wd(wendeClips.kehrtLinks), wd(wendeClips.kehrtRechts)) };
    // Knochen unter dem Oberkörper (Wurzel, Becken, Beine): Sie wechseln in den Wendeclip hart (`PosenTraegheit.wechsel`).
    const unterKnochen = new Set(sammleKnochen(scene).map(k => k.name).filter(n => !ober.has(n)));
    return {
      traegheit: new PosenTraegheit(sammleKnochen(scene)), fein, klingenarm: eingabe.armweite ? new Klingenarm(scene) : null,
      gaenge, stufen, teil,
      sprint: KIMODO && auf ? gaenge[2] : undefined,
      wende: neueWende(), richtung: neueSchrittrichtung(), wahl: neueSchrittwahl(), mitte, wendeDauern, wendeDa: wendeDauern.wenden > 0 && wendeDauern.kehrt > 0 && !!standClip, unterKnochen,
      phase: 0, zyklus: 0, gangLage: 0, schluessel: '', art: 'stand' as Bewegungsart, ausKette: false, an: null as boolean | null,
      aktiv: new Set<THREE.AnimationAction>(), sollA: [] as THREE.AnimationAction[], sollW: [] as number[],
      marke: { scheitel: 0, durchzug: 0, dauer: 0 } as Hiebmarken, eingabe, messung,
    };
  }, [held, scene, mixer, animations]);
  /**
   * Clip je Name, aus der Figur oder aus den Waffenclips (D171), einmal angelegt. `null`, wenn es
   * ihn nicht gibt — dann entscheidet der Aufrufer über den Rückfall.
   */
  const aktionen = useMemo(() => {
    const cache = new Map<string, THREE.AnimationAction | null>();
    if (KIMODO) for (const c of animations) {
      if (c.name.startsWith('Kim_')) cache.set(c.name, mixer.clipAction(c).setLoop(THREE.LoopOnce, 1));
    }
    return (name: string, einmal = true): THREE.AnimationAction | null => {
      if (cache.has(name)) return cache.get(name)!;
      const c = waffenClips.find(x => x.name === name) ?? animations.find(x => x.name === name);
      let a: THREE.AnimationAction | null = null;
      if (c) {
        a = mixer.clipAction(c);
        if (einmal) { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = false; }
      }
      cache.set(name, a);
      return a;
    };
  }, [mixer, animations, waffenClips]);
  /** Welche Aktionen Hiebe sind — deren Zeit wird gesetzt, nicht abgespielt. */
  const hiebe = useRef(new Set<THREE.AnimationAction>());
  /** Was zuletzt aus dem Kampf gesehen wurde — ein neuer Zählerstand startet den Clip neu. */
  const kampfVor = useRef({ schwung: -1, rollen: -1, getroffen: -1, trefferBis: 0, uhr: 0 });
  /** D458: zuletzt gesehene Landung — ein neuer Zählerstand startet den Landeclip. */
  const landVor = useRef({ nr: -1, art: null as Landeart | null, seit: 1e9 });
  /** D461: zuletzt gesehener Flug — ein neuer Zählerstand startet den Abdruck von vorn. */
  const luftVor = useRef(-1);
  /** Klinge und Axt an `Wrist.R`; sichtbar nur mit Kampf (D168). */
  const waffen = useMemo(() => {
    const w = baueWaffen();
    const hand = scene.getObjectByName('WristR') ?? scene.getObjectByName('Wrist.R');
    if (hand) { hand.add(w.klinge); hand.add(w.axt); hand.add(w.speer); }
    else {
      // D175: neues Skelett — `hand_r` mit eigener Lage (`waffenhand.ts`).
      const h = scene.getObjectByName(HELD_KNOCHEN.hand);
      if (h) for (const g of [w.klinge, w.axt, w.speer]) { h.add(g); legeAnHeldHand(g); }
    }
    const ruecken = trageAmKoerper(scene, w, held);
    const speertragepose = held && ruecken.speer ? bindeSpeertragepose(ruecken.speer, scene) : undefined;
    // D1335: Speer, Axt und Klinge schwingen am Körper nach, die freien Hände im Gelenk.
    const nw = FIGUR.nachschwung, last = (o: THREE.Object3D | undefined, auf: number, ort: 'ruecken' | 'guertel') =>
      o ? [new Traglast(o, scene, auf, nw[ort], KIMODO ? ort : undefined)] : [];
    const lasten = held && (LEBENDIG || KIMODO) ? [
      ...last(ruecken.speer, SPEERTRAGE.auf, 'ruecken'), ...last(ruecken.axt, .36, 'ruecken'),
      ...(KIMODO && ruecken.klinge ? [klingeAmGurt(ruecken.klinge,scene)] : last(ruecken.klinge, .25, 'guertel')),
    ] : [];
    const haende = held && (LEBENDIG || KIMODO) ? ['hand_l', 'hand_r'].flatMap(n => { const h = scene.getObjectByName(n); return h ? [new Handschwung(h, nw.hand)] : []; }) : [];
    const rollenlast = KIMODO && held ? rollwaffen(ruecken) : undefined;
    const gurt = KIMODO && held ? rueckengurt(scene,ruecken) : undefined;
    const halter = merkeHalter([w.klinge, w.axt, w.speer, ...Object.values(ruecken)]);
    return { ...w, ruecken, gurt, rollenlast, speertragepose, halter, lasten, haende };
  }, [scene, held]);
  // D173: die Modelle aus `waffen.glb` ersetzen die Kästen, sobald die Datei geladen ist. Ohne Datei bleiben die
  // Kästen. D421: eigene, realistische Modelle (`tools/waffenmodelle.py`) statt des Medieval Weapons Pack, und der
  // Speer kommt jetzt auch aus der Datei (Saufeder, `Speer`/`Speer3`) statt aus `baueSpeer` — Länge und Griff gleich.
  useEffect(() => {
    let lebt = true;
    new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(WAFFENMODELLE).then(g => {
      if (!lebt) return;
      for (const [name, gruppe] of [['Klinge', waffen.klinge], ['Axt', waffen.axt], ['Speer', waffen.speer]] as const) {
        const m = g.scene.getObjectByName(name);
        if (!m) continue;
        gruppe.traverse(o => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
        gruppe.clear();
        // D178: Stufe 3 („meisterlich“) ist ein eigenes Modell — beide hängen in der Gruppe, eins sichtbar.
        for (const teil of [m, g.scene.getObjectByName(name + '3')]) {
          if (!teil) continue;
          // D188: Die Lage aus der Datei bleibt — `waffenbau.py` legt den Griff in den Ursprung (Klinge −0,315,
          // Axt −0,42). Das frühere Nullsetzen schob die Modelle um diese Strecke: Die Hand hielt die Klinge
          // mitten auf dem Blatt und die Axt am Kopf (im Standbild `?pose=` gefunden).
          teil.traverse(o => {
            if (!(o instanceof THREE.Mesh)) return;
            o.castShadow = true; o.receiveShadow = true;
            o.material = (o.material as THREE.Material).clone();
          });
          gruppe.add(teil);
        }
        // D429: Zweihand-Fällaxt — der Ursprung liegt an der vorderen Griffstelle, die linke Hand hält das Stielende
        // (`griff_links` aus `tools/waffenmodelle.py`); die Szene lässt den Stiel je Bild durch die rechte Hand gleiten.
        // Die alte Wanderin spielt noch die alten Clips (rechte Hand am Ende): ihr Modell sitzt wie vor D429.
        const griffLinks = (m.userData as { griff_links?: number }).griff_links;
        if (name === 'Axt' && typeof griffLinks === 'number') {
          if (held) gruppe.userData.griffLinks = griffLinks;
          else for (const c of gruppe.children) c.position.y += AXT_URSPRUNG_VOR_D429;
        }
        // D185: Die Kopie am Körper bekommt dasselbe Modell (Materialien geteilt — die Schmiedestufe
        // färbt beide), statt der Kästen. D429: Die Axt am Rücken sitzt wie vor D429 (Versatz des Ursprungs).
        const koerper = waffen.ruecken[name === 'Klinge' ? 'klinge' : name === 'Axt' ? 'axt' : 'speer'];
        if (koerper) {
          koerper.clear();
          for (const c of gruppe.children) {
            const k = c.clone();
            if (name === 'Axt' && held && typeof griffLinks === 'number') k.position.y += AXT_URSPRUNG_VOR_D429;
            koerper.add(k);
          }
        }
      }
      setWaffenGeladen(true);
    }).catch(() => { /* Rückfall: Kästen */ });
    return () => { lebt = false; };
  }, [waffen, held]);
  /** D429: Die Fällaxt gleitet durch die rechte Hand, die linke hält das Stielende — nach jedem Mixer-Schritt. */
  const stielHaende = useMemo(() => {
    const r = scene.getObjectByName(HELD_KNOCHEN.hand), l = scene.getObjectByName(HELD_KNOCHEN.handL);
    return r && l ? { r, l } : null;
  }, [scene]);
  const griffe = useRef<Griff[]>([]);   // D1327: Hände am Stiel, je Waffe
  const geraet = useRef<Geraetfuehrung | null>(null);   // D1380: Abflammgerät am Gurt und in der linken Hand
  const gleiteAxt = (einhaendig = false, holz = false, ebene?: readonly [number, number, number]) => {
    geraet.current?.loese();
    for (const g of griffe.current) g.loese();
    const links = waffen.axt.userData.griffLinks as number | undefined;
    if (!holz && !einhaendig && held && stielHaende && waffen.axt.visible && typeof links === 'number') gleiteAmStiel(waffen.axt, stielHaende.r, stielHaende.l, links, griffe.current.length ? GREIFT : undefined);
    let stielgriff = 0;
    for (const g of griffe.current) stielgriff = g.schritt(einhaendig,holz,ebene) || stielgriff;
    return stielgriff;
  };
  // D178: Aussehen nach Schmiedestufe. Stufe 1/2: Stahl heller und glänzender (geschliffen, gehärtet),
  // Stufe 3: das meisterliche Modell statt des einfachen.
  const [waffenGeladen, setWaffenGeladen] = useState(false);
  /** D1543: zuletzt gemeldete Waffe der Spielerin; gilt weiter, wenn gerade kein Kampfzustand anliegt. */
  const ausgeruestet = useRef<WaffenArt>(waffenwahl?.current ?? 'klinge');
  const leuchtendeWaffe = useRef<THREE.Group | null>(null);
  useEffect(() => {
    for (const [art, gruppe] of [['klinge', waffen.klinge], ['axt', waffen.axt], ['speer', waffen.speer]] as const) {
      const stufe = waffenStufen?.[art] ?? 0;
      // D186: auch der Speer hat ein Meistermodell (`baueSpeer`).
      const [einfach, meister] = gruppe.children;
      if (meister) { einfach.visible = stufe < 3; meister.visible = stufe >= 3; }
      const [ke, km] = waffen.ruecken[art]?.children ?? [];
      if (km) { ke.visible = stufe < 3; km.visible = stufe >= 3; }
      einfach?.traverse(o => {
        if (!(o instanceof THREE.Mesh)) return;
        const mat = o.material as THREE.MeshStandardMaterial;
        if (!/Steel/.test(mat.name)) return;
        mat.userData.grund ??= mat.color.clone();
        mat.color.copy(mat.userData.grund as THREE.Color).multiplyScalar(1 + 0.35 * Math.min(2, stufe));
        mat.metalness = Math.min(1, 0.5 + 0.2 * stufe);
        mat.roughness = Math.max(0.2, 0.6 - 0.15 * stufe);
      });
    }
    // D1320/D1323: feine Waffen (`?waffenfein=0` schaltet sie ab), eigene Datei je Stufe — nach den einfachen Modellen, deren Sichtbarkeit sie übernehmen.
    if (!waffenGeladen) return undefined;
    const axt = { hand: held ? 0 : AXT_URSPRUNG_VOR_D429, koerper: AXT_URSPRUNG_VOR_D429 };
    const eigene = held && GRIFF_AN ? (['klinge', 'axt', 'speer'] as const).flatMap(a => baueGriff(scene, waffen[a], a, griffgestalt(gestaltPfad(wahl!)) + (KOERPER_AN ? MIT_MASS : '')) ?? []) : [];
    griffe.current = eigene;
    const eigenesGeraet = held && GERAETE_AN ? baueGeraetfuehrung(scene, griffgestalt(gestaltPfad(wahl!)), KIMODO ? FIGUR.kimodo.tragen.brenner : undefined) : null;
    geraet.current = eigenesGeraet;
    const weg = (['klinge', 'axt', 'speer'] as const).map(a => legeFein(a, waffenStufen?.[a] ?? 0, waffen[a], waffen.ruecken[a],
      a === 'axt' ? axt : undefined, KIMODO && held));
    return () => { geraet.current = null; eigenesGeraet?.weg(); griffe.current = []; for (const g of eigene) g.weg(); for (const w of weg) w(); };
  }, [waffen, waffenStufen, waffenGeladen, held, scene, wahl]);
  useEffect(() => {
    // D785: nach dem Probe-Abhängen von StrictMode wieder einhängen (`waffenhand.ts`).
    haengeWiederAn(waffen.halter, scene);
    return () => {
    for (const g of [waffen.klinge, waffen.axt, waffen.speer]) {
      g.removeFromParent();
      g.traverse(o => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); } });
    }
    // D184: Die Körperkopien hängen an Knochen der geteilten (useGLTF-)Szene — ohne Abnehmen trüge die
    // nächste Figur die alten mit (im Bild gefunden: Speer zugleich in der Hand und am Rücken).
    for (const r of Object.values(waffen.ruecken)) r?.removeFromParent();
    };
  }, [waffen, scene]);
  // Der Modellwechsel leert die Gruppe der Körperkopie. Die Scheide
  // hängt daneben und behält auch bei gezogener Klinge denselben Sitz.
  const scheide = useRef<ReturnType<typeof baueScheide> | null>(null);
  const klingenstufe = waffenStufen?.klinge ?? 0;
  useEffect(() => {
    const halter = waffen.ruecken.klinge;
    if (!KIMODO || !held || !halter?.parent) return;
    const leder = baueScheide(klingenstufe);
    halter.parent.add(leder);
    scheide.current = leder;
    return () => {
      scheide.current = null;
      leder.removeFromParent();
      leder.geometry.dispose();
      leder.material.dispose();
    };
  }, [waffen, held, klingenstufe]);
  /**
   * G-137: Idle hier starten, nicht im `useMemo`. `main.tsx` rendert in `<StrictMode>`, und im
   * Dev-Server hängt React jede Komponente einmal ab und wieder an: Die Aufräumfunktion stoppt alle
   * Clips, das `useMemo` läuft aber nicht noch einmal. Idle blieb gestoppt (`isRunning() === false`
   * bei Gewicht 1), und weil die Clipwahl nur bei einem **Wechsel** neu startet, stand die Figur
   * im Stand in der Ruhepose des Skeletts — T-Pose —, bis sie einmal ging. Gemessen 07.10.2026
   * per Laufzeitsonde im Headless-Browser; der Produktions-Build war nicht betroffen.
   */
  useEffect(() => {
    clips.idle.reset().play(); clips.aktiv = clips.idle;
    return () => { mixer.stopAllAction(); };
  }, [mixer, clips]);
  // Die Beinknochen fuer die Sitzpose (D145). GLTFLoader streicht den Punkt aus
  // den Namen (`UpperLeg.L` → `UpperLegL`); beide Schreibweisen werden gesucht.
  const sohle = useMemo(() => held ? baueSohlenkontakt(scene, KIMODO) : null, [scene, held]);
  const zusatz = useMemo(() => KIMODO && sohle ? {
    schritt: new Ausweichaufnahme(scene,sohle), rolle: rollwechsel(scene,clips.rolle.getClip()),
    sprung: new Kimodosprung(scene,sohle,heldClips), last: new Kimodowaffe(scene), wechsel: new Kimodowechsel(scene),
    anatomie: new Kimodoanatomie(scene,sohle),
  } : undefined, [scene,sohle,heldClips,clips]);
  const kimodostand = useMemo(() => KIMODO && sohle
    ? new Kimodostand(scene, mixer, clips.idle.getClip(), sohle.knoechelhoehe) : undefined, [scene, mixer, clips, sohle]);
  const spuren = useContext(Spurkontext);
  const schuh = useMemo(() => spuren?.fuer('spieler'), [spuren]);
  const wechsel = useMemo(() => spuren?.wechsel(), [sohle, spuren]);
  useLayoutEffect(() => {
    if (UNTERGRUND_AN && FUESSE_AN && sohle && schuh && hoeheAn) return spielerschritte.anmelden();
  }, [sohle, schuh, !!hoeheAn]);
  const beine = useMemo(() => {
    const k = (n: string) => scene.getObjectByName(n.replace('.', '')) ?? scene.getObjectByName(n) ?? null;
    if (scene.getObjectByName('pelvis')) {
      const h = (n: keyof typeof HELD_KNOCHEN) => scene.getObjectByName(HELD_KNOCHEN[n]) ?? null;
      return { ol: h('ol'), or: h('or'), ul: h('ul'), ur: h('ur'), fl: h('fl'), fr: h('fr'),
               al: h('al'), ar: h('ar'), el: h('el'), er: h('er') } as SitzKnochen;
    }
    return { ol: k('UpperLeg.L'), or: k('UpperLeg.R'), ul: k('LowerLeg.L'), ur: k('LowerLeg.R'), fl: k('Foot.L'), fr: k('Foot.R'),
             al: k('UpperArm.L'), ar: k('UpperArm.R'), el: k('LowerArm.L'), er: k('LowerArm.R') } as SitzKnochen;
  }, [scene]);
  /**
   * Hoehe des Hueftgelenks in der Ruhepose, aus dem Modell gelesen (Wanderin:
   * 1,02 m), nicht aus `HUEFTE` (0,85, die alte Figur). Der Sitz ist der
   * **Schritt**, und der liegt in der Datei 0,22 m unter dem Gelenk (tiefster
   * Punkt der Mittellinie zwischen den Beinen: 0,80 m, gemessen mit
   * gltf-transform) — so weit wird die Figur im Sattel abgesenkt. Bis D149
   * waren es 0,10: Die Reiterin steckte bis zum Guertel im Tier, und die
   * Oberschenkel begannen in seinem Rumpf.
   */
  const sitzTiefe = useMemo(() => {
    scene.updateMatrixWorld(true);
    const y = beine.ol ? beine.ol.getWorldPosition(new THREE.Vector3()).y - scene.getWorldPosition(new THREE.Vector3()).y : HUEFTE;
    return y - SCHRITT_UNTER_HUEFTE;
  }, [scene, beine]);
  /** 0 = steht, 1 = sitzt; wird in 0,3 s ueberblendet. */
  const sitz = useRef(0);

  const gruppe = useRef<THREE.Group>(null);
  const rollansicht = useRef<THREE.Group>(null);
  const reiter = useRef<THREE.Group>(null);
  const tier = useRef<THREE.Group>(null);
  const wasserGruppe = useRef<THREE.Group>(null);
  const wasserHaltung = useRef(neueSchwimmhaltung());
  const schwimmclip = useMemo(() => bindeSchwimmclip(scene, animations.find(c => c.name === SCHWIMMCLIP)), [scene, animations]);
  useEffect(() => () => schwimmclip?.loesen(), [schwimmclip]);

  useSpielbild((_, dt) => {
    const rollgruppe = rollansicht.current;
    if (rollgruppe) {
      rollgruppe.position.set(0, 0, 0);
      rollgruppe.quaternion.identity();
    }
    // Vor dem Lösen den tatsächlichen Griff an die Eintrittsblende übergeben.
    if (zusatz && lz && kampf?.current?.waffe && !kampf.current.waffeVerstaut &&
        ((kampf.current.ausweichschritt && !zusatz.schritt.aktiv) || (kampf.current.phase==='rolle' && lz.art!=='rolle')))
      lz.traegheit.ausGriff();
    // Die vorige Wasserpose darf weder den Mixer noch die Inertialisierung im Landpfad beeinflussen.
    zusatz?.anatomie.loese();
    zusatz?.sprung.loese();
    zusatz?.schritt.loese();
    zusatz?.wechsel.loese();
    schwimmclip?.loesen();
    lz?.klingenarm?.loese();
    trage?.loese();
    geraet.current?.loese();
    for (const g of griffe.current) g.loese();
    if (wasserGruppe.current && wasserHaltung.current.gewicht > 0) {
      wasserGruppe.current.position.set(0, 0, 0);
      wasserGruppe.current.rotation.set(0, 0, 0, 'YXZ');
    }
    if (POSE_PROBE) {
      // D188: Standbild eines Clips mit Waffe — zum Prüfen von Griff und Klingenlage.
      const [clip, anteil, waffe] = POSE_PROBE;
      const a = aktionen(clip, false);
      waffen.klinge.visible = waffe === 'klinge'; waffen.axt.visible = waffe === 'axt'; waffen.speer.visible = waffe === 'speer';
      for (const art of ['klinge', 'axt', 'speer'] as const) { const r = waffen.ruecken[art]; if (r) r.visible = false; }
      if (a) {
        if (!a.isRunning()) { mixer.stopAllAction(); a.play(); }
        a.paused = false; a.time = a.getClip().duration * anteil; a.timeScale = 0; a.weight = 1;
        mixer.update(0);
        gleiteAxt();
      }
      if (gruppe.current) gruppe.current.rotation.y = gier.current;
      if (GELENKE_AN && held) stelleGelenke(scene, _.camera.position);
      if (STOFFGANG && gruppe.current?.parent) stoff.current?.schritt(0, gruppe.current.parent.position, gruppe.current.rotation.y);
      return;
    }
    const waffenpose = reittier ? null : kampf?.current ?? null;
    const freiBewaffnet = !!zusatz && waffenpose?.phase === 'bereit' && !waffenpose.fokus && !waffenpose.waffeVerstaut;
    const k = waffenpose?.freiBereit ? null : waffenpose;
    const laufblick = gier.current + (k || reittier ? 0 : schritt.current.laufwinkel);
    // In der Rolle schaut die Figur dorthin, wohin sie rollt — rückwärts ausweichen heisst
    // umdrehen und vorwärts rollen, nicht rückwärts purzeln.
    if (gruppe.current && !(zusatz && k?.phase === 'rolle' && lz && figurfeinAn())) {
      gruppe.current.rotation.y = k?.phase === 'rolle' && k.rolleBlick !== null ? k.rolleBlick : laufblick;
    }
    const handwaffe = waffenpose?.waffeVerstaut ? undefined : waffenpose?.waffe;
    waffen.klinge.visible = handwaffe === 'klinge';
    waffen.axt.visible = handwaffe === 'axt';
    waffen.speer.visible = handwaffe === 'speer';
    // D188: Kernfunke — die Waffe in der Hand schimmert mit der Ladung, voll pulsiert sie wasserblau.
    const ladung = k?.element ? k.ladung ?? 0 : 0;
    const geladen = k?.waffe && ladung > 0 ? waffen[k.waffe] : null;
    // Die Kopie auf dem Rücken teilt ihr Material mit dem Handmodell.
    // Beim Wegstecken oder Wechseln muss auch die zuletzt aktive Waffe erlöschen.
    if (leuchtendeWaffe.current && leuchtendeWaffe.current !== geladen) {
      leuchtendeWaffe.current.traverse(o => {
        const m = (o as THREE.Mesh).material;
        if (m instanceof THREE.MeshStandardMaterial) m.emissiveIntensity = 0;
      });
    }
    leuchtendeWaffe.current = geladen;
    if (geladen && k) {
      const staerke = ladung >= 1 ? 0.55 + 0.35 * Math.sin(performance.now() / 140) : ladung * 0.25;
      geladen.traverse(o => {
        const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
        if (!m || !('emissive' in m)) return;
        if (k.element === 'stein') m.emissive.setRGB(0.85, 0.6, 0.3); else m.emissive.setRGB(0.15, 0.55, 1.0);
        m.emissiveIntensity = staerke;
      });
    }
    // D184/D1543: Nur die ausgerüstete Waffe ist zu sehen — in der Hand, sonst an ihrem Platz: Speer oder Axt am Rücken, Klinge am Gürtel.
    if (waffenpose?.waffe) ausgeruestet.current = waffenpose.waffe;
    for (const art of ['klinge', 'axt', 'speer'] as const) {
      const r = waffen.ruecken[art];
      if (r) r.visible = haengtAmKoerper(art, ausgeruestet.current, handwaffe, !!reittier, waffenStufen?.fehlt);
    }
    const { phase, wasser } = schritt.current;
    const tritt = k?.ausweichschritt;
    const tempo = tritt ? 0 : schritt.current.tempo;
    const kampfgang = k && !freiBewaffnet && (k.phase === 'bereit' || (k.phase === 'schritt' && !k.waffeVerstaut));
    const wasserpose = wasserHaltung.current;
    schwimmhaltung(wasserpose, wasser, Math.min(dt, 0.1) * ZEITLUPE, tempo,
      SCHWIMMEN_AB, SCHWIMMEN_TEMPO, SCHWIMM_TIEFGANG, !k && !reittier);
    const fusskontaktErlaubt = !wasser.schwimmt && wasserpose.gewicht < 0.25;
    const stark = Math.min(1, tempo / RENNEN);
    // Clip nach Tempo, weich ueberblendet; im Sattel immer Idle.
    // D217: Schwelle mit Abstand — bei 5,5 m/s flackerte die Figur zwischen Gehen und Laufen,
    // wenn das Tempo um die Grenze pendelte (Hang, Ausdauer). Hoch bei 5,5, zurück bei 4,8.
    const laeuft = clips.aktiv === clips.run;
    const treibtOhneClip = !schwimmclip && !k && !fusskontaktErlaubt;
    let ziel = reittier || treibtOhneClip || tempo < 0.15 ? clips.idle : tempo < (laeuft ? 4.8 : 5.5) ? clips.walk : clips.run;
    // D457: was die Figur zeigt — daraus die Dauer des Übergangs (`figur/kette.ts`); der alte Weg braucht es nicht.
    let art: Bewegungsart = ziel === clips.idle ? 'stand' : 'gang';
    let hScheitel = -1, hDurchzug = -1, neuGetroffen = false;
    // Im Kampf steht sie in der Haltung ihrer Waffe (D171), nicht in der Ruhe des Wanderns.
    if (kampfgang && ziel === clips.idle) { ziel = aktionen(k.haltung, false) ?? clips.idle; art = ziel === clips.idle ? 'stand' : 'hut'; }
    // ---- Kampf (D167): Clip nach Phase, gestreckt auf die Dauer der Regel. Die Regel ist die
    // Wahrheit (`echtzeit.ts`, Kampftor); der Clip folgt ihr, nie umgekehrt.
    let neu = false, blende = 0.25;
    const kv = kampfVor.current;
    kv.uhr += dt;
    if (k) {
      if (k.getroffen !== kv.getroffen) {
        if (kv.getroffen >= 0 && k.getroffen > kv.getroffen) { kv.trefferBis = kv.uhr + 0.35; neuGetroffen = true; }
        kv.getroffen = k.getroffen;
      }
      if (tritt && zusatz) {
        ziel = zusatz.schritt.aktion(mixer,heldClips,tritt.sektor,handwaffe);
        art = 'hut'; blende = FIGUR.kimodo.ausweichschritt.ein;
        neu = ziel === clips.aktiv && ziel.time > k.zeit;
      } else if (k.phase === 'gefallen') {
        ziel = clips.tod; blende = 0.15; art = 'fall';
      } else if ((k.phase === 'block' || k.phase === 'reinigen') && aktionen(BLOCKCLIP[k.waffe ?? 'klinge'], true)) {
        // D173: Deckung heben und halten — der Clip bleibt auf seinem letzten Bild stehen. D174: die Axt
        // hat ihren eigenen (Stiel quer, `waffenclips.py`). D417: Auch der Markengriff steht so — es gibt
        // keinen Griff-Clip (offen, D414); der gehobene Arm ist die nächste vorhandene Haltung.
        const w = k.waffe ?? 'klinge';
        const griff = k.phase === 'reinigen' ? aktionen(GRIFFCLIP, true) : null;
        const b = griff ?? (w === 'klinge' && k.deckungsart ? aktionen(DECKUNGSCLIP[k.deckungsart], true) : null) ?? aktionen(BLOCKCLIP[w], true)!;
        // Die Deckung hebt doppelt so schnell, wie der Clip sie zeigt (D173); der Griff läuft, wie er gebaut ist.
        b.clampWhenFinished = true; b.timeScale = griff ? 1 : 2;
        ziel = b; blende = 0.06; art = 'block';
      } else if (k.phase === 'rolle') {
        ziel = clips.rolle; blende = 0.06; art = 'rolle';
        neu = k.rollen !== kv.rollen;
        // Die Videorolle der Vorgabe ist länger als die Kampfphase. Bei beiden Varianten
        // läuft der Clip noch 0,2 s weiter und geht dabei in die Fortbewegung über.
        clips.rolle.timeScale = clips.rolle.getClip().duration / (k.rolleDauer + 0.2);
      } else if (k.phase === 'vorlauf' || k.phase === 'aktiv' || k.phase === 'erholung') {
        // Der Clip des Schlags (D171), sonst der Hieb der Waffe aus der Figur.
        let hieb = aktionen(k.clip);
        let h = hieb ? k.hieb : null;
        if (!hieb || !h) {
          hieb = k.waffe === 'axt' ? clips.axt : clips.schlag;
          const d = hieb.getClip().duration;
          h = hieb === clips.axt && clips.axt !== clips.schlag ? HIEB_AXT_S
            : { scheitel: HIEB.scheitel * d, durchzug: HIEB.durchzug * d };
        }
        hiebe.current.add(hieb);
        // Aus einem Hieb in den nächsten (Kette) weicher als aus dem Stand: Die Arme kommen aus
        // dem Durchzug des vorigen, nicht aus der Ruhe.
        blende = hiebe.current.has(clips.aktiv) && clips.aktiv !== hieb ? 0.12 : 0.06;
        ziel = hieb;
        neu = k.schwung !== kv.schwung;
        // Die Clipzeit wird je Bild gesetzt, nicht abgespielt: Jede Phase der Regel liegt auf
        // ihrem eigenen Abschnitt des Clips (Scheitel, Durchzug in Clipsekunden).
        const dauer = hieb.getClip().duration;
        const sek = k.phase === 'vorlauf' ? h.scheitel * Math.min(1, k.zeit / k.vorlauf)
          : k.phase === 'aktiv' ? h.scheitel + (h.durchzug - h.scheitel) * Math.min(1, k.zeit / k.aktiv)
          : h.durchzug + (dauer - h.durchzug) * Math.min(1, k.zeit / k.erholung);
        hieb.timeScale = 0;
        hieb.time = Math.min(sek, dauer * 0.999);
        art = 'hieb'; hScheitel = h.scheitel; hDurchzug = h.durchzug;
      } else if (k.phase === 'betaeubt' || k.phase === 'zucken' || (k.phase !== 'schritt' && kv.uhr < kv.trefferBis)) {
        // D784: Haltungsbruch → Rückstoss, sonst der kurze Treffer (`figur/kette.ts`). Jeder neue Treffer beginnt von vorn.
        const t = (trefferClipName(k.phase) === 'HitRecieve' ? null : aktionen('Kampf_Rueckstoss')) ?? clips.treffer;
        ziel = t; blende = 0.08; art = 'treffer';
        neu = clips.aktiv !== t || neuGetroffen;
      }
      kv.schwung = k.schwung; kv.rollen = k.rollen;
    }
    const fein = !!lz && figurfeinAn();
    let klingenarm: Klingenarm | null = null;
    // Der gebaute Bremsschritt beginnt im Laufschritt. Gleicher Restweg im
    // Clip und in der Welt: v²/(2a) = aClip * (Dauer - Clipzeit)² / 2.
    let bremsZeit = -1;
    // D1331/D1332: Der Bremsschritt beginnt immer mit demselben Bein, der andere Fuss spränge. Mit den Aufnahmen
    // läuft die Figur deshalb im eigenen Schritt aus.
    if (fein && schritt.current.bremst && !AUFNAHMEN && !k && !reittier) {
      const bremse = aktionen('Koerper_Abstoppen');
      if (bremse) {
        const dauer = bremse.getClip().duration;
        const zeit = dauer - tempo / Math.sqrt((schritt.current.bremse ?? BEWEGUNG.laufen.sprintBremsen) * GEHEN / dauer);
        if (zeit >= 0) { ziel = bremse; art = 'bremsen'; bremsZeit = zeit; }
      }
    }
    // ---- D458: Landung (`figur/landung.ts`). Der Zustand kommt aus der Bewegung (Aufprall, D412/D413); gespielt
    // wird er nur, wo der Kampf die Figur nicht führt. Im Stand der ganze Clip; in Bewegung federt nur der
    // Oberkörper nach, die Beine laufen weiter (die Landung sperrt keine Eingabe — sie ist kein Spielwert).
    let landOben: string | null = null, landNeu = false, landRolle = -1;
    {
      const ld = landung?.current, lv = landVor.current;
      lv.seit += Math.min(dt, 0.1) * ZEITLUPE;
      if (ld && ld.nr !== lv.nr) {
        // Der erste Stand zählt nicht (die Figur wird aufgestellt, nicht gelandet).
        if (lv.nr >= 0 && ld.nr > lv.nr) { lv.art = ld.art; lv.seit = 0; landNeu = true; }
        lv.nr = ld.nr;
      }
      if (fein && lv.art && !reittier && (!k || k.phase === 'bereit')) {
        const lw = FIGUR.landung, rolle = lv.art === 'rolle', bewegt = tempo >= 0.15;
        const a = aktionen(landeClip(lv.art, lw), true) ?? (rolle ? clips.rolle : null);
        // D461: Die Lande-Rolle ist die Hechtrolle von D460 ab `rolleAb` (Bild 5: gestreckt in der Luft), bei Rate 1 bis
        // zu ihrem Ende. Der Einstieg wird unten gesetzt, wo der Clip neu beginnt (`landRolle`).
        const ab = rolle && a ? Math.min(lw.rolleAb, a.getClip().duration * 0.5) : 0;
        if (a && landungLaeuft(lv.seit, a.getClip().duration - ab, bewegt && !rolle, lw)) {
          if (rolle) {
            a.timeScale = 1;
            ziel = a; art = 'rolle'; neu = landNeu; blende = 0.06; landRolle = ab;
          } else if (bewegt) landOben = a.getClip().name;
          else { a.timeScale = 1; ziel = a; art = 'landung'; neu = landNeu; blende = lw.uebergang; }
        } else if (!landNeu) lv.art = null;
      }
    }
    // ---- D461: Sprung (`figur/sprung.ts`). In der Luft — nach einem Absprung oder über eine Kante — gehört der Körper
    // dem Abdruck und dann der Flughaltung, wo der Kampf die Figur nicht führt. Das Aufsetzen ist die Landung oben.
    if (fein && luft?.current && !reittier && (!k || k.phase === 'bereit')) {
      const sw = FIGUR.sprung, abClip = aktionen(sw.clipAb, true);
      const bild = luftBild(luft.current, abClip?.getClip().duration ?? 0, sw);
      const a = bild ? (bild === 'ab' ? abClip : aktionen(luftClip(bild, sw), false)) : null;
      if (a) {
        if (bild === 'ab') { a.clampWhenFinished = true; neu = luft.current.nr !== luftVor.current; }
        a.timeScale = 1;
        ziel = a; art = 'luft'; blende = FIGUR.uebergang.luft; landOben = null; landRolle = -1;
        luftVor.current = luft.current.nr;
      }
    }
    // D1338: Der Kampf beendet die Rolle erst, nachdem der Spieler gelaufen ist. In diesem einen Bild ist das Tempo noch 0;
    // die Figur stünde für ein Bild aufrecht. Der Clip reicht 0,2 s über die Rolle hinaus und füllt es.
    const rollrest = KIMODO && rollte.current && !k && art === 'stand' && clips.aktiv === clips.rolle;
    if (rollrest) { ziel = clips.rolle; art = 'rolle'; }
    rollte.current = k?.phase === 'rolle';
    const kimodo = KIMODO ? schritt.current.kimodo : undefined;
    // Nach kurzem Antippen endet der Spielweg vor dem letzten Aufsatz.
    const nachsetzen = !!kimodo?.abbruch && !schritt.current.sprintbahn && art === 'stand';
    const landeballen = luft?.current.inLuft ? 0 : zusatz?.sprung.landeballen ?? 0;
    const direkt = !schritt.current.sprintbahn && art === 'gang' && (freiBewaffnet || !!landeballen);
    if (direkt) kimodo?.folgeWeg(Math.min(dt,.1)*ZEITLUPE, schritt.current.bahn ?? laufblick);
    const probe = kimodo?.pose(aktionen, fein && (!!schritt.current.sprintbahn || nachsetzen || direkt) && (!k || freiBewaffnet) && !reittier && !landOben
      && fusskontaktErlaubt && (!geraet.current || GERAETEBILD.stand === 'gurt') && !schritt.current.haende.traegt && (art === 'gang' || art === 'stand'),
      tempo, laufblick, schritt.current.bremst || nachsetzen, lz?.phase, lz?.sprint, kimodostand, Math.min(dt,.1)*ZEITLUPE, landeballen);
    if (probe) { ziel = probe; art = 'gang'; }
    const holz = !!zusatz && art === 'hieb' && ziel.getClip().name.startsWith('Auf_Axt_');
    const schwer = zusatz && art === 'hieb' && k?.waffe === 'klinge' && k.clip === 'Klinge_Schwer';
    const ausschwingen = schwer && k?.phase === 'erholung' ? k.zeit : undefined;
    // ---- D461: Wenden im freien Stand (`figur/wende.ts`). Die Hüfte hält ihre Richtung, bis der Blick ihr um `abGrad`
    // davongelaufen ist; dann tritt die Figur mit einem Wendeclip um genau dessen Winkel um. Nur wo nichts anderes die
    // Figur führt: kein Kampf, kein Tempo, nicht im Sattel, keine Landung.
    let wendeWinkel = 0, standFrei = false, beinweg: ReturnType<typeof neueSchrittrichtung> | null = null;
    if (fein) {
      const L = lz!, w = L.wende;
      standFrei = L.wendeDa && fusskontaktErlaubt && !k && !reittier && art === 'stand' && sitz.current < 0.01;
      wendeWinkel = wendeSchritt(w, laufblick, Math.min(dt, 0.1) * ZEITLUPE, standFrei, !L.traegheit.laeuft && L.art === 'stand', L.wendeDauern, FIGUR.wenden);
      const wa = w.clip ? aktionen(FIGUR.wenden.clips[w.clip], true) : null;
      if (wa) {
        wa.clampWhenFinished = true; wa.timeScale = 1;
        ziel = wa; art = 'wende'; neu = wendeWinkel !== 0;
      }
    }
    if (!fein) {
      if (lz?.an) {
        // Schalter gerade umgelegt: die Aktionen der feinen Laufzeit anhalten, Figur gerade stellen, Idle wie beim Start.
        lz.an = false; mixer.stopAllAction(); lz.aktiv.clear(); lz.schluessel = ''; lz.traegheit.ruhe(); lz.fein.ruhe();
        if (reiter.current) { reiter.current.rotation.set(0, 0, 0); reiter.current.position.x = 0; reiter.current.position.z = 0; }
        lz.wende = neueWende();
        clips.idle.reset().play(); clips.aktiv = clips.idle;
      }
      const hiebZeit = ziel.time;
      if (ziel !== clips.aktiv || neu) {
        // Ein ausgeblendeter Clip ist `enabled = false` — `reset()` schaltet ihn
        // wieder an (und beginnt bei 0, was beim Gangwechsel nicht auffaellt).
        const vorher = clips.aktiv;
        ziel.reset().setEffectiveWeight(1).play();
        if (hiebe.current.has(ziel)) { ziel.time = hiebZeit; ziel.timeScale = 0; }
        // D217: Gehen ↔ Laufen im selben Schritt fortsetzen statt bei Bild 0 — sonst setzt der neue
        // Clip mit dem falschen Fuss auf, und die Überblendung zeigt einen Hüpfer. Beide Clips beginnen
        // mit demselben Fuss (UAL2), also reicht der Anteil am Zyklus. Länger überblendet als sonst.
        const gang = (a: THREE.AnimationAction) => a === clips.walk || a === clips.run;
        if (gang(vorher) && gang(ziel) && vorher !== ziel) {
          ziel.time = (vorher.time / vorher.getClip().duration) * ziel.getClip().duration;
          blende = 0.4;
        }
        if (clips.aktiv !== ziel) clips.aktiv.crossFadeTo(ziel, blende, false);
        clips.aktiv = ziel;
      }
      // Abspielgeschwindigkeit an das Tempo koppeln: Walk ist bei 1,0 etwa 1,5 m/s,
      // Run etwa 6 m/s — darunter rutschen die Fuesse, darueber trippeln sie.
      clips.walk.timeScale = Math.max(0.8, Math.min(2.4, tempo / 1.7));
      clips.run.timeScale = Math.max(0.8, Math.min(1.8, tempo / 6.5));
      // D457: `?zeitlupe=` (Messadresse, D427) verlangsamt auch die Figur — ohne Schalter Faktor 1, nichts anders.
      // D945: Beine auf die Clip-Lage zurück wie bei den Bewohnern (D926); in den Trage-Clips stehen ihre Kanäle still.
      loeseFuesse(beine, fuss.current);
      mixer.update(Math.min(dt, 0.1) * ZEITLUPE);
    } else {
      fuss.current.clip = undefined; // nach einem Wechsel des Schalters keine alte Lage auflegen
      // ---- D457: Laufzeit der Bewegung. Die Wahl oben (Clip nach Phase und Tempo) bleibt; anders ist, **wie**
      // gewechselt und gemischt wird: harter Wechsel + abklingender Versatz statt Kreuzblende, Gehen und Rennen
      // nach Tempo gemischt im selben Schritt, Waffenhaltung über dem Gang.
      const L = lz!, dtK = Math.min(dt, 0.1) * ZEITLUPE;
      if (L.an !== true) {
        L.an = true; mixer.stopAllAction(); L.aktiv.clear(); L.schluessel = ''; L.traegheit.ruhe(); L.fein.ruhe();
      }
      // D461: drei Gangarten (Gang, Laufschritt, Sprint), je zwei Nachbarn nach Tempo gemischt — bei den Spieltempi
      // spielt ein Clip allein und bei Rate 1.
      const gm = gangStufen(tempo, L.gaenge, FIGUR.gang);
      if (kimodostand) {
        const frei = art === 'stand' && (!k || freiBewaffnet) && !reittier && fusskontaktErlaubt && sitz.current < .01
          && !schritt.current.haende.traegt && (!geraet.current || GERAETEBILD.stand === 'gurt');
        const stand = kimodostand.schritt(dtK,frei,kimodo?.sprintAnteil ?? 0,schritt.current.ausdauerAnteil,!!handwaffe);
        L.eingabe.standAtem = stand ? kimodostand.hub : undefined;
        if (stand) {
          ziel = stand;
          kimodo?.merkeStand(kimodostand.zeit);
        }
      }
      // D1335: Schritte ungleich lang, bergauf kürzer — die Schrittzahl gleicht es aus, das Tempo bleibt.
      if (LEBENDIG && !k && !reittier && hoeheAn && gruppe.current && art === 'gang') {
        const p = gruppe.current.getWorldPosition(_feinV), b = schritt.current.bahn ?? 0, vx = -Math.sin(b) * .5, vz = -Math.cos(b) * .5;
        const h0 = hoeheAn(p.x, p.z), h1 = hoeheAn(p.x + vx, p.z + vz), h2 = hoeheAn(p.x - vx, p.z - vz);
        L.eingabe.steigung = h1 - h2;
        const f = schrittWahl(L.wahl, L.zyklus * 2 + Math.floor(L.phase * 2), h1 - h2, Math.abs(h1 + h2 - 2 * h0), FIGUR.nachschwung.schritt, dtK);
        gm.weite *= f; gm.rate /= f;
      } else L.eingabe.steigung = 0;
      // Im Stand läuft kein Schritt. Sonst entscheidet die Ladezeit, welches Bein
      // beim Losgehen trägt und in welcher Pose die Figur später zum Stehen kommt.
      if (art === 'gang' || (art === 'block' && tempo >= .15)) {
        // D1333: Mit Blick auf ein Ziel gehen die Beine in Laufrichtung, rückwärts mit umgekehrtem Schritt.
        const bahn = k?.phase === 'schritt' ? k.rolleBlick : schritt.current.bahn;
        beinweg = KAMPFSCHRITTE && k && !reittier && bahn != null ? schrittRichtung(L.richtung, bahn - gier.current, FIGUR.schrittrichtung) : null;
        const ph = L.phase + gm.rate * dtK * (beinweg?.rueck ? -1 : 1), ganz = Math.floor(ph);
        L.zyklus = (L.zyklus + ganz + 840) % 840; L.phase = ph - ganz;
      }
      const sollA = L.sollA, sollW = L.sollW, st = L.stufen;
      const gewicht = (i: number) => (i === gm.stufe ? 1 - gm.rennen : i === gm.stufe + 1 ? gm.rennen : 0);
      sollA.length = 0; sollW.length = 0;
      // Ebenen: Wo die Regel Bewegung erlaubt (`frei()`: nur `bereit`), gehen die Beine, und der Oberkörper bleibt in der
      // Hut der Waffe. Im Schlag, in der Rolle und in der Deckung sperrt die Regel das Gehen (`gesperrt`) — dort gehört
      // der ganze Körper dem Clip. Der Zweig für die Deckung greift erst, falls die Regel das Gehen dort je erlaubt.
      let oben: THREE.AnimationAction | null = null;
      if (art === 'block' && tempo >= 0.15) oben = L.teil(ziel.getClip().name, true)?.ober ?? null;
      else if (art === 'gang' && landOben) oben = L.teil(landOben, true)?.ober ?? null; // D458: Landung über dem Gang
      else if (art === 'gang' && kampfgang) oben = L.teil(k.haltung)?.ober ?? null;
      const obenNeu = landNeu && !!oben && oben.getClip().name.startsWith(landOben ?? '\u0000');
      let schluessel: string;
      const sprint = probe && kimodo!.clip === 'Kim_Lauf' && L.sprint ? aktionen('Kim_Sprint') : null;
      if (probe) {
        const anteil = sprint ? kimodo!.sprintAnteil : 0;
        sollA.push(probe); sollW.push(1 - anteil); schluessel = probe.getClip().name;
        if (sprint) { sollA.push(sprint); sollW.push(anteil); }
      } else if (art === 'gang' || oben) {
        st.forEach((s, i) => { sollA.push(s.unter); sollW.push(gewicht(i)); });
        if (oben) { sollA.push(oben); sollW.push(1); schluessel = `gang+${oben.getClip().name}`; }
        else {
          // D1335: Im Lauf schwingen die Arme etwas in Richtung Sprint, beim Antritt deutlich mehr.
          const mehr = LEBENDIG && !k && gm.stufe === 1 ? FIGUR.nachschwung.arme.immer + FIGUR.nachschwung.arme.antritt * L.fein.antritt : 0, r = Math.min(1, gm.rennen + mehr);
          st.forEach((s, i) => { sollA.push(s.ober); sollW.push(mehr ? (i === 1 ? 1 - r : i === 2 ? r : 0) : gewicht(i)); }); schluessel = 'gang';
        }
      } else { sollA.push(ziel); sollW.push(1); schluessel = ziel.getClip().name; }
      // Nur in der Erholung Gewicht von der Aufnahme in die Bereitschaft
      // verlagern. In Vorlauf und Aktivphase bleibt der Hieb bei 100 %.
      if (schwer && kimodostand && zusatz) {
        const anteil = zusatz.last.auslauf(ausschwingen ?? 0);
        sollW[0] = 1-anteil;
        sollA.push(k?.fokus ? aktionen(k.haltung,false) ?? kimodostand.bereit : kimodostand.bereit); sollW.push(anteil);
      }
      if (schluessel !== L.schluessel || neu || obenNeu) {
        // D461, Wende: Der Clip beginnt um seinen Winkel zurückgedreht, die Hüfte springt gegenläufig (unten) — in der
        // Welt steht das Bild. Wurzel, Becken und Beine wechseln deshalb hart; nur der Oberkörper klingt aus.
        const dauer = holz ? axtblende(k!.vorlauf) : obenNeu ? FIGUR.landung.uebergang : uebergangsDauer(L.art, art, FIGUR.uebergang,
          zusatz && ziel === clips.rolle && k?.phase === 'rolle' ? FIGUR.kimodo.rolle.einstieg : undefined);
        if (KIMODO && art === 'rolle' && gruppe.current && hoeheAn && ziel === clips.rolle) {
          L.traegheit.rollbeginn(gruppe.current, hoeheAn);
          zusatz?.rolle.beginn(gruppe.current,k?.rolleBlick ?? laufblick,hoeheAn);
        }
        if (tritt && L.art === 'gang') zusatz?.schritt.ausGang();
        const ruheNachSchritt = zusatz?.schritt.aktiv && (art === 'stand' || art === 'hut');
        L.traegheit.wechsel(tritt ? FIGUR.kimodo.ausweichschritt.anschluss : ruheNachSchritt ? FIGUR.kimodo.ausweichschritt.aus : zusatz ? kimodoDauer(L.art,art,dauer,!!probe) : dauer, wendeWinkel !== 0 ? L.unterKnochen : undefined,
          KAMPFSCHRITTE && art === 'hieb' && L.art === 'gang' ? { knochen: L.unterKnochen, dauer: FIGUR.uebergang.laufHiebBeine }
            : LEBENDIG && !k && art === 'stand' && L.art === 'gang' ? { knochen: ARMKNOCHEN, dauer: FIGUR.nachschwung.arme.auspendeln } : undefined);
        if (KIMODO && !probe && L.schluessel.startsWith('Kim_Antritt'))
          L.traegheit.ausAntritt(art === 'luft' && luft?.current.absprung ? L.eingabe.tempo : undefined);
        if (KIMODO && L.schluessel === 'Kim_Lauf' && schluessel.startsWith('Kim_Auslauf')) L.traegheit.insAuslauf();
        for (const a of L.aktiv) if (!sollA.includes(a)) { a.stop(); L.aktiv.delete(a); }
        for (const a of sollA) {
          if (L.aktiv.has(a) && !(neu && a === ziel) && !(obenNeu && a === oben)) continue;
          a.reset().play(); L.aktiv.add(a);
          // Die Deckung stand schon (Stand ↔ Gehen mit gehobener Waffe): am Ende einsteigen, nicht neu heben.
          if (art === 'block' && L.art === 'block' && (a === oben || a === ziel)) a.time = a.getClip().duration * 0.999;
          // D461: Die Lande-Rolle steigt bei `rolleAb` ein — das Tiefgehen und der Abdruck davor entfallen.
          if (landRolle > 0 && a === ziel) a.time = landRolle;
        }
        // Kette: Dieser Hieb folgt unmittelbar auf einen Hieb — er steigt an der Kettenmarke ein (`figur/kette.ts`).
        if (art === 'hieb') { if (neu) L.ausKette = L.art === 'hieb'; } else L.ausKette = false;
        L.schluessel = schluessel; L.art = art;
      }
      // D461: Die Regel setzt das Tempo ohne Anlauf — von Laufschritt auf Rennen springt die Mischung in einem Bild von
      // einem Clip auf den anderen. Ohne Übergang wäre das ein harter Posenwechsel; so klingt der Versatz ab wie Stand → Gang.
      const gangLage = gm.stufe + gm.rennen;
      if ((art === 'gang' || oben) && Math.abs(gangLage - L.gangLage) > FIGUR.gang.wechselAb) L.traegheit.wechsel(FIGUR.uebergang.gang);
      L.gangLage = gangLage;
      // Der Start-Effekt (G-137) spielt Idle an — und er kann **nach** dem ersten Bild laufen. Dann liefe Idle neben allem
      // mit vollem Gewicht mit, und der Mixer mittelte jede Pose zur Hälfte mit dem Stand (gemessen 23.11.2026: Becken im
      // Ausfall 0,71 statt 0,52 m). Was nicht im Soll steht, läuft nicht.
      if (clips.idle.isScheduled() && !L.aktiv.has(clips.idle)) clips.idle.stop();
      // `isScheduled`: Im Dev-Server hängt React die Figur einmal ab und wieder an (G-137) — der Aufräumer stoppt alle Clips.
      for (let i = 0; i < sollA.length; i++) { const a = sollA[i]; if (!a.isScheduled()) a.play(); a.enabled = true; a.weight = sollW[i]; }
      if (oben && art === 'block') oben.timeScale = 2;
      // Gang: Die Phase folgt der Strecke (kein Gleiten), beide Clips stehen an derselben Stelle des Schritts.
      L.eingabe.weite = probe ? kimodo!.weite : art === 'gang' || oben ? gm.weite : 1;
      const mm = L.messung;
      mm.rate = gm.rate; mm.weite = gm.weite; mm.gleiten = gm.gleiten; mm.stufe = gm.stufe; mm.anteil = gm.rennen;
      // Abspielrate gegen den Clip, der gerade am meisten trägt (1 = wie gebaut).
      mm.clipRate = gm.rate * st[gm.rennen >= 0.5 ? Math.min(gm.stufe + 1, st.length - 1) : gm.stufe].dauer;
      for (const s of st) {
        s.unter.timeScale = s.ober.timeScale = 0;
        s.unter.time = s.ober.time = ((L.zyklus + L.phase + s.versatz) % s.zyklen) * s.dauer;
      }
      if (art === 'hieb' && k && hScheitel >= 0 && (k.phase === 'vorlauf' || k.phase === 'aktiv' || k.phase === 'erholung')) {
        const m = L.marke, marke = CLIPMARKEN.get(ziel.getClip().name);
        m.scheitel = hScheitel; m.durchzug = hDurchzug; m.dauer = ziel.getClip().duration;
        m.einstieg = marke?.einstieg; m.kettenpose = marke?.kettenpose; m.kontakt = marke?.kontakt;
        ziel.timeScale = 0;
        ziel.time = hiebClipzeit(k.phase, k.zeit, k, m, L.ausKette, KOMBO_AB);
      }
      clips.aktiv = ziel;
      if (probe) {
        probe.timeScale = 0; probe.time = Math.min(kimodo!.zeit, probe.getClip().duration - 1e-7);
        if (sprint) { sprint.timeScale = 0; sprint.time = probe.time; }
      }
      if (kimodostand && (schwer || ziel === kimodostand.bereit || ziel === kimodostand.aktion)) {
        const stand = schwer ? kimodostand.bereit : ziel;
        stand.timeScale = 0; stand.time = kimodostand.zeit;
      }
      if (tritt && k) { ziel.timeScale = 0; ziel.time = k.zeit; }
      if (art === 'bremsen') { ziel.timeScale = 0; ziel.time = bremsZeit; }
      mixer.update(dtK);
      const t0 = performance.now();
      L.traegheit.nachMixer(dtK);
      zusatz?.anatomie.fuehrung.lies(!!tritt || art==='rolle',art==='gang',!!tritt);
      zusatz?.rolle.aus(dtK,art === 'rolle' && ziel === clips.rolle,art === 'gang' || art === 'stand');
      L.messung.ms += performance.now() - t0;
    }

    // Sitzpose ueber die Knochen, nach dem Mixer: Oberschenkel nach vorn und
    // etwas nach aussen (der Reiter sitzt rittlings), Knie zurueck, Fuss gestreckt.
    // Kein eigener Clip — das Paket hat keinen, und drei Winkel reichen.
    sitz.current += ((reittier ? 1 : 0) - sitz.current) * Math.min(1, dt / 0.3);
    if (sitz.current > 0.001) {
      // Halbe Rumpfbreite des Tiers: aus dem Modell, sonst aus der Silhouette.
      let breite = mitModell ? sitzHoehe.current?.breite : undefined;
      if (breite === undefined && reittier) {
        reittier.geometrie.computeBoundingBox();
        const bb = reittier.geometrie.boundingBox!;
        breite = (bb.max.x - bb.min.x) / 2;
      }
      sitzpose(beine, scene, sitz.current, breite ?? 0.2);
    }
    // D214: Füsse auf den Boden, nach Clip und Sitzpose. `?fuesse=0` zum Vergleich.
    const bodenkontakt = FUESSE_AN && fusskontaktErlaubt && !(KIMODO && art === 'rolle') && hoeheAn && !reittier && sitz.current < .01 && !luft?.current.inLuft
      && (holz || !k || k.phase === 'bereit');
    const duckung = SCHLEICHEN_AN && !k && !reittier ? schritt.current.ducken ?? 0 : 0;
    if (bodenkontakt && !probe) sohle?.liesSchritt(UNTERGRUND_AN ? dt : undefined);
    if (fein) {
      // D457: Körper über den Clips — Drehkette, Neigen, Blick, Atem, Trefferantwort, Füsse (`figur/laufzeit.ts`).
      const L = lz!, t0 = performance.now();
      if (reittier) {
        // Im Sattel: keine Lage, keine Beckensenkung vom letzten Hang — die Sitzpose stellt die Beine.
        if (reiter.current) { reiter.current.rotation.set(0, 0, 0); reiter.current.position.x = 0; reiter.current.position.z = 0; }
        scene.position.y = 0;
      } else {
        const e = L.eingabe;
        if (KIMODO) {
          e.aufnahmeblick = !!tritt || !!probe || art === 'luft' || art === 'rolle' || art === 'gang';
          e.schulterrolle = art === 'rolle' && ziel === clips.rolle;
          e.kimodo = probe ? kimodo : undefined;
          e.waffenarm = !!handwaffe;
          e.knoechelhoehe = probe ? sohle?.knoechelhoehe : undefined;
        }
        if (!rollrest) e.gier = probe ? kimodo!.blick : k?.phase === 'rolle' && k.rolleBlick !== null ? k.rolleBlick : laufblick;
        if (tritt && k) e.gier = tritt.blick + schrittgier(tritt.sektor,k.zeit);
        e.hang = (k ? KAMPFSCHRITTE : AUFNAHMEN) && !reittier && art !== 'rolle' && art !== 'fall' && art !== 'treffer';
        e.schrittHuefte = beinweg?.huefte; e.schrittQuer = beinweg?.rest;
        e.sanfteBahn = !k && !!schritt.current.sprintbahn && (art === 'gang' || art === 'bremsen');
        e.huefteAufBahn = !k && !reittier && (art === 'gang' || art === 'bremsen') && Math.abs(schritt.current.laufwinkel) > .001;
        if (SCHLEICHEN_AN) {
          const zusatz = e.zusatz ??= neuerZusatz();
          e.tiefer = duckung * BEWEGUNG.schleichen.beckenTiefer;
          zusatz.rumpfNick = -duckung * BEWEGUNG.schleichen.vorGrad * Math.PI / 180;
          // Der Kopf gleicht ein Viertel bereits selbst aus (Koerperfein.knochen).
          zusatz.kopfNick = .75 * zusatz.rumpfNick;
        }
        e.tempo = tempo; e.lebendig = LEBENDIG && !k && art !== 'treffer' && art !== 'fall' && art !== 'rolle';
        e.armeFrei = (!e.armweite || (!k && (!handwaffe || handwaffe === 'klinge') && !geraet.current && !schritt.current.haende.tat)) && !reittier && !schritt.current.haende.traegt && (art === 'stand' || art === 'gang' || art === 'bremsen');
        // Im Schlag, in der Rolle und im Fall zeigt die Figur genau dorthin, wohin die Regel zeigt.
        e.straff = !k ? 0 : tritt || art === 'hieb' || art === 'rolle' || art === 'fall' ? 1 : 0.5;
        e.fokus = tritt ? null : k?.fokus ?? null;
        e.steht = art === 'stand' || art === 'hut';
        // (D458: in der Landung steht sie nicht ruhig — kein Atemhub über dem Federn.)
        e.hoeheAn = FUESSE_AN ? hoeheAn : undefined;
        // D951: Im Fall stehen keine Füsse mehr, der ganze Leib liegt auf (`figur/niederlage.ts`).
        e.fuesse = !tritt && fusskontaktErlaubt && sitz.current < 0.01 && art !== 'fall';
        // Standfüsse halten nicht, wo die Füsse das Tempo nicht abdecken (Rennen ohne Sprintclip): Halten und Loslassen
        // im Wechsel wäre ein Stottern, schlimmer als das Gleiten.
        e.halten = art !== 'rolle' && art !== 'fall' && art !== 'treffer' && art !== 'luft' && Math.abs(L.messung.gleiten) < 0.05;
        // D461: Im freien Stand hält die Hüfte ihre Richtung (Blick − Standrichtung geht in Rumpf und Kopf); beginnt in
        // diesem Bild ein Wendeclip, springt sie um seinen Winkel.
        e.standAbstand = standFrei && L.wende.frei ? L.wende.ziel - L.wende.richtung : undefined;
        if (wendeWinkel !== 0) { L.fein.dreheHuefte(wendeWinkel); L.messung.wenden = L.wende.nr; }
        if (neuGetroffen && k?.trefferVon && gruppe.current) {
          const p = gruppe.current.getWorldPosition(_feinV);
          const [wx, wz] = wegVomAngreifer(p.x - k.trefferVon.x, p.z - k.trefferVon.z, gruppe.current.rotation.y);
          L.fein.stoss(wx, wz, k.trefferVon.schaden);
        }
        const dtK = Math.min(dt, 0.1) * ZEITLUPE;
        const lage = L.fein.schritt(dtK, e);
        if (gruppe.current) gruppe.current.rotation.y = lage.huefte;
        if (reiter.current) {
          reiter.current.rotation.set(lage.nicken, 0, lage.rollen);
          // D461: Im freien Stand bleibt die Mitte des Stands in der Welt liegen (die Wendeclips drehen um sie, die
          // Gruppe um ihren Ursprung); beim Losgehen klingt der Versatz ab.
          const [vx, vz] = standVersatz(L.wende, lage.huefte, L.mitte, dtK, FIGUR.wenden.versatzHalbwert);
          reiter.current.position.x = vx; reiter.current.position.z = vz;
        }
        // D1845 · Gezogene Klinge im freien Gang. Kampfstand und Hiebe behalten ihre Aufnahme.
        if (!zusatz && e.armeFrei && handwaffe === 'klinge') klingenarm = L.klingenarm; // Mit `?kimodo=1` führt dessen Anatomie den Arm.
        klingenarm?.vorPose();
        L.fein.knochen(dtK, e);
        klingenarm?.vorGriff();
        if (e.kimodo?.cmu && e.kimodo.sprintAnteil) zusatz?.anatomie.fuehrung.lies(false,true);
      }
      const m = L.messung;
      m.ms += performance.now() - t0; m.bilder++;
      if (m.bilder >= 120) { m.msMittel = m.ms / m.bilder; m.ms = 0; m.bilder = 0; }
    } else if (fusskontaktErlaubt && hoeheAn && FUESSE_AN) {
      setzeFuesse(beine, scene, hoeheAn, fuss.current, dt, (held || duckung > 0) && sitz.current < 0.01,
        duckung * BEWEGUNG.schleichen.beckenTiefer);
    }
    if (!probe && bodenkontakt && hoeheAn) sohle?.setze(hoeheAn, dt, (holz && !schreitet(ziel.getClip().name) && ziel.time >= axtblende(k!.vorlauf)) || art === 'bremsen' || (standFrei && art === 'stand'), art === 'gang' && !probe && schritt.current.kurve, (k ? KAMPFSCHRITTE : AUFNAHMEN) ? FIGUR.fuss.hang.becken : 0,
      // Der Versatz aus dem Stand läuft im Axthieb in der Eingangsblende aus, danach steht der Fuß wie in der Aufnahme.
      holz ? axtblende(k!.vorlauf) / 5 : undefined, holz ? standfuesse(ziel.getClip().name, ziel.time) : undefined);
    else sohle?.loeseStand();
    if (wechsel && schuh) {
      if (spuren?.tropfen?.netz.visible) spuren.tropfen.schritt(dt);
      const ende = UNTERGRUND_AN && (art === 'stand' || art === 'hut' || art === 'landung');
      if (luft?.current.inLuft) wechsel.abgehoben();
      else if (UNTERGRUND_AN && art === 'rolle' && hoeheAn && FUESSE_AN && fusskontaktErlaubt && !reittier) {
        sohle?.tritte(wechsel, schuh, laufblick, hoeheAn, false, undefined, 'rolle', 0, dt);
      } else if (bodenkontakt && hoeheAn && (ende || art === 'gang' || art === 'bremsen' || art === 'landung' || art === 'wende')) {
        const kurs = art === 'wende' ? laufblick : schritt.current.bahn ?? laufblick;
        const falltempo = UNTERGRUND_AN && landNeu && landung ? Math.sqrt(2 * SCHWERKRAFT * landung.current.fallhoehe) : 0;
        sohle?.tritte(wechsel, schuh, kurs, hoeheAn, art === 'gang', fein ? lz.zyklus + lz.phase : undefined,
          ende ? 'auslauf' : undefined, falltempo);
      } else wechsel.loese();
    }
    if (zusatz && art === 'rolle' && ziel === clips.rolle && sohle && gruppe.current && fein) {
      zusatz.rolle.ein(gruppe.current,ziel.time);
      rollantritt(scene, sohle, ziel.time, VIDEOCLIPS);
    }
    // D1335: freie Hände geben im Gelenk nach (rechts nur ohne Waffe, links nie mit Eimer oder im Kampf).
    if (waffen.haende.length) {
      const frei = !k && !reittier && !handwaffe && !geraet.current && (art === 'gang' || art === 'bremsen' || art === 'stand') ? 1 : 0;
      waffen.haende.forEach((h, i) => {
        const links = KIMODO && i === 0 && freiBewaffnet && art === 'gang';
        const anteil = i === 0 && schritt.current.haende.traegt ? 0 : links || frei ? 1 : 0;
        h.schritt(Math.min(dt, 0.1) * ZEITLUPE, anteil * (KIMODO ? FIGUR.kimodo.lauf.haltung.hand : 1), KIMODO);
      });
    }
    if (zusatz && fein) {
      const dtK = Math.min(dt,.1)*ZEITLUPE, blick = gruppe.current?.rotation.y ?? laufblick;
      const frei = !reittier && fusskontaktErlaubt && (!k || k.phase==='bereit')
        && (art==='gang' || art==='stand' || art==='luft' || art==='wende' || art==='hut');
      zusatz.sprung.schritt(dtK,luft?.current,tempo,blick,frei,hoeheAn);
      if (art==='luft') zusatz.anatomie.fuehrung.lies(true,false);
      if (tritt && k) zusatz.schritt.pose(dtK,tritt.sektor,k.zeit,blick,hoeheAn,handwaffe,gruppe.current ?? undefined,tritt.blick);
      else zusatz.schritt.aus(dtK,art==='rolle',art==='hieb',art==='stand'||art==='hut',
        gruppe.current ?? undefined,hoeheAn,art==='block' && k?.phase==='block' ? 0 : art==='hieb' ? k?.vorlauf : undefined);
      if(k && art==='hieb' && (k.phase==='vorlauf'||k.phase==='aktiv'))
        zusatz.schritt.vorgriff(ziel.getClip(),k.phase==='vorlauf'?k.zeit:k.vorlauf+k.zeit,k,lz!.marke);
      const tragen = (frei && (!k || freiBewaffnet)) || ausschwingen!==undefined;
      zusatz.last.schritt(dtK,tragen ? handwaffe : undefined,handwaffe && waffen[handwaffe],
        zusatz.sprung.flugrichtung ?? blick,art==='gang',hoeheAn,ausschwingen,kimodo?.sprintAnteil,!!k?.fokus,tempo,ziel.getClip().name);
    }
    // Auch die letzte Korrektur der Stiefel gehört zur fertigen Pose des Bildes.
    if (fein) lz!.traegheit.ende(kimodo?.angepassterSprint && kimodo.verzoegert && kimodo.cmu);
    // D924: Zuletzt der Arm mit dem Eimer, damit keine Blende von der Haltung ausgeht.
    trage?.schritt(dt, schritt.current.haende.traegt);
    const einhaendig = !!zusatz && !!fein && (!!tritt || art === 'rolle' || art === 'luft'
      || freiBewaffnet && (art === 'gang' || art === 'bremsen' || art === 'wende'));
    let stielgriff = gleiteAxt(einhaendig,holz,holz ? schlagebene(ziel.getClip().name,ziel.time) : undefined);
    klingenarm?.nachGriff();
    const ausweichen = KIMODO && held && art === 'rolle' && ziel === clips.rolle;
    if (zusatz && fein) {
      if (ausweichen && rollgruppe && hoeheAn)
        rollhang(rollgruppe, hoeheAn, scene.getObjectByName('pelvis')!, Math.min(dt,.1)*ZEITLUPE);
      // Den Sohlenrest vor dem Speichern der Lage berücksichtigen.
      // Beim Anschluss übernimmt die Stützbindung beider Füße.
      if(!ausweichen && zusatz.schritt.rollrestAktiv && rollgruppe && sohle && hoeheAn)
        rollauslauf(rollgruppe, Math.min(dt,.1)*ZEITLUPE, sohle, hoeheAn, zusatz.schritt.rollanschluss);
      zusatz.wechsel.schritt(Math.min(dt,.1)*ZEITLUPE,art,handwaffe,k?.phase==='aktiv',schritt.current.bremst,!!zusatz.sprung.landeballen,holz && axtblende(k!.vorlauf),
        handwaffe && waffen[handwaffe],zusatz.schritt.fuehrt,sohle?.halte);
      zusatz.schritt.gelenke(Math.min(dt,.1)*ZEITLUPE,handwaffe && waffen[handwaffe],handwaffe,holz && axtblende(k!.vorlauf));
      zusatz.sprung.ausgleich();
      if (!reittier) {
        // Im Sprung fällt der Laufwinkel auf null. Die Flugpose bewahrt
        // die Richtung des Absprungs, die Bahn folgt dem wirklichen Weg.
        const frei = !tritt && (!k || k.phase==='bereit');
        const koerper = zusatz.sprung.flugrichtung ?? gruppe.current?.rotation.y ?? laufblick;
        stielgriff = zusatz.anatomie.fuehrung.schritt(griffe.current.find(g=>g.waffe.visible),handwaffe,
          frei && freiBewaffnet && (art==='gang'||art==='stand'||art==='wende'),koerper,zusatz.last.armschwung,
          stielgriff,
          Math.min(dt,.1)*ZEITLUPE,!tritt && (art==='gang'||art==='stand'||art==='hut'),art==='hieb',k?.vorlauf ?? FIGUR.kimodo.bereit.wechsel,k?.phase==='aktiv',holz);
        zusatz.anatomie.schritt(handwaffe,stielgriff,hoeheAn,tempo,Math.min(dt,.1)*ZEITLUPE,art,tritt?.blick ?? (frei ? koerper : laufblick),
          waffenpose?.fokus ?? null,!!tritt,!!probe && art!=='stand',!!handwaffe,ausweichen ? ziel.time : undefined,
          frei && tempo>0 ? schritt.current.bahn : undefined);
        if (tritt || ausweichen) zusatz.schritt.armeUebernehmen();
        zusatz.wechsel.merke(handwaffe && waffen[handwaffe]);
      }
    }
    geraet.current?.schritt(Math.min(dt, 0.1) * ZEITLUPE, _.camera, _.gl);

    if (reittier) {
      const hoehe = (mitModell ? sitzHoehe.current?.hoehe : null) ?? reittier.hoehe;
      if (reiter.current) {
        reiter.current.position.y = hoehe - sitzTiefe + Math.sin(phase * 0.5) * 0.06 * stark;
      }
      // Die Silhouette wippt als Ganzes; das Modell geht im Shader (D138).
      if (tier.current && !mitModell) {
        tier.current.position.y = Math.abs(Math.cos(phase)) * 0.05 * stark;
        tier.current.rotation.z = Math.sin(phase) * 0.045 * stark;
      }
    } else if (reiter.current) {
      reiter.current.position.y = 0;
      if (fein && liegende && hoeheAn && art === 'fall') legeAufBoden(liegende, reiter.current, hoeheAn);
    }
    const g = gruppe.current;
    // Der Landpfad hat die sichtbare Hüfte bereits gesetzt. Die Wasserpose dreht um das Weltlot,
    // oberhalb der Neigung der Figur. Der Bewegungsanker bleibt bei Auftrieb und Kollisionsregeln.
    if (g) g.rotation.y = richteSchwimmhaltung(wasserpose, wasser, Math.min(dt, 0.1) * ZEITLUPE, tempo, laufblick, g.rotation.y);
    if (!STOFFGANG && g?.parent) stoff.current?.schritt(dt, g.parent.position, g.rotation.y);
    lid.current?.schritt(dt);
    const wasserfigur = wasserGruppe.current;
    if (wasserfigur && wasserpose.gewicht > 0) {
      const hub = schwimmHub(wasserpose);
      wasserfigur.position.y = hub;
      if (schwimmclip) schwimmclip.anwenden(wasserpose);
      else {
        // Das alte Rig hat keinen Schwimmclip. Seine Ruhepose neigt sich um die Hüfte und treibt.
        const neigung = -1.02 * wasserpose.gewicht;
        const versatz = -HUEFTE * Math.sin(neigung);
        wasserfigur.rotation.x = neigung;
        wasserfigur.position.set(0, hub + HUEFTE * (1 - Math.cos(neigung)), versatz);
      }
    }
    const anteil = art === 'rolle' && waffen.ruecken.speer?.visible
      ? ziel.time / ziel.getClip().duration : 0;
    for (const l of waffen.lasten) l.loese();
    waffen.speertragepose?.stelle(ausweichen ? 0 : anteil);
    if (!ausweichen && rollgruppe && hoeheAn && anteil > 0) waffen.speertragepose?.stuetze(rollgruppe, hoeheAn, anteil);
    else if (!ausweichen && KIMODO && held && rollgruppe && sohle && hoeheAn && !zusatz?.schritt.rollrestAktiv)
      rollauslauf(rollgruppe, Math.min(dt,.1)*ZEITLUPE, sohle, hoeheAn);
    waffen.rollenlast?.(ausweichen ? ziel.time : 0);
    waffen.gurt?.(ausweichen ? ziel.time : 0, !ausweichen && anteil > 0);
    // D1338: im freien Lauf mit dem Tempo ein- und ausblenden, im Stand fest am Gurt.
    for (const l of waffen.lasten) l.schritt(Math.min(dt, 0.1) * ZEITLUPE,
      KIMODO ? (probe ? Math.min(1, tempo / GEHEN) : 0) : art === 'rolle' ? 0 : 1);
    if (KIMODO && scheide.current && waffen.ruecken.klinge) {
      const leder = scheide.current, halter = waffen.ruecken.klinge;
      // D1543: Die leere Scheide gehört zur Klinge und verschwindet mit ihr, sobald Axt oder Speer gewählt ist.
      leder.visible = ausgeruestet.current === 'klinge' && !reittier && !waffenStufen?.fehlt?.includes('klinge');
      leder.position.copy(halter.position);
      leder.quaternion.copy(halter.quaternion);
      leder.scale.copy(halter.scale);
    }
    if (GELENKE_AN && held) stelleGelenke(scene, _.camera.position);
    if (STOFFGANG && g?.parent) {
      const nass = !naesse ? 0 : getragen ? naesse.wasserKg(getragen)/(getragen.wasserKg || 1) : naesse.grundKg/WETTERWERTE.stoff.grundKg;
      stoff.current?.schritt(dt, g.parent.position, g.rotation.y, WETTER.aktuell, nass);
    }
  });

  return (
    <group ref={gruppe}>
      {reittier && (
        <group ref={tier}>
          {mitModell
            ? <Suspense fallback={<mesh geometry={reittier.geometrie} material={material} castShadow receiveShadow />}>
                <ReittierModell kreatur={reittier.kreatur} mutation={reittier.mutation} rand={rand}
                                schritt={schritt} sitzHoehe={sitzHoehe} />
              </Suspense>
            : <mesh geometry={reittier.geometrie} material={material} castShadow receiveShadow />}
        </group>
      )}
      <group ref={rollansicht}>
        <group ref={reiter}>
          <group ref={wasserGruppe}>
            <primitive object={scene} />
          </group>
        </group>
      </group>
    </group>
  );
}
useGLTF.preload('/figuren/wanderin.glb');

/** Näher als das kommt die Kamera nicht — darunter steckt sie in der Figur. */
const KAMERA_MIN = 1.3;
/** Abstand, den die Kamera vor einem Hindernis hält. */
const SICHT_PUFFER = 0.35;
const STOSS_GESETZT = { staerke: 0.035, abklingen: 0.12, richtung: null, anteil: 0 };
const STOSS_ERLITTEN = { staerke: 0.09, abklingen: 0.12, richtung: null, anteil: 0 };

/**
 * Kamera bei Zielaufschaltung (D167): über die rechte Schulter statt genau dahinter.
 *
 * Die Aufschaltung dreht `gier` aufs Ziel — die Kamera hinter der Figur schaut dann genau durch
 * die Figur hindurch aufs Ziel, und im Bild (D166) stand der Gegner hinter dem eigenen Rücken.
 * Seitlich versetzt und mit dem Blickpunkt ein Stück Richtung Ziel sind beide zu sehen, und der
 * Bodenfächer des Gegners liegt frei. Eingeblendet über 0,35 s, damit L kein Schnitt ist.
 */
const SCHULTER = { hoch: 0.25, zumZiel: 0.4, blende: 0.35 };
/** D796: `?kampfkamera=nah` — nähere Kamera im Zweikampf; Vorgabe bleibt die weite, bis Flo den Vergleich gesehen hat. */
const KAMPFKAMERA_NAH = typeof location !== 'undefined' && new URLSearchParams(location.search).get('kampfkamera') === 'nah';

/** D788: Das übrige Bild nach dem Anhalten dauert 1 ms statt Stunden (`spieler/pausenuhr.ts`). */
function Pausenuhr() {
  const store = useStore();
  useEffect(() => addEffect(t => { stelleUhrBeimAnhalten(store.getState(), t); }), [store]);
  return null;
}

function Kamera({ ziel, gier, neigung, feld, kollision, kampf, kameradach }: {
  kameradach?: Kameradach;
  /** Kampfzustand; `fokus` ist das aufgeschaltete Ziel (D167). */
  kampf?: React.RefObject<KampfFigur | null>;
  ziel: React.RefObject<THREE.Object3D | null>;
  gier: React.RefObject<number>;
  neigung: React.RefObject<Blickneigung>;
  feld: HoehenFeld;
  kollision: Kollisionsfeld;
}) {
  const { camera } = useThree();
  const raum = useMemo(() => {
    if (!kameradach) return null;
    const boden = (x: number, z: number) => hoeheAufFlaeche(feld, x, z);
    return {
      fahrt: new Kamerafahrt(kollision, boden, kameradach),
      brust: new THREE.Vector3(), wunsch: new THREE.Vector3(), nullpunkt: new THREE.Vector3(),
      hang: { x: 0, z: 0, blickY: 0, gier: 0, neigung: 0, weit: 0, max: NEIGUNG_MAX, boden },
      nah: camera.near,
    };
  }, [kameradach, kollision, feld, camera]);
  // Abstände in echten Metern — der Spieler ist 1,8 m hoch und soll auch so wirken.
  /** D786: nur der Drehpunkt folgt weich; `gierVor`/`nachlauf` ziehen Blicksprünge nach. */
  const folge = useRef(new THREE.Vector3());
  const gierVor = useRef<number | null>(null);
  const nachlauf = useRef(0);
  const gesetzt = useRef(false);
  /** D781: um wie viel der Arm gerade gekürzt ist, und um wie viel der Hang die Kamera hebt (rad). */
  const kuerzung = useRef(0);
  const hebung = useRef(0);
  /** 0 = frei, 1 = über der Schulter aufs Ziel. */
  const schulter = useRef(0);
  const blickZiel = useRef(new THREE.Vector3());
  /** Kürzung der Schulterkamera nach Sichtprüfung (D192): zieht hart ein, fährt weich aus. */
  const schulterKuerzung = useRef(0);
  const seite = useRef(SCHULTER_NAH);
  /** D1325: über welche Schulter die Zielkamera schaut (Anteil des Versatzes), gewählt und gezeigt. */
  const schulterlage = useRef(neueSchulterlage()), schulterAnteil = useRef(1);
  /**
   * Ruck bei Treffern (D171), seit D427 nach Wucht: Stärke, Abklingen und Richtung je Treffer aus
   * `kampf/gewicht.ts` (über `KampfFigur.stoss`), skaliert mit der Einstellung `kamerawackeln`.
   */
  const ruck = useRef({ getroffen: -1, gesetzt: -1, stoss: neuerStoss() });
  const versatz = useRef(new THREE.Vector3());
  /**
   * Nahkamera (D179): V schaltet durch drei Abstände (voll, 60 %, 40 %), das Mausrad stellt stufenlos
   * zwischen 35 % und 100 %. Im Kampf liest man so Waffe, Pose und Linie; beim Wandern bleibt es aus.
   */
  const zoom = useRef(1);
  const zweikampf = useRef(0);
  /** Bildwinkel ausserhalb des Zweikampfs, beim ersten Bild gemerkt. */
  const grundwinkel = useRef<number | null>(null);
  /**
   * Umschau (D185): C schaltet die Kamera um die Figur — hinten, von vorn, von der Seite. Nur der
   * Blick dreht; die Steuerung bleibt an der Figur. `?umschau=180` für die Bildprüfung (Grad).
   */
  const umschau = useRef(0);
  const umschauRoh = new URLSearchParams(location.search).get('umschau');
  const umschauZiel = useRef((Number(umschauRoh) || 0) * Math.PI / 180);
  /**
   * Gegneransicht (D186): vierte Stufe von C, nur im Kampf mit Ziel. Die Kamera steht 3,2 m vor dem
   * Gegner auf der Seite der Spielerin, leicht seitlich, und schaut ihm ins Gesicht — Waffe, Haltung
   * und Ausholen von vorn. `?umschau=gegner` für die Bildprüfung.
   */
  const gegnerSicht = useRef(umschauRoh === 'gegner');
  const gegnerKamera = useRef(new THREE.Vector3());
  const zoomZiel = useRef(Number(new URLSearchParams(location.search).get('zoom') ?? 1) || 1);
  useEffect(() => {
    const taste = (e: KeyboardEvent) => {
      if (e.repeat || e.target instanceof HTMLInputElement) return;
      // D415: Aktionen `umschau` (C) und `ansicht` (V) aus `spieler/eingabe.ts`.
      const aktionen = aktionenVon(e.code);
      if (aktionen.includes('zielen')) {
        // Auch ohne Gegner setzt die Zieltaste die Ansicht hinter die Figur zurück.
        gegnerSicht.current = false;
        umschauZiel.current = 0;
        neigung.current.rueckkehr = 'taste';
        return;
      }
      if (aktionen.includes('umschau')) {
        if (gegnerSicht.current) { gegnerSicht.current = false; umschauZiel.current = 0; return; }
        const stufen = [0, Math.PI, Math.PI / 2];
        const i = stufen.findIndex(x => Math.abs(x - umschauZiel.current) < 0.01);
        // Nach der Seite kommt der Gegner, wenn es einen gibt; sonst wieder hinten.
        if (i === 2 && kampf?.current?.fokus) { gegnerSicht.current = true; return; }
        umschauZiel.current = stufen[(i + 1) % stufen.length];
        return;
      }
      if (!aktionen.includes('ansicht')) return;
      zoomZiel.current = zoomZiel.current > 0.8 ? 0.6 : zoomZiel.current > 0.5 ? 0.4 : 1;
    };
    const rad = (e: WheelEvent) => {
      zoomZiel.current = Math.max(0.35, Math.min(1, zoomZiel.current * (e.deltaY > 0 ? 1.08 : 1 / 1.08)));
    };
    window.addEventListener('keydown', taste);
    window.addEventListener('wheel', rad, { passive: true });
    return () => { window.removeEventListener('keydown', taste); window.removeEventListener('wheel', rad); };
  }, []);
  const ausschlag = useRef<[number, number, number]>([0, 0, 0]);
  const wackle = useCallback(() => {
    const v = stossVersatz(ruck.current.stoss, ausschlag.current);
    if (v[0] === 0 && v[1] === 0 && v[2] === 0) return;
    // Kameraraum → Welt nach lookAt. Den Trefferstoß an festen Körpern begrenzen.
    versatz.current.set(v[0], v[1], -v[2]).applyQuaternion(camera.quaternion);
    if (!raum || raum.fahrt.stossFrei(raum.wunsch.copy(camera.position).add(versatz.current))) camera.position.add(versatz.current);
  }, [camera, raum]);
  useSpielbild((_, dt) => {
    const p = ziel.current?.position ?? raum?.nullpunkt ?? new THREE.Vector3();
    const fokus = kampf?.current?.fokus ?? null;
    const kf = kampf?.current ?? null, rk = ruck.current;
    if (kf) {
      // Eingesteckt ruckt es stärker als ausgeteilt — der eigene Treffer soll Gewicht haben, der
      // fremde soll wehtun. D427: Stärke nach Wucht bzw. Schaden (`kf.stossGesetzt`/`stossErlitten`,
      // `kampf/gewicht.ts`), der eigene in Schlagrichtung; ohne Angabe die festen Werte von D171.
      const faktor = Number(einstellungen().wert('kamerawackeln')) / 100;
      if (rk.getroffen >= 0 && kf.getroffen > rk.getroffen)
        stosse(rk.stoss, kf.stossErlitten ?? STOSS_ERLITTEN, faktor);
      if (rk.gesetzt >= 0 && kf.gesetzt > rk.gesetzt)
        stosse(rk.stoss, kf.stossGesetzt ?? STOSS_GESETZT, faktor);
      rk.getroffen = kf.getroffen; rk.gesetzt = kf.gesetzt;
    }
    klingeAb(rk.stoss, ZEITLUPE === 1 ? dt : Math.min(dt, 0.1) * ZEITLUPE);
    schulter.current += ((fokus ? 1 : 0) - schulter.current) * Math.min(1, dt / SCHULTER.blende);
    if (fokus) blickZiel.current.set(fokus.x, fokus.y, fokus.z);
    if (KAMPFSICHT_AN && !KAMERA_MESSLAUF) {
      // D941: ohne Aufschaltung zählt nur die Figur; der Gegner kommt mit der Schulterblende dazu.
      kampfsicht.kamera = camera; kampfsicht.bild++;
      kampfsicht.staerke += (((kf?.gegner ?? 0) > 0 ? 1 : 0) - kampfsicht.staerke) * Math.min(1, dt * KAMPFSICHT.zug);
      kampfsicht.figur.set(p.x, p.y + KAMPFSICHT.figur, p.z);
      kampfsicht.gegner.copy(kampfsicht.figur).lerp(blickZiel.current, schulter.current);
    }
    // Die Kamera kreist auf einer Kugel um den Blickpunkt auf Brusthöhe: `gier`
    // dreht herum, `neigung` hebt und senkt. Bei Neigung 0 steht sie waagerecht
    // hinter dem Spieler, bei NEIGUNG_MAX fast senkrecht darüber.
    umschau.current += (umschauZiel.current - umschau.current) * Math.min(1, dt * 4);
    kameraZustand.vorn = gegnerSicht.current || Math.abs(umschau.current) > 0.6;
    nachlauf.current = gierNachlauf(nachlauf.current, gier.current - (gierVor.current ?? gier.current), dt);
    gierVor.current = gier.current;
    const g = gier.current - nachlauf.current + SPIEGEL_GRAD * Math.PI / 180 + umschau.current;
    const blickY = p.y + GROESSE.kameraBlickHoehe;
    zoom.current += (zoomZiel.current - zoom.current) * Math.min(1, dt * 5);
    const nahSoll = KAMPFKAMERA_NAH ? zweikampfAnteil(fokus && Math.hypot(fokus.x - p.x, fokus.z - p.z), kf?.gegner ?? 0) : 0;
    zweikampf.current += (nahSoll - zweikampf.current) * Math.min(1, dt * ZWEIKAMPF.zug);
    const nah = zweikampf.current;
    if (KAMPFKAMERA_NAH && !KAMERA_MESSLAUF && !raum) {
      const pc = camera as THREE.PerspectiveCamera;
      grundwinkel.current ??= pc.fov;
      const winkel = nah < 0.001 ? grundwinkel.current : grundwinkel.current + (ZWEIKAMPF.winkel - grundwinkel.current) * nah;
      if (Math.abs(pc.fov - winkel) > 0.01) { pc.fov = winkel; pc.updateProjectionMatrix(); }
    }
    const weit = GROESSE.kameraAbstand * zoom.current * (1 - (1 - ZWEIKAMPF.arm) * nah);
    // D781: Steigt das Gelände hinter der Figur, schaut die Kamera von weiter oben, statt an sie heranzufahren.
    if (raum) {
      const h = raum.hang;
      h.x = p.x; h.z = p.z; h.blickY = blickY; h.gier = g; h.neigung = neigung.current.winkel; h.weit = weit;
    }
    const hangSoll = hangHebung(raum?.hang ?? {
      x: p.x, z: p.z, blickY, gier: g, neigung: neigung.current.winkel, weit, max: NEIGUNG_MAX,
      boden: (x, z) => hoeheAufFlaeche(feld, x, z),
    });
    hebung.current += (hangSoll - hebung.current) * Math.min(1, dt * (hangSoll > hebung.current ? 6 : 2.5));
    const n = Math.min(NEIGUNG_MAX, neigung.current.winkel + hebung.current);
    const rx = Math.sin(g) * Math.cos(n);
    const ry = Math.sin(n);
    const rz = Math.cos(g) * Math.cos(n);

    if (raum) {
      const { fahrt, brust, wunsch } = raum, pc = camera as THREE.PerspectiveCamera;
      grundwinkel.current ??= pc.fov;
      const normal = grundwinkel.current + (ZWEIKAMPF.winkel - grundwinkel.current) * nah;
      let winkel = normal;
      brust.set(p.x, blickY, p.z);
      if (!gesetzt.current) { folge.current.copy(brust); gesetzt.current = true; }
      folge.current.lerp(brust, Math.min(1, dt * KAMERA_NACHZUG));
      if (gegnerSicht.current && fokus) {
        // D186: bewusst nur der Gegner in der vierten Umschauansicht.
        const w = Math.atan2(p.x - fokus.x, p.z - fokus.z) + 0.45;
        wunsch.set(fokus.x + Math.sin(w) * 3.2, fokus.y + 0.35, fokus.z + Math.cos(w) * 3.2);
        camera.position.copy(fahrt.schritt(fokus, wunsch, dt, KAMERA_MIN));
        camera.lookAt(fokus.x, fokus.y - 0.1, fokus.z);
      } else {
        const m = schulter.current;
        wunsch.set(folge.current.x + rx * weit, folge.current.y + ry * weit, folge.current.z + rz * weit);
        const voll = brust.distanceTo(wunsch);
        const frei = KAMPFBILD ? SCHULTER_KLAR.frei : SCHULTER_FREI, breit = KAMPFBILD ? SCHULTER_KLAR.breit : SCHULTER_BREIT;
        const soll = fokus ? schulterSeite(Math.hypot(fokus.x - p.x, fokus.z - p.z), voll,
          frei + (ZWEIKAMPF.frei - frei) * nah, breit + (ZWEIKAMPF.breit - breit) * nah) : SCHULTER_NAH;
        seite.current += (soll - seite.current) * Math.min(1, dt * 4);
        wunsch.y += SCHULTER.hoch * m;
        camera.position.copy(fahrt.schritt(brust, wunsch, dt, KAMERA_MIN, fokus, Math.cos(g) * seite.current * m, -Math.sin(g) * seite.current * m));
        const blick = fokus ? fahrt.rahmeKampf(brust, p.y, p.y + GROESSE.spieler, fokus, normal, SCHULTER.zumZiel * m, pc.aspect) : brust;
        if (fokus) winkel = fahrt.bildwinkel;
        camera.lookAt(blick.x, blick.y, blick.z);
      }
      // D796: Zurück zum engeren Winkel mit demselben Zug wie bei der Zweikampfkamera.
      if (pc.fov > winkel + 0.01) winkel += (pc.fov - winkel) * (1 - Math.min(1, dt * ZWEIKAMPF.zug));
      const grenze = Math.min(raum.nah, nahgrenze(winkel, pc.aspect));
      if (pc.near !== grenze || pc.fov !== winkel) {
        pc.near = grenze; pc.fov = winkel; pc.updateProjectionMatrix();
      }
      wackle();
      setzeKameralaub(p.x, p.y + KAMPFSICHT.figur, p.z, camera, fokus);
      return;
    }

    /**
     * Die Kamera zieht ein, wenn zwischen ihr und der Figur etwas steht.
     *
     * ## Warum das dazugekommen ist
     *
     * Rückmeldung vom Gerät: „mitten zwischen Bäumen sehe ich auch nichts“. Der
     * Grund war nicht Nebel und nicht die Dunkelheit, sondern dass die Kamera
     * **gar keine Kollision hatte**: Sie stand stur `kameraAbstand` hinter der
     * Figur, und in einem Wald mit 72.153 Bäumen liegt dieser Punkt regelmäßig
     * in einem Stamm oder in einem Laubballen. Von innen sieht man bei
     * `side: FrontSide` durch die Rückseiten hindurch — also nichts als das, was
     * zufällig noch dahinter liegt. Dasselbe passierte am Fuß eines Hangs, wo die
     * Kamera im Gelände steckte.
     *
     * ## Wie geprüft wird
     *
     * Proben auf der Strecke, auf der die Kamera wirklich steht (D781: Blickpunkt → Lage mit nachgezogenem
     * Drehpunkt, nicht die Wunschlage davor), gegen **dasselbe** Kollisionsfeld, das auch die Figur benutzt (Stammradien
     * 0,55–0,65 m, plus Gebäude), und gegen die gezeichnete Geländefläche. Kein Raycast gegen die Szene: Der
     * wäre bei 155.000 Props je Bild unbezahlbar, und das Rasterfeld antwortet in konstanter Zeit.
     *
     * ## Warum Einziehen hart ist und Ausfahren weich
     *
     * Ein weiches Einziehen heißt, dass man einen Sekundenbruchteil lang durch den
     * Stamm schaut — genau der Fehler, der behoben werden soll. Umgekehrt wäre ein
     * hartes Ausfahren ein Sprung, sobald man an einem Baum vorbei ist. Also:
     * sofort näher, langsam wieder weiter.
     */
    const versperrt = kameraVersperrt(kollision, (x, z) => hoeheAufFlaeche(feld, x, z));
    // Erstes Bild hart setzen: sonst fliegt die Kamera aus dem Ursprung (y=0) zum
    // Startpunkt hoch — bei 170 m Geländehöhe eine sichtbare Sekunde durch den Berg.
    const drehpunkt = new THREE.Vector3(p.x, blickY, p.z);
    if (!gesetzt.current) { folge.current.copy(drehpunkt); gesetzt.current = true; }
    // D786: Das Folgen ist weich wie bisher, die Drehung (Versatz zum Drehpunkt) gilt sofort.
    folge.current.lerp(drehpunkt, Math.min(1, dt * KAMERA_NACHZUG));
    const q = { x: folge.current.x + rx * weit, y: folge.current.y + ry * weit, z: folge.current.z + rz * weit };
    const laenge = Math.hypot(q.x - p.x, q.y - blickY, q.z - p.z) || 1;
    const ux = (q.x - p.x) / laenge, uy = (q.y - blickY) / laenge, uz = (q.z - p.z) / laenge;
    const frei = Math.max(KAMERA_MIN, freieLaenge([p.x, blickY, p.z], [q.x, q.y, q.z], versperrt, SICHT_PUFFER));
    // D943: Mit freier Sicht hält nur das Gelände die Kamera sofort auf; vor Stämmen und Mauern zieht sie weich ein.
    const nurBoden = kampfsicht.staerke > 0.5 ? kameraVersperrt({ schiebeRaus: (x, z) => [x, z] }, (x, z) => hoeheAufFlaeche(feld, x, z)) : null;
    kuerzung.current = kuerzungSchritt(kuerzung.current, Math.max(0, laenge - frei), dt, undefined,
      nurBoden ? Math.max(0, laenge - Math.max(KAMERA_MIN, freieLaenge([p.x, blickY, p.z], [q.x, q.y, q.z], nurBoden, SICHT_PUFFER))) : undefined);
    const arm = laenge - Math.min(kuerzung.current, Math.max(0, laenge - KAMERA_MIN));
    if (KAMERA_MESSLAUF) {
      // Feste Kamera (Stufe 2): dieselbe Position und Brennweite wie die Blender-Szene, sonst
      // vergleicht man zwei Bilder von zwei Standpunkten.
      const k = KAMERA_MESSLAUF;
      camera.position.set(k[0], k[1], k[2]); camera.lookAt(k[3], k[4], k[5]);
      const pc = camera as THREE.PerspectiveCamera;
      if (FOV_MESSLAUF && pc.fov !== FOV_MESSLAUF) { pc.fov = FOV_MESSLAUF; pc.updateProjectionMatrix(); }
      return;
    }
    const gf = gegnerSicht.current ? kf?.fokus : null;
    if (gf) {
      // Vom Gegner zur Spielerin, 3,2 m weit, 25° zur Seite gedreht, auf Augenhöhe des Gegners.
      const dx = p.x - gf.x, dz = p.z - gf.z, d = Math.hypot(dx, dz) || 1;
      // D192: Steht dort ein Stamm oder verdeckt einer den Gegner, erst die andere Seite, dann näher.
      const w0 = Math.atan2(dx / d, dz / d);
      const lagen: [number, number][] = [[0.45, 3.2], [-0.45, 3.2], [0.45, 2.4], [-0.45, 2.4], [0.45, 1.6]];
      const gp = [gf.x, gf.y, gf.z] as const;
      const [w, ab] = lagen.find(([dw, ab]) => {
        const k = [gf.x + Math.sin(w0 + dw) * ab, gf.y + 0.35, gf.z + Math.cos(w0 + dw) * ab] as const;
        return !versperrt(k[0], k[1], k[2]) && sichtFrei(k, gp, versperrt, ZIEL_RAND);
      }) ?? lagen[0];
      const soll = new THREE.Vector3(gf.x + Math.sin(w0 + w) * ab, gf.y + 0.35, gf.z + Math.cos(w0 + w) * ab);
      gegnerKamera.current.lerp(soll, gegnerKamera.current.lengthSq() === 0 ? 1 : Math.min(1, dt * 5));
      camera.position.copy(gegnerKamera.current);
      camera.lookAt(gf.x, gf.y - 0.1, gf.z);
      wackle();
      return;
    }
    gegnerKamera.current.set(0, 0, 0);
    camera.position.set(p.x + ux * arm, blickY + uy * arm, p.z + uz * arm);
    const m = schulter.current;
    if (m < 0.001) { schulterKuerzung.current = 0; schulterlage.current = neueSchulterlage(); schulterAnteil.current = 1; camera.lookAt(p.x, blickY, p.z); wackle(); return; }
    // D1325: Ab hier zählt die Linie zur versetzten Kamera, und die prüft `armBei`. Der oben gekürzte Arm gilt der Linie
    // genau hinter der Figur: Mit ihm riss jeder Stamm dort die Kamera heran, an dem die Schulter vorbeisieht.
    const voll = nurBoden ? arm : Math.max(KAMERA_MIN, laenge);
    // Rechts der Blickrichtung (−sin g, −cos g) ist (cos g, −sin g) — dieselbe Achse wie `seit`.
    // D790: Bei nahem Ziel weiter hinaus, sonst steht es hinter dem eigenen Rücken; weich, auch beim Zielwechsel.
    const seitab = KAMPFBILD ? SCHULTER_KLAR : { frei: SCHULTER_FREI, breit: SCHULTER_BREIT };
    const soll = fokus ? schulterSeite(Math.hypot(fokus.x - p.x, fokus.z - p.z), voll,
      seitab.frei + (ZWEIKAMPF.frei - seitab.frei) * nah, seitab.breit + (ZWEIKAMPF.breit - seitab.breit) * nah) : SCHULTER_NAH;
    seite.current += (soll - seite.current) * Math.min(1, dt * 4);
    // D1325: Verdeckt ein Stamm neben der Schulter das Ziel, wechselt sie zur anderen Seite, statt dahinter stehen zu
    // bleiben. Mit freier Sicht (`?kampfsicht=1`) löst der Stamm sich auf, dort zählt nur das Gelände.
    const lageBei = (r: number, a: number) => [p.x + ux * r + Math.cos(g) * seite.current * m * a, blickY + uy * r + SCHULTER.hoch * m, p.z + uz * r - Math.sin(g) * seite.current * m * a] as const;
    const armBei = (v: typeof versperrt, a: number, mitZiel = true) => armMitSicht({
      blick: [p.x, blickY, p.z], richtung: [ux, uy, uz], versatz: [Math.cos(g) * seite.current * m * a, SCHULTER.hoch * m, -Math.sin(g) * seite.current * m * a],
      ziel: fokus && mitZiel ? [fokus.x, fokus.y, fokus.z] : null, min: KAMERA_MIN, max: voll, versperrt: v,
    });
    if (fokus) {
      const zp = [fokus.x, fokus.y, fokus.z] as const, v = nurBoden ?? versperrt;
      schulterSchritt(schulterlage.current, a => { const r = armBei(v, a); return r >= voll * SCHULTERWAHL.arm && klareSicht(lageBei(r, a), zp, v); }, dt);
    }
    const anteil = schulterAnteil.current = schulterZug(schulterAnteil.current, schulterlage.current.anteil, dt);
    const sx = Math.cos(g) * seite.current * m * anteil, sz = -Math.sin(g) * seite.current * m * anteil;
    // D192: Mit Versatz und mit Ziel neu prüfen — der Versatz kann die Kamera in einen Stamm schieben,
    // und ein Stamm zwischen Kamera und Ziel verdeckt den Gegner, den man lesen soll. Hart zieht nur ein, was der
    // Figur im Weg steht (D1325); für die Sicht aufs Ziel rückt die Kamera weich näher, sonst sprang sie um bis zu 4,7 m.
    schulterKuerzung.current = kuerzungSchritt(schulterKuerzung.current, Math.max(0, voll - armBei(versperrt, anteil)), dt, undefined,
      Math.max(0, voll - armBei(nurBoden ?? versperrt, anteil, !!nurBoden)));
    const ra = voll - Math.min(schulterKuerzung.current, Math.max(0, voll - KAMERA_MIN));
    camera.position.set(p.x + ux * ra, blickY + uy * ra, p.z + uz * ra);
    camera.position.x += sx; camera.position.z += sz; camera.position.y += SCHULTER.hoch * m;
    const f = blickZiel.current, a = SCHULTER.zumZiel * m, mit = 0.5 + (ZWEIKAMPF.rahmen - 0.5) * nah;
    const lx = p.x + sx * mit + (f.x - p.x) * a, ly = blickY + (f.y - blickY) * a, lz = p.z + sz * mit + (f.z - p.z) * a, k = camera.position;
    // D944: In der nahen Kampfkamera bleiben die Füsse im Bild, auch wenn der Gegner höher steht.
    const tief = nah < 0.001 ? ly : ly + nah * (blickMitFuessen(k.y, ly, Math.hypot(lx - k.x, lz - k.z), p.y, Math.hypot(p.x - k.x, p.z - k.z), (camera as THREE.PerspectiveCamera).fov) - ly);
    camera.lookAt(lx, tief, lz);
    wackle();
  });
  return null;
}

/** D350: Ringtiefe ab Regionskante, bis zu der das DGM1-Fernrelief mit ~31 m Linienabstand bleibt. */
const FERN_FEIN_BIS_M = 1000;

/**
 * `?kamera=x,y,z,tx,ty,tz` stellt die Kamera fest (Weltmeter, y absolut) und `?fov=42.6`
 * setzt das senkrechte Sichtfeld — Messparameter fuer den Vergleich Spielbild gegen
 * Blender-Render (ADR-0006, Stufe 2). Die Figur steht weiter am `?absetzen=`-Punkt;
 * die Kamera schaut nur nicht mehr auf sie.
 */
const KAMERA_MESSLAUF: number[] | null = (() => {
  if (typeof location === 'undefined') return null;
  const roh = ORTSPARAMETER.get('kamera');
  if (!roh) return null;
  const n = roh.split(',').map(Number);
  return n.length === 6 && n.every(Number.isFinite) ? n : null;
})();
const FOV_MESSLAUF: number | null = (() => {
  if (typeof location === 'undefined') return null;
  const roh = Number(ORTSPARAMETER.get('fov'));
  return Number.isFinite(roh) && roh > 5 && roh < 150 ? roh : null;
})();

// Alle Prop-Modelle vorladen — sonst poppen sie im ersten Bild nach.
for (const [art, varianten] of Object.entries(VARIANTEN))
  if (art !== 'busch') for (const v of varianten) useGLTF.preload(propPfad(v.datei), undefined, undefined, mitFreigabe);
// Die Nahstufe verwendet das Blender-Register. Ohne Vorbereitung begann ihr
// Laden und Dekodieren am ersten LOD-Wechsel während der Hofroute.
// Beim Wildwuchs beide Netzstufen vor der ersten Auswahl anfordern.
if (HOF_BILDTAKT_AN || WILDWUCHS_AN) {
  for (const baum of BLENDER_BAEUME)
    if (baum.stufe === 'nah' || (WILDWUCHS_AN && baum.stufe === 'mittel')) useGLTF.preload(propPfad(baum.datei));
}

/** Was die Szene je halbe Sekunde über sich meldet. */
export interface Messwerte {
  /** Bilder je Sekunde. */
  bps: number;
  /** Tatsächlich gezeichnete Dreiecke im letzten Bild. */
  dreiecke: number;
  /** Draw Calls im letzten Bild. */
  aufrufe: number;
  /** Objekte im Szenengraph — three.js läuft sie jedes Bild durch. */
  objekte: number;
  /** Sekunden bis Gelände und Bänder erstmals vollständig standen (D146); null solange es lädt. */
  ladezeit: number | null;
}

/** D1851: Baumnetze kommen mit den Kacheln nach und nach. Neue bekommen hier ihren Tiefendurchgang, siehe `world/laubtiefe.ts`. */
function Laubtiefe() {
  const scene = useThree(s => s.scene), bild = useRef(0);
  useFrame(() => { if (bild.current++ % 30 === 0) richteLaubtiefeEin(scene); });
  return null;
}

/**
 * Meldet, was wirklich gezeichnet wird.
 *
 * Der Grund für diese Komponente: Das Dreiecksbudget von 400.000 stammt aus einem
 * einzigen hartkodierten Literal in `tools/scenecheck.ts` mit dem Kommentar „Handy
 * verträgt ~400k" — nie gemessen, nie belegt. Alle Entscheidungen zu Dichte und
 * Attrappen hängen daran. Mit dieser Anzeige wird aus der Annahme eine Messung auf
 * dem echten Gerät.
 */
function Messung({ melde, feld }: { melde?: (m: Messwerte) => void; feld: HoehenFeld }) {
  const { gl, scene } = useThree();
  const stand = useRef({ bilder: 0, zeit: 0 });
  // Messlauf-Sonde (D155): der Szenengraph fuer `.cache/mess/sonde.mjs` — welche Instanzbuendel zeichnen
  // mit welcher Geometrie und welchem Material. Ohne das ist „welcher Baum ist das im Bild" Raten.
  useEffect(() => {
    (window as unknown as { __szene?: THREE.Scene }).__szene = scene;
    if (HOF_AN) scene.userData.hofProbe = HOF_UNIFORM;
    if (new URLSearchParams(location.search).get('standfussprobe') === '1') {
      scene.userData.standfussHoehe = trittflaeche(feld).hoehe;
      return () => { delete scene.userData.standfussHoehe; };
    }
  }, [scene, feld]);
  useFrame((_, dt) => {
    if (!melde) return;
    const s = stand.current;
    s.bilder++; s.zeit += dt;
    if (s.zeit < 0.5) return;
    // Die Objektzahl ist der zweite Messwert neben der Bildrate: Sie zeigt, ob die
    // Last in JavaScript liegt. Der Durchlauf kostet bei einigen hundert Objekten
    // nichts und läuft ohnehin nur zweimal je Sekunde.
    let objekte = 0;
    scene.traverse(() => { objekte++; });
    melde({
      bps: s.bilder / s.zeit,
      dreiecke: gl.info.render.triangles,
      aufrufe: gl.info.render.calls,
      objekte,
      ladezeit: ladezeit(),
    });
    s.bilder = 0; s.zeit = 0;
  });
  return null;
}

/**
 * Schalter zum Eingrenzen des Engpasses auf dem echten Gerät.
 *
 * Gemessen wurden 23–45 B/s bei nur ~210.000 Dreiecken. Ein Handy von 2026 zeichnet
 * das mühelos — der Engpass liegt also woanders. Die drei wahrscheinlichen Kandidaten
 * sind Füllrate (Pixelauflösung), Überzeichnung (Gras) und der zweite Renderdurchgang
 * für Schatten. Statt zu raten, macht man sie einzeln abschaltbar.
 */
export interface Qualitaet {
  /** Obergrenze der Pixelverhältnisses. 2 heißt vierfache Pixelzahl gegenüber 1. */
  dpr: number;
  schatten: boolean;
  /** Faktor auf die Streudichte. 0 schaltet Gras und Kleinzeug ab. */
  gras: number;
  /**
   * Sichtweite (D247): 1 = Schwellen aus dem Handybudget, `WEITE_WEIT` = Bäume, Büsche und Gras
   * weiter hinaus in voller Stufe, dazu der Fernring des Grasteppichs.
   */
  weite: number;
}

/**
 * Leere Prop-Liste für den Messlauf `?aus=baeume`.
 *
 * Als Konstante und nicht als `[]` an der Verwendungsstelle: Ein neues Array je
 * Bild würde jede `useMemo`, die daran hängt, in jedem Bild neu auswerten — und
 * damit genau das messen, was der Schalter ausschalten soll.
 */
const LEERE_PROPS: PropInstanz[] = [];

export const QUALITAET_STANDARD: Qualitaet = { dpr: 2, schatten: true, gras: 1, weite: WEITE_WEIT };

export interface RegionsSzeneProps {
  musterbau?: Hauspaket;
  lastKg?: number;
  kleidernaesse?: Kleidernaesse;
  kalendertag?: number;
  welt: Weltdaten;
  /** Tageszeit 0…1, zyklisch. Ersetzt die frühere Auswahl aus drei festen Stimmungen. */
  tageszeit?: number;
  /** Auch nach dem Sieg bleibt die Schneise an einem Lager frei. */
  kampfstellen?: readonly { x: number; z: number }[];
  /** D180: besetzte Wegelager (x, z) — Feuerstelle immer, nachts Glut, Licht und zwei Fackeln. */
  lagerstellen?: readonly { x: number; z: number }[];
  spielerRef?: React.RefObject<THREE.Object3D | null>;
  /** Wird je halbe Sekunde mit den echten Renderzahlen aufgerufen. */
  onMessung?: (m: Messwerte) => void;
  qualitaet?: Qualitaet;
  /**
   * Kreaturen der Region als Daten. Weglassen heisst: reine Erkundung.
   *
   * Die Szene bekommt die Spawn-Regeln, nicht die fertigen Positionen: Die Höhe
   * muss aus demselben Höhenfeld kommen, aus dem die Kacheln gebaut werden, sonst
   * schweben die Kreaturen — derselbe Fehler wie einst bei den Props.
   */
  kreaturen?: KreaturSpawn[];
  /** Bestätigte, dauerhaft gekennzeichnete Zuwanderer der geladenen Region. */
  zuwanderer?: readonly ZuwanderndesVorkommen[];
  /** D809: einzelne Tiere an festem Platz, die nicht aus der Spawn-Regel kommen. */
  einzeltiere?: readonly Einzeltier[];
  leiserTritt?: boolean;
  /** D797: der volle Eimer. D798: wer der Spielfigur nachgeht. */
  eimer?: Eimeranschluss;
  begleiter?: Begleitauftrag;
  /** Bereits gefangene oder besiegte Vorkommen. */
  verbraucht?: ReadonlySet<string>;
  /** D904: verscheuchte Tiere auf der Flucht. */
  flieht?: ReadonlySet<string>;
  fadenwirt?: string;
  befallen?: (id: string) => boolean;
  onBegegnung?: (v: Vorkommen, x: number, z: number) => boolean;
  /** Wird jedes Bild mit der nächsten Kreatur beschrieben — Grundlage der Anzeige. */
  naehe?: React.RefObject<Naehe>;
  /** Ort des Regenten in Weltkoordinaten (x, z) plus seine Silhouette. */
  /** `gestalt: null` nach dem Sieg: Der Ort bleibt (Heilung, D240), die Figur ist weg. */
  regent?: { ort: [number, number]; kreatur: string; gestalt: THREE.BufferGeometry | null;
            /** Rückkehrer nach der Heilung (D241, `regent.nachHeilung`). */
            rueckkehr?: readonly { kreatur: string; anzahl: number }[] };
  /** Region geheilt (D240): Stimmung mit `heileStimmung`. `?geheilt=1` zum Ansehen. */
  geheilt?: boolean;
  /** Wird gerufen, wenn der Spieler den Regentenort betritt oder verlässt. */
  onRegentNah?: (nah: boolean, ort: readonly [number, number, number]) => void;
  /**
   * Ist der Gleiter frei? Abgeleitet aus dem Weltzustand (Regent besiegt), nicht
   * gespeichert — siehe `spieler/gleiten.ts`.
   */
  gleiterFrei?: boolean;
  /** Meldet den Wechsel in den und aus dem Gleitflug. Für die Anzeige. */
  onGleiten?: (gleitet: boolean) => void;
  /** D412: Anzug an (das Tauchzeug im Beutel) — hält die Kälteuhr an. */
  anzug?: boolean;
  tauchluft?: React.RefObject<Tauchluft>;
  tauchlage?: React.RefObject<Tauchlage>;
  /** D412: Folgen von Sturz und Kälte, `leben` 0 … 1 (`spieler/bewegung.ts`). */
  onKoerper?: (art: 'sturz' | 'kaelte', leben: number) => void;
  /** Fundstellen in Weltkoordinaten (x, z) — die Szene kennt keine Texte. */
  fundstellen?: { id: string; ort: [number, number]; leseabstandAmBauwerk?: number }[];
  /** D1786: Schlüssel Nummer 3 liegt beim Fund am Stauwehr. */
  schluesselLiegt?: boolean; onSchluessel?: () => void;
  gelesen?: ReadonlySet<string>;
  onFund?: (id: string) => void;
  /** Zufluchten und Bewohner in Weltkoordinaten (x, z). */
  orte?: { id: string; art: OrtsArt; ort: [number, number]; figur?: string; blick?: number;
           gang?: number; farben?: Partial<Record<RollenSlot, string>>; abends?: string; abendweg?: [number, number][]; tag?: Bewohnergang }[];
  /** Nächster Ort, mit Aktionsblick auch eine Fundstelle. Nur bei Wechsel gerufen. */
  onOrtNah?: (ziel: NaheAktion, marke?: [number, number, number]) => void;
  /** Persistierter, nach erfolgreicher Rast veröffentlichter Wert. Nur die Spielprobe liest ihn. */
  talwandelBestaetigt?: boolean;
  /** Startposition; ohne Angabe die Regionsmitte. Der Spielstand setzt sie. */
  startPosition?: [number, number];
  /**
   * Anfängliche Blickrichtung in Radiant. 0 heisst Norden, positiv dreht nach links.
   *
   * Nur für Messläufe gesetzt (`?absetzen=x,z,grad`). Der Grund ist derselbe wie
   * beim Absetzpunkt: Der Simulationsschritt ist auf 0,1 s geklemmt, in
   * SwiftShader läuft die Szene mit 2 Bildern je Sekunde, und eine Vierteldrehung
   * dauert damit nicht 0,9 sondern 4,5 Sekunden Wanduhr. Eine Kamerarichtung
   * „erdrücken" heisst raten; als Zahl ist sie reproduzierbar.
   */
  startBlick?: number;
  /**
   * Ausdauer nach außen reichen — die Anzeige liegt im DOM, nicht in der Szene.
   *
   * Als Ref, nicht als Callback: Der Wert ändert sich jedes Bild, und ein
   * `setState` je Bild wäre für einen Balken der teuerste denkbare Weg.
   */
  ausdauer?: React.RefObject<Ausdauerzustand>;
  sprintAktiv?: React.RefObject<boolean>;
  /**
   * Reittier: Silhouette und Widerristhöhe, oder nichts.
   *
   * Ob überhaupt geritten werden darf, entscheidet `spiel/reiten.ts` — die Szene
   * bekommt nur das Ergebnis. Sie kennt keine Kreaturen und keine Mutationsstufen.
   */
  reittier?: Reittier | null;
  /**
   * Hält die Bildschleife an, ohne die Szene abzubauen.
   *
   * Während eines Kampfes ist die Welt unsichtbar, aber sie darf nicht neu gebaut
   * werden: Terrain, Höhenfeld, 155.000 Props und die Kollision kosten zusammen
   * mehrere Sekunden. `frameloop="never"` lässt alles stehen und zeichnet nichts.
   */
  angehalten?: boolean;
  /** D1655. Im eigenen Raum pausiert auch der Aufbau der Außenwelt. */
  stubenbild?: boolean;
  /**
   * Grobes Gelände jenseits der Region — die Kulisse am Kartenrand.
   *
   * Optional, weil eine Region auch ohne auskommen muss: Die Datei entsteht aus
   * einem eigenen Lauf (`npm run fernland`) und kostet 93 API-Aufrufe. Fehlt sie,
   * sieht es aus wie bisher, statt dass die Szene nicht startet.
   */
  fernland?: Fernland | null;
  /**
   * Meldet, dass der Spieler an die Regionsgrenze gestossen ist.
   *
   * Die Grenze selbst bleibt eine harte Klemmung — nur so kann man nicht aus dem
   * Höhenfeld laufen. Was fehlte, war die **Rückmeldung**: Bisher blieb man
   * wortlos stehen und hielt es für einen Fehler. Der Aufruf kommt in jedem Bild,
   * in dem geklemmt wird; das Entprellen macht die Anzeige.
   */
  meldeRand?: (seite: Seite | null) => void;
  /**
   * Zustand der Daumenknüppel nach außen reichen — wie `ausdauer` als Ref.
   *
   * Die Szene zeichnet sie nicht: Ein Bedienelement gehört ins DOM, nicht in die
   * 3D-Szene. Dort wäre es an die Bildrate der Szene gebunden, müsste in
   * Weltkoordinaten umgerechnet werden und läge im Nebel.
   */
  stoecke?: React.RefObject<Stoecke>;
  /**
   * Kampf Stufe 1 (ADR-0007): zwei Übungsgegner vor dem Startpunkt. Nur hinter
   * `?kampf=1` — Platzhalter ohne Asset, bis die Fassade steht.
   */
  kampfplatz?: boolean;
  /** Wer auf dem Platz steht (D169/D170): zwei Arten, je Platz eine. */
  kampfAufstellung?: readonly GegnerArt[];
  marionettenkampf?: boolean;
  kampfVerhaertet?: { leben: number; schaden: number };
  /** D1802: Dieses Tier lässt sich nur noch erlösen. */
  kampfErloesen?: boolean;
  /** D1802: Erlöste dieser Region, die noch etwas tragen. */
  liegende?: readonly Liegender[];
  /** D905: Der Regent dieser Region kämpft in Echtzeit (Vorgabe seit D1363). */
  regentenkampf?: Omit<Regentengegner, 'ort' | 'bild'>;
  wildtierOrt?: readonly [number, number];
  wildplaetze?: readonly { id: string; x: number; z: number }[];
  lernbogen?: Lernbogen;
  /** Begegnung in der Welt (D175): Ausgang melden statt neu aufstellen; seit D417 mit Bericht je Gegner. */
  kampfEnde?: (sieg: boolean, bericht: Kampfbericht) => void;
  kampfAbschluss?: Kampfabschluss;
  kampfRueckzug?: (meldung: Extract<Kampfmeldung, { art: 'rueckzug' }>) => void;
  /** D417: Marke aus dem Spielstand (Ladungen, Fassung, Reinkultur) — ohne Angabe eine volle (Übungsplatz). */
  kampfMarke?: { ladung: number; fassung: number; reinkultur?: boolean };
  /** D903: Sudflasche für den Kampf in der Welt. */
  /** D906: getragene Kleidung (`spiel/kleidung.ts`), nur mit `?kleidung=1`. */
  kleidung?: Readonly<Kleidungswerte>;
  gurt?: Gurt;
  kampfFlasche?: { schlucke: number; staerke: number; onSchluck: () => void; nachheilung?: { anteil: number; dauerS: number; schlucke: number } };
  /** Schmiedestufen der Waffen (D177). */
  waffenStufen?: { klinge: number; axt: number; speer?: number; funke?: 'wasser' | 'stein'; fehlt?: readonly string[] };
  /** Begegnung bei Nacht (D179). */
  kampfNacht?: boolean;
  /** D355: Richtungskampf an/aus aus dem Spielstand. */
  kampfRichtung?: boolean;
  /** Spieler versetzen (D179, Aufwachen in der Zuflucht). */
  spielerSprung?: React.RefObject<[number, number, number?] | null>;
  /** Stand für die Kampfanzeige im DOM, wie `ausdauer` als Ref. */
  kampfStand?: React.RefObject<KampfStand | null>;
  weltleben?: React.RefObject<{ wert: number; maximum: number } | null>;
  /** D780: Lebensvorrat der Spielfigur (`kampf/lebensvorrat.ts`). Fehlt er, beginnt jeder Kampf voll. */
  lebensvorrat?: React.RefObject<number>;
}

const KEINE_LIEGENDEN: readonly Liegender[] = [];
export function RegionsSzene({
  welt: rohWelt, musterbau, tageszeit = 0.26, kalendertag = 0, lastKg = 0, kleidernaesse, spielerRef, onMessung,
  qualitaet = QUALITAET_STANDARD, kreaturen, zuwanderer, einzeltiere, leiserTritt, eimer, begleiter, befallen, verbraucht, flieht, liegende = KEINE_LIEGENDEN, onBegegnung, naehe,
  regent, geheilt, onRegentNah, gleiterFrei, onGleiten, anzug, tauchluft, tauchlage, onKoerper, fundstellen, schluesselLiegt, onSchluessel, gelesen, onFund, orte, onOrtNah,
  talwandelBestaetigt, startPosition, startBlick = 0, ausdauer, sprintAktiv, reittier = null, angehalten = false, stubenbild = false,
  fernland = null, meldeRand, stoecke, kampfplatz = false, kampfAufstellung, fadenwirt, marionettenkampf, kampfVerhaertet, kampfErloesen, regentenkampf, kleidung, wildtierOrt, wildplaetze, lernbogen, kampfEnde, kampfAbschluss, kampfRueckzug, kampfMarke, kampfFlasche, gurt, waffenStufen, kampfNacht, kampfRichtung, spielerSprung, kampfStand, weltleben, lebensvorrat, kampfstellen, lagerstellen,
}: RegionsSzeneProps) {
  useLayoutEffect(() => {
    if (angehalten && sprintAktiv) sprintAktiv.current = false;
  }, [angehalten, sprintAktiv]);
  const bildablauf = useBildablauf(angehalten, stubenbild);
  const eigenerRef = useRef<THREE.Object3D>(null);
  /** Führt der Kampf gerade die Figur? `Kampfplatz` schreibt, `Spieler` liest. */
  const kampfSperre = useRef(false);
  /** Kampfzustand für Figur und Kamera (D167). `Kampfplatz` schreibt, beide lesen. */
  const kampfFigur = useRef<KampfFigur | null>(null);
  const waffenwahl = useRef<WaffenArt | undefined>(undefined);
  const rollenzustand = useRef<Rollenzustand>({ landung: false, druck: () => -Infinity, verbrauche: () => {} });
  const freieKampfBewegung = useRef<FreieKampfBewegung>({ vor: 0, seit: 0, rennen: false, boden: false });
  /** Ist ein Ziel aufgeschaltet? Dann dreht `Spieler` nicht (D168). */
  const kampfZielt = useRef(false);
  const ref = spielerRef ?? eigenerRef;
  const eigeneAusdauer = useRef<Ausdauerzustand>(neueAusdauer());
  const kraft = ausdauer ?? eigeneAusdauer;
  const gier = useRef(startBlick);
  // Einmal je Zeitpunkt mischen, nicht je Bild: Farbmischung ist billig, aber sie
  // hängt an einem Regler und nicht an der Bildrate.
  const regionsinhalt = useMemo(() => [...REGIONEN.values()].find(r => r.bbox.every((wert, i) => wert === rohWelt.bbox[i])), [rohWelt]);
  const bodenkarte=WILDWUCHS_AN && regionsinhalt ? use(standortkarte(regionsinhalt.id)) : undefined;
  const tallicht = (regionsinhalt?.id === 'oental' || regionsinhalt?.id === 'fahlmoos')
    && ORTSPARAMETER.get('naturkontrast') !== '0';
  const s = useMemo(() => {
    const basis = STIMMUNG_MESSLAUF ?? stimmungBei(tageszeit, kalendertag);
    const gemischt = geheilt || GEHEILT_ANSICHT ? heileStimmung(basis) : basis;
    // D368: Farben von Nebel, Fernland, Sonne und Fülllicht aus dem physikalischen Himmel; alle
    // Stärken bleiben die der Stimmung. Ohne `?himmel=physik` unverändert.
    // D368 kennt nur eine Sonne. Bei Kalenderlicht wäre das nachts der Mond.
    const atmosphaere = HIMMEL_PHYSIK_AN && !basis.kalender ? koppleStimmung(gemischt) : gemischt;
    const licht = tallicht ? mitTallicht(atmosphaere) : atmosphaere;
    return MITTAGSHIMMEL_AN && !STIMMUNG_MESSLAUF ? mitMittagshimmel(licht, tageszeit) : licht;
  }, [tageszeit, kalendertag, geheilt, tallicht]);
  const neigung = useRef(neuerBlick());
  const gras = useMemo(() => SCHLEICHEN_AN ? new Grasbestand() : undefined, [rohWelt]);
  const schritt = useRef<Laufschritt>({
    phase: 0, tempo: 0, laufwinkel: 0, bremst: false, kurve: false, wasser: trockeneWasserbewegung(), haende: freieHaende(),
  });
  if (KIMODO && !schritt.current.kimodo) schritt.current.kimodo = new Kimodoschritt();
  /** D458: Landezustand — `Spieler` schreibt beim Aufsetzen, `SpielerFigur` spielt den Clip. */
  const landung = useRef<Landung>(neueLandung());
  /** D461: Luftzustand — `Spieler` schreibt je Bild, `SpielerFigur` spielt Abdruck und Flughaltung. */
  const luft = useRef<Luft>(neueLuft());
  // Als Ref gespiegelt: Die Bewegungsschleife liest jedes Bild, und ein Prop-Wechsel
  // soll nicht durch den Callback-Baum von `Spieler` laufen.
  const reitetRef = useRef(false);
  reitetRef.current = reittier !== null;
  // Der Gleiter als Ref und nicht als Prop im Frame: Ein Weltzustand, der sich
  // einmal je Spielstand ändert, soll keine Bildschleife neu aufsetzen.
  const gleiterRef = useRef(false);
  gleiterRef.current = gleiterFrei ?? false;
  const anzugRef = useRef(false);
  anzugRef.current = anzug ?? false;

  // Grobes Terrain: liefert weiterhin Wege, Gewässer, Gebäude und die XZ-Verteilung
  // der Props. Der sichtbare Boden kommt aus den LOD-Kacheln.
  const moor = regionsinhalt?.id === 'fahlmoos'
    && (typeof location === 'undefined' || new URLSearchParams(location.search).get('fahlmoosort') !== '0');
  const dachdatei = regionsinhalt && LOD2_DATEN[`../../public/world/${regionsinhalt.id}-lod2.json`];
  const lod2 = dachdatei?.length === rohWelt.gebaeude.length ? dachdatei : undefined;
  const welt = useMemo(() => {
    if(moor) return mitTorfhuettenGrundrissen(rohWelt);
    if(!DORFHEUTE_AN || !MILBINGERMASSE_AN || !LOD2_AN || regionsinhalt?.id!=='oental') return rohWelt;
    return mitDorfumrissen(rohWelt,lod2,g=>{
      const ring=g.punkte.map(p=>nachMetern(p,rohWelt.bbox));
      return (MILBINGERHOF_AN && imPolygon([PUTZHAUS.x,PUTZHAUS.z],ring))
        || (WIRTSHOF_AN && imPolygon([WIRTSHAUS.x,WIRTSHAUS.z],ring))
        || !!(WESTVERFALL_AN && regionsinhalt.hausnutzung?.some(n=>imPolygon(n.ort,g.punkte)));
    });
  }, [rohWelt, moor, lod2, regionsinhalt]);
  const terrain = useMemo(() => {
    merkeTraufen(welt.gebaeude, lod2);
    return baueTerrain(welt);
  }, [welt, lod2]);

  // Höhenfeld mit Mikrorelief — die gemeinsame Wahrheit für Boden, Props und Spawn.
  const nahhoehen = MILBINGERMASSE_AN ? regionsinhalt?.nahhoehen : undefined;
  const rohfeld = useMemo(() => baueHoehenfeld(welt, MIKRO_MESSLAUF ?? undefined, undefined, nahhoehen), [welt, nahhoehen]);
  const hoflagen = useMemo(() => HOFBAU_AN && regionsinhalt
    ? hofbauLagen(regionsinhalt.id, welt, aufsatzboden(rohfeld)) : [], [regionsinhalt, welt, rohfeld]);
  const klause = useMemo(() => WELTLOOK_AN && !istAus('fels') && regionsinhalt?.id === 'oental'
    ? lageDerKlause(welt.bbox, rohfeld) : undefined, [welt, rohfeld, regionsinhalt]);
  const ortsfeldRoh = useMemo(() => {
    const terrassen = mitHofterrassen(rohfeld, hoflagen);
    const abfluss = ORTSHAUS_AN && istMilbingerRegion(welt) ? abflussRelief : undefined;
    if (!klause) return abfluss ? { ...terrassen, feinrelief: abfluss } : terrassen;
    return { ...terrassen, feinrelief: {
      umfasst: (x: number,z: number,r: number) => klause.relief.umfasst(x,z,r) || !!abfluss?.umfasst(x,z,r),
      versatz: (x: number,z: number) => klause.relief.umfasst(x,z,0) ? klause.relief.versatz(x,z) : abfluss?.versatz(x,z) ?? 0,
    } };
  }, [rohfeld, hoflagen, welt, klause]);
  // D1081: Bachbett am Unterstand, nur im Stück.
  const ortsfeld = useMemo(() => WELTLOOK_AN && regionsinhalt?.id === 'oental' && typeof location !== 'undefined' && stueckAktiv(location.search)
    ? mitBachplatz(ortsfeldRoh, hoeheAufFlaeche) : ortsfeldRoh, [ortsfeldRoh, regionsinhalt]);
  const bachplatz = 'bachplatz' in ortsfeld ? ortsfeld.bachplatz as Bachplatzbett : undefined;
  const ohneWildbach = useMemo(() => {
    const talwege = regionsinhalt?.id === 'oental' && ORTSPARAMETER.get('oentalnatur') !== '0';
    if ((!talwege && !moor) || ORTSPARAMETER.get('weltlook') === '0'
      || ORTSPARAMETER.get('erdwege') === '0' || !regionsinhalt) return ortsfeld;
    const ausgebaut = new Set(regionsinhalt.strassenkulisse?.flatMap(s => s.wege.map(w => w.osmWeg)));
    const feldwegrelief = baueFeldwegrelief(welt,ortsfeld,ausgebaut,moor);
    return { ...ortsfeld, feldwegrelief, ...(TORFSTADEL_AN && moor ? { feinrelief: torfrelief(feldwegrelief) } : {}) };
  }, [regionsinhalt, ortsfeld, welt, moor]);
  const grundfeld = useMemo(() => mitWildbach(WILDBACH_AN, regionsinhalt?.id, welt, ohneWildbach,
    hoeheAufFlaeche, spiegelAufFlaeche, WASSER_UEBER_GRUND), [welt, ohneWildbach, regionsinhalt]);
  const hausbestand = useMemo(()=>musterbau?.aufstellen(welt,grundfeld),[musterbau,welt,grundfeld]);
  const basisfeld = hausbestand?.feld ?? grundfeld;
  const beckenProbe = useMemo(() => {
    if (!GEWAESSER_ECHT || typeof location === 'undefined') return;
    const phase = leseBeckenmessung(location.search, regionsinhalt?.id);
    const regulaer = istRegulaeresBecken(location.search, regionsinhalt?.id);
    const modus = regulaer ? 'fern' : leseBeckenSpielmodus(location.search, regionsinhalt?.id);
    if (!phase && !modus) return;
    const fund = FRAGMENTE.get('absetzbecken');
    if (!fund || fund.region !== regionsinhalt?.id) return;
    const probe = baueAbsetzbecken(basisfeld, welt, nachMetern(fund.ort, welt.bbox));
    if (probe.status === 'ok') return { probe, phase, modus, regulaer, rahmen: probe.notwendig };
    console.warn('Absetzbecken-Messprobe gesperrt:', probe.grund);
  }, [basisfeld, welt, regionsinhalt?.id]);
  const [beckenNahTrocken, setBeckenNahTrocken] = useState(talwandelBestaetigt === true);
  const beckenSpielstufen = beckenProbe?.modus && talwandelBestaetigt !== undefined
    ? waehleBeckenstufen(beckenProbe.probe, beckenProbe.modus, talwandelBestaetigt, beckenNahTrocken)
    : undefined;
  const beckenLive = !!beckenSpielstufen;
  const beckenFern = beckenProbe?.modus === 'fern';
  const beckenStufe = beckenSpielstufen?.wasser
    ?? (beckenProbe?.phase ? beckenProbe.probe[beckenProbe.phase] : undefined);
  // Beide Live-Stufen haben dasselbe Gelände. Straßen, übrige Gewässer und Trittregister bleiben stabil.
  const feld = beckenLive && beckenProbe ? beckenProbe.probe.vorher.feld : beckenStufe?.feld ?? basisfeld;
  useMemo(() => { if (HOF_AN) waehleHof(welt, feld); }, [welt, feld]);
  const kacheln = useMemo(() => baueKachelraster(basisfeld), [basisfeld]);
  const pegellatte = useMemo(() => {
    const fund = FRAGMENTE.get('pegellatte');
    if (!fund || fund.region !== regionsinhalt?.id) return;
    return bauePegellatte(fund.region, nachMetern(fund.ort, welt.bbox),
      (x, z) => hoeheAufFlaeche(feld, x, z));
  }, [regionsinhalt?.id, welt.bbox, feld]);
  useEffect(() => () => pegellatte?.entsorge(), [pegellatte]);

  const wehrwasser = useMemo(() => WELTLOOK_AN && !WEIHER_AN && !istAus('wasser')
    && ORTSPARAMETER.get('wehrwasser') !== '0' ? baueNahwasser(regionsinhalt?.id, feld, kacheln) : undefined,
  [regionsinhalt?.id, feld, kacheln]);
  const zeichneSpuren = ORTSPARAMETER.get('fussspuren') === '1';
  const spuren = useMemo(() => zeichneSpuren || UNTERGRUND_AN
    ? baueSpuren(welt, feld, beckenStufe?.feld ?? feld, ref, zeichneSpuren, UNTERGRUND_AN ? {
      spiele: spieleTritt, lot: nahwasserAn(feld, wehrwasser, beckenStufe, beckenProbe?.rahmen),
    } : undefined) : null, [welt, feld, beckenStufe, ref, zeichneSpuren, wehrwasser, beckenProbe?.rahmen]);
  const beckenAktiv = !!beckenStufe;
  const beckenLod0 = useMemo(() => beckenAktiv && beckenProbe && beckenNahkacheln(kacheln, beckenProbe.rahmen), [kacheln, beckenProbe, beckenAktiv]);
  // D560: Hofdunst des Zielbilds über der Felsmulden-Terrasse (Kasten aus dem Render, Höhen auf der Spielterrasse).
  const felsNebel = useMemo<NebelKasten | null>(() => {
    if (!VOLUMENNEBEL_AN) return null;
    const b = BAUWERKE.find(x => x.name === 'felsmulde' && x.ordner === 'bauten-ziel' && x.boden);
    if (!b?.boden) return null;
    const terrasse = bauwerkHoehe(b, feld.hoehe) + b.boden.zt;
    return { x: b.ursprung.x, z: b.ursprung.z, halb: HOFDUNST.halb, unten: terrasse + HOFDUNST.unten,
      oben: terrasse + HOFDUNST.oben, farbe: HOFDUNST.farbe };
  }, [feld]);
  // D1430: Bodennebel am Torfstadel, im selben Durchgang wie der Hofdunst.
  const moornebel = useMemo(() => TORFNEBEL_AN && moor ? baueMoornebel(feld.hoehe, STADEL.x, STADEL.z, laternenort(), TORWAND, new THREE.Color(0)) : undefined, [feld, moor]);
  useEffect(() => () => moornebel?.entsorge(), [moornebel]);
  useLayoutEffect(() => { MOORSTAND.zeit = tageszeit; MOORSTAND.geheilt = geheilt || GEHEILT_ANSICHT; MOORSTAND.nebel = moornebel; }, [tageszeit, geheilt, moornebel]);
  const nebelkasten = useMemo<NebelKasten | null>(() => moornebel ? { x: STADEL.x, z: STADEL.z, halb: 0, unten: 0, oben: 0, farbe: [1, 1, 1], moor: moornebel } : felsNebel, [moornebel, felsNebel]);
  const strassen = STRASSENVERFALL_AN ? regionsinhalt?.strassenkulisse : undefined;
  const bewohnt = useMemo(() => [...ORTE.values()]
    .filter(o => o.region === regionsinhalt?.id && (o.art === 'bewohner' || o.art === 'zuflucht'))
    .map(o => nachMetern(o.ort, welt.bbox)), [welt, regionsinhalt]);
  const strassenwuchs = useMemo(() => WEGBRACHE_AN
    ? baueStrassenwuchsfeld(welt, strassen, bewohnt, liesStrassenprobe(new URLSearchParams(location.search)))
    : undefined, [welt, strassen, bewohnt]);
  const strassenmaske = useMemo(() => {
    if (!WOHNWEGQUERSCHNITT_AN || !strassen) return undefined;
    const masken = strassen.flatMap(abschnitt => abschnitt.wege.flatMap(({ osmWeg, querschnitt }) => {
      if (!querschnitt) return [];
      const weg = welt.wege.find(w => w.quelle?.osmId === osmWeg);
      return weg ? [querschnittFreihaltung(weg.punkte.map(p => nachMetern(p, welt.bbox)), querschnitt, fahrbahnbreite(weg))] : [];
    }));
    if (ORTSHAUS_AN && istMilbingerRegion(welt)) masken.push(abflussGrasmaske());
    return baueQuerschnittGrasmaske(masken);
  }, [welt, strassen]);
  useEffect(() => () => { strassenmaske?.textur.dispose(); }, [strassenmaske]);
  const wiesenbereich = useMemo(() => {
    if (!MILBINGERMASSE_AN || !strassenmaske) return undefined;
    const hofkarte = HOF_UNIFORM.kontakt.value;
    const kontakt = MILBINGERBODEN_AN && LOD2_AN && !istAus('haeuser') && lod2
      ? baueWiesenHauskontakt(welt, lod2, ort => nachMetern(ort, welt.bbox),
        hofkarte instanceof THREE.DataTexture ? hofkarte : undefined) : undefined;
    return baueWiesenbereich(strassenmaske.rahmen, kontakt);
  }, [welt, strassenmaske, feld]);
  useEffect(() => () => { wiesenbereich?.kontakt?.textur.dispose(); wiesenbereich?.tuersperre?.textur.dispose(); }, [wiesenbereich]);
  const rohrkolk = useMemo(() => ORTSHAUS_AN && istMilbingerRegion(welt) && feld.feinrelief
    ? baueRohrkolk((x,z)=>hoeheAufFlaeche(feld,x,z)) : undefined, [feld, welt]);
  useEffect(() => () => rohrkolk?.entsorge(), [rohrkolk]);
  const nutzbeete = useMemo(() => MILBINGERSUBSTANZ_AN && strassenmaske
    ? baueMilbingerBeete(welt, (x, z) => hoeheAufFlaeche(feld, x, z), strassenmaske.enthaelt, lod2, LAUBERDE_SCAN)
    : undefined, [welt, feld, strassenmaske, lod2]);
  useLayoutEffect(() => nutzbeete ? trittflaeche(feld).anmelden([nutzbeete.trittboden], true) : undefined, [nutzbeete, feld]);
  useEffect(() => () => nutzbeete?.entsorge(), [nutzbeete]);
  const sandkasten = useMemo(() => MILBINGERSUBSTANZ_AN && strassenmaske
    ? baueMilbingerSandkasten(welt, (x, z) => hoeheAufFlaeche(feld, x, z), strassenmaske.enthaelt)
    : undefined, [welt, feld, strassenmaske]);
  useEffect(() => () => sandkasten?.entsorge(), [sandkasten]);

  // Props einmal zentral: Die Szene zeichnet sie, die Kollision braucht dieselben
  // Positionen. Zweimal verteilen hieße, gegen unsichtbare Bäume zu laufen.
  // D232: dieselbe Funktion wie die Werkzeuge (`szenenprops.ts`).
  const hochrunstBoden = useMemo(() => {
    if (!moor || istAus('haeuser')) return null;
    const huette = welt.gebaeude.find(g => istHochrunst(g.art,g.punkte));
    return huette ? hochrunstTrittboden(huette.punkte.map(p=>nachMetern(p,welt.bbox)),feld.hoehe) : null;
  }, [moor,welt,feld]);
  useLayoutEffect(() => {
    if (!hochrunstBoden) return;
    const abmelden = trittflaeche(feld).anmelden([hochrunstBoden], true,
      UNTERGRUND_AN ? (g, y) => y > g.getAttribute('position').getY(0) ? 'stein' : 'holz' : undefined);
    return () => { abmelden(); hochrunstBoden.dispose(); };
  }, [feld, hochrunstBoden]);
  const altbestand = useMemo(() => {
    let alle = propsWieSzene(welt, terrain, basisfeld, strassenmaske?.enthaelt, LOD2_AN ? lod2 : undefined, hoflagen, strassenwuchs);
    if (hausbestand) alle = hausbestand.pflanzen(hausbestand.haeuser,alle,basisfeld);
    if (beckenProbe?.regulaer && beckenAktiv) {
      const { rahmen, probe: { vorher } } = beckenProbe;
      alle = alle.filter(p => {
        const y = beckenPropHoehe(p, basisfeld, vorher, rahmen);
        if (y === undefined) return false;
        p.position[1] = y;
        return true;
      });
    } else if (beckenProbe && beckenAktiv) {
      // Die Vergleichsbilder behalten ihre ursprünglichen Fußhöhen aus beiden Messpegeln.
      const [west, nord, ost, sued] = beckenProbe.rahmen;
      for (const p of alle) {
        const [x, , z] = p.position;
        if (x >= west && x <= ost && z >= nord && z <= sued)
          p.position[1] += feld.hoehe(x, z) - basisfeld.hoehe(x, z);
      }
    }
    if (TORFSTADEL_AN && moor) return mitMoorgehoelz(alle, (x, z) => hoeheAufFlaeche(feld, x, z));
    if (!klause) return alle;
    return alle.filter(p => {
      const [x,,z] = p.position;
      if (klause.freihalten(x,z)) return false;
      if (p.art !== 'laubbaum' && p.art !== 'nadelbaum') return true;
      const [u,v] = klause.lokal(x,z);
      return !(Math.abs(u)<3.05 && v>0 && v<8.5);
    });
  }, [welt, terrain, basisfeld, feld, hausbestand, beckenProbe, beckenAktiv, strassenmaske, hoflagen, lod2, klause, strassenwuchs]);
  // Kreaturen auf derselben Fläche wie der Spieler — hoeheAufFlaeche liest die
  // gezeichnete LOD-Oberfläche, feld.hoehe nur das grobe Raster.
  const grundvorkommen = useMemo(
    () => {
      const bestand = kreaturen?.length
        ? verteileKreaturen(welt, kreaturen,
            (i, j) => [(j / (welt.aufloesung - 1) - 0.5) * feld.breiteMeter,
                       (i / (welt.aufloesung - 1) - 0.5) * feld.tiefeMeter],
            (x, z) => hoeheAufFlaeche(feld, x, z),
            feld.breiteMeter, feld.tiefeMeter)
          // Nach der Heilung kehren Arten an den Regentenort zurück (D241).
          .concat(regent?.rueckkehr && (geheilt || GEHEILT_ANSICHT)
            ? rueckkehrVorkommen(regent.rueckkehr, regent.ort,
                id => kreaturen.find(k => k.id === id)?.stufen.length ?? 1,
                (x, z) => hoeheAufFlaeche(feld, x, z))
            : [])
        : [];
      const heim = berichtigeHeimatplaetze(bestand, welt, feld);   // D1280: nicht im Haus, im Wasser oder am Steilhang
      return regionsinhalt ? regionaleVorkommen(heim, regionsinhalt.id) : heim;
    },
    [welt, kreaturen, feld, regent, geheilt, regionsinhalt],
  );
  const saat = useMemo(() => bodenkarte && regionsinhalt
    ? wildstart(regionsinhalt, welt, feld, altbestand, grundvorkommen, strassenwuchs,
      (x,z) => !!klause?.freihalten(x,z) || !!strassenmaske?.enthaelt(x,z), kampfstellen, bodenkarte)
    : undefined, [bodenkarte, regionsinhalt, welt, feld, altbestand, grundvorkommen, strassenwuchs, klause, strassenmaske, kampfstellen]);
  const props = useMemo(() => { const alle = saat?.bestand ?? altbestand, plan = WEHRZIEL_AN ? feld.staubecken?.plan.wehr?.ziel?.umgebung : undefined; return plan ? wehrbestand(plan, alle, (x, z) => hoeheAufFlaeche(feld, x, z)) : alle; }, [saat, altbestand, feld]);   // D1788: freier Blick auf das Wehr, Blöcke im Kies
  /** D1781: Der lange Flussvater steckt im mittleren Durchlass. */
  /** D1789: Schlüssel Nummer 3 ist erst zu sehen, wenn der lange Leib zerfallen ist. Die Tür ist trotzdem ab dem Sieg offen. */
  const [leibWeg, setLeibWeg] = useState(false);
  const langort = useMemo(() => (WELSLANG_AN && regent?.kreatur === 'flussvater' ? welslager(feld) : null), [feld, regent?.kreatur]);
  /** D1367: Stämme, die die Flut am Wehr verkeilt hat; ohne `?flut=1` leer. */
  const flutholz = useMemo(() => { const holz = WEHRZIEL_AN ? raeumeHuette(feld, treibholz(feld, WELSFELD, true)) : treibholz(feld, langort ? WELSFELD : undefined); return [...(WEHRZIEL_AN ? wehrnass(feld, holz) : holz), ...weidentreibgut(feld, holz), ...(WEHRZIEL_AN ? wehrhaufen(feld, holz) : [])]; }, [feld, langort]);
  /** D1786: Das neue Bild ändert keinen Trefferkörper; gesperrt bleibt, was der Verhau ohne den Schalter sperrt, ausser vor der Tür der Hütte. */
  const sperrholz = useMemo(() => (WEHRZIEL_AN ? raeumeHuette(feld, treibholz(feld, langort ? WELSFELD : undefined)) : flutholz), [feld, langort, flutholz]);
  /** D1780: Betonwehr am Riegel der Flut. */
  const wehrtafel = useMemo(() => (langort ? rueckentafel(feld, WEHRZIEL_AN) : null), [feld, langort]);
  const wehrbau = useMemo(() => (WEHRZIEL_AN ? baueWehrziel(feld) : baueWehr(feld)), [feld]);
  /** D1787: Gitterleuchten an den beiden mittleren Pfeilerköpfen und über der Tür der Hütte. */
  const wehrlampen = useMemo(() => (FLUTKAMPF_AN ? lampenorte(feld) : []), [feld]);
  const bretterweg = useMemo(() => (FLUTKAMPF_AN ? baueSteg(feld) : undefined), [feld]);
  /** D1786, Flo 31.12.2026: kleine Hütte statt des amtlichen Schieberhauses, mit eigenem Trefferkörper. */
  const wehrhuette = useMemo(() => (WEHRZIEL_AN ? baueWehrhuette(feld) : undefined), [feld]);
  useLayoutEffect(() => wehrhuette && trittflaeche(feld).anmelden([wehrhuette.tritt], true, UNTERGRUND_AN ? () => 'stein' : undefined), [wehrhuette, feld]);
  const wehrschrift = useMemo(() => { const f = wehrhuette && FRAGMENTE.get('stauwehr'); return f ? wehrtexte(f.text) : undefined; }, [wehrhuette]);
  const treiber = useMemo(() => PHYSIK_AKTIV && flutholz.length ? flutholz.filter(h => h.weg) : undefined, [flutholz]);
  const kameradach = useMemo(() => KAMERAFREI_AN && !KAMERA_MESSLAUF ? new Kameradach() : undefined, [welt]);
  const { kollision, siedlungsreste, leibkreise, feldkreise } = useMemo(() => {
    const feldtest = baueKollision(props, welt, basisfeld.breiteMeter, basisfeld.tiefeMeter, undefined, !!hochrunstBoden, szenenKoerper(basisfeld.hoehe),
      wehrhuette ? new Map([...(hausbestand?.koerper ?? []), [feld.staubecken!.plan.wehr!.ziel!.huette!.gebaeude, wehrhuette.koerper]]) : hausbestand?.koerper);
    const orte = KOLLAPS_AN && regionsinhalt ? verteileSiedlungsreste(regionsinhalt.id, welt, basisfeld, feldtest) : [];
    feldtest.ergaenze(restHindernisse(orte));
    if (klause) feldtest.ergaenze(klause.sperren);
    if (bachplatz) feldtest.ergaenze(ZAUNKREISE);
    // D1788: Was in einem Wehrfeld klemmt, sperrt nur, bis das Feld bricht.
    const W = WEHRZIEL_AN ? feld.staubecken?.plan.wehr : undefined, feldkreise: { x: number }[][] = [[], [], []];
    if (flutholz.length) for (const s of treibholzSperren(feld, sperrholz)) { const i = W && s[0] > feld.staubecken!.plan.damm.linie[0]![0] + .3 ? W.felder.findIndex(m => Math.abs(m - s[1]) < W.weite / 2) : -1, k = feldtest.ergaenze([s]); if (i >= 0) feldkreise[i]!.push(...k); }
    if (wehrbau) feldtest.ergaenze(wehrbau.sperren);
    const leibkreise = langort ? feldtest.ergaenze(leibsperren(langort)) : [];
    // D1787: Pfosten unter den Brettern halten nur auf, wer im Wasser steht.
    if (bretterweg) feldtest.ergaenze(bretterweg.pfosten.map(p => [p.x, p.z, p.r] as const)).forEach((h, i) => { h.oben = bretterweg.pfosten[i]!.oben + .1; });
    return { kollision: feldtest, siedlungsreste: orte, leibkreise, feldkreise };
  }, [props, welt, basisfeld, regionsinhalt, klause, hochrunstBoden, bachplatz, flutholz, sperrholz, wehrbau, wehrhuette, langort, feld, hausbestand, bretterweg]);
  const wild=useMemo(()=>saat && {...saat,anmelden:kollision.ergaenze},[saat,kollision]);


  // Ohne Startposition steht der Spieler im Ursprung (y = 0) — im Œntal sind das
  // ~170 m unter der Geländeoberfläche, die Kamera schaut dann von innen durch den
  // Berg. Bis es echte Bewegung gibt, ist die Regionsmitte der Startpunkt.
  const vorkommen = useMemo(
    () => mitZuwanderndenVorkommen(grundvorkommen, zuwanderer, regionsinhalt?.id, kreaturen, feld, kollision, verbraucht)
      .concat(einzelvorkommen(einzeltiere, id => kreaturen?.find(k => k.id === id)?.stufen.length ?? 1,
        (x, z) => hoeheAufFlaeche(feld, x, z))),
    [grundvorkommen, zuwanderer, einzeltiere, regionsinhalt?.id, kreaturen, feld, kollision, verbraucht],
  );
  // D734: welche Gelenktiere der Vorlauf zeichnet. Der Text hält die Liste stabil, wenn nur einzelne Tiere wechseln.
  const gelenktiere = Object.keys(GELENKARTEN).filter(k => vorkommen.some(v => v.kreatur === k)).join();
  const gelenkarten = useMemo(() => gelenktiere.split(',').filter(Boolean).map(k => GELENKARTEN[k]), [gelenktiere]);

  const senke = useMemo<Pegelsenke | null>(
    () => (regent && (geheilt || GEHEILT_ANSICHT) && !flutholz.length ? { x: regent.ort[0], z: regent.ort[1], ...HEIL_PEGEL, kern: feld.staubecken ? 32 : 0 } : null),
    [regent, geheilt, flutholz],
  );
  /** D1367: Geheilt oder besiegt, der Pfropf ist weg und das Wasser läuft ab. Der Deckel deckt dann nur noch, was auch danach tief genug bleibt. */
  const ausgelaufen = !!flutholz.length && (!!geheilt || GEHEILT_ANSICHT || regent?.gestalt === null);
  /** D1786: Die Anzeige im Schieberhaus ist vor dem Sieg leer, danach zählt sie den Bestand, geheilt den Menschen. Wortlaut aus den Ortstexten; `?flutstand` hält auch sie für Bilder an. */
  const wehrmeldung = useMemo(() => {
    const texte = REGENTEN.get('flussvater')?.ortstexte;
    return !wehrhuette || !texte || !(ausgelaufen || Number(ORTSPARAMETER.get('flutstand')) > 0) ? [] : meldungen(geheilt || GEHEILT_ANSICHT ? texte.heilung : texte.sieg);
  }, [wehrhuette, ausgelaufen, geheilt]);
  const brutgelege = useMemo(() => baueBrutgelege(regionsinhalt?.id, regent?.kreatur, regent?.ort,
    !!geheilt, (x, z) => hoeheAufFlaeche(feld, x, z)), [regionsinhalt?.id, regent, geheilt, feld]);
  useEffect(() => () => brutgelege?.entsorge(), [brutgelege]);

  /** D1313: Im Staubecken ist die feine Fassung so gross wie im Zielbild. */
  /** D1314: unsichtbare Oberfläche des trüben Beckens, nur für die Bildtiefe; zuletzt gezeichnet, von unten nicht da. */
  const beckentiefe = useMemo(() => {
    const g = baueBeckentiefe(feld, WEHRZIEL_AN); if (!g) return null;
    const netz = new THREE.Mesh(senke ? senkePegel(g, senke) : g, flutfallMaterial(new THREE.MeshBasicMaterial({ colorWrite: false, transparent: true, depthWrite: true })));
    netz.name = 'Beckentiefe'; netz.renderOrder = 6; netz.raycast = () => {}; return netz;
  }, [feld, senke]);
  useEffect(() => () => { beckentiefe?.geometry.dispose(); beckentiefe?.material.dispose(); }, [beckentiefe]);
  /** D1360: Deckel unter dem undurchsichtigen Wasser, vor allem Übrigen gezeichnet; `?beckendeckel=0` rechnet den Boden darunter wie zuvor. */
  const beckendeckel = useMemo(() => {
    const g = ORTSPARAMETER.get('beckendeckel') === '0' ? null : baueBeckendeckel(feld, ausgelaufen); if (!g) return null;
    const netz = new THREE.Mesh(senke ? senkePegel(g, senke) : g, baueDeckelMaterial());
    netz.name = 'Beckendeckel'; netz.renderOrder = -600; netz.raycast = () => {}; return netz;
  }, [feld, senke, ausgelaufen]);
  useEffect(() => () => { beckendeckel?.geometry.dispose(); beckendeckel?.material.dispose(); }, [beckendeckel]);
  const grosserWels = GROSSER_WELS && !!feld.staubecken && regent?.kreatur === 'flussvater';
  // D1028: Im Staubecken liegt auch die alte Fassung in der Rinne; sie steht sonst auf der Kiesbank.
  const regentLager = useMemo(() => ((WELSFEIN || feld.staubecken) && regent?.kreatur === 'flussvater'
    ? wehrlager((x, z) => hoeheAufFlaeche(feld, x, z), regent.ort[0], regent.ort[1], feld.staubecken ? 6 : 3, feld.staubecken?.einlass, grosserWels ? WELSGROESSE : 1) : null), [regent, feld, grosserWels]);
  // D1025, D1028: Er hängt am Wasserspiegel, im flachen Bach trägt ihn das Bett. `taucht`: So viel tiefer liegt er von weitem.
  const regentWasser = useMemo(() => {
    if (!regentLager) return null;
    const bett = hoeheAufFlaeche(feld, regentLager.x, regentLager.z), t = TIEFGANG[grosserWels ? 'gross' : WELSFEIN ? 'fein' : 'alt'];
    const spiegel = (feld.staubecken?.spiegel ?? bett + feld.wasserTiefe(regentLager.x, regentLager.z)) - (!flutholz.length && (geheilt || GEHEILT_ANSICHT) ? HEIL_PEGEL.tiefe : 0);
    const y = wehrhoehe(bett, spiegel, t);
    return { y, /** D1367: Er sinkt mit dem Wasser. */ faellt: flutholz.length ? () => wehrhoehe(bett, spiegel - FLUTPEGEL[1], t) - y : undefined, taucht: y - wehrhoehe(bett, spiegel, t, .6) };
  }, [regentLager, feld, geheilt, grosserWels, flutholz]);
  const regentOrt = useMemo<[number, number, number] | null>(
    () => (regentLager
      ? [regentLager.x, regentWasser!.y, regentLager.z]
      : regent
      ? [regent.ort[0], hoeheAufFlaeche(feld, regent.ort[0], regent.ort[1]) + REGENT_WASSERHOEHE, regent.ort[1]]
      : null),
    [regent, regentLager, regentWasser, feld],
  );

  const regentenbild = useRef<Regentenbild | null>(null);
  /** D1313: Der Schwanz des grossen Welses liegt zur Seite; die Körpermitte im Kampf ist die seines geraden Teils, dort sitzen auch die Bögen. */
  const regentVor = grosserWels ? regentenkampf?.kampf.gross?.vor ?? 0 : 0;
  const regentengegner = useMemo<Regentengegner | undefined>(() => {
    if (!regentenkampf || !regentOrt) return undefined;
    const achse = regentLager?.drehung ?? 0;
    return { ...regentenkampf, ...(grosserWels && { kampf: grosseFassung(regentenkampf.kampf), tiefgang: TIEFGANG.gross }), bild: regentenbild,
      ort: { x: regentOrt[0] - Math.sin(achse) * regentVor, z: regentOrt[2] - Math.cos(achse) * regentVor, achse } };
  }, [regentenkampf, regentOrt, regentLager, grosserWels, regentVor]);
  useEffect(() => { if (!regentengegner) regentenbild.current = null; }, [regentengegner]);

  const funde = useMemo(
    () => (fundstellen ?? []).map(f => {
      // D1315: Mit dem Staubecken läge die Marke am Stauwehr mitten im Wasser vor dem Flussvater. Sie steht dann am Ufer.
      const [x, z] = f.id === 'stauwehr' && feld.staubecken ? feld.staubecken.plan.fund : f.ort;
      const leseabstandAmBauwerk = moor ? f.leseabstandAmBauwerk : undefined;
      // Am Türblatt und bei den Sachen des Stücks zählt die wirkliche Lage, kein Ersatzstein.
      const position: [number, number, number] = AKTIONSBLICK_AN && leseabstandAmBauwerk === undefined && !STUECKSACHEN.has(f.id)
        ? freieMarke(x, z, (u, v) => hoeheAufFlaeche(feld, u, v), kollision, SPIELER_RADIUS)
        : [x, hoeheAufFlaeche(feld, x, z), z];
      // Höhe des Türblatts über den Dielen, unabhängig vom Gelände vor der Schwelle.
      if (AKTIONSBLICK_AN && leseabstandAmBauwerk !== undefined && hochrunstBoden)
        position[1] = hochrunstBoden.getAttribute('position').getY(0);
      return { id: f.id, leseabstandAmBauwerk, position };
    }),
    [fundstellen, feld, moor, kollision, hochrunstBoden],
  );

  // D1514: Nur beim Weltaufbau. Türlage wie beim Putzhaus aus dem Hausgenerator lesen.
  const rastmarken = useMemo(() => {
    if (!AKTIONSBLICK_AN) return;
    const marken = new Map<string, [number, number, number]>();
    const boden = aufsatzboden(feld);
    for (const o of ORTE.values()) {
      if (o.region !== regionsinhalt?.id || o.art !== 'zuflucht') continue;
      const [x, z] = nachMetern(o.ort, welt.bbox);
      const i = welt.gebaeude.findIndex(g => imPolygon(o.ort, g.punkte));
      const g = welt.gebaeude[i];
      const liegtAufHaus = ({x,z}: {x:number; z:number}) => imPolygon([x,z],g.punkte.map(p => nachMetern(p,welt.bbox)));
      const dorf = DORFHEUTE_AN && !moor && g && !(WIRTSHOF_AN && liegtAufHaus(WIRTSHAUS))
        && !(MILBINGERHOF_AN && liegtAufHaus(PUTZHAUS));
      const haus = lod2 ? { ...g, lod2: lod2[i] } : g;
      const tuer = g && nimmOeffnungen(() => baueGebaeude(welt, boden,
        [dorf ? { ...haus, fassade: [...FASSADEN.values()].find(f => f.region === 'oental' && imPolygon(f.ort,g.punkte)) ?? null,
          hausnutzung: WESTVERFALL_AN ? regionsinhalt?.hausnutzung?.find(n => imPolygon(n.ort,g.punkte)) : undefined } : haus],
        bewohnt, undefined, moor), !dorf).tuer;
      marken.set(o.id, freieMarke(x, z, (u, v) => hoeheAufFlaeche(feld, u, v), kollision, SPIELER_RADIUS, tuer));
    }
    return marken;
  }, [welt, feld, regionsinhalt, lod2, bewohnt, moor, kollision]);

  const ortsmarken = useMemo<Ortsmarke[]>(
    () => [...(orte ?? []).map((o): Ortsmarke => ({
      id: o.id, art: o.art, figur: o.figur, blick: o.blick, gang: o.gang, farben: o.farben, abends: o.abends, abendweg: o.abendweg, tag: o.tag,
      tuer: hausbestand?.tueren.get(o.id),
      position: rastmarken?.get(o.id) ?? [o.ort[0], hoeheAufFlaeche(feld, o.ort[0], o.ort[1]), o.ort[1]],
    })),
    // D1786: die Hüttentür am Wehr. Der Punkt liegt vor dem Blatt, sonst nähme die Wand die Sicht.
    ...(SCHIEBERHAUS_AN && wehrhuette ? [{ id: SCHIEBERHAUS.id, art: 'bewohner' as const, ab: 2, stumm: true, position: [wehrhuette.tuer[0] - .25, wehrhuette.tuer[3], wehrhuette.tuer[1]] as [number, number, number] }] : [])],
    [orte, feld, rastmarken, hausbestand, wehrhuette],
  );

  const start = useMemo<[number, number, number]>(() => {
    const [x, z] = startPosition ?? [0, 0];
    return [x, hoeheAufFlaeche(feld, x, z), z];
  }, [feld, startPosition]);
  const felsArt = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('felsprobe') : null;
  const felsX = start[0] - Math.sin(startBlick) * 8 + Math.cos(startBlick) * 2;
  const felsZ = start[2] - Math.cos(startBlick) * 8 - Math.sin(startBlick) * 2;

  // Der Detailring speichert nur Grundfarbe und Gelände. Sein Licht folgt weiter unten
  // per Uniform dem Zweisekundentakt des Tages. Nur beim groben Ersatz steckt es im Netz.
  const fernDetail = !!fernland?.detail;
  const zwischen = useMemo(() => fernDetail && !istAus('kulisse') && ORTSPARAMETER.get('zwischenland') !== '0'
    ? baueZwischenland(feld, welt.hoeheMin) : undefined, [fernDetail, feld, welt.hoeheMin]);
  useEffect(() => () => zwischen?.geo.dispose(), [zwischen]);
  const fernGeo = useMemo(
    () => (fernland ? baueFernland(fernland, welt, {
      dunst: s.horizont, sonne: s.sonne, sonneStaerke: s.sonneStaerke,
      umgebung: s.umgebung, umgebungStaerke: s.umgebungStaerke,
      sonnenstand: s.sonnenstand,
      beweglicherDunst: MILBINGERLICHT_AN,
      glattesFernlicht: LOOK_FELS_AN && STIMMUNG_MESSLAUF === STIMMUNG.zielbildfels,
    }, FERNHALB_AN ? FERN_FEIN_BIS_M : Infinity, zwischen) : null),
    [fernland, welt, zwischen, fernDetail ? null : s],
  );
  const fernMaterial = useMemo(() => baueFernlandMaterial(MILBINGERLICHT_AN, fernDetail, !!zwischen), [fernDetail, zwischen]);
  useEffect(() => stelleReliefLicht(fernMaterial, {
    dunst: s.horizont, sonne: s.sonne, sonneStaerke: s.sonneStaerke,
    umgebung: s.umgebung, umgebungStaerke: s.umgebungStaerke, sonnenstand: s.sonnenstand,
  }), [fernMaterial, s]);
  useEffect(() => () => fernMaterial.dispose(), [fernMaterial]);
  useEffect(() => () => { fernGeo?.dispose(); }, [fernGeo]);

  // Beim Lesen eines Fragments wechseln Fundtext und Bewohner. Solange
  // die Lichtwerte gleich bleiben, können Gelände und Bauten bestehen bleiben.
  const randlicht = useMemo(() => ({ farbe:s.randFarbe, staerke:s.randStaerke }), [s.randFarbe,s.randStaerke]);

  // Die Verdeckung zeichnet die Welt ins eigene MSAA-Ziel. Auf dem Canvas folgt nur ein bildfüllendes Dreieckspaar.
  const direktMitTiefe = aoStaerke(1.4) <= 0 && !konturAn(!HOFBAU_AN);
  return (
    <Canvas
      // ADR-0015: three r18x hat PCFSoftShadowMap entfernt (R3F-Vorgabe bei `true`) und fiel mit
      // Warnung auf PCFShadowMap zurück — die filtert jetzt selbst weich (Vogel-Disk). Ausdrücklich.
      shadows={qualitaet.schatten && !istAus('schatten') ? SCHATTENART : false}
      frameloop={bildablauf.ablauf}
      dpr={LOOK_FELS_DICHTE !== null ? LOOK_FELS_DICHTE : [1, qualitaet.dpr]}
      camera={{ fov: 55, near: 0.2, far: KAMERA_FERN, position: [0, GROESSE.kameraHoehe, GROESSE.kameraAbstand] }}
      // Das Vorschaubild der Spielstände entsteht seit D1806 im selben Bild, gleich nach dem Zeichnen. Den Zeichenpuffer danach
      // aufzuheben kostet womöglich je Bild eine Kopie; `?zeichenpuffer=0` lässt es weg, bis der M1 die Bildzeit gemessen hat.
      gl={{ ...glPruefung(), antialias: direktMitTiefe, depth: direktMitTiefe, alpha: false, powerPreference: 'high-performance',
        ...(OBERFLAECHE && ORTSPARAMETER.get('zeichenpuffer') !== '0' && { preserveDrawingBuffer: true }) }}
    >
      <Pausenuhr />
      <Aufbauablauf fertig={bildablauf.fertig} />
      {OBERFLAECHE && <Spielbildspeicher pause={angehalten} />}
      {BILDSTAPEL > 0 && <Stapelgrenze grenze={BILDSTAPEL} />}
      <Spurkontext.Provider value={spuren}>
      <WasserUmgebung werte={{ zenit: s.zenit, horizont: s.horizont, dunst: s.nebel,
        sonne: s.sonne, sonnenstand: s.sonnenstand, kalender: s.kalender, scheibe: s.scheibe, hof: s.hof,
        atmosphaere: s.atmosphaere, mittagslicht: s.mittagslicht }}>
      <Beleuchtung s={s} tageszeit={tageszeit + kalendertag} tallicht={tallicht} moorzeit={TORFSTADEL_AN && moor ? tageszeit : undefined} ziel={ref} wiesenbereich={wiesenbereich}
        hofgiebel={!HIMMEL_PHYSIK_AN && !STIMMUNG_MESSLAUF ? hoflagen.find(h => h.modell === 'hof-708') : undefined} fernMaterial={fernMaterial} geheilt={!!geheilt || GEHEILT_ANSICHT} />
      {!istAus('kulisse') && fernGeo && (
        <mesh geometry={fernGeo} material={fernMaterial} frustumCulled={false} renderOrder={ZEICHENFOLGE.fernland} />
      )}
      {siedlungsreste.length > 0 && <Siedlungsreste orte={siedlungsreste} />}
      {zwischen && fernGeo && (
        <mesh name="Zwischenland" geometry={zwischen.geo} material={fernMaterial} frustumCulled={false} renderOrder={ZEICHENFOLGE.zwischenland} />
      )}
      {beckentiefe && <primitive object={beckentiefe} />}
      {beckendeckel && <primitive object={beckendeckel} />}
      <Terrain hausbestand={hausbestand} wild={istAus('baeume') ? undefined : wild} kameradach={kameradach} gras={gras} zwischen={zwischen} region={regionsinhalt?.id} klause={klause} welt={welt} terrain={terrain} feld={feld} kacheln={kacheln} ziel={ref} senke={senke} moor={moor} lod2={lod2}
               strassen={strassen} strassenmaske={strassenmaske} strassenwuchs={strassenwuchs} bewohnt={bewohnt} wiesenbereich={wiesenbereich}
               becken={beckenStufe} beckenLod0={beckenLod0 || undefined} beckenLive={beckenLive}
               beckenBewuchs={beckenSpielstufen?.bewuchs} wehrwasser={wehrwasser}
               props={istAus('baeume') ? LEERE_PROPS : props}
               dichte={istAus('gras') ? 0 : qualitaet.gras} weite={qualitaet.weite}
               rand={randlicht}
               fenster={s.fenster ?? 0} />
      {hoflagen.length > 0 && <HofbauSchicht lagen={hoflagen} />}
      {rohrkolk && <primitive object={rohrkolk.mesh} />}
      {nutzbeete && <primitive object={nutzbeete.mesh} />}
      {sandkasten && <primitive object={sandkasten.gruppe} />}
      {(felsArt === 'ki' || felsArt === 'scan') && <Suspense fallback={null}>
        <FelsVergleich art={felsArt} position={[felsX, hoeheAufFlaeche(feld, felsX, felsZ), felsZ]} />
      </Suspense>}
      <object3D ref={ref} position={start}>
        {/* Eigene Suspense-Grenze (G-134): Ein ladendes GLB darf nicht die ganze Szene
            aufhalten — ohne Grenze verwirft React beim ersten Aufbau den gesamten
            Baum samt allen `useMemo` (Klippen, Baender, Kacheln) und rechnet ihn nach
            jedem geladenen Modell neu. */}
        <Suspense fallback={null}>
          <SpielerFigur naesse={kleidernaesse} getragen={kleidung?.stoff} gier={gier} schritt={schritt} reittier={reittier} kampf={kampfFigur} waffenStufen={waffenStufen} waffenwahl={waffenwahl}
                        hoeheAn={trittflaeche(feld).hoehe} landung={landung} luft={luft}
                        rand={randlicht} />
        </Suspense>
      </object3D>
      {beckenLive && beckenProbe && talwandelBestaetigt && !beckenNahTrocken && (!beckenFern || (qualitaet.gras > 0 && !istAus('gras'))) &&
        <BeckenRastwechsel ziel={ref} rahmen={beckenProbe.rahmen} trocken={beckenNahTrocken}
          bestaetigt={talwandelBestaetigt} onTrocken={setBeckenNahTrocken}
          weite={qualitaet.weite} rechteckig={beckenFern} />}
      {pegellatte && <FesteNetze><primitive object={pegellatte.netz} /></FesteNetze>}
      <Gespraechsbild spieler={ref} hoeheAn={(x, z) => trittflaeche(feld).hoehe(x, z)} />
      <Spieler gurt={gurt} lernbogen={lernbogen} lastKg={lastKg} naesse={kleidernaesse} stoff={kleidung?.stoff} eimer={eimer} erholung={kleidung?.erholung} feld={feld} treiber={treiber} beckenStufe={beckenStufe} wehrwasser={wehrwasser} beckenRahmen={beckenProbe?.rahmen}
               ziel={ref} gier={gier} neigung={neigung}
               schritt={schritt} kollision={kollision} ausdauer={kraft} sprintAktiv={sprintAktiv}
               reitet={reitetRef} gleiterFrei={gleiterRef} onGleiten={onGleiten}
               anzug={anzugRef} tauchluft={tauchluft} tauchlage={tauchlage} onKoerper={onKoerper} landung={landung} luft={luft}
               meldeRand={meldeRand} stoecke={stoecke} kampfSperre={kampfSperre} kampfZielt={kampfZielt} kampfFigur={kampfFigur} imKampf={!!kampfplatz}
               sprung={spielerSprung} freieKampfBewegung={freieKampfBewegung} rollenzustand={rollenzustand} durchlass={langort} />
      {kampfplatz ? (
        // Unter `Suspense`: Der Keiler lädt sein Modell. Ohne Grenze hielte das die ganze Szene an.
        <Suspense fallback={null}>
          <Kampfplatz gurt={gurt} wildplaetze={wildplaetze} lernbogen={lernbogen} ziel={ref} gier={gier} feld={feld} kollision={kollision}
                      ausdauer={kraft} gesperrt={kampfSperre} stand={kampfStand} figur={kampfFigur}
                      waffenwahl={waffenwahl} rollenzustand={rollenzustand} lebensvorrat={lebensvorrat}
                      zielt={kampfZielt} aufstellung={kampfAufstellung} marionette={marionettenkampf} verhaertet={kampfVerhaertet} nurErloesen={kampfErloesen} regent={regentengegner} kleidung={kleidung} wildtierOrt={wildtierOrt} onEnde={kampfEnde} marke={kampfMarke} flasche={kampfFlasche} waffenStufen={waffenStufen} nacht={kampfNacht} richtung={kampfRichtung}
                      abschluss={kampfAbschluss}
                      onRueckzug={kampfRueckzug} rueckzugSichtweite={kampfRueckzug ? KREATUR_SICHT : undefined}
                      key={kampfAbschluss?.kennung ?? (kampfEnde ? `welt-${kampfAufstellung?.join(',')}` : 'platz')} />
        </Suspense>
      ) : (
        <FreieSpieleraktionen gurt={gurt} lernbogen={lernbogen} lebensvorrat={lebensvorrat} weltleben={weltleben} ziel={ref} gier={gier} feld={feld} kollision={kollision}
          ausdauer={kraft} gesperrt={kampfSperre} figur={kampfFigur} waffenwahl={waffenwahl} waffeWeg={eimer?.waffeWeg} rollenzustand={rollenzustand}
          waffenStufen={waffenStufen} richtung={kampfRichtung}
          freieEingabe={() => !angehalten && !reitetRef.current && freieKampfBewegung.current.boden
            ? freieKampfBewegung.current : null} />
      )}
      <Liegende liste={liegende} feld={feld} />
      {stegAmUnterstand(regionsinhalt?.id, BEWOHNER_AN) && <Bachsteg feld={feld} />}
      {eimer && <Suspense fallback={null}><Stuecksachen feld={feld} orte={funde} /></Suspense>}
      {feld.wildbach && <Wildbach feld={feld} bach={feld.wildbach} ziel={ref} />}
      {bachplatz && <Suspense fallback={null}><Bachplatz feld={feld} platz={bachplatz} ziel={ref} /></Suspense>}
      {eimer && <Eimertraeger anschluss={eimer} ziel={ref} gier={gier} schritt={schritt} kampf={kampfFigur} imKampf={!!kampfplatz}
        hoeheAn={trittflaeche(feld).hoehe} />}
      {funde.length > 0 && (
        <><Fundstellen orte={funde} ziel={ref} gelesen={gelesen ?? LEER} onFund={AKTIONSBLICK_AN ? undefined : onFund} />
          {schluesselLiegt && (!langort || leibWeg) && <Schieberschluessel ort={funde.find(f => f.id === SCHIEBERHAUS.fund)?.position} hoehe={(x, z) => hoeheAufFlaeche(feld, x, z)} ziel={ref} gelesen={!!gelesen?.has(SCHIEBERHAUS.fund)} nimm={onSchluessel} />}</>
      )}
      {(ortsmarken.length > 0 || AKTIONSBLICK_AN) && (
        <Orte orte={ortsmarken} ziel={ref} onNah={onOrtNah}
              blick={AKTIONSBLICK_AN ? { kollision, gier, schritt, reitet: !!reittier, funde, gelesen: gelesen ?? LEER } : undefined}
              sicht={SICHTKNOPF_AN ? { kollision, schritt } : undefined}
              tageszeit={tageszeit} kampf={kampfFigur}
              hoeheAn={trittflaeche(feld).hoehe} />
      )}
      {lagerstellen && lagerstellen.length > 0 && (
        <Lagerstellen stellen={lagerstellen} nacht={tageszeit >= 0.86 || tageszeit < 0.2} ziel={ref}
                      hoeheAn={(x, z) => hoeheAufFlaeche(feld, x, z)} />
      )}
      {brutgelege && <FesteNetze><primitive object={brutgelege.gruppe} /></FesteNetze>}
      {flutholz.length > 0 && <Flutgang feld={feld} offen={ausgelaufen} />}
      {WEHRZIEL_AN && wehrbau && flutholz.length > 0 && <Wehrsturz feld={feld} sperren={feldkreise} />}
      {wehrbau && <Wehrbild bau={wehrbau} spiegel={feld.staubecken!.spiegel} achse={feld.staubecken!.plan.damm.linie[0]![0]} huette={wehrhuette} />}
      {wehrhuette && wehrschrift && <Wehrhuettenbild huette={wehrhuette} spiegel={feld.staubecken!.spiegel} traufe={feld.staubecken!.spiegel + feld.staubecken!.plan.wehr!.ziel!.huette!.traufe} texte={wehrschrift} zeilen={wehrmeldung} />}
      {flutholz.length > 0 && <Suspense fallback={null}><FlutholzScans feld={feld} holz={flutholz} /></Suspense>}
      {FLUTKAMPF_AN && langort && wehrbau && <Flutkampf kampf={regentenbild} leib={langort} lampen={wehrlampen} sirene={[langort[0], 844]} tot={!!geheilt || !regent?.gestalt} ziel={ref} />}
      {bretterweg && langort && <Stegbruch steg={bretterweg} feld={feld} mitte={[langort[0], langort[2]]} leib={leibkreise} kampf={regentenbild} tot={!!geheilt || !regent?.gestalt} ziel={ref} />}
      {regent && regentOrt && (
        <Regentenort ort={regentOrt} lang={langort} tafel={wehrtafel} freigeben={() => { setLeibWeg(true); /* D1789: Der zerfallene Leib hält niemanden mehr auf. */ for (const h of leibkreise) h.x = 1e9; }} gerastet={talwandelBestaetigt === true} lager={regentLager?.drehung} taucht={regentWasser?.taucht} faellt={regentWasser?.faellt} vor={regentVor} groesse={grosserWels ? WELSGROESSE : 1} kreatur={regent.kreatur} gestalt={regent.gestalt} geheilt={!!geheilt || GEHEILT_ANSICHT} ziel={ref} onNah={onRegentNah} kampf={regentenbild} hoeheAn={(x, z) => hoeheAufFlaeche(feld, x, z)} />
      )}
      {!istAus('bauwerke') && BAUWERKE.length > 0 && (
        <Bauwerke ziel={ref} rand={randlicht} feld={feld} tageszeit={tageszeit} />
      )}
      {vorkommen.length > 0 && (
        <>{BAUVORLAUF_AN && <Tiervorlauf arten={gelenkarten} />}
        <Kreaturen begleiter={begleiter} vorkommen={vorkommen} fadenwirt={fadenwirt} befallen={befallen} ziel={ref} gier={gier}
                   wetter={WETTER_AN ? WETTER : undefined} baeume={WETTER_AN && !istAus('baeume') ? props : undefined}
                   kleidung={kleidung} gras={gras} schritt={schritt} leiserTritt={leiserTritt}
                   gurt={kampfplatz ? undefined : gurt} naehe={naehe} onBegegnung={onBegegnung} verbraucht={verbraucht} flieht={flieht}
                   rand={randlicht}
                   hoeheAn={trittflaeche(feld).hoehe} tiefeAn={feld.wasserTiefe} wasser={tierwasser(feld)} kollision={kollision} /></>
      )}
      <Kamera kameradach={kameradach} ziel={ref} gier={gier} neigung={neigung} feld={feld} kollision={kollision} kampf={kampfFigur} />
      {WAFFENFEIN && <Waffenlicht />}
      {GESPRAECHSNAH_AN && !KAMERA_MESSLAUF && <Gespraechskamera spieler={ref} versperrt={() => kameraVersperrt(kollision, (x, z) => hoeheAufFlaeche(feld, x, z))} />}
      <EzBaumProbe ziel={ref} lokal={HOF_GRUEN_AN} milbinger={MILBINGERLICHT_AN && !!wiesenbereich} />
      {LOOK_FELS_AN && !istAus('kronen') && !(SCAN_BAEUME_AN && BAUWERKE.some(b => b.name === 'felsmulde' && (b.dateien.includes('baeume') || (SCAN_BUESCHEL_AN && b.dateien.includes('bueschel'))))) && <Suspense fallback={null}><Rahmenkronen hoeheAn={(x, z) => hoeheAufFlaeche(feld, x, z)} /></Suspense>}
      {/* D210: Bloom und Lichtschaechte (ADR-0012, Hebel 6); `?bloom=0`, `?schacht=0` zum Vergleich. */}
      <ProgrammwacheAmBild />
      <Kontur figur={ref} gier={gier} nebel={nebelkasten} an={konturAn(!HOFBAU_AN)} felsAtmosphaere={LOOK_FELS_AN && STIMMUNG_MESSLAUF === STIMMUNG.zielbildfels} ao={aoStaerke(1.4)} aoRadius={aoReichweite(8)}
              bloom={0.12} schacht={0.45} sonne={s.sonnenstand} sonnenFarbe={s.sonne} klarheit={s.klarverlauf ?? 0} hoeheAn={(x, z) => hoeheAufFlaeche(feld, x, z)} />
      {LAUBTIEFE_AN && <Laubtiefe />}
      <Messung melde={onMessung} feld={feld} />
      {spuren && <Spurzeichnung spuren={spuren} />}
      </WasserUmgebung>
      </Spurkontext.Provider>
    </Canvas>
  );
}

/**
 * D180: Wegelager sichtbar machen. Tags eine kalte Feuerstelle (Steinkreis, Scheite), nachts
 * Flamme, flackerndes Punktlicht und zwei Fackeln — die Gefahr ist von Weitem lesbar, bevor
 * die 22-m-Grenze greift. Nur Primitive, keine Assets.
 */
function Lagerstellen({ stellen, nacht, hoeheAn, ziel }: {
  stellen: readonly { x: number; z: number }[]; nacht: boolean; hoeheAn: (x: number, z: number) => number;
  ziel: React.RefObject<THREE.Object3D | null>;
}) {
  useEffect(() => () => lagerTon(Infinity, false), []);
  const lichter = useRef<(THREE.PointLight | null)[]>([]);
  const flammen = useRef<(THREE.Mesh | null)[]>([]);
  useSpielbild(({ clock }) => {
    const t = clock.elapsedTime;
    const p = ziel.current?.position;
    lagerTon(p ? Math.min(...stellen.map(l => Math.hypot(l.x - p.x, l.z - p.z))) : Infinity, nacht);
    lichter.current.forEach((l, i) => { if (l) l.intensity = 14 + 5 * Math.sin(t * 9 + i) + 3 * Math.sin(t * 23 + i * 2); });
    flammen.current.forEach((f, i) => {
      if (!f) return;
      f.scale.y = 1 + 0.18 * Math.sin(t * 11 + i * 3);
      if (PHYSIK_AKTIV) f.position.y = .05 + .4 * f.scale.y;
    });
  });
  return (
    <group>
      {stellen.map((l, i) => {
        const y = hoeheAn(l.x, l.z);
        return (
          <group key={i} position={[l.x, y, l.z]}>
            {Array.from({ length: 8 }, (_, k) => {
              const a = (k / 8) * Math.PI * 2;
              return <mesh key={k} position={[Math.cos(a) * 0.7, 0.1, Math.sin(a) * 0.7]} castShadow>
                <dodecahedronGeometry args={[0.18, 0]} /><meshStandardMaterial color="#6b675f" flatShading />
              </mesh>;
            })}
            {[0, 1, 2].map(k => (
              <mesh key={k} position={[0, 0.12, 0]} rotation={[0, (k / 3) * Math.PI, Math.PI / 2 - 0.25]}>
                <cylinderGeometry args={[0.06, 0.07, 1.0, 5]} /><meshStandardMaterial color={nacht ? '#3a2616' : '#4a3422'} flatShading />
              </mesh>
            ))}
            {nacht && <>
              <mesh ref={m => { flammen.current[i] = m; }} position={[0, 0.45, 0]}>
                <coneGeometry args={[0.3, 0.8, 6]} /><meshBasicMaterial color="#ffa640" toneMapped={false} />
              </mesh>
              <pointLight ref={p => { lichter.current[i] = p; }} position={[0, 1.2, 0]} color="#ff9a44" distance={22} decay={LICHTABFALL_AN ? 2 : 1.6} />
              {[[-3, 2], [3, -2]].map(([fx, fz], k) => (
                <group key={k} position={[fx, hoeheAn(l.x + fx, l.z + fz) - y, fz]}>
                  <mesh position={[0, 0.9, 0]}><cylinderGeometry args={[0.04, 0.05, 1.8, 5]} /><meshStandardMaterial color="#3a2a1a" /></mesh>
                  <mesh position={[0, 1.9, 0]}><sphereGeometry args={[0.12, 6, 5]} /><meshBasicMaterial color="#ffb050" toneMapped={false} /></mesh>
                </group>
              ))}
            </>}
          </group>
        );
      })}
    </group>
  );
}
