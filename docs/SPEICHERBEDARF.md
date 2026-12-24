---
last-reviewed: 2026-12-24
shelf-life-days: 60
---
# Speicherbedarf des Spiels (D1109)

Anlass: Auf dem M1 mit 8 GB belegten Grafik- und Seitenprozess kurz nach dem Start zusammen gut 5 GB (Messung der Leitung,
24.12.2026). Werkzeug: `../tools/mess/speicher.ts`, neu messen mit den Aufrufen in dessen Dateikopf.

**Zwei Arten von Zahlen.** *Gezählt* ist der Grafikspeicher aus den WebGL-Aufrufen des Spiels, er gilt auch für den M1.
*Gemessen* sind die Browserprozesse, hier unter Linux ohne Grafikkarte bei 1440×900 und doppelter Dichte. Weil der Grafikspeicher
hier im Arbeitsspeicher liegt, taugen die Prozesszahlen **nur für den Vergleich zweier Läufe**, nicht als Wert für den M1.

## Ergebnis, vorher und nachher (MiB, gemessen)

| Fall | Seite, Spitze | Seite, Dauer | Grafik, Dauer | beide, Spitze |
|---|---|---|---|---|
| Felsmulde (`?stueck=1`) | 2198 → **1637** | 2176 → **1029** | 2329 → 2259 | 4543 → **3318** |
| Œntal, Brannburg | 1498 → **1327** | 1435 → **1040** | 1329 → 1284 | 2809 → **2358** |

„Vorher“ ist das Spiel mit `?bildspeicher=0` und dem ungenutzten Geländenetz (Felsmulde: Stand 73fb239, Œntal: ac9c562a). Vom
Grafikwert im Œntal gehen 32 MiB auf den Flussvater, der im zweiten Lauf nicht im Bild war. Die Spitze der Felsmulde fällt beim Entpacken von `felsmulde-bauten.glb` an, Minuten nach dem Start.

## Was die Einsparungen bringen

| Eingriff | vorher → nachher | Bild |
|---|---|---|
| Entpackte Bilder aus GLB nach dem Hochladen freigeben | Felsmulde 906 → 24, Œntal 160 → 0 MiB Arbeitsspeicher | gleich |
| Selbst gerechnete Mip-Ketten nach dem Hochladen freigeben | Felsmulde 97 → 6, Œntal 133 → 5 MiB Arbeitsspeicher | gleich |
| Ungenutztes volles Geländenetz nicht mehr bauen (`../src/world/terrain.ts`) | JS-Heap 240,8 → 192,3, Puffer 315,9 → 285,6 MiB, je Region; beim Laden rund 0,35 s Rechenzeit (Node, Container) | nie gezeichnet |
| Zerleger geladener GLB leeren | Œntal 13 MiB Puffer | gleich |
| Dieselbe Felsaufnahme nur einmal auf der Karte | 42,7 → 21,3 MiB Grafik | gleich |
| Gleiche Bilder in mehreren Figurendateien nur einmal | Œntal 63 → 26 MiB Grafik | gleich |
| **`?ortsfreigabe=1`, Vorgabe aus:** verlassene Bauwerke von der Karte nehmen | Brannburg nach einem Besuch der Mulde: 2094 → 1025 MiB Grafik (beim ersten Mal 956). Mulde, Brannburg, Mulde: 1944, 1017, 1996 MiB, bei der Rückkehr wird alles neu geladen | Ruckler bei der Rückkehr |

Gebaut, gemessen und wieder ausgebaut: Karten aus `public/material/` über schließbare Bitmaps statt Bildelemente. Die 300 MiB, die das
Zählwerk für Bildelemente nennt, gibt Chrome im laufenden Spiel selbst her: Dauerwert 1184 gegen 1177, Spitze 1707 gegen 1730 MiB.

## Rangliste Grafikspeicher (MiB, gezählt)

| Posten | Felsmulde | Œntal | Fahlmoos | Aschefeld |
|---|---|---|---|---|
| `felsmulde-bauten.glb` (24 Karten 2048² = 512, der Rest 1024² und 512²) | 756 | – | – | – |
| `public/material/` (Laub-, Boden-, Efeukarten, Scans) | 279 | 272 | 283 | 268 |
| `felsmulde-pflanzen.glb` | 176 | – | – | – |
| Fernbäume | 128 | 128 | 128 | 107 |
| Figuren und Tiere | 127 | 99 bis 174 | 99 | 99 |
| Renderziele samt Schattenkarten | 109 | 105 | 155 | 96 |
| Gebäude, Höfe | 103 | 33 | – | – |
| Gerechnete Karten | 97 | 134 | 44 | 61 |
| Geometrie | 93 | 109 | 25 | 244 |
| **Summe** | **1868** | **957 bis 989** | **734** | **885** |

Figuren und Tiere schwanken: Der Flussvater (32 MiB) und ferne Bewohner zählen erst, wenn sie einmal im Bild waren. Größte Renderziele: Bild 2880×1800 in
RGBA16F 40 MiB (im Fahlmoos zweimal), dazu Tiefe 20 MiB und Schattenkarte 2048² 20 MiB.

## Rangliste Arbeitsspeicher (MiB, gemessen, Dauerwert nachher)

| Posten | Felsmulde | Œntal | Fahlmoos | Aschefeld |
|---|---|---|---|---|
| JS-Heap | 194 | 192 | 157 | 172 |
| Puffer daneben, fast nur Geometrie | 180 | 286 | 95 | 627 |
| Seitenprozess, Dauer | 1029 | 1040 | 648 | 1295 |
| Seitenprozess, Spitze beim Laden | 1637 | 1327 | 1035 | 2024 |

Fahlmoos und Aschefeld sind vor dem Eingriff am Geländenetz gemessen; dessen 48 und 30 MiB sind in den ersten drei Zeilen abgezogen
(gerechnet), die Spitze ist unverändert übernommen. Der Rest des Seitenprozesses ist der Browser selbst: Programm, Bildcache, Shader.

## Was noch groß ist

1. **Häuser im Aschefeld:** Jede Hauskachel liegt dreifach, einzeln im Zwischenspeicher, zusammengefügt für die Karte und auf der Karte.
   Allein die Einzelkacheln belegen rund 265 MiB. Sie wegzuwerfen heißt, sie beim nächsten Kachelwechsel neu zu rechnen, das kostet Bildzeit.
   Farben und Zustände als 8-Bit-Werte statt Float32 sparen ohne Neurechnen, ändern aber Rundungen. Gehört in `RegionsSzene.tsx`, also zum Mac.
2. **Bewuchsliste im Œntal:** rund 700.000 kleine Listen `[x, y, z]` mit ihren Objekten, etwa 40 MiB Heap. Ein Feldpuffer wäre kleiner,
   ändert aber die Schnittstelle vieler Module.
3. **Felsmulde:** siehe KTX2.

## KTX2, nur gerechnet

Heute liegt jede Karte mit 32 Bit je Bildpunkt auf der Grafikkarte, komprimiert wären es 8.

| | heute | KTX2 | Halbe Kantenlänge der 24 großen Karten |
|---|---|---|---|
| `felsmulde-bauten.glb` auf der Karte | 756 MiB | 189 MiB | 372 MiB |
| Alle Bilddateien in der Felsmulde | 1626 MiB | 407 MiB | 1242 MiB |
| Alle Bilddateien im Œntal | 575 MiB | 144 MiB | – |
| Download der 99 Bilder in `felsmulde-bauten.glb` (16,3 MiB WebP) | 16 MiB | **rund 83 MiB** (UASTC) oder **rund 16 MiB** (ETC1S) | kleiner |

Dateigrößen hochgerechnet aus drei gepackten Proben (Mauer Farbe und Normale, Hof Farbe; `ktx2-encoder` 0.6.0): UASTC 5,1-mal, ETC1S
1,0-mal so groß wie WebP. Packzeit je 2048er-Karte 62 bis 76 s bzw. 10 bis 13 s auf einem Kern. ETC1S verfälscht vor allem Normalen.

**Empfehlung:** Es lohnt sich für genau eine Datei, `felsmulde-bauten.glb`. Pilot hinter einem Schalter: Farben ETC1S, Normalen UASTC,
Lader aus three.js, keine neue Laufzeit-Abhängigkeit außer dem mitgelieferten Entpacker. Erst wenn das am M1 im Bild besteht, der Rest.
Rückweg: Schalter aus, die WebP-Fassung bleibt. Steht als A-89 im [Ledger](_INDEX.md).
