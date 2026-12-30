---
last-reviewed: 2026-11-27
shelf-life-days: 90
---
# Messlauf — Blender-Zielbild und Engine vergleichen

Arbeitsrezept ab D156, erweitert in D157. Fachlicher Ausgangsstand: Ledger in `_INDEX.md`;
Qualitätsmaßstab: ADR-0006. Offene Befunde und Entscheidungen werden ausschließlich
im Ledger gepflegt. Alle Befehle laufen aus dem Repo-Root.

## D1705 bis D1708 · Wildbach bei Regen

**Prüfweg am M1.** `?region=oental&absetzen=907,672,0&bachfein=1&zeit=0.4` am ersten
Kalendertag öffnet den Landregen. Zum Vergleich dieselbe Adresse ohne `bachfein=1` verwenden.
`wildbach=0` entfernt auch die Kaskade. Bei festem Lehrwetter und mit `wetter=0` bleibt der Grundabfluss.
Für die Zeitfolge am Tag 0 nacheinander `zeit=0.25`, `0.4`, `0.5`, `0.58333` und `0.8` laden.
Die Messadresse hält die Tageszeit an. Spätere Spieltage haben eine andere Regenfolge.

Mit WASD zur Furt, am Stamm vorbei und zum unteren Lauf gehen, mit Q/E drehen und T/G neigen.
Mit W gegen den Hang aussteigen und am trockenen Ufer mit Leertaste springen. Jeweils dieselbe
Kamera und Ladezeit wie in D1645 nehmen. Kies bei flachem Blick, Spiegelung im Regen und in der
Dämmerung, abreißende Schaumspuren, beide Ufer, Tritt auf Holz und Stein und den Wechsel in die
Ferne prüfen. Rauschen beim Annähern an die Stufen und Plätschern am Auslauf vergleichen.
Ziel sind höchstens 1 ms zusätzlich pro Bild für alle sechs Gruppen zusammen.
Für Runde 2 gilt außerdem die Grenze von 0,5 ms gegenüber Runde 1 mit demselben
`bachfein=1` und gleicher Kamerafahrt. Zeichenaufrufe beider Stände vergleichen.
Die beiden unteren Ausschnitte aus `.cache/bilder/bach/r7/zoom.jpg` zeigen die Prüfstellen
für den ruhigen Saum, die Steinschultern und den Aufprall. Mit `&regenbild=0` die Ringe
bei weiterhin aktivem Wetterkalender gegenprüfen.

| Zusatz zu `bachfein=1` | Ausgeschalteter Teil |
|---|---|
| `&bachlicht=0` | RGB-Dämpfung, Streufarbe, Regenhimmel, kurze Wellen und Regenringe |
| `&bachschaum=0` | Schaum aus Scharten und Kämmen, Randfilm und feine Spritzer |
| `&bachrand=0` | Wellenabhängiger Nässefilm auf Ufer, Kies und Fels |
| `&bachpegel=0` | Gebietsabfluss und alle Änderungen durch Hochwasser |
| `&bachufer=0` | Schwemmsand, Moosübergang und zusätzliche Seggen |
| `&bachton=0` | Getrennte Klanganteile für Stufen und flachen Lauf |

**D1705 · Licht.** Die Werte in `content/wildbach.json` sind Setzungen für einen klaren Gebirgsbach,
keine Messwerte des Œntals. Beer-Lambert mit Absorption RGB 0,34 / 0,065 / 0,025 m⁻¹ und
gemeinsamer Streuung aus dem Lichtweg von 0,14 m⁻¹. Schluff erhöht die Extinktion um bis zu
1,65 m⁻¹, proportional zum zusätzlichen Abfluss. Bei 1 cm Tiefe und senkrechtem Hin- und Rückweg
bleiben ohne Schaum und Reflexion rund 99,0 / 99,6 / 99,7 % des Grundlichts, bei 50 cm rund
61,9 / 81,5 / 84,8 %. Der Hinweg ist senkrecht angesetzt, der Rückweg nach Snellius mit
n = 1,333 wie D1645. Der Freistrahl wird einmal durchquert. Das Grundbild bleibt ortsfest.
Ein zusätzlicher Zeichenschritt multipliziert das Grundbild nur im Nahband mit dem relativen
Farbverlust. Der gemeinsame Anteil bleibt in der Deckkraft. Das setzt lineare Farbmischung voraus.
Die gefilterte Himmelskarte folgt der Tageszeit. Bei Regen gehen Horizont und Zenit aus D1666
mit dem Bedeckungsgrad ein. Das nähert den Himmelsverlauf ohne neue Aufnahme der Wolken an.

**D1705 · Beckenwellen, Runde 2 vom 28.12.2026.** Drei Wellenzüge mit 35 / 14,5 / 6,8 cm
Länge, 8 / 4,8 / 2,4 mm Höhe von Tal bis Kamm und 14 / −31 / 43° zur Strömung sind
Setzungen aus `content/wildbach.json`. Selbst bei gleichgerichteten Ausschlägen beträgt die
Summe der Höhen 15,2 mm. Kreisfrequenz im bewegten Wasser nach ω² = g k + σ k³/ρ,
k = 2π/λ. g und ρ aus `content/physik.json`, σ = 0,073 N/m als Setzung wie D1666.
Tiefwassernäherung im Becken, am flachen Rand gedämpft. Bezugsbreite und mittleres
Manning-Tempo bei Grundabfluss halten die Phase bei Pegelwechsel stetig. An Engstellen
verzerrt sich der Maßstab. Die Wellen ändern nur die Normale für Licht und Fresnel,
damit Pegel und Wasserlot übereinstimmen. Regenringe aus D1666 laufen mit der örtlichen
Reisezeit. Die Front breitet sich mit 0,26 m/s relativ zum Wasser aus.

**D1706 · Schaum und Ufer, Runde 2.** Die feste Sammellinie bei 81 % der halben Breite
und die direkte Aufhellung durch die glatte Bugmaske entfallen. Der feste Uferkeil hat
an beiden Seiten die gleiche Querkoordinate. Seine Fracht ist null. Die vorzeichenbehaftete
Tiefe nach Pegelhub blendet die Deckkraft über die ersten 5,5 cm ein. Der vorhandene
Nässefilm auf der Bank bleibt davon unabhängig. Die Schaumfracht beginnt an den Scharten
entsprechend Strahlanteil und Fallgeschwindigkeit. Am Stein speisen brechende Kämme die
beiden Spuren. Die Flocken reisen mit der Beckenströmung und zerfallen auf 1/e in 1,72 s
wie D1645. Hinter dem Stein reißen dünne Verbindungen zuerst, nach 1,75 m endet sein Beitrag.

Als Setzung schwankt die Länge der Aufprallzone zwischen 20 und 60 cm. Ihr Antrieb folgt
dem senkrechten Impulsstrom ρ Q √(2 g h), normiert auf Grundabfluss und 1 m Fallhöhe,
bei 1 begrenzt. Das gemeinsame Rauschfeld hat bei Bezugsströmung 1 cm Rasterweite.
Es beschreibt Blasengruppen ohne Rückwirkung auf den Abfluss. Das vorhandene Punktnetz
trägt Tropfen mit 1,5 bis 5 mm Durchmesser auf den bisherigen kurzen Wurfbahnen.
Diese vernachlässigen weiterhin Luftwiderstand und Winddrift. Der Spritzbereich am Ufer
verwendet unverändert die größere Wellenhöhe H von 3,5 bis 6 cm je nach Abfluss.
Der dunkle Film geht von H/2 bis etwa 2H über dem lokalen Pegel in trockenes Gestein über.
Poren verändern die Grenze, der Pegelbezug eines Steins liegt in seiner Mitte. Für die Bank
gelten 3,8 zusätzliche Pflanzversuche je Meter. Die Wurzeln bleiben bei steigendem Pegel fest.

**D1707 · Wasserstand.** Das Gebiet von 1,9 km² und K = 1,8 mm·h sind Setzungen.
Effektivregen R = 30 % des Kalenderregens mit 1,5 h Verzögerung aus D1596.
Für den Speicher S in mm gilt dS/dt = R − S²/K. Der quadratische Ausfluss lässt den
trockenen Ast langsam auslaufen. Kalenderfeste Achtelstunden mit konstanter mittlerer Rate
am Intervallmittelpunkt, Rückblick 72 h, älterer Rest vernachlässigt. Der Grundabfluss
beträgt 1,15 m³/s. Manning aus D1530 mit n = 0,045 s/m⅓, I = 0,004 und 3,82 m Bezugsbreite
liefert den Hub. Die Grenze von **+0,08 m** entspricht **1,4941 m³/s**. Überschuss entfällt
zugunsten der Erreichbarkeit von Furt und Aufgaben. Die Enden blenden auf die festen Kartenanschlüsse aus.

Im Becken gilt v = Q/A mit den beiden dreieckigen Uferkeilen. Die zusätzliche Reisezeit bei
gegebenem Q folgt aus dem zusätzlichen Volumen geteilt durch Q. Die Rechnung ist quasistationär.
Die Flugbahnen und Aufprallorte bleiben zur Deckung mit den festen Felsschwellen erhalten.
Bei höherem Abfluss wächst die Strahldicke, der kritische Abwurf wird nur bei Grundabfluss gelöst.
Unter dem freien Strahl bestimmt weiterhin der Kolk das Waten. Das Dreieckslot zieht für den
Wasserstand über einem Tritt die höhere Fläche aus Terrain und Tritt ab. Die Spielphysik für
Schwimmdrift bleibt wie bisher separat mit `physik=1` schaltbar.

**D1708 · Ton.** Die vorhandene Rauschschleife speist Tiefpass bei 330 Hz und Bandpass
bei 2 400 Hz. Der Schalldruck folgt näherungsweise der Wurzel aus der Fallleistung ρgQΔh
mit Entfernungsabfall. 1,4 m Bezugsabstand, 0,12 s Glättung und Verdeckung des hellen
Laufs durch die stärkste nahe Stufe sind Setzungen. Keine zusätzlichen Tondateien.

## D1636 bis D1645 · Wildbach

### Abgleich mit Runde 4 am 27.12.2026

Grundlage sind `bilder/zielbild/d1636-wildbach.png` und die vorliegenden PNGs unter
`.cache/bilder/bach/r4/`. Die Befunde der vorherigen Feinrunde beziehen sich auf R3.
„Behoben“ bezeichnet die Umsetzung im Code. Für den neuen Stand liegt noch kein Spielbild vor.

| Rang | Unterschied in R4 zum Ziel | Stand | Änderung und Prüfung |
|---|---|---|---|
| 1 | Die offene Wasserfläche ist stärker türkis, die unteren Becken sind heller. | teilweise | Grün und Blau der Streufarbe reduziert. Der doppelte Lichtweg zum Kies bleibt erhalten. Der RGB-Vergleich mit dem neuen Stand fehlt. |
| 2 | Der Reflex zerfällt stellenweise in regelmäßige helle Striche. | teilweise | Schwächere Färbung der Himmelskarte, gegeneinander gedrehte Wellenfelder und stabile Phase am Stein. Fresnel der Wasseroberfläche bleibt in der BRDF. Den Blickwinkel im Gang wechseln. |
| 3 | Die breiten Fälle sind fast geschlossen weiß, besonders in ort-1. | teilweise | Die Scharten behalten ihre Breite. Weniger Luft an der Lippe, stärkerer Kontrast zwischen Strähnen, nasser Fels statt losem Kies an steilen Stirnen. Durchblicke und Deckung im Seitenbild prüfen. |
| 4 | Unter den Stufen liegen breite glatte Schaumflecken. | behoben | Ein dichter Aufprallsaum geht in aufgerissene Schaumkämme über. Niedrige Stufen tragen weniger Weißwasser. |
| 5 | An Steinen ziehen sich parallele Linien bis zur nächsten Kante. | behoben | Die Hauptphase der Wehrwelle folgt der Reisezeit. Schaumstreifen treiben ab und zerfallen. Der Test vergleicht den Phasenabstand zu Beginn und nach 3 600 s. |
| 6 | Einzelne sehr helle, freistehende Blöcke heben sich vom Ufer ab. | behoben | Vorhandene Findlinge tiefer und mit stärker wechselnder Drehung eingebettet. Gedämpfte Helligkeit, Spritzgrenze und geschützte Oberseiten mit Moos. |
| 7 | Die gegenüberliegende Bank zeigt kahle Lücken und kantige Blätter. | teilweise | Farn näher am Rand, Seggen und Nahnesseln mit einzeln verankerten Ansätzen. Der Netztest prüft Farn und Seggen. Blattdeckung im Spiel prüfen. |
| 8 | Der Querstamm ist dünn und längs gespalten. | behoben | D1367-Bruchstamm mit 0,14 m Schaftradius, dunklerer Rinde, kürzeren Aststümpfen und verjüngten Wurzeln. Beide Enden schneiden das Gelände. |
| 9 | In ort-2 verdeckt der Vorderhang Teile des oberen Laufs. | teilweise | Flachere Hochwasserbank mit niedrigem Bewuchs. Drei Sichtlinien zum mittleren Lauf passieren das Gelände. Weiter oben bleiben Verdeckungen möglich. |
| 10 | Ein niedriger Sprühsaum ist kaum zu erkennen. | teilweise | Feinere Tropfen und mehr lockere Sprühgruppen im selben Punktnetz. Die Deckung nimmt beim Eintauchen und unter einem Pixel ab. Sichtbarkeit am Gerät prüfen. |

**Beckenmittel aus den gelieferten Bildern.** Arithmetische Mittel der 8-Bit-RGB-Werte in ort-0,
jeweils bergab gezählt. Handumrisse folgen derselben Stelle am Bach und sparen Holz, Steine und Ufer
so weit wie möglich aus. Die zweite Auswertung lässt helle Pixel ab
`0,2126 R + 0,7152 G + 0,0722 B ≥ 120` weg. Die Schwelle ist eine Setzung. Sie trennt helle
Schaumkämme und Reflexe gemeinsam ab und kann dunklen Schaum enthalten. Die Werte beschreiben
Bildfarben, keine lineare Strahldichte.

| Becken | Ziel gesamt | R4 gesamt | Ziel unter 120 | R4 unter 120 |
|---|---|---|---|---|
| 1 oberhalb des Stamms | 114 / 115 / 107 | 101 / 108 / 98 | 83 / 86 / 77 | 88 / 98 / 88 |
| 2 unter dem Stamm | 80 / 85 / 81 | 85 / 98 / 90 | 65 / 70 / 66 | 72 / 88 / 81 |
| 3 nächstes talwärts | 82 / 85 / 79 | 102 / 115 / 107 | 74 / 77 / 71 | 73 / 94 / 88 |

Polygone bei 1536 × 1024, ganzzahlige x,y ab links oben, je Zeile links einschließlich und rechts
ausschließlich. Für den Folgelauf zunächst dieselben R4-Umrisse nehmen und die Randlage kontrollieren.

```text
  Ziel 1     704,365 790,359 838,368 893,382 865,393 778,393 730,383
  Ziel 2     894,484 954,474 1000,479 1054,515 1128,536 1151,568 1060,569 975,538 915,510
  Ziel 3     1089,629 1161,621 1213,618 1318,661 1265,678 1170,658
  R4 1     758,370 837,354 891,365 927,383 874,377 842,390 814,376 770,375
  R4 2     883,459 980,460 1020,476 1034,491 1092,485 1097,506 1046,520 981,503 946,496 900,478
  R4 3     1052,592 1140,560 1206,584 1268,605 1339,662 1283,653 1249,643 1207,647 1180,610 1147,619 1127,649
```

**Setzungen für Runde 5.** Klarwasser streut im Material linear mit RGB (0,029 / 0,053 / 0,063).
Die Himmelskarte liefert die winkelabhängige Spiegelung. Die Farbe der lokalen Umgebung und die
Luftblasen werden angenähert. Der mittlere Abfluss bestimmt die Referenzgeschwindigkeit der Wehrwelle,
die örtliche Reisezeit ihre Phase. Wellenneigung und Schaummuster üben keine Kraft auf das Wasser aus.
Die Gischt verwendet 8 mm große Punkte und 14,4 cm breite Gruppen als Darstellung vieler kleiner Tropfen.
Die ballistischen Schwerpunkte steigen höchstens 18 cm. Die hangseitige Bank steigt mit 5,5 % an und
geht bis 3,85 m vom Rand ins alte Gelände über. Dort setzt das hohe Gras wieder ein. Die Sichtprobe
nimmt −0,55 rad Gier als Schrägblick an, mit Standardarm und Startneigung. Sie prüft die Stationen
9, 11 und 15 m ohne Pflanzen, Felsen und Kamerakollision. Sie ersetzt die Abnahme von ort-2 nicht.

### Feinrunde nach Runde 3 am 27.12.2026

Ausgangsbilder sind `bilder/zielbild/d1636-wildbach.png` und `.cache/bilder/bach/r3/ort-0.png`.
Die Folgeaufnahmen und die Seitenblicke ergänzen den Vergleich. Die Reihenfolge folgt der Wirkung im Bild.

1. Im nahen Becken dominiert brauner Kies. Im Ziel bleibt der Grund nur am flachen Rand deutlich.
2. Bei flachem Blick fehlen über dem dunklen Wasser die kühlen, hellen Himmelsreflexe.
3. Die Fälle zerfallen in schmale parallele Fäden. In ort-1 scheint die rostbraune Wand durch.
4. Am Fuß der Stufen fehlt das breite, ein bis zwei Meter lange Weißwasserfeld.
5. Zwischen den Stufen fehlen auslaufende Schaumzüge und die hellen Rauschen an Steinen.
6. Dunkle, flache Blöcke stehen wie Platten in einer Reihe. Das Ziel hat unterschiedlich große, teilweise eingewachsene Felsbrocken.
7. Am rechten Ufer fehlt der Übergang über Erde und Wurzeln zu überhängenden Farnen, Kraut und Gras.
8. Der Querstamm hat eine fast gerade, glatte Kontur. Im Ziel sind Rinde, Astreste und Bruch sichtbar.
9. Bergauf verdecken Halme und Steine die Verbindung der Wasserflächen, besonders in ort-2.
10. Über den Einschlägen fehlt ein niedriger, feiner Sprühsaum.

**Stand der Feinrunde im Code.** Die Bildwirkung ist noch ungeprüft.

| Rang | Stand | Umsetzung und Grenze |
|---|---|---|
| 1 | teilweise | Hinweg des Grundlichts und gebrochener Rückweg dämpfen den Kies. Der Bach erhält eine kühlere Streufarbe. Der Abgleich der drei Beckenmittelwerte steht aus. |
| 2 | teilweise | Die Rinne erhält am Horizont mehr Licht aus der Himmelskarte. Die Fresnel-Gewichtung bleibt in der BRDF. Die Spiegelung ist keine neue Aufnahme der örtlichen Bäume. |
| 3 | teilweise | Breiterer zusammenhängender Wasserfilm an beiden Scharten, kleinere Felsnasen, stärkere Streuung an Luftblasen. Rostfarbene Durchblicke in ort-1 prüfen. |
| 4 | behoben | Die Länge der Schaumwalze richtet sich nach der Fallhöhe. Auf kurzen Strecken beendet die nächste Krone das Feld. |
| 5 | behoben | Längere Schaumspuren treiben mit der Reisezeit ab. Acht Steine nutzen die Bugwelle und die Scherbänder vom Stauwehr. |
| 6 | behoben | Drei Findlinge mit der Karte `fels-moos-2` und vorhandenes Bachgeschiebe. Nässe am Fuß, Moos auf geschützten Oberseiten. Die Tritte folgen denselben Netzen. |
| 7 | behoben | Geneigte Farne, Blattkraut und Seggen, freigespülte Wurzeln und ein Übergang über feuchte Lauberde. |
| 8 | behoben | Der Bruchstamm aus D1367 sitzt mit seiner Rindenkarte und seinen Bruchenden auf den bisherigen Auflagern. |
| 9 | teilweise | Flachere hangseitige Bank bergauf, niedrigere Steine und kürzerer Aufwuchs. Ob die Sichtlinie in ort-2 reicht, bleibt am Gerät zu prüfen. |
| 10 | behoben | Kleinere Tropfen und weich auslaufende Gruppen. Die maximale Wurfhöhe beträgt 0,18 m. |

**Setzungen und Grenzen.** Bei 1 m Fallhöhe gelten 1,65 m Mischlänge. Die Länge skaliert mit der
Auftreffgeschwindigkeit relativ zum 1-m-Fall, begrenzt auf das 0,61- bis 1,14-Fache. Schaum klingt in 1,72 s
auf 1/e ab. `rauschsteine` enthält je Block den Stufenindex ab null, den Abstand vom Fallfuß in m, die
Querposition in halben Bachbreiten und den Radius in m. Die Wellen ändern den gemittelten Abfluss nicht.
Die Lichtschwächung von 2,45/m ist eine effektive Setzung für trübes, belüftetes Wasser. Senkrechter Einfall,
Snellius auf dem Rückweg und Schlick für die Deckung mit n = 1,333 aus dem Wassermaterial nähern den Lichtweg an.
Das Material verschiebt das Grundbild nicht. Die Gewichtung der Himmelsfarben ist eine örtliche Setzung.
Tropfengruppen fliegen ohne Luftwiderstand und Seitenwind. Der Sprühsaum ersetzt eine Volumensimulation.

Der Kiessaum reicht 0,34 m weit, Hochgras beginnt bei 2,78 m. Kleine Steine unter 0,43 m Breite
verwenden das einfachere Geschiebe. Die Spritzgrenze an den Findlingen liegt bei rund 0,18 m über dem Pegel.
Höhere Nachbarblöcke und die Hanghöhe dienen als Näherung für dauerhaften Wuchsschatten. Die Form des
Bruchstamms wird zwischen den Auflagern eingepasst. Nebenäste und freiliegende Wurzeln bleiben ohne
eigene Tritte, damit dünne Zweige keine Stufen erzeugen.

**Bildprüfung durch die Leitung.** Für Zielbild, Runde 3 und Feinrunde in ort-0 die drei Becken einzeln
vergleichen, von bergauf nach bergab das Becken oberhalb des Querholzes, das unter dem Querholz und das
nächste talwärts. Jeweils die offene Wasserfläche zwischen Aufprall und nächster Lippe abgrenzen.
Ufer, herausragende Steine, Holz und Fallwand ausnehmen. Die RGB-Mittel je Becken mit und ohne Weißwasser
angeben, damit ein größerer Schaumanteil keinen braunen Wasserkörper verdeckt. Der Vergleich mit R4 steht oben.

### Dritte Runde am 27.12.2026

Verglichen wurden `bilder/zielbild/d1636-wildbach.png` und die Bilder unter `.cache/bilder/bach/r2/`.
Die Folge ort-0 → t1 → t2 zeigt Änderungen der Muster. Aus den drei Aufnahmen allein lassen sich weder
Geschwindigkeit noch Bewegungsrichtung sicher bestimmen.

Die Einstufung beschreibt die Umsetzung. Es gibt noch keine Aufnahmen der dritten Runde.

| Rang | Abweichung vor dem Umbau, nach Wirkung | Stand im Code | Änderung oder Grenze |
|---|---|---|---|
| 1 | Die Fälle sind fast durchgehend weiß mit scharf getrennten dunklen Linien. Im Ziel bleiben zwischen einzelnen Strähnen Wasser und nasser Fels sichtbar. | teilweise | Der Film dünnt hinter der Felsnase aus. Lufteintrag folgt der Fallgeschwindigkeit. Die Lichtstreuung ist begrenzt. Der Zerfall in Einzelfäden bleibt eine Näherung im Material. |
| 2 | Gerade, ähnlich breite Kanten wiederholen sich wie Wehre, besonders in ort-1. Dem Ziel geben versetzte Felszungen und geteilte Überläufe die Form. | behoben | Beide Hälften jeder Lippe sind unterschiedlich weit vorgezogen. Der Versatz gilt für Fels, Abwurf, Aufprall, Ufer und Wasserlot. |
| 3 | Im unteren Bilddrittel folgen weitere hohe Vorhänge. Dort zeigt das Ziel vor allem flache, steinige Rauschen und längere freie Wasserflächen. | teilweise | Elf Stufen ersetzen dreizehn. Bei Station 21,10 und 25,15 m sinken die Fallhöhen auf rund 0,30 und 0,22 m. Auch die flachen Rauschen verwenden einen freien Überfall. |
| 4 | Zwischen ort-0, t1 und t2 wechseln helle Streifen auf denselben Bahnen. Quer aufreißende Strahlgruppen sind kaum zu erkennen. | teilweise | Jede Gruppe hat eine beim Abwurf gesetzte Querbewegung im Material. Der Strahl selbst fliegt als Netz entlang der mittleren Stromrichtung. |
| 5 | Im unteren Becken wechseln große wolkige Schaumflecken ihre Form. Einzelne dünne, auslaufende Schaumspuren lassen sich in der Folge kaum verfolgen. | teilweise | Schmale Schaumränder reisen mit der Beckenzeit und klingen exponentiell ab. Die Kontaktzone bleibt am Fels. Die Folge in Bewegung prüfen. |
| 6 | Der Fallfuß geht direkt ins Becken über. Dem Ziel geben Sprühsaum und kurze helle Wellen dort eine eigene Kontur. | teilweise | Zwei versetzte Wellenzentren nähern den Einschlag an. Tropfen und fein verteilte Sprühgruppen landen auf dem örtlichen Pegel. |
| 7 | Die Becken sind fast schwarzgrün mit groben Flecken. Im Ziel schimmert der Grund zwischen feinen blaugrauen Reflexen durch. | teilweise | Die Streuung im klaren Wasser hängt vom Lichtweg ab. Feine Kräuselung überlagert die Wellen. Keine optische Verschiebung des Kiesgrunds durch Brechung. |
| 8 | Hohes gelbes Gras verdeckt das nahe Ufer. Gegenüber liegen einzelne helle, rundliche Steine auf nackter Erde. Im Ziel greifen dunkler Fels, Moos, Farn und Wiese ineinander. | teilweise | Kurze feuchte Grasnarbe hinter dem Kies, breitere Sperre für Rispen, dichter verzahnte kantige Felsgruppen, feuchtere Steine und mehr Farn. Übergang im Gang prüfen. |
| 9 | Der Stamm liegt tief im Bild fast waagerecht und gerade. Im Ziel verläuft er schräg weiter oben, mit gebrochenen Ästen und einem ausgefransten Ende. | behoben | Der Stamm überspannt bei Station 15,235 m eine Stufe. Die Auflager unterscheiden sich um rund 1,31 m in der Höhe. Wurzeln und Astbrüche setzen an der Stammachse an. |
| 10 | Himmel und Weide sind gelblicher, in ort-2 endet der Bewuchs streifenförmig. | offen | Die regionale Farbkurve und die Übergänge der Fernwiese bleiben unverändert. Der Bachschalter greift nur am Gewässer ein. |

**Setzungen der dritten Runde.** `content/wildbach.json` gibt je Stufe die Station in m, das relative Fallgewicht,
die Breite in m, den Schrägversatz und den Knick in m sowie die Lage der Felsnase in Achteln der Breite ab Mitte vor.
Die mittlere Beckenbreite beträgt 3,82 m. Der Abfluss bleibt bei 1,15 m³/s. Die acht Streifen des Wasserfilms
werden über die Breite senkrecht zur Strömung integriert. An der Nase fehlt ein Achtel des Querschnitts.
Der Faktor 8/7 verteilt den Abfluss auf die übrige Fläche. Der kritische Zustand gilt für den gemittelten
Querschnitt. Die örtliche Beschleunigung um Einzelsteine bleibt unaufgelöst. Die Spritzer nutzen die spätere
Lösung der Wurfparabel am geneigten Becken. Ein Teil der Punkte stellt ganze Sprühgruppen dar, um die Zahl
der Partikel zu begrenzen. Luftwiderstand und Wind fehlen bei diesen kurzen Flügen. Weitere Setzungen sind
1,28 s bis zum Abklingen auf 1/e, bis zu 144 Spritzbahnen je Stufe, 0,53 m Kiessaum, 2,45 m bis zum Hochgras
und 0,121 m Stammradius am dicken Ende. Schaum, Glanz und Gischt sind Darstellungsnäherungen.

### Zweite Runde am 27.12.2026

Vergleich des Zielbilds mit `.cache/bilder/bach/r1/ort-0.png`, den beiden Folgeaufnahmen und den Seitenblicken.
Die drei Zeitpunkte zeigen Unterschiede, erlauben aber keine Aussage über Tempo oder Bildrate.

| Rang | Befund vor dem Umbau, nach Wirkung | Stand im Code | Änderung oder Grenze |
|---|---|---|---|
| 1 | Die Abstürze sind graubraune, durchsichtige Vorhänge. Im Ziel reißen helle Strähnen zwischen dunklen Felsnasen auf. | teilweise | Feste Scharten, bewegte Lufteinschlüsse und dünne Strahlen mit eigener Deckkraft. Das Material begrenzt nur den Glanz. Der Strahl bleibt ein zusammenhängendes Netz. |
| 2 | Der Fuß jedes Falls bleibt fast ohne weiße Aufprallzone. Im Ziel sprüht Wasser über den Schaum. | teilweise | Am Fallfuß entsteht eine unregelmäßige Schaumwalze. Spritzer starten am Pegel und landen ballistisch im geneigten Becken. Einzelne Tropfen vertreten Tropfengruppen. |
| 3 | Zwischen ort-0, t1 und t2 ändern sich Reflexe und Halme. Abtreibende, zerfallende Schaumgruppen sind kaum zu verfolgen. | teilweise | Die Zeit pro Abschnitt berücksichtigt jetzt auch die Beschleunigung unmittelbar vor der Krone. Im Becken treiben Flocken mit der errechneten Reisezeit und zerfallen. Lesbarkeit im Gang prüfen. |
| 4 | Hohe gelbe Halme verdecken das linke Ufer bis weit bergauf. Einzelne Büschel stehen mitten im Lauf. | teilweise | Rispen und Seggen weichen aus dem Hochwasserbereich. Kurze Halme nutzen die Uferhöhe. Negative Sperren und die 24 Bits der Fernmaske bleiben erhalten. |
| 5 | Im Seitenblick ort-1 folgen gleichartige gerade Kanten aufeinander. Im Ziel wechseln breite Becken, kurze Rauschen und versetzte Abstürze. | teilweise | Die 13 Schwellen variieren in Abstand, Breite, seitlicher Lage und Fallhöhe. Der einzelne Abwurf bleibt im Querschnitt gerade. |
| 6 | Das Wasser in den Becken wirkt grau gefleckt. Tiefe, Kiesgrund und vom Einschlag ausgehende Wellen sind schwer zu unterscheiden. | teilweise | Blickweg nach Snellius, dunkler Grundton und gedämpfte Ringwelle. Die Brechung verschiebt den sichtbaren Grund im Bild weiterhin nicht. |
| 7 | Die Randsteine bilden eine Reihe flach gekappter, kantiger Klötze mit gleichartigen Moosdeckeln. | behoben | Drei ungekappte Felsformen mit gemeinsamem Sicht- und Trittnetz. Steine liegen in Gruppen. Nässe und Moos folgen Pegel, Poren und Neigung. |
| 8 | Ein heller glatter Stab liegt unten am Bildrand. Im Ziel überspannt ein dunkler Stamm mit Astbrüchen das mittlere Becken. | behoben | Der Querstamm liegt jetzt bei Station 18,36 m auf beiden Ufern. Fichtenrinde, Verjüngung und angeschlossene Aststummel ersetzen den glatten Zylinder. |
| 9 | Zwischen Blöcken und Wiese fehlen zusammenhängende Kiesnester, feuchter Saum und deutlich gestaffelte Farne. | behoben | Kieszungen mit wechselnder Ausdehnung und Gruppen aus großen und kleinen Farnen verbinden die nasse Bank mit der Wiese. |
| 10 | Himmel und Wiese sind gelbstichiger, die ferne Weide zeigt in ort-2 ein abruptes Ende der Grasbüschel. | offen | Tageslicht, Farbkurve und Fernwiese betreffen die ganze Region. Der örtliche Schalter verändert sie nicht. |

Die Einstufung gilt für den Code. Die Leitung prüft Bild, Bewegung, Ton und Bildzeit am neuen Stand.
Die Änderungen an Abständen und Breiten lassen die Endpunkte und den Gesamthub unverändert.
Als Setzungen gelten 3,55 m mittlere Beckenbreite, 1,55 s Abklingzeit des Schaums, 0,53 m Kiessaum und
1,65 m Abstand des Hochgrases. Die Ringwelle mit 18 rad/m nutzt die Tiefwassernäherung aus D1530 und klingt
am flachen Rand aus. Die Gischt vernachlässigt wegen der kurzen Flugzeit Wind und Luftwiderstand.
Die Äste sind fest mit dem Stamm verbunden und haben keine eigene Trittfläche.

### Erste Runde

Am 27.12.2026 verglichen wurden `.cache/bilder/bach/r0/ort-0.png` und `bilder/zielbild/d1636-wildbach.png`.
Die Reihenfolge folgt der Wirkung im Ausgangsbild. Der Stand beschreibt die Umsetzung im Code. Eine Abnahme neuer Bilder steht aus.

| Nr. | Abweichung im Ausgangsbild | Stand | Umsetzung oder Grenze |
|---|---|---|---|
| 1 | Durchgehende Rampe | behoben | 13 feste Abstürze auf der Kartenachse |
| 2 | Keine flachen Becken | behoben | Zwischenstücke mit 0,4 % Gefälle und Auskolkung am Fuß |
| 3 | Gerade Rinne gleicher Breite | behoben | Wechselnde Breite und seitlicher Versatz im eingeschnittenen Nahrelief |
| 4 | Fehlende Felsriegel und Blöcke | behoben | Begehbare Schultern und Steine über die Kronenbreite |
| 5 | Wandernde helle Flecken anstelle von Strähnen | teilweise | Feste Abwurfkanten, Strähnen nach Flugzeit. Zerreißen über Deckkraft im Material |
| 6 | Aufprall ohne Schaum, Wellen und Gischt | teilweise | Schaum zerfällt entlang der Reisezeit, Ringwellen ändern die Normale, Spritzer folgen Wurfbahnen |
| 7 | Gleichmäßig brauner Grund | teilweise | Kies, abgestufte Wassertiefe, Reflexion und Absorption aus dem Wehrwasser. Keine Brechung am Grund |
| 8 | Gras bis an die scharfe Uferlinie | teilweise | Nasser Steinsockel, Moos, Farn und auslaufende Grasdichte. Übergang in Bewegung prüfen |
| 9 | Querholz und Stufenholz fehlen | behoben | Stamm mit zwei Auflagern und drei verklemmte Hölzer an Stufen |
| 10 | Gelbstich der gesamten Wiese, des Himmels und der Ferne | offen | Globales Licht und Farbkurve bleiben unverändert |

### Gewässer und Prüfweg

**Grundlage.** In `public/world/oental.json` bilden die Linien 170, 168, 169 und 179 (ab null gezählt) einen zusammenhängenden
`stream` von 4 m Kartenbreite. Die Kaskade bei (907, 660) ist in D131 und D133 beschrieben. Die neue Strecke beginnt am Ende
von Linie 170 bei (897,64 / 654,87) und endet innerhalb von Linie 179 bei (920,03 / 681,08). Die Anschlüsse übernehmen die
tieferen Randhöhen der vorhandenen Bänder einschließlich 6 cm Bandversatz nach `baender.ts`. Die Spiegel liegen bei 57,50 und
47,10 m in Spielkoordinaten. Der obere Weg quert die Rinne als Furt.

**Modellgrenzen.** Die Maße der Stufen, Breiten, Bepflanzung, Abfluss und Mischzeiten in `content/wildbach.json` sind
Setzungen nach dem Zielbild. Das Gefälle der Becken bestimmt mit der Rauheit aus [D1530](PHYSIK.md) das Normaltempo.
Die Kronen erreichen die kritische Geschwindigkeit, der Strahl fällt mit 9,81 m/s². Der Abfluss bleibt in den rechnerischen
Querschnitten erhalten. Das Modell mittelt die Strömung über den Querschnitt. Einzelsteine, Schaum und Tropfen werden
für die Echtzeitdarstellung ohne Rückwirkung auf den Abfluss berechnet. Die Aufprallenergie geht im Kolk verloren.
Der kurze Flug der Spritzer vernachlässigt Luftwiderstand. Hölzer sind fest eingeklemmt. Das Waten erlaubt im Wildbach
den Griff an steile Ausstiege mit der üblichen Ausdauer, damit die Figur hinter einem Riegel herauskommt.

**Prüfweg.** `?region=oental&absetzen=907,672,0` mit der gleichen Ladezeit wie bei R4 öffnen. Mit `wildbach=0`
vergleichen. Erst `ort-0`, dann die Zeitfolge zu `ort-0-t1` und `ort-0-t2` und beide Seitenblicke prüfen. Mit WASD ans Ufer
gehen, mit Q/E drehen, mit T/G neigen, mit W zum Klettern gegen den Hang laufen, mit Leertaste vom Trockenen springen.
Beide Ufer, Furt und Stamm begehen, Rauschen beim Entfernen hören, Übergang vom Nahrelief auf das Bestandsband im Gang
und die zusätzliche Bildzeit prüfen. Ziel sind höchstens 2 ms pro Bild. Die Leitung übernimmt Bilder und Messlauf.

## Spielabnahme im Browser (D606)

```sh
npm run build
node tools/mess/spielabnahme.mjs --dist dist --metal
```

Der Lauf braucht die [Playwright-Installation der Messwerkzeuge](../tools/mess/pw.mjs) mit Chromium. Auf anderen Plattformen `--metal` weglassen.
`--fixtures` prüft die Ausgangsstände ohne Browser. Für einzelne Fälle `--fall` wiederholen, etwa `--fall rast --fall rueckreise`.
`--help` listet die verfügbaren Fälle. Den Build aus denselben Quelldaten erstellen und den Test getrennt vom Hoflauf starten.

Der lokale Server bindet nur an die Loopback-Adresse. Jeder Fall hat einen eigenen flüchtigen Browserkontext. Die Proben starten entweder leer oder mit
Stand aus den Inhaltsdaten. Die Reise beginnt direkt vor der Grenze. Die Rastprobe setzt einen Sieg voraus und bricht den zweiten Schreibvorgang in
IndexedDB ab. Der Offline-Fall lädt das Fahlmoos zuerst online, wartet auf den kontrollierenden Service Worker und die benötigten Modelle und Lichtfelder
im Cache, verlässt die Seite und öffnet die Startadresse bei gesperrtem Server und offline geschaltetem Browser. Die Gelegeprobe beginnt nach dem
Sieg über die Brutmutter mit allen drei Proben. Diese Teilprüfungen decken den Weg zu den jeweiligen Ausgangsständen nicht ab.

Ab D608 prüfen beide Reiserichtungen zunächst Abbrechen und dann Bestätigen. Der Fall `ankunftsfehler` bricht das Speichern im Ziel ab und
prüft beide alten Fassungen sowie den Link zum letzten gesicherten Ort. `verlauf` geht nach der Rückreise im Browser zurück und vor,
speichert die Position erneut und prüft einen Direktlink ins Fahlmoos. Mit `--fall verlauf --verlaufcache` darf Chromium den Seitencache nutzen.
Nur die Ausgabe `pageshow.persisted: true` belegt dabei eine Wiederherstellung aus dem Cache.

D649. Für den Vergleich am Wehr und in der Felsmulde einen lokalen Produktionsbau auf Port 4173 bereitstellen.
Die Befehle nacheinander vom Projektordner aus ausführen. `--fixtures` prüft nur die beiden Fassungen des Teststands.

```sh
node tools/mess/lichtgang.mjs --ort Felsmulde --folge 0110 --port 4173
node tools/mess/lichtgang.mjs --ort Stauwehr --folge 1001 --port 4173
```

Jede Ziffer startet mit eigenem Profil. 1 benutzt die Filterwiederverwendung aus D643, 0 den früheren Pfad.
Die Felsmulde misst 22 Sekunden im Stand, der Wehrgang 90 Sekunden über zehn wechselnde Gehabschnitte.
Ausgabe unter `.cache/mess/lichtgang-*/`. `--versatz 1000` verschiebt den Beginn der Beobachtung um eine Sekunde.
Nur getrennte Diagnoseläufe mit `--spur` benutzen. Die Dauer eines JavaScript-Aufrufs ist keine GPU-Zeit.

Der lange Lauf `--fall oental-antritt` ab D644 beginnt mit der normalen Figurwahl auf einem leeren Platz. Er fährt den Landweg
über Magd, Saal, Wirt und Pegellatte zum Stauwehr, geht zum Werkstor und endet bei der Auswahl am Wehr. Mit
`MESS_SPIELWEG_MENUE=1` öffnet er nach der Magd zusätzlich das Menü. Unter `.cache/mess/oental-antritt-*/` liegen Bilder der Halte
und die Positionsspur in `gang.json`. Die Zeit enthält Lesepausen und aufgezeichnete Halte. Sie eignet sich nicht für FPS-Vergleiche.
`--fixtures --fall oental-antritt` liest nur den Messweg. Der Geländetest läuft zusätzlich in `npm test`. Beides ersetzt den Browsergang nicht.

Ab D642 wartet `--fall heimkehr` nach abgebrochener Rast auf den unveränderten Heimweg. Erst nach bestätigter Rast nennt die Karte
„Was danach wächst“ und den Westuferweg zum Werkstor. Das gilt auch beim erneuten Laden. Der Fall setzt den abgeschlossenen Auftrag voraus.

Ab D643 schaltet `?wasserfilter=0` zum Vergleich auf den bisherigen Einzelaufbau der Wasserumgebung. Die Vorgabe hält bei normalem
Himmel das Material der Himmelskugel und die Filterziele über Lichtwechsel. Die sechs Ansichten und alle Filterstufen werden bei jedem
Wechsel neu gezeichnet. Am Wehr vor dem Gang auf offene Lesefenster prüfen und zurückgelegte Strecke sowie Minutensicherung mitführen.

Ab D609 beginnen `reinigung` und `spaetheilung` am Wehr mit vollständigem Probensatz, im zweiten Fall zusätzlich mit einem vorherigen Sieg.
Beide prüfen den Verbrauch, die getrennten Markierungen für Sieg und Heilung, die unveränderte Rastfassung und das Protokoll nach Ansprache,
erneutem Laden und Nachlesen im Heft. Die Beschaffung der Proben und der Sieg selbst sind keine Bestandteile dieser Fälle.

Ab D610 prüft `reiseneustart` zwei Neuladungen derselben Reise. Erst bricht die Ankunftstransaktion ab, anschließend schlägt die
Adressbereinigung nach dem Commit fehl. Die Probe erfasst alle Schreibversuche am Ziel. Eine Positionssicherung beim Verlassen der laufenden
Szene muss dieselbe Zielposition enthalten. `sitzungsfehler` verweigert den Eintrag für die Reise und prüft Fokus sowie anschließendes Speichern
am Ausgangsort. `regentenwahl` prüft Abbruch und Reinigung am Wehr per Tastatur.

Ab D611 kontrolliert `hinreise` den Weghinweis nach der Ankunft. `torfstadel` beginnt am Wegknoten östlich der Zuflucht und prüft die Rast in
beiden Speicherfassungen. `hinterauer` beginnt bei der Torfstecherin mit schon gelesener Karte. Die Probe nimmt den Auftrag an, holt die Belohnung
und nimmt den Folgeauftrag an. Die Strecke zwischen diesen Orten und die Molchreinigung sind darin nicht enthalten.

Der zusätzliche Lauf `--fall torfweg` startet zwei Meter vor der Nordgrenze im Œntal und geht nach der bestätigten Reise vom Südrand
des Fahlmooses entlang der Wegbeschreibung bis zur Rast und zum erneuten Laden am Torfstadel. Mit `--fixtures --fall torfweg` die Wegknoten
vorab aus den Weltdaten prüfen. Dieser längere Lauf nutzt W und Maussteuerung mit zwölf Minuten Zeitlimit für den Fußweg. Die Hofgrenzen
bleiben unverändert. Ein Halt durch eine Begegnung, ein Hindernis oder einen Fund unterbricht die Probe. Der letzte erreichte Wegpunkt und die
Position stehen im Protokoll. Die Bildzeiten messen den Weg nach dem Regionswechsel bis zum Anhalten.

Ab D612 prüft `talrast` den frühen Siegsvermerk und die erste Rast im Nachbargebiet in beiden Fassungen. `aufwachreise` setzt direkt bei
der Reiseübergabe ein und kontrolliert Aufwachpunkt, Fortschritt, Adressbereinigung und Fortsetzen. Der zusätzliche Lauf
`--fall molchzug`, `--fall molchrest` und `--fall molchsperre` prüfen nach zwei bestätigten Rasten am Torfstadel die Wegbeschreibung,
den Abbruch der dritten Rast, die anschließende Positionssicherung und den erfolgreichen neuen Versuch. Nach erneutem Laden
prüft die Serie beide Speicherfassungen und die Kartenanzeige. Bei 64 verbrauchten befallenen Molchen kommen zwei Tiere vom
Nordhang, bei einem belegten Überlebenden eines und bei geheiltem Œntal keines. Die Probe beginnt mit vorbereiteten Spielständen.

`--fall molchrueckkehr` beginnt direkt bei einem befallenen Wildvorkommen im Fahlmoos. Die Figur bleibt stehen, bis die Begegnung
endet. Danach muss sie im Œntal an der letzten Zuflucht aufwachen. Der Test prüft den Bericht, die unveränderte Rast und den Neustart.
`torfkern` beginnt bei Hinterauer mit erfüllten Bedingungen und frühem Siegsvermerk. Er prüft das Kartenziel, die drei Auszahlungen
und den Hinweis nach dem Neustart. Das Reinigen beider Molche im laufenden Spiel ist eine eigene Aufgabe.

Ab D614 lädt `--fall beckenweg` zwei unabhängige Messstände im Œntal mit `weltlook=1&messung=1` und `beckenprobe=vor` bzw.
`beckenprobe=nach`. Die Figur geht vom Ufer zum gleichen Punkt und wieder zurück. Geprüft werden die Höhe der Figur in beiden Zuständen
und der unveränderte Speicher. Der Versuch schaltet den Wasserstand nicht während der Rast um.

Ab D616 prüft `wegkarte` die Wegbeschreibung vor dem Stadel und nach dessen Besuch beim Fortsetzen.
`altproben` startet mit den schon vor D240 möglichen Abholungen ohne Kulturen und prüft das einmalige Einsetzen am Wehr.
`ankunftszuflucht` unterbricht das Schreiben am Torfstadel, wiederholt die Ankunft und verweigert anschließend die
Adressbereinigung. Nach dem Neuladen müssen Ziel, Rast und vermerkte Taten erhalten sein.
Für zwei zusätzliche Läufe die Wildbegegnung im Fahlmoos mit `--fall aufwachfehler` und `--fall aufwachschreibung` starten.
Der erste verweigert die Sitzungsspeicherung und prüft den Wiederholungsdialog über ein Neuladen hinweg.
Der zweite bricht das Speichern des Berichts am Ausgangsort ab und erlaubt es beim erneuten Aufbruch.

D618. Mit `MESS_TORFSPUR=1` vor dem Aufruf von `--fall torfweg` werden die 60-Sekunden-Aufrufe und Schreibzeiten getrennt
von Kachelübertritten erfasst. Der Lauf legt in `.cache/mess/torfweg-…/` die Rohdaten und die Auswertung ab.
`node tools/mess/torfspur.mjs <Pfad-zu-roh.json>` wiederholt die Auswertung ohne Browser.
Die Gruppen können sich überlappen. Zeitliche Nähe zum Ereignis allein belegt keine Ursache.

Mit `--fall beckenrast` und `--fall beckenabbruch` ab dem Schuppen am Nordufer den bestätigten und den abgebrochenen
Rastvorgang getrennt prüfen. Voraussetzung ist ein früher Sieg im vorbereiteten Stand. Dieselbe Eingaberoute führt zur
D614-Querung. Geprüft werden beide Speicherfassungen, die gezeichnete Wasserhöhe und der Fußpunkt nach dem Anhalten.
Die Beckenprobe läuft nur unter `?region=oental&weltlook=1&beckenprobe=stand` oder nach entsprechender Rückkehr.
Die Bildpaare entstehen am Ziel unter `.cache/bilder/D618/`. Tageszeit und Blick folgen dem Spielweg.

Mit `--fall tageslauf` die ersten 84 m im Fahlmoos mit laufender Spieluhr gehen. Der DGM1-Ring muss
während des Wegs dasselbe Netz behalten und anderes Sonnenlicht empfangen. Die Bildzeiten gelten für diesen
kurzen Abschnitt. Den gesamten Weg, die Rast und das Fortsetzen prüft weiter `--fall torfweg`.

D620–622. Weitere Fälle je über `--fall` im selben Produktionsbuild prüfen.

- `umweltsturz` hebt die Figur einmal um 20 Spielmeter über dem Wildvorkommen an. Ab dort laufen Schwerkraft,
  Landung, Niederlage, Speicherung und Aufwachen im Spiel. `sturzschreibung` bricht das Speichern des Berichts
  ab und gibt den Speicher für den zweiten Versuch frei. `molchrueckkehr` bleibt die Gegenprobe ohne Höhenvorgabe.
- `start` und `magd` prüfen auch den nachlesbaren Kartentext. `werkstor` setzt einen alten Siegschlüssel und
  den Wehrfund voraus. Die zwei Aufträge am Tor werden im Spiel angenommen und abgeholt. `heimkehr` prüft
  mit einem separaten Stand, dass erst die bestätigte Rast den Rückweg auf der Karte beendet.
- `regentenwahl-pad` liest im normalen Gamepad-Poller simulierte Standardtasten. Geprüft werden gehaltene
  und gleichzeitige Eingaben, Abbruch, Fokus, Heilung und erneute Ansprache. Ein physisches Gerät bleibt separat zu prüfen.

D624. Mit `MESS_FERNPEGEL=1` vor den beiden Aufrufen `--fall beckenrast` und `--fall beckenabbruch`
wird das Wasser am Nordschuppen vor und nach dem Speicherversuch geprüft. Im Fernversuch steht zusätzlich
`beckenfern=1` in der Adresse. Eine nicht eingehängte Fläche ergibt keinen Fernnachweis. In beiden Fällen
bleiben die zwölf Wegpunkte, die Sichtprüfung am Becken und die Prüfung der Spielstände erhalten.
Die Gegenprobe `--fall beckenweg` führt aus derselben Startlage bei beiden Pegeln ins Wasser und wieder hinaus.

D625–626. `hinterauer` prüft die Etappe nach Annahme des zweiten Auftrags auch nach dem Neuladen.
`ankunftszuflucht` prüft zusätzlich die beiden Fokusziele und die Wiederholung per Eingabetaste.
`talrast` wartet auf die Bestätigung und ihr selbstständiges Verschwinden.

D628. Mit `MESS_SPIELBECKEN=1` vor `--fall beckenrast` oder `--fall beckenabbruch`
startet dieselbe Spielfahrt auf `/` ohne Messparameter. Im geladenen Spielstand ist der Flussvater
besiegt, die erste Rast steht aus. Die eingehängte Wasserfläche muss jetzt schon am Schuppen
vorhanden sein. Nach der Querung folgt der Test am erneut geladenen Ufer ohne Netz. Er vergleicht
Pegel, Figur und letzte Rast. Die Bilder dieser beiden Fahrten liegen in `.cache/bilder/D628/`.

D629. `--fall beckenoffline` prüft unabhängig vom langen Gang das Laden am hohen Pegel nach einem
Online-Besuch. Er trennt Server und Browser vom Netz, öffnet das Spiel über den Service Worker und prüft
den Abruf der Graskachelgrenzen, die Höhe der Figur, die Wasserfläche und den Erhalt der letzten Rast.

D630–632. Mit `--fall zieloffline` nach zwei Besuchen des Œntals ohne Netz an die Grenze zur noch nicht geladenen
Zielkarte gehen und den Rückweg zur gesicherten Position prüfen. `--fall sitzungslesefehler` sperrt das Lesen der
Reiseabsicht erst am Ziel. Nach Rückfall, Browser-Zurück und Neuladen muss der Ausgangsort erhalten bleiben.
`--fall moorproben` beginnt am Gelege mit drei belegten Abholungen ohne Kulturen, kontrolliert die Heilung und lädt
erneut. `--fall schmalekarte` prüft die erste Wegbeschreibung bei 640 × 540, die Tastaturführung durch die Reiter,
beide Scrollgrenzen und den Fokus nach dem Schließen.

D634–635. `--fall menuepause` hält einen simulierten Stick 2,6 Sekunden lang vorwärts. In der Karte müssen
die Figur und die Tageszeit stehen bleiben und anschließend wieder anlaufen. `--fall menue-pad` benutzt den
Standard-Poller, öffnet mit Start, wechselt mit RB, Steuerkreuz und A die Reiter und prüft das Schließen sowie
einen zweiten Durchgang mit Escape. Ein physisches Gerät bleibt gesondert zu prüfen.

D645–648. `--fall wirt-fokus` nimmt beim Wirt einen Auftrag mit früh gelesener Pegellatte an.
`--fall spind-zu` und `--fall spind` prüfen am Nordufer die fehlende und die gelesene Freigabe sowie
den Besitz nach dem Neuladen. `--fall menue-seiten` öffnet Spielstände und Einstellungen über die Tastatur,
ändert die Lautstärke und stellt sie über den simulierten Controller zurück. `--fall platzwechsel` startet
mit zwei belegten Plätzen, bricht erst in der Rückfrage und dann per IndexedDB-Fehler ab. Anschließend führt
der Weg von Fahlmoos ins Œntal, nach einem Neustart zurück und zur Kontrolle beider Rastfassungen.

D637. Bei `--fall zieloffline` vor dem Trennen des Netzes den vollständigen Aufbau der zweiten Szene abwarten,
einschließlich der unter ihrer aktuellen Adresse gecachten Vorhangdatei. Nach dem Rückfall muss die Ausgangswelt
bis zur ausgewiesenen Ladezeit ohne fehlgeschlagene Anfragen und ohne Ortslichtwarnungen laden.

### Torfanlauf (D633)

Die Anfahrt auf Weg 40 beginnt am Wegpunkt 19 der langen Torfstrecke. Die Kamera blickt entlang der vorherigen
Bewegung. Bei getrennten Läufen die Uhr mit `MESS_TORFUHR=fest`, `lauf` und `versetzt` betreiben. Der letzte
Lauf wartet nach dem Einschalten der Uhr eine Sekunde länger vor dem ersten Schritt. Für die Beispiele muss
dieselbe Vorschau unter Port 4173 laufen. Die Namen pro Versuch neu wählen. Die CPU-Probe benötigt die zugehörigen
Source Maps, beispielsweise mit `npm run build -- --sourcemap hidden`.

```sh
MESS_TORFUHR=fest node tools/mess/vergleich.mjs moor-fest-01 '' torfanlauf 4173
MESS_TORFUHR=lauf node tools/mess/vergleich.mjs moor-lauf-01 '' torfanlauf 4173
MESS_TORFUHR=versetzt node tools/mess/vergleich.mjs moor-versetzt-01 '' torfanlauf 4173
MESS_TORFUHR=fest node tools/mess/cpuprofil.mjs moor-cpu-01 '' 4173 dist torfanlauf 25
MESS_TORFUHR=fest MESS_TORFAUSGABE=1 node tools/mess/vergleich.mjs moor-ausgabe-01 '' torfanlauf 4173
```

Der Bericht enthält unter `torf` die Intervalle im Umkreis von zwei Metern um (−376,006 / 1070,876).
Die Anfahrt muss die Stelle bis auf 80 cm treffen. Auslastung und Bildausgabe getrennt auswerten.
Ein Kurzstart ohne den vorherigen Spielweg hat einen anderen Ladezustand als die gesamte Fahrt ab der Grenze.

Ab D636 meldet die CPU-Fahrt verspätete Farb- und Normalenkarten von Bodenpflanzen sowie zugehörige
Programmabfragen ab 2 ms. Mit `node tools/mess/cpuprofil.mjs --pruefe-torfanlauf .cache/mess/moor-cpu-01/bericht.json`
lässt sich die Prüfung wiederholen. In älteren Aufnahmen fehlen Kartentransfers unter 2 ms. Ein vollständiger
Bericht enthält die tatsächliche Strecke, die W-Eingabe und WebGL-Protokolle. Diese Prüfung bewertet weder die
gesamte Bildrate noch die Langstrecke.

## Automatischer Hof-Test am M1 (D486)

`npm run test:hof` baut den aktuellen Quellstand, startet eine eigene lokale Vorschau und beendet sie nach dem Lauf. Auf dem Apple M1 startet `npm test` den Hof-Test automatisch nach den Fachtests. Chromium und Playwright müssen gemäß [Messwerkzeugen](../tools/mess/pw.mjs) installiert sein. Andere Renderer während der Messung schließen.

Zwei feste Kamerastandorte prüfen Atlas-Ausschnitt, Anzahl und SHA-256 der tatsächlich verwendeten Streumatrizen gegen D485. Die Referenz in `tools/mess/hofdetails.json` wird beim Test ausschließlich gelesen. Danach folgen zwei vollständige, getrennt geladene Läufe auf der 152-m-Route mit allen zwölf Wegpunkten (960 × 540, DPR 1). Fehlende Wegpunkte, Browserfehler oder abweichende Streu lassen den Test fehlschlagen.

Die Bildzeitgrenzen orientieren sich an den beiden D485-Läufen. Je Lauf gelten mindestens 50 B/s im Mittel, p95 ≤ 35 ms und Spitze < 100 ms. Beide Läufe zusammen dürfen höchstens zwei Bilder über 50 ms haben. Zu jedem Ausreißer stehen Position und Abschnitt im JSON-Bericht unter `.cache/mess/hoftest-<Zeitstempel>/`. Ein separater Profillauf folgt bei jedem Überschreiten von 50 ms. Im Profil zählen verspätete Uploads ab 2 ms der bekannten Stumpf- und Fichtenkarten als Fehler. Seine Bildzeiten gehen nicht in die Wertung ein. Die Matrixprüfung deckt Anordnung und Größe der Streukarten ab. Licht, übrige Materialien und die Wahrnehmung von Flimmern brauchen weiterhin eine Sichtprüfung.


Für die Ursachenanalyse ab D614 erfasst `MESS_HOFSPUR=1 npm run test:hof` die GPU-Zeit und die Chromium-Ausgabe während derselben
Fahrt. Pro Lauf entstehen `zeit.json`, bei vollständiger Aufzeichnung `chromium.json` und die Zuordnung `hofspur.json`. Fehlende
Messwerte bleiben offen. Die Instrumentierung selbst kann Zeit kosten. Für die Abnahme den normalen Hof-Test ohne diese Variable ausführen.

## Kameraschwenk auf der Milbinger Straße (D483)

`ort:milbinger` verwendet für alle drei Werkzeuge dieselben Wegpunkte aus der Ortsakte.
Nach dem Produktionsbuild und Start der Vorschau auf Port 4173 jeweils einen neuen Ausgabenamen verwenden.

```sh
node tools/mess/vergleich.mjs milbinger-lauf-01 '&ziel=milbinger' ort:milbinger 4173
node tools/mess/cpuprofil.mjs milbinger-profil-01 '&ziel=milbinger' 4173 dist ort:milbinger 50
node tools/mess/echtzeitfahrt.mjs milbinger-film-01 '&ziel=milbinger' ort:milbinger 1280x720 4173
```

Die Zeitmessung erfasst auch HUD-Ladezeit und Dauer des Materialvorlaufs. Im Einzelbildprofil ordnet
`programme` Treiberaufrufe ab 2 ms dem gezeichneten Objekt zu, soweit der Browser die Zuordnung erlaubt.
Für den Gegenlauf im selben Build `&ortsvorlauf=0` ergänzen. Kameraaufnahme und CPU-Profil getrennt
von den Bildzeitläufen starten.

Für den D484-Gegenlauf mit verspätetem Stauwehr-Grün `MESS_GRUEN_VERZUG_MS=6200` vor
den Profilbefehl setzen. Das Messwerkzeug hält nur diese GLB-Antwort bis 6,2 s nach dem Beginn
des Ortsvorlaufs zurück. `gruenFreigegebenMs` und die Einträge in `vorlauf` verwenden die Browseruhr.
Im Uploadbericht stehen Objekt und Attribut, wenn das übertragene Array am Ende des Gangs noch in
der Szene registriert ist. Bei gemeinsam genutzten Attributen steht das erste gefundene Objekt.

## Voraussetzungen

Node-Abhängigkeiten installiert, Blender im PATH; der Blender-Pfad benutzt
Cycles/Metal auf dem M1. Playwright bleibt wie bei den bisherigen Messwerkzeugen
außerhalb des Projekt-Manifests. `tools/mess/pw.mjs` lädt zuerst `playwright` über
Node, sonst die lokale Installation unter `.cache/mess/node_modules/playwright`.
Wenn sie fehlt:

```bash
mkdir -p .cache/mess .cache/bilder
(cd .cache/mess && npm init -y && npm install playwright && npx playwright install chromium)
```

Vor Spielmessungen `npm run build`, dann in einem zweiten Terminal:

```bash
npm run preview -- --host 127.0.0.1 --port 4173 --strictPort
```

Ein bereits laufender Preview-Server kann verwendet werden. Port-Konflikte nicht
durch Beenden fremder Prozesse lösen. In einer Sandbox benötigt der lokale
Chromium-Start gegebenenfalls eine Freigabe; ein verweigerter Browserstart ist
kein Rendering-Befund.

## Kamera-Adressen aus D155

Quelle: ausgeführte Kette `.cache/kette155i.sh`, Parameterimplementierung in
`src/scenes/RegionsSzene.tsx`. Die Adressen konservieren den damaligen Messlauf;
nach Gelände-/Kameraänderungen aus der neuen Blender-Szene neu ableiten.

| Szene | Spieler: `absetzen=x,z,grad` | Kamera: `kamera=x,y,z,tx,ty,tz` |
|---|---|---|
| Felsmulde | `-810,599.5,263` | `-810,455.195,599.5,-795,456.095,601.2` |
| Stauwehr | `1045,885,304` | `1068,47.959,867,1105,43.899,842` |

**Die y-Werte sind seit D164 nachgezogen** (vorher 454.99 / 455.89 und 48.25 / 44.19). Sie sind
`h0 + Blender-Z`, und `h0` hat sich mit der Geländekorrektur aus D162 verschoben: Felsmulde
452,9119 → 453,1171, Stauwehr 46,7470 → 46,4557. Gemessen an der Bogenkamera der Felsmulde
über Kantenbilder halbiert das den senkrechten Versatz zwischen Spiel und Render von 8 auf
4 Pixel. Der Rest ist nicht die Adresse: Der Restfehler der Überlagerung **steigt** dabei
(29,2 → 33,6), also dominiert die Helligkeit, nicht die Deckung. Weiter feilen lohnt nicht.

Beide verwenden `stimmung=zielbild&fov=42.6&kontur=0`. `fov` ist das **senkrechte**
Sichtfeld; `kamera` fixiert Blickpunkt und Ziel, `absetzen` setzt weiterhin die
Figur und damit den Bereich für LOD/Streaming. `&ao=0` schaltet für einen A/B-Lauf
SSAO aus. Ohne `ao` gilt der aktuelle Standardwert.

```bash
node tools/mess/stil.mjs --gpu '-810,599.5,263' d156_felsmulde '&stimmung=zielbild&kamera=-810,454.99,599.5,-795,455.89,601.2&fov=42.6&kontur=0'
node tools/mess/stil.mjs --gpu '1045,885,304' d156_stauwehr '&stimmung=zielbild&kamera=1068,48.25,867,1105,44.19,842&fov=42.6&kontur=0'
node tools/mess/stil.mjs .cache/bilder/oental_zielbild.png .cache/bilder/stauwehr_zielbild.png
```

Ergebnisse: PNG unter `.cache/bilder/<name>.png`, Zahlen auf stdout. Pro neuer
Iteration einen neuen Namen verwenden; das Skript überschreibt vorhandene Namen.
Die Referenzdateien aus D153/D155 erhalten, nicht neu darüber rendern.

**Grenze der historischen Messung:** Das Werkzeug fotografiert mit 900×620,
Blender rendert voll mit 1920×1080. Trotz gleicher Kamera und vertikalem FOV sind
die horizontalen Bildausschnitte verschieden. Diese Zahlen reproduzieren D155,
sind aber kein pixelgenauer Vergleich. Für eine neue visuelle Abnahme zuerst das
Seitenverhältnis angleichen und dafür eine eigene Messreihe führen. `--voll`
ändert nur die Auswertung, nicht den Viewport. Seit D157 setzt `--format=16:9`
den Viewport auf 960×540; für neue Referenzvergleiche dieses Format verwenden.
Die historischen D155-Zahlen bleiben in ihrem ursprünglichen Format erhalten.

## Was die Werkzeuge messen

| Werkzeug | Ergebnis / Einsatz |
|---|---|
| `tools/mess/stil.mjs` | Linear-sRGB-Leuchtdichte (Median, p10, p90), Anteil unter 0,02 / über 0,30, Sättigung, Drittel, Licht-/Schattenfarbe, lokaler Kontrast und Farbtonfamilien. Standard: Höhenbereich 14–78 % ohne HUD; `--voll`: gesamtes Bild. |
| `tools/mess/sonde.mjs` | InstancedMeshes aus `window.__szene`: Instanzzahl, Dreiecke je Geometrie, Materialtyp, Flat Shading, Attribute und Shader-Key. Ausgabe ist ein JSON-Array, kein automatisches Qualitätstor. |
| `tools/mess/konsole.mjs` | Gefilterte Konsolenmeldungen (`error`, `THREE`, `glut`, `shader`) und `pageerror`. Meldungen manuell bewerten; Exit 0 garantiert keine fehlerfreie Szene. |
| `tools/mess/pw.mjs` | Gemeinsamer Playwright-Loader; keine eigene Messung. |

```bash
node tools/mess/sonde.mjs '0,0,310' '&zeit=0.26&kontur=0'
node tools/mess/konsole.mjs '1045,885,304' '&stimmung=zielbild&kamera=1068,48.25,867,1105,44.19,842&fov=42.6'
```

`stil.mjs --gpu` und die Sonde benutzen Metal; die Konsole startet ohne diese
GPU-Optionen. Das Stilwerkzeug wartet auf Menü, Ladezeit und vier Sekunden stabile
HUD-Dreieckszahl (mit Zeitlimits). Sonde/Konsole warten nach dem Menü feste zwölf
Sekunden. Bei unvollständigem Laden ist deren Ergebnis nicht belastbar. Keine
Look-/Bewegungsabnahme allein aus einer Zahl oder einem Standbild ableiten.

## LOD während Bewegung prüfen (D157)

```bash
node tools/mess/lodlauf.mjs neuer_waldlauf '0,0,310' 24
node --import tsx tools/baumvergleich.ts .cache/d157-baseline/props public/props .cache/neuer-baumvergleich.json 512
```

Der Lauf hält vorwärts + Rennen, protokolliert echte Instanzwechsel und erzeugt
Video/Bildfolge unter `.cache/mess/<name>`. Er scheitert bei Browserfehlern,
doppelten Bauminstanzen oder wenn kein LOD-Wechsel beobachtet wurde. Das ist
kein Beweis für unsichtbare Übergänge: Video/Bildfolge zusätzlich ansehen.
Der CPU-Vergleich misst sechs Silhouettenrichtungen in einem gemeinsamen Rahmen;
Shaderlöcher, Wind, Farbe und Bildrate bleiben ausdrücklich außerhalb dieser Messung.

`?wasser=physikalisch` aktiviert den zusätzlichen Transmission-Pass für A/B-Läufe.
Der Standard verwendet transparente Absorption. Gleiche Kamera, Bildgröße und
fertig geladenen Stand vergleichen; beide Pfade haben unterschiedliche Kosten.
Die Himmelsreflexion entsteht aus dem vorhandenen Spielhimmel bei Lichtwechsel;
sie enthält keine Bäume oder Bauwerke. Transmission ersetzt diese fehlende
Szenenreflexion nicht.

`?aoRadius=<Meter>` überschreibt die Reichweite der Tiefenverdeckung (Standard
seit D158: 8 m wie der AO-Bake der Bauwerke, zulässig bis 32 m). Ein größerer
Radius ersetzt keine gebackene Himmelsverdeckung; A/B-Bilder zusätzlich auf Halos
und ferne Streifen prüfen.

## Blender ↔ Welt

`tools/terrainexport.ts` exportiert relativ zu Mittelpunkt `(cx,cz)` und Höhe `h0`:

```text
Blender (X,Y,Z) = (Welt.x − cx, cz − Welt.z, Welt.y − h0)
Welt (x,y,z)    = (cx + X, h0 + Z, cz − Y)
```

| Szene | cx / cz | h0 in Weltmetern (D155) | Nahfeld / Fernfeld |
|---|---|---|---|
| Felsmulde | −800 / 600 | 452,91191750150034 | 320 m / 1 m Raster; 2400 m / 8 m Raster |
| Stauwehr | 1110 / 871 | 46,74701445112107 | 320 m / 1 m Raster; 2400 m / 8 m Raster |

Verbindlich ist die beim Export erzeugte `terrain.json`, nicht die gerundete
Kameraadresse. Der glTF-Exporter dreht Blender-Z nach Y und Blender-Y nach −Z;
`public/bauten/register.json` liefert danach Ursprung und `h0` für die Engine.

## Kettenrezept

Die Übergabe sichert auch den zuvor nur in `.cache/` vorhandenen Terrainexport
unter `tools/terrainexport.ts`. Die folgenden Befehle sind das Rezept für einen
**neuen** Bau, keine bei jeder Dokumentationsänderung nötige Prüfung. Neu erzeugte
Dateien liegen zunächst unter `.cache/d156-neubau/`; für spätere Läufe einen
neuen Ordnernamen wählen. Bestehende `.blend` und Referenzbilder bleiben erhalten.

### 1. Terrain und Zielbilder

```bash
npx tsx tools/terrainexport.ts -800 600 320 1 .cache/d156-neubau/felsmulde
npx tsx tools/terrainexport.ts -800 600 2400 8 .cache/d156-neubau/felsmulde fern_
npx tsx tools/terrainexport.ts 1110 871 320 1 .cache/d156-neubau/stauwehr
npx tsx tools/terrainexport.ts 1110 871 2400 8 .cache/d156-neubau/stauwehr fern_
blender --background --python tools/szenenbau.py -- .cache/d156-neubau/felsmulde .cache/d156-neubau/felsmulde.blend .cache/d156-neubau/felsmulde.png voll felsmulde
blender --background --python tools/szenenbau.py -- .cache/d156-neubau/stauwehr .cache/d156-neubau/stauwehr.blend .cache/d156-neubau/stauwehr.png voll stauwehr
```

`schnell` statt `voll`: 960×540 / 24 Samples; `voll`: 1920×1080 / 48 Samples.
Keine historischen Referenzwerte auf einen frisch geänderten Bau übertragen.

### 2. Szenenexport und Packen

**Der Exporter liest derzeit fest `.cache/blender/terrain.json`.** Vor jedem Export
muss dort die Metadatei genau dieser Szene liegen. Falsche Metadaten versetzen das
Bauwerk trotz erfolgreichem Export. Exporte daher seriell ausführen und die
vorhandene Datei vorher sichern (falls vorhanden):

```bash
mkdir -p .cache/blender
if test -f .cache/blender/terrain.json; then
  cp -n .cache/blender/terrain.json .cache/d156-neubau/terrain.baseline.json
fi
cp .cache/d156-neubau/felsmulde/terrain.json .cache/blender/terrain.json
blender --background .cache/d156-neubau/felsmulde.blend --python tools/szenenexport.py -- .cache/d156-neubau/bauten felsmulde 512
cp .cache/d156-neubau/stauwehr/terrain.json .cache/blender/terrain.json
blender --background .cache/d156-neubau/stauwehr.blend --python tools/szenenexport.py -- .cache/d156-neubau/bauten stauwehr 512
if test -f .cache/d156-neubau/terrain.baseline.json; then
  cp .cache/d156-neubau/terrain.baseline.json .cache/blender/terrain.json
fi
npx tsx tools/bautenpack.ts .cache/d156-neubau/bauten/felsmulde-bauten.glb .cache/d156-neubau/bauten/felsmulde-gruen.glb .cache/d156-neubau/bauten/stauwehr-bauten.glb .cache/d156-neubau/bauten/stauwehr-gruen.glb
```

`bautenpack.ts` überschreibt seine Eingaben, daher nur frisch exportierte GLB
packen. D155 packte Bauten und Grün; Wasser bleibt eigener Export. Der Exporter
kann nach dem Schreiben beim Beenden hängen: frische GLB, aktualisierten
Registereintrag **und** die Log-Zeile `fertig <name>` prüfen. Nur den eigenen
Exportprozess beenden, keine pauschalen `pkill`-Befehle. Auch nach einem Abbruch
die gesicherte Metadatei wiederherstellen. Eine Zeitüberschreitung allein gilt
nicht als erfolgreicher Export.

Für bereits gepacktes Grün seit D157 verlustfrei in eine neue Datei schreiben:

```bash
npx tsx tools/bautenpack.ts --verlustfrei --aus .cache/neues-stauwehr-gruen.glb public/bauten/stauwehr-gruen.glb
```

Meshopt komprimiert vorhandene Attribute ohne neue Quantisierung. `--aus` lehnt
bestehende Ziele ab. Die Dateiersparnis ist keine GPU-Ersparnis: Dreiecke und
dekodierter Speicher bleiben gleich. HTTP-gzip/Brotli separat messen, weil der
Codec deren Kompressionsverhältnis verändert. Der Roundtrip-Test in `make check`
prüft Werte und Dreiecke mit dem tatsächlichen Decoder der Engine.

### 3. Bäume, Übernahme und Build

```bash
blender --background --python tools/baumbau.py -- .cache/d156-neubau/props 4
```

Das baut zwei Arten × vier Varianten × drei Stufen = 24 GLB plus `baeume.json`.
Nach Prüfung die erzeugten Dateien gezielt nach `public/bauten/` bzw.
`public/props/` übernehmen und die **betroffenen** Einträge des bestehenden
Bauwerkregisters aktualisieren; andere Bauwerke erhalten. Dieser Schritt ist eine
bewusste Asset-Änderung, kein Bestandteil einer reinen Messung.

```bash
make check
npm run build
```

Danach Preview und Messungen wie oben, zusätzlich freie Bewegung durch die
LOD-Übergänge. `/bauten/` wird laut D155 erst zur Laufzeit gecacht: Ein bisher
unbesuchtes Bauwerk ist offline nicht automatisch vorhanden.

## Was das Bake darf — und was die Engine macht (D159)

Die Bauwerke tragen ihr AO **in der Grundfarbe**. Die Reichweite entscheidet, was gebacken wird:

| Reichweite | misst | gehört | 
|---|---|---|
| ~0,35 m | Fuge, Kerbe, Kontaktschatten | ins Bake (ein Pixel breit, SSAO löst das nicht auf) |
| ~8 m | Mauer verschattet Hof | in den **SSAO-Pass** der Engine (`?aoRadius=`, Vorgabe 8) |

Beides zu backen heißt, die grosse Verdeckung doppelt zu rechnen. Mit `light_settings.distance = 8.0`
sah ein Stein in einer Mauer fast nur Mauer: `ao ≈ 0` über die ganze Fläche, gebackene Farbe `#3a3a32`
statt `#8a7a68`, im Spiel eine schwarze Wand. **Das war an den Bildwerten nicht zu sehen** — Median und
Drittel lagen im Rahmen, weil heller Himmel und schwarze Wand sich im Mittel aufheben.

**Deshalb: nach jedem Export eine Textur ansehen, nicht nur messen.**

```bash
node -e "const fs=require('fs');const b=fs.readFileSync('public/bauten/felsmulde-bauten.glb');
const jl=b.readUInt32LE(12),j=JSON.parse(b.slice(20,20+jl).toString()),bin=20+jl+8;
const m=j.meshes.find(m=>/MauerA\$/.test(m.name)),mat=j.materials[m.primitives[0].material];
const t=j.textures[mat.pbrMetallicRoughness.baseColorTexture.index];
const img=j.images[t.source??t.extensions?.EXT_texture_webp?.source],bv=j.bufferViews[img.bufferView];
fs.writeFileSync('.cache/mauer.webp',b.slice(bin+(bv.byteOffset||0),bin+(bv.byteOffset||0)+bv.byteLength));"
sips -s format png .cache/mauer.webp --out .cache/mauer.png
```

Gut ist: helle Steinflächen, sichtbares Moos, **kein Schwarz zwischen den UV-Inseln**. Das Schwarz kommt
von zu kleiner `MARGIN` (jetzt 24 px mit `ADJACENT_FACES`, `island_margin` 0,012) und blutet beim
Mipmapping in die Steine — sichtbar erst ab etwa 30 m Kameraabstand.

**Fülllicht.** Eine sonnenabgewandte senkrechte Fläche lebt in der Engine allein vom
`hemisphereLight`, das sie mit dem Mittel aus Himmel- und Bodenfarbe beleuchtet; im Render füllt sie der
Himmelsverlauf **und** indirektes Licht. `?umgebung=4` ist der Regler dafür. Was die Engine prinzipiell
nicht hat, sind Bounces: Fuge und Hof bleiben deshalb dunkler als im Render, und das ist keine
Reglerfrage — dort hilft nur Geometrie (flacherer Mörtelkern) oder gebackenes indirektes Licht.

## Bauwerke packen — Reihenfolge zählt (D159)

Ein Szenenexport schreibt **alle** Dateien der Szene neu, auch das Grün, und zwar unkomprimiert.
Nach jedem Export deshalb beide Schritte, in dieser Reihenfolge:

```bash
npx tsx tools/bautenpack.ts public/bauten/<szene>-bauten.glb public/bauten/<szene>-gruen.glb
npx tsx tools/bautenpack.ts --verlustfrei public/bauten/<szene>-gruen.glb   # Kontrolle: darf nichts mehr ändern
```

`--verlustfrei` allein auf eine frisch exportierte Datei bringt nur die Hälfte (Stauwehr-Grün 59 → 31,7 MB
statt 12,9 MB): Meshopt komprimiert quantisierte Attribute deutlich besser, und quantisiert wird im ersten
Lauf. Prüfen mit `ls -la public/bauten/` — Grün gehört bei 8–13 MB, nicht bei 39–59 MB; die Dreieckszahl
muss dabei gleich bleiben (Felsmulde 542.676, Stauwehr 840.104).

## Bildtor grunden — mit Blick ins Bild (D160)

`npm run bildtor` laeuft seit D160 mit echter GPU (Metal); SwiftShader stirbt an den 6 M Dreiecken der
Felsmulde. Playwright kommt ueber `tools/mess/pw.mjs`, kein Symlink noetig. Preview muss laufen.

**Vor `--neu` jeden Fall ansehen, dessen Zahlen sich stark bewegt haben.** Das Tor misst „ist das Dunkle
leer?" — es merkt nicht, ob der **Gegenstand** des Falls noch im Bild ist. Zweimal ist genau das passiert:
G-134 (Dorf ohne Haeuser) und D160 (der Fall „Fenster" stand am Wehr, wo die 160-m-Freihaltung des
Bauwerks seit D155 die Haeuser ausblendet — er mass fuenf Ledger-Zeilen lang nichts).

```bash
node tools/mess/stil.mjs --gpu '1350,495,0' probe '&zeit=0'     # denselben Ort einzeln aufnehmen
```

Nachtfaelle sind im Rohbild kaum lesbar — zum Pruefen aufhellen (Faktor 6–7), dann sieht man sofort, ob
Haeuser, Wasser oder Wald da sind, wo sie sein sollen. Erst danach `npm run bildtor -- --neu`, und jede
Median-Warnung im Ledger begruenden.

## Tonwertkurve: der Render ist AgX, die Engine war ACES (D161)

`tools/szenenbau.py` setzt `view_transform = 'AgX'` und den Look `AgX - Medium High Contrast`;
die Engine rechnete mit `ACESFilmicToneMapping`. **Jeder Vergleich Spiel gegen Render hat bis D161
auch den Kurvenunterschied gemessen.** `?kurve=agxlook|agx|aces|neutral|linear` macht ihn sichtbar,
`src/scenes/tonwert.ts` bildet den Look nach.

Die Kurve ist **gemessen, nicht umgerechnet** — Blenders Look sitzt im AgX-Log-Raum, dessen
Normierung sich nicht verlaesslich auf three.js uebertragen laesst:

```bash
blender --background --python .cache/rampe.py      # Rampe durch Blender, mit und ohne Look
node .cache/rampe_lesen.mjs 1 2.462                # dieselbe Rampe durch die echte Engine
```

`dist/rampe/` (gitignored) haelt dafuer eine Seite mit `preserveDrawingBuffer` — ohne das liest
`readPixels` nach dem Compositing nur Nullen. Ergebnis der Messung: Engine-AgX und Blender-AgX
weichen bei Belichtung 2,462 (= 2^1,3, Blenders Exposure) nur um **0,067** voneinander ab; der
Look ist der eigentliche Unterschied.

**Eine Kurve fuer den Look muss 0 auf 0 halten.** Der naheliegende Kontrast um einen Pivot
(c = 1,19, p = 0,75) traf tagsueber am besten, riss aber im Bildtor alle vier Nachtfaelle auf
(53 bis 67 % leere Flaeche): Nachts liegt das ganze Bild unter dem Pivot und wird auf null
geclampt. Blender umgeht das, weil sein Look im Log-Raum sitzt. Genommen ist deshalb
`w = x^1,12` gefolgt von `w + 0,70·w·(1−w)·(2w−1)` — Fehler 0,029, streng monoton, haelt 0 und 1.

Vor dem Umstellen einer Kurve **immer** `npm run bildtor -- --extra '&kurve=…'` laufen lassen.
`--extra` haengt Parameter an alle Faelle an und ist mit `--neu` gesperrt: Grundwerte gehoeren
zum Auslieferungsstand, nicht zu einem Probelauf.

## Wenn das Gelände sich bewegt (D162)

`rohHoehe` interpoliert seit D162 **bilinear**; bis dahin liefen die Gewichte durch
`glaetten`, und Smoothstep hat an beiden Enden Steigung null — an jeder
DEM-Rasterlinie lag eine waagerechte Terrasse, das Gefälle steckte in der
Zellmitte. Das Karo auf den Hängen kam daher, nicht von Gras, AO, Flat Shading,
Biomfarben oder Mikrorelief; alle fünf wurden einzeln abgeschaltet und einzeln
fotografiert, bevor die Ursache feststand.

**Merksatz für den nächsten Fall dieser Art:** Wenn vier Verdächtige ausscheiden,
ist der fünfte nicht der nächste Verdächtige, sondern die Frage, ob der
Gegenstand selbst die falsche Form hat. Das Karo war Geometrie, nicht Farbe.

Eine Änderung an `rohHoehe` ist **kein lokaler Eingriff**. Gemessen für den
Wechsel smoothstep → bilinear:

```
Höhe über die Region   Mittel 0,22 m · max 4,79 m
Ursprung Felsmulde     452,904 → 452,675  (−0,229)
Ursprung Stauwehr       46,796 →  46,504  (−0,291)
im Exportradius 160 m  Felsmulde max 2,90 m · Stauwehr max 1,67 m
```

Die 2,9 m im Exportradius sind der Grund, warum ein Anpassen von `h0` im
Bauwerkregister **nicht** reicht: Die Blender-Szene enthält das exportierte
Terrain, und das passt danach nicht mehr. Wer `rohHoehe` ändert, fährt das
Kettenrezept oben komplett und legt das Bildtor neu.

Messparameter für einen solchen Vergleich (nur solange die Entscheidung offen
ist, danach entfernen): ein Schalter in `lod.ts`, der zwischen den Verfahren
umstellt, plus `?mikro=` für das Mikrorelief. Laufzeit der drei Verfahren, 2 Mio
Abfragen: smoothstep 32 ns · bilinear 38 ns · Catmull-Rom mit Begrenzer 454 ns;
end-to-end Ladezeit im Browser 4,1 / 4,1 / 4,6 s.

## Die Kette einmal gefahren — D162

Anlass war die Korrektur an `rohHoehe` (Abschnitt darüber). Gefahren wurde das
Kettenrezept in `.cache/d162-neubau/`, seriell, mit Sicherung und Rückgabe von
`.cache/blender/terrain.json`.

**Was sich geändert hat:**

```
h0 Felsmulde   452,9119 → 453,1171   (+0,205)
h0 Stauwehr     46,7470 →  46,4557   (−0,291)
Szenenexport   felsmulde 21 Bauten · 41 Gruen · 1 Wasser · 1002 s
               stauwehr  12 Bauten · 50 Gruen · 0 Wasser ·  968 s
Packen         felsmulde-bauten 34,79 → 4,48 MiB · 240.688 Dreiecke
               felsmulde-gruen  43,28 → 9,67 MiB · 608.916 Dreiecke
               stauwehr-bauten  18,87 → 2,56 MiB · 146.292 Dreiecke
               stauwehr-gruen   59,02 → 12,90 MiB · 840.104 Dreiecke
```

Die Dreieckszahlen von `stauwehr-gruen` treffen D157 auf den Dreier genau, die
Dateigrössen den vorherigen Stand auf wenige KiB — das Packen ist reproduzierbar.

**Was sich nicht geändert hat, und das ist der eigentliche Befund:**

Die Stilwerte der neuen Zielbilder sind mit den alten praktisch deckungsgleich —
Felsmulde Median 0,018 → 0,018, Drittel 0,220/0,122/0,047 → 0,222/0,123/0,046;
Stauwehr 0,028 → 0,029, Drittel 0,180/0,084/0,045 → 0,174/0,091/0,052. Die
Geländekorrektur hat die **Geometrie** verschoben, nicht den **Look**.

Und das Bildtor lief gegen die **bestehenden** Grundwerte durch: 14 Fälle, 0
Blocker, 0 Warnungen, Dreieckszahlen innerhalb von 1 %. Eine Neugrundlegung war
danach kein Muss, sondern wäre Informationsverlust gewesen — ein Grundwert, den
man neu setzt, obwohl der alte hält, hat nie etwas geprüft. **`--neu` nur, wenn
das Tor etwas meldet und das Bild den neuen Zustand rechtfertigt** (G-134, D160).

## Die Kurve ist entschieden — D164

`agxlook` ist seit D164 die **Vorgabe**, ACES nur noch per `?kurve=aces`. Gemessen an der
Bogenkamera der Felsmulde (16:9, `zielbild`) gegen den Render aus D162:

```
                 Median   Drittel o/m/u        dunkel   sat
  Render          0,018   0,222/0,123/0,046    53,1 %   0,39
  ACES  (vorher)  0,090   0,280/0,192/0,111    15,1 %   0,33
  AgX+Look        0,070   0,219/0,155/0,086    20,9 %   0,37
```

Das obere Drittel **trifft** (0,219 gegen 0,222), wo ACES um ein Viertel danebenlag.

**Und das Fülllicht bleibt bei 4,0** — D159 hält. Die Zahlen sagten etwas anderes: Jede Stufe
weniger Fülllicht bringt den Median näher an den Render (u4 0,070 · u3 0,052 · u2 0,035 · u1
0,023 gegen 0,018 beim Render) und die dunklen Pixel dazu (20,9 · 27,8 · 39,1 · 48,6 % gegen
53,1 %). **Im Bild ist es falsch:** Bei u2 verliert die sonnenabgewandte Mauerfläche ihre
Steinzeichnung, bei u1 ist sie schwarz — während dieselbe Fläche im Render hell und lesbar ist.
Der Render ist also **insgesamt** dunkler und **an der Mauer** heller als das Spiel. Was fehlt,
ist folglich nicht weniger Fülllicht, sondern der fehlende Bounce am Boden.

Das ist der Fall, für den N3 geschrieben ist: Der Median liess sich durch Zudrehen des Fülllichts
auf den Render bringen, und das Ergebnis wäre eine schwarze Wand gewesen.

**Nebenbefund, noch offen:** Die Begründung für `HEMI_BODEN` (`palette.ts` `licht.hemiBoden`) ist
**ACES-spezifisch** — der Wert wurde angehoben, weil unterhalb einer linearen Strahldichte von rund
0,002/Belichtung der Zähler des ACES-RRT-Fits negativ wird und auf 0 klemmt. AgX hat diese
Schwarzgrenze nicht. Der Wert gehört unter der neuen Kurve neu hergeleitet (`npm run licht`),
bevor jemand ihn als gesetzt liest.

**Zweiter offener Posten:** Die `belichtung`-Werte aller Stimmungen sind gegen ACES gesetzt und
wurden **nicht** nachgezogen. AgX macht das Bild durchgehend dunkler (Bildtor-Mediane 0,230 →
0,176, 0,158 → 0,119, 0,148 → 0,114) und die hellen Pixel fast überall auf 0 %. Für den Vergleich
mit dem Render ist das die richtige Richtung; ob es auf einem normalen Bildschirm noch stimmt, ist
eine eigene Messreihe.

## Lightmap geprüft — und der Befund zeigt woanders hin (D164)

Die Frage war, ob eine gebackene Lightmap für die statischen Set-Pieces den Rest zum Render
schliesst. Der Bestand spricht dafür: `tools/szenenexport.py` backt ohnehin schon Farbe,
Rauheit, AO und Normalen auf eine eigene UV-Insel je Objekt, und die GLB tragen genau
`TEXCOORD_0` — eine Lightmap bräuchte keine zweite UV, nur eine Textur mehr.

**Gemessen wurde trotzdem zuerst, wie gross der Posten überhaupt ist.** Ausschnitt: die
sonnenabgewandte Mauerfläche links der Bogenkamera, lineare Leuchtdichte, Spiel gegen den Render
aus D162 (um die gemessenen 4 px Versatz bereinigt):

```
             Median   Mittel     p90     p99   Anteil > 0,15
  AgX u4     0,0278   0,0457  0,0922  0,3530      5,0 %
  AgX u2     0,0096   0,0269  0,0499  0,3232      4,4 %
  AgX u1     0,0034   0,0200  0,0371  0,3075      4,1 %
  Render     0,0069   0,0084  0,0177  0,0252      0,0 %
```

**Das p99 ist der Befund.** Der Render kommt auf der ganzen Fläche nicht über 0,0252; das Spiel
steht bei 0,35 — **vierzehnfach** — und bleibt dort, egal wie weit das Fülllicht fällt (0,353 bei
u4, 0,308 bei u1). Fünf Prozent der Mauerpixel sind im Spiel heller als 0,15, im Render **null**.

Daraus folgt dreierlei:

1. **Das Fülllicht ist an dieser Fläche nicht der Hebel.** Es drückt den Median von 0,0278 auf
   0,0034 — also auf ein Achtel des Renderwerts — und rührt die hellen Pixel nicht an. Die
   Entscheidung aus D164, es bei 4,0 zu lassen, steht damit fester, als sie begründet war.
2. **Eine Lightmap ist es auch nicht.** Indirektes Licht macht Flächen heller und weicher; hier
   ist das Spiel zu hell und zu **hart**. Eine Lightmap addiert zu einem Problem, das ein Zuviel ist.
3. **Der Rest ist ein Saum aus hellen Kanten**, den es im Render nicht gibt und der nicht am
   Fülllicht hängt — also Sonne oder Glanz auf einer Fläche, die von der Sonne abgewandt ist.

**Verdacht, noch nicht bewiesen:** die gebackene **Tangentenraum-Normalmap**. Im Render ist die
Steinkante echte Geometrie und wirft Schatten; gebacken wird sie zu einer Normalen, und bei
streifendem Licht hebt eine Normalmap Facetten an, die die Geometrie verdeckt hätte. Das Muster —
weisse Ränder auf jedem Stein, während der Steinkörper korrekt dunkel ist — passt dazu.
**Nächste Messung:** dieselbe Fläche einmal ohne `normalTexture` und einmal mit halber Stärke;
bleibt das p99 bei 0,35, ist es der Glanz, fällt es auf 0,03, ist es die Normalmap.

**Also: keine Lightmap bauen, bevor das geklärt ist.** Sie kostet je Bauwerk eine Textur mehr
(heute 56 Texturen auf 21 Materialien, rund +37 %), einen längeren Bake, und sie bindet das Licht
an eine Tageszeit — das Spiel hat einen Tageslauf mit vier Schlüsselstimmungen. Für einen Posten,
der nach dieser Messung gar nicht der Posten ist, ist das der falsche Preis.

## Der Verdacht war falsch — es war der Saum, und ein Fehler verstärkte ihn (D166)

Die Messung, die D164 als nächste benannt hatte, ist gefahren: dieselbe Mauerfläche der
Felsmulde (Ausschnitt 150/250–330/430, lineare Leuchtdichte, 4 px Versatz bereinigt), einmal
ohne Normalmap (`?normalmap=0`), einmal mit halber Stärke, einmal ohne Saum (`?saum=0`).

```
                     Median     p99   Anteil > 0,15
  vorher             0,0273   0,276       3,8 %
  Normalmap 0        0,0272   0,278       3,8 %
  Saum 0             0,0225   0,097       0,0 %
  neu (Fix, s. u.)   0,0213   0,097       0,0 %
  Render             0,0069   0,0252      0,0 %
```

**Die Normalmap ist es nicht** — ohne sie ändert sich das p99 um 0,002. **Der Saum ist es**:
das Randlicht aus `windmaterial.ts`, das an Laub die Silhouette gegen den Himmel absetzt und an
Stein nichts zu suchen hat. D164 hatte hier falsch vermutet; die Vermutung steht oben
unverändert, damit der Weg nachvollziehbar bleibt.

**Warum der Saum an Stein überhaupt so stark war:** `Bauwerkteil` baute seine Materialien mit
einem Faktor je Art (Stein/Holz schwach, Laub voll) — und ein `useEffect` rief danach
`setzeRand(farbe, rand.staerke)` auf allen Materialien, **ohne** den Faktor. `setzeRand` setzt
absolut, also überschrieb der Effekt die Bauweise im ersten Bild. Jede Mauer bekam den vollen
Laubsaum. Behoben: die Materialien tragen ihren Anteil (Stein/Holz 0, Laub 0,15), Effekt und
Aufbau benutzen denselben. Die übrigen `setzeRand`-Aufrufer sind geprüft und konsistent.

**Nebenwirkung, angesehen:** Das Laub an Bauwerken fällt damit von effektiv 1,0 auf 0,15. Am
Stauwehr wird die Laube dichter und weniger milchig (Median 0,066 → 0,056, oberes Drittel
0,174 → 0,161); Vorher/Nachher `d166_sw_vorher`/`d166_sw_neu`. Das ist die Richtung, in die das
Bild ohnehin sollte.

**Was bleibt:** Die Mauer ist im Median noch dreimal so hell wie im Render (0,0213 gegen
0,0069). Das Fülllicht war an dieser Fläche nie der Hebel (D164), der Saum ist jetzt weg. Eine
Lightmap bleibt der falsche Preis, solange nicht gemessen ist, woher das restliche Grundlicht
kommt — Kandidaten sind Umgebungsstärke und `HEMI_BODEN`.

## HEMI_BODEN neu hergeleitet (D166)

`#3a463c` war in G-7/D114 gegen die Schwarzgrenze von **ACES** gesetzt (~0,0035). AgX schneidet
erst bei ~0,00018 ab — die Begründung fiel mit D164 weg. Gemessen mit `?hemiboden=`:

```
                    Wand-Median Tag   Fenster exakt schwarz   Dorf exakt schwarz
  #3a463c (heute)        0,0213              2,7 %                 0,47 %
  #242c26                0,0155              4,8 %                 0,53 %
  #121a16 (alt)          0,0179*             6,7 %                 0,57 %
  Render                 0,0069                —                     —
  * vor dem Saum-Fix gemessen, nur als Richtung
```

**Entscheidung: bleibt `#3a463c`, mit neuer Begründung.** Der Tag würde mit `#242c26` knapp ein
Drittel der Lücke zum Render schliessen; die Nacht verlöre dafür fast doppelt so viele Pixel an
reines Schwarz. Das Tor „Fenster" ist genau die Szene, in der ein erleuchtetes Fenster gegen
eine lesbare, nicht schwarze Wand stehen soll. Soll der Tag dunkler werden, dann **je
Stimmung** — die Hemisphäre ist heute die einzige Lichtgrösse, die nicht mit der Stimmung
wandert.

## Hemisphärenboden je Stimmung (D167)

D166 hat `#3a463c` global behalten, weil die Nacht den hellen Boden braucht. Jetzt trägt jede
Stimmung ihren eigenen (`Stimmung.hemiBoden`, im Tageslauf gemischt wie jede Farbe). Gemessen an
der Bogenkamera der Felsmulde (`zielbild`, lineare Leuchtdichte, 4 px Versatz bereinigt):

```
                 Wand-Median   Wand-p99   Hof-Median   Bild-Median   dunkel
  #3a463c          0,0213       0,097       0,0732       0,057       27,2 %
  #242c26          0,0155       0,090       0,0728       0,048       32,1 %
  #1a201c          0,0139       0,088       0,0728       0,046       33,6 %
  #121a16          0,0133       0,087       0,0728       0,045       34,3 %
  Render           0,0071       0,024       0,0185       0,022         —
```

**`#242c26` holt fast alles, was der Hebel hergibt.** Dunkler bringt an der Wand noch 0,002.
**Der Hof rührt sich nicht** — eine waagerechte Fläche schaut nach oben und sieht den Boden der
Hemisphäre nicht. Die viermal zu helle Hoffläche hängt also an Himmel und Sonne, nicht hier.

Global angewandt (`npm run bildtor -- --extra '&hemiboden=242c26'`) wird **Felsmulde nachts zum
Blocker** (leer 4,8 → 8,3 %), Fenster 3,6 → 5,7 %. Die Tagesfälle bewegen sich kaum (Felsmulde
`nebelmorgen` dunkel 6,2 → 8,0 %, Median 0,071 → 0,064; Felsflanke 0,142 → 0,140).

**Entscheidung:** `nebelmorgen`, `goldnebel` und `zielbild` bekommen `#242c26`
(`PALETTE.licht.hemiBodenTag`); `nacht`, `daemmerung` und `abendrot` behalten `#3a463c` — in
Dämmerung und Abendrot trägt das Umgebungslicht das Bild (D118), und die Nacht braucht den Boden.
Zwischen Dämmerung und Nebelmorgen läuft die Farbe mit der Uhr.

## Das Licht des Renders im Tageslauf (D168)

`zielbild` lag seit D154 **ausserhalb** des Tageslaufs — nur per `?stimmung=zielbild` erreichbar,
im Spiel nie zu sehen. Jetzt ist es der Schlüssel `tag` bei 0,39, zwischen Dämmerung (0,26) und
Nebelmorgen (0,52). `STIMMUNG.tag` **ist** `STIMMUNG.zielbild` (dasselbe Objekt), damit
Messadresse und Tageslauf nie auseinanderlaufen. Die Sonne wandert dabei von Südwest-hoch über
Nordost-tief (13°) nach Ost — Vormittag, deshalb vor dem Nebelmorgen.

Zwei neue Bildtor-Fälle an den bestehenden Adressen:

```
  Felsmulde  tag   leer 0,0 %   dunkel 4,5 %   Median 0,103
  Stauwehr   tag   leer 0,0 %   dunkel 13,6 %  Median 0,065
```

Grundwert **von Hand** gesetzt, nachdem die Bilder angesehen waren (`.cache/bilder/d168_tor_*_tag.png`:
Szene geladen, Gebäude und Kanten da) — nicht per `--neu`, weil das die übrigen 14 Grundwerte
mitgeschrieben hätte, ohne dass sie sich geändert haben (G-134).

## Tag gegen Render — und warum der Schlagschatten nicht der Hebel ist (D169)

Seit D168 liegt das Licht des Renders im Tageslauf (`tag`, 0,39). Gemessen an beiden
Kamerastandpunkten, einmal über den Tageslauf, einmal über `?stimmung=zielbild`:

```
                     Median  dunkel  hell   Drittel oben/mitte/unten  sat oben/unten  Licht     Schatten
  Felsmulde  tag      0,048   32,1 %  31 %   0,220 / 0,141 / 0,064     0,34 / 0,50     #bda693   #120d08
  Felsmulde  zielbild 0,048   32,1 %  31 %   (identisch)
  Felsmulde  Render   0,015   58,0 %  29 %   0,225 / 0,123 / 0,044     0,42 / 0,74     #c0b5a8   #060300
  Stauwehr   tag      0,053   15,8 %   6 %   0,157 / 0,078 / 0,048     0,45 / 0,56     #b4a08d   #291d0f
  Stauwehr   Render   0,025   43,6 %  12 %   0,175 / 0,090 / 0,050     0,58 / 0,63     #d1c5b7   #0a0700
```

`tag` und `zielbild` sind bis auf die letzte Stelle gleich — der Schlüssel liegt exakt. Oben stimmt
das Bild (Drittel, Lichtfarbe an der Felsmulde). **Die Lücke ist der Schatten:** dreimal so viel
Dunkles im Render, und die Schattenfarbe dort ist fast schwarz.

Naheliegend war der Schlagschatten, denn `zielbild` erbt von `goldnebel` `schatten: 0,55`:

```
                     dunkel   unteres Drittel
  Felsmulde  0,55    32,1 %   0,064
             0,85    33,3 %   0,062
             1,0     34,2 %   0,061
  Stauwehr   0,55    15,8 %   0,048
             1,0     19,9 %   0,043      (Render 0,050)
```

Volle Schatten bringen zwei bis vier Punkte, nicht zwanzig. Die Schatten **sind** da; was sie
aufhellt, ist das Fülllicht (Umgebung 4,0, D159) — dasselbe, das die sonnenabgewandte Mauer vor
dem Schwarz bewahrt. Der nächste Hebel ist also Verdeckung **im** Fülllicht (Himmelsanteil je
Fläche), nicht die Sonne. Nichts geändert.

## Himmelsanteil im Fülllicht (D170)

D169 hatte gezeigt, dass der Schlagschatten nicht der Hebel ist. Die Gegenprobe ohne Fülllicht
(`?umgebung=0`, Stimmung `tag`, Bogenkamera):

```
                     Median  dunkel  Drittel oben/mitte/unten
  Felsmulde  Spiel    0,048   32,1 %  0,220 / 0,141 / 0,064
  Felsmulde  ohne     0,003   58,0 %  0,208 / 0,124 / 0,043
  Felsmulde  Render   0,015   58,0 %  0,225 / 0,123 / 0,044
  Stauwehr   ohne     0,022   47,9 %  0,139 / 0,049 / 0,019
  Stauwehr   Render   0,025   43,6 %  0,175 / 0,090 / 0,050
```

Ohne Fülllicht liegt die Felsmulde in Dunkelanteil und Dritteln fast auf dem Render — die Schatten
sind also da. Nur: Das Fülllicht war überall gleich stark, im Hof zwischen drei Mauern wie auf der
freien Krone. Cycles unterscheidet das über die Sichtbarkeit des Himmels.

`tools/himmel.ts` rechnet diese Sichtbarkeit je Ecke vorab (Strahlen gegen alle Set-Piece-Dreiecke,
Laub verdeckt halb) und legt sie als `_HIMMEL` in die Datei. `windmaterial.ts` dämpft damit nur
`indirectDiffuse` — das ist bei uns allein die Hemisphäre. Die Sonne bleibt unberührt.

```
  ?himmel=     Mauer (Median, linear)   Felsmulde dunkel   Stauwehr dunkel
  0 (vorher)        0,0155                  32,1 %             15,8 %
  0,5               0,0091                  38,4 %             18,4 %
  0,7               0,0069                  40,9 %             19,6 %
  1                 0,0042                  44,5 %             21,1 %
  Render            0,0071                  58,0 %             43,6 %
```

**Je Stimmung** (`Stimmung.himmelAnteil`): Tag, Nebelmorgen, Goldnebel 0,7 · Dämmerung, Abendrot 0,35 ·
**Nacht 0**. Mit 0,7 auch nachts wurde die Felsmulde zum Bildtor-Blocker (leer 8,1 %, Grenze 6,5) —
nachts ist das Fülllicht das einzige Licht; dieselbe Lage wie beim Hemisphärenboden (D167).

**0,7 ist die Vorgabe am Tag.** Voll wäre die Mauer dunkler als im Render, weil Cycles einen Teil des
fehlenden Himmelslichts über Bounces vom Boden zurückholt. Die Wahl trifft **eine** Fläche an
**einer** Kamera — sie ist gemessen, nicht allgemein bewiesen.

**Offen:** Das Gelände hat keinen Himmelsanteil. Am Stauwehr ist der dunkle Waldboden des Renders
Gelände, deshalb bewegt es sich dort kaum (16 → 20 %). Der nächste Schritt ist ein Himmelsraster
über dem Gelände in den Set-Piece-Zonen (Strahlen gegen Kronen und Mauern, 0,5 m Raster), das
der Bodenshader über die Weltlage liest.

## Himmelsanteil im Gelände (D171)

`tools/himmelboden.ts` legt um jedes Set-Piece ein Raster von 0,5 m (höchstens 200 × 200 m,
156 KB) und rechnet je Zelle 16 Strahlen vom Gelände nach oben gegen Mauern und Kronen (Laub halb).
Der Bodenshader liest es über die Weltlage und dämpft damit das Fülllicht wie `_HIMMEL` an den
Set-Pieces (gleiche Stärke `uHimmel`); zum Rahmenrand hin läuft es auf 1 aus.

```
                           Median  dunkel  Drittel oben/mitte/unten
  Stauwehr  D170 (0,7)      —      19,6 %   —
  Stauwehr  D171 (0,7)     0,049   21,0 %  0,154 / 0,074 / 0,045
  Stauwehr  D171 (1,0)     0,047   23,1 %  0,152 / 0,072 / 0,044
  Stauwehr  Render         0,025   43,6 %  0,175 / 0,090 / 0,050
  Felsmulde D171 (0,7)     0,033   41,4 %  0,217 / 0,134 / 0,056
```

**Befund:** Das Raster wirkt (+1,4 Punkte dunkel bei 0,7, +2 Punkte gegenüber D170 bei 1,0), ist
aber **nicht** der Hebel am Stauwehr. Das untere Drittel liegt schon auf dem Render (0,045 gegen
0,050); die Lücke ist die **Verteilung** — der Render hat tiefere Schatten *und* hellere Flecken
(mittleres Drittel 0,074 gegen 0,090). Im Mittel über den Blick ist der Waldboden offen (0,78):
105 Kronen auf 200 m decken wenig. Der nächste Hebel ist das Sonnenlicht durch die Kronen
(Schattenkarte/Sprenkel), nicht das Fülllicht.

## Sonne gegen Fülllicht (D172)

Drei Hebel am Stauwehr gegen den Render (dunkel 43,6 %, Drittel 0,175/0,090/0,050), Bogenkamera, `tag`:

```
                                          dunkel   Drittel oben/mitte/unten   Median
  D171 (Sonne 1,6, Fülllicht 4,0, 0,6)     21,0 %  0,154 / 0,074 / 0,045      0,049
  Schattenkarte 4096 über ±120 m           21,2 %  0,154 / 0,074 / 0,045      0,049   kein Hebel
  + Schlagschatten 1,0                     27,4 %  0,152 / 0,070 / 0,039      0,044   dunkler, nicht kontrastreicher
  Fülllicht 2,5 + Schatten 1,0             38,6 %  0,146 / 0,060 / 0,029      0,032   alles dunkler
  Sonne 3,2 + Fülllicht 2,5 + Schatten 1   29,2 %  0,176 / 0,093 / 0,052      0,059   Drittel treffen den Render
  Sonne 4,8 + Fülllicht 2,0 + Schatten 1   27,6 %  0,202 / 0,119 / 0,071      0,081   zu hell
  Felsmulde mit 3,2 / 2,5 / 1,0            51,6 %  0,216 / 0,133 / 0,054      0,017   (Render 58 %, 0,225/0,123/0,044, 0,015)
```

**Befund:** Bei 13° Sonnenhöhe trifft die Sonne flachen Boden mit sin 13° = 0,22. Mit Stärke 1,6 lag
der beschienene Waldboden kaum über dem Schatten, die Stammschatten des Renders fehlten im Bild ganz
(Gegenüberstellung angesehen, nicht nur gemessen). Nicht die Schatten waren zu schwach, sondern das
Licht dazwischen. `tag`/`zielbild` jetzt Sonne 3,2, Fülllicht 2,5, Schlagschatten 1,0; das Fülllicht
bleibt über den 2,0, an denen D159 die sonnenabgewandte Mauer schwarz sah — seit D170 dämpft der
Himmelsanteil es dort, wo Mauern und Kronen den Himmel verdecken. Bildtor 16 Fälle, 0 Blocker:
Stauwehr `tag` dunkel 43,2 % (Render 43,6), Felsmulde `tag` 40,3 %.

Neue Messparameter: `?sonne=` (Sonnenstärke), `?schattenkarte=Auflösung,halbe Kante`.

## Prüfung und Rückweg

- **Input:** benannte Szene, Kamera, Parameter und unveränderte Referenz.
- **Output:** neues Bild plus Messwerte; bei Code-/Asset-Änderungen grünes
  `make check` und erfolgreicher Build. Die Ergebnisse im Ledger belegen.
- **Fehlerfall:** fehlende Datei, falsche Metadaten, Browserfehler oder halber
  Ladezustand → Lauf nicht als Vergleich werten, Ursache beheben.
- **Rollback:** neue Zwischenprodukte separat belassen; ausschließlich die eigenen
  Code-/Asset-Änderungen rückgängig machen, Referenzen und fremde Änderungen erhalten.


## Kampf D173: Parade und neue Tiere

Kampfbot 60 Kämpfe je Zeile, Profil `parierend` (Block 0,09 s vor dem Aktiven, σ 0,05 s):

| Gegner | Klinge aufmerksam | Klinge parierend | Axt aufmerksam | Axt parierend |
|---|---|---|---|---|
| Wolf | 100 % / 16,1 s | 100 % / 3,5 s | 100 % / 12,5 s | 100 % / 17,8 s |
| Rudel (3 Wölfe) | 97 % | 42 % | 95 % | 0 % |
| Fuchs | 100 % / 12,2 s | 100 % / 3,2 s | 100 % / 10,4 s | 100 % / 11,2 s |
| Gams | 100 % / 40,0 s | 100 % / 5,5 s | 97 % / 54,1 s | 100 % / 20,7 s |

Nebelmorgen nach D173 (Bildtor): Felsflanke Median 0,146 (vorher 0,140), Grashang 0,102 (0,099), Felsmulde 0,059 mit 22,2 % dunkel (18,0 %).

## Scan-Hof D298

`?scanhof=1` aktiviert die zusammenhängende Scanprobe am Wohnhaus nahe1433/434 und schliesst `echt` sowie D297-Hausfront ein. Der direkte Gegenlauf verwendet deshalb `echt=1&hausfront=1&scanhof=0`. Tag/Stimmung, Sonne, Kamera und Bildgrösse bleiben gleich; Windphase und umhergehende Figuren sind nicht eingefroren. Neue Texturen werden nur im Probepfad als Materialien gebunden, gehören wie andere verwendete Materialbilder zum Offline-Precache. Verworfener Erdboden und redundante neue Prop-Normalen sind ausgenommen.

Neue, noch nicht vorhandene Assets bauen:

```bash
node tools/hofscans.mjs
node tools/hofscans.mjs props
node tools/hofscans.mjs kies
```

Die Ausgaben sind append-only: vorhandene Dateien führen zum Abbruch. Quellen, Autoren, Lizenzprüfung und SHA-256 sind in `public/material/hof-scans.json` beziehungsweise `hof-props.json` beziehungsweise `hof-kies.json` festgehalten.

Feste Vergleichskamera: `absetzen=1441,418,0`, `kamera=1440,36.8,421,1433,37.8,434`, `fov=60`, `stimmung=zielbild`. Gleiches Prüflicht auf beiden Seiten: `umgebung=6&sonne=0.8&umlichtstaerke=1.2&schatten=0.4`. Die zusätzliche Strassenansicht behält die ursprünglichen Lichtwerte; beide Varianten je Ansicht identisch. Kosten mit `tools/mess/vergleich.mjs` in isolierten Läufen (12s, 960×540), Reihenfolge Vorgabe/Probe/Probe/Vorgabe; keine Bildaufnahmen während des Zeitfensters. Für Bewegung `tools/mess/lodlauf.mjs` ohne feste `kamera` verwenden, damit die Kamera tatsächlich mitläuft. Zahlen und Grenzen im Ledger D298.

`node tools/mess/hofladen.mjs <neuer-name> <0|1>` misst einen neuen Browserkontext ohne Service Worker: unmittelbare HTTP-Dateibytes, neue Hofkarten, Beobachtungsdauer bis Lade-HUD plus15sNachladefenster und Netzruhe. Das trennt den unmittelbar benötigten Datenumfang vom grösseren Offline-Precache. Lokaler HTTP-Server, keine Aussage über Internetbandbreite oder M1/Safari-Abnahme.

Die direkte Hof-Bewegung verwendet `absetzen=1444,419,150`: Blick0° bedeutet −Z und führt vom Hof weg. Galerie/Spiel-Link starten deshalb nach150°. Endstandberichte: `.cache/mess/d298-ende-{1,2,3,4}`, Ladeberichte `.cache/mess/d298-hofdaten-{0,1}`, Laufvideo `.cache/mess/d298-hof-bewegung`. Aus diesen Dateien baut `node tools/mess/hofgalerie.mjs <neuer-ordnername>` eine eigenständige HTML-Galerie mit eingebettetem Video und eine PNG-Tafel; bestehende Ordner werden nicht überschrieben.

## Hofvegetation D299

`scanhof=1&hofgruen=0` ist der D298-Gegenlauf, `hofgruen=1` die lokale Vegetationsprobe. Dieselben Hof-/Strassenkameras wie D298 verwenden. Die neue Probe trennt Bauminstanzen vor dem Chunking; ein einfaches Filtern im EZ-Renderer würde Aussengruppen mitverbergen und ist ausdrücklich ausgeschlossen. `ezbaum=1` bleibt der globale Gegenversuch.

```bash
node tools/mess/hofgruen.mjs neuer_hof_audit 1
node tools/mess/hofladen.mjs neuer_hof_datenlauf 1 hofgruen
```

Der Audit prüft nicht nur sichtbare EZ-Meshes, sondern lokale Originale, unveränderte Aussengruppen, fertige Deckungs-Mips und gemeinsame Farb-/Tiefenkarten. Kosten separat in der Folge0/1/1/0 mit `vergleich.mjs`, keine Video-/Szenensonden währenddessen. Blattkarten/Geometrien gehören zu vorhandenen Quellen; neue Strauchformen werden deterministisch erzeugt. Für Bewegung `1444,419,150`,12s mit Schwenk und `ezdiagnose=1` verwenden. Eine bestandene Verwaltungssonde belegt keine flimmerfreien Kartenränder.

Schnelle Mehrfachwechsel im lokalen Modus lassen sich mit dem optionalen URL-Parameter reproduzieren:

```bash
node tools/mess/ezdreifach.mjs neuer_hof_dreifach 'absetzen=1444,419,150&ezbaum=0&hofgruen=1'
node tools/mess/hofgalerie.mjs neuer_hofvergleich tools/mess/hofgruen-vergleich.json
```

Die Galerie-Konfiguration verweist auf die abgeschlossenen D299-Berichte/Bilder. Für neue Reihen die Konfiguration auf neue Dateinamen umstellen. Das eingebettete Video beginnt automatisch beim letzten12,7s-Ausschnitt der Aufzeichnung; Ladephase und historische Originalvideos bleiben erhalten.

## Blattkanten D300

Historischer D300-Vergleich: Seit D301 zusätzlich `blattverlauf=0` setzen, um diesen Stand wiederherzustellen.

`hofgruen=1&blattruhe=0` ist der D299-Gegenlauf; `hofgruen=1` nutzt zentrierte Alpha-to-Coverage-Kanten bei aktivem MSAA und vollständige Mips der EZ-Einzelkarten. `msaa=0` nimmt nur die Sample-Deckung heraus; `mips=0` behält die bisherige Sechsstufenkette. Strauchatlas, TAA, Geometrien, Wind und LOD-Abstände bleiben unverändert. Schattenkarten sind nicht multisampelt: `onBeforeShadow` bewahrt die Quellschwelle auch nach der three.js-Vorbereitung (Nadeln0,3 statt pauschal0,5).

```bash
node tools/mess/blattlauf.mjs neuer_blatt_vor 0 taa
node tools/mess/blattlauf.mjs neuer_blatt_nach 1 taa
node tools/mess/hofgruen.mjs neuer_blatt_audit 1
node tools/mess/hofgruen.mjs neuer_blatt_ohne_msaa 1 'msaa=0'
node tools/mess/blattlauf.mjs neue_kronenfahrt_vor 0 fahrt
node tools/mess/blattlauf.mjs neue_kronenfahrt_nach 1 fahrt
node tools/mess/blattgalerie.mjs neuer_blattvergleich .cache/mess/neuer_blatt_vor .cache/mess/neuer_blatt_nach .cache/mess/lauf_vor .cache/mess/lauf_nach .cache/mess/neue_kronenfahrt_vor .cache/mess/neue_kronenfahrt_nach
```

Die isolierte Blattprobe hält Kamera und Winduniformen fest und zeichnet nach48Aufwärmbildern24einzelne TAA-Bilder. Sie misst den mittleren absoluten Abstand vom zeitlichen Pixelmittel in einem vorher festgelegten Kronenfeld (x20/y25/550×240, Bild960×540, RGB0–255). Kein FPS-Lauf und kein Beweis für ruhigen Wind oder alle Entfernungen. Der Standardmodus `subpixel` verschiebt stattdessen ohne TAA die Projektion0…1…0Pixel; sein bilinearer Restfehler ist eine andere Diagnose und nicht mit der TAA-Schwankung vergleichbar. Das Messwerkzeug setzt die Windzeit hinter alte Blendbeginne, damit keine abgeschlossene LOD-Blende zurückgespult wird; die Zeitsteuerung gilt nur im Messbrowser.

Bewegung wieder mit `lodlauf.mjs`, Start1444,419,150,12s, denselben Lichtwerten und `schwenk-dialog` auf beiden Seiten; nur `blattruhe=0|1` variieren. Wind und Figuren laufen dabei unabhängig. Bildzeiten separat mit `vergleich.mjs`, vier isolierte Läufe0/1/1/0. Die Videos/Szenensonden belasten den Renderer und taugen nicht als Kostenvergleich. Neue Ergebnisordner erhalten; keine D299-Baseline ersetzen.

Der ergänzende Modus `fahrt` hält die Kronen im Blick:96Einzelbilder mit aktiver TAA, Kamera entlang4mStrasse plus1,2mSeitwärtsbogen und gleiche Windphase je Bildnummer (4sSpielzeit mit24Schritten/s). Das ist eine geskriptete Rendererfahrt; der unabhängige Spiellauf prüft zusätzlich Bewegung und LOD-Verwaltung. Die Galerie zeigt diese Fahrt bei halber Geschwindigkeit sowie eine zweifache Detail-Zeitlupe und den normalen Hoflauf. Detail-/Kronenvideos mit verlustfreier VP9-Quantisierung und voller Farbauflösung, damit die Kompression feine Pixelwechsel nicht verschluckt; RGB→YUV-Farbraumwandlung bleibt. Bestehende Ordner werden verweigert. Werkzeugvoraussetzungen: Playwright wie die übrigen Messläufe sowie `ffmpeg`/`ffprobe` zum Zusammenstellen.


## Blattverlauf D301

Gegenprobe `hofgruen=1&blattruhe=1&blattverlauf=0` ist D300, die neue Probe nimmt `blattverlauf=1`. Ohne Hofprobe greift die Änderung nicht; `blattruhe=0` erhält auch weiterhin den D299-Rückfall. Kameras, Licht, Wind, Texturen, Geometrien und LOD-Abstände bleiben identisch.

Die Verdeckung nutzt vier Tiefennachbarn statt Bildschirm-Ableitungen über Blatt-/Himmelsprünge. Nicht verlässlich rekonstruierbare Flächen erhalten dort keine zusätzliche Bildschirm-Verdeckung; gebackene AO und Sonnenschatten bleiben bestehen. Die Degenerationsprüfung skaliert mit dem Flächenmaß, damit kleine nahe Flächen bei hoher Auflösung erhalten bleiben. Das direkte Phong-Glanzglied entfällt bei den EZ-Blattkarten: schwarze Glanzfarbe allein entfernt den Fresnel-Glanz im Streiflicht nicht.

Die TAA integriert das aktuelle Farbsample an Tiefenkanten mit einem 3×3-Binomialkern (Mitte4/Achsen2/Ecken1, Summe16) in derselben Karis-Stauchung wie die bestehende History. Das verwendet die vorhandenen neun Farbabfragen, zusätzlich die neun Tiefenwerte des Umfelds. Die Maske nimmt das Maximum sechs relativer zweiter Tiefendifferenzen im 3×3-Feld; lineare Tiefenneigungen ergeben0. Das ist eine Tiefenkantenkennung, keine sichere Laubsegmentierung: auch Silhouetten anderer Objekte können lokal geglättet werden. Die ursprünglichen Farbgrenzen, Reprojektion und History-Mischung bleiben erhalten. In der Bildprüfung deshalb Zweige, Dach-/Fensterkanten, Halos und lokale Unschärfe gegen D300 prüfen.

```bash
node tools/mess/aonormale.mjs
node tools/mess/blattglanz.mjs
node tools/mess/taamaske.mjs
node tools/mess/blattlauf.mjs neuer_d300 1 taa 'blattverlauf=0'
node tools/mess/blattlauf.mjs neuer_d301 1 taa 'blattverlauf=1'
node tools/mess/blattlauf.mjs neue_fahrt_d300 1 fahrt 'blattverlauf=0'
node tools/mess/blattlauf.mjs neue_fahrt_d301 1 fahrt 'blattverlauf=1'
```

Die GPU-Regressionen führen den tatsächlich exportierten GLSL-Helfer beziehungsweise den transpilierten Material-Hook mit dem echten three.js-Renderer aus; kein Vergleich mit Quelltextmustern. Für die ruhende TAA-Probe zeichnet `blattlauf.mjs` seit D301 nach96Aufwärmbildern48Bilder, also drei vollständige16er-AO-Zyklen. Direkte Prozentvergleiche nur innerhalb derselben neuen Reihe; alte24-Bilder-Berichte aus D300 bleiben historische Belege. `extra`/`parameter` speichern die tatsächlich angefragten Schalter. `messglanz=0` ist eine lokale Diagnose des Messwerkzeugs, kein Spielschalter.

Die geskriptete96-Bilder-Kronenfahrt und der normale12s-Hoflauf bleiben getrennte Belege. Galerie mit vier oder optional sechs Eingabeordnern wie D300, zusätzlich `--staende=D300,D301`; sie übernimmt24oder48Bilder aus den Berichten und prüft gleiche Anzahlen. Bestehende Ausgaben werden verweigert. Bildzeiten weiterhin separat ohne Video/Sonden und ohne parallel laufende Renderer messen.


## Restflimmern D301

Seit D302 für historische D301-/D300-/D299-Gegenläufe zusätzlich `strauchweit=0` setzen.

`hofgruen=1&blattruhe=1&blattverlauf=0` stellt D300 wieder her. `blattverlauf=1` nutzt die D301-Probe: AO-Flächen aus verträglichen Tiefennachbarn, vollständige Herausnahme unzuverlässiger Bildschirm-AO an Feinstruktur, matte EZ-Blätter einschließlich Fresnel-Anteil und ein tiefenkantengeführter TAA-Vorfilter. `blattruhe=0` bleibt D299; ohne Hofprobe gilt der bisherige Spielpfad.

Der Vorfilter integriert die vorhandenen neun Farbproben mit Gewichten4/2/1 in der Karis-Stauchung. Die Kantenmaske verwendet sechs relative zweite Tiefendifferenzen im3×3Umfeld statt einer sprunghaften Mittelpunktklassifizierung. Das ist keine sichere Laubsegmentierung: Auch Silhouetten anderer Objekte können reagieren. Geschichte, Reprojektion, TAA-Mischgewicht, Licht, Wind, LOD-Abstände und Texturen bleiben unverändert. Die räumliche Integration beruhigt Kanten auf Kosten sichtbar weicherer Feinstruktur; deshalb nicht nur den Schwankungswert beurteilen, sondern Blätter, Zweige, Gras, Materialdetails und mögliche Farbsäume in Bewegung vergleichen.

```bash
node tools/mess/aonormale.mjs
node tools/mess/taamaske.mjs
node tools/mess/blattglanz.mjs
node tools/mess/blattlauf.mjs neue_d301_vor 1 taa 'blattverlauf=0'
node tools/mess/blattlauf.mjs neue_d301_nach 1 taa 'blattverlauf=1'
node tools/mess/blattlauf.mjs neue_d301_fahrt_vor 1 fahrt 'blattverlauf=0'
node tools/mess/blattlauf.mjs neue_d301_fahrt_nach 1 fahrt 'blattverlauf=1'
node tools/mess/blattgalerie.mjs neuer_d301_vergleich .cache/mess/neue_d301_vor .cache/mess/neue_d301_nach .cache/mess/lauf_d300 .cache/mess/lauf_d301 .cache/mess/neue_d301_fahrt_vor .cache/mess/neue_d301_fahrt_nach --staende=D300,D301
```

Die GPU-Proben führen echte Produktionsfunktionen aus: AO auf Float-Tiefentexturen (auch kleine nahe Flächen), Kantenmaske auf Tiefenfeldern und der originale Three-Phong-Hook bei schwarzer Diffus-/Glanzfarbe unter Streiflicht. Phong zeigt dort trotz schwarzer Glanzfarbe ein helles Fresnel-Signal; der matte Shader muss schwarz bleiben. Keine Code-Textvergleiche als Ersatz für Zeichentests.

D301 verlängert die statische Blattprobe auf48Bilder nach96Aufwärmbildern: drei vollständige16erAO-Musterzyklen statt der älteren24Bilder. Vergleiche nur neue Reihen mit gleicher Bildanzahl; alte D300-Werte nicht direkt dagegen rechnen. Das Spiel-Bundle wird in den neueren Berichten unter `programme` mitgeführt. Diagnosen `ao=0`, `schatten=0` und der rein im Messbrowser wirkende Zusatz `messglanz=0` bleiben Untersuchungen, keine veröffentlichte Qualitätsstufe.


## Strauch-Fernwechsel D302

`hofgruen=1&strauchweit=0` ist D301, `strauchweit=1` behält die lokalen Hof-Strauchformen auch fern. Der Strauch hat bereits760Dreiecke; statt einer neuen Reduktionsform wird die vorhandene Geometrie und das Material aus dem Cache über beide Verwaltungen geteilt. Varianten und Schattenempfang werden im Fernbündel getrennt, Transformationen und Farben bleiben aus denselben Instanzen. Keine neue Textur oder globale Busch-Übernahme: die Auswahl bleibt der D299-Schnitt von Chunk-Hüllkreis und100mHofkreis, kein exakter100mInstanzschnitt.

```bash
node tools/mess/strauchlauf.mjs neue_strauch_vor 0
node tools/mess/strauchlauf.mjs neue_strauch_nach 1
node tools/mess/strauchlauf.mjs neue_strauch_detail_vor 0 freigestellt
node tools/mess/strauchlauf.mjs neue_strauch_detail_nach 1 freigestellt
node tools/mess/strauchgalerie.mjs neuer_strauchvergleich .cache/mess/neue_strauch_detail_vor .cache/mess/neue_strauch_detail_nach .cache/mess/normalspiel
```

Die Probe verfolgt denselben vorhandenen Strauch1437,6501/424,8656 in120Einzelbildern mit gleicher Windphase: erhöhte10Grad-Telekamera, XZ-Abstand235→100→235m, Höhe99m, Blickziel35,5m. Das XZ-Verwaltungslimit und der tatsächliche Abstand zum Strauch sind wegen der70mChunks und des60mFernankers verschieden. Deshalb echte Verwaltungsstufen aus den Mesheinträgen erfassen, nicht allein eine vermeintliche110/176mSchwelle behaupten. JSON speichert auch Geometrie-/Materialidentität und die Kombination aus Matrix, Farbe, Schattenempfang. NeueProbe fordert durchgängig ein Ziel, eine Geometrie, ein Material, identische Eigenschaften sowie mindestens Mittel- und Fernverwaltung.

Im normalen Fernblick wird der kleine Strauch häufig von Gebäuden und Kronen verdeckt. `freigestellt` blendet nur im Messbrowser große Prop-Bäume einschließlich ihrer Schatten aus; das muss die Galerie ausdrücklich nennen und ist keine Gesamtbild-Abnahme. Normaler Spielclip separat ohne diese Freistellung. Galerie: synchrones10sVideo bei halber Geschwindigkeit,4facherDetailausschnitt mit nächster Nachbarschaft, zusätzliche normale12,7sSpielaufnahme. Die Bildtafel wählt die nächste noch gemeinsame Fernprobe und die engste Annäherung, nicht beliebige Framezahlen. Neue Dateinamen erhalten; keine alten Ausgaben überschreiben.

Kosten mit `vergleich.mjs` ohne Screenshots/Video/Szenensonden im12sZeitfenster, vollständige Szene und gleiche erhöhte Fernkamera10Grad, Reihenfolge0/1/1/0. Keine FPS-Aussage aus dem schrittweise aufgenommenen Tele-Video: dort bremsen die Bildschirmfotos die Anzeige. Auch eine ruhige Form belegt keine allgemeine Blattflimmerfreiheit; D301 bleibt unverändert.


## D303 — Referenzhaus im vollständigen Hof

Gegenprobe ist D302 (`hofgruen=1&referenzhaus=0`), Kandidat
`hofgruen=1&referenzhaus=1`. Nur Gebäude297 wird geändert. Beide verwenden
`zielbild`, Zeit0,26 und dieselben angeglichenen Lichtwerte der Hofprobe
(Umgebung6, Sonne0,8, Umlicht1,2, Schatten0,4); kein neues Lichtprofil.

## Referenzhaus am Hof (D303)

```bash
node tools/mess/hauslauf.mjs <neuer-vorher-name> 0 fahrt
node tools/mess/hauslauf.mjs <neuer-nachher-name> 1 fahrt
node tools/mess/hausgalerie.mjs <neuer-galeriename> <vorher-name> <nachher-name> [spieltest.webm]
```

144Bilder bei1280×720/DPR1 und60Grad Blickfeld:96Bilder Annäherung vom
Hofweg mit normaler Verfolgerkamerahöhe, dann Schnitt zu48Bildern am Eingang
auf Augenhöhe. Beide Seiten mit identischer Kamera- und Shader-Windfolge;
Figuren bewegen sich unabhängig. Keine Bäume oder Nachbarhäuser ausgeblendet.
Die enge Eingangsansicht liegt unter dem bestehenden Dach des Vorderhauses;
das ist reale Verdeckung und wird nicht für den Vergleich entfernt. Der Schnitt
ist kein LOD-Wechsel.32Aufwärmbilder am Schnitt vermeiden Kamerageschichte im TAA.
Die verlustfreien VP9-Clips sind eine reproduzierbare Qualitätsprobe, kein
Geschwindigkeitsbeleg. Ein separater Lauf ohne feste Kamera prüft die normale
Spielsteuerung. FPS mit `vergleich.mjs` separat ohne Video/Bildsonden messen.
Historische Ausgaben bleiben erhalten; bestehende Zielnamen werden abgewiesen.


## D304 — Bauteile auf das Hofensemble übertragen

Gegenprobe `hofgruen=1&referenzhaus=1&hofhaeuser=0` zeigt D303 mit nur einem
Referenzhaus. Kandidat `hofgruen=1&referenzhaus=1&hofhaeuser=1` überträgt die
Bauteile auf acht Wohnhäuser in35m um den Hof (297/301/307/308/320/344/345/346).
Garagen bleiben bei ihrer bisherigen Ausführung; alle Grundrisse werden für
freie Eingänge berücksichtigt. Der verdeckte D303-Eingang an297 wird dabei auf
eine freie Straßenfassade verlegt. Auswahl nur beim Weltaufbau, keine Erzeugung
von Bauteilen pro Frame; Häuser bleiben im vorhandenen Kachelmesh/Material.

```bash
node tools/mess/hauslauf.mjs <neuer-vorher-name> 0 fahrt hof
node tools/mess/hauslauf.mjs <neuer-nachher-name> 1 fahrt hof
node tools/mess/hausgalerie.mjs <neue-galerie> <vorher-name> <nachher-name> [spieltest.webm]
```

Profil `hof`:216Bilder/9s bei24Bildern/s,1280×720/DPR1, drei identische
Kamerafahrten mit je72Bildern und60Grad Blickfeld. Erste Ansicht wie D303 vom
Hofweg; zweite von1447/430→1447/436 auf die gegenüberliegenden Häuser; dritte
von1454/447→1457/453 auf320/344. Kamerahöhen36,4–36,8m in Weltkoordinaten,
keine Telekamera oder freigestellten Objekte.32Aufwärmbilder an jedem Schnitt,
gleiche Shader-Windphase je Bild; Figuren laufen unabhängig. `stand hof` dient
nur der Vorprüfung; die endgültige Bildfolge bleibt ein eigener neuer Lauf.
Normales Spiel ohne feste Kamera und FPS separat ohne Video/Bildsonden prüfen.

D304-Endstand: `.cache/mess/d304-hof-vor` / `d304-hof-nach`; Galerie
`.cache/bilder/d304-hofvergleich-final-v2/vergleich.html`. Normaler Spieltest
`d304-spieltest`, Start1447/430/200 ohne feste Kamera,12s/25Sonden,94Baumwechsel,
0Browser-/Duplikat-/Blend-/Wartefehler. Kosten `d304-kosten-{1,2,3,4}`
mit gleicher Kamera1447/36,4/436→1457/38/432 und60Grad,960×540:0/1/1/0
26,44/23,06/23,08/25,11FPS; p9583,4/100,7/115,7/99,9ms. Lokal rund10,5%
weniger FPS, kein allgemeiner Benchmark und kein Geschwindigkeitsvorteil.

Der Galerie-Spiel-Link startet frei auf1447/430/200. Der ursprüngliche stationäre
Aufnahmeanker1432/423 liegt in Garage352; die Kamerafahrten selbst liegen außerhalb
der Grundrisse. Die getrennte Aufnahme mit echter Spielsteuerung startet ebenfalls
auf dem freien Weg1447/430/200.

## D305 — gleiche Hofhäuser mit geteilten Eckpunkten und gesparter Materialarbeit

Gegenprobe `hofgruen=1&hofhaeuser=1&hauskompakt=0`, Kandidat
`hofgruen=1&hofhaeuser=1&hauskompakt=1`. Beide enthalten sämtliche D304-Bauteile
und korrigierten Eingänge. `hausshader=0` bei Kandidat1 isoliert die
Geometrieindexierung; der vollständig überlagerte Farbstapel bleibt dann aktiv.
Für historische D304-Rezepte `hauskompakt=0` ergänzen.

```bash
node tools/mess/hauslauf.mjs <neuer-vorher-name> 0 fahrt kompakt
node tools/mess/hauslauf.mjs <neuer-nachher-name> 1 fahrt kompakt
node tools/mess/hausgalerie.mjs <neue-galerie> <vorher-name> <nachher-name> [spieltest.webm]
```

Gleiche216Bild-Folge wie D304, drei72Bild-Ansichten,32Aufwärmbilder an den
Schnitten. Berichte enthalten zusätzlich die geladenen Haus-/Gartenpuffer
(Vertexeinträge, Dreiecke, Attribut-/Indexbytes). Diese zählen keine Texturen
und sind keine Messung des gesamten GPU-Speichers. Durch die unabhängigen
Figuren und Windschatten sind Rendererbilder kein bitgleicher Datenbeweis;
der kommt aus den Dreiecks-/Attributtests. Kein Bauteil für die Aufnahme
ausgeblendet. Separater Spiellauf und isolierte Kostenmessungen bleiben nötig.

Endstand: `.cache/mess/d305-hof-vor`/`d305-hof-nach`; Galerie
`.cache/bilder/d305-hofvergleich-final/vergleich.html`. Haus-/Gartenpuffer
69.911.040→54.551.712Byte,Vertexeinträge1.092.360→784.098,364.120Dreiecke
unverändert. Kein Gesamt-GPU-Speicherwert. Normaler12s-Lauf `d305-spieltest`
mit25Sonden/90Baumwechseln,0Browser-/Duplikat-/Blend-/Wartefehler.

Vier isolierte12s-Kostenläufe0/1/1/0 (`d305-kosten-{1,2,3,4}`) unter derselben
D304-Straßenkamera960×540:24,11/26,54/28,51/25,61FPS,
p95100,5/84,4/67,7/85,2ms. Mittel24,86→27,53FPS, lokal+10,7%.
AlleMediane33,3ms; Systemlast und kleine Stichprobe begrenzen die Aussage.
Dreiecke/Renderaufrufe jeweils7.644.993/656 einschließlich Renderpässen.

## D306 — Hoflauben und Pflanzkästen

Beide Varianten enthalten D305 (`hofgruen=1&hofhaeuser=1&hauskompakt=1`),
nur `hoflauben=0/1` unterscheidet sie. Keine neue Beleuchtung und keine
globale Balkonänderung. Das bisherige rote/grüne Quaderband wird an vorhandenen
Hoflauben durch getrennte Kästen und körperliche Brüstungsbretter ersetzt.

```bash
node tools/mess/hauslauf.mjs <neuer-vorher-name> 0 fahrt lauben
node tools/mess/hauslauf.mjs <neuer-nachher-name> 1 fahrt lauben
node tools/mess/hausgalerie.mjs <neue-galerie> <vorher-name> <nachher-name> [spieltest.webm]
```

Gleiche216Bild-Kamerafolge und60Grad wie D304/D305. Drei normale Ansichten,
keine Telekamera, keine freigestellten Bäume oder Nachbarhäuser. Die letzte
Ansicht zeigt die Laube am unteren Hof. Vorherige Detail-Entwürfe bleiben
als `d306-hof-stand1`(kantigeres Laub) und `d306-hof-stand2`(runde Endform)
erhalten. Endaufnahme/Performance getrennt durchführen; die Anzahl zusätzlicher
Dreiecke allein ist keine Aussage über den FPS-Mehrpreis.

D306-Endstand: `.cache/mess/d306-hof-vor` / `d306-hof-nach`, Galerie
`.cache/bilder/d306-hofvergleich-final/vergleich.html`, separater Spiellauf
`d306-spieltest` ab1447/430/200 (12s,25Sonden/90Baumwechsel,0Fehler).
Sieben vorhandene Lauben mit29getrennten Kästen; Haus320 bleibt ohne Balkon.
Haus-/Gartendreiecke364.120→374.100, Puffer54.551.712→56.409.584Byte.

Vier isolierte12s-Läufe0/1/1/0 (`d306-kosten-{1,2,3,4}`) unter derselben
D304/D305-Straßenkamera960×540:30,88/31,41/28,84/31,00FPS,
p9566,6/66,7/83,3/66,7ms. Mittel30,94→30,13FPS, lokal−2,6%;
kleine Stichprobe und Systemlast, kein allgemeiner Gerätebenchmark.
Renderaufrufe656jeweils; gezählte Dreiecke einschließlich Renderpässen
7.644.993→7.664.953.

### Hofwiese am Modellhof 708 (D490)

Am Startpunkt des D489-Anlaufs vergleicht die Probe ein 300 × 145 Pixel großes Wiesenfeld links unterhalb des Hauses. `subpixel` verschiebt die Projektion bei festem Wind um bis zu einen Pixel. `taa` prüft 48 Bilder mit zeitlicher Kantenglättung bei ruhender Kamera. Die Werte beschreiben die Schwankung der Pixelkanäle (0–255). Die Aufnahme mit ausgeblendetem Grasteppich zeigt, wie viel der übrige Bildinhalt beiträgt.

```sh
node tools/mess/blattlauf.mjs hof708-raster 1 subpixel '' hof708
node tools/mess/blattlauf.mjs hof708-raster-ohne-gras 1 subpixel 'aus=teppich' hof708
node tools/mess/blattlauf.mjs hof708-zeitlich 1 taa '' hof708
```

Der Gang mit W folgt anschließend der normalen Spielkamera wie in D489. Bildzeiten separat ohne Aufnahme messen.

D489 → D490 am M1: Der mittlere absolute Fehler der Subpixelprobe sank von 14,35 auf 8,81 (Vergleich ohne Grasteppich 1,58). Die mittlere zeitliche Schwankung bei aktivem TAA sank von 2,43 auf 0,50 (ohne Grasteppich 0,44). Die PNG-Folgen liegen unter `.cache/mess/d490-*`, der spielbare Kameravergleich unter `.cache/bilder/D490/`.

### Weststraße und Hofeingang (D491)

`MESS_HEAP=1 node tools/mess/vergleich.mjs <neuer-name> '&ziel=milbinger' hofwest 4173` führt den 152-m-Gang unter dem CDP-Heap-Profiler aus. Die 32-KiB-Stichprobe umfasst freigegebene Objekte. Für Bildzeitvergleiche dieselbe Route ohne Profiler verwenden. Die geschätzte Allokation je Bild sank von 699,4 auf 489,9 KiB (`.cache/mess/d491-heap-vor/` und `.cache/mess/d491-heap-kombi/`).

Der Vorhang sitzt im offenen Fenster neben dem Eingang von Gebäude 708. Für die Detailaufnahme bei `hofbau=1&echt=1&zeit=.26` stehen Auge und Blickziel bei `kamera=219.195,176.191,241.949,222.391,175.871,239.103`, Bildwinkel 42°. Der Anlauf bei `absetzen=189,231,-94` und die Standkamera entsprechen D490. Standbilder und Film liegen in `.cache/bilder/D491/`.

### Hofgras und Gewandsaum (D492)

Im D491-Originalfilm erscheint bei 22,48 s ein gelbgrüner Fleck links unten vor dem dunklen Hofboden. Einzeln gerenderte Grasgruppen reproduzieren den extrem hellen Pixel bereits im linearen Szenenbild. Bloom verbreitert ihn. Beim synchronen Vergleich laufen Kamera, Wind und Detailstufen einmal pro Bild weiter, während beide Materialvarianten denselben Zustand zeichnen. Die Änderung beschränkt sich auf die Interpolation der Halmwerte an den vom Dreieck bedeckten MSAA-Proben.

Bei gleicher Kamera und gleichem Wind lag das Maximum im grünen Kanal der Bloom-Quelle vor der Korrektur bei 26,97 und danach bei 0 (73 Bildpaare, untere 65 % des Bilds). Ein unabhängiger Lauf mit dem geänderten Shader ergab in 335 Bildern ebenfalls keine Spitze. Der automatische Test kontrolliert alle drei Farbkanäle sowie die Beteiligung beider Grasstufen.

`node tools/mess/hofblitz.mjs 4173 .cache/mess/hofblitz` prüft den Vordergrund im Spiel. Der Pixelabruf synchronisiert CPU und GPU. Bildzeiten stammen deshalb weiter aus den beiden getrennten 152-m-Läufen des Hoftests.

`npx tsx tests/heldmaterial.test.ts` lädt beide Körper, beide Tuniken und die jeweiligen leichten Modelle. Der Test misst den Saum mit Skinning im Raum der Figur. Bei 3 m/s beträgt die größte Abweichung von der Ruhepose je Modell 4,3–5,3 cm. Geprüft werden auch Wendung, Landung, Naht, Sichtkugel und vollständige Rückkehr in die Ruhepose. Ausgelenkt wird das untere Drittel des Gewands. Es handelt sich um sechs kombinierte Verformungen mit gedämpfter Rückstellung.

Für die Filmaufnahme steuert `node tools/mess/stofflauf.mjs .cache/bilder/D492/spielerin-nachher spielerin nachher` die echte Figur bei fester Aufnahmeuhr. Für den Gegenlauf zweimal `nachher` durch `vorher` ersetzen. `bewohnerin` wählt den autonomen Weg von Hofbesitzerin Tremmel. Die Kameras und der Weltstand bleiben je Paar gleich. `?kleiderfall=0` schaltet die Verformung zum Vergleich aus.

### Figurenlicht und Stoff bei der Wende (D493)

Für die Wanderin bei der Weststraße und Hofbesitzerin Tremmel dieselben Spielposen, Kameras und Tageszeiten in den Builds D492 und D493 vergleichen (Bilder in `.cache/bilder/D493/`). Der Figurenrand in D492 wurde unabhängig vom Lichteinfall zum indirekten Glanz addiert. Der zusätzliche Hautanteil berücksichtigte den Sonnenschatten nicht. Im neuen Stand nutzen Haut, Haar und Kleidung die Lichtquellen, Schatten und Umgebung der Szene. Axt, Klinge und Speer empfangen am Körper und in der Hand die Schatten der Szene. Beim Wechseln oder Wegstecken wird die Emission der vorigen Waffe zurückgesetzt, da beide Darstellungen dasselbe Material teilen. Die Farbe des Hautmaterials und die vorhandenen Stofftexturen bleiben erhalten.

Im inneren Silhouettenstreifen der Wanderin (1,4–5 px) sank der mittlere Helligkeitswert bei Tag von 101,66 auf 63,37 (Skala 0–255, 26.983 gemeinsame Pixel in vier Posen). Bei Tremmel ergaben fünf Posen 101,32 und 61,63. In einer Nachtpose ergaben sich 14,05 und 5,44. Für die Auswertung wurden nur Bilder mit gleichem Hintergrundlicht herangezogen: 4–28 px außerhalb der Figur betrug die Helligkeitsdifferenz am 90. Perzentil höchstens eine Stufe.

`npx tsx tests/heldmaterial.test.ts` prüft auch die Trägheit des Gewands an allen acht Modellen. Nach einer abrupten Wende um 90° muss der Saum im ersten Bild bei 60 Hz mindestens 95 % seines bisherigen Ausschlags in derselben Weltrichtung behalten. Die Auslenkung ist beim diagonalen Sprint auf denselben Radius begrenzt wie beim Geradeauslaufen. Zusammensetzung und Anzahl der Verformungen bleiben gleich.

Beim Einblenden der Hauskacheln erschienen im CPU-Profil wiederholte Bodenhöhenabfragen für Eckpunkte benachbarter Dreiecke. Acht zuletzt verwendete Koordinatenpaare genügten, um die Zahl der Abfragen über die verglichenen Hof- und Straßenmodelle von 816.649 auf 297.533 zu senken. Die Geometrieattribute stimmten byteweise überein.

Die Fußsetzung nutzt die Elternkette der angeforderten Knochen. Der anschließende Renderdurchlauf aktualisiert die vollständige Figur mit ihrer Sicht- und Schattenhülle. Der Material- und Posentest vergleicht die sechs Beingelenke auf einem gedrehten Hang mit dem Ausgangsstand.

### Weststraße, Haus 506 und Sohlenkontakt (D494)

Haus 506 trägt drei amtliche Dachkörper. Im Öntal-Bestand stehen für Haupt- und Nebenkörper die Trauf-/Firstmaße 6,56/9,67 m, 2,68/4,27 m und 2,78/4,35 m. Die Firstdeckung baut zusätzlich auf. Eingangslage, Fensterachsen und Speicherluke sind Entwurfsannahmen. Die Schäden stellen den späteren Weltzustand dar. Zugang und undichte Traufe sitzen an verschiedenen Fassadenseiten. Der Abfluss läuft durch den Garten bis zum unbefestigten Rand des OSM-Weges 198749032. Der gegenüberliegende Gehweg bleibt auf seiner kartierten Seite.

Die Kameraakte `tools/mess/weststrasse-blicke.json` enthält zwei Fahrten auf Augenhöhe (`haus` und `rinne`) sowie `sohlen`, eine bodennahe Begleitkamera bei kontinuierlichem W-Gehen. Vorher und nachher denselben Eintrag, die gleiche Aufnahmeuhr (25 Bilder/s), Ladezeit und Tageszeit verwenden. Für die Sohlennahaufnahme ist die zeitliche Kantenglättung auf beiden Seiten ausgeschaltet. Aufnahmen und beschriftete Vergleiche liegen unter `.cache/bilder/D494/`. Beispiel für einen neuen Ausgabeordner:

```sh
node tools/mess/ortsblick.mjs 'tools/mess/weststrasse-blicke.json#rinne' .cache/bilder/D494/rinne-pruefung 4173
```

`tests/hausfront.test.ts` misst Dach und Eingang am erzeugten Spielnetz. Der Sohlenvergleich in `tests/heldmaterial.test.ts` verwendet den originalen Gangclip und die Stiefelgeometrie. Hier sind jeweils Stützbein, Doppelstütz, Schwungfuß und der Höhenunterschied an der Fahrbahnkante maßgeblich.

Bei 120 Gangphasen am 23-%-/12-%-Hang mit 11 cm Bordhöhe sank die maximale Durchdringung der Spielerinnensohle von 164,6 auf 0,47 mm, bei der leichten Bäuerin von 174,4 auf 0,65 mm. Beim leichten Waldläufer blieben höchstens 1,45 mm. Das Stützbein hatte in diesen Proben höchstens 0,01 mm Luft. Die historischen Stufen D307–D347 sind mit `ortshaus=0` getrennt nachspielbar.

Beim Nachladen benutzt die Fußabfrage die ursprünglichen Straßenkacheln auch nach dem Zusammenfassen der Zeichenpuffer. Der Hausbau speichert exakte Geländehöhen für denselben Grundriss. Im direkten Vergleich von sechs Häusern stimmten alle 42 Geometrieattribute byteweise überein. Straßen-, Wasser- und Fallbänder lassen sich zwischen Attributkopien unterbrechen. `tests/kachelgruppen.test.ts` vergleicht diese Ausgabe auch für unindizierte Weggeometrie mit der synchronen Kopie.

Auf der 152-m-Route erzielte die Fassung mit gestaffelten Bandkopien 51,83/51,87 B/s, jeweils 33,4 ms p95 und Spitzen von 65,9/66,7 ms. Ein plus zwei Bilder über 50 ms überschreiten das gemeinsame Limit von zwei Bildern. Eine weitere Unterbrechung zwischen Hausbau und Verdichtung verbesserte die Messung nicht (48,96/49,95 B/s, Spitzen 183,3/152 ms) und wurde zurückgenommen. Zum Vergleich ergab der Kontrolllauf mit dem alten D493 auf demselben M1 45,17 B/s, p95 33,9 ms und 14 Bilder über 50 ms. Berichte: `.cache/mess/hoftest-1795767169778/`, `.cache/mess/hoftest-1795767584808/` und `.cache/mess/d494-kontrolle-d493/`.

### D496 · Bildzeit der Hofroute

Der Hof-Test fordert mindestens 50 B/s als Mittel **jeder einzelnen Fahrt**. Die acht Figurenmodelle teilen ihre Knochenpalette jeweils zwischen den passenden Körperteilen. Der größte gemessene Unterschied an den verformten Eckpunkten betrug 0,146 µm. Feste Kachelgruppen überspringen die Matrixaktualisierung, solange ihre Weltmatrix gleich bleibt. Die Messanzeige aktualisiert ausschließlich ihren Text. Bei vollständig ausgeblendeter Umgebungsverdeckung entfällt das Lesen der dafür vorgesehenen Texturproben. Der Gangvergleich bei gleicher Kamera liegt unter `.cache/bilder/D496/gehvergleich-felder.mp4`; seine Wiedergabebildrate dient nur der Sichtprüfung.

Die vier großen Stauwehrnetze behalten bei vollständiger Sicht einen Zeichenaufruf je Netz. Bei Teilsicht prüfen Spiel- und Schattenkamera bis zu neun räumliche Felder je Netz. Die CPU-Probe mit 82 nachgestellten Kamerablicken verwirft im Mittel 461.316 der 742.664 Dreiecke dieser vier Netze im Farbpass. Der GLB-Test prüft die Dreieckszahl, die Hüllboxen und die Bindung des Registers an die passende Quelldatei. Der Ort benutzt außerdem dieselbe PCF-Schattenkarte mit R8-Farbpuffer wie die Felsmulde. Lager- und Kampfton teilen sich ein Audiogerät.

Am M1 bei 960 × 540 erreichten beide 152-m-Fahrten mit vierfacher Szenenkantenglättung und der ursprünglichen Canvas-Konfiguration 51,67 und 53,44 B/s. Beide hatten 33,4 ms p95, jeweils ein Bild über 50 ms und Spitzen von 50,2 und 50,1 ms. Der deaktivierte Malfilter wird für diesen Ort aus dem Bildshader kompiliert. Bericht unter `.cache/mess/hoftest-1795782849165/ergebnis.json`. Zum Vergleich lag der Ausgangsstand bei 48,31 und 48,91 B/s. Die getrennte Probe mit zweifacher Abtastung im Zwischenstand lieferte 42,70 B/s und wurde verworfen.

Der getrennt aufgenommene Film aus Spielperspektive liegt unter `.cache/bilder/D496/hof-weststrasse.mp4` (36,23 s). Die Aufnahme belastet das Spiel zusätzlich. Im ersten unaufgezeichneten Messlauf erreichte der Hofabschnitt 49,0 B/s und die Weststraße 56,2 B/s, im zweiten 51,2 und 57,4 B/s. Der gesonderte HDR-Test zählte auf 48,9 m in 365 Bildern keine Lichtspitze über seinem Grenzwert.

Wiederholung mit identischem Build (Bericht `.cache/mess/hoftest-1795783340475/ergebnis.json`): 45,83 und 46,62 B/s, p95 34,0 und 33,9 ms, Spitzen 466,0 und 117,5 ms sowie 28 und 14 Bilder über 50 ms. Die Freigabe bleibt offen. Die 466-ms-Spitze lag bei x = 1391,0 und z = 412,1 im Hof.

### D497 · Richtungswechsel und Bildschärfe

Mit `node tools/mess/hofausgabe.mjs <laufname> --spur` einen einzelnen vorhandenen Lauf aus `.cache/mess/` als JSON auf der Standardausgabe auswerten.
Bei einem Hof-Test den Laufnamen samt Endung `-1` oder `-2` verwenden. Das erste den Start überlappende Bildpaar zählt mit. Ohne zeitgleiche
Diagnose bleiben Timer und Ausgabe unbelegt. Überlappende Zeitanteile weder addieren noch aus einem getrennten Profillauf ergänzen.

`node tools/mess/hofausgabe.mjs <neuer-name> 4173` fährt Hof–Weststraße mit denselben zwölf Wegpunkten wie der Hof-Test. Ein GPU-Timer misst vom ersten Rendern der Spielszene bis zum Ende des Render-Callbacks. Chromium protokolliert die Ausgabe mit `Display::FrameDisplayed`. Eine gemeinsame Zeitmarke ordnet beide Spuren dem Spielerort zu. Der Richtungswechsel ist als Kreis mit Radius 6 m um (1391, 412) definiert. GPU-Arbeit und Präsentation können sich überlappen. Gemessen wird im Headless-Compositor, der physische Bildschirm ist nicht Teil der Messung. Für die FPS-Abnahme läuft der Hof-Test separat ohne Tracing oder Aufnahme.

Beim Ausgangsstand D496 dauerte die längste Ausgabelücke im Kreis 366,65 ms. Gleichzeitig dauerte Chromiums Übergabe der Overlay-Flächen 361,62 ms bei rund 0,4 ms CPU-Zeit auf dem betreffenden Thread. Für die Szene lag die GPU-Zeit im Kreis bei 49,09 ms p95 und 157,64 ms Spitze. Die Zeitreihen liegen unter `.cache/mess/d497-ausgabe-vor/`.

Der Canvas meldet eine deckende Bildfläche. Terrain und Hausgruppen schneiden ihren Zeichenbereich pro Kamera an den Grenzen der Quellkacheln zu. Die Sonne berücksichtigt, ob ein Werfer entlang des Lichtstrahls überhaupt einen sichtbaren Empfänger erreicht. Die Detailstufen, Texturen und die Auflösung der Schattenkarte bleiben auf dem bisherigen Qualitätsprofil. Beim Nachladen geht höchstens ein großer Geometriepuffer pro Spielbild an den Treiber. Eine nicht blockierende GPU-Abfrage begrenzt den Vorlauf. Gras mit Fotoatlas braucht keine zusätzliche Bodenfarbtextur. Die Nachbarschaft der Gewässersegmente wird für wiederholte Höhenabfragen derselben Rasterzelle wiederverwendet. Bei 60.000 Vergleichspunkten in der Region stimmten Wassertiefe, Nässe und Gewässerquerschnitt mit dem Ausgangsstand überein.

Beim Richtungswechsel tauchte außerdem der erstmalige Aufbau der Trittfläche im CPU-Profil auf. Der vermessene Straßenkörper bekommt seinen Suchindex beim Laden. 1-m-Fächer reduzieren die Zahl der Dreiecke je Sohlenprobe. Die Abfrage interpoliert weiterhin auf denselben Dreiecken. Efeukarten behalten die Matrizen je Hauskachel und ihren Instanzpuffer. Blender-Baumgruppen mit derselben Quelldatei teilen die transformierten Vertexdaten.

Waldholz und Schilf nutzen im opaken Sonnenpass einen eigenen Index in derselben Dreiecksreihenfolge. Am Quellmodell sind alle 1.010.352 Eckpositionen der 336.784 Dreiecke identisch. Der zusätzliche Download umfasst 1.023.504 Byte, der entpackte GPU-Index 4.041.408 Byte. Bei fehlendem oder abweichendem Paket bleiben die ursprünglichen Schattenwerfer aktiv.

Die Bildprobe verwendet 112 gleiche Kamerapositionen aus `tools/mess/weststrasse-blicke.json` und 48 zusätzliche Bilder bei feststehender Kamera, festem Wind und gleicher Abtastfolge. `tools/mess/hausbildprobe.py` prüft die Kantenbreite am Dach und zählt kurzzeitig dunkle Pixel. Die Übergangsbreite (10–90 %) sank über 131 Spalten von 2,48 auf 2,25 Pixel. Der mittlere Anteil dunkler Impulse während der Fahrt stieg von 0,0372 % auf 0,0470 %, p95 von 0,0753 % auf 0,0788 %. Echte Verdeckungen können die Bewegungsmetrik ebenfalls auslösen. In der stationären Probe sank die Zahl verschiedener betroffener Pixel von 48 auf 35. Die mittlere Helligkeitsschwankung sank von 0,300 auf 0,284 Graustufen. Die größte zusammenhängende dunkle Gruppe hatte jeweils vier Pixel. In beiden Hausfahrten gab es kein schwarzes Vollbild.

Am Wendepunkt (6 m Radius) sank im vollständigen Chromium-Trace die p95 der GPU von 49,09 auf 44,14 ms, bei einer höheren Spitze von 235,44 statt 157,64 ms. Die p95 zwischen zwei vom Compositor ausgegebenen Bildern sank von 133,33 auf 83,33 ms, die Spitze von 366,65 auf 249,99 ms. Im längsten Ausgabeintervall lagen 211,24 ms in der Overlay-Übergabe bei 0,07 ms aktiver Threadzeit. Die Zeitbereiche von GPU und Compositor überlappen. Das Ausgabeintervall misst die Übergabe in Chromium, der physische Bildschirm wurde nicht vermessen. Über die volle Fahrt stieg die Ausgabe-p95 von 33,33 auf 50,00 ms, mit einer Unterbrechung von 2366,57 ms vor dem ersten Wegpunkt. Der erste instrumentierte Versuch brach am Hof wegen zu langsamen Routenfortschritts ab. Beide Versuche liegen unter `.cache/mess/d497-ausgabe-final/` und `.cache/mess/d497-ausgabe-final2/`, die Ausgangsprobe unter `.cache/mess/d497-ausgabe-vor/`.

Der direkte Filmvergleich `.cache/bilder/D497/hof-weststrasse-final.mp4` synchronisiert die zwölf Wegpunkte. Die Laufzeitprüfung erfolgt getrennt ohne Aufnahme und Trace.

Die beiden abschließenden Fahrten ohne Instrumentierung erreichten alle zwölf Wegpunkte. D496 erreichte 45,83 und 46,62 FPS, D497 erreichte 52,22 und 48,70 FPS. In D497 lagen p95 bei 33,4 und 34,5 ms, die Spitzen bei 84,7 und 316,7 ms und die Zahl der Frames über 50 ms bei 7 und 26. Im zweiten Lauf lagen alle 26 am Hof (44,21 FPS), die Weststraße erreichte 56,69 FPS. Ergebnisse unter `.cache/mess/d497-abnahme-1/bericht.json` und `.cache/mess/d497-abnahme-2/bericht.json`. Das unveränderte Hof-Gate bleibt rot.

Die drei längsten Einzelbilder der zweiten regulären Fahrt (316,7 / 235,2 / 198,1 ms) lagen beieinander am Hofanfang bei x 1442–1443, z 400–401. Die Spitze der ersten regulären Fahrt lag dagegen am späteren Richtungswechsel bei x 1392,5, z 411,4. Weitere Diagnose am Hofanfang muss Aufnahme und detaillierte Ablaufverfolgung als separate Messbedingungen behandeln.

## D498 — Bildverlauf und Instanzpuffer am Hof

Der Referenzlauf startet bei (1451, 395,5). `hofausgabe.mjs` wertet jetzt zusätzlich einen Umkreis von sechs Metern um (1443, 400) aus. Im archivierten D497-Trace folgen dort auf einen verspätet zugestellten Animationscallback mehrere lange Overlay-Übergaben. Frühere CPU-Profile zeigen an dieser Stelle auch wiederholte Matrix-, Farb- und Vertexpufferarbeit. Die Nah- und Mittelstufen verwenden bei identischer Belegung ihre Chunkobjekte weiter. Die Bäume im Übergangsband behalten ihre Listen bei identischer Reihenfolge. Der Canvas für das fertige Bild nutzt bei aktiver Verdeckung oder Kontur einen einfachen Farbpuffer. Beim Zeichnen der Welt bleibt die konfigurierte Kantenglättung im Szenenpuffer aktiv.

In der stationären Hausprobe sprang die zeitliche Kantenglättung bei gleichbleibenden Pixelmaßen in zwölf von 48 Bildern auf ihr erstes Bild zurück. Als Schlüssel für die Renderziele dienen jetzt Breite und Höhe in Pixeln. In der Gegenprobe gab es null Neustarts und null dunkle Impulspixel nach der gleichen Schwelle. Die Kontrollaufnahme lag bei 4,39 Impulspixeln pro Bild. Der Hoftest meldet der Szene dieselben Layoutmaße erneut und kontrolliert den Verlauf vor der separaten Fahrt. Bildfolge unter `.cache/mess/hofimpuls-stufen/` und `.cache/mess/hofimpuls-korrektur4290/`.

Die frische D497-Kontrolle lief mit 47,67 FPS (p95 34,5 ms, Spitze 252,0 ms, 56 Bilder über 50 ms). Mit der Änderung erreichten zwei D498-Fahrten auf derselben Strecke 55,04 und 55,95 FPS. Die p95-Werte lagen bei 32,8 und 32,3 ms, die Spitzen bei 115,4 und 100,8 ms, zehn und fünf Bilder brauchten länger als 50 ms. Im vollständigen Trace verbesserte sich am Hofanfang die GPU-p95 von 60,83 auf 36,64 ms und die Ausgabe-p95 von 183,33 auf 33,33 ms. Die Ausgabespitze sank von 2366,57 auf 50,00 ms. Am späteren Hofschwenk sank die GPU-p95 von 44,14 auf 36,75 ms und die Ausgabe-p95 von 83,33 auf 33,33 ms. Dort blieb eine Ausgabepause von 133,33 ms. Rohdaten unter `.cache/mess/d498-hofspur/`, `.cache/mess/d498-hof-1/` und `.cache/mess/d498-hof-2/`.

Stamm und Krone eines EZ-Baums teilen im nächsten Versuch auch Matrix- und Farbpuffer. Beide werden als Paar gezeichnet und freigegeben. Die 112 gleichen Kamerapositionen ergaben gegenüber D497 im Mittel 0,04269 statt 0,04702 % Dunkelimpulse und p95 0,06733 statt 0,07881 %. Es gab kein schwarzes Vollbild. Die gemessene Dachkante war 2,269 statt 2,247 Pixel breit. Die Auswertung umfasst auch echte Verdeckungen bei Bewegung. Die vergrößerte Standprobe liegt unter `.cache/bilder/D498/flimmerdetail.png`, die Hausfahrt unter `.cache/bilder/D498/hausvergleich.mp4`. Der direkte Vergleich D497 gegen den Stand vor dem gemeinsamen Baumpuffer liegt unter `.cache/bilder/D498/hof-vergleich.mp4`.

Der abschließende M1-Hoftest mit gemeinsamem Matrix- und Farbpuffer erreichte im ersten Lauf 57,74 FPS bei p95 18,6 ms und Spitze 51,6 ms. Im zweiten Lauf waren es 58,18 FPS bei p95 18,4 ms und Spitze 35,1 ms. Über beide Läufe gab es genau ein Bild über 50 ms, am Richtungswechsel bei (1391,29, 412,09). Beide Fahrten erreichten alle zwölf Wegpunkte, beide Detailproben stimmten mit den hinterlegten Instanzmatrizen überein. Bericht unter `.cache/mess/hoftest-1795876935760/ergebnis.json`. Der optische Hausvergleich zum Ausgangsstand liegt unter `.cache/bilder/D498/hausvergleich.mp4`.

Im abschließenden instrumentierten Lauf betrug am Hofanfang die GPU-p95 32,98 ms und die Ausgabe-p95 33,33 ms (Ausgabespitze 33,33 ms). Am Richtungswechsel lag die GPU-p95 bei 28,84 ms und die Ausgabe-p95 bei 16,67 ms (Ausgabespitze 33,33 ms). Alle zwölf Wegpunkte wurden erreicht. Ergebnisse unter `.cache/mess/d498-baumspur/bericht.json`. Der Filmvergleich des endgültigen Builds mit D497 liegt unter `.cache/bilder/D498/hof-baum-vergleich.mp4`.

Der erste vollständige Durchlauf von `make check` bestand. Der Commit-Hook führte auf demselben Stand zwei weitere uninstrumentierte Fahrten aus. Beide erreichten alle zwölf Wegpunkte. Lauf 3 erreichte 51,75 FPS (p95 33,5 ms, Spitze 233,1 ms, 29 Bilder über 50 ms). Lauf 4 erreichte 57,00 FPS (p95 18,6 ms, Spitze 183,6 ms, vier Bilder über 50 ms). Beide Maxima lagen am Hofschwenk bei x 1392–1393, z 411. Das Gate meldet Einzelbilder ab 100 ms und insgesamt mehr als zwei Bilder über 50 ms. Das FPS-Ziel hielt in allen vier Fahrten, die Rucklerprüfung ist weiter offen. Der zusätzliche instrumentierte CPU-Lauf dieser Serie erreichte alle Wegpunkte, reproduzierte die beiden Spitzen aber nicht. Bericht unter `.cache/mess/hoftest-1795877545393/ergebnis.json`.

## D499 — Instanzwechsel am Hof

Nahgruppen behalten beim Schrumpfen ihre Puffer und wachsen in Zweierpotenzen. Ferngruppen übernehmen unveränderte Instanzen am selben Listenplatz. Die Graskacheln haben feste lokale Matrizen. An Geometrie, Materialien und Kamera wurde für diese Messung nichts geändert.

Zwei Fahrten auf der 152-m-Route Hof–Weststraße erreichten 54,42 und 57,63 FPS, p95 33,3 und 18,6 ms, Spitzen 166,6 und 66,7 ms. Es lagen 15 und 2 Bilder über 50 ms. Im separaten Chromium-Lauf betrug am Richtungswechsel die GPU-p95 33,45 ms und die Ausgabe-p95 33,33 ms. Die Ausgabespitze von 100 ms überlappte mit 69,6 ms Wartezeit in ScheduleOverlays (0,14 ms Threadzeit im Aufruf). Die Ursache vor dem Aufruf bleibt offen.

Messungen unter `.cache/mess/d499-lauf-1/`, `.cache/mess/d499-lauf-2/` und `.cache/mess/d499-spur/`. Vergleich in Bewegung mit D498 unter `.cache/bilder/D499/hof-vergleich.mp4`, entlang derselben zwölf Wegpunkte.

Der unveränderte Hoftest mit diesen Pufferänderungen erreichte 56,55 und 57,11 FPS. Bei sechs und einem Bild über 50 ms blieb die Rucklerprüfung rot. Die 131,9-ms-Spitze lag am Hofanfang bei (1442,6 / 400,3). Systemweit wurden in den Sekunden mit langen Bildern im Mittel 189 und 139 MiB/s aus dem Swap gelesen, im Rest der jeweiligen Fahrt 60 und 31 MiB/s. Die Stichprobe umfasst vier und eine Sekunde mit langen Bildern und erlaubt keine Prozesszuordnung.

Im nächsten Versuch zeichnet das Ortsprofil den Himmel hinter den opaken Flächen. Die ersten beiden Fahrten lagen bei 56,97 und 58,07 FPS, p95 31,4 und 18,6 ms, Spitzen 66,7 und 49,2 ms, zwei und null Bilder über 50 ms. Nachweis unter `.cache/mess/d499-himmel-4302-1/` und `.cache/mess/d499-himmel-4302-2/`. Die älteren Messordner `d499-himmel-1` und `d499-himmel-2` stammen von einer anderen Vorschau und zählen nicht.

Im vollständigen Wiederholungstest erreichte die Himmelvariante 41,63 und 55,45 FPS, p95 35,4 und 32,5 ms und Spitzen von 699,5 und 150,6 ms. Sie bleibt verworfen. Der lokale Stand enthält die Instanz- und Grasänderungen sowie die ursprüngliche Himmelssortierung. Die Bildprobe dieses Stands zeigt in 112 bewegten Hausansichten kein Schwarzbild. Der p95-Anteil lokaler Dunkelimpulse sank gegenüber D498 von 0,0673 auf 0,0568 Prozent, die Breite der geprüften Dachkante von 2,27 auf 1,84 Pixel. Ausgaben unter `.cache/bilder/D499/hauswerte.log` und `.cache/bilder/D499/haus/`. Der Hoftest blockiert den Commit weiterhin.

## D500 — Bildzeiten in beiden Regionen

`node tools/mess/ortsrunde.mjs <neuer-name> <vorschauport>` fährt zwei Runden auf demselben Produktionsbuild. Hof und Weststraße verwenden die bestehende 152-m-Route, die Milbinger Zufahrt ihren benannten Ortsgang. Am Stauwehr, in der Felsmulde und in Fahlmoos läuft die Figur zwölf Sekunden mit gleicher Startrichtung und Eingabe. Auflösung 960 × 540, getrennte Browserstarts, jeweils 15 s nach dem Ladehinweis. Die Übersicht liegt unter `.cache/mess/<neuer-name>/uebersicht.json`. Die Werte beschreiben diese fünf Ausschnitte, 60 FPS entsprechen 16,67 ms pro Bild.

In der Felsmulde werden sortierte Pflanzenmatrizen nur für tatsächlich veränderte Plätze neu hochgeladen. Der Vergleich mit der alten Sortierung über 85 Kamerapositionen auf den echten 6.729 Pflanzen ergab dieselben Matrixbytes und rund 47 % weniger Uploadvolumen. Der Terrainshader lässt Farbabfragen und Normalenproben ohne Einfluss auf das Materialergebnis aus. Die Kameraausgabe mit zeitlicher Kantenglättung erhält begrenzten lokalen Kontrast. Der AO-Pass benötigt nur einen Helligkeitskanal. Die Nachbearbeitung nutzt ein gemeinsames Vollbilddreieck.

Im Profil des Stauwehrs liefen pro Ansicht rund 1,95 Millionen Dreiecke allein für die drei Grasringe durch den Renderer, auch in der Spiegelkamera. Die Halmwiesen außerhalb der bisherigen Ortsprofile prüfen jetzt ihre vorhandenen Halme in räumlichen Feldern. Dichte, Wind, Material und Sichtweiten sind dieselben. Der Spiegel behält die volle Pixelauflösung. Sein Zeichenbereich umfasst die sichtbare Wasserschicht einschließlich Wellenversatz, TAA-Versatz und Filterrand. Die Blattkarten erhalten zusätzliche Feldgrenzen für Farb- und Schattenkamera. Tests prüfen die Kartenecken, die LOD-Anzahl und das Spiegelfenster.

Für D499 sind die Einzelmessungen unter `.cache/mess/d500-vor-<ort>/` abgelegt, der Stand mit Graskacheln und dem ersten Mikrokontrast liegt unter `.cache/mess/d500-wiesenrunde/`. Die frühere Reihe `d500-final` gehört zum Zwischenstand ohne die neuen Graskacheln. Bei dessen erster Hoffahrt gab es zeitweise parallele Diagnose- und Kodierarbeit. Diese Fahrt geht nicht in den Vergleich der Graskacheln ein.

| Strecke | D499 FPS | Graskacheln FPS 1 / 2 | p95 ms 1 / 2 | Spitze ms 1 / 2 | Bilder > 50 ms 1 / 2 |
|---|---:|---:|---:|---:|---:|
| Hof–Weststraße | 51,1 | 56,1 / 47,2 | 31,8 / 35,1 | 199,5 / 148,2 | 7 / 48 |
| Milbinger Zufahrt | 56,7 | 59,4 / 59,8 | 18,4 / 18,5 | 34,2 / 50,0 | 0 / 0 |
| Stauwehr | 19,1 | 28,8 / 29,0 | 49,6 / 50,0 | 516,6 / 216,5 | 12 / 15 |
| Felsmulde | 48,3 | 54,1 / 52,6 | 18,6 / 18,5 | 518,3 / 400,4 | 6 / 10 |
| Fahlmoos | 53,2 | 52,5 / 55,8 | 18,6 / 18,6 | 283,3 / 183,3 | 13 / 7 |

Die 60 FPS halten über die fünf Strecken noch nicht. Auch die kurzen Ausreißer und die Wiederholungsstreuung am Hof bleiben relevant. Filmvergleich am Stauwehr unter `.cache/bilder/D500/wehr-vergleich.mp4`, Hausfahrt unter `.cache/bilder/D500/haus-vergleich.mp4`. Die Videokodierung läuft getrennt von der Bildzeitmessung.

Im Zwischenstand mit dem ersten Filter und 112 gleichen Kamerapositionen sank die 10–90-%-Breite der Dachkante (131 Spalten) von 2,04 auf 1,69 Pixel. Beide Filme enthalten null Schwarzbilder. Bei den lokalen Dunkelimpulsen stieg der Mittelwert von 0,0432 auf 0,0480 % der Bildpunkte, p95 sank von 0,0810 auf 0,0711 %. Einzelne bewegte Verdeckungen werden von der Kennzahl ebenfalls erfasst. Die Messung belegt die schärfere Kante an diesem Haus. Aussagen über den Realismus der gesamten Karte lassen sich daraus nicht ableiten.

Die gesondert instrumentierte 152-m-Fahrt erreichte alle zwölf Wegpunkte. Am Hofschwenk lag die GPU-Zeit bei p95 31,88 ms, die Bildausgabe des Chromium-Compositors bei p95 33,33 ms und maximal 66,66 ms. Bericht unter `.cache/mess/d500-ausgabe/bericht.json`. Die Ausgabe ist kein Zeitstempel des physischen Displays.

Für die Nachschärfung wurde dasselbe bereits geglättete Bild jeweils mit und ohne Filter ausgegeben. Über 112 Kamerapositionen verringerte der erste Filter die Dachkantenbreite von 2,28 auf 2,14 Pixel und erhöhte den mittleren Dunkelimpuls-Anteil von 0,0427 auf 0,0476 %. Der Endstand begrenzt den Eingriff zusätzlich auf gerichtete, ausreichend helle Kanten. Bei demselben Eingangsbildpaarverfahren sank die Kantenbreite von 2,067 auf 2,035 Pixel. Der mittlere Impulsanteil lag bei 0,0426 / 0,0429 %, p95 bei 0,0685 / 0,0660 %. Dieser kleine Schärfegewinn ist nur für die geprüfte Kante belegt. Gepaarte Kontrollbilder und Auswertungen unter `.cache/bilder/D500/richtungspaar/`.

**Schlussläufe mit gerichteter Nachschärfung.** D499 jeweils einmal, D500 zweimal auf dem M1 bei 960 × 540. Die Messfahrten liefen getrennt von Videoaufnahme, GPU-Tracing und Pixelabruf. Daten für den Hof unter `.cache/mess/hoftest-1795881776834/`, für die vier weiteren Orte unter `.cache/mess/d500-abschluss-<runde>-<ort>/`.

| Strecke | D499 FPS | D500 FPS 1 / 2 | D500 p95 ms 1 / 2 | D500 Spitze ms 1 / 2 | D500 Bilder > 50 ms 1 / 2 |
|---|---:|---:|---:|---:|---:|
| Hof–Weststraße, 152 m | 51,1 | 59,0 / 59,1 | 18,6 / 18,4 | 35,1 / 35,1 | 0 / 0 |
| Milbinger Zufahrt | 56,7 | 60,0 / 59,8 | 18,3 / 18,4 | 18,7 / 33,9 | 0 / 0 |
| Stauwehr | 19,1 | 25,8 / 27,4 | 65,0 / 51,0 | 350,2 / 167,1 | 38 / 29 |
| Felsmulde | 48,3 | 55,7 / 56,5 | 18,5 / 18,5 | 366,7 / 265,7 | 5 / 5 |
| Fahlmoos | 53,2 | 54,2 / 55,4 | 18,7 / 18,5 | 199,9 / 183,3 | 10 / 8 |

Im direkten Hausvergleich über 112 Bilder maß die Dachkante 2,04 / 1,96 Pixel, mit je null Schwarzbildern. Der mittlere Anteil lokaler Dunkelimpulse betrug 0,0432 / 0,0430 %, p95 0,0810 / 0,0706 %. Die oben dokumentierte Auswertung mit identischem Filtereingang isoliert den Beitrag der Nachschärfung. Bewegungsvergleiche unter `.cache/bilder/D500/haus-endvergleich.mp4`, `.cache/bilder/D500/wehr-endvergleich.mp4` und `.cache/bilder/D500/hof-endvergleich.mp4`. Die unabhängige Bloom-Prüfung fand in einem ersten Hofanlauf einen ungültigen HDR-Wert in 544 Bildern. Der Prüfer erfasst beim gekachelten Gras die tatsächlich gezeichneten Teilnetze unter dem Namen der Grasgruppe und protokolliert bei Ausreißern Kamera, Pixel und Rohwert.

In der zusätzlich instrumentierten Schlussfahrt über alle zwölf Wegpunkte lagen beim Richtungswechsel die GPU-Zeit bei p95 31,87 ms (Spitze 82,69 ms) und der Abstand der ausgegebenen Chromium-Bilder bei p95 33,33 ms (Spitze 83,33 ms). Je zwei von 154 Werten überschritten 50 ms. CPU, GPU und Compositor überlappen sich. Die Diagnose belastet die Darstellung zusätzlich. Voller Bericht unter `.cache/mess/d500-kante-schwenk/bericht.json`.

Beide anschließenden HDR-Kontrollfahrten über je 48,9 m zeichneten alle drei Grasringe. In 492 und 475 geprüften Bildern trat der ungültige Wert aus dem ersten Lauf kein weiteres Mal auf. Der einzelne Fund bleibt ungeklärt. Berichte unter `.cache/bilder/D500/blitzkontrolle-1/` und `.cache/bilder/D500/blitzkontrolle-2/`.

## D501 — Schwarze Quadrate im bewegten Bild

D615. Am Stauwehr erzeugten zwei neue Fahrten je zwei nicht endliche Pixel im Wasserband mit 25 668 Eckpunkten.
Bei vierfacher Mehrfachabtastung kann ein schmales Dreieck nur einen Teil des Pixels bedecken. Die Pixelmitte liegt dann
unter Umständen außerhalb des Dreiecks. Das Wasserprofil `vWasserlauf` wird deshalb mit `centroid` im bedeckten Teil interpoliert.
Die Änderung allein an der Bandkoordinate oder Weltposition ließ alle vier Fehler bestehen. Mit dem korrigierten Wasserprofil
verschwanden alle vier. Zurückschalten auf die alte Interpolation stellte alle vier wieder her.

`node tools/mess/hdrquelle.mjs <neuer-ausgabeordner> 4173` prüft am lokalen Produktionsbuild zuerst das bewegte Hauptbild.
Seit D638 muss unterwegs der Fund „Am Stauwehr“ erscheinen. Der Test bestätigt ihn per Eingabe und fährt nach der Pause die restliche Zeit bis zu insgesamt 14 Sekunden weiter.
Danach wiederholt der Test die vier gespeicherten Blick- und Projektionsmatrizen einschließlich des zeitlichen Pixelversatzes.
Er vergleicht dieselben Stellen im isolierten Wasser mit einer Leerzeichnung. So prüft auch ein Lauf mit abweichendem Bildtakt
die bekannten Fehlerstellen. Die Rohprüfung ist wegen des synchronen Lesens kein FPS-Test. Die gleich positionierten Bilder
in `.cache/bilder/D615/` dienen der Sichtkontrolle. Einzelne fehlerhafte Farbwerte sind dort nach der Filterung kaum zu erkennen.

Im Stauwehrfilm von D500 traten ab 5,717 s und 5,900 s schwarze Quadrate von 54 × 54 und 56 × 56 Pixeln auf. Zusammen waren sie in fünf der 727 ausgegebenen Videobilder sichtbar. Beim ersten lag die linke obere Ecke bei (687, 67), beim zweiten bei (382, 58), Aufnahme 960 × 540. Bildfolge mit Ausschnitt unter `.cache/bilder/D501/stauwehr-schwarzblock.png`.

Eine GPU-Probe las im noch unverarbeiteten Spielbild einen einzelnen nicht endlichen RGB-Wert. Im isolierten Versuch mit den Produktionsshadern reichte ein ungültiger Farbkanal, um sich durch den horizontalen und vertikalen Bloom-Filter und den zeitlichen Verlauf über den Bildausschnitt auszubreiten. Der Renderer rekonstruiert ungültige Quellwerte jetzt aus endlichen Nachbartexeln, bevor der Bloom sie verteilt. Er prüft auch die direkte Komposition und die Verlaufsdaten. Gültige helle Quellen behalten ihren Kontrast. Der M1-Test `node tools/mess/hdrfolge.mjs` speist NaN und beide Unendlichkeiten ein. In der Prüfszene sind alle sieben untersuchten Ausgaben bis zum Folgeframe identisch mit der sauberen Referenz.

`python tools/mess/schwarzblockprobe.py <fahrt.mp4>` wertet die ungeschnittene Fahrt aus und liefert bei Funden Status 1, Zeit und Pixelrechteck. Geprüft werden kompakte, nahezu schwarze Flächen ab acht Pixeln Seitenlänge, deren Umgebung an derselben Bildstelle 0,12 s vorher und nachher deutlich heller war. Feines Blattflimmern oder andere Formen lokaler Unruhe liegen außerhalb dieser Kennzahl.

Die Rohbildprobe ordnete den Fehler den Waldholzfeldern 4 und 5 zu. Bei nahezu paralleler Blickrichtung und Oberflächennormale kann deren betragsmäßiges Skalarprodukt durch Rundung über 1 liegen. Der Shader erhob den dadurch geringfügig negativen Wert für das Streiflicht in eine Potenz. Im Versuch am selben Pixel und bei derselben Kamera erzeugte der ursprüngliche Shader ungültige RGB-Kanäle, die Begrenzung auf den physikalischen Wertebereich endliche Farben und die Rückkehr zur alten Formel erneut ungültige Kanäle. Rindenrelief und Farbtextur blieben dabei aktiv. Quelle und Gegenprobe unter `.cache/bilder/D501/hdr-streng-2.json` und `.cache/bilder/D501/material-1.json`. Der wiederholbare Rohbildtest läuft mit `node tools/mess/hdrquelle.mjs <neuer Ausgabeordner> <Port>`.

Eine dritte Fahrt bestätigte denselben Rechenfehler auch im Schilf. Über drei Ausgangsfahrten waren fünf von 474 rohen Szenenbildern betroffen. Das Umschalten der einen Materialformel beseitigte bei jedem der fünf Treffer den Fehler am selben Pixel, der Rückwechsel reproduzierte ihn. Zwei Kontrollfahrten auf dem Schlussstand prüften vor jeder Nachbearbeitung insgesamt 491 vollständige Hauptbilder bei 960 × 540. Alle RGB-Werte waren endlich. Berichte unter `.cache/bilder/D501/material-1.json`, `.cache/bilder/D501/material-3.json`, `.cache/bilder/D501/roh-schluss-1/bericht.json` und `.cache/bilder/D501/roh-schluss-2/bericht.json`.

Die beiden Schlussfilme am Stauwehr enthalten 721 und 722 Videobilder, jeweils ohne Treffer der Schwarzblockprobe. Die Aufnahme läuft mit 60 Bildern pro Sekunde und kann ein Spielbild mehrfach enthalten. Die Bildrate des Spiels wird deshalb separat gemessen. Vorher/Nachher unter `.cache/bilder/D501/stauwehr-vergleich.mp4`, vierfach verlangsamter Ausschnitt unter `.cache/bilder/D501/stauwehr-zeitlupe.mp4`. Der lokale M1-Hoftest prüft bei jedem Durchlauf auch die HDR-Fehlereinspeisung und die rohe Stauwehrfahrt.

Die zusätzliche Aufnahme der 152-m-Hofroute erreichte alle zwölf Wegpunkte in 36,23 s. Die Schwarzblockprobe fand dort in 2.174 Videobildern keinen Treffer. Spielaufnahme unter `.cache/mess/d501-quellfix-hof/fahrt.mp4`, Auswertung unter `.cache/bilder/D501/film-hof.json`.

Ungefilmte Gegenprobe auf dem M1 bei 960 × 540 am Stauwehr, D500 / D501: 28,9 / 30,2 FPS, p95 50,1 / 48,3 ms, 20 / 9 Bilder über 50 ms. Der strenge Hoftest erreichte mit D501 53,7 / 55,2 FPS und Spitzen von 365,2 / 199,9 ms. Der anschließende Hofvergleich mit separaten Builds ergab 58,1 / 57,6 FPS, p95 18,5 / 18,6 ms und 1 / 3 Bilder über 50 ms. Der Hof-Grenzwert bleibt verletzt. Berichte unter `.cache/mess/hoftest-1795884290403/`, `.cache/mess/d501-hof-gegenprobe-{vor,nach}/` und `.cache/mess/d501-wehr-bildzeit-{vor,nach}/`. Die eigenständig ausgeführten Inhalts-, Qualitäts-, Geometrie- und Maßstabsprüfungen bestanden.

## D502 – Baumpuffer auf der Hofroute

Beim Verlassen einer Zelle gab das Spiel die Instanzpuffer für Baumstamm und Laub einzeln frei. Die WebGL-Verwaltung räumte dabei auch die zugehörigen Vertex-Bindungen auf. Ein begrenzter Vorrat erlaubt die Wiederverwendung für dieselbe Baumgeometrie und Detailstufe. Ein CPU-Test prüft Wiederbelegung, Größenwahl, Obergrenzen und Freigabe.

Beim Aufbau aller 16 Baumvarianten werden außerdem die temporären JavaScript-Arbeitslisten des Generators nach der Übertragung in typisierte Vertex- und Indexpuffer frei. In der isolierten V8-Probe verschwanden alle 16 Generatoren. Der belegte Heap sank um 41.461.040 Bytes (39,5 MiB), die SHA-256-Prüfsummen der Geometrieattribute und Indizes waren identisch. Messdatei unter `.cache/mess/d502-generatorprobe.json`.

Vorher in einer vollständigen Fahrt mit D501 bei 960 × 540: 49,1 FPS, p95 34,2 ms, Spitze 482,2 ms, 38 Bilder über 50 ms. Die beiden vollständigen Zwischenläufe nur mit dem Pufferlager ergaben 56,1 und 43,5 FPS, p95 18,7 und 50,0 ms, Spitzen 232,6 und 531,8 ms, 11 und 79 Bilder über 50 ms. Darin war keine zuverlässige Beschleunigung nachweisbar. Die separate Chromium-Spur maß am Hofschwenk GPU-p95 33,16 ms und Ausgabe-p95 100 ms. Am längsten Ausgabestillstand wartete `ScheduleOverlays` 238,7 ms bei 0,18 ms eigener Threadzeit. Berichte unter `.cache/mess/d502-hoftakt-vor-zwei/`, `.cache/mess/d502-hofpuffer-ruhig-{a,b}/` und `.cache/mess/d502-hofpuffer-ausgabe/`. Die gleichzeitige Prozesslast und der Auslagerungsdruck schwankten zwischen den Läufen. Vorher/Nachher-Film der Pufferänderung unter `.cache/bilder/D502/hof-vergleich.mp4`. Der Schwarzblocktest der Nachherfahrt fand in 2.176 Videobildern keinen Treffer.

Zwei Fahrten mit freigegebenen Generatorlisten erreichten alle zwölf Wegpunkte: 56,47 / 52,87 FPS, p95 31,7 / 33,3 ms, Spitzen 116,5 / 233,4 ms, 4 / 22 Bilder über 50 ms. Die Speicherersparnis ist belegt, die Bildzeitabnahme ist in diesen Fahrten weiterhin verfehlt. Berichte unter `.cache/mess/d502-speicher-a/bericht.json` und `.cache/mess/d502-speicher-b/bericht.json`.

Leere Warte- und Übergangsgruppen der Bäume werden aus der Renderliste genommen. Sobald Instanzen zurückkehren, nimmt dieselbe Gruppe wieder am Farb- und Schattenpass teil. Die tatsächliche Baumdeckung bleibt gleich.

Im regulären Hoftest mit Wiederbelegung, Speicherfreigabe und ausgeblendeten Leergruppen: 56,42 / 56,23 FPS, p95 32,1 / 32,0 ms, Spitzen 68,7 / 114,8 ms, 2 / 4 Bilder über 50 ms. Der zweite Lauf verfehlte beide Ausreißergrenzen auf den letzten Metern der Weststraße. Das separate CPU-Profil fand eine einzelne 66,7-ms-Spitze bei (1391,2 / 412,1), davon 58,2 ms ohne laufendes JavaScript und ohne gemessenen Upload. Bericht unter `.cache/mess/hoftest-1795886792578/ergebnis.json`.

Eine weitere Messspur trennt GPU und Bildausgabe jetzt auch im 6-m-Umkreis der letzten Weststraßenspitze. In diesem Lauf gab es dort keine Ausreißer (GPU-p95 17,19 ms, Ausgabe-p95 16,67 ms). Am Hofschwenk lagen GPU-p95 und Ausgabe-p95 bei 31,74 und 33,33 ms. Die längste Ausgabelücke dauerte 166,66 ms, davon 133,43 ms in Chromiums `ScheduleOverlays` bei 0,07 ms eigener Threadzeit. Die Ursache der 114,8 ms an der Weststraße ließ sich in diesem Trace nicht reproduzieren. Bericht unter `.cache/mess/d502-ausgabe-westende/bericht.json`.

Der Schlussfilm mit allen drei Baumänderungen liegt unter `.cache/bilder/D502/hof-endstand.mp4`. Die Videoanalyse meldete bei 23,92 s ein dunkles Feld von 11 × 9 px. Die Einzelbildfolge zeigt es auch in den Nachbarbildern an derselben bewegten Fassadenöffnung (`.cache/bilder/D502/film-fund-pruefung.jpg`). Zwei Alternativen für die Winkelberechnung im AO-Shader wurden verworfen. Sie änderten an Tiefenkanten einzelne Verdeckungsproben. Die getestete Spielversion verwendet weiter den ursprünglichen AO-Shader.

## D503 – Schieberhaus und Nebenbau in Milbing

Das Schieberhaus folgt dem Gebäudegrundriss und den Dachflächen des Baukörpers 70 aus der bayerischen LoD2-Kachel 732_5290. Die Funktion im Spiel ist aus der Geschichte abgeleitet. Tor, Fenster, Werkstoffe und Verwitterung sind gestalterische Annahmen. In Milbing dient die Westtraufe des niedrigen Satteldach-Nebenbaus von Haus 506 als zweite Probe. Die Regel ersetzt das vorhandene Profil an der gewählten Dachkante und leitet Fallrohr, Feuchtefahnen und bodenbündigen Kies aus Kantenlage, ortsfestem Seed und Gelände ab.

Die Kameraakten unter `tools/mess/traufspuren.json` definieren identische Augenhöhenfahrten, Bildwinkel, Tageszeit und Bildanzahl für beide Spielstände. Für jeden Stand beide Befehle mit einem eigenen Ausgabeordner und dessen Vorschauport ausführen.

```sh
node tools/mess/ortsblick.mjs 'tools/mess/traufspuren.json#wehr' .cache/bilder/D503/wehr-nach 4354
node tools/mess/ortsblick.mjs 'tools/mess/traufspuren.json#nebenbau' .cache/bilder/D503/nebenbau-nach 4354
```

Die Feuchte moduliert Farbe und Rauheit des vorhandenen Wandputzes. Der Putz behält seine Oberflächennormale. Der Fallrohrabstand zu den Öffnungen sowie der Hochgraskorridor vor dem Tor werden am erzeugten Modell geprüft. Die Messfahrten und Bildpaare liegen unter `.cache/bilder/D503/wehr-vergleich.mp4`, `.cache/bilder/D503/nebenbau-vergleich.mp4` und den gleichnamigen JPGs. Die unabhängige Blender-Studie liegt unter `.cache/bilder/D503/wehr-zielbild-abgestimmt.png`.

Die Hausfrontprüfung umfasst 48 bestandene Fälle. Am Schieberhaus misst sie 1,12 m Abstand des Rohrs zur nächsten Öffnung. W1 prüft 2.033 Grundrisse (größte Höhendifferenz 0,25 m), W3 findet in 2.021 gebauten Häusern keine gleichläufige Kante. Sicht- und Schattenfelder, Stammliste und Netzpakete wurden nach dem Entfernen der durch das Gebäude wachsenden Vegetation neu erzeugt.

Die HDR-Prüffahrt am Wehr auf dem Schlussstand erfasste 244 belegte Hauptbilder ohne ungültigen Pixel. Bericht unter `.cache/bilder/D503/wehr-hdr-schluss/bericht.json`.

## D504 – Wiesenrand der Hofzufahrt

Bei (1434,28 / 404,89) stoßen zwei Teilstücke des Wegs 211 in der Rehleitenstraße aufeinander. Bisher endete jedes Teilstück senkrecht auf seiner eigenen Laufrichtung. Innen überlappten sich die beiden transparent auslaufenden Asphaltflächen, außen blieb eine eckige Lücke zur Wiese. Die Deckflächen teilen jetzt beide Eckpunkte am Knick und beziehen die Höhe für jeden davon aus dem Gelände.

Für die wiederholbare Filmprobe dieselbe Tageszeit, Perspektive und Kamerabewegung auf beiden Produktionsständen verwenden. Die Akten unter `tools/mess/hofzufahrt-blicke.json` enthalten die Zufahrt in Laufrichtung und den seitlichen Blick von der Wiese. Beispiel für die zweite Aufnahme und ihre Auswertung:

```sh
node tools/mess/ortsblick.mjs 'tools/mess/hofzufahrt-blicke.json#knick' .cache/bilder/D504/knick-nach 4361
python3 tools/mess/hofsaumprobe.py .cache/bilder/D504/knick-vor .cache/bilder/D504/knick-nach
```

Die Auswertung projiziert dieselben Bodenpunkte in aufeinanderfolgende Bilder. Der Anteil kurzer Farbimpulse über acht Kanalwerte (0–255) am Außenrand sank in Laufrichtung von 0,329 % auf 0,146 %, im seitlichen Nahblick von 0,199 % auf 0,159 %. Die p95-Werte sanken von 5 auf 4 und von 4 auf 3. Windbewegung und Videokompression gehen in die Zahlen ein. Für den Bildvergleich: `.cache/bilder/D504/hofknick.jpg`, `.cache/bilder/D504/hofknick.mp4` und `.cache/bilder/D504/anlauf.mp4`.

Im 10-cm-Raster gab es vor der Korrektur 617 doppelt belegte Punkte am Hofknick, davon 57 mit weniger als 2 mm Höhenunterschied. Nachher blieben null. Die Deckflächenprüfung im aktiven Milbinger Ortsprofil erfasst 85.042 reguläre Straßendreiecke im Œntal und 40.348 in Fahlmoos, alle mit positiver Fläche und korrekter Orientierung. Im geraden Kontrollabschnitt blieb der p95-Farbsprung bei 4/255. Die Verbesserung ist am Knick belegt. Der sieben Sekunden lange Vergleich mit normaler Spielsteuerung liegt unter `.cache/bilder/D504/spielvergleich-schluss.mp4`.

## D505 – Gerade Hofzufahrt und Weststraße

Am Weg 211 (OSM 61498242) folgen die äußeren 70 cm der Asphaltdecke den Geländedreiecken. Der Abstand an der Außenkante beträgt 9 mm. Das Ortsprofil aktiviert diesen Bodensaum für die Hofzufahrt. Beim Bau aller acht betroffenen Kacheln in LOD 0 entstehen 2.878 zusätzliche Dreiecke. Die vorhandenen Materialien und Zeichenaufrufe werden wiederverwendet.

Am profilierten Straßenrand (Weg 600) war der Ursprung des Pflanzenatlas vertauscht. Die Straßenvegetation las die falsche Kachelzeile und stellte die Pflanzen kopfüber dar. Bei einem 33,5 cm hohen Büschel begann die sichtbare Pflanze dadurch 22,2 cm über der Wurzel. Mit dem korrigierten Atlasrechteck beträgt der Abstand an derselben Instanz rund 1 cm. Der Regressionstest prüft für alle 22 Kacheln die Zeile, Wurzel und Spitze. Nachweis mit drei Instanzen: `.cache/bilder/D505/west-karten-nachweis.png`.

Die Fahrt verwendet `tools/mess/hofzufahrt-blicke.json#gerade` bzw. `#west` und jeweils 90 Bilder. Auswertung mit `tools/mess/hofsaumprobe.py <vor> <nach> --ort gerade` bzw. `--ort west`. An der geraden Zufahrt sank der Anteil kurzzeitiger Farbwechsel über acht Kanalwerte am Außenrand von 0,713 % auf 0,653 %. Im 55-cm-Übergangsband sank der mittlere Impuls von 1,415 auf 1,250 Kanalwerte, p95 blieb bei 4. Für die Weststraße sank der Anteil starker Impulse im Band beim diagnostischen Ausblenden der Straßenpflanzen von 0,084 % auf 0,027 %. Die Straßenpflanzen bleiben im Spiel erhalten.

Bei der korrigierten Artzuordnung erzeugte eine steile Alpha-Schwelle an den dünnen Halmen zusätzliche Farbimpulse. Das Straßenpflanzenmaterial übernimmt deshalb die gefilterte Deckung des Scans. Im Übergangsband sank der Anteil starker Impulse mit allen Pflanzen von 0,084 % auf 0,063 %. Direkt am Außenrand stieg er von 0,056 % auf 0,069 %, bei gleichem p95 von 3 Kanalwerten. Die bodenbezogene Messung enthält auch die Parallaxe der Pflanzen. Filmvergleiche: `.cache/bilder/D505/gerade-vergleich.mp4` und `.cache/bilder/D505/west-vergleich.mp4`.

Spielbare 152-m-Route mit 12 erreichten Wegpunkten je Lauf, ohne Aufzeichnung während der Zeitmessung: vorher 47,7 FPS, p95 34,8 ms, Spitze 434,4 ms, 62 Frames über 50 ms; nachher 54,1 FPS, p95 33,2 ms, Spitze 166,7 ms, 20 Frames über 50 ms. Ein gültiges Laufpaar (Nachher zuerst), mit Lastschwankungen. Berichte: `.cache/mess/d505-vor-d/bericht.json`, `.cache/mess/d505-scan/bericht.json`.

## D506 – Halme am Weststraßenrand und Bildausgabe am Hof

Der gemeinsame Grasatlas filtert Farbe in linearem Licht, gewichtet mit der gescannten Deckung. Beide Nutzer des Atlas gewinnen daraus die Blattfarbe nach dem Abtasten zurück. Am Fuß der Straßenbüschel gilt dieselbe Eigenverschattung wie im Grasteppich. Position, Art, Abmessungen und Anzahl der Pflanzen bleiben erhalten. Die Probe mit dünnem weißem Halm vor transparentem Hintergrund prüft den Energieerhalt beim Verkleinern.

D505 und D506 wurden an der Weststraße mit der Kamera `tools/mess/hofzufahrt-blicke.json#west` über dieselben 90 Frames verglichen. Starke Farbimpulse (>8 von 255 gegenüber beiden Nachbarframes nach Projektion auf die Straßenebene) am Außenrand: 0,068 % auf 0,051 %. Im breiteren Übergangsband: 0,069 % auf 0,058 %. p95 jeweils 3 Kanalwerte vor und nach dem Eingriff. Die isolierte Eigenverschattung erreichte 0,035 % am Außenrand, erhielt dort aber noch die schwarzen Farbanteile der alten Filterung. Bewegung des Bewuchses relativ zum Boden und Videokompression gehen in die Messung ein. Bild und Film mit demselben Halm im vergrößerten Ausschnitt: `.cache/bilder/D506/west-vergleich.jpg`, `.cache/bilder/D506/west-vergleich.mp4`.

Beim instrumentierten Ausgangslauf entfielen am Richtungswechsel 159,45 ms der längsten Ausgabelücke (216,66 ms) auf Chromiums ScheduleOverlays. Dabei wurden 0,11 ms eigene Threadzeit gemessen. Kurz zuvor hatte ein Spielbild 186,78 ms GPU-Zeit bei 16 ms Rendercallback. Die Zeitspuren überlappen sich.

Eine spätere Zeichenreihenfolge des Himmels wurde im selben HDR-Ziel in drei Blickrichtungen am Hof verglichen. Bei abwechselnd früher/später Zeichnung gab es keinen konsistenten GPU-Vorteil. Die Änderung wurde verworfen. In der instrumentierten Versuchsvariante trat unter paralleler Rechnerlast eine Ausgabelücke von 1.233 ms auf; reguläre Vergleichsläufe werden ohne Trace gemessen.

Das zusätzliche CPU-Profil verortete einen 102-ms-Frame bei (1392,83 / 410,93). Rund 39 ms entfielen auf die Auswahl der Umgebungskacheln, rund 11 ms auf die Gruppierung der Fernobjekte. In einem benachbarten 135-ms-Frame waren rund 109 ms als inaktiv erfasst. Einzelne Ausgabelücken können folglich mehr als eine Ursache haben. Rohdaten: `.cache/mess/d506-b-cpu/bericht.json`.

Für den Fernanker indexiert die Spielszene stationäre Prop-Kacheln in 256-m-Zellen. Die Kandidaten behalten ihre Quellreihenfolge; Sichtweite, Radius und Detailstufe werden anschließend nach denselben Regeln ausgewertet. Fernobjekte derselben Variantenfolge teilen sich die Gruppensuche. Ein isolierter V8-Vergleich mit 32.000 synthetischen Kacheln und 192.000 Instanzen ergab 1,43 → 0,46 ms Median und 4,76 → 1,74 ms p95 für Auswahl und Gruppierung zusammen. Alle 40 Anker lieferten identische Listen. Die 63 Prop-Assertions enthalten Randfälle für Koordinaten, Sichtweiten, Radien und die Reihenfolge gemischter Varianten.

Der ergänzende Vergleich mit den Ortsdaten des Werkzeugs `tools/lastcheck.ts` (Œntal, 315.744 Instanzen in 61.519 Kacheln) lieferte für beide Implementierungen an allen 40 Positionen dieselben Listen. Median 3,564 → 1,534 ms, p95 6,808 → 4,354 ms. Das sind CPU-Zeiten für Auswahl und Gruppierung. Messung: `.cache/bilder/D506/ortsbank.log`.

Spielbare 152-m-Route ohne Aufnahme oder Profiler (je zwölf Wegpunkte): mit korrigiertem Gras vor dem Index 50,8 / 51,2 FPS, p95 33,7 / 33,7 ms, 47 / 33 Frames über 50 ms, Spitzen 350,1 / 183,2 ms. Mit Index 48,2 / 56,9 FPS, p95 34,1 / 18,6 ms, 49 / 9 Frames über 50 ms, Spitzen 334,2 / 166,7 ms. Berichte: `.cache/mess/d506-final1/bericht.json`, `.cache/mess/d506-final2/bericht.json`, `.cache/mess/d506-index1/bericht.json`, `.cache/mess/d506-index2/bericht.json`. Die Rechnerlast schwankte während der Serie. Ein weiterer D505-Lauf mit Abbruch vor Wegpunkt 7 wurde ausgeschlossen. Die 60-FPS-Marke ist offen.

Im separaten Trace mit dem endgültigen Stand sank beim Richtungswechsel die GPU-p95 von 32,96 auf 29,74 ms (Spitze 186,78 → 98,74 ms); die Ausgabe-p95 sank von 33,33 auf 16,67 ms (Spitze 216,66 → 83,33 ms). Ein unabhängiges CPU-Profil erfasste am selben Ort weiterhin ein 200-ms-Bild mit 191,5 ms inaktiver CPU-Zeit. Der Gesamthänger ist damit weiterhin offen. Belege: `.cache/mess/d506-index-ausgabe/bericht.json`, `.cache/mess/d506-index-cpu/bericht.json`.

## D507 – GPU-Puffer und Bildausgabe am Hof

Der CPU-Profiler zeichnet zusätzlich zu Übertragungen ab 256 KiB kleine Pufferaufrufe mit mindestens 2 ms Wandzeit auf. Ein abgebrochener Diagnoselauf erfasste am Hofanfang 29,4 ms für einen Baumindex von 18.996 Byte, 23,3 ms für einen Farn-Positionspuffer von 59.760 Byte und 19,5 ms für einen Blattindex von 80.640 Byte. Das sind Aufrufzeiten einschließlich möglicher Wartezeit; die Übertragungsgröße allein erklärt sie nicht. Der Lauf endete vor Wegpunkt 1 und zählt nicht als FPS-Referenz.

Nach dem Erzeugen teilen die EZ-Baumvarianten Indexpuffer, wenn Datentyp, Länge und alle Indizes übereinstimmen. Vertexdaten, Draw-Reihenfolge, LOD und Schatten bleiben gleich. Bei den 16 generierten Nahvarianten sinkt die Anzahl der unterschiedlichen Indexpuffer von 32 auf 9 und ihr Umfang von 1.701.912 auf 454.932 Byte. Der Nachweis gilt für die Nahstufe; im Spiel wird die Prüfung auch auf die weiteren Stufen angewendet. Die Tests unterscheiden unter anderem gleiche Listen, umsortierte Dreiecke und unterschiedliche Indextypen.

Ein alternativer AO-Shader ergab an der Hofkamera bei 960 × 540 über alle 518.400 RGBA-HDR-Pixel dasselbe Ergebnis. Die mediane GPU-Zeit des isolierten Kompositionspasses lag bei 3,913 ms vorher und 3,894 ms nachher, 16 Proben je Variante. Der geringe Unterschied rechtfertigte die zusätzliche Shader-Komplexität nicht. Der reguläre Shader bleibt bestehen.

Die Bildausgabespur von D506 zeigt bei den beiden 83,33-ms-Lücken eine volle Warteschlange mit 2/2 offenen Präsentationen und acht Overlay-Kandidaten. Kurz davor gemessene GPU-Bilder dauerten 98,7 bzw. 97,2 ms bei Rendercallbacks von 11,3 bzw. 9,1 ms. Die verschiedenen Uhren belegen keine alleinige Ursache im Compositor. Eine isolierte Änderung der HUD-Anker von fixed auf absolute ergab an der festgehaltenen Kamera 0 abweichende Pixel, gleiche Trefferflächen und ein funktionierendes Menü. Auf dem gemessenen Routenteilstück meldete Chromium weiterhin acht Overlay-Kandidaten in allen 552 erfassten Aufrufen. Die Layoutänderung wurde verworfen. Der Diagnoselauf endete vor Wegpunkt 6 und wurde aus der Leistungswertung ausgeschlossen.

Auf der uninstrumentierten 152-m-Route erreichten alle fünf gewerteten Fahrten zwölf Wegpunkte. D506-Vergleichsläufe 1/2/3: 55,6 / 42,3 / 54,8 FPS, p95 32,3 / 49,9 / 32,1 ms, Spitzen 199,8 / 501,6 / 251,8 ms und 6 / 74 / 17 Frames über 50 ms. Während des zweiten Vergleichslaufs wurde parallel gebaut. D507 mit gemeinsamen Indexdaten: 48,8 / 55,6 FPS, p95 34,7 / 31,9 ms, Spitzen 398,1 / 148,8 ms und 46 / 13 Frames über 50 ms. Innerhalb von 6 m um den Hofschwenk lagen die regulären D507-Spitzen bei 133,1 / 148,8 ms. Eine stabile Verbesserung der Bildrate ist mit dieser Serie nicht belegt. Bildvergleich bei identischer Kamera und Tageszeit: `.cache/bilder/D507/west-vergleich.mp4`, `.cache/bilder/D507/west-vergleich.jpg`. Die starken Farbimpulse an der äußersten Wiesenkante lagen bei 0,054 % vorher und 0,055 % nachher, p95 bei beiden 3/255.

Im separaten D507-Ausgabelauf lag am Hofschwenk die GPU-p95 bei 33,01 ms (Spitze 377,15 ms); Ausgabe-p95 66,66 ms (Spitze 416,65 ms). Die Abfrage mit 377,15 ms GPU-Zeit gehörte zu einem Callback von 14,5 ms. Chromium meldete innerhalb der langen Ausgabelücke dreimal zwei von zwei belegten Präsentationsplätzen, dabei überlappten 355,11 ms mit ScheduleOverlays (0,22 ms eigene Threadzeit). `tools/mess/hofausgabe.mjs` ordnet solche Meldungen samt Belegung den jeweiligen Intervallen im Bericht zu. Der separate CPU-Lauf zeigte am selben Ort sowohl einen 251,6-ms-Frame mit 231,4 ms als inaktiv gemessenem Hauptthread als auch einen 234,9-ms-Frame, in dem 152,2 ms auf `buendleFernProps` entfielen. Berichte unter `.cache/mess/d507-neuspur/bericht.json` und `.cache/mess/d507-neupuffer/bericht.json`.

Im ergänzenden Lauf mit einzelnen GPU-Abfragen je Renderdurchgang lagen innerhalb von 6 m um den Hofschwenk 160 Bildgruppen. Der Weltpass lag bei 26,0 ms Median und 79,8 ms Spitze. Die nachfolgenden Vollbildpässe lagen einzeln bei höchstens 13,6 ms. Der Weltpass zeigte damit den größten Ausschlag dieser Messung. Diese zusätzliche Instrumentierung beeinflusst die GPU-Zeit, die Einzelabfragen sind kein Ersatz für den separaten Bildzeitlauf. Rohdaten: `.cache/mess/d507-paesse/passzeiten.json`.

## D508 – Zielprozess für die Spielkarte

Das Ortsinventar zählt 49 belegte Orts- und Flächenziele. Vier haben ein spielbares Profil. Die Akte des Stauwehrs übernimmt die Stegkamera der gespeicherten D162-Szene. Der Einfirsthof 708 verwendet die Hausstudie D373 und die Kamera aus D487. Die Studienbeleuchtung des Hauses gehört zur festen Vergleichsansicht. Bei der Begehung gilt das Tageslicht des Spiels. Im Inventar sind D378 und D397 als Freigaben der jeweiligen Zielbilder belegt. Für die Übertragung zählen der Bildvergleich und die Messfahrt gesondert.

Die Serie verwendet zwei Wiederholungen je Ort bei 1440 × 900 und DPR 1, mit 15 s Vorlauf nach der Ladeanzeige. Die Milbinger Zufahrt folgt den Wegpunkten der Akte. Die übrigen Läufe verwenden zwölf Sekunden Vorwärtsbewegung ab dem angegebenen Start. Die 152-m-Hofweststrecke ist weiter Teil der bisherigen fünfteiligen Runde. Vergleichsbilder und Filme entstehen in eigenen Läufen.

| Spielort | FPS Lauf 1 / 2 | p95 in ms, Lauf 1 / 2 | Bilder über 50 ms, Lauf 1 / 2 |
| --- | ---: | ---: | ---: |
| Hof 708 | 49,6 / 38,2 | 33,9 / 51,9 | 6 / 27 |
| Milbinger Zufahrt | 34,3 / 41,5 | 50,0 / 34,7 | 10 / 1 |
| Felsmulde | 44,1 / 41,9 | 33,5 / 48,3 | 9 / 23 |
| Stauwehr | 23,1 / 23,7 | 52,0 / 65,9 | 61 / 56 |

Kein Lauf erreichte 60 FPS. Die Auswertung der freien Läufe berücksichtigt nur Intervalle zwischen zwei tatsächlichen Bildzeitstempeln. Der erste Zeitstempel liegt teils vor dem Aufruf des Beobachters. Die zusammengeführten Messwerte liegen in `.cache/bilder/D508/bildzeiten.json`, die ursprünglichen Zeitstempel in `.cache/mess/d508-zielorte-*/bericht.json` und `.cache/mess/d508-hof-*/bericht.json`. Der Hof wurde nach Aufnahme seiner Akte auf dem nachgebauten Produktionsbuild separat wiederholt.

Die Vergleiche `.cache/bilder/D508/haus-vergleich.jpg` und `.cache/bilder/D508/steg-vergleich.jpg` zeigen jeweils links die Blender-Vorlage und rechts die Spielkamera. Am Haus stimmen die großen Bauformen überein. Im Spiel fallen der sehr helle Sockel, das gleichmäßig dunkle Dach und die harte Grenze an der Wiese auf. Am Stauwehr verdeckt das später ausgebaute Schieberhaus große Teile des früheren Uferblicks. Die sechs bestandenen von sieben Standbild-Kennzahlen bilden diesen Umbau kaum ab. Die getrennte zwölfsekündige Fahrt `.cache/bilder/D508/stauwehr-vergleich.mp4` vergleicht den bisherigen Einstieg und das Ortsprofil. Die eigene Hausfahrt liegt in `.cache/mess/d508-haus/fahrt.mp4`.

Am Hof bestehen fünf der sieben Kennzahlen. Mittlere Helligkeit 0,32 in beiden Ansichten, dunkle Fläche 31,7 % im Ziel und 43,2 % im Spiel, Himmelsfläche 14,6 % gegenüber 23,1 %. Das spricht für eine gezielte Prüfung von Hofkulisse, Materialantwort und lokalem Schatten. Ein globales Aufhellen würde auch den bereits sehr hellen Sockel verschieben.

Im separaten Hof-Regressionslauf bei 960 × 540 erreichten beide Fahrten alle zwölf Wegpunkte der 152-m-Strecke. Lauf 1 lag bei 51,0 FPS, p95 33,4 ms und 39 Bildern über 50 ms. Lauf 2 lag bei 55,0 FPS, p95 33,1 ms und zehn Bildern über 50 ms. Die Spitzen betrugen 650,0 und 133,2 ms. Einzelberichte unter `.cache/mess/hoftest-1795894118821-1/` und `.cache/mess/hoftest-1795894118821-2/`.

## D509 – Einfirsthof 708 im Bildvergleich

Referenz ist die D373-Ansicht des Wohngiebels. Im Spiel moduliert dieselbe metrische Scankachel jetzt auch Feuchtigkeit und Bodenschmutz am unteren Putz und Stein. Ihre Höhe bezieht sich auf das Hausplanum in Metern. Frei bewittertes Holz und bereichsweise patinierte Ziegel behalten ihre gebackenen Grundfarben. Neben dem Trittweg mischt das vorhandene Scanrelief organische Streu in die Wiese. Die Gehfläche und die Höhe für den Fußkontakt bleiben erhalten.

Drei große Laubbäume und fünf Junggehölze belegen Standorte aus der Gestaltung der Blender-Vorlage. Vier weitere Kandidaten liegen in Freihalteflächen. Die gespiegelte Hausachse legt ihre Lage in der Spielkarte fest. Es handelt sich um eine gestalterische Rekonstruktion. Der vermessene Gebäudegrundriss und die freie Laufstrecke blieben erhalten. Die Sonne der Vorlage steht im Weltsystem bei 195° Azimut und 14° Höhe.

Der Vergleich unter `.cache/bilder/D509/hof708-vergleich.jpg` zeigt D373, den D508-Spielstand und D509 bei gleicher fester Kamera. Die Himmelsfläche ging von 23,1 auf 21,8 % zurück (Vorlage 14,6 %), die Sättigung stieg von 0,29 auf 0,30 (Vorlage 0,35). Die dunklen Flächen nahmen von 43,2 auf 43,9 % zu (Vorlage 31,7 %). Fünf von sieben Kennzahlen liegen innerhalb der Toleranz. Die Vergleichsaufnahme zeigt 1.686.335 Dreiecke gegenüber 1.655.480 in D508.

M1, 1440 × 900, DPR 1, dieselbe Gehstrecke ab 189/231 bei −94°, jeweils zwei Läufe ohne Aufnahme. Vorher 23,0 / 45,4 FPS bei p95 133,4 / 34,7 ms, nachher 44,1 / 48,7 FPS bei p95 34,7 / 34,0 ms. Der erste Basislauf hatte eine Spitze von 1.551,4 ms. Die Messungen belegen keine belastbare Beschleunigung. D509 hat weiterhin 15 / 4 Bilder über 50 ms und Spitzen von 233,5 / 251,0 ms. Einzelberichte in `.cache/mess/d509-hof-basis/` und `.cache/mess/d509-hofgehoelz/`. Separater Bewegungsvergleich unter `.cache/bilder/D509/hof708-bewegung.mp4` mit normaler Spielkamera, zwölf Sekunden ab Tastendruck. Die historischen Kamera- und Bewegungsaufnahmen von D508 dienen als Vorher-Ansicht.

Das Video ist am Tastendruck synchronisiert. Im späteren Verlauf erreicht die neue Aufnahme die Hauskante früher, die freie Kamera zeigt am Ende einen anderen Ausschnitt. Für den Materialvergleich bei identischem Blick zählt das feste Bildpaar.

## D510 – Richtungswechsel am Trittweg

Auf einem Produktionsbuild jeweils `MESS_URL=http://127.0.0.1:<port> node tools/mess/stofflauf.mjs <neuer-ordner> hofwende nachher` und denselben Aufruf mit `vorher` ausführen. In diesem A/B bezeichnet „vorher“ die Kontrolle mit ausgeschaltetem Kleiderfall im selben Build. Die normale Kamera folgt der Spielerin ab 199,51 / 232,85 m entlang der Trittspur. Bilder im Abstand von 40 ms, W ab Bild 12, zusätzlich Shift ab Bild 31, Wechsel von W auf D ab Bild 48, alle Tasten los ab Bild 65. Die Uhr dient dem Posevergleich und liefert keine Echtzeit-Bildrate.

Die Sonde misst jeden zugeordneten Stiefelvertex nach Skinning gegen die im Spiel verwendete Höhenabfrage von `trittflaeche(feld)`. Im Kontaktband von ±6 mm misst sie zwischen zwei Bildern den kleinsten Horizontalversatz desselben bodennah bleibenden Vertex. Das ist eine Untergrenze des Versatzes dieser Punkte, keine Messung der mechanischen Belastung. Für den Stoff wird je Morphform die Spitze mit maximaler lokaler Auslenkung ausgewählt. Deren größte aktuelle Abweichung gegenüber derselben geskinnten Pose ohne den Stoffversatz steht in `saumCm`.

Am Wechsel bei 1,92 s betrug der horizontale Versatz rechts 56,5 cm mit und 38,5 cm ohne Kleiderfall. Über die gesamte aktive Aufnahme sank die tiefste gemessene Stiefelstelle höchstens 0,41 mm ein. Der Saum erreichte 6,93 cm, beim ersten Bild nach dem Loslassen 4,51 cm und nach weiteren 0,48 s nur noch 0,048 cm. Beide Läufe endeten ohne Browserfehler. Normale Spielkamera unter `.cache/bilder/D510/aktiv/stoff.mp4`, beschrifteter Detailvergleich in halber Geschwindigkeit unter `.cache/bilder/D510/wende-vergleich.mp4`. Die Einzelberichte liegen in `.cache/bilder/D510/aktiv/` und `.cache/bilder/D510/kontrolle/`.

## D511 – Sprintwende und Bremsweg am Hof

Gleiche D510-Eingaben ab dem Trittweg bei Hof 708, normale Spielkamera, 122 Posen im 40-ms-Abstand, Kleiderfall in beiden Fassungen aktiv. Vorher zwei Aufnahmen des D510-Produktionsbuilds, nachher zwei des überarbeiteten Builds. Die bodennahe Hautstelle zählt, wenn sie in beiden aufeinanderfolgenden Bildern innerhalb von ±6 mm der Trittfläche liegt. Angegeben ist je Intervall der kleinste Versatz solcher Punkte eines Stiefels, dann das Maximum über beide Füße und alle auswertbaren Intervalle der Phase. Werte je Lauf, keine Messung von Bodenkräften.

| Phase | Vorher, größter Versatz in cm | Nachher, größter Versatz in cm |
| --- | ---: | ---: |
| Richtungswechsel (Bilder 48–64) | 56,5 / 57,2 | 2,3 / 3,3 |
| Ab Loslassen bis Aufnahmeende (65–121) | 7,2 / 14,8 | 6,9 / 6,0 |

Bei ausgeschwenkter Laufrichtung folgt die Hüfte der bereits geglätteten Bahn. Die horizontale Fußbindung des menschlichen Rigs hält Ferse oder Ballen entsprechend der Clipstellung. Die Reichweitengrenze beträgt weiter 10 cm. Die Schrittphase folgt der tatsächlich zurückgelegten Strecke einschließlich Kollisionsbegrenzung.

Die Regel für den freien Sprint begrenzt die horizontale Geschwindigkeitsänderung bei Antritt und Abbremsen auf je 18 m/s². Das sind Spielabstimmungen für eine zügige Reaktion. Aus 8,5 m/s läuft die Spielerin nach dem Loslassen auf dieser Strecke rund 1,94 m aus. Der dokumentierte Geradeaus-Höchstwert bleibt gleich. Separate Fortbewegungszustände und Kampfsteuerung benutzen die freie Sprintregel nicht. Die niedrigste Stiefelstelle drang vor der Änderung höchstens 0,7 mm ein, danach 1,4 mm. Restverschiebung beim Einpendeln in den Stand bleibt im Film sichtbar.

Bewegungsvergleich in halber Geschwindigkeit: `.cache/bilder/D511/hofwende-vergleich.mp4`. Normale Spielkamera: `.cache/bilder/D511/halt/stoff.mp4`. Quelle der Zahlen: `.cache/bilder/D510/aktiv/bericht.json` und `.cache/bilder/D511/{basis2,halt,halt2}/bericht.json`. Die frühere Versuchsfassung mit schnellerer Bremsung ist nicht der übernommene Stand.

## D512 – Letzter Bremsschritt am Hof

Am Trittweg von Hof 708 nutzt die Spielerin beim Auslaufen des freien Sprints den vorhandenen Clip `Koerper_Abstoppen`. Er stammt aus einem Laufschritt mit rund 4,2 m/s und 0,5 s Bremsdauer. Die Laufzeit ordnet seine Pose über den verbleibenden Bremsweg zu. Zu Beginn des Sprints reicht der Clipweg nicht für den gesamten Halt aus. Die laufende Gangmischung führt deshalb bis zum passenden Einstieg. Beim Aufsetzen korrigiert die Bein-IK die horizontale Bewegung am tiefsten Stiefelpunkt. Beim Abheben gibt sie den Fuß frei. Der freie Stand lässt die Gangphase ruhen. Ein neuer Test am Originalstiefel prüft eine seitliche Störung von 4 cm, den freien Schwungfuß und das Lösen des Kontakts.

Gleiche Eingaben, Kamerasteuerung, Gelände und 40-ms-Abtastung wie D511, Kleiderfall aktiv. Für jede Phase zählt der größte unter D510 definierte Sohlenversatz über beide Füße. Ein fehlender gemeinsamer Bodenkontakt liefert keinen Messwert.

| Messgröße | D511, zwei Läufe | D512, drei Läufe |
| --- | ---: | ---: |
| Halt bis Aufnahmeende, größter Versatz pro 40 ms | 69,5 / 60,0 mm | 14,2 / 10,6 / 10,6 mm |
| Halt, p95 der messbaren Fußkontakte | 34,1 / 16,8 mm | 10,0 / 7,1 / 7,1 mm |
| Wende, größter Versatz pro 40 ms | 23,3 / 33,4 mm | 15,9 / 44,4 / 44,4 mm |
| Größtes Einsinken über die gesamte Aufnahme | 1,32 / 1,41 mm | 2,03 / 1,29 / 1,29 mm |
| Auslauf ab Loslassen, horizontale Entfernung | 1,94 / 1,94 m | 1,94 / 1,94 / 1,94 m |

Die Wende liefert nur sechs bis acht auswertbare Fußintervalle je Lauf. Ihr schlechtester Wert liegt rund 11 mm über D511. Der Saum erreicht in allen Aufnahmen rund 6 cm. Die festen Aufnahmeschritte dienen der Posenmessung.

Zeitlupenvergleich mit Spielkamera und Fußdetail unter `.cache/bilder/D512/clip-vergleich.mp4`, Einzelbild bei 280 ms unter `.cache/bilder/D512/clip-vergleich.jpg`. Der alte Lauf zieht nach Bild 73 in die Nahkamera. Die Kontaktsonde erfasst die Stiefel auch bei Verdeckung und außerhalb des Bildausschnitts. Die vollständigen Aufnahmen und Rohberichte liegen unter `.cache/bilder/D511/{halt,halt2}/` und `.cache/bilder/D512/{clip,clip2,clip3}/`. Die Varianten `halt`, `sohle`, `phase`, `tritt` und `ferse` unter D512 waren Zwischenversuche. Die kürzere Überblendung in `ferse` ergab in einer Wiederholung 119,8 mm.

Der separate Hof-Test auf der 152-m-Route ohne parallele Aufnahme bestand auf dem M1 in beiden Läufen. Er maß 59,07 / 59,09 FPS, p95 18,5 / 18,4 ms, Spitzen von 35,1 / 34,0 ms und jeweils null Bilder über 50 ms. Berichte unter `.cache/mess/hoftest-1795899810364{,-1,-2}/`. Der erste Gesamtprüflauf während paralleler Bildaufnahme hatte das Bildzeittor verfehlt.

## D513 – Stützfuß in der Sprintkurve

Beim 90°-Wechsel am Trittweg von Hof 708 rutschte der rechte Stiefel vier Messbilder nach dem Tastenumgriff, als seine Sohle abrollte. Im freien Sprint mit einer Änderung der Laufrichtung verwendet die Fußsetzung jetzt die Sohlenpunkte, die in aufeinanderfolgenden Posen gemeinsam tragen. Aus ihren Weltpositionen und Geländeabständen folgt die horizontale Korrektur des Beins. Die Sonde zur unabhängigen Auswertung verwendet weiterhin alle Stiefelvertices und die Kontakttoleranz von ±6 mm. Der Originalmodelltest prüft Kurvenstütze, Schwungbein, Flugphase und anschließendes Bremsen.

Drei Läufe mit der normalen Kamera und den D512-Eingaben, je 122 Bilder mit 40 ms Abstand. Im mittleren Lauf verschiebt `MESS_EINGABEVERSATZ_MS=8` den Beginn der Eingabefolge gegenüber dem Animationstakt. Zum Vergleich dienen die D512-Aufnahmen mit passendem Bewegungsverlauf. Die größte horizontale Abweichung der gemessenen Figurposition im jeweiligen Paar beträgt rund 1,3 mm.

| Größter Versatz gemeinsam bodennaher Stiefelpunkte je 40 ms | D512 | D513 |
| --- | ---: | ---: |
| Kurve, erste Aufnahme | 15,9 mm | 13,2 mm |
| Kurve, zweite Aufnahme | 44,4 mm | 18,1 mm |
| Kurve, dritte Aufnahme | 15,9 mm | 13,2 mm |
| Halt bis Aufnahmeende | 14,2 / 10,6 / 14,2 mm | 14,2 / 10,6 / 14,2 mm |

Die drei Kurven lieferten je 7 / 8 / 7 auswertbare Fußintervalle. Im zweiten Paar sank der rechte Versatz in Bild 52 von 44,4 auf 1,8 mm und der linke in Bild 59 von 24,5 auf 12,7 mm. Das größte Einsinken über die gesamte Aufnahme betrug zuvor und danach 2,03 / 1,29 / 2,03 mm. Bremsweg rund 1,94 m, maximale Saumauslenkung rund 6 cm. Alle Aufnahmen ohne Browserfehler.

Vergleich in Bewegung und beschriftetes Bildpaar unter `.cache/bilder/D513/wende-vergleich.mp4` und `.cache/bilder/D513/wende-vergleich.jpg`. D512-Vergleichsläufe `.cache/bilder/D512/{clip,clip3}/`, aktueller Stand `.cache/bilder/D513/{band1,band2,band3}/`. Die vorherigen Versuche unter `kurve*` und `rolle*` verwenden andere Fußbindungen.

Der M1-Hoftest im Gesamtgate ergab im ersten Durchlauf 53,1 FPS, p95 33,4 ms, Maximum 183,3 ms und 21 Bilder über 50 ms. Die zweite Fahrt brach vor Wegpunkt 6 ab. Beim direkten Nachlauf über alle zwölf Wegpunkte lieferte D512 51,7 FPS, p95 33,5 ms und 38 Bilder über 50 ms. D513 erreichte 57,4 FPS, p95 18,7 ms und zwei Bilder über 50 ms (Spitze 81,6 ms). Einzelmessungen bei schwankender Rechnerlast belegen keinen Geschwindigkeitsgewinn. Die 60-FPS-Vorgabe bleibt offen. Berichte unter `.cache/mess/d513-zeit-basis/`, `.cache/mess/d513-zeit-aktuell/` und `.cache/mess/hoftest-1795900592422/`.

## D514 – Hofwende und Grasringe

Beim abgebrochenen D513-Lauf vor Wegpunkt 6 vergingen 1366,3 ms zwischen zwei Bildern. Die Spielerin bewegte sich beim nächsten Update um 0,42 m. Das entspricht bei 4,2 m/s genau der maximalen Simulationsschrittweite von 100 ms. Der Routenbeobachter wertet das 900-ms-Fenster für Gehfortschritt jetzt in simulierter Gehzeit aus. Bildzeiten und die Frist von 65 Sekunden verwenden weiterhin die volle verstrichene Zeit. Der Regressionstest in `tests/hofwertung.test.mjs` spielt sowohl die Pause mit anschließendem Weiterlaufen als auch eine tatsächliche Blockade durch.

Der Grasrenderer kürzt am Ende eines Instanzpuffers ganze Reihen, deren gesamte mögliche Halmfläche außerhalb des aktiven Rings oder in seinem inneren Loch liegt. Die verbleibenden Halme behalten ihre Positionen, Reihenfolge und Materialien. An 2080 gespeicherten D513-Positionen ergab die geometrische Gegenprüfung auf einer vollständig begrünten Testfläche vor Kamera-Culling 0,77 / 3,56 / 2,52 Prozent weniger eingereichte Instanzen im nahen / mittleren / fernen Ring. Einzelheiten unter `.cache/halm514/ergebnis.log`.

Dieselbe 152-m-Route mit normaler Spielkamera, 960 × 540, DPR 1 und fester Tageszeit auf dem M1. Alle zwölf Wegpunkte erreicht. Filmaufnahme und GPU-Profil liefen jeweils separat.

| Fahrt | FPS | p95 | Spitze | Bilder über 50 ms |
| --- | ---: | ---: | ---: | ---: |
| D513 vor dem Umbau | 56,84 | 18,7 ms | 131,4 ms | 3 |
| D514 | 58,57 | 18,5 ms | 49,2 ms | 0 |
| D514 Wiederholung | 58,01 | 18,5 ms | 34,9 ms | 0 |

Berichte unter `.cache/mess/d514-vorher/` und `.cache/mess/d514-nachher-{1,2}/`. Die Bildrate schwankt mit der Rechnerlast. Die beiden Fahrten erreichen das 60-FPS-Ziel noch nicht.

In der gesondert instrumentierten Hofwende sank GPU-p95 von 33,17 auf 28,22 ms (Spitze 68,00 auf 29,81 ms). Bei der Bildausgabe durch Chromium sank p95 von 33,33 auf 16,67 ms (Spitze 66,66 auf 33,33 ms). Im längsten vorherigen Ausgabeintervall entfielen 26,89 ms auf die Übergabe an den Compositor. GPU-Arbeit und Ausgabe überlappen. Die Ursache der einmaligen D513-Pause von 1366,3 ms lässt sich aus diesen separaten Aufzeichnungen nicht bestimmen. Profile unter `.cache/mess/d514-ausgabe-{vorher,nachher}/`.

Die kontrollierte Sprintwende mit 122 Posen bestätigt D513/band1. Größter Stützfußversatz in der Kurve 13,2 mm, beim Halt 14,22 mm, maximales Einsinken 2,03 mm, Bremsweg 1,943 m. Die Fußsonde meldet keine Browserfehler. Bericht unter `.cache/bilder/D514/fuss/bericht.json`. Der Vorher/Nachher-Film zeigt acht Sekunden der normalen Spielkamera, links D513, rechts D514, synchronisiert an Wegpunkt 6. Vergleich und Standbild unter `.cache/bilder/D514/hofwende-vergleich.mp4` und `.cache/bilder/D514/hofwende-vergleich.jpg`. Vollständige Echtzeitaufnahmen unter `.cache/mess/d514-film-{vorher,nachher}/fahrt.mp4`.

Die zwei zusätzlichen Fahrten des automatischen Hof-Tests erreichten 59,12 / 58,90 FPS bei 18,5 / 18,3 ms p95, 34,8 / 35,1 ms Spitze und jeweils null Bildern über 50 ms. Bericht unter `.cache/mess/hoftest-1795902429584/ergebnis.json`. Der Regressionstest `tests/grasreihen.test.mjs` prüft im normalen Testlauf alle drei Instanzringe bei kleinen Bewegungen und größeren Ortswechseln.

## D515 – Verwilderte Hausgärten und Einfahrten am Milbinger Weg

Die Lage der vier Gartensäume an den Häusern 506, 509, 511 und 513 beruht auf der in `content/milbinger-substanz.json` hinterlegten DOP20-Auswertung. Lage, Breite und Tiefe der vier Zufahrten stammen aus dem Straßenprofil in `content/regions/oental.json`. Für die Kieszufahrt ist ein Spurabstand von 1,54 m hinterlegt. Nutzung als ehemalige Beete, Rankhilfen, Alter und Bewuchs sind gestaltete Verfallsannahmen.

Haus 506 hat ein verwittertes Bohnenzelt, Haus 509 ein beranktes Spalier, Haus 511 zwei morsche Stummel und Haus 513 einen eingebrochenen Lattenrahmen. Die niedrigen Erdrücken schließen am Rand unter der Geländeoberfläche ab. Die vier Beete teilen sich einen statischen Puffer mit 12.044 Dreiecken. Brombeerbögen und Farne wachsen über einzelne Brettlücken. Die 1.216 begehbaren Erddreiecke sind bei der gemeinsamen Trittfläche der Figuren angemeldet. Die Höhe am Testpunkt stimmt auf 0,1 mm mit dem Strahltest am gezeichneten Beetboden überein. Für die Beeterde wird die vorhandene Waldbodentextur mitbenutzt. In den vier Einfahrten sitzen insgesamt 353 zusätzliche Horste in vorhandenen Instanzgruppen. Der Bewuchs kommt von den Flanken und wächst am hinteren Abschluss zwischen den Radspuren ein. Gehweg und Radspuren bleiben frei. Die drei Zufahrten ohne belegte Kiesoberfläche behalten ihren bisherigen Belag.

Die Kamerafahrten sind in `tools/mess/weststrasse-blicke.json` unter `beet`, `garten509`, `garten`, `zufahrt` und `einfahrt` reproduzierbar. Jede Paarung verwendet denselben Start, denselben Sonnenstand, 56° Bildwinkel und 70 Bilder in Schritten von 40 ms.

Fünf fehlerfreie Bildpaare, je 70 Bilder vorher und nachher. Der 14-sekündige Vergleich aus der Spielszene liegt unter `.cache/bilder/D515/gaerten-und-einfahrten.mp4`. Einzelbilder bei gleicher Kamerastelle unter `.cache/bilder/D515/beet-vergleich.jpg` und `.cache/bilder/D515/zufahrt-vergleich.jpg`. Das Beetbild zeigt die Gartenseite des Spaliers, die Zufahrtsprobe die frühere fast durchgehend graue Fläche bei Station 80,7–84,7 m.

152-m-Route auf dem M1 bei 960 × 540, DPR 1, ohne parallele Bildaufnahme. D514 im heutigen Referenzlauf: 57,50 FPS, p95 18,6 ms, Maximum 150,7 ms, zwei Bilder über 50 ms. D515 in den beiden automatischen Fahrten: 58,68 / 58,46 FPS, p95 18,4 / 18,5 ms, Maximum 66,5 / 66,0 ms, jeweils ein Bild über 50 ms. Das 60-FPS-Ziel ist weiterhin offen. Messberichte unter `.cache/mess/d515-vorher/bericht.json` und `.cache/mess/hoftest-1795930200272/ergebnis.json`.

## D516 – Gartenbewuchs, Hausabfluss und Strömung am Stauwehr

Gartenaufnahmen mit denselben Kameras wie D515 (`tools/mess/weststrasse-blicke.json`, `beet` und `garten`). Die Wasserproben in `tools/mess/wasser-blicke.json` verwenden `ortsblick.mjs`. Der Wehrblick bleibt in der zweiten Hälfte der Fahrt stehen, damit sich die Wasserbewegung vom Kameraschwenk unterscheiden lässt.

In vier Beeten bilden Ampferrosetten Gruppen mit jüngeren Ausläufern. Alte Blätter bleiben an den gebrochenen Beeträndern liegen, die Bretter sind oben ausgebleicht und unten dunkler. Das gemeinsame Gartenmesh wächst von 12.044 auf 15.404 Dreiecke bei einem Zeichenaufruf. Boden und Trittgeometrie der Beete bleiben deckungsgleich. Die Artenwahl und Verteilung sind Annahmen zur Verbrachung.

Haus 506: 12,4 m Lauflänge, 0,64 m Gefälle vom Rohr zum Straßenrand. Unter der Muffe ist die Geländemulde maximal 15,8 cm eingetieft, im Lauf etwa 9 cm. Am flachen Ende beträgt die Ablagerung 1,5–2,9 cm. Die zusätzliche Nahgeometrie betrifft eine Terrainkachel (+2.898 Dreiecke). Wasser sammelt sich bis zur modellierten Überlaufhöhe, maximal 5,4 cm tief. Tropfen und Wasserfläche nutzen einen örtlichen Zeichenaufruf. Die Szene zeigt den Nachlauf nach Nässe, die Rinnenform ist vorberechnet. Im Test stimmen Trittfläche und Strahltest auf maximal 0,003 mm überein.

Am Stauwehr kommen Lage und Größe der zwei angeströmten Blöcke aus der gebauten Geometrie, die Fließrichtung aus den örtlichen Bachsegmenten. Die beiden anderen Blöcke stehen auf trockenem Grund. Bugwelle und Nachlauf beeinflussen im bestehenden Wasserpass die Oberflächennormale und die Reflexion. Ein Ortsfenster begrenzt die zusätzlichen Wellenberechnungen auf den Bereich um die Blöcke.

Der Vergleich unter `.cache/bilder/D516/garten-und-wasser.mp4` umfasst 468 Spielbilder je Stand, 18,72 Sekunden bei 25 Bildern/s. Alle sechs Kamerapaare stimmen in ihren Aufnahmeparametern überein und haben keine protokollierten Browserfehler. Garten und Fallrohr sind zusätzlich als `beet-vergleich.jpg` und `kolk-vergleich.jpg` im selben Ordner abgelegt. Für die Nahaufnahme der Mulde steht die Kamera still.

Bei 1440 × 900 und DPR 1 ergab die Stauwehr-Ortsprobe auf dem M1 vor dem Umbau 20,22 FPS, p95 81,7 ms, 80 Bilder über 50 ms. Der endgültige Stand erreichte 25,15 / 25,78 FPS, p95 51,3 / 50,9 ms und 40 / 37 Bilder über 50 ms. Das Ortsziel von 60 FPS wird verfehlt. Der Vergleich erfasst den gesamten Ort einschließlich Spiegelung und Vegetation. Berichte unter `.cache/mess/d516-wehr-vor/uebersicht.json` und `.cache/mess/d516-wehr-final/uebersicht.json`.

Auf der 152-m-Hofroute (960 × 540) lagen D515 bei 55,92 FPS / 32,4 ms p95 und D516 im ersten Doppellauf bei 57,99 / 57,08 FPS und je 18,6 ms p95. Die erste Fahrt blieb unter 35,5 ms, die zweite hatte vier Bilder über 50 ms mit einer Spitze von 150 ms an der Hofwende. Der getrennte Profillauf zeigte an dieser Stelle keinen erneuten Hänger und keine auffälligen Shader- oder Pufferaufrufe. Die Ursache der Spitze bleibt offen. Daten unter `.cache/mess/d516-vorzeit/` und `.cache/mess/hoftest-1795932071052/`.

Zwei Kontrollfahrten mit demselben fertigen Produktionsbuild erreichten 58,26 / 58,76 FPS bei jeweils 18,4 ms p95, maximal 35,2 / 34,8 ms und ohne Bilder über 50 ms. Alle zwölf Wegpunkte und die regulären Hof-Grenzwerte bestanden (`.cache/mess/d516-hof-kontrolle-{1,2}/`). Der erste Gesamtprüflauf bleibt wegen der 150-ms-Spitze rot. Die separat ausgeführten Inhalts-, Qualitäts-, Geometrie- und Maßstabprüfungen bestanden. Für die Kontrollfahrten wurde der Produktionsbuild statisch ausgeliefert, nachdem die lokale Vite-Wiederholung beim Laden einer von macOS ausgelagerten Rollup-Paketdatei abbrach.

## D517 – Bildzeitbudget der Zielorte

`npm run test:60fps` baut die Produktionsfassung und misst die vier spielbaren Ortsakten zweimal bei deren Prüfauflösung (derzeit 1440 × 900, DPR 1). Der Lauf schreibt die Einzelprotokolle und eine Übersicht unter `.cache/mess/bildzeiten-<Zeitstempel>/`. Er prüft den Mittelwert und jedes vollständige Intervall zwischen Browser-Bildcallbacks gegen 1000/60 ms. Das 0,1-ms-Rundungsband wird getrennt ausgewiesen. Ein verspäteter Callback ist keine Messung des tatsächlichen Scanouts am Display. GPU-Timer, Bildschirmfotos und Filmaufzeichnung gehören in getrennte Läufe.

Am Stauwehr bleibt das Wasserspiegelbild in voller Auflösung. Die Projektion der sichtbaren Wassergeometrie begrenzt die Schreibfläche inklusive Wellenreserve. Gras und Blattkarten außerhalb der abgetasteten Fläche können entfallen. Die Nahgrasfelder zeichnen rechteckige Ausschnitte aus dem bisherigen Zellraster in derselben Reihenfolge. Beim Nachziehen übernehmen die Feldtexturen ihre Überlappung. Der Vergleich der beiden Float-Texturen schließt auch diagonale Schritte und Teleport ein. Der separate Test mit zehn Kamerablicken prüft die ausgelassenen Zellen einschließlich des maximalen Halmüberstands. Die reguläre Himmelssortierung bleibt nach den Befunden aus D499 erhalten.

Die Ausgangsfahrten liegen unter `.cache/mess/d517-orte-vor/`. Für die Bildprüfung zeigt `.cache/bilder/D517/stauwehr.mp4` dieselben 100 Kamerapositionen vor und nach dem Eingriff. Die Aufnahmegeschwindigkeit dient der Sichtprüfung.

Eine getrennte Diagnose am festen Blick des Stauwehrs wechselte die Varianten hin und zurück. Bei 1440 × 900 und unveränderter Kamerapose lagen die drei vollständigen Stichproben bei 26,9–29,6 FPS. Ausschließlich für die Ursachenprüfung ergaben das Auslassen des Spiegelpasses 38,8 und 41,3 FPS, ausgeblendetes Gras 36,6 und 38,8 FPS und eine festgehaltene Schattenkarte 34,3 und 34,6 FPS. Diese Eingriffe überschneiden sich in ihrer Wirkung. Die Spielversion enthält alle drei Bildbestandteile. Rohmessung unter `.cache/bilder/D517/passvergleich.json`.

Die 152-m-Hofroute in 960 × 540 erreichte alle zwölf Wegpunkte, 58,38 FPS, 18,6 ms p95 und maximal 35,2 ms. Es gab kein Intervall über 50 ms. Bericht unter `.cache/mess/d517-langstrecke/bericht.json`.

Produktionsabnahme am M1, je ein Ausgangslauf und zwei getrennte Browserstarts mit dem Endstand. Alle acht Ortsfahrten verfehlten das Einzelbildbudget.

| Ort | FPS vorher | FPS nachher 1 / 2 | p95 ms 1 / 2 | Spitze ms 1 / 2 | Intervalle über 50 ms 1 / 2 |
|---|---:|---:|---:|---:|---:|
| felsmulde | 52,2 | 57,1 / 53,0 | 18,4 / 18,3 | 266,6 / 383,1 | 3 / 6 |
| hof708 | 46,1 | 52,5 / 50,2 | 33,3 / 34,0 | 83,3 / 116,2 | 4 / 6 |
| milbinger | 38,2 | 43,2 / 43,9 | 34,1 / 34,2 | 100,9 / 100,0 | 1 / 1 |
| stauwehr | 25,0 | 29,2 / 29,4 | 49,9 / 50,1 | 133,9 / 131,4 | 14 / 20 |

Die Einzelbilder und Einzelzeitreihen stehen unter `.cache/mess/bildzeiten-1795935147898/` und den zugehörigen Laufordnern. Vier Bildpaare unter `.cache/bilder/D517/orte.jpg`. Die 237 Dateien in den acht verglichenen Assetordnern für Material, Bauwerke, Figuren, Props, Welt, Himmel und Kreaturen stimmten anhand ihrer SHA-256-Prüfsummen überein.

Der reguläre Hoftest mit eigenem Build lag auf beiden 152-m-Fahrten bei 58,60 / 58,32 FPS und je 18,5 ms p95. Die Spitzen betrugen 49,4 / 51,1 ms. Die bisherigen Hof-Grenzwerte, die Streukarten-, Blitz- und HDR-Prüfungen bestanden. Im Blitztest wurden über 48,8 m und 565 Bilder keine Ereignisse erkannt. Ergebnis unter `.cache/mess/hoftest-1795935593858/`.

## D518 – Statische und bewegliche Schatten am Stauwehr

`node tools/mess/schattenteilung.mjs <neuer-ausgabeordner> <preview-port> <stand|sprint> <basis|cache>` führt eine zwölfsekündige PCF-Probe mit dem Produktionsspiel bei 1440 × 900 und DPR 1 aus. Vom Start (1045, 885, 304°) läuft die Spielerin im Sprint mit Umschalt+W. Der Versuch greift ausschließlich in die eigene Browserinstanz ein. Im Modus `cache` trennt er starre undurchsichtige Wehrbauten, Holz und Stämme von den übrigen Werfern. Nur bei gültiger Projektion und unveränderten statischen Objekten wird der gespeicherte Tiefeninhalt vor dem regulären dynamischen Pass zurückkopiert. Bewegte Werfer einschließlich Figuren verwenden den bisherigen Schattenpfad. Ein zusätzlicher Renderdurchgang außerhalb der Zeitmessung prüft die Tiefenwerte der gesamten Karte.

Die 4096 × 4096 große Sonnenkarte folgt der Spielerin. Bei einem separaten Lauf blieb ihre Matrix im Stand in 103 von 104 Aktualisierungen exakt gleich, im Sprint in 9 von 250. Rohdaten unter `.cache/bilder/D518/sonnenlauf.json`. Die Renderauflösung, PCF-Filterung, Materialien und Vegetationsdichte entsprechen dem Stand D517.

| Versuch | FPS 1 / 2 | p95 ms 1 / 2 | Cachetreffer / gemessene Schattenpässe 1 und 2 |
|---|---:|---:|---:|
| Stand, Basis | 29,13 / 28,67 | 49,10 / 50,10 | – |
| Stand, Cache | 29,46 / 24,67 | 49,60 / 65,50 | 355/355, 304/304 |
| Sprint, Basis | 27,83 / 29,26 | 51,40 / 50,10 | – |
| Sprint, Cache | 26,84 / 29,13 | 51,20 / 50,40 | 1/329, 2/354 |

Die acht vollständigen Gegenprüfungen über je 16.777.216 Tiefentexel ergaben null Abweichungen. Die statische Belegung war in jeder Probe positiv. Bei den beiden Cache-Sprints wurde eine aus dem Spielbetrieb weiterverwendete Karte nach dem Lauf separat geprüft. Je Versuch liegen die Rohdaten unter `.cache/bilder/D518/<stand|sprint>-<basis|cache>-<1|2>/bericht.json`. Der Cache wird anhand dieses Ergebnisses nicht in den Spielpfad übernommen.

Der visuelle Vergleich folgt denselben 100 Kamerapositionen am Wasser. Beide Aufnahmen liefen ohne protokollierte Browserfehler. Film unter `.cache/bilder/D518/schattenvergleich.mp4`, Bildpaar unter `.cache/bilder/D518/vergleich.jpg`. Wind und Wasser haben zwischen den getrennten Starts unterschiedliche Animationsphasen.

## D519 – GPU-Zeit der Modellkronen am Stauwehr

`node tools/mess/kronenzeit.mjs <neuer-ausgabeordner> <preview-port> [anteil|farbe|maske]` misst den Produktionsbuild in Chromium/Metal mit 1440 × 900, DPR 1, Start (1045, 885, 304°) und 15 s Vorlauf. Im Modus `anteil` wird ausschließlich im gewählten Pass der Zeichenbefehl für die 105 Kronennetze des Wehrmodells ausgelassen. Das Verfahren misst die Differenz der GPU-Zeit bei identischer Kamerapose. Die Werte der drei Pässe sind keine additive Zerlegung einer Bildzeit. Die beiden anderen Modi vergleichen die Shader bei vollständiger Geometrie. Jede Serie enthält 18 gültige Paare pro Pass in wechselnder Reihenfolge.

| Pass | Median der paarweisen Mehrkosten der Kronen |
| --- | ---: |
| Hauptbild | 4,19 ms |
| Sonnenschatten | 2,58 ms |
| Wasserspiegelung | 2,00 ms |

Die einkanalige Schattenmaske sparte im Median 0,42 ms (11 von 18 Paaren schneller, mittlere 50 % von −0,34 bis +1,26 ms). In zwei vollständigen 4096²-Tiefenvergleichen blieben alle Texel identisch. Der zusätzliche Atlas belegt rund 14,7 MiB. Vorberechnete Blattnormalen kosteten im Median 0,05 ms zusätzlich im Hauptbild und 1,20 ms in der Spiegelung. Eine frühere Variante mit geänderter Positionsrechnung verursachte einzelne kontrastreiche Abweichungen. Die endgültige Variante verwendet die ursprüngliche Positionsrechnung. In drei direkten Farbpuffervergleichen unterschieden sich höchstens zwei Pixel pro Ansicht um maximal eine 8-Bit-Stufe.

Beide Kandidaten bleiben als explizite Messvarianten zugänglich. Rohdaten unter `.cache/bilder/D519/{basis,maske-paar,normale-paar}/bericht.json`, Tiefen- und Farbvergleich unter `.cache/bilder/D519/{tiefe,normalpixel}.json`. Der beschriftete Film `.cache/bilder/D519/kronenvergleich-final.mp4` zeigt dieselben 100 Kamerapositionen bei identischem Blickwinkel. Das Bildpaar liegt unter `.cache/bilder/D519/vergleich-final.jpg`.

Spielbarer Zwölf-Sekunden-Sprint am Wehr. Reihenfolge Farbvariante, Basis, Basis, Farbvariante, abschließender Basis-Kontrolllauf. Während Teilen der ersten vier Läufe fanden lokale Prüfarbeiten statt. Die Bildrate streute stärker als der isolierte Shader-Effekt. Kamera für den separaten Sichtvergleich: `tools/mess/wasser-blicke.json#wehrkronen`.

| Lauf | FPS | p95 (ms) | Spitze (ms) | Intervalle > 50 ms |
| --- | ---: | ---: | ---: | ---: |
| Farbvariante 1 | 26,49 | 51,3 | 299,9 | 30 |
| Basis 1 | 20,02 | 84,6 | 1551,9 | 44 |
| Basis 2 | 22,44 | 83,6 | 698,9 | 46 |
| Farbvariante 2 | 26,00 | 51,2 | 332,2 | 36 |
| Basis-Kontrolle | 24,07 | 51,2 | 500,2 | 24 |

Die Kontrolle ohne parallele Projektprüfung überschritt das 60-FPS-Budget von 16,67 ms deutlich. Die Sprintdaten liegen unter `.cache/mess/d519-normal-*/bericht.json`.

## D520 – EZ-Überblendung beim Richtungswechsel am Stauwehr

`node tools/mess/hofausgabe.mjs <neuer-name> <port> stauwehr` misst einen zwölfsekündigen Sprint ab (1045, 885, 304°) bei 1440 × 900, DPR 1. Nach sechs Sekunden dreht eine Mauseingabe die Blickrichtung um 180°. Beide Läufe bewegten die Figur gut elf Meter und zurück. Die Zeiten aus den GPU-Abfragen, Hauptthread-Tasks und die Ausgabe des Headless-Compositors sind zeitlich zugeordnet. Mehrere GPU-Spielbilder können sich mit einer Ausgabelücke überschneiden. Die Messung verändert das Spielbild nicht. Der optionale vierte Parameter `cpu` zeichnet zusätzlich ein V8-Samplingprofil auf.

| Lauf | Spielbilder mit GPU-Messung | Max. EZ-Instanzen / überblendende Bäume | Längstes Ausgabeintervall | Hauptthread-Taskzeit im Intervall | GPU-Median über den Lauf |
| --- | ---: | ---: | ---: | ---: | ---: |
| 1 | 462 | 0 / 0 | 150,0 ms | 140,6 ms | 39,5 ms |
| 2 | 434 | 0 / 0 | 166,7 ms | 151,8 ms | 40,7 ms |

Beide Ausgabelücken endeten 0,63–0,69 s nach der Wende. Das Ortsprofil aktiviert die Modellkronen, während die separate EZ-Baumprobe inaktiv ist. Der historische 500-ms-Ausreißer trat in diesen Wiederholungen nicht auf. Berichte und vollständige Spuren unter `.cache/mess/d520-wehr-{1,2}/`. Der Zähler betrachtet zusätzliche Übergangsstämme nach Standort, damit Blattmesh und Schattenpass denselben Baum nicht mehrfach melden.

Im dritten Lauf mit CPU-Sampling entfielen 80 von 85 Stichproben im längsten Animationscallback nahe der Wende auf WebGL `texSubImage2D` (132,1 ms Callback-Wandzeit, 50,5 ms GPU-Zeit). Das ist die Stelle des Aufrufs und kann Treiberwartezeit einschließen. Für die Zuordnung zu Texturen zeichnet der Modus `stauwehr upload` Aufrufe über 3 ms samt gebundener Textur und deren Materialverwendung auf. Die Zuordnung erfolgt nach der Messung. Weder CPU-Sampling noch Upload-Sonde sind für FPS-Abnahmen gedacht.

Zwei weitere Sprints mit Upload-Sonde bestätigen eine Folge von acht langsamen Aufrufen nach der Wende. Im Lauf `.cache/mess/d520-wehr-quellen/bericht.json` identifizierte das übergebene Bild alle acht Quellen. Die Aufrufe für Farn (Farbe/Normale) belegten 23,2/8,2 ms, Totholz 7,7/5,8 ms, Buchenrinde 53,9/54,9 ms und Fichtenrinde 24,6/49,7 ms. Die vier Rindenaufrufe beanspruchten zusammen rund 183 ms Wandzeit verteilt über mehrere Spielbilder. Ihre Texturen waren 1024 × 2048 bzw. 1024 × 1024 groß. Das identifiziert einen reproduzierten Wendeengpass. Ob er den früheren 500-ms-Einzelfall verursacht hat, bleibt offen.

## D521 – Rindenvorlauf und Grasübergang am Stauwehr

Die vier vom Rindenshader verwendeten Farb- und Normalenkarten für Buche und Fichte werden im Stauwehrprofil beim Aufbau in den GPU-Speicher übertragen. Pro Startbild wird höchstens eine fertige Karte geladen. Die Ladezeitanzeige wartet auf das Ende des Vorlaufs. Fehlende Bilder können den Vorlauf nach acht Sekunden nicht länger aufhalten. Vergleich mit `node tools/mess/hofausgabe.mjs <neuer-name> <port> stauwehr upload`. Für den Gegenlauf als letzten Parameter `rindenvorlauf=0` angeben.

`grasrand=1` erprobt auf dem mittleren Halmring einen ortsfesten Schwellenwert pro Zelle. Im Übergang verbleiben weniger Halme mit voller Höhe. Der Radius endet bei 26 statt 29,4 m. Das vorhandene Zellfenster kürzt den eingereichten Instanzbereich entsprechend. Bei gleichem Kamerablick auf die ebene Testwiese sank er von 37.860 auf 31.070 Instanzen. Die Vergleichsprobe benutzt die normalen Weg-, Wasser- und Dichtemasken.

Je zwölf Sekunden mit derselben 180°-Wende nach sechs Sekunden, 1440 × 900, DPR 1, Chromium/Metal auf dem M1. Die Wendelücke ist das Maximum von 0,1 s vor bis 1,25 s nach der Wende. Die FPS beschreiben den Headless-Compositor während dieser Diagnose.

| Lauf | Ladeanzeige | Ausgabe-FPS | Ausgabe-p95 | Längste Lücke an der Wende | GPU-Median |
| --- | ---: | ---: | ---: | ---: | ---: |
| Ohne Vorlauf | 8,0 s | 35,0 | 33,3 ms | 116,7 ms | 45,3 ms |
| Vorlauf 1 | 8,1 s | 37,6 | 33,3 ms | 66,7 ms | 41,9 ms |
| Vorlauf 2 | 7,2 s | 38,5 | 33,3 ms | 66,7 ms | 39,9 ms |
| Vorlauf mit Grasprobe 1 | 8,1 s | 36,2 | 33,3 ms | 200,0 ms | 41,6 ms |
| Vorlauf mit Grasprobe 2 | 6,9 s | 28,7 | 50,0 ms | 233,3 ms | 45,5 ms |

Ohne Vorlauf wurden an der Wende vier Rinden-Uploads von zusammen 177 ms Wandzeit über mehrere Bilder verzeichnet. Mit Vorlauf zeigte keiner der vier Sprints einen Rinden-Upload über 3 ms. Die Ladeanzeige schwankte in den kurzen Serien. Der zweite Graslauf hatte zusätzlich einen Farn-Farb- und Normalen-Upload von 57,2 und 76,5 ms. Die Laufzeitmessung zeigt keinen reproduzierbaren Gewinn durch den neuen Grasrand. Der Grasrand bleibt als Messvariante verfügbar. Rohdaten unter `.cache/mess/d521-{basis,rinde,rinde2,gras,gras2}/`.

Die Sichtprüfung verwendete 75 Kamerapositionen an beiden Ufern. Die Kameraakte steht in `tools/mess/wasser-blicke.json#wehrgras`. Beide Aufnahmen liefen ohne Browserfehler. Im Vergleich wirkt der Bewuchs stellenweise gröber, insbesondere an der Böschung. Die beschriftete Fahrt liegt unter `.cache/bilder/D521/gras-vergleich.mp4`, das Bildpaar unter `.cache/bilder/D521/gras-vergleich.jpg`.

## D522 – Gras und Wasser am Stauwehrufer

Im Stauwehrprofil wechseln sich kürzere Grasmatten und höhere Horste auf einem ortsfesten Muster ab. Die Halme sind schmaler und gedämpfter gefärbt. An Wasser und Wegen verwendet das Gras den bestehenden Feuchte- und Randfaktor aus der Feldtextur. Das exportierte Schilf ist beidseitig beleuchtet und farblich gedämpft.

Im Flussband bleibt das Bachbett am Rand stärker sichtbar. Die optische Dicke steigt aus der Querposition zum tieferen Abschnitt an. Diese Näherung nutzt die Bandbreite, keine gemessene lokale Wassertiefe. Die Oberfläche verwendet zwei kleinere Wellenlagen. Die Störung der Spiegelkoordinaten geht von der Abweichung zur geglätteten Geometrienormale aus. Der Übergang von der Szenenspiegelung zur Umgebung folgt einer weichen Höhenblende. Das Profil lässt sich mit `wehrufer=0` vergleichen. Kamerafahrt `tools/mess/wasser-blicke.json#wehrgras`.

Zwei Sprints pro Variante bei 1440 × 900, DPR 1, auf dem M1 mit Chromium/Metal. In beiden Sprints wurden die 180°-Wende und die Rückkehr zum Start bestätigt. Der Lauf `1-1` gehört zu einer Zwischenfassung und ist in der Tabelle ausgelassen.

| Lauf | Ausgabe-FPS | Ausgabe-p95 | GPU-Median | Längste Ausgabelücke |
| --- | ---: | ---: | ---: | ---: |
| Bisher 1 | 35,9 | 33,3 ms | 43,6 ms | 83,3 ms |
| Bisher 2 | 36,8 | 33,3 ms | 47,3 ms | 116,7 ms |
| Überarbeitet 1 | 37,3 | 33,3 ms | 41,5 ms | 83,3 ms |
| Überarbeitet 2 | 32,6 | 50,0 ms | 44,5 ms | 333,3 ms |

Die dauerhafte GPU-Zeit ist in diesen Stichproben vergleichbar. Die Bildausgabe streut, der zweite Nachlauf hatte eine 333-ms-Lücke. Die Messung zeigt bei den Wenden weiterhin Farn- und Totholz-Uploads. Diese erklären nur einen Teil der beobachteten Lücke. Der dunkelblaue Abschnitt bleibt im letzten Drittel der Kamerafahrt sichtbar.

Identische 75 Kamerapositionen ohne gemeldete Browser- oder Shaderfehler. Video `.cache/bilder/D522/vergleich.mp4`, Bildpaar `.cache/bilder/D522/vergleich.jpg`. Berichte unter `.cache/mess/d522-ufer-*/`. Produktionsbuild, Grasreihentests für Milbinger und Stauwehr sowie Registerprüfung bestanden.

## D523 – Kaskade im Bach am Stauwehr

Die Abtastung der Kamerastrahlen im dunkelblauen Bereich traf das transparente Flussband und darunter den steileren Fallstreifen bei etwa (1060, 877). Ohne die Wassermaterialien verschwand die Fläche. Der Fallstreifen des Stauwehrprofils nutzt jetzt dieselbe ungesättigte Grundfarbe und blickwinkelabhängige Deckung wie das angrenzende Wasser. Zwei bewegte Rauschlagen verdichten einzelne Gischtsträhnen. Die Geometrie und der spielbare Pegel stammen weiterhin aus den vorhandenen Daten.

Auf der Vergleichsfahrt wurde die Färbung in einem festen Ausschnitt im mittleren Bild geprüft. Im 250 × 51 Pixel großen Ausschnitt waren zuvor 2.061 Pixel deutlich blau (B > R + 18 und B > G + 9). Im selben Ausschnitt der neuen Aufnahme waren es null. Die Beobachtung gilt für diese Kamera und Lichtstimmung. Beide Fahrten folgen denselben 75 Kamerapositionen ohne gemeldete Browserfehler. Video `.cache/bilder/D523/vergleich.mp4`, Bildpaar `.cache/bilder/D523/vergleich.jpg`.

Zwei Sprints am Stauwehr bei 1440 × 900, DPR 1, M1 mit Chromium/Metal. Die Ausgabe erreichte 36,4 / 37,2 FPS bei je 33,3 ms p95, mit GPU-Medianen von 43,5 / 40,9 ms. Die längsten Ausgabelücken lagen bei 166,7 / 66,7 ms. Rohdaten unter `.cache/mess/d523-wehr-{1,2}/`. Der Produktionsbuild war erfolgreich.

## D524 – Texturvorlauf für Farn und Totholz am Stauwehr

Die Spuren von D523 zeigen in beiden Läufen kurz nach der ersten Wende späte Uploads der Farn- und Ast-Karten. Beim 167-ms-Aussetzer überlappten auch ein GPU-Callback von 111,7 ms und weitere Renderarbeit das Ausgabeintervall. Die Texturwechsel erklären einen Teil des Aussetzers.

Das Stauwehrprofil übernimmt Farb- und Normalenkarte für Farn und Ast vom bereits verwendeten Spielmaterial in den Rindenvorlauf. Pro Startbild verarbeitet es höchstens eine fertige Karte. Die Maps behalten Auflösung, Filterung und Farbkonfiguration. `scanvorlauf=0` deaktiviert die vier Karten für den Gegenlauf. `node tools/mess/hofausgabe.mjs <neuer-name> <port> stauwehr upload 'scanvorlauf=0'` zeichnet die vier Quellen ab Navigation auf. Der Upload-Bericht enthält Zeitstempel, Wandzeit und Abmessungen.

Vier Sprints mit 180°-Wende, 1440 × 900, DPR 1, M1 und Chromium/Metal. Der erste und letzte Lauf verwenden den Gegenlauf. Ohne Vorlauf erschienen alle vier Uploads 314–404 ms nach der Wende. Mit Vorlauf erschienen sie jeweils genau einmal bei 3,8–5,2 s nach Navigation und vor der ersten Wende. Die Farnkarten bleiben 1024², die Ast-Karten 512².

| Lauf | Ladeanzeige | Ausgabe-FPS | Ausgabe-p95 | Längste Ausgabelücke |
| --- | ---: | ---: | ---: | ---: |
| Ohne Scan-Vorlauf 1 | 7,9 s | 36,8 | 33,3 ms | 83,3 ms |
| Mit Scan-Vorlauf 1 | 8,0 s | 38,1 | 33,3 ms | 83,3 ms |
| Mit Scan-Vorlauf 2 | 7,1 s | 37,0 | 33,3 ms | 66,7 ms |
| Ohne Scan-Vorlauf 2 | 7,1 s | 38,7 | 33,3 ms | 66,7 ms |

Die größten Bildlücken traten auch mit Vorlauf auf. Darin lagen Ausgabecallbacks von Skia mit 18,5–38,6 ms Wandzeit und weniger als 0,5 ms erfasster CPU-Zeit auf diesem Thread. Der Befund grenzt die verbleibende Wartezeit ein, ohne die Ursache einem einzelnen Renderpass zuzuordnen. Berichte unter `.cache/mess/d524-wehr-{0-1,1-1,1-2,0-2}/`. Produktionsbuild und Registerprüfung bestanden.

## D525 – Renderpässe und Bildausgabe an der Stauwehr-Wende

`node tools/mess/hofausgabe.mjs <neuer-name> <port> stauwehr paesse` misst auf der D524-Strecke pro Bild höchstens einen GPU-Pass und wechselt zwischen Szene, Sonnenschatten, Spiegel und Nachbearbeitung. Die erste Variante mit mehreren Abfragen pro Bild lieferte unter Metal unplausible Werte und wurde verworfen. Die Zeiten aus verschiedenen Bildern lassen sich nicht zu einer Bildzeit addieren. Die Displayspur stammt vom Browser-Compositor und wird zeitlich zugeordnet.

Bei 1440 × 900 auf dem M1 lagen die Passmediane in den 1,9 bis 0,15 s vor der Wende über die fünf Läufe bei 26,7–31,5 ms für das Hauptbild, 23,7–29,0 ms für die Spiegelung, 15,3–21,0 ms für den Schatten und 17,8–24,2 ms für die Nachbearbeitung. Die Stichproben umfassen pro Lauf jeweils 13–15 Bilder je Pass in diesem Zeitfenster. Die Einzelwerte stellen laufende GPU-Zeitfenster dar und sind mit Submit- und Wartezeit des Browsers behaftet.

| Browser | Längste Ausgabelücke | Zeitlich überlappender Befund |
| --- | ---: | --- |
| Headless Shell A | 416,7 ms | `ScheduleOverlays` 359,5 ms Wandzeit, 0,5 ms Threadzeit |
| Headless Shell B | 116,7 ms | `ScheduleOverlays` 78,3 ms Wandzeit, 0,1 ms Threadzeit |
| Headless Shell C | 66,7 ms | 51,7 ms Hauptthread-Aufgaben im Intervall |
| Chromium vollständig 1 | 950,0 ms | Animationscallback 1.015,6 ms Wandzeit, 185,1 ms Threadzeit, überlappt die Lücke |
| Chromium vollständig 2 | 66,7 ms | 48,7 ms Hauptthread-Aufgaben im Intervall |

Die zugehörigen GPU-Stichproben an den längsten Lücken in der Headless Shell lagen bei 14,4–29,7 ms. Ein Ausreißer in einem einzelnen Spielpass ist in diesen Stichproben nicht belegt. Im vollständigen Chromium trat der längste Aussetzer innerhalb eines langen Main-Thread-Callbacks auf. Das isoliert die Wartezeit im Browserablauf, liefert aber noch keine Zuordnung zu einer Spielfunktion oder einem Treiberpfad. Gegenlauf im vollständigen Chromium mit `MESS_CHROMIUM_VOLL=1`. Rohberichte unter `.cache/mess/d525-wehr-{a,b,c,voll1,voll2}/`.

## D526 – Shader-Vorlauf für die Stauwehr-Rückansicht

Im vollständigen Chromium korrelierten die langen Animationscallbacks mit der ersten Verwendung von WebGL-Programmen. Im instrumentierten Gegenlauf benötigte `getProgramInfoLog` im Hauptbild nach der Wende 52,4 ms für Farn, 28,2 ms für Buche, 11,0 ms für Fichte und 8,8 ms für Totholz. Beim Rücklauf kam das Pilzmaterial mit 84,2 ms hinzu. Die Werte sind Wandzeit im Browseraufruf. Sie umfassen die Wartezeit auf den Treiber. Das Ergebnis ist mit dem Profil aus D525 vereinbar. Die konkrete Aufrufkette des damaligen einzelnen 950-ms-Aussetzers wurde nicht aufgezeichnet.

Der Stauwehr-Start nutzt den vorhandenen Vorlauf mit einem Ein-Pixel-Ausschnitt im Zielpuffer. Die Kamera schaut einmal zurück und einmal zu jeder Seite, während Vegetationsgruppen nachladen. Dadurch landen die Materialprogramme bei gleicher Beleuchtung und gleichen Shaderparametern im Cache. `shaderwarm=0` lässt einen Gegenlauf zu. Das Messskript mit `MESS_CHROMIUM_VOLL=1` und Modus `stauwehr cpu` protokolliert neue Programmlinks und die erste Abfrage des Programms im Spiel.

| Profilierte Sprints bei 1440 × 900 | Ladeanzeige | Ausgabe-FPS | Ausgabe-p95 | Längste Lücke an der Wende |
| --- | ---: | ---: | ---: | ---: |
| Instrumentierter Gegenlauf | 7,7 s | 34,2 | 50,0 ms | 266,7 ms |
| Vorlauf 1 | 9,5 s | 37,7 | 33,3 ms | 33,3 ms |
| Vorlauf 2 | 9,1 s | 36,6 | 33,3 ms | 33,3 ms |

In beiden Vorlauf-Sprints wurden während des Laufs keine neuen WebGL-Programme gelinkt. Beide hatten maximal 50,0 ms Ausgabeintervall über die ganze Strecke. Die weiteren Ausgangsprofile schwankten an der Wende zwischen 50,0 und 483,3 ms. Rohdaten unter `.cache/mess/d526-wehr-*/`.

Der standardmäßig aktive Produktionsbuild wurde ohne CPU-Profiler bestätigt. Ladeanzeige 10,1 s, 37,3 FPS, 33,3 ms p95 und maximal 33,3 ms an der Wende. Über den gesamten Lauf lag die Spitze bei 50,0 ms. Bericht `.cache/mess/d526-wehr-standard/bericht.json`. Der Vorlauf verschiebt Aufwand zum Start. Die laufende Bildzeit bleibt oberhalb des 60-FPS-Budgets.

## D527 – Spiegelbereich und Waldsicht am Stauwehr

Am Stauwehr blendet der Flussshader das Spiegelbild bis 0,86 m Abstand von der Ebene ein. Der CPU-Ausschnitt berücksichtigte bislang nur 0,60 m. Beide nutzen jetzt dieselbe Grenze. Bei der Differenz zweier Einheitsnormalen beträgt der maximale Versatz pro UV-Komponente das Zweifache des Shaderfaktors. Der Spiegel legt deshalb am Wehr 0,09 UV sowie die Reserve für bilineare Filterung zugrunde. Fallwasser liest das Spiegelbild nicht und wird bei der Berechnung der Empfänger ausgelassen.

Die Messvariante `spiegelfelder=1` prüft die bereits gebackenen starren Wald- und Schilffelder aus der engeren Spiegelansicht. Die Schnittprüfung gilt nur im Spiegelpass, wenn keine Voraufnahme vollständige Geometrie benötigt. Sie verwendet die vorhandenen Feldgrenzen. Die Wasserauflösung bleibt gleich. Der Ausschnitttest prüft auch einen Empfänger bei 0,75 m Abstand mit maximaler UV-Verschiebung.

Vier Sprints am Stauwehr bei 1440 × 900, DPR 1, M1 mit Chromium/Metal. Beide Varianten verwenden bereits den korrigierten Spiegelbereich. Bei den Spiegelstichproben vor der Wende sank die eingereichte Geometrie von rund 1,960 Mio. auf 1,944 Mio. Dreiecke (Median um 0,8–0,9 %). Die GPU-Mediane lagen bei 30,77 und 33,85 ms ohne sowie 31,31 und 29,31 ms mit der Feldprüfung. Beide Feldläufe erreichten 35,5 Ausgabe-FPS. Die Kontrollen ergaben 33,6 und 28,0 FPS. Die 750-ms-Lücke im zweiten Gegenlauf überlappte 721 ms mit einem blockierenden Aufruf der Browser-Bildausgabe. Diese Lücke eignet sich nicht als Maß für den Effekt auf die Renderarbeit. Die Feldprüfung bleibt als Messvariante verfügbar.

Die Kamerafahrt vergleicht denselben Uferblick vor und nach der Ausschnittkorrektur. Bild und Film unter `.cache/bilder/D527/ausschnitt.jpg` und `.cache/bilder/D527/ausschnitt.mp4`. Die zusätzliche Feldprüfung lässt sich separat unter `.cache/bilder/D527/vergleich.jpg` und `.cache/bilder/D527/vergleich.mp4` prüfen. Rohdaten unter `.cache/mess/d527-wehr-*/`. Produktionsbuild und Ausschnitttest bestanden.

## D528 – Prozedurale Böschungen am Stauwehr und an der Felsmulde

Die Bodenregeln gewichten Fels und Hangschutt aus der Neigung, Geröll am Übergang in Mulden, Moos aus Feuchte und Geländeform und den Ufersaum aus Feuchte und geringem Gefälle. Siedlung, Industrie, Acker und tiefes Wasser werden für diese zusätzlichen Gewichte ausgeklammert. Das Spiel verwendet vorhandene Scans und Instanzen. Die Bodenhöhe und Kollisionsgeometrie stammen aus dem bisherigen Terrain.

Zwei 100 × 100 m große 1-m-Raster geprüft. Der Blender-Probeaufbau platzierte am Stauwehr 63 Steine und 16 Schilfgruppen, an der Felsmulde 168 Steine und kein Schilf. Beide Exporte enthalten je drei WebP-Karten für Grundfarbe, Normale und Rauheit. Die Backproben liegen unter `.cache/bilder/D528/{wehr,fels}/`. Der spielbare Vergleich verwendet die gemeinsamen Gewichte direkt auf dem Terrain und die vorhandene Streuung. Die gebackenen Ausschnitte sind separat.

Beide Kamerafahrten zeigen je 50 identische Blickpunkte. Am Stauwehr zeichnet sich Schutt am Straßenhang ab. An der Felsmulde reagiert der trockene Hang besonders an der oberen Kante. Für diese zweite Probe war der bestehende gebackene Zielboden per `lookfels=0` ausgeblendet. Bild und Video unter `.cache/bilder/D528/{wehr,fels}-vergleich.{jpg,mp4}`. Die finalen Backproben sind unter `.cache/bilder/D528/final/{wehr,fels}/` abgelegt. Ihre Rauheitskarten zeigen örtliche Unterschiede.

Im Stauwehr-Sprint bei 1440 × 900 auf dem M1 erreichte die Basis 38,0 und 37,3 FPS mit jeweils 33,3 ms p95. Die direkte Materialprobe erreichte 35,1 und 35,7 FPS mit jeweils 50,0 ms p95. Sie bleibt deshalb für beide Orte über `boeschung=1` zuschaltbar. Rohdaten unter `.cache/mess/d528-wehr-*/`. Der Durchlauf der Backkette belegt die Erzeugung, die Bildrate mit den gebackenen Böschungsstücken ist noch nicht gemessen.

## D529 – Organische Böschungsränder

Die Böschungsgewichte wechseln entlang des Hangs mit einem ortsfesten Muster aus zwei Maßstäben. Auf der natürlichen Seite schwächen benachbarte Siedlungs-, Industrie- und Ackerflächen die Gewichte ab. Innerhalb dieser Flächen bleiben die Gewichte null. Der exportierte Zielboden blendet mit einem unregelmäßigen Saum über den Spielboden. Der vorhandene innere Deckungsbereich bleibt vollständig deckend, der äußere Rand wird vollständig transparent. Geländeform und Polygonkanten der Backstücke bleiben erhalten.

Die Materialprobe verwendet weiterhin `boeschung=1`. Für den gebackenen Boden gilt der neue Übergang beim Laden des vorhandenen Zielboden-Assets.

Sichtprobe am Straßenhang des Stauwehrs und am Saum des vorhandenen gebackenen Felsmuldenbodens. Je 50 gleiche Kamerapositionen, ohne gemeldete Browser- oder Shaderfehler. Vergleiche unter `.cache/bilder/D529/{wehr,fels}-vergleich.{jpg,mp4}`. Produktionsbuild, Registerprüfung und Stichprobe der Maskengrenzen bestanden.

## D530 – Bodenexport ohne helle Rasterlinien

Im Blender-Farbbake am Stauwehr zeichneten sich helle Rechtecke entlang der groben Biomzellen ab. Beim Interpolieren von Wald zu Wasser kreuzte Blau das Werteband für Fels. Der Böschungsexport übergibt Felsbiom und Wassertiefe jetzt als getrennte Merkmale. Die Tiefe blendet zwischen 2 und 24 cm weich in den Schlammton. Der 80 × 80 m große Export um (1069, 878) verwendet ein 1-m-Raster. Die Farbkarten wurden mit 25 m Radius und 2048² Pixeln gebacken.

Fünf ausgewählte alte Linien lagen im gemittelten 8-Bit-RGB-Wert 18,2 bis 29,6 Stufen über den Flanken, jeweils acht Pixel beidseits. An denselben Stellen lag die Differenz nach dem Bake bei 0 bis 0,5 Stufen. Schräg durch die Fläche verläuft jetzt der feuchte Bachgrund. Beschriftetes Bild unter `.cache/bilder/D530/backtextur-vergleich.jpg`.

Für die Spielprobe wurden Farbe, Tangentennormale und Rauheit auf das vorhandene Gelände projiziert. Der Überblendbereich lag zwischen 17 und 25 m Radius. Die Spielkamera fuhr am Straßenhang und am Bachufer jeweils 50 identische Positionen ab. Beide Proben liefen ohne Shader- oder Seitenfehler. Die prozedurale Backprobe wirkt am Straßenhang aus Augenhöhe deutlich glatter als der vorhandene Boden mit Scan-Texturen. Der Spielrenderer behält deshalb das bisherige Material. Die Exportkorrektur gilt für künftige Böschungsbakes. Fahrten unter `.cache/bilder/D530/{hang,ufer}-vergleich.mp4`.

Sechs instrumentierte Stauwehr-Sprints auf dem M1 mit vollständigem Chromium und 1440 × 900 bei DPR 1. Jede Variante lief zweimal mit rund 11,2 m bis zur Wende und anschließend zurück. Die Ausgabeintervalle stammen aus dem Chromium-Compositor. Die GPU-Zeit ist die separate Timer-Stichprobe des Rendercallbacks. Die Testkopie lief für alle Varianten ohne Service-Worker-Registrierung.

| Variante | Ausgabe-FPS | Ausgabe-p95 | GPU-Median |
| --- | ---: | ---: | ---: |
| Spielstand | 37,7 / 37,6 | 33,3 / 33,3 ms | 39,9 / 40,2 ms |
| Direkte Hangmischung | 38,3 / 36,5 | 33,3 / 33,3 ms | 39,9 / 42,4 ms |
| Gebackene Karten | 37,4 / 39,9 | 33,3 / 33,3 ms | 40,8 / 39,5 ms |

Die Backprobe erzielte keinen wiederholbaren GPU- oder Ausgabevorteil. In keinem der Läufe lag das längste Ausgabeintervall über 50,01 ms. Die Rohberichte liegen unter `.cache/mess/d530-*/bericht.json`.

Die Backkette lief auch am trockenen Felsmuldenhang vollständig durch. Dort markiert das grobe Biomraster 265 Wasserpunkte, während die Tiefenspur im gesamten Ausschnitt null bleibt. Die getrennte Nässemaske verhindert dadurch eine falsche Schlammfläche. Vergleich unter `.cache/bilder/D530/felsmulde-backvergleich.jpg`.

## D531 – Uferstaffelung und Findlingsstufen am Stauwehr

`wehrwald=1` stellt Gruppen aus Findlingen, Farn und Totholz auf den trockenen Böschungssaum. Die Positionen stehen in `content/stauwehr-wald.json`. Findlinge sitzen je nach lokalem Gefälle bis zu 27 % ihrer Modellhöhe im Boden. Die Kollisionsliste verwendet dieselben Positionen wie die Szene. Wasser und Straßenmaske sperren die jeweiligen Standorte.

`findlinglod=1` erprobt im Stauwehrprofil ein zweites Netz je Scan. Meshopt erzeugt es beim ersten Bedarf aus dem vorhandenen Asset. Textursatz, Vertexattribute und Instanzskala stammen vom Original. Die sechs Scanvarianten gehen von 1.500–2.400 auf 500–800 Dreiecke zurück. Die Stufe nutzt die geschätzte Bildhöhe aus Modellgröße, Instanzskalierung, Kameraentfernung und Sichtfeld. Unter 18 Pixeln kann der Findling vereinfachen, ab 24 Pixeln kehrt die volle Stufe zurück. Die Fernbündel bleiben wie zuvor.

Kamerafahrt mit fünf Positionen bei 54° Sichtfeld und 115 Bildern. Der optionale vierte Parameter erlaubt Vergleichsläufe mit der identischen Kameraakte.

```sh
node tools/mess/ortsblick.mjs 'tools/mess/wasser-blicke.json#wehrwald' .cache/bilder/D531/wald-voll 4482 'wehrwald=1'
node tools/mess/ortsblick.mjs 'tools/mess/wasser-blicke.json#wehrwald' .cache/bilder/D531/wald-bild 4482 'wehrwald=1&findlinglod=1'
```

Alle drei Kamerafahrten liefen ohne Seiten- oder Shaderfehler. Der Startblick enthält in beiden Waldvarianten dieselben zwölf Findlinge an denselben Positionen. Mit Bildgrößenstufen bleiben fünf Steine auf dem vollen Netz und sieben wechseln auf das vereinfachte Netz. Die zwölf Instanzen gehen damit von 21.800 auf 14.944 Dreiecke zurück, bei sieben statt sechs Instanzgruppen. Der zusätzliche Aufruf entsteht, weil eine Modellvariante in beiden Stufen vorkommt. Die beiden beschrifteten Vergleiche liegen unter `.cache/bilder/D531/{wald,lod}-smartphone.mp4`.

Vier instrumentierte Sprints bei 1440 × 900 und DPR 1 auf dem M1. Die Waldgruppe war in allen Läufen aktiv. Gemessen wurde im vollständigen Chromium ohne Service Worker und mit identischem Spielbundle des Produktionsbuilds. Hinweg jeweils rund 11,2 m, anschließend dieselbe Wende und zurück.

| Findlingsnetze | Ausgabe-FPS | Ausgabe-p95 | GPU-Median | Längstes Ausgabeintervall |
| --- | ---: | ---: | ---: | ---: |
| Volle Netze | 37,5 / 37,6 | 33,3 / 33,3 ms | 41,1 / 41,2 ms | 150,0 / 66,7 ms |
| Bildgrößenstufen | 37,1 / 36,3 | 33,3 / 33,3 ms | 41,1 / 44,8 ms | 50,0 / 50,0 ms |

Die Reduktion der Findlingsdreiecke bringt in diesem Ausschnitt keinen wiederholbaren FPS-Vorteil. Der kleinere Maximalwert bei vier Läufen belegt keine Ursache der Ausreißer. Die Waldstaffel und die Findlingsstufen bleiben einzeln zuschaltbar. Rohberichte unter `.cache/mess/d531-*/bericht.json`.

## D532 – Uferhalme im Spiel und in WebGPU

`uferhalme=1` erweitert den vorhandenen Einzelhalmring im Stauwehrprofil. Zwei ortsfeste Horstgrößen steuern Dichte, unterschiedliche Wuchshöhen und einzelne trockene Spitzen. Das Gewicht läuft aus dem Ufergebiet weich aus. Am Bach und neben dem Weg sinken Dichte und Wuchshöhe. Der Kern des Ufersaums nutzt die vorhandene Zustandskomponente der Feldtextur für den Übergang von freien zu nassen oder befahrenen Stellen. Die Halme nutzen weiterhin dasselbe Netz und die vorhandenen Windwellen.

Die separate WebGPU-Szene verwendet mit `/probe-webgpu.html?fahrt=wehrwald&uferhalme=1` feine, gebogene Einzelhalme und TSL-Wind. Ein Seed bestimmt die Horste. Wege, Wasser, steile Hänge und Freihalteflächen bestimmen die möglichen Wurzeln. Die Probe ermittelt die Wurzelhöhe auf den sichtbaren Geländedreiecken. Für die zeitliche Kantenglättung fließt auch die vorige Windphase in die Bewegungsvektoren ein.

```sh
node tools/mess/ortsblick.mjs 'tools/mess/wasser-blicke.json#wehrwald' .cache/bilder/D532/basis 4493 'wehrwald=1'
node tools/mess/ortsblick.mjs 'tools/mess/wasser-blicke.json#wehrwald' .cache/bilder/D532/neu 4493 'wehrwald=1&uferhalme=1'
```

Beide Kamerafahrten liefen mit 115 Bildpositionen ohne gemeldeten Shader- oder Seitenfehler. Am rechten Ufer treten Büschel, freier Kies und Wasserlinie deutlicher auseinander. Die bestehenden Röhrichtgruppen bleiben in beiden Fassungen sichtbar. Der beschriftete Direktvergleich liegt unter `.cache/bilder/D532/BRACHLAND-Ufergras-D532.mp4`.

Vier Spielmessungen auf dem M1 mit vollständigem Chromium, Metal, 1440 × 900 und DPR 1. Je rund 11,3 m bis zur Wende und dann zurück. Der Compositor liefert die Ausgabeintervalle. Die GPU-Zeit stammt aus dem Rendercallback. Beide Fassungen liefen aus demselben Testbundle ohne Service Worker und mit aktiver Waldstaffel D531.

| Spielvariante | Ausgabe-FPS | Ausgabe-p95 | GPU-Median | Ausgabeintervalle über 50,01 ms |
| --- | ---: | ---: | ---: | ---: |
| Bisheriges Ufergras | 36,0 / 35,9 | 50,0 / 33,3 ms | 42,3 / 43,3 ms | 0 / 0 |
| Uferhalme | 35,5 / 36,3 | 50,0 / 33,3 ms | 43,5 / 42,2 ms | 0 / 0 |

Die beiden Spielvarianten liegen in der beobachteten Streuung. Das 60-FPS-Ziel bleibt an diesem Ort offen. Rohberichte unter `.cache/mess/d532-*/bericht.json`.

Die WebGPU-Szene hatte mit beiden Grasvarianten dunkle SSR-Flecken auf Gelände und Halmen. `ssr=0` entfernte die Flecken. Im korrigierten Bild blendet die Rauheit den SSR-Anteil zwischen 0,10 und 0,24 aus. Das glatte Wasser bleibt innerhalb der Maske. Im mittleren Kamerablick sank die Zahl sehr dunkler Pixel am Hang von 10.533 auf 657 (Rechteck 565–979 × 350–693, alle drei 8-Bit-Kanäle unter 24). A/B-Blick unter `.cache/bilder/D532/{webgpu-bild-1,webgpu-maske-neu}-0.5.jpg`. `ssr=alle` öffnet die frühere Fassung zur Fehlersuche.

Mit `fahrt=wehrwald` läuft die WebGPU-Kamera auf denselben fünf Punkten wie im Spiel. Im Browser liefert `await window.__uferblick.messe(12000)` die rAF-Intervalle, die Renderstatistik und das tatsächlich aktive Backend. `gpuzeit=1` sammelt zusätzlich Timestamp-Stichproben des Renderers. Die Timestamp-Summe lag weit über der beobachteten Bilddauer. Für diese Probe wird deshalb der rAF-Takt ausgewiesen. Die belastbare GPU-Gegenüberstellung steht in der Spieltabelle.

Zwei Wiederholungen mit je zwölf Sekunden Fahrzeit auf dem M1 bei 1440 × 900. Das gemeldete Backend war in allen Fällen WebGPU. Mit dem ursprünglichen SSR-Verfahren (`ssr=alle`) ergab sich auf der isolierten Probe folgender Bildtakt.

| WebGPU-Probe | Halme | Grasdreiecke | rAF-FPS | rAF-p95 |
| --- | ---: | ---: | ---: | ---: |
| Statischer Halmersatz | 34.399 | 171.995 | 41,1 / 42,0 | 26,4 / 25,9 ms |
| Instanzierte Uferhalme mit Wind | 14.006 | 70.030 | 45,3 / 46,5 | 24,8 / 23,9 ms |

Der Stichprobenlauf der Platzierung fand bei 14.006 Wurzeln keine im Wasser, auf Wegen oder in einer Sperrfläche. Die WebGPU-Fassung spart Grasdreiecke durch eine gezieltere und dünnere Verteilung. Gelände, Figuren, Licht und weitere Materialpfade der Probe unterscheiden sich vom vollständigen Spiel. Rohdaten unter `.cache/bilder/D532/webgpu-{basis,neu}-{1,2}.json`.

Die Wiederholung mit der Rauheitsmaske und abgeschalteten Timestamp-Abfragen ergab 43,6 / 44,0 rAF-FPS mit dem statischen Gras und 46,9 / 45,7 mit den Uferhalmen. Die p95 lag bei 24,5 / 23,9 ms beziehungsweise 23,6 / 23,7 ms. Rohdaten unter `.cache/bilder/D532/webgpu-final-{basis,neu}-{1,2}.json`.

Produktionsbuild, TypeScript, Register, Inhalts-, Geometrie- und Maßstabstore liefen durch. Das Qualitätstor meldete vier Warnungen, darunter das Materialbudget. Die Vollprüfung stoppte an der separaten Hofroute. Dort waren es sechs beziehungsweise zwei Intervalle über 50 ms mit Spitzen von 216,5 und 100,2 ms. Die Hofroute aktiviert die Uferprobe nicht. Bericht unter `.cache/mess/hoftest-1796205357300/ergebnis.json`.

## D533 – Langgras am Stauwehr

Die [Videoreferenz von Muhammad Bilal Khan](https://www.instagram.com/reel/DgX0f8CN3gP/) zeigt einen vollen Wegsaum mit dünnen, deutlich überhängenden Halmen. Helle strohfarbene Spitzen zeichnen sich über dunkleren olivgrünen Büscheln ab. D533 überträgt diese Grasmerkmale mit dem vorhandenen Einzelhalmnetz ins Stauwehrprofil.

`uferhalme=2` ist der Standard im Stauwehrprofil. Es erhöht die Deckung auf bewachsenen Bodenstücken, verlängert ausgewählte Halme und biegt sie zum Ende stärker. Die Windwelle läuft über benachbarte Halme hinweg. Die vorhandenen Masken begrenzen die Wurzeln am Bach und am Weg. Die Variante filtert den Halmkontrast bei sehr kleiner Bildgröße und verwendet ein mattes Material. `uferhalme=1` bleibt die Vergleichsfassung D532. Beide nutzen dieselbe Zahl von Rasterzellen und fünf Dreiecke pro Halm.

Die Uferfahrt lief mit je 115, die neue Fahrt entlang des Weges mit je 85 gleichen Kamerapositionen. Die stärkste Änderung sieht man auf den Böschungen links und oberhalb der Straße sowie an den vorderen Uferbüscheln. Weg und Bachbett bleiben in beiden Fahrten lesbar. Keine Browser- oder Shaderfehler in den vier Bildberichten.

```sh
node tools/mess/ortsblick.mjs 'tools/mess/wasser-blicke.json#wehrweg' .cache/bilder/D533/wehrweg-basis 4495 'wehrwald=1&uferhalme=1'
node tools/mess/ortsblick.mjs 'tools/mess/wasser-blicke.json#wehrweg' .cache/bilder/D533/wehrweg-neu 4495 'wehrwald=1&uferhalme=2'
```

Video mit beiden Fahrten unter `.cache/bilder/D533/BRACHLAND-Langgras-D533.mp4`. Produktionsbuild, Register- und Inhaltsprüfung sowie die Stauwehr-Tests für die Grasreihen bestanden.

Vier instrumentierte Sprints auf dem M1 (vollständiges Chromium, Metal, DPR 1 und 1440 × 900). Je 11,3 m bis zur Wende und zurück. Beide Fassungen liefen im selben Testbundle und mit aktiver Waldstaffel D531.

| Fassung | Ausgabe-FPS | Ausgabe-p95 | GPU-Median | Intervalle über 50,01 ms |
| --- | ---: | ---: | ---: | ---: |
| D532 | 37,1 / 38,0 | 33,3 / 33,3 ms | 41,3 / 40,8 ms | 0 / 0 |
| D533 | 36,1 / 36,6 | 33,3 / 33,3 ms | 43,0 / 41,4 ms | 0 / 0 |

Der dichtere Saum kostete in diesen vier Läufen rund 1 FPS. Die Bildzeit am 95. Perzentil bleibt gleich. Rohdaten unter `.cache/mess/d533-*/bericht.json`.

## D534 – Grasbüschel mit gemeinsamem Fuß

Das Stauwehrprofil ordnet die Halme standardmäßig in Büscheln an (`uferhalme=3`). Aus dem Weltraster entstehen unregelmäßig versetzte Füße mit eigener Ausdehnung und Höhenstaffelung. Die kleinen Blätter sind breiter und füllen den Fuß. Die längeren Spitzen biegen sich nach außen. Der Grundton variiert zwischen den Büscheln. Wasser- und Wegmasken lesen die versetzten Fußpunkte. Die Kachelgrenzen berücksichtigen den Wurzelversatz und den größeren Bogen.

Die Probe verwendet dasselbe Instanzraster und dasselbe Einzelhalmnetz wie D533. `uferhalme=2` ruft die Vergleichsfassung auf. Kamerafahrten `wehrweg` und `wehrwald` aus `tools/mess/wasser-blicke.json`.

Die vier Fahrten umfassen jeweils 85 gleiche Kamerapositionen am Weg und 115 am Bach. An den vorderen Uferbüscheln ist die gemeinsame Basis deutlich zu sehen. Weg und Wasserlinie bleiben lesbar. Keine Browser- oder Shaderfehler. Beschriftete Vergleiche unter `.cache/bilder/D534/BRACHLAND-Grasbueschel-D534.mp4` und `.cache/bilder/D534/Bueschel-Detailvergleich.jpg`.

Vier instrumentierte Sprints auf dem M1 (vollständiges Chromium, Metal, DPR 1 und 1440 × 900). Je 11,2–11,4 m bis zur Wende und zurück. Beide Fassungen liefen im selben Testbundle und mit aktiver Waldstaffel D531. Diese erste Serie verwendete noch den größeren Büschelrahmen für alle Kacheln des Rings.

| Fassung | Ausgabe-FPS | Ausgabe-p95 | GPU-Median | Intervalle über 50,01 ms |
| --- | ---: | ---: | ---: | ---: |
| D533 | 36,1 / 32,9 | 33,3 / 50,0 ms | 42,1 / 45,9 ms | 1 / 1 |
| D534 | 34,3 / 33,7 | 50,0 / 50,0 ms | 43,6 / 46,1 ms | 0 / 0 |

Die gemessenen FPS der Büschel liegen in der Streuung der Vergleichsfassung. Die p95 lag in beiden D534-Läufen bei 50 ms, das 60-FPS-Ziel bleibt offen. Rohdaten unter `.cache/mess/d534-*/bericht.json`.

Der endgültige Renderpfad verwendet den größeren Büschelrahmen nur für Kacheln, die das Ufergebiet schneiden. Auf den übrigen Kacheln gilt der bisherige Rahmen. Der Grasreihentest bestand damit wieder. Die Sichtprüfung senkt die Zahl der eingereichten Instanzen in den zehn Testblicken von 1.253.120 auf 818.811. Produktionsbuild und Registerprüfung bestanden. Die abschließende Uferfahrt ohne Variantenschalter lief fehlerfrei (`.cache/bilder/D534/wehrwald-standard/`).

Das zusätzliche Paar mit dem endgültigen Renderpfad ergab 35,8 FPS für D533 und 32,5 FPS für D534. Die Ausgabe-p95 lag bei beiden bei 50,0 ms. Der GPU-Median stieg von 43,1 auf 46,4 ms. Ein Intervall über 50,01 ms bei D533, null bei D534. Berichte unter `.cache/mess/d534-kachel-{basis,neu}/bericht.json`.

## D535 – Wiese, Gestein und Wald

`wiesenbild=2` verwendet zwei unterschiedlich hohe Blätter je Wurzel innerhalb des bisherigen Budgets von fünf Dreiecken je Instanz. Biom, Hangneigung und Feuchte formen zusammenhängenden niedrigen Wuchs und höhere Gruppen. Wege und Wasser werden in den vorhandenen Feldern ausgespart. Fünf Kamerastützpunkte am Ufer ergeben bei denselben Weltdaten 352.362 → 116.918 eingereichte Nah- und Mittelringinstanzen, vier am Weg 356.393 → 122.689. Die Präsentation [Procedural Grass in Ghost of Tsushima](https://gdcvault.com/play/1027214/) war Anhaltspunkt für mehrere Maßstäbe und zusammenhängende Windbewegungen.

`gelaendebild=1` ergänzt verwitterte Felslagen, Geröll und gebrochene Kiesstücke. Der DGM-Fernring bleibt geometrisch erhalten. Seine Wald-, Fels- und Firnübergänge reagieren sanfter auf Höhe und Neigung. `bodenscan=1` lässt sicher verdeckte Scanlagen und redundante Normalproben aus. In 500.000 deterministisch variierten Mischproben waren alle Gewichte bitgleich.

`waldwuchs=1` koppelt die Wuchshöhe bestehender Gehölze an Standort, Gefälle und Biom. Die 315.744 Öntal-Props behalten Art, Variante, Position und Drehung. Landschaftssträucher tragen gestaffelte Karten an Zweigenden und bleiben bei 90 Dreiecken je Instanz. Die Mipstufen halten die Deckung je Laubatlas-Kachel. Bei der fünften Stufe sanken die mittleren Deckungsfehler der sechzehn Weidenkacheln von 3,27 auf 0,19 Prozentpunkte.

Die Standdiagnose am Stauwehr (1440 × 900, DPR 1, M1, vollständiges Chromium) isolierte die beiden größten Kosten. Voller Stand 24,8–26,4 FPS, ohne Spiegelung 37,4–37,9 und ohne Gras 36,1–37,9. Ohne beide Pässe 54,0 FPS. Die ausgeblendeten Passbilder waren Diagnosefälle. Rohdaten unter `.cache/bilder/D535/passvergleich.json`.

`spiegelausschnitt=1` begrenzt die Spiegelkamera auf den bereits berechneten Texturausschnitt. Projektion und Viewport werden gemeinsam angepasst. Pixelkoordinaten, Clip-Tiefe und Texturauflösung bleiben dabei gleich. Eine separate Messvariante verwendete Spiegelbilder bis zu 42 ms wieder. 43,4 statt 41,9 FPS im Paarlauf bei 37,3 statt 35,4 ms GPU-Median rechtfertigten den Pfad für bewegte Spiegelbilder nicht. Die Wiederverwendung ist entfernt.

Der erste integrierte Lauf mit `wiesenbild=1` kam auf 41,9 statt 33,9 FPS, GPU-Median 35,4 statt 45,4 ms und Ausgabe-p95 33,3 statt 50,0 ms. Die Grasform der ersten Stufe ließ zu viel Boden sichtbar. In der zweiten Stufe füllen breitere kurze Blätter das vorhandene Raster. Das Schrittmaß der Weltzellen bleibt gleich. Rohberichte unter `.cache/mess/d535-wehr-*/bericht.json`.

`wiesenbild=3` lässt Ansatzpunkte, Raster und Indexliste der zweiten Stufe gleich. Die Blattenden laufen schmaler aus. Olivgrüne Töne, vereinzelte warme Trockenspitzen und gedämpfte Reflexionen mindern den weißlichen Eindruck im Gegenlicht. Weg und Wasserlinie bleiben ausgespart. Die zwei Kamerafahrten am Wiesenweg und Ufer umfassen 85 und 115 gleiche Blickpunkte ohne gemeldete Browser- oder Shaderfehler. Beschriftete Standbilder liegen unter `.cache/bilder/D535/Stauwehr-Wiesenweg.jpg`, `.cache/bilder/D535/Stauwehr-Uferwald.jpg` und `.cache/bilder/D535/Felsmulde.jpg`.

| Stauwehr, je rund 11,3 m bis zur Wende und zurück | Ausgabe-FPS | Ausgabe-p95 | GPU-Median | Intervalle über 50,01 ms |
| --- | ---: | ---: | ---: | ---: |
| D534 | 33,9 | 50,0 ms | 45,4 ms | 0 |
| D535, Wiesenstufe 2 | 44,0 | 33,3 ms | 34,4 ms | 0 |
| D535, Wiesenstufe 3 | 45,1 | 33,3 ms | 32,6 ms | 0 |
| D535, Stufe 3 mit 2× MSAA | 42,7 | 33,3 ms | 32,6 ms | 3 |
| D535, Stufe 3 mit Schattenkarte 2048² über ±125 m | 47,4 | 33,3 ms | 30,8 ms | 0 |

Die halbe Kantenlänge der Schattenkarte erhält die Texeldichte innerhalb des kleineren Bereichs. Der Test ersetzt keine Prüfung entfernter Schlagschatten. Die Spiegelauflösung mit Faktor 0,67 ergab in Stufe 2 nur 44,4 statt 44,0 FPS bei jeweils 33,3 ms p95. Die Probe wurde zurückgebaut. Rohberichte der dritten Stufe unter `.cache/mess/d535-klar-wehr-*/bericht.json`.

Die verfügbare native lineare Filterung der Float-Texturen ersetzte versuchsweise die je vier Einzelproben für Wuchs und Ton. Sie brachte weder bei voller Schattenreichweite (45,5 statt 45,1 FPS, GPU-Median 32,8 statt 32,6 ms) noch mit kleinerer Karte (46,2 statt 47,4 FPS) einen belastbaren Gewinn. Die Filterprobe ist entfernt.

Der erneute Sprint ohne Chromium-Tracing und GPU-Timer ergab nach rAF-Intervallen 34,2 FPS in D534, 43,7 und 45,7 FPS mit Wiesenstufe 3 und 48,8 und 47,8 FPS mit der zusätzlichen kleineren Schattenkarte. Die Ausgabe-p95 aus dem instrumentierten Lauf und die rAF-p95 sind verschiedene Messgrößen. Alle Wiederholungen mit Wiesenstufe 3 lagen bei 33,4–34,6 ms rAF-p95. Berichte unter `.cache/mess/d535-freilauf-*/bericht.json`.

Bei der kamerakorrigierten Stichprobe auffällig dunkler Einzelbilder (8-Bit-Grauwert unter 55 bei mindestens 20 Stufen Abstand zu beiden Nachbarn) sank der p95-Anteil vom Uferwald von 0,263 % auf 0,246 % und am Wiesenweg von 0,037 % auf 0,036 %. Im auffälligsten 11 × 11 Pixel großen Umfeld am Ufer stieg der Wert dabei von 20,66 % auf 28,10 %. Kameraparallaxe, bewegte Halme und Wasser können ebenfalls in den Messwert einfließen. Flimmerfreiheit ist damit nicht belegt.

In den 12-Sekunden-Läufen mit Wiesenstufe 2 unter denselben M1-Einstellungen (hier rAF statt Ausgabeintervalle) erreichte Fahlmoos 55,4 statt 54,0 FPS mit acht statt zwölf Intervallen über 50 ms. Die Felsmulde erreichte 55,8 statt 57,8 FPS mit fünf statt drei Intervallen über 50 ms. Die Spitzen blieben in beiden Fällen über 100 ms. Die Weltfreigabe erfordert noch Bildruhe und laufend mindestens 50 FPS auch in den schweren Abschnitten.

`wiesenbild=4` gibt den Blättern mehr Breite und den niedrigen Blattgruppen mehr Höhe. Ein zweites ortsfestes Wuchsfeld gruppiert Höhe und Dichte in Horste. Beide Halmformen bleiben bei fünf Dreiecken pro Instanz. Der Grasreihentest prüft die Freihaltung von Wasser, Wegen und steilen Hängen sowie denselben Wuchs nach dem Verschieben des Rasters. 250 Kamerapositionen an Wiesenweg, Uferwald und Felsmulde liefen ohne gemeldete Browser- oder Shaderfehler. Beschriftete Vorher-Nachher-Bilder unter `.cache/bilder/D535/Stauwehr-Wiesenweg-D535.jpg`, `.cache/bilder/D535/Stauwehr-Uferwald-D535.jpg` und `.cache/bilder/D535/Felsmulde-D535.jpg`.

Die Stichprobe der vierten Stufe fand am Ufer p95 0,238 % und am Weg 0,033 % auffällig dunkle Bildpunkte. Der größte lokale Ausschlag lag am rechten Bildrand zwischen den vorbeiziehenden Schilfstängeln. Die Sichtprüfung gibt dafür noch keine Entwarnung.

Mit unveränderter Schattenreichweite und 8-m-Graskacheln erreichte die vierte Stufe am Stauwehr 47,1 Ausgabe-FPS bei 33,3 ms Ausgabe-p95, 31,5 ms GPU-Median und keinem Intervall über 50,01 ms. Die gleiche Route mit 4-m-Kacheln ergab 44,6 FPS. Die Kombination aus 4-m-Kacheln und der kleineren Schattenkarte erreichte 44,8 FPS mit drei Intervallen über 50,01 ms. Die feinere Kachelung ist zurückgebaut. Rohberichte unter `.cache/mess/d535-horst-wehr-*/bericht.json`.

Für wiederholte Prüfungen in den Auflösungen der Ortsakten ergänzt `MESS_ORTSOPTIONEN='wiesenbild=4&gelaendebild=1&waldwuchs=1&bodenscan=1&spiegelausschnitt=1' node tools/mess/ortsrunde.mjs <neuer-name> <vorschauport> 2 --zielorte` dieselben Schalter an allen Orten. Fixe Werte der jeweiligen Strecke haben Vorrang. Die Vorgaben zur Bildzeit bleiben erhalten.

Der automatische Stauwehr-Lauf ohne Wende hielt den Blick länger auf dem Wasser. In Chromium Headless Shell ergab er mit der vierten Stufe 35,0 statt 27,1 FPS, p95 35,0 statt 51,0 ms und Spitze 101,8 statt 148,0 ms. Beide Läufe verwendeten dieselbe Ortsakte mit Waldstaffel und 1440 × 900. Berichte unter `.cache/mess/d535-ortsakte-wehr*/`. Der Vergleich besteht das Bildzeittor weiterhin nicht.

Die drei Grasringe nach den übrigen opaken Netzen zu zeichnen ergab im Stand 36,1–36,3 FPS gegenüber 34,7–36,1 im Wechsel mit der üblichen Reihenfolge. Die 50 FPS bleiben weit außerhalb dieser Schwankung. Die Reihenfolge blieb erhalten.

Der Produktionsbuild und `make check` bestanden. Im bestehenden automatischen Hoftest für die Standardfassung ergaben die zwei Fahrten 58,3 und 58,2 FPS bei p95 18,6 und 18,5 ms und ohne Intervalle über 50 ms.

## D536 – Zusammenhängende Bodenflächen

Im alten Farbatlas der Felsmulde schatteten sich das Quellgelände und das abgeleitete 25-cm-Backnetz gegenseitig ab. Die dunklen Rasterfelder erschienen deshalb bereits im Atlas. Der Backprozess blendet das Quellgelände nach der Übernahme seiner Höhe und Attribute vom Render aus. Der neue Farbatlas verwendet weiterhin 2048² Pixel. Geländeform, Pfad und Weltmaßstab bleiben erhalten.

Der sichtbare Rand der gebackenen Fläche folgt beim Überblenden der Materialzeichnung des Atlas. Sein Netz nähert sich dafür vor der Überblendzone den Dreiecken des Nahgeländes. Die Deckungsgrenzen bleiben erhalten. Im Spielboden verwenden Moos, Feuchte und Hang dieselben zwei ortsfesten, schräg zueinander orientierten Felder. Die gerichteten Übergänge bleiben beim Kachelwechsel am Weltort. Der Hofsaum nutzt Streu und Scanrelief für die Erdanteile.

In Regionen ohne gebackenes Bodenstück enthält der Gelände-Shader keinen Verwerfungspfad für dessen Ausschnitt. Der Prop-Ankercache ist weltweit aktiv (`propankerspar=0` für den Rückvergleich außerhalb der bereits umgestellten Profile). Über je 56 Standorte blieben die Auswahl, die Positionen und deren Reihenfolge in Œntal und Fahlmoos bytegleich. Die mediane CPU-Zeit der Neubewertung sank von 24,18 auf 0,11 ms bzw. von 24,42 auf 0,33 ms.

`grasfensterweit=1` beschränkt Grasaufgaben in Mischkacheln auf Zellen, deren Wurzeln positive Dichtetexel erreichen können. Je fünf Blickpunkte im realen Höhenfeld reduzierten in Milbinger die eingereichten Hauptpassinstanzen von 1.131.912 auf 694.701 und in der Felsmulde von 212.202 auf 102.529. Die Stichproben am Stauwehr und in Fahlmoos zeigten dabei praktisch gleiche Instanzzahlen. Der Schalter bleibt für Messläufe verfügbar.

Der neue Felsmuldenboden wurde mit 2048² Pixeln für Farbe und Normale und 1024² für Rauheit gebacken und mit `tools/bautenpack.ts --kante 2048` gepackt. Das GLB umfasst 2,36 MiB bei unverändert 90.968 Dreiecken. Seine URL enthält den Inhaltsstand, damit laufende PWAs nach dem Update den neuen Boden beziehen. Die frühere Datei liegt in `.cache/bilder/D536/Felsmulde-Basis.glb`.

Die Felsmulden-Fahrt umfasste 50 identische Blickpunkte je Fassung. Der zuvor sichtbare harte Übergang am Hang verschwindet nach Korrektur von Atlas und Saumhöhe in den geprüften Blickwinkeln. Die Stauwehr- und Milbinger-Fahrten umfassen 85 bzw. 70 Blickpunkte je Fassung. Vorher-Nachher-Bilder unter `.cache/bilder/D536/*-D536.jpg`. Die Kamerafahrten meldeten keine Browser- oder Shaderfehler.

| Spielbarer M1-Lauf, Chromium Headless Shell, DPR 1 | FPS vorher → nachher | p95 vorher → nachher | Spitze vorher → nachher |
| --- | ---: | ---: | ---: |
| Felsmulde, 1440 × 900 | 56,6 → 57,6 | 18,2 → 18,1 ms | 431,5 → 283,3 ms |
| Fahlmoos, 1440 × 900 | 55,3 → 56,1 | 18,5 → 18,4 ms | 214,8 → 168,4 ms |
| Milbinger Zufahrt, 1440 × 900, Gras- und Scanprobe | 43,6 → 45,2 | 34,8 → 34,0 ms | 81,9 → 84,5 ms |
| Hof und Weststraße, vollständige Route bei 960 × 540 | 59,0 → 58,4 | 18,4 → 18,5 ms | 35,0 → 51,6 ms |
| Stauwehr, 1440 × 900, D535-Wiesenprofil | 34,7–35,4 → 36,0–36,1 | 34,9–35,2 → 35,0 ms | 116,5–150,0 → 131,4–133,3 ms |

Der Vergleich bei 1440 × 900 am Hof scheiterte in beiden Fassungen vor Wegpunkt 2 und geht nicht in die Tabelle ein. Die erste gemeinsame Gras- und Scanprobe ging in der Felsmulde auf 54,6 FPS zurück. Der Standardstand lässt beide zuschaltbar und enthält die Bodenkorrektur und den Prop-Ankercache. Einzelberichte unter `.cache/mess/d536-*/bericht.json`. Die Messung belegt keinen flächendeckenden FPS-Gewinn.

Am Stauwehr fiel der neue Bodenshader zunächst auf 33,6 FPS. Die Gegenprobe mit altem Bodenshader ergab 35,6 FPS. `bodenkacheln=1` verwendet die bereits vorhandenen räumlichen Terrain-Gruppen und beschränkt ihre sichtbaren Indexbereiche je Kamera. Beide Läufe mit neuem Bodenshader und Kachelauswahl lagen bei 36,0–36,1 FPS. Die Ortsakte aktiviert die Kachelauswahl. `bodenkacheln=0` ruft dort den Gegenlauf auf. Der erste Lauf reichte in der Startansicht rund 70.000 weniger Dreiecke und 35 zusätzliche Aufrufe ein.

Typprüfung, Register, Inhalteschema, Grasreihen, Prop-Auswahl, Kachelgruppen und Ortsverfahren bestanden. Das direkte Kopieren der öffentlichen Dateien im Produktionsbuild hing an einem lokalen Dateizugriff. Der PWA-Build wurde daher mit separat aus dem Lockfile installierten Paketen und dem unveränderten öffentlichen Bestand von D535 plus neuem Felsmuldenboden gebaut. Chromium lud den versionierten Boden mit HTTP 200 und erreichte den spielbaren Zustand mit aktivem Service Worker ohne Seitenfehler.

## D537 – Hinterauers Torfhütte und Moorrand

Der Ortsgang führt auf 190,09 m vom kartierten Wirtschaftsweg an Hinterauers
Torfhütte vorbei und über den Fußpfad bis an den Übergang von Wiese zu Moor.
Er nutzt die normale Regionsansicht. Die Ortsakte `tools/ort/fahlmoos.json`
liefert mit `?ziel=fahlmoos` den Einstieg sowie Kameras für die beiden Motive.
Hinterauer ist die bestehende Geberin von „Die Karte hinter Glas“ zur
Diensthütte Hochrunst. Die kartierten Wege und der DGM1-Untergrund stammen aus
dem bestehenden Fahlmoos-Datensatz.

Die vermessene Hülle der Haupt- und Nebenhütte stammt aus LoD2-Kachel 728_5296.
Die asymmetrische Hauptdachform reicht von 1,86 m an der tieferen Traufe bis
5,33 m am First. Der Nebenbau misst 2,94 m an der Traufe und 4,12 m am First.
Beide Grundrisse führen Darstellung, Vegetationsfreihaltung und Kollision.
Schalung, Schwelle, Beschläge und Reparaturen folgen der Spielwelt. Die
Hausscans, fleckige Vergrauung und Moos verwenden das bestehende Hausmesh.

Torf, Moospolster und Seggen nutzen die vorhandene Biom- und Feuchteverteilung.
Der Übergang wird in Weltkoordinaten gemischt. Der Halmaufbau bleibt gleich.
Das erdige Wegeprofil mit dem vorhandenen Scanatlas liegt auf denselben
Dreiecken wie das LOD-Gelände. Damit verschwinden die senkrechten Schürzen,
die vorher als dunkle Querstreifen am lockeren Wegrand zu sehen waren.
Der Geometrietest prüft den 15-mm-Auftrag zwischen den Vertices und positive
Oberflächennormalen auf allen fünf LOD-Stufen.

Für den automatischen Gang wird die Maus in der rechten Leinwandhälfte
angesetzt. Auf der 1440-Pixel-Leinwand traf die alte feste X-Koordinate den
Bewegungsstock und stoppte den Gang am ersten Richtungswechsel. Die
Wegpunktprüfung gilt unverändert. Messung auf dem M1 in Chromium mit Metal,
1440 × 900, DPR 1 nach 15 s Ladevorlauf. Zeitmessung und Filmaufnahme sind
getrennt.

Die Bildpaare liegen unter `.cache/bilder/D537/Fahlmoos-Torfhuette.jpg` und
`.cache/bilder/D537/Fahlmoos-Moorrand.jpg`. Die Kamerafahrten verwenden
identische Standpunkte und Tageszeit aus `tools/mess/fahlmoos-blicke.json`.

| 190-m-Lauf | Wegpunkte erreicht | FPS | p95 | Intervalle > 50 ms | Spitze |
|---|---:|---:|---:|---:|---:|
| D536, vorher | 20 / 20 | 58,92 | 18,40 ms | 6 | 200,0 ms |
| D537, regulärer Regionszugang | 20 / 20 | 58,96 | 18,40 ms | 5 | 183,1 ms |
| D537, Wiederholung über die Ortsakte | 20 / 20 | 58,99 | 18,30 ms | 5 | 216,6 ms |

Die Rohdaten liegen in `.cache/mess/d537-torfhuette-basis3/` und den beiden
Verzeichnissen `.cache/mess/d537-torfhuette-abnahme1/` und
`.cache/mess/d537-torfhuette-abnahme2/`. Die mittlere Bildrate bleibt stabil.
Die 60-FPS-Abnahme und die Spitzen sind offen. Die Filme liegen als
`.cache/bilder/D537/Fahlmoos-huette-Bewegung.mp4` und
`.cache/bilder/D537/Fahlmoos-moor-Bewegung.mp4` vor.

Der 152-m-Hoflauf bleibt mit der auflösungsunabhängigen Messsteuerung
vollständig. Zwei Gegenläufe über Hof und Weststraße bei 960 × 540
erreichten 59,50 und 59,48 FPS bei p95 18,1 und 18,2 ms, jeweils ohne
Intervall über 50 ms. Der Bericht liegt unter
`.cache/bilder/D537/hof-regression.json`.

## D538 – Weltstandard in beiden Regionen

Die regulären Spielansichten von Œntal und Fahlmoos verwenden den gemeinsamen
Weltstandard. Die Ortsakten bleiben reproduzierbare Referenzansichten.
`?weltlook=0` schaltet die neuen Weltvorgaben zurück. Für den historischen
Vergleich dient der D537-Produktionsbau. `?ziel=<ort>&weltlook=1` kombiniert
die Ortsakte mit dem Weltstandard.

- **Bebauung:** Regionaler LoD2-Datensatz in der Reihenfolge der Weltdatei.
  Für 1.914 von 2.033 Gebäuden im Œntal und 514 von 561 im Fahlmoos liegen
  amtliche Dachmaße vor. Für die übrigen 166 gilt der vorhandene
  Grundrissgenerator. Die beiden Torfhütten behalten ihre ausgearbeiteten
  amtlichen Dachkörper. Alle Häuser nutzen die gescannten Materialien,
  lokale Sockelabdunklung und deterministische Alterung. Belegte bewohnte
  Standorte, Zustandseinträge und Fassadenprofile steuern die Pflege.
- **Straßen und Gärten:** Rund 151,7 km lose Wege des 254,5 km langen
  Wegenetzes liegen auf ihren
  Geländedreiecken, auch an Kachelgrenzen mit verschiedenen LODs. Belegte
  Belagarten und vermessene Straßenkörper bekommen Vorrang vor der
  Wegklasse. Die vorhandenen Gartengrundrisse prüfen Wege, Nachbarhäuser,
  Bodenneigung und Wassertiefe. Die Geometrieprobe ermittelte 758 Parzellen
  im Œntal und 297 im Fahlmoos. Gefleckte Erde und beschädigte Zäune
  kennzeichnen ungenutzte Parzellen.
- **Landschaft:** Vorhandene Grasbüschel, Kiefern und Laubbestände,
  strukturierte Felslagen, Feuchteübergänge und DGM1-Fernringe gelten für
  die Fläche. Die aus Zielbild und Modellhof übernommenen Bauwerke
  erscheinen im regulären Spiel. Ortsgebundene Einstellungen behalten
  ihre jeweiligen Vergleichsprofile.
- **Story-Orte:** Eine zusammenhängende Kreuzotter-Silhouette liegt am
  Brutmutter-Ort auf dem Moorboden. Auslöser, Questzustand und Kampf bleiben
  an derselben Regenten-ID. Das eigene Inkubator-Modell steht noch aus.
- **Betrieb:** Farbe und Normale der gemeinsamen Scans werden wiederverwendet.
  Nachladende Geländekacheln und Aufsätze wechseln zusammen mit Zeitbudget.
  Kacheln ohne Weg-, Wasser-, Haus- oder Gartenquelle zählen beim Erstaufbau
  nicht mehr gegen das Bandbudget.

Das Prüfmanifest entsteht aus dem Bestand und wählt 40 Kameras für 18
Flächenfelder (neun pro Region), Landschaftstypen und Story-Anker aus. Der
Schalter `--alle-orte` nimmt alle 58 Story-Anker auf (88 Kameras). Bilder und
Bildzeiten werden getrennt aufgenommen.

```bash
npx tsx tools/weltabnahme.ts > .cache/bilder/D538/weltproben.json
node tools/mess/weltbilder.mjs <neuer-name> <port> .cache/bilder/D538/weltproben.json
node tools/mess/ortsrunde.mjs <neuer-name> <port> 2 --welt .cache/bilder/D538/weltproben.json
```

**Bildabnahme.** 40 dokumentierte Bildpaare ohne Browser- oder Shaderfehler,
mit derselben festen Kamera und zwei Sekunden Vorlauf nach Ladeende. Die
Vergleichstafeln liegen unter `.cache/bilder/D538/Welt-Oental.jpg` und
`.cache/bilder/D538/Welt-Fahlmoos.jpg`. Die korrigierte Regenten-Darstellung
ist in `.cache/bilder/D538/Brutmutter-Welt.jpg` aus dem letzten Produktionsbau
festgehalten. Die Häuser und die Übergänge der
Hauptwege ändern sich deutlich. Die Unterschiede am Moor sind kleiner.
An einigen Hängen bleiben abrupte Fernkanten sichtbar, und manche Kronen
wirken schematisch. Der Abgleich einzelner Fassaden mit Geländefotos steht aus.

**Bildzeiten am M1.** D537- und D538-Produktionsbauten, Chromium mit Metal,
1440 × 900, DPR 1, gleicher Startpunkt und Blickwinkel. Pro Prüfpunkt
12 Sekunden mit Bewegungseingabe nach 15 Sekunden Vorlauf. Die Zeiten
stammen aus `requestAnimationFrame` und schließen die Bildausgabe ein.

| Prüfpunkt | FPS vorher → nachher | p95 vorher → nachher | Intervalle > 50 ms vorher → nachher |
|---|---:|---:|---:|
| Fahlmoos, Siedlung | 57,44 → 59,58 | 18,5 → 18,4 ms | 3 → 0 |
| Fahlmoos, Ufer | 58,43 → 59,59 | 18,3 → 18,3 ms | 3 → 0 |
| Fahlmoos, Moor | 57,67 → 58,18 | 18,4 → 18,4 ms | 4 → 2 |
| Œntal, Stauwehr | 55,95 → 57,52 | 18,6 → 18,6 ms | 4 → 3 |
| Œntal, Siedlung | 54,43 → 59,59 | 33,3 → 18,4 ms | 10 → 1 |
| Œntal, Hang | 57,59 → 59,76 | 18,5 → 18,3 ms | 2 → 0 |

In Summe 26 → 6 Intervalle über 50 ms. Die höchste Spitze bleibt am
Stauwehr und sinkt von 199,9 auf 151,1 ms. Alle sechs Mittelwerte liegen
über 50 FPS. Das 16,67-ms-Budget für durchgehende 60 FPS bleibt offen.
Die Läufe sind Stichproben mit je einer Wiederholung pro Bau, während im
Hintergrund einzelne Build- und Testschritte liefen. Rohdaten liegen in
`.cache/mess/d538-bewegung-vorher/` und `.cache/mess/d538-bewegung-nachher/`.
Eine Wiederholung ergab 57,59 FPS im Moor
(maximal 67,2 ms) und 56,65 FPS am Stauwehr (maximal 133,2 ms). Die Spitzen
sind damit weiterhin messbar. Der abschließende Lauf am Brutmutter-Ort
erreichte 58,35 FPS, p95 18,6 ms und zwei Intervalle über 50 ms.

**Technische Abnahme.** TypeScript, Produktionsbau, Testskript, Schema,
Qualitäts-, Geometrie- und Maßstab-Tor liefen durch. Das Qualitätstor
meldet vier Warnungen, darunter das bestehende Materialbudget. Zusätzlich
wurde die Hausgeometrie aller 2.594 Grundrisse mit dem Weltprofil gebaut
und auf endliche Koordinaten und gleich lange Materialattribute geprüft.

## D539 – Wald, Gebäudeverfall und Straßenmobiliar

Flo wünscht deutlich bessere Bäume und stärker verfallene Häuser, Gärten
und Straßenausstattung. Im regulären Weltprofil beider Regionen aktiv.
`?weltverfall=0` nimmt die D539-Änderungen für einen isolierten Vergleich
zurück. Die historischen Ortsprofile ohne Weltstandard behalten ihre
Referenzdarstellung.

- **Baumkronen:** Mehr Breite und Volumen für Fichten und Buchen bei den
  vorhandenen Dreieckszahlen. Nah- und Mittelstufe verwenden dieselbe
  Verformung, die Fernkarten folgen der Silhouette. Unterwuchs in
  Lichtungen und kürzerer Wuchs im Moor variieren die Höhenschichtung.
  Die CPU-Prüfung aller 16 Baumdateien ergab aus sechs Blickrichtungen
  77–110 % mehr projizierte Kronenfläche bei Fichten und 40–72 % bei Buchen.
  Nah- und Mittelstufe überdecken sich zu 98,7–99,8 %.
- **Häuser:** Feuchtespuren, abgeplatzter Putz mit sichtbarem Bruchstein,
  einzelne ausgerissene Bretter und zerbrochene Scheiben mit Laibungen.
  An einer Auswahl aufgegebener Häuser sind Dachfelder abgesackt oder
  offen. Vermessene Dachkörper, Fassadenprofile und erfasste Nutzung
  steuern Form und Zustand. Vollständiger Geometrieaufbau aller 2.594
  Grundrisse; Dreieckszahl für Häuser +6,9 % im Œntal und +7,4 % im
  Fahlmoos, mit gleichbleibender Material- und Batchstruktur.
- **Gärten:** 1.043 aufgegebene Parzellen erhalten Beetreste, Horste und
  vereinzelt liegende Zaunriegel. Wege und Eingänge bleiben frei. Die
  Details liegen in der vorhandenen Kachelgeometrie und laufen in der
  Ferne gestuft aus. Gepflegte Gärten und gestaltete Einzelbeete behalten
  ihre Zustandsvorgaben.
- **Straßenausstattung:** 139 Laternen und 263 Schilder zusätzlich. 33
  Objekte basieren auf konkreten OSM-Knoten, 369 auf kartierter
  Beleuchtung und den Straßennamen realer Kreuzungen. Ein Punkt auf der
  Fahrbahn wird seitlich angesetzt, und Gebäude und Wasser sind gesperrt.
  Beschädigte Masten, offene Lampenköpfe, ausgeblichene Beschichtung,
  abgeplatzte Schildkanten und Rost variieren nach Zustand. Die Objekte
  stehen in 192-m-Kacheln mit Instanzen und lokalen Schildatlanten.
  [Datenherkunft](../assets/HERKUNFT.md#straßenmobiliar-d347).

**Bildabnahme.** Zwölf A/B-Paare bei 1440 × 900 und identischer Kamera,
mit zwei Sekunden Abstand zum jeweils gemeldeten Ladeende. Browser und
Shader meldeten keine Fehler. Tafeln unter `.cache/bilder/D539/`:
`Wald-Abnahme.jpg`, `Haeuser-Gaerten-Abnahme.jpg`, `Strassenraum-Abnahme.jpg`.
Breitere Kronen ändern die Waldsilhouette deutlich. Einige Astetagen
bleiben in Spielnähe als flache Blattgruppen sichtbar. Dichtes Gras
verdeckt einen Teil der Beetrelikte in Fahlmoos.

**Bildzeiten am M1.** D538 gegen D539, Chromium mit Metal, 1440 × 900,
DPR 1, gleicher Startpunkt und Blickwinkel. Je 12 Sekunden Bewegung
nach 15 Sekunden Vorlauf.

| Prüfpunkt | FPS vorher → nachher | p95 vorher → nachher | Intervalle > 50 ms vorher → nachher |
|---|---:|---:|---:|
| Fahlmoos, Siedlung | 59,59 → 59,51 | 18,2 → 17,9 ms | 0 → 1 |
| Fahlmoos, Moor | 57,92 → 56,51 | 18,5 → 31,4 ms | 3 → 2 |
| Œntal, Siedlung | 59,75 → 59,84 | 17,8 → 18,1 ms | 0 → 0 |
| Œntal, Hang | 59,84 → 59,59 | 18,2 → 18,3 ms | 0 → 0 |

Der erste D539-Lauf im Moor erreichte 56,09 FPS bei p95 31,7 ms und einer
Spitze von 100,1 ms. Die Abnahme verwendet die stärkere Durchbrechung der
Laubmassen und dauerhaft berechnete Weltmatrizen der Straßenobjekte. Die
Spitze im Moor sinkt auf 51,8 ms. Der p95-Wert bleibt höher als in D538.
Rohdaten: `.cache/mess/d539-bewegung-vorher/` und
`.cache/mess/d539-bewegung-abnahme/`.

**Technische Prüfung.** Produktionsbuild, TypeScript, automatisiertes
Testskript, Schema, Qualitäts-, Geometrie- und Maßstab-Tor durchgelaufen.
Das Qualitätstor meldet weiterhin vier Warnungen. Der OSM-Extrakt war
beim erneuten Export identisch. Alle 402 platzierten Straßenobjekte
wurden auf Wasserfreiheit, Gebäudefreiheit und endliche Geometrie geprüft.

## D540 – Welt Jahrzehnte nach dem Kollaps

Flo erinnert an den postapokalyptischen Zustand. Maßstab ist die
[Story-Bibel v2](design/BRACHLAND_Story-Bibel_v2.md) §4
mit 40–60 Jahren seit dem Kollaps und [ADR-0017](adr/0017-verfall-erzaehlt-zeit-flut-und-bewohnung.md).
Das Profil ist in Œntal und Fahlmoos regulär aktiv. `?kollaps=0` zeigt
den Stand von D539. Die Feinstruktur und Verfallsverteilung sind
Gestaltungsannahmen.

- 193 aufgegebene Häuser zeigen dachlose Mauerschalen mit Innenkante,
  einzelnen Fensterlaibungen, Bruchkronen und Restboden (147 im Œntal,
  46 im Fahlmoos). Andere aufgegebene Gebäude behalten die gemessene
  Grundform mit Teilbrüchen und gebrochenem Gebälk. Alle 2.594 Bestandsgrundrisse
  wurden gebaut und geprüft. Erfasste Bewohnung und Instandsetzung sind geschützt.
- 1.043 aufgegebene Gärten enthalten Gestrüpp, Reste ihrer Wege, wenige
  Zaunriegel und vereinzelt rostige Tröge. Schutt und Bewuchs bleiben
  im zulässigen Parzellenraum. Entfallene Zaun- und Beetflächen senken die
  aufsummierte Nahgeometrie der Gärten um 41–42 %.
- Abseits bewohnter Zugänge zeigt Asphalt unregelmäßige Risse,
  Deckenreste, Bodenablagerungen und einwachsende Randbuchten. Der
  Belag und die Grasfreigabe folgen demselben Aufbruchfeld. Die
  volle Straßenpflege liegt im Umkreis von 55 m, der Übergang läuft
  bis 74 m aus. Die Gehspur bleibt durchgängig.
- An den bestehenden Kartenankern stehen 44 umgestürzte Masten,
  50 weitere Mast- oder Armbrüche, 48 Schildstümpfe und 118 geknickte
  Tafeln. Liegende Masten werden auf Seitenraum und Gefälle geprüft.
  Außerhalb bewohnter Bereiche verblassen Schrift und Beschichtung stark.

**Bildabnahme.** Zehn Orte in beiden Regionen mit gleicher fester
Spielkamera, 1440 × 900 und zwei Sekunden Abstand zum jeweils gemeldeten
Ladeende. Browser und Shader meldeten keine Fehler. Die Vergleichstafeln
liegen unter `.cache/bilder/D540/Ruinen.jpg` und `.cache/bilder/D540/Brachen.jpg`.

**Bildzeiten am M1.** D539 und D540 bei 1440 × 900, DPR 1, gleicher
Startposition und Bewegungsrichtung. Chromium mit Metal, 12 Sekunden
Bewegung nach 15 Sekunden Vorlauf.

| Prüfpunkt | FPS vorher → nachher | p95 vorher → nachher | Intervalle > 50 ms vorher → nachher |
|---|---:|---:|---:|
| Fahlmoos, Siedlung | 59,51 → 59,50 | 17,9 → 18,4 ms | 1 → 0 |
| Fahlmoos, Moor | 56,51 → 54,62 | 31,4 → 32,9 ms | 2 → 4 |
| Œntal, Siedlung | 59,84 → 59,68 | 18,1 → 18,1 ms | 0 → 0 |
| Œntal, Hang | 59,59 → 59,51 | 18,3 → 18,3 ms | 0 → 1 |

Die höchste Spitze liegt im ersten Moorlauf bei 114,7 ms. Die Wiederholung
erreichte 56,51 FPS, p95 32,3 ms und eine Spitze von 51,0 ms. Drei Intervalle
lagen über 50 ms. Rohdaten liegen in
`.cache/mess/d539-bewegung-abnahme/` und `.cache/mess/d540-bewegung-nachher/`.
Der Einzelbericht liegt in `.cache/mess/d540-moor-wiederholung/bericht.json`.

**Technische Abnahme.** TypeScript, Produktionsbuild, Testskript, Schema,
Qualitäts-, Geometrie- und Maßstab-Tor sind durchgelaufen. Das Qualitätstor
meldet die vier bestehenden Warnungen. Der Haus-Gegenlauf mit `kollaps=0`
ist in der Geometrie bitgleich zu D539.

## D541 – Grashalme der ungemähten Wiese

Im [Reel von Muhammad Bilal Khan](https://www.instagram.com/reel/DgX0f8CN3gP/) sind an der Wegkante lange, seitlich überhängende Blätter über einer dichten, dunkleren Schicht sichtbar. Im bisherigen offenen Œntal bestanden im selben Abstand auffallend breite und nahezu gleich geneigte Spitzen. Der eigene Atlas in `public/material/wiesengras.webp` enthält vier Gruppen mit je 176–210 Blattspreiten, knickender Mittelrippe, trockenen Halmen und unterschiedlich häufigen Rispen. Der Generator `tools/wiesengras.py` reproduziert die 452.974 Bytes aus festen Seeds. Herkunft und Lizenz stehen in `assets/HERKUNFT.md`.

`wiesenbild=5` ist der Standard des regulären Grasteppichs in Œntal und Fahlmoos sowie am Stauwehr. Die gesonderte Fotowiese in Milbing und explizite historische Grasprofile behalten ihren eigenen Bewuchs. Je Wurzel tragen zwei unterschiedlich ausgerichtete, im Wind gebogene Flächen die Blattkonturen. Das Geländegefälle aus den vier Wuchsproben richtet die breite Basis am Hang aus. Niedriger Nachwuchs und höhere Altgräser teilen sich einen mit der Deckung gefilterten Farbatlas. Die niedrigen Stellen im Moor und die Sperren für Wasser und Wege werden weiter im Weltfeld berechnet. Für die ältere normale Œntal-Wiese gilt `wiesenbild=4`, für den früheren Moorpfad `wiesenbild=0` und für das historische Stauwehr `uferhalme=3`.

Die Spielaufnahmen vergleichen die Produktionsbuilds D540 und D541 mit gleichen Blickpunkten, Ladepause und Zeitfortschritten. `tools/mess/wasser-blicke.json#offenwiese` enthält 65, `#wehrweg` 85 Kamerapositionen. Die mittlere Distanz der ersten Probe zeigte zu dunkle einzelne Horste. Im finalen Lauf gehen Farben über 4–25 Meter in das örtliche Grün über. Bildpaar und gemeinsamer Film liegen in `.cache/bilder/D541/Wiese-im-Spiel.jpg` und `.cache/bilder/D541/Wiesenvergleich.mp4`. Die Zeitmessungen liefen gesondert im Spiel bei 1440 × 900 und DPR 1 nach 15 Sekunden Vorlauf.

| Lauf auf dem Apple M1 | FPS vorher → nachher | p95 vorher → nachher | Spitze vorher → nachher | Frames über 50 ms vorher → nachher |
| --- | ---: | ---: | ---: | ---: |
| Offene Wiese Œntal | 59,3 → 56,8 | 18,4 → 18,4 ms | 117,0 → 400,0 ms | 1 → 4 |
| Offene Wiese Fahlmoos | 59,9 → 59,9 | 18,2 → 18,1 ms | 34,3 → 35,0 ms | 0 → 0 |
| Weg am Stauwehr | 24,6 → 33,8 | 65,5 → 35,2 ms | 482,1 → 133,3 ms | 33 → 8 |

Die bewegungskorrigierte Dunkelpixel-Stichprobe der offenen Wiese sank im p95 von 0,170 auf 0,087 %, am Weg von 0,036 auf 0,029 %. Sie misst dunkle Einzelframes auch bei Parallaxe und Wind. Keine der beiden Aufnahmen meldete Browser- oder Shaderfehler. Am Stauwehr bleiben 50 FPS offen. Materialtor 0 Blocker und vier Warnungen, davon 28,8 MB Material bei einem Budget von 12 MB.

Wiederholung in umgekehrter Reihenfolge auf der offenen Œntal-Wiese: 59,3 → 59,3 FPS, 18,3 → 18,2 ms p95, 116,7 → 116,6 ms Spitze und 1 → 1 Intervalle über 50 ms. Der 400-ms-Einzelframe des ersten neuen Laufs trat im zweiten Lauf nicht wieder auf.

## D542 – Hangwiesen, Gehölze und verfallene Siedlungen

Der dunkle Streifen in der Referenzfahrt am Stauwehr gehört zur asphaltierten Erlacher Straße (OSM 188944020). Das Raster führt die Böschungen beiderseits größtenteils als Wald. Der Grasteppich berücksichtigt jetzt die tatsächliche Entfernung zum nächsten Wegrand, das Gefälle und kleinräumig wechselnde Standortbedingungen. Der Saum läuft seitlich in den schattigen Wald aus. Die Straßendecke des Stauwehrprofils verwendet die Bruch- und Wuchsregel des regulären Spiels. Der Wuchsanteil im 1-m-Feld stieg in 748 trockenen Hangproben von 0,26 auf 0,90 im Mittel. 143 Proben im Straßenkern und 335 Wasserproben blieben bei null. Diese Werte betreffen das Wuchsfeld, keine gemessenen realen Flächenanteile. Im Spiegelpass des Stauwehrprofils begrenzt der bereits vorhandene Projektionsausschnitt die Kamera auf den tatsächlich genutzten Bereich der Spiegeltextur.

Die vier gebackenen Fichten haben durchgehende Äste und abwärts gerichtete Seitenzweige. In den Nahmodellen stieg die vertikale Ausdehnung zusammenhängender Nadelgruppen im Median von 0,37 auf 0,66 m, in 32 Fernansichten die vertikale Deckung von 0,32 auf 0,53 m. Die Nahmodelle kosten 5.342–5.660 Dreiecke pro Baum (zuvor 2.002–2.174), mittlere Modelle 2.446–2.588 (zuvor 1.601–1.738), Fernansicht je zwei. Die geometrische Silhouettenüberdeckung nah/mittel liegt bei den Fichten je Variante und Testauswertung zwischen 82 und 88 Prozent. Stammverlauf und Kronenasymmetrie variieren über Varianten und Instanzen. Fest in lokale Blender-Kulissen eingebackene Einzelbäume sind eine eigene Modellfamilie. In beiden Regionen bilden Sträucher unterschiedlich hohe Gruppen. Am Œntaler Straßenrand stehen im Prüfbereich sechs neue neben zwei bereits vorhandenen Sträuchern. Sieben zusätzliche Standorte liegen an der Wehrböschung.

7 Buswracks, 75 Pkw, 38 Schuppen, 41 niedrige Mauerreste und 143 Unrathaufen sind für beide Regionen zusammen gezählt. Busse werden an kartierten Haltestellen, die übrigen Relikte passend zu Straßen, Wirtschaftswegen und Freiflächen inszeniert. Die Wracks sind fiktiv. Die Platzierung berücksichtigt Wasser, Storyzugänge und Hindernisse. Pkw, Busse, geschlossene Hüttenwände und Mauern ergänzen die Spielerkollision. Das normalisierte 16-Bit-Positionsattribut des vorhandenen CC0-Pkw wird vor der Transformation in Gleitkommazahlen umgerechnet. Die Sichtprüfung fand vorher eine auf zwei Meter abgeschnittene Karosserie. Die gemessene Form ist jetzt 4,10 × 2,03 m. Alle Zeichnungen verwenden gruppierte Instanzen.

1.446 Häuser in Œntal und 422 in Fahlmoos erhielten neue Geometrie, darunter die 193 offenen Mauerschalen. Hinzu kommen plastische Ziegelkanten, einzelne lose Traufziegel und herausstehende Mauersteine. Versetzte Reihen von 23,6 × 31,2 cm, gewölbte Nasen und Putzabbrüche nutzen den vorhandenen Höhenatlas. Die Schichttiefe des abgeplatzten Putzes ist eine Schattierungsannäherung im Nahbereich. Der reale Rücksprung an Haus 226 ist 2,08 m tief. Die Hausgeometrie über die gesamte jeweilige Region wächst um 3,98 bzw. 5,22 %. Zahlen und Winkel siehe `.cache/bilder/D542/hausprofil-kontrolle.json`, `hausrelief-zahlen.json` und `fichten-astdicke.json`.

Reproduktion auf einem Produktionsbuild: `node tools/mess/weltbilder.mjs <neuer-name> <port> tools/mess/weltzustand-blicke.json`. Die Kamerafahrt am Hang verwendet `tools/mess/wasser-blicke.json#wehrweg`. Der Ausgangsbuild ist D541. Laufzeitproben erfolgen bei 1440 × 900 und DPR 1 nach 15 s Vorlauf unabhängig von der Aufnahme.

Der erste D542-Stand erreichte im Œntaler Wald 39,5 und 40,1 FPS gegenüber zweimal 57,5 FPS in D541. Ohne die neue Hangwiese waren es 39,2 FPS. Am Stauwehr lag eine entsprechende Gegenprobe bei 33,0 FPS. Die Böschungsregel erklärt damit den Einbruch im Wald nicht. Im Baummaterial entfallen die Abtastungen der Rinde auf Nadelpixeln und wiederholte Atlasproben am Silhouettenrand. Der erste Lauf mit diesem Material erreichte am Waldanker 47,4 FPS. Das Stauwehrprofil begrenzt das Einreichen der Grashorste zusätzlich mit dem bereits geprüften Wuchsfenster. Im synthetischen Test mit vier gemischten Feldern sinkt die Summe von 93.380 auf 52.512 Instanzen.

Die 15 festen Bildproben liefen ohne gemeldeten Browser- oder Shaderfehler. Beschriftete Paare liegen unter `.cache/bilder/D542/Hang-Baum-Strauch.jpg`, `Dach-und-Mauer.jpg` und `Hof-und-Strassenreste.jpg`. Die Kamerafahrten `hang-vergleich.mp4` (85 Bilder) und `fichte-vergleich.mp4` (60 Bilder) zeigen Kamera- und Windbewegung bei gleichmäßigem Aufnahmetakt. Die Bildraten stammen aus gesonderten frei laufenden Sprintmessungen. Die Prüfung auf kurzfristige schwarze Rechtecke ab acht Pixeln fand in beiden neuen Fahrten keinen Treffer.

Die letzte Fassung prüft die bereits geladenen Baumgruppen je Farb- und Schattenkamera getrennt. Nur vollständig unsichtbare Instanzen am Ende des Puffers entfallen. Die Netzgrenzen enthalten eine Windreserve. Am Waldanker sinkt die eingereichte Baumgeometrie des Farbpasses bei Blickrichtung 270° von 1.114.328 auf 957.470 Dreiecke, bei 315° von 866.904 auf 423.394. Test und letzte Fichtenfahrt lassen sich mit `tests/impostor.test.ts` und `tools/mess/weltzustand-blicke.json#fichtenfahrt` wiederholen.

| Spielbarer Sprint, M1 bei 1440 × 900 | D541 FPS | D542 FPS | D542 p95 in ms | D542 Spitze in ms | D542 Bilder über 50 ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| Œntaler Wald | 57,5 / 57,5 | 48,0 / 46,3 | 33,7 / 34,4 | 100,0 / 114,8 | 5 / 5 |
| Stauwehr | 37,4 / 33,7 | 24,5 / 32,8 | 84,4 / 35,3 | 867,8 / 131,3 | 35 / 11 |
| Fahlmooser Siedlung | 59,7 | 59,7 | 18,5 | 35,3 | 0 |

Jeder Eintrag nach dem Schrägstrich ist ein eigener Lauf. Im ersten Wehrlauf war die 868-ms-Unterbrechung besonders ausgeprägt. Diese Messung erfasst Browserintervalle und erlaubt keine eindeutige Zuordnung des Ausreißers zu GPU oder Systemlast. Die Mindestbildrate von 50 FPS ist am Wehr und im Wald verfehlt. Die Rohdaten der finalen Läufe liegen unter `.cache/mess/d542-{wald,wehr,siedlung}-abnahme*/bericht.json`. Produktionsbuild, Tests der Spiel- und Weltdaten, Geometrie- und Maßstabsprüfung bestanden. Das Qualitätsgate meldet vier Warnungen, darunter 29,6 MB Material bei einem Budget von 12 MB.

## D543 – Regionale Gehölze und Hausverfall nach Fotovorlagen

Die Fotos der Hochrunstfilze zeigen niedriges Kieferngebüsch auf Torf, lichte Moorbirken und höhere Bäume an trockeneren Rändern. In Fahlmoos unterscheidet der Generator Moorbulten, offene Wasserflächen und Moorsäume. In Œntal ergänzen Weißtannen den Bergmischwald. Die Rasterdaten bestimmen geeignete Standorte. Die einzelnen Pflanzen, ihr Alter und ihre Brüche sind Rekonstruktionen. [LfU, Moore um Raubling, Abb. 9–12](https://www.lfu.bayern.de/natur/natura2000_managementplaene/8027_8672/doc/8138_372/texte/de8138372_t_mt_ffin_nfin.pdf#page=20) · [AELF Traunstein, Bergwald](https://www.aelf-ts.bayern.de/forstwirtschaft/179850/index.php) · [LWF, Wuchs der Weißtanne](https://www.lwf.bayern.de/mam/cms04/biodiversitaet/dateien/w45_die_weisstanne_dendrologische_anmerkungen.pdf#page=2)

Vierzehn Baumformen decken Fichte, Rotbuche, Weißtanne und Moorbirke ab, mit je drei Renderstufen. Vier ausgewachsene Fichten tragen ihre tiefsten grünen Triebe bei 2 bis 29 Prozent der Baumhöhe. Die reife Weißtanne hat einen horizontalen Astaufbau und einen abgeflachten Wipfel. Ihre 8,32 m hohe Jugendform trägt einen spitzen Leittrieb und tiefere Astquirle. Die jungen Moorbirken im generierten Bestand messen 3 bis 6 m. Für die Sträucher gibt es je drei unterschiedliche Astgerüste. Deren Grundhöhen in Metern sind bei Hasel 0,78 / 2,45 / 4,65, bei Rotem Hartriegel 0,60 / 1,65 / 3,30, bei Faulbaum 0,66 / 2,05 / 4,30 und bei Latsche 0,45 / 1,35 / 2,10. Die einzelne Pflanze variiert um diese Höhe. Eine Hasel ist für das Kirchbachtal nachgewiesen, Hartriegel in der Nähe der östlichen Kartengrenze. [Haselfund](https://www.gbif.org/occurrence/5020736379) · [Hartriegelfund](https://www.gbif.org/occurrence/3955907515) · [LfL, heimische Gehölze](https://www.lfl.bayern.de/mam/cms07/publikationen/daten/informationen/heimische-gehoelze-unserer-kulturlandschaft_lfl-information.pdf) · [Naturhistorisches Museum Wien, Bergkiefer](https://flora.nhm-wien.ac.at/Seiten-Arten/Pinus-mugo.htm)

Die Zählung mit denselben Straßen-, Hütten- und Hofmasken wie im Spiel ergibt 61.670 Sträucher in Œntal und 71.190 im Fahlmoos, darunter 9.931 Moor-Latschen ausschließlich auf Moorboden. Die Entfernungsschritte lassen bei allen zwölf Formen die Blattdreiecke an ihren Positionen stehen. Das vereinfachte Grobholz spart in der Fernstufe je nach Form 31 bis 53 Prozent der Dreiecke.

Der Nachweis der Altersformen prüft Höhe und Brusthöhendurchmesser an den exportierten GLBs. Die 1.956 jungen Weißtannen in Œntal erreichen mit Standortskalierung 3,4 bis 13,4 m (Median 7,1 m). Bei der Jungtanne nehmen Zweige und Nadeln im unteren Fünftel der acht Fernansichten im Mittel 43 Prozent des Bildstreifens ein, bei der alten Tanne rund 3 Prozent. Die abgebildeten Modellgrößen und Maßstäbe stehen in `.cache/bilder/D543/Baumformen.jpg` und `Gehölzbibliothek-final.jpg`.

Vorlagen für Dach und Wand waren die historischen Aufnahmen des Wastlhofs vor der Sanierung und der erhaltene Einfirsthof aus Rottau. An 944 Œntaler und 268 Fahlmooser Häusern ändern sich Netz und Material. Darunter sind 436 beschädigte Traufen, 753 Wandflächen mit zurückliegendem Putz und 727 verzahnte Blockecken. Die Merkmale überschneiden sich. 234 Häuser haben einen größeren Eckbruch, bei 132 davon öffnet sich die Schalung. Die Summe der Gebäudedreiecke über die jeweilige Region steigt um 5,95 bzw. 7,59 Prozent. Einzelne Befunde und Prüfstrahlen stehen in `.cache/bilder/D543/haus-foto-messwerte-final.json` und `haus-eckbruch-tiefenvergleich.json`. [Wastlhof in Siegsdorf](https://www.hypo-kulturstiftung.de/denkmalpreistraeger/kulturstiftung/preistraeger/details/wastl-bauernhof/) · [Weißenbachgütl aus Rottau](https://www.glentleiten.de/sammlung-haeuser/kleinanwesen-aus-rottau-weissbachguetl/)

Die Kameraakte `tools/mess/regionalwuchs-blicke.json` dient als Eingabe für `tools/mess/weltbilder.mjs`. Der Schlüssel `#hausfahrt` steuert die bewegte Ansicht mit `tools/mess/ortsblick.mjs`. Der Wald nutzt dieselbe Fichtenfahrt wie D542. Die Strauchtafel mit den tatsächlichen Spielmaterialien erzeugt `node tools/mess/strauchtafel.mjs <vite-port> <neuer-pfad.jpg>` bei einheitlichem Metermaßstab.


Auf geneigten Ziegeldächern bleiben freigewaschene Pfannen zwischen feuchteren Moosnestern sichtbar. Einzelne feine Polster folgen den Vertiefungen der überlappenden Ziegel. Spielbilder bei identischer Kamera und Beleuchtung zeigen `.cache/bilder/D543/Vergleich-Wald-und-Strauch.jpg` und `.cache/bilder/D543/Vergleich-Haeuser.jpg`. Die Kamerafahrten `Vergleich-wald.mp4` (60 Bilder) und `Vergleich-haus.mp4` (64 Bilder) verwenden H.264. Das Spielbild wurde für die Aufnahme in festen Schritten von 40 ms ausgegeben. Die FPS-Messungen laufen separat in Echtzeit.

Zusatzprobe am Stauwehr mit identischer Himmelsdarstellung und späterem Zeichenzeitpunkt. Im Hauptbild stimmten 1.296.000 Pixel überein. Im direkten Sprint stieg das Mittel von 28,8 auf 30,6 FPS, bei einem vorherigen unveränderten Lauf mit 32,9 FPS. Damit liegt die Änderung innerhalb der beobachteten Streuung. Die Renderreihenfolge bleibt erhalten. Der Schattenpass reichte im Stand 2,16 Millionen Dreiecke ein. Die Wasserspiegelung zeichnete 1,58 Millionen Dreiecke für 870 × 422 Pixel. Rohdaten liegen in `.cache/mess/d543-wehr-himmel-sprint/` und `.cache/mess/d543-wehr-himmel-kontrolle/`.

| M1, 1440 × 900, DPR 1, gleicher 12-s-Sprint | D542 FPS | D543 FPS | D543 p95 (ms) | D543 Maximum (ms) | D543 Frames >50 ms |
|---|---:|---:|---:|---:|---:|
| Œntaler Wald | 46,7 | 53,0 | 33,3 | 101,5 | 4 |
| Œntaler Wald, Wiederholung | 46,7 | 55,7 | 18,7 | 100,9 | 7 |
| Fahlmooser Siedlung | 59,8 | 59,9 | 18,3 | 31,3 | 0 |
| Stauwehr | 32,8 | 33,6 | 35,2 | 132,0 | 6 |

Alle vierzehn finalen Spielansichten liefen ohne gemeldeten Browser- oder Shaderfehler. In den beiden neuen Fahrten fand die Schwarzblockprobe keine kurzfristigen schwarzen Rechtecke ab acht Pixeln. Das 50-FPS-Minimum bleibt am Stauwehr und in einzelnen Waldframes offen. Die Materialdateien belegen zusammen 32,9 MB bei einem Projektbudget von 12 MB.

Der automatische M1-Hoftest absolvierte die 152-m-Route über Hof und Weststraße bei 960 × 540 zweimal. Mit 59,1 und 59,5 FPS, p95 18,4 und 18,3 ms und null Frames über 50 ms bestand er beide Fahrten. Die gesonderte Hofblitz-Probe meldete Maximum 0 in 680 Bildern über 47,8 m. Siehe `.cache/mess/d543-hof-abnahme/ergebnis.json`.

## D544 – Waldstoffe, Gewässer und Bausubstanz

Die wiederholbaren Kameras liegen in `tools/mess/waldstoffe-blicke.json`. Referenz ist der spielbare D543-Build. Beide Bildstände verwenden dieselben Weltkoordinaten, Blickwinkel, Tageszeit und zwei Sekunden Vorlauf nach der Lademeldung. Die Kamerafahrten sind bei festem Zeitschritt aufgenommen. Die Bildratenmessung verwendet den unabhängigen Sprint im Produktionsbuild auf dem M1.

- **Wiesen und Waldholz.** Vier standortabhängige Wiesenformen verwenden einen gemeinsamen Atlas. In den zwei Regionen ergeben sich 4.948 liegende Stämme der beiden neuen Formen und 8.913 freigelegte Wurzelansätze am lebenden Stamm. Der Waldboden erhält geknickte Zweige und gewölbte Laubstreu. Standorte sind aus Region und Seed rekonstruiert. Die Wuchsformen orientieren sich an Fotobeispielen aus den Chiemgauer Alpen und Berchtesgaden.
- **Steine.** Im Œntal ergeben sich 10.632 gerundete Bach-/Ufersteine, 6.052 Schuttstücke und 1.765 Waldsteine. Im Fahlmoos sind es 7.027, 0 und 573. Die Gruppen liegen am passenden Fels oder an kartierten Gewässern, in feinen Moorgräben wird kein Bachkies ergänzt. Die Breite liegt bei ungefähr 5–42 cm. Die Instanzen im Nahbereich werden beim Wechsel der 32-m-Zelle aktualisiert. Die regionalen Felsbänke folgen der Hangnormalen und liegen an acht über den Grundriss verteilten Stellen auf. Die geschliffenen Köpfe nutzen zusammenhängende Normalen.
- **Biberklause.** Am belegten Standort bei Brannenburg liegt eine begehbare Kammer im Nagelfluh. Das Spielmodell misst 4,90 m in der Mündung und 3,65 m in der Tiefe. Im mittleren Gang bleiben an den Teststellen mindestens 2,22 m lichte Höhe. Die Maße und der Verfall sind eine Rekonstruktion. Koordinaten, Kameras und Geländeeingriff sind getrennt von den wiederverwendbaren Materialkarten. Boden, Deckentreffer, seitliche Hindernisse und Rückwand werden mit der echten Œntaler Höhenkarte geprüft.
- **Gewässer.** Alle 87 kartierten Stillgewässer erhalten innere Wasserpunkte und einen gemeinsamen horizontalen Spiegel für Darstellung und Wassertiefe. Am Bach folgen Wellen und Schaum der Fließrichtung und dem örtlichen Gefälle. Die türkise Platte im Steilstück ist in der Gegenprobe an der Kamera `fluss-34` verschwunden. [Steinbach bei Nußdorf](https://www.wwa-ro.bayern.de/projekte/hws_steinbach/index.htm) · [Rosenheimer Stammbeckenmoore, S. 6](https://www.landkreis-rosenheim.de/download/654/broschueren-publikationen/2191/life-naturprojekt-rosenheimer-stammbeckenmoore.pdf#page=6)
- **Häuser.** 594 Œntaler und 133 Fahlmooser Gebäude erhalten behauene Balkenlagen, die an den Öffnungen enden und bis zu 4,3 cm vorstehen. 21 mutmaßliche Betongaragen und das Schieberhaus tragen Schalungsspuren, Ausbrüche und Wasserläufer. An Garagentoren springt das Metall hinter einer gebrochenen Laibung um bis zu 23 cm zurück. Die Zuordnung der Garagen ist eine Annahme aus Gebäudetyp und Dachform. Die Hausgeometrie wächst über die gesamte jeweilige Region um 8,88 % und 8,41 %. Diese Zahl beschreibt die Modellmenge, keinen gemessenen Bildzeitaufschlag. Herkunft der Scans und Fotovorlagen steht in `assets/HERKUNFT.md`.

Die Vergleichsbilder stehen unter `.cache/bilder/D544/` in `Wiese-und-Wald.jpg`, `Fels-und-Wasser.jpg`, `Felshang-Wurzel-und-Kammer.jpg`, `Holz-und-Beton.jpg` und `Betongarage-1145.jpg`. Die Kameraakte enthält die Wege `wiesenfahrt`, `weiherfahrt`, `holzfahrt`, `betonfahrt` und `kammerfahrt` für `tools/mess/ortsblick.mjs`.

| Gleicher 12-s-Sprint, M1, 1440 × 900, DPR 1 | D543, frühere Abnahme in FPS | D544, erster Lauf in FPS | D544, Schlusslauf in FPS | p95 / Spitze im Schlusslauf | Bilder >50 ms im Schlusslauf |
|---|---:|---:|---:|---:|---:|
| Œntaler Wald | 53,0 / 55,7 | 46,4 | 52,4 | 33,4 / 148,2 ms | 10 |
| Fahlmooser Siedlung | 59,9 | 58,2 | 54,0 | 18,5 / 599,9 ms | 6 |
| Stauwehr | 33,6 | 13,1 | 31,7 | 35,3 / 366,6 ms | 7 |

Die Schlussläufe wurden nach den Bildaufnahmen nacheinander gemessen. Ein zusätzlicher D543-Gegenlauf am selben Vormittag bei gleichzeitig laufenden Messarbeiten lag bei 17,0 FPS im Wald und 21,4 FPS am Wehr. Die Streuung erlaubt keine sichere Zuordnung des Mittelwertunterschieds zu einer einzelnen Werkstoffänderung. Das durchgängige 50-FPS-Ziel bleibt offen. Rohdaten liegen unter `.cache/mess/d544-{wald,dorf,wehr}-schluss/bericht.json`. Das Materialtor meldet 0 Blocker und 4 Warnungen, davon 33,6 MB Material bei einem Budget von 12 MB. Das Standard-Geometrietor meldet 0 Blocker, das Maßstabstor 0 Verstöße.

Die Hofroute durchlief den unveränderten automatischen 960-×-540-Test zweimal hintereinander mit 58,3 / 59,5 FPS (p95 18,5 / 18,3 ms). Im ersten Lauf traten am Hof drei Ausreißer von 83,3, 65,4 und 66,7 ms auf. Im zweiten Lauf betrug das Maximum 33,4 ms, kein Bild überschritt 50 ms. Das bestehende Tor erlaubt maximal zwei solche Bilder je Lauf und wurde verfehlt. Ein früheres Laufpaar unter zusätzlicher Rechenlast lag bei nur 45,4 / 28,1 FPS. Die Messdaten beider Serien bleiben unter `.cache/mess/d544-hof-abnahme/ergebnis.json` und `.cache/mess/d544-hof-erstlauf/ergebnis.json` erhalten.

Bei geschliffenen Felsköpfen wird die Texturprojektion je Dreiecksfläche bestimmt, die Lichtnormale kann über die gemeinsame Kante hinweg weich verlaufen. Die Gegenprobe am selben Felshang zeigte zuvor eine helle, unscharfe dreieckige Fläche. Der finale Bildstand unter `.cache/bilder/d544-felsprojektion/felsruecken.png` zeigt an der Stelle durchgehende Gesteinskörnung. Der Regressionstest kontrolliert die Projektionsachse an jeder Ecke der beiden geschliffenen Varianten.

Der H.264-Vergleich `.cache/bilder/D544/Wald-Wasser-und-Haeuser.mp4` zeigt fünf deckungsgleiche Kamerafahrten über zusammen 11,84 Sekunden. Oben läuft D543, unten D544. Die automatische Schwarzblockprobe fand in 296 neuen Einzelbildern der fünf Fahrten keine kurzen schwarzen Rechtecke. Auf feines Blatt- oder Halmflimmern reagiert dieser Test nicht. Die mobile Kurzansicht liegt unter `.cache/bilder/D544/Vergleich-mobil.webp`.

Abschließende M1-Wiederholung nach der Korrektur der Felsprojektion, mit denselben drei Strecken und 1440 × 900. Rohdaten unter `.cache/mess/d544-{wald,dorf,wehr}-felsprojektion/bericht.json`.

| Abschnitt | Mittlere FPS | p95 (ms) | Maximum (ms) | Frames >50 ms |
|---|---:|---:|---:|---:|
| Wald | 55,8 | 32,4 | 100,0 | 4 |
| Siedlung | 59,5 | 18,1 | 83,4 | 1 |
| Stauwehr | 33,2 | 35,2 | 115,1 | 11 |

## D545 — Straßenwuchs nach Nutzung

Die Kameraakte `tools/mess/strassenwuchs-blicke.json` folgt der Sulzbergstraße im Œntal (OSM 30052189) auf Augenhöhe für fünf Meter. `ortsblick.mjs` spielt für alle Zustände dieselben 70 Kamerabilder bei gleicher Tageszeit und 55° Sichtfeld ab. Die beiden Diagnoseparameter überschreiben ausschließlich den angegebenen Weg. Beispiel für den Vergleich auf einem laufenden Produktionsbuild:

```sh
node tools/mess/ortsblick.mjs 'tools/mess/strassenwuchs-blicke.json#fahrt' .cache/bilder/D545/genutzt-final 4173 'strassenprobe=genutzt'
node tools/mess/ortsblick.mjs 'tools/mess/strassenwuchs-blicke.json#fahrt' .cache/bilder/D545/aufgegeben-final 4173 'strassenprobe=aufgegeben'
```

Der Straßenzustand ergibt sich im Spiel aus der Entfernung zu bewohnten Orten und Zufluchten sowie dem hinterlegten Verfall des Wegs, soweit eine Angabe vorliegt. Das beschreibt die fiktive Nutzung nach dem Kollaps. Das Œntal enthält OSM-IDs für alle 1.195 Wege. Die 478 Wege im älteren Fahlmooser Export besitzen Geometrie und Wegklasse. Dort greift die räumliche Regel. Bei der Gehölzverteilung unterscheidet der lokale Linienindex auch zwei unmittelbar benachbarte Wege ohne OSM-ID.

Gräser nutzen die Bruchstellen im Asphalt. Sträucher und Jungbäume ziehen aus dem angrenzenden Bestand an geeignete Stellen am Bankett. Das vorhandene Instanzbudget der Grasringe und die Gehölzmodelle bleiben erhalten. Kern der Fahrbahn, vermessene Zugänge, Wasser und Querungen bleiben frei. Die Tests prüfen die Feldattribute der gezeichneten Straße, einen zusammenhängenden Grasrand und die freien Standorte für Gehölze.

Im Standardlauf rücken im Œntal 7.494 Sträucher und 1.214 Jungbäume, in Fahlmoos 1.618 Sträucher und 206 Jungbäume auf neue Standorte. Die Zählung mit und ohne Umlagerung ergab 352.567 Prop-Instanzen im Œntal und 382.350 in Fahlmoos. Im Vergleich der Sulzbergstraße wechseln 72 Gehölze auf der Straße und drei Sträucher am angeschlossenen Weg ihren Standort. Bei Station 268 ±12 m stehen acht Sträucher und drei Nadeljungbäume zusätzlich am Bankett.

Die Spielaufnahme unter `.cache/bilder/D545/Sulzbergstrasse.mp4` zeigt oben die weiter genutzte, unten die aufgegebene Straße. Die Mobilfassung ist `Sulzbergstrasse-mobil.webp`. `Vorher-Nachher.jpg` und `Vorher-Nachher.mp4` vergleichen den regulären Spielstand mit D544. Für die 70 Bilder der aufgegebenen Variante fand die Schwarzblockprobe keine kurz aufblitzenden schwarzen Rechtecke.

| 12-s-Lauf ab Sulzbergstraße, M1, 1440 × 900, DPR 1 | Mittlere FPS | p95 (ms) | Maximum (ms) | Bilder über 50 ms |
|---|---:|---:|---:|---:|
| D544, bisheriger Spielstand | 54,2 | 33,3 | 117,9 | 6 |
| D545, regulärer Spielstand | 55,4 | 18,7 | 182,9 | 5 |
| D545, regulärer Spielstand wiederholt | 56,1 | 18,6 | 150,0 | 3 |
| D545, Weg als genutzt gesetzt | 54,1 | 32,8 | 284,4 | 4 |
| D545, Weg als aufgegeben gesetzt | 55,9 | 31,8 | 134,2 | 3 |

Die Echtzeitläufe verwenden denselben Start (-353,74 m, -923,78 m, Blickrichtung 144°), Tasteneingabe, Tageszeit und Auflösung. Der aufgezeichnete Bildvergleich verwendet eine eigene feste Kamerabahn. Die Mittelwerte liegen über 50 FPS, einzelne Bilder überschreiten 20 ms deutlich. Rohmessungen unter `.cache/mess/d545-sulzberg-{vorher,spiel,wiederholung,genutzt,aufgegeben}/bericht.json`.

Der bestehende 152-m-Hoflauf bei 960 × 540 erreichte 59,3 und 59,0 FPS (p95 18,3 und 18,4 ms). Die längsten Frames dauerten 34,7 und 64,7 ms. Im zweiten Lauf lag ein Frame über 50 ms, im ersten keiner. Die Bildzeitwertung beider Läufe ist grün.

Die zweite Spielkamera bei (1257,39 m, 191,14 m) zeigt die bestehende Fahrbahn in Fahlmoos. Der Vergleich `.cache/bilder/D545/Fahlmoos-Bankett.jpg` verwendet dieselbe Blickrichtung, Uhrzeit und zwei Sekunden Vorlauf nach Ladebereitschaft. Im Hof-Blitztest blieben 665 Bilder über 48,8 m ohne Ausschlag, die HDR-Probe lieferte 342 gültige Bilder.

## D546 — Quellenbreite, Frostbruch und Materialvorlauf

Die Sulzbergstraße (OSM 30052189) ist mit 3 m Breite kartiert. Der Klassenwert von 5 m bestimmte zuvor die Spielgeometrie. Straße, Bewuchs, Straßenmobiliar und Terrainexport lesen jetzt die Quellenbreite. Ortsvermessene Profile bleiben vorrangig. Bei 164 Wegen im Œntal liegt ein Breitenwert vor, bei 149 ist er kleiner und bei zwölf größer als der Klassenwert. Fahlmoos verwendet mangels Quellbreiten weiter die Wegklasse. Die Zufallsfolge für den vorhandenen Waldbestand läuft von der ursprünglichen Wegsperre aus. Dadurch verändert ein schmalerer Weg die umliegende Vegetation nur lokal.

Aufgegebener Asphalt zeigt einen unregelmäßigen Wechsel aus Deckschichtresten, Schotter und dunklem Boden. Das Material nutzt die vorhandenen Farb- und Normalenkarten. Der erste Bildversuch erzeugte am Rand ein durchgehendes helles Band. Die endgültige Fassung begrenzt diese Aufhellung auf örtliche Kiesnester.

Der Profilvergleich verwendet einen zwölfsekündigen Lauf ab (-353,74 m, -923,78 m, 144°) im regulären Spiel. Holztexturen aus dem Startumkreis werden während des Ladens portionsweise vorbereitet. Das Klippenmaterial wird im Spielpass mit einer leeren Instanzliste vorbereitet, damit auch sein Beleuchtungsprogramm vor dem ersten Sichtkontakt zur Verfügung steht.

Bei der Fahrt überlappen sich die Suchkreise für Laubstreu und Bodenpflanzen. Das reguläre Spiel verwendet jetzt den begrenzten Zellenspeicher aus den Ortsrouten. Neue Zellen werden berechnet, zurückgelassene fallen aus dem Speicher. Beide Matrixvergleiche (`tests/streukarten.test.ts`, `tests/bodenpflanzen.test.ts`) prüfen bei bewegtem Mittelpunkt identische Instanzen und Reihenfolgen.

Im CPU-/WebGL-Profil des alten Stands dauerten sechzehn zuordenbare Texturübertragungen für Wurzeln, Stümpfe und Fels zusammen 186,0 ms. Am Felsen fielen 61,7 ms auf eine Abfrage des Shaderprogramms. In der Kontrollfahrt mit vorbereitetem Material erreichte keine dieser Operationen die Erfassungsschwelle von 2 ms. Einzelne lange Browserintervalle blieben. Die getrennten Echtzeitmessungen unten laufen ohne Profiler und Videoaufnahme. Profildaten unter `.cache/mess/d546-prof/bericht.json` und `.cache/mess/d546-prof-nachher/bericht.json`.

Die feste Kamerafahrt im Spiel steht unter `.cache/bilder/D546/Sulzbergstrasse-Waldboden.mp4`, die Mobilfassung unter `.cache/bilder/D546/Sulzbergstrasse-Waldboden-mobil.webp`. Die Schwarzblockprobe fand in 70 Bildern keinen Ausschlag. Die zweite Kamera in Fahlmoos zeigt einen Weg ohne eingetragene Breite (`.cache/bilder/D546/Fahlmoos-Bankett.jpg`).

| Sulzbergstraße, M1, 1440 × 900, DPR 1 | Mittlere FPS | p95 (ms) | Maximum (ms) | Bilder über 50 ms | Ladezeit (s) |
|---|---:|---:|---:|---:|---:|
| D545, Lauf 1 | 54,1 | 33,3 | 149,5 | 3 | 6,6 |
| D545, Lauf 2 | 56,5 | 18,6 | 117,2 | 3 | 6,4 |
| D546 mit Materialvorlauf, Lauf 1 | 57,7 | 18,6 | 49,5 | 0 | 7,0 |
| D546 mit Materialvorlauf, Lauf 2 | 56,0 | 31,8 | 85,1 | 3 | 7,5 |
| D546 mit Materialvorlauf und Zellenspeicher, Lauf 1 | 55,6 | 32,7 | 84,1 | 1 | 7,8 |
| D546 mit Materialvorlauf und Zellenspeicher, Lauf 2 | 55,7 | 32,4 | 48,5 | 0 | 7,1 |

Je zwölf Sekunden ab derselben Position mit identischer Eingabe. Rohdaten unter `.cache/mess/d546-{basis,final,waldboden}-{1,2}/bericht.json`.

Die separate 152-m-Route Hof–Weststraße (960 × 540) fuhr alle zwölf Wegpunkte ab. In der automatischen Wiederholung erreichten beide Fahrten 55,4 und 56,2 FPS. p95 lag bei 18,6 und 31,6 ms. Mit neun bzw. acht Bildern über 50 ms und Spitzen von 814,8 und 150,0 ms blieb das Bildzeittor rot. Der größte Hänger lag bei (1394 m, 409 m). An derselben Stelle zeigte das getrennte Profil überwiegend Wartezeit des Browser-Hauptthreads. Eine eindeutige Ursache für die 814,8 ms ist offen. Die Detail- und TAA-Prüfung bestand. Die übrigen Gates für Typen, Inhalte, Qualität, Geometrie, Maßstab, Index und Ledger bestanden ebenfalls.

Im anschließenden direkten Kontrollpaar aus den beiden Produktionsbauten lief D545 mit 58,9 FPS (p95 18,5 ms, Maximum 35,2 ms) und D546 mit 58,2 FPS (p95 18,6 ms, Maximum 49,9 ms). Beide hatten null Frames über 50 ms. Das belegt die Streuung der Hofmessung. Der automatische Doppeltest bleibt maßgeblich. Ergebnisse unter `.cache/mess/hoftest-1796308765023/ergebnis.json` und `.cache/mess/d546-hofkontrolle-{alt,neu}/bericht.json`.

## D547 — Waldwechsel und verwitterte Fahrbahn

In D546 fehlen in den Bildern 15 bis 19 des 70-Bilder-Gangs an der Sulzbergstraße mehrere Stämme, ihre Kronen und Schatten. Das macht einen ganzen Hang für 200 ms heller. Ein erneuter Lauf mit protokollierten Zeichenaufrufen zeigt am selben Punkt den Umbau der Nah- und Mittelgruppen. Zuvor hatte jede Baumgruppe ihren eigenen leeren Ladezustand. Beim Wechsel konnte React bisherige Instanzen bereits entfernen, während andere Gruppen noch ausstanden.

Der Baumwechsel verwendet jetzt einen gemeinsamen React-Suspense-Bereich und einen verzögert übernommenen Bestand aus Nahgruppe, Fernbündel und Übergangsband. Die bisherigen Bäume bleiben während des Wechsels sichtbar. Der Test `tools/mess/waldflimmerprobe.py` richtet aufeinanderfolgende Bilder über den optischen Fluss aus und misst vorzeichenbehaftete Helligkeitssprünge in einem 6 × 5-Raster. Der frühere Test auf schwarze Rechtecke prüft eine andere Fehlerart.

Die Materialregeln für aufgegebene Asphaltstraßen gewichten ehemaligen Radlauf, Fahrbahnrand und Wasserzulauf. Zusammenhängende Asphaltreste wechseln sich mit offenem Schotter und dunkleren feuchten Senken ab. Die Materialnormalen bilden Senken mit bis zu 5,3 cm Tiefe nach. Für Tritte und Kollisionen gilt weiterhin das Wegprofil. Der Kartendatensatz liefert die Lage und Breite, das Schadensmuster ist prozedural. Zwischenfassungen mit weich braunen Flecken und umlaufend dunklen Bruchrändern wurden verworfen.

Kamera, Zeit, Brennweite, zwei Endpositionen und 70 Aufnahmeschritte sind durch `tools/mess/strassenwuchs-blicke.json#fahrt` festgelegt. Die Abnahme verwendet die Spielkamera auf dieser Bahn ohne Video-Nachbearbeitung. Die Echtzeitfahrt startet separat bei (−353,74 m, −923,78 m, 144°) in 1440 × 900 auf dem M1. Die Video-Bildrate von 25 Bildern/s ist die Aufnahmerate.

Die Aufnahme D546 zeigt zwei große Sprünge bei 0,60 und 0,80 s. Im stärksten Rasterfeld betrugen sie +18,37 und −19,71 auf einer Skala von 0 bis 255. Zwei unabhängig geladene Aufnahmen D547 haben null erkannte Sprünge, mit maximal 0,99 bzw. 0,78 auf derselben Skala. Standbilder und Videos unter `.cache/bilder/D547/`: `Waldwechsel.jpg` zeigt Bild 16 im direkten Vergleich, `Fahrbahndetail.jpg` denselben Ausschnitt im Vordergrund bei Bild 35. `Sulzbergstrasse-mobil.mp4` zeigt nur D547, `Sulzbergstrasse-Vergleich.mp4` beide Stände. Rohclips und Einzelprüfungen liegen in `freigabe/` und `freigabe-wiederholung/`.

| Sulzbergstraße, 12 s je Produktionsbau | Mittlere FPS | p95 (ms) | Maximum (ms) | Frames über 50 ms |
|---|---:|---:|---:|---:|
| D546, Lauf 1 | 58,8 | 18,4 | 49,3 | 0 |
| D546, Lauf 2 | 57,2 | 18,7 | 34,8 | 0 |
| D547, Lauf 1 | 50,3 | 33,9 | 66,7 | 4 |
| D547, Lauf 2 | 52,7 | 33,4 | 99,9 | 4 |

Messdaten unter `.cache/mess/d547-{alt,welt}-{1,2}/bericht.json`.

Die zeitlich getrennte Serie oben zeigt auf derselben Maschine deutliche Schwankungen. In der anschließenden Kontrollserie wechselten die Bauten in der Reihenfolge D546, D547, D547, D546. D546 erreichte 59,1 und 58,3 FPS (p95 18,2 und 18,5 ms, Spitzen 34,6 und 50,7 ms). D547 erreichte 57,5 und 58,1 FPS (p95 18,6 und 18,5 ms, Spitzen 35,3 und 34,8 ms). Über 50 ms lag ein Bild in D546 und keines in D547. Dauerhafte 50 FPS sind auch mit diesen Werten nicht belegt. Rohdaten in `.cache/mess/d547-paar{1,2}-{alt,neu}/bericht.json`.

Die unabhängige 152-m-Route Hof–Weststraße bestand den automatischen Doppeltest mit 59,4 und 59,3 FPS, jeweils 18,3 ms p95. Die Maxima waren 68,6 und 35,2 ms, zusammen ein Bild über 50 ms. Die Hofblitzprobe umfasste 668 Bilder auf 48,8 m ohne Ausschlag (`.cache/mess/hoftest-1796311305761/`).


## D548 — Hangschutt am offenen Bankett

Auf der Sulzbergstraße ging der freigelegte graue Unterbau unmittelbar in die Wiese über. Das Wegmaterial legt jetzt an den Rändern aufgegebener Straßen Feinboden mit einzelnen gröberen Körnern ab. Vom höher liegenden Rand reichen die Ablagerungen weiter in den Belag hinein. Die Ausdehnung folgt den vorhandenen, ortsfesten Schadensfeldern. Als Näherung für den Eintrag dient das Quergefälle des gezeichneten Weges. Die Regel simuliert keine einzelnen Niederschlagsereignisse.

Das Material verwendet den vorhandenen Schotterscan und ein nach Pixelgröße gefiltertes Kieselrelief. Zusätzliche Wegnetze, Texturen oder Zeichenaufrufe sind dafür nicht erforderlich. Die Höhenwirkung der Körner ist optisch. Die vermessenen Milbinger Querschnitte mit Bord und Rinne haben einen eigenen Wasserabfluss und erhalten diese offene Ablagerung nicht.

Vergleich zur Freigabe D547 mit der festen Fahrt aus `tools/mess/strassenwuchs-blicke.json#fahrt` (70 Bilder, Tageszeit 0,26, Sichtfeld 55°). Die Bildzeitmessung läuft davon getrennt ab dem in derselben Akte angegebenen Start bei 1440 × 900.

Im Bild 35 ist am rechten Rand die Ablagerung zwischen gebrochenem Asphalt und den ersten Grasbüscheln zu sehen. Direktvergleich und Ausschnitt stehen unter `.cache/bilder/D548/Sulzbergstrasse.mp4` und `.cache/bilder/D548/Sulzbergstrasse-Detail.jpg`. Die Schwarzblockprobe und die aufeinander ausgerichteten Helligkeitsfelder melden für beide Stände jeweils null Ereignisse in 70 Bildern. Der größte Helligkeitssprung eines Rasterfelds lag bei 0,99 im Vorher und 1,04 im Nachher (Skala 0–255). Die Rohdaten der neuen Fahrt liegen in `.cache/bilder/D548/nachher/`.

| Sulzbergstraße, M1, je 12 Sekunden in Messreihenfolge | Ø FPS | p95 (ms) | Maximum (ms) | Frames über 50 ms |
|---|---:|---:|---:|---:|
| D547 vorher | 53,2 | 33,4 | 116,6 | 5 |
| D548 nachher | 53,0 | 33,4 | 65,8 | 4 |
| D548 Wiederholung | 56,1 | 32,5 | 48,6 | 0 |
| D547 Gegenlauf | 53,5 | 33,3 | 50,9 | 1 |

Rohdaten in `.cache/mess/d548-bankett-{a2,b1,b2,a3}/bericht.json`. Beide neuen Läufe erreichen im Mittel 50 FPS. Das 20-ms-Budget für durchgehend 50 FPS wird überschritten.

Die zweite feste Spielkamera zeigt den weichen, bereits erdigen Straßenrand in Fahlmoos. Im beschrifteten Paar `.cache/bilder/D548/Fahlmoos-Bankett.jpg` ist die Änderung aus Spielhöhe kaum zu sehen. Für Fahlmoos ist dies eine Sichtprobe im Stand.

Der separate 152-m-Hoftest (960 × 540) überschritt die bestehenden Bildzeitgrenzen. Die Läufe ergaben 59,3 und 58,4 FPS, 18,3 und 18,4 ms p95, Spitzen von 67,1 und 102,0 ms und zusammen sechs Frames über 50 ms. Das Milbinger Ortsprofil aktiviert den neuen Bankettshader auf dieser Route nicht. Im getrennten Diagnoselauf bei (1392,8 m, 411,0 m) fielen Texturübertragungen mit bis zu 175 ms beim Zeichnen einer Fichte in mittlerer Detailstufe auf. Etwa zwei Meter weiter dauerte eine Abfrage des zugehörigen Shaderprogramms 90 ms. Die Profilzeiten gehören nicht zur FPS-Wertung. Messung: `.cache/mess/hoftest-1796323895238/ergebnis.json`, Profil: `.cache/mess/hoftest-1796323895238-profil/bericht.json`.

Die direkt anschließenden Gegenläufe auf derselben Hofroute erreichten vorher 59,2 und 59,3 FPS (p95 18,4/18,3 ms, Spitzen 66,5/83,6 ms) und nachher 58,9 FPS (p95 18,5 ms, Spitze 81,5 ms). In allen drei Läufen lag jeweils genau ein Bild über 50 ms, bei (1391 m, 412 m). Der einzelne Gegenlauf ersetzt den fehlgeschlagenen Doppeltest nicht. Rohdaten unter `.cache/mess/d548-hofkontrolle-{alt1,alt2,neu1}/bericht.json`.


## D549 — Begehbare Asphaltbrüche

In der Sulzbergstraße wirkte die Fahrspur trotz der verwitterten Farbe eben. Im aufgegebenen Asphalt fehlen jetzt örtlich Stücke der Deckschicht. Die Referenzstelle misst längs 1,12 m, quer 0,89 m und ist an der tiefsten vermessenen Stelle 6,2 cm tief. An einer Seite stehen kurze Bruchflächen frei. Gegenüber laufen gekippte Schollen in ein flacheres Schotterbett aus. Dieselben Dreiecke bestimmen die Tritthöhe. Der Standort und die Form werden aus der Straße abgeleitet. Vermessene Sonderprofile und explizite Fremdbeläge behalten ihren eigenen Aufbau.

Für Details unterhalb dieser Größenordnung verwendet die Decke vier registrierte Kanäle aus dem Zweimeter-Scan *Worn Asphalt* von Amal Kumar (Poly Haven, CC0). So liegen Poren, helle Splittkörner, Rauheitswechsel und feines optisches Relief am selben Ort. Der Materialzuwachs beträgt rund 1,8 MiB. Das bestehende Materialbudget bleibt überschritten. In drei Referenzkacheln wächst das Straßenband auf der höchsten Detailstufe von 670 auf 1.958 Dreiecke. Die Brüche werden mit dem vorhandenen Straßenband gezeichnet.

Der Geometrietest prüft Sohlenhöhe, geschlossene Fahrfläche, Fremdbeläge und Kachelgrenzen bei zwei Detailstufen. Das Verfahren lässt Ausbrüche aus, deren Rand über die verfügbare Geländekachel hinausreichen würde.

Die erste Vergleichsfahrt mit der endgültigen Bruchform auf der Sulzbergstraße verwendet dieselbe Spielkamera, Ladezeit und Tageszeit wie D548 (70 Bilder, 1120 × 630, 55°). Die beschrifteten Bilder und der H.264-Film stehen unter `.cache/bilder/D549/final/Fahrbahn-Detail.jpg`, `.cache/bilder/D549/final/Spielperspektive.jpg` und `.cache/bilder/D549/final/Sulzbergstrasse.mp4`. Beim Vorbeigehen bleibt die gebrochene Flanke sichtbar. Der lokale Helligkeitskontrast im identischen Fahrbahnausschnitt aus Bild 35 steigt von 3,93 auf 5,27 Graustufen (Abstand vom lokalen 11 × 11-Mittel). Die mittlere Helligkeit ändert sich von 53,7 auf 52,6. Beide Fahrten zeigen null Schwarzblockereignisse und null abrupte Flächensprünge. Der größte gemessene Sprung in einem bewegungskorrigierten Feld beträgt 1,04 bzw. 1,05 auf der Skala 0–255.

| Erste Serie, M1, 1440 × 900, je 12 Sekunden | Ø FPS | p95 (ms) | Maximum (ms) | Frames über 50 ms |
|---|---:|---:|---:|---:|
| D548 vorher | 55,7 | 32,7 | 35,3 | 0 |
| D549 | 48,9 | 34,1 | 66,0 | 4 |
| D549 Wiederholung | 47,5 | 34,8 | 100,7 | 6 |
| D548 Gegenlauf | 51,3 | 33,5 | 68,3 | 4 |

Messdaten unter `.cache/mess/d549-asphalt-{alt2,final1,final2,alt3}/bericht.json`. Während der ersten Serie liefen weitere CPU-intensive Prozesse auf dem Referenzgerät. Beide D549-Durchläufe unterschritten im Mittel 50 FPS. Mit dieser Serie lässt sich der Anteil des Asphaltmaterials am Unterschied nicht zuverlässig isolieren.

Die Trittflächen wurden getrennt von der GPU vermessen. Auf 2.496 Positionen entlang des Straßenlaufs stieg die Rechenzeit je Sohlenabfrage im Median von 0,25 auf 0,72 µs, unmittelbar an der Bruchstelle auf 4.096 Positionen von 0,17 auf 1,30 µs (sieben Wiederholungen nach zwei Aufwärmdurchläufen). Zum Vergleich lieferte ein feineres Suchraster an allen 6.592 Punkten dieselben Höhen. Der Mehrpreis des bestehenden Rasters gegenüber D548 entspräche bei angenommenen 100 Sohlenabfragen pro Bild rund 0,05 bis 0,11 ms. Die tatsächliche Zahl der Abfragen pro Bild wurde hier nicht gemessen.

Für die Schlussfassung verwendet der Shader bei identischer Kornkoordinate in der Ferne die bereits gelesene Probe. Der eingesparte zweite Lesezugriff verändert weder den Maßstab noch die Schollen. Im getrennten 152-m-Hoftest bei 960 × 540 bestand diese Fassung beide Läufe mit 58,8 und 59,3 FPS. p95 lag bei 18,5 und 18,4 ms, die Maxima bei 83,3 und 67,4 ms. In jedem Lauf überschritt ein Bild 50 ms. Die separate Hofblitzprobe ergab null Ausschläge in 656 Bildern. Die Hofroute prüft ein eigenes Ortsprofil. Bericht unter `.cache/mess/hoftest-1796361577165/ergebnis.json`.

Die Vergleichsfahrt zur Schlussfassung liegt in `.cache/bilder/D549/freigabe/Sulzbergstrasse.mp4`. Der Vergleich aus Spielhöhe und der Ausschnitt für kleine Displays liegen daneben als `Spielperspektive.jpg` und `Fahrbahn-Detail.jpg`. In 70 Bildern blieben beide Flimmerprüfungen ohne Ausschlag, der größte Feldsprung lag bei 0,92/255. Der lokale Kontrast im gleichen Fahrbahnausschnitt betrug 5,27/255, sein p95 14,10/255 (D548: 3,93 bzw. 11,22).

| Schlussserie, M1, 1440 × 900, je 12 Sekunden | Ø FPS | p95 (ms) | Maximum (ms) | Frames über 50 ms |
|---|---:|---:|---:|---:|
| D548 vorher | 42,5 | 50,0 | 201,9 | 22 |
| D549 | 56,4 | 31,7 | 68,6 | 1 |
| D549 Wiederholung | 54,8 | 33,1 | 66,9 | 1 |
| D548 Gegenlauf | 56,7 | 31,9 | 35,2 | 0 |

Rohdaten unter `.cache/mess/d549-korn-{alt1,neu1,neu2,alt2}/bericht.json`. Beide neuen Läufe liegen im Mittel über 50 FPS. Die langen Einzelbilder bleiben sichtbar. Die alten Kontrollläufe weichen so weit voneinander ab, dass sich aus dieser Serie kein belastbarer FPS-Gewinn ableiten lässt.


## D550 — Diensthütte Hochrunst und Moorgräben

Am Ende des kartierten Graswegs in Fahlmoos stand ein generisches zweigeschossiges Haus. Die Diensthütte belegt jetzt ihren 5,30 × 3,75 m großen Grundriss. OpenStreetMap nennt die Inschrift mit Baujahr 1910 und Renovierung 2005. Ein passender amtlicher LoD2-Dachkörper lag für diese Hütte nicht vor. Die Höhe, das Schindeldach mit offenen Stellen, die beschädigte Schalung und der Türanschlag sind Spielgestaltung. [Kartiertes Gebäude](https://www.openstreetmap.org/way/560536986).

Hinterauers bestehender Auftrag „Die Karte hinter Glas“ führt zur Innenseite des aufgeschlagenen Türflügels. Der Fundort für Karte und Peilung liegt an dieser Stelle. Die Lesedistanz beträgt 1,75 m. Andere Fundstücke behalten ihre bisherige Darstellung und Reichweite. Standort, Kameras und Messfahrt stehen in `tools/ort/hochrunst.json`. Der reguläre Zugang funktioniert mitten in der Region und über `?ziel=hochrunst`. Die Kamerafahrten verwenden einen isolierten Spielstand mit bereits gelesener Karte. Die separate Fundprüfung beginnt mit einem leeren Spielstand.

Am geprüften Graben südlich der Hütte folgen unterbrochene Seggenhorste dem kartierten Ufer. Die Regel verwendet in Fahlmoos die vorhandenen Grabenlinien mit den OSM-Typen `ditch` und `drain` und hält Wegequerungen frei. Der Kartenbestand enthält 122 und 10 solcher Linien. Der Graben liegt rund 87 m von der Hütte entfernt. Die Landschaftsgestaltung orientiert sich an der Nutzungsgeschichte der regionalen Moore. [Gemeinde Raubling](https://www.raubling.de/freizeit-tourismus/erlebnis-moor/).

Der Terrainexport unterstützt jetzt `--region=fahlmoos`. Für die Studie lieferte `tools/terrainexport.ts 89.60 -1081.50 300 2 .cache/bilder/D550/hochrunst-terrain --region=fahlmoos --boeschung` im 300-m-Ausschnitt einen Gebäudeumriss und 13 Wege. Das regionale Grundgelände am Modellursprung liegt bei 11,056 Spielmetern.

Die Grundrisskollision der aktiven Hütte besteht aus Wänden und angeschlagenem Türblatt. Der Dielenboden liegt am Prüfort bei 11,223 m, die Schwelle bei 11,233 m. Die Regionsprüfung schickt die Figur durch dieselbe lichte Türöffnung in beide Richtungen, prüft Wand und Türblatt von beiden Seiten und vergleicht sichtbare und begehbare Bodenhöhe. Die trockene Bodenfläche und die kurze Lesedistanz gehören nur zum eingebauten Hausmodell.

Die Moorufer wachsen in beiden Bestandsformen aus einzelnen, in den Torf reichenden Blattspreiten. Der erste Entwurf mit geschlossenen Erdpolstern wirkte in Bewegung wie eine Reihe von Pflanztöpfen. In der übernommenen Fassung entfallen diese Körper. Die regionale Probe enthält 16.501 platzierte Horste. Das Fenster der Grabenkamera umfasst 104, das der Hüttenkamera fünf. Frustum und räumliche Zellen begrenzen die tatsächlich gezeichneten Instanzen. Die Darstellung benötigt höchstens zwei zusätzliche Zeichenaufrufe und keine neuen Bilddateien im Spiel. Das dunkle humose Wasser bleibt aus flacher Spielperspektive sehr glatt.

Der A/B-Film, beide beschrifteten Bildpaare und zwei Nahblicke stehen unter `.cache/bilder/D550/freigabe/` (`Hochrunst.mp4`, `haus-vergleich.jpg`, `graben-vergleich.jpg`, `lesestand/karte.jpg`, `lesestand/innen.jpg`). Die Perspektiven sind gleich, Vorher-Build D549. In 90 Hütten- und 70 Grabenbildern der Endfassung fanden die Prüfungen weder Schwarzblöcke noch abrupte Flächensprünge. Der größte gemessene Feldsprung lag bei 1,33 bzw. 5,32 auf der Skala 0–255.

| M1, Spielausgabe 1440 × 900 | Ø FPS | p95 (ms) | Maximum (ms) | Frames über 50 ms |
|---|---:|---:|---:|---:|
| Hütte vorher | 59,4 | 18,3 | 34,3 | 0 |
| Hütte nachher | 60,0 | 18,2 | 18,7 | 0 |
| Hütte Wiederholung | 59,9 | 18,3 | 32,9 | 0 |
| Hütte Gegenlauf | 60,0 | 18,3 | 18,6 | 0 |
| Grabenufer vorher | 59,8 | 18,3 | 33,4 | 0 |
| Grabenufer nachher | 59,8 | 18,3 | 33,4 | 0 |

Die Hüttenzufahrt umfasst 32,90 m in allen vier Läufen, der Ufergang zwölf Sekunden je Stand. Der zweite neue Hüttendurchlauf und beide Uferläufe überschritten 20 ms bei einzelnen Bildern. Rohdaten unter `.cache/mess/d550-hochrunst-alt1/`, `.cache/mess/d550-freigabe-{neu1,neu2,alt2}/` und `.cache/mess/d550-moorgraben-{alt1,neu1}/`.

Der Tastaturtest `node tools/mess/lesegang.mjs hochrunst 4618 .cache/bilder/D550/freigabe/lesegang` verwendete einen eigenen leeren Browserkontext. Die Karte öffnete sich erst am Türflügel bei (87,86; −1084,49). Die Figur erreichte den Innenboden bei (89,06; −1082,75) und ging zurück auf den Grasweg. Nach dem Neuladen am Fundort blieb die Karte im Spielstand und das Lesefenster geschlossen. Für eine Wiederholung einen neuen Ausgabeordner wählen.

Der unabhängige 152-m-Hoftest in Œntal erreichte auf dem M1 58,6 und 59,0 FPS bei jeweils 18,5 ms p95. Beide Fahrten hatten am selben Hofpunkt (1391,4; 412,0) ein langsames Bild, einmal 66,2 ms und einmal 68,5 ms. Bericht unter `.cache/mess/hoftest-1796370794561/ergebnis.json`.

Die Blender-Studie aus `tools/hochrunstbild.py` verwendet die Giebelkamera und den exportierten regionalen Grundriss. Sie zeigt die Proportionen der Hütte, ihre Türöffnung und den Aushang. Bodenbedeckung und Baumkulisse weichen sichtbar vom Spiel ab. Die künstlerische Freigabe steht aus. [Blender-Studie Hochrunst](bilder/zielbild/d550-hochrunst.jpg).

## D551 — Wiesen und Bodenübergänge in Fahlmoos

Qualitätsreferenz ist die Sulzbergstraße aus D549. Verglichen wurden dieselben Gras- und Moorwege in D550 und D551. Die Sulzbergstraße steht als getrennte Ortsreferenz daneben. Im alten Build lud `?ziel=hochrunst` ein anderes Landschaftsprofil als `?region=fahlmoos`. Die Ortsakten für Hochrunst und den Filzenrand aktivieren beim direkten Einstieg jetzt denselben Weltstandard wie die freie Region. Ein ausdrücklich gesetztes `weltlook=0` erlaubt die Gegenprobe.

Die beiden 3,50 m breiten Wirtschaftswegstücke vor der Hütte haben je zwei unterbrochene Radläufe mit 1,46 m Abstand zwischen den Spurmitten. Zwischen ihnen ist der örtliche Waldboden sichtbar. In der Mitte beträgt die Deckung des Wegmaterials höchstens 5,5 %. Der Übergang an freien Wegenden folgt dem Verlauf des Wegs. Das Profil benötigt dieselben Wegdreiecke. Aufstieg und Trittfläche folgen weiterhin dem bestehenden Gelände. Die geschätzten 2,4 cm Spurtiefe wirken über das Material.

Im Raster rund um den Hüttenzugang liegen alle 1.089 Bodenproben im Waldbiom. Die an der Straßenböschung wirksame Hangregel griff auf diesem flachen Abschnitt kaum. Das Gras wächst nun auch im flachen Saum. In der 33 × 33 m großen Stichprobe stieg die mittlere Grasbelegung der freien Waldflächen von 0,23 auf 0,41, auf den 605 freien Moorproben am Graben von 0,46 auf 0,74. Diese Werte sind Belegungsparameter des Generators. Die drei überdachten Moorschuppen sperren Gras an ihrem Grundriss. Wegkern und offenes Wasser werden ebenfalls freigehalten.

An der scharfen dunklen Kante im alten Zugangsbild trafen zwei Bildschirmproben vier bzw. fünf überlappende Laubstreukarten. Das gezielte Ausblenden nur dieser Instanzgruppe ließ die Kante verschwinden. D551 dünnt die Streu ortsfest entlang der kartierten Wegkante aus. Die Streu im geschlossenen Wald behält ihre Verteilung. In der ersten Studienfassung zeigte die Uferfärbung zwei dunkle Treppen. Bei gleicher Kameraposition blieben diese nach Abschalten des neuen Normalenreliefs sichtbar. Erst der von der Bodenschicht unabhängige Feuchtefarbton löste sie auf.

Für die Nahfahrt `node tools/mess/ortsblick.mjs tools/ort/hochrunst.json#wiesenpfad <neuer-ordner> <port>` ausführen. Für den direkten Ortseinstieg am Ende `ziel=hochrunst` ergänzen. `#grabenfahrt` setzt die Grabenkamera, `#feuchtwiese` die niedrige Querfahrt über die offene Wiese. `python3 tools/mess/mooruferprobe.py <graben-ordner>` prüft in Bild 35 zwei der im Zwischenstand sichtbaren Uferkanten. Die Prüfung erwartet 1120 × 630 Pixel und die unveränderte Kamerafahrt. Alle Bildpaare und Filme der übernommenen Fassung liegen unter `.cache/bilder/D551/freigabe/`.

| M1, 1440 × 900, gleiche Strecke je Paar | Ø FPS vorher → nachher | p95 vorher → nachher | Maximum vorher → nachher | Bilder über 50 ms vorher → nachher |
|---|---:|---:|---:|---:|
| 32,90 m zur Diensthütte, Ortslink | 58,8 → 59,6 | 18,3 → 18,4 ms | 101,3 → 35,2 ms | 2 → 0 |
| Ortslink, Wiederholung | 58,9 → 59,9 | 18,5 → 18,3 ms | 82,2 → 33,2 ms | 1 → 0 |
| Dieselben 32,90 m, Regionseinstieg | 60,0 → 59,5 | 18,1 → 18,4 ms | 18,7 → 33,2 ms | 0 → 0 |
| 12 s am Grabenufer, Regionseinstieg | 59,9 → 59,7 | 18,3 → 18,4 ms | 33,3 → 33,9 ms | 0 → 0 |

Die Uferprüfung maß in D550 6,0 und 12,75 Graustufen, im verworfenen Zwischenstand 22,25 und 27,75 und in der Endfassung 6,5 und 5,25 (Grenze 18). Die Zeitberichte stehen unter `.cache/mess/d551-{ortslink-alt1,ortslink-alt2,huettenweg-alt1,moorufer-alt1}` und `.cache/mess/d551-v2-{ortslink-neu1,ortslink-neu2,huettenweg-neu1,moorufer-neu1}`.

In den fünf kontrollierten Fahrten fanden die Bildprüfungen in 330 neuen Bildern keine schwarzen Blöcke und keine großflächigen Helligkeitssprünge. Der größte gemessene Sprung betrug 4,93 von 255 Graustufen. Die Prüfung umfasst die Ortslinkfahrt, dieselbe Bodenansicht im normalen Regionseinstieg, Hüttenzugang, Grabenufer sowie die offene Feuchtwiese. Auf der Wiese wiederholen sich im Vordergrund noch einzelne fächerförmige Horste. Das Grabenwasser bleibt aus flachem Blickwinkel glatt.

Auf der 152-m-Kontrollstrecke in Œntal lagen beide Durchläufe bei 59,4 und 59,1 FPS mit 18,3 bzw. 18,4 ms p95. Die Maxima waren 50,0 und 85,2 ms. Der langsamste Frame der Wiederholung lag erneut an der bekannten Hofwende (1391,37; 412,08). [Prüfverfahren der Hofroute](#automatischer-hof-test-am-m1-d486), lokaler Bericht `.cache/mess/hoftest-1796376248022/ergebnis.json`.

## D552 — Natur und Tageslicht in Œntal

Die Feldwegregel erreicht 629 OSM-Wege in der Region, darunter 31,36 km Kies und 63,57 km Erd- und Graswege. Die beiden bestehenden Radspuren lassen je nach Belag, Pflege und Lage Material des örtlichen Bodens durch. Eigene Straßenquerschnitte, Asphalt, Beton, Pflaster und Spurplatten behalten ihre Deckschicht. Die Geometrie und die begehbare Oberfläche bleiben bei diesem Materialwechsel gleich.

Am flachen Waldweg bei (−1578, 502) steigt die mittlere Grasbelegung der 230 Randtexel von 0,23 auf 0,69, die mittlere Halmbasishöhe von 0,29 auf 0,47 m. Im geschlossenen Wald bleibt die Verteilung gleich. Auf 1.060 Landtexeln der trockenen Talwiese sinkt die mittlere Höhe von 0,53 auf 0,44 m. Die innere Fahrspur des geprüften Erdwegs und alle 138 wasserbedeckten Texel am Weiher sind frei von Gras. Bei einem verwilderten, 3,50 m breiten Wirtschaftsweg beginnt der niedrige Rain außerhalb des äußeren Radlaufs. Er läuft über 2,35 m in den Bestand aus. Im 24 m langen Messprofil erreicht der Bewuchs auf den Radmittellinien bei ±0,73 m eine Basishöhe von 0 cm. Bei ±1,30 m sind es 2,8 cm, bei ±1,50 m 13,3 cm und bei ±1,80 m 30,5 cm, jeweils vor der deterministischen Höhenvariation einzelner Horste. Der Sicherheitsabstand für Gehölze und gepflegte Straßen bleibt bestehen. Die gekrümmten Halmflächen erhalten eine seitliche Lichtreaktion, die mit der Entfernung ausläuft.

Das regionale Streulicht berücksichtigt die Himmelsfarbe bei gleicher linearer Leuchtdichte. Die Bodenreflexion berücksichtigt Sonnenhöhe und direkten Einfall. Klarere Luft erhält mehr Sichtweite, dichter Morgennebel behält die bisherige Reichweite. Mondlicht und Kamerabelichtung bleiben auf den abgestimmten Werten. Die Lichtregel gilt für Œntal und Fahlmoos einschließlich der Ortsbeleuchtung. Für wiederholbare Gegenproben schaltet `naturkontrast=0` nur die neue Beleuchtung ab. `oentalnatur=0` schaltet die neuen Œntaler Bewuchs- und Wegregeln ab.

Die sieben Bewegungsproben stehen in `tools/mess/naturkontrast-blicke.json`. Aufruf zum Beispiel mit `node tools/mess/ortsblick.mjs tools/mess/naturkontrast-blicke.json#feldweg .cache/bilder/D552/wiederholung/feldweg 4173`. Vergleich immer bei gleichem Zeitpunkt, gleicher Bildgröße und identischer Kamerabahn.

`tools/mess/landschaftskontrast.py` liest Bild 18 in der Originalgröße 1120 × 630. Für den Kontrast der vorderen Bodenpartie wird die sRGB-Farbe linearisiert und der Abstand von P10 zu P90 der Leuchtdichte in Blenden berechnet. Schwarz-/Weißanteile beziehen sich auf das ganze Bild. Ein Kontrolllauf mit `naturkontrast=0` auf demselben Build trennt die Beleuchtung vom Einfluss der neuen Halme.

Die ersten Echtzeitmessungen mit `vergleich.mjs` liefen in der Dämmerung bei 0,26. Das Werkzeug stellte diese Vorgabe damals vor die zusätzlich angegebene Uhrzeit, weshalb der Browser den ersten Wert las. Das Werkzeug übernimmt jetzt die angeforderte Uhrzeit und schreibt sie in den Bericht. Ohne Angabe bleibt die bisherige Dämmerung eingestellt.

Im mittleren Bild steigt der Kontrastumfang des Vordergrunds am Feldweg von 1,61 auf 2,03 Blenden, auf der Talwiese von 1,44 auf 1,76, im Wald am Wehr von 2,86 auf 3,36 und am Weiherufer von 2,23 auf 2,70. Der Median der vorderen Talwiese liegt bei 90,31 bzw. 89,96 von 255. Unter dem Dachüberstand der Weststraße steigt das fünfte Perzentil des Gesamtbilds von 8,41 auf 9,35. Die Bewegungsprüfung findet in den sieben 36-Bilder-Fahrten pro Stand weder neue Schwarzblöcke noch großflächige Helligkeitssprünge. Diese Auswertung erfasst keine Garantie gegen subpixelgroßes Flimmern.

Auf dem Apple M1 bei 1440 × 900 und DPR 1 kommt der Feldweg in der Dämmerung auf 59,25 und 58,91 FPS, vorher auf 59,02 und 59,01. p95 liegt bei 18,3/18,4 ms, vorher 18,5/18,4 ms. Die zweimal beobachtete Spitze nach rund 10,7 s beträgt jetzt jeweils 150 ms, vorher 151,9/164,8 ms. Zusammen bleiben drei Frames über 50 ms. Die Kontrollfahrt in Fahlmoos kommt von 59,73 auf 60,02 FPS und von 33,9 auf 18,7 ms Spitze. Die Fahrten für die Bildpaare laufen separat mit festem Zeitschritt.

Lokale Medien unter `.cache/bilder/D552/freigabe/`: `Oental-Fahlmoos.mp4` zeigt alle sieben Bewegungsvergleiche. Einzelansichten stehen dort auch als beschriftete JPEGs.

Zusätzlich haben beide Builds alle neun geografischen Felder des Œntaler 3 × 3-Rasters ohne Lade- oder Rendererfehler dargestellt. Die Übersicht unter `.cache/bilder/D552/freigabe/Oental-Kartenraster.jpg` enthält dieselben Perspektiven von Talboden, Bergwald, Ortsrand und Höhenlagen. Rechnerisch geprüft ist das vollständige Wegenetz, visuell geprüft sind diese Stichproben.

Bei Tageslicht 0,39 auf demselben Feldweg und mit der gleichen M1-Auflösung misst der korrigierte Zeitlauf 59,17 → 59,34 FPS, p95 18,4 → 18,3 ms und eine Spitze von 131,4 → 116,7 ms. Je ein Bild liegt über 50 ms, wieder bei rund 10,7 s. Beide Fahrten liefen einzeln nach Abschluss der Rasteraufnahmen. Die Berichte liegen unter `.cache/mess/d552-vorher-tag-frei/bericht.json` und `.cache/mess/d552-v2-tag-frei/bericht.json`.

Die getrennte Hof-/Weststraßenroute über 152 m (960 × 540, DPR 1) erreichte 59,97/59,95 FPS, p95 18,3/18,2 ms, Spitzen 31,9/35,2 ms. Beide Läufe absolvierten alle Wegpunkte, mit null Frames über 50 ms. M1-Bericht: `.cache/mess/hoftest-1796378390248/ergebnis.json`.

## D553 — Materialvorlauf am Feldweg

Bei D552 begann nach 10,57 s Sprint die erste sichtbare Atlasgruppe mit 48 Streuinstanzen. Das WebGL-Profil erfasste 71,4 ms für die Übertragung der Farbkarte und 52,9 ms für die Normalkarte (je 2048 px breit) sowie 10,9 ms für das aktivierte Streuprogramm. Ein zweiter, früherer Einsatz betraf das Straßennamensschild nach 8,30 s. Für Gestell und Schildfläche wartete der Hauptthread 24,1 bzw. 10,8 ms auf den Treiber. Das sind gemessene Wartezeiten an der WebGL-Schnittstelle. Profil: `.cache/mess/d553-feld-profil-d552/bericht.json`.

Die Welt lädt die beiden Streukarten in getrennten Ladebildern. Ein Instanzmesh mit null Instanzen bindet das tatsächliche Material einmal im Hauptpass. Die Masten und Schildflächen nutzen ihre echten Materialtypen einschließlich der Normalen. Regionen ohne Schilder durchlaufen diese Vorbereitung ohne Materialarbeit. Schildatlanten im Startbereich werden beim Laden bereitgestellt, weitere beim Annähern an den Sichtkreis. Die Geometrie, Instanzpositionen, Texturauflösung und Sichtweite der spielbaren Darstellung bleiben erhalten.

Ein Wiederholungslauf mit vorgewärmten Materialien zeigte in der Dämmerung noch 83,3 ms bei rund 10,6 s. Das CPU-Profil einer Zwischenfassung ordnete am selben Ort 137,2 ms einer synchronen Neuberechnung der Streumatrizen zu (`.cache/mess/d553-feld-profil-v2/bericht.json`). Bei Bewegung berechnet das Spiel dieselben Rasterzellen jetzt in Teilstücken von höchstens 64 Zellen mit einem Zeitbudget von 1,25 ms je Bild. Das vollständige alte Feld bleibt sichtbar, bis alle vier neuen Instanzlisten zusammen fertig sind. Der Einstieg und große Positionssprünge bauen das Feld am Ziel sofort auf. Der Test in `tests/streukarten.test.ts` prüft die Zellgrenze, einen abgebrochenen Wechsel und die Gleichheit der Ergebnisse mit der vollständigen Aussaat.

Die Route beginnt bei (732,33; −1494,15), Blickwinkel −27,09°. Der automatische M1-Test innerhalb von `make check` fährt hier zwölf Sekunden mit Umschalt+W und kontrolliert die Endposition. Späte Streuatlas-Uploads oder Wartezeiten ab 2 ms auf eines der betroffenen Programme machen den Test rot. Einzelaufruf: `node tools/mess/cpuprofil.mjs neuer-profilname '' 4173 dist feldweg 40`. Bereits vorhandene Berichte können mit `node tools/mess/cpuprofil.mjs --pruefe-feldweg pfad/zum/bericht.json` ausgewertet werden.

Einzelne Echtzeitfahrten ohne Film oder Profiler auf dem M1, jeweils 1440 × 900 und DPR 1. Start, Laufrichtung und Dauer sind für D552 und D553 gleich. Das Zeitfenster 10,2–11,1 s umfasst den früheren Hänger und wird ab Tastendruck gemessen.

| Licht und Fassung | FPS | p95 (ms) | Spitze am früheren Hänger (ms) | Spitze der Fahrt (ms) | Bilder über 50 ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| Dämmerung, D552 | 59,02 | 18,5 | 168,7 | 168,7 | 2 |
| Dämmerung, D553, Lauf 1 / 2 | 60,00 / 60,01 | 18,3 / 18,1 | 18,6 / 18,7 | 18,8 / 18,8 | 0 / 0 |
| Tageslicht, D552 | 58,76 | 18,4 | 133,3 | 133,3 | 2 |
| Tageslicht, D553, Lauf 1 / 2 | 59,92 / 59,84 | 18,3 / 18,2 | 18,7 / 18,6 | 33,1 / 50,0 | 0 / 0 |

Die beiden längeren Tageslichtbilder traten jeweils bei 2,08 s auf. Die im HUD gemeldete Ladezeit lag in diesem Satz bei 6,3/6,7 s für D552 und bei 6,0–6,3 s für D553. Rohdaten: `.cache/mess/d553-frei-alt-{morgen,tag}-1/` und `.cache/mess/d553-frei-v4-neu-{morgen,morgen2,tag,tag2}-1/`.

Das getrennte Abschlussprofil (`.cache/mess/d553-profil-v4/bericht.json`) erreichte nach 12,03 s Sprint die Position (777,97; −1583,38). Während des Sprints registrierte es null Streuatlas-Uploads, keine mindestens 2 ms lange Wartezeit auf die Schild- oder Streuprogramme und kein Bild über der Profilgrenze von 40 ms.

Die unveränderte Feldwegkamera lieferte 36 Bildpaare mit SSIM 0,969. Die drei direkten JPEG-Paare wichen im Mittel um 0,75 bis 1,21 RGB-Stufen von 255 ab. Radspuren, Graskanten und Baumkulisse bleiben erkennbar. Die Schwarzblock- und Helligkeitssprungprüfungen meldeten null Funde. Bild, H.264-Vergleich und Zeitkurven liegen in `.cache/bilder/D553/abschluss/`. Die fest getaktete Kamerafahrt und die separat gemessenen Echtzeitläufe haben unterschiedliche Zeitbasen.

Die getrennte 152-m-Kontrolle in Milbinger fand an der Wende einen zweiten Materialfall. Bei (1391,35; 412,06) wartete der Renderer 57,3 ms auf `getProgramInfoLog` der Fichte 2 im mittleren LOD. Dieselbe Abfrage kostete im vorausgehenden Profil 35,8 ms. Der bereits vorhandene Milbinger Ortsvorlauf bindet jetzt diese tatsächliche Blender-Geometrie mit ihren Vertex- und Instanzfarben und demselben Windmaterial im Hauptpass. Der Erstaufruf zeichnet null Instanzen. Das HUD wartet darauf. Profile vor der Korrektur: `.cache/mess/hoftest-1796384903240-profil/` und `.cache/mess/hoftest-1796385539599-profil/`.

Die beiden Kontrollfahrten nach dem Fichtenvorlauf absolvierten alle Wegpunkte mit 59,76 und 59,95 FPS, p95 jeweils 18,4 ms und Spitzen von 66,1 und 34,0 ms. Das einzelne Bild über 50 ms lag an der Hofwende. Der gesonderte Profillauf registrierte keine erneute Wartezeit auf das Fichtenprogramm und kein Bild über seiner 50-ms-Schwelle. Die beiden Detailaufnahmen haben dieselben Instanzmatrizen wie die Referenz. Die Helligkeitsprüfung über 692 Bilder auf 48,9 m meldete null Sprünge. Bericht: `.cache/mess/hoftest-1796386002847/ergebnis.json`.

## D554 — Ausgefahrene und verwachsene Feldwege

Œntal enthält 297 für das Relief geeignete Wegachsen (68,26 km), Fahlmoos 219 (48,35 km). Die Regel folgt jeder Achse. Fester Belag, geschützte Zufahrten und Gewässer begrenzen den Eingriff. Wo eine Angabe zum Belag fehlt, ist die Ausprägung eine Gestaltungsannahme aus Wegtyp und Standort. Erhaltene, teils verfüllte und wieder begrünte Radläufe wechseln sich auf demselben Weg ab. Vorhandene Grasbüschel und Sträucher rücken an ungepflegten Stellen in die alte Fahrgasse vor.

Jeweils 25 Querprofile über zwölf Meter wurden gegen dasselbe Terrain aus D553 gemessen. Die Werte beziehen sich auf die triangulierte Trittfläche. Der Abtrag ist die Änderung gegenüber D553, die letzte Spalte die Differenz dieses Abtrags zwischen Radlauf und Mitte. So verfälscht das natürliche Quergefälle am Bergrain den Vergleich nicht.

| Standort | Mittlerer Abtrag im tieferen Radlauf (Median) | Größter Abtrag | Unterschied Radlauf zu Mittelrücken (Median) |
| --- | ---: | ---: | ---: |
| Œntal, Wiesenweg | 20,5 cm | 30,1 cm | 15,9 cm |
| Œntal, bewaldeter Bergrain | 15,6 cm | 21,2 cm | 12,9 cm |
| Fahlmoos, Moorweg | 12,8 cm | 21,2 cm | 11,8 cm |

Die Regression an Weg 132848372 prüft 6.989 Punkte auf derselben Wegachse. Der p95-Abstand des gerasterten Bodens zur Entwurfsfläche beträgt 1,9 cm, die zusätzliche Längssteigung durch das Raster 5,2 Prozentpunkte. Gelände, Wegdecke und Fußkontakt beziehen sich auf dasselbe lokale 0,5-m-Gitter. Die Tests erfassen auch Kachelkanten, verschüttete Spuren und freie Übergänge an gepflegten Zufahrten. Die vier Bildfahrten mit gleicher Kamera, Spielzeit und Ladepause werden über `tools/mess/feldweg-blicke.json` aufgerufen. Einzelprofile liegen in `.cache/bilder/D554/querschnitte.json`.

Bei 144 neuen Bildern aus vier Fahrten meldeten die Prüfungen weder schwarze Bildblöcke noch großflächige Helligkeitssprünge. Am offenen Talweg und im Moor unterbricht Gras die Radläufe auch aus Spielhöhe. Am schattigen Bergrain fällt die Änderung schwächer aus. Der H.264-Vergleich (8,8 s) und die beschrifteten Einzelpaare liegen in `.cache/bilder/D554/v4/vergleich/`.

Die Echtzeitprobe verwendet `tools/mess/vergleich.mjs`, Tageszeit `.39`, 1440 × 900, DPR 1 und zwölf Sekunden Sprint. Startposen (x, z, Blickwinkel) sind `732.33,-1494.15,-27.09` für die Wiese, `-405.69,279.81,-151.79` für den Bergrain und `-509.26,-1413,90.49` für Fahlmoos. Die Wiese wird zweimal unter denselben Bedingungen gemessen.

| M1, spielbarer Lauf | FPS vorher → nachher | p95 vorher → nachher (ms) | Spitze vorher → nachher (ms) | Bilder über 50 ms vorher → nachher |
| --- | ---: | ---: | ---: | ---: |
| Talwiese, Lauf 1 | 59,83 → 59,84 | 18,3 → 18,1 | 49,9 → 50,0 | 0 → 0 |
| Talwiese, Lauf 2 | 59,91 → 59,84 | 18,2 → 18,3 | 33,3 → 50,1 | 0 → 1 |
| Bergrain, Lauf 1 | 45,86 → 51,63 | 34,7 → 33,3 | 83,3 → 67,6 | 7 → 1 |
| Bergrain, Lauf 2 | 51,27 → 53,19 | 33,4 → 33,3 | 50,7 → 66,7 | 1 → 1 |
| Moorweg | 59,99 → 60,00 | 18,2 → 18,0 | 18,7 → 18,7 | 0 → 0 |

Die Richtwerte beschreiben diese Strecken. Der Bergrain bleibt in beiden Durchgängen unter 60 FPS. Messberichte liegen unter `.cache/mess/d554-frei-{alt,v4}-{wiese,wiese2,bergrain,bergrain2,moor}-1/`. Der separate 152-m-Hoftest ergab bei 960 × 540 in beiden Läufen null Bilder über 50 ms (60,00 / 59,84 FPS, p95 18,1 / 18,4 ms). Der zugehörige Feldweg-Profillauf bei Dämmerung bestand ebenfalls. Berichte unter `.cache/mess/hoftest-1796390816442/` und `.cache/mess/hoftest-1796390816442-feldweg/`.

## D555 — Grasfüße auf lückiger Narbe

Im Grasatlas haben vier ausgewachsene Horstformen je eine offene Jugendform bekommen. Bei niedriger Belegung können an derselben Stelle einzelne Seitentriebe und eine ältere Pflanze stehen. Auf den untersten 25 Prozent der neuen Bildkacheln decken die Blätter 10–22 Prozent der Fläche, bei den ausgewachsenen Formen 34–46 Prozent. Der Test liest dafür den gebackenen Alphakanal. Im Terrainmaterial belegt der 2-m-Scan von Erde, niedrigen Pflanzen und Wurzelfilz dieselben Farb- und Normalenplätze wie zuvor der Waldbodenscan der offenen Wiese. Der Farbkanal wird aus sRGB dekodiert, Höhe und GL-Normalen bleiben linear. Mit auslaufender Halmgeometrie übernimmt der Boden wieder mehr vom Grün der Wiese.

Die Kameras `feldweg`, `feldnah` und `moorweg` aus `tools/mess/feldweg-blicke.json` laufen an denselben Positionen und zur selben Tageszeit wie in D554. Die getrennten Echtzeitmessungen benutzen die Startpositionen des vorigen Abschnitts, 1440 × 900 und DPR 1.

Im niedrigeren Gras wurde links der Fahrspur ein zuvor verdeckter kantiger Kiesel sichtbar. An der gemessenen Stelle (733,11; −1499,46) lief seine Platzierung noch über das ungeformte Höhenfeld. Der Stein richtet sich jetzt nach der triangulierten Wegfläche. Die sichtbare Kuppe steht 9,2 cm über der Sohle. Abgerundete Flankennormalen und der korrigierte Helligkeitsfaktor lassen seine Oberseite im Seitenlicht erkennen. Die Instanz behält dieselben 20 Dreiecke.

Im selben Vordergrundausschnitt sank der p95 des lokalen Helligkeitssprungs (vier Pixel Abstand, sieben Pixel Breite) im mittleren Bild aus Spielhöhe von 26,5 % auf 18,8 %, beim niedrigen Kameragang von 30,3 % auf 26,0 %. Das Maß erfasst auch Steine und Erdkanten. Alle sechs verglichenen Bildphasen und die Messfenster stehen in `.cache/bilder/D555/v2/vergleich/wurzelkontrast.json`. Drei Fahrten lieferten 108 neue Spielbilder ohne Fund der Schwarzblock- und Helligkeitssprungprüfung. Der synchrone Film mit Nahvergrößerung und die Standbilder liegen in `.cache/bilder/D555/v2/vergleich/`.

Im ersten Satz des getrennten 152-m-Hoftests traten 100,7 ms bei (1392,5; 411,4) an der Wende auf. Im zweiten Durchgang lag das Maximum bei 18,7 ms. Der zusätzliche Profillauf fand kein Bild über seiner 50-ms-Schwelle und keinen mindestens 2 ms langen Programmaufruf. Die Ursache des einmaligen Hängers lässt sich daraus nicht zuordnen. Dieser Lauf bleibt als fehlgeschlagene Kontrolle in `.cache/mess/hoftest-1796394180506/` dokumentiert.

| M1, spielbarer Lauf | FPS vorher → nachher | p95 vorher → nachher (ms) | Spitze vorher → nachher (ms) | Bilder über 50 ms vorher → nachher |
| --- | ---: | ---: | ---: | ---: |
| Talwiese, Lauf 1 | 59,83 → 59,75 | 18,4 → 18,3 | 49,7 → 48,3 | 0 → 0 |
| Talwiese, Lauf 2 | 59,92 → 59,83 | 18,2 → 18,2 | 32,5 → 50,0 | 0 → 0 |
| Moorweg | 60,00 → 60,00 | 18,4 → 18,2 | 18,7 → 18,8 | 0 → 0 |

Die M1-Rohberichte liegen unter `.cache/mess/d555-{vorher,nachher}-{wiese,wiese2,moor}-1/`. Die Spielkamera behält jeweils Größe, DPR und Laufzeit bei. Von den vorhandenen Grasinstanzen wird eine Teilmenge mit den offenen Blattgruppen gezeichnet. Der erweiterte Grasatlas benötigt 64.910 zusätzliche komprimierte Bytes. Die beiden neuen Bodenkarten nehmen im aktiven Material die vorhandenen Texturplätze ein.

Bei unverändertem Build bestanden beide Wiederholungen am Hof mit 60,00 / 59,95 FPS, p95 18,3 / 18,4 ms und Spitzen von 18,7 / 33,4 ms. Die Helligkeitsprüfung über 49 m (644 Bilder) fand keinen Sprung. Bericht in `.cache/mess/hoftest-1796394722354/ergebnis.json`.

## D556 — Blattmaterial der Wiesen

D555 ist die Vergleichsfassung. Alle Kameras und die zwölf Sekunden langen Läufe auf dem M1 entsprechen den Messungen für D555. Der Nahbereich des Wiesenmaterials verwendet am Wurzelhals denselben 2-m-Bodenscan und dieselbe gedrehte Projektion wie das Gelände. Die Wurzelprobe mittelt über rund 6 cm. Auf den Torfflächen bekommt der örtliche Biomton mehr Gewicht. Beim Übergang in die Ferndarstellung moduliert die Helligkeitszeichnung der Blätter den Grundton.

Fünf fotografierte Blattspreiten mit grünen und trockenen Oberflächen sowie drei fotografierte Fruchtstände aus dem CC0-Bestand ersetzen die bisherigen Blattflächen und gestuften Rispen. Die lichten Stellen zwischen den Ährchen, ausgefranste Spitzen und dunkle Blattrippen kommen aus den Aufnahmen. Alle acht Wuchsformen teilen sich weiter einen Atlas. Er wächst von 482.754 auf 544.472 Bytes. Der Materialtest am Stauwehr prüft, dass Gelände und beide Grasringe dieselbe Bodentextur verwenden. An 22.786 Halmfußproben am Feldweg lag der größte Abstand zum Geländedreieck bei 0,001 cm.

Am lückigen Feldwegrand liegen die abgestorbenen Blätter zwischen den aufrechten Trieben und der freien Erde. Im Vergleich aus Kniehöhe bleiben einzelne Fächer von der Seite flach. Im selben Bildausschnitt sinkt der Abstand der örtlichen Helligkeitsspannen zwischen Blattbestand und Erde von 5,3 auf 2,7 L*-Punkte. Der Bunttonabstand der beiden Messfenster fällt von 24,4° auf 19,9°. Die Unterteilung erfasst auch dazwischenliegenden Boden. Beide Werte beschreiben diese Ansicht.

Auf allen drei Kamerafahrten blieben die Schwarzblock- und Helligkeitssprungprüfung ohne Fund (108 neue Spielbilder). Die bewegungskompensierte Helligkeitsabweichung im Vordergrund betrug vorher und nachher 32 und 29 von 255 beim niedrigen Kameragang, 18 und 17 aus Spielhöhe und 17 und 15 im Moor (Median der 90. Perzentile der Bildpaare). Bildvergleich, H.264-Film und Messfenster liegen unter `.cache/bilder/D556/abschluss/vergleich/` als `blattundboden.jpg`, `Wiesenvergleich.mp4`, `stilfenster.json` und `bewegung.json`.

Die erste davon unabhängige 152-m-Hofprüfung unter D556 hat den Grenzwert verfehlt. Im ersten Lauf traten 100,0 und 150,1 ms im Hof auf, im zweiten Lauf einmal 50,2 ms. Der zusätzliche Profillauf zeigt an der Wende 216,7 ms Bildabstand, davon 205,4 ms als inaktiver Hauptthread, ohne erfassten Upload oder Shaderaufruf. Der genaue Anteil von GPU und Bildausgabe ist damit offen. Ergebnisse unter `.cache/mess/hoftest-1796398080409/`.

| M1, 1440 × 900, 12 s | FPS D555 → D556 | p95 (ms) | Maximum (ms) | Bilder über 50 ms |
| --- | ---: | ---: | ---: | ---: |
| Talwiese, Lauf 1 | 59,84 → 59,67 | 18,5 → 18,3 | 34,0 → 64,7 | 0 → 1 |
| Fahlmoos | 60,00 → 59,68 | 18,3 → 18,4 | 18,7 → 50,7 | 0 → 1 |
| Talwiese, Lauf 2 | 59,91 → 51,38 | 18,3 → 18,6 | 33,4 → 500,0 | 0 → 9 |

Die ersten Vorher-/Nachher-Berichte liegen unter `.cache/mess/d556-{vorher,nachher}-{wiese,moor,wiese2}-1/`. Der zwölfsekündige Wiederholungslauf an der Talwiese beinhaltet einen Bildabstand von einer halben Sekunde. Die Bildzeitmessung allein kann dessen Ursache nicht zuordnen.

Die beiden 152-m-Fahrten der unveränderten Wiederholung erreichten 59,98 und 59,84 FPS, p95 18,3 und 18,4 ms und Spitzen von 34,4 und 35,0 ms. Beide Läufe blieben unter der 50-ms-Schwelle. Die gesonderte Prüfung auf Helligkeitssprünge über 49 m blieb in 650 Bildern ohne Fund. Hofergebnis unter `.cache/mess/hoftest-1796398834754/ergebnis.json`.

Im abschließenden, unmittelbar gepaarten Lauf an der Talwiese erreichte D555 59,91 FPS, p95 18,3 ms und maximal 33,3 ms. D556 erreichte 59,75 FPS, p95 18,4 ms und maximal 50,0 ms. Beide Läufe hatten null Bilder über 50 ms, Berichte unter `.cache/mess/d556-paar-{vor,nach}-wiese-1/`. Das vollständige `make check` war in der Wiederholung grün. Im separaten instrumentierten Feldwegprofil lag ein Bildabstand von 332,7 ms vor der ersten Bewegung, ohne registrierten Upload oder Shaderaufruf. Für die Wiedergabe am Smartphone liegt `.cache/bilder/D556/abschluss/vergleich/Wiesenvergleich-mobil.mp4` in H.264 Main mit 3,8 MB vor.

## D557 — Mulden und Rücken auf Wiesen

Als Ausgangsstand dient D556 mit den fotografierten Gräsern. Die Kameras am Talweg und im Moorweg benutzen dieselbe Uhrzeit und dieselben Weltpositionen.

Rücken und Senken sitzen auf den vorhandenen 2-m-Geländeecken. Feuchtes Moor erhält ausgeprägtere Bulten als die Talwiese. Die Mitte eines losen Feldwegs übernimmt rund ein Viertel der Form. Die Schulter geht über zwei Meter in die angrenzende Wiese über. Die kartierten Gewässer, festen Fahrbahnen, Gebäude und vermessenen Nahhöhen haben Vorrang. Die kleinen Formen sind modellierte Annahmen unterhalb der Auflösung der Ortsdaten. Eigene Texturen oder zusätzliche Geländedreiecke fallen dafür nicht an.

Auf der freien Talwiese um (753, −1484) liegen die mittleren 90 % der tatsächlichen Höhenänderungen an 1.089 Rasterpunkten zwischen −16,2 und +27,4 cm. Das örtliche Relief, gemessen als Betrag der Höhendifferenz zum Mittel der vier jeweils zwei Meter entfernten Nachbarn (p95), steigt von 1,24 auf 6,24 cm. Am Moorweg steigt es von 3,02 auf 12,87 cm. Die Kontrollpunkte im Hof (1.089) und im Weiherbett (125) behielten ihre Höhe. An 266 Laufpunkten stimmte die Trittfläche mit den gerenderten Dreiecken auf 0,003 mm überein. An 40.000 Grasfußproben auf der freien Wiese sank der maximale Höhenfehler von 3,9 auf unter 0,001 cm. Messwerte in `.cache/bilder/D557/bodenvergleich-D557-spiel.json`.

Die Spielkameras `rainblick` und `wiesenruecken` stehen in `tools/mess/feldweg-blicke.json`. Zusammen mit `feldweg` und `feldnah` zeigen sie das Höhenprofil in Spielhöhe und im niedrigen Querblick.

Im mittleren Bild der freien Spielkamera liegt ein Bodenpunkt in 16,5 m Blickentfernung um 42,1 cm höher als zuvor. Der Wiesengrund in 20 m Entfernung liegt dadurch 26,5 cm unter der Sichtlinie über den Rücken. Die Abschnitte im markierten Bild sind aus beiden Höhenkarten am selben Weltpunkt abgeleitet. Die Bilder, das Höhenprofil und die synchronen Bewegungsvergleiche liegen unter `.cache/bilder/D557/final/vergleich/` als `Wiesenprofil.jpg`, `wiesenruecken-mobil.mp4` und `Wiesenboden-mobil.mp4`. In 214 neuen Bildern gab es keine Schwarzblöcke. Der einzige Helligkeitsfund betraf drei Felder am linken Rand der niedrigen Kamera. Bild 2–6 zeigen in beiden Fassungen, wie helle Rispen seitlich aus dem Bild wandern und dunklere Halme freigeben, ohne Hell-Dunkel-Rücksprung. Bildbeleg `feldnah-links-bild2-6.jpg` im selben Ordner.

Der getrennte Stiefellauf begann bei (741, −1497) und durchlief mit denselben Tasteneingaben Gehen, Sprint, Seitwärtswende und Halt. Über 122 Posen lagen die tatsächlich gezeichneten Stiefelspitzen in D556 höchstens 1,82 mm, in D557 höchstens 1,93 mm unter der begehbaren Fläche. Am Ende des Halts hatten beide Füße innerhalb der 6-mm-Toleranz Bodenkontakt. Berichte unter `.cache/bilder/D557/sohle-vorher/` und `.cache/bilder/D557/sohle-final/`.

Die regionale Verteilung von Bäumen und Sträuchern wählt ihre Standorte weiterhin aus den bisherigen Hängen. Beim Aufsetzen liest sie die neue Oberfläche. In der ersten Fassung führte die geänderte Hangprüfung dazu, dass die Aussaat eine andere Anzahl Zufallszahlen verbrauchte und dadurch sogar die Baumkronen und Streu im geschützten Hof versetzte. Nach der Korrektur stimmt die Kontrollrechnung aller 71.324 Kronen mit D556 überein. An beiden Hofkameras stimmen auch die Streuarten, Instanzzahlen und die Prüfsummen aller Instanzmatrizen exakt mit der vorhandenen Referenz überein.

Die beiden 152-m-Fahrten im finalen Build durch Hof und Weststraße erreichten auf dem M1 59,97 und 59,78 FPS bei 18,3 und 18,4 ms p95. Die Spitzen lagen bei 34,9 und 33,4 ms, beide Läufe mit null Bildern über 50 ms. Rohbericht unter `.cache/mess/hoftest-1796400729384/ergebnis.json`.

| M1, 1440 × 900, 12 s | FPS | p95 (ms) | Maximum (ms) | Bilder über 50 ms |
| --- | ---: | ---: | ---: | ---: |
| Talwiese D556 | 59,92 | 18,2 | 33,6 | 0 |
| Talwiese D557 | 59,84 | 18,1 | 34,2 | 0 |
| Talwiese D557, Wiederholung | 59,91 | 18,2 | 33,4 | 0 |
| Moorweg D556 | 59,92 | 18,4 | 33,7 | 0 |
| Moorweg D557 | 59,93 | 18,3 | 33,7 | 0 |

Rohberichte unter `.cache/mess/d557-vorher-{wiese,moor}-1/` und `.cache/mess/d557-final-{wiese,moor,wiese2}-1/`. Das vollständige `make check` war grün.

## D559 — Tiefe im Bodenscan

Anlass war ein Reel, das Flo am 05.12.2026 geschickt hat: „Fake Displacement“ per Parallax Occlusion Mapping als Grundlage fotorealer Spielwelten. Die Hauswände haben das seit D365, der Boden hatte es nicht. Schutt, Laubstreu und offene Erde lagen als flach aufgedruckte Scans unter der Figur.

Die drei planaren Bodenscans (`forrest_ground_01` bzw. Sparse Grass, `forest_leaves_02`, `rocks_ground_01`, alle Poly Haven CC0) tragen ihre Höhe schon im Alphakanal, die Höhenmischung liest sie. Der Strahl in `src/world/bodenpom.ts` tastet deshalb dieselben Farbkarten ab, eine neue Textur gibt es nicht. Danach folgen Farbe, Höhenmischung und Detailnormale demselben Versatz. Es gelten 4–12 Lagen und 3 Verfeinerungen, voll bis 6 m, aus ab 10 m, nur auf Gelände bis etwa 37° Neigung. Fels ist triplanar und bleibt aussen vor. Schichten unter 20 % Anteil fallen aus dem Strahl. Die Relieftiefen von 2,5 cm (Erde mit Halmresten), 2 cm (Laub) und 6 cm (Hangschutt) sind aus den Scans geschätzt, nicht gemessen (D398). Tiefe Stellen dunkeln ab einer Scantiefe von 0,6 um höchstens 15 % ab, damit die Fläche ihre mittlere Helligkeit behält. Die erste Fassung dunkelte alles ab und lag 10 % unter dem Vorher-Bild. Der Schalter `?bodenpom=0` zeigt den Stand von D557.

Am Waldboden bei (363,9, −381,0) blieb die Bildhelligkeit fast gleich (34,0 vorher, 33,3 nachher auf 0–255). Der Unterschied liegt in der Verdeckung von Zweigen und Laub, Standbilder belegen davon wenig. Das Gangvideo nebeneinander (links vorher, rechts nachher, unbeschriftet) liegt unter `.cache/bilder/D559/gang-vergleich.mp4`, die Standbilder als `waldboden-vergleich.jpg` und `waldboden-ausschnitt.jpg`. Auf der Straße in `fichte-vergleich.jpg` wirkt der Effekt nur am Wiesenrand, denn Asphalt gehört zum Bandmaterial und hat seit Codex' Korn-Versatz eine eigene einstufige Parallaxe.

| M1, 1440 × 900, ungedeckelt, Median 10 s | ohne | mit | Kosten |
| --- | ---: | ---: | ---: |
| Waldboden bildfüllend (zwei Läufe) | 134 / 134 B/s | 113 / 115 B/s | +1,3 ms |
| Stauwehr-Hang (drei Läufe) | 35 / 35 / 34 B/s | 32 / 34 / 34 B/s | etwa +1 ms, im Rauschen |

Die erste Fassung mit 6–16 Lagen bis 13 m kostete am Waldboden +1,8 ms. Am Stauwehr, wo das 50-FPS-Ziel ohnehin offen ist (D542), lief sie unter 30 B/s. Die Werte oben gelten für die verkleinerte Fassung. `D558` bleibt frei: Unter `.cache/bilder/D558/vorher/` liegt ein angefangener, nicht eingetragener Messlauf von Codex am Moorweg.

## D560 — Volumennebel über der Felsmulde

Flo hat am 05.12.2026 den Volumennebel freigegeben („ja mach den Nebel“), nach einem Beitrag zu Volumennebel in Blender. Das Zielbild der Felsmulde (`tools/stilframes.py`, Runde 4) hat über der Terrasse den Hofdunst als echtes Volumen: einen Kasten von 100 m, Dichte 0,0009/m an der Unterkante 8 m unter der Terrasse, nach oben mit exp(−h/12 m) abnehmend, Farbe (1,0; 0,88; 0,70) und Vorwärtsstreuung g = 0,5. Das Spiel hatte bisher nur Höhennebel in den Materialien und radial verwischte Lichtschächte (D210). Keines von beiden weiß, wo im Raum Schatten liegt.

`src/world/volumennebel.ts` rechnet je Pixel in halber Auflösung einen Strahl von der Kamera bis zur Oberfläche, höchstens 90 m und nur im Kasten. Er hat 24 Proben mit je Bild verschobenem Startpunkt, die TAA mittelt das Rauschen weg. Die Dichte folgt derselben Formel wie im Render. Die Sichtbarkeit der Sonne kommt aus der Schattenkarte der Spielsonne, und die Henyey-Greenstein-Phase verwendet g aus dem Render. Gerechnet wird nur die Einfachstreuung des Sonnenlichts. Den Himmelsanteil und die Abschwächung trägt weiter der Materialnebel. Im Render ist `volume_bounces = 0`, Mehrfachstreuung fehlt also hier wie dort. Der Pass hängt in `scenes/Kontur.tsx`, der Kasten wird in `RegionsSzene.tsx` aus der Spielterrasse gesetzt. Schalter `?volnebel=0` zeigt den Stand davor.

Die Spielsonne steht wie im Render bei Azimut 194° und 24,5° Höhe. Aus der Abnahmekamera fällt sie seitlich ein. Dort streut der dünne Dunst wenig zurück, die Bildhelligkeit steigt von 72,6 auf 73,4 (0–255), am meisten im Bogen und in der Ferne rechts. Gegen die Sonne (Kamera `-811,455.01,597.8 → -816,457.5,620`, fov 55) steigt sie von 70,5 auf 73,9. Hinter dem Baum stehen dort Lichtbahnen zwischen den Stammschatten. Bilder unter `.cache/bilder/D560/` (`fels-vergleich.jpg`, `gegenlicht-vergleich.jpg`, verstärkte Differenz `gegenlicht-diff.jpg`), Gangvideo `gang-vergleich.mp4` (links vorher, rechts nachher, unbeschriftet). Ob die Bahnen in Bewegung ruhig stehen, ist nicht beurteilt.

| M1, 1440 × 900, ungedeckelt, Median 10 s, Abnahmekamera | ohne | mit |
| --- | ---: | ---: |
| Lauf 1 | 93 B/s | 92 B/s |
| Lauf 2 | 97 B/s | 93 B/s |

Der Nebel kostet etwa 0,3 ms. Die Gangmessung (`MESS_GANG=1`) brach ab, weil am Felsmulden-Start keine eindeutige Spielfigur gefunden wurde. Die HUD-Werte in den beiden Gangfilmen (45 bzw. 50 B/s, Einzelablesung mit Videoaufnahme) sind keine Messung.

## D561 — Dichterer Dunst über der Felsmulde

Flo hat am 05.12.2026 nach D560 „dunst dichter“ entschieden. Mit der Dichte des Zielbilds war der Dunst im Spiel kaum zu sehen. Das Spiel rechnet ihn jetzt 4× so dicht (`DUNST_SPIEL.faktor` in `src/world/volumennebel.ts`). Das ist eine benannte Abweichung vom Render (D398). Physikalisch bleibt es Dunst: 0,0009/m entspricht etwa 4,3 km Normsicht, 0,0036/m etwa 1,1 km, Nebel beginnt unter 1 km. Weil die Abschwächung bisher allein der Materialnebel trug, dämpft der Volumenpass jetzt den Anteil, den die Zusatzdichte schluckt (Transmission hoch (Faktor−1)/Faktor), selbst. Sonst würde mehr Dichte das Bild nur aufhellen. `?dunst=<faktor>` stellt den Faktor zum Vergleich um, `?dunst=1` zeigt die Zielbild-Dichte wie in D560.

| Mittlere Helligkeit (0–255), 1440 × 900 | ×1 (D560) | ×4 (D561) | ×7 (Probe) |
| --- | ---: | ---: | ---: |
| Abnahmekamera (Sonne seitlich) | 79,6 | 80,7 | 81,8 |
| Gegenlicht (`-811,455.01,597.8 → -816,457.5,620`, fov 55) | 79,3 | 88,1 | 95,6 |

Aus der Abnahmekamera ändert auch ×7 wenig: Die Sonne fällt seitlich ein, und die Vorwärtsstreuung (g = 0,5) wirft das Licht vor allem in Sonnenrichtung. Sichtbar wird der Bogenhintergrund etwas dunstiger. Im Gegenlicht stehen bei ×4 deutliche Bahnen zwischen den Stammschatten, bei ×7 wäscht der Dunst den Hang hinter dem Baum aus. Bilder beschriftet unter `.cache/bilder/D561/` (`fels-vergleich.jpg`, `gegen-vergleich.jpg`, je ×1/×4/×7 bei gleicher Kamera). Das Messbild-Werkzeug hat die Ladezeit nicht vereinheitlicht, gemessen wurde nach 11–15 s.

| M1, 1440 × 900, ungedeckelt, Gegenlicht | ohne Volumennebel | ×1 | ×4 |
| --- | ---: | ---: | ---: |
| Median 10 s | 130 B/s | 125 B/s | 123 B/s |

Der Faktor kostet nichts Messbares, der Pass selbst etwa 0,3 ms wie in D560. Ob die Bahnen beim Gehen ruhig stehen, ist nicht beurteilt.

## D563 und D564 — Eigenschatten und Fels-Relief

Flo hat am 06.12.2026 nach einem Beitrag zu Normal Maps, Height Maps und POM beides freigegeben: Eigenschatten im Boden-Relief und Relief am Fels.

**D563, Eigenschatten.** Vom Treffpunkt des Boden-POM (D559) läuft ein Strahl mit 8 Proben zur Sonne durch dieselbe Scanhöhe. Liegt sie über dem Strahl, dämpft das nur das direkte Sonnenlicht im Lichtpfad (`lights_fragment_begin`, erste Richtung), nicht das Himmelslicht. Die Logik ist im Prüfmodus belegt: Mit fünffacher Relieftiefe zeigen sich Schattenflecken an den Flanken von Steinen und Laub. Mit den eingestellten Tiefen (Erde 2,5 cm, Laub 2 cm, Schutt 6 cm, je auf 2–3 m Scan) und Sonne über etwa 20° ist praktisch nichts zu sehen: Die Flanken im Scan sind flacher als der Sonnenstrahl. Das ist physikalisch stimmig, kein Fehler. Weil er trotzdem bis etwa 0,5 ms kostet, ist er **vorgegeben aus** und mit `?pomschatten=1` einschaltbar. Lohnt erst, wenn die Relieftiefen gemessen und grösser sind oder die Sonne sehr tief steht. Die Waldboden-Ansicht aus D559 liegt ganz im Baumschatten und taugt dafür nicht.

**D564, Fels-Relief.** Die steilen Hänge, die der Boden triplanar mit `mossy_rock` zeichnet, bekommen POM aus der Höhe im Alpha dieses Scans. Der Versatz wird in Weltmetern entlang der Fläche gerechnet (Blick ohne Normalanteil, geteilt durch den Normalanteil) und gilt für alle drei Projektionen zugleich, so bleiben die Übergänge deckungsgleich. Achsen unter 5 % werden nicht gelesen. Tiefe 0,12 m ist eine Schätzung (D398), voll bis 8 m, aus ab 14 m, 5–12 Lagen und 3 Verfeinerungen. Schalter `?felspom=0`. Testort ist der Steilhang westlich der Felsmulde (`absetzen=-925,600,90` mit `stimmung=zielbildfels`). Im Standbild sind die Steine nur leicht versetzt (`.cache/bilder/D564/hang-fels-ausschnitt.jpg`). Ganze Bilder lassen sich dort nicht pixelweise vergleichen, weil die Baumschatten zwischen zwei Aufnahmen wandern. Ob das Relief beim Gehen trägt, ist nicht beurteilt.

| M1, 1440 × 900, ungedeckelt, Steilhang westlich der Felsmulde | B/s |
| --- | ---: |
| ohne beides (2 Läufe) | 90 / 86 |
| nur Eigenschatten | 85 |
| nur Fels-Relief | 90 |
| beides (2 Läufe) | 87 / 86 |

Die Unterschiede liegen im Rauschen der Wiederholung (86–90).

## D565 — Diffuses Ortslicht und automatischer Weltlauf

Am 15.12.2026 berechnet `tools/ortlicht.ts` in der Felsmulde aus 924 406 Dreiecken der gepackten Bauten und des Bodens zwei Lichtfelder. An 211 554 Punkten im Abstand von 45 cm prüfen je 64 Strahlen die Himmelsöffnung und bis zu zwei diffuse Reflexionen. Die mittlere Grundfarbe pro Teil ersetzt die Textur am Auftreffpunkt. Der Boden liegt wie im Spiel 2 cm höher. Zwei unabhängige Läufe ergaben dieselbe Datei (1,61 MiB zusätzlich, Ort insgesamt 50,7 von 60 MiB).

`src/world/ortlicht.ts` interpoliert das Feld an Bauten und Boden. Himmel und reflektierte Sonne bleiben getrennt. Dreht sich die Sonne aus der vorberechneten Richtung, blendet der Sonnenanteil aus. Das Verfahren nähert die Streuung ohne Vorzugsrichtung an. Es erfasst weder Lichttransport durch die Vegetation noch Reflexionen von Wasser und Figuren. Direkte Beleuchtung und bewegliche Schatten bleiben im Spiel. Mit `?ortlicht=0` lässt sich der vorherige Stand prüfen.

### Weltlauf

- `npx tsx tools/ortverfahren.ts welt --plan` prüft alle Ortsakten. Ohne `--plan` lässt der Lauf fehlende Szenen über die Ortkette exportieren. Bei vorhandenen Netzen prüft er deren Inhalt, Sonnenstand, Berechnungscode und registrierte Lichtdatei. Der zweite Durchgang dauerte 0,83 s.
- Bei neuem Blender-Stand zuerst den Szenenexport aus Schritt 6 ausführen. Die Ortkette berechnet das Licht nach Änderungen an Bauten oder Boden mit. Nur Licht lässt sich mit `bash tools/ortkette.sh - felsmulde - ortlicht` erzwingen.
- Von sechs Akten enthält nur die Felsmulde beide Exportwege. Fahlmoos, Hochrunst, Hof 708, Milbinger und Stauwehr verwenden Spielbestand oder prozedurales Gelände. Der Lauf meldet sie gesondert. Er erzeugt keine fehlenden Ortsmodelle aus Kartendaten.

### Vergleich im Spiel

M1, Chromium mit Metal, Produktionsbuild. `node tools/mess/lichtfahrt.mjs .cache/bilder/D565/fps.json 4566` misst bei 1280 × 720 ohne Aufnahme. Für eine Wiederholung einen neuen Dateinamen wählen. Zwei Fahrten pro Variante in der Reihenfolge aus, an, an, aus. Je 1 200 Intervalle zwischen Aufrufen der Spielschleife über zweimal zehn Sekunden. Die Messung erfasst weder GPU-Zeit noch die physische Bildausgabe.

| Licht | Ø B/s | p95 | p99 | Maximum | über 50 ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| bisher | 60,00 | 17,8 ms | 18,6 ms | 23,9 ms | 0 |
| mit Ortslicht | 60,00 | 18,0 ms | 18,5 ms | 21,1 ms | 0 |

Film und Messung liegen getrennt vor. `.cache/bilder/D565/vergleichsfahrt/vergleich/Felsmulde-FPS.mp4` zeigt zweimal 250 identische Kamerapositionen mit gleicher Windphase, je 7,5 s Vorlauf und 25 Bildern/s. Beide Folgen bestanden Schwarzblock- und Helligkeitssprungprüfung. Am Bogen nach 5,4 s sinkt die mittlere Helligkeit von 71,77 auf 67,15 von 255. Am deutlichsten sind die dunkleren Innenseiten und der Kontakt zum Boden. Im Überblick ist die Änderung klein. Die kantigen Ufersteine und die flache Ferne bleiben sichtbar.

Zusätzlich lief die Figur bei 1440 × 900 für jeweils zehn Sekunden mit freier Spielkamera ab `absetzen=-814,597.2,-101&echt=1&lookfels=1&stimmung=zielbildfels&zeit=0.26` über die Szene (`MESS_GANG=1`, `tools/mess/bildrate.mjs`, `.cache/bilder/D565/gang.txt`). Der bisherige Stand erreichte auf 42,2 m 56,32 B/s, p95 32,4 ms und einmal 67,9 ms. Mit Ortslicht waren es auf 42,1 m 58,21 B/s, p95 18,5 ms und maximal 48,6 ms. Bei nur einem Gang pro Variante lässt sich daraus kein Geschwindigkeitsgewinn ableiten.

Die Abnahme von Bild 0000 gegen D386 (`.cache/bilder/D565/abnahme-vorher.txt` und `abnahme-nachher.txt`) wechselt von sechs auf sieben bestandene Bildwerte. Die mittlere Helligkeit liegt jetzt knapp innerhalb der Toleranz. Die Kennzahlen messen keine Übereinstimmung der Baumkronen oder Uferformen.

## D566 — Pflanzenlicht, Ufer und lokale Ortsnetze

Am 15.12.2026 ergänzt `tools/pflanzenlicht.ts` das unveränderte Grundlicht um den Durchlass der Pflanzen und Baumkronen. Das Werkzeug liest Lage, Drehung und Maßstab aller Instanzen und berücksichtigt die Alphamaske bei der Flächenberechnung. 32 Richtungen pro Rasterpunkt nähern die Himmelsöffnung an. Für die beleuchteten Blattkarten liegt der Anteil verdeckter Sonne im bislang freien Alphakanal des zweiten Lichtfeldes. Er blendet beim Wechsel der Sonnenrichtung aus. Das Lichtfeld bleibt 1,61 MiB groß. Die Ortkette hält das Grundlicht anhand der Eingabedateien, des Sonnenstands und des Berechnungscodes im lokalen Cache. Neue Pflanzen erfordern so keinen erneuten Strahlentest durch das Mauerwerk.

**Grenzen.** Das statische Dichtefeld setzt gemischte Blattrichtungen mit geschätztem Durchlass und einer Restfüllung für Streulicht voraus. Es reagiert nicht auf jeden Windstoß. Der Hang nutzt die dunkleren Flächen der regionalen Luftaufnahme als Näherung für Wald. Seine zusätzliche Kronenhöhe von 5 bis 10 m ist eine gestalterische Schätzung und keine Messung der einzelnen Bäume. Die Schattenwerfer für die übrigen fünf Orte enthalten das dortige Gelände und Baukörper. Eigenständige Netze für Vegetation, Straßen, Wasser und Requisiten sind darin nicht enthalten.

**Ufer.** Bei der ersten Abstandsberechnung war die Weltmatrix der Ortsgruppe noch nicht aktualisiert. Ein Feld am Teich zeigte bei fester Kamera nur 6 von 45 Gräsern. Die Pflanzen erhalten jetzt vor der Stufenwahl die aktuelle Transformation und die Kamera des Bildes. Die Ufergruppen ergänzen 51 Gräser und 11 Farne außerhalb des Wassers. Der Uferstein verwendet denselben Scan wie der Felshang, dreiachsig mit kleineren Ausschnitten, weil der gebackene Atlas auf den kleinen UV-Inseln im Nahbild schwarze Flecken zeigte. Die Form der Steine bleibt unverändert.

**Weltlauf.** `npx tsx tools/ortverfahren.ts welt --plan` prüft die Eingaben, `npx tsx tools/ortverfahren.ts welt` baut geänderte Netze und Lichtfelder. Für Fahlmoos, Hochrunst, Hof 708, Milbinger und Stauwehr liegen sie unter `.cache/ortkette/<ort>/ortsnetze/`. Je Region startet der Export mit den Spielschaltern des Orts in einem eigenen Prozess. Die Felsmulde wird über das Register ausgeliefert. Die anderen fünf Lichtfelder bleiben lokal, bis Anschlüsse und Materialien im Spiel geprüft sind.

| Ortsakte | Dreiecke Boden | Dreiecke Bauten | Lichtproben |
| --- | ---: | ---: | ---: |
| Fahlmoos | 27 918 | 2 386 | 42 588 |
| Hochrunst | 46 956 | 3 122 | 8 096 |
| Hof 708 | 45 684 | 36 798 | 44 460 |
| Milbinger | 39 762 | 163 967 | 73 008 |
| Stauwehr | 37 644 | 133 646 | 28 392 |

Der Lauf für die fünf zusätzlichen Orte bei bereits gebackener Felsmulde dauerte 158 s. Der unveränderte Folgelauf prüfte alle sechs in 1,04 s. Alle fünf lokalen Lichtfelder enthalten vollständig offene und vollständig abgeschattete Himmelsproben. Die Blickpunkte der jeweiligen ersten Kamera liegen innerhalb des Rasters. Das Raster passt sich an den Umfang der Gebäude an. Die Gitterweite liegt zwischen 0,45 und 1,84 m. Für Details an einzelnen Türschwellen wäre das gröbste Raster zu weit.

### Wiederholung in Bewegung

D565 und D566 sind zwei getrennte Produktionsbuilds mit `ortlicht=1`. Die gemeinsame Bahn führt von der Zielbildkamera über den Teich zum Bogen. `node tools/mess/lichtfahrt.mjs --film <neuerOrdner> <port>` nimmt einen Stand auf. Die 250 Kameramatrizen, Windphase und 7,5 s Vorlauf stimmen für beide Aufnahmen überein. `node tools/mess/lichtfahrt.mjs <neue.json> 4566 4569` misst separat zweimal zehn Sekunden pro Build in der Reihenfolge alt, neu, neu, alt. Bei der letzten Messreihe lief anfangs noch ein lokaler CPU-Backvorgang. Die zweite Fahrt je Build lief ohne diesen Vorgang. Die Bildraten sind Messwerte der Spielschleife im M1-Browser. Der Film wird mit 25 Bildern/s wiedergegeben.

| Kamerafahrt 1280 × 720 | Ø B/s | p95 | Maximum | über 50 ms |
| --- | ---: | ---: | ---: | ---: |
| D565 | 60,0 | 17,9 ms | 25,0 ms | 0 |
| D566 | 58,8 | 19,0 ms | 51,3 ms | 1 |

Bei der ersten D566-Fassung war die Sättigung mit 0,55 zu hoch. Der Farbabgleich der Zielbildstimmung erhält die Helligkeit und reduziert die Sättigung auf 0,49 (Ziel 0,47). Der Anteil dunkler Flächen steigt von 32,8 % auf 37,5 % (Ziel 39,9 %). Alle sieben Bildwerte liegen innerhalb der bisherigen Toleranzen. Die Prüfung in Bewegung fand weder Schwarzblöcke noch großflächige Sprünge (größter Feldsprung 1,99). Feines Blattflimmern lässt sich damit nicht ausschließen.

Ablage unter `.cache/bilder/D566/final/` mit `fps.json`, `gang.txt`, `abnahme.txt` und `vergleichsfahrt/vergleich/Felsmulde-Handy.mp4` sowie `vergleichsfahrt/vergleich/Felsmulde-FPS.mp4`. Der Ausgangsfilm verwendet die Folge aus `.cache/bilder/D565/vergleichsfahrt/nachher/`.

**Freier Spielgang.** Derselbe Start wie D565, mit `MESS_GANG=1 MESS_FORMAT=1440x900 MESS_VORLAUF_MS=7500` und dem Ortslicht in beiden Builds. Je zweimal zehn Sekunden nach der festen Wartezeit, jeweils 42,1 bis 42,3 m, ohne gleichzeitigen Export oder Aufnahme. Die Werte stammen aus den vier Einzelläufen, p95 ist je Lauf angegeben.

| Build | B/s | p95 in ms | größte Bildzeit in ms | über 50 ms gesamt |
| --- | ---: | ---: | ---: | ---: |
| D565 | 56,13 / 57,32 | 32,4 / 18,7 | 67,3 | 2 |
| D566 | 56,50 / 56,33 | 32,1 / 32,5 | 68,5 | 1 |

Damit liegt der Durchschnitt beim Gehen um rund 0,3 B/s niedriger. Durchgängige 60 B/s sind nicht erreicht.


## D567 — Lichtfelder beider Regionen und Sichtgrenzen

Der Weltlauf veröffentlicht die Lichtfelder nach Prüfung der vollständigen SHA-256-Summe und des Rasters in `public/ortlicht/`. Das Register nennt je Ort Region, Weltursprung und Version. Die Felsmulde bleibt in `public/bauten-ziel/`. Das Spiel lädt je Karte zwei oder drei regionale Dateien und verwendet eine 3D-Textur. Die erste und letzte halbe Zelle liegen außerhalb der Beleuchtung. Bis zur dritten Zelle steigt der Anteil weich an. Bei anderer Sonnenrichtung nimmt das gebackene direkte Rücklicht ab. Bewegliche Objekte werfen weiterhin Echtzeitschatten, ihr reflektiertes Licht ist nicht Teil der statischen Rechnung. Am Stauwehr bleibt bei vorhandenem Himmelsattribut die zusätzliche Beleuchtung auf 55 % begrenzt, damit das Bauwerk nicht doppelt stark abdunkelt. Das ist eine gestalterische Näherung. `regionslicht=0` schaltet nur die fünf neuen Felder ab.

In Milbinger teilen sich die Normalen- und Materialkarte für Kies zwei Ebenen einer Textur mit je 1024 × 1024 Pixeln, einschließlich Mips, Wiederholung und achtfacher anisotroper Filterung. So bleibt der Boden mit Ortslicht innerhalb der 16 Fragment-Sampler des M1. Die Kronen behalten ihre bisherige 48-m-Entfernungsstufe samt Zufallsfolge. Für große Gruppen prüfen wir 12-m-Teilflächen. Die Lichtkamera verwirft nur Werfer außerhalb des zur Sonne verlängerten Bild- und Spiegelbereichs mit Filterreserve. Wald und Schilf am Wehr nutzen 8 × 8 Sichtfelder mit unveränderten Dreiecken. Der Feldindex entsteht mit `node tools/stauwehrfelder.mjs`.

### Wiederholung

`node tools/mess/ortsleistung.mjs .cache/bilder/D567/vorher 4566` und entsprechend `nachher 4569` auf den beiden Produktionsständen. Neue Ordner wählen. Jeweils 1280 × 720, DPR 1, Chromium über ANGLE Metal auf Apple M1, Ortskamera 1, Tageszeit 0,26. Nach Ladeanzeige und 7,5 s Vorlauf eine weitere Sekunde Kameravorlauf, dann je drei Sekunden hin und zurück. Messpunkte über die reale Uhr vor dem Zeichnen im Spiel. Das sind keine Zeitstempel des Monitors. Die Dreieckzahlen beziehen sich auf den im Hauptbild zurückgesetzten Renderer-Zähler einschließlich Schatten, ohne die vorherige Spiegelaufnahme.

`node tools/mess/ortsfilm.mjs vorher .cache/bilder/D567/film 4566`, entsprechend `nachher` mit Port 4569, danach `node tools/mess/ortsfilm.mjs film .cache/bilder/D567/film`. Die Aufnahmen zeigen den Hinweg mit festen Zeitschritten bei 25 Bildern/s. Je Bild werden Kameramatrix, Projektion und Spielzeit verglichen. Die FPS kommen aus der separaten Echtzeitmessung.

### Ergebnisse auf dem M1 am 15.12.2026

| Ort | FPS vorher → nachher | p95 vorher → nachher in ms | Maximum neu in ms | Intervalle über 25 ms vorher → nachher |
| --- | ---: | ---: | ---: | ---: |
| Fahlmoos | 60,0 → 60,0 | 17,3 → 17,1 | 18,6 | 0 → 0 |
| Hochrunst | 60,0 → 60,0 | 17,3 → 17,5 | 18,8 | 0 → 0 |
| Milbinger | 55,8 → 55,8 | 19,5 → 19,3 | 20,4 | 0 → 0 |
| Hof 708 | 60,0 → 60,0 | 17,4 → 17,4 | 18,5 | 0 → 0 |
| Stauwehr | 41,5 → 45,6 | 26,6 → 25,9 | 27,5 | 55 → 32 |

Am Wehr sinkt die Zahl eingereichter Dreiecke im Hauptbild einschließlich Schatten von 5,16 auf 3,40 Millionen, in Milbinger von 2,67 auf 2,22 Millionen. Der separate Zweierlauf auf demselben Build (`.cache/bilder/D567/probe-c/`) erreichte am Wehr 50,2 und in Milbinger 58,2 FPS. Kein Intervall der zehn Kameraaufnahmen lag über 50 ms. Das 60-Hz-Ziel ist auch bei 60 FPS im Mittel nicht durchgehend belegt. `node tools/mess/ortsabnahme.mjs .cache/bilder/D567/final` prüft alle gemessenen Intervalle mit 0,1 ms Rundungsreserve, meldet Überschreitungen mit Status 2 und vergleicht Feldversion, Kameraspur, Projektion und mittlere Bildhelligkeit. Lokales Flimmern kann der Mittelwert nicht ausschließen.

Am Hof 708 war die zusätzliche Abschattung im ersten Durchlauf zu stark. Die Hof-GLBs erhalten jetzt 38 % des Effekts, weil ihre Oberflächen bereits schattiert sind. Im mittleren Bild sank die Zahl fast schwarzer Pixel (Grauwert < 3 von 255, gesamtes JPEG) von 31.305 auf 12.635, vorher ohne Lichtfeld 6.780. Für diesen Eingriff wurden nur Hof 708 und dessen Messfahrt auf Port 4570 wiederholt. Die übrigen vier Aufnahmen und alle Vorher-Aufnahmen wurden unverändert übernommen. Die Bildpaare und Filme der letzten Fassung liegen unter `.cache/bilder/D567/final/film/vergleich/`. An der Torfhütte erscheint die rechte Holzwand wärmer, an der Hochrunst ist die Veränderung klein. In Milbinger sieht man die Schatten besonders unten am Haus rechts. Die scharfe Materialgrenze zur Straße bleibt sichtbar.

### Freies Gehen

`GANG=1 node tools/mess/ortsleistung.mjs .cache/bilder/D567/gang-vorher 4566 stauwehr milbinger` und entsprechend `gang-nachher 4569 milbinger stauwehr`. Zehn Sekunden W ab dem spielbaren Start, keine festgesetzte Kamera. Länge und Bewegungsrichtung folgen der Spielphysik. Am Wehr endet der Vorwärtsweg nach rund 24 m. Die zehn Sekunden enthalten auch die Zeit danach.

| Ort | Strecke in m | FPS | p95 in ms | Maximum in ms | Über 50 ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| Milbinger | 42,1 → 42,3 | 58,2 → 56,6 | 19,0 → 19,9 | 70,7 → 70,4 | 2 → 2 |
| Stauwehr | 23,8 → 23,5 | 38,4 → 41,8 | 29,7 → 25,9 | 96,9 → 142,5 | 1 → 2 |

### Hänger beim ersten Rasterwechsel und nach 40 Metern

Im freien Gang blockierte der erste Teilupload der Halmsohle in Milbinger nach etwa 2,3 s und am Wehr nach etwa 5 s. Der WebGL-Mitschnitt zeigte die synchrone Abfrage von `UNPACK_ROW_LENGTH` (3314). Das Gras setzt jetzt die drei Standardwerte für Zeilenlänge und Versatz beim Laden in Threes Zustandsspeicher. Es lädt weiterhin nur geänderte Zeilen hoch.

In Milbinger wird die Klippengruppe nach 40 m neu belegt. Vorladen des Hauptmaterials allein ließ einen Hänger von 71,5 ms übrig. Erst die getrennte Aufzeichnung der Kameras zeigte die Wartezeit von 49,8 ms bei `getProgramInfoLog` für das instanzierte `MeshDepthMaterial` der Schattenkamera. Der Vorlauf mit null Instanzen nimmt jetzt auch am Schattenpass teil. Beide Änderungen betreffen nur die Vorbereitung und liegen zeitlich nach der Filmaufnahme.

Wiederholung mit `GANG=1 node tools/mess/ortsleistung.mjs .cache/bilder/D567/gang-f 4572 milbinger stauwehr`, dann `gang-wiederholung` mit vertauschter Ortsreihenfolge. Produktionsbuild, Auflösung und Tageszeit wie oben.

| Ort | Strecke in m | FPS | p95 in ms | Maximum in ms | Über 50 ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| Milbinger | 42,3 / 42,3 | 56,8 / 57,4 | 20,0 / 19,9 | 26,1 / 26,2 | 0 / 0 |
| Stauwehr | 23,7 / 23,7 | 44,3 / 44,9 | 24,9 / 24,6 | 41,3 / 34,1 | 0 / 0 |

Der einmalige 142,5-ms-Ausreißer nach rund einer Sekunde am Wehr trat in beiden Schlussläufen nicht mehr auf. Seine Ursache ist ungeklärt. In Milbinger bleibt der mittlere Durchsatz beim Gehen unter den 58,2 FPS des Ausgangslaufs.

Zusätzliche Diagnose am festen Wehrblick, je 65 Browserintervalle nach acht Vorlaufbildern, Rohwerte in `.cache/bilder/D567/kosten-f.json`. Mit allen Zeichenaufrufen lagen die beiden Randmessungen bei 48,3 und 51,3 FPS. Nur zur Eingrenzung wurden in getrennten Durchgängen Zeichenaufrufe ausgelassen. Ohne Laubkarten und WaldLaub waren es 60,1 FPS, ohne den Spiegelpass 60,1 und ohne Schattenzeichnung 59,0. Die Gruppen überschneiden sich, ihre Zeitanteile lassen sich nicht addieren. Keine dieser Ausblendungen ist im Spiel aktiv.

## D568 — Bachbett am Stauwehr und Sichtprüfung

Am 16.12.2026 nutzten zwei Bacharme am Wehr das örtliche Modell aus `content/stauwehr-stroemung.json`. Die Linien kommen aus der Karte. Die Pegel, die wandernde tiefe Rinne und die flacheren Kiesbänke sind Annahmen für das Spiel. Die Sohle ist im Höhenraster nicht vermessen. Das Modell bildet das Ergebnis langjähriger Erosion nach. Es simuliert keinen Sedimenttransport. Zwischen Spiel-X 1076 und 1157 wirkt das ganze Profil, zwischen 1066 und 1165 einschließlich der Übergänge. Außerhalb bleibt das bisherige Gewässermodell erhalten.

Die Feinteilung von 50 cm gilt für die begehbare Oberfläche und die Abfrage der Tiefe. Das Wasserband hat neun Stützpunkte quer zum Fluss und längs höchstens 65 cm Abstand. Feuchte, Kies, Seggen und Farne folgen dem Profil. Gärten werden auch ohne bewohnte Ortsliste auf Überschneidungen mit Wasser geprüft. Ins Bett ragende Wegstücke entfallen, die Kartendaten bleiben erhalten. Am alten Übergang endet der Belag wie an einer ausgewaschenen Furt. Eine Brücke ist dort nicht rekonstruiert.

Bei einem neuen Export `node --import tsx tools/wehrwald.ts` zur Prüfung verwenden. `--setzen` korrigiert die Ausgangsnetze und schreibt beide GLBs. Bei zusammengefassten Kronen ist die Zuordnung zum Stamm über die Nähe angenähert. Danach Stammregister, Himmelsraster, Sicht- und Schattenindex und mit `node --import tsx tools/ortverfahren.ts welt` das Ortslicht erneuern. Die vorhandenen Himmelswerte an den einzelnen Baumvertices bleiben erhalten.

`node --import tsx tests/wehrwald.test.ts` prüft 208 gepackte Baumfüße und die ausgesäten Standorte. Kein Stammfuß im Wasser. Mit `--welt` gilt das auch für 70 415 ausgesäte Bäume des Œntals. `node --import tsx tests/wehrbett.test.ts` und die Variante `--welt` prüfen je 5 713 Bodenpunkte, 7 404 Wasserpunkte, Pegelrichtung, Garten- und Wegetrennung und Halmkontakt. Die Probe im Browser mit normalem Weltlicht liegt unter `.cache/bilder/D568/welt-sued.jpg`.

Die Kronen verwerfen unsichtbare Teilfelder früher, behalten aber dieselbe Auswahl sichtbarer Blattkarten. Der Spiegel schneidet zusätzlich die Ecken des sichtbaren Ausschnitts ab. Die Sonne zeichnet nur im Fenster der möglichen Empfänger einschließlich Spiegel und Filterreserve. Gegenproben mit `laubfrueh=0`, `spiegelwinkel=0` und `schattenfenster=0`. Bei 24 synthetischen Testblicken lagen alle 42 304 Empfänger einschließlich Reserve im Schattenfenster. Dessen mittlere Fläche betrug 55,8 % der Karte. Das ist keine Messung der GPU-Zeit.

### Fahrten und Echtzeit

D567 und D568 am selben M1, Chromium mit ANGLE Metal, 1280 × 720, DPR 1. Je Stand einmal die Kamerafahrt und zehn Sekunden W ab dem spielbaren Start. Die Messung erfasst Browserintervalle. Die mittlere Bildrate stammt aus dem separaten Echtzeitlauf ohne Filmaufnahme.

| Strecke | FPS vorher → nachher | p95 in ms | Maximum in ms | Über 50 ms |
| --- | ---: | ---: | ---: | ---: |
| Wehrkamera | 51,0 → 47,4 | 21,3 → 22,9 | 22,8 → 25,1 | 0 → 0 |
| Wehr zu Fuß, 23,7 / 23,8 m | 44,1 → 42,7 | 25,2 → 25,8 | 47,9 → 36,3 | 0 → 0 |
| Milbinger Kamera | 56,5 → 58,5 | 20,3 → 17,9 | 21,5 → 20,1 | 0 → 0 |
| Milbinger zu Fuß, 42,3 m | 56,9 → 57,8 | 19,8 → 19,6 | 21,8 → 23,9 | 0 → 0 |

Am Wehr überschreiten 422 von 428 Gehintervallen die 60-Hz-Grenze einschließlich Rundungsreserve. Die zusätzlichen Seggen und Steine kosten im festen Blick etwa 245 000 Dreiecke pro Durchgang in Hauptbild und Spiegel zusammen rund 491 000. Aufteilung der Ufergruppen in 16-m-Zellen verworfen. Beim Gehen sanken die Dreiecke von 4,74 auf 4,62 Millionen, die Zeichenaufrufe stiegen von 1 679 auf 1 716 und die FPS sanken auf 42,4. Auch die feinere Haus- und Buschaufteilung brachte keinen belastbaren Gewinn. Die Vergleichsbilder zeigen weiter steife alte Schilfhalme und am Südufer einen starken Glanzstreifen.

Für einen neuen Lauf den folgenden Aufrufen einen neuen Ergebnisordner und die Ports der jeweiligen Produktionsstände geben. Die Originaldaten liegen in `.cache/bilder/D568/`. Der Film unter `film/vergleich/Stauwehr-Vergleich-Handy.mp4` zeigt fünf Fahrten zu je 75 Bildern mit festen 25 Bildern pro Sekunde. Alle 375 Bildpaare stimmen in Kameramatrix, Projektion und Spielzeit überein. Größter Sprung der mittleren Helligkeit zwischen benachbarten Nachherbildern innerhalb einer Fahrt 0,55 von 255. Lokales Flimmern kann der Mittelwert nicht ausschließen.

```sh
for stand in vorher nachher; do
  port=4572
  if [ "$stand" = nachher ]; then port=4576; fi
  node tools/mess/ortsleistung.mjs "$ordner/$stand" "$port" stauwehr milbinger
  GANG=1 node tools/mess/ortsleistung.mjs "$ordner/gang-$stand" "$port" stauwehr milbinger
  WEHRFAHRT=1 node tools/mess/ortsfilm.mjs "$stand" "$ordner/film" "$port"
done
WEHRFAHRT=1 node tools/mess/ortsfilm.mjs film "$ordner/film"
WEHRFAHRT=1 node tools/mess/ortsabnahme.mjs "$ordner" > "$ordner/abnahme.json"
```

Der letzte Aufruf meldet Status 2 bei Überschreitung des Bildzeitbudgets. D568 hat diesen Status.

## D569 — Schilf, Kies und weitere Bachläufe

Stand 16.12.2026. `roehricht.ts` nimmt die Standorte aus der vorhandenen Schilfgeometrie am Wehr. Die Bänder werden im Spiel durch 4 476 Halme mit unterschiedlich geneigten Blattspreiten ersetzt. Ein Teil trägt Rispen. Halme und Schatten folgen derselben Windphase. 831 Halme stehen im Bereich der beiden Bacharme. Der Test rekonstruiert jeden Fuß aus der Instanzmatrix und prüft die Spielhöhe auf 2 mm. Die ursprüngliche GLB bleibt für `roehricht=0` erhalten. Die ehemaligen Standorte werden gruppiert und neu besetzt. Die Einzelhalme sind keine Vermessung.

Die Nahgeometrie der Seggen bleibt bis 15 m erhalten. Zwischen 15 und 30 m wandern die Zwischenpunkte zur Spitze, ab 33 m reicht ein Dreieck pro Halm. Die Steine gehen über ihre projizierte Breite von zehn bis sechs Pixeln in eine Form mit 30 statt 81 Dreiecken über. Tests für die Reserven bei einer Richtungsänderung und für die Geometrie auf beiden Seiten des Wechsels stehen in `tests/seggen.test.ts` und `tests/kies.test.ts`. Die Gegenprobe läuft mit `seggenlod=0&kieslod=0`. Bei der Wehrkamera gehen 134 691 Seggendreiecke auf 73 644 und 110 727 Kiesdreiecke auf 62 628 zurück. Diese isolierten Zahlen gelten pro Durchgang und berücksichtigen die geänderte Schilfgeometrie nicht.

Für die Kiesarme begrenzt der Wassershader helle Reflexe oberhalb einer Schwelle und streut kurze Wellen abhängig von der Strömung. Die erste Probe mit höherer Rauheit verbreiterte den Glanz zu stark. Die Messung betrachtet den fest gewählten Ausschnitt des Südufers in allen 75 Bildern vor und nach der Anpassung. Das Ergebnis in `abnahme.json` bezieht sich auf Grauwerte im JPEG nach dem Tonemapping.

### Räumliche Abdeckung

Die beiden Flussarme am Wehr behalten ihr eigenes Pegelmodell. Für beide Spielregionen berechnet `src/world/bachbett.ts` aus den Kartenachsen natürlicher, drei bis vier Spielmeter breiter Bäche ein Längsprofil mit einem flacheren Innenbogen und einer versetzten tiefen Rinne. Knoten mit zu großen Höhenabweichungen, enge Kehren, Sonderbauwerke, Stillwasser, Wasserfälle und Grabensysteme sind ausgenommen. Die modellierten Höhen sind Annahmen auf Basis des Geländes. Die kartierte Linienführung bleibt erhalten. Der Übergang zum bisherigen Gelände zählt zur Länge. Die feine Sohle und der detaillierte Wasserstreifen gelten auf der Nahstufe. Im Weltstandard kann `bachbett=0` die neuen regionalen Profile abschalten.

| Region | Länge in m | Teilstücke | Geprüfte Punkte am Boden / im Wasser | Ausgesparte Grabenstücke |
| --- | ---: | ---: | ---: | ---: |
| Œntal | 4 569 | 1 209 | 8 115 / 1 200 | 238 |
| Fahlmoos | 6 403 | 1 724 | 8 226 / 1 176 | 4 320 |

`node --import tsx tests/bachbett.test.ts oental` und derselbe Lauf mit `fahlmoos` prüfen die Längsrichtung vollständig ausgeprägter Teilstücke, die unveränderten Listen der Teiche und Fälle und den Grabenabstand. Die Punktzahlen stammen aus den Umgebungskacheln der zwei Kameras. Die neuen Aufnahmen sind Stichproben, keine Sichtprüfung jedes Meters. Am Wehr wird zusätzlich die Lage der gepackten Stämme geprüft.

### Vergleich wiederholen

Zwei Produktionsstände bereitstellen. Für den folgenden Lauf einen freien Ordner in `ordner` und die Ports in `alt` und `neu` setzen. Die Messungen nacheinander durchführen, damit die Renderer sich nicht die GPU teilen.

```sh
for stand in vorher nachher; do
  port=$alt
  if [ "$stand" = nachher ]; then port=$neu; fi
  node tools/mess/ortsleistung.mjs "$ordner/$stand" "$port" stauwehr milbinger
  GANG=1 node tools/mess/ortsleistung.mjs "$ordner/gang-$stand" "$port" stauwehr milbinger
  node tools/mess/ortsleistung.mjs "$ordner/bach-$stand" "$port" wiesenbach moorbach
  WEHRFAHRT=2 node tools/mess/ortsfilm.mjs "$stand" "$ordner/film" "$port"
done
WEHRFAHRT=2 node tools/mess/ortsfilm.mjs film "$ordner/film"
WEHRFAHRT=2 node tools/mess/ortsabnahme.mjs "$ordner" > "$ordner/abnahme.json"
```

D569 liegt in `.cache/bilder/D569/`. Vier Ufer-Nahfahrten der Vorherseite stammen aus D568. Die Wehrkamera, die zwei regionalen Fahrten und alle Echtzeitläufe wurden für D569 neu gemessen. `film/vergleich/Bachufer-Handy.mp4` und `film/vergleich/Bachufer.mp4` zeigen die Fahrten bei festem 25-Hz-Takt. Die Bildraten werden unabhängig davon im Browser erfasst.

### Bildzeiten und Verknüpfung am Wehr

M1, Chromium mit ANGLE Metal, 1280 × 720, Pixeldichte 1. Sechs Sekunden für die Kamerafahrten, zehn Sekunden für den Gang. Bei den Fahrten blieb die Kamera auf derselben Bahn. Bei den Spielläufen wurde W gedrückt. Die beiden neuen Bachkameras erreichen im Mittel 60 FPS. Auch dort gibt es einzelne Intervalle oberhalb von 16,67 ms. Die Abnahme mit der Bildzeitvorgabe liefert Status 2.

| Ort | FPS D568 → D569 | p95 in ms D568 → D569 |
| --- | ---: | ---: |
| Wehrkamera | 47,20 → 48,30 | 22,9 → 22,4 |
| Milbinger Kamera | 57,97 → 58,13 | 18,1 → 18,2 |
| Milbinger 42,3 m | 56,94 → 57,02 | 19,8 → 19,9 |
| Wiesenbach Œntal | 60,00 → 60,00 | 17,2 → 17,8 |
| Moorbach Fahlmoos | 60,02 → 60,00 | 17,3 → 17,7 |

Der Anteil der Pixel ab Grauwert 230 am Südufer fiel im Messfenster von 1,49 % auf 0 %, das 99. Perzentil von 240 auf 163. In Fahlmoos fällt die gerade Kartenachse weiterhin auf. Der Film und `abnahme-mit-baechen.json` zeigen den Stand vor der letzten Änderung des Materialvorlaufs. Dieser ändert keine Halme, Farben oder Kameras.

Auf den 23,7 m am Wehr lag D568 bei 42,54 FPS, p95 25,9 ms, Maximum 32,9 ms. Im ersten D569-Lauf stieg das Maximum auf 87,2 ms. Die Spur in `diagnose/stauwehr.json` belegt bei 3,30 s den ersten Aufruf von `wehrseggen-bogen` mit 27 Instanzen, eine Programmverknüpfung und 63,7 ms im Zeichenaufruf. Beim ersten Vorlauf kam das Programm nochmals im Gang. Jetzt bleibt die leere Nahstufe bis zum Farbpass der Spielkamera nach dem Laden angemeldet. In `diagnose-e` erschien die Nahstufe wieder nach 3,29 s, ohne Programmverknüpfung. Mit `PROGRAMME=1 GANG=1 node tools/mess/ortsleistung.mjs "$ordner/diagnose" "$neu" stauwehr` schlägt der Test bei erneutem Verknüpfen im Gang fehl. Die Instrumentierung beeinflusst die Bildrate.

Zwei Spielläufe ohne Instrumentierung nach dem Vorlauf (`gang-e`, `gang-e-2`) ergaben 42,67 und 43,63 FPS bei 23,7 und 23,8 m. p95 lag bei 25,9 und 25,4 ms, die Maxima bei 39,4 und 32,1 ms. Es blieben 50 bzw. 29 Intervalle über 25 ms, beide Läufe ohne Intervall über 50 ms. Die mittlere Zahl der Dreiecke pro Bild ging von etwa 4,74 auf 4,39 Millionen zurück. Das kontinuierliche 60-FPS-Ziel bleibt offen.

## D570 — Erosion und Zulauf am Wehr

Am Wiesenbach und am Moorbach war der Wasserrand fast parallel zur Kartenachse. Der Niedrigwasserlauf folgt jetzt einer kubischen Kurve im kartierten Korridor. Die Außenbögen tiefen die Rinne aus. Auf der Innenseite läuft eine Kiesbank in den Bach. Die Ufer haben voneinander abweichende Bruchkanten. Die Rückprojektion an einem Richtungswechsel benutzt die Gehrung des Wasserstreifens. So greifen Boden, Wasser, Geröll und Bewuchs auf dasselbe Profil zurück. Die Geschwindigkeiten variieren mit Richtung, Breite und Wassertiefe. Das Verfahren bildet die Spuren der Erosion prozedural ab. Es berechnet keinen Sedimenttransport und keinen mengengetreuen Abfluss.

Die beiden Arme beim Steg behalten ihre eigenen Profilfunktionen. Der Südarm folgt nun ab Spiel-X 1022 dem Modellpegel mit vollem Gewicht ab 1036. Am früheren Beginn bei 1066 lag der Startpunkt der Spielerin noch im groben Raster. Dieses hatte eine Gegensteigung und einen künstlichen Wasserfall zwischen 1059 und 1063. Das verlängerte Profil ersetzt diese Stelle anhand der benachbarten Geländehöhen. Die neuen Pegel in `content/stauwehr-stroemung.json` sind geschätzt. Die Altbäume bleiben fest. Der neue Test prüft den Pegelverlauf auf der Startstrecke zusätzlich zur Prüfung aller Stammfüße.

`uferholz.ts` setzt verästelte Wurzelfächer an Steilstufen und angeschwemmtes Bruchholz auf flachen Kies. Die Kleinteile sind Dekoration ohne eigene Kollision und ohne Rückwirkung auf die Strömung. Das verhindert, dass die Figur an schmalen Zweigen hängen bleibt. `uferholz=0` schaltet die Schicht ab. Die Seggen halten ihre 15–30-m-Überblendung und den 90-m-Auslauf. Die Sortierung prüft alle 50 cm statt alle drei Meter die Zuordnung. Der Test für den leeren Materialvorlauf beginnt weiter westlich, weil der ehemalige Testpunkt durch die Verlängerung des Südarms jetzt nahe Seggen hat. Für beide bisherigen Kameras gelten die alten Dreiecksgrenzen.

### Messung wiederholen

Wie D569 mit `WEHRFAHRT=3` für Film und Abnahme. Die zusätzliche achte Fahrt zeigt den Zulauf. Die Aufnahmen liegen in `.cache/bilder/D570/film/`. Vier Vorherfahrten am Steg stammen aus der D569-Nachherreihe, die beiden regionalen Vorherfahrten ebenfalls. Die Wehrkamera und der Zulauf wurden mit dem letzten D569-Build aufgenommen. Alle Filmspuren nutzen den festen 25-Hz-Takt und die gleichen Kameramatrizen. Die Echtzeitwerte stammen aus getrennten Browserläufen. Die Filmdateien sind keine Aufzeichnung ihrer Ausgabegeschwindigkeit.

### Bildzeiten D570

M1, Chromium mit Metal, 1280 × 720, DPR 1. Die feste Wehrkamera läuft sechs Sekunden. Der spielbare Gang hält zehn Sekunden W. Beim zweiten Paar lief der neue Gang zuerst. Beide Builds benutzen dieselben Einstellungen für Auflösung, Kantenglättung, Schatten, Spiegelung und Sichtweite.

| Lauf D569 → D570 | FPS | p95 in ms | Maximum in ms | Bilder über 50 ms |
| --- | ---: | ---: | ---: | ---: |
| Wehrkamera | 40,15 → 38,24 | 28,8 → 36,3 | 32,0 → 58,8 | 0 → 1 |
| Wehrkamera wiederholt | 38,17 → 37,38 | 33,8 → 40,8 | 64,5 → 82,7 | 1 → 3 |
| Gang 23,8 → 26,1 m | 37,23 → 28,82 | 32,3 → 48,8 | 56,6 → 159,5 | 1 → 13 |
| Gang wiederholt 23,8 → 26,0 m | 31,43 → 35,32 | 45,6 → 44,0 | 115,3 → 111,1 | 10 → 8 |
| Wiesenbach | 59,50 → 60,01 | 18,0 → 17,9 | 50,4 → 19,0 | 1 → 0 |
| Moorbach | 59,53 → 59,09 | 19,7 → 19,8 | 28,1 → 27,6 | 0 → 0 |

Im ersten Gang sinkt die Zahl eingereichter Dreiecke pro Bild von 4,39 auf 3,88 Millionen. An der festen Kamera sind es 3,75 und 3,47 Millionen, bei 1.277 und 1.339 Zeichenaufrufen. Engere Haus- und Buschgruppen begrenzen die mitgezeichnete Umgebung. Die Blattkarten am Wehr benutzen eine eigene Alphatextur für Schatten. Der Sonnenpass braucht nur die Tiefe, der Spiegelpass verwirft seinen Tiefenpuffer nach der Aufnahme. Zur Gegenprobe lassen sich die Gruppen über `wehrzellen=0`, die Blattänderungen über `kronenalpha=0&laubfolge=0` und die Farbausgabe der Sonnenkarte über `sonnentiefe=0` zurückstellen.

Die feste Kamera fällt zweimal zurück. Die Gehstrecken weichen durch die veränderte Wassertiefe voneinander ab. Der Geschwindigkeitsgewinn des zweiten Gangs lässt sich im ersten nicht bestätigen. Auch am Wiesenbach liegen einzelne Intervalle über dem Budget von 16,67 ms. Die Leistungsprüfung bleibt rot.

```sh
ordner=.cache/bilder/D570
node tools/mess/ortsleistung.mjs "$ordner/wiederholung-vorher" "$alt" stauwehr
node tools/mess/ortsleistung.mjs "$ordner/wiederholung-nachher" "$neu" stauwehr
GANG=1 node tools/mess/ortsleistung.mjs "$ordner/wiederholung-gang-nachher" "$neu" stauwehr
GANG=1 node tools/mess/ortsleistung.mjs "$ordner/wiederholung-gang-vorher" "$alt" stauwehr
WEHRFAHRT=3 node tools/mess/ortsabnahme.mjs "$ordner" > "$ordner/abnahme.json"
```

Die Profiltests in `tests/bachbett.test.ts` prüfen 13.048 Stellen mit vollem Einfluss in beiden Regionen. 6.592 von 6.872 untersuchten Bögen sind außen tiefer. Alle 208 geprüften Stammfüße am Wehr liegen trocken. In der Aufnahme am Südufer bleibt rechts hinter dem niedrigen Wall eine helle Stelle sichtbar. Die Kamerafahrten sind Stichproben.

Eine getrennte Diagnose am neuen Stand nach 4,9 Sekunden Gehen übersprang am selben Standpunkt jeweils die Zeichenaufrufe eines Durchgangs. Je Block acht Bilder einschwingen, dann 82 Bildintervalle messen, anschließend die Reihenfolge umkehren. Mit allen Durchgängen lagen die Mittel bei 28,33 / 27,94 / 29,95 ms. Ohne Zeichenaufrufe des Spiegels waren es 22,44 / 21,30 ms, ohne jene der Sonnenkarte 26,59 / 25,22 ms und ohne jene des Hauptbilds 17,67 / 22,39 ms. Die Werte in `.cache/bilder/D570/passprobe.txt` enthalten Browser und Instrumentierung. Sie lassen sich wegen paralleler Arbeit auf CPU und GPU nicht zu einer GPU-Zeit addieren. Der Spiegel allein erklärt die Überschreitung nicht. Alle Durchgänge bleiben im Spiel aktiv.

## D571 — Vegetation und Ufer am Stauwehr

Für den Vergleich dient der letzte D570-Produktionsbuild. Die Aufnahmen von D570 wurden mit ihrer Kameraspur, Projektion und 7,5 Sekunden Vorlauf übernommen. Die Echtzeitmessungen beider Stände sind neu. Ergebnisse liegen in `.cache/bilder/D571/abgleich/`. Die Zwischenversuche in `probe-a`, `probe-gang-a`, `probe-b` und `probe-gang-b` sind von der Abnahme getrennt.

- Waldholz und Kronenkerne teilen sich pro Netz die einmal berechneten räumlichen Grenzen. Die Sonnenkamera hat ihre eigene Auswahl. Direkt benachbarte sichtbare Bereiche werden in einem Aufruf gezeichnet. Der eingeschobene Schattenpass stellt den zuvor gewählten Farbbereich wieder her. Gegenprobe mit `waldbloecke=0`.
- Dünn besetzte Teilkronen teilen einen Zeichenaufruf. Die Reihenfolge für die Distanzstufe bleibt an die ursprüngliche 48-m-Gruppe gebunden. Die Hüllnormale wird einmal beim Aufbau berechnet. Gegenprobe mit `laubbuendel=0&kronenfarbe=0`. Der Himmel liegt im Tiefenpuffer auf der hinteren Ebene und folgt jetzt den deckenden Flächen. Gegenprobe mit `himmelspaet=0`.
- Die erste Uferprobe B sortierte Kies und Seggen für jede Kamera getrennt. Der Endstand behält die Vereinigungsmenge der letzten beiden Sichtfelder. Dadurch steht nach einem Blickwechsel sofort der neue Ausschnitt bereit. Alte Gruppen dürfen höchstens einen weiteren Durchgang mitlaufen. Wind, Absenkung und beide Endformen der Distanzüberblendung sind in den Grenzen enthalten. Nur Netze ohne eigenen Schattenwurf benutzen dieses Verfahren. Gegenprobe mit `ufersicht=0`.
- Ab Spiel-X 1069 brechen die Ufer unabhängig voneinander aus. An beiden Armen prüft der Test die Höhendifferenz über 84 cm quer zum Rand. Am Südarm sind 101 Proben flach und 79 steil, am Nordarm 85 flach und 69 steil. Die Startstrecke behält ihr Profil. Die Erosion ist weiterhin prozedural modelliert. Wind und Wassertiefe beeinflussen die Darstellung, Sediment bewegt sich im laufenden Spiel nicht.

### Wiederholung und Messung der Vegetation

Frische Ordner verwenden. Die beiden Produktionsserver laufen nacheinander unter Last. Je Build wie in D570 `ortsleistung.mjs` für `stauwehr milbinger` mit und ohne `GANG=1` aufrufen. Danach die vier Wiederholungsläufe für das Wehr durchführen. Die Abnahme prüft auch für die Fünferfahrt die GPU und URL-Parameter der Wiederholungen. Die gesonderte GPU-Probe unterbricht das Zeichnen der Vegetation ausschließlich im Messbrowser. Die zwischen vollständigem und verkürztem Durchgang gemessenen Unterschiede sind keine isolierten Shaderzeiten. Sie enthalten auch die geänderte Überdeckung dahinterliegender Objekte.

```sh
WEHRFAHRT=1 node tools/mess/ortsfilm.mjs vorher "$ordner/film" "$alt"
WEHRFAHRT=1 node tools/mess/ortsfilm.mjs nachher "$ordner/film" "$neu"
WEHRFAHRT=1 node tools/mess/ortsfilm.mjs film "$ordner/film"
WEHRFAHRT=1 node tools/mess/ortsabnahme.mjs "$ordner" > "$ordner/abnahme.json"
node tools/mess/kronenzeit.mjs "$ordner/vegetation-neu" "$neu" wehr
node tools/mess/kronenzeit.mjs "$ordner/vegetation-alt" "$alt" wehr
```

### Ergebnisse auf dem M1

Chromium mit Metal, 1280 × 720, DPR 1. In der zweiten Runde lief beim Gehen der neue Stand zuerst. Die freie Figur benutzt dieselbe Startposition, dieselbe Taste und zehn Sekunden Spielzeit. Die Watstrecke im Modell wurde nicht geändert. Unterschiede der erreichten Meter bleiben im Bericht sichtbar.

| Lauf D570 → D571 | FPS | p95 in ms | Maximum in ms | Intervalle über 50 ms |
| --- | ---: | ---: | ---: | ---: |
| Wehrkamera | 37,53 → 40,09 | 35,9 → 32,4 | 48,3 → 39,9 | 0 → 0 |
| Wehrkamera wiederholt | 40,10 → 39,76 | 33,4 → 32,9 | 40,7 → 54,5 | 0 → 1 |
| Gang 25,6 → 26,3 m | 32,69 → 34,54 | 46,2 → 44,1 | 247,3 → 135,1 | 9 → 7 |
| Gang wiederholt 26,4 → 26,3 m | 39,42 → 39,19 | 30,8 → 32,0 | 64,7 → 49,9 | 2 → 0 |
| Kontrolle Milbinger | 45,41 → 45,37 | 25,8 → 27,6 | 31,7 → 37,2 | 0 → 0 |
| Kontrolle Milbinger zu Fuß | 44,75 → 50,11 | 27,4 → 24,9 | 79,2 → 55,8 | 3 → 1 |

Die Renderstatistik meldet im ersten Kameralauf 1.339 → 1.221 Zeichenaufrufe und 3,47 → 3,35 Millionen Dreiecke pro Bild. Im ersten Gang sind es 1.675 → 1.481 Aufrufe und 3,89 → 3,86 Millionen Dreiecke. Die Wiederholungen bestätigen den Rückgang der Aufrufe. Bei der Bildrate ist die Streuung zwischen den Läufen größer als der Unterschied der beiden Builds. Kein Lauf hält durchgehend 16,67 ms.

Die fünf Fahrten enthalten jeweils 75 geprüfte Bildpaare. Der mittlere absolute Helligkeitsunterschied benachbarter Pixel im oberen, 260 Pixel hohen Bildstreifen der Wehrkamera liegt bei 9,097 → 9,106 von 255. Das ist eine Stichprobe für den Kantenkontrast an Bäumen und Dach. Es schließt lokale Unterschiede nicht aus. Rechts hinter dem niedrigen Wall am Südufer bleibt ein heller Streifen sichtbar. Für den Film gilt ein fester Takt von 25 Bildern pro Sekunde.

GPU-Messung mit `kronenzeit.mjs`, 18 Paare je Durchgang und Stand. Die Zeit der vollständigen Durchgänge und die Differenz zwischen Zeichnen und Auslassen der ausgewählten Vegetation sind jeweils Mediane. Die einzeln instrumentierten Durchgänge sind wegen des Synchronisierens und überlappender Arbeit nicht addierbar. Die Messdaten liegen unter `.cache/bilder/D571/vegetation-alt/` und `.cache/bilder/D571/vegetation-neu/`.

| Durchgang | Aufrufe Vegetation | Dreiecke Vegetation | vollständiger Durchgang in ms | Differenz mit und ohne Vegetation in ms |
| --- | ---: | ---: | ---: | ---: |
| Hauptbild | 266 → 202 | 792.328 → 773.319 | 20,76 → 20,70 | 6,54 → 6,95 |
| Spiegel | 251 → 199 | 740.426 → 718.263 | 20,86 → 21,01 | 2,02 → 2,74 |
| Sonne | 148 → 133 | 529.280 → 533.243 | 11,39 → 10,85 | 1,73 → 0,13 |

Die Zahl der Aufrufe für die ausgewählten Netze sinkt um 19,7 Prozent. Die separat gemessene Zeit der vollständigen Durchgänge ändert sich nur wenig. Für die Kosten des Hauptbilds und der Spiegelung bleibt die gezeichnete Fläche wichtig, insbesondere die Überdeckung in den Kronen.

### Ausreißer auf der Startstrecke

`PROGRAMME=1 GANG=1 node tools/mess/ortsleistung.mjs "$ordner/diagnose" "$neu" stauwehr` protokolliert jetzt zusätzlich die Kameralage und die Zeitmarken vor und nach Spiegelung und Hauptbild. Die Messung beeinflusst den Ablauf und zählt nicht als Wiederholung. In `.cache/bilder/D571/diagnose/stauwehr.json` erscheint bei 6,75 s in der Nähe von X 1050,67 und Z 881,17 ein Abstand zweier Bildanfänge von 75,6 ms. Von der letzten Markierung des vorherigen Durchgangs bis zum nächsten Bildanfang vergingen 48,7 ms. Im gesamten Gang gab es keinen Aufruf von `linkProgram`. Eine zusätzliche Chromium-Aufzeichnung in `.cache/bilder/D571/spur.json` enthält bei 6,75 s einen langen Animationsframe von 115,3 ms. Der Browser weist davon 18,2 ms dem Frame-Callback zu. Die übrige Zeit lässt sich mit dem JS-Profil allein nicht eindeutig zuordnen.

Am Südufer bleibt der helle Streifen hinter dem Wall offen. Der Vergleich liegt in `.cache/bilder/D571/abgleich/film/vergleich/Stauwehr-Vergleich-Handy.mp4` und `.cache/bilder/D571/abgleich/film/vergleich/Stauwehr-Vergleich.mp4`.

## D572 — Vegetation, Bildausgabe und Südufer

Am Stauwehr gehen für jede ebene Blattkarte zwei Achsen und der Ort als neun Float32-Werte an die GPU. Die dritte Achse wird bei Z = 0 nie benötigt. Der Atlas benötigt einschließlich Farbe und Hüllnormale 64 statt 92 Byte je Instanz. Das ist die Größe der Instanzattribute im Puffer. Wie viel davon die GPU aus dem Speicher liest, hängt vom Cache ab. Farb- und Schattenprogramm verwenden dieselbe Projektion. `kronenpaket=0` schaltet die bisherige Matrix wieder ein.

Waldholz, Laubkerne und Nadelkerne verwenden beim Laden kleinere Hüllboxen je 96 Dreiecke. Für jede Kamera entfallen vollständig unsichtbare Enden eines Indexbereichs. Kleine Lücken zwischen benachbarten Bereichen bleiben im selben Aufruf. Gegenprobe mit `waldfein=0`. Das erhöht die Zahl der Aufrufe etwas. Im Test bleiben die sichtbaren Karten, UVs, Farbwerte und Normalen beim Wechsel zwischen Sonnen- und Farbpass erhalten. Die erste Probe A ohne Normalenattribut erzeugte einen Shaderfehler. Sie ist verworfen. Die beiden GPU-Messwerkzeuge werten jetzt auch WebGL-Fehler der Konsole aus.

### Spielbarer Gang und freie Kamera

Produktionsbuild D571 gegen D572 auf dem M1 unter Chromium mit Metal. 1280 × 720, gleicher Sonnenstand, gleiches Lichtfeld, 7,5 s Vorlauf nach der Lademarke. Mit `ortsleistung.mjs` zehn Sekunden W ab Spielstart (26,3 bis 26,4 m) und sechs Sekunden Kamerafahrt getrennt messen. Wiederholung in umgekehrter Reihenfolge. Die Werte stammen aus dem Spiel ohne Aufnahme. Jede Tabellenzelle zeigt vorher → nachher.

| Test | FPS | p95 in ms | Maximum in ms | über 50 ms |
| --- | ---: | ---: | ---: | ---: |
| Gang | 39,39 → 43,33 | 34,8 → 29,0 | 58,8 → 40,6 | 2 → 0 |
| Gang Wiederholung | 42,15 → 42,91 | 29,0 → 28,7 | 43,7 → 50,6 | 0 → 1 |
| Kamera | 41,23 → 41,44 | 27,4 → 30,7 | 31,4 → 42,2 | 0 → 0 |
| Kamera Wiederholung | 45,79 → 44,07 | 24,5 → 26,5 | 29,6 → 39,4 | 0 → 0 |

Die Kamera zeigt in beiden Durchläufen höhere p95-Werte. Die Wiederholung im Gang hat eine einzelne Spitze bei 4,35 s. Die Ursache dafür ist noch offen. Keiner der Läufe hält die 16,67 ms ein. An der früheren Hängerstelle (6,55 bis 7,10 s nach Start, gemessen ab erstem Bildbeginn) sinkt das Maximum von 58,8 auf 32,0 und in der Wiederholung von 43,7 auf 30,1 ms.

### Layout und getrennte GPU-Messung

`node tools/mess/hofausgabe.mjs <neuer-name> <port> stauwehr gang` prüft die Startstrecke mit Chromium-Ablaufspur. Die Anzeige des Flussvaters erscheint nach etwa 6,8 s, das Fundstück nach rund 9,1 s. Beim ersten Einblenden der Regentenanzeige beanspruchte das Layout 24,25 ms. Der Browser setzt beide Anzeigen jetzt beim Laden. Vor der Freigabe bleiben sie unsichtbar und für Fokus und Eingaben gesperrt. Die erste korrigierte Spur in `.cache/mess/d572neu2/` hat als längstes Layout 1,35 ms. Der Vergleich liegt in `.cache/mess/d572alt/`. Die Instrumentierung beeinflusst das Timing.

### Bildvergleich und Ufer

Die Kiesbank läuft am Südarm über eine alte Geländesenke aus. Die Geländehöhe bleibt mit der Flutprobe und der begehbaren Oberfläche gekoppelt. Die Anhebung bildet eine abgelagerte Bank nach. Das Spiel berechnet keinen dynamischen Sedimenttransport. Bei 819 Stichproben zwischen X 1126 und 1157, jeweils 3 bis 9 m südlich der Armachse, lagen zuvor 150 Punkte der Netzoberfläche unter dem Staupegel. Jetzt liegen alle darüber. Die kleinste Reserve über beide Höhenproben beträgt 17,9 cm. `tests/wehrbett.test.ts` prüft das auch mit `--welt`.

`WEHRFAHRT=1` für `ortsfilm.mjs` und `ortsabnahme.mjs`. Die Vorherbilder und ihre exakten Kameraspuren stammen aus dem letzten D571-Build. Je fünfmal 75 Bildpaare mit gleicher Projektion, Zeit und Auflösung. Der helle Streifen rechts hinter der Böschung verschwindet, die Reflexion im Bach bleibt. Im 125 × 82 Pixel großen Ausschnitt ab (848, 339) fällt der Mittelwert des 99. Helligkeitsperzentils von 122,25 auf 114,21 von 255. Der Kantenkontrast über Dach und Kronen bleibt bei 9,106 → 9,109. Das belegt nur die Stichprobe. Kein Wechsel von Auflösung, Kantenglättung, Sichtweite oder Vegetationsdichte.

Unter `.cache/bilder/D572/` liegen `abnahme.json`, `film/vergleich/sued.jpg`, `film/vergleich/Stauwehr-Vergleich-Handy.mp4` und `film/vergleich/Stauwehr-Vergleich.mp4`. Die Videos laufen mit festem 25-Hz-Takt. Die Zahlen im Wehrbild sind aus der ersten Echtzeitmessung der freien Kamera. Die automatische Abnahme meldet wegen der Bildzeiten Status 2.

### Kontrollmessung D572

In `.cache/mess/d572kontrollealt/` und `.cache/mess/d572kontrolleneu/` markiert der Messlauf die erste Freigabe der Schaltfläche „Stellen“ nach 6,77 bzw. 6,71 s. In den folgenden 100 ms summieren sich die Layoutzeiten auf 24,520 → 0,266 ms. Die größte Lücke der gesamten Display-Spur beträgt in beiden Läufen rund 50 ms.

`node tools/mess/kronenzeit.mjs <neuer-ordner> <port> wehr` am festen Wehrblick. Ergebnisse in `.cache/bilder/D572/vegetation-alt/` und `.cache/bilder/D572/vegetation-neu/`. Je 18 gültige Paare mit und ohne ausgewählte Vegetation, im neuen Hauptbild 17. Ausgewiesen sind die Mediane der eingereichten Dreiecke und der gepaarten Differenzen. Die Zeit der vollständigen Durchgänge umfasst jeweils alle Materialien. Durchgänge sind wegen Überlappung und Synchronisation nicht addierbar.

| Durchgang | Vegetationsdreiecke | Differenz in ms | Voller Durchgang in ms |
| --- | ---: | ---: | ---: |
| Hauptbild | 773.319 → 713.233 | 6,39 → 6,59 | 20,50 → 21,66 |
| Spiegel | 718.263 → 659.145 | 3,07 → 1,22 | 20,97 → 21,19 |
| Sonne | 533.243 → 437.707 | 1,16 → 0,60 | 11,83 → 12,82 |

Die Differenzen sprechen für geringere Vegetationskosten im Spiegel. Alle drei vollständigen Durchgänge fallen in diesem Lauf langsamer aus. Die kleinere Datenmenge allein belegt keinen allgemeinen Gewinn. Als Nächstes Überdeckung und Materialkosten der Blattkarten im Hauptbild messen. Den Zeitausreißer bei 4,35 s unabhängig vom Regentenhinweis untersuchen.

## D573 — Kronenlicht und Bodenpflanzen

Am Stauwehr entfällt für Blattkarten mit einer von der Sonne abgewandten Hüllnormalen der direkte Sonnenanteil samt Schattenabfrage. Dessen Gewicht beträgt dort bereits null. Durchlicht, Umgebungslicht, Rauheit, Alpha-Test und das Werfen von Schatten bleiben erhalten. Mit `kronenlicht=0` gilt das bisherige Material.

### Kosten des Materials

`node tools/mess/kronenzeit.mjs <neuer-Ordner> <Port> licht` wechselt in derselben Szene zwischen beiden Materialien. Die Zahl der Kartendreiecke bleibt bei 335 570 im Hauptbild und 288 552 im Spiegel. Differenzen sind alte minus neue Zeit je Paar. Die Variante mit konstanten Werten je Karte und fester Rauheit verlor alle 18 Hauptbildpaare. Feste Rauheit allein gewann nur sieben. Beide Varianten sind verworfen.

Beim übernommenen Test auf die Sonnenrichtung liegt die mediane Differenz erst bei −0,06 ms im Hauptbild und −1,08 ms im Spiegel, beim zweiten Versuch bei +0,68 und +0,54 ms. Im zweiten Versuch gewinnen beide Pässe je zehn von 18 Paaren. Nach dem Entfernen der Zeitabfragen folgen sechs Paare mit je acht Aufwärmbildern und 48 Bildintervallen pro Material. Drei gewinnt das neue Material. Insgesamt 39,29 → 38,68 FPS am festen Blickpunkt. Ein stabiler Gewinn allein durch die Materialänderung ist damit nicht belegt. Messdaten unter `.cache/bilder/D573/abgleich/licht5/` und `.cache/bilder/D573/abnahme/licht/`.

### Bewegung und Hänger

`PROGRAMME=1 GANG=1 node tools/mess/ortsleistung.mjs <neuer-Ordner> <Port> stauwehr` protokolliert langsame Einzelschritte. In `.cache/bilder/D573/spur-alt/` beanspruchte die erste Neuauswahl der Bodenpflanzen bei 4,25 s im Schritt 5 allein 12,5 ms. Die nächste Auswahl wird jetzt im 60-m-Umkreis nach und nach vorbereitet, mit einem weichen Zeitbudget von 0,6 ms pro Bild. Das Nachziehen ab acht Metern, die Auswahl im 48-m-Kreis, Reihenfolge und Ausblendung bis 40 m bleiben gleich. Bei fehlendem Vorrat oder einem Sprung greift die vollständige Berechnung. Gegenprobe mit `wehrbodenpuffer=0`. In `.cache/bilder/D573/abnahme/spur-final/` dauert der Schritt bei 4,21 s nur 1,4 ms. Bei 4,39 s liegen jedoch weitere 24,8 ms zwischen dem Ende eines Bildes und dem Beginn des nächsten.

### Erster Kontakt mit der Einzelwurzel

Bei 4,44 s forderte der Browser die Farb- und Normalkarte von `wurzel-einzel` an. Das ist in den beiden Spuren `.cache/mess/d573final/` und `.cache/mess/d573cpufinal/` zu sehen. Das CPU-Profil zeigt beim ersten Kontakt außerdem das Kopieren und Transformieren von Geometrie. Das Wiederverwenden unveränderter React-Elemente der Landschaft half an dieser Stelle nicht (46,7 und 45,8 ms) und die Kamerafahrten fielen auf 37,63 und 39,85 FPS. Dieser Versuch unter `.cache/bilder/D573/kacheln/` ist verworfen.

Jetzt bereitet das Wehr die bereits vorab geladene Wurzelgeometrie vor. Das geteilte Material kommt in die vorhandene Ladeschleife für höchstens eine fertige Karte je Bild. `scanvorlauf=0` schaltet die Vorbereitung der Scans ab. Ein CPU-Profil des Gangs entsteht mit `GANG=1 node tools/mess/hofausgabe.mjs <neuer-name> <Port> stauwehr cpu`. Für die normale Spur stattdessen `stauwehr gang` verwenden. `SCANPRUEFUNG=1 node tools/mess/hofausgabe.mjs <name> --auswerten` meldet verspätete Anfragen unter `/material/` und `/props/`. Die Gegenprobe mit `d573scanalt` schlägt bei 4446,6 und 4450,1 ms an. In `d573wurzel` gibt es keine solche Anfrage.

In dieser separaten Spur sinkt der Median der GPU-Abfrage von 45,00 auf 42,05 ms, die Dauer des Render-Callbacks von 20,8 auf 18,0 ms. Die Zeiten überlappen sich und enthalten Messaufwand. Der Chromium-Compositor zeigt zwischen 4,10 und 4,55 s in beiden Spuren maximal 33,33 ms zwischen zwei Ausgaben. Die längste Ausgabelücke des neuen Laufs endet bei 8,72 s und dauert 100 ms. Hauptthread-Aufgaben belegen davon 99,84 ms. Das ist die verstrichene Zeit innerhalb der Aufgaben, keine reine CPU-Rechenzeit. Bei der Regentenanzeige liegen nur 0,17 ms Layout an.

### Messung ohne Zeitabfragen

Produktionsbuild D572 gegen D573 auf dem M1 unter Chromium mit Metal, 1280 × 720, Sonnenstand 0,26, regionale Lichtfelder an, 7,5 s Vorlauf nach Ladefreigabe. Zehn Sekunden W ab Spielstart (rund 26,4 m) und sechs Sekunden freie Kamera separat. Ergebnisse unter `.cache/bilder/D573/wurzel/`. Der D572-Vergleich stammt vom Anfang dieser Messreihe unter `.cache/bilder/D573/abnahme/`. Die Angaben zeigen vorher → nachher.

| Test | FPS | p95 in ms | Maximum in ms | über 50 ms |
| --- | ---: | ---: | ---: | ---: |
| Gang | 38,78 → 43,62 | 33,3 → 29,7 | 54,6 → 62,5 | 1 → 1 |
| Gang Wiederholung | 41,81 → 42,19 | 29,5 → 32,7 | 50,0 → 79,2 | 0 → 4 |
| Kamera | 40,07 → 47,48 | 33,0 → 25,4 | 52,5 → 53,2 | 1 → 2 |
| Kamera Wiederholung | 41,42 → 49,92 | 30,1 → 22,0 | 50,4 → 24,3 | 1 → 0 |

Zwischen 4,10 und 4,55 s ab erstem Bildbeginn liegt die Spitze bei 45,5 → 30,9 ms und in der Wiederholung bei 42,0 → 31,7 ms. Der Zwischenstand ohne vorbereitete Wurzel lag bei 30,4 und 46,8 ms. An anderen Stellen bleiben deutliche Ausreißer. Im ersten Gang bei 7,54 s, im zweiten beim Losgehen sowie bei 3,36 und 5,03 s. Zwischen 8,35 und 8,85 s liegen die Maxima im neuen Spiel bei 22,2 und 27,9 ms. Keine Freigabe für 60 Hz.

### Bildprüfung

`WEHRFAHRT=1` für `ortsfilm.mjs` und `ortsabnahme.mjs`. Je 75 Bildpaare am Stauwehr, am Südufer, am Nordarm, zwischen den Bacharmen und am Übergang. Gleiche Kamera, Simulationszeit und Auflösung, unveränderte Kantenglättung, Sichtweite und Vegetationsdichte. Der mittlere Kantenkontrast über Dach und Krone liegt bei 9,109 → 9,108. Der größte Helligkeitssprung über die fünf Fahrten liegt bei 0,490 → 0,531 auf einer Skala bis 255. In den Stichproben sind leichte Licht- und Wasserunterschiede sichtbar, keine erkennbaren Lücken in Kronen oder Spiegelungen. Der Vergleich unter `.cache/bilder/D573/wurzel/film/vergleich/` spielt mit 25 Bildern pro Sekunde ab. Die FPS im ersten Abschnitt stammen aus der separaten Kameramessung. Die automatische Prüfung meldet Status 2 wegen des überschrittenen Bildzeitbudgets.

### Direkte Gegenprobe im Gang

Unter `.cache/bilder/D573/gegenprobe/` folgen vier neue, einzeln gestartete Läufe direkt nacheinander in der Reihenfolge D572, D573, D573, D572. Der Rückschritt im ersten Paar wiederholt sich in umgekehrter Reihenfolge nicht. Bei 8,35 bis 8,85 s liegt das neue Maximum bei 39,2 und 27,8 ms. Eine Ausgabelücke von 100 ms zeigt sich nur in der instrumentierten Messung.

| Gang | FPS | p95 in ms | Maximum in ms | über 50 ms | Maximum 4,10 bis 4,55 s in ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| Direkt | 42,29 → 32,67 | 29,5 → 42,2 | 38,6 → 57,1 | 0 → 1 | 32,2 → 42,2 |
| Umgekehrt | 35,19 → 38,44 | 44,7 → 34,5 | 59,1 → 54,0 | 9 → 1 | 57,6 → 35,2 |

Alle vier Gänge je Build aus beiden Messreihen zusammen ergeben 1 582 → 1 571 Bildintervalle, 39,52 → 39,23 FPS, p95 34,2 → 36,5 ms und 10 → 7 Intervalle über 50 ms. Das Maximum steigt von 59,1 auf 79,2 ms. Im Zeitfenster der Einzelwurzel sinkt der Median der vier Maxima von 43,75 auf 33,45 ms. Die Wurzel wird vollständig vorbereitet. Die Streuung der übrigen Bildzeiten erlaubt keine Aussage über einen generellen FPS-Gewinn.

## D574 — Spiegelfenster und Sichtprüfung

Am Stauwehr teilen der erfolgreiche Spiegelpass und das unmittelbar folgende Hauptbild die Weltmatrizen. Die Suche nach Wasserempfängern überspringt trockene Gruppen. Beide Kameras und die Sonne prüfen leere Kronenfelder vor der Materialwahl. Die Abstandswechsel bleiben in der bisherigen Reihenfolge. Fernhalme werden in 16 statt 8 m großen Feldern eingereicht, ohne die Aussaat zu ändern.

Die Spiegeltextur bleibt bei voller Auflösung und wird in jedem sichtbaren Bild aktualisiert. Pro 16 Flussdreiecken begrenzen Ecknormalen und die möglichen Wellenrichtungen den gelesenen UV-Bereich. Weiher behalten ihren eigenen Versatz. Unbekannte Empfänger bekommen auch diagonal die volle Reserve. Gegenproben mit `spiegelwellen=0`, `spiegelgruppe=0` und `fernfenster=0`. Am Start fällt das Fenster von 697 × 211 auf 587 × 189 Pixel. Die Diagnose ohne Spiegelzeichnung verwendet veraltete Bildinhalte und zählt nicht als Spielmessung.

Unter `.cache/bilder/D574/abnahme/` stehen die Produktionsläufe auf dem M1 mit Chromium/Metal bei 1280 × 720, Zeit .26, Ortslicht, 7,5 s Vorlauf. Pro Modus laufen D573, D574, D574 und D573 nacheinander. Gang mit W für 10 s, freie Kamera für 6 s. FPS aus allen Intervallen je Stand, p95 und Maximum in ms. Die Aufnahmen laufen getrennt.

| Erste Reihe | FPS | p95 | Maximum | über 50 ms |
| --- | ---: | ---: | ---: | ---: |
| Gang | 41,37 → 42,61 | 30,2 → 28,3 | 39,3 → 38,6 | 0 → 0 |
| Freie Kamera | 43,82 → 42,33 | 26,8 → 28,6 | 40,1 → 34,9 | 0 → 0 |

Separates Profil mit `SCANPRUEFUNG=1` in `.cache/mess/d574alt/` und `.cache/mess/d574neu/`. Die GPU-Abfrage ergibt im Median 42,72 → 41,58 ms und beim p95 46,81 → 44,75 ms. Der Render-Callback benötigt 16,8 → 16,0 ms im Median, p95 20,1 → 17,2 ms. Diese Zeiten überlappen sich und enthalten Messaufwand. Die maximale Ausgabelücke des Compositors beträgt beidseits 33,33 ms. Keine neuen Asset-Anfragen während dieser Gänge.

### Gegenprobe nach dem Test für unbekannte Empfänger

Der Test in `spiegelschatten.test.ts` hat eine unzulässige diagonale Einschränkung für unbekannte Materialien aufgedeckt. Die engere Grenze gilt jetzt nur für bekannte Profile. Unter `.cache/bilder/D574/gegenprobe/` liegen die acht neu gemessenen Läufe des korrigierten Builds und der Referenz. Die Auswertung in `ortsabnahme.mjs` bildet je Modus auch die gemeinsame Verteilung der beiden Läufe ohne Intervall am Neustart.

| Korrigierter Build gegen D573 | FPS vorher → nachher | p95 | Maximum | über 50 ms |
| --- | ---: | ---: | ---: | ---: |
| Gang, direkt | 46,71 → 46,91 | 24,6 → 26,2 | 32,4 → 41,3 | 0 → 0 |
| Gang, umgekehrt | 47,29 → 49,04 | 23,8 → 22,7 | 33,8 → 27,6 | 0 → 0 |
| Gang, zusammen | 47,00 → 47,98 | 24,2 → 25,1 | 33,8 → 41,3 | 0 → 0 |
| Freie Kamera, direkt | 51,14 → 51,12 | 21,5 → 21,7 | 25,0 → 26,4 | 0 → 0 |
| Freie Kamera, umgekehrt | 50,75 → 52,57 | 21,3 → 20,2 | 23,1 → 22,6 | 0 → 0 |
| Freie Kamera, zusammen | 50,94 → 51,84 | 21,4 → 21,1 | 25,0 → 26,4 | 0 → 0 |

Im Gang sinken die mittleren Zeichenaufrufe von 1 520 auf 1 390 und die Dreiecke von 3 631 255 auf 3 538 403. Bei 4,10 bis 4,55 s liegen die Maxima bei 25,5 → 23,0 und 23,4 → 24,5 ms. Die höchste Spitze tritt bei 9,04 s auf. Die Wiederholung bleibt unter 28 ms. Es verfehlen 931 von 961 Intervallen im Gang und 623 von 623 in der freien Kamera das 60-Hz-Budget inklusive Rundungsband. Die Streuung zwischen den Messreihen ist größer als der mittlere Gewinn.

Für den getrennten Videolauf mit der Spielfigur gilt `node tools/mess/echtzeitfahrt.mjs <neuer-name> '' wehrgang 1280x720 <port>`. W ohne Sprint, 10 s, ohne HUD. Die Aufzeichnung kostet Zeit. Das Video bildet die Standzeiten der aufgezeichneten Bilder ab. Die fünf Uferfahrten mit `WEHRFAHRT=1` verwenden dagegen feste Kameraposen und Simulationszeiten bei 25 Bildern/s. Die eingeblendete Bildrate am Wehr bezieht sich nur auf den ersten separaten Lauf mit freier Kamera.

### Bildprüfung und Seggen

Unter `.cache/bilder/D574/gegenprobe/gang/` liegen `Wehrgang.mp4`, `Wehrgang-Handy.mp4` und das Bildpaar `Wehrgang.jpg` bei 4,4 s. Die Aufnahme enthält 307 bzw. 320 CDP-Bilder im Schnitt. Die fünf Fahrten in `film/vergleich/Stauwehr-Vergleich-Handy.mp4` haben 375 Bildpaare bei identischer Kameraspur, Projektion und Simulationszeit. Der Vorlauf ab Ladeanzeige ist gleich, die Ladezeit selbst variiert. Der mittlere Kantenkontrast im Kronenfenster steigt von 9,108 auf 9,129. Am Südufer bleibt der Mittelwert des 99. Helligkeitsperzentils bei 114,25 → 114,27. Der größte Sprung der mittleren Helligkeit über alle fünf Fahrten liegt bei 0,531 → 0,462 Graustufen. Die mittlere strukturelle Ähnlichkeit je Fahrt liegt zwischen 0,955 und 0,993 (FFmpeg SSIM auf den JPEG-Paaren). In den Stichproben sind keine abgeschnittenen Spiegelungen zu erkennen. Kleine Unterschiede und lokales Flimmern werden durch diese Messung nicht ausgeschlossen. Die Abnahme endet wegen des Bildzeitbudgets mit Status 2.

Im anschließenden Gesamttest lieferte die reine Grabenprobe auch Bachpflanzen aus dem Höhenfeld. `moorgrabenLagen` liefert wieder ausschließlich Gräben, `uferseggenLagen` fügt die Bäche in denselben Zellpuffer ein. Nach dieser Trennung blieben im Œntal mit freiem Wegfilter alle 6 133 Bachhorste und alle 7 102 Horste einschließlich der Gräben jeweils in Reihenfolge und Daten identisch (SHA-256 über die serialisierten Zellen). Die Zeitmessungen und Filme stammen von vor dieser Funktionstrennung.

### Zeitspur des abschließenden Builds

`PROGRAMME=1 GANG=1` in `.cache/bilder/D574/zeitspur/` umfasst zusätzliche Messhaken bis hinunter zum einzelnen Zeichenaufruf. Für den Spiegelpass wurden auf dem Hauptthread 7,0 ms im Median und 12,5 ms bei p95 gemessen, für den Abschnitt vom Beginn des Hauptbilds bis zum Ende 8,8 und 15,5 ms. Die Werte enthalten Wartezeiten und sind keine isolierten GPU-Zeiten. Für das komplette Rendern ab Beginn des Spielschritts 17,5 und 30,3 ms. Keine neue Programmverknüpfung. Bei 8,80 bis 9,30 s maximal 23,7 ms im Renderdurchlauf.

Mit diesen Messhaken 42,02 FPS und ein Intervall über 50 ms. Seine 63,1 ms beginnen bei 7,605 s mit dem Ende der Spiegelung. Davon entfallen 8,1 ms auf das restliche Bild, 34,1 ms auf die Zeit bis zum nächsten Spielschritt und 20,9 ms auf den folgenden Schritt bis einschließlich Spiegelung. Die Ursache der Pause ist offen. Der längste einzelne Zeichenaufruf von 20,8 ms folgt erst bei 7,819 s. Die instrumentierte Spur geht nicht in die beiden regulären FPS-Läufe ein.

`make check` erreicht nach den regulären Tests die zusätzliche M1-Hoffahrt. Dort überschreiten im ersten Lauf drei Intervalle das 50-ms-Limit (67,2 / 50,4 / 51,0 ms), erlaubt sind zwei. Im zweiten Lauf liegt das Maximum bei 34,2 ms. Bericht unter `.cache/mess/hoftest-1797427753742/ergebnis.json`. Das Gate bleibt unverändert.

## D575 — Sichtbare Figuren und Uferpflanzen

Am Stauwehr gilt für die animierten Bewohner die Hülle aus D481. Nach jeder Pose steht die aktuelle Geometriegrenze für Kamera, Sonnenlicht und Wasserspiegel bereit. Alle drei entscheiden unabhängig. Animation, Kleidung und Fußsetzung laufen auch außerhalb der Kamera weiter. Die 39 statischen Farne werden erst nach dem Versetzen an den Bach in Ortskoordinaten zusammengefasst. Die 7 221 Positionen weichen im Test um weniger als 0,01 mm von den transformierten Originalen ab. Die Reihenfolge der 6 060 Dreiecke sowie Normalen, Farben und Himmelsanteile sind erhalten.

Je Blattfeld liegen Transformation, Hüllnormale, Farbe und Atlasauswahl jetzt in einem einzigen festen Instanzpuffer mit 64 Byte je Karte. Die Farbliste und der eingeschobene Schattenlauf behalten separate Sichtnachweise. Das engere Spiegelfenster gilt nur für die Reflexion. Bei unbekannter Kamera bleibt die Prüfung im Zeichenaufruf erhalten. Die Testfolge aus 24 Blicken prüft die Instanzwerte und alle 72 Auswahlen pro Feld. Gegenproben mit `wehrfiguren=0`, `farnfeld=0` und `laubpuffer=0`. Die Einstellung für die Blattpuffer umfasst auch die Wiederverwendung des Sichttests.

Zwei Versuche mit einer gemeinsamen Zeichenliste für die Kronen sind verworfen. Trotz nur 565 Aufrufen im Mittel kostete der erste 33,8 und 38,6 ms bei p95, mit 102,7 ms Spitze. Der zweite benötigte bei kleineren Gruppen und wechselnden Instanzdaten 36,7 ms bei p95 und bis zu 118,8 ms. Der zusätzliche Aufwand der beiden Verfahren überwiegt hier die Einsparung an Zeichenaufrufen.

### Gegenprobe in Bewegung

Produktionsbuild D574 gegen D575 auf Apple M1, Chromium über ANGLE Metal, 1280 × 720, unveränderte Lichtfelder, Schatten, Auflösung und Vegetationsdichte. Wie bei D574 je zwei Läufe mit `tools/mess/ortsleistung.mjs`, erst alt und neu, dann neu und alt. Dazwischen gab es weitere Versuche und getrennte Aufnahmen. Alle Intervalle beider Läufe zählen, ohne die Zeit zwischen den Läufen. Speicherort `.cache/bilder/D575/abnahme/`. Die Spielkamera folgt der Figur zehn Sekunden mit W und legt dabei 26,3 bis 26,4 m zurück. Die freie Kamera nutzt die sechs Sekunden lange seitliche Fahrt.

| Stauwehr | FPS vorher → nachher | p95 in ms | Maximum in ms | über 50 ms |
| --- | ---: | ---: | ---: | ---: |
| Gehen | 41,05 → 44,29 | 35,1 → 28,6 | 57,3 → 43,7 | 3 → 0 |
| Gehen, umgekehrt | 43,04 → 44,60 | 29,3 → 27,3 | 53,2 → 36,5 | 1 → 0 |
| Gehen, zusammen | 42,04 → 44,45 | 31,9 → 27,9 | 57,3 → 43,7 | 4 → 0 |
| Freie Kamera | 41,85 → 47,35 | 31,7 → 25,5 | 36,9 → 30,0 | 0 → 0 |
| Freie Kamera, umgekehrt | 42,07 → 46,32 | 34,6 → 27,9 | 62,1 → 42,9 | 2 → 0 |
| Freie Kamera, zusammen | 41,96 → 46,84 | 32,2 → 26,4 | 62,1 → 42,9 | 2 → 0 |

Beim Gehen sinkt p99 von 41,8 auf 33,5 ms. Die Spitze der neuen Fassung liegt nach 3,03 s. Im zweiten Lauf ist das längste Intervall bei 9,02 s. Der Mittelwert der Aufrufe je Bild sinkt von 1 390 auf 913, die eingereichten Dreiecke von 3 539 848 auf 3 268 415. Bei freier Kamera sinken die Aufrufe von 1 178 auf 717. Diese Einsparung überträgt sich nur teilweise auf die Bildzeit. Im neuen Stand verfehlen 871 von 889 Intervallen beim Gehen und 547 von 561 beim Kameraschwenk das Budget einschließlich 0,1 ms Rundungsband. Der Rechner lieferte in der älteren Reihe D574 beim Gehen 47,98 FPS mit p95 von 25,1 ms. Beide neuen Stände liegen darunter. Die heutigen Messwerte belegen den Vorteil nur innerhalb der neuen Reihe.

### Automatische Kontrolle

`GANG=1 node tools/mess/hofausgabe.mjs <neuer-name> <port> stauwehr paesse` verbindet die Gehstrecke mit dem GPU-Profil. Der Zähler für Zeichenaufrufe und Dreiecke gehört zum jeweils gemessenen Durchgang. Unter Metal wird je Bild nur ein Durchgang abgefragt. Mediane aus verschiedenen Bildern lassen sich daher nicht als Zeit eines einzelnen Bildes addieren. Die Profilierung läuft außerhalb der FPS-Abnahme.

Für den Spielvergleich zuerst je Fassung `node tools/mess/echtzeitfahrt.mjs <name> '' wehrgang 1280x720 <port>` ausführen. `node tools/mess/ortsfilm.mjs gang <Abnahmeordner> .cache/mess/<alt> .cache/mess/<neu>` prüft die Adressen, Gänge, Wiederholungen und GPU, fasst die Intervalle zusammen und beschriftet die zehn Sekunden ab Tastendruck. Die Bildstandzeiten enthalten den Aufnahmeaufwand. Für identische Kameraspuren zusätzlich die fünf Uferfahrten nach D574 mit `WEHRFAHRT=1` verwenden.

Die beiden Aufnahmen in `.cache/mess/d575alt/` und `.cache/mess/d575neu/` enthalten 310 und 303 aufgezeichnete Einzelbilder im Schnitt. Der gestapelte Film in `.cache/bilder/D575/abnahme/spielvergleich/Stauwehr-Gehen.mp4` hat 300 Ausgabebilder bei 30 Hz. Dazu kommt der Ufervergleich in `.cache/bilder/D575/abnahme/film/vergleich/Stauwehr-Vergleich-Handy.mp4` mit 375 Bildpaaren bei 25 Hz. Nur dort bezieht sich die FPS-Angabe am Wehr auf die erste freie Kamerafahrt. Beide MP4s wurden vollständig dekodiert.

Der erste Ufervergleich prüft die Kameramatrix, Projektion und Spieluhr. Die mittlere strukturelle Ähnlichkeit der JPEG-Paare je Fahrt liegt zwischen 0,936 und 0,979. Am Südufer fällt eine andere Wellenphase auf. `RegionsSzene` addiert für Wasser und Baumwind separate Zeitdifferenzen ab dem Laden. Die Spieluhr allein garantiert deshalb in den bisherigen Vergleichen keine identische Materialphase. Die zusätzliche Option `MATERIALZEIT=1` setzt im Bildtest Wasser- und Windzeiten und die Kamera bereits vor dem Spiegelpass. Sie prüft die beiden Materialzeiten nach jedem Bild. Für die FPS-Messung und das Spiel gilt weiterhin der normale zeitliche Verlauf.

Der Kantenkontrast im Kronenfenster bleibt bei 9,114 → 9,108. Am Südufer liegt das mittlere 99. Helligkeitsperzentil bei 114,28 → 114,27. Die größte Änderung der mittleren Helligkeit zwischen aufeinanderfolgenden Bildern über die fünf Fahrten beträgt 0,442 → 0,533 Graustufen. In den Stichproben waren keine Lücken in Kronen, Spiegelbild oder Schatten zu erkennen. Kleine lokale Unterschiede bleiben möglich. Die Abnahme mit `WEHRFAHRT=1` endet wegen der Bildzeiten mit Status 2. Die Kontrolle in Milbinger verwendet für vorher die Messungen der vorigen Gegenprobe D574, für nachher neue Läufe. Der dortige Gehtest enthält eine Ausreißerspitze von 114,8 ms. Die Wehrzahlen enthalten ausschließlich die neuen Wehrläufe.

Für die Gegenprobe `MATERIALZEIT=1 WEHRFAHRT=1 node tools/mess/ortsfilm.mjs vorher .cache/bilder/D575/synchron 4617 sued` und entsprechend `nachher` mit Port 4622. Alle 75 Zeit- und Kamerapaare stimmen überein. Die mittlere strukturelle Ähnlichkeit steigt am Südufer von 0,936 auf 0,969. In `.cache/bilder/D575/synchron/Suedufer.mp4` liegen die gleichen Wellen vor der Kiesbank. Der Vergleich belegt keine Pixelgleichheit.

### GPU-Profil während des Gehens

In `.cache/mess/d575passalt/` und `.cache/mess/d575passneu/` liegen 473 bzw. 489 Bildstichproben ohne verworfene GPU-Abfragen. Die folgende Tabelle enthält jeweils den alten und neuen Stand.

| Durchgang | Aufrufe im Median | Dreiecke im Median | GPU-Zeit im Median in ms | GPU-Zeit p95 in ms |
| --- | ---: | ---: | ---: | ---: |
| Hauptbild | 577 → 417 | 1 525 297 → 1 434 255 | 18,76 → 18,33 | 20,33 → 22,59 |
| Sonne | 345 → 183 | 820 688 → 728 595 | 6,43 → 7,13 | 8,48 → 11,20 |
| Spiegel | 460 → 302 | 1 143 470 → 1 052 139 | 17,25 → 17,03 | 18,49 → 20,68 |
| Nachbearbeitung | 8 → 8 | 8 → 8 | 14,91 → 14,71 | 15,86 → 17,65 |

Die GPU-Zeitfenster können unter ANGLE/Metal auch Arbeit benachbarter Durchgänge enthalten. Schon die Summe der Mediane liegt weit über der Dauer eines vollständigen Spielbildes. Eine isolierte Einsparung in Millisekunden je Durchgang ist daraus nicht ableitbar. Trotz gesunkener Aufrufzahlen stiegen alle vier p95-Werte dieser instrumentierten Messung. Die längste Ausgabelücke im Chromium-Compositor beträgt jeweils 33,33 ms. In beiden Läufen werden während des Gehens keine Materialien oder Prop-Modelle nachgeladen.

## D576 — Verdeckung am Stauwehr

Für den Zielort Stauwehr werden die Höhenintervalle der 2-m-Zellen aus den Dreiecken der geladenen Nahkacheln ermittelt. Die feineren Ufer- und Wegdreiecke gehen vollständig ein. Erst die Freigabe mit dem gezeichneten Kachelsatz aktiviert das Profil. Unvollständige Raster und ein aktiver Bodenausschnitt sperren die Verdeckung. An den gebrochenen Rasterursprüngen des Œntals müssen die auf Float32 gerundeten Koordinaten berücksichtigt werden. Der erste Probelauf verwarf dadurch alle 14 untersuchten Kacheln. Er gehört nicht zur Abnahme.

Die Prüfung bildet Querschnitte durch die Strahlen vom Auge zur gesamten Zielbox. Liegt ein kompletter Querschnitt über der Höhenobergrenze und ein späterer auf derselben Kachel unter der Untergrenze, schneidet jede dieser Sichtlinien das Gelände. Die Querschnitte haben 2 cm horizontale und 5 cm vertikale Reserve. Beide müssen hinter der jeweiligen Nahfläche liegen. Ein positives Ergebnis aus der Hauptkamera gilt nie für den Spiegel oder die Sonnenkarte. Bei fehlendem Nachweis bleibt die bisherige Sichtprüfung erhalten.

Die Prüfung gilt für Blattfelder, die Waldnetze und deren Randabschnitte, starre Bauwerke, Weidenholz und ferne Strauchgruppen. Gebäude und dichte Pflanzen können selbst Löcher haben. Ihre Hüllboxen werden deshalb nicht als blickdichte Wände verwendet. Die Sonnenkarte prüft die engeren Objektgrenzen separat. Die Spielgeometrie und die Instanzreihenfolge bleiben erhalten. Mit `hangsicht=0` entfällt das Verfahren. Mit `wehrindex=0` lässt sich unabhängig davon das Teilen der gemeinsamen Bodeneckpunkte abschalten.

`tests/wehrbett.test.ts` löst die Indizes einer realen Kachel über fünf Detailstufen auf und prüft jedes Attribut. Insgesamt 4 261 gespeicherte Eckpunkte für 18 852 Dreiecksecken, alle Attribute exakt gleich. Zusätzlich prüft der Test die Sicht über eine Kuppe, ein nicht geladenes Feld, einen Bodenausschnitt, ein teilweise sichtbares Objekt und unterschiedliche Nahflächen. Die Tests laufen auch mit `--welt`.

### Bildzeiten

Apple M1 mit ANGLE Metal unter Chromium, Produktionsbuild D575 gegen D576 bei 1280 × 720. Je Stand zwei Gehtests über 26,3 bis 26,4 m und zwei seitliche Kamerafahrten mit `tools/mess/ortsleistung.mjs`, jeweils alt, neu, neu und alt. Zwischen den ersten beiden Gehtests liefen Entwicklungsproben. Die gemeinsamen Werte stammen aus den Intervallen beider Läufe ohne Zeit zwischen den Läufen. Speicherort `.cache/bilder/D576/abnahme/`.

| Stauwehr | FPS vorher → nachher | p95 in ms | Maximum in ms | über 50 ms |
| --- | ---: | ---: | ---: | ---: |
| Gehen | 43,76 → 46,34 | 29,5 → 26,4 | 47,9 → 38,2 | 0 → 0 |
| Gehen, umgekehrt | 46,45 → 47,19 | 25,7 → 25,4 | 38,0 → 37,8 | 0 → 0 |
| Gehen, zusammen | 45,10 → 46,77 | 28,2 → 25,9 | 47,9 → 38,2 | 0 → 0 |
| Seitlich | 49,92 → 51,30 | 24,0 → 22,3 | 33,8 → 25,7 | 0 → 0 |
| Seitlich, umgekehrt | 49,21 → 50,23 | 24,3 → 23,5 | 65,7 → 32,4 | 1 → 0 |
| Seitlich, zusammen | 49,56 → 50,76 | 24,0 → 23,0 | 65,7 → 32,4 | 1 → 0 |

Beim Gehen fällt p99 von 32,3 auf 29,6 ms. Die beiden größten Einzelwerte des neuen Stands liegen bei 9,09 und 9,05 s im jeweiligen Lauf. Die Anzahl eingereichter Dreiecke ändert sich an dieser Stelle nur wenig. Im Mittel gehen die Zeichenaufrufe von 913 auf 893 und die Dreiecke von 3 267 251 auf 3 232 995 zurück. Die Messung umfasst beide Änderungen zusammen. Die Beiträge von Bodenindex und Verdeckung sind daraus nicht einzeln bestimmbar.

Die 60-Hz-Grenze bleibt deutlich verfehlt. Beim Gehen überschreiten 877 von 903 Intervallen vorher und 907 von 936 nachher die Grenze von 16,67 ms einschließlich 0,10 ms Messtoleranz. Die kleinere Spitze der seitlichen Fahrt lässt sich wegen des einzelnen langen Bilds im alten Wiederholungslauf nicht als dauerhafter Gewinn werten.

### Sichtkontrolle

`tests/wehrbett.test.ts` setzt von zwei gemessenen Blickpunkten am Wehr aus je 128 Richtungen auf 36, 62 und 86 m an. Die 768 kleinen Boxen liegen 40 cm über dem Gelände. 36 gelten als verdeckt. Für jede der acht Ecken muss ein unabhängiger Strahltest mit Three vor der Ecke ein Dreieck im tatsächlichen Bodennetz treffen. Alle 288 Prüfungen bestehen im Zielort und mit `--welt`.

Die Spielaufnahme unter `.cache/bilder/D576/abnahme/spielvergleich/Stauwehr-Gehen.mp4` zeigt die zehn Sekunden ab Tastendruck. Die Quellen aus `.cache/mess/d576alt/` und `.cache/mess/d576neu/` liefern 304 und 300 Bilder im Schnitt. Die Beschriftung nennt die getrennt gemessenen Werte beider Läufe pro Stand. Die Filmdatei selbst hat 30 Bilder pro Sekunde.

Für die fünf Fahrten im Ordner `.cache/bilder/D576/abnahme/film/` wurden beide Stände mit `WEHRFAHRT=1 MATERIALZEIT=1` aufgenommen. Der Vergleich `vergleich/Stauwehr-Vergleich-Handy.mp4` zeigt je drei Sekunden bei 25 Bildern pro Sekunde. Die eingeblendete Bildrate am Wehr bezieht sich nur auf den ersten seitlichen Messlauf.

Alle 375 Kamera-, Wind- und Wasserzeitpaare stimmen überein. Beide Handyfilme wurden vollständig dekodiert. Die mittlere strukturelle Ähnlichkeit der JPEG-Paare liegt am Wehr bei 0,9545, am Südufer bei 0,9517, am Nordarm bei 0,9773, auf der Insel bei 0,9713 und am Übergang bei 0,9861. In den Stichproben einschließlich der Bildpaare mit der größten Abweichung am Wehr und am Südufer sind keine neu fehlenden Bäume, Spiegelungen oder Schatten erkennbar. Kleine Abweichungen im feinen Laub bleiben. Das ist keine Garantie für alle Blickwinkel.

Der mittlere Kantenkontrast des oberen Wehrbilds liegt bei 9,1071 vorher und 9,1071 nachher. Am Südufer beträgt der mittlere p99-Grauwert im Prüfbereich 114,29 → 114,35. Der größte Sprung der mittleren Helligkeit aller fünf Fahrten steigt von 0,40 auf 0,47 Graustufen. `WEHRFAHRT=1 node tools/mess/ortsabnahme.mjs .cache/bilder/D576/abnahme` beendet die Prüfung mit Status 2 wegen des überschrittenen Bildzeitbudgets. Am Kontrollort Milbinger stammen die Vergleichswerte aus D575. Hier wurde nur D576 neu gemessen.

### Getrennte Sichtproben

`GANG=1 SICHTPROBE=1 node tools/mess/ortsleistung.mjs <neuer-Ordner> <Port> stauwehr` protokolliert für vier Spielbilder die Zeichenaufrufe und Dreiecke mit und ohne bestandene GPU-Samples in `sicht.json`. Der Modus erzeugt keine FPS-Werte. Die Proben liegen bei etwa 0,25, 3, 5,85 und 8,7 Sekunden. Leere Aufrufe können auch durch die Clip-Ebene, rückwärtige Dreiecke, Alpha oder den Tiefentest entstehen. Sie sind kein Verdeckungsnachweis für das nächste Bild.

Mittel aus vier Proben in `.cache/bilder/D576/sicht-alt/` und `.cache/bilder/D576/sicht-neu/`. Die Blickpunkte weichen um bis zu rund 5 cm in der Horizontalen voneinander ab. Die Zählung umfasst nur Dreiecksaufrufe der Spielszene samt Sonnenkarte.

| Durchgang | Aufrufe vorher → nachher | davon leer | Dreiecke in leeren Aufrufen |
| --- | ---: | ---: | ---: |
| Hauptbild | 415,25 → 406,00 | 108,25 → 99,75 | 151 957 → 138 640 |
| Spiegel | 295,00 → 284,25 | 115,25 → 105,25 | 224 700 → 203 775 |
| Sonnenkarte | 180,00 → 180,25 | 20,50 → 21,00 | 14 184 → 15 494 |

Im Spiegel entfallen in D576 im Mittel 52 200 Dreiecke in vollständig leeren Aufrufen auf Blattkarten und 23 254 auf den nahen Grasteppich. Bei den fernen Sträuchern sinkt dieser Wert von 20 688 auf 11 956. Die Proben zeigen keine Einsparung in der Sonnenkarte. Die Anzahl der Dreiecke beschreibt keine GPU-Dauer.

### Nachprüfung am Fundort

In `.cache/bilder/D576/zeitspur/stauwehr.json` mit `GANG=1 PROGRAMME=1` dauert der Schritt für die Fundstellen bei 9,007 s einmalig 4,3 ms. Das größte Bildintervall zwischen 8,92 und 9,17 s beträgt in diesem Diagnoselauf 23,1 ms. Die beiden rund 38 ms langen Intervalle der ersten Reihe lassen sich daraus nicht vollständig erklären.

Unabhängig vom Lesen prüft die Szene nach je 25 m den Umkreis von 260 m um die Figur. Auf dem Wehrgang bleibt die Auswahl unverändert. Die zweite Fassung von D576 vergleicht Länge, Reihenfolge und Objektidentität mit der letzten angeforderten Auswahl. Nur bei einer Änderung schickt sie die neue Liste an React. Die laufende Prüfung des Leseabstands, das Signal für ungelesene Stellen und das Laden neuer Fundstellen bleiben aktiv. Die zusätzliche Änderung betrifft alle Regionen und verändert keine Geometrie.

Für die Schlussmessung in `.cache/bilder/D576/fundstellen/` wurde auch D575 wieder zweimal ausgeführt. Die Reihe oberhalb bleibt separat dokumentiert.

| Gehen am Wehr, D575 → D576 mit Fundstellenvergleich | FPS | p95 in ms | Maximum in ms | über 50 ms |
| --- | ---: | ---: | ---: | ---: |
| Erster Lauf | 51,96 → 52,32 | 21,0 → 21,3 | 25,3 → 29,3 | 0 → 0 |
| Umgekehrter Lauf | 48,09 → 52,23 | 25,9 → 21,5 | 36,1 → 26,3 | 0 → 0 |
| Zusammen | 50,02 → 52,27 | 24,1 → 21,4 | 36,1 → 29,3 | 0 → 0 |

p99 sinkt von 27,7 auf 23,1 ms. 1 002 von 1 047 neuen Intervallen sind länger als 16,67 ms plus 0,10 ms. Im Bereich 8,92 bis 9,17 s liegen die Maxima vorher bei 21,3 und 32,6 ms, nachher bei 28,2 und 26,3 ms. In der ersten Paarung steigen p95 und Maximum. Die alten Läufe schwanken um 3,87 FPS. Der Vorteil im Mittel der beiden Paarungen lässt sich nicht verlässlich einer einzelnen Maßnahme zuordnen. Das Ziel von stabilen 60 FPS bleibt offen.

Die Messung mit zusätzlichen Zeitmarken in `fundstellen/zeitspur/` zeigt trotz unveränderter Auswahl 15,7 ms im Fundstellen-Schritt bei 9,025 s und zwei Intervalle über 50 ms bei 8,00 und 8,07 s (61,0 und 63,9 ms). Die großen Intervalle um 8 s betreffen mehrere Phasen einschließlich Pausen zwischen den Bildern. Diese Diagnose ist getrennt von den vier Bildratenläufen zu lesen.

Zur Abgrenzung protokolliert `PROGRAMME=1` beim Gehen auch die Position der Spielfigur zu Bildbeginn und den Zeitpunkt von IndexedDB-Schreibaufträgen ohne Inhalte. Die zusätzliche Spur in `.cache/bilder/D576/fundspur/` zeigt bei 9,036 s und 9,054 s Schreibaufträge. Die Figur befindet sich zu Beginn des nächsten Bilds bei 8,97 m Abstand zum Fragment und 22,25 m vom Startpunkt. Bei einem neuen Spielstand schreibt das Spiel den aktuellen Stand und die erste Rast. Die 25-m-Grenze wird erst bei 9,701 s überschritten. Somit ist die erneute Auswahl der Fundstellen keine Erklärung für die Spitze beim Lesen. In dieser letzten Diagnose beträgt das längste Intervall nur 23,3 ms. Eine ursächliche Zuordnung zu Validierung, Speichern oder Einblendung ist offen. Der Speicherablauf blieb unverändert.

Der endgültige Spielvergleich in `.cache/bilder/D576/fundstellen/spielvergleich/Stauwehr-Gehen.mp4` verwendet dieselbe D575-Aufnahme und die Schlussaufnahme `.cache/mess/d576schluss/` mit 314 aufgezeichneten Bildern im Schnitt. Beschriftung aus den beiden letzten Paarungen, vollständig dekodiert. Die fünf synchronisierten Uferfahrten oben zeigen den Umbau am Renderer vor der zusätzlichen Listenprüfung.

## D577 — Wasserspiegelung und erster Fund

### Was sich ändert

Am Stauwehr liegen große Teile der nahen Bachoberfläche oberhalb des Höhenbands der planaren Spiegelung. Eine Farbprobe mit einem grell markierten Spiegelziel zeigte auf dem Gehweg den größten sichtbaren Beitrag am hinteren Bogen. Der markierte Lauf gehört weder zum FPS-Vergleich noch zur Bildprüfung.

Das Spiegelziel behält die volle Pixelauflösung, das Material und den bisherigen Takt. `SpiegelEmpfaenger` schneidet breite Gruppen über 6 m am Wehr an den einzelnen Dreiecken. Dadurch muss der Zwischenraum räumlich getrennter Wasserstücke nicht als zusätzliche Wasserfläche in die Berechnung eingehen. Bei der Verdeckung entscheidet das Gelände aus D576 aus Sicht der Hauptkamera, ob das Wasser selbst hinter einem Hang liegt. Der Spiegel prüft die darin sichtbaren Objekte weiterhin aus seiner eigenen Blickrichtung. Das Verfahren prüft am Hang nur Stücke, die das bisherige Fenster oder die diagonalen Grenzen erweitern würden. Ohne geladenes Gelände oder bei einem Loch bleibt die Fläche erhalten.

Für das bekannte Fließwassermaterial gibt `bandmaterial.ts` die maximale horizontale Neigung mit Reserve an. Die Grenze 0,40 umfasst die kurzen Bewegungen auf dem Kies und die längeren Wellen. Pro möglichem Felsnachlauf kommen 0,34 hinzu. Die bewegte Normale ist von der Ausgangsnormalen höchstens um die Sehnenlänge bis zum Lot und die zusätzliche Störung geteilt durch den kleinsten Lotanteil entfernt. Die Komponente in Kamerarichtung kann diesen Abstand nicht übersteigen. Die bisherigen Sicherheitsränder für TAA und bilineare Filterung bleiben bestehen. Unbekannte Materialien erhalten keinen engeren Wellenwert. `spiegelufer=0` schaltet für einen Gegenversuch die zusätzlichen Begrenzungen ab.

Beim Laden eines neuen Spielstands durchläuft der leere Stand einmalig die Verpackung mit Zeitstempel und die Schema-Prüfung. Das schreibt nichts. Der tatsächliche Fund wird weiterhin unmittelbar validiert und gespeichert. Ein gültiger vorhandener Stand durchläuft bereits die Prüfung beim Laden. Gelände und Bauwerke verwenden bei gleichen Eingaben dieselben React-Komponenten. Der Fundtext, die gelesenen Stellen und die Stationen der Bewohner können unabhängig davon wechseln.

Im isolierten CPU-Test über je 20 frische Node-Prozesse betrug die erste synchrone Speicherphase bis zur asynchronen Übergabe im Median 1,042 → 0,080 ms, p95 1,302 → 0,176 ms. Die Vorbereitung kostete im Median 0,948 ms beim Laden. Die Werte enthalten weder IndexedDB noch die React-Anzeige oder die GPU.

### Reproduktion

Produktionsbuild D576 gegen D577 auf dem Apple M1, Chromium über ANGLE Metal bei 1280 × 720, Zieladresse `?ziel=stauwehr&zeit=.26&ortlicht=1`. Für die erste Reihe in `.cache/bilder/D577/abnahme/` laufen Gehtests und Querfahrten in der Reihenfolge alt, neu, neu, alt. Aufzeichnung und Diagnosen erfolgen separat. Der Gang verwendet W für zehn Sekunden. Die Messung endet nach Zeit, daher kann der zurückgelegte Weg bei langen Unterbrechungen kürzer ausfallen.

- `GANG=1 node tools/mess/ortsleistung.mjs <neuer-Ordner> <Port> stauwehr` für die Bildrate. Ohne `GANG` für die seitliche Kamera.
- `GANG=1 SICHTPROBE=1` für vier GPU-Stichproben samt Spiegelfenster. Keine Bildratenmessung.
- `GANG=1 PROGRAMME=1` für den isolierten Test des ersten Funds. Die erweiterte Prüfung erfasst die Dauer des synchronen Auftrags und die Abschlussmeldung der Transaktion. Nach dem Messende öffnet sie die Datenbank erneut und prüft das Fragment in beiden Fassungen. Die Zeit bis zur asynchronen Rückmeldung ist keine blockierte Bildzeit.
- `WEHRFAHRT=1 MATERIALZEIT=1` für die beiden Aufnahmephasen mit `ortsfilm.mjs` und fünf Uferfahrten nach D576.

### Erste Messreihe

| Stauwehr, D576 → D577 | FPS | p95 in ms | Maximum in ms | über 50 ms |
| --- | ---: | ---: | ---: | ---: |
| Gehen | 51,23 → 52,27 | 22,1 → 22,5 | 28,1 → 230,9 | 0 → 3 |
| Gehen, umgekehrt | 52,12 → 53,91 | 21,7 → 23,3 | 24,1 → 35,2 | 0 → 0 |
| Gehen, zusammen | 51,67 → 53,09 | 21,9 → 22,8 | 28,1 → 230,9 | 0 → 3 |
| Seitlich | 55,59 → 59,00 | 19,4 → 18,6 | 32,5 → 19,8 | 0 → 0 |
| Seitlich, umgekehrt | 53,24 → 54,67 | 21,0 → 21,7 | 23,2 → 29,2 | 0 → 0 |
| Seitlich, zusammen | 54,42 → 56,83 | 20,3 → 20,4 | 32,5 → 29,2 | 0 → 0 |

Im ersten D577-Gang enden drei aufeinanderfolgende lange Intervalle nach 9,085 s (61,5 ms), 9,316 s (230,9 ms) und 9,413 s (97,3 ms). Die Figur kommt 25,50 m weit, in der Wiederholung 26,34 m. Die Wiederholung zeigt noch ein 35,2-ms-Intervall bei 9,054 s. Der erste Gang bleibt in der Wertung. Allein aus den Bildzeiten lässt sich der Anteil des Speicherns an den Ausreißern nicht bestimmen.

In den getrennten Diagnosen `spur-alt/` und `spur-neu/` liegt die größte Bildzeit zwischen 8,92 und 9,17 s bei 36,0 und 19,6 ms. Der Renderthread benötigt für die Spiegelung im Median 5,1 → 5,2 ms, p95 6,6 → 6,1 ms. Die Zwischenfassung `spur-b/` mit Hangprüfung auch für innenliegende Stücke lag bei 6,5 und 7,4 ms. Die Zeitfenster können Wartezeiten enthalten und sind keine isolierten GPU-Zeiten.

### Bildprüfung und Aufwand

Über vier GPU-Stichproben sinkt die mittlere Fläche des Spiegelfensters von 132 792 auf 37 155 Pixel, die Anzahl der Zeichenaufrufe der Spiegelung von 284 auf 209 und die Zahl der dafür eingereichten Dreiecke von 1 035 755 auf 748 885. Im Hauptbild sind es im Mittel 406,5 → 406,25 Aufrufe, für Schatten 180,0 → 180,25. Auch im kleineren Fenster bleiben im Mittel 94,25 Aufrufe ohne wirksame Pixel. Der Flächengewinn ist daher kein Maß für die eingesparte GPU-Zeit.

Je Kamerafahrt 75 Bildpaare bei gleicher Kamerabahn. Bewegtes Wasser und Vegetation können in der Phase abweichen. SSIM über die jeweilige Sequenz und größter Sprung der mittleren Helligkeit zwischen aufeinanderfolgenden Bildern auf der Skala 0 bis 255:

| Kamera | SSIM | Sprung D576 | Sprung D577 |
| --- | ---: | ---: | ---: |
| Stauwehr | 0,948 | 0,381 | 0,524 |
| Südufer | 0,950 | 0,414 | 0,328 |
| Nordarm | 0,961 | 0,228 | 0,230 |
| Zwischen den Bacharmen | 0,983 | 0,175 | 0,165 |
| Am Übergang | 0,980 | 0,115 | 0,119 |

Am Wehr beträgt der mittlere Kontrast 9,103 → 9,106, am Südufer das mittlere 99. Helligkeitsperzentil 114,43 → 114,29. Bei der Sichtprüfung der Fahrten sind keine abgeschnittenen Spiegelungen oder neuen hellen Streifen erkennbar. Die Stichproben belegen keine Pixelgleichheit. Der Film in `.cache/bilder/D577/abnahme/film/vergleich/Stauwehr-Vergleich-Handy.mp4` zeigt alle fünf Fahrten in 375 Bildern bei 25 Bildern/s. Die FPS-Einblendung der ersten Kamera bezieht sich auf das erste seitliche Messpaar.

### Speichern beim Gehen

In den gesonderten Diagnosen `spur-alt2/` und `spur-wiederholung/` meldet IndexedDB den ersten Auftrag nach 9,0303 bzw. 9,0311 s. Der synchrone Aufruf braucht 0,3 → 0,1 ms. Vom ersten Auftrag bis zur Abschlussmeldung der zweiten Transaktion vergehen 18,7 → 4,5 ms. Die Schreibvorgänge für aktuellen Stand und Rast enden in beiden Läufen erfolgreich. Die erneute Leseprobe findet das Wehrfragment jeweils genau einmal in beiden Ständen. Während des Gangs wird kein neues Shaderprogramm verknüpft (`linkProgram`).

Im Fenster von 8,92 bis 9,17 s beträgt das längste Intervall in diesen beiden Läufen 22,9 → 19,6 ms. Der große Ausreißer trat nur in einem Lauf ohne diese Protokollierung auf. Um ihn einem Verursacher zuordnen zu können, müssen im selben betroffenen Lauf der Hauptthread, die Wartezeit auf die GPU und die Bildausgabe erfasst werden.

### Gegenprobe und Gesamtergebnis

Zweite Reihe in `.cache/bilder/D577/gegenlauf/` in der Reihenfolge neu, alt, alt, neu. Für die gemeinsame Auswertung zählen alle Intervalle innerhalb jedes Laufs, ohne Pause zwischen zwei Messungen.

| Gehen, D576 → D577 | FPS | p95 in ms | Maximum in ms | über 50 ms |
| --- | ---: | ---: | ---: | ---: |
| Drittes Paar | 52,52 → 55,88 | 21,7 → 20,3 | 33,8 → 23,9 | 0 → 0 |
| Viertes Paar | 51,24 → 54,82 | 21,6 → 21,1 | 32,5 → 24,9 | 0 → 0 |
| Gegenprobe | 51,88 → 55,35 | 21,7 → 20,5 | 33,8 → 24,9 | 0 → 0 |
| **Alle vier Paare** | 51,78 → 54,22 | 21,8 → 21,8 | 33,8 → 230,9 | 0 → 3 |

Mit 0,1 ms Rundungstoleranz liegen 1969 von 2074 → 1811 von 2171 Intervallen über dem Budget für 60 Hz. Die Ortsabnahme bleibt mit Status 2 offen. Die Grafik `.cache/bilder/D577/Bildzeiten.png` fasst je 100 ms die Intervalle der vier Läufe zusammen und markiert die einzelnen Ausreißer über 50 ms.

Die beiden echten Spielszenen stammen aus separaten Aufnahmen mit zehn Sekunden Vorwärtsbewegung. Die Oberfläche war nur für die Aufnahme ausgeblendet. Der H.264-Film mit 300 Bildern bei 30 Bildern/s zeigt die Szene. Er reproduziert die Bildzeitspitzen der gesonderten Messläufe nicht. Die Einblendungen verwenden alle vier Messläufe pro Stand.

`node tools/mess/ortsfilm.mjs gang .cache/bilder/D577/abnahme .cache/mess/d577alt .cache/mess/d577neu .cache/bilder/D577/gegenlauf` erzeugt `.cache/bilder/D577/abnahme/spielvergleich-gesamt/Stauwehr-Gehen.mp4` und die zugehörige `bildzeiten.json`. Bei einer Wiederholung neue Zielordner verwenden.

## D578 — Bildausgabe und Speicherzeiten am Wehr

Der übliche Messgang mit `?ziel=stauwehr&zeit=.26&ortlicht=1` schaltet über `ORTSPARAMETER` den Tageslauf und die Minutensicherung ab. Der Auftrag nach rund neun Sekunden entsteht beim Lesen des Fragments. Die Zeit allein belegt keine Ursache für den Ausreißer aus D577.

### Diagnosen auf derselben Uhr

- `node tools/mess/hofausgabe.mjs <neuer-name> <Port> stauwehr gang` zeichnet Spielcallbacks, Timerabfragen, Aufgaben des Hauptthreads, Layout, Speicherbereinigung, Übergabe an IndexedDB und die Ausgabe des Chromium-Compositors auf. Bei einer frischen Messung sind die Zeitfenster in `.cache/mess/<neuer-name>/wehrspur.json` relativ zum Start des Gangs. Frühere Spuren ohne Schreibmarken bleiben auswertbar.
- Mit `MINUTENTAKT=1` wird im isolierten Browser derselbe 60-s-Timer wie im Spiel aktiviert. Der Gang beginnt nach rund 55 s. Die Tageszeit bleibt zum Vergleich stehen. Die normale Messadresse allein aktiviert den Timer weiterhin nicht. Nach dem Gang muss das Fragment im aktuellen Stand genau einmal und in der zuvor gesicherten ersten Rast noch gar nicht vorkommen.
- Mit `SPEICHERPROFIL=1` werden kurzlebige Objekte mit erfasst. V8-Stichproben in `belegung.heapprofile` schätzen Allokationen, nicht die Größe des dauerhaft belegten Arbeitsspeichers. Die Bildratenabnahme läuft ohne diese Instrumentierung.
- `node tests/wehrspur.test.mjs` prüft verschachtelte Zeitfenster, getrennte Threads und unvollständige Schreibaufträge. Die Zeit bis zur Abschlussmeldung einer Transaktion ist asynchron. Die GPU-Timer können unter ANGLE/Metal mehrere Bilder überlappen. Ihre Werte dürfen weder zu den CPU-Zeiten addiert noch mit einer Wartezeit des Hauptthreads gleichgesetzt werden. Die Ausgabezeitpunkte sind Meldungen des Headless-Compositors, keine Messung des physischen Bildschirms.

### Ausreißer im Ausgangsstand D577

Vier Durchgänge mit eigener Zeitspur, davon `d578alt2` mit wechselnden Einzelpass-Abfragen. Die längsten Abstände zwischen den Anfängen der Spielcallbacks betrugen 39,6 / 23,9 / 25,0 / 62,2 ms. Die längste Ausgabelücke des Compositors betrug in jedem Lauf rund 33,33 ms. Bei `d578alt1` lagen in 39,6 ms rund 14,7 ms Rendercallback, 1,08 ms Layout und 0,2 ms synchrone Schreibaufrufe. Die Swap-Aufrufe auf dem GPU-Thread überlappten 24,1 ms dieses Fensters.

Bei `d578alt4` begann der längste Abschnitt nach 6,327 s. Der Rendercallback dauerte 49,3 ms bei rund 26,2 ms Thread-Zeit. Direkt danach folgten 11,28 ms MinorGC bei rund 2,45 ms Thread-Zeit. Der GPU-Timer meldete 31,43 ms. Der erste Schreibauftrag kam erst nach 9,084 s. Der Befund erklärt einen Hänger vor dem Fund. Der 230,9-ms-Hänger aus D577 ließ sich in diesen vier Spuren nicht reproduzieren.

### Änderungen

Bei IndexedDB teilen sich aktueller Stand, Prüfung des Rastschlüssels und gegebenenfalls Schreiben der Rast eine Transaktion. `getKey` erspart das Einlesen des kompletten letzten Raststands. Die Prüfung aller Daten vor dem Schreiben und die Rückfallregel bleiben erhalten. Es gibt keine verzögerte Sicherung. Die Berechnung der Revieranteile hängt an ihren Eingangsdaten. Das Lesen des Fragments kann weiterhin Bewohner versetzen. Eine unveränderte Auswahl naher Kreaturen löst keine neue React-Liste aus. Die nächste Kreatur wird weiterhin neu bestimmt.

Im fertigen Höhenfeld mit Wehrbett haben Boden und Ufer je einen Puffer für 1 024 Einträge mit exakten Koordinaten und Höhen in Float64. Der Speicherbedarf beider Datenpuffer zusammen beträgt 48 KiB. Bei einer Kollision wird neu gerechnet. `uferpuffer=0` schaltet die Puffer zum Vergleich ab. Die Spiegelprojektion überspringt bei reinen Verschiebungen die Transformation der acht Boxecken und schneidet Wassergruppen nur an den relevanten Ebenen. Auflösung, Filter, Dichte, Takt, Schatten und Sichtweiten sind unverändert.

In `d578heap` und `d578heapc` fallen geschätzt 386,43 MB bei 568 Spielbildern bzw. 293,13 MB bei 527 Spielbildern an. Pro erfasstem Bild sind es ungefähr 680 → 556 kB. In den mit `begrenze` bezeichneten Aufrufpfaden steigen die Stichproben von 107 auf 145 kB je Bild. Das ist keine isolierte Verbesserung der Spiegelung. Die Zwischenfassung `d578heapneu` lag bei insgesamt 569 kB je Bild.

### Gehen mit normaler Messadresse

Erneute eigene Messungen auf dem Apple M1 in Chromium mit ANGLE Metal bei 1280 × 720, je zehn Sekunden W und gleichem Ladevorlauf. Für die Gegenprobe wurde die Reihenfolge umgekehrt. Die zurückgelegten Wege betragen 26,31 / 26,26 m in D577 und 26,17 / 26,13 m in D578. Werte der beiden Gänge je Stand gemeinsam über alle Intervalle ausgewertet, ohne die Pause zwischen den Gängen.

| D577 → D578 | FPS | p95 in ms | p99 in ms | Maximum in ms | über 25 ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| Gehen | 54,46 → 56,49 | 20,7 → 19,7 | 23,4 → 21,2 | 39,4 → 23,7 | 5 → 0 |

- Erstes Paar 55,78 → 56,64 FPS, Maximum 22,6 → 23,7 ms.
- Zweites Paar 53,15 → 56,35 FPS, Maximum 39,4 → 22,2 ms.
- Im Fundfenster von 8,92 bis 9,17 s betrugen die Maxima 20,0 / 35,4 → 18,7 / 19,2 ms.
- Auch nach Abzug der Rundungstoleranz von 0,1 ms liegen 963 von 1 090 → 882 von 1 131 Intervallen über dem 60-Hz-Budget. Beide Stände blieben in diesen vier Läufen unter 50 ms.

Die gemeinsame Grafik liegt in `.cache/bilder/D578/Bildzeiten.png`. Der Vergleich in `.cache/bilder/D578/abnahme/spielvergleich/Stauwehr-Gehen.mp4` zeigt den Gang aus separaten Aufnahmen mit zehn Sekunden Vorwärtsbewegung, ausgeblendeter Oberfläche und 30 Ausgabebildern pro Sekunde. Die eingeblendeten Werte stammen aus den vier Messläufen. Die unterschiedliche Gehstrecke und die Phasen von Wasser und Wind erlauben keinen pixelgenauen Vergleich.

### Minutentakt und Fund in einem Gang

Alle drei Läufe liegen in `.cache/mess/`. `d578takt1` ist eine Zwischenfassung mit aktivierter Zeitprobe und den Änderungen an der Oberfläche, aber noch separaten Transaktionen und ohne Höhenpuffer. `d578takt2` ist die erste gemeinsame Transaktion, `d578takt3` der Produktionsbuild des Schlussvergleichs. In den Fenstern von 80 ms vor dem ersten Aufruf bis 80 ms nach der Abschlussmeldung:

| Messung | erster synchroner Aufruf | längster Spielabstand beim Minutentakt | längste Ausgabelücke dabei | längster Spielabstand beim Fund |
| --- | ---: | ---: | ---: | ---: |
| d578takt1 | 1,4 ms | 29,3 ms | 33,33 ms | 18,8 ms |
| d578takt2 | 0,6 ms | 22,2 ms | 33,33 ms | 20,2 ms |
| d578takt3 | 1,9 ms | 18,7 ms | 16,67 ms | 19,4 ms |

In der ersten Zeitprobe überlappten 11,72 ms inkrementeller Speicherbereinigung den 29,3-ms-Abstand. Die späteren Proben zeigen in ihrem jeweils längsten Intervall am Minutentakt keine solche Überlappung. Daraus lässt sich keine kausale Einsparung durch die Transaktion allein ableiten. Die erste Messung erfolgte noch vor der Erfassung inkrementeller GC-Schritte im Bericht. Die Angabe stammt aus der nachträglichen Auswertung der Rohspur.

In der letzten Probe startet der Timer nach 60 005,8 ms. Der erste Auftrag wird nach weiteren 3,8 ms an IndexedDB übergeben. Beide Schreibaufrufe der ersten Transaktion werden erfolgreich abgeschlossen. Beim Fund nach 9,069 s ab Gangbeginn erfolgt nur noch ein Schreibaufruf. Die Rückleseprobe bestätigt den Fund ausschließlich im aktuellen Stand. Über den gesamten Messgang meldet Chromium 44 von 557 Ausgabeintervallen über 25 ms, das längste mit 33,33 ms. Die GPU-Timerfenster liegen im Median bei 27,80 ms und bei p95 bei 29,94 ms ohne verworfene Abfrage. Die Ausgabe hält im Fenster um das Autosave den 60-Hz-Takt, beim Fund liegt die größte Lücke bei 33,33 ms. Das ist jeweils ein Diagnoselauf.

Die beiden Spielaufnahmen enthalten 343 und 327 Einzelbilder im Schnitt. Der gemeinsame H.264-Film wurde vollständig dekodiert. In Stichproben sind weder abgeschnittene Spiegelungen noch neue Lücken zwischen Wasser und Boden erkennbar. Die 30-Hz-Aufnahme ersetzt die Ausgabespur nicht.

### Tauchzeug und Rückmeldung am Ort (D650, D651)

Nach dem Build jeweils einzeln mit `node tools/mess/spielabnahme.mjs --dist dist --metal --fall tauchgang` starten. Den Fallnamen je Lauf ersetzen.

- `tauchgang` lädt am Absetzbecken mit Anzug. Die Messung liest den 3D-Anker, hält die Renntaste, wartet auf den Verbrauch und kontrolliert Aufstieg, gesicherte Luft und Wiederaufnahme.
- `tauchrast` prüft am Schuppen mit 97 Litern den Abbruch der zweiten Schreibung und anschließend die bestätigte Rast mit 300 Litern in beiden Fassungen.
- `spindweg` geht vom Schuppen zur Tafel und zurück. Nur der Ausgangsstand wird vorbereitet. Der Fall prüft die Freigabe und Entnahme.
- `wirt-fokus` prüft bei vorher gelesenem Fund Annahme, Abgabe, Bestätigung und Tastaturfokus auch nach Ablauf der Meldung.

Die Beckenprobe belegt keine Verbindung zum Kirchturm. Eine durchgängige Tauchstrecke braucht durchgängig belegte Tiefe.

### Platzanlage, zweiter Tab und Rückmeldung im Moor (D653 bis D656)

Mit `node tools/mess/spielabnahme.mjs --dist dist --metal --fall leerstart` auf dem gebauten Spiel prüfen. Jeden Fall einzeln ausführen. Die Profile sind isoliert.

- `leerstart` prüft Abbrechen, das Scheitern des zweiten Einfügens, eine veraltete Platzauswahl im zweiten Tab sowie Figurwahl, Wiederaufnahme und beide zuvor belegten Raststände. `menue-seiten` prüft weiterhin drei belegte Plätze ohne Lösch- oder Neustartknopf.
- `zweittab` lädt denselben Platz zweimal. Der zweite Tab holt beim Wirt eine Belohnung ab. Das ältere Dokument versucht beim Verbergen zu speichern. Beide gespeicherten Fassungen müssen unverändert bleiben. Nach dem Neuladen gilt der abgeholte Auftrag.
- `hinterauer-bericht` beginnt nach der Heilung, gibt den Bericht ab und kehrt nach neuem Laden zur Torfhütte zurück. `hinterauer` und `torfkern` prüfen die früheren Aufgaben derselben Figur.
- `spindweg` verlangt am Ende zusätzlich die Nähe zum tatsächlichen Ort und prüft nach der Rückkehr Entnahme, Neustart und Rast.

### Reisebeleg und Nahwasser (D657 bis D660)

`node tools/mess/spielabnahme.mjs --dist dist --metal --fall zweitreise` prüft die fremde Positionssicherung während einer noch offenen Bestätigung. `doppelsperre` sperrt zusätzlich zum Lesen der Reisekennung die Verlaufsänderung. Rückkehr, Zurück und Neuladen müssen am gespeicherten Ort bleiben.

Für `wehrfurt` und `teichlot` jeweils einen eigenen Lauf starten. Ein unabhängiger Dreieckstest liest im Spiel den lokalen Pegel aus der dargestellten Geometrie. In der Furt bleibt die Figur auf der Sohle. Im Teich schwimmt sie nach der Wiederaufnahme und kann abtauchen. Der Luftstand muss nach erneutem Laden erhalten bleiben. `wehrwasser=0` schaltet für eine Diagnose auf das alte Tiefenfeld zurück. Die veröffentlichten Kacheln beschreiben den mittleren Spiegel ohne animierte Wellen.

### Gelege und Moorweg (D661 bis D665)

`node --import tsx tools/mess/moorweg-probe.ts` liefert die fünf Abschnitte mit Sollpunkten, Wassertiefen, Steigungen und möglichen Begegnungen. `node --import tsx tools/mess/moorweg-lauf.mjs` geht sie mit der Spielwegsteuerung auf der CPU ab. Start am Endpunkt des Torfwegs. Bei den Tieren zählt der Ausgangsort. Die Probe bildet keine laufenden Begegnungen nach.

Im gebauten Spiel jeweils `node tools/mess/spielabnahme.mjs --dist dist --metal --fall brutmutter` mit der gewünschten Fallkennung starten. `brutmutter` und `moorproben` prüfen das Gelege vor dem Einsatz, nach der Heilung und nach dem Laden. `hinterauer-bericht` liest den Weg ins Œntal nach der Abgabe. `leerstart` und `platzwechsel` prüfen die Bestätigung bei gleichzeitigen Pad-Tasten.

### Beide Wege am Wehr und Rückkehr (D666 bis D670)

Mit `node tools/mess/spielabnahme.mjs --dist dist --metal --fall wehrsieg` den regulären Kampf mit vorbereitetem Team, die Fassung der letzten Rast, die unverbrauchten Kulturen und das Laden prüfen. Ergänzende Fälle sind `kulturweg` für die drei Quellen, `werkbericht` für die direkte Reinigung, `spaetheilung` für die spätere Heilung und `bote-heimkehr` für den Rückweg nach der Heilung im Moor. Die echten Fänge und der ganze Fußweg sind in diesen Browserfällen nicht enthalten.

Für die technische Uferprobe Bernau-Felden liest `node --import tsx tools/spiegelland-terrain.ts --kacheln <Ordner>` die neun GeoTIFFs. Mit `--export` entsteht das Raster. Höhendaten aus [DGM1 der Bayerischen Vermessungsverwaltung](https://geodaten.bayern.de/opengeodata/OpenDataDetail.html?pn=dgm1), © Bayerische Vermessungsverwaltung, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), Ausschnitt und Umrechnung auf das Spielraster. Die Abweichung zur amtlichen Stichprobe bezieht sich auf den jeweiligen Rohwert. Das gröbere Spielraster ist gesondert zu prüfen.

### Kapitelübergang und Wiederaufnahme (D671 bis D678)

`node tools/mess/spielabnahme.mjs --dist dist --metal --fall heilrast --fall siegrast` prüft die abgebrochene erste Rast mit Neustart und Wiederholung. Die vorbereiteten Fassungen enthalten jeweils die Handlung am Wehr. Die Spieleingaben am Wehr prüfen weiterhin `wehrsieg`, `reinigung` und `spaetheilung`.

Die Fälle `mooraufbruch`, `moorgrenze` und `moorheimkehr` testen Abgabe, Regionswechsel, Wegtexte und Rückkehr in Teilstücken. `stadelwandel` prüft das Gespräch und die bestätigte Rast im geheilten Moor. `kartenfokus` prüft die dritte Probe per Tastatur und simuliertem Standard-Pad. Für die Fangwege mit bewegten Tieren und Wasserbändern eignen sich `node --import tsx --test tests/wehrfang.test.ts tests/wehrfang-anschluss.test.mjs`.

`node --import tsx tools/spiegelland-weg.ts --terrain <DGM1-Export> --befund <Rasterprüfung> --osm <OSM-Auszug>` prüft die Weglinie. Kartendaten © OpenStreetMap-Mitwirkende, [ODbL 1.0](https://www.openstreetmap.org/copyright). Das DGM1 bildet den Boden ab. Der Befund zum fehlenden Brückendeck sperrt den Export mit Rückgabewert 2.

### Wasser, Heimkehr und Kampfsteuerung (D679 bis D686)

`node tools/mess/spielabnahme.mjs --dist dist --metal --fall wehrfurt --fall moorfurt --fall moorlot` prüft die Wassertiefe in beiden Regionen. Die beiden Furten müssen begehbar bleiben. Im tieferen Graben werden Schwimmlage, Tauchgang und Wiederaufnahme geprüft. `altadresse` öffnet mit einem Œntaler Stand einen alten Link ins Moor. `werkbericht` prüft die Heimkehr nach der Heilung. Für `wehrtasten` und `wehrpad` erfolgt die Wahl der acht Aktionen im Kampf per Tastatur bzw. simuliertem Standard-Pad. Die Startstände sind vorbereitet.

`node --import tsx --test tests/moorbegegnung.test.mjs` prüft die Begegnungssteuerung getrennt vom durchgehenden Gang. Für die Achbrücke mit Python, laspy, lazrs und NumPy lokal `python3 tools/spiegelland-bruecke-laser.py 752_5302.laz --bbox 752714 5302545 752747 5302577 > laser.json` ausführen. Dann `node --import tsx tools/spiegelland-bruecke.ts --laser laser.json --dom 32752_5302_20_DOM.tif --dgm 752_5302.tif --osm <OSM-Auszug> --pruefsummen <SHA256-Liste>`. Daten der Bayerischen Vermessungsverwaltung ([Laserdaten](https://www.geodaten.bayern.de/opengeodata/OpenDataDetail.html?pn=laserdaten), [DOM20](https://www.geodaten.bayern.de/opengeodata/OpenDataDetail.html?pn=dom20), DGM1) und © OpenStreetMap-Mitwirkende, [ODbL 1.0](https://www.openstreetmap.org/copyright). Die Messprobe erlaubt noch keine Freigabe als begehbare Brücke.

### Erststart, Kampf und Heimweg (D687 bis D695)

`node tools/mess/spielabnahme.mjs --dist dist --metal --fall startpad --fall weltabriss --fall wehrwechsel --fall stadelwandel --fall moorheimkehr` prüft die erste Figur, einen abgebrochenen Download, den Beutelzug nach Teamwechsel und beide Etappen der Heimkehr. Die Browserprofile beginnen jeweils mit einem eigenen Stand.

`--fall wildabstand` läuft vom zweiten Molch bis zur Torfhütte. `--fall dienstkarte` geht von Hinterauer zur Hochrunst und zurück. Beide brauchen mehrere Minuten. Die Regelprobe `node --import tsx --test tests/fahlmoos-ressourcen.test.ts` setzt direkt an den jeweiligen Stationen an und prüft die Folgen auf demselben Spielstand.

### Rastabbruch, Eiprobe und Wechsel des Pads (D697 bis D702)

`node tools/mess/spielabnahme.mjs --dist dist --metal --fall stadelabbruch --fall molchschutz --fall nordmolch --fall wirtwechsel` prüft vier eigene Startstände. Am Stadel bricht die zweite Schreibung ab. Nach einem weiteren Autosave und Laden wird die Rast erneut versucht. Am Nordhang beginnt der Fall bei einem der verbliebenen Tiere und prüft dessen Identität, die Ladung sowie die unveränderte Rastfassung. Die Steuerung beim Wirt simuliert zwei Standardpads.

`node --import tsx --test tests/moorfang.test.ts` prüft die Gehrunde ab Gelege mit den Tierpositionen und den Geländedaten. Die CPU-Probe verbucht die Fänge an den Halten. `node tests/wehrpause.test.mjs` zählt Aufrufe ohne echte GPU.

### Über den Nordhang und mit dem Wehrteam zum Gelege (D703 bis D707)

Mit `node tools/mess/spielabnahme.mjs --dist dist --metal --fall eiaufbruch --fall eimischweg --fall eirast --fall eisuche --fall eiersatz --fall eiheimweg --fall eiabgabe` die sieben Kartenansichten aus isolierten Hüllen lesen. Je ein Bildpaar pro Halt unter `.cache/bilder/D703/`. Die Reiseprobe in `tests/talwandel-reise-einbau.test.ts` spielt die Übergänge mit Speicherbestätigung und prüft beide Ausgänge am Wehr.

`--fall moorkader` beginnt direkt am Gelege mit der erholten Mannschaft vom Wehr. Elf reguläre Züge einschließlich dreier Wechsel, Bestätigung und erneutes Öffnen. `--fall moorweiter` beginnt mit dieser Mannschaft schon bei Hinterauer und schließt die beiden Molche, Rückwege und den Bericht ein. `--fall moorkapitel` beginnt stattdessen ohne Mannschaft und enthält die fünf örtlichen Fänge. Für den Teil bis zum Gelege gibt es `--fall moorgelege`. Nur ein vollständig beendeter Lauf belegt die jeweilige Strecke. Die einzelnen Fälle haben getrennte Profile.

`MESS_WEHRDIALOG=1 node tools/mess/spielabnahme.mjs --dist dist --metal --fall regentenwahl` protokolliert das Öffnen, die Pause und die Rückkehr zum Spiel unter `.cache/mess/wehrdialog-*/`. Bildaufrufe und Eingabeverzögerungen im Browser sind kein Messwert für die physische Displayausgabe.

## D720 — Ungedeckelte Bildzeiten auf fünf Strecken

22.12.2026. Ziel der Runde: Median ≥ 100 B/s, p95 ≤ 10 ms, kein Bild über 50 ms, in Bewegung, auf dem M1 (8 GB) bei 1440 × 900.
[`strecken.mjs`](../tools/mess/strecken.mjs) geht fünf feste Wege im regulären Spiel (Weltstandard, kein Ortsprofil) mit Tastatur und Maus,
ohne Bildsynchronisation. Das Spiel rechnet auf dem Mac mit doppelter Pixeldichte, also 2880 × 1800; das ist die Vorgabe des Werkzeugs.

```sh
/Users/Flo/brachland-sicherung/m1-sperre.sh npx vite build
npx vite preview --port 4181 --strictPort --host 127.0.0.1   # eigener Port je Arbeitsbaum, danach beenden
/Users/Flo/brachland-sicherung/m1-sperre.sh node tools/mess/strecken.mjs --port 4181 --strecke wehr
```

Vergleich im selben Bau: `--variante "alt=&schalter=0" --variante "neu=" --laeufe 2` (läuft abwechselnd). `--profil --stand` trennt die Durchgänge,
`--profil --gruppen 14` schaltet Netzgruppen einzeln ab, `--durchsicht` sucht Löcher im Gelände. Die letzte Spalte nennt die CPU-Last des ganzen Rechners.

**Ausgangswerte vor jeder Änderung**, zwei Läufe je Strecke (erster | zweiter), Dichte 2:

| Strecke | Median B/s | p95 ms | Bilder > 50 ms | Aufrufe | Mio. Dreiecke | CPU belegt |
|---|---:|---:|---:|---:|---:|---:|
| Wehr | 24,4 \| 26,8 | 65,8 \| 52,3 | 79 \| 60 | 760 | 3,1 | – \| 52 % |
| Hof | 22,2 \| 26,3 | 82,8 \| 52,0 | 104 \| 42 | 827 | 4,2 | 94 \| 56 % |
| Talweg | 24,6 \| 30,3 | 60,2 \| 51,7 | 82 \| 46 | 747 | 2,3 | 97 \| 50 % |
| Felsmulde | 25,2 \| 25,9 | 63,0 \| 55,3 | 75 \| 79 | 1182 | 5,8 | 54 \| 69 % |
| Fahlmoos | 27,0 \| 28,9 | 54,1 \| 53,9 | 62 \| 100 | 501 | 3,3 | 78 \| 71 % |

Das Ziel wird überall um rund das Vierfache verfehlt. Andere Arbeiten liefen auf demselben Rechner mit; der erste Lauf ist dadurch der schlechtere.
Bei einfacher Dichte (1440 × 900 Bildpunkte, ein Lauf) lagen Wehr und Talweg bei 41, Felsmulde bei 52 und Fahlmoos bei 66 B/s.

**Kosten je Durchgang im Stand** (ms, nach jedem Durchgang auf die GPU gewartet; die GPU-Zeit der Schatten steckt im Hauptbild):

| Durchgang | Hof | Wehr | Felsmulde |
|---|---:|---:|---:|
| Hauptbild | 39,4 | 35,9 | 40,8 |
| Verdeckung | 3,3 | 5,1 | 4,8 |
| Komposition | 2,9 | 3,1 | 3,1 |
| Lichter und Weichzeichnen | 2,4 | 2,7 | 2,6 |
| Volumennebel | 0,7 | 0,8 | 2,0 |
| Spiegel | – | – | 4,1 |
| CPU Hauptbild \| Schatten | 6,0 \| 1,5 | 4,7 \| 1,9 | – |

**Hauptbild nach Gruppen** (jeweils eine Gruppe abgeschaltet): Ohne den Boden sinkt es am Hof von 45 auf 25 ms, am Wehr von 41 auf 23 ms, bei nur
58.000 und 77.000 Dreiecken. Alle anderen Gruppen liegen einzeln bei höchstens 5 ms. Mit einem Bildausschnitt von einem Pixel, also fast ohne Flächenarbeit,
bleiben 22 und 16 ms.

**Hänger:** Auf jedem Gang außer dem Talweg übersetzte der Browser drei bis sechs Shader zum ersten Mal. Jedes dieser Bilder dauerte 0,2–0,5 s.

## D721–D724 — Erste Eingriffe am Renderer

Stand 22.12.2026. Die D-Nummern stehen zusammen, weil sie in einem Bau liegen; D723 (Nadelstiche im Gelände) ist noch offen.

**D722, Boden ohne `discard`.** `discard` schaltet auf der Apple-GPU die frühe Verdeckungsprüfung ab. Seitdem trägt es nur noch der Bodenblock am
gebackenen Zielboden. Hauptbild im Stand, Dichte 2, ein Lauf bei Fremdlast, daher nur als Größenordnung:

| Hauptbild (ms) | Hof | Wehr |
|---|---:|---:|
| neu | 39,9 | 36,1 |
| überall mit `discard` (`bodenloch=alle`) | 42,1 | 35,2 |
| neu, ohne Bodenrelief (`bodenpom=0`) | 37,3 | 34,3 |
| neu, ohne Felsrelief (`felspom=0`) | 39,3 | 35,4 |

Der Umbau bringt im Stand keinen belastbaren Gewinn, und das Relief erklärt höchstens 2–3 der 18–20 ms des Bodens.
Regionen mit Wiesenbereich oder Trittweg lasen bisher in jedem Pixel alle Farbscans, auch unsichtbare. Jetzt nur noch dort, wo eine Zusatzschicht sie
ohne Gewicht braucht. Hof, Hauptbild im Stand, Reihenfolge neu/alt/alt/neu: 37,1 und 37,8 ms statt 40,0 und 39,2 ms (`scanlagen=0`), also 1,5–2,9 ms weniger.
Alle Scans aus (`detail=0`) spart 4,4–4,9 ms, Regions- und Umgebungslicht aus 1,3–1,6 ms. Bei der Texturfilterung (`messaniso=1`) ist kein Unterschied zu trennen.

**D721, zeitliche Hochskalierung.** Wehr mit `skala=0.6`, ein Lauf: 29 → 45 B/s, p95 52 → 25 ms. Gras und Rinde wirkten im Standbild weicher; Nachschärfung und
Mip-Versatz für `textureGrad` kamen danach dazu. Damit zwei Läufe im Wechsel mit der Basis, Dichte 2, CPU 63–80 % belegt:

| Strecke | Median B/s Basis | `skala=0.6` | p95 ms Basis | `skala=0.6` | Bilder > 50 ms Basis | `skala=0.6` |
|---|---:|---:|---:|---:|---:|---:|
| Wehr | 29,8 / 28,7 | 37,3 / 36,4 | 52,1 / 51,9 | 38,0 / 32,1 | 55 / 75 | 15 / 5 |
| Hof | 24,3 / 26,0 | 30,2 / 28,2 | 54,7 / 52,7 | 69,1 / 54,6 | 84 / 71 | 68 / 67 |

Flimmertest am Wehr (`strecken.mjs --flimmer`, mittlere Abweichung bei 0, 0,1 und 0,4° Schwenk): Basis 1,18 / 6,73 / 7,24, hochskaliert 0,61 / 1,10 / 1,31.
Das Bild ist ruhiger, das Gras aber sichtbar weicher. Deshalb bleibt die Vorgabe aus.

**D724, Programmvorlauf.** Beim Laden gehen Bäume der Mittelstufe, Farn, Totholz und ein Dreieck mit dem Material der Kreaturen einmal durchs Bild. Danach
folgt jedes Netz, das schon in der Szene steht, aber außerhalb des Blickfelds liegt. Im CPU-Profil übersetzt das Wehr unterwegs nichts mehr, der Hof noch ein
Programm (217 ms). Die Ladezeit ist nicht gemessen.

### Rechnung bis 10 ms (22.12.2026, berichtigt)

Eine frühere Fassung teilte das Hauptbild in Eckpunkte und Fläche auf, indem zwischen den Durchgängen auf die GPU gewartet wurde. Dieses Warten ist nicht zuverlässig:
Es verschiebt Kosten von einem Durchgang in den nächsten. Die Aufteilung und der Satz „auch nicht mit kleinerer Ausgabe“ sind zurückgezogen. Es gilt die echte
Bildzeit im Stand ohne Zwischenwarten (`--profil --rang --sonde`, Mittel über 32 Bilder, zwei Ablesungen, Dichte 2, je Ort ein Lauf):

| ms je Bild | Hof | Wehr | Felsmulde |
|---|---:|---:|---:|
| wie im Spiel | 34,5 / 33,3 | 31,7 / 32,5 | 60,0 / 53,2 |
| ohne Boden | 18,0 / 18,0 | 20,8 / 21,0 | 55,4 / 54,9 |
| Boden bricht sofort ab | 20,2 / 20,8 | 21,8 / 21,6 | – |
| ohne Bäume und Laub | 31,1 / 30,2 | 28,2 / 27,6 | 40,3 / 39,1 |
| ohne Übriges (Bauwerke, Büsche, Kleinteile) | 35,6 / 33,3 | 32,2 / 32,8 | 40,2 / 38,9 |
| ohne Gras und Kraut | 34,4 / 33,7 | 31,9 / 32,0 | 51,2 / 48,8 |
| ohne Figuren | 33,8 / 33,8 | 29,5 / 29,6 | 51,4 / 50,9 |
| ohne Häuser | 33,6 / 34,0 | 31,7 / 32,8 | 53,3 / 53,6 |
| ohne Schattenpass | 33,2 / 31,9 | 30,4 / 31,5 | 55,1 / 49,4 |
| ein Bildpunkt statt voller Fläche | 14,6 / 15,4 | 12,8 / 12,7 | 26,6 / 28,1 |

- Der Boden kostet fast nur Fläche: rund 16 ms am Hof, 11 ms am Wehr. An der Felsmulde führen Laub und Übriges mit je rund 14 ms.
- Die Anteile lassen sich nicht addieren. Ablesungen mit sehr wenig Arbeit („ohne Netze“, „nur Boden“) sind unbrauchbar und fehlen hier.
- **10 ms sind mit diesem Bild auf dem M1 nicht belegt erreichbar:** Schon bei einem Bildpunkt braucht ein Bild 13 bis 28 ms. (Nachtrag D730: Diese Ablesung enthält
  Wartezeit. Am Stück meldet der Zeitmesser des Hauptbilds bei einem Bildpunkt 5 bis 7 ms.) Für 60 B/s (16,7 ms) reicht am Hof
  und am Wehr weniger Fläche allein rechnerisch knapp, an der Felsmulde muss auch die Arbeit ohne Fläche sinken.

## D725 — Kachelwechsel ohne Stillstand

Stand 22.12.2026. Das CPU-Profil von Wehr und Hof zeigte je Strecke ein bis zwei Bilder mit rund 300 ms. Fast alles davon steckte in einem einzigen
`bufferData`-Aufruf für einen zusammengefassten Kachelpuffer. Jetzt belegt dieser Aufruf nur Speicher, der Inhalt folgt mit höchstens 2 MB je Bild. Die alten
Kacheln bleiben sichtbar, bis alles übertragen ist; der Wechsel kommt dadurch einige Bilder später.

Dichte 2, Reihenfolge alt/neu/neu/alt, CPU 48–61 % belegt:

| Strecke | Median B/s alt | neu | p95 ms alt | neu | Spitze ms alt | neu | Bilder > 50 ms alt | neu |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Wehr | 30,5 / 30,3 | 30,0 / 30,4 | 43,6 / 52,3 | 52,1 / 50,6 | 300 / 218 | 104 / 70 | 29 / 44 | 39 / 34 |
| Hof | kein Ergebnis | 28,5 / 29,2 | – | 52,9 / 52,0 | – | 70 / 74 | – | 55 / 41 |

Am Hof brach der alte Weg in beiden Läufen am Wegpunkt bei (1395, 408) ab, weil die Figur dort zu wenig vorankam. In einem dritten Lauf kam er durch: Spitze alt
352,5 ms, neu 72,0 ms. Der Abbruch ist also kein sicherer Beleg für den Stillstand. Median und p95 ändern sich nicht. Das Ziel „keine Bilder über 50 ms“ ist weiter verfehlt.

## D726 — Machbarkeitsprobe WebGPU und Meshlets

Stand 22.12.2026. Probe `../src/probe/webgpuStauwehr.ts`, nicht das Spiel: `/probe-webgpu.html?fahrt=wehrwald&last=1` ergänzt 352 Häuser und 1.500 gerechnete
Baumstämme (4,5 Mio. Dreiecke), alle mit Schattenwurf. „WebGL2“ ist das Ersatz-Backend desselben `WebGPURenderer`, nicht der `WebGLRenderer` des Spiels.
Gleiche Kamera, 2880 × 1800, je zwei Läufe, zweite Runde rückwärts. „Stand“ wartet nach jedem Bild auf die GPU.

Nur Boden, Wasser, Häuser, Stämme und Schatten (`&halme=0&karten=0&ssr=0&ao=0&traa=0&bauten=0`):

| Fall | Median B/s | p95 ms | Stand ms | davon CPU ms | Aufrufe | Speicher MB |
|---|---:|---:|---:|---:|---:|---:|
| WebGL2 | 64,1 / 69,9 | 19,3 / 16,1 | 15,1 / 13,9 | nicht trennbar | 108 | 385 |
| WebGPU | 147,1 / 151,5 | 7,8 / 7,5 | 11,1 / 11,6 | 1,0 / 2,1 | 108 | 385 |
| WebGPU mit Meshlets | 123,5 / 131,6 | 9,4 / 8,2 | 11,6 / 11,7 | 1,7 / 2,5 | 2 | 542 |

Mit 713.000 Laubkarten und Nachbearbeitung (`&halme=0`):

| Fall | Median B/s | p95 ms | Stand ms | davon CPU ms | Speicher MB |
|---|---:|---:|---:|---:|---:|
| WebGL2 | 9,6 / 10,0 | 116 / 112 | 104 / 99 | nicht trennbar | 979 |
| WebGPU | 9,3 / 9,3 | 209 / 210 | 113 / 114 | 17 / 20 | 979 |
| WebGPU mit Meshlets | 11,7 / 11,3 | 524 / 523 | 116 / 117 | 19 / 21 | 1080 |

- **Meshlets: kein Gewinn, Probe beendet.** Ohne Laub sind sie langsamer als WebGPU allein und brauchen 157 MB mehr. Mit Laub ist der Median höher, dafür stehen
  einzelne Bilder eine halbe Sekunde. Die Bilder der drei Fälle zeigen im Vergleich keinen Unterschied.
- **WebGPU ohne Meshlets** ist bei reiner Dreieckslast in Fahrt gut doppelt so schnell, im Stand 1,2- bis 1,35-mal. Warum beide Werte auseinanderliegen, ist nicht
  geklärt. Mit Laub und Nachbearbeitung ist der Vorteil weg. Auf das Spiel lässt sich das nicht übertragen.
- **Was die Meshlet-Pipeline laut three r187 nicht zeichnet:** `transparent`, `alphaHash`, Alpha-to-Coverage, beidseitige Flächen, `vertexColors`, SkinnedMesh, Morphs und
  Verformung im Eckpunktprogramm. Damit fallen Laub, Gras, Wind, Figuren und Wasser heraus. Unsere Baumdateien führen Stamm und Laub in einem Netz und müssten getrennt werden.
- **Umfang eines Umstiegs:** 50 `onBeforeCompile`-Eingriffe, 13 `ShaderMaterial`, rund 3.500 markierte GLSL-Zeilen in 55 Dateien müssten nach TSL, am meisten Haus, Bänder,
  Boden, Wind und Nachbearbeitung. Danach steht jede abgenommene Ansicht neu zur Prüfung.
- Ungültig und nicht gewertet: ein Lauf ohne Häuser und ein Lauf mit `mrt=0`, in dem Zeichenaufrufe scheiterten.

## D720, Nachtrag — Bodenteile

Die Kosten je Netzfamilie stehen als echte Bildzeiten in „Rechnung bis 10 ms“. Die folgenden Werte warten dagegen nach jedem Durchgang auf die GPU und zeigen
deshalb nur grob, welcher Teil des Bodenprogramms viel kostet.

Bodenteile (`--profil --boden`, volle Fläche, Hof, ein Lauf, zwei Ablesungen): unverändert 41,4–43,4 ms, ohne Detailnormalen 38,8/39,0, ohne beide Parallaxen 38,3/38,8,
schmaler Lagenwechsel 43,5/42,0, Lagen unter 6 % ausgelassen 42,3/43,3, reines Standardmaterial 28,8/27,9. Die beiden sparsamen Varianten bringen nichts und sind verworfen.

## D727–D731 — Das Stück: drei Umbauten, Teilsicht, Beckenspiegel

Stand 22.12.2026. Neue Fälle in `strecken.mjs`: `stueck-bach`, `stueck-weg`, `stueck-mulde` nach `content/stueck/der-eimer.json` (Start an der Schöpfstelle
am Bach, Wolf in der Mulde) und `stueck-dorf` beim Wirt, das nicht zum Stück gehört. Dichte 2, zwei Läufe im Wechsel. „Alt“ schaltet D727, D728 und D729 zusammen ab. CPU-Last des Rechners 33–92 %, also unruhig.

| ms je Bild (Median, Lauf 1 / 2) | Dorf | Felsmulde | Hof | Wehr |
|---|---:|---:|---:|---:|
| alt | 29,4 / 30,2 | 34,9 / 29,9 | 39,5 / 44,3 | 34,7 / 41,7 |
| D727 bis D729 | 28,8 / 29,5 | 30,0 / 31,3 | 48,1 / 36,3 | 43,3 / 43,5 |
| dasselbe ohne D727 (`nahlaub=0`) | – | – | – | 42,6 / 42,6 |

Belastbar ist davon nur das Dorf mit rund 0,6 ms Gewinn. An Felsmulde und Hof streuen die Läufe stärker als der Unterschied, am Wehr war der alte Stand schneller.
D727 kostet am Wehr 0,7 bis 0,9 ms, das liegt innerhalb der Streuung.

**D728, Relief-Suche im Boden mit fester Mipstufe: verworfen.** Statt achtfach gefiltert las die Suche jeden Höhenwert einmal. Das Bild blieb praktisch gleich
(höchstens 0,06 % der Bildpunkte weichen um mehr als 4 von 255 ab), die Zeit auch: Dorf im Stand 26,8 / 25,3 ms neu gegen 25,5 / 25,2 ms alt. Ebenso ohne Gewinn und
zurückgenommen: normale statt eigener Ableitungen beim Lesen der Bodenscans.

**D729, Sonnenschatten nur rechnen, wo er sichtbar ist.** Der Filter lief bisher nur in den Ortsbildern. Bildpaare aus getrennten Ladevorgängen, `.cache/bilder/D729/`:

| Bildpunkte mit Abweichung über 4 von 255 | Dorf | Felsmulde | Hof |
|---|---:|---:|---:|
| alt gegen neu | 0,6 % | 2,8 % | 10,5 % |
| alt gegen alt (Wind, Tiere) | 1,5 % | 2,4 % | 34,9 % |

Die Abweichungen liegen auf Laub, Gras, Figur und einem Hahn, nirgends an einer Schattengrenze von Gebäuden oder Gelände.

| Wehr im Gang, je zwei Läufe im Wechsel | Median B/s | Median ms | p95 ms | Spitze ms | Bilder > 50 ms |
|---|---:|---:|---:|---:|---:|
| ohne D729 (`schattentakt=0`) | 22,5 / 22,2 | 44,4 / 45,0 | 52,2 / 52,4 | 204 / 86 | 45 / 56 |
| mit D729 | 23,6 / 23,5 | 42,4 / 42,6 | 49,5 / 49,2 | 130 / 131 | 20 / 18 |

**Gewinn am Wehr: rund 2 ms je Bild, 3 ms im p95.** Fremdlast 59 bis 97 %, die Absolutwerte liegen darum unter D720; der Unterschied steht in beiden Läufen.

**D730, Teilsicht.** `.cache/bilder/D730/`, Abweichung über 4 von 255: Dorf 4,9 % (alt gegen alt 3,4 %), Felsmulde 1,8 % (0,3 %). Alle Stellen sind Laub, Gras,
Figur und ein Hahn, keine Haus- oder Kachelkante.

| Felsmulde im Gang, je zwei Läufe im Wechsel | Median B/s | p95 ms | Spitze ms | Aufrufe |
|---|---:|---:|---:|---:|
| ohne Teilsicht | 24,6 / 25,0 | 53,8 / 53,8 | 80,8 / 84,2 | 1.141 / 1.140 |
| mit Teilsicht | 26,0 / 25,4 | 65,9 / 63,8 | 151,2 / 157,3 | 895 / 894 |

22 % weniger Aufrufe bringen im Median nichts Messbares, die Spitzen werden länger. Ursache der Spitzen ungeprüft (Vermutung: Netze, die erst beim ersten Blick
auf die Grafikkarte kommen). Teilsicht bleibt deshalb ein Schalter (`?teilsicht=1`). Fremdlast auf dem Rechner 42 bis 70 %.

**Wo die Zeit am Stück entsteht** (`--profil --fest`). Skriptzeit je Bild ohne Warten auf die GPU, Felsmulde / Dorf: 5,4–5,6 / 5,8–7,2 ms, davon Figuren 1,4–2 ms,
Schattenpass gut 1 ms, das reine Absetzen der Aufrufe 0,2–0,6 ms. **Die CPU ist also nicht die Bremse.** Die Zeitmesser der Grafikkarte überlappen sich zwischen den
Durchgängen, darum gilt nur der Vergleich der Zeilen. Zwei Ablesungen, ms:

| Zeitmesser Hauptbild | Felsmulde | Dorf |
|---|---:|---:|
| wie im Spiel | 50,8 / 58,9 | 49,3 / 50,8 |
| ohne Boden | 9,8 / 10,2 | 23,8 / 23,2 |
| ohne Häuser | 66,1 / 62,5 | 64,7 / 64,2 |
| ohne Bäume und Laub | 60,7 / 58,7 | 48,6 / 47,9 |
| ohne Gras und Kraut | 59,6 / 62,0 | 49,6 / 49,6 |
| ein Bildpunkt statt voller Fläche | 5,4 / 6,8 | 6,5 / 7,2 |

Der Boden bestimmt die Bildzeit, und zwar mit seiner Fläche. Eckpunkte, Aufrufe und Schatten sind nachrangig. Die Werte liegen höher als die Bildzeit im Gang; der
Rechner war belegt, und die Kamera blickt an der Felsmulde fast nur auf den Hang.

**Bodenprogramm in Stufen** (`--profil --rang --sonde --boden`, volle Ausgabe). Das Programm endet an immer späteren Stellen; der Zuwachs ist der Preis des Abschnitts.
Zwei Ablesungen, ms Bildzeit. Die erste Ablesung stieg noch mit der Laufzeit, maßgeblich ist die zweite:

| Programm endet nach | Felsmulde | Dorf |
|---|---:|---:|
| Beginn | 13,1 / 13,4 | 18,9 / 19,1 |
| Rauschen und Biomton | 12,1 / 19,1 | 18,2 / 20,9 |
| Relief-Suche | 13,1 / 22,3 | 19,3 / 22,7 |
| Farbscans | 19,1 / 25,3 | 21,3 / 24,2 |
| Mischung und Narbe | 22,4 / 26,4 | 23,0 / 24,9 |
| Grundnormale | 25,7 / 26,7 | 25,3 / 25,4 |
| Kornrelief | 27,0 / 32,1 | 26,1 / 27,5 |
| Detailnormalen | 29,1 / 35,2 | 28,3 / 29,9 |
| Sonne und Schatten | 34,6 / 38,2 | 29,9 / 31,0 |
| Umgebungslicht | 35,6 / 38,2 | 31,4 / 31,9 |
| Nebel und Tonwert (ganzes Programm) | 37,9 / 37,4 | 32,3 / 32,3 |

Der Boden kostet demnach rund 13 ms im Dorf und 24 ms an der Felsmulde. **Die Anteile einzelner Abschnitte belegt diese Tabelle nicht.** Gegenprobe an der Felsmulde mit
`--ersatz`, zwei Ablesungen, jeder Fall neben einer unveränderten Kopie (27,1 bis 36,2 ms, mit der Laufzeit steigend): Rauschen fast umsonst 27,8 / 32,9; Kornrelief nur wo
sichtbar 31,3 / 35,4; ohne Lücken in der Narbe 30,9 / 33,3; Rauschen und Lücken weg 30,3 / 29,7; ohne Boden 11,4 / 13,5 ms. Kein einzelner Eingriff hebt sich von der
Streuung ab.

**Paarvergleich** (`--profil --rang --sonde --boden --ersatz <json>`): Jeder Fall läuft achtmal im Wechsel mit einer unveränderten Kopie des Bodenprogramms. Erwärmung und
Fremdlast treffen damit beide Seiten gleich. Felsmulde im Stand, Gewinn in ms (Median der acht Paare, in Klammern die mittleren sechs):

| Was am Boden wegfällt | Gewinn |
|---|---:|
| nichts (Streuung) | 0,1 (−0,1 bis 1,8) |
| der ganze Boden | 15,3 (14,8 bis 16,3) |
| Detailnormalen | 4,7 (4,6 bis 4,9) |
| Relief-Suche | 4,2 (3,7 bis 4,8) |
| zweite Scanlage | 3,0 (2,5 bis 3,1) |
| Rauschen | 3,0 (2,8 bis 3,1) |
| Relief-Eigenschatten; Umgebungslicht | 0,0; 0,0 |

Kürzungen, die das Bild nicht ändern sollen, zwei getrennte Läufe. Der zweite lief bei höherer Fremdlast (Kopie 44 bis 46 statt 32 bis 33 ms):

| Kürzung | Lauf 1 | Lauf 2 |
|---|---:|---:|
| Normalen ohne `textureGrad` | 2,1 | 3,3 |
| Farbscans ohne `textureGrad` | 2,0 | mit Normalen 3,5 |
| Korn und Fransen nur, wo sichtbar | 1,5 | 1,4; mit Normalen 3,1 |
| Normalen, Farbscans und Korn | – | 3,0 |
| Relief-Suche mit fester Mipstufe (D728) | 0,4 | mit den drei anderen 3,4 |
| Rauschen mit geteilten Ecken; Normalen unter 2 % Gewicht weg | −0,1; −0,2 | – |
| Filterung 4 statt 8, mit den ersten drei | – | 3,4 |

Die Gewinne addieren sich nicht: Neben den Normalen bringt keine weitere Kürzung etwas Messbares. D728 bleibt verworfen.

**D731, Beckenspiegel im Stand.** Die Probe im Stand wartet auf die Grafikkarte und braucht über 80 ms je Bild. Dabei zeichnen alte und neue Regel gleich oft (Spiegel 4,23 gegen
4,35 ms, je 76 Aufrufe). Ein Gewinn ist also nicht belegt, darum ist D731 ein Schalter (`?beckenhalt=1`) und keine Vorgabe.

## D732 — Bodennormalen ohne eigene Ableitungen

Stand 23.12.2026. Die Normalen der Bodenscans lesen mit `texture2D` statt `textureGrad`; die Grafikkarte bildet dabei dieselben Ableitungen. `?normalgrad=1` = alt.

**Im Stand** (Felsmulde, Paarvergleich oben): 2,1 und 3,3 ms je Bild weniger.

| Wehr im Gang, zwei Läufe im Wechsel | Median ms | p95 ms | Spitze ms | Bilder > 50 ms |
|---|---:|---:|---:|---:|
| alt | 47,0 / 48,1 | 58,5 / 58,1 | 106 / 104 | 98 / 144 |
| neu | 46,3 / 46,1 | 50,7 / 51,5 | 95 / 85 | 32 / 58 |

Fremdlast 51 bis 67 %. Der Gang an der Felsmulde ist nicht auswertbar: Fremdlast 45 bis 85 %, und unterwegs wurden bis zu fünf Programme übersetzt (Bilder mit 0,2 bis
0,6 s CPU). Sie kamen mit dem gemeinsamen Stand dazu und fehlen im Vorlauf aus D724.

**Bild** (`.cache/bilder/D732/`, beide Fassungen im selben Augenblick gezeichnet): Hof, Wehr und Dorf haben keinen Bildpunkt mit mehr als 4 von 255 Abweichung, die Felsmulde
0,015 %.

## D733 — Bauwerke vor dem Losgehen zeichnen

Stand 23.12.2026. Der Vorlauf aus D724 endete oft, bevor die Dateien der Felsmulde da waren. Beckenwasser, Laubstreu, Efeu und Kräuter kamen dann erst beim ersten
Blick auf die Grafikkarte. Jetzt wartet der Vorlauf, bis alle Bauwerksteile im Umkreis des Starts stehen, längstens 15 s. `?bauvorlauf=0` = alt. Dichte 2, je zwei
Läufe im Wechsel, Fremdlast 32 bis 50 %.

| Längstes Bild, ms (unterwegs übersetzte Programme) | alt | neu |
|---|---:|---:|
| Felsmulde, erster Durchgang | 399 (5) / 67 (0) | 186 (1) / 70 (0) |
| Felsmulde, Endfassung | 67 (0) / 67 (0) | 66 (0) / 66 (0) |
| Weg zur Mulde, Endfassung | 78 (0) / 368 (1) | 80 (0) / 78 (0) |
| Felsmulde, Wiederholung | 69 (0) / 320 (4) | 68 (0) / 71 (0) |
| Weg zur Mulde, Wiederholung | 367 (1) / 102 (0) | 79 (0) / 79 (0) |

Der alte Stand hängt vom Zufall ab, ob die Dateien rechtzeitig eintreffen. Das eine Programm im ersten Durchgang war das Beckenwasser, dessen Himmelsspiegelung nach dem
Vorlauf dazukam; die Endfassung zeichnet es dann noch einmal. Median und p95 ändern sich nicht (Felsmulde 36, Weg 26 B/s).

**Das Stück ab dem Bach** (`?stueck=1`): Die Felsmulde liegt 938 m vom Start und damit außerhalb des Ladeumkreises von 650 m. Im Stück gilt jetzt 1.100 m. Nach dem Laden
stehen ihre Programme bereit (122 und 126 statt 112 und 109). Ladezeit neu 15,9 / 12,4 s, alt 20,9 / 9,0 s: Die Streuung ist größer als ein möglicher Aufschlag. Der ganze
Weg vom Bach zur Mulde in einem Lauf ist nicht gemessen.

**Verworfen:** Programme beim Einhängen mit `compileAsync` vorab übersetzen. Danach übersetzte das Spiel unterwegs nichts mehr, die Hänger blieben aber gleich lang (351 und
364 gegen 338 ms). Die Zeit steckt im ersten Zeichnen, nicht im Übersetzen.

## D734 — Rechenzeit zerlegt, Gelenktiere beim Laden zeichnen

Stand 23.12.2026, gemeinsamer Stand 08bc43d mit D733. `strecken.mjs --profil --bau <ordner>` teilt die Skriptzeit im Gang jetzt nach Bereichen auf. Ein einfacher
WebGL-Aufruf, der länger als 1,5 ms steht, zählt als Warten: Der Befehlspuffer ist voll, die Grafikkarte kommt nicht nach.

| Felsmulde, `stueck=1`, ms je Bild im Gang (Profil läuft mit) | 2880 × 1800 | 1440 × 900 |
|---|---:|---:|
| Warten auf die Grafikkarte | 21,6 | 0,8 |
| Zeichenaufrufe absetzen | 6,1 | 6,2 |
| Schatten | 2,1 | 2,0 |
| Szene durchsehen | 2,1 | 2,0 |
| Spiel (`RegionsSzene`) | 2,0 | 1,2 |
| Lagen rechnen | 1,0 | 1,0 |
| Browser und Speicher | 1,6 | 0,8 |
| React | 0,4 | 0,2 |
| Übriges | 1,7 | 1,1 |

Bei einem Viertel der Bildpunkte verschwindet das Warten, der Rest bleibt gleich. Die Spalte „CPU ms“ der Streckenläufe enthält dieses Warten und ist deshalb keine
Rechenzeit. Zuerst begrenzt also die Zahl der Bildpunkte, darunter das Skript mit rund 14 ms im Profil.

**Weniger Bildpunkte ohne Hochskalierung** (Felsmulde, `stueck=1`, zwei Läufe, Fremdlast 29 bis 35 %):

| Kantenlänge | Median B/s | p95 ms |
|---|---:|---:|
| 80 % | 42,0 / 40,5 | 33,1 / 36,0 |
| 70 % | 54,3 / 47,4 | 33,5 / 35,0 |
| 50 % | 84,0 / 75,8 | 33,4 / 28,7 |

**Ortstabelle** (im Gang, Dichte 2, je zwei Läufe, ohne die Änderung unten):

| Ort | Median B/s | Median ms | p95 ms | längstes Bild ms | Fremdlast |
|---|---:|---:|---:|---:|---:|
| Bach (Stück) | 26,2 / 22,2 | 38,1 / 45,1 | 53,5 / 49,6 | 177 / 87 | 56 / 68 % |
| Dorf | 26,0 / 25,8 | 38,5 / 38,8 | 50,0 / 52,2 | 322 / 149 | 45 / 51 % |
| Weg zur Mulde (Stück) | 23,3 / 22,9 | 42,9 / 43,6 | 60,9 / 58,2 | 515 / 436 | 49 / 55 % |
| Felsmulde (Stück) | 27,2 / 31,4 | 36,7 / 31,8 | 54,9 / 53,5 | 246 / 250 | 55 / 62 % |
| Wehr | 23,0 / 23,5 | 43,4 / 42,6 | 50,7 / 50,7 | 84 / 77 | 60 / 61 % |
| Hof | 26,7 / 25,0 | 37,5 / 40,0 | 52,8 / 53,6 | 128 / 232 | 46 / 49 % |
| Talweg | 27,8 / 28,2 | 36,0 / 35,5 | 53,1 / 52,8 | 75 / 74 | 48 / 39 % |
| Felsmulde, hin und her | 20,9 / 21,1 | 47,9 / 47,4 | 70,1 / 68,1 | 149 / 141 | 70 / 70 % |
| Fahlmoos | 24,4 / 24,6 | 40,9 / 40,7 | 52,7 / 52,6 | 80 / 89 | 37 / 42 % |

**Gelenktiere.** Wolf und Molch kommen erst in Sichtweite in die Szene, ihre Stufen liegen als unsichtbare Netze daneben. Beim ersten Auftauchen stand das Bild: am Weg 515 und
436 ms, an der Mulde 246 und 250 ms. Der Vorlauf zeichnet jede Gelenktierart der Region jetzt beim Laden einmal winzig mit. An der Mulde ist das längste Bild danach 78 und
72 ms, unterwegs wird nichts mehr übersetzt. `?bauvorlauf=0` = alt.

## D735–D737 — Was nicht im Bild ist, wird nicht gezeichnet

Stand 23.12.2026, auf 4245653, noch ohne `klartag` als Vorgabe. Bewohner und Flussvater liefen ohne Sichtprüfung (D735), Farn, Sträucher und Totholz standen als ganze Bündel
rund um die Kamera im Bild (D736), und die Kugel um ein 12-m-Pflanzenfeld berührt nahe der Kamera fast immer das Bild (D737). Alle drei prüfen jetzt genauer.

**Bild.** Derselbe Augenblick mit alter und neuer Prüfung an Mulde (zwei Richtungen), Weg, Bach und Dorf, Schatten jeweils neu gerechnet, dazu je Ort 24 Blicke in Sprüngen von 75°.
In jedem Blick weichen weniger als 0,0005 % der 5,2 Mio. Bildpunkte um mehr als 4 von 255 ab, die größte Einzelabweichung ist 21. Ob diese Punkte Rauschen sind, ist offen: im Stand
unterscheiden sich zwei gleiche Bilder um höchstens 5, für den Schwenk fehlt die Gegenprobe. Bildpaare: `.cache/bilder/D735/`.

| Felsmulde, `stueck=1`, je zwei Läufe im Wechsel | Median B/s | Mittel B/s | p95 ms | Spitze ms | CPU ms | Aufrufe | Mio. Dreiecke | Fremdlast |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| mit Bildschirmtakt, alt | 30,5 / 30,5 | 35,2 / 35,1 | 34,9 / 34,9 | 50 / 50 | 10,4 / 10,5 | 1.171 / 1.174 | 3,55 / 3,55 | 36 / 29 % |
| mit Bildschirmtakt, neu | 31,0 / 31,2 | 37,1 / 37,1 | 34,7 / 34,7 | 49 / 267 | 7,6 / 7,8 | 700 / 704 | 2,55 / 2,55 | 26 / 33 % |
| ungedeckelt, alt | 32,7 / 26,3 | 31,1 / 27,2 | 52,2 / 51,9 | 72 / 81 | 30,4 / 35,6 | 1.177 / 1.165 | 3,50 / 3,50 | 34 / 35 % |
| ungedeckelt, neu | 27,2 / 27,2 | 26,7 / 26,7 | 67,9 / 64,2 | 89 / 114 | 35,5 / 35,2 | 687 / 675 | 2,61 / 2,49 | 32 / 59 % |

Ungedeckelt ist p95 schlechter, auch in einer früheren Reihe (35 → 45 ms bei gleichem Median): Nach dem Losgehen wechseln sich Bilder um 60 ms mit solchen unter 25 ms ab, im neuen
Stand länger. Mit Bildschirmtakt, wie im Spiel, tritt das nicht auf. Vermutung: Der Browser staut ungedeckelt Bilder an; geprüft ist das nicht. Der eine Hänger von 267 ms kam in
einem von zwei Läufen, ohne neues Programm; seine Ursache ist offen.

**Weg zur Mulde, was bremst** (ungedeckelt, je zwei Läufe, Fremdlast 38 bis 67 %):

| Fall | Median B/s | p95 ms | Mio. Dreiecke |
|---|---:|---:|---:|
| neu | 23,8 / 20,7 | 88 / 72 | 3,91 / 3,55 |
| ohne Schatten | 23,0 / 22,6 | 97 / 76 | 2,18 / 2,07 |
| Schattenkarte 1024 | 21,0 / 21,3 | 56 / 71 | 3,57 / 3,58 |
| ohne Bäume | 25,3 / 25,3 | 54 / 54 | 0,66 / 0,66 |

1,6 Mio. Dreiecke Schatten weniger ändern den Median nicht. Dreiecke und Schatten sind am Weg also nicht die Bremse; auch ganz ohne Bäume bleiben rund 40 ms.

## D1065 — Hochskalierung in Stufen, und die übrigen vier Strecken

23.12.2026, Bau `ca0fa18`, Messvorschrift D1061 (Google Chrome, Bildschirmtakt, 2880 × 1800, Netzteil 60 W). `?skala=` stellt den Anteil der Kantenlänge ein, Vorgabe bleibt 100 %. Je Stufe zwei Läufe zu verschiedenen Zeiten,
einmal von 100 nach 50, einmal zurück. Mittel in B/s:

| Kantenlänge | Weg | Bach | Felsmulde | Flimmern im Schwenk Weg / Bach / Felsmulde (0,1° je Bild) |
|---|---:|---:|---:|---:|
| 100 % | 26,3 / 26,9 | 29,4 / 30,1 | 38,3 / 38,9 | 4,26 / 2,20 / 3,16 |
| 80 % | 24,9 / 25,1 | 28,4 / 27,4 | 35,0 / 36,8 | 0,98 / 0,66 / 1,05 |
| 70 % | 28,9 / 28,1 | 32,1 / 27,3 | Abbruch / 40,4 | 0,89 / 0,60 / 0,96 |
| 50 % | 29,0 / 35,4 | 38,6 / 38,5 | 50,5 / Abbruch | 0,69 / 0,48 / 0,76 |

- **80 % ist langsamer als volle Auflösung, 70 % bringt fast nichts.** Das Hochrechnen kostet mehr oder ebenso viel, wie es spart. Erst 50 % hilft: Bach rund +9, Felsmulde rund +12 B/s, am Weg streuen die Läufe zu stark.
- **60 B/s hält keine Stufe.** Die Rechnung aus D1063 (13,9 bis 15,4 ms bei halber Kante) gilt ohne Hochrechnen; mit ihm liegt das Bild über 16,7 ms und wartet auf den nächsten Bildschirmtakt.
- Bilder aus dem Schwenk (Mitte des Bildschirms, echte Bildpunkte): `.cache/bilder/D721-stufen/tafel-*.jpg`. Felsmulde: Kanten ruhiger als heute, Boden bei 50 % etwas weicher. Weg: Kleine Sträucher und gelbe Blüten verblassen in jeder Stufe.
  Weniger Flimmern heisst deshalb nicht nur bessere Glättung, ein Teil ist verlorene Zeichnung.
- Beide Abbrüche wieder an derselben Stelle (−789,4 und −789,2 / 585).

**Verdeckung aus grober Tiefe (D1064) auf den übrigen Strecken**, abwechselnd neu, alt, alt, neu, Mittel in B/s:

| | Wehr | Hof | Talweg | Fahlmoos |
|---|---:|---:|---:|---:|
| `?aotiefe=1` (vorher) | 31,0 / 31,0 | 28,1 / 30,9 | 35,1 / 35,6 | 31,1 / 30,1 |
| Vorgabe | **33,7 / 33,6** | 32,5 / 31,1 | **38,9 / 38,8** | **33,3 / 33,9** |
| Bilder über 50 ms, vorher → nachher | 12, 13 → 6, 3 | 39, 9 → 11, 18 | 2, 2 → 0, 0 | 15, 22 → 9, 7 |

Am Hof lief viel daneben (Last 19 beim Start), die Zahl dort ist nicht belastbar. Das Ziel (100 B/s, p95 10 ms) verfehlen alle Strecken weit: p95 liegt bei 35 bis 49 ms.

## D1064 — Einzelproben in Hochskalierung, Verdeckung und Boden

23.12.2026, 2880 × 1800, 60 W, Fremdlast 4 bis 8. `strecken.mjs --profil --zerlege --probe` ersetzt eine Stelle am laufenden Programm, je sechsmal im Wechsel mit dem Original, im Stand, ohne Bildschirmtakt. Ein
unveränderter Fall ergibt −1,2 bis +0,6 ms. Die Werte überlappen und addieren sich nicht.

**Verdeckung: Vorgabe geändert.** Ihre zwölf Proben streuen über acht Meter, in der vollen Tiefenkarte also weit auseinander. Dicht beisammen spart das am Weg 3,9 ms, an der Felsmulde 1,4. Die Proben lesen
jetzt eine Karte mit jedem vierten Tiefenwert (`?aotiefe=1` = vorher). Bei weniger als 2400 Bildpunkten Breite bleibt die volle Karte: Mit `?skala=0.7` war der Zugriff kein Posten (0,1 ms).

| | Weg | Bach | Felsmulde |
|---|---:|---:|---:|
| im Stand gespart, grobe Karte eingerechnet, ms | 4,2 (3,0 bis 4,7) | – | 2,2 (1,4 bis 2,5) |
| im Gang vorher, Mittel B/s, zwei Läufe | 27,1 / 27,0 | 28,9 / 28,8 | 36,2 / 36,3 |
| im Gang nachher | **28,1 / 28,6** | **31,0 / 30,8** | **39,1 / 39,0** |
| Bilder über 50 ms, vorher → nachher | 43, 46 → 36, 29 | 29, 24 → 6, 6 | 1, 2 → 0, 1 |
| Bildabstand im selben Bild, Stufen von 255 | 0,40 | 0,36 | 0,06 |
| Bildpunkte über 4 / über 12 Stufen | 0,19 / 0,001 % | 0,10 / 0 % | 0 / 0 % |

Beide Fassungen stammen aus demselben Bild (gleiche Tiefe, nur die Verdeckung neu gerechnet). Das Flimmern im Schwenk ist an Weg und Felsmulde gleich (Weg 4,22 → 4,25 und 5,12 → 5,12). Bildpaare:
`.cache/bilder/D1064/paar-*.jpg`. An der Felsmulde blieb die Figur zuvor in zwei Läufen bei −789,4/585 stehen, in der Wiederholung (vier Läufe) nicht; das kam auch ohne diese Änderung vor (2 von 18).

**Boden: ohne sichtbare Änderung nichts zu holen.**

| Ersparnis in ms | Weg | Felsmulde |
|---|---:|---:|
| Bodenkacheln ganz weg | 12,9 | 15,8 |
| Relief-Suche weg | 3,3 | 2,4 |
| Detailnormalen weg | 3,2 | 3,3 |
| zweite Scanlage weg | 0,7 | 1,7 |
| Farbscans ohne eigene Ableitung, Korn nur wo sichtbar, Mipstufe im Relief, Filterung 4 (fünf Fälle) | −0,2 bis 0,8 | −0,4 bis 0,2 |

**Hochskalierung: Vorarbeit in kleiner Auflösung verworfen.** Grenzen und vorderste Tiefe der neun Nachbarn vorab je kleinem Bildpunkt gerechnet: 26,9 statt 25,4 ms (nacheinander gemessen). Zurückgenommen.
Der Verlauf kostet bei 70 % an der Felsmulde 4,4 ms, davon acht der neun Farbnachbarn 3,0 und vier der fünf Abgriffe im Vorbild 1,3; die Tiefennachbarn 0,2, die Schärfung 1,0. Weniger Nachbarn ändern das Bild.

**Folge für D1063:** Von der Vermutung „ohne sichtbaren Verlust erreichbar“ sind 2 bis 4 ms eingelöst, die 3 bis 5 ms am Boden sind mit diesen Kürzungen widerlegt.

## D1063 — Woran die Bildzeit hängt: Bildpunkte, vor allem der Boden

23.12.2026, Stand `d1da160`, `strecken.mjs --profil --zerlege --ab 1`, im Stand, volle Szene (`?stueck=1`), ohne Bildschirmtakt, höchstens zwei Bilder unterwegs, 60 W. Ein leeres Bild braucht
0,5 ms. Fremdlast (1 Minute): Weg 5 bis 6, Felsmulde 4 bis 8, Bach und Hochskalierung 5 bis 14; dort streuen gleiche Fälle bis 5 ms. Die Basis ist die Mitte mehrerer Ablesungen ohne nennenswerte Änderung.

**Weniger Bildpunkte, sonst dieselbe Szene** (ohne Hochrechnen auf volle Größe), ms je Bild:

| Bildgröße | Weg | Bach | Felsmulde |
|---|---:|---:|---:|
| 2880 × 1800, heute | 38,6 | 38,6 | 26,4 |
| 2015 × 1260, die Hälfte der Bildpunkte | – | 21,4 | – |
| 1440 × 900, ein Viertel | 13,9 | 15,4 | 8,9 |
| 288 × 180, ein Hundertstel: Geometrie, Schatten, Skript | 8,3 | 9,0 | 5,4 |

**77 bis 80 % der Bildzeit hängen an den Bildpunkten.** Der Verdacht auf Geometrie und Schattenpass ist damit widerlegt.

**Was wegfällt, spart** (ms, volle Größe; die Werte überlappen und addieren sich nicht, unter 1 bis 2 ms ist Streuung):

| | Weg | Bach | Felsmulde |
|---|---:|---:|---:|
| Boden | 14,9 | 16,5 | 15,7 |
| ganze Nachbearbeitung | 8,8 | 10,7 | 7,2 |
| davon Verdeckung (AO) | 4,4 | 5,8 | 2,6 |
| Schattenpass | 1,8 | 5,2 | 0,8 |
| Bäume und Laub samt Schatten | 4,5 | unklar (−5 bis +6) | 0,4 |
| Gras und Kraut | 2,6 | 1,2 | 0,2 |
| Bauten, Fels, Figuren, Wasser, Häuser | unter 1 | unter 1 | unter 1 |
| Dreiecke je Bild, davon Schatten (Mio.) | 3,8 / 1,7 | 4,1 / 1,8 | 2,2 / 0,9 |
| Aufrufe je Bild, davon Schatten | 501 / 163 | 641 / 256 | 423 / 178 |

**Rechnung bei voller Schärfe:**

| | Weg | Bach | Felsmulde |
|---|---:|---:|---:|
| heute | 38,6 ms, 26 B/s | 38,6 ms, 26 B/s | 26,4 ms, 38 B/s |
| ganz ohne Boden | 23,7 | 22,2 | 10,7 |
| ohne Boden und Nachbearbeitung | – | 14,9 | – |
| ohne Boden, Nachbearbeitung und Schattenpass | – | **12,7 ms, 79 B/s** | – |
| muss weg für 60 / 100 B/s | 22 / 29 ms | 22 / 29 ms | 10 / 16 ms |
| ohne sichtbaren Verlust erreichbar (**Vermutung**) | 26 bis 31 ms, 32 bis 38 B/s | wie Weg | 18 bis 21 ms, 47 bis 55 B/s |

- **100 B/s ist bei voller Schärfe auf dem M1 nicht erreichbar.** Am Bach bleiben selbst ohne Boden, Nachbearbeitung und Schatten 12,7 ms. Der Bildschirm dieses Macs zeigt ohnehin höchstens 60.
- **60 B/s bei voller Schärfe:** am Bach nur, wenn Boden und Nachbearbeitung ganz verschwinden; am Weg reicht der Boden allein nicht. An der Felsmulde knapp und nicht belegt.
- **Woraus die Vermutung besteht:** Verdeckung aus grober Tiefe 1 bis 3 ms, Bodenfeinheiten nur dort, wo ein Bildpunkt sie zeigt, 3 bis 5, Schatten wiederverwenden 0 bis 3, schmalere Bildformate 1 bis 2. Nichts davon ist gebaut.
- **Weg zu 60:** weniger Bildpunkte und zeitlich hochrechnen. Bei halber Kantenlänge bleiben ohne Hochrechnen 13,9 / 15,4 / 8,9 ms, für 16,7 ms also 2,8 / 1,3 / 7,8 ms Spielraum.

**Warum die Hochskalierung bisher wenig bringt** (Felsmulde, `?skala=0.7`): 23,8 statt 26,4 ms. Das Hauptbild wird 5,6 ms billiger, die Nachbearbeitung aber von 6,6 auf 10,4 ms teurer, obwohl sie außer Verlauf und
Ausgabe nur halb so viele Bildpunkte rechnet. Verlauf und Ausgabe kosten also rund 6 bis 7 ms (gerechnet), etwa so viel, wie alles andere spart. Der Verlauf liest je Bildpunkt der **vollen** Größe neun
Farben und neun Tiefen aus Bildern mit 16 Bit je Kanal. Die Vermutung, diese Vorarbeit gehöre in die kleine Auflösung, ist widerlegt, siehe D1064.

## D1062 — Höchstens zwei Bilder vor der Grafikkarte

23.12.2026, Schalter `?stapel=2`, Vorgabe aus. Chrome mit Bildschirmtakt, Felsmulde im Stand, 5 s je Fall:

| | wartende Bilder zu Beginn eines Bilds | fertige Bilder je s |
|---|---:|---:|
| ohne Grenze | 4 bis 5 | 29 bis 30 |
| `stapel=3` | 2 | 30 |
| **`stapel=2`** | **1** | **29 bis 31** |
| `stapel=1` | 0 | 19 bis 20 |

Mit zwei Bildern bleibt die Bildrate gleich, und eine Eingabe wartet hinter drei Bildern weniger, gerechnet rund 0,1 s. Gemessen ist die Verzögerung nicht, auch nicht im Gang. Die Geduld (nach 500 ms ohne Bild
wird doch gezeichnet) wurde nach dieser Messung von Bildern auf Millisekunden umgestellt; damit ist sie noch nicht im Browser gelaufen.

## D1061 — Messvorschrift: messen, was ein Spieler sieht

23.12.2026. **Vorschrift:** `m1-sperre.sh node tools/mess/strecken.mjs --spieler --port <port> --strecke <ort> --laeufe 2`. Das ist Google Chrome im sichtbaren Fenster mit Bildschirmtakt,
1440 × 900 bei Dichte 2, ohne Sonderschalter. Es zählt das **Mittel** in B/s und p95; der Median springt mit dem Takt zwischen 60, 30 und 20 B/s. Alt und neu laufen im selben Bau im Wechsel,
Fremdlast und Strom stehen in der Zeile. Wird das Fenster verdeckt, bricht der Lauf ab. Über 55 B/s zusätzlich ohne Takt messen, weil der Bildschirm bei 60 deckelt.

**Es gibt keine Regelung, die uns Leistung kostet.** Direkt nach schwerer Last sah das Dorf eine halbe Sekunde lang nach 15 statt 24 ms je Bild aus. Fertig wurde in dieser Zeit kein Bild mehr als sonst
(Dorf, ohne Fenster und Takt, je halbe Sekunde):

| | ms je Bild laut Skript | Grafikzeit je Bild | wartende Bilder | fertige Bilder je s | Auslastung |
|---|---:|---:|---:|---:|---:|
| Dauerlast | 24,8 bis 25,3 | 46,9 | 29 bis 30 | 39 bis 40 | 100 % |
| erste 0,5 s nach Last | **16,2** | 46,9 | 18 → 30 | **38** | 100 % |
| danach | 25,1 | 46,9 | 30 | 40 | 100 % |

Ohne Bildschirmtakt stapelt der Browser bis zu 30 fertig beauftragte Bilder. Schwere Bilder passen weniger hinein; werden sie wieder leicht, füllt das Skript den Stapel schnell auf. Gemessen wurde
das Beauftragen, nicht das Fertigwerden. (Die Grafikzeiten zweier Bilder überlappen sich, deshalb 47 ms bei 25 ms Abstand.)

| Dauerlast, ms je Bild | ohne Fenster, ohne Takt | Fenster, ohne Takt | Fenster, mit Takt | **Chrome, Fenster, mit Takt** |
|---|---:|---:|---:|---:|
| Dorf | 25 bis 26 | 24,9 | 26 bis 27 | **24,9** |
| Felsmulde | 33 bis 35 | 34 | 36 bis 37 | **32,3** |
| wartende Bilder | 30 | nicht gezählt | 4 bis 5 | 4 bis 5 |
| Skript je Bild, Dorf und Mulde | nur Warten | nur Warten | 6 und 8 | **5 und 6** |

- **Ein Spieler bekommt dasselbe, was wir messen:** im Stand rund 40 B/s im Dorf und 31 an der Felsmulde. Die alten Dauerlast-Werte ohne Fenster bleiben brauchbar.
- **Das Skript bremst nicht.** Es braucht 5 bis 6 ms. Die Spalte „CPU ms“ früherer Läufe war fast nur Warten auf die Grafikkarte. Bis 100 B/s zählt also allein die Grafikarbeit: im Dorf 25 auf 10 ms, an der
  Felsmulde 32 auf 10 ms.
- **Nebenbefund:** Mit Takt liegen 4 bis 5 Bilder im Stapel. Eine Eingabe erscheint damit grob 0,1 Sekunden später (Dorf 100 bis 125 ms, Mulde 130 bis 160 ms, gerechnet, nicht gemessen).
- **Ungültig:** Vergleiche aus der ersten halben Sekunde nach Last. Das betrifft die Zeittabelle zu D738.
- **Unsicher:** der Paarvergleich am Boden (Tabellen zu D732 und D728). Er verwarf nach jedem Umschalten 8 Bilder und zählte dann 20, ohne Takt können aber bis zu 30 Bilder warten. Teile der Zeiten gehören
  dann zum vorigen Fall, und ein Gewinn fällt zu klein aus. Das Werkzeug verwirft jetzt 36 Bilder, mit `--spieler` 8. Die Fälle werden wiederholt.

**Ortstabelle nach dieser Vorschrift** (Stand `d1da160`, 23.12.2026, 10:23 bis 11:28 Uhr, im Gang, je zwei Läufe, Akku 80 %, 60 W). 100 B/s heißt 10 ms je Bild:

| Ort | Mittel B/s | ms je Bild | p95 ms | Bilder > 50 ms | längstes Bild ms | Skript ms | nötig bis 10 ms | Fremdlast |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Dorf | 36,8 / 37,0 | 27,1 | 34,9 | 1 / 1 | 100 | 6 | −63 % | 42 / 33 % |
| Felsmulde (Stück) | 34,4 / 36,3 | 28,3 | 34,9 | 7 / 0 | 417 | 7 | −65 % | 32 / 40 % |
| Talweg | 32,0 / 32,2 | 31,2 | 35,2 | 7 / 4 | 52 | 5 | −68 % | 83 / 74 % |
| Fahlmoos | 31,3 / 32,4 | 31,4 | 48,0 / 35,0 | 13 / 3 | 184 | 7 | −68 % | 58 / 49 % |
| Bach (Stück) | 28,0 / 29,1 | 35,0 | 50,2 | 40 / 28 | 52 | 7 | −71 % | 35 / 18 % |
| Hof | 28,0 / 28,9 | 35,1 | 50,2 | 41 / 25 | 250 | 6 | −72 % | 60 / 57 % |
| Wehr | 27,8 / 27,8 | 36,0 | 50,2 | 31 / 32 | 433 | 6 | −72 % | 61 / 72 % |
| Weg zur Mulde (Stück) | 26,5 / 27,0 | 37,4 | 50,9 | 57 / 49 | 52 | 7 | −73 % | 49 / 32 % |

Die Felsmulde hin und her hat noch keinen gültigen Wert: Lauf 1 kam auf 22,2 B/s mit einem Bild von 750 ms (Skript 13 statt 7 ms, 56 % Fremdlast), Lauf 2 blieb bei −796/605 stehen.
Die alte Muldenstrecke begann bei −814/597, dort steht seit D945 fester Fels; sie beginnt jetzt bei −808/601. Auch `stueck-mulde` blieb in 2 von 18 Läufen stehen, beide Male bei −789,5/585; das
Werkzeug legt bei einem Abbruch jetzt ein Bild ab.

**Frühere Ansätze nach dieser Vorschrift nachgemessen** (23.12.2026, Stand `d1da160`, im Gang, je zwei Läufe im Wechsel, 60 W, Fremdlast 17 bis 68 %). Mittlere Bildzeit in ms und Abstand zur Basis
aus derselben Reihe; zwei gleiche Läufe weichen bis 2,5 ms voneinander ab:

| Ansatz | Felsmulde: Basis → neu | Weg: Basis → neu | Urteil |
|---|---:|---:|---|
| Teilsicht (D730) | 28,6 → 29,4 (+0,8) | 37,4 → 38,0 (+0,6) | kein Gewinn, bleibt aus |
| Boden zuletzt (D738) | 28,6 → 27,6 (−1,0; ein Lauf) | 37,4 → 36,5 (−0,9) | klein, innerhalb der Streuung |
| Hochskalierung 80 % (D734) | 28,1 → 27,5 (−0,6; ein Lauf) | 37,4 → 37,3 (0,0) | kein Gewinn |
| Hochskalierung 70 % (D734) | 28,1 → 24,6 (−3,4) | 37,4 → 33,8 (−3,6) | 10 bis 12 %, halb so viele Bildpunkte |

Der Schluss „der größere Teil hängt nicht an der Auflösung“ war falsch, siehe D1063: Rund 80 % hängen an den Bildpunkten. Die Verrechnung auf volle Größe kostet den Gewinn wieder.
Die Bildrate schwankt mit dem Bildschirmtakt zwischen 16,7, 33,3 und 50 ms, daher stehen p95 und Median auf diesen Stufen.

**Netzteil, Akku, Fenster** (Median unter Dauerlast in ms, derselbe Bau, Arbeitsstand kurz vor `3fef48a`, im Stand):

| | 20 W, 6–9 % | 60 W, 36–40 % | 60 W, 68–71 % | 60 W, 80 %, ohne Fenster | 60 W, 80 %, sichtbares Fenster |
|---|---:|---:|---:|---:|---:|
| Fremdlast (über 1 Minute) | unbekannt | 5 bis 9 | 29 bis 43 | 17 | 28 |
| Dorf | 32,6 | 24,4 / 24,1 | 27,0 / 26,8 | 26,4 | 26,5 |
| Weg | 61,1 | 51,3 / 50,7 | 58,3 / 58,7 | 55,3 | 52,9 |
| Felsmulde | – | – | – | 39,3 | 38,6 |

- **Netzteil:** 20 W haben wahrscheinlich gebremst, Dorf 17 bis 26 %, Weg 4 bis 17 %. Ein Teil davon kann Fremdlast sein, sie wurde beim Lauf mit 20 W nicht mitgeschrieben.
- **Akkustand und fehlendes Fenster:** kein Einfluss erkennbar. **Fremdlast:** kostet zwischen den 60-W-Läufen 11 % im Dorf und 14 % am Weg.

### Erster Befund und Gegenlauf (Deutung überholt)

Befund vom 23.12.2026. Das Messgerät (MacBook Pro 13, M1) hängt an einem Netzteil mit 20 W, der Akku steht laut Systemprotokoll seit mindestens 22.12., 18:23 Uhr, bei 6 bis 10 % und
lädt kaum. Im Stand, ungedeckelt, Mittel je halbe Sekunde in ms:

| Abschnitt | Dorf | Weg zur Mulde |
|---|---|---|
| ruhig | 26 → 32 (steigend) | 58 bis 60 |
| doppelt gezeichnet, zuerst \| nach 1 bis 1,5 s | 54 bis 65 \| 32 | 88 bis 97 \| 60 |
| wieder einfach, erste Sekunde \| danach | 20 bis 30 \| 33 | 38 bis 41 \| 58 |
| ein Rechenkern dreht mit; Skript +6 ms | 33; 33 | 63; 61 |

Doppelte Arbeit dauert nach gut einer Sekunde kaum länger als einfache, und direkt danach ist die einfache Szene für etwa eine Sekunde um rund ein Drittel schneller. Die Bildzeit folgt unter
Dauerlast also einer Leistungsregelung und nicht der Arbeit. Mehr Skriptzeit ändert nichts.

**Gegenlauf mit 60 W** (23.12.2026, 8:46 bis 8:51 Uhr, Akku 36 bis 40 % und ladend, derselbe Bau und dasselbe Skript, zwei Läufe; Median in ms, in Klammern die Spanne der halben Sekunden):

| | Dorf, Dauerlast | Dorf, erste 0,5 s nach Zusatzlast | Weg, Dauerlast | Weg, erste 0,5 s nach Zusatzlast |
|---|---:|---:|---:|---:|
| 20 W, Akku 6 bis 9 % | 32,6 (25,9–34,4) | 19,8 / 19,5 | 61,1 (57,8–64,8) | 37,9 / 42,2 |
| 60 W, Lauf 1 | 24,4 (23,8–25,2) | 15,8 / 15,2 | 51,3 (49,8–56,9) | 34,1 / 36,0 |
| 60 W, Lauf 2 | 24,1 (23,4–25,6) | 15,4 / 15,4 | 50,7 (49,3–58,2) | 34,7 / 34,1 |

- **Der Strom erklärt nur einen Teil.** Unter Dauerlast ist das Dorf 26 % und der Weg 17 % schneller. Der Abstand zwischen Dauerlast und kurzer Spitze ist fast gleich geblieben: im Dorf
  Faktor 1,66 statt heute 1,57, am Weg 1,53 statt 1,47. Etwas regelt die Leistung also weiter herunter.
- **Netzteil oder Akku: nicht getrennt.** Der Akku stand beim Gegenlauf schon bei 36 %, beides hatte sich geändert. Auch die Fremdlast ist kein sauberer Vergleich: 5 bis 6 über eine Minute zu Beginn
  der Läufe, vor Lauf 1 rechneten die Claude-App und die Fotoanalyse; beim Lauf mit 20 W wurde sie nicht mitgeschrieben. Die beiden Läufe mit 60 W stimmen auf 2 % überein.
- **Nächster Verdacht:** der Browser ohne Fenster oder die Taktregelung der Grafikeinheit. Das zeigt der Lauf mit `--fenster`.

- **Folge:** Die Bildzeiten seit dem 22.12. abends sind zu hoch, und eine Ersparnis kann darin verschwinden. Das betrifft auch Aussagen wie „kein Gewinn“ zu D730, zu D735–D737 und
  zu Schatten und Bäumen am Weg. Gezählte Aufrufe, Dreiecke und Bildvergleiche bleiben gültig.
- **Vermutung, nicht bewiesen:** Netzteil und leerer Akku begrenzen die Leistung. Hitze meldet das System nicht, der Stromsparmodus ist aus. Beweis wäre derselbe Lauf mit starkem Netzteil
  und geladenem Akku. Nicht ausgeschlossen ist, dass macOS den Messbrowser ohne Fenster langsamer laufen lässt.
- **Bis dahin** (Leitung, 23.12.2026): keine Vorgabe und kein Verwerfen allein nach Bildzeit, auch nicht nach früheren „kein Gewinn“-Ergebnissen seit dem 22.12. mittags. Zählungen,
  Bildvergleiche und Umbauten laufen weiter.
- **Werkzeuge:** Jedes Messwerkzeug über `tools/mess/pw.mjs` nennt beim Start Akkustand und Netzteil und warnt unter 50 % Akku oder unter 60 W; `strecken.mjs` schreibt beides in jede Zeile.
  Drosselprobe: `m1-sperre.sh node tools/mess/takt.mjs --port <port>`, mit `--fenster` im sichtbaren Browser.

## D738 — Boden zuletzt zeichnen: gleiches Bild, kein belegter Gewinn

23.12.2026, Schalter `?bodenspaet=2`, Vorgabe aus. three sortiert undurchsichtige Netze nach Material und nicht nach Nähe; der teure Boden (Felsmulde 15 ms) wird deshalb auch dort
gerechnet, wo später Laub und Figuren davor stehen. Mit dem Schalter schreibt der Boden zuerst nur seine Tiefe und wird als Letztes gefärbt.

**Bild:** praktisch gleich. An der Felsmulde höchstens 0,001 % der Bildpunkte über 4 von 255, größte Abweichung 45 im Schwenk; Weg, Bach und Dorf 8 bis 12.

**Die folgenden Zeiten sind ungültig (D1061):** Sie stammen aus der ersten halben Sekunde nach Vorlast, dort misst man das Beauftragen und nicht das Fertigwerden. Neu messen.

**Zeit** (Akku 9 %, Netzteil 20 W; jeweils in den ersten 0,45 s nach 2 s Vorlast, vier Durchgänge im Wechsel, Median und Spanne in ms; „Kopie“ ist der alte Stand ein zweites Mal und
zeigt das Rauschen):

| Ort | alt | Boden zuletzt | Kopie |
|---|---:|---:|---:|
| Weg | 35,9 (32,9–38,1) | 35,0 (30,3–35,4) | 35,5 (34,5–35,7) |
| Bach | 22,1 (20,6–26,3) | 22,3 (20,9–24,7) | 23,9 (21,0–25,4) |
| Felsmulde | 23,7 (23,1–24,3) | 23,6 (22,7–25,5) | 23,7 (23,4–24,9) |

**Nachgemessen im Gang (D1061):** Felsmulde −1,0 ms, Weg −0,9 ms, beides innerhalb der Streuung. Ein Lauf unter Dauerlast ohne Takt entscheidet; bis dahin bleibt der Schalter aus.

## D739 — Kantenglättung im Vergleich

23.12.2026. **Am Code bestätigt:** `MSAA` in `src/world/echt.ts` ist ohne `?echt=1` null, TAA ist aus. Das Spiel zeichnet in ein Ziel ohne Mehrfachabtastung, jede Kante steht als Treppe im Bild.
Haar (D760), Gras und einige Büsche verlangen zwar Kantendeckung (alpha-to-coverage), die gibt es aber nur mit MSAA. An 18 von 30 ausgestanzten Materialien im Dorf fehlte sie ganz.

`?kanten=` schaltet zum Vergleich, mit Komma kombinierbar, Vorgabe aus: `msaa2`, `msaa4` (Deckung an allen ausgestanzten Karten, um die Schwelle zentriert wie D300), `smaa` (glättet das
fertige Bild), `taa` (Verlauf aus D721 in voller Auflösung).

**Flimmern**, Schwenk an der Felsmulde (`strecken.mjs --flimmer`): mittlere Abweichung der Helligkeit von Bild zu Bild und Anteil der Punkte über 24 von 255. Ein Lauf je Verfahren.

| Verfahren | 0,1° je Bild | 0,4° je Bild | Kanten und Haar im Bild |
|---|---:|---:|---|
| heute | 3,83 / 0,90 % | 4,75 / 1,36 % | Treppen, Haar gezackt |
| MSAA 2× | 3,89 / 0,83 % | 4,69 / 1,06 % | Treppen halb so grob |
| MSAA 4× | 3,77 / 0,54 % | 4,59 / 0,81 % | glatt, Haarspitzen am saubersten, scharf |
| SMAA | 3,76 / 0,66 % | 4,51 / 0,84 % | glatt, scharf; einzelne Haarpunkte bleiben |
| MSAA 2× + SMAA | 3,84 / 0,61 % | 4,50 / 0,68 % | glatt, scharf |
| TAA | 1,59 / 0,00 % | 1,92 / 0,00 % | an Boden und Spielfigur gut; Haar und Stoff der Magd verwischen schon im Stand |

TAA beruhigt als einziges Verfahren das Bodenmuster. Es kennt aber nur die Bewegung der Kamera und der Spielfigur; Bewohner, Tiere und Gegner ziehen nach. Dafür bräuchte jede Figur einen
Bewegungspuffer.

**Haar aus der Nähe** (gemessen von `figuren`, 23.12.2026, Bach, `?heldfein=1`, Anteil springender Bildpunkte am Kopf bei langsam wandernder Kamera, ohne / SMAA / MSAA 4×): Magd 2,85 / 1,48 / 0,39 %,
Bursche 1,59 / 1,41 / 1,11 %, Alte 0,18 / 0,07 / 0,06 %. Bildzeit vor der Magd, ohne Bildschirmtakt, Mittel der Mediane aus zwei Läufen: 15,85 / 17,15 / 19,80 ms.

**Bildzeit im Gang** (D1061, 23.12.2026, je zwei Läufe, mittlere Bildzeit in ms):

| | aus | SMAA | MSAA 4× |
|---|---:|---:|---:|
| Dorf | 30,3 / 27,8 | 38,2 / 33,4 (+6,8) | 36,1 / 39,0 (+8,5) |
| Felsmulde | 27,8 / 28,1 | 32,6 / 32,9 (+4,8) | 38,5 / 36,4 (+9,5) |

Lauf 1 im Dorf ist unsicher: 68 % Fremdlast bei der Basis, ein Bild von 531 ms bei SMAA. Die Aufschläge sind viel größer als an der Magd (1,3 und 4 ms). Mit Bildschirmtakt rückt ein Bild knapp über
33 ms gleich auf 50 ms, das kann den Aufschlag vergrößern; der Vergleich ohne Takt steht aus. SMAA lief hier noch mit Zwischenbildern in 16 Bit je Kanal, jetzt sind es 8.

**Empfehlung:** noch keine. Beide Verfahren kosten im Gang mehr, als die nächsten Einsparungen bringen. SMAA kostet eine Kopie des Bilds und drei Durchgänge, unabhängig von der Szene; MSAA 4× kostete an der
Felsmulde früher 4 B/s (D450, bei 1920 × 1080). Bilder: `.cache/bilder/D739-kanten/` (`lupe.png`, `lupe-mulde.jpg`, `bogen-*`). Es sind verschiedene Seitenaufrufe, Haltung und Wind stimmen nicht überein.

## D1060 — Schatten bis an die Sohle

23.12.2026. Unter Magd und Spielfigur begann der Schatten erst 0,2 bis 0,4 m hinter dem Fuß. Es sind zwei Ursachen, und jede allein lässt die Lücke stehen:

| Probe an der Magd, Sonne 49,5° | Schatten an der Sohle? |
|---|---|
| alt: Karte 24 cm je Bildpunkt, Tiefenversatz 0,56 m | nein |
| nur Tiefenversatz 0,04 m | nein, das schmale Bein trifft kaum eine Pixelmitte |
| nur feine Karte, 4 cm je Bildpunkt | nein, der Versatz schluckt alles unter rund 0,4 m Höhe |
| feine Karte und Versatz 0,04 m (Referenz) | ja, scharf |
| **neu:** Figur in der Karte 0,12 m breiter und 0,5 m näher am Licht | ja, weich |

Die feine Karte reicht nur 40 m weit, und den Versatz braucht das Gelände gegen Streifen. Deshalb ändert `src/world/figurschatten.ts` nur Netze mit Skelett, und nur in der Schattenkarte.
Programme für Gelände, Wände und Pflanzen bleiben Wort für Wort gleich, neue Streifen können dort nicht entstehen. Kein weiterer Durchgang, keine weitere Textur.

- **Abweichung (D398):** Der Schatten der Figur ist rundum 12 cm breiter als in Wirklichkeit. Im weichen Rand der Karte (rund 0,7 m) fällt das kaum auf.
- **Nicht belegt:** der Wolf. Er steht an der Mulde im Baumschatten. Waffen und Eimer ohne Skelett werfen wie bisher.
- Vergleich alt, neu, Referenz bei gleicher Kamera: `.cache/bilder/D1060/uebersicht.jpg`.

## D1066 — Hochrechnen, schärfer und ruhiger
24.12.2026. Frage der Leitung: Verblassen am Weg Sträucher und Stiele, wenn kleiner gerechnet wird (D1065)? Gemessen gegen eine
Referenz mit vielfacher Abtastung bei angehaltenem Wind. „Feine Stellen“ ist der verbliebene Kontrast, 1 = wie die Referenz.
„Abstand“ ist der mittlere Farbabstand in Stufen von 255.

| Ort | Kantenlänge | feine Stellen im Stand | bei 0,1° Schwenk je Bild | Abstand |
|---|---|---:|---:|---:|
| Weg | 100 % | 1,05 | 1,05 | 3,03 |
| Weg | 70 %, neu | 0,94 | 0,89 | 3,85 |
| Weg | 50 %, neu | 0,84 | 0,78 | 4,30 |
| Felsmulde | 100 % | 1,07 | – | 2,4 |
| Felsmulde | 70 %, neu | 1,02 | 0,99 | 3,41 |

- `?mipversatz=.7` liest Texturen eine Stufe schärfer, passend zur Ausgabe statt zum kleinen Bild. `?hoch=alt` zeigt die Gewichte davor.
- 50 % ist am Weg verworfen. Bei 0,4° Schwenk je Bild zeigt 70 % in der Felsmulde mehr Raster als 100 % (1,07 gegen 0,60). Das klärt erst der Film.
- Offen: Tempo bei 70 %, Film. Vorgabe bleibt 100 %.

## D1067 — Programmwache und Ladebild
24.12.2026. Beim ersten Start nach einer neuen Fassung übersetzt der Treiber jeden Shader neu, 250 bis 350 ms je Stück, und zwar in
dem Bild, in dem das Ding zum ersten Mal zu sehen ist. `node tools/mess/strecken.mjs --spieler --kalt --ruckler <ordner>` stellt das bei
jedem Lauf nach und ordnet jedes lange Bild seiner Ursache zu.

Die Wache (`src/world/programmwache.ts`) lässt neue Shader im Hintergrund übersetzen, lädt je Bild eine Textur hoch und zeigt das Netz
erst danach. Was einmal zu sehen war, verschwindet nie wieder. Beim Laden wartet der Vorlauf auf alle Programme.

| Felsmulde, Kaltstart, je **ein** Lauf | ohne | mit Wache und Ladebild |
|---|---:|---:|
| Ladezeit | 29,2 s | 23,1 s |
| Bilder über 90 ms | 7 | 2 |
| längstes Bild | 667 ms | 182 ms |
| unterwegs übersetzte Programme | 5 | 0 |
| näher als 30 m neu im Bild | 10 | 10 |
| Rechenzeit der CPU je Bild | 8,0 ms | 10,0 ms |

- Kein Netz wartete unterwegs auf die Wache. Was nah neu erscheint, erscheint auch ohne sie.
- Der Mehraufwand der CPU ist seitdem im Einzeltest halbiert (0,58 → 0,30 ms bei 8.400 Objekten), im Spiel nicht nachgemessen.
- Zwei Ruckler bleiben, bei x −766,7 (183 ms) und −796,5 (149 ms). In beiden arbeitet nur der Grafikprozess des Browsers. Ursache offen.
- `programmwache.bedienbar` lässt sie hinter einem offenen Fenster in kleinen Schritten arbeiten, `aufbauLaeuft()` sagt, ob die Szene noch Bilder braucht.
  Beides ist nur ohne Browser getestet.
- Vorgabe aus (`?programmwache=1`, `?ladebild=1`), bis acht Läufe je Fassung, der Film und der Eintritt in ein neues Gebiet vorliegen.
- Die Wache prüft zuerst, ob eine Textur auf der Karte liegt, und fragt erst dann nach dem Bild. Sonst entpackt der Speicherumbau der Cloud (D1109) freigegebene Bilder neu.

## D1068 — Klarer Mittag
24.12.2026. `mittag` erbte Horizont, Nebel und Himmelslicht vom Goldnebel der Zielbilder, also von dichtem Rauch. `?klarluft=1` rechnet
sie mit `rechneHimmel` für klare Luft (Dunstdicke 0,12, Sonne 42,3° hoch), im Maßstab der freigegebenen Sonne um 9:20. Die Werte stehen fest in
`stimmung.ts`, `tests/klarluft.test.ts` rechnet sie nach.

| Mittag, Leuchtdichte | heute | klare Luft |
|---|---:|---:|
| Sonne | 4,39 | 4,25 |
| Himmelslicht | 0,61 | 0,80 |
| Horizont | 0,18, gelbbraun | 0,36, leicht bläulich |

- Der Schalter ändert nur den Mittagsschlüssel. 8, 9:20 und 18 Uhr bleiben gleich, dazwischen wird wie bisher gemischt.
- Benannte Abweichung (D398): Wirklich reichte die Sicht über 30 km. Hier verdeckt der Dunst nach 2,4 km den Weltrand.
- Bildpaare: `.cache/bilder/D1068/` und `D1070/` (Fichten am Bach, Wiese über der Felsmulde, Felsmulde, Dorf). Fortsetzung in D1070 und D1071.

### D1070 — Himmelsverlauf und Licht vom Boden
24.12.2026, Teil von `?klarluft=1`. Der Himmel blieb auch weiter oben grau. Ursache war der gemalte Verlauf der Himmelskugel (Wurzel aus der
Höhe), nicht Wolken, Tonwertkurve oder Abgleich. Neu fällt jeder Farbkanal für sich ab, `exp(-k · sin Höhe)` mit k = 6 / 4 / 2,25; der Test
vergleicht mit `rechneHimmel`.

| Farbsättigung über dem Horizont | 5° | 10° | 20° | 45° |
|---|---:|---:|---:|---:|
| gemalter Verlauf | 5 % | 8 % | 13 % | 26 % |
| neu | 11 % | 19 % | 32 % | 41 % |
| gerechnete klare Luft | 12 % | 21 % | 32 % | 43 % |

Das Licht von unten nimmt an, dass ein Viertel des Umkreises in der Sonne liegt und die Wiese 22 % zurückwirft (`#4e5a3d`). Im Kronenschatten
passt das, auf offener Wiese wäre es mehr (Setzung).

### D1071 — Laub lässt Himmelslicht durch
24.12.2026, `?laubhimmel=1`, Vorgabe aus. Der Durchlass zog dem Fülllicht bis zu 45 % ab, gab auf der Rückseite aber nur Sonnenlicht zurück
(Fund von `welt`). Jetzt kommt dort auch das Himmelslicht der Gegenseite an. Leuchtdichte im Bild, Median, Fichten am Bach um 12:29:

| Fassung | Weg | Gras | Figur | Kronen | Kronen fast schwarz (< 0,005) |
|---|---:|---:|---:|---:|---:|
| heute | 0,018 | 0,025 | 0,003 | 0,003 | 67 % |
| klare Luft | 0,028 | 0,039 | 0,004 | 0,004 | 59 % |
| klare Luft und Laubdurchlass | 0,028 | 0,039 | 0,004 | 0,008 | 28 % |

- Um 8, 9:33 und 18 Uhr ändern sich an der Felsmulde höchstens 0,3 % der Bildpunkte um mehr als 8 von 255, an der Wiese 1,6 %. Unter den Fichten
  sind es um 9:33 rund 25 %, dort hellt das Laub auf. Der Wind bewegt sich zwischen den Aufnahmen, die Zahlen sind Obergrenzen.
- Weg und Figur bleiben dunkel. Dort wirken Belichtung und Verdeckung, das folgt als eigenes Paket (D1072).

**Kosten beider Schalter zusammen** (D1061, Mittag, je zwei Läufe im Wechsel, Akku 76 %, CPU zu 24 bis 75 % belegt, dabei 0,8 bis 2,6 GB ausgelagert):

| Strecke | Fassung | Mittel B/s | p95 ms | längstes Bild ms |
|---|---|---:|---:|---:|
| Felsmulde | heute | 35,8 / 33,3 | 34,9 / 35,3 | 67 / 231 |
| Felsmulde | klar | 35,7 / 36,3 | 34,9 / 34,9 | 99 / 117 |
| Bach | heute | 28,8 / 29,6 | 50,0 / 50,0 | 52 / 52 |
| Bach | klar | 29,6 / 29,5 | 49,9 / 49,9 | 52 / 51 |

- Kein messbarer Unterschied. Der zweite Lauf „heute" an der Felsmulde lief unter Fremdlast (75 %) und zählt nur eingeschränkt.
- Abnahme der Felsmulde (D459) vor und nach `laubhimmel`: beide Male bestanden, alle Werte bis auf 0,2 Prozentpunkte gleich.
- Film Felsmulde, 601 Bilder: kein Zittern, größter Helligkeitssprung von Bild zu Bild 1,5 von 255 beim Eintritt unter die Bäume. Die Kamera
  schaut dort nach unten, der Himmel ist kaum im Bild.
- Nicht geprüft: Himmel in Bewegung, Fahlmoos am Mittag, Abgleich mit dem Zielbild bei klarer Luft.

### D1072 — Belichtung im Schatten
24.12.2026, `?schattenblick=1`, Vorgabe aus, wirkt nur zusammen mit `?klarluft=1`. Unter Kronen steigt die Belichtung am klaren Mittag bis
1,4-fach. Gemessen wird an 32 Stellen im Umkreis von 8 m um die Figur in der Schattenkarte der Sonne ([`schattenblick.ts`](../src/scenes/schattenblick.ts)),
nicht im Bild: Blickrichtung, Anzeige und Menü zählen nicht mit, nichts wird von der Grafikkarte zurückgelesen.

- Heller werden dauert rund 2,5 s, dunkler werden unter 1 s. Nach Sprung, Blende und Laden gilt der Wert sofort.
- 9:20, Dämmerung und Nacht behalten Faktor 1, ebenso der Bereich des freigegebenen Ortslichts.
- Gerechnet (`tests/schattenblick.test.ts`): Lichtflecken schwanken um 2,4 %, Lücken von 3 m um 6,6 %.
- Im Browser gesehen (24.12.2026, `zeit=0.53&klarluft=1`, Chromium mit Metal, 1280 × 720), mittlere Helligkeit des Bildes aus/an (0–255):
  Stauwehrbecken (`absetzen=1072,850,180`) 76,8 / 86,5 beim Ankommen; Waldhang am Almsteig (`-1429,-1465`) im Offenen gleich (135,5),
  nach etwa 7 s Gehen in den Schatten 81 / 97, der Anstieg verteilt sich über rund 2 s ohne Sprung; Felsmulde (`-814,597.2,-101`) ohne
  Unterschied (90,5). Bilder `.cache/bilder/D1072/`.
- Bildfehler: Am Almsteig wird mit Schalter auch der ohnehin helle Himmel heller und verliert Zeichnung. An der Felsmulde steht beim
  Ankommen ein handbreites Blatt riesig vor der Kamera und die Figur ist vom Felsen verdeckt, mit und ohne Schalter.
- Nicht geprüft: Film (Bilder nur alle 0,7 s, Flackern dazwischen wäre unsichtbar), Bildzeit. Am Stauwehr verdeckt ab dem vierten Bild
  des Ganges ein Fundstückfenster das Spiel.

## D1283 — Axtmann nur von oben und links
24.12.2026. D1248 hat die Folge von `oben, rechts, oben, links, unten` auf `oben, links, oben, oben, links` geändert. Kampfbot mit beiden
Folgen, 1.000 Kämpfe je Zelle, gleiche Saaten, Klinge, Axt und Speer, allein und mit Wegelagerer; keine Werte geändert.

- Profile, die die Seite lesen (aufmerksam, müde, parierend, parierend mit 30 % falscher Seite): Siege, erlittener Schaden, Dauer und
  Paraden sind in allen Zellen gleich. Im Bot zählt nur, ob die Seite stimmt, nicht welche es ist.
- Wer starr eine Seite deckt (parierend, Zusatz im Messskript), merkt den Unterschied, am stärksten mit dem Speer:

| Speer, Siege % alt → neu | oben | links | rechts |
|---|---:|---:|---:|
| Axtmann allein | 88 → 93 | 72 → 84 | 73 → 38 |
| mit Wegelagerer | 62 → 74 | 34 → 51 | 48 → 14 |

- Mit der Klinge ist es kleiner (rechts mit Wegelagerer 83 → 70, links 68 → 84), mit der Axt bleibt es fast gleich.
- Lesen lohnt kaum mehr als starr oben (Speer allein 96 gegen 93 %).
- Empfehlung: nichts ändern, solange `rechts` und `unten` keine eigenen Clips haben. Mit den Clips wieder alle Seiten aufnehmen.
- Grenze: Der Bot verwechselt keine Animationen. Ob ein Mensch oben und links leichter unterscheidet, muss ein Mensch prüfen.

## D1069 — Rückschritt bei der Magd
24.12.2026, Messfall `gespraechzeit` in `tools/mess/magdprobe.ts`, `klartag`, Median in ms, Hin- und Rückweg im Wechsel.

| Stand | hin | zurück |
|---|---:|---:|
| `644dd0a`, vor der Zusammenführung von `welt` | 12,7 | 12,8 |
| `1c8b619`, danach | 14,3 | 14,5 |
| ohne Steine, Kraut, Farn, Durchlass, Zaun | 13,7 | 13,6 |
| ohne das ganze Bachbett samt Bachplatz | 12,7 | 12,9 |
| ohne feineres Wasserband und neue Shader-Schritte | 14,2 | – |

- Mit Bett steht die Kamera 0,7 m tiefer. Auf gleicher Höhe bleibt der Unterschied (14,4 gegen 12,8), der Blick ist also nicht die Ursache.
- Geändert ist nichts: Die Kosten gehören zu dem, was man dort jetzt sieht.
- Nebenbei geprüft: Alle 17 Figurendateien tragen nach `legeGestaltAn` ein einziges Skelett (`teileKnochenpalette`, D494).

## D1362 — Bildzeit am Staubecken

25.12.2026, M1, Fenster 1440 × 900 bei doppelter Dichte. Gezeichnet wird in **2880 × 1800**, ohne Mehrfachabtastung; eine automatische Auflösung gibt es im Spiel nicht,
für die Messung war nichts zusätzlich festgesetzt. Stand am Wehr, `stimmung=klartag` (Vorgabe seit D754), Echtzeitkampf an. Ungedeckelt im Playwright-Chromium, 50 Bilder verworfen, zweimal 90 gezählt.
Die Zahlen sind deshalb nicht mit der Messvorschrift D1061 (Google Chrome im Bildschirmtakt) zu verrechnen.

**Drei Fassungen vor dem Umbau** (`4947dfe`, **60-W-Netzteil**, drei Läufe mit wechselnder Reihenfolge, Mittel in ms):

| Kamera | heutiges Spiel | nur `?staubecken=1` | dazu `?tierfein=1` |
|---|---:|---:|---:|
| von vorn | 36,7 | 38,6 | 38,1 |
| Spielkamera an der Figur | 37,6 | 40,1 | 38,5 |
| nah am Ufer | 35,6 | 38,5 | 35,9 |
| Südarm | 36,6 | 39,2 | 39,1 |
| frei hinter der Figur | 38,3 | 40,8 | 40,2 |

Schon das heutige Spiel liegt an diesem Ort bei 26 bis 28 B/s. Becken und Tier zusammen kosteten 0,3 bis 2,5 ms.

**Je Durchgang** (beide Schalter, 60 W, jeder Posten viermal im Wechsel weggelassen, Ersparnis in ms; zwei gleiche Bilder streuen um 1 bis 3 ms):

| Weggelassen | Südarm | Spielkamera |
|---|---:|---:|
| Boden | 10,9 | 13,9 |
| Wald (davon nahe Laubkarten 3,6, Laubbäume mittlerer Stufe 2,4 bis 3,1) | 10,2 | 9,0 |
| Nachbearbeitung ohne Komposition (Verdeckung 1,7 bis 1,9, Lichter und Schacht rund 1) | 3,1 | 3,7 |
| Wasserfläche | 2,6 | 3,0 |
| Komposition | 2,5 | 2,6 |
| Wiese | 0,5 | −0,4 |
| Schatten | −0,2 | 0,6 |
| Volumennebel | 0,0 | −0,2 |
| Tier samt Wasser am Tier | 0,2 | 0,2 |

Das Tier kostet im Saldo nichts, weil es Boden und Wald verdeckt. Gar nichts zu zeichnen spart 39 ms: Es ist allein die Grafikkarte.

**Umbau ohne sichtbaren Unterschied (D1360):** Durch das trübe Wasser sieht man den Grund ab 0,6 m Tiefe nicht mehr, gerechnet wurde er trotzdem. Jetzt liegt darunter ein einfarbiger Deckel
([`baender.ts`](../src/world/baender.ts) `baueBeckendeckel`, [`bandmaterial.ts`](../src/world/bandmaterial.ts) `baueDeckelMaterial`), und der Flussvater wird vor dem Boden gezeichnet. Der Deckel bleibt im Bild genau unter
der Wasserfläche und rückt nur in der Tiefe 0,4 m zurück, damit die Wellentäler am Tier frei bleiben. Knapp über dem Spiegel (Auge unter 0,4 m) und von unten ist er nicht da. `?beckendeckel=0` zeigt den alten Weg.
Alt gegen neu im direkten Wechsel, je drei Läufe, **bei 20-W-Netzteil**; der Deckel reichte dabei erst ab 0,8 m Tiefe (45 statt 50 % des Beckens):

| Kamera | beide Schalter vorher | nachher | heutiges Spiel, gleiche Läufe |
|---|---:|---:|---:|
| von vorn | 38,4 / 38,7 / 38,1 | 35,5 / 36,3 / 35,6 | 36,1 / 36,2 |
| Spielkamera an der Figur | 38,5 / 39,0 / 38,1 | 35,9 / 36,2 / 36,1 | 37,0 / 36,9 |
| nah am Ufer | 36,0 / 36,2 / 35,9 | 31,2 / 32,4 / 31,6 | 34,2 / 34,1 |
| Südarm | 39,5 / 39,2 / 39,4 | 36,3 / 36,9 / 36,2 | 35,9 / 35,6 |
| im Kampf | 38,7 / 38,6 / 38,6 | 37,5 / 36,0 / 35,6 | 36,0 / 36,0 |
| frei hinter der Figur | 40,2 / 42,0 / 40,0 | 40,5 / 38,6 / 39,2 | 38,6 / 37,8 |

Gleiches Bild: Uhr angehalten, 32 Ansichten mit und ohne Umbau (Tag, Kampf, nach der Heilung, flach über dem Wasser, unter Wasser, vom Hang, alte Fassung). 30 davon weichen höchstens 1 von 255 ab, eine an 28 Bildpunkten um 2,
eine vom Hang an 3 Bildpunkten um 2 bis 5.

**Mit umgedrehter Vorgabe** (D1361, 26.12.2026, zusammengeführt mit `1b0e4f5`, keine Tier-Schalter in der Adresse, Deckel ab 0,6 m; **20-W-Netzteil**, je drei Läufe im Wechsel):

| Kamera | heutiges Spiel | neue Vorgabe |
|---|---:|---:|
| von vorn | 36,9 / 37,7 / 36,3 | 35,1 / 35,5 / 35,6 |
| Spielkamera an der Figur | 36,8 / 37,8 / 36,9 | 35,8 / 36,2 / 36,8 |
| nah am Ufer | 33,9 / 34,7 / 34,1 | 31,3 / 31,3 / 31,4 |
| Südarm | 35,8 / 35,7 / 35,9 | 36,3 / 36,2 / 36,1 |
| im Kampf | 36,1 / 36,8 / 37,0 | 35,5 / 35,6 / 36,3 |
| frei hinter der Figur | 38,0 / 38,4 / 38,1 | 39,1 / 39,0 / 38,6 |

**Nachgemessen am 60-W-Netzteil** (26.12.2026, D1365, neue Vorgabe gegen `?staubecken=0&tierfein=0`, je zwei Läufe im Wechsel; der erste Lauf der neuen Vorgabe lief bei Last 15,6 an und ist deshalb zu hoch):

| Kamera | alte Fassung | neue Vorgabe |
|---|---:|---:|
| von vorn | 36,7 / 36,9 | 38,9 / 36,1 |
| Spielkamera an der Figur | 37,2 / 37,9 | 39,0 / 36,8 |
| nah am Ufer | 34,2 / 34,6 | 33,5 / 31,8 |
| Südarm | 35,7 / 35,8 | 39,3 / 36,2 |
| im Kampf | 32,3 / 34,0 | 33,7 / 32,1 |
| frei hinter der Figur | 39,5 / 38,8 | 43,5 / 39,5 |

Das sind 25 bis 31 B/s in beiden Fassungen, das stärkere Netzteil ändert daran nichts. Auf der Messstrecke `wehr` (145 m, einfache Dichte) sind es 89,3 B/s neu gegen 88,5 alt.

**Verworfen:** Blattkarten nach allen dichten Flächen zeichnen (−0,4 und +0,5 ms), Boden zuletzt (0,3 und 0,9 ms, wie D738), Deckel bis 0,4 m Tiefe (nur 4 % mehr Fläche, der Grund schiene bis 6 % durch).

**Nur mit sichtbarem Unterschied** (nichts davon umgesetzt; 20 W, zwei Läufe, beide Schalter samt Umbau; Auflösung 1.5x am 26.12.2026 am zusammengeführten Stand mit 25,7 / 25,6 / 22,4 / 25,8 ms wiederholt):

| Stufe | von vorn | Spielkamera | nah am Ufer | Südarm |
|---|---:|---:|---:|---:|
| heute, 2880 × 1800 | 35,8 | 36,1 | 31,7 | 36,5 |
| `?skala=0.7` (2016 × 1260, hochgerechnet) | 34,1 | 32,9 | 27,5 | 34,0 |
| `?skala=0.5` (1440 × 900, hochgerechnet) | 29,0 | 27,5 | 22,3 | 28,3 |
| Auflösung 1.5x (2160 × 1350, Knopf im Menü) | 26,2 | 25,6 | 22,4 | 26,4 |

20 ms (50 B/s) erreicht an diesem Ort keine einzelne Stufe.

**Zweite Runde, 26.12.2026 (D1364):** 20-W-Netzteil, 2880 × 1800, `?staubecken=1&tierfein=1`, Fremdlast 3 bis 11. ms je Bild, zwei Läufe (die 2880er Spalte des zweiten mit dem frühen Ende von unten, das nichts ändert):

| Kamera | 2880 × 1800 | 2560 × 1600 (`?pixel=1.78`) |
|---|---:|---:|
| von vorn | 37,0 / 37,0 | 31,8 / 30,3 |
| Spielkamera | 37,4 / 36,6 | 31,0 / 30,8 |
| nah am Ufer | 32,5 / 32,0 | 26,8 / 26,5 |
| Südarm | 37,5 / 40,3 | 30,1 / 30,2 |
| im Kampf | 33,8 / 35,6 | 29,3 / 28,3 |

Frühes Ende leerer Laubpunkte (`discard; return;`, 138 Programme, in derselben Seite umgeschaltet, sechs bis acht Wechsel je Kamera): von vorn −0,6, Spielkamera 0,1, nah 0,0, Südarm −0,5, im Wald −0,1 und 0,1 ms
gespart. Vier Bildpaare bei angehaltener Uhr ohne jede Abweichung. Kein Gewinn, wieder ausgebaut. Lehre: Seitenläufe nacheinander streuen hier um 3 ms, kleine Ersparnisse nur gepaart in einer Seite messen.

## D1564 — Mittagshimmel

**Rechenvergleich vom 27.12.2026.** [Test](../tests/mittagshimmel.test.ts) für
`/?absetzen=62,228,0&zeit=.5` und `zeit=.4`, jeweils Bestand → `&mittagshimmel=1`.
D758 ergibt 41,09° bzw. 26,53° Sonnenhöhe. Alle Farben unten sind berechnetes sRGB nach
AgX mit Look bei Belichtung 1,95. Y ist die relative Leuchtdichte in linearem RGB nach dieser Kurve.
Wolkenlücken ohne Bloom, Lichtschacht, Verdeckung und Filter der Nachbarpixel. Keine Bildschirmwerte.

**D1561 · Ursache und Luft.** `klartag` und `mittag` erben aus `zielbildfels` den Zenit
`#606e6c` mit weniger Blau als Grün. Der Wurzelverlauf mischt den warmen Horizont `#82755e`
ein, das Dunstband nahe dem Horizont bis zu 85 % `#736a55`. Auf der Kuppel ist der
Szenennebel aus. Bei .5 und 45° Abstand von der Sonne liegt Y vor AgX bei 0,1529 → 0,1965.
Das fehlende Blau steckt bereits im Grundverlauf. Die Tonkurve bleibt gleich.

[Streuung D368](../src/world/atmosphaere.ts) nach Hillaire (2020), *A Scalable and Production Ready Sky
and Atmosphere Rendering Technique*. Rayleigh, Mie mit Cornette-Shanks-Phase, Ozon und angenäherte
Mehrfachstreuung für 680, 550 und 440 nm. Die [Luftwerte](../content/physik.json) stammen aus D1068,
einschließlich der als Trübung verwendeten senkrechten optischen Aerosoldicke 0,12 bei 550 nm.
Das ist eine Setzung für klare Luft. Ångström-Exponent 1,3, Skalenhöhe 1 500 m, Streualbedo 0,97,
Asymmetrieparameter 0,76. Die Tagesgrenzen folgen der Tagundnachtgleiche ohne Refraktion und Berge.
Je 30 Spielminuten weiche Blende innerhalb der geforderten zwei Stunden Abstand sind gesetzt.

**D1562 · Kuppel.** 13 Höhenstrahlen quer zur Sonne liefern je drei RGB-Vektoren.
Die Kuppel wertet die Winkelabhängigkeit im vorhandenen Shader aus. Dabei entfällt die kleine
Azimutabhängigkeit der lokalen Sonnenhöhe entlang des Strahls. 20 Richtungen je Zeit liegen
kanalweise innerhalb 5 % der vollständigen Rechnung D368. Wolken und die übergroße Sonnenscheibe
aus D758 bleiben als Bildgestaltung erhalten. Der künstliche Hof und Gegenlichtzuschlag
weichen der Streuung. Bei .5 liegt die Probe auf 45° Höhe in Sonnenrichtung nur 3,91° neben der Sonne.

| Blick | .5 · Farbe und Y | .4 · Farbe und Y |
|---|---|---|
| Zenit | #839492 0,281 → #7191b5 0,270 | #839492 0,281 → #50719b 0,159 |
| 45° Höhe und 45° Winkelabstand zur Sonne | #8b958f 0,290 → #8da9c6 0,380 | #8b958f 0,290 → #7f99b7 0,307 |
| 45° Höhe in Sonnenrichtung | #ebe6de 0,796 → #f8f9f9 0,945 | #959b94 0,320 → #d5dbe1 0,703 |
| 45° Höhe im Gegenazimut | #8b958f 0,290 → #658ab5 0,244 | #8b958f 0,290 → #567aa5 0,187 |
| Horizont im Gegenazimut | #a1937a 0,299 → #bdc3ca 0,541 | #aa9b81 0,337 → #acb1b7 0,437 |

**D1563 · Licht und Tiefe.** [Himmelslicht](../src/world/mittagshimmel.ts) aus dem
kosinusgewichteten Integral der klaren Kuppel ohne Wolkenabschattung. Direkte Normalbestrahlung
geteilt durch diffuse Horizontalbestrahlung ergibt bei .5 rund 6,79 → 5,36 und bei .4 rund
5,52 → 5,61. Die Tagesfarben werden nach dem Tallicht eingesetzt. Die Bodenhälfte behält
ihre bisherige Rückstrahlung. Setzung für die Waldschatten und die Staffelung nach ADR-0018
ist ein gemeinsamer Maßstab, der mindestens die alte direkte und diffuse Leuchtdichte erhält
und beide im Verhältnis der Dunstaufhellung anhebt. Der Dunst übernimmt den mittleren Farbton
am Horizont ohne Absenkung eines Kanals. D204 verkürzt die reale Sichtweite weiterhin für
die Spielwelt. Die Nebelkurve und ihre Entfernungen bleiben gleich.

Waagerechte Lambert-Fläche mit 18 % Reflexion als neutrale Probe auf Kamerahöhe, regulärer
Geländenebel. Der Test prüft zusätzlich den Übergang in die Fernluft ab 620 m und den
Rot- und Blauanteil relativ zu Grün für eine Probe mit der Halmfarbe aus D1461.

| Zeit und Licht | 50 m | 200 m | 800 m |
|---|---|---|---|
| .5 Schatten | #353b40 0,042 → #42546b 0,086 | #444645 0,060 → #4e5e72 0,108 | #7f7461 0,179 → #81868f 0,237 |
| .5 Sonne | #ab9f91 0,356 → #b3afac 0,433 | #aa9e8f 0,350 → #b2aeab 0,425 | #a29682 0,310 → #a6a5a5 0,378 |
| .4 Schatten | #373d42 0,045 → #344355 0,054 | #4a4b49 0,069 → #48515e 0,081 | #877c66 0,205 → #868381 0,228 |
| .4 Sonne | #938473 0,238 → #938c86 0,265 | #948573 0,242 → #938d87 0,269 | #988a73 0,262 → #98918d 0,290 |

Die Abstände der Y-Werte zwischen den Entfernungen bleiben bei diesen Proben mindestens erhalten.
Für die Bildprüfung am Gerät gleiche Kamera und Ladezeit verwenden, mit der Maus ziehen, mit WASD
in den Schatten gehen und per F3 den Tagesregler über beide Übergänge führen.
