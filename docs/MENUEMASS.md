---
last-reviewed: 2026-12-27
shelf-life-days: 90
---
# Menümaße zu D1609 bis D1620

Die Leitung nimmt jedes Fenster bei gleicher Kamera, gleichem Ladezeitpunkt und gleicher Auswahl auf.
Zum Vergleich dienen die PNG-Dateien unter `docs/bilder/zielbild/` und die unten genannten
Spielbilder. D162 zeigt einen Steg und hat kein entsprechendes Menüfenster.
Zur Schmiede liegt nur ein Spielbild vor. Für Frage und Laden fehlen in `zu-oberflaeche4` die Spielbilder.
Die zehn Tabellen gehören zu den Menüvorlagen. Die Schmiede teilt die Gesprächsspalte mit dem Wirt.

## Aufnahme

- Menü mit `/?oberflaeche=1` über Esc öffnen. Register anklicken, für die Spielstände unter
  Einstellungen weitergehen. Zum Prüfen des Hefts einen Stand mit angenommenem Auftrag wählen.
- Für die Figurenansicht `/?figureneditor=1&held=editor` und Gesicht wählen. Für die Räume
  `/?oberflaeche=1&stube=dorf-wirt`, `/?oberflaeche=1&stube=dorf-schmied` und `/?oberflaeche=1&region=fahlmoos&stube=torfstadel` verwenden.
- Mauszeiger außerhalb der Auswahl ablegen. Bei der Reise Gehen mit der Maus hervorheben, ohne
  zu bestätigen. Die Ladeseite in derselben Phase aufnehmen. Tastenführung und Zusatzzeilen
  anschließend separat prüfen.

## Konstruktive Unterschiede vor der Messung

| Fenster | Unterschied | Grund |
|---|---|---|
| Alle | Jost, gestreckte Versalien und eigene Kulisse | Lokaler Schriftbestand und eigene Zeichnung. Umrisse und Licht bleiben zu prüfen. |
| Beutel | Vorrat, Wirkung und Verfügbarkeit | Tatsächlicher Bestand und Gesundheitszustand. Die Bügelflasche ist eine Sachzeichnung ohne Weltmaßstab, die Masse bleibt aus den Inhaltsdaten. |
| Heft | Kapitel, Textlänge und Status | Bei leerer Seite stehen dort Notizen zu Wetter, Weg und Pegel. Die 14 Blattlagen sind eine grafische Setzung. |
| Karte | Gelände, Höhen, Weg und Markierungen | Maßstäbliche Karte aus Spieldaten. Die Legende erklärt auch Standort und Zuflucht. |
| Ton und Spielstände | Gruppen, Reglerwerte, Platzbilder und Aktionen | Nur wirksame Einstellungen und echte Spielstände. Leere Plätze zeigen die Kulisse ohne fingierte Zeiten. |
| Gespräch und Rast | Raum, Figur, Name, Text und Aktionen | Spielszene und verfügbare Themen. Der Ortszusatz steht bei der Rubrik. |
| Reise und Laden | Reisebedingung, Auswahl und Fortschritt | Keine erfundene Reisedauer. Bleiben behält den sicheren Anfangsfokus. Der Balken folgt den gezählten Arbeitsschritten. |
| Figureneditor | Figurenmodell und weitere Werkzeuge | Die Figur bleibt editierbar. Nahansicht und Feinheiten ergänzen die drei Hauptregler. |

Alle Layoutzahlen sind Setzungen nach den Vorlagen. Eine Einheit entspricht bei 16 zu 9
einem 864stel der Fensterhöhe. Die Breite begrenzt das Raster, kleine Fenster behalten die
kompakte Anordnung. Der Porträtstreifen nutzt einen vertikalen Kamerawinkel von 16° (Setzung).
Die Zeichnungen ändern weder Weltgeometrie noch Kräfte, Kampfwerte oder Inventargewichte.

## Messlauf

```sh
python3 tools/mess/menuemass.py .cache/bilder/menue/zu-oberflaeche4
python3 tools/mess/menuemass.py .cache/bilder/menue/neu --ausgabe docs/MENUEMASS.md
```

Der erste Aufruf schreibt nach stdout. Der zweite erzeugt den Bericht mit allen verfügbaren Paaren neu.
Bei einer Teilprobe etwa `--fenster beutel` anhängen und eine eigene Ausgabedatei wählen.
`--vorlage` baut die leeren Tabellen ohne Bildzugriff. Benötigt werden Python 3 und das lokale Node-Paket
`sharp` aus package.json. Fehlende Bilder bleiben als Lücke sichtbar. Rückgabewert 1 bedeutet fehlende
Eingaben, unklare Masken oder Grenzüberschreitungen. Defekte Dateien brechen den Lauf vor Ausgabe ab.

## Leseschlüssel

- Beide Bilder werden separat mit Lanczos auf 1536 × 864 sRGB gebracht. Nur Aufnahmen im Format 16 zu 9
  verwenden. Die Fenstergeometrie anderer Formate im Original separat prüfen.
- Pro Zelle stehen x,y ab links oben, Breite × Höhe in px, RGB je 0 bis 255 sowie Buchstabenhöhe / Lauf
  in px. Δ ist Ist minus Soll in der Reihenfolge x,y,Breite,Höhe · R,G,B · Höhe in % · Lauf in %.
  Flo setzt am 27.12.2026 höchstens 6 px je Kastenwert, 8 je Kanal und 5 % je Schriftmaß.
- Die Suchräume im [Werkzeug](../tools/mess/menuemass.py) sind Setzungen für beide Bilder.
  Der Kasten folgt den erkannten Pixeln. Die Tonwertgrenzen, vier Pixel Einzug auf dem Band und
  drei Pixel Lückenschluss zwischen Zeilenanteilen sind Setzungen. Band und dunkler Aufdruck
  haben getrennte Masken. Die Registerzeile schließt das Band ein. Die Farbe ist der Kanalmedian,
  bei heller Schrift das 85. und bei dunkler Schrift das 15. Perzentil gegen Kantenglättung.
- Die sichtbare Buchstabenhöhe schließt Umlautpunkte ein. Der Lauf ist die sichtbare Zeilenbreite
  geteilt durch die Zeichenzahl. Für feste Beschriftungen gilt die im Werkzeug geführte Schreibweise
  in Großbuchstaben mitsamt Leerzeichen. Bei variablen Texten dient die Zahl getrennter Gruppen
  der Spaltenprojektion als Näherung. Bei mehreren Zeilen gilt der Median. Zusammenhängende Zeichen,
  abweichende Texte und Umbrüche am Original gegenprüfen. Die Methode ermittelt keine CSS-Abstände.
- Beim Wirt die bildlinke Gesichtshälfte vom Haaransatz bis zum Kinn einschließlich Bart in
  beiden Bildern separat abgrenzen. Die mittlere Helligkeit darf nach Flo höchstens 15 % vom
  Zielwert abweichen. Die Lichtwegprüfung im Raum kann diesen Bildvergleich nicht ersetzen.
- Helligkeitsmasken für Motive erfassen deren sichtbare Fläche. Dunkle Kanten, Glas und Schatten
  erfordern Sichtkontrolle. Bühnen und Personen ohne abgrenzbaren Hintergrund separat im Spiel
  prüfen. Grenzverletzungen bleiben auch bei abweichenden Spieldaten in der Tabelle. Prüfhinweise
  benennen mögliche Gründe, die endgültige Zuordnung erfolgt am Bildpaar.


## Figureneditor

`d1601-figureneditor.png` und `spiel-editor-gesicht.png`

| Element | Soll | Ist | Δ |
|---|---|---|---|
| Überschrift | offen | offen | – |
| Linie | offen | offen | – |
| Registerzeile | offen | offen | – |
| Klebeband | offen | offen | – |
| Vorlage | offen | offen | – |
| Körper | offen | offen | – |
| Gesicht | offen | offen | – |
| Haar | offen | offen | – |
| Haut | offen | offen | – |
| Kleidung | offen | offen | – |
| Name | offen | offen | – |
| Porträtreihe | offen | offen | – |
| Kiefer | offen | offen | – |
| Nase | offen | offen | – |
| Alter | offen | offen | – |
| Kiefer · Linie | offen | offen | – |
| Kiefer · Griff | offen | offen | – |
| Nase · Linie | offen | offen | – |
| Nase · Griff | offen | offen | – |
| Alter · Linie | offen | offen | – |
| Alter · Griff | offen | offen | – |
| Zurück | offen | offen | – |
| Weiter | offen | offen | – |

## Beutel

`d1609-beutel.png` und `spiel-beutel.png`

| Element | Soll | Ist | Δ |
|---|---|---|---|
| Registerzeile | offen | offen | – |
| Klebeband | offen | offen | – |
| Karte | offen | offen | – |
| Beutel | offen | offen | – |
| Heft | offen | offen | – |
| Einstellungen | offen | offen | – |
| Schließen | offen | offen | – |
| Kategorien | offen | offen | – |
| Heilmittel | offen | offen | – |
| Material | offen | offen | – |
| Kleidung | offen | offen | – |
| Fundstücke | offen | offen | – |
| Linie links | offen | offen | – |
| Bildraster | offen | offen | – |
| Auswahl | offen | offen | – |
| Kleine Bügelflasche | offen | offen | – |
| Bügelflasche | offen | offen | – |
| Rubrik | offen | offen | – |
| Überschrift | offen | offen | – |
| Linie rechts | offen | offen | – |
| Textblock | offen | offen | – |
| Trinken | offen | offen | – |

## Einstellungen

`d1609-einstellungen.png` und `spiel-einstellungen.png`

| Element | Soll | Ist | Δ |
|---|---|---|---|
| Registerzeile | offen | offen | – |
| Klebeband | offen | offen | – |
| Karte | offen | offen | – |
| Beutel | offen | offen | – |
| Heft | offen | offen | – |
| Einstellungen | offen | offen | – |
| Schließen | offen | offen | – |
| Kategorien | offen | offen | – |
| Klebeband Gesamtlautstärke | offen | offen | – |
| Gesamtlautstärke | offen | offen | – |
| Effekte | offen | offen | – |
| Umgebung | offen | offen | – |
| Untertitel | offen | offen | – |
| Stumm im Hintergrund | offen | offen | – |
| Gesamt · Linie | offen | offen | – |
| Gesamt · Griff | offen | offen | – |
| Effekte · Linie | offen | offen | – |
| Effekte · Griff | offen | offen | – |
| Umgebung · Linie | offen | offen | – |
| Umgebung · Griff | offen | offen | – |
| Linie 1 | offen | offen | – |
| Linie 2 | offen | offen | – |
| Linie 3 | offen | offen | – |
| Linie 4 | offen | offen | – |
| Linie 5 | offen | offen | – |
| Werte | offen | offen | – |
| Zurücksetzen | offen | offen | – |

## Frage

`d1609-frage.png` und `spiel-frage.png`

| Element | Soll | Ist | Δ |
|---|---|---|---|
| Überschrift | offen | offen | – |
| Linie | offen | offen | – |
| Textblock | offen | offen | – |
| Klebeband | offen | offen | – |
| Gehen | offen | offen | – |
| Bleiben | offen | offen | – |

## Gespraech

`d1609-gespraech.png` und `spiel-wirt.png`

| Element | Soll | Ist | Δ |
|---|---|---|---|
| Überschrift | offen | offen | – |
| Linie | offen | offen | – |
| Gespräch | offen | offen | – |
| Klebeband | offen | offen | – |
| Auftrag | offen | offen | – |
| Hinweis | offen | offen | – |
| Weitere Themen | offen | offen | – |
| Annehmen | offen | offen | – |
| Gehen | offen | offen | – |

## Heft

`d1609-heft.png` und `spiel-heft.png`

| Element | Soll | Ist | Δ |
|---|---|---|---|
| Registerzeile | offen | offen | – |
| Klebeband | offen | offen | – |
| Karte | offen | offen | – |
| Beutel | offen | offen | – |
| Heft | offen | offen | – |
| Einstellungen | offen | offen | – |
| Schließen | offen | offen | – |
| Klebeband links | offen | offen | – |
| Kapitel | offen | offen | – |
| Weitere Kapitel | offen | offen | – |
| Linie links | offen | offen | – |
| Ringheft | offen | offen | – |
| Rubrik | offen | offen | – |
| Überschrift | offen | offen | – |
| Linie rechts | offen | offen | – |
| Textblock | offen | offen | – |

## Karte

`d1609-karte.png` und `spiel-karte.png`

| Element | Soll | Ist | Δ |
|---|---|---|---|
| Registerzeile | offen | offen | – |
| Klebeband | offen | offen | – |
| Karte | offen | offen | – |
| Beutel | offen | offen | – |
| Heft | offen | offen | – |
| Einstellungen | offen | offen | – |
| Schließen | offen | offen | – |
| Kartenblatt | offen | offen | – |
| Rubrik | offen | offen | – |
| Überschrift | offen | offen | – |
| Linie | offen | offen | – |
| Legende | offen | offen | – |

## Laden

`d1609-laden.png` und `spiel-laden.png`

| Element | Soll | Ist | Δ |
|---|---|---|---|
| Pegelstab | offen | offen | – |
| Überschrift | offen | offen | – |
| Ladephase | offen | offen | – |
| Fortschrittslinie | offen | offen | – |

## Rast

`d1609-rast.png` und `spiel-stadel.png`

| Element | Soll | Ist | Δ |
|---|---|---|---|
| Rubrik | offen | offen | – |
| Überschrift | offen | offen | – |
| Linie | offen | offen | – |
| Klebeband | offen | offen | – |
| Rasten | offen | offen | – |
| Bis Morgen warten | offen | offen | – |
| Bis Abend warten | offen | offen | – |
| Hinweis | offen | offen | – |
| Gehen | offen | offen | – |

## Staende

`d1609-staende.png` und `spiel-staende.png`

| Element | Soll | Ist | Δ |
|---|---|---|---|
| Registerzeile | offen | offen | – |
| Klebeband | offen | offen | – |
| Karte | offen | offen | – |
| Beutel | offen | offen | – |
| Heft | offen | offen | – |
| Einstellungen | offen | offen | – |
| Schließen | offen | offen | – |
| Überschrift | offen | offen | – |
| Linie | offen | offen | – |
| Bild 1 | offen | offen | – |
| Bild 2 | offen | offen | – |
| Bild 3 | offen | offen | – |
| Klebeband Platz | offen | offen | – |
| Platz 1 | offen | offen | – |
| Platz 2 | offen | offen | – |
| Platz 3 | offen | offen | – |
| Spielzeiten | offen | offen | – |
| Laden | offen | offen | – |
| Löschen | offen | offen | – |

## Verbliebene Abweichungen

| Fenster | Element | Grund oder Prüfhinweis |
|---|---|---|
| Alle | – | Keine Bildmessung in der Sandbox. Messung und Abnahme bei der Leitung. |
