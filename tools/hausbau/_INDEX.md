---
last-reviewed: 2026-12-28
shelf-life-days: 90
owns: *.py
---
# D1720/D1721 · Musterhaus in Blender und im Spiel

| Aufgabe | Einstieg |
|---|---|
| Vier PNG, Laufprotokoll und Netzstatistik erzeugen | `haus.py` |
| Drei Spielstufen, Masken und Hüllen ausgeben | `spiel.py`, [Exportprobe](../../tests/hausspiel.test.py) und [Einbauprobe](../../tests/hausblatt.test.ts) |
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

## Einbau aus dem Hausblatt am 28.12.2026

```sh
python3 -B tests/hausspiel.test.py
node --import tsx tests/hausblatt.test.ts
blender --background --factory-startup --python tools/hausbau/haus.py -- .cache/hausbau/einbau --spiel public/hausbau
```

Der letzte Aufruf prüft die Auflager und schreibt drei GLB. Die Größen und Netzstatistiken stehen in
`info.json` unter `spiel` und in `log.txt` im ersten Ordner. Ohne `--spiel` bleibt es beim Bildlauf.
Für einen weiteren Bau desselben Typs ein Blatt in `content/hausblaetter/` eintragen und dessen Pfad zwischen
Laufordner und `--spiel` übergeben. Der Dateistamm kommt aus `spiel.name`. Das Spiel lädt je Region
die zugehörigen Blätter. Nur drei passende Stufen mit allen Werkstoffen ersetzen einen Bestand.

Die Lage folgt der langen Grundrissachse, mit der Eingangswand zum Ort. Die Schürze schließt unter
dem Planum, die Böschung schließt außerhalb der Auflager stetig an. Tür und festes Zubehör bleiben
in jeder Ansicht an der Lage des Nahnetzes. Die geschlossene Stube öffnet sich am Tritt mit F.
Die Kollisionshüllen umschließen die festen Teile, auch die Zwischenräume im Holzstoß und unter der Bank.
Für den Bildvergleich im Œntal dient `?musterhaus=1&absetzen=406.65,-808.67,54.77&zeit=0.45`.
Mit `musterhaus=0` bleibt an derselben Stelle der Bestand.

Die Setzungen zur Alterung folgen Flos Zielbildern. Schlagregen trifft mit 1 m Versatz je 2 m Fallhöhe
von der Wetterseite auf die Fassade. Lack löst sich längs der Faser an Kanten, unten und an Befestigungen.
Pfannenreihen weichen um bis zu eine halbe Falzbreite (9 mm) ab. Die Nordfläche hat dreimal so viele
Moospolster wie die Südfläche. Firstziegel stützen sich auf beiden Dachhälften ab. Die Scheite haben
gespaltene Auflagen und einen Rindenbogen. Der Wuchs geht von einem Stock um die Ecke. Cycles nutzt
D272-Graskarten, das Spiel bewegliche Horste und D359-Efeu. Beide nutzen den D229-Farn. Die einzelnen
Pflanzenplätze sind je Verfahren reproduzierbar, in beiden Verfahren unterschiedlich.

Der D298-Atlas bleibt über alle Häuser gleich. Die Grundfarbe liegt in sRGB vor, OpenGL-Normale und
Verdeckung, Rauheit und Metallanteil in linearen Daten. Eckfarben tragen Werkstoff, Schlagregen,
Zuschnitt oder Fensterlicht und Längsposition. Ein R8-Atlas je Haus hält die Fensterbankspuren.
Die Scheiben nähern die Durchsicht ohne Brechung an. D1666 verwendet Dach und Fenster aus der
mittleren Stufe für Regen und Traufkanten. Das Fallrohr endet über dem Fass. Eine Volumenbilanz
für Rinne und Fass ist darin nicht enthalten.

| GLB aus der Exportprobe mit Saat 1720 | Byte | Dreiecke | Aufrufe je Farbpass |
|---|---:|---:|---:|
| nah | 2.340.220 | 57.066 | 3 |
| mittel | 269.872 | 5.982 | 2 |
| fern | 17.808 | 326 | 1 |

In Summe 2.627.900 Byte. Die drei gemeinsamen Karten belegen 3.183.734 Byte, als RGBA8 mit allen
Mipstufen rechnerisch 67.108.860 Byte. Dazu kommen 32.768 Byte je Haus. Der separate Pflanzenbestand
nutzt die Weltkarten. Triebe, Blätter und Grashorste brauchen nah drei weitere Aufrufe, der Farn
eine Variante im bestehenden Weltpuffer. Die Tabelle zählt GLB-Primitiven ohne Schatten und Bewuchs.
Die Übergänge zeichnen zwei Stufen mit komplementären Pixelmasken.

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
