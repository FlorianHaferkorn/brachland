---
last-reviewed: 2026-12-28
shelf-life-days: 90
---
# D1621–D1635 · Werkstatthof, Wohnblock und Dorf

## D1700–D1702 · Gegenläufe an der Straße

27.12.2026. [Straße mit allen drei Versuchen](http://127.0.0.1:4200/?region=oental&absetzen=1346.55,420.43,-65.6&zeit=.4&wetter=0&dorftempo=1&dorfefeu=1&dorfputz=1).
Jeden Versuch einzeln mit der [Vorgabe](http://127.0.0.1:4200/?region=oental&absetzen=1346.55,420.43,-65.6&zeit=.4&wetter=0) vergleichen.
Alle drei Zusätze sind ab Werk aus und mit `dorfheute=0` wirkungslos. Die früheren Messgruppen bleiben erhalten.
Bei jedem Gegenlauf neu laden und genau einen Wert für `dorfmess` ergänzen.

| Versuch | `dorfmess` | Welche Änderung im Gegenlauf entfällt |
|---|---|---|
| `dorftempo=1` | `sicht` | Teilkacheln außerhalb der Sicht von Kamera und Sonne am Anfang und Ende eines Hauspuffers überspringen. Betrifft auch gemeinsam gezeichnete Gärten. |
| | `stufen` | Fensterprofile, Risse und weitere Feinteile von 42 bis 72 m nach Bildpunkten ausblenden. Den Abstand bis zur nächsten Kante des Teilpuffers prüfen. |
| | `schatten` | 36 mm breite Rinnenhalter und schmale Leisten vor intaktem Glas den schattenlosen Feinteilen zuordnen. Damit gilt für diese Teile auch deren Sichtweite. |
| | `pfannen` | Die Sichtprüfung in Gruppen von 16 Pfannen vom Werkstatthof auf die übrigen Dächer übertragen. Der Übergang zur Schalung bleibt bei 21 bis 34 m. |
| | `laub` | Gewölbte Rankblätter von 32 bis 52 m ausblenden. Die Hülle umfasst die ganze starre Spreite. Die Birke behält ihre eigene Blattstufe. |
| | `graslast` | Pro Rasenstück nur eine Stufe einreichen, Profilwechsel bei 6–7 und 9–12 m, Übergabe an Graskarten bei 14–20 m. Geänderte Bereiche hochladen. Pro Bild bis zwei Gruppen à 64 Zellen, Fristprüfung nach jeder Gruppe bei 0,4 ms. Die statische Hofwiese behält ihre Stufen. |
| | `tiefe` | Überschriebene Grundproben des Dorfputzes aussparen. Bei der Strahlsuche mit `pom=1` sowie an Halle und Block ab 5 m den projizierten Versatz berücksichtigen. |
| | `nachlauf` | Im Gang die Frist der gemeinsamen Kachelarbeit von 3 auf 1 ms verkürzen. Nach Hausbau, Trennung und Indizierung unterbrechen können und Kachelpuffer attributweise kopieren. |
| | `puffer` | Farbtöne für Instanzen vorbereiten, unveränderte Zubehörpuffer bei der Pfannenauswahl behalten und im Schnittpuffer nur geänderte Bereiche hochladen. |
| `dorfefeu=1` | `efeu` | Zwei Efeufächer auf den Giebelfeldern von 506. `dorfmess=ranken` entfernt weiterhin die ganzen Ranken. |
| `dorfputz=1` | `putzmuster` | Kalkscans filtern, Altputz drehen und versetzen, Höhen mischen, Ausbesserung und Feuchte nach Lage zeichnen. |

### Zählung und Annahmen

[Hausprobe](../tests/dorftempo.test.ts) mit 179 Generatorhäusern bis 180 m vom Standort zur Kachelgrenze.
Freie Kamera mit dem Standardarm von 6 m, 55° vertikal und Seitenverhältnis 1536 zu 864.
Gezählt werden nichtleere Zeichenbereiche nach Sichtauswahl im Farbdurchgang, ohne Garten, Gelände,
Schnittnetz, Schatten und weitere Durchgänge. [Grasprobe](../tests/dorfgras.test.ts) separat auf einer
unverbauten Fläche mit 10 % Gefälle. Die beiden Proben lassen sich nicht addieren.

| Ausschnitt | Dreiecke Vorgabe | Mit Tempo | Aufrufe Vorgabe | Mit Tempo |
|---|---:|---:|---:|---:|
| Hauskörper | 314.737 | 144.805 | 3 | 3 |
| Feinteile | 46.390 | 26.674 | 6 | 3 |
| Zubehör einschließlich Ranklaub | 82.836 | 78.084 | 4 | 4 |
| Pfannen | 49.152 | 44.544 | 1 | 1 |
| **Hausprobe gesamt** | **493.115** | **294.107** | **14** | **11** |
| Rasenprobe | 426.280 | 224.360 | 3 | 3 |

Vor der Sichtauswahl bleiben 451.098 Dreiecke in Körpern und Feinteilen. Davon kommen 388.514 bzw. 351.482 als
Schattenwerfer infrage. Die schmalen Aufsätze liegen vor der Rinne oder dem Fenster. Ihr eigener Schatten entfällt
als Näherung für die begrenzte Auflösung der Schattenkarte. Die Rinne, das Glas und die Laibungen bleiben.
Der Rasen reicht 855 bzw. 0 Stücke doppelt ein. Der Profilwechsel verändert die Darstellung bei abnehmender
Auflösung. Die Wurzeln bleiben ortsfest. Die Abstände und Zeitbudgets sind Setzungen. Die Fristen können
innerhalb eines Arbeitsschritts überschritten werden. Eine einzelne große Hauskachel wird weiterhin am Stück erzeugt.

[Putztiefenprobe](../tests/dorfputz.test.ts) mit dem aus den Wandableitungen errechneten Weg in Bildpunkten.
Im regulären Weltlook ersetzt der Dorfputz Farbe und Normale des Grundscans. Dessen zwei Höhenproben und
zwei Materialproben entfallen hier. Für die Strahlsuche gilt als Setzung von 5 bis 6 m ein weicher Übergang
zum Bildschirmmaß. Unter 0,25 Pixeln endet sie, ab 0,65 Pixeln wirkt sie voll. Ziel sind vier Lagen pro Pixel,
mindestens drei und höchstens das bisherige Maximum, Auslauf bis 8 m.

### D1701 · Holzhaus 506, dritte Runde

28.12.2026. [Am Holzhaus starten](http://127.0.0.1:4200/?region=oental&absetzen=1346.55,420.43,-65.6&zeit=.4&wetter=0&dorfefeu=1).
Ohne `dorfefeu=1` gilt der bisherige Dorfstand. Die beiden Fassadenteile bleiben getrennt.

**Vorlage und Wuchs.** Im [Zielbild](bilder/zielbild/d1621-dorf.png) teilt sich der Bewuchs neben dem
Garagenfenster in dünne Spitzen mit freier Wand dazwischen. Am Wohnblock hängen ungleich lange
Triebe von der Traufe über die Fenster. Der Sockel an 506 bleibt nach Vorgabe dichter als die
einzelnen Ranken an der Garage. Für die beiden anderen Gebäude im Bild liegt keine gemeinsame
maßstäbliche Projektion vor. Der Zahlenvergleich bezieht sich auf dieselbe Wand an 506 in Runde 2 und 3.

Vier Stämme mit 25 mm Bodeneinstand tragen die Seitentriebe. Beim Aufstieg bevorzugen sie Lücken
zwischen bereits besetzten Stellen im Umkreis von 25 cm. Die Simulationsregel nähert die Lichtsuche
lokal an. Haftwurzeln sind zu 45 Strängen zusammengefasst. Freie Spitzen knicken nach außen und
fallen unter Eigengewicht ab. Der Verlauf aus zwei geraden Abschnitten erhält ihre Länge.
Die äußere Fasche ragt über die Öffnung hinaus, das Laub darf diesen Rand überdecken.
Tür, Glasöffnung und Vordach bleiben frei. Die 26 freien Spitzen sind 11,5–39,2 cm lang,
die Triebe haben 7,6–37,6 cm breite Blattgruppen vor Überlagerung. Vorgaben 10–40 und 5–40 cm von Flo,
Blattlängen nach VicFlora in `content/massstab.json`. Die übrigen Wuchsmaße, Farben und
Lichtfaktoren sind [Setzungen](../content/dorfheute.json). Der Wuchs bleibt statisch.
Karten bündeln die kleinen Zweige und Blätter für das Dreiecksbudget. Es gibt keine Last- oder Windrechnung.

**[Formprobe](../tests/dorfefeu.test.ts).** Raster und Sockelfelder wie in Runde 2. Die Länge zählt
alle vom Außenraum erreichbaren Zellkanten im 1-cm-Raster, einschließlich einzelner Blätter.
Geschlossene Löcher zählen nicht mit. Die Streuung ist die Standardabweichung der insgesamt
bedeckten Breite je belegter Höhenzeile geteilt durch ihren Mittelwert. Das Band ist die längste
ununterbrochene waagerechte Reihe über der geschlossenen Sockelzone von 1,65 m, mit Geländeausgleich.

| Wandteil | Außenumriss Runde 2 → 3 | Streuung | Band | Bruttodeckung Runde 2 → 3 | Schwächstes Sockelfeld |
|---|---:|---:|---:|---:|---:|
| Rechts der Tür | 49,82 → 222,92 m | 43,8 % | 51 cm | 25,85 → 20,27 % | 99,3 % |
| Zwischen den linken Fenstern | 56,68 → 205,98 m | 44,3 % | 51 cm | 25,10 → 20,65 % | 98,4 % |

**[Lichtprobe](../tests/dorfefeulicht.test.ts).** Die Karten werfen selbst keinen Schatten.
Die Tiefenkarte dämpfte die Blattfarbe bis auf 42 %, zusätzlich zur Verdeckung des Himmels im
Milbinger Ortsfeld. Dem Laub fehlte das im Hausmaterial zugerechnete diffuse Streulicht.
Jetzt gelten 85 % als Untergrenze der Tiefendämpfung und derselbe Streulichtterm wie am Giebelholz.
Die oberen Karten behalten mit wachsendem Abstand zur Triebachse bevorzugt hellere Spreiten.
Die Vordergrundblätter tragen fünf Hauptadern. Der Himmelsglanz folgt dem Spiegelwinkel mit
4 % Reflexionsanteil als Näherung für die Wachsschicht. Der Sonnendurchlass nutzt auch rückseitig
die Schattenprobe. Der Anteil der Rückseite am diffusen Licht bleibt bei 30 %.

Bei `zeit=.4&wetter=0` ergibt sich für das Giebelholz ein lineares Y von 0,04559 vor Belichtung.
Relativ dazu erreicht der Atlas 0,137 in Runde 2 und 0,883 in Runde 3. Die ausgewählten Blätter der
Zungen erreichen 1,261 und die Einzelblätter 1,133. Gefordert sind 0,8–1,3. Näherung mit den
Eckfarben der Schalung, gemitteltem Scan, Ortslicht und frontaler Sicht. Die Einzelblätter gehen
als ebene Spreiten mit Instanzneigung ein. Überlagerung, Mip-Auswahl und Bildnachbearbeitung fehlen.

**Instanzlisten.** 192 Karten und 408 Vordergrundblätter. Bei 15 m 47.454 Dreiecke und drei Aufrufe,
gegenüber der Vorgabe zusätzlich 3.263 Dreiecke und ein Aufruf. Bei 58 m 42.966 Dreiecke und drei Aufrufe.
Ausblendweiten wie Runde 2. Der Übergang und die Übereinstimmung mit dem Zielbild sind im Spiel zu prüfen.

### D1701 · Holzhaus 506, zweite Runde

[Holzhaus mit Efeu](http://127.0.0.1:4200/?region=oental&absetzen=1346.55,420.43,-65.6&zeit=.4&wetter=0&dorfefeu=1).
Die [Efeuprobe](../tests/dorfefeu.test.ts) projiziert die gewölbten Blätter und das Alpha der echten
Atlasfelder frontal auf beide Wandteile. Raster 1 cm, nächster Texel ohne Mip-Auswahl, jede bedeckte
Stelle zählt einmal. Die Bruttofläche reicht vom Gelände bis zur Traufe und enthält die Öffnungen.
Je Teppich liegen neun Prüffelder von 0,5 × 0,5 m auf 1,5 m Breite und Höhe am Fuß des Pfeilers.
Die Zusammenhangsprobe beginnt im mittleren Bodenfeld und folgt gemeinsamen Kanten zu Feldern ab
1 % Deckung. Das ist eine Setzung für den Rastertest. Der Halt jedes einzelnen Triebs wird am Holz geprüft.

| Wandteil | Bedeckt / gesamt | Schwächstes Sockelfeld | Mit dem Boden verbunden | Abstand zur Traufe |
|---|---|---|---|---|
| Rechts der Tür | 7,6463 / 29,5778 m² | 96,4 % | 99,976 % | 0,16 m |
| Zwischen den linken Fenstern | 8,8555 / 35,2817 m² | 97,8 % | 99,962 % | 0,22 m |

Beide zusammen belegen 25,44 % der Wand. Die vier Stämme stehen 25 mm im Boden.
30 Haftwurzelbüschel sind als Stränge zusammengefasst. 79 zugeschnittene, gedrehte Karten liegen
3–5 cm vor der jeweiligen Oberfläche, die Mitten der 599 gewölbten Vordergrundblätter 6,46–14,36 cm.
Blattlängen nach `content/massstab.json` (VicFlora), übrige Maße als [Setzungen](../content/dorfheute.json).
Je 30 % des diffusen Sonnen- und Himmelslichts stammen von der Blattrückseite, eine Näherung für
Durchlicht. Die Karten fassen dichtes Altlaub für das Dreiecksbudget zusammen. Der Wuchs bleibt
statisch, ohne Wind- und Biegesimulation. Freie Spitzen biegen sich abwärts.

Instanzlisten für den Bewuchs am Hauptkörper 506 im Farbdurchgang, ohne Schatten.
Die Vordergrundblätter laufen von 30 bis 38 m aus, die Karten von 62 bis 82 m.
Die Fernstufe behält die Karten und das Holz.

| Probe | Dreiecke | Zeichenaufrufe |
|---|---:|---:|
| Ohne Schalter | 44.191 | 2 |
| Mit Efeu bei 15 m | 47.241 | 3 |
| Mit Efeu bei 58 m | 40.652 | 3 |

### D1702 · Hanghaus 1871, zweite Runde

[Hanghaus mit Putzversuch](http://127.0.0.1:4200/?region=oental&absetzen=362,-485,-71&zeit=.4&wetter=0&dorfputz=1).
[CPU-Probe](../tests/kalkmuster.test.ts) der linearen Farbe vor Beleuchtung, ab Oberkante Sockel ohne
Ausbrüche, Tür oder Rinnen. Die Probe verlängert die Ebene der westlichen Wand auf 12 × 6 m.
Sie verwendet Position, Normale, Farbe und Zustand aus 1871, 512 × 256 Abtastpunkte und die beiden
WebP-Originale sowie `putz.bin`. Fester Abstand je Ebene und festes Filterfenster von 4 bzw. 8 Texeln
als Näherung für die Bildschirmableitungen. GPU-Filterung und Sinusrundung können abweichen.

| Abstand | Stärkste Nebenspitze Runde 1 → 2 | Lineares RGB-Mittel Runde 1 → 2 |
|---|---|---|
| 5 m | 0,293 → 0,112 | (0,42644 / 0,37199 / 0,27136) → (0,42526 / 0,37100 / 0,27065) |
| 15 m | 0,385 → 0,093 | (0,40078 / 0,34997 / 0,25606) → (0,39970 / 0,34905 / 0,25539) |

Betragsmaximum der mittelwertfreien 2D-Autokorrelation der Helligkeit ab 0,5 m in allen Richtungen,
mit Nullrand und durch die Energie bei Versatz null geteilt. In Runde 1 fallen die Spitzen von Wand und
`damaged_plaster-diff` bei (−0,141 / +0,703) m zusammen. Der gespiegelte Ausschnitt hat eine kurze
Periode von 2 × 168/1024 × 2,31 m vor Drehung und Verzerrung. Bei 5 m erreicht der Grundscan allein 0,305,
der gewichtete Beitrag von `worn_plaster_wall-diff` 0,085 und die Änderung durch die Höhenmischung 0,041.
Der allgemeine Hausscan wird im Kalkzweig überschrieben. Die schräge Sinusmodulation der Helligkeit
erreicht für sich 0,866. Auch die Mischmaske beruhte auf zwei schrägen Wellen.

Jetzt zieht der [Hochpass](../src/world/kalkfilter.ts) vor dem Kacheln in linearem RGB das gleitende
Mittel über 0,25 m ab und addiert den jeweiligen Kartenmittelwert. Fensterbreiten auf ungerade Texelzahlen
gerundet (111 und 87). Bei Ausfall des Nebenprozesses bleiben die ungefilterten Farben. Die gemeinsame
Originalquelle von Halle und Block bleibt erhalten. Der Kalkgrund 1,02 übernimmt den früheren mittleren
Helligkeitsbeitrag von 0,02013 auf der Probe. Größte relative Änderung eines Farbmittels 0,28 %.
Die 1-%-Prüfung gilt für diesen Wandausschnitt.

Ausbesserungen, lotrechte Regenbahnen und Spritzwasser stammen aus ortsfestem Rauschen.
Maße 0,43 × 0,36 m, 0,13 × 0,68 m und 0,31–0,77 m Spritzhöhe sind [Setzungen](../content/dorfheute.json).
Die Feuchte folgt dem Gefälle und der stärkeren Trocknung nach Süden (+Z) als zeitliches Mittel ohne
Strömungsrechnung. Die zwei Höhenproben laufen von 5 bis 12 m aus. In der Ferne bleiben vier Farb- und
Normalproben.

### Spielprüfung der Leitung

Die Leitung prüft p95 unter 20 ms auf dem M1 bei 1536 × 864 getrennt im Stand, beim Schwenk und beim
Gehen über Kachelgrenzen. Gleiche Ladezeit und Kameralage für Bildpaare bei 5 m und in den Übergängen.
WASD bewegt, Q/E dreht, T/G ändert die Blickhöhe und F3 zeigt die Messwerte.
Die Zählung ordnet einzelne langsame Bilder keiner Ursache zu.

### Geänderte Dateien D1700–D1702

- `content/dorfheute.json`, `src/data/schema.ts` und `package.json`.
- In `src/scenes/` die Dateien `RegionsSzene.tsx`, `Dorfteile.tsx`, `Dorfpfannen.ts`, `Rasenstufen.ts`, `Dorfputz.ts`, `Putzrelief.ts`, `Dorfblock.ts` und `Musterwand.ts`.
- In `src/world/` die Dateien `dorfheute.ts`, `kachelgruppen.ts`, `terrain.ts`, `dorfwiese.ts`, `dorfwuchs.ts`, `hausmaterial.ts` und `hauspom.ts`.
- In `tests/` die vier neuen Proben `dorftempo.test.ts`, `dorfgras.test.ts`, `dorfefeu.test.ts` und `dorfputz.test.ts`.
- In Runde 2 zusätzlich `src/world/dorfteil.ts`, `src/scenes/Dorflaub.ts`, `src/world/kalkfilter.ts`, `src/scenes/kalkarbeiter.ts` und `tests/kalkmuster.test.ts`.
- In Runde 3 zusätzlich `tests/dorfefeulicht.test.ts`.
- Dieser Bericht und die Register `_INDEX.md` von content, src, tests und docs.

## Spielrunde 17 · Putz, Öffnungen und Rasen im Dorf

27.12.2026, Œntal. Seit Flos Ja am 27.12.2026 ist das Dorf Vorgabe, `dorfheute=0` zeigt den früheren Ort. Ältere Angaben zu `dorfheute=1` in diesem Bericht bleiben gültig, der Zusatz ist nur nicht mehr nötig. Wetter, Regen und Wildbach behalten ihre Vorgaben. Maßstab für die Übertragung ist der von Flo abgenommene Stand der Runde 16. Die älteren Abschnitte dokumentieren frühere Versuche und Messvorgaben.

### Nachstellung der Leitung am Spielbild

27.12.2026. Die abgegebene Fassung ließ im Browser alle Generatorhäuser verschwinden: `KALK_PARS` endete ohne Zeilenumbruch vor `#define STANDARD`, der Shader übersetzte nicht. `tests/dorfkalk.test.ts` hält den Umbruch jetzt fest. Danach drei Korrekturen in `src/scenes/Dorfputz.ts` und `src/scenes/RegionsSzene.tsx`:

- **Wandton:** Hausfarbe, Hallenton und Scanfarbe multiplizierten sich zu Orange. Der Scan gibt nur noch Zeichnung, die Hausfarbe ist auf die Hälfte ihrer Sättigung zurückgenommen.
- **Muster:** Ab 5 m tritt die Zeichnung zurück, bei 22 m bleiben 28 %. Große Wände zeigten sonst die gereihte Kachel.
- **Rasen:** Gehwege und befestigte Zufahrten sind über die vorhandene Straßenmaske ausgespart. Vorher standen Horste mitten im Belag.

- **Wracks:** Ausgeschlachtete Wagen hatten keine Kollision, die Figur lief hindurch. Sie sperren jetzt wie alle anderen Fahrzeuge. Straßen und Fußwege bleiben frei (`tests/siedlungsreste.test.mjs`).

- **Prüfungen:** Die Messroute umgeht das Wrack am Werkstatthof über 684/−684. `tools/quality.ts` misst den Umlaufsinn nur noch in der Wandflucht (0,42 % nach innen) und erlaubt je Haus 17.000 statt 1.500 Dreiecke (Median 2.839, Höchstwert 16.454 im Aschefeld). Der höhere Deckel kostet Bildzeit, siehe Tempo.

Fahlmoos und Aschefeld am 27.12.2026 mit eingeschaltetem Dorf je an einer Stelle angesehen, keine Fehlermeldung. Im Fahlmoos ist fast nichts anders, im Aschefeld wirken Putz und Ranken.

**Tempo** (M1, 1536 × 864, trocken, 27.12.2026; Mitte / p95): Werkstatthof ohne Dorf 10,8 / 12,3 ms, mit Dorf 15,1–15,2 / 16,3–17,5 ms. Straße bei 506/508 ohne Dorf 15,9 / 17,4–30,6 ms, mit Dorf 18,0–18,8 / 35,4–36,4 ms. Dort reißt das Ziel p95 < 20 ms; einzelne Ausreißer gibt es schon ohne Dorf. Einzeln abgeschaltet sparen `gras` und `putzpom` je rund 1,5 ms, `ranken` 0,6 ms; `dach` und `kleinteile` sind dort nicht gemessen.

Dorfbilder ab jetzt mit `&wetter=0`, da `zeit=.4` bei eingeschaltetem Wetter Landregen zeigt.

### Sechs Stellen für die Spielprüfung

Jeweils neu laden, bei gleicher Kamera und nach gleicher Ladezeit mit Runde 16 vergleichen. WASD bewegt die Figur, Q/E dreht den Blick, T/G ändert die Blickhöhe. F3 zeigt die Messwerte. Für den Vergleich ohne Dorf `dorfheute=0` setzen.

| Adresse | Was hier zu prüfen ist |
|---|---|
| [ort-1 · Eingang 1057](http://127.0.0.1:4200/?region=oental&absetzen=1486,-702,60&zeit=.4&wetter=0&dorfheute=1) | Putz rechts der Tür, Sockel, Laibung und Brüstung. Die Grundrisskollision verschiebt den angegebenen Start um knapp 10 cm. |
| [ort-2 · Häuser 506 und 508](http://127.0.0.1:4200/?region=oental&absetzen=1346.55,420.43,-65.6&zeit=.4&wetter=0&dorfheute=1) | Links die belichteten Blätter am Holzgiebel, rechts die Öffnungen im Putz. Den Übergang von Gras zu Erde queren. |
| [ort-3 · Hanghaus 1871](http://127.0.0.1:4200/?region=oental&absetzen=362,-485,-71&zeit=.4&wetter=0&dorfheute=1) | Große Wand seitlich ansehen, Höhenversatz am Sockel und am Antritt prüfen. |
| [Straße vor Block 1709](http://127.0.0.1:4200/?region=oental&absetzen=688,-680,9.1&zeit=.4&wetter=0&dorfheute=1) | Vom Fahrbahnrand zum hohen Saum gehen und zurückblicken. Für den Bildvergleich mit nah-block zusätzlich `&kamera=688,60.8,-680,684,61.5,-705`. |
| [Brandwand 114](http://127.0.0.1:4200/?region=oental&absetzen=1888.79,1049.05,88.46&zeit=.4&wetter=0&dorfheute=1) | Von der freien Tür zur gemeinsamen Wand gehen. Beim Zurückweichen über 10 und 23 m auf wandernde Bruchkanten achten. |
| [Stadel 820](http://127.0.0.1:4200/?region=oental&absetzen=795.14,108.80,-113.47&zeit=.4&wetter=0&dorfheute=1) | Die Rastmarke gehört zur Fußgängertür. Die zwei Tennentore und den Boden vor allen drei Öffnungen prüfen. |

Für die unveränderte Referenz [ort-0 · Werkstatthof](http://127.0.0.1:4200/?region=oental&absetzen=696.3,-656.8,0&zeit=.4&dorfheute=1) die bisherige Kamera beibehalten. Die Leitung prüft Bildpaare bei 1536 × 1024, Übergänge in Bewegung und das M1-Budget an ort-0 bis ort-3. Ziel bei 1536 × 864 sind im Mittel höchstens 17,0 ms, p95 unter 20 ms, höchstens 3,4 Mio. Dreiecke und 480 Zeichenaufrufe. Hier liegen ausschließlich Daten- und Geometrieprüfungen in Node vor.

### Aufbau und Annahmen

- **Kalk und Verfall.** Der alte Farbpass überdeckte den Putzscan und setzte die Normale auf die glatte Wand zurück. Die generierten Wandfelder lesen nun dieselben zwei Kalkscans mit ihren Normalen wie die Halle. Die Farbe variiert nach Hauslage zwischen Warmgrau und Sand. Das vorhandene Aufmaß hat Vorrang. Die alte Schuppenschicht entfällt auf diesen Flächen. Spritzwasser folgt der Geländehöhe, Algen bleiben auf den untersten 15 cm des Sockels. Bei alten Höfen endet der 34 cm hohe Sockel unter dem verputzten Wohnteil. Holz und Stallmauerwerk behalten ihre Schichten.
- **Schäden.** Ein Wasserlauf zieht vom Leck nach unten. Stellen unter Fensterbänken, an Sturzecken, Traufe und Wandfuß sind Kandidaten für abgelösten Putz. Ein Setzriss beginnt an einer Öffnungsecke und endet vor dem nächsten Durchbruch. Die Ursachen sind gestalterische Annahmen gemäß [ADR-0017](adr/0017-verfall-erzaehlt-zeit-flut-und-bewohnung.md). Eine Feuchte- oder Tragwerksrechnung findet hier nicht statt. Die [Dorfwerte](../content/dorfheute.json) begrenzen je Wand die Zahl der Schollen auf 1, 2 oder 4. In der alten Verfallsstufe 2 haben 19 % der Saatwerte Anspruch auf die höchste Dichte. Im Bestand sind es 269 von 2.007 Hauptkörpern mit der neuen Regel. Selbst mit allen 137 Ruinen zusätzlich ergibt das höchstens 20,3 %. Die vier Zustandszahlen für die Hauptkörper bleiben gegenüber Runde 16 bei 203, 411, 1.268 und 137. Ohne Dorfmodus sind es 25, 766, 1.081 und 147.
- **Nah und fern.** Acht gemeinsame Konturen mit je 32 Radien. Die Hauskachel trägt Mittelpunkt und Maßstab in den Wandkoordinaten. Ein gemeinsames Netz für maximal 192 Stellen bildet den bis 6 mm tiefen Abtrag mit Boden und Seitenflächen. Die Tiefe geht zwischen 10 und 23 m auf null zurück. Die Fernzeichnung berechnet Farbe und Normale mit denselben Radien im Hausmaterial. Es gibt keine eigene Textur oder zusätzliche Fernzeichnung je Haus. Bei Überlauf verkürzt sich die Schnittweite, damit die Wand geschlossen bleibt. Abgewandte Flächen entfallen mit 1 m Kameravorrat. Das bestehende gestaffelte Kachelbudget gilt weiter. Block 1709 behält seine eigenständige Mittelfassung mit bereits geschnittener Blockhaut und eigenen Ranken.
- **Öffnungen.** Setzungen nach Auftrag sind 1,10 × 1,35 m mit 0,90 m Brüstung, 0,18 m Laibung und Fensterbank. Haustüren sind 1,00 × 2,10 m groß. Bei 41 von 1.690 angepassten Türen begrenzen niedrige Traufen die lichte Höhe auf 2,02 bis unter 2,10 m. Mindestens 16 cm für den Sturz sind eine konstruktive Setzung. Fensterachsen, Balkonwangen, Läden, Innenrücksprünge, Einstiege, Ranken und die Standortabfrage verwenden das geänderte Aufmaß. Der Test zählt 36.056 Regelfenster. Eigene Profilmaße und Tore bleiben vorrangig. Am Holzhaus 506 betrifft der sichtbare Eingriff den Bewuchs. Die separat gebauten Orte Wirtshaus, Milbinger Hof, Putzhaus und Torfstadel behalten ihre Baupfade.
- **Zugang.** 169 Türen wechseln von einer blockierten Wand auf eine freie. Bei neun weiteren Antritten genügt die Übereinstimmung der Kollision mit den gezeichneten LoD2-Teilkörpern. Die einfacheren OSM-Umrisse bleiben für die Ortszuordnung erhalten. Die Bäume werden vor den Häusern gesetzt. Deshalb hält die Aussaat auch mögliche Eingänge in der Mitte geeigneter Wandabschnitte frei. Im Vergleichslauf entfallen 97 von 70.556 Bäumen. Der Objektbestand im 25-m-Kreis um die Hofmitte ist bytegleich. Die Prüfung umfasst die Schulterpositionen 0,42, 0,72 und 1,02 m vor der Tür, mit Bäumen und Straßenresten aus der Ortsprobe. Geschlossene Häuser bleiben massiv.
- **Bewuchs.** Die flächige Efeuauflage am Holz entfällt. Ranken nutzen den vorhandenen Wuchs entlang der freien Wand, die gewölbte Blattform der Halle und 30 % rückseitigen Himmelslichtanteil als Setzung. Die Hofbirke behält ihre eigene Geometrie. Die Sichtprüfung fasst Blätter und Triebe in Gruppen zu 16 zusammen.
- **Rasen.** Als Dorfbereich gelten Siedlungsflächen und angrenzende Wiesen bis 16 m. Die abgenommenen Werte bleiben bei 800, 267 und 67 Halmen je m² sowie 6 bis 24 cm Höhe. Drei wandernde Instanzpuffer nutzen 37-cm-Stücke, Wind, Regenlast und die bestehende Freistellung der Kamerasicht. Die alte Graskarte weicht erst beim Aufbau des jeweiligen Stücks. Maximal vier Gruppen zu 8 × 8 Stücken je Bild, Fristprüfung nach jeder Gruppe bei 0,75 ms und Einblendung über zwölf Bilder sind Setzungen. Die Standebene folgt neun Geländepunkten mit 3 mm Einstand. Die Stichprobe prüft maximal 1 cm Luft an den Fußkanten. Weg, Trittspur, Bach und der 1,65 m tiefe Antritt bleiben frei.

| Standort der Geländeprobe | Halme nah | mittel | fern |
|---|---:|---:|---:|
| Vor 1709 | 73.959 | 24.649 | 6.173 |
| ort-1 | 46.211 | 15.418 | 3.853 |
| ort-2 | 74.894 | 24.972 | 6.245 |
| ort-3 | 41.389 | 13.797 | 3.431 |

Jeweils 729 Rasterzellen auf 99,8001 m² einschließlich gesperrter Flächen. Die Spalten zählen die drei möglichen Detailstufen einzeln, vor der späten Türfreihaltung.

### Geometriekosten

[Alle 2.020 Häuser als CSV](DORFHEUTE_HAEUSER.csv) mit Hausnummer, Dreiecken, beteiligten Netzen und Aufteilung. Vergleich des früheren und aktuellen Generators mit `dorfheute=1`, Haus für Haus mit `blockputz` und der Wegfreihaltung der [Ortsprobe](../tests/dorfmuster.test.ts). Angegeben ist der vollständige Bestand vor Kameraauswahl, Reichweiten und Puffergrenzen, einschließlich aller erzeugbaren Pfannen und aller Nahschnitte. Pro Haus zählen Körper, Feinteile soweit vorhanden und jeder belegte Instanzpuffer einmal. Netze teilen sich viele Häuser. Aus der Summe lässt sich keine Aufrufzahl pro Bild ableiten. Ausgenommen sind Schattenpässe, Gelände, Rasen und die nachgelagerten Szenenschichten.

| Haus | Dreiecke R16 | R17 | Netze R16 | R17 |
|---|---:|---:|---:|---:|
| 1057 | 170.137 | 183.142 | 5 | 6 |
| 506 | 53.793 | 64.643 | 6 | 6 |
| 508 | 129.252 | 133.959 | 5 | 6 |
| 1871 | 3.274 | 7.836 | 4 | 5 |
| 1709 | 51.450 | 47.966 | 10 | 10 |
| 114 | 143.871 | 147.039 | 5 | 6 |
| 820 | 280.955 | 281.359 | 5 | 6 |
| 1684 im Generator | 56.434 | 56.434 | 7 | 7 |

Der reguläre Betrieb ersetzt 1684 durch das Hallenmodell. Dessen Nahstufe einschließlich Schattenhülle hat in beiden Ständen 247.455 Dreiecke in 49 Netzen. [Hallenprobe](../tests/musterhaus.test.ts), [Wiesenprobe](../tests/dorfwiese.test.ts), [Hausbestand](../tests/dorfheute.test.ts) und [Shaderprobe](../tests/hausspar.test.ts) prüfen feste Prüfsummen aus Runde 16 für die Hallenpuffer, den Hofbestand mit Wurzelkarte, die Generatorhalle und die Hauspuffer sowie den Hausshader ohne Schalter. [Öffnungsprobe](../tests/dorfoeffnung.test.ts) und [Kalkprobe](../tests/dorfkalk.test.ts) prüfen unter anderem Laibungstiefen und die gemeinsame Schnittkontur. Die Prüfungen können Bildgleichheit, fließende Übergänge und Bildzeit im Spiel nicht belegen.

## Spielrunde 15 · Proportionen der Halle 1684

27.12.2026. Nur im Œntal mit `dorfheute=1`. Maßgeblich sind Flos [Zielbild](bilder/zielbild/d1621-dorf.png) und die Bildmaße der Leitung. Die [Hallenprobe](../tests/musterhaus.test.ts) projiziert die Modellpunkte mit 55° vertikalem Bildwinkel und 0,32 rad Neigung bei 1536 × 1024. Die Hauskollision hinter der Figur verkürzt den Kameraarm von 6 auf 4,23036 m. Die Bildwerte der Leitung und die Projektion des alten Modells sind separat aufgeführt. Die Messung im Bild kann Rahmen und verdeckte Kanten einschließen. Gerechnet wird an der oberen und linken Öffnungskante, bis zur Rinnenoberkante in derselben Bildspalte und bei Brettern und Tonne über alle projizierten Netzecken. Die Schließung reicht bis zur Dichtung, bezogen auf die linke Torhöhe.

| Teil in px | Ziel | R14 Bild der Leitung | R14 Projektion | R15 Projektion |
|---|---:|---:|---:|---:|
| Torbreite | 235 | 215 | 200,6 | 234,7 |
| Traufe bis Torsturz | 80 | 105 | 106,1 | 77,5 |
| Sturz bis Schwelle links | 185 | 160 | 149,1 | 181,0 |
| Rolltor zugezogen | 45 % | 45 % | 47,7 % | 45,1 % |
| Fenster links | 72 × 98 | 44 × 67 | 48,6 × 67,7 | 70,4 × 98,7 |
| Bretter | 83 × 90 | 63 × 80 | 75,1 × 81,2 | 85,3 × 90,0 |
| Traufe bis Fenster | 55 | 90 | 98,2 | 54,6 |
| Wassertonne | 47 × 72 | 26 × 50 | 28,6 × 53,2 | 33,8 × 54,2 |
| Hausecke bis Fenster | 60 | 80 | 77,3 | 59,7 |

**Setzungen und Grenzen.** [Maße](../content/dorfheute.json) in Metern. Die Bildvorgaben geben bei festem Haus und gleicher Kamera den Ausschlag gegenüber den Richtmaßen. Das Tor misst licht im Mauerwerk 3,00 × 2,77 m. Der Werkstattboden liegt 9 cm tiefer als vorher und 1 cm über dem Hof. Der Anlauf fällt zum Gelände ab. Der Sturzträger über dem Wickelkasten hat 18 cm Auflager je Seite. Das ist eine konstruktive Annahme ohne statischen Nachweis. Fünf Lamellen, 38 mm breiter dunkler Blechrahmen, keine Metallschwelle. Alle drei Frontöffnungen messen 1,30 × 1,67 m bei 1,30 m Brüstung über dem abgesenkten Boden. Die fünf schrägen Bretter greifen je Seite 9,3 bis 11,6 cm über das lichte Maß zwischen den Anschlaghölzern. Die Fenster an den übrigen Wänden behalten ihr Maß. Ranken sitzen am Pfeiler, Risse und Ausbrüche an den neuen Ecken. Die Zufahrt weitet sich nur am Tor. Rasen und Putzfarben bleiben erhalten.

**Ausnahme Tonne.** Der alte Scan maß an den beiden Achsen 48,8 und 48,5 cm bei schon 88 cm Höhe. Die Vorgabe Ø 58 cm × 88 cm und die Lage unter dem Fallrohr haben Vorrang. Dort verfehlt das Fass das Bildmaß um 28 % in der Breite und 25 % in der Höhe. Der Test prüft die Hülle sowie 200 l Nennvolumen mit 5 l Toleranz aus dem Wassernetz und einer Zylindernäherung für den Freibord.

**Zugang.** Werkbank 88 cm über dem durchgehenden Boden, Regale links und rechts. 45 Strahlen prüfen den Raumabschluss. Unter der Dichtung bleiben 1,56 m frei. Die 1,80 m große Figur kann nur geduckt eintreten. [Ortsprobe](#im-spiel-prüfen) mit zusätzlichem `&schleichen=1` für die vorhandene Duckbewegung, B halten und mit WASD gehen. Die Kollision fasst die Einrichtung ab 99 cm Tiefe zu einer Sperrfläche zusammen. Der Laufboden bleibt das Gelände, die Schuhe können daher 1 cm in die Platte eintauchen. Die [Bestandsprobe](../tests/dorfheute.test.ts) prüft Torachse, Durchlass, Schulterabstand, Aufrichten und Sturzhöhe. Ein separater Vergleich gegen Runde 14 über Geometrieattribute, Indizes und Zubehörgruppen ergab identische Daten ohne Schalter für 2.020 Häuser und mit Schalter für alle 2.019 übrigen Häuser.

**Geometrie einschließlich Schattenhülle.** Nah 248.337 → 247.119 Dreiecke bei 49 Netzen, mittel 147.270 → 146.108 bei 30, weit 119.274 → 118.112 bei 27. Die separate Fernhülle ohne Zubehörpuffer enthält 2.256 statt 2.292 Dreiecke. Tatsächliche Zeichenaufrufe, Bildzeiten, Bildvergleich, Stufenwechsel und Durchgang in Bewegung prüft die Leitung.

## Spielrunde 14 · Rasen am Werkstatthof

Stand 27.12.2026. Nur mit `dorfheute=1`. Maßstab sind [Zielbild](bilder/zielbild/d1621-dorf.png) und die Aufnahmen der Leitung in `.cache/bilder/dorf/r13/`. Wand, Sockel, Öffnungen, Tor, Holzstoß und Weg bleiben unverändert.

| Punkt | Stand im Modell | Ursache und Änderung |
|---|---|---|
| 1 · Dichte | Behoben | Die 6.145 Fünferbüschel aus Runde 13 dünnten schon bei 5 m aus. Jetzt tragen 1.920 [Rasenstücke](../src/world/dorfrasen.ts) 72.335 gültige Wurzeln im gesamten Werkstatthof. Vier Grundrisse mit Drehung und Spiegelung, 37 cm Kantenlänge, höchstens 60 / 18 / 4 Halme zu 5 / 3 / 1 Dreiecken. Die Kamera wählt die Stücke aus. Zwischen 6–8 und 12–16 m wechseln die [Stufen](../src/scenes/Rasenstufen.ts) über die Halmhöhe, von 34–40 m übernehmen die Wiesenringe. |
| 2 · Form | Behoben | Die bisherige gemeinsame Wurzel je Büschel ließ viel Boden zwischen den Gruppen frei. Die Halme haben eigene Füße, Biegerichtungen und Höhen von 6–18 cm. Wuchs und Trittlücken erhalten getrennte Saat auf 0,5 / 1,25 / 3 m. Rund 10,2 % der Hofstichprobe liegen in Lücken mit Dichte unter 0,5. 48 Scanrosetten plus 42 Klee- und Doldenpflanzen auf geschätzt 184,85 m² ergeben 0,49 Kräuter je m². Die 242 hohen Grashorste bleiben erhalten. |
| 3 · Licht | Teilweise | Bei geringer Blattdeckung bestimmt der Bodenscan den Sonnenrand. Der Scan bleibt erhalten. Die Halme erhalten einen dunklen Fuß, gelbgrüne Spitzen, eine zur Geländeneigung gemischte Normale und Durchlicht aus dem direkten Sonnenanteil. Die Prüfung des Sonnenrands und des sRGB-Mittels bei x 77–645, y 737–1003 gegen 41 / 40 / 21 steht aus. |
| 4 · Laub | Behoben | Die gefalteten Rauten bestanden aus vier Dreiecken. 470 [Blätter](../src/scenes/Mustergarten.ts) haben jetzt acht Dreiecke, einen gewölbten Mittelnerv und einen um 1 mm eingesenkten Stiel. Die [Hallenprobe](../tests/musterhaus.test.ts) prüft Wölbung, Normalen und Bodenkontakt. |

**Nachtrag der Leitung, 27.12.2026.** Am Bild gegen das Zielbild nachgestellt, sechs Varianten bei gleicher Kamera. Halme je m² jetzt rund 797 / 266 / 67, Höhe 6–24 cm, Blattbreite 7,6 mm mit 1,9- und 4-facher Verbreiterung, 144.786 Halme im Hof. Halmfuß mit halber statt einem Zehntel der Spitzenhelligkeit, weil die dunklen Füße auf Abstand als schwarze Punkte standen. Projizierte Deckung bei 2 / 5 / 10 m: 36,9 / 59,0 / 71,4 %. Die folgenden Zahlen gelten für den Stand davor.

**Rechenprobe.** Der [Wiesentest](../tests/dorfwiese.test.ts) zählt auf denselben 30 m² mit Lücken 396,8 / 119,7 / 26,7 Halme je m² für die drei reinen Stufen. Alle Fußmitten sitzen 3 mm im Gelände, beide Fußkanten liegen höchstens 2,5 mm darüber. Im Umkreis von 20 cm um den Absetzpunkt stehen 58 Halme mit im Mittel 8,5 cm Höhe. Die perspektivische Projektion aus 1,70 m Augenhöhe ergibt für 2 / 5 / 10 m horizontalen Abstand 24,1 / 42,9 / 49,8 % Deckung. Sie zählt die überdeckte Bildfläche eines 3 × 1 m großen Bodenfensters auf ebener Unterlage bei Windstille, ohne Kräuter und ohne doppelte Zählung überlappender Dreiecke.

**Setzungen.** Die 9,5 mm breiten Blattstreifen vertreten auch benachbarte Triebe. Die Breite steigt mit der Entfernung auf das 2- und 4,5-Fache. Diese Verbreiterung und der Höhenwechsel sparen Geometrie. Die Biegung ist quadratisch angenähert, der Wind folgt der vorhandenen Windlast mit maximal 0,352/m mal dem Quadrat der Höhe. Verdeckung und Durchlicht sind Farbannahmen. Die Halme empfangen Schatten und werfen keine eigenen in die Karte. Bewegung, Kollision und spielwirksame Deckung bleiben unverändert.

**Offene Spielprüfung.** [ort-0 und nah-tor](#im-spiel-prüfen) sowie die Fahrt über die Stufengrenzen. Bei der Testkamera des Wiesentests ergeben die drei Rasenpuffer vor Rasterung zusammen 149.732 Dreiecke. Das ist eine Teilzählung. Für das ganze Bild gelten laut Leitung bis 3,4 Mio. Dreiecke, bis 17,0 ms Median, p95 unter 20 ms und bis 3,0 ms für die Grasgruppe im Vergleich mit `&dorfmess=gras`. Bildzeiten, tatsächliche Zeichenaufrufe und Bildvergleich prüft die Leitung.

## Spielrunde 13 · Rasen und Kosten am Dorfplatz

Stand 27.12.2026. Grundlage sind [Flos Zielbild](bilder/zielbild/d1621-dorf.png), die Aufnahmen der Leitung unter `.cache/bilder/dorf/r12/` und ihre Messreihe. „Behoben“ bezeichnet die geprüfte Änderung am Modell oder Material. Der Bildvergleich, die Fahrt über die Stufengrenzen und die Bildzeiten liegen bei der Leitung.

| Punkt | Stand | Ursache und Änderung |
|---|---|---|
| 1 · Rasenform | Behoben | Die kurzen Scanpflanzen lagen breit über der Erde und ihre Höhe hing fast nur vom Einzelwurf ab. [Standort und Wuchs](../src/world/dorfwiese.ts) koppeln jetzt Höhe und Dichte über weiches Rauschen auf 0,5, 1,25 und 3 m. Im [Geländetest](../tests/dorfwiese.test.ts) stehen 6.145 Büschel mit je fünf gebogenen Halmen von 6–15 cm, 670 Kräuter und 242 hohe Horste. 47 zusätzliche Kiesel liegen in lichten Stellen. Keine Änderung der begehbaren Oberfläche oder der Spieldeckung. |
| 2 · Farbe und Licht | Teilweise | Der Scan lieferte den Farbverlauf bis zur Spitze, im Sonnenstreifen fehlte die stehende Blattschicht. Der Bodenton aus Runde 12 bleibt. Die Halme haben dunkle Füße und hellere gelbgrüne Spitzen. Nur direktes Licht erhält den Gegenlichtanteil. Die Feldprobe prüft Wuchs um die Füße und am Hang. Mittelwert und Sonnenrand sind offen. |
| 3 · Rasenkosten | Teilweise | Die kurze Scanwiese überlagerte Graskarten und nutzte in der Nähe drei Materialproben. [Halmstreifen](../src/scenes/Dorfgras.ts) brauchen je Stufe einen Instanzpuffer ohne Texturen und ohne Schattenwurf. Von 5 bis 7 m übernehmen drei breitere Halme, von 11 bis 14 m die Wiesenringe. Im Kern entfallen die nahen Graskarten und bei voller Hofdeckung doppelte Bodenproben. Die gescannten Kräuter und hohen Horste bleiben eigene Instanzgruppen. Ziel von 1,0 ms offen. |
| 4 · Weitere Kosten | Teilweise | Das Arbeitslicht ging auch in die Lichtrechnung des Geländes und der Pflanzen ein. Jetzt erhalten es nur Hallenmaterialien innerhalb der Reichweite. Gleichartige Modellteile teilen ein Netz, fünf Dorfpuffer zwei Materialien. Je eine Hülle für 1684 und 1709 liegt auf der Sonnenebene. Die Hallenprobe fand keinen zweiten Werfer. Bauteile unter 15 cm längster Achse, Schollen und Schutt entfallen als einzelne Werfer. Die restlichen 1,7 ms aus Runde 12 sind keiner Ursache sicher zugeordnet. |
| 5 · Putz, Tor und Sockel | Teilweise | Der Himmelsanteil verschob Unterputz und Blech ins Blaue. Linearer Unterputzton 0,567 / 0,401 / 0,242 und Torfaktoren 1,209 / 0,926 / 0,646 nach Vorgabe. Der Sockel wurde doppelt grün abgetönt. Jetzt liegt die Algenmaske nur in den unteren 15 cm ab Gelände. Die Ziegel wiederholten sich im Scan. Schnitt, Höhe, Farbe und Normalen verwenden gemeinsam einen gedrehten und gespiegelten verputzten Ausschnitt. Freies Mauerwerk bleibt an je einer Schadstelle von Halle und Block. Sockelhelligkeit und mögliche Spiegelmuster prüfen. |
| 6 · Fenster | Behoben | Dunkles Außenprofil und schwach deckende Leisten in der Laibung. Blendrahmen, Flügel und Glasleisten erhalten denselben [cremefarbenen Anstrich](../tests/musterlicht.test.ts) mit 91 % Deckkraft. Glas und Laibungstiefe bleiben erhalten. |

**Setzungen und Grenzen.** Das 15-cm-Raster, 8 mm Blattbreite und die Biegung der Streifen sind Näherungen für Büschel. Die Wurzel steckt 2 mm im Gelände. Die Windlast wirkt wie bisher mit einem seitlichen Versatz von maximal 0,352/m mal dem Quadrat der Höhe. Die Fernstufe fasst Blattflächen zusammen. Unter voller Grasdeckung genügen vier Schichten über 25 mm Bodenrelief mit drei Halbierungen. Das begrenzt das letzte Suchintervall auf 0,79 mm. Die Werkbankleuchte behält 3,8 cd, eine Reichweite von 1,78 m und die Entfernungsdämpfung von Three. Für die günstigere lokale Rechnung entfällt ihr Streulicht auf hallenfremden Objekten bis 28,4 cm vor der Torwand. Zementton, Feuchte und Cremelack sind Setzungen. Die Scans bleiben unverändert.

**Vergleich am M1.** Die Leitung meldete für Runde 12 bei 1536 × 864 ohne Dorf 10,7 ms, mit Dorf 15,8 ms und p95 16,7 ms. Ohne Gras waren es 13,8 ms, ohne Putzparallaxe 15,6 ms, ohne Ranken 15,5 ms, ohne Dach 15,6 ms und ohne Block 15,4 ms. Die Differenzen der Einzelproben können sich überschneiden. Für Runde 13 gelten insgesamt höchstens 13,7 ms Median, p95 bis 20 ms und maximal 3 Mio. Dreiecke.

Am [gleichen Ort](#im-spiel-prüfen) die fünf [bisherigen Gegenläufe](#gegenläufe-für-die-leitung) und zwei weitere einzeln aufrufen. `&dorfmess=halle` belässt 1684 in der Fernfassung. `&dorfmess=kleinteile` lässt die fünf Zubehörpuffer sowie Holzstoß, Tonne, Beet, Kies am Haus, Kisten und Werkzeuge weg. Dachpfannen, gesonderter Wohnblock und Wiese bleiben aktiv. Beide Angaben brauchen `dorfheute=1`.

Die Nahstufe der Hofwiese enthält vor Sichtauswahl 95.916 Dreiecke einschließlich Streu, die leichte 53.425 ohne Streu. Die [Hallenprobe](../tests/musterhaus.test.ts) zählt mit Schattenhülle nah, mittel und weit 246.457 / 145.390 / 119.274 Dreiecke in 49 / 30 / 27 Netzen gegenüber 56 / 32 / 29 Netzen in Runde 12. Zeichenaufrufe und Dreiecke des gesamten Bildes bleiben ungemessen.

**Geänderte Dateien in Runde 13**

- `content/dorfheute.json`, `src/data/schema.ts` und `src/_INDEX.md`.
- Unter `src/scenes/` die Dateien `Bergwiese.tsx`, `Blockputz.ts`, `Dorfblock.ts`, `Dorfgras.ts`, `Dorfpfannen.ts`, `Dorfteile.tsx`, `Musterbau.ts`, `Musterhalle.tsx`, `Musterhaus.ts`, `Musterstufen.ts`, `Musterwand.ts`, `Musterwerkstatt.ts`, `Putzrelief.ts`, `RegionsSzene.tsx` und `sichtweiten.ts`.
- Unter `src/world/` die Dateien `bodenmaterial.ts`, `bodenpom.ts`, `dorfheute.ts`, `dorfwiese.ts` und `putzbruch.ts`.
- Unter `tests/` das Register und die Testdateien zu dorfboden, dorfheute, dorfmuster, dorfwiese, musterhaus und musterlicht. Unter `docs/` dieser Bericht und die gemeinsame Ledgerzeile D1635 in `_INDEX.md`.

## Spielrunde 12 · Putz, Gras und fünf Gegenläufe

Stand 27.12.2026. Grundlage sind [Flos Zielbild](bilder/zielbild/d1621-dorf.png), die Aufnahmen unter `.cache/bilder/dorf/r11/` und die Messwerte der Leitung. „Behoben“ gilt für den geprüften Code und die Geometrie. Die Leitung prüft Bildwirkung, Bewegung und Kosten am [gleichen Ort](#im-spiel-prüfen).

| Punkt | Stand | Ursache und Änderung |
|---|---|---|
| 1 · Wandfarbe | Behoben | Die beiden Schattenproben im Spiel ergaben im Mittel sRGB 121/122/123,5 gegenüber 123,5/109/92 im Ziel. Der [Oberputz](../src/scenes/Putzrelief.ts) von 1684 und 1709 erhält den Quotienten nach Linearisierung bei gleichem Helligkeitswert Y. Flecken und Körnung bleiben erhalten. Warmgrauer Unterputz als Setzung. [Materialprobe](../tests/musterlicht.test.ts) mit Y = 0,6533 gegenüber 0,6482 in Runde 11 für das Prüffeld der Rückstrahlung. |
| 2 · Abplatzung | Behoben | Die Suche folgte kurzen Höhensprüngen, zwei breite Randzonen zeichneten die Kontur nach. Der [Schnitt](../src/world/putzbruch.ts) bevorzugt zusammenhängende Bögen und reicht von der Traufe bis auf 20 cm an die linke Torecke. Eine Schattenkante, maximal 11 mm Randbreite und zwei haftende Schollen in Putzfarbe je Ausbruch. Das sandige Korn hat als Setzung 62 cm Kachelbreite. |
| 3 · Senkrechte Linien | Behoben | Die Fuge in `worn_plaster_wall` um Spalte 710 von 1024 wiederholte sich auf der Wand. Der andere Scan übernimmt dort weich Farbe, Normale und Materialwerte. Die Geometrie verwendet dieselbe Maske für die Höhe. |
| 4 · Gras | Teilweise | 8 von 10 Normalen des nahen Bermuda-Netzes zeigen nach unten. Die beidseitige Beleuchtung orientiert sich jetzt an der oberen Hülle des Grasstocks. Ob damit alle Sicheln verschwinden, bleibt offen. Boden und Halme teilen sich die Farbkorrektur für 29/36/17 auf 41/40/21. Die [Feldprobe](../tests/dorfwiese.test.ts) zählt 6.620 schmalere kurze Gräser von 5–12 cm, 670 Kräuter und 242 höhere Horste. Am Hallensockel kommen 220 mögliche Wuchsstellen mit eigener Saat hinzu. |
| 5 · Schutt und Ranken | Behoben | Helle flache Stücke lagen über die Torbreite verteilt. Geschlossene vier- bis sechseckige Brocken liegen jetzt gehäuft vor der Rampe, halb im Boden. Die dunklen spitzen Blätter an Halle und Block erhalten rundere Spreiten, mittleres Grün und [Streulicht](../src/scenes/Dorflaub.ts). |
| 6 · Kosten | Teilweise | Lange Strahlsuche, gleichzeitig gezeichnete Grasstufen und doppelte Kartenabrufe waren mögliche Kostentreiber. Kein zusätzlicher Schattenpass der Scanwiese gefunden. Der größte Beitrag und die Einhaltung der Grenzen sind offen. |

**Physikalische Näherungen.** Der [Schutttest](../tests/putzbruch.test.ts) prüft Volumen und Bodenkontakt. Für zusammengebackene Stücke sind mittig 12–18 mm Dicke gesetzt, für Feinmaterial 3 mm. Wie bisher bleiben 6,5 % des gelösten Volumens vor Ort. Die Verteilung nach Räumen und Verwitterung ersetzt eine Fall- und Transportrechnung. Die Blattbeleuchtung nähert die Streuung an dünnem Gewebe an. Für Ranken stammen 30 % des diffusen Himmelslichts von der Gegenseite. Die direkte Sonne und ihre Schatten bleiben erhalten. Einzelne Grashalme empfangen Schatten und werfen aus Kostengründen keine eigenen in die Schattenkarte.

### Gegenläufe für die Leitung

Die Leitung meldet für Runde 11 am Dorfplatz ohne Dorf 10,7/10,8 ms Median, 11,8/12,0 ms p95, 349 Aufrufe und 2,11 Mio. Dreiecke. Mit Dorf waren es 16,0/16,1 ms, 16,8/17,4 ms, 431 Aufrufe und 2,91 Mio. Dreiecke. Der Median lag um 5,3 ms höher. Die Grenzen für Runde 12 sind +2,5 ms, 20 ms p95 und 3 Mio. Dreiecke.

[Ort-0](http://127.0.0.1:4200/?region=oental&absetzen=696.3,-656.8,0&zeit=.4&dorfheute=1) jeweils neu laden. Erst ohne Dorf, dann mit Dorf und anschließend je einen Zusatz messen. Ohne `dorfheute=1` ist `dorfmess` wirkungslos. Die Differenzen können sich überschneiden.

| Zusatz | Entfällt im Gegenlauf | Bleibt erhalten |
|---|---|---|
| `&dorfmess=gras` | Hofscan am Boden, zusätzliche Gräser und Streu, Wiesensaum am Block | Grundwiese |
| `&dorfmess=putzpom` | Parallaxe und Selbstschatten des Dorfputzes | Farb- und Normalenkarten, echte Ausbrüche, Bodenrelief |
| `&dorfmess=ranken` | Dorfkletterpflanzen samt zugehöriger Kontaktverdunklung am Block | Sträucher und Lage der Putzschäden |
| `&dorfmess=dach` | Hallendachaufbau samt Solar und Rinne, instanzierte Dorfpfannen | Geschlossene Schalung und Blockdach |
| `&dorfmess=block` | Sonderausbau von 1709 | Geschlossene Standardhülle und Wiesensaum |

Am gemischten Oberputz liegen die rechnerischen Obergrenzen für Materialzugriffe je Bildpunkt bei 6 Grundproben, 2 × 20 Höhenproben und 2 × 4 Sonnenproben, zusammen 54 gegenüber 74 in Runde 11. Die Strahlsuche läuft von 5 bis 8 m aus, der Selbstschatten von 3,5 bis 5 m. Ab 8 m bleiben höchstens sechs Grundproben, im Kern der ausgeblendeten Fuge drei. Die Rechnung umfasst weder Beleuchtung der Szene noch weitere Blockeffekte. Die übrigen markierten Dorfhäuser und der gescannte Hofboden begrenzen ihre Parallaxe ebenfalls auf 8 m.

Die Grasnetze wechseln von 6 bis 8 m auf eine leichtere Stufe und gehen von 9 bis 12 m an die Wiesenringe über. Drei Materialproben in der Nähe und eine in der leichten Stufe. Die statische Nahstufe vor Sichtauswahl umfasst 96.336 Dreiecke einschließlich Streu, die leichte 53.841 ohne Streu. Die Hallenprobe zählt einschließlich Schattenhülle 246.551 / 145.484 / 119.368 Dreiecke bei 56 / 32 / 29 Netzen, die Blockprobe 51.542 Dreiecke ohne Wiesensaum. Die Kosten des Gesamtbilds ergeben sich erst im Spiel.

**Geänderte Dateien in Runde 12**

- `content/dorfheute.json`, `src/data/schema.ts` und `src/_INDEX.md`.
- Unter `src/scenes/` die Dateien `Blockputz.ts`, `Dorfblock.ts`, `Dorfgras.ts`, `Dorflaub.ts`, `Dorfteile.tsx`, `Musterdach.ts`, `Mustergarten.ts`, `Musterstufen.ts`, `Musterwand.ts` und `Putzrelief.ts`.
- Unter `src/world/` die Dateien `bodenpom.ts`, `dorfboden.ts`, `dorfheute.ts`, `dorfwiese.ts`, `dorfwuchs.ts`, `grasteppich.ts`, `hausmaterial.ts`, `hauspom.ts`, `putzbruch.ts` und `terrain.ts`.
- Unter `tests/` das Register und die Testdateien zu dorfboden, dorfheute, dorfmuster, dorfwiese, hauspom, hausspar, musterhaus, musterlicht und putzbruch. Unter `docs/` dieser Bericht und der Eintrag D1635 in `_INDEX.md`.

## Spielrunde 11 · Aufnahmen von Putz und Wiese

Am 27.12.2026 für das Œntal mit `dorfheute=1`, Vorgabe aus. [Ort und Nahkameras](#im-spiel-prüfen) wie in Runde 10. Der Vergleich beruht auf Flos [Zielbild](bilder/zielbild/d1621-dorf.png), den gelieferten Bildern aus Runde 10 und der Lupe aus Runde 9. Die Einstufung „behoben“ bezieht sich auf den geprüften Aufbau. Bildwirkung, Bewegung und Bildzeiten der neuen Fassung prüft die Leitung.

| Punkt | Stand | Umsetzung und Nachweis |
|---|---|---|
| B1 | Behoben | [Boden](../src/world/dorfboden.ts) aus `leafy_grass` mit Farbe, Höhe, Normalen, Verdeckung und Rauheit. Eine Textur mit mehreren Ebenen teilt sich den bisherigen Platz der Felsnormalen. Der Saum läuft zum Torweg über 1,25 m aus. Die [Bodenprobe](../tests/dorfboden.test.ts) prüft drei neue Bildabrufe bei eingeschaltetem Schalter und null bei ausgeschaltetem. |
| B2 | Behoben | [Hofwiese](../src/world/dorfwiese.ts) mit Bermuda und zwei mittelhohen Grasarten. Gestaffeltes 18-cm-Raster, Drehung, Neigung und Größenfaktor 0,7–1,3 aus dem Seed. Die liegenden Zusatzhalme entfallen. Die Wiesenringe verwenden im Kern vier weitere aufrechte Bermuda-Ausschnitte. Die [Feldprobe](../tests/dorfwiese.test.ts) prüft 5–14 cm Höhe der kurzen Netze in beiden Stufen. Bei 2.765 von 2.765 im Kern berühren sich die Wuchshüllen mit mindestens einem Nachbarn. Ob zwischen den einzelnen Blättern Lücken sichtbar sind, zeigt erst das Spiel. |
| A1 | Behoben | Halle 1684 und Wohnblock 1709 mischen `damaged_plaster` und `worn_plaster_wall` über eine weiche Maske. Beide liefern Farbe, Normalen und Materialwerte. [Materialprobe](../tests/musterlicht.test.ts) mit linearer Rückstrahlung Y = 0,6482 im Prüffeld. Wiederholung und Farbwirkung bei Sonnenlicht am Ort prüfen. |
| A2 | Behoben | Der [Wandschnitt](../src/world/putzbruch.ts) sucht einen zusammenhängenden Höhenanstieg um den Schadensherd. Kante, Unterschnitt, haftende Schollen und Schutt bleiben Geometrie. Die [Strahlsuche](../src/scenes/Putzrelief.ts) nutzt dieselbe Höhenmischung, 7 mm Relieftiefe und vier Proben zur Sonne. Die Parallaxe läuft über 5–10 m aus. [Schnittprobe](../tests/putzbruch.test.ts) und [Kontaktprobe](../tests/musterhaus.test.ts) prüfen unter anderem Schuttvolumen und Auflager. |
| A3 | Behoben | Grauer Unterputz, je eine kleine Freilegung pro Gebäude. Die Ziegelfarbe stammt aus `red_brick_plaster_patch_02` mit 17 % der ursprünglichen Farbabweichung vom Helligkeitsverlauf und einem höhenabhängigen Mörtelanteil. Die Farbgrenze der Bruchkante ist wieder 1,17. Für die Ziegel wird nur die Farbkarte geladen, die Fugen bleiben geometrisch. |
| A4 | Teilweise | [Hauptspalt](../src/scenes/Musterwand.ts) mit zwei Seitenästen aus 38 verbundenen Abschnitten von der rechten Torecke bei 2,45 m bis zur Traufe bei 4,134 m. Breite von 8 auf 3 mm mit abgesetzten Rändern. Die Lesbarkeit auf 15 m bleibt zu prüfen. |
| A5 | Behoben | Am Tor und an den Fenstern der Halle sowie an Tür- und Fensteröffnungen des Blocks läuft der Putz in die Laibung. Der eigentliche Rahmen bleibt erhalten. [Ortsprobe](../tests/dorfmuster.test.ts) und Hallenprobe kontrollieren Öffnungen und Anschluss. |
| B3 | Behoben | 6.817 Scanpflanzen, darunter 830 Kräuter in Gruppen und 270 höhere Horste. Scharbockskraut, Löwenzahn, Sauerampfer und `weed_plant_02`. Nur Löwenzahnvariante e mit 2.080 Quelldreiecken. Größenprüfung einschließlich rosa Kleeblüten von 1–2 cm und Dolden von 6–10 cm. |
| B4 | Teilweise | Gedämpfte Farbtöne, Strohanteil aus der Wuchsrichtung, dunklere Wurzeln und verstärktes direktes Gegenlicht an den Spitzen. Die Pflanzen empfangen Schatten. Durchlicht wird angenähert, für einzelne Halme entfällt ein eigener Schattenpass. Den Anteil der Sonne unter den Kronen im Spiel prüfen. |
| B5 | Teilweise | [Instanznetze](../src/scenes/Dorfgras.ts) im Windfeld. Zwischen 10 und 14 m wechseln die beiden Stufen über komplementäre Bildpunkte. Ab 15 bis 21 m übernehmen die Wiesenringe, ohne beide Fernverfahren schon ab 14 bis 17 m. Alpha-Maske mit Kantenglättung, sechs Bildstufen mit weniger als 1,2 Prozentpunkten Deckungsabweichung je Atlasfeld im Test. Die Fahrt vor und zurück steht aus. |

### Maßstab und Aufbereitung

Die lokalen Wandaufnahmen haben kein verlässliches Aufmaß. Kantenlängen von 2,31 und 2,93 m für den Putz, 2,5 m für die Ziegelfarbe und 2 m bei 25 mm Relief für den Wiesenboden sind Setzungen. Die Bildhöhen sind relativ. Die Geometrie verwendet die auf 256 × 256 vorgefilterte Höhe derselben WebP-Karten, die der Shader mit 1024 × 1024 liest. Die Breite der Grasnetze steht für einen Stock samt Ausläufern. Die Wurzeln greifen 2 mm in die Geländeoberfläche. Neigung durch seitliche Verschiebung und Biegung aus dem Staudruck nähern elastisches Verhalten an. Spieldeckung, Wege und Kollision bleiben erhalten.

[Elf lokale CC0-Quellen und Aufbereitung](../assets/HERKUNFT.md#scans-für-werkstatthof-und-wohnblock-d1635-27122026) mit `node tools/dorfscans.mjs` und `tools/dorfpflanzen.mjs`. [Dateiprobe](../tests/dorfscans.test.ts) für die 17 Dateien unter `public/material/dorf11/` mit 4.972.536 Byte von 12.000.000. Alle 14 Netze sind mit dem Wurzelhals verbunden. Die Ladeprobe erfasst bei ausgeschaltetem Schalter keine Abrufe der neuen Dateien. Der Service Worker nimmt den Ordner vom Vorladen aus.

### C · Kosten offen

Die Leitung meldet für Runde 10 ohne Schalter einen Median von 13,1 / 11,3 ms und p95 von 22 / 13 ms. Mit Schalter waren es 16,5 / 15,3 ms und 34 / 17 ms bei 425 Aufrufen und 2,88 Mio. Dreiecken. Für Runde 11 gelten höchstens +2,5 ms im Median, p95 bis 20 ms und maximal 3 Mio. Dreiecke für das ganze Bild.

Die Hallenprobe zählt einschließlich Schattenhülle 245.141 / 146.174 / 120.058 Dreiecke bei 56 / 32 / 29 Netzen für nah, mittel und weit. Beim Block sind es 50.392 Dreiecke ohne Wiesensaum. Die Nahstufe der Hofwiese umfasst vor Sichtauswahl 95.352 Dreiecke inklusive Streu gegenüber 97.350 in Runde 10. Die vereinfachte Stufe hat 52.535 ohne Streu. Im Übergang können beide Stufen gleichzeitig gezeichnet werden. Die Sichtauswahl bündelt je 16 Instanzen. Bei unveränderter Kamera bleiben die Versionen der Instanzpuffer im Test gleich. Ursache der p95-Spitzen nicht gefunden. Gesamtzahl der Aufrufe und Dreiecke sowie die Zeiten für Runde 11 stehen aus.

**Prüfstand vom 27.12.2026.** Der zweite lokale Durchlauf der Aufbereitung lieferte alle 17 Dateien bytegleich. TypeScript und 19 Testdateien liefen durch. Die strenge Registerprüfung meldet 0 harte Befunde und 29 Warnungen zu Aktualität, Navigation und Routing. Das Ledger enthält keine doppelten IDs. GPU-Kompilierung, Bildvergleich und Messfahrt sind darin nicht enthalten.

**Geänderte Bereiche** sind die Dorfwerte in `content/dorfheute.json` und `src/data/schema.ts`, unter `src/world/` Bodenmaterial und Parallaxe, Bergwiese, Grasteppich, Dorfwiese, Wandaufmaß, Putzbruch und Terrain. Unter `src/scenes/` betreffen die Änderungen Bergwiese, Dorfgras, Block, Pfannenauswahl, Musterhalle und Putzrelief. Hinzu kommen `tools/musterprobe.ts`, die beiden Aufbereitungswerkzeuge, die abgeleiteten Dateien, `vite.config.ts`, `package.json`, die sieben verlinkten Tests, Herkunft und Register.

## Spielrunde 10 · Putz, Gras und Ruckler

Grundlage vom 27.12.2026 sind die Lupe `.cache/bilder/dorf/r9/lupe-zielbild-links-spiel-rechts.png`, die Nahbilder und Flos [Zielbild](bilder/zielbild/d1621-dorf.png). Die [Prüfadresse und Kameras](#im-spiel-prüfen) bleiben gleich. Die folgenden Statusangaben beziehen sich auf Code und Geometrietests. Bildwirkung und Zeiten der neuen Fassung wurden hier nicht geprüft.

| Punkt | Stand | Umsetzung und Grenze |
|---|---|---|
| A1 | Behoben | Halle 1684 und Wohnblock 1709 teilen den [Schichtaufbau](../src/world/putzbruch.ts). Der Anstrich belegt die äußeren 0,45 mm der 6 mm Oberputz. Der Unterputz reicht 13 mm bis zum Mörtel und 10 mm bis zum Stein. Drei tiefe Schäden je Bau. Versetzte Ziegel mit 11 mm breiten, 3 mm zurückliegenden Fugen. |
| A2 | Behoben | Ausgeschnittene Wandfelder, unterhöhlte Lippe, aufgebogene Schollen mit 3–15 mm Hub und gemeinsamer Haftkante. Am Block wirft das ganze Netz Schatten. An der Halle bilden zwei Dreiecke pro Scholle den Überstand in der Schattenhülle ab. Den Schatten in den kleinen Vertiefungen nähert dort eine örtliche Abdunklung an. |
| A3 | Teilweise | [Höhenkarte und Lichtweg](../src/scenes/Putzrelief.ts) mit 24 cm mittlerer Feldweite, 1,05–3,95 mm Stufen, 1–8 mm Rissen und gefilterter Flächendeckung. Strahlsuche aus [hauspom](../src/world/hauspom.ts) mit 8–24 Lagen und fünf Verfeinerungen. Auslauf von 5 bis 10 m in gefilterte Normalen. Vier Höhenproben zur Sonne. Die 15-m-Lesbarkeit der Sturzrisse braucht die Spielprobe. |
| A4 | Teilweise | Traufleck, Fallrohr, Fenster, Sturz, feuchter Fuß und Rankspuren. Am Block stehen benachbarte Triebe für frühere Haftstellen. Unter jedem Schaden folgen drei Auflager je Stück der Geländeoberfläche. Schuttvolumen aus der Abplatzung abzüglich haftender Schollen und vorstehender Steine. Setzung nach Räumen und Auswaschung sind 6,5 % verbliebenes Volumen, davon 14 % als flache Sand- und Staubablagerung. Vor dem Tor liegt es jenseits der Rampe. Keine Fall- oder Abtransportrechnung. |
| A5 | Teilweise | Putzkorn, Kellenzug, Kalk, Ablaufbahnen und Algen. Rost an den Nagelstellen, ausgefranste Brettenden und eine bleibende Mulde über mehrere Torprofile. Laibungen aus dem Bestand, Fensterrahmen rund 20 cm und Panzer rund 29 cm zurück. Die Einschlagkraft wird nicht simuliert. Streiflicht und Mooswirkung im Spiel prüfen. |
| A6 | Behoben | Beide Sockel nutzen die Putzkarte mit grauem Auftrag und feuchtem, grünlichem Fuß. |
| B1 | Teilweise | Kurze gekreuzte Halme und vorjähriger Filz im Nahbereich. Die gelben Horste der Blattkarten entfallen im Hofkern. 4–12 cm Bogenlänge der neuen niedrigen Halme in Ruhe. Ob alle Bodenlücken geschlossen wirken, bleibt zu prüfen. |
| B2 | Behoben | [Wiesenprobe](../tests/dorfwiese.test.ts) mit 1.643 Kurzgras-, 830 Kräuter- und 270 Hochgraszellen. Das entspricht 59,9 / 30,3 / 9,8 % der bewachsenen Zusatzzellen. Klee, Wegerich, Löwenzahn, Erdbeere. Dolden beider Netzstufen bei vollem Wuchs 7–9 cm. |
| B3 | Behoben | Am Torweg dünnt die Narbe über 1,25 m aus. 133 zusätzliche Stellen mit Kies oder Falllaub. |
| B4 | Teilweise | Dunklere Wurzeln und Durchlicht aus dem vorhandenen direkten Licht mit Schattenempfang. Keine aufgemalten Sonnenflecken. Ob die Kronen zu viel Licht abfangen, bleibt offen. |
| B5 | Teilweise | Instanznetze mit ortsfesten Wurzeln und bestehendem Wind. Das kurze Zusatznetz läuft über 9–16 m durch Verkleinern zum Wurzelpunkt aus, um die Geometriekosten in der Ferne zu begrenzen. Dies ist ein Darstellungsübergang. Grasfluss und Fernstufe bleiben erhalten. Fahrt in beide Richtungen prüfen. |

Die Schichtmaße sind an Flos Auftrag angelehnt. Weitere Zahlen sind [Setzungen](../content/dorfheute.json) oder Zählungen der [Schnittprobe](../tests/putzbruch.test.ts), [Hallenprobe](../tests/musterhaus.test.ts) und [Ortsprobe](../tests/dorfmuster.test.ts). Alle Änderungen betreffen die Darstellung mit `dorfheute=1`. Spieldeckung, Kollision und Türen bleiben erhalten.

### C · Ursache der p95-Spitzen nicht gefunden

Die Leitung meldet für Runde 9 am Dorfplatz ohne Mitte 11,7 / 12,4 ms und p95 14,6 / 16,2 ms bei 350 Aufrufen und 2,11 Mio. Dreiecken. Mit Mitte waren es 14,5 / 14,5 ms und p95 30,8 / 30,9 ms bei 418 Aufrufen und 2,80 Mio. Dreiecken. Die Grenze für Runde 10 liegt damit bei 459 Aufrufen, 3,08 Mio. Dreiecken und p95 höchstens 20 ms.

Die [Hauskacheln](../src/scenes/RegionsSzene.tsx) erhöhen beim Laden den gemeinsamen Stand. Bisher konnte auch eine ferne Kachel bis zu fünfmal je Sekunde den Neuaufbau der nahen Instanzpuffer auslösen. [Dorfteile](../src/scenes/Dorfteile.tsx) erkennt unveränderte Hausgruppen. Die [Sichtauswahl](../src/scenes/Dorfpfannen.ts) prüft am Hof alle sechs schattenlosen Puffer in Gruppen zu 16 Instanzen. Beim Schwenk bleibt der unveränderte Anfang erhalten. Die Ortsprobe prüft Pufferversionen, Bereich und Anzahl, einschließlich Kürzen ohne Upload. Im Test sind 18.208 Pfannen vor und 1.984 nach Sichtauswahl enthalten. Zeitliche Zuordnung zu langsamen Bildern, Schattenstufen und Stufenwechseln fehlt.

| Geometrie vor Sichtauswahl | Runde 9 | Runde 10 |
|---|---:|---:|
| Halle nah inklusive Hülle | 247.777 / 58 Netze | 248.224 / 57 Netze |
| Halle Mitte inklusive Hülle | 148.810 / 34 Netze | 149.257 / 33 Netze |
| Halle weit inklusive Hülle | 122.694 / 31 Netze | 123.141 / 30 Netze |
| Block mit Sträuchern ohne Wiesensaum | 46.189 | 50.970 |
| Zusätzliche Hofnarbe | 0 | 97.350 / 8 Netze |

Bei einer Hallenstufe summieren sich diese Änderungen rechnerisch auf +102.578 Dreiecke. Mehrfachpässe und Sichtauswahl sind darin unberücksichtigt. Den Vergleich der gesamten Szene mit und ohne Schalter, den Bildvergleich und die Fahrt übernimmt die Leitung.

## Spielrunde 9 · Werkstatthof nach Runde 8

Nur im Œntal mit `dorfheute=1`. [Adresse und Kameras](#im-spiel-prüfen) wie bisher. Die folgenden Befunde stammen aus den vier gelieferten Nahbildern in `.cache/bilder/dorf/r8/`. Das [Zielbild](bilder/zielbild/d1621-dorf.png) dient nur dem Vergleich. Die Angaben „behoben“ und „teilweise“ beschreiben ausschließlich den nachprüfbaren Aufbau. Für Runde 9 liegt hier kein Spielbild vor.

### Aufwand zuerst

Die Leitung gibt für Runde 8 bei 1536 × 864 am Dorfplatz ohne Schalter 10,9 ms, 350 Aufrufe und 2,11 Mio. Dreiecke an, mit Schalter 14,7 ms, 457 Aufrufe und 3,53 Mio. Dreiecke. Für Runde 9 gelten höchstens +2 ms, +60 Aufrufe und +600.000 Dreiecke gegenüber dem ausgeschalteten Zustand. **Offen bleibt die Messung der gesamten Szene.** Ein Netz kann mehrere Durchläufe haben oder vollständig verdeckt sein.

[Hallenprobe](../tests/musterhaus.test.ts) mit dem gepackten GLB und den instanzierten Dreiecken je Bauteil. Die Zählung verwendet den Stand vor und nach dem Umbau ohne Sichtprüfung. Die Hülle zählt auch im Hauptpass mit, obwohl sie dort weder Farbe noch Tiefe schreibt.

| Bauteil 1684 | Runde 8 | Runde 9 nah | Mitte · ort-0 | Weit |
|---|---:|---:|---:|---:|
| Wand, Fenster, Bretter | 42.180 | 42.180 | 40.648 | 40.144 |
| Tragwerk, First, Rinne, Rohre und Solar | 15.004 | 15.004 | 7.856 | 7.016 |
| 1.582 Pfannen | 66.444 | 56.952 | 18.984 | 6.328 |
| Fugenmoos | 12.260 | 12.260 | 4.904 | 0 |
| Flickblech mit Befestigung | 8.952 | 8.952 | 6.792 | 6.792 |
| Tor und Vortritt | 5.912 | 5.912 | 5.160 | 5.160 |
| Werkstatt mit Einrichtung | 32.807 | 32.807 | 1.090 | 914 |
| Fass und Wasser | 3.130 | 3.130 | 3.130 | 3.130 |
| Brennholz und Unterstand | 8.688 | 8.688 | 8.688 | 8.688 |
| Weg, Erdrand und Kies | 6.328 | 6.860 | 6.860 | 2.368 |
| Beet, Zaun und Gemüse | 5.816 | 6.640 | 6.640 | 5.976 |
| Hartriegel | 0 | 3.024 | 3.024 | 3.024 |
| Gräser, Wegerich und Falllaub | 24.764 | 24.924 | 15.166 | 13.286 |
| Efeu | 16.494 | 19.398 | 18.822 | 18.822 |
| Zusätzliche Schattenhülle | 0 | 1.046 | 1.046 | 1.046 |
| **Summe Hauptpass** | **248.779** | **247.777** | **148.810** | **122.694** |
| Netze einschließlich Hülle | 60 | 58 | 34 | 31 |
| Davon Schattenwerfer | 13 | 1 | 1 | 1 |
| Dreiecke je vollständigem Sonnenpass | 107.638 | 1.046 | 1.046 | 1.046 |

Die [Stufen](../src/scenes/Musterstufen.ts) wechseln bei 10 und 23 m horizontalem Abstand zum Dachumriss, beim Entfernen jeweils 1 m später. Die bisherige Außenumschaltung bei 42/45 m zur Torachse bleibt. Die drei Nahkameras wählen das volle Modell. Die Pfannen behalten Lage, Fotoausschnitt und Überdeckung. Verdeckte Unterseiten entfallen. Materialgleiche Flächen sind zusammengefasst. Die mittlere Stufe ersetzt gescannte Werkzeuge und Kisten durch vereinfachte Körper auf den bisherigen Auflagen. Weiter außen entfallen das kleine Werkzeug und die Kistenränder. Bank, Regal und Licht bleiben. Die Schatten vereinfachen Fass, Stapel und Profilteile zu Hüllquadern. Die Schalung wirft den Dachschatten. Der Putz liefert die Wandumrisse mit Öffnungen. Die Schatten einzelner Pfannen und schmaler Fugen fehlen in dieser Näherung.

Die [Ortsprobe](../tests/dorfmuster.test.ts) zählt im gemeinsamen Pfannenpuffer bei 55° Blickwinkel, 1536 × 864 und 6 m Kameraarm **18.208 → 1.984 Instanzen**, entsprechend **582.656 → 63.488 Dreiecken**. Diese Zahlen sind von der Halle getrennt. Nur im Umkreis von 25 m um die Hofwiese prüft die Darstellung Gruppen von 16 Pfannen mit mindestens 1 m Reserve gegen den Sichtkegel und das Ende der vorhandenen Ausblendung bei 34 m. Die Probe vergleicht Matrizen und Farben in vier Blickrichtungen und bei Rückkehr. Die Auswahl der Baukörper und die Teile der übrigen Häuser bleiben unverändert.

### Fünf Befunde je Nahbild

| Bild | Stelle in Runde 8 | Stand in Runde 9 |
|---|---|---|
| nah-block | 1. Schmale, senkrechte Fäden vor den Brüstungen | Teilweise. Blattpaare um einen Mitteltrieb verbreitern den Bewuchs. |
| | 2. Helles Grün hebt sich stark vom Baumlaub ab | Teilweise. Dunkles Oliv, Ocker und Rost, weniger indirektes Licht. |
| | 3. Kahle Abschnitte unter der Traufe | Teilweise. Büschel an den Ansätzen, einzelne Blätter an den Enden. |
| | 4. Fehlender Schatten unter dem Wein | Teilweise. Lokale Verdeckung des Himmelslichts an Dach und Putz. |
| | 5. Gleichförmige schwarze Fenster | Offen. Die Fenster bleiben nach der Eingrenzung auf Bewuchs unverändert. |
| nah-tor | 1. Schmales Beet am Bildrand | Behoben im Aufmaß. 2,55 × 1,08 m statt 1,80 × 0,65 m. |
| | 2. Nur Draht zwischen den Pfosten | Behoben im Aufbau. Zehn Latten mit je zwei Nägeln an den Stirnbrettern. |
| | 3. Gleichmäßig enges Gemüse | Teilweise. Mehr Abstand zwischen Salat, Kohl und Zwiebellauch. |
| | 4. Freier Hintergrund rechts vom Beet | Teilweise. Neun Hartriegelruten hinter der rechten Ecke. |
| | 5. Scharf begrenzte Trittspur | Teilweise. Weich auslaufender Erdrand, dichteres Falllaub und seitlich verdrängter Kies. |
| nah-fenster | 1. Große, gezackte Efeusterne | Teilweise. Kleinere Spreiten, maximal 8,6 cm lang. |
| | 2. Helle Blätter neben den Brettern | Teilweise. Drei gedämpfte Grüntöne und einzelne ockerbraune Blätter. |
| | 3. Kahle Basis am Sockel | Teilweise. Zusätzliche Blattpaare und längere Seitentriebe im unteren Abschnitt. |
| | 4. Gleichmäßig besetzte Triebspitzen | Teilweise. Kürzere Ausläufer am Gipfel. |
| | 5. Ähnliche Pflanzen hinter beiden Scheiben | Offen. Die abgenommenen Fenster bleiben erhalten. |
| nah-dach | 1. Regelmäßige, tiefe Pfannenfugen | Offen. Die Nahprofile und die Fotolagen bleiben. Wirkung des vereinfachten Schattens prüfen. |
| | 2. Harte Moospolster in den Fugen | Offen in der Nähe. Vereinfachung nur auf Entfernung. |
| | 3. Gleichmäßige Roststriche am Blech | Offen. Das Blech ist abgenommen. |
| | 4. Gleichförmige helle Solarlinien | Offen. Die Anlage ist abgenommen. |
| | 5. Wiederholte grüne Zweigmuster vor der Wand | Teilweise. Dichte, Farbe und Blattgröße variieren mit der Wuchshöhe und dem Seed. |

### Bewuchs und Prüfung

- **1709** hat mit Sträuchern 46.189 statt 53.023 Dreiecke. Der Blattanteil sinkt von 22.824 auf 15.990. Auf 5.585 der 7.995 Karten zeichnet der Shader je fünf Blätter. Die übrigen 2.410 tragen einzelne Blätter. 159 Karten sind rostrot. Ein Raster in 32-cm-Schritten schätzt die Laubdeckung 12 cm vor der Wand und mindert dort das indirekte Licht um bis zu 56 %. Die Wiese am Block bleibt erhalten.
- **Hofwiese** mit vorjährigem Lagergras in Hauptwindrichtung auf etwa 5 × 1,25 m langen Streifen. Trockene Spitzen reflektieren wärmer, hohe grüne Horste wechseln mit niedrigen. [Wiesenprobe](../tests/dorfwiese.test.ts) vor Sichtauswahl mit 37 statt 39 Rispen, 25 Klee und 17 Dolden, zusammen 28.122 statt 28.898 Dreiecken bei vollständiger Nahdarstellung und 7.716 statt 7.876 in der Ferne. Die Sonne bleibt an ihre Lichtwege gebunden. Ob warme Flecken durch die Kronen fallen, ist offen.
- **Birke** mit 1.540 statt 1.260 Blättern, helleren Spitzen und bis zu 37 cm herabhängenden Kurztrieben. Weniger Rindenringe sparen 624 Dreiecke. Insgesamt 7.688 statt 7.752. Hofseitige Äste bis zu 25 % kürzer. Die [Straßenprobe](../tests/dorfstrasse.test.ts) prüft den freien Dachholm des unveränderten Kombis bei 4, 5 und 6 m Kameraarm.
- **Halle** mit 938 statt 762 Efeublättern. Die Kontaktprobe prüft 7.469 Bauteile der Nahfassung bis zum Geländenetz, Stützen, Zaun, Draht, Pflanzanschlüsse, Lichtöffnungen und alle Pfannenauflager auch in beiden Fernstufen. Sie prüft keine Pixelverdeckung oder Statik unter Last. Die Pflanzen am Haus und die Birke sind statisch. Größen, Farbtöne, Wuchsformen, Lichtfaktoren und Übergänge sind Setzungen. Keine Änderungen an Spieldeckung, Wegen, Kollision, Nutzung oder [Zustandsanteilen](#bestand-und-prüfgrenzen).
- **Abnahme durch die Leitung** mit den gleichen Kameras und Ladezeiten wie Runde 8. Besonders Pfannenkanten und Selbstschatten, Übergänge der Werkzeuge, Torlicht, Bewuchs, Sonnenflecken sowie rasche Schwenks am Hof prüfen. Ohne GPU bleiben Bildvergleich, Shaderkompilierung, Fahrt, Kampfansicht und Kosten im Spiel offen.

Geändert wurden `content/dorfheute.json`, `src/data/schema.ts`, in `src/scenes/` die Dateien `Musterbau.ts`, `Musterdach.ts`, `Mustergarten.ts`, `Musterhalle.tsx`, `Musterhaus.ts`, `Musterstufen.ts`, `Musterwand.ts`, `Dorfblock.ts`, `Dorfpfannen.ts`, `Dorfteile.tsx`, in `src/world/` die Dateien `bergwiese.ts`, `dorfteil.ts`, `dorfwiese.ts`, `dorfwuchs.ts`, `grasteppich.ts`, die bestehenden Tests für Musterhaus, Licht, Ortsprobe, Wiese und Wuchs sowie die Register. Keine weiteren Modelle oder Texturen.

## Spielrunde 8 · Stand nach Runde 7

Flo hat Halle, Tor, Werkstatt, Blockputz und vordere Wiese angenommen. Die Änderungen betreffen den Ausschnitt von ort-0 mit `dorfheute=1` im Œntal. Ohne Schalter gilt der bisherige Pfad. „Behoben“ bezieht sich auf den geprüften Aufbau. Die Bildabnahme und der Vergleich bei Bewegung stehen aus. Maße, Auslaufstrecken, Pflanzenverteilung, Farben und Lichtfaktoren sind Setzungen, soweit keine andere Quelle genannt ist.

| Punkt | Stand im Generator | Prüfung und Annahmen |
|---|---|---|
| 1 · Kombi | **Behoben** | Der Teileträger hat die vorgegebenen 4,50 m Länge. A- bis D-Säulen, Haube, Dachholm, leere Fenster, offene Türen, Radläufe und Stahlfelgen sind Teil eines zusammenhängenden Netzes. Mattes Rostbraun, helle Lackreste. [Straßenprobe](../tests/dorfstrasse.test.ts) für Durchblick, 42 Horste im offenen Boden und vier Felgen in der Erde. 2,75 m Radstand und 0,40 m Felgendurchmesser sind Annahmen. Die übrigen Fahrzeuge nutzen weiter den Bestand. |
| 2 · Efeu und Wein | **Behoben** | Die [Ortsprobe](../tests/dorfmuster.test.ts) prüft 11.412 Blattinstanzen an Ranken, davon 238 rostrot. Triebe wachsen aus der Erde oder aus Humus auf der Platte, folgen dem Holm und der Dachneigung und hängen frei herab. [Wuchsprobe](../tests/dorfwuchs.test.ts) für Anschlüsse und Blattmaße aus den Maßreferenzen und Dorfwerten. Kein Wind an den Hafttrieben. |
| 3 · Wiese vor 1709 | **Behoben** | Der Grasteppich und die Streuschicht nutzen dieselbe weich auslaufende Grenze. Von der Startposition reicht der 34-m-Radius der Bergwiesenpflanzen nicht bis an die Wand. Deshalb zusätzlich ortsfeste Horste mit der Wiesenkarte und zwei Brennnesselvarianten aus D747. [Feldprobe](../tests/dorfwiese.test.ts) für Bodenanschluss, Straßenabstand und unveränderte Spieldeckung. 27 Sträucher aus dem regionalen Hasel- und Hartriegelbestand mit dessen Wind. |
| 4 · Blockfenster | **Behoben** | Offene Laibungen, waagerechte Geschossdecken, angesetzte Flügel mit abgesenktem freiem Ende und kleine Glasreste im Falz. [Strahlprobe](../tests/dorfmuster.test.ts) auf Rückwände und Zimmerdecken. Die Räume sind bis 1,15 m tiefe Nischen. 18 cm Deckenstärke wie die Balkonplatte. Kein begehbarer Innenraum. |
| 5 · Fassadenlicht | **Teilweise** | Das Himmelslicht am äußeren Putz der Torwand erhält bei Tag bis zu Faktor 1,56 im Rotkanal, 1,50 in Grün und 1,38 in Blau. Annahme für warmes Streulicht im offenen Hof, keine zusätzliche Lichtquelle. Putzkarte, Verdeckung, Direktlicht, Himmel, Tor und Arbeitslicht bleiben erhalten. [Materialprobe](../tests/musterlicht.test.ts) prüft den Eingriff. Der tatsächliche Fassadenmittelwert fehlt. |
| 6 · Sonnenflecken, Birke und Beet | **Teilweise** | Streiflicht an den Halmspitzen nutzt die vorhandene direkte Beleuchtung und damit echte Schattenlücken. Ob die Sonne zum Aufnahmezeitpunkt durch die Krone fällt, zeigt erst das Spielbild. Der hellere Birkenstock steht 0,40 m weiter östlich, der Dachholm ist bei 4, 5 und 6 m Kameraarm frei. Drei Salatköpfe und vier Lauchpflanzen ergänzen die zehn bisherigen Pflanzen. [Kontaktprobe](../tests/musterhaus.test.ts) gegen Erde, Wände und Draht. |
| 7 · Linker Hintergrund | **Behoben** | Die Putzfarbe ist an den drei aus der Blickrichtung ermittelten Grundrissen 1719, 88 und 1655 abgetönt. Kontrolle am unveränderten Haus 1731. Nur der Generator mit Dorfstil erreicht diese Auswahl, Fassadensteckbriefe gehen vor. |

### Prüfung durch die Leitung

[Kamera, Adresse und Tasten](#im-spiel-prüfen) wie in Runde 7. Der Vergleich benutzt fertige Bilder in 1536 × 1024 px. Die [Putzprobe](../tools/mess/dorfputz.mjs) berücksichtigt den Versatz der Öffnungen zwischen Vorlage und Spiel. Sie vergleicht fünf paarweise gleich große Felder am Fallrohr, über dem Topffenster, über und unter den Brettern sowie über dem Tor. Vor der Auswertung die Lage dieser Stichprobe im neuen Bild prüfen. Der Mittelwert Y gewichtet die linearisierten sRGB-Kanäle mit 0,2126 / 0,7152 / 0,0722. Das ist eine Stichprobe der beleuchteten Fassade, keine Albedo. Das Zielbild bleibt außerhalb des Spiels.

```sh
node tools/mess/dorfputz.mjs .cache/bilder/dorf/r7/ort-0.png .cache/bilder/dorf/r8/ort-0.png
```

### Umfang und Grenzen

Die Modelltests ergeben für 1709 einschließlich Ranken und Sträuchern 53.023 statt 55.785 Dreiecke, für 1684 einschließlich Beet 248.779 statt 246.887. Der zusätzliche Wiesensaum hat drei eigene Instanznetze und ist in beiden Zahlen nicht enthalten. Die Halle hat 60 statt 58 Netze bei weiterhin 13 Schattenwerfern. Der Baukörper des Blocks bleibt im gemeinsamen Hauspuffer. Die Blockhaut hat fünf statt zwei Netze. Bilddreiecke, Zeichenaufrufe und Bildzeit an/aus sind offen. Die Vorgabe von maximal 2 ms zusätzlicher Bildzeit bleibt bestehen. Für die Fahrt besonders die Ausläufe des hohen Saums bei 68–85 m und der Ranken bei 78–100 m prüfen.

Die [Zustandsanteile](#bestand-und-prüfgrenzen) bleiben auf dem Stand der zweiten Runde. Das Wrack bleibt wie bisher durchquerbar, damit die Wege und die Kollision unverändert bleiben. Die Geometrie beschreibt die ruhende Auflage. Verformung unter Last, Wuchs und indirekter Lichttransport sind angenähert. Der hohe Saum erzeugt keine neue Spieldeckung. Die Sicht im Kampf ist im Spiel zu prüfen.

Geändert wurden `content/dorfheute.json`, `src/data/schema.ts`, in `src/world/` die Dateien `restmodelle.ts`, `strassenbewuchs.ts`, `dorfteil.ts`, `dorfwuchs.ts`, `dorfwand.ts`, `terrain.ts`, `dorfwiese.ts` und `grasteppich.ts`. In `src/scenes/` betreffen die Änderungen `Dorfblock.ts`, `Dorfteile.tsx`, `Hofkraut.tsx`, `RegionsSzene.tsx`, `Musterwand.ts` und `Mustergarten.ts`. Dazu kommen die sechs verlinkten Tests, das Werkzeug zur Putzprobe und die Register.

## Spielrunde 7 · Vergleich mit Runde 6

Ausgangsbilder aus `.cache/bilder/dorf/r6/` und [Zielbild](bilder/zielbild/d1621-dorf.png). Je Nahbild fünf Befunde vor der Arbeit. Der Auftrag nach Runde 5 begrenzt die Änderungen.

| Bild | Stelle in Runde 6 | Bearbeitung |
|---|---|---|
| nah-block | B1 · Im Schatten verliert der Putz unter den Balkonen fast jede Zeichnung. | **Teilweise**. Kalkanteil vor der Beleuchtung erhöht und Abdunklung an den Abläufen gemildert. |
| | B2 · Die leeren Fenster sind gleichförmige schwarze Rechtecke. | **Teilweise**. Die Mittelfassung enthält Rahmen und einzelne Fensterpfosten. Das Glas fehlt weiterhin. |
| | B3 · Die Brüstung zieht sich als helles Band durch den rechten Flügel. | **Teilweise**. 36 cm Beton, darauf Pfostenschuhe, zwei Stahlholme und Rostabläufe. |
| | B4 · Grüne Streifen auf glatter Dachfläche, rechteckiger Einbruch. | **Teilweise**. Die Dachflächen tragen Pfannenfarbe und Normalen mit dem Deckmaß der Halle. Die vorhandenen Öffnungen und Sparren bleiben. |
| | B5 · Isolierte senkrechte Weinstreifen und Strauchkugeln vor kahlem Saum. | **Teilweise**. Wein folgt den Holmen und der Traufe, hängt herab und verzweigt sich auf den Pfannen. Strauchgruppen vor der Tropflinie. |
| nah-tor | T1 · Gleichmäßig aufrechte Lauchreihe. | **Teilweise**. Je Lauchpflanze knicken vier äußere Blätter ab. Innere Blätter stehen aufrechter. |
| | T2 · Offene Erde zwischen den Reihen. | **Teilweise**. Breitere Kohlblätter und ausladende Unterpflanzung. Die Anschlussprobe kontrolliert Erde und Draht. |
| | T3 · Rechts der Schiene zeichnen sich einzelne lange, kahle Efeuäste ab. | **Teilweise**. Verzweigung in die Tiefe mit Blattpaaren vor der ersten Lage. |
| | T4 · Gleichförmige Horste am Weg. | **Teilweise**. Höhen und Dichte der Bergwiese wechseln in Gruppen. Die Horste direkt an der Schwelle bleiben. |
| | T5 · Unter der Werkbank versinkt die Kiste im Dunkel. | **Offen**. Die angenommene Werkstattbeleuchtung bleibt erhalten. |
| nah-fenster | F1 · Zwischen den Fenstern stehen Zweige wie auf einer Leiter. | **Behoben** für die einseitige Verzweigung. Die Seiten wechseln jetzt je Seitentrieb. In Runde 6 wuchsen alle nach rechts. |
| | F2 · Die Blätter liegen in einer dünnen Schicht auf der Wand. | **Teilweise**. 180 der 762 Blattansätze liegen mehr als 15 cm vor der Wand. Die Haftwurzeln reichen bis zum Putz. |
| | F3 · Am linken Rand läuft der Tonnenmantel fast schwarz zu. | **Teilweise**. Die Bleichung folgt der Höhe am Mantel, am Fuß bleibt er erdig. |
| | F4 · Zwei nahezu identische Pflanzen hinter Glas. | **Offen**. Fenster und Einrichtung sind von den Feinheiten ausgenommen. |
| | F5 · Dünne, stellenweise unterbrochene Risslinien über den Öffnungen. | **Offen**. Der abgenommene Putz bleibt erhalten. |
| nah-dach | D1 · Gleichmäßige Roststriche entlang der Schrauben. | **Teilweise**. Auslauf und Breite variieren je Verschraubung. In den Wellentälern hält sich Wasser länger. |
| | D2 · Heller unterer Blechrand ohne durchgehenden Rostsaum. | **Teilweise**. Stärkerer Rost an Schnittkanten, auslaufend über den unteren Blechsaum. |
| | D3 · Der Modulrahmen liegt im schrägen Blick von ort-0 sehr nahe am First. | **Behoben** für die Kameraprobe. Die Anlage sitzt 63 cm weiter zur Traufe. Strahlen treffen beide Gläser auch nahe den Ecken. |
| | D4 · Holzstoß am linken Bildrand abgeschnitten, in ort-0 dunkle kleine Stirnflächen. | **Teilweise**. Helleres Splintholz mit Jahrringen. Zwei Sichtstrahlen aus ort-0 treffen Schnittflächen. Die feste Dachkamera bleibt unverändert. |
| | D5 · Dunkler, wenig gegliederter Fassmantel. | **Teilweise**. Hellerer ausgekreideter Mantel wie F3. Ein Sichtstrahl aus ort-0 erreicht das Fass. |


### Einordnung der fünf Arbeitspunkte

1. **Wohnblock 1709 · teilweise.** Die [Ortsprobe](../tests/dorfmuster.test.ts) zählt 55.785 Dreiecke einschließlich Bewuchs, zuvor 46.665. Wand und Dach teilen ein Netz, die Laubkarten ein zweites. Der Baukörper nutzt weiterhin die Hauspuffer. Die beiden Durchbrüche bleiben frei. Die Dachkarte deckt 16 × 13 Pfannen ab. Aus [den Deckmaßen](../content/dorfheute.json) folgen 4,80 × 4,42 m. Wie in D1088 dient ein erhöhter indirekter Lichtanteil als Näherung für Licht, das die Blätter von hinten durchdringt. Die Laubkarten sind starr.
2. **Wiese · teilweise.** In der [Feldprobe](../tests/dorfwiese.test.ts) beginnt der Saum außerhalb des Hausgrundrisses. Unter dem Dachüberstand bleiben die Büschel kürzer und trockener. Dolden, Klee und Rispen stehen in Gruppen. Die Regelhöhe bleibt bei 27 bis 55 cm. Die Graskarte hat bereits dunkle Blattfüße. Im Nah- und Mittelring dämpfte der Shader die Wurzel zusätzlich auf den Faktor 0,66 und den indirekten diffusen Anteil auf 0,92. Innerhalb der Wiesenellipse steigt der erste Faktor bis auf 0,66 × 1,29, der zweite bis auf 1. Diese Setzung berücksichtigt mehr Lichteinfall zwischen lückigen Horsten. Die Grashalme haben keine eigene Verdeckungskarte. Sonnenflecken folgen den vorhandenen Schatten. Das Weltlicht und die spielwirksame Deckung bleiben unverändert.
3. **Zufahrt und Wrack · teilweise.** Nur die Wege 33288843 und 1421212162 am Hof erhalten unterbrochene Nähte. Verfüllte Fugen verlieren Relief und Farbsprung. Gras wurzelt in offenen Fugen. Die [Straßenprobe](../tests/dorfstrasse.test.ts) prüft 164 Horste am Wrack, 803 am Asphalt und 425 Blätter. Die Birke links bleibt am bisherigen Standort. Das 4,68 m lange Gerippe aus der verlängerten Kleinwagenschale steht jetzt bei (683,42 / −677,25) m, um 22° gegen die Normale der Zufahrt gedreht. Die Projektion seines Dachholms bleibt bei 4, 5 und 6 m Kameraarm seitlich frei von der Birke. Risse und Pfütze sind Materialeffekte. Die begehbare Straße und das durchquerbare Teilelager behalten die Kollision aus Runde 6, damit Wege und Kampf unverändert bleiben.
4. **Halle 1684 · teilweise.** Die [Kontaktprobe](../tests/musterhaus.test.ts) gleicht 6.637 Teile mit den Zeichenpuffern ab, prüft Dreieckskontakt bis zum Gelände mit 1 mm Toleranz und kontrolliert 52 Sichtstrahlen an der Halle. Jeder der 49 Scheite liegt auf dem Lagerholz oder auf zwei tieferen Nachbarn. Die Probe erfasst weder lose Flächen innerhalb eines einzelnen Scans noch die Verdeckung durch andere Objekte der Welt. Alle Anschlüsse sind statische Näherungen. Blattbiegung und Rostverlauf sind gesetzte Formen, ohne dynamische Last- oder Wassersimulation. Der [Materialtest](../tests/musterlicht.test.ts) ergibt für die Rückstrahlung am unveränderten Kalkputz 0,5462 wie in Runde 6.
5. **Aufwand · teilweise.** Die Halle hat 246.887 statt 249.235 Dreiecke, 58 statt 71 Netze, davon 13 statt 26 Schattenwerfer. Die 16 Fotoausschnitte teilen drei instanzierte Profile. Die Wulsthöhen weichen dadurch höchstens 1 mm ab. Farbe, Normale und ARM folgen dem gleichen Versatz je Instanz. Geschlossene Stabenden benötigen je zwei Dreiecke weniger bei gleichem Umriss. Das sind Modellzahlen. Die zusätzlichen Aufrufe, Dreiecke und Millisekunden pro Spielbild lassen sich daraus nicht ableiten.

Alle neuen Maße, Standort- und Farbwerte sind lokale Setzungen. Die Zustandsanteile aus dem [Bestandstest](../tests/dorfheute.test.ts) entsprechen weiterhin der Tabelle unten. Die Runde ergänzt keine Talregel und verwendet die vorhandenen CC0-Dateien. Die [Kameras und Tasten](#im-spiel-prüfen) bleiben gleich. Für die Abnahme durch die Leitung fehlen der Bildvergleich einschließlich Wiesenmittel, die Fahrt mit Schatten und Nachladen sowie der Vergleich an/aus gegen die Vorgaben von höchstens 120 zusätzlichen Aufrufen und 2 ms. Kein Browser-, GPU- oder Blenderlauf in dieser Runde.

**Prüflauf vom 27.12.2026.** TypeScript und 21 Testdateien bestanden. Der lokale GLB-Prüfexport unter `.cache/muster/dorf-r7-uvprobe/` enthält 1.582 Pfannen und alle 16 Fotolagen. Für den Test der Siedlungsreste lief Vite ohne WebSocket mit Cache im Arbeitsordner. Die Tests selbst blieben bei diesem Aufruf unverändert. Strenge Indexprüfung mit 0 harten Befunden und 29 Warnungen, keine doppelten Ledger-Nummern.

**Geänderte Dateien in Runde 7**

- Wohnblock in `src/scenes/Dorfblock.ts` und `src/world/{dorfwand,dorfwuchs,terrain}.ts`.
- Wiese in `src/world/{bergwiese,dorfwiese,grasteppich}.ts`.
- Straße in `src/world/{baender,bandmaterial,siedlungsreste,strassenbewuchs,strassenbrache}.ts` und `content/dorfheute.json`.
- Halle in `src/scenes/{Musterbau,Musterdach,Mustergarten,Musterwerkstatt}.ts` und `tools/musterexport.ts`. Materialnachweis in `assets/HERKUNFT.md`.
- Tests in `tests/{dorfmuster,dorfwiese,dorfstrasse,musterhaus}.test.ts`, Register in `tests/_INDEX.md` und `docs/_INDEX.md`, dieser Bericht.

## Spielrunde 6 · Ausschnitt ort-0

Ausgangspunkt sind die vier Nahbilder und ort-0 aus `.cache/bilder/dorf/r5/` und [Flos Vorlage](bilder/zielbild/d1621-dorf.png). Die Vorgabe nach Runde 5 hat Vorrang. Putz, Helligkeit, Dachdeckung und Tor von 1684 sind abgenommen. Die folgenden fünf Befunde je Bild beschreiben den Ausgangsstand. „Behoben“ bezeichnet eine im Test nachgewiesene Eigenschaft. Die Bildabnahme erfolgt separat im Spiel.

| Aufnahme | Befund in Runde 5 | Stand nach dem Umbau |
|---|---|---|
| nah-block | B1 · Helle, glatte Front | **Teilweise**. Kalk- und Unterputzkarten der Halle, Abfluss an Traufe, Bänken und Sockel. Der Block behält bis zum Laden des Materials einen graubeigen Grundton. |
| | B2 · Wechsel aus schwarzen und blaugrauen Rechtecken | **Behoben**. Alle Fenster von 1709 haben freie Öffnungen. Strahlen treffen dahinter die Innenflächen. |
| | B3 · Durchgehendes glattes Brüstungsband | **Teilweise**. 51 cm Beton, darauf Stahlpfosten, Zwischenholm und Handlauf mit Rostton. |
| | B4 · Scharf ausgeschnittene Dachlücke | **Teilweise**. Haupt- und Nebenflügel haben je einen Durchbruch bis durch die Schalung und freiliegende Sparren. |
| | B5 · Dünne Ranken und freier Sockel | **Teilweise**. Sträucher vor der Tropflinie, Efeu und Wein am Tragwerk, bis auf die Deckung. Die Laubkarten stammen auch für Wein und Holunder aus dem Efeuatlas. |
| nah-tor | T1 · Spärliche Gemüsereihen | **Teilweise**. Größere Kohlblätter und breiterer Lauch. Die Blätter setzen in der Erde an und bleiben vom Draht frei. |
| | T2 · Zwei schmale Efeuzüge rechts | **Teilweise**. Drei gestaffelte Haupttriebe rechts, dichter verzweigt. |
| | T3 · Kahle Beetoberfläche | **Teilweise**. 18 kleine Rosetten in den Zwischenräumen. |
| | T4 · Einzelne gleichförmige Grasbüschel neben der Spur | **Teilweise**. Längere Wuchszüge bis zum trockenen Haussaum. Direkt am Anlauf bleibt die Trittspur frei. |
| | T5 · Fast schwarzer Raum unter der Bank | **Offen**. Die abgenommene Werkstattbeleuchtung bleibt unverändert. |
| nah-fenster | F1 · Große Efeublätter | **Behoben**. Längen im Referenzbereich von 4 bis 12 cm aus [massstab.json](../content/massstab.json), Breite höchstens 7 cm. |
| | F2 · Viel freie Fläche zwischen zwei Seitenzweigen | **Teilweise**. Sechs Haupttriebe an der Front, mindestens 650 Blätter mit geprüftem Anschluss. |
| | F3 · Fast schwarzer Fassrand links | **Teilweise**. Aufgehellter Kunststoff und weniger Verdeckung auf der Außenseite. Die Innenseite bleibt dunkel. |
| | F4 · Zwei sehr ähnliche Topfpflanzen | **Offen**. Außerhalb der freigegebenen Feinheiten. |
| | F5 · Dunkle Scheiben mit wenig Raumtiefe | **Offen**. Die vorhandene Verglasung und die Fensternischen bleiben erhalten. |
| nah-dach | D1 · Blasser Rost an den Schrauben | **Teilweise**. Breitere Korrosion am Schraubloch und kräftigere Färbung an den Schnittkanten. |
| | D2 · Wenig Rostabfluss auf den Wellen | **Teilweise**. Längere, auslaufende Spuren unter den Verschraubungen in Fallrichtung. |
| | D3 · Module rechts, in ort-0 angeschnitten | **Behoben** für die geometrische Kameraprobe. Die Halter sitzen drei Sparrenfelder weiter links. Beide Rahmen liegen bei 4, 5 und 6 m Kameradistanz im Sichtfeld. Sichtstrahlen zur Verglasung sind am Haus frei. |
| | D4 · Holzstapel am linken Bildrand im Schwarz | **Teilweise**. Helleres Splintholz am Schnitt mit getrennter Rinde und Rissen. |
| | D5 · Dunkles Fass daneben | **Teilweise**. Ausgekreidete Oberfläche wie F3, ohne Selbstleuchten. |

### Umfang und Grenzen

1. **Wohnblock 1709**. Die [Ortsprobe](../tests/dorfmuster.test.ts) zählt 46.665 Dreiecke einschließlich Laub und Sträuchern. Zwei eigene Netze für Putz und Laub, gemeinsame Puffer für Rohbau und Kleinzeug. Beide Putzkarten kommen aus dem Bildspeicher der Halle. Die Laubkarten fassen die Blattlagen in der Mittelfassung zusammen.
2. **Wiese**. Die [Standortprobe](../tests/dorfwiese.test.ts) findet Siedlung und Pflegewert 0. Die Grundregel lieferte 12 cm und keine Überständer der Bergwiese. Unter der lückigen Narbe fehlte der Grünlandanteil für die Streuschicht. Im Wiesenfeld gelten jetzt 27 bis 55 cm Regelhöhe, dazwischen Rispen, Klee und weiße Doppeldolden. Standort, Halmlängen und Torweg sind [Setzungen](../content/dorfheute.json). Die zusätzlichen Pflanzen nutzen den vorhandenen Wind und geben keinen neuen Schleichschutz. Die Birke links hat zwei Stämmlinge am selben Stock. Ihre Zweige und der Efeu an der Halle sind starr. Die Grasbeleuchtung behält die Dämpfung des indirekten diffusen Lichts auf 92 % im matten Wiesenmaterial. Sonnenflecken folgen den vorhandenen Schlagschatten. Wie viel Himmelslicht und Verdeckung zum dunklen Bild beitragen, lässt sich aus dem Standort allein nicht ableiten.
3. **Zufahrt und Wrack**. [Straßenprobe](../tests/dorfstrasse.test.ts) mit Fahrspur, Fugen, Laub und bewachsenem Rand. Streu und Gras erhalten zwei Instanznetze. Der Pfützenrest nähert eine 57 mm tiefe Mulde und eine horizontale Wasserfläche 30 mm unter der ursprünglichen Mitte an. Der Shader nutzt das indirekte Licht für den Spiegelanteil. Der Fahrbelag und das durchquerbare Teilelager behalten die bisherige Kollision. Nur das Wrack bei (680,05 / −677,73) m verwendet die verlängerte 4,68-m-Schale aus dem vorhandenen CC0-Kleinwagen. Das sind Setzungen für die Darstellung.
4. **Halle 1684**. Die [Kontaktprobe](../tests/musterhaus.test.ts) vergleicht 6.535 Bauteile mit den Zeichenpuffern und verfolgt die Kontaktketten bis zum Geländenetz. Die [Materialprobe](../tests/musterlicht.test.ts) liefert unverändert 0,5462 lineare Rückstrahlung am Kalk. Die Solaranlage ist als Ganzes um 2,26 m verschoben. Die Projektion setzt 55° vertikalen Bildwinkel und die Startneigung voraus. Sie berücksichtigt weder Hindernisse außerhalb der Halle noch den tatsächlichen Kameraeinzug.
5. **Aufwand**. Die Halle hat 249.235 statt 246.784 Dreiecke und 71 statt 138 Netze. 26 Netze werfen Sonnenschatten. Gleichartige Materialien teilen ihre Puffer, Farbvarianten liegen in Instanz- oder Eckfarben. Sehr dünne Stängel haben vereinfachte Querschnitte, die kleinen Teile empfangen weiterhin Schatten. Das spart Arbeit auf Kosten feiner Schlagschatten. Der Außenbereich lädt nur belegte Bereiche der Instanzpuffer nach. Die Netzzahl beschreibt den Modellaufbau. Sie belegt keine Bildzeit.

**Abnahme durch die Leitung.** Für Runde 5 meldete die Leitung rund +3 ms, +287 Aufrufe und +1,47 Mio. Dreiecke. Für Runde 6 gelten höchstens +120 Aufrufe und +2 ms gegenüber ausgeschaltetem Schalter. [Kameras und Tasten](#im-spiel-prüfen) wie in Runde 5. Wiesenmittel in Zielbild und ort-0 mit derselben Maske ohne Figur, Weg und Gebäude vergleichen. Zusätzlich Bildpaare, Nachladen, Schatten und Bewegung am M1 prüfen. In Runde 6 gab es hier weder Browserlauf noch Bildmessung.

Geändert in Runde 6 unter `src/scenes/` sind `RegionsSzene`, `Bergwiese`, `Dorfblock`, `Dorfteile` und `Musterbau`, `Musterdach`, `Mustergarten`, `Musterhalle`, `Musterwerkstatt`. Unter `src/world/` sind es `terrain`, `dorfteil`, `dorfwand`, `dorfwuchs`, `winkeldach`, `dorfwiese`, `bergwiese`, `bergwiesenbau`, `grasteppich`, `lod`, `bandmaterial`, `strassenbrache`, `strassenbewuchs`, `siedlungsreste` und `restmodelle`. Dazu kommen Dorfdatensatz, Schema, Tests, Testaufruf und Register. Keine neuen Fremddateien.

## Spielrunde 5 · nur Halle 1684

Vor dem Umbau am 27.12.2026 verglichen mit z1 bis z3 aus `.cache/bilder/dorf/r1/`. Die Nahbilder stammen aus `.cache/bilder/dorf/r4/`. Die Einordnung gilt für die technische Änderung. Die Bildprüfung aus Runde 5 ist oben in den Befunden der Runde 6 berücksichtigt.

| Aufnahme | Befund in Runde 4 | Stand |
|---|---|---|
| nah-tor | T1 · Gleichförmige feine Torstreifen ohne Druckstellen, anders als die breiten Blechfelder in z3. | **behoben** · Sechs Blechfelder über 1 m. Je eine Fotofuge am Falz, eingedrückte Vorder- und Rückseite, 1,5 mm Blechstärke und Niete im Profil. |
| | T2 · Das Arbeitslicht überstrahlt die Werkzeuge. Der Bereich rechts davon bleibt fast schwarz. | **teilweise** · Leuchte 35,7 cm höher, Beleuchtung der Bank rechnerisch gesenkt. Die zusätzliche Abdunklung des Regals ist entfallen. Sicht auf beide Kisten geprüft. |
| | T3 · Dunkle, scharf umrandete Insel über dem Sturz, weit vom Rinnenschaden entfernt. | **teilweise** · Ausbruch bis dicht an den linken Sturz und zur Traufe über dem Sparren. Wärmerer Unterputz, hellere Bruchflanke und 19 mm Vertiefung. Die Schadstelle ist gesetzt. |
| | T4 · Hohe, gerade Stufe vor einer glatten braunen Trittfläche. | **teilweise** · Zum Gelände abfallender Beton mit mittigem Abrieb. Die Spur verengt sich nach der Schwelle, Kies beginnt außerhalb des Anlaufs. Vorne bleiben rund 3 cm Absatz. |
| | T5 · Die Pflanzen im Beet haben fast dieselbe Größe und gleichmäßige Abstände. | **behoben** · Vier Kohlrosetten und sechs Lauchpflanzen in zwei versetzten Reihen. Äußere Blätter hängen über, innere stehen steiler. Alle 100 Blätter berühren die Erde. |
| nah-fenster | F1 · Scheiben mit schwachem Reflex und kaum erkennbarem Raum. | **teilweise** · Zweite, versetzte Kronenreihe, weniger Staub in der Scheibenmitte, Trocknungsrand am Kitt, hellere Nische. Die Reflexion nutzt den Spielhimmel und angenäherte Baumstandorte. |
| | F2 · Glatte einfarbige Rahmen, wenig Zeichnung an Bank und Falz. | **behoben** · Flügel mit teildeckendem Anstrich, Glasleisten, Bändern und geneigtem Wetterschenkel. Seitliche Aufkantungen schließen die Bank ab. |
| | F3 · Dunkle Bretter mit lang gezogener Maserung und identischen Nagelpaaren. | **behoben** · Fasermaß 1 m je Kachel, ausgebleichter Anstrich, 19 unterschiedlich tief eingeschlagene Nägel mit Rost am Kopf. Alle treffen Anschlagholz und Brett. |
| | F4 · Mehrfach dieselbe Y-Verzweigung über den Öffnungen. | **teilweise** · Astansatz, Richtung, Länge und Anzahl der Verzweigungen variieren aus der Saat. Der Riss selbst bleibt ein schmales Oberflächenprofil. |
| | F5 · Dünne Leiter aus eckigen Blättern zwischen den Fenstern. | **behoben** · 320 gestielte, gelappte Efeublätter an unterschiedlich langen Seitentrieben und Hauptranken. Kontakt und Abstand zu Putz und Öffnungen geprüft. |
| nah-dach | D1 · Auffällige gleichförmige Streifen in den Pfannen rechts. | **teilweise** · Die 16 Fotoausschnitte meiden die fotografierten Fugen. Getrennte Seitennormalen, Unterseite bis zur Tropfnase und 6 mm seitlicher Übergriff. Fernwirkung offen. |
| | D2 · Schmale Moosflecken ohne zusammenhängenden Saum. | **teilweise** · Längere Polster auf den Pfannen, gehäuft am Blech und auf der Nordostseite. Die Form bleibt vereinfacht. |
| | D3 · Sehr feine regelmäßige Wellen und punktförmige Ränder am Blech. | **behoben** · Rund 10 cm Wellenabstand, Rost an Schnittkanten und Schrauben direkt auf dem Profil. Separate Rostflächen entfernt. |
| | D4 · Beide Module sind fast gleich dunkel, das staubige zweite Feld von z2 fehlt. | **teilweise** · Rechtes Modul mit rauer Staubschicht und Ablagerung vor der unteren Rahmenkante. Haken beider Tragschienen greifen in Sparren. |
| | D5 · Dunkles Band entlang der Traufe, kaum Materialtrennung an Haltern und Rinne. | **teilweise** · Zink, Wulstrand und Halter mit getrennten Materialwerten. Überlappender Stoß mit Rost an der tiefsten Stelle seines Querschnitts. Zeichnung im Schatten offen. |

### Technischer Vergleich am Tor

| CPU-Probe | Runde 4 | Runde 5 |
|---|---:|---:|
| Rückstrahlung des Kalks, linear Y | 0,5442 | 0,5462 |
| Diffuser Anteil mit ARM, linear RGB | 0,5071 / 0,4530 / 0,3394 | 0,5089 / 0,4546 / 0,3406 |
| ort-0 aus der R3-Messung mit AgX angenähert, Ziel 77 / 68 / 50 | 77 / 69 / 53 | 78 / 70 / 54 |
| Nahbild aus der R3-Messung mit AgX angenähert | 105 / 97 / 82 | 105 / 98 / 82 |
| Direkt unter der Lampe, idealisiert in lx | 103,8 | 11,4 |
| Dreiecke im Modell | 243.542 | 246.784 |
| Netze einschließlich Instanzpuffer | 143 | 138 |
| Bauteile einschließlich Scannetze | 6.087 | 5.888 |

Die [Materialprobe](../tests/musterlicht.test.ts) verwendet dasselbe Feld wie in der [Lichtrechnung](#lichtrechnung-für-das-musterhaus). Die Zahlen für die beiden Kameras sind Rechenwerte unter unverändertem Lichteinfall. Die sehr dunklen Werte 35 / 29 / 19 und 54 / 47 / 35 stammen aus Runde 3. Bereits Runde 4 lag im Sollbereich 0,5–0,7. In Runde 5 ist der Helligkeitsverlauf auf trockenem Putz ruhiger angelegt. Verdeckung aus ARM-R weiterhin einmal mit 0,32 gewichtet. Kein Selbstleuchten am Putz, keine Änderung an Himmel oder Regionslicht. Der Einfluss des Eigenschattens und die tatsächlichen RGB-Werte sind im Spiel zu prüfen.

**Setzungen für die Darstellung.** Die schwache Arbeitsleuchte hängt 1,39 m über dem Boden, 0,572 m über der Platte. 3,8 cd als Annahme für eine kleine Notleuchte. Gerechnet mit 1/r² und der Reichweitenbegrenzung von Three.js auf 1,78 m, ohne Verdeckung, Tageslicht und Reflexionen. Die reale Verteilung eines Lampenschirms fehlt. Die Scheiben nutzen zwei angenäherte Baumreihen. Beim undichten Rinnenstoß mit rund 1 m Dachüberstand trifft Wasser bei Windstille vor dem Haus auf. Die Wandspur darunter setzt Schlagregen voraus. Über dem Sturz ist Sickerwasser entlang des Sparrens angenommen. Keine Strömungs- oder Traglastsimulation. Der Beton am Tor ist ein optischer Übergang. Der gesperrte Zugang, die Kollision, das Gelände und die Wege bleiben erhalten.

**Prüfumfang.** Die [Montageprobe](../tests/musterhaus.test.ts) gleicht alle Dreiecke mit den sichtbaren Puffern ab. Jedes Bauteil hat bei 1 mm Toleranz eine Kontaktkette bis zum Gelände. Hinzu kommen direkte Auflager, Putzflanken, Durchdringungsprüfungen für Efeu und Gemüse und 13 erste Strahltreffer aus den drei Kamerapositionen. Die Probe erfasst weder lose Teilflächen innerhalb eines Scannetzes noch Verdeckung durch andere Objekte der Welt. Netze und Dreiecke sind Modellzahlen. Die tatsächlichen Zeichenaufrufe und Bildzeiten bleiben offen. Ziel höchstens 2 ms mehr.

**Abnahme.** [Spielkameras und Tasten](#im-spiel-prüfen). Vorherbilder unter `.cache/bilder/D1635/1684/spiel-r5/`. Prüfexport mit Fotokarten und Anstrich unter `.cache/muster/spiel-r5-halle/halle.glb`, nach dem Schreiben wieder eingelesen. 246.784 Dreiecke, 58 eingebettete Karten. Glasreflexion und das feine Holzrelief aus dem Shader sind spielseitig. Die [bereits belegten CC0-Quellen](../assets/HERKUNFT.md#halle-1684--werkstatt-und-entwässerung-d1635-27122026) bleiben unverändert. Die 18 Fotokarten im Spiel belegen 4.022.008 Byte, das Modellpaket 1.938.248 Byte. Kein Blender- oder Browserstart gemäß Auftrag. Nachherbilder, Bewegung, Schatten und Freigabe durch die Leitung stehen aus.

**Dateien dieser Runde.** `src/scenes/Musterbau.ts`, `Musterdach.ts`, `Mustergarten.ts`, `Musterwand.ts` und `Musterwerkstatt.ts`, `content/dorfheute.json`, `src/data/schema.ts`, `tools/musterexport.ts`, `tests/musterhaus.test.ts`, `tests/musterlicht.test.ts`, Register in content, tests und docs sowie dieser Bericht. TypeScript, beide Mustertests, `dorfmuster` und `dorfheute` bestanden. Für diese Runde blieb die bestehende Fernfassung erhalten. Die früheren Arbeitsstände folgen zur Einordnung.

## Spielrunde 4 · Befunde vor dem Umbau

Vergleich der drei Aufnahmen unter `.cache/bilder/dorf/r3/` mit z1 bis z3 unter `.cache/bilder/dorf/r1/`. Nur Halle 1684. Die Bewertung bezieht sich auf den jeweiligen technischen Befund. Nachherbilder und Freigabe im Spiel liegen bei der Leitung.

| Bild | Stelle im Spielbild der Runde 3 | Stand |
|---|---|---|
| nah-tor | T1 · Der Kalkputz neben dem Sturz versinkt im Schatten. | **behoben** · Mittlere Rückstrahlung im Prüffeld von 0,353 auf 0,544 angehoben. Die Karte für Verdeckung hat weniger Gewicht. |
| | T2 · Das Tor ist fast schwarzblau. Die Sicken gehen in den dunklen Querstreifen unter. | **behoben** · Blaufilter entfernt. Der ausgekreidete Lack hat vor Beleuchtung im Mittel 0,424 / 0,406 / 0,373. Sicken, Rost und Nieten bleiben. |
| | T3 · Über dem Tor sitzt ein heller brauner Fleck mit sägezahnförmigem Rand. | **teilweise** · Neutraler Unterputz, 19 mm Vertiefung und eine 20 mm breite Schattenzone. Der große Ausbruch bleibt eine gesetzte Kontur. |
| | T4 · Der Sockel wirkt wie ein grünschwarzes Band. | **behoben** · Graubrauner Zement mit hellem Absatz. Die Algenfärbung hängt vom Spritzwasser und der Höhe über dem Gelände ab. |
| | T5 · Vor der Schwelle bleibt eine breite nackte Fläche mit scharfem Rand. | **teilweise** · Schmalere Trittspur mit auslaufendem Rand, Kies, Wegerich, Gras und Laub. Der Übergang zum bestehenden Gelände braucht den Spielvergleich. |
| nah-fenster | F1 · Zwischen den Flügeln fehlen Himmel und Baumkronen im Glas. | **teilweise** · Die Scheiben nutzen die Himmelskarte des Spiels und die Silhouetten der Fernbuche. Die Baumpositionen im Spiegel sind angenähert. |
| | F2 · Die Töpfe stehen vor schwarzem Grund ohne lesbare Raumtiefe. | **teilweise** · Hellerer Nischenputz, Wandbord, Konsolen und Dosen hinter den Scheiben. Kein vollständiger Innenraum. |
| | F3 · Die fünf Bohlen verschmelzen zu einem dunklen Block. | **behoben** · Hellere Holzfarben und fünf verschiedene Brettbreiten mit Zwischenräumen. Alle Nägel treffen Brett und Anschlagholz. |
| | F4 · Bank, Laibung und die beiden Wasserspuren sind kaum zu trennen. | **teilweise** · Hellerer Zement und Laibungsputz. Die Ablaufspuren bleiben an den beiden Bankenden. Ihr Kontrast ist im Spiel zu prüfen. |
| | F5 · Der Ablauf links und die Schellen verschwinden vor dem dunklen Rand. | **teilweise** · Hellere Bögen, Muffen und Schellenbänder. Das gerade Rohr behält sein Scanmaterial. |
| nah-dach | D1 · Die Pfannen liegen im Baumschatten fast schwarz. | **behoben** · Die Pfannenkarte und die Glasur sind neu abgestimmt. Die Verdeckung des Fotomaterials wirkt schwächer. |
| | D2 · Die unteren Reihen enden wie mit dem Lineal gezogen. | **teilweise** · Einzelne Pfannen in den inneren Reihen sind um 14 bis 26 mm zur Rinne gerutscht. Die Traufreihe bleibt durchgehend unterstützt. |
| | D3 · Das Moos wirkt wie verstreute Punkte. | **teilweise** · Längere Polster an den Wasserkehlen und quer an den Überdeckungen. Die Einzelpolster sind vereinfacht. |
| | D4 · Auf dem Flicken dominieren parallele Roststreifen. | **teilweise** · Hellere Blechkarte und kürzere, verschieden lange Rostspuren ab den Schrauben. Die Wellung bleibt regelmäßig. |
| | D5 · Unter der Deckung fallen Rinne und Traufbohle zu einem schwarzen Strich zusammen. | **teilweise** · Helleres Zink, Holz und Halter. Die tatsächliche Trennung im Traufschatten ist offen. |

### Lichtrechnung für das Musterhaus

Die Werte der Leitung vom 27.12.2026 für den Putz links vom Tor liefern den Ausgangspunkt. Die Berechnung in [musterlicht.test.ts](../tests/musterlicht.test.ts) verwendet ein 32 × 40 Punkte großes Feld zwischen den beiden linken Öffnungen. Punkte im Abstand von 25 mm ab x = −3,48 m und y = 1,35 m relativ zur Schwelle. Der Test liest UVs, Eckfarben sowie die auf 512 px abgetasteten WebP-Karten. Die Rückstrahlung ist der mit 0,2126 / 0,7152 / 0,0722 gewichtete Mittelwert des linearen RGB im Prüffeld. Die Vorgabe von 0,5 bis 0,7 für hellen Kalk stammt von Flo.

| Putz | Spielrunde 3 | Spielrunde 4 |
|---|---:|---:|
| Rückstrahlung im Feld | 0,353 | 0,544 |
| Diffuser Anteil mit Verdeckung und Metallanteil, linear RGB | 0,208 / 0,180 / 0,128 | 0,507 / 0,453 / 0,339 |
| ort-0, Ziel 77 / 68 / 50 | 35 / 29 / 19 im Spiel | ca. 77 / 69 / 53 errechnet |
| Nahbild | 54 / 47 / 35 im Spiel | ca. 105 / 97 / 82 errechnet |

Die bisherige Farbkarte allein kam auf rund 0,40. Die Farbe an den Wandpunkten senkte den Wert im Prüffeld weiter. ARM-R lag über die Karte gemittelt bei 0,513. Three.js multipliziert das indirekte diffuse Licht einmal mit diesem Faktor. Die drei Œntaler Felder aus [register.json](../public/ortlicht/register.json) und den zugehörigen Binärköpfen liegen außerhalb der Halle. Das Himmelslicht bleibt unverändert. Die Rolle des Eigenschattens lässt sich ohne Spielaufnahme nicht isolieren. Die Prognose rechnet die Mittelwerte der Leitung mit der [AgX-Kurve](../src/scenes/tonwert.ts) zurück, skaliert jeden linearen Kanal mit dem Verhältnis der diffusen Anteile und wendet die Kurve erneut an. Sie setzt gleiches einfallendes Licht voraus und vernachlässigt Glanz, Streuung innerhalb des Ausschnitts und Änderungen der Schatten. Es gibt keine zusätzliche Lichtquelle und kein Selbstleuchten der Oberflächen.

Die Gewichtung der Verdeckung von 0,32 für Kalk, die übrigen Werte in [dorfheute.json](../content/dorfheute.json), die Farbkorrektur im [Konverter](../tools/mustermaterial.mjs) und die Profilmaße sind Setzungen. Die Reflexion folgt dem Blickwinkel mit einem angenommenen Brechungsindex von 1,5 und zwei Glasflächen. Die Kronenmaske spart einen weiteren Szenendurchlauf. Sie ersetzt die Positionen der echten Bäume im Spiegel. Auf der Front hatten 43 Dreiecke umgekehrte Texturkoordinaten. Ein weicher Übergang zur ebenen Projektion am Ausbruch reduziert den Befund auf null.

### Umfang und Nachprüfung

| Statischer Aufbau der Halle | Spielrunde 3 | Spielrunde 4 |
|---|---:|---:|
| Dreiecke | 245.549 | 243.542 |
| Netze einschließlich Instanzpuffer | 137 | 143 |
| Bauteile einschließlich Scans | 6.732 | 6.087 |
| 18 Fotokarten | 3.707.854 Byte | 4.022.008 Byte |
| Zubehörpaket | 1.938.248 Byte | 1.938.248 Byte |

[Montageprüfung](../tests/musterhaus.test.ts) mit echtem Grundriss und Gelände, Eckpunkten und Schwerpunkten der Dreiecke in den sichtbaren Puffern, Kontaktketten bis zum Boden mit 1 mm Toleranz und direkten Anschlüssen. Die mittlere Werkbankbohle erhielt zwei Querriegel, das Holzlagerdach zwei Pfetten. Der Test prüft keine Traglast, keine Verdeckung pro Pixel und keine losen Teilflächen innerhalb eines einzelnen Scannetzes.

Vorherbilder liegen unter `.cache/bilder/D1635/1684/spiel-r4/`, der Prüfexport unter `.cache/muster/spiel-r4-fassade/halle.glb`. Der GLB enthält den Aufbau und die Karten. Die dynamische Glasreflexion läuft nur im Spiel. Blender blieb auf Anweisung aus. Für die Abnahme gelten die [Spielkameras](#im-spiel-prüfen) von ort-0, nah-tor, nah-fenster und nah-dach. Nachherbilder, Bewegung, tatsächliche Zeichenaufrufe und Bildzeiten am M1 sind offen. Die Vorgabe bleibt höchstens 2 ms mehr Bildzeit.

Geändert in Spielrunde 4 wurden die sechs Dateien für Bau, Halle, Wand, Dach, Werkstatt und Garten unter `src/scenes/Muster*`, die sechs Diffuse-Karten unter `public/material/dorf-1684-*`, `content/dorfheute.json`, `src/data/schema.ts`, `tools/mustermaterial.mjs`, `tools/musterexport.ts`, beide Mustertests, `package.json`, die Register in tests und docs sowie die Herkunft. Straßen, Nachbarhäuser, Fernfassung und Spielregeln bleiben auf dem Stand der Spielrunde 3.

## Vorheriger Stand · Spielrunde 2 bis Cycles 7

Am 27.12.2026 betrifft der neue Stand ausschließlich die Halle im Œntal. [Zum Haus](http://127.0.0.1:4200/?region=oental&absetzen=696.3,-656.8,0&zeit=.4&dorfheute=1). Die drei festen Kameras stehen unten unter „Im Spiel prüfen“. Die Leitung entscheidet über das Spielbild und die Freigabe. Die folgenden Bewertungen beziehen sich auf den jeweiligen Fehler im Vergleich der Spielbilder aus Runde 2 mit dem Cycles-Modell aus Runde 7. Licht, Gelände und Hintergrund sind nur angenähert. Die drei Spielbilder für den direkten Vergleich in der Engine stehen noch aus.

## Fünf Stellen je Nahbild

Ausgangsbilder unter `.cache/bilder/dorf/r2/`, Zielausschnitte z1 bis z3 unter `.cache/bilder/dorf/r1/`. Lokale Bildpaare unter `.cache/bilder/D1635/1684/`. Die Dateinamen unterscheiden die Renderer.

| Bild | Stelle in Runde 2 | Befund in Cycles, Runde 7 |
|---|---|---|
| nah-tor | T1 · Glatte Streifen, Rost hängt als weicher Balken im Metall. | **teilweise** · Sicken und durchgehende Endleiste sind lesbar. Rost an Nieten und Schnittkanten ist bei 900 px schwach. |
| | T2 · Der dicke dunkle Rahmen verschluckt Schiene, Sturz und Schwelle. | **behoben** · Sturz, zurückgesetzte Führung und abgesetzte Schwelle sind getrennt erkennbar. |
| | T3 · Die Bank leuchtet als ganzer Block, der Werkzeugplatz bleibt leer. | **teilweise** · Die Lampe beleuchtet die Arbeitsplatte, im Regal stehen Kisten. Die Werkzeuge sind aus der Frontansicht schwer auseinanderzuhalten. |
| | T4 · Am Sturz erscheint ein runder Fleck ohne Bruchkante, der Riss steht für sich. | **teilweise** · Risse setzen an Ecken an, die Ausbruchkante wirft Schatten. Der große Ausbruch links bleibt zu gezackt. |
| | T5 · Die Wiese endet scharf an der Wand. Weg und Beet wirken unbenutzt. | **teilweise** · Spur mit Kies, Sockelgras, Draht und zwei Blattformen sind sichtbar. Das Beet bleibt regelmäßig, der Geländevergleich ist auf den Prüfboden begrenzt. |
| nah-fenster | F1 · Breiter flacher Rahmen ohne Griff und Dichtprofil. | **behoben** · Flügel, schmaler dunkler Falz, Griff und zurückgesetzte Scheiben sind zu unterscheiden. |
| | F2 · Graues Glas mit einem schwebend wirkenden Querbalken dahinter. | **teilweise** · Zwei bepflanzte Töpfe stehen auf der Innenbank. Die Scheiben spiegeln nur schwach. |
| | F3 · Fensterbank und Wand bleiben auch an den Abtropfpunkten sauber. | **behoben** · Gesetztes Gefälle nach außen, Schatten unter der Kante und dunkler Ablauf an der rechten Ecke. |
| | F4 · Fünf parallele Bretter zeigen senkrechte Maserung und keine Befestigung. | **behoben** · Die Bretter liegen unterschiedlich schräg. Fasern laufen längs, Nägel sitzen vor den Anschlaghölzern. |
| | F5 · Kantiges Fallrohr, kaum Wasserspuren an den Schellen und am Sockel. | **teilweise** · Im Seitenbild mündet der Bogen im Fass. Feuchte an der Wand ist ausgeprägter als an den einzelnen Schellen. |
| nah-dach | D1 · Gleichfarbiges Pfannenraster mit schwarzen Linien. | **teilweise** · Unterschiedliche Pfannen, Überdeckung und Flechtenfarbe in den Fugen. Die Reihen bleiben regelmäßig. |
| | D2 · Am First und seitlichen Rand fehlt ein lesbarer Abschluss. | **teilweise** · Firstkappen, Klammern und Ortgang sind vorhanden, frontal bleibt der Abschluss schmal. |
| | D3 · Das helle Blech hat orange Streifen und keine sichtbaren Schrauben. | **teilweise** · Zwei überdeckte Bahnen mit Rost ab Schraublöchern. Einzelne Köpfe sind im Dachbild kaum auflösbar. |
| | D4 · Die zwei Module wirken aufgelegt, ein Anschluss fehlt. | **teilweise** · Rahmen und Abstand zum Dach sind zu sehen. Das Kabel unter dem Rahmen ist in dieser Ansicht verdeckt. |
| | D5 · Unter der Rinne liegt ein schwarzer Streifen ohne erkennbare Tragkonstruktion. | **behoben** · Das zusätzliche Seitenbild zeigt Sparrenköpfe, Rinne, Halter und den Anschluss des Fallrohrs. |

## Bildprüfung und Korrekturen

Ein Aufruf je Runde nach dem Export, keine parallelen Blender-Prozesse. Der erste Start in der Sandbox brach nach `ArchWarn: ARCH_CACHE_LINE_SIZE != Arch_ObtainCacheLineSize()` mit `Writing: …/blender.crash.txt` ab. Die Ursache ist daraus nicht ableitbar. Der freigegebene lokale Offline-Lauf funktionierte. Blender 5.2.0, Cycles auf der CPU, 900 × 600, vier Samples, Entrauschung, Zeitlimit 65 s je Bild. Die drei Kameras aus `.cache/dorfbild.mjs` verwenden den vertikalen Spielwinkel 55°. Beleuchtung als Setzung mit warmem Sonnenlicht und kühlem Himmelslicht. Keine Nachbarhäuser oder Bäume im Export.

| Lauf unter `.cache/muster/` | Fünf auffällige Punkte und Folgeänderung |
|---|---|
| r3 | Wiederholte Putzausbrüche, braunes Tor, dunkle Bank, milchiges Fenster, glattes Flickblech. Grundputz gemischt, Stahlton und Lampe geändert, Glas dünner getönt und Befestigungen ergänzt. Der Hof fehlte noch. |
| r4 | Dunkle paarige Putzflecken, zu blaues Metall, schwarze Brettzwischenräume, senkrechte Einzelranken, Schatten unter der Wegspur auf der ebenen Prüfplatte. Neue Bruchkonturen, neutralerer Stahl, Brettlage und Seitentriebe, Geländeprobe aus der Spielwelt. |
| r5 | Gerade Kante des großen Schadens, ähnliche Schäden auf beiden Seiten, schwache Bankabläufe, helle Moospunkte, Holzstoß abgeschnitten. Veränderte Bruchränder, eine Leckspur, geänderte Feuchte und Moosfarbe, zusätzliche Kamera schräg von links. |
| r6 | Glatte Holzscheiben, fehlender Rindensaum, fehlende Trocknungsrisse, freier Streifen am Lager, wenig Farbwechsel im Stirnholz. Ringprofil, dunkler Rand, Riss, einzelne Grasbüschel und vier Holzfarbtöne ergänzt. |
| r7 | Priorität für die Spielprüfung haben der gezackte Putzrand, schwache Reflexe, der dunkle Werkraum, gleichmäßige Pfannenreihen und der Übergang vom Beet zum Gelände. Details je Stelle oben. |

```sh
node --import tsx tools/musterexport.ts neuer-lauf
/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --offline-mode -P tools/musterblick.py -- neuer-lauf
```

Der Export enthält das Haus mit den gepackten Modellen, Texturen in PNG und Instanzlagen. Die Lichtquelle und der Ausschnitt des tatsächlichen Höhenfeldes kommen für Blender getrennt aus `licht.json` und `boden.json`. Das Spiel lädt nur die WebP-Karten und das gepackte Zubehör. Der 53-MB-Prüfexport bleibt in `.cache/muster/r7/halle.glb`.

## Bau, Grenzen und Prüfung

Der Hausgenerator liefert die Torachse, Schwelle und unveränderte Fernfassung. Die örtlichen Maße der zehn Fenster und des Wandrings stammen aus dem Aufmaß von 1684. Die schiefe Achse des Deckfeldes wich um 4,65° von der Torwand ab. Die neue Dachachse verläuft parallel zur Wand, mit gerundet 5,64 m Firsthöhe über der Schwelle, 5,735 m Lauf und 1,76 m Fall. Sonstige Profilmaße, Verwitterung, Werkstatt und Pflanzen sind Setzungen. Für Putz, Unterputz und Sockel gelten 3,2 / 2,1 / 2,8 m pro Karte mit großräumig verschobenen UVs und ortsabhängiger Abdunklung. Quellen und Lizenzen in [HERKUNFT](../assets/HERKUNFT.md).

Die Rinne fällt mit 3 mm/m zum Ablauf. Das Fass hat 86 mm Freibord, das Beet 1,80 × 0,65 m. Der Holzstoß nutzt die Berührungskreise der benachbarten Scheite. Die kantige Rinde greift stellenweise in den Nachbarn. Wasser, Feuchte, Pflanzen und Stapel sind statisch. Es gibt keine Berechnung von Abfluss, Traglast oder Wuchs. Das Licht an der Werkbank ist als Punktlicht mit 4,8 cd und 1,62 m Reichweite angesetzt. Es wirft im Spiel aus Kostengründen keine eigenen Schatten. Das Tor bleibt im Spiel gesperrt. Hofteile sind Sichtgeometrie, damit die vorhandenen Kollisionen und Wege unverändert bleiben.

Die Nahfassung wird bei Annäherung ab 66 m geladen und bei 42 m eingeschaltet. Beim Weggehen wechselt sie bei 45 m auf den bisherigen Grundkörper zurück. Das ist ein harter Wechsel. Nur das Œntal mit `dorfheute=1` erreicht diese Auswahl. Die bisherigen Talanteile aus Runde 2 bleiben gleich.

| Statische Prüfung | Runde 2 | Runde 7 |
|---|---:|---:|
| Dreiecke des isolierten Hauses in Tornähe | 56.498 | 245.549 |
| Netze für diesen Aufbau vor Sichtprüfung und Schattenpässen | 6 einschließlich gemeinsamer Instanzpuffer | 137 |
| Fotokarten neu | – | 3.707.854 Byte |
| Modellpaket neu | – | 1.938.248 Byte |

Runde 2 errechnet aus der Hauskachel mit 2.334 Dreiecken, 1.606 Pfannen zu 32 Dreiecken und 2.772 Dreiecken der vier Zubehörformen. Runde 7 aus [musterhaus.test.ts](../tests/musterhaus.test.ts). Der Test lädt das Modell nach derselben Meshopt-Kompression wie der Produktionsbau. Er gleicht alle Dreiecksschwerpunkte samt Instanzmatrizen der 6.732 Teile mit den sichtbaren Puffern ab und prüft Kontaktketten über Dreiecke zum Gelände mit 1 mm Toleranz. Er erkennt keine Verdeckung einzelner Pixel und keine losen Teilflächen innerhalb eines zusammengefassten Scannetzes. Zeichenaufrufe und Bildzeiten vorher und nachher, Kamerafahrt, Sicht im Kampf und die Abnahme des Spielbilds bleiben bei der Leitung. Zielwert für diese Runde ist höchstens 2 ms mehr Bildzeit.

Geändert wurden `src/scenes/Muster*`, `RegionsSzene.tsx`, `content/dorfheute.json`, `src/data/schema.ts`, `tools/muster*`, `tests/musterhaus.test.ts`, `package.json`, `vite.config.ts`, die Register, Herkunft, Fotokarten und das Modellpaket. Keine neue Änderung an Straßen oder anderen Häusern.

Die Halle verwendet im Nahbereich 1.582 Pfannen, 38 Firstkappen, 38 Sparren, zwei überlappende Reparaturbleche, 42 Blechschrauben und 49 unterschiedlich dicke Holzabschnitte. Der gemessene Rohrquerschnitt des Scans wurde auf die Halle skaliert. Rinnenschale und Bögen sind passend zum Gefälle gebaut. Die offenen Bereiche am Fenster und hinter dem Tor sind Nischen. Das Haus hat keinen vollständig begehbaren Innenraum.

## Archiv der zweiten Runde

## Die zehn größten Abweichungen vor dem Umbau

Vergleich von `.cache/bilder/dorf/r1/ort-0.png` mit [Flos Zielbild](bilder/zielbild/d1621-dorf.png) und den Ausschnitten z1 bis z5.

| Nr. | Bildbefund am 27.12.2026 | Stand |
|---|---|---|
| 1 | Die Hallenwand zeigt wiederkehrende Steinlagen und dunkle Flecken. Im Ziel liegen wenige Ausbesserungen und Risse auf ruhigem Putz. | **teilweise** · Neuer Putz ohne Steinfarbe und Steinrelief, Schmutz an Sockel und Rohr, Risse am Sturz. Häufigkeit der Flecken im Bild offen. |
| 2 | Der Dachrand ist eine gerade Platte. Gewölbte, überdeckte Pfannen und Moosfugen fehlen im Umriss. | **behoben** · Zwei Deckfelder an 1684. Die erste Reihe greift über die nächste. Moos nur als Färbung am Falz. |
| 3 | Auf der vorderen Dachhälfte fehlen der rostige Wellblechflicken und zwei gerahmte Solarmodule. | **behoben** · Der Test findet das gewellte Rostblech und beide Module auf der Torseite. Tragleisten ersetzen dort die Pfannen. |
| 4 | An der Traufe fehlen Rinne, Halter, gekröpftes Rohr und blaues Fass. | **behoben** · Halbrinne, Bandeisen und Rohr. Rohrmündung am Testhaus innerhalb des Fassrandes. |
| 5 | Im schwarzen Fenster fehlen Laibung, breite Flügel, Reflex und Innenraum. Daneben fehlt das vernagelte Fenster. | **teilweise** · Flügel, Bank und Scheibe in 21 cm Tiefe, zweite Öffnung mit Brettern. Der Raum hinter Glas und der Himmel sind angenähert. |
| 6 | Das Tor verschwindet im Schatten. Die Werkbank steht im Schwarz, Boden, Rückwand, Regal und Arbeitslicht fehlen. | **teilweise** · Halb geöffnetes Sektionaltor mit Schienen, eingerichtete Raumnische mit Boden, Rückwand und Leuchte. Beleuchtung am M1 offen. |
| 7 | Die Halle steht ohne Holzstoß und eingefasstes Gemüsebeet auf kahlem Boden. | **behoben** · Der Test findet 57 Scheite und das Beet trotz Straßen- und Gebäudeprüfung. |
| 8 | Der helle Wohnblock gegenüber hat weder Balkone noch sichtbaren Dachbruch oder überhängende Ranken. | **teilweise** · Balkone, Dachloch, Schüssel und 3.599 Blattinstanzen an 1709. Farbe und Deckung aus der Spielkamera offen. |
| 9 | Links fehlt das ausgeschlachtete Auto. Die Fahrbahn wirkt zusammenhängend und die Ränder sind kahl. | **teilweise** · Wrack an der Zufahrt, Schollen und bewachsene Fugen. Die Straßenoberfläche behält ihre Trittfläche. |
| 10 | Vom linken Dach zieht ein dunkler Balken quer durch den Himmel. | **behoben** · Acht Prüfstrahlen sind frei, der Kontrollstrahl trifft die Untersicht. Der Kamerabogen ist angenähert. |

**Behoben** bezeichnet den im Generator oder am konkreten Haus geprüften Fehler. Die visuelle Abnahme aller zehn Punkte einschließlich des Vergleichs mit z1 steht aus. Die bereitgestellten Bilder zeigen ausschließlich den Stand vor dieser Runde.

## Ursachen vor der Änderung

Der Test `tests/dorfmuster.test.ts` lief zuerst gegen Runde 1 mit denselben Welt- und Straßendaten. Die Toröffnung von Garage 1684 liegt bei (703,156 / −666,378) m. Die Garage und der Wohnblock 1709 liegen im bisherigen 90-m-Radius. Der Schalter erreicht den Generator. Der Test fiel mit **0 statt 2 Modulen** durch. Mit Straßenprobe gab es kein Fass und kein Beet. Ohne Straßenprobe lag das Fass an der Rückwand. Die Auswahl bewertete den Torzugang nicht. Der Solarwurf 0,26056 lag knapp über 0,26, der Flickenwurf 0,92797 über 0,64. Holz und Beet verlangten ein Wohnhaus. Der Torraum benutzte die abgedunkelte Ruinenfarbe. Der normale Weltstart hatte den Parallaxenraum hinter den Scheiben ausgeschaltet. Auf Putz wirkten immer noch Steinrelief und Ausbruchmaske.

Haus 1709 lag trotz seiner Größe vollständig in der Pflegestufe 0. Der Test fand 0 Blätter. Balkone waren nur an der Türwand gegenüber möglich. Die Winkelbauweise übersprang den Dachbruch. Am linken Haus 1716 traf der rechnerische Strahlschnitt die Unterseite der Winkelrinne, 14 cm unter der Traufe.

Die Zufahrt war für Autowracks gesperrt. Zudem schloss der alte Abstand von 30 m zu allen Orten das Materiallager aus. Am Asphalt verschwanden feine Risse mit wachsender Pixelfläche. Der neue Filter hält auch breitere erdige Fugen vor. Die Proben betreffen die OSM-Wege 33288843 und 1421212162.

## Umsetzung und Annahmen

Die Maße sind Setzungen für die Darstellung, soweit sie nicht aus dem Grundriss, LoD2, [ADR-0017](adr/0017-verfall-erzaehlt-zeit-flut-und-bewohnung.md), [Bauwelt](design/BRACHLAND_Bauwelt_v1.md) oder den [Maßreferenzen](../content/massstab.json) stammen. Auswahl und Werte stehen in [dorfheute.json](../content/dorfheute.json). Die Hausnummern sind Indizes für die Tests. Die Spielregeln verwenden Hausdaten und Seed.

**A · Werkstatt bis Runde 14.** Genutzte moderne Einzelgaragen ab 9 × 5 m erhalten Vorrang für die Ausstattung. Die vorhandene Torachse bestimmt die Hofseite. Die Halle behält ihr 2,60 m breites Tor. Wo Platz bleibt, kommt neben dem Fenster eine vernagelte Öffnung hinzu. Die äußere Flügelkante liegt mindestens 13,2 cm hinter der Wand. Die Werkstatt ist eine 1,42 m tiefe Nische. Der Lauf durch das Tor bleibt gesperrt. Licht an Bank und Wand ist eine Materialnäherung für indirektes Licht, mit Kontaktabdunklung an Boden, Traufe und Bank. Die Leuchte wirft keinen dynamischen Schatten. Die Reflexion nähert den Himmel an, hinter intaktem Glas liegt der vorhandene Parallaxenraum mit Leinen und Möbeln. Hinter fehlendem Glas sitzen räumliche Wände.

Die Betonpfannen haben rund 30 cm Deckbreite, 34 cm Reihenschritt und 6,2 cm Übergriff. Das Blech liegt auf drei Leisten über der Schalung. Zwei Schienen mit Haken tragen die Module. Die Rinne hat 7,5 cm Radius. Das blaue Fass ist oben offen, das Rohr endet 5 cm unter dem Rand. Das Gefälle innerhalb der Rinne, Wassertransport und Traglasten werden nicht simuliert. Fass, Holzunterstand und Beet benutzen Geländeproben. Bei zu großer Neigung oder belegter Stellfläche entfällt eine Gruppe. Das ist eine statische Aufstellprobe. Die Tests decken einzelne Anschlüsse und Standorte ab, keine lückenlose Prüfung aller Kontaktflächen.

**B · Wohnblock und Wuchs.** Als Ausnahme zur Pflegezone gelten unbesetzte Mehrgeschosser ab 780 m² und 25 m Abstand zu Bewohnern, sofern Typ und Nutzung passen. Das ist eine Annahme aus z4. Am Winkelbau öffnet der Generator Dachhaut und Untersicht im selben Feld. Restholz setzt am Tragwerk an. An langen Südwänden sitzen 1,08 m auskragende Balkone. Efeu und Wein laufen über Stängel mit einzelnen Blättern. Jungwuchs aus Birke, Esche und Holunder erhält Halt im Boden oder in einer Humustasche. Feuchte, Lichtplatz und Wuchshöhen sind Näherungen. Der Test für 1057 sucht Laub an der Türwand, der für 1709 prüft auch den freien Dachbruch.

**C · Straße und Wrack.** Die Fahrspur bleibt im 150-m-Bereich frei, außerhalb nehmen Aufbruch und Bewuchs zu. Eine Zufahrt ohne Belagsangabe ab 3,8 m Breite gilt für die Darstellung als ehemals gebunden. Fugen und Schollen ändern die Oberfläche optisch. Die vorhandenen Pkw nutzen das Kleinwagenmodell aus dem Bestand. Bei der Werkstatt liegt das zusätzliche Gerippe ungefähr bei (680,05 / −677,73) m neben der Straße. Annahme für ausgeschlachtete Teileträger an Zufahrten sind mindestens zwei Nutzungsorte im Umkreis von 38 m, 12 m Mindestabstand zu diesen Orten zuzüglich Fahrzeugradius und 52 m zum nächsten Wagen. Die Schweller folgen dem Gelände. Damit die bisherigen Kollisionskreise und Wege erhalten bleiben, ist das zusätzliche Gerippe durchquerbar. Die vorhandenen massiven Wagen behalten ihre Sperren.

**D · Tal.** Der Generator schätzt die Epoche aus OSM-Art, Abmessungen, Dach und Seed. Die Steckbriefe haben Vorrang. Von 115 bis 150 m werden mit 36 % Wahrscheinlichkeit weitere Häuser aufgegeben. Außerhalb entfallen vor der Ruinenprüfung 22 % auf verlassen und 78 % auf verfallen. Sondermodelle, Kirchen und eigene Fassadenprofile behalten Ausnahmen. Einzelpfannen sind auf geeignete ebene Felder begrenzt. Komplexe amtliche Dächer, Walm- und Flachdächer erhalten keinen pauschalen Pfannenüberzug. Pfannen blenden über 21–34 m, instanziertes Zubehör und Pflanzen über 62–82 m aus. Die Fensterprofile nutzen die Nahstufen der Hauskacheln. Bei erschöpften Instanzpuffern können Gruppen entfallen. Sichtbare Übergänge, Kampfsicht und Bewegung müssen im Spiel geprüft werden.

## Bestand und Prüfgrenzen

[Bestandstest](../tests/dorfheute.test.ts) im Œntal, je 2.019 gezeichnete Hauptkörper. Anteile sind gerundet. Die mittlere Spalte stammt aus dem ersten Arbeitsstand.

| Zustand | Schalter aus | Runde 1 an | Runde 2 an |
|---|---:|---:|---:|
| 0 gepflegt | 25 (1,24 %) | 205 (10,15 %) | 203 (10,05 %) |
| 1 verlassen | 766 (37,94 %) | 412 (20,41 %) | 411 (20,36 %) |
| 2 verfallen | 1.081 (53,54 %) | 1.265 (62,65 %) | 1.268 (62,80 %) |
| 3 Ruine | 147 (7,28 %) | 137 (6,79 %) | 137 (6,79 %) |

Bis Runde 14 stimmten alle zuvor erfassten Tür- und Toröffnungen mit Schalter in Position, Ausrichtung, Breite, Schwelle und Sturz überein. Haus 509 nutzte für die Füllungen seiner ausgebauten Tür noch das dunkle Referenzholz. [Ortsprobe](../tests/dorfmuster.test.ts) für 1057, 1103, 509 und 1871 prüft Türblatt, Putzfarben vor Beleuchtung und Laibungen. Talweit prüft der Bestandstest bei den generierten Dorfhäusern Dach-, Wand- und Sockelfarben vor der Beleuchtung. 1.873 Häuser haben auswertbare Putzflächen. Keine Überschreitung der gesetzten Schwellen in linearem RGB. Für Blau gilt B > 1,12 R und B > 1,10 G, für Rosa R > 1,35 G und B > 1,10 G. Für Grün gilt G > 0,15 und G > 1,22 R und G > 1,2 B. Der Türtest im Tal sucht je Haus mit Eingang mindestens ein Türblatt oder Tor. Die frühere grüne Dachkante wird im Material begrenzt. Ob Blau, Rosa, leuchtende Bänder und schwarze Durchgänge in jeder Ansicht verschwunden sind, bleibt **offen**.

| M1 bei gleicher Kamera und Ladezeit | Aus | An |
|---|---|---|
| Bildzeit in ms | nicht gemessen | damals nicht gemessen, aktuelle Grenze siehe Runde 6 |
| Dreiecke pro Bild | nicht gemessen | nicht gemessen |
| Zeichenaufrufe pro Bild | nicht gemessen | nicht gemessen |

Kein Browser- oder GPU-Lauf in dieser Arbeitskopie. Bildpaare, Bewegungsprüfung und Messung liegen bei der Leitung. Ohne Schalter bleiben die bisherigen Generatorpfade aktiv. Bildgleichheit und Laufzeit ohne Schalter sind nicht gemessen.

## Im Spiel prüfen

[ort-0 mit Musterhaus](http://127.0.0.1:4200/?region=oental&absetzen=696.3,-656.8,0&zeit=.4&dorfheute=1) bei 1536 × 1024, jeweils fünf Sekunden nach Anzeige der Ladezeit. Für die Gegenprobe `&dorfheute=1` weglassen und neu laden. Weitere Werte für `absetzen` sind `1486,-702,60` (ort-1), `1346.55,420.43,-65.6` (ort-2) und `362,-485,-71` (ort-3). WASD zum Gehen, Q/E zum Drehen, T/G für die Blickhöhe, F3 für Messwerte.

| Nahprobe | Zusatz zur Adresse von ort-0 |
|---|---|
| Tor | `&kamera=699.4,60.9,-662.3,703.2,60.4,-666.4` |
| Fenster | `&kamera=698.4,60.9,-666,700.8,60.8,-668.55` |
| Dach | `&kamera=697.7,63.4,-660.5,704.2,62.9,-667.5` |
| Wohnblock | `&kamera=688,60.8,-680,684,61.5,-705` |

## Nachstellung zu Runde 15

Am Bild nachgestellt (27.12.2026): Die vernagelte Öffnung hat ein eigenes Maß von 1,04 × 1,34 m (`brettBreiteM`, `brettHoeheM`), der Sturz liegt auf der Höhe der Nachbarfenster. Sechs Bretter sitzen außen auf dem Putz und decken die Laibung, genagelt in die Hölzer dahinter. Der Stahlrahmen am Tor ist hell statt fast schwarz. Projektion bei ort-0: Bretter 84 × 93 gegen 83 × 90 im Zielbild.

## Technische Prüfungen

TypeScript mit `npx tsc --noEmit`, die fünf Dorftests, `winkeldach`, `hausfront`, `hauszugang`, `hausausbau`, `hausindex`, `hauskacheln`, `haustuerstandort`, `hausspar`, `strassenwuchs`, `strassenquerschnitt` und `siedlungsreste`. Beim letzten Test lag der Vite-Cache im Arbeitsordner. Die Sandbox blockierte Vites WebSocket auf Port 24678. Die lokalen Modell- und Standortprüfungen liefen für alle drei Regionen durch. Der Hausshader wurde mit Platzhaltertexturen als Quelltext zusammengesetzt, die GPU-Kompilierung ist offen. Der strenge Indexlauf meldet 0 harte Befunde und 29 Warnungen zu Aktualität, Navigation und Routing. Das Ledger enthält keine doppelten IDs.

## Geänderte Bereiche des gemeinsamen Arbeitsstands

- Daten und Prüfung in `content/dorfheute.json`, `src/data/schema.ts`, `tools/validate.ts` und `tools/spielwelt.ts`.
- Hausbau in `src/world/terrain.ts`, `hausmaterial.ts`, `winkeldach.ts`, `winkeldetail.ts`, `dorfheute.ts`, `dorfteil.ts`, `dorfdeckung.ts`, `dorfwand.ts`, `dorfwuchs.ts` und `dorfzubehoer.ts`. Darstellung in `src/scenes/RegionsSzene.tsx`, `Dorfteile.tsx` und `Dorfpfannen.ts`.
- Straße in `src/world/baender.ts`, `bandmaterial.ts`, `strassenbrache.ts`, `strassenbewuchs.ts`, `strassenwuchs.ts`, `strassenfahrzeug.ts`, `strassenkulisse.ts`, `siedlungsreste.ts` und `restmodelle.ts`.
- Fünf Dorftests und `tests/winkeldach.test.ts`, `package.json`, Register in content, src, tests und docs sowie die gemeinsame Ledgerzeile D1635.
