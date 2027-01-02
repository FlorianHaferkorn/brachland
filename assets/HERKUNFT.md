---
last-reviewed: 2026-10-08
owns: []
---

# Herkunft der Fremdmodelle

## Räume hinter den Gesprächen, 27.12.2026 (D1646–D1655)

Poly Haven, [CC0 1.0](https://polyhaven.com/license), von Flo freigegebene lokale
Quellen unter `.cache/modelle-polyhaven/` und `.cache/material-polyhaven/`.
`node tools/stubenpack.mjs` übernimmt den Maßstab der glTF-Dateien in Metern,
vereinigt die starren Teile, reduziert die Netze bis auf das bereits einfache Regal
und packt Farbe, Normale und Materialkanäle als WebP in jede GLB-Datei.
Der Putz nutzt zwei separate WebP-Karten mit je 1024 × 1024 Pixeln (Setzung).

| Datei ab `public/` | Poly-Haven-Quelle |
|---|---|
| `stuben/regal.glb` | [Shelf_01](https://polyhaven.com/a/Shelf_01) |
| `stuben/kiste.glb` | [wooden_crate_01](https://polyhaven.com/a/wooden_crate_01) |
| `stuben/hammer.glb` | [cross_pein_hammer](https://polyhaven.com/a/cross_pein_hammer) |
| `stuben/schluessel.glb` | [adjustable_wrench](https://polyhaven.com/a/adjustable_wrench) |
| `stuben/saege.glb` | [handsaw_wood](https://polyhaven.com/a/handsaw_wood) |
| `stuben/werkzeugkasten.glb` | [metal_toolbox](https://polyhaven.com/a/metal_toolbox) |
| `stuben/eimer.glb` | [wooden_bucket_01](https://polyhaven.com/a/wooden_bucket_01) |
| `stuben/fass.glb` | [Barrel_02](https://polyhaven.com/a/Barrel_02) |
| `stuben/leiter.glb` | [wooden_ladder](https://polyhaven.com/a/wooden_ladder) |
| `stuben/putz.webp`, `stuben/putz-normal.webp` | [grey_plaster_02](https://polyhaven.com/a/grey_plaster_02), Rob Tuytel, 1 m je Kachel (D284) |

`public/stuben/tuch/schlitten.glb`, `public/stuben/tuch/lappen.glb` und `public/stuben/tuch/wischtuch.glb` (D1782) sind eigene Stoffrechnungen aus
`tools/stubenstoffe.py` (D1762, Blender 5.2, ohne fremde Vorlage). Gewebe und Farbe kommen erst im Spiel dazu.
`public/stuben/raum/feuerstelle.glb`, `public/stuben/raum/fass.glb` und `public/stuben/raum/schlitten.glb` sind eigene Modelle aus `tools/stubenmodelle.py`
(D1762, Blender 5.2); Form, Farbe, Relief und Rauheit sind gerechnet, ohne fremde Bilder.
Aus denselben beiden Werkzeugen stammen für den Saal auf der Terrasse `public/stuben/raum/pritsche.glb`, `public/stuben/raum/stuhl.glb`,
`public/stuben/raum/leiterstuhl.glb`, `public/stuben/raum/hocker.glb`, `public/stuben/raum/stiefel.glb` und `public/stuben/tuch/decke-hang.glb`,
`public/stuben/tuch/decke-wirr.glb`, `public/stuben/tuch/gefaltet.glb`, `public/stuben/tuch/kissen.glb`, `public/stuben/tuch/mantel.glb`, `public/stuben/tuch/vorhang.glb`.
Für den langen Saal (D1801) kommen aus denselben Vorlagen die leichten Fassungen `public/stuben/raum/pritsche-fern.glb`, `public/stuben/raum/stuhl-fern.glb`,
`public/stuben/raum/leiterstuhl-fern.glb`, `public/stuben/raum/hocker-fern.glb`, `public/stuben/tuch/decke-mittel.glb`, `public/stuben/tuch/decke-fern.glb`,
`public/stuben/tuch/decke-fern-b.glb`, `public/stuben/tuch/kissen-fern.glb`, `public/stuben/tuch/mantel-leicht.glb`, `public/stuben/tuch/vorhang-leicht.glb`
und neu `public/stuben/tuch/jacke.glb`, `public/stuben/tuch/laken.glb` sowie die niedrige Stiefelvariante `public/stuben/raum/schnuerschuhe.glb`; alles gerechnet, ohne fremde Vorlage.

`public/material/dorf-menueausblick.webp` entsteht bei Ausführung von `tools/menueausblick.mjs`
als eigene Aufnahme aus der Œntaler Spielszene (D1620), Bergwiese und Fernland im
Tageslicht. Die Quellen der Spielwelt gelten auch für diesen Ausschnitt, darunter
© OpenStreetMap-Mitwirkende, [ODbL](https://www.openstreetmap.org/copyright).

## Spürfuchs und Feldbuch, 20.12.2026

Das Modell `public/creatures/spuerfuchs-endwirt.glb` ist eine BRACHLAND-Eigenkonstruktion.
Die Baukette unter `tools/tiere/` erzeugt Körper, Fell, Befall und Skelett in Blender.
`hautpaket.mjs` bündelt die Flächen je Material. Die Referenzmaße stehen in
[Regionale Tierarten](../docs/referenz/REFERENZ_TIERE.md). Die übrigen Bestandsfüchse
behalten ihre bisherigen Quellen.

`public/creatures/spuerfuchs-marionette.glb` (D840, nur hinter `?tierfein=1`) ist ebenfalls eine
Eigenkonstruktion. `tools/tiere/fuchsfein.mjs` setzt sie aus `assets/referenz/duo02/rotfuchs.glb`
und dem Skelett von `assets/referenz/marionettenfuchs.glb` zusammen. Alle Karten sind gerechnet,
Fotos sind nicht enthalten.

`public/creatures/k7-wolf-fein.glb` (D841, gleicher Schalter) entsteht mit `tools/tiere/wolffein.mjs` aus demselben
Rotfuchskörper, auf Wolfsmasse verformt. Skelett und Clips stammen aus `k7-wolf-gelenk.glb` und behalten deren Quelle.

`public/creatures/k7-wolf-video.glb` (D953, nur `?tierfein=1&videoclips=1`) trägt nur neu gerechnete Clips dieses Wolfs: Galopp, Jagd und Biss
(`tools/tiere/wolfvideo.mjs`), gemessen an DVIDS 872371, Samuel Becker, 45th Security Forces (gemeinfrei).

`public/creatures/myzelmolch-fein.glb` (D842, gleicher Schalter) ist ganz gerechnet: `tools/tiere/molchfein.mjs`,
Abstandsfunktion nach den Seitenrissen des Zielbilds, ohne Fremdmodell und ohne Foto.

`public/creatures/wurzelkeiler-fein.glb` (D1369, gleicher Schalter) ist eine Eigenkonstruktion: Körper aus `tools/tierframe.py`
(Masse an Fotos genommen, siehe `docs/referenz/tiere-quellen.json`), Aufbau mit `tools/tiere/keilerfein.mjs`. Fotos und Fremdmodelle
sind nicht enthalten. Der Schritt ist abgelesen an Eadweard Muybridge, Animal Locomotion (1887), Tafel 674 „Sow; walking“,
National Gallery of Art, gemeinfrei (https://www.nga.gov/artworks/220582-plate-number-674-sow-walking).

`public/creatures/flussvater-fein.glb` (D843, gleicher Schalter) entsteht mit `tools/tiere/welsfein.mjs`: Körper, Arme und
Karten gerechnet, Gelenke und Clips aus `flussvater-wehr.glb`, um 1,2 vergrössert. `public/creatures/flussvater-haut.webp`
(D1370, Vorgabe seit 30.12.2026) ist eine zweite, ebenso gerechnete Farbkarte aus demselben Werkzeug (`haut=`), ohne Foto.

`public/creatures/flussvater-lang.glb` (D1781, lädt nur mit `?flut=1&welslang=1`) entsteht mit `tools/tiere/welslang.mjs`: Körper, Haut,
Stäbe, Bretter, Schaltkasten, Gelenke und Clips gerechnet. Vorlagen sind die Zielbilder `docs/bilder/zielbild/regent-flussvater-*.jpg` und
Fotos lebender Welse, nur angesehen, nicht enthalten.

D1850 ergänzt die Farbkarte des langen Leibs und `public/creatures/flussvater-feinhaut.webp`.
[Poly Haven · fabric_leather_02](https://polyhaven.com/a/fabric_leather_02) und
[Poly Haven · brown_leather](https://polyhaven.com/a/brown_leather) von Rob Tuytel,
[CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/), Bearbeitung und Weitergabe im Spiel erlaubt.
Aus dem ersten Scan stammen Normalen und der feine Anteil der Rauheit rechts der Naht
(Ausschnitt 926/460, 1088 × 1088 aus 2K), überblendet zur Kachel für 2,50 m.
Die Höhenkarte des zweiten liefert die Verteilung der Stützstellen und Pigmentstärken
für Marmorierung und Lippensprenkel sowie die Abstände der Querrunzeln.
Form und Maßstab folgen den Zielbildern des Flussvaters am Wehr.
Quelle im Altbestand `.cache/cc0/menschen/herkunft.json`. Bau mit `tools/tiere/welslang.mjs`,
`WELSHAUT` kann auf den Ordner mit den beiden Scanverzeichnissen zeigen.

`public/creatures/altwels.glb` (D1789, lädt nur nach dem Tod des Flussvaters mit `?flut=1&welslang=1`) entsteht mit `tools/tiere/altwels.mjs`:
Körper, Haut, Flossen und Barteln gerechnet, Maße nach denselben Fotos, nur angesehen, nicht enthalten.

`public/kraeutersud.webp` ist ein für BRACHLAND mit OpenAI ImageGen erzeugtes
Inventarbild ohne fremde Bildvorlage. Die Flasche wird nur im Beutel beim
Kräutersud verwendet. Die Messingzeichnung am Feldbuch ist eine eigene Vektorgrafik.

## Œntaler Nagelfluh und Gletscherschliff (D544)

`public/material/biberstein-farbe.webp` und `biberstein-normal.webp` verwenden ausschließlich einen unbeschrifteten Felsstreifen aus dem Ortsfoto von Edelmauswaldgeist (CC0). `tools/nagelfluh.py` entfernt großflächige Lichtunterschiede und schätzt aus lokalen Helligkeitsunterschieden die Oberflächenneigung. Die Ortslage ist belegt. Grundriss und lichte Höhe der spielbaren Kammer sind modelliert. Die flachen, abgerundeten Felsrücken folgen den Fotos des Gletscherschliffs bei Fischbach. [Originalfoto und Lizenz](https://commons.wikimedia.org/wiki/File:Biberklause_Brannenburg_2.jpg) · [Gemeinde Brannenburg](https://www.brannenburg.de/orte/kirchen/wallfahrtskirche-st-magdalena/) · [Bayerisches Landesamt für Umwelt, Gletscherschliff bei Fischbach](https://www.lfu.bayern.de/geologie/bayerns_schoenste_geotope/2/index.htm)

## Waldholz, Streu und Wiesenstandorte (D544)

| Datei unter `public/` | Rolle | Urheber | Lizenz | Quelle |
|---|---|---|---|---|
| `./wildwuchs.glb` | D1722–D1724 · Sträucher, Kräuter, Jungtanne und Totholz in je drei Stufen | Poly Haven | CC0 1.0 | [Shrub 01](https://polyhaven.com/a/shrub_01), [Shrub 04](https://polyhaven.com/a/shrub_04), [Nettle Plant](https://polyhaven.com/a/nettle_plant), [Fern 02](https://polyhaven.com/a/fern_02), [Weed Plant 02](https://polyhaven.com/a/weed_plant_02), [Fir Sapling](https://polyhaven.com/a/fir_sapling), [Dry Branches Medium 01](https://polyhaven.com/a/dry_branches_medium_01), [Dead Tree Trunk 02](https://polyhaven.com/a/dead_tree_trunk_02) |
| `./wildwuchs-blatt.glb` | D1722–D1724 · Runde 3, acht Scans mit Blattmaß für Sträucher und Brennnessel in je drei Stufen | Poly Haven | CC0 1.0 | [Shrub 01](https://polyhaven.com/a/shrub_01), [Shrub 04](https://polyhaven.com/a/shrub_04), [Nettle Plant](https://polyhaven.com/a/nettle_plant), [Fern 02](https://polyhaven.com/a/fern_02), [Weed Plant 02](https://polyhaven.com/a/weed_plant_02), [Fir Sapling](https://polyhaven.com/a/fir_sapling), [Dry Branches Medium 01](https://polyhaven.com/a/dry_branches_medium_01), [Dead Tree Trunk 02](https://polyhaven.com/a/dead_tree_trunk_02) |
| `props/totholz_bruchstamm.glb` | D1847 am Wehr als angeschwemmter Stamm und Treibholz. Liegender Bruchstamm in Originalgröße, 760 Dreiecke | Jenelle van Heerden und Rico Cilliers | CC0 1.0 | Poly Haven [Dead Tree Trunk 02](https://polyhaven.com/a/dead_tree_trunk_02), Spielaufbereitung mit `tools/phprops.ts`. |
| `material/bruchstamm-farbe.webp` | Bruchstamm, Farbkarte | Jenelle van Heerden und Rico Cilliers | CC0 1.0 | Poly Haven [Dead Tree Trunk 02](https://polyhaven.com/a/dead_tree_trunk_02), Spielaufbereitung mit `tools/phprops.ts`. |
| `material/bruchstamm-normal.webp` | Bruchstamm, Normalenkarte | Jenelle van Heerden und Rico Cilliers | CC0 1.0 | Poly Haven [Dead Tree Trunk 02](https://polyhaven.com/a/dead_tree_trunk_02), Spielaufbereitung mit `tools/phprops.ts`. |
| `props/totholz_moderstamm.glb` | Liegender Moderstamm in Originalgröße, 758 Dreiecke | Rob Tuytel | CC0 1.0 | Poly Haven [Dead Tree Trunk](https://polyhaven.com/a/dead_tree_trunk), Spielaufbereitung mit `tools/phprops.ts`. |
| `material/moderholz-farbe.webp` | Moderstamm, Farbkarte | Rob Tuytel | CC0 1.0 | Poly Haven [Dead Tree Trunk](https://polyhaven.com/a/dead_tree_trunk), Spielaufbereitung mit `tools/phprops.ts`. |
| `material/moderholz-normal.webp` | Moderstamm, Normalenkarte | Rob Tuytel | CC0 1.0 | Poly Haven [Dead Tree Trunk](https://polyhaven.com/a/dead_tree_trunk), Spielaufbereitung mit `tools/phprops.ts`. |

Für den Wildwuchs verarbeitet `node tools/wildscans.mjs` ausschließlich die von Flo
bereitgestellten lokalen 2K-glTF-Dateien aus `.cache/vorlage/scans/` ([CC0](https://polyhaven.com/license)).
Die beiden Strauchproben sind botanisch unspezifisch. Ihre Wuchshöhen von 1,90 und
1,25 m sowie 1,10 m für die große Brennnessel sind Setzungen für die vom Auftrag
vorgegebenen Wuchsklassen. Die Scanexemplare messen 0,372, 0,162 und 0,217 m.
Ab Runde 3 trägt jedes dieser drei Exemplare die gescannten Blätter in eigener
Größe. Jedes Blatt skaliert an seinem Stielende auf allen Achsen gleich und
berührt den nächstgelegenen Punkt des Triebs. Die Setzungen in
`content/wildwuchs.json` betreffen die Netzlänge einschließlich Stiel und
transparentem Rand. Die übrigen Maße
folgen den glTF-Metern. Die Nahstufe vereinfacht die Netze mit Meshoptimizer.
Für die Tannennadeln sowie alle mittleren und fernen Stufen entstehen maßhaltige
orthografische Projektionen der angepassten Netze. Alle Stufen nutzen eine Farbkarte
mit Alpha. Die Dreipunktauflage des Holzes nähert den Schwerpunkt über das Mittel
der Scanpunkte an.

Die Fotos aus den Östlichen Chiemgauer Alpen zeigen niedrigen Kalkmagerrasen, Borstgrasrasen und horstige Pfeifengraswiesen. Sie dienen als Formvorlage für den unten aufgeführten selbst gezeichneten Wiesenatlas. Das Foto aus dem Nationalpark Berchtesgaden zeigt liegende Stammstücke zwischen Laubstreu und lebenden Bäumen. Es dient als Vorlage für Platzierung und Bodenanschluss. Die Streuzweige und Blätter sind eigene Geometrie. [FFH-Managementplan, Bildtafel S. 8](https://www.regierung.oberbayern.bayern.de/mam/dokumente/bereich5/sg51/natura2000/mpl-entwuerfe/8241-372-401__f_%C3%B6chgalpen_handout_rt.pdf#page=8) · [Nationalparkzeitung 17, S. 8](https://www.nationalpark-berchtesgaden.bayern.de/service/publikationen/nationalparkzeitung/doc/npz_17.pdf#page=8)

### Haussaum der Siedlung (D1724)

Stand 28.12.2026, `?wildwuchs=1`. [Plan mit Bildmarken](../content/wildwuchs.json) ·
[Standorte](../src/world/siedlungssaum.ts) · [Netz](../src/scenes/Haussaum.tsx) ·
[Vorlagenprüfung](../tests/wildmodell.test.ts). Alle Höhen gelten vor der Windbiegung.

| Merkmal und Fundstelle | Übertragung und Grenzen |
|---|---|
| Standort · Œntaler Gebäuderinge 1018 und 1019, [Zufahrt 214444867](https://www.openstreetmap.org/way/214444867), © OpenStreetMap-Mitwirkende, [ODbL](https://www.openstreetmap.org/copyright) | Die vier hinterlegten WGS84-Ecken müssen paarweise im Hausumriss liegen. Die beiden gegenüberliegenden Wände bestimmen Richtung und Länge. Den Wiesenkeil spannen die westliche Ecke von 1019, das Wegende und das Lot von 1018 auf die Zufahrt auf. Die Pflanzen stehen auf der Spielfläche. Die Karte belegt keine einzelnen Pflanzen. |
| Deckung · Flos Anhänge `siedlung-1.png` und `wiese-1.png`, je 1536 × 1024 px, nur Anschauung | Manuell abgelesene Gruppen und Zwischenräume. Spalten 70–778 am linken Haus für die Fassaden, die Strauch- und Farninseln vor den Häusern für die obere Schicht im Keil. Untere Gruppen aus dem Wiesenvordergrund ab Zeile 470, darunter die gelben Blüten links und rechts der Figur. Die Bildmarken sind Näherungen für die Komposition. Die Zuordnung zu den vorhandenen Scans ist keine Artbestimmung. Kein Bildinhalt wird ausgeliefert. |
| Sträucher und Stauden · lokale `.cache/vorlage/scans/<Art>/<Art>_2k.gltf`, Auswahl wie in `tools/wildscans.mjs` | `shrub_01` Netz 0 ab x > −0,15 m und `shrub_04` Netz 0 zwischen −0,415 und −0,25 m messen 0,372064 und 0,162341 m. `nettle_plant` Netz 4 misst 0,216775 m. Die oben dokumentierte Blattumrechnung im Spielpaket ergibt 1,90 / 1,25 / 1,10 m als bestehende Wuchsklassen. `fern_02` Netz 0 bleibt bei 0,427695 m. Je sechs Tiefenschnitte aus `wildwuchs-blatt.glb` (Stufe 1, Knotenmatrix, Maßstab 1), auch im Nahbereich. Das spart Aufrufe, die einzelnen Blätter bleiben Projektionen. |
| Kurzes Gras und Kräuter · `public/material/gras-horste.json` und `.webp`, D272 | `grass_medium_01` 00, 02, 09 und Samenstand 04, `weed_plant_02` 00, `nettle_plant` 04 und `dandelion_01` 01. Kachelkanten 0,1864 / 0,1914 / 0,3098 / 0,3294 / 0,2079 / 0,2214 / 0,2002 m. Ausschnitt bis zum letzten Pixel mit Alpha ≥ 0,30, Unterkante am Boden, zwei rechtwinklige Flanken mit halber Zwischenhöhe wie im Grasteppich. Dieselbe seitliche Projektion vertritt beide Blickachsen. Geteilte sechs Mipstufen mit linearer Farbgewichtung. |
| Staffelung und Bewegung · D1724 `ort4`, `windmaterial.ts`, `windfeld.ts` | Weiche Pflanzen mit 0,22 m freiem Sockel bis zur Hülle, Strauchachsen bei 2,10 m. Im Keil folgt die Drehung der Verbindung von der Zufahrt zur Ecke. Der Wind greift oberhalb der Wurzel mit dem bisherigen quadratischen Gewicht an, Ausschlag bis 0,054 m je vollem Gewicht. Der Standardwind ist eine Näherung, mit aktiver Physik gilt das vorhandene Windfeld. Schutzradien schließen die Karten und beide Windkomponenten ein. Die Gruppe empfängt Schatten wie die übrigen Bodenscans. |

Die vier Modelle und sieben Atlasvorlagen sind Poly-Haven-Bestand unter CC0 1.0.
Bearbeitung und Auslieferung im Spiel sind erlaubt. Urheberangaben wie in den
Einträgen zu `wildwuchs-blatt.glb`, `fern_02` und `gras-horste.webp` (Rob Tuytel,
Rico Cilliers, Jenelle van Heerden und weitere). Die lokalen glTF-Dateien nennen
keine Einzelurheber. Keine neue Fremddatei.

## Regionale Laubsträucher (D543)

`public/material/strauchzweige.webp` enthält zwölf selbst gezeichnete Endtriebkarten von Gewöhnlicher Hasel (*Corylus avellana*), Rotem Hartriegel (*Cornus sanguinea*) und Echtem Faulbaum (*Frangula alnus*). Holz, Verzweigung, Blattspreite, Mittelrippe und Nebenadern werden mit festen Seeds in `tools/strauchatlas.py` erzeugt. Eigene Arbeit, CC0. Die Fotos dienten ausschließlich als Anschauungsmaterial. Die Unterschiede in Spreite und Blattstellung sowie der mehrstämmige Haselstock, die breit ausladenden Hartriegelruten und der lockere aufrechte Faulbaum folgen den fotografischen Artporträts der Bayerischen Landesanstalt für Landwirtschaft. [Fototafeln S. 6, 18 und 19](https://www.lfl.bayern.de/mam/cms07/publikationen/daten/informationen/heimische-gehoelze-unserer-kulturlandschaft_lfl-information.pdf)

Im Œntaler Bezugsrechteck wurde die Hasel am Mitterberg im Kirchbachtal beobachtet (30. Mai 2024). Roter Hartriegel ist rund zwei Kilometer östlich der Spielfeldkante belegt. Beide Arten stehen zudem auf der kommunalen Gehölzliste. [Hasel, Fundmeldung am Mitterberg](https://www.gbif.org/occurrence/5020736379) · [Roter Hartriegel, Fundmeldung vom 24. Mai 2022](https://www.gbif.org/occurrence/3955907515). Der FFH-Managementplan dokumentiert Faulbaum in der Strauchschicht der Moorwälder und den Bergkiefern-Moorwald bei Hochrunst. Die Spielinstanzen werden aus dem Biomraster, der Standortform und dem Seed abgeleitet. Die Artenliste ist regional belegt, die einzelnen Positionen sind modelliert. [Kiefersfelden, Gehölzliste S. 8](https://kiefersfelden.de/wp-content/uploads/2024/05/KIE210_20240408_14Aend_BP_Kieferer_Wiesen_Satzung_A4.pdf#page=8) · [FFH-Fachgrundlagen Moore um Raubling](https://www.lfu.bayern.de/natur/natura2000_managementplaene/8027_8672/doc/8138_372/texte/de8138372_t_fg_ffin_nfin.pdf)

## Siedlungsreste (D542)

Haltestellen und Straßenpunkte des Aschefelds (D886) stammen aus einem Auszug der OSM-API 0.6 vom 22.12.2026, gleiche Filter und Lizenz.

Die Koordinaten in `content/haltestellen.json` kommen aus denselben regionalen OSM-XML-Auszügen wie `content/strassenpunkte.json`. Filter: `highway=bus_stop`, Kartengrenze der jeweiligen Region. © OpenStreetMap-Mitwirkende, [ODbL](https://www.openstreetmap.org/copyright). Wracks und Bauschutt sind Szenenfiktion. Das Pkw-Wrack verwendet das vorhandene CC0-Modell `bauten/milbinger-kleinwagen.glb`; Landbus, Geräteschuppen, Bruchsteinmauern und Unrat entstehen aus eigener Geometrie in `src/world/restmodelle.ts`.

## Wiesenhorste (D541, D555, D556)

`public/material/wiesengras.webp` enthält vier Wuchsformen einer ungemähten Wiese mit je einer offenen Jugendform.
Fünf freigestellte Blätter aus den 2K-Karten `Diffuse`, `dry_diff` und `Alpha` liefern Blattoberfläche und Umriss.
`tools/wiesengras.py` setzt sie auf eigene, aus festen Seeds abgeleitete Blattbögen. Drei echte Fruchtstände aus
den 2K-Farb- und Alphakarten von `grass_medium_01` bewahren Körner, feine Grannen und durchlässige Zwischenräume.
Stiele und Blüten sind projektintern gezeichnet. Jede Kachel entspricht 0,68 m. Quellen und Bearbeitung sind CC0.
[Grass Medium 02, Rico Cilliers, Poly Haven](https://polyhaven.com/a/grass_medium_02) · [Grass Medium 01, Rico Cilliers und Rob Tuytel](https://polyhaven.com/a/grass_medium_01) · [Lizenz](https://polyhaven.com/license)

## Efeukarten (D358)

| Datei unter `public/material/` | Inhalt | Herkunft |
|---|---|---|
| `efeu-karten-farbe.webp` | Vier Efeufelder 1 × 1 m als 2 × 2-Atlas, Grundfarbe und Deckung, 2048 × 2048 | Projektintern prozedural in Blender 5.3 erzeugt (`tools/efeukarten.py`, `tools/efeukarten_pack.py`), Blattgrösse nach `content/massstab.json`. Eigene Arbeit, CC0. |
| `efeu-karten-normal.webp` | Normale im Tangentenraum und Wandabstand (Alpha) derselben Felder | wie oben, gleicher Lauf |
| `streu-karten-farbe.webp` | D361: vier Bodenstreu-Felder 1 × 1 m als 2 × 2-Atlas, Grundfarbe und Deckung | Projektintern prozedural in Blender 5.3 (`tools/streukarten.py`), Grössen nach `content/massstab.json`. Eigene Arbeit, CC0. |
| `streu-karten-normal.webp` | Normale und Höhe über Grund derselben Felder | wie oben |
| `bodenflach-karten-farbe.webp`, `bodenflach-karten-normal.webp` | D366: vier Bodenpflanzen-Felder 1 × 1 m (Sauerklee, Moospolster, Waldmeister, Kräuter/Keimlinge) als 2 × 2-Atlas, Farbe + Deckung, Normale + Höhe | Projektintern prozedural in Blender 5.3 (`tools/bodenkarten.py`), Grössen nach `content/massstab.json`. Eigene Arbeit, CC0. |
| `bodenbusch-karten-farbe.webp`, `bodenbusch-karten-normal.webp`, `boden-karten.json` | D366: vier Büschel 0,8 × 0,8 m von der Seite (Waldmeister, junge Brombeere, Jungbuche, Jungfichte) und das Kachelregister | wie oben |

## Eigenes Material für Haus 308 (D317)

| Datei unter `public/material/` | Inhalt | Herkunft |
|---|---|---|
| `hof-ziel-farbe.webp` | Farbwerte für Kalkputz, Holzschalung, Dachschindeln und Feldsteinsockel | Projektintern mit ImageGen aus dem [eigenen Hof-Zielbild](../docs/bilder/d315-hof-einsturz.webp) erzeugt. [Prompt und Aufbereitung](../docs/HOF_ZIELBILDER.md#spielbare-fassung-von-haus-308-d317). |
| `hof-ziel-normal.webp` | Relief derselben vier Materialien | Projektintern aus den Helligkeitsgradienten der Farbkarte abgeleitet. |
| `hof-efeu-farbe.webp` | Farbkarte für die modellierten Efeublätter an Haus 308, 512 × 512 | D320, eigenes [Hof-Zielbild](../docs/bilder/d315-hof-einsturz.webp) als Referenz für das eingebaute ImageGen. [Prompt](../docs/HOF_ZIELBILDER.md#ausarbeitung-am-zielbild-d320). |
| `hof-himmel-farbe.webp` | Panoramakarte für Wolken über der Hofruine, 1280 × 640 | D320, mit dem eingebauten ImageGen nach der Wolkendecke aus dem [eigenen Hof-Zielbild](../docs/bilder/d315-hof-einsturz.webp) erzeugt. [Prompt](../docs/HOF_ZIELBILDER.md#ausarbeitung-am-zielbild-d320). |

D299: Die Hofvegetation nutzt den bereits eingebundenen MIT-Generator EZ-Tree mit den hier
nachgewiesenen CC0-Ersatzkarten. Neue Mehrstamm-Sträucher werden in `src/world/hofstrauch.ts`
aus dem Seed erzeugt und verwenden den vorhandenen CC0-Atlas `laub-bueschel.webp`.
Keine neuen Fremdmodelle oder Texturdateien; keine Bibliotheks-Bilder ungeklärter Herkunft.

## Milbinger Wolkenaufnahme (D344)

| Datei unter `public/material/` | Inhalt | Herkunft |
|---|---|---|
| `milbinger-wolkendecke.webp` | Fotografierte obere Himmelshalbkugel für Milbinger vor der Heilung, 1024 × 256 | D344, CC0. [Overcast Soil (Pure Sky)](https://polyhaven.com/a/overcast_soil_puresky) von Sergej Majboroda (Foto) und Jarod Guest (Himmelsbearbeitung). 1K-Radiance-Quelle, Belichtung auf den oberen Himmel normiert, danach sRGB-WebP. |

## Straßenmobiliar (D347)

| Datei unter `public/` | Rolle | Autor | Lizenz | Quelle |
|---|---|---|---|---|
| `bauten/wehrgeroell.glb` | D1847. Sechs verbundene Schalen, mit Meshopt auf 1100, 144 und 52 Dreiecke reduziert, Original-UV, Farbe, Normale und Rauheit je Satz als eingebettete WebP 1024². Bearbeitung und Einbau im Spiel erlaubt. | Kless Gyzen | CC0 1.0 | Poly Haven [Rock Moss Set 01](https://polyhaven.com/a/rock_moss_set_01) rock02, rock03, rock06 und [Rock Moss Set 02](https://polyhaven.com/a/rock_moss_set_02) rock08, rock12, rock07. Beide lokalen 2K-glTF, Lizenzbeleg D230 bei fels-moos-1 und -2. `tools/phprops.ts wehr`. |
| `material/wehrschlamm.webp` | D1847. Schlamm auf den Schwellen und Uferstufen nach dem Auslaufen. Farbaufnahme aus dem lokalen 2K-Satz auf 512² gebracht. Bearbeitung und Einbau im Spiel erlaubt. | Poly Haven, Einzelurheber im lokalen Beleg nicht genannt | CC0 1.0 | [Mud Forest](https://polyhaven.com/a/mud_forest), Lizenzbeleg hier unter Felsmulde, Boden. `tools/phprops.ts wehr`. |
| `bauten/milbinger-kleinwagen.glb` | Verlassener Kompaktwagen | tevy | CC0 1.0 | [Five-Door Hatchback](https://tevy.dev/models/hatchback), v1 LOD1. Quelle mit `tools/kompaktwagen-pack.mjs` für WebGL gepackt. Rost, Schmutz und veränderte Glasoberflächen entstehen im Spiel. |

Laternen, Schilder, Reifen, Spielzeug und Sandrahmen sind eigene prozedurale Modelle.

D539: `content/strassenpunkte.json` stammt aus der OpenStreetMap-API 0.6,
Kartenauszüge für die Regionsgrenzen Œntal und Fahlmoos am 02.12.2026.
Kartierte Knoten behalten die Knoten-ID. Straßennamenschilder an Kreuzungen
und ergänzte Lichtmasten an `lit=yes`-Wegen behalten die Weg-ID und sind als
Ableitungen markiert. Erzeugt mit `tools/strassenpunkte.py`.
© [OpenStreetMap-Mitwirkende, ODbL 1.0](https://www.openstreetmap.org/copyright).

## Vergleichsmodell D250

`public/vergleich/triposr-fels-d250.glb` wurde mit dem MIT-lizenzierten
[TripoSR](https://github.com/VAST-AI-Research/TripoSR) auf dem öffentlichen Host
`codemaker2015/TripoSR` (Stand `9ba6f9a8fc9a2d13253d5f63c184767b101173ad`,
Gitter 128, keine Hintergrundentfernung) aus einem eigenen Blender-Render erzeugt.
Die Vorlage zeigt `findling_scan_e.glb` und `fels-moos-1-farbe.webp` aus dem
CC0-Scan [rock_moss_set_01](https://polyhaven.com/a/rock_moss_set_01) von Kless Gyzen.
GLB: 641.048 Byte, 31.948 Dreiecke, SHA-256
`e809c48254898971571639dace268c5581b54daef2600646d939f802c34da023`.
Das Modell ist eine isolierte Vergleichsprobe, keine Freigabe fuer Spielinhalte.

Jede Datei unter `public/creatures` und `public/figuren` steht hier mit Autor und Lizenz. Das ist
keine Höflichkeit: **CC-BY verlangt die Namensnennung**, und ohne diese Tabelle
wäre die Bedingung nicht erfüllt. `tools/quality.ts` prüft deshalb, dass jede
Modelldatei einen Eintrag hat und jeder Eintrag eine Datei — ein Modell ohne
Zeile ist ein **Blocker**, keine Warnung.

## Warum überhaupt CC-BY

ADR-0002 sagt CC0. Am 31.08.2026 hat Flo die Abweichung für Kreaturmodelle
freigegeben: Die Alpennischen des Rosters — Steinbock, Gams, Wildschwein,
Murmeltier, Schneehase, Baummarder, Feuersalamander — kommen in CC0-Paketen
schlicht nicht vor (G-123, G-124). Die Alternative wäre ein Generator gewesen,
und der ist auf beiden Rechnern nicht lauffähig (G-119).

**Für Props bleibt es bei CC0.** Die Ausnahme gilt nur für `public/creatures`.

## Einzelproben für G-150

Der **Neuaufbau** verwendet [MPFB](https://github.com/makehumancommunity/mpfb2/tree/30c159e4632ce72a6c0c6ec9650987cf432608cc/src/mpfb/data), Grundnetz `3dobjs/base.obj` und unter `targets/macrodetails` die beiden Dateien `caucasian-female-young.target.gz` und `caucasian-female-old.target.gz` des MakeHuman-Teams ([CC0, Abschnitt C](https://github.com/makehumancommunity/mpfb2/blob/30c159e4632ce72a6c0c6ec9650987cf432608cc/LICENSE.md)). Nur der Kopf und der Hals werden aus dem Grundnetz übernommen. Die Figur erhält eine neue Form, UV-Unterteilung, Haut aus beiden G-150-Ansichten, Augenanschluss und Gesichtsmimik. Augen und Mundbestandteile aus der bisherigen Antipov-Studie behalten die unten angegebene CC-BY-Nennung. Frisur und Kleidung stammen aus dem bestehenden Prototyp.

Der Zielabgleich der Brachgängerin verwendet lokale Pigmentkontraste aus der eigenen [G-150-Studie](../docs/bilder/zielbild/g150-brachgaengerin-studie-01.png). Die Strähnen an den Schläfen entstehen prozedural. Für den verformten Kopf gilt weiterhin die folgende Quellenangabe.

Die lokale Studie „Scantransfer“ verarbeitet die Gesichtsfläche von [Human](https://sketchfab.com/3d-models/human-ba56b4630f77467f9df8beec32772860) von **thunk3d.scanner**, Thunk3D Fisher S, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), [Lizenzangabe des Modells](https://api.sketchfab.com/v3/models/ba56b4630f77467f9df8beec32772860). [GLB aus Objaverse](https://huggingface.co/datasets/allenai/objaverse/resolve/main/glbs/000-059/ba56b4630f77467f9df8beec32772860.glb). Für G-150 wurde die Gesichtsoberfläche ausgeschnitten, ausgerichtet, neu abgetastet und regional an die Kopfform angepasst. Die beweglichen Augen- und Mundränder bleiben ausgespart. Wangen und Nase sind zusätzlich modelliert. Keine Scantextur übernommen. Der Versuch bleibt außerhalb der Spielwelt.

Für den lokalen Kopfvergleich der Brachgängerin wurde [Female Head Textured](https://sketchfab.com/3d-models/female-head-textured-e774147bf2224e6f83ec89f67ec2ecb6) von [Alexander Antipov](https://sketchfab.com/Dessen) über [Objaverse](https://huggingface.co/datasets/allenai/objaverse) verwendet, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Bearbeitet wurden Schädelform, Augen und Materialien. Brauen und Wimpern wurden ergänzt. Frisur und Kleidung stammen aus der bisherigen Studie. Die separate Vorprobe [Angelica](https://sketchfab.com/3d-models/angelica-27f75fa94c384000bb6a79a3000f8e80) von NikZava284 / DarkNik (CC BY 4.0) wurde verworfen. Beide Proben liegen außerhalb des Spiels. Die Quellen belegen keinen Gesichtsscan.

Für den isolierten Lichttest der Brachgängerin wurde die Kopfhaut aus `duo02` mit der Gesichtstextur `skins/old_caucasian_female/old_lightskinned_female_diffuse.png` aus den [MakeHuman System Assets](https://static.makehumancommunity.org/assets/assetpacks/makehuman_system_assets.html) kombiniert. CC0 gemäß Materialdatei, Data Collection AB, Joel Palmius und Jonas Hauquier, 2020. Die lokale Testdatei bleibt außerhalb des Spielpakets.

`assets/referenz/duo03/brachgaengerin.glb` (D760) ist `duo02` mit dem Kopf, dem Haar und dem Kragen der Codex-Studie „Scantransfer“ vom 20.12.2026, mit `tools/kopfstudie.mjs` an das Skelett gebunden. Es gelten die Quellen „Neuaufbau“, „Scantransfer“ und „Female Head Textured“ oben, für den Kopf also CC BY 4.0 mit Namensnennung. **Nicht übernommen** ist die spätere Fassung derselben Studie (Ordner `meta`, 21.12.2026): Ihr Kopfnetz ist die MetaHuman-Figur „Ada“ aus den Testdaten des [Character-DNA-Add-ons](https://github.com/poly-hammer/character-dna-addon). Eine Freigabe dieser Testdaten für die Auslieferung im Spiel ist nicht belegt (Quellennotiz der Studie, D469).

`assets/referenz/duo02/` baut auf den nachstehenden Quellen von `duo/` auf. Eigene Ergänzungen sind die neue Form von Gesicht und Haaren, Lidschluss und Blickbewegung, Falten, Gurt, Tasche und Stiefel sowie Schädel, Lidränder und Fellzeichnung des Fuchses. Für die optionale Tageslichtansicht verwendet die Werkstatt das unten aufgeführte `alps_field_1k.hdr`. Die Studien bleiben reine Formreferenzen.

Unter `assets/referenz/duo/` liegen drei weitere Werkstattdateien. `rotfuchs-grundform.glb` ist der eigene anatomische Entwurf B. Der gesunde `rotfuchs.glb` ergänzt selbst modellierte Haare, Tasthaare, Augen und einen eigenen Schritt für 25 Gelenke. Die [Tierbelege](../docs/referenz/REFERENZ_TIERE.md) und die obere Reihe des [Modellblatts](../docs/bilder/messvorlage/g150-spuerfuchs-studie-01.png) dienten der Sichtprüfung. Die Färbung wurde am Netz berechnet.

Die neue `duo/brachgaengerin.glb` verwendet Körper, Ausrüstung und Bewegungen der Referenz 02. Anstelle des früheren Kopfes steht ein eigener Aufbau auf dem CC0-Grundnetz aus MPFB 2.0.18 (MakeHuman, Data Collection AB, Joel Palmius und Jonas Hauquier, September 2020). [Herkunft des Grundnetzes](../docs/referenz/REFERENZ_MENSCHEN.md). Haut, Haarsträhnen, Augen und Kragen sind eigene Arbeiten. Die Schritte für den ebenen Studioboden sind in der [Modellwerkstatt](referenz/README.md) dokumentiert.

Die drei aufbereiteten Modelle in `assets/referenz/` bleiben außerhalb des PWA-Pakets. Die Modellblätter in `docs/bilder/zielbild/` dienen der Sichtprüfung. Verwendet wurden die folgenden Quellen.

| Datei | Herkunft und Verarbeitung |
|---|---|
| `brachgaengerin.glb` | Quaternius, Universal Base Characters und Modular Character Outfits (CC0, D175), eigene BRACHLAND-Anpassungen an Kopf, Haaren und Kleidung. Referenz 02 mit sieben modellierten Zugfalten und prozeduralen Stoff- und Lederkarten. Gemeinsame Bewegungsdatei `public/figuren/held/held-clips.glb` wie unten. |
| `marionettenfuchs.glb` | BRACHLAND-Eigenkonstruktion des Endwirts mit eigenem Rig. Blender-Materialien aus der Endwirt-Szene auf Bau07 übertragen. Durchgang 06 mit Fell, trockener Resthaut, Myzelfilz und Lamellen. |
| `flussvater.glb` | BRACHLAND-Eigenkonstruktion aus der Wehrprobe 1318, Materialstand 1431. Korrigierter Neuaufbau mit prozeduraler Marmorierung, Falten, Narben und den fünf Bewegungen des Wehrmodells. |

## Modelle

| Datei | Rolle | Autor | Lizenz | Quelle |
|---|---|---|---|---|
| `material/biberstein-farbe.webp`, `material/biberstein-normal.webp` | Gestein der Biberklause, Farbe und geschätzte Normale | Edelmauswaldgeist, Bearbeitung BRACHLAND | CC0 | [Biberklause Brannenburg 2](https://commons.wikimedia.org/wiki/File:Biberklause_Brannenburg_2.jpg), Ortsfoto der Nagelfluh |
| `flussvater-lang.glb`, `flussvater-feinhaut.webp` | Marmorierung und Feinhaut am langen Flussvater (D1850) | Rob Tuytel, Bearbeitung BRACHLAND | CC0 | [Poly Haven · brown_leather](https://polyhaven.com/a/brown_leather) und [fabric_leather_02](https://polyhaven.com/a/fabric_leather_02) |
| `spuerfuchs.glb` | Spürfuchs | Quaternius | CC0 | poly.pizza, Animated Animal Pack |
| `k7-wolf.glb` | K7-Wolf | Quaternius | CC0 | poly.pizza, Animated Animal Pack |
| `kampf/k7-wolf.glb` | K7-Wolf mit Rig für den Kampf (D172) | Quaternius | CC0 | dasselbe Modell, gebunden an Skelett und Clips der Quelle (Animated Animal Pack, „Wolf“: Idle, Walk, Gallop, Attack, HitReact, Death) mit `tools/kampftierbau.py` |
| `k7-wolf-gelenk.glb` | K7-Wolf mit Gelenken für Welt und Kampf (D764) | BRACHLAND-Eigenbau auf dem Skelett von Quaternius | CC0 | Körper, Fell, Klemmrippen, Befall und Schritt aus `tools/tiere/wolfbau.mjs`; Skelett, Gewichte und die übrigen sechs Clips aus `kampf/k7-wolf.glb` |
| `myzelmolch-gelenk.glb` | Myzelmolch mit Gelenken für Welt und Kampf (D763) | BRACHLAND-Eigenbau | CC0 | vollständig aus `tools/tiere/molchbau.mjs` berechnet, keine fremden Daten |
| `flussvater-wehr.glb` | Flussvater am Wehr mit drei Lagen (D762) | BRACHLAND-Eigenbau | CC0 | aus `assets/referenz/flussvater.glb` mit `tools/tiere/spielpaket.mjs wels` für das Spiel gepackt |
| `kampf/grathorn.glb` | Grathorn mit Rig für den Kampf (D172) | Quaternius | CC0 | dasselbe Modell, Skelett und Clips der Quelle (Animated Animal Pack, „Stag“: Idle, Walk, Gallop, Attack_Headbutt, HitReact, Death) |
| `kampf/spuerfuchs.glb` | Spürfuchs mit Rig für den Kampf (D173) | Quaternius | CC0 | dasselbe Modell, Skelett und Clips der Quelle (Animated Animal Pack, „Fox“: Idle, Walk, Gallop, Attack, HitReact links/rechts, Death), `tools/kampftierbau.py` |
| `kampf/nebelgams.glb` | Nebelgams mit Rig für den Kampf (D173) | Quaternius | CC0 | dasselbe Modell, Skelett und Clips der Quelle (Animated Animal Pack, „Deer“: Idle, Walk, Gallop, Attack_Headbutt, HitReact links/rechts, Death) |
| `kampf/waffen.glb` (alle Knoten: `Klinge`, `Klinge3`, `Axt`, `Axt3`, `Speer`, `Speer3` seit D421; `Hirschfaenger`, `Messer`, `Raeucherkanne` seit D414) | Waffenmodelle der Hauptfigur und der Gegner (D414, D421) | eigene Arbeit (BRACHLAND) | CC0 | aus Grundformen gebaut mit `tools/waffenmodelle.py`, in die Datei gelegt mit `tools/waffenmodelle_pack.mjs`; keine fremde Vorlage, keine Textur; D429: Axt als Zweihand-Fällaxt neu (Kopf 1,41 kg, Hickorystiel 0,68 kg, zwei Griffpunkte) |
| `kampf/fein/klinge-0.glb` bis `klinge-3.glb`, `kampf/fein/axt-0.glb` bis `axt-3.glb`, `kampf/fein/speer-0.glb` bis `speer-3.glb`, `kampf/fein/hirschfaenger-0.glb` bis `hirschfaenger-2.glb`, `kampf/fein/messer-0.glb` bis `messer-2.glb`, `kampf/fein/gatterblatt-0.glb`, `kampf/fein/einsatzaxt-0.glb`, `kampf/fein/jagdspiess-0.glb` | Moderne Waffen je Schmiedestufe (D1323, Vorgabe seit D1324): Lenker, Spalthammer, Fanggabel, Dienstmesser, Wechselklinge; für Gegner Gatterblatt, Einsatzaxt, Jagdspieß | eigene Arbeit (BRACHLAND) | CC0 | Form aus `tools/waffenentwurf.py`, Netz und Bilder mit `tools/waffenspiel.py` in Blender gebacken (Stoffe aus `tools/waffenframe.py`), verpackt mit `tools/waffenfein_pack.mjs`; keine fremde Vorlage, kein fremdes Bild, alle Aufschriften erfunden |
| `held/m-waldlaeufer.glb`, `held/m-bauer.glb`, `held/w-waldlaeufer.glb`, `held/w-bauer.glb` | Hauptfigur-Gestalten (D175) | Quaternius | CC0 | Universal Base Characters (Standard: Kopf/Augen/Brauen der Superhero-Körper, Frisuren „Rigged to Head Bone") + Modular Character Outfits – Fantasy (Standard: Ranger, Peasant), zusammengesetzt mit `tools/heldbau.py`, gepackt mit `tools/heldpack.ts` |
| `held/w-waldlaeufer-fein.glb` | Brachgängerin, Spielfassung (D760) | BRACHLAND-Eigenbau auf Quaternius, MPFB 2.0.18 (MakeHuman, Data Collection AB, Joel Palmius, Jonas Hauquier), thunk3d.scanner, Alexander Antipov und Google (GNM Head) | CC BY 4.0 (Kopf), Apache 2.0 (Kopfform), übrige Teile CC0 | Kopf stark verändert nach „Human“ von thunk3d.scanner (sketchfab.com/3d-models/human-ba56b4630f77467f9df8beec32772860) und „Female Head Textured“ von Alexander Antipov (sketchfab.com/3d-models/female-head-textured-e774147bf2224e6f83ec89f67ec2ecb6) auf dem CC0-Grundnetz von MPFB, Mimik und Augen seit D773 aus Grundnetz und Formzielen von MPFB (CC0) mit `tools/menschkopf.mjs`, Kopfform seit D779 mit dem statistischen Kopfmodell GNM Head v4 von Google (github.com/google/GNM, Apache 2.0) aus zwei eigenen Bildern einer frei erfundenen Frau berechnet (`tools/gesicht`; Bilder am 22.12.2026 von Flo mit Googles Bild-KI erzeugt, Herkunftssiegel C2PA in der Datei, `docs/bilder/zielbild/g150-brachgaengerin-vorn-02.jpg` und `-schraeg-02.jpg`), kein Scan und kein Foto einer wirklichen Person, Hautfarbe aus denselben beiden Bildern, verdeckte Stellen aus der Studie, Kragen eigene Arbeit, Haar aus `tools/haarbau.mjs` berechnet, Feldjacke, Schultertuch und Kapuze seit D923 eigener Schnitt mit selbst gerechnetem Stofffall (`assets/kleid/brachgaengerin/`); aus `assets/referenz/duo03/brachgaengerin.glb` mit `tools/heldfein.mjs` verringert; übrige Frisuren und Skelett aus `assets/referenz/brachgaengerin.glb` |
| `held/gangkleid/w-waldlaeufer-fein.glb` | Brachgängerin, neu geschneidert (D1818, D1839, D1845, D1841) | BRACHLAND-Eigenbau auf Quaternius, MPFB 2.0.18 (MakeHuman, Data Collection AB, Joel Palmius, Jonas Hauquier), thunk3d.scanner, Alexander Antipov und Google (GNM Head) | CC BY 4.0 (Kopf), Apache 2.0 (Kopfform), übrige Teile CC0 | Wie `held/w-waldlaeufer-fein.glb`, dazu Ärmel, Hose, Schultertuch und Kapuze aus `assets/kleid/brachgaengerin/gang/` (Eigenbau), Stofflagen aus hessian_380, rough_linen, poly_wool_herringbone und caban von colormass und Rico Cilliers (Poly Haven) sowie Leather014 und Fabric034 (ambientCG, Lennart Demes), CC0, Bearbeitung und Verwendung im Spiel frei, Maße unten bei D1841, nur hinter `?gangkleid=1` |
| `held/m-waldlaeufer-fein.glb` | Brachgänger, Spielfassung (D1343) | BRACHLAND-Eigenbau auf Quaternius, MPFB 2.0.18 (MakeHuman, Data Collection AB, Joel Palmius, Jonas Hauquier), thunk3d.scanner, Alexander Antipov und Google (GNM Head) | CC BY 4.0 (Kopf), Apache 2.0 (Kopfform), übrige Teile CC0 | Wie `held/w-waldlaeufer-fein.glb`: Kopf auf dem CC0-Grundnetz von MPFB (Hautbild der verdeckten Stellen nach „Human“ von thunk3d.scanner, sketchfab.com/3d-models/human-ba56b4630f77467f9df8beec32772860, und „Female Head Textured“ von Alexander Antipov, sketchfab.com/3d-models/female-head-textured-e774147bf2224e6f83ec89f67ec2ecb6), Kopfform mit dem statistischen Kopfmodell GNM Head v4 von Google (github.com/google/GNM, Apache 2.0) aus zwei eigenen Bildern eines frei erfundenen Mannes berechnet (Bilder am 25.12.2026 von Flo mit Googles Bild-KI erzeugt, Herkunftssiegel C2PA in der Datei, `docs/bilder/zielbild/g150-brachgaenger-vorn-01.jpg` und `-schraeg-01.jpg`), kein Scan und kein Foto einer wirklichen Person, Hautfarbe aus denselben Bildern; Haar und Kleidung der Brachgängerin mit `tools/koerperwechsel.mjs` auf den männlichen MPFB-Körper übertragen; Skelett aus `held/m-waldlaeufer.glb`; gebaut mit `tools/heldfein.mjs` |
| `held/w-waldlaeufer-straehnen.bin`, `held/m-waldlaeufer-straehnen.bin`, `held/w-magd-straehnen.bin`, `held/w-schmiedin-straehnen.bin` und `held/gangkleid/w-waldlaeufer-straehnen.bin` | Einzelne Haarsträhnen der Brachgängerin (D1230), des Brachgängers (D1343), der Magd (D1233) und der Schmiedin (D1354), dazu die Brachgängerin mit gelockertem Dutt (D1825) | BRACHLAND-Eigenbau | CC0 | Gerechnet mit `tools/haarstraehnen.mjs` entlang der eigenen Haarbahnen aus `tools/haarbau.mjs` |
| `held/w-magd-fein.glb` und `held/w-magd-fern.glb` | Magd, nah und fern (D920) | BRACHLAND-Eigenbau auf Quaternius, MPFB 2.0.18 (MakeHuman, Data Collection AB, Joel Palmius, Jonas Hauquier), thunk3d.scanner, Alexander Antipov und Google (GNM Head) | CC BY 4.0 (Kopf), Apache 2.0 (Kopfform), übrige Teile CC0 | Kopf stark verändert nach „Human“ von thunk3d.scanner (sketchfab.com/3d-models/human-ba56b4630f77467f9df8beec32772860) und „Female Head Textured“ von Alexander Antipov (sketchfab.com/3d-models/female-head-textured-e774147bf2224e6f83ec89f67ec2ecb6) auf dem CC0-Grundnetz von MPFB, Mimik und Augen seit D773 aus Grundnetz und Formzielen von MPFB (CC0) mit `tools/menschkopf.mjs`, Kopfform seit D779 mit dem statistischen Kopfmodell GNM Head v4 von Google (github.com/google/GNM, Apache 2.0) aus zwei eigenen Bildern einer frei erfundenen Frau berechnet (`tools/gesicht`; Bilder am 22.12.2026 von Flo mit Googles Bild-KI erzeugt, Herkunftssiegel C2PA in der Datei, `docs/bilder/zielbild/g150-magd-vorn-01.jpg` und `-profil-01.jpg`), kein Scan und kein Foto einer wirklichen Person, Hautfarbe aus denselben beiden Bildern, verdeckte Stellen aus der Studie, Kleidung, Stiefel, Hände und Stoffe eigene Arbeit (`tools/magdteile.mjs`, `tools/magdkleid.mjs`, Stoffsimulation `tools/kleidbau.py`), Haar aus `tools/haarbau.mjs` berechnet, Bewegungen am Bach von Hand gesetzt (`assets/clips/magd-bach.json`); gebaut mit `FIGUR=magd tools/heldfein.mjs`, die ferne Fassung mit `tools/fernfigur.mjs`; Skelett aus `assets/referenz/brachgaengerin.glb` |
| `held/m-bursche-fein.glb`, `held/m-bursche-fern.glb`, `held/m-wirt-fein.glb`, `held/m-wirt-fern.glb`, `held/w-alte-fein.glb` und `held/w-alte-fern.glb` | Bursche, Wirt und die Alte, nah und fern (D929) | BRACHLAND-Eigenbau auf Quaternius, MPFB 2.0.18 (MakeHuman, Data Collection AB, Joel Palmius, Jonas Hauquier), thunk3d.scanner, Alexander Antipov und Google (GNM Head) | CC BY 4.0 (Kopf), Apache 2.0 (Kopfform), übrige Teile CC0 | Kopf stark verändert nach „Human“ von thunk3d.scanner (sketchfab.com/3d-models/human-ba56b4630f77467f9df8beec32772860) und „Female Head Textured“ von Alexander Antipov (sketchfab.com/3d-models/female-head-textured-e774147bf2224e6f83ec89f67ec2ecb6) auf dem CC0-Grundnetz von MPFB, Mimik und Augen seit D773 aus Grundnetz und Formzielen von MPFB (CC0) mit `tools/menschkopf.mjs`, Kopfform seit D779 mit dem statistischen Kopfmodell GNM Head v4 von Google (github.com/google/GNM, Apache 2.0) aus je zwei eigenen Bildern frei erfundener Menschen berechnet (`tools/gesicht`; Bilder am 23.12.2026 von Flo mit Googles Bild-KI erzeugt, Herkunftssiegel C2PA in der Datei, `docs/bilder/zielbild/g150-<figur>-vorn-01.jpg` und `-profil-01.jpg`), kein Scan und kein Foto einer wirklichen Person, Hautfarbe aus denselben beiden Bildern, verdeckte Stellen aus der Studie, Kleidung, Stiefel, Hände und Stoffe eigene Arbeit (`tools/bewohnerschnitt.mjs`, `tools/bewohnerkleid.mjs`, `tools/brustbein.mjs`, Stoffsimulation `tools/kleidbau.py`), Haar aus `tools/haarbau.mjs` und `tools/haarkurz.mjs` berechnet; gebaut mit `FIGUR=<figur> tools/heldfein.mjs`, die ferne Fassung mit `tools/fernfigur.mjs`; Skelett aus `assets/referenz/brachgaengerin.glb` |
| `held/m-foerster-fein.glb`, `held/m-foerster-fern.glb`, `held/w-schmiedin-fein.glb` und `held/w-schmiedin-fern.glb` | Förster und Schmiedin, nah und fern (D1353, D1354) | BRACHLAND-Eigenbau auf Quaternius, MPFB 2.0.18 (MakeHuman, Data Collection AB, Joel Palmius, Jonas Hauquier), thunk3d.scanner, Alexander Antipov und Google (GNM Head) | CC BY 4.0 (Kopf), Apache 2.0 (Kopfform), übrige Teile CC0 | Kopf stark verändert nach „Human“ von thunk3d.scanner (sketchfab.com/3d-models/human-ba56b4630f77467f9df8beec32772860) und „Female Head Textured“ von Alexander Antipov (sketchfab.com/3d-models/female-head-textured-e774147bf2224e6f83ec89f67ec2ecb6) auf dem CC0-Grundnetz von MPFB, Mimik und Augen seit D773 aus Grundnetz und Formzielen von MPFB (CC0) mit `tools/menschkopf.mjs`, Kopfform seit D779 mit dem statistischen Kopfmodell GNM Head v4 von Google (github.com/google/GNM, Apache 2.0) aus je zwei eigenen Bildern frei erfundener Menschen berechnet (`tools/gesicht`; Bilder am 26.12.2026 mit ChatGPT (OpenAI) erzeugt, `docs/bilder/zielbild/g150-<figur>-vorn-01.jpg` und `-profil-01.jpg`), kein Scan und kein Foto einer wirklichen Person, Hautfarbe aus denselben beiden Bildern, verdeckte Stellen aus der Studie, Kleidung, Stiefel, Hände und Stoffe eigene Arbeit (`tools/bewohnerschnitt.mjs`, `tools/bewohnerkleid.mjs`, `tools/brustbein.mjs`, Stoffsimulation `tools/kleidbau.py`), Haar und Bart aus `tools/haarbau.mjs`, `tools/haarfoto.mjs` und `tools/bartfoto.mjs` berechnet; gebaut mit `FIGUR=<figur> tools/heldfein.mjs`, die ferne Fassung mit `tools/fernfigur.mjs`; Skelett aus `assets/referenz/brachgaengerin.glb` |
| `held/m-foerster-schneider.glb`, `held/m-foerster-schneider-fern.glb` und `held/schneider/*.webp` | Förster mit Kleidung aus Schnittmustern, nah und fern, hinter `?schneider=1` (D1690) | BRACHLAND-Eigenbau, Körper, Kopf, Haar und Stiefel wie `held/m-foerster-fein.glb` | wie `held/m-foerster-fein.glb`, Kleidung eigene Arbeit, Stoffscans CC0 | Hemd, Weste und Hose eigene Schnitte und Stoffsimulation unter `tools/schneiderei`, Stoffscans von Poly Haven und ambientCG (Tabelle zu D1690 weiter unten) |
| `held/m-wirt-schneider.glb` und `held/m-wirt-schneider-fern.glb` | Wirt, 1,666 m, Hemd, Weste und Hose auf seinem Körper neu zugeschnitten und gefallen, hinter `?schneider=1` (D1767), Tresenhaltung zusätzlich mit `lebendig=1` (D1844) | BRACHLAND-Eigenbau, Körper, Kopf, Haar und Stiefel wie `held/m-wirt-fein.glb` | wie `held/m-wirt-fein.glb`, Kleidung eigene Arbeit, Stoffscans CC0 | `tools/schneiderei/wirt.mjs`, Schnittmaße in `tools/schneiderei/schnittmasse.json`, Körpermaße, Abrieb, Flicken, Taschen, Bart und Kragenlage aus dem eigenen Zielbild `docs/bilder/zielbild/g150-wirt-ganz-01.jpg`, Kopfmaß und Ausgleichsform für die Tresenhaltung nach `docs/bilder/zielbild/haltung-wirt.jpg` |
| `held/m-wirt-tresen.glb` | Wirt, Hemd, Weste, Kragen, Hals und Lappen in der Tresenhaltung, hinter `?schneider=1&lebendig=1` (D1844, Runde 7) | BRACHLAND-Eigenbau; Gewebe aus `held/schneider/leinen.webp` und `wollkoeper.webp` (Poly Haven, rough_linen und poly_wool_herringbone), Halshaut aus dem Kopfbild von `held/m-wirt-schneider.glb` | CC0 (Gewebe), Kopfbild wie `held/m-wirt-schneider.glb` | Falten, Verdeckung und Frottee sind gerechnet. Aus `docs/bilder/zielbild/haltung-wirt.jpg` stammen nur abgelesene Umrisse und Linienlagen sowie ein Farbmittelwert je Stoff; kein Bildinhalt ist in eine Textur gelangt. |
| `held/held-clips.glb` | Clips der Hauptfigur (D175, nur Knochen) | Quaternius | CC0 | Universal Animation Library 2 (Schwertkombos, Block, Rückstoss, Taumeln) und die Clips der alten Wanderin (Quaternius-Rig, eigene Waffenclips), übertragen mit `tools/heldbau.py` |
| `held/held-clips.glb` (Clips `Messer_*`, `Geraet_Blasebalg`; seit D429 `Axt_*`, `Axt_Hieb` statt `Axe_Overhead`) | Langes Messer und Räucherkanne (D414), Zweihand-Fällaxt (D429); D452: Körper von `Axt_Hieb`/`Axt_Schwer` von Hand nachgezogen nach Messwerten (Becken, Rumpfneigung, Zeiten) aus dem Commons-Video *Wood cleaving - 2016* (CC BY-SA 4.0, Jarek Tuszyński) — Zahlen als Vorlage, keine Pose übernommen | eigene Arbeit (BRACHLAND), Rig Quaternius | CC0 | Schlüsselbilder in `tools/waffenclips.py` auf der alten Wanderin (`public/figuren/wanderin.glb`), über die Weltformel auf die Hauptfigur mit `tools/clipnachbau.py`, eingefügt mit `tools/clipnachbau.mjs` D456: alle Clips aus Schlüsselbildern neu gebaut (eigene Arbeit, `tools/waffenclips.py`), dazu `Klinge_Hieb_A/B`, `Klinge_Schwer`, `Klinge_Lauf`, `Klinge_Block`, `Hirsch_*`, `Koerper_*` — Vorlagen: Fechtbücher (Liechtenauer/Ringeck, Meyer; gemeinfrei) und USDA *An Ax to Grind*; keine fremde Animation; 45 Clips, 1024 KB D460: Fortbewegung (`Koerper_Gang`, `_Laufschritt` = `Run`, `_Sprint`, `_Anlauf`, `_Abstoppen`, `_Wenden_*`, `_Kehrt_*`, `_Rolle` = `Roll`, `_Sprung_*`, `_Klettern`, `_Schwimmen`) und Trage-Huten (`Axt_Trage`, `Speer_Trage`, `Messer_Trage`) — eigene Arbeit, gerechnet in `tools/waffenclips.py` nach Kennwerten der Ganganalyse (Zahlen als Anker, keine fremde Animation); `Run_Paket`, `Roll_Paket` sind die umbenannten Paketclips (Quaternius, CC0); 68 Clips, 1339 KB |
| `held/held-clips-video.glb` (D953, D955, nur `?videoclips=1`) | Elf Clips nach Aufnahmen und drei eigene ohne Aufnahme, `Koerper_Ergeben` (D957) sowie `Gegner_Hieb_A` und `Gegner_Hieb_B` (D1241, geladen auch mit `?kampfbild=1`), auf dem Skelett von `held-clips.glb` | Schlüsselposen BRACHLAND nach: „Tameshigiri“, Jan Weiss (CC0); Touché, University of Bath, Javier Dehesa, Andrew Vidler, Christof Lutteroth, Julian Padget (CC BY 4.0, doi.org/10.15125/BATH-00754, bearbeitet); US Army TF-25 (gemeinfrei); US Marine Corps, DVIDS 756766 und 756798, Bruce Hardcastle, DVIDS 759307, GySgt Travis Titopace (gemeinfrei) | wie Quellen | `docs/design/BRACHLAND_Waffenbewegungen_v1.md` §11 |
| `../content/figurgegner.json` → `klingenprobe` (D1241, aus) | Wegelagerer, Querverlagerung und rechter Knöchelhub über `Gegner_Hieb_B`. 31 und 16 abgeleitete Werte in Metern, keine BVH, keine Finger oder Waffendaten. | Carnegie Mellon University Graphics Lab, BVH von Bruce Hahne (cgspeed) | CMU-Nutzungsbedingungen laut lokalem Quellenblatt, Spielnutzung auch kommerziell erlaubt, kein Weiterverkauf der Daten auch in umgerechneter Form. The data used in this project was obtained from mocap.cs.cmu.edu. | [CMU](https://mocap.cs.cmu.edu/), [02_08](https://github.com/una-dinosauria/cmu-mocap/blob/master/data/002/02_08.bvh), SHA-256 `6b0e2dfc0d3f5085851952673c295057e3586961ec91a78f8ea52ec7b2ba85da`. Lokale Freigabe und Quellen in `.cache/belege/cmu-klinge-alltag/QUELLEN.md`, `pruefung.json` und `.cache/belege/UEBERGABE.md` vom 29.12.2026. Bilder 228–528 ab null bei 120 Hz, alle zehn Bilder Mittel über ±2, linkes Bein auf 0,887589 m von `m-bauer.glb` normiert, linearen Versatz der Endpunkte abgezogen. −Hips.Z bei 288/378/438 ergibt −0,0990/+0,0387/+0,1677 m zusätzlich quer. Die Vorstreckung bei 378 ist die Zuordnung zum Spieltreffer, kein gemessener Klingenkontakt. RightFoot.Y aus 228–378 als Hub der rechten Sohle auf die ersten 0,25 s verkürzt, danach linker Schritt bis 0,50 s. Schrittwege, linker Hub und Kettenanschluss aus dem gepackten Spielclip, 0,30 m Vorschritt für die bestehende Reichweite. Becken und Standbein zeigen die Verlagerung, Bodenkräfte wurden nicht gemessen. |
| `held/lebendig.bin` (D1711, D1738, `?lebendig=1`) | Bewegungen der sechs Dorfbewohner, geschnitten, neu ausgerichtet, auf 30 Hz umgerechnet und quantisiert | 100STYLE, Ian Mason, Sebastian Starke, Taku Komura (2022). CMU Graphics Lab Motion Capture Database, Carnegie Mellon University, BVH-Fassung Bruce Hahne (cgspeed) | 100STYLE [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), bearbeitet. CMU frei für alle Zwecke, kein separater Weiterverkauf der Daten | doi.org/10.1145/3522618, zenodo.org/records/8127870 (ArmsBySide_ID, ArmsFolded_ID, HandsInPockets_ID). mocap.cs.cmu.edu, github.com/una-dinosauria/cmu-mocap (22_18, 40_10, 62_03, 62_05, 62_07, 62_11). Umrechnung mit `tools/lebendig.mjs` und `tools/aufnahmeclips.mjs` |
| `held/held-clips-aufnahmen.glb` (D1331, Vorgabe, `?aufnahmen=0` schaltet ab) | Stand, Gang und Lauf der Spielfigur nach echten Aufnahmen, auf dem Skelett von `held-clips.glb` | 100STYLE: Ian Mason, Sebastian Starke, Taku Komura (Stand, Gang); Carnegie Mellon University Graphics Lab Motion Capture Database, mocap.cs.cmu.edu, BVH-Fassung von Bruce Hahne (Lauf) | CC BY 4.0 (100STYLE, bearbeitet); CMU: frei für alle Zwecke, auch in verkauften Produkten, Daten nicht einzeln weiterverkaufen | doi.org/10.1145/3522618, zenodo.org/records/8127870 (`Neutral_ID`, `Neutral_FW`); CMU `16_45`, `16_46`; umgerechnet mit `tools/aufnahmeclips.mjs` |
| `held/held-clips-antritt.glb` (D1338/1339, nur `?kimodo=1`) | Ganzkörperantritt aus CMU `143_03`, Bilder 122 bis 239 (nullbasiert), 60 Hz nativ laut Fallprobe in `.cache/referenz/cmu-lauf/QUELLEN.md` trotz 120 Hz im BVH-Kopf, alle 118 Bilder gefiltert und übertragen, gespiegelt für den anderen Startfuß, Meshopt mit Quantisierung | Carnegie Mellon University Graphics Lab Motion Capture Database, BVH-Fassung von Bruce Hahne (cgspeed). The data used in this project was obtained from mocap.cs.cmu.edu. | CMU erlaubt die Nutzung auch in verkauften Produkten. Die Daten selbst auch umgerechnet nicht weiterverkaufen. | `tools/aufnahmeclips.mjs --antritt`, Beleg `.cache/referenz/cmu-lauf/QUELLEN.md`. Die Zeitbasis beträgt 60 Hz. `104_54` bis Runde 14, `104_53` und `127_03` beim Antritt nur zum Vergleich. |
| `held/held-clips-schritt.glb` und Beckenstützen in `content/bewegung.json` (D1462, nur `?kimodo=1`) | CMU mit 120 Bildern/s, nullbasiert. Seite `102_24` Bilder 24–96 und 168–300, schräg vorwärts `102_25` 54–120 und 190–292, jeweils 20 Bilder Überlappung. Rückwärts `76_11` 42–198 durchgehend. Beinlänge 0,876 m, einfaches Tempo bei 60 Hz, teils gespiegelt. Schließen der Füße nach Ballenweg und Sohlenhub derselben Dateien (276–294, 216–234 bzw. 48–114) in `content/figurlaufzeit.json`, angepasst an den verbleibenden Weg und die Rückkehr in Stand oder Hut. Flughöhe der Sohlen aus dem jeweiligen Schnitt. Zusätzliche Bindungen derselben drei Aufnahmen für sieben Richtungen und vier Ausgangsstellungen am Maß der Waldläuferin. Anschlussmaße aus Auf_Stand (100STYLE, Neutral_ID, Urheber und CC BY 4.0 siehe held-clips-aufnahmen) und den drei Waffenhaltungen aus held-clips. Waffenarme aus der jeweiligen Hut, Finger aus Idle (Quaternius, CC0). Vergleichspunkte relativ zur Hüftmitte in mm und Winkelgrenzen der ungeschnittenen Teilstücke in Grad. | Carnegie Mellon University Graphics Lab Motion Capture Database, BVH von Bruce Hahne (cgspeed), [Kopie](https://github.com/una-dinosauria/cmu-mocap) unter data/076 und data/102. The data used in this project was obtained from mocap.cs.cmu.edu. | Nutzung im Spiel auch in verkauften Produkten erlaubt. Die Daten selbst auch umgerechnet nicht weiterverkaufen. | Lokal mit Flos Ja vom 28.12.2026, `.cache/referenz/cmu-ausweichen/QUELLEN.md`, `.cache/referenz/cmu-lauf/QUELLEN.md`. Nur umgerechnete, quantisierte Meshopt-Fassung im Spiel. `node tools/aufnahmeclips.mjs --ausweichen`. |
| `../content/anatomie.json` (D1463, nur `?kimodo=1`) | Kinnbewegung in der Rolle. Grad zwischen Spine1 und Head aus 127_24, Bild 57 bis 169 in Viererschritten. Neutralstellungen aus eigener Spielaufzeichnung der Leitung. | Carnegie Mellon University Graphics Lab Motion Capture Database, BVH von Bruce Hahne. The data used in this project was obtained from mocap.cs.cmu.edu. | CMU erlaubt die Nutzung im Spiel auch kommerziell. Daten selbst auch umgerechnet nicht weiterverkaufen. | `.cache/referenz/cmu-sprung/QUELLEN.md`, `../docs/KIMODO_GELENKE.md`. |
| `held/held-clips-sprung.glb` (D1338/1339, nur `?kimodo=1`) | Standsprung `16_02`, langsamer Vorwärtssprung `16_07`, Laufsprung `49_05` und Rolle `127_24`, je eine CMU-Aufnahme vom 120-Hz-Raster ab Bild 5 auf das Spielrig bei 60 Hz übertragen. Finger in Ruhe wie bei `Auf_Lauf` aus `Idle` (Quaternius, CC0). | Carnegie Mellon University Graphics Lab Motion Capture Database, BVH-Fassung von Bruce Hahne (cgspeed). The data used in this project was obtained from mocap.cs.cmu.edu. | CMU erlaubt die Nutzung auch in verkauften Produkten. Die Daten selbst auch umgerechnet nicht weiterverkaufen. | `node tools/aufnahmeclips.mjs --sprung`, Beleg `.cache/referenz/cmu-sprung/QUELLEN.md`. Geladen mit Flos Ja am 27.12.2026. |
| `held/held-clips-sprung.glb` → `Auf_Axt_Hieb`, `Auf_Axt_Rueck` (D1463, nur `?kimodo=1`) | Eigene generierte Bewegung vom 31.12.2026, 6 s bei 30 Bildern/s, Bilder 40–85 (Beine ab 41), für `Auf_Axt_Rueck` nur Beine und Beckenhöhe 81–126. Zeitkurve, Segmentrichtungen, Becken und Hände auf das Spielmaß übertragen, Vergleichsvektoren vor der Griffkorrektur, Fingergrundlage Idle (Quaternius, CC0). Meshopt, Rotationen 16 Bit. | [NVIDIA Kimodo](https://huggingface.co/spaces/nvidia/Kimodo), Kimodo-SOMA-RP-v1 | Modell unter [NVIDIA Open Model License](https://www.nvidia.com/en-us/agreements/enterprise-software/nvidia-open-model-license/). Gewerblich nutzbar, NVIDIA beansprucht kein Eigentum an Ausgaben. Nur Ausgaben verarbeitet. | Kostenlos erzeugt mit Flos Ja vom 31.12.2026, Beleg `.cache/referenz/kimodo/QUELLEN.md`. Eingabe „A person takes a big step forward into a deep lunge while swinging a sledgehammer with both hands from the right shoulder diagonally down to the left.“ Bau mit `node tools/aufnahmeclips.mjs --axt`. |
| `held/held-clips-sprung.glb` → `Auf_Axt_Rueck`, Rumpf, Kopf und Arme (D1463, nur `?kimodo=1`) | CMU `02_07` Bilder 1684–1800, 120 Hz, gespiegelt. Übertragung wie die leichten Hiebe. | Carnegie Mellon University Graphics Lab Motion Capture Database, BVH von Bruce Hahne (cgspeed), [Kopie](https://github.com/una-dinosauria/cmu-mocap) unter data/002. The data used in this project was obtained from mocap.cs.cmu.edu. | Nutzung auch in verkauften Spielen erlaubt. Daten auch umgerechnet nicht als solche weiterverkaufen. | Lokal unter `.cache/referenz/cmu-klinge-alltag/`. Nur im Spielclip ausliefern. Bau mit `node tools/aufnahmeclips.mjs --axt`. |
| `held/held-clips-sprung.glb` → `Auf_Axt_Schwer` (D1463, nur `?kimodo=1`) | CMU `124_07` Bilder 237–417, Bild 0 nach der T-Pose, 120 Hz. Übertragung wie die leichten Hiebe. | Carnegie Mellon University Graphics Lab Motion Capture Database, BVH von Bruce Hahne (cgspeed), [Kopie](https://github.com/una-dinosauria/cmu-mocap) unter data/124. The data used in this project was obtained from mocap.cs.cmu.edu. | Nutzung auch in verkauften Spielen erlaubt. Daten auch umgerechnet nicht als solche weiterverkaufen. | Lokal mit Flos Ja vom 31.12.2026, `.cache/referenz/cmu-schwung/`. Nur im Spielclip ausliefern. Bau mit `node tools/aufnahmeclips.mjs --axt`. |
| `held/held-clips-sprung.glb` → `Auf_Lauf09` (D1463, nur `?kimodo=1`) | CMU `09_04` [30,118) und `09_06` [16,104), nullbasiert bei 120 Hz. Zwei Doppelschritte, Beinlänge 0,876 m, T-Kalibrierung, 88 Schlüssel und Naht auf 1,40 s. Meshopt, Rotationen 16 Bit. Fingergrundlage `Idle` (Quaternius, CC0). Im Sprint kommen die Arme aus `104_53`. | Carnegie Mellon University Graphics Lab Motion Capture Database, BVH von Bruce Hahne (cgspeed), [Kopie](https://github.com/una-dinosauria/cmu-mocap) unter data/009. The data used in this project was obtained from mocap.cs.cmu.edu. | Frei nutzbar, auch im verkauften Spiel. Die Daten selbst auch umgerechnet nicht weiterverkaufen. | Lokal mit Flos Ja vom 26.12.2026, `.cache/referenz/cmu-lauf/QUELLEN.md`. Einzelbau mit `node tools/aufnahmeclips.mjs --lauf09`, Gesamtbau mit `--sprung`. |
| `held/held-clips-sprung.glb` → `Auf_Sprint` (D1463, nur `?kimodo=1`) | CMU `104_53`, Doppelschritt [209,286) nullbasiert bei 120 Hz, Beinlänge 0,876 m, T-Kalibrierung, Übertragung aller Körpersegmente, Finger in Ruhe aus `Idle` (Quaternius, CC0). Schnitt mit zwölf überblendeten Bildern, Meshopt, Rotationen auf 16 Bit quantisiert. | Carnegie Mellon University Graphics Lab Motion Capture Database, BVH von Bruce Hahne (cgspeed), [Kopie](https://github.com/una-dinosauria/cmu-mocap) unter data/104. The data used in this project was obtained from mocap.cs.cmu.edu. | Nutzung im Spiel auch in verkauften Produkten erlaubt. Die Daten selbst auch umgerechnet nicht weiterverkaufen. | Lokal mit Flos Ja vom 26.12.2026, `.cache/referenz/cmu-lauf/QUELLEN.md`. `node tools/aufnahmeclips.mjs --sprint`. Die Fallprobe ergibt bei `143_01`, `143_02`, `141_01`, `141_02` 60 statt deklarierter 120 Hz. Alle vier zeigen Trab. Die alte Werkzeugauswahl `143_01` ist in der ausgelieferten Laufbank nicht enthalten. |
| `held/held-clips-kimodo.glb` (D1338, nur `?kimodo=1`) | Eigene generierte Bewegungen vom 26.12.2026 auf dem vorhandenen Skelett von `held-clips.glb`. Anlauf, Schleife und Auslauf aus `loslaufen_anhalten`, Wenden aus `wende`. | [NVIDIA Kimodo](https://huggingface.co/spaces/nvidia/Kimodo), Kimodo-SOMA-RP-v1, 30 Bilder/s, je 6 s | Modell unter [NVIDIA Open Model License](https://www.nvidia.com/en-us/agreements/enterprise-software/nvidia-open-model-license/). Laut mitgelieferter Quellenangabe gewerblich nutzbar, NVIDIA beansprucht kein Eigentum an Ausgaben. Nur Ausgaben verarbeitet. | `tools/kimodoclips.mjs` und `tools/kimododaten.mjs`, lokale Eingaben unter `.cache/referenz/kimodo/daten/`, Beleg `.cache/referenz/kimodo/QUELLEN.md`. Eingaben „A person stands still, starts jogging forward at a relaxed pace, then slows down and stops.“ und „A person jogs forward, then makes a sharp turn around to the left and jogs back.“ |
| `held/m-waldlaeufer-leicht.glb`, `held/m-bauer-leicht.glb`, `held/w-waldlaeufer-leicht.glb`, `held/w-bauer-leicht.glb` | Leichte Gestalten für Bewohner (D176) | Quaternius | CC0 | wie die Hauptfigur-Gestalten, Kleidung 3 500 / Kopf 1 800 Dreiecke, Haare halbiert, Texturen 512 |
| `grathorn.glb` | Grathorn | Quaternius | CC0 | poly.pizza, Animated Animal Pack (Stag) |
| `nebelgams.glb` | Nebelgams | Quaternius | CC0 | poly.pizza, Animated Animal Pack (Deer) |
| `wurzelkeiler.glb` | Wurzelkeiler | Poly by Google | **CC BY 3.0** | poly.pizza, „Boar" |
| `alpenmurmel.glb` | Alpenmurmel | Poly by Google | **CC BY 3.0** | poly.pizza `2IatILCJa3X`, „Gopher" (aufrecht, Wachposten-Haltung) |
| `firnhase.glb` | Firnhase | Poly by Google | **CC BY 3.0** | poly.pizza `biNOm96olTH`, „Jackrabbit" |
| `kiemenbiber.glb` | Kiemenbiber | Poly by Google | **CC BY 3.0** | poly.pizza `fwtA7VLrXPr`, „Beaver" |
| `linsenuhu.glb` | Linsenuhu | Poly by Google | **CC BY 3.0** | poly.pizza `fNkq9CwSG6d`, „Great horned owl" — der Ast unter dem Vogel ist bis auf ein Stück unter den Krallen abgeschnitten |
| `moderotter.glb` | Moderotter | Poly by Google | **CC BY 3.0** | poly.pizza `dJW3JeUWXQ-`, „River otter" |
| `myzelmolch.glb` | Myzelmolch | Poly by Google | **CC BY 3.0** | poly.pizza `eqjMAgmr-pM`, „Salamander" |
| `schneehuhn.glb` | Schneehuhn | Poly by Google | **CC BY 3.0** | poly.pizza `4A0kLzM65Mg`, „Quail" |
| `sporenhahn.glb` | Sporenhahn | Poly by Google | **CC BY 3.0** | poly.pizza `6NTegstc5Jy`, „Rooster" |
| `trafomarder.glb` | Trafomarder | Poly by Google | **CC BY 3.0** | poly.pizza `4I1SBFHWuSo`, „Ferret" |
| `flussvater.glb` | Flussvater, Regent (D241) | eigene Arbeit | CC0 | prozedural mit `tools/welsbau.ts` (Riesenwels × Kläranlagen-Organik, Story-Bibel §5); kein Fremdmodell |

## Menschen (`public/figuren`, D143)

Spielerfigur und Bewohner kommen aus den Quaternius-Paketen **Ultimate Modular
Women** und **Ultimate Modular Men** — CC0 auf quaternius.com wie auf poly.pizza
(fünf Figuren des Women-Packs führt poly.pizza als CC BY 3.0, die bleiben draussen).
Seit D145 auch **Varianten aus Teilen**: Kopf, Rumpf, Beine, Füße verschiedener
Figuren an einer Armature — alle Figuren teilen die Knochen, aber nur innerhalb
derselben Ruhepose (Männer ohne „Adventurer“, Frauen) lassen sie sich mischen. Verarbeitet mit `tools/menschbau.py`: Schwert und
Icosphere weg, Finger-Knochen ans Handgelenk, vier Teile zu einem Netz, Farbe je
Materialrolle aus `PALETTE.figur` an den Vertex, planar dezimiert, Rig und drei
bis vier Animationen des Pakets behalten, `tools/menschpack.ts` packt Farbe und
Gewichte auf 8 Bit.

| Datei | Rolle | Autor | Lizenz | Quelle |
|---|---|---|---|---|
| `wanderin.glb` | Spielerfigur | Quaternius | CC0 | poly.pizza `y9KWOVG21R`, Ultimate Modular Women, „Hooded Adventurer" |
| `wanderin-waffen.glb` | Kampfclips der Spielerin (nur Knochen und Animation, `figuren/kampf/`) | Quaternius (Rig), Clips selbst gebaut | CC0 | Rig aus poly.pizza `y9KWOVG21R`; die neun Clips (Klinge/Axt: Haltung, Kette, schwer, Lauf) aus `tools/waffenclips.py`, abgetrennt mit `tools/waffenteilen.ts` (D171); seit D173 dazu sieben Clips aus der Universal Animation Library 2 (Quaternius, CC0: Sword_Regular_A/B/C, Sword_Dash, Sword_Block, Hit_Knockback, Idle_Shield_Break), übertragen mit `tools/ual2uebertrag.py` |
| `bauer.glb` | Bewohner (frei) | Quaternius | CC0 | poly.pizza `7pn3R6hPvE`, Ultimate Modular Men, „Farmer" |
| `arbeiter.glb` | Der Wart vom Bruch | Quaternius | CC0 | poly.pizza `Yg2bQZO6Hj`, Ultimate Modular Men, „Worker" |
| `wanderer.glb` | Bewohner (frei) | Quaternius | CC0 | poly.pizza `kZ3DmIoGip`, Ultimate Modular Men, „Casual Character" |
| `baeuerin.glb` | Tremmel, Hofbesitzerin | Quaternius | CC0 | poly.pizza `nIItLV9nxS`, Ultimate Modular Women, „Animated Woman" |
| `werkfrau.glb` | Die Frau am Werkstor | Quaternius | CC0 | poly.pizza `qJ2gsTUBHL`, Ultimate Modular Women, „Animated Woman" (zweite) |
| `foerster.glb` | Der Förster | Quaternius | CC0 | Teile aus poly.pizza `kZ3DmIoGip` (Rumpf, „Casual Character“), `7pn3R6hPvE` (Kopf, „Farmer“), `Yg2bQZO6Hj` (Beine, Füße, „Worker“), Ultimate Modular Men |
| `wirt.glb` | Der Wirt | Quaternius | CC0 | poly.pizza `JFrLIKqvCH`, Ultimate Modular Men, „Business Man“ |
| `bursche.glb` | Der Bursche | Quaternius | CC0 | Teile aus poly.pizza `gKLBoRsyKe` (Rumpf, Kopf, Füße, „Hoodie Character“) und `kZ3DmIoGip` (Beine, „Casual Character“), Ultimate Modular Men |
| `alte.glb` | Die Alte am Zaun | Quaternius | CC0 | Teile aus poly.pizza `nIItLV9nxS` (Rumpf, Beine, Füße, „Animated Woman“) und `qJ2gsTUBHL` (Kopf, zweite „Animated Woman“), Ultimate Modular Women |
| `magd.glb` | Die Magd vom Unterhof | Quaternius | CC0 | Teile aus poly.pizza `qJ2gsTUBHL` (Rumpf, Beine, Füße) und `ZwF0K7WBmu` (Kopf, „Adventurer“), Ultimate Modular Women |

Alle Dateien sind gegenüber dem Original verändert: Materialfarbe an den Vertex
gebacken (bei den Poly-by-Google-Modellen aus der Base-Color-Textur je Fläche
abgetastet, D124), Leuchtdichte in die Palette der Welt gezogen, Dreiecke auf `zielTris`
reduziert, auf Widerristhöhe genormt und um 180° gedreht (`tools/kreaturbau.py`).
Bei CC BY ist das ausdrücklich erlaubt und muss als Bearbeitung kenntlich sein —
diese Zeile ist die Kenntlichmachung.

Zwei Eingriffe gehen darüber hinaus und stehen deshalb einzeln hier. Aus allen
vier Quaternius-Dateien fällt eine mitgelieferte `Icosphere` heraus, die zu
nichts gehört. Und beim **Grathorn** fällt das Hirschgeweih weg — es ist im
Original ein eigenes Netz (`Stag_Horns`, 1.616 Flächen), und die Linie trägt laut
`content/creatures/grathorn.json` ein Chitinplatten-Gehörn. Das kommt als Anbau
aus `src/world/kreaturgestalt.ts` und ist BRACHLAND-eigen.

## Materialien (`public/material`, D206, seit D223 Scans)

Gescannte Bodenschichten von Poly Haven. CC0, also ohne Pflicht zur Nennung; hier steht die
Herkunft trotzdem, damit niemand rätseln muss. Lizenz geprüft am 15.10.2026 auf
<https://polyhaven.com/license> („Our assets are all licensed as CC0“). Geladen in 2K (Diffuse,
`nor_gl`, Displacement, JPG) über `api.polyhaven.com/files/<id>`, gepackt auf 1024² WebP:
`*-farbe` = Diffuse linear durch den Scan-Mittelwert geteilt (Mittel 0,5, linear gespeichert)
+ Displacement im Alphakanal; `*-normal` = `nor_gl` verkleinert. Rohdaten liegen nicht im Repo
(`.cache/scans/`, gitignored).

| Datei | Rolle | Autor | Lizenz | Quelle |
|---|---|---|---|---|
| wiese-farbe.webp, wiese-normal.webp | Offener Boden, planar | Rob Tuytel | CC0-1.0 | Poly Haven `forrest_ground_01` (2 × 2 m) |
| grasnarbe-farbe.webp, grasnarbe-normal.webp | Unterwuchs der lückigen Wiese, 2 × 2 m. Echte sRGB-Albedo mit linearer Höhe im Alphakanal und OpenGL-Normale. | Amal Kumar | CC0-1.0 | [Poly Haven, Sparse Grass](https://polyhaven.com/a/sparse_grass) |
| waldboden-farbe.webp, waldboden-normal.webp | Waldboden (Laub, Moos), planar | Rob Tuytel | CC0-1.0 | Poly Haven `forest_leaves_02` (3 × 3 m) |
| schutt-farbe.webp, schutt-normal.webp | Schutt am Hangfuss, planar | Rob Tuytel | CC0-1.0 | Poly Haven `rocks_ground_01` (2 × 2 m) |
| fels-farbe.webp, fels-normal.webp | Fels an steilen Hängen, triplanar. | Rob Tuytel | CC0-1.0 | Poly Haven `mossy_rock` (3 × 3 m) |
| rinde-farbe.webp | Rinde der Blender-Bäume (D224), nur Farbe + Höhe, Relief im Shader | Dimitrios Savva | CC0-1.0 | Poly Haven `knotted_pine_bark` (1,7 × 1,7 m), Lizenz geprüft 15.10.2026 |
| rinde-buche-farbe.webp, rinde-buche-normal.webp | Buchenrinde (D364): Albedo + Höhe (A), Normale OpenGL + Rauheit (A), 1024 × 2048; Farbe um 45 % entsättigt und leicht kühler (Rotbuche silbergrau), `tools/baumkarten_pack.py` | Charlotte Baglioni | CC0-1.0 | Poly Haven [`chinese_hackberry_bark`](https://polyhaven.com/a/chinese_hackberry_bark) (1,8 × 3,6 m), 2K-JPG, Lizenz geprüft 21.11.2026 |
| rinde-fichte-farbe.webp, rinde-fichte-normal.webp | Fichtenrinde (D364): Albedo + Höhe (A), Normale OpenGL + Rauheit (A), 1024²; unverändert, `tools/baumkarten_pack.py` | Dimitrios Savva | CC0-1.0 | Poly Haven [`pine_bark`](https://polyhaven.com/a/pine_bark) (2 × 2 m), 2K-JPG, Lizenz geprüft 21.11.2026 |
| baum-buche-0-fern-farbe.webp, baum-buche-0-fern-normal.webp, baum-buche-1-fern-farbe.webp, baum-buche-1-fern-normal.webp, baum-buche-2-fern-farbe.webp, baum-buche-2-fern-normal.webp, baum-buche-3-fern-farbe.webp, baum-buche-3-fern-normal.webp, baum-fichte-0-fern-farbe.webp, baum-fichte-0-fern-normal.webp, baum-fichte-1-fern-farbe.webp, baum-fichte-1-fern-normal.webp, baum-fichte-2-fern-farbe.webp, baum-fichte-2-fern-normal.webp, baum-fichte-3-fern-farbe.webp, baum-fichte-3-fern-normal.webp | Baum-Impostoren (D367): je Baum acht orthografische Ansichten 256 × 512 als Atlas 2048 × 512, Farbe + Deckung bzw. Objektnormale; gerendert aus den eigenen Blender-Bäumen (`tools/baumbau.py`), Holz mit den beiden Rinden-Scans oben | eigene Arbeit (Rinde: Charlotte Baglioni, Dimitrios Savva) | CC0-1.0 | `tools/baumbau.py` + `tools/baumkarten_pack.py`, 21.11.2026 |
| latschenzweige.webp | 16 eigene Bergkieferntriebe mit Nadelpaaren für den Moorwald, visuelle Referenz [Naturhistorisches Museum Wien](https://flora.nhm-wien.ac.at/Seiten-Arten/Pinus-mugo.htm). | BRACHLAND | CC0-1.0 | `tools/latschenzweige.py` |
| wald-fichtentrieb.webp | 16 prozedural gezeichnete Fichten-Endtriebe mit verzweigten Kurztrieben und einzelnen Nadeln. | BRACHLAND | CC0-1.0 | `tools/fichtentriebe.py` |
| baum-jungfichte-0-fern-farbe.webp, baum-jungfichte-0-fern-normal.webp, baum-jungbuche-0-fern-farbe.webp, baum-jungbuche-0-fern-normal.webp, baum-moorbirke-0-fern-farbe.webp, baum-moorbirke-0-fern-normal.webp, baum-jungmoorbirke-0-fern-farbe.webp, baum-jungmoorbirke-0-fern-normal.webp, baum-weisstanne-0-fern-farbe.webp, baum-weisstanne-0-fern-normal.webp, baum-jungweisstanne-0-fern-farbe.webp, baum-jungweisstanne-0-fern-normal.webp | Durchbrochene Kronen der separat gebauten Alters- und Standortformen, acht Ansichten. | BRACHLAND, Rinde und Laub aus den hier einzeln aufgeführten CC0-Quellen | CC0-1.0 | `tools/baumbau.py`, `tools/baumkarten_pack.py` |
| ez-nadel-cc0-v5.webp | EZ-Tree-Nadelkarte: Ausschnitt aus Farb- und Alphakarte, 512², mit eigener Randmaske | Rob Tuytel, Rico Cilliers | CC0-1.0 | Poly Haven [`pine_tree_01`](https://polyhaven.com/a/pine_tree_01), offizielle `twig_diff`/`twig_alpha` 1K-Modelltexturen; erzeugt mit `tools/eztexturen.mjs`, geprüft 08.11.2026 |
| ez-laub-cc0-v5.webp | EZ-Tree-Laubkarte: Ausschnitt aus Farb- und Alphakarte, 512², mit eigener Randmaske | Rico Cilliers | CC0-1.0 | Poly Haven [`tree_small_02`](https://polyhaven.com/a/tree_small_02), offizielle `leaves_diff`/`leaves_alpha` 1K-Modelltexturen; erzeugt mit `tools/eztexturen.mjs`, geprüft 08.11.2026 |
| ../props/kraut_scan_hof.glb | D1847 nutzt kraut_a_fern und nessel_a_fern als aufgerichtete Horste auf beiden Kiesufern mit den eigenen Blattkarten in Grün. Brennnessel-Horste und Blattkraut für verlassene Höfe (D747): Lage und Farbe aus den Scans der Felsmulde, jedes Blatt als gewölbte Fläche neu aufgebaut, Umriss als Alphakanal (`tools/krautpack.ts`) | Poly Haven (`nettle_plant`, `weed_plant_02`), Aufbereitung BRACHLAND | CC0 1.0 | polyhaven.com |
| farn-farbe.webp, farn-normal.webp, ../props/farn_scan_a–d.glb | D1847 verwendet Farn A an beiden Ufern. Scan-Farne (D229): vier Varianten, Modulation + Alpha, Normale; ×1,6 skaliert, Windgewicht ergänzt (`tools/farnscan.ts`) | Rob Tuytel (Scan), Rico Cilliers (Modell) | CC0-1.0 | Poly Haven Modell `fern_02`, 1K-glTF, Lizenz geprüft 17.10.2026 |
| fels-moos-1-farbe.webp, fels-moos-1-normal.webp, ../props/findling_scan_d–f.glb | Bemooste Findlinge (D230), reduziert auf 2.200–2.400 Dreiecke. | Kless Gyzen | CC0-1.0 | Poly Haven Modell `rock_moss_set_01`, 1K-glTF, Lizenz geprüft 17.10.2026 |
| fels-moos-2-farbe.webp, fels-moos-2-normal.webp, ../props/findling_scan_a–c.glb | Bemooste Findlinge (D230), reduziert auf 1.500–1.800 Dreiecke. | Kless Gyzen | CC0-1.0 | Poly Haven Modell `rock_moss_set_02`, 1K-glTF, Lizenz geprüft 17.10.2026 |
| stumpf-1-farbe.webp, stumpf-1-normal.webp, ../props/totholz_scan_stumpf.glb | Baumstumpf (D230), 41.046 → 2.400 Dreiecke | Rob Tuytel | CC0-1.0 | Poly Haven Modell `tree_stump_01`, Lizenz geprüft 17.10.2026 |
| stumpf-2-farbe.webp, stumpf-2-normal.webp, ../props/totholz_scan_dick.glb | Baumstumpf (D230), 62.345 → 2.399 Dreiecke | Rob Tuytel | CC0-1.0 | Poly Haven Modell `tree_stump_02`, Lizenz geprüft 17.10.2026 |
| ast-farbe.webp, ast-normal.webp, ../props/totholz_scan_ast.glb, ../props/totholz_scan_zweig.glb | Liegende Äste (D230) | Rico Cilliers | CC0-1.0 | Poly Haven Modell `dry_branches_medium_01`, Lizenz geprüft 17.10.2026 |
| wurzelstock-farbe.webp, wurzelstock-normal.webp, ../props/totholz_scan_wurzelstock.glb | D1847 am Bruchstamm links vor dem Wehr. Wurzelstock (D233), 225.261 → 2.389 Dreiecke | Jenelle van Heerden, Rico Cilliers | CC0-1.0 | Poly Haven Modell `root_cluster_01`, Lizenz geprüft 17.10.2026 |
| wurzelstrang-farbe.webp, wurzelstrang-normal.webp, ../props/totholz_scan_wurzelstrang.glb | Wurzelstrang (D233), 213.939 → 2.400 Dreiecke | Jenelle van Heerden | CC0-1.0 | Poly Haven Modell `root_cluster_02` (Teil `_a`), Lizenz geprüft 17.10.2026 |
| `src/world/stammfuss.ts` · D1826 | Zehn Höhen und asymmetrischer Querschnitt in den schon vorhandenen Wurzelringen. Lokale `single_root.bin` aus D233, 32.202 Punkte, Z 0,253–2,089 m, Y −0,081–0,097 m. Rücken aus Schnitten quer zu Z (±3 cm), Schulter und Steilkante bei Z 1,08 m. Einbettung der verdeckten Unterseite und Anpassung an den D364-Anlauf im Spiel. | Jenelle van Heerden | CC0-1.0 | Poly Haven [single_root](https://polyhaven.com/a/single_root), Bearbeitung und Verwendung im Spiel erlaubt. Fotobefunde aus `docs/referenz/REFERENZ_FOTOS.md` §4 nur zur Anschauung. |
| `src/world/dorfdeckung.ts` · D1828 | Deckmaß aus 16 × 10 Pfannen auf der 3-m-Kachel des Hausatlas, Umriss einer Bruchkante nach dem Ausschnitt in `tools/hausbau/siedlung.py`. | Rob Tuytel | CC0-1.0 | Poly Haven [grey_roof_tiles](https://polyhaven.com/a/grey_roof_tiles) und [roof_tiles_14](https://polyhaven.com/a/roof_tiles_14), Bearbeitung und Verwendung im Spiel erlaubt. `d1410-wirtshaus.jpg` nur als Farb- und Formreferenz, keine Bilddaten im Spiel. Hohlpfanne und Moospolster nach `tools/hausbau/reihendach.py`, Rand der Öffnung nach dem bestehenden Zuschnitt `siedlung-1018.json` (Steildach). |
| wurzel-einzel-farbe.webp, wurzel-einzel-normal.webp, ../props/totholz_scan_wurzel_einzel.glb | Einzelwurzel (D233), 61.027 → 1.799 Dreiecke | Jenelle van Heerden | CC0-1.0 | Poly Haven Modell `single_root`, Lizenz geprüft 17.10.2026 |
| gras-horste.webp, gras-horste.json | Foto-Büschel und -Kräuter für den Grasteppich (D272, `?gras=3`): 22 Kacheln à 384² (7 grün, 5 trocken, 4 Kraut, 3 Blüten, 3 Halme mit Samenständen), Alpha aus der Silhouette, Farbe unter dem Rand nach aussen gefüllt; je Kachel Rechteck und Kantenlänge in Metern in der JSON. Gerendert, nicht fotografiert: jedes Scan-Netz seitlich orthografisch (`tools/grashorste/bake.mjs`, `pack.py`) | Rob Tuytel (Foto), Rico Cilliers (Modell), Jenelle van Heerden und weitere laut Poly-Haven-Seite des jeweiligen Assets | CC0-1.0 | Poly Haven [`grass_medium_01`](https://polyhaven.com/a/grass_medium_01) (Kacheln 0, 1, 2, 3, 4, 5, 6, 7, 9, 10), [`grass_medium_02`](https://polyhaven.com/a/grass_medium_02) (0–4), [`weed_plant_02`](https://polyhaven.com/a/weed_plant_02) (0, 1), [`nettle_plant`](https://polyhaven.com/a/nettle_plant) (4), [`shrub_sorrel_01`](https://polyhaven.com/a/shrub_sorrel_01) (4), [`dandelion_01`](https://polyhaven.com/a/dandelion_01) (0, 1), [`periwinkle_plant`](https://polyhaven.com/a/periwinkle_plant) (0); 2K-glTF, Lizenz geprüft 13.11.2026 (<https://polyhaven.com/license>, CC0). Autoren der vier neuen Assets: UNKLAR, nicht einzeln nachgesehen — CC0 verlangt keine Nennung |
| laub-bueschel.webp | Laubbüschel für die Laubkarten (D282, `?laub=2`): 16 Kacheln à 512², je ein 1-m-Ausschnitt der Aussenkrone, Alpha aus der Silhouette, Farbe unter dem Rand gefüllt und je Kanal auf das Mittel von `ez-laub-cc0-v5.webp` gebracht. Gerendert, nicht fotografiert: echte Blattgeometrie der Modelle orthografisch mit Tiefenabdunklung (`tools/laubbueschel/bake.mjs`, `pack.py`) | Rico Cilliers (`tree_small_02`), Rob Tuytel + Rico Cilliers (`island_tree_02`) | CC0-1.0 | Poly Haven [`tree_small_02`](https://polyhaven.com/a/tree_small_02) (12 Kacheln), [`island_tree_02`](https://polyhaven.com/a/island_tree_02) (4 Kacheln), glTF 1K, geprüft 14.11.2026 |
| nadel-bueschel.webp | Nadelbüschel für die Nadelkarten (D282, `?laub=2`): 16 Kacheln à 512², je ein 0,8-m-Ausschnitt der Aussenkrone, Alpha aus der Silhouette, Farbe unter dem Rand gefüllt und je Kanal auf das Mittel von `ez-nadel-cc0-v5.webp` gebracht. Gerendert: echte Nadelgeometrie orthografisch mit Tiefenabdunklung (`tools/laubbueschel/bake.mjs`, `pack.py nadel`) | Rob Tuytel (Foto), Rico Cilliers (Modell) | CC0-1.0 | Poly Haven [`pine_sapling_small`](https://polyhaven.com/a/pine_sapling_small) (12 Kacheln), [`fir_sapling`](https://polyhaven.com/a/fir_sapling) (4 Kacheln), glTF 1K, geprüft 14.11.2026 |
| weide-bueschel.webp | Weidenruten für die Hängekarten der Weide (D283, `?laub=2`): 16 Kacheln à 256 × 768 (0,3 × 0,9 m), lanzettliche Blätter mit silbriger Unterseite an gebogenen Ruten, Farbe je Kanal auf das Mittel von `ez-laub-cc0-v5.webp` gebracht | eigene Arbeit | CC0 | prozedural mit `tools/laubbueschel/weide.html` gerendert (`bake.mjs weide`, `pack.py weide`); kein Fremdmodell, keine Fremdtextur |
| hof-scans.webp, hof-scans-nor.webp, hof-scans-arm.webp, hof-scans.json | D298: Original-sRGB-Albedo, OpenGL-Normalen, AO/Rauheit; 2×2-Atlas mit 1008² Innenfläche und 8px Rand je1024²-Kachel; `tools/hofscans.mjs`, Quellen/Hashes in JSON | siehe Quelle | CC0-1.0 | Poly Haven [plastered_wall_03](https://polyhaven.com/a/plastered_wall_03), [weathered_planks](https://polyhaven.com/a/weathered_planks), grey_roof_tiles und old_stone_wall. Autoren Rob Tuytel, Dario Barresi/Dimitrios Savva, Charlotte Baglioni. [Lizenz](https://polyhaven.com/license), geprüft 17.11.2026 |
| hof-kies-farbe.webp, hof-kies-normal.webp, hof-kies-arm.webp, hof-kies.json | D1847 verwendet Farbe und Normale am Pfeilerfuß sowie ein 64²-Höhenraster aus der Kartenmitte in content/staubecken.json aus den integrierten Neigungen (45 Jacobi-Schritte bei 256²) und der Verdeckung aus ARM, begrenzt auf das 2,5. bis 97,5. Perzentil. Bearbeitung und Einbau im Spiel erlaubt. D298 Endfassung: heller Kies, originaler Farbraum, 1024²; `tools/hofscans.mjs kies` | Jenelle van Heerden, Dimitrios Savva | CC0-1.0 | Poly Haven [gravel_floor_02](https://polyhaven.com/a/gravel_floor_02), 2m; [Lizenz](https://polyhaven.com/license), geprüft 17.11.2026 |
| hof-boden-farbe.webp, hof-boden-normal.webp, hof-boden-arm.webp | D298 Erstversuch roter Erdboden (Endfassung ungenutzt, kein Precache), originaler Farbraum, 1024²; `tools/hofscans.mjs` | Amal Kumar | CC0-1.0 | Poly Haven [gravel_road](https://polyhaven.com/a/gravel_road), 2m Wiederholung; [Lizenz](https://polyhaven.com/license), geprüft 17.11.2026 |
| hof-fels-moos-1-farbe.webp, hof-fels-moos-1-normal.webp, hof-fels-moos-1-arm.webp, hof-fels-moos-2-farbe.webp, hof-fels-moos-2-normal.webp, hof-fels-moos-2-arm.webp, hof-props.json | D298 Originalkarten für bestehende Scanstein-UV; neue Normalen nur Quellenbeleg, Laufzeit nutzt bestehende Normalen; 1024²; `tools/hofscans.mjs props`, Quellen/Hashes in JSON | Kless Gyzen | CC0-1.0 | Poly Haven [rock_moss_set_01](https://polyhaven.com/a/rock_moss_set_01) und [rock_moss_set_02](https://polyhaven.com/a/rock_moss_set_02); [Lizenz](https://polyhaven.com/license), geprüft 17.11.2026 |
| hof-farn-farbe.webp, hof-farn-normal.webp, hof-farn-arm.webp | D298 Originalfarben für bestehende Pflanzen-UV (die Gras-Sätze `hof-gras-*` mit den Grasbüschel-Props in D366 entfernt); neue Normalen nur Quellenbeleg, Laufzeit nutzt bestehende Normalen; Alpha pixelgenau aus Quelle erhalten, 1024²; `tools/hofscans.mjs props` | Rob Tuytel (Farnscan), Rico Cilliers (Modelle) | CC0-1.0 | Poly Haven [fern_02](https://polyhaven.com/a/fern_02); [Lizenz](https://polyhaven.com/license), geprüft 17.11.2026 |
| wehrbeton.webp | D1847. Gemeinsame 1024²-Karte für die talseitigen Pfeiler im Spiel. Schüttlagen aus diff und nor_gl von Concrete Layers. Aus Cracked Concrete Wall nur Vertiefungen und Normalen. Helligkeit linear auf 128 normiert, GB Normalen, A aus der Umgebungsverdeckung (238 bis 187). | Poly Haven, Einzelurheber im lokalen Bestand nicht angegeben | CC0-1.0 | [Concrete Layers](https://polyhaven.com/a/concrete_layers) und [Cracked Concrete Wall](https://polyhaven.com/a/cracked_concrete_wall), lokale Aufnahmen nach Freigabe der Leitung 02.01.2027, Bearbeitung und Einbau im Spiel erlaubt. |
| haus-werkstoff.webp | Helligkeit, Normalen XY, Rauheit für verwittertes Bauholz und Sichtbeton, mit `tools/holzbeton.py` aus [Rough Wood](https://polyhaven.com/a/rough_wood) und [Concrete Layers](https://polyhaven.com/a/concrete_layers) in einem linearen RGBA-Atlas verpackt. | Poly Haven | CC0-1.0 | Ränder, Balkenform und Alterung sind eigene Spielgeometrie. |
| haus-scans.webp, haus-scans-nor.webp, haus-scans.json | Hausscans (D284, `?haus=1`/`?echt=1`): 2 × 2-Atlas 512² je Kachel, Farbe als Modulation (je Kanal durch das Mittel geteilt, Mittel 0,5), Normale OpenGL; erzeugt mit `tools/hausscans.py` | siehe Quelle | CC0-1.0 | Poly Haven [`grey_plaster_02`](https://polyhaven.com/a/grey_plaster_02) (putz, 1.0 m, Rob Tuytel), [`old_planks_02`](https://polyhaven.com/a/old_planks_02) (schalung, 2.0 m, Rob Tuytel), [`grey_roof_tiles`](https://polyhaven.com/a/grey_roof_tiles) (dach, 3.0 m, Rob Tuytel), [`old_stone_wall`](https://polyhaven.com/a/old_stone_wall) (sockel, 2.0 m, Charlotte Baglioni), Texturen 1K, geprüft 14.11.2026 |
| haus-scans-hoehe.webp, hof-scans-hoehe.webp, hof-ziel-hoehe.webp, hoehe.json | D365: Höhenkarten für Parallax Occlusion Mapping an den Hauswänden (`src/world/hauspom.ts`), Graustufen, Weiß = oben, je Kachel auf 1.–99. Perzentil gestreckt, Layout wie die zugehörigen Farb-/Normalatlanten in halber Auflösung (512², 1024², 640²); erzeugt mit `tools/hoehenkarten.py`, Belege (URL, Bytes, SHA-256) in `hoehe.json` | siehe Quelle | CC0-1.0 | Poly-Haven-Displacement (1k PNG) derselben Scans wie `haus-scans` ([`grey_plaster_02`](https://polyhaven.com/a/grey_plaster_02), [`old_planks_02`](https://polyhaven.com/a/old_planks_02), [`grey_roof_tiles`](https://polyhaven.com/a/grey_roof_tiles), [`old_stone_wall`](https://polyhaven.com/a/old_stone_wall)) und `hof-scans` ([`plastered_wall_03`](https://polyhaven.com/a/plastered_wall_03), [`weathered_planks`](https://polyhaven.com/a/weathered_planks), `grey_roof_tiles`, `old_stone_wall`); [Lizenz](https://polyhaven.com/license), geprüft 21.11.2026. `hof-ziel-hoehe.webp` projektintern aus der Helligkeit von `hof-ziel-farbe.webp` (Hochpass), wie `hof-ziel-normal.webp` |
| asphalt-korn.webp | Zweimeter-Scan von gebrauchtem Asphalt. Kornhelligkeit, Porenschatten, Rauheit und Höhe in einer kachelbaren 1K-Datenkarte. Gepackt mit `tools/asphaltkorn.py`. | Amal Kumar | CC0-1.0 | Poly Haven [Worn Asphalt](https://polyhaven.com/a/worn_asphalt) aus demselben Scan wie die vorhandene Wegenormalenkarte. |
| ../../content/strassenrisse.json | Verlauf und Breite gerissenen Asphalts in Metern, kein Bildinhalt (D1852, `?strassenrisse=1`): `lang` aus einer 3 × 3 m großen Aufnahme, `netz` aus dem Foto; erzeugt mit `tools/strassenrisse.py`, Rohbilder nicht im Repo | Rob Tuytel (lang), John Harvey (netz) | CC0-1.0, gemeinfrei | Poly Haven [asphalt_02](https://polyhaven.com/a/asphalt_02); Wikimedia Commons [Worn_cracked_asphalt_pavement.jpg](https://commons.wikimedia.org/wiki/File:Worn_cracked_asphalt_pavement.jpg), geprüft 02.01.2027 |
| weg-scans.webp, weg-scans-nor.webp, weg-scans.json | Wegscans (D285, `?belag=1`/`?echt=1`): 2 × 2-Atlas 512² je Kachel, Farbe als Modulation; erzeugt mit `tools/hausscans.py weg` | siehe Quelle | CC0-1.0 | Poly Haven [`worn_asphalt`](https://polyhaven.com/a/worn_asphalt) (asphalt, 2.0 m, Amal Kumar), [`gravel_road`](https://polyhaven.com/a/gravel_road) (schotter, 2.0 m, Amal Kumar), [`stony_dirt_path`](https://polyhaven.com/a/stony_dirt_path) (erdpfad, 2.17 m, eye-candy.xyz), [`grass_path_2`](https://polyhaven.com/a/grass_path_2) (graspfad, 1.0 m, Rob Tuytel), Texturen 1K, geprüft 15.11.2026 |
| wurzel-a-farbe.webp, wurzel-a-normal.webp, wurzel-b-farbe.webp, wurzel-b-normal.webp, ../props/totholz_scan_wurzel.glb, ../props/totholz_scan_wurzel2.glb | Wurzelteller (D230), je ~81k → 2.400 Dreiecke | Rob Tuytel | CC0-1.0 | Poly Haven Modell `pine_roots`, Lizenz geprüft 17.10.2026 |

Für die Form der behauenen Balken, die Stirnrisse und die unterschiedlich bewitterten Brettflächen dienten zwei Glentleitner Häuser als Sichtvorlagen. [Hanndlkaser von der Duslaualm](https://www.glentleiten.de/sammlung-haeuser/hanndlkaser-von-der-duslaualm/) · [Schiebl-Hof aus Tyrlbrunn](https://www.glentleiten.de/sammlung-haeuser/wohnhaus-eines-vierseithofs-aus-tyrlbrunn-schiebl-hof/). Bei den Betonflächen orientieren sich Ausblühung, Wasserläufer und Kantenabbruch an den Fotos einer Wehrprüfung am unteren Inn. [Bauwerksprüfung am Wehr Egglfing-Obernberg, S. 55](https://www.landkreis-passau.de/media/12802/11_geo_5_3_2__41_wehr-bauwerkspruefung_2017.pdf#page=55)

Bis D222 lagen hier zwei Detailnormalen aus npm `@pmndrs/assets` 1.7.0 (`normals/0005`, `0015`,
Poimandres, CC0-1.0); D223 hat sie ersetzt.

## Himmel (`public/himmel`, D265)

| Datei | Was | Urheber | Lizenz | Quelle |
|---|---|---|---|---|
| alps_field_1k.hdr | Himmelsfoto (HDRI, 1k, Radiance) als Umgebungslicht der Probe `?hdri=1` und der WebGPU-Probe | Andreas Mischok | CC0-1.0 | Poly Haven [`alps_field`](https://polyhaven.com/a/alps_field) |

## Weltdaten (`public/world`, D290)

| Datei | Rolle | Urheber | Lizenz | Quelle |
|---|---|---|---|---|
| `oental-lod2.json` | Gebäudedachmaße aus CityGML, auf Trauf- und Firsthöhe, Dachform und Firstrichtung verdichtet und den OSM-Grundrissen zugeordnet. D331 ergänzt die aus Firstendpunkten berechnete Richtung für 508, 510 und 512 sowie die Dachkörpermaße für 512. D340 übernimmt die Dachflächen und Teilbauten für 410, 413, 444, 506, 507, 509, 511 und 513 aus Kachel 732_5290. D503 ergänzt die vier Dachpolygone, Wandabschlüsse und den Grundriss für Gebäude 70 aus derselben Kachel. Die Dachfarben stammen aus Dachpixeln der Orthophotos (D291). `tools/lod2import.py` erzeugt die Daten. | Bayerische Vermessungsverwaltung – www.geodaten.bayern.de | CC BY 4.0 | 3D-Gebäudemodelle LoD2 (OpenData), Kacheln 728–732 / 5288–5292 (UTM 32), abgerufen 15.11.2026, für D331 Kachel 732_5290 am 19.11.2026. Digitale Orthophotos DOP20 (WMS `by_dop20c`, OpenData), 121 Kacheln à 256 m, abgerufen 15.11.2026 |
| `content/regions/oental.json`, `nahhoehen` | D340. DGM1-Kachel 732_5290, ins lokale Spielraster resampelt, in Zentimetern relativ zum lokalen Datum gespeichert | Bayerische Vermessungsverwaltung – www.geodaten.bayern.de | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) · bearbeitet | [DGM1 OpenData](https://geodaten.bayern.de/opengeodata/OpenDataDetail.html?pn=dgm1) |
| `oental-fern-sued.json` | D345. 25 DGM1-Kacheln zum Fernraster des südöstlichen Hangs resampelt und auf Meter gerundet. Erzeugt mit `npm run fernland -- oental --dgm1-sued`. | Bayerische Vermessungsverwaltung – www.geodaten.bayern.de | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) · bearbeitet | [DGM1 OpenData](https://geodaten.bayern.de/opengeodata/OpenDataDetail.html?pn=dgm1) |
| `oental-fern-ring.json` | D349. 100 DGM1-Kacheln (E 726–735, N 5286–5295) auf 277² Punkte im Fernraster-Ring resampelt und auf Meter gerundet, 0 % Lücken. Erzeugt mit `npm run fernland -- oental --dgm1-ring`. | Bayerische Vermessungsverwaltung – www.geodaten.bayern.de | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) · bearbeitet | [DGM1 OpenData](https://geodaten.bayern.de/opengeodata/OpenDataDetail.html?pn=dgm1) |
| `fahlmoos-fern-ring.json` | D351. 100 DGM1-Kacheln (E 724–733, N 5292–5301) auf 277² Punkte im Fernraster-Ring resampelt und auf Meter gerundet, 0 % Lücken. Erzeugt mit `npm run fernland -- fahlmoos --dgm1-ring`. | Bayerische Vermessungsverwaltung – www.geodaten.bayern.de | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) · bearbeitet | [DGM1 OpenData](https://geodaten.bayern.de/opengeodata/OpenDataDetail.html?pn=dgm1) |
| `aschefeld.json`, `aschefeld-fern.json` | D886. OSM-Auszug und DGM1 mit `npx tsx tools/buildworld.ts aschefeld 384`, Fernland (EU-DEM) mit `npx tsx tools/fernland.ts aschefeld`, 0 Lücken. `aschefeld-fern-ring.json` aus 100 DGM1-Kacheln (E 728–737, N 5292–5301), mit `--dgm1-ring`. | OpenStreetMap-Mitwirkende (ODbL); Bayerische Vermessungsverwaltung (DGM1, CC BY 4.0, bearbeitet); EU-DEM | wie oben |
| `fahlmoos-torfhuetten-lod2.json` | D537. Zwei LoD2-Gebäude der Moorstation. Grundrisse und Dachflächen nach WGS84 umgerechnet, Höhen relativ zum jeweiligen Gebäudesockel. Zuordnung über die OSM-Hütten im Spielbestand. | Bayerische Vermessungsverwaltung – www.geodaten.bayern.de | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) · bearbeitet | [LoD2-Kachel 728_5296](https://download1.bayernwolke.de/a/lod2/citygml/728_5296.gml), abgerufen 02.12.2026 |
| `fahlmoos-lod2.json` | D538. LoD2-Dachmaße und -formen von 514 Gebäuden in Reihenfolge der OSM-Grundrisse. UTM 32 in WGS84 umgerechnet. Erzeugt mit `python3 tools/lod2import.py --region fahlmoos --ohne-dop`. | Bayerische Vermessungsverwaltung – www.geodaten.bayern.de | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) · bearbeitet | [LoD2 OpenData](https://geodaten.bayern.de/opengeodata/OpenDataDetail.html?pn=lod2), Kacheln 726/728/730 × 5294/5296/5298, abgerufen 02.12.2026 |

## Hof-Baukasten (D363)

| Datei | Was | Urheber | Lizenz | Quelle |
|---|---|---|---|---|
| `bauten/hof-708.glb` | Inntaler Einfirsthof, Verfallsstufe 1, für Gebäude 708 (Œntal) | BRACHLAND (prozedural) | eigenes Werk | `tools/hofbaukasten.py` Saat 708 Stufe 1, Masse 36 × 14,7 m aus dem OSM-Grundriss; Materialien prozedural in Blender gebacken, gepackt mit `tools/hofbau_pack.mjs`. D491 nutzt zusätzlich den Feldstein aus dem vorhandenen CC0-Atlas `public/material/hof-scans.webp` für ausgewaschenen Putz und Sockel. |
| `bauten/hof-708-vorhang.glb` | Eingerissener Leinenvorhang mit zwei Stoffposen | BRACHLAND | eigenes Werk | Vorhanggeometrie, Stofffärbung und Shape-Keys aus `tools/hofvorhang.py`. |

## Kampfton (D427)

Alle Dateien unter `public/ton/kampf/`, **CC0 1.0** (ADR-0013), geladen am 22.11.2026 (Schritte je Boden, D1831: 01.01.2027) von OpenGameArt; Lizenz je
Seite geprüft (einzige Lizenz „CC0“, bei Kenney zusätzlich `license.txt` im Paket, bei qubodup und remaxim
`*.txt` im Paket: „public domain, Gemeindegut, cc0-licensed or WTFPL“). Bearbeitung je Datei mit `tools/kampftonbau.py`: Stille vorn weg, Ende nach der Hüllkurve (höchstens 0,3–0,6 s), 25 ms Abblende, Spitze auf −1 dBFS,
mono 48 kHz, Opus 48 kbit/s in Ogg. Zusammen 107 KB. Zuordnung zu Ereignis und Oberfläche: `content/kampfton.json`.
**Ausgewählt nach Messung** (Hüllkurve, Anstieg, Klangmitte), **nicht nach Gehör** — am M1 anhören.

| Datei | Rolle | Urheber | Quelle (Seite → Datei im Paket) |
|---|---|---|---|
| `schwung-leicht-1.ogg`, `schwung-leicht-2.ogg`, `schwung-leicht-3.ogg` | Schwung leicht | qubodup (Iwan Gabovitch) | [Swish – bamboo stick weapon swhoshes](https://opengameart.org/content/swish-bamboo-stick-weapon-swhoshes) → `swosh-09`, `-02`, `-21` |
| `schwung-schwer-1.ogg`, `schwung-schwer-2.ogg`, `schwung-schwer-3.ogg` | Schwung schwer (tiefer, länger) | qubodup | dieselbe Seite → `swosh-43`, `-36`, `-40` |
| `treffer-fell-1.ogg` | Treffer Fell/Fleisch | qubodup | [Impact](https://opengameart.org/content/impact) → `qubodupImpactMeat02` |
| `treffer-fell-2.ogg`, `treffer-fell-3.ogg` | Treffer Fell/Fleisch | remaxim (nach qubodup) | [3 melee sounds](https://opengameart.org/content/3-melee-sounds) → `animal melee sound`, `melee sound` |
| `treffer-rinde-1.ogg` | Treffer Rinde/Holz | qubodup | [Impact](https://opengameart.org/content/impact) → `qubodupImpactWood` |
| `treffer-rinde-2.ogg`, `treffer-rinde-3.ogg` | Treffer Rinde/Holz | rubberduck | [75 CC0 breaking/falling/hit sfx](https://opengameart.org/content/75-cc0-breaking-falling-hit-sfx) → `bfh1_wood_hit_02`, `_03` |
| `treffer-stoff-1.ogg`, `treffer-stoff-2.ogg`, `treffer-stoff-3.ogg` | Treffer Stoff (Menschen, die Spielerin) | qubodup | [Punch](https://opengameart.org/content/punch) → `qubodupPunch02`, `03`, `04` |
| `treffer-metall-1.ogg` | Treffer Metall (Waffe auf Waffe, gedeckte Linie) | qubodup | [Impact](https://opengameart.org/content/impact) → `qubodupImpactMetal` |
| `treffer-metall-2.ogg`, `treffer-metall-3.ogg` | Treffer Metall | rubberduck | [75 CC0 breaking/falling/hit sfx](https://opengameart.org/content/75-cc0-breaking-falling-hit-sfx) → `bfh1_metal_hit_02`, `_04` |
| `block-1.ogg`, `block-2.ogg`, `block-3.ogg` | Block | StarNinjas | [10 Impact/Shield Blocks](https://opengameart.org/content/10-impactshield-blocks) → `impact.2`, `.8`, `.10` |
| `parade-1.ogg`, `parade-2.ogg`, `parade-3.ogg` | Parade (hell, scharf) | StarNinjas | [20 Sword Sound Effects (Attacks and Clashes)](https://opengameart.org/content/20-sword-sound-effects-attacks-and-clashes) → `sword_clash.2`, `.5`, `.8` |
| `rolle-1.ogg`, `rolle-2.ogg` | Rolle (Kleidung) | Kenney (Kenney Vleugels) | [50 RPG sound effects](https://opengameart.org/content/50-rpg-sound-effects) (RPG Audio) → `cloth1`, `cloth3` |
| `schritt-1.ogg`, `schritt-2.ogg`, `schritt-3.ogg` | Fussaufsatz nach der Rolle | Kenney | dieselbe Seite → `footstep00`, `05`, `06` |
| `griff-1.ogg`, `griff-2.ogg` | Reinigen-Griff (leise) | Kenney | dieselbe Seite → `cloth4`, `handleSmallLeather` |
| `schritt-wiese-1.ogg`, `schritt-wiese-2.ogg`, `schritt-wiese-3.ogg`, `schritt-wiese-4.ogg`, `schritt-wiese-5.ogg`, `schritt-wiese-6.ogg` | Schritt auf Wiese (Aufnahme auf Gras und Sand) | Fantozzi, eingestellt von qubodup | [Fantozzi’s Footsteps (Grass/Sand & Stone)](https://opengameart.org/content/fantozzis-footsteps-grasssand-stone) → `Fantozzi-SandL1`, `R1`, `L2`, `R2`, `L3`, `R3` |
| `schritt-stein-1.ogg`, `schritt-stein-2.ogg`, `schritt-stein-3.ogg`, `schritt-stein-4.ogg`, `schritt-stein-5.ogg`, `schritt-stein-6.ogg` | Schritt auf Stein | Fantozzi, eingestellt von qubodup | dieselbe Seite → `Fantozzi-StoneL1`, `R1`, `L2`, `R2`, `L3`, `R3` |
| `schritt-holz-1.ogg`, `schritt-holz-2.ogg`, `schritt-holz-3.ogg` | Schritt auf Holz | TinyWorlds | [Different steps on wood, stone, leaves, gravel and mud](https://opengameart.org/content/different-steps-on-wood-stone-leaves-gravel-and-mud) → `wood01`, `02`, `03` |
| `schritt-laub-1.ogg`, `schritt-laub-2.ogg` | Schritt auf Waldboden | TinyWorlds | dieselbe Seite → `leaves01`, `02` |
| `schritt-kies-1.ogg`, `schritt-kies-2.ogg` | Schritt auf Kies | TinyWorlds | dieselbe Seite → `gravel`, zwei Schritte aus einer Datei |
| `schritt-schlamm-1.ogg` | Schritt auf Schlamm | TinyWorlds | dieselbe Seite → `mud02` |

## Was im Spiel stehen muss

Für CC BY reicht die Nennung in einer mitgelieferten Datei; ein Impressum im
Menü ist die sauberere Form. **Offen**, solange das Verzeichnis im Menü keinen
Abschnitt „Herkunft" hat.

## Nicht übernommen

| Modell | Autor | Lizenz | Warum nicht |
|---|---|---|---|
| `ibex` | Syl | CC BY 3.0 | Beine stehen in einer eingefrorenen Sprungpose schräg nach hinten weg — die Hörner stimmen, der Rest ist unbrauchbar (28.08.2026 gerendert und verworfen) |
| `Rabbit` (`mKev485XTR`) | Quaternius | CC0 | Ein Cartoon-Hase in T-Pose mit Armen — eine Figur, kein Tier (07.09.2026 gerendert und verworfen; der CC-BY-Jackrabbit ist ein Hase) |
| `Pheasant` (`1wqLCnNFCgv`) | Poly by Google | CC BY 3.0 | Geladen als Alternative zur Wachtel, nicht gebraucht |
| Medieval Weapons Pack („Sword“, „Axe“, „Sword_Golden“, „Axe_Double“; `tools/waffenbau.py`) | Quaternius | CC0 | Von D173 bis D421 in `kampf/waffen.glb` ausgeliefert (Klinge, Axt, Stufe 3); seit D421 durch eigene, realistische Modelle ersetzt — Fantasy-Formen (gezackte Doppelaxt, goldene Klinge) passten nicht zum gemalten Realismus (ADR-0018) |

## Zielbild Felsmulde im Spiel (D448)

`public/bauten-ziel/felsmulde-*.glb` sind aus der Zielbild-Szene (`tools/stilframes.py` Runde 4) gebacken. Die Oberflächen der Mauern, Pflanzen und des Bodens
stammen aus Poly-Haven-Scans, CC0 1.0 (keine Nennung nötig, hier zur Nachverfolgung): Mauerwerk `broken_wall`,
`castle_wall_slates`; Boden `forest_leaves_02`, `forest_leaves_04`, `forest_ground_04`, `brown_mud_leaves_01`, `mud_forest`;
Felsen und Steine `rock_moss_set_01`, `rock_moss_set_02`; Moos `moss_01`; Pflanzen `grass_medium_01`, `grass_medium_02`,
`celandine_01`, `periwinkle_plant`, `nettle_plant`, `weed_plant_02`, `dandelion_01`, `fern_02`, `fir_sapling`,
`shrub_sorrel_01`. Efeu, Laub, Balken und Mauerformen sind prozedural (eigene Werkzeuge). Lizenz: polyhaven.com/license (CC0).

| Datei unter `public/` | Rolle | Autor | Lizenz | Quelle |
|---|---|---|---|---|
| `bauten-ziel/felsmulde-bueschel.glb` | Scan-Bäume der Felsmulde, Stamm und gebackene Büschelkarten aus Originalblättern und Ästen | Rob Tuytel (Scan), Rico Cilliers und Rob Tuytel (Aufbereitung) | CC0 1.0 | Poly Haven [Island Tree 01](https://polyhaven.com/a/island_tree_01) und [Island Tree 02](https://polyhaven.com/a/island_tree_02), glTF 2K. Lagen aus der eigenen Zielbild-Szene, Spielaufbereitung mit `tools/laubbueschel/scanbacken.mjs`. |
| `bauten-ziel/felsmulde-zweige.glb` | Scan-Bäume der Felsmulde, Stamm, vereinfachte Äste und Zweigkarten mit Normalkarte aus acht Originalblättern (D755, `tools/laubbueschel/zweigbacken.mjs`) | Rob Tuytel (Scan), Rico Cilliers und Rob Tuytel (Aufbereitung) | CC0 1.0 | Poly Haven [Island Tree 01](https://polyhaven.com/a/island_tree_01) und [Island Tree 02](https://polyhaven.com/a/island_tree_02), glTF 2K. Lagen aus der eigenen Zielbild-Szene, Spielaufbereitung mit `tools/laubbueschel/scanbacken.mjs`. |
| `bauten-ziel/felsmulde-fernhang.glb` | D481. Vorderer Waldhang aus regionalem Höhenraster, auf den gestalteten Kamm angehoben. Digitales Orthophoto desselben Gebiets im Œntal aufgelöst und für Ferndunst farblich bearbeitet | Bayerische Vermessungsverwaltung – www.geodaten.bayern.de (DOP20 und DGM1), BRACHLAND (Bearbeitung) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) · bearbeitet | [DOP20 OpenData, Layer by_dop20c](https://geoservices.bayern.de/od/wms/dop/v1/dop20?SERVICE=WMS&REQUEST=GetCapabilities), abgerufen 26.11.2026, 47,717549–47,737671° N und 12,071884–12,080966° O. Gelände abgeleitet aus dem vorhandenen [DGM1-Spielraster](https://geodaten.bayern.de/opengeodata/OpenDataDetail.html?pn=dgm1). |
| `bauten-ziel/felsmulde-bergruecken.glb` | Vier gestaffelte Fernrücken, Farbverlauf und Waldsilhouette | BRACHLAND | Eigene Gestaltung | Eigene Blender-Szene aus `tools/stilframes.py` (Runde 4), aufbereitet mit `tools/bergrueckenexport.py`. |

## Kopfform und KI-Bilder der Brachgängerin und der Magd (D779, D920, Stand 22.12.2026)

- **Google GNM Head v4**, github.com/google/GNM, Stand 69a73d4e vom 21.12.2026, Apache License 2.0 (Text: apache.org/licenses/LICENSE-2.0, im Klon `LICENSE`). Benutzt: Kopfmodell und Bildmodell, beide nur beim Berechnen. Ausgeliefert wird das eigene, daraus berechnete Netz, weder Modell noch Quelltext. Das statistische Modell beruht laut Google nur auf Daten mit Einwilligung oder künstlichen Daten.
- **ICT-FaceKit**, github.com/USC-ICT/ICT-FaceKit, Stand da5f95a6 vom 01.12.2020, MIT License, © 2020 USC Institute for Creative Technologies (Text im Klon `LICENSE`). Nur zum Vergleich geladen, nichts davon steckt im Spiel.
- **nobody**, github.com/EddizEge/nobody, laut Projektseite MIT License. Vorbild für die Maßzahlen von Blicksprung und Lidschlag in `src/spieler/blickregel.ts` (D1809). Der Code ist eigene Arbeit, nichts wurde geladen oder übernommen.
- **Zwei Bilder** `docs/bilder/zielbild/g150-brachgaengerin-vorn-02.jpg` und `-schraeg-02.jpg`: von Flo am 22.12.2026 mit einem Bilddienst von Google erzeugt. Das Herkunftssiegel (C2PA) in beiden Dateien nennt „Created by Google Generative AI“; welche App es war, steht dort nicht.
- **Zwei Bilder der Magd** `docs/bilder/zielbild/g150-magd-vorn-01.jpg` und `g150-magd-profil-01.jpg` (D920): am selben Tag auf demselben Weg von Flo erzeugt, dasselbe Siegel in beiden Dateien. Sie sind Vorlage für `assets/kopf/magd.json` und die Hautfarbe der Magd (`public/figuren/held/w-magd-fein.glb`, nur hinter `?heldfein=1`).
- **Zwei Bilder des Brachgängers** `docs/bilder/zielbild/g150-brachgaenger-vorn-01.jpg` und `-schraeg-01.jpg` (D1343): am 25.12.2026 von Flo geliefert, dasselbe Siegel („Created by Google Generative AI“) in beiden Dateien. Vorlage für seine Kopfform und Hautfarbe, eine frei erfundene Person; das Haar teilt er mit der Brachgängerin.
- **Neun Bilder von Bursche, Wirt und der Alten** `docs/bilder/zielbild/g150-bursche-*-01.jpg`, `g150-wirt-*-01.jpg`, `g150-alte-*-01.jpg` (D929): am 23.12.2026 auf demselben Weg von Flo erzeugt, das Siegel nennt Googles Bilddienst. Vorlage für Köpfe, Hautfarbe und Kleidung; ausgeliefert ist davon nichts.
- **Sechs Bilder von Förster und Schmiedin** `docs/bilder/zielbild/g150-foerster-*-01.jpg`, `g150-schmiedin-*-01.jpg` (D1353, D1354): am 26.12.2026 mit ChatGPT (OpenAI) erzeugt, zwei frei erfundene Menschen; die Ansichten Profil und Ganzfigur entstanden aus dem jeweiligen Frontalbild und wurden für das Repository verkleinert. Vorlage für Köpfe, Haar, Hautfarbe und Kleidung; ausgeliefert ist davon nichts.
- **Kleidung von Bursche, Wirt und der Alten** `assets/kleid/bursche/`, `assets/kleid/wirt/`, `assets/kleid/alte/` (D929): BRACHLAND-Eigenbau auf demselben Weg wie bei der Magd, Schnitt nach Flos Ganzbildern der drei.
- **Kleidung von Förster und Schmiedin** `assets/kleid/foerster/`, `assets/kleid/schmiedin/` (D1353, D1354): BRACHLAND-Eigenbau auf demselben Weg, Schnitt nach den Ganzbildern der beiden.
- **Kleidung der Brachgängerin** `assets/kleid/brachgaengerin/` (D923): BRACHLAND-Eigenbau nach der eigenen Studie `g150-brachgaengerin-studie-01.png`, Zuschnitt auf dem MPFB-Grundkörper (MakeHuman, CC0), Fall des Stoffs mit `tools/stofffall.mjs` gerechnet; keine fremde Vorlage.
- **Neuer Schnitt der Brachgängerin** `assets/kleid/brachgaengerin/gang/` (D1818): Jacke, Schultertuch und Kapuze wie oben mit neuem Ärmel; Hose als BRACHLAND-Eigenbau aus `tools/schneiderei/hose.py` nach derselben eigenen Studie, gefallen auf dem MPFB-Körper (MakeHuman, CC0); keine fremde Vorlage. Dazu `abrieb.webp` (D1823, neu gerechnet in D1825): Abrieb der Kanten und Faltenrelief der Jacke aus derselben eigenen Studie, ohne deren Licht. D1839 ergänzt eigene Jackenbahnen, Innenlagen, Schultertuch, Kapuze und Hosensaum aus demselben Bestand. Ösen und Schnürung aus der eigenen duo03-Studie, Profil, Rahmennaht und Ringe als eigene Geometrie. Die Ganzkörperstudie dient als Maßvorlage. Kleinere Falten werden vom gefallenen Stoff auf die Spielkarte übertragen. D1836 übernimmt die Kleidung der BRACHLAND-Studie (Ganzfigur mit 3,107 mm je Bildpunkt, Stoffdetails unten mit eigenem Maßstab) für Umriss und Reparaturen. Eigenbau, keine neuen Fremddaten. Bestehendes Gewebe `rough_linen` von colormass und Rico Cilliers (Poly Haven, CC0, Bearbeitung und Verwendung im Spiel erlaubt), im Flicken mit der ursprünglichen Kachelgröße 27 cm, auf der Jacke 15 cm. Das zusätzliche Relief und die aufgerauten Fadenenden an Kapuze und Schultertuch verwenden denselben Scan mit 27 cm Kachelgröße. Die sechsmal abgelesenen Stofffarben in G150 dienen nur zum Abgleich.
- **Stoffe der Brachgängerin D1841** `public/figuren/held/gangkleid/w-waldlaeufer-fein.glb`, eingebettete Lagen aus `tools/schneiderei/stoffkarten.mjs`. [Poly Haven · hessian_380](https://polyhaven.com/a/hessian_380), colormass und Rico Cilliers, 27,39 × 27,38 cm, CC0. Aus Diffuse, NormalGL und Roughness der lokalen 2K-Probe laut `cc0/menschen/herkunft.json`. Bearbeiten und im Spiel weitergeben erlaubt. Leinwandbindung als Annäherung an Segeltuch (27,4 cm), der Scan zeigt Jute. Dazu die Schneidereikarten unten, alle CC0. `poly_wool_herringbone` für die Hose und als Bindungsvorlage der Baumwolljacke (21 × 20 Rapporte auf 5 cm, 16,8 × 16 Fäden je cm, der Scan zeigt Wolle). `rough_linen` für das Hemd (10 cm), `caban` mit Fabric034 für den Loden von Tuch und Kapuze, den Wollflicken und den Flor über den eigenen Maschen des Pullovers, Leather014 für Stiefel und Gurt. G150 als Anschauung für Maße, Grundtöne und die Verteilung der Gebrauchsspuren. Keine Bildausschnitte. D1845 · Die vier eigenen Übermalungen gaengerin-vorn-deckend, gaengerin-hinten-deckend, gaengerin-rechts-1 und gaengerin-links-1 dienen zum Vermessen der Faltenhöhe, Tuchlöcher, Spritzformen und Knitterbrüche. Für den Stiefelschaft dient die rechte Seite bei x 490–670 und y 1940–2060 der eingerichteten Ansicht als Formvorlage. Die Spielkarten enthalten gelöste Neigungen, aus Mittellinien und Breiten neu aufgebaute Abriebspuren und aus Schwerpunkten, Durchmessern und Achsen neu gezeichnete Spritzer. Feinfarbe, Fäden, Fransenprofil und Narbung stammen aus den genannten CC0-Scans.
- **Kleidung der Magd** `assets/kleid/` (D920): BRACHLAND-Eigenbau. Zuschnitt auf dem MPFB-Grundkörper (MakeHuman, CC0), Fall des Stoffs in Blender gerechnet; keine fremde Vorlage.
- **Bewegungen der Magd** `assets/clips/magd-bach.json` (D921): BRACHLAND-Eigenbau, Schlüsselbilder von Hand gesetzt, kein Video und keine fremde Aufnahme als Quelle. `Koerper_Kosten` (D927) ist daraus mit `tools/kostenclip.mjs` gerechnet, ebenfalls ohne fremde Quelle. Die Haltung `Haltung_Eimer` in `held-clips.glb` (D924) ist das erste Bild daraus.
- **Nutzungsrecht (ADR-0013 Punkt 5):** Laut Googles Nutzungsbedingungen (Fassung vom 30.07.2026, gelesen am 22.12.2026) beansprucht Google kein Eigentum an erzeugten Inhalten; eine Sperre für gewerbliche Nutzung steht dort nicht. Verboten sind, sie als von Menschen gemacht auszugeben und damit KI-Modelle zu entwickeln. Beides geschieht hier nicht: Diese Zeilen nennen die Herkunft, gelöst wird nur eine Kopfform. Die Richtlinie für generative KI ändert sich zum 05.01.2027 und ist dann neu zu lesen. Das ist eine eigene Lesart, keine Rechtsberatung.
- **Keine wirkliche Person:** Der Auftrag an die Bild-KI verlangte eine frei erfundene Frau, die niemandem ähnelt. Eine Suche nach ähnlichen Gesichtern wurde nicht gemacht.

## Innenräume: sechs Zielbilder (D1766, D1770, Stand 31.12.2026)

- **Zielbilder** `docs/bilder/zielbild/raum-remise-am-steig.jpg`, `raum-terrasse-saal.jpg`, `raum-feldscheune-waldrand.jpg`, `raum-dorf-foerster.jpg`, `raum-almhuette.jpg`, `raum-blockstelle.jpg` und `raum-dorf-wirt.jpg`: am 31.12.2026 mit dem Bildwerkzeug von OpenAI erzeugt. Vorgabe war ein eigener Text nach den Ortstexten, für Licht und Malweise dazu das eigene Zielbild des Wirtshauses, bei Förster, Almhütte und Blockstelle das der Remise, beim Wirt das der Försterstube. Nur Vorlage; ausgeliefert ist davon nichts, und keine Textur stammt daraus.
- **Zielbilder** `docs/bilder/zielbild/ort-wehr.jpg` und `ort-wehr-hinten.jpg`: am 31.12.2026 mit dem Bildwerkzeug von OpenAI erzeugt. Vorgabe waren ein eigener Text, je ein eigenes Spielbild vom Wehr für Lage und Größe und die eigenen Zielbilder des Flussvaters für Stimmung und Material, beim zweiten dazu das erste. Nur Vorlage; ausgeliefert ist davon nichts, und keine Textur stammt daraus.
- **Zielbilder** `docs/bilder/zielbild/regent-flussvater-kopf-spiel.jpg` und `regent-flussvater-heck-spiel.jpg`: am 01.01.2027 mit dem Bildwerkzeug von OpenAI erzeugt, als Übermalung je eines eigenen Spielbilds. Vorgabe waren ein eigener Text und die eigenen Zielbilder des Flussvaters. Nur Vorlage zum Ansehen und Abmessen; ausgeliefert ist davon nichts.
- **Zielbild** `docs/bilder/zielbild/raum-saal-lang.jpg`: am 31.12.2026 mit dem Bildwerkzeug von OpenAI erzeugt. Vorgabe waren ein eigener Text und das eigene Zielbild des kurzen Saals. Nur Vorlage; ausgeliefert ist davon nichts, und keine Textur stammt daraus.
- **Zielbild** `docs/bilder/zielbild/raum-saal-tuerwand.jpg`: am 01.01.2027 mit dem Bildwerkzeug von OpenAI erzeugt. Vorgabe waren ein eigener Text und das eigene Zielbild des langen Saals. Nur Vorlage; ausgeliefert ist davon nichts, und keine Textur stammt daraus.
- **Zielbild** `docs/bilder/zielbild/raum-wehrkammer.jpg`: am 31.12.2026 mit dem Bildwerkzeug von OpenAI erzeugt. Vorgabe waren ein eigener Text und ein eigener erster Entwurf desselben Raums. Nur Vorlage; ausgeliefert ist davon nichts, und keine Textur stammt daraus.

## Dorfwirtshaus: Zielbild und Baustoffe (D1410, Stand 26.12.2026)

- **Zielbild** `docs/bilder/zielbild/d1410-wirtshaus.jpg`: laut Auftrag der Leitung ein Bild von ChatGPT, erzeugt nach einem Spielbild derselben Kamera und am 26.12.2026 von Flo freigegeben. Verkleinert auf 1024 Pixel Breite. Nur Vorlage; ausgeliefert ist davon nichts, und keine Textur stammt daraus.
- **Zehn Kacheln** unter `public/material/`: dorf-putz.webp, dorf-mauer.webp, dorf-mauer-relief.webp, dorf-dach.webp, dorf-dach-relief.webp, dorf-holz.webp, dorf-holz-relief.webp, dorf-blech.webp, dorf-erde.webp, dorf-erde-relief.webp. BRACHLAND-Eigenbau, vollständig gerechnet mit `tools/dorftexturen.py`, keine fremde Vorlage.

## Hofzufahrt Milbinger Straße: Zielbild (D1420, Stand 26.12.2026)

- **Zielbild** `docs/bilder/zielbild/d1420-hofzufahrt.jpg`: laut Vergleichstafel der Leitung ein Bild von ChatGPT nach einem Spielbild derselben Kamera; laut Leitung hat Flo den Ort am 26.12.2026 freigegeben („ja alle 5“). Verkleinert auf 1024 Pixel Breite. Nur Vorlage; ausgeliefert ist davon nichts, und keine Textur stammt daraus.

## Torfstadel: Zielbild (D1430, Stand 26.12.2026)

- **Zielbild** `docs/bilder/zielbild/d1430-torfstadel.jpg`: laut Vergleichstafel der Leitung ein Bild von ChatGPT nach einem Spielbild derselben Kamera; laut Leitung hat Flo den Ort am 26.12.2026 freigegeben („ja beides“). Verkleinert auf 1024 Pixel Breite. Nur Vorlage; ausgeliefert ist davon nichts, und keine Textur stammt daraus.
- **Keine neuen Texturen:** Stadel, Torf und Boden nutzen die Kacheln des Dorfwirtshauses (D1410). Stadel, Laterne, Soden und Pflanzen sind gerechnete Netze, BRACHLAND-Eigenbau.

## Schrift „Linie“ (D830)

| Datei unter `public/` | Rolle | Urheber | Lizenz | Quelle |
| --- | --- | --- | --- | --- |
| `schrift/jost.woff2` | Schrift der Oberfläche hinter `?schrift=linie` | The Jost Project Authors (Owen Earl) | SIL OFL 1.1, Text in `schrift/jost-OFL.txt` | Google Fonts [`ofl/jost`](https://github.com/google/fonts/tree/main/ofl/jost), `Jost[wght].ttf`, nach WOFF2 gewandelt, 23.12.2026 |

## Scans für Werkstatthof und Wohnblock (D1635, 27.12.2026)

Poly Haven, [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). Flo hat diese elf lokal vorliegenden Scans am 27.12.2026 freigegeben. Die Originale unter `.cache/scans-runde11/<Name>/` bleiben unverändert und außerhalb des Repos.

- Wand und Boden aus [`damaged_plaster`](https://polyhaven.com/a/damaged_plaster), [`worn_plaster_wall`](https://polyhaven.com/a/worn_plaster_wall), [`red_brick_plaster_patch_02`](https://polyhaven.com/a/red_brick_plaster_patch_02), [`leafy_grass`](https://polyhaven.com/a/leafy_grass). Je 2K, auf 1024 × 1024 Pixel verkleinert. Die Dateien `<Name>-diff.webp` enthalten die farblich abgestimmte Aufnahme, `<Name>-nor.webp` die OpenGL-Normale und `<Name>-hvr.webp` in Rot die relative Höhe, in Grün die Umgebungsverdeckung und in Blau die Rauheit. `putz.bin` enthält die beiden Putzhöhen abwechselnd mit je 256 × 256 Werten aus den fertigen WebP.
- Pflanzen aus [`grass_medium_01`](https://polyhaven.com/a/grass_medium_01), [`grass_medium_02`](https://polyhaven.com/a/grass_medium_02), [`grass_bermuda_01`](https://polyhaven.com/a/grass_bermuda_01), [`celandine_01`](https://polyhaven.com/a/celandine_01), [`dandelion_01`](https://polyhaven.com/a/dandelion_01), [`shrub_sorrel_01`](https://polyhaven.com/a/shrub_sorrel_01), [`weed_plant_02`](https://polyhaven.com/a/weed_plant_02). Je eine kleine Variante aus den lokalen glTF-Dateien mit 1K-Karten. Vereinfachte Geometrie in `wiese.glb`, gemeinsamer Atlas mit Farbmaske in `wiese-diff.webp`, Normalen in `wiese-nor.webp` und Materialkanälen in `wiese-arm.webp`. Die letzte Kachel enthält zusätzliche Triebe aus dem Bermuda-Scan für die Wiesenringe.

Erzeugen im Projektstamm mit `node tools/dorfscans.mjs`. Das Werkzeug ruft `tools/dorfpflanzen.mjs` auf und schreibt alle 17 abgeleiteten Dateien nach `public/material/dorf11/`. Das Spiel lädt sie nur mit `dorfheute=1`.

## Halle 1684 · Werkstatt und Entwässerung (D1635, 27.12.2026)

In `public/props/muster/werkstatt.glb` liegen die folgenden Modelle mit ihren verkleinerten WebP-Karten. Flo hat die lokalen Poly-Haven-Dateien am 27.12.2026 freigegeben. `tools/mustermodelle.mjs` beschränkt die Auswahl auf die verwendeten Teile, vereinfacht die Geometrie, dämpft die Farben und legt den Ursprung auf die Standfläche.

| Modell und Quelle | Verwendung | Lizenz |
| --- | --- | --- |
| [Poly Haven · rollershutter_door](https://polyhaven.com/a/rollershutter_door) | Saubere Fassung ohne Graffiti, Schienen und Kasten an die Toröffnung angepasst, Endleiste hochgezogen und flacher Panzer durch profilierte Lamellen ersetzt | CC0 |
| [Poly Haven · Barrel_02](https://polyhaven.com/a/Barrel_02) | Wasserfass mit ausgeschnittenem Deckel | CC0 |
| [Poly Haven · Shelf_01](https://polyhaven.com/a/Shelf_01) | Regal mit tieferen Böden für die Kisten | CC0 |
| [Poly Haven · industrial_wall_lamp](https://polyhaven.com/a/industrial_wall_lamp) | Werkbankleuchte mit warmem Glas | CC0 |
| [Poly Haven · wooden_crate_01](https://polyhaven.com/a/wooden_crate_01) | Holzkiste unter der Bank und verkleinerte Kiste im Regal | CC0 |
| [Poly Haven · plastic_crate_02](https://polyhaven.com/a/plastic_crate_02) | Zwei Stapelkisten im Regal | CC0 |
| [Poly Haven · metal_toolbox](https://polyhaven.com/a/metal_toolbox) | Offener Werkzeugkasten | CC0 |
| [Poly Haven · cross_pein_hammer](https://polyhaven.com/a/cross_pein_hammer) | Schlosserhammer | CC0 |
| [Poly Haven · adjustable_wrench](https://polyhaven.com/a/adjustable_wrench) | Rollgabelschlüssel | CC0 |
| [Poly Haven · handsaw_wood](https://polyhaven.com/a/handsaw_wood) | Fuchsschwanz | CC0 |
| [Poly Haven · modular_metal_gutter](https://polyhaven.com/a/modular_metal_gutter) | Fallrohr, Schelle und Auslauf | CC0 |

### Fotokarten für Halle 1684

Wohnblock 1709 verwendet aus denselben Dateien Farbe und Normale des gemischten Grundputzes, die Farbe von `grey_plaster_02` für Fehlstellen und Feuchte sowie Farbe und Normale von `roof_tiles_14` für die Dachflächen. Die Mittelfassung lädt dafür keine weiteren Bilddateien.

Alle Ausgangsdateien lokal von Flo am 27.12.2026 freigegeben. `tools/mustermaterial.mjs` erzeugt je Zeile unter `public/material/` die drei Varianten `dorf-1684-<Name>-Diffuse.webp`, `-nor_gl.webp` (je 1280 px) und `-arm.webp` (768 px, R Verdeckung, G Rauheit, B Metall). Farbe in sRGB, Datenkarten linear. Holz aus dem vorhandenen Eigenbau `dorf-holz.webp`. Spielrunde 4 gleicht die sechs Farbkarten in linearem RGB ab und begrenzt helle Körner weich. Die Glasreflexion nutzt zusätzlich die vorhandene Alphamaske aus `baum-buche-0-fern-farbe.webp` (eigene Fernbuche, D367) und den Spielhimmel.

| Name und Quelle | Einsatz | Lizenz |
|---|---|---|
| [white_rough_plaster](https://polyhaven.com/a/white_rough_plaster) mit [plaster_grey_04](https://polyhaven.com/a/plaster_grey_04) | Grundputz, 10 % des ersten und 90 % des zweiten Satzes, Farbe aufgehellt | Poly Haven, beide CC0 |
| [grey_plaster_02](https://polyhaven.com/a/grey_plaster_02) | Unterputz, Riss und Laibung | Poly Haven, CC0 |
| [concrete_wall_008](https://polyhaven.com/a/concrete_wall_008) | Sockel, Fensterbank, Werkstatt und Abrieb | Poly Haven, CC0 |
| [roof_tiles_14](https://polyhaven.com/a/roof_tiles_14) | Ausschnitte je Dachpfanne | Poly Haven, CC0 |
| [corrugated_iron_02](https://polyhaven.com/a/corrugated_iron_02) | Flickblech | Poly Haven, CC0 |
| [rusty_metal_shutter](https://polyhaven.com/a/rusty_metal_shutter) | Rolltorpanzer | Poly Haven, CC0 |

Dateien: dorf-1684-concrete_wall_008-Diffuse.webp, dorf-1684-concrete_wall_008-arm.webp, dorf-1684-concrete_wall_008-nor_gl.webp, dorf-1684-corrugated_iron_02-Diffuse.webp, dorf-1684-corrugated_iron_02-arm.webp, dorf-1684-corrugated_iron_02-nor_gl.webp, dorf-1684-grey_plaster_02-Diffuse.webp, dorf-1684-grey_plaster_02-arm.webp, dorf-1684-grey_plaster_02-nor_gl.webp, dorf-1684-roof_tiles_14-Diffuse.webp, dorf-1684-roof_tiles_14-arm.webp, dorf-1684-roof_tiles_14-nor_gl.webp, dorf-1684-rusty_metal_shutter-Diffuse.webp, dorf-1684-rusty_metal_shutter-arm.webp, dorf-1684-rusty_metal_shutter-nor_gl.webp, dorf-1684-white_rough_plaster-Diffuse.webp, dorf-1684-white_rough_plaster-arm.webp, dorf-1684-white_rough_plaster-nor_gl.webp.

Urheber bei Poly Haven: Rob Tuytel (white_rough_plaster, grey_plaster_02, plaster_grey_04, roof_tiles_14), Dario Barresi und Charlotte Baglioni (concrete_wall_008), Jenelle van Heerden und Sergej Majboroda (corrugated_iron_02), Charlotte Baglioni (rusty_metal_shutter).

## Kleidung des Försters (D1690, abgerufen am 27.12.2026)

Flo hat die lokalen Scans unter `.cache/stoffscans/` freigegeben.
[Poly Haven](https://polyhaven.com/license) und [ambientCG](https://ambientcg.com/index.php#license)
stellen das Material unter [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) bereit.
`tools/schneiderei/stoffkarten.mjs` kombiniert die Helligkeitsstreuung mit den Grundfarben
der eigenen Schnitte und packt sie zusammen mit OpenGL-Normale XY und Rauheit in vier
WebP-Dateien, im Spiel unter `public/figuren/held/schneider/`. Die Kachelmaße stammen aus der
Übergabe der Leitung, die Maße für ambientCG sind Setzungen.

| Datei | Scan | Kachel in cm |
|---|---|---|
| `leinen.webp` | [Poly Haven · rough_linen](https://polyhaven.com/a/rough_linen), colormass und Rico Cilliers | 27,1 × 27,1 |
| `loden.webp` | [Poly Haven · caban](https://polyhaven.com/a/caban), colormass und Rico Cilliers, mit schwachen Filzwolken aus [ambientCG · Fabric034](https://ambientcg.com/view?id=Fabric034) | 27,4 × 27,4 und 30 × 30 für die Filzwolken mit Übergang zum Kachelrand |
| `wollkoeper.webp` | [Poly Haven · poly_wool_herringbone](https://polyhaven.com/a/poly_wool_herringbone), colormass und Rico Cilliers | 27,0 × 27,6 |
| `leder.webp` | [ambientCG · Leather014](https://ambientcg.com/view?id=Leather014) | 40 × 40 |

[Poly Haven · brown_leather](https://polyhaven.com/a/brown_leather) von Rob Tuytel
(40 × 40 cm) bleibt die freigegebene Reserve und wird nicht in die vier Karten eingerechnet.

## Oberflächen des Försterhauses (D1720/D1721, 28.12.2026)

Die fünf Freigaben, CC0 und Kantenlängen stammen von Flo. Die lokale Quellenliste
`.cache/hausscans/quellen.json` belegt je Rohkarte die URL, Dateigröße und SHA-256.
Die Urheberangaben stammen aus der Projektübergabe vom 28.12.2026. Die Rohdateien bleiben lokal.

| Scan und Quelle | Autorennachweis | Lizenz | Kante | Dateien unter `public/material/haus6/` |
|---|---|---|---|---|
| [worn_mossy_plasterwall](https://polyhaven.com/a/worn_mossy_plasterwall) | Amal Kumar (Poly Haven) | CC0 | 1,80 m | `kalk-farbe.webp`, `kalk-relief.webp` |
| [damaged_plaster](https://polyhaven.com/a/damaged_plaster) | Amal Kumar (Poly Haven) | CC0 | 1,85 m | `bruch-farbe.webp`, `bruch-relief.webp` |
| [wood_planks_grey](https://polyhaven.com/a/wood_planks_grey) | Rob Tuytel (Poly Haven) | CC0 | 1,50 m | `holz-farbe.webp`, `holz-relief.webp`, Streifen 1–2 |
| [weathered_brown_planks](https://polyhaven.com/a/weathered_brown_planks) | Dimitrios Savva und Rico Cilliers (Poly Haven) | CC0 | 1,80 m | `holz-farbe.webp`, `holz-relief.webp`, Streifen 3–4 |
| [green_rough_planks](https://polyhaven.com/a/green_rough_planks) | Rob Tuytel (Poly Haven) | CC0 | 1,50 m | `holz-farbe.webp`, `holz-relief.webp`, Streifen 5–6 |

[Packwerkzeug](../tools/hausbau/scans.mjs) für sRGB-Farbe und lineare OpenGL-Normale mit
Höhe im Alphakanal des Putzes und Rauheit im Alphakanal des Holzes. `rest-farbe.webp` und
`rest-relief.webp` verwenden den Dach- und Steinausschnitt von D298/D365, CC0,
[Quellen und Autoren](../public/material/hof-scans.json). Die Spielnetze
`hausbau/foersterhaus-r7-nah.glb`, `hausbau/foersterhaus-r7-mittel.glb`,
`hausbau/foersterhaus-r7-fern.glb` sowie
`hausbau/foersterhaus-r6-nah.glb`, `hausbau/foersterhaus-r6-mittel.glb` und
`hausbau/foersterhaus-r6-fern.glb` sind Eigenbauten aus dem [Hausblatt](../content/hausblaetter/foersterhaus.json).

**Reihenhaus 1018 (D1750).** `hausbau/reihe-bauten.glb`, `hausbau/reihe-efeu.glb`, `hausbau/reihe-schatten.glb`,
`hausbau/reihe-ortlicht.bin` und `hausbau/vorlage-blueten.glb` sind Eigenbauten aus der [Vorlage](../tools/hausbau/vorlage.py)
und dem [Steildach](../tools/hausbau/reihendach.py). In die Farbkarten eingebacken sind nur Oberflächen aus diesem
Verzeichnis: `material/haus6/`, `material/dorf11/`, `dorf-1684-*`, `waldboden-*`, `moderholz-*`, `hof-efeu-farbe.webp`,
`strauchzweige.webp`, `laub-bueschel.webp`, Rinden und Wurzeln. Geprüft an den Bildverweisen der Blender-Szene am 30.12.2026.

**Försterhaus aus Blender (D1761).** `hausbau/foersterhaus-bauten.glb`, `hausbau/foersterhaus-schatten.glb` und
`hausbau/foersterhaus-ortlicht.bin` sind Eigenbauten aus dem [Hausblatt](../content/hausblaetter/foersterhaus.json) und der
[Blender-Vorlage](../tools/hausbau/foerstervorlage.py). Eingebacken sind nur Oberflächen aus diesem Verzeichnis.

**Runde 8** ergänzt `hausbau/foersterhaus-r8-nah.glb`, `hausbau/foersterhaus-r8-mittel.glb`
und `hausbau/foersterhaus-r8-fern.glb`. Beide Vorlagen von Poly Haven stehen unter
[CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). Bearbeitung und Weitergabe
im Spiel sind erlaubt. Die Bildanhänge dienen nur dem Vergleich.

- [old_stone_wall](https://polyhaven.com/a/old_stone_wall), Charlotte Baglioni, 2 × 2 m.
  Unteres rechtes Feld gemäß [Hausatlas](../public/material/haus-scans.json) und
  [Höhenbeleg](../public/material/hoehe.json). Der [Zuschnitt](../tools/hausbau/mauer.mjs)
  liefert `material/haus8/mauer-farbe.webp` und `material/haus8/mauer-relief.webp`.
  [Bruchnetz](../tools/hausbau/bruch.py) aus der relativen Scan-Höhe, 1 m² Ausschnitt.
- [rocks_ground_01](https://polyhaven.com/a/rocks_ground_01), Rob Tuytel, 2 × 2 m.
  Die vorhandenen Karten `schutt-farbe.webp` und `schutt-normal.webp` liefern Umrisse und
  Gruppenabstände für die Nahstufe. Modellierte Kalkstücke mit angenäherter Dicke.

## Zielbilder für Tiere, Bosse, Haltungen und Orte (D1773, Stand 31.12.2026)

- **Bilder** `docs/bilder/zielbild/regent-*.jpg`, `nebenboss-*.jpg`, `gegner-*.jpg`, `tier-*.jpg`, `haltung-*.jpg`, `ausruestung.jpg`, `ort-*.jpg` und `wetter-regen.jpg`: zwischen dem 26. und dem 31.12.2026 mit dem Bildwerkzeug von OpenAI erzeugt, nach eigenen Texten, eigenen Spielbildern und eigenen älteren Entwürfen. Die Menschen darauf sind frei erfunden. Ohne Metadaten als JPG gespeichert. Nur Vorlage; ausgeliefert ist davon nichts, und keine Textur stammt daraus.
