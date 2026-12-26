---
last-reviewed: 2026-12-26
shelf-life-days: 60
---
# Häuser und Wasser im Spielstand (A-62)

## Dritte Nachbesserung am 26.12.2026 · D1496 bis D1500

In den vorgelegten Bildern `.cache/bilder/haus2/paar1.jpg` und `paar2.jpg` fehlen rechts Häuser. In `paar1.jpg` steht links in der zweiten Reihe eine helle Laibung vor der Landschaft. Die folgenden Ergebnisse stammen aus Node. Die Spielprobe nach der Änderung steht aus.

1. **Haus und Garten.** [terrain.ts](../src/world/terrain.ts) baut Podest und Stufen mit den übrigen Teilen direkt in dieselben Puffer. Mit `?hauszugang=1` erhielt die ganze Hauskachel zusätzlich das Attribut `laibung`. Der [Garten](../src/world/baender.ts) im selben Zeichenpuffer hatte es nie. Three verwarf beim Zusammenfügen die gesamte gemischte Gruppe. Beide Quellen liefern jetzt drei Float32-Werte je Ecke. Am Garten und außerhalb der Laibungen ist der Vektor null. Die Indexform war hier gleich.
2. **Abbruch.** [RegionsSzene.tsx](../src/scenes/RegionsSzene.tsx) und [kachelgruppen.ts](../src/world/kachelgruppen.ts) ließen nach einem fehlgeschlagenen Zusammenbau die Gruppe weg. Sie brechen jetzt auch ohne Kachelpuffer und bei gestaffelten Kopien mit den Hausnummern der betroffenen Kachel, Teil, Indexform und Attributlisten ab. [hausindex.ts](../src/world/hausindex.ts) übernimmt die Herkunft für Körper und Feinteile. Die [Gegenprobe](../tests/kachelgruppen.test.ts) lässt das Gartenattribut absichtlich weg.
3. **Prüfung bis zum Zeichenpuffer.** Das bisherige Aufmaß endete vor dem Zusammenbau mit den Gärten. Der [neue Test](../tests/hauskacheln.test.ts) scheiterte vor der Korrektur auf Basis `630e80ec` mit `hauszugang=1` in beiden Regionen (Exit 1). Three meldete `Make sure all geometries have the same number of attributes.` Beim Kachelbau fehlte in Fahlmoos Gruppe `12:2` (Index 1) und im Œntal Gruppe `6:0` (Index 2, Häuser 98, 99 und 102). Nach der Korrektur bestanden beide Schalterstände mit `node --import tsx --test --test-timeout=60000 tests/hauskacheln.test.ts` in 29,55 s laut Node-Testbericht.
4. **Sichtseite.** Die vier Flächen einer Laibung zeigen in die Öffnung. Von innen konnte die Kamera etwa die Oberseite der Brüstung sehen, obwohl die Wand einseitig ist. [terrain.ts](../src/world/terrain.ts) liefert die Ebene der Fassade jetzt immer. [hausmaterial.ts](../src/world/hausmaterial.ts) blendet das gesamte Laibungsdreieck aus, sobald die Kamera auf der Innenseite steht. Diese Regel für nicht ausgebaute Innenräume gilt auch ohne Schalter. Sie verändert weder die Lage der Wand noch den Kamerastand. Der [Strahltest](../tests/hauszugang.test.ts) prüft Haus 1103, der [Anschlusstest](../tests/hausanschluss.test.ts) die Sichtseite ohne Schalter. Die Zugänge bleiben nach [echt.ts](../src/world/echt.ts) standardmäßig aus.

**Umfang und Prüfsetzungen.** [spielwelt.ts](../tools/spielwelt.ts) baut ganze Hauskacheln. Die Startecken vor der LoD2-Aufteilung ordnen jedem Haus seine Dreiecke im fertigen Puffer zu. Der Test erfasst 2.020 erzeugte Häuser im Œntal und 561 in Fahlmoos sowie den Modellhof 708 separat über den GLTFLoader ohne Bildmaterial. Zwölf freigehaltene OSM-Grundrisse im Œntal prüft er gegen die Sperre aus D155. Schieberhaus 70 gehört zu den gebauten Häusern. Je Haus müssen Geometrie und Wandfläche vorhanden sein und die Attribute in beiden Varianten übereinstimmen. Der Test zählt senkrechte Dreiecke aus Putz, Holz und Beton, bei Stein nur in den Grundrissebenen, damit Podeste keine fehlenden Wände ersetzen. Die Fläche in m² ist die halbe Länge des Kreuzprodukts zweier Kanten in m. Prüfsetzungen sind eine vertikale Normalkomponente unter 0,001 wie in [hausmessung.ts](../tools/hausmessung.ts) und 1 mm Abstandstoleranz zur Grundrissebene. Die geforderten 95 % der Fläche ohne Schalter erreicht jedes Haus.

## Frühere Nachbesserung am 26.12.2026 · D1496 bis D1500

`?hauszugang=1` schaltet die Nachbesserung ein. Die folgende Tabelle beschreibt den früheren Vergleich mit `144f30b0` vor der gemeinsamen Sichtseitenprüfung. Die [Geometrieprüfung](../tools/geometrie.ts) vergleicht auf demselben Zweig den ausgeschalteten und eingeschalteten Stand. Die beiden Bildpaare liegen lokal unter `.cache/bilder/haeuser/`.

| Prüffall | Œntal aus → an | Fahlmoos aus → an |
|---|---:|---:|
| Geprüfte Türen und Tore | 2.183 → 2.183 | 593 → 593 |
| Gebaute Zugänge, Plattenpaar als ein Zugang | 78 → 229 | 9 → 29 |
| Zugang ohne passende Tür | 0 → 0 | 0 → 0 |
| Zugang ohne Einbindung ins Gelände | 0 → 0 | 0 → 0 |
| Zugang ohne Steinwerkstoff | 0 → 0 | 0 → 0 |
| Fensterbrüstungen ohne Prüfung der Fassadenseite | 37.150 → 0 | 9.414 → 0 |
| Fußzugang breiter als 1,20 m | 68 → 0 | 9 → 0 |
| Ausgänge über 35° oder 0,25 m ohne ebenes Podest oder Treppenantritt | 163 → 0 | 21 → 0 |
| Hohe Gräser / Blüten neben dem Antritt von 1871 bei gleicher Saat | 9 / 2 → 9 / 2 | Bergwiese im Moor aus |

**Graue Fläche, haus-a Mitte.** Der [Strahltest](../tests/hauszugang.test.ts) setzt die Figur wie das Spiel mit 0,35 m Schulterabstand vor die Wand. Bei 60° Blickrichtung, 0,32 rad Neigung, 55° Bildwinkel und dem Mindestarm von 1,30 m steht die Kamera im Nachbarhaus 1103. Links unten trifft der Strahl die nach oben gerichtete Fensterbrüstung auf 24,015 m Höhe, 1,13 m über Gelände. Weder 1057 noch 1103 baut dort einen Zugang. Die einseitige Wand selbst verdeckt die Brüstung von innen nicht. Der [Hausshader](../src/world/hausmaterial.ts) übernimmt für die vier Laibungsflächen die Sichtseite der Wand. Der Vergleich zählt fehlende Seitenprüfungen, keine Bilder mit sichtbarem Fehler. Das ist eine Darstellungsregel für die nicht ausgebauten Innenräume. Kamera, Außenansicht der Öffnung und Schattengitter bleiben geometrisch unverändert.

**Wiese, haus-a unten.** Die lokale Git-Historie zeigt unterschiedliche Vorgaben in [echt.ts](../src/world/echt.ts). Auf `codex/spiel` verlangt die Bergwiese `bergwiese=1` wie schon vor `144f30b0`. Auf `leitung/gemeinsam` ist sie durch `2d49e152` eingeschaltet. Der Haus-Commit ändert keine Pflanzensperre. Der Zugang erhält keine zusätzliche Rodungszone. Das [Tor](../tools/hauszugang.ts) prüft in beiden Regionen die tatsächlich belegte Breite der Fußzugänge. Zusätzlich zählt es an 1871 die Wurzeln im vorderen Halbkreis von 8 m neben dem 1,20-m-Streifen mit Weg-, Wasser- und Wandprüfung vor der Entfernungsauswahl. Der Radius ist eine Prüfsetzung. Die Zahlen beziehen sich auf die Saat, die Breiten auf den Steinbau. Sie belegen keine gerenderten Pflanzen.

**Böschung, haus-b Mitte.** Vor Fahlmoos 434 liegen die ersten Schritte etwa 0,10 m unter der Schwelle. Weiter draußen ergeben sich 0,466 m Höhenunterschied und 37,9° größte Neigung. Hier entsteht ein 1,20 × 0,90 m großes Steinpodest. Vor Œntal 1871 steigt das Gelände wieder an. Die alte Treppe führte in den Hang. Die angepasste Schwelle mit Podest endet auf der Gehlinie 0,02 m über dem Boden.

**Prüfgrundlage und Grenzen.** [Vorgaben und Setzungen](../content/hauszugang.json) nach Flo vom 26.12.2026. Die [Vorfeldprobe](../src/world/freitreppe.ts) reicht 2,50 m weit, damit sie hinter den 2,20 m breiten Rand des Hausplanums kommt. Fünf Spuren im Abstand von 0,30 m, längs höchstens 0,20 m je Probe. Die Neigung ergibt sich aus Längs- und Quergefälle auf der gezeichneten Nahfläche, einschließlich der vorhandenen Höhenüberhöhung 1,15 aus `MASSSTAB`. Kleine Spitzen zwischen den Proben können entgehen. Bergseitig folgt die Schwelle dem Podest mit 0,02 m Zugabe wie am Türblatt. D740 liefert 0,90 m Podest, 0,29 m Auftritt, höchstens 0,17 m Steigung und 1:4 für Rampen. Ist kein gerader Lauf mit bis zu 14 Steigungen möglich, bleibt das Podest, etwa am talseitigen Tennentor 1747. Es gibt keine neue Wegführung oder Änderung der Spielerkollision. Die Prüfung belegt den geometrischen Aufstand, keine durchgehende Begehbarkeit und keine Tragfähigkeit des Untergrunds.

Die Wangen reichen 0,15 m unter die tiefsten Schnitte mit den Geländedreiecken der Stufen 0–3. Die Sohle folgt dem Gefälle. Der Prüfer liest die Eckpunkte und die vorhandene Sockelrolle 3 der Steinstufen und Hofplatten. Prüfsetzungen sind 1 mm Rechentoleranz, 5 cm für Mittenversatz und Wandanschluss sowie 2,5 cm für den Höhenanschluss der Schwelle. Für die Hofplatten gelten bis 0,60 m Abstand zur Wand und das Vorfeld von 1,65 m aus D307. Schlupftür und Tor können denselben Zugang nutzen. Eine geneigte Rampe allein zählt nicht als ebener Antritt. Ein durch ein Hofmodell ersetztes Gebäude im Œntal bleibt wie in W1 außerhalb des prozeduralen Hausbaus.

**Spielprobe der Leitung.** Mit W/A/S/D gehen und mit der Maus umsehen. Für den Vergleich jeweils nur `&hauszugang=1` entfernen. Bei 1057 auch seitlich von der Nachbarwand wegtreten.

- `?region=oental&absetzen=1486,-702,60&zeit=.45&hauszugang=1`
- `?region=oental&absetzen=362,-485,-71&zeit=.45&bergwiese=1&hauszugang=1`
- `?region=fahlmoos&absetzen=1953,1880,161&zeit=.45&hauszugang=1`

## Nachzählung am 26.12.2026 · D1496 bis D1500

Das unveränderte [Geometrie-Tor](../tools/geometrie.ts) fand auf Stand `3a31286` in beiden Regionen **keine offenen Häuser ohne Verfall und keine umgedrehten Flächen**. Die älteren 17 und 13 bzw. 8 und 2 aus D893 waren bereits mit D1082 bearbeitet. Der ursprüngliche Befund steht unten als Zeitvergleich. Die zusätzlichen Prüfungen decken kleinere Fehler auf.

| Fehlerart oder Kontrollgröße | Œntal vorher → nachher | Fahlmoos vorher → nachher |
|---|---:|---:|
| Gebaute Häuser im Tor | 2.020 → 2.020 | 561 → 561 |
| Offen ohne Verfall, D893 über 2 % | 0 → 0 | 0 → 0 |
| Umgedrehte Flächen, Häuser mit Gleichlauf | 0 → 0 | 0 → 0 |
| Häuser mit offenen Kanten an der Dachuntersicht | 439 → 0 | 137 → 0 |
| Einzelne offene Kanten dieser Untersichten | 1.187 → 0 | 386 → 0 |
| Wandspalt zum Dach über 1 mm, Häuser | 751 → 0 | 199 → 0 |
| Wandprobe ohne Dach darüber, Häuser | 11 → 0 | 4 → 0 |
| Gebäude schwebend oder bergseitig unter 1,5 m Überstand, D893 | 0 → 0 | 0 → 0 |
| Häuser mit Luft unter der Wand über 1 mm | 551 → 0 | 96 → 0 |
| Türen über 0,25 m verschüttet | 11 → 0 | 1 → 0 |
| Verschüttete EG-Fenster über 0,25 m | 13 in 5 Häusern → 0 | 0 → 0 |
| Eingänge über 0,45 m über Gelände, einschließlich Treppen und Rampen | 10 → 4 | 0 → 0 |
| Davon ohne Treppe oder Rampe | 0 → 0 | 0 → 0 |
| Fenster ohne Laibung | 33.041 von 38.027 → 0 von 37.150 | 8.459 von 9.655 → 0 von 9.414 |
| Türen und Tore ohne Laibung | 2.155 von 2.183 → 0 von 2.183 | 587 von 593 → 0 von 593 |
| Nur durch Verfall offen, über 2 %, gleicher korrigierter Prüfpunkt | 326 → 326 | 99 → 99 |
| Wasserstellen über 0,20 m über Spiegel | 25 → 25 | 51 → 51 |

### Prüfgrundlage und Entscheidungen

- **D1496** · [Lochprobe](../tools/hausmessung.ts) mit 240 Strahlen. Die erste Zählung mit dem alten Startpunkt ergab 327 und 98 Verfallshäuser. Der Schwerpunkt lag bei Garage 1815 nur 0,047 m hinter der Fassadenebene, also in der neuen Fensterlaibung. Bei unter 0,25 m Abstand sucht das Tor weiter innen einen Punkt (Setzung für intaktes Glas bis 0,23 m, D335). Damit wechselt 1815 im Œntal unter und 275 im Fahlmoos über die Schwelle. Auf beiden Bauständen mit demselben Verfahren sind die Hausnummern je Region identisch.
- **D1497** · [Walm und Flügel](../src/world/winkeldach.ts) bis an die Unterseite schließen. Die Höhen folgen den Ebenen von Traufe, Grat, Kehle und First. Die innere Stirn reicht bei schrägen Wänden bis zur Wandlinie. Der Dachüberstand allein konnte die Strahlen abfangen. Die senkrechte Zusatzprobe prüft im heilen Netz 2.007 und 558 Häuser mit Dachaufmaß, längs der Wände höchstens alle 0,25 m. Größter vorheriger Spalt 3,57 m und 1,95 m. Die Kantenbilanz zählt fehlende Gegenkanten an der Untersicht. Frei endende Leisten und Blätter gehören nicht zur Hülle. Alle Werte der Tabelle sind getrennte Befunde und können dasselbe Haus betreffen. Darunter fällt bei Haus 508 ein verbliebener Dachbruch nur im alten Vergleichslauf. Im Spiel bleibt der Bruch.
- **D1498** · [Fundament](../src/world/lod.ts) bis zum tiefsten Schnitt der Wand mit den Geländedreiecken der Stufen 0–3. Fußboden und Traufe werden dafür nicht angehoben. Die zusätzliche Sitzprobe erfasst 1.868 und 512 Häuser mit gemeldeten Aufständen. Die größte lokale Luft betrug 0,202 m und 0,041 m. Eingänge erhalten bevorzugt eine freie Wand, sonst eine örtlich angepasste Schwelle. Die verbleibenden hohen Eingänge haben Rampen (285, 685) oder Treppen (1819, 1871). Grenzen für Überdeckung und Antritt nach D740. Das prüft geometrische Auflage, weder Tragfähigkeit des Baugrunds noch Begehbarkeit.
- **D1499** · [Öffnungen](../src/world/terrain.ts) mit durchgehenden Laibungen in der dauerhaften Hülle. Glas üblicherweise 0,18 m (D296), Türblatt 0,14 m wie im Detailbau, Tennentor 0,10 m zurück (Setzung für die Schlupftür). Der [Prüfer](../tools/laibungen.ts) schneidet die Laibungen 0,07 m hinter der Wand. Die Vorherzählung enthält auch die vormals aufgesetzten 310 und 81 Tennentore. Verdeckte Fensterachsen im Türblatt, ungeeignete Achsabstände und erdberührte Fensterstellen entfallen. Grundrisse, Hausmaße und Materialpalette bleiben vorgegeben. Die Aufmaße von Wirtshaus 1716, Putzhaus 507 an der Hofzufahrt und Torfstadel 2 sind im JSON-Vergleich unverändert.
- **D1500** · `npm run geometrie` prüft beide Regionen mit und ohne Verfall. Ab einem freien Strahl im heilen Standardhaus, einer offenen Untersichtkante, falschem Umlauf oder fehlender Laibung blockiert das Tor. Für Sonderformen ohne Dachaufmaß gilt die bisherige Strahlgrenze, etwa für den offenen Durchgang Hochrunst. Prüfsetzungen sind 1 mm Anschlusstoleranz und 0,2 mm an Float32-Dreieckskanten. `npm run geometrie -- fahlmoos --liste .cache/fahlmoos.json` schreibt auch die Gruppen `verfall`, `verfallBisZweiProzent` und `wasser`. Nur Wasser hat einen [Bestand](../tools/geometrie-bestand.json). Keine Aussage zu Bildwirkung oder Bildzeit.

### Fünf Stellen im Spiel

Adresse an die lokale Spieladresse anhängen. Die Standorte sind aus Türmitte und Außennormale berechnet und auf ganze Meter bzw. Grad gerundet. Die Blickrichtung folgt der Spielsteuerung. Mit W/A/S/D gehen und mit der Maus umsehen. Der vorhandene Zusatz `&weltverfall=0&hausheil=1` zeigt den heilen Vergleich.

| Region und Haus | Tür x, z in m | Adresse mit Standpunkt und Blickwinkel | Prüfpunkt |
|---|---|---|---|
| Œntal 1835 | 1804, −853 | `?region=oental&absetzen=1800,-857,-133` | Walmdach und Stirnwand, vormals bis 3,57 m Spalt |
| Œntal 1057 | 1480, −705 | `?region=oental&absetzen=1486,-702,60` | Inneres Flügelende und schräge Wand |
| Œntal 1871 | 367, −487 | `?region=oental&absetzen=362,-485,-71` | Tür am Hang, Stufen und Sockel |
| Fahlmoos 45 | 1440, −1340 | `?region=fahlmoos&absetzen=1446,-1341,99` | Walm, Laibungen und Glas |
| Fahlmoos 434 | 1951, 1886 | `?region=fahlmoos&absetzen=1953,1880,161` | Zuvor verschüttete Schwelle |

### Wasserstellen, unverändert

W4 gruppiert Bachpunkte in 40-m-Rasterzellen. Die Liste nennt je Zelle den höchsten Befund, Lage auf ganze Meter gerundet. W4 prüft den Abstand zum Spiegel und belegt keine Berührung mit einer Hauswand. Im Œntal fehlt schon vor der Arbeit eine der 26 Bestandsstellen, Zelle `27:21:bach` um 1080/840 m mit früher 0,2765 m. Sie bleibt im Bestand. Im Fahlmoos sind alle 51 vorhanden.

| Region | Raster x/z | x, z in m | Über Spiegel in m |
|---|---|---|---:|
| Œntal | 17/30 | 668, 1210 | 0,5053 |
| Œntal | 15/37 | 593, 1480 | 0,3635 |
| Œntal | 37/22 | 1483, 874 | 0,3563 |
| Œntal | 45/-12 | 1819, -476 | 0,3555 |
| Œntal | 26/22 | 1026, 894 | 0,3543 |
| Œntal | 49/24 | 1953, 968 | 0,3504 |
| Œntal | -41/24 | -1652, 959 | 0,3425 |
| Œntal | -42/17 | -1694, 695 | 0,3065 |
| Œntal | 26/-2 | 1037, -99 | 0,3016 |
| Œntal | 40/-8 | 1611, -330 | 0,2777 |
| Œntal | 44/24 | 1776, 979 | 0,2765 |
| Œntal | 5/-34 | 192, -1365 | 0,2695 |
| Œntal | 19/28 | 748, 1115 | 0,2555 |
| Œntal | 21/-4 | 859, -142 | 0,2541 |
| Œntal | 23/25 | 917, 988 | 0,2518 |
| Œntal | 35/-5 | 1393, -193 | 0,2476 |
| Œntal | 41/-9 | 1642, -349 | 0,2474 |
| Œntal | 45/24 | 1807, 968 | 0,2471 |
| Œntal | 22/-4 | 861, -142 | 0,2469 |
| Œntal | 14/-43 | 544, -1732 | 0,2407 |
| Œntal | 35/21 | 1393, 852 | 0,2378 |
| Œntal | 15/-37 | 596, -1490 | 0,2242 |
| Œntal | -43/5 | -1724, 193 | 0,2192 |
| Œntal | 39/-7 | 1561, -298 | 0,2164 |
| Œntal | 41/5 | 1647, 217 | 0,2015 |
| Fahlmoos | -11/-8 | -456, -330 | 0,4007 |
| Fahlmoos | 35/43 | 1382, 1700 | 0,3548 |
| Fahlmoos | 47/39 | 1868, 1543 | 0,3362 |
| Fahlmoos | 1/-27 | 26, -1084 | 0,3222 |
| Fahlmoos | -3/-34 | -130, -1366 | 0,3184 |
| Fahlmoos | -12/0 | -462, -4 | 0,3141 |
| Fahlmoos | 27/12 | 1072, 496 | 0,3050 |
| Fahlmoos | 42/36 | 1662, 1439 | 0,2843 |
| Fahlmoos | -7/-44 | -284, -1764 | 0,2843 |
| Fahlmoos | 45/38 | 1808, 1522 | 0,2791 |
| Fahlmoos | -11/-7 | -454, -276 | 0,2759 |
| Fahlmoos | 14/-21 | 541, -834 | 0,2664 |
| Fahlmoos | 35/42 | 1383, 1700 | 0,2655 |
| Fahlmoos | -17/-8 | -687, -337 | 0,2636 |
| Fahlmoos | 38/-31 | 1516, -1240 | 0,2584 |
| Fahlmoos | 12/21 | 472, 832 | 0,2544 |
| Fahlmoos | 21/15 | 843, 580 | 0,2537 |
| Fahlmoos | -4/-32 | -171, -1282 | 0,2519 |
| Fahlmoos | 40/39 | 1610, 1574 | 0,2490 |
| Fahlmoos | -3/-30 | -107, -1198 | 0,2442 |
| Fahlmoos | 25/13 | 1000, 506 | 0,2295 |
| Fahlmoos | -12/-9 | -494, -341 | 0,2271 |
| Fahlmoos | 45/8 | 1795, 328 | 0,2251 |
| Fahlmoos | -4/-34 | -160, -1344 | 0,2246 |
| Fahlmoos | 46/42 | 1858, 1696 | 0,2232 |
| Fahlmoos | 37/42 | 1477, 1678 | 0,2216 |
| Fahlmoos | 22/46 | 887, 1836 | 0,2181 |
| Fahlmoos | 21/14 | 843, 580 | 0,2175 |
| Fahlmoos | 9/22 | 345, 875 | 0,2171 |
| Fahlmoos | 47/9 | 1867, 350 | 0,2154 |
| Fahlmoos | -13/-25 | -522, -1019 | 0,2130 |
| Fahlmoos | -36/7 | -1422, 299 | 0,2122 |
| Fahlmoos | 41/8 | 1650, 308 | 0,2117 |
| Fahlmoos | 17/16 | 696, 632 | 0,2115 |
| Fahlmoos | 22/14 | 889, 560 | 0,2109 |
| Fahlmoos | 41/38 | 1630, 1504 | 0,2108 |
| Fahlmoos | -35/5 | -1415, 199 | 0,2106 |
| Fahlmoos | 24/45 | 967, 1809 | 0,2101 |
| Fahlmoos | -49/-7 | -1952, -288 | 0,2091 |
| Fahlmoos | -7/-45 | -277, -1795 | 0,2076 |
| Fahlmoos | 44/-28 | 1756, -1105 | 0,2074 |
| Fahlmoos | -5/-39 | -212, -1574 | 0,2067 |
| Fahlmoos | 13/-21 | 540, -834 | 0,2065 |
| Fahlmoos | 23/14 | 916, 541 | 0,2062 |
| Fahlmoos | 36/43 | 1422, 1701 | 0,2053 |
| Fahlmoos | 43/35 | 1712, 1408 | 0,2047 |
| Fahlmoos | -1/-29 | -31, -1157 | 0,2042 |
| Fahlmoos | 42/8 | 1662, 318 | 0,2037 |
| Fahlmoos | 39/8 | 1570, 330 | 0,2020 |
| Fahlmoos | -36/9 | -1444, 350 | 0,2012 |
| Fahlmoos | 20/15 | 808, 580 | 0,2010 |

## Historischer Erstbefund D893

Gemessen am 23.12.2026 am Spielstand (`npm run geometrie -- <region>`), Stand 5cf18d3. Nummer = Stelle in `welt.gebaeude`,
Lage in Spielmetern. „Ohne Verfall“ ist dasselbe Haus mit `weltverfall=0`: Ist es auch dort offen, liegt es nicht am Verfall.
Verfallene Häuser stehen hier nicht. Alle auffälligen Häuser samt Verfall schreibt `npm run geometrie -- oental --liste datei.json`.

### Œntal

Offen über 2 %: 327 Häuser, davon 310 nur durch Verfall.

#### Loch auch ohne Verfall (17)

| Haus | Art | Lage | offen im Spiel | offen ohne Verfall |
|---|---|---|---|---|
| 35 | yes | 1511, 956 | kein Dach über dem Auge | 2,5 % |
| 278 | detached | 1526, 812 | kein Dach über dem Auge | 2,9 % |
| 1644 | yes | 1125, -1652 | kein Dach über dem Auge | 2,5 % |
| 1809 | yes | -650, -1562 | kein Dach über dem Auge | 2,1 % |
| 1851 | yes | 364, -513 | 7,5 % | 3,3 % |
| 36 | yes | 1493, 917 | 7,1 % | 3,3 % |
| 1555 | garage | 1126, -921 | 5,4 % | 2,9 % |
| 106 | yes | -345, -854 | 5,0 % | 3,3 % |
| 261 | detached | 1456, 851 | 4,2 % | 4,2 % |
| 1091 | garage | 1545, -706 | 3,3 % | 2,1 % |
| 413 | yes | 1307, 429 | 2,9 % | 2,9 % |
| 899 | yes | -31, 914 | 2,9 % | 2,9 % |
| 238 | yes | 1827, -24 | 2,5 % | 2,5 % |
| 734 | yes | 913, 295 | 2,5 % | 2,5 % |
| 508 | yes | 1378, 421 | 2,1 % | 2,1 % |
| 981 | yes | 1739, -453 | 2,1 % | 2,1 % |
| 1314 | yes | 1862, -644 | 2,1 % | 2,1 % |

#### Umgedrehte Flächen (13)

1069 (yes, 1615/-748, 1 Kanten), 987 (yes, 1671/-514, 4 Kanten), 1523 (yes, 1881/-1404, 8 Kanten), 390 (yes, 646/-426, 4 Kanten), 1290 (house, 1936/-771, 4 Kanten), 1791 (yes, 1175/413, 4 Kanten), 102 (church, -284/-1784, 6 Kanten), 359 (yes, 918/-679, 1 Kanten), 506 (yes, 1368/390, 8 Kanten), 512 (yes, 1403/464, 1 Kanten), 954 (yes, 1512/-436, 4 Kanten), 1223 (yes, 1532/-949, 1 Kanten), 1293 (apartments, 1858/-833, 4 Kanten).

#### Sockel mehr als 0,3 m neben dem Boden

Haus 444: 0.38 m.

#### Wasser mehr als 0,2 m über seinem Spiegel (26 Stellen)

Die zehn höchsten, Lage auf 40 m genau: 680/1200 (0.51 m), 600/1480 (0.36 m), 1480/880 (0.36 m), 1800/-480 (0.36 m), 1040/880 (0.35 m), 1960/960 (0.35 m), -1640/960 (0.34 m), -1680/680 (0.31 m), 1040/-80 (0.30 m), 1600/-320 (0.28 m). Ob das gewollte Strömung oder ein Fehler ist, ist nicht geklärt.

### Fahlmoos

Offen über 2 %: 98 Häuser, davon 90 nur durch Verfall.

#### Loch auch ohne Verfall (8)

| Haus | Art | Lage | offen im Spiel | offen ohne Verfall |
|---|---|---|---|---|
| 112 | yes | 1252, -961 | kein Dach über dem Auge | 2,5 % |
| 298 | yes | 1927, -170 | kein Dach über dem Auge | 2,1 % |
| 81 | yes | -1293, 1505 | 7,1 % | 4,2 % |
| 521 | shed | -1911, 203 | 4,6 % | 2,5 % |
| 341 | yes | -1930, 1214 | 4,2 % | 4,2 % |
| 425 | yes | 1091, 1717 | 2,9 % | 2,9 % |
| 164 | yes | 1549, -245 | 2,1 % | 2,1 % |
| 365 | yes | -1908, 1270 | 2,1 % | 2,1 % |

#### Umgedrehte Flächen (2)

453 (cabin, 90/-1081, 4 Kanten), 228 (yes, 1803/-579, 4 Kanten).

#### Wasser mehr als 0,2 m über seinem Spiegel (51 Stellen)

Die zehn höchsten, Lage auf 40 m genau: -440/-320 (0.40 m), 1400/1720 (0.35 m), 1880/1560 (0.34 m), 40/-1080 (0.32 m), -120/-1360 (0.32 m), -480/0 (0.31 m), 1080/480 (0.30 m), -280/-1760 (0.28 m), 1680/1440 (0.28 m), 1800/1520 (0.28 m). Ob das gewollte Strömung oder ein Fehler ist, ist nicht geklärt.
