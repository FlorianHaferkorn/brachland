---
last-reviewed: 2026-11-23
shelf-life-days: 90
---
# public — Was der Service Worker ausliefert (_INDEX)

> Alles hier landet im **Offline-Cache** der PWA (`vite.config.ts`, Workbox-Glob
> `**/*.{js,css,html,json,glb}`, max. 8 MB je Datei). Das ist kein Ablageort für
> Zwischenstände: Jede Datei hier kostet Platz auf dem Handy und zählt gegen das
> 60-MB-Budget aus `../docs/QUALITY.md`.

## Feldbuch

- `kraeutersud.webp` – Freigestellte Ansicht des Kräutersuds im Beutel, für BRACHLAND mit OpenAI ImageGen erstellt, 20.12.2026.

## Register

- `wildwuchs.glb` – Stand aus Runde 2, Vergleichsdatei ohne Vorladen.
- `wildwuchs-blatt.glb` – D1722–D1724, acht [Poly-Haven-Scans](../assets/HERKUNFT.md#waldholz-streu-und-wiesenstandorte-d544) mit drei Entfernungsstufen und einem gemeinsamen WebP-Atlas für `?wildwuchs=1`. Bau mit `node tools/wildscans.mjs`.
D1721 · Für Gebäude 1018 lädt die Probe mit `?musterhaus=2&reihenende=1` zusätzlich `hausbau/reihe-1018.json`, `hausbau/reihe-1018-r8-nah.glb`, `hausbau/reihe-1018-r8-mittel.glb` und `hausbau/reihe-1018-r8-fern.glb`. [Der Hausbau](../tools/hausbau/_INDEX.md) erzeugt unter `hausbau/` drei quantisierte Meshopt-GLB je Hausblatt. Nur `?musterhaus=2` lädt `hausbau/foersterhaus-r8-nah.glb`, `hausbau/foersterhaus-r8-mittel.glb`, `hausbau/foersterhaus-r8-fern.glb` und die gemeinsamen Scankarten. Runde 7 bleibt mit `hausbau/foersterhaus-r7-nah.glb`, `hausbau/foersterhaus-r7-mittel.glb`, `hausbau/foersterhaus-r7-fern.glb` erhalten. Runde 6 bleibt mit `hausbau/foersterhaus-r6-nah.glb`, `hausbau/foersterhaus-r6-mittel.glb`, `hausbau/foersterhaus-r6-fern.glb` erhalten. Archiviert sind `hausbau/foersterhaus-r4-nah.glb`, `hausbau/foersterhaus-r4-mittel.glb` und `hausbau/foersterhaus-r4-fern.glb` aus Runde 4. Die drei Dateien mit `-r3-` bleiben als Vergleichsstand erhalten. Kein Haus wird vorgeladen.

D1761 · `?musterhaus=2&foerstervorlage=1` lädt das Försterhaus aus der Blender-Vorlage: `hausbau/foersterhaus-bauten.glb`, `hausbau/foersterhaus-schatten.glb` und `hausbau/foersterhaus-ortlicht.bin`, Eintrag in `hausbau/register.json`, erzeugt mit `ortkette.sh --akte foersterhaus`.

| Musterhaus, nur zur Laufzeit | Inhalt |
|---|---|
| `bauten/wehrgeroell.glb` | D1847 · Sechs Scansteine in drei Stufen mit Originalkarten, Meshopt, `tools/phprops.ts wehr`. |
| `material/wehrschlamm.webp` | D1847 · Schlamm in den äußeren Wehrfeldern. |
| `material/wehrbeton.webp` | D1847 · Betonlagen, Normalen und Ausbrüche an den talseitigen Pfeilern |
| `material/haus8/mauer-farbe.webp`, `material/haus8/mauer-relief.webp` | D1721 Runde 8, 1 m aus old_stone_wall für die offenen Putzstellen |
| `material/haus6/kalk-farbe.webp`, `material/haus6/kalk-relief.webp` | Moosiger Kalkputz |
| `material/haus6/bruch-farbe.webp`, `material/haus6/bruch-relief.webp` | Bruchstellen mit Höhe |
| `material/haus6/holz-farbe.webp`, `material/haus6/holz-relief.webp` | Graue, braune und grüne Bretter mit Rauheit |
| `material/haus6/rest-farbe.webp`, `material/haus6/rest-relief.webp` | Kleiner Dach- und Steinausschnitt von D298/D365 |

Halle 1684 und die Scans in `material/dorf11/` bleiben vom Vorladen ausgenommen. Mit `?dorfheute=1` nutzt die Werkstatt `props/muster/werkstatt.glb`, die bisherigen Karten für Ausstattung und Dach sowie die folgenden Scans für Putz und Wiese. [Quellen und Lizenzen](../assets/HERKUNFT.md#scans-für-werkstatthof-und-wohnblock-d1635-27122026).

| Pfad | Inhalt |
|---|---|
| `material/dorf11/damaged_plaster-diff.webp`, `material/dorf11/damaged_plaster-hvr.webp`, `material/dorf11/damaged_plaster-nor.webp` | D1635 · Oberputz mit Schäden. |
| `material/dorf11/worn_plaster_wall-diff.webp`, `material/dorf11/worn_plaster_wall-hvr.webp`, `material/dorf11/worn_plaster_wall-nor.webp` | D1635 · Abgenutzter Putz. |
| `material/dorf11/red_brick_plaster_patch_02-diff.webp`, `material/dorf11/red_brick_plaster_patch_02-hvr.webp`, `material/dorf11/red_brick_plaster_patch_02-nor.webp` | D1635 · Ziegel mit Mörtel. |
| `material/dorf11/leafy_grass-diff.webp`, `material/dorf11/leafy_grass-hvr.webp`, `material/dorf11/leafy_grass-nor.webp` | D1635 · Boden der Hofwiese. |
| `material/dorf11/putz.bin` | D1635 · Höhen der beiden Putzkarten für den geometrischen Schnitt. |
| `material/dorf11/wiese-arm.webp`, `material/dorf11/wiese-diff.webp`, `material/dorf11/wiese-nor.webp`, `material/dorf11/wiese.glb` | D1635 · Sieben Pflanzenarten, zwei Netzstufen und gemeinsamer Atlas. |
| `creatures/spuerfuchs-endwirt.glb` | Eigene Spürfuchs-Marionette, 12 Materialgruppen und fünf Clips. Aufbau unter `tools/tiere/`. |
| `stuben/regal.glb`, `stuben/fass.glb`, `stuben/kiste.glb`, `stuben/leiter.glb` | D1651 · Wirtshaus und Stadel, CC0 nach [Herkunft](../assets/HERKUNFT.md), erst beim Öffnen geladen. |
| `stuben/werkzeugkasten.glb`, `stuben/hammer.glb`, `stuben/saege.glb`, `stuben/schluessel.glb`, `stuben/eimer.glb` | D1651 · Schmiede, CC0, Werkzeug in Auflagestellung. |
| `stuben/raum/feuerstelle.glb`, `stuben/raum/fass.glb`, `stuben/raum/schlitten.glb` | D1762 · Remise mit `?einrichtung=1`, Eigenbau aus `tools/stubenmodelle.py`, erst beim Öffnen geladen. |
| `stuben/raum/pritsche.glb`, `stuben/raum/stuhl.glb`, `stuben/raum/leiterstuhl.glb`, `stuben/raum/hocker.glb`, `stuben/raum/stiefel.glb` | D1762 · Saal mit `?einrichtung=1`, Eigenbau aus `tools/stubenmodelle.py`, erst beim Öffnen geladen. |
| `stuben/raum/schnuerschuhe.glb` | D1801 · Langer Saal mit `?saal=1`, niedrige Variante der Stiefel aus `tools/stubenmodelle.py`. |
| `stuben/tuch/decke-hang.glb`, `stuben/tuch/decke-wirr.glb`, `stuben/tuch/gefaltet.glb`, `stuben/tuch/kissen.glb`, `stuben/tuch/mantel.glb`, `stuben/tuch/vorhang.glb` | D1762 · Stoffe des Saals aus `tools/stubenstoffe.py`, Farbe und Gewebe je Aufruf. |
| `stuben/putz.webp`, `stuben/putz-normal.webp` | D1651 · Putz für Schmiede und Wirtshaus, Farbe und Normale, CC0. |
| `material/biberstein-farbe.webp`, `material/biberstein-normal.webp` | Nagelfluh der Biberklause, zwei 512-Pixel-Karten aus einem CC0-Foto. |
| `material/strauchzweige.webp` | Eigene Zweige mit Blattspreiten und Rippen für drei heimische Laubstraucharten, mit Deckung je Mipstufe. [Herkunft](../assets/HERKUNFT.md#regionale-laubsträucher-d543). |
| `vergleich/triposr-fels-d250.glb` | Experiment D250: TripoSR-Fels aus eigenem Render des CC0-Scans `findling_scan_e`; 31.948 Dreiecke, Herkunft und Erzeugung in `../assets/HERKUNFT.md`. Nur per `?felsprobe=ki` geladen. |
| `world/oental.json` | Weltdaten für Œntal. Höhenraster, Biome und OSM-Geometrie. D333 erhält am Weg die OSM-ID und vorhandene Angaben zu Name, Oberfläche, Breite und Beleuchtung. Erzeugt mit `npm run world oental 96`. |
| `world/oental-fern-sued.json` | D345: amtliches DGM1, auf 101 × 101 Punkte für den Hang hinter Milbinger verdichtet. [Herkunft](../assets/HERKUNFT.md#weltdaten-publicworld-d290). |
| `world/oental-fern-ring.json` | D349: amtliches DGM1 als Ring um die ganze Region, 277 × 277 Punkte (~31 m), 2,25 km über die Regionskante. Lädt hinter `fernring` statt des Südausschnitts. [Herkunft](../assets/HERKUNFT.md#weltdaten-publicworld-d290) |
| `world/fahlmoos-fern-ring.json` | D351: derselbe DGM1-Ring fürs Fahlmoos, 277 × 277 Punkte (~31 m). Lädt hinter `fernring=1`. [Herkunft](../assets/HERKUNFT.md#weltdaten-publicworld-d290) |
| `world/fahlmoos.json` | Weltdaten für das Fahlmoos (D248) — 873 KB, DGM1, Höhe 464–516 m. Erzeugt mit `npm run world fahlmoos 384` (in der Cloud mit `NODE_USE_ENV_PROXY=1`) |
| `world/aschefeld.json`, `world/aschefeld-fern.json`, `world/aschefeld-fern-ring.json` | D886: Weltdaten (1,6 MB, DGM1, 448–475 m), Fernland und DGM1-Ring fürs Aschefeld. Laden nur dort. [Herkunft](../assets/HERKUNFT.md#weltdaten-publicworld-d290) |
| `world/fahlmoos-torfhuetten-lod2.json` | D537: Zwei vermessene Grundrisse und Dachflächen an Hinterauers Torfhütte. [Herkunft](../assets/HERKUNFT.md#weltdaten-publicworld-d290) |
| `world/fahlmoos-lod2.json` | D538: Vermessene Dachmaße und Dachform im Fahlmoos, 514 eindeutige Zuordnungen zu 561 Gebäuden. [Herkunft](../assets/HERKUNFT.md#weltdaten-publicworld-d290) |
| `creatures/*.glb` + `creatures/register.json` | 14 Kreaturmodelle aus `tools/kreaturbau.py` (D104–D109, D124), das Register sagt der Szene, welche Art ein Modell hat; Herkunft je Datei in `../assets/HERKUNFT.md` |
| `bauten/*.glb` + `bauten/register.json` | Bauwerke aus der Blender-Szene (ADR-0006, Stufe 2), geschrieben von `tools/szenenexport.py`: je Bauwerk `-bauten.glb` (Stein/Holz mit gebackener Grundfarbe, Rauheit, Normale), `-gruen.glb` (Blattmassen mit Vertexfarbe, Loecher im Shader) und `-wasser.glb`. Das Register nennt Ursprung, `h0`, Terrasse und Freihaltung (`props`, `streu`, `haeuser`) — die Engine liest es ueber `src/world/bauwerke.ts`. **Nicht** unter dem Kreatur- oder Figurenbudget: Groesse und Dreiecke werden gemessen, nicht gedeckelt (ADR-0006). Zwei Bauwerke seit D155 (Felsmulde 8 + 19 MB, Stauwehr 4 + 30 MB) — **nicht im Precache**, sondern per Laufzeitregel `/bauten/` gecacht (`vite.config.ts`) **Neu gebaut in D162** nach der Geländekorrektur: h0 Felsmulde 452,9119 → 453,1171, Stauwehr 46,7470 → 46,4557; Dateigrössen und Dreieckszahlen gegenüber D157 unverändert (840.104 Dreiecke `stauwehr-gruen`). Rückweg unter `.cache/d162-neubau/public-vorher/`. |
| `bauten/stauwehr-sicht.json` | XZ-Felder und Indexläufe für das Schilf am Stauwehr, mit Prüfsummen des GLB. Erzeugt mit `tools/stauwehrfelder.mjs`. |
| `bauten/stauwehr-schattenindex.bin` | Verlustfrei gepackte Positionsindizes der opaken Waldholz- und Schilf-Schatten. Feldgrenzen und Prüfsumme stehen im Sichtregister. |
| `bauten-ziel/felsmulde-*.glb` + `bauten-ziel/register.json` | D448: die Felsmulde aus der **Zielbild-Szene** (`stilframes.py` Runde 4), nur mit `?lookfels=1` geladen (`src/world/bauwerke.ts`, `ordner`): `-bauten` (Mauern und Felsen schlank mit gebackenem Relief, Teichsteine, Streu; 37 MB, 1,2 Mio. Dreiecke, D450), `-boden` (gebackener Scan-Boden, 30 m, 2 MB), `-pflanzen` (6 713 Lagen als GPU-Instanzen sowie Efeu und Laub in Sichtfeldern, 8,3 MiB), `-wasser`, `-schatten` (Schattenhülle, 0,5 MB, D464). D481 ergänzt 28 Gras- und neun Farnlagen aus vorhandenen Scans am Teich. D480 ergänzt `-bueschel` (lokal gebackene Scan-Kronenteile, `?scanbaeume=2`) sowie `-bergruecken` aus `tools/bergrueckenexport.py` für die Zielbildstimmung. D481 ergänzt `-fernhang` mit einer aus Gelände und DOP20 abgeleiteten Waldflanke. Erzeugt von `tools/szenenexport.py` (`SZENE_ZIEL=1`), `tools/bodenexport.py`, `tools/pflanzenexport.py`, gepackt mit `tools/bautenpack.ts`. Scans Poly Haven CC0 ([Herkunft](../assets/HERKUNFT.md#zielbild-felsmulde-im-spiel-d448)). Budget D481 einschließlich Vergleichsvarianten 48,9 MiB (Grenze 60 MiB) |
| `bauten-ziel/felsmulde-ortlicht.bin` | D565, aus den registrierten GLBs für Boden und Bauten mit `tools/ortlicht.ts` berechnet. 211 554 Lichtproben, 1,61 MiB. |
| `bauten-ziel/felsmulde-rueckstrahl.bin` | D1087, aus denselben GLBs mit `tools/ruecklicht.ts` berechnet. Neun Sonnenstände, halbe Auflösung, 0,7 MiB; geladen nur mit `?rueckstrahl=1`. |
| `ortlicht/register.json` | D567. Region, Weltursprung und Versionskennung je Lichtfeld, erzeugt aus den Ortsakten mit `npx tsx tools/ortverfahren.ts welt`. |
| `ortlicht/hof708.bin`, `ortlicht/milbinger.bin`, `ortlicht/stauwehr.bin` | D567. Indirektes Licht aus den lokalen Gebäude- und Geländenetzen im Œntal. |
| `ortlicht/fahlmoos.bin`, `ortlicht/hochrunst.bin` | D567. Indirektes Licht aus den lokalen Gebäude- und Geländenetzen im Fahlmoos. |
| `bauten/staemme.json` | Stammkreise `[x, z, r]` je Blender-Szene für das Kollisionsfeld (G-136), erzeugt von `../tools/staemme.ts` — nicht von Hand |
| `bauten/milbinger-kleinwagen.glb` | D347: Five-Door Hatchback v1 LOD1 von tevy, CC0. 10.512 Dreiecke, Meshopt/WebP, lokal über die vorhandene Laufzeitregel für `/bauten/` geladen und im Shader verwittert. [Herkunft](../assets/HERKUNFT.md#straßenmobiliar-d347). |
| `bauten/hof-708.glb` | D363: Inntaler Einfirsthof aus dem Hof-Baukasten (`../tools/hofbaukasten.py`, Saat 708, Stufe 1) für Gebäude 708 im Œntal, 36 k Dreiecke, Meshopt/WebP (1,92 MB mit gebackenem Sockel). Lage und Ersatz über `../content/hofbauten.json`, Schalter `?hofbau=1`. [Herkunft](../assets/HERKUNFT.md#hof-baukasten-d363). |
| `bauten/hof-708-vorhang.glb` | D491: Leinenvorhang mit zwei gebackenen Stoffposen im offenen Fenster neben der Haustür von Hof 708. [Herkunft](../assets/HERKUNFT.md#hof-baukasten-d363). |
| `figuren/*.glb` + `figuren/register.json` | Menschen aus `tools/menschbau.py` (D143): `wanderin.glb` (Spielfigur) und die Bewohner `bauer`, `baeuerin`, `arbeiter`, `werkfrau`, `wanderer` und seit D145 die Varianten aus Teilen `foerster`, `wirt`, `bursche`, `alte`, `magd` (11 Figuren, 1,15 MB; `register.json` ist die Liste, die das Schema liest) — SkinnedMesh mit Skin, Animationen, COLOR_0; Quaternius CC0, Herkunft in `../assets/HERKUNFT.md` |
| `figuren/kampf/wanderin-waffen.glb` | D171: das Moveset der Wanderin (9 Clips `Klinge_*`/`Axt_*`) ohne Netz — nur Knochen und Animation, Meshopt, 244 KB. Gebaut von `tools/waffenclips.py` über `menschbau.py`, abgetrennt von `tools/waffenteilen.ts`; geladen erst mit Kampfplatz (`useWaffenClips`). Budget 250 KB in `tools/quality.ts` |
| `figuren/kampf/waffen.glb` | Waffenmodelle ohne Animation (Meshopt, Budget 100 KB in `tools/quality.ts`), **alle eigene Arbeit** aus `tools/waffenmodelle.py` über `tools/waffenmodelle_pack.mjs`, 37 KB: seit D421 `Klinge`/`Klinge3` (Einhandschwert, 0,90/0,95 m), `Axt`/`Axt3` (Forstaxt, eine Schneide, 1,00/1,05 m), `Speer`/`Speer3` (Saufeder, 2,26/2,65 m; die Szene lädt den Speer seit D421 aus der Datei statt `baueSpeer`) — Längen und Griff wie die abgelösten Paketmodelle (`tests/waffenmodelle.test.ts`); seit D414 `Hirschfaenger`, `Messer`, `Raeucherkanne` (noch nicht im Spiel gezeigt). Griff im Ursprung, Klinge −Y, Schneide −X, ohne Normalen (flach), Gewicht als Knoten-Extra `masse_kg`. D429: `Axt`/`Axt3` sind Zweihand-Fällaxte — Ursprung an der vorderen Griffstelle der rechten Hand (65 cm vor dem Stielende), Extras `griff_links` (0,62 m dahinter), `masse_kopf_kg` 1,41, `masse_stiel_kg` 0,68/0,71; die Szene lässt den Stiel durch die rechte Hand gleiten (`gleiteAmStiel`), 38 KB |
| `figuren/kampf/fein/<waffe>-<stufe>.glb` | D1323: moderne Waffen je Schmiedestufe mit gebackener Farbe, Rauheit und Relief (`klinge-0…3`, `axt-0…3`, `speer-0…3`, `hirschfaenger-0…2`, `messer-0…2`, für Gegner `gatterblatt-0`, `einsatzaxt-0`, `jagdspiess-0`; WebP, Meshopt, Budget 300 KB je Datei in `tools/quality.ts`). Eigene Arbeit aus `tools/waffenspiel.py` über `tools/waffenfein_pack.mjs`. Vorgabe seit D1324, im Vorab-Laden bis auf Hirschfänger und Messer: Die liegen auf Vorrat, weil sie im Spiel noch niemand führt |
| `figuren/held/lebendig.bin` | D1711 · 30-Hz-Abschnitte aus 100STYLE und CMU, nur auf Abruf bei `?lebendig=1`. [Herkunft](../assets/HERKUNFT.md), [Umrechnung](../tools/lebendig.mjs). |
| `figuren/held/held-clips.glb` | Clips der Hauptfigur, nur Knochen (D175, `tools/heldbau.py`); seit D414 dazu `Messer_Stand/Quer_A/Quer_B/Schwer/Lauf/Block` und `Geraet_Blasebalg` (`tools/clipnachbau.py`/`.mjs`), seit D420 mit schwerem Nachschwung der vier Messerhiebe (Scheitel, Durchzug, Dauer unverändert), 785 KB, Budget 800 KB. Die neuen Clips spielt noch keine Waffe (keine Kampfwerte). D429: `Axt_Stand/Block/Quer/Schwer/Lauf` neu als Zweihand-Fällaxt, `Axt_Hieb` statt `Axe_Overhead` (Dauer, Scheitel, Durchzug gleich), übrige 30 Clips Wert für Wert gleich, 786 KB. D452: `Axt_Hieb` und `Axt_Schwer` mit mehr Körper nach dem Spaltvideo (D430) — tieferes Becken, stärkeres Vorbeugen, Bilder gleich; übrige 34 Clips unverändert, 789 KB **D456:** 33 Clips neu aus Schlüsselbildern mit jedem Bild gerechnet (alle `Klinge_*` ausser `Klinge_U_*`, `Axt_*`, `Speer_*`, `Messer_*`, `Geraet_Blasebalg`), neu `Klinge_Hieb_A/B`, `Klinge_Schwer`, `Klinge_Lauf`, `Klinge_Block`, `Hirsch_Stand/Hieb_A/Hieb_B/Stich`, `Koerper_Landung_Weich/Hart`, `Koerper_Griff`, `Koerper_Aufgabe`; die zwölf Paket- und UAL2-Clips unverändert; 45 Clips, 1024 KB (Budget 1100), Marken in `../content/clipmarken.json` **D460:** Fortbewegung als gerechnete Clips — `Koerper_Gang`, `Koerper_Laufschritt` (auch als `Run`), `Koerper_Sprint`, `Koerper_Anlauf`, `Koerper_Abstoppen`, `Koerper_Wenden_Links/Rechts`, `Koerper_Kehrt_Links/Rechts`, `Koerper_Rolle` (auch als `Roll`), `Koerper_Sprung_Ab/Flug`, `Koerper_Klettern`, `Koerper_Schwimmen`, Trage-Huten `Axt_Trage`, `Speer_Trage`, `Messer_Trage`; die Paketclips heissen jetzt `Run_Paket`, `Roll_Paket`; 68 Clips, 1339 KB, Budget 1400 KB |
| `figuren/held/held-clips-schritt.glb` | D1462 · Nur mit `?kimodo=1`, Seite, schräg vorwärts und rückwärts aus CMU. Bau mit `node tools/aufnahmeclips.mjs --ausweichen`. |
| `figuren/held/held-clips-antritt.glb` | D1338/1339 · Nur mit `?kimodo=1`, Antritt aus CMU 104_54 mit Tempo, Beckenhöhe und Ballenbahnen. |
| `figuren/held/held-clips-sprung.glb` | D1338/1339, D1463 · `Auf_Lauf09` aus CMU 09_04 und 09_06, Einzelbau mit `--lauf09`. `Auf_Axt_Hieb` aus Kimodo, `Auf_Axt_Rueck` aus Kimodo (Beine) und CMU 02_07, `Auf_Axt_Schwer` aus CMU 124_07, Einzelbau mit `node tools/aufnahmeclips.mjs --axt`. Nur mit `?kimodo=1`, drei Sprünge, eine Rolle und Auf_Sprint aus CMU 104_53 mit 120 Hz. Gesamtbau mit `node tools/aufnahmeclips.mjs --sprung`, allein den Sprint mit `--sprint` aktualisieren. |
| `figuren/held/held-clips-kimodo.glb` | D1338 · Nur mit `?kimodo=1`, sechs Bewegungen mit Weg und Fußkontakten. |
| `creatures/kampf/*.glb` + `register.json` | D172: K7-Wolf und Grathorn mit Skin und sieben Clips der Quelle (Idle, Walk, Gallop, Angriff, zwei Treffer, Tod), aus `tools/kampftierbau.py` + `kampftierpack.ts`; Wolf 256 KB, Grathorn 205 KB, Budget 300 KB in `tools/quality.ts`. Nur mit Kampfplatz geladen |
| `bauten/<name>-himmel.bin` + `.json` | D171: Himmelsanteil des Geländes um das Set-Piece, 0,5-m-Raster, 8 Bit (156 KB je Set-Piece), aus `tools/himmelboden.ts`; der Bodenshader liest es als Datentextur |
| `himmel/alps_field_1k.hdr` | D265: CC0-Himmelsfoto (Poly Haven) als Umgebungslicht für die Proben `?hdri=1` und WebGPU; nicht im Precache (`.hdr` fehlt in `globPatterns`) |
| `ton/kampf/*.ogg` | D427, D1831: Kampfton, 51 kurze CC0-Aufnahmen (Opus in Ogg, mono, zusammen 107 KB): Schwung leicht/schwer, Treffer auf Fell/Rinde/Stoff/Metall, Block, Parade, Rolle, Schritt, Schritt je Boden, Reinigen-Griff; Zuordnung `../content/kampfton.json`, geschnitten mit `../tools/kampftonbau.py`, gespielt von `../src/ton/kampfton.ts`. Im Precache (`ogg` im Workbox-Glob). [Herkunft](../assets/HERKUNFT.md#kampfton-d427) |
| `material/*.webp` | D223: vier gescannte Bodenschichten (Wiese, Waldboden, Schutt, Fels) je `-farbe` (Modulation + Höhe in A) und `-normal`, 1024², zusammen 5,1 MB, CC0 von Poly Haven; gelesen von `src/world/bodenmaterial.ts`; Herkunft in `../assets/HERKUNFT.md`. Im Precache (`webp` im Workbox-Glob) |
| `schrift/*` | D830: Jost (SIL OFL) als WOFF2 mit Lizenztext, nur hinter `?schrift=linie`; [Herkunft](../assets/HERKUNFT.md). |
| `material/grasnarbe-farbe.webp`, `material/grasnarbe-normal.webp` | Lückiger Wiesenboden in 2-m-Kacheln mit sRGB-Albedo, Höhe und linearer OpenGL-Normale (D555). |
| `material/dorf-*.webp` | D1410 · Zehn gerechnete Kacheln für Altbau und Hof, zusammen 2,8 MB, erzeugt mit `tools/dorftexturen.py`. D1620 · Zusätzlich erzeugt die Leitung bei Bedarf den Menüausblick für Fenster und Tor mit [menueausblick.mjs](../tools/menueausblick.mjs). |
| `material/hof-ziel-farbe.webp`, `material/hof-ziel-normal.webp` | D317: Farb- und Reliefatlas für Kalkputz, Holzschalung, Schindeln und Feldsteine an Haus 308. 1280², zusammen rund 1,2 MB. [Herkunft](../assets/HERKUNFT.md#eigenes-material-für-haus-308-d317). |
| `material/asphalt-korn.webp` | Eingebetteter Splitt und Poren von gebrauchtem Asphalt, mit Rauheit und Höhe aus derselben Aufnahme. |
| `material/haus-werkstoff.webp` | Gemeinsamer linearer PBR-Atlas für Faserverlauf auf altem Bauholz und freiliegenden Schalbeton. |
| `material/haus-scans-hoehe.webp`, `material/hof-scans-hoehe.webp`, `material/hof-ziel-hoehe.webp`, `material/hoehe.json` | D365: Höhenkarten (Graustufen, Weiß = oben) für das Parallax Occlusion Mapping der Hauswände (`src/world/hauspom.ts`, `?pom=0` schaltet ab), Layout wie die Farb-/Normalatlanten in halber Auflösung, zusammen ~390 KiB. Erzeugt mit `../tools/hoehenkarten.py`. [Herkunft](../assets/HERKUNFT.md). |
| `material/hof-efeu-farbe.webp` | D320: Blattfarbkarte der Hofruine, 512² und 61 KiB. [Herkunft](../assets/HERKUNFT.md#eigenes-material-für-haus-308-d317). |
| `material/rinde-buche-*.webp`, `material/rinde-fichte-*.webp` | D364: Rinden-Scans je Art (Poly Haven CC0), `-farbe` = Albedo + Höhe, `-normal` = Normale + Rauheit; gelesen von `src/world/windmaterial.ts` (`rinde`). [Herkunft](../assets/HERKUNFT.md) |
| `material/latschenzweige.webp` | Sechzehn selbst gezeichnete Bergkieferntriebe mit Nadelpaaren für die drei Latschenformen. |
| `props/totholz_bruchstamm.glb`, `props/totholz_moderstamm.glb` und `material/bruchstamm-farbe.webp`, `material/bruchstamm-normal.webp`, `material/moderholz-farbe.webp`, `material/moderholz-normal.webp` | Zwei maßstäbliche CC0-Totholzscans samt Farb- und Normalkarten für freie Waldstandorte. |
| `material/wald-fichtentrieb.webp` | Eigener Atlas mit einzelnen Nadeln für Fichten und Jungfichten. |
| `material/baum-*-fern-farbe.webp`, `material/baum-*-fern-normal.webp` | D367: Impostor-Atlanten der Blender-Bäume (8 Ansichten à 256 × 512), aus `tools/baumbau.py`; gelesen von `src/world/impostor.ts`. [Herkunft](../assets/HERKUNFT.md) |
| `material/efeu-karten-farbe.webp`, `material/efeu-karten-normal.webp` | D358: Efeukarten-Atlas 2 × 2 (je Kachel ein Efeufeld 1 × 1 m, Blätter in echter Grösse), Farbe + Deckung und Normale + Wandabstand, 2048², zusammen ~1 MB. Erzeugt mit `tools/efeukarten.py` (Blender) und `tools/efeukarten_pack.py`. [Herkunft](../assets/HERKUNFT.md#efeukarten-d358) |
| `material/streu-karten-farbe.webp`, `material/streu-karten-normal.webp` | D361: Bodenstreu-Atlas 2 × 2 (Laub, Nadel/Zapfen, Kies/Moos, Zweige), Farbe + Deckung und Normale + Höhe, 2048², zusammen ~1,1 MB. Erzeugt mit `tools/streukarten.py`. [Herkunft](../assets/HERKUNFT.md#efeukarten-d358) |
| `material/bodenflach-karten-farbe.webp`, `material/bodenflach-karten-normal.webp`, `material/bodenbusch-karten-farbe.webp`, `material/bodenbusch-karten-normal.webp`, `material/boden-karten.json` | D366: Bodenpflanzen-Atlanten 2 × 2 — liegend (Sauerklee, Moospolster, Waldmeister, Kräuter; 2048²) und stehend (Waldmeister-Büschel, junge Brombeere, Jungbuche, Jungfichte; 1024²), Farbe + Deckung und Normale + Höhe/Tiefe, zusammen ~1,0 MB; `boden-karten.json` hält Kantenlänge und gebackene Höhe je Kachel. Erzeugt mit `tools/bodenkarten.py` + `tools/efeukarten_pack.py`. |
| `material/hof-himmel-farbe.webp` | D320: Wolkenpanorama der Hofruine, 1280 × 640 und 38 KiB. [Herkunft](../assets/HERKUNFT.md#eigenes-material-für-haus-308-d317). |
| `material/milbinger-wolkendecke.webp` | D344: fotografierter Wolkenhimmel für Milbinger vor der Heilung, 1024 × 256 und 15,7 KiB. [Herkunft](../assets/HERKUNFT.md#milbinger-wolkenaufnahme-d344). |
| `material/ez-nadel-cc0-v5.webp`, `material/ez-laub-cc0-v5.webp` | EZ-Tree-Probe: 512² Blattkarten mit Alpha, aus offiziellen Poly-Haven-CC0-Modelltexturen; `../tools/eztexturen.mjs`, Herkunft in `../assets/HERKUNFT.md`. |
| `herkunft.json` | Die Modelle-Tabelle aus `../assets/HERKUNFT.md` als JSON, geschrieben von `npm run herkunft` (D127) — ins Bündel importiert, damit die CC-BY-Nennung im Menü auch offline steht. `npm run quality` blockt, wenn JSON und Tabelle auseinanderliegen |
| `props/baum-*.glb` + `props/baeume.json` | **Blender-Baeume** (ADR-0006, D155, D364) aus `tools/baumbau.py`: vier Altvarianten je Buche und Fichte, eigene Jungformen, junge und alte Weißtanne sowie große und junge Moorbirke. Je Wuchsform die Stufen nah und mittel als Netz mit Vertexfarbe (Holz: nur Faktor, Farbe aus `material/rinde-<art>-*`), Laubmaske in `COLOR_0.a` und Windgewicht `_WIND`. Stamm mit Neigung, Krümmung, Wülsten und Wurzeln (D364). Die Fernstufe ist seit D367 ein Impostor (`material/baum-<art>-<v>-fern-*.webp`), das Register nennt Höhe, Dreiecke, BHD und den Impostor-Rahmen. Eigene Klasse im Dreieckskorridor (`Baum (Blender)` 100–6.000) |
| `props/*.glb` | 36 **prozedurale** Attrappen, gebaut mit `npm run props:bau` (D120, vorher Kenney Nature Kit 2.1 CC0, D74): Busch, Grasbüschel, Findling, Totholz, Blume, Pilz je 6 Varianten, Median 219 Dreiecke (Korridor D111), zusammen **328 KB** quantisiert. Bis zum 07.09.2026 **92 KB** aus Kenney — weniger als die 23 Modelle davor, weil die acht Baum-GLB weg sind (Bäume sind prozedural, D40) und weil UV und Material aus den Dateien fliegen. Jedes Modell: **ein** Primitiv, Farbe als `COLOR_0` in der Projektpalette, Höhe in echten Metern. `npm run quality` blockt, wenn eines davon nicht stimmt (G-76) |

## Aktueller Precache

```
89 Einträge · 5.116 KiB   (npm run build, 15.09.2026, D155 — ohne bauten/)
```

Die 23 Prop-Modelle kosten zusammen ~130 KB — die Varianten sind billig. Der Löwenanteil
sind die Weltdaten. Bei weiteren Regionen wächst dieser Posten linear: 5 Regionen
bedeuten ~5 MB allein an Weltdaten, plus Kreaturmodelle. Ledger A-6 ist deshalb kein
Detail, sondern der Faktor, der über die Offline-Tauglichkeit entscheidet.

## Was hier NICHT hingehört

Kreatur-Quellmodelle liegen in `../assets/` und werden bewusst kopiert, nicht abgelegt.
Bilder aus den Spikes liegen in `../docs/bilder/` — sie sind Referenz, kein Spielinhalt,
und hätten im Cache nichts verloren.
