---
last-reviewed: 2026-12-27
shelf-life-days: 90
---
# Physik im Œntal und im Fahlmoos

**D1528–D1534 · 26.12.2026.** `?physik=1` schaltet Bewegung, Wasser, Wind und Schall ein. `?sonnenstand=1` aktiviert unabhängig davon Kalenderlicht. `?lichtabfall=1` wählt das Abstandsgesetz für Lager und Stube. Alle drei sind in der Vorgabe aus. Ohne Schalter gelten die bisherigen Spielregeln und Darstellungen. Die gemeinsamen Konstanten ersetzen identische Zahlen auch im Bestand. Kampfwerte, Antritt, Bremsung, Wende und Körperneigung beim Laufen sind unverändert. Die Laufsteuerung gehört zum parallelen Kimodo-Auftrag.

Der Bericht ordnet die wirksamen Regeln nach Vorgang. Gemeinsam genutzte Regeln stehen einmal für ihre Aufrufer. Bestand bedeutet der Quellstand dieser Arbeitskopie ohne Schalter. Referenzen stammen aus dem [örtlichen Quellenverzeichnis Q1–Q19](design/BRACHLAND_Physik-Pruefung_v1.md), aus den genannten Gleichungen oder sind ausdrücklich angesetzte Modellwerte. Die Bildpaare der Leitung in `.cache/bilder/physik/` zeigen den Ausgangsstand. Keine Netzrecherche, Ortsmessung, neue Aufnahme oder Zeitmessung. Spielschaden und Luftvorrat sind Spielgrößen.

## D1528 · Maß und Naturgrößen

`content/physik.json` → `Physik` in `src/data/schema.ts` → `src/engine/physik.ts`. Die Datenprüfung läuft in `tools/validate.ts`. Eine Welteinheit entspricht einem Meter, y zeigt nach oben, x nach Osten und z nach Süden. Die Bewegung läuft in Sekunden, die Himmelsuhr in Spieltagen. Ausrüstung und Wetter können die folgenden Referenzwerte in Wirklichkeit verändern.

| Größe | Ansatz und bisherige Abweichung |
|---|---|
| Schwere | Normfallbeschleunigung 9,80665 m/s² (3. CGPM, 1901), auf 9,81 m/s² gerundet. Das entspricht dem Bestand in `spieler/tempo.ts`, `figur/werte.ts`, `world/hausabfluss.ts`, `welswasser.ts`, `spuerfuchs-bewegung.ts` und `befallschwund.ts`. Die Spritzer verwendeten 9,8 und die Funken 6,5 m/s². Höhen- und Breitenkorrektur vernachlässigt. |
| Dichten | 1,225 kg/m³ aus 101325 Pa / (287,05 J/(kg K) × 288,15 K) für trockene Normluft am Meer. Süßwasser näherungsweise 1000 kg/m³, also 1 kg/l. Keine vollständige Höhen-, Temperatur- oder Feuchtesimulation. Bisher implizite Annahmen bei Fall, Eimer und Tauchen. |
| Wind | Ein räumliches Feld für CPU und Grafik mit gemeinsamem Zeittakt. Anströmung relativ zum bewegten Schirm. Bewuchs, Stoff, Haar und Laterne haben verschiedene Flächen und Steifigkeiten. Gleicher Wind bedeutet deshalb unterschiedliche Auslenkungen. |
| Zeit | `src/bewohner/uhr.ts` setzt für den Tag 1440 statt 86400 s, also 60-fachen Kalenderlauf. Die Wege, Fallzeiten und Tonlaufzeiten laufen in Echtzeit. Der Faktor 3 aus D411 gilt nur für ausgewählte Spielwerte. `RegionsSzene.tsx` begrenzt einen Bewegungsschritt auf 0,1 s gegen Sprünge nach Tabwechsel. |

## D1529 · Spielfigur, Last, Reiten und Flug

Die Szene `src/scenes/RegionsSzene.tsx` verbindet die Regeln mit Trittfläche, Kollision, Eingabe und Wasserlot. Die neuen Bewegungsrechnungen liegen in `src/spieler/wegphysik.ts`. Die folgenden Pfade beginnen, soweit nicht anders angegeben, unter `src/`.

| Vorgang und Datei | Bestand ohne Schalter | Referenz, Urteil und Verhalten der Probe |
|---|---|---|
| Fallen, `spieler/tempo.ts`, `bewegung.ts`, `gleiten.ts` | g = 9,81 m/s², harte Grenze 53 m/s. Je Schritt erst v senken, dann mit Endtempo bewegen. Beim Gehen auch hohen Absätzen direkt folgen. | **Fehler.** Aus Ruhe ist der Weg bei t = 1 s und Δt = 1/60 s um 8,18 cm zu groß (g t Δt/2). Die Probe integriert quadratischen Widerstand, trennt Auf- und Abstieg und bestimmt den Bodenkontakt innerhalb des Schritts. Größerer Abfall als begehbare Neigung × Weg plus 0,22 m Stufe (Setzung) löst freien Fall aus. Der Boden am Schrittende gilt lokal als Ebene. |
| Fallhöhe und Leben, `spieler/bewegung.ts`, `kampf/lebensvorrat.ts`, `main.tsx` | Schaden 0 bis 4,5 m, linear bis 100 % bei 15 m, jeweils Energiehöhe v²/(2g). K in den letzten 0,3 s halbiert nichttödlichen Schaden. | **Bewusst D411/D413.** Schwellen entsprechen 9,40 und 17,16 m/s, pro kg 44,1 und 147,2 J. Die reale Belastung hängt u. a. vom Abfangweg ab, mittlere Stützkraft mg + mv²/(2s). Es gibt keine universelle Schadenskurve. Q5 ist kein Nachweis dieser Spielgrenzen. Seit D780 reduzieren auch kleinere Stürze den Lebensvorrat. Probe ändert die Ankunftsgeschwindigkeit, keine Schwelle. |
| Absprung, `spieler/tempo.ts`, `figur/sprung.ts`, `landung.ts` | 5,4 m/s, 12 Ausdauerpunkte. Ohne Widerstand h = v²/(2g) = 1,486 m, t = 2v/g = 1,101 s, bei 8,5 m/s bis 9,36 m weit. Freie Richtungsänderung in der Luft. | **Höhe bewusst.** 0,4–0,5 m Schwerpunktanstieg (D408 §3) erfordern 2,80–3,13 m/s. Hohe Stufen sollen erreichbar bleiben. **Fehler** war der beliebige Antrieb im Flug. In der Probe bleibt nach Absprung der horizontale Impuls bis Kontakt oder Gleiter erhalten. Senkrechter Widerstand reduziert die Höhe auf rund 1,48 m. Clips und Landefenster bleiben. |
| Anlaufen, Bremsen, Wende, `content/bewegung.json`, `spieler/tempo.ts`, `aufnahmen.ts`, `figur/fortbewegung.ts`, `laufzeit.ts` | Auftrag nennt rund 11 / 10,5 m/s². Hier tatsächlich Laufschritt **10 / 12**, Sprint **18 / 18 m/s²**, Körperdrehung bis 360°/s, Laufrichtung über Geschwindigkeitsvektor. Optional `lebendig=1` mit Neigung, Faktor 0,7 und Grenzen 14° vor / 8° zurück laut `content/figurlaufzeit.json`. | **Nur geprüft.** Lockerer Antritt 3–4 m/s² nach Flo, entsprechend 1,05–1,40 s bis 4,2 m/s, hier 0,42 s. Für 12 m/s² Bremsung ohne Rutschen wäre auf ebener Fläche μ ≥ 12/g = 1,22 nötig. Der Bremsweg v²/(2a) ist 0,735 m, bei den genannten 10,5 wären es 0,84 m. Bei 0,8 g als Vergleich 1,12 m. Gleichgewichtsneigung atan(a/g), in der Kurve atan(vω/g). 360°/s Körperdrehung ist keine entsprechende Kurve des Schwerpunkts. Bewusst direkte Eingabe, Bearbeitung im anderen Auftrag. |
| Tempo und Steigung, `spieler/klettern.ts`, `tempo.ts` | 4,2 / 8,5 m/s in der Horizontalen, Schleichen 1 m/s, bergauf bis 41°, unabhängig von Last und Steigung. | **Bewusst** ×3 gegen Gehen 1,4 m/s, Sprint dauerhaft möglich (D411, Q1/Q3). **Fehlende Arbeit ergänzt.** Bei 10 % Steigung und 90 kg wären allein zum Heben bei 4,2 m/s 371 W nötig. Bei gleichem Leistungsbudget gilt vₓ = v₀ M/(M+m) / (√(1+i²)+g max(0,i)/e), i = Δy/Δx, e = 3,6 J/(kg m) als effektive Wegarbeit gesetzt. Ergebnis 3,29 m/s ohne Zusatzlast. Bergab nur Wegprojektion, keine kostenlose Beschleunigung. Die Obergrenze greift nach der Steuerung, nicht beim Auslaufen. Keine Rechnung der Muskelermüdung. |
| Last, `main.tsx`, `content/gegenstaende/`, `spiel/eimer.ts`, `scenes/Eimertraeger.tsx` | Einzelgewichte in kg, z. B. Tauchzeug 5 kg, bisher kein Tempoeinfluss. `content/stueck/der-eimer.json` bis 10 l, ab 4,4 m/s Verschütten, bei 8,5 m/s langfristig 20 % Rest mit Rate 0,12/s. | 90 kg Referenz mit Grundausrüstung aus `bewegung.json` und `fussspuren.json`. Alle bekannten Beutelgewichte zählen nach Stückzahl, fehlende Massen mit 0 kg. Handlast 1,1 kg leer (Annahme) plus ρV. 10 kg zusätzlich ergeben in der Ebene 3,78 m/s. Q19 bestätigt die Richtung, keine exakte Kennlinie. Bewusst bleiben die Schwappregel und der senkrechte Eimer. Physikalisch neigt sich die Oberfläche um atan(a/g), nicht aufgrund konstanten Tempos. |
| Klettern, Waten, `spieler/ausdauer.ts`, `klettern.ts`, `tempo.ts` | Klettern 1 m/s hoch und 0,55 m/s vor, 13,75 m je 100 Punkte. Waten ab 0,30 m mit 1,9 m/s und 7 Punkten/s, kein Sprung. | **Bewusst.** Klettern 883 W Hubleistung für 90 kg, dreifacher Arbeitswert gegenüber geschätzten 0,3 m/s, Q8. Waten bei 1,9 m/s erzeugt etwa 1805 Pa Staudruck. Fläche und Untergrund fehlen, daher keine behauptete reale Gehgrenze. Steigung und Ausdauer regeln die Erreichbarkeit. |
| Schwimmen und Eintauchen, `spieler/tauchen.ts`, `bewegung.ts` | Ab 1,35 m Tiefe, Anker 1,15 m unter dem Spiegel. 1,6 m/s, erschöpft 0,72, mit Zeug 2,25. 9 Punkte/s, mit Anzug 0. Kälte nach 240 s, Ende 600 s, Ufer setzt zurück. | **Bewusst** zur Querung, Q6–Q10 und D411. Bekleidet ca. 0,35–0,8 m/s, Gerätetempo aus 0,75 × 3. 90 kg verdrängen 0,09 m³ Süßwasser, daraus folgt ohne Körperprofil kein fester Tiefgang. **Fehler** war Schwimmen bereits über der Wasserfläche. Bei der Probe setzt der Auftrieb erst am Spiegel ein. Kontakt bremst den Fall bis höchstens zum Ankertiefgang ab. Wasserwiderstand beim Eintauchen und Kälte bleiben Spielnäherungen. |
| Tauchen, `spieler/tauchen.ts` | Ab-/Aufstieg 0,75 m/s, Flasche 2 l × (200−50) bar = 300 Bezugs-Liter. 40 l/min × 3, pauschal +1 bar/10 m. | **Gerundeter Druck berichtigt.** p = 1 bar + ρgh, also 1,981 bar auf 10 m. Bei 5 m 2,981 statt 3 l/s im Spiel. Die Probe trennt am Grund den sinkenden vom ruhenden Teil eines Schritts und bilanziert die Rückkehr. Bezugsdruck, Zeitraffung, Rastfüllung und automatische Rückkehr sind Spielannahmen. |
| Drift, `world/wehrwasser.ts`, `spieler/wegphysik.ts` | 0 m/s relativ zum Ufer ohne Taste, selbst bei sichtbarer Strömung. | **Fehler.** Die Probe addiert zur Eigenfahrt die passive Drift vor Kollision und Uferprüfung. Bei konstantem Strom u nimmt die relative Geschwindigkeit nach Δt auf (u−v)/(1+k·Betrag(u−v)·Δt) ab. k = ρ cw A/(2m) = 2,5/m für angenommene 0,45 m² Widerstandsfläche, 90 kg. Ohne belegtes Lot keine Drift. Kein Tiefenprofil, keine Verdrängung anderer Schwimmer. |
| Armzug, `spieler/schwimmpose.ts` | 0,32–0,75 Hz, Übergangszeitkonstante 0,17 s. Treiben mit 18 mm Hub bei 0,38 Hz. Bisher zählt der Weg über Grund. | Bei 1,6 m/s und 0,75 Hz sind es 2,13 m je Zyklus, eine Setzung für den Clip. Mit Drift wäre der Bezug zum Ufer falsch. Die Probe nimmt für Armzug und Kurs den Eigenantrieb vor Drift und Uferkontakt. Damit kann man auf der Stelle gegen den Strom schwimmen. |
| Gleiter, `spieler/gleiten.ts`, `wegphysik.ts` | Automatisch ab 3 m Fall, direkt 12 m/s horizontal und 4 m/s Sinken, Gleitzahl 3. | **Gleitzahl bewusst** gegen 9,3 und 1,1 m/s beim Freizeitschirm (Q11–13, D411). **Sprung im Tempo behoben.** Im stationären Flug beträgt der Bahnwinkel atan(4/12) = 18,43°, Auftrieb/Widerstand = 3. Beide Kräfte wachsen quadratisch mit der Relativgeschwindigkeit. Die Probe integriert in Schritten bis 1/120 s und addiert Wind über Grund. Kurven sind auf g Querbeschleunigung begrenzt. Vereinfachung ohne Entfaltungszeit, Strömungsabriss und zusätzlichen Höhenverlust im Kurvenflug. |
| Reiten, `spiel/reiten.ts` | Schritt 5, Galopp 13 m/s, Steigungsgrenze 52°. Reguläres Tragtier Entwurf, alte Vierbeinerregel nur mit `reitprobe=1`. | **Bewusst** hohe Reisewerte, Galopp entspricht 46,8 km/h. 450 kg × 20 % = 90 kg, also gerade die Referenzlast (Q14–15). Kein Nachweis für Dauerleistung. Probe skaliert das Tempo mit Hang und Zusatzlast bei 540 kg Systemmasse, keine neue Freigabe. Die Altprobe ist kein Nachweis der Tragfähigkeit. |

### Handhöhe und Flug im Vergleich

Die Tabelle beschreibt den Bezugspunkt der Spielfigur bei ebenem Absprung und Landung auf gleicher Höhe. Die Hand selbst bewegt sich zusätzlich mit dem Clip. Alle Werte sind gerechnet. Der Bestand in `src/scenes/RegionsSzene.tsx` verwendet nach jedem Schritt das Endtempo für den gesamten Weg. Deshalb hängt die Höhe von der Schrittweite ab. Für den Vergleich ist Δt = 1/60 s gesetzt. Mit `physik=1` löst `src/spieler/wegphysik.ts` Scheitel und Kontakt innerhalb der Bahn auf. Keine Änderung der Sprung-, Fall- oder Gleitwerte bei dieser Nachbesserung.

| Größe | Ohne Schalter | Mit `physik=1` |
|---|---:|---:|
| Sprunghöhe ab Absprung, v₀ = 5,4 m/s | 1,44128 m | 1,47858 m |
| Flugzeit bis zur Landung | 1,10000 s | 1,09808 s |
| Falltempo bei Aufprall aus 10 m, aus Ruhe ohne Schirm | 14,061 m/s | 13,766 m/s |
| Grenztempo im Fall | 53 m/s hart begrenzt | 53 m/s asymptotisch |
| Gleitzahl stationär bei Windstille | 3,00 | 3,00 |

Mit q = v₀/v∞ gilt h = v∞² ln(1 + q²)/(2g) und t = v∞ (atan q + asinh q)/g. Im Bestand folgt yₙ = n Δt v₀ − g Δt² n(n+1)/2. Der numerische Verlust ist größer als der Höhenverlust durch Luftwiderstand. Bei dieser Schrittweite fällt die Landung in beiden Fällen in Schritt 66. Die Gleitzahl 12/4 gilt mit Schalter relativ zur Luft. Über Grund verändern Wind und die Anlaufphase des Schirms die Reichweite. Die hohe Absprunggeschwindigkeit und die kurze Gleitstrecke bleiben die oben begründeten Spielentscheidungen.

Für den Fall gilt ab Scheitel mit v∞ = 53 m/s (D412, angenommene Bauchlage) der Weg h = v∞²/g · ln cosh(gt/v∞). Dies entspricht für 90 kg einer effektiven Widerstandsfläche 2mg/(ρv∞²) ≈ 0,51 m². Die Endgeschwindigkeit ist die Kalibrierung, keine zweite unabhängige Dichteannahme. Gegenproben mit 10, 30, 60 und 144 Schritten je Sekunde in `tests/physik.test.ts`.

| Höhe | Vakuum √(2h/g) | Mit Widerstand | Aufprall | Anteil des vollen Lebens ohne Rolle |
|---:|---:|---:|---:|---:|
| 2 m | 0,63855 s | 0,63929 s | 6,24 m/s | 0 % |
| 5 m | 1,00964 s | 1,01258 s | 9,82 m/s | 3,9 % |
| 10 m | 1,42784 s | 1,43617 s | 13,77 m/s | 49,1 % |

## Weitere Bewegung, Statik und Kampf

| Stelle | Heutiger Wert | Vergleich und Entscheidung |
|---|---|---|
| `src/world/gelenktier.ts`, `src/scenes/Flussvater.tsx`, `src/world/welswasser.ts` | Treiben mit 0,22 Hz. Versetzung ab einem Weg über max(0,5 m, 16 m/s × Δt). Auswurf Stauwelle vorn 4–10 m/s, Klärstrom 3–9 m/s. | 4,55 s je Ruhezyklus. Die Grenze verhindert einen Laufzyklus über einen Ortswechsel. Rein senkrecht ergäben 10 m/s höchstens 5,10 m Wurfhöhe ohne Luftwiderstand. Richtung und Impuls der Tropfen sind für die Angriffsanimation gesetzt. |
| `src/figur/niederlage.ts` | Der Clip allein ließe das Becken in 0,90 m Höhe. Vorhandene Auflagekorrektur nach Haut, am Becken der Figur 0,09–0,14 m, beim Waldläufer 0,17 m, am Knöchel 0,10 m. | Freier Fall über 0,76 m dauerte √(2h/g) = 0,39 s. Die tatsächliche Zeit hängt von der Abstützung ab. Bewusste Clipführung mit Bodenkontakt, ohne gegenseitige Kräfte zwischen Gliedmaßen. |
| `src/spiel/wanderfiguren.ts`, `reviere.ts` | Station nach Spielstand, Nachwuchs aus Nachbarrevieren bei Rast. Keine Reisezeit in s. | Bewusste Ortswechsel außerhalb der sichtbaren Bewegung. Für eine reale Reisezeit Strecke/Tempo fehlen Weg und Abmarschzeit. |
| `src/spieler/kollision.ts`, `kamerafrei.ts`, `content/kamerafrei.json` | Spielerradius 0,35 m, Körperhindernisse 0,25 m. Optional Kamerakugel 0,30 m bei bis 12 m/s. | Abstand der beiden Achsen ≥ 0,60 m gegen Überlappung. Bewusste geometrische Verschiebung ohne Impulsübertragung, feste Gebäude und Bäume. Die Kamera hat keine Masse. Ihr Weg ist eine Sichtregel. |
| `src/bewohner/tageslauf.ts`, `fuehrung.ts`, `content/bewohner/dorf-magd.json` | Wegdauer = Streckenlänge/Tempo, Magd leer 1,2 und beladen 0,9 m/s. | Q1 etwa 1,2–1,4 m/s, Last hier −25 %. Bewusste Taktung des Tagesplans. Keine physikalische Aussage über Frachtmasse oder Fußkräfte. |
| `src/scenes/RegionsSzene.tsx`, `content/tiergang.json`, `kleintiere.json`, `src/world/tierwasser.ts` | Grundgang 0,5 m/s, Klassen klein/mittel/groß ruhig 1,2/1,1/0,9 und bei Schreck 5/3,6/2,4 m/s. Kleintierflucht 6 m/s für 6 s. Regent mit 0,22 m sinusförmigem Hub bei 0,5 rad/s. | Höchstens 36 m Flucht ohne Hindernisse. Fuchs laut Q17 etwa 13–14 m/s Spitze, Wolf ca. 12–17 m/s, Quellen streuen. Bewusste Verkürzung der Wege, keine anatomische Sprintsimulation. Regent folgt Spiegel und Bett mit gesetzter Periode 2π/0,5 ≈ 12,6 s. Kiemen und Muskulatur sind animiert. |
| `src/scenes/Marionette.tsx`, `src/world/spuerfuchs-bewegung.ts`, `befallschwund.ts` | Fuchsgang 0,46/0,87 m/s. Abgelöste Kruste mit Wurfparabel. Bis 48 Brocken mit 0,35–1,10 m/s seitlich, 0,1–0,6 m/s aufwärts und 1,5–6,5 rad/s. | Fuchs schon mit ½gt², Brocken in der Probe mit korrigiertem Weg. Restitution 0,16 lässt 2,56 % der senkrechten Energie, Tangentialtempo ×0,45 durch angenommene Reibung. Startimpulse und Drehung durch Abplatzen gesetzt. 12 s Liegen und 4 s Einsinken dienen dem Entfernen. Keine gegenseitigen Kontakte. |
| `src/figur/feder.ts`, `nachschwung.ts`, `gelenke.ts`, `ansage.ts`, `content/figurlaufzeit.json`, `figurgegner.json` | Rücken 2,8 Hz, Gürtel 1,9 Hz bei `lebendig=1`. Taumeln 1,1 Hz/√(Höhe in m), Kippen 0,6 s. | Feder k/m = (2πf)² ergibt 310 bzw. 143 s⁻². Gedämpfte Halterung, bewusst keine freien Fadenpendel. Ein umgekehrtes Pendel würde ohne Muskelregelung kippen. Taumeln ist eine Pose, keine passive Eigenfrequenz. Hilfsknochen verformen die Haut, ohne Gelenkkräfte zu lösen. |
| `src/scenes/Torfstadel.tsx`, `src/world/torfstadelbau.ts`, `torfstadelmaterial.ts`, `strassenmobiliar.ts` | Bügel am Wandhaken starr, Höhe Haken über Glasmitte 0,205 m. Straßenlaternen fest. | Fehlende Bewegung am freien Haken ergänzt. Kleinwinkelpendel θ″ + 2δθ′ + gθ/L = F/(mL). Punktmasse 0,85 kg, δ = 0,55/s, cw A = 0,035 m² als Annahmen. Bei 3 m/s Wind F = 0,193 N, Auslenkung ca. 1,33° bzw. 4,75 mm. T = 2π√(L/g) = 0,908 s ungedämpft. Bügel, Tank, Glas, Licht und Nebel folgen dem festen Drehpunkt. Schwerpunkt und Druckmittelpunkt in Glasmitte angenähert. Masten starr eingespannt. |
| `src/world/torfstadel.ts`, `torfstadelbau.ts`, `src/spiel/fussspuren.ts`, `content/fussspuren.json` | Torfsoden 30 × 14 × 12 cm, bis acht Lagen, ruhendes Stapelnetz. Referenzabdruck 90 kg, 0,019 m Tiefe, trocken 110 s, nass 28 s. | Bewusste statische und zeitliche Setzungen. Stabil wäre ein realer Stapel bei Schwerpunktlot innerhalb der Auflage und ausreichender Haftreibung. 90 kg auf angenommenen 0,02 m² ergeben 44 kPa. Ohne Bodenkennlinie folgt daraus keine feste Einsinktiefe. Bewuchs und Verfall sind verteilte Zustände, keine gemessenen Wachstumsraten. |

### Kampf bleibt bei den geprüften Regeln

`src/kampf/baukasten.ts` und `gewicht.ts` berechnen den Körper aus `content/waffenteile.json` und `gewicht.json`. Es gilt der Satz von Steiner I = Σ(Iₛ + m d²), beim uniformen Stab um die Mitte Iₛ = mL²/12. Der Arm bringt angesetzte 0,5 kg·m² bzw. 6 kg mit. Konstante Leistung 600 W, beidhändig ×1,4, Bogen 120°, Stoßweg 0,6 m und Bremsmoment 60 N·m je Hand sind D420-Setzungen. Aus ½Iₜω² = Pt und Integration folgt t³ = 9Iₜθ²/(8P), beim Stoß entsprechend Masse und Weg. Die angenommene konstante Leistung verlangt bei Beginn aus Ruhe ein unendliches Drehmoment. Für eine spätere Prüfung wäre ein begrenztes Anfangsmoment sinnvoll.

| Referenzbau | Masse | Griff bis Spitze | I um Griff | Zeit bis Treffer | Spitzentempo | Energie der Waffe | Impuls |
|---|---:|---:|---:|---:|---:|---:|---:|
| Klinge | 1,10 kg | 0,75 m | 0,109 kg·m² | 0,171 s | 13,77 m/s | 18,36 J | 6,45 N·s |
| Axt | 2,10 kg | 0,73 m | 0,684 kg·m² | 0,191 s | 12,01 m/s | 92,63 J | 17,32 N·s |
| Speer, Stoß | 1,57 kg | 1,64 m | 1,685 kg·m² | 0,154 s | 5,85 m/s | 26,82 J | 9,18 N·s |

Werte aus `schwung(waffenkoerper(id))`. Sie bestimmen die Darstellung. Beim ersten leichten Klingenhieb stehen in `content/waffen/klinge.json` 0,18 s Vorlauf, 0,12 s aktiv und 0,32 s Erholung. Der Vorlauf enthält die lesbare Ansage. Der Unterschied zum Rechenwert ist bewusst.

**Rückstoß.** Beim vollständigen Abfangen wäre J = Iω/d für einen Hieb und J = mv beim Stoß. Die Reaktion in `gewicht.ts` und `Kampfplatz.tsx` verwendet Δv = J/M, die Kamera in `kamerastoss.ts` einen gedämpften Versatz. Die tatsächliche Verschiebung in `echtzeit.ts` ist ein Spielwert, ohne eigenen Eintrag 0,20 m in 0,15 s, bei Block halbiert. Bei 90 kg ergäben 6,45 N·s nur 0,072 m/s und ohne Reibung rund 0,011 m in derselben Zeit. Der Rest kann nur ein aktiver Ausfallschritt oder Gleichgewichtsverlust sein. Vorschlag für einen späteren Botvergleich ist die Trennung von Kontaktimpuls, Gegenimpuls und Abfangschritt. Trefferstopp und Regelwerte bleiben.

**Geschosse.** `content/waffenfamilien.json` enthält ausschließlich einen Entwurf. Jagdpfeil 30 g bei 55 m/s (45,4 J), Kolbenpfeil 40 g bei gleichem Bogenwert (60,5 J), Bolzen 70 g bei 65 m/s (147,9 J). Q18 nennt für andere Massen 53 und 62 m/s. Keine aktive Geschossbahn, daher nur Vorschlag. Bei gleichem Energieeintrag wie beim Jagdpfeil hätte der Kolbenpfeil 47,6 m/s. Für die spätere Bahn gilt F = mg − ½ρ cw A · Betrag(v−Wind) · (v−Wind) mit g als Vektor nach unten. Beispiel mit frei angesetztem cw A = 0,0001 m², waagerecht ohne Wind und ohne Kopplung an die Vertikalbewegung. Aus v(x) = v₀ exp(−ρ cw A x/(2m)) folgen nach 30 m noch 51,7 m/s beim Jagdpfeil und 63,3 m/s beim Bolzen. Stirnfläche, Befiederung und Widerstandsbeiwert sind nicht vermessen.

## D1530 · Gewässer, Treibgut und Tropfen

| Ort und Bestand ohne Schalter | Physikalischer Vergleich, Einordnung und Verhalten mit Schalter |
| --- | --- |
| `src/world/wasserfeld.ts`, `bachbett.ts`, `wehrbett.ts`, `content/stauwehr-stroemung.json` · Tiefe Fluss/Bach/Graben 1,60/0,85/0,45 m, Weiher 2,40 m, lokal modellierte Pegel und Sohlen. | Bewusste Annahmen ohne Messquerschnitte. Bei freiem Spiegel ist die Tiefe Spiegelhöhe minus Sohle in m. Das Nahwasserlot verwendet dazu die gezeichneten Dreiecke und berücksichtigt Stege. OSM-Linien allein liefern weder Tiefe noch Abfluss. |
| `src/world/baender.ts` · Grundtempo Graben 0,16, sonst 0,44 m/s, dazu bis 0,95 m/s aus Bodengefälle × 5,5. Bachplatz bis Faktor 4,4, Wehrsturz 3,4 m/s. | Unbeabsichtigt Zug auch bei Rückstau. Jetzt Manning-Strickler, v = R^(2/3) √I / n mit Spiegelfälle I ≥ 0, hydraulischem Radius R = Breite × Tiefe / (Breite + 2 × Tiefe), n = 0,045 s/m^(1/3) als Annahme für ein raues Kiesbett. Bei 4 m × 0,85 m und 1 % rund 1,57 statt 0,495 m/s. Jedes Querprofil nutzt die örtliche Tiefe als Näherung. Kein durchgehender Volumenstrom oder Drucklöser. |
| `baender.ts`, `bandmaterial.ts` · Ab 22 % Gefälle teils Fallstreifen, Schaum der Stromschnelle bisher 0,98/0,74 = 1,32 m/s. | 22 % bleibt eine bewusste Netzgrenze, kein Kriterium für freien Fall. Auf steilen Stufen begrenzt die Energiebilanz v² ≤ gd + 2gΔh das Modell bei angenommenem kritischem Zufluss v₀² = gd und Tiefe d. Horizontale Projektion mit 1/√(1+I²). Schaum der Stromschnelle und Trübung folgen dem Strom, letztere lief unabsichtlich rückwärts. Zwei versetzte Muster überblenden innerhalb 1 s gegen Verzerrung. Keine abgelösten Strahlen. |
| `bandmaterial.ts` · Bachwellen 2,7/4,4 und 9,4/15,3 ≈ 0,61 m/s. Am Weiher 2,9/6,8 ≈ 0,43 m/s. | Frequenzen bislang gestalterisch gesetzt. Im Weltlook nun lineare Schwerewellen im Tiefwasser, ω² = gk, k = 2π/λ. Relative Phasengeschwindigkeit √(g/k) am Bach 1,49 und 0,80 m/s plus Strömung, am Weiher etwa 1,20 m/s mit gemeinsamer Windrichtung und Böendruck. Bewusst nur Normalen, ohne Anheben des Pegels. Im Flachwasser fehlte für genaue Dispersion der Faktor tanh(kd). Kleine Muster an Felsen, Staukanten und die alten Vergleichsmaterialien bleiben gestalterisch. |
| `src/world/staubecken.ts`, `trittflaeche.ts`, `wehrwasser.ts` · Beckenströmung (0,045, −0,020) m/s plus Zuläufe und Scharten, Flutschaum (0,17, −0,075) m/s. | Unbeabsichtigt verschiedene Drift. Bei Hochwasser gilt die bisherige Schaumdrift als gemeinsame Schätzung, Betrag 0,186 m/s. Normaler Stau bleibt ein örtliches Modell, die exponentielle Zulaufverstärkung ist begrenzt. Das Lot interpoliert den Vektor des obersten Wasserdreiecks für die Figur. Kein Strömungsfeld ohne belegtes Lot. |
| `src/world/treibholz.ts`, `src/scenes/Flutholz.tsx` · Achsenenden −0,34r und −0,16r, Hub 22/30 mm, Strecke geteilt durch 0,19 m/s, wiederkehrendes Abtauchen um 1,6 m. | Mit `physik=1` trägt die Strömungskomponente entlang der freien Bahn den Stamm einmal zum Anschlag. Zylindertiefgang nach Archimedes, Mindesttiefe auf der Bahn berücksichtigt. Länge bleibt beim Aufsetzen erhalten. Uferholz und Riegelholz in `uferholz.ts` und `riegelholz.ts` sind festliegend. |
| `content/staubecken.json`, `src/world/flutpegel.ts`, `src/scenes/Flutholz.tsx` · Pegel 46,5 → 43,6 m in 45 s, glatter Verlauf, mittlere Senkung 0,0644 m/s. | Bewusste Zeitraffung für den sichtbaren Sieg (D1367). Real gilt A(h) dh/dt = Zufluss − Abfluss in m³/s. Ohne zeitlichen Bruchquerschnitt und Zufluss keine belastbare Dauer. Unverändert. |
| `src/world/hausabfluss.ts`, `welswasser.ts` · Muffentropfen alle 1,84 s, Ring 0,37 m/s. Gischt mit 1,3–3,0 bzw. 1,6–3,9 m/s vor Gewichtung, Rücksprung 18–34 % der Auftreffgeschwindigkeit. Bugwelle 0,125 m, Stoß 1,55 m/s im Modell. | Fallzeit √(2h/g) und Wurfhöhe vᵧ²/(2g), bei 3 m/s senkrecht 0,46 m. g = 9,81 m/s² passt. Bewusst ballistische Tropfen ohne Luftzug und Zerstäubung, Modellmaß und Zeitlupe am Gegner, Ring- und Wellenform als animierte Näherung. Für einen Flachwasserring entsprächen 0,37 m/s nach c = √(gd) etwa 14 mm Tiefe. Keine Änderung der Kampfabläufe. |

**Nachbesserung am Wehr.** Im Ausgangsstand von `wehr-paar.jpg` lieferte die richtige Kreissegmentrechnung für die angesetzten 650 kg/m³ in `content/physik.json` (vorher Zeile 8) nur 65 % verdrängtes Volumen. Flo nennt für frisches Nadelholz 700–850 kg/m³. Für beide Totholzmodelle sind nun nass 900 kg/m³ angesetzt. In Süßwasser mit 1000 kg/m³ muss der Zylinder 90 % seines Volumens eintauchen. Mit u = Achshöhe über Wasser / Radius folgt (acos u − u√(1−u²))/π = 0,90. Bei r = 0,20 m liegt die Achse 13,74 cm unter dem Spiegel, die Oberkante 6,26 cm darüber. Das sind 113,10 kg verdrängtes Wasser je Meter. Die unregelmäßigen Scans, Äste und Wurzeln können weiter aufragen. Ihre Massen und Volumina sind im Zylinder zusammengefasst.

**Berührung.** `src/world/treibholz.ts:100` im Ausgangsstand ließ bewegte Stämme bei den Sperren aus. `src/scenes/Flutholz.tsx:70–77` verschob nur die Zeichnung. Jetzt führt `src/scenes/RegionsSzene.tsx` dieselbe Fahrt für Darstellung und Kontakt. Eine schwimmende Figur (Radius 0,35 m, Höhe 1,80 m laut `spieler/kollision.ts` und `world/terrain.ts`) gleitet bei aktivem Anschwimmen am Stamm mit runden Enden entlang. Unter dem Holz bleibt Raum zum Tauchen. Bei passiver Annäherung wirkt ein unelastischer Normalstoß J = v_rel / (1/m_Figur + cos² α/m_Holz) in N·s. α ist der Winkel zwischen Kontaktnormale und Bahn. Es gelten 90 kg plus Beutellast und m_Holz = ρπr²L. Der Wasserwiderstand ½ρ c_w A v_rel² mit projizierter eingetauchter Fläche A und gesetztem c_w = 1 führt wieder zum Strömungstempo. Der Startpunkt bleibt frei wählbar, die Bahn ist nicht vom Spieler wegverschoben.

Die vorgegebene Bahn hält das Holz im geprüften Wasserbereich, nimmt Querimpuls auf und erlaubt keine freie Drehung. Am Verhau und mit Beginn des Pegelabfalls gilt das Holz als festgehalten. Das ist eine Spielnäherung für den geordneten Auslauf. Keine Einzelkontakte der Gliedmaßen, keine gegenseitigen Stöße der Stämme.

Rechenwege in `src/engine/wasserphysik.ts`. `tests/wasserphysik.test.ts` integriert den verdrängten Querschnitt unabhängig, prüft Gerinne, Wellenperiode, Lot, Flutstämme und den erzeugten Shadertext. Der Test kompiliert keinen GPU-Code.

**D1788 · Ausrutschen an Land (01.01.2027, nur mit `wehrziel=1`).** Wer aus dem Sog auf trockenen Grund rutscht (Wassertiefe unter 0,05 m, kein Strom, Füsse am Boden), bremst mit Reibung statt mit Wasserwiderstand: a = µ·g, µ = 0,5 (`content/physik.json`, Sohle auf nassem Kies; Modellannahme, nicht gemessen). Zeit v/(µ·g), Weg v²/(2·µ·g): aus 3,2 m/s 0,65 s und 1,04 m, aus dem Höchsttempo des Sogs 6,21 m/s 1,27 s und 3,93 m. Im Wasser bleibt es beim quadratischen Widerstand; in stehendem flachem Wasser ist das unverändert und läuft lange aus (aus 3,2 m/s unter 0,05 m/s nach 7,9 s und rund 1,7 m).

## D1531 · Wind, Wetter und Feuer

Die Ortsannahmen stehen unter `wind` in `content/physik.json`. Wind **nach** (0,8, 0,6) in Welt-x/z, mittlere Geschwindigkeit 3 m/s, sinusförmige Böe ±25 %, Wellenlänge 18,5 m. Die Front wandert mit 3 m/s, ihre Periode beträgt 6,17 s. `src/engine/windphysik.ts` und `src/world/windfeld.ts` verwenden dieselbe Phase 2π·(Ort·Richtung − 3t)/18,5 und dieselbe Spielzeit. Der Staudruck q = ρv²/2 beträgt 3,10 bis 8,61 Pa. Eine Fläche von 0,1 m² mit Widerstandsbeiwert 1 erfährt bei 3 m/s rund 0,55 N. Es gibt keine örtlichen Windmessungen.

| Stelle unter `src/` | Bestand und Vergleich | Einordnung und Ergebnis mit Schalter |
|---|---|---|
| `world/grasteppich.ts`, `bergwiesenbau.ts`, `bergwiese.ts`, `spiel/schleichen.ts` | Fronten mit 1,4/0,34 = 4,12 und 1,6/0,35 = 4,57 m/s, Rauschen mit 0,4/0,05 = 8 m/s. Die Geruchsspur verwendet die Wiesenrichtung. | Widerspruch unbeabsichtigt. Gemeinsame Front und Richtung. Die Empfindlichkeit des Wolfs bleibt ein Spielwert. |
| `world/windmaterial.ts`, `kronenzweig.ts`, `scenes/EzBaumProbe.tsx` | Bäume, Farn, Sträucher und Feldblumen schwingen lokal, selbst bei zufällig gedrehter Instanz. Bis 0,55 Modellmeter am Baum, 0,05 m und 0,012 m Flattern an Zweigkarten, ca. 0,13 Modellmeter bei EZ. | Richtungsfehler behoben. Auch der vorhandene Tiefenpass der Zweigkarten folgt dem Wind. Auslenkungen bleiben gesetzte Nachgiebigkeiten. Ohne Astquerschnitt und Elastizitätsmodul gibt es keinen eindeutigen Sollwert in m. |
| `scenes/Hofkraut.tsx`, `Bachplatz.tsx`, `world/wehrsaum.ts`, `roehricht.ts` | Kraut lokal je Achse 0,035 mal Höhe² mit zwei Sinusanteilen, am Bach 0,05 mal Höhe² nur nach x. Seggen und Schilf (0,084, 0,035) mal Höhe² mit Fronttempo 1,72/√(0,52²+0,26²) ≈ 2,96 m/s. | Inkonsistente Richtung und Phase berichtigt. Wurzel fest, Last wächst mit q, Ausschlag quadratisch zur Höhe. |
| `world/hofbau.ts`, `hofsachen.ts`, `spieler/straehnen.ts` | Vorhang 4,57 m/s Front unabhängig von Wandlage. Plane und Handtuch in gerechneter Ruhelage. Haarbänder starr am Kopf, 0 mm relativ. | Vorhang erhält den Normaldruck q·max(0, Richtung·Außennormale)². Die beiden vorberechneten Formen können nur nach außen wehen. Ruhende Tücher bleiben auf ihren Auflagen. An Haarbändern Wurzel fest, Spitze bis 3 mm bei 9 Pa (Setzung für gebündeltes Haar). Wimpern, Haarkarten und Fell bleiben am Modell. |
| `world/himmel.ts`, `physikhimmel.ts`, `moornebel.ts` | Wolken in der physikalischen Projektion zuvor (−10,5, −3,6) m/s aus 3000 m je Rauscheinheit, einfacher Himmel ohne eindeutiges Metermaß. Nebelzüge (−0,14, −0,056) und (0,08, −0,045) m/s. | Gegenläufigkeit unbegründet. Beide Wolkenfelder treiben in Windrichtung mit angenommenem Höhenfaktor 3 (9 m/s in der metrischen Projektion), Bodennebel geschützt mit Faktor 0,1 (0,3 m/s). Bewusst nur Mittelwind für diese ausgedehnten Felder. |
| Regen, Schnee, `data/schema.ts`, `ton/klanglage.ts`, `world/hausmaterial.ts` | Wetterbedingung in Daten und ortsfeste Schlagregenspuren, keine fallenden Niederschlagsteilchen. Die angenommene Schlagrichtung 27° entspricht z. B. 2,05 m/s Seitenwind bei 4,02 m/s Falltempo. | Kein Laufzeitwert zu korrigieren. Kugelersatz im Test aus (ρK−ρL)·πd³g/6 = ρL·cw·πd²v²/8. Für 1 mm Wasser mit cw = 0,66 folgen 4,02 m/s, für eine lockere 3-mm-Flocke mit 30 kg/m³ und cw = 1 rund 0,96 m/s. Größe, Dichte der Flocke und cw sind Rechenannahmen. |
| `scenes/RegionsSzene.tsx` · Lagerstellen | Flammenkegel 0,8 m hoch um y = 0,45 m, Skalierung 1 ± 0,18 bei 11 rad/s. Die Basis wandert damit zwischen −0,022 und 0,122 m. | Unbeabsichtigter Versatz des Fußes. Sollwert y = 0,05 m am Brennstoff. Fackelkugeln und Kegel sind bewusst Gefahrensymbole, keine aufgelöste Flammenfront. |
| `kampf/flamme.ts`, `kampf/geraete.ts` | Funken anfangs 5–10 m/s und −6,5 m/s² zusätzlich zur Luftbremsung. Glutfetzen +0,55 und Rauch +0,9 m/s². Zeitkonstanten 0,55 / 0,35 / 0,5 s. | Unbegründete verringerte Schwere der Funken auf g korrigiert. Linearer Widerstand relativ zum Wind bei Ausstoß, Grenzgeschwindigkeit = Wind + Beschleunigung·τ. Rauch steigt damit asymptotisch 0,45 m/s, entsprechend rund 9 % Dichteunterschied als effektive Auftriebsannahme. Flammenform, Leuchtdauer, Nachbrennen und Schaden sind Gestaltung und Kampfregeln. Keine Verbrennungsrechnung. |
| `kampf/spritzer.ts` | 40 Tropfen oder Staubkörner je Ausbruch, 2,5–6 m/s waagerecht, 1,5–4,5 m/s aufwärts, g = 9,8 m/s². Position bisher mit Endtempo des Schritts. | Fallfehler g·t·Δt/2 (6,5 cm bei 0,8 s und 60 Hz) rechnerisch beseitigt. Die 0,8 s Lebenszeit, Schrumpfen und der Bodenring bleiben ein bewusstes Treffsignal. |

Die Pflanzen und Haare verwenden eine quasistatische Näherung. Die Kraft ist proportional zum Staudruck, der Ausschlag zum Verhältnis q/9 Pa, begrenzt auf 1 wegen der vorberechneten Sichtgrenzen. Lastwechsel haben dadurch keine eigene Nachschwingzeit. Ein vollständiges Stoff-, Haar- oder Zweigmodell bräuchte Masse, Biegesteifigkeit, Kontakt und Dämpfung je Abschnitt. Windschatten von Häusern und der Fahrtwind der Figur sind hier nicht aufgelöst.

## D1532 · Himmel, Licht und Schall

**Torfstadel, `zeit=.8`.** Im Ausgangsstand von `stadel-paar.jpg` mischte `src/scenes/RegionsSzene.tsx:556–592` die Farben nach Uhr. Zwischen 0,78 und 1,00 blieben 90,9 % `abendrot`. Gleichzeitig übersprangen die Zeilen 4708 und 4722 das kühle Ortslicht `MOORABEND`. `src/world/moornebel.ts:49–51` übernimmt den Farbton aus dem Szenennebel. Die astronomische Rechnung ergibt für den 22.09.2026 −3,68° Sonnenhöhe und Azimut 274,20°. Der Mond steht bei 140,70°.

`src/world/tageslicht.ts` ordnet die unveränderten Vorlagen nach Sonnenhöhe. In `content/physik.json` sind −12°, −6°, 6°, 24,5° und 42,3° als Stützstellen für Nacht, Dämmerung, Nebelmorgen, Tag und Mittag gesetzt. Die letzten beiden entsprechen D758. Unter dem Horizont bekommen Dunst, Himmel und beide Halbkugeln des Schattenlichts bei erhaltener Leuchtdichte den kühlen Farbton der Nachtvorlage. Bis +6° geht er ins Tageslicht über. `src/world/himmel.ts` begrenzt den warmen Saum auf 0–6° über dem Horizont in Richtung der Sonne, auch bei Mondlicht. `src/scenes/WasserUmgebung.tsx` reicht dieselbe Richtung auch an den gepufferten Wasserhimmel weiter. Die Winkel und der Farbverlauf sind eine Näherung für gestreutes Himmelslicht und den langen Lichtweg am Horizont. Eine spektrale Rechnung fehlt. Das Kalenderlicht hat Vorrang vor `himmel=physik`, dessen Einquellenmodell sonst den Mond als Sonne für das Streulicht verwenden würde. Feste Messstimmungen behalten Vorrang vor dem Kalender.

**Schalter.** Zuvor entschieden `world/sonnenlauf.ts:42,87,103`, `world/echt.ts:285` und `main.tsx:1008,2246` anhand von `physik` über Datum, Bahn und Tageswechsel. Dafür gilt jetzt nur `sonnenstand=1`, einschließlich Scheibe und Ortslicht. Ohne ihn bleibt D758 aktiv, sofern nicht ausdrücklich `sonnenlauf=0` gewählt ist. Auch der Lichtabfall an Lager und Stube ist separat wählbar. Wind bewegt mit `physik=1` weiterhin Wolken, Nebel und die pendelnde Laterne. Lichtwerte und Himmelsbahn bleiben dabei gleich.

Alle Pfade dieser Tabelle liegen unter `src/`, soweit kein anderer Ordner genannt ist.

| Stelle | Bestand ohne Schalter | Physikalischer Bezug und Änderung mit dem jeweiligen Schalter |
|---|---|---|
| Sonne, `world/sonnenlauf.ts`, `world/echt.ts`, `scenes/RegionsSzene.tsx` | D758 setzt absichtlich Deklination 0° und 47,7° N, stets 42,3° Mittagshöhe. Uhr geht der Sonne um 0,0345 Tage voraus. Ortslichter setzen eigene Richtungen. | Mittagshöhe 90° − 47,7° + Deklination. Die Probe berechnet diese und den Azimut aus Datum und Stundenwinkel. Die Sonnenwenden ergeben 65,74° und 18,86°, also bis 23,44° Differenz zum Bestand. Die Perspektive des Richtlichts und der Himmel verwenden dieselbe Richtung, ohne lokale Drehung im regulären Tageslauf. |
| Mond, dieselben Dateien | Fester Vollmond 180° gegenüber der Sonne, aktiv ab −9° Sonnenhöhe. Bewusste Nachtbeleuchtung. | Eigene Mondbahn aus Länge und Breite, Erdradius 6371 km, Entfernung näherungsweise 385001 km plus periodische Terme. Parallaxe am Horizont rund 0,95°. Heller Anteil näherungsweise (1 − cos Elongation)/2. Unter dem Horizont kein Direktlicht. Ein Richtlicht wechselt bei 0° Sonnenhöhe zum Mond. Für weichen Wechsel werden Sonne und Mond bis 2° Höhe und der Mond zusätzlich bis −6° Sonnenhöhe eingeblendet. Kein zweiter Schatten bei Tag, keine gezeichnete Sichel, Helligkeit weiterhin künstlerisch. |
| Schatten, `world/sonnenlauf.ts`, `scenes/RegionsSzene.tsx` | Richtung bisher mindestens 4° hoch, auch bei tieferer Sonne. Verhindert Licht von unten, begrenzt den Schatten eines 2-m-Stabs auf rund 28,6 m. | Ebene ohne Hindernisse, Länge = Höhe/tan(Höhenwinkel). Bei 2° sind es 57,3 m, mittags zur Sommer- bzw. Wintersonnenwende rund 0,90 bzw. 5,85 m. Probe hebt die 4°-Grenze auf. Reichweite und Auflösung der Schattenkarte sowie bewusste Auswahl der Schattenwerfer bleiben Grenzen. |
| Kuppel und Streulicht, `world/himmel.ts`, `physikhimmel.ts`, `stimmung.ts`, `atmosphaere.ts`, `milbingerlicht.ts`, `ortlicht.ts`, `regionslicht.ts`, `ruecklicht.ts` | Verlaufskuppel mit gesetzter Scheibenkante etwa 0 bis 0,003 als 1 − cos Winkel, bis rund 4,44° Außenradius. Physikhimmel schon rund 0,27°. Farben und Belichtung nach Stimmungen, Streuung und vorberechneten Lichtfeldern. | Die Verlaufskuppel nutzt mit `sonnenstand=1` rund 0,27° Radius (Sonne rund 696000/149600000 rad, Mond 1737/384400 rad). Tagesfarben, indirektes Licht und Wolken bleiben Näherungen. Lichtlaufzeit über 1 km = 1000 m / 299792458 m/s = 3,34 µs (SI), bewusst keine Verzögerung. |
| Abflammgerät, `kampf/abflammgeraet.ts`, `kampf/flammenlicht.ts`, `scenes/Kontur.tsx` | 1,5 m Flammenlänge. Licht aus der Bildtiefe, Faktor (1 − r²/49)/(r² + 0,35) bis 7 m bei r in m. | Punktquelle im Fernfeld proportional zu 1/r². Bewusst begrenzter Nahwert für eine ausgedehnte Flamme und weiches Auslaufen am Rand. Keine Änderung der Kampfregeln. |
| Lager und Stube, `scenes/RegionsSzene.tsx`, `ui/Stube.tsx` | Lager 14 ± höchstens 8 relative Lichteinheiten, Reichweite 22 m, Exponent 1,6. Fenster, Glut und Tür mit 1,2 / 1,8 / 1,6 bei 14 / 6 / 8 m. | Fernfeld einer Punktquelle E = I cos θ / r² in lx bei cd und m. Verdoppeln des Abstands lässt 25 % statt etwa 33 % bei Exponent 1,6. `lichtabfall=1` setzt jeweils Exponent 2. Reichweiten, Flackern und Ersatz von Flächen durch einzelne Lampen bleiben bewusste Vereinfachungen. |
| Torfstadel, `world/torfstadel.ts`, `moorabend.ts`, `torfstadelmaterial.ts`, `moornebel.ts`, `scenes/Torfstadel.tsx` | 10 cd zu 0,35 lx Himmel, Abfall 1/r², Kegel bis 17 m. | Bei senkrechtem Einfall 2,5 lx in 2 m vor Kegelrand und Nebel. Gesetz stimmt. Halbraum und Wandterm ersetzen Schattenkarte. |
| `world/hausmaterial.ts`, `ui/HeldEditor.tsx`, `ui/Kampfbuehne.tsx` | Fensterattribut 0/1, Emission nach Stimmung. Editor drei Richtlichter 1,75 / 0,65 / 0,65, Kampfbühne zwei mit 1,5 / 1,1. | Fenster werfen kein eigenes Licht auf die Straße. Dafür wären Fensterfläche, Leuchtdichte in cd/m² und Verdeckung nötig. Bewusste Kostengrenze. Bühnen sind gesetztes Studiolicht ohne Außenweltbezug. |
| Wegelager, `ton/lagerton.ts`, `ton/klanglage.ts` | Kein Laufweg, bis 8 m voller Pegel, bis 45 m quadratisch ausgeblendet. | Luft bei 20 °C, c ≈ √(1,4 · 287 J/(kg K) · 293,15 K) ≈ 343 m/s. Laufzeit r/c, 100 ms bei 34,3 m. WebAudio-Verzögerung und Druckamplitude 8 m/r ab 8 m, −6,02 dB je Verdopplung. Letzte 8 m bis zur bisherigen Hörgrenze ausblenden. Bewusst nur nächste Quelle in der Horizontalen, keine Hindernisse, Pegel geglättet. |
| Umgebung und Eigengeräusch, `ton/umwelt.ts`, `klanglage.ts`, `flammenton.ts` | Wasserpegel (1 − r/71 m)² bis 70 m aus Rasterproben. Wind, Vogelwelt, Dorf und Schritte ohne Laufzeit. | 70 m entsprächen 204 ms, 1 m am eigenen Körper 2,9 ms. Flächenrauschen und Nahgeräusche bewusst ohne erfundene Punktquelle. |
| Kampf, `ton/kampfton.ts`, `ton/stueckton.ts`, `ton/stuecklage.ts`, `ton/stueckklang.ts` | Schwung/Ausholen Faktor 1/(1 + r/6 m), Wolf ab 4 m linear bis mindestens 0,25, Heulen ohne Distanz, Echo 0,19 s. | Echo entspricht 65,2 m Umweg. Vorschlag für räumliche Quellen bei 30 m sind 87 ms und relativ zu 4 m rund 0,133 Druckamplitude. Warnsignale und Kampfzeiten bleiben unangetastet. |

**Kalender und Nachweis.** Setzung für Tag null ist der 22.09.2026 nahe der bisherigen Tagundnachtgleiche. `datum=JJJJ-MM-TT` überschreibt ihn bei `sonnenstand=1`. Ganze Spieltage kommen aus der Bewohneruhr (`src/bewohner/uhr.ts`, 1440 reale Sekunden je Tag). Ohne Bewohner zählt die laufende Lichtuhr die Mitternachtswechsel seit dem Laden. D758-Uhrversatz beibehalten, daher Sonnenmittag bei `zeit=0.5345`. Keine bürgerliche Sommerzeit. Für die Bahnelemente ist UT näherungsweise Spieluhr minus eine Stunde. Rechenweg nach Jean Meeus, *Astronomical Algorithms*, 2. Auflage, Kap. 13, 25, 47, gekürzte Hauptterme um J2000, ohne Refraktion, Berge oder Präzisionsanspruch einer Ephemeride. `tests/himmelsphysik.test.ts` prüft die vier Mittagshöhen, tiefe Sonne, Schatten, Mondwechsel, Datumswahl und Schall. Die vier astronomischen Ereignisse fallen nicht genau auf den Sonnenmittag. Deshalb gelten 0,25° Toleranz an den Tagundnachtgleichen und 0,02° an den Sonnenwenden. Direktvergleich mit `?sonnenstand=1&datum=2026-06-21&zeit=0.5345` und `?sonnenstand=1&datum=2026-12-21&zeit=0.5345`, ohne feste Messstimmung. Für Nächte 11. und 26.09.2026 mit `zeit=0.0345`.

## D1533 · Nachweis und Sichtprobe

| Test | Aussage |
|---|---|
| `tests/physik.test.ts` | Adressvorgabe und Schema, Vergleichstabelle, drei Fallhöhen, Scheitel, Endtempo, Aufprall, Pendel, Bremsweg über die unveränderte Steuerung, Hang, Last, Druck, Drift, Stufe und Gleitflug. |
| `tests/schwimmpose.test.ts` | Passives Treiben und aktives Anschwimmen bei gleicher Stromstärke. |
| `tests/wasserphysik.test.ts` | Unabhängig integrierter Stammquerschnitt, Anstoß, Impuls, Untertauchen, Auflage bei Auslauf, Flutplanung, Gerinne, Wellen, Wasserlot und Druck über einen Bodenwechsel. |
| `tests/windphysik.test.ts` | Ausbreitung der Böe, Staudruck, Tropfen und Schneeflocke. |
| `tests/himmelsphysik.test.ts` | Sonnenmittag am 20.03., 21.06., 22.09. und 21.12.2026, Schattenlänge, Mond, ungültiges Datum, vier Schalterkombinationen, Dämmerungsfarben und Direktschall. |

Die Tests prüfen Rechnungen und teilweise den erzeugten Shadertext. Ob die Netze an steilen Kanten Kontakt halten, Licht und Schatten zusammenpassen, die Strömung durchgehend lesbar ist und der Flug steuerbar bleibt, lässt sich erst im Spiel beurteilen. Für die Leitung dieselbe Adresse ohne Zusatz, mit `&physik=1`, mit `&sonnenstand=1` und mit beiden Zusätzen vergleichen. Feste Messstimmungen setzen einen eigenen Sonnenstand.

- `/?physik=1` für die Spielwelt. WASD bewegen, Umschalt rennen, Leertaste springen oder den freigespielten Schirm schließen, K kurz vor der Landung rollen. Mit Tauchzeug im tiefen Wasser Umschalt loslassen, erneut halten und zum Aufstieg loslassen.
- `/?region=fahlmoos&absetzen=-545.66,573.22,-56&zeit=.8&datum=2026-09-22` für den Torfstadel. Vom Weg zum Tor gehen und den Haken gegen das Glas prüfen. Die erwartete Auslenkung liegt im Millimeterbereich.
- `/?physik=1&region=oental&weltlook=1&flut=1&absetzen=1045,885,304&zeit=.39` als Einstieg am Wehr. Während der Flut ohne Eingabe treiben lassen, dann mit WASD quer gegen die Stammseite und am Ende vorbeischwimmen. Mit Tauchzeug auch unter dem Holz prüfen.
- `/?sonnenstand=1&datum=2026-06-21&zeit=0.5345` und dieselbe Adresse mit `datum=2026-12-21` für den Schattenvergleich. F3 öffnet die Steuerung der Tageszeit.

## D1534 · Was eine Physikbibliothek leisten würde

Einzelne Bahnen, Auftrieb, Licht, Schall und ein frei pendelnder starrer Körper sind direkt berechenbar. Für gleichzeitig gekoppelte Körper braucht man einen Löser für Kontakte und Zwangsbedingungen. Eine Bibliothek lohnt sich, sobald mehrere der folgenden Vorgänge gemeinsam auftreten. three.js übernimmt weiterhin das Zeichnen.

| Fall | Was der Löser zusätzlich leisten müsste |
|---|---|
| Freie Körper und Trümmer | Masse, Schwerpunkt und Trägheitstensor integrieren. Stoßpunkt, Normalimpuls, Reibung und Drehmoment bei jedem Kontakt bestimmen. Schnelle Teile gegen Durchtunneln sichern. Eine Bibliothek liefert keine Bruchgeometrie oder Materialfestigkeit ohne weitere Daten. |
| Gelenke und hängende Körper | Bewegte Aufhängung, Winkelgrenzen, Dämpfung und Rückwirkung etwa zwischen Hand, Henkel und Eimer. Ein Punktpendel kann nicht gleichzeitig an die Wand stoßen und den Halter mitziehen. |
| Holzverhau und Stapel | Mehrere Auflagen pro Stamm, Haft- und Gleitreibung, Kippmomente, Aufwachen beim Wasserstandswechsel und Schlafen in Ruhe. Auftrieb und Strömung wären weiterhin eigene äußere Kräfte. |
| Zusammensackende Gegner | Körpersegmente mit anatomischen Achsen, Massen und Gelenkgrenzen. Die Endgeschwindigkeiten aus dem Clip übernehmen, Eigenkollision filtern, Boden und Nachbarn berücksichtigen, anschließend die Pose zurück auf die Knochen übertragen. Muskelkontrolle, Verletzung und Stoffkontakt folgen daraus nicht automatisch. |

**Größe.** Im `package-lock.json` steht `@dimforge/rapier3d-compat` 0.12.0 transitiv unter `@types/three`. Der Eintrag ist kein Nachweis eines ausgelieferten Lösers. Kein neuer Import, keine Installation. Für die Planung ein ausdrücklich hypothetisches Rechenbeispiel mit 1,5 MiB WASM, 0,3 MiB Bindungen und Übertragungsfaktor 0,4. Separates WASM ergäbe rund 1,8 MiB roh und 0,72 MiB übertragen. Bei Base64-Einbettung ergäben sich vor Kompression rund 2,3 MiB (4/3 des Binärteils plus Bindungen). Die wirklichen Werte hängen von Variante, Version, Kompression und PWA-Cache ab. Dazu kommen Arbeitsspeicher, Kollisionsformen und Geländedaten. Allein 100000 Dreiecke mit drei getrennten float32-Punkten je Dreieck belegen 3,6 MB vor räumlichem Index. Deshalb nur nahe Kollisionskacheln und einfache Ersatzkörper.

**Rechenzeit.** Kein erhobener M1-Wert. Bei angenommenen 60 Physikschritten/s bleiben 16,67 ms pro Schritt einschließlich aller anderen Aufgaben. Modellfall mit 80 wachen Körpern, 120 Kontaktpunkten mit je drei Bedingungen, 24 Gelenken mit je fünf Bedingungen und acht Iterationen ergibt (120 × 3 + 24 × 5) × 8 = 3840 Bearbeitungen je Schritt. Bei hypothetischen 0,1 bis 0,5 µs je Bearbeitung sind das 0,38 bis 1,92 ms allein für diese Iterationen. Paarfindung, Kontaktgeometrie, kontinuierliche Kollision, Übertragung der Posen zwischen JS und WASM sowie Zeichnen kommen hinzu. Bei 120 Hz verdoppelt sich die Zahl der Schritte je Sekunde. Ruhende Stapel kosten weniger, ein gleichzeitiger Einsturz deutlich mehr. Dies ist ein Kostenmodell mit gesetzten Eingaben, keine Aussage über die Geschwindigkeit einer konkreten Bibliothek.

## D1596–D1600 · Wetter, Teil eins · 27.12.2026

Die Regeln sind seit 27.12.2026 Vorgabe, `?wetter=0` schaltet sie ab. [Werte](../content/wetter.json) und Schema `Wetterdaten` enthalten die Setzungen.
Die Vergleichsadresse `/?wetter=1&absetzen=1444,419,150&zeit=0.4` hält die Uhr im Landregen an.
Am selben Hof ist es um `zeit=0.1` trocken, um `zeit=0.6` nach dem Regen noch nass.
Mit W/A/S/D gehen, mit Umschalt rennen und loslassen, mit B im Gras ducken.
Für einen laufenden Tagesgang `/?wetter=1&bewohner=1` ohne Messparameter verwenden.
`ausruestung=1` ergänzt die Kleidungsfunde, `geraete=1` den Breitbrenner auf R.

**Ausgangslage.** `FOKUS_REGEN` in `engine/battle.ts` regeneriert Fokus. Im [Kampfsystem v2](design/BRACHLAND_Kampfsystem_v2.md)
ist der Firnkern an Wetter oder Jahreszeit gebunden. Firnhase und Schneehuhn tragen die Bedingung
`frost`, die übrigen zwölf Arten `beliebig`. Die Verteilung der Kreaturen bleibt unverändert.
D821 mischte den Wind aus Standort und Tageszeit. D1531 lieferte bereits eine wandernde Böe für
`windmaterial.ts` über `windfeld.ts`. Diese Materialbewegung bleibt bis Teil zwei beim Bestand.

### Übergabe an die Darstellung

Einziger Lesepunkt ist `WETTER.aktuell` aus [spiel/wetter.ts](../src/spiel/wetter.ts).
`undefined` lässt das feste Wetter gelten. Dazu gehören die Vorgabe ohne Schalter, beide Arten von
Regentenkampf und die Lehrkämpfe. Der Lehrweg ist ein Korridor von 60 m beiderseits der Verbindung
der Stationen bis zum Besuch bei der Magd. Mit Lernbogen gilt er auch danach und am Weiherabzweig.
Die harte Grenze schützt die vorgegebenen Begegnungen. Außerhalb gilt wieder der laufende Kalender.
Der Zustand wird am Ort der Spielfigur gelesen und gilt für die ganze Szene. Nur lesen, je Bild
neu abfragen. Die Uhr liefert alle zwei Sekunden einen Stand, die Höhe folgt der Figur.

| Feld | Bedeutung |
|---|---|
| `sekunden`, `von`, `nach`, `wechselanteil`, `lage` | Spielsekunden ab Tag 0, Profile vor und nach dem Wechsel, weicher Anteil 0 bis 1, vorherrschender Name. Für Übergänge die kontinuierlichen Werte lesen. |
| `regenMmH`, `feuchte`, `bezugC`, `temperaturC` | Niederschlagsrate in mm/h, relative Feuchte 0 bis 1, °C auf 500 m und an der Figur. |
| `windX`, `windZ`, `windMs`, `boe` | Komponenten in m/s nach Osten und Süden, Betrag einschließlich Böe, momentaner Böenfaktor. Die Gradangabe in den Daten ist die meteorologische Herkunft. |
| `bodennaesse`, `bachPlusM` | Benetzungsanteil 0 bis 1 und Pegelhub in m über dem normalen Bachspiegel. Bis zum synchronen Umbau von Oberfläche und Wasserlot bleiben Waten, Steg und Wehr beim bisherigen Pegel. |
| `pollen`, `schutzSuchen` | Weg eines frisch gelösten Korns in einer Sekunde in m, y nach oben, mit `freisetzung` von 0 bis 1. Ab 1 mm/h suchen Tiere und Bewohner Schutz. |

### Klima und Wasserhaushalt

Regionaler Bezug ist das **DWD Climate Data Center, vieljährige Mittel 1991–2020, Niederschlag und
Niederschlagstage**, bayerisches Alpenvorland um Rosenheim. Die regionale Messreihe lag hier nicht
vor. Alle Häufigkeiten sind eine Annäherung an einen feuchten Alpenrand im Frühherbst.
Sie sind keine abgelesenen DWD-Werte. Die Spielwelt beginnt laut D1528 im September.
Der Ansatz wiederholt dieses Klima ohne Jahreszeiten, Schnee oder örtlichen Föhnstau.

- Vier Abschnitte je Kalendertag mit 48 % trocken, 30 % bedeckt, 6 % Nieselregen, 4 % Landregen,
  0,5 % Gewitter und 8 % Nebel sowie 3,5 % Föhn. Rechnerisch ergibt sich bei unabhängiger Wahl
  an rund 131 von 365 Tagen mindestens ein Regenprofil. Das ist eine Zählung der gezogenen
  Abschnitte ohne Überhänge und ohne meteorologische Tagesschwelle. Das Jahresäquivalent beträgt
  8.760 h × (0,06 × 0,22 + 0,04 × 1,9 + 0,005 × 10) mm/h = 1.219,392 mm.
  Die Gewitterrate ist über eine Gewitterlage gemittelt. Lokale Spitzen fehlen.
- Welt-Saat 1 wie die Vegetation. Der Startversatz −10 legt den ersten Landregen auf den Vormittag,
  damit sich der Versuch am ersten Tag spielen lässt. Die weiche kubische Blende dauert zwei
  Kalenderstunden, also 120 Spielsekunden nach D178. Böen sind ein periodischer Ersatz für Turbulenz.
  Die Lufttemperatur fällt um 6,5 K/km nach der ICAO-Standardatmosphäre für die Troposphäre.
  Die grafische Höhenüberhöhung wird zurückgerechnet. Inversionen sind nicht abgebildet.
- Eine gleichmäßige Rate von 1 mm/h liefert 1 l je m² und Stunde. 70 % speisen den Oberboden,
  30 % den Bach nach 1,5 Kalenderstunden Laufzeit. Beide Speicher erfüllen dS/dt = Zufluss − S/τ,
  mit 4 h für Versickerung und Trocknung bzw. 6 h für den Abfluss. Der Bodenanteil folgt
  1 − exp(−S / 2 mm). Im Bach entspricht 1 mm gespeichertem Gebietsabfluss 0,014 m Pegelhub.
  Das ist ein gesetztes Flächenverhältnis für ein kleines Einzugsgebiet. Die Faltung mit dem Regen
  der letzten zwölf Zeitkonstanten macht den Stand nach Rast und Laden reproduzierbar.

### Eingriffe und Grenzen

- Zu Fuß begrenzt die Haftung die Änderung des Geschwindigkeitsvektors auf μg. Die Rechnung
  benutzt eine lokale Ebene. Das vorhandene Hangmodell bleibt separat. μ fällt von 0,85 auf
  0,59 und bei voller Verschlammung auf 0,43. Auf weichem Boden wird ab 35 % Benetzung Schlamm
  angesetzt. Das Zieltempo sinkt um bis zu 6 bzw. 19 %. Wegarbeit und Standfestigkeit hängen
  in Wirklichkeit auch von Sohle, Gefälle und Korngröße ab. Die Kampfsteuerung bleibt getrennt.
- Die Regenlast des getragenen Stoffs wächst aus 0,24 m² wirksamer Fläche und sinkt durch
  Abtropfen und Trocknen nach D1578. Kleidung folgt wie Schwimmen und Gehen Echtsekunden,
  Boden und Bach folgen dem gerafften Kalender. Die Nässe eines Stücks bleibt beim Umziehen erhalten,
  wie bisher nur während der Sitzung. Die Erholung im Freien sinkt um höchstens 18 % bei den
  vorhandenen Stoffen. Das ersetzt eine Körperwärmebilanz und lässt die Kälteuhr im Wasser unberührt.
- Die Geruchsreichweite des Wolfs sinkt im Regen um bis zu 32 %, die Hörweite für Rascheln um
  bis zu 38 %. Das ist eine Spielannahme zu Auswaschung und Maskierung. Geruch kann bei hoher Feuchte
  auch länger am Boden haften. Der Windanteil an der Witterung folgt der Strömung und klingt bei
  Flaute aus. Pollen folgen dem Wind durch linearen Widerstand mit τ = 0,03 m/s / g.
  Der Rauch des Brenners verwendet den Wind beim Ausstoß, über die kurze Flugzeit konstant.
  Mit zusätzlichem `physik=1` rechnet der Gleiter seine Anströmung aus demselben Windvektor.
- Ab 5 mm/h verkürzt sich der Nachbrand um 30 % bei unverändertem Gasstoß und gleicher Wärmeabgabe
  pro Sekunde. Offener Zunder liefert dann zwei statt vier Fokuspunkte. Bei vollständig nassem Boden
  gewinnen Lichtbogen und Kriechstrom bis zu fünf Prozentpunkte Trefferchance als Ersatz für den
  fehlenden Abstand im Rundenkampf. Der Geräteentwurf für die liegende Litze setzt bei Bodenkontakt
  bis zu 0,25 m leitenden Saum an. Die Litze ist weiterhin nicht ausrüstbar. Eine reale Stromverteilung
  bräuchte Leitfähigkeit, Spannung und Elektrodengeometrie. Der Luftspalt wächst nicht.
- Landtiere suchen im eigenen Revier eine erreichbare Baumkrone. Wassertiere, Flucht und Begegnungen
  haben Vorrang. Mit Tagesplan führen vorhandene Wege zu 13 Haus- und Unterstandsplätzen.
  Die Plätze stehen für geschützte Eingänge, ohne geometrische Dachprüfung. Vier Tagespläne ohne
  passenden Platz laufen weiter. Bei der einfachen Dorfroutine gehen die Leute zum Wirt oder zum
  Ausgangspunkt. Die Regel ersetzt keine Wegplanung durch unkartierte Innenräume.
