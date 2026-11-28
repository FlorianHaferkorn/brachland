---
last-reviewed: 2026-11-27
shelf-life-days: 90
---
# Messlauf — Blender-Zielbild und Engine vergleichen

Arbeitsrezept ab D156, erweitert in D157. Fachlicher Ausgangsstand: Ledger in `_INDEX.md`;
Qualitätsmaßstab: ADR-0006. Offene Befunde und Entscheidungen werden ausschließlich
im Ledger gepflegt. Alle Befehle laufen aus dem Repo-Root.

## Automatischer Hof-Test am M1 (D486)

`npm run test:hof` baut den aktuellen Quellstand, startet eine eigene lokale Vorschau und beendet sie nach dem Lauf. Auf dem Apple M1 startet `npm test` den Hof-Test automatisch nach den Fachtests. Chromium und Playwright müssen gemäß [Messwerkzeugen](../tools/mess/pw.mjs) installiert sein. Andere Renderer während der Messung schließen.

Zwei feste Kamerastandorte prüfen Atlas-Ausschnitt, Anzahl und SHA-256 der tatsächlich verwendeten Streumatrizen gegen D485. Die Referenz in `tools/mess/hofdetails.json` wird beim Test ausschließlich gelesen. Danach folgen zwei vollständige, getrennt geladene Läufe auf der 152-m-Route mit allen zwölf Wegpunkten (960 × 540, DPR 1). Fehlende Wegpunkte, Browserfehler oder abweichende Streu lassen den Test fehlschlagen.

Die Bildzeitgrenzen orientieren sich an den beiden D485-Läufen. Je Lauf gelten mindestens 50 B/s im Mittel, p95 ≤ 35 ms und Spitze < 100 ms. Beide Läufe zusammen dürfen höchstens zwei Bilder über 50 ms haben. Zu jedem Ausreißer stehen Position und Abschnitt im JSON-Bericht unter `.cache/mess/hoftest-<Zeitstempel>/`. Ein separater Profillauf folgt bei jedem Überschreiten von 50 ms. Im Profil zählen verspätete Uploads ab 2 ms der bekannten Stumpf- und Fichtenkarten als Fehler. Seine Bildzeiten gehen nicht in die Wertung ein. Die Matrixprüfung deckt Anordnung und Größe der Streukarten ab. Licht, übrige Materialien und die Wahrnehmung von Flimmern brauchen weiterhin eine Sichtprüfung.


## Kameraschwenk auf der Milbinger Straße (D483)

`ort:milbinger` verwendet für alle drei Werkzeuge dieselben Wegpunkte aus der Ortsakte.
Nach dem Produktionsbuild und Start der Vorschau auf Port 4173 jeweils einen neuen Ausgabenamen verwenden.

```sh
node tools/mess/vergleich.mjs milbinger-lauf-01 '&ziel=milbinger' ort:milbinger 4173
node tools/mess/cpuprofil.mjs milbinger-profil-01 '&ziel=milbinger' 4173 dist ort:milbinger 50
node tools/mess/echtzeitfahrt.mjs milbinger-film-01 '&ziel=milbinger' ort:milbinger 1280x720 4173
```

Die Zeitmessung erfasst auch HUD-Ladezeit und Dauer des Materialvorlaufs. Im Einzelbildprofil ordnet
`programme` Treiberaufrufe ab 2 ms dem gezeichneten Objekt zu, soweit der Browser die Zuordnung erlaubt.
Für den Gegenlauf im selben Build `&ortsvorlauf=0` ergänzen. Kameraaufnahme und CPU-Profil getrennt
von den Bildzeitläufen starten.

Für den D484-Gegenlauf mit verspätetem Stauwehr-Grün `MESS_GRUEN_VERZUG_MS=6200` vor
den Profilbefehl setzen. Das Messwerkzeug hält nur diese GLB-Antwort bis 6,2 s nach dem Beginn
des Ortsvorlaufs zurück. `gruenFreigegebenMs` und die Einträge in `vorlauf` verwenden die Browseruhr.
Im Uploadbericht stehen Objekt und Attribut, wenn das übertragene Array am Ende des Gangs noch in
der Szene registriert ist. Bei gemeinsam genutzten Attributen steht das erste gefundene Objekt.

## Voraussetzungen

Node-Abhängigkeiten installiert, Blender im PATH; der Blender-Pfad benutzt
Cycles/Metal auf dem M1. Playwright bleibt wie bei den bisherigen Messwerkzeugen
außerhalb des Projekt-Manifests. `tools/mess/pw.mjs` lädt zuerst `playwright` über
Node, sonst die lokale Installation unter `.cache/mess/node_modules/playwright`.
Wenn sie fehlt:

```bash
mkdir -p .cache/mess .cache/bilder
(cd .cache/mess && npm init -y && npm install playwright && npx playwright install chromium)
```

Vor Spielmessungen `npm run build`, dann in einem zweiten Terminal:

```bash
npm run preview -- --host 127.0.0.1 --port 4173 --strictPort
```

Ein bereits laufender Preview-Server kann verwendet werden. Port-Konflikte nicht
durch Beenden fremder Prozesse lösen. In einer Sandbox benötigt der lokale
Chromium-Start gegebenenfalls eine Freigabe; ein verweigerter Browserstart ist
kein Rendering-Befund.

## Kamera-Adressen aus D155

Quelle: ausgeführte Kette `.cache/kette155i.sh`, Parameterimplementierung in
`src/scenes/RegionsSzene.tsx`. Die Adressen konservieren den damaligen Messlauf;
nach Gelände-/Kameraänderungen aus der neuen Blender-Szene neu ableiten.

| Szene | Spieler: `absetzen=x,z,grad` | Kamera: `kamera=x,y,z,tx,ty,tz` |
|---|---|---|
| Felsmulde | `-810,599.5,263` | `-810,455.195,599.5,-795,456.095,601.2` |
| Stauwehr | `1045,885,304` | `1068,47.959,867,1105,43.899,842` |

**Die y-Werte sind seit D164 nachgezogen** (vorher 454.99 / 455.89 und 48.25 / 44.19). Sie sind
`h0 + Blender-Z`, und `h0` hat sich mit der Geländekorrektur aus D162 verschoben: Felsmulde
452,9119 → 453,1171, Stauwehr 46,7470 → 46,4557. Gemessen an der Bogenkamera der Felsmulde
über Kantenbilder halbiert das den senkrechten Versatz zwischen Spiel und Render von 8 auf
4 Pixel. Der Rest ist nicht die Adresse: Der Restfehler der Überlagerung **steigt** dabei
(29,2 → 33,6), also dominiert die Helligkeit, nicht die Deckung. Weiter feilen lohnt nicht.

Beide verwenden `stimmung=zielbild&fov=42.6&kontur=0`. `fov` ist das **senkrechte**
Sichtfeld; `kamera` fixiert Blickpunkt und Ziel, `absetzen` setzt weiterhin die
Figur und damit den Bereich für LOD/Streaming. `&ao=0` schaltet für einen A/B-Lauf
SSAO aus. Ohne `ao` gilt der aktuelle Standardwert.

```bash
node tools/mess/stil.mjs --gpu '-810,599.5,263' d156_felsmulde '&stimmung=zielbild&kamera=-810,454.99,599.5,-795,455.89,601.2&fov=42.6&kontur=0'
node tools/mess/stil.mjs --gpu '1045,885,304' d156_stauwehr '&stimmung=zielbild&kamera=1068,48.25,867,1105,44.19,842&fov=42.6&kontur=0'
node tools/mess/stil.mjs .cache/bilder/oental_zielbild.png .cache/bilder/stauwehr_zielbild.png
```

Ergebnisse: PNG unter `.cache/bilder/<name>.png`, Zahlen auf stdout. Pro neuer
Iteration einen neuen Namen verwenden; das Skript überschreibt vorhandene Namen.
Die Referenzdateien aus D153/D155 erhalten, nicht neu darüber rendern.

**Grenze der historischen Messung:** Das Werkzeug fotografiert mit 900×620,
Blender rendert voll mit 1920×1080. Trotz gleicher Kamera und vertikalem FOV sind
die horizontalen Bildausschnitte verschieden. Diese Zahlen reproduzieren D155,
sind aber kein pixelgenauer Vergleich. Für eine neue visuelle Abnahme zuerst das
Seitenverhältnis angleichen und dafür eine eigene Messreihe führen. `--voll`
ändert nur die Auswertung, nicht den Viewport. Seit D157 setzt `--format=16:9`
den Viewport auf 960×540; für neue Referenzvergleiche dieses Format verwenden.
Die historischen D155-Zahlen bleiben in ihrem ursprünglichen Format erhalten.

## Was die Werkzeuge messen

| Werkzeug | Ergebnis / Einsatz |
|---|---|
| `tools/mess/stil.mjs` | Linear-sRGB-Leuchtdichte (Median, p10, p90), Anteil unter 0,02 / über 0,30, Sättigung, Drittel, Licht-/Schattenfarbe, lokaler Kontrast und Farbtonfamilien. Standard: Höhenbereich 14–78 % ohne HUD; `--voll`: gesamtes Bild. |
| `tools/mess/sonde.mjs` | InstancedMeshes aus `window.__szene`: Instanzzahl, Dreiecke je Geometrie, Materialtyp, Flat Shading, Attribute und Shader-Key. Ausgabe ist ein JSON-Array, kein automatisches Qualitätstor. |
| `tools/mess/konsole.mjs` | Gefilterte Konsolenmeldungen (`error`, `THREE`, `glut`, `shader`) und `pageerror`. Meldungen manuell bewerten; Exit 0 garantiert keine fehlerfreie Szene. |
| `tools/mess/pw.mjs` | Gemeinsamer Playwright-Loader; keine eigene Messung. |

```bash
node tools/mess/sonde.mjs '0,0,310' '&zeit=0.26&kontur=0'
node tools/mess/konsole.mjs '1045,885,304' '&stimmung=zielbild&kamera=1068,48.25,867,1105,44.19,842&fov=42.6'
```

`stil.mjs --gpu` und die Sonde benutzen Metal; die Konsole startet ohne diese
GPU-Optionen. Das Stilwerkzeug wartet auf Menü, Ladezeit und vier Sekunden stabile
HUD-Dreieckszahl (mit Zeitlimits). Sonde/Konsole warten nach dem Menü feste zwölf
Sekunden. Bei unvollständigem Laden ist deren Ergebnis nicht belastbar. Keine
Look-/Bewegungsabnahme allein aus einer Zahl oder einem Standbild ableiten.

## LOD während Bewegung prüfen (D157)

```bash
node tools/mess/lodlauf.mjs neuer_waldlauf '0,0,310' 24
node --import tsx tools/baumvergleich.ts .cache/d157-baseline/props public/props .cache/neuer-baumvergleich.json 512
```

Der Lauf hält vorwärts + Rennen, protokolliert echte Instanzwechsel und erzeugt
Video/Bildfolge unter `.cache/mess/<name>`. Er scheitert bei Browserfehlern,
doppelten Bauminstanzen oder wenn kein LOD-Wechsel beobachtet wurde. Das ist
kein Beweis für unsichtbare Übergänge: Video/Bildfolge zusätzlich ansehen.
Der CPU-Vergleich misst sechs Silhouettenrichtungen in einem gemeinsamen Rahmen;
Shaderlöcher, Wind, Farbe und Bildrate bleiben ausdrücklich außerhalb dieser Messung.

`?wasser=physikalisch` aktiviert den zusätzlichen Transmission-Pass für A/B-Läufe.
Der Standard verwendet transparente Absorption. Gleiche Kamera, Bildgröße und
fertig geladenen Stand vergleichen; beide Pfade haben unterschiedliche Kosten.
Die Himmelsreflexion entsteht aus dem vorhandenen Spielhimmel bei Lichtwechsel;
sie enthält keine Bäume oder Bauwerke. Transmission ersetzt diese fehlende
Szenenreflexion nicht.

`?aoRadius=<Meter>` überschreibt die Reichweite der Tiefenverdeckung (Standard
seit D158: 8 m wie der AO-Bake der Bauwerke, zulässig bis 32 m). Ein größerer
Radius ersetzt keine gebackene Himmelsverdeckung; A/B-Bilder zusätzlich auf Halos
und ferne Streifen prüfen.

## Blender ↔ Welt

`tools/terrainexport.ts` exportiert relativ zu Mittelpunkt `(cx,cz)` und Höhe `h0`:

```text
Blender (X,Y,Z) = (Welt.x − cx, cz − Welt.z, Welt.y − h0)
Welt (x,y,z)    = (cx + X, h0 + Z, cz − Y)
```

| Szene | cx / cz | h0 in Weltmetern (D155) | Nahfeld / Fernfeld |
|---|---|---|---|
| Felsmulde | −800 / 600 | 452,91191750150034 | 320 m / 1 m Raster; 2400 m / 8 m Raster |
| Stauwehr | 1110 / 871 | 46,74701445112107 | 320 m / 1 m Raster; 2400 m / 8 m Raster |

Verbindlich ist die beim Export erzeugte `terrain.json`, nicht die gerundete
Kameraadresse. Der glTF-Exporter dreht Blender-Z nach Y und Blender-Y nach −Z;
`public/bauten/register.json` liefert danach Ursprung und `h0` für die Engine.

## Kettenrezept

Die Übergabe sichert auch den zuvor nur in `.cache/` vorhandenen Terrainexport
unter `tools/terrainexport.ts`. Die folgenden Befehle sind das Rezept für einen
**neuen** Bau, keine bei jeder Dokumentationsänderung nötige Prüfung. Neu erzeugte
Dateien liegen zunächst unter `.cache/d156-neubau/`; für spätere Läufe einen
neuen Ordnernamen wählen. Bestehende `.blend` und Referenzbilder bleiben erhalten.

### 1. Terrain und Zielbilder

```bash
npx tsx tools/terrainexport.ts -800 600 320 1 .cache/d156-neubau/felsmulde
npx tsx tools/terrainexport.ts -800 600 2400 8 .cache/d156-neubau/felsmulde fern_
npx tsx tools/terrainexport.ts 1110 871 320 1 .cache/d156-neubau/stauwehr
npx tsx tools/terrainexport.ts 1110 871 2400 8 .cache/d156-neubau/stauwehr fern_
blender --background --python tools/szenenbau.py -- .cache/d156-neubau/felsmulde .cache/d156-neubau/felsmulde.blend .cache/d156-neubau/felsmulde.png voll felsmulde
blender --background --python tools/szenenbau.py -- .cache/d156-neubau/stauwehr .cache/d156-neubau/stauwehr.blend .cache/d156-neubau/stauwehr.png voll stauwehr
```

`schnell` statt `voll`: 960×540 / 24 Samples; `voll`: 1920×1080 / 48 Samples.
Keine historischen Referenzwerte auf einen frisch geänderten Bau übertragen.

### 2. Szenenexport und Packen

**Der Exporter liest derzeit fest `.cache/blender/terrain.json`.** Vor jedem Export
muss dort die Metadatei genau dieser Szene liegen. Falsche Metadaten versetzen das
Bauwerk trotz erfolgreichem Export. Exporte daher seriell ausführen und die
vorhandene Datei vorher sichern (falls vorhanden):

```bash
mkdir -p .cache/blender
if test -f .cache/blender/terrain.json; then
  cp -n .cache/blender/terrain.json .cache/d156-neubau/terrain.baseline.json
fi
cp .cache/d156-neubau/felsmulde/terrain.json .cache/blender/terrain.json
blender --background .cache/d156-neubau/felsmulde.blend --python tools/szenenexport.py -- .cache/d156-neubau/bauten felsmulde 512
cp .cache/d156-neubau/stauwehr/terrain.json .cache/blender/terrain.json
blender --background .cache/d156-neubau/stauwehr.blend --python tools/szenenexport.py -- .cache/d156-neubau/bauten stauwehr 512
if test -f .cache/d156-neubau/terrain.baseline.json; then
  cp .cache/d156-neubau/terrain.baseline.json .cache/blender/terrain.json
fi
npx tsx tools/bautenpack.ts .cache/d156-neubau/bauten/felsmulde-bauten.glb .cache/d156-neubau/bauten/felsmulde-gruen.glb .cache/d156-neubau/bauten/stauwehr-bauten.glb .cache/d156-neubau/bauten/stauwehr-gruen.glb
```

`bautenpack.ts` überschreibt seine Eingaben, daher nur frisch exportierte GLB
packen. D155 packte Bauten und Grün; Wasser bleibt eigener Export. Der Exporter
kann nach dem Schreiben beim Beenden hängen: frische GLB, aktualisierten
Registereintrag **und** die Log-Zeile `fertig <name>` prüfen. Nur den eigenen
Exportprozess beenden, keine pauschalen `pkill`-Befehle. Auch nach einem Abbruch
die gesicherte Metadatei wiederherstellen. Eine Zeitüberschreitung allein gilt
nicht als erfolgreicher Export.

Für bereits gepacktes Grün seit D157 verlustfrei in eine neue Datei schreiben:

```bash
npx tsx tools/bautenpack.ts --verlustfrei --aus .cache/neues-stauwehr-gruen.glb public/bauten/stauwehr-gruen.glb
```

Meshopt komprimiert vorhandene Attribute ohne neue Quantisierung. `--aus` lehnt
bestehende Ziele ab. Die Dateiersparnis ist keine GPU-Ersparnis: Dreiecke und
dekodierter Speicher bleiben gleich. HTTP-gzip/Brotli separat messen, weil der
Codec deren Kompressionsverhältnis verändert. Der Roundtrip-Test in `make check`
prüft Werte und Dreiecke mit dem tatsächlichen Decoder der Engine.

### 3. Bäume, Übernahme und Build

```bash
blender --background --python tools/baumbau.py -- .cache/d156-neubau/props 4
```

Das baut zwei Arten × vier Varianten × drei Stufen = 24 GLB plus `baeume.json`.
Nach Prüfung die erzeugten Dateien gezielt nach `public/bauten/` bzw.
`public/props/` übernehmen und die **betroffenen** Einträge des bestehenden
Bauwerkregisters aktualisieren; andere Bauwerke erhalten. Dieser Schritt ist eine
bewusste Asset-Änderung, kein Bestandteil einer reinen Messung.

```bash
make check
npm run build
```

Danach Preview und Messungen wie oben, zusätzlich freie Bewegung durch die
LOD-Übergänge. `/bauten/` wird laut D155 erst zur Laufzeit gecacht: Ein bisher
unbesuchtes Bauwerk ist offline nicht automatisch vorhanden.

## Was das Bake darf — und was die Engine macht (D159)

Die Bauwerke tragen ihr AO **in der Grundfarbe**. Die Reichweite entscheidet, was gebacken wird:

| Reichweite | misst | gehört | 
|---|---|---|
| ~0,35 m | Fuge, Kerbe, Kontaktschatten | ins Bake (ein Pixel breit, SSAO löst das nicht auf) |
| ~8 m | Mauer verschattet Hof | in den **SSAO-Pass** der Engine (`?aoRadius=`, Vorgabe 8) |

Beides zu backen heißt, die grosse Verdeckung doppelt zu rechnen. Mit `light_settings.distance = 8.0`
sah ein Stein in einer Mauer fast nur Mauer: `ao ≈ 0` über die ganze Fläche, gebackene Farbe `#3a3a32`
statt `#8a7a68`, im Spiel eine schwarze Wand. **Das war an den Bildwerten nicht zu sehen** — Median und
Drittel lagen im Rahmen, weil heller Himmel und schwarze Wand sich im Mittel aufheben.

**Deshalb: nach jedem Export eine Textur ansehen, nicht nur messen.**

```bash
node -e "const fs=require('fs');const b=fs.readFileSync('public/bauten/felsmulde-bauten.glb');
const jl=b.readUInt32LE(12),j=JSON.parse(b.slice(20,20+jl).toString()),bin=20+jl+8;
const m=j.meshes.find(m=>/MauerA\$/.test(m.name)),mat=j.materials[m.primitives[0].material];
const t=j.textures[mat.pbrMetallicRoughness.baseColorTexture.index];
const img=j.images[t.source??t.extensions?.EXT_texture_webp?.source],bv=j.bufferViews[img.bufferView];
fs.writeFileSync('.cache/mauer.webp',b.slice(bin+(bv.byteOffset||0),bin+(bv.byteOffset||0)+bv.byteLength));"
sips -s format png .cache/mauer.webp --out .cache/mauer.png
```

Gut ist: helle Steinflächen, sichtbares Moos, **kein Schwarz zwischen den UV-Inseln**. Das Schwarz kommt
von zu kleiner `MARGIN` (jetzt 24 px mit `ADJACENT_FACES`, `island_margin` 0,012) und blutet beim
Mipmapping in die Steine — sichtbar erst ab etwa 30 m Kameraabstand.

**Fülllicht.** Eine sonnenabgewandte senkrechte Fläche lebt in der Engine allein vom
`hemisphereLight`, das sie mit dem Mittel aus Himmel- und Bodenfarbe beleuchtet; im Render füllt sie der
Himmelsverlauf **und** indirektes Licht. `?umgebung=4` ist der Regler dafür. Was die Engine prinzipiell
nicht hat, sind Bounces: Fuge und Hof bleiben deshalb dunkler als im Render, und das ist keine
Reglerfrage — dort hilft nur Geometrie (flacherer Mörtelkern) oder gebackenes indirektes Licht.

## Bauwerke packen — Reihenfolge zählt (D159)

Ein Szenenexport schreibt **alle** Dateien der Szene neu, auch das Grün, und zwar unkomprimiert.
Nach jedem Export deshalb beide Schritte, in dieser Reihenfolge:

```bash
npx tsx tools/bautenpack.ts public/bauten/<szene>-bauten.glb public/bauten/<szene>-gruen.glb
npx tsx tools/bautenpack.ts --verlustfrei public/bauten/<szene>-gruen.glb   # Kontrolle: darf nichts mehr ändern
```

`--verlustfrei` allein auf eine frisch exportierte Datei bringt nur die Hälfte (Stauwehr-Grün 59 → 31,7 MB
statt 12,9 MB): Meshopt komprimiert quantisierte Attribute deutlich besser, und quantisiert wird im ersten
Lauf. Prüfen mit `ls -la public/bauten/` — Grün gehört bei 8–13 MB, nicht bei 39–59 MB; die Dreieckszahl
muss dabei gleich bleiben (Felsmulde 542.676, Stauwehr 840.104).

## Bildtor grunden — mit Blick ins Bild (D160)

`npm run bildtor` laeuft seit D160 mit echter GPU (Metal); SwiftShader stirbt an den 6 M Dreiecken der
Felsmulde. Playwright kommt ueber `tools/mess/pw.mjs`, kein Symlink noetig. Preview muss laufen.

**Vor `--neu` jeden Fall ansehen, dessen Zahlen sich stark bewegt haben.** Das Tor misst „ist das Dunkle
leer?" — es merkt nicht, ob der **Gegenstand** des Falls noch im Bild ist. Zweimal ist genau das passiert:
G-134 (Dorf ohne Haeuser) und D160 (der Fall „Fenster" stand am Wehr, wo die 160-m-Freihaltung des
Bauwerks seit D155 die Haeuser ausblendet — er mass fuenf Ledger-Zeilen lang nichts).

```bash
node tools/mess/stil.mjs --gpu '1350,495,0' probe '&zeit=0'     # denselben Ort einzeln aufnehmen
```

Nachtfaelle sind im Rohbild kaum lesbar — zum Pruefen aufhellen (Faktor 6–7), dann sieht man sofort, ob
Haeuser, Wasser oder Wald da sind, wo sie sein sollen. Erst danach `npm run bildtor -- --neu`, und jede
Median-Warnung im Ledger begruenden.

## Tonwertkurve: der Render ist AgX, die Engine war ACES (D161)

`tools/szenenbau.py` setzt `view_transform = 'AgX'` und den Look `AgX - Medium High Contrast`;
die Engine rechnete mit `ACESFilmicToneMapping`. **Jeder Vergleich Spiel gegen Render hat bis D161
auch den Kurvenunterschied gemessen.** `?kurve=agxlook|agx|aces|neutral|linear` macht ihn sichtbar,
`src/scenes/tonwert.ts` bildet den Look nach.

Die Kurve ist **gemessen, nicht umgerechnet** — Blenders Look sitzt im AgX-Log-Raum, dessen
Normierung sich nicht verlaesslich auf three.js uebertragen laesst:

```bash
blender --background --python .cache/rampe.py      # Rampe durch Blender, mit und ohne Look
node .cache/rampe_lesen.mjs 1 2.462                # dieselbe Rampe durch die echte Engine
```

`dist/rampe/` (gitignored) haelt dafuer eine Seite mit `preserveDrawingBuffer` — ohne das liest
`readPixels` nach dem Compositing nur Nullen. Ergebnis der Messung: Engine-AgX und Blender-AgX
weichen bei Belichtung 2,462 (= 2^1,3, Blenders Exposure) nur um **0,067** voneinander ab; der
Look ist der eigentliche Unterschied.

**Eine Kurve fuer den Look muss 0 auf 0 halten.** Der naheliegende Kontrast um einen Pivot
(c = 1,19, p = 0,75) traf tagsueber am besten, riss aber im Bildtor alle vier Nachtfaelle auf
(53 bis 67 % leere Flaeche): Nachts liegt das ganze Bild unter dem Pivot und wird auf null
geclampt. Blender umgeht das, weil sein Look im Log-Raum sitzt. Genommen ist deshalb
`w = x^1,12` gefolgt von `w + 0,70·w·(1−w)·(2w−1)` — Fehler 0,029, streng monoton, haelt 0 und 1.

Vor dem Umstellen einer Kurve **immer** `npm run bildtor -- --extra '&kurve=…'` laufen lassen.
`--extra` haengt Parameter an alle Faelle an und ist mit `--neu` gesperrt: Grundwerte gehoeren
zum Auslieferungsstand, nicht zu einem Probelauf.

## Wenn das Gelände sich bewegt (D162)

`rohHoehe` interpoliert seit D162 **bilinear**; bis dahin liefen die Gewichte durch
`glaetten`, und Smoothstep hat an beiden Enden Steigung null — an jeder
DEM-Rasterlinie lag eine waagerechte Terrasse, das Gefälle steckte in der
Zellmitte. Das Karo auf den Hängen kam daher, nicht von Gras, AO, Flat Shading,
Biomfarben oder Mikrorelief; alle fünf wurden einzeln abgeschaltet und einzeln
fotografiert, bevor die Ursache feststand.

**Merksatz für den nächsten Fall dieser Art:** Wenn vier Verdächtige ausscheiden,
ist der fünfte nicht der nächste Verdächtige, sondern die Frage, ob der
Gegenstand selbst die falsche Form hat. Das Karo war Geometrie, nicht Farbe.

Eine Änderung an `rohHoehe` ist **kein lokaler Eingriff**. Gemessen für den
Wechsel smoothstep → bilinear:

```
Höhe über die Region   Mittel 0,22 m · max 4,79 m
Ursprung Felsmulde     452,904 → 452,675  (−0,229)
Ursprung Stauwehr       46,796 →  46,504  (−0,291)
im Exportradius 160 m  Felsmulde max 2,90 m · Stauwehr max 1,67 m
```

Die 2,9 m im Exportradius sind der Grund, warum ein Anpassen von `h0` im
Bauwerkregister **nicht** reicht: Die Blender-Szene enthält das exportierte
Terrain, und das passt danach nicht mehr. Wer `rohHoehe` ändert, fährt das
Kettenrezept oben komplett und legt das Bildtor neu.

Messparameter für einen solchen Vergleich (nur solange die Entscheidung offen
ist, danach entfernen): ein Schalter in `lod.ts`, der zwischen den Verfahren
umstellt, plus `?mikro=` für das Mikrorelief. Laufzeit der drei Verfahren, 2 Mio
Abfragen: smoothstep 32 ns · bilinear 38 ns · Catmull-Rom mit Begrenzer 454 ns;
end-to-end Ladezeit im Browser 4,1 / 4,1 / 4,6 s.

## Die Kette einmal gefahren — D162

Anlass war die Korrektur an `rohHoehe` (Abschnitt darüber). Gefahren wurde das
Kettenrezept in `.cache/d162-neubau/`, seriell, mit Sicherung und Rückgabe von
`.cache/blender/terrain.json`.

**Was sich geändert hat:**

```
h0 Felsmulde   452,9119 → 453,1171   (+0,205)
h0 Stauwehr     46,7470 →  46,4557   (−0,291)
Szenenexport   felsmulde 21 Bauten · 41 Gruen · 1 Wasser · 1002 s
               stauwehr  12 Bauten · 50 Gruen · 0 Wasser ·  968 s
Packen         felsmulde-bauten 34,79 → 4,48 MiB · 240.688 Dreiecke
               felsmulde-gruen  43,28 → 9,67 MiB · 608.916 Dreiecke
               stauwehr-bauten  18,87 → 2,56 MiB · 146.292 Dreiecke
               stauwehr-gruen   59,02 → 12,90 MiB · 840.104 Dreiecke
```

Die Dreieckszahlen von `stauwehr-gruen` treffen D157 auf den Dreier genau, die
Dateigrössen den vorherigen Stand auf wenige KiB — das Packen ist reproduzierbar.

**Was sich nicht geändert hat, und das ist der eigentliche Befund:**

Die Stilwerte der neuen Zielbilder sind mit den alten praktisch deckungsgleich —
Felsmulde Median 0,018 → 0,018, Drittel 0,220/0,122/0,047 → 0,222/0,123/0,046;
Stauwehr 0,028 → 0,029, Drittel 0,180/0,084/0,045 → 0,174/0,091/0,052. Die
Geländekorrektur hat die **Geometrie** verschoben, nicht den **Look**.

Und das Bildtor lief gegen die **bestehenden** Grundwerte durch: 14 Fälle, 0
Blocker, 0 Warnungen, Dreieckszahlen innerhalb von 1 %. Eine Neugrundlegung war
danach kein Muss, sondern wäre Informationsverlust gewesen — ein Grundwert, den
man neu setzt, obwohl der alte hält, hat nie etwas geprüft. **`--neu` nur, wenn
das Tor etwas meldet und das Bild den neuen Zustand rechtfertigt** (G-134, D160).

## Die Kurve ist entschieden — D164

`agxlook` ist seit D164 die **Vorgabe**, ACES nur noch per `?kurve=aces`. Gemessen an der
Bogenkamera der Felsmulde (16:9, `zielbild`) gegen den Render aus D162:

```
                 Median   Drittel o/m/u        dunkel   sat
  Render          0,018   0,222/0,123/0,046    53,1 %   0,39
  ACES  (vorher)  0,090   0,280/0,192/0,111    15,1 %   0,33
  AgX+Look        0,070   0,219/0,155/0,086    20,9 %   0,37
```

Das obere Drittel **trifft** (0,219 gegen 0,222), wo ACES um ein Viertel danebenlag.

**Und das Fülllicht bleibt bei 4,0** — D159 hält. Die Zahlen sagten etwas anderes: Jede Stufe
weniger Fülllicht bringt den Median näher an den Render (u4 0,070 · u3 0,052 · u2 0,035 · u1
0,023 gegen 0,018 beim Render) und die dunklen Pixel dazu (20,9 · 27,8 · 39,1 · 48,6 % gegen
53,1 %). **Im Bild ist es falsch:** Bei u2 verliert die sonnenabgewandte Mauerfläche ihre
Steinzeichnung, bei u1 ist sie schwarz — während dieselbe Fläche im Render hell und lesbar ist.
Der Render ist also **insgesamt** dunkler und **an der Mauer** heller als das Spiel. Was fehlt,
ist folglich nicht weniger Fülllicht, sondern der fehlende Bounce am Boden.

Das ist der Fall, für den N3 geschrieben ist: Der Median liess sich durch Zudrehen des Fülllichts
auf den Render bringen, und das Ergebnis wäre eine schwarze Wand gewesen.

**Nebenbefund, noch offen:** Die Begründung für `HEMI_BODEN` (`palette.ts` `licht.hemiBoden`) ist
**ACES-spezifisch** — der Wert wurde angehoben, weil unterhalb einer linearen Strahldichte von rund
0,002/Belichtung der Zähler des ACES-RRT-Fits negativ wird und auf 0 klemmt. AgX hat diese
Schwarzgrenze nicht. Der Wert gehört unter der neuen Kurve neu hergeleitet (`npm run licht`),
bevor jemand ihn als gesetzt liest.

**Zweiter offener Posten:** Die `belichtung`-Werte aller Stimmungen sind gegen ACES gesetzt und
wurden **nicht** nachgezogen. AgX macht das Bild durchgehend dunkler (Bildtor-Mediane 0,230 →
0,176, 0,158 → 0,119, 0,148 → 0,114) und die hellen Pixel fast überall auf 0 %. Für den Vergleich
mit dem Render ist das die richtige Richtung; ob es auf einem normalen Bildschirm noch stimmt, ist
eine eigene Messreihe.

## Lightmap geprüft — und der Befund zeigt woanders hin (D164)

Die Frage war, ob eine gebackene Lightmap für die statischen Set-Pieces den Rest zum Render
schliesst. Der Bestand spricht dafür: `tools/szenenexport.py` backt ohnehin schon Farbe,
Rauheit, AO und Normalen auf eine eigene UV-Insel je Objekt, und die GLB tragen genau
`TEXCOORD_0` — eine Lightmap bräuchte keine zweite UV, nur eine Textur mehr.

**Gemessen wurde trotzdem zuerst, wie gross der Posten überhaupt ist.** Ausschnitt: die
sonnenabgewandte Mauerfläche links der Bogenkamera, lineare Leuchtdichte, Spiel gegen den Render
aus D162 (um die gemessenen 4 px Versatz bereinigt):

```
             Median   Mittel     p90     p99   Anteil > 0,15
  AgX u4     0,0278   0,0457  0,0922  0,3530      5,0 %
  AgX u2     0,0096   0,0269  0,0499  0,3232      4,4 %
  AgX u1     0,0034   0,0200  0,0371  0,3075      4,1 %
  Render     0,0069   0,0084  0,0177  0,0252      0,0 %
```

**Das p99 ist der Befund.** Der Render kommt auf der ganzen Fläche nicht über 0,0252; das Spiel
steht bei 0,35 — **vierzehnfach** — und bleibt dort, egal wie weit das Fülllicht fällt (0,353 bei
u4, 0,308 bei u1). Fünf Prozent der Mauerpixel sind im Spiel heller als 0,15, im Render **null**.

Daraus folgt dreierlei:

1. **Das Fülllicht ist an dieser Fläche nicht der Hebel.** Es drückt den Median von 0,0278 auf
   0,0034 — also auf ein Achtel des Renderwerts — und rührt die hellen Pixel nicht an. Die
   Entscheidung aus D164, es bei 4,0 zu lassen, steht damit fester, als sie begründet war.
2. **Eine Lightmap ist es auch nicht.** Indirektes Licht macht Flächen heller und weicher; hier
   ist das Spiel zu hell und zu **hart**. Eine Lightmap addiert zu einem Problem, das ein Zuviel ist.
3. **Der Rest ist ein Saum aus hellen Kanten**, den es im Render nicht gibt und der nicht am
   Fülllicht hängt — also Sonne oder Glanz auf einer Fläche, die von der Sonne abgewandt ist.

**Verdacht, noch nicht bewiesen:** die gebackene **Tangentenraum-Normalmap**. Im Render ist die
Steinkante echte Geometrie und wirft Schatten; gebacken wird sie zu einer Normalen, und bei
streifendem Licht hebt eine Normalmap Facetten an, die die Geometrie verdeckt hätte. Das Muster —
weisse Ränder auf jedem Stein, während der Steinkörper korrekt dunkel ist — passt dazu.
**Nächste Messung:** dieselbe Fläche einmal ohne `normalTexture` und einmal mit halber Stärke;
bleibt das p99 bei 0,35, ist es der Glanz, fällt es auf 0,03, ist es die Normalmap.

**Also: keine Lightmap bauen, bevor das geklärt ist.** Sie kostet je Bauwerk eine Textur mehr
(heute 56 Texturen auf 21 Materialien, rund +37 %), einen längeren Bake, und sie bindet das Licht
an eine Tageszeit — das Spiel hat einen Tageslauf mit vier Schlüsselstimmungen. Für einen Posten,
der nach dieser Messung gar nicht der Posten ist, ist das der falsche Preis.

## Der Verdacht war falsch — es war der Saum, und ein Fehler verstärkte ihn (D166)

Die Messung, die D164 als nächste benannt hatte, ist gefahren: dieselbe Mauerfläche der
Felsmulde (Ausschnitt 150/250–330/430, lineare Leuchtdichte, 4 px Versatz bereinigt), einmal
ohne Normalmap (`?normalmap=0`), einmal mit halber Stärke, einmal ohne Saum (`?saum=0`).

```
                     Median     p99   Anteil > 0,15
  vorher             0,0273   0,276       3,8 %
  Normalmap 0        0,0272   0,278       3,8 %
  Saum 0             0,0225   0,097       0,0 %
  neu (Fix, s. u.)   0,0213   0,097       0,0 %
  Render             0,0069   0,0252      0,0 %
```

**Die Normalmap ist es nicht** — ohne sie ändert sich das p99 um 0,002. **Der Saum ist es**:
das Randlicht aus `windmaterial.ts`, das an Laub die Silhouette gegen den Himmel absetzt und an
Stein nichts zu suchen hat. D164 hatte hier falsch vermutet; die Vermutung steht oben
unverändert, damit der Weg nachvollziehbar bleibt.

**Warum der Saum an Stein überhaupt so stark war:** `Bauwerkteil` baute seine Materialien mit
einem Faktor je Art (Stein/Holz schwach, Laub voll) — und ein `useEffect` rief danach
`setzeRand(farbe, rand.staerke)` auf allen Materialien, **ohne** den Faktor. `setzeRand` setzt
absolut, also überschrieb der Effekt die Bauweise im ersten Bild. Jede Mauer bekam den vollen
Laubsaum. Behoben: die Materialien tragen ihren Anteil (Stein/Holz 0, Laub 0,15), Effekt und
Aufbau benutzen denselben. Die übrigen `setzeRand`-Aufrufer sind geprüft und konsistent.

**Nebenwirkung, angesehen:** Das Laub an Bauwerken fällt damit von effektiv 1,0 auf 0,15. Am
Stauwehr wird die Laube dichter und weniger milchig (Median 0,066 → 0,056, oberes Drittel
0,174 → 0,161); Vorher/Nachher `d166_sw_vorher`/`d166_sw_neu`. Das ist die Richtung, in die das
Bild ohnehin sollte.

**Was bleibt:** Die Mauer ist im Median noch dreimal so hell wie im Render (0,0213 gegen
0,0069). Das Fülllicht war an dieser Fläche nie der Hebel (D164), der Saum ist jetzt weg. Eine
Lightmap bleibt der falsche Preis, solange nicht gemessen ist, woher das restliche Grundlicht
kommt — Kandidaten sind Umgebungsstärke und `HEMI_BODEN`.

## HEMI_BODEN neu hergeleitet (D166)

`#3a463c` war in G-7/D114 gegen die Schwarzgrenze von **ACES** gesetzt (~0,0035). AgX schneidet
erst bei ~0,00018 ab — die Begründung fiel mit D164 weg. Gemessen mit `?hemiboden=`:

```
                    Wand-Median Tag   Fenster exakt schwarz   Dorf exakt schwarz
  #3a463c (heute)        0,0213              2,7 %                 0,47 %
  #242c26                0,0155              4,8 %                 0,53 %
  #121a16 (alt)          0,0179*             6,7 %                 0,57 %
  Render                 0,0069                —                     —
  * vor dem Saum-Fix gemessen, nur als Richtung
```

**Entscheidung: bleibt `#3a463c`, mit neuer Begründung.** Der Tag würde mit `#242c26` knapp ein
Drittel der Lücke zum Render schliessen; die Nacht verlöre dafür fast doppelt so viele Pixel an
reines Schwarz. Das Tor „Fenster" ist genau die Szene, in der ein erleuchtetes Fenster gegen
eine lesbare, nicht schwarze Wand stehen soll. Soll der Tag dunkler werden, dann **je
Stimmung** — die Hemisphäre ist heute die einzige Lichtgrösse, die nicht mit der Stimmung
wandert.

## Hemisphärenboden je Stimmung (D167)

D166 hat `#3a463c` global behalten, weil die Nacht den hellen Boden braucht. Jetzt trägt jede
Stimmung ihren eigenen (`Stimmung.hemiBoden`, im Tageslauf gemischt wie jede Farbe). Gemessen an
der Bogenkamera der Felsmulde (`zielbild`, lineare Leuchtdichte, 4 px Versatz bereinigt):

```
                 Wand-Median   Wand-p99   Hof-Median   Bild-Median   dunkel
  #3a463c          0,0213       0,097       0,0732       0,057       27,2 %
  #242c26          0,0155       0,090       0,0728       0,048       32,1 %
  #1a201c          0,0139       0,088       0,0728       0,046       33,6 %
  #121a16          0,0133       0,087       0,0728       0,045       34,3 %
  Render           0,0071       0,024       0,0185       0,022         —
```

**`#242c26` holt fast alles, was der Hebel hergibt.** Dunkler bringt an der Wand noch 0,002.
**Der Hof rührt sich nicht** — eine waagerechte Fläche schaut nach oben und sieht den Boden der
Hemisphäre nicht. Die viermal zu helle Hoffläche hängt also an Himmel und Sonne, nicht hier.

Global angewandt (`npm run bildtor -- --extra '&hemiboden=242c26'`) wird **Felsmulde nachts zum
Blocker** (leer 4,8 → 8,3 %), Fenster 3,6 → 5,7 %. Die Tagesfälle bewegen sich kaum (Felsmulde
`nebelmorgen` dunkel 6,2 → 8,0 %, Median 0,071 → 0,064; Felsflanke 0,142 → 0,140).

**Entscheidung:** `nebelmorgen`, `goldnebel` und `zielbild` bekommen `#242c26`
(`PALETTE.licht.hemiBodenTag`); `nacht`, `daemmerung` und `abendrot` behalten `#3a463c` — in
Dämmerung und Abendrot trägt das Umgebungslicht das Bild (D118), und die Nacht braucht den Boden.
Zwischen Dämmerung und Nebelmorgen läuft die Farbe mit der Uhr.

## Das Licht des Renders im Tageslauf (D168)

`zielbild` lag seit D154 **ausserhalb** des Tageslaufs — nur per `?stimmung=zielbild` erreichbar,
im Spiel nie zu sehen. Jetzt ist es der Schlüssel `tag` bei 0,39, zwischen Dämmerung (0,26) und
Nebelmorgen (0,52). `STIMMUNG.tag` **ist** `STIMMUNG.zielbild` (dasselbe Objekt), damit
Messadresse und Tageslauf nie auseinanderlaufen. Die Sonne wandert dabei von Südwest-hoch über
Nordost-tief (13°) nach Ost — Vormittag, deshalb vor dem Nebelmorgen.

Zwei neue Bildtor-Fälle an den bestehenden Adressen:

```
  Felsmulde  tag   leer 0,0 %   dunkel 4,5 %   Median 0,103
  Stauwehr   tag   leer 0,0 %   dunkel 13,6 %  Median 0,065
```

Grundwert **von Hand** gesetzt, nachdem die Bilder angesehen waren (`.cache/bilder/d168_tor_*_tag.png`:
Szene geladen, Gebäude und Kanten da) — nicht per `--neu`, weil das die übrigen 14 Grundwerte
mitgeschrieben hätte, ohne dass sie sich geändert haben (G-134).

## Tag gegen Render — und warum der Schlagschatten nicht der Hebel ist (D169)

Seit D168 liegt das Licht des Renders im Tageslauf (`tag`, 0,39). Gemessen an beiden
Kamerastandpunkten, einmal über den Tageslauf, einmal über `?stimmung=zielbild`:

```
                     Median  dunkel  hell   Drittel oben/mitte/unten  sat oben/unten  Licht     Schatten
  Felsmulde  tag      0,048   32,1 %  31 %   0,220 / 0,141 / 0,064     0,34 / 0,50     #bda693   #120d08
  Felsmulde  zielbild 0,048   32,1 %  31 %   (identisch)
  Felsmulde  Render   0,015   58,0 %  29 %   0,225 / 0,123 / 0,044     0,42 / 0,74     #c0b5a8   #060300
  Stauwehr   tag      0,053   15,8 %   6 %   0,157 / 0,078 / 0,048     0,45 / 0,56     #b4a08d   #291d0f
  Stauwehr   Render   0,025   43,6 %  12 %   0,175 / 0,090 / 0,050     0,58 / 0,63     #d1c5b7   #0a0700
```

`tag` und `zielbild` sind bis auf die letzte Stelle gleich — der Schlüssel liegt exakt. Oben stimmt
das Bild (Drittel, Lichtfarbe an der Felsmulde). **Die Lücke ist der Schatten:** dreimal so viel
Dunkles im Render, und die Schattenfarbe dort ist fast schwarz.

Naheliegend war der Schlagschatten, denn `zielbild` erbt von `goldnebel` `schatten: 0,55`:

```
                     dunkel   unteres Drittel
  Felsmulde  0,55    32,1 %   0,064
             0,85    33,3 %   0,062
             1,0     34,2 %   0,061
  Stauwehr   0,55    15,8 %   0,048
             1,0     19,9 %   0,043      (Render 0,050)
```

Volle Schatten bringen zwei bis vier Punkte, nicht zwanzig. Die Schatten **sind** da; was sie
aufhellt, ist das Fülllicht (Umgebung 4,0, D159) — dasselbe, das die sonnenabgewandte Mauer vor
dem Schwarz bewahrt. Der nächste Hebel ist also Verdeckung **im** Fülllicht (Himmelsanteil je
Fläche), nicht die Sonne. Nichts geändert.

## Himmelsanteil im Fülllicht (D170)

D169 hatte gezeigt, dass der Schlagschatten nicht der Hebel ist. Die Gegenprobe ohne Fülllicht
(`?umgebung=0`, Stimmung `tag`, Bogenkamera):

```
                     Median  dunkel  Drittel oben/mitte/unten
  Felsmulde  Spiel    0,048   32,1 %  0,220 / 0,141 / 0,064
  Felsmulde  ohne     0,003   58,0 %  0,208 / 0,124 / 0,043
  Felsmulde  Render   0,015   58,0 %  0,225 / 0,123 / 0,044
  Stauwehr   ohne     0,022   47,9 %  0,139 / 0,049 / 0,019
  Stauwehr   Render   0,025   43,6 %  0,175 / 0,090 / 0,050
```

Ohne Fülllicht liegt die Felsmulde in Dunkelanteil und Dritteln fast auf dem Render — die Schatten
sind also da. Nur: Das Fülllicht war überall gleich stark, im Hof zwischen drei Mauern wie auf der
freien Krone. Cycles unterscheidet das über die Sichtbarkeit des Himmels.

`tools/himmel.ts` rechnet diese Sichtbarkeit je Ecke vorab (Strahlen gegen alle Set-Piece-Dreiecke,
Laub verdeckt halb) und legt sie als `_HIMMEL` in die Datei. `windmaterial.ts` dämpft damit nur
`indirectDiffuse` — das ist bei uns allein die Hemisphäre. Die Sonne bleibt unberührt.

```
  ?himmel=     Mauer (Median, linear)   Felsmulde dunkel   Stauwehr dunkel
  0 (vorher)        0,0155                  32,1 %             15,8 %
  0,5               0,0091                  38,4 %             18,4 %
  0,7               0,0069                  40,9 %             19,6 %
  1                 0,0042                  44,5 %             21,1 %
  Render            0,0071                  58,0 %             43,6 %
```

**Je Stimmung** (`Stimmung.himmelAnteil`): Tag, Nebelmorgen, Goldnebel 0,7 · Dämmerung, Abendrot 0,35 ·
**Nacht 0**. Mit 0,7 auch nachts wurde die Felsmulde zum Bildtor-Blocker (leer 8,1 %, Grenze 6,5) —
nachts ist das Fülllicht das einzige Licht; dieselbe Lage wie beim Hemisphärenboden (D167).

**0,7 ist die Vorgabe am Tag.** Voll wäre die Mauer dunkler als im Render, weil Cycles einen Teil des
fehlenden Himmelslichts über Bounces vom Boden zurückholt. Die Wahl trifft **eine** Fläche an
**einer** Kamera — sie ist gemessen, nicht allgemein bewiesen.

**Offen:** Das Gelände hat keinen Himmelsanteil. Am Stauwehr ist der dunkle Waldboden des Renders
Gelände, deshalb bewegt es sich dort kaum (16 → 20 %). Der nächste Schritt ist ein Himmelsraster
über dem Gelände in den Set-Piece-Zonen (Strahlen gegen Kronen und Mauern, 0,5 m Raster), das
der Bodenshader über die Weltlage liest.

## Himmelsanteil im Gelände (D171)

`tools/himmelboden.ts` legt um jedes Set-Piece ein Raster von 0,5 m (höchstens 200 × 200 m,
156 KB) und rechnet je Zelle 16 Strahlen vom Gelände nach oben gegen Mauern und Kronen (Laub halb).
Der Bodenshader liest es über die Weltlage und dämpft damit das Fülllicht wie `_HIMMEL` an den
Set-Pieces (gleiche Stärke `uHimmel`); zum Rahmenrand hin läuft es auf 1 aus.

```
                           Median  dunkel  Drittel oben/mitte/unten
  Stauwehr  D170 (0,7)      —      19,6 %   —
  Stauwehr  D171 (0,7)     0,049   21,0 %  0,154 / 0,074 / 0,045
  Stauwehr  D171 (1,0)     0,047   23,1 %  0,152 / 0,072 / 0,044
  Stauwehr  Render         0,025   43,6 %  0,175 / 0,090 / 0,050
  Felsmulde D171 (0,7)     0,033   41,4 %  0,217 / 0,134 / 0,056
```

**Befund:** Das Raster wirkt (+1,4 Punkte dunkel bei 0,7, +2 Punkte gegenüber D170 bei 1,0), ist
aber **nicht** der Hebel am Stauwehr. Das untere Drittel liegt schon auf dem Render (0,045 gegen
0,050); die Lücke ist die **Verteilung** — der Render hat tiefere Schatten *und* hellere Flecken
(mittleres Drittel 0,074 gegen 0,090). Im Mittel über den Blick ist der Waldboden offen (0,78):
105 Kronen auf 200 m decken wenig. Der nächste Hebel ist das Sonnenlicht durch die Kronen
(Schattenkarte/Sprenkel), nicht das Fülllicht.

## Sonne gegen Fülllicht (D172)

Drei Hebel am Stauwehr gegen den Render (dunkel 43,6 %, Drittel 0,175/0,090/0,050), Bogenkamera, `tag`:

```
                                          dunkel   Drittel oben/mitte/unten   Median
  D171 (Sonne 1,6, Fülllicht 4,0, 0,6)     21,0 %  0,154 / 0,074 / 0,045      0,049
  Schattenkarte 4096 über ±120 m           21,2 %  0,154 / 0,074 / 0,045      0,049   kein Hebel
  + Schlagschatten 1,0                     27,4 %  0,152 / 0,070 / 0,039      0,044   dunkler, nicht kontrastreicher
  Fülllicht 2,5 + Schatten 1,0             38,6 %  0,146 / 0,060 / 0,029      0,032   alles dunkler
  Sonne 3,2 + Fülllicht 2,5 + Schatten 1   29,2 %  0,176 / 0,093 / 0,052      0,059   Drittel treffen den Render
  Sonne 4,8 + Fülllicht 2,0 + Schatten 1   27,6 %  0,202 / 0,119 / 0,071      0,081   zu hell
  Felsmulde mit 3,2 / 2,5 / 1,0            51,6 %  0,216 / 0,133 / 0,054      0,017   (Render 58 %, 0,225/0,123/0,044, 0,015)
```

**Befund:** Bei 13° Sonnenhöhe trifft die Sonne flachen Boden mit sin 13° = 0,22. Mit Stärke 1,6 lag
der beschienene Waldboden kaum über dem Schatten, die Stammschatten des Renders fehlten im Bild ganz
(Gegenüberstellung angesehen, nicht nur gemessen). Nicht die Schatten waren zu schwach, sondern das
Licht dazwischen. `tag`/`zielbild` jetzt Sonne 3,2, Fülllicht 2,5, Schlagschatten 1,0; das Fülllicht
bleibt über den 2,0, an denen D159 die sonnenabgewandte Mauer schwarz sah — seit D170 dämpft der
Himmelsanteil es dort, wo Mauern und Kronen den Himmel verdecken. Bildtor 16 Fälle, 0 Blocker:
Stauwehr `tag` dunkel 43,2 % (Render 43,6), Felsmulde `tag` 40,3 %.

Neue Messparameter: `?sonne=` (Sonnenstärke), `?schattenkarte=Auflösung,halbe Kante`.

## Prüfung und Rückweg

- **Input:** benannte Szene, Kamera, Parameter und unveränderte Referenz.
- **Output:** neues Bild plus Messwerte; bei Code-/Asset-Änderungen grünes
  `make check` und erfolgreicher Build. Die Ergebnisse im Ledger belegen.
- **Fehlerfall:** fehlende Datei, falsche Metadaten, Browserfehler oder halber
  Ladezustand → Lauf nicht als Vergleich werten, Ursache beheben.
- **Rollback:** neue Zwischenprodukte separat belassen; ausschließlich die eigenen
  Code-/Asset-Änderungen rückgängig machen, Referenzen und fremde Änderungen erhalten.


## Kampf D173: Parade und neue Tiere

Kampfbot 60 Kämpfe je Zeile, Profil `parierend` (Block 0,09 s vor dem Aktiven, σ 0,05 s):

| Gegner | Klinge aufmerksam | Klinge parierend | Axt aufmerksam | Axt parierend |
|---|---|---|---|---|
| Wolf | 100 % / 16,1 s | 100 % / 3,5 s | 100 % / 12,5 s | 100 % / 17,8 s |
| Rudel (3 Wölfe) | 97 % | 42 % | 95 % | 0 % |
| Fuchs | 100 % / 12,2 s | 100 % / 3,2 s | 100 % / 10,4 s | 100 % / 11,2 s |
| Gams | 100 % / 40,0 s | 100 % / 5,5 s | 97 % / 54,1 s | 100 % / 20,7 s |

Nebelmorgen nach D173 (Bildtor): Felsflanke Median 0,146 (vorher 0,140), Grashang 0,102 (0,099), Felsmulde 0,059 mit 22,2 % dunkel (18,0 %).

## Scan-Hof D298

`?scanhof=1` aktiviert die zusammenhängende Scanprobe am Wohnhaus nahe1433/434 und schliesst `echt` sowie D297-Hausfront ein. Der direkte Gegenlauf verwendet deshalb `echt=1&hausfront=1&scanhof=0`. Tag/Stimmung, Sonne, Kamera und Bildgrösse bleiben gleich; Windphase und umhergehende Figuren sind nicht eingefroren. Neue Texturen werden nur im Probepfad als Materialien gebunden, gehören wie andere verwendete Materialbilder zum Offline-Precache. Verworfener Erdboden und redundante neue Prop-Normalen sind ausgenommen.

Neue, noch nicht vorhandene Assets bauen:

```bash
node tools/hofscans.mjs
node tools/hofscans.mjs props
node tools/hofscans.mjs kies
```

Die Ausgaben sind append-only: vorhandene Dateien führen zum Abbruch. Quellen, Autoren, Lizenzprüfung und SHA-256 sind in `public/material/hof-scans.json` beziehungsweise `hof-props.json` beziehungsweise `hof-kies.json` festgehalten.

Feste Vergleichskamera: `absetzen=1441,418,0`, `kamera=1440,36.8,421,1433,37.8,434`, `fov=60`, `stimmung=zielbild`. Gleiches Prüflicht auf beiden Seiten: `umgebung=6&sonne=0.8&umlichtstaerke=1.2&schatten=0.4`. Die zusätzliche Strassenansicht behält die ursprünglichen Lichtwerte; beide Varianten je Ansicht identisch. Kosten mit `tools/mess/vergleich.mjs` in isolierten Läufen (12s, 960×540), Reihenfolge Vorgabe/Probe/Probe/Vorgabe; keine Bildaufnahmen während des Zeitfensters. Für Bewegung `tools/mess/lodlauf.mjs` ohne feste `kamera` verwenden, damit die Kamera tatsächlich mitläuft. Zahlen und Grenzen im Ledger D298.

`node tools/mess/hofladen.mjs <neuer-name> <0|1>` misst einen neuen Browserkontext ohne Service Worker: unmittelbare HTTP-Dateibytes, neue Hofkarten, Beobachtungsdauer bis Lade-HUD plus15sNachladefenster und Netzruhe. Das trennt den unmittelbar benötigten Datenumfang vom grösseren Offline-Precache. Lokaler HTTP-Server, keine Aussage über Internetbandbreite oder M1/Safari-Abnahme.

Die direkte Hof-Bewegung verwendet `absetzen=1444,419,150`: Blick0° bedeutet −Z und führt vom Hof weg. Galerie/Spiel-Link starten deshalb nach150°. Endstandberichte: `.cache/mess/d298-ende-{1,2,3,4}`, Ladeberichte `.cache/mess/d298-hofdaten-{0,1}`, Laufvideo `.cache/mess/d298-hof-bewegung`. Aus diesen Dateien baut `node tools/mess/hofgalerie.mjs <neuer-ordnername>` eine eigenständige HTML-Galerie mit eingebettetem Video und eine PNG-Tafel; bestehende Ordner werden nicht überschrieben.

## Hofvegetation D299

`scanhof=1&hofgruen=0` ist der D298-Gegenlauf, `hofgruen=1` die lokale Vegetationsprobe. Dieselben Hof-/Strassenkameras wie D298 verwenden. Die neue Probe trennt Bauminstanzen vor dem Chunking; ein einfaches Filtern im EZ-Renderer würde Aussengruppen mitverbergen und ist ausdrücklich ausgeschlossen. `ezbaum=1` bleibt der globale Gegenversuch.

```bash
node tools/mess/hofgruen.mjs neuer_hof_audit 1
node tools/mess/hofladen.mjs neuer_hof_datenlauf 1 hofgruen
```

Der Audit prüft nicht nur sichtbare EZ-Meshes, sondern lokale Originale, unveränderte Aussengruppen, fertige Deckungs-Mips und gemeinsame Farb-/Tiefenkarten. Kosten separat in der Folge0/1/1/0 mit `vergleich.mjs`, keine Video-/Szenensonden währenddessen. Blattkarten/Geometrien gehören zu vorhandenen Quellen; neue Strauchformen werden deterministisch erzeugt. Für Bewegung `1444,419,150`,12s mit Schwenk und `ezdiagnose=1` verwenden. Eine bestandene Verwaltungssonde belegt keine flimmerfreien Kartenränder.

Schnelle Mehrfachwechsel im lokalen Modus lassen sich mit dem optionalen URL-Parameter reproduzieren:

```bash
node tools/mess/ezdreifach.mjs neuer_hof_dreifach 'absetzen=1444,419,150&ezbaum=0&hofgruen=1'
node tools/mess/hofgalerie.mjs neuer_hofvergleich tools/mess/hofgruen-vergleich.json
```

Die Galerie-Konfiguration verweist auf die abgeschlossenen D299-Berichte/Bilder. Für neue Reihen die Konfiguration auf neue Dateinamen umstellen. Das eingebettete Video beginnt automatisch beim letzten12,7s-Ausschnitt der Aufzeichnung; Ladephase und historische Originalvideos bleiben erhalten.

## Blattkanten D300

Historischer D300-Vergleich: Seit D301 zusätzlich `blattverlauf=0` setzen, um diesen Stand wiederherzustellen.

`hofgruen=1&blattruhe=0` ist der D299-Gegenlauf; `hofgruen=1` nutzt zentrierte Alpha-to-Coverage-Kanten bei aktivem MSAA und vollständige Mips der EZ-Einzelkarten. `msaa=0` nimmt nur die Sample-Deckung heraus; `mips=0` behält die bisherige Sechsstufenkette. Strauchatlas, TAA, Geometrien, Wind und LOD-Abstände bleiben unverändert. Schattenkarten sind nicht multisampelt: `onBeforeShadow` bewahrt die Quellschwelle auch nach der three.js-Vorbereitung (Nadeln0,3 statt pauschal0,5).

```bash
node tools/mess/blattlauf.mjs neuer_blatt_vor 0 taa
node tools/mess/blattlauf.mjs neuer_blatt_nach 1 taa
node tools/mess/hofgruen.mjs neuer_blatt_audit 1
node tools/mess/hofgruen.mjs neuer_blatt_ohne_msaa 1 'msaa=0'
node tools/mess/blattlauf.mjs neue_kronenfahrt_vor 0 fahrt
node tools/mess/blattlauf.mjs neue_kronenfahrt_nach 1 fahrt
node tools/mess/blattgalerie.mjs neuer_blattvergleich .cache/mess/neuer_blatt_vor .cache/mess/neuer_blatt_nach .cache/mess/lauf_vor .cache/mess/lauf_nach .cache/mess/neue_kronenfahrt_vor .cache/mess/neue_kronenfahrt_nach
```

Die isolierte Blattprobe hält Kamera und Winduniformen fest und zeichnet nach48Aufwärmbildern24einzelne TAA-Bilder. Sie misst den mittleren absoluten Abstand vom zeitlichen Pixelmittel in einem vorher festgelegten Kronenfeld (x20/y25/550×240, Bild960×540, RGB0–255). Kein FPS-Lauf und kein Beweis für ruhigen Wind oder alle Entfernungen. Der Standardmodus `subpixel` verschiebt stattdessen ohne TAA die Projektion0…1…0Pixel; sein bilinearer Restfehler ist eine andere Diagnose und nicht mit der TAA-Schwankung vergleichbar. Das Messwerkzeug setzt die Windzeit hinter alte Blendbeginne, damit keine abgeschlossene LOD-Blende zurückgespult wird; die Zeitsteuerung gilt nur im Messbrowser.

Bewegung wieder mit `lodlauf.mjs`, Start1444,419,150,12s, denselben Lichtwerten und `schwenk-dialog` auf beiden Seiten; nur `blattruhe=0|1` variieren. Wind und Figuren laufen dabei unabhängig. Bildzeiten separat mit `vergleich.mjs`, vier isolierte Läufe0/1/1/0. Die Videos/Szenensonden belasten den Renderer und taugen nicht als Kostenvergleich. Neue Ergebnisordner erhalten; keine D299-Baseline ersetzen.

Der ergänzende Modus `fahrt` hält die Kronen im Blick:96Einzelbilder mit aktiver TAA, Kamera entlang4mStrasse plus1,2mSeitwärtsbogen und gleiche Windphase je Bildnummer (4sSpielzeit mit24Schritten/s). Das ist eine geskriptete Rendererfahrt; der unabhängige Spiellauf prüft zusätzlich Bewegung und LOD-Verwaltung. Die Galerie zeigt diese Fahrt bei halber Geschwindigkeit sowie eine zweifache Detail-Zeitlupe und den normalen Hoflauf. Detail-/Kronenvideos mit verlustfreier VP9-Quantisierung und voller Farbauflösung, damit die Kompression feine Pixelwechsel nicht verschluckt; RGB→YUV-Farbraumwandlung bleibt. Bestehende Ordner werden verweigert. Werkzeugvoraussetzungen: Playwright wie die übrigen Messläufe sowie `ffmpeg`/`ffprobe` zum Zusammenstellen.


## Blattverlauf D301

Gegenprobe `hofgruen=1&blattruhe=1&blattverlauf=0` ist D300, die neue Probe nimmt `blattverlauf=1`. Ohne Hofprobe greift die Änderung nicht; `blattruhe=0` erhält auch weiterhin den D299-Rückfall. Kameras, Licht, Wind, Texturen, Geometrien und LOD-Abstände bleiben identisch.

Die Verdeckung nutzt vier Tiefennachbarn statt Bildschirm-Ableitungen über Blatt-/Himmelsprünge. Nicht verlässlich rekonstruierbare Flächen erhalten dort keine zusätzliche Bildschirm-Verdeckung; gebackene AO und Sonnenschatten bleiben bestehen. Die Degenerationsprüfung skaliert mit dem Flächenmaß, damit kleine nahe Flächen bei hoher Auflösung erhalten bleiben. Das direkte Phong-Glanzglied entfällt bei den EZ-Blattkarten: schwarze Glanzfarbe allein entfernt den Fresnel-Glanz im Streiflicht nicht.

Die TAA integriert das aktuelle Farbsample an Tiefenkanten mit einem 3×3-Binomialkern (Mitte4/Achsen2/Ecken1, Summe16) in derselben Karis-Stauchung wie die bestehende History. Das verwendet die vorhandenen neun Farbabfragen, zusätzlich die neun Tiefenwerte des Umfelds. Die Maske nimmt das Maximum sechs relativer zweiter Tiefendifferenzen im 3×3-Feld; lineare Tiefenneigungen ergeben0. Das ist eine Tiefenkantenkennung, keine sichere Laubsegmentierung: auch Silhouetten anderer Objekte können lokal geglättet werden. Die ursprünglichen Farbgrenzen, Reprojektion und History-Mischung bleiben erhalten. In der Bildprüfung deshalb Zweige, Dach-/Fensterkanten, Halos und lokale Unschärfe gegen D300 prüfen.

```bash
node tools/mess/aonormale.mjs
node tools/mess/blattglanz.mjs
node tools/mess/taamaske.mjs
node tools/mess/blattlauf.mjs neuer_d300 1 taa 'blattverlauf=0'
node tools/mess/blattlauf.mjs neuer_d301 1 taa 'blattverlauf=1'
node tools/mess/blattlauf.mjs neue_fahrt_d300 1 fahrt 'blattverlauf=0'
node tools/mess/blattlauf.mjs neue_fahrt_d301 1 fahrt 'blattverlauf=1'
```

Die GPU-Regressionen führen den tatsächlich exportierten GLSL-Helfer beziehungsweise den transpilierten Material-Hook mit dem echten three.js-Renderer aus; kein Vergleich mit Quelltextmustern. Für die ruhende TAA-Probe zeichnet `blattlauf.mjs` seit D301 nach96Aufwärmbildern48Bilder, also drei vollständige16er-AO-Zyklen. Direkte Prozentvergleiche nur innerhalb derselben neuen Reihe; alte24-Bilder-Berichte aus D300 bleiben historische Belege. `extra`/`parameter` speichern die tatsächlich angefragten Schalter. `messglanz=0` ist eine lokale Diagnose des Messwerkzeugs, kein Spielschalter.

Die geskriptete96-Bilder-Kronenfahrt und der normale12s-Hoflauf bleiben getrennte Belege. Galerie mit vier oder optional sechs Eingabeordnern wie D300, zusätzlich `--staende=D300,D301`; sie übernimmt24oder48Bilder aus den Berichten und prüft gleiche Anzahlen. Bestehende Ausgaben werden verweigert. Bildzeiten weiterhin separat ohne Video/Sonden und ohne parallel laufende Renderer messen.


## Restflimmern D301

Seit D302 für historische D301-/D300-/D299-Gegenläufe zusätzlich `strauchweit=0` setzen.

`hofgruen=1&blattruhe=1&blattverlauf=0` stellt D300 wieder her. `blattverlauf=1` nutzt die D301-Probe: AO-Flächen aus verträglichen Tiefennachbarn, vollständige Herausnahme unzuverlässiger Bildschirm-AO an Feinstruktur, matte EZ-Blätter einschließlich Fresnel-Anteil und ein tiefenkantengeführter TAA-Vorfilter. `blattruhe=0` bleibt D299; ohne Hofprobe gilt der bisherige Spielpfad.

Der Vorfilter integriert die vorhandenen neun Farbproben mit Gewichten4/2/1 in der Karis-Stauchung. Die Kantenmaske verwendet sechs relative zweite Tiefendifferenzen im3×3Umfeld statt einer sprunghaften Mittelpunktklassifizierung. Das ist keine sichere Laubsegmentierung: Auch Silhouetten anderer Objekte können reagieren. Geschichte, Reprojektion, TAA-Mischgewicht, Licht, Wind, LOD-Abstände und Texturen bleiben unverändert. Die räumliche Integration beruhigt Kanten auf Kosten sichtbar weicherer Feinstruktur; deshalb nicht nur den Schwankungswert beurteilen, sondern Blätter, Zweige, Gras, Materialdetails und mögliche Farbsäume in Bewegung vergleichen.

```bash
node tools/mess/aonormale.mjs
node tools/mess/taamaske.mjs
node tools/mess/blattglanz.mjs
node tools/mess/blattlauf.mjs neue_d301_vor 1 taa 'blattverlauf=0'
node tools/mess/blattlauf.mjs neue_d301_nach 1 taa 'blattverlauf=1'
node tools/mess/blattlauf.mjs neue_d301_fahrt_vor 1 fahrt 'blattverlauf=0'
node tools/mess/blattlauf.mjs neue_d301_fahrt_nach 1 fahrt 'blattverlauf=1'
node tools/mess/blattgalerie.mjs neuer_d301_vergleich .cache/mess/neue_d301_vor .cache/mess/neue_d301_nach .cache/mess/lauf_d300 .cache/mess/lauf_d301 .cache/mess/neue_d301_fahrt_vor .cache/mess/neue_d301_fahrt_nach --staende=D300,D301
```

Die GPU-Proben führen echte Produktionsfunktionen aus: AO auf Float-Tiefentexturen (auch kleine nahe Flächen), Kantenmaske auf Tiefenfeldern und der originale Three-Phong-Hook bei schwarzer Diffus-/Glanzfarbe unter Streiflicht. Phong zeigt dort trotz schwarzer Glanzfarbe ein helles Fresnel-Signal; der matte Shader muss schwarz bleiben. Keine Code-Textvergleiche als Ersatz für Zeichentests.

D301 verlängert die statische Blattprobe auf48Bilder nach96Aufwärmbildern: drei vollständige16erAO-Musterzyklen statt der älteren24Bilder. Vergleiche nur neue Reihen mit gleicher Bildanzahl; alte D300-Werte nicht direkt dagegen rechnen. Das Spiel-Bundle wird in den neueren Berichten unter `programme` mitgeführt. Diagnosen `ao=0`, `schatten=0` und der rein im Messbrowser wirkende Zusatz `messglanz=0` bleiben Untersuchungen, keine veröffentlichte Qualitätsstufe.


## Strauch-Fernwechsel D302

`hofgruen=1&strauchweit=0` ist D301, `strauchweit=1` behält die lokalen Hof-Strauchformen auch fern. Der Strauch hat bereits760Dreiecke; statt einer neuen Reduktionsform wird die vorhandene Geometrie und das Material aus dem Cache über beide Verwaltungen geteilt. Varianten und Schattenempfang werden im Fernbündel getrennt, Transformationen und Farben bleiben aus denselben Instanzen. Keine neue Textur oder globale Busch-Übernahme: die Auswahl bleibt der D299-Schnitt von Chunk-Hüllkreis und100mHofkreis, kein exakter100mInstanzschnitt.

```bash
node tools/mess/strauchlauf.mjs neue_strauch_vor 0
node tools/mess/strauchlauf.mjs neue_strauch_nach 1
node tools/mess/strauchlauf.mjs neue_strauch_detail_vor 0 freigestellt
node tools/mess/strauchlauf.mjs neue_strauch_detail_nach 1 freigestellt
node tools/mess/strauchgalerie.mjs neuer_strauchvergleich .cache/mess/neue_strauch_detail_vor .cache/mess/neue_strauch_detail_nach .cache/mess/normalspiel
```

Die Probe verfolgt denselben vorhandenen Strauch1437,6501/424,8656 in120Einzelbildern mit gleicher Windphase: erhöhte10Grad-Telekamera, XZ-Abstand235→100→235m, Höhe99m, Blickziel35,5m. Das XZ-Verwaltungslimit und der tatsächliche Abstand zum Strauch sind wegen der70mChunks und des60mFernankers verschieden. Deshalb echte Verwaltungsstufen aus den Mesheinträgen erfassen, nicht allein eine vermeintliche110/176mSchwelle behaupten. JSON speichert auch Geometrie-/Materialidentität und die Kombination aus Matrix, Farbe, Schattenempfang. NeueProbe fordert durchgängig ein Ziel, eine Geometrie, ein Material, identische Eigenschaften sowie mindestens Mittel- und Fernverwaltung.

Im normalen Fernblick wird der kleine Strauch häufig von Gebäuden und Kronen verdeckt. `freigestellt` blendet nur im Messbrowser große Prop-Bäume einschließlich ihrer Schatten aus; das muss die Galerie ausdrücklich nennen und ist keine Gesamtbild-Abnahme. Normaler Spielclip separat ohne diese Freistellung. Galerie: synchrones10sVideo bei halber Geschwindigkeit,4facherDetailausschnitt mit nächster Nachbarschaft, zusätzliche normale12,7sSpielaufnahme. Die Bildtafel wählt die nächste noch gemeinsame Fernprobe und die engste Annäherung, nicht beliebige Framezahlen. Neue Dateinamen erhalten; keine alten Ausgaben überschreiben.

Kosten mit `vergleich.mjs` ohne Screenshots/Video/Szenensonden im12sZeitfenster, vollständige Szene und gleiche erhöhte Fernkamera10Grad, Reihenfolge0/1/1/0. Keine FPS-Aussage aus dem schrittweise aufgenommenen Tele-Video: dort bremsen die Bildschirmfotos die Anzeige. Auch eine ruhige Form belegt keine allgemeine Blattflimmerfreiheit; D301 bleibt unverändert.


## D303 — Referenzhaus im vollständigen Hof

Gegenprobe ist D302 (`hofgruen=1&referenzhaus=0`), Kandidat
`hofgruen=1&referenzhaus=1`. Nur Gebäude297 wird geändert. Beide verwenden
`zielbild`, Zeit0,26 und dieselben angeglichenen Lichtwerte der Hofprobe
(Umgebung6, Sonne0,8, Umlicht1,2, Schatten0,4); kein neues Lichtprofil.

## Referenzhaus am Hof (D303)

```bash
node tools/mess/hauslauf.mjs <neuer-vorher-name> 0 fahrt
node tools/mess/hauslauf.mjs <neuer-nachher-name> 1 fahrt
node tools/mess/hausgalerie.mjs <neuer-galeriename> <vorher-name> <nachher-name> [spieltest.webm]
```

144Bilder bei1280×720/DPR1 und60Grad Blickfeld:96Bilder Annäherung vom
Hofweg mit normaler Verfolgerkamerahöhe, dann Schnitt zu48Bildern am Eingang
auf Augenhöhe. Beide Seiten mit identischer Kamera- und Shader-Windfolge;
Figuren bewegen sich unabhängig. Keine Bäume oder Nachbarhäuser ausgeblendet.
Die enge Eingangsansicht liegt unter dem bestehenden Dach des Vorderhauses;
das ist reale Verdeckung und wird nicht für den Vergleich entfernt. Der Schnitt
ist kein LOD-Wechsel.32Aufwärmbilder am Schnitt vermeiden Kamerageschichte im TAA.
Die verlustfreien VP9-Clips sind eine reproduzierbare Qualitätsprobe, kein
Geschwindigkeitsbeleg. Ein separater Lauf ohne feste Kamera prüft die normale
Spielsteuerung. FPS mit `vergleich.mjs` separat ohne Video/Bildsonden messen.
Historische Ausgaben bleiben erhalten; bestehende Zielnamen werden abgewiesen.


## D304 — Bauteile auf das Hofensemble übertragen

Gegenprobe `hofgruen=1&referenzhaus=1&hofhaeuser=0` zeigt D303 mit nur einem
Referenzhaus. Kandidat `hofgruen=1&referenzhaus=1&hofhaeuser=1` überträgt die
Bauteile auf acht Wohnhäuser in35m um den Hof (297/301/307/308/320/344/345/346).
Garagen bleiben bei ihrer bisherigen Ausführung; alle Grundrisse werden für
freie Eingänge berücksichtigt. Der verdeckte D303-Eingang an297 wird dabei auf
eine freie Straßenfassade verlegt. Auswahl nur beim Weltaufbau, keine Erzeugung
von Bauteilen pro Frame; Häuser bleiben im vorhandenen Kachelmesh/Material.

```bash
node tools/mess/hauslauf.mjs <neuer-vorher-name> 0 fahrt hof
node tools/mess/hauslauf.mjs <neuer-nachher-name> 1 fahrt hof
node tools/mess/hausgalerie.mjs <neue-galerie> <vorher-name> <nachher-name> [spieltest.webm]
```

Profil `hof`:216Bilder/9s bei24Bildern/s,1280×720/DPR1, drei identische
Kamerafahrten mit je72Bildern und60Grad Blickfeld. Erste Ansicht wie D303 vom
Hofweg; zweite von1447/430→1447/436 auf die gegenüberliegenden Häuser; dritte
von1454/447→1457/453 auf320/344. Kamerahöhen36,4–36,8m in Weltkoordinaten,
keine Telekamera oder freigestellten Objekte.32Aufwärmbilder an jedem Schnitt,
gleiche Shader-Windphase je Bild; Figuren laufen unabhängig. `stand hof` dient
nur der Vorprüfung; die endgültige Bildfolge bleibt ein eigener neuer Lauf.
Normales Spiel ohne feste Kamera und FPS separat ohne Video/Bildsonden prüfen.

D304-Endstand: `.cache/mess/d304-hof-vor` / `d304-hof-nach`; Galerie
`.cache/bilder/d304-hofvergleich-final-v2/vergleich.html`. Normaler Spieltest
`d304-spieltest`, Start1447/430/200 ohne feste Kamera,12s/25Sonden,94Baumwechsel,
0Browser-/Duplikat-/Blend-/Wartefehler. Kosten `d304-kosten-{1,2,3,4}`
mit gleicher Kamera1447/36,4/436→1457/38/432 und60Grad,960×540:0/1/1/0
26,44/23,06/23,08/25,11FPS; p9583,4/100,7/115,7/99,9ms. Lokal rund10,5%
weniger FPS, kein allgemeiner Benchmark und kein Geschwindigkeitsvorteil.

Der Galerie-Spiel-Link startet frei auf1447/430/200. Der ursprüngliche stationäre
Aufnahmeanker1432/423 liegt in Garage352; die Kamerafahrten selbst liegen außerhalb
der Grundrisse. Die getrennte Aufnahme mit echter Spielsteuerung startet ebenfalls
auf dem freien Weg1447/430/200.

## D305 — gleiche Hofhäuser mit geteilten Eckpunkten und gesparter Materialarbeit

Gegenprobe `hofgruen=1&hofhaeuser=1&hauskompakt=0`, Kandidat
`hofgruen=1&hofhaeuser=1&hauskompakt=1`. Beide enthalten sämtliche D304-Bauteile
und korrigierten Eingänge. `hausshader=0` bei Kandidat1 isoliert die
Geometrieindexierung; der vollständig überlagerte Farbstapel bleibt dann aktiv.
Für historische D304-Rezepte `hauskompakt=0` ergänzen.

```bash
node tools/mess/hauslauf.mjs <neuer-vorher-name> 0 fahrt kompakt
node tools/mess/hauslauf.mjs <neuer-nachher-name> 1 fahrt kompakt
node tools/mess/hausgalerie.mjs <neue-galerie> <vorher-name> <nachher-name> [spieltest.webm]
```

Gleiche216Bild-Folge wie D304, drei72Bild-Ansichten,32Aufwärmbilder an den
Schnitten. Berichte enthalten zusätzlich die geladenen Haus-/Gartenpuffer
(Vertexeinträge, Dreiecke, Attribut-/Indexbytes). Diese zählen keine Texturen
und sind keine Messung des gesamten GPU-Speichers. Durch die unabhängigen
Figuren und Windschatten sind Rendererbilder kein bitgleicher Datenbeweis;
der kommt aus den Dreiecks-/Attributtests. Kein Bauteil für die Aufnahme
ausgeblendet. Separater Spiellauf und isolierte Kostenmessungen bleiben nötig.

Endstand: `.cache/mess/d305-hof-vor`/`d305-hof-nach`; Galerie
`.cache/bilder/d305-hofvergleich-final/vergleich.html`. Haus-/Gartenpuffer
69.911.040→54.551.712Byte,Vertexeinträge1.092.360→784.098,364.120Dreiecke
unverändert. Kein Gesamt-GPU-Speicherwert. Normaler12s-Lauf `d305-spieltest`
mit25Sonden/90Baumwechseln,0Browser-/Duplikat-/Blend-/Wartefehler.

Vier isolierte12s-Kostenläufe0/1/1/0 (`d305-kosten-{1,2,3,4}`) unter derselben
D304-Straßenkamera960×540:24,11/26,54/28,51/25,61FPS,
p95100,5/84,4/67,7/85,2ms. Mittel24,86→27,53FPS, lokal+10,7%.
AlleMediane33,3ms; Systemlast und kleine Stichprobe begrenzen die Aussage.
Dreiecke/Renderaufrufe jeweils7.644.993/656 einschließlich Renderpässen.

## D306 — Hoflauben und Pflanzkästen

Beide Varianten enthalten D305 (`hofgruen=1&hofhaeuser=1&hauskompakt=1`),
nur `hoflauben=0/1` unterscheidet sie. Keine neue Beleuchtung und keine
globale Balkonänderung. Das bisherige rote/grüne Quaderband wird an vorhandenen
Hoflauben durch getrennte Kästen und körperliche Brüstungsbretter ersetzt.

```bash
node tools/mess/hauslauf.mjs <neuer-vorher-name> 0 fahrt lauben
node tools/mess/hauslauf.mjs <neuer-nachher-name> 1 fahrt lauben
node tools/mess/hausgalerie.mjs <neue-galerie> <vorher-name> <nachher-name> [spieltest.webm]
```

Gleiche216Bild-Kamerafolge und60Grad wie D304/D305. Drei normale Ansichten,
keine Telekamera, keine freigestellten Bäume oder Nachbarhäuser. Die letzte
Ansicht zeigt die Laube am unteren Hof. Vorherige Detail-Entwürfe bleiben
als `d306-hof-stand1`(kantigeres Laub) und `d306-hof-stand2`(runde Endform)
erhalten. Endaufnahme/Performance getrennt durchführen; die Anzahl zusätzlicher
Dreiecke allein ist keine Aussage über den FPS-Mehrpreis.

D306-Endstand: `.cache/mess/d306-hof-vor` / `d306-hof-nach`, Galerie
`.cache/bilder/d306-hofvergleich-final/vergleich.html`, separater Spiellauf
`d306-spieltest` ab1447/430/200 (12s,25Sonden/90Baumwechsel,0Fehler).
Sieben vorhandene Lauben mit29getrennten Kästen; Haus320 bleibt ohne Balkon.
Haus-/Gartendreiecke364.120→374.100, Puffer54.551.712→56.409.584Byte.

Vier isolierte12s-Läufe0/1/1/0 (`d306-kosten-{1,2,3,4}`) unter derselben
D304/D305-Straßenkamera960×540:30,88/31,41/28,84/31,00FPS,
p9566,6/66,7/83,3/66,7ms. Mittel30,94→30,13FPS, lokal−2,6%;
kleine Stichprobe und Systemlast, kein allgemeiner Gerätebenchmark.
Renderaufrufe656jeweils; gezählte Dreiecke einschließlich Renderpässen
7.644.993→7.664.953.

### Hofwiese am Modellhof 708 (D490)

Am Startpunkt des D489-Anlaufs vergleicht die Probe ein 300 × 145 Pixel großes Wiesenfeld links unterhalb des Hauses. `subpixel` verschiebt die Projektion bei festem Wind um bis zu einen Pixel. `taa` prüft 48 Bilder mit zeitlicher Kantenglättung bei ruhender Kamera. Die Werte beschreiben die Schwankung der Pixelkanäle (0–255). Die Aufnahme mit ausgeblendetem Grasteppich zeigt, wie viel der übrige Bildinhalt beiträgt.

```sh
node tools/mess/blattlauf.mjs hof708-raster 1 subpixel '' hof708
node tools/mess/blattlauf.mjs hof708-raster-ohne-gras 1 subpixel 'aus=teppich' hof708
node tools/mess/blattlauf.mjs hof708-zeitlich 1 taa '' hof708
```

Der Gang mit W folgt anschließend der normalen Spielkamera wie in D489. Bildzeiten separat ohne Aufnahme messen.

D489 → D490 am M1: Der mittlere absolute Fehler der Subpixelprobe sank von 14,35 auf 8,81 (Vergleich ohne Grasteppich 1,58). Die mittlere zeitliche Schwankung bei aktivem TAA sank von 2,43 auf 0,50 (ohne Grasteppich 0,44). Die PNG-Folgen liegen unter `.cache/mess/d490-*`, der spielbare Kameravergleich unter `.cache/bilder/D490/`.

### Weststraße und Hofeingang (D491)

`MESS_HEAP=1 node tools/mess/vergleich.mjs <neuer-name> '&ziel=milbinger' hofwest 4173` führt den 152-m-Gang unter dem CDP-Heap-Profiler aus. Die 32-KiB-Stichprobe umfasst freigegebene Objekte. Für Bildzeitvergleiche dieselbe Route ohne Profiler verwenden. Die geschätzte Allokation je Bild sank von 699,4 auf 489,9 KiB (`.cache/mess/d491-heap-vor/` und `.cache/mess/d491-heap-kombi/`).

Der Vorhang sitzt im offenen Fenster neben dem Eingang von Gebäude 708. Für die Detailaufnahme bei `hofbau=1&echt=1&zeit=.26` stehen Auge und Blickziel bei `kamera=219.195,176.191,241.949,222.391,175.871,239.103`, Bildwinkel 42°. Der Anlauf bei `absetzen=189,231,-94` und die Standkamera entsprechen D490. Standbilder und Film liegen in `.cache/bilder/D491/`.

### Hofgras und Gewandsaum (D492)

Im D491-Originalfilm erscheint bei 22,48 s ein gelbgrüner Fleck links unten vor dem dunklen Hofboden. Einzeln gerenderte Grasgruppen reproduzieren den extrem hellen Pixel bereits im linearen Szenenbild. Bloom verbreitert ihn. Beim synchronen Vergleich laufen Kamera, Wind und Detailstufen einmal pro Bild weiter, während beide Materialvarianten denselben Zustand zeichnen. Die Änderung beschränkt sich auf die Interpolation der Halmwerte an den vom Dreieck bedeckten MSAA-Proben.

Bei gleicher Kamera und gleichem Wind lag das Maximum im grünen Kanal der Bloom-Quelle vor der Korrektur bei 26,97 und danach bei 0 (73 Bildpaare, untere 65 % des Bilds). Ein unabhängiger Lauf mit dem geänderten Shader ergab in 335 Bildern ebenfalls keine Spitze. Der automatische Test kontrolliert alle drei Farbkanäle sowie die Beteiligung beider Grasstufen.

`node tools/mess/hofblitz.mjs 4173 .cache/mess/hofblitz` prüft den Vordergrund im Spiel. Der Pixelabruf synchronisiert CPU und GPU. Bildzeiten stammen deshalb weiter aus den beiden getrennten 152-m-Läufen des Hoftests.

`npx tsx tests/heldmaterial.test.ts` lädt beide Körper, beide Tuniken und die jeweiligen leichten Modelle. Der Test misst den Saum mit Skinning im Raum der Figur. Bei 3 m/s beträgt die größte Abweichung von der Ruhepose je Modell 4,3–5,3 cm. Geprüft werden auch Wendung, Landung, Naht, Sichtkugel und vollständige Rückkehr in die Ruhepose. Ausgelenkt wird das untere Drittel des Gewands. Es handelt sich um sechs kombinierte Verformungen mit gedämpfter Rückstellung.

Für die Filmaufnahme steuert `node tools/mess/stofflauf.mjs .cache/bilder/D492/spielerin-nachher spielerin nachher` die echte Figur bei fester Aufnahmeuhr. Für den Gegenlauf zweimal `nachher` durch `vorher` ersetzen. `bewohnerin` wählt den autonomen Weg von Hofbesitzerin Tremmel. Die Kameras und der Weltstand bleiben je Paar gleich. `?kleiderfall=0` schaltet die Verformung zum Vergleich aus.

### Figurenlicht und Stoff bei der Wende (D493)

Für die Wanderin bei der Weststraße und Hofbesitzerin Tremmel dieselben Spielposen, Kameras und Tageszeiten in den Builds D492 und D493 vergleichen (Bilder in `.cache/bilder/D493/`). Der Figurenrand in D492 wurde unabhängig vom Lichteinfall zum indirekten Glanz addiert. Der zusätzliche Hautanteil berücksichtigte den Sonnenschatten nicht. Im neuen Stand nutzen Haut, Haar und Kleidung die Lichtquellen, Schatten und Umgebung der Szene. Axt, Klinge und Speer empfangen am Körper und in der Hand die Schatten der Szene. Beim Wechseln oder Wegstecken wird die Emission der vorigen Waffe zurückgesetzt, da beide Darstellungen dasselbe Material teilen. Die Farbe des Hautmaterials und die vorhandenen Stofftexturen bleiben erhalten.

Im inneren Silhouettenstreifen der Wanderin (1,4–5 px) sank der mittlere Helligkeitswert bei Tag von 101,66 auf 63,37 (Skala 0–255, 26.983 gemeinsame Pixel in vier Posen). Bei Tremmel ergaben fünf Posen 101,32 und 61,63. In einer Nachtpose ergaben sich 14,05 und 5,44. Für die Auswertung wurden nur Bilder mit gleichem Hintergrundlicht herangezogen: 4–28 px außerhalb der Figur betrug die Helligkeitsdifferenz am 90. Perzentil höchstens eine Stufe.

`npx tsx tests/heldmaterial.test.ts` prüft auch die Trägheit des Gewands an allen acht Modellen. Nach einer abrupten Wende um 90° muss der Saum im ersten Bild bei 60 Hz mindestens 95 % seines bisherigen Ausschlags in derselben Weltrichtung behalten. Die Auslenkung ist beim diagonalen Sprint auf denselben Radius begrenzt wie beim Geradeauslaufen. Zusammensetzung und Anzahl der Verformungen bleiben gleich.

Beim Einblenden der Hauskacheln erschienen im CPU-Profil wiederholte Bodenhöhenabfragen für Eckpunkte benachbarter Dreiecke. Acht zuletzt verwendete Koordinatenpaare genügten, um die Zahl der Abfragen über die verglichenen Hof- und Straßenmodelle von 816.649 auf 297.533 zu senken. Die Geometrieattribute stimmten byteweise überein.

Die Fußsetzung nutzt die Elternkette der angeforderten Knochen. Der anschließende Renderdurchlauf aktualisiert die vollständige Figur mit ihrer Sicht- und Schattenhülle. Der Material- und Posentest vergleicht die sechs Beingelenke auf einem gedrehten Hang mit dem Ausgangsstand.

### Weststraße, Haus 506 und Sohlenkontakt (D494)

Haus 506 trägt drei amtliche Dachkörper. Im Öntal-Bestand stehen für Haupt- und Nebenkörper die Trauf-/Firstmaße 6,56/9,67 m, 2,68/4,27 m und 2,78/4,35 m. Die Firstdeckung baut zusätzlich auf. Eingangslage, Fensterachsen und Speicherluke sind Entwurfsannahmen. Die Schäden stellen den späteren Weltzustand dar. Zugang und undichte Traufe sitzen an verschiedenen Fassadenseiten. Der Abfluss läuft durch den Garten bis zum unbefestigten Rand des OSM-Weges 198749032. Der gegenüberliegende Gehweg bleibt auf seiner kartierten Seite.

Die Kameraakte `tools/mess/weststrasse-blicke.json` enthält zwei Fahrten auf Augenhöhe (`haus` und `rinne`) sowie `sohlen`, eine bodennahe Begleitkamera bei kontinuierlichem W-Gehen. Vorher und nachher denselben Eintrag, die gleiche Aufnahmeuhr (25 Bilder/s), Ladezeit und Tageszeit verwenden. Für die Sohlennahaufnahme ist die zeitliche Kantenglättung auf beiden Seiten ausgeschaltet. Aufnahmen und beschriftete Vergleiche liegen unter `.cache/bilder/D494/`. Beispiel für einen neuen Ausgabeordner:

```sh
node tools/mess/ortsblick.mjs 'tools/mess/weststrasse-blicke.json#rinne' .cache/bilder/D494/rinne-pruefung 4173
```

`tests/hausfront.test.ts` misst Dach und Eingang am erzeugten Spielnetz. Der Sohlenvergleich in `tests/heldmaterial.test.ts` verwendet den originalen Gangclip und die Stiefelgeometrie. Hier sind jeweils Stützbein, Doppelstütz, Schwungfuß und der Höhenunterschied an der Fahrbahnkante maßgeblich.

Bei 120 Gangphasen am 23-%-/12-%-Hang mit 11 cm Bordhöhe sank die maximale Durchdringung der Spielerinnensohle von 164,6 auf 0,47 mm, bei der leichten Bäuerin von 174,4 auf 0,65 mm. Beim leichten Waldläufer blieben höchstens 1,45 mm. Das Stützbein hatte in diesen Proben höchstens 0,01 mm Luft. Die historischen Stufen D307–D347 sind mit `ortshaus=0` getrennt nachspielbar.

Beim Nachladen benutzt die Fußabfrage die ursprünglichen Straßenkacheln auch nach dem Zusammenfassen der Zeichenpuffer. Der Hausbau speichert exakte Geländehöhen für denselben Grundriss. Im direkten Vergleich von sechs Häusern stimmten alle 42 Geometrieattribute byteweise überein. Straßen-, Wasser- und Fallbänder lassen sich zwischen Attributkopien unterbrechen. `tests/kachelgruppen.test.ts` vergleicht diese Ausgabe auch für unindizierte Weggeometrie mit der synchronen Kopie.

Auf der 152-m-Route erzielte die Fassung mit gestaffelten Bandkopien 51,83/51,87 B/s, jeweils 33,4 ms p95 und Spitzen von 65,9/66,7 ms. Ein plus zwei Bilder über 50 ms überschreiten das gemeinsame Limit von zwei Bildern. Eine weitere Unterbrechung zwischen Hausbau und Verdichtung verbesserte die Messung nicht (48,96/49,95 B/s, Spitzen 183,3/152 ms) und wurde zurückgenommen. Zum Vergleich ergab der Kontrolllauf mit dem alten D493 auf demselben M1 45,17 B/s, p95 33,9 ms und 14 Bilder über 50 ms. Berichte: `.cache/mess/hoftest-1795767169778/`, `.cache/mess/hoftest-1795767584808/` und `.cache/mess/d494-kontrolle-d493/`.

### D496 · Bildzeit der Hofroute

Der Hof-Test fordert mindestens 50 B/s als Mittel **jeder einzelnen Fahrt**. Die acht Figurenmodelle teilen ihre Knochenpalette jeweils zwischen den passenden Körperteilen. Der größte gemessene Unterschied an den verformten Eckpunkten betrug 0,146 µm. Feste Kachelgruppen überspringen die Matrixaktualisierung, solange ihre Weltmatrix gleich bleibt. Die Messanzeige aktualisiert ausschließlich ihren Text. Bei vollständig ausgeblendeter Umgebungsverdeckung entfällt das Lesen der dafür vorgesehenen Texturproben. Der Gangvergleich bei gleicher Kamera liegt unter `.cache/bilder/D496/gehvergleich-felder.mp4`; seine Wiedergabebildrate dient nur der Sichtprüfung.

Die vier großen Stauwehrnetze behalten bei vollständiger Sicht einen Zeichenaufruf je Netz. Bei Teilsicht prüfen Spiel- und Schattenkamera bis zu neun räumliche Felder je Netz. Die CPU-Probe mit 82 nachgestellten Kamerablicken verwirft im Mittel 461.316 der 742.664 Dreiecke dieser vier Netze im Farbpass. Der GLB-Test prüft die Dreieckszahl, die Hüllboxen und die Bindung des Registers an die passende Quelldatei. Der Ort benutzt außerdem dieselbe PCF-Schattenkarte mit R8-Farbpuffer wie die Felsmulde. Lager- und Kampfton teilen sich ein Audiogerät.

Am M1 bei 960 × 540 erreichten beide 152-m-Fahrten mit vierfacher Szenenkantenglättung und der ursprünglichen Canvas-Konfiguration 51,67 und 53,44 B/s. Beide hatten 33,4 ms p95, jeweils ein Bild über 50 ms und Spitzen von 50,2 und 50,1 ms. Der deaktivierte Malfilter wird für diesen Ort aus dem Bildshader kompiliert. Bericht unter `.cache/mess/hoftest-1795782849165/ergebnis.json`. Zum Vergleich lag der Ausgangsstand bei 48,31 und 48,91 B/s. Die getrennte Probe mit zweifacher Abtastung im Zwischenstand lieferte 42,70 B/s und wurde verworfen.

Der getrennt aufgenommene Film aus Spielperspektive liegt unter `.cache/bilder/D496/hof-weststrasse.mp4` (36,23 s). Die Aufnahme belastet das Spiel zusätzlich. Im ersten unaufgezeichneten Messlauf erreichte der Hofabschnitt 49,0 B/s und die Weststraße 56,2 B/s, im zweiten 51,2 und 57,4 B/s. Der gesonderte HDR-Test zählte auf 48,9 m in 365 Bildern keine Lichtspitze über seinem Grenzwert.

Wiederholung mit identischem Build (Bericht `.cache/mess/hoftest-1795783340475/ergebnis.json`): 45,83 und 46,62 B/s, p95 34,0 und 33,9 ms, Spitzen 466,0 und 117,5 ms sowie 28 und 14 Bilder über 50 ms. Die Freigabe bleibt offen. Die 466-ms-Spitze lag bei x = 1391,0 und z = 412,1 im Hof.

### D497 · Richtungswechsel und Bildschärfe

`node tools/mess/hofausgabe.mjs <neuer-name> 4173` fährt Hof–Weststraße mit denselben zwölf Wegpunkten wie der Hof-Test. Ein GPU-Timer misst vom ersten Rendern der Spielszene bis zum Ende des Render-Callbacks. Chromium protokolliert die Ausgabe mit `Display::FrameDisplayed`. Eine gemeinsame Zeitmarke ordnet beide Spuren dem Spielerort zu. Der Richtungswechsel ist als Kreis mit Radius 6 m um (1391, 412) definiert. GPU-Arbeit und Präsentation können sich überlappen. Gemessen wird im Headless-Compositor, der physische Bildschirm ist nicht Teil der Messung. Für die FPS-Abnahme läuft der Hof-Test separat ohne Tracing oder Aufnahme.

Beim Ausgangsstand D496 dauerte die längste Ausgabelücke im Kreis 366,65 ms. Gleichzeitig dauerte Chromiums Übergabe der Overlay-Flächen 361,62 ms bei rund 0,4 ms CPU-Zeit auf dem betreffenden Thread. Für die Szene lag die GPU-Zeit im Kreis bei 49,09 ms p95 und 157,64 ms Spitze. Die Zeitreihen liegen unter `.cache/mess/d497-ausgabe-vor/`.

Der Canvas meldet eine deckende Bildfläche. Terrain und Hausgruppen schneiden ihren Zeichenbereich pro Kamera an den Grenzen der Quellkacheln zu. Die Sonne berücksichtigt, ob ein Werfer entlang des Lichtstrahls überhaupt einen sichtbaren Empfänger erreicht. Die Detailstufen, Texturen und die Auflösung der Schattenkarte bleiben auf dem bisherigen Qualitätsprofil. Beim Nachladen geht höchstens ein großer Geometriepuffer pro Spielbild an den Treiber. Eine nicht blockierende GPU-Abfrage begrenzt den Vorlauf. Gras mit Fotoatlas braucht keine zusätzliche Bodenfarbtextur. Die Nachbarschaft der Gewässersegmente wird für wiederholte Höhenabfragen derselben Rasterzelle wiederverwendet. Bei 60.000 Vergleichspunkten in der Region stimmten Wassertiefe, Nässe und Gewässerquerschnitt mit dem Ausgangsstand überein.

Beim Richtungswechsel tauchte außerdem der erstmalige Aufbau der Trittfläche im CPU-Profil auf. Der vermessene Straßenkörper bekommt seinen Suchindex beim Laden. 1-m-Fächer reduzieren die Zahl der Dreiecke je Sohlenprobe. Die Abfrage interpoliert weiterhin auf denselben Dreiecken. Efeukarten behalten die Matrizen je Hauskachel und ihren Instanzpuffer. Blender-Baumgruppen mit derselben Quelldatei teilen die transformierten Vertexdaten.

Waldholz und Schilf nutzen im opaken Sonnenpass einen eigenen Index in derselben Dreiecksreihenfolge. Am Quellmodell sind alle 1.010.352 Eckpositionen der 336.784 Dreiecke identisch. Der zusätzliche Download umfasst 1.023.504 Byte, der entpackte GPU-Index 4.041.408 Byte. Bei fehlendem oder abweichendem Paket bleiben die ursprünglichen Schattenwerfer aktiv.

Die Bildprobe verwendet 112 gleiche Kamerapositionen aus `tools/mess/weststrasse-blicke.json` und 48 zusätzliche Bilder bei feststehender Kamera, festem Wind und gleicher Abtastfolge. `tools/mess/hausbildprobe.py` prüft die Kantenbreite am Dach und zählt kurzzeitig dunkle Pixel. Die Übergangsbreite (10–90 %) sank über 131 Spalten von 2,48 auf 2,25 Pixel. Der mittlere Anteil dunkler Impulse während der Fahrt stieg von 0,0372 % auf 0,0470 %, p95 von 0,0753 % auf 0,0788 %. Echte Verdeckungen können die Bewegungsmetrik ebenfalls auslösen. In der stationären Probe sank die Zahl verschiedener betroffener Pixel von 48 auf 35. Die mittlere Helligkeitsschwankung sank von 0,300 auf 0,284 Graustufen. Die größte zusammenhängende dunkle Gruppe hatte jeweils vier Pixel. In beiden Hausfahrten gab es kein schwarzes Vollbild.

Am Wendepunkt (6 m Radius) sank im vollständigen Chromium-Trace die p95 der GPU von 49,09 auf 44,14 ms, bei einer höheren Spitze von 235,44 statt 157,64 ms. Die p95 zwischen zwei vom Compositor ausgegebenen Bildern sank von 133,33 auf 83,33 ms, die Spitze von 366,65 auf 249,99 ms. Im längsten Ausgabeintervall lagen 211,24 ms in der Overlay-Übergabe bei 0,07 ms aktiver Threadzeit. Die Zeitbereiche von GPU und Compositor überlappen. Das Ausgabeintervall misst die Übergabe in Chromium, der physische Bildschirm wurde nicht vermessen. Über die volle Fahrt stieg die Ausgabe-p95 von 33,33 auf 50,00 ms, mit einer Unterbrechung von 2366,57 ms vor dem ersten Wegpunkt. Der erste instrumentierte Versuch brach am Hof wegen zu langsamen Routenfortschritts ab. Beide Versuche liegen unter `.cache/mess/d497-ausgabe-final/` und `.cache/mess/d497-ausgabe-final2/`, die Ausgangsprobe unter `.cache/mess/d497-ausgabe-vor/`.

Der direkte Filmvergleich `.cache/bilder/D497/hof-weststrasse-final.mp4` synchronisiert die zwölf Wegpunkte. Die Laufzeitprüfung erfolgt getrennt ohne Aufnahme und Trace.

Die beiden abschließenden Fahrten ohne Instrumentierung erreichten alle zwölf Wegpunkte. D496 erreichte 45,83 und 46,62 FPS, D497 erreichte 52,22 und 48,70 FPS. In D497 lagen p95 bei 33,4 und 34,5 ms, die Spitzen bei 84,7 und 316,7 ms und die Zahl der Frames über 50 ms bei 7 und 26. Im zweiten Lauf lagen alle 26 am Hof (44,21 FPS), die Weststraße erreichte 56,69 FPS. Ergebnisse unter `.cache/mess/d497-abnahme-1/bericht.json` und `.cache/mess/d497-abnahme-2/bericht.json`. Das unveränderte Hof-Gate bleibt rot.

Die drei längsten Einzelbilder der zweiten regulären Fahrt (316,7 / 235,2 / 198,1 ms) lagen beieinander am Hofanfang bei x 1442–1443, z 400–401. Die Spitze der ersten regulären Fahrt lag dagegen am späteren Richtungswechsel bei x 1392,5, z 411,4. Weitere Diagnose am Hofanfang muss Aufnahme und detaillierte Ablaufverfolgung als separate Messbedingungen behandeln.

## D498 — Bildverlauf und Instanzpuffer am Hof

Der Referenzlauf startet bei (1451, 395,5). `hofausgabe.mjs` wertet jetzt zusätzlich einen Umkreis von sechs Metern um (1443, 400) aus. Im archivierten D497-Trace folgen dort auf einen verspätet zugestellten Animationscallback mehrere lange Overlay-Übergaben. Frühere CPU-Profile zeigen an dieser Stelle auch wiederholte Matrix-, Farb- und Vertexpufferarbeit. Die Nah- und Mittelstufen verwenden bei identischer Belegung ihre Chunkobjekte weiter. Die Bäume im Übergangsband behalten ihre Listen bei identischer Reihenfolge. Der Canvas für das fertige Bild nutzt bei aktiver Verdeckung oder Kontur einen einfachen Farbpuffer. Beim Zeichnen der Welt bleibt die konfigurierte Kantenglättung im Szenenpuffer aktiv.

In der stationären Hausprobe sprang die zeitliche Kantenglättung bei gleichbleibenden Pixelmaßen in zwölf von 48 Bildern auf ihr erstes Bild zurück. Als Schlüssel für die Renderziele dienen jetzt Breite und Höhe in Pixeln. In der Gegenprobe gab es null Neustarts und null dunkle Impulspixel nach der gleichen Schwelle. Die Kontrollaufnahme lag bei 4,39 Impulspixeln pro Bild. Der Hoftest meldet der Szene dieselben Layoutmaße erneut und kontrolliert den Verlauf vor der separaten Fahrt. Bildfolge unter `.cache/mess/hofimpuls-stufen/` und `.cache/mess/hofimpuls-korrektur4290/`.

Die frische D497-Kontrolle lief mit 47,67 FPS (p95 34,5 ms, Spitze 252,0 ms, 56 Bilder über 50 ms). Mit der Änderung erreichten zwei D498-Fahrten auf derselben Strecke 55,04 und 55,95 FPS. Die p95-Werte lagen bei 32,8 und 32,3 ms, die Spitzen bei 115,4 und 100,8 ms, zehn und fünf Bilder brauchten länger als 50 ms. Im vollständigen Trace verbesserte sich am Hofanfang die GPU-p95 von 60,83 auf 36,64 ms und die Ausgabe-p95 von 183,33 auf 33,33 ms. Die Ausgabespitze sank von 2366,57 auf 50,00 ms. Am späteren Hofschwenk sank die GPU-p95 von 44,14 auf 36,75 ms und die Ausgabe-p95 von 83,33 auf 33,33 ms. Dort blieb eine Ausgabepause von 133,33 ms. Rohdaten unter `.cache/mess/d498-hofspur/`, `.cache/mess/d498-hof-1/` und `.cache/mess/d498-hof-2/`.

Stamm und Krone eines EZ-Baums teilen im nächsten Versuch auch Matrix- und Farbpuffer. Beide werden als Paar gezeichnet und freigegeben. Die 112 gleichen Kamerapositionen ergaben gegenüber D497 im Mittel 0,04269 statt 0,04702 % Dunkelimpulse und p95 0,06733 statt 0,07881 %. Es gab kein schwarzes Vollbild. Die gemessene Dachkante war 2,269 statt 2,247 Pixel breit. Die Auswertung umfasst auch echte Verdeckungen bei Bewegung. Die vergrößerte Standprobe liegt unter `.cache/bilder/D498/flimmerdetail.png`, die Hausfahrt unter `.cache/bilder/D498/hausvergleich.mp4`. Der direkte Vergleich D497 gegen den Stand vor dem gemeinsamen Baumpuffer liegt unter `.cache/bilder/D498/hof-vergleich.mp4`.

Der abschließende M1-Hoftest mit gemeinsamem Matrix- und Farbpuffer erreichte im ersten Lauf 57,74 FPS bei p95 18,6 ms und Spitze 51,6 ms. Im zweiten Lauf waren es 58,18 FPS bei p95 18,4 ms und Spitze 35,1 ms. Über beide Läufe gab es genau ein Bild über 50 ms, am Richtungswechsel bei (1391,29, 412,09). Beide Fahrten erreichten alle zwölf Wegpunkte, beide Detailproben stimmten mit den hinterlegten Instanzmatrizen überein. Bericht unter `.cache/mess/hoftest-1795876935760/ergebnis.json`. Der optische Hausvergleich zum Ausgangsstand liegt unter `.cache/bilder/D498/hausvergleich.mp4`.

Im abschließenden instrumentierten Lauf betrug am Hofanfang die GPU-p95 32,98 ms und die Ausgabe-p95 33,33 ms (Ausgabespitze 33,33 ms). Am Richtungswechsel lag die GPU-p95 bei 28,84 ms und die Ausgabe-p95 bei 16,67 ms (Ausgabespitze 33,33 ms). Alle zwölf Wegpunkte wurden erreicht. Ergebnisse unter `.cache/mess/d498-baumspur/bericht.json`. Der Filmvergleich des endgültigen Builds mit D497 liegt unter `.cache/bilder/D498/hof-baum-vergleich.mp4`.

Der erste vollständige Durchlauf von `make check` bestand. Der Commit-Hook führte auf demselben Stand zwei weitere uninstrumentierte Fahrten aus. Beide erreichten alle zwölf Wegpunkte. Lauf 3 erreichte 51,75 FPS (p95 33,5 ms, Spitze 233,1 ms, 29 Bilder über 50 ms). Lauf 4 erreichte 57,00 FPS (p95 18,6 ms, Spitze 183,6 ms, vier Bilder über 50 ms). Beide Maxima lagen am Hofschwenk bei x 1392–1393, z 411. Das Gate meldet Einzelbilder ab 100 ms und insgesamt mehr als zwei Bilder über 50 ms. Das FPS-Ziel hielt in allen vier Fahrten, die Rucklerprüfung ist weiter offen. Der zusätzliche instrumentierte CPU-Lauf dieser Serie erreichte alle Wegpunkte, reproduzierte die beiden Spitzen aber nicht. Bericht unter `.cache/mess/hoftest-1795877545393/ergebnis.json`.

## D499 — Instanzwechsel am Hof

Nahgruppen behalten beim Schrumpfen ihre Puffer und wachsen in Zweierpotenzen. Ferngruppen übernehmen unveränderte Instanzen am selben Listenplatz. Die Graskacheln haben feste lokale Matrizen. An Geometrie, Materialien und Kamera wurde für diese Messung nichts geändert.

Zwei Fahrten auf der 152-m-Route Hof–Weststraße erreichten 54,42 und 57,63 FPS, p95 33,3 und 18,6 ms, Spitzen 166,6 und 66,7 ms. Es lagen 15 und 2 Bilder über 50 ms. Im separaten Chromium-Lauf betrug am Richtungswechsel die GPU-p95 33,45 ms und die Ausgabe-p95 33,33 ms. Die Ausgabespitze von 100 ms überlappte mit 69,6 ms Wartezeit in ScheduleOverlays (0,14 ms Threadzeit im Aufruf). Die Ursache vor dem Aufruf bleibt offen.

Messungen unter `.cache/mess/d499-lauf-1/`, `.cache/mess/d499-lauf-2/` und `.cache/mess/d499-spur/`. Vergleich in Bewegung mit D498 unter `.cache/bilder/D499/hof-vergleich.mp4`, entlang derselben zwölf Wegpunkte.

Der unveränderte Hoftest mit diesen Pufferänderungen erreichte 56,55 und 57,11 FPS. Bei sechs und einem Bild über 50 ms blieb die Rucklerprüfung rot. Die 131,9-ms-Spitze lag am Hofanfang bei (1442,6 / 400,3). Systemweit wurden in den Sekunden mit langen Bildern im Mittel 189 und 139 MiB/s aus dem Swap gelesen, im Rest der jeweiligen Fahrt 60 und 31 MiB/s. Die Stichprobe umfasst vier und eine Sekunde mit langen Bildern und erlaubt keine Prozesszuordnung.

Im nächsten Versuch zeichnet das Ortsprofil den Himmel hinter den opaken Flächen. Die ersten beiden Fahrten lagen bei 56,97 und 58,07 FPS, p95 31,4 und 18,6 ms, Spitzen 66,7 und 49,2 ms, zwei und null Bilder über 50 ms. Nachweis unter `.cache/mess/d499-himmel-4302-1/` und `.cache/mess/d499-himmel-4302-2/`. Die älteren Messordner `d499-himmel-1` und `d499-himmel-2` stammen von einer anderen Vorschau und zählen nicht.

Im vollständigen Wiederholungstest erreichte die Himmelvariante 41,63 und 55,45 FPS, p95 35,4 und 32,5 ms und Spitzen von 699,5 und 150,6 ms. Sie bleibt verworfen. Der lokale Stand enthält die Instanz- und Grasänderungen sowie die ursprüngliche Himmelssortierung. Die Bildprobe dieses Stands zeigt in 112 bewegten Hausansichten kein Schwarzbild. Der p95-Anteil lokaler Dunkelimpulse sank gegenüber D498 von 0,0673 auf 0,0568 Prozent, die Breite der geprüften Dachkante von 2,27 auf 1,84 Pixel. Ausgaben unter `.cache/bilder/D499/hauswerte.log` und `.cache/bilder/D499/haus/`. Der Hoftest blockiert den Commit weiterhin.

## D500 — Bildzeiten in beiden Regionen

`node tools/mess/ortsrunde.mjs <neuer-name> <vorschauport>` fährt zwei Runden auf demselben Produktionsbuild. Hof und Weststraße verwenden die bestehende 152-m-Route, die Milbinger Zufahrt ihren benannten Ortsgang. Am Stauwehr, in der Felsmulde und in Fahlmoos läuft die Figur zwölf Sekunden mit gleicher Startrichtung und Eingabe. Auflösung 960 × 540, getrennte Browserstarts, jeweils 15 s nach dem Ladehinweis. Die Übersicht liegt unter `.cache/mess/<neuer-name>/uebersicht.json`. Die Werte beschreiben diese fünf Ausschnitte, 60 FPS entsprechen 16,67 ms pro Bild.

In der Felsmulde werden sortierte Pflanzenmatrizen nur für tatsächlich veränderte Plätze neu hochgeladen. Der Vergleich mit der alten Sortierung über 85 Kamerapositionen auf den echten 6.729 Pflanzen ergab dieselben Matrixbytes und rund 47 % weniger Uploadvolumen. Der Terrainshader lässt Farbabfragen und Normalenproben ohne Einfluss auf das Materialergebnis aus. Die Kameraausgabe mit zeitlicher Kantenglättung erhält begrenzten lokalen Kontrast. Der AO-Pass benötigt nur einen Helligkeitskanal. Die Nachbearbeitung nutzt ein gemeinsames Vollbilddreieck.

Im Profil des Stauwehrs liefen pro Ansicht rund 1,95 Millionen Dreiecke allein für die drei Grasringe durch den Renderer, auch in der Spiegelkamera. Die Halmwiesen außerhalb der bisherigen Ortsprofile prüfen jetzt ihre vorhandenen Halme in räumlichen Feldern. Dichte, Wind, Material und Sichtweiten sind dieselben. Der Spiegel behält die volle Pixelauflösung. Sein Zeichenbereich umfasst die sichtbare Wasserschicht einschließlich Wellenversatz, TAA-Versatz und Filterrand. Die Blattkarten erhalten zusätzliche Feldgrenzen für Farb- und Schattenkamera. Tests prüfen die Kartenecken, die LOD-Anzahl und das Spiegelfenster.

Für D499 sind die Einzelmessungen unter `.cache/mess/d500-vor-<ort>/` abgelegt, der Stand mit Graskacheln und dem ersten Mikrokontrast liegt unter `.cache/mess/d500-wiesenrunde/`. Die frühere Reihe `d500-final` gehört zum Zwischenstand ohne die neuen Graskacheln. Bei dessen erster Hoffahrt gab es zeitweise parallele Diagnose- und Kodierarbeit. Diese Fahrt geht nicht in den Vergleich der Graskacheln ein.

| Strecke | D499 FPS | Graskacheln FPS 1 / 2 | p95 ms 1 / 2 | Spitze ms 1 / 2 | Bilder > 50 ms 1 / 2 |
|---|---:|---:|---:|---:|---:|
| Hof–Weststraße | 51,1 | 56,1 / 47,2 | 31,8 / 35,1 | 199,5 / 148,2 | 7 / 48 |
| Milbinger Zufahrt | 56,7 | 59,4 / 59,8 | 18,4 / 18,5 | 34,2 / 50,0 | 0 / 0 |
| Stauwehr | 19,1 | 28,8 / 29,0 | 49,6 / 50,0 | 516,6 / 216,5 | 12 / 15 |
| Felsmulde | 48,3 | 54,1 / 52,6 | 18,6 / 18,5 | 518,3 / 400,4 | 6 / 10 |
| Fahlmoos | 53,2 | 52,5 / 55,8 | 18,6 / 18,6 | 283,3 / 183,3 | 13 / 7 |

Die 60 FPS halten über die fünf Strecken noch nicht. Auch die kurzen Ausreißer und die Wiederholungsstreuung am Hof bleiben relevant. Filmvergleich am Stauwehr unter `.cache/bilder/D500/wehr-vergleich.mp4`, Hausfahrt unter `.cache/bilder/D500/haus-vergleich.mp4`. Die Videokodierung läuft getrennt von der Bildzeitmessung.

Im Zwischenstand mit dem ersten Filter und 112 gleichen Kamerapositionen sank die 10–90-%-Breite der Dachkante (131 Spalten) von 2,04 auf 1,69 Pixel. Beide Filme enthalten null Schwarzbilder. Bei den lokalen Dunkelimpulsen stieg der Mittelwert von 0,0432 auf 0,0480 % der Bildpunkte, p95 sank von 0,0810 auf 0,0711 %. Einzelne bewegte Verdeckungen werden von der Kennzahl ebenfalls erfasst. Die Messung belegt die schärfere Kante an diesem Haus. Aussagen über den Realismus der gesamten Karte lassen sich daraus nicht ableiten.

Die gesondert instrumentierte 152-m-Fahrt erreichte alle zwölf Wegpunkte. Am Hofschwenk lag die GPU-Zeit bei p95 31,88 ms, die Bildausgabe des Chromium-Compositors bei p95 33,33 ms und maximal 66,66 ms. Bericht unter `.cache/mess/d500-ausgabe/bericht.json`. Die Ausgabe ist kein Zeitstempel des physischen Displays.

Für die Nachschärfung wurde dasselbe bereits geglättete Bild jeweils mit und ohne Filter ausgegeben. Über 112 Kamerapositionen verringerte der erste Filter die Dachkantenbreite von 2,28 auf 2,14 Pixel und erhöhte den mittleren Dunkelimpuls-Anteil von 0,0427 auf 0,0476 %. Der Endstand begrenzt den Eingriff zusätzlich auf gerichtete, ausreichend helle Kanten. Bei demselben Eingangsbildpaarverfahren sank die Kantenbreite von 2,067 auf 2,035 Pixel. Der mittlere Impulsanteil lag bei 0,0426 / 0,0429 %, p95 bei 0,0685 / 0,0660 %. Dieser kleine Schärfegewinn ist nur für die geprüfte Kante belegt. Gepaarte Kontrollbilder und Auswertungen unter `.cache/bilder/D500/richtungspaar/`.

**Schlussläufe mit gerichteter Nachschärfung.** D499 jeweils einmal, D500 zweimal auf dem M1 bei 960 × 540. Die Messfahrten liefen getrennt von Videoaufnahme, GPU-Tracing und Pixelabruf. Daten für den Hof unter `.cache/mess/hoftest-1795881776834/`, für die vier weiteren Orte unter `.cache/mess/d500-abschluss-<runde>-<ort>/`.

| Strecke | D499 FPS | D500 FPS 1 / 2 | D500 p95 ms 1 / 2 | D500 Spitze ms 1 / 2 | D500 Bilder > 50 ms 1 / 2 |
|---|---:|---:|---:|---:|---:|
| Hof–Weststraße, 152 m | 51,1 | 59,0 / 59,1 | 18,6 / 18,4 | 35,1 / 35,1 | 0 / 0 |
| Milbinger Zufahrt | 56,7 | 60,0 / 59,8 | 18,3 / 18,4 | 18,7 / 33,9 | 0 / 0 |
| Stauwehr | 19,1 | 25,8 / 27,4 | 65,0 / 51,0 | 350,2 / 167,1 | 38 / 29 |
| Felsmulde | 48,3 | 55,7 / 56,5 | 18,5 / 18,5 | 366,7 / 265,7 | 5 / 5 |
| Fahlmoos | 53,2 | 54,2 / 55,4 | 18,7 / 18,5 | 199,9 / 183,3 | 10 / 8 |

Im direkten Hausvergleich über 112 Bilder maß die Dachkante 2,04 / 1,96 Pixel, mit je null Schwarzbildern. Der mittlere Anteil lokaler Dunkelimpulse betrug 0,0432 / 0,0430 %, p95 0,0810 / 0,0706 %. Die oben dokumentierte Auswertung mit identischem Filtereingang isoliert den Beitrag der Nachschärfung. Bewegungsvergleiche unter `.cache/bilder/D500/haus-endvergleich.mp4`, `.cache/bilder/D500/wehr-endvergleich.mp4` und `.cache/bilder/D500/hof-endvergleich.mp4`. Die unabhängige Bloom-Prüfung fand in einem ersten Hofanlauf einen ungültigen HDR-Wert in 544 Bildern. Der Prüfer erfasst beim gekachelten Gras die tatsächlich gezeichneten Teilnetze unter dem Namen der Grasgruppe und protokolliert bei Ausreißern Kamera, Pixel und Rohwert.

In der zusätzlich instrumentierten Schlussfahrt über alle zwölf Wegpunkte lagen beim Richtungswechsel die GPU-Zeit bei p95 31,87 ms (Spitze 82,69 ms) und der Abstand der ausgegebenen Chromium-Bilder bei p95 33,33 ms (Spitze 83,33 ms). Je zwei von 154 Werten überschritten 50 ms. CPU, GPU und Compositor überlappen sich. Die Diagnose belastet die Darstellung zusätzlich. Voller Bericht unter `.cache/mess/d500-kante-schwenk/bericht.json`.

Beide anschließenden HDR-Kontrollfahrten über je 48,9 m zeichneten alle drei Grasringe. In 492 und 475 geprüften Bildern trat der ungültige Wert aus dem ersten Lauf kein weiteres Mal auf. Der einzelne Fund bleibt ungeklärt. Berichte unter `.cache/bilder/D500/blitzkontrolle-1/` und `.cache/bilder/D500/blitzkontrolle-2/`.
