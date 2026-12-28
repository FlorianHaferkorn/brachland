---
last-reviewed: 2026-12-28
shelf-life-days: 90
owns: *.json
---
# Hausblätter für Blender und das Spiel

| Haus | Blatt |
|---|---|
| Œntal 1018, Reihenende mit Querfirst, Glasachsen und Efeutrieben in lokalen Metern, Werkzeugdaten für [siedlung.py](../../tools/hausbau/siedlung.py) | [Werkstatt](zuschnitte/_INDEX.md) · [siedlung-1018.json](zuschnitte/siedlung-1018.json) |
| Försterhaus mit gemauertem Erdgeschoss, Blockbau und Laube | `foersterhaus.json` |

Werkzeugdaten für [D1720](../../tools/hausbau/_INDEX.md). Alle Längen in m, Winkel in Grad,
Brennweiten in mm. Der First läuft entlang x von 0 bis Länge, die Vorderseite liegt bei y = −Breite/2.
Das Raster gibt die Mittelpunkte der Öffnungen an. Die Tür ersetzt unten ein Fenster.
Obergeschossfenster beginnen und enden auf ganzen Balkenlagen. Die Listen der Fassungen
wiederholen sich in Einbaureihenfolge. Für Falzziegel gibt die Liste stattdessen die Häufigkeiten vor. Die Saat steuert die Abweichungen innerhalb einer Fassung.
Beim Dachflicken stehen zuerst die relativen Koordinaten von der linken Traufkante aus,
danach Breite und Höhe in Pfannen. Der Kamin hat x, y, Breite und Höhe über der Sparrenunterkante.

Die beiden Werte in `laube.zugang` sind die Achsen der Fenstertüren ab der jeweiligen linken
Wandecke, zuerst Süd, dann West. Süd muss auf einer Rasterachse liegen. Die Tiefe reicht von der
Wand bis zur Außenseite der Brüstung. Die freie Breite berücksichtigt auch Bänke und offene Läden.
`rinne.wandabstand` bezeichnet den Abstand zwischen Fallrohrachse und Wand.

`vorplatz.bankachse` misst ab der linken Ecke der Südwand, `stapelachse` ab der Nordwestecke
entlang der Westwand. Die Stapel geben Scheite je Lage und Lagenzahl an. Der Türstapel steht
zwischen Trittstein und nächstem Fensterladen. Die Wurzelpositionen liegen an der Südwand.
Das Blattmaß von 0,07 m folgt [dem Maßstab](../massstab.json) für Efeu. Die übrigen Werte sind
Setzungen nach den Zielbildern. `kameras.detail` gilt bei `--zwei-meter` anstelle von `kameras.nah`.

D1721 · `spiel.name` ist der eindeutige Dateistamm. `region` und `gebaeude` wählen den
Grundriss in der Regionsdatei, `ort` den bestehenden Innenraum und die Eingangsseite.
`fundamentM` reicht unter die Aufstandsfläche, `auslaufM` gibt die Breite der Böschung an.
`stufenM` nennt jeweils Anfang und Ende der beiden Überblendungen in m, nah ab Fassade und fern ab Hausmitte.
Nur für `?musterhaus=2` gelten die Setzungen unter `spiel.hang`. Je waagerechtem Meter fällt
das Zielprofil vor den Auflagern um `gefaelle` m. Der zulässige Höhenunterschied zum Bestand
wächst ab dem Fahrbahnrand um `wegGrenze` m je Meter Abstand. `--spiel` ergänzt `spiel.runde` beim Bau.
`saum` enthält Stückzahlen sowie Abstand und Breite des Pflanzstreifens in m.
`umfeld` gilt ab Spielrunde 3 unter demselben Schalter. Der Radius von 8 m ab der Außenwand
kommt von Flo. Setzungen sind der 1,05 m breite Pfad, 6.000 zusätzliche Grashorste,
96 Stauden und zwei Weinwurzeln mit 0,13 und 0,53 m Abstand von der linken Ecke.
`wuchshoeheM` nennt die Spannweiten der Kartenhöhen und der Höhe des Farnscans über der Wurzel.
`spiel.laubenholz` setzt für Runde 4 die Fuge auf 14 mm und den Stich der Biegelinie auf maximal
18 mm. `fehlstellen` zählt die Felder ab null, zuerst an der Eingangsseite, dann am Giebel.
[Einbau und Prüfung](../../tools/hausbau/_INDEX.md) verwenden dasselbe Blatt.

`oberflaechen` enthält lineare RGB-Faktoren, Sättigungsanteile und die Verteilung der
fünf gemeinsamen Scans aus [Runde 6](../../tools/hausbau/_INDEX.md). `feldM` teilt
jede Wand in Felder mit dem UV-Schritt `versatzM`. `sockelM`, `bankM`, `eckeM`
und `rohrM` begrenzen die jeweiligen Einflüsse. `grund` ist das minimale
Schadensgewicht. `hebung` und `uebergang` beziehen sich auf die normierten Höhen.
`nord` erhält den Moosfarbanteil auf der Rückseite. `reliefM` gibt die optische Tiefe an.
Änderungen erfordern einen Neubau der drei Hausstufen, die Karten bleiben gemeinsam.

Runde 7 · `putz.schaeden` nennt pro Stelle die Wand, die Mitte `ortM` (Längsachse, Höhe),
die volle Breite und Höhe `massM`, die relative Scanvertiefung `staerke` und die Ursache.
Die Achse beginnt am linken Rand des jeweiligen Mauerkörpers in Außenansicht.
West und Ost beginnen um die Mauerstärke hinter der Ecke. Schichtdicken,
Welle, Raster, `bruchrasterM` und `fugeM` sind Meter. Die [Bauprobe](../../tools/hausbau/_INDEX.md)
weist die tatsächlichen Tiefen und den Schutt aus.
