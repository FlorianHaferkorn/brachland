---
last-reviewed: 2026-12-04
shelf-life-days: 30
---
# Übergabe M1-Sitzung → Codex (25.11.2026)

**D605.** Regulärer Neubeginn am Morgen. F3 schaltet die Messanzeigen und die Tageszeitsteuerung um, `?messung=1` zeigt sie beim Start. Der gespeicherte Rastzustand löst noch keinen Wechsel der Wasserfläche aus (G-146).

**D603–D604.** Wiederaufnahme, Ankunft nach Regionswechsel, Speicherwarnung, Fundtext und Start am Talweg. Abnahme und Grenzen unter G-146, G-148 und G-149 in [Tabelle A](_INDEX.md). Der 499-m-Prüfpegel ist keine freigegebene Wasserfläche.

**Spielleitung D601–D602.** [Arbeitsverteilung und Abnahme](KOORDINATION.md), dazu G-145 bis G-149 im [Ledger](_INDEX.md). Für die Zusammenführung den Stand D578 im Arbeitsverzeichnis vom Stand D564 in PR #17 unterscheiden.

**Stauwehr D578.** [Bildausgabe und Speicherzeiten am Wehr](MESSLAUF.md#d578--bildausgabe-und-speicherzeiten-am-wehr). 54,46 → 56,49 FPS im direkten Gegenlauf, Maximum 39,4 → 23,7 ms. 882 von 1 131 Intervallen über Budget. Der Fund nach 9 s ist ein eigener Schreibanlass. Für die Minutensicherung getrennt `MINUTENTAKT=1 node tools/mess/hofausgabe.mjs <neuer-name> <Port> stauwehr gang` verwenden. Der Hänger aus D577 war nicht reproduzierbar. In einem neuen Lauf mit dem alten Stand traten 62,2 ms bei 6,33 s auf, darin 11,28 ms MinorGC und kein Schreibauftrag.

**Stauwehr D577.** [Wasserspiegelung und erster Fund](MESSLAUF.md#d577--wasserspiegelung-und-erster-fund). Vier Gehtests pro Stand bei 1280 × 720, 51,78 → 54,22 FPS, p95 21,8 → 21,8 ms. Maximum 33,8 → 230,9 ms. 1811 von 2171 Intervallen über 16,67 ms einschließlich 0,1 ms Rundungstoleranz. Der erste Gang enthält drei Ausreißer um den Fundzeitpunkt. Mit GANG=1 und PROGRAMME=1 sind beide Spielstände erfolgreich zurückgelesen worden. Die 230,9 ms ließen sich in der Speicherspur nicht reproduzieren. Zur Ursachenklärung im betroffenen Lauf Bildausgabe und Hauptthread gemeinsam mit den Schreibmarken verfolgen.

**Stauwehr D576.** [Verdeckung am Stauwehr](MESSLAUF.md#d576--verdeckung-am-stauwehr). Bei 1280 × 720 im aktuellen Gegenlauf 50,02 → 52,27 FPS, p95 24,1 → 21,4 ms. Bei 9,04 s wird das Fragment gelesen und gespeichert. Die unabhängige 25-m-Prüfung folgt erst bei 9,70 s. Die längsten Intervalle am Fundort betragen in der Schlussmessung 28,2 und 26,3 ms. In einem separaten Diagnoselauf zwei Intervalle über 50 ms bei 8 s. 1 002 von 1 047 Intervallen über Budget. Mit `SICHTPROBE=1 GANG=1` lassen sich Zeichenaufrufe ohne wirksame Pixel getrennt von der Bildzeit messen.

**Stauwehr D575.** [Sichtbare Figuren und Uferpflanzen](MESSLAUF.md#d575--sichtbare-figuren-und-uferpflanzen). Bei 1280 × 720 im aktuellen Gegenlauf 42,04 → 44,45 FPS, p95 31,9 → 27,9 ms. Beide neuen Gehtests ohne Intervall über 50 ms. 871 von 889 Intervallen verfehlen die 60-Hz-Vorgabe. GPU-Durchgänge auf derselben Strecke mit `GANG=1` und `hofausgabe.mjs … stauwehr paesse` prüfen.

**Stauwehr D574.** [Spiegelfenster und Sichtprüfung](MESSLAUF.md#d574--spiegelfenster-und-sichtprüfung). In der Gegenprobe kostet der Gang trotz 130 eingesparter Zeichenaufrufe je Bild noch 25,1 ms bei p95. 47,00 → 47,98 FPS, Maximum 41,3 ms bei 9,04 s. Das 60-Hz-Ziel bleibt offen. Nächster Messpunkt ist die gemeinsame Last von Hauptbild und Schatten, insbesondere die vielen getrennt eingereichten Blattfelder am Ende des Gangs. Für den direkten Vergleich im Spiel gibt es jetzt `wehrgang` in `tools/mess/echtzeitfahrt.mjs`. Maßgeblich sind die separaten Bildzeiten beider Läufe pro Stand.

**Stauwehr D573.** [Kronenlicht und Bodenpflanzen](MESSLAUF.md#d573--kronenlicht-und-bodenpflanzen). Der erste Pflanzenwechsel kostet in der Diagnose noch 1,4 statt 12,5 ms. Das Kronenmaterial allein bringt keinen gesicherten FPS-Gewinn. Der erste Kontakt mit der Einzelwurzel löst im Wehrgang keine Texturanfragen mehr aus. Mit `SCANPRUEFUNG=1` prüfen. In der freien Kamera sinkt p95, beim Gehen bleiben Ausreißer. Den Gang mit `GANG=1` auch im Profil `cpu` von `hofausgabe.mjs` messen. Bildausgabe, Hauptthread und GPU-Zeit getrennt bewerten. Die automatische 60-Hz-Abnahme bleibt offen.

**Stauwehr D572.** [Wiederholung, GPU und Südufer](MESSLAUF.md#d572--vegetation-bildausgabe-und-südufer). Der Layoutausreißer beim Flussvater ist im Gang abgebaut. In der Wiederholung bleibt eine Spitze bei 4,35 s. Die freie Kamera hält das Budget ebenfalls nicht. Bei den nächsten Messungen Gang und Kamera getrennt ausweisen.

**Stauwehr D571.** [Ufer, Sichtprüfung und Wiederholung](MESSLAUF.md#d571--vegetation-und-ufer-am-stauwehr). Für den Vergleich am Wehr mit fünf Fahrten gilt `WEHRFAHRT=1`. Das 60-Hz-Ziel bleibt offen.

**Bachläufe D570.** [Erosion, Zulauf und Leistung](MESSLAUF.md#d570--erosion-und-zulauf-am-wehr). Mit `WEHRFAHRT=3` acht Fahrten prüfen. Der neue Pegel beeinflusst die Watgeschwindigkeit im spielbaren Start. Für zeitliche Vergleiche zusätzlich die feste Kamerafahrt verwenden. 60 FPS am Wehr bleiben offen.

**Ufer D569.** [Stand, Vergleich und Messung](MESSLAUF.md#d569--schilf-kies-und-weitere-bachläufe). Am Wehr neue Halme und zwei Detailstufen für Seggen und Geröll. Im Weltstandard erreichen die Querprofile zusätzlich 4,57 km im Œntal und 6,40 km in Fahlmoos. Mit `WEHRFAHRT=2` sieben Fahrten vergleichen.

**Stauwehr D568.** [Bachbett, Ufer und Bildzeiten](MESSLAUF.md#d568--bachbett-am-stauwehr-und-sichtprüfung). Beide Arme im Weltstandard und in der Ortsprobe prüfen. Das alte Schilf steht noch steif, die Ufer kosten am M1 Bildzeit. Fünf Kameraspuren und zwei Spielläufe über `WEHRFAHRT=1` prüfen.

**Ortslicht D567.** [Spielintegration und Bildzeiten](MESSLAUF.md#d567--lichtfelder-beider-regionen-und-sichtgrenzen). Die fünf bisher lokalen Lichtfelder sind in `public/ortlicht/` veröffentlicht. Die Felsmulde bleibt im Bauregister. Die 60-FPS-Abnahme steht aus.

**Felsmulde D566.** [Pflanzenlicht, Ufer und lokale Ortsnetze](MESSLAUF.md#d566--pflanzenlicht-ufer-und-lokale-ortsnetze). Weltlauf mit sechs Ortsakten. Die fünf regionalen Exportpaare bleiben zur Prüfung lokal.

**Felsmulde D565.** [Indirektes Licht, automatischer Weltlauf und Vergleichsfahrt](MESSLAUF.md#d565--diffuses-ortslicht-und-automatischer-weltlauf). Derzeit liefert eine von sechs Ortsakten beide Netze für das Licht.

**Relief D563/D564.** Eigenschatten im Boden-Relief gebaut, aber Vorgabe aus (`?pomschatten=1`, praktisch unsichtbar bei 2–6 cm); Relief am Fels an (`?felspom=0`). [Befund](MESSLAUF.md#d563-und-d564--eigenschatten-und-fels-relief).

**Dichterer Dunst D561.** Spiel-Dunst ×4 gegenüber dem Zielbild, benannte Abweichung; `?dunst=1` zeigt die Zielbild-Dichte. [Messung](MESSLAUF.md#d561--dichterer-dunst-über-der-felsmulde).

**Volumennebel D560.** Hofdunst der Felsmulde als Volumen mit Lichtbahnen. [Bildpaare, Video und Kosten](MESSLAUF.md#d560--volumennebel-über-der-felsmulde).

**Bodenrelief D559.** Laub, Erde und Hangschutt mit Parallax Occlusion Mapping. [Bildpaar, Gangvideo und Kosten](MESSLAUF.md#d559--tiefe-im-bodenscan). D558 ist für den angefangenen Moorweg-Lauf unter `.cache/bilder/D558/vorher/` frei gehalten.

**Wiesenrelief D557.** [Standkontakt, Spielvergleich und Bildzeiten](MESSLAUF.md#d557--mulden-und-rücken-auf-wiesen).

**Blattmaterial D556.** [Gras und Boden im Vergleich an Wiesen- und Moorweg](MESSLAUF.md#d556--blattmaterial-der-wiesen).

**Grasnarbe D555.** [Wurzelkontakt auf lückenhaften Wiesen und Vergleichsfahrten](MESSLAUF.md#d555--grasfüße-auf-lückiger-narbe).

**Feldwege D554.** [Höhenprofile, Bewuchs und Spielvergleiche](MESSLAUF.md#d554--ausgefahrene-und-verwachsene-feldwege).

**Feldweg D553.** Streu- und Straßenmaterialien werden vor Sichtkontakt vorbereitet. Beim Sprint berechnet das Spiel die nächste Bodenstreu in Teilstücken. Das M1-Profil und ein Zelltest sichern beide Änderungen ab. [Profil, Bildvergleich und Messwerte](MESSLAUF.md#d553--materialvorlauf-am-feldweg).

**Œntal D552.** Die offene Region und ihre Ortseinstiege teilen sich die Naturregeln. [Standorte, Kameras und Messung](MESSLAUF.md#d552--natur-und-tageslicht-in-œntal).

**Wiesen und Wegränder D551.** Die beiden Fahlmoos-Ortslinks verwenden den Weltstandard. Die Bodenfahrt an der Hütte, der Grabengang und ihre Prüfbilder sind wiederholbar. [Bewegungsvergleich und Messung](MESSLAUF.md#d551--wiesen-und-bodenübergänge-in-fahlmoos).

**Hochrunst D550.** In Fahlmoos führt der kartierte Grasweg zur Diensthütte mit der Karte hinter Glas. `?ziel=hochrunst` startet auf dem Zuweg, die festen Ansichten sind `?ziel=hochrunst&zielkamera=giebel` und `?ziel=hochrunst&zielkamera=graben`. [Vergleich und Bildzeiten](MESSLAUF.md#d550--diensthütte-hochrunst-und-moorgräben).

**Sulzbergstraße D549.** Die aufgegebene Fahrbahn hat begehbare Asphaltbrüche mit abgesackten Schollen. An der Referenzstelle erreicht der Bruch 6,2 cm Tiefe. [Spielvergleich und Messung](MESSLAUF.md#d549--begehbare-asphaltbrüche).

**Straßenbankette D548.** Auf aufgegebenen Wegen greift das Material des höher liegenden Straßenrands in den beschädigten Asphalt. [Kamerafahrt und Messaufbau](MESSLAUF.md#d548--hangschutt-am-offenen-bankett). Die MoCap-Referenz für den späteren Figuren-Durchgang steht bei D474 im Ledger.

**Sulzbergstraße D547.** Die zeitweise verschwindende Baumreihe im Kameragang hat eine eigene Bewegungsprobe. Im Radlauf und an den Rändern aufgegebener Straßen treten Deckschicht, Tragschicht und feuchte Feinanteile getrennt hervor. [Vergleich und Bildzeiten](MESSLAUF.md#d547--waldwechsel-und-verwitterte-fahrbahn).

**Sulzbergstraße D546.** Der Fahrbahnkörper übernimmt die kartierten drei Meter. Die reguläre Sulzbergfahrt hatte ein Bild über 50 ms in zwei Läufen. Das 152-m-Bildzeittor am Hof bleibt rot, die stärkste Spitze lag bei (1394 m, 409 m). [Bildvergleich und Bildzeiten](MESSLAUF.md#d546--quellenbreite-frostbruch-und-materialvorlauf).

**Straßenwuchs D545.** Der Fahrbahnrand folgt dem Nutzungszustand. Die Sulzbergstraße im Œntal zeigt beide Zustände aus derselben Spielkamera. [Messlauf und Kamera](MESSLAUF.md#d545--straßenwuchs-nach-nutzung).

**Waldstoffe, Gewässer und Bausubstanz D544.** Die Kameras für Wiesen, stehendes und fließendes Wasser, Waldholz, die Biberklause und Wohnbauten liegen in `tools/mess/waldstoffe-blicke.json`. [Messlauf und Grenzen](MESSLAUF.md#d544--waldstoffe-gewässer-und-bausubstanz).

**Regionale Gehölze und Häuser D543.** Gehölze werden am Standort nach Wuchsform, Entwicklungsstufe und Meterhöhe gesetzt. Haus 103 in Œntal und Haus 276 in Fahlmoos zeigen die Änderungen aus Spielhöhe. Quellen, Kameraakte und Grenzen stehen im [Messlauf D543](MESSLAUF.md#d543--regionale-gehölze-und-hausverfall-nach-fotovorlagen).

**Gelände und Siedlungen D542.** Die wiederholbaren Kameras für Wegböschung, Einzelbaum, Gehölzsaum, Hausoberflächen und Relikte stehen in `tools/mess/weltzustand-blicke.json`. In Fahlmoos erreichte der Siedlungssprint 59,7 FPS. Am Waldanker (46–48 FPS) und am Stauwehr (24–33 FPS) ist das 50-FPS-Ziel offen. Spielbilder und Messungen sind im [Messlauf D542](MESSLAUF.md#d542--hangwiesen-gehölze-und-verfallene-siedlungen) verknüpft.

**Wiesen D541.** Der reguläre Grasteppich beider Regionen und der Weg am Stauwehr verwenden den eigenen Halm-/Rispenatlas. Die Kameras `offenwiese` und `wehrweg` sowie die M1-Messungen stehen im [Messlauf D541](MESSLAUF.md#d541--grashalme-der-ungemähten-wiese).

**Kollapszustand D540.** Dachlose ehemalige Häuser, aufgegebene Gärten, aufgerissene Straßen und beschädigte Masten sind im Weltstandard beider Regionen aktiv. Bilder, Bildzeiten und der Gegenlauf stehen im [Messlauf D540](MESSLAUF.md#d540--welt-jahrzehnte-nach-dem-kollaps).

**Waldausbau und Verfall D539.** Beide regulären Weltprofile verwenden vollere Baumkronen, stärker beschädigte Fassaden und Gärten sowie OSM-gestützte, verwitterte Straßenobjekte. Abnahme und umschaltbarer Gegenlauf stehen im [Messlauf D539](MESSLAUF.md#d539--wald-gebäudeverfall-und-straßenmobiliar).

**Weltstandard D538.** Die regulären Regionseinstiege laden den gemeinsamen Weltstandard. Alle Weltdateien und Story-Anker werden aus der Quelle in ein reproduzierbares Prüfmanifest übernommen. Einstieg in Bau und Prüfung ist [Messlauf D538](MESSLAUF.md#d538--weltstandard-in-beiden-regionen).

**Weltausbau am 02.12.2026 (D537).** Der erste zusammenhängende Abschnitt in Fahlmoos führt vom Wirtschaftsweg über Hinterauers Torfhütte an den Moorrand. Der Einstieg `?ziel=fahlmoos` und der 190-m-Messweg stehen in `../tools/ort/fahlmoos.json`. Referenzdaten, Bildpaare und Bildzeiten stehen im [Messlauf D537](MESSLAUF.md#d537--hinterauers-torfhütte-und-moorrand). Die Fortsetzung an der Diensthütte Hochrunst steht in D550.

**Fortsetzung am 28.11.2026 (D508).** Einstieg für die Fläche ist `npx tsx tools/ortverfahren.ts inventar`. Vier spielbare Profile stehen zur Verfügung: Felsmulde, Hof 708, Milbinger Zufahrt und Stauwehr. Der [Messlauf D508](MESSLAUF.md#d508--zielprozess-für-die-spielkarte) enthält die Ergebnisse bei 1440 × 900. Zum Wiederholen auf einem Produktionsbuild alle vier Akten mit `node tools/mess/ortsrunde.mjs <neuer-name> <port> 2 --zielorte` prüfen. In Abschnitt 3 sind die damaligen Schritte der M1-Übergabe erhalten.

> Flo, 25.11.2026: „Committe alles, so dass Codex weitermachen kann.“ Diese Datei ist der Einstieg für die nächste
> Sitzung. Offen/erledigt steht im Ledger (`_INDEX.md`), nicht hier. Wenn alles übernommen ist: Datei löschen und im
> Index austragen.

**Hof und Menschen (D492).** Ein heller Ausreißer einzelner Grashalme vor dem Bloom-Pass wurde bis in Nah- und Ferngras zurückverfolgt. Die vorhandenen Tuniken folgen jetzt der Bewegung des Trägers, auch beim Bremsen und Landen. Film- und Testverfahren stehen in [MESSLAUF.md](MESSLAUF.md#hofgras-und-gewandsaum-d492). Für die nächste Straße bietet sich eine Materialprobe an einem bestehenden Haus an. Wasserlauf unter einer undichten Rinne, Ausblühungen im Spritzwasserbereich und abgewaschener Mörtel lassen sich am selben Mauerabschnitt gegen den Modellhof prüfen.

**Weststraße und Modellhof (D491).** Die CDP-Stichprobe auf der 152-m-Route ordnet die früheren Allokationen den Knochenhüllen der Bewohner und der Baumgruppenverwaltung zu. Die Hüllen werden numerisch äquivalent berechnet, die Gruppen bei einer Änderung ihres Bestands neu aufgebaut. Messweg und Befehle stehen in [MESSLAUF.md](MESSLAUF.md#weststraße-und-hofeingang-d491). Gebäude 708 trägt Feuchtespuren vom Sockel in den Putz und einen vom Graswind bewegten Leinenvorhang. Standbilder und Anlauf: `.cache/bilder/D491/`.

**Modellhof (D490).** Der Vergleich in `.cache/bilder/D490/` zeigt die ruhigere Hofwiese und die Kollision am Haus. Die damals zu langen Bildzeiten stehen in `.cache/mess/hoftest-1795719128504/ergebnis.json`. In der Weststraße entfielen in einem Diagnoselauf 463 ms eines 534-ms-Bilds auf die Speicherbereinigung. D491 nimmt diesen Befund auf.

**Hof und Spielwelt (D489).** Der Trittweg von Hof 708 und sein Abzweig liegen als lokale Linien in `content/hofbauten.json`. Sie folgen der Ausrichtung des Hauses. Der Vergleich mit D440 nutzt weiterhin dieselbe Kamera und Tageszeit. Karte, Beutel und Heft sind der reguläre Einstieg ins Menü. Die vorher massiven grünen Büsche vor dem Eckpfosten und am Wegrand nutzen jetzt instanzierte Laubkarten. Die Story-Bibel v2 ist für den Befall der Tiere maßgeblich. Für die Reinigungsaufträge zu Alpenmurmel, Firnhase und Myzelmolch fehlen noch Echtzeitprofile. Der Regentenort bietet noch den älteren Rundenkampf, bis ein geprüfter Echtzeit-Regent existiert.

**Häuser (D487–D488).** Maßstab ist Claudes Blender-Hof 708, siehe [Ortsverfahren](VERFAHREN_ORT.md#qualitätsziel-für-alle-häuser-d487). Die modellierte Hofterrasse hebt das Erdgeschoss um 1,65 m. Efeu an der Laubenecke und Regenschatten am Holz sind am Einzelmodell im Spiel. Vorher/Nachher aus derselben Kamera und der Gang zum Haus liegen in `.cache/bilder/D488/`. Der durchgehende Weg zum Eingang und die Ausleuchtung des Wohngiebels weichen weiterhin von D440 ab.

**Fortsetzung am 26.11.2026 (D480–D486).** Die Felsmulde verwendet die gebackenen Scan-Büschel und die vier
Bergrücken aus der Blender-Szene. D481 ergänzt den bewaldeten Fernhang und die Pflanzen am Teich. Bildzeiten und Vergleich aus der Spielkamera stehen in D481 und A-46.
D482 erschließt mit demselben Ortslader die Milbinger Hofzufahrt. Kameras, Referenzbilder und Messweg stehen in den beiden Akten unter `../tools/ort/`.
D483 dokumentiert Shader- und Texturkosten beim ersten Abbiegen in die Milbinger Straße. D484 teilt die statischen Baumpuffer zwischen den Detailstufen und prüft zusätzlich verspätet geladenes Stauwehr-Grün. D485 beschleunigt die Kronensuche für Bodenstreu und Bodenpflanzen. D486 prüft den Textur-Upload von Totholz und automatisiert die Abnahme für den 152-m-Hoflauf mit `npm run test:hof`. Gegenläufe und Bildzeiten stehen im Ledger.
Der folgende Sitzungsstand und die ursprüngliche Reihenfolge dokumentieren Claudes Übergabe vom 25.11.2026.

## 1. Wo wir stehen

| Thema | Stand | Wo |
|---|---|---|
| **Fokus** | Flo: Tiere und Menschen **geparkt**, „die Welt endlich finalisieren“ (D474). Reihenfolge: Felsmulde fertig, dann Ort für Ort nach derselben Methode | Ledger D474, A-19 |
| **Methode** | Zielbild-Szene selbst ins Spiel backen statt nachbauen; Abnahme je Ort = Messbild Spiel │ Zielbild + 10 s Video, 60 B/s am M1 | **`VERFAHREN_ORT.md`** (Hauptdokument, Akte je Ort) + **`WELT_METHODE.md`** (Backkette `../tools/ortkette.sh`, Fallen) |
| **Felsmulde** | Läuft hinter `?lookfels=1&stimmung=zielbildfels` mit Mauern, Felsen, Teich, Boden, Pflanzen, Efeu, Schattenhülle und Kartenkronen; 58 B/s im Retina-Fenster 1440×900; Helligkeit wie Zielbild. Scan-Bäume des Zielbilds in Arbeit hinter `?scanbaeume=1` (Laub zerfällt noch) | D445, D450, D464, D474, D475, D478 |
| **Waffen** | Zielbild Runde 2 (eigene Geometrie, Stahl mit Zunder, Herkunft je Waffe als Vorschlag); Holz noch flach | D472, D477, `../tools/waffenframe.py` |
| **Tiere** | geparkt nach Runde 9; Grenze der Methode erreicht; Vorlagen-Liste und Bild-zu-3D-Wege geprüft | D470, D463, D473, A-56 |
| **Menschen** | geparkt; Zähler aus Einar (Blender Studio, CC-BY) als echtes Altersgesicht; Scans für Brachgänger/Schmiedin brauchen Flos Download | D467, D468, D469, D471, A-58 |
| **Bewegung** | Cloud-Sitzung D455–D461: Clips der Spielfigur gerechnet (Waffen, Gang, Laufschritt, Sprint, Rolle, Sprung), Laufzeit mit Inertialisierung und Fuss-IK, Tiere und Gegner an der Laufzeit, alles hinter `figurfein` (`?figurfein=0` = alt). Nichts davon in Bewegung gesehen; nicht der Fokus, aber am M1 einmal ansehen | `UEBERGABE.md` Abschnitt 0 Punkt 6 (Prüfliste), A-54, A-55, `design/BRACHLAND_Waffenbewegungen_v1.md` §8–§10 |
| **Befallgrade** | entschieden: stufenloser Regler mit vier lesbaren Graden, Narben nach dem Reinigen | A-57 |

## 2. Was im Repo liegt und was nur auf dem M1 (D479)

**Im Repo:** die gebackenen Felsmulde-Dateien `public/bauten-ziel/felsmulde-*.glb` (46 MB) und ihr Register. Damit
zeigt `?lookfels=1&stimmung=zielbildfels` die Felsmulde in jeder Sitzung — Code, Licht, Shader, Bildrate und
Messungen gehen überall (Bildrate nur am M1 aussagekräftig).

**Nur auf dem M1 (Flos Mac, `/Users/Flo/Documents/Claude/Projects/brachland`):**
- `.cache/blender/felsmulde/szene4.blend` (361 MB, Zielbild-Szene Runde 4) — zu gross für GitHub (100 MB je Datei),
  Git-LFS ist nicht eingerichtet (A-5).
- `.cache/cc0/…` (Scan-Quellen), `.cache/bilder/…` (alle Bildpaare), `.cache/referenz/…` (Fotos, Kandidatenlisten,
  geladene CC-BY-Modelle wie Einar).

**Folge: Alles, was neu gebacken wird, muss auf dem M1 laufen** — Mauern, Boden, Pflanzen, Bäume
(`tools/ortkette.sh`, `tools/baumexport.py`), Zielbild-Renders, Blender überhaupt. Das betrifft vor allem den nächsten
Schritt Scan-Bäume (D478). Eine Cloud-Sitzung bereitet so etwas höchstens vor und übergibt.

## 3. Nächste Schritte (Reihenfolge)

1. **Felsmulde abschliessen** (Ledger D475 „Offen“, A-46):
   - Scan-Bäume (D478) fertig machen: Krone als Büschel-Karten backen statt aus der Geometrie ableiten (vier Läufe
     und ihre Fehler stehen in D478); erst wenn sie besser aussehen als die Kartenkronen, `?scanbaeume=1` zur Vorgabe.
   - Himmel im Bogen: warmer Dunst mit Bergstaffel statt hell und blau; Fernberg rechts als graue Fläche.
   - Lichter wärmer (R−B Lichter −0,01 statt +0,13), Boden grüner.
   - 10 s Video (`tools/mess/messbild.mjs` ohne `MESS_NUR_STAND`) und Bildpaar an Flo → Freigabe.
2. **Werkzeuge verallgemeinern** (Voraussetzung für den zweiten Ort; deckt sich mit A-53 der Cloud, Lücken L1–L4, und `WELT_METHODE.md` „Was je Ort anzupassen ist“):
   Bodenmitte/Radius, Objektnamen-Muster, Budgets als Parameter; Schalter `?ziel=<ort>` statt `?lookfels=1`;
   Rahmenkronen ortsunabhängig oder weg (die Scan-Bäume ersetzen sie).
3. **Zweiter Ort:** Flo entscheidet, welcher (Stauwehr, Hof/Milbinger Straße, Siedlung) und ob es dafür ein
   freigegebenes Zielbild als Szene gibt. Ohne Zielbild-Szene zuerst das Zielbild (Blender) — Flos Freigabe.
4. **Waffen:** Formliste aus D472/D477 in `tools/waffenmodelle.py` übernehmen (Spielmodelle; Länge, Griffpunkte,
   Masse bleiben); im Zielbild Holz aus Poly-Haven-Scans statt prozedural.
5. Geparkt, nur auf Flos Wort: Tiere (Vorlagen A-56 laden oder Bild-zu-3D D473), Menschen (Scans A-58, Einar-Weg).

## 4. Regeln, die in dieser Sitzung teuer gelernt wurden

- **Ledger-Nummern:** Cloud-Chat und M1 haben mehrfach dieselben Nummern vergeben. Vor jeder Nummer `git fetch` und
  `git show origin/claude/epic-planck-86z6fy:docs/_INDEX.md` prüfen (`make ledger-ids` nennt die nächste freie Nummer);
  die später gemergte Seite nummeriert um, nur in Zeilen, die es auf der anderen Seite nicht gibt (Skript-Muster:
  `.cache/merge-d441/umnummern.py`, liegt nur am M1). `scripts/check_ledger_ids.py` in `make check` fängt Dubletten.
- **8 GB Speicher:** nie zwei Blender gleichzeitig (Sperre `.cache/blender.sperre`), keine Bildratenmessung während
  eines Renders; Exit 137 heisst Speicher.
- **Messen statt raten:** Bildrate je Posten mit `tools/mess/bildrate.mjs` zerlegen (`&aus=…`); Bildfarben je Feld gegen
  das Zielbild, eine Änderung je Durchgang.
- **Keine Logins**, keine Käufe; Sketchfab/BlendSwap/Fab/Epic-Downloads macht Flo. Lizenzen vor Download auf der Seite
  prüfen (ADR-0013, ADR-0021).
- **Physik muss stimmen** (D398), Deutsch als Code-Sprache, Bildpaar zu jeder sichtbaren Änderung.
