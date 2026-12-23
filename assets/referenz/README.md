# 3D-Referenzen zur Einzelabnahme

## Vergleich der beiden Ausarbeitungen

Die erste Ausarbeitung bleibt in `duo` erhalten. `duo02` enthält die geänderten Formen, Materialien und Bewegungen. Die folgenden Aufrufe verwenden für beide Seiten denselben Himmel und dieselbe Kamera.

```sh
node tools/mess/werkstatt.mjs --duo --tageslicht --zielbilder --entwurf assets/referenz/duo02 Vergleich02.html assets/referenz/duo/brachgaengerin.glb assets/referenz/duo/rotfuchs.glb
node tools/mess/werkstatt-vergleich.mjs Vergleich02.html Bilder02 90
```

Der Vergleich schreibt vier Einstellungen mit je 90 Bildern bei einem festen Zeitschritt von 1/30 s. Das ergibt zwölf Sekunden und erlaubt keine Aussage zur Spielbildrate. Der Lidschlag der Brachgängerin liegt in der ersten Einstellung bei etwa 1,25 s. Der Fuchs hat eine Standpose und einen Gehclip.

Für den Neuaufbau von Version 02 das separate Paket `Quellen02.zip` unter `.cache/koordination/` in einen neuen Unterordner entpacken. In diesem Unterordner zuerst die Figur mit dem neuen Kopf bauen, danach die Kleidung anpassen. Die Skripte erwarten Blender 5.2 und die Node-Pakete des Projekts.

```sh
(cd menschen/ausarbeitung02 && shasum -c Quellen.sha256 && bash lauf.sh --final)
node regenten/ausarbeitung02/kleidung.mjs menschen/ausarbeitung02/brachgaengerin.glb angezogen.glb
```

Das Ergebnis nutzt die nachfolgend beschriebene Höhenkorrektur und den Packschritt. Die Quellen des Rotfuchses und die Prüfungen seiner Augen und Pfoten liegen im selben Paket unter `spiel/ausarbeitung02/`.

## Gesunder Rotfuchs und Brachgängerin

Die beiden neuen Modelle sind getrennt von Kampf und Spielstand prüfbar. Die Vorher-Ansicht bezieht sich beim Fuchs auf die gesunde Grundform B, beim Menschen auf die gekleidete Referenz 02 mit Spielclips. Beide Modelle lassen sich durch Ziehen drehen. Die Nahansicht wechselt zum Kopf. Das Zielbild des gesunden Tiers ist die obere Reihe der ersten Studie.

```sh
node tools/mess/werkstatt.mjs --duo --entwurf assets/referenz/duo --zielbilder Duo.html assets/referenz/brachgaengerin.glb assets/referenz/duo/rotfuchs-grundform.glb
```

Der Fuchs geht auf der Stelle. Für eine Strecke von 24,3 cm pro Zyklus sind bei 0,6 Sekunden Dauer 0,405 m/s in Blickrichtung anzusetzen. Die Brachgängerin hat eine zusätzliche Höhenbahn für die flache Bühne. Stand, Ruhe und Gehen verwenden den tiefsten Punkt beider animierter Stiefel. Sprint und Rolle behalten ihre Flugphasen. Die zusätzliche Spur ist für die Vorschau bestimmt. Im Spiel berechnet `baueSohlenkontakt` die Höhe auf dem Gelände.

Für den Neuaufbau das lokale Paket `Modellquellen.zip` unter `.cache/koordination/` in einen neuen, leeren Unterordner entpacken. Die relative Verzeichnistiefe ist für die Prüfung des Zielbilds wichtig. Aus dem entpackten Ordner mit Blender 5.2 und den Projektpaketen arbeiten.

```sh
bash spiel/ausarbeitung01/bauen.sh Neulauf
node spiel/ausarbeitung01/schritt.mjs spiel/ausarbeitung01/Neulauf/rotfuchs.glb
(cd menschen/ausarbeitung01 && shasum -c Quellen.sha256 && bash lauf.sh --final)
```

Die beiden unkomprimierten Exporte liegen dann in `spiel/ausarbeitung01/Neulauf` und `menschen/ausarbeitung01`. Aus diesen GLBs (hier unter `Quelle/` abgelegt) im Projektstamm in einen neuen Ausgabeordner schreiben. Die Kompression prüft danach die Werte aller Datenfelder sowie die eingebetteten Bilder durch Rücklesen.

```sh
node tools/mess/werkstatt-stand.mjs Quelle/brachgaengerin.glb Stand.glb
node tools/mess/werkstatt-packen.mjs Stand.glb Ausgabe/brachgaengerin.glb
node tools/mess/werkstatt-packen.mjs Quelle/rotfuchs.glb Ausgabe/rotfuchs.glb
```

## Bisherige drei Referenzen

Stand 20.12.2026. Diese drei geriggten GLBs ersetzen im Prüfspiel jeweils die bisherige Fassung. Der gemeinsame Spielstand und die normalen PWA-Downloads bleiben unverändert. Die Herkunft steht in [HERKUNFT.md](../HERKUNFT.md).

## Form vor Material prüfen

Die Werkstatt zeigt mit `--zielbilder` die Gestaltungsstudien neben der 3D-Ansicht. „Tonmodell“ blendet die Materialien aus und erhält die Bewegung. Beim Menschen zeigt „Detail“ das Gesicht. Kamera und Bildausschnitt sind für eine Sichtprüfung angenähert. Das Konzeptbild liefert keine exakten Maße und keine verdeckten Ansichten.

```sh
node tools/mess/werkstatt.mjs --zielbilder Vergleich.html
node tools/mess/werkstatt.mjs --rolle marionettenfuchs --rohbau Fuchs.glb Form.html
```

Für eine einzelne statische Formstudie sind `brachgaengerin`, `marionettenfuchs` und `flussvater` als Rolle möglich. Das GLB muss seine Bilder und Puffer enthalten und Maßstab, Bodenursprung und Orientierung der zugehörigen Vorlage verwenden. Nur die gewählte Rolle wird ohne Spielanpassungen und Bewegungen gezeigt. So sind auch neue Teilnetze vor dem Rigging prüfbar. Für drei animierte, spielkompatible Varianten lädt `--entwurf Ordner` die drei gleichnamigen GLBs aus dem angegebenen Verzeichnis.

Die technische Prüfung in `blender-referenz01.json` beschreibt die vorhandenen Exporte. Ein neuer Aufbau mit anderer Topologie braucht nach der Formprüfung eine eigene geprüfte Vorgabe. Ein bestandener Export belegt keine Ähnlichkeit zum Zielbild.

## Wiederholen

Ab Projektstamm mit installierten Projektabhängigkeiten. Die drei ersten Befehle brauchen nur die versionierbaren Quellen im Arbeitsbaum. Das HTML enthält die drei Modelle, die gemeinsame Clipbank, den Betrachter und seine Abhängigkeiten. Die Ansicht zeigt die Modelle einzeln im Studiolicht. Größen zwischen unterschiedlichen Rollen lassen sich wegen der automatischen Wahl des Bildausschnitts nicht direkt vergleichen.

```sh
node --test tools/mess/blender-referenz01.test.mjs
mkdir -p .cache/bilder/G150
node tools/mess/werkstatt.mjs .cache/bilder/G150/Modelle.html
```

Der vollständige Neuaufbau verwendet das separate lokale Paket `Quellen.zip` mit den archivierten Ausgangsmodellen, dem Blender-Material des Fuchses, dem Schnittplan der Jacke, den Backskripten und deren Prüfsummen. Das Paket in ein neues Unterverzeichnis des Projekts entpacken, damit die Werkzeuge die installierten Module finden. Auf dem M1 wurde Blender 5.2.0 LTS auf einem CPU-Kern verwendet. Bei anderer Installation `BRACHLAND_BLENDER` setzen. Das Ziel muss neu sein.

```sh
lauf=$(mktemp -d .cache/werkstatt.XXXXXX)
unzip -q Quellen.zip -d "$lauf"
q="$lauf/Quellen"
bash tools/mess/referenzbau.sh "$q" "$lauf/Neubau"
node tools/mess/werkstatt.mjs "$lauf/Vergleich.html" \
  "$q/menschen/runde1501/final/brachgaengerin-kombiniert.glb" \
  "$q/tiere/runde1319/bau07/spuerfuchs-endwirt-1319.glb" \
  "$q/regenten/runde1318/pilot-final/flussvater-material.glb"
for datei in brachgaengerin marionettenfuchs flussvater; do
  cmp "$lauf/Neubau/$datei.glb" "assets/referenz/$datei.glb" || exit 1
done
```

Der Vergleich lädt rechts die geprüften GLBs im Arbeitsbaum. Bei absichtlich geänderten Eingängen den Neuaufbau erst nach Prüfung übernehmen. Das Werkzeug prüft Modellmaße, sichtbare Dreiecke, Gelenke, Clipbindungen, Materialkanäle und fehlende Bildverwendungen. Die zugehörigen Gegenproben vertauschen Pigment und Rauheit beim Wels sowie zwei Bewegungen des Fuchses und setzen eine Normalenkarte auf Schwarz. Alle drei geprüften Exporte ließen sich lokal bytegleich wiederholen.

## Sichtprüfung

- Die Brachgängerin verwendet die Langhaarwahl, die externe Clipbank und die Kleideranpassung des Spiels. Sieben Zugfalten verändern die Jackenform. In 21 Kontaktproben verlängern sich zwei vorhandene Schnittlinien am Riemen und am Ärmel auf 9,22 und 11,97 mm. Das sind Linienlängen, keine Eindringtiefen. Gesicht, Haaransatz und Jackensilhouette bleiben hinter dem Modellblatt zurück.
- Beim Spürfuchs ist der tote Endwirt die Referenz. Die alte und neue Fassung verwenden dieselbe Bewegung. Die Vorschau zieht die Laufbahn mit der Spielfunktion ab. Im Spiel kommen Hang und Pfotenkontakt hinzu. Bei 315 simulierten Schritten blieben sämtliche Gelenkmatrizen gleich. Acht kleine UV-Flächen der Trockenhaut belegen im Prüfraster keine eigene Fläche.
- Das Wehrmodell des Flussvaters nutzt die bestehende Körperform und neue Karten für Haut, Lamellen und Barteln. Die Studiovorschau spielt die eingebetteten Clips. Den zustandsabhängigen Umbau beim Heilen zeigt nur die gesonderte Spielprobe. Die Stirn bleibt am Wehr zu dunkel.

Die Kamera-, Kontakt- und Bildzeitprüfungen im Prüfspiel sind weiterhin für jede Freigabe erforderlich. Bilder der Einzelabnahme liegen lokal unter `.cache/bilder/G150/referenz-2012/`. Die Messfenster decken jeweils nur eine kurze Szene ab.

## Messung am M1

Die Zeitangaben betreffen die Browserausgabe. Kleinere p95-Werte sind besser. Die Messfenster waren für den Vergleich der jeweiligen Modelle ausgelegt. Sie erlauben keine Aussage über dauerhaft erreichte 60 FPS.

| Szene | Umfang je Fassung | p95 vorher | p95 nachher |
|---|---:|---:|---:|
| Brachgängerin, Stand vorn | 60 Intervalle | 18,1 ms | 18,2 ms |
| Brachgängerin, Stand hinten | 60 Intervalle | 17,4 ms | 18,2 ms |
| Spürfuchs, Kampf | 96 Intervalle | 18,2 ms | 18,3 ms |
| Flussvater, Vorlauf der zweiten Stauwelle | 51 Bilder | 17,7 ms | 17,6 ms |

Die Laufaufnahme der Brachgängerin gehört zur Sichtprüfung. Das Wehrbild zeigt den Kontakt mit der Welle. Die beiden Figurenstände im Bild haben unterschiedliche Lebenswerte. Für die Zeitmessung des Flussvaters wurden zwei separat aufgezeichnete, geprüfte Vorläufe mit gleicher Kamera bis vor den Einschlag verglichen. Die komplette Angriffsfolge konnte nicht phasengleich gemessen werden.

## G-150 · Lichtvergleich der Brachgängerin

Für den Materialvergleich dienen die lokale `Brachgaengerin-Kopfstudie.glb` und die unveränderte Quelldatei von Alexander Antipov aus [HERKUNFT](../HERKUNFT.md). Nur für diese UV-Belegung und die unbewegte Augenstellung. Die Rohdaten der Reflexionskarte werden neu gewichtet. Die Poren und Pigmentpunkte sind prozedural. Der 2048er Atlas basiert auf der 1024er Farbtextur. Die Streuung benötigt die beiden projektspezifischen Renderer. Cycles berechnet Streuung im Material, Three.js verbreitert den diffusen Lichtübergang nach Farbkanal. Die Augenreflexe werden in beiden Renderern gesondert behandelt. Ein allgemeiner GLB-Betrachter zeigt nur die eingebetteten Materialien.

```sh
lauf=.cache/bilder/D712-Hautstudie/nachlauf
mkdir -p "$lauf"
node tools/mess/hautstudie.mjs Brachgaengerin-Kopfstudie.glb 25.glb "$lauf/haut.glb"
node tools/mess/hautvergleich.mjs Brachgaengerin-Kopfstudie.glb "$lauf/haut.glb" "$lauf"
```

Jeder Lauf braucht ein eigenes Ziel. Die Werte in `Vergleich/Messwerte.json` beziehen sich auf die absoluten Farbabweichungen pro Kanal (0–255) der beidseitig sichtbaren Modellpixel und die Zahl abweichender Maskenpixel bei halber Deckkraft. Sie prüfen die Vergleichbarkeit der Bilder. Für Bewegung und Spielleistung ist eine separate Messung in der Welt erforderlich.

### Blick und Mimik

Ausgangspunkt ist die statische Hautstudie. Die Augen drehen sich zum selben Ziel. Die Gesichtszüge, Brauen und Wimpern sind auf diese eine Pose abgestimmt. Das Skript berechnet den Ansatz der einzelnen Haare auf der verformten Oberfläche. Die transparente Hornhaut empfängt im Three.js-Test keine Schattenkarte, damit die Reflexe unter dem Lid sichtbar bleiben. Die Iris empfängt weiterhin Schatten. Im Spiel müsste das Verhalten beim Wechsel in den Schatten separat geprüft werden.

```sh
lauf=.cache/bilder/D712-Blick/nachlauf
mkdir -p "$lauf"
node tools/mess/blickstudie.mjs Brachgaengerin-Haut.glb "$lauf/blick.glb"
node tools/mess/hautvergleich.mjs Brachgaengerin-Haut.glb "$lauf/blick.glb" "$lauf"
```

### Bewegte Gesichtsstudie

Eingang ist die lokale Datei `Brachgaengerin-Blick.glb`. Die Verformungen setzen deren Netze und Maßstab voraus. Die GLB enthält sieben Spuren. Die sechs Einzelreaktionen beginnen und enden neutral. Die Spur `Mimik` verbindet alle sechs Ausdrücke über zwölf Sekunden. Pro Gesichtshälfte sind Lider, Brauen, Wange und Mundwinkel separat steuerbar. Dazu kommen Nase, Oberlippe, Lippenform, Kiefer, Zunge, Blick und Kopfrotation. Die Falten entstehen durch Verformung der Haut. Die Kamera blickt auf die ruhende Figur. Die Bewegung des Kopfes ist für diese Pose ausgelegt. Das Körper- und Kampfrig der Welt bleibt unverändert.

```sh
lauf=.cache/bilder/D712-Mimik/nachlauf
mkdir -p "$lauf"
node tools/mess/gesicht.mjs Brachgaengerin-Blick.glb "$lauf/figur.glb"
node tools/mess/figur-engine.mjs "$lauf/figur.glb" tools/mess/mimik.json "$lauf/bilder"
blender -b -t 6 --factory-startup -Y --python-exit-code 1 -P tools/mess/figur-cycles.py -- "$lauf/figur.glb" tools/mess/mimik.json "$lauf/bilder" 4
node tools/mess/mimikfilm.mjs "$lauf/bilder" "$lauf"
node tools/mess/figur-engine.mjs "$lauf/figur.glb" tools/mess/mimik.json "$lauf" --werkstatt
```

Die Bilder 0000 bis 0287 werden pro Renderer zum Zeitpunkt Bildnummer geteilt durch 24 ausgewertet. Für die zeitliche Kontrolle beide Augen bei Bild 0032 prüfen. Die Aufnahmen mit vier Cycles-Samples und Entrauschung dienen der Bewegungsprüfung. Für Materialvergleiche in Nahaufnahme die Einzelbildreihe mit höherer Abtastung verwenden. Die 24 Bilder pro Sekunde sind das Ausgabeformat. Sie sagen nichts über die Bildrate der Spielwelt aus.

Für jeden Lauf einen eigenen Ordner verwenden. Die eingebettete 3D-Ansicht läuft als lokale HTML-Datei. Der Regler für die Zeit pausiert die Wiedergabe. Die Ansicht ist drehbar. Die Herkunft der Kopfgeometrie steht in [HERKUNFT](../HERKUNFT.md).

### Zielabgleich G-150

Die statische Blickstudie dient beiden Varianten als Ausgangspunkt. Das Modellblatt ist eine gezeichnete Referenz. Beide GLB-Stände verwenden dieselbe Kamera und dasselbe Licht. Der dritte Parameter von `mimikfilm.mjs` schaltet die linke Seite auf die bisherige Three.js-Fassung um.

```sh
lauf=.cache/bilder/D712-Zielabgleich-Neulauf
blatt=docs/bilder/zielbild/g150-brachgaengerin-studie-01.png
mkdir -p "$lauf"
node tools/mess/gesicht-ziel.mjs Brachgaengerin-Blick.glb "$blatt" "$lauf/Ziel.glb"
node tools/mess/gesicht.mjs Brachgaengerin-Blick.glb "$lauf/vor.glb"
node tools/mess/gesicht.mjs "$lauf/Ziel.glb" "$lauf/neu.glb"
for stand in vor neu; do
  node tools/mess/figur-engine.mjs "$lauf/$stand.glb" tools/mess/zielkopf.json "$lauf/$stand"
  blender -b -t 6 --factory-startup -Y --python-exit-code 1 -P tools/mess/figur-cycles.py -- "$lauf/$stand.glb" tools/mess/zielkopf.json "$lauf/$stand" 16
  node tools/mess/figur-engine.mjs "$lauf/$stand.glb" tools/mess/mimik.json "$lauf/$stand"
done
node tools/mess/zielvergleich.mjs "$blatt" "$lauf/vor" "$lauf/neu" "$lauf"
node tools/mess/mimikfilm.mjs "$lauf/neu" "$lauf" "$lauf/vor"
```

### Kieferkontur G-150

Für diese Wiederholung ist `vor.glb` der archivierte animierte Stand aus dem ersten Zielabgleich. Beide Stände mit `tools/mess/kiefer.json` in die Unterordner `vor` und `neu` rendern. Die dritte Kamera prüft die Dreiviertelansicht. Die Konturtafel verwendet nur die zwei Ansichten des Modellblatts.

```sh
node tools/mess/kieferkontur.mjs "$lauf/vor.glb" "$lauf/neu.glb" "$lauf" "$lauf"
```

`Messung.json` enthält den mittleren absoluten horizontalen Abstand in Pixeln des Modellblatts, jeweils frontal und seitlich. Die 28 frontalen und 14 seitlichen Zielpunkte wurden von Hand am gleichen Bild abgelesen, das zum Formen diente. Gemessen wird die Ruheform des Kopfnetzes ohne Haare und Kleidung. Der alte Kragen verdeckt einen Teil der Halskontur. Die Linien zeigen dort den darunterliegenden Hals. Die Abweichungen sind eine Anpassungskontrolle für diese beiden Kameras. Die verdeckte Tiefe und andere Blickwinkel bleiben Schätzungen.

### Neuaufbau des Kopfes mit MPFB

Lokale Figurenstudie. Die bisherige statische Kieferstudie liefert die Garderobe, Haare, Augen und Mundbestandteile. Die äußere Kopfgeometrie und die zugehörigen Texturen werden ersetzt. Die beiden Zeichnungen erlauben keine eindeutige Rekonstruktion der Tiefe. Die Dreiviertelansicht und die Mimik dienen der unabhängigen Sichtprüfung.

```sh
lauf=.cache/bilder/D712-Neuaufbau-Neulauf
blatt=docs/bilder/zielbild/g150-brachgaengerin-studie-01.png
quelle=https://raw.githubusercontent.com/makehumancommunity/mpfb2/30c159e4632ce72a6c0c6ec9650987cf432608cc/src/mpfb/data
mkdir -p "$lauf"
for f in 3dobjs/base.obj targets/macrodetails/caucasian-female-young.target.gz targets/macrodetails/caucasian-female-old.target.gz; do
  curl -fsSL "$quelle/$f" -o "$lauf/${f##*/}" || exit 1
done
uv run --python 3.12 --with numpy --with scipy tools/mess/grundkopf.py "$lauf" "$lauf/netz.json"
node tools/mess/gesicht-ziel.mjs Brachgaengerin-Blick.glb "$blatt" "$lauf/Kiefer.glb"
node tools/mess/neukopf.mjs "$lauf/Kiefer.glb" "$lauf/netz.json" "$blatt" "$lauf/Stand.glb"
node tools/mess/gesicht.mjs "$lauf/Kiefer.glb" "$lauf/vor.glb"
node tools/mess/gesicht.mjs "$lauf/Stand.glb" "$lauf/neu.glb"
```

Danach die Render-Schleife aus dem Zielabgleich mit `tools/mess/kiefer.json` für die Standbilder und unverändertem `tools/mess/mimik.json` für die Animation verwenden. Keine Umschaltung im Weltspiel.

### Profil und Blick G-150

Die Profilstudie verwendet den archivierten ersten MPFB-Neuaufbau als Vergleich. Der neue Kopf entsteht mit den aktuellen Schritten aus dem Neuaufbau. Iris und Hornhaut richten sich in Ruhe auf ein gemeinsames Ziel in 1,65 m Abstand auf Augenhöhe. Die optische Achse wird durch Drehzentrum und vordersten Hornhautpunkt angenähert. Der Scheitel liegt auf der anatomisch linken Seite.

```sh
node tools/mess/profilabgleich.mjs "$blatt" "$lauf/vor" "$lauf/neu" "$lauf"
```

Der Vergleich verwendet die transparente Three.js-Ausgabe von `kiefer.json`. Er misst die mittlere absolute horizontale Abweichung der Silhouette in 151 Zeilen des G-150-Profils (96 bis 246). Der Rand der Zeichnung wird aus dem Farbunterschied zum Hintergrund ermittelt. Es ist eine Kontrolle an der verwendeten Vorlage, keine Messung der Identität oder der räumlichen Tiefe.

Für die Feinstudie dient die archivierte Profilstudie als Vorher-Modell. Der Profilvergleich erfasst die obere Stirn zusätzlich in den Zeilen 72 bis 95. Die bisherige Messstrecke bleibt unverändert. `hautrelief.mjs` steuert die feine Verschattung im Hautatlas und die Falten im verdichteten Netz vor der Berechnung der Mimik. Deshalb für den Vergleich das fertige Mimikmodell verwenden. In beiden Renderern wirft die Gruppe aus Ansatz, Brauen und Wimpern wegen der feinen Strähnen keine eigenen Schlagschatten. Die lokale Abschattung ist im Atlas enthalten. Das Deckhaar wirft weiter Schatten.

### Hals und Blick

Der Vergleich verwendet die archivierte Feinstudie als Vorher-Modell. Die aktuelle Fassung verlängert das MPFB-Netz bis unter den geöffneten Kragen und verfeinert den vorderen Hals vor der Mimik. Die Standbilder nutzen weiterhin `kiefer.json`. Die Augen reflektieren in beiden Vorschauen ein angenähertes helles Fenster im Weltraum der Szene. Seine Darstellung hängt vom Blickwinkel ab. Die Stärke ist je Renderer auf dessen transparente Hornhautschicht abgestimmt. Das Fenster beleuchtet die Szene nicht zusätzlich. Die Iris selbst reflektiert schwächer. Die Materialkennung `lichtfenster` aktiviert diesen Effekt in den beiden Vorschauen. Ein gewöhnlicher GLB-Betrachter zeigt ihn nicht.

Für die sechs Kopfbewegungen gleicht das Rig kleine Drehungen am Brustbein näherungsweise aus. Der Übergang endet vor dem Kiefer. Für den weiteren Ausschnitt die bisherige Mimikbeleuchtung und die frontale Kamera aus dem Profilvergleich kombinieren.

```sh
node --input-type=module -e '
  import {readFileSync} from "node:fs"
  const lesen = name => JSON.parse(readFileSync("tools/mess/"+name+".json"))
  const studio = lesen("mimik")
  studio.ansichten.Kopf = [...lesen("kiefer").ansichten.Frontal.slice(0,3),504,636]
  console.log(JSON.stringify(studio))
' > "$lauf/hals.json"
for stand in vor neu; do
  node tools/mess/figur-engine.mjs "$lauf/$stand.glb" "$lauf/hals.json" "$lauf/$stand-hals"
done
node tools/mess/mimikfilm.mjs "$lauf/neu-hals" "$lauf/film-hals" "$lauf/vor-hals" "$lauf/hals.json"
```

### Haut und Ansatz

Für diese Fassung die archivierte Studie „Hals und Blick“ als Vorher-Modell verwenden. Die Vergleichsbilder entstehen mit unverändertem `kiefer.json`. Der gemeinsame Haarverlauf steuert den Ansatz auf der Kopfhaut und die Fasern. Lokale Helligkeitsunterschiede im Modellblatt und prozedurales Korn steuern Pigment, Rauheit und Oberflächennormalen. Die feinen Erhebungen sind eine Annäherung. Der untere Hals erhält keine zusätzliche gemalte Abdunklung durch den Kragen.

Zur Farbkontrolle das frontale Zielbild aus G-150 (links 0, oben 600, 336 × 424 Pixel) und beide Frontalrender bei 336 × 424 Pixeln vergleichen. Im 36 × 19 Pixel großen Feld am Hals ab (156, 342) liegen die mittleren RGB-Werte der Vorlage bei (152, 112, 87). Three.js erreicht (150, 112, 87), Blender (145, 105, 79). Der Ausschnitt endet oberhalb des Kragens.

### Schläfen und Gesichtskontur

Vorher-Modell ist die archivierte Studie „Haut und Ansatz“. Die Vorschau verwendet die bisherigen Kameras in `kiefer.json`. Die Seitensträhnen folgen beidseits eigenen Kurven über der Ohrmuschel. Die jeweils zwei Kanten einer Haarwurzel dürfen höchstens 1 mm auseinanderliegen. Der Generator prüft die Breite quer zum Verlauf. Ein Wechsel zwischen Kopfoberfläche und der ursprünglichen Fasertiefe hatte am Rand bis zu 42 mm breite Flächen erzeugt.

Die Nasenfalte läuft von der Außenseite des Nasenflügels in einem weichen Bogen am Mundwinkel vorbei. Textur und Verformung verwenden dieselbe Kurve. Der Vergleich der Nasenkontur nutzt die Profilzeilen 138 bis 186 des Modellblatts. Der mittlere horizontale Abstand sank in Three.js von 1,43 auf 0,46 Pixel. Die Messung bezieht sich nur auf die sichtbare Außenkante.

### Dutt und Blick

Vergleich mit „Schläfen und Gesichtskontur“ bei gleicher Kamera und Beleuchtung. Die Strähnen laufen von der Stirn über das Ohr in die Wicklung am Nacken. In Cycles lassen die Haarbündel einen Teil des Lichts im Schatten durch. Im Profilausschnitt von 302 × 424 Pixeln beträgt die mittlere sRGB-Helligkeit über dem Ohr (x 146, y 104, 46 × 17 Pixel) 25 von 255 gegenüber 12 zuvor und 33 im Zielbild. Der Wert beschreibt nur diesen Ausschnitt.

Die Augen stehen etwas enger und höher. Der gemeinsame Fixpunkt bleibt bei 1,65 m. Die angepassten Lider und Wimpern wurden in zehn Mimikphasen einschließlich Lidschluss in Three.js geprüft. Die 4 427 586 Dreiecke gehören zur Detailstudie. Vergleichsbilder liegen lokal unter `.cache/bilder/D712-Dutt-und-Blick/`.

### Kontur und Haar

Die Studie folgt auf „Dutt und Blick“. Die mittlere absolute Abweichung der vorderen Haarkontur im Profil sank von 4,53 auf 1,63 Pixel. Dazu im G-150-Ausschnitt (302 × 424) die Zeilen 52 bis 70 ab x 295 nach links prüfen. Referenzkante ab 13 Stufen Differenz in einem RGB-Kanal gegenüber x 299, Three.js nach Verkleinerung bei Alpha ab 128. Die Messung erfasst weder die Binnenform der Locke noch die Wangen. Der Vergleich liegt unter `.cache/bilder/D712-Kontur-und-Haar/`. In den zehn Mimikproben fallen einzelne punktförmige Wimpern am geschlossenen Lid auf. Das Referenzmodell mit 4 813 826 Dreiecken bleibt außerhalb der Spielwelt.

### Netztransfer als Versuch

Vorher ist „Kontur und Haar“. Die eigene prozedurale Feinskulptur mit 589 568 Dreiecken stammt vom selben Kopf. Ein unabhängiger Scan wurde hier nicht getestet. Der Versuch verwendet den Kern von [Mesh Data Transfer 2.1.0](https://extensions.blender.org/add-ons/mesh-data-transfer/) von Maurizio Memoli aus dem entpackten Erweiterungsordner (GPL-3.0-or-later, nur Werkzeug). Der SHA-256-Wert des getesteten Archivs ist `9d8690a72d32cdc09fb923c87735204c4392cb0c5bd6feaf913ff314abd707cc`. Es ist keine dauerhafte Installation erforderlich.

Nach dem Neuaufbau mit `netz.json` und `Kiefer.glb` aus dem obigen Ablauf einen frischen Unterordner verwenden. `mdt` bezeichnet den Ordner mit `core/mesh_data_transfer.py`.

```sh
blender -b --factory-startup -Y --python-exit-code 1 -P tools/mess/netztransfer.py -- "$mdt" "$lauf/netz.json" "$lauf/transfer"
node tools/mess/neukopf.mjs "$lauf/Kiefer.glb" "$lauf/transfer/netz.json" "$blatt" "$lauf/transfer/Stand.glb"
node tools/mess/gesicht.mjs "$lauf/transfer/Stand.glb" "$lauf/transfer/neu.glb"
```

Der Transfer sucht die nächste Oberfläche im bereits ausgerichteten Kopf. Maske und Flächenkontrolle schützen Kontaktstellen und Dreiecksrichtung. Die Differenzhöhe landet über `relief.bin` in der Normalentextur. Netzreihenfolge und UVs bleiben erhalten. Die Mimik wird danach neu erzeugt. Die Bilder unter `.cache/bilder/D712-Netztransfer/` nutzen dieselben Kameras, Licht und 16 Cycles-Samples. Im frontal auf 336 × 424 Pixel verkleinerten Bild stieg der mittlere absolute RGB-Fehler im Gesicht (x 113, y 118, 126 × 126 Pixel gegen G-150 ab Zeile 600) in Three.js von 12,18 auf 12,65 und in Cycles von 14,07 auf 14,48 von 255. Diese Messung enthält auch Licht- und Materialunterschiede. Der Versuch bleibt optional.

### Netztransfer mit Fisher-S-Scan

Wie beim vorigen Versuch liefert „Kontur und Haar“ das Vorher-Modell. Die zusätzliche GLB ist [Human von thunk3d.scanner](../HERKUNFT.md) mit CC BY 4.0. Das Werkzeug prüft den SHA-256-Wert des getesteten Exports. Der Pfad `$mdt` bezeichnet weiter das entpackte Add-on.

```sh
curl -fsSL https://huggingface.co/datasets/allenai/objaverse/resolve/main/glbs/000-059/ba56b4630f77467f9df8beec32772860.glb -o "$lauf/human.glb"
blender -b --factory-startup -Y --python-exit-code 1 -P tools/mess/netztransfer.py -- "$mdt" "$lauf/netz.json" "$lauf/scan" "$lauf/human.glb"
node tools/mess/neukopf.mjs "$lauf/Kiefer.glb" "$lauf/scan/netz.json" "$blatt" "$lauf/scan/Stand.glb"
node tools/mess/gesicht.mjs "$lauf/scan/Stand.glb" "$lauf/scan/neu.glb"
```

Der Transfer verwendet nur die frontal sichtbare Fläche. Die eigenen Formkorrekturen an Nasenspitze, Flügeln und Wangen sind Teil des Versuchs. Die geschlossenen Augen des Scans liefern keine offenen Lider. Bei 36 848 Dreiecken am Kopf blieben UVs und Indizes gleich. Keine Dreiecksumkehr gegenüber der ursprünglichen Ruheform. Zehn Mimikphasen in Three.js geprüft. Frontaler RGB-Fehler wie oben in Three.js 12,18 auf 12,07, in Cycles 14,07 auf 13,87. Mittlerer Abstand der Profilkante in Three.js ab Zeile 96 von 0,56 auf 0,62 Pixel. Vergleich unter `.cache/bilder/D712-Scantransfer/`. Kein Austausch der Spielfigur.

### Frühere Standpose

Die lokale Studie `Brachgaengerin-Stand.glb` enthält die in das Netz eingerechnete Standpose. SHA-256 `b9200f5c80189060e10cadce70e291965ef26a8419aae37415f9ef27d152f928`. Die Kameras und drei Lichtquellen sind fest. Cycles berechnet indirektes Licht, Three.js verwendet die Tonwertkurve des Spiels und Schattenkarten. Die Testszene enthält keine Spielwelt.

```sh
glb=Brachgaengerin-Stand.glb
ziel=.cache/bilder/D712-Rendervergleich/nachlauf
node tools/mess/figur-engine.mjs "$glb" tools/mess/figur-licht.json "$ziel"
blender -b -t 5 --factory-startup -Y --python-exit-code 1 -P tools/mess/figur-cycles.py -- "$glb" tools/mess/figur-licht.json "$ziel" 24
```

## D760 · Grundlage der Spielfassung (`duo03`)

`duo03/brachgaengerin.glb` ist `duo02` mit Kopf, Haar und Kragen der Codex-Studie „Scantransfer“ (Standmodell vom 20.12.2026, 21:14 Uhr, ohne Skelett). `node tools/kopfstudie.mjs <Standmodell.glb>` rechnet das Standmodell aus der Ruhepose in die Bindepose zurück und überträgt die Gewichte. `node tools/heldfein.mjs` baut daraus die Spielfassung.

`duo03/spuerfuchs-endwirt.glb` ist die Codex-Fassung „Referenz 01“ vom 20.12.2026: dieselben 64.569 Dreiecke und 98 Gelenke wie der bisherige Endwirt, dazu gebackene Farb-, Normalen- und Rauheitsbilder für Fell, Myzel, Trockenhaut und Lamellen. Sie ist noch nicht im Spiel.
