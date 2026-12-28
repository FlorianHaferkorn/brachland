---
last-reviewed: 2026-12-28
shelf-life-days: 90
owns: *.py, *.mjs
---
# D1720/D1721 · Musterhaus in Blender und im Spiel

| Aufgabe | Einstieg |
|---|---|
| Vier PNG, Laufprotokoll und Netzstatistik erzeugen | `haus.py` |
| Drei Spielstufen, Masken und Hüllen ausgeben | `spiel.py`, [Exportprobe](../../tests/hausspiel.test.py) und [Einbauprobe](../../tests/hausblatt.test.ts) |
| Fünf lokale CC0-Scans prüfen, ausschneiden, drehen und als WebP packen | `scans.mjs` |
| Lokale Verdeckung, 16-Bit-Positionen und Meshopt beim Spielbau | `packen.mjs` |
| Stecken, Wandachsen und Auflager ändern | `bau.py` |
| Wiederholteile und Beschläge bearbeiten | `teile.py` |
| Tragende Wand, Öffnungen und beide Putzlagen bearbeiten | `wand.py` |
| Lokale Netze mit Faserverlauf und Fasen ändern | `netz.py` |
| CC0-Scans, Alterung und Cycles-Knoten prüfen | `stoffe.py` |
| Kontakte, Durchgänge, Schwenkräume und Budgets prüfen | `pruefung.py` und [Gegenprobe](../../tests/hausbau.test.py) |

```sh
python3 -B tests/hausbau.test.py
blender --background --factory-startup --python tools/hausbau/haus.py -- .cache/bilder/D1720/r3
blender --background --factory-startup --python tools/hausbau/haus.py -- .cache/bilder/D1720/r3-detail --zwei-meter
```

Als zweites Argument nach dem Ausgabeordner ist ein weiteres [Hausblatt](../../content/hausblaetter/_INDEX.md) möglich.
Die Tafel zeigt je Teil von links heil, geflickt und kaputt. Der Maßstab wechselt zwischen den Gruppen.
Die Wiese und die Tafel zählen nicht zum Haus. In der Statistik zählen wiederholte Einbauten jedes Mal,
bei den eindeutigen Netzen nur einmal. Nur das Nahnetz kommt in Cycles. Mittel und fern werden separat aufgebaut.

Die Prüfung gilt für die Außenansicht. Sie prüft Kontakt von Baugruppen und deren Auflager am Nahnetz,
keine Festigkeit oder Tragreserven. Die Rohöffnungen dürfen ihre eigenen Ausbauteile enthalten.
Der Schwenkraum umfasst eine halbe Drehung nach außen. Ein abgesackter Laden muss dazu wieder eingehängt werden.
Große Holzkanten sind geometrisch gebrochen, kleine Kanten rundet Cycles in der Beleuchtung.

## Einbau aus dem Hausblatt am 28.12.2026

```sh
python3 -B tests/hausspiel.test.py
node --import tsx tests/hausblatt.test.ts
node --import tsx tests/haussaum.test.ts
node --import tsx tests/hausweg.test.ts
blender --background --factory-startup --python tools/hausbau/haus.py -- .cache/hausbau/einbau-r6 --spiel public/hausbau
```

Der letzte Aufruf prüft die Auflager und schreibt die drei GLB mit `-r6-` im Namen.
Er braucht das lokale Node mit den Projektpaketen im Suchpfad von Blender.
Die Sätze aus Runde 3 und 4 bleiben erhalten. Die Größen und Netzstatistiken stehen in
`info.json` unter `spiel` und in `log.txt` im ersten Ordner. Ohne `--spiel` bleibt es beim Bildlauf.
Für einen weiteren Bau desselben Typs ein Blatt in `content/hausblaetter/` eintragen und dessen Pfad zwischen
Laufordner und `--spiel` übergeben. Der Dateistamm kommt aus `spiel.name`. Das Spiel lädt je Region
die zugehörigen Blätter. Nur drei passende Stufen mit allen Werkstoffen ersetzen einen Bestand.

Die Lage folgt der langen Grundrissachse, mit der Eingangswand zum Ort. Die Schürze schließt unter
dem Planum, die Böschung schließt außerhalb der Auflager stetig an. Tür und festes Zubehör bleiben
in jeder Ansicht an der Lage des Nahnetzes. Die geschlossene Stube öffnet sich am Tritt mit F.
Die Kollisionshüllen umschließen die festen Teile, auch die Zwischenräume im Holzstoß und unter der Bank.

## Spielrunde 6 zu D1720/D1721 am 28.12.2026

Nur `?musterhaus=2`. [Vergleichskameras und Tasten](#adressen-und-vergleichsschalter).
Die Leitung prüft Bild, Bewegung und Retina-Zeit gegen Runde 5a (höchstens +0,5 ms laut Flo).
Der folgende Neubau nutzt die unveränderten Rohdaten in `.cache/hausscans/`, prüft die
SHA-256-Werte der verwendeten Karten und braucht weder Netz noch Blender.

```sh
node tools/hausbau/scans.mjs
python3 -B - <<'PYTHON'
import json, sys
from pathlib import Path
sys.path.insert(0,'tools/hausbau')
import haus, spiel
blatt = json.loads(haus.BLATT.read_text(encoding='utf8'))
blatt['spiel']['runde'] = 2
bau, info = haus.plan(blatt)
spiel.schreibe(bau, Path('public/hausbau'))
PYTHON
```

[Quellen](../../assets/HERKUNFT.md) und Maße von Flo, alle folgenden Gestaltungswerte
als Setzungen. Die Putzaufnahmen belegen 1800 und 1850 Pixel auf 1,80 und 1,85 m.
Nullpunkte sind die Mediane 129 und 209 der auf 640 Pixel verkleinerten Höhenkarten.
Das Werkzeug spreizt die Abweichung davon fünffach um 128 und speichert 64 Stufen.
Der Schichtvergleich addiert die Lage aus dem Hausblatt zum Bruchprofil. Die höhere
Schicht liefert Farbe und OpenGL-Normale. Die Ortsmaske enthält nur Bankabläufe,
Schadensgewicht, Moos und Feuchte. Cycles berechnet dieselben Abstände direkt,
das Spiel interpoliert je Wand aus 256 × 128 Proben. Der UV-Versatz wechselt nur
an Netzkanten. Die Putzdicke bleibt Teil des Mauerkörpers. Im Spiel nähert ein
einzelner Strahlversatz das Relief von 12 mm an, von 10 bis 12 m ausblendend.
Keine zusätzliche Silhouette oder Selbstverschattung. Cycles verwendet die
Normalen ohne Strahlversatz. Das Nahformat folgt der Brennweite und Entfernung
zur Zielebene mit 10 % Reserve über 1000 px/m. Die Detailkamera liegt 2 m vor der Wand.

Zwei ganze Streifen je Holzaufnahme tragen jeweils 248 nutzbare Pixel quer und 1800
längs. Die Breite folgt dem Zuschnitt. Die Scanfugen liegen außerhalb der Streifen.
Die Normale dreht mit der Faser. Objekt- und Werkstücknummer wählen Versatz und
Streifen auch über die Teilflächen gebogener Bretter hinweg. Es gibt keine gesonderte
Hirnholzaufnahme. Der braune Scan ersetzt dort die früher berechneten Ringe.
Für die Spiegelung unterhalb des Horizonts gilt der Boden vereinfacht als horizontale
Wiese auf Sockelhöhe. Der Hang selbst trägt bis 8 m die Blattlage nach D1461,
mit einem Meter Übergang zur Weltwiese. Kies bleibt auf Vorplatz und Pfad begrenzt.

| Rechnung aus der Exportprobe mit Saat 1720 | Byte |
|---|---:|
| Acht WebP in `material/haus6/` | 8.528.330 |
| Drei quantisierte Meshopt-GLB mit 4/3/2 Aufrufen | 963.144 |
| Neu unter `public/` von 14.000.000 | 9.491.474 |
| RGBA8 einschließlich Mipstufen, Kies und sechs Horststufen | 134.885.144 |
| Mit Ortsmaske von 137.000.000 | 135.409.432 |

Die Rechnung folgt dem bisherigen Hausbudget. Gemeinsame Weltkarten wie Bäume und
Wiese zählt es bei der Welt. Die Hausstufen laden keine der alten Putz- und Hofatlaskarten.
Der verkleinerte Restatlas erhält Dach und Stein. Keine GPU-Messung.

## Spielrunde 5a zu D1720/D1721 am 28.12.2026

Der Schalter bleibt `?musterhaus=2`. Das Spiel verwendet die drei Meshopt-Dateien der
vierten Runde. Für diese Runde ist kein neuer Bau nötig. Die [Pflanzprobe](../../tests/haussaum.test.ts)
und die [Einbauprobe](../../tests/hausblatt.test.ts) prüfen Geometrie, Lichtrechnung und Shaderanschlüsse.
Die Bildprüfung mit den [Vergleichskameras](#adressen-und-vergleichsschalter) und die
Retina-Läufe übernimmt die Leitung. Alle folgenden Farb- und Gewichtungswerte sind Setzungen.

- **Wiese.** Die senkrechten Karten in `haussaum.ts` erhielten bisher die blickabhängige
  Vorder- oder Rückseitennormale mit der Aufwärtskorrektur aus `mitDurchlicht`.
  Ihr Fuß erhielt zusätzlich den Faktor 0,52. Der Fotoausgleich 1,9 aus D272 fehlte.
  Sie empfangen Schatten und werfen selbst keine. Die Gewichtung der Bildschirmverdeckung
  ist ohne Bildprüfung unbekannt. Beide Karten verwenden jetzt die aus den Fußkanten
  bestimmte Hangneigung nach D1461. Der örtliche D1539-Mittelton trägt 72 % bei.
  Die breiten D272-Horste nutzen den belegten Ausschnitt ab der Wurzel nach
  `gras-horste.json`. Zwei Windkarten pro Horst ersetzen weiterhin die einzelnen Blätter.
  Bei gleichem Bestand gelten 12 cm Mindestabstand der Graswurzeln, am Pfad 9 cm und
  für Stauden 6 cm. Zwischen 5 und 8 m laufen Dichte und Scanverstärkung aus. Der
  Weltboden behält seinen Grundton. Schutt wird nur im Bereich von Kies und Tritt gelesen.
- **Glas.** Die Scheibe spiegelt den gemeinsamen Wasserhimmel. Der enthält keine
  Bäume. Für die vier Laubbäume mit dem größten Verhältnis aus Höhe und Abstand
  vor den Fensterseiten im Umkreis von 85 m dient die D367-Buche 0 an den jeweiligen
  Weltpositionen als Näherung. Die Scheibensteigung folgt zwei Wellen mit 0,3 mm
  Amplitude und 20 bzw. 37 rad/m. [Hausglas](../../src/world/hausglas.ts) verwendet
  Fresnel nach Schlick mit n = 1,52 aus dem Hausbau. Beide Grenzflächen zusammen
  reflektieren bei senkrechtem Einfall rund 8,17 %. Bei 4 mm Dicke bleiben Absorption
  und Strahlversatz unberücksichtigt. Der Vorhang ist Teil der Nahgeometrie.
- **Farbe und Licht.** Vor Feuchte und Moos bleiben im linearen RGB 31 % der
  Abweichung vom Helligkeitsgrau am Kalk, 39 % am Bauholz und 64 % am Frisch- und
  Spaltholz. Der Fensterstock erhält den Faktor 1,62. Die Oberflächenschichten bleiben
  erhalten. Je Ecke liefert die Wand unter einer langen Kante mit lichter Höhe h
  und Resttiefe d in m den Himmelsanteil h / √(h² + d²). Der Boden unter der Laube
  gilt für die Rückstrahlung als eben. Die Gewichtung beträgt 0,48 für den freien
  Boden und 0,5 für den oberen Halbraum, innen bleiben 8 % der Streulichtvorgabe.
  Das ersetzt eine weitere Lichtberechnung pro Bild. Die Schattenkarte bleibt aktiv.

## Vierte Spielrunde zu D1720/D1721 am 28.12.2026

Der Adressschalter bleibt bei 2. Die Spielprobe vergleicht die gelieferten drei Dateien byteweise
mit dem Neubau und lädt sie über Meshopt. Der Bau ohne Bilder funktioniert aus dem Projektordner so.

```sh
python3 -B - <<'PYTHON'
import json, sys
from pathlib import Path
sys.path.insert(0,'tools/hausbau')
import haus, spiel
blatt = json.loads(haus.BLATT.read_text(encoding='utf8'))
blatt['spiel']['runde'] = 2
bau, info = haus.plan(blatt)
spiel.schreibe(bau, Path('public/hausbau'))
PYTHON
```

| Probe mit Saat 1720 | Byte | Dreiecke | GLB-Aufrufe je Farbpass |
|---|---:|---:|---:|
| nah | 862.656 | 63.622 | 5 |
| mittel | 135.528 | 7.358 | 3 |
| fern | 13.680 | 326 | 2 |

Die [Einbauprobe](../../tests/hausblatt.test.ts) zählt mit Kies, Pflanzen und Farnen 99.688 Dreiecke.
Die [Wegprobe](../../tests/hausweg.test.ts) ergänzt 2.970 für den Boden und 1.939 für den Weg.
Das ergibt 104.597 von 110.000 Dreiecken. Die elf unveränderten Karten belegen laut `spiel.ausgabe`
7.562.678 von 10.000.000 Byte. Die vier Saumgruppen und die Farnvariante im Weltpuffer bleiben erhalten.
Diese Zahlen gelten für den Bau, die Bildprüfung und den Lauf im Spiel übernimmt die Leitung.

- **Lichtweg.** Am Tag 0 um `zeit=0.45` entfällt der direkte Strahl im Kernschatten vollständig.
  Aus Tageslicht, Tallicht und Mittagshimmel folgen auf der Horizontalen 24 % Restlicht.
  An der senkrechten Wand liefern beide Halbkugeln mit der bisherigen Verdeckungsgrenze
  von 45 % zusammen nur 7,2 % des besonnten Bodens. Für eine matte neutrale Probe mit
  8 % Albedo bleiben nach AgX mit Look unter 2 % des linearen Ausgabewerts der Bodenprobe.
  Der Hang hat keine Hausverdeckung. Hintergrund und Stärke der zusätzlichen Verdeckung
  aus der Bildtiefe sind am M1 zu prüfen. Das Ortslichtregister hat dort kein Feld.
  [Hauslicht](../../src/world/hauslicht.ts) setzt im offenen Schatten 19 % als Mindestanteil
  für dieselbe Fläche senkrecht zur Mittagssonne an. Die diffuse Untergrenze ist also 19/81
  der direkten Normalbestrahlung. Abschwächung in Fugen bis auf 60 %, Auslauf von 7 bis 8 m
  und bei Sonnenhöhen unter 30° sind Setzungen. Das ersetzt fehlende diffuse Rückstrahlung
  ohne weitere Strahlverfolgung. Der Wert gilt vor Bildschirmverdeckung und Tonkurve.
- **Holz.** Die Füllung fehlt jeweils einmal in drei Feldern. Die 14-mm-Fugen und die
  Lücken bleiben auch im mittleren Netz. Zwei Zwischenquerschnitte nähern den Bogen mit
  höchstens 18 mm Stich zwischen den Holmen an. Die [Bauprobe](../../tests/hausspiel.test.py)
  prüft Auflager und Abstände. Maserung und Farbton folgen dem Brettlos, Moos den nach oben
  gerichteten Kanten. Radiale Stirnrisse bis 6 mm Breite und 4 mm Relieftiefe sowie abplatzender
  Lack an der Wetterseite sind optische Setzungen nach Flos Zielbildern.
- **Saum.** Die [Pflanzprobe](../../tests/haussaum.test.ts) prüft 6.026 Horste, 96 Stauden
  und sechs Farne. Die hohen D272-Karten haben mindestens 80 % Höhenfüllung. Gekreuzte
  Windkarten ersetzen einzelne Halme. Der Kies folgt den Geländedreiecken auf 0,5 m Raster,
  vor der Bank reichen die Steine bis 1,16 m ab Wand mit 0,16 m Randstreuung.
- **Böschung.** Die Sperre einer ganzen Zellendiagonale an der Tonne erzwang einen Knick.
  Nur Rasterpunkte mit tatsächlicher Überdeckung der Auflager bleiben fest. Nach dem
  Binomialfilter folgen 48 Schritte zum Ausgleich der Krümmung bis 4 m ab Fahrbahnrand
  (Setzungen). Die zweite Höhendifferenz über Schritte von 0,5 m sinkt in der Wegprobe
  von 0,5203 auf 0,3621 m. Die Rechnung prüft Geometrie und Tritt, keine Bodenmechanik.

## Gesicherte dritte Spielrunde

| Probe mit Saat 1720 | Byte | Dreiecke | GLB-Aufrufe je Farbpass |
|---|---:|---:|---:|
| nah | 834.300 | 59.154 | 5 |
| mittel | 114.264 | 5.966 | 3 |
| fern | 13.352 | 326 | 2 |

Die elf Werkstoffkarten einschließlich D272 und D298 belegen 7.562.678 Byte als Dateien.
Das Limit von 8 MB bezieht sich wie in Runde 2 auf die Dateien. Entpackt mit Mipstufen
ergeben sich rechnerisch 137.708.312 Byte RGBA8 zuzüglich 524.288 Byte für die Wandmaske.
[Hausprobe](../../tests/hausblatt.test.ts) und [Wegprobe](../../tests/hausweg.test.ts)
zählen 83.830 Dreiecke mit Saum und Farnen sowie 3.600 zusätzliche Bodendreiecke und
1.939 zusätzliche Wegdreiecke gegenüber dem groben Raster der geprüften Kacheln.
Zusammen 89.369 bei Flos Grenze von 90.000 nah. Die vier Saumgruppen und die eine Farnvariante
bleiben erhalten. Das ist eine Geometrieprüfung ohne GPU. Bild und Bildzeiten prüft die Leitung.

- Die Grasnarbe nutzt die vorhandenen Gelände-Scans für Helligkeit und Relief. Der Verlauf
  des 1,05 m breiten Pfads gilt auch für die Wuchssperre. Am Sockel liegt der D298-Kies
  aus `gravel_floor_02` mit 2 m je Wiederholung. D272-Gräser und Kräuter stehen auf zwei
  gekreuzten Windkarten, beide Enden jeder Fußkante sitzen auf dem Gelände. Wilder Wein
  wächst aus zwei Wurzelstöcken bis unter die Laube. Hafttriebe und Weinlaub bleiben
  wegen der Wandbindung starr. Maße und Stückzahlen aus dem [Blatt](../../content/hausblaetter/_INDEX.md).
- Setzungen nach Flos Zielbildern sind 0,9 und 2,8 mm zusätzlicher Kalkabtrag im Relief,
  1,6 mm Haarrisse und 0,68 m Wasserlauf unter den Balkenköpfen. Die tieferen Brüche bleiben
  Geometrie. Fugen und Kanten tragen Moos. Als Näherung für mehrfache Lichtreflexionen
  bleiben mindestens 45 % des diffusen Umgebungslichts nach lokaler und regionaler Verdeckung.
  Die direkte Sonne folgt der Schattenkarte.
- Bretter erhalten Unterkanten mit Ausbrüchen bis 32 mm, die Auflage am Holm bleibt erhalten.
  Je nach Profil haben die Scheite 81 bis 100 % von 0,123 m Höhe und 81 bis 113 % von 0,44 m Länge.
  Setzung für Jahresringe sind 4 mm. Abgeflachte Rundlinge verhindern Wegrollen.
  Die Stapelprobe verwendet ruhende Lasten bei gleicher Holzdichte.
- Nagelfluh reicht zwei Steinlagen (0,48 m) tief ins Gelände. Die Tonne steht 4 cm über
  dem Planum. Der Auslauf steigt mit ihr. Der symmetrische Filter über 2 m glättet die
  Böschung auf dem 0,5-m-Raster, das auch die Wegplatten verwenden. Die Auflager bleiben fest.
  Mit abgeschaltetem Feldwegrelief (`&erdwege=0`) bleibt das 2-m-Raster.

### Adressen und Vergleichsschalter

Im Œntal `?region=oental&musterhaus=2&pixel=2&absetzen=406.65,-808.67,54.77&zeit=0.45&messung=1` öffnen.
Nur der Wert 2 aktiviert das Haus. Ohne Schalter bleibt der Bestand. WASD bewegt die Figur,
Q/E dreht, T/G neigt, F öffnet die Stube am Tritt und F3 schaltet die Messanzeigen.
Für den Vergleich denselben Bildausschnitt, Ladezeitpunkt und Wetterstand verwenden.
Die folgenden Koordinaten sind aus `hauslage` und dem Hausblatt umgerechnet, die Sichtfelder gelten für 3:2.

| Blick | Zusatz für die Adresse |
|---|---|
| Schräg auf die Bank aus rund 11 m, gesetzte Vergleichskamera | `&kamera=400.070,124.303,-801.800,397.313,124.823,-812.806&fov=38.88` |
| Nahkamera aus dem Hausblatt | `&kamera=401.838,124.083,-809.072,397.365,124.263,-812.879&fov=38.88` |
| Detail 2 m vor der Wand | `&kamera=398.930,124.163,-811.628,397.290,124.113,-812.773&fov=47.92` |

Je Lauf nur einen Zusatz verwenden. Seit Runde 5a für Bilder und Messläufe immer
`pixel=2` setzen. Flo nennt 24 ms mit und ohne Haus als Referenz und höchstens
0,5 ms Mehrkosten. Die Kosten lassen sich erst am M1 bestimmen. Die Schalter wirken nur auf das neue Haus.

| Zusatz | Vergleich |
|---|---|
| `&hausstoff=0` | Grauer Standardwerkstoff bei gleichen Netzen, Beleuchtung und Regen |
| `&hausrelief=0` | Keine Normalenkarte und kein Höhengradient. Der Höhenwert für den Farbabrieb bleibt erhalten. |
| `&hauspflanzen=0` | Ohne Ranken, Blätter, Farne und Horste am Haus, Kies bleibt |
| `&hausdetail=0` | Mittleres Hausnetz auch in der Nähe, Saum bleibt |
| `&hausschatten=0` | Ohne Schattenwurf des Hausnetzes |
| `&hausao=0` | Ohne gebackene Verdeckung der Bauteile |
| `&hausglas=0` | Ohne durchsichtige Scheiben |
| `&hauskarte=farbe`, `normale`, `hoehe`, `maske` oder `ao` | Einzeln den Grundton, die Tangentennormale, Höhe, Laufspuren/Flecken/Sockel in RGB oder freien Himmel kontrollieren. Bei Höhe ist Mittelgrau 0 mm, Weiß ab 4 mm. |

## Historische zweite Spielrunde

Der Putz folgt den beiden Cycles-Scans in `stoffe.py` mit 1,65 und 1,45 m je Kachel.
Farbe ist sRGB, OpenGL-Normale und D365-Höhen sind linear. Eine RGBA8-Karte je Haus
(512 × 256, 524.288 Byte im Speicher) trägt Bankablauf, Flecken, Höhe der Kruste und Feuchtesaum.
Zuschlag und Poren modelliert der Shader wie beim Cycles-Relief optisch. Die Brüche liegen im Netz.
Mit dem 8-mm-Oberputz lösen sich als Setzung 6 mm des 18-mm-Unterputzes, die zweite Stufe
führt weitere 12 mm bis zum Stein. V-Kerben gehen von den Öffnungen aus. Überfälzte Bohlen schließen
den Laubenboden. Verdeckte innere Kontaktflächen des Falzes sind ausgespart.

`packen.mjs` tastet für die lokale Verdeckung 16 kosinusgewichtete Strahlen je Ecke ab.
Die Reichweite beträgt Laubentiefe plus Balkenstärke, der Startabstand 2 mm gegen Selbsttreffer.
Die Verdeckung dämpft indirektes Licht. Das Sonnenlicht folgt der Schattenkarte.
Meshopt mit 16-Bit-Positionen erzeugt eine Knotenmatrix, die auch für Regenhöhe und Werkstoffkoordinaten gilt.
Zwei Reihen an der Traufe, Ortgänge und Zuschnitte behalten die Falze als Geometrie.
Im übrigen Dachfeld ersetzt ein Höhengradient den Grat, damit alle sechs D229-Farne ins Nahbudget passen.
Die Deckebene, die Tropfnasen und die Auflage der Moospolster bleiben erhalten.

Die aufwendigste Geometrie im alten Pflanzsaum war `horstgeometrie('pfeifengras')` in
`Hausmodell.tsx`. 26 × 120 Halme mit je drei Abschnitten und zwei Dreiecken ergeben 18.720 Dreiecke.
Zwei gekreuzte Windkarten pro Horst ergeben 104. Der Efeu haftet starr an der Wand.
Der entsättigte D298-Kies folgt dem Gelände ohne zusätzliche Trittstufe.
Am Weg begrenzen 0,55 m/m Gefälle des Zielprofils und 0,45 m/m zulässige Höhenänderung ab
Fahrbahnrand den Auftrag (Setzungen in `spiel.hang`). Die Platten folgen dem Geländeraster.
Am örtlichen Anschluss entfällt der zufällige geometrische Asphaltbruch für durchgehenden Tritt.

| Exportprobe im Speicher, Saat 1720 | Byte | Dreiecke | Aufrufe je Farbpass |
|---|---:|---:|---:|
| nah | 767.252 | 52.976 | 5 |
| mittel | 113.656 | 5.930 | 3 |
| fern | 13.172 | 326 | 2 |

Die GLB belegen zusammen 894.080 Byte. Die neun Werkstoffkarten einschließlich Kies
belegen 5.727.752 Byte. Die Weltkarten für Gras und Farn sind bereits geteilt.
Nah kommen 2.120 Dreiecke für den Saum und 6 × 784 für `farn_scan_a` hinzu, zusammen 59.800.
Im Übergang zeichnet das Spiel zeitweise zwei Stufen. Die Probe im Speicher prüft die
gepackten Dateien und Materialbindungen ohne GPU. Sie belegt weder Bildqualität noch Bildzeit.

## Historische erste Spielrunde

Die Setzungen zur Alterung folgen Flos Zielbildern. Schlagregen trifft mit 1 m Versatz je 2 m Fallhöhe
von der Wetterseite auf die Fassade. Lack löst sich längs der Faser an Kanten, unten und an Befestigungen.
Pfannenreihen weichen um bis zu eine halbe Falzbreite (9 mm) ab. Die Nordfläche hat dreimal so viele
Moospolster wie die Südfläche. Firstziegel stützen sich auf beiden Dachhälften ab. Die Scheite haben
gespaltene Auflagen und einen Rindenbogen. Der Wuchs geht von einem Stock um die Ecke. Cycles nutzt
D272-Graskarten, das Spiel bewegliche Horste und D359-Efeu. Beide nutzen den D229-Farn. Die einzelnen
Pflanzenplätze sind je Verfahren reproduzierbar, in beiden Verfahren unterschiedlich.

Der D298-Atlas bleibt über alle Häuser gleich. Die Grundfarbe liegt in sRGB vor, OpenGL-Normale und
Verdeckung, Rauheit und Metallanteil in linearen Daten. Eckfarben tragen Werkstoff, Schlagregen,
Zuschnitt oder Fensterlicht und Längsposition. Ein R8-Atlas je Haus hält die Fensterbankspuren.
Die Scheiben nähern die Durchsicht ohne Brechung an. D1666 verwendet Dach und Fenster aus der
mittleren Stufe für Regen und Traufkanten. Das Fallrohr endet über dem Fass. Eine Volumenbilanz
für Rinne und Fass ist darin nicht enthalten.

| GLB aus der Exportprobe mit Saat 1720 | Byte | Dreiecke | Aufrufe je Farbpass |
|---|---:|---:|---:|
| nah | 2.340.220 | 57.066 | 3 |
| mittel | 269.872 | 5.982 | 2 |
| fern | 17.808 | 326 | 1 |

In Summe 2.627.900 Byte. Die drei gemeinsamen Karten belegen 3.183.734 Byte, als RGBA8 mit allen
Mipstufen rechnerisch 67.108.860 Byte. Dazu kommen 32.768 Byte je Haus. Der separate Pflanzenbestand
nutzt die Weltkarten. Triebe, Blätter und Grashorste brauchen nah drei weitere Aufrufe, der Farn
eine Variante im bestehenden Weltpuffer. Die Tabelle zählt GLB-Primitiven ohne Schatten und Bewuchs.
Die Übergänge zeichnen zwei Stufen mit komplementären Pixelmasken.

## Runde 3 am 28.12.2026

Der erste Aufruf erhält die Kameras von Runde 2. Der zweite ersetzt nur die Kamera für `nah.png`.
Er zeigt einen Ausschnitt mit Fensterladen, Putz und Hackstock aus 2 m Abstand zur Südwand.
Jeder Lauf schreibt vier Bilder in einen eigenen Ordner. Der gewählte Kamerastand steht in `info.json`.

| Befund in Runde 2 gegenüber Flos Zielbildern | Änderung für Runde 3 |
|---|---|
| Große dreieckige Putzschäden, hoher dunkler Sockel | Wasserlauf und Abrieb auch zwischen den Rasterpunkten auswerten, die Bruchlinie am Eingang dreifach verfeinern und den Unterputz aufhellen |
| Glatte Bretter und gleiche, auffällig helle Balkenstirnen | Brettfarbe und Normalen aus demselben Ausschnitt des D298-Atlas, Pigmentverluste entlang der Schwundrisse, versetztes Mark und geometrisch gebrochene Hirnkanten |
| Weiße Striche auf den Pfannen | Kalkflächen durch gebrannten Ersatzton ersetzen, Falze am Kopf auslaufen lassen und die Feuchtemaske über Pfannengrenzen fortsetzen |
| Am Giebel fehlen die Ständer des Vorbildes | Drei Ständer auf Steinfüßen unter den Balkenköpfen und zwei Stützen vom Laubenbelag zu den Fußpfetten ergänzen |
| Kahle Wand und fehlendes Brennholz am Eingang | Efeutriebe mit gefalteten Blättern, gespaltener Vorrat am Giebel und neben der Tür, abgetretener Stein und unregelmäßiger Hackstock |

Die Prüfung der Scheite nimmt gleiche Dichte und ruhende Lasten an. Pro Säule muss das Lot des
gemeinsamen Schwerpunkts aller darüberliegenden Scheite durch jede Auflagefläche gehen.
Die Pfannen sind außen modelliert. Ihre nicht sichtbare Unterseite schließt die Schalung ab.
Die Dicke kleiner Lack- und Moosstellen erscheint im Relief. Drei lokale D367-Buchenkarten bilden den
fernen Waldrand im Umgebungslicht. Sie haben keine räumliche Tiefe. 32 Samples und der AgX-Kontrast
sind Setzungen. Die Bildprüfung und der M1-Lauf stehen aus.

## Runde 2 am 28.12.2026

Die drei Hauskameras bleiben für den Vergleich mit Runde 1 gleich. Die Nahkamera erfasst die ganze Bank
und die Tür. Ihre Position liegt 5,85 m vor der Wand. Die geforderte Qualität aus 2 m ist damit noch
nicht belegt. Lange Teile auf der Tafel sind für einen größeren sichtbaren Querschnitt stärker gedreht.

| Befund in Runde 1 gegenüber Flos Zielbildern | Änderung für Runde 2 |
|---|---|
| Große eckige Putzabbrüche | Bruchkanten beider Schichten lokal unterteilen, Kalkreste und kurze Risse an Öffnungsecken ausbilden |
| Gleichförmiges Holz, kreisrunde Balkenenden und geschlossener Lack | Brettabschnitte aus dem lokalen D298-Atlas längs der Faser, ausgeblichene Flächen, radiale Risse im Hirnholz und Lackverluste |
| Dunkle Fensterflächen und flache Beschläge | Sechs einzelne Scheiben je unbeschädigtem Fenster, Gardine an Stange, tiefere Laibung, Niete und getrennte Kloben |
| Starre Decke und quaderförmige Axt | Falten mit Auflagepunkten, Borte und Fransen, geformte Schneide im Hackstock mit Fichtenrinde |
| Schwarze Stellen an der Brüstung und wiederkehrende Löcher im Giebel | Holme und Pfosten getrennt fügen, Giebelriegel hinter abgestoßenen Brettern, Geländer an beiden Enden |

Das Glas hat als Setzung einen Brechungsindex von 1,52. Für den Schattenwurf gehen Lichtstrahlen
näherungsweise gerade durch die parallelen Scheiben. Den fernen Waldrand bildet die lokale Buchenkarte
im Umgebungslicht ab. Sie hat keine räumliche Tiefe. Die Wiese bleibt eine einzelne Fläche mit Kies am Haus.
Die lose untere Bandrolle bleibt in der Ansicht ausgehängt. Die Schließprobe gilt nach dem Wiedereinhängen.
