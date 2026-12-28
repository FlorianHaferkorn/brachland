---
last-reviewed: 2026-12-28
shelf-life-days: 90
owns: *.py
---
# D1720 · Musterhaus in Blender

| Aufgabe | Einstieg |
|---|---|
| Vier PNG, Laufprotokoll und Netzstatistik erzeugen | `haus.py` |
| Stecken, Wandachsen und Auflager ändern | `bau.py` |
| Wiederholteile und Beschläge bearbeiten | `teile.py` |
| Tragende Wand, Öffnungen und beide Putzlagen bearbeiten | `wand.py` |
| Lokale Netze mit Faserverlauf und Fasen ändern | `netz.py` |
| CC0-Scans, Alterung und Cycles-Knoten prüfen | `stoffe.py` |
| Kontakte, Durchgänge, Schwenkräume und Budgets prüfen | `pruefung.py` und [Gegenprobe](../../tests/hausbau.test.py) |

```sh
python3 -B tests/hausbau.test.py
blender --background --factory-startup --python tools/hausbau/haus.py -- .cache/bilder/D1720/r3
blender --background --factory-startup --python tools/hausbau/haus.py -- .cache/bilder/D1720/r3-detail --zwei-meter
```

Als zweites Argument nach dem Ausgabeordner ist ein weiteres [Hausblatt](../../content/hausblaetter/_INDEX.md) möglich.
Die Tafel zeigt je Teil von links heil, geflickt und kaputt. Der Maßstab wechselt zwischen den Gruppen.
Die Wiese und die Tafel zählen nicht zum Haus. In der Statistik zählen wiederholte Einbauten jedes Mal,
bei den eindeutigen Netzen nur einmal. Nur das Nahnetz kommt in Cycles. Mittel und fern werden separat aufgebaut.

Die Prüfung gilt für die Außenansicht. Sie prüft Kontakt von Baugruppen und deren Auflager am Nahnetz,
keine Festigkeit oder Tragreserven. Die Rohöffnungen dürfen ihre eigenen Ausbauteile enthalten.
Der Schwenkraum umfasst eine halbe Drehung nach außen. Ein abgesackter Laden muss dazu wieder eingehängt werden.
Große Holzkanten sind geometrisch gebrochen, kleine Kanten rundet Cycles in der Beleuchtung.

## Runde 3 am 28.12.2026

Der erste Aufruf erhält die Kameras von Runde 2. Der zweite ersetzt nur die Kamera für `nah.png`.
Er zeigt einen Ausschnitt mit Fensterladen, Putz und Hackstock aus 2 m Abstand zur Südwand.
Jeder Lauf schreibt vier Bilder in einen eigenen Ordner. Der gewählte Kamerastand steht in `info.json`.

| Befund in Runde 2 gegenüber Flos Zielbildern | Änderung für Runde 3 |
|---|---|
| Große dreieckige Putzschäden, hoher dunkler Sockel | Wasserlauf und Abrieb auch zwischen den Rasterpunkten auswerten, die Bruchlinie am Eingang dreifach verfeinern und den Unterputz aufhellen |
| Glatte Bretter und gleiche, auffällig helle Balkenstirnen | Brettfarbe und Normalen aus demselben Ausschnitt des D298-Atlas, Pigmentverluste entlang der Schwundrisse, versetztes Mark und geometrisch gebrochene Hirnkanten |
| Weiße Striche auf den Pfannen | Kalkflächen durch gebrannten Ersatzton ersetzen, Falze am Kopf auslaufen lassen und die Feuchtemaske über Pfannengrenzen fortsetzen |
| Am Giebel fehlen die Ständer des Vorbildes | Drei Ständer auf Steinfüßen unter den Balkenköpfen und zwei Stützen vom Laubenbelag zu den Fußpfetten ergänzen |
| Kahle Wand und fehlendes Brennholz am Eingang | Efeutriebe mit gefalteten Blättern, gespaltener Vorrat am Giebel und neben der Tür, abgetretener Stein und unregelmäßiger Hackstock |

Die Prüfung der Scheite nimmt gleiche Dichte und ruhende Lasten an. Pro Säule muss das Lot des
gemeinsamen Schwerpunkts aller darüberliegenden Scheite durch jede Auflagefläche gehen.
Die Pfannen sind außen modelliert. Ihre nicht sichtbare Unterseite schließt die Schalung ab.
Die Dicke kleiner Lack- und Moosstellen erscheint im Relief. Drei lokale D367-Buchenkarten bilden den
fernen Waldrand im Umgebungslicht. Sie haben keine räumliche Tiefe. 32 Samples und der AgX-Kontrast
sind Setzungen. Die Bildprüfung und der M1-Lauf stehen aus.

## Runde 2 am 28.12.2026

Die drei Hauskameras bleiben für den Vergleich mit Runde 1 gleich. Die Nahkamera erfasst die ganze Bank
und die Tür. Ihre Position liegt 5,85 m vor der Wand. Die geforderte Qualität aus 2 m ist damit noch
nicht belegt. Lange Teile auf der Tafel sind für einen größeren sichtbaren Querschnitt stärker gedreht.

| Befund in Runde 1 gegenüber Flos Zielbildern | Änderung für Runde 2 |
|---|---|
| Große eckige Putzabbrüche | Bruchkanten beider Schichten lokal unterteilen, Kalkreste und kurze Risse an Öffnungsecken ausbilden |
| Gleichförmiges Holz, kreisrunde Balkenenden und geschlossener Lack | Brettabschnitte aus dem lokalen D298-Atlas längs der Faser, ausgeblichene Flächen, radiale Risse im Hirnholz und Lackverluste |
| Dunkle Fensterflächen und flache Beschläge | Sechs einzelne Scheiben je unbeschädigtem Fenster, Gardine an Stange, tiefere Laibung, Niete und getrennte Kloben |
| Starre Decke und quaderförmige Axt | Falten mit Auflagepunkten, Borte und Fransen, geformte Schneide im Hackstock mit Fichtenrinde |
| Schwarze Stellen an der Brüstung und wiederkehrende Löcher im Giebel | Holme und Pfosten getrennt fügen, Giebelriegel hinter abgestoßenen Brettern, Geländer an beiden Enden |

Das Glas hat als Setzung einen Brechungsindex von 1,52. Für den Schattenwurf gehen Lichtstrahlen
näherungsweise gerade durch die parallelen Scheiben. Den fernen Waldrand bildet die lokale Buchenkarte
im Umgebungslicht ab. Sie hat keine räumliche Tiefe. Die Wiese bleibt eine einzelne Fläche mit Kies am Haus.
Die lose untere Bandrolle bleibt in der Ansicht ausgehängt. Die Schließprobe gilt nach dem Wiedereinhängen.
