---
last-reviewed: 2027-01-01
shelf-life-days: 90
owns: *.mjs, *.py
---
# D1656–D1663, D1680–D1682, D1686–D1688, D1690, D1710 und D1735 · Anprobe von Försterhemd, Weste und Hose, D1767 · dieselben Schnitte für den Wirt

Bauwerkzeuge für die Anprobe und die lokale Spielprobe. Alle Aufrufe im Repo-Stamm. Für jede Runde einen neuen Ausgabeordner verwenden.

```sh
node tools/schneiderei/koerper.mjs
python3 -B tests/schneiderei.test.py
python3 -B tests/weste.test.py
python3 -B tests/hose.test.py
Blender --background --factory-startup --python tools/schneiderei/hemd.py -- .cache/schneiderei/hemd-r8
Blender --background --factory-startup --python tools/schneiderei/weste.py -- .cache/schneiderei/weste-r3
Blender --background --factory-startup --python tools/schneiderei/hose.py -- .cache/schneiderei/hose-r3
```

Für eine weitere Figur (D1767), hier den Wirt. Maße in `schnittmasse.json`, Größe in `content/koerpergroessen.json`:

```sh
node --import tsx tools/schneiderei/koerper.mjs .cache/schneiderei/foerster-koerper foerster
node --import tsx tools/schneiderei/koerper.mjs .cache/schneiderei/wirt-kleid wirt
export SCHNEIDER_KOERPER=$PWD/.cache/schneiderei/wirt-kleid
Blender --background --factory-startup --python tools/schneiderei/hemd.py -- $SCHNEIDER_KOERPER/hemd-r2      # danach weste.py, hose.py
python3 -B tools/schneiderei/grundlage.py $SCHNEIDER_KOERPER/hemd-r2/hemd-hoch.glb $SCHNEIDER_KOERPER/grund/hemd-hoch.glb   # je Teil
Blender --background --factory-startup --python tools/schneiderei/tragbar.py -- $SCHNEIDER_KOERPER/tragbar
node --import tsx tools/schneiderei/wirt.mjs
```

| Datei | Aufgabe |
|---|---|
| `bund.py` | D1690 · Den Hemdrumpf am Formbund einstecken, verdeckte Dreiecke kürzen, Schnittpaare und radiale Eindringtiefe prüfen. |
| `stoffkarten.mjs` | D1690 · Vier CC0-Stoffkarten aus sechs bereitgestellten Scans einschließlich Lederreserve. Herkunft und Maße in [HERKUNFT.md](../../assets/HERKUNFT.md). D1841 · `scanlagen` liefert kachelbare Lagen für den GLB-Bau. Jute aus `MENSCHEN/hessian_380`, übrige Karten aus dem freigegebenen Schneiderbestand. D1845 · Die Feinfarbe folgt der Helligkeit des Scans abzüglich des örtlichen Mittels. `jackenkoeper` löst 21 × 20 Rapporte aus der Wollköperkarte für 100 mm Jackenstoff. |
| `tragbar.py` | D1690 · Hemd R8, Weste und Hose R3 auf den äußeren Schnittbahnen vereinfachen, Atlas und Fadenlauf in Metern, Cycles-CPU-Karten und Bildpaare. |
| `wirt.mjs` | D1735, D1767 · Hemd, Weste und Hose des Wirts, auf seinem eigenen Körper gefallen, in seine Figur einbauen: Kragen, Knöpfe, Taschen, Ausschnitt und Abrieb aus der Vorlage. D1844 · Das ganze Hemd behalten und den Fall am Tresen mit geglätteten Normalen in die Haltungsform packen. |
| `tresenpaket.mjs` | D1844 · Kleid, Hals und Korrekturform der Hände aus `tresen/` mit WebP-Karten in `public/figuren/held/m-wirt-tresen.glb` packen. |
| `tresen/tresen.sh` | D1844 · Gesamter Lauf für das Tresenkleid des Wirts, von der festen Ausgangshaltung bis zum fertigen Modell, rund zwei Minuten. Braucht `python3` mit numpy, scipy, opencv, matplotlib und pillow sowie clang. Zwischenstände in `.cache/tresen` oder `TRESEN_ARBEIT`. |
| `tresen/stand.ts`, `tresen/ausgang.json` | D1844 · Gestellte Netze, Gewichte und Knochen aus der Spielaufnahme schreiben. Mit `ausgang` in der festen Ausgangshaltung, damit das Ergebnis nicht vom vorigen Lauf abhängt. |
| `tresen/kam.py`, `tresen/formen.py`, `tresen/stand.py` | D1844 · Kamera des Zielbilds, z-Puffer-Zeichner, Netz- und Kurvenhilfen, Haut der linken Hand. |
| `tresen/kopfbild.py`, `tresen/kopflage.py`, `tresen/pose.py`, `tresen/form.py`, `tresen/haltung.py` | D1844 · Hautbild aus dem Modell holen, Kopf und Haltung aus abgelesenen Punkten lösen, Handform anpassen, Haltung in `content/lebendig.json` eintragen. |
| `tresen/kleid.py`, `tresen/halsbau.py` | D1844 · Weste, Hemd, Kragen, Ärmel und Lappen als Flächen in der Haltung bauen, dazu der Hals am offenen Rand des Gesichtsnetzes. |
| `tresen/tresenstoff.py`, `tresen/rast.c`, `tresen/mittel.py`, `tresen/mittel.json` | D1844 · Falten, Nähte, Gewebe und Verdeckung backen. `mittel.py` gleicht je Stoff einen Farbmittelwert ab, kein Bildinhalt des Zielbilds gelangt in die Karte. |
| `tresen/binde.py` | D1844 · Kleid, Hals und Handform in den Bindungsraum zurückrechnen und Gewichte vergeben. |
| `tresen/nah.py`, `tresen/schnitte.py` | D1844 · Schultern aus acht Winkeln zeichnen, schneidende Dreieckspaare und sichtbare Durchstiche bei 0° und ±30° zählen. |
| `schnittmasse.json` | D1767 · **Maßtafel je Figur** für Hemd, Weste und Hose in m. Ein neuer Bewohner braucht hier nur seine Maße, der Grundschnitt bleibt. |
| `figur.py` | D1767 · Maßtafel lesen, Aufstellung des Grundschnitts auf den Körper der Figur tragen und zurück. `SCHNEIDER_KOERPER` nennt den Ordner der Figur. |
| `wirtkoerper.mjs` | D1767 · Körper des Wirts nach g150-wirt-ganz-01, gleiche Ecken wie der Förster. Aufruf über `koerper.mjs <Ordner> wirt`. |
| `anlegen.py` | D1767 · Vor dem Fall die geheftete Bahn ohne Reibung auf ihre Schnittlängen bringen. Ohne diese Stufe blieben 33 % Dehnung im Stoff stehen. |
| `grundlage.py` | D1767 · Gefallenes Kleid einer Figur in die Lage am Förster legen, wo Nähte, Gewichte und Karten abgestimmt sind. |
| `koerperweg.mjs` | D1767 · Gegenstück für den Einbau: jede Ecke von der Lage am Förster zurück an die Figur, auf 0,12 mm genau. |
| `kopfform.mjs` | D1767 · Haar, Hinterkopf, Kiefer, Ohren und Hals des Wirts nach den beiden Kopfbildern. |
| `hautbild.mjs` | Haut und Haar des Wirts nach dem Zielbild (D1767): Falten und Stoppeln milder, Haut heller, Schläfen grau, nah und fern. Werte in `HAUT` |
| `knopfleiste.mjs` | D1767 · Fünf Knöpfe und fünf genähte Knopflöcher der Weste an den Stellen der Vorlage. |
| `taschen.mjs` | D1739, D1767 · Taschenleisten mit Dicke, Wulst und Steppnaht. |
| `hautdetail.mjs` | Hände, Hals und Lidstand des Wirts (D1767): Adern, Knöchel, Schmutz und Halsfalten als Farbe und Relief, Lider tiefer, Brauen gelöst, Wange und Kieferrand hängen. Werte in `RUHE` und `HANDTON` |
| `glattlegen.mjs` | Ärmelansatz glatt von der Schulter, Schlitzleiste an der Hose, Karten dort beruhigt (D1767). Glättung ohne Schrumpfen, sonst wird die Schulter schmaler |
| `gaengerhose.mjs` | Gefallene Hose der Brachgängerin (D1818) aus dem Stand zurück in die Bindepose: Gewichte vom Körper, Umfang je Höhe nach `schnittmasse.json`, Gesäßtaschen und Knieflicken. `node --import tsx tools/schneiderei/gaengerhose.mjs <hose-hoch.glb> <körperordner> <ziel.json.gz>` · D1839 Wadenanschluss mit Mehrlänge über Schaft und Zunge. D1845 lässt die Mehrlänge über Schaft und Zunge fallen. D1841 · Zwei vorgelegte Brüche, gewendeter Saum und Längenbegrenzung nach dem Kontakt mit dem Schaft. D1845 · Gerundeter Umschlag folgt innen dem Querschnitt der Außenbahn. |
| `gaengerabrieb.mjs` | D1841 · Doppelnaht, Kräuselung, Kantenabrieb in Schnittmetern und gemessenes Faltenrelief. Separate Spritzmaske für Hose und Stiefel. Aufruf im Bau über `heldfein.mjs` mit `ABRIEB`. D1845 · Kamerastrahlen auf Standdreiecke, lineare Farbfaktoren und getrennte Lehmfelder. Vier feste Projektionen der in fall.py gemessenen Höhe, nach Körpermaß und Handdrall. `feinprobe` interpoliert den örtlichen Farb-, Falten- und Fadenabgleich der Leitung. Eigene Nahtfelder für Passe, Tasche und Klappe. Lehmspritzer aus Lage und Achsen der 1–8 mm großen Flecke in Teilflächen zerlegt. `lederlinien` belegt die freie sechste Normalenlage mit Kappe, Ferse und Schaft. Die Steppnaht integriert 0,5 mm Zwirn über ein Texel. Die Faltenhöhe bestimmt den Abrieb. Die Nahtkarte speichert in Alpha die Deckung der aufgerauten Kante und der Knitterbrüche, getrennt von der linearen Fadendeckung in Rot. `fall.py .cache/schneiderei/fein --brueche` vermisst beim Bau die Mittellinien und Breiten auf den vier eingerichteten Ansichten. Das Feld neben der Klappe enthält das Schaftrelief. Für die folgenden Messungen die Rechenansicht mit `--voll` erzeugen. Die Auswertung nach der Rechenansicht liefert `python3 tools/schneiderei/fall.py .cache/schneiderei/fein --stoffprobe .cache/bilder/D1845` als stoffprobe.csv. Mit `--kantenprobe` anstelle von `--stoffprobe` entstehen zwölf Vergleiche Kante zu Stoff und vier Farbproben in kantenprobe.csv. Der Quotient beider Rechenproben überträgt die Änderung auf die bisherige Spielmessung. D1845 · bruchprobe vergleicht den gepackten Alpha-Kanal mit dem reinen Nahtabrieb in vier Feldern bei zwei Metern. |
| `umhaengetasche.mjs` | D1823 · Umhängetasche in gewachstem Leinen mit gerollter Decke, Stammstück für weitere Figuren · D1839 Durchhang zwischen den Ringen. D1845 verlegt Beutel, Ring und Umschlag zur linken hinteren Hüfte. D1841 · 27,4 cm Geweberapport, Abrieb aus der Kantenkrümmung. |
| `trocken.py` | Hose ohne Blender und ohne Sperre anlegen und fallen lassen, rund zwei Minuten je Versuch (D1818). `SCHNEIDER_KOERPER=<ordner> python3 tools/schneiderei/trocken.py <bild.png> [anlegen]` |
| `halskragen.mjs` | D1739 · Offener Hemdkragen am Hals des Wirts. `kopfrahmen` rechnet die Tafeln auf Kinn und Ohrbreite des jeweiligen Kopfes um (D1767). · D1839 Innenlagen, Rippbündchen, Tuch und Kapuze der Brachgängerin im Stand |
| `stiefel.mjs` | D1767 · Echter Stiefel der Figur im Stand als Auflage für den Hosensaum, Ausgabe `stiefel.json` neben `koerper.glb`. · D1839 Profil, Schleife und Rahmennaht im Gangkleid. D1845 passt Kappe, Fessel, Absatz und Sohle der Brachgängerin an G150 an. D1841 · Grundton für Leder und hellere Kappe. D1845 · Biegekehlen hinter der Kappe. |
| `kragen.mjs` | D1710 · Umlegekragen, offener Knopf und Leistenanschluss der Schneider-Nahfigur. Aufruf über `einkleiden.mjs --ausputz` oder den vollständigen Bau. |
| `ausputz.mjs` | D1690 · Westenecken, Umschlag, Flicken, Druckstelle und Normalen der Ärmel nach der Kreuzform. Aufruf über `einkleiden.mjs`. |
| `armzug.mjs` | D1690 · Korrekturformen über die Spielhaltungen berechnen und in die Nahdatei packen. |
| `zugausgleich.mjs` | D1690 · Hauptdehnung über die Gelenkgewichte entlang der Schnittbahnen in mehreren Spielhaltungen begrenzen. |
| `einkleiden.mjs` | D1690 · Hautgewichte, Rückrechnung in die Ruhehaltung, WebP, gemeinsame Schattenhülle und beide Entfernungen für den Förster. |
| `koerper.mjs` | Lokales MPFB-Grundnetz und Förstermaße aus dem Spiel. Schreibt und prüft `.cache/schneiderei/koerper.glb` und liefert `masse.json` daneben. A mit 45° Armabstand, Stand aus der Spielhaltung, zusätzliche Korrekturform für den Armweg. |
| `schnitt.py` | Flache Dreiecke, Nahtpaare, Fadenlauf in Metern und Anordnung der Teile in A. 30 mm über dem Schultergelenk als Setzung für den Weg über das Schulterdach, dazu 25 mm Mehrlänge. 14 cm Brustzugabe einschließlich der 48 mm in der Kellerfalte. |
| `hose.py` | D1686–D1688 · Vier Bahnen, Formbund, Schaftkontakt, Umschlag, Gürtel und Anprobe in der Standhaltung. |
| `hosenbesatz.py` | D1686–D1687 · Brauner Wollköper, Gesäßtaschen, Eingriffe, Schlitzleiste und zwei umstochene Knieflicken. |
| `fall.py` | D1686–D1688 · Gemeinsame Federrechnung für Weste und Hose aus D1681–D1682, wählbare Biege- und Druckfedern, flächenbezogene Masse, Reibung und Flächenkontakt. D1844 · Hemd und Weste beim Wechsel in die Stützhaltung nacheinander fallen lassen. D1845 · Höhen aus vier Ansichten im Auf_Stand, normalisierte Helligkeit und gemeinsame Lösung auf den Schnittbahnen. Bau über heldfein mit `UEBERMALUNG` (Vorlagenordner), Python über `PYTHON` mit NumPy, SciPy und OpenCV. Nach koerperbild mit `--gangkleid --deckung` für beide GLB liefert `fall.py .cache/schneiderei/fein --vergleich .cache/bilder/D1845` die Korrelation je Stück. |
| `weste.py` | D1680–D1682 · Flachschnitt, Anprobe im Stand über dem höchsten numerischen `hemd-r*` mit `hemd-hoch.glb`, Besatz und Export. |
| `westenbesatz.py` | D1682 · Zuschnitte von Taschen, Leisten und Brustflicken, Verteilung der Zusatzlast, Stichmarken und Farbproben für Loden und Stopftuch. |
| `hemd.py` | Nähfedern ohne Schwerkraft, Verbinden passender Nahtpunkte, Fall, Absenken und Setzen. Gibt im Fehlerfall den letzten gültigen Stand aus. `log.txt` nennt Zeiten, Nahtspalte vor dem Verbinden, offene Nähte, Dehnung gegenüber dem Schnitt und Eindringtiefe nach der nächsten Hautnormalen. |
| `besatz.py` | Übertritt, Manschettenkanten, Saumumschlag, Knöpfe, eingefasste optische Knopflöcher, doppelte Stichreihen und Kragenfasern nach der Simulation. |
| `setzen.py` | Statische Rechnung für die gedoppelten Partien, Kontakt am Kragen und Zugbegrenzung gegenüber dem Flachschnitt. Verwendet das NumPy in Blender. |
| `atelier.py` | Statisches `hemd-hoch.glb` und Cycles-CPU-Bilder `vorn.png`, `schraeg.png`, `hinten.png`, `aermel.png`, `grau.png`, `kragen.png` und `getragen.png` im Ausgabeordner. Die graue Probe übernimmt die Frontkamera. |

## D1690 · Lokale Spielprobe am 28.12.2026

Aus dem Repo-Stamm mit den drei abgenommenen Schnittmodellen, `koerper.glb` und `masse.json` aus den oben angegebenen Ordnern. Für R7 genügen der vorhandene R6-Atlas und die vier Kacheln. Bei einem neuen Blender-Lauf der Leitung einen eigenen Ausgabeordner verwenden und den Quellpfad für Node entsprechend anpassen.

```sh
# Nur für einen neuen Atlas und neue Scans
node tools/schneiderei/stoffkarten.mjs
Blender --background --factory-startup --python tools/schneiderei/tragbar.py -- .cache/schneiderei/tragbar-r5

# Spielprobe aus dem vorhandenen Atlas R6
node --import tsx tools/schneiderei/einkleiden.mjs .cache/schneiderei/tragbar-r6
node --import tsx tests/schneidertempo.test.ts
node --import tsx tests/schneiderbewegung.test.ts --schritte
node --import tsx tests/schneiderbewegung.test.ts --arme
```

Statt des gemeinsamen Blender-Laufs lässt sich derselbe Aufruf nacheinander mit `netz`, `karten` und `bilder` als letztem Argument starten. Die Stufen tauschen `stand.blend` im Ausgabeordner aus. Dort liegen auch `tragbar.glb`, die fünf PNG-Karten und `log.txt` mit Zeit je Aufruf, Dreiecken, px/cm und Abstand der Vorlagenpunkte einschließlich Innenstoff und Garn zur jeweils nächsten Fläche. Die Paare heißen `vorn.png`, `schraeg.png`, `hinten.png`, `kragen.png`, `knie.png` und jeweils `hoch-…` bei derselben Kamera. Cycles berechnet die Verdeckung im Prüfbild selbst.

- Die Schnittbahnen tragen innen die linearen Stoffmittel aus R3 in COLOR_0. Der Shader zeigt dort das Gewebe ohne äußere Nähte, Faltennormale und Außenverdeckung. Dadurch bleibt die Innenseite bei offenem Armloch im gleichen Zeichenaufruf. Die Grundbahnen sind einlagig. R9 ergänzt die Dicke an den freien Westenkanten. Besatz und Beschläge bleiben eigene Geometrie im selben Zeichenaufruf. Die erste UV verwendet den Atlas mit 2048 × 2048, die zweite den Flachschnitt in Metern. Setzungen sind 8 px Packrand und 6 px zum Fortsetzen der Randfarben. Stoffwerte in der verlustfreien Maske sind 0 Leinen, 40 Loden, 80 Wollköper, 120 Stopftuch, 160 Leder, 200 Horn und Garn, 240 Messing. Verdeckung, Rauheit und Metall liegen in RGB. Die Maske belegt die Emissionskarte bei ausgeschaltetem Eigenlicht.
- R1 laut Protokoll der Leitung mit 41.393 Dreiecken, 8,470 px/cm und 70,86 s. Die eingebetteten PNG-Daten der Vorlagen liegen auch in `stand.blend`. Jedes Farbbild diente im GLB zugleich als Normalenkarte. In `.cache/schneiderei/tragbar-r1/normale.png` liegen 89,4 % der Loden- und 98,2 % der Köpertexel mit positiver Rauheit unter Blau 128. Der RGB-Mittelwert allein erkennt das nicht. Die neue Hochprobe baut das Höhenrelief aus Helligkeit wieder auf. Der Backlauf prüft das gepackte sRGB-Bild vor und nach dem Laden, übernimmt die mittlere lineare Farbe und erhält seit R3 durch einen periodischen Butterworth-Bandpass vierter Ordnung die RGB-Melierung von 5 bis 50 mm. Die feineren Fasern kommen beim Tragen aus den Scans. Je Stoffklasse muss das RGB-Mittel der geschriebenen Farbbytes mindestens 8/255 betragen.
- Eigene Backzelle je Schnittteil, dazu die zugehörigen Stiche. Innenstoff und Rückseiten der Auflagen bleiben aus der Projektion. Die Zellen liegen 2 m auseinander, damit ein Cycles-Lauf pro Karte genügt. Setzungen sind der Käfighub aus größtem Abstand plus 0,65 mm für Garn, begrenzt auf 4 mm, und 8 mm Strahllänge. Fehlende Treffer erhalten den Stoff der eigenen Insel und die Formnormale. Das Log nennt Ausfälle und Rückseiten. Die Verdeckung entsteht am zusammengesetzten Stück. Lokale Gebrauchsspuren am Knie und über dem Saum sind Farbsetzungen.
- Die Leiste zieht am Bund 13 mm ein. Unter der wirklichen Oberkante verbleiben 18 bis 32 mm Hemd, oberhalb läuft ein kleiner Überwurf auf 100 mm in die Ausgangsform zurück (Setzungen). Die feste Lage ersetzt einen zweiten Stofffall mit Reibung am Gürtel. Der Bau bricht bei verbliebenen Schnittpaaren Hemd/Hose oder Weste/Gürtel ab.
- Die vier WebP-Kacheln unter `.cache/schneiderei/stoffkarten/` belegen laut Werkzeug zusammen 2.827.886 Byte. Je 1024 × 1024, R enthält die Helligkeit um 128, GB OpenGL-XY und A die Rauheit. Getrennte Schichten mit Mipmaps und vierfacher Anisotropie. Im Loden zwei um 0,413 und 0,637 Kacheln versetzte Proben bei gleicher Fadenrichtung, sinusförmig gewichtet mit 12 und 17 rad/m und Ausgleich der Varianz (Setzungen). Fehlt eine Datei, bleibt der Atlas für diesen Stoff.
- Für den Faserkontrast gilt die Standardabweichung der Helligkeit Y′ in sRGB-Bytes aus den Originalscans. Leinen 14,23, Fischgrat 14,31, Leder 10,33. Für den Loden gilt die Vorgabe 13 für Filz (Fabric034 12,87, caban 6,01). Spiel und Blender skalieren den R-Kanal aus seiner wirklichen Streuung. Drei Gesamtansichten und drei Nahbilder mit `scan-` vor dem Dateinamen. Kragen und Knie je 1920 × 2400, Gürtel 640 × 800. `klasse-*.png` grenzt die Messung je Stoff ein. Sowohl im Scanbild als auch in der Differenz zum Bild ohne Scan müssen mindestens 1024 Innenpixel mindestens 60 % der Originalstreuung erreichen. Sichtprüfung auf Fäden, Köpergrat und Wiederholung durch die Leitung.
- Neue Körperexporte führen die MPFB-Gewichte bei den Formzielen. Beim vorliegenden `koerper.glb` fehlen diese Daten. Für diese Probe überträgt Node die Gewichte der alten Försterkleidung zunächst auf die Standhaut und von dort auf die neuen Bahnen. Beide Schritte nutzen den nächstgelegenen passenden Flächenpunkt, Flächennormale und baryzentrische Gewichte. Die Hosenbahn bestimmt die Beinseite auch neben der versetzten Mittelnaht. Die Weste übernimmt die Rumpfgewichte des Hemds vor dem Ausschneiden.
- Setzungen für die Bindung sind 1 µm Ortsraster für gemeinsame Nahtpunkte, 14 Glättungsschritte über Stoffkanten und 72 Durchgänge zur Begrenzung des Gewichtsgefälles. Der anschließende Zugausgleich berücksichtigt die Rückrechnung in die Bindelage und die Hauptstreckung in den Spielhaltungen. Der Bau nutzt Stand, vier Gangphasen, 16 Laufphasen, Griff und Landung. Der Test liest die fertige Datei erneut. Die Manschette folgt ab 72 % der Unterarmlänge der vollen Drehung. Die Gewichte im GLB haben 16 Bit, nach der Drallverteilung im Spiel Float32, um doppelte Rundung zu vermeiden.
- Der Schnitt stammt von `m-bauer.glb`, der Kopf und die Schuhe aus `m-foerster-fein.glb`. Im Stand messen die Gelenkketten beidseits 428,80 mm vom Hüftgelenk zum Knie und 458,79 mm zum Knöchel. Die Abbildung über beide Glieder ergibt jeweils Faktor 1. In R3 lag der Saum rund 62 mm tiefer als der Schaftrand und trotzdem lag der Schaft frei. Der Saum war schmaler als der Stiefel. R4 legt eine Ellipse um die obersten 40 mm des Leders, gibt 4 mm Reserve und setzt den Bruch rund 30 mm unter den Rand. Der Eingriff klingt zum Knie aus. Die Kachelkoordinaten berücksichtigen die geänderte Weite am Saum und die Verschiebung in Längsrichtung. Die Falten stammen aus dem Fall der Vorlage und werden über dem Schaft abgeflacht. Die Reserve, die Lage und der Übergang sind Setzungen.
- Über dem Spann hebt sich der Umschlag bei starker Beugung des Sprunggelenks. Im Landungsclip liegt der Winkel zwischen den Strecken vom Knöchel zu Knie und Ballen links bei 43,65°. In R4 endete der Kontakt nach etwa 60 mm Weg. Setzung für beide Beine war ein stufenloser Hub von 0 bis 65 mm zwischen 60° und 44°. Er klingt zwischen 155 und 300 mm über dem Knöchel aus. Je ein zusätzlicher Knochen in der Nahfigur bildet die Auflage ohne zeitliche Verzögerung durch Reibung oder Trägheit ab.
- Die alte Laufbewegung führte den rechten Stiefel zwischen 11/96 und 14/96 des Laufschritts durch den linken Hosenstoff. Die Hüfte führt das freie Bein jetzt um bis zu 2° nach außen. Setzung nach der Kontaktprobe mit bis zu 1,5° erforderlicher Abduktion. Standbein, Schrittdauer und Gelenklängen bleiben erhalten.
- Am Nacken endet das bisherige Kopfnetz teilweise schon bei 1,55 m. Ein mit den Hautwerten des Randes belegter Bogen reicht bis 1,483 m hinab. Der Brustansatz läuft unter den Kragensteg. Zwischen 1,43 und 1,545 m wechseln die Anteile vom Brustbein zum Hals. Der Umschlag zeigte in R3 nach innen. Der neue Backlauf richtet beide Vorlagen aus. Für den R3-Atlas kehrt Node den falschen Umlauf und die Normalen um. Am Armloch links bis 12 mm Zugabe beim Rückschwung, am Schulterende 22 mm Einzug pro Seite. Das sind Setzungen für die Spielanprobe.
- Die alte Weste stand schon im Schnitt an der Taille ab. Die Rückenteile folgen jetzt der nächsten Fläche von Hemd und Passe. Am Faltengrund folgt auch das Leinen dem Loden. Über der hinteren Gürtelfläche führt die konvexe Hülle des Leders die Weste mit 3 mm Zugabe. Als messbare Unterlage bleiben der vereinfachte Rücken und die Passe erhalten. Vorn entfallen verdeckte Flächen bis auf 25 mm Rand und angeschnittene Dreiecke. Die Reserve geht über 12 mm um 3 mm nach innen. Setzungen, keine zweite Stoffsimulation.
- Materialsetzungen für den nächsten Bildvergleich. Leinen erhält im Spiel die linearen Faktoren 0,60/0,62/0,64 aus der Lambertprobe, Rauheit 0,85 bis 0,95, Außenverdeckung zu 30 %. Beim Loden greift der bestehende Mindestwert aus D1342 mit bis zu 55 % mehr indirektem Licht als Spielkorrektur für dunkle Stoffe. Die Differenz zum Nahbild ohne Scan erreichte laut R3-Protokoll nur 38,1 % beim Leinen und 45,7 % beim Leder. Blender und Spiel verstärken die Helligkeitsunterschiede um den Mittelwert mit 1,85 und 1,50. Die 60-%-Grenze bleibt bestehen.
- Nur die Schneiderfigur schwingt beim Gehen und Laufschritt die Oberarme um 5° nach außen. Im Laufschritt öffnet sie die Ellenbogen um 12 % des Winkels zur Bindelage. Beides sind Setzungen für Platz an den Taschen und zwischen Faust und Ärmel. Gelenklängen, Bewegungsdauer und Kampfwerte bleiben gleich. Die Animation folgt den Knochen. Schwerkraft und Reibung stecken im Fall der Vorlage. Für die Bildzeit entfällt eine zweite dynamische Stoffrechnung mit Trägheit, Wind und gegenseitigem Kontakt. Die Grenze von 60 % ist ein Prüfwert des Auftrags, keine Materialkennzahl für Leinen.
- Obergrenzen laut Auftrag sind 42.000 Dreiecke vor dem Ausschneiden, 90.000 sichtbare Dreiecke einschließlich Kopf, Haar, Händen und Stiefeln und 5.000.000 Byte je GLB. Bei Platzmangel vereinfacht der Bau die inneren Kanten großer Bahnen zusätzlich. Fernmodell und Schatten folgen den Bestandsgrenzen von 9.000 und 4.000 Dreiecken. Die Stiefel behalten Geometrie, Eckfarbe, UV und das vollständige Lagenmaterial. Das kostet in der Nähe einen zusätzlichen Zeichenaufruf. Der Exporttest vergleicht die drei Bildstapel byteweise.
- Die Spielprobe liest die beiden Schneider-GLBs und die Kacheln aus `public/figuren/held/`. Der Bau schreibt nach `.cache/schneiderei/`. Mit `SCHNEIDER_ORDNER=.cache/schneiderei` vor dem Test lässt sich ein Neubau vor der Übernahme prüfen. Im Vite-Spiel öffnet `/?stube=dorf-foerster&schneider=1` die Stube im Stand. Esc schließt sie. Draußen mit `/?schneider=1`, WASD und Ziehen mit der Maus den Abstand wechseln. Ohne Schalter bleiben die bisherigen Dateien aktiv.
- Der Bewegungstest läuft immer an künstlichen Flächen und bei vorhandener Nahdatei zusätzlich an beiden GLBs. Die Dehnung bezieht sich auf den angezogenen Stand, die Hautprüfung auf die erhaltene Haut mit Proben an Ecken, Schwerpunkten und im Kontaktbereich auf einem 2-mm-Raster. Ein Lot allein kann durch die offene Unterseite des Halses oder auf die Rückseite einer Ohrmuschel fallen. In der ausgeschnittenen Haut zählt es nur bei einem orientierten Raumwinkel über 2π am Stoffpunkt. Die Berechnung folgt van Oosterom und Strackee. Keine künstlichen Deckel an Hals und Händen. Das bisherige Lot und alle direkten Dreiecksschnitte stehen daneben. Zwischen den Proben ist das kein vollständiger Volumennachweis. `--schritte` prüft zusätzlich je 24 Gang- und Laufzeitpunkte auf Hauptdehnung und Schnittpaare, bei Hautkontakt auch die Tiefe. Das Log enthält die zehn stärksten Kantenverlängerungen mit Haltung, Bahn, beiden Orten in mm und Knochenanteilen.

### D1735 · Der Wirt am 30.12.2026

```sh
mkdir -p .cache/schneiderei/koerper-foerster
node --import tsx tools/schneiderei/koerper.mjs .cache/schneiderei/koerper-foerster
node --import tsx tools/schneiderei/wirt.mjs .cache/schneiderei/wirt .cache/schneiderei/tragbar-r9 --neu
SCHNEIDER_ORDNER=.cache/schneiderei/wirt node --import tsx tests/wirtschneider.test.ts
```

**D1844 · Anprobe am Tresen.** Für den eigenen Schnitt des Wirts mit vollständiger Hemdunterlage `node --import tsx tools/schneiderei/wirt.mjs .cache/schneiderei/wirt .cache/schneiderei/wirt-kleid/tragbar --neu` verwenden. `PYTHON` auf einen vorhandenen Python-Interpreter mit NumPy und SciPy setzen. `--stand` endet vor dem Wechsel, `--grund <grund.glb>` verwendet den bereits gepackten Stand mit derselben Nahtfolge.

- Die Körperfahrt interpoliert die Gelenke vom Stand zur Aufnahme aus `content/lebendig.json` in 64 Schritten zu 1/30 s. Die größte Eckgeschwindigkeit soll nach dem Wechsel unter 2 mm/s liegen. Nach 30 s endet die Rechnung mit Befund. Haltung und Uhr sind für die Anprobe festgelegt, die Fahrt selbst ist keine neue Spielbewegung.
- Die Fadenkoordinaten der Hauptbahnen liefern die Schnittmeter nach Rücknahme des Kartenmaßstabs. Masse, Reibung, Schwerkraft und Biegefedern folgen dem Standverfahren. Numerische Setzungen sind 12 Iterationen je Zeitschritt, eine Zuggrenze von 7,5 % vor dem Packen und eine Kontaktkopplung von 360 N/m. Für das Ausruhen bleiben die Tangentialebenen ab dem zwölften Nachschritt fest. Diese Näherung kann Durchdringungen nicht ausschließen.
- Die Weste ruht auf dem berechneten Hemd ohne Rückwirkung. Besatz folgt den nächsten fünf Stichen, die Krageneinlage dem Steg über eine gemeinsame Drehung. Die Hose folgt weiter der vorhandenen Bindung. Die CPU-Tafel prüft die gepackte Haltungsform mit Seitenlicht und zählt Durchblicke von Spielzeile 265 bis 680 sowie sich schneidende Dreieckspaare der Hauptbahnen.

- Runde 6 überträgt die engere Ärmelweite aus D1844 auf den ebenen Fadenlauf in Metern. Die Kürzung um 15 % läuft zur Naht von Armloch und Manschette aus. Die Länge bleibt gleich. Die offen gerollte Vorderkante erhält 25 mm Besatz mit doppelter Biegesteife. Die starre Einlage übernimmt die Nackendrehung aus den oberen Stichen, am Ansatz folgt sie dem gefallenen Hemd. Die Brusthaut stammt aus dem vorhandenen Anprobekörper, die Kopfgewichte sind davon ausgenommen.
- Beim Wechsel werden auch Kantenmitten und Flächenmitten mit 1,5 mm Abstand zur Haut und 2,5 mm zwischen Hemd und Weste abgefragt. Am Ende verteilen sich die Kräfte an schneidenden Flächen entlang des Rumpfs. Das Packen begrenzt Länge und Fläche gemeinsam an genähten Stichen, zuletzt unter Berücksichtigung der Rundung je Ecke. Die eingesetzten Grenzwerte 8,7 und 6,6 % sind numerische Reserven vor 10 % Kantenzug und 8 % Flächenzuwachs. `--gefallen` verwendet bereits gerechnete Versätze für den Export bei bytegleichem Wechsel und Schnitt. Nach Änderungen des Lösers immer neu fallen lassen.

Ohne `--neu` verwendet der Lauf den gespeicherten Stand aus `roh.glb`. Den Fall für die Stützhaltung rechnet er neu. Förster und Wirt teilen Skelett und Grundnetz. Blender ist für diesen Schritt nicht nötig.

- **Umpassen im Stand**, nicht in der Ruhelage: Weg vom Förster- zum Wirtskörper je Ecke über 22 mm gemittelt, höchstens 11 mm. Der breitere Rumpf (Faktor 1,05 statt 0,96) steht als `wirtSchneider` in [koerpermass.ts](../../src/spieler/koerpermass.ts).
- **Kragen** (D1737) nach Maßen aus dem Bild (1,70 mm je Bildpunkt): Spitzen 131 mm und Außenkante auf der Schulter 101 mm neben der Halsmitte, dort vorher 116. Das Blatt beginnt 58 mm neben der Mitte, davor steht der Steg allein. Unsere Schultern liegen 25 bis 30 mm tiefer als im Bild, dort folgt der Saum dem Stoff.
- **Haut am Ausschnitt** (D1737) bleibt unter der Hemdkante stehen, sonst klafft von der Seite ein Loch. Wo sie durch das Hemd stach (bis 3,4 mm), weicht sie nach innen.
- **Weste einfarbig, Stiefel dunkler** (D1737): Die Fasern des Lodens streuten grün und violett, der Wirt behält nur ihre Helligkeit. Stiefelschaft und Kappe je Kanal nach dem Bild.
- **Weste** ohne Stehkragen, Ausschnitt unten bis 34 mm weiter, Vorderteile mit Spitze. Unter der Weste bleiben 70 statt 25 mm Hemd stehen.
- **Abrieb, Flicken und Stopfstellen** stammen aus `g150-wirt-ganz-01.jpg`: Umrisse von Hand abgelesen, je Zeile von Kante zu Kante gestreckt, als Faktor auf den Stoffatlas. Das Bild enthält auch Falten und Schatten seines Lichts, sie sind mit eingerechnet. Hinten nur der weiche Anteil der Hose, Setzung ohne Vorlage. Der Westenrücken hat keine Vorlage und bleibt gleichmäßig.
- **Stofftöne** als Verhältnis der linearen Mittel beider Vorlagen, `SCHNEIDER_TOENE` in [schneiderstoff.ts](../../src/spieler/schneiderstoff.ts).

### D1710 · Umlegekragen am 28.12.2026

Der vollständige Bau und der Teillauf mit `--ausputz` erzeugen jetzt auch den Hemdkragen. Der Teillauf benutzt den gesicherten Stand **vor** dem Ausputz. Die alte R9 bleibt als Vergleich erhalten.

```sh
mkdir -p .cache/schneiderei/kragen10
node --import tsx tools/schneiderei/einkleiden.mjs --ausputz .cache/schneiderei/fein9/r8.baseline.glb .cache/schneiderei/kragen10/m-foerster-schneider.glb
SCHNEIDER_ORDNER=.cache/schneiderei/kragen10 node --import tsx tests/kragen.test.mjs
```

- [Geometrieprüfung](../../tests/kragen.test.mjs) am gepackten GLB. 27 Querschnitte vom Ausschnitt der gefallenen R8-Bahn. Laut Auftrag 30 mm Steg und 1,5 mm Stoffstärke. Setzungen innerhalb der Vorgaben sind 4 mm Radius und 66–74 mm Umschlag. Der Polygonzug ab Bruchmitte misst 65,84–73,84 mm. Die Einlage und 3 bzw. 4 mm zusätzliche Weite an den Westenkanten sind statisch. Den Saum führt zu 50–60 % die darunterliegende Hemdbahn mit, den Rest übernehmen Hals und Brust. Die Rechnung ersetzt eine laufende Simulation von Biegung, Reibung und Auflagedruck.
- Am V blieb zwischen dem ausgeschnittenen Hautende und der alten Leiste ein Durchblick, z. B. bei −11/1435 mm in der frontalen Standprobe. Der Übertritt reicht jetzt zur Stegnaht. Der Halsknopf sitzt offen auf der rechten Seite. Unmittelbar über der Schnalle steckte der letzte braune Hornknopf teilweise in der Leiste. Er entfällt am eingesteckten Saum. Bildprüfung beider Stellen durch die Leitung.
- G und B von COLOR_0 tragen am Umlegekragen die beiden Randabstände in m plus 0,01. Der [Shader](../../src/spieler/schneiderstoff.ts) setzt dort die 5-mm-Naht mit 0,6 mm Garn und 3,5 mm Stichweite als Setzungen. Gewebe im Fadenlauf. 4.619.544 Byte nah, 89.574 sichtbare Dreiecke. Fernfigur und Schattenhülle bleiben unverändert. Die [Bewegungsprobe](../../tests/schneiderbewegung.test.ts) mit `--schritte` prüft die sechs Grundhaltungen, acht Atemphasen und 48 Schrittphasen.

### R9 · Lodenkante, Stopftuch und Handauflage am 28.12.2026

Der vollständige Bau ruft nach dem Armzug [ausputz.mjs](ausputz.mjs) auf. Historischer Aufruf vor D1710 mit einer bereits gebauten R8. Die Fernfigur, Schattenhülle und Texturen bleiben erhalten.

```sh
node --import tsx tools/schneiderei/einkleiden.mjs --ausputz .cache/schneiderei/fein9/r8.baseline.glb .cache/schneiderei/fein9/nah-r9.glb
```

- Der Rand folgt den freien Kanten über die UV-Nähte hinweg. Zwei Armlöcher und ein Umlauf über Saum, Vorderkanten und Hals. Die drei Reihen teilen die Hautgewichte am Ansatz. Setzungen aus dem Zielbild und den Vorgaben sind 27 mm Eckenradius, 10,5 mm Umschlag, 4,5 mm Dicke, Naht bei 7,5 mm mit 4,8 mm Stichweite. Für den Besatz entfallen 1.520 Dreiecke im Innern der Lodenbahnen. Die Schulter und das Armloch bleiben geschützt. Am Rücken läuft der Knick mit 5 mm Zugabe im Kreuz und 3 mm Einzug darüber aus. In den sechs Grundhaltungen und 48 Schrittphasen kein Schnitt zwischen Hemd und Weste, Rückenabstand höchstens 29,77 mm.
- Die Oberfläche der drei Flicken steht am höchsten Punkt 1,61 / 1,68 / 1,97 mm über dem Träger. 20 / 16 / 42 helle Stiche aus je zwei Dreiecken, Abstand etwa 8,5 mm mit fester Folge ab 1690. Die Längen liegen zwischen 8,20 und 9,48 mm. Der Shader nähert auslaufende Fasern durch die Deckung des Stopftuchs an. Die Einstiche übernehmen die Bewegung der nächsten Flickenecke. Der Garnzug wird nicht einzeln simuliert.
- Die roten Werte von COLOR_0 markieren Umschlag (0,12), Stopftuch (0,14), Zwirn (0,16), Kragen und Leiste (0,51) sowie Ärmel (0,52). GB enthält am Flicken die Schnittmaße, am Ärmel die oktaedrisch kodierte Normale der gebeugten Fläche. Die Kreuzform verschob bisher nur Punkte. Der [Shader](../../src/spieler/schneiderstoff.ts) mischt die Normale mit demselben Faktor. Kragen, Steg, Ärmel und Übertritt verwerfen Fremdklassen an den Atlasrändern. Kein weiterer Zeichenaufruf oder Punktversand im Bildlauf.
- In der ersten Probe schnitt der neue Umschlag den Unterärmel. Unter dem aufgelegten Arm gibt die Weste einschließlich Knopf in der vorhandenen Kreuzform lokal um bis zu 5,5 mm nach. Die linke Hand dreht am unveränderten Gelenkort. Setzungen aus der Kontaktprobe am rechten Oberärmel sind 10–40° Beugung der vier Mittelgelenke und höchstens 0,5 mm Abstand je Endglied. Das ist eine statische Näherung des Auflagedrucks ohne dynamischen Reibungs- und Kraftlöser. In acht Atemphasen keine Schnittpaare Hemd/Weste. Mindestabstand je Kuppe vom Zeigefinger bis zum kleinen Finger und Daumen gerundet 0,20 / 0,17 / 0,17 / 0,17 / 0,13 mm. Über die gesamten Auflagen bis 3,26 mm Spalt und 1,24 mm Eindringtiefe. Ellbogen außen mindestens 39,36 mm Radius, bis 11,46 mm Luft.
- Quelle sind die Node-Prüfungen mit `--schritte` und `--arme` an der ausgelieferten Nahdatei. 36.884 Stoffdreiecke, 89.948 sichtbare Dreiecke, 4.623.952 Byte. Die Arm- und Seitenprüfung besteht in allen 552 Proben. Die fünf höchsten Gesamtdehnungen betreffen `Kampf_Rueckstoss` 2/8 mit 829,44 %, `Klinge_U_A` 2/8 mit 805,30 %, `Klinge_U_B` 0/8 mit 787,86 %, `Klinge_U_A` 3/8 mit 776,58 % und 1/8 mit 741,33 %. Außerhalb der strengen Stand- und Schrittproben bleibt der Befund aus R8 am übrigen Kleid bestehen. Bild, Shaderübersetzung und Laufzeit prüft die Leitung.

### R7 · Ärmel im Vertexshader und geschlossene Seiten

`einkleiden.mjs` ruft [armzug.mjs](armzug.mjs) nach der Gewichtsrechnung auf. Die erste Stufe verteilt den Zug auf zwölf Formanteile je Seite. Sie nutzt 24 Phasen je Gang und Laufschritt, acht für die übrige Clipbank und zusätzlich den Griff bei 99 %. Die zweite Stufe korrigiert an den gepackten Ärmeln die Schulterpartie für die acht Phasen mit verschränkten Armen. Die Handgelenke kreuzen sich dort um 149–164 mm. Der Einfluss wächst stetig zwischen 40 und 140 mm Überkreuzung vor der Brust. Die Formdaten liegen mit variabler Schrittweite ab 0,1 µm in der Nahdatei. Besonders schmale Dreiecke unter 0,25 mm Höhe brauchen beim Bauen zusätzliche Reserve.

[aermel.ts](../../src/spieler/aermel.ts) verteilt beim Laden je vier Gewichte auf neun Hilfsknochen pro Arm im Abstand von 40 mm. Sie teilen die Beugung über 200 mm und den Drall über 240 mm, am Gelenk wirkt der halbe Beugewinkel. Die Werte sind Setzungen für den vorliegenden Schnitt. Die Nahfigur nutzt relative Morphziele vor der Hautbindung. Pro Aktualisierung ändern sich nur die Knochen und die 25 Faktoren. Die Fernfigur und die Schattenhüllen teilen die Hilfsknochen ohne die feinen Korrekturen. Der Stoff folgt der Pose quasistatisch. Faltenträgheit, Reibung und Selbstkontakt fehlen. Die Normalen folgen nur den Knochen.

Die Seitennaht der Weste endete auf Gürtelhöhe. Zwei Zwickel mit zusammen 181 Dreiecken schließen die freien Kanten bis zur ovalen Achselrundung. Setzung für den tiefsten Punkt sind 50 mm unter dem Ärmelansatz. [Seitenprobe](../../tests/schneiderseite.ts) und [Bewegungstest](../../tests/schneiderbewegung.test.ts) führen den Ansatz ab dem Stand mit dem Brustkorb mit. Von seitlichen Hemdecken und Dreiecksschwerpunkten unter der Öffnung muss ein Strahl nach außen auf die Weste treffen, auch ohne den davorliegenden Ärmel. Das prüft Stichproben, keine geschlossene Fläche aus allen Blickwinkeln.

- Nah 4.638.388 Byte und 89.788 sichtbare Dreiecke. Davon 13.296 Hemd, 10.055 Weste, 13.373 Hose, zusammen 36.724. Schatten 3.774, fern 8.574 sichtbare Dreiecke und 196.264 Byte. [Tempo](../../tests/schneidertempo.test.ts) in Node mit 100 Aufwärmschritten und 1.000 Aufrufen im Laufschritt einschließlich Mixer, Hierarchie, Drall, Saum und Knochenpaletten im Mittel 0,0442 ms. Geometriepuffer blieben inhaltlich und in ihren Versionszählern gleich. Kein GPU- oder Bildzeitnachweis.
- Alle 552 Arm- und Seitenproben mit Achse innen, höchstens 56,81 mm Armlochtiefe und null freien Hemdproben. Für die 248 strengen Proben mindestens 65,35 % Fläche, höchstens 28,45 mm Ellbogenabstand, 0,04 mm Hautdurchtritt und 69,30 % Ärmelzug. Für die 304 Waffen- und Kampfproben mindestens 61,48 %, höchstens 31,09 mm, 2,73 mm und 93,13 %. Hier gelten 40 % und 100 % anstelle von 55 % und 75 %. In `Idle_Ruhig` mindestens 84,26 %, höchstens 19,66 mm, 0,04 mm und 69,04 % am ganzen Kleid.
- In den sechs Grundproben kein Hautdurchtritt. Mit 48 Schrittphasen null Schnittpaare zwischen Hemd und Weste, höchstens 57,774 % Hauptdehnung. Diese Phasen sind auch Stützstellen der Ärmelrechnung. Gewichtssummenfehler bis 5,96 × 10⁻⁸.
- **Offen am übrigen Kleid** sind 428 von 552 Proben über 75 %, davon 399 über der jeweiligen Grenze, 143 in strengen und 256 in Kampfproben. Maximum 829,44 % an der Passe in `Kampf_Rueckstoss` bei 2/8, auch `Gruss` bis 267,81 %. In R6 waren 65 über 75 %. Die Formrechnung beschränkt die bewegliche Zone am Ärmel und verwendet am Hemdrumpf außerhalb von Grundbewegungen und Stube nur eine Zugbremse beim Faktor 3,8. Der frühere flächige Zugausgleich je Bild entfällt. Diese lokale Überdehnung ist physikalisch unplausibel. Das Armprotokoll gibt das Gesamtmaximum separat aus.
- Die fünf knappsten Arm- und Seitenproben nach Verhältnis zur jeweiligen Grenze sind `Klinge_U_A` 1/8 (56,81 mm Armloch), `Messer_Schwer` 3/8 (93,13 % Ärmelzug), `Axt_Schwer` 7/8 (93,12 %), `Axt_Lauf` 3/8 (93,12 %) und `Messer_Lauf` 2/8 (93,10 %). Bildprüfung und Bildzeit im Spiel liegen bei der Leitung.

### R6 · Ärmel bei verschränkten Armen

In R5 reichte der Einfluss des Schlüsselbeins bis in die Armbeuge. Beim Beugen zog die lineare Mischung den Ärmel seitlich von der Elle weg. Die beiden Drehknochen für die Hand waren schon vorhanden. Die GLBs für Nähe, Ferne und Schatten enthalten jetzt zusätzlich 15 Standmatrizen pro Kleid oder Hülle. Geometrie, Atlas und Karten sind bytegleich mit R5. Die Nahdatei hat 4.357.780 Byte und 89.760 sichtbare Dreiecke, die Ferndatei 196.296 Byte und 8.575 sichtbare Dreiecke.

[aermel.ts](../../src/spieler/aermel.ts) rekonstruiert den angezogenen Stand im Raum des Schlüsselbeins. Die Beugung verteilt sich über 90 mm beiderseits des Gelenks. Im Zentrum wirkt der halbe Winkel. Der Handdrall klingt vom Ellbogen zur Manschette ein. Die Oberarmbewegung nimmt die Achsel mit. Ein Zugausgleich begrenzt die größte Hauptdehnung je Dreieck am Ärmel und im Schulterbereich von Hemd und Weste. Das ist eine quasistatische Korrekturform. Trägheit, Reibungsverzug und Selbstkontakt der Falten sind zur Laufzeit nicht simuliert.

Nur am Schneiderförster ordnen vier Drehkorrekturen in `Idle_Ruhig` die Hände über und unter den Ärmeln. In den Waffenclips und beim Schwimmen knickte die Hand teils bis 158° zurück. Setzung für diese Handspuren sind höchstens 68° zwischen Unterarm und Mittelhand an den Schlüsseln. Bei Waffenbewegungen weichen die Schultern dem Kopf und der anderen Hand aus. Setzungen für die Abstände der Armachsen sind 120–128 mm zur Hand und 195 mm zum Kopf. Die Korrektur wird einmal mit 60 Stützstellen je Sekunde berechnet und über Nachbarzeiten geglättet. Die gemeinsame Clipbank, Kampffenster und Knochenlängen bleiben erhalten. Die Waffenführung am Bewohner kann sich dadurch ändern. Die Leitung prüft Übergänge, Bewegung, Falten und Bildzeit im Spiel.

Messung mit `--arme` an der Nahfigur, 69 Clips aus `haltungFuer` und `bewohnerClips` bei 0/8 bis 7/8 der Dauer. Die Unterarmachse zählt als innen, wenn die orientierten Schnittsegmente mehr als eine halbe Umdrehung ergeben. Geprüft am Ellbogen und alle 20 mm bis 240 mm in Richtung Hand. Die Ruhefläche in `Idle` beträgt links 7.357 mm² und rechts 7.336 mm², gemessen mit 64 Strahlen bis zur ersten Lage. Für die entfernte Ellbogenhaut folgen je 48 Punkte des Schnittkörpers aus `.cache/schneiderei/koerper.glb` im Bereich ±20 mm dem halben Winkel. Diese Näherung liefert den Abstand. Der Durchtritt bezieht sich auf die erhaltene Haut gegen Ärmel, Manschetten, Kanten und Knöpfe. Acht Stichproben je Clip lassen Zwischenlagen offen.

- Alle 552 Ärmelproben erfüllen die Grenzen aus R6. Die Achse bleibt innen, mindestens 57,13 % Fläche, höchstens 29,70 mm Abstand, 2,28 mm Hautdurchtritt und 66,00 % Ärmeldehnung. Größte Beugung 154,3°. In `Idle_Ruhig` mindestens 75,44 % Fläche, bis 17,90 mm Abstand, 0,04 mm Durchtritt und 57,00 % Dehnung. Die Stube spielt wieder diese Haltung. Das Protokoll sortiert die fünf knappsten Proben nach dem Verhältnis zum jeweiligen Grenzwert.
- In den sechs bisherigen Haltungen und den 48 Gang- und Laufphasen bleiben die bisherigen 60 % für das gesamte Kleid eingehalten, höchstens 57,774 %. Die Zusatzprüfung des ganzen Kleids findet in 65 der 552 Proben Überschreitungen von 75 % an der Hose, bis 176,90 % hinten bei `Roll` und `Koerper_Rolle` bei 4/8. Die Hose bleibt gemäß Auftrag auf R5.

### Passformprüfung R5 mit dem Atlas aus R4

Der Backlauf der Leitung in `.cache/schneiderei/tragbar-r4/log.txt` nennt 39.274 Dreiecke, 8,908 px/cm und 0,566 mm mittlere Abweichung, maximal 6,220 mm vor der Anpassung. Mit den Scans erreichte die Differenz der Nahbilder 66,5 % beim Leinen, 61,5 % beim Loden, 62,2 % beim Köper und 66,5 % beim Leder. Das sind Blender-Werte aus R4. In R5 ändern sich Geometrie und Material beim Einbau ins Spiel.

- Der Winkel am Sprunggelenk führt den Saum. Die R5-Probe am linken Stiefel erfordert bei 44° rund 140 mm Hub, bei 74° rund 40 mm. Setzung für die Auflage sind zwei weiche Anstiege ab 104° und 74°, zusammen bis 148 mm. Bei Streckung drückt die Ferse den Saum um bis zu 16 mm nach oben. Der Hub nimmt zwischen 85 und 315 mm über dem Knöchel ab. Das ist eine quasistatische Näherung am Nahmodell. Eine dynamische Rechnung mit Reibung, Trägheit und Biegung bei jedem Schritt entfällt.
- Laut R5-Auftrag zählt die Verlängerung um 50–60 mm gegenüber dem Stand aus R4. Am echten Schuh lag der Saum damals 31,07 bzw. 31,10 mm unter der oberen Schaftkante. Setzungen für den neuen Saum sind 55 mm Zugabe und 5 mm weniger seitlicher Radius am Knöchel. Der Spann braucht nach vorn mehr Platz. Drei versetzte, weich auslaufende Falten bilden den Stau oberhalb des Schuhs näherungsweise ab. Kürzere Sehnen verhindern Schnitte am Umschlag. Der schmale Besatz erhält auf beiden Seiten Wollköper aus dem Fadenlauf. COLOR_0 mit Rot 0,060 kennzeichnet ihn unabhängig von den schmalen Atlasinseln.
- Vorn läuft die Weste zur Mitte um 30 mm tiefer aus. Unter dem Gürtel stützt der obere Hosenrand die hintere Bahn. Die Schulter legt sich bis zu 8 mm tiefer, am Armloch rückt die Vorderkante um bis zu 12 mm ein. Leinen bleibt an der seitlichen Öffnung stehen. Erst nach der letzten Vereinfachung werden die Gewichte gegen die Dehnungsgrenze gerechnet. Der Umschlag hebt sich am Bruch bis zu 4 mm vom Halssteg ab. Beim Vorbeugen braucht er Reserve über der Passe. Die freie Kante sitzt am Schlüsselbein bis zu 7 mm und hinten bis zu 17 mm höher. Links kommen beim Ansatz für den Vorgriff bis zu 2 mm nach oben und 1,6 mm zum Hals dazu. Diese Formkorrekturen sind Setzungen für die gebügelte Einlage.
- Nur im Spielmaterial wird die Melierung im Lodenatlas um das lineare Mittel halbiert. Lineare Farbfaktoren 0,90/0,94/1,08 als Setzung für das Fotolichtziel sRGB 45/52/42. Nur der Helligkeitskanal im Loden-Scan erhält beim Laden einen periodischen Hochpass. Der Test mit künstlichen Wellen prüft bei rund 55, 10 und 2 mm eine Restamplitude von 0, 50 und 100 % mit vier Prozentpunkten Toleranz. Normale und Rauheit bleiben unverändert. Fotolicht, Keile, Knopfleiste, sichtbare Falten und Bildzeit prüft die Leitung.

Laut `.cache/schneiderei/anprobe5/e/bau.txt` sind es 13.449 Dreiecke am Hemd, 9.874 an der Weste und 13.373 an der Hose einschließlich Besatz. Zusammen 36.696 Dreiecke Kleidung, 89.760 sichtbar, 3.775 Schatten und 8.575 fern. Nahdatei 4.349.764 Byte, Ferndatei 188.280 Byte. R4 liegt unter `.cache/schneiderei/anprobe5/vorher-r4/`.

Aus `.cache/schneiderei/anprobe5/e/bewegung.txt` mit `--schritte`. Beide Säume sitzen 55 mm tiefer. Links 1 mm Schaft frei, rechts 0 mm im Übergriff. Westenzugabe links 30,03 mm und rechts 30,14 mm. Die geometrische Frontprobe prüft beide Kragenspitzen an Dreiecksschwerpunkten. Die Schulterluft am oberen Rand bleibt im Stand unter 12 mm. Die größte Abweichung der Gewichtssumme liegt bei 5,96 × 10⁻⁸.

| Haltung | Rücken mm | Kragen mm | Haut mm | Rohlot mm | Hauptdehnung % |
|---|---:|---:|---:|---:|---:|
| Stand | 7,50–28,01 | 5,22–12,91 | 0,000 | 83,613 | 0,000 |
| Gehen links vor | 7,22–28,04 | 5,21–12,88 | 0,000 | 80,539 | 52,417 |
| Gehen rechts vor | 7,22–27,98 | 5,26–12,94 | 0,000 | 82,925 | 47,814 |
| Laufen | 7,22–28,04 | 5,28–12,90 | 0,000 | 80,566 | 56,336 |
| Arm vorn | 7,22–27,34 | 5,44–13,46 | 0,000 | 68,551 | 56,549 |
| Hocke | 7,22–27,48 | 5,13–13,61 | 0,000 | 82,925 | 56,501 |

Mit den 48 Gang- und Laufproben beträgt die größte Hauptdehnung 58,023 %. Rücken 3,73–28,07 mm, Kragen 5,13–13,71 mm. Die harten Obergrenzen gelten überall in der Stichprobe, die engeren Wunschbereiche nur teilweise. Null Schnittpaare bei Haut/Kleidung, Hemd/Weste, Hemd/Hose, Weste/Hose einschließlich Gürtel, Stiefeln/Hose und Umfall/Passe oder Hemdvorderteil. Die Prüfung umfasst keine vollständige Selbstkollision innerhalb aller Bahnen. Die zehn stärksten Einzelkanten stehen im Protokoll.

### Passformprüfung R4 mit dem Atlas aus R3

In R4 prüfte der Test den Übergriff am Saum (20 bis 40 mm) und den freien Schaft mit 32 radialen Blickrichtungen in 1-mm-Schritten je Fuß. Rücken und Kragen werden an Ecken und Schwerpunkten geprüft. Die Abstände gelten für den Teil des Westenrückens oberhalb des Gürtels und für den Hemdsteg am Hals. Richtwerte laut Auftrag sind 10 bis 25 mm und 5 bis 12 mm. Die harten Obergrenzen liegen bei 30 und 15 mm. Bei den sechs Haltungen prüft der Test sichtbare Rückseiten an Leiste, Kragen und Armloch aus 16 Richtungen und den Innenstoff im Materialzweig. Das ist eine Stichprobe an Dreiecksschwerpunkten.

Laut `.cache/schneiderei/tragbar-r3/log.txt` 39.274 Dreiecke vor dem Ausschneiden, 8,908 px/cm, Abweichung im Mittel 0,566 mm und höchstens 6,220 mm. Die Abstände zur Vorlage gelten vor der Anpassung an den Spielkörper. Der R3-Lauf endete an der Kontrastprüfung. Der neue Backlauf und der Vergleich im Spiel stehen aus.

Laut `.cache/schneiderei/anprobe4/j/bau.txt` 13.426 Dreiecke am Hemd, 9.874 an der Weste und 13.329 an der Hose einschließlich Besatz. Zusammen 36.629 Dreiecke Kleidung, 89.693 sichtbar, 3.774 Schatten und 8.572 fern. Nahdatei 4.347.672 Byte, Ferndatei 187.756 Byte. Der Stand davor liegt in `.cache/schneiderei/anprobe4/vorher-r3/`.

Aus `.cache/schneiderei/anprobe4/j/bewegung.txt` mit `--schritte`. Links 1 mm Schaft frei und 31,07 mm Übergriff, rechts 0 und 31,10 mm. Größter Fehler der Gewichtssumme 5,96 × 10⁻⁸. Keine sichtbare Rückseite ohne Innenstoff in den sechs Stichproben.

| Haltung | Rücken mm | Kragen mm | Haut mm | Rohlot mm | Hauptdehnung % |
|---|---:|---:|---:|---:|---:|
| Stand | 8,65–28,01 | 5,22–12,91 | 0 | 13,797 | 0 |
| Gehen links vor | 9,22–28,04 | 5,21–12,88 | 0 | 85,638 | 52,417 |
| Gehen rechts vor | 7,93–27,98 | 5,26–12,94 | 0 | 94,205 | 49,462 |
| Laufen | 8,05–28,04 | 5,28–12,90 | 0 | 85,665 | 56,336 |
| Arm vorn | 8,95–27,34 | 5,54–13,26 | 0 | 68,551 | 56,549 |
| Hocke | 8,48–27,48 | 4,55–13,61 | 0 | 88,098 | 56,501 |

Einschließlich 48 weiterer Gang- und Laufproben null Schnittpaare bei Haut/Kleidung, Hemd/Weste, Hemd/Hose, Weste/Ledergürtel und Stiefeln/Hose. Größte Hauptdehnung 58,023 % bei 1/24 des Laufschritts. Die zehn stärksten Kantenverlängerungen stehen am Ende des Protokolls. Rücken 3,73–28,07 mm und Kragen 4,55–13,71 mm. Die Obergrenzen halten, die engeren Wunschbereiche werden stellenweise verfehlt. Keine Aussage über die Zwischenzeiten oder Sichtbarkeit im Spielrenderer.

### Bewegungsprobe mit dem Atlas aus R2

Laut `.cache/schneiderei/tragbar-r2/log.txt` 39.274 Dreiecke vor dem Ausschneiden (Hemd 15.027, Weste 8.854, Hose 12.791, Kleinteile 2.602), 8,908 px/cm, Mittel 0,566 mm und Maximum 6,220 mm vor der Anpassung an den Spielkopf. An der Taille in beiden Auflösungen null Schnittpaare und 0,000 mm radiale Tiefe. Laufzeit der Leitung 84,49 s für R2. Die Melierung kam im Backlauf R3 hinzu.

Node-Einbau mit den echten Bahnen aus R2 und den neuen Gewichten. Laut Bauausgabe 13.222 Dreiecke am Hemd, 9.874 an der Weste und 13.329 an der Hose jeweils einschließlich Besatz, zusammen 36.425. Sichtbar 88.428, Schatten 3.773, Ferne 8.574. Nahdatei 3.680.144 Byte, Ferndatei 175.524 Byte. Größte Abweichung der Gewichtssumme von eins 4,47 × 10⁻⁸. Die neue Melierung ist erst nach dem Backlauf R3 in der GLB.

Aus `.cache/schneiderei/bewegung-r3.txt` mit `--schritte`. Das rohe Lot entspricht der bisherigen Methode am neuen Netz. Die ursprünglichen Messungen mit dem alten Netz stehen direkt darunter. In den sechs Haltungen null Schnittpaare Haut/Kleidung und Hemd/Weste und kein Dreieck über 60 %. Auch bei je 24 Zeitpunkten in Gang und Lauf null Schnittpaare beider Arten, Hauptdehnung bis 56,110 % im Gang und 58,025 % im Lauf. Die stärkste Einzelkante liegt am rechten Ärmel bei 1/24 des Laufschritts mit 56,940 %.

| Haltung und Clipanteil | Haut in mm | Rohes Lot in mm | Hauptdehnung max. |
|---|---:|---:|---:|
| Stand 0 % | 0,000 | 15,208 | 0,000 % |
| Gehen links 0 % | 0,000 | 0,000 | 52,463 % |
| Gehen rechts 50 % | 0,000 | 366,562 | 46,040 % |
| Laufen 25 % | 0,000 | 0,000 | 56,408 % |
| Arm vorn 99 % | 0,000 | 29,857 | 56,530 % |
| Hocke 25 % | 0,000 | 0,000 | 56,176 % |

### Bewegungsprobe R1 vom 27.12.2026

`node --import tsx tests/schneiderbewegung.test.ts` an der Datei aus `tragbar-r1` vor dem neuen Backlauf. 36.902 Stoffdreiecke mit Beschlägen, 88.948 Dreiecke sichtbar, 3.772 für den Schatten, 8.569 in der Ferne. Nah 4.600.052 Byte, fern 180.656 Byte. Größter Gewichtssummenfehler 2,22 × 10⁻¹⁶. Die sechs künstlichen Proben bestehen. Die Grenzwerte am echten Netz bleiben verletzt. Das Hautlot misst an der offenen Oberfläche und kann die Eindringtiefe überschätzen. Auch die direkten Dreiecksschnitte zeigen Kontakte.

| Haltung und Clipanteil | Hautlot max. in mm | Schnittpaare Haut/Kleidung | Schnittpaare Hemd/Weste | Hauptdehnung max. | Dreiecke über 60 % |
|---|---:|---:|---:|---:|---:|
| Stand 0 % | 37,510 | 124 | 0 | 0 % | 0 |
| Gehen links 0 % | 38,078 | 119 | 41 | 210,127 % | 437 |
| Gehen rechts 50 % | 37,712 | 113 | 5 | 227,043 % | 409 |
| Laufen 25 % | 39,000 | 122 | 186 | 378,693 % | 941 |
| Arm vorn 99 % | 60,553 | 143 | 0 | 233,715 % | 1.247 |
| Hocke 25 % | 46,827 | 126 | 0 | 259,450 % | 2.286 |

## Dritte Hosenanprobe am 27.12.2026

Laut `.cache/schneiderei/hose-r2/log.txt` waren alle Nähte geschlossen, die größte Dehnung betrug 9,31 %. Die 235 Selbstschnittpaare liegen im zugehörigen `hose-hoch.glb` am Schritt und am linken Unterschenkel. Die vier Schnittpaare mit dem linken Schaft betreffen den Saumbruch.

- Die Schrittnaht lag beim Anziehen stellenweise fast umgeschlagen. Die Bahnen öffnen sich jetzt neben dieser Naht. Setzungen für die Startlage sind 14 mm als Faktor, 9 mm für den Anstieg und 70 mm bis zum Auslauf. Die Ruhelängen, Zugaben und Massen aus Runde 2 bleiben gleich.
- Nur bei der Hose wirkt zusätzlich eine Druckfeder zwischen den gegenüberliegenden Spitzen zweier Nachbardreiecke. Die Grenze entspricht einem Knick von 90° bei unveränderten Kantenlängen. Die Steife von 120 N/m ist eine Setzung. Die Feder geht in die Zeitschrittgrenze ein. Sie erfasst lokale Knicke. Entferntere Bahnen können sich weiterhin kreuzen. Das Protokoll nennt die Schnittpaare der Stoffmitte in jeder Stufe und der fertigen Schale vor dem Export.
- Der runde Saumbruch braucht auch zwischen den Marken Platz. Nach dem Flächenkontakt folgt eine statische Prüfung entlang jeder Saumkante mit höchstens 0,1 mm Probenabstand. Numerische Setzungen sind 5 µm Reserve und 1 µm Restfehler. Bei Treffern am Körper oder Schaft nennt das Protokoll das betroffene Besatzteil.
- Die Leitung prüft in Runde 3 die Schnittpaare, den Sitz im Schritt, die Stauchfalten über beiden Schäften und die Laufzeit. Ausgabe wie in Runde 1.

## Zweite Hosenanprobe am 27.12.2026

Laut `.cache/schneiderei/hose-r1/log.txt` lag die größte Dehnung zuletzt bei 14,19 % im Hinterteil, 186,2 mm unter dem Bundansatz im Flachschnitt. Der gemeinsame Stand enthält beide Füße und leicht gespreizte Beine. Der Test trennt die Beinumrisse von den Händen.

- Die Schrittbögen messen laut Schnitt je 263,09 mm gegenüber 254,89 mm in Runde 1. Die Seitennaht läuft ab der Hüfte einwärts. Setzungen sind 484 mm Umfang am Knie und 432 mm bei 765 mm Schnittlänge. Die Zugaben an Hüfte und Schenkel und die 35 mm Mehrlänge bleiben erhalten. Die Richtungsänderung beim Anlegen verteilt sich über 124 mm am oberen Schenkel. Der Test begrenzt die anfängliche Kantenverlängerung auf 45 % als numerische Setzung.
- Die Biegefeder der Hose erhält bei 8,5 mm Maschenweite 12 N/m als Setzung für den dünneren Köper. Für die Weste bleiben 80 N/m. Stufe 6 meldet an jeder Bahn den Weg durch die Mitten der Querreihen vom Knie zum Umschlag und die direkte Strecke. Die Differenz erfasst auch die Beinkrümmung. Die Anzahl der Stauchfalten prüft die Leitung an den Bildern.
- Die obere Kante des 26 mm breiten Umschlags liegt über einem zusätzlichen Einschlag von einem Drittel der Breite. Die doppelte Leiste und die doppelten Paspeln zählen wie der Einschlag zur Masse, ohne eigene Biegung. Der Stopfzwirn hat 0,6 mm Radius und greift 3 bis 4,5 mm über die Kante (Setzungen). Die Schnittrechnung ergibt 13.154 Punkte vor dem Verbinden und 509,89 g mit Besatz. Die Grenzen der Kontaktrechnung und die Ausgaben aus Runde 1 gelten weiter.

## Erste Hosenanprobe am 27.12.2026

Die Leitung startet den letzten Aufruf oben. Das Skript liest nur den Körper aus `.cache/schneiderei/koerper.glb`. Im Ausgabeordner entstehen `log.txt`, sechs Zwischenbilder, `hose-hoch.glb` und die Ansichten `vorn.png`, `schraeg.png`, `hinten.png`, `knie.png`, `grau.png` und `getragen.png`. Körper und Schuhformen erscheinen nur in der letzten Ansicht. Bei Abbruch der Rechnung bleiben der letzte gültige Stand und ein zusätzliches Zwischenbild erhalten.

- Der Standexport hat Beine und Füße. Die konvexen Maßbänder messen auf 944 mm Höhe 887,09 mm an der Hüfte und auf 760 mm am größeren Oberschenkel 500,86 mm. Die Höhen sind Setzungen. Laut Auftrag kommen 90 und 80 mm hinzu. Weitere Setzungen sind 40 mm Formbund mit 846 mm Ansatz, 26 mm gedoppelter Umschlag und 35 mm Mehrlänge gegenüber der Strecke von der Bundunterkante zur Schaftoberkante. Die Schäfte sind 160 mm hoch, mit rund 300 mm Umfang und verbreitertem Rand. Ihre Fußkappen sind Kollisionshilfen.
- Auftrag und Setzungen innerhalb seiner Spannen ergeben 400 g/m² bei 1,2 mm Wolle, 3 mm Hemdauflage am Bauch und Rücken und 9,81 m/s². Der gedämpfte Fall übernimmt die Federwerte der Weste als Setzungen, Zug 360 N/m, Biegung 80 N/m, Reibzahl 0,55 und Dämpfung 18/s. Kein Festhalten des Bundes. Die 0,55 mm Kontaktreserve und die abschließende Abtastung der Flächen dienen der Kollisionsprüfung. Am runden Saumbruch entfällt diese Reserve für die Auflage auf der ebenen Schaftkante. Keine dynamische Selbstkollision. Das Protokoll zählt auch Selbstschnitte der fertigen Stoffschale.
- Riemen mit 32 × 3 mm Querschnitt bei 880 kg/m³, 24 g Schnalle und sieben Schlaufen als Setzungen. Besatz und Gürtel zählen zur Masse, folgen der Biegung der Bahnen und haben keine eigene Kontaktrechnung. Schlitz und Eingriffe sind optisch, Stiche masselos. Die Leitung prüft insbesondere Schritt, Saumauflage, Falten, Schnittpaare und Laufzeit. 465 s bis zur internen Frist lassen 15 s Reserve. Einzelne Blender-Aufrufe und Entrauschen lassen sich damit nicht hart begrenzen.

## Dritte Westenanprobe am 27.12.2026

Die Leitung startet den Aufruf für die Weste oben. Die sechs Ansichten, sechs Zwischenbilder und der Export `weste-hoch.glb` bleiben wie bei D1681. Laut `.cache/schneiderei/weste-r2/log.txt` war die Öffnung 116,4 bis 127,2 mm breit, die größte Dehnung 7,18 %. Keine offenen Nähte oder Schnittpaare mit Hemd und Haut. Der größte Abstand an einer Schulternaht betrug 11,86 mm.

- Die beiden Schulternähte erhalten ein Viertel der bisherigen Biegesteife als Setzung für die Drehbarkeit der vernähten Bahnen. Die letzten 200 Schritte fragen die Auflage innerhalb 1 mm bei jedem Schritt ab. Das Protokoll erfasst zusätzlich den Abstand zum Hemd mit je zwei Nachbarreihen und die Schnittpaare des Besatzes mit Haut und Hemd. Die Kragenenden erhalten weitere Marken für die Rundung und eine durchgehende Steppnaht. Grundschnitt und Hemd bleiben erhalten.
- Setzungen nach den Vorlagen sind zwei Taschen von je 105 × 132 mm mit 21 mm hoher zusätzlicher Leiste und ein um rund 12° gedrehter Flicken von 39 × 46 mm mit 245 g/m² bei 1,1 mm Dicke. Die Schnittgrenzen laufen unabhängig vom Dreiecksraster. Die Masse der aufgenähten Lagen verteilt sich nach den geschnittenen Teilflächen, je 0,28 g pro Knopf auf die benachbarten Nähmarken. Laut Schnittrechnung 297,85 g einschließlich 18,14 g Besatz, 5.942 Stoffpunkte vor den Nähten und 5.785 danach.
- Die aufgenähten Lagen folgen dem Trägerstoff ohne eigene Biegung oder dynamische Kollision. Garn bleibt masselos, Eingriffe und Knopflöcher sind optisch. Die beiden prozeduralen Farbkarten für Loden und Stopftuch verwenden je 160 mm Rapport als Setzung, in Cycles zusätzlich mit Faserrelief. Die Leitung prüft Schulterauflage, Schnittpaare, Bilder, Export und Laufzeit in Blender.

## Zweite Westenanprobe am 27.12.2026

Die Leitung startet den letzten Aufruf oben. Dieselben sechs Ansichten und derselbe Export wie in Runde 1. Die sechs Zwischenbilder zeigen die geschlossenen Nähte, die Auflage, das Loslassen, zwei Stadien des Falls und den abschließenden Flächenkontakt. Beim Abbruch bleibt die letzte ausgegebene Stufe erhalten. Die Zeitreserve gilt zwischen Schritten, einzelne Blender-Aufrufe bleiben zeitlich unbeschränkt.

- Laut Protokoll der Leitung stieg das Zugmaximum in Runde 1 schon beim Auflegen von 64,41 auf 222,49 %. Die Außenbahn des Hemds hat offene Kanten und zurückgefaltete Partien. Eine abgewandte Normale konnte auch weit entfernte Westenteile verschieben. Der Fall beginnt außen und verwendet die Richtung vom nächsten Auflagepunkt zur Weste. Die Normalseite bleibt als Diagnose im Protokoll. Die vereinfachte Hülle besteht aus der Außenbahn ohne Innenlage, Randstreifen und Besatz. Die Dreiecke an den Engstellen bleiben erhalten.
- In `.cache/schneiderei/hemd-r8/hemd-hoch.glb` liegen am rechten Arm nahe Z = 1,112 m zwei Punkte von Rumpf und Ärmel nur rund 2 mm auseinander. Die Seitennähte beginnen in der Aufstellung bei 1,070 m. Das ergibt bewusst tiefe Armlöcher. Der gedoppelte Rand braucht einschließlich Futter 5,7 mm. Die Armlochform und die Ansätze sind Setzungen für diese Probe.
- Der Flachschnitt liefert 5.885 Punkte, nach dem Schließen 5.728, zusammen 279,63 g einschließlich Futter und Doppelrändern laut Schnittrechnung. Jede Ecke übernimmt ein Drittel der jeweiligen Dreiecksmasse. Die Federlängen stammen direkt aus dem Schnitt. Setzungen für die Federn sind 360 N/m längs der Kanten und 80 N/m für die Biegung über einer Kante. Doppelränder verstärken diese bis zum Zwei- bzw. Dreifachen. Die Halsnaht kann frei drehen.
- NumPy in Blender rechnet mit 9,81 m/s² laut Auftrag, Reibzahl 0,55 und Dämpfungsrate 18/s als Setzungen. Nach 240 statischen Schritten beim Anlegen klingt die zusätzliche Dämpfung über 1.000 Schritte ab. Danach folgen 0,36 s Fall. Die Schrittweite folgt aus Massen und Steifigkeiten. Die feste Hemdhülle reagiert nicht auf den Druck der Weste. Die 0,55 mm Kontaktreserve im Fall dienen der Näherung durch örtliche Ebenen. Zum Schluss prüfen 28 Proben je auflagennahem Dreieck die Haut, beide Hemdseiten und das Steppgarn mit 0,32 mm Reserve. Der Löser rechnet ohne dynamischen Selbstkontakt. Das Protokoll prüft die fertige Stoffschale auf Selbstschnitte und Schnittpaare mit allen Hemdteilen und der Haut. Besatz und optische Eingriffe wie in Runde 1.
- Die NumPy-Tests für die Rechnung ergänzen die Schnittprüfung. Sitz und Durchdringungsfreiheit der fertigen Weste sowie das Zeitbudget prüft die Leitung im Blender-Lauf.

## Erste Westenanprobe am 27.12.2026

Die Leitung startet nur den letzten Blender-Aufruf, wenn Körper, Maße und Hemd vorliegen. `weste-hoch.glb` enthält nur die Weste. `vorn.png`, `grau.png`, `schraeg.png`, `hinten.png`, `kragen.png` und `getragen.png` zeigen das Hemd darunter, die letzte Ansicht zusätzlich die Büste. Fünf Zwischenbilder zeigen die Stoffmitte beim Verbinden, Auflegen, Fallen, Ruhen und statischen Zugausgleich. Bei Abbruch gibt es zusätzlich `stufe-0.png` vom letzten gültigen Stand.

- Vorderkanten offen, Stiche der neun Nahtpaare schon in der Aufstellung deckungsgleich. Form und Lage aus den Vorlagen und den Querschnitten des Hemds R8. Setzungen sind 33 mm Steghöhe mit 14 mm Rundung, 35 mm Saumspitzen und 1,193 m Höhe an der Achsel beim Anlegen. Die Annahme für den Gürtel ist eine Höhe von rund 1,05 m. Der Test prüft die Öffnung am Schnitt und einen Prüfzylinder von 80 mm Radius im Armloch der Anlegelage.
- Setzungen für den Verbund sind 490 g/m² bei 2,7 mm Loden und 85 g/m² bei 0,3 mm Futter. Der Loden zählt an doppelten Rändern zweimal. Wie beim Hemd ist die Masse gleichmäßig auf die Punkte verteilt. Knöpfe, Stichgarn, Taschen und Flicken kommen nach dem Fall ohne Zusatzmasse hinzu. Die Knopflöcher und Eingriffe sind optisch angedeutet. Der Filz erhält in Cycles ein prozedurales Relief, der GLB-Export übernimmt die Grundfarbe.
- Stand mit gesenkten Armen, feste Hemdauflage ohne Rückwirkung. Aus dem Hemdexport wird die Außenbahn anhand der Doppellage geprüft und für Blender auf 30 % der Dreiecke reduziert. Der Körper bleibt als eigenes Hindernis erhalten. Schwerkraft laut Auftrag 9,81 m/s². Reibungswert 6, Biegesteife 4 bzw. 12 am Doppelrand, 12 Teilschritte bei 30 Bildern/s, 54 Bilder und die Zugbegrenzung auf 16 % vor und 12 % nach dem Fall sind numerische Setzungen. Beim Annähern der Ruhelängen sinkt das Glättungsgewicht für die Weste quadratisch von 0,101 auf rund 0,001, damit die kurzen Stiche an der Kragenrundung beweglich bleiben. Die statischen Schritte prüfen die volle Außenbahn und die Haut, ohne erneute Selbstkollision. Das Protokoll meldet zusätzlich Schnittpaare der fertigen Stoffschale mit dem Körper und allen Hemdteilen.
- Die Zeitreserve gilt zwischen Schritten wie beim Hemd. Einzelne Blender-Aufrufe und der Export lassen sich damit nicht hart begrenzen. Laufzeit, Sitz, Öffnung und Kontakt nach dem Fall prüft die Leitung.

## Achte Runde am 27.12.2026

Laut `.cache/schneiderei/hemd-r7/log.txt` erreichte der Steg hinten 36,01 mm und vorn beidseits 29,00 mm Höhe. Die Halsluft lag bei 5,55 bis 9,42 mm. Zwei Sehnen überschritten 10° Neigung. Oben öffnete sich der Steg auf 43,17 mm. Die Spitzen lagen 1,06 mm unterschiedlich hoch.

- Die Steghöhen im Schnitt bleiben erhalten. Seitlich folgt der Umschlag dem niedrigeren Steg. Im flachen Schnitt kommen 10 mm für die Nahtdeckung und zum Nacken hin bis zu 2 mm für die Rundung hinzu. Die Breite bleibt hinten bei 48 mm und vorn bei 64 mm. Das Protokoll trennt die senkrechte Deckung von den je zwölf Stichen der verlängerten Spitzen. Alle acht übrigen Schnittteile bleiben unverändert. Die geänderte Stofffläche geht in die Masse des ganzen Hemds ein.
- Die gebügelte Einlage stützt den Nacken und federt entlang der Halsoberfläche auf die Öffnung der Anlegelage zurück. Beim letzten Zugausgleich wirken an Ansatz und Bruch gleich große Gegenbewegungen. Die Spitzen gleiten auf der Auflage zum Höhenausgleich. 36 mm Zielöffnung, 9,7° Neigung mit Reserve zur Vorgabe von 10° und 0,7 mm Korrekturweg je Spitze sind Setzungen der statischen Näherung.
- Beide Nahansichten verwenden 0,32 m Bildhöhe. Bei `getragen.png` war sie zuvor 0,46 m. Blickwinkel und übrige Kameras bleiben erhalten.

## Siebte Runde am 27.12.2026

Flo hat das Hemd der sechsten Runde bis auf die Kragenstellung abgenommen. Der Schnittvergleich mit D1661 umfasst flache Punkte, Anlegelage und Doppellagen der acht übrigen Teile. Rückenfalte und Saum bleiben unverändert. Der Blender-Fall rechnet das zusammenhängende Hemd mit der geänderten Kragenmasse neu.

- Setzungen nach den Richtwerten der Leitung sind 36 mm Steg hinten, 29 mm vorn, 48 mm Umschlag hinten und 64 mm an den Spitzen. 4,5 mm Vorneigung am Bruch beim Anlegen. Beim Heften bleibt die freie Außenkante für den Abstand zur Schulter weiter geöffnet. Der Halsknopf am Steg und das zugehörige Knopfloch haben je 11 mm Randabstand. Die Leiste bleibt geschlossen.
- Die statische Einlagenrechnung nach dem Fall gleicht Neigung, Halsluft und Stichabstände ab. Sie verteilt den Zug am Ansatz zunächst bei festgehaltener Halsnaht in Passe und Vorderteilen, danach ist die Naht wieder frei. Die Kopplung der Spitzen berücksichtigt einseitige Auflage. Das ist eine Näherung für die gebügelten Doppellagen. Der Kontaktabstand der Mittelflächen von 1,6 mm und die Biegegewichte sind Setzungen.
- Im Protokoll beziehen sich Neigung und Ausladung auf die Verbindung von Ansatz und Bruch je Stich, die Steghöhen auf deren senkrechte Komponente. Die Spitzenhöhen gelten ab Z = 0, links und rechts aus der Frontansicht. Die senkrechte Überdeckung schließt die verlängerten Spitzen ein. `kragen.png` zeigt den Kragen allein am Hemd mit 0,32 m Bildhöhe, `getragen.png` den Hals an der Büste mit 0,46 m Bildhöhe. Beides sind Kamera-Setzungen.

## Sechste Runde am 27.12.2026

In `.cache/schneiderei/hemd-r5/hemd-hoch.glb` liegen die Enden der Bruchkante 12,1 mm und die Spitzen 8,1 mm unterschiedlich hoch. Grundlage ist die Mitte zwischen Außen- und Innenfläche an den jeweiligen Schnittpunkten. Laut zugehörigem Protokoll lagen vor dem statischen Setzen 52 Stoffpunkte in der Haut, danach keiner. Die maximale Dehnung sank dabei von 65,98 auf 33,64 %. Das Ziel unter 40 % gilt damit in Runde 5 nur für die fertige Form.

- Die Spiegelebene des Stegs folgt den gegenüberliegenden Nahtmarken am Hals. Bei der statischen Anpassung bleiben 0,8 mm Reserve zu den Grenzen für die Halsluft (Setzung vor der Zugbegrenzung). Die beiden Kragenhälften teilen sich je Stich den größeren erforderlichen Öffnungswinkel. Die Rechnung verringert Knicke an der Außenkante durch die Biegung benachbarter Streifen. Das Protokoll nennt den Höhenunterschied der Enden und die größte Abweichung eines Stichs von der Mitte seiner Nachbarn.
- Die Passe gibt den Abstand der Faltenstiche vor. Der Zugausgleich bewegt die drei gefassten Lagen am gemeinsamen Stich zusammen. Die zwei Falten vor jeder Manschette liegen über jeweils zwei benachbarten Stichen. Am Bruch bleiben die Normalen der zurückgefalteten Innenseite von denen der Außenseite getrennt. Der geschlossene Ring behält beim Glätten der Mittellinie 216 mm Umfang. Der Schlitzbesatz hält die Ränder vor dem Zugausgleich auf höchstens 1,2 mm Abstand. Die Falten gehen über vier Reihen in die freie Bahn über. Diese Maße und die Biegewiderstände sind Setzungen.
- Die letzten beiden Saumreihen werden über die Seitennähte hinweg gemeinsam gepresst. Alle Änderungen am Sitz erfolgen nach dem Blender-Fall. Das statische Bügeln nähert die Wirkung von Einlagen und Nähten an. Es simuliert weder einen Bügelvorgang in Echtzeit noch eine vollständige neue Selbstkollision. Die Prüfbilder und der Schnitt bleiben vergleichbar mit Runde 5.

## Fünfte Runde am 27.12.2026

Runde 4 hielt alle Nähte geschlossen. Laut `.cache/schneiderei/hemd-r4/log.txt` erreichte der Ärmel nach dem Setzen 95,19 % Dehnung. 44 Punkte lagen laut Hautnormalen innen, bis zu 3,23 mm tief. Für Runde 5 bleiben Schulter, Armloch, Ärmelkugel, Leiste und Webbild erhalten. Der Schnitt hat 38.411 Punkte und einschließlich der Verstärkungen 1,2183 m² Stoff, entsprechend 219,30 g bei den vorgegebenen 180 g/m².

- Nach dem Fall in Blender folgt eine statische Näherung für gebügelte Einlagen. Der Steg folgt der Haut mit 7,5 mm Zielluft innen (Setzung im vorgegebenen Bereich 5–10 mm). Am Bruch drehen sich die 39 mm breiten Streifen des Umschlags bis zur Auflage auf Steg und Hemd. Die Berührungsgrenze von 1,6 mm und die Kopplung der Nachbarwinkel sind Setzungen. Das Modell nimmt quer zum Bruch steife Streifen an. Auf der Leiste bestimmt die höchste Stelle unter dem Knopfrand die Länge des Fadenstegs.
- Die Kellerfalte liegt an den ersten drei Maschen unter der Passe flach. Die doppelte Manschette ist längs versteift. Über beide weiterhin freien Schlitzränder greift der Besatz je 6 mm weit. Der gedoppelte Saum umfasst eine Maschenreihe. Er steigt über die äußeren 90 mm seitlich um 14 mm an. Diese Maße sind Setzungen.
- Die statische Rechnung begrenzt Zug in bis zu 80 Schritten mit Hautkontakt. 33 % ist eine numerische Setzung mit Reserve zum Prüfwert 40 %. Daraus lässt sich keine Materialkennzahl für Leinen ableiten. Die vollständige Selbstkollision läuft im Blender-Fall. Beim statischen Setzen wird der Kontakt zwischen Stofflagen nur am Kragen abgefragt. Im Protokoll stehen Dehnung und Hautdurchdringung vor und nach dem Zusatzschritt, jeweils bezogen auf denselben Schnitt und Körper. Stufe 6 und GLB verwenden das letzte gültige Ergebnis. Bei einem Fehler im Zusatzschritt bleibt der letzte Blender-Stand erhalten.
- `getragen.png` zeigt nach dem GLB-Export den aktuellen Körper als graue Büste mit Händen, Blickwinkel 38° wie bei `schraeg.png`. Der verdeckte Abschluss bei 0,96 m ist eine Setzung. Ohne Körper bleiben die fünf Hemdansichten. Der Test für die statische Rechnung läuft mit lokal verfügbarem NumPy, die übrigen Schnittprüfungen laufen mit der Standardbibliothek.

## Vierte Runde am 27.12.2026

Laut `.cache/schneiderei/hemd-r3/log.txt` waren alle Nähte geschlossen. Beim Absenken erreichte die Dehnung am Ärmel 251,54 %, nach dem Setzen 191,01 %. 55 Punkte lagen laut Hautnormalen innen, bis zu 3,79 mm tief. Am Anfang der betroffenen Schnittkante 31519–31611 bleiben zwischen Arm und Rumpf nur rund 4 mm Platz. Grundlage ist ein Schnitt parallel zur X-Achse durch den Körper in Standhaltung bei Y ≈ 27 mm und Z ≈ 1288 mm, abgelesen aus der Stoffmitte in `.cache/schneiderei/hemd-r3/hemd-hoch.glb`. Die Engstelle ist ein möglicher Grund für den Zug.

- Setzungen im Schnitt sind 15 mm mehr Armlochtiefe, 155 mm Schulternaht und 420 mm Ärmelweite unter der Kugel. Die Stiche am Armloch folgen auch beim Anlegen gleichen Bogenlängen. Die ersten Längskanten an der Achsel messen im Schnitt 3,90 statt 3,33 mm. Die Mehrweite vor der Manschette verteilt sich beim Einlegen über 18 Reihen.
- Am Hals treffen die Bögen ohne Sprung der Höhensteigung aufeinander. Der 22-mm-Steg folgt der nach vorn geneigten Halsachse. Der Umschlag ist 39 mm breit, die Ausladung beim Heften beträgt 26 mm, der Schnittradius 125 mm (Setzungen). Die beiden vorderen Enden bleiben rund 36 mm auseinander. Die Schnittprüfung vergleicht die Längen und prüft den Abstand des ganzen Kragens zu den übrigen Bahnen außer dem angenähten Steg.
- Das Heften bleibt auf dem feinen Netz mit der Masse aus der Stofffläche. Die Kontaktabstände für Haut und Stoff sinken von 3 und 2 mm auf jeweils 1 mm. Der Selbstkontakt bleibt bei 1,4 mm. Reibungswerte für Haut und Stoff jeweils 5, Selbstreibung 4. Beim Fall gelten 12 Teilschritte, Kollisionsqualität 5, Dämpfung 1,5 und Luftdämpfung 0,08. Diese Blender-Werte sind Setzungen für die enge Achsel und den Spannungsabbau. Geringere Abstände können mehr Durchdringungen zulassen.
- Die Stufen 4 bis 6 liegen bei 30 Bildern/s auf Bild 14, 78 und 106. Das Protokoll nennt zusätzlich P95 und Maximum je Schnittteil und den Ort der tiefsten Durchdringung. Die Werte der Heftlage erlauben noch kein Urteil über den Stand.

## Dritte Runde am 27.12.2026

Runde 2 schloss alle Nähte. Laut `.cache/schneiderei/hemd-r2/log.txt` lag die größte Verlängerung beim Anlegen am Kragen (90,19 %) und im Stand unter der hinteren Ärmelkugel (196,89 %). Die Prüfung gegen die nächste Hautnormale fand im Stand 108 innenliegende Punkte, höchstens 5,53 mm tief. Das sind Vergleichswerte für die nächste Anprobe.

- Setzungen am Hals sind 36 mm Öffnung, 22 mm Steg und ein 32 mm breiter, im Kreisbogen zugeschnittener Umschlag. Der Übertritt ist 26 mm breit. Die Leiste bleibt unter dem offenen Ausschnitt geschlossen.
- Das Armloch läuft an der Achsel flacher aus. Vom Ärmelumfang am Ansatz (264 mm) gehen zweimal 24 mm in Falten. Sie werden nur an der 216-mm-Manschette befestigt. Im übrigen Ärmel bleibt der Stoff frei. Diese Maße sind Setzungen.
- Das feine Netz und die Masse aus der Stofffläche bleiben auch beim Heften erhalten. Runde 2 lief damit bis zum Ende. Die Selbstkollision beginnt nach dem Verschmelzen. Der Abgleich der Ruhelängen dämpft lokale Knicke durch einen zweiten Differenzterm. Er verschiebt keine sichtbaren Punkte. Die Zugsteife steigt von 24 auf 32, die Biegesteife sinkt von 0,65 auf 0,45, die äußere Kollisionsdistanz der Haut steigt von 2 auf 3 mm. Das sind Löserwerte für diese Anprobe, keine vermessenen Leinenkennwerte.
- `stufe-1.png` bis `stufe-6.png` zeigen Anlegen, Heften, Verschmelzen, Fall in A, Absenken und Setzen. Die kleinen Frontbilder (480 × 320) entstehen direkt aus den Dreiecken, ohne den Simulationscache zu berühren. Bei 30 Bildern/s liegen die letzten drei Stadien auf Bild 14, 62 und 82. Im Protokoll stehen die Schnittteile an der jeweils längsten relativen Dehnung sowie die Durchdringung nach Fall, Absenken und zum Schluss.
- Übertritt und Umschläge liegen als zusätzlicher Besatz auf den simulierten Lagen. Die Einstiche an Leiste und Manschetten drücken das Profil lokal um 0,2 mm ein (Setzung). Der Garnzug wird nicht separat simuliert. Falten der Stoffbahn entstehen beim Nähen und Fallen. Die Garnfarbe wechselt entlang eines Fadens mit Stützstellen alle 4 mm (Setzung).

## Zweite Runde am 27.12.2026

Im ersten Lauf endete die Anprobe im Startbild. Der protokollierte Sprung von 1,5805 m entspricht dem größten Abstand der Heftlage zum flachen Schnitt. Für die zweite Runde bleibt die absolute Formzeit auf der angelegten Basis. Das Skript vergleicht vor dem Stoffmodifikator alle Punkte mit dieser Basis. Bild 1 darf bis auf 1 µm Rundung die Basis oder die Ruheform liefern und wird nie als Bewegung übernommen. Ab Bild 2 gilt die bisherige Sprunggrenze von 125 mm. Das Protokoll nennt beide Abstände. Die genaue Ausgabe des Modifikators in Bild 1 muss der Blender-Lauf bestätigen.

Scheitert die Startprüfung beim Heften, beginnt ein einzelner Ersatzversuch mit neuem Netz und unveränderter Heftlage. Nur in diesem Versuch behandelt Blender die räumlich angelegten Teile während der Montage als spannungsfrei. Das vermeidet einen flachen Start am falschen Ort. Nach dem Verschmelzen bestimmt in beiden Fällen der Flachschnitt die angestrebten Kantenlängen. Die Setzungen für die Aufstellung über Brust und Schulterblatt verteilen den Zug auf mehr Reihen. In der Kellerfalte halten die drei Lagen bereits beim Anlegen ihre Reihenfolge ein. Die 3-mm-Marke für die offenen Stiche und 18 mm als Abbruchgrenze sind Setzungen.

## Annahmen der ersten Runde

Der Auftrag gibt 180 g/m², 0,7 mm Stoffdicke und 9,81 m/s² vor. Leiste, Manschetten, Steg und Kragen sind verbundene Doppellagen mit doppelter Dicke und erhöhten Steifigkeiten. Blender erhält die Gesamtmasse einschließlich der zweiten Lagen gleichmäßig je Punkt. Der Besatz bleibt ohne Zusatzmasse. Die Leiste und die Manschetten werden geschlossen geheftet. Die Knöpfe übernehmen keine Haltekräfte.

Die Blender-Kennwerte für Reibung, Dämpfung und Biegung sind Setzungen in Anlehnung an die Hemdwerte aus `tools/kleidbau.py`. Nach dem Verbinden kann eine Ecke nur eine Ruheposition haben. Die Ruheform nähert daher die flachen Kantenlängen beider Seiten gemeinsam an. Die Rechnung protokolliert die Abweichung. Das Zeitbudget wird zwischen Simulationsbildern und über das Cycles-Zeitlimit geprüft. Ein einzelner Blender-Schritt, GLB-Export und Entrauschen sind dadurch nicht hart begrenzt.

### R8 · Verschränkte Arme in der Stube

Nur die Korrekturform für `Idle_Ruhig` neu backen, ausgehend von der Nahdatei mit den zwölf gepackten Formen je Seite. Das Werkzeug ersetzt ein vorhandenes `_KREUZ`. Die leeren Formfelder des Kopfes werden als glTF-Nullfelder gespeichert. Gegenüber R7 ist nach dem Entpacken nur `_KREUZ` geändert. Der vollständige Bau bleibt über `einkleiden.mjs` erreichbar.

```sh
node --import tsx tools/schneiderei/armzug.mjs public/figuren/held/m-foerster-schneider.glb .cache/schneiderei/kreuz-r8.glb --kreuz
```

- In [koerpermass.ts](../../src/spieler/koerpermass.ts) liefert das erste Bild des bisherigen Försters die Ausgangsdrehungen. R7 hatte die Reihenfolge der Arme umgekehrt. Jetzt liegt links oben. Die Zweiknochenlösung versetzt die Handgelenke im Brustraum um links (22, −40, −9) mm und rechts (−54, −62, −3) mm. Diese Setzungen aus der Kontaktprobe lassen den Ärmeln Platz. Die Gelenklängen bleiben erhalten. Die Auflage folgt der Brust beim Atmen. Das ersetzt für diese Ruhehaltung eine dynamische Rechnung mit Muskelkräften, Haftreibung und Stoffträgheit.
- Die letzte Form wirkt zwischen 40 und 100 mm Überkreuzung stetig stärker, begrenzt auf Handorte nahe der Auflage. Der Bau setzt außen einen Radius von 44 mm an, gleicht Spitzen an der Kontur auf 40 mm Zielradius aus und begrenzt danach wieder die Dehnung. Falten in der Beuge bleiben frei. Die 25 Formfaktoren und 18 Hilfsknochen genügen weiter. Der [Node-Test](../../tests/schneidertempo.test.ts) ergab im Laufschritt 0,0465 ms je Aufruf bei 1.000 Aufrufen ohne Änderung der Punktpuffer. Nahdatei 4.593.464 Byte bei einer Grenze von 4.640.000 Byte. Die Fernfassung bleibt auf R7.
- [Bewegungstest](../../tests/schneiderbewegung.test.ts) mit acht Atemphasen am gepackten Modell. Außenradius mindestens 39,36 mm in Beugeebene und Vorderansicht, diskret aus drei Tangenten im Abstand von 25° an elf Winkeln je Ansicht. Größte Entfernung der äußeren Hälfte des mitgeführten Hautstreifens zum Ärmel 11,46 mm, über den ganzen Streifen 25,13 mm. Die Ellbogenhaut ist im Spiel ausgeschnitten. Für diese Probe wird `.cache/schneiderei/koerper.glb` benötigt. Restquerschnitt mindestens 92,04 %, Hautdurchtritt am gezeichneten Netz höchstens 2,38 mm, Gesamtzug höchstens 69,01 %.
- Kontaktprobe an Ecken, Kantenmitten und Dreiecksschwerpunkten. Bei den offenen Ärmeln bedeuten mindestens vier erste Rückseitentreffer in sechs Achsenrichtungen innen. Größter Spalt an den geprüften Auflagen 0,61 mm, größte Eindringtiefe 1,42 mm. Aus der Frontrichtung bleiben 12,5–14,6 % der rechten Handpunkte vom linken Ärmel unbedeckt (Testsetzung unter 20 %). Die linken Finger erreichen den Gegenärmel, auch Teile der Hand bleiben frei. Das ist eine Strahlprobe ohne Spielkamera. Die genaue Verdeckung und der Umriss im Stubenbild sind noch zu prüfen.
