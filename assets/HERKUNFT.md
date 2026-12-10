---
last-reviewed: 2026-10-08
owns: []
---

# Herkunft der Fremdmodelle

## Das Heft (D572)

Papier und Rahmen des Hefts im Menü (`src/ui/HeftBuch.tsx`). `public/material/heft-papier.webp` ist [Paper 003](https://ambientcg.com/view?id=Paper003) von ambientCG (CC0), als Graustufe auf 512 px verkleinert, Kontrast gestreckt und in einen hellen Bereich gelegt, damit der Knitter trägt und die Schrift lesbar bleibt; die Farbe kommt im Spiel aus der Palette (Multiplikation). `public/material/heft-blech.webp` ist [Metal Plates 013](https://ambientcg.com/view?id=MetalPlates013) von ambientCG (CC0), auf 384 px verkleinert — das rostige Blech des Rahmens, im Spiel mit einem dunklen Ton multipliziert. Nieten, Wasserränder, Eselsohr und Linierung sind gemalt (CSS-Verläufe), kein Bild. Schriften lokal, kein CDN: EB Garamond aus `public/schrift/` (D571, siehe dort) und `public/schrift/caveat-latin-500-normal.woff2` — Caveat (Impallari Type), SIL Open Font License 1.1, Lateinisch-Teilmenge aus `@fontsource/caveat` 5.2.5, Lizenztext `public/schrift/OFL-caveat.txt`.

## Pausenbildschirm: Leder, Papier, Schrift (D571)

| Datei unter `public/` | Rolle | Urheber | Lizenz | Quelle |
|---|---|---|---|---|
| `material/pause-leder-farbe.webp` | Lederdeckel des Pausenbildschirms, 512², 15 KB | ambientCG | CC0 1.0 | ambientCG [Leather 030](https://ambientcg.com/view?id=Leather030), Farbkarte 1K auf 512² verkleinert, WebP q72. |
| `material/pause-papier-farbe.webp` | Blatt des Pausenbildschirms, 512², 4 KB | ambientCG | CC0 1.0 | ambientCG [Paper 003](https://ambientcg.com/view?id=Paper003), Farbkarte 1K auf 512² verkleinert, Knitterkontrast ×2,2, warm getönt (×0,93/0,87/0,76), WebP q78. |
| `schrift/eb-garamond-latin-400-normal.woff2`, `schrift/eb-garamond-latin-500-normal.woff2`, `schrift/eb-garamond-latin-400-italic.woff2` | Schrift des Pausenbildschirms, lateinischer Teilsatz | Georg Duffner, Octavio Pardo (EB Garamond) | SIL OFL 1.1 | npm-Paket `@fontsource/eb-garamond` 5.2.5, unverändert; Lizenztext daneben in `schrift/OFL-eb-garamond.txt`. |



## Œntaler Nagelfluh und Gletscherschliff (D544)

`public/material/biberstein-farbe.webp` und `biberstein-normal.webp` verwenden ausschließlich einen unbeschrifteten Felsstreifen aus dem Ortsfoto von Edelmauswaldgeist (CC0). `tools/nagelfluh.py` entfernt großflächige Lichtunterschiede und schätzt aus lokalen Helligkeitsunterschieden die Oberflächenneigung. Die Ortslage ist belegt. Grundriss und lichte Höhe der spielbaren Kammer sind modelliert. Die flachen, abgerundeten Felsrücken folgen den Fotos des Gletscherschliffs bei Fischbach. [Originalfoto und Lizenz](https://commons.wikimedia.org/wiki/File:Biberklause_Brannenburg_2.jpg) · [Gemeinde Brannenburg](https://www.brannenburg.de/orte/kirchen/wallfahrtskirche-st-magdalena/) · [Bayerisches Landesamt für Umwelt, Gletscherschliff bei Fischbach](https://www.lfu.bayern.de/geologie/bayerns_schoenste_geotope/2/index.htm)

## Waldholz, Streu und Wiesenstandorte (D544)

| Datei unter `public/` | Rolle | Urheber | Lizenz | Quelle |
|---|---|---|---|---|
| `props/totholz_bruchstamm.glb` | Liegender Bruchstamm in Originalgröße, 760 Dreiecke | Jenelle van Heerden und Rico Cilliers | CC0 1.0 | Poly Haven [Dead Tree Trunk 02](https://polyhaven.com/a/dead_tree_trunk_02), Spielaufbereitung mit `tools/phprops.ts`. |
| `material/bruchstamm-farbe.webp` | Bruchstamm, Farbkarte | Jenelle van Heerden und Rico Cilliers | CC0 1.0 | Poly Haven [Dead Tree Trunk 02](https://polyhaven.com/a/dead_tree_trunk_02), Spielaufbereitung mit `tools/phprops.ts`. |
| `material/bruchstamm-normal.webp` | Bruchstamm, Normalenkarte | Jenelle van Heerden und Rico Cilliers | CC0 1.0 | Poly Haven [Dead Tree Trunk 02](https://polyhaven.com/a/dead_tree_trunk_02), Spielaufbereitung mit `tools/phprops.ts`. |
| `props/totholz_moderstamm.glb` | Liegender Moderstamm in Originalgröße, 758 Dreiecke | Rob Tuytel | CC0 1.0 | Poly Haven [Dead Tree Trunk](https://polyhaven.com/a/dead_tree_trunk), Spielaufbereitung mit `tools/phprops.ts`. |
| `material/moderholz-farbe.webp` | Moderstamm, Farbkarte | Rob Tuytel | CC0 1.0 | Poly Haven [Dead Tree Trunk](https://polyhaven.com/a/dead_tree_trunk), Spielaufbereitung mit `tools/phprops.ts`. |
| `material/moderholz-normal.webp` | Moderstamm, Normalenkarte | Rob Tuytel | CC0 1.0 | Poly Haven [Dead Tree Trunk](https://polyhaven.com/a/dead_tree_trunk), Spielaufbereitung mit `tools/phprops.ts`. |

Die Fotos aus den Östlichen Chiemgauer Alpen zeigen niedrigen Kalkmagerrasen, Borstgrasrasen und horstige Pfeifengraswiesen. Sie dienen als Formvorlage für den unten aufgeführten selbst gezeichneten Wiesenatlas. Das Foto aus dem Nationalpark Berchtesgaden zeigt liegende Stammstücke zwischen Laubstreu und lebenden Bäumen. Es dient als Vorlage für Platzierung und Bodenanschluss. Die Streuzweige und Blätter sind eigene Geometrie. [FFH-Managementplan, Bildtafel S. 8](https://www.regierung.oberbayern.bayern.de/mam/dokumente/bereich5/sg51/natura2000/mpl-entwuerfe/8241-372-401__f_%C3%B6chgalpen_handout_rt.pdf#page=8) · [Nationalparkzeitung 17, S. 8](https://www.nationalpark-berchtesgaden.bayern.de/service/publikationen/nationalparkzeitung/doc/npz_17.pdf#page=8)

## Regionale Laubsträucher (D543)

`public/material/strauchzweige.webp` enthält zwölf selbst gezeichnete Endtriebkarten von Gewöhnlicher Hasel (*Corylus avellana*), Rotem Hartriegel (*Cornus sanguinea*) und Echtem Faulbaum (*Frangula alnus*). Holz, Verzweigung, Blattspreite, Mittelrippe und Nebenadern werden mit festen Seeds in `tools/strauchatlas.py` erzeugt. Eigene Arbeit, CC0. Die Fotos dienten ausschließlich als Anschauungsmaterial. Die Unterschiede in Spreite und Blattstellung sowie der mehrstämmige Haselstock, die breit ausladenden Hartriegelruten und der lockere aufrechte Faulbaum folgen den fotografischen Artporträts der Bayerischen Landesanstalt für Landwirtschaft. [Fototafeln S. 6, 18 und 19](https://www.lfl.bayern.de/mam/cms07/publikationen/daten/informationen/heimische-gehoelze-unserer-kulturlandschaft_lfl-information.pdf)

Im Œntaler Bezugsrechteck wurde die Hasel am Mitterberg im Kirchbachtal beobachtet (30. Mai 2024). Roter Hartriegel ist rund zwei Kilometer östlich der Spielfeldkante belegt. Beide Arten stehen zudem auf der kommunalen Gehölzliste. [Hasel, Fundmeldung am Mitterberg](https://www.gbif.org/occurrence/5020736379) · [Roter Hartriegel, Fundmeldung vom 24. Mai 2022](https://www.gbif.org/occurrence/3955907515). Der FFH-Managementplan dokumentiert Faulbaum in der Strauchschicht der Moorwälder und den Bergkiefern-Moorwald bei Hochrunst. Die Spielinstanzen werden aus dem Biomraster, der Standortform und dem Seed abgeleitet. Die Artenliste ist regional belegt, die einzelnen Positionen sind modelliert. [Kiefersfelden, Gehölzliste S. 8](https://kiefersfelden.de/wp-content/uploads/2024/05/KIE210_20240408_14Aend_BP_Kieferer_Wiesen_Satzung_A4.pdf#page=8) · [FFH-Fachgrundlagen Moore um Raubling](https://www.lfu.bayern.de/natur/natura2000_managementplaene/8027_8672/doc/8138_372/texte/de8138372_t_fg_ffin_nfin.pdf)

## Siedlungsreste (D542)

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

## Modelle

| Datei | Rolle | Autor | Lizenz | Quelle |
|---|---|---|---|---|
| `material/heft-papier.webp`, `material/heft-blech.webp` | Papier und Blechrahmen des Hefts | ambientCG (Paper 003, Metal Plates 013), Bearbeitung BRACHLAND | CC0 | [ambientCG](https://ambientcg.com/view?id=Paper003) |
| `schrift/caveat-latin-500-normal.woff2` | Handschrift im Heft (Namen, Überschriften) | Impallari Type | OFL 1.1 | [Fontsource Caveat](https://fontsource.org/fonts/caveat) |
| `material/biberstein-farbe.webp`, `material/biberstein-normal.webp` | Gestein der Biberklause, Farbe und geschätzte Normale | Edelmauswaldgeist, Bearbeitung BRACHLAND | CC0 | [Biberklause Brannenburg 2](https://commons.wikimedia.org/wiki/File:Biberklause_Brannenburg_2.jpg), Ortsfoto der Nagelfluh |
| `spuerfuchs.glb` | Spürfuchs | Quaternius | CC0 | poly.pizza, Animated Animal Pack |
| `k7-wolf.glb` | K7-Wolf | Quaternius | CC0 | poly.pizza, Animated Animal Pack |
| `kampf/k7-wolf.glb` | K7-Wolf mit Rig für den Kampf (D172) | Quaternius | CC0 | dasselbe Modell, gebunden an Skelett und Clips der Quelle (Animated Animal Pack, „Wolf“: Idle, Walk, Gallop, Attack, HitReact, Death) mit `tools/kampftierbau.py` |
| `kampf/grathorn.glb` | Grathorn mit Rig für den Kampf (D172) | Quaternius | CC0 | dasselbe Modell, Skelett und Clips der Quelle (Animated Animal Pack, „Stag“: Idle, Walk, Gallop, Attack_Headbutt, HitReact, Death) |
| `kampf/spuerfuchs.glb` | Spürfuchs mit Rig für den Kampf (D173) | Quaternius | CC0 | dasselbe Modell, Skelett und Clips der Quelle (Animated Animal Pack, „Fox“: Idle, Walk, Gallop, Attack, HitReact links/rechts, Death), `tools/kampftierbau.py` |
| `kampf/nebelgams.glb` | Nebelgams mit Rig für den Kampf (D173) | Quaternius | CC0 | dasselbe Modell, Skelett und Clips der Quelle (Animated Animal Pack, „Deer“: Idle, Walk, Gallop, Attack_Headbutt, HitReact links/rechts, Death) |
| `kampf/grathorn-zb.glb` | Grathorn nach dem Zielbild (D576), befallen, nur mit `?tiere=zielbild` | Körper und Karten: eigene Arbeit (BRACHLAND, `tools/tierframe.py` → `tools/tierspiel.py`); Skelett und Clips: Quaternius | CC0 | Körper aus dem Zielbild gebacken (Farbe/Normal/Rauheit 1024², WebP), Skelett und sieben Clips aus `kampf/grathorn.glb` (Animated Animal Pack, „Stag“), Gelenke an die neue Anatomie gerückt, `tools/tierspiel_pack.ts` |
| `kampf/spuerfuchs-zb.glb` | Spürfuchs nach dem Zielbild (D576), befallen, nur mit `?tiere=zielbild` | Körper und Karten: eigene Arbeit (BRACHLAND, `tools/tierframe.py` → `tools/tierspiel.py`); Skelett und Clips: Quaternius | CC0 | wie Grathorn, Skelett und Clips aus `kampf/spuerfuchs.glb` („Fox“) |
| `kampf/wurzelkeiler-zb.glb` | Wurzelkeiler nach dem Zielbild (D591), befallen, nur mit `?tiere=zielbild` | Körper und Karten: eigene Arbeit (BRACHLAND, `tools/tierframe.py` → `tools/tierspiel.py`); Skelett und Clips: Quaternius | CC0 | Körper aus dem Zielbild gebacken; Skelett und sieben Clips aus `kampf/k7-wolf.glb` („Wolf“, Animated Animal Pack) — der Keiler hat kein eigenes Rig (A-64 (1)), Gelenke an die Anatomie des Keilers gerückt, `tools/tierspiel_pack.ts` |
| `kampf/waffen.glb` (alle Knoten: `Klinge`, `Klinge3`, `Axt`, `Axt3`, `Speer`, `Speer3` seit D421; `Hirschfaenger`, `Messer`, `Raeucherkanne` seit D414) | Waffenmodelle der Hauptfigur und der Gegner (D414, D421) | eigene Arbeit (BRACHLAND) | CC0 | aus Grundformen gebaut mit `tools/waffenmodelle.py`, in die Datei gelegt mit `tools/waffenmodelle_pack.mjs`; keine fremde Vorlage, keine Textur; D429: Axt als Zweihand-Fällaxt neu (Kopf 1,41 kg, Hickorystiel 0,68 kg, zwei Griffpunkte); D575: Formen nach dem Zielbild `tools/waffenframe.py` (`bau_*`, eigene Arbeit), mit Normalen und UV, Stoff aus den Karten `material/waffen-*.webp` (siehe dort); D595: Schliff, Axtkopf, Lederwicklungen als Band, Fasen neu gebaut (eigene Arbeit). Form- und Massreferenzen nur gemessen, nichts übernommen: Smithsonian 3D (3d-api.si.edu, CC0) am 06.12.2026 nach Axt, Schwert, Messer, Speer, Dolch, Beil durchsucht — keine passenden Scans (nur Statuen und Alltagsgerät; die Open-Access-API mit DEMO_KEY gab „OVER_RATE_LIMIT“, 3d.si.edu antwortete 403; ein Schlüssel verlangt eine Anmeldung, D454); stattdessen Masse aus Cleveland Museum of Art Open Access (CC0, ohne Konto): Hunting Sword 1916.1686 (Klinge 52,9 cm, Griff 11,6 cm), 1916.1492 (56,5 / 14 cm), 1916.1626 (Vorbild seit D575); Axtschliff nach *An Ax to Grind* (USDA Forest Service 1999, gemeinfrei) |
| `kampf/waffen-d421.glb` | D575: Stand der Waffenmodelle vor D575 (D421/D429, flach, ohne Karten) — nur mit `?waffen=d421` geladen, zum Vergleich | eigene Arbeit (BRACHLAND) | CC0 | unveränderte Kopie der `waffen.glb` vor D575 |
| `kampf/waffenteile.glb` (Knoten `Teil_axt_kopf_*`, `Teil_axt_schaft_*`, `Gestalt_axt_*`) | D596: Teilebibliothek — ein Modell je Waffenteil (vier Axtköpfe, zwei Stiele) und die Gestalten (Wicklung, Brand, Kerben, Hofzeichen, Schmiedmarke), zur Laufzeit zusammengesetzt (`src/kampf/teilwaffe.ts`) | eigene Arbeit (BRACHLAND) | CC0 | aus Grundformen gebaut mit `tools/teilmodelle.py` (Hilfen aus `tools/waffenmodelle.py`, Stoffe aus `tools/waffenstoffe.py`), gepackt mit `tools/teilmodelle_pack.mjs`; keine fremde Vorlage. Masse und Schwerpunkt je Teil gegen `content/waffenteile.json`; Dichten wie D595 (Stahl 7,85, Hickory 0,81, Esche 0,69 g/cm³ — Wood Handbook FPL-GTR-282, gemeinfrei, nur Zahlen); Kabelfarben braun/schwarz/grau nach DIN EN 60446 (nur die Farbfolge) **D599:** Bartaxt mit langem, geschwungenem Bart (Schneide 18 cm), Hammerfacetten 0,5–0,8 mm, neue Gestalt `beschlag` (Ziernägel Messing/Kupfer, Knoten `Gestalt_axt_beschlag_*`); Messing F0 (0,910 0,778 0,423) und Kupfer F0 (0,955 0,638 0,538) nach physicallybased.info, gealtert × 0,7. |
| `held/m-waldlaeufer.glb`, `held/m-bauer.glb`, `held/w-waldlaeufer.glb`, `held/w-bauer.glb` | Hauptfigur-Gestalten (D175) | Quaternius | CC0 | Universal Base Characters (Standard: Kopf/Augen/Brauen der Superhero-Körper, Frisuren „Rigged to Head Bone") + Modular Character Outfits – Fantasy (Standard: Ranger, Peasant), zusammengesetzt mit `tools/heldbau.py`, gepackt mit `tools/heldpack.ts` |
| `held/held-clips.glb` | Clips der Hauptfigur (D175, nur Knochen) | Quaternius | CC0 | Universal Animation Library 2 (Schwertkombos, Block, Rückstoss, Taumeln) und die Clips der alten Wanderin (Quaternius-Rig, eigene Waffenclips), übertragen mit `tools/heldbau.py` |
| `held/held-clips.glb` (Clips `Messer_*`, `Geraet_Blasebalg`; seit D429 `Axt_*`, `Axt_Hieb` statt `Axe_Overhead`) | Langes Messer und Räucherkanne (D414), Zweihand-Fällaxt (D429); D452: Körper von `Axt_Hieb`/`Axt_Schwer` von Hand nachgezogen nach Messwerten (Becken, Rumpfneigung, Zeiten) aus dem Commons-Video *Wood cleaving - 2016* (CC BY-SA 4.0, Jarek Tuszyński) — Zahlen als Vorlage, keine Pose übernommen | eigene Arbeit (BRACHLAND), Rig Quaternius | CC0 | Schlüsselbilder in `tools/waffenclips.py` auf der alten Wanderin (`public/figuren/wanderin.glb`), über die Weltformel auf die Hauptfigur mit `tools/clipnachbau.py`, eingefügt mit `tools/clipnachbau.mjs` D456: alle Clips aus Schlüsselbildern neu gebaut (eigene Arbeit, `tools/waffenclips.py`), dazu `Klinge_Hieb_A/B`, `Klinge_Schwer`, `Klinge_Lauf`, `Klinge_Block`, `Hirsch_*`, `Koerper_*` — Vorlagen: Fechtbücher (Liechtenauer/Ringeck, Meyer; gemeinfrei) und USDA *An Ax to Grind*; keine fremde Animation; 45 Clips, 1024 KB D460: Fortbewegung (`Koerper_Gang`, `_Laufschritt` = `Run`, `_Sprint`, `_Anlauf`, `_Abstoppen`, `_Wenden_*`, `_Kehrt_*`, `_Rolle` = `Roll`, `_Sprung_*`, `_Klettern`, `_Schwimmen`) und Trage-Huten (`Axt_Trage`, `Speer_Trage`, `Messer_Trage`) — eigene Arbeit, gerechnet in `tools/waffenclips.py` nach Kennwerten der Ganganalyse (Zahlen als Anker, keine fremde Animation); `Run_Paket`, `Roll_Paket` sind die umbenannten Paketclips (Quaternius, CC0); 68 Clips, 1339 KB |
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
| `bewohner/wirt.glb` | Der Wirt, Zielbild-Niveau (D577/D590, hinter `?bewohner=neu` bzw. `"an"` in `public/figuren/bewohner/register.json`) | MakeHuman-Team (Grundnetz, Makro-, Gesichts- und Zufallsziele, Rig-Gewichte, 2–3 gemischte Hautkarten, Augen, Brauen, Wimpern über MPFB 2.0.18, CC0); Hautrelief und Farbunruhe im Gesicht aus dem Kopfscan „Infinite, 3D Head Scan“ von Lee Perry-Smith (Infinite-Realities, CC BY 3.0, als Hochpass aufs Gesicht projiziert — die Form des Gesichts stammt nicht aus dem Scan); Stoffscans Poly Haven: colormass, Rico Cilliers u. a. (rough_linen, caban, poly_wool_herringbone, wool_boucle, brown_leather, fabric_leather_02, hessian_380); Skelett Quaternius (UE-Mannequin der Hauptfigur); Zusammenbau, Kleidung, Haar- und Bartkarten, Hornhaut, Tränenrand eigene Arbeit (BRACHLAND) | CC BY 3.0 (Scananteil), sonst CC0 | MakeHuman System Assets (static.makehumancommunity.org, CC0) und MPFB-Grundnetz (CC0; das Add-on selbst GPL-3, liegt nicht im Repo); Kopfscan aus dem three.js-Beispielordner (examples/models/gltf/LeePerrySmith, Lizenzdatei dort: CC BY 3.0, Infinite-Realities, „Based on a work at www.triplegangers.com“); polyhaven.com/a/rough_linen, /caban, /poly_wool_herringbone, /wool_boucle, /brown_leather, /fabric_leather_02, /hessian_380; gebaut mit tools/bewohnerbau.py (D590), gepackt mit tools/bewohnerpack.ts. Kein Gesicht einer echten Person nachgebaut, kein Einar, kein MetaHuman, nichts gekauft |
| `bewohner/alte.glb` | Die Alte am Zaun, Zielbild-Niveau (D577/D590, hinter `?bewohner=neu` bzw. `"an"` in `public/figuren/bewohner/register.json`) | MakeHuman-Team (Grundnetz, Makro-, Gesichts- und Zufallsziele, Rig-Gewichte, 2–3 gemischte Hautkarten, Augen, Brauen, Wimpern über MPFB 2.0.18, CC0); Hautrelief und Farbunruhe im Gesicht aus dem Kopfscan „Infinite, 3D Head Scan“ von Lee Perry-Smith (Infinite-Realities, CC BY 3.0, als Hochpass aufs Gesicht projiziert — die Form des Gesichts stammt nicht aus dem Scan); Stoffscans Poly Haven: colormass, Rico Cilliers u. a. (rough_linen, caban, poly_wool_herringbone, wool_boucle, brown_leather, fabric_leather_02, hessian_380); Skelett Quaternius (UE-Mannequin der Hauptfigur); Zusammenbau, Kleidung, Haar- und Bartkarten, Hornhaut, Tränenrand eigene Arbeit (BRACHLAND) | CC BY 3.0 (Scananteil), sonst CC0 | MakeHuman System Assets (static.makehumancommunity.org, CC0) und MPFB-Grundnetz (CC0; das Add-on selbst GPL-3, liegt nicht im Repo); Kopfscan aus dem three.js-Beispielordner (examples/models/gltf/LeePerrySmith, Lizenzdatei dort: CC BY 3.0, Infinite-Realities, „Based on a work at www.triplegangers.com“); polyhaven.com/a/rough_linen, /caban, /poly_wool_herringbone, /wool_boucle, /brown_leather, /fabric_leather_02, /hessian_380; gebaut mit tools/bewohnerbau.py (D590), gepackt mit tools/bewohnerpack.ts. Kein Gesicht einer echten Person nachgebaut, kein Einar, kein MetaHuman, nichts gekauft |
| `bewohner/bursche.glb` | Der Bursche, Zielbild-Niveau (D577/D590, hinter `?bewohner=neu` bzw. `"an"` in `public/figuren/bewohner/register.json`) | MakeHuman-Team (Grundnetz, Makro-, Gesichts- und Zufallsziele, Rig-Gewichte, 2–3 gemischte Hautkarten, Augen, Brauen, Wimpern über MPFB 2.0.18, CC0); Hautrelief und Farbunruhe im Gesicht aus dem Kopfscan „Infinite, 3D Head Scan“ von Lee Perry-Smith (Infinite-Realities, CC BY 3.0, als Hochpass aufs Gesicht projiziert — die Form des Gesichts stammt nicht aus dem Scan); Stoffscans Poly Haven: colormass, Rico Cilliers u. a. (rough_linen, caban, poly_wool_herringbone, wool_boucle, brown_leather, fabric_leather_02, hessian_380); Skelett Quaternius (UE-Mannequin der Hauptfigur); Zusammenbau, Kleidung, Haar- und Bartkarten, Hornhaut, Tränenrand eigene Arbeit (BRACHLAND) | CC BY 3.0 (Scananteil), sonst CC0 | MakeHuman System Assets (static.makehumancommunity.org, CC0) und MPFB-Grundnetz (CC0; das Add-on selbst GPL-3, liegt nicht im Repo); Kopfscan aus dem three.js-Beispielordner (examples/models/gltf/LeePerrySmith, Lizenzdatei dort: CC BY 3.0, Infinite-Realities, „Based on a work at www.triplegangers.com“); polyhaven.com/a/rough_linen, /caban, /poly_wool_herringbone, /wool_boucle, /brown_leather, /fabric_leather_02, /hessian_380; gebaut mit tools/bewohnerbau.py (D590), gepackt mit tools/bewohnerpack.ts. Kein Gesicht einer echten Person nachgebaut, kein Einar, kein MetaHuman, nichts gekauft |
| `bewohner/foerster.glb` | Der Förster, Zielbild-Niveau (D577/D590, hinter `?bewohner=neu` bzw. `"an"` in `public/figuren/bewohner/register.json`) | MakeHuman-Team (Grundnetz, Makro-, Gesichts- und Zufallsziele, Rig-Gewichte, 2–3 gemischte Hautkarten, Augen, Brauen, Wimpern über MPFB 2.0.18, CC0); Hautrelief und Farbunruhe im Gesicht aus dem Kopfscan „Infinite, 3D Head Scan“ von Lee Perry-Smith (Infinite-Realities, CC BY 3.0, als Hochpass aufs Gesicht projiziert — die Form des Gesichts stammt nicht aus dem Scan); Stoffscans Poly Haven: colormass, Rico Cilliers u. a. (rough_linen, caban, poly_wool_herringbone, wool_boucle, brown_leather, fabric_leather_02, hessian_380); Skelett Quaternius (UE-Mannequin der Hauptfigur); Zusammenbau, Kleidung, Haar- und Bartkarten, Hornhaut, Tränenrand eigene Arbeit (BRACHLAND) | CC BY 3.0 (Scananteil), sonst CC0 | MakeHuman System Assets (static.makehumancommunity.org, CC0) und MPFB-Grundnetz (CC0; das Add-on selbst GPL-3, liegt nicht im Repo); Kopfscan aus dem three.js-Beispielordner (examples/models/gltf/LeePerrySmith, Lizenzdatei dort: CC BY 3.0, Infinite-Realities, „Based on a work at www.triplegangers.com“); polyhaven.com/a/rough_linen, /caban, /poly_wool_herringbone, /wool_boucle, /brown_leather, /fabric_leather_02, /hessian_380; gebaut mit tools/bewohnerbau.py (D590), gepackt mit tools/bewohnerpack.ts. Kein Gesicht einer echten Person nachgebaut, kein Einar, kein MetaHuman, nichts gekauft |
| `bewohner/magd.glb` | Die Magd vom Unterhof, Zielbild-Niveau (D577/D590, hinter `?bewohner=neu` bzw. `"an"` in `public/figuren/bewohner/register.json`) | MakeHuman-Team (Grundnetz, Makro-, Gesichts- und Zufallsziele, Rig-Gewichte, 2–3 gemischte Hautkarten, Augen, Brauen, Wimpern über MPFB 2.0.18, CC0); Hautrelief und Farbunruhe im Gesicht aus dem Kopfscan „Infinite, 3D Head Scan“ von Lee Perry-Smith (Infinite-Realities, CC BY 3.0, als Hochpass aufs Gesicht projiziert — die Form des Gesichts stammt nicht aus dem Scan); Stoffscans Poly Haven: colormass, Rico Cilliers u. a. (rough_linen, caban, poly_wool_herringbone, wool_boucle, brown_leather, fabric_leather_02, hessian_380); Skelett Quaternius (UE-Mannequin der Hauptfigur); Zusammenbau, Kleidung, Haar- und Bartkarten, Hornhaut, Tränenrand eigene Arbeit (BRACHLAND) | CC BY 3.0 (Scananteil), sonst CC0 | MakeHuman System Assets (static.makehumancommunity.org, CC0) und MPFB-Grundnetz (CC0; das Add-on selbst GPL-3, liegt nicht im Repo); Kopfscan aus dem three.js-Beispielordner (examples/models/gltf/LeePerrySmith, Lizenzdatei dort: CC BY 3.0, Infinite-Realities, „Based on a work at www.triplegangers.com“); polyhaven.com/a/rough_linen, /caban, /poly_wool_herringbone, /wool_boucle, /brown_leather, /fabric_leather_02, /hessian_380; gebaut mit tools/bewohnerbau.py (D590), gepackt mit tools/bewohnerpack.ts. Kein Gesicht einer echten Person nachgebaut, kein Einar, kein MetaHuman, nichts gekauft |
| `bewohner/werkfrau.glb` | Die Frau am Werkstor (Schmiedin), Zielbild-Niveau (D577/D590, hinter `?bewohner=neu` bzw. `"an"` in `public/figuren/bewohner/register.json`) | MakeHuman-Team (Grundnetz, Makro-, Gesichts- und Zufallsziele, Rig-Gewichte, 2–3 gemischte Hautkarten, Augen, Brauen, Wimpern über MPFB 2.0.18, CC0); Hautrelief und Farbunruhe im Gesicht aus dem Kopfscan „Infinite, 3D Head Scan“ von Lee Perry-Smith (Infinite-Realities, CC BY 3.0, als Hochpass aufs Gesicht projiziert — die Form des Gesichts stammt nicht aus dem Scan); Stoffscans Poly Haven: colormass, Rico Cilliers u. a. (rough_linen, caban, poly_wool_herringbone, wool_boucle, brown_leather, fabric_leather_02, hessian_380); Skelett Quaternius (UE-Mannequin der Hauptfigur); Zusammenbau, Kleidung, Haar- und Bartkarten, Hornhaut, Tränenrand eigene Arbeit (BRACHLAND) | CC BY 3.0 (Scananteil), sonst CC0 | MakeHuman System Assets (static.makehumancommunity.org, CC0) und MPFB-Grundnetz (CC0; das Add-on selbst GPL-3, liegt nicht im Repo); Kopfscan aus dem three.js-Beispielordner (examples/models/gltf/LeePerrySmith, Lizenzdatei dort: CC BY 3.0, Infinite-Realities, „Based on a work at www.triplegangers.com“); polyhaven.com/a/rough_linen, /caban, /poly_wool_herringbone, /wool_boucle, /brown_leather, /fabric_leather_02, /hessian_380; gebaut mit tools/bewohnerbau.py (D590), gepackt mit tools/bewohnerpack.ts. Kein Gesicht einer echten Person nachgebaut, kein Einar, kein MetaHuman, nichts gekauft |
| `bewohner/baeuerin.glb` | Tremmel, Hofbesitzerin, Zielbild-Niveau (D577/D590, hinter `?bewohner=neu` bzw. `"an"` in `public/figuren/bewohner/register.json`) | MakeHuman-Team (Grundnetz, Makro-, Gesichts- und Zufallsziele, Rig-Gewichte, 2–3 gemischte Hautkarten, Augen, Brauen, Wimpern über MPFB 2.0.18, CC0); Hautrelief und Farbunruhe im Gesicht aus dem Kopfscan „Infinite, 3D Head Scan“ von Lee Perry-Smith (Infinite-Realities, CC BY 3.0, als Hochpass aufs Gesicht projiziert — die Form des Gesichts stammt nicht aus dem Scan); Stoffscans Poly Haven: colormass, Rico Cilliers u. a. (rough_linen, caban, poly_wool_herringbone, wool_boucle, brown_leather, fabric_leather_02, hessian_380); Skelett Quaternius (UE-Mannequin der Hauptfigur); Zusammenbau, Kleidung, Haar- und Bartkarten, Hornhaut, Tränenrand eigene Arbeit (BRACHLAND) | CC BY 3.0 (Scananteil), sonst CC0 | MakeHuman System Assets (static.makehumancommunity.org, CC0) und MPFB-Grundnetz (CC0; das Add-on selbst GPL-3, liegt nicht im Repo); Kopfscan aus dem three.js-Beispielordner (examples/models/gltf/LeePerrySmith, Lizenzdatei dort: CC BY 3.0, Infinite-Realities, „Based on a work at www.triplegangers.com“); polyhaven.com/a/rough_linen, /caban, /poly_wool_herringbone, /wool_boucle, /brown_leather, /fabric_leather_02, /hessian_380; gebaut mit tools/bewohnerbau.py (D590), gepackt mit tools/bewohnerpack.ts. Kein Gesicht einer echten Person nachgebaut, kein Einar, kein MetaHuman, nichts gekauft |
| `bewohner/arbeiter.glb` | Der Arbeiter (Steinbruch/Torf), Zielbild-Niveau (D577/D590, hinter `?bewohner=neu` bzw. `"an"` in `public/figuren/bewohner/register.json`) | MakeHuman-Team (Grundnetz, Makro-, Gesichts- und Zufallsziele, Rig-Gewichte, 2–3 gemischte Hautkarten, Augen, Brauen, Wimpern über MPFB 2.0.18, CC0); Hautrelief und Farbunruhe im Gesicht aus dem Kopfscan „Infinite, 3D Head Scan“ von Lee Perry-Smith (Infinite-Realities, CC BY 3.0, als Hochpass aufs Gesicht projiziert — die Form des Gesichts stammt nicht aus dem Scan); Stoffscans Poly Haven: colormass, Rico Cilliers u. a. (rough_linen, caban, poly_wool_herringbone, wool_boucle, brown_leather, fabric_leather_02, hessian_380); Skelett Quaternius (UE-Mannequin der Hauptfigur); Zusammenbau, Kleidung, Haar- und Bartkarten, Hornhaut, Tränenrand eigene Arbeit (BRACHLAND) | CC BY 3.0 (Scananteil), sonst CC0 | MakeHuman System Assets (static.makehumancommunity.org, CC0) und MPFB-Grundnetz (CC0; das Add-on selbst GPL-3, liegt nicht im Repo); Kopfscan aus dem three.js-Beispielordner (examples/models/gltf/LeePerrySmith, Lizenzdatei dort: CC BY 3.0, Infinite-Realities, „Based on a work at www.triplegangers.com“); polyhaven.com/a/rough_linen, /caban, /poly_wool_herringbone, /wool_boucle, /brown_leather, /fabric_leather_02, /hessian_380; gebaut mit tools/bewohnerbau.py (D590), gepackt mit tools/bewohnerpack.ts. Kein Gesicht einer echten Person nachgebaut, kein Einar, kein MetaHuman, nichts gekauft |
| `material/haut-poren.webp` | Porenkachel der Bewohnerhaut (D590), Normalenkarte 256², ~29 KB, im Spiel über die gebackene Normale gelegt (`src/spieler/hautmaterial.ts`) | Lee Perry-Smith / Infinite-Realities (nach einem Werk auf triplegangers.com) | CC BY 3.0 | Verschiebungskarte des Kopfscans „Infinite, 3D Head Scan“ (three.js-Beispielordner examples/models/gltf/LeePerrySmith), Wangenstück als Hochpass, kachelbar gemacht und zur Normalen gerechnet mit tools/hautporen.py |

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
| fels-farbe.webp, fels-normal.webp | Fels an steilen Hängen, triplanar | Rob Tuytel | CC0-1.0 | Poly Haven `mossy_rock` (3 × 3 m) |
| rinde-farbe.webp | Rinde der Blender-Bäume (D224), nur Farbe + Höhe, Relief im Shader | Dimitrios Savva | CC0-1.0 | Poly Haven `knotted_pine_bark` (1,7 × 1,7 m), Lizenz geprüft 15.10.2026 |
| rinde-buche-farbe.webp, rinde-buche-normal.webp | Buchenrinde (D364): Albedo + Höhe (A), Normale OpenGL + Rauheit (A), 1024 × 2048; Farbe um 45 % entsättigt und leicht kühler (Rotbuche silbergrau), `tools/baumkarten_pack.py` | Charlotte Baglioni | CC0-1.0 | Poly Haven [`chinese_hackberry_bark`](https://polyhaven.com/a/chinese_hackberry_bark) (1,8 × 3,6 m), 2K-JPG, Lizenz geprüft 21.11.2026 |
| rinde-fichte-farbe.webp, rinde-fichte-normal.webp | Fichtenrinde (D364): Albedo + Höhe (A), Normale OpenGL + Rauheit (A), 1024²; unverändert, `tools/baumkarten_pack.py` | Dimitrios Savva | CC0-1.0 | Poly Haven [`pine_bark`](https://polyhaven.com/a/pine_bark) (2 × 2 m), 2K-JPG, Lizenz geprüft 21.11.2026 |
| baum-buche-0-fern-farbe.webp, baum-buche-0-fern-normal.webp, baum-buche-1-fern-farbe.webp, baum-buche-1-fern-normal.webp, baum-buche-2-fern-farbe.webp, baum-buche-2-fern-normal.webp, baum-buche-3-fern-farbe.webp, baum-buche-3-fern-normal.webp, baum-fichte-0-fern-farbe.webp, baum-fichte-0-fern-normal.webp, baum-fichte-1-fern-farbe.webp, baum-fichte-1-fern-normal.webp, baum-fichte-2-fern-farbe.webp, baum-fichte-2-fern-normal.webp, baum-fichte-3-fern-farbe.webp, baum-fichte-3-fern-normal.webp | Baum-Impostoren (D367): je Baum acht orthografische Ansichten 256 × 512 als Atlas 2048 × 512, Farbe + Deckung bzw. Objektnormale; gerendert aus den eigenen Blender-Bäumen (`tools/baumbau.py`), Holz mit den beiden Rinden-Scans oben | eigene Arbeit (Rinde: Charlotte Baglioni, Dimitrios Savva) | CC0-1.0 | `tools/baumbau.py` + `tools/baumkarten_pack.py`, 21.11.2026 |
| latschenzweige.webp | 16 eigene Bergkieferntriebe mit Nadelpaaren für den Moorwald, visuelle Referenz [Naturhistorisches Museum Wien](https://flora.nhm-wien.ac.at/Seiten-Arten/Pinus-mugo.htm). | BRACHLAND | CC0-1.0 | `tools/latschenzweige.py` |
| wald-fichtentrieb.webp | 16 prozedural gezeichnete Fichten-Endtriebe mit verzweigten Kurztrieben und einzelnen Nadeln. | BRACHLAND | CC0-1.0 | `tools/fichtentriebe.py` |
| baum-jungfichte-0-fern-farbe.webp, baum-jungfichte-0-fern-normal.webp, baum-jungbuche-0-fern-farbe.webp, baum-jungbuche-0-fern-normal.webp, baum-moorbirke-0-fern-farbe.webp, baum-moorbirke-0-fern-normal.webp, baum-jungmoorbirke-0-fern-farbe.webp, baum-jungmoorbirke-0-fern-normal.webp, baum-weisstanne-0-fern-farbe.webp, baum-weisstanne-0-fern-normal.webp, baum-jungweisstanne-0-fern-farbe.webp, baum-jungweisstanne-0-fern-normal.webp | Durchbrochene Kronen der separat gebauten Alters- und Standortformen, acht Ansichten. | BRACHLAND, Rinde und Laub aus den hier einzeln aufgeführten CC0-Quellen | CC0-1.0 | `tools/baumbau.py`, `tools/baumkarten_pack.py` |
| ez-nadel-cc0-v5.webp | EZ-Tree-Nadelkarte: Ausschnitt aus Farb- und Alphakarte, 512², mit eigener Randmaske | Rob Tuytel, Rico Cilliers | CC0-1.0 | Poly Haven [`pine_tree_01`](https://polyhaven.com/a/pine_tree_01), offizielle `twig_diff`/`twig_alpha` 1K-Modelltexturen; erzeugt mit `tools/eztexturen.mjs`, geprüft 08.11.2026 |
| ez-laub-cc0-v5.webp | EZ-Tree-Laubkarte: Ausschnitt aus Farb- und Alphakarte, 512², mit eigener Randmaske | Rico Cilliers | CC0-1.0 | Poly Haven [`tree_small_02`](https://polyhaven.com/a/tree_small_02), offizielle `leaves_diff`/`leaves_alpha` 1K-Modelltexturen; erzeugt mit `tools/eztexturen.mjs`, geprüft 08.11.2026 |
| farn-farbe.webp, farn-normal.webp, ../props/farn_scan_a–d.glb | Scan-Farne (D229): vier Varianten, Modulation + Alpha, Normale; ×1,6 skaliert, Windgewicht ergänzt (`tools/farnscan.ts`) | Rob Tuytel (Scan), Rico Cilliers (Modell) | CC0-1.0 | Poly Haven Modell `fern_02`, 1K-glTF, Lizenz geprüft 17.10.2026 |
| fels-moos-1-farbe.webp, fels-moos-1-normal.webp, ../props/findling_scan_d–f.glb | Bemooste Findlinge (D230), reduziert auf 2.200–2.400 Dreiecke | Kless Gyzen | CC0-1.0 | Poly Haven Modell `rock_moss_set_01`, 1K-glTF, Lizenz geprüft 17.10.2026 |
| fels-moos-2-farbe.webp, fels-moos-2-normal.webp, ../props/findling_scan_a–c.glb | Bemooste Findlinge (D230), reduziert auf 1.500–1.800 Dreiecke | Kless Gyzen | CC0-1.0 | Poly Haven Modell `rock_moss_set_02`, 1K-glTF, Lizenz geprüft 17.10.2026 |
| stumpf-1-farbe.webp, stumpf-1-normal.webp, ../props/totholz_scan_stumpf.glb | Baumstumpf (D230), 41.046 → 2.400 Dreiecke | Rob Tuytel | CC0-1.0 | Poly Haven Modell `tree_stump_01`, Lizenz geprüft 17.10.2026 |
| stumpf-2-farbe.webp, stumpf-2-normal.webp, ../props/totholz_scan_dick.glb | Baumstumpf (D230), 62.345 → 2.399 Dreiecke | Rob Tuytel | CC0-1.0 | Poly Haven Modell `tree_stump_02`, Lizenz geprüft 17.10.2026 |
| ast-farbe.webp, ast-normal.webp, ../props/totholz_scan_ast.glb, ../props/totholz_scan_zweig.glb | Liegende Äste (D230) | Rico Cilliers | CC0-1.0 | Poly Haven Modell `dry_branches_medium_01`, Lizenz geprüft 17.10.2026 |
| wurzelstock-farbe.webp, wurzelstock-normal.webp, ../props/totholz_scan_wurzelstock.glb | Wurzelstock (D233), 225.261 → 2.389 Dreiecke | Jenelle van Heerden, Rico Cilliers | CC0-1.0 | Poly Haven Modell `root_cluster_01`, Lizenz geprüft 17.10.2026 |
| wurzelstrang-farbe.webp, wurzelstrang-normal.webp, ../props/totholz_scan_wurzelstrang.glb | Wurzelstrang (D233), 213.939 → 2.400 Dreiecke | Jenelle van Heerden | CC0-1.0 | Poly Haven Modell `root_cluster_02` (Teil `_a`), Lizenz geprüft 17.10.2026 |
| wurzel-einzel-farbe.webp, wurzel-einzel-normal.webp, ../props/totholz_scan_wurzel_einzel.glb | Einzelwurzel (D233), 61.027 → 1.799 Dreiecke | Jenelle van Heerden | CC0-1.0 | Poly Haven Modell `single_root`, Lizenz geprüft 17.10.2026 |
| gras-horste.webp, gras-horste.json | Foto-Büschel und -Kräuter für den Grasteppich (D272, `?gras=3`): 22 Kacheln à 384² (7 grün, 5 trocken, 4 Kraut, 3 Blüten, 3 Halme mit Samenständen), Alpha aus der Silhouette, Farbe unter dem Rand nach aussen gefüllt; je Kachel Rechteck und Kantenlänge in Metern in der JSON. Gerendert, nicht fotografiert: jedes Scan-Netz seitlich orthografisch (`tools/grashorste/bake.mjs`, `pack.py`) | Rob Tuytel (Foto), Rico Cilliers (Modell), Jenelle van Heerden und weitere laut Poly-Haven-Seite des jeweiligen Assets | CC0-1.0 | Poly Haven [`grass_medium_01`](https://polyhaven.com/a/grass_medium_01) (Kacheln 0, 1, 2, 3, 4, 5, 6, 7, 9, 10), [`grass_medium_02`](https://polyhaven.com/a/grass_medium_02) (0–4), [`weed_plant_02`](https://polyhaven.com/a/weed_plant_02) (0, 1), [`nettle_plant`](https://polyhaven.com/a/nettle_plant) (4), [`shrub_sorrel_01`](https://polyhaven.com/a/shrub_sorrel_01) (4), [`dandelion_01`](https://polyhaven.com/a/dandelion_01) (0, 1), [`periwinkle_plant`](https://polyhaven.com/a/periwinkle_plant) (0); 2K-glTF, Lizenz geprüft 13.11.2026 (<https://polyhaven.com/license>, CC0). Autoren der vier neuen Assets: UNKLAR, nicht einzeln nachgesehen — CC0 verlangt keine Nennung |
| laub-bueschel.webp | Laubbüschel für die Laubkarten (D282, `?laub=2`): 16 Kacheln à 512², je ein 1-m-Ausschnitt der Aussenkrone, Alpha aus der Silhouette, Farbe unter dem Rand gefüllt und je Kanal auf das Mittel von `ez-laub-cc0-v5.webp` gebracht. Gerendert, nicht fotografiert: echte Blattgeometrie der Modelle orthografisch mit Tiefenabdunklung (`tools/laubbueschel/bake.mjs`, `pack.py`) | Rico Cilliers (`tree_small_02`), Rob Tuytel + Rico Cilliers (`island_tree_02`) | CC0-1.0 | Poly Haven [`tree_small_02`](https://polyhaven.com/a/tree_small_02) (12 Kacheln), [`island_tree_02`](https://polyhaven.com/a/island_tree_02) (4 Kacheln), glTF 1K, geprüft 14.11.2026 |
| nadel-bueschel.webp | Nadelbüschel für die Nadelkarten (D282, `?laub=2`): 16 Kacheln à 512², je ein 0,8-m-Ausschnitt der Aussenkrone, Alpha aus der Silhouette, Farbe unter dem Rand gefüllt und je Kanal auf das Mittel von `ez-nadel-cc0-v5.webp` gebracht. Gerendert: echte Nadelgeometrie orthografisch mit Tiefenabdunklung (`tools/laubbueschel/bake.mjs`, `pack.py nadel`) | Rob Tuytel (Foto), Rico Cilliers (Modell) | CC0-1.0 | Poly Haven [`pine_sapling_small`](https://polyhaven.com/a/pine_sapling_small) (12 Kacheln), [`fir_sapling`](https://polyhaven.com/a/fir_sapling) (4 Kacheln), glTF 1K, geprüft 14.11.2026 |
| weide-bueschel.webp | Weidenruten für die Hängekarten der Weide (D283, `?laub=2`): 16 Kacheln à 256 × 768 (0,3 × 0,9 m), lanzettliche Blätter mit silbriger Unterseite an gebogenen Ruten, Farbe je Kanal auf das Mittel von `ez-laub-cc0-v5.webp` gebracht | eigene Arbeit | CC0 | prozedural mit `tools/laubbueschel/weide.html` gerendert (`bake.mjs weide`, `pack.py weide`); kein Fremdmodell, keine Fremdtextur |
| hof-scans.webp, hof-scans-nor.webp, hof-scans-arm.webp, hof-scans.json | D298: Original-sRGB-Albedo, OpenGL-Normalen, AO/Rauheit; 2×2-Atlas mit 1008² Innenfläche und 8px Rand je1024²-Kachel; `tools/hofscans.mjs`, Quellen/Hashes in JSON | siehe Quelle | CC0-1.0 | Poly Haven [plastered_wall_03](https://polyhaven.com/a/plastered_wall_03), [weathered_planks](https://polyhaven.com/a/weathered_planks), grey_roof_tiles und old_stone_wall. Autoren Rob Tuytel, Dario Barresi/Dimitrios Savva, Charlotte Baglioni. [Lizenz](https://polyhaven.com/license), geprüft 17.11.2026 |
| hof-kies-farbe.webp, hof-kies-normal.webp, hof-kies-arm.webp, hof-kies.json | D298 Endfassung: heller Kies, originaler Farbraum, 1024²; `tools/hofscans.mjs kies` | Jenelle van Heerden, Dimitrios Savva | CC0-1.0 | Poly Haven [gravel_floor_02](https://polyhaven.com/a/gravel_floor_02), 2m; [Lizenz](https://polyhaven.com/license), geprüft 17.11.2026 |
| hof-boden-farbe.webp, hof-boden-normal.webp, hof-boden-arm.webp | D298 Erstversuch roter Erdboden (Endfassung ungenutzt, kein Precache), originaler Farbraum, 1024²; `tools/hofscans.mjs` | Amal Kumar | CC0-1.0 | Poly Haven [gravel_road](https://polyhaven.com/a/gravel_road), 2m Wiederholung; [Lizenz](https://polyhaven.com/license), geprüft 17.11.2026 |
| hof-fels-moos-1-farbe.webp, hof-fels-moos-1-normal.webp, hof-fels-moos-1-arm.webp, hof-fels-moos-2-farbe.webp, hof-fels-moos-2-normal.webp, hof-fels-moos-2-arm.webp, hof-props.json | D298 Originalkarten für bestehende Scanstein-UV; neue Normalen nur Quellenbeleg, Laufzeit nutzt bestehende Normalen; 1024²; `tools/hofscans.mjs props`, Quellen/Hashes in JSON | Kless Gyzen | CC0-1.0 | Poly Haven [rock_moss_set_01](https://polyhaven.com/a/rock_moss_set_01) und [rock_moss_set_02](https://polyhaven.com/a/rock_moss_set_02); [Lizenz](https://polyhaven.com/license), geprüft 17.11.2026 |
| hof-farn-farbe.webp, hof-farn-normal.webp, hof-farn-arm.webp | D298 Originalfarben für bestehende Pflanzen-UV (die Gras-Sätze `hof-gras-*` mit den Grasbüschel-Props in D366 entfernt); neue Normalen nur Quellenbeleg, Laufzeit nutzt bestehende Normalen; Alpha pixelgenau aus Quelle erhalten, 1024²; `tools/hofscans.mjs props` | Rob Tuytel (Farnscan), Rico Cilliers (Modelle) | CC0-1.0 | Poly Haven [fern_02](https://polyhaven.com/a/fern_02); [Lizenz](https://polyhaven.com/license), geprüft 17.11.2026 |
| haus-werkstoff.webp | Helligkeit, Normalen XY, Rauheit für verwittertes Bauholz und Sichtbeton, mit `tools/holzbeton.py` aus [Rough Wood](https://polyhaven.com/a/rough_wood) und [Concrete Layers](https://polyhaven.com/a/concrete_layers) in einem linearen RGBA-Atlas verpackt. | Poly Haven | CC0-1.0 | Ränder, Balkenform und Alterung sind eigene Spielgeometrie. |
| haus-scans.webp, haus-scans-nor.webp, haus-scans.json | Hausscans (D284, `?haus=1`/`?echt=1`): 2 × 2-Atlas 512² je Kachel, Farbe als Modulation (je Kanal durch das Mittel geteilt, Mittel 0,5), Normale OpenGL; erzeugt mit `tools/hausscans.py` | siehe Quelle | CC0-1.0 | Poly Haven [`grey_plaster_02`](https://polyhaven.com/a/grey_plaster_02) (putz, 1.0 m, Rob Tuytel), [`old_planks_02`](https://polyhaven.com/a/old_planks_02) (schalung, 2.0 m, Rob Tuytel), [`grey_roof_tiles`](https://polyhaven.com/a/grey_roof_tiles) (dach, 3.0 m, Rob Tuytel), [`old_stone_wall`](https://polyhaven.com/a/old_stone_wall) (sockel, 2.0 m, Charlotte Baglioni), Texturen 1K, geprüft 14.11.2026 |
| haus-scans-hoehe.webp, hof-scans-hoehe.webp, hof-ziel-hoehe.webp, hoehe.json | D365: Höhenkarten für Parallax Occlusion Mapping an den Hauswänden (`src/world/hauspom.ts`), Graustufen, Weiß = oben, je Kachel auf 1.–99. Perzentil gestreckt, Layout wie die zugehörigen Farb-/Normalatlanten in halber Auflösung (512², 1024², 640²); erzeugt mit `tools/hoehenkarten.py`, Belege (URL, Bytes, SHA-256) in `hoehe.json` | siehe Quelle | CC0-1.0 | Poly-Haven-Displacement (1k PNG) derselben Scans wie `haus-scans` ([`grey_plaster_02`](https://polyhaven.com/a/grey_plaster_02), [`old_planks_02`](https://polyhaven.com/a/old_planks_02), [`grey_roof_tiles`](https://polyhaven.com/a/grey_roof_tiles), [`old_stone_wall`](https://polyhaven.com/a/old_stone_wall)) und `hof-scans` ([`plastered_wall_03`](https://polyhaven.com/a/plastered_wall_03), [`weathered_planks`](https://polyhaven.com/a/weathered_planks), `grey_roof_tiles`, `old_stone_wall`); [Lizenz](https://polyhaven.com/license), geprüft 21.11.2026. `hof-ziel-hoehe.webp` projektintern aus der Helligkeit von `hof-ziel-farbe.webp` (Hochpass), wie `hof-ziel-normal.webp` |
| asphalt-korn.webp | Zweimeter-Scan von gebrauchtem Asphalt. Kornhelligkeit, Porenschatten, Rauheit und Höhe in einer kachelbaren 1K-Datenkarte. Gepackt mit `tools/asphaltkorn.py`. | Amal Kumar | CC0-1.0 | Poly Haven [Worn Asphalt](https://polyhaven.com/a/worn_asphalt) aus demselben Scan wie die vorhandene Wegenormalenkarte. |
| weg-scans.webp, weg-scans-nor.webp, weg-scans.json | Wegscans (D285, `?belag=1`/`?echt=1`): 2 × 2-Atlas 512² je Kachel, Farbe als Modulation; erzeugt mit `tools/hausscans.py weg` | siehe Quelle | CC0-1.0 | Poly Haven [`worn_asphalt`](https://polyhaven.com/a/worn_asphalt) (asphalt, 2.0 m, Amal Kumar), [`gravel_road`](https://polyhaven.com/a/gravel_road) (schotter, 2.0 m, Amal Kumar), [`stony_dirt_path`](https://polyhaven.com/a/stony_dirt_path) (erdpfad, 2.17 m, eye-candy.xyz), [`grass_path_2`](https://polyhaven.com/a/grass_path_2) (graspfad, 1.0 m, Rob Tuytel), Texturen 1K, geprüft 15.11.2026 |
| wurzel-a-farbe.webp, wurzel-a-normal.webp, wurzel-b-farbe.webp, wurzel-b-normal.webp, ../props/totholz_scan_wurzel.glb, ../props/totholz_scan_wurzel2.glb | Wurzelteller (D230), je ~81k → 2.400 Dreiecke | Rob Tuytel | CC0-1.0 | Poly Haven Modell `pine_roots`, Lizenz geprüft 17.10.2026 |

Für die Form der behauenen Balken, die Stirnrisse und die unterschiedlich bewitterten Brettflächen dienten zwei Glentleitner Häuser als Sichtvorlagen. [Hanndlkaser von der Duslaualm](https://www.glentleiten.de/sammlung-haeuser/hanndlkaser-von-der-duslaualm/) · [Schiebl-Hof aus Tyrlbrunn](https://www.glentleiten.de/sammlung-haeuser/wohnhaus-eines-vierseithofs-aus-tyrlbrunn-schiebl-hof/). Bei den Betonflächen orientieren sich Ausblühung, Wasserläufer und Kantenabbruch an den Fotos einer Wehrprüfung am unteren Inn. [Bauwerksprüfung am Wehr Egglfing-Obernberg, S. 55](https://www.landkreis-passau.de/media/12802/11_geo_5_3_2__41_wehr-bauwerkspruefung_2017.pdf#page=55)

Bis D222 lagen hier zwei Detailnormalen aus npm `@pmndrs/assets` 1.7.0 (`normals/0005`, `0015`,
Poimandres, CC0-1.0); D223 hat sie ersetzt.

### Waffenstoff (D575)

| Datei | Zweck | Urheber | Lizenz | Weg |
|---|---|---|---|---|
| `material/waffen-farbe.webp`, `material/waffen-normal.webp`, `material/waffen-orm.webp` | Gemeinsame Karte (1024²) aller Waffenmodelle in `figuren/kampf/waffen.glb`: Farbe (sRGB), Normal (Tangentenraum, OpenGL), ORM (R = 1, G = Rauheit, B = Metall) | eigene Arbeit (BRACHLAND) | CC0 | prozedurale Materialien aus `tools/waffenframe.py` (Runde 2, D477: Stahl mit Zunder, Anschliff, Riefen, Scharten, Flugrost; Holz mit Jahrringen und Handglanz; Leder, Messing, Horn) in Blender/Cycles auf die UV der Spielmodelle gebacken (`tools/waffenmodelle.py`, 2048², 8 Strahlen je Pixel), verkleinert und als WebP gepackt mit `tools/waffenmodelle_pack.mjs`; kein Foto, kein Scan. D595: Stoffe aus `tools/waffenstoffe.py` (eigene Arbeit), vom Hochnetz gebacken; Zahlenwerte aus physicallybased.info (CC0: Iron, Brass, Stainless Steel, Bone, Charcoal), Dzurenda 2023 (Forests 14(6) 1103, Buche L\*a\*b\*) und Vidholdová & Hýrošová 2025 (Acta Fac. Xylologiae 67(1) 5–12, Esche/Buche nach 200 °C) — nur Zahlen, keine Bilder |
| `material/waffenteile-axt-farbe.webp`, `material/waffenteile-axt-normal.webp`, `material/waffenteile-axt-orm.webp`, `material/waffenteile-axt-maske.webp` | D596: ein Atlas (1024², Maske 512²) für alle Teile in `figuren/kampf/waffenteile.glb`: Farbe, Normal (OpenGL), ORM wie `waffen-*`; Maske R = Nähe zur Schneide, G = Fleckfeld (nur Stahl), B = Rost/Zunder — trägt Material und Härtung zur Laufzeit (rein optisch) | eigene Arbeit (BRACHLAND); **seit D598 mit Struktur aus CC0-Scans** (s. u.) | CC0 | in Blender/Cycles vom Hochnetz gebacken (`tools/teilmodelle.py`, 2048², 8 Strahlen; seit D598 Hammerfacetten als Hochnetz-Geometrie, Fasen 0,5 mm), als WebP gepackt mit `tools/teilmodelle_pack.mjs` (**D598: 2048², Maske 1024²**, vorher 1024²/512²). Zahlen: Eisen F0 und Holzkohle aus physicallybased.info (CC0), Anlassfarben nach der gängigen Temperaturtabelle (nur Zahlen). **D598 — gescannte Oberflächen** (nur als Graukarten-Struktur in realer Grösse, 1 mm/px, Farben bleiben die gemessenen Werte; `tools/waffenscans.py`, Rohdaten nur unter `.cache/scans/`, nicht im Repo): Poly Haven (polyhaven.com, alle Assets CC0 1.0, ohne Konto über api.polyhaven.com/dl.polyhaven.org) `ash_veneer` (Esche-Faser, 1,0 m; auch für Hickory), `fine_grained_wood` (Altholz, 0,6 m), `rust_coarse_01` (Narben, 2,2 m), `rusty_metal_04` (Rostflecken, 2,0 m), `metal_plate_02` (Schollen, 2,0 m), `blue_metal_plate` (Kratzer → Schleifriefen, 2,5 m), `brown_leather` (Narbung, 0,4 m); ambientCG (ambientcg.com, CC0 1.0, ohne Konto) `Metal063` (Zunderkorn; Grösse nicht angegeben, angenommen 1,0 m). Rauheitswerte D598: Schliff 0,18–0,28, Abzug 0,15 (TennoGen-Leitfaden „0,2 für glänzendes Metall“, D597; Schleifbild Körnung 120–400), Zunder/Patina halbmatt 0,42–0,50 ± 0,08, Kanten −0,20, Rost 0,88, geölte Griffzonen 0,30, Leder 0,52 — Überschlag, benannt **D599:** ORM-Rot trägt die Kante (gebacken, sonst 1); Zunderschollen kleinteilig (Scan × 0,4, gemessen am NPS-Foto mit `tools/schollenmass.py`), Narben als Krater mit Rand (Voronoi 4,5 mm), Stiele geölt nach dem Farbwinkel des Fotos `faellaxt-commons-takunawan.jpg` (nur gemessen, Foto nicht im Repo) — Überschlag, benannt. |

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
| `fahlmoos-torfhuetten-lod2.json` | D537. Zwei LoD2-Gebäude der Moorstation. Grundrisse und Dachflächen nach WGS84 umgerechnet, Höhen relativ zum jeweiligen Gebäudesockel. Zuordnung über die OSM-Hütten im Spielbestand. | Bayerische Vermessungsverwaltung – www.geodaten.bayern.de | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) · bearbeitet | [LoD2-Kachel 728_5296](https://download1.bayernwolke.de/a/lod2/citygml/728_5296.gml), abgerufen 02.12.2026 |
| `fahlmoos-lod2.json` | D538. LoD2-Dachmaße und -formen von 514 Gebäuden in Reihenfolge der OSM-Grundrisse. UTM 32 in WGS84 umgerechnet. Erzeugt mit `python3 tools/lod2import.py --region fahlmoos --ohne-dop`. | Bayerische Vermessungsverwaltung – www.geodaten.bayern.de | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) · bearbeitet | [LoD2 OpenData](https://geodaten.bayern.de/opengeodata/OpenDataDetail.html?pn=lod2), Kacheln 726/728/730 × 5294/5296/5298, abgerufen 02.12.2026 |

## Hof-Baukasten (D363)

| Datei | Was | Urheber | Lizenz | Quelle |
|---|---|---|---|---|
| `bauten/hof-708.glb` | Inntaler Einfirsthof, Verfallsstufe 1, für Gebäude 708 (Œntal) | BRACHLAND (prozedural) | eigenes Werk | `tools/hofbaukasten.py` Saat 708 Stufe 1, Masse 36 × 14,7 m aus dem OSM-Grundriss; Materialien prozedural in Blender gebacken, gepackt mit `tools/hofbau_pack.mjs`. D491 nutzt zusätzlich den Feldstein aus dem vorhandenen CC0-Atlas `public/material/hof-scans.webp` für ausgewaschenen Putz und Sockel. |
| `bauten/hof-708-vorhang.glb` | Eingerissener Leinenvorhang mit zwei Stoffposen | BRACHLAND | eigenes Werk | Vorhanggeometrie, Stofffärbung und Shape-Keys aus `tools/hofvorhang.py`. |

## Kampfton (D427)

Alle Dateien unter `public/ton/kampf/`, **CC0 1.0** (ADR-0013), geladen am 22.11.2026 von OpenGameArt; Lizenz je
Seite geprüft (einzige Lizenz „CC0“, bei Kenney zusätzlich `license.txt` im Paket, bei qubodup und remaxim
`*.txt` im Paket: „public domain, Gemeindegut, cc0-licensed or WTFPL“). Bearbeitung je Datei mit `tools/kampftonbau.py`: Stille vorn weg, Ende nach der Hüllkurve (höchstens 0,3–0,6 s), 25 ms Abblende, Spitze auf −1 dBFS,
mono 48 kHz, Opus 48 kbit/s in Ogg. Zusammen 63 KB. Zuordnung zu Ereignis und Oberfläche: `content/kampfton.json`.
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

## Bodenton (D579)

Alle Dateien unter `public/ton/boden/`, **CC0 1.0** (ADR-0013), geladen am 05.12.2026 von OpenGameArt; Lizenz je Seite
geprüft (einzige Lizenz „CC0“; bei Corsica_S zusätzlich `readme.txt` im Paket: Freigabe als CC0 durch die Urheberin). Bearbeitung je Datei mit `tools/bodentonbau.py`: Stille vorn weg, Ende nach der
Hüllkurve (höchstens 0,25–1,2 s), 25 ms Abblende, Spitze auf −1 dBFS, mono 48 kHz, Opus 32 kbit/s in Ogg. Zusammen
rund 114 KB, 73 Dateien. Zuordnung zu Untergrund und Ereignis: `content/bodenwirkung.json` `ton.baender`.
**Ausgewählt nach Paketbeschreibung, Hüllkurve und Klangmitte, nicht nach Gehör** — am M1 anhören. Einige Bänder teilen
eine Quelle mit anderem Schnitt (Holz-Landung = Holz-Schritt tiefer gespielt; Kies-Landung aus Schnee auf Kies).

| Datei | Untergrund, Ereignis | Urheber | Quelle (Seite → Datei im Paket) |
|---|---|---|---|
| `gras-schritt-1.ogg` | gras, schritt | Kenney (Kenney Vleugels) | [50 RPG sound effects (RPG Audio)](https://opengameart.org/content/50-rpg-sound-effects) → `footstep00.ogg` |
| `gras-schritt-2.ogg` | gras, schritt | Kenney (Kenney Vleugels) | [50 RPG sound effects (RPG Audio)](https://opengameart.org/content/50-rpg-sound-effects) → `footstep03.ogg` |
| `gras-schritt-3.ogg` | gras, schritt | Kenney (Kenney Vleugels) | [50 RPG sound effects (RPG Audio)](https://opengameart.org/content/50-rpg-sound-effects) → `footstep06.ogg` |
| `gras-rolle-1.ogg` | gras, rolle | Kenney (Kenney Vleugels) | [50 RPG sound effects (RPG Audio)](https://opengameart.org/content/50-rpg-sound-effects) → `footstep04.ogg` |
| `gras-rolle-2.ogg` | gras, rolle | Kenney (Kenney Vleugels) | [50 RPG sound effects (RPG Audio)](https://opengameart.org/content/50-rpg-sound-effects) → `footstep09.ogg` |
| `gras-landung-1.ogg` | gras, landung | Kenney (Kenney Vleugels) | [50 RPG sound effects (RPG Audio)](https://opengameart.org/content/50-rpg-sound-effects) → `footstep01.ogg` |
| `gras-landung-2.ogg` | gras, landung | Kenney (Kenney Vleugels) | [50 RPG sound effects (RPG Audio)](https://opengameart.org/content/50-rpg-sound-effects) → `footstep07.ogg` |
| `laub-schritt-1.ogg` | laub, schritt | TinyWorlds | [Different steps on wood, stone, leaves, gravel and mud](https://opengameart.org/content/different-steps-on-wood-stone-leaves-gravel-and-mud) → `leaves01.ogg` |
| `laub-schritt-2.ogg` | laub, schritt | TinyWorlds | [Different steps on wood, stone, leaves, gravel and mud](https://opengameart.org/content/different-steps-on-wood-stone-leaves-gravel-and-mud) → `leaves02.ogg` |
| `laub-schritt-3.ogg` | laub, schritt | qubodup (Iwan Gabovitch) | [20 Rustles of dry leaves](https://opengameart.org/content/20-rustles-dry-leaves) → `rustle09.flac` |
| `laub-rolle-1.ogg` | laub, rolle | qubodup (Iwan Gabovitch) | [20 Rustles of dry leaves](https://opengameart.org/content/20-rustles-dry-leaves) → `rustle05.flac` |
| `laub-rolle-2.ogg` | laub, rolle | qubodup (Iwan Gabovitch) | [20 Rustles of dry leaves](https://opengameart.org/content/20-rustles-dry-leaves) → `rustle02.flac` |
| `laub-landung-1.ogg` | laub, landung | qubodup (Iwan Gabovitch) | [20 Rustles of dry leaves](https://opengameart.org/content/20-rustles-dry-leaves) → `rustle01.flac` |
| `laub-landung-2.ogg` | laub, landung | qubodup (Iwan Gabovitch) | [20 Rustles of dry leaves](https://opengameart.org/content/20-rustles-dry-leaves) → `rustle08.flac` |
| `erde-schritt-1.ogg` | erde, schritt | Fantozzi | [Fantozzi's Footsteps (Grass/Sand & Stone)](https://opengameart.org/content/fantozzis-footsteps-grasssand-stone) → `Fantozzi-SandL1.flac` |
| `erde-schritt-2.ogg` | erde, schritt | Fantozzi | [Fantozzi's Footsteps (Grass/Sand & Stone)](https://opengameart.org/content/fantozzis-footsteps-grasssand-stone) → `Fantozzi-SandR1.flac` |
| `erde-schritt-3.ogg` | erde, schritt | Fantozzi | [Fantozzi's Footsteps (Grass/Sand & Stone)](https://opengameart.org/content/fantozzis-footsteps-grasssand-stone) → `Fantozzi-SandL2.flac` |
| `erde-rolle-1.ogg` | erde, rolle | Fantozzi | [Fantozzi's Footsteps (Grass/Sand & Stone)](https://opengameart.org/content/fantozzis-footsteps-grasssand-stone) → `Fantozzi-SandR2.flac` |
| `erde-rolle-2.ogg` | erde, rolle | Fantozzi | [Fantozzi's Footsteps (Grass/Sand & Stone)](https://opengameart.org/content/fantozzis-footsteps-grasssand-stone) → `Fantozzi-SandL3.flac` |
| `erde-landung-1.ogg` | erde, landung | Fantozzi | [Fantozzi's Footsteps (Grass/Sand & Stone)](https://opengameart.org/content/fantozzis-footsteps-grasssand-stone) → `Fantozzi-SandR3.flac` |
| `erde-landung-2.ogg` | erde, landung | Fantozzi | [Fantozzi's Footsteps (Grass/Sand & Stone)](https://opengameart.org/content/fantozzis-footsteps-grasssand-stone) → `Fantozzi-SandR1.flac` |
| `schlamm-schritt-1.ogg` | schlamm, schritt | TinyWorlds | [Different steps on wood, stone, leaves, gravel and mud](https://opengameart.org/content/different-steps-on-wood-stone-leaves-gravel-and-mud) → `mud02.ogg` |
| `schlamm-schritt-2.ogg` | schlamm, schritt | rubberduck | [25 CC0 mud sfx](https://opengameart.org/content/25-cc0-mud-sfx) → `mud_06.ogg` |
| `schlamm-schritt-3.ogg` | schlamm, schritt | rubberduck | [25 CC0 mud sfx](https://opengameart.org/content/25-cc0-mud-sfx) → `mud_08.ogg` |
| `schlamm-rolle-1.ogg` | schlamm, rolle | rubberduck | [25 CC0 mud sfx](https://opengameart.org/content/25-cc0-mud-sfx) → `mud_03.ogg` |
| `schlamm-rolle-2.ogg` | schlamm, rolle | rubberduck | [25 CC0 mud sfx](https://opengameart.org/content/25-cc0-mud-sfx) → `mud_07.ogg` |
| `schlamm-landung-1.ogg` | schlamm, landung | rubberduck | [25 CC0 mud sfx](https://opengameart.org/content/25-cc0-mud-sfx) → `mud_05.ogg` |
| `schlamm-landung-2.ogg` | schlamm, landung | rubberduck | [25 CC0 mud sfx](https://opengameart.org/content/25-cc0-mud-sfx) → `mud_09.ogg` |
| `kies-schritt-1.ogg` | kies, schritt | TinyWorlds | [Different steps on wood, stone, leaves, gravel and mud](https://opengameart.org/content/different-steps-on-wood-stone-leaves-gravel-and-mud) → `gravel.ogg` |
| `kies-schritt-2.ogg` | kies, schritt | TinyWorlds | [Different steps on wood, stone, leaves, gravel and mud](https://opengameart.org/content/different-steps-on-wood-stone-leaves-gravel-and-mud) → `gravel.ogg ab 0.34 s` |
| `kies-rolle-1.ogg` | kies, rolle | TinyWorlds | [Different steps on wood, stone, leaves, gravel and mud](https://opengameart.org/content/different-steps-on-wood-stone-leaves-gravel-and-mud) → `gravel.ogg` |
| `kies-landung-1.ogg` | kies, landung | TinyWorlds | [Different steps on wood, stone, leaves, gravel and mud](https://opengameart.org/content/different-steps-on-wood-stone-leaves-gravel-and-mud) → `gravel.ogg ab 0.34 s` |
| `kies-landung-2.ogg` | kies, landung | Corsica_S (geschnitten von qubodup) | [42 Snow and Gravel Footsteps](https://opengameart.org/content/42-snow-and-gravel-footsteps) → `Corsica_S-Walking_on_snow_covered_gravel_and_ice_04.flac` |
| `asphalt-schritt-1.ogg` | asphalt, schritt | HaelDB | [Footsteps Leather, Cloth, Armor](https://opengameart.org/content/footsteps-leather-cloth-armor) → `step_lth1.ogg` |
| `asphalt-schritt-2.ogg` | asphalt, schritt | HaelDB | [Footsteps Leather, Cloth, Armor](https://opengameart.org/content/footsteps-leather-cloth-armor) → `step_lth2.ogg` |
| `asphalt-schritt-3.ogg` | asphalt, schritt | HaelDB | [Footsteps Leather, Cloth, Armor](https://opengameart.org/content/footsteps-leather-cloth-armor) → `step_lth4.ogg` |
| `asphalt-rolle-1.ogg` | asphalt, rolle | HaelDB | [Footsteps Leather, Cloth, Armor](https://opengameart.org/content/footsteps-leather-cloth-armor) → `step_cloth1.ogg` |
| `asphalt-rolle-2.ogg` | asphalt, rolle | HaelDB | [Footsteps Leather, Cloth, Armor](https://opengameart.org/content/footsteps-leather-cloth-armor) → `step_cloth3.ogg` |
| `asphalt-landung-1.ogg` | asphalt, landung | HaelDB | [Footsteps Leather, Cloth, Armor](https://opengameart.org/content/footsteps-leather-cloth-armor) → `step_lth33.ogg` |
| `asphalt-landung-2.ogg` | asphalt, landung | HaelDB | [Footsteps Leather, Cloth, Armor](https://opengameart.org/content/footsteps-leather-cloth-armor) → `step_lth4.ogg` |
| `holz-schritt-1.ogg` | holz, schritt | TinyWorlds | [Different steps on wood, stone, leaves, gravel and mud](https://opengameart.org/content/different-steps-on-wood-stone-leaves-gravel-and-mud) → `wood01.ogg` |
| `holz-schritt-2.ogg` | holz, schritt | TinyWorlds | [Different steps on wood, stone, leaves, gravel and mud](https://opengameart.org/content/different-steps-on-wood-stone-leaves-gravel-and-mud) → `wood02.ogg` |
| `holz-schritt-3.ogg` | holz, schritt | TinyWorlds | [Different steps on wood, stone, leaves, gravel and mud](https://opengameart.org/content/different-steps-on-wood-stone-leaves-gravel-and-mud) → `wood03.ogg` |
| `holz-rolle-1.ogg` | holz, rolle | TinyWorlds | [Different steps on wood, stone, leaves, gravel and mud](https://opengameart.org/content/different-steps-on-wood-stone-leaves-gravel-and-mud) → `wood03.ogg` |
| `holz-rolle-2.ogg` | holz, rolle | Kenney (Kenney Vleugels) | [50 RPG sound effects (RPG Audio)](https://opengameart.org/content/50-rpg-sound-effects) → `cloth2.ogg` |
| `holz-landung-1.ogg` | holz, landung | TinyWorlds | [Different steps on wood, stone, leaves, gravel and mud](https://opengameart.org/content/different-steps-on-wood-stone-leaves-gravel-and-mud) → `wood01.ogg` |
| `holz-landung-2.ogg` | holz, landung | TinyWorlds | [Different steps on wood, stone, leaves, gravel and mud](https://opengameart.org/content/different-steps-on-wood-stone-leaves-gravel-and-mud) → `wood02.ogg` |
| `stein-schritt-1.ogg` | stein, schritt | Fantozzi | [Fantozzi's Footsteps (Grass/Sand & Stone)](https://opengameart.org/content/fantozzis-footsteps-grasssand-stone) → `Fantozzi-StoneL1.flac` |
| `stein-schritt-2.ogg` | stein, schritt | Fantozzi | [Fantozzi's Footsteps (Grass/Sand & Stone)](https://opengameart.org/content/fantozzis-footsteps-grasssand-stone) → `Fantozzi-StoneR2.flac` |
| `stein-schritt-3.ogg` | stein, schritt | Fantozzi | [Fantozzi's Footsteps (Grass/Sand & Stone)](https://opengameart.org/content/fantozzis-footsteps-grasssand-stone) → `Fantozzi-StoneL3.flac` |
| `stein-rolle-1.ogg` | stein, rolle | Fantozzi | [Fantozzi's Footsteps (Grass/Sand & Stone)](https://opengameart.org/content/fantozzis-footsteps-grasssand-stone) → `Fantozzi-StoneR1.flac` |
| `stein-rolle-2.ogg` | stein, rolle | TinyWorlds | [Different steps on wood, stone, leaves, gravel and mud](https://opengameart.org/content/different-steps-on-wood-stone-leaves-gravel-and-mud) → `stone01.ogg` |
| `stein-landung-1.ogg` | stein, landung | Fantozzi | [Fantozzi's Footsteps (Grass/Sand & Stone)](https://opengameart.org/content/fantozzis-footsteps-grasssand-stone) → `Fantozzi-StoneR3.flac` |
| `stein-landung-2.ogg` | stein, landung | Fantozzi | [Fantozzi's Footsteps (Grass/Sand & Stone)](https://opengameart.org/content/fantozzis-footsteps-grasssand-stone) → `Fantozzi-StoneL2.flac` |
| `wasser-flach-schritt-1.ogg` | wasser-flach, schritt | rubberduck | [40 CC0 water / splash / slime SFX](https://opengameart.org/content/40-cc0-water-splash-slime-sfx) → `splash_09.ogg` |
| `wasser-flach-schritt-2.ogg` | wasser-flach, schritt | rubberduck | [40 CC0 water / splash / slime SFX](https://opengameart.org/content/40-cc0-water-splash-slime-sfx) → `splash_10.ogg` |
| `wasser-flach-schritt-3.ogg` | wasser-flach, schritt | rubberduck | [40 CC0 water / splash / slime SFX](https://opengameart.org/content/40-cc0-water-splash-slime-sfx) → `splash_06.ogg` |
| `wasser-flach-rolle-1.ogg` | wasser-flach, rolle | rubberduck | [40 CC0 water / splash / slime SFX](https://opengameart.org/content/40-cc0-water-splash-slime-sfx) → `splash_14.ogg` |
| `wasser-flach-rolle-2.ogg` | wasser-flach, rolle | rubberduck | [40 CC0 water / splash / slime SFX](https://opengameart.org/content/40-cc0-water-splash-slime-sfx) → `splash_06.ogg` |
| `wasser-flach-landung-1.ogg` | wasser-flach, landung | rubberduck | [40 CC0 water / splash / slime SFX](https://opengameart.org/content/40-cc0-water-splash-slime-sfx) → `splash_03.ogg` |
| `wasser-flach-landung-2.ogg` | wasser-flach, landung | rubberduck | [40 CC0 water / splash / slime SFX](https://opengameart.org/content/40-cc0-water-splash-slime-sfx) → `splash_12.ogg` |
| `wasser-tief-schritt-1.ogg` | wasser-tief, schritt | rubberduck | [40 CC0 water / splash / slime SFX](https://opengameart.org/content/40-cc0-water-splash-slime-sfx) → `splash_13.ogg` |
| `wasser-tief-schritt-2.ogg` | wasser-tief, schritt | rubberduck | [40 CC0 water / splash / slime SFX](https://opengameart.org/content/40-cc0-water-splash-slime-sfx) → `splash_12.ogg` |
| `wasser-tief-schritt-3.ogg` | wasser-tief, schritt | rubberduck | [40 CC0 water / splash / slime SFX](https://opengameart.org/content/40-cc0-water-splash-slime-sfx) → `splash_14.ogg` |
| `wasser-tief-rolle-1.ogg` | wasser-tief, rolle | rubberduck | [40 CC0 water / splash / slime SFX](https://opengameart.org/content/40-cc0-water-splash-slime-sfx) → `splash_04.ogg` |
| `wasser-tief-landung-1.ogg` | wasser-tief, landung | rubberduck | [40 CC0 water / splash / slime SFX](https://opengameart.org/content/40-cc0-water-splash-slime-sfx) → `splash_01.ogg` |
| `wasser-tief-landung-2.ogg` | wasser-tief, landung | rubberduck | [40 CC0 water / splash / slime SFX](https://opengameart.org/content/40-cc0-water-splash-slime-sfx) → `splash_04.ogg` |
| `schnee-schritt-1.ogg` | schnee, schritt | Corsica_S (geschnitten von qubodup) | [42 Snow and Gravel Footsteps](https://opengameart.org/content/42-snow-and-gravel-footsteps) → `Corsica_S-Walking_on_snow_covered_gravel_04.flac` |
| `schnee-schritt-2.ogg` | schnee, schritt | Corsica_S (geschnitten von qubodup) | [42 Snow and Gravel Footsteps](https://opengameart.org/content/42-snow-and-gravel-footsteps) → `Corsica_S-Walking_on_snow_covered_gravel_07.flac` |
| `schnee-schritt-3.ogg` | schnee, schritt | Corsica_S (geschnitten von qubodup) | [42 Snow and Gravel Footsteps](https://opengameart.org/content/42-snow-and-gravel-footsteps) → `Corsica_S-Walking_on_snow_covered_gravel_08.flac` |
| `schnee-rolle-1.ogg` | schnee, rolle | Corsica_S (geschnitten von qubodup) | [42 Snow and Gravel Footsteps](https://opengameart.org/content/42-snow-and-gravel-footsteps) → `Corsica_S-Walking_on_snow_covered_gravel_02.flac` |
| `schnee-landung-1.ogg` | schnee, landung | Corsica_S (geschnitten von qubodup) | [42 Snow and Gravel Footsteps](https://opengameart.org/content/42-snow-and-gravel-footsteps) → `Corsica_S-Walking_on_snow_covered_gravel_09.flac` |
| `schnee-landung-2.ogg` | schnee, landung | Corsica_S (geschnitten von qubodup) | [42 Snow and Gravel Footsteps](https://opengameart.org/content/42-snow-and-gravel-footsteps) → `Corsica_S-Walking_on_snow_covered_gravel_05.flac` |

## Menüton (D592)

Alle Dateien unter `public/ton/menue/`, **CC0 1.0** (ADR-0013): Kenney (Kenney Vleugels), [50 RPG sound effects (RPG
Audio)](https://opengameart.org/content/50-rpg-sound-effects), dasselbe Paket wie beim Kampf- und Bodenton (`license.txt`
im Paket: CC0). Geschnitten am 06.12.2026 mit `tools/menuetonbau.sh`: Stille vorn weg, gekürzt, 50 ms Abblende, mono
48 kHz, Opus 32 kbit/s. Zusammen rund 11 KB. Zuordnung: `content/menueton.json`. Ausgewählt nach Dateiname und Länge,
nicht nach Gehör — am M1 anhören.

| Datei | Ereignis | Urheber | Quelle (Seite → Datei im Paket) |
|---|---|---|---|
| `ton/menue/oeffnen-1.ogg` | Menü öffnen (Heft aufschlagen) | Kenney | 50 RPG sound effects → `bookOpen.ogg` |
| `ton/menue/schliessen-1.ogg` | Menü schliessen | Kenney | dieselbe Seite → `bookClose.ogg` |
| `ton/menue/blaettern-1.ogg` | Reiter/Unterreiter blättern | Kenney | dieselbe Seite → `bookFlip1.ogg` |
| `ton/menue/blaettern-2.ogg` | Reiter/Unterreiter blättern | Kenney | dieselbe Seite → `bookFlip2.ogg` |
| `ton/menue/blaettern-3.ogg` | Reiter/Unterreiter blättern | Kenney | dieselbe Seite → `bookFlip3.ogg` |
| `ton/menue/wandern-1.ogg` | in der Liste wandern (Leder) | Kenney | dieselbe Seite → `handleSmallLeather.ogg` |
| `ton/menue/wandern-2.ogg` | in der Liste wandern (Leder) | Kenney | dieselbe Seite → `handleSmallLeather2.ogg` |
| `ton/menue/bestaetigen-1.ogg` | Bestätigen (Blech) | Kenney | dieselbe Seite → `metalLatch.ogg` |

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
| `bauten-ziel/felsmulde-fernhang.glb` | D481. Vorderer Waldhang aus regionalem Höhenraster, auf den gestalteten Kamm angehoben. Digitales Orthophoto desselben Gebiets im Œntal aufgelöst und für Ferndunst farblich bearbeitet | Bayerische Vermessungsverwaltung – www.geodaten.bayern.de (DOP20 und DGM1), BRACHLAND (Bearbeitung) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) · bearbeitet | [DOP20 OpenData, Layer by_dop20c](https://geoservices.bayern.de/od/wms/dop/v1/dop20?SERVICE=WMS&REQUEST=GetCapabilities), abgerufen 26.11.2026, 47,717549–47,737671° N und 12,071884–12,080966° O. Gelände abgeleitet aus dem vorhandenen [DGM1-Spielraster](https://geodaten.bayern.de/opengeodata/OpenDataDetail.html?pn=dgm1). |
| `bauten-ziel/felsmulde-bergruecken.glb` | Vier gestaffelte Fernrücken, Farbverlauf und Waldsilhouette | BRACHLAND | Eigene Gestaltung | Eigene Blender-Szene aus `tools/stilframes.py` (Runde 4), aufbereitet mit `tools/bergrueckenexport.py`. |
