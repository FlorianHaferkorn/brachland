---
last-reviewed: 2026-12-31
shelf-life-days: 90
owns: *.py, *.mjs
---
# D1720/D1721 · Musterhaus in Blender und im Spiel

| Aufgabe | Einstieg |
|---|---|
| Häuser, Dächer, Laub oder Rinde fortsetzen | [Übergabe vom 31.12.2026](#übergabe-häuser-dächer-laub-und-rinde-31122026) |
| [Übertragung Siedlung 14](#d1721--bestandsabgleich-mit-siedlung-14) mit der Ortskette, Referenzmasken, Blattinstanzen und Standorte | `vorlage.py`, `vorlagerand.py`, `vorlagerand.mjs` |
| [Archiv Spielbau 1018](#d1721--reihenbau-1018), Scanbruch und instanzierte Spreiten | `reihenspiel.py`, `reihenbruch.py`, `wandefeu.py` |
| Steildach des Reihenendes 1018 nach `siedlung-1.png`, tauscht das Dach in der gespeicherten Szene | `reihendach.py`, Maße in `siedlung-1018.json` unter `steildach` |
| Blender-Vorlage des Försterhauses nach beiden Zielbildern, Haus aus `haus.py`, Stoffe und Pflanzen vom Reihenende (D1760), Übergabe ans Spiel in 15 Baugruppen (D1761), Pflanzenstandorte mit `--orte` (D1765), Trampelpfad und Vordach (D1784), verwittertes Fass (D1816, Ansicht `fass`) | `foerstervorlage.py`, braucht `.cache/hausbau/saum.json` aus `strauchprobe.mjs` |
| Himmelsöffnung über dem Bestand messen, damit Pflanzen im Spiel unter Bäumen und am Haus dunkler stehen (D1730, D1765) | `himmelsraster.py`, aufgerufen von `foerstervorlage.py` |
| Reihenendhaus 1018 aus dem [Hausblatt](../../content/hausblaetter/zuschnitte/siedlung-1018.json), drei Stufen und [Geometrieprobe](../../tests/siedlung.test.py) | `siedlung.py` |
| [Efeudach375](#d1721--efeudach375) an 1018, gemeinsamer Unterwuchs | `laubgruppen336.py`, `ranklaub303.py` |
| [Efeupolster359](#d1721--efeupolster359) an 1018, gemeinsame Blattbelegung | `efeupolster359.py` |
| [Trieblage348](#d1721--trieblage348) an 1018, Lage der Blattpolster | `trieblage348.py` |
| [Laubgruppen336](#d1721--laubgruppen336) an 1018, Nah und Mittel im separaten Satz | `laubgruppen336.py` |
| Mittelstufe an 1018 nach Nahprofil 321, nur mit `--blattdeckung326 PROFIL` | `blattdeckung326.py` |
| Einzelblätter und lokale Hofkarte an 1018, separater Export mit `--blattkarte312` | `blattkarte312.py` |
| Blattgruppen auf dem Rankengerüst von 1018, separater Export mit `--laubinseln307` | `laubinseln307.py` |
| Verzweigte Ranken an 1018, separater Export mit `--ranklaub303` | `ranklaub303.py` |
| Isolierte Exportprobe für die linke Traufe an Haus 1018 mit `--ecklaub34` | `ecklaub34.py` |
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

## Übergabe Häuser, Dächer, Laub und Rinde (31.12.2026)

Für die Fortsetzung auf dem Windows-Rechner. Offen und erledigt stehen in [G-210](../../docs/_INDEX.md), die Messwerte in den genannten
Ledgerzeilen. Alle Bildzeiten gelten für den M1 (8 GB) und sind nicht mit Windows-Werten vergleichbar.

### Stand
| Haus | Im Spiel | Quelle |
|---|---|---|
| Försterhaus 1683 | Vorgabe (D1784), `?foerstervorlage=0` zeigt das Haus davor | `foerstervorlage.py`, Akte [foersterhaus](../ort/foersterhaus.json), Werte in `hausrand-1683.json` |
| Reihenhaus 1018 | nur `?musterhaus=2&reihenende=1`, Laub darin an, `?vorlagelaub=0` schaltet es ab (D1730, D1750) | `siedlung.py`, `reihendach.py`, Akte [reihe](../ort/reihe.json) |
| Alle übrigen Häuser | aus dem Generator `src/world/terrain.ts`, Reihenhausdächer enden an der gemeinsamen Wand (D1751) | Restfehler in [HAEUSER_BAUFEHLER](../../docs/HAEUSER_BAUFEHLER.md) und G-153 |

Weg für ein weiteres Haus: Vorlage in Blender, Kette, Ansicht im Spiel. Ohne `--plan` läuft die Kette sofort.
```sh
blender --background --factory-startup --python tools/hausbau/foerstervorlage.py -- .cache/hausbau/foerster ganz,nah --szene .cache/blender/foerster/foerster-v8.blend
tools/ortkette.sh --akte foersterhaus --plan
node --import tsx tests/hausblatt.test.ts
```
**Fehlt in Git und liegt nur auf dem M1**, in der Arbeitskopie `codex-wald`: die Szene `.cache/blender/foerster/foerster-v8.blend` (21 MB)
und `.cache/hausbau/saum.json` (0,5 MB, Pflanzennetze, neu erzeugbar mit `strauchprobe.mjs`). Beides vor dem ersten Lauf herüberholen. Die Szene des Reihenhauses
liegt in der Arbeitskopie `codex-siedlung16` unter `.cache/blender/reihe15/szene.blend` (23 MB).

### Offen
- **Försterhaus:** Fenster, Nachtboden, nasses Moos und Fässer sind mit D1816 erledigt. Efeu statt wildem
  Wein, weil eine echte Vorlage fehlt. Das Moos auf dem Dach ist zu gleichmäßig, die Halme sind gröber als in Blender. Laden dauert am Haus
  2,5 s und am Spielstart 1,4 s länger.
- **Reihenhaus 1018:** Flos Abnahme fehlt. Vor einer Vorgabe Tageszeiten und Ferne prüfen wie bei D1784, eine Fernstufe hat es nicht.
  Krone dunkler als in Blender (.136 gegen .179). Der p95 lag zuletzt über 20 ms (D1731).
- **Dächer:** 259 Dächer stecken noch ineinander, meist versetzte Häuser und Walmdächer (D1751). Moos und Gras als Körper gibt es nur am
  Torfstadel (`src/world/dachbewuchs.ts`, D1434). Für andere Dächer braucht es dort eine Liste der Ziegel mit Mooswert.
- **Laub:** Flimmern beim Gehen, keine Lösung gewählt (D1768). Wildwuchs an der Siedlung erreicht das Zielbild nicht (`?wildwuchs=1`,
  D1727): Laub zu dunkel, Zweige rötlich, Kronen aus groben Karten.
- **Rinde:** Die Stämme wirken zu glatt. Flo erlaubt Texturen aus den eigenen Naturfotos, angefangen ist nichts. Geeignet sind in der
  Waldserie die Bilder 4 und 5 (Fichte), Farbzeichen am Stamm aussparen. Die Fotos bleiben lokal, ins Repo kommt nur die fertige Textur ohne
  Metadaten, Herkunft „eigenes Foto des Projektinhabers“. Einbau in das vorhandene Baummaterial `src/world/windmaterial.ts` mit Schalter.

### Gemessen
| Was | Ergebnis | Ledger |
|---|---|---|
| Försterhaus gegen Haus davor, Median aus 8 Ladevorgängen | am Haus 21,2 → 21,8 ms, am Spielstart 14,9 → 15,2 ms, Streuung etwa 1 ms | D1784 |
| Sparsame Rinde ab 14 m, Vorgabe | Bergwald 27,3 → 24,7 ms, Talwald nicht gesichert | D1732 |
| Ausreißer am Reihenhaus | größter Hebel ist der Schattendurchgang, 2,2 Mio. Dreiecke je Bild; ohne ihn fällt der p95 von 22,3 auf 18,7 ms | D1733 |
| Laubflimmern an Krone / Gebüsch, kleiner ist ruhiger | heute 11,5 / 9,4; `?kanten=smaa` 10,6 / 8,5 (+2,1 ms); `taa` 8,1 / 6,9 (+3,0 ms), `msaa4` +6,1 ms | D1768 |

Bildzeit immer im Wechsel und je Fassung mindestens achtmal laden, sonst misst man die Tagesform:
```sh
npx vite build --outDir .cache/bau && npx vite preview --outDir .cache/bau --port 4173 &
MESS_FORMAT=1024x1024 MESS_DPR=1.5 MESS_UNGEDECKELT=1 node tools/mess/bildrate.mjs '&region=oental&absetzen=408.6,-805.0,47&zeit=0.46&wetter=0' 'neu=' 'davor=&foerstervorlage=0' 'davor2=&foerstervorlage=0' 'neu2='
```
Das Werkzeug startet Chromium mit `--use-angle=metal`. Unter Windows ist das nicht geprüft und braucht vermutlich `d3d11`.

### Hat nicht funktioniert
- **Glas mit `transmission` im GLB** zeichnet die ganze Szene ein zweites Mal, rund 20 ms. Scheiben über `src/world/hausglas.ts`.
- **Laubflimmern:** deckungserhaltende Mips und `alphaToCoverage` ändern ohne MSAA nichts. Weicher Kartenrand kostet 4 ms für kaum
  Wirkung, unschärfere Karten flimmern stärker. TAA verwischt Bewohner und Tiere (D739).
- **Bildzeit im Laub:** Tiefendurchgang für Kronen, enger zugeschnittene Blattkarten und Sichtlisten je Baum brachten nichts Messbares (D1731).
- **`laub-bueschel.webp`** hat Magenta in leeren Texeln. Nur mit `setzeAlphaMips` laden, sonst werden Kronen dunkel und rötlich.
- **Moosregel und Birkenfarbe zusammen** ergaben grüne Stämme, weil der Aufhellfaktor auch das Moos traf (D1730).
- **GLB-Importe in Blender** drehen mit Quaternion. `rotation_euler` wirkt erst nach `rotation_mode='XYZ'`.
- **Licht an verdeckten Ecken gemessen** machte die Laube schwarz. `export.messpunkte` in der Akte misst je Fläche (D1761).
- **Nur vormittags geprüft:** Das Haus war abends taghell und nachts schwarz, aus 60 bis 180 m stand ein dunkles Rechteck in der Wiese.
  Vor jeder Vorgabe früh, Regen, Abend, Nacht und aus 60, 100, 180 und 500 m ansehen (D1784).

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

### Reihenende 1018 · Efeu an der Eingangswand (D1721, 29.12.2026)

Nur `?musterhaus=2&reihenende=1` im Œntal. Runde 16 ersetzt für 1018 die ältere
Blattstreuung und die einzeln angesetzten Büschel der Bauprobe. Der Werkstoff im Spiel
bleibt die Rolle Moos, am Trieb Rinde. Kein neues Bild oder Fremdnetz im Spiel.

| Fundstelle | Maßstab, Übertragung und Abweichung |
|---|---|
| `.cache/vorlagen16/siedlung-1.png` rechts, `foersterhaus-nah-1.png` links, Istbild `reihenende15.jpg` rechts | Breiter Fuß, enger Wuchs am Fenster, seitliche Verzweigung und hängende Enden. Nur Anschauung. Die Achsen und Verzweigungen in m kommen aus [dem geprüften Zuschnitt](../../content/hausblaetter/zuschnitte/siedlung-1018.json), `triebeM`, `rohrM`, `ueberhangM`. An Ecke 3 beginnt die Grenze zu 1017. |
| [Fotobefunde §2](../../docs/referenz/REFERENZ_FOTOS.md), [Urheber und Fundorte](../../docs/referenz/fotos-quellen.json) | Trostburg (Wolfgang Moroder, CC BY-SA 3.0), Stamm 10–20 cm. Untergrenze am Boden, bis zum ersten Knoten auf den bestehenden Radius 17 mm verjüngt. Pöggstall (Uoaei1) und Lebenberg (Norbert Nagel), beide CC BY-SA 4.0, geschätzte Schichttiefen 10–25 und 20–30 cm. Nur lokale Beschreibungen ausgewertet, keine Fotoübernahme. Keine belegte freiliegende Einzelwurzel. Beide Wurzelhälse enden am Planum. Haftwurzeln reichen durch Welle und beide Putzlagen bis 46 mm hinter die Bezugsebene. |
| [Blattmaß](../../content/massstab.json) `efeublatt`, VicFlora und NYBG, [Hofkarte D320](../../assets/HERKUNFT.md), [Teilesatz](teile.py) `efeu` | 4–12 cm Länge, 4–7 cm Breite laut VicFlora. Vorhandenes 70-mm-Blatt mit Faltung, 60,2 mm zwischen den Außenlappen. Sieben wechselständige Ansätze je Abschnitt auf die Abschnittsmitten der sieben Teile verteilt. Gegenläufige Dreieckswindung der Blatthälften korrigiert. Die Hofkarte ist projektinterne ImageGen-Arbeit. Ein CC0-Efeuscan mit realen Maßen fehlt. |
| [Bau](siedlung.py) und Überhänge am Rohr | Nah wachsen aus freien Knoten drei Glieder mit je drei Blättern, gekürzt an Hindernissen. Modellannahme für die Biegung ist ein parabolischer Abfall um bis zu drei Blattlängen. Die letzte Kante liefert Richtung und begrenzt die Ausladung. Äußerste Blattkante 0,2634 m vor der Wandebene. Starre Geometrie, keine Wind- oder Lastrechnung. Mittel behält beide Klettertriebe ohne freie Enden, fern entfällt die Pflanze. |

Zwei neue Zielordner verwenden. Ohne `--ziel` schreibt das Werkzeug in den Spielbestand.
Die Leitung übernimmt alle vier zusammengehörenden Dateien erst zur Spielprobe.

```sh
python3 -B tools/hausbau/reihenspiel.py --ziel .cache/reihe16-1
python3 -B tools/hausbau/reihenspiel.py --ziel .cache/reihe16-2
diff -rq .cache/reihe16-1 .cache/reihe16-2
python3 -B tests/siedlung.test.py
REIHENPROBE=.cache/reihe16-1 node --import tsx --test --test-name-pattern='Reihenende 1018' tests/hausblatt.test.ts
```

[Netzprüfung](../../tests/siedlung.test.py) verfolgt die Stabachsen bis zum Wurzelhals,
prüft Wanddurchstöße, Blattansätze und Freiräume. [Spielprobe](../../tests/hausblatt.test.ts)
dekodiert Meshopt mit Knotenmatrizen und prüft je acht Fußpunkte am Gelände auf 1 mm.
Gepackt 56.183 / 11.549 / 292 Dreiecke, 4 / 3 / 2 Aufrufe, zusammen 2.151.504 Byte.
Die Spieladresse aus `.cache/vorlagen16/abnahme.md` lautet
`?region=oental&held=1&absetzen=1333,-231,0&musterhaus=2&reihenende=1`.
Bei gleicher Kamera und Ladezeit vergleichen. Mit WASD seitlich am Sockel entlanggehen,
mit Q/E schräg auf beide Stämme drehen und mit T/G vom Boden zur Traufe neigen.
Tür durchlaufen und beide Stufenwechsel in Bewegung prüfen. Bild und Laufzeit offen.

#### Runde 16 · offene Gabel an 1018 (D1721)

[Konturen](../../content/hausblaetter/zuschnitte/bewuchs-1018.json) ersetzen ausschließlich die Efeudaten
beim separaten Export mit [reihenspiel.py](reihenspiel.py). Der erste Satz bleibt ohne Schalter reproduzierbar.
Bezug sind die eigenen Bilder in `.cache/vorlagen16/`, Pixel ungefähr ab links oben, nur Anschauung.
Die rechte Hälfte von `bewuchs16.jpg` zeigt den bisherigen Rücklauf vom Fallrohr unter der Bank
und mehrere Bögen über dem Fenster. Im Zielbild sitzt das Rohr links vom Fenster, am Modell rechts.
Der zweite Stamm folgt deshalb dem Wandstreifen neben der Tür. Das Rohr bleibt am Bauplatz.

| Fundstelle | Übertragung in lokale Meter ab Ecke 3 und Grenzen |
|---|---|
| `siedlung-1.png` (1536 × 1024), linke Säule am rechten Haus um (1140,635), (1155,480), (1145,350) | Fuß x 0,29 aus 1018, Einschnürung links der EG-Bank und breiter Kopf bis z 6,48. Der kurze Aufstieg rechts am leeren Stock (1230,620) endet vor dem Sturz. Unter dem Laub ist die genaue Verzweigung verdeckt. |
| Ebenda, Ansatz (1170,485) nach (1255,475) und über (1200,435) nach (1270,365) | Kurzer Ausläufer bis (2,46 / 4,11) unter der OG-Bank auf 4,195 m. Getrennter schräger Ast aus (0,68 / 3,91) zur Traufe, kleine Gabeln an den sichtbaren Blattgruppen. Keine fortlaufende Kante um den Stock. |
| Ebenda, Fußbereich (1380,665), Hals (1380,560), Gabel (1380,530), Enden (1365,493) und (1480,492) | Fuß x 4,13 zwischen Vordach und Bank (3,97–4,342 m). Seitlich gestaucht bis zum Sturz auf 2,20 m. Oberhalb freie Teilung nach (3,79 / 3,29) und (5,28 / 3,35). Nur zwei angesetzte Überhänge nach dem vorhandenen Werkstück. Kein Anschluss quer unter dem rechten Fenster zum Rohr. |
| `foersterhaus-nah-1.png`, linker Bildrand x 0–270, unten offene verholzte Achsen, oben kurze belaubte Abzweige | Verjüngung, Haftung, 10-cm-Fuß, 17-mm-Triebradius, gefaltetes 70-mm-Blatt und Schwerkraftbogen aus Runde 16 wie oben. Keine Übernahme der roten Färbung oder einer anderen Blattform. Beim Spielzuschnitt wird Efeu wie bisher der Rolle Moos zugewiesen. Keine neuen Karten oder Fremddaten. |

Die Linien übertragen sichtbare Gruppen und Außenkanten auf die vorhandenen Öffnungen.
Die beiden verdeckten Fußpunkte sind Modellanschlüsse am Planum. Exakte Wurzelwege,
Einzeltriebverläufe im dichten Laub und Kräfte am Putz sind aus den Bildern nicht ableitbar.
Die statischen Fächer aus Runde 16 bleiben erhalten. Keine Wind- oder Wachstumsrechnung.

```sh
python3 -B tools/hausbau/reihenspiel.py --bewuchs16 --ziel .cache/reihe16-gabel
REIHENPROBE=.cache/reihe16-gabel node --import tsx --test-name-pattern='Reihenende 1018' tests/hausblatt.test.ts
```

Vor Meshopt mit `spiel.zuschnitt` und `Puffer` gezählt, nah / mittel / fern
47.517 / 9.583 / 292 Dreiecke und 3 / 3 / 2 Primitive. Export und Ladeprobe begrenzen
die Variante auf den ersten Satz (56.183 / 11.549 / 292 und 4 / 3 / 2).
Der Zielordner muss neu sein. Die Spieladresse oben lädt ausschließlich den jeweils
eingebundenen Satz. Der separate Export schaltet ihn im Spiel nicht um.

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

#### D1721 · Kernlaub an 1018 nach Gabel 22

[Eigener Zuschnitt](../../content/hausblaetter/zuschnitte/kernlaub-1018.json) nur für
`--kernlaub` anstelle von `--bewuchs16`. Beide verlangen einen neuen Zielordner.
Die Bilder unter `.cache/vorlagen16/` dienen nur der Anschauung. Koordinaten im Bild
ungefähr in Pixeln ab links oben, Übertragung in m ab Ecke 3 am vorhandenen Fensterraster.

| Fundstelle | Merkmal und Maßstab | Umsetzung und Abweichung |
|---|---|---|
| `bewuchs22.jpg` rechts um (1120,520) und (1110,323), `gabel22-kontakt.jpg` rechte Spalte, Zeilen 7–10 | Zwei Bögen unter der Bank, gestaffelte Bögen über dem linken EG-Fenster, gleichmäßig besetzte Linien bis in die Nähe | Unter der Bank nur ein durchgehender Zweig von x 0,29 bis 1,98 mit kurzen Enden nach unten. Über dem Sturz ein seitlicher Auslauf bis x 1,23. Die untere Verzweigung ist im Ziel teilweise verdeckt. |
| `siedlung-1.png` rechtes Haus, x 1110–1180 bei y 360–550, kurze Zunge bei (1215,525), Ausläufer um (1250,475) und (1265,370) | Kern etwa eine Fensterbreite, Lücken zwischen der waagrechten und der schrägen Spitze | Dichte Gruppen links bis zur Traufe, offene Stücke auf den beiden langen Zweigen, einzelne Endblätter. Eingeschnürt neben dem 1,28 m breiten leeren Stock. |
| Ebenda x 1350–1480 bei y 490–655 | Kurzer dichter Fuß, zwischen Tür und Fenster schmaler Hals, oben freier Putz zwischen den Zweigen | Bestehende Gabel rechts beibehalten, seitliche Fächer im 0,372 m breiten Engpass begrenzt. Das Fallrohr bleibt rechts. |
| `foersterhaus-nah-1.png` links x 0–165, y 425–705 und x 100–325, y 145–340 | Nacktes gekreuztes Holz unten, einzelne hängende Gruppen entlang dünnerer Enden | Beide Füße ab Planum mit zwei kahlen Abschnitten, 10 cm Fuß und 17 mm Triebradius wie oben. Nah sechseckiger Haupttrieb. Kreuzungen um ein bis drei vorhandene Triebradien vorgezogen. Tiefe als Modellübertragung aus dem Überhang, keine Bildmessung. Grün und Blattform aus dem Hausbau. |

`gruppen` ordnet jeder Kante einen Besatz zu. Auf den sieben bisherigen Plätzen
stehen bei `-` keine Blätter, bei `s` ein Einzelblatt, bei `r` ein Dreierfächer,
bei `b` drei und bei `k` vier gegeneinander gedrehte Fächer. Die Stückzahlen sind
eine Abstufung mit dem Blattwerkstück der Runde 16. Verdeckte Einzelblätter sind
nicht auszählbar. `kreuzungenM` enthält x, Höhe und Abstand vor der Bezugsebene.
`faecherM` enthält x, Höhe und seitliche Auslenkung der freien Enden nach der
Kontur. Die Biegung und die Hindernisprüfung folgen der bisherigen Nahstufe.
Haftstäbe führen bis hinter die Putzlagen. Statisches Modell ohne Lastnachweis.
Gleiche projektinterne Werkstücke und Rollen Rinde und Moos wie oben, keine
zusätzlichen Karten, übernommenen Bilddaten oder Fremdassets.

Für die Leitung jeweils unter der M1-Sperre ausführen.

```sh
python3 -B tests/siedlung.test.py Bewuchs1018 Kernlaub1018
python3 -B tools/hausbau/reihenspiel.py --kernlaub --ziel .cache/reihe16-kernlaub
REIHENPROBE=.cache/reihe16-kernlaub node --import tsx --test-name-pattern='Werkstattzuschnitte|Reihenende 1018' tests/hausblatt.test.ts
```

Die Gabelwerte oben gelten als Obergrenzen. Der Cache-Satz bleibt getrennt.
Adresse und Bewegung wie in Runde 16 nach Einbindung durch die Leitung.

#### D1721 · Siedlung 25, linke Traufe an 1018

[Trauflaub](../../content/hausblaetter/zuschnitte/trauflaub-1018.json) nur über
`--trauflaub --ziel .cache/reihe16-trauflaub25` in ein neues Verzeichnis.
Standard, Kernlaub, rechter Bewuchs und Zugang bleiben erhalten. Alle Bildangaben
beziehen sich auf `.cache/vorlagen16/`. Eigene Zielbilder und Vergleichsbilder
des Projekts nur zur Ansicht, keine Pixel oder Karten daraus im Spiel.

| Fundstelle ab links oben in px | Übertragung ab Ecke 3 in m | Umsetzung und Abweichung |
|---|---|---|
| `bewuchs24.jpg` rechts x 1030–1190, y 350–565 und `kern24-kontakt.jpg` rechts Zeilen 1–8 | Putz zwischen senkrechten Trieben, offener Fuß unter der Bank | Bestehendes Gerüst und Kreuzungen tragen zusätzliche verzweigte Laubfläche. Rechts neben der Tür bleibt die Gabel aus Kernlaub. |
| `siedlung-1.png` rechtes Haus, EG-Stock etwa (1165,554) bis (1231,630), OG-Bank y 471, Traufe y 350 | EG-Stock x 0,51–1,79 und z 0,93–2,20, OG-Bank z 4,195, Traufe z 6,63. Je Geschoss zwischen diesen Landmarken eingepasst. | Kontur von Hand am Fensterraster abgelesen. Bildperspektive und verdeckte Triebachsen erlauben keine metrische Rekonstruktion. |
| Ebenda y 360–390 x 1110–1190, y 425 x 1110–1185, y 485 x 1123–1200, y 540 x 1110–1175 | Außenzweige bei z 6,4 bis x 1,58, bei 5,1 bis 1,09, bei 3,8 bis 1,45, bei 2,4 bis 0,85. Am EG-Stock bis x 0,40. | `zweigeM` zeichnet die einzelnen Lappen mit Ansatz x/z und Endpunkt x/z/Wandabstand nach. Links auf Haus 1018 begrenzt, neben dem Fenster enger als im Bild. |
| Ebenda freie Putzfelder um (1240,443) und (1210,504), Spitzen (1265,370), (1250,475), (1215,525) | Freie Innenbereiche x 1,89–2,25 bei z 4,34–5,04 und x 1,35–1,78 bei z 2,72–3,55 | Diagonale und Querzweige des Kernlaubs laufen in einzelnen Blättern aus. Öffnungen und Vordach haben Vorrang. |
| Ebenda x 1110–1250 bei y 635–685 und `foersterhaus-nah-1.png` links x 0–285 bei y 560–860 | Dichtes niedriges Laub vor gekreuztem Holz. Seitentriebe ab dem ersten Knoten in 0,28 m Höhe und entlang der unteren Gabel bis vor die Bank | Echte Rindenstäbe am schon bodenbündigen Stamm mit hängenden Blättern bis nahe ans Planum. Verdeckte Unterpflanzen keiner eigenen Art zugeordnet. |
| `siedlung-1.png` um (1140,395), größere Außenblätter etwa 6 px bei rund 52 px/m am EG-Stock. VicFlora und NYBG in [efeublatt](../../content/massstab.json), Fotos §2 und Werkstücke wie bei Runde 16 | Außenblatt 0,115 m Längenparameter und 0,07 m Breite, innere Blätter weiter 0,07 m lang. Endtiefen 0,10–0,23 m innerhalb der beschriebenen Schicht. | Gefaltetes Projektblatt mit angepasstem Seitenverhältnis. Vier Dreierfächer pro Außenast nah, mittel Endfächer und Mittelblatt, fern entfällt der Bewuchs. Tiefen, verdeckte Verzweigung und Fächerzahl sind Modellübertragungen. Statisch ohne Wind- oder Biegelastberechnung. |

Prüfung durch die Leitung unter der M1-Sperre mit
`python3 -B tests/siedlung.test.py Trauflaub1018 Kernlaub1018`.
Gleiche Gabelgrenzen vor und nach dem Packen. Für die gepackte Probe wie oben
`REIHENPROBE` auf das neue Verzeichnis setzen. Ansicht wie Runde 16.

#### D1721 · Siedlung 26, Sturz und Quertrieb an 1018

Im [Trauflaub](../../content/hausblaetter/zuschnitte/trauflaub-1018.json) ändern sich zwei Enden von `zweigeM`.
Eigene Anschauungsbilder in `.cache/vorlagen16/`, keine Bilddaten im Spiel.
Das Vergleichsbild `bewuchs24.jpg` rechts zeigt die beiden aufrechten Triebe links
vom EG-Fenster und die Verzweigung unterhalb des OG-Fensters. Maßstab wie Runde 25.

| Zielbild `siedlung-1.png` rechts, Pixel ab links oben | Übertragung in m ab Ecke 3 | Umsetzung und Abweichung |
|---|---|---|
| x 1120–1165, y 550–565, durchgehendes Laub links am EG-Sturz | Vom Knoten (0,31 / 2,21) zurück zum linken Trieb auf Höhe des Nachbarfächers | Spitze (0,19 / 2,06) bei 0,10 Tiefe. Der Zweig hängt zwischen den Stämmen, die Spitze (0,38 / 2,06) am Fenster bleibt. |
| x 1140–1200, y 470–490, seitlicher Auslauf unter der OG-Bank | Vom Knoten (0,68 / 3,91) leicht ansteigend zur Höhe der Gabel (1,45 / 3,97) | Spitze (1,01 / 3,97) bei 0,22 Tiefe. Beide verdeckten Achsen sind Modellübertragungen aus der Kontur und dem vorhandenen Gerüst. |

`.cache/belege/trauf25-fehler.log` endet bei Band 21. Nach der Ansatzformel in
`siedlung.efeu` entfielen mittel die Viertelpunkte bei 2,15 und 3,945 m.
Die bisherigen Zweigmitten lagen bei 2,09 und 3,895 m, jetzt bei 2,135 und
3,94 m. Nah und mittel belegen rechnerisch alle 64 Bänder. Die 100 Stäbe,
ihre Anschlüsse und der Besatz bleiben gleich. Prüfung wie Runde 25,
Exportziel der Leitung `--trauflaub --ziel .cache/reihe16-trauflaub26`.

#### D1721 · Siedlung 27, Blattpolster an 1018

Nur [Trauflaub](../../content/hausblaetter/zuschnitte/trauflaub-1018.json).
In `.cache/vorlagen16/bewuchs26.jpg` rechts bei x 1030–1200, y 490–560
laufen gleichgerichtete Blattreihen schräg unter der Bank. Im Kontaktbogen
`trauf26-kontakt.jpg` rechts, Zeilen 5–9, sind auch die abwechselnden
Seitenäste über dem Sturz zu sehen. Projektbilder ausschließlich zur Ansicht.

| Fundstelle in `siedlung-1.png` rechts, px ab links oben | Übertragung am Fensterraster der Runde 25 | Umsetzung und Grenze |
|---|---|---|
| x 1110–1190, y 350–405, breite Krone mit heller linker Kante, rechts einzelne Spitzen | Oberer Saum bei 6,13–6,42 m, äußerste linke Ansätze bei x 0,11 m | Zweige beider Achsen treffen über dem Zwischenraum zusammen. Einzelne Randfächer stehen 0,21–0,23 m vor der Wand. Die Wandprüfung verlangt x > 0. Der verdeckte Verlauf um die Ecke bleibt offen. |
| x 1120–1190, y 425–550, schmaler Hals, Verdichtung am Quertrieb und am Sturz | Zwischen 2,4 und 5,1 m kurze Seitenzweige nahe den vorhandenen Knoten | Innenzweige bündeln sich an der Gabel. Die äußeren Spitzen an den Putzfeldern und beide Anschlüsse aus 26 bleiben. |
| x 1110–1250, y 630–685, breiter Fuß links, schmalere Verbindung zum Aufwuchs rechts | Unter der 0,88 m hohen Bank laufen Zweige von x 1,04 und 1,35 m auf x 1,13 und 1,22 m zu. Rechts sammeln sich Enden am aufsteigenden Trieb. | Seitliche Überlappung statt paralleler Diagonalen. Bodenanschluss und tiefste Spitzen bleiben. Unterwuchs im Bild lässt sich nicht artgenau trennen. |

[VicFlora und NYBG](../../content/massstab.json) belegen die Blattmaße von
Hedera helix wie in Runde 25. Die 115 × 70 mm des Außenblatts liegen im
VicFlora-Bereich. Die Dichte folgt dem Zielbild. Verdeckte Endlagen, Tiefe
und Neigung sind Modellübertragungen. In [efeu](siedlung.py) dreht der seitliche
Anteil der räumlichen Zweiglänge den hängenden Fächer zur Spitze hin bis
höchstens zur Waagerechten. Der freie Rand erhält Licht über die vorhandene
Faltung und Verschattung. Keine gemalte Aufhellung oder Lastrechnung.

100 Zweige mit denselben Höhen, je zwölf Blätter nah und vier mittel.
Die bisherigen Ansätze im Prüfkern x < 1,2 m bleiben in ihren Höhenbändern.
Prüfung wie Runde 25 unter M1-Sperre, neues Exportziel
`--trauflaub --ziel .cache/reihe16-trauflaub27`. Lichtsaum, Zusammenhang
und Übergänge bei der Fahrt wie Runde 16 prüfen.

#### D1721 · Siedlung 28, Eckbewuchs an 1018

Nur [Trauflaub](../../content/hausblaetter/zuschnitte/trauflaub-1018.json).
Projektbilder in `.cache/vorlagen16/` nur zur Anschauung. In `bewuchs27.jpg`
rechts bei x 1030–1150, y 60–353 und x 1040–1190, y 490–560 wiederholen sich
schräge Reihen. In `trauf27-kontakt.jpg` rechts, Zeilen 1–8, reicht die Folge
bis zur oberen Ecke. Das Zielbild zeigt dort eine zusammenhängende Masse mit
kurzen Ausläufern. Die verdeckten Verzweigungen sind eine Modellannahme.

Am rechten Haus in `siedlung-1.png` Pixel von links oben. Wie in Runde 25
zwischen den Höhenankern (Bildzeile / z in m) 630 / 0,93, 554 / 2,20,
471 / 4,195 und 350 / 6,63 linear übertragen. Horizontal am EG-Stock
0,51 + (Bildspalte − 1165) × 1,28 / 66, oben von der verlängerten
Wandgrenze bei etwa 1139 zur linken OG-Bank bei 1258 auf 0–2,392 m.
Abgelesene Umrisse sind Näherungen. Die Koordinaten unten bezeichnen
tragende Achsen innerhalb der Blattränder, keine Vermessung der Pflanze.

| Zielbild in px | Merkmal und Wandmaß ab Ecke 3 in m | Umsetzung und Abweichung |
|---|---|---|
| x 1110–1170, y 555–630, x 1165–1250 unter der Bank | Enger Streifen links am Stock, unter der Bank breit und rechts wieder aufgebogen | Außenholz von (0,24 / 1,13) über (0,38 / 1,36) und (0,37 / 1,53) nach (0,30 / 1,84). Unter der Bank abgesetzte Züge bis zum Aufstieg (2,01 / 1,17). Der verdeckte Boden bleibt an den bisherigen Wurzeln. |
| x 1170–1218, y 510–554 | Kurze Zunge über dem Sturz, darüber heller Einschnitt, dann erneute Ausbuchtung | Unteres Ende bei (0,96 / 2,45), oberes bei (1,03 / 3,04). Dazwischen bleibt bei x 0,92–1,18 und z 2,71–2,84 Putz frei. Der alte dünne Endtrieb reicht weiter. |
| x 1190–1258, y 470–490 | Zusammenhängende Unterkante bis zum dünnen Ende an der OG-Bank | Ein Zug über (1,12 / 3,83), (1,45 / 3,81), (1,73 / 3,87) bis (1,97 / 3,93), danach nur der vorhandene dünne Trieb. |
| x 1110–1195, y 350–450, heller Keil um (1214,398) | Einziehung am Hals, dichter oberer Lappen, Putz zwischen Lappen und Diagonale | Gabel bei (0,76 / 4,68), gewundener Rand bis (1,40 / 6,12), Traufspitze über (1,54 / 6,37) nach (1,73 / 6,14). Aussparung x 1,41–1,62 bei z 5,55–5,85. Links von Ecke 3 entfällt der sichtbare Übergriff, auch am Nachbarhaus. |

[Außenholz](siedlung.py) setzt in der Tiefe der jeweiligen Spitze an.
Die Einzelblätter sitzen verteilt am Holz. Ansatzabstände und Drehlagen
übertragen den Besatz aus 27 auf die unterschiedlich langen Abschnitte.
Die Folge ist eine Aufteilung der bisherigen vier Dreiergruppen, im Bild
sind einzelne Stielstellungen nicht auflösbar. Mittel behält jedes dritte
Blatt einschließlich Mitte und Spitze. Gefaltete Außenblätter 115 × 70 mm,
Innenlaub 70 mm wie Runde 25 ([VicFlora und NYBG](../../content/massstab.json)).
Statisch hängend, ohne Lastrechnung. Keine neuen Karten oder Fremdassets.

100 Außenstäbe, 1.200 / 400 / 0 Außenblätter. Maximal 47.517 / 9.583 / 292
Dreiecke und 3 / 3 / 2 Aufrufe, zusammen höchstens 3.000.000 Byte für die GLB.
Zusätzliche Schichten würden weitere Dreiecke kosten. Ob die Dichte innerhalb
dieser Grenzen reicht, ist ohne Export und Vergleich offen. Keine Vergrößerung
der Blätter. Prüfung der Leitung unter M1-Sperre wie Runde 25, neues Ziel
`--trauflaub --ziel .cache/reihe16-trauflaub28`. Fahrt und Ansichten wie Runde 16.

#### D1721 · Siedlung 29, Traufgruppen an 1018

Nur [Trauflaub](../../content/hausblaetter/zuschnitte/trauflaub-1018.json)
mit `--trauflaub --ziel .cache/reihe16-trauflaub29`. Vergleich in
`.cache/vorlagen16/trauf28-kontakt.jpg`, rechte Spalte, besonders Bilder 4–7.
Die seitlichen Äste tragen dort bis zur Traufe immer wieder ähnlich breite Streifen.

`.cache/vorlagen16/vorlage.png`, Pixel ab links oben, nur Anschauung.
Näherung über die Wand von x 423 bis 854 auf 6,2153 m ab Ecke 3 und
y 690 bis 240 auf z 0 bis 6,63 m aus dem Hauszuschnitt. Die Fensterlagen
weichen ab. Keine realen Pflanzenmaße aus dem Bild.

| Fundstelle | Übertragung | Umsetzung und Grenze |
|---|---|---|
| Zusammenhängendes Laub x 425–590 bei y 245–275, links bis etwa y 310 | Breite rund 2,4 m, am linken Rand bis z 5,6 m | Besatz entlang der bestehenden Triebe bis x 2,43 m und z 6,48 m. Der dünne Auslauf weiter rechts bleibt wie in 28. |
| Heller Putz über dem EG-Sturz um (510,475) und links vom OG bei (555,350), Querzug um y 415 | Einzüge um z 3,2 und 5,0 m beiderseits des Querzugs bei z 4,05 m | Seitliche Äste auslichten, tragendes Holz und Spitzen erhalten. Die kurzen Enden bleiben deshalb auch vor hellen Stellen besetzt. |

`wechselM` ordnet Endpunkte x/z in m am Außenholz den Endpunkten am
Gerüst zu. Setzung aus dem vorhandenen Besatz für den Wechsel zwischen
dichtem und lichtem Bereich. Von zwölf Blättern bleiben die letzten drei,
neun sitzen auf dem zugeordneten Abschnitt. Mittel behält jedes dritte
Blatt am selben Ansatz. 16 Abschnitte × 9 bzw. 3 ergeben 144 bzw. 48
versetzte Blätter. Maße, Faltung, Haftung, statischer Wuchs und Kostenrahmen
wie 28. [Probe](../../tests/siedlung.test.py) vergleicht mit leerer Zuordnung.
Export, tatsächliche Deckung und Stufenwechsel in der Fahrt prüft die Leitung.

**Korrektur vom 29.12.2026.** In der Vorlage links über dem EG-Fenster
(x 425–490, y 480–495) läuft die Ranke durch. Die Kontaktserie 28 zeigt
rechts in Bildern 4–7 den schmalen Quertrieb. Als Setzung wird dessen
Abschnitt (1,45/3,81) → (1,73/3,87) m außerhalb des Kerns bis auf die
Spitzengruppe ausgelichtet. Ziel bleibt (0,44/6,48) m. Damit behält
(0,66/2,84) → (0,83/3,01) m alle Ansätze aus 28. Bei 6/12 und 9/12
liegen sie auf 2,925 und 2,9675 m. Beide wechselten zuvor zur Traufe.
Die Spitze allein liegt schon im nächsten Band.

Für alle 10-cm-Bänder zählt der Bestand aus 28. Nur die Quelläste im
Kern können dort Ansätze verlieren. In deren Höhenbereichen bleiben
folgende Ansätze der Mittelstufe auch nah erhalten (z in m, je Band
ein Beispiel aus den Viertelpunkten einschließlich Spitzen).

| Bereich in m | Verbleibende Höhen in m |
|---|---|
| 2,4 bis unter 3,3 | 2,4675 · 2,525 · 2,64 · 2,72 · 2,84 · 2,925 · 3,01 · 3,13 · 3,22 |
| 3,3 bis unter 4,0 | 3,30 · 3,49 · 3,51 · 3,65 · 3,735 · 3,83 · 3,97 |
| 4,0 bis unter 5,2 | 4,02 · 4,14 · 4,27 · 4,39 · 4,40 · 4,50 · 4,68 · 4,73 · 4,88 · 4,96 · 5,105 · 5,19 |

Außerhalb dieser Bereiche entfällt kein Kernansatz. Herleitung aus
`zweigeM` und `aussenblaetter`, keine Messung am Netz.

#### D1721 · Siedlung 32, Traufe und Quertrieb

Nur [Trauflaub 1018](../../content/hausblaetter/zuschnitte/trauflaub-1018.json).
In `.cache/ef31-nach/sicht.png` liegen zwischen den Blattreihen Putzstreifen.
„siedlung32-leitung.log“ (extern in leitung16) nennt dort 22,61 und 11,45 % Grünanteil,
in der Vorlage 85,90 und 46,06 %. Das belegt keine Blattzahl.

| Anschauung in `.cache/vorlagen16/vorlage.png` und „vorlage-siedlung90.jpg“ (extern in leitung16) ab links oben in px | Übertragung am Wandraster aus Runde 25 in m ab Ecke 3 | Umsetzung und Abweichung |
|---|---|---|
| Traufkeil (425–590, 245–275), im JPG links unter der Rinne (232–326, 132–150) | Gabel ab (0,59 / 6,01) über die Lücke bis (1,31 / 6,31) | Drei verbundene Abschnitte mit einem, drei und einem Dreierfächer vor dem Gerüst. Der Keil endet an der eigenen Wand. |
| Quertrieb (505–635, 405–430), im JPG unter der Bank (276–346, 222–239) | Oberer Arm ab (1,13 / 3,87) bis (1,94 / 4,09), unterer Arm bis (1,97 / 3,93) | Oben drei, drei und ein Dreierfächer sowie ein überhängender Zweig ab (1,67 / 4,12). Das Ende bleibt schmal unter der Bank. |

Die lange Diagonale durch den hellen Putzkeil der Spielaufnahme entfällt
oberhalb (1,17 / 4,85). Zwei Außenäste schließen tiefer an. `polsterM`
wählt am Gerüst die vorhandenen 115 × 70 mm großen Außenblätter aus Runde 25.
Kreuzungstiefen von 34 bis 68 mm aus dem bestehenden Zuschnitt. Verdecktes
Holz und Tiefe sind Modellübertragungen, statisch ohne Windrechnung.
BRACHLAND-eigene Geometrie im selben Rinden- und Blattnetz, keine neuen
Materialien oder Fremddaten. Die drei Bilder dienen nur der Anschauung.

A und Messweg aus Runde 31 erhalten. B separat über
`python3 -B tools/hausbau/reihenspiel.py --trauflaub --ziel .cache/reihe16-trauflaub32`.
Leitung bindet den Satz wie Runde 16 ein und prüft beide Felder nach Kontrolle
der Wandkanten mit `python3 tools/mess/trauf31.py --vorher-gleiche-kamera .cache/ef32-b/sicht.png`.
Dabei erscheint B vor dem festen Vergleichsbild aus Runde 31. Export,
Grenzen, freie Öffnungen und Fahrt offen.

#### D1721 · Siedlung 34, Ecklaub an 1018

[ecklaub34.py](ecklaub34.py) ist eine reine Exportprobe. Die beiden
Zielbilder sind Anschauung, keine Messdaten oder Spielassets. Die früheren
Bilder zeigen zwischen den Trieben Putz bis unter die Traufe
(`.cache/ef33-nach/000.jpg`, links vom OG-Fenster) und freie Rinde
(`.cache/ef33-b/sicht.png`, Untersicht). Beleg der Leitung in
„siedlung33-leitung.log“ (extern in leitung16). Nur vorhandene BRACHLAND-Geometrie
aus `siedlung.py` und `trauflaub-1018.json`, gleicher Materialpfad
(Spielzuordnung Efeu auf Moos), keine neuen Fremddaten oder Nutzungsrechte.

| Fundstelle in `.cache/vorlagen16/vorlage.png`, Abgleich „vorlage-siedlung90.jpg“ (extern in leitung16) | Maßstab und Umsetzung | Abweichung |
|---|---|---|
| Linke Ecke x 425–670, y 245–522, im JPG x 232–366, y 134–285 | Wandbreite auf 422 px. Höhen an oberstem Stammknoten 6,48 m, OG-Bank 4,195 m und EG-Sturz 2,20 m bei y 245, 400 und 540. Schräg verlaufende Züge mit Einbuchtungen, offenen Stellen und erneutem Austrieb über dem EG-Fenster. | Achsen von Hand aus der Silhouette übertragen. Verdecktes Holz statisch am Stamm und mit Haftstellen im Putz. Tiefen 12–22 cm aus den bisherigen Außenästen, Haftabstand als Modellannahme zwei maximale Stammabschnitte. |
| Quertrieb x 505–635, y 405–430 und Gabel bis (579,369), im JPG unter und links der OG-Bank | Abgestufte Enden, dünne Spitze unter der Bank, ansteigender Zweig ab x 548. Außenblatt 115 × 70 mm und Winkel aus dem Bestand. | Die Achsen tragen hängende Blattgruppen. Abstand höchstens die Breite zwischen den inneren Blattlappen. Blattstellungen und Tiefe sind aus der Ansicht nicht einzeln bestimmbar. |
| Gezackte Unterkanten und Putzlücken in beiden Feldern | Nah sechs Dreiecke pro Faltblatt. Mittel senkrechte Schnitte durch deren projizierte Dreiecke je zusammenhängender Gruppe. Längstes belegtes Intervall mit Tiefe, wechselnd Spitzen und Kerben, echte Einzelblätter an beiden Enden. | Bis vier Blattabstände zwischen Schnitten. Kleine Kerben können entfallen. Ausgesparte Abschnitte werden getrennt verarbeitet. Der obere Altbesatz samt Seitenholz und Fächern entfällt. Der Export weist identische neue Stäbe und Blattansätze zurück. |

Gemeinsamer Versuch mit Hofsaum34 für die Leitung, je ein neues Ziel.
Beide Haussätze mit demselben separat bereitgestellten Hofsaum34 vergleichen.

```sh
python3 -B tools/hausbau/reihenspiel.py --trauflaub --ziel .cache/reihe34-alt
python3 -B tools/hausbau/reihenspiel.py --ecklaub34 --ziel .cache/reihe34-ecke
REIHENPROBE=.cache/reihe34-alt REIHENFASSUNG=trauflaub node --import tsx --test-name-pattern='Reihenende 1018' tests/hausblatt.test.ts
REIHENPROBE=.cache/reihe34-ecke REIHENFASSUNG=ecklaub34 node --import tsx --test-name-pattern='Reihenende 1018' tests/hausblatt.test.ts
```

Beide Fassungen enthalten `aussenlaub`. Nur bei ausdrücklich gewähltem
`ecklaub34` muss der Export die Kennung tragen und die Schnittregeln aus
`freistellen` erfüllen. Der Altvergleich behält die vollständigen Triebe.
Ohne beide Umgebungsvariablen prüft der Test weiterhin den öffentlichen Satz.

Wie Runde 16 separat einbinden, vorhandene Adresse
`?musterhaus=2&reihenende=1`. Gleiche Kamera und Ladezeit wie im Leitungsbeleg,
F3 für Messwerte. Auf der Fahrt Traufkante, Putzlücken, Gabel und Tiefe
schräg von unten in beiden Stufen vergleichen. Keine Aktivierung im Spiel.

#### D1721 · Ranklaub303

Nur [Werkstattgeometrie](ranklaub303.py). Anschauung aus Leitung16,
`vorlage-siedlung90.jpg` (700 × 466 px), keine Bildübernahme. Urheber und
Nutzungsrechte am Bild sind nicht belegt. Im Spiel ausschließlich vorhandenes
BRACHLAND-Holz, Blattform und Materialzuordnung aus [Siedlung](siedlung.py),
[Traufzuschnitt](../../content/hausblaetter/zuschnitte/trauflaub-1018.json)
und [Spielbau](spiel.py). Keine neuen Fremdassets.

| Fundstelle im JPG, Pixel ab links oben | Übertragung auf die Eingangsseite von 1018 | Grenze |
|---|---|---|
| Links x 236–288, y 235–285, schmaler Hals mit seitlichem Austrieb über dem Sturz | Ab x 232 über 230 px Wandbreite. Bestand bis zum Schnitt von Ecklaub34, neue Äste direkt an Stammknoten oder früheren Gabeln. | Verdeckter Verlauf aus zusammenhängenden Laubgruppen erschlossen. Die Tiefe folgt dem bisherigen Außenholz (12–22 cm), Haftabstand wie Ecklaub34 höchstens zwei maximale Stammabschnitte. Statischer Bewuchs, keine neue Windberechnung. |
| Traufkeil bis x 365 bei y 134–165, gegabelter Arm x 278–341 bei y 202–244 | y 134, 218 und 295 auf Stammende 6,48 m, OG-Bank 4,195 m und EG-Sturz 2,20 m. Kurze Seitenäste und getrennte Spitzen lassen Putz zwischen den Armen frei. | Manuell übertragene Bildkontur, keine vermessenen Einzeltriebe. |
| Überlappende Gruppen und auslaufender Saum links der OG-Laibung | Außenblatt 115 × 70 mm. Je nach projizierter Länge bis vier Dreierfächer pro Abschnitt auf den Siebtelplätzen aus `blattgruppe`. Neigung aus der Triebsauslage wie bei `aussenblaetter`. | Einzelwinkel im Bild nicht auflösbar. Mittel bleiben Basis, Spitzen und eine Schulter je Fächer. Die Zwischenräume innerhalb eines Fächers werden vereinfacht, fern entfällt der Bewuchs wie bisher. |

`.cache/bilder/D1721/leitung16/pruefung302/fassade.jpg`, `reihenende.jpg` und `filmstreifen.jpg` aus
Leitung16 zeigen rechts die zu vermeidenden geraden Enden, hellen Spalten
und Diagonalen. Die Netzprobe prüft an den Stabdeckeln den Anschluss und
verwirft sieben gleichmäßig fluchtende Ansätze bis 115 mm Schrittweite
(Prüfsetzung, Millimeterrundung und ±1 mm je Achse). Unregelmäßige
Wiederholungen bleiben Sichtprüfung. Grenzen unverändert bei
47.517 / 9.583 / 292 Dreiecken, 3 / 3 / 2 Aufrufen und 3.000.000 Byte.

Seriell ab Arbeitskopie, jeweils frische Ziele. Der Export packt über
`packen.mjs`. Die GLB-Probe prüft auch die drei Austriebe nach Meshopt.

```sh
python3 -B tests/siedlung.test.py Ranklaub303 Trauflaub1018 Kernlaub1018
python3 -B tools/hausbau/reihenspiel.py --trauflaub --ziel .cache/trauflaub303-alt
REIHENPROBE=.cache/trauflaub303-alt REIHENFASSUNG=trauflaub node --import tsx --test-name-pattern='Reihenende 1018' tests/hausblatt.test.ts
python3 -B tools/hausbau/reihenspiel.py --ranklaub303 --ziel .cache/ranklaub303
REIHENPROBE=.cache/ranklaub303 REIHENFASSUNG=ranklaub303 node --import tsx --test-name-pattern='Reihenende 1018' tests/hausblatt.test.ts
npx tsc --noEmit
python3 scripts/check_index.py --strict
python3 scripts/check_ledger_ids.py
```

Leitung vergleicht separat mit identischem Bau Hofsaum34, gleicher
Pflanzenbelegung, Ladezeit und den 76 Kamerapositionen aus Prüfung 302.
`?musterhaus=2&reihenende=1`, F3 für Messwerte. Die Adresse allein lädt
keinen Versuch aus dem Cache.

#### D1721 · Laubinseln307

[Werkzeug](laubinseln307.py) und [Bildkontur](../../content/hausblaetter/zuschnitte/laubinseln-1018.json)
nur für den getrennten Bau. Leitung16, `vorlage-siedlung90.jpg` (700 × 466 px),
ab links oben. Urheber und Lizenz unbelegt, ausschließlich Anschauung.
Keine Bilddatei oder Fremdtextur im Spiel. Holz, Einzelblätter und Werkstoff
aus BRACHLAND wie bei Ranklaub303. Gegenprobe rechts in
`.cache/bilder/D1721/leitung16/pruefung304/reihenende.jpg` und `.cache/bilder/D1721/leitung16/pruefung304/filmstreifen.jpg`.

| Fundstelle und Maßstab | Übertragung | Abweichung |
|---|---|---|
| EG, y 264 x 232–264, y 276 x 232–290, y 288 Kern bis 264 | Zusammenhängende Ausbuchtung am Sturz. x wie 303 über 230 px auf 6,2153 m. | Saum ab x 233, Ende y 293 vor dem Sturz. Vordergrund links und unten ausgeklammert. |
| Traufe, y 146 x 232–360, y 164 x 234–300 und 314–322 | Keil mit kurzen Spitzen. Bildhöhen 134/218/295 wie bei 303 auf 6,48/4,195/2,20 m. | Schatten ab y 133 begrenzt, Dach und Fensterrahmen von Hand ausgeschlossen. |
| Neben OG, y 204 Unterbrechung x 262–266, y 210 x 260–264. Seitentrieb x 308–320, unten y 228 bis x 346 | Putzauge mit freiem Kern, Gabel und unterer Arm. Erste Schnittstelle jeder Falte mit der Kontur begrenzt die Auslage. | Bank ab y 218 von Hand abgegrenzt. Gerade Sehnen nähern Einzüge an. |
| Ausbuchtungen y 204–228 und 264–288 | Halbe Spanne 12 px als maximaler Gruppenradius über den Wandmaßstab. Bei kurzen Ansätzen begrenzen projizierte Astlänge plus ein Blatt die Auslage, die Faltung wird proportional flacher. 1 mm Abstand zur Schnittkante als numerische Reserve. Zwei gegenläufige Fächer nach den Winkeln von 303 und der Querachse. Schulter und Spitze nach der Faltung in `efeublatt`. Nah zusätzlich 115 × 70 mm Einzelblätter auf den Falten. | Gruppierung als gemeinsame gefaltete Hülle, keine Einzeltriebvermessung. Tiefe aus dem Holz von 303 und der vorhandenen Blattfaltung. Statisch ohne neue Windlast. Mittel entfällt der Einzelblattsaum, fern wie 303 ohne Efeu. |

Farbschnitte im JPG als Ablesehilfe, je 2 × 4 px ab vier Treffern
(G > B + 8, G ≥ R − 4, R < 140), Unterbrechungen bis 2 px zusammengefasst.
Abtastung ±2 px, keine Genauigkeitsgarantie an verschatteten Kanten.
Prüfsetzung innen höchstens 115 mm Putz je Querschnitt bei y 141/185/232/278.
Neue Ansätze nur auf dem Astgerüst, zuerst Knoten innerhalb der Kontur,
dann die am weitesten von belegten Stellen entfernten Fächer von 303.
Je Gruppe höchstens 56/8 Dreiecke aus dem bisherigen Vorrat von 18/3
je Altansatz. Grenzen laut Leitung16 `.cache/bilder/D1721/leitung16/pruefung304/Rankneu.log`
39.313/9.124/292 Dreiecke und 3/3/2 Aufrufe, Bytegrenze wie 303.

Seriell mit frischen Zielen, Meshopt über den vorhandenen Export.

```sh
python3 -B tests/siedlung.test.py Laubinseln307 Ranklaub303 Trauflaub1018 Kernlaub1018
python3 -B tools/hausbau/reihenspiel.py --ranklaub303 --ziel .cache/laubinseln307-alt
REIHENPROBE=.cache/laubinseln307-alt REIHENFASSUNG=ranklaub303 node --import tsx --test-name-pattern='Reihenende 1018' tests/hausblatt.test.ts
python3 -B tools/hausbau/reihenspiel.py --laubinseln307 --ziel .cache/laubinseln307-neu
REIHENPROBE=.cache/laubinseln307-neu REIHENFASSUNG=laubinseln307 node --import tsx --test-name-pattern='Reihenende 1018' tests/hausblatt.test.ts
npx tsc --noEmit
python3 scripts/check_index.py --strict
python3 scripts/check_ledger_ids.py
```

Leitung spielt die Sätze getrennt wie in Prüfung 304 zu. Gleiche 76 Kameralagen,
Ladezeit, Hofsaum34 und Pflanzenbelegung. `?musterhaus=2&reihenende=1`,
F3 für Messwerte. Die Adresse allein aktiviert keinen Versuch.

#### D1721 · Blattkarte312

Leitung16, Prüfung 310, `reihenende.jpg` und `filmstreifen.jpg` rechts.
307 setzt auf den Falten keine UV. [Netz](netz.py) ersetzt sie durch
Achsenprojektion. Entscheidender ist der Spielpfad. Die GLB-Köpfe von 307
und dem öffentlichen Satz enthalten normierte U16-`TEXCOORD_0`, Meshopt
und Quantisierung, keine Materialien, Bilder oder Sampler. [Spiel](spiel.py)
ordnet Efeu der Rolle 7 zu. [Hausoberfläche](../../src/world/hausoberflaeche.ts)
liest für Rollen 5–7 Haus-X und gestrecktes −abs(Z) mit 3 m Periode,
`fract` und Rand im linken Restatlasfeld. Wandhöhe fehlt, die Deckung ist
opak. Selbst lokale UV allein ändern diese Projektion nicht.

| Vorlage und Maßstab | Übertragung und Grenze |
|---|---|
| Leitung16 `vorlage-siedlung90.jpg` 700 × 466, Traufkeil y 133–171, lichte Stelle x 260–266 um y 206, Gabel x 308–320 und unterer Arm y 264–288 | [Bildumriss 307](../../content/hausblaetter/zuschnitte/laubinseln-1018.json), identische Wandabbildung wie oben, ±2 px Ablesung (etwa 54 mm). [Holz 303](ranklaub303.py) mit 12–22 cm Knotentiefe und Haftung. [312](blattkarte312.py) lässt angeschnittene Blätter ganz fort. Kontur als Grenze, keine deckungsgleiche Füllung. Triebenden bleiben frei. Verdecktes Holz und Tiefe sind Modellübertragungen. Foto nur Anschauung, keine Pixel übernommen. |
| [Traufzuschnitt](../../content/hausblaetter/zuschnitte/trauflaub-1018.json), Blattmaß und VicFlora wie oben, [Einzelblatt](siedlung.py) | 115 × 70 mm Parameter, gegenläufige Dreierfächer aus 307 an den Siebtelplätzen von 303. Nah eine gelappte und bis zu fünf vereinfachte Faltungen, mittel eine je Ansatz und Gegenblatt am vierten, fern ohne Efeu. Reduktion für das Budget. Statisch wie 303, keine Wind- oder Biegesimulation. |
| [Hofkarte D320](../../assets/HERKUNFT.md#eigenes-material-für-haus-308-d317), `hof-efeu-farbe.webp`, 512², BRACHLAND-Eigenarbeit mit ImageGen, projektintern im Spiel verwendet, keine separate Fremdlizenz ausgewiesen | Rolle 7 mit blauem Farbbyte 255 nur für Efeu. UV mal 65535/1024, Stiel bei (0,5 / 1), Spitze bei (0,5 / 0,08), einmal je Blatt, sRGB, Rand geklemmt. Faktor und Rauheit aus `siedlungsstoffe`. Faltung und Schatten aus Geometrie, kein Alpha-Ausschnitt, kein zusätzlicher Cycles-Durchlichtanteil. Dachmoos bleibt unverändert. |

Prüfgrenzen aus Prüfung 310 als Obergrenzen 38.579/8.945/292 Dreiecke,
3/3/2 Aufrufe, GLB zusammen höchstens 3.000.000 Byte. Projektionsprüfung
jeder Blattkante vor dem Packen, danach maximal 121 mm je Kante inklusive
1 mm Reserve, UV-Rundung höchstens 1/2048 je Achse vor Meshopt.
Vier innere Bildquerschnitte prüfen auf Blatt und Lücke, keine flächige
Abnahme. Schmale Restlücken und Stufenwechsel in der Fahrt prüfen.

Seriell durch die Leitung, bestehender Satz 307 aus Prüfung 310.
Für beide Fahrten denselben neuen Spielbau mit dem Shader aus 312 und
gleichem Hofsaum verwenden. Der alte Bau aus Prüfung 310 kennt ihn nicht.
`BAU` bezeichnet diesen Bau mit `index.html`. Die Leitung setzt die M1-Sperre.
Der [Vergleich](../mess/blattkarte312.mjs) spielt vier Dateien je Satz
lokal zu und prüft Start, Pflanzen und 76 Positionen auf Gleichheit.
Adresse `?region=oental&musterhaus=2&reihenende=1&blattkarte312=1`,
F3 für Messwerte. Ohne zugespielten 312-Satz ist der Versuch nicht verfügbar.

```sh
python3 -B tests/siedlung.test.py Blattkarte312 Laubinseln307 Ranklaub303 Trauflaub1018 Kernlaub1018
python3 -B tools/hausbau/reihenspiel.py --blattkarte312 --ziel .cache/blattkarte312
REIHENPROBE=.cache/laubinseln307-neu REIHENFASSUNG=laubinseln307 node --import tsx --test-name-pattern='Reihenende 1018' tests/hausblatt.test.ts
REIHENPROBE=.cache/blattkarte312 REIHENFASSUNG=blattkarte312 node --import tsx --test-name-pattern='Reihenende 1018' tests/hausblatt.test.ts
npx tsc --noEmit
python3 scripts/check_index.py --strict
python3 scripts/check_ledger_ids.py
node tools/mess/blattkarte312.mjs "$BAU" .cache/fahrt312-alt laubinseln307-neu
node tools/mess/blattkarte312.mjs "$BAU" .cache/fahrt312-neu blattkarte312 .cache/fahrt312-alt
```

## D1721 · Blattferne321

[Lokale Ortungsprobe](../mess/blattferne321.mjs) für den vorhandenen Satz 312.
Die Leitung ruft sie im Worktree auf. Nur JSON auf Standardausgabe.

```sh
K=/Users/Flo/brachland-sicherung/codex/leitung16
node --import tsx tools/mess/blattferne321.mjs --blattferne321 "$K/vorprobe318/neu"
```

[Hausmodell](../../src/scenes/Hausmodell.tsx) und [Stufenanteil](../../src/world/hauslage.ts)
mit den Grenzen aus dem lokalen Hausblatt und der [Bahn](../mess/blattkarte312.mjs).
Abstände rechnerisch auf 0,01 m gerundet, einschließlich des seitlichen
Überstands der Kamera am Anfang. In Fahrtrichtung zur Wand gilt

| vorprobe318/neu | Wandabstand in m | Sollanteil |
|---|---|---|
| 000–009 | 28,21 bis 25,08 | nur mittel |
| 010–038 | 24,73 bis 15,03 | Nahanteil steigt, Hälfte bei 20 m zwischen 023 und 024 |
| 039–075 | 14,68 bis 2,20 | nur nah |

Beim Zurückgehen beginnt der Verlust der Nahbelegung oberhalb 15 m,
ab 25 m bleibt die Mittelbelegung. In 000, 009 und 010 stehen im Keil
getrennte Blattpunkte, in 024 ist das Blendenraster zu sehen, in 038
und 039 laufen dichte Züge am Holz entlang. Bereits 000 enthält Blätter
bis rechts über das Fenster. Kein belegter einzelner Sichtabriss.
Die Fernblende zählt ab 100 m zur Hausmitte auf Geschosshöhe, erst bei
140 m entfällt der Efeu vollständig ([Bau](siedlung.py), Stufe 2).
Größter Mittenabstand der Bahn rund 34,54 m. Die JPGs belegen keine Fernsicht.
`fahrt` liefert die Sollgewichte pro Bild aus der gespeicherten Matrix,
keine GPU-Zähler. Zwischen Bildern liegen rund 0,35 m. Die Reihenfolge
von Kamera und Stufenwahl im einzelnen Bild ist nicht mitprotokolliert.

| Fundstelle | Übertragung und Grenze |
|---|---|
| Leitung16/vorlage-siedlung90.jpg, 700 × 466, nur Anschauung | [Hülle und Putzauge](../../content/hausblaetter/zuschnitte/laubinseln-1018.json) wie 307, 230 px auf 6,2153 Modellmeter, Höhe geteilt an der Bank. Keil y 133–171, Auge um 206, Gabel und unterer Arm bis 293. Ablesung ±2 px laut 312, horizontal rund ±54 mm. Keine Vollfüllung als Sollwert. |
| [Blattbau](blattkarte312.py) und [Holz](ranklaub303.py) | 115 × 70 mm. Mittel zuerst derselbe Winkel je Ansatz mit Seitenwechsel, viertes Paar möglich, nah bis zu sechs Blätter am selben Punkt. Bei vier vollständig passenden Ansätzen 5 gegenüber 24 Blättern. Das ist kein Flächenverhältnis. Exakte räumliche Winkel und verdeckte Äste fehlen in der Vorlage. |
| [Hofkarte D320](../../assets/HERKUNFT.md#eigenes-material-für-haus-308-d317), 512² | BRACHLAND mit ImageGen, projektintern als Spielmaterial, keine separate Fremdlizenz ausgewiesen. Farbadern ohne Alphamaske, daher Blattgrenze aus der markierten Geometrie. Keine neuen Assetdaten. |

`zeilen` schneidet die drei gepackten Netze frontal alle 1 Vorlagenpixel
bei y + 0,5. `soll` enthält die erlaubten Intervalle, `belegt` deren belegte
Vereinigung, `rechtsPx` den äußersten belegten x-Wert oder null, `anteil`
die belegte Länge geteilt durch die erlaubte Länge. So lässt sich ein
erhaltener Rand bei ausgedünntem Inneren erkennen. Zwischen den Schnitten
können schmale Lücken fehlen. Keine Perspektive, Verdeckung, Licht- oder
JPEG-Auswertung. Keine Änderung an Spiel, Aufrufen oder Budgets.

## D1721 · Blattdeckung326

Nur Reihenende 1018. [Export](reihenspiel.py) in ein neues Verzeichnis.
[Spiel](../../src/scenes/Hausmodell.tsx) mit
`?region=oental&musterhaus=2&reihenende=1&blattdeckung326=1`, F3 für Messwerte.
Der [Fahrtvergleich](../mess/blattkarte312.mjs) liefert JSON, Nah- und
Fernstufe aus 312 und nur `.cache/blattdeckung326/reihe-1018-r8-mittel.glb`
aus 326. Ohne lokale Zuspielung fehlt der Satz. Keine Aktivierung.

| Vorlage und Maßstab | Übernahme und Abweichung |
|---|---|
| BRACHLAND, [Ortungsprobe 321](../mess/blattferne321.mjs) am eigenen gepackten Satz 312, vorprobe318/neu, Modellmessung in Vorlagenpixeln | [Auswahl](blattdeckung326.py) in Holzreihenfolge nach längster noch ungedeckter Nahstrecke über die Schnitte eines Dreiecks, bei Gleichstand kürzere Gesamtstrecke. Lokale Auswahl, kein globales Optimum. Auftrag 30.12.2026 nennt für Keil nah/mittel 53,47/21,22 %, Arm 59,29/25,8 %. Diese gerundeten Mittel sind keine Flächenvorgabe. |
| [Kontur mit Auge](../../content/hausblaetter/zuschnitte/laubinseln-1018.json), [Holz 303](ranklaub303.py), [Blatt 312](blattkarte312.py), 115 × 70 mm. Anschauung und Maßstab wie 312, ±2 px Ablesung, horizontal rund ±54 mm | Je Mittelplatz eine vorhandene Blatthälfte oder ein Dreieck vom identischen Ansatz zu benachbarten Nahspitzen. Nur die Sehne zwischen den Spitzen ist neu, unter 120 mm wie 312, ohne Schnitt mit Auge oder Rand. Kein neues Holz. Modellvereinfachung für das Dreiecksbudget, Zwischenraum und Faltung im Fächer können abweichen. Statischer Wuchs und Haftung wie 312. |
| [Hof-Efeu D320](../../assets/HERKUNFT.md#eigenes-material-für-haus-308-d317), BRACHLAND mit ImageGen, 512², projektinternes Spielmaterial ohne ausgewiesene Fremdlizenz | Derselbe Shader und dieselbe Karte. Im Fächer wird die rechte Blatthälfte von 312 zwischen zwei Spitzen gespannt. Ader auf der ersten Spitze, Schulter auf der zweiten, dadurch lokal gestreckt. Keine Bilddaten der Fotovorlage übernommen. |

[321 mit Vergleich](../mess/blattferne321.mjs) prüft bytegleiches Hausblatt,
Nah und Fern sowie Dreiecke und Aufrufe direkt gegen Mittel 312.
Je Zeile enthält `fehler326` die symmetrische Differenz der belegten Strecken
zu nah geteilt durch die erlaubte Breite. `augenPx` nennt die Überdeckung
im Auge in der Reihenfolge nah, mittel 312, fern, mittel 326. Prüfentscheidung
für Keil, Augenhöhe und Arm (38, 11, 24 Zeilen) jeweils kleinerer mittlerer
Streckenfehler und geringerer absoluter Abstand der Mittelwerte zu nah,
im Auge 0 px Überdeckung durch 326. Sonst Rückgabewert 1.
Frontal alle 1 px, keine Garantie zwischen Schnitten oder für Schrägsicht.
Die Fahrt prüft Start, Pflanzen und 76 Kamerapositionen gegen 318,
Sollabweichung je Kameraachse höchstens 0,001 m. Fern bleibt unerreicht.

Seriell durch die Leitung im Worktree, mit gesetzter M1-Sperre.
`BAU` ist derselbe neue Spielbau mit Schalter 326 für beide Fahrten.
Neue Ausgabepfade verwenden. Der gepackte Test nutzt das identische Blattformat 312.

```sh
K=/Users/Flo/brachland-sicherung/codex/leitung16
set -C
node --import tsx tools/mess/blattferne321.mjs --blattferne321 "$K/vorprobe318/neu" > .cache/nahprofil326.json
BLATTPROFIL326=.cache/nahprofil326.json python3 -B tests/siedlung.test.py Blattdeckung326 Blattkarte312
python3 -B tools/hausbau/reihenspiel.py --blattdeckung326 .cache/nahprofil326.json --ziel .cache/blattdeckung326
REIHENPROBE=.cache/blattdeckung326 REIHENFASSUNG=blattkarte312 node --import tsx --test-name-pattern='Reihenende 1018' tests/hausblatt.test.ts
node --import tsx tools/mess/blattferne321.mjs --blattdeckung326 "$K/vorprobe318/neu" > .cache/vergleich326.json
npx tsc --noEmit
python3 scripts/check_index.py --strict
python3 scripts/check_ledger_ids.py
node tools/mess/blattkarte312.mjs "$BAU" .cache/fahrt326-alt blattkarte312 "$K/vorprobe318/neu"
node tools/mess/blattkarte312.mjs "$BAU" .cache/fahrt326-neu blattdeckung326 .cache/fahrt326-alt
```

## D1721 · Laubgruppen336

Ein Versuch an 1018, Vorgabe aus. Nur mit lokaler Zuspielung aller vier Dateien
unter `/hausbau/laubgruppen336/` und
`?region=oental&musterhaus=2&reihenende=1&laubgruppen336=1`, F3 für Messwerte.
Ohne diesen Schalter bleiben die bisherigen Pfade gültig. 326 getrennt aufrufen.

| Fundstelle und Maßstab | Übernahme und Grenzen |
|---|---|
| Leitung16, `vorlage-siedlung90.jpg` 700 × 466, x 233–310 unter der Traufe und x 235–266 bis y 264. Urheber und Rechte ungeklärt, nur Anschauung. | Unter dem dunklen Dachrand berühren sich ungleich breite helle und dunkle Blattgruppen. Putz blitzt lokal durch. [Zwölf Zielstellen](../../content/hausblaetter/zuschnitte/laubgruppen-1018.json) von Hand, ±2 px wie 312, horizontal rund ±54 mm. Wandmaßstab 230 px auf 6,215 m, vertikal geteilt an y 218 wie 303. Verdecktes Holz ist eine Übertragung. Keine Bilddaten im Spiel. |
| Leitung16, `.cache/bilder/D1721/leitung16/pruefung333/neu/012.jpg` und `032.jpg` im Übergang, `043.jpg` nah, jeweils links vom oberen Fenster. Eigene Spielbilder. | In 012 und 032 folgen schmale dunkle Streifen dem Holz. Zwischen den oberen Querzügen und parallel zur Hausecke bleibt heller Putz weit durchgehend sichtbar. Auch 043 zeigt regelmäßig gezackte Ränder und fast gleich dunkle Blattmitten. Damit fehlt schon nah seitliche Ausdehnung. Schatten, Eigenfarbe und Verdeckung lassen sich im JPEG nicht trennen. Keine künstliche Abdunklung. |
| [Kontur 307](../../content/hausblaetter/zuschnitte/laubinseln-1018.json), [Holz 303](ranklaub303.py), Blattmaß und Herkunft wie 312 | Saum, Putzauge x 260–266 / y 201–212, Fenster, Bankgabel, Traufspitze und Auslauf über dem EG-Sturz schützen. Neue Ansätze und Spender halten mehr als eine Blattlänge Abstand zur Hülle und zum Auge. Seitentriebe ab echtem Knoten mit dessen Tiefe, Haftung nach 303. Statische Geometrie, keine neue Wind- oder Lastrechnung. |
| [Blatt 312](blattkarte312.py), [Fächer 326](blattdeckung326.py), BRACHLAND [Hof-Efeu D320](../../assets/HERKUNFT.md#eigenes-material-für-haus-308-d317), ImageGen, projektinternes Spielmaterial ohne ausgewiesene Fremdlizenz | [336](laubgruppen336.py) nutzt jeden zweiten Siebtelplatz von 303 vom Ende her. Sechs gefaltete Blätter je Ansatz, Parameter 115 × 70 mm. Mittel vier Dreiecke zwischen denselben sechs Spitzen, zwei breite Winkel bleiben offen. Faltung und Adern dort vereinfacht. Bestehende Karte und Schattenpfade. |

Leitungswerte aus 333, 38 horizontale Schnitte im Traufkeil y 133–171.
Nah bleiben im Zeilenmittel 46,53 % der erlaubten Breite frei, mittel 57,96 %.
11,43 Prozentpunkte trennen die Stufen. Die 46,53 % enthalten gewollte Lücken.
Der tatsächlich fehlende Büschelanteil ist ohne deckungsgleiche Blattmaske der
Vorlage unbestimmt. Das Bild belegt weder Sollprozente noch Tiefen.

Das Holz kostet acht Dreiecke je Stab einschließlich Deckeln, eine Haftung
ggf. weitere acht. Je Gruppe kommen nah zwölf und mittel vier hinzu.
Nah werden dafür gelappte Blätter auf zwei Dreiecke mit denselben Spitzen
reduziert, mittel entfallen einzelne Dreiecke. Vorrang hat die kleinste
allein belegte Strecke in den Zeilenmitten, nach jeder Entnahme aktualisiert.
Nah wird konservativ das ganze alte Blatt als Verlust angesetzt.

Die [Packprobe](../mess/blattferne321.mjs) verlangt gleiche Dreiecke und
Aufrufe je Stufe gegen 326, identisches JSON und Fernmodell. In beiden Stufen
muss die mittlere Deckung im Keil steigen, das Mittel der längsten inneren
Putzlücke je Zeile sinken und das Auge bei 0 px bleiben. Die Lücke zählt
zwischen Blättern im selben Hüllenschnitt, ohne Randstrecken. Frontal im
1-px-Raster, keine Aussage zwischen Schnitten oder über schräge Sicht.
012, 032, 043 und Übergang in Bewegung auf Schatten, neue Löcher und Reihung
prüfen. 44,9–46,8 FPS laut Leitung für 333, keine Prognose für 336.

Seriell durch die Leitung mit vorhandenem 312 und 326, neuem Spielbau in
`$BAU` und freier M1-Sperre. Alle Ausgaben unter neuen Namen.

```sh
K=/Users/Flo/brachland-sicherung/codex/leitung16
set -C
node --import tsx tools/mess/blattferne321.mjs --blattferne321 "$K/pruefung333/neu" > .cache/profil336.json
BLATTPROFIL326=.cache/profil336.json python3 -B tests/siedlung.test.py Laubgruppen336 Blattdeckung326 Blattkarte312
python3 -B tools/hausbau/reihenspiel.py --laubgruppen336 .cache/profil336.json --ziel .cache/laubgruppen336
REIHENPROBE=.cache/laubgruppen336 REIHENFASSUNG=blattkarte312 node --import tsx --test-name-pattern='Reihenende 1018' tests/hausblatt.test.ts
node --import tsx tools/mess/blattferne321.mjs --laubgruppen336 "$K/pruefung333/neu" > .cache/vergleich336.json
npx tsc --noEmit
python3 scripts/check_index.py --strict
python3 scripts/check_ledger_ids.py
M1_SPERRE=1 node tools/mess/blattkarte312.mjs "$BAU" .cache/fahrt336-alt blattdeckung326 "$K/pruefung333/neu"
M1_SPERRE=1 node tools/mess/blattkarte312.mjs "$BAU" .cache/fahrt336-neu laubgruppen336 .cache/fahrt336-alt
```

## D1721 · Trieblage348

Separater Versuch an 1018, Vorgabe aus. Nur bei lokaler Zuspielung der vier
Dateien unter `/hausbau/trieblage348/` mit
`?region=oental&musterhaus=2&reihenende=1&trieblage348=1`, F3 für Messwerte.

**Registrierung.** Leitung16, `vorlage-siedlung90.jpg` (700 × 466, Ursprung
links oben). Urheber und Nutzungsrechte ungeklärt, nur Anschauung.
[Übertragung 303](ranklaub303.py) auf den [Zuschnitt](../../content/hausblaetter/zuschnitte/siedlung-1018.json)
mit den Maßen aus dem vorliegenden Satz 336. Linke Mauerflucht x 232,
rechte x 462 auf 6,2153 m. Unterer Traufsaum y 134 auf das obere Triebende
6,48 m, OG-Bank y 218 auf 4,195 m, linker EG-Sturz y 295 auf 2,20 m.
Linear je Abschnitt. Gegenprobe an den Fensterachsen aus dem Zuschnitt
1,15 / 3,10 / 5,05 m ergibt x 274,6 / 346,7 / 418,9 gegenüber etwa
273 / 350 / 427 im Bild. OG-Sturz rechnerisch y 169,5 gegenüber etwa 168.
Die Wand ist keine entzerrte Aufnahme. Ablesung wie 312 etwa ±2 px
(±54 mm quer, ±54 bzw. ±52 mm hoch), zusätzlich Achsversatz links
und mittig bis rund 3,3 px, rechts rund 8 px. Keine garantierte Ortsgenauigkeit
zwischen den Merkmalen. Untere Mauerecke verdeckt, Dachvorsprung und
Tiefenversatz der Blätter unbekannt. Keine Registrierung auf Einzelblattebene.

| Bildstelle in px | Übertragung und Abweichung |
|---|---|
| Unter der Traufe y 138–170, breiter dunkler Zusammenhang mit tieferen Lappen um x 245 und 285 | [Zielpaare](../../content/hausblaetter/zuschnitte/trieblage-1018.json) ordnen den langen Außenlauf und die obere Querreihe den Blattmassen zu, etwa (236,161) nach (244,158) neben (244,161). Spitze rechts bleibt. |
| Ecke y 174–218, Laub links der hellen Öffnung und zurückweichender Rand vor der OG-Laibung | (238,182) nach (244,187) neben (244,189). [Hülle und Putzauge 307](../../content/hausblaetter/zuschnitte/laubinseln-1018.json) begrenzen den gesamten Blattkreis bewegter Ansätze. |
| Unter der Bank y 222–246 wieder breiter, Hals um y 260, Aufweitung y 270–288 vor dem EG-Sturz | (255,228) nach (259,224) neben (255,222), untere Gruppen in den Ansatz über dem Sturz. Freier Putz rechts des Halses und beide Bankspitzen bleiben ausgespart. Keine Übertragung auf die rechte Pflanze. |

Links im Paar steht der alte Modellknoten im Bildraster, rechts ein Punkt
im abgelesenen Polster. Die 36 Paare sind Kandidaten. [348](trieblage348.py)
prüft sie in Dateireihenfolge, verwirft bei Überschreitung der freien Länge
aus 303 oder fehlendem Platz für den Blattradius die jeweilige Verschiebung.
Verdecktes Holz folgt der Masse als Modellübertragung. Die Haftstellen wandern
mit, Tiefe und Ansatzanteil auf dem Ast bleiben. Keine zusätzliche Verzweigung
oder Blattfläche gegenüber 336. Gleiche Versetzung in beiden Stufen, keine
Lastrechnung. Blattmaße, D320 und Herkunft wie 336. Kein Bildeinbau.

Leitung16, `.cache/bilder/D1721/leitung16/pruefung333/efeu-nahe344.jpg`, `efeu-stufen344.jpg` und
`filmstreifen344.jpg` zeigen die langen parallelen Reihen in 336. Beim
Vergleich mit 348 besonders die linke Kante in 004, 020, 032 und 043 sowie
die Lücken neben der Bank prüfen. Die bisherigen Kriterien gegen 326 bleiben
erhalten. Eine höhere Deckung allein belegt keine Auflösung der Reihen.

Seriell durch die Leitung mit vorhandenen Sätzen 312, 326 und 336, freier
M1-Sperre und neuen Pfaden. Die letzte Fahrt nutzt dieselbe Bahn wie 336.

```sh
K=/Users/Flo/brachland-sicherung/codex/leitung16
BAU=.cache/bau348
set -C
node --import tsx tools/mess/blattferne321.mjs --blattferne321 "$K/pruefung333/neu" > .cache/profil348.json
BLATTPROFIL326=.cache/profil348.json python3 -B tests/siedlung.test.py Trieblage348 Laubgruppen336 Blattdeckung326 Blattkarte312
python3 -B tools/hausbau/reihenspiel.py --trieblage348 .cache/profil348.json --ziel .cache/trieblage348
REIHENPROBE=.cache/trieblage348 REIHENFASSUNG=blattkarte312 node --import tsx --test-name-pattern='Reihenende 1018' tests/hausblatt.test.ts
node --import tsx tools/mess/blattferne321.mjs --trieblage348 "$K/pruefung333/neu" > .cache/vergleich348.json
npx tsc --noEmit
python3 scripts/check_index.py --strict
python3 scripts/check_ledger_ids.py
npm run build -- --outDir "$BAU"
M1_SPERRE=1 node tools/mess/blattkarte312.mjs "$BAU" .cache/fahrt348-alt laubgruppen336 "$K/pruefung333/neu"
M1_SPERRE=1 node tools/mess/blattkarte312.mjs "$BAU" .cache/fahrt348-neu trieblage348 .cache/fahrt348-alt
```

## D1721 · Efeupolster359

Nur lokaler Satz 1018 unter `/hausbau/efeupolster359/`, Vorgabe aus.
`?region=oental&musterhaus=2&reihenende=1&efeupolster359=1`, F3 Messwerte,
WASD gehen, Q/E drehen, T/G neigen. Ohne den letzten Parameter entfällt der
Versuch. Die Fahrt unten spielt den Satz aus dem Arbeitsverzeichnis zu.

**Vorlage und Übertragung.** Leitung16, `vorlage-siedlung90.jpg` 700 × 466,
links oben unter der Traufe x 233–374, y 133–171. Zusammenhängender dunkler
Kern links, nach rechts schmaler mit herabhängenden Lappen bei x 314–320 und
344. [Hülle 307](../../content/hausblaetter/zuschnitte/laubinseln-1018.json)
mit Einzügen und Putzauge bleibt Grenze. Maßstab wie [348](#d1721--trieblage348),
27,02 und 27,20 mm/px, Ablesung etwa ±2 px, zusätzlich Achsversatz bis
3,3 px links und mittig. Keine entzerrte Messaufnahme. Urheber und Rechte
ungeklärt, nur Anschauung. Eigene Modellteile [336](#d1721--laubgruppen336),
Blatt 115 × 70 mm nach Traufzuschnitt, Hof-Efeu D320 von BRACHLAND mit
ImageGen, projektinternes Spielmaterial wie [326](#d1721--blattdeckung326).
Keine neuen Fremddaten. Die verdeckten Ansatzstellen sind Modellübertragung.
Statische Haftung wie 336, keine Wind- oder Lastsimulation.

**Ausgangsbefund.** Leitung16, `.cache/bilder/D1721/leitung16/pruefung350/Stufen.jpg` 004/020/032/043
und `Efeu-Nah.jpg` (Beschriftung Mittelstufe) zeigen breite Putzbahnen
zwischen gleichförmigen Reihen. `.cache/bilder/D1721/leitung16/pruefung333/vergleich336.json` gegen
`.cache/bilder/D1721/leitung16/pruefung350/vergleich348.json`, je Zeile Differenz der Vereinigungen in
beiden Richtungen, mit 1 px Zeilenabstand summiert. Rundung auf 0,01 px².

| Zeilenmitten | Nah verloren / gewonnen in px² | Mittel verloren / gewonnen in px² |
|---|---:|---:|
| 133,5–170,5 | 314,75 / 282,12 | 374,21 / 289,65 |
| 146,5–150,5 | 94,72 / 74,53 | 122,85 / 75,21 |
| 166,5–167,5 | 6,93 / 1,19 | 6,58 / 0,67 |

Mittel netto −84,56 px² aus ungerundeten Daten. Das gleich gewichtete
Zeilenmittel sinkt von 43,52 auf 41,48 %, Nah von 57,40 auf 56,66 %.
Die 42,04 % heißen in beiden Dateien `mittel` und gehören laut
[Messprogramm](../mess/blattferne321.mjs) zu 326 mit Nahprofil 312.
Bei y 166,5 schrumpft x 250,49–255,02 auf 253,20–253,31 im Bereich des
Abgangs (252,161). Bei y 150,5 gewinnt 348 rechts von x 290 wiederum Fläche.
348 verschiebt starre Gruppen. Die kontinuierliche Bruttofläche bleibt
gleich, die Summe der Zeilenschnitte kann sich durch die Abtastung ändern.
Die JSON-Intervalle enthalten keine Mehrfachbelegung. Der Nettoverlust ist
deshalb kein exakter Messwert für Überlagerung.

[359](efeupolster359.py) protokolliert vor der Packung für 336, 348 und 359
die Summe der je Ansatz vereinigten Schnitte abzüglich ihrer gemeinsamen
Vereinigung. Für bewegte Ansätze der beiden Fehlerbänder zusätzlich die
mit anderen geteilte Fläche je Ansatz 336/348. Diese Einzelwerte zählen
gemeinsame Stellen mehrfach. Keine Aussage über Alpha, Schatten oder
perspektivische Sichtbarkeit. Für Packung und Abtastung keine garantierte
Flächenfehlergrenze.

**Belegung und Grenze.** Freie Siebtelplätze auf dem Holz von 336, ganzer
Blattkreis im Keil. Jeder Ansatz mitsamt seinen Faltungen in beiden Stufen
gemeinsam. Nur bei mehr Deckung, ohne größere mittlere Binnenlücke und mit
mehr zusammenhängender Fläche (Summe quadrierter Streifenbreiten) je Stufe.
Keines der beiden Fehlerbänder darf im Zeilenmittel verlieren. Vorrang
bekommen Verbesserungen in diesen Bändern, dann längere zusammenhängende
Streifen. Randblätter, Holz und Haftstellen bleiben unverändert. Kein Eingriff
am Putz. Die beiden Obergrenzen gelten für dieses Platzangebot vor Packung.
Einmal alle erreichbaren Blattkreise, einmal pro beweglicher Gruppe der
beste Zugewinn über dem festen Anteil ohne Konkurrenz. Die kleinere Grenze
gilt. Bei y 166,5 bleibt x 291,5–293 unerreichbar. Selbst zu den Achsen
(288,160)–(298,163) und (285,166)–(292,158) beträgt der Abstand mindestens
4,78 px gegenüber höchstens 4,26 px Blattweite ab Ansatz. Vollfüllung ist
damit ausgeschlossen. Ohne Reserve oder gemeinsamen Gewinn bricht der Export
vor der Ausgabe ab. Ein erfolgloser lokaler Suchlauf beweist kein globales
Optimum. Der gepackte Vergleich behält alle Kriterien gegen 326 und meldet
zusätzlich Rückgänge je Zeile gegen 336. Im Keil muss jede Stufe gegenüber
336 Deckung gewinnen und darf die mittlere Binnenlücke nicht vergrößern.

**Serielle Prüfung durch die Leitung** mit vorhandenen Sätzen 312, 326 und
336, neuen Pfaden und M1-Sperre. Bei Fehler anhalten.

```sh
set -eC
K=/Users/Flo/brachland-sicherung/codex/leitung16
P="$K/pruefung350/profil348.json"
BAU=.cache/bau359
test ! -e "$BAU"
git diff --check
BLATTPROFIL326="$P" python3 -B tests/siedlung.test.py Efeupolster359 Trieblage348 Laubgruppen336 Blattdeckung326 Blattkarte312
python3 -B tools/hausbau/reihenspiel.py --efeupolster359 "$P" --ziel .cache/efeupolster359 > .cache/belegung359.log
REIHENPROBE=.cache/efeupolster359 REIHENFASSUNG=blattkarte312 node --import tsx --test-name-pattern='Reihenende 1018' tests/hausblatt.test.ts
node --import tsx tools/mess/blattferne321.mjs --efeupolster359 "$K/pruefung333/neu" "$K/pruefung333/vergleich336.json" > .cache/vergleich359.json
npx tsc --noEmit
python3 scripts/check_index.py --strict
python3 scripts/check_ledger_ids.py
npm run build -- --outDir "$BAU"
M1_SPERRE=1 node tools/mess/blattkarte312.mjs "$BAU" .cache/fahrt359-alt laubgruppen336 "$K/pruefung333/neu"
M1_SPERRE=1 node tools/mess/blattkarte312.mjs "$BAU" .cache/fahrt359-neu efeupolster359 .cache/fahrt359-alt
```

## D1721 · Efeudach375

Nur 1018, `?region=oental&musterhaus=2&reihenende=1&efeudach375=1`,
F3 für Messwerte. Eigener Satz unter `/hausbau/efeudach375/` über die
lokale Umleitung der Fahrt 312. Ohne Schalter der bisherige Pfad.
Für den direkten Einstieg die Kamera aus [Fahrt 312](../mess/blattkarte312.mjs)
verwenden. Keine Aktivierung im öffentlichen Satz.

| Fundstelle und Maßstab | Übertragung und Abweichung |
|---|---|
| Leitung16, `vorlage-siedlung90.jpg`, 700 × 466. Dunkler Keil ab x 233 unter der Traufe bis etwa x 374, Einzug am linken Fensterstock, schmaler Arm bis zur Bank. Nur Anschauung, Urheber und Lizenz unbekannt. | [20 von Hand zugeordnete Flecken](../../content/hausblaetter/zuschnitte/efeudach-1018.json) auf [Gerüst 303](ranklaub303.py) im Maßstab von 348. Holz hinter dem Laub ist verdeckt. Innere Endtiefe 120 mm vom flachsten Bestandsast, keine aus dem Bild gemessene Tiefe. Haftung und freie Länge nach 303. |
| BRACHLAND, Traufzuschnitt 115 × 70 mm, [336](laubgruppen336.py), Hof-Efeu D320 mit ImageGen, projektinternes Spielmaterial wie 312. | Alle geeigneten Siebtelplätze der Zusatztriebe, sechs Spitzen, zwei offene Fächer mit 50,6 mm Ausladung ab Holz. In beiden Stufen dieselben vier Dreiecke je Ansatz, Faltung innen vereinfacht. Bestehende äußere Blattstruktur, keine Wandkarte. Geometrie im doppelseitigen, Schatten werfenden und empfangenden Hausnetz. Statisch wie 336, keine Windrechnung. Schattenauflösung und tatsächlich sichtbare Eigenverschattung im Spiel prüfen. |
| BRACHLAND, `.cache/bilder/D1721/leitung16/pruefung372/Efeu-Nah.jpg` Bild 012, `Stufen.jpg` 004/020/032/043, linke Spalte 336, rechte 359. | Helle Gassen zwischen oberen Ranken. Die rechte Schadstelle springt separat. Wand, Fenster, Stufenschwellen und Putz bleiben unangetastet. Nach `.cache/bilder/D1721/leitung16/pruefung372/vergleich359.json` ist 004 rein Mittel, 012 hat schon 2,57 % Nahanteil, 032 hat 88,52 %. 043 schneidet die Traufe ab, daher 039 als reine Nahstufe. |

**Auswahl und Kosten.** Ganze Seitentriebe nach zusätzlicher Streifenfläche
pro Dreieck in der schwächeren Stufe, zuerst y 133–171, dann bis 218.
Jeden Zwischenstand mit Holz, Haftung und reduzierten Blättern nachrechnen.
Nur positive Nettogewinne in beiden Bereichen und Stufen gegenüber 336.
Vorrang für mehr zusammenhängende Blattfläche in beiden Stufen
(Summe der quadrierten belegten Streifenbreiten im Keil).
Unter der Bank keine weiteren Spender gegenüber 336. Kein Beweis eines
Optimums. Prüfung 372, `Export.log` 38.107/8.889/292 Dreiecke.
Pro Nah- und Mittelnetz 56 zusätzliche Dreiecke aus der Mittelreserve,
unveränderte Grenzen 38.579/8.945/292 und 3/3/2 Aufrufe.
Packprobe gegen 326 und 336 einschließlich Putzauge und Binnenlücken.

**Korrespondierende Ausschnitte.** [Auswertung](../mess/efeudach375.mjs)
auf dem Raster x 232–376, y 133–218, halboffen. Wand x 232/462 auf
0/6,2153 m, y 134/218 auf 6,48/4,195 m. Foto entlang der Traufe von
(232,130) bis (462,135) linear korrigiert, an der Bank keine Korrektur.
Kontrolle OG-Rahmen (325,168) und (375,218). Für die Spielbilder Wandpunkte
über Hausmatrix, Blickziel und aufgezeichnete Kamera projizieren.
Unabhängige Kontrolle in den Tafeln an Traufe links/rechts und Rahmen
links oben/rechts unten, Ursprung links oben, je Paar in px.

| Tafel | Traufe | Rahmen | Originalausschnitt nach `.cache/bilder/D1721/leitung16/pruefung372/fenster.cjs` |
|---|---|---|---|
| 012 | (93,154) (526,153) | (262,225) (351,314) | (890,486) 522 × 551, Kopf 40, Spaltenversatz 608 |
| 032 | (67,1018) (407,1013) | (200,1071) (269,1138) | (793,382) 725 × 648, Kopf bis y 964, Spaltenversatz 472 |

Ablesung etwa ±2 Tafelpixel, im Foto etwa ±54 mm auf der Wand.
Achsabweichung am OG bis rund 3,3 Vorlagenpixel wie 348. Tiefenparallaxe,
Traufvorsprung, JPEG und Belichtung kommen hinzu. `abweichungBildPx`
meldet Residuen im Original. Keine garantierte Fehlergrenze für einzelne
Blätter. Je Bild Auswertung der Hülle 307 ohne Auge, links nach rechts
Vorlage, 336, 359, 375. Weiß für Putz, Grün für Laub, Ocker für Widerspruch
zwischen Helligkeit und Grünanteil, Grau außerhalb. Eichfelder 8 × 8 um
(247,188) und (304,186), im Laub die dunklere Hälfte wegen der Putzstreifen.
Median je Merkmal aus Foto bzw. 336 für alle
Spielvarianten. `putzMin/Max` zählen widersprüchliche Pixel einmal ohne und
einmal mit Putz. Das ist eine Klassifikationsspanne, kein Konfidenzintervall.
`zusammen` ist der Anteil der größten vierfach verbundenen Laubkomponente
an der Hülle, `rechtsPx` deren rechter Rand je Zeile. Neun Versätze um
0 und ±2 px zur Empfindlichkeit. Bei unklarer Trennung Masken am Bild
prüfen. Die 43,89 % aus 372 beschreiben geometrische Streifen, keinen
fotografischen Putzanteil.

**Seriell durch die Leitung** mit M1-Sperre, vorhandenen Sätzen 312/326/336
und neuen Pfaden. Bei fehlender Packung oder abweichender Kamera anhalten.

```sh
set -eC
K=/Users/Flo/brachland-sicherung/codex/leitung16
P="$K/pruefung350/profil348.json"
BAU=.cache/bau375
test ! -e "$BAU"
git diff --check
npx tsc --noEmit
BLATTPROFIL326="$P" python3 -B tests/siedlung.test.py Efeudach375 Efeupolster359 Trieblage348 Laubgruppen336 Blattdeckung326 Blattkarte312
python3 -B tools/hausbau/reihenspiel.py --efeudach375 "$P" --ziel .cache/efeudach375 > .cache/belegung375.log
REIHENPROBE=.cache/efeudach375 REIHENFASSUNG=blattkarte312 node --import tsx --test-name-pattern='Reihenende 1018' tests/hausblatt.test.ts
node --import tsx tools/mess/blattferne321.mjs --efeudach375 "$K/pruefung333/neu" "$K/pruefung333/vergleich336.json" > .cache/ecke375.json
python3 scripts/check_index.py --strict
python3 scripts/check_ledger_ids.py
npm run build -- --outDir "$BAU"
M1_SPERRE=1 node tools/mess/blattkarte312.mjs "$BAU" .cache/fahrt375-alt laubgruppen336 "$K/pruefung333/neu"
M1_SPERRE=1 node tools/mess/blattkarte312.mjs "$BAU" .cache/fahrt375-neu efeudach375 .cache/fahrt375-alt
node tools/mess/efeudach375.mjs "$K" .cache/fahrt375-alt .cache/fahrt375-neu .cache/ecke375
```

## D1721 · Reihenbau 1018

Stand 30.12.2026. Nur `?musterhaus=2&reihenende=1` im Œntal.
Die früheren Befehle mit Versuchsnamen weiter oben beschreiben historische Läufe.
Für die Leitung aus dem Stamm dieser Arbeitskopie, ohne Blender und ohne Profildatei

```sh
python3 -B tools/hausbau/reihenspiel.py
node --import tsx --test-name-pattern='Reihenende 1018' tests/hausblatt.test.ts
node --import tsx tests/reihengarten.test.ts
```

Der erste Befehl ersetzt in `public/hausbau/` nur `reihe-1018.json`,
`reihe-1018-r8-nah.glb`, `reihe-1018-r8-mittel.glb` und `reihe-1018-r8-fern.glb`.
Alternativ schreibt `--ziel .cache/D1721-reihenbau` in ein **neues** Verzeichnis.
Die beiden Node-Proben akzeptieren dafür jeweils `REIHENPROBE=.cache/D1721-reihenbau`
vor dem Befehl. Die GLB enthalten die Zuordnung zum Hausblatt. Der Lader
weist einen gemischten Satz zurück. Ohne Schalter bleibt der Ortsbestand aktiv.

### Helligkeit der mitgegebenen Bilder

[Auswertung](../mess/reihenlicht.mjs) mit den drei unveränderten Dateien in der
Reihenfolge der Aufgabe. Die Rechtecke stehen im Skript in Originalpixeln ab links oben.

```sh
node tools/mess/reihenlicht.mjs reihe-gross1-paar.jpg reihe-gross1-foerster.jpg siedlung-1.png
```

Median von Y je Ausschnitt. Erst sRGB kanalweise linearisieren, dann
0,2126 R + 0,7152 G + 0,0722 B. Licht und Schatten sind Bildbereiche.
Die Vorlagen belegen weder einfallende Strahlung noch Albedo. Gegenübergestellt
sind jeweils dieselben Bauteilarten, keine registrierten Pixel. Bei der
Förstervorlage liegt Glas vor dem Raum. In der Mitte fehlt ein Efeuausschnitt.
Das Holz der Spielansicht 1018 ist der schmale Türbereich mit sichtbarem Innenraum.

| Bild | Putz hell | Putz beschattet | Holz | Fenster | Efeu | Boden |
|---|---:|---:|---:|---:|---:|---:|
| 1 Spiel 421 | 0,3112 | 0,1870 | 0,0297 | 0,0190 | 0,0342 | 0,1043 |
| 1 Spiel 436 | 0,3112 | 0,1870 | 0,0292 | 0,0190 | 0,0384 | 0,1124 |
| 1 Ziel unten | 0,3424 | 0,1046 | 0,0771 | 0,0008 | 0,0372 | 0,0503 |
| 2 Förster links | 0,6380 | 0,2297 | 0,2056 | 0,0037 | 0,0346 | 0,2321 |
| 2 Förster Mitte | 0,6546 | 0,2445 | 0,2217 | 0,0064 | – | 0,3103 |
| 2 Förster Ziel | 0,3595 | 0,0352 | 0,0520 | 0,0528 | 0,0496 | 0,0895 |
| 3 Siedlung rechts | 0,2385 | 0,0351 | 0,0329 | 0,0081 | 0,0281 | 0,0648 |

Der Quotient aus hellem und beschattetem Putz liegt für 1018 in Bild 1 bei
1,66 im Spiel und 3,27 im Ziel. Nur für 1018 entfällt der Lichtzuschlag des
Försterhofs auf Wand und Boden. Belichtung und Lichtquellen bleiben gleich.

### Befund nach fünfzig Jahren und Übertragung

Die Bilder sind Anschauung von Flo, keine Spieltexturen. Nach
der externen Vorgabe „leitung16/verfall390/WELT_NACH_50_JAHREN.md“, Zeile zum verlassenen Reihenende,
bleibt der Zugang benutzbar. Entwurf für 1018 nach dem rechten Haus in Bild 3 und
den vorhandenen Funden im Spiel. Erreichbare Fensterflügel und Glas fehlen an
zwei Stöcken, eine Bergung ist möglich. Bruch oder Ausbau und der Verbleib der
Teile sind unbelegt. Der dritte Stock mit Glas, die angeschlagene Tür, die
Entwässerung und die schweren Mauerteile sitzen noch am Bau. Die Nutzung des
Pfades erklärt den freien Antritt. Für Pflege des Gartens gibt es keinen Beleg.
Regal, Werkzeugkasten und Eimer bleiben an ihren Spielorten. Keine neue Beute.

| Vorlage und Maßstab | Übertragung und Abweichung |
|---|---|
| Bild 1 Traufschatten und leere Öffnungen, Bild 2 Holz, Vorgaben Flo für lineares Y | [Reihenlicht](../../content/hausblaetter/zuschnitte/reihenlicht-1018.json) und [Oberfläche](../../src/world/hausoberflaeche.ts) begrenzen trockenen Kalk auf 0,35–0,55 und Holz auf 0,08–0,20. Bezugsmediane der lokalen haus6-Karten in linearem Y, Kalk 0,234, Holz je Streifenpaar rund 0,062 / 0,080 / 0,150. Modellkurve Y/(Y+Median) erhält die Rangfolge der Scanwerte. Blattfarben nach Auftrag, Y 0,051 und 0,099. Die Schattenkarte folgt der Sonne. [Packer](packen.mjs) berechnet zusätzlich 16 kosinusgewichtete Strahlen bis zur Zimmertiefe 3,54 m je Ecke, Blattmitte und Frontprobe. 256² Proben für beide Geschosse zusammen, 2 mm Eigenabstand wie Runde 7. Statische diffuse Näherung, innen 8 % gemäß bisheriger Stubenannahme. |
| Bild 1 unten, Bild 3 rechtes Haus und Förster-Teilesatz, [Grundriss und Achsen](../../content/hausblaetter/zuschnitte/siedlung-1018.json) | [Hauskörper](siedlung.py) mit 160 mm Rücksprung für 140 mm Mindesttiefe plus 20 mm Putzwelle. Rechts sechs Gläser à 4 mm und ein Rest Leinen. Sonst an der Front leere Stöcke mit Kloben. Die sieben Bretter stehen 90° nach innen geöffnet, damit der Durchgang von 0,94 m frei bleibt. Tritt und Schwelle schließen an die Dielen an. |
| Bild 3 rechts, Schadensfeld x 3,77–5,86 m und Höhe 2,76–6,13 m aus dem Hausblatt. Runde 7 und 8 in a94232a9 und 5ee730ae | [Südwand](reihenbruch.py) schneidet beide Stufen in die gesamte Haut. Grobe Schadensgrenze aus dem Bild, Feinumriss und Unterputzhöhe aus damaged_plaster mit 1,85 m Kantenmaß. Deckschicht 8 mm, darunter bis zum Ziegel 18 mm. Ziegel und Fuge nach der Höhe von red_brick_plaster_patch_02 bei 1,64 m, insgesamt 26,4–40 mm tief. Drei unskalierte Scanumrisse am Boden sind Überreste, keine vollständige Schuttbilanz. |
| Bild 1 unten links, Bild 3 um x 1140 und rechts der Tür, [Traufzuschnitt](../../content/hausblaetter/zuschnitte/trauflaub-1018.json), D358 FORM und Gliedlänge 30 mm | [Wandefeu](wandefeu.py) übernimmt Holzpunkte aus ranklaub303 und Blattfächer aus dem Bestand. 8.628 Spreiten, davon 347 junge, 41 oder 70 mm lang, 34–188 mm vor der Wand. Die gefaltete Geometrie hängt am Ansatz, ohne eigenen Blattstiel und ohne Windsimulation. Ein Instanznetz aus der Nahdatei bleibt über beide Übergänge erhalten. |
| Bild 1 unten Hauskanten x 394/800, Tür x 602, 53 px bis Bank. Bild 3 Unterwuchs, [Siedlungsrand](siedlungsrand.py) und D358 | [Plan](../../content/hausblaetter/zuschnitte/reihengarten-1018.json) und [Garten](../../src/world/reihengarten.ts) übertragen gestaffelte Höhen, Tiefen und Kronen. 5 Moorbirken, 8 Jungbuchen, 39 Hartriegel, 2.920 Horste, 4.412 Bodenblätter samt Streu. Vordergrundbirke in Hausmetern (1,5 / 9,6), freier Pfad 1,05 m. Stammhüllen folgen den Netzquerschnitten, niedrige Wurzeln bleiben begehbar. Die Birke teilt die Rindenkarte der Buche. Bodenlaub statisch, ohne sichtbare Ausläufer. Kraut und Bodenlaub empfangen Schatten ohne eigenen Schattenwurf. |
| Bild 3 rechte Dachkante, Pfannenraster im Hausblatt, D361 Buchenblatt und [Maßstab](../../content/massstab.json) | Bruchpfanne nach roof_tiles_14, Moos und Lücken in der Deckung. Die Vorderkante behält einzelne Pfannen. Ablagerung je bemooster Traufpfanne als Modellannahme. Buchenblatt mit 75 mm Bezugsmaß auf der geneigten Rinnensohle. Keine Simulation des Wassertransports. |

Die [Herkunftsliste](../../assets/HERKUNFT.md) belegt freie Verwendung und Bearbeitung im Spiel.
Poly Haven CC0 für Kalk und Bruch (Amal Kumar), Holz (Rob Tuytel, Dimitrios Savva,
Rico Cilliers), Dach und rocks_ground_01 (Rob Tuytel), Rinde (Charlotte Baglioni)
und red_brick_plaster_patch_02 (Abschnitt Dorfscans, Einzelurheber lokal nicht
ausgewiesen). Die bestehenden D272- und D282-Karten sind dort mit Urhebern erfasst.
Efeu D358 und Hartriegel D543 sind BRACHLAND-Eigenarbeit, CC0. Baumformen und
Wiesenbestand kommen aus dem Spiel. Die Lage folgt dem vorhandenen Œntal-Ring
aus OpenStreetMap und dem LoD2-Gebäude der Bayerischen Vermessungsverwaltung.

### Packung, Grenzen und Abnahme

Die drei Meshopt-GLB umfassen 1.820.928 Byte. Vier Aufrufe im Farbpass je
Stufe einschließlich der Blattinstanz. 136.224 / 108.592 / 108.592 Dreiecke,
gemeinsam bei Nah/Mittel 158.536. Die beiden entfernteren Stufen verwenden
dieselbe Detaildichte, damit Schaden, offene Zimmer und Bewuchs erhalten bleiben.
Der Garten hat 108.180 Dreiecke in fünf Instanznetzen, dazu drei
Schattenzeichnungen. Keine neue Bilddatei. Die Frontsicht belegt 65.536 Byte
als R8-Karte vor Base64. Zahlen aus Bau und Lader, keine GPU-Zähler.

Aus dem Spiel entfernt sind die Adresszweige 312, 326, 336, 348, 359 und 375.
Der Spielbau akzeptiert nur noch den Zielordner. Die alten Python-Zuschnitte
bleiben von den historischen Tests referenziert. Die Durchsicht von src, tools,
package.json und tests ergab keinen aktiven Aufrufer für die Messskripte
`tools/mess/blattkarte312.mjs`, `tools/mess/blattferne321.mjs`,
`tools/mess/efeudach375.mjs` oder die Patches `hauswald392.patch`,
`laubtiefe395.patch`, „tests/vorlagen/laubmasse398.patch“,
„tests/vorlagen/laubreserve408.patch“, `efeuflaeche421.patch` und
`efeulicht436.patch`. Die vorhandenen Dateien bleiben gemäß Löschverbot erhalten.

Für die Abnahme mit identischer Ladezeit und am selben Ort vor und nach dem Export

```text
?held=1&region=oental&musterhaus=2&reihenende=1&kamera=1331.5,37.14,-230.4,1367,37,-255&fov=50&absetzen=1335,-233,0&wetter=0&zeit=.4
```

Mit WASD zum Tritt gehen, Q/E drehen, T/G neigen, F3 für Messwerte.
Beide Übergänge bei 15–25 m Wandabstand und 100–140 m ab Hausmitte filmen.
Bilder, Sonnenlauf an Traufe, Rohr und Vordach, Durchgang mit Figur,
Verdeckung im Wind und Bildzeit prüft die Leitung auf dem M1.

### Runde 2 des Umbaus von 1018 am 30.12.2026

Der Befehl [oben](#d1721--reihenbau-1018) bleibt gleich. Der folgende Stand
ersetzt die Lichtkurve, die Blätter und die Stückzahlen von Runde 1.
Die Leitung hat Bild 1 Mitte und Bild 2 verworfen. Bild 3 ist die Anschauung
für die Übertragung, keine physikalische Messung und kein Spielasset.

**Nach 50 Jahren.** Die externe Datei „codex/leitung16/verfall390/WELT_NACH_50_JAHREN.md“
fehlt im Arbeitsordner. Die lokale Wiedergabe der Zeile zum Reihenende steht
[oben](#befund-nach-fünfzig-jahren-und-übertragung) und in „laubtiefe395.patch“
ab Zeile 317 sowie „efeulicht436.patch“ ab Zeile 123. Die Mauer trägt weiter das
Dach und die Hafttriebe. An der Entwässerung bleibt das Mauerwerk unter dem
abgeplatzten Putz stehen, Reststücke liegen am Fuß. Am linken und oberen
Frontfenster fehlen Flügel und Glas. Ob jemand sie geborgen oder wiederverwendet
hat, ist unbekannt. Der rechte Stock schützt die verbliebenen Scheiben.
Tür und Vordach hängen weiter an ihren Beschlägen und Stützen. Der genutzte
Zugang zum Flur bleibt frei. Im Vorgarten ist kein Schnitt belegt, daher
stehen Gehölze zwischen den Häusern, Kraut am Sockel und Efeu bis zur Traufe.
Keine weiteren Entnahmen oder neue Nutzung unterstellt.

| Fundstelle und übernommenes Merkmal | Umsetzung und Grenzen |
|---|---|
| Bild 1 Mitte, Bild 2 an der Trennwand zu 1017. Freier Schatten am Nachbarn, [Ortsmaterial](../../src/world/hausmaterial.ts) DORFLICHT, [Kalkanstrich](../../src/scenes/Dorfputz.ts), [Hausfarbe](../../src/world/terrain.ts) am Ring 1017 | [Licht](../../src/world/hauslicht.ts) und [Oberfläche](../../src/world/hausoberflaeche.ts) verwenden den Rückwurf (0,132 / 0,118 / 0,10) von 1017 mit Tagesgang, 45 % Mindestanteil des diffusen Umgebungslichts und begrenzter Verdeckung der Spiegelung. Die freie Fläche erreicht ab 95 % gebackener Sicht volle Beleuchtung. Bei Tageslicht Vergleich im [Rechentest](../../tests/hausblatt.test.ts) für beide mittleren Scanwerte, drei Verfallsstufen und beide Enden des Entfernungsbands. Größte relative Y-Abweichung 13,44 %, Farbabweichung als größte relative Differenz je RGB-Kanal geteilt durch Y 2,84 % aufgerundet. Vereinfachte Lambert-Rechnung mit AgX ohne Ortsfeld, Relief, Nebel oder Glanz. |
| Bild 1 links und Bild 3 am rechten Haus. Flecken, lotrechte Läufe und grüner Sockel. Kalkscan haus6 mit 1,80 m Kantenmaß, [Farbwerte](../../content/hausblaetter/zuschnitte/reihenlicht-1018.json) | Mittelwert aller linearisierten Texel (0,24421 / 0,22443 / 0,18478) auf (0,410 / 0,368 / 0,286) versetzt. Kein Kompressor am Putz. Mittelton als Näherung an die Dorfwand. Ablauf an beiden Geschossen und unter der Traufe, grüne Anteile aus Sockelhöhe und Scanrelief wie im Dorfputz. Feuchteverteilung statisch. |
| Bild 3, rechte Traufe, Rohr und Fensterkante. Zwei Umrisse im Bildrahmen x 1320–1432, y 350–523 px | [Schnitt](reihenbruch.py) auf x 3,77–5,94 m und Höhe 2,76–6,595 m. Untere Ecke neben den Stock versetzt. Dieselben räumlichen Bruchkanten in allen Stufen. Gemeinsames Nennraster 80 mm, im Ziegelinneren nah/mittel/fern 10/40/80 mm, unversehrte Flächen fern gröber. Schichten, Fugen und Brocken nach den Scans der ersten Runde. |
| Bild 3, Blattmasse links und am Rohr, [Traufholz](../../content/hausblaetter/zuschnitte/trauflaub-1018.json), rechte Eckgabel aus [Siedlung](../../content/hausblaetter/zuschnitte/siedlung-1018.json). D358 und D320 vor Ort geprüft | [Bau](wandefeu.py) und [Einbau](../../src/scenes/Hausmodell.tsx) mit 68 D358-Ausschnitten am Holz in einer Lage. Je 0,75 m aus dem 1-m-Feld, in 16 Streifen am Alpharand zugeschnitten. Statt 38,25 m² Rechtecken bleiben 21,94 m² vor dem Alphatest. Der [Test](../../tests/wandefeu.test.py) zählt bei 256² über die Front im linken 2-m-Streifen 12.750 von 20.992 Proben einschließlich Fensterfläche, 60,74 %, ohne Fenster 69,71 %. Einzelne kleinere und seitlich gedrehte Blätter im gebackenen Hintergrund bleiben. Davor 1.163 Blattkörper, 50–87,6 mm, Neigung nach außen und Fall nach unten, 136 junge Spitzen. Keine separate Windbewegung am Wandefeu. |
| Bild 1 Mitte, schwarze Triebe. Efeukarten D358, Durchlicht D1088 und [Dorflaub](../../src/scenes/Dorflaub.ts) | Vorher dämpfte der Grünkanal die diffuse Umgebung und die Schattenkarte die direkte Sonne. Die beiden Faktoren trafen unterschiedliche Lichtwege. Die Blattnormale ergibt sich beidseitig aus der Fläche. Jetzt entfällt der Instanzfaktor, 30 % Gegenlicht wie D1701 und der diffuse Durchlass wie D1088 folgen der Schattenprobe. Das Putzfeld übernimmt die stärkere Verdeckung von Holz oder Kartenprojektion. Rechenprobe für Altlaub, Junglaub und mittlere Kartenfarbe ergibt linear Y 0,064 / 0,095 / 0,069. Einzelne Texel und die Beleuchtung vor Ort weichen ab. |
| Bild 3, seitliche Birken, Vorlage [Siedlungsrand](siedlungsrand.py), Vorgabe 12–25 cm und 25 m | [Gartenplan](../../content/hausblaetter/zuschnitte/reihengarten-1018.json) und [Instanzen](../../src/world/reihengarten.ts). Birke von (1,5 / 9,6) nach (8 / 9) m an die Stelle einer Jungbuche. Fünf Moorbirken mit 22 cm Brusthöhendurchmesser als Setzung, sieben Jungbuchen. Stammhüllen mit skaliert. Rinde D364 in 1,8 × 3,6 m mit dunklem Fuß. Vorhandener Rindenscan der Buche als Ersatz, keine Aufnahme einer Birke. D367 ab 20 bis 25 m je Stamm, acht Ansichten. Nur Stammringe und die größere Hälfte der Kronendreiecke im Sonnenpass. |
| Bild 2 am Zugang und Bild 3 von der Waldkante bis ans Fenster. Höhenvorgabe Flo 30–90 cm | [Saum](../../src/world/haussaum.ts) und Garten. Zehn Brennnesselhorste 60–90 cm, 20 Brombeeren 30–60 cm, acht Farnplätze, 39 Hartriegel, Bodenefeu, Halme 32–68 cm. Brombeere aus D366 anstelle der Blüten. Statische Bodenblätter, Nahblende von Bodenefeu und Nesseln 15–25 m ab Hausmitte. Der freie Tritt und der Durchgang bestimmen die Pflanzgrenzen. |
| Bild 3, geringe Restzeichnung in den Öffnungen, Grundriss C6 und vorhandene 8 % Stubenlicht | Der Beitrag der nächsten Öffnung folgt ihrer lichten Fläche A und dem Abstand r in Metern. Näherung A/(A+πr²) mit Einfallskosinus, zum Raumabschluss auslaufend. Setzung für diffuse Himmelsstrahlung auf Boden und Laibung. Keine künstliche Leuchte, keine Mehrfachreflexion oder vollständige Raumstrahlverfolgung. |

**Herkunft und Nutzung.** Es gelten die [Herkunftsnachweise](../../assets/HERKUNFT.md)
und die Urheber der ersten Runde. Die vorhandenen Karten, Modelle und Scans dürfen
im Spiel bearbeitet und ausgeliefert werden. D358, D366 und D367 sind BRACHLAND,
CC0. D320 „hof-efeu-farbe“ ist eigenes mit ImageGen erstelltes Projektmaterial.
Eine fotografierte Efeukarte ist im Register nicht nachgewiesen. D364
„chinese_hackberry_bark“ von Charlotte Baglioni, D229 „fern_02“ von Rob Tuytel
und Rico Cilliers sowie D747 „nettle_plant“ aus Poly Haven, Aufbereitung BRACHLAND,
sind CC0. Einzelurheber des Brennnesselscans lokal nicht ausgewiesen. Keine
externen Daten hinzugefügt.

**Geometrie und Prüfung.** Meshopt und Quantisierung mit demselben Ausgabebefehl.
Die drei GLB umfassen 1.356.320 Byte. Einschließlich der nur einmal in der
Nahdatei gespeicherten Wandkarten und der bis Mittel sichtbaren Einzelblätter
57.200 / 30.868 / 14.340 Dreiecke und 5 / 5 / 4 Aufrufe im Farbpass.
Ein zusätzlicher Aufruf für den separaten Alphaausschnitt mit eigener Tiefe.
Garten nah separat 109.192 Dreiecke ohne Weltfarne, Sonnenpass 11.148.
Keine Messung am Grafikgerät.

**Prüfweg am M1.** Adresse oben um `&pixel=1.5` ergänzen. Weit mit
`kamera=1318,39,-221,1367,37,-255`. Vergleich bei `zeit=.4` am ersten Tag.
Der Kosinus zur äußeren Wandnormalen beträgt −0,437, die Front liegt im
Eigenschatten. Verschieben der Bäume kann dort kein direktes Sonnenlicht erzeugen.
Zusätzlich bei `zeit=.6` prüfen. Bei +0,668 sind gegen die vereinfachten,
unbewegten Baumkronen allein 739 von 1.024 Strahlen frei. Die Probe enthält
weder Dach noch fremde Schatten. Für die Abnahme beide Häuser im selben
Schatten vergleichen, Öffnungen und Laub ansehen und die Stufen in Bewegung
prüfen. Vorgaben für p95 an der Zielkamera 20 ms, aus Abstand 25 ms.

### D1721 · Bestandsabgleich mit Siedlung 14

Maßgeblich ist Bild 2 des Auftrags, `.cache/hausbau/blume14/vorlage.png` aus `codex/siedlung14`
am Stand `281296d2`. Bild 1 zeigt die Abweichung im alten Nahblick, Bild 3
(`siedlung-1.png`) die Gestaltungsreferenz. Alle drei dienen nur der Anschauung.
Die Maße stammen aus dem Bauprogramm und den Ortsdaten. Die Tabelle gibt den
Zustand **vor** der Spielquantisierung wieder. Quelle ist dort `siedlung.py`,
`lese()`, `baue(b,0)` und `bilder()`, ausgelesen durch [vorlage.py](vorlage.py).
Das sind die 37 Hausobjekte der Kamera `vorlage`, ohne Pflanzen des Umfelds,
Kamera und Licht. Jede Zeile zählt ein Objekt. Der erste Index ist der
Blender-Objektindex, der zweite das erste Objekt mit diesem Netz. Orte sind
Objektursprünge in Blender-Metern (X, Y, Z), auf Millimeter gerundet.
Werkstoffnamen verweisen auf die Karten unter der Tabelle.

Runde 2 verwendet [siedlung.py](siedlung.py) mit `reihenbau`, [reihenbruch.py](reihenbruch.py),
[wandefeu.py](wandefeu.py) und [spiel.py](spiel.py). Im gepackten
`reihe-1018-r8-nah.glb` sind die Bauteile zusammengelegt. Das Netz `fest`
hat 32.555, `kalk` 10.895, `glas` 48, `Efeukarten` 2.072 und `Wandefeu`
1.163 × 10 Dreiecke, zusammen 57.200. Einzelobjektgrenzen sind dort verloren.
Die Spalte rechts ordnet deshalb die Bauteile über den Zuschnitt zu.
„Stock“ meint jeweils das Fenster mit Bank und Anschlag. Alle Stöcke der
Quelle sitzen 105 mm zurück, die der Runde 2 um 160 mm. Voll verglaste
Stöcke haben in der Quelle zwei Felder, in Runde 2 sechs.

| Objekt / Netz | Teil | Werkstoffe | Ursprung in m | Dreiecke | Gegenstück und Unterschied in Runde 2 |
|---|---|---|---|---:|---|
| 0 / 0 | Mauer | kalk, putz | 0,000 / -6,099 / 0,000 | 1.342 | Front mit eingebautem Scanbruch und anderer Kontur |
| 1 / 1 | Fenster | brett, dunkel, nagelfluh | 1,150 / -6,099 / 0,880 | 196 | Stock links EG, weiter innen |
| 2 / 2 | Fensterrest | brett, eisen, glas | 1,150 / -6,099 / 0,880 | 196 | Nur Kloben, Gegenflügel mit drei Scheiben und offener Rahmen fehlen |
| 3 / 3 | Haustuer | brett, eisen, holz, nagelfluh, rost | 3,100 / -6,099 / 0,000 | 1.140 | Offenes separates Türblatt statt geschlossener Bohlen, tiefere Zarge, längere Schwelle |
| 4 / 4 | Fenster | dunkel, fensterholz, glas, nagelfluh | 5,050 / -6,099 / 0,880 | 248 | Stock rechts EG, sechs Felder |
| 5 / 5 | Fensterrest | altleinen, eisen | 5,050 / -6,099 / 0,880 | 84 | Ein statt zwei Vorhänge |
| 6 / 1 | Fenster | brett, dunkel, nagelfluh | 3,100 / -6,099 / 4,195 | 196 | Stock oben, weiter innen |
| 7 / 7 | Fensterrest | altleinen, brett, eisen, glas | 3,100 / -6,099 / 4,195 | 260 | Nur Kloben, Gegenflügel, Restflügel und Leinen fehlen |
| 8 / 8 | Putzbruch | bruchkante, kalk, putz, unterputz, ziegelkern | 0,000 / -6,099 / 0,000 | 2.306 | In Front integriert, anderer Rand, Ziegelfugen im Netz |
| 9 / 9 | Putzstück | bruchkante, putz, unterputz | 4,120 / -6,239 / 0,000 | 8 | Schuttstück am gleichen Ort aus dem Scan statt dreieckiger Kalkscherbe |
| 10 / 10 | Putzstück | bruchkante, putz, unterputz | 4,300 / -6,339 / 0,000 | 8 | Zweites Scanfragment |
| 11 / 11 | Putzstück | bruchkante, putz, unterputz | 4,190 / -6,479 / 0,000 | 8 | Drittes Scanfragment |
| 12 / 12 | Mauer | kalk, putz | 6,215 / -5,649 / 0,000 | 944 | Giebelwand durchgehend am Bruch |
| 13 / 4 | Fenster | dunkel, fensterholz, glas, nagelfluh | 6,215 / -3,699 / 0,880 | 248 | Giebelstock vorne EG, sechs Felder |
| 14 / 14 | Fensterrest | altleinen, eisen | 6,215 / -3,699 / 0,880 | 84 | Vorhang und Stange weiter innen |
| 15 / 1 | Fenster | brett, dunkel, nagelfluh | 6,215 / 0,001 / 0,880 | 196 | Giebelstock Mitte EG, weiter innen |
| 16 / 4 | Fenster | dunkel, fensterholz, glas, nagelfluh | 6,215 / 3,701 / 0,880 | 248 | Giebelstock hinten EG, sechs Felder |
| 17 / 14 | Fensterrest | altleinen, eisen | 6,215 / 3,701 / 0,880 | 84 | Vorhang und Stange weiter innen |
| 18 / 1 | Fenster | brett, dunkel, nagelfluh | 6,215 / -3,699 / 4,195 | 196 | Giebelstock vorne OG, weiter innen |
| 19 / 4 | Fenster | dunkel, fensterholz, glas, nagelfluh | 6,215 / 0,001 / 4,195 | 248 | Giebelstock Mitte OG, sechs Felder |
| 20 / 20 | Fensterrest | altleinen, eisen | 6,215 / 0,001 / 4,195 | 84 | Vorhang und Stange weiter innen |
| 21 / 1 | Fenster | brett, dunkel, nagelfluh | 6,215 / 3,701 / 4,195 | 196 | Giebelstock hinten OG, weiter innen |
| 22 / 22 | Fensterrest | altleinen, brett, eisen | 6,215 / 3,701 / 4,195 | 152 | Seitlicher Restflügel und Leinen weiter innen |
| 23 / 23 | Giebelbruch | bruchkante, kalk, putz, unterputz, ziegelkern | 6,215 / -5,649 / 0,000 | 2.306 | Kein Einsatz am Giebel |
| 24 / 24 | Mauer | kalk, putz | 6,215 / 6,099 / 0,000 | 452 | Rückwand mit gleichen Fensterachsen |
| 25 / 1 | Fenster | brett, dunkel, nagelfluh | 5,065 / 6,099 / 0,880 | 196 | Rückstock EG, weiter innen |
| 26 / 1 | Fenster | brett, dunkel, nagelfluh | 1,165 / 6,099 / 0,880 | 196 | Rückstock EG, weiter innen |
| 27 / 1 | Fenster | brett, dunkel, nagelfluh | 5,065 / 6,099 / 4,195 | 196 | Rückstock OG, weiter innen |
| 28 / 1 | Fenster | brett, dunkel, nagelfluh | 1,165 / 6,099 / 4,195 | 196 | Rückstock OG, weiter innen |
| 29 / 29 | Mauer | kalk, putz | 0,000 / 5,649 / 0,000 | 1.422 | Brandwand mit gleichem Umriss |
| 30 / 30 | Satteldach | brett, eisen, hirn, holz, moos, putz, ziegel, zink | 0,000 / 0,000 / 0,000 | 8.525 | Abweichende untere Pfannenreihe und zusätzliches Rinnenlaub |
| 31 / 31 | Vordach | holz, moos, ziegel | 3,100 / -6,099 / 0,000 | 122 | Tragbohlen und Konsolen hier statt im Türobjekt |
| 32 / 32 | Geschossdecken | brett, holz | 0,000 / 0,000 / 0,000 | 1.416 | Gleiche Dielen und Balken, anderes Holzmaterial |
| 33 / 33 | Raumgruppe | innenkalk | 0,000 / 0,000 / 0,000 | 120 | Gleiche Raumteilung, Kalk statt Innenkalk |
| 34 / 34 | Efeu | efeu, rinde | 0,000 / -6,099 / 0,000 | 10.500 | Anderes Gerüst, Karten und Vorlaub statt 1.354 Spreiten |
| 35 / 35 | Rohrefeu | efeu, rinde | 0,000 / -6,099 / 0,000 | 4.722 | Geänderte Rohrtriebe statt 595 Spreiten |
| 36 / 36 | Seitentriebe | efeu, rinde | 0,000 / -6,099 / 0,000 | 18.304 | Keine eigene Gruppe für diese 2.112 Spreiten |

Zusammen 57.345 Dreiecke. Davon gehören 24.366 zu den 4.061
Sechs-Dreieck-Blättern und 9.160 zum verholzten Gerüst. Der Hauskörper
ohne beide umfasst 23.819 Dreiecke. Die rechnerische Aufteilung in
Haus- und Efeudatei ist 32.979 plus 24.366.

#### Karten, Maßstab und Nutzung

`siedlung.py:siedlungsstoffe` und `bilder` überschreiben Teile von
`stoffe.py:erzeuge` im genannten Stand. Karten unter `public/material`
mit Endung `.webp`. Zahlen zu Farben sind lineare Faktoren bzw. Farben
der Vorlage, keine Messung am Bauwerk. Die Spalte rechts beschreibt
die Grundlage des bisherigen Spielmaterials in [hausoberflaeche.ts](../../src/world/hausoberflaeche.ts)
und [Hausmodell.tsx](../../src/scenes/Hausmodell.tsx).

| Werkstoffe | Blender-Quelle und Maßstab | Runde 2 |
|---|---|---|
| putz, unterputz, bruchkante | `dorf11/worn_plaster_wall-{diff,nor}` 1,80 m, `dorf11/damaged_plaster-{diff,nor,hvr}` 1,85 m. Faktoren (0,63 / 0,53 / 0,398), (0,54 / 0,467 / 0,36), (0,18 / 0,13 / 0,084), Rauheit 0,88. Ocker und grauer Mörtel aus den Höhen- und Ortsgrenzen des Unterputzes | Kalkanstrich und Scanbruch über haus6 mit eigener Helligkeitskorrektur |
| ziegelkern | `dorf11/red_brick_plaster_patch_02-{diff,nor,hvr}` 1,64 m, Faktor (0,71 / 0,48 / 0,41), Rauheit 0,88. Ziegel 26 mm hinter Oberkante, Schichten 8 und 18 mm | Farbkarte desselben Scans mit eigener Geometrie für Fugen |
| kalk, innenkalk | `haus6/{kalk,bruch}-{farbe,relief}` 1,80 und 1,85 m, Rauheit 0,89–0,65. Innen `dorf11/worn_plaster_wall-{diff,nor}` 1,80 m, Rauheit 0,93 | Gemeinsame Kalkrolle |
| brett, fensterholz, holz, hirn | `haus6/holz-{farbe,relief}`, grau 1,50 m, braun 1,80 m. Brett (1,54 / 1,37 / 1,15), Holz (1,28 / 1,03 / 0,82), beim erhaltenen Stock Grauton des Hausblatts × 2,03, Hirn aus Braunton des Hausblatts. Rauheit im Alphakanal des Reliefs | Holzatlas mit eigener Helligkeitskurve und anderer Stockrolle |
| nagelfluh | `biberstein-{farbe,normal}`, 0,74 m, Rauheit 0,88 | Steinausschnitt im Restatlas |
| glas, dunkel, altleinen | Ohne Bildkarte. Glas 4 mm, IOR 1,52, Rauheit 0,011–0,16. Schattenfuge (0,009 / 0,006 / 0,004) bei 0,95. Leinen (0,19 / 0,132 / 0,093) mit 36 % Durchlicht | Je Scheibe nur die äußere Fläche, Schattenfuge und Leinen über Rollen |
| rost, eisen, zink | `dorf-1684-corrugated_iron_02-Diffuse`, UV × 0,51. Metallanteil und Rauheit jeweils 0,42 / 0,69, 0,76 / 0,52 und 0,70 / 0,49 | Rollen des gemeinsamen Festmaterials |
| ziegel, moos | `dorf-1684-roof_tiles_14-Diffuse` und `waldboden-farbe` in Dachachsen mit Faktoren (0,245 / 0,23) und (0,52 / 0,47) je m. Moospolster prozedural. Rauheit 0,88 und 0,94 | Dach aus Restatlas mit eigener Moosrolle |
| rinde, efeu | `rinde-fichte-{farbe,normal}` auf 2 m bei Rauheit 0,92. `hof-efeu-farbe` je Blatt, Faktor (1,20 / 1,54 / 1,15), Rauheit 0,59 und 23 % Durchlicht. Nennmaß 7 cm | D358-Karten, D320 mit eigener Albedo und 30 % Gegenlicht |

[Herkunft und Nutzung](../../assets/HERKUNFT.md) nach D1635, D1720, D364,
D320 und D298. Die von Poly Haven stammenden Scans sind CC0, Bearbeitung
und Weitergabe im Spiel sind gestattet. Amal Kumar erstellte
`damaged_plaster` und `worn_mossy_plasterwall`, Rob Tuytel die grauen Bretter,
Dachpfannen und `forest_leaves_02`, Dimitrios Savva und Rico Cilliers die
braunen Bretter, Dimitrios Savva die Fichtenrinde, Jenelle van Heerden und
Sergej Majboroda das Wellblech. Die Einzelurheber von `worn_plaster_wall`
und `red_brick_plaster_patch_02` sind im lokalen Herkunftsnachweis nicht
aufgeführt. Nagelfluh aus dem Ortsfoto von Edelmauswaldgeist, CC0.
Blattkarte D320 ist eigenes ImageGen-Projektmaterial. Das Haus und die
Netze sind BRACHLAND-Eigenbauten. Grundriss und Höhen folgen den
im [Zuschnitt](../../content/hausblaetter/zuschnitte/siedlung-1018.json)
angegebenen Spielbeständen.

**Befund nach fünfzig Jahren.** Die Vorgabe
WELT_NACH_50_JAHREN.md im Leitungsordner leitung16/verfall390 nennt Unterholz bis an die
Fenster, Hafttriebe bis an die Traufe und einen benutzbaren Zugang.
Die Vorlage lässt an zwei Frontfenstern Glas auf je einer Seite offen.
Ob Scheiben geborgen wurden oder brachen, wer den Weg nutzt und wohin
Material gelangte, ist unbelegt. Die Gegenflügel hängen noch am Stock,
die Tür sitzt in der Zarge, die Traufe auf der tragenden Mauer.
Unter dem Putzverlust liegen Bruchstücke. Verfall am Dach und Wuchs
vom Wald über das Vorfeld bis an den Sockel folgen der Szene.
Der Bildvergleich muss Zugang, Stützen, Bruchkanten, Schatten,
Überwuchs und Blick auf die Figur gemeinsam prüfen.

#### Vergleichskamera und Sonnenbahn

`siedlung.py:start` und `bilder` geben Auge (2,35 / −25,5 / 1,58) m und
Blickpunkt (3,1 / −6,1 / 3,8) m vor. Der [Einbau](../../src/world/hauslage.ts)
dreht (X, Z, −Y) um −1,0907761671 rad um die Spielhochachse und addiert
(1340,999363 / 35,552201 / −238,849464) m. Das mitgelieferte
Bild 2 hat 768 × 511 px. Die mittigen 511 × 511 behalten die volle
Höhe. Aus 39 mm Brennweite und 36 mm Sensorbreite folgen
2 atan(36 × 511 / (2 × 39 × 768)) = 34,14253810° vertikal.
Das Quadrat beschneidet den seitlichen Wald.

`siedlungslicht` nutzt die Richtung (0,69 / −0,91) in der Hausgrundfläche
und die Höhe der Sonnenscheibe in `alps_field_1k.hdr` (Andreas Mischok,
Poly Haven, CC0) bei y = 136,5 von 512. Das ergibt in der Welt
205,325947° Azimut und 42,011719° Höhe. Die [Spielbahn](../../src/world/sonnenlauf.ts)
am Tag 0 kommt der Richtung um 14:03:53 Spielzeit am nächsten.
Der Winkelrest ist 2,466156°. Die HDR-Karte, die Leistung 4,1 und der
Scheibenwinkel 5,3° des Cycles-Lichts werden nicht als globale Spielwerte
übernommen. Für die Leitung mit quadratischem Fenster, F3 für Messwerte.
Die Ortsakte setzt unter `?ziel=reihe&zielkamera=vorlage&musterhaus=2&reihenende=1&held=1&pixel=1.5` folgende Parameter.

```text
?held=1&region=oental&musterhaus=2&reihenende=1&kamera=1319.466453,37.132201,-224.989223,1337.020322,39.352201,-233.282847&fov=34.14253810&absetzen=1317.692481,-224.065629,0&wetter=0&zeit=0.586027276&pixel=1.5
```

Die [Rechenprobe](../../tests/hausblatt.test.ts) vergleicht den gemeinsamen
mit dem vereinigten Flächeninhalt je Maske in Pixelmitten. Die Referenz
stammt aus ungepackten Blender-Koordinaten. Die Gegenprobe projiziert
die quantisierten GLB über Knotentransformationen, ggf. Instanzen und
Hausaufstellung durch die Spielkamera. Die Öffnungen sind die vier
Ausschnitte der Front ohne Rahmen und Füllungen. Der Bruch zählt ab der
ersten Lippe. Haus und Efeu werden getrennt ohne Fremdverdeckung geprüft.
Vor dem Backen ergibt die Probe für die gepackten Einzelblätter
13.207 / 13.207 px (100 %). Für den gesamten Efeu einschließlich
Trieben, Haus, Öffnungen und Bruch steht die gepackte Hausdatei aus.
Das belegt weder Beleuchtung noch Deckung im fertigen Farbbild.
Nach dem Backlauf erzwingt die Leitung die Prüfung aller Masken mit

```sh
REIHENABNAHME=1 node --import tsx --test-name-pattern='Siedlung 14' tests/hausblatt.test.ts
```

#### Umfeld und Gegenstücke

Fundstellen sind die Funktionen in `siedlungsrand.py` am Stand der Ortsakte.
Die Zuordnung jedes einzelnen Ortes steht im [Standortregister](../../content/hausblaetter/zuschnitte/vorlagerand-1018.json).
Ein Eintrag enthält x, z, Fußversatz in Metern, Drehung in rad und Maßstabsfaktor.
Bei Sträuchern kommt die ursprüngliche Artenhöhe hinzu. Plattenpunkte bleiben
vor der Achsenumstellung in X, Y, Z, Blütenorte enthalten x, z und Drehung.
Die Zahlen stammen aus dem Test der Spielnetze. „Frei“ zählt vor der
Fernausdünnung und nach Ausschluss von 128 Standorten auf Grundrissen
und 1.208 auf Wegen. Die Gruppen teilen sich die Netze. Einzelflächen des
Blender-Unterholzes sind in der gespeicherten Szene bereits vereinigt.

| Netz / Funktion | Quelle | Frei | Dreiecke pro Stück im Spiel | Werkstoff / Unterschied zu Runde 2 |
|---|---:|---:|---:|---|
| baum-moorbirke-0-nah / wald | 21 | 11 | 3234 | Spielbaum mit Wind und Rinde, beide Waldstaffeln statt einzelner Randbäume |
| baum-jungmoorbirke-0-nah / wald | 7 | 7 | 1710 | Spielbaum mit Wind und Rinde, beide Waldstaffeln statt einzelner Randbäume |
| baum-jungbuche-0-nah / wald | 18 | 12 | 2040 | Spielbaum mit Wind und Rinde, beide Waldstaffeln statt einzelner Randbäume |
| baum-buche-1-nah / wald | 8 | 4 | 3654 | Spielbaum mit Wind und Rinde, beide Waldstaffeln statt einzelner Randbäume |
| baum-buche-2-nah / wald | 3 | 2 | 4014 | Spielbaum mit Wind und Rinde, beide Waldstaffeln statt einzelner Randbäume |
| bermuda / saum | 2147 | 1986 | 8 | dorf11/wiese-diff, Originalverteilung statt Gartenstreuung |
| mittel1 / saum | 5428 | 5044 | 24 | dorf11/wiese-diff, Originalverteilung statt Gartenstreuung |
| mittel2 / saum | 7462 | 6968 | 24 | dorf11/wiese-diff, Originalverteilung statt Gartenstreuung |
| scharbock / saum | 1075 | 996 | 42 | dorf11/wiese-diff, Originalverteilung statt Gartenstreuung |
| loewenzahn / saum | 153 | 147 | 39 | dorf11/wiese-diff, Originalverteilung statt Gartenstreuung |
| sauerampfer / saum | 583 | 553 | 36 | dorf11/wiese-diff, Originalverteilung statt Gartenstreuung |
| kraut / saum | 674 | 627 | 38 | dorf11/wiese-diff, Originalverteilung statt Gartenstreuung |
| farn_scan_b / saum | 22 | 22 | 2384 | hof-farn-farbe, vier Scans statt Saumplan |
| farn_scan_a / saum | 24 | 24 | 784 | hof-farn-farbe, vier Scans statt Saumplan |
| farn_scan_d / saum | 19 | 19 | 816 | hof-farn-farbe, vier Scans statt Saumplan |
| farn_scan_c / saum | 27 | 27 | 2248 | hof-farn-farbe, vier Scans statt Saumplan |
| strauch2 / gebuesch | 53 | 33 | 864 | Unterholz, jeweilige Spielart statt Brombeersatz |
| strauch1 / gebuesch | 50 | 28 | 408 | Unterholz, jeweilige Spielart statt Brombeersatz |
| strauch4 / gebuesch | 49 | 32 | 510 | Unterholz, jeweilige Spielart statt Brombeersatz |
| strauch0 / gebuesch | 6 | 6 | 88 | Unterholz, jeweilige Spielart statt Brombeersatz |
| strauch6 / gebuesch | 6 | 6 | 50 | Unterholz, jeweilige Spielart statt Brombeersatz |
| strauch7 / gebuesch | 60 | 33 | 220 | Unterholz, jeweilige Spielart statt Brombeersatz |
| strauch3 / gebuesch | 4 | 4 | 88 | Unterholz, jeweilige Spielart statt Brombeersatz |
| strauch8 / gebuesch | 48 | 30 | 462 | Unterholz, jeweilige Spielart statt Brombeersatz |
| strauch5 / gebuesch | 36 | 26 | 864 | Unterholz, jeweilige Spielart statt Brombeersatz |
| totholz_moderstamm / totholz | 3 | 3 | 758 | Moderholz, Ast bzw. Wurzelteller, eigene Standorte |
| totholz_scan_ast / totholz | 4 | 4 | 1239 | Moderholz, Ast bzw. Wurzelteller, eigene Standorte |
| totholz_scan_wurzel / wurzeln | 1 | 1 | 2400 | Moderholz, Ast bzw. Wurzelteller, eigene Standorte |
| totholz_scan_wurzel2 / wurzeln | 1 | 1 | 2399 | Moderholz, Ast bzw. Wurzelteller, eigene Standorte |
| kraut_b_nah / hochstauden | 40 | 40 | 216 | eingebetteter Hofatlas, Gruppen der Vorlage |
| nessel_b_nah / hochstauden | 59 | 59 | 480 | eingebetteter Hofatlas, Gruppen der Vorlage |
| nessel_a_nah / hochstauden | 52 | 52 | 576 | eingebetteter Hofatlas, Gruppen der Vorlage |
| kraut_a_nah / hochstauden | 21 | 21 | 216 | eingebetteter Hofatlas, Gruppen der Vorlage |
| gruen / blueten | 13 | 13 | 3912 | Schafgarbe mit Farbwert aus der Szene, Stängel und Blüten am selben Ort |
| weiss / blueten | 13 | 13 | 2100 | Schafgarbe mit Farbwert aus der Szene, Stängel und Blüten am selben Ort |
| Platten / zugang | 12 | 12 | 32 | Biberstein auf 0,74 m, geneigte Einzelplatten statt Kies |
| Boden / streu | 1 | 0 | 2 | waldboden-farbe und -normal auf 3 m, ebene 110-m-Fläche entfällt zugunsten des Spielgeländes |

[Herkunft](../../assets/HERKUNFT.md) D229, D230, D298, D747 und Dorfscans.
Bäume, Spielsträucher und Schafgarbe sind Projektgeometrie. Die CC0-Scans
von Poly Haven erlauben Bearbeitung und Verwendung im Spiel. Farne stammen
von Rob Tuytel und Rico Cilliers, Moderstamm und Wurzelteller von Rob Tuytel,
Äste von Rico Cilliers. D747 verwendet nettle_plant und weed_plant_02.
Die Einzelurheber des Wiesensatzes und der beiden Hofkräuter sind im
örtlichen Nachweis nicht einzeln genannt. Keine Zielbildpixel im Spiel.

**Einbau und Grenzen.** [Ortskette](../ortkette.sh) und [Szenenexport](../szenenexport.py)
backen den Stand aus der gespeicherten Szene. Keine Reduktion der Hausnetze.
Je Teil eigener Atlas bis 2.048 px, 24 px Rand, Farbe und Rauheit aus
Materialeingängen, Tangentennormalen aus Cycles. D159 liefert Verdeckung
an Punkten und pro Blatt. [Ortslicht](../ortlicht.ts) D565 berechnet
Rückstrahlung mit den gedrehten Bauflächen ohne Scheiben. Boden und
Vegetation fehlen in dieser Raumrechnung. Die kurze Verdeckung berücksichtigt
die Blattgeometrie. Die globale Sonne bleibt beweglich. Altleinen verliert
den 36-prozentigen Durchlass, Glas nutzt die Transmission von Three.
Die gezeigte Tür ist geschlossen und sperrt den Eingang. Eine Öffnungsaktion
bräuchte die Bewegung samt beweglicher Hülle und eine Prüfung des Schwenkraums.
Runde-2-Fundstücke stehen nicht in der Szene. Der bestehende Bodenanschluss
bleibt, Pflanzen folgen dem lokalen Spielgelände. Das schließt Abweichungen
in Höhe und Schattenwurf ein. Der Wald verwendet vorhandene Spielmaterialien.
Lücken durch Grundrisse und Wege werden nicht neu besetzt.

Der Pflanzenexport kennt die zusammengefassten Gras- und Unterholznetze
nicht als Einzelstandorte und kürzt große Netze auf 600 Flächen.
Deshalb lesen [vorlage.py](vorlage.py) und [vorlagerand.py](vorlagerand.py)
die Originalinstanzen vor der Vereinigung. [vorlagerand.mjs](vorlagerand.mjs)
packt den gemeinsamen Blütenhorst. Die Ortskette liest die schreibgeschützte
Quelle aus der Akte und verwendet den vorhandenen Standortzuschnitt.
Die größten Gruppen nach Dreiecken an der Rechenkamera sind mittel1/2
mit 264.600, Farne mit 138.848 und Sträucher mit 101.020. Das sind
CPU-Stückzahlen vor Sichtprüfung. Keine Aussage über GPU-Kosten.

**ENTFÄLLT für den Schalter** in diesem Ordner die Laubkonstruktion aus
`ecklaub34.py`, `efeupolster359.py`, `laubgruppen336.py`, `laubinseln307.py`,
`ranklaub303.py` und `trieblage348.py`. Ebenso entfallen
[Reihenlicht](../../content/hausblaetter/zuschnitte/reihenlicht-1018.json)
und die Korrekturen uKalkY und uHolzY der alten Hauswerkstoffe.
Die Dateien und die Regression des archivierten GLB-Satzes bleiben bestehen.

**Lauf der Leitung** aus der Arbeitskopie mit Blender 5.2 und der
gespeicherten Szene. Für die Laufzeit gibt es keinen Vergleichslauf.
Der Plan allein startet Blender nicht.

```sh
tools/ortkette.sh --akte reihe --plan
BLENDER=/Applications/Blender.app/Contents/MacOS/Blender tools/ortkette.sh --akte reihe
REIHENABNAHME=1 node --import tsx --test-name-pattern='Siedlung 14' tests/hausblatt.test.ts
```

Die Backbilder bleiben in .cache/ortkette/reihe/export.*-backbilder.
Dort ergänzt bestand.tsv die Tabellen oben um die tatsächlichen Blender-Namen,
versteckte Hilfsobjekte, Werkstoffe, Bildknoten, Weltmatrizen und Dreieckszahlen
vor dem Export. Die Angabe von 700 Objekten stammt vorab von der Leitung.
Der Abgleich der Standortdatei und des Blütennetzes gegen die feste Quelle
läuft innerhalb der Ortskette vor der Veröffentlichung.
Unter public/hausbau entstehen register.json, reihe-bauten.glb,
reihe-schatten.glb, reihe-efeu.glb und reihe-ortlicht.bin.
Vor dem Backen enthält die gepackte Blattprobe noch keine Verdeckung.
Bei fehlenden Daten bleibt das Weltgebäude stehen. Für das Försterhaus
eine eigene Akte mit Hausblattname, Identität, Stand, Achse, Kamera,
Objekten, Atlasgrößen und Bestand anlegen. Ohne separaten Blattzuschnitt
entfallen vorlage und die Liste der auszulassenden Materialien bleibt leer.
Dann liefert der vorhandene Nahsatz ausschließlich die Tritt- und Kollisionsdaten.
Das zweite Haus ist nicht umgestellt. Bildprüfung und p95 bei pixel=1.5
mit Ziel höchstens 20 ms bleiben bei der Leitung.
