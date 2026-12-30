---
last-reviewed: 2026-12-28
shelf-life-days: 90
owns: *.py, *.mjs
---
# D1720/D1721 · Musterhaus in Blender und im Spiel

| Aufgabe | Einstieg |
|---|---|
| Reihenendhaus 1018 aus dem [Hausblatt](../../content/hausblaetter/zuschnitte/siedlung-1018.json), drei Stufen und [Geometrieprobe](../../tests/siedlung.test.py) | `siedlung.py` |
| Siedlungsrand als eigene Blender-Kulisse, regionale Sträucher und Hofplatten aus dem Spiel | `siedlungsrand.py`, `strauchprobe.mjs` |
| Vier PNG, Laufprotokoll und Netzstatistik erzeugen | `haus.py` |
| Drei Spielstufen, Masken und Hüllen ausgeben | `spiel.py`, `reihenspiel.py` (Reihenende 1018), [Exportprobe](../../tests/hausspiel.test.py) und [Einbauprobe](../../tests/hausblatt.test.ts) |
| Fünf lokale CC0-Scans prüfen, ausschneiden, drehen und als WebP packen | `scans.mjs` |
| Lokale Verdeckung, 16-Bit-Positionen und Meshopt beim Spielbau | `packen.mjs` |
| Stecken, Wandachsen und Auflager ändern | `bau.py` |
| Wiederholteile und Beschläge bearbeiten | `teile.py` |
| Tragende Wand, Öffnungen und beide Putzlagen bearbeiten | `wand.py` |
| Mauerwerk ausschneiden und Normalen mit der relativen Höhe abgleichen | `mauer.mjs` |
| Höhenlinien schneiden, Mauerwerk abtasten und Splittergruppen übertragen | `bruch.py` |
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
blender --background --factory-startup --python tools/hausbau/haus.py -- .cache/hausbau/einbau-r8 --spiel public/hausbau
```

Der letzte Aufruf prüft die Auflager und schreibt die drei GLB mit `-r8-` im Namen.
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

## D1721 · Bildzeit an der Bank am 28.12.2026

Basis `5ee730ae`. Nur `?bildzeit=1` aktiviert die Vorbereitung für die feinen
Bewohner. Am Musterhaus zusammen mit `musterhaus=2` prüfen. Beide Schalter
sind unabhängig. Die [Adresse zum Gehen](#adressen-und-vergleichsschalter)
um `&bildzeit=1` ergänzen. Für die Bankfahrt der Leitung gilt der Start
`?held=1&region=oental&kamera=398.5,123.9,-801.5,396,124.6,-812&fov=55&absetzen=405,-797,0&wetter=0&zeit=.4&musterhaus=2&bildzeit=1`.

| Vorlage | Merkmal und Maßstab | Umsetzung und Grenze |
|---|---|---|
| Bankbild `.cache/bilder/h8-neu/027.jpg`, Messungen der Leitung `.cache/mess/h8-objekt/werte.json` und `.cache/mess/h8-ursache/werte.json` | Bankfahrt bei 2304 × 1536. Um 1,13 s erscheint erstmals das Wimpernnetz mit 2.840 Punkten und acht Positionsformen. | Das Bild dient nur der Orientierung. Keine Orts- oder Figurenkoordinaten im Patch. |
| `public/figuren/held/m-foerster-fein.glb` und `m-foerster-fern.glb`, [Wimpern](../../src/spieler/wimpern.ts), [Szene](../../src/scenes/RegionsSzene.tsx) | Originalressourcen 1:1, LOD unter 5 m. BRACHLAND-Eigenbau und Spielnutzung gemäß [Herkunft D1353/D1354](../../assets/HERKUNFT.md), Kopf CC BY 4.0, Kopfform Apache 2.0, übrige Teile CC0. | Keine neuen Assets. Nur der Zeitpunkt der ersten Übergabe an den Renderer ändert sich. |
| Leitungsprobe `.cache/h8-vorladen.mjs`, three.js 0.187.0, `WebGLMorphtargets.update` | Die Probe erzwang zwei Bilder. three legt die Textur je Geometrie beim Zeichnen an. | Technische Setzung ist ein einzelner Durchgang auf ein privates 1 × 1-Ziel. Die Spiel-LOD bleibt aktiv. |

[Nahfigur](../../src/scenes/nahfigur.ts) und [Vorladen](../../src/scenes/vorladen.ts)
sind die beiden Laufzeitdateien. In der Ladeschlange ab unter 60 m folgen
Hauptprogramm, Vorbereitung des separaten Ziels und Wimpernaufruf in getrennten
Bildern. Die Kopie teilt Netz, Material und Knochenpalette. Sie zeichnet ohne
Schattenaufbau und ohne die Haken der Spielansicht. Die regulären Schwellen
18/22 m bleiben bestehen. Die Nahfigur kann beim Start in der Nähe später
bereit sein. Bei Abbau endet die Vorbereitung, bei Fehler oder nach 120
Wartebildern je Übersetzung (Grenze aus D930) bleibt der reguläre Zeichenweg.
Die [Ladeprobe](../../tests/ladeschlange.test.ts) prüft die Wiederverwendung
der Morphtextur ohne GPU.

Die Spitzen 65,3 und 66,9 ms sowie 49,9 und 34,4 ms mit erzwungener LOD
stammen von der Leitung vor dem Einbau. Für die Abnahme auf M1 Retina
Kaltstart und erste Figur mit erfassen, die Bankfahrt aus Runde 8 ohne
erzwungene LOD jeweils mit und ohne `bildzeit=1` wiederholen, Ein- und
Austritt bei 5 m vergleichen. Ziel laut Flo sind 50 Bilder/s. Eine Verlagerung
der Spitze in die Ladephase ist gesondert zu prüfen.

### Spielrunde 9 am M1, 28.12.2026

Der Versuch mit `bildzeit=1` nutzt die bisherigen Scanmaterialien, Windgewichte
und Gebäudemaße. Er sortiert Bäume und Sträucher für Blick und Sonnenlicht
getrennt aus. Die Hausgruppen beschneiden ihren Zeichenbereich pro Kamera.
Die fünf PCF-Proben drehen sich gemeinsam um denselben Winkel. Die letzte
Rundungsstelle kann sich gegenüber fünf einzelnen Winkelsummen unterscheiden.

Zwei Durchläufe je Stand in Chromium mit Metal, 2304 × 1536, 55° und
unveränderter Figurenwahl. Die Gesamtansicht erreicht 48,5 → 50,9 Bilder/s.
110 von 613 Intervallen liegen noch über 20 ms, p95 beträgt 33,4 ms.
Die Fahrten an Bank und Sockel kommen zusammen auf 60,0 → 59,9 Bilder/s.
Hier benötigt eines von 963 Bildern mehr als 20 ms. Höchstwert 33,4 ms.
Der frühe Sichttest für die Hausgruppen verwendet die vorhandenen Teilkacheln
schon vor dem ersten Puffertransfer und je Licht- oder Spielkamera getrennt.

Eine zusätzliche Browserprobe erfasst den ersten Aufruf des Wimpernnetzes
bei 1,14 s. Vorher dauerte er 15,7 ms mit einer neuen Textur, nachher
0,3 ms ohne neue Textur. Das sind Aufrufzeiten auf dem Hauptthread.
Die 1 × 1-Probe kostete beim Laden 3,5 ms und legte drei Texturen an.
Der Start selbst hat weiterhin lange Bilder. Das Ziel von durchgängig
50 Bildern/s bleibt offen. Sichtprüfung auf 192 Bildpaaren mit festem
Kameraverlauf, beide Passagen im Video mit separat gemessenen Intervallen.

## Spielrunde 8 zu D1720/D1721 am 28.12.2026

Basis `a94232a9`, nur `?musterhaus=2`, Vorgabe aus.
[Adressen und Tasten](#adressen-und-vergleichsschalter) und [Herkunft](../../assets/HERKUNFT.md).
Die Aufnahmen von Eingang und Zielton dienen dem Vergleich. Daten stammen aus den
lokalen Karten. Alle Zuordnungen zu Schäden und Volumen sind Modellannahmen.

| Vorlage unter `public/material/` | Merkmal und Maßstab | Übertragung und Grenze |
|---|---|---|
| [bruch-relief.webp](../../public/material/haus6/bruch-relief.webp), damaged_plaster, Amal Kumar | Kontur auf 1,85 m | Unveränderte Schwellen und Putzlagen aus Runde 7. Nur innerhalb der freigelegten Fläche werden Kanten länger als zwei Höhentexel halbiert. |
| `haus-scans.webp`, `haus-scans-nor.webp`, `haus-scans-hoehe.webp`, old_stone_wall, Charlotte Baglioni | 2 m je Kachel unten rechts laut `haus-scans.json` und `hoehe.json`. Farbe und OpenGL-Normale je 512², Höhe 256², Weiß außen | Mittlerer Quadratmeter bei voller Quelldichte. Tiefe an jedem Netzknoten bilinear aus der Originalhöhe. Farbe ist die vorhandene kanalweise normierte D284-Modulation in sRGB, keine gemessene absolute Albedo. |
| `schutt-farbe.webp`, `schutt-normal.webp`, rocks_ground_01, Rob Tuytel | 1024² auf 2 m, Pixelabstand 1,953125 mm | Die konvexe Hülle jeder ausgewählten hellen Pixelgruppe liefert den Grundriss. Ein gemeinsamer Versatz je Stelle erhält die relativen Orte. Die Hülle schließt Einbuchtungen. Der Scan zeigt Bodengeröll und belegt weder Putzdicke noch Flugbahnen. |

Alle drei Scans stammen von Poly Haven, CC0, Bearbeitung und Einbau ins Spiel erlaubt.

**Mauerwerk.** Das Viertelmeterraster setzt den Bezugspunkt je Schadensmitte auf
ganze 64 Farbtexel. Jeder Zuschnitt bleibt innerhalb der Karte. Nach oben wächst V.
Die Nah-UV enthalten den Versatz. Im Mittelnetz bestimmt die nächste Schadensmitte
denselben Versatz für den Südwandabdruck. Der Zuschnitt kann sich wiederholen.
Der Höhenmittelwert der Kachel trennt die Rollen 29/30 als Näherung für Vertiefungen.
Die Farbe folgt durchgehend dem Scan, ohne eigene Mörteltönung oder Moosmischung.
Die Rauheit interpoliert die bisherigen Endwerte nach der Höhe. WebP-Alpha enthält
die bilineare Höhe, mindestens 1/255 zum Schutz der Normalen vor Transparenzverlust.

**Tiefenprüfung.** `mauer.mjs` vergleicht den Differenzenquotienten g der normierten
Höhe pro Meter mit der über dieselbe Strecke gemittelten Neigung s der Normalen
(−nx/nz nach rechts, +ny/nz nach unten). Der Ausgleich Σ(gs)/Σ(g²) über die
Kachel ergibt über 2, 4, 8 und 16 Höhentexel zu je 7,8125 mm waagrecht rund
17–22 mm und senkrecht 19–24 mm, Korrelation 0,71–0,88. Die Streuung mit Richtung
und Filterweite sowie die Perzentilstreckung in D365 erlauben keine absolute Messung.
Daher bleiben 8 + 18 mm Putz und maximal 20 mm Relief aus dem Hausblatt.
Über dem Hackstock ergibt das rund 45,9 mm Gesamttiefe im Modell.

**Schutt.** Otsu trennt bei 134 im ganzzahligen RGB-Mittel. Vierer-Nachbarschaft,
erhöhtes Alpha gegenüber dem Rand und nach außen gerichtete Normalen bestimmen
die Auswahl. Kein Stück wird zweimal verwendet. Die Ausschnitte liegen über der
Schadensbreite mit dem bisherigen seitlichen Streumaß je Seite. Tiefe und Streumaß
folgen wie in Runde 7 der Fallzeit. Das Suchraster folgt dem größten Kornradius.
Größere Stücke haben Vorrang. Tritt, Pfad, feste Einbauten und bereits belegte
Kreise bleiben frei. Die Dicke eines liegenden Prismas folgt dem Höhenunterschied
zwischen Spitze und niedrigstem Randpixel mit dem 60-mm-Ansatz aus
`src/world/bodenpom.ts`, begrenzt wie bisher durch 5–23 mm und 0,78 × Radius.
Die 218 Prismen behalten eine volle Standfläche. Die Spielauflage schert sie am
Geländeknick wie bisher. Aus rund 17,99 l Verlust bleiben 2,43 l am Boden,
je Stelle höchstens 14 %. Das ersetzt die alten Zufallspolygone. Keine zusätzliche
Bodentextur, keine Stoßsimulation. Der Spielpfad ergänzt den Schutt beim Export.

**Aufwand.** Im gemeinsamen Putzmaterial ersetzen vorberechnete UV und zwei
direkte Kartenproben die Atlasumrechnung und die getrennte Farb- und Moosrechnung.
Die Nahstufe zieht die Facettenneigung näherungsweise von der Scan-Neigung ab.
Cycles nutzt die Scan-Normale ohne diese Korrektur. Putzparallaxe, Sonnenproben,
Verdeckung und Entfernungen bleiben erhalten. Die Einbauprobe prüft beim
dekodierten GLB die UV auf 0,8 mm und die Auflage auf 1 mm.
114.856 / 7.540 / 326 Dreiecke, 4/3/2 Aufrufe. Mit Saum und Farnen 150.922,
dazu 2.970 Boden und 1.939 Weg, zusammen 155.831 von 170.000.
GLB 2.404.100 von 3.000.000 Byte, mit Scanpaket 11.149.554 von 14.000.000 Byte.
Karten mit Mips, Abdruck und Maske rechnerisch 136.911.296 von 137.000.000 Byte.
Keine gemessene GPU-Belegung.

**Spielvergleich am M1, 28.12.2026.** Der Blender-Export stimmt für alle drei Stufen
byteweise mit den gepackten Modellen überein. Je zwei Durchläufe vor und nach dem
Umbau in umgekehrter Reihenfolge. Browser 2304 × 1536, 55°, trocken, Tageszeit 0,4.
Je 6 s frontal und je 4 s entlang Bank und Sockel. Bildzeiten ohne Aufnahme gemessen,
Bilder je Sekunde über alle Intervalle der jeweiligen Strecke.

| Blick | Vorher | Jetzt | p95 vorher → jetzt (ms) | Spitze jetzt (ms) |
| --- | ---: | ---: | ---: | ---: |
| Frontal | 44,7 | 40,8 | 33,9 → 34,5 | 48,6 |
| Vorbei an der Bank | 58,4 | 55,9 | 17,6 → 32,4 | 66,9 |
| Am Sockel | 60,0 | 59,9 | 17,7 → 18,6 | 33,2 |
| Beide Fahrten zusammen | 59,2 | 57,9 | 17,7 → 18,7 | 66,9 |

Frontal +2,11 ms pro Bild, bei den Fahrten zusammen +0,37 ms. Im neuen Stand fällt
an der Bank zweimal nach rund 1,13 s jeweils ein Intervall über 50 ms auf. Auch
vorher gibt es dort einen Ausschlag. Keine Abnahme für durchgehend 50 Bilder/s.
Im Vergleich wirkt der Bruch unregelmäßiger, der Stein unter dem Fenster heller
und bei der flachen Beleuchtung schwerer vom Putz zu unterscheiden. Efeukanten
noch eckig. Die Stichproben bei 12, 21 und 31 m zeigen die erwarteten Stufen.
Bildpaare und Film unter `.cache/bilder/D1721/haus8-paar.jpg` und
`.cache/bilder/D1721/haus8.mp4` in der Bildablage, getrennt von der Messung.

**Lokaler Neubau und gezielte Prüfung** aus dem Projektordner. Die ersten beiden
Befehle erzeugen nur die r8-Karten und die drei GLB mit `-r8-`. Für die reine
Prüfung ab `tests/hausbau.test.py` starten. Diese Probe enthält `mauer.mjs --pruefen`.

```sh
node tools/hausbau/mauer.mjs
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
python3 -B tests/hausbau.test.py
python3 -B tests/hausspiel.test.py
node --import tsx tests/hausblatt.test.ts
node --import tsx tests/haussaum.test.ts
node --import tsx tests/hausweg.test.ts
python3 -B scripts/check_index.py --strict
python3 -B scripts/check_ledger_ids.py
```

## Spielrunde 7 zu D1720/D1721 am 28.12.2026

Nur `?musterhaus=2`, Vorgabe aus. [Adressen und Tasten](#adressen-und-vergleichsschalter).
Die Leitung prüft in Bewegung gegen Runde 6 mit `pixel=2`, Grenze laut Flo +1 ms.
Lokaler Bau aus den vorhandenen Scankarten und Prüfung ohne Blender im Projektordner.

```sh
python3 -B - <<'PY'
import json, sys
from pathlib import Path
sys.path.insert(0,'tools/hausbau')
import haus, spiel
blatt = json.loads(haus.BLATT.read_text(encoding='utf8'))
blatt['spiel']['runde'] = 2
bau, info = haus.plan(blatt)
spiel.schreibe(bau, Path('public/hausbau'))
for t in bau.teile:
    if t.art=='Mauer':
        for s in t.netz.schaeden:
            print(t.netz.seite,s)
PY
npx tsc --noEmit
python3 -B tests/hausbau.test.py
python3 -B tests/hausspiel.test.py
node --import tsx tests/hausblatt.test.ts
node --import tsx tests/haussaum.test.ts
node --import tsx tests/hausweg.test.ts
python3 scripts/check_index.py --strict
python3 scripts/check_ledger_ids.py
```

**Lage der Brüche.** Südwand in Hausmetern, x ab linker Ecke, z über Sockel,
Bezugsebene y = −4,40 m. Maximale Tiefe je Stelle vor Quantisierung relativ zur
welligen Außenhaut einschließlich Fugen. Alle Gestaltungswerte sind Setzungen
innerhalb von Flos Vorgaben.

| x in m | z in m | Stelle | Tiefe in mm |
|---:|---:|---|---:|
| 0,04 | 0,93 | Rinne | 46,0 |
| 1,52 | 0,43 | Sockel am ersten Fenster | 46,0 |
| 2,62 | 0,93 | Rechte Laibung am ersten Fenster | 39,6 |
| 4,58 | 0,50 | Linker Ablauf über der Bank | 45,6 |
| 5,82 | 0,64 | Rechter Ablauf über der Bank | 46,0 |
| 6,88 | 1,22 | Über dem Hackstock zwischen Bank und Tür | 46,0 |
| 7,48 | 0,52 | Spritzwasser neben der Schwelle | 46,0 |
| 7,80 | 1,13 | Linke Türlaibung | 43,5 |
| 11,30 | 0,48 | Sockel rechts der Tür | 46,0 |
| 16,76 | 1,51 | Rechte Hausecke | 45,9 |

**Schichten.** `bruch.py` liest die Höhe von [bruch-relief.webp](../../public/material/haus6/bruch-relief.webp) mit sharp.
Für die Farbe gelten dieselben UV in Metern. Tiefpass auf 10 mm und vier Proben je
Knoten trennen die Körnung ab. Die relative Vertiefung der Aufnahme, gewichtet mit
der Stärke und am Rand der Schadenszone auslaufend, schneidet bei 0,365 und 0,525
die zwei Schichten. Die Zuordnung zu Millimetern ist eine Setzung. Das Raster im
Schaden hat 24 mm Sollweite, am Schnitt entstehen kürzere Kanten. Für die
Quantisierung bleiben 5 % Abstand zu den Enden der geschnittenen Kante.
Über 3 m beträgt die Welle bis 20 mm. Unter 8 mm Kalk und 18 mm Grobputz bildet
das geschlossene Netz die gewölbten Steinköpfe und 20 mm tiefen Fugen.
An Ecken und Laibungen fehlt quer bis zu 17 mm. Einzelne Schollen heben sich
um 5 bis 15 mm. Kerben schneiden Ladenbretter und Balkenköpfe. Eine untere
Leiste ist am inneren Nagel um 6° abgesackt.

**Schutt.** Die Volumenrechnung integriert den Verlust bis zur Rückseite des
Grobputzes. Von 17,99 l bleiben im Modell 2,45 l in 389 Bruchstücken und
Krümeln. Bis 14 % Rest je Stelle sind eine Setzung für ein bewohntes Haus
mit abgeräumtem und ausgewaschenem Material. Die Streuweite folgt der Fallzeit
√(2h/g) mit g = 9,81 m/s². Der Endzustand ersetzt eine Stoßsimulation.
Beim Aufstellen folgt jede Ecke dem Geländedreieck. Dünne Stücke werden am
Geländeknick leicht geschert. Die [Probe](../../tests/hausblatt.test.ts)
prüft die Aufstandskoordinaten nach Meshopt auf 1 mm. Für den Überwuchs dient
der vorhandene Saum. Kalkstaub auf Bank und Fensterbank sowie Moos und
Erde in den Fugen sind Materialanteile ohne eigene Kollisionsform.

**Werkstoffe der Nachbesserung.** [Hausoberfläche](../../src/world/hausoberflaeche.ts)
nutzt je Fläche des Nahnetzes ein Kartenpaar. Die Mittelstufe mischt die Paare
an Schichtgrenzen. Im Bruch liegen Farbe, Normale und Höhe des D298-Steins
auf demselben Ausschnitt rechts in `haus6/rest` (1,4 m je Kachel wie in
`stoffe.py`). Die Fuge folgt dem Netz. Feuchte und tiefe Poren begrenzen
das Moos. Unterputz und Grobschnitt folgen der Bruchaufnahme. An den Schnitten
und im freiliegenden Mauerwerk gewichtet die Porentiefe die gebackene
Kontaktverdeckung. `hausao=0` schaltet beides ab. Farb- und Rauheitswerte
sind Setzungen nach Flos Zielbild. Der Altanstrich lässt helle Fasern und
die Querleiste stärker hervortreten. Der dunklere Rostton gilt für die
gemeinsame Rolle 16 einschließlich der Türbänder. Nägel bleiben Eisen (17).

**Stufen.** Die Körnung bis 2,4 mm nutzt nur die verbliebene Kalkhaut.
Eine Tangentenbasis je Fragment dient Blick, Sonne und Normale. Vier
Tiefenintervalle mit linearer Schnittrechnung und der Selbstschatten laufen
zwischen 6 und 8 m aus. Nach `scans.mjs` liegt die Höhe zwischen 2/255 und
254/255. Die Suche beginnt bei 3/4 und liest die obere Grenze nur bei Bedarf
(zwei bis vier Höhenproben vor der Probe am Schnitt). Zur Sonne bleiben die
Proben bei einem und zwei Dritteln des Resthubs. Beim dritten liegt der Strahl
schon über der höchsten Pore. Die normale Mittel- und Fernstufe überspringen
die Nahrechnung, die erzwungene Mittelstufe mit `hausdetail=0` behält sie.
Die Schattenkarte bleibt für die großen Stufen zuständig.
16 Himmelsstrahlen je Ecke liefern lokale Kontaktverdeckung.
Von 15 bis 25 m ab Fassade überblenden die komplementären Pixelmasken.
Die mittlere GLB enthält eine lineare Abwicklung der vier Außenwände aus dem
Nahnetz vor der Quantisierung. 1792 × 112 Texel speichern in RG die Normale
aus Tiefendifferenzen, in B die interpolierte Himmelssicht und in A die Schicht.
Die 802.816 Byte ohne Mipstufen zählen zum Kartenbudget. Verdeckte Rückseiten,
Schutt und Holzkerben sind nicht Teil der Abwicklung. Fern bleibt bei 100–140 m
ab Hausmitte.

**Bau mit Saat 1720.** Nah 107.524, mittel 7.540, fern 326 Dreiecke mit 4/3/2
GLB-Aufrufen. Die Einbauprobe zählt 143.590 mit Saum und Farnen. Die Wegprobe
ergänzt 2.970 für den Boden und 1.939 für den Weg, zusammen 148.499 von 170.000.
Drei GLB mit 2.373.732 Byte. Einschließlich Scans 10.902.062 Byte, rechnerisch
136.212.248 Byte für die Karten samt Maske.

**Prüfung im Spiel am 28.12.2026.** Auf dem M1 im Browser mit 2304 × 1536
Bildpunkten, Blickwinkel 55°, Zeit 0,4 und Wetter 0. Zehn Sekunden nach dem
Laden plus 2,5 s vor jeder Messung. Je Lauf sechs Sekunden Standbild vor
der Fassade, dann je vier Sekunden Kamerafahrt an Bank und Sockel. Reihenfolge
Runde 6, 7 nach Nachbesserung, 7 nach Nachbesserung, 6. Bildrate aus Bildzahl
und Messdauer, p95 der Abstände der Browserbilder. Keine GPU-Einzelzeiten.

| Blick | Bilder/s vor → nach | ms pro Bild vor → nach | p95 in ms vor → nach |
|---|---:|---:|---:|
| Fassade | 42,9 → 41,7 | 23,32 → 23,97 | 33,9 → 34,7 |
| Bank | 51,1 → 54,4 | 19,56 → 18,38 | 33,5 → 33,3 |
| Sockel | 56,8 → 59,6 | 17,61 → 16,77 | 32,4 → 18,6 |

Beide Fahrten zusammen ergaben 54,0 → 57,0 Bilder/s, drei → einen Abstand
über 50,05 ms, Spitze 84,1 → 66,6 ms. Der letzte Vergleichslauf der alten
Fassung fiel mit weiteren Tests auf dem Rechner zusammen. Die erste Paarung
allein ergab 57,5 → 56,9 Bilder/s in Fahrt und 21,96 → 24,66 ms vor der
Fassade. Weder ein Geschwindigkeitsgewinn noch die Grenze von 1 ms Zusatzzeit
sind damit verlässlich belegt. Die Ansicht vor dem Haus verfehlt 50 Bilder/s.

Eine zusätzliche Kontrolle in umgekehrter Reihenfolge (neu, alt) ergab
in Fahrt 57,0 bzw. 56,5 Bilder/s und vor der Fassade 41,6 bzw. 43,7.
Bei der Bank lag die längste Bildzeit bei 83,3 bzw. 49,5 ms.
Die Last auf dem Gerät schwankte auch bei dieser Kontrolle.

Im getrennten Film aus 192 Einzelbildern bei 24 Bildern/s stimmen Kamera
und Weg überein. Er zeigt die Form beim Vorbeigehen, die Geschwindigkeit
kommt aus der Messung ohne Bildaufnahme. Bei der Rückfahrt von 12 bis 46 m
ab Hausmitte waren die beiden ersten Stufen gemeinsam und anschließend
nur die zweite sichtbar. In der Stichprobe kein Loch an der Fassade.
Die freiliegenden Steine sind noch hell, die Fenster unten dunkel.
Efeu bleibt kantig und der Kiesrand geradlinig. Vergleich und Film liegen
lokal unter `.cache/bilder/D1721/foersterhaus-vorher-nachher.jpg` und
`.cache/bilder/D1721/foersterhaus-putzvergleich.mp4`. Die Vorgabe bleibt aus.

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
0,5 ms Mehrkosten für Runde 5a und 6, 1 ms für Runde 7. Die Kosten lassen sich erst am M1 bestimmen. Die Schalter wirken nur auf das neue Haus.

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

## D1720/D1721 · Bauprobe Reihenende 1018 vom 28.12.2026

```sh
python3 -B tests/siedlung.test.py
blender --background --factory-startup --python-exit-code 1 --python tools/hausbau/siedlung.py -- .cache/bilder/D1721/siedlung11
```

Der Zielordner muss neu sein. Die Leitung erhält `dreiecke.json` für alle drei Netze und
`ganz.png` sowie `nah.png` für das Nahnetz. Ohne Argumente gibt Python nur die Dreieckszahlen aus.
Vergleich wie beim Försterhaus mit 36 mm Sensorbreite, 1280 × 853, gleicher Lichtsetzung und
1,58 m Augenhöhe. 48 mm für Eingang und freien Giebel, 26 mm für Schwelle bis Putzbruch.
Das [Blatt](../../content/hausblaetter/zuschnitte/siedlung-1018.json) setzt die Kameras in lokalen Metern.

| Vorlage und Maßstab | Übertragung und Grenzen |
|---|---|
| `public/world/oental.json`, `welt.gebaeude[1018]`, [Projektion](../../src/world/terrain.ts) mit 111.320 m/Grad und cos(47,733°) für Ost | 12,19755 m entlang 3–0 an 1017, Breite senkrecht dazu 6,21530 m. x ab der geschlossenen Trennwand, y ab Mitte Richtung 0. Die rechtwinklige Näherung verschiebt 1 und 2 längs der Wand um rund 5,5 mm. Eingang an 3–2 ist Setzung, Giebel 1–2 zeigt zu 1019. |
| `public/world/oental-lod2.json`, Eintrag 1018, [firstrichtung](../lod2import.py), `orientierteHuelle` | 3100, tiefste Dachhaut 6,63 m, höchster Punkt 8,87 m, First 57,8° von Ost nach Süd. Lange Seite 152,497°, deren Normale 62,497°. Symmetrische Dachlage als Setzung. Beide Traufen umschließen den Ring parallel zum First, Überstand längs y von 0 bis 0,511 m. Zuschnitt an beiden Giebeln bündig. Eine unbeschnittene gedrehte Hülle würde über 1017 ragen. |
| .cache/vorlagen11/siedlung-1.png, rechtes Haus und Schutt vor dem linken Eingang | Zwei helle Geschosse aus `wand.py`, vorn zwei Fenster neben der Tür und eines darüber. Weitere Achsen, halbe Traufhöhe als Geschossteilung und Bruchkontur rechts oben sind Setzungen. Nah 8 und weitere 18 mm Putzstufe, drei Bodenstücke als Ausschnitt, keine Volumenbilanz. Vorhandener Bruchstein ersetzt sichtbaren roten Backstein. |
| .cache/vorlagen11/foersterhaus-1-1.png, Tür, Kalk, Holz und Dach, [Teilesatz](../../content/hausblaetter/foersterhaus.json) 1:1 | Setzungen für 1018 in m. Wand 0,45, Fenster 1,28 × 1,32, Tür 1,16 × 2,32 mit gestütztem Brettvordach 0,80, Pfannenraster nach 0,32 × 0,40. `teile.py` liefert Tür, Falz- und Firstziegel. Mittel behält Laibungen, fern flache Öffnungen. Nur nah mit Vordach, Bruch und Einzeldeckung. Außenmodell ohne Tragwerksnachweis, Innenausbau, Laube oder Solaranlage. |
| `.cache/vorlagen11/siedlung-1.png`, rechtes Haus, EG rechts und leere Öffnungen links und oben | Nah und mittel mit 68 mm Stock, Anschlag nach Sprossenmaß 29 mm und 12 mm Falz aus dem Försterhaus. Heller verwitterter Rahmen aus demselben Brettscan mit zusätzlichem Faktor 1,62 wie Runde 5a. Zwei 4 mm starke Scheiben je Fenster bei 150 mm Tiefe. `stoffe.py` liefert Glas mit IOR 1,52 und Reflexion der vorhandenen Umgebung. Übertragung auf die beiden äußeren EG-Achsen und die mittlere OG-Achse des freien Giebels als Setzung. Neun Stöcke bleiben leer. Dunkle Fläche am Ende der 450 mm tiefen Laibung ersetzt den Innenraum. Keine Läden oder Gardinen. |
| Dasselbe Bild, links am rechten Haus vom Sockel über die Fensterbank bis zur Traufe, Quertrieb unter dem OG-Fenster und hängende Spitzen | 33 in lokalen Metern übertragene Triebe, dichter am linken Rand und unter der Traufe, neben der EG-Bank verengt. Setzungen nach Bild, kein Übergriff auf 1017. Försterhaus links am Fallrohr und `teile.py` → `efeu` liefern 17 mm Grundradius, 70 mm Blattmaß, Wechselstellung, sieben Ansätze je Abschnitt und gefaltete Lappen. Bestehende Streuung für Größe und Neigung mit fester Saat. Haftwurzeln reichen bis 28 mm in die Wandkoordinate. 1.354 Blätter, nah sechs Dreiecke je Blatt, mittel zwei, fern ohne Bewuchs. Starre Bauprobe ohne Wind. |

Die Nachbesserung hat 23.098 / 7.550 / 244 Dreiecke nah / mittel / fern
bei 60.000 / 12.000 / 1.500 aus `pruefung.py`. Erster Stand 11.896 / 1.828 / 244,
Erste Bauprobe in 7 min 03 s reiner Laufzeit des Hausauftrags, ohne Arbeitskopie,
Sichtprüfung, Nachbesserung, Rendern oder Projektprüfung. Der zweite Lauf für
Fenster und Efeu dauerte weitere 6 min 27 s. Der zweite Typ braucht
noch eigenen Zuschnitt und eigene Fenster- und Bewuchsdaten. Die Zeit belegt
keine automatische Serienfertigung.
Bilder der Bauprobe unter `.cache/hausbau/siedlung11/` und `.cache/hausbau/siedlung11d/`.
Vergleich unter `.cache/bilder/D1721/reihenende-vergleich.jpg` und
`.cache/bilder/D1721/reihenende-fahrt.mp4`. Der Film zeigt beide Blender-Fassungen
mit identischen Kamerafahrten auf Augenhöhe. Er belegt weder Spielleistung noch
Stufenwechsel. Die Bodenfläche dient nur dem Größenvergleich.

Die beiden von Flo freigegebenen Zielbilder dienen nur der Anschauung. Keine Bildübernahme.
[Herkunft und Nutzung](../../assets/HERKUNFT.md) wie im Bestand. Grundriss © OpenStreetMap-Mitwirkende,
ODbL 1.0, bearbeitet. Dachmaße © Bayerische Vermessungsverwaltung – www.geodaten.bayern.de,
CC BY 4.0, bearbeitet. Spielnutzung mit den dort dokumentierten Hinweisen.
Unveränderte CC0-Materialien, Bearbeitung und Spielnutzung erlaubt. Poly Haven liefert Kalk und
Schaden von Amal Kumar, Holz von Rob Tuytel, Dimitrios Savva und Rico Cilliers, Mauer von
Charlotte Baglioni, Dach von Rob Tuytel, Beschlag von Jenelle van Heerden und Sergej Majboroda.
Tritt und Bank aus dem Bibersteinfoto von Edelmauswaldgeist. Vergleichsboden aus Poly Haven
`gravel_floor_02` von Jenelle van Heerden und Dimitrios Savva sowie `leafy_grass`
(Einzelurheber im lokalen Register unbelegt). Kein Export ins Spiel.

### Reihenende 1018 mit Dachschaden und Siedlungsrand

Für die isolierte Ansicht das letzte Argument weglassen und einen eigenen Ausgabeordner wählen.
Der erste Befehl erzeugt ausschließlich lokale Hilfsdaten aus den Spielnetzen.

```sh
node --import tsx tools/hausbau/strauchprobe.mjs
python3 -B tests/siedlung.test.py
blender --background --factory-startup --python-exit-code 1 --python tools/hausbau/siedlung.py -- .cache/hausbau/neu12 --umfeld
```

| Vorlage | Übertragung und Abweichung |
|---|---|
| `.cache/vorlagen11/siedlung-1.png`, Dach rechts und Eingang, `.cache/vorlagen11/foersterhaus-1-1.png` und Maße im [Teilesatz](../../content/hausblaetter/foersterhaus.json) | Zwei versetzte Fehlstellen bis an die Traufe. Durch die Dachhaut auf Latten und Sparren sehen, 16 cm Sparren, 35 mm Schalung, 46 mm Ortgang, Rinne mit 82 mm Radius, 3 ‰ Gefälle und 59 mm Fallrohr. Seitlich gebrochene Restpfannen und Vordachdeckung nur nah. Dachfarbe aus roof_tiles_14 mit der Farbverteilung aus waldboden-farbe für die bemoosten Flächen über mehrere Pfannen, ohne Übernahme von Zielbildpixeln. Die Firsthöhe bleibt verbindlich. Kamin und Solarfelder aus dem Bild sind nicht als Bestand belegt. |
| Tragwerk des Försterhauses, gemessene Gebäudehülle und die offenen Fenster im Siedlungsbild | Durchbrochene Innenkante, drei Brettebenen mit 36 mm Schalung, je Geschoss Tragbalken nach Sparrenquerschnitt und Raster des Holzbausatzes. Die Decken sperren den Durchblick von einem Geschoss ins andere. Ungeteilte Räume als reine Sichtprobe, kein belegter Innenplan und keine statische Prüfung. |
| Siedlungsbild rechts über dem Vordach und links am Treppenhaus, [Schichtaufnahmen](../../assets/HERKUNFT.md) | Zwei verschiedene Ausbrüche im Ausschnitt der Wand mit Stufen bei 8 und 26 mm. Feinrand aus dem Höhenkanal von damaged_plaster. Kalk und Putz bei 1,80 und 1,85 m, Ziegelkern aus red_brick_plaster_patch_02, im Bildmaß auf rund 9 cm je Ziegellage gebracht. Lage am Giebel übertragen. Feuchte an Sockel, Ablauf und Traufe ist eine Lookprobe. |
| Siedlungsbild am rechten Haus beidseits der Tür, [Efeublatt und Vegetationsscans](../../assets/HERKUNFT.md) | Zweiter Aufwuchs hinter dem Fallrohr und Seitenzweige an den bestehenden Trieben mit gefalteten Blättern aus dem Försterhaus und Blattadern aus hof-efeu-farbe. Unterholz aus [Straucharten](../../src/world/straucharten.ts) in neun Größen- und Artvarianten mit den jeweiligen Spielhöhen. Buchen und Birken aus den Spielnetzen, Birkenrinde nur eine Aufhellung der Buchenrinde. Wiesenatlas, vier Farnformen und Waldboden aus dem Bestand. |
| Vordergrund des Siedlungsbilds, [Tritte](../../src/world/hoftrittplatten.ts) und [liegendes Holz](../../src/world/props.ts) | Versetzte, stellenweise fehlende Platten mit den Maßen des Hofs, 35 mm über Grund vor dem Einsinken. Äste und Moderstamm in Originalgröße. Positionen und Saum sind eine Kulisse für die Sichtprobe. Keine vermessenen Standorte. |

Alle verwendeten Scans und Spieltexturen liegen bereits im Projekt. Quellen, Urheber und
Nutzungsrechte im [Herkunftsverzeichnis](../../assets/HERKUNFT.md), insbesondere D1635 für
Putz, Ziegel und Wiese, D229 und D230 für Farne und Äste. Die Zielbilder bleiben außerhalb
der Materialien. Kein Export dieser Fassung ins laufende Spiel.

Haus allein mit 56.213 / 9.425 / 244 Dreiecken. Der Siedlungsrand liegt außerhalb
des Hausbudgets und dient ausschließlich der räumlichen Beurteilung. Die bisherige
Bauprobe steht links. Bilder und Kamerafahrt bei der Leitung unter
`.cache/bilder/D1721/haus12-vergleich.jpg`, `haus12-bau.jpg`, `haus12-dachblick.jpg`
und `haus12-fahrt.mp4`. Für den Dachblick Standort (6,85 / −15,5 / 12,25),
Ziel (3,1 / −3,15 / 6,85) in Metern, 50 mm. Keine Aussage über die Bildzeit.

### Reihenende 1018 · Raumtiefe und Umgebungslicht (D1720/D1721)

Der Ablauf oben bleibt gültig. Für jede Probe einen neuen Zielordner verwenden.
Mit `--umfeld --vorlage` entsteht zusätzlich die Frontansicht für den Zielbildvergleich.
`--dachblick` ohne Umgebung wiederholt die erhöhte Kamera der Vorfassung.
`--umfeld --fahrt` schreibt zwei Fahrten mit je 36 Einzelbildern in 720 × 480
bei sieben Samples. Schnitt bei Bild 036, 15 Bilder pro Sekunde im Vergleich.
Beide Kameras bleiben auf 1,58 m Höhe. Die Folge ist ein Offline-Render.

| Vorlage | Umsetzung und Grenzen |
|---|---|
| Dach rechts in `siedlung-1.png`, offene Schalung in `foersterhaus-nah-1.png` | Scharten aus der lokalen Aufnahme roof_tiles_14. Die Abrissprofile übertragen die Umrisse von totholz_bruchstamm und totholz_moderstamm auf die Enden der 35 mm starken Bohlen. Die Abplatzungen sitzen über den beiden Öffnungen. Keine neue First- oder Traufhöhe. |
| [Grundriss C6 in Immenstadt-Seifen](https://mapio.net/expose/14729693/) und Fenster des Försterhauses | Diele und seitliche Zimmer als Typvergleich. Übertragene Maße für 1018 sind 3,54 m Tiefe, 11,5 cm Trennwände und 94 cm Durchgang. Keine Aufnahme des Hauses. Im Nahmodell schlagen drei offene Restflügel nach innen auf. Leinenvorhänge, Beschläge und die Fenster hinter Glas bleiben von den Durchgängen getrennt. Das Modell dient der Ansicht, die Räume sind kein spielbarer Innenausbau. |
| Schadstelle und Aufwuchs im rechten Siedlungsbild, Kalk- und Ziegelscans | Auskragende Putzlippe, unterbrochener zweiter Anstrich und Verfärbung entlang der Kante. Das Fallrohr verläuft rechts vom Ausbruch. Ein Seitentrieb wächst unter der Bank nach links und zwischen Fenster und Vordach hoch. Lage der Entwässerung nach dem Bild übertragen. |
| [Moorbirke im Wald](https://www.waldkulturerbe.de/aktuelles/aktuelles/moor-birke-als-raedchen-im-oekosystem-wald), Hofkraut, Wurzelscans und Alpenpanorama aus dem [Bestand](../../assets/HERKUNFT.md) | Birkenkontrast angenähert mit chinese_hackberry_bark und knotted_pine_bark, kein Birken-Scan. Zweite Baumreihe, Wurzelstücke und Kraut aus kraut_scan_hof ergänzen den Unterwuchs. Der Himmel nutzt alps_field_1k mit begrenzter Sonnenspitze und einer wärmeren separaten Sonne, für weiche Schatten im Vergleich verbreitert. Keine Messung am Ort. |

59.245 / 9.545 / 244 Dreiecke am Haus ohne Siedlungsrand.
Vergleiche bei der Leitung unter `.cache/bilder/D1721/haus13-vergleich.jpg`,
`haus13-ziel.jpg`, `haus13-dach.jpg` und `haus13-fahrt.mp4`. Kein Spiel-Export.

#### Siedlung 14 · Reihenende 1018 vom 29.12.2026

Ausgang c203af64. Vergleich aus `.cache/vorlagen14/` mit `nah.png` und
`vorlage.png`. Für die Leitung gelten dieselben Aufrufe mit neuem Zielordner,
`--umfeld --vorlage` und separat `--umfeld --fahrt`. Nur Blender.

| Fundstelle | Übertragung und Abweichung |
|---|---|
| `siedlung-1.png` rechts oben und links unten, `foersterhaus-nah-1.png` am Fenster | Als Setzung bleibt jeweils die Hälfte offen. Gegenflügel mit drei Scheiben à 4 mm und 29 mm Sprossen nach dem Försterhaus. Der vorhandene Glas-Shader mit IOR 1,52 spiegelt die Umgebung, Schattenstrahlen gehen näherungsweise gerade durch. Vier Glasdurchtritte und vier diffuse Reflexionen passen in acht Streuschritte. Trennwände mit Farbe und Normale von worn_plaster_wall auf 1,80 m. Nah je Decke 30 Dielen quer zu den Balken nach 18 cm Laubenbrett, auf lichte Breite verteilt. Keine zusätzlichen Lichtquellen. |
| `siedlung-1.png` beidseits der Tür, Blatt aus dem Försterhaus | Triebe im Achsraster der Fassade, links schmalere Verzweigungen und hängende Spitzen, rechts zehn Überhänge mit drei Blattlängen Fall. Blattmaß 7 cm, Triebmaß 17 mm wie bisher. Wuchsbild übertragen, keine Wachstumsrechnung. |
| `siedlung-1.png` weiße Gruppen rechts und vereinzelte Köpfe links, [Bergwiese](../../src/world/bergwiesenbau.ts), [Horste](../../src/world/margeriten.ts), [Hofwiese](../../src/world/dorfwiese.ts) | Dreizehn Horste Schafgarbe (davon fünf im Vordergrund der Frontansicht) mit vier Stängeln von 52–76 cm, 15 Verzweigungen mit je sieben Körbchen ([10 bis über 100 pro Blütenstand](https://www.minnesotaseasons.com/Plants/common_yarrow.html), [4–6 mm und etwa fünf Zungenblüten](https://plantnet.rbgsyd.nsw.gov.au/cgi-bin/NSWfl.pl?lvl=sp&name=Achillea~millefolium&page=nswfl), hier 6 mm), vereinfachtem Grundlaub und Farben aus dem Projekt. Art als Bildvergleich. Scharbockskraut, Löwenzahn und Sauerampfer aus wiese.glb mit 13, 4 und 13 cm. Lücken im hohen Kraut entlang der projizierten Sonne mit 42 cm Horstradius. Gehölze und Äste vom Plattenweg abgerückt. Kronenschatten und Wirkung in beiden Fahrten bleiben zu prüfen. |

[Bestandsnachweise](../../assets/HERKUNFT.md) für D1635 (Poly Haven,
worn_plaster_wall, celandine_01, dandelion_01, shrub_sorrel_01, Einzelurheber dort
nicht ausgewiesen) und haus6 (wood_planks_grey von Rob Tuytel). CC0, im Spiel
nutzbar. Bilder nur zur Anschauung. Haus ohne Saum 57.345 / 9.545 / 244 Dreiecke.

Zur Abnahme mit identischer Kamera dienen `.cache/bilder/D1721/haus14-vergleich.jpg`,
`haus14-ziel.jpg` und `haus14-fahrt.mp4`. Die Blütenstände gehören zur optionalen
Blender-Umgebung. Ihre 78.156 Dreiecke zählen separat und sind nur für die Offline-Ansicht bestimmt. Die Fassadenprobe ersetzt keine
Messung im Spiel.
