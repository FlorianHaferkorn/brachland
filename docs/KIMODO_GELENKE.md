---
last-reviewed: 2026-12-28
shelf-life-days: 90
---
# Kimodo · Gelenke und Querschnitte, Runde zwölf

Rechenprotokoll vom 28.12.2026 zu D1338 und D1339. Alle Angaben gelten für die Probe `?kimodo=1` am weiblichen Waldläufermodell mit menschlichen Maßen. Die Messung läuft in Node auf der CPU. Sie belegt weder die Wirkung im Film noch die Bildzeit.

## Verfahren

- `node tools/aufnahmeclips.mjs --antritt` und `node tools/aufnahmeclips.mjs --sprung` bauen die beiden Dateien aus lokalen Rohdaten. Die übrigen Clips entstehen beim Aufbau der Kimodo-Bank.
- `node --import tsx tools/kimodowinkel.ts` tastet die Clips mit 60 Hz ab. `--json` liefert die Extremwerte jeder Seite einzeln. Die drei Aufnahmen mit Präfix `Auf_` dienen zum Vergleich. `Kim_RolleSpiel` enthält die geänderte Uhr und den Auftritt. Die vier Körperclips liegen im Mixer unter den Sprung- und Landeübergängen.
- `node --import tsx tests/kimodospiel.test.ts` prüft die unbewaffnete Spielkette einschließlich Übergängen und Stiefelbindung. Die Winkelprobe erfasst 32 Starts, frühes Loslassen, Wenden, Stand, Sprint und Halt, die ebenen Sprünge bis nach der Landung und sieben Rollen mit Richtungswechseln und Hang. Die Waffen- und Kantentests behalten ihre eigenen Prüfungen.
- Die Grenzen sind anatomische Setzungen von Flo vom 27.12.2026. Am Spielrig verläuft die Längsachse entlang +Y. Das Knie beugt um X, die Ellbogenachse ist nach `Auf_Lauf` seitenabhängig um 30° gegen X gedreht. Beide Scharniere zählen ab Streckung. Für Fuß und Ballen gilt die lokale Bindepose. Positive Spitze bedeutet auswärts, positive Fußbeugung Anheben. Die Beinebene ist die Richtung der Querachse des Oberschenkels im Raum der Figur. Während des Rollens einschließlich der letzten zwölf Bilder zum Aufstehen ist sie frei.
- Die Handbeugung und Seitneigung werden nach Abzug der Längsdrehung ausgewertet. Für die gemeinsame Bank gilt der engere Bereich von 35° auch mit den zwei Drehknochen. Sie übernehmen den Drall zu 50 und 100 %. Der Oberarmschritt ist die Drehung um die mitbewegte Längsachse von Bild zu Bild. Ein großer Gesamtwinkel kann über viele Bilder entstehen.
- Die weichen Ränder im Winkelraum schließen mit gleicher Steigung an. Das 60-Hz-Raster prüft die Schritte der diskreten Bewegung. Es liefert keinen Nachweis stetiger Geschwindigkeit zwischen sämtlichen Schlüsseln der Quaternioninterpolation.

## Einzelclips vor und nach der Umrechnung

Grad, beide Seiten zusammen, für die Einzelclips auf eine, für die Spielkette auf zwei Nachkommastellen gerundet. Der Pfeil führt vom Ausgangsstand zur neuen Bank. Ein einzelner Eintrag steht für gleiche gerundete Werte oder für die neu erfassten Körperclips und die fertige Spielrolle.

### Beine und Füße

Ebene, Knie seitlich, Kniedrall und Fuß seitlich sind größte Beträge. Die übrigen Spalten zeigen kleinsten und größten Winkel.

| Clip | Ebene | Knie | Knie seitlich | Kniedrall | Fuß | Fuß seitlich | Spitze | Ballen |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| `Auf_Stand` | 5,7 | 8,8…11,8 | 0 | 1,3 | 0,2…2,3 | 3,7 | −0,5…4,6 | −1,8…−1,6 |
| `Auf_Gang` | 19,2 | 6…64,6 | 0,2 | 10,4 | −18,8…20,6 | 14,8 | −16,9…10,9 | −1,9…40,8 |
| `Auf_Lauf` | 15,2 | 12,6…107,6 | 0,7 | 1,5 | −39,2…21,5 | 3,4 | −15,3…16,5 | −22,8…27,5 |
| `Kim_Anlauf` | 13,8 → 11,8 | 5,5…94,1 | 1,9 → 0 | 1 → 0 | −36,3…34,4 → −36,3…25 | 12,3 → 11,2 | 2,7…21,6 → 2…14,9 | −0,3…25,3 → 1…25,3 |
| `Kim_Auslauf` | 16,8 → 12 | 5,4…89,6 → 5,5…89,6 | 3,2 → 0 | 0,8 → 0 | −37,9…28,2 → −37,9…24,6 | 12,3 → 11,2 | −4,3…28,3 → 0,2…15 | −2,1…21,8 → 0,6…21,8 |
| `Kim_AuslaufR` | 16,8 → 12 | 5,4…89,6 → 5,5…89,6 | 3,2 → 0 | 0,8 → 0 | −37,9…28,2 → −37,9…24,6 | 12,3 → 11,2 | −4,3…28,3 → 0,2…15 | −2,1…21,8 → 0,6…21,8 |
| `Kim_Links` | 38,3 → 12 | 6,6…108,7 → 6,7…108,7 | 1,7 → 0 | 1,8 → 0 | −33,6…32,6 → −33,7…24,9 | 21,9 → 12 | −16,4…30,2 → 0…15 | −1,1…32 → 0,8…32 |
| `Kim_Rechts` | 38,3 → 12 | 6,6…108,7 → 6,7…108,7 | 1,7 → 0 | 1,8 → 0 | −33,6…32,6 → −33,7…24,9 | 21,9 → 12 | −16,4…30,2 → 0…15 | −1,1…32 → 0,8…32 |
| `Kim_Trab` | 6 | 5,4…92,6 → 5,5…92,6 | 1,5 → 0 | 0,8 → 0 | −36,2…30,2 → −36,2…24,8 | 10,2 → 10 | 2,6…19 → 2,4…14,8 | −0,1…35,9 → 1,1…35,9 |
| `Kim_Antritt` | 16,1 → 11,4 | 7,8…94,2 → 7,2…94,2 | 3,1 → 0 | 3,3 → 0 | −23,2…40,1 → −22,1…23,9 | 4,9 → 10,9 | −33,5…15,3 → 0,1…10,1 | −21…26,9 → 0,1…36,5 |
| `Kim_AntrittR` | 16,1 → 11,4 | 7,8…93,9 → 7,2…93,9 | 3,1 → 0 | 3,3 → 0 | −34,3…40,1 → −34,3…23,9 | 4,9 → 10,9 | −33,5…15,3 → 0,1…10,4 | −20,5…26,9 → 0…36,5 |
| `Kim_Lauf` | 14,9 → 11,9 | 12,7…107,4 | 0,7 → 0 | 1,4 → 0 | −38,2…21,3 | 4,4 → 4,3 | −15,1…16,3 → 0…14,6 | −22,5…27,3 → 0…27,3 |
| `Kim_Sprint` | 0 | 25…135,6 | 0 | 0 | −34,3…19,6 | 3,3 | 0,3…3,6 → 1,2…3,6 | −22,5…27,3 → 0…27,3 |
| `Kim_SprungStand` | 8,9 | 17,1…91,7 | 0 | 0,1 → 0 | −22,7…30,5 → −22,7…24,8 | 1,1 | −12,6…15,5 → 0…14,1 | −11,1…21,5 → 0…21,5 |
| `Kim_SprungLangsam` | 10,6 → 10 | 17…75,9 | 0 | 0,1 → 0 | −39,4…34,3 → −39,4…24,9 | 1,1 | −11,4…16,6 → 0…14,4 | −22…24,1 → 0…24,1 |
| `Kim_SprungLauf` | 29,8 → 11,6 | 14,7…134,1 | 0 | 0,1 → 0 | −50,3…43,7 → −49…25 | 1,2 | −6,6…29,7 → 0,2…14,9 | −37,1…36,4 → 0…36,4 |
| `Kim_Rolle` | 163,1 | 21,1…153,2 | 0 | 0,1 → 0 | −67,9…36,8 → −50…25 | 1,1 | −42,5…27 → 0…15 | −42,6…43,9 → 0…43,4 |
| `Kim_Stand` | 4,3 | 14,5…29,2 | 0 | 0,9 → 0 | 2,3…5,8 | 8,2 | 5,6…7,5 → 6,4…7,9 | −1,8…4,3 → 0,6…4,3 |
| `Kim_Bereit` | 5,2 | 30,4…43 | 0 | 0,9 → 0 | 1,5…19,2 | 10,4 → 10,1 | 4,5…8,4 → 5,4…9,3 | −1,8…4,3 → 0,6…4,3 |
| `Koerper_Landung_Hart` | 12 | 26,2…124,8 | 0 | 0 | −0,2…25 | 10,9 | 0 | 1,1 |
| `Koerper_Landung_Weich` | 12 | 26,2…89,4 | 0 | 0 | −0,2…25 | 8,2 | 0 | 1,1 |
| `Koerper_Sprung_Ab` | 12 | 12,4…98 | 0 | 0 | −49,3…20,2 | 6,4 | 0…0,1 | 1,1 |
| `Koerper_Sprung_Flug` | 12 | 76,3…98 | 0 | 0 | −3,9…21,7 | 6,5 | 0 | 1,1 |
| `Kim_RolleSpiel` | 157,6 | 21,1…152,8 | 0 | 0 | −49,9…18,1 | 1 | 0…14,2 | 0…38,6 |

### Arme und Hände

Seitneigung, Unterarmdrall, Ellendrall und Schritt sind größte Beträge. Der Schritt ist in Grad pro 1/60 s angegeben.

| Clip | Hand | Hand seitlich | Unterarmdrall | Ellbogen | Elle seitlich | Ellendrall | Oberarmdrall | Schritt |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| `Auf_Stand` | −2,2…5,9 | 9,5 | 48,4 | 2,6…6,6 | 1,8 | 24,2 | −3…7,7 | 0,2 |
| `Auf_Gang` | −8…8,6 | 9,7 | 46,9 | −3,2…15 | 7,7 | 29,3 | −8,9…12 | 1 |
| `Auf_Lauf` | −0,1…0,2 | 0,1 | 36,3 | 98,1…141,2 | 0,1 | 0,1 | −81,9…78,6 | 2,5 |
| `Kim_Anlauf` | −2,3…5,5 | 9,4 → 8,7 | 45,6 → 34,2 | 4,4…141 → 4,5…141 | 5,3 → 0 | 21,8 → 0 | −67…60,1 → −67,1…60,2 | 1,6 → 1,9 |
| `Kim_Auslauf` | −2,2…5,5 | 9,4 → 8,7 | 45,6 → 34,2 | 4,4…140,8 → 4,5…140,8 | 6,5 → 0 | 21,8 → 0 | −67…59 → −67,1…59 | 1,8 |
| `Kim_AuslaufR` | −2,1…5,5 | 9,4 → 8,7 | 45,6 → 34,2 | 4,4…140,8 → 4,5…140,8 | 5,6 → 0 | 21,8 → 0 | −66,9…59 | 1,7 |
| `Kim_Links` | −16,6…16 → −9,9…9,8 | 25,7 → 10 | 48,1 → 34,2 | 77,8…139,9 → 79…139,9 | 31,5 → 0 | 42,2 → 0 | −63,6…60,2 → −66,1…60,2 | 2 → 2,1 |
| `Kim_Rechts` | −15,8…17 → −9,8…9,9 | 25,4 → 10 | 48,4 → 33,8 | 77,1…138,6 → 78,5…138,6 | 31,5 → 0 | 42,2 → 0 | −67,1…57,8 → −67,2…57,9 | 2 → 2,1 |
| `Kim_Trab` | −0,1…0,2 | 0,1 | 35,8 → 34,2 | 98,9…139 | 0,1 → 0 | 0,1 → 0 | −59,7…59 → −59,8…59 | 1,9 |
| `Kim_Antritt` | −2…0,9 → −0,1…0,2 | 0,4 → 0,1 | 44,4 → 33,7 | 46,1…131,6 | 1,2 → 0 | 1 → 0 | −88,8…97,1 → −88,9…97,1 | 4 → 4,2 |
| `Kim_AntrittR` | −0,9…2 → −0,2…0,1 | 0,4 → 0,1 | 44,4 → 33,6 | 46,1…138,1 | 1,2 → 0 | 1 → 0 | −97,1…88,8 → −97,1…88,9 | 3,7 → 3,9 |
| `Kim_Lauf` | −0,1…0,2 | 0,1 | 36,2 → 34,3 | 98,3…141,2 | 0,1 → 0 | 0,1 → 0 | −67,1…60,4 → −67,2…60,5 | 2,3 |
| `Kim_Sprint` | −0,1…0,2 | 0,1 | 47,4 → 34,3 | 61,9…127,1 → 64,8…121,9 | 33 → 0 | 12,5 → 0 | −62,9…61 → −84,5…87,3 | 3,6 → 4,7 |
| `Kim_SprungStand` | 0 | 0 | 10,4 → 10,6 | 27,1…74,1 | 0,1 → 0 | 0,2 → 0 | −38,4…37,7 → −38,5…37,8 | 4 |
| `Kim_SprungLangsam` | 0 | 0 | 20,8 → 20,9 | 23,4…129,5 | 0,1 → 0 | 0,2 → 0 | −50,2…49,1 → −58,7…49,2 | 7,8 → 7 |
| `Kim_SprungLauf` | 0 | 0 | 29,7 → 29,8 | 28…103,4 | 0,1 → 0 | 0,2 → 0 | −75,7…62,5 → −75,7…62,6 | 8,8 → 7 |
| `Kim_Rolle` | 0 | 0 | 56,9 → 35 | 24,5…119,4 | 0,1 → 0 | 0,2 → 0 | −58,5…58,9 → −58,4…59 | 9,8 → 2,8 |
| `Kim_Stand` | −2…5,5 | 9,4 → 8,7 | 45,1 → 23,8 | 18,8…19,1 → 19,8 | 6,3 → 0 | 21,2 → 0 | −0,4…5 → −16,7…24 | 0 |
| `Kim_Bereit` | −2…5,5 | 9,4 → 8,7 | 45,1 → 23,8 | 18,8…19,1 → 19,8 | 6,3 → 0 | 21,2 → 0 | −0,4…5 → −16,7…24 | 0 |
| `Koerper_Landung_Hart` | 0…10 | 10 | 35 | 1…97,5 | 0 | 0 | −72,2…68,4 | 7 |
| `Koerper_Landung_Weich` | −0,1…10 | 10 | 35 | 1,1…92,1 | 0 | 0 | −64,2…55,1 | 7 |
| `Koerper_Sprung_Ab` | −6,1…7,8 | 10 | 35 | 75,2…109,2 | 0 | 0 | −12,7…9,1 | 1,4 |
| `Koerper_Sprung_Flug` | 0…7,7 | 10 | 35 | 71,7…86 | 0 | 0 | −5…3,3 | 0,3 |
| `Kim_RolleSpiel` | 0 | 0 | 35 | 24,5…119,2 | 0 | 0 | −58,3…36,4 | 6,9 |

## Spielkette vor und nach dem Umbau

Gleiche Ausschnitte im geraden Start aus beiden Lastlagen bis 4,2 und 8,5 m/s, Weiterlaufen, Umkehren und Abbremsen sowie aktive Sprungbilder. Der Start enthält die Übergabe aus dem Stand. In der alten Spielkette lag die Fußkantung bei bis zu 178,41°. Der einzelne Startclip allein erklärt diesen Wert nicht. Beim steil gerichteten Schuh wird die horizontale Projektion des Fußes zu kurz, um zuverlässig die Richtung zu bestimmen. Die Fußsperre nutzt hier die Querachse und prüft nach der Beinkorrektur erneut die Auflage.

| Clip | Ebene | Knie | Knie seitlich | Kniedrall | Fuß | Fuß seitlich | Spitze | Ballen |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| `Stand` | 15,55 → 11,95 | 12,29…25,18 → 12,29…25,66 | 4,45 → 0 | 0,95 → 0 | 2,64…12,17 → 2,65…12,01 | 10,63 → 10,69 | −1,19…8,77 → 2,47…9,07 | −1,78…1,38 → 0,61…1,74 |
| `Start` | 15,63 → 11,7 | 12,91…120,6 → 12,77…117,54 | 2,94 → 0 | 3,96 → 0 | −49,26…36,98 → −8,85…25 | 178,41 → 12 | −71,25…22,92 → 0…11,74 | −0,04…64,99 → 1,09…44,85 |
| `Kim_Lauf` | 14,71 → 11,41 | 16,89…107,03 → 16,63…107,03 | 1,94 → 0 | 1,63 → 0 | −56,91…21,13 → −37,92…21,52 | 166,19 → 10,7 | −25,22…16,49 → 0…14,33 | −22,43…62,18 → 0,15…44,85 |
| `Kim_Auslauf` | 16,99 → 11,8 | 5,46…106,4 → 5,76…105,75 | 9,84 → 0 | 5,78 → 0 | −35,47…27,68 → −35,48…25 | 42,32 → 12 | −8,17…29,8 → 0,01…15 | −10,55…68,13 → 0,17…44,85 |
| `Sprint` | 12,66 → 11,04 | 5,49…141,32 → 5,76…141,31 | 0,35 → 0 | 0,96 → 0 | −61,26…21,98 → −40,69…22,06 | 173,18 → 9,67 | −31,03…9,54 → 0…10,16 | −22,55…86,05 → 0,07…44,85 |
| `Kim_AuslaufR` | 16,99 → 11,8 | 5,47…111,38 → 5,76…111,45 | 9,86 → 0 | 5,8 → 0 | −34,37…27,71 → −34,22…25 | 40,65 → 12 | −13,66…29,83 → 0,01…15 | −20,33…69,07 → 0,15…44,85 |
| `Kim_Trab` | 13,82 → 11,3 | 5,49…86,73 → 5,76…86,74 | 0,6 → 0 | 1,1 → 0 | −42,24…0,02 → −33,18…0,47 | 56,81 → 7,44 | −32,68…12,21 → 0,12…9,41 | −10,23…85,34 → 0,13…42,49 |
| `Kim_Links` | 33,19 → 12 | 10,34…114,31 → 12,5…114,26 | 5,9 → 0 | 2,19 → 0 | −44,92…36,87 → −23,98…25 | 166,75 → 12 | −39,83…42,43 → 0…15 | −6,63…88,08 → 0,17…44,85 |
| `Kim_Rechts` | 33,18 → 12 | 10,15…114,32 → 12,51…114,27 | 6,59 → 0 | 2,3 → 0 | −45,01…36,87 → −23,98…25 | 166,64 → 12 | −38,02…42,44 → 0…15 | −3,71…88,05 → 0,17…44,85 |
| `Standsprung` | 8,78 | 19,25…70,17 → 19,25…69,17 | 0,02 → 0 | 0,07 → 0 | −22,68…25,87 → −22,68…24,13 | 1,04 → 1,03 | −12,49…13,41 → 0,02…13,16 | −10,94…20,46 → 0,03…20,46 |
| `Laufsprung` | 29,7 → 11,59 | 14,93…120,06 | 7,24 → 0 | 2,76 → 0 | −50,07…31,03 → −48,92…25 | 10,94 → 9,46 | −11,09…23,04 → 0,03…14,93 | −36,01…27,96 → 0…29,43 |

| Clip | Hand | Hand seitlich | Unterarmdrall | Ellbogen | Elle seitlich | Ellendrall | Oberarmdrall | Schritt |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| `Stand` | −2,25…5,74 → −2,29…5,78 | 9,91 → 9,18 | 45,69 → 23,84 | 4,39…19,06 → 4,57…19,8 | 6,34 → 0 | 21,85 → 0 | −2,37…7,67 → −16,74…24,08 | 0,01 → 2,24 |
| `Start` | −4,09…5,92 → −2,29…5,7 | 9,6 → 8,81 | 44,89 → 33,66 | 18,87…128,86 → 19,87…128,87 | 6,4 → 0 | 21,19 → 0 | −96,99…96,99 | 6,34 → 4,64 |
| `Kim_Lauf` | −1,28…1,39 → −1,28…1,4 | 3,35 → 3,34 | 36,13 → 34,28 | 97,86…140,98 | 0,13 → 0 | 0,2 → 0 | −71,88…68,2 → −71,92…68,24 | 2,48 → 2,47 |
| `Kim_Auslauf` | −2,73…5,48 → −2,73…5,53 | 10,71 → 9,98 | 45,65 → 34,14 | 4,36…140,74 → 4,53…140,74 | 6,5 → 0 | 21,84 → 0 | −59,67…55,65 → −59,75…55,73 | 1,94 → 2,37 |
| `Sprint` | −1,32…1,28 → −1,93…1,94 | 3,77 → 3,71 | 47,15 → 34,32 | 64,13…138,85 → 66,42…137,82 | 32,13 → 0 | 12,45 → 0 | −71,51…66,45 → −79,71…85,99 | 4,83 → 7,06 |
| `Kim_AuslaufR` | −2,64…5,84 → −2,65…5,66 | 10,01 → 9,36 | 45,69 → 35 | 4,36…138,98 → 4,53…138,98 | 5,63 → 0 | 21,84 → 0 | −60,55…58,9 → −60,63…58,99 | 2,61 → 2,49 |
| `Kim_Trab` | −0,96…0,93 | 2,13 | 27,62 → 27,68 | 111,39…138,86 | 0,08 → 0 | 0,09 → 0 | −65,42…59,76 → −65,5…59,85 | 1,29 |
| `Kim_Links` | −15,78…15,87 → −9,71…10,47 | 25,09 → 12,64 | 47,68 → 34,08 | 77,99…139,88 → 79,13…139,87 | 31,43 → 0 | 42,17 → 0 | −63,47…51,99 → −65,96…54,2 | 3,75 → 4,24 |
| `Kim_Rechts` | −15,64…15,75 → −10,41…9,77 | 25,17 → 12,75 | 48,19 → 30,39 | 77,27…136,2 → 78,51…136,11 | 31,46 → 0 | 42,17 → 0 | −55,82…56,7 → −58,46…56,77 | 3,48 → 4 |
| `Standsprung` | 0 | 0 | 10,44 → 10,6 | 42,61…71,93 | 0,08 → 0 | 0,18 → 0 | −38,15…37,66 → −38,23…37,74 | 0,9 |
| `Laufsprung` | −12,12…0,03 → −1,13…0 | 5,43 → 1,36 | 47,41 → 24,1 | 28,08…133,14 → 28,08…133,42 | 23,35 → 0 | 12,51 → 0 | −83,33…50,81 → −86,04…76,49 | 10,31 → 7,62 |

## Netzbefund

`tools/kimodonetz.ts` schneidet geschlossene Ringe in der Ruhelage. In jedem Bild werden dieselben Punkte auf den verformten Dreieckskanten mitgeführt. Gemessen wird die Fläche des projizierten Rings senkrecht zu seiner mittleren Normalen. Die Werte sind Anteile der jeweiligen Ruhefläche. Die Schnitte sind Stichproben entlang der Gliedmaßen.

| Stelle | Schnitt am Rig | Minimum der neuen Einzelclips |
|---|---|---:|
| Oberarm | 50 % Schulter bis Ellbogen | 87,4 % |
| Unterarm | 25 % und 75 % Ellbogen bis Hand | 96,0 % und 97,6 % |
| Manschette | 93 % Ellbogen bis Hand | 99,2 % |
| Handgelenk | Gelenkmitte im Teilnetz `Kopf` | 98,9 % |
| Knöchel | Gelenkmitte, Winkelhalbierende zwischen Schienbein und Fuß | 91,0 % |
| Schulter | 20 % Schulter bis Ellbogen, 5,32 cm ab Schulter | **29,5 %** |

Die Schulter unterschreitet 75 % schon beim Absenken beider Oberarme aus der Bindepose ins Lot. Am Teilnetz `Female_Ranger_Feet` in `w-waldlaeufer-fein` bleiben dabei links 47,89 % und rechts 47,36 %. Am Ring wirken im Mittel links/rechts 60,25/61,73 % Oberarm, 31,32/29,43 % `spine_03` und 7,83/8,33 % Schlüsselbein. Der Test meldet diese zusätzliche Stelle getrennt. Das Modell und seine Gewichte blieben unverändert.

## Grenzen der Bewegung

Die Aufnahme 104_54 gibt Schrittfolge und Rumpf vor. Für die Fußhaltung zählen Stützphase, Weg und Hub. Beim Laufsprung 49_05 dreht die Beinebene in der Luft mit. Der Oberschenkel weicht gegenüber der BVH um bis zu 12,67° ab. Die Kniewinkel und die Rumpfrichtung der drei Sprungaufnahmen weichen bei der Rückprüfung um weniger als 0,001° ab.

Die Spielregel verlangt 3,8 m in 0,55 s für die Rolle. Der linke Stiefel kommt beim Aufstehen über einen Bogen auf die Sohle. Für das Umsetzen bleiben drei Bilder. Zwischen Bild 28 und 29 verschiebt sich das linke Knie relativ zum Becken um 29,64 cm. Der gesetzte Schwungbogen von 13 cm verhindert dabei einen verfrühten zweiten Ballenkontakt. An weiter aufliegenden Materialpunkten bleiben vorwärts auf ebener Fläche im Mittel 3,19 m/s Schlupf, zuvor 3,24 m/s. Das ist kinematisch vorgegeben und physikalisch nicht als Kraftverlauf abgesichert. Auch die schon bekannten großen Gliedwege am Eintritt und die Bodendurchdringung der Rückenwaffen bestehen fort. Die Kampfwerte sind unverändert.
