---
last-reviewed: 2026-12-06
shelf-life-days: 365
---
# Referenzbefunde Waffen und Werkzeug – echte Stücke und gelobte Spiele (D597, 06.12.2026)

Auftrag Flo 06.12.2026: echte Waffen und Waffen aus anderen Spielen ansehen, weil die Modelle von D575/D595 formal
ordentlich sind, aber wie saubere Modellbau-Stücke wirken (Axt Stufe 3 wie gehämmertes Aluminium, Schneide als weißes
Band, Rostnarben wie Käselöcher, Kopf von der Seite eine Platte, Klingen zu hell). Dieses Dokument liefert **Regeln mit
Zahl** für die Teile-Runden nach D595 (Axt → Klinge → Saufeder → Zeug, A-72) und den Abgleich mit
`.cache/bilder/D595/form-nah-vorher-nachher.png` und `.cache/bilder/D595/nah-axtkopf-vorher-nachher.png`.

**Rechte (ADR-0013 Punkt 5, ADR-0007 §1/D431).** Echte Stücke: nur gemeinfreie oder frei lizenzierte Bilder (CC0,
CC BY, CC BY-SA), lokal unter `.cache/referenz/waffen/` als Messvorlage, Quelle je Datei in `quellen.json` dort, nichts
im Repo. Spiele: nur angesehen und gemessen — die offiziellen Soulframe-Screenshots, die seit D152/REFERENZ_SPIELE lokal
unter `.cache/referenz/spiele/` liegen, sonst Texte (Entwicklerseiten, Artikel). Nichts heruntergeladen, kein Video,
kein Login, nichts gekauft. Übernommen wird **Handwerk** (Tonwerte, Verteilung von Glanz und Rost, Lesbarkeit), keine
Form, kein Design, kein Name.

**Messmethode.** Verhältnisse aus Pixelkoordinaten, etwa ±20 % (Perspektive). Helligkeit als sRGB-Luminanz L
(0–255, Median p50 und p90 eines Rechtecks, Skript `proben.py` im Arbeitsordner, nicht im Repo); absolute Werte hängen
an Kamera und Licht, deshalb zählen **Verhältnisse innerhalb eines Bildes** (Kopf : Schliff : Stiel). Spielbilder:
Bildschirmwerte nach Licht und Nachbearbeitung, keine Albedo.

---

## Teil 1 — Echte Waffen und Werkzeuge

### 1.1 Maße je Typ

**Fällaxt (Forst).** Quelle U = USDA Forest Service, *An Ax to Grind* (Weisgerber 1999), W = Bayerische
Waldbauernschule „Ein Stiel mit Stil“ (Merkblatt 056), F = Fotos unter `.cache/referenz/waffen/`.

| Größe | Wert | Quelle |
|---|---|---|
| Kopfmasse Fällaxt (Einschneider, voll) | 3–6 lb = 1,4–2,7 kg | U S. 8 |
| Stiellänge zu 3–6-lb-Köpfen | 30–36 in = 76–91 cm; Handel meist 32–36 in | U S. 8, S. 20 |
| Stiellänge Bayern (Handelsstandard) | ca. 70 cm; häufigste Stielformen „Kuhfuß“ und „oberbayerische Form“ | W |
| Stielholz in Bayern | Esche, Rot- und Hainbuche, Robinie; Hickory „im Handel“; Jahrringe stehend (senkrecht im Stiel) | W |
| Stielholz USA | Hickory, gerade Faser, höchstens 17 Jahrringe je Zoll Radius; Splint weiß | U S. 19–20 |
| Schneidenwinkel | etwa 25°, leicht ballig (Lehre im Maßstab 1:1) | U S. 29 |
| Feilzone | fächerförmig, in der Mitte 2–3 in = 5–7,5 cm hinter der Schneide | U S. 28 |
| Keil | Holzkeil (abgelagerte Pappel/Hartholz), Schlitz ⅔ der Augtiefe, steht vor dem Absägen 6–13 mm über | U S. 24–25 |
| Kopf-Silhouette, gemessen | Schneidenhöhe : Augenhöhe ≈ **1,5**; Unterkante fällt zum Bart um **≈ 51 %** der Augenhöhe; Oberkante fast gerade; Kopflänge ≈ **0,20** der Gesamtlänge; Stielbreite am Hals ≈ 0,21 der Kopflänge | F `faellaxt-commons-gross-cc0.jpg` |
| Schliffband, gemessen | hell, sichelförmig der Schneide folgend: Mitte **12–14 %** der Schneidenhöhe (≈ 13 % der Kopflänge), an den Ecken **≈ 6 %**; Innenrand unruhig, nicht gerade | F `faellaxt-commons-takunawan.jpg`, `faellaxt-commons-gross-cc0.jpg` |
| Unser Modell (D595) | Kopf 19,2 cm lang, Schneide 9,5 cm, Auge 5,8 cm hoch, 31 mm dick → 1,64 und 55 %; Schliffzone 28 mm, über die ganze Schneide gleich breit | `../../tools/waffenmodelle.py` `AXTKOPF` |

Die Silhouette unserer Axt liegt im Band echter Fällaxt-Köpfe. Was sie „wie eine Platte“ wirken lässt, ist der Tonwert,
nicht der Umriss (Teil 4).

**Saufeder / Jagdspieß.** Metropolitan Museum Open Access (nur `isPublicDomain`), deutsch 16.–17. Jh.:

| Objekt | Gesamt | Kopf L × B | Masse |
|---|---|---|---|
| Met 25855, deutsch um 1550 | 220,4 cm | 32,7 × 7,6 cm | 1,73 kg |
| Met 27060, deutsch 16. Jh. | 167,6 cm | 34,6 × 8,3 cm | 1,93 kg |
| Met 26727, deutsch 16. Jh. (Eisen, Leder) | 229,3 cm | 46,1 × 6,4 cm | 1,81 kg |
| Met 26728, deutsch 16. Jh. (Schaft **Kiefer**, Leder) | 213,7 cm | 36,2 × 7,0 cm | 2,38 kg |
| Met 27059, deutsch 16. Jh. | 237,8 cm | 36,8 × 8,7 cm | 2,74 kg |
| Met 26723, deutsch um 1600 (Schaft **Esche**, Textil) | 223,6 cm | 51,5 × 9,5 cm | 4,48 kg |
| Met 25660, vermutl. französisch 17. Jh. | 217,2 cm | 44,1 × 12,7 cm | 2,47 kg |
| Met 22196, Kopf, deutsch/österreichisch 1425–50 | — | 44 × 13 cm | — |

Band: Gesamtlänge **2,1–2,4 m**, Kopf **33–52 cm** lang, **6–13 cm** breit (Breite teils über die Knebel gemessen),
Masse **1,7–2,7 kg**, schwer verzierte Stücke bis 4,5 kg. Schäfte Esche, auch Kiefer; Leder- und Textilwicklung am
Schaft ist museal belegt (Medium-Angaben). Unsere Saufeder (D595: 1,57 kg) liegt am leichten Rand.

**Hirschfänger, Jagdmesser, Seitschwert.** Met und Cleveland Museum of Art (CMA, CC0):

| Objekt | Gesamt | Klinge | Breite / Dicke | Masse |
|---|---|---|---|---|
| Met 22914 Hirschfänger, deutsch um 1740 | 74,9 cm | 59,0 cm | 2,8 / 0,8 cm | 510 g |
| Met 22923 Hirschfänger, Paris um 1730 | 64,4 cm | 52,4 cm | — | 425 g |
| Met 22920 Hirschfänger, deutsch 1656 | 65,4 cm | 51,7 cm | — | 709 g |
| CMA 1916.1626 Hirschfänger, Solingen um 1630 | 84,5 cm | 71,2 cm | Griff 12,8 cm | — |
| CMA 1916.1686 Hirschfänger, NL 1760–70 | 65 cm | 52,9 cm | Griff 11,6 cm | — |
| Met 23342 Jagdschwert, Hall (Tirol) um 1500 | 125,7 cm | 101,6 cm | 3,6 cm | 1,62 kg |
| Met 27329 Jagdmesser, Innsbruck um 1500 | 48,3 cm | 33,9 cm | — | 651 g |
| Met 25152 Jagdmesser, französisch um 1600 | 41,7 cm | 29,8 cm | 2,2 / 0,7 cm | 199 g |
| Met 25154 Jagdmesser mit Besteck, vermutl. Bayern um 1570 | 31,8 cm | — | 5,1 cm | 437 g |
| CMA 1916.1624 Falchion, Italien 18. Jh. | 78,7 cm | 64,9 cm | Parier 20,3 cm | — |

Band Hirschfänger: Klinge **50–60 cm** (bis 71), **≈ 2,8 cm** breit, **≈ 8 mm** am Rücken, **0,43–0,71 kg**.
**Faschinenmesser / Pioniersäbel: nicht belegt** — weder CMA noch Met lieferten ein gemeinfreies Stück mit Maßen.

### 1.2 Wie gealterter, benutzter Stahl aussieht

| Befund | Wert / Lage | Beleg |
|---|---|---|
| Blankes Eisen ist **warm und mittelhell**, nicht weiß | F0 Eisen 0,530/0,513/0,494 (linear), Aluminium 0,916/0,923/0,924, Edelstahl 0,669/0,639/0,598 | physicallybased.info (CC0) |
| Kopf und Schliff im selben Foto | Kopfkörper (Zunder/Schwarz) : Schliffband = **0,50** (L 83–103 gegen 183, Tageslicht); Stiel geölt ≈ Schliffband (L 188) | F `faellaxt-commons-takunawan.jpg` |
| dito, grau gestrichener/oxidierter Kopf | 0,82 (L 166 gegen 202); Griffzone des Stiels 0,6 × Stielmitte (L 98–110 gegen 166) | F `faellaxt-commons-gross-cc0.jpg` |
| Schliffband ist **nicht gleichförmig** | p10/p50/p90 = 157/183/211 — Streifen quer zur Schneide, Innenrand mit Zungen und Kratzern | F wie oben |
| Rostnarben nach Reinigung | **Narbenfelder**, keine Einzellöcher: Narben ≈ 0,5–3 mm, dicht, zusammenwachsend; die abgeriebenen Spitzen dazwischen lesen **heller** als die glatte Oxidhaut (L 154 im Narbenfeld gegen 85 auf der glatten Haut); orangeroter Rost nur in Ecken am Auge und in einzelnen Narben | F `axtkopf-nps-stahlschneide.jpg` (NPS, gemeinfrei) |
| Rostfarbe | Goethit 7.5YR 5/10 … 10YR 7/10 (gelbbraun), Hämatit 7.5R 3/3 … 2.5YR 4/11 (rot- bis violettbraun), Magnetit schwarz (Zunder) — Pulverwerte, auf Stahl dunkler | Purdue-Dissertation (synth. Goethite/Hämatite), Spektren-Literatur |
| Anlauffarben | strohgelb 205–226 °C, braun 260 °C, purpur 282 °C, dunkelblau 310 °C, hellblau 337 °C, graublau ab 371 °C; Ursache Oxidschicht (Dünnschicht-Interferenz) | Wikipedia „Tempering (metallurgy)“ (CC BY-SA) |
| Schleifbrand | Mit dem Schnellschleifer überhitzt: **blaue Schneide**, Härte auf mindestens 3/16 in = 4,8 mm verloren | U S. 27 |
| Nacken | Wer Stahlkeile mit dem Nacken treibt, staucht ihn oder schlägt Splitter heraus | U S. 35 |
| Pflege | Rost und Harz abreiben, Maschinenöl, Bienenwachs-Öl-Gemisch warm einreiben | U S. 31 |
| Museumsklinge (gereinigt) | Klinge im Studio etwa so hell wie der graue Hintergrund (L 154 gegen 149), Kehlen dunkler, Griffholz sehr dunkel (L 31) | CMA 1916.1626 |

**Folgerung:** Alter Stahl ist überwiegend **dunkle Oxidhaut** (Zunder, Patina, Schmiedeschwarz, Öl), blank sind nur
Flächen, die gerade bearbeitet oder ständig berieben werden. Orangeroter Rost ist ein Fleck, keine Fläche.

### 1.3 Holz

| Befund | Wert | Beleg |
|---|---|---|
| Hickory-Splint weiß, Kern rötlichbraun; Stiele aus Splint gelten als beste Wahl | — | U S. 19 |
| Verdeckte Fehler: Beizen, Lack, **Abflammen** („fire-finishing“) härtet und dunkelt die Oberfläche | — | U S. 20 |
| Unteres Stielende (15 cm) mit der Raspel **aufgeraut** für die feste Hand, der Rest glatt geschliffen und mit Leinöl | — | U S. 26 |
| Bewittertes Holz ohne Öl: silbergraue Schicht 0,08–0,2 mm über gebräuntem Holz; nach einem Jahr draußen ist jede Oberfläche grau | — | USDA FPL (Feist, Bewitterung) |
| Gemessen: Griffzone 0,6–0,7 × Stielmitte; Knauf ausgebrochen, frisches Holz darunter hell | L 98–110 gegen 166 | F `faellaxt-commons-gross-cc0.jpg` |
| Alter Schaft (CMA 1916.1601) warmbraun, R/B ≈ 1,5 | L 114 | CMA |
| Gealterte Esche/Buche (CIELAB) | in `../../tools/waffenstoffe.py` belegt (Dzurenda 2023, Vidholdová & Hýrošová 2025) | D595 |

### 1.4 Reparaturen, die real vorkommen

| Reparatur | Sichtbares Merkmal | Beleg |
|---|---|---|
| Neuer Stiel, alter Kopf | alter Stiel unter dem Auge abgesägt, Rest ausgetrieben; Neustiel geölt, Kopf älter als Stiel | U S. 21–24; CMA 1916.1562 (Hellebarde mit **neuem** Schaft, Museumsangabe) |
| Selbst geschnitzter Stiel | Esche/Buche/Robinie, Ziehmesser, Raspel, Schablone; 1–2 h für einen gebrochenen Stiel | W |
| Nur Keil ersetzen | oft reicht ein neuer Keil statt neuem Stiel | U S. 21 |
| Stahlkeil, Schraube, Nagel im Holzkeil | in der Fabrik üblich, von U abgelehnt (spaltet den Stiel) | U S. 26 |
| Kopf locker: in Leinöl stellen (Wasser nur im Notfall) | dunkler, öliger Übergang Kopf/Stiel; nur vorübergehend | U S. 26 |
| Schaftschutz am Hals | Eisenbänder spiralig um den Schaft unter dem Kopf (Prinzip, nicht Form) | CMA 1916.1601 (Skandinavien 15. Jh.) |
| Eisen-Stahl-Verbund | Körper und Nacken Eisen, Schneide Stahl — bis ins 19. Jh. üblich | U S. 7 |
| Nachschliff | Feilfächer, Abziehstein; Klingen und Köpfe werden über Jahrzehnte schmaler | U S. 28–29 |

---

## Teil 2 — Waffen in gelobten Spielen (nur Analyse)

| Spiel | Befund | Beleg |
|---|---|---|
| **Soulframe** (Messlatte) | **(a) Lesbarkeit:** Klinge in Szene **dunkel**, Median L 85–110 bei Fels L 75 (warmes Licht), Glanz nur als **schmale Linie** an Schneide und Grat (p99 213–240, wenige Prozent der Klingenfläche); Kehle dunkle Linie. Breite : Länge der Klinge ≈ 0,078 — gegen ≈ 0,065 bei einem Einhandschwert also **≈ ×1,1–1,2 breiter**, Länge nicht erkennbar übertrieben. Parierstange und Knauf kräftig. **(b) Material:** Klinge warm getönt (R/B ≈ 1,6 mit Licht), fleckige Patina; Kostüm überwiegend Leder/Stoff, Metall in kleinen Beschlägen. **(c) Geschichte:** Formen aus Natur und Handwerk (Blattklinge). **(d) Vielfalt:** Stilfamilien quer über Waffenarten (z. B. „Mockery“-Varianten), Waffen als Weltfunde, Aufwertung in der Schmiede, Zerlegen in Rohstoff. **(e) Technik:** für Soulframe **nicht belegt**; Schwesterspiel Warframe (gleiches Studio): Einhandwaffe ≤ 3.500, Zweihand ≤ 7.500 Dreiecke, Karten erstellt 2048 × 1024, **im Spiel 1024 × 512**; Rauheit „glänzendes Metall ≈ 0,2“, 0–0,15 selten, nahe 1,0 wirkt kreidig; keine Mikrodetails in der Normalkarte; Metallmaske schwarz/weiß, feine Abplatzer lieber im Specular-Ablauf, weil Metalness flimmert; Kantenabrieb und Schmutz nur, wo die Geschichte des Stücks es trägt | eigene Messung `.cache/referenz/spiele/soulframe/steam_01.jpg`, `steam_04.jpg` (±20 %); Devstream 9/15/18 (soulframe.com, orbisnull.com); Game Rant Interview; warframe.com TennoGen Model-Swap- und Texturing-Guide |
| **Kingdom Come: Deliverance II** | stumpfe und schneidende Waffen in Aussehen und Gefühl stärker getrennt; Waffen „typisch für das böhmische Zeitalter“; Bewegungsaufnahme mit Darstellern je Waffenart; zerbrochene Schwerter sind verloren. Übertreibung, Dreiecke, Karten: **nicht belegt** | deepsilver.com (Weapons and combat mechanics), techradar.com Vorschau |
| **Red Dead Redemption 2** | Zustand am Objekt sichtbar und als Regel: Ruß durch Gebrauch, **Rost** nach Wasser/Schnee, **Dreck** nach Schlamm; Ölen stellt her, Büchsenmacher reinigt. Für Äxte/Werkzeuge im Spiel: **nicht belegt** | rdr2.org, gamerant.com, segmentnext.com (Spielführer, keine Entwicklerquelle) |
| **Blades of Fire** | Form, Schaft und Metall werden gewählt und am Amboss geschlagen; gelobt, weil die Waffe „meine“ wird | Baukasten §2 [BF1][BF2] |
| **Hellblade II** | über 370 Fotogrammetrie-Stücke (gegen eines im ersten Teil), Kampf mit Darstellern aufgenommen; zu Waffen selbst **nicht belegt** | creativebloq.com, news.xbox.com |
| **Elden Ring**, **Ghost of Tsushima** | Vielfalt, Silhouetten, Kosmetik-Sätze: in dieser Runde **nicht belegt** (nur Fan-Wikis/Spielkenntnis, nicht geprüft) | — |
| Übertreibung der Proportionen allgemein | Entwicklerbeleg für realistische Spiele **nicht gefunden**; allgemeine Ratgeber: Silhouette muss in jeder Bildgröße tragen | innovecsgames.com (Ratgeber, keine Studioquelle) |

**Prinzipien, die sich daraus tragen lassen (Handwerk, keine Gestaltung):**

1. **Stahl liest über Tonwert und Glanzlinie, nicht über Helligkeit der Fläche.** Dunkle Fläche, schmale helle Linie an
   der Kante (Soulframe gemessen, echte Äxte gemessen).
2. **Wenig Übertreibung.** Länge bleibt echt (bei uns Reichweite, Baukasten §7), Breite höchstens leicht (×1,1–1,2 an
   einem Soulframe-Bild gemessen). Lesbarkeit kommt aus Kontrast Kopf/Schaft.
3. **Rauheit bleibt im Band 0,2–0,85**, keine Spiegel, keine Kreide (DE-Leitfaden).
4. **Abnutzung nur mit Geschichte**: Kante blank, wo Hand oder Holz reibt — nicht an jeder Kante (DE-Leitfaden).
5. **Zustand ist sichtbar und kann eine Regel sein** (RDR2: Ruß, Rost, Dreck, Ölen). Passt zur Schmiede und zum
   Ölen in BRACHLAND — als Vorschlag, nicht als Auftrag (A-74).
6. **Vielfalt über Stilfamilien und Zustand**, nicht über immer neue Grundformen (Soulframe-Varianten, Blades of Fire).

---

## Teil 3 — Regeln für unsere Modelle

Mess-Szene für jede Regel: das D595-Testlicht (Blender/Cycles, orthografisch, grauer Grund) **und** die Spielszene am
M1. Luminanz L = sRGB-Luminanz des Renders, Werte auf der Karte linear. „Kopf“ = Axtkopf ohne Schliffband.

| # | Regel | Zahl | Herkunft |
|---|---|---|---|
| R1 | **Schliffband als Sichel**, der Schneide folgend | Breite Mitte **12–14 %** der Schneidenhöhe (Axt: 12–13 mm), Ecken **6 %** (≈ 6 mm); Innenrand unruhig (Zungen ±2–4 mm, Übergang weich über 2–4 mm); dahinter die **Feilzone** als Fächer bis **50–75 mm** in der Mitte, nur Rauheit/Kratzer, kaum heller | Fotos F; U S. 28 |
| R2 | **Schliffband nicht weiß** | Basisfarbe Eisen × 0,85–0,95 (lin ≈ 0,45–0,50), Rauheit **0,30–0,40** mit Streifen quer zur Schneide (Abstand 1–3 mm → in der Karte als Rauheitsstreifen ≥ 2 Texel); nur der Abzug **1–3 mm** an der Kante auf 0,20–0,25 | F0 Eisen; DE-Leitfaden; F |
| R3 | **Tonverhältnis Kopf : Schliffband** (D600: gemessen im Spiellicht mit Himmel, `teilbild.py … himmel`) | Median L Kopf / Median L Schliffband: **Stufe 3** (schwarz geschmiedet) **0,39–0,60**, **Stufe 1** (Altstahl, von Zunder bis abgegriffen-blank) **0,39–0,76**; Kopfpixel (ohne Band) mit L > 0,8 × Band-Median: Stufe 3 **≤ 6 %**, Stufe 1 **≤ 42 %**. *Bis D598:* 0,40–0,60 und ≤ 15 % für alle Stufen, kalibriert im grauen Einheitslicht ohne Spiegelung, der Anteil gezählt über den ganzen Stahl samt Band | F, neu vermessen D600 (`../../tools/r3foto.json`, `../../tools/r3foto.py`): Takunawan neu-geschwärzt 0,60 / 5,4 % und 0,40 / 5,0 %, abgegriffen 0,71 / 32 %, Gross-CC0 abgegriffen 0,75 / 42 %; Modell D598 unter Himmel Stufe 1 0,58 / 11,7 % ✓, Stufe 3 0,61 / 7,2 % ✗ (A-77); D595 Stufe 3 = 0,76 ✗ |
| R4 | **Kein Aluminium** | Metallflächen nie neutral-kühl und nie hell-gleichmäßig: Basisfarbe auf Patina/Zunder ≤ lin 0,25 und R ≥ G ≥ B; Rauheit auf den Flächen streut in 2–5-cm-Flecken um **σ ≥ 0,08**; kein Rauheitswert < 0,15 außer am Abzug | physicallybased.info; DE-Leitfaden |
| R5 | **Stufe 3 („überholt“) = schwarz geschmiedet, nicht blank poliert** | ≥ **60 %** der Wangen in Schmiedeschwarz/geölter Oxidhaut (metallic ≤ 0,4, Basis lin 0,03–0,06, Rauheit 0,45–0,60); blank nur Schliff-Sichel, Kuppen der Hammerdellen, Kanten am Nacken | Takunawan-Foto (neue Köpfe schwarz mit heller Sichel); R3 |
| R6 | **Rostnarben als Felder** | Einzelnarbe Ø 0,5–3 mm, viele kleine, wenige zusammengewachsen bis 6 mm; Felddeckung 20–50 % innerhalb eines Feldes, Feldrand weich über 1–4 cm. **Bei 1,7 mm je Texel (1024²) sind Narben < 3,5 mm keine Löcher**: unter 2 Texel nur als Sprenkel in Albedo/Rauheit; die Kuppen im gereinigten Feld heller, der Narbengrund dunkel (lin 0,02–0,04) | NPS-Foto; Texeldichte A-71 (3) |
| R7 | **Wo Rost sitzt** | aktiver, orangebrauner Rost (≈ 5YR–7.5YR, Wert 4–5; lin ≈ 0,15/0,05/0,015 wie `ROST_HELL`) auf **≤ 2 %** der Metallfläche: Augenecken, Übergang Stahl/Holz, unter Draht und Wicklung, Narbengrund, Klingenansatz an der Parierstange; nie auf Schliffband und Griffkuppen. Rauheit 0,8–0,9, metallic 0. **Tiefe Narben bleiben im Schliffband als dunkle Punkte stehen** | NPS-Foto; U (Nachschliff); Oxidfarben |
| R8 | **Klingen dunkler als der Grund** | im Testlicht Median L Klingenfläche ≤ **0,8 × L Hintergrund** (D595: 144–188 bei Grund ≈ 160 ✗); helle Pixel nur entlang Schneidenfase und Grat, zusammen ≤ 10 % der Klingenfläche; Kehlen 0,6–0,8 × Klingenfläche; Patina leicht warm (R/B 1,03–1,10) | Soulframe gemessen; CMA 1916.1626 |
| R9 | **Kantenaufhellung nur an Reibstellen** | Nackenkanten, Wangenkuppen, Wicklungsränder, Parierstangenenden, Knaufkuppe; Breite real 0,5–2 mm → **1 Texel**, vor allem als **Rauheit −0,15**, Albedo höchstens +15 %; Kanten ohne Kontakt (Unterkante Bart, Rücken der Tülle innen) ohne Aufhellung | DE-Leitfaden; U (Pflege) |
| R10 | **Kopf dunkel auf hellem Stiel** | Median L Kopf : Stielmitte = **0,45–0,60** (Foto 0,50; D595 0,70); Griffzonen 0,6–0,7 × Stielmitte; am Stielende 15 cm aufgeraut (Rauheit +0,15), Knauf mit Ausbruch und hellerem Holz darin (Stufe 1) | F; U S. 26 |
| R11 | **Kopf von der Seite liest als Körper** | Augenwulst und Wangen tonal getrennt: Zunder über dem Auge dunkler und rauer (L × 0,8), Wangenkuppen abgegriffen heller (L × 1,15), dazwischen ein weicher Verlauf über 2–4 cm. Geometrie bleibt (Wulst 2,9 mm je Seite, Kopf 31 mm am Auge); **nicht belegt** ist eine Fotomessung der Dicke von oben — nachholen | Fotos F; `AXTKOPF` |
| R12 | **Keine Übertreibung der Länge, wenig der Breite** | Länge × 1,0 (Reichweite, Baukasten §7); Breite/Dicke höchstens **× 1,15**, nur mit Massenabgleich und benannt (D398) | Soulframe-Messung; D398 |
| R13 | **Texeldichte bestimmt die kleinste Form** | heute 1024² für neun Modelle = 1,7 mm je Texel im Spiel (DE gibt **einer** Einhandwaffe 1024 × 512, gut 4× so viel je Waffe). Alles, was lesen soll, ≥ 2 Texel (≥ 3,5 mm); darunter nur gemittelt in Albedo/Rauheit; Normalkarte ohne Mikrodetail | A-71 (3); DE-Leitfaden |
| R14 | **Dreiecke** | im Band von DE: Einhand ≤ 3.500, Zweihand ≤ 7.500; unsere 1.700–3.900 passen, Teile-Baukasten (A-72) je Teil ≤ ⅓ davon | DE-Leitfaden; D595 |
| R15 | **Maße je Familie** im echten Band | Saufeder 2,1–2,4 m, Kopf 33–52 cm, 1,7–2,7 kg; Hirschfänger Klinge 50–60 cm, 2,8 cm breit, 8 mm Rücken, 0,43–0,71 kg; Fällaxt Kopf 1,4–2,7 kg, Stiel 70–91 cm | Teil 1.1 |
| R16 | **Vielfalt in drei Stufen** | (1) Zustand und Material (billig, jede Familie), (2) Teilform aus dem Baukasten (Kopf, Schaft, Griff), (3) Handschrift-Merkmal (Teil 5) — je Familie höchstens **eines** pro Stück, damit es lesbar bleibt | Soulframe-Varianten, RDR2-Zustände, Blades of Fire; A-72 |

---

## Teil 4 — Abgleich mit den D595-Bildern

Gemessen in `.cache/bilder/D595/nah-axtkopf-vorher-nachher.png` und `form-nah-vorher-nachher.png` (Testlicht ohne
GPU, keine Look-Abnahme).

| Befund (Flo / Messung) | Ursache | Regel |
|---|---|---|
| **Schneide als weißes Band**: Median L 177, p10 156 — gleichförmig, gerader Innenrand, 28 mm über die ganze Schneide | Schliffzone als gerade Stufe `fase_x` (−0,131 … −0,125) mit Rauheit 0,22 | R1, R2 |
| **Stufe 3 wie gehämmertes Aluminium**: Kopf Median L 135, p99 229, neutral grau (R/B 1,04), Verhältnis zum Schliff 0,76 | Flächen „geschliffen und geschwärzt-geölt“ mit Eisen × 0,44–0,52 und Rauheit 0,30 — zu hell, zu gleichmäßig, Dellen nur als Relief | R3, R4, R5 |
| **Rostnarben wie Käselöcher**: runde Einzelnarben 6–10 mm, gleich groß, verteilt über die Wange, im Schliff unterdrückt | Voronoi F1 Skala 150 als Lochmaske × Fleckmaske; `narbe × (1 − blank)` | R6, R7 |
| **Kopf von der Seite eine Platte** | Umriss stimmt (1,64 / 55 % gegen 1,5 / 51 % im Foto); die Wangen tragen einen einheitlichen Ton, Wulst und Wange sind tonal nicht getrennt | R11, R10 |
| **Klingen zu hell**: Klinge Median L 144–188 bei Grund ≈ 160 | Patina 0,80 und Grundton Eisen × 0,80–0,86 mit Rauheit 0,30–0,32; kaum Unterschied Fläche/Fase | R8, R2 (A-71 (2)) |
| Kopf : Stiel 0,70 (Stufe 1) | Stiel nach D595 dunkler, Kopf mittelgrau | R10 |
| Abbindungen lesen als Metallring (A-71 (5)) | Wulst ohne Knoten, gleicher Ton wie Beschlag | R9 (Kante nur an Reibstellen), Teil 5 (d) |

Erwartung (abgeleitet): Mit R1–R5 sinkt der Anteil heller Pixel (L > 142 = 0,8 × Band) am Kopf von gemessen 34 % (Stufe 3; Stufe 1: 8 %)
auf ≤ 15 %, und das Schliffband wird zur Sichel statt zum Balken. Belegt wird das erst am Bildpaar der Teile-Runde. *D600:* Die 15 % waren eine Ableitung, keine Fotomessung, und zählten über den ganzen Stahl — R3 gilt jetzt je Stufe auf der Kopffläche unter Himmel (Teil 3).

---

## Teil 5 — Handschrift A-72 aus echten Reparaturen

Vorschläge, **eigene Gestaltung**, jede Idee aus einer belegten realen Praxis (Teil 1.4). Keine Spielform.

| # | Merkmal | Was man sieht (Maß) | Story (Bibel v2) | Reale Grundlage |
|---|---|---|---|---|
| (a) | **Neue Schneide auf altem Kopf** | Kopf aus dem Altbestand (Zunder, Narbenfelder), vorn eine aufgeschweißte Stahlschneide der Schmiedin: Feuerschweißnaht als feine, unregelmäßige dunkle Linie 15–25 mm hinter der Schneide, die Schneide frischer und gleichmäßiger | Altbestand trifft Neuschmiede | Eisen-Stahl-Verbund (U S. 7) |
| (b) | **Anlauffarben der Härtung** | schmales Band 5–15 mm hinter dem Schliff: strohgelb → braun → purpur, **dunkel** und matt, nur an Stücken der Schmiedin | Handschrift der Schmiedin | Anlassfarben 205–310 °C; Blau nicht leuchtend, siehe A-74 (2) |
| (c) | **Schleifbrand als schlechte Reparatur** | blaue Verfärbung 3–5 mm an der Schneide, dahinter abrupt grau — Fundstück, das jemand mit Strom und Scheibe „geschärft“ hat | Vor-Kollaps-Spuren am Altbestand | U S. 27 |
| (d) | **Halsschutz** | Draht in Windungen (heute gebaut) oder zwei, drei genagelte Blechstreifen aus Dosen-/Fassblech, je 8–12 mm breit, Nagelköpfe 4 mm | Material aus der Welt | Prinzip Eisenbänder am Schaft (CMA 1916.1601); eigene Form |
| (e) | **Selbst gezogener Eschenstiel** | Ziehmesserfacetten 8–15 mm breit längs, stehende Jahrringe am Auge sichtbar, Stiel heller und frischer als der Kopf; Stufe 1: Ersatzstiel aus dem Baumarkt-Lager (Hickory, Lackreste) | Brannburg, Försterhof | W; U S. 19–20 |
| (f) | **Keil-Geschichte** | Holzkeil mit Schraube oder Nagel daneben, Stahlkeil quer, Keil 2–6 mm überstehend (nicht bündig gesägt) | Not-Reparatur | U S. 24–25 |
| (g) | **Gestauchter Nacken** | Bahn 1–2 mm aufgeworfen, Kante ausgebrochen | Axt als Hammer missbraucht | U S. 35 |
| (h) | **Ölrand** | dunkler, satter Ring 2–4 cm am Stielansatz unter dem Kopf (Leinöl gegen lockeren Kopf) | Pflege mit dem, was da ist | U S. 26 |
| (i) | **Kerbe und Brand** (aus A-72 (3)) | Kerben 2–3 mm tief, 6–10 mm lang am Stiel; Brandzeichen 15–25 mm, Holzkohle (lin 0,02) | Spuren des Spielens | — (Spielregel, kein realer Beleg nötig) |

Je Stück **ein** führendes Merkmal (R16). Signalfarbe bleibt beim Befall (biolumineszentes Blau, Creature-Bible) — deshalb
(b) ohne leuchtendes Blau und die gebläuten Beschläge dunkel (A-74 (2)).

---

## Quellen

**Echte Stücke, frei (lokal `.cache/referenz/waffen/`, Liste `quellen.json` dort):**
- `faellaxt-commons-gross-cc0.jpg` — Commons „Large felling axe.jpg“, Eunosfire986, CC0
- `faellaxt-commons-takunawan.jpg` — Commons „Felling axe.jpg“, タクナワン, CC BY-SA 3.0
- `axtkopf-nps-stahlschneide.jpg` — Commons „Steel Edged Axe Head“, NPS Photo, gemeinfrei
- `saufeder-met-14.25.457.jpg` — Commons „Boar Spear MET 14.25.457“, CC0
- `saufeder-hjrk-a32.jpg` — Commons „HJRK A 32 – Boar spear head of Frederick IV of the Tyrol“, CC BY 3.0
- `cma-1916.1562.jpg`, `cma-1916.1601.jpg`, `cma-1916.1624.jpg`, `cma-1916.1626.jpg` — Cleveland Museum of Art Open Access, CC0

**Daten:** openaccess-api.clevelandart.org (CC0); collectionapi.metmuseum.org v1.1 (nur `isPublicDomain`; v1-Suche seit
01.10.2026 abgeschaltet); api.physicallybased.info (CC0).

**Literatur:** B. Weisgerber, *An Ax to Grind: A Practical Ax Manual*, USDA Forest Service MTDC 9923-2823, 1999
(fs.usda.gov, gemeinfrei als US-Regierungswerk); Bayerische Waldbauernschule, „Ein Stiel mit Stil“ (Merkblatt 056,
waldbauernschule.bayern.de); Wikipedia „Tempering (metallurgy)“; USDA FPL, Bewitterung von Holz (Feist; Treesearch);
Purdue-Dissertation zu Farbe Al-substituierter Goethite/Hämatite (docs.lib.purdue.edu).

**Spiele (nur Text, angesehen):** soulframe.com Devstream 9 und 18; orbisnull.com Devstream-15-Zusammenfassung;
gamerant.com Interview „not just Warframe with swords“; warframe.com/steamworkshop Model-Swap-Guide und Texturing-Guide;
deepsilver.com „Weapons and combat mechanics in Kingdom Come: Deliverance 2“; techradar.com KCD2-Vorschau;
rdr2.org Weapon-Maintenance-Guide, gamerant.com, segmentnext.com; creativebloq.com „The making of Senua's Saga“;
news.xbox.com Hellblade-II-Beiträge; Baukasten §2 [BF1][BF2]. Lokale Soulframe-Screenshots aus D152/REFERENZ_SPIELE.

**Nicht belegbar in dieser Runde:** Maße eines Faschinenmessers/Pioniersäbels; Dicke eines Axtkopfs von oben gemessen;
alpine/bayerische Kopfformen mit Maßen (nur Stielformen „Kuhfuß“, „oberbayerisch“); Entwicklerangaben zu Übertreibung,
Dreiecken oder Texeldichte bei Soulframe, KCD2, Elden Ring, Ghost of Tsushima, RDR2, Hellblade II; Waffenzahlen je Typ
in Elden Ring/Ghost of Tsushima. Wikimedia sperrte die Suche nach wenigen Abrufen (429) wie schon in D472.
