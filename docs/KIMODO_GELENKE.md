---
last-reviewed: 2026-12-29
shelf-life-days: 90
---
# Kimodo · Gelenke und Querschnitte, Runden 12, 21 und 23 bis 27

Rechenprotokoll vom 28.12.2026 zu D1338, D1339 und D1463. Alle Angaben gelten für die Probe `?kimodo=1` am weiblichen Waldläufermodell mit menschlichen Maßen. Die Messung läuft in Node auf der CPU. Sie belegt weder die Wirkung im Film noch die Bildzeit.

## Verfahren

- `node tools/aufnahmeclips.mjs --antritt` und `node tools/aufnahmeclips.mjs --sprung` bauen die beiden Dateien aus lokalen Rohdaten. Die übrigen Clips entstehen beim Aufbau der Kimodo-Bank.
- `node --import tsx tools/kimodowinkel.ts` tastet die Clips mit 60 Hz ab. `--json` liefert die Extremwerte jeder Seite einzeln. Die drei Aufnahmen mit Präfix `Auf_` dienen zum Vergleich. `Kim_RolleSpiel` enthält die geänderte Uhr und den Auftritt. Die vier Körperclips liegen im Mixer unter den Sprung- und Landeübergängen.
- `node --import tsx tests/kimodospiel.test.ts` prüft die unbewaffnete Spielkette einschließlich Übergängen und Stiefelbindung. Die Winkelprobe erfasst 32 Starts, frühes Loslassen, Wenden, Stand, Sprint und Halt, die ebenen Sprünge bis nach der Landung und sieben Rollen mit Richtungswechseln und Hang. Die Waffen- und Kantentests behalten ihre eigenen Prüfungen.
- Die Herkunft der Grenzen steht unter „Messachsen und Vorlagen“. Für unbelegte Werte gilt „Setzung, Auftrag kimodo23, ohne Beleg“. Am Spielrig verläuft die Längsachse entlang +Y. Das Knie beugt um X, die Ellbogenachse ist nach `Auf_Lauf` seitenabhängig um 30° gegen X gedreht. Beide Scharniere zählen ab Streckung. Für Fuß und Ballen gilt die lokale Bindepose. Positive Spitze bedeutet auswärts, positive Fußbeugung Anheben. Die Beinebene ist die Richtung der Querachse des Oberschenkels im Raum der Figur. Während des Rollens einschließlich der letzten zwölf Bilder zum Aufstehen ist sie frei.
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

## Runde 21 am 28.12.2026 · Sprint mit 6,5 m/s

Bei `?kimodo=1` gilt das neue Tempo aus `content/bewegung.json`. Ohne Schalter bleiben 8,5 m/s. Ein zugelassener Wert in `?renntempo=` hat Vorrang. Den alten Sprint mit `?kimodo=1&renntempo=8.5` vergleichen.

### Aufnahme und Übertragung

- **Laufkörper und Schrittfolge.** Carnegie Mellon University Graphics Lab, Motion Capture Database (mocap.cs.cmu.edu), BVH von Bruce Hahne. Lokale Vorlagen unter `.cache/referenz/cmu-lauf/`. `tools/aufnahmeclips.mjs` übernimmt aus 16_45 die Bilder 38–120 und aus 16_46 die Bilder 42–128 in `Auf_Lauf`. Spielnutzung einschließlich kommerzieller Produkte frei, kein Einzelweiterverkauf der Daten. Herkunft und Verarbeitung stehen in `assets/HERKUNFT.md`. Keine neue GLB. Die Messdaten des Auftrags ergeben bei 0,876 m Beinlänge rund 4,3 bzw. 4,4 m/s. 127_05 erreicht 4,6 m/s über 0,5 s und dient nur zum Vergleich. 141 und 143 liefern keinen Beleg für höheres Tempo. Der bestehende Antritt verwendet 143_03 mit 60 Hz.
- **Becken, Brustkorb, Arme, Beine und Füße.** `src/spieler/kimodolauf.ts` überträgt die ganze Laufaufnahme. Die Schleife mit 4,2 m/s hat 0,70 s je Doppelschritt. `src/figur/kimodo.ts` verteilt den Faktor 6,5/4,2 mit Exponent 0,6 auf den Weg und 0,4 auf die Frequenz. Auf ebener Bahn ergeben sich nominal 1,91 m je Schritt und 204 Schritte/min, vorher 1,94 m und 263 Schritte/min. Die älteren Winkelkorrekturen tragen bei voller Fahrt noch 0,45 × (6,5 − 4,2)/(8,5 − 4,2) ≈ 24,1 % bei. Der zusätzliche Beckenstand entfällt. Die vertikale Flugbahn folgt der Schwerkraft von 9,81 m/s². Der Stützweg von 0,55 m ergibt 84,6 ms Kontakt, mit 0,048 m Ballenvorgriff und 0,06 s zum Lösen. Diese Werte und die Aufteilung sind Anpassungen an die Reichweite des Stiefels und die gemessenen Gelenkkurven. Eine Aufnahme mit 6,5 m/s fehlt. Die Stützkräfte sind weiterhin angenähert, der Sprint kostet im Spiel keine Ausdauer.
- **Halt, Wende, Sprung.** Beim Bremsen mit 3,2 m/s² auf festem Boden werden die verbleibenden Schritte bis 4,2 m/s aus der Frequenz berechnet und auf die nächste Stützmitte ausgerichtet. Die Bremskraft bleibt unverändert. `src/figur/laufzeit.ts` verwendet die letzten beiden Gelenkstellungen nach der Fußbindung, lässt das Knie vor der Streckgrenze nachgeben und übernimmt die Drehung des freien Stiefels bis zum Aufsatz. Der vorhandene Auslauf und die Wende stammen aus `loslaufen_anhalten` und `wende` (NVIDIA Kimodo-SOMA-RP-v1, 30 Hz, eigene Ausgaben unter den in `assets/HERKUNFT.md` dokumentierten Nutzungsbedingungen). Sie bleiben eine Abweichung von einer realen Aufnahme. Beim Laufsprung erhält `src/spieler/kimodosprung.ts` die Kniebeugung von CMU 49_05 während der ersten Hälfte des Abfangens. Die Flugphysik bleibt gleich.

### Winkel am Spielrig

`CMU=1 node --import tsx tests/kimodospiel.test.ts` rechnet mit 60 Bildern/s. Bereiche sind das 2. bis 98. Perzentil in Grad je Gelenk, links und rechts aus Sicht der Figur. CMU jeweils über die ganze Folge ab Bild 2 mit jedem zweiten Bild, bei 127_05 einschließlich Abbremsen. Vorher ist der vorhandene Film `.cache/bewegung/film/kp-sprint-s/mess.json`, Bilder 200 bis 289. Nachher ist die gerechnete Folge ab Startbild 150 bis 299 auf der Ebene. Die Aufnahme hat kein identisches Zeitfenster und keine identische Körperform.

| Gelenk | CMU 16_46 | CMU 127_05 | Vorher 8,5 | Nachher 6,5 |
|---|---:|---:|---:|---:|
| Knie links | 16,5…101,4 | 32,4…101,0 | 5,7…132,3 | 25,9…110,6 |
| Knie rechts | 18,9…107,2 | 21,6…94,4 | 5,8…133,5 | 25,3…113,2 |
| Knöchel links | 84,5…152,7 | 79,3…116,3 | 88,5…138,5 | 86,9…137,7 |
| Knöchel rechts | 86,7…139,2 | 81,9…118,3 | 88,5…136,6 | 89,5…138,4 |
| Hüfte links | −32,8…39,7 | 5,3…76,4 | −26,5…77,4 | −26,5…48,9 |
| Hüfte rechts | −28,2…45,3 | −4,8…61,0 | −21,2…77,0 | −29,9…50,5 |
| Schulter links | −46,7…−9,2 | −61,9…−1,5 | −50,8…28,9 | −48,5…3,6 |
| Schulter rechts | −61,3…−4,2 | −101,2…−4,8 | −51,7…28,2 | −52,5…0,9 |
| Ellbogen links | 87,8…143,3 | 29,3…120,9 | 65,7…124,9 | 94,1…133,5 |
| Ellbogen rechts | 101,1…140,6 | 32,8…97,0 | 65,0…134,0 | 99,0…135,8 |
| Schulter gegen Becken | −14,9…13,4 | 0,5…24,2 | −16,7…10,2 | −11,7…8,6 |
| Becken seitlich | −8,6…6,5 | −5,2…23,2 | −9,0…4,8 | −5,9…5,4 |
| Schultern seitlich | −6,8…−0,9 | −9,6…27,8 | −3,7…2,3 | −3,0…2,0 |
| Rumpf zum Lot | 5,6…18,6 | 2,5…48,0 | 5,4…14,2 | 6,4…12,5 |

Wie bei `gkv.py` wird jeder Winkel über drei Bilder gemittelt und die absolute zweite Differenz gebildet. Das Sprungmaß mittelt die 14 einzelnen 90. Perzentile. Vorher ergeben sich 3,185° je Bild² und am linken Knie in Bild 250 eine Spitze von 17,25°. Die im Auftrag genannten 10° konnte ich als Maximum dieses Fensters nicht bestätigen. 16_46 ergibt 1,485° und 127_05 1,025° im Mittel. Die Knie beugen sich im Spiel noch stärker als bei 16_46, die Arme schwingen weiter vor und die seitliche Beckenkippung ist kleiner.

| Probe | Mittel in °/Bild² | Maximum in °/Bild² | Ballengleiten p90 in cm/s |
|---|---:|---:|---:|
| Sprint eben | 1,794 | 4,980 | 0,039 |
| Sprint auf dem Filmweg | 1,787 | 4,997 | 0,024 |
| Halt eben | 1,378 | 4,882 | siehe Phasenprobe |
| Halt auf dem Filmweg | 1,385 | 5,099 | < 12 |

Halt wie bei `ku-halt-s` ab 132 Bildern mit W und Shift, Filmweg ab x/z 1020/−1460 in Œntal. Bei einer zusätzlichen Prüfung auf der Ebene mit Loslassen in jedem Bild von 180 bis 251 betrug die höchste Spitze 5,917°. Für Lauf → Sprint, Wende und Halt gelten weiterhin höchstens 2,5 cm beim Kontaktwechsel und unter 12 cm/s Ballengleiten im 90. Perzentil. Die Phasenprobe bei 6,5 m/s prüft je 18 Zeitpunkte für Halt, Wende und Sprung. Beim Halt erreicht das Gleiten maximal 6,119 cm/s im 90. Perzentil, beim Wenden 5,552 cm/s und beim Übergang vom Lauf zum Sprint 0,592 cm/s. Die zugehörigen Kontaktwechsel bleiben bei 2,136, 2,313 und 1,639 cm. Nach dem Sprung beträgt die geringste Kniebeugung beim Abfangen 15,803° gegenüber mindestens 15°. Der Spieltest mit Sichtprüfung steht aus.

### Folgen für das Spiel, ohne Eingriff in Inhalte oder Kampfwerte

**Verfolger.** Keine hinterlegte Laufgeschwindigkeit eines Gegners oder Tiers liegt zwischen 6,5 und 8,5 m/s. Die Geschwindigkeit beim Verfolgen ist von einem einzelnen Angriff oder dem Auseinanderschieben überlappender Körper zu unterscheiden.

| Fundstelle | Tempo in m/s |
|---|---:|
| `content/gegner/fuchs.json` | 4,5 |
| `content/gegner/wolf.json`, `wachwolf.json` | 4 |
| `content/gegner/gams.json` | 3,5 |
| `content/gegner/speermann.json`, `wegelagerer.json` | 3 |
| `content/gegner/axtmann.json` | 2,6 |
| `src/kampf/echtzeit.ts`, Vorgabe für Grathorn, Keiler, Myzelmolch und Übungsgegner | 2,4 |
| `content/kleintiere.json`, Flucht | 6 |
| `src/spieler/begleiter.ts`, Begleitwolf | 11 |
| `content/bewegung.json`, Reiten | 13 |

**Eimer.** In `content/stueck/der-eimer.json` bezeichnet `eimer.schwappen.rennen` mit 8,5 m/s die Obergrenze des Schwappens. Keine Figur hat dort ein eigenes Lauftempo. Nach `src/spiel/eimer.ts` sinkt der Inhalt von anfangs 7,5 l bei langem gleichmäßigem Sprint gegen 5,90 l statt 2,00 l. Ohne Ruck bleibt er über der Abgabemenge von 3 l. Auch `gang.rennen` mit 4,04 m/s in `content/figurlaufzeit.json` ist ein Clipwert.

**Sprung.** Bei gleicher Höhe und ungebremstem Vortrieb ergeben sich mit 3,2 m/s senkrechtem Absprung und 9,81 m/s² Schwerkraft 0,652 s Flugzeit und 0,522 m Höhe. Die horizontale Weite sinkt von 5,545 auf 4,241 m. Lücken über 4,241 bis 5,545 m fallen damit aus der theoretischen Reichweite. Ohne Kimodo gelten 5,4 m/s Absprung und rund 9,36 m Weite. `tools/masstab.ts` berechnet Wege und Zeiten, `tools/gleitcheck.ts` den Gleitflug ab dem Scheitel bei 5,4 m/s Absprung. Beide enthalten keine Liste zwingender Sprungstellen.

**Gelände.** Rechenprobe an den entpackten Wasserlinien von `public/world/{oental,fahlmoos,aschefeld}.json` mit Höhenfeld wie in `tools/gleitcheck.ts`. Je Segment ab 0,1 m Länge und mit mindestens 7 m Abstand zum Kartenrand wurde die Mitte in beiden Richtungen senkrecht geschnitten. Absprung am trockenen Nennufer mit 0,1 mm Zugabe, W und Shift bei 60 Hz bis zum ersten Bodenkontakt, ohne Brücken, Gleiter und Objektkollisionen. Ab 0,30 m Wassertiefe begrenzt `src/scenes/RegionsSzene.tsx` den Vortrieb auch in der Luft auf 1,9 m/s. Die einzige Linie im theoretisch verlorenen Breitenbereich, Fahlmoos 135 mit 5 m, scheiterte bei dieser Probe schon vorher. Betroffen sind 2 m breite Gräben. Bei 327 von 758 geprüften Richtungen reicht der bisherige Absprungpunkt nicht mehr. Die Probe belegt keine vollständig abgeschnittene Route.

| Gebiet | Verlorene Richtungen | Betroffene Segmentmitten | Beispiel x/z in m |
|---|---:|---:|---:|
| Œntal | 12 von 36 | 7 | 409,62 / −1550,32 |
| Fahlmoos | 248 von 574 | 130 | 1267,14 / −1332,86 |
| Aschefeld | 67 von 148 | 38 | −1497,85 / 102,50 |

Betroffene Einträge in `linien`, ab null gezählt, jeweils mindestens eine Richtung an einer Segmentmitte.

- Œntal 29, 30, 115–117.
- Fahlmoos 15, 16, 21, 22, 26, 29, 33, 35, 37, 38, 42–45, 47, 50, 56, 59, 63–65, 67, 69–71, 74–76, 85, 88, 89, 95, 96, 100–102, 105, 106, 108, 116, 117, 119, 122–124, 127, 128, 131, 134, 140, 146, 149–152, 154, 159–161, 164–166, 171.
- Aschefeld 42, 49, 51–53, 59, 74, 76, 90, 98, 99, 103, 110, 114, 115.

**Übungsbot.** `node --import tsx tools/kampfbot.ts 60 --rollendauer=0.8 --schritt=1 --renntempo=8.5` und derselbe Lauf mit `--renntempo=6.5`. Der Tempoparameter aktiviert das bestehende Nachsetzen im Lauf für Weg und Zeitfenster. Je 126 Zeilen mit identischen Saaten 1000 bis 1059. Nur Wegelagerer + Wolf, Klinge, müde erreicht mindestens acht Prozentpunkte Unterschied. Die Siege sinken von 35/60 auf 27/60 (58,33 auf 45,00 %, −13,33 Prozentpunkte). Insgesamt 7067 → 7057 Siege bei je 7560 Kämpfen. Mit der Standardrolle von 0,55 s ohne Ausweichschritt bleibt jede Zeile unter der Schwelle, maximal vier Siege Unterschied. Die Sperre des M1 konnte in der Sandbox keine Wartemarke schreiben. Die Botläufe liefen nacheinander.

## Runde 23 am 28.12.2026 · D1463

**Vergleich am Spielrig.** Die vollständige Tabelle liegt lokal in `.cache/bewegung/kim23/D1463-blick.csv`. 9.744 Zeilen geben für jede Folge, Waffe, Seite und geprüfte Gelenkrichtung Minimum und Maximum in Grad und den größten Betrag des Tempos in Grad/s an. Am Stand 0fe16d7d erzeugt `node --import tsx tests/anatomie.test.ts --bericht` diesen Vergleich auf der Standardausgabe. Die CSV gehört nicht zum CI-Bestand.

[Der Lauf](../tests/anatomielauf.ts) führt den Spielbild-Aufruf von `SpielerFigur` mit der gepackten Waldläuferin, den gepackten Clips und den Spielgriffen auf einer Ebene aus. Er benutzt die Eingaben aus `plan1.json` und `plan2.json` der Leitung als Grundlage. Vorher bedeutet dieselbe Kette mit den alten Fingerspuren und ohne die neue Gelenkkorrektur. Die 27 Aufzeichnungen aus dem Spiel bei b1e24f6d dienen als unabhängige Gegenprobe für Achsen und Ursache. Bildnummern, Extremwerte und Gelände der beiden Verfahren können abweichen.

Je Durchgang 14.088 Bilder bei 60 Hz in 88 Folgen. Stand, Gang mit Antritt und Auslauf, Sprint mit Halt, Wende, drei Sprungansätze, Rolle, sieben Schrittrichtungen und Schritt mit festem Ziel jeweils ohne Waffe, mit Klinge, Axt und Speer. Mit jeder Waffe außerdem Ziehen, leichte Kette, schwerer Schlag, Block sowie Schritt und Rolle mit Anschluss an Schlag und Block. Keine Aussage über andere Rigs, Reiten, Schwimmen, Verletzung, Tod, Gefälle, alle denkbaren Tastenkombinationen oder die Bildzeit.

### Befund und Korrektur

| Folge | Knie links vorher in ° | Knie links nachher in ° | Kopf gegen Brust vorher → nachher in °/s |
|---|---:|---:|---:|
| Klinge leicht | −22,30…83,30 | 22,34…97,97 | 1596,48 → 350,00 |
| Klinge schwer | 32,21…103,50 | 32,21…121,89 | 880,69 → 349,76 |
| Axt leicht | −13,16…97,51 | 13,33…96,94 | 1088,46 → 350,00 |
| Axt schwer | −27,41…102,65 | 15,04…101,73 | 580,06 → 349,99 |
| Speer leicht | −15,62…78,05 | 14,86…78,94 | 524,77 → 349,93 |
| Speer schwer | −42,11…99,53 | 7,65…98,81 | 712,83 → 349,98 |

**Knie.** Die falsche Seite steckt schon in den übertragenen Schlägen. Vor der Fußbindung erreicht `Speer_Weit` in `held-clips-video.glb` etwa −11°, in `held-clips.glb` −10°. Auch `Klinge_Stich`, `Axt_Hieb`, `Axt_Schwer` und `Speer_Stoss` gehen unter null. Die Zweiknochenbindung übernimmt die Beugeseite aus der schon verkehrten Lage und verstärkt sie beim Verkürzen. In `knochen2.json` erreicht der schwere Speerstoß um Bild 30 etwa −52°. Das lässt sich ohne Überblendung bereits am Clip auslösen.

[Die Korrektur](../src/spieler/kimodoanatomie.ts) verwendet den resultierenden Knöchelort als Ziel und löst die beiden unveränderten Segmentlängen neu auf der anatomischen Seite. Bei unerreichbarem Ziel setzt der Fuß kürzer. Die Sohlenhöhe am Schuhnetz und der Abstand zum ursprünglichen Ort bestimmen den Ausgleich. Das Becken bleibt auf der Waffenbahn. Die Korrektur wird vor dem nächsten Mischvorgang zurückgenommen. So ändert sie keine Folgezustände der Trägheitsblende. Das Tor vergleicht im Hieb Ort und Lage der rechten Waffenhand unmittelbar vor und nach der Korrektur auf 10⁻⁶ m und 10⁻⁶ rad. Trefferzeiten und Reichweiten bleiben in den unveränderten Kampfregeln.

Links ging der größte Scharnierrest von 27,78° auf 0°, rechts von 18,73° auf 0°. In der unbewaffneten Rolle sank die größte linke Beugung von 152,73° auf 150°. Die Lösung ist kinematisch. Sie enthält keine Kräfte am Schuh. In der Bodenprobe verschob sich der Knöchel gegenüber der alten Lage um bis zu 185 mm beim schweren Speerstoß und 255 mm beim unbewaffneten Schritt schräg rechts vorwärts. Diese Ortsdifferenz ist kein Maß für das Gleiten während der Stützphase. Bodenschluss, Standbein und Verkürzung im Film am M1 prüfen.

**Blick.** [Die Blickführung](../src/spieler/kimodoblick.ts) übernimmt ein aufgeschaltetes Ziel auch aus dem freien Bereitschaftszustand. Andernfalls gilt der Laufblick, im Stand die Figur und im Ausweichschritt der Kurs beim Tastendruck. In der Rolle folgt das Kinn der Aufnahme. Das Tempo gegen die Brust schließt die Übergänge ein. Die gemeinsame Drehung um alle drei Achsen erreichte vorher 1759,35°/s, nachher 349,999°/s. Beim Ausweichschritt prüft das Tor zusätzlich das Tempo des Kopfes in der Welt ab dem letzten Standbild, höchstens 293,74°/s. Außerhalb des Schritts gilt das Limit für das Gelenk. Die Körperdrehung kann das Welttempo etwa im Hieb oder bei der Rolle über 350°/s bringen.

| Blickabweichung in der Welt über alle Schritte | Vorher in ° | Nachher in ° | Grenzen in ° |
|---|---:|---:|---:|
| Drehen | −67,34…112,74 | −6,42…14,11 | −25…25 |
| Nicken, positiv nach unten | −27,77…2,10 | −2,11…17,52 | −10…25 |
| Neigen | −18,31…18,53 | −5,81…5,00 | −15…15 |

**Finger.** Die freie linke Hand im Stand, jeweils vom Zeige- bis zum kleinen Finger. Die gleiche lockere Spur gilt beim normalen Laufen. Im Sprint schließt der Mixer die Hand bis zum Arbeitsbereich. Die rechte Seite übernimmt die gespiegelte Vorlage. Für den sofortigen Klingenwechsel bleibt der rechte Ringfinger mindestens 35,96° gebeugt, abgeleitet vom Griffwinkel abzüglich eines Temposchritts bei 60 Hz.

| Gelenk | Vorher in ° | Nachher in ° |
|---|---:|---:|
| Grund | 56,18…69,46 | 24,18…37,46 |
| Mitte | 65,96…75,96 | 27,96…37,96 |
| Ende | 47,96…53,96 | 23,96…29,96 |

**Grenze des Arbeitsbereichs.** Als Dauerhaltung zählen hier 0,5 s in derselben Richtung über 60 % bei Stand, Hut und Gang. Die Grenze gilt an der freien Hand. Bei aktivem Waffengriff kollidiert sie mit der Vorgabe, die Finger auf dem Stiel unverändert zu lassen. Beispielsweise hält der rechte Ringfinger der Klinge 85,87° bei 54° Arbeitsgrenze. Das Tor verlangt dort exakte Gleichheit jedes Fingerquaternions vor und nach der Korrektur und prüft vollen Umfang, Tempo und Scharnier. Die 60 % sind dort offen. Die Waffenhand wurde dafür nicht umgeformt.

### Altlasten für kimodo24

[430 Istwerte](../tests/anatomie-altlasten.json) mit Waffe, Bewegung, Achse, Seite, Prüfart, Bild, Wert und Grenze. Ein Wert bezeichnet den größten Verstoß dieser Art in der Folge. Dazu gehören Arbeitsbereich und Tempo. Die Zahlen zählen keine Einzelbilder. Das Tor meldet neue Verstöße und jede Abweichung vom festgehaltenen Istwert. Bei Verbesserung muss der Eintrag verkleinert oder gestrichen werden.

| Waffe | Unterarm | Handgelenk |
|---|---:|---:|
| Klinge | 66 | 73 |
| Axt | 86 | 93 |
| Speer | 51 | 61 |

Beispiel Klinge im Stand rechts, zur Kleinfingerseite bis 43,73° bei 30° Grenze, vorher und nachher. Diese Abweichungen sind weiterhin im Spiel vorhanden.

### Messachsen und Vorlagen

Die Weltachsen und Orte aus `.cache/bewegung/anatomie/knochen1.json` und `knochen2.json` stammen aus `alleknochen.mjs`. Bei gestrecktem Knie ist eine aus dem Becken geschätzte Beugeseite instabil. Ein nachträglicher Vorzeichenwechsel nach dem Median der Folge verdeckt gerade bei langen Fehlstellungen den Fehler. Deshalb aus den Weltachsen das lokale Verhältnis von Eltern- zu Kindknochen bilden. +Y verläuft längs des Segments. Positive X-Beugung am Knie, Reihenfolge XZY. Der Restwinkel des Scharniers beträgt 2 asin(√(y²+z²)) für das normierte Quaternion im Achsrahmen. Null für Becken bis Kopf ist Standbild 30 ohne Grunddrehung um Y, für Hand und Schuh die Bindepose. Am Handteller weist +X links und −X rechts zur Beugeseite, +Z zum Daumen. Der neutrale Daumen zeigt bei rechtwinkligem Ellbogen zur Schulter. Die Normale der Beugeebene wäre um 90° versetzt.

| Vorlage und Fundstelle | Übernahme und Maßstab | Umsetzung und Abweichung |
|---|---|---|
| DVA GARP 3.5.1 und sncc.ca, jeweils aus Suchergebnis, Seite nicht selbst gelesen | Kopf, Knie, Handgelenk und Unterarm in Grad | [Daten](../content/anatomie.json) mit Richtung und Quelle. Für unbelegte Umfänge, Zeitfenster, Tempo und Blickziel gilt „Setzung, Auftrag kimodo23, ohne Beleg“. |
| Spielaufzeichnung der Leitung, Stand Bild 30, gepackte Schlagclips und CMU 102_24, 102_25, 76_11 aus D1462 | Nullstellung, Knöchelziele und Schrittrichtung bei 60 Hz, Längen am Rig in m | Scharnier aus Hüfte und Knöchel, verkürzter Schritt an der Grenze. Die ursprüngliche Waffenhand führt den Hieb. |
| 100STYLE Neutral_ID und Neutral_FW, CMU 143_03 und 16_45/46 in der bestehenden Laufkette | Stand, Antritt und Kopfreste im Gang | Das Tor vergleicht im Tabellenlauf die Spannweite der drei Kopfkomponenten mit der alten Laufspur auf 0,01°. Der Rumpf verteilt Restdrehung auf die drei Wirbelknochen, Hals und Kopf teilen die relative Drehung nach D1338. |
| CMU 127_24, `.cache/referenz/cmu-sprung/`, Spine1 → Head, 120 Hz, Bild 57…169 in Viererschritten | 37,31° Kinnweg ab stärkster Streckung in Bild 89 | Auf die bestehende Rollzeit abgebildet. 37,21° in der unbewaffneten Rolle. Die Abweichung entsteht beim Abtasten und Begrenzen des Tempos. |
| Auf_Lauf D1338, Unterarm D1351 und Mitbewegung (Setzung, Auftrag kimodo23, ohne Beleg) | Ellbogenachse ±30°, Drall zur Hälfte in der Mitte und vollständig am Unterarmende | Hand relativ zum Unterarmende messen. Das Rig hat kein eigenes Schulterblatt. Ein Drittel der Hebung über 60° dreht das Schlüsselbein um seine Achse, der Oberarm gleicht die Drehung aus. Ein anatomisches Gleiten des Schulterblatts ist so nicht darstellbar. |
| Linke Idle-Hand von Quaternius in Auf_Stand und vorhandene lockere Fassung D1335. Laufbilder in `.cache/referenz/laeuferinnen/blatt1.jpg` Bild 35 und `blatt2.jpg` Bild 52 | Vorhandene Fingerbeugung und Daumenlage aus dem Rig, Bilder nur zur Anschauung | Freie Hand gespiegelt. Die Endgelenke folgen der Rigvorlage. Es fehlen einzelne gemessene Fingerspuren eines echten Sprints. Keine neue Handanimation aus den Fotos abgeleitet. |

Quellen, Bearbeitungen und Nutzungsrechte stehen im [Herkunftsregister](../assets/HERKUNFT.md). Quaternius steht unter CC0. Für 100STYLE von Ian Mason, Sebastian Starke und Taku Komura gilt CC BY 4.0. Das CMU Graphics Lab erlaubt die Nutzung im Spiel auch kommerziell, den Weiterverkauf der Daten selbst schließt es aus. Die BVH-Fassung stammt von Bruce Hahne. Neu übernommen wurden die Kinnwerte und eigene Neutralstellungen.

## Runde 24 am 28.12.2026 · D1463

Die Änderungen greifen nur mit `?kimodo=1`. Das [Tor](../tests/anatomie.test.ts) umfasst jetzt 89 Folgen mit 14.244 Bildern pro Durchgang. Die älteren Tabellen oben dokumentieren ihren damaligen Stand.

| Vorlage und Fundstelle | Merkmal und Maßstab | Übertragung und Grenze |
|---|---|---|
| CMU 49_05, Spine1, Neck und Head, Bilder 51, 72 und 107. Dazu die Fehlerfolge `.cache/bewegung/anatomie/neu/knochen1.json`, `sprung`, Bilder 80–112 | Die bestehende Laufsprungaufnahme bleibt erhalten. Der Test versetzt die Bahn um 60° gegenüber der Eingabe. Zuvor −57,99° Blickabweichung in Bild 80 des Tests. | Im freien Lauf und Sprung gilt der horizontale Weg, im Stand die Körperrichtung. Für den Vorlauf zur Bahn gilt dieselbe Grenze von 25° wie für die Seitendrehung im Schritt (Auftrag kimodo24). Die 350°/s gegen die Brust bleiben bindend. Aufschaltung, Ausweichschritt und Rollnicken behalten Vorrang. |
| `.cache/referenz/laeuferinnen/blatt1.jpg` Nr. 35 und `blatt2.jpg` Nr. 39 und 52 | Halb offene Hand, engere Fingerreihe und aufliegender Daumen. Nr. 39 zeigt rund vier Pixel je Fingerbreite. | [Freie Hand](../src/spieler/kimodoanatomie.ts) auf beiden Seiten. Die Grundglieder rücken schon im Stand zusammen. Die zusätzliche Beugung aus D1335 wird bei 4,2 m/s zur Hälfte und bei 6,5 m/s voll zugemischt. Diese Zuordnung folgt dem Auftrag und den Spielgeschwindigkeiten. Die Fotos liefern weder Zeitkurve noch Sprinttempo. |
| Gepackte Waldläuferin, `w-waldlaeufer-fein`, Haut der Finger | Die Endglieder rücken bis auf die Breite der Finger zusammen. Links am Grundgelenk um Z ab Bindung −16°, −6°, +6°, +18°, rechts gespiegelt. Daumenwurzel um X bis 8,65°. | Die Winkel sind Rigwerte. [Der Test](../tests/kimodospiel.test.ts) vergleicht Fingerfolge und Öffnung beider Hände. Im Sprint liegt die zulässige Lücke unter einem Viertel der Breite der Zeigekuppe. Der Abstand von Netzpunkten belegt keinen durchgängigen Hautkontakt. Für den Stand fehlt eine eigene Fingeraufnahme. Dort bleibt die vorhandene Beugung erhalten. |

Die drei Fotos stammen laut lokalem `QUELLEN.md` von Wikimedia Commons. Nr. 35 ist *EFP Battle Group Poland holds half-marathon (6266649)*, gemeinfrei. Nr. 39 ist *Woman jogging in the park …*, CC BY 2.0. Nr. 52 ist *Tallinna Maraton 2023 (139)*, CC BY-SA 4.0. Urheber sind im lokalen Verzeichnis nicht vermerkt. Nur zur Anschauung und zum Vergleich, kein Foto oder Bildausschnitt im Spiel. Für die vorhandene CMU-Übertragung gelten die oben genannten Nutzungsrechte. Keine neuen Animationsdateien.

### Waffe und Blick im Hieb

Die [Fotos in §4.6](design/BRACHLAND_Waffenbewegungen_v1.md#46-griff-nach-fotos-d1329-26122026) wurden laut D1329 nur online angesehen. Lokal fehlen die Originale. Die vorhandenen Schlüssel in `tools/videoclips.json` enthalten etwa für `Klinge_Schwer` Handort, Waffenrichtung und Rumpf, aber keine gemessene Verteilung der Drehung über Schulterblatt, Arm und Hand. Die Spielaufzeichnungen dokumentieren die Fehler. Daraus lässt sich keine reale Ersatzhaltung ableiten. Deshalb bleiben Tragen, Ausweichen mit Klinge, Schlagkette und Loslassen am Schaft unverändert.

| Befund der Leitung bei 0fe16d7d | Bildbezug in `.cache/bewegung/anatomie/neu/nah.png` | Gegenprobe im bestehenden [Fehlerregister](../tests/anatomie-altlasten.json) am Rig |
|---|---|---|
| Klinge rechts rund 127° Unterarm und 41° zur Kleinfingerseite | `kltrag-0-036`, `kltrag-1-100` | Stand, Bild 32 mit 141,02° und Bild 89 mit 43,73° |
| Axt rechts rund 100° und 29° | `axt-0-050` | Stand, Bild 32 mit 99,74° und Bild 89 mit 35,46° |
| Hiebe mit Klinge und Axt, 83° und 85° | `klhieb-0-018`, `axt-1-080` | Klinge leicht rechts Bild 59 mit 87,18° zur Kleinfingerseite. Axt leicht links Bild 154 mit 85,04° Beugung am Rig. Die Leitung berichtet Streckung mit ihrer Achsdefinition. |
| Speer links offen neben dem Schaft, einzelne Winkel bis 178° | `speer-1-074` | Speer schwer links Bild 86 mit 177,99°. Der Abstand im leichten Stoß ist damit nicht erfasst. |
| Klinge beim Ausweichen rückwärts | `klschritt-0-045` und `-070` | Schritt links, Bild 14 mit 4.569,20°/s Unterarmdrehung. Keine Aussage über die Schneidenrichtung aus diesem Wert. |

Die Bildnummern der Nahaufnahmen und des Tests beziehen sich auf verschiedene Folgen. Die Nahaufnahmen zeigen den Bewegungsabschnitt, nicht zwingend das Extrembild. Die Leitung verwendet Gelenkorte, das Tor lokale Knochendrehungen. Die bisherigen 430 Einträge bleiben samt Grenzen bestehen.

Im aktiven Fenster vergleicht der Test die Spitze vor und nach der Anatomiekorrektur über die Weltmatrix am Schaftende aus D1462, höchstens 0,05 m. Der strengere Vergleich der rechten Waffenhand bleibt bei 10⁻⁶ m und 10⁻⁶ rad. Das prüft den Korrekturschritt am bestehenden Clip. Es belegt weder Schneidenkontakt noch einen neuen Schlagablauf.

Das neue Tempomaß ist der kürzeste räumliche Drehwinkel der Hand gegen das Unterarmende zwischen zwei Bildern, mal 60 Hz. Die Folge läuft über Clipwechsel hinweg. `--bericht` gibt je Waffe, Folge, Seite und Tempogrenze das Bild mit der größten Überschreitung aus. `--abnahme` verlangt zusätzlich zur bisherigen Regressionsprüfung eine leere Altlastenliste und keine Überschreitung der 900°/s im Hieb und 300°/s sonst. Der Test scheitert an 430 alten und 105 nach dem neuen Tempomaß auffälligen Prüfpositionen. Die beiden Zählungen können dieselben Bilder betreffen.

| Testfolge mit größtem Handtempo je Waffe | Im Hieb in °/s | Außerhalb des Hiebs in °/s |
|---|---|---|
| Klinge | 5.383,59 rechts, `rolle_hieb` Bild 72 | 3.963,77 rechts, `rolle` Bild 96 |
| Axt | 4.815,67 rechts, `schritt_hieb` Bild 57 | 4.026,05 links, `rolle_hieb` Bild 53 |
| Speer | 6.580,52 rechts, `schwer` Bild 38 | 5.619,18 links, `leicht` Bild 128 |

Für den Schlagblick zählt der räumliche Winkel der Blickachse gegen die Zielrichtung ohne Aufschaltung. Das Tor protokolliert ihn ohne Korrektur. Die Leitung meldet aus dem Spiel bis zu 37°. Im ebenen Test beträgt der größte Wert beim direkten Hieb 38,33° (Klinge leicht, Bild 16), beim Übergang aus der Rolle 52,04° (Bild 62, alle drei Waffen). Das ist kein neuer Grenzwert.

## Runde 25 am 28.12.2026 · D1463

Die [Tragegriffe](../src/spieler/kimodofuehrung.ts) und die [Armführung](../src/spieler/kimodoarm.ts) laufen in `SpielerFigur` unter `?kimodo=1` mit dem normalen Hautgriff. Die Regelzeiten und die Schlagclips bleiben erhalten. Die früheren Tabellen beschreiben den Stand der jeweiligen Runde.

### Vorlagen und Übertragung

Die sechs Nummern beziehen sich auf `.cache/referenz/waffenhaltung/QUELLEN.md`, Wikimedia Commons, Bildschirmabzüge vom 28.12.2026. Nur zur örtlichen Anschauung und zum Ablesen der Projektionen. Kein Bild, Ausschnitt oder daraus erzeugtes Asset geht ins Spiel. Winkel aus einer Bildebene sind Näherungen für die Seitenansicht. Die Tiefenrichtung folgt dem Auftrag und der Körperseite am Rig.

| Fundstelle und Rechte laut Quellenliste | Merkmal und Maßstab | Umsetzung und Abweichung |
|---|---|---|
| 1 · Andreas Lehner, Hombre con Machete, Santa Elena Yucatan, CC BY 2.0 | Vom Knauf um (884,211) zur Spitze um (543,522) in Pixeln, rund 42° abwärts | Links nach rechts gespiegelt. Die Achse der Machete folgt dem Daumen, die Schneide und der Handschutz zeigen abwärts und nach außen. Der seitliche Abstand zur Jacke verkürzt die Projektion in der Seitenansicht etwas. |
| 2 · gailhampshire, Man with his panga, CC BY 2.0 | Hängender Arm am Jackensaum, Hand unter dem Ellbogen | Beugung aus der Bindung am Spielrig. 0,355 m seitlich zur Beckenmitte aus `figurlaufzeit.json`, Abschnitt `kimodo.bereit`. Der bestehende Armschwung mit der massenabhängigen Feder führt den ganzen Arm. |
| 3 · Pacific Southwest Region 5, U.S. Forest Service Firefighters in 2015 Rose Parade, CC BY 2.0 bzw. gemeinfrei laut Liste | Stiel von (271,424) bis (514,481), rund 13° in der Projektion. Hand direkt unter dem Kopf | Stiel nach hinten oben. Für den Spalthammer die größte Blatthöhe von 0,124 m aus `tools/waffenentwurf.py`, Stufe 2, und die halbe Faustbreite von 0,105 m aus D1329 freihalten. Griffmitte bei −0,1735 m am Grundmodell. Die kürzeren Blätter haben mehr Luft. Das Spiel behält den einseitigen Keil. |
| 4 · Kguirnela, Cane knife, CC BY 3.0 | Schräger Griff durch die geschlossene Faust, Handrücken in Fortsetzung des Arms | Die beiden Griffvarianten von D1327 liefern Achse, Hautkontakt und Finger. Höchstens 25° Schräglage laut Auftrag. Die Faust gleitet vor dem Hieb am Axtstiel in den D429-Griff. |
| 5 · Dushan Hanuska, Hōzōin-ryū Takada-ha Sōjutsu 5, CC BY-SA 2.0 | Führung am Speerschaft, gestreckte Verbindung Unterarm–Hand | Dieselbe Tragevorlage wie bisher. Im Stoß folgt die linke Hand der tatsächlichen Schaftachse. Beim Lösen öffnet sie sich nach dem Abstand zum Schaft. Die hintere Hand darf längs nachgreifen, maximal um das hintere Schaftstück abzüglich einer Faustbreite. |
| 6 · Shixart1985, Man chopping wood with an axe in a rural outdoor setting, CC BY 2.0 | Zweihändiger Hieb mit geringer Abknickung an den Fäusten | Die vorhandenen Schlagclips geben Bahn und Zeit vor. Der Oberarm schwenkt, das Schlüsselbein nimmt die Schulter mit. Keine zusätzliche Brustdrehung. Die Fotos 4–6 liefern keine zeitliche Winkelkurve. |
| `.cache/referenz/laeuferinnen/blatt1.jpg` Nr. 23, MnNoQ.jpg, CC BY-SA 4.0, und Nr. 35 wie in Runde 24. Urheber vor Ort nicht angegeben. | Locker geschlossene bzw. halb offene Hand, Handhöhe über dem Bund relativ zur Schulterhöhe über dem Bund etwa 19/110 bzw. 42/128 | Die Handhöhe ab `spine_01` und das Lauftempo mischen die beiden Vorlagen. Grundwinkel 78/80/78/78° vom Zeigefinger an, Mittelglieder proportional zur Gelenkgrenze, Endglieder wie bisher. Anpassung an die Kuppen der gepackten Waldläuferin. Die Zuordnung zum Armschwung ist eine Übertragung zweier Einzelbilder. Bei anhaltender Beugung gilt weiter der Arbeitsbereich aus Runde 23. |

Für die bereits eingebundenen Clips, das Spielrig und die Griffe gelten die Angaben im [Herkunftsregister](../assets/HERKUNFT.md) und in D1327/D1329. Es wurden keine neuen Bewegungsdateien übernommen.

### Anschlüsse und Prüfung

Beim Wechsel aus dem Stoß behandelte die alte Korrektur den linken Arm ab dem ersten Bereitschaftsbild als frei, obwohl der Griff noch anlag. Dabei kam der alte freie Drall wieder zum Einsatz. In `.cache/bewegung/anatomie/neu/knochen2.json` drehen bei `speer_leicht` 120→121 und `speer_schwer` 79→80 Hand und Unterarmende um rund 79°, der Oberarm nur um 2 bzw. 3°. Die Bildnummern unterscheiden sich von `nah.png`. Der alte Wechsel ist daher nicht allein mit einem Seitenwechsel des Ellbogens zu erklären. Die Korrektur übernimmt jetzt den zuletzt tatsächlich angewandten Drall über alle Phasen. In Streckung wird die Scharnierachse am vorherigen Ellbogen ausgerichtet. Die Kreiswahl verwendet die relative Drehung unabhängig vom Vorzeichen des Quaternions.

Der Anschluss dauert nach `kimodo.bereit.wechsel` 0,20 s, zum Schlag höchstens dessen Vorlauf. Die aktive Phase hat Vorrang. Die Schulter folgt dem Schnittkreis aus Schlüsselbeinlänge und Entfernung zur Spitze. Die numerische Suche gewichtet den quadratischen Spitzenfehler hundertfach gegenüber dem Griffweg. Die übrigen Gewichte und Schrittweiten sind numerische Setzungen. Das Modell bildet die Führung kinematisch ab. Die bestehende Feder überträgt die Trägheit, die zum Umgreifen nötige Muskelkraft und die Reibung am Schaft werden nicht simuliert.

Der [Spielbild-Test](../tests/anatomielauf.ts) prüft am gepackten Rig mit 60 Hz vor der neuen Griffübertragung gegen das fertige Bild. Der Messpunkt ist das Schaftende aus D1462, aktiv bis 0,05 m, sonst im Schlag, Block, Schritt und in der Rolle bis 0,25 m. Zusätzlich bleiben die bisherigen Prüfungen von Waffenhand und Fingern über den abschließenden Anatomieschritt bestehen. Der Tragetest prüft die Richtung und stichprobenweise eine Trennebene zwischen Waffe und verformten Rumpf- und Beinpunkten. Am Speer muss die linke Griffmitte in Bild 74 und im aktiven Fenster innerhalb des Rohrradius liegen. Beim Sprint müssen in den Bildern 140–158 je Hand alle vier Kuppen gleichzeitig auf weniger als eine halbe Zeigefingerbreite an den Handteller herankommen. Das sind Setzungen für die Modellprüfung. Der Test der Daumenlücke aus Runde 24 bleibt bestehen.

`node --import tsx tests/anatomie.test.ts --abnahme` prüft 14.244 Bilder. Die [Altlastenliste](../tests/anatomie-altlasten.json) ist leer. Das belegt die geprüften Folgen der Waldläuferin auf der Ebene. Eine lückenlose Kollisionsprüfung, alle Schmiedestufen und die Sichtprüfung in Bewegung sind damit nicht abgedeckt.

## Runde 26 am 28.12.2026 · D1463

Ausgangspunkt sind die Nahaufnahmen `.cache/bewegung/anatomie/neu/finger.png` und `nah.png` zu kimodo25. Im Tragetest blieb der rechte Ellbogen zuvor bei rund 2,7°. Die folgende Übertragung gilt unter `?kimodo=1`. Die Fotonummern und Rechte stehen in Runde 25. Die Bilder dienen nur der Anschauung.

| Vorlage und Fundstelle | Übernommenes Merkmal und Maßstab | Übertragung und Abweichung |
|---|---|---|
| `held-clips-aufnahmen.glb`, `Auf_Gang` und `Auf_Lauf`, Sprintmischung in [aufnahmen.ts](../src/spieler/aufnahmen.ts) und [kimodolauf.ts](../src/spieler/kimodolauf.ts) | Rechte Oberarmrichtung und Ellbogenbeugung vor dem Griff. Gerundete Beugung beim Gang 2–12°, im langsamen `Kim_Trab` mit Laufarmen 90–138°, im Lauf 103–141°, im Sprint 97–137°. | [Kimodowaffe](../src/spieler/kimodowaffe.ts) liest die gemischte Armspur in jedem Bild. Bei 1,4 m/s läuft bereits `Kim_Trab`. Die Beugung wird für die Last in die Auftragsbereiche 10–35° bzw. 25–70° übertragen. Der Rückschwung wird um den halben Bereitschaftswinkel nach vorn versetzt, damit die Waffe neben der Hüfte bleibt. |
| Fotos 1 und 3, Bereitschaft aus `figurlaufzeit.json`, Massen aus [waffenteile.json](../content/waffenteile.json) | Hand neben der Hüfte, 0,355 m seitlich am Rig. Standbeugung 20° aus `kimodo.stand`. Grundwaffen mit Griff bzw. Stiel 1,1 kg und 2,1 kg. | [Waffenführung](../src/spieler/kimodofuehrung.ts) übernimmt den Sitz aus Runde 25. Die Feder aus D1339 verzögert beide Winkel mit 0,046 s × √(Masse / 1 kg). Aus der Winkelgeschwindigkeit folgt das Gegenpendeln bis ±7,5°. Das ist eine kinematische Näherung für die Last. Muskelmomente und die Reibung der Finger werden nicht berechnet. |
| Foto 4, Fingerhaut von `w-waldlaeufer-fein+mass`, Griffprofile aus `tools/waffenentwurf.py` | Daumenkuppe außen über dem Zeigefinger. Hüllradien mit Rippen bzw. Schellen an Machete, Axt und Speer 15,6 / 18,4 / 18,8 mm. | [Griffgenerator](../tools/griffe.ts) mit `--kimodo` passt beide Griffschrägen zusammen an. Die Suche zielt auf höchstens 0,4 mm Eindringen und hält 0,85 mm zusätzliche Luft an vom Unterarm mitbewegten Punkten. Beides sind numerische Reserven für das verformte Netz. Der runde Hüllquerschnitt lässt am flacheren Axtstiel örtlich mehr Luft. Andere Figuren behalten die Griffdaten aus D1327. |
| Offene Hand in Foto 3, geschlossene Hände in Fotos 4–6, Schlagclips und `.cache/bewegung/anatomie/plan3.json` | Beim Anlegen und Lösen sind die Finger offen, am Schaft schließen sie. Die Clips geben den Weg vor. Die Faustbreite am Rig beträgt 0,105 m. | [Armführung](../src/spieler/kimodoarm.ts) richtet die Griffachse aus und lässt die Hand längs gleiten. Die Grundglieder gehen in die offene Rigstellung, die Folgeglieder strecken sich. Erst bei höchstens 1 mm Achsabstand und passender Schräglage schließt die Hand mit der bisherigen Tempogrenze. [Hautkontakt](../src/spieler/kimodokontakt.ts) führt die Hand bei Überdeckung über das Schlüsselbein aus dem Stiel. Die Reihenfolge folgt dem Auftrag. Die Fotos liefern keine Zeitkurve der Finger. |

Die vorhandenen Aufnahmen und ihre Bearbeitung sind im [Herkunftsregister](../assets/HERKUNFT.md) belegt. Für 100STYLE (`Neutral_FW`, Ian Mason, Sebastian Starke und Taku Komura) gilt CC BY 4.0. Die CMU Graphics Lab Motion Capture Database (`16_45` und `16_46`, BVH von Bruce Hahne) erlaubt auch gewerbliche Nutzung im Spiel, keinen separaten Weiterverkauf der Daten. Es kamen keine fremden Dateien hinzu.

Der [Tragetest](../tests/kimodotragen.test.ts) vergleicht bei 60 Hz am gepackten Rig die fertige Bewegung mit der rechten Armspur vor der Waffenführung. Als Prüfkriterien für die Kurvenform gelten eine Korrelation über 0,8 und ein Nachlauf von einem bis sechs Bildern. Dazu kommen die Auftragsgrenzen für Ellbogen, Oberarmschwung, Handgelenk und Pendelweg sowie die Trennung von Waffe, rechter Körperseite und Boden. Die Folge aus `nah.png` zieht in Bild 6 und schlägt in Bild 60 leicht. In Bild 66 muss die linke Hand an der Axt noch offen und am Speer schon geschlossen sein. Auch leichte und schwere Folgen einschließlich Lösen werden geprüft.

Der [Grifftest](../tests/kimodogriff.test.ts) prüft fünf Hand-Waffen-Kombinationen in jeweils elf Stellungen. Mehr als 25° Beugung am Daumenendglied und höchstens 3 mm Abstand zum Zeigefinger sind Prüfkriterien für Foto 4. Die Grenze von 1 mm aus dem Auftrag gilt an den verformten Fingerkanten gegen die Griffhülle. Die Tests decken die genannten Folgen auf der Ebene ab. Vollständige Dreiecksüberschneidungen, alle Schmiedestufen, Hänge und die Sichtprüfung im Spiel bleiben offen.

## Runde 27 am 29.12.2026 · D1463

Ausgangspunkt ist `.cache/bewegung/anatomie/neu/kz2.png`, Zeile 1 aus kimodo25, Zeilen 2 und 3 aus kimodo26. Die Bildfolge zeigt die Fehlerstellen. Die seitliche Auslenkung prüft der Test am räumlichen Schaft, weil die Frontansicht die Ausrichtung nach vorn verkürzt.

| Vorlage und Fundstelle | Merkmal und Maßstab | Übertragung und Abweichung |
|---|---|---|
| Foto 6, `.cache/referenz/waffenhaltung/6-axt-hieb.jpg`, und Foto 5 aus demselben Ordner, `5-speer-stoss.jpg` | Im Durchzug beide Ellbogen unter der jeweiligen Schulter und seitlich der Brustmitte. Beim Speer führt die vordere Hand den Schaft. Maßstab sind die Knochenlängen der gepackten Waldläuferin und die Griffstellen aus D1329. | Die [Armführung](../src/spieler/kimodoarm.ts) bewertet beide Lösungen am Schulterkreis nach Ellbogenseite, Höhe und Abstand der Arme. Rechts zählt auch, ob die linke Hand den Schaft erreicht. Am Speer darf der Griff längs vom letzten Kontakt weitergleiten. Ist keine freie Lage am Griff erreichbar, hat die Trennung Vorrang. Die Finger bleiben offen, wenn die [Hautkorrektur](../src/spieler/kimodokontakt.ts) die Faust vom Stiel schieben würde. |
| Fotos 1 und 3, `1-machete-tragen.jpg` und `3-axt-tragen.jpg`, dazu die Armspur aus Runde 26 | Machete gespiegelt etwa 42° abwärts, Axt am Kopf mit etwa 13° Stielneigung in der Seitenansicht. Die senkrechte Laufebene neben der Hüfte stammt aus dem Auftrag. | Die [Waffenführung](../src/spieler/kimodofuehrung.ts) projiziert die Neigung auf den seitlich ausgestellten Unterarm. Nach den Gelenkgrenzen wird der Drall um die Unterarmachse am tatsächlichen Schaft nachgeführt. Die massenabhängige Feder und der Pendelbereich von 15° bleiben. Beim Ziehen begrenzen Unterarm und Handgelenk die Annäherung an die Ebene. |

Fotos 1, 3, 5 und 6 wurden erneut örtlich geprüft. Urheber und Lizenzen stehen in Runde 25. Die Bilder dienen ausschließlich der Anschauung. Keine neuen Fremddaten oder Spielassets. Die bisherigen Clips und deren Nutzungsrechte sind im [Herkunftsregister](../assets/HERKUNFT.md) unter `held-clips.glb` und `held-clips-aufnahmen.glb` belegt. Die Übertragung ist kinematisch. Es gibt keine Simulation von Muskelmomenten, Reibung am Schaft oder Verformung der Ärmel. Kreiswinkel, zusätzliche Suchrichtungen, Fehlergewichte und Rundungsreserven sind numerische Setzungen für die Anpassung am Rig.

### Prüfung am Spielrig

Die Vorgaben von kimodo27 gelten bei 60 Hz. Die Brustmitte liegt auf der mitgedrehten Ebene durch `spine_03` mit dessen X-Achse als Normale. Höchstens 10 cm über dem eigenen Schultergelenk in der Welt, ausgenommen Ausholen mit einem Handgelenk über dem Kopf im Vorlauf. Die vier Paarungen von Ober- und Unterarm prüfen je zwei Kapseln mit 4,5 cm Radius. Als Handnähe gilt der letzte Radius vor dem Handgelenk. Die [Trageprobe](../tests/kimodotragen.test.ts) wiederholt auch die Tastentermine aus `kz2.png`. In Bild 116 des Axthiebs verlangt sie zusätzlich den Zweihandgriff und beide Ellbogen unter den Schultern wie in Foto 6.

Die seitliche Abweichung ist der vorzeichenbehaftete Winkel der Schaftachse zur senkrechten Laufebene. Auf der Geraden ergeben sich die 25° und die 200°/s aus dem Auftrag, das Tempo aus der Winkeldifferenz zum vorigen Bild. Für die durchgehende Laufphase der beiden `kz_lauf`-Folgen ab Bild 108 kommt die Winkeltoleranz der Standprobe von 3° als strengere Prüfsetzung hinzu. Auf `8f97420c` erreichte die Machete dort 19,92° in Bild 196, die Axt 5,75° in Bild 176. Das seitliche Tempo überschritt die Grenze beim Ziehen in Bild 7 mit 846,59 bzw. 639,72°/s. Der Test belegt keine 90° seitliche Drehung im Lauf. Beim Axthieb überschnitten sich die Kapseln im Ausgangsstand in Testbild 143 um 8,94 cm.

### Einzelclips vor der Korrektur

`node --import tsx tests/anatomie.test.ts --abnahme --clip` prüft zusätzlich die unverblendeten Clips am Rig. Die Tabelle nennt je Verstoß das Extrembild und den Wert in cm. Die Waffenclips zählen laut [Clipmarken](../content/clipmarken.json) ab 1 mit 24 Hz, die Rolle ab 0 mit 60 Hz. Höhe ist die Differenz zur Schulter, Schnitt die Überdeckung der Kapseln. Diese Befunde sind keine Ausnahmen für das fertige Spielbild.

| Clip | Über die Brustmitte | Höhe über der Schulter | Schnitt |
|---|---|---|---|
| Axt_Hieb | links 15 / 10,17 | rechts 13 / 25,27 | 15 / 5,38 |
| Axt_Quer | links 28 / 4,35 und rechts 22 / 5,80 | – | 20 / 8,65 |
| Axt_Schwer | links 22 / 7,01 | links 23 / 22,65 und rechts 22 / 26,28 | 35 / 5,03 |
| Axt_Lauf | links 10 / 4,23 und rechts 18 / 1,17 | rechts 8 / 20,56 | 18 / 7,23 |
| Speer_Stoss | links 12 / 1,10 | – | – |
| Speer_Weit | links 15 / 9,34 | – | 15 / 6,60 |
| Speer_Lauf | links 10 / 3,85 | – | – |
| Roll | – | links 16 / 21,20 und rechts 13 / 15,75 | – |

## Runde 28 am 29.12.2026 · D1463

Die [Armführung](../src/spieler/kimodoarm.ts) unter `?kimodo=1` beginnt beim zuletzt ausgegebenen Gelenkstand. Beim Anlegen bestimmt der bisherige Arm die Seite der Beugeebene. Die kürzeste Drehung zwischen alter und neuer Schulter-Hand-Achse nimmt das Scharnier mit. Auch in Streckung bleibt die Seite definiert. Der verbleibende Schwenk um die Achse zieht den Ellbogen nach unten und leicht nach außen.

| Vorlage mit Fundstelle | Merkmal und Maßstab | Umsetzung und Abweichung |
|---|---|---|
| Foto 6, Shixart1985, CC BY 2.0, `.cache/referenz/waffenhaltung/6-axt-hieb.jpg` | Im Durchzug beide Ellbogen unter der eigenen Schulter und seitlich der Brustmitte. Längen am gepackten Spielrig, Griffstellen aus D1329. | Die Axt gleitet zwischen den Griffgrenzen. Beide Arme können zusammen Platz schaffen. Im Durchzug der Filmfolge müssen die Ellbogen in Bild 116 unten bleiben. Die räumliche Schwenkgeschwindigkeit ist aus dem Foto nicht ablesbar. |
| Foto 5, Dushan Hanuska, CC BY-SA 2.0, `.cache/referenz/waffenhaltung/5-speer-stoss.jpg` | Vordere Hand am Schaft, Unterarm in Richtung der Hand. Faustbreite am Modell 0,105 m. | Der Kontaktpunkt ist die Projektion auf den erreichbaren Schaftabschnitt. Die Faust darf längs gleiten. Beim Anlegen bleibt Zeit zum Öffnen der Finger, beim Loslassen zur Rückkehr in die Tragehaltung. Reibung und Muskelmomente werden nicht simuliert. |
| Waffenclips und CMU 127_24 aus D1338, Rechte und Nutzung im [Herkunftsregister](../assets/HERKUNFT.md). Fehlerbeleg der Leitung in `.cache/bewegung/anatomie/neu/`, `knochen2.json`, `ellbogen.py` und `la2.png` Zeilen 1 und 3 | Spitze und Zeit aus der Aufnahme. Bisherige linke Spitzenwerte relativ zur Schultermitte im Spiel bei 60 Hz aus den Knochenorten, Axt leicht 16,85 m/s in Bild 56 und Speer Block 12,32 m/s in Bild 15. | Der Vergleich läuft in Node am Rig. In der Schulterrolle löst die Nähe der Hände allein keinen zweiten Griff mehr aus. Die aktive Spitzenbahn bleibt auf 5 cm begrenzt. Die Umrechnung der Aufnahme ist kinematisch. Der Test ersetzt die Kontrolle im laufenden Spiel nicht. |

Beide Fotos wurden vor Ort erneut geprüft und dienen nur der Anschauung. Keine neuen Dateien oder Daten Dritter im Spiel. Der [numerische Löser](../src/spieler/kimodonachlauf.ts) korrigiert beide Arme auf demselben Ast. Beim großen Spitzenweg liefert der bisherige rechte Schulterkreis den Startwert rechts. Nur bei Restfehler folgt ein zweiter Durchgang mit geringerem Gewicht der Haltungsvorlieben. Die Gelenkfenster bleiben bestehen. Die Grenzwerte für den Schwenk im Hieb von links 900 und rechts 600 Grad/s sind Übertragungswerte aus [anatomie.json](../content/anatomie.json). Sonst gilt das vorhandene Schultertempo. Gewichte, Suchschritte, die Umschaltung bei 0,55 m Spitzenweg im Hieb und 0,26 m sonst sowie die inneren Sicherheitsabstände sind numerische Setzungen. Beim Öffnen bleibt eine halbe Eindringtoleranz von 0,5 mm als Reserve am Finger.

Der [60-Hz-Test](../tests/anatomielauf.ts) prüft in jedem Bildpaar die Weltorte nach Abzug der jeweiligen Schultermitte wie in `ellbogen.py`. Je Seite gilt höchstens das 1,2-Fache des Handgelenktempos in m/s plus 2 m/s. Ab dem Vorlauf zählen Richtungswechsel nach mehr als 15° Weg vom letzten Extremwert, höchstens zwei je Schlag. Zusätzlich zur Kapselprüfung von Runde 27 wird die Gesichtshöhe sowohl im Schulterrahmen als auch gegen die Brustebene und Welthöhe geprüft. Mehr als 5 cm über Schulterhöhe bei weniger als 12 cm seitlichem Abstand ist nur beim Ausholen über Kopf erlaubt. Quer zum Stiel gelten höchstens 2 cm. Greifbefehl und die Stellung aller 15 Fingerglieder werden getrennt bis zum Ende der aktiven Phase verfolgt. Diese Grenzen stammen aus dem Auftrag kimodo28.

Die [Filmprobe](../tests/kimodotragen.test.ts) verwendet je 300 Bilder ab null. In Bild 18 Taste 2 oder 3, in 90 J, in 192 I. Dazu bleiben die kürzeren Folgen aus Runde 27 erhalten. Beide Trefferphasen müssen tatsächlich eintreten. Die Kapselprüfung hat keine Ausnahmen für einzelne Bilder.

### CPU-Vergleich und verbleibende schnelle Bewegungen

Ein lokaler Durchlauf je Stand in Node mit `performance.now()` um die Aufrufe von `Kimodoarm.stelle` und in Runde 28 zusätzlich `gemeinsam`. Die darin aufgerufene rechte Suche zählt nur einmal. Jeweils die Summe für beide Arme ab Bild 1 in `leicht`, `schwer`, `block`, `schritt_seite` und `rolle` des Anatomietests für Axt und Speer. Über 1.406 Bilder im Mittel 285,83 µs auf `5952591e` und 219,83 µs mit kimodo28. Die Messung erfasst weder die Hautprüfung noch die gesamte Bildzeit im Spiel.

| Linker Ellbogen gegen die Schultermitte im Test | Axt, m/s und Bild | Speer, m/s und Bild |
|---|---|---|
| Leicht | 8,08 in 23 | 10,24 in 127 |
| Schwer | 10,35 in 112 | 11,04 in 86 |
| Block | 7,19 in 60 | 7,83 in 7 |
| Seitlicher Schritt | 4,19 in 116 | 8,90 in 116 |
| Rolle | 10,21 in 88 | 12,97 in 87 |

Das Tempo bleibt in jedem geprüften Bild innerhalb der Grenze relativ zur Hand. Die absoluten Spitzen beim Lösen und in der Rolle bleiben für die Filmkontrolle relevant. Die Bildnummern gehören zur CPU-Folge und lassen sich nicht direkt mit den Spielaufnahmen der Leitung gleichsetzen.

## Runde 29 am 29.12.2026 · D1463

| Vorlage und Fundstelle | Merkmal und Maßstab | Übertragung und Abweichung |
|---|---|---|
| `.cache/bewegung/anatomie/neu/lb3.png` unten, Axt in kimodo25 und 28, Bilder 110, 113, 116 und 122. Foto 6 aus Runde 28. Waffenclips in `held-clips.glb` ([Herkunft](../assets/HERKUNFT.md)) | Die Schneide trifft zuerst. Maßgeblich für Axt, Klinge und Speerblatt ist die Drehung um die lokale Y-Achse des Schafts vor der Griffkorrektur im jeweiligen Spielbild. | Die [Waffenführung](../src/spieler/kimodofuehrung.ts) übernimmt nach der Hautprüfung nur den Drehanteil um den Stiel. Die Hand darf um den Griff gleiten. Die Spitzenbahn und die Grifforte bleiben dabei erhalten. In der ersten Hälfte des Vorlaufs klingt der anfängliche Winkelversatz aus. Nach dem Hieb geht der Griff mit höchstens 900°/s aus dem bisherigen Handwechsel in die Tragehaltung zurück. Beides sind Übergangssetzungen. |
| `.cache/referenz/waffenhaltung/5-speer-stoss.jpg`, `lb3.png` oben und `rechts.py` neben dem Bild, `speer_leicht` 60–110 | Hinterer Ellbogen unten, seitlich hinter der Hand. Foto 5 verdeckt den hinteren Arm teilweise. Die 0,20 m unter der Schulter stammen aus dem Befund der Leitung zu kimodo27. | Die [Armführung](../src/spieler/kimodoarm.ts) nimmt die Beugeebene wie links aus dem vorigen Bild mit. Bei beweglichem Speergriff zieht die Ruhelage den Ellbogen nach unten außen. Geprüft werden das Weltlot und die Achse von `spine_02` zum Hals senkrecht zur Schulterlinie. Die Streckung darf die Tiefe verringern. Die Gewichte des Lösers und seine Reserven von 2 cm und 5 mm sind numerische Setzungen. |

Fotos 5 und 6 wie in Runde 28 örtlich geprüft, nur zur Anschauung. Keine neuen Fremddaten oder Spielassets. Die Anpassung ist kinematisch. Reibung und das Drehmoment beim Gleiten der Hand werden für die Übertragung der vorhandenen Clipbahn nicht simuliert.

Der [Spielbildtest](../tests/anatomielauf.ts) kippt die Clipachse auf die fertige Schaftachse und vergleicht die beiden Schneidenrichtungen um diese Achse. Die Grenzen aus dem Auftrag sind 10° vom Scheitel bis zum Ende der aktiven Phase und 25° in der Erholung. Als Sprung zählt eine Änderung des Winkelfehlers über 15° je Bild bei 60 Hz, abgeleitet vom Handwechsel im Hieb. Der rechte Speerellbogen darf in keiner geprüften Bewegung über die Schulter steigen, außer die rechte Hand liegt vor der Korrektur über dem Kopf. Für den leichten Stoß gelten 8,3 m/s relativ zur Schultermitte und während des Treffers die Lage seitlich hinter der Hand. In den Bildern 60–110 gilt diese Lage durchgehend und die mittlere Tiefe muss näher bei 20 cm als bei Schulterhöhe liegen. Die Grenzen für Winkel und Höhe schlugen auf `25f823a2` an. Die Kontrolle im Spiel übernimmt die Leitung.
