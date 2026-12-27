# Kampfprobe D1515–D1519

[Nachtrag D1556–D1560 mit Schaltervergleich](#gegnersinn)

Stand 26.12.2026 · [Ledger](./_INDEX.md) · [Setzungen](../content/kampfprobe.json) · [Durchlauf](../tools/kampfprobe.ts)

**57.218 Siege, 7.582 Niederlagen, kein Abbruch an der Zeitgrenze.** Die 64.800 Duelle verteilen sich auf 162 Paarungen mit je 400 Seeds. Bei den Regenten hängt die Quote stark davon ab, wie viel Ausdauer die Figur nach einem Schlag behält. Keine Kampfwerte geändert.

| Gegnergruppe | Duelle je Profil | Mittelmäßig | Gut | Sehr gut |
|---|---:|---:|---:|---:|
| 11 reguläre Gegner einschließlich Übungsgegner | 13.200 | 98,01 % | 99,97 % | 100,00 % |
| 3 unterschiedliche verhärtete Varianten | 3.600 | 65,19 % | 91,83 % | 99,53 % |
| Brutmutter | 1.200 | 3,67 % | 95,75 % | 99,92 % |
| Flussvater, große Spielfassung | 1.200 | 2,50 % | 87,92 % | 99,33 % |
| Flussvater, alte Fassung im Bach | 1.200 | 1,42 % | 80,92 % | 99,42 % |
| Werksleib | 1.200 | 0,25 % | 49,75 % | 99,92 % |

Alle drei Waffen zählen gleich viel. Die Quoten beschreiben die unten festgelegten Spielweisen. Die Häufigkeit der Begegnungen im Spiel und das Verhalten echter Spieler sind unbekannt.

## Vorschläge und Gegenproben

- **Vor dem Wehr eine Rolle in Reserve üben.** Bei der Klinge gewinnt das mittelmäßige Profil gegen den großen Flussvater 25/400 Duelle (6,25 %). Mit 24 Punkten Reserve gewinnt es 156/400 (39 %). Treffer des Wehrschlags ohne verfügbares Rollfenster wegen Bindung oder Ausdauer sinken von 757 auf 137. Die mittlere Dauer steigt von 38,10 auf 52,61 s, weil die Kämpfe seltener früh mit dem Tod enden.
- **Beim Werksleib das Nachsetzen nach dem Kesselschlag erklären.** Das gute Profil mit Speer gewinnt mit 24 Punkten Reserve 99/400 (24,75 %), mit 36 Punkten 284/400 (71 %) und mit 48 Punkten 285/400 (71,25 %). Beim zweiten Schlag sinkt die Zahl der Treffer ohne verfügbare Rolle wegen Bindung oder Ausdauer von 931 auf 12 bei 36 Punkten. Der zusätzliche Gewinn bei 48 liegt bei einem einzigen Sieg. Vor einer Änderung an den 22 Schadenspunkten des Nachschlags die 36-Punkte-Strategie am Gerät erproben.
- **Kurze Folgeschläge früher ankündigen.** Speermann und Wegelagerer holen zum zweiten Schlag 0,30 s aus. Beim guten Profil reichen 0,25 s Reaktion plus erster sichtbarer Schritt und Rollanlauf rechnerisch bereits über diese Zeit hinaus. Für eine getrennte Probe schlage ich vor, das zweite Zeichen 0,10 s früher zu zeigen. Das entspricht dem bestehenden Vorlauf von 0,40 s beim Wolf. Kein Eingriff in die Schlagdauer. Eine Wirkung auf die Siegquote ist dafür noch nicht belegt.

Die Gegenproben verändern nur die Reserve im Bot. Je Variante wurden dieselben 400 Seeds verwendet. Aufruf mit `npm run kampfprobe -- reserve`.

| Gegner | Waffe | Profil | Siege | % | 95 % in % | Ø s | Ø Treffer erlitten | Häufigster Tod | Gegner nie | Waffe nie | Treffer ohne Rollfenster | Zeitgrenze |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| flussvater-gross | klinge | mittelmäßig (24 Reserve) | 156/400 | 39.00 | 34.35–43.86 | 52.61 | 3.34 | schlickgriff × 107 | – | Laufstich | schlickgriff (gebunden) × 50, wehrschlag (gebunden) × 137, stauwelle (gebunden) × 19, klaerstrom (gebunden) × 3 | 0 |
| werksleib | speer | gut (36 Reserve) | 284/400 | 71.00 | 66.37–75.23 | 102.40 | 3.41 | glutatem × 41 | – | Anlauf | deponiegas (gebunden) × 16, kesselschlag (gebunden) × 6, kesselschlag+1 (gebunden) × 12, glutatem (gebunden) × 77, schwelbrand (gebunden) × 30 | 0 |
| werksleib | speer | gut (48 Reserve) | 285/400 | 71.25 | 66.63–75.47 | 103.21 | 3.42 | glutatem × 34, deponiegas × 34 | – | Anlauf | deponiegas (gebunden) × 18, glutatem (gebunden) × 69, schwelbrand (gebunden) × 36, kesselschlag (gebunden) × 6, kesselschlag+1 (gebunden) × 6 | 0 |

## Flussvater vom Stellen bis zur Rast

[Wehrtest](../tests/wehrsieg.test.ts) mit der großen Fassung, allen drei Phasen, Klinge und sehr gutem Profil, Seed 1515000. Der Test nimmt die beiden Aufträge mit erledigten Voraufträgen an. Das Ergebnis kommt aus dem Kampfbericht. Keine Lebenspunkte oder Phasen werden übersprungen.

| Umgebung | Sieg nach | Größte Wassertiefe der Figur | Wasser nach dem Sieg |
|---|---:|---:|---|
| Staubecken | 68,10 s | 0,19 m | Wasserstand unverändert, Region noch ungeheilt |
| Flut | 68,22 s | 0,62 m | 46,5 auf 43,6 m in 45 s, Bach bleibt wasserführend |

1. Der Sieg öffnet den Gleiter, liefert Mark für den Dauersud und erhöht die Markenfassung um zwei. Das Wehr bleibt ansprechbar. Erneutes Stellen und doppelter Abschluss sind gesperrt. Rückzug und Niederlage geben keinen Sieg.
2. Aktuellen Stand schreiben und laden. Leben, Position und Sieg bleiben erhalten. Die Flut läuft beim Laden eines abgeschlossenen Kampfes kein zweites Mal aus. Heilung und Talwandel sind eigene Schritte.
3. „Was im Stau liegt“ und „Der Kern im Stau“ sind erfüllt. Erst beim Abholen kommen 1 Herzfunke, 2 Reinkulturen, 3 Quellwasser und 2 Harzverbände in den Beutel. „Was danach wächst“ wird verfügbar. Nach Rast und erneutem Laden gelten der Talwandel und die gefüllte Marke. Die Löhne sind jeweils nur einmal abholbar.

Geprüft sind die Regeln, der Speicherweg einschließlich Rastkopie und der Lader mit einer separaten Ablage im Arbeitsspeicher. Das echte Höhenfeld liefert Boden und Wasser für die Kampfhöhen, den Tiefgang und den Wasserangriff. Die Kollision berücksichtigt Gebäude, feste Szenenkörper, Szenenstämme und bei Flut verkeiltes Holz. Mit diesen Hindernissen und der Ausdauerzehrung beim Waten gelten die oben angegebenen Kampfzeiten. Die prozedural verteilten Einzelobjekte, das vollständige Bewegungsverhalten am Hang, Bedienung und Browser-Speicher sind am Gerät zu prüfen.

### Im Spiel

`?kampfprobe=1` ist standardmäßig aus. **Einen eigenen Testspielstand ohne besiegten Flussvater verwenden.** Die Adressen mit Absetzpunkt schreiben im Spiel auf den aktiven Platz. Für den Vergleich beider Siege zwei getrennte Ausgangsstände verwenden. Beim Neuladen zur Positionsprüfung `absetzen` entfernen, den Flutschalter beibehalten.

- Einzelduell am Übungsplatz mit `/?kampfprobe=1&kampf=myzelmolch`. Die Probe verdoppelt einen einzeln angegebenen Gegner nicht.
- Wehr ohne Flut mit `/?kampfprobe=1&absetzen=1076.92,873.50,30`, mit Flut über `/?kampfprobe=1&flut=1&absetzen=1079.82,872.57,40`.
- Mit F ansprechen und „Stellen“ wählen. WASD bewegt, L erfasst das Ziel, J/I schlagen leicht/schwer, K rollt, U blockt, Pfeiltasten wählen die Linie. 1/2/3 wählen Klinge/Axt/Speer, sofern vorhanden. Nach dem Sieg am Wehr den Hinweis zu Mark, Fassung und Aufträgen prüfen. Löhne bei den Auftraggebern abholen.

### Behobene Ablauffehler hinter dem Schalter

- Die Körper des Myzelmolchs und der Figur berühren sich frontal bei 0,80 + 0,28 + 0,40 = 1,480 m. Die KI wartete auf höchstens 1,18 × 0,90 + 0,40 + 0,01 = 1,472 m. Die fehlenden 8 mm führten bei abwartendem Spiel zu 120 s ohne Angriff. Bei Kontakt kann das Tier jetzt innerhalb seiner Schlagreichweite beginnen. Der Test spielt beide Fälle.
- Am Wehr bezogen sich die Anzeige und die Bestätigung auf unterschiedliche Mittelpunkte. Beide verwenden in der Probe das Lager in der Rinne. Geprüft bei 18 m und 18,01 m. Die Auswertung prüft den Sieg und die ID im Bericht, da die Aufstellung nur „kapsel“ heißt.
- Der Flutbeginn hing von den ersten drei Sekunden nach dem Einhängen der Szene ab. Die Probe unterscheidet den geladenen Sieg vom laufenden Kampf beim Initialisieren des Pegels.

## Verfahren und Grenzen

`npm run kampfprobe` gibt die folgenden Tabellen aus. `npm run kampfprobe -- 1` liefert eine Stichprobe. Der Prüflauf enthält [Kurztests](../tests/kampfprobe.test.ts) mit einem Seed je Paarung, Gegenbeispielen und beiden Wehrproben. Die Vergleichszeilen der Menschen wurden nach Einbeziehung der Rückzugsfrist erneut mit allen Seeds gerechnet. Nur die Dauer änderte sich.

| Profil | Reaktion | Streuung | Fehler je Ansage | Ausdauerreserve |
|---|---:|---:|---:|---:|
| mittelmäßig | 0,38 s | 0,08 s | 25 % | 0 |
| gut | 0,25 s | 0,05 s | 10 % | 24 |
| sehr gut | 0,18 s | 0,025 s | 3 % | 36 |

- Alle Profile sind Setzungen nach den Bot-Vorbildern D171 und D905. Reaktion und Abwehrzeitpunkt streuen normalverteilt, Reaktion mindestens 0,12 s. Bei einem Fehler fällt die Abwehr aus. Die Fehlerquote gilt auch für die Wahl gegen eine gedeckte Linie. Die Reserve ist die nach einem eigenen Schlag eingeplante Ausdauer in Vielfachen der Rollkosten. Gespielt wird ohne Heilung, Schmiedezuschläge, Geräteeinsatz, Reinigung und Ausrüstungsboni.
- [Gegnerregister](../src/kampf/gegnerregister.ts), [Waffen](../content/waffen/_INDEX.md), [Verhärtete](../content/verhaertete.json) und [Regenten](../src/spiel/regentenkampf.ts) bestimmen den Bestand. Die Faktoren hinter × stehen für Leben und Schaden. Gleiche Verhärtungen an mehreren Orten zählen einmal. Die Einzelduelle beginnen auf ebener Fläche bei 8 m, Regenten bei 12 m mit zufälliger Anlaufrichtung. Für wassergebundene Angriffe dient der 4,2 m breite Modellbach aus D905. Die gesonderten Wehrsiege oben verwenden das reale Staubecken im Spiel.
- Gegen reguläre Gegner pariert die Figur, rollt bei blockbrechenden Angriffen und nutzt offene Fenster. Beim Regenten greift sie auch in Pausen an und rollt seitwärts. Bei Betäubung holt sie schwer aus, falls die Zeit reicht. Die Wachlinie darf nach ihrem Zusammenbruch wieder aufstehen. Aufgebende werden verschont. Die Dauer enthält ihren Rückzug.
- Quellen für die Bewegung sind [Echtzeitregel](../src/kampf/echtzeit.ts), [Tempo](../src/spieler/tempo.ts), [Bewegungsdaten](../content/bewegung.json) und [Beckenplan](../content/staubecken.json). Feste Schritte von 1/120 s, Blickdrehung bis 7 rad/s, Laufschritt 4,2 m/s, Sprint 8,5 m/s. Am Wehr ab 0,30 m Wassertiefe 1,9 m/s und beim Waten 7 Ausdauerpunkte/s. Die Rolle legt 3,8 m in 0,55 s zurück. Der Test prüft Strecke und Schutzfenster Schritt für Schritt.
- **Physikalische Grenzen.** Der Bot gibt wie der Kampfkern ebene Wege und Drehraten vor. Das Spiel beschleunigt den Laufschritt gegenüber realem Gehen (1,2–1,4 m/s laut Bewegungsdaten) wegen der Weglängen. Rollschutz und Durchtauchen durch Gegner dienen dem Ausweichen. Ausdauerpunkte ersetzen keine Energiebilanz. Die Regeln enthalten keine vollständige Dynamik von Masse, Drehmoment, Reibung, Auftrieb oder Strömung. Der Pegel folgt der vorhandenen Auslaufkurve, der Wels der vorhandenen Tiefgangsregel. Die Probe ändert diese Vorgaben nicht.
- Gleiche Seeds 1515000–1515399 je Zeile, 95-%-Wilson-Intervall je Quote (z = 1,96, maximal rund ±4,9 Prozentpunkte). Es beschreibt die Streuung unter dem Botmodell. Nicht auf reale Spieler oder alle Paarungen gemeinsam übertragbar. Zeitgrenzen von 120 s und bei Regenten 300 s zählen im Nenner und in der Dauer, separat von den Toden.

## Geänderte Dateien

- Setzungen und Prüfung in `content/kampfprobe.json`, `src/data/schema.ts`, `tools/validate.ts`.
- Durchlauf und Prüfkette in `tools/kampfprobe.ts`, `tools/kampfbot.ts` (bestehenden Zufallsgenerator freigegeben), `package.json`, `tests/kampfprobe.test.ts`, `tests/wehrsieg.test.ts`.
- Schalter, Kampf und Sieg in `src/main.tsx`, `src/spiel/region.ts`, `src/spiel/wehrsieg.ts`, `src/spiel/regentenkampf.ts`, `src/kampf/echtzeit.ts`, `src/kampf/Kampfplatz.tsx`.
- Gemeinsame Watwerte und Wehr in `src/spieler/tempo.ts`, `src/world/lod.ts`, `src/world/flutpegel.ts`, `src/scenes/RegionsSzene.tsx`, `src/scenes/Flutholz.tsx`.
- Dieser Bericht und die Register in `content/`, `docs/`, `src/`, `tests/` und `tools/`.

## Alle Duelle

Dauer und erlittene Treffer sind Mittelwerte über alle Ausgänge. Treffer zählen bei positivem Schaden. Der häufigste tödliche Schlag steht mit Anzahl da, bei Gleichstand alle. „Nie“ zählt tatsächlich begonnene Angriffe. +1 bezeichnet den ersten Nachschlag eines Regenten. „Grundschlag“ steht für einen unbenannten Angriff. Aufbäumen setzt einen Reinigungsgriff voraus und fehlt daher in allen Wachwolf-Duellen.

**Ohne Rollfenster** zählt erlittene Treffer, für die nach dem Erkennen auf der tatsächlichen Zeitachse kein legaler Rollstart den Kontakt mit Unverwundbarkeit abgedeckt hätte. „Spät“ bedeutet zu wenig Reaktionszeit, „gebunden“ umfasst eigene Aktionen und fehlende Ausdauer. Eine vorherige andere Position, ein Block oder das Vorwegnehmen einer Kette können den Treffer trotzdem verhindern. Die zweite Tabelle isoliert die Vorlaufzeit bei freier Figur und voller Ausdauer. Bei der gesetzten Mindestreaktion hat jeder einzelne Angriff ein Zeitfenster.

| Gegner | Waffe | Profil | Siege | % | 95 % in % | Ø s | Ø Treffer erlitten | Häufigster Tod | Gegner nie | Waffe nie | Treffer ohne Rollfenster | Zeitgrenze |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| axtmann | klinge | mittelmäßig | 378/400 | 94.50 | 91.81–96.34 | 9.73 | 0.88 | Axthieb × 22 | – | Laufstich | Axthieb (gebunden) × 91 | 0 |
| axtmann | klinge | gut | 399/400 | 99.75 | 98.60–99.96 | 9.02 | 0.20 | Axthieb × 1 | – | Stich, Laufstich | Axthieb (gebunden) × 3 | 0 |
| axtmann | klinge | sehr gut | 400/400 | 100.00 | 99.05–100.00 | 8.69 | 0.03 | – | – | Stich, Laufstich | – | 0 |
| axtmann | axt | mittelmäßig | 372/400 | 93.00 | 90.07–95.11 | 9.75 | 0.94 | Axthieb × 28 | – | Spalthieb, Laufhieb | Axthieb (gebunden) × 95 | 0 |
| axtmann | axt | gut | 400/400 | 100.00 | 99.05–100.00 | 9.27 | 0.22 | – | – | Spalthieb, Laufhieb | Axthieb (gebunden) × 3 | 0 |
| axtmann | axt | sehr gut | 400/400 | 100.00 | 99.05–100.00 | 8.83 | 0.03 | – | – | Spalthieb, Laufhieb | – | 0 |
| axtmann | speer | mittelmäßig | 334/400 | 83.50 | 79.55–86.82 | 10.51 | 1.60 | Axthieb × 66 | – | Anlauf | Axthieb (gebunden) × 100, Axthieb (spät) × 1 | 0 |
| axtmann | speer | gut | 400/400 | 100.00 | 99.05–100.00 | 10.41 | 0.37 | – | – | Anlauf | – | 0 |
| axtmann | speer | sehr gut | 400/400 | 100.00 | 99.05–100.00 | 10.06 | 0.05 | – | – | Anlauf | – | 0 |
| fuchs | klinge | mittelmäßig | 400/400 | 100.00 | 99.05–100.00 | 2.81 | 0.70 | – | – | Stich, Laufstich | Schnappen (spät) × 244 | 0 |
| fuchs | klinge | gut | 400/400 | 100.00 | 99.05–100.00 | 2.59 | 0.14 | – | – | Stich, Laufstich | Schnappen (spät) × 5 | 0 |
| fuchs | klinge | sehr gut | 400/400 | 100.00 | 99.05–100.00 | 2.54 | 0.03 | – | – | Stich, Laufstich | – | 0 |
| fuchs | axt | mittelmäßig | 400/400 | 100.00 | 99.05–100.00 | 2.54 | 0.70 | – | – | Spalthieb, Laufhieb | Schnappen (spät) × 244 | 0 |
| fuchs | axt | gut | 400/400 | 100.00 | 99.05–100.00 | 2.34 | 0.14 | – | – | Spalthieb, Laufhieb | Schnappen (spät) × 5 | 0 |
| fuchs | axt | sehr gut | 400/400 | 100.00 | 99.05–100.00 | 2.29 | 0.03 | – | – | Spalthieb, Laufhieb | – | 0 |
| fuchs | speer | mittelmäßig | 400/400 | 100.00 | 99.05–100.00 | 3.82 | 1.21 | – | – | Anlauf | Schnappen (spät) × 411 | 0 |
| fuchs | speer | gut | 400/400 | 100.00 | 99.05–100.00 | 2.89 | 0.16 | – | – | Anlauf | Schnappen (spät) × 6 | 0 |
| fuchs | speer | sehr gut | 400/400 | 100.00 | 99.05–100.00 | 2.77 | 0.03 | – | – | Anlauf | – | 0 |
| gams | klinge | mittelmäßig | 400/400 | 100.00 | 99.05–100.00 | 3.31 | 0.56 | – | – | Stich | Kopfstoss (spät) × 148 | 0 |
| gams | klinge | gut | 400/400 | 100.00 | 99.05–100.00 | 3.30 | 0.14 | – | – | – | – | 0 |
| gams | klinge | sehr gut | 400/400 | 100.00 | 99.05–100.00 | 3.46 | 0.03 | – | – | – | – | 0 |
| gams | axt | mittelmäßig | 400/400 | 100.00 | 99.05–100.00 | 3.39 | 0.56 | – | – | Spalthieb, Laufhieb | Kopfstoss (spät) × 148 | 0 |
| gams | axt | gut | 400/400 | 100.00 | 99.05–100.00 | 3.75 | 0.15 | – | – | Spalthieb, Laufhieb | – | 0 |
| gams | axt | sehr gut | 400/400 | 100.00 | 99.05–100.00 | 4.18 | 0.07 | – | – | Spalthieb, Laufhieb | – | 0 |
| gams | speer | mittelmäßig | 400/400 | 100.00 | 99.05–100.00 | 5.22 | 1.26 | – | – | Anlauf | Kopfstoss (spät) × 334, Kopfstoss (gebunden) × 1 | 0 |
| gams | speer | gut | 400/400 | 100.00 | 99.05–100.00 | 3.74 | 0.17 | – | – | Anlauf | – | 0 |
| gams | speer | sehr gut | 400/400 | 100.00 | 99.05–100.00 | 4.74 | 0.07 | – | – | Anlauf | – | 0 |
| grathorn | klinge | mittelmäßig | 400/400 | 100.00 | 99.05–100.00 | 3.93 | 0.37 | – | – | Stich, Laufstich | Grundschlag (spät) × 5 | 0 |
| grathorn | klinge | gut | 400/400 | 100.00 | 99.05–100.00 | 3.96 | 0.15 | – | – | Laufstich | – | 0 |
| grathorn | klinge | sehr gut | 400/400 | 100.00 | 99.05–100.00 | 3.80 | 0.03 | – | – | Stich, Laufstich | – | 0 |
| grathorn | axt | mittelmäßig | 400/400 | 100.00 | 99.05–100.00 | 5.42 | 0.93 | – | – | Spalthieb, Laufhieb | Grundschlag (gebunden) × 184, Grundschlag (spät) × 11 | 0 |
| grathorn | axt | gut | 400/400 | 100.00 | 99.05–100.00 | 6.62 | 1.26 | – | – | Spalthieb, Laufhieb | – | 0 |
| grathorn | axt | sehr gut | 400/400 | 100.00 | 99.05–100.00 | 6.35 | 0.10 | – | – | Spalthieb, Laufhieb | – | 0 |
| grathorn | speer | mittelmäßig | 400/400 | 100.00 | 99.05–100.00 | 6.01 | 0.96 | – | – | Anlauf | Grundschlag (gebunden) × 3, Grundschlag (spät) × 12 | 0 |
| grathorn | speer | gut | 400/400 | 100.00 | 99.05–100.00 | 5.60 | 0.38 | – | – | Anlauf | – | 0 |
| grathorn | speer | sehr gut | 400/400 | 100.00 | 99.05–100.00 | 5.11 | 0.06 | – | – | Anlauf | – | 0 |
| keiler | klinge | mittelmäßig | 400/400 | 100.00 | 99.05–100.00 | 6.79 | 1.11 | – | – | – | Grundschlag (gebunden) × 319 | 0 |
| keiler | klinge | gut | 400/400 | 100.00 | 99.05–100.00 | 16.58 | 0.66 | – | – | – | Grundschlag (gebunden) × 3 | 0 |
| keiler | klinge | sehr gut | 400/400 | 100.00 | 99.05–100.00 | 22.15 | 0.26 | – | – | Zweihandhieb, Laufstich | – | 0 |
| keiler | axt | mittelmäßig | 399/400 | 99.75 | 98.60–99.96 | 6.90 | 1.20 | Grundschlag × 1 | – | Spalthieb, Laufhieb | Grundschlag (gebunden) × 324 | 0 |
| keiler | axt | gut | 400/400 | 100.00 | 99.05–100.00 | 12.71 | 0.48 | – | – | Spalthieb, Laufhieb | Grundschlag (gebunden) × 3 | 0 |
| keiler | axt | sehr gut | 400/400 | 100.00 | 99.05–100.00 | 16.69 | 0.20 | – | – | Spalthieb, Laufhieb | – | 0 |
| keiler | speer | mittelmäßig | 388/400 | 97.00 | 94.83–98.28 | 13.77 | 1.96 | Grundschlag × 12 | – | Anlauf | Grundschlag (gebunden) × 303 | 0 |
| keiler | speer | gut | 399/400 | 99.75 | 98.60–99.96 | 22.62 | 0.96 | Grundschlag × 1 | – | Anlauf | Grundschlag (gebunden) × 8 | 0 |
| keiler | speer | sehr gut | 400/400 | 100.00 | 99.05–100.00 | 27.06 | 0.30 | – | – | Weitstoss, Anlauf | – | 0 |
| myzelmolch | klinge | mittelmäßig | 400/400 | 100.00 | 99.05–100.00 | 3.36 | 0.39 | – | – | Stich, Laufstich | Schnappen (spät) × 19 | 0 |
| myzelmolch | klinge | gut | 400/400 | 100.00 | 99.05–100.00 | 3.26 | 0.14 | – | – | Stich, Laufstich | – | 0 |
| myzelmolch | klinge | sehr gut | 400/400 | 100.00 | 99.05–100.00 | 3.21 | 0.03 | – | – | Stich, Laufstich | – | 0 |
| myzelmolch | axt | mittelmäßig | 400/400 | 100.00 | 99.05–100.00 | 3.97 | 0.39 | – | – | Spalthieb, Laufhieb | Schnappen (spät) × 19 | 0 |
| myzelmolch | axt | gut | 400/400 | 100.00 | 99.05–100.00 | 5.03 | 0.32 | – | – | Spalthieb, Laufhieb | – | 0 |
| myzelmolch | axt | sehr gut | 400/400 | 100.00 | 99.05–100.00 | 4.92 | 0.06 | – | – | Spalthieb, Laufhieb | – | 0 |
| myzelmolch | speer | mittelmäßig | 400/400 | 100.00 | 99.05–100.00 | 5.02 | 0.55 | – | – | Anlauf | Schnappen (spät) × 28 | 0 |
| myzelmolch | speer | gut | 400/400 | 100.00 | 99.05–100.00 | 4.90 | 0.16 | – | – | Anlauf | – | 0 |
| myzelmolch | speer | sehr gut | 400/400 | 100.00 | 99.05–100.00 | 4.69 | 0.03 | – | – | Anlauf | – | 0 |
| speermann | klinge | mittelmäßig | 396/400 | 99.00 | 97.46–99.61 | 8.32 | 1.26 | Nachstoss × 4 | – | – | Stoss (spät) × 81, Nachstoss (spät) × 242, Stoss (gebunden) × 62 | 0 |
| speermann | klinge | gut | 400/400 | 100.00 | 99.05–100.00 | 8.00 | 0.21 | – | – | – | Nachstoss (spät) × 16, Stoss (gebunden) × 4 | 0 |
| speermann | klinge | sehr gut | 400/400 | 100.00 | 99.05–100.00 | 7.80 | 0.03 | – | – | Hieb, Rückhand, Stich, Laufstich | – | 0 |
| speermann | axt | mittelmäßig | 394/400 | 98.50 | 96.77–99.31 | 8.51 | 1.15 | Nachstoss × 6 | – | Spalthieb, Laufhieb | Stoss (spät) × 78, Nachstoss (spät) × 221, Stoss (gebunden) × 38 | 0 |
| speermann | axt | gut | 400/400 | 100.00 | 99.05–100.00 | 7.84 | 0.20 | – | – | Spalthieb, Laufhieb | Nachstoss (spät) × 15, Stoss (gebunden) × 3, Nachstoss (gebunden) × 1 | 0 |
| speermann | axt | sehr gut | 400/400 | 100.00 | 99.05–100.00 | 7.62 | 0.03 | – | – | Querhieb, Spalthieb, Laufhieb | – | 0 |
| speermann | speer | mittelmäßig | 393/400 | 98.25 | 96.43–99.15 | 9.13 | 1.48 | Nachstoss × 5 | – | Anlauf | Stoss (spät) × 102, Nachstoss (spät) × 291, Stoss (gebunden) × 2 | 0 |
| speermann | speer | gut | 400/400 | 100.00 | 99.05–100.00 | 8.15 | 0.22 | – | – | Anlauf | Nachstoss (spät) × 18 | 0 |
| speermann | speer | sehr gut | 400/400 | 100.00 | 99.05–100.00 | 7.88 | 0.03 | – | – | Stoss, Nachstoss, Anlauf | – | 0 |
| uebungsgegner | klinge | mittelmäßig | 400/400 | 100.00 | 99.05–100.00 | 4.11 | 0.36 | – | – | Stich, Laufstich | – | 0 |
| uebungsgegner | klinge | gut | 400/400 | 100.00 | 99.05–100.00 | 3.92 | 0.14 | – | – | Laufstich | – | 0 |
| uebungsgegner | klinge | sehr gut | 400/400 | 100.00 | 99.05–100.00 | 3.89 | 0.03 | – | – | Laufstich | – | 0 |
| uebungsgegner | axt | mittelmäßig | 400/400 | 100.00 | 99.05–100.00 | 6.08 | 0.76 | – | – | Spalthieb, Laufhieb | – | 0 |
| uebungsgegner | axt | gut | 400/400 | 100.00 | 99.05–100.00 | 6.75 | 0.45 | – | – | Spalthieb, Laufhieb | – | 0 |
| uebungsgegner | axt | sehr gut | 400/400 | 100.00 | 99.05–100.00 | 6.74 | 0.10 | – | – | Spalthieb, Laufhieb | – | 0 |
| uebungsgegner | speer | mittelmäßig | 400/400 | 100.00 | 99.05–100.00 | 6.37 | 0.77 | – | – | Anlauf | – | 0 |
| uebungsgegner | speer | gut | 400/400 | 100.00 | 99.05–100.00 | 6.30 | 0.30 | – | – | Anlauf | – | 0 |
| uebungsgegner | speer | sehr gut | 400/400 | 100.00 | 99.05–100.00 | 6.16 | 0.06 | – | – | Anlauf | – | 0 |
| wachwolf | klinge | mittelmäßig | 400/400 | 100.00 | 99.05–100.00 | 4.83 | 0.76 | – | Aufbäumen | Stich, Laufstich | Biss (spät) × 63, Nachbiss (spät) × 107 | 0 |
| wachwolf | klinge | gut | 400/400 | 100.00 | 99.05–100.00 | 4.49 | 0.16 | – | Aufbäumen | Stich, Laufstich | Nachbiss (spät) × 1 | 0 |
| wachwolf | klinge | sehr gut | 400/400 | 100.00 | 99.05–100.00 | 4.36 | 0.03 | – | Aufbäumen | Rückhand, Stich, Laufstich | – | 0 |
| wachwolf | axt | mittelmäßig | 400/400 | 100.00 | 99.05–100.00 | 5.13 | 0.76 | – | Aufbäumen | Laufhieb | Biss (spät) × 63, Nachbiss (spät) × 107 | 0 |
| wachwolf | axt | gut | 400/400 | 100.00 | 99.05–100.00 | 4.98 | 0.16 | – | Aufbäumen | Laufhieb | Nachbiss (spät) × 1 | 0 |
| wachwolf | axt | sehr gut | 400/400 | 100.00 | 99.05–100.00 | 4.86 | 0.03 | – | Aufbäumen | Laufhieb | – | 0 |
| wachwolf | speer | mittelmäßig | 400/400 | 100.00 | 99.05–100.00 | 5.56 | 1.00 | – | Aufbäumen | Anlauf | Biss (spät) × 86, Nachbiss (spät) × 141 | 0 |
| wachwolf | speer | gut | 400/400 | 100.00 | 99.05–100.00 | 4.86 | 0.17 | – | Aufbäumen | Anlauf | Nachbiss (spät) × 1 | 0 |
| wachwolf | speer | sehr gut | 400/400 | 100.00 | 99.05–100.00 | 4.70 | 0.03 | – | Aufbäumen | Nachstoss, Anlauf | – | 0 |
| wegelagerer | klinge | mittelmäßig | 389/400 | 97.25 | 95.14–98.46 | 8.72 | 1.08 | Nachhieb × 10 | – | Laufstich | Hieb (spät) × 76, Nachhieb (spät) × 207, Hieb (gebunden) × 30 | 0 |
| wegelagerer | klinge | gut | 399/400 | 99.75 | 98.60–99.96 | 8.07 | 0.20 | Nachhieb × 1 | – | Laufstich | Nachhieb (spät) × 16, Hieb (gebunden) × 2 | 0 |
| wegelagerer | klinge | sehr gut | 400/400 | 100.00 | 99.05–100.00 | 7.88 | 0.03 | – | – | Hieb, Rückhand, Stich, Laufstich | – | 0 |
| wegelagerer | axt | mittelmäßig | 369/400 | 92.25 | 89.21–94.49 | 9.45 | 1.63 | Nachhieb × 28 | – | Spalthieb, Laufhieb | Hieb (spät) × 108, Nachhieb (spät) × 311, Hieb (gebunden) × 105 | 0 |
| wegelagerer | axt | gut | 400/400 | 100.00 | 99.05–100.00 | 8.94 | 0.33 | – | – | Spalthieb, Laufhieb | Hieb (gebunden) × 36, Nachhieb (spät) × 25 | 0 |
| wegelagerer | axt | sehr gut | 400/400 | 100.00 | 99.05–100.00 | 8.63 | 0.06 | – | – | Spalthieb, Laufhieb | Hieb (gebunden) × 12 | 0 |
| wegelagerer | speer | mittelmäßig | 325/400 | 81.25 | 77.13–84.77 | 9.93 | 2.53 | Nachhieb × 65 | – | Anlauf | Hieb (spät) × 167, Nachhieb (spät) × 481, Hieb (gebunden) × 105, Nachhieb (gebunden) × 1 | 0 |
| wegelagerer | speer | gut | 399/400 | 99.75 | 98.60–99.96 | 9.99 | 0.47 | Nachhieb × 1 | – | Anlauf | Nachhieb (spät) × 38, Hieb (gebunden) × 9 | 0 |
| wegelagerer | speer | sehr gut | 400/400 | 100.00 | 99.05–100.00 | 9.67 | 0.05 | – | – | Stoss, Nachstoss, Anlauf | – | 0 |
| wolf | klinge | mittelmäßig | 400/400 | 100.00 | 99.05–100.00 | 3.14 | 0.76 | – | – | Stich, Laufstich | Biss (spät) × 63, Nachbiss (spät) × 107 | 0 |
| wolf | klinge | gut | 400/400 | 100.00 | 99.05–100.00 | 2.80 | 0.16 | – | – | Stich, Laufstich | Nachbiss (spät) × 1 | 0 |
| wolf | klinge | sehr gut | 400/400 | 100.00 | 99.05–100.00 | 2.66 | 0.03 | – | – | Hieb, Rückhand, Stich, Laufstich | – | 0 |
| wolf | axt | mittelmäßig | 400/400 | 100.00 | 99.05–100.00 | 3.65 | 0.76 | – | – | Spalthieb, Laufhieb | Biss (spät) × 63, Nachbiss (spät) × 107 | 0 |
| wolf | axt | gut | 400/400 | 100.00 | 99.05–100.00 | 4.45 | 0.39 | – | – | Spalthieb, Laufhieb | Nachbiss (spät) × 2 | 0 |
| wolf | axt | sehr gut | 400/400 | 100.00 | 99.05–100.00 | 4.15 | 0.07 | – | – | Spalthieb, Laufhieb | – | 0 |
| wolf | speer | mittelmäßig | 400/400 | 100.00 | 99.05–100.00 | 4.36 | 0.96 | – | – | Anlauf | Biss (spät) × 71, Nachbiss (spät) × 140 | 0 |
| wolf | speer | gut | 400/400 | 100.00 | 99.05–100.00 | 3.70 | 0.19 | – | – | Anlauf | Nachbiss (spät) × 1 | 0 |
| wolf | speer | sehr gut | 400/400 | 100.00 | 99.05–100.00 | 4.68 | 0.07 | – | – | Anlauf | – | 0 |
| keiler×2/1.3 | klinge | mittelmäßig | 1/400 | 0.25 | 0.04–1.40 | 13.66 | 3.00 | Grundschlag × 399 | – | – | Grundschlag (gebunden) × 760 | 0 |
| keiler×2/1.3 | klinge | gut | 300/400 | 75.00 | 70.53–78.99 | 38.83 | 1.75 | Grundschlag × 100 | – | Zweihandhieb | Grundschlag (gebunden) × 8 | 0 |
| keiler×2/1.3 | klinge | sehr gut | 394/400 | 98.50 | 96.77–99.31 | 48.40 | 0.62 | Grundschlag × 6 | – | Zweihandhieb | – | 0 |
| keiler×2/1.3 | axt | mittelmäßig | 141/400 | 35.25 | 30.73–40.05 | 21.00 | 2.56 | Grundschlag × 259 | – | Spalthieb, Laufhieb | Grundschlag (gebunden) × 142 | 0 |
| keiler×2/1.3 | axt | gut | 350/400 | 87.50 | 83.90–90.39 | 31.80 | 1.34 | Grundschlag × 50 | – | Spalthieb, Laufhieb | Grundschlag (gebunden) × 8 | 0 |
| keiler×2/1.3 | axt | sehr gut | 397/400 | 99.25 | 97.82–99.74 | 37.83 | 0.46 | Grundschlag × 3 | – | Spalthieb, Laufhieb | – | 0 |
| keiler×2/1.3 | speer | mittelmäßig | 0/400 | 0.00 | 0.00–0.95 | 16.52 | 3.00 | Grundschlag × 400 | – | Weitstoss, Anlauf | Grundschlag (gebunden) × 572 | 0 |
| keiler×2/1.3 | speer | gut | 279/400 | 69.75 | 65.08–74.05 | 44.09 | 1.89 | Grundschlag × 121 | – | Weitstoss, Anlauf | Grundschlag (gebunden) × 16 | 0 |
| keiler×2/1.3 | speer | sehr gut | 392/400 | 98.00 | 96.10–98.98 | 55.16 | 0.65 | Grundschlag × 8 | – | Weitstoss, Anlauf | – | 0 |
| grathorn×2/1.3 | klinge | mittelmäßig | 353/400 | 88.25 | 84.72–91.05 | 10.08 | 2.12 | Grundschlag × 47 | – | Laufstich | Grundschlag (gebunden) × 355, Grundschlag (spät) × 33 | 0 |
| grathorn×2/1.3 | klinge | gut | 390/400 | 97.50 | 95.46–98.64 | 12.18 | 1.30 | Grundschlag × 10 | – | Laufstich | Grundschlag (gebunden) × 159 | 0 |
| grathorn×2/1.3 | klinge | sehr gut | 400/400 | 100.00 | 99.05–100.00 | 11.42 | 0.22 | – | – | Stich, Laufstich | – | 0 |
| grathorn×2/1.3 | axt | mittelmäßig | 318/400 | 79.50 | 75.27–83.17 | 11.67 | 2.73 | Grundschlag × 82 | – | Spalthieb, Laufhieb | Grundschlag (gebunden) × 342, Grundschlag (spät) × 32 | 0 |
| grathorn×2/1.3 | axt | gut | 393/400 | 98.25 | 96.43–99.15 | 12.42 | 1.68 | Grundschlag × 7 | – | Spalthieb, Laufhieb | – | 0 |
| grathorn×2/1.3 | axt | sehr gut | 400/400 | 100.00 | 99.05–100.00 | 12.24 | 2.04 | – | – | Spalthieb, Laufhieb | – | 0 |
| grathorn×2/1.3 | speer | mittelmäßig | 334/400 | 83.50 | 79.55–86.82 | 12.35 | 2.26 | Grundschlag × 66 | – | Anlauf | Grundschlag (gebunden) × 85, Grundschlag (spät) × 36 | 0 |
| grathorn×2/1.3 | speer | gut | 394/400 | 98.50 | 96.77–99.31 | 11.95 | 0.90 | Grundschlag × 6 | – | Anlauf | – | 0 |
| grathorn×2/1.3 | speer | sehr gut | 400/400 | 100.00 | 99.05–100.00 | 10.94 | 0.16 | – | – | Anlauf | – | 0 |
| fuchs×2.5/1.4 | klinge | mittelmäßig | 400/400 | 100.00 | 99.05–100.00 | 4.57 | 1.70 | – | – | Laufstich | Schnappen (spät) × 549, Schnappen (gebunden) × 91 | 0 |
| fuchs×2.5/1.4 | klinge | gut | 400/400 | 100.00 | 99.05–100.00 | 6.39 | 1.37 | – | – | Laufstich | Schnappen (spät) × 17, Schnappen (gebunden) × 338 | 0 |
| fuchs×2.5/1.4 | klinge | sehr gut | 400/400 | 100.00 | 99.05–100.00 | 7.15 | 1.10 | – | – | Laufstich | Schnappen (gebunden) × 389 | 0 |
| fuchs×2.5/1.4 | axt | mittelmäßig | 400/400 | 100.00 | 99.05–100.00 | 6.85 | 3.09 | – | – | Spalthieb, Laufhieb | Schnappen (spät) × 837, Schnappen (gebunden) × 320 | 0 |
| fuchs×2.5/1.4 | axt | gut | 400/400 | 100.00 | 99.05–100.00 | 7.92 | 1.61 | – | – | Spalthieb, Laufhieb | Schnappen (spät) × 20, Schnappen (gebunden) × 400 | 0 |
| fuchs×2.5/1.4 | axt | sehr gut | 400/400 | 100.00 | 99.05–100.00 | 8.28 | 1.16 | – | – | Spalthieb, Laufhieb | Schnappen (gebunden) × 400 | 0 |
| fuchs×2.5/1.4 | speer | mittelmäßig | 400/400 | 100.00 | 99.05–100.00 | 7.42 | 2.60 | – | – | Anlauf | Schnappen (spät) × 844, Schnappen (gebunden) × 93 | 0 |
| fuchs×2.5/1.4 | speer | gut | 400/400 | 100.00 | 99.05–100.00 | 7.34 | 1.24 | – | – | Anlauf | Schnappen (spät) × 12, Schnappen (gebunden) × 338 | 0 |
| fuchs×2.5/1.4 | speer | sehr gut | 400/400 | 100.00 | 99.05–100.00 | 8.97 | 1.14 | – | – | Anlauf | Schnappen (gebunden) × 389 | 0 |
| brutmutter | klinge | mittelmäßig | 0/400 | 0.00 | 0.00–0.95 | 26.54 | 5.27 | giftbiss × 289 | – | Laufstich | brutwaerme (gebunden) × 814, giftbiss (gebunden) × 984, gelegeteppich (gebunden) × 104, moorflut (gebunden) × 1 | 0 |
| brutmutter | klinge | gut | 393/400 | 98.25 | 96.43–99.15 | 71.72 | 1.89 | moorflut × 3 | – | Laufstich | brutwaerme (gebunden) × 40, gelegeteppich (gebunden) × 12, moorflut (gebunden) × 10, giftbiss (gebunden) × 1 | 0 |
| brutmutter | klinge | sehr gut | 400/400 | 100.00 | 99.05–100.00 | 77.62 | 0.54 | – | – | Laufstich | – | 0 |
| brutmutter | axt | mittelmäßig | 44/400 | 11.00 | 8.30–14.45 | 42.61 | 5.00 | giftbiss × 157 | – | Laufhieb | giftbiss (gebunden) × 634, moorflut (gebunden) × 83, brutwaerme (gebunden) × 456, gelegeteppich (gebunden) × 187, giftbiss (spät) × 1 | 0 |
| brutmutter | axt | gut | 388/400 | 97.00 | 94.83–98.28 | 67.21 | 2.03 | moorflut × 6 | – | Laufhieb | brutwaerme (gebunden) × 64, giftbiss (gebunden) × 134, gelegeteppich (gebunden) × 22, moorflut (gebunden) × 11 | 0 |
| brutmutter | axt | sehr gut | 399/400 | 99.75 | 98.60–99.96 | 73.98 | 0.73 | moorflut × 1 | – | Laufhieb | gelegeteppich (gebunden) × 5, giftbiss (gebunden) × 77, brutwaerme (gebunden) × 4 | 0 |
| brutmutter | speer | mittelmäßig | 0/400 | 0.00 | 0.00–0.95 | 28.95 | 5.21 | giftbiss × 181 | moorflut | Anlauf | giftbiss (gebunden) × 996, brutwaerme (gebunden) × 679, gelegeteppich (gebunden) × 98 | 0 |
| brutmutter | speer | gut | 368/400 | 92.00 | 88.92–94.28 | 82.94 | 2.43 | giftbiss × 13 | – | Anlauf | giftbiss (gebunden) × 67, gelegeteppich (gebunden) × 33, brutwaerme (gebunden) × 25, moorflut (gebunden) × 15 | 0 |
| brutmutter | speer | sehr gut | 400/400 | 100.00 | 99.05–100.00 | 91.44 | 0.64 | – | – | Anlauf | brutwaerme (gebunden) × 1 | 0 |
| flussvater | klinge | mittelmäßig | 0/400 | 0.00 | 0.00–0.95 | 32.49 | 4.84 | schlickgriff × 187 | – | Laufstich | wehrschlag (gebunden) × 876, schlickgriff (gebunden) × 675, klaerstrom (gebunden) × 39, stauwelle (gebunden) × 48 | 0 |
| flussvater | klinge | gut | 382/400 | 95.50 | 93.00–97.13 | 70.94 | 1.68 | wehrschlag × 7 | – | Laufstich | wehrschlag (gebunden) × 22, schlickgriff (gebunden) × 16, stauwelle (gebunden) × 9, klaerstrom (gebunden) × 1 | 0 |
| flussvater | klinge | sehr gut | 400/400 | 100.00 | 99.05–100.00 | 75.20 | 0.48 | – | – | Laufstich | stauwelle (gebunden) × 2 | 0 |
| flussvater | axt | mittelmäßig | 17/400 | 4.25 | 2.67–6.70 | 38.76 | 4.63 | schlickgriff × 163 | – | Laufhieb | stauwelle (gebunden) × 136, schlickgriff (gebunden) × 558, klaerstrom (gebunden) × 38, wehrschlag (gebunden) × 656 | 0 |
| flussvater | axt | gut | 361/400 | 90.25 | 86.95–92.79 | 70.07 | 2.03 | stauwelle × 14 | – | Laufhieb | wehrschlag (gebunden) × 75, schlickgriff (gebunden) × 104, stauwelle (gebunden) × 48, klaerstrom (gebunden) × 15 | 0 |
| flussvater | axt | sehr gut | 399/400 | 99.75 | 98.60–99.96 | 74.89 | 0.54 | schlickgriff × 1 | – | Laufhieb | schlickgriff (gebunden) × 17, klaerstrom (gebunden) × 6, stauwelle (gebunden) × 7, wehrschlag (gebunden) × 5 | 0 |
| flussvater | speer | mittelmäßig | 0/400 | 0.00 | 0.00–0.95 | 27.20 | 4.66 | wehrschlag × 323 | klaerstrom | Anlauf | wehrschlag (gebunden) × 1442, stauwelle (gebunden) × 162, schlickgriff (gebunden) × 45 | 0 |
| flussvater | speer | gut | 228/400 | 57.00 | 52.10–61.76 | 124.11 | 3.15 | stauwelle × 55 | – | Anlauf | klaerstrom (gebunden) × 21, schlickgriff (gebunden) × 34, wehrschlag (gebunden) × 28, stauwelle (gebunden) × 31 | 0 |
| flussvater | speer | sehr gut | 394/400 | 98.50 | 96.77–99.31 | 141.25 | 0.96 | klaerstrom × 3 | – | Anlauf | stauwelle (gebunden) × 1, klaerstrom (gebunden) × 1 | 0 |
| flussvater-gross | klinge | mittelmäßig | 25/400 | 6.25 | 4.27–9.06 | 38.10 | 3.88 | schlickgriff × 172 | – | Laufstich | stauwelle (gebunden) × 64, wehrschlag (gebunden) × 757, schlickgriff (gebunden) × 130, klaerstrom (gebunden) × 2 | 0 |
| flussvater-gross | klinge | gut | 368/400 | 92.00 | 88.92–94.28 | 68.36 | 1.59 | schlickgriff × 14 | – | Laufstich | wehrschlag (gebunden) × 37, schlickgriff (gebunden) × 8, stauwelle (gebunden) × 7 | 0 |
| flussvater-gross | klinge | sehr gut | 398/400 | 99.50 | 98.20–99.86 | 74.00 | 0.47 | klaerstrom × 2 | – | Laufstich | – | 0 |
| flussvater-gross | axt | mittelmäßig | 5/400 | 1.25 | 0.54–2.89 | 33.87 | 3.98 | wehrschlag × 245 | – | Laufhieb | wehrschlag (gebunden) × 634, schlickgriff (gebunden) × 639, stauwelle (gebunden) × 30 | 0 |
| flussvater-gross | axt | gut | 359/400 | 89.75 | 86.39–92.35 | 60.32 | 1.67 | wehrschlag × 14 | – | Laufhieb | wehrschlag (gebunden) × 88, schlickgriff (gebunden) × 104, stauwelle (gebunden) × 38, klaerstrom (gebunden) × 2 | 0 |
| flussvater-gross | axt | sehr gut | 398/400 | 99.50 | 98.20–99.86 | 63.04 | 0.40 | schlickgriff × 2 | – | Laufhieb | wehrschlag (gebunden) × 8, stauwelle (gebunden) × 3, schlickgriff (gebunden) × 13 | 0 |
| flussvater-gross | speer | mittelmäßig | 0/400 | 0.00 | 0.00–0.95 | 27.77 | 3.98 | schlickgriff × 263 | – | Anlauf | wehrschlag (gebunden) × 865, schlickgriff (gebunden) × 373, stauwelle (gebunden) × 49 | 0 |
| flussvater-gross | speer | gut | 328/400 | 82.00 | 77.94–85.46 | 77.33 | 1.94 | schlickgriff × 35 | – | Anlauf | wehrschlag (gebunden) × 44, schlickgriff (gebunden) × 41, stauwelle (gebunden) × 21 | 0 |
| flussvater-gross | speer | sehr gut | 396/400 | 99.00 | 97.46–99.61 | 84.66 | 0.54 | stauwelle × 3 | – | Anlauf | wehrschlag (gebunden) × 5 | 0 |
| werksleib | klinge | mittelmäßig | 0/400 | 0.00 | 0.00–0.95 | 28.32 | 5.51 | glutatem × 149 | – | Laufstich | kesselschlag (gebunden) × 666, kesselschlag+1 (gebunden) × 554, schwelbrand (gebunden) × 305, glutatem (gebunden) × 423, kesselschlag+1 (spät) × 3 | 0 |
| werksleib | klinge | gut | 251/400 | 62.75 | 57.91–67.35 | 76.45 | 3.92 | kesselschlag+1 × 67 | – | Laufstich | kesselschlag+1 (gebunden) × 748, schwelbrand (gebunden) × 17, deponiegas (gebunden) × 6, kesselschlag (gebunden) × 17, glutatem (gebunden) × 15 | 0 |
| werksleib | klinge | sehr gut | 400/400 | 100.00 | 99.05–100.00 | 99.05 | 0.83 | – | – | Laufstich | – | 0 |
| werksleib | axt | mittelmäßig | 3/400 | 0.75 | 0.26–2.18 | 35.87 | 5.73 | glutatem × 138 | – | Laufhieb | schwelbrand (gebunden) × 554, kesselschlag (gebunden) × 592, glutatem (gebunden) × 409, kesselschlag+1 (gebunden) × 267, kesselschlag+1 (spät) × 18, deponiegas (gebunden) × 1 | 0 |
| werksleib | axt | gut | 247/400 | 61.75 | 56.90–66.38 | 72.02 | 3.86 | kesselschlag+1 × 61 | – | Laufhieb | kesselschlag+1 (gebunden) × 522, deponiegas (gebunden) × 32, glutatem (gebunden) × 173, kesselschlag (gebunden) × 52, schwelbrand (gebunden) × 46 | 0 |
| werksleib | axt | sehr gut | 400/400 | 100.00 | 99.05–100.00 | 91.21 | 0.87 | – | – | Laufhieb | glutatem (gebunden) × 29, kesselschlag+1 (gebunden) × 5, deponiegas (gebunden) × 3, kesselschlag (gebunden) × 1, schwelbrand (gebunden) × 3 | 0 |
| werksleib | speer | mittelmäßig | 0/400 | 0.00 | 0.00–0.95 | 25.63 | 5.58 | kesselschlag+1 × 143 | deponiegas | Anlauf | schwelbrand (gebunden) × 389, kesselschlag (gebunden) × 667, kesselschlag+1 (gebunden) × 558, glutatem (gebunden) × 395, kesselschlag+1 (spät) × 1 | 0 |
| werksleib | speer | gut | 99/400 | 24.75 | 20.77–29.21 | 80.77 | 4.71 | kesselschlag+1 × 175 | – | Anlauf | kesselschlag+1 (gebunden) × 931, glutatem (gebunden) × 47, schwelbrand (gebunden) × 18, kesselschlag (gebunden) × 4, deponiegas (gebunden) × 9 | 0 |
| werksleib | speer | sehr gut | 399/400 | 99.75 | 98.60–99.96 | 115.78 | 1.01 | glutatem × 1 | – | Anlauf | schwelbrand (gebunden) × 1 | 0 |

## Zu kurze Ansage für Rollschutz beim ersten Kontakt (frei, ohne Streuung)

| Gegner | mittelmäßig | gut | sehr gut | Mindestreaktion |
| --- | --- | --- | --- | --- |
| axtmann | – | – | – | – |
| fuchs | Schnappen | – | – | – |
| gams | – | – | – | – |
| grathorn | – | – | – | – |
| keiler | – | – | – | – |
| myzelmolch | – | – | – | – |
| speermann | Nachstoss | Nachstoss | – | – |
| uebungsgegner | – | – | – | – |
| wachwolf | Nachbiss | – | – | – |
| wegelagerer | Nachhieb | Nachhieb | – | – |
| wolf | Nachbiss | – | – | – |
| keiler×2/1.3 | – | – | – | – |
| grathorn×2/1.3 | – | – | – | – |
| fuchs×2.5/1.4 | Schnappen | – | – | – |
| brutmutter | – | – | – | – |
| flussvater | – | – | – | – |
| flussvater-gross | – | – | – | – |
| werksleib | – | – | – | – |

## Gegnersinn

D1556–D1560 · 27.12.2026 · [Regeln](../src/kampf/gegnersinn.ts) · [Setzungen](../content/gegnersinn.json) · [Regeltests](../tests/gegnersinn.test.ts)

### Letzte Einstellung D1560

**Öffnung.** Kartuschenwechsel, Trinken, Zucken, Betäubung und die schon gesetzte Flanke ab 65° bis zum Rücken beenden das Lauern und den freiwilligen Rückzug sofort. Das gilt auch bei frischer Wunde. Der Gegner darf erst ausholen, wenn er Angriffsrecht, freie Phase, Reichweite, Richtung und genügend Bremsweg hat. Er liest weder Tastendrücke noch eine alte Wechselaktion. Ein Mensch muss einen Hieb nach eigener Betäubung wieder 0,21 s lang sehen, bevor er die Deckung anpasst.

**Nachsetzen.** Bleibt der Gegner am Zug, teilen sich Deckung, Scheu und Absetzen ab der Freigabe höchstens 20 % der Schlusserholung. Weitere Wunden starten diese Frist nicht neu. Beim Wolf zählt auch nach einem Fehlbiss die Erholung am Ende der Bissfolge. Die Frist begrenzt das freiwillige Warten. Die gemessene Gesamtpause enthält zusätzlich etwa Betäubung, Trefferstopp und den Weg zurück in Reichweite. Gegen eine fliehende Spielerin oder hinter einer Wand lässt sich kein fester Zeitpunkt für den nächsten Angriff garantieren.

**Setzungen für die Bewegung.** Der Wolf schließt beim ersten Biss ohne Öffnung bis auf 0,60 m vor der Schnauze auf. Das entspricht zwei [Vorschritten](../content/gegner/wolf.json) und lässt nach Rückstoß weniger Abstand. Fuchs und Myzelmolch setzen nach einem Einzelbiss bei einer Wunde keinen zusätzlichen Rückschritt auf den Rückstoß. Der Keiler richtet den Rumpf schon eine [Reaktionszeit](../content/gegnersinn.json) früher in der Erholung aus. Für den normalen und den verhärteten Keiler gilt dieselbe Regel. Kraft, Drehmoment, Reibung, Tempo, Leben, Schaden und Schlagphasen bleiben gleich. Die sofortige Entscheidung an einer Öffnung ist eine Spielvereinfachung für den gewünschten Angriffsdruck. Die Bewegung unterliegt weiter den unten beschriebenen Grenzen.

**Spielprobe.** `/?kampfprobe=1&kampf=wolf&gegnersinn=1` oder `/?kampfprobe=1&kampf=wegelagerer&gegnersinn=1`. Mit L die Aufschaltung lösen, mit WASD abdrehen oder nach einem Treffer mit H trinken. Mit zusätzlichem `&geraete=1` die Räucherkanne mit R leeren und erneut R zum Nachladen drücken. Zum Vergleich nur `gegnersinn` entfernen.

#### Vergleich mit 400 Saaten je Waffe

**Alle 18 Gegner halten beide Vorgaben ein.** Beim verhärteten Keiler gewinnt die Spielerin 898 von 1.200 Duellen. Die zulässige Spanne liegt bei 869 bis 989 Siegen. Kein Duell erreicht die Zeitgrenze.

Jede Zelle zeigt **aus / an vorher / an nachher**. Das gute Profil spielt ab Saat 1515000 mit Klinge, Axt und Speer. Die Siege sind Anteile in Prozent, die Pause ist das Maximum in Sekunden. Dauer und erlittene Treffer sind Mittelwerte je Duell. Die Werte ohne Schalter stimmen in allen ausgegebenen Spalten überein.

| Gegner | Siege (%) | Längste Pause (s) | Dauer (s) | Treffer erlitten |
|---|---:|---:|---:|---:|
| axtmann | 99,92 / 95,75 / 98,42 | 1,225 / 1,367 / 1,367 | 9,57 / 10,82 / 10,56 | 0,26 / 0,48 / 0,39 |
| fuchs | 100,00 / 100,00 / 100,00 | 1,250 / 2,567 / 1,100 | 2,60 / 4,48 / 4,41 | 0,15 / 0,15 / 0,14 |
| gams | 100,00 / 100,00 / 100,00 | 2,292 / 2,592 / 1,883 | 3,60 / 4,34 / 4,32 | 0,15 / 0,15 / 0,15 |
| grathorn | 100,00 / 100,00 / 100,00 | 2,575 / 2,442 / 1,975 | 5,39 / 5,79 / 5,79 | 0,60 / 0,58 / 0,58 |
| keiler | 99,92 / 99,92 / 100,00 | 2,733 / 3,208 / 3,192 | 17,30 / 14,94 / 16,64 | 0,70 / 0,55 / 0,63 |
| myzelmolch | 100,00 / 100,00 / 100,00 | 2,983 / 3,608 / 3,242 | 4,40 / 4,91 / 4,90 | 0,21 / 0,21 / 0,21 |
| speermann | 100,00 / 99,92 / 99,92 | 1,258 / 1,133 / 1,133 | 8,00 / 8,93 / 8,92 | 0,21 / 0,24 / 0,24 |
| uebungsgegner | 100,00 / 100,00 / 100,00 | 2,958 / 2,958 / 2,958 | 5,66 / 5,66 / 5,66 | 0,29 / 0,29 / 0,29 |
| wachwolf | 100,00 / 100,00 / 100,00 | 1,400 / 1,400 / 1,400 | 4,77 / 4,77 / 4,77 | 0,17 / 0,17 / 0,17 |
| wegelagerer | 99,83 / 98,75 / 99,00 | 1,533 / 1,958 / 1,508 | 9,00 / 10,27 / 10,22 | 0,33 / 0,43 / 0,42 |
| wolf | 100,00 / 100,00 / 100,00 | 1,008 / 2,117 / 1,017 | 3,65 / 4,52 / 5,14 | 0,25 / 0,25 / 0,25 |
| keiler×2/1.3 | 77,42 / 85,50 / 74,83 | 2,458 / 2,575 / 2,317 | 38,24 / 34,51 / 39,97 | 1,66 / 1,38 / 1,74 |
| grathorn×2/1.3 | 98,08 / 97,75 / 97,75 | 2,800 / 3,117 / 3,008 | 12,18 / 13,00 / 13,06 | 1,29 / 1,31 / 1,32 |
| fuchs×2.5/1.4 | 100,00 / 100,00 / 100,00 | 2,133 / 3,700 / 2,167 | 7,22 / 9,14 / 9,07 | 1,41 / 1,19 / 1,19 |
| brutmutter | 95,75 / 95,75 / 95,75 | 8,000 / 8,000 / 8,000 | 73,95 / 73,95 / 73,95 | 2,12 / 2,12 / 2,12 |
| flussvater | 80,92 / 80,92 / 80,92 | 23,225 / 23,225 / 23,225 | 88,37 / 88,37 / 88,37 | 2,28 / 2,28 / 2,28 |
| flussvater-gross | 87,92 / 87,92 / 87,92 | 10,233 / 10,233 / 10,233 | 68,67 / 68,67 / 68,67 | 1,73 / 1,73 / 1,73 |
| werksleib | 49,75 / 49,75 / 49,75 | 8,783 / 8,783 / 8,783 | 76,41 / 76,41 / 76,41 | 4,16 / 4,16 / 4,16 |

Quellen vom 27.12.2026 sind die Leitungsprobe `.cache/gegnersinn.txt` und der [Paarvergleich](../tools/kampfprobe.ts) in `.cache/gegnersinn-letzte-einstellung.txt`. Nach der Rundungskorrektur an der Wartefrist wurden Axtmann, Keiler in beiden Stärken und Speermann erneut mit 400 Saaten je Waffe geprüft. Für diese vier Zeilen gilt `.cache/gegnersinn-frist.txt`. Bei ihnen lag die Summe der Schritte zu 1/120 s um weniger als eine Maschinengenauigkeit unter der Frist.

### Erste Nachbesserung D1556–D1560

**Warum der Keiler Zeit verlor.** Nach jedem Ansatz begann das Lauern von vorn. Eine Wunde konnte die Uhr während der Betäubung anhalten und erst danach den Rückzug auslösen. Beim schwer verletzten Keiler konnten so 0,40 s Scheu und 0,38 s Lauern aufeinanderfolgen. Hinzu kamen das Abbremsen des Rückzugs und die Drehung, die erst nach der Erholung begann. Selbst beim Vorstoß zielte der Gang bei kleinem Abstand wieder rückwärts. Die [alte Probe](#stand-vor-der-nachbesserung) belegt den Quotenunterschied, der Anteil der einzelnen Ursachen ist unbekannt.

**Nachsetzen.** Solange Ziel und Angriffsrecht erhalten bleiben, reicht das Lauern beim ersten Anlauf. Eine Wunde in der letzten Erholung kostet höchstens deren Rest. Während des eigenen Schlags und der Betäubung wird keine weitere Scheu aufgespart. Im freien Stand galt zunächst die volle Wundreaktion. Nach einem Fehlbiss begrenzt der Vorschritt den geplanten Rückweg. Für Antritt und Bremsung aus dem Stand mit gleichem Kraftbetrag gilt auf gerader Strecke `s = a·t²/4`. Die artspezifische Absetzzeit ist eine Obergrenze.

**Kraft und Zeit.** Der [Keiler](../content/gegner/keiler.json) hat mit 110 kg und 470 N auf dem Modellboden höchstens 4,27 m/s². Der Hebel von 0,55 m ergibt maximal 258,5 N·m. Mit dem unten beschriebenen Quader ergibt das 7,56 rad/s². Beim Anlaufen fehlt gegenüber sofortigem Tempo v die Strecke `v²/(2a)`. Deshalb darf der Gegner schon in den letzten `v/(2a)` Sekunden der Erholung antreten. Für die Drehung kommt zum Antritt noch der Zeitverlust durch Bremsen auf die zulässige Nachdrehrate hinzu. Der Angriff selbst wartet weiter auf die Freigabe. Gang und Drehung teilen sich die verfügbare Kraft. Das Vorbereiten während der Erholung ist eine Verhaltenssetzung für das Spiel. Die bestehenden Vereinfachungen für Vorschritt, Rückstoß und Körpertrennung bleiben bestehen.

**Vergleich für die Leitung.** `node --import tsx tools/kampfprobe.ts gegnersinn 400` erzeugt die Tabelle je Gegner für den überarbeiteten Stand. Für eine Teilprobe nur am verhärteten Keiler dient `node --import tsx tools/kampfprobe.ts gegnersinn 10 'keiler×2/1.3'`. Die beiden Stellungen nutzen je Waffe dieselben mindestens zehn Saaten und das Profil „gut“. Pro Gegner wird über alle drei Waffen die Differenz der Siegquoten sowie die jeweils längste abgeschlossene Pause verglichen. Die Pause reicht vom Ende der aktiven Phase bis zum nächsten Vorlauf, einschließlich Ketten, Parade, Betäubung und Trefferstopp. Ohne Folgeangriff bleibt der Wert offen. Vorgaben aus dem Auftrag vom 27.12.2026 sind höchstens ±5 Prozentpunkte und höchstens 120 % der Pause ohne Schalter. Der Vergleich rechnet vor dem Runden in Siegen und Schritten zu 1/120 s. Ergebnisse stehen im [Vergleich](#vergleich-mit-400-saaten-je-waffe).

Im Spiel steht der verhärtete Keiler mit `/?verhaertete=1&gegnersinn=1` an der Jagdhütte im Œntal. Für den normalen Keiler am Übungsplatz dient `/?kampfprobe=1&kampf=keiler&gegnersinn=1`. Nur `gegnersinn` zum Vergleich entfernen. Mit L aufschalten, mit WASD und K seitlich rollen und mit J oder I in der Erholung treffen.

**Siegzahlen je Gegner für die Übergabe.** Aus den [historischen Quoten](#stand-vor-der-nachbesserung) lassen sich die Siege bei 400 Saaten je Waffe eindeutig zurückrechnen. Die zulässige Spanne gilt bei identischem Referenzergebnis und 1.200 Duellen je Stellung. Fünf Prozentpunkte entsprechen dann 60 Siegen. Für andere Stichproben zählt der jeweilige Vergleichslauf ohne Schalter. Die Spalte „Ursprung“ bezeichnet den Stand vor der ersten Nachbesserung. „Jetzt“ bezeichnet die letzte Einstellung.

| Gegner | Aus | Ursprung | Zulässige Siege | Jetzt |
|---|---:|---:|---:|---:|
| Axtmann | 1199 | 1174 | 1139–1200 | 1181 |
| Fuchs | 1200 | 1200 | 1140–1200 | 1200 |
| Gams | 1200 | 1200 | 1140–1200 | 1200 |
| Grathorn | 1200 | 1200 | 1140–1200 | 1200 |
| Keiler | 1199 | 1198 | 1139–1200 | 1200 |
| Myzelmolch | 1200 | 1200 | 1140–1200 | 1200 |
| Speermann | 1200 | 1199 | 1140–1200 | 1199 |
| Übungsgegner | 1200 | 1200 | 1140–1200 | 1200 |
| Wachwolf | 1200 | 1200 | 1140–1200 | 1200 |
| Wegelagerer | 1198 | 1184 | 1138–1200 | 1188 |
| Wolf (aus Gesamtsiegen berechnet) | 1200 | 1200 | 1140–1200 | 1200 |
| Keiler ×2/1,3 | 929 | 1118 | 869–989 | 898 |
| Grathorn ×2/1,3 | 1177 | 1196 | 1117–1200 | 1173 |
| Fuchs ×2,5/1,4 | 1200 | 1200 | 1140–1200 | 1200 |
| Brutmutter | 1149 | 1149 | 1089–1200 | 1149 |
| Flussvater, Bach | 971 | 971 | 911–1031 | 971 |
| Flussvater, groß | 1055 | 1055 | 995–1115 | 1055 |
| Werksleib | 597 | 597 | 537–657 | 597 |

### Stand vor der Nachbesserung

**Der gute Bot gewinnt 13.155 von 13.200 regulären Duellen (99,66 %), zuvor 13.196 (99,97 %).** Der Richtwert von 85–95 % ist verfehlt. Am stärksten sinkt die Quote beim Axtmann. Beim verhärteten Keiler steigt sie um 15,75 Prozentpunkte. Alle regulären und verhärteten Arten bleiben über 75 %. Der Werksleib liegt als unveränderter Regent weiterhin bei 49,75 %.

`npm run kampfprobe -- gegnersinn` rechnet das Profil „gut“ zweimal mit denselben 400 Startwerten ab 1515000 für Klinge, Axt und Speer. Je Zeile und Schalterstellung sind es 1.200 Duelle, insgesamt 43.200. Dauer und erlittene Treffer sind Mittelwerte über Siege und Niederlagen einschließlich des Rückzugs nach einer Aufgabe. Kein Duell lief in die Zeitgrenze. Optionale Teilprobe mit `npm run kampfprobe -- gegnersinn 20 wolf keiler`.

| Gegner | Sieg % aus | an | Dauer s aus | an | Treffer erlitten aus | an |
|---|---:|---:|---:|---:|---:|---:|
| Axtmann | 99,92 | 97,83 | 9,57 | 12,58 | 0,26 | 0,61 |
| Fuchs | 100,00 | 100,00 | 2,60 | 4,56 | 0,15 | 0,15 |
| Gams | 100,00 | 100,00 | 3,60 | 4,49 | 0,15 | 0,15 |
| Grathorn | 100,00 | 100,00 | 5,39 | 6,36 | 0,60 | 0,28 |
| Keiler | 99,92 | 99,83 | 17,30 | 15,39 | 0,70 | 0,51 |
| Myzelmolch | 100,00 | 100,00 | 4,40 | 5,71 | 0,21 | 0,21 |
| Speermann | 100,00 | 99,92 | 8,00 | 8,97 | 0,21 | 0,22 |
| Übungsgegner | 100,00 | 100,00 | 5,66 | 5,66 | 0,29 | 0,29 |
| Wachwolf | 100,00 | 100,00 | 4,77 | 4,77 | 0,17 | 0,17 |
| Wegelagerer | 99,83 | 98,67 | 9,00 | 10,93 | 0,33 | 0,62 |
| Wolf (aus Gesamtsiegen berechnet) | 100,00 | 100,00 | – | – | – | – |
| Keiler ×2/1,3 | 77,42 | 93,17 | 38,24 | 32,31 | 1,66 | 1,06 |
| Grathorn ×2/1,3 | 98,08 | 99,67 | 12,18 | 14,49 | 1,29 | 0,75 |
| Fuchs ×2,5/1,4 | 100,00 | 100,00 | 7,22 | 11,83 | 1,41 | 0,46 |
| Brutmutter | 95,75 | 95,75 | 73,95 | 73,95 | 2,12 | 2,12 |
| Flussvater, Bach | 80,92 | 80,92 | 88,37 | 88,37 | 2,28 | 2,28 |
| Flussvater, groß | 87,92 | 87,92 | 68,67 | 68,67 | 1,73 | 1,73 |
| Werksleib | 49,75 | 49,75 | 76,41 | 76,41 | 4,16 | 4,16 |

Die im alten Bericht fehlende Wolfszeile ergibt sich aus den Summen der elf regulären Gegner. Die zehn anderen Zeilen erklären alle 4 bzw. 45 Niederlagen bei je 1.200 Duellen pro Gegner. Für den Wolf sind hier nur die Siegquoten ergänzt.

Der [Bot](../tools/kampfprobe.ts) dreht im Duell bis zu 7 rad/s mit, wählt bei gelesener Ansage die passende Paradelinie und greift reguläre Gegner fast nur in Erholung oder Betäubung an. Deshalb findet er selten eine offene Flanke gegen sich und bietet wenig Gelegenheit zum Gegenhieb. Auch er kann die längeren Pausen zur Ausdauererholung nutzen. Der Vergleich isoliert die Wirkung einzelner Manöver nicht. Die Zange wird separat mit zwei und drei Wölfen im Regeltest geprüft.

### Verhalten und Grenzen

- **Biologische Setzungen für die Spielwelt.** Der Wolf sucht die Flanke. Wartende Wölfe verteilen sich um die Spielerin, zu zweit gegenüber, zu dritt in Drittelkreisen. Sie wahren Abstand und teilen sich das bisherige Angriffsrecht samt Atempause. Der Fuchs schlägt den weiteren Bogen und setzt sich länger ab. Der Keiler richtet den Rammstoß nach kurzem seitlichem Anlauf aus. Die Gams ist beweglicher als das Grathorn, der große Myzelmolch sichert nur wenig seitlich. Die Jagd auf einen Menschen, die genauen Winkel, Zeiten und die koordinierte Reihenfolge sind Setzungen für befallene Tiere.
- **Lesbarkeit.** Eine Flanke ab 65° verkürzt das Lauern. Ein Biss ins Leere oder in den Rollschutz lässt Wolf, Fuchs und Molch zurücksetzen. Der Wolf verzichtet dann auf den noch ausstehenden Nachbiss. Nach Kontakt bleibt die Kette erhalten. Vor dem ersten Angriff gilt bei höchstens 60 % Restleben die volle Scheu, sofern sich keine Öffnung bietet. Beim Nachsetzen gilt die gemeinsame Frist. Der Wachwolf behält seinen Posten und festen Takt, die Übungskapsel ihre Lehrregel.
- **Menschen.** Erst nach 0,21 s sichtbarem Ausholen können sie die bestehende frontale Deckung zur Schlaglinie bewegen, wenn sie bereit sind oder sich vom letzten Hieb erholen. In der Erholung der Spielerin nutzen sie bis zu 0,48 s zum Ansetzen. Schläge, Ansagedauern, Leben, Haltung, Schaden, Lauftempo und Botprofile bleiben unverändert. Die Regel kennt weder Eingabepuffer noch vorgewählte Linie.
- **Bewegung.** Massen aus [Fußspuren](../content/fussspuren.json), Menschen mit Ausrüstung wie die Spielfigur 90 kg. Auf festem ebenem Grund gilt mit [g = 9,81 m/s²](../content/physik.json) die Grenze `|F| + |M|/r ≤ min(KraftN, μmg)`. Drehung und Gang teilen sich den Bodenschub. Für das Gierträgheitsmoment dient der umschließende Quader mit `I = m(L² + B²)/12`, als Hebelarm r der größere Wert aus Kapselradius und halber Länge der Mittellinie. Beim Wolf ergeben 285 N und 42 kg höchstens 6,79 m/s², beim Fuchs begrenzt die gesetzte Haftreibung μ = 0,72 den Antritt auf 7,06 m/s². Der Test vergleicht auch den Bremsweg mit `v²/(2a)`.
- **Vereinfachungen.** Der Kampfkern liefert ebene Positionen und eine Hinderniskorrektur. Das Modell für den freien Gang löst weder einzelne Pfotenkontakte noch Hangkräfte oder wechselnden Untergrund auf. Für Vorschritt, Rückstoß, Körpertrennung und Abgang gelten weiterhin die vorgegebenen Wege und Zeiten, damit Trefferfenster und Ausgänge vergleichbar bleiben. Als Rückwärtsschritt dient der vorhandene Gehclip rückwärts. Bewegung und Übergänge im Spiel sind hier ungeprüft.

Im Spiel mit `?kampf=rudel&gegnersinn=1` oder einzeln mit `?kampf=wegelagerer&kampfprobe=1&gegnersinn=1` prüfen. Zum Vergleich nur `gegnersinn` entfernen. L schaltet auf, WASD bewegt, J und I schlagen, U deckt, K rollt.
