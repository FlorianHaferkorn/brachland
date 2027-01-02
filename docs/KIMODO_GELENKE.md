---
last-reviewed: 2027-01-01
shelf-life-days: 90
---
# Kimodo · Gelenke und Querschnitte, Runden 12, 21 und 23 bis 32

Rechenprotokoll vom 28.12.2026 zu D1338, D1339 und D1463. Alle Angaben gelten für die Probe `?kimodo=1` am weiblichen Waldläufermodell mit menschlichen Maßen. Die Messung läuft in Node auf der CPU. Sie belegt weder die Wirkung im Film noch die Bildzeit.

## Verfahren der früheren Runden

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

## D1463 · Kimodo30 · Die Aufnahme führt

Stand 29.12.2026, ausgehend von `7fbbe421`. Der Schalter bleibt `?kimodo=1`, Vorgabe aus. Die Tabellen der älteren Runden gelten für den jeweiligen Stand. Die Werte unten beziehen sich auf die Wiederholung der beanstandeten Prüfungen.

### Vorlagen und Übertragung

| Fundstelle | Merkmal und Maßstab | Umsetzung und Abweichung |
|---|---|---|
| CMU Graphics Lab, `.cache/referenz/cmu-lauf/`, 16_45, 16_46, 16_35, 09_01, 35_17. Auswertung der Leitung in `.cache/bewegung/axt/arme.py` und `kopf.py` | Ellbogen 97–143°, Änderung je Schritt 25–45°, Oberarm −7 bis 17° abgespreizt, Hände 55–120 % einer halben Schulterbreite, Sprintneigung 3–6°. | Die fünf Läufer dienen als Vergleich. Der unmittelbare Sollwert ist das tatsächlich gespielte Bild von `Auf_Lauf` samt Mischung am Spielrig. Schultergürtel, Arme und Kopf kommen aus derselben Phase. Für CMU 16_45 und 16_46 ergeben sich auf 0,876 m Beinlänge 0,376921 m Schulterbreite und 0,304659 bzw. 0,313116 m Oberarmlänge. Die [Übertragung](../src/spieler/kimodolauf.ts) berücksichtigt die kürzeren Oberarme und schmaleren Schultern des Spielrigs. In der synthetischen Wende ersetzt der phasengleiche Queranteil aus dem Laufclip die Abspreizung der Wendespur. |
| CMU 143_03, 102_24, 102_25, 76_11, 127_24, 16_02, 16_07 und 49_05. Schnitte, Umrechnung und Rechte im [Herkunftsregister](../assets/HERKUNFT.md) | Antritt, Ausweichrichtungen, Schulterrolle und drei Sprünge. 60 Bilder/s am Rig. Drehung des Kopfes gegen die Brust. | Bindepose und Scharnierachsen des Rigs umrechnen. Nur bei Überschreitung auf den vollen Umfang projizieren. Beim Schritt Hals und Kopf vor der Waffenblende speichern. Beim Übergang aus dem Griff die erreichte rechte Armstellung für die Trägheitsblende übernehmen. Für den Hieb nach Schritt oder Rolle zählt die zuletzt gezeigte Stellung. Beim langsamen Sprung aus CMU 16_07 geht bei 1,10-facher Abspielrate die Antrittsbewegung über 99 statt 90 ms zurück. Die Blickhilfe darf höchstens 15° beitragen. Die harte Grenze geht vor, wenn bereits die Aufnahme sie überschreitet. |
| Gepackte Waldläuferin `w-waldlaeufer-fein.glb`, D923, Feldjacke am Attribut `_saum`, Gewichte und Längen des vorhandenen Rigs | Verformte Dreiecke an Rumpf, Unterarmen und Händen in m. | [Kontaktprüfung](../src/spieler/kimodojacke.ts) zuerst am Netz, dann Ausweg nach vorn, seitlich höchstens 0,06 m laut Auftrag. [Schnitt der Feldjacke](../tools/gaengerschnitt.mjs), Funktion `feldjacke`, 21 mm Luft am Rumpf, 13 mm am Ärmel, Schnittweite 1,07. Bei Schnitt mit dem verformten Netz geben zwei getrennte relative Formen bis zum geschätzten Spiel des Stoffes nach. Die Suche nimmt den Korrekturweg bis zur Kontaktgrenze zurück. Die radiale Verformung ist eine Näherung. Der Stoff hat keine simulierte Steifigkeit. |
| `.cache/referenz/waffenhaltung/QUELLEN.md`, Foto 1, Andreas Lehner, Santa Elena, und Foto 3, Pacific Southwest Region 5, Rose Parade 2015, beide CC BY 2.0 | Tragen im Stand und Gang, 42° und 13° in der Bildebene, Faustbreite am Spielrig 0,105 m. | Die Fotos dienen ausschließlich der Anschauung für Stand und Gang. Im Lauf gelten 82 % Oberarmschwung in der Laufebene und 85 % Ellbogenwechsel mit einem Schlüssel Nachlauf bei 60 Hz. Die Drehung des Beckens ändert den gemessenen Anteil am Oberarm. Die Überblendung dauert mindestens 0,40 s, ein Schritt bei 150 Schritten/min. Die Zeit und die Anteile sind Übertragungsentscheidungen innerhalb der Vorgaben. |
| Speer des [Waffenbaukastens](../content/waffenteile.json), Referenzkopf und Referenzschaft. Laufspur wie oben. | Massen in kg, Längen und Schwerpunktabstände in m. | Die Griffhand sitzt beim Laufen am massengewichteten Schwerpunkt von Kopf und Schaft. Dort verschwindet das statische Drehmoment der Gewichtskraft. Oberarmschwung 60 % als Mitte der Vorgabe, Abspreizung höchstens 20°, leichte Beugung aus der bestehenden Standpose. Die Hand gleicht die Neigung aus. Die Bewegung ist kinematisch, eine Messung des dynamischen Griffmoments liegt nicht vor. |

**Grenzen der Waffenübertragung.** Am hinteren und vorderen Umkehrpunkt muss die Schneide nach vorn unten weisen. Die 85 % beziehen sich auf den Wechsel der Beugung. Der untere Bezugspunkt der Laufspur von 103° wird dafür auf 10° im bestehenden Griff versetzt. Der Ellbogen bleibt dadurch deutlich gestreckter als in der freien Aufnahme. Das Handgelenk nutzt den vollen Bereich bis 60° Streckung und 30° zur Kleinfingerseite. Die Schräglage zwischen den beiden vorhandenen Griffen beträgt 12,5°. Der Abstand ergibt sich aus der Innenkante des geladenen Waffennetzes einschließlich Handschutz bzw. Haube und der Auflage in der Hand mit 1 mm Reserve. Wenn das Schienbein mehr Platz braucht, als der Handweg zulässt, weicht der Rumpf seitlich aus. Eine Gegendrehung erhält die Orientierung der Brust. Das ist eine kinematische Übertragung für die Trennebene, keine Messung aus einer Aufnahme mit Werkzeug.

**Stützbahn und Gepäck.** CMU 16_45 und 16_46 liefern die Phase bei 4,2 m/s mit 171,43 Schritten/min. Für 6,5 m/s gehen zwei Drittel des logarithmischen Tempoverhältnisses in die Schrittlänge und ein Drittel in die Frequenz. Daraus folgen rund 1,97 m und 198,29 Schritte/min. Der Stiefel löst über 40 ms, rund die halbe Kontaktzeit. Das sind Setzungen für die Übertragung. Beim Halt bleibt nach der letzten Stützkorrektur die Beinebene unter 12,001°. An der gepackten Feldjacke dient der freie Antritt aus CMU 143_03 als Vorlage für den Platz am Gurt. In Bild 26 fehlten an der Tasche 6,25 mm und in Bild 53 an der Axt 1,33 mm zum geforderten Abstand von 10 mm. Die Tasche sitzt 9 mm weiter innen und 3 mm weiter hinten, um 3° gedreht. Die Axt sitzt 3 mm weiter innen.

Die vorhandenen BVH-Fassungen von Bruce Hahne beruhen auf Daten des Carnegie Mellon University Graphics Lab. CMU gestattet die Nutzung im Spiel auch kommerziell, den separaten Weiterverkauf der Daten auch in umgerechneter Form nicht. Die Fotos und lokalen Rohdaten werden nicht mitgeliefert. Keine neuen Modelle oder fremden Spielassets. Die Kampfwerte bleiben unverändert.

### Prüfung am Spielrig

`node --import tsx tests/kimodoaufnahme.test.ts --bericht` liest im selben 60-Hz-Aufruf die gespielte Mischung nach dem Mixer und das fertige Bild. Beim Sprung zählt die eigene Sprungspur. Für die Richtungen gilt das Koordinatensystem aus `arme.py` mit der waagerechten Hüftachse und der mittleren halben Schulterbreite. Die Prüfung kontrolliert die Extremwerte jedes Bildes. Die Vergleichsbereiche der Leitung beruhen teilweise auf Perzentilen und sind getrennt zu lesen.

Je Winkel gelten 6° Median, 15° Maximum und 85–115 % Ausschlag. Mehr als 0,15 s innerhalb von 0,5° bei über 5° Bewegung der Vorlage zählen als Klemme. Rechts gelten beim Tragen im Lauf die waffenspezifischen Ausschläge. Der linke Arm wird zusätzlich mit dem freien Lauf verglichen. Die lokale [Netzprobe](../tests/kimodojacke.test.ts) verwendet einen unabhängigen Dreieckstest mit MeshBVH. Sie deckt einzelne Clips ab. Der Vergleich in der Szene enthält zusätzlich die Übergänge, Stützbindung und Griffe.

### Geänderte Prüfungen

| Bisherige Vorgabe | Prüfung in Runde 30 |
|---|---|
| Nach 0,5 s höchstens 60 % des Bewegungsbereichs | Bei einer Aufnahme gilt der volle Bereich. Die Prüfung der Dauer bleibt an den Fingern und die Prüfung des engeren Handfensters beim Tragen im Stand und Gang. |
| Beugung im Waffenlauf 25–70° und mindestens 20° Wechsel | Klinge und Axt folgen mit 80–90 % des Ausschlags der Beugung und des Oberarms. Die Grenzen für Stand und Gang bleiben bestehen. |
| Rechter Handweg unter 65 % des linken, Reihenfolge Axt, Speer, Klinge | Ausschlag aus derselben Laufphase, beim Speer 50–70 % des Oberarms und maximal 20° Abspreizung. |
| Mindestens ein Bild Nachlauf | Im Lauf mit Klinge und Axt 0–40 ms, über den Verlauf bestimmt. Im Gehen bleibt der bisherige Nachlauf. |
| Unveränderte Speerspitze beim Tragen | Im Stand und Gang wie bisher. Im Lauf Schwerpunkt in der Hand und Abweichung von der Waagerechten bis 3° als Prüfsetzung für „kaum“. |
| Ellbogen im Rückschwung bei 120–145 % in beiden Ärmelprüfungen, Abspreizung 3–12° im Zyklus | Kontakt der verformten Flächen, Seitenweg bis 6 cm, Armwinkel gegen die Aufnahme und Abstand der Hände 50–135 %. Die Netzprobe kontrolliert auch, dass ein freier Arm unverändert bleibt. |
| Im Sprint steigende Armweite, 95–125° im Filmfenster, Hand 12–22 cm unter dem Kopfansatz, 78–105° Oberarmweg, über 30° Ellbogenwechsel zwischen den Umkehrpunkten, 20–35° Verwindung und 1–12° Verzug je Wirbel | Vergleich der Oberkörperspuren an jedem Schlüssel und der fertigen Schulterdrehung gegen das Becken. Schrittweite, Kniehub und Tiefe werden weiterhin nach Tempo geprüft. |
| Blickruhe mit festen Schwingweiten, Kopfnicken beim Antritt gegen die lokale Y-Achse von 143_03, Kinnweg der Rolle 37,31°, Kopfspanne im Mischlauf auf 0,01° gleich | Kopf gegen Brust nach Umrechnung der unterschiedlichen Bindungen. Median, Maximum und Ausschlag je Achse, auch beim Antritt und Einrollen. Die Rohachse vor dem Übertragen in [aufnahmeclips.mjs](../tools/aufnahmeclips.mjs) und die Kopfachse am Rig haben unterschiedliche Ruhelagen. |
| Kopf im Schritt am Weltziel, Blickfenster 10°/25°/15° | Seitneigung höchstens wie aufgenommen, Hilfe bis 15° beim Kurswechsel, volles Kopftempo relativ zur Brust. |
| Waffenbahn der Hut beim Schritt und Einrollen, Schutzhand wie im Hieb unter Gesichtshöhe | Die rechte Hand wird beim Schritt und in der Rolle gegen den Griff geprüft. Die Schutzhand und der hohe Ellbogen folgen der Aufnahme. Der Abstand der beiden Arme bleibt geprüft. Ab dem Hieb gelten weiter die harten Grenzen für Griff, Spitze und Schneide. |
| Symmetrische 15° am Handgelenk vor der Anatomie | Dieselben anatomischen Grenzen auf beiden Stufen, Strecken/Beugen −60° bis 70°, Kleinfinger/Daumen −30° bis 20°, Drall ±80°, Beugung im Ellbogen bis 150°. |

### Vorher und nachher

Die Leitung fand in `knochen1.json` und `knochen2.json` beim Laufen fast durchgehend 90° Beugung, rechts mit Waffe 11–57°. Die Handabstände lagen frei bei 112–206 %, mit Machete links bis 283 % und rechts bei 191–254 %. Die Abspreizung erreichte links 44° und am Speerarm 55–69°. Für die Kopfneigung nannte sie im Sprint 1,0° und im Schritt 53° gegen die Brust. Diese Spielmessung bleibt nachzuholen. Die 3–6° der realen Läufer aus `kopf.py` beziehen sich auf die Kopfhochachse und die über die Strecke gemittelte Hüftquerachse zwischen dem zweiten und 98. Perzentil. Der folgende Winkelvergleich erfasst die gesamte Spanne gegen die Brust.

CPU-Test mit `--bericht` am gepackten Spielrig. Je Feld stehen der Median und der größte absolute Fehler in Grad, dessen Bildnummer und der Ausschlag relativ zur jeweils gespielten Spur. Der Nachlauf folgt in ms, soweit bestimmt. Durch die Änderungen beim Übertragen sind die Vergleichsspuren an beiden Ständen teilweise verschieden. Für die Hände steht der Bereich in Prozent mit dem Bild des Maximums.

| Folge und Merkmal | 7fbbe421 | Kimodo30 |
|---|---|---|
| Freier Lauf, Kopfnicken | 6,39° / 7,71° Bild 124 / 86,7 % | 0,00° / 0,00° Bild 109 / 100,0 % |
| Freier Lauf, Kopfneigen | 5,02° / 8,13° Bild 137 / 80,1 % | 0,00° / 0,00° Bild 108 / 100,0 % |
| Freier Lauf, Kopfdrehen | 2,06° / 4,52° Bild 201 / 137,3 % | 0,00° / 0,00° Bild 109 / 100,0 % |
| Freier Lauf, Schulter gegen Becken | 0,00° / 0,00° Bild 110 / 100,0 % | 0,00° / 2,47° Bild 186 / 100,0 % |
| Freier Lauf, Oberarm vor links | 0,00° / 0,10° Bild 182 / 100,2 % | 0,00° / 0,65° Bild 150 / 100,1 % |
| Freier Lauf, Oberarm vor rechts | 0,01° / 0,48° Bild 161 / 100,0 % | 0,00° / 12,81° Bild 146 / 87,2 % |
| Freier Lauf, Abspreizung links | 0,04° / 0,35° Bild 182 / 99,9 % | 0,00° / 1,46° Bild 167 / 99,8 % |
| Freier Lauf, Abspreizung rechts | 0,09° / 1,09° Bild 161 / 101,2 % | 0,00° / 4,19° Bild 143 / 100,0 % |
| Freier Lauf, Ellbogen links | 20,13° / 48,52° Bild 151 / 0,0 %, Klemme | 0,00° / 0,00° Bild 192 / 100,0 % |
| Freier Lauf, Ellbogen rechts | 25,67° / 51,00° Bild 176 / 5,3 %, Klemme | 0,00° / 0,00° Bild 166 / 100,0 % |
| Freier Lauf, Drall links | 0,03° / 0,06° Bild 168 / 100,3 % | 0,00° / 0,00° Bild 197 / 100,0 % |
| Freier Lauf, Drall rechts | 0,03° / 0,11° Bild 108 / 99,5 % | 0,00° / 0,00° Bild 213 / 100,0 % |
| Freier Lauf, Hand links | 124,8…202,1 % Bild 135 | 67,4…130,0 % Bild 133 |
| Freier Lauf, Hand rechts | 111,8…196,7 % Bild 156 | 53,3…131,7 % Bild 188 |
| Antritt, Nicken | 13,53° / 17,47° Bild 50 / 39,4 % | 0,00° / 10,77° Bild 6 / 91,3 % |
| Antritt, Schulter | 0,05° / 0,26° Bild 14 / 99,9 % | 0,14° / 2,43° Bild 69 / 113,2 % |
| Sprint, Neigen | 5,10° / 8,12° Bild 159 / 79,4 % | 0,00° / 0,00° Bild 119 / 100,0 % |
| Sprint, Ellbogen links | 8,85° / 44,08° Bild 171 / 91,4 %, Klemme | 0,00° / 0,00° Bild 166 / 100,0 % |
| Seitenschritt, Neigen | 37,64° / 59,50° Bild 33 / 94,7 %, Klemme | 0,00° / 2,66° Bild 38 / 100,0 % |
| Rolle, Nicken | 48,52° / 53,59° Bild 82 / 110,7 %, Klemme | 0,70° / 4,72° Bild 68 / 88,0 % |
| Rolle, Oberarm vor rechts | 0,00° / 10,82° Bild 56 / 104,6 % | 0,00° / 12,18° Bild 51 / 101,6 % |
| Sprung, Drehen | 5,24° / 6,31° Bild 94 / 92,3 % | 0,00° / 0,49° Bild 73 / 100,0 % |
| Klinge im Lauf, Oberarm vor rechts | 8,64° / 17,70° Bild 153 / 72,6 %, 53,33 ms | 9,90° / 14,76° Bild 153 / 83,9 %, 20,00 ms |
| Klinge im Lauf, Ellbogen rechts | 77,00° / 88,10° Bild 129 / 97,5 %, 53,33 ms | 95,38° / 100,50° Bild 131 / 85,0 %, 16,67 ms |
| Klinge im Lauf, Hand links | 124,7…241,4 % Bild 177 | 66,8…130,1 % Bild 133 |
| Klinge im Lauf, Hand rechts | 199,9…259,0 % Bild 157 | 104,5…134,5 % Bild 186 |
| Klinge im Sprint, Oberarm vor rechts | 10,97° / 21,45° Bild 168 / 84,6 %, 56,67 ms | 10,82° / 14,93° Bild 172 / 89,4 %, 20,00 ms |
| Axt im Lauf, Oberarm vor rechts | 9,44° / 20,28° Bild 148 / 66,0 %, 76,67 ms | 9,87° / 14,78° Bild 153 / 83,8 %, 20,00 ms |
| Axt im Lauf, Ellbogen rechts | 77,45° / 91,41° Bild 131 / 88,8 %, 73,33 ms | 95,38° / 100,50° Bild 131 / 85,0 %, 16,67 ms |
| Axt im Lauf, Hand links | 124,7…241,4 % Bild 177 | 66,8…130,1 % Bild 133 |
| Axt im Lauf, Hand rechts | 200,0…251,8 % Bild 158 | 107,5…134,5 % Bild 186 |
| Axt im Sprint, Oberarm vor rechts | 13,32° / 26,52° Bild 169 / 77,3 %, 80,00 ms | 10,79° / 14,93° Bild 172 / 89,3 %, 20,00 ms |
| Speer im Lauf, Oberarm vor rechts | 27,64° / 47,88° Bild 156 / 46,5 %, -96,67 ms | 11,81° / 22,80° Bild 154 / 58,8 %, 16,67 ms |
| Speer im Lauf, Ellbogen rechts | 47,84° / 76,48° Bild 177 / 32,9 % | 95,66° / 121,00° Bild 176 / 0,0 %, Klemme |
| Speer im Lauf, Hand links | 124,3…240,3 % Bild 177 | 66,8…130,1 % Bild 133 |
| Speer im Lauf, Hand rechts | 214,9…266,2 % Bild 148 | 120,0…134,6 % Bild 159 |
| Speer im Sprint, Oberarm vor rechts | 25,52° / 46,60° Bild 174 / 39,1 %, 6,67 ms | 12,85° / 22,97° Bild 174 / 62,4 %, 16,67 ms |
| Speer im Zielschritt, Drall rechts | 11,51° / 68,37° Bild 14 / 199,4 % | 0,00° / 0,00° Bild 96 / 100,0 % |

### Stand der Abnahme

Der [Aufnahmevergleich](../tests/kimodoaufnahme.test.ts) hatte vor der Nacharbeit 93 Befunde. Jetzt bestehen alle 56 Folgen. Eine zusätzliche Gegenprobe kontrollierte unmittelbar nach jeder Jackenkorrektur die verformten Dreiecke. Kein gemeldeter Schnitt blieb an dieser Stelle übrig. Die unabhängige MeshBVH-Probe für Lauf, Sprint und Antritt bestand auch mit den beiden Druckformen. Spätere Änderungen im Bild, weitere Figuren und andere Ausrüstung sind dadurch nicht abgedeckt. Der [Anatomietest](../tests/anatomie.test.ts) mit `--abnahme` prüft 14.244 Bilder. Die fünf gemeldeten Fehler an Ellbogentempo, Fingern und Griff treten darin nicht mehr auf. In dieser Nacharbeit blieb jede Prüfung erhalten.

| Probe | Vor der Nacharbeit | Nach der Nacharbeit |
|---|---|---|
| Sprintwende 6,5 m/s, Abspreizung | 40,76° | 21,41° bei erlaubten 22° |
| Sprintwende 6,5 m/s, zweite Differenz der Armposition | 4,316 cm/Bild² | 3,684 cm/Bild² bei erlaubten 3,901 cm/Bild² |
| Schulterdrehung im freien Antritt | 227,8 % der Aufnahme | 113,2 % |
| Speer im Zielschritt, größter Drallfehler rechts | 64,53° | unter 0,01° |
| Machete und Axt, größte Neigung im Sprint | 60,06° und 60,26° aufwärts | 3,00° und 3,08° abwärts |
| Größter Handabstand über Lauf und Sprint | 200,4 % | 134,7 % |

Die freien Laufellbogen übernehmen 39,95° und 37,33° Wechsel. Links stimmen die vier gemessenen Armwinkel im Lauf und Sprint mit jeder Waffe mit dem freien Arm überein. Die Handabstände ändern sich durch die mitbewegte Schultermitte und die Bezugsbreite. Am Speer bleibt die Beugung im Lauf bei 20°. Die ruhige Haltung fällt unter die geforderte Ausnahme für den Speerarm. Der Schaft weicht im Sprint um höchstens 1,34° von der Waagerechten ab.

**Offen bleibt die Mindestspanne der linken Hand.** Der [Spieltest](../tests/kimodospiel.test.ts) prüft vor der anatomischen Waffenführung den größten Abstand zweier Handorte relativ zum Becken. Der zusätzliche freie Durchlauf endet vor dem Block. Für jede Waffe müssen Bildnummern, linke Handorte und linke Spanne mit dem freien Durchlauf übereinstimmen. Die Rechentoleranz von 10⁻⁹ m deckt Rundungsfehler der Weltmatrizen ab. Die bisherigen Mindestwerte bleiben verbindlich und der Test meldet alle sechs Unterschreitungen gemeinsam.

| Folge bei 60 Hz | Bilder bei Zieltempo | Links frei | Links mit jeder Waffe | Gefordert links | Rechts mit Klinge / Axt / Speer |
|---|---:|---:|---:|---:|---:|
| Lauf bei 4,2 m/s | 86 | 29,33 cm | 29,33 cm | > 35 cm | 16,87 / 16,27 / 15,85 cm |
| Sprint der Spielprobe bei 8,5 m/s | 79 | 28,55 cm | 28,55 cm | > 55 cm | 19,83 / 18,43 / 18,76 cm |

Die Spielprobe verwendet in Node das Standardtempo aus `bewegung.json`. Der phasengleiche Vergleich am fertigen Rig prüft den Kimodo-Sprint bei 6,5 m/s. Die beiden Mindestwerte links stammen aus der Zeit des Gegenschwungs bei Last und der synthetischen Sprintspur. Für die Gegenprobe an den fünf oben genannten CMU-Dateien gilt der Ausschnitt aus `arme.py` ohne die ersten und letzten fünf Bilder. Die Spanne von `LeftHand` relativ zu `Hips`, auf 0,876 m Beinlänge skaliert, beträgt 29,00 cm (16_45), 31,44 cm (16_46), 24,14 cm (16_35), 31,89 cm (09_01) und 27,75 cm (35_17). Keine dieser Vorlagen belegt die geforderte Vergrößerung.

**Zwei verschiedene Waffenbahnproben.** Der Anatomietest verlangt in der aktiven Phase höchstens 5 cm Verschiebung durch die Griff- und Anatomiekorrektur. Das besteht. Der reguläre [Ausweichtest](../tests/kimodoausweichen.test.ts) besteht ebenfalls. Sein zusätzlicher Aufruf mit `--waffenbahn` vergleicht den Hieb nach dem Ausweichen mit dem Hieb aus dem Stand. Er bleibt rot. Bei der Machete liegen die größten Differenzen für leicht und schwer bei 36,19 und 9,93 cm, bei der Axt bei 29,66 und 10,69 cm und beim Speer bei 14,17 und 39,63 cm. Es gilt weiterhin die Grenze von 5 cm.

Die Leitung übernimmt Spielkontrolle, Bilder und Bildzeiten. Aufruf am lokalen Spiel mit `?kimodo=1`. Mit W anlaufen, mit Umschalt und W sprinten, mit 1, 2 und 3 die Waffen vergleichen. Mit Richtung und K kurz ausweichen oder K zur Rolle halten. Den Anschluss mit J sowie den Sprung mit der Leertaste prüfen.

## Kimodo32 · CMU 104_53 für den ganzen Sprint

30.12.2026, D1463, auf dem vorgemerkten Stand kimodo30. Nur `?kimodo=1`. Die folgenden Werte stammen aus den BVH-Daten, aus den Rechnungen der Leitung und aus den CPU-Proben am gepackten Rig. Spielbilder, Bewegung am Bildschirm und Bildzeiten prüft die Leitung.

### Aufnahme und Übertragung

| Vorlage und Fundstelle | Merkmal und Maßstab | Umsetzung und Abweichung |
|---|---|---|
| CMU Graphics Lab, `.cache/referenz/cmu-lauf/104_53.bvh`, `.cache/bewegung/axt/sprint-vergleich.png` | 120 Hz, ab 1,70 s, Beinlänge auf 0,876 m übertragen. Gesucht sind 70–84 Bilder um den von der Leitung ermittelten Doppelschritt von 0,64 s. | `node tools/aufnahmeclips.mjs --sprint` wählt über 22 beckenrelative Gelenkorte das kleinste quadratische Nahtmaß. Bilder 209 bis einschließlich 285, RMS 9,17 cm vor der Blende über zwölf Bilder. `Auf_Sprint` liegt mit Meshopt und quantisierten Drehungen in der Sprungbank. [Urheber und Nutzungsrechte](../assets/HERKUNFT.md) wie bei den übrigen CMU-Clips. HOLD entfällt wegen Kurvenlage und abgespreizter Ellbogen. |
| 104_53, Hips bis Head, beide Collar bis Hand und UpLeg bis ToeBase | Linke Stützmitte 31/120 s nach Beginn, rechte eine halbe Periode später. Die mittlere Schultermitte liegt 11,0 mm vor Neck1. | Zwei Wiederholungen auf der gemeinsamen Uhr von `Kim_Lauf`. Zuvor trug der Sprint dessen Oberkörper über einer Beintabelle. Tabelle, künstliche Beckenkippung und Vorlauf entfallen. Die Übertragung auf die Clipuhr erhält die Winkel. Die Anpassungen am Rig stehen unten in der Nachprüfung. Die Armübertragung auf die schmalere Spielfigur dreht die Schlüsselbeine um 19,58° und übernimmt die seitliche Handlage relativ zur Schulterbreite. Rückführung bis zum bestehenden 50°-Anschlag. Bei Jackenkontakt weicht der Arm bis zur ersten freien Lage aus. Die vertikale Beckenbahn folgt dem Stützimpuls und der Schwerkraft. |
| `.cache/bewegung/axt/schwer.py`, Segmentanteile nach Winter, BVH-Kopf und `.cache/referenz/cmu-lauf/QUELLEN.md` | Betrag der Fallbeschleunigung bei 120 und 60 Hz in m/s². 143_01 ergibt 48,31 / 12,08, 143_02 43,75 / 10,94, 141_01 59,56 / 14,89 und 141_02 52,39 / 13,10. | Alle vier sind Trab bei 60 Hz. Die frühere Werkzeugwahl 143_01 entfällt. 104_53 liefert 11,31 bei 120 Hz. Am übertragenen Quellclip prüft `kimodoaufnahme` jeden Flug gegen 7–18 m/s² und die Gegenprobe bei doppelter Frequenz. Auf_Lauf ergibt 11,22 / 9,86 / 10,43 / 10,06 und Auf_Sprint 11,57 / 13,47 m/s². Das ist eine Schätzung aus Segmenten. |
| CMU 16_45 und 16_46 sowie 104_53, Spielrig vor der Waffenführung | Die Leitung fand in fünf Dauerläufen 21–37 cm vor und zurück. Die bisherigen 35 und 55 cm galten dem räumlichen Durchmesser, zuletzt 29,33 und 28,55 cm bei 4,2 und 8,5 m/s. | Die neue Prüfung misst bei 4,2 und 6,5 m/s längs der Laufrichtung jeweils die linke Hand relativ zum Becken. Ein eigener Mixer liest zu jedem Bild die gepackte Aufnahme in derselben Fußphase. Gefordert sind 90–110 %, Korrelation über 0,9 und mindestens Faktor 1,6 vom Lauf zum Sprint. Linke Hand mit jeder Waffe weiter bildgleich zur freien Hand. |
| `.cache/referenz/laeuferinnen/blatt1.jpg` Nr. 35 und `blatt2.jpg` Nr. 39 und 52, Angaben in `QUELLEN.md` | Lockere halbe Faust, Daumen am Zeigefinger. Nr. 35 gemeinfrei, Nr. 39 CC BY 2.0, Nr. 52 CC BY-SA 4.0, nur Anschauung. Winkelbereich 35–55° aus dem Auftrag. | Lauf vorher Grundgelenke 33,26–54,00°, Mitte 46,96–56,96°, jetzt je 48°. Daumenwurzel 18° aus dem Hautabstand. Lücke am ersten Schlüssel von 1,331 auf 0,165 Zeigefingerbreiten. Im Sprint 54° / 60°, bei tiefer Hand für den bereits geprüften Kuppenschluss nach Nr. 23 kurz bis 80° / 88,89°. Bezug Bund am Becken bei 0,932 m statt am Wirbel bei 1,055 m. Die Fotos liefern keine räumlichen Gelenkmessungen. |

Beim Bau weicht das übertragene Knie im Mittel um 0,18° und höchstens 3,25° von der BVH ab, der Oberschenkel um 0,14° und 2,45°, der Rumpf um 0,66° und 11,15°. Diese Werte schließen die Naht ein. Für den Bodenkontakt am Spielstiefel gilt die gesonderte Prüfung unten.

### Weg, Takt und Flug

Ein Schritt ist der Weg von einem Aufsatz zum nächsten auf der Gegenseite. Die Aufnahme umfasst 77 Bilder für zwei Schritte. Die Leitung gab gerundet 3,9 m/s und Faktor 1,67 an. Der ausgewählte Ausschnitt am Rig ergibt 3,9865 m/s und Faktor 1,6305. Vom logarithmischen Verhältnis entfallen wie bisher zwei Drittel auf die Länge und ein Drittel auf die Frequenz. Das ist eine Übertragungsregel. Der Laufanschluss bei 4,2 m/s und 1,470 m je Schritt und das Sprintende bestimmen die Potenz für Zwischentempi. Sie zeigen die tatsächliche Mischung auf dem Weg zu 6,5 m/s. Die Tempovorgabe bleibt unverändert.

| Tempo m/s | Schritt m | Schritte/min | Stütze ms | Flug ms | Länge × | Takt × | zusätzlicher Stützweg cm | Flugweg durch höheres Tempo cm | Flugweg durch längere Flugzeit cm |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 3,9865 Aufnahme | 1,279 | 187,0 | 154,2 | 166,7 | 1,000 | 1,000 | 0 | 0 | 0 |
| 5,0 | 1,584 | 189,4 | 135,9 | 180,9 | 1,238 | 1,013 | 6,48 | 16,89 | 7,10 |
| 5,5 | 1,650 | 200,0 | 119,6 | 180,3 | 1,290 | 1,070 | 4,32 | 25,22 | 7,52 |
| 6,0 | 1,712 | 210,3 | 106,0 | 179,3 | 1,339 | 1,124 | 2,16 | 33,56 | 7,60 |
| 6,5 | 1,772 | 220,1 | 94,6 | 178,0 | 1,385 | 1,177 | 0,00 | 41,89 | 7,39 |

Die Tabelle rechnet mit der mittleren Weite ohne die bestehende Streuung von ±0,15 %. Der Ballen liegt links 17, rechts 20 Bilder unter 68 mm. Der Stützweg von 61,46 cm bleibt im Vollsprint erhalten. Es ist dort kein zusätzlicher Beinwinkel für mehr Stützweg nötig. Bei den Zwischentempi stammt der Mehrweg am Boden aus der Mischung mit den 71,4 cm des Dauerlaufs. Er ist der Anteil, den die Beine bei festem Ballen überbrücken. Den Flugweg zerlegen wir exakt in die Tempodifferenz mal ursprüngliche Flugdauer und das Spieltempo mal zusätzliche Flugdauer. Allein eine längere Flugzeit erklärt die zusätzlichen 49,28 cm nicht. Aus dem Stützweg allein folgt kein eindeutiger Winkel für ein mehrgliedriges Bein.

Bei 6,5 m/s ergibt die Abtastung mit 60 Hz 1,769 m, 220,4 Schritte/min, 94,8 ms Stütze und 177,4 ms Flug. Die vertikale Beschleunigung der Beckenbahn liegt im freien Flug zwischen −9,8135 und −9,8063 m/s² bei Soll −9,81. Das Becken nähert den Schwerpunkt an. Ein halber Kosinusbogen während der Stütze liefert den Gegenimpuls. Es gibt keine getrennte Kraftmessung an den Füßen. Die Obergrenze von 235 ersetzt die damit unvereinbare frühere Forderung von 258–268 bei der zusätzlichen 8,5-m/s-Probe.

Beim Aufsetzen und Abrollen wird die jeweilige Kniebeugung aus der gepackten Aufnahme auf die Stützzeit übertragen. Der Ballen bleibt gebunden. Der Stiefel rollt beim Aufsatz bis 45° ab. Die Schuhform und die Gelenkgrenzen begrenzen die Übertragung. Die Sohlenlösung hat 0,05 mm Rechenreserve. Im Stand bleibt der Ballen beim Wechsel der tiefsten Stiefelecke derselbe Bezugspunkt.

### Lasten und Waffen

Die Leitung maß an `.cache/bewegung/axt/b1.png`, `b2.png` und `film.py` 10–42° Ellbogenbeugung mit Waffe und 91–141° frei. Grundlage für den neuen Waffenarm sind dieselben Aufnahmen wie für den freien Arm und die Winkelgrenzen aus dem Auftrag. Die bisherige Richtungsprüfung der Klinge nach vorn unten im Lauf entfällt. Die neue Prüfung verlangt die Laufebene, die aufwärts gerichtete Klinge, mindestens 15 cm seitlichen Abstand der Spitze zum Kopf und ein neutrales Handgelenk bis 15°. Die Stand- und Gehhaltungen nach Foto 1 und 3 bleiben erhalten. Für die Axt gilt der Schwerpunkt des Referenzkörpers aus dem Waffenentwurf bei 0,730 − 0,5267 = 0,2033 m unter der Spitze. Die Schneide weist abwärts, das Stielende nach hinten. Der Speer bleibt waagerecht und der Ellbogen muss um mindestens 12° wechseln.

Die Pendelprobe misst relativ zum tragenden Knochen in der Reihenfolge ZXY. Über 84 Bilder bei 60 Hz ergaben sich folgende Maxima in Grad. Die längere Testfolge prüft die Grenzen 8° quer und 12° längs zusätzlich.

| Last und Bezug | Lauf vorher → nachher quer / längs | Sprint vorher → nachher quer / längs |
|---|---|---|
| Leere Scheide am Becken | 20,92 / 0,03 → 7,97 / 0,03 | 21,00 / 0,20 → 8,00 / 0,63 |
| Speer an spine_03 | 2,71 / 0 → 2,71 / 0 | 2,71 / 0 → 2,85 / 0 |
| Axt an spine_03 | 2,76 / 0 → 2,76 / 0 | 2,76 / 0 → 2,61 / 0 |

Die leere Scheide wich dem gehobenen Bein bis 21° aus. Im Lauf ist dieser Weg jetzt auf 8° begrenzt. Volle Scheide und Sprung bleiben unverändert. Die Gier des Speers von −13,22 bis 19,27° relativ zur Figur im Lauf kommt von der Brustdrehung. Die Rückenbefestigung braucht daher keine zusätzliche Dämpfung.

### Erste Übertragung vor der Nachprüfung des vollständigen Spieltests

| Vergleich am Spielrig | Lauf | Sprint |
|---|---:|---:|
| Linke Hand längs, eigene Aufnahme → Spiel | 20,60 → 22,54 cm | 53,78 → 53,69 cm |
| Verhältnis zur Aufnahme und Korrelation im selben Bild | 109,38 % und 0,921 | 99,84 % und 0,9999 |
| Freie Hände quer, links / rechts in halben Schulterbreiten | 67,4–130,0 % / 53,3–131,7 % | 50,2–133,6 % / 50,8–134,6 % |
| Klinge, Ellbogen, Oberarmweg / Ellbogenweg zur Aufnahme | 72,58–105,94°, 84,89 / 89,50 % | 60,34–86,05°, 86,00 / 82,32 % |
| Klinge, Neigung, kleinster seitlicher Spitzenabstand zum Kopf in der Spielprobe | 4,34–53,09°, 18,76 cm | 1,36–54,80°, 21,23 cm |
| Axt, Ellbogen, Oberarmweg / Ellbogenweg zur Aufnahme | 25,59–58,95°, 66,00 / 89,50 % | 26,19–51,97°, 65,91 / 82,57 % |
| Axt, Neigung gegenüber der Waagerechten | −18,47 bis 17,18° | −18,47 bis 19,49° |
| Speer, früher starr bei 20°, jetzt Ellbogenwechsel und Schaftneigung | 20,16°, unter 0,002° | 16,68°, unter 0,002° |

Die Werte zur Neigung stammen aus der Aufnahmeprüfung, die Werte zum Ausschlag von Klinge und Axt aus der Tragefolge mit einem Bild Nachlauf. Die Armwege beziehen sich dort auf die Laufrichtung. Beim Speer gilt weiterhin der eigene Ausschlag. Die Klinge darf gegenüber dem entsprechenden Aufnahmeschlüssel bis 35° öffnen. Die Neigungsgrenzen beschränken den Übertragungsraum. Der Griff bleibt an der Faust. Beim Ausholen für den leichten Hieb nach dem Lauf erreichte die gepackte Daumenhaut 1,15 mm Eindringtiefe. Die Führung korrigiert außerhalb der aktiven Phase nur den Überstand über 1 mm. Beim Lösen der zweiten Hand am Speer gilt die bisherige Grenze aus der Zielschrittprüfung von 1,2-mal Handtempo plus 2 m/s. Kampfparameter bleiben unverändert.

Bei der ersten Übertragung erreicht der Sprint den 2,38-fachen Handweg des Laufs. Im Ablauf Stand → Lauf → Sprint → Auslauf → Stand auf der Ebene bei 60 Hz sank der größte summierte Rutschweg je zusammenhängendem Ballenkontakt von 26,21 mm im ersten Übertragungsversuch auf 14,24 mm. Tiefste Netzprobe −0,416 → +0,009 mm. Die 26,21 mm beziehen sich auf die erste Übertragung von 104_53, nicht auf den alten Film. Der Wechsel der tiefsten Stiefelecke hatte beim letzten Schritt den Haltepunkt verschoben.

| Knieinnenwinkel nach der Nachprüfung bei 6,5 m/s, Mittel im ersten / letzten abgetasteten Kontaktbild | Aufsatz Aufnahme → Spiel | Abdruck Aufnahme → Spiel | Größter Betrag der Differenz beim Aufsatz / Abdruck |
|---|---|---|---|
| Links | 127,60 → 129,39° | 135,93 → 135,15° | 5,26° / 2,33° |
| Rechts | 137,21 → 135,28° | 130,13 → 133,62° | 4,23° / 5,60° |

Die Randbilder der BVH selbst liegen links bei 126,6 und 138,8°, rechts bei 145,1 und 132,3°. Die verkürzte Stütze umfasst im Spiel nur fünf bis sechs Abtastungen. Deshalb liest die Gegenprobe die Aufnahme zum jeweiligen Anteil der Stützphase und prüft auf höchstens 6° Abweichung wie beim Lauf.

### Nachprüfung der Trennebene am 30.12.2026

Die Trageprobe verlangt eine durchgehende vertikale Ebene zwischen dem äußersten Rumpf- oder Beinpunkt und der Innenkante der Waffe. Die Dreiecksprobe fand an den gemeldeten Stellen keinen Netzschnitt. Die zusätzliche Forderung an die Projektion bleibt bestehen. Alle Angaben betreffen die CPU-Probe am gepackten Rig.

| Folge aus dem Prüflauf | Überschneidung vorher in mm, Klinge / Axt | Bezug |
|---|---:|---|
| Lauf | 50,506 / 47,770 | Trageprobe, Bilder 139 / 138 |
| Sprintantritt | 14,315 / 17,229 | Trageprobe, Bild 90 |
| Ziehen im Lauf | 50,583 / 47,989 | Trageprobe, Bilder 157 / 156 |
| Gehen → Laufen | 49,552 / 44,271 | Anatomie, Bild 140 |
| Sprinthalt | keine / 4,963 | Anatomie, Bild 160 |

**Ergebnis.** Nach der Korrektur liegen in allen neun beanstandeten Folgen die Waffenpunkte vollständig außerhalb der geprüften X-Projektion. Die größte Überschneidung beträgt jeweils 0 mm. Im Lauf erreicht die Schulterdrehung mit Klinge 20,32° und mit Axt 20,53° gegenüber 21,10° der Aufnahme. Das entspricht 96,3 % und 97,3 %. Die rechte Hand bleibt bei höchstens 134,7 % und 134,9 % der mittleren halben Schulterbreite. Die linke Armbewegung besteht den bildweisen Vergleich mit dem freien Lauf.

**Vorlage und Übertragung.** Am gepackten Netz `w-waldlaeufer-fein.glb`, Teil `Female_Ranger_Feet`, liegt in Bild 139 mit Klinge die äußerste Ecke 7851 rund 194 mm hinter dem rechten Schultergelenk. Sie folgt mit 226/255 dem oberen Brustwirbel, 16/255 dem Schlüsselbein und 13/255 dem Oberarm. Die frühere Zuordnung zu Ecke 1439 war für dieses Bild falsch. Die Seitneigung unter der Brust verschiebt Griff und Brust zusammen. Sie schafft Platz am Bein, behebt aber diesen Überstand nicht. Eine reine Verschiebung der Hand würde von 133,6 auf etwa 163 % der halben Schulterbreite führen. Erlaubt sind 135 %.

[Kontakt](../src/spieler/kimodokontakt.ts) liest nach dem Anlegen die Innenkante aus den tatsächlichen Waffenpunkten und den Hebel der überstehenden Hautpunkte aus der Bindematrix und ihren Gewichten. Für die Projektion quer zur Laufrichtung mit Queranteil x und Tiefe z gilt x cos(w) − z sin(w) = x − Überstand. Die Reserve von 1 mm folgt der bisherigen Griffrechnung. Die [Führung](../src/spieler/kimodofuehrung.ts) verteilt die nötige Drehung zwischen oberem Brustwirbel und Schlüsselbeinen. Sie erhält die räumlichen Armrichtungen aus der Laufmischung von 16_45/16_46 und 104_53 samt Griff. Die linke Schulter folgt der ursprünglichen Schulterlinie bis zur Reichweite des Schlüsselbeins. Erreicht der freie Arm den Anschlag von 50°, gleicht die Brust den Überschuss um die Querachse aus.

**Abweichung.** Die zusätzliche Brustdrehung dient der vorgegebenen Trennebene. Sie verändert die Brustlage und damit auch den Blick im Raum. Der Kopf folgt weiterhin der Aufnahme relativ zur Brust. Die Rechnung ist kinematisch. Für den Lauf mit Werkzeug fehlen eine eigene Aufnahme und ein gemessenes Drehmoment. Die Korrektur setzt erst am Tragegriff ein. Während des Umgreifens nach der Landung führt die Schlaghand die Axt noch vor dem Körper. Dort gilt weiterhin die Griffprüfung. Stand, Gehen, Speer und freie Bewegung verwenden die bisherige Führung.

### Nachprüfung des vollständigen Spieltests am 30.12.2026

**Arme.** In CMU 104_53, Bilder 209–285, beträgt die Spanne des Oberarmwinkels zwischen dem 4. und 96. Perzentil links 93,53° und rechts 77,50°. Die Vorwärtsrichtung ist der horizontale Beckenweg von Bild 209 bis 286. Das sind 20,7 % Differenz. Der Spieltest zieht zusätzlich ein gleitendes Mittel über 43 Bilder ab und erlaubt 10 % Differenz bezogen auf die kleinere Seite.

[Übertragung](../src/spieler/kimodosprint.ts) und [Spielprobe](../tests/kimodospiel.test.ts) verwenden die gepackte Aufnahme. Die Schlüssel von `Kim_Sprint` bleiben bildgleich. Erst am Rig wird die Vor- und Rückführung beider Oberarme in gleicher Fußphase verglichen, um 21 von 42 Schlüsseln versetzt. Jeweils 35 % der Differenz gehen auf die Gegenseite. Die Summe der beiden Winkel bleibt dabei erhalten. Damit weicht die Bewegung jeder einzelnen Seite von 104_53 ab. Das ist der Kompromiss zwischen der Asymmetrie der Vorlage und der geforderten Seitengleichheit. Die zeitliche Glättung um die Aufnahmeschlüssel erhält die beiden Extremwerte je Spur. Der Waffenarm hat schon einen eigenen Nachlauf am Griff und braucht weniger Glättung. Eine Drehung im unteren Rücken um 8° wird oben zurückgenommen, damit die Armrichtung erhalten bleibt.

| m/s | Armschwung links / rechts in der 60-Hz-Filmprobe | Differenz | Beckenhub |
|---:|---:|---:|---:|
| 5,0 | vorher 66,02° / 57,99°, jetzt 63,34° / 61,36° | 13,84 → 3,24 % | 7,32 cm |
| 5,5 | 75,14° / 71,10° | 5,67 % | 7,07 cm |
| 6,0 | 87,14° / 82,45° | 5,69 % | 6,80 cm |
| 6,5 | 100,48° / 93,05° | 7,98 % | 6,54 cm |
| 7,0 | 101,38° / 93,74° | 8,15 % | 5,87 cm |
| 8,5 | 100,90° / 93,35° | 8,09 % | 5,47 cm |

Beim bildgleichen Vergleich der linken Hand mit dem jeweiligen Aufnahmeclip am Rig ergeben sich jetzt im Lauf 20,60 → 22,54 cm (109,38 %, Korrelation 0,921) und im Sprint 53,75 → 50,55 cm (94,04 %, Korrelation 0,995). Damit liegt der Sprint beim 2,24-Fachen des Laufs. Geprüft werden 90–110 % und mindestens das 1,6-Fache.

**Stiefel.** [Stützbahn](../src/spieler/kimodostuetze.ts) und [Fußbindung](../src/figur/laufzeit.ts) lesen die Winkel und Segmentlängen am Rig. Beim Laden wird die gesamte Schleife gemeinsam an Stützweg, Kniebeugung und Sohlenhöhe angepasst. Dazu werden die Abweichungen zur Aufnahme und die zweiten und dritten Winkeldifferenzen über die Naht hinweg minimiert. Der Stiefel rollt um den Ballen. Beim Abheben würde eine erneute Übernahme des Stützimpulses zusätzlich zur schon zurückgeführten Sohle den Ballen versetzen. Beim Abbremsen bleibt der Stützimpuls wirksam. Die Glättungsgewichte, Sohlenreserven und Übergangszeiten sind Einstellungen der Übertragung, keine in der BVH gemessenen Kräfte. Der Spieltest prüft die tatsächliche Sohle, den Gleitweg und die Knie im ersten und letzten Kontaktbild gegen die Aufnahme.

Die 60-Hz-Probe im Spielablauf misst bei den 32 Starts höchstens 7,8 mm Gleitweg. Auf der geraden Strecke vom Stand über Lauf und Sprint zum Halt sind es 14,24 mm. Die tiefste Ecke der Sohle liegt dort 0,009 mm über Grund. Die getrennte Winkelprobe misst die größte Änderung der Winkelgeschwindigkeit in Grad je Bild². Im Sprint sinkt sie auf der Ebene von 16,80 auf 4,88 und auf dem Filmweg von 17,19 auf 4,67. Beim Bremsen sinkt sie von 12,11 auf 5,88 und von 12,30 auf 5,98. Die Grenze bleibt bei 6.

Das Sondertempo gibt es seit D1842 nicht mehr.

**Sondertempo.** Bei 8,5 m/s und 235 Schritten/min ergäben 61,46 cm Stützweg nur 72,3 ms Stütze, 183,0 ms Flug und 6,17 cm Hub. Der Spieltest fordert höchstens 5,5 cm. Nur oberhalb von 6,5 m/s nimmt der Stützweg deshalb wieder zu. Bei 8,5 m/s sind es rechnerisch 90,8 ms bzw. 77,2 cm und 164,5 ms Flug. Der Kosinusanteil im Stützimpuls sinkt auf 64 %, die übrigen 36 % liefert eine konstante Nettokraft mit gleichem Impuls. Die Flugbeschleunigung bleibt −9,81 m/s². Für die zusätzliche Reichweite steigt die Hüfte um 27 mm. Die Stützknie strecken sich stärker und die seitliche Kippung von Becken und Brust geht bis auf die Hälfte zurück. Das sind Abweichungen von 104_53 für den Sonderlauf. Das Spieltempo mit `?kimodo=1` bleibt 6,5 m/s.

**Sprung und Lasten.** Beim Übergang in CMU 49_05 entfällt die doppelte Überblendung der Sprintbeine. Die Beine erreichen die Aufnahme beim Abdruck getrennt innerhalb der bestehenden Weg- und Winkelgrenzen. Bei 6,5 und 8,5 m/s liegt der größte mittlere Winkelfehler gegenüber 49_05 bei 0,136° und 0,343°. Ab dem fünften Flugbild liegt er jeweils unter 0,001°. Das Abfangen erreicht mindestens 15,80° Beugung. Die freie Faust folgt der Mitte zwischen Handgelenk und Mittelfingergrundgelenk aus Blatt 1, Bilder 23 und 35. Für die Jacke zählen alle vier Knochengewichte. An Ecke 524 trägt der obere Brustwirbel als zweiter Einfluss 83/255. Die Stoffkorrektur berücksichtigt auch bei der Speerlandung die im letzten Bild erreichte Schulterlage.

**Abstand am Gurt.** Der [Spieltest](../tests/kimodospiel.test.ts) verwendet im letzten Trageablauf das Standardtempo von 8,5 m/s, einschließlich Antritt und Halt. Bezug sind die Dreiecke am gepackten Waldläufer, die beiden Laschen der Tasche an den Punkten 17745 und 17663 und die Querschnitte der Scheide bei 88 und 130 mm unterhalb der Griffmitte. Der kleinste zulässige Abstand zum Arm beträgt 10 mm. Bei der Körperprobe lässt der bestehende Test bis 10 mm geschätzte Eindringtiefe in die Kleidung zu. Ein bestandenes Ergebnis bedeutet deshalb keine vollständige Trennung von Leder und Stoff.

An der rechten Hand betrug der Überstand in Bild 189 der Sprintprobe an der Tasche 11,3 mm und in Bild 190 am Brenner 6,7 mm. Um beide Teile am Bund freizuhalten, rückt die Tasche 21 mm zur Mitte und 10 mm zurück. Der Brennergriff rückt 34 mm zur Mitte und 8 mm zurück, das Rohr weist steiler nach unten. Die Schlaufen der Scheide führen das Blatt 0,2 mm weiter hinten und rund 0,47° weiter außen. Die Abweichungen sind Passmaße aus der Netzprobe, keine an CMU gemessenen Ausrüstungsmaße. Alle Maße und Winkel beziehen sich auf die Bindepose.

Bei der Beschleunigung auf das Sondertempo und im anschließenden Rückschwung steht der rechte Oberarm bereits bis zu 21° seitlich. Die freie Hand weicht durch Drehung der Beugeebene um die Oberarmachse bis 17° aus. So bleiben die Schulterbahn und die Beugung des Ellbogens erhalten. Für die Beimischung zählt das Zieltempo, da die Faust schon während des Antritts an der Tasche vorbeimuss. Diese zusätzliche Drehung entfällt beim regulären Sprintziel von 6,5 m/s und am Waffenarm. Am Stoff prüft die [Jacke](../src/spieler/kimodojacke.ts) im Vollsprint zuerst die kleineren seitlichen Wege des Ellbogens. Die Probe auf Dreiecksschnitte bleibt bei jedem dieser Versuche aktiv.

| Kleinster Abstand in der Spielprobe, 1.285 Bilder | Vor der Gurtkorrektur | Nach der Gurtkorrektur | Grenze |
|---|---:|---:|---:|
| Tasche zum Arm | −11,3 mm | 13,7 mm | ≥ 10 mm |
| Brenner zum Arm | −6,7 mm | 14,6 mm | ≥ 10 mm |
| Tasche zur Kleidung | −11,3 mm | −9,7 mm | ≥ −10 mm |
| Scheide zur Kleidung | −10,2 mm | −9,98 mm | ≥ −10 mm |
| Klinge zur Kleidung beim Standsprung | −10,2 mm nach der ersten Verschiebung | −9,79 mm | ≥ −10 mm |

Die letzten beiden Werte stammen aus der Einzelabfrage der knappsten Bilder 135 und 4. In der Gesamtprobe runden die Ausgaben auf −1,00 cm und −0,98 cm. Kein Bild unterschreitet die Grenze. Die leere Scheide pendelt im 180-Bilder-Test relativ zum Becken im Lauf um 7,97° quer und 0,04° längs, im Sprint um 8,00° und 0,65°.

**Abgleich mit dem Aufnahmeclip.** Die seitliche Winkelspanne links lag nach der ersten Stoffkorrektur bei 13,99° gegenüber 12,05° in 104_53. Nach der Korrektur sind es 11,98° oder 99,5 %. Bei den freien Händen liegt die seitliche Entfernung von der Schultermitte im Sprint links bei 51,3–133,5 % und rechts bei 50,8–134,6 % der halben Schulterbreite. Die Klinge ist um 1,33–54,79° und der Axtstiel um −18,47 bis 19,49° geneigt. Der Speerellbogen wechselt um 15,86°. Die 56 Folgen von `kimodoaufnahme` schließen die Antritte und alle vier Ausrüstungen ein.

**Waffenarm.** Beim Rückschwung begrenzt der erlaubte Neigungsbereich von Klinge und Stiel die Summe aus Oberarmwinkel und Ellbogenbeugung. Zuvor glich zuerst der Ellbogen die ganze Differenz aus. Das verzerrte den zeitlichen Verlauf gegenüber dem Arm vor der Waffenführung. Die [Griffführung](../src/spieler/kimodofuehrung.ts) übernimmt bei Klinge und Axt im Vollsprint 14 % der nötigen Korrektur am Oberarm. Das ist der beim Klingenarm verfügbare Anteil 1 − 0,86 aus den Tragewerten. Die übrigen 86 % gehen bis zur jeweiligen Grenze an den Ellbogen. Diese Verteilung ist eine Anpassung an die Arm- und Griffprobe. Der Nachlauf bleibt ein Bild bei 60 Hz. Speer, Stand und Gehen behalten ihre bisherige Führung.

| Tragefolge im Sprint | Ellbogen | Ausschlag Oberarm / Ellbogen zur Aufnahme vor der Führung | Korrelation Ellbogen vorher → nachher |
|---|---:|---:|---:|
| Machete | 60,76–86,16° | 81,56 / 82,67 % | 0,781 → 0,849 |
| Axt | 26,37–51,63° | 63,03 / 82,22 % | 0,797 → 0,861 |

Die Trageprüfung verlangt mehr als 0,8 Korrelation und 80–90 % Ausschlag. Für den Oberarm mit Axt gelten die eigenen 60–80 %. Die [Aufnahmeprüfung](../tests/kimodoaufnahme.test.ts) verwendet als zweiten, unabhängigen Bezug den übertragenen Quellclip vor der Laufmischung und den Griffkorrekturen. Gemessen in der Beckenebene betragen die Ausschläge von Oberarm und Ellbogen zur Quelle bei der Machete 84,7 und 82,2 %, bei der Axt 65,9 und 80,9 %. Die Ellbogenkorrelation mit 104_53 liegt bei 0,867 und 0,875.

## D1463 · Axthiebe für den Kampf, 31.12.2026

Nur `?kimodo=1`. Flo, 31.12.2026: „Der Bewegungsablauf der Axt muss auch zum
Kampf passen. Wir hacken kein Holz“. Die beiden Holzschläge aus CMU 79_01 sind
damit abgelöst. Der Lauf aus CMU 09 folgt getrennt, seine Spur `Auf_Lauf09`
liegt schon in der Bank und wird noch nicht abgespielt.

**Muster.** Nur angesehen, nichts geladen: Kampf mit schwerer Axt in einem
Soulslike und Training mit der langen dänischen Axt. Gemeinsam ist beiden das
Laden hoch an der Schulter mit Gewicht hinten, ein langer Schritt, dessen Fuß
mit dem Treffer aufsetzt, tief gebeugte Knie, kurzes Halten unten und der
nächste Hieb aus der Endstellung. Übernommen ist der Ablauf, keine Bewegungsfolge
(ADR-0007). Im Bestand der CMU hat nur 124_07 beide Hände am Gerät und einen
weiten Stand.

| Schlag | Quelle | Übertragung |
|---|---|---|
| Leicht, `Auf_Axt_Hieb` | Kimodo `axt5` bei 30 Hz, Arme und Rumpf Bilder 43–85, Becken und Beine 41–85 | Zwei Zeitkurven in [axt.json](../content/waffen/axt.json), `zeit` für Rumpf und Arme, `unten` für Becken und Beine. Ausholen auf die 0,30 s der Regel gerafft |
| Zweiter, `Auf_Axt_Rueck` | Rumpf, Kopf und Arme CMU 02_07, Bilder 1684–1800 bei 120 Hz, gespiegelt. Beine Kimodo `axt5`, Bilder 81–126 | Waagrechter Schnitt von rechts nach links aus der Hüftdrehung, rechter Fuß vorn. Zeitkurve `oben` |
| Schwer, `Auf_Axt_Schwer` | CMU 124_07, Bilder 237–417 bei 120 Hz, beidhändiger Schwung mit Schritt | Einfaches Tempo, Stand 72 cm im Treffer |

**Zeiten, Schaden, Reichweite, Bogen und Kosten sind die der Waffe.** Geändert
ist nur der Vorschritt der Regel: leicht 0,25 m wie bisher, zweiter Hieb 0 statt
0,30 m, schwer 0,38 statt 0,50 m. So weit trägt die jeweilige Aufnahme. Der Clip
steht um den Weg der Regel zurück, der tragende Fuß bleibt dadurch in der Welt
stehen. Der zweite Hieb kommt quer (Flo, 31.12.2026) und passt damit zu `linie`
„rechts“ und dem Bogen von 95° je Seite, die schon vorher in den Daten standen.
Die Trefferprüfung ist unverändert.

**Benannte Abweichung.** Der Vorschritt des ersten leichten Hiebs beginnt mit dem
Ausholen statt nach zwei Dritteln (`schrittAb` 0). Erst geht das Gewicht nach
vorn, dann folgt die Waffe. Weg und Zeiten bleiben, beim Treffer steht die Figur
aber 6 bis 7 cm weiter vorn. Nur Axt und nur `?kimodo=1`, ohne Schalter ist jede
Zahl gleich (`tests/echtzeit.test.ts`). Wand und gebrochener Schlag halten den
Vorschritt an. Ausweichen bricht das Ausholen nach der Regel nie ab.

**Griff.** Beide BVH und Kimodo kennen weder Schaft noch Schneide. Der Bau löst
die Arme so, dass beide Fäuste am Stiel liegen (Schräggriff 0,6, Maße D1400,
Faustbreite D1329). Die Schneide folgt der Schlagebene `quer`, gemessen an der
Bahn des Axtkopfs. Der Kopf erreicht 16,5, 7,9 und 16,7 m/s, höchstens zehn
Schlüssel (0,08 s) vor dem Treffer. Der quere Hieb ist langsamer, weil die
Aufnahme aus der Hüfte dreht und die Hände kaum vorauseilen. 7,6° Arbeitsgrenze im Bau für die 8°-Prüfung
und das 1,08-fache Handtempo der Aufnahme sind numerische Setzungen. Keine
gemessenen Kräfte.

**Durchschlag.** Keine Aufnahme kennt den Stiel. Ohne Vorgabe blieb die Axt auf
Kopfhöhe stehen. In den leichten Hieben knicken deshalb beide Handgelenke im
Abschlag nach vorn (`stiel`), im queren Hieb liegt der Stiel beim Treffer 9° über
der Waagrechten. Beides nur innerhalb der Gelenkgrenzen. Das ist eine
Setzung, keine Messung.

**Schritt.** Die Aufnahme setzt den Ausfallschritt, ehe die Hände fallen. Das
passt nicht in 0,30 s. Becken und Beine beginnen deshalb früher in der Aufnahme
als die Arme und treffen im Durchschlag wieder zusammen. Die Zeitkurve lässt das
Becken nicht schneller sinken, als ein Körper fällt. Vorn steht nach dem Schritt
der rechte Fuß. Der linke bleibt, wo er in der Bereitschaft steht (`fest`), und
dreht auf dem Ballen. Reicht der Knöchel für die flache Sohle nicht, hebt sich
die Ferse, die Zehen liegen flach auf. Am Spielrig wandert der Ballen aus der
ruhigen Bereitschaft und im zweiten Hieb unter 2 cm. Steht er mehr als 12 cm
neben seinem Platz, etwa im dritten Hieb nach 25 cm Vorschritt, setzt er einmal
nach: 0,11 s nach Beginn, 0,14 s lang, 3,5 cm hoch (`nachsatz`). Das ist eine
Setzung, keine Aufnahme. Dieselbe Höhe hält der rechte Fuß im Vorschritt mindestens
ein (`hebt`), sonst schleift er in den ersten Bildern über den Boden.

**Übergang.** [Kimodowechsel](../src/spieler/kimodowaffe.ts) blendet beide Arme
und die Axt ab der zuletzt gezeigten Pose, über die Ausholzeit des Hiebs und
höchstens 0,4 s (`wechselAxt`). Körper und Arme nutzen dieselbe Dauer. Mit 0,25 s
ruckte die Schulter nach dem Ausweichen über die Grenze. Der erste Hieb beginnt
sieben Bilder früher in der Aufnahme als im ersten Stand. Die Axt lädt dadurch
hinter der Schulter. Beim Heben erreicht die Hand 8,2 statt 8,7 m/s, viel langsamer geht es
in 0,30 s Ausholen nicht. Die linke Hand löst sich beim Eintritt aus der
Bereitschaft und fasst nach der Blende neu. Von Hieb zu Hieb bleibt sie am Stiel,
Handgelenk und Arm gleichen den Abstand der getrennten Blenden aus. Fehlt den
Fingern dabei kurz ein Millimeter, bleibt die Faust trotzdem geschlossen. Im eingecheckten Stand
davor war das Vorzeichen dieses Wegs in [griff.ts](../src/kampf/griff.ts)
falsch, die linke Hand griff neben das Stielende.

**Stand.** Die Standbindung der Sohlen hält Füße bis 18 cm fest. Bei Hieben mit
Schritt ist sie für den Schrittfuß aus (`schreitet` und `standfuesse` in
[kette.ts](../src/figur/kette.ts)), sonst
stand die Figur im schweren Schlag 15 bis 20 cm zu eng. Die BVH beugt die Knie
rechnerisch nach hinten, der Bau spiegelt sie auf die Seite der Zehen. Steht das
Schienbein schräger, als der Knöchel zulässt, dreht sich der Fuß um den
stehenden Ballen. Der Bau hält den Ballen nach allen Gelenkgrenzen am Ort. Der
Versatz der Füße aus der Bereitschaft klingt in der Eingangsblende ab, vorher
rutschten sie eine Sekunde lang 4 bis 7 cm nach. Ein stehender Fuß (`fest`,
`steht`) bleibt auch dann am Ort, wenn die Eingangsblende das Becken bremst.

**Hände am Stiel zwischen zwei Hieben.** Die rechte Faust wechselt im letzten
Bild vor dem Treffer in den Kampfgriff. Vorher ragte der Stiel zu Beginn des
Hiebs bis 9,9 mm in die Finger. In der Hiebfolge stand die linke Faust bis 28°
schief zum Stiel, weil das Handgelenk an seiner Grenze lag, und der Stiel ragte
ein Bild lang 17,6 mm in die Hand. Der linke Ellbogen schwenkt jetzt um die Linie
Schulter-Hand mit, es bleiben höchstens 12°. Die Gelenkgrenzen sind unverändert.

**Ziehen nach dem Hieb.** Nach dem Ausfallschritt steht der rechte Fuß weiter
vorn und außen. Beim erneuten Ziehen wich die Axt dem Bein nur im ersten Bild aus
und ragte im zweiten bis 12 mm über die Trennebene. Sie weicht jetzt aus, bis sie
frei hängt.

**Aus dem Ausweichen.** Der Ausweichanschluss führt Becken, Rumpf und Beine in
den Schlag, Kimodowechsel die Arme und die Axt. Das Becken folgt mit der
Geschwindigkeit der Aufnahme als Vorgabe. Kimodowechsel begrenzt in dieser Zeit
den Weg pro Bild nicht selbst, die Weggrenze des Anschlusses gilt weiter. Die
Hüfthöhe erreicht die Aufnahme in 0,25 s. Vorher sprang die Axtspitze beim
Treffer bis 51 cm neben ihre Bahn.

**Messwerte am Spielrig, 01.01.2027.** Abstand zur eigenen Aufnahme, Grenzen in Klammern.

| Schlag | Arm (8°) | Hand in der Welt (1,2 × Aufnahme) | Stehender Fuß nach der Eingangsblende (2 cm) |
|---|---|---|---|
| Leicht | 7,8° | 8,3 m/s (8,4) | 0,8 cm |
| Zweiter, quer | 7,6° | 4,6 m/s (4,8) | 0,6 cm |
| Schwer | 7,9° | 6,4 m/s (6,7) | 0,3 cm |

Die Messung beginnt nach der Eingangsblende, also bis 0,15 s später als vorher mit
0,25 s. Die 16-Bit-Drehungen der Axtspuren werden beim Laden normiert, sonst
verzerrt das Becken Kopf und Hand um bis zu 6e-6 rad.

**Geänderte Prüfungen, von der Leitung am 31.12.2026 und 01.01.2027 bestätigt.**

| Prüfung | bisher | jetzt | Grund |
|---|---|---|---|
| Schulter nach dem Ausweichen, nur Axtaufnahmen | 5°/Bild² in der Seitenebene | 5°/Bild² im Raum | Die Hiebe laufen quer zur Seitenebene |
| Rechter Ellbogen über der Brustmitte, nur `Auf_Axt_Schwer`, nur nach dem Vorlauf | 0 cm | 3,0 cm | CMU 124_07 hat in den Quellbildern 366 bis 406 selbst 3,0 cm |
| Kontakt in der Trefferzeit | Schlüssel gerundet, ±1 Schlüssel | ungerundet, vom Vorlauf bis höchstens ein Spielbild (1/60 s) danach | Strenger, ein zu früher Kontakt fällt jetzt durch |
| Handtempo gegen die Aufnahme, Faktor 1,2 | Spiel in der Welt gegen die Aufnahme ohne Vorschritt | beide in der Welt | Gleiches mit Gleichem, der Faktor bleibt |
| Zweite Hand am Stiel, nur leichter Axthieb aus dem Stand (01.01.2027) | Bild 72, geschlossen und unter 1 mm | letztes Bild vor dem Treffer und jedes Bild der Trefferzeit aus der Kampfregel, geschlossen und unter 1 mm. Ab Bild 66 kommt die Hand nur näher | Bild 72 war die alte Blende von 0,20 s. Speer bleibt bei Bild 74 |

Nach Bild 406 führt der Bau den Ellbogen bis zum Clipende auf seine Seite zurück.
Zu den letzten vier gehört eine Gegenprobe: Ellbogen 4 cm über der Mitte,
Kontakt zwei Spielbilder später, Hand mit 1,3-fachem Tempo, zweite Hand zu spät, im Treffer offen oder
beim Zugreifen 5 mm zurück. Alle fallen durch.

**Offen.** Für Machete, Speer und den Block gibt es keine Aufnahme. Dort bleibt
die Seitenebene das Tor. Im Raum gemessen ruckt die Schulter nach dem Ausweichen
weiter: Machete 14,0 (leicht), 20,8 (schwer) und 11,3 (Block), Speer 21,5, 19,6
und 12,7, Axtblock 8,9°/Bild². Die weiche Blende der Axt senkt den Ruck auch
dort, führt die Spitze im Trefferfenster aber bis 150 cm an ihrer Bahn vorbei.
Sie ist dafür verworfen. Für den Laufhieb der Axt fehlt die Vorlage.

## D1463 · Holzhacken und Waffenlauf, kimodo31 auf kimodo32, 30.12.2026

Nur `?kimodo=1`. Die gemeinsame Basis 72066f17 und der Bewegungsstand
06893be2 liegen im Merge 8414e36c. Keine Änderungen an Orten oder Ausrüstung.
Die getragene Axt und der Gürtel sind benutzte Gegenstände der Spielfigur.

| Beleg | Merkmal und Maßstab | Übertragung | Abweichung |
|---|---|---|---|
| `.cache/referenz/cmu-axt/80_71.bvh`, `.cache/bewegung/axt/80_71.png` und `mess.py` | Leichter Hieb von oben, Bilder 432–546, Handabbremsung nach dem Geschwindigkeitsmaximum, Kontaktansatz 516 | 120 Hz, Bild 0 nach der T-Pose. Vorlauf 84, aktiv 12, Erholung 18 Intervalle, Tiefpunkt um 527 | Kontaktansatz aus der Handbahn. Kein Kontaktgeber am Werkzeug. Die Seite wechselt beim Ausholen. Die abwärts gerichteten Treffer belegen keinen rechten Querhieb mit 95° Halbwinkel. Dafür bleibt Axt_Quer. |
| `.cache/referenz/cmu-axt/79_01.bvh`, `.cache/bewegung/axt/79_01.png` | Erster voller Hieb, Bilder 22–229, Aufschlag um 126 laut Auftrag | Vorlauf 104, aktiv 25, Erholung 78 Intervalle. Beide Stiefel in Doppelstütze wie im Quellabschnitt | Ende der Aktivzeit beim schweren Schlag nahe dem alten Fenster auf dem 120-Hz-Raster. Schnitt und Zeitfenster sind Zuordnungen für das Spiel. Der Vorschritt entfällt bei beiden Hieben. Reichweite und Trefferbogen bleiben Spielwerte. |
| CMU T-Pose, beide Handgelenke, `src/kampf/griffe.json`, Maße D1400 und Faustbreite D1329 | Beinlänge 0,876 m, Griff im Handteller der Waldläuferin, mindestens 0,105 m zwischen Faustmitten | `tools/aufnahmeclips.mjs --axt` nutzt die vorhandene Beinbindung und den Gelenklöser. Kontaktflächen für die Axt mit dem vorhandenen Schräggriff 0,6. Obere Faust gleitet, linke am Ende. Schneide in der senkrechten Schlagebene. | Die BVH liefert weder Schaft noch Schneide. Die Kontaktrechnung überträgt Handgelenke auf die unterschiedlich langen Arme und die modellierten Hände. Gewichte und 7,8° Arbeitsgrenze im Bau sind numerische Setzungen für die 8°-Prüfung. Keine gemessenen Kräfte oder Drehmomente. |
| Lauf und Sprint aus kimodo30/32, CMU 16_45, 16_46, 104_53 | Sechs Winkel im Raum pro Bild gegenüber gleicher freier Phase, je 1,5° Toleranz | Trennebene am Netz, Schulterabstand mit 15° Reserve zur Aufnahme. Keine Auslenkung der Wirbelsäule für den Griff | Die bestehende Handgrenze bleibt bei 135 % der halben Schulterbreite. |
| Leere Scheide aus kimodo32, Beckenbahn und Gurtkante des gepackten Modells | Frontprojektion der Achse gegen das Weltlot. Höchstens 15° insgesamt und 8° gegenüber dem Becken | 23 mm weiter hinten am Gurt (Zug und Spiel am Gurt), vorhandene Feder mit 0,046 s Halbwert. Prüfung über je 180 Bilder bei 60 Hz | Dämpfung ist eine Näherung. 9,47° im Lauf, 11,53° im Sprint, drei bzw. zwei Bilder Nachlauf. Der kleinste Abstand zum Körpernetz beträgt im Lauf 7,31 mm und im Sprint 0,72 mm. Mit 19 mm Versatz schnitt die leere Scheide im Sprint noch 0,592 mm ein. |

[Herkunft und Nutzung](../assets/HERKUNFT.md). Die BVH-Dateien bleiben lokal.
Die [Regelprüfung](../tests/echtzeit.test.ts) vergleicht die vier alten Schläge
und den Schadenszeitpunkt. Der [Rigvergleich](../tests/kimodoaufnahme.test.ts)
liest die Richtungen beider Armsegmente vor der Griffkorrektur aus der
gepackten Bank. Er prüft die gespielten Arme nach der Eingangsblende von
0,20 s sowie Handtempo, Aufschlag und Stand. Rückblende aus dem Hieb 0,32 s.
Die [Trageprüfung](../tests/kimodotragen.test.ts) prüft den Kontakt mit der Haut.

### Zeitvergleich und Grenzen der Übertragung

Vorlauf, aktive Zeit und Erholung in Sekunden aus [axt.json](../content/waffen/axt.json).
Erster Stand von kimodo31, Spitze beider Handgelenke in m/s am Waldläuferinnenrig, unverblendete Clips
mit der jeweiligen Regeluhr bei 60 Hz. Die Werte beschreiben die Clips vor
der Armführung. Für den Querhieb gilt weiterhin die bisherige Uhr.

| Schlag | Zeiten vorher | Zeiten mit Kimodo | Hand vorher → Kimodo |
|---|---|---|---|
| Leicht | 0,30 / 0,23 / 0,55 | 0,70 / 0,10 / 0,15 | 19,07 → 8,25 |
| Quer | 0,26 / 0,24 / 0,42 | 0,26 / 0,24 / 0,42 | 18,53 → 18,53 |
| Schwer | 0,87 / 0,21 / 0,70 | 0,8667 / 0,2083 / 0,65 | 13,65 → 9,09 |

Im Lauf und Sprint ergeben die sechs Winkel je Bild mit allen drei Waffen
maximal 0,000° Abweichung zur freien Phase. Die zusätzliche Abspreizung
erreicht 6,956°. Der Platz reicht trotzdem nicht. Mit freier Wirbelsäule
und eingehaltenem Querabstand brauchte die Hand im Lauf 169,7 % bei der
Machete und 173,0 % bei der Axt, im Sprint 150,2 % und 155,1 % der halben
Schulterbreite. Mit der unveränderten 135-%-Grenze scheitert die Netzprüfung
bei der Machete im Lauf in Bild 85. Die Abnahme bleibt offen.

### Nachprüfung am gepackten Rig am 30.12.2026

Der Laufkonflikt lässt sich an Bild 188 von `laufen` im Aufnahmeplan
von [anatomielauf.ts](../tests/anatomielauf.ts) nachvollziehen. In Laufrichtung
−Z liegt die äußerste Ecke des rechten Unterschenkels bei X = 241 mm
(`Female_Ranger_Feet`, Ecke 12696, `calf_r`). Die Innenkanten der Machete und
der Axt liegen bei 182 und 171 mm. Bis zur Trennebene fehlen dort 59 und
70 mm. Die Schultermitte liegt bei −21 mm, die mittlere halbe Schulterbreite
beträgt rund 167 mm. Die Hüftquerachse ist um 0,52° gegen X gedreht.
Selbst auf 522 mm Armlänge ergibt das unter 5 mm seitlichen Spielraum
gegenüber der X-Projektion. Die Handgrenze, der Griff, die freie Rumpfspur
und der Netztest bleiben bestehen. Die Trennebene verlangt auch bei
unterschiedlicher Höhe und Tiefe der Netzpunkte einen freien Abstand in X.

Die CMU-Ausschnitte zeigen Doppelstütze. Beim Übertragen wechselte der
Bodenanker mit der Fußneigung. Der [Clipbau](../tools/aufnahmeclips.mjs)
übernimmt jetzt pro Fuß die mittlere Knöchel-Ballen-Richtung des Schnitts
und setzt Ferse und Ballen nach `gang.sohle` gemeinsam auf. Die Hüftbreite
kommt aus `MASSE.w` (0,184 m). Die kleine Bewegung des Fußwinkels aus der
BVH entfällt zugunsten der Standbindung. Beim Schließen der Hände hält der
Löser die Ellbogen auf ihrer Brustseite. Die halbe Eindringtoleranz von
0,5 mm dient als Rundungsreserve für die Quantisierung.

Die [Griffblende](../src/spieler/kimodowaffe.ts) übernimmt beim Übergang
aus der Bereitschaft wieder die geführte Hand. Der erste Sprung im
[Spieltest](../tests/kimodospiel.test.ts) hatte 26,23 cm bei 12 cm Grenze.
Vor dem Kontakt erreichte die Hand des leichten Hiebs im selben Test
13,65 cm je Bild. [Die Clipuhr](../src/figur/kette.ts) verteilt deshalb
die 84 Intervalle aus 80_71 mit `u + 0,2 u² (1−u)` über den unveränderten
Vorlauf. Der Bremsanteil 0,2 ist eine technische Setzung für diese Grenze.
Die Abspielrate liegt zwischen 0,8 und 1,067. Der schwere Schlag bleibt
linear. Die [Regelprüfung](../tests/echtzeit.test.ts) prüft jedes Intervall,
den Aufschlag und die unveränderten vier Schläge ohne Schalter.

[Aufnahmevergleich](../tests/kimodoaufnahme.test.ts) am gepackten Rig,
56 Folgen bei 60 Hz. Die fünf schon in der Bank enthaltenen Clips stimmen
nach dem Entpacken in allen Spurwerten und Zeitpunkten mit 8414e36c überein.
Die Quelle bezeichnet die Hand vor der Griffkorrektur am Spielmaß.

| Schlag | Aufschlag in der BVH | größte Armabweichung | Hand Quelle → geführt in m/s | Fußversatz |
|---|---|---|---|---|
| Leicht | 432 + 84 = 516 | 6,19° | 7,52 → 8,00 | 6,43 mm |
| Schwer | 22 + 104 = 126 | 6,82° | 7,95 → 9,08 | 15,02 mm |

`kimodospiel` und `kimodoaufnahme` bestehen. Der [Tragetest](../tests/kimodotragen.test.ts)
stoppt bei der Machete im Lauf in Bild 85, der [Anatomietest](../tests/anatomie.test.ts)
beim Übergang vom Gehen zum Lauf in Bild 104. Die nachfolgenden
Axtkampfpläne sind damit nicht abgenommen. Die Beugeebene des rechten
Arms kehrt in 79_01 im Schnitt 22–229 bereits in der Vorlage dreimal
um mehr als 15° um. Die Anatomieprüfung lässt zwei Umkehrungen zu.

Vor der Korrektur überschritt der [Anschluss nach dem Ausweichen](../tests/kimodoausweichen.test.ts)
die Grenzen. Der größte Weg der Hand je Bild
ist von 18,65 auf 21,80 cm gestiegen (höchstens 16 cm). Die Änderung
des Schultertempos erreicht 20,41 statt zuvor 24,02° je Bild²
(höchstens 5°). Nach der Rolle greifen die Ausweichkorrektur und die
Übergabe an die aufgenommene Zweihandpose ineinander. Die Übergabe
vor die Wegbegrenzung zu verschieben führte zum Verlust des Stützpunkts.
Eine spätere Übergabe nach dem Armwechsel erzeugte einen neuen Sprung.
Beide Versuche an `kimodoausweichen.ts` wurden verworfen.

### Korrektur des Anschlusses am 30.12.2026

**Vorlage.** Die letzten beiden gezeigten Posen der Schritte aus CMU
102_24, 102_25 und 76_11 beziehungsweise der Rolle aus 127_24 liefern
die Ausgangslage und die Winkeländerung. Ziel sind die beiden Hände
von 80_71 und 79_01 im Maßstab des Spielrigs. [Herkunft](../assets/HERKUNFT.md).

**Übertragung.** In [Ausweichaufnahme](../src/spieler/kimodoausweichen.ts)
zog die Vorschau auf die Spitze die rechte Hand vor. Danach überschrieb
eine weitere Blende die bereits begrenzten Arme. Beides entfällt für
die Holzschläge. Die vorhandene Stützbindung übernimmt beide Arme und
den Rumpf gemeinsam aus den letzten zwei Bildern. Erst danach klingt
der Nachlauf beider Arme ab. Der Auslauf von 0,32 s und der Griffwechsel
von 0,20 s sind die technischen Übergangszeiten aus
`figurlaufzeit.json`, Abschnitt `kimodo.bereit`. Sie verändern weder
die Kampfuhr noch die Aufschlagbilder. Für die Kombination aus Ausweichen
und Holzschlag gibt es keine durchgehende Aufnahme.

**Prüfung.** Im aktiven Fenster bleiben alle acht Anschlüsse je Axtschlag
innerhalb von 5 cm zur Standprobe (leicht höchstens 2,99 cm, schwer
4,94 cm). Diese Grenze gilt für die Axt jetzt auch im regulären
[Ausweichtest](../tests/kimodoausweichen.test.ts). Der gesonderte
Vergleich der anderen Waffen mit ihrer Standbahn bleibt offen.

**Laufgrenze.** Mit den Werten aus Bild 188 oben liegt das Handgelenk
bei höchstens etwa −21 + 1,35 × 167 + 5 = 209 mm in X. Bereits die
Trennebene liegt bei 241 mm. Weiteres Abspreizen nach Erreichen der
Handgrenze ist damit für den vorhandenen Tragegriff keine Lösung.
Die 59 bzw. 70 mm sind Überlappungen der Projektion, keine Eindringtiefen.
Die Schnittprüfung am Netz bleibt eigenständig. Die sechs Filme
`lf-*` gegen `le-*` und die Spielprüfung bleiben bei der Leitung.

## kimodo33

D1463, 31.12.2026. Nur `?kimodo=1`. Der Ausgangsstand 8414e36c enthält
die gemeinsame Basis und die Bewegungsspur. Die beiden Holzschläge aus
kimodo31 und der neue Lauf der Leitung bleiben erhalten. Die Prüfung
verwendet die gepackten Spuren und die Waldläuferin auf der CPU.

### Vorlagen, Übertragung und Abweichungen

| Vorlage und Fundstelle | Merkmal und Maßstab | Umsetzung | Abweichung |
|---|---|---|---|
| `.cache/referenz/cmu-lauf/09_04.bvh` [30,118) und `09_06.bvh` [16,104), nullbasiert, 120 Hz | Je ein Doppelschritt, links 0,876 m Beinlänge, horizontal 2,6914 und 2,6960 m | `node tools/aufnahmeclips.mjs --lauf09` baut Auf_Lauf09 in held-clips-sprung.glb. 44 Schlüssel je Abschnitt und ein gemeinsamer Nahtschlüssel, Meshopt, Rotationen 16 Bit. Stützmitten 32,9 / 53,9 / 75,4 / 95,9 in Spielbildern bei 60 Hz. | 1,40 statt 1,467 s, also 4,76 % schneller. Der Spielweg bei 4,2 m/s beträgt je 2,94 m. Stiefelkontakt und freier Fall bestimmen die vertikale Bahn. |
| Dieselben Abschnitte, Arm–ForeArm und Blick | Schulterbreite 0,3587 m, Oberarme 0,3170 / 0,3357 m | Kim_Lauf überträgt den seitlichen Ellbogenweg. Armspuren einschließlich Schlüsselbein und Hand um 21 Spielbilder versetzt spiegeln, links 15 %, rechts 70 % beimischen. Blickkorrektur 21° um X, keine weitere Rumpfvorlage. | Anpassung der Asymmetrie und Blickhöhe am Rig. Die Schulterkorrektur aus der früheren Kalibrierung bleibt. 16_45 und 16_46 bleiben für D1331 und die unabhängige Stichprobe aus zehn Läufen. |
| `104_53.bvh` [209,286), 120 Hz und Auf_Lauf09 | Linke Stützmitte bei 31/120 s in Auf_Sprint | Im Sprint Schlüsselbein, Arme und Hände aus 104_53, Rumpf, Kopf und Beinspuren aus 09_04 und 09_06. Die Stützzeit stammt aus 104_53. Für das Knie zählen Fußphase und Stützweg aus Auf_Lauf09 zu gleichen Teilen. | Übertragung auf 6,5 m/s. Die Gewichte in `sprint.beine` sind numerische Gewichte der Beinrechnung. Sie reduzieren die Glättung der Kniebeugung. |
| CMU 09, beide Ausschnitte oben, RightHand | Handgelenk ab Mitte LeftArm/RightArm auf die horizontale Achse LeftUpLeg → RightUpLeg projiziert. Maxima rechts 245,22 mm in 09_04 Bild 30 und 265,12 mm in 09_06 Bild 85. | Bei 179,33 mm halber Schulterbreite gilt rechts 1,478405546, links weiterhin 1,35. Die Untergrenze bleibt 0,50. Die Beugung des rechten Laufellbogens nach Spiegelung beträgt 95,46–118,77°, nach außen gerundet 95–119°. | Das ist ein unbewaffneter Lauf. Die frühere Spanne 103–141° führte bei der Axt zu einem Sprung auf den Anschlag von 25°. |
| `w-waldlaeufer-fein.glb`, Jacke und rechtes Bein, gepackte Waffen der Stufe 0, Griffe nach Fotos 1, 3 und 4 | Trennebene aus Haut und Innenkante in m, bestehende Reserve 1 mm | Stoffdruck vor der Armkorrektur. Außenwinkel über die vorhandene kritische Feder mit 18 s⁻¹, 1,4 s Haltezeit und 4°/s Rücknahme. Bei Restüberstand einmalig die Schulter um die Schaftparallele drehen. Die Schaftachse und die Handgelenkstellung bleiben dabei erhalten. | Kinematischer Übertragungsfilter ohne gemessenes Drehmoment. Den Winkelanschlag im Lauf über ±7,5° und im Sprint wie bisher über ±15° glätten. Der Übergang zwischen Handweg und Netzabstand umfasst einen Schaftdurchmesser. Der Netzabstand hat im Konflikt Vorrang, die Prüfung meldet den überschrittenen Handweg. |
| `.cache/referenz/laeuferinnen/blatt1.jpg` Nr. 35 und `blatt2.jpg` Nr. 39/52 | Finger am Handteller, Daumen am Zeigefinger | 9,9° um X statt 8,65° an der Daumenwurzel im Sprint, am vorherigen linken Hautabstand abgeglichen. Kuppenabstand links/rechts 0,118/0,115 Zeigefingerbreiten. | Winkel am Spielrig, aus den Fotos ist nur die Form ablesbar. |
| Ausweichschritte 102_24, 102_25 und 76_11 aus D1462, Eintritt aus Auf_Lauf09 | Restweg des Beckens nach dem ersten Bremsimpuls | Beim Auslaufen über den Rand den radialen Anteil mit höchstens dem schon errechneten Bremsimpuls abbauen. Die drei Spitzen sinken von 12,19 / 12,10 / 12,28 auf 11,90 / 11,90 / 11,91 cm. | Kinematische Begrenzung auf 12 cm. Für diese Kombination existiert keine eigene Aufnahme. |

Die BVH-Daten stammen aus der CMU Graphics Lab Motion Capture Database.
Die [Herkunftstabelle](../assets/HERKUNFT.md) nennt Urheber, BVH-Fassung
und Nutzungsbedingungen. Nur als Teil des Spiels verwenden. Die Daten
selbst auch umgerechnet nicht weiterverkaufen.

### Korrekturen nach dem vollen Prüflauf

| Vorlage und Fundstelle | Übertragung auf das Spielrig | Abweichung |
|---|---|---|
| CMU 127_24, erste Stütze im Rollclip, Bild 19 | Auf dem kürzesten Drehbogen einrollen. Den Anteil der bisherigen sinusförmigen Zeitkorrektur mit (1 + cos ΔGier) / 2 gewichten. | Die vorhandene Kurve bleibt geradeaus erhalten. Bei 180° entfällt die zusätzliche Beschleunigung des freien Fußes. Die Zeit bis zur Stütze bleibt gleich. |
| Auf_Lauf09, linkes und rechtes Knie in beiden Doppelschritten | Für den Stützweg die Strecke vom mittleren Auflagepunkt durch 4,2 m/s teilen. Zur gleichen Fußphase und zur gleichen Strecke je ein Knieziel lesen. Beide Vergleiche am Spielrig behalten jeweils 6° Toleranz. | Der Mittelwert verteilt die Abweichung gleichmäßig. Der frühere Vergleich mit dem Stützknie von 104_53 und die Werte `kontaktBilder` entfallen. Bei gleicher Phase weichen die beiden Vorlagen um mehr als die Summe der beiden Toleranzen ab. |
| Auf_Sprint, Armspuren 104_53 auf beiden Rumpfphasen von Auf_Lauf09 | Den Überstand über 21° je Arm aus beiden Durchgängen bestimmen und den ganzen Bogen versetzen. Die Jackenfeder dreht quer zur Hüftachse und zum Arm. Dieselbe Reserve wie bei der freien Hand, 2 mm am Ellbogen. | Am Schulteranschlag über den vorhandenen Korrekturwinkel von 6° einblenden. Halsachse im Raum halten und die relative Blickrichtung gegen die Brust am Kopf wiederherstellen. |
| Fanggabel aus `public/figuren/kampf/fein/speer-0.glb`, Bügel und Teleskoprohr aus `tools/waffenentwurf.py`, Funktion `speer_c` | Die Feder folgt dem Schaftradius. Für die zusätzliche Drehung um die Schaftparallele jedes Dreieck berücksichtigen, dessen Projektion längs des Schafts die Körperprojektion überlappt oder berührt. | Der bis etwa 12 cm ausladende Bügel vor dem Körper bestimmt die benötigte Breite am Handgelenk nur bei Überlappung. Der unabhängige Schnittvergleich prüft die ganze Waffe. |
| Übergang von CMU 102_24, 102_25, 76_11 und 127_24 zu 80_71 und 79_01 | Die Armübergabe aus dem Ausweichen dauert bis 0,32 + 0,20 s. Bis zum Ende die Trennung beider Arme berücksichtigen und die linke Faust noch offen führen. | Keine durchgehende Aufnahme. Die beiden Holzschläge, ihre Zeitspuren und die Kampfwerte bleiben unverändert. |

### Flüssigkeit am Spielrig

[Aufnahmeprüfung](../tests/kimodoaufnahme.test.ts), ab Bild 108 in den
durchgängigen Folgen laufen und sprint_halt. Je Achse der größte Betrag
von θ(i+1) − 2θ(i) + θ(i−1) in Grad je Bild² bei 60 Hz. Vor und seitlich
beziehen sich auf die gerade Laufrichtung −Z. Schulterdrehung gegen +X.
Roh bezeichnet die auf dasselbe Skelett und dieselbe Uhr übertragene
Aufnahme vor der Laufzeitkorrektur. Der Zuschlag von 1° je Bild² je Achse
für Griff und Stoff ist eine Prüfsetzung. 1° entspricht am 0,3357 m langen
Oberarm einem Bogen von 5,86 mm. Alle Werte sind für die Anzeige gerundet.

| Tempo und Last | Oberarm L vor / ab | Elle L | Oberarm R vor / ab | Elle R | Rumpf vor / seit | Kopf vor / seit | Schulter |
|---|---|---:|---|---:|---|---|---:|
| Lauf Quelle | 1,58 / 0,95 | 0,93 | 1,54 / 1,20 | 0,96 | 0,68 / 0,80 | 0,73 / 0,37 | 1,02 |
| Lauf frei | 1,56 / 0,92 | 0,93 | 1,55 / 1,17 | 0,96 | 0,68 / 0,80 | 0,73 / 0,37 | 1,02 |
| Lauf Machete | 1,56 / 0,92 | 0,93 | 1,33 / 0,98 | 1,37 | 0,68 / 0,80 | 0,73 / 0,37 | 1,02 |
| Lauf Axt | 1,56 / 0,92 | 0,93 | 1,02 / 0,72 | 0,88 | 0,68 / 0,80 | 0,73 / 0,37 | 1,02 |
| Lauf Speer | 1,56 / 0,92 | 0,93 | 0,83 / 0,69 | 0,52 | 0,68 / 0,80 | 0,73 / 0,37 | 1,02 |
| Sprint Quelle | 3,77 / 3,00 | 2,36 | 4,77 / 5,55 | 2,35 | 1,06 / 1,32 | 1,24 / 0,43 | 1,34 |
| Sprint frei | 2,78 / 3,29 | 1,34 | 2,62 / 4,80 | 1,32 | 1,64 / 1,71 | 1,24 / 0,43 | 1,56 |
| Sprint Machete | 2,78 / 3,29 | 1,34 | 2,14 / 2,57 | 3,35 | 1,64 / 1,71 | 1,24 / 0,43 | 1,56 |
| Sprint Axt | 2,78 / 3,29 | 1,34 | 1,78 / 2,57 | 3,02 | 1,64 / 1,71 | 1,24 / 0,43 | 1,56 |
| Sprint Speer | 2,78 / 3,29 | 1,34 | 1,43 / 1,43 | 1,36 | 1,64 / 1,71 | 1,24 / 0,43 | 1,56 |

Alle 88 Kombinationen bestehen mit ungerundeten Werten. Das engere
Winkelfenster aus dem Lauf ist für den Sprint verworfen. Damit stieg
die zweite Differenz am rechten Ellbogen bei der Machete auf 4,610 und
bei der Axt auf 3,813°/Bild² gegenüber erlaubten 3,354°/Bild².

Im alten `.cache/bewegung/film/lg-axt-lauf-s/mess.json` wechselt der
Ellbogen zwischen Bild 162 und 163 von 19,08 auf 25,01°. Der größte
Betrag der zweiten Differenz dort beträgt 7,00°, im alten CPU-Lauf
6,97° bei Bild 144. Die genannten 3,4° am Oberarm ließen sich auf den
beiden Achsen des Tors im eingeschwungenen Filmabschnitt nicht
reproduzieren. Die frühere Handbegrenzung griff erst bei vollem
Laufanteil. Sie wird jetzt mit der Bewegung eingeblendet. Beim freien
Arm greift die geschlossene Dralllösung auch bei genau 4,2 m/s.

### Prüfbefunde

Die Aufnahmeprüfung meldet elf Abweichungen gegenüber 33 vor der
Nacharbeit. Alle betreffen den Waffenarm. Sechs davon sind die Maxima
des rechten Handwegs in Prozent der mittleren halben Schulterbreite.

| Waffe | Lauf | Sprint | Vorlage |
|---|---:|---:|---:|
| Machete | 167,9 | 175,0 | 147,84 |
| Axt | 167,2 | 177,4 | 147,84 |
| Speer | 180,0 | 188,7 | 147,84 |

Bei der Machete im Lauf, Bild 142, liegt die Hand mit der gegebenen
Griffrichtung etwa 281 mm von der Schultermitte entlang der Hüftachse
entfernt. Zulässig sind rund 248 mm. Die Innenkante liegt im
Spielrahmen bei X ≈ 222 mm. Die Trennebene verlangt auch bei
unterschiedlicher Höhe und Tiefe der Netzpunkte einen freien Abstand
in X. Die Abweichung im Handweg ist keine Eindringtiefe.

Im Sprint erreicht die Machete 79,8 % des Oberarm- und 63,9 % des
Ellbogenausschlags, am Ellbogen r = 0,773 und 43,33 ms Nachlauf.
Die Axt erreicht am Ellbogen 60,9 % gegenüber geforderten 80–90 %.
Beim Speer beträgt der Oberarmausschlag 46,0 % gegenüber 50–70 %.
Die zusätzliche Abspreizung im Lauf beträgt 15,006° gegenüber 15°.

Der Spieltest passiert jetzt alle Rollen. Bei 180° auf der Ebene
sinkt der größte Eintrittsweg von 140,183 auf 129,379 mm je Bild
relativ zum Becken. Der Kern bleibt bei 139,820 mm. Danach stoppt
der Lauf bei 46,230° rechts gegenüber 44,82° plus 1° in der unabhängigen
Zehnerstichprobe. Die Stichprobe bleibt unverändert.

Eine gesonderte Diagnose der nachfolgenden Abschnitte zeigt weitere
Abweichungen. Bei 6,5 m/s erreicht der Kniewinkel beim Aufsatz oder
Abdruck gegen die Fußphase von Auf_Lauf09 links 16,00° und rechts
rund 4,51° Abweichung, gegen den Stützweg 20,97° und 12,19°. Beide
Grenzen bleiben 6°. Beim Sondertempo 8,5 m/s liegt der Vorfuß nach der Umstellung teils bei
21,97° gegenüber mindestens 22°, der Kniewinkel beim Aufsatz über 158°.
Eine zusätzliche Absenkung der Ferse verschlechterte die Korrektur
im Lauf und wurde verworfen. Ein weiterer Konflikt liegt in der
Streckung. In Auf_Lauf09 dreht `calf_r` bei Schlüssel 62 fast nur um Z
(5,73°). Beim Übertragen auf das X-Scharnier bleiben von 6° räumlicher
Winkeltoleranz nur rund 2° Beugung. Der bisherige Abdruckvergleich
erfasst auch die anschließende Flugphase und verlangt höchstens 166°
Innenwinkel. Eine Erweiterung der Grenzen ist nicht erfolgt.

Die Trageprobe passiert den Netzvergleich für Machete, Axt und Speer.
Sie stoppt anschließend wegen drei Axtbefunden. Beim Nachspielen der
Eingaben 6, 36, 72 in der Kampfregel beginnt in Bild 96 der Wechsel
aus der Erholung von `Axt_Quer` in den Vorlauf von `Auf_Axt_Hieb`.
Beide heißen in der Laufzeit `hieb`. Die Griffblende in
`Kimodowechsel.schritt` erkennt anhand der Bewegungsart keinen
Wechsel. Rechts stehen 7,297 m/s Ellbogentempo einer Grenze von
6,381 m/s gegenüber. Eine höhere Gewichtung im Zweihandlöser blieb
wirkungslos. Die Übertragung der vorhandenen Lösekorrektur allein auf
den rechten Arm führte zu 1,56 cm Überlappung der Armkapseln. Beide
Versuche sind verworfen.

Beim schweren Hieb und in `kz_lang` zeigt die rechte Beugeebene vier
Richtungswechsel statt höchstens zwei. Das betrifft dieselbe Stelle,
72 Spielbilder nach Beginn des Hiebs. In der gepackten Einzelspur
`Auf_Axt_Schwer` aus CMU 79_01 [22,229] bei 120 Hz ergibt der
Paralleltransport aus der Armprüfung für die Bilder 0, 22, 42, 52 und
78 bei 60 Hz gerundet 0°, +27°, −14°, +44° und +22°. Damit enthält
selbst die Spur ohne Übergang drei Umkehrungen über 15°. Eine weitere
Glättung des Hiebs würde die vorgegebene Schlagbewegung verändern.

Die Anatomieprüfung meldet fünf Axtbefunde. Der offene Griff nach der
Rolle und die beiden Überschreitungen der Brustmitte entfallen. Beim
Anschluss aus dem Schritt kommen zwei Befunde hinzu. In Bild 63 liegt
der rechte Ellbogen bei 2,788 statt höchstens 2,756 m/s, in Bild 94
kehrt die linke Beugeebene dreimal statt zweimal um. Beim Anschluss
aus der Rolle bleiben rechts fünf Wechsel. Hinzu kommen Bild 96 der
leichten Kette und der schwere Hieb aus dem Tragetest. Beide Tests
brechen noch vor ihren abschließenden Prüfungen ab.

Für die Entscheidung der Leitung bleiben die Übergabe aus dem Querhieb,
die Vereinbarkeit der Trennebene mit dem Handweg und der Umgang mit den
Abweichungen der Vorlagen offen. Der vorhandene Vergleich der Filme
`lh-*` gegen `lg-*` und die Spielprüfung stehen aus.

### Nachprüfung von kimodo33 am 31.12.2026

Der volle Prüflauf der Leitung meldete 416 von 420 bestandenen Testbefehlen.
Die folgenden Angaben beziehen sich auf die CPU-Prüfungen am gepackten Rig.
Die vorherigen Tabellen beschreiben den Ausgangsstand.

| Vorlage und Fundstelle | Übernommenes Merkmal und Maßstab | Umsetzung | Abweichung |
|---|---|---|---|
| CMU 09_04 [30,118) und 09_06 [16,104), 120 Hz, Arm bis ForeArm | Querweg des Ellbogens in m im Bezugssystem der Aufnahme | [Lauf](../src/spieler/kimodolauf.ts) überträgt die Breite senkrecht zur Laufbahn. Die vorherige Schulterachse dreht und kippt beim Schritt. | Der rechte Oberarmausschlag sinkt von 46,23 auf 45,51° bei höchstens 45,82°. Die Anteile der gespiegelten Seite bleiben 15 und 70 %. |
| Dieselben Ausschnitte, Hips bis Neck1 entlang der Laufrichtung | Median 12,88°, am Rig vorher 13,07°. Strecke am Rig 0,5615 m, zwischen erstem und drittem Wirbel 0,2367 m. | [Körperkorrektur](../src/figur/laufzeit.ts) verteilt die Differenz über den kürzeren Hebel. 0,19° × 0,5615 / 0,2367 ≈ 0,45°. Am Brustwirbel zurückdrehen. | Im Lauf 12,88°, im Sprint entfällt diese Korrektur. Die in der älteren Notiz genannten 6° sind kein Messwert für diese Achse. |
| CMU 127_24 und Schritte aus D1462 zum Griff von 80_71 und 79_01 | Schulter–Hand-Achse und Beugeebene am Ende der Ausweichbewegung | [Arm](../src/spieler/kimodoarm.ts) dreht die bisherige Beugeebene mit der Achse und baut die Restdrehung in der vorhandenen Übergabezeit von bis zu 0,32 + 0,20 s ab. Links nach Schritt und Rolle, rechts nach Rolle. | Kinematischer Anschluss zweier Aufnahmen. Eine gemeinsame Aufnahme fehlt. Die Schlagspuren, der Trefferzeitpunkt und alle Prüfgrenzen bleiben erhalten. |

**Verworfene Varianten.** Im Lauf mit Machete bestimmt die aufgesetzte
Saumnaht des Netzes `Female_Ranger_Feet` in Bild 142 den äußeren Rand
(Ecke 6157). Sie liegt rund 254 mm rechts der Schultermitte. Der
Unterschenkel erreicht in Bild 144 selbst rund 245 mm (Ecke 12696).
Mit der bestehenden Griffrichtung sind weitere rund 20 mm bis zum
Handgelenk nötig. Der Grenzwert aus 09_06, Bild 85, entspricht am Rig
rund 248 mm. Die Projektion auf die Hüftachse kommt noch hinzu.
Die Stoffzugabe der unteren Reihe aus `tools/gaengerschnitt.mjs`,
`feldjacke`, allein reicht daher nicht aus. Die Probe mit zusätzlichem
Saumdruck und veränderter Verteilung der Griffkorrektur blieb über dem
Handweg. Sie erzeugte im Sprint mit Machete 3,582°/Bild² am Ellbogen bei
erlaubten 3,354°/Bild². Diese Änderungen sind zurückgenommen.

Eine Übernahme beider fertigen Griffposen beim Wechsel vom Querhieb in den
leichten Holzschlag führte in zwei Varianten zu 4,43 bzw. 2,21 mm
Überlappung der Armkapseln. Auch diese Änderungen sind zurückgenommen.

**Flüssigkeit nach der Korrektur.** Größte zweite Differenz in Grad/Bild²,
60 Hz. Dieselbe Auswertung wie oben. Alle 88 Werte bleiben unter dem
jeweiligen Rohwert plus 1°/Bild². Das belegt nur die geprüften Achsen
im eingeschwungenen Zustand.

| Tempo und Last | Oberarm L vor / ab | Elle L | Oberarm R vor / ab | Elle R | Rumpf vor / seit | Kopf vor / seit | Schulter |
|---|---|---:|---|---:|---|---|---:|
| Lauf Quelle | 1,61 / 0,72 | 0,93 | 1,55 / 1,21 | 0,96 | 0,68 / 0,80 | 0,73 / 0,37 | 1,02 |
| Lauf frei | 1,60 / 0,71 | 0,93 | 1,55 / 1,19 | 0,96 | 0,68 / 0,80 | 0,73 / 0,37 | 1,02 |
| Lauf Machete | 1,60 / 0,71 | 0,93 | 1,33 / 0,98 | 1,31 | 0,68 / 0,80 | 0,73 / 0,37 | 1,02 |
| Lauf Axt | 1,60 / 0,71 | 0,93 | 1,02 / 0,71 | 0,86 | 0,68 / 0,80 | 0,73 / 0,37 | 1,02 |
| Lauf Speer | 1,60 / 0,71 | 0,93 | 0,84 / 0,54 | 0,52 | 0,68 / 0,80 | 0,73 / 0,37 | 1,02 |
| Sprint Quelle | 3,77 / 3,00 | 2,36 | 4,77 / 5,55 | 2,35 | 1,06 / 1,32 | 1,24 / 0,43 | 1,34 |
| Sprint frei | 2,78 / 3,29 | 1,34 | 2,62 / 4,80 | 1,32 | 1,64 / 1,71 | 1,24 / 0,43 | 1,56 |
| Sprint Machete | 2,78 / 3,29 | 1,34 | 2,14 / 2,57 | 3,35 | 1,64 / 1,71 | 1,24 / 0,43 | 1,56 |
| Sprint Axt | 2,78 / 3,29 | 1,34 | 1,78 / 2,57 | 3,02 | 1,64 / 1,71 | 1,24 / 0,43 | 1,56 |
| Sprint Speer | 2,78 / 3,29 | 1,34 | 1,43 / 1,43 | 1,36 | 1,64 / 1,71 | 1,24 / 0,43 | 1,56 |

**Verbleibende Prüfbefunde.** Alle 15 Einzelvergleiche mit der
Zehnerstichprobe bestehen. Danach stoppt `kimodospiel` am Seitenvergleich
der Ellbogen mit 18,39° links und 20,65° rechts, rund 12,3 % bei erlaubten
10 %. Auch die Oberarme liegen mit 50,23° und 45,51° rund 10,4 % auseinander.
Der spätere Abdruckvergleich umfasst auch die Flugphase. In Auf_Lauf09
hat das linke Knie an Schlüssel 0 nur 6,01° Beugung. Selbst mit 6° zusätzlicher
Beugung ergibt das 167,99° Innenwinkel gegenüber 166° im Abdruckfenster.

`kimodoaufnahme` meldet elf Abweichungen. Die maximalen rechten Handwege
im Lauf und Sprint betragen bei der Machete 167,8 / 175,0 %, bei der Axt
167,1 / 177,4 % und beim Speer 179,8 / 188,7 % gegenüber höchstens 147,84 %.
Mit der korrigierten Querprojektion steigt die zusätzliche Abspreizung
am Speer von 15,006 auf 16,480° in Bild 154 bei erlaubten 15°. Im Sprint
bleiben die vier Ausschläge von 79,8 und 63,9 % bei der Machete, 60,9 %
bei der Axt und 46,0 % beim Speer aus dem vorigen Befund. Ein Ausgleich
der Speerneigung allein am Ellbogen unterschritt dessen Mindestweg
mit 11,39° gegenüber 12° und wurde verworfen.

`anatomie` meldet nach dem Anschluss aus Rolle und Schritt keine
zusätzlichen Richtungswechsel mehr. Es bleiben das Ellbogentempo
bei der leichten Kette in Bild 96 und nach dem Schritt in Bild 63
sowie die vier Richtungswechsel im schweren Hieb. `kimodotragen`
meldet weiterhin die leichte Kette und den schweren Hieb in beiden
Eingabefolgen. Die Tests brechen vor ihren Schlussprüfungen ab.

### Nacharbeit nach kimodo33 am 31.12.2026

Gemessen am gepackten Rig bei 60 Hz, ohne Sichtprüfung im Spiel.

| Stelle | Ursache | Umsetzung | Vorher | Nachher |
|---|---|---|---:|---:|
| Rechtes Bein beim Abdrücken im Lauf | Der Ballen blieb ein Bild zu lang am Boden gebunden, danach sprang das Bein in die Aufnahme zurück. | Eigene Lösehöhe `lauf.abheben` von 6 mm in [figurlaufzeit.json](../content/figurlaufzeit.json). `lauf.sohle` bestimmt weiterhin nur die Höhe des Clips. | Sprung 6,8°, Korrektur 7,0° | Sprung 4,4°, Korrektur 5,8° |
| Axtstiel in der rechten Faust beim Einstieg in den Hieb | Arme und Axt wurden getrennt überblendet, die Finger blieben in der Griffschräge des Hiebs. | `fasse` in [kimodofuehrung.ts](../src/spieler/kimodofuehrung.ts) legt den Stiel nach der Blende in die Schar der Griffschrägen und schließt die Finger dazu. | 12,3 mm im Stiel | höchstens 1 mm |
| Axtstiel in der linken Hand beim Folgehieb | Beide Hände hielten den Stiel schon, die Axt wurde trotzdem frei überblendet. | Halten beide Hände, geben sie wie im Schlag selbst die Achse vor. | 18,1 mm im Stiel | höchstens 1 mm |

**Verworfen.** Die weiche Blende der Axt auch für Machete und Speer senkt
den Ruck am Oberarm im schweren Machetenhieb von 20 auf 7°/Bild², führt die
Spitze im Trefferfenster aber weit von ihrer Bahn weg (Machete leicht
36 auf 150 cm, Speer schwer 40 auf 81 cm). Ein weiteres Handgelenk im Sprint
(29°) widerspricht der Aufnahme 104_53, die selbst nur 16,1 bis 16,5° nutzt.
Es bleibt bei 15°.
